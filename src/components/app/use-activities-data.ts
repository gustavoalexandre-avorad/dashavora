import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useAuth } from "@/hooks/useAuth";
import { getActivities, type Activity } from "@/lib/activities.functions";
import { loadDataset, saveDataset } from "@/lib/dataset-store";

type ActivityData = { activities: Activity[]; fetchedAt: string };

export function useActivitiesData(connectionId?: string, enabled = true) {
  const userId = useAuth().user?.id;
  const read = useServerFn(getActivities);
  const [stored, setStored] = useState<{ scope: string; data: ActivityData }>();
  const scope = `${userId ?? ""}:${connectionId ?? ""}`;
  useEffect(() => {
    if (!enabled || !userId || !connectionId) return;
    let active = true;
    void loadDataset<ActivityData>(userId, `activities:${connectionId}`).then(data => {
      if (active && data) setStored({ scope, data });
    });
    return () => { active = false; };
  }, [enabled, userId, connectionId, scope]);
  return useQuery<ActivityData>({
    queryKey: ["activities", connectionId, userId],
    enabled: enabled && Boolean(connectionId && userId),
    staleTime: 120_000,
    queryFn: async ({ signal }) => {
      if (!connectionId || !userId) throw new Error("Conexão não selecionada");
      const response = await read({ data: { connectionId } });
      signal.throwIfAborted();
      if (!response.ok) throw new Error(`Leitura falhou [${response.status}]`);
      const data = await response.json() as ActivityData;
      void saveDataset(userId, `activities:${connectionId}`, data);
      return data;
    },
    placeholderData: () => stored?.scope === scope ? stored.data : undefined,
  });
}
