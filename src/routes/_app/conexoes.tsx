import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { CheckCircle2, Clock } from "lucide-react";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { PageHeader, Panel } from "@/components/app/ui";
import { useWorkspace } from "@/components/app/data";
import { useAuth } from "@/hooks/useAuth";
import { disconnectPipedrive, getPipedriveMetadata, setActive, startPipedriveOAuth, updateConnectionMapping } from "@/lib/pipedrive.functions";
import { enableWebhook } from "@/lib/webhook.functions";
import { useSingleFlight } from "@/hooks/use-single-flight";

export const Route = createFileRoute("/_app/conexoes")({
  validateSearch: z.object({ conectado: z.string().optional(), erro: z.string().optional() }),
  head: () => ({ meta: [{ title: "Conexões Pipedrive — Dash Ávora" }, { name: "description", content: "Conecte e configure contas Pipedrive." }, { property: "og:title", content: "Conexões Pipedrive — Dash Ávora" }, { property: "og:description", content: "Conecte e configure contas Pipedrive." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  component: Page,
});

const ERRORS: Record<string, string> = {
  autorizacao_negada: "A autorização foi cancelada no Pipedrive.",
  parametros_invalidos: "Retorno do Pipedrive incompleto. Tente novamente.",
  estado_expirado: "O link de conexão expirou. Tente novamente.",
  troca_de_token: "O Pipedrive não confirmou a autorização. Verifique as credenciais do aplicativo.",
};
const NONE = "__none";

function Page() {
  const search = Route.useSearch();
  const navigate = useNavigate();
  const ws = useWorkspace();
  const qc = useQueryClient();
  const start = useServerFn(startPipedriveOAuth);
  const update = useServerFn(updateConnectionMapping);
  const remove = useServerFn(disconnectPipedrive);
  const activate = useServerFn(setActive);
  const enableEvents = useServerFn(enableWebhook);
  const { busy, run } = useSingleFlight();
  const conn = ws.data?.activeConnection ?? null;
  const { user } = useAuth();
  const readMetadata = useServerFn(getPipedriveMetadata);
  const pd = useQuery({
    queryKey: ["pipedrive-metadata", conn?.id, user?.id],
    enabled: !!conn && !!user,
    staleTime: 120_000,
    queryFn: () => {
      if (!conn) throw new Error("Conexão não selecionada");
      return readMetadata({ data: { connectionId: conn.id } });
    },
  });
  const canManage = ws.data?.role === "owner" || ws.data?.role === "manager";

  useEffect(() => {
    if (search.conectado) toast.success("Pipedrive conectado");
    if (search.erro) toast.error(ERRORS[search.erro] ?? "Falha na conexão");
    if (search.conectado || search.erro) {
      qc.invalidateQueries({ queryKey: ["workspace"] });
      navigate({ to: "/conexoes", search: {}, replace: true });
    }
  }, [search.conectado, search.erro, qc, navigate]);

  const connect = () => run(async () => { try {
      const organizationId = ws.data?.activeOrgId;
      if (!organizationId) throw new Error("Selecione uma clínica.");
      const { url } = await start({ data: { organizationId } });
      window.location.href = url;
    } catch (e) {
      toast.error((e as Error).message);
    } });
  const save = (patch: Parameters<typeof update>[0]["data"]) => run(async () => { try {
      await update({ data: patch });
      await qc.invalidateQueries({ queryKey: ["workspace"] });
      toast.success("Mapeamento salvo");
    } catch (e) { toast.error((e as Error).message); } });

  const stagesOf = (pid?: number | null) => (pd.data?.stages ?? []).filter((s) => !pid || s.pipelineId === pid).sort((a, b) => a.pipelineId - b.pipelineId || a.order - b.order);

  return (
    <>
      <PageHeader title="Conexões Pipedrive" description="Autorização oficial via OAuth. Nenhuma chave de API é solicitada." actions={
        canManage && ws.data?.appConfigured ? <Button onClick={connect} disabled={busy}>{conn ? "Conectar outra conta" : "Conectar Pipedrive"}</Button> : undefined
      } />

      {ws.data && !ws.data.appConfigured && (
        <Panel>
          <div className="flex items-start gap-3">
            <Clock className="mt-0.5 h-5 w-5 text-warning" />
            <div>
              <div className="font-medium">Conexão pendente de configuração</div>
              <p className="mt-1 text-sm text-muted-foreground">O administrador da plataforma ainda não cadastrou as credenciais do aplicativo Pipedrive. Assim que forem cadastradas, o botão “Conectar Pipedrive” aparece aqui.</p>
            </div>
          </div>
        </Panel>
      )}

      {ws.data?.connections.map((c) => (
        <Panel key={c.id} title={c.company_name ?? "Conta Pipedrive"} action={
          <div className="flex items-center gap-2">
            {c.id === conn?.id ? <Badge variant="secondary"><CheckCircle2 className="mr-1 h-3 w-3" />Ativa</Badge> :
              <Button size="sm" variant="outline" disabled={busy} onClick={() => run(async () => { try { await activate({ data: { connectionId: c.id } }); await qc.invalidateQueries({ queryKey: ["workspace"] }); } catch (e) { toast.error((e as Error).message); } })}>Usar esta</Button>}
            {ws.data?.role === "owner" && (
              <Button size="sm" variant="ghost" disabled={busy} onClick={() => {
                if (!confirm("Remover esta conexão?")) return;
                void run(async () => { try { await remove({ data: { connectionId: c.id } }); await qc.invalidateQueries({ queryKey: ["workspace"] }); } catch (e) { toast.error((e as Error).message); } });
              }}>Remover</Button>
            )}
          </div>
        }>
          <dl className="grid grid-cols-2 gap-4 text-sm sm:grid-cols-4">
            <div><dt className="text-xs text-muted-foreground">Domínio</dt><dd>{c.company_domain}.pipedrive.com</dd></div>
            <div><dt className="text-xs text-muted-foreground">Autorizado por</dt><dd>{c.pipedrive_user_name}</dd></div>
            <div><dt className="text-xs text-muted-foreground">Conectado em</dt><dd>{new Date(c.created_at).toLocaleDateString("pt-BR")}</dd></div>
            <div><dt className="text-xs text-muted-foreground">Última leitura</dt><dd>{c.last_synced_at ? new Date(c.last_synced_at).toLocaleString("pt-BR") : "—"}</dd></div>
          </dl>
          {canManage && <div className="mt-4"><Button size="sm" variant="outline" disabled={busy || !!c.webhook_id} onClick={() => run(async () => { try { await enableEvents({ data: { connectionId: c.id } }); await qc.invalidateQueries({ queryKey: ["workspace"] }); toast.success("Coleta de eventos futuros ativada"); } catch (e) { toast.error((e as Error).message); } })}>{c.webhook_id ? "Eventos futuros ativados" : "Ativar eventos futuros"}</Button></div>}
        </Panel>
      ))}

      {pd.error && <p role="alert" className="text-sm text-destructive">{pd.error.message}</p>}
      {conn && pd.data && (
        <Panel title="Mapeamento de indicadores">
          <p className="mb-4 text-sm text-muted-foreground">Indique quais etapas representam agendamento e comparecimento, e qual campo guarda a origem do lead.</p>
          <div className="grid gap-4 sm:grid-cols-2">
            <MapSelect label="Pipeline principal" value={conn.primary_pipeline_id} disabled={!canManage}
              options={pd.data.pipelines.map((p) => ({ v: String(p.id), l: p.name }))}
              onChange={(v) => save({ connectionId: conn.id, primary_pipeline_id: v ? Number(v) : null, scheduled_stage_id: null, attended_stage_id: null })} />
            <MapSelect label="Campo de origem do lead" value={conn.source_field_key} disabled={!canManage}
              options={pd.data.fields.map((f) => ({ v: f.key, l: f.name }))}
              onChange={(v) => save({ connectionId: conn.id, source_field_key: v })} />
            <MapSelect label="Etapa de agendamento" value={conn.scheduled_stage_id} disabled={!canManage}
              options={stagesOf(conn.primary_pipeline_id).map((s) => ({ v: String(s.id), l: s.name }))}
              onChange={(v) => save({ connectionId: conn.id, scheduled_stage_id: v ? Number(v) : null })} />
            <MapSelect label="Etapa de comparecimento" value={conn.attended_stage_id} disabled={!canManage}
              options={stagesOf(conn.primary_pipeline_id).map((s) => ({ v: String(s.id), l: s.name }))}
              onChange={(v) => save({ connectionId: conn.id, attended_stage_id: v ? Number(v) : null })} />
          </div>
        </Panel>
      )}
    </>
  );
}

function MapSelect({ label, value, options, onChange, disabled }: {
  label: string; value: string | number | null; options: { v: string; l: string }[]; onChange: (v: string | null) => void; disabled?: boolean | undefined;
}) {
  return (
    <div className="space-y-1.5">
      <div className="text-xs font-medium text-muted-foreground">{label}</div>
      <Select value={value === null || value === undefined ? NONE : String(value)} onValueChange={(v) => onChange(v === NONE ? null : v)} disabled={!!disabled}>
        <SelectTrigger><SelectValue /></SelectTrigger>
        <SelectContent>
          <SelectItem value={NONE}>Não definido</SelectItem>
          {options.map((o) => <SelectItem key={o.v} value={o.v}>{o.l}</SelectItem>)}
        </SelectContent>
      </Select>
    </div>
  );
}
