import { h, view } from "./shared.js";
import { input, select, formSheet } from "../components/forms.js";
import { confirmAction, toast, openMenu } from "../components/overlay.js";
import { emptyState, loadingState } from "../components/kit_signature.js";
import { listTasks, createTask, completeTask, deleteTask, updateTask, moveTask, listRoutines, saveRoutine, deleteRoutine, TASK_RECURRENCE } from "../../tasks/tasks.js";
import { listReminders, deleteReminder, rescheduleReminder } from "../../reminders/reminders.js";
import { todayIso } from "../../core/locale.js";
import { bindLive } from "../../core/live.js";
import { listPersonalGoals } from "../../goals/personal.js";
import { bindSearchOpen, takeSearchOpen, queueSearchOpen } from "../../search/pending.js";
import { taskItem, reminderItem } from "../../today/agenda.js";
import { agendaRow } from "../components/agendaRow.js";
import { captureBox } from "../components/capture.js";
import { addDays, formatDay, weekday } from "../../progress/dates.js";
import { listEvents, eventsOn } from "../../calendar/events.js";

const TABS = [["today", "Today"], ["upcoming", "Upcoming"], ["anytime", "Anytime"], ["done", "Done"]];
const PRIORITY_OPTIONS = [["normal", "Normal"], ["high", "High"], ["low", "Low"]];
let lastTab = "today";

function taskFields(goals, task = {}) {
  const goalOptions = [["", "No linked goal"], ...goals.filter((g) => g.status !== "completed" || g.id === task.goalId).map((g) => [g.id, g.name])];
  const fields = [
    input("title", "Task"), input("notes", "Notes, optional"),
    select("priority", "Priority", PRIORITY_OPTIONS),
    select("goalId", "Linked goal", goalOptions),
    h("input", { type: "date", name: "dueDate", className: "field", ariaLabel: "Due date, optional" }),
    select("recurrence", "Repeats", TASK_RECURRENCE)
  ];
  for (const field of fields) {
    const key = field.name || field.getAttribute("name");
    if (task[key] != null && task[key] !== "") field.value = task[key];
  }
  return fields;
}

function weekendDate(today) {
  const day = weekday(today);
  return day >= 5 ? today : addDays(today, 5 - day);
}

export const planningView = {
  id: "planning", label: "Plan", title: "Plan — My Assistant",
  render() {
    let tab = lastTab;
    const capture = captureBox({ placeholder: "Add a task…", label: "Add to your plan" });
    const tabs = h("div", { className: "segmented", role: "group", ariaLabel: "Show" });
    const list = h("section", { className: "panel", "aria-label": "Plan items" });
    const side = h("div", { className: "today-col" });
    const body = h("div", { className: "stack" }, loadingState("Loading plan…"));

    const refresh = async () => {
      const today = todayIso();
      const time = new Date().toTimeString().slice(0, 5);
      const [tasks, reminders, routines, goals, events] = await Promise.all([listTasks(), listReminders(), listRoutines(), listPersonalGoals(), listEvents()]);
      const todayEvents = eventsOn(events, today);
      const goalName = new Map(goals.map((g) => [g.id, g.name]));
      const items = [
        ...tasks.filter((t) => !t.completed).map((t) => taskItem(t, today)),
        ...reminders.filter((r) => !r.completed && r.date).map((r) => reminderItem(r, today, time))
      ].sort((a, b) => (a.date || "9999").localeCompare(b.date || "9999") || (a.time || "99").localeCompare(b.time || "99") || a.title.localeCompare(b.title));
      const done = tasks.filter((t) => t.completed).sort((a, b) => String(b.completedAt || b.updatedAt || "").localeCompare(String(a.completedAt || a.updatedAt || ""))).slice(0, 60);
      const groups = {
        today: items.filter((i) => i.state === "overdue" || i.state === "today" || i.state === "due"),
        upcoming: items.filter((i) => i.state === "upcoming"),
        anytime: items.filter((i) => i.state === "anytime")
      };

      const addTask = (preset = {}) => formSheet("Add task", taskFields(goals, { dueDate: today, ...preset }), createTask, refresh);
      const editTask = (task) => formSheet("Edit task", taskFields(goals, task), (_, d) => updateTask(task.id, { ...d, updatedAt: task.updatedAt || "" }), refresh);
      const editReminder = (r) => { queueSearchOpen("reminder", r.id); location.hash = "#/reminders"; };
      const open = (item) => (item.kind === "task" ? editTask(item.record) : editReminder(item.record));
      const menu = (item) => {
        const move = (date) => async () => {
          try {
            if (item.kind === "task") await moveTask(item.id, date, item.record);
            else await rescheduleReminder(item.id, date, item.time, item.record);
            toast(date ? `Moved to ${formatDay(date)}.` : "Moved to Anytime.");
          } catch (e) { toast(e.message, "error"); }
        };
        openMenu(item.title, [
          ["Edit", () => open(item)],
          ["Move to today", move(today)],
          ["Move to tomorrow", move(addDays(today, 1))],
          ["Move to the weekend", move(weekendDate(today))],
          ["Move to next week", move(addDays(today, 7 - weekday(today)))],
          ...(item.kind === "task" ? [["Move to Anytime", move("")]] : []),
          ...(item.kind === "task" && item.priority !== "high" ? [["Mark high priority", async () => { await updateTask(item.id, { priority: "high", updatedAt: item.record?.updatedAt || "" }); }]] : []),
          ...(item.kind === "task" && item.priority === "high" ? [["Remove high priority", async () => { await updateTask(item.id, { priority: "normal", updatedAt: item.record?.updatedAt || "" }); }]] : []),
          ["Delete", async () => {
            if (!(await confirmAction(item.kind === "task" ? "Delete task" : "Delete reminder", `Delete ${item.title}?`, "Delete"))) return;
            if (item.kind === "task") await deleteTask(item.id, item.record); else await deleteReminder(item.id, item.record);
            toast("Deleted.");
          }, "danger"]
        ]);
      };
      const row = (item) => {
        const node = agendaRow(item, today, { onOpen: open, menu });
        if (item.goalId && goalName.get(item.goalId)) node.querySelector(".agenda-item__meta")?.append(h("span", { className: "chip", "data-space": "progress", textContent: `Goal: ${goalName.get(item.goalId)}` }));
        return node;
      };

      tabs.replaceChildren(...TABS.map(([id, label]) => h("button", {
        type: "button", className: "btn", "aria-pressed": String(id === tab),
        textContent: id === "done" ? label : `${label}${groups[id].length ? ` ${groups[id].length}` : ""}`,
        onclick: () => { tab = lastTab = id; refresh(); }
      })));

      let content;
      if (tab === "done") {
        content = done.length
          ? done.map((t) => h("div", { className: "agenda-item is-done" },
            h("button", { type: "button", className: "agenda-mark", "aria-pressed": "true", ariaLabel: `Reopen ${t.title}`, onclick: async () => { await completeTask(t.id, false); toast(`Reopened “${t.title}”.`); } }),
            h("div", { className: "agenda-item__body" },
              h("button", { type: "button", className: "agenda-item__title agenda-item__open", textContent: t.title, "data-search-edit": `task:${t.id}`, onclick: () => editTask(t) }),
              h("div", { className: "agenda-item__meta" }, h("span", { textContent: t.completedAt ? `Done ${formatDay(t.completedAt.slice(0, 10))}` : "Done" }), t.recurringFrom ? h("span", { className: "chip", textContent: "Repeat" }) : null)),
            h("span")))
          : [h("p", { className: "empty-state", textContent: "Completed tasks appear here." })];
      } else if (tab === "upcoming") {
        const byDate = new Map();
        for (const item of groups.upcoming) byDate.set(item.date, [...(byDate.get(item.date) || []), item]);
        content = byDate.size
          ? [...byDate.entries()].map(([date, rows]) => h("div", { className: "agenda-group" },
            h("p", { className: "section-heading", textContent: date === addDays(today, 1) ? `Tomorrow · ${formatDay(date)}` : formatDay(date) }), ...rows.map(row)))
          : [h("p", { className: "empty-state", textContent: "Nothing dated after today." })];
      } else if (tab === "anytime") {
        content = groups.anytime.length ? groups.anytime.map(row) : [h("p", { className: "empty-state", textContent: "Tasks without a date appear here." })];
      } else {
        const overdue = groups.today.filter((i) => i.state === "overdue");
        const now = groups.today.filter((i) => i.state !== "overdue");
        content = groups.today.length
          ? [
            overdue.length ? h("div", { className: "agenda-group" }, h("p", { className: "section-heading", textContent: "Overdue" }), ...overdue.map(row)) : null,
            now.length ? h("div", { className: "agenda-group" }, h("p", { className: "section-heading", textContent: `Today · ${formatDay(today)}` }), ...now.map(row)) : null
          ]
          : [emptyState({ title: "Nothing due today", description: "Add a task above, or pull something forward from Upcoming or Anytime.", actionLabel: "Add task", onAction: () => addTask() })];
      }
      list.replaceChildren(
        h("div", { className: "panel__head" },
          h("h2", { className: "panel__title", textContent: TABS.find(([id]) => id === tab)[1] }),
          h("button", { type: "button", className: "btn btn--small", textContent: "Add task with details", onclick: () => addTask(tab === "anytime" ? { dueDate: "" } : {}) })),
        h("div", { className: "agenda" }, ...content));

      const deadlines = goals.filter((g) => g.status !== "completed" && g.deadline && g.deadline <= addDays(today, 14)).sort((a, b) => a.deadline.localeCompare(b.deadline));
      side.replaceChildren(...[
        todayEvents.length ? h("section", { className: "panel", "aria-label": "Events today" },
          h("div", { className: "panel__head" }, h("h2", { className: "panel__title", textContent: "Events today" }), h("a", { className: "panel__link", href: "#/calendar", textContent: "Calendar" })),
          ...todayEvents.map((event) => h("p", { className: "kpi-sub", textContent: `${event.start || "Any time"} · ${event.title}` }))) : null,
        deadlines.length ? h("section", { className: "panel", "aria-label": "Goal deadlines", "data-space": "progress" },
          h("div", { className: "panel__head" }, h("h2", { className: "panel__title", textContent: "Goal deadlines" }), h("a", { className: "panel__link", href: "#/goals", textContent: "Goals" })),
          ...deadlines.map((g) => h("div", { className: "row" }, h("span", { textContent: g.name }), h("span", { className: `chip${g.deadline < today ? " chip--danger" : " chip--warn"}`, textContent: formatDay(g.deadline) })))) : null,
        h("section", { className: "panel", "aria-label": "Routines" },
          h("div", { className: "panel__head" },
            h("h2", { className: "panel__title", textContent: "Routines" }),
            h("button", { type: "button", className: "btn btn--small", textContent: "Add routine", onclick: () => formSheet("Add routine", [input("name", "Routine name"), h("textarea", { name: "items", className: "field", ariaLabel: "Checklist items, one per line", placeholder: "One item per line" })], saveRoutine, refresh) })),
          ...(routines.length ? routines.map((r) => h("details", { className: "card" },
            h("summary", { className: "row" }, h("strong", { textContent: r.name }), h("span", { className: "kpi-sub", textContent: `${(r.items || []).length} items` })),
            h("div", { className: "card-body stack-xs" },
              ...(r.items || []).map((item) => h("p", { className: "kpi-sub", textContent: `• ${item}` })),
              h("div", { className: "inline" },
                h("button", { type: "button", className: "btn btn--small", textContent: "Edit", "data-search-edit": `routine:${r.id}`, onclick: () => {
                  const fields = [input("name", "Routine name"), h("textarea", { name: "items", className: "field", ariaLabel: "Checklist items, one per line" })];
                  fields[0].value = r.name;
                  fields[1].value = (r.items || []).join("\n");
                  formSheet("Edit routine", fields, (_, d) => saveRoutine(r.id, { ...d, updatedAt: r.updatedAt || "" }), refresh);
                } }),
                h("button", { type: "button", className: "btn btn--small btn--danger", textContent: "Delete", onclick: async () => {
                  if (!(await confirmAction("Delete routine", `Delete ${r.name}?`, "Delete"))) return;
                  await deleteRoutine(r.id, r); toast("Routine deleted.");
                } })))))
            : [h("p", { className: "kpi-sub", textContent: "A routine is a reusable checklist you create yourself." })]))].filter(Boolean));

      if (!body.contains(list)) {
        body.replaceChildren(capture, tabs, h("div", { className: "today-grid" }, h("div", { className: "today-col" }, list), side));
      }
      const pending = takeSearchOpen(["task", "routine"]);
      if (pending) {
        if (pending.kind === "task") {
          const task = tasks.find((t) => t.id === pending.id);
          if (task) { if (task.completed && tab !== "done") { tab = "done"; } editTask(task); }
        } else body.querySelector(`[data-search-edit="${pending.kind}:${pending.id}"]`)?.click();
      }
    };
    refresh().catch((e) => body.replaceChildren(h("p", { className: "warning", textContent: e.message })));
    bindLive(body, refresh);
    bindSearchOpen(body, refresh);
    return view("Plan", body);
  }
};
