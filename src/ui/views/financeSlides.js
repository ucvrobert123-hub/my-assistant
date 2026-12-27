import { h } from "./shared.js";
import { formatAmount, BASE_CURRENCY, CURRENCIES } from "../../finance/money.js";
import { remaining, goalTotal, spent, balance, monthly, between } from "../../finance/service.js";

const money = (v, c = BASE_CURRENCY) => formatAmount(v, c);
const row = (a, b) => h("div", { className: "row" }, h("span", { textContent: a }), h("strong", { textContent: b }));
const empty = (msg) => h("div", { className: "empty-state", textContent: msg });

export function debtSlides(data) {
  const debts = data.debts || [];
  if (!debts.length) {
    return [{ title: "Debts", render: () => [empty("No debts recorded yet.")] }];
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
    return row(`${d.name} (${d.direction}, ${d.currency})`, `${money(rem, d.currency)} left`);
  });

  const history = [...entries]
    .sort((a, b) => String(b.occurredOn || b.date || "").localeCompare(String(a.occurredOn || a.date || "")))
    .slice(0, 8);

  return [
    { title: "1. Total Debts", render: () => [h("p", { className: "figure", textContent: String(debts.length) }), row("Open balances", debts.map((d) => money(remaining(entries, d.id), d.currency)).join(" · "))] },
    { title: "2. Individual Debts", render: () => rows },
    { title: "3. Paid to Date", render: () => [h("p", { className: "figure", textContent: money(totalPaid) }), row("Recorded principal", money(totalInitial))] },
    { title: "4. Remaining Balance", render: () => [h("p", { className: "figure", textContent: money(totalRemaining) }), row("Share left", totalInitial ? `${Math.round((Number(totalRemaining) / Number(totalInitial)) * 100)}%` : "—")] },
    { title: "5. Repayment History", render: () => history.length ? history.map((e) => row(e.occurredOn || e.date || "Entry", money(BigInt(e.deltaMinor ?? e.amountMinor ?? 0), e.currency || BASE_CURRENCY))) : [empty("No repayment entries recorded yet.")] }
  ];
}

export function emergencyFundSlides(data) {
  const goals = (data.savings_goals || []).filter((g) => g.kind === "emergency" || /emergency|urgenta|urgență/i.test(g.name));
  if (!goals.length) {
    return [{ title: "Emergency Fund", render: () => [empty("No emergency fund goal configured yet.")] }];
  }
  return goals.flatMap((g) => {
    const allocs = (data.savings_allocations || []).filter((a) => a.goalId === g.id);
    const current = goalTotal(data.savings_allocations || [], g.id);
    const target = g.targetMinor ? BigInt(g.targetMinor) : null;
    const gap = target !== null ? (target > current ? target - current : 0n) : null;
    const pct = target && target > 0n ? Math.min(100, Math.round((Number(current) / Number(target)) * 100)) : null;
    return [
      { title: `${g.name}: Balance`, render: () => [h("p", { className: "figure", textContent: money(current, g.currency) }), row("Currency", g.currency)] },
      { title: `${g.name}: Target`, render: () => [target !== null ? h("p", { className: "figure", textContent: money(target, g.currency) }) : empty("No target set for this emergency fund.")] },
      { title: `${g.name}: Progress`, render: () => pct !== null ? [h("p", { className: "figure", textContent: `${pct}%` }), h("progress", { max: 100, value: pct }), gap !== null ? row("Remaining gap", money(gap, g.currency)) : null] : [empty("Target required to calculate percentage.")] },
      { title: `${g.name}: Contributions`, render: () => allocs.length ? allocs.slice(-8).reverse().map((a) => row(a.occurredOn || a.date || "Allocation", money(BigInt(a.amountMinor || a.deltaMinor || 0), g.currency))) : [empty("No contributions recorded yet.")] }
    ];
  });
}

export function savingsSlides(data) {
  const goals = data.savings_goals || [];
  if (!goals.length) {
    return [{ title: "Savings", render: () => [empty("No savings goals configured yet.")] }];
  }
  const allocs = data.savings_allocations || [];
  const items = goals.map((g) => {
    const val = goalTotal(allocs, g.id);
    return { name: g.name, val, currency: g.currency };
  });
  return [
    { title: "1. Savings Goals", render: () => [h("p", { className: "figure", textContent: String(goals.length) }), ...items.map((i) => row(`${i.name} (${i.currency})`, money(i.val, i.currency)))] },
    { title: "2. Allocation Breakdown", render: () => items.map((i) => row(i.name, money(i.val, i.currency))) }
  ];
}

export function budgetSlides(data, month) {
  const budgets = (data.budgets || []).filter((b) => !month || b.period === month);
  if (!budgets.length) {
    return [{ title: "Budgets", render: () => [empty("No budgets configured for this period.")] }];
  }
  const catName = (id) => data.categories.find((c) => c.id === id)?.name || "Category";
  const rows = budgets.map((b) => {
    const p = BigInt(b.amountMinor || 0);
    const s = spent(data, b);
    return row(`${catName(b.categoryId)} (${b.currency})`, `${money(s, b.currency)} / ${money(p, b.currency)}`);
  });
  return [
    { title: "1. Planned Budgets", render: () => [h("p", { className: "figure", textContent: String(budgets.length) }), row("Period", month || "All")] },
    { title: "2. Actual Spending", render: () => rows },
    { title: "3. Visual Progress", render: () => budgets.map((b) => {
      const p = Math.max(1, Number(b.amountMinor || 1));
      const s = Number(spent(data, b));
      const pct = Math.min(100, Math.round((s / p) * 100));
      return h("div", { className: "stack" }, row(catName(b.categoryId), `${pct}%`), h("progress", { max: 100, value: pct }));
    }) }
  ];
}

export function financeOverviewSlides(data) {
  const month = new Date().toLocaleDateString("en-CA").slice(0, 7);
  const today = new Date().toLocaleDateString("en-CA");
  const from = `${month}-01`;
  const accountRows = (data.accounts || []).map((a) => row(`${a.name} (${a.currency})`, money(balance(data.ledger_transactions, a.id), a.currency)));
  const flowRows = CURRENCIES.flatMap(([currency]) => {
    const flow = monthly(data, month, currency);
    const period = between(data, from, today, currency);
    return [
      row(`Income ${currency}`, money(period.income, currency)),
      row(`Expenses ${currency}`, money(period.expense, currency)),
      row(`Net ${currency}`, money(flow.flow, currency))
    ];
  });
  const history = [...(data.operations || [])].sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt))).slice(0, 8);
  const next = [];
  if (!(data.accounts || []).length) next.push("Add a EUR or RON account.");
  if ((data.debts || []).some((d) => remaining(data.debt_entries, d.id) > 0n)) next.push("Review open debts and record a repayment.");
  if (!(data.savings_goals || []).some((g) => g.kind === "emergency" || /emergency|urgenta/i.test(g.name))) next.push("Create an emergency fund goal.");
  if (!(data.budgets || []).some((b) => b.period === month)) next.push("Set a budget for this month.");
  if (!next.length) next.push("Keep recording income, expenses, and allocations as they happen.");

  return [
    { title: "1. Current financial situation", render: () => accountRows.length ? accountRows : [empty("No accounts yet.")] },
    { title: "2. Income and expenses", render: () => flowRows },
    { title: "3. Debt overview", render: () => debtSlides(data)[0].render() },
    { title: "4. Debt repayment progress", render: () => debtSlides(data).at(-1).render() },
    { title: "5. Emergency fund", render: () => emergencyFundSlides(data)[0].render() },
    { title: "6. Savings", render: () => savingsSlides(data)[0].render() },
    { title: "7. Budgets", render: () => budgetSlides(data, month)[0].render() },
    { title: "8. Financial history", render: () => history.length ? history.map((op) => row(`${op.occurredOn} · ${op.type.replaceAll("_", " ")}`, op.description || op.type)) : [empty("No financial operations yet.")] },
    { title: "9. Financial next steps", render: () => next.map((text) => h("p", { textContent: text })) }
  ];
}
