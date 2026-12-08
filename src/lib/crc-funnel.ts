import type { Deal, Stage } from "./metrics";

export const CRC_NAMES = ["Duda", "Kari", "Camila", "Tawane"] as const;
export const FUNNEL_REFERENCE = { scheduled: 0.3, attended: 0.5, won: 0.3 } as const;
export type FunnelBasis = "created" | "stageChange";

const norm = (s: string) => s.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase().trim();

/** Owner matches a CRC when the CRC name is the first word of the Pipedrive user name. */
export function isCrc(ownerName: string, crc: string): boolean {
  return norm(ownerName).split(/\s+/)[0] === norm(crc);
}

export interface FunnelStages { entry?: Stage | undefined; scheduled?: Stage | undefined; attended?: Stage | undefined }

export function findFunnelStages(stages: Stage[], pipelineId: number): FunnelStages {
  const inPipe = stages.filter((s) => s.pipelineId === pipelineId);
  const by = (...names: string[]) => inPipe.find((s) => names.some((n) => norm(s.name).includes(n)));
  return { entry: by("entrada"), scheduled: by("agendad"), attended: by("negociac", "compareceu") };
}

/** Deals in the period by creation date or by the date of their last stage change. */
export function dealsForBasis(deals: Deal[], basis: FunnelBasis, from?: string, to?: string): Deal[] {
  return deals.filter((d) => {
    const raw = basis === "created" ? d.addTime : d.stageChangeTime;
    if (!raw || !Number.isFinite(Date.parse(raw))) return false;
    const day = raw.slice(0, 10);
    return (!from || day >= from) && (!to || day <= to);
  });
}

export interface FunnelResult {
  total: number;
  current: { entry: number; scheduled: number; attended: number };
  share: { entry: number | null; scheduled: number | null; attended: number | null };
  reached: { entry: number; scheduled: number; attended: number; won: number };
  rates: { scheduled: number | null; attended: number | null; won: number | null };
}

/**
 * Current-stage occupancy restricted to the three funnel stages, plus "at or beyond"
 * counts by stage order. Lost deals count at the stage they were lost in.
 */
export function crcFunnel(deals: Deal[], st: FunnelStages): FunnelResult {
  const pipe = st.entry?.pipelineId ?? st.scheduled?.pipelineId ?? st.attended?.pipelineId;
  const list = deals.filter((d) => d.status !== "deleted" && d.pipelineId === pipe);
  const inStage = (s?: Stage) => (s ? list.filter((d) => d.stageId === s.id && d.status !== "won").length : 0);
  const current = { entry: inStage(st.entry), scheduled: inStage(st.scheduled), attended: inStage(st.attended) };
  const total = current.entry + current.scheduled + current.attended;
  const share = (n: number) => (total ? n / total : null);
  const orderOf = new Map<number, number>();
  for (const s of [st.entry, st.scheduled, st.attended]) if (s) orderOf.set(s.id, s.order);
  const atLeast = (s?: Stage) => (s ? list.filter((d) => d.status === "won" || (orderOf.has(d.stageId) ? (orderOf.get(d.stageId) ?? -1) >= s.order : false)).length : 0);
  const won = list.filter((d) => d.status === "won").length;
  const reached = { entry: list.filter((d) => d.status === "won" || orderOf.has(d.stageId)).length, scheduled: atLeast(st.scheduled), attended: atLeast(st.attended), won };
  const div = (a: number, b: number) => (b ? a / b : null);
  return {
    total, current,
    share: { entry: share(current.entry), scheduled: share(current.scheduled), attended: share(current.attended) },
    reached,
    rates: { scheduled: div(reached.scheduled, reached.entry), attended: div(reached.attended, reached.scheduled), won: div(won, reached.attended) },
  };
}
