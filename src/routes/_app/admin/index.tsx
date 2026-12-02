import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { PageHeader, Panel, SimpleTable } from "@/components/app/ui";
import { ClientForm, emptyClient } from "@/components/app/ClientForm";
import { adminOverview, adminSaveClient } from "@/lib/admin.functions";

export const Route = createFileRoute("/_app/admin/")({
  head: () => ({ meta: [{ title: "Administração da Plataforma — Dash Ávora" }, { name: "description", content: "Clientes, usuários e acessos da plataforma." }, { property: "og:title", content: "Administração da Plataforma — Dash Ávora" }, { property: "og:description", content: "Clientes, usuários e acessos da plataforma." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }, { name: "robots", content: "noindex" }] }),
  component: AdminPage,
});

function Stat({ label, value }: { label: string; value: number }) {
  return <div className="rounded-lg border bg-card p-4"><div className="text-xs text-muted-foreground">{label}</div><div className="mt-1 text-2xl font-semibold tabular-nums">{value}</div></div>;
}

function AdminPage() {
  const overview = useServerFn(adminOverview), save = useServerFn(adminSaveClient);
  const q = useQuery({ queryKey: ["admin", "overview"], queryFn: () => overview() });
  const qc = useQueryClient(), navigate = useNavigate();
  const [open, setOpen] = useState(false), [busy, setBusy] = useState(false), [search, setSearch] = useState("");
  if (q.error) return <><PageHeader title="Administração da Plataforma" /><p role="alert" className="text-sm text-destructive">{q.error.message}</p></>;
  const t = q.data?.totals;
  const clients = (q.data?.clients ?? []).filter((c) => `${c.name} ${c.responsible_name ?? ""} ${c.contact_email ?? ""} ${c.slug ?? ""}`.toLowerCase().includes(search.toLowerCase()));
  return <>
    <PageHeader title="Administração da Plataforma" description="Clientes, usuários e acessos." actions={<Button onClick={() => setOpen(true)}><Plus className="h-4 w-4" /> Novo Cliente</Button>} />
    <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
      <Stat label="Clientes cadastrados" value={t?.clients ?? 0} /><Stat label="Clientes ativos" value={t?.active ?? 0} /><Stat label="Clientes bloqueados" value={t?.blocked ?? 0} /><Stat label="Usuários cadastrados" value={t?.users ?? 0} /><Stat label="Usuários ativos" value={t?.activeUsers ?? 0} />
    </div>
    <Panel title="Clientes" action={<Input aria-label="Buscar cliente" placeholder="Buscar" value={search} onChange={(e) => setSearch(e.target.value)} className="h-8 w-48" />}>
      <SimpleTable empty={q.isLoading ? "Carregando…" : "Nenhum cliente."} rows={clients} cols={[
        { label: "Empresa", cell: (c) => <Link to="/admin/clientes/$id" params={{ id: c.id }} className="font-medium hover:underline">{c.name}</Link> },
        { label: "Responsável", cell: (c) => c.responsible_name ?? "—" },
        { label: "E-mail", cell: (c) => c.contact_email ?? "—" },
        { label: "Telefone", cell: (c) => c.phone ?? "—" },
        { label: "Cadastro", cell: (c) => new Date(c.created_at).toLocaleDateString("pt-BR") },
        { label: "Usuários", cell: (c) => c.max_users ? `${c.users}/${c.max_users}` : c.users },
        { label: "Status", cell: (c) => <Badge variant={c.status === "active" ? "secondary" : "destructive"}>{c.status === "active" ? "Ativo" : "Bloqueado"}</Badge> },
        { label: "", cell: (c) => <Button asChild size="sm" variant="outline"><Link to="/admin/clientes/$id" params={{ id: c.id }}>Gerenciar</Link></Button> },
      ]} />
    </Panel>
    <Dialog open={open} onOpenChange={setOpen}><DialogContent className="max-w-2xl"><DialogHeader><DialogTitle>Novo Cliente</DialogTitle></DialogHeader>
      <ClientForm initial={emptyClient} busy={busy} submitLabel="Salvar e adicionar administrador" onSubmit={async (v) => {
        setBusy(true);
        try { const r = await save({ data: v }); await qc.invalidateQueries({ queryKey: ["admin"] }); setOpen(false); toast.success("Cliente criado. Agora adicione o primeiro administrador."); await navigate({ to: "/admin/clientes/$id", params: { id: r.id } }); }
        catch (e) { toast.error((e as Error).message); } finally { setBusy(false); }
      }} />
    </DialogContent></Dialog>
  </>;
}
