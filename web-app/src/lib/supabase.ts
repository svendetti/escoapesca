import { createClient, type SupabaseClient } from "@supabase/supabase-js";

type PublicRuntimeConfig = {
  supabaseUrl?: string;
  supabasePublishableKey?: string;
};

let supabase: SupabaseClient | null = null;

// Startup and push handlers can import this module before the server props arrive.
export function configureSupabase(config: PublicRuntimeConfig = {}) {
  if (supabase) return;
  const url = config.supabaseUrl?.trim() || import.meta.env.VITE_SUPABASE_URL?.trim();
  const key = config.supabasePublishableKey?.trim() || import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY?.trim();
  if (!url || !key) return;

  supabase = createClient(url, key, {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
    },
  });
}

export function getSupabase() {
  return supabase;
}

export function requireSupabase() {
  if (!supabase) {
    throw new Error("Il servizio è temporaneamente indisponibile. Riprova tra poco.");
  }
  return supabase;
}
