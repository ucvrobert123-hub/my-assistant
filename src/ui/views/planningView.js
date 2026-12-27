import { h, view } from "./shared.js";
import { input, select, formSheet } from "../components/forms.js";
import { confirmAction, toast } from "../components/overlay.js";
import { emptyState } from "../components/kit_signature.js";
import { listTasks, createTask, completeTask, deleteTask, listRoutines, saveRoutine } from "../../tasks/tasks.js";
import { todayIso } from "../../core/locale.js";

export const planningView = {
  id: "planning", label: "Planning", title: "Planning — My Assistant",
  render() {
    const body = h("div", { className: "stack" }, h("p", { className: "kpi-sub", textContent: "Loading plan…" }));
    const refresh = async () => {
      const today = todayIso();
      const [tasks, routines] = await Promise.all([listTasks(), listRoutines()]);
      const open = tasks.filter((t) => !t.completed).sort((a, b) => (a.dueDate || "9999").localeCompare(b.dueDate || "9999"));
      const done = tasks.filter((t) => t.completed);
      const add = () => formSheet("Add task", [
        input("title", "Task"), input("notes", "Notes, optional"),
        select("priority", "Priority", [["normal", "Normal"], ["high", "High"], ["low", "Low"]]),
        h("input", { type: "date", name: "dueDate", className: "field", ariaLabel: "Due date", value: today })
      ], createTask, refresh);
      body.replaceChildren(...[
        h("div", { className: "row" },
          h("button", { type: "button", className: "btn btn--primary", textContent: "Add task", onclick: add }),
          h("button", { type: "button", className: "btn", textContent: "Add routine", onclick: () => formSheet("Add routine", [input("name", "Routine name"), h("textarea", { name: "items", className: "field", ariaLabel: "Checklist items, one per line", placeholder: "One item per line" })], saveRoutine, refresh) })
        ),
        h("section", { className: "panel" },
          h("h2", { className: "section-heading", textContent: "Today and upcoming" }),
          ...(open.length ? open.map((t) => h("div", { className: "row" },
            h("label", { className: "btn" }, h("input", { type: "checkbox", checked: t.completed, ariaLabel: `Complete ${t.title}`, onchange: async () => { await completeTask(t.id, true); await refresh(); } }), h("span", { textContent: t.title })),
            h("span", { className: "kpi-sub", textContent: [t.priority, t.dueDate].filter(Boolean).join(" · ") }),
            h("button", { type: "button", className: "btn btn--danger", textContent: "Delete", onclick: async () => { if (await confirmAction("Delete task", `Delete ${t.title}?`, "Delete")) { await deleteTask(t.id); await refresh(); } } })
          )) : [emptyState({ title: "No open tasks", description: "Add a task for today or later this week.", actionLabel: "Add task", onAction: add })])
        ),
        h("section", { className: "panel" },
          h("h2", { className: "section-heading", textContent: "Routines" }),
          ...(routines.length ? routines.map((r) => h("div", { className: "stack" }, h("strong", { textContent: r.name }), ...r.items.map((item) => h("p", { className: "kpi-sub", textContent: item })))) : [h("p", { className: "kpi-sub", textContent: "No routines yet. A routine is a reusable checklist you create yourself." })])
        ),
        done.length ? h("section", { className: "panel" }, h("h2", { className: "section-heading", textContent: "Completed" }), ...done.map((t) => h("p", { textContent: t.title }))) : null
      ].filter(Boolean));
    };
    refresh().catch((e) => body.replaceChildren(h("p", { className: "warning", textContent: e.message })));
    return view("Planning", body);
  }
};
