import { all, save, remove } from "../health/records.js";
import { emit } from "../core/events.js";
import { todayIso } from "../core/locale.js";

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

function nextDate(date, recurrence) {
  const d = new Date(`${date}T12:00:00`);
  if (recurrence === "daily") d.setDate(d.getDate() + 1);
  else if (recurrence === "weekly") d.setDate(d.getDate() + 7);
  else if (recurrence === "monthly") d.setMonth(d.getMonth() + 1);
  return d.toLocaleDateString("en-CA");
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
  await save("reminders", record);
  emit("reminder.created", { id, title });
  return record;
}

export async function updateReminder(id, input) {
  const current = (await listReminders()).find((r) => r.id === id);
  if (!current) throw new Error("Reminder not found.");
  const title = String(input.title ?? current.title).trim();
  if (!title) throw new Error("Enter a reminder title.");
  const date = input.date ?? current.date;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date || "")) throw new Error("Choose a valid date.");
  const time = String(input.time ?? current.time ?? "").trim();
  if (time && !/^\d{2}:\d{2}$/.test(time)) throw new Error("Use a time such as 09:30.");
  const recurrence = RECURRENCE.has(input.recurrence) ? input.recurrence : current.recurrence;
  const priority = PRIORITY.has(input.priority) ? input.priority : current.priority;
  const next = {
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
  await save("reminders", next);
  emit("reminder.updated", { id });
  return next;
}

export async function completeReminder(id) {
  const current = (await listReminders()).find((r) => r.id === id);
  if (!current) throw new Error("Reminder not found.");
  if (current.recurrence && current.recurrence !== "none") {
    const advanced = { ...current, date: nextDate(current.date, current.recurrence), completed: false, updatedAt: now() };
    await save("reminders", advanced);
    emit("reminder.completed", { id, recurring: true });
    return advanced;
  }
  const done = { ...current, completed: true, completedAt: now(), updatedAt: now() };
  await save("reminders", done);
  emit("reminder.completed", { id, recurring: false });
  return done;
}

export async function deleteReminder(id) {
  await remove("reminders", id);
  emit("reminder.deleted", { id });
}

export async function rescheduleReminder(id, date, time) {
  const current = (await listReminders()).find((r) => r.id === id);
  if (!current) throw new Error("Reminder not found.");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date || "")) throw new Error("Choose a valid date.");
  const next = { ...current, date, time: time || current.time, completed: false, updatedAt: now() };
  await save("reminders", next);
  emit("reminder.updated", { id });
  return next;
}
