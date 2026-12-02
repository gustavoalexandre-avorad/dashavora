import { toast } from "sonner";
import { Copy } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export const ROLE_LABELS: Record<string, string> = { owner: "Admin do cliente", manager: "Gerente", operator: "Usuário" };
export const lastAccess = (iso: string | null) => iso ? new Date(iso).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" }) : "Nunca acessou";

export function AccessLink({ url }: { url: string }) {
  return <div className="mt-3 space-y-1.5">
    <p className="text-xs text-muted-foreground">Envie este link à pessoa para ela definir a senha. Ele vale por tempo limitado e pode ser usado uma vez.</p>
    <div className="flex gap-2"><Input readOnly value={url} aria-label="Link de acesso" /><Button variant="outline" size="icon" aria-label="Copiar link de acesso" onClick={async () => { await navigator.clipboard.writeText(url); toast.success("Link copiado"); }}><Copy className="h-4 w-4" /></Button></div>
  </div>;
}
