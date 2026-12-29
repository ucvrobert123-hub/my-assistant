import { all } from "../health/records.js";
import { run } from "../core/db/client.js";
import { emit } from "../core/events.js";
import { todayIso } from "../core/locale.js";
import { addDays, addMonths } from "../progress/dates.js";

const now = () => new Date().toISOString();
const RECURRENCE = new Set(["none", "daily", "weekly", "monthly"]);
const PRIORITY = new Set(["low", "normal", "high"]);

export const listReminders = () => all("reminders");

export function dueState(reminder, today = todayIso(), time = new Date().toTimeString().slice(0, 5)) {
  if (reminder.completed) return "completed";
  if (reminder.date < today) return "overdue";
  if (reminder.date === today && reminder.time && reminder.time <= time) return "due";
  if (reminder.date === today) return "today";
  return "upcoming";
}

/** Next date of a repeating reminder. Monthly repeats clamp to the month's last day, same as tasks and events. */
export function nextReminderDate(date, recurrence) {
  if (recurrence === "daily") return addDays(date, 1);
  if (recurrence === "weekly") return addDays(date, 7);
  if (recurrence === "monthly") return addMonths(date, 1);
  return "";
}

export async function createReminder(id, input) {
  const title = String(input.title || "").trim();
  if (!title) throw new Error("Enter a reminder title.");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.date || "")) throw new Error("Choose a valid date.");
  const time = String(input.time || "").trim();
  if (time && !/^\d{2}:\d{2}$/.test(time)) throw new Error("Use a time such as 09:30.");
  const recurrence = RECURRENCE.has(input.recurrence) ? input.recurrence : "none";
  const priority = PRIORITY.has(input.priority) ? input.priority : "normal";
  const record = {
    id, title, description: String(input.description || "").trim(), date: input.date, time,
    priority, category: String(input.category || "General").trim() || "General",
    recurrence, completed: false, createdAt: now(), updatedAt: now()
  };
  await run(["reminders"], "readwrite", (tx) => { tx.objectStore("reminders").add(record); });
  emit("reminder.created", { id, title });
  return record;
}

export async function updateReminder(id, input) {
  let next;
  await run(["reminders"], "readwrite", (tx, done, fail) => {
    tx.objectStore("reminders").get(id).onsuccess = (e) => {
      const current = e.target.result;
      if (!current) return fail(new Error("Reminder not found."));
      if (input.updatedAt && current.updatedAt && input.updatedAt !== current.updatedAt) {
        return fail(new Error("This reminder was changed in another tab. Reload it and save again."));
      }
      const title = String(input.title ?? current.title).trim();
      if (!title) return fail(new Error("Enter a reminder title."));
      const date = input.date ?? current.date;
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date || "")) return fail(new Error("Choose a valid date."));
      const time = String(input.time ?? current.time ?? "").trim();
      if (time && !/^\d{2}:\d{2}$/.test(time)) return fail(new Error("Use a time such as 09:30."));
      const recurrence = RECURRENCE.has(input.recurrence) ? input.recurrence : current.recurrence;
      const priority = PRIORITY.has(input.priority) ? input.priority : current.priority;
      next = {
        ...current,
        title,
        description: String(input.description ?? current.description ?? "").trim(),
        date,
        time,
        priority,
        category: String(input.category ?? current.category ?? "General").trim() || "General",
        recurrence,
        updatedAt: now()
      };
      tx.objectStore("reminders").put(next);
    };
  });
  emit("reminder.updated", { id });
  return next;
}

/**
 * Completes a reminder. A repeating reminder keeps a completed copy in the same store
 * for Timeline and Calendar, then moves the open reminder forward, both in one transaction.
 * A second tab that still shows the old date cannot advance it again.
 */
export async function completeReminder(id, expectedDate) {
  let result;
  await run(["reminders"], "readwrite", (tx, done, fail) => {
    const store = tx.objectStore("reminders");
    store.get(id).onsuccess = (e) => {
      const current = e.target.result;
      if (!current) return fail(new Error("Reminder not found."));
      if (current.completed) return fail(new Error("This reminder is already completed."));
      if (expectedDate && current.date !== expectedDate) {
        return fail(new Error("This reminder was already completed in another tab."));
      }
      const stamp = now();
      if (current.recurrence && current.recurrence !== "none") {
        const copyId = `${id}@${current.date}`;
        store.get(copyId).onsuccess = (copyReq) => {
          if (copyReq.target.result) return fail(new Error("This reminder was already completed in another tab."));
          const copy = { ...current, id: copyId, recurringFrom: id, completed: true, completedAt: stamp, updatedAt: stamp };
          delete copy.recurrence;
          const advanced = { ...current, date: nextReminderDate(current.date, current.recurrence), completed: false, updatedAt: stamp };
          store.put(copy);
          store.put(advanced);
          result = advanced;
        };
        return;
      }
      result = { ...current, completed: true, completedAt: stamp, updatedAt: stamp };
      store.put(result);
    };
  });
  emit("reminder.completed", { id, recurring: Boolean(result && !result.completed) });
  return result;
}

export async function deleteReminder(id) {
  await run(["reminders", "tasks", "meta"], "readwrite", (tx) => {
    tx.objectStore("reminders").delete(id);
    tx.objectStore("tasks").getAll().onsuccess = (e) => {
      for (const task of e.target.result || []) {
        if (task.reminderId === id) tx.objectStore("tasks").put({ ...task, reminderId: "" });
      }
    };
    tx.objectStore("meta").getAll().onsuccess = (e) => {
      for (const row of e.target.result || []) {
        if (typeof row.id === "string" && row.id.startsWith("event:") && row.reminderId === id) {
          tx.objectStore("meta").put({ ...row, reminderId: "" });
        }
      }
    };
  });
  emit("reminder.deleted", { id });
}

export async function rescheduleReminder(id, date, time) {
  let next;
  await run(["reminders"], "readwrite", (tx, done, fail) => {
    tx.objectStore("reminders").get(id).onsuccess = (e) => {
      const current = e.target.result;
      if (!current) return fail(new Error("Reminder not found."));
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date || "")) return fail(new Error("Choose a valid date."));
      next = { ...current, date, time: time || current.time, completed: false, updatedAt: now() };
      tx.objectStore("reminders").put(next);
    };
  });
  emit("reminder.updated", { id });
  return next;
}
