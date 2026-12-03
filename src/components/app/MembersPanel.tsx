import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Power, UserMinus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { listMembers, addMember, updateMemberAccess, changeMember } from "@/lib/members.functions";
import { canChangeMember } from "@/lib/access-policy";
import { useAuth } from "@/hooks/useAuth";
import { useSingleFlight } from "@/hooks/use-single-flight";
import { Panel, SimpleTable } from "./ui";
import { AccessLink, ROLE_LABELS, lastAccess } from "./access-ui";

export function MembersPanel({ organizationId, role }: { organizationId: string; role: "owner" | "manager" }) {
  const { user } = useAuth();
  const [page, setPage] = useState(0);
  const qc = useQueryClient();
  const list = useServerFn(listMembers), add = useServerFn(addMember), access = useServerFn(updateMemberAccess), change = useServerFn(changeMember);
  const result = useQuery({ queryKey: ["members", organizationId, user?.id, page], queryFn: () => list({ data: { organizationId, page } }), enabled: !!user, staleTime: 30_000, placeholderData: (prev) => prev });
  const [email, setEmail] = useState(""), [name, setName] = useState(""), [profile, setProfile] = useState<"operator" | "manager">("operator"), [url, setUrl] = useState("");
  const { busy, run: once } = useSingleFlight();
  function run(action: () => Promise<unknown>) { return once(async () => { try { await action(); await qc.invalidateQueries({ queryKey: ["members", organizationId] }); } catch (e) { toast.error((e as Error).message); } }); }
  return <Panel title="Usuários e acessos">
    {result.error && <p role="alert" className="text-sm text-destructive">{result.error.message}</p>}
    <SimpleTable empty={result.isLoading ? "Carregando…" : "Nenhum usuário."} rows={result.data?.members ?? []} cols={[
      { label: "Usuário", cell: (m) => <div><div className="font-medium">{m.full_name ?? m.email}</div><div className="text-xs text-muted-foreground">{m.email}</div></div> },
      { label: "Nível", cell: (m) => role === "owner" && canChangeMember(role, m.role, m.user_id === user?.id) ? <Select value={m.role} disabled={busy} onValueChange={(v) => run(() => change({ data: { organizationId, userId: m.user_id, role: v as "operator" | "manager" } }))}><SelectTrigger aria-label={`Nível de ${m.email}`} className="w-32"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="operator">Usuário</SelectItem><SelectItem value="manager">Gerente</SelectItem></SelectContent></Select> : ROLE_LABELS[m.role] },
      { label: "Status", cell: (m) => <Badge variant={m.status === "active" ? "secondary" : "destructive"}>{m.status === "active" ? "Ativo" : "Desativado"}</Badge> },
      { label: "Último acesso", cell: (m) => lastAccess(m.last_sign_in_at) },
      { label: "", cell: (m) => canChangeMember(role, m.role, m.user_id === user?.id) && <div className="flex justify-end gap-1">
        <Button disabled={busy} size="icon" variant="ghost" aria-label={`${m.status === "active" ? "Desativar" : "Ativar"} ${m.email}`} onClick={() => { if (m.status !== "active" || confirm("Desativar o acesso desta pessoa?")) run(() => access({ data: { organizationId, userId: m.user_id, action: m.status === "active" ? "disable" : "activate" } })); }}><Power className="h-4 w-4" /></Button>
        <Button disabled={busy} size="icon" variant="ghost" aria-label={`Remover ${m.email}`} onClick={() => { if (confirm("Remover esta pessoa do cliente?")) run(() => change({ data: { organizationId, userId: m.user_id, role: null } })); }}><UserMinus className="h-4 w-4" /></Button>
      </div> }]} />
    <div className="mt-3 flex gap-2"><Button variant="outline" disabled={!page || result.isFetching} onClick={() => setPage(page - 1)}>Anterior</Button><Button variant="outline" disabled={!result.data?.hasMore || result.isFetching} onClick={() => setPage(page + 1)}>Próxima</Button></div>
    <form className="mt-6 flex flex-wrap gap-2" onSubmit={(e) => { e.preventDefault(); run(async () => { const r = await add({ data: { organizationId, email, fullName: name, role: profile } }); setUrl(r.url); setEmail(""); setName(""); }); }}>
      <Input aria-label="Nome do usuário" placeholder="Nome" required minLength={2} value={name} onChange={(e) => setName(e.target.value)} className="min-w-40 flex-1" />
      <Input aria-label="E-mail do usuário" placeholder="E-mail" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} className="min-w-48 flex-1" />
      <Select value={profile} onValueChange={(v) => setProfile(v as typeof profile)}><SelectTrigger aria-label="Nível de acesso" className="w-36"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="operator">Usuário</SelectItem>{role === "owner" && <SelectItem value="manager">Gerente</SelectItem>}</SelectContent></Select>
      <Button disabled={busy} type="submit">Adicionar usuário</Button>
    </form>
    {url && <AccessLink url={url} />}
  </Panel>;
}
