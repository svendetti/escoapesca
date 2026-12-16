import { requireSupabase } from "./supabase";

type Action =
  | "preferences"
  | "blocks"
  | "block"
  | "unblock"
  | "alerts"
  | "reports"
  | "resolve"
  | "profile"
  | "report"
  | "send"
  | "chat"
  | "summaries";

export async function community<T>(action: Action, trip?: string, target?: string, text?: string) {
  const { data, error } = await requireSupabase().rpc("community_action", {
    p_action: action,
    p_trip: trip ?? null,
    p_target: target ?? null,
    p_text: text ?? null,
  });
  if (error) throw error;
  return data as T;
}
