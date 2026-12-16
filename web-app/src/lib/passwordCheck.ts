const unavailable = "Verifica di sicurezza non disponibile. Riprova tra poco.";

// SHA-1 is required by the Pwned Passwords range protocol, not used for storage.
// Check only a submitted new password. Never check login attempts or partial input.
export async function newPasswordIssue(password: string): Promise<string | null> {
  if (!globalThis.crypto?.subtle) return "Apri EscoAPesca in HTTPS per verificare la password.";
  try {
    const bytes = await crypto.subtle.digest("SHA-1", new TextEncoder().encode(password));
    const hash = Array.from(new Uint8Array(bytes), b => b.toString(16).padStart(2, "0")).join("").toUpperCase();
    const response = await fetch(`https://api.pwnedpasswords.com/range/${hash.slice(0, 5)}`, {
      headers: { "Add-Padding": "true" },
      referrerPolicy: "no-referrer",
      credentials: "omit",
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(8000),
    });
    if (response.status !== 200) return unavailable;
    const entries = (await response.text()).trim().split(/\r?\n/);
    if (!entries.every(line => /^[A-F0-9]{35}:\d+$/i.test(line))) return unavailable;
    const suffix = hash.slice(5);
    const leaked = entries.some(line => line.slice(0, 35).toUpperCase() === suffix && Number(line.slice(36)) > 0);
    return leaked ? "Questa password è comparsa in una violazione di dati. Scegline una diversa e unica." : null;
  } catch {
    return unavailable;
  }
}
