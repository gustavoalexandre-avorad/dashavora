import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import type { Session, User } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";
import { useQueryClient } from "@tanstack/react-query";
import { resetIdentityCache } from "@/lib/auth-cache";

interface AuthState { user: User | null; session: Session | null; loading: boolean }
const Ctx = createContext<AuthState>({ user: null, session: null, loading: true });

export function AuthProvider({ children }: { children: ReactNode }) {
  const client = useQueryClient();
  const [state, setState] = useState<AuthState>({ user: null, session: null, loading: true });
  useEffect(() => {
    let identity: string | null = null;
    let eventSeen = false;
    let mounted = true;
    const apply = (session: Session | null) => {
      if (!mounted) return;
      const next = session?.user.id ?? null;
      resetIdentityCache(client, identity, next);
      identity = next;
      setState({ session, user: session?.user ?? null, loading: false });
    };
    const { data: sub } = supabase.auth.onAuthStateChange((event, session) => {
      eventSeen = true;
      if (event === "TOKEN_REFRESHED") return;
      apply(session);
    });
    supabase.auth.getSession().then(({ data }) => { if (!eventSeen) apply(data.session); });
    return () => { mounted = false; sub.subscription.unsubscribe(); };
  }, [client]);
  return <Ctx.Provider value={state}>{children}</Ctx.Provider>;
}
export const useAuth = () => useContext(Ctx);
