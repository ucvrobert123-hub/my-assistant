import { all, save, remove } from "../health/records.js";
import { emit } from "../core/events.js";

const now = () => new Date().toISOString();
const PRIORITY = new Set(["low", "normal", "high"]);

export const listTasks = () => all("tasks");

export async function createTask(id, input) {
  const title = String(input.title || "").trim();
  if (!title) throw new Error("Enter a task title.");
  const dueDate = String(input.dueDate || "").trim();
  if (dueDate && !/^\d{4}-\d{2}-\d{2}$/.test(dueDate)) throw new Error("Choose a valid due date.");
  const record = {
    id, title, notes: String(input.notes || "").trim(),
    priority: PRIORITY.has(input.priority) ? input.priority : "normal",
    dueDate, goalId: String(input.goalId || "").trim(), reminderId: String(input.reminderId || "").trim(),
    completed: false, createdAt: now(), updatedAt: now()
  };
  await save("tasks", record);
  emit("task.created", { id, title });
  return record;
}

export async function updateTask(id, input) {
  const current = (await listTasks()).find((t) => t.id === id);
  if (!current) throw new Error("Task not found.");
  const next = { ...current, ...input, id, title: String(input.title ?? current.title).trim(), updatedAt: now() };
  if (!next.title) throw new Error("Enter a task title.");
  await save("tasks", next);
  emit("task.updated", { id });
  return next;
}

export async function completeTask(id, completed = true) {
  const current = (await listTasks()).find((t) => t.id === id);
  if (!current) throw new Error("Task not found.");
  const next = { ...current, completed, completedAt: completed ? now() : "", updatedAt: now() };
  await save("tasks", next);
  emit(completed ? "task.completed" : "task.updated", { id });
  return next;
}

export async function deleteTask(id) {
  await remove("tasks", id);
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
