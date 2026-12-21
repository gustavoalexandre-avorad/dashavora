import type { Activity } from "./activities.functions";
import type { Deal, Stage } from "./metrics";
import type { StageEvent } from "./stage-history";

export const TOUCHPOINT_ZONE = "America/Sao_Paulo";
const DAY = 86_400_000;
export const FOLLOW_UP_DAYS = 7;

const dayFormatter = new Intl.DateTimeFormat("en-CA", {
  timeZone: TOUCHPOINT_ZONE, year: "numeric", month: "2-digit", day: "2-digit",
});
export function touchpointDay(time: number) {
  const parts = dayFormatter.formatToParts(time);
  return ["year", "month", "day"].map(part => parts.find(value => value.type === part)?.value).join("-");
}

function time(value?: string | null) {
  if (!value || !/\d{2}:\d{2}:\d{2}/.test(value)) return NaN;
  const iso = value.replace(" ", "T");
  return Date.parse(/(?:Z|[+-]\d{2}:?\d{2})$/i.test(iso) ? iso : iso + "Z");
}

function normalized(value: string) {
  return value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim().replace(/[_-]+/g, " ");
}

export function contactNumber(activity: Pick<Activity, "type" | "subject">): number | undefined {
  const type = normalized(activity.type);
  const subject = normalized(activity.subject);
  const excluded = /\b(aniversario|financeiro|financas|cobranca|pagamento|intern[ao]s?|administrativ[ao]s?)\b/;
  if (excluded.test(type) || excluded.test(subject)) return undefined;
  const parse = (value: string) => {
    const match = /^(?:contato\s*0*(\d+)|0*(\d+)\s*[º°oªa]?\s*contato)(?:\s|[.:]|$)/.exec(value);
    const number = Number(match?.[1] ?? match?.[2]);
    return Number.isSafeInteger(number) && number > 0 ? number : undefined;
  };
  const fromType = parse(type), fromSubject = parse(subject);
  if (fromType && fromSubject && fromType !== fromSubject) return undefined;
  return fromType ?? fromSubject;
}

type Contact = { activity: Activity; number: number; at: number };
type Evidence = { deal: Deal; contact?: Contact; at?: number | undefined; reason?: string; contactCount?: number };
type Row = { number: number; contacted: Set<number>; responses: Evidence[]; bookings: Evidence[] };
export type TouchpointReport = ReturnType<typeof touchpointReport>;

export function lastContactStats(rows: TouchpointReport["rows"]) {
  const total = rows.reduce((sum, row) => sum + row.bookings.length, 0);
  const positions = rows.reduce((sum, row) => sum + row.number * row.bookings.length, 0);
  let remaining = total;
  const distribution = rows.map(row => {
    const result = { number: row.number, attributed: row.bookings.length, atOrAfter: remaining };
    remaining -= row.bookings.length;
    return result;
  });
  return { total, positions, average: total ? positions / total : null, distribution };
}

export function touchpointReport(input: {
  deals: readonly Deal[];
  activities: readonly Activity[];
  events: readonly StageEvent[];
  stageId?: number | undefined;
  advanceStages?: readonly Stage[];
  coverageStart?: string | null | undefined;
  from: string;
  to: string;
  fetchedAt: string;
  responseOutcomes: ReadonlySet<number>;
}) {
  const end = time(input.fetchedAt);
  const coverage = time(input.coverageStart);
  const window = FOLLOW_UP_DAYS * DAY;
  const deals = new Map(input.deals.map(deal => [deal.id, deal]));
  const activities = new Map<number, Activity[]>();
  const events = new Map<number, StageEvent[]>();
  const stageById = new Map((input.advanceStages ?? []).map(stage => [stage.id, stage]));
  const rows = new Map<number, Row>();
  const unknownBookings: Evidence[] = [];
  const unknownResponses: Evidence[] = [];
  const pending = new Set<number>();
  const missingTime = new Set<number>();
  const missingHistory = new Set<number>();
  const outsideWindow: Evidence[] = [];
  const inPeriod = (at: number) => Number.isFinite(at) && touchpointDay(at) >= input.from && touchpointDay(at) <= input.to;

  for (const activity of new Map(input.activities.map(item => [item.id, item])).values()) {
    if (activity.dealId === null || !deals.has(activity.dealId) || !activity.done) continue;
    const list = activities.get(activity.dealId) ?? [];
    list.push(activity);
    activities.set(activity.dealId, list);
  }
  for (const event of input.events) {
    if (!deals.has(event.deal_id) || event.stage_id === null || event.previous_stage_id === event.stage_id) continue;
    if (input.stageId !== undefined) {
      if (event.stage_id !== input.stageId) continue;
    } else {
      const previous = stageById.get(event.previous_stage_id ?? -1);
      const next = stageById.get(event.stage_id);
      if (!previous || !next || previous.pipelineId !== next.pipelineId || next.order <= previous.order) continue;
    }
    const list = events.get(event.deal_id) ?? [];
    list.push(event);
    events.set(event.deal_id, list);
  }

  for (const deal of deals.values()) {
    const list = activities.get(deal.id) ?? [];
    const contacts: Contact[] = [];
    let hasMissingContactTime = false;
    for (const activity of list) {
      const number = contactNumber(activity);
      if (number === undefined) continue;
      const at = time(activity.doneAt);
      if (!Number.isFinite(at)) {
        hasMissingContactTime = true;
        missingTime.add(deal.id);
        continue;
      }
      if (at <= end) contacts.push({ activity, number, at });
    }
    const createdAt = time(deal.addTime);
    contacts.sort((a, b) => a.at - b.at);
    const firstByNumber = new Map<number, Contact>();
    for (const contact of contacts) {
      if (!inPeriod(contact.at) || firstByNumber.has(contact.number)) continue;
      firstByNumber.set(contact.number, contact);
      if (contact.at + window > end) {
        pending.add(deal.id);
        continue;
      }
      const row = rows.get(contact.number) ?? { number: contact.number, contacted: new Set(), responses: [], bookings: [] };
      row.contacted.add(deal.id);
      rows.set(contact.number, row);
    }
    const hasPeriodContact = firstByNumber.size > 0;
    const hasMatureContact = [...firstByNumber.values()].some(contact => contact.at + window <= end);
    const bookingEvents = events.get(deal.id) ?? [];
    const observed = bookingEvents.filter(event => time(event.occurred_at) <= end &&
      (input.stageId !== undefined || contacts.some(contact => contact.at <= time(event.occurred_at))))
      .sort((a, b) => time(a.occurred_at) - time(b.occurred_at));
    const booking = observed[0];
    const bookedAt = time(booking?.occurred_at);
    const currentStageAt = time(deal.stageChangeTime);
    const knownBookingInPeriod = (booking && inPeriod(bookedAt)) ||
      (deal.stageId === input.stageId && inPeriod(currentStageAt));
    if (hasMatureContact || knownBookingInPeriod) {
      const created = time(deal.addTime);
      const fullHistory = Number.isFinite(coverage) && Number.isFinite(created) && created >= coverage;
      if (!fullHistory && hasMatureContact) missingHistory.add(deal.id);
      if (!fullHistory || !booking || booking.previous_stage_id === null ||
          bookingEvents.some(event => !Number.isFinite(time(event.occurred_at)))) {
        if (booking || deal.stageId === input.stageId) {
          unknownBookings.push({ deal, at: Number.isFinite(bookedAt) ? bookedAt : undefined,
            reason: !fullHistory ? "Histórico indisponível desde a criação do negócio" : "Primeira entrada na etapa sem registro verificável" });
        }
      } else {
        const before = contacts.filter(contact => contact.at < bookedAt);
        const last = before.at(-1);
        const tied = contacts.some(contact => contact.at === bookedAt) ||
          (last && before.filter(contact => contact.at === last.at).length > 1);
        if (hasMissingContactTime || tied || !last) {
          unknownBookings.push({ deal, at: bookedAt, reason: hasMissingContactTime ? "Horário de conclusão de contato ausente" :
            tied ? "Contatos ou mudança de etapa com horário coincidente" : "Nenhum contato comercial anterior identificado" });
        } else {
          const first = firstByNumber.get(last.number);
          const row = rows.get(last.number);
          if (first && row?.contacted.has(deal.id) && bookedAt <= first.at + window) {
            row.bookings.push({ deal, contact: last, at: bookedAt,
              contactCount: before.filter(item => item.at >= createdAt).length });
          } else if (hasPeriodContact) {
            outsideWindow.push({ deal, contact: last, at: bookedAt, reason: "Agendamento fora da base ou janela comparável" });
          }
        }
      }
    }
    if (!hasMatureContact && !knownBookingInPeriod) continue;
    const confirmed = list.filter(activity => activity.outcomeId != null && input.responseOutcomes.has(activity.outcomeId));
    const ordered = confirmed.filter(activity => Number.isFinite(time(activity.doneAt)) && time(activity.doneAt) <= end)
      .sort((a, b) => time(a.doneAt) - time(b.doneAt));
    const first = ordered[0];
    if (!first || confirmed.some(activity => !Number.isFinite(time(activity.doneAt)))) {
      unknownResponses.push({ deal, reason: confirmed.length ? "Resposta registrada sem horário de conclusão" : "Sem resultado de atividade que confirme a resposta" });
      continue;
    }
    const firstAt = time(first.doneAt);
    const matches = ordered.filter(activity => time(activity.doneAt) === firstAt);
    const contact = contacts.find(item => item.activity.id === first.id);
    if (!contact || matches.length > 1) {
      unknownResponses.push({ deal, at: firstAt, reason: contact ? "Resultados de resposta com horário coincidente" : "Resposta sem vínculo comprovado a um touchpoint" });
      continue;
    }
    const row = rows.get(contact.number);
    const anchor = firstByNumber.get(contact.number);
    if (row?.contacted.has(deal.id) && anchor && firstAt <= anchor.at + window) {
      row.responses.push({ deal, at: firstAt, contact });
    } else if (hasPeriodContact) {
      outsideWindow.push({ deal, contact, at: firstAt, reason: "Resposta fora da base ou janela comparável" });
    }
  }
  return {
    rows: [...rows.values()].sort((a, b) => a.number - b.number),
    unknownBookings, unknownResponses, outsideWindow, pending: pending.size, missingTime: missingTime.size,
    missingHistory: missingHistory.size,
  };
}
