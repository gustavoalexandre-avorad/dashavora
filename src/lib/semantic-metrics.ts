import type { Deal, Filters } from "./metrics";

export type MetricId = "total" | "open" | "won" | "lost" | "wonValue" | "openValue" | "lostValue" | "avgTicket" | "conversion" | "closeRate" | "lossRate" | "activities" | "activitiesPerDeal" | "meanSalesDays" | "medianSalesDays";
export interface MetricDefinition {
  id: MetricId;
  label: string;
  format: "count" | "money" | "percent" | "days" | "decimal";
  rule: string;
  denominator: string;
}

export const METRIC_DEFINITIONS: MetricDefinition[] = [
  { id: "total", label: "Negócios", format: "count", rule: "Negócios únicos não excluídos.", denominator: "Não se aplica" },
  { id: "open", label: "Negócios abertos", format: "count", rule: "Status atual em aberto.", denominator: "Não se aplica" },
  { id: "won", label: "Negócios ganhos", format: "count", rule: "Status atual ganho.", denominator: "Não se aplica" },
  { id: "lost", label: "Negócios perdidos", format: "count", rule: "Status atual perdido.", denominator: "Não se aplica" },
  { id: "wonValue", label: "Valor de negócios ganhos", format: "money", rule: "Soma do valor comercial dos negócios ganhos; não é faturamento ou pagamento recebido. Moeda precisa ser validada na conexão.", denominator: "Não se aplica" },
  { id: "openValue", label: "Valor potencial em aberto", format: "money", rule: "Soma dos valores dos negócios abertos; não é previsão de receita.", denominator: "Não se aplica" },
  { id: "lostValue", label: "Valor comercial perdido", format: "money", rule: "Soma dos valores dos negócios perdidos; não é prejuízo financeiro realizado.", denominator: "Não se aplica" },
  { id: "avgTicket", label: "Ticket médio", format: "money", rule: "Valor ganho dividido pelo número de ganhos.", denominator: "Negócios ganhos" },
  { id: "conversion", label: "Conversão geral", format: "percent", rule: "Ganhos divididos por todos os negócios, incluindo abertos.", denominator: "Todos os negócios não excluídos" },
  { id: "closeRate", label: "Taxa de fechamento", format: "percent", rule: "Ganhos divididos pelos negócios encerrados.", denominator: "Ganhos + perdidos" },
  { id: "lossRate", label: "Taxa de perda", format: "percent", rule: "Perdidos divididos por todos os negócios.", denominator: "Todos os negócios não excluídos" },
  { id: "activities", label: "Atividades concluídas vinculadas", format: "count", rule: "Soma do contador atual de atividades concluídas dos negócios; não comprova contato efetivo nem data de execução.", denominator: "Não se aplica" },
  { id: "activitiesPerDeal", label: "Atividades por negócio", format: "decimal", rule: "Atividades concluídas vinculadas divididas pelos negócios.", denominator: "Todos os negócios não excluídos" },
  { id: "meanSalesDays", label: "Tempo médio até venda", format: "days", rule: "Média dos dias entre criação e ganho, apenas com datas válidas e ordenadas.", denominator: "Ganhos com criação e ganho válidos" },
  { id: "medianSalesDays", label: "Tempo mediano até venda", format: "days", rule: "Mediana dos dias entre criação e ganho, apenas com datas válidas e ordenadas.", denominator: "Ganhos com criação e ganho válidos" },
];

export function uniqueDeals(deals: Deal[]): Deal[] {
  const unique = new Map<number, Deal>();
  for (const deal of deals) if (deal.status !== "deleted") unique.set(deal.id, deal);
  return [...unique.values()];
}

export function salesDays(deal: Deal): number | null {
  if (deal.status !== "won" || !deal.wonTime) return null;
  const parse = (value: string) => Date.parse(value.includes("T") ? value : `${value.replace(" ", "T")}Z`);
  const days = (parse(deal.wonTime) - parse(deal.addTime)) / 86400000;
  return Number.isFinite(days) && days >= 0 ? days : null;
}

export function matchesWonPeriod(deal: Deal, filters: Pick<Filters, "wonFrom" | "wonTo"> = {}): boolean {
  if (deal.status !== "won") return false;
  if (!filters.wonFrom && !filters.wonTo) return true;
  if (!deal.wonTime || !Number.isFinite(Date.parse(deal.wonTime))) return false;
  const day = deal.wonTime.slice(0, 10);
  return (!filters.wonFrom || day >= filters.wonFrom) && (!filters.wonTo || day <= filters.wonTo);
}

export function semanticMetrics(input: Deal[], filters: Pick<Filters, "wonFrom" | "wonTo"> = {}, requested?: readonly MetricId[]): Record<MetricId, number | null> {
  const deals = uniqueDeals(input);
  let won = 0, lost = 0, open = 0, wonValue = 0, lostValue = 0, openValue = 0, activities = 0, durationTotal = 0;
  const duration: number[] = [];
  const needDuration = !requested || requested.includes("meanSalesDays") || requested.includes("medianSalesDays");
  const needMedian = !requested || requested.includes("medianSalesDays");
  for (const deal of deals) {
    activities += deal.activitiesCount;
    if (deal.status === "lost") { lost++; lostValue += deal.value; }
    if (deal.status === "open") { open++; openValue += deal.value; }
    if (!matchesWonPeriod(deal, filters)) continue;
    won++; wonValue += deal.value;
    if (needDuration) {
      const days = salesDays(deal);
      if (days !== null) { duration.push(days); durationTotal += days; }
    }
  }
  const divide = (a: number, b: number) => b > 0 ? a / b : null;
  if (needMedian) duration.sort((a, b) => a - b);
  const midpoint = Math.floor(duration.length / 2);
  const right = duration[midpoint];
  const left = duration[midpoint - 1];
  const median = !needMedian || right === undefined ? null : duration.length % 2 ? right : left === undefined ? null : (left + right) / 2;
  return {
    total: deals.length, won, lost, open, wonValue, openValue, lostValue,
    avgTicket: divide(wonValue, won), conversion: divide(won, deals.length),
    closeRate: divide(won, won + lost), lossRate: divide(lost, deals.length),
    activities, activitiesPerDeal: divide(activities, deals.length),
    meanSalesDays: divide(durationTotal, duration.length), medianSalesDays: median,
  };
}