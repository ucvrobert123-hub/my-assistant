import { h, view } from "./shared.js";
import { load, goalTotal, remaining } from "../../finance/service.js";
import { formatAmount } from "../../finance/money.js";
import { input, select, formSheet } from "../components/forms.js";
import { present } from "../components/presentation.js";
import { openOverlay, openMenu, confirmAction, toast } from "../components/overlay.js";
import { goalSlides } from "./goalSlides.js";
import { emptyState, loadingState } from "../components/kit_signature.js";
import { listPersonalGoals, savePersonalGoal, setPersonalGoalStatus, deletePersonalGoal, goalTaskProgress } from "../../goals/personal.js";
import { listTasks, createTask } from "../../tasks/tasks.js";
import { daysBetween, formatDay } from "../../progress/dates.js";
import { todayIso } from "../../core/locale.js";
import { bindLive } from "../../core/live.js";
import { bindSearchOpen, takeSearchOpen, queueSearchOpen } from "../../search/pending.js";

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
  id: "goals", label: "Goals", title: "Goals — My Assistant",
  render() {
    const body = h("div", { className: "stack" }, loadingState("Loading goals…"));
    const refresh = () => Promise.all([load(), listPersonalGoals(), listTasks()]).then(([data, personal, tasks]) => {
      const today = todayIso();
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
        h("button", { type: "button", className: "btn", textContent: "Goals presentation", onclick: openCenter })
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
            await setPersonalGoalStatus(g.id, g.status === "completed" ? "active" : "completed", g);
            toast(g.status === "completed" ? "Goal reopened." : "Goal completed.");
            refresh();
          } })
        ));
        const progress = goalTaskProgress(g.id, tasks);
        const days = g.deadline ? daysBetween(today, g.deadline) : null;
        const addTask = () => formSheet(`Add task for ${g.name}`, [
          input("title", "Task"),
          h("input", { type: "date", name: "dueDate", className: "field", ariaLabel: "Due date, optional", value: today })
        ], (id, d) => createTask(id, { ...d, goalId: g.id }), refresh);
        cards.push(h("div", { className: `panel${g.status === "completed" ? " panel--complete" : ""}`, "data-space": "progress" },
          h("div", { className: "row" }, h("strong", { textContent: g.name }), h("span", { className: `status-pill${g.status === "completed" ? " status-pill--done" : ""}`, textContent: g.status || "active" })),
          g.description ? h("p", { textContent: g.description }) : null,
          h("div", { className: "inline" },
            h("span", { className: "chip", textContent: CATEGORIES.find(([id]) => id === g.category)?.[1] || "Personal" }),
            g.target ? h("span", { className: "chip", textContent: `Target ${g.target} ${g.unit || ""}`.trim() }) : null,
            g.deadline && g.status !== "completed" ? h("span", { className: `chip${days < 0 ? " chip--danger" : days <= 7 ? " chip--warn" : ""}`, textContent: days < 0 ? `Deadline passed ${formatDay(g.deadline)}` : days === 0 ? "Deadline today" : `${days} day${days === 1 ? "" : "s"} left · ${formatDay(g.deadline)}` }) : null),
          progress.total ? h("div", { className: "stack-xs" },
            h("div", { className: "bar" },
              h("span", { className: "bar__label", textContent: "Linked tasks" }),
              h("span", { className: "bar__value", textContent: `${progress.done} of ${progress.total} done` }),
              h("span", { className: "bar__track" }, h("span", { className: "bar__fill", style: `width:${Math.round(progress.share * 100)}%` }))),
            ...progress.next.map((t) => h("a", {
              className: "kpi-sub link-row",
              href: "#/planning",
              "data-open-task": t.id,
              onclick: (event) => {
                event.preventDefault();
                queueSearchOpen("task", t.id);
                location.hash = "#/planning";
              }
            }, h("span", { textContent: `Next: ${t.title}` }), h("span", { textContent: t.dueDate ? formatDay(t.dueDate) : "Anytime" }))))
            : h("p", { className: "kpi-sub", textContent: "No tasks linked yet. Small next steps make a goal easier to move." }),
          h("div", { className: "inline" },
            g.status !== "completed" ? h("button", { type: "button", className: "btn", textContent: "Add task for this goal", onclick: addTask }) : null,
            h("button", { type: "button", className: "btn", textContent: "Details", onclick: openDetails }),
            h("button", { type: "button", className: "btn", textContent: "Actions", onclick: () => openMenu(g.name, [
              ["Open details", openDetails],
              ["Add task for this goal", addTask],
              ["Open presentation", openCenter],
              [g.status === "completed" ? "Mark active" : "Mark complete", async () => { await setPersonalGoalStatus(g.id, g.status === "completed" ? "active" : "completed", g); refresh(); }],
              ["Delete", async () => { if (await confirmAction("Delete goal", `Delete ${g.name}?`, "Delete")) { await deletePersonalGoal(g.id, g); toast("Goal deleted."); refresh(); } }, "danger"]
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
        cards.push(h("div", { className: "panel", "data-space": "money" },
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
        cards.push(emptyState({ title: "No goals yet", description: "Add a personal goal, or create a savings goal or debt in Money.", actionLabel: "Add personal goal", onAction: () => document.querySelector(".view .btn--primary")?.click() }));
      }
      const [toolbar, ...rest] = cards;
      body.replaceChildren(toolbar, rest.length && !rest[0].classList.contains("empty-card") ? h("div", { className: "bento-grid" }, ...rest) : rest[0]);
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
    return view("Goals", body);
  }
};
