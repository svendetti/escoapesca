// Fixed destination. Neither account identifiers nor browser headers are forwarded.
export async function POST(request: Request) {
  const headers = { "Cache-Control": "private, no-store", "Content-Type": "text/plain" };
  const prefix = request.headers.get("X-Password-Range") ?? "";
  const site = request.headers.get("Sec-Fetch-Site");
  if ((site && site !== "same-origin") || !/^[0-9A-F]{5}$/.test(prefix)) {
    return new Response(null, { status: 400, headers });
  }
  try {
    const response = await fetch(`https://api.pwnedpasswords.com/range/${prefix}`, {
      headers: { "Add-Padding": "true", "User-Agent": "EscoAPesca-PasswordCheck" },
      redirect: "error",
      signal: AbortSignal.timeout(5000),
    });
    if (response.status === 200 && response.headers.get("Content-Type")?.startsWith("text/plain")) {
      return new Response(response.body, { headers });
    }
  } catch {
    // Never log the prefix or include upstream diagnostics in the response.
  }
  return new Response(null, { status: 503, headers });
}
