import { h, view } from "./shared.js";
import { input, select, formSheet } from "../components/forms.js";
import { confirmAction, toast, openMenu } from "../components/overlay.js";
import { emptyState, loadingState } from "../components/kit_signature.js";
import { listReminders, createReminder, updateReminder, deleteReminder, rescheduleReminder } from "../../reminders/reminders.js";
import { reminderItem } from "../../today/agenda.js";
import { agendaRow } from "../components/agendaRow.js";
import { addDays } from "../../progress/dates.js";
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
    const body = h("div", { className: "stack" }, loadingState("Loading reminders…"));
    const refresh = async () => {
      const today = todayIso();
      const time = new Date().toTimeString().slice(0, 5);
      const reminders = (await listReminders()).sort((a, b) => `${a.date}${a.time}`.localeCompare(`${b.date}${b.time}`));
      const open = reminders.filter((r) => !r.completed).map((r) => reminderItem(r, today, time));
      const done = reminders.filter((r) => r.completed).reverse();
      const add = () => formSheet("Add reminder", fields(), createReminder, refresh);
      const edit = (item) => formSheet("Edit reminder", fields(item.record), (id, d) => updateReminder(item.id, { ...d, updatedAt: item.record.updatedAt || "" }), refresh);
      const menu = (item) => openMenu(item.title, [
        ["Edit", () => edit(item)],
        ["Reschedule to tomorrow", async () => {
          await rescheduleReminder(item.id, addDays(today, 1), item.time, item.record);
          toast("Reminder rescheduled.");
        }],
        ["Delete", async () => { if (await confirmAction("Delete reminder", `Delete ${item.title}?`, "Delete")) { await deleteReminder(item.id, item.record); toast("Reminder deleted."); } }, "danger"]
      ]);
      const row = (item) => {
        const node = agendaRow(item, today, { onOpen: edit, menu });
        const r = item.record;
        const extra = [r.category && r.category !== "General" ? r.category : "", r.description].filter(Boolean).join(" · ");
        if (extra) node.querySelector(".agenda-item__meta")?.append(h("span", { textContent: extra }));
        return node;
      };
      const group = (title, items) => items.length ? h("div", { className: "agenda-group" }, h("p", { className: "section-heading", textContent: title }), ...items.map(row)) : null;
      body.replaceChildren(
        ...[
          h("div", { className: "inline" }, h("button", { type: "button", className: "btn btn--primary", textContent: "Add reminder", onclick: add })),
          open.length
            ? h("section", { className: "panel", "aria-label": "Open reminders" },
              h("div", { className: "agenda" },
                group("Overdue", open.filter((i) => i.state === "overdue")),
                group("Today", open.filter((i) => i.state === "today" || i.state === "due")),
                group("Upcoming", open.filter((i) => i.state === "upcoming"))))
            : emptyState({ title: "No open reminders", description: "Add a bill, grocery, weight, or planning reminder.", actionLabel: "Add reminder", onAction: add }),
          done.length ? h("section", { className: "panel", "aria-label": "Completed reminders" },
            h("h2", { className: "panel__title", textContent: "Completed" }),
            ...done.slice(0, 40).map((r) => h("div", { className: "row" },
              h("span", { textContent: r.title }),
              h("span", { className: "kpi-sub", textContent: [r.date, r.time].filter(Boolean).join(" · ") }),
              h("button", { type: "button", className: "btn btn--small btn--danger", textContent: "Delete", ariaLabel: `Delete ${r.title}`, onclick: async () => { if (await confirmAction("Delete reminder", `Delete ${r.title}?`, "Delete")) { await deleteReminder(r.id, r); toast("Reminder deleted."); } } })))) : null
        ].filter(Boolean)
      );
      const pending = takeSearchOpen(["reminder"]);
      const reminder = pending && reminders.find((r) => r.id === pending.id);
      if (reminder) formSheet("Edit reminder", fields(reminder), (id, d) => updateReminder(reminder.id, { ...d, updatedAt: reminder.updatedAt || "" }), refresh);
    };
    refresh().catch((e) => body.replaceChildren(h("p", { className: "warning", textContent: e.message })));
    bindLive(body, refresh);
    bindSearchOpen(body, refresh);
    return view("Reminders", body);
  }
};
