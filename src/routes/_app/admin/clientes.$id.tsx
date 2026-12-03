import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { ArrowLeft, KeyRound, Power, Trash2, UserMinus, LayoutDashboard } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { PageHeader, Panel, SimpleTable } from "@/components/app/ui";
import { ClientForm } from "@/components/app/ClientForm";
import { AccessLink, ROLE_LABELS, lastAccess } from "@/components/app/access-ui";
import { adminAddUser, adminDeleteClient, adminGetClient, adminSaveClient, adminSetClientStatus, adminSetClientTabs, adminUpdateUser } from "@/lib/admin.functions";
import { ACCOUNT_TABS, PANEL_TABS } from "@/lib/panel-tabs";
import { useAuth } from "@/hooks/useAuth";
import { setActive } from "@/lib/pipedrive.functions";
import { useSingleFlight } from "@/hooks/use-single-flight";

export const Route = createFileRoute("/_app/admin/clientes/$id")({
  head: () => ({ meta: [{ title: "Cliente — Administração Dash Ávora" }, { name: "description", content: "Dados, usuários e acessos do cliente." }, { property: "og:title", content: "Cliente — Administração Dash Ávora" }, { property: "og:description", content: "Dados, usuários e acessos do cliente." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }, { name: "robots", content: "noindex" }] }),
  component: ClientPage,
});

const ACTIONS: Record<string, string> = { "client.created": "Cliente criado", "client.updated": "Cliente editado", "client.blocked": "Cliente bloqueado", "client.activated": "Cliente ativado", "user.created": "Usuário criado", "user.activate": "Usuário ativado", "user.disable": "Usuário desativado", "user.remove": "Usuário removido", "user.role": "Nível alterado", "user.reset": "Link de senha gerado", "client.tabs": "Abas alteradas" };
type Role = "owner" | "manager" | "operator";

function ClientPage() {
  const { id } = Route.useParams();
  const { user } = useAuth();
  const [memberPage, setMemberPage] = useState(0);
  const get = useServerFn(adminGetClient), save = useServerFn(adminSaveClient), setStatus = useServerFn(adminSetClientStatus), del = useServerFn(adminDeleteClient), add = useServerFn(adminAddUser), upd = useServerFn(adminUpdateUser), setTabs = useServerFn(adminSetClientTabs);
  const q = useQuery({ queryKey: ["admin", "client", id, user?.id, memberPage], queryFn: () => get({ data: { id, page: memberPage } }), enabled: !!user, staleTime: 30_000, placeholderData: (prev) => prev });
  const qc = useQueryClient(), navigate = useNavigate();
  const activate = useServerFn(setActive);
  const { busy, run: once } = useSingleFlight();
  const [url, setUrl] = useState("");
  const [email, setEmail] = useState(""), [name, setName] = useState(""), [role, setRole] = useState<Role>("owner");
  function run(action: () => Promise<unknown>, ok?: string) { return once(async () => { try { await action(); await qc.invalidateQueries({ queryKey: ["admin"] }); if (ok) toast.success(ok); } catch (e) { toast.error((e as Error).message); } }); }
  if (q.error) return <p role="alert" className="text-sm text-destructive">{q.error.message}</p>;
  if (!q.data) return <p className="text-sm text-muted-foreground">Carregando…</p>;
  const { client, members, logs } = q.data;
  const blocked = client.status === "blocked";
  const hasAdmin = members.some((m) => m.role === "owner");
  return <>
    <Link to="/admin" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"><ArrowLeft className="h-4 w-4" /> Clientes</Link>
    <PageHeader title={client.name} description={`Identificador: ${client.slug ?? "—"}`} actions={<div className="flex gap-2">
      <Badge variant={blocked ? "destructive" : "secondary"} className="self-center">{blocked ? "Bloqueado" : "Ativo"}</Badge>
      <Button variant="outline" disabled={busy || blocked} onClick={() => run(async () => {
        await activate({ data: { organizationId: id, connectionId: null } });
        await qc.invalidateQueries({ queryKey: ["workspace"] });
        await navigate({ to: "/dashboard" });
      })}><LayoutDashboard className="h-4 w-4" /> Ver painéis</Button>
      <Button variant="outline" disabled={busy} onClick={() => { if (blocked || confirm("Bloquear este cliente? Todos os usuários perdem o acesso imediatamente.")) run(() => setStatus({ data: { id, status: blocked ? "active" : "blocked" } }), blocked ? "Cliente ativado" : "Cliente bloqueado"); }}><Power className="h-4 w-4" /> {blocked ? "Ativar" : "Bloquear"}</Button>
      <Button variant="destructive" disabled={busy} onClick={() => { if (prompt(`Esta ação exclui o cliente, suas conexões e relatórios salvos. Digite ${client.slug ?? client.name} para confirmar.`) === (client.slug ?? client.name)) run(async () => { await del({ data: { id } }); await navigate({ to: "/admin" }); }, "Cliente excluído"); }}><Trash2 className="h-4 w-4" /> Excluir</Button>
    </div>} />
    <Tabs defaultValue="users">
      <TabsList><TabsTrigger value="users">Usuários e Acessos</TabsTrigger><TabsTrigger value="data">Dados do cliente</TabsTrigger><TabsTrigger value="tabs">Abas do painel</TabsTrigger><TabsTrigger value="logs">Registro de ações</TabsTrigger></TabsList>
      <TabsContent value="users" className="space-y-6">
        {!hasAdmin && <p className="rounded-md border border-primary/40 bg-accent p-3 text-sm text-accent-foreground">Este cliente ainda não tem administrador. Adicione o primeiro abaixo.</p>}
        <Panel title="Usuários e Acessos">
          <SimpleTable empty="Nenhum usuário." rows={members} cols={[
            { label: "Usuário", cell: (m) => <div><div className="font-medium">{m.full_name ?? m.email}</div><div className="text-xs text-muted-foreground">{m.email}</div></div> },
            { label: "Nível", cell: (m) => <Select value={m.role} disabled={busy || m.user_id === user?.id} onValueChange={(v) => run(() => upd({ data: { organizationId: id, userId: m.user_id, action: "role", role: v as Role } }), "Nível alterado")}><SelectTrigger aria-label={`Nível de ${m.email}`} className="w-40"><SelectValue /></SelectTrigger><SelectContent>{(["owner", "manager", "operator"] as const).map((r) => <SelectItem key={r} value={r}>{ROLE_LABELS[r]}</SelectItem>)}</SelectContent></Select> },
            { label: "Status", cell: (m) => <Badge variant={m.status === "active" ? "secondary" : "destructive"}>{m.status === "active" ? "Ativo" : "Desativado"}</Badge> },
            { label: "Último acesso", cell: (m) => lastAccess(m.last_sign_in_at) },
            { label: "", cell: (m) => m.user_id !== user?.id && <div className="flex justify-end gap-1">
              <Button size="icon" variant="ghost" disabled={busy} aria-label={`Link de senha para ${m.email}`} onClick={() => run(async () => { const r = await upd({ data: { organizationId: id, userId: m.user_id, action: "reset" } }); if (r.url) setUrl(r.url); })}><KeyRound className="h-4 w-4" /></Button>
              <Button size="icon" variant="ghost" disabled={busy} aria-label={`${m.status === "active" ? "Desativar" : "Ativar"} ${m.email}`} onClick={() => { if (m.status !== "active" || confirm("Desativar este usuário? Ele não conseguirá mais entrar.")) run(() => upd({ data: { organizationId: id, userId: m.user_id, action: m.status === "active" ? "disable" : "activate" } })); }}><Power className="h-4 w-4" /></Button>
              <Button size="icon" variant="ghost" disabled={busy} aria-label={`Remover ${m.email}`} onClick={() => { if (confirm("Remover este usuário do cliente?")) run(() => upd({ data: { organizationId: id, userId: m.user_id, action: "remove" } }), "Usuário removido"); }}><UserMinus className="h-4 w-4" /></Button>
            </div> },
          ]} />
          <div className="mt-3 flex gap-2"><Button variant="outline" disabled={!memberPage || q.isFetching} onClick={() => setMemberPage(memberPage - 1)}>Anterior</Button><Button variant="outline" disabled={!q.data.hasMore || q.isFetching} onClick={() => setMemberPage(memberPage + 1)}>Próxima</Button></div>
          <form className="mt-6 flex flex-wrap gap-2" onSubmit={(e) => { e.preventDefault(); run(async () => { const r = await add({ data: { organizationId: id, email, fullName: name, role } }); setUrl(r.url); setEmail(""); setName(""); setRole("operator"); }, "Usuário criado"); }}>
            <Input aria-label="Nome do usuário" placeholder="Nome" required minLength={2} value={name} onChange={(e) => setName(e.target.value)} className="min-w-40 flex-1" />
            <Input aria-label="E-mail do usuário" placeholder="E-mail" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} className="min-w-48 flex-1" />
            <Select value={role} onValueChange={(v) => setRole(v as Role)}><SelectTrigger aria-label="Nível de acesso" className="w-40"><SelectValue /></SelectTrigger><SelectContent>{(["owner", "manager", "operator"] as const).map((r) => <SelectItem key={r} value={r}>{ROLE_LABELS[r]}</SelectItem>)}</SelectContent></Select>
            <Button type="submit" disabled={busy}>Adicionar usuário</Button>
          </form>
          {url && <AccessLink url={url} />}
        </Panel>
      </TabsContent>
      <TabsContent value="data"><Panel title="Dados do cliente">
        <ClientForm key={client.id + client.status} busy={busy} submitLabel="Salvar alterações" initial={{ name: client.name, responsible_name: client.responsible_name ?? "", contact_email: client.contact_email ?? "", phone: client.phone ?? "", slug: client.slug ?? "", status: client.status === "blocked" ? "blocked" : "active", max_users: client.max_users }} onSubmit={(v) => run(() => save({ data: { ...v, id } }), "Cliente atualizado")} />
      </Panel></TabsContent>
      <TabsContent value="tabs"><Panel title="Abas visíveis para este cliente">
        <ClientTabsForm key={`${client.id}:${client.hidden_tabs.join(",")}`} busy={busy} hidden={client.hidden_tabs} onSave={(hidden) => run(async () => { await setTabs({ data: { id, hidden_tabs: hidden } }); await qc.invalidateQueries({ queryKey: ["workspace"] }); }, "Abas atualizadas")} />
      </Panel></TabsContent>
      <TabsContent value="logs"><Panel title="Registro de ações">
        <SimpleTable empty="Nenhuma ação registrada." rows={logs} cols={[
          { label: "Data", cell: (l) => new Date(l.created_at).toLocaleString("pt-BR") },
          { label: "Ação", cell: (l) => ACTIONS[l.action] ?? l.action },
          { label: "Usuário afetado", cell: (l) => l.target_email ?? "—" },
        ]} />
      </Panel></TabsContent>
    </Tabs>
  </>;
}

/** Sidebar tabs this client keeps. At least one must stay visible. */
function ClientTabsForm({ hidden, busy, onSave }: { hidden: string[]; busy: boolean; onSave: (hidden: string[]) => void }) {
  const [off, setOff] = useState<string[]>(hidden);
  const toggle = (to: string) => setOff((cur) => (cur.includes(to) ? cur.filter((x) => x !== to) : [...cur, to]));
  const total = PANEL_TABS.length + ACCOUNT_TABS.length;
  const visible = total - off.length;
  const changed = off.length !== hidden.length || off.some((to) => !hidden.includes(to));
  const group = (tabs: readonly { to: string; label: string }[]) => tabs.map((t) => {
    const id = `client-tab${t.to.replace(/[^a-z0-9]/gi, "-")}`;
    return <label key={t.to} htmlFor={id} className="flex items-center gap-2 text-sm">
      <Checkbox id={id} checked={!off.includes(t.to)} onCheckedChange={() => toggle(t.to)} />
      <span>{t.label}</span>
    </label>;
  });
  return <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); onSave(off); }}>
    <p className="text-sm text-muted-foreground">Desmarque as abas que este cliente não deve ver no menu.</p>
    <div className="space-y-2">
      <div className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">Painéis</div>
      <div className="grid gap-2 sm:grid-cols-2">{group(PANEL_TABS)}</div>
    </div>
    <div className="space-y-2">
      <div className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">Conta</div>
      <div className="grid gap-2 sm:grid-cols-2">{group(ACCOUNT_TABS)}</div>
    </div>
    <div className="flex items-center justify-between gap-3">
      <p className="text-xs text-muted-foreground">{visible} de {total} abas visíveis.</p>
      <Button type="submit" disabled={busy || !changed || visible < 1}>Salvar abas</Button>
    </div>
  </form>;
}
