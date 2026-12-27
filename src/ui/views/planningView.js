import { h, view } from "./shared.js";
import { input, select, formSheet } from "../components/forms.js";
import { confirmAction, toast } from "../components/overlay.js";
import { emptyState } from "../components/kit_signature.js";
import { listTasks, createTask, completeTask, deleteTask, updateTask, listRoutines, saveRoutine, deleteRoutine } from "../../tasks/tasks.js";
import { todayIso } from "../../core/locale.js";
import { buildDailyPlan } from "../../planning/daily.js";
import { bindLive } from "../../core/live.js";
import { listPersonalGoals } from "../../goals/personal.js";
import { bindSearchOpen, takeSearchOpen } from "../../search/pending.js";

export const planningView = {
  id: "planning", label: "Planning", title: "Planning — My Assistant",
  render() {
    const body = h("div", { className: "stack" }, h("p", { className: "kpi-sub", textContent: "Loading plan…" }));
    const refresh = async () => {
      const today = todayIso();
      const [tasks, routines, plan, goals] = await Promise.all([listTasks(), listRoutines(), buildDailyPlan(today), listPersonalGoals()]);
      const open = tasks.filter((t) => !t.completed).sort((a, b) => (a.dueDate || "9999").localeCompare(b.dueDate || "9999"));
      const done = tasks.filter((t) => t.completed);
      const goalOptions = [["", "No linked goal"], ...goals.filter((g) => g.status !== "completed").map((g) => [g.id, g.name])];
      const add = () => formSheet("Add task", [
        input("title", "Task"), input("notes", "Notes, optional"),
        select("priority", "Priority", [["normal", "Normal"], ["high", "High"], ["low", "Low"]]),
        select("goalId", "Linked goal", goalOptions),
        h("input", { type: "date", name: "dueDate", className: "field", ariaLabel: "Due date", value: today })
      ], createTask, refresh);
      const editTask = (t) => {
        const fields = [
          input("title", "Task"), input("notes", "Notes, optional"),
          select("priority", "Priority", [["normal", "Normal"], ["high", "High"], ["low", "Low"]]),
          select("goalId", "Linked goal", goalOptions),
          h("input", { type: "date", name: "dueDate", className: "field", ariaLabel: "Due date" })
        ];
        fields.forEach((f) => { if (t[f.name] != null) f.value = t[f.name]; });
        formSheet("Edit task", fields, (_, d) => updateTask(t.id, d), refresh);
      };
      const taskRow = (t) => h("div", { className: "row" },
        h("label", { className: "btn" }, h("input", { type: "checkbox", checked: t.completed, ariaLabel: `Complete ${t.title}`, onchange: async () => { await completeTask(t.id, !t.completed); await refresh(); } }), h("span", { textContent: t.title })),
        h("span", { className: "kpi-sub", textContent: [t.priority, t.dueDate, t.goalId && goals.find((g) => g.id === t.goalId)?.name].filter(Boolean).join(" · ") }),
        h("button", { type: "button", className: "btn", textContent: "Edit", "data-search-edit": `task:${t.id}`, onclick: () => editTask(t) }),
        h("button", { type: "button", className: "btn btn--danger", textContent: "Delete", onclick: async () => { if (await confirmAction("Delete task", `Delete ${t.title}?`, "Delete")) { await deleteTask(t.id); await refresh(); } } })
      );
      body.replaceChildren(...[
        h("section", { className: "panel" },
          h("h2", { className: "section-heading", textContent: "Daily plan" }),
          h("p", { className: "kpi-sub", textContent: plan.summary.join(" · ") }),
          ...(plan.reminders.length ? plan.reminders.map((r) => h("p", { textContent: `${r.state}: ${r.title}${r.time ? ` · ${r.time}` : ""}` })) : [h("p", { className: "kpi-sub", textContent: "No reminders due today." })]),
          ...(plan.overdueTasks.length ? plan.overdueTasks.map((t) => h("p", { textContent: `Overdue task: ${t.title} · ${t.dueDate}` })) : []),
          ...(plan.todayTasks.length ? plan.todayTasks.map((t) => h("p", { className: "kpi-sub", textContent: `Today: ${t.title}` })) : []),
          ...(plan.laterTasks.length ? plan.laterTasks.map((t) => h("p", { className: "kpi-sub", textContent: `Later: ${t.title}${t.dueDate ? ` · ${t.dueDate}` : ""}` })) : []),
          ...(plan.goals.length ? plan.goals.map((g) => h("p", { className: "kpi-sub", textContent: `Goal deadline: ${g.name} · ${g.deadline}` })) : [])
        ),
        h("div", { className: "row" },
          h("button", { type: "button", className: "btn btn--primary", textContent: "Add task", onclick: add }),
          h("button", { type: "button", className: "btn", textContent: "Add routine", onclick: () => formSheet("Add routine", [input("name", "Routine name"), h("textarea", { name: "items", className: "field", ariaLabel: "Checklist items, one per line", placeholder: "One item per line" })], saveRoutine, refresh) })
        ),
        h("section", { className: "panel" },
          h("h2", { className: "section-heading", textContent: "Today and upcoming" }),
          ...(open.length ? open.map(taskRow) : [emptyState({ title: "No open tasks", description: "Add a task for today or later this week.", actionLabel: "Add task", onAction: add })])
        ),
        h("section", { className: "panel" },
          h("h2", { className: "section-heading", textContent: "Routines" }),
          ...(routines.length ? routines.map((r) => h("div", { className: "stack" },
            h("div", { className: "row" }, h("strong", { textContent: r.name }),
              h("button", { type: "button", className: "btn", textContent: "Edit", "data-search-edit": `routine:${r.id}`, onclick: () => {
                const fields = [input("name", "Routine name"), h("textarea", { name: "items", className: "field", ariaLabel: "Checklist items, one per line" })];
                fields[0].value = r.name;
                fields[1].value = (r.items || []).join("\n");
                formSheet("Edit routine", fields, (_, d) => saveRoutine(r.id, d), refresh);
              } }),
              h("button", { type: "button", className: "btn btn--danger", textContent: "Delete", onclick: async () => {
                if (!(await confirmAction("Delete routine", `Delete ${r.name}?`, "Delete"))) return;
                await deleteRoutine(r.id); toast("Routine deleted."); await refresh();
              } })
            ),
            ...r.items.map((item) => h("p", { className: "kpi-sub", textContent: item }))
          )) : [h("p", { className: "kpi-sub", textContent: "No routines yet. A routine is a reusable checklist you create yourself." })])
        ),
        done.length ? h("section", { className: "panel" }, h("h2", { className: "section-heading", textContent: "Completed" }), ...done.map((t) => h("div", { className: "row" },
          h("span", { textContent: t.title }),
          h("button", { type: "button", className: "btn", textContent: "Reopen", onclick: async () => { await completeTask(t.id, false); await refresh(); } }),
          h("button", { type: "button", className: "btn", textContent: "Edit", "data-search-edit": `task:${t.id}`, onclick: () => editTask(t) })
        ))) : null
      ].filter(Boolean));
      const pending = takeSearchOpen(["task", "routine"]);
      if (pending) body.querySelector(`[data-search-edit="${pending.kind}:${pending.id}"]`)?.click();
    };
    refresh().catch((e) => body.replaceChildren(h("p", { className: "warning", textContent: e.message })));
    bindLive(body, refresh);
    bindSearchOpen(body, refresh);
    return view("Planning", body);
  }
};
