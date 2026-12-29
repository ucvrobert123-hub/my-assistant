import { all, save, remove } from "../health/records.js";
import { run } from "../core/db/client.js";
import { assertCurrent, stamp } from "../core/db/revision.js";
import { emit } from "../core/events.js";
import { addDays, addMonths, weekday } from "../progress/dates.js";

/* Personal events live in `meta` as `event:<id>`. The activity calendar stays a history of records already stored. */

const now = () => new Date().toISOString();
const KINDS = new Set(["personal", "medical", "work", "leave", "activity"]);
const REPEAT = new Set(["none", "daily", "weekly", "monthly"]);

export const EVENT_KINDS = [["personal", "Personal"], ["medical", "Medical"], ["work", "Work shift"], ["leave", "Day off"], ["activity", "Activity"]];

export const listEvents = async () => (await all("meta")).filter((row) => row.id.startsWith("event:") && !row.cancelled);

function cleanTime(value, label) {
  const time = String(value || "").trim();
  if (time && !/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) throw new Error(`Use a time such as 09:30 for ${label}.`);
  return time;
}

export async function saveEvent(id, input, loaded) {
  const title = String(input.title || "").trim();
  if (!title) throw new Error("Enter a title.");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.date || "")) throw new Error("Choose a date.");
  const start = cleanTime(input.start, "the start");
  const end = cleanTime(input.end, "the end");
  if (start && end && end < start) throw new Error("The end time must be after the start time.");
  const kind = KINDS.has(input.kind) ? input.kind : "personal";
  const repeat = REPEAT.has(input.repeat) ? input.repeat : "none";
  const recordId = id || `event:${crypto.randomUUID()}`;
  const editing = Boolean(id);
  let record;
  await run(["meta"], "readwrite", (tx, done, fail) => {
    tx.objectStore("meta").get(recordId).onsuccess = (e) => {
      try {
        const current = e.target.result;
        if (editing) assertCurrent(current, loaded !== undefined ? loaded : ("updatedAt" in input ? input.updatedAt : undefined), "event");
        else if (current) return fail(new Error("This event already exists."));
        record = stamp({
          updatedAt: current?.updatedAt,
          id: recordId,
          title,
          notes: String(input.notes || "").trim(),
          date: input.date,
          start,
          end,
          kind,
          repeat,
          taskId: String(input.taskId || "").trim(),
          goalId: String(input.goalId || "").trim(),
          reminderId: String(input.reminderId || "").trim(),
          cancelled: false,
          createdAt: current?.createdAt || input.createdAt || now()
        });
        tx.objectStore("meta").put(record);
      } catch (error) {
        fail(error);
      }
    };
  });
  emit("event.updated", { id: record.id });
  return record;
}

export async function cancelEvent(id, loaded) {
  await run(["meta"], "readwrite", (tx, done, fail) => {
    tx.objectStore("meta").get(id).onsuccess = (e) => {
      try {
        const current = e.target.result;
        assertCurrent(current, loaded, "event");
        tx.objectStore("meta").put(stamp({ ...current, cancelled: true }));
      } catch (error) {
        fail(error);
      }
    };
  });
  emit("event.updated", { id });
}

export async function deleteEvent(id, loaded) {
  await remove("meta", id, loaded);
  emit("event.updated", { id });
}

function matchesRepeat(event, date) {
  if (date < event.date) return false;
  if (event.repeat === "none") return date === event.date;
  if (event.repeat === "daily") return true;
  if (event.repeat === "weekly") return weekday(date) === weekday(event.date);
  if (event.repeat === "monthly") return date === addMonths(event.date, monthsBetween(event.date, date));
  return false;
}

function monthsBetween(from, to) {
  const a = from.slice(0, 7);
  const b = to.slice(0, 7);
  const [fy, fm] = a.split("-").map(Number);
  const [ty, tm] = b.split("-").map(Number);
  return (ty - fy) * 12 + (tm - fm);
}

/** Dates on which an event occurs, from `from` through `to`, inclusive. Cancelled events are left out by the caller. */
export function occurrences(event, from, to) {
  if (!event || event.cancelled || !event.date) return [];
  const dates = [];
  if (event.repeat === "none") {
    if (event.date >= from && event.date <= to) dates.push(event.date);
    return dates;
  }
  let cursor = event.date < from ? from : event.date;
  for (let day = cursor; day <= to; day = addDays(day, 1)) {
    if (event.repeat === "monthly") {
      const target = addMonths(event.date, monthsBetween(event.date, day));
      if (day === target) dates.push(day);
    } else if (matchesRepeat(event, day)) dates.push(day);
  }
  return dates;
}

export function eventsOn(events, date) {
  return events.flatMap((event) => occurrences(event, date, date).map((day) => ({ ...event, occursOn: day })))
    .sort((a, b) => (a.start || "99:99").localeCompare(b.start || "99:99") || a.title.localeCompare(b.title));
}
