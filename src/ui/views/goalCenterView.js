import { h, view } from "./shared.js";
import { load, goalTotal, remaining } from "../../finance/service.js";
import { formatAmount } from "../../finance/money.js";
import { input, select, formSheet } from "../components/forms.js";
import { present } from "../components/presentation.js";
import { openOverlay, openMenu, confirmAction, toast } from "../components/overlay.js";
import { goalSlides } from "./goalSlides.js";
import { emptyState, loadingState } from "../components/kit_signature.js";
import { listPersonalGoals, savePersonalGoal, setPersonalGoalStatus, deletePersonalGoal } from "../../goals/personal.js";
import { bindLive } from "../../core/live.js";
import { bindSearchOpen, takeSearchOpen } from "../../search/pending.js";

const CATEGORIES = [["financial", "Financial"], ["health", "Health"], ["weight", "Weight"], ["nutrition", "Nutrition"], ["fitness", "Fitness"], ["productivity", "Productivity"], ["learning", "Learning"], ["personal", "Personal"], ["custom", "Custom"]];

function personalSlides(goals) {
  if (!goals.length) return [{ title: "Personal goals", render: () => [h("p", { className: "empty-state", textContent: "No personal goals yet." })] }];
  return goals.flatMap((g) => ([
    { title: g.name, render: () => [
      h("p", { className: "figure", textContent: g.status === "completed" ? "Completed" : "Active" }),
      h("p", { textContent: g.description || "No description." }),
      h("p", { className: "kpi-sub", textContent: [g.category, g.target && `${g.target} ${g.unit || ""}`.trim(), g.deadline && `Deadline ${g.deadline}`].filter(Boolean).join(" · ") })
    ] }
  ]));
}

function goalFields() {
  return [
    input("name", "Title"), input("description", "Description, optional"),
    select("category", "Category", CATEGORIES),
    input("target", "Target, optional", "decimal"), input("unit", "Unit, optional"),
    h("input", { type: "date", name: "deadline", className: "field", ariaLabel: "Deadline, optional" })
  ];
}

export const goalCenterView = {
  id: "goals", label: "Goal Center", title: "Goal Center — My Assistant",
  render() {
    const body = h("div", { className: "stack" }, loadingState("Loading goals…"));
    const refresh = () => Promise.all([load(), listPersonalGoals()]).then(([data, personal]) => {
      const cards = [];
      const openCenter = () => present("Goal Center", [
        ...personalSlides(personal.filter((g) => g.status !== "completed")),
        ...data.savings_goals.filter((g) => !g.archived).flatMap((g) => {
          const cur = goalTotal(data.savings_allocations, g.id);
          return goalSlides({
            currency: g.currency, current: cur, target: BigInt(g.targetMinor || 0),
            currentLabel: g.kind === "emergency" ? "Emergency fund balance" : "Allocated to goal",
            entries: data.savings_allocations.filter((r) => r.goalId === g.id).map((r) => {
              const op = data.operations.find((o) => o.id === r.operationId);
              return op ? { date: op.occurredOn, amount: BigInt(r.amountMinor) } : null;
            }).filter(Boolean).sort((a, b) => a.date.localeCompare(b.date)),
            actions: []
          }).map((slide) => ({ ...slide, title: `${g.name}: ${slide.title}` }));
        })
      ]);
      cards.push(h("div", { className: "row" },
        h("button", { type: "button", className: "btn btn--primary", textContent: "Add personal goal", onclick: () => formSheet("Add personal goal", goalFields(), savePersonalGoal, refresh) }),
        h("button", { type: "button", className: "btn", textContent: "Goal Center presentation", onclick: openCenter })
      ));
      for (const g of personal) {
        const openDetails = () => openOverlay(g.name, h("div", { className: "stack" },
          h("p", { textContent: g.description || "No description." }),
          h("p", { className: "kpi-sub", textContent: [g.category, g.target && `${g.target} ${g.unit || ""}`.trim(), g.deadline && `Deadline ${g.deadline}`, g.status].filter(Boolean).join(" · ") }),
          h("button", { type: "button", className: "btn", textContent: "Edit", onclick: () => {
            const fields = goalFields();
            fields.forEach((f) => { if (g[f.name] != null) f.value = g[f.name]; });
            formSheet("Edit goal", fields, (_, d) => savePersonalGoal(g.id, d, g), refresh);
          } }),
          h("button", { type: "button", className: "btn btn--primary", textContent: g.status === "completed" ? "Mark active" : "Mark complete", onclick: async () => {
            await setPersonalGoalStatus(g.id, g.status === "completed" ? "active" : "completed");
            toast(g.status === "completed" ? "Goal reopened." : "Goal completed.");
            refresh();
          } })
        ));
        cards.push(h("div", { className: `panel${g.status === "completed" ? " panel--complete" : ""}` },
          h("div", { className: "row" }, h("strong", { textContent: g.name }), h("span", { className: `status-pill${g.status === "completed" ? " status-pill--done" : ""}`, textContent: g.status || "active" })),
          h("p", { textContent: g.description || "No description." }),
          h("p", { className: "kpi-sub", textContent: [g.category, g.target && `${g.target} ${g.unit || ""}`.trim(), g.deadline && `Deadline ${g.deadline}`].filter(Boolean).join(" · ") }),
          h("div", { className: "row" },
            h("button", { type: "button", className: "btn", textContent: "Details", onclick: openDetails }),
            h("button", { type: "button", className: "btn", textContent: "Actions", onclick: () => openMenu(g.name, [
              ["Open details", openDetails],
              ["Open presentation", openCenter],
              [g.status === "completed" ? "Mark active" : "Mark complete", async () => { await setPersonalGoalStatus(g.id, g.status === "completed" ? "active" : "completed"); refresh(); }],
              ["Delete", async () => { if (await confirmAction("Delete goal", `Delete ${g.name}?`, "Delete")) { await deletePersonalGoal(g.id); toast("Goal deleted."); refresh(); } }, "danger"]
            ]) })
          )
        ));
      }
      for (const g of data.savings_goals.filter((x) => !x.archived)) {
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
          h("div", { className: "row" }, h("strong", { textContent: g.name }), h("span", { className: "status-pill", textContent: g.kind })),
          h("p", { className: "kpi-value", textContent: formatAmount(cur, g.currency) }),
          h("p", { className: "kpi-sub", textContent: g.targetMinor ? `${formatAmount(g.targetMinor, g.currency)} target · ${pct}%` : "Saved" }),
          g.targetMinor ? h("progress", { max: 100, value: pct }) : h("span"), btn));
      }
      for (const d of data.debts.filter((x) => !x.archived)) {
        const left = remaining(data.debt_entries, d.id);
        cards.push(h("div", { className: "panel" },
          h("div", { className: "row" }, h("strong", { textContent: `Debt: ${d.name}` }), h("span", { textContent: d.direction === "payable" ? "I owe" : "Owed to me" })),
          h("p", { textContent: `${formatAmount(left, d.currency)} remaining` })));
      }
      if (cards.length === 1) {
        cards.push(emptyState({ title: "No goals yet", description: "Add a personal goal, or create a savings goal or debt in Finance.", actionLabel: "Add personal goal", onAction: () => document.querySelector(".view .btn--primary")?.click() }));
      }
      body.replaceChildren(...cards);
      const pending = takeSearchOpen(["goal"]);
      const goal = pending && personal.find((g) => g.id === pending.id);
      if (goal) {
        const fields = goalFields();
        fields.forEach((f) => { if (goal[f.name] != null) f.value = goal[f.name]; });
        formSheet("Edit goal", fields, (_, d) => savePersonalGoal(goal.id, d, goal), refresh);
      }
    }).catch((e) => body.replaceChildren(h("p", { textContent: `Storage error: ${e.message}` })));
    refresh();
    bindLive(body, refresh);
    bindSearchOpen(body, refresh);
    return view("Goal Center", body);
  }
};
