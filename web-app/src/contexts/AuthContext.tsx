import { clearTripDrafts } from "../lib/tripDraft";
import { setPendingEmail } from "../lib/pendingEmail";
import type { Session, User } from "@supabase/supabase-js";
import { createContext, useContext, useEffect, useMemo, useState } from "react";
import type { ReactNode } from "react";
import { getSupabase } from "../lib/supabase";

type AuthContextValue = {
  session: Session | null;
  user: User | null;
  loading: boolean;
  configured: boolean;
  accountStatus: "active" | "disabled" | null;
  isAdmin: boolean;
};

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const supabase = getSupabase();
  const isSupabaseConfigured = Boolean(supabase);
  const [session, setSession] = useState<Session | null>(null);
  const [authLoading, setAuthLoading] = useState(isSupabaseConfigured);
  const [checkedUserId, setCheckedUserId] = useState<string | null>(null);
  const [accountStatus, setAccountStatus] = useState<"active" | "disabled" | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);

  useEffect(() => {
    if (!supabase) return;

    let active = true;
    void supabase.auth.getSession()
      .then(({ data, error }) => {
        if (!active) return;
        setSession(error ? null : data.session);
      })
      .catch(() => {
        if (active) setSession(null);
      })
      .finally(() => {
        if (active) setAuthLoading(false);
      });

    const { data: subscription } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      if (_event === "SIGNED_OUT") clearTripDrafts();
      setSession(nextSession);
      setAuthLoading(false);
      if (nextSession) setPendingEmail(null);
    });

    return () => {
      active = false;
      subscription.subscription.unsubscribe();
    };
  }, [supabase]);

  useEffect(() => {
    if (!supabase || !session?.user.id) {
      setAccountStatus(null);
      setIsAdmin(false);
      setCheckedUserId(null);
      return;
    }

    let active = true;
    const userId = session.user.id;
    void Promise.all([
      supabase.from("app_users").select("status").eq("id", session.user.id).maybeSingle(),
      supabase.from("user_roles").select("role").eq("user_id", session.user.id).eq("role", "admin").maybeSingle(),
    ]).then(([accountResult, roleResult]) => {
      if (!active) return;
      const status = accountResult.data?.status;
      setAccountStatus(status === "active" || status === "disabled" ? status : null);
      setIsAdmin(!roleResult.error && roleResult.data?.role === "admin");
    }).catch(() => {
      if (!active) return;
      setAccountStatus(null);
      setIsAdmin(false);
    }).finally(() => {
      if (active) setCheckedUserId(userId);
    });

    return () => { active = false; };
  }, [session?.user.id, supabase]);

  // Never reuse another account’s role while the next session is being checked.
  const accessLoading = Boolean(session && checkedUserId !== session.user.id);
  const value = useMemo<AuthContextValue>(() => ({
    session,
    user: session?.user ?? null,
    loading: authLoading || accessLoading,
    configured: isSupabaseConfigured,
    accountStatus: session && !accessLoading ? accountStatus : null,
    isAdmin: Boolean(session && !accessLoading && accountStatus === "active" && isAdmin),
  }), [accessLoading, accountStatus, authLoading, isAdmin, isSupabaseConfigured, session]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error("useAuth deve essere usato dentro AuthProvider");
  return context;
}
