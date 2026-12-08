type Params = Record<string, string | number>;
export type DealPage<T> = { data: T[] | null; additional_data?: { next_cursor?: string | null } };
type RawDeal = { id: number; update_time?: string | null };
const READ_PARTS = 10;

/** Adjacent half-open ranges cover the entire timeline, including both unbounded ends. */
export function updateRanges(oldest: number, now: number): Params[] {
  if (!Number.isFinite(oldest) || oldest >= now) return [{}];
  const boundaries = Array.from({ length: READ_PARTS - 1 }, (_, index) =>
    new Date(Math.floor((oldest + (now - oldest) * (index + 1) / READ_PARTS) / 1000) * 1000).toISOString().replace(".000Z", "Z"));
  const unique = [...new Set(boundaries)];
  return Array.from({ length: unique.length + 1 }, (_, index) => {
    const from = unique[index - 1], until = unique[index];
    return { ...(from ? { updated_since: from } : {}), ...(until ? { updated_until: until } : {}) };
  });
}

/** Ten requests maximum; each range keeps its own opaque cursor. No partial result on failure. */
export async function readAllRecords<T extends RawDeal>(
  read: (path: string, params: Params) => Promise<DealPage<T>>,
  consume: (rows: T[]) => void,
  options: { paths: string[]; params?: Params; now?: number },
) {
  const now = options.now ?? Date.now();
  const common = { limit: 500, ...options.params };
  const jobs: { path: string; params: Params }[] = [];
  let pages = 0;
  await Promise.all(options.paths.map(async (path) => {
    const first = await read(path, { ...common, sort_by: "update_time", sort_direction: "asc" });
    pages++;
    if (!first.additional_data?.next_cursor) { consume(first.data ?? []); return; }
    const oldest = Date.parse(first.data?.[0]?.update_time ?? "");
    for (const params of updateRanges(oldest, now)) jobs.push({ path, params });
  }));
  let nextJob = 0;
  let failed = false;
  const worker = async () => {
    while (!failed) {
      const job = jobs[nextJob++];
      if (!job) return;
      let cursor: string | undefined;
      const seen = new Set<string>();
      try {
        do {
          const page = await read(job.path, { ...common, ...job.params, ...(cursor ? { cursor } : {}) });
          pages++;
          consume(page.data ?? []);
          const next = page.additional_data?.next_cursor;
          if (!next) break;
          if (seen.has(next)) throw new Error("Paginação repetida no Pipedrive. Nenhum relatório parcial foi publicado.");
          seen.add(next);
          cursor = next;
        } while (!failed);
      } catch (error) { failed = true; throw error; }
    }
  };
  await Promise.all(Array.from({ length: Math.min(READ_PARTS, jobs.length) }, worker));
  return pages;
}

export const readAllDeals = <T extends RawDeal>(read: (path: string, params: Params) => Promise<DealPage<T>>, consume: (rows: T[]) => void, now = Date.now(), since?: string, filterId?: number) =>
  readAllRecords(read, consume, { paths: ["/deals", "/deals/archived"], params: { include_fields: "done_activities_count", include_option_labels: "true", ...(since ? { updated_since: since } : {}), ...(filterId ? { filter_id: filterId } : {}) }, now });