import { h } from "./shared.js";
import { formatAmount, BASE_CURRENCY } from "../../finance/money.js";
import { remaining, goalTotal, spent } from "../../finance/service.js";

const money = (v, c = BASE_CURRENCY) => formatAmount(v, c);
const row = (a, b) => h("div", { className: "row" }, h("span", { textContent: a }), h("strong", { textContent: b }));
const empty = (msg) => h("div", { className: "empty-state", textContent: msg });

export function debtSlides(data) {
  const debts = data.debts.filter((d) => d.currency === BASE_CURRENCY);
  if (!debts.length) {
    return [{ title: "Debts", render: () => [empty("No EUR debts recorded yet.")] }];
  }
  const entries = data.debt_entries || [];
  let totalInitial = 0n, totalRemaining = 0n, totalPaid = 0n;
  const rows = debts.map((d) => {
    const rem = remaining(entries, d.id);
    const init = BigInt(d.principalMinor || d.initialMinor || 0);
    const paid = init > rem ? init - rem : 0n;
    totalInitial += init;
    totalRemaining += rem;
    totalPaid += paid;
    return row(`${d.name} (${d.direction})`, `${money(rem)} left`);
  });

  const history = [...entries]
    .filter((e) => e.kind === "payment" || e.kind === "repayment" || Number(e.amountMinor || e.deltaMinor || 0) < 0)
    .sort((a, b) => String(b.occurredOn || b.date || "").localeCompare(String(a.occurredOn || a.date || "")))
    .slice(0, 8);

  const byMonth = new Map();
  for (const e of entries) {
    const k = String(e.occurredOn || e.date || "").slice(0, 7);
    if (!k) continue;
    const val = BigInt(e.deltaMinor ?? e.amountMinor ?? 0);
    byMonth.set(k, (byMonth.get(k) || 0n) + val);
  }
  const evoRows = [...byMonth.entries()].sort().slice(-6).map(([m, v]) => row(m, money(v)));

  return [
    { title: "1. Total Debts", render: () => [h("p", { className: "figure", textContent: money(totalInitial) }), row("Active accounts", String(debts.length))] },
    { title: "2. Individual Debts", render: () => rows },
    { title: "3. Paid to Date", render: () => [h("p", { className: "figure", textContent: money(totalPaid) }), row("Total initial", money(totalInitial))] },
    { title: "4. Remaining Balance", render: () => [h("p", { className: "figure", textContent: money(totalRemaining) }), row("Share left", totalInitial ? `${Math.round((Number(totalRemaining) / Number(totalInitial)) * 100)}%` : "—")] },
    { title: "5. Repayment History", render: () => history.length ? history.map((e) => row(e.occurredOn || e.date || "Entry", money(BigInt(e.deltaMinor ?? e.amountMinor ?? 0)))) : [empty("No repayment entries recorded yet.")] },
    { title: "6. Evolution Over Time", render: () => evoRows.length ? evoRows : [empty("Not enough monthly debt entries yet.")] }
  ];
}

export function emergencyFundSlides(data) {
  const goals = data.savings_goals.filter((g) => g.currency === BASE_CURRENCY && (g.kind === "emergency" || /emergency/i.test(g.name)));
  if (!goals.length) {
    return [{ title: "Emergency Fund", render: () => [empty("No emergency fund goal configured yet.")] }];
  }
  const g = goals[0];
  const allocs = (data.savings_allocations || []).filter((a) => a.goalId === g.id);
  const current = goalTotal(data.savings_allocations || [], g.id);
  const target = g.targetMinor ? BigInt(g.targetMinor) : null;
  const gap = target !== null ? (target > current ? target - current : 0n) : null;
  const pct = target && target > 0n ? Math.min(100, Math.round((Number(current) / Number(target)) * 100)) : null;

  return [
    { title: "1. Current Balance", render: () => [h("p", { className: "figure", textContent: money(current) }), row("Goal", g.name)] },
    { title: "2. Target", render: () => [target !== null ? h("p", { className: "figure", textContent: money(target) }) : empty("No target set for this emergency fund.")] },
    { title: "3. Progress", render: () => pct !== null ? [h("p", { className: "figure", textContent: `${pct}%` }), h("progress", { max: 100, value: pct })] : [empty("Target required to calculate percentage.")] },
    { title: "4. Contribution History", render: () => allocs.length ? allocs.slice(-8).reverse().map((a) => row(a.occurredOn || a.date || "Allocation", money(BigInt(a.amountMinor || a.deltaMinor || 0)))) : [empty("No contributions recorded yet.")] },
    { title: "5. Remaining Gap", render: () => gap !== null ? [h("p", { className: "figure", textContent: money(gap) }), row("Status", gap === 0n ? "Target reached" : "In progress")] : [empty("No target configured.")] }
  ];
}

export function savingsSlides(data) {
  const goals = data.savings_goals.filter((g) => g.currency === BASE_CURRENCY);
  if (!goals.length) {
    return [{ title: "Savings", render: () => [empty("No EUR savings goals configured yet.")] }];
  }
  const allocs = data.savings_allocations || [];
  let total = 0n;
  const items = goals.map((g) => {
    const val = goalTotal(allocs, g.id);
    total += val;
    return { name: g.name, val };
  });
  const byMonth = new Map();
  for (const a of allocs) {
    const k = String(a.occurredOn || a.date || "").slice(0, 7);
    if (!k) continue;
    byMonth.set(k, (byMonth.get(k) || 0n) + BigInt(a.amountMinor || a.deltaMinor || 0));
  }

  return [
    { title: "1. Total Allocated Savings", render: () => [h("p", { className: "figure", textContent: money(total) }), row("Goals", String(goals.length))] },
    { title: "2. Individual Goals", render: () => items.map((i) => row(i.name, money(i.val))) },
    { title: "3. Contributions Evolution", render: () => byMonth.size ? [...byMonth.entries()].sort().slice(-6).map(([m, v]) => row(m, money(v))) : [empty("No monthly contribution history yet.")] },
    { title: "4. Allocation Breakdown", render: () => total > 0n ? items.map((i) => row(i.name, `${Math.round((Number(i.val) / Number(total)) * 100)}%`)) : [empty("No allocations to distribute yet.")] }
  ];
}

export function budgetSlides(data, month) {
  const budgets = data.budgets.filter((b) => b.currency === BASE_CURRENCY && (!month || b.period === month));
  if (!budgets.length) {
    return [{ title: "Budgets", render: () => [empty("No EUR budgets configured for this period.")] }];
  }
  const catName = (id) => data.categories.find((c) => c.id === id)?.name || "Category";
  let planned = 0n, used = 0n;
  const rows = budgets.map((b) => {
    const p = BigInt(b.amountMinor || 0);
    const s = spent(data, b);
    planned += p;
    used += s;
    return row(catName(b.categoryId), `${money(s)} / ${money(p)}`);
  });
  const left = planned > used ? planned - used : 0n;

  return [
    { title: "1. Planned Budgets", render: () => [h("p", { className: "figure", textContent: money(planned) }), row("Period", month || "All")] },
    { title: "2. Actual Spending", render: () => [h("p", { className: "figure", textContent: money(used) }), ...rows.slice(0, 6)] },
    { title: "3. Remaining", render: () => [h("p", { className: "figure", textContent: money(left) }), row("Overspent items", String(budgets.filter((b) => spent(data, b) > BigInt(b.amountMinor || 0)).length))] },
    { title: "4. Visual Progress", render: () => budgets.map((b) => {
      const p = Math.max(1, Number(b.amountMinor || 1));
      const s = Number(spent(data, b));
      const pct = Math.min(100, Math.round((s / p) * 100));
      return h("div", { className: "stack" }, row(catName(b.categoryId), `${pct}%`), h("progress", { max: 100, value: pct }));
    }) }
  ];
}
