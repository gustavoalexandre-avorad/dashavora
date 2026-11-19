import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Copy, UserMinus, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { listMembers, createInvitation, revokeInvitation, changeMember } from "@/lib/members.functions";
import { canChangeMember } from "@/lib/access-policy";
import { useAuth } from "@/hooks/useAuth";
import { Panel, SimpleTable } from "./ui";
const labels = { owner: "Proprietário", manager: "Gestor", operator: "Operacional" };
export function MembersPanel({ organizationId, role }: { organizationId: string; role: "owner" | "manager" }) {
  const { user } = useAuth();
  const qc = useQueryClient();
  const list = useServerFn(listMembers), invite = useServerFn(createInvitation), revoke = useServerFn(revokeInvitation), change = useServerFn(changeMember);
  const result = useQuery({ queryKey: ["members", organizationId], queryFn: () => list({ data: { organizationId } }) });
  const [email, setEmail] = useState(""), [profile, setProfile] = useState<"operator" | "manager">("operator"), [url, setUrl] = useState(""), [busy, setBusy] = useState(false);
  async function run(action: () => Promise<unknown>) { setBusy(true); try { await action(); await qc.invalidateQueries({ queryKey: ["members", organizationId] }); } catch (e) { toast.error((e as Error).message); } finally { setBusy(false); } }
  return <Panel title="Membros e convites">
    {result.error && <p role="alert" className="text-sm text-destructive">{result.error.message}</p>}
    <SimpleTable rows={result.data?.members ?? []} cols={[{ label: "E-mail", cell: (m) => m.email }, { label: "Perfil", cell: (m) => role === "owner" && canChangeMember(role, m.role, m.user_id === user?.id) ? <Select value={m.role} onValueChange={(v) => run(() => change({ data: { organizationId, userId: m.user_id, role: v as "operator" | "manager" } }))}><SelectTrigger aria-label={`Perfil de ${m.email}`}><SelectValue /></SelectTrigger><SelectContent><SelectItem value="operator">Operacional</SelectItem><SelectItem value="manager">Gestor</SelectItem></SelectContent></Select> : labels[m.role] }, { label: "", cell: (m) => canChangeMember(role, m.role, m.user_id === user?.id) && <Button disabled={busy} size="icon" variant="ghost" aria-label={`Remover ${m.email}`} onClick={() => { if (confirm("Remover o acesso desta pessoa à clínica?")) run(() => change({ data: { organizationId, userId: m.user_id, role: null } })); }}><UserMinus className="h-4 w-4" /></Button> }]} />
    <form className="mt-6 flex flex-wrap gap-2" onSubmit={(e) => { e.preventDefault(); run(async () => { const r = await invite({ data: { organizationId, email, role: profile } }); setUrl(r.url); setEmail(""); }); }}>
      <Input aria-label="E-mail do convidado" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} className="min-w-48 flex-1" />
      <Select value={profile} onValueChange={(v) => setProfile(v as typeof profile)}><SelectTrigger aria-label="Perfil do convite" className="w-40"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="operator">Operacional</SelectItem>{role === "owner" && <SelectItem value="manager">Gestor</SelectItem>}</SelectContent></Select>
      <Button disabled={busy} type="submit">Criar convite</Button>
    </form>
    {url && <div className="mt-3 flex gap-2"><Input readOnly value={url} aria-label="Link do convite" /><Button variant="outline" size="icon" aria-label="Copiar convite" onClick={async () => { await navigator.clipboard.writeText(url); toast.success("Convite copiado"); }}><Copy className="h-4 w-4" /></Button></div>}
    <SimpleTable rows={(result.data?.invites ?? []).filter((i) => !i.accepted_at && !i.revoked_at)} cols={[{ label: "Convite", cell: (i) => i.email }, { label: "Perfil", cell: (i) => labels[i.role] }, { label: "Validade", cell: (i) => new Date(i.expires_at).toLocaleDateString("pt-BR") }, { label: "", cell: (i) => <Button variant="ghost" size="icon" disabled={busy} aria-label={`Revogar convite de ${i.email}`} onClick={() => run(() => revoke({ data: { organizationId, id: i.id } }))}><X className="h-4 w-4" /></Button> }]} />
  </Panel>;
}