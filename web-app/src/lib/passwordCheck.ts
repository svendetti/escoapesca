import { requireSupabase } from "./supabase";

type Request =
  | { action: "update"; password: string }
  | { action: "signup"; password: string; email: string; returnTo: string | null; data: Record<string, string | boolean> };

const problems: Record<string, string> = {
  leaked: "Questa password è comparsa in una violazione di dati. Scegline una diversa e unica.",
  length: "Usa almeno 10 caratteri e non superare 72 byte. Le lettere accentate e le emoji possono occupare più byte.",
  same: "Scegli una password diversa da quella attuale.",
  weak: "Scegli una password più sicura.",
  session: "Il link o la sessione non sono più validi. Accedi o richiedi un nuovo link.",
  rate: "Troppi tentativi. Attendi qualche minuto e riprova.",
  invalid: "Controlla i dati inseriti e riprova.",
};
const unavailable = "Verifica di sicurezza non disponibile. Riprova tra poco.";

export async function submitPassword(body: Request) {
  try {
    const { data, error } = await requireSupabase().functions.invoke("password-guard", { body });
    if (!error && (data?.code === "ok" || data?.code === "confirmed")) {
      return { confirmed: data.code === "confirmed", issue: null };
    }
    const result = error?.context instanceof Response ? await error.context.json() : data;
    const message = problems[result?.code];
    return { confirmed: false, issue: typeof message === "string" ? message : unavailable };
  } catch {
    // Never fall back to a direct Auth call, even if the guard is unavailable.
    return { confirmed: false, issue: unavailable };
  }
}
