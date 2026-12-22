import { createFileRoute } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { PageHeader, Panel } from "@/components/app/ui";
import { useWorkspace } from "@/components/app/data";
import { useAuth } from "@/hooks/useAuth";
import { setActive } from "@/lib/pipedrive.functions";
import { MembersPanel } from "@/components/app/MembersPanel";
import { MonthlyGoalSettings } from "@/components/app/MonthlyGoal";
import { toast } from "sonner";
import { useSingleFlight } from "@/hooks/use-single-flight";

export const Route = createFileRoute("/_app/configuracoes")({
  head: () => ({ meta: [{ title: "Configurações — Dash Ávora" }, { name: "description", content: "Conta, clínica e preferências." }, { property: "og:title", content: "Configurações — Dash Ávora" }, { property: "og:description", content: "Conta, clínica e preferências." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  component: Page,
});

const ROLE: Record<string, string> = { owner: "Admin do cliente", manager: "Gerente", operator: "Usuário" };

function Page() {
  const { user } = useAuth();
  const ws = useWorkspace();
  const qc = useQueryClient();
  const activate = useServerFn(setActive);
  const { busy, run } = useSingleFlight();
  return (
    <>
      <PageHeader title="Configurações" />
      <Panel title="Conta">
        <dl className="grid gap-4 text-sm sm:grid-cols-2">
          <div><dt className="text-xs text-muted-foreground">E-mail</dt><dd>{user?.email}</dd></div>
          <div><dt className="text-xs text-muted-foreground">Seu perfil</dt><dd>{ws.data?.platformAdmin ? "Administrador da plataforma" : ws.data?.role ? ROLE[ws.data.role] : "—"}</dd></div>
        </dl>
      </Panel>
      <Panel title="Clínica ativa">
        <Select value={ws.data?.activeOrgId ?? ""} disabled={busy} onValueChange={(v) => void run(async () => { try { await activate({ data: { organizationId: v, connectionId: null } }); await qc.invalidateQueries({ queryKey: ["workspace"] }); } catch (e) { toast.error(e instanceof Error ? e.message : "Não foi possível trocar a clínica."); } })}>
          <SelectTrigger className="max-w-sm"><SelectValue /></SelectTrigger>
          <SelectContent>{ws.data?.orgs.map((o) => <SelectItem key={o.id} value={o.id}>{o.name}{o.role ? ` · ${ROLE[o.role]}` : ""}</SelectItem>)}</SelectContent>
        </Select>
      </Panel>
      {ws.data?.activeOrgId && ws.data.activeConnection && <MonthlyGoalSettings
        key={ws.data.activeOrgId + ":" + ws.data.activeConnection.id} organizationId={ws.data.activeOrgId}
        connectionId={ws.data.activeConnection.id} canEdit={ws.data.platformAdmin || ws.data.role === "owner" || ws.data.role === "manager"} />}
      {ws.data?.activeOrgId && (ws.data.role === "owner" || ws.data.role === "manager") && <MembersPanel key={ws.data.activeOrgId} organizationId={ws.data.activeOrgId} role={ws.data.role} />}
    </>
  );
}
