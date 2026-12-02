import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { setActive } from "@/lib/pipedrive.functions";
import { useDataset } from "./data";

export function ClientSwitcher() {
  const { ws } = useDataset();
  const activate = useServerFn(setActive);
  const qc = useQueryClient();
  const [busy, setBusy] = useState(false);
  if (!ws.data?.platformAdmin) return null;
  return <Select value={ws.data.activeOrgId ?? ""} disabled={busy} onValueChange={async (organizationId) => {
    setBusy(true);
    try {
      await activate({ data: { organizationId, connectionId: null } });
      await qc.invalidateQueries({ queryKey: ["workspace"] });
    } catch (error) { toast.error(error instanceof Error ? error.message : "Não foi possível selecionar o cliente."); }
    finally { setBusy(false); }
  }}>
    <SelectTrigger aria-label="Cliente dos painéis" className="w-full min-w-0 bg-card text-xs"><SelectValue placeholder="Selecionar cliente" /></SelectTrigger>
    <SelectContent>{ws.data.orgs.map((org) => <SelectItem key={org.id} value={org.id}>{org.name}</SelectItem>)}</SelectContent>
  </Select>;
}