import { h, view } from "./shared.js";
import { load, goalTotal, remaining } from "../../finance/service.js";
import { formatAmount } from "../../finance/money.js";
import { all, save } from "../../health/records.js";
import { input, select, formSheet } from "../components/forms.js";
import { present } from "../components/presentation.js";
import { goalSlides } from "./goalSlides.js";

export const goalCenterView = {
  id: "goals", label: "Goal Center", title: "Goal Center — My Assistant",
  render() {
    const body = h("div", { className: "stack" }, h("p", { textContent: "Loading…" }));
    Promise.all([load(), all("meta")]).then(([data, meta]) => {
      const cards = [];
      const personal = meta.filter((m) => m.id.startsWith("goal:"));
      cards.push(h("button", { type: "button", className: "btn btn--primary", textContent: "Add personal goal", onclick: () => formSheet("Add personal goal", [
        input("name", "Title"), input("description", "Description, optional"),
        select("category", "Category", [["health", "Health"], ["weight", "Weight"], ["nutrition", "Nutrition"], ["fitness", "Fitness"], ["learning", "Learning"], ["personal", "Personal"], ["custom", "Custom"]]),
        input("target", "Target, optional", "decimal"), input("unit", "Unit, optional"), input("deadline", "Deadline YYYY-MM-DD, optional")
      ], async (id, d) => {
        if (!d.name?.trim()) throw new Error("Enter a goal title.");
        await save("meta", { id: `goal:${id}`, name: d.name.trim(), description: d.description?.trim() || "", category: d.category, target: d.target || "", unit: d.unit || "", deadline: d.deadline || "", status: "active", createdAt: new Date().toISOString() });
      }, () => goalCenterView.render() && location.reload()) }));
      for (const g of personal) {
        cards.push(h("div", { className: "panel" },
          h("div", { className: "row" }, h("strong", { textContent: g.name }), h("span", { textContent: g.category })),
          h("p", { textContent: g.description || "No description." }),
          h("p", { className: "kpi-sub", textContent: [g.target && `${g.target} ${g.unit}`.trim(), g.deadline && `Deadline ${g.deadline}`, g.status].filter(Boolean).join(" · ") })));
      }
      for (const g of data.savings_goals) {
        const cur = goalTotal(data.savings_allocations, g.id);
        const pct = g.targetMinor ? Math.min(100, Number((cur * 100n) / BigInt(g.targetMinor))) : 0;
        const btn = h("button", { type: "button", className: "btn", textContent: "Open presentation", onclick: () =>
          present(g.name, goalSlides({ currency: g.currency, current: cur, target: BigInt(g.targetMinor || 0),
            currentLabel: g.kind === "emergency" ? "Emergency fund balance" : "Allocated to goal",
            entries: data.savings_allocations.filter((r) => r.goalId === g.id).map((r) => {
              const op = data.operations.find((o) => o.id === r.operationId);
              return op ? { date: op.occurredOn, amount: BigInt(r.amountMinor) } : null;
            }).filter(Boolean).sort((a, b) => a.date.localeCompare(b.date)),
            actions: [] })) });
        cards.push(h("div", { className: "panel" },
          h("div", { className: "row" }, h("strong", { textContent: g.name }), h("span", { textContent: g.kind })),
          h("p", { textContent: `${formatAmount(cur, g.currency)}${g.targetMinor ? ` of ${formatAmount(g.targetMinor, g.currency)} (${pct}%)` : " saved"}` }),
          g.targetMinor ? h("progress", { max: 100, value: pct }) : h("span"), btn));
      }
      for (const d of data.debts) {
        const left = remaining(data.debt_entries, d.id);
        cards.push(h("div", { className: "panel" },
          h("div", { className: "row" }, h("strong", { textContent: `Debt: ${d.name}` }), h("span", { textContent: d.direction === "payable" ? "I owe" : "Owed to me" })),
          h("p", { textContent: `${formatAmount(left, d.currency)} remaining` })));
      }
      body.replaceChildren(...cards);
    }).catch((e) => body.replaceChildren(h("p", { textContent: `Storage error: ${e.message}` })));
    return view("Goal Center", body);
  }
};
