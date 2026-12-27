import { h, view } from "./shared.js";
import { load, balance, monthly, remaining, goalTotal, spent } from "../../finance/service.js";
import { formatAmount, BASE_CURRENCY } from "../../finance/money.js";

const row = (label, value) => h("div", { className: "row" }, h("span", { textContent: label }), h("strong", { textContent: value }));
const panel = (title, rows, empty) => h("section", { className: "panel" }, h("h2", { className: "section-heading", textContent: title }),
  ...(rows.length ? rows : [h("p", { textContent: empty })]));
const link = (text, href) => h("a", { className: "ghost-link", textContent: text, href });

function panels(data) {
  const month = new Date().toLocaleDateString("en-CA").slice(0, 7);
  const money = [], debts = [];
  const mine = data.accounts.filter((a) => a.currency === BASE_CURRENCY);
  if (mine.length) {
    const m = monthly(data, month, BASE_CURRENCY);
    money.push(row("Total balance (EUR)", formatAmount(mine.reduce((s, a) => s + balance(data.ledger_transactions, a.id), 0n), BASE_CURRENCY)),
      row("Income this month", formatAmount(m.income, BASE_CURRENCY)), row("Expenses this month", formatAmount(m.expense, BASE_CURRENCY)));
  }
  for (const [dir, label] of [["payable", "I owe (EUR)"], ["receivable", "Owed to me (EUR)"]]) {
    const total = data.debts.filter((d) => d.currency === BASE_CURRENCY && d.direction === dir).reduce((s, d) => s + remaining(data.debt_entries, d.id), 0n);
    if (total) debts.push(row(label, formatAmount(total, BASE_CURRENCY)));
  }
  const savings = data.savings_goals.filter((g) => g.currency === BASE_CURRENCY).map((g) =>
    row(g.name, formatAmount(goalTotal(data.savings_allocations, g.id), BASE_CURRENCY) + (g.targetMinor ? ` of ${formatAmount(g.targetMinor, BASE_CURRENCY)}` : "")));
  const budgets = data.budgets.filter((b) => b.currency === BASE_CURRENCY && b.period === month).map((b) =>
    row(data.categories.find((c) => c.id === b.categoryId)?.name, `${formatAmount(spent(data, b), BASE_CURRENCY)} of ${formatAmount(b.amountMinor, BASE_CURRENCY)}`));
  const recent = [...data.operations].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 5)
    .map((o) => row(o.description || o.type.replaceAll("_", " "), o.occurredOn));
  return [
    h("div", { className: "shortcut-grid" },
      link("Goal Center", "#/goals"), link("Weekly Review", "#/review"),
      link("Activity Calendar", "#/calendar"), link("Life Timeline", "#/journal")),
    panel("Finance (EUR)", money, "No EUR accounts yet."),
    panel("Debts (EUR)", debts, "No outstanding EUR debts."),
    panel("Savings (EUR)", savings, "No EUR savings goals yet."),
    panel("Budgets this month", budgets, "No budgets this month."),
    panel("Recent activity", recent, "Nothing recorded yet."),
    panel("Quick Links", [link("Open Finance", "#/finance"), link("Open Health & Food", "#/health"), link("Settings & Backup", "#/settings")], "")
  ];
}

export const dashboardView = {
  id: "dashboard", label: "Dashboard", title: "Dashboard — My Assistant",
  render() {
    const hour = new Date().getHours();
    const body = h("div", { className: "stack" }, h("p", { textContent: "Loading…" }));
    load().then((data) => body.replaceChildren(...panels(data)))
      .catch((e) => body.replaceChildren(h("p", { textContent: `Storage error: ${e.message}` })));
    return view(hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening", body);
  }
};
