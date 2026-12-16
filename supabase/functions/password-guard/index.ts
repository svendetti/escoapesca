// No input, credentials or upstream response bodies may be logged.
const base = Deno.env.get("SUPABASE_URL")!;
const legacy = Deno.env.get("SUPABASE_ANON_KEY");
const keys = JSON.parse(Deno.env.get("SUPABASE_PUBLISHABLE_KEYS") || "{}");
const publicKey = keys.default || legacy;
const service = JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS") || "{}").default ||
  Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const local = base === "http://supabase_kong_functional-test:8000";
const origin = local ? "http://127.0.0.1:3000" : "https://app.escoapesca.it";
const headers = {
  "Access-Control-Allow-Origin": origin,
  "Access-Control-Allow-Headers": "authorization, apikey, x-client-info, content-type, x-supabase-api-version",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Cache-Control": "no-store",
  "Content-Type": "application/json",
};
const json = (code: string, status = 200) =>
  new Response(JSON.stringify({ code }), { status, headers });

async function screened(password: string) {
  // SHA-1 is exclusively for the Pwned Passwords range protocol.
  const digest = await crypto.subtle.digest("SHA-1", new TextEncoder().encode(password));
  const hash = Array.from(new Uint8Array(digest), b => b.toString(16).padStart(2, "0")).join("").toUpperCase();
  const response = await fetch(`https://api.pwnedpasswords.com/range/${hash.slice(0, 5)}`, {
    headers: { "Add-Padding": "true", "User-Agent": "EscoAPesca-PasswordCheck" },
    redirect: "error", signal: AbortSignal.timeout(7000),
  });
  if (response.status !== 200) throw new Error("unavailable");
  const lines = (await response.text()).trim().split(/\r?\n/);
  if (lines.length < 800 || !lines.every(l => /^[A-F0-9]{35}:\d+$/i.test(l))) throw new Error("invalid range");
  return !lines.some(l => l.slice(0,35).toUpperCase() === hash.slice(5) && Number(l.slice(36)) > 0);
}

async function auth(path: string, bearer: string | null, method = "GET", data?: object) {
  const h = new Headers({ apikey: publicKey, "Content-Type": "application/json" });
  if (bearer) h.set("Authorization", bearer);
  return fetch(base + "/auth/v1/" + path, {
    method, headers: h, body: data && JSON.stringify(data),
    redirect: "error", signal: AbortSignal.timeout(12000),
  });
}

// The service credential is scoped to this fixed RPC call. Never forward a
// caller-selected path, user bearer or password to the privileged endpoint.
async function issue(email: string | null, userId: string | null) {
  const h = new Headers({ apikey: service, "Content-Type": "application/json" });
  if (!service.startsWith("sb_secret_")) h.set("Authorization", "Bearer " + service);
  const response = await fetch(base + "/rest/v1/rpc/issue_password_approval", {
    method: "POST", headers: h, redirect: "error", signal: AbortSignal.timeout(5000),
    body: JSON.stringify({ p_email: email, p_user_id: userId }),
  });
  if (!response.ok) throw new Error("approval unavailable");
  const ticket = await response.json();
  if (ticket !== null && (typeof ticket !== "string" || ticket.length !== 72)) throw new Error("invalid approval");
  return ticket;
}

function readProfile(data: Record<string, unknown>) {
  const { display_name, province_code, municipality_name, age_band } = data;
  if (data.adult_confirmed !== true || data.privacy_accepted !== true || data.terms_accepted !== true ||
      typeof display_name !== "string" || display_name.trim().length < 2 || display_name.length > 100 ||
      typeof municipality_name !== "string" || !municipality_name.trim() || municipality_name.length > 150 ||
      typeof province_code !== "string" || !["FR","LT","RI","RM","VT"].includes(province_code) ||
      typeof age_band !== "string" || !["18_24","25_34","35_44","45_54","55_64","65_plus"].includes(age_band)) return null;
  return { display_name: display_name.trim(), province_code, municipality_name: municipality_name.trim(),
    age_band, adult_confirmed: true, privacy_accepted: true, terms_accepted: true };
}

export async function guard(request: Request) {
  if (local && !["/password-guard", "/functions/v1/password-guard"].includes(new URL(request.url).pathname))
    return json("invalid", 404);
  if (request.method === "OPTIONS") return new Response(null, { status: 204, headers });
  if (request.method !== "POST") return json("invalid", 405);
  const key = request.headers.get("apikey");
  if (!key || (key !== legacy && !Object.values(keys).includes(key))) return json("invalid_key", 401);
  if (!request.headers.get("content-type")?.startsWith("application/json") ||
      Number(request.headers.get("content-length")) > 8192) return json("invalid", 400);
  try {
    const raw = await request.text();
    if (raw.length > 8192) return json("invalid", 400);
    const input = JSON.parse(raw);
    const { action, password } = input;
    if (typeof password !== "string" || Array.from(password).length < 10 ||
        new TextEncoder().encode(password).length > 72 || password.includes("\0")) return json("length", 422);
    let userId: string | null = null;
    let email: string | null = null;
    let profile = null;
    let bearer = null;
    let path = "user";
    if (action === "update") {
      bearer = request.headers.get("authorization");
      if (!bearer || !/^Bearer [\w.-]+$/i.test(bearer)) return json("session", 401);
      const current = await auth("user", bearer);
      if (!current.ok) return json("session", 401);
      userId = (await current.json()).id;
      if (!userId) return json("session", 401);
    } else if (action === "signup") {
      if (typeof input.email !== "string" || input.email.length > 320 ||
          !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(input.email.trim())) return json("invalid", 400);
      email = input.email.trim();
      profile = readProfile(input.data ?? {});
      if (!profile) return json("invalid", 400);
      const redirect = new URL("/profilo", origin);
      const next = input.returnTo;
      if (typeof next === "string" && next.length <= 512 && /^\/(?![\/\\])/.test(next))
        redirect.searchParams.set("returnTo", next);
      path = "signup?redirect_to=" + encodeURIComponent(redirect.href);
    } else return json("invalid", 400);

    if (!await screened(password)) return json("leaked", 422);
    const ticket = await issue(email, userId);
    if (!ticket) return json("rate", 429);
    // Construct the exact Auth operation here. No user-controlled metadata,
    // UUID, override URL or alternate password may replace the screened value.
    const result = await auth(path, bearer, email ? "POST" : "PUT", {
      ...(email && { email }), password, data: { ...profile, _esco_password_ticket: ticket },
    });
    if (result.status === 429) return json("rate", 429);
    if (!result.ok) {
      const problem = await result.json().catch(() => ({}));
      if (problem.error_code === "same_password") return json("same", 422);
      if (problem.error_code === "weak_password") return json("weak", 422);
      if (problem.error_code === "user_already_exists") return json("ok");
      return json("unavailable", 503);
    }
    const autoConfirmed = email && (await result.json()).access_token;
    return json(autoConfirmed ? "confirmed" : "ok");
  } catch {
    return json("unavailable", 503);
  }
}

Deno.serve({ port: local ? 8081 : 8000 }, guard);
