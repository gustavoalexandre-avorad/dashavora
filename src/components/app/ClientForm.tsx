import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

export interface ClientValues { name: string; responsible_name: string; contact_email: string; phone: string; slug: string; status: "active" | "blocked"; max_users: number | null }
export const emptyClient: ClientValues = { name: "", responsible_name: "", contact_email: "", phone: "", slug: "", status: "active", max_users: null };
const slugify = (v: string) => v.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 49);

export function ClientForm({ initial, busy, submitLabel, onSubmit }: { initial: ClientValues; busy: boolean; submitLabel: string; onSubmit: (v: ClientValues) => void }) {
  const [v, setV] = useState(initial);
  const [slugTouched, setSlugTouched] = useState(!!initial.slug);
  const field = (key: "name" | "responsible_name" | "contact_email" | "phone", label: string, type = "text", required = false) => (
    <div className="space-y-1.5"><Label htmlFor={`client-${key}`}>{label}</Label>
      <Input id={`client-${key}`} type={type} required={required} value={v[key]} onChange={(e) => setV({ ...v, [key]: e.target.value, ...(key === "name" && !slugTouched ? { slug: slugify(e.target.value) } : {}) })} /></div>
  );
  return <form className="grid gap-4 sm:grid-cols-2" onSubmit={(e) => { e.preventDefault(); onSubmit(v); }}>
    {field("name", "Nome da empresa", "text", true)}
    {field("responsible_name", "Nome do responsável")}
    {field("contact_email", "E-mail principal", "email")}
    {field("phone", "Telefone", "tel")}
    <div className="space-y-1.5"><Label htmlFor="client-slug">Identificador único</Label>
      <Input id="client-slug" required pattern="[a-z0-9][a-z0-9\-]{1,48}" value={v.slug} onChange={(e) => { setSlugTouched(true); setV({ ...v, slug: e.target.value.toLowerCase() }); }} /></div>
    <div className="space-y-1.5"><Label htmlFor="client-max">Limite de usuários (vazio = sem limite)</Label>
      <Input id="client-max" type="number" min={1} value={v.max_users ?? ""} onChange={(e) => setV({ ...v, max_users: e.target.value ? Number(e.target.value) : null })} /></div>
    <div className="space-y-1.5"><Label>Status da conta</Label>
      <Select value={v.status} onValueChange={(s) => setV({ ...v, status: s as ClientValues["status"] })}><SelectTrigger aria-label="Status da conta"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="active">Ativo</SelectItem><SelectItem value="blocked">Bloqueado</SelectItem></SelectContent></Select></div>
    <div className="flex items-end justify-end sm:col-span-2"><Button type="submit" disabled={busy}>{submitLabel}</Button></div>
  </form>;
}
