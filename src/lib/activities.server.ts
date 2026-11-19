import { createShortCache } from "./short-cache";
import type { Activity } from "./activities.functions";
export const activityCache = createShortCache<{ activities: Activity[]; fetchedAt: string }>(
  60_000,
);
