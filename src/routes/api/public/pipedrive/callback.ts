import { createFileRoute } from "@tanstack/react-router";
import { exchangeCode, pdGet, redirectUriFor, saveTokens } from "@/lib/pipedrive.server";

export const Route = createFileRoute("/api/public/pipedrive/callback")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const url = new URL(request.url);
        let returnOrigin = url.origin;
        const back = (q: string) => Response.redirect(`${returnOrigin}/conexoes?${q}`, 302);
        try {
        const code = url.searchParams.get("code");
        const state = url.searchParams.get("state");
        if (url.searchParams.get("error")) return back("erro=autorizacao_negada");
        if (!code || !state) return back("erro=parametros_invalidos");

        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        // The state was created by an authenticated user; it is single-use and expires after 15 minutes.
        const { data: st, error: stateError } = await supabaseAdmin.from("oauth_states").delete().eq("state", state).select("user_id,organization_id,created_at,return_origin").maybeSingle();
        if (stateError) {
          console.error("Pipedrive callback state lookup failed", stateError.code);
          return back("erro=estado_expirado");
        }
        if (st?.return_origin && /^https:\/\/[a-z0-9.-]+\.lovable\.app$|^http:\/\/localhost(:\d+)?$/.test(st.return_origin)) returnOrigin = st.return_origin;
        if (!st || Date.now() - new Date(st.created_at).getTime() > 15 * 60 * 1000) return back("erro=estado_expirado");
        const { data: role, error: roleError } = await supabaseAdmin.rpc("org_role_of", { _org: st.organization_id, _user: st.user_id });
        if (roleError || (role !== "owner" && role !== "manager")) return back("erro=estado_expirado");

        try {
          const t = await exchangeCode(code, redirectUriFor(url.origin));
          const me = await pdGet<{ data: { name: string; company_name: string; company_domain: string } }>(
            { token: t.access_token, apiDomain: t.api_domain },
            "/users/me",
          );
          const { data: conn, error } = await supabaseAdmin
            .from("pipedrive_connections")
            .insert({
              organization_id: st.organization_id,
              connected_by: st.user_id,
              api_domain: t.api_domain,
              company_name: me.data.company_name,
              company_domain: me.data.company_domain,
              pipedrive_user_name: me.data.name,
            })
            .select("id")
            .single();
          if (error) throw error;
          await saveTokens(conn.id, t);
          const { error: preferenceError } = await supabaseAdmin.from("user_preferences").upsert({ user_id: st.user_id, active_connection_id: conn.id, active_organization_id: st.organization_id });
          if (preferenceError) throw preferenceError;
          return back(`conectado=${conn.id}`);
        } catch (e) {
          console.error("Pipedrive callback failed", e instanceof Error ? e.message : "unknown");
          return back("erro=troca_de_token");
        }
        } catch (e) {
          console.error("Pipedrive callback error", e instanceof Error ? e.message : "unknown");
          return back("erro=troca_de_token");
        }
      },
    },
  },
});
