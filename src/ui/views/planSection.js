import { h } from "./shared.js";
import { present } from "../components/presentation.js";
import { goalSlides } from "./goalSlides.js";
import { input, select, formSheet } from "../components/forms.js";
import { confirmAction, toast } from "../components/overlay.js";
import { addGoal, allocate, addBudget, reverse, goalTotal, available, spent, updateGoal, archiveGoal, updateBudget, archiveBudget } from "../../finance/service.js";
import { formatAmount, BASE_CURRENCY } from "../../finance/money.js";

const button = (text, onclick) => h("button", { type: "button", className: "btn", textContent: text, onclick });
const heading = (text) => h("h2", { className: "section-heading", textContent: text });

function ring(part, whole, { cap = true } = {}) {
  const percent = Number((part * 100n) / whole);
  const shown = cap ? Math.min(percent, 100) : percent;
  const state = percent >= 100 ? "full" : percent >= 80 ? "warn" : "ok";
  const el = h("span", { className: `ring ring--${state}`, textContent: `${shown}%` });
  el.style.setProperty("--p", Math.min(shown, 100));
  return { el, state };
}

export function planSection(data, refresh) {
  const reversed = new Set(data.operations.map((o) => o.reversesOperationId));
  const opsById = new Map(data.operations.map((o) => [o.id, o]));
  const goals = data.savings_goals.filter((g) => !g.archived).map((g) => {
    const money = (v) => formatAmount(v, g.currency);
    const total = goalTotal(data.savings_allocations, g.id);
    const remaining = g.targetMinor ? BigInt(g.targetMinor) - total : 0n;
    const history = data.savings_allocations.filter((r) => r.goalId === g.id).map((r) => {
      const op = opsById.get(r.operationId);
      if (!op) return null;
      const row = h("div", { className: "row" }, h("span", { textContent: `${op.occurredOn}${reversed.has(op.id) ? " (reversed)" : ""}` }), h("span", { textContent: money(r.amountMinor) }));
      if (op.type === "savings_earmark" && !reversed.has(op.id) && g.currency === BASE_CURRENCY) row.append(button("Reverse", async () => {
        if (!(await confirmAction("Reverse entry", "The earmark will be undone.", "Reverse"))) return;
        try { await reverse(op.id); toast("Entry reversed."); await refresh(); }
        catch (e) { toast(e.message, "error"); }
      }));
      return row;
    }).filter(Boolean);
    const allocateForm = () => formSheet(g.name,
      [select("direction", "Action", [["add", "Allocate"], ["withdraw", "Withdraw"]]), input("amount", "Amount in EUR", "decimal")],
      (id, d) => allocate(id, { ...d, goalId: g.id }), refresh);
    const open = () => present(g.name, goalSlides({ currency: g.currency, current: total, target: BigInt(g.targetMinor), currentLabel: "Allocated to this goal",
      entries: data.savings_allocations.filter((r) => r.goalId === g.id).map((r) => ({ op: opsById.get(r.operationId), r }))
        .filter((x) => x.op)
        .sort((a, b) => a.op.createdAt.localeCompare(b.op.createdAt)).map(({ op, r }) => ({ date: op.occurredOn, amount: BigInt(r.amountMinor) })),
      actions: [["Allocate or withdraw", allocateForm]] }));
    return h("details", { className: "card", "data-search-record": `savings:${g.id}` },
      h("summary", { className: "row" }, h("span", { textContent: g.name }), g.targetMinor ? ring(total, BigInt(g.targetMinor)).el : h("strong", { textContent: money(total) })),
      g.currency === BASE_CURRENCY ? h("button", { type: "button", className: "btn", hidden: true, "data-search-edit": `savings:${g.id}`, onclick: () => {
        const name = input("name", "Goal name");
        const kind = select("kind", "Kind", [["goal", "Goal"], ["emergency", "Emergency fund"], ["general", "General savings, no target"]]);
        const amount = input("amount", "Target in EUR", "decimal");
        name.value = g.name;
        kind.value = g.kind || "goal";
        if (g.targetMinor) amount.value = (Number(g.targetMinor) / 100).toFixed(2);
        formSheet("Edit goal", [name, kind, amount], (_, d) => updateGoal(g.id, { ...d, updatedAt: g.updatedAt || "" }), refresh);
      } }) : null,
      h("div", { className: "stack" },
        h("p", { textContent: `${money(total)}${g.targetMinor ? ` of ${money(g.targetMinor)}` : " saved"}. ${g.targetMinor ? `${money(remaining > 0n ? remaining : 0n)} remaining. ` : ""}Unallocated: ${money(available(data, g.currency))}` }),
        button("Open presentation", open),
        g.currency === BASE_CURRENCY ? button("Allocate or withdraw", allocateForm) : h("p", { className: "warning", textContent: `Historical ${g.currency} goal. Original values are preserved.` }),
        g.currency === BASE_CURRENCY ? button("Edit", () => {
          const name = input("name", "Goal name");
          const kind = select("kind", "Kind", [["goal", "Goal"], ["emergency", "Emergency fund"], ["general", "General savings, no target"]]);
          const amount = input("amount", "Target in EUR", "decimal");
          name.value = g.name;
          kind.value = g.kind || "goal";
          if (g.targetMinor) amount.value = (Number(g.targetMinor) / 100).toFixed(2);
          formSheet("Edit goal", [name, kind, amount], (_, d) => updateGoal(g.id, { ...d, updatedAt: g.updatedAt || "" }), refresh);
        }) : null,
        button("Archive", async () => {
          if (!(await confirmAction("Archive goal", "The goal leaves the active list. Allocations stay in history.", "Archive"))) return;
          try { await archiveGoal(g.id, true, g); toast("Goal archived."); await refresh(); }
          catch (e) { toast(e.message, "error"); }
        }),
        ...history));
  });

  const expense = data.categories.filter((c) => c.kind === "expense").map((c) => [c.id, c.name]);
  const month = new Date().toLocaleDateString("en-CA").slice(0, 7);
  const budgets = data.budgets.filter((b) => !b.archived).sort((a, b) => b.period.localeCompare(a.period)).map((b) => {
    const used = spent(data, b), { el, state } = ring(used, BigInt(b.amountMinor), { cap: false });
    const label = { ok: "Normal", warn: "Warning", full: "Exceeded" }[state];
    const left = BigInt(b.amountMinor) - used;
    return h("div", { className: "panel", "data-search-record": `budget:${b.id}` },
      h("button", { type: "button", className: "btn", hidden: true, "data-search-edit": `budget:${b.id}`, onclick: () => {
        const amount = input("amount", "Monthly amount in EUR", "decimal");
        amount.value = (Number(b.amountMinor) / 100).toFixed(2);
        formSheet("Edit budget", [amount], (_, d) => updateBudget(b.id, { ...d, updatedAt: b.updatedAt || "" }), refresh);
      } }),
      h("div", { className: "row" }, h("span", { textContent: `${data.categories.find((c) => c.id === b.categoryId)?.name}, ${b.period}: ${formatAmount(used, b.currency)} of ${formatAmount(b.amountMinor, b.currency)} (${label})` }), el),
      h("p", { className: "kpi-sub", textContent: left >= 0n ? `${formatAmount(left, b.currency)} remaining` : `${formatAmount(-left, b.currency)} over budget` }),
      h("div", { className: "row" },
        button("Edit", () => {
          const amount = input("amount", "Monthly amount in EUR", "decimal");
          amount.value = (Number(b.amountMinor) / 100).toFixed(2);
          formSheet("Edit budget", [amount], (_, d) => updateBudget(b.id, { ...d, updatedAt: b.updatedAt || "" }), refresh);
        }),
        button("Archive", async () => {
          if (!(await confirmAction("Archive budget", "The budget leaves the active list. Spending history stays intact.", "Archive"))) return;
          try { await archiveBudget(b.id, true, b); toast("Budget archived."); await refresh(); }
          catch (e) { toast(e.message, "error"); }
        })
      )
    );
  });

  return [
    heading("Savings"),
    button("Add goal", () => formSheet("Add goal",
      [input("name", "Goal name"), input("amount", "Target in EUR (empty for general savings)", "decimal"),
        select("kind", "Kind", [["goal", "Goal"], ["emergency", "Emergency fund"], ["general", "General savings, no target"]])], addGoal, refresh)),
    ...goals, heading("Budgets"),
    expense.length
      ? button("Add budget", () => formSheet("Add budget",
        [select("categoryId", "Category", expense), input("period", `Month (YYYY-MM), this month is ${month}`),
          input("amount", "Monthly amount in EUR", "decimal")], addBudget, refresh))
      : h("p", { textContent: "Add an expense category to create a budget." }),
    ...budgets
  ];
}
