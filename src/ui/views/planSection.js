import { h } from "./shared.js";
import { present } from "../components/presentation.js";
import { goalSlides } from "./goalSlides.js";
import { input, select, formSheet } from "../components/forms.js";
import { confirmAction, toast } from "../components/overlay.js";
import { addGoal, allocate, addBudget, reverse, goalTotal, available, spent } from "../../finance/service.js";
import { formatAmount, BASE_CURRENCY } from "../../finance/money.js";

const button = (text, onclick) => h("button", { type: "button", className: "btn", textContent: text, onclick });
const heading = (text) => h("h2", { className: "section-heading", textContent: text });

function ring(part, whole) {
  const percent = Number((part * 100n) / whole);
  const state = percent >= 100 ? "full" : percent >= 80 ? "warn" : "ok";
  const el = h("span", { className: `ring ring--${state}`, textContent: `${percent}%` });
  el.style.setProperty("--p", Math.min(percent, 100));
  return { el, state };
}

export function planSection(data, refresh) {
  const reversed = new Set(data.operations.map((o) => o.reversesOperationId));
  const goals = data.savings_goals.filter((g) => g.currency === BASE_CURRENCY).map((g) => {
    const money = (v) => formatAmount(v, g.currency);
    const total = goalTotal(data.savings_allocations, g.id);
    const history = data.savings_allocations.filter((r) => r.goalId === g.id).map((r) => {
      const op = data.operations.find((o) => o.id === r.operationId);
      if (!op) return null;
      const row = h("div", { className: "row" }, h("span", { textContent: `${op.occurredOn}${reversed.has(op.id) ? " (reversed)" : ""}` }), h("span", { textContent: money(r.amountMinor) }));
      if (op.type === "savings_earmark" && !reversed.has(op.id)) row.append(button("Reverse", async () => {
        if (!(await confirmAction("Reverse entry", "The earmark will be undone.", "Reverse"))) return;
        try { await reverse(op.id); toast("Entry reversed."); await refresh(); }
        catch (e) { toast(e.message, "error"); }
      }));
      return row;
    }).filter(Boolean);
    const allocateForm = () => formSheet(g.name,
      [select("direction", "Action", [["add", "Allocate"], ["withdraw", "Withdraw"]]), input("amount", "Amount (EUR)", "decimal")],
      (id, d) => allocate(id, { ...d, goalId: g.id }), refresh);
    const open = () => present(g.name, goalSlides({ currency: g.currency, current: total, target: BigInt(g.targetMinor), currentLabel: "Allocated to this goal",
      entries: data.savings_allocations.filter((r) => r.goalId === g.id).map((r) => ({ op: data.operations.find((o) => o.id === r.operationId), r }))
        .filter((x) => x.op)
        .sort((a, b) => a.op.createdAt.localeCompare(b.op.createdAt)).map(({ op, r }) => ({ date: op.occurredOn, amount: BigInt(r.amountMinor) })),
      actions: [["Allocate or withdraw", allocateForm]] }));
    return h("details", { className: "card" },
      h("summary", { className: "row" }, h("span", { textContent: g.name }), g.targetMinor ? ring(total, BigInt(g.targetMinor)).el : h("strong", { textContent: money(total) })),
      h("div", { className: "stack" }, h("p", { textContent: `${money(total)}${g.targetMinor ? ` of ${money(g.targetMinor)}` : " saved"}. Unallocated: ${money(available(data, g.currency))}` }),
        button("Open presentation", open), button("Allocate or withdraw", allocateForm), ...history));
  });

  const expense = data.categories.filter((c) => c.kind === "expense").map((c) => [c.id, c.name]);
  const month = new Date().toLocaleDateString("en-CA").slice(0, 7);
  const budgets = data.budgets.filter((b) => b.currency === BASE_CURRENCY).sort((a, b) => b.period.localeCompare(a.period)).map((b) => {
    const used = spent(data, b), { el, state } = ring(used, BigInt(b.amountMinor));
    const label = { ok: "Normal", warn: "Warning", full: "Exceeded" }[state];
    return h("div", { className: "row" }, h("span", { textContent: `${data.categories.find((c) => c.id === b.categoryId)?.name}, ${b.period}: ${formatAmount(used, b.currency)} of ${formatAmount(b.amountMinor, b.currency)} (${label})` }), el);
  });

  return [
    heading("Savings (EUR)"),
    button("Add goal (EUR)", () => formSheet("Add goal (EUR)",
      [input("name", "Goal name"), input("amount", "Target in EUR (empty for general savings)", "decimal"),
        select("kind", "Kind", [["goal", "Goal"], ["emergency", "Emergency fund"], ["general", "General savings, no target"]])], addGoal, refresh)),
    ...goals, heading("Budgets (EUR)"),
    expense.length
      ? button("Add budget (EUR)", () => formSheet("Add budget (EUR)",
        [select("categoryId", "Category", expense), input("period", "Month (YYYY-MM)"),
          input("amount", `Monthly amount in EUR (this month is ${month})`, "decimal")], addBudget, refresh))
      : h("p", { textContent: "Add an expense category to create a budget." }),
    ...budgets
  ];
}
