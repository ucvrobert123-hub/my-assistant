import { h } from "./shared.js";
import { periodPicker } from "../components/period.js";
import { between, balance, remaining, goalTotal, spent, activeAccounts } from "../../finance/service.js";
import { formatAmount, BASE_CURRENCY } from "../../finance/money.js";

const row = (label, value) => h("div", { className: "row" }, h("span", { textContent: label }), h("strong", { textContent: value }));

export function reportSection(data) {
  const body = h("div", { className: "stack" });
  const period = periodPicker(() => draw());
  const draw = () => {
    const [from, to] = period.range();
    const m = between(data, from, to, BASE_CURRENCY);
    const accounts = activeAccounts(data.accounts, { includeArchived: true }).filter((a) => a.currency === BASE_CURRENCY);
    const parts = [
      h("p", { className: "kpi-sub", textContent: "Income is money received. Operating expenses are purchases and bills. Debt repayments, savings allocations, transfers, and adjustments are listed separately so they are not mixed into those two figures." }),
      row("Income", formatAmount(m.income, BASE_CURRENCY)),
      row("Operating expenses", formatAmount(m.expense, BASE_CURRENCY)),
      row("Debt repayments", formatAmount(m.debtPaid, BASE_CURRENCY)),
      row("Debt receipts", formatAmount(m.debtReceived, BASE_CURRENCY)),
      row("Adjustments", formatAmount(m.adjustments, BASE_CURRENCY)),
      row("Savings allocated", formatAmount(m.savingsAllocated, BASE_CURRENCY)),
      row("Net cash flow", formatAmount(m.flow, BASE_CURRENCY)),
      h("p", { className: "kpi-sub", textContent: "Net cash flow is the change in account balances for this period, excluding opening balances and transfers between your own accounts." })
    ];
    for (const account of accounts) {
      parts.push(row(`${account.name}${account.archived ? " (archived)" : ""}`, formatAmount(balance(data.ledger_transactions, account.id), account.currency)));
    }
    for (const [id, v] of m.byCategory) if (v) parts.push(row(`· ${data.categories.find((x) => x.id === id)?.name || "No category"}`, formatAmount(v, BASE_CURRENCY)));
    const month = to.slice(0, 7);
    for (const budget of data.budgets.filter((b) => !b.archived && b.period === month)) {
      const used = spent(data, budget);
      parts.push(row(`Budget · ${data.categories.find((c) => c.id === budget.categoryId)?.name || "Category"}`, `${formatAmount(used, BASE_CURRENCY)} of ${formatAmount(budget.amountMinor, BASE_CURRENCY)}`));
    }
    for (const goal of data.savings_goals.filter((g) => !g.archived)) {
      parts.push(row(`Savings · ${goal.name}`, formatAmount(goalTotal(data.savings_allocations, goal.id), goal.currency)));
    }
    for (const debt of data.debts.filter((d) => !d.archived)) {
      parts.push(row(`Debt · ${debt.name}`, `${formatAmount(remaining(data.debt_entries, debt.id), debt.currency)} remaining`));
    }
    if (!accounts.length) parts.unshift(h("p", { textContent: "Add a EUR account to begin reporting." }));
    body.replaceChildren(...parts);
  };
  draw();
  return [h("h2", { className: "section-heading", textContent: "Reports" }), period.element, body];
}
