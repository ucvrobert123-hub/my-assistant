import { between, spent } from "./service.js";
import { BASE_CURRENCY, formatAmount } from "./money.js";
import { addMonths, monthEnd, daysInMonth } from "../progress/dates.js";

/*
 * Money insights use the same rules as `between`: EUR only, transfers, conversions and
 * opening balances left out, and a reversal counted against the entry it reverses.
 * RON records are never converted or included.
 */

const EXCLUDED = new Set(["opening_cash", "transfer", "conversion"]);

export const monthKey = (iso) => String(iso).slice(0, 7);

/** Income and spending per month for the given month keys, in one pass over the ledger. */
export function monthSeries(data, months, currency = BASE_CURRENCY) {
  const wanted = new Map(months.map((m) => [m, { month: m, income: 0n, expense: 0n }]));
  const byId = new Map(data.operations.map((o) => [o.id, o]));
  for (const row of data.ledger_transactions) {
    if (row.currency !== currency) continue;
    const op = byId.get(row.operationId);
    if (!op) continue;
    const bucket = wanted.get(monthKey(op.occurredOn));
    if (!bucket) continue;
    const source = op.type === "reversal" ? byId.get(op.reversesOperationId) : op;
    if (!source || EXCLUDED.has(source.type)) continue;
    const value = BigInt(row.amountMinor);
    if (source.type === "income") bucket.income += value;
    if (source.type === "expense") bucket.expense -= value;
  }
  return months.map((m) => wanted.get(m));
}

export function lastMonths(today, count = 6) {
  const first = `${monthKey(today)}-01`;
  return Array.from({ length: count }, (_, i) => monthKey(addMonths(first, i - count + 1)));
}

function categoryBreakdown(data, byCategory, total, limit = 6) {
  const names = new Map(data.categories.map((c) => [c.id, c.name]));
  const rows = [...byCategory.entries()]
    .filter(([, amount]) => amount > 0n)
    .map(([id, amount]) => ({ id, name: id ? names.get(id) || "Deleted category" : "No category", amount }))
    .sort((a, b) => (b.amount > a.amount ? 1 : b.amount < a.amount ? -1 : a.name.localeCompare(b.name)));
  const top = rows.slice(0, limit);
  const rest = rows.slice(limit).reduce((s, r) => s + r.amount, 0n);
  if (rest > 0n) top.push({ id: "__other", name: `${rows.length - limit} other categories`, amount: rest });
  return top.map((r) => ({ ...r, share: total > 0n ? Number((r.amount * 1000n) / total) / 1000 : 0 }));
}

/** Budget use for the month of `today`, one row per active EUR budget. */
export function budgetStatus(data, today, currency = BASE_CURRENCY) {
  const month = monthKey(today);
  const names = new Map(data.categories.map((c) => [c.id, c.name]));
  return data.budgets
    .filter((b) => !b.archived && b.period === month && b.currency === currency)
    .map((b) => {
      const used = spent(data, b);
      const limit = BigInt(b.amountMinor);
      return {
        id: b.id, name: names.get(b.categoryId) || "Budget", limit: b.amountMinor, spent: used,
        share: limit > 0n ? Number((used * 1000n) / limit) / 1000 : 0,
        spentText: formatAmount(used, currency), limitText: formatAmount(limit, currency)
      };
    })
    .sort((a, b) => b.share - a.share);
}

/**
 * This month so far against the same days of last month, where the money went,
 * six months of history, and a clearly labelled month-end estimate.
 */
export function monthInsights(data, today, currency = BASE_CURRENCY) {
  const month = monthKey(today);
  const day = Number(today.slice(8, 10));
  const now = between(data, `${month}-01`, today, currency);
  const previousFirst = addMonths(`${month}-01`, -1);
  const previousEnd = monthEnd(previousFirst);
  const sameDay = `${monthKey(previousFirst)}-${String(Math.min(day, Number(previousEnd.slice(8)))).padStart(2, "0")}`;
  const before = between(data, previousFirst, sameDay, currency);
  const beforeFull = between(data, previousFirst, previousEnd, currency);
  const length = daysInMonth(today);
  const projection = day >= 7 && day < length && now.expense > 0n
    ? { value: (now.expense * BigInt(length)) / BigInt(day), basis: `${day} of ${length} days` }
    : null;
  return {
    month, day, length,
    spent: now.expense, income: now.income, flow: now.flow,
    previous: { month: monthKey(previousFirst), sameDays: before.expense, sameDayDate: sameDay, full: beforeFull.expense, income: before.income },
    change: now.expense - before.expense,
    categories: categoryBreakdown(data, now.byCategory, now.expense),
    trend: monthSeries(data, lastMonths(today, 6), currency),
    projection,
    budgets: budgetStatus(data, today, currency)
  };
}

/** A short sentence comparing this month with the same days of last month. */
export function changeSentence(insights, currency = BASE_CURRENCY) {
  const { spent: now, previous, change } = insights;
  if (now === 0n && previous.sameDays === 0n) return "No spending recorded this month or in the same days of last month.";
  if (previous.sameDays === 0n) return `${formatAmount(now, currency)} spent so far. Nothing was recorded in the same days of last month.`;
  if (change === 0n) return `Exactly the same as the same days of last month (${formatAmount(previous.sameDays, currency)}).`;
  const more = change > 0n;
  const abs = more ? change : -change;
  const pct = Number((abs * 100n) / previous.sameDays);
  return `${formatAmount(abs, currency)} ${more ? "more" : "less"} than the same days of last month (${pct}% ${more ? "higher" : "lower"}).`;
}
