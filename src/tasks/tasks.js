import { all, save, remove } from "../health/records.js";
import { run } from "../core/db/client.js";
import { emit } from "../core/events.js";
import { addDays, addMonths, weekday, isValidIso } from "../progress/dates.js";
import { todayIso } from "../core/locale.js";

const now = () => new Date().toISOString();
const PRIORITY = new Set(["low", "normal", "high"]);
export const TASK_RECURRENCE = [["none", "Does not repeat"], ["daily", "Every day"], ["weekdays", "Every weekday"], ["weekly", "Every week"], ["monthly", "Every month"]];
const RECURRENCE = new Set(TASK_RECURRENCE.map(([id]) => id));

export const listTasks = () => all("tasks");

export const recurrenceLabel = (id) => TASK_RECURRENCE.find(([v]) => v === id)?.[1] || "";

/** The next due date of a repeating task, after `date`. Monthly repeats clamp to the month's last day. */
export function nextTaskDate(date, recurrence) {
  if (recurrence === "daily") return addDays(date, 1);
  if (recurrence === "weekly") return addDays(date, 7);
  if (recurrence === "monthly") return addMonths(date, 1);
  if (recurrence === "weekdays") {
    let next = addDays(date, 1);
    while (weekday(next) > 4) next = addDays(next, 1);
    return next;
  }
  return "";
}

function cleanRecurrence(value, fallback = "none") {
  return RECURRENCE.has(value) ? value : fallback;
}

export async function createTask(id, input) {
  const title = String(input.title || "").trim();
  if (!title) throw new Error("Enter a task title.");
  const dueDate = String(input.dueDate || "").trim();
  if (dueDate && !isValidIso(dueDate)) throw new Error("Choose a valid due date.");
  const recurrence = cleanRecurrence(input.recurrence);
  const record = {
    id, title, notes: String(input.notes || "").trim(),
    priority: PRIORITY.has(input.priority) ? input.priority : "normal",
    dueDate: dueDate || (recurrence !== "none" ? todayIso() : ""),
    goalId: String(input.goalId || "").trim(), reminderId: String(input.reminderId || "").trim(),
    ...(recurrence !== "none" && { recurrence }),
    completed: false, createdAt: now(), updatedAt: now()
  };
  await save("tasks", record);
  emit("task.created", { id, title });
  return record;
}

export async function updateTask(id, input) {
  let next;
  await run(["tasks"], "readwrite", (tx, done, fail) => {
    tx.objectStore("tasks").get(id).onsuccess = (e) => {
      const current = e.target.result;
      if (!current) return fail(new Error("Task not found."));
      if (input.updatedAt && current.updatedAt && input.updatedAt !== current.updatedAt) {
        return fail(new Error("This task was changed in another tab. Reload it and save again."));
      }
      const { updatedAt: _stamp, ...fields } = input;
      next = { ...current, ...fields, id, title: String(input.title ?? current.title).trim(), updatedAt: now() };
      if (!next.title) return fail(new Error("Enter a task title."));
      if (next.dueDate && !isValidIso(next.dueDate)) return fail(new Error("Choose a valid due date."));
      if ("recurrence" in input) {
        const recurrence = cleanRecurrence(input.recurrence, current.recurrence || "none");
        if (recurrence === "none") delete next.recurrence;
        else { next.recurrence = recurrence; if (!next.dueDate) next.dueDate = todayIso(); }
      }
      if ("priority" in input && !PRIORITY.has(next.priority)) next.priority = current.priority || "normal";
      tx.objectStore("tasks").put(next);
    };
  });
  emit("task.updated", { id });
  return next;
}

/**
 * Completes or reopens a task. A repeating task keeps its place: a completed copy is stored
 * for the record and the task itself moves to its next date after today, both in one transaction.
 */
export async function completeTask(id, completed = true) {
  let result;
  let recurring = false;
  await run(["tasks"], "readwrite", (tx, done, fail) => {
    const store = tx.objectStore("tasks");
    store.get(id).onsuccess = (e) => {
      const current = e.target.result;
      if (!current) return fail(new Error("Task not found."));
      const stamp = now();
      if (completed && current.recurrence && current.recurrence !== "none" && !current.completed) {
        const base = current.dueDate || todayIso();
        const copyId = `${id}@${base}`;
        store.get(copyId).onsuccess = (copyReq) => {
          if (copyReq.target.result) return fail(new Error("This task was already completed in another tab."));
          const copy = { ...current, id: copyId, recurringFrom: id, completed: true, completedAt: stamp, updatedAt: stamp };
          delete copy.recurrence;
          const today = todayIso();
          let due = nextTaskDate(base, current.recurrence);
          while (due && due <= today) due = nextTaskDate(due, current.recurrence);
          const advanced = { ...current, dueDate: due, updatedAt: stamp };
          store.put(copy);
          store.put(advanced);
          result = advanced;
          recurring = true;
        };
        return;
      }
      result = { ...current, completed, completedAt: completed ? stamp : "", updatedAt: stamp };
      store.put(result);
    };
  });
  emit(completed ? "task.completed" : "task.updated", recurring ? { id, recurring: true } : { id });
  return result;
}

/** Moves a task to another day without changing anything else. */
export async function moveTask(id, dueDate) {
  if (dueDate && !isValidIso(dueDate)) throw new Error("Choose a valid due date.");
  return updateTask(id, { dueDate });
}

export async function deleteTask(id) {
  await run(["tasks", "meta"], "readwrite", (tx) => {
    tx.objectStore("tasks").delete(id);
    tx.objectStore("meta").getAll().onsuccess = (e) => {
      for (const row of e.target.result || []) {
        if (typeof row.id === "string" && row.id.startsWith("event:") && row.taskId === id) {
          tx.objectStore("meta").put({ ...row, taskId: "" });
        }
      }
    };
  });
  emit("task.deleted", { id });
}

export const listRoutines = async () => (await all("meta")).filter((m) => m.id.startsWith("routine:"));

export async function saveRoutine(id, input) {
  const name = String(input.name || "").trim();
  if (!name) throw new Error("Enter a routine name.");
  const items = String(input.items || "").split("\n").map((x) => x.trim()).filter(Boolean);
  const recordId = String(id).startsWith("routine:") ? id : `routine:${id}`;
  const current = (await listRoutines()).find((r) => r.id === recordId);
  const record = { id: recordId, name, items, createdAt: current?.createdAt || now(), updatedAt: now() };
  await save("meta", record);
  emit("routine.saved", { id: record.id });
  return record;
}

export async function deleteRoutine(id) {
  await remove("meta", id);
  emit("routine.deleted", { id });
}
