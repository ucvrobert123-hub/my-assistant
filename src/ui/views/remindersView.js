import { h, view } from "./shared.js";
import { input, select, formSheet } from "../components/forms.js";
import { confirmAction, toast, openMenu } from "../components/overlay.js";
import { emptyState } from "../components/kit_signature.js";
import { listReminders, createReminder, updateReminder, completeReminder, deleteReminder, rescheduleReminder, dueState } from "../../reminders/reminders.js";
import { todayIso } from "../../core/locale.js";
import { bindLive } from "../../core/live.js";
import { bindSearchOpen, takeSearchOpen } from "../../search/pending.js";

const fields = (reminder = {}) => {
  const title = input("title", "Title");
  const description = input("description", "Description, optional");
  const date = h("input", { type: "date", name: "date", className: "field", ariaLabel: "Date", value: reminder.date || todayIso() });
  const time = h("input", { type: "time", name: "time", className: "field", ariaLabel: "Time", value: reminder.time || "" });
  const priority = select("priority", "Priority", [["normal", "Normal"], ["high", "High"], ["low", "Low"]]);
  const category = input("category", "Category");
  const recurrence = select("recurrence", "Recurrence", [["none", "One-time"], ["daily", "Daily"], ["weekly", "Weekly"], ["monthly", "Monthly"]]);
  if (reminder.title) title.value = reminder.title;
  if (reminder.description) description.value = reminder.description;
  if (reminder.priority) priority.value = reminder.priority;
  if (reminder.category) category.value = reminder.category;
  if (reminder.recurrence) recurrence.value = reminder.recurrence;
  return [title, description, date, time, priority, category, recurrence];
};

export const remindersView = {
  id: "reminders", label: "Reminders", title: "Reminders — My Assistant",
  render() {
    const body = h("div", { className: "stack" }, h("p", { className: "kpi-sub", textContent: "Loading reminders…" }));
    const refresh = async () => {
      const reminders = (await listReminders()).sort((a, b) => `${a.date}${a.time}`.localeCompare(`${b.date}${b.time}`));
      const open = reminders.filter((r) => !r.completed);
      const done = reminders.filter((r) => r.completed);
      const add = () => formSheet("Add reminder", fields(), createReminder, refresh);
      const rows = (list) => list.map((r) => {
        const state = dueState(r);
        return h("div", { className: "panel" },
          h("div", { className: "row" }, h("strong", { textContent: r.title }), h("span", { className: `status-pill${state === "overdue" ? " status-pill--warn" : ""}`, textContent: state })),
          h("p", { className: "kpi-sub", textContent: [r.date, r.time, r.priority, r.category, r.recurrence !== "none" ? r.recurrence : "one-time"].filter(Boolean).join(" · ") }),
          r.description ? h("p", { textContent: r.description }) : null,
          h("div", { className: "row" },
            h("button", { type: "button", className: "btn btn--primary", textContent: r.completed ? "Completed" : "Complete", disabled: r.completed, onclick: async () => { try { await completeReminder(r.id); toast("Reminder updated."); await refresh(); } catch (e) { toast(e.message, "error"); } } }),
            h("button", { type: "button", className: "btn", textContent: "Actions", onclick: () => openMenu(r.title, [
              ["Edit", () => formSheet("Edit reminder", fields(r), (id, d) => updateReminder(r.id, d), refresh)],
              ["Reschedule to tomorrow", async () => {
                const d = new Date(); d.setDate(d.getDate() + 1);
                await rescheduleReminder(r.id, d.toLocaleDateString("en-CA"), r.time);
                toast("Reminder rescheduled.");
                await refresh();
              }],
              ["Delete", async () => { if (await confirmAction("Delete reminder", `Delete ${r.title}?`, "Delete")) { await deleteReminder(r.id); toast("Reminder deleted."); await refresh(); } }, "danger"]
            ]) })
          )
        );
      });
      body.replaceChildren(
        ...[
          h("div", { className: "row" }, h("button", { type: "button", className: "btn btn--primary", textContent: "Add reminder", onclick: add })),
          open.length ? h("div", { className: "stack" }, ...rows(open)) : emptyState({ title: "No open reminders", description: "Add a bill, grocery, weight, or planning reminder.", actionLabel: "Add reminder", onAction: add }),
          done.length ? h("section", { className: "stack" }, h("h2", { className: "section-heading", textContent: "Completed" }), ...rows(done)) : null
        ].filter(Boolean)
      );
      const pending = takeSearchOpen(["reminder"]);
      const reminder = pending && reminders.find((r) => r.id === pending.id);
      if (reminder) formSheet("Edit reminder", fields(reminder), (id, d) => updateReminder(reminder.id, d), refresh);
    };
    refresh().catch((e) => body.replaceChildren(h("p", { className: "warning", textContent: e.message })));
    bindLive(body, refresh);
    bindSearchOpen(body, refresh);
    return view("Reminders", body);
  }
};
