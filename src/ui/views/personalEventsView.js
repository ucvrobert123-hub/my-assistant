import { h } from "./shared.js";
import { input, select, formSheet } from "../components/forms.js";
import { confirmAction, toast } from "../components/overlay.js";
import { listEvents, saveEvent, cancelEvent, eventsOn, occurrences, EVENT_KINDS } from "../../calendar/events.js";
import { listTasks } from "../../tasks/tasks.js";
import { listPersonalGoals } from "../../goals/personal.js";
import { listReminders } from "../../reminders/reminders.js";
import { todayIso } from "../../core/locale.js";
import { addDays, formatDay, monthStart, monthEnd, weekStart } from "../../progress/dates.js";
import { bindLive } from "../../core/live.js";
import { bindSearchOpen, takeSearchOpen } from "../../search/pending.js";

const button = (text, onclick, cls = "btn") => h("button", { type: "button", className: cls, textContent: text, onclick });

export async function openEventForm(event, onSaved) {
  const [tasks, goals, reminders] = await Promise.all([listTasks(), listPersonalGoals(), listReminders()]);
  const fields = [
    input("title", "Title"),
    select("kind", "Kind", EVENT_KINDS),
    Object.assign(h("input", { type: "date", name: "date", className: "field", ariaLabel: "Date" }), { value: event?.date || todayIso() }),
    Object.assign(h("input", { type: "time", name: "start", className: "field", ariaLabel: "Start time" }), { value: event?.start || "" }),
    Object.assign(h("input", { type: "time", name: "end", className: "field", ariaLabel: "End time" }), { value: event?.end || "" }),
    select("repeat", "Repeats", [["none", "Does not repeat"], ["daily", "Every day"], ["weekly", "Every week"], ["monthly", "Every month"]]),
    input("notes", "Notes, optional"),
    select("taskId", "Linked task", [["", "No task"], ...tasks.filter((t) => !t.completed).map((t) => [t.id, t.title])]),
    select("goalId", "Linked goal", [["", "No goal"], ...goals.map((g) => [g.id, g.name])]),
    select("reminderId", "Linked reminder", [["", "No reminder"], ...reminders.filter((r) => !r.completed).map((r) => [r.id, r.title])])
  ];
  if (event) {
    fields[0].value = event.title;
    fields[1].value = event.kind;
    fields[5].value = event.repeat;
    fields[6].value = event.notes || "";
    fields[7].value = event.taskId || "";
    fields[8].value = event.goalId || "";
    fields[9].value = event.reminderId || "";
  }
  formSheet(event ? "Edit event" : "Add event", fields, async (_, values) => saveEvent(event?.id || "", { ...values, createdAt: event?.createdAt, updatedAt: event?.updatedAt || "" }, event), onSaved);
}

export function personalEventsPanel() {
  const host = h("div", { className: "stack", "data-personal-events": "1" });
  let mode = "week";
  let anchor = todayIso();

  const draw = async () => {
    const events = await listEvents();
    const pending = takeSearchOpen(["event"]);
    if (pending) {
      const found = events.find((event) => event.id === pending.id);
      if (found) {
        anchor = found.date;
        mode = "week";
      }
    }
    const today = todayIso();
    const from = mode === "day" ? anchor : mode === "week" ? weekStart(anchor) : monthStart(anchor);
    const to = mode === "day" ? anchor : mode === "week" ? addDays(from, 6) : monthEnd(anchor);
    const days = [];
    for (let day = from; day <= to; day = addDays(day, 1)) days.push(day);
    host.replaceChildren(
      h("p", { className: "kpi-sub", textContent: "Appointments live here once. Today and Plan show the same events. The activity history below is separate and stays read-only." }),
      h("div", { className: "inline" },
        button("Day view", () => { mode = "day"; draw(); }),
        button("Week view", () => { mode = "week"; draw(); }),
        button("Month view", () => { mode = "month"; draw(); }),
        button("Previous", () => { anchor = addDays(from, -1); if (mode === "month") anchor = addDays(monthStart(anchor), -1); draw(); }),
        button("Next", () => { anchor = addDays(to, 1); draw(); }),
        button("Add event", () => openEventForm(null, draw), "btn btn--primary")
      ),
      h("p", { className: "kpi-sub", textContent: `${formatDay(from)} – ${formatDay(to)}` }),
      ...days.flatMap((day) => {
        const list = eventsOn(events, day);
        if (!list.length && mode === "month") return [];
        return [
          h("h3", { className: "section-heading", textContent: day === today ? `Today, ${formatDay(day)}` : formatDay(day) }),
          ...(list.length ? list.map((event) => h("div", { className: `row${pending?.id === event.id ? " is-search-hit" : ""}`, "data-search-record": `event:${event.id}` },
            h("span", { textContent: `${event.start || "Any time"} ${event.title}${event.kind !== "personal" ? ` · ${event.kind}` : ""}` }),
            button("Edit", () => openEventForm(event, draw)),
            button("Cancel", async () => {
              if (!(await confirmAction("Cancel event", "The event stays in history as cancelled and leaves the calendar.", "Cancel event"))) return;
              await cancelEvent(event.id, event);
              toast("Event cancelled.");
              await draw();
            })
          )) : [h("p", { className: "kpi-sub", textContent: "No events." })])
        ];
      })
    );
  };
  const reload = () => draw().catch((e) => host.replaceChildren(h("p", { className: "warning", textContent: e.message })));
  reload();
  bindLive(host, reload);
  bindSearchOpen(host, reload);
  return host;
}

export function upcomingEvents(events, today, days = 7) {
  const to = addDays(today, days - 1);
  return events.flatMap((event) => occurrences(event, today, to).map((date) => ({ ...event, occursOn: date })))
    .sort((a, b) => a.occursOn.localeCompare(b.occursOn) || (a.start || "").localeCompare(b.start || ""));
}
