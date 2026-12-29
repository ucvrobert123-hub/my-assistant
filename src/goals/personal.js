import { all } from "../health/records.js";
import { run } from "../core/db/client.js";
import { assertCurrent, stamp } from "../core/db/revision.js";
import { emit } from "../core/events.js";

const now = () => new Date().toISOString();
const CATEGORIES = new Set(["financial", "health", "weight", "nutrition", "fitness", "productivity", "learning", "personal", "custom"]);

function validDate(value) {
  if (!value) return "";
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) throw new Error("Choose a valid deadline.");
  const date = new Date(`${value}T12:00:00`);
  if (Number.isNaN(date.getTime()) || date.toLocaleDateString("en-CA") !== value) throw new Error("Choose a valid deadline.");
  return value;
}

export const listPersonalGoals = async () => (await all("meta")).filter((m) => m.id.startsWith("goal:"));

export async function savePersonalGoal(id, input, existing = null) {
  const name = String(input.name || "").trim();
  if (!name) throw new Error("Enter a goal title.");
  const deadline = validDate(String(input.deadline || "").trim());
  const category = CATEGORIES.has(input.category) ? input.category : "personal";
  const recordId = existing?.id || (String(id).startsWith("goal:") ? id : `goal:${id}`);
  let record;
  await run(["meta"], "readwrite", (tx, done, fail) => {
    tx.objectStore("meta").get(recordId).onsuccess = (e) => {
      try {
        const current = e.target.result;
        if (existing) assertCurrent(current, existing, "goal");
        else if (current) return fail(new Error("This goal already exists."));
        record = stamp({
          ...(current || existing || {}),
          id: recordId,
          name,
          description: String(input.description || "").trim(),
          category,
          target: String(input.target || "").trim(),
          unit: String(input.unit || "").trim(),
          deadline,
          status: current?.status || existing?.status || "active",
          createdAt: current?.createdAt || existing?.createdAt || now()
        });
        tx.objectStore("meta").put(record);
      } catch (error) {
        fail(error);
      }
    };
  });
  emit("goal.updated", { id: record.id });
  return record;
}

export async function setPersonalGoalStatus(id, status, loaded) {
  let next;
  await run(["meta"], "readwrite", (tx, done, fail) => {
    tx.objectStore("meta").get(id).onsuccess = (e) => {
      try {
        const current = e.target.result;
        assertCurrent(current, loaded, "goal");
        next = stamp({ ...current, status: status === "completed" ? "completed" : "active" });
        tx.objectStore("meta").put(next);
      } catch (error) {
        fail(error);
      }
    };
  });
  emit("goal.updated", { id });
  return next;
}

export async function deletePersonalGoal(id, loaded) {
  await run(["meta", "tasks", "journal_entries"], "readwrite", (tx, done, fail) => {
    tx.objectStore("meta").get(id).onsuccess = (e) => {
      try { if (loaded !== undefined) assertCurrent(e.target.result, loaded, "goal"); }
      catch (error) { fail(error); return; }
      tx.objectStore("meta").delete(id);
    };
    tx.objectStore("tasks").getAll().onsuccess = (e) => {
      for (const task of e.target.result || []) {
        if (task.goalId === id) tx.objectStore("tasks").put({ ...task, goalId: "" });
      }
    };
    tx.objectStore("meta").getAll().onsuccess = (e) => {
      for (const row of e.target.result || []) {
        if (typeof row.id === "string" && row.id.startsWith("event:") && row.goalId === id) {
          tx.objectStore("meta").put({ ...row, goalId: "" });
        }
      }
    };
    tx.objectStore("journal_entries").getAll().onsuccess = (e) => {
      for (const entry of e.target.result || []) {
        if (!(entry.links || []).some((link) => link.kind === "goal" && link.id === id)) continue;
        tx.objectStore("journal_entries").put({
          ...entry,
          links: entry.links.filter((link) => !(link.kind === "goal" && link.id === id)),
          updatedAt: now()
        });
      }
    };
  });
  emit("goal.updated", { id });
}

/** Tasks linked to a personal goal: how many are done, and the next open ones by date. */
export function goalTaskProgress(goalId, tasks) {
  const linked = tasks.filter((t) => t.goalId === goalId);
  const open = linked.filter((t) => !t.completed)
    .sort((a, b) => (a.dueDate || "9999").localeCompare(b.dueDate || "9999") || a.title.localeCompare(b.title));
  const done = linked.length - open.length;
  return { total: linked.length, done, open: open.length, next: open.slice(0, 3), share: linked.length ? done / linked.length : 0 };
}
