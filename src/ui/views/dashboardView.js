import { h, view } from "./shared.js";
import { load, balance, monthly, remaining, goalTotal, spent } from "../../finance/service.js";
import { formatAmount } from "../../finance/money.js";

const row = (label, value) => h("div", { className: "row" }, h("span", { textContent: label }), h("strong", { textContent: value }));
const panel = (title, rows, empty) => h("section", { className: "panel" }, h("h2", { className: "section-heading", textContent: title }),
  ...(rows.length ? rows : [h("p", { textContent: empty })]));
const link = (text, href) => h("a", { className: "ghost-link", textContent: text, href });

function panels(data) {
  const month = new Date().toLocaleDateString("en-CA").slice(0, 7);
  const money = [], debts = [];
  for (const c of ["EUR", "RON"]) {
    const mine = data.accounts.filter((a) => a.currency === c);
    if (mine.length) {
      const m = monthly(data, month, c);
      money.push(row(`Total balance (${c})`, formatAmount(mine.reduce((s, a) => s + balance(data.ledger_transactions, a.id), 0n), c)),
        row("Income this month", formatAmount(m.income, c)), row("Expenses this month", formatAmount(m.expense, c)));
    }
    for (const [dir, label] of [["payable", "I owe"], ["receivable", "Owed to me"]]) {
      const total = data.debts.filter((d) => d.currency === c && d.direction === dir).reduce((s, d) => s + remaining(data.debt_entries, d.id), 0n);
      if (total) debts.push(row(label, formatAmount(total, c)));
    }
  }
  const savings = data.savings_goals.map((g) => row(g.name, formatAmount(goalTotal(data.savings_allocations, g.id), g.currency) + (g.targetMinor ? ` of ${formatAmount(g.targetMinor, g.currency)}` : "")));
  const budgets = data.budgets.filter((b) => b.period === month).map((b) => row(data.categories.find((c) => c.id === b.categoryId)?.name,
    `${formatAmount(spent(data, b), b.currency)} of ${formatAmount(b.amountMinor, b.currency)}`));
  const recent = [...data.operations].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 5)
    .map((o) => row(o.description || o.type.replaceAll("_", " "), o.occurredOn));
  return [panel("Finance", money, "No accounts yet."), panel("Debts", debts, "No outstanding debts."),
    panel("Savings", savings, "No savings goals yet."), panel("Budgets this month", budgets, "No budgets this month."),
    panel("Recent activity", recent, "Nothing recorded yet."), panel("Health", [link("Open food diary", "#/health")], "")];
}

export const dashboardView = {
  id: "dashboard", label: "Dashboard", title: "Dashboard — My Assistant",
  render() {
    const hour = new Date().getHours();
    const body = h("div", { className: "stack" }, h("p", { textContent: "Loading…" }));
    load().then((data) => body.replaceChildren(...panels(data)))
      .catch((e) => body.replaceChildren(h("p", { textContent: `Storage error: ${e.message}` })));
    return view(hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening",
      link("Open Finance", "#/finance"), link("Journal", "#/journal"), body, link("Settings and backup", "#/settings"));
  }
};
