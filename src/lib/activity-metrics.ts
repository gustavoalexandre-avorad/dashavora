import type { Activity } from "./activities.functions";
export function activitySummary(items: Activity[], now: string) {
  const date = now.slice(0, 10),
    done = items.filter((a) => a.done);
  const dated = done.filter((a) => a.due && a.doneAt);
  const onTime = dated.filter((a) => String(a.doneAt).slice(0, 10) <= String(a.due)).length;
  return {
    total: items.length,
    done: done.length,
    overdue: items.filter((a) => !a.done && a.due && a.due < date).length,
    onTimeRate: dated.length ? onTime / dated.length : null,
  };
}
