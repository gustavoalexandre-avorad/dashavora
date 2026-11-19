import { createFileRoute } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { PageHeader, Panel } from "@/components/app/ui";
import { useWorkspace } from "@/components/app/data";
import { useAuth } from "@/hooks/useAuth";
import { setActive } from "@/lib/pipedrive.functions";
import { MembersPanel } from "@/components/app/MembersPanel";

export const Route = createFileRoute("/_app/configuracoes")({
  head: () => ({ meta: [{ title: "Configurações — Clinilytics" }, { name: "description", content: "Conta, clínica e preferências." }, { property: "og:title", content: "Configurações — Clinilytics" }, { property: "og:description", content: "Conta, clínica e preferências." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  component: Page,
});

const ROLE: Record<string, string> = { owner: "Proprietário da clínica", manager: "Gestor comercial", operator: "Usuário operacional" };

function Page() {
  const { user } = useAuth();
  const ws = useWorkspace();
  const qc = useQueryClient();
  const activate = useServerFn(setActive);
  return (
    <>
      <PageHeader title="Configurações" />
      <Panel title="Conta">
        <dl className="grid gap-4 text-sm sm:grid-cols-2">
          <div><dt className="text-xs text-muted-foreground">E-mail</dt><dd>{user?.email}</dd></div>
          <div><dt className="text-xs text-muted-foreground">Seu perfil</dt><dd>{ws.data?.role ? ROLE[ws.data.role] : "—"}</dd></div>
        </dl>
      </Panel>
      <Panel title="Clínica ativa">
        <Select value={ws.data?.activeOrgId ?? ""} onValueChange={async (v) => { await activate({ data: { organizationId: v, connectionId: null } }); qc.invalidateQueries(); }}>
          <SelectTrigger className="max-w-sm"><SelectValue /></SelectTrigger>
          <SelectContent>{ws.data?.orgs.map((o) => <SelectItem key={o.id} value={o.id}>{o.name} · {ROLE[o.role]}</SelectItem>)}</SelectContent>
        </Select>
      </Panel>
      {ws.data?.activeOrgId && (ws.data.role === "owner" || ws.data.role === "manager") && <MembersPanel key={ws.data.activeOrgId} organizationId={ws.data.activeOrgId} role={ws.data.role} />}
    </>
  );
}
