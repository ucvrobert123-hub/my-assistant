import { h } from "../views/shared.js";
import { toast } from "./overlay.js";
import { svgIcon } from "./kit_signature.js";
import { completeTask, moveTask, recurrenceLabel } from "../../tasks/tasks.js";
import { completeReminder, rescheduleReminder } from "../../reminders/reminders.js";
import { undoCompletion } from "../../progress/habits.js";
import { getRecord } from "../../progress/store.js";
import { quickComplete } from "../views/habitsView.js";
import { addDays, daysBetween, formatDay } from "../../progress/dates.js";

function whenLabel(item, today) {
  if (!item.date) return "Anytime";
  if (item.date < today) {
    const days = daysBetween(item.date, today);
    return `Overdue · ${days === 1 ? "yesterday" : `${days} days`}`;
  }
  if (item.date === today) return item.time ? item.time : "Today";
  if (item.date === addDays(today, 1)) return `Tomorrow${item.time ? ` ${item.time}` : ""}`;
  return `${formatDay(item.date)}${item.time ? ` ${item.time}` : ""}`;
}

async function toggle(item, today) {
  if (item.kind === "task") {
    const next = await completeTask(item.id, !item.done);
    if (item.done) return toast(`Reopened “${item.title}”.`);
    if (item.recurrence && item.recurrence !== "none") return toast(`Done. Next: ${formatDay(next.dueDate)}.`);
    return toast(`Done: ${item.title}.`, "ok", { run: () => completeTask(item.id, false) });
  }
  if (item.kind === "reminder") {
    const next = await completeReminder(item.id, item.date);
    return toast(next.completed ? `Done: ${item.title}.` : `Done. Next: ${formatDay(next.date)}.`);
  }
  if (item.kind === "habit") {
    if (!item.done) return quickComplete(item.habit);
    if (item.habit.allowMultiple) { location.hash = "#/habits"; return; }
    const record = await getRecord("habit_completions", `hc:${item.id}:${today}`);
    if (record) { await undoCompletion(record); toast(`${item.title}: today's mark removed.`); }
  }
}

async function postpone(item, today) {
  const tomorrow = addDays(today, 1);
  if (item.kind === "task") await moveTask(item.id, tomorrow, item.record);
  else await rescheduleReminder(item.id, tomorrow, item.time, item.record);
  toast(`Moved “${item.title}” to tomorrow.`);
}

/** One actionable line: a round mark to complete, the title, its timing, and "tomorrow". */
export function agendaRow(item, today, { showMove = true, onOpen = null, menu = null } = {}) {
  const overdue = item.state === "overdue";
  const mark = h("button", {
    type: "button", className: `agenda-mark${item.kind === "habit" ? " agenda-mark--square" : ""}`,
    "aria-pressed": String(Boolean(item.done)),
    ariaLabel: item.kind === "habit"
      ? (item.done ? `Undo ${item.title} for today` : `Mark ${item.title} done for today`)
      : (item.done ? `Reopen ${item.title}` : `Complete ${item.title}`)
  });
  mark.onclick = async () => {
    mark.disabled = true;
    mark.setAttribute("aria-pressed", String(!item.done));
    try { await toggle(item, today); } catch (e) { mark.setAttribute("aria-pressed", String(Boolean(item.done))); toast(e.message, "error"); } finally { mark.disabled = false; }
  };
  const meta = [];
  if (item.kind === "habit") meta.push(h("span", { textContent: item.partial ? "Partly done" : item.detail }));
  else {
    meta.push(h("span", { textContent: whenLabel(item, today) }));
    meta.push(h("span", { className: "chip", textContent: item.kind === "task" ? "Task" : "Reminder" }));
    if (item.priority === "high") meta.push(h("span", { className: "chip chip--warn", textContent: "High" }));
    if (item.recurrence && item.recurrence !== "none") meta.push(h("span", { className: "chip", textContent: recurrenceLabel(item.recurrence) || `Repeats ${item.recurrence}` }));
  }
  const canMove = showMove && !item.done && (item.kind === "task" || item.kind === "reminder") && item.date && item.date <= today;
  return h("div", { className: `agenda-item${overdue ? " agenda-item--overdue" : ""}${item.done ? " is-done" : ""}`, "data-agenda-key": item.key },
    mark,
    h("div", { className: "agenda-item__body" },
      onOpen
        ? h("button", { type: "button", className: "agenda-item__title agenda-item__open", textContent: item.title, "data-search-edit": `${item.kind}:${item.id}`, onclick: () => onOpen(item) })
        : h("a", { className: "agenda-item__title", href: item.kind === "habit" ? "#/habits" : item.href, textContent: item.title }),
      h("div", { className: "agenda-item__meta" }, ...meta)),
    h("div", { className: "agenda-item__actions" },
      canMove ? h("button", {
        type: "button", className: "btn btn--quiet btn--small", ariaLabel: `Move ${item.title} to tomorrow`, title: "Move to tomorrow",
        onclick: () => postpone(item, today).catch((e) => toast(e.message, "error"))
      }, svgIcon("later"), h("span", { className: "agenda-move__label", textContent: "Tomorrow" })) : null,
      menu ? h("button", { type: "button", className: "btn btn--quiet btn--small", ariaLabel: `More actions for ${item.title}`, textContent: "•••", onclick: () => menu(item) }) : null));
}

export function signalRow(signal) {
  return h("div", { className: "agenda-item", "data-agenda-key": signal.key },
    h("span", { className: "agenda-glyph", ariaHidden: "true" }, svgIcon(signal.kind === "goal" ? "goals" : signal.kind === "budget" ? "money" : "settings")),
    h("div", { className: "agenda-item__body" },
      h("a", { className: "agenda-item__title", href: signal.href, textContent: signal.title }),
      h("div", { className: "agenda-item__meta" }, h("span", { className: `chip chip--${signal.tone === "danger" ? "danger" : "warn"}`, textContent: signal.detail }))),
    h("span"));
}
