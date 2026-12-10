import type { Deal } from "./metrics";

function readRows(text: string, delimiter: string) {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let quoted = false;
  const input = text.replace(/^\uFEFF/, "");
  for (let i = 0; i < input.length; i++) {
    const char = input[i];
    if (char === '"') {
      if (quoted && input[i + 1] === '"') { field += '"'; i++; }
      else if (quoted || field === "") quoted = !quoted;
      else field += char;
    } else if (!quoted && char === delimiter) {
      row.push(field);
      field = "";
    } else if (!quoted && (char === "\n" || char === "\r")) {
      row.push(field);
      if (row.some(Boolean)) rows.push(row);
      row = [];
      field = "";
      if (char === "\r" && input[i + 1] === "\n") i++;
    } else field += char;
  }
  if (quoted) throw new Error("O CSV contém aspas sem fechamento.");
  row.push(field);
  if (row.some(Boolean)) rows.push(row);
  return rows;
}

const normalize = (value: string) => value.trim().toLowerCase().normalize("NFD").replace(/\p{Diacritic}/gu, "");

function day(value: string) {
  const local = /^(\d{2})\/(\d{2})\/(\d{4})(?:$|\s)/.exec(value);
  const date = local ? `${local[3]}-${local[2]}-${local[1]}` : /^\d{4}-\d{2}-\d{2}(?=$|[T\s])/.exec(value)?.[0];
  if (!date) return null;
  const time = Date.parse(date);
  return Number.isFinite(time) && new Date(time).toISOString().startsWith(date) ? date : null;
}

function cents(value: string) {
  const raw = value.replace(/(?:R\$|US\$|\b[A-Z]{3}\b|[$€£\s])/gu, "");
  if (!/^-?\d+(?:[.,]\d+)*$/.test(raw)) return null;
  const decimal = /([.,])\d{1,2}$/.exec(raw);
  const index = decimal?.index ?? raw.length;
  const integer = raw.slice(0, index);
  if (!/^-?(?:\d+|\d{1,3}(?:[.,]\d{3})+)$/.test(integer)) return null;
  const amount = Math.round(Number(integer.replace(/[.,]/g, "") + (decimal ? "." + raw.slice(index + 1) : "")) * 100);
  return Number.isSafeInteger(amount) ? amount : null;
}

const headers = {
  id: ["id", "deal id", "id do negocio", "negocio - id", "deal - id", "negocio id"],
  date: ["data de ganho", "ganho em", "data de ganho do negocio", "won time", "won date", "deal - won time", "negocio - ganho em"],
  amount: ["valor", "valor do negocio", "value", "deal value", "deal - value", "negocio - valor"],
  status: ["status", "status do negocio", "deal status", "deal - status", "negocio - status"],
  currency: ["moeda", "currency", "deal - currency", "negocio - moeda"],
};

export function reconcileWonCsv(csv: string, deals: readonly Deal[]) {
  const rows = [";", ",", "\t"].map((delimiter) => {
    try { return readRows(csv, delimiter); }
    catch { return []; }
  })
    .find(([head]) => head && [headers.id, headers.date, headers.amount].every((names) => head.some((name) => names.includes(normalize(name)))));
  if (!rows) throw new Error("Inclua as colunas ID do negócio, Data de ganho e Valor no CSV.");
  const [head = [], ...body] = rows;
  const index = (names: string[]) => head.findIndex((name) => names.includes(normalize(name)));
  const columns = { id: index(headers.id), date: index(headers.date), amount: index(headers.amount), status: index(headers.status), currency: index(headers.currency) };
  const local = new Map(deals.map((deal) => [deal.id, deal]));
  const differences: { id: number; fields: string[]; pipedrive: string; dashboard: string }[] = [];
  const seen = new Set<number>();
  const describe = (date: string | null, amount: number, currency: string | undefined, status: string) =>
    [date ?? "Sem data", (amount / 100).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }), currency, status].filter(Boolean).join(" · ");
  for (const [i, fields] of body.entries()) {
    const id = Number(fields[columns.id]);
    const date = day(fields[columns.date]?.trim() ?? "");
    const amount = cents(fields[columns.amount]?.trim() ?? "");
    const status = normalize(fields[columns.status] ?? "");
    const currency = fields[columns.currency]?.trim().toUpperCase();
    if (!Number.isSafeInteger(id) || id <= 0 || amount === null || (!date && (!status || ["ganho", "won"].includes(status)))) {
      throw new Error(`Confira o ID, a data de ganho e o valor no registro ${i + 1} do CSV.`);
    }
    if (seen.has(id)) throw new Error(`O negócio ${id} aparece mais de uma vez no CSV.`);
    seen.add(id);
    const deal = local.get(id);
    const issues: string[] = [];
    if (!deal) issues.push("Só no CSV");
    else {
      if (date !== day(deal.wonTime ?? "")) issues.push("Data de ganho");
      if (amount !== Math.round(deal.value * 100)) issues.push("Valor");
      if (status && !["ganho", "won"].includes(status)) issues.push("Status");
      if (currency && currency !== (deal.currency ?? "BRL")) issues.push("Moeda");
    }
    if (issues.length) differences.push({ id, fields: issues, pipedrive: describe(date, amount, currency, status),
      dashboard: deal ? describe(day(deal.wonTime ?? ""), Math.round(deal.value * 100), deal.currency, "Ganho") : "—" });
  }
  for (const deal of local.values()) if (!seen.has(deal.id)) differences.push({
    id: deal.id, fields: ["Só no Dash"], pipedrive: "—",
    dashboard: describe(day(deal.wonTime ?? ""), Math.round(deal.value * 100), deal.currency, "Ganho"),
  });
  return { differences, dashboardCount: local.size, csvCount: body.length };
}
