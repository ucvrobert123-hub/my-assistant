import { run } from "../core/db/client.js";
import { putRecord, addRecord } from "../core/db/record.js";
import { assertCurrent } from "../core/db/revision.js";
import { readStores, cleanText, parseNumber, nowStamp, newId, friendly, emit } from "./store.js";
import { addDays, localToday, requireIso, isValidIso } from "./dates.js";

export const FREQUENCIES = [
  ["daily", "Every day"],
  ["days", "Specific days of the week"],
  ["times_per_week", "Several times per week"],
  ["weekly", "Once a week"],
  ["interval", "Every few days"]
];
const FREQUENCY_IDS = new Set(FREQUENCIES.map(([id]) => id));

export const HABIT_CATEGORIES = [
  ["fitness", "Fitness"], ["health", "Health"], ["learning", "Learning"], ["finance", "Money"],
  ["mind", "Mind and rest"], ["work", "Work and projects"], ["home", "Home"], ["social", "People"], ["other", "Other"]
];
export const HABIT_ICONS = [
  ["spark", "✦"], ["run", "🏃"], ["gym", "🏋"], ["walk", "🚶"], ["book", "📖"], ["language", "🗣"],
  ["save", "💶"], ["stretch", "🧘"], ["code", "💻"], ["water", "💧"], ["sleep", "🌙"], ["write", "✍"]
];
export const HABIT_COLORS = [["accent", "Green"], ["info", "Blue"], ["warning", "Amber"], ["ink", "Ink"]];
export const STATUSES = ["active", "paused", "archived"];
export const iconGlyph = (id) => HABIT_ICONS.find(([v]) => v === id)?.[1] || "✦";
export const frequencyLabel = (frequency = {}) => {
  if (frequency.type === "days") {
    const names = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
    return (frequency.days || []).map((d) => names[d]).join(", ") || "No days chosen";
  }
  if (frequency.type === "times_per_week") return `${frequency.times}× per week`;
  if (frequency.type === "interval") return `Every ${frequency.interval} days`;
  return FREQUENCIES.find(([id]) => id === frequency.type)?.[1] || "Every day";
};

function buildFrequency(input) {
  const type = FREQUENCY_IDS.has(input.frequency) ? input.frequency : "daily";
  if (type === "days") {
    const days = [...new Set((Array.isArray(input.days) ? input.days : String(input.days || "").split(","))
      .map(Number).filter((d) => Number.isInteger(d) && d >= 0 && d <= 6))].sort();
    if (!days.length) throw new Error("Choose at least one day of the week.");
    return { type, days };
  }
  if (type === "times_per_week") {
    const times = Number(input.times);
    if (!Number.isInteger(times) || times < 1 || times > 7) throw new Error("Choose between 1 and 7 times per week.");
    return { type, times };
  }
  if (type === "interval") {
    const interval = Number(input.interval);
    if (!Number.isInteger(interval) || interval < 2 || interval > 60) throw new Error("Choose an interval between 2 and 60 days.");
    return { type, interval };
  }
  return { type };
}

export function buildHabit(input, existing = null, today = localToday()) {
  const name = cleanText(input.name, 80);
  if (!name) throw new Error("Enter a habit name.");
  const startDate = requireIso(String(input.startDate || existing?.startDate || today), "start date");
  const endDate = String(input.endDate || "").trim();
  if (endDate && (!isValidIso(endDate) || endDate < startDate)) throw new Error("The end date must be a valid date after the start date.");
  const weeklyTarget = parseNumber(input.weeklyTarget ?? "", "the weekly target");
  if (weeklyTarget != null && (!Number.isInteger(weeklyTarget) || weeklyTarget < 1 || weeklyTarget > 7)) throw new Error("The weekly target must be between 1 and 7.");
  const target = parseNumber(input.target ?? "", "the daily amount");
  if (target != null && target <= 0) throw new Error("The daily amount must be above zero.");
  const reminderTime = String(input.reminderTime || "").trim();
  if (reminderTime && !/^([01]\d|2[0-3]):[0-5]\d$/.test(reminderTime)) throw new Error("Choose a valid reminder time.");
  const stamp = nowStamp();
  return {
    id: existing?.id || newId("habit"),
    name,
    description: cleanText(input.description, 1000),
    category: HABIT_CATEGORIES.some(([id]) => id === input.category) ? input.category : "other",
    icon: HABIT_ICONS.some(([id]) => id === input.icon) ? input.icon : "spark",
    color: HABIT_COLORS.some(([id]) => id === input.color) ? input.color : "accent",
    frequency: buildFrequency(input),
    startDate,
    endDate: endDate || "",
    status: existing?.status || "active",
    pauses: existing?.pauses || [],
    archivedOn: existing?.archivedOn || "",
    weeklyTarget,
    target,
    unit: cleanText(input.unit, 20),
    allowMultiple: input.allowMultiple === true || input.allowMultiple === "on" || input.allowMultiple === "true",
    reminderTime,
    createdAt: existing?.createdAt || stamp,
    updatedAt: existing?.updatedAt && stamp <= existing.updatedAt ? new Date(Date.parse(existing.updatedAt) + 1).toISOString() : stamp
  };
}

export async function loadHabitData() {
  const { habits, habit_completions: completions } = await readStores(["habits", "habit_completions"]);
  return { habits: habits.sort((a, b) => a.name.localeCompare(b.name)), completions };
}

/** A later start date would hide records that already exist, so it is refused instead. */
export function checkStartDate(record, completions) {
  const first = completions.filter((c) => c.habitId === record.id).map((c) => c.date).sort()[0];
  if (first && record.startDate > first) {
    throw new Error(`${record.name} has records from ${first}. Choose a start date on or before ${first}, or remove those records first.`);
  }
}

export async function saveHabit(input, existing = null) {
  const record = buildHabit(input, existing);
  await run(["habits", "habit_completions"], "readwrite", (tx, done, fail) => {
    if (!existing) { putRecord(tx.objectStore("habits"), record); return; }
    tx.objectStore("habits").get(record.id).onsuccess = (got) => {
      const current = got.target.result;
      if (!current) return fail(new Error("Habit not found."));
      try { assertCurrent(current, existing, "habit"); }
      catch (error) { return fail(error); }
      const req = tx.objectStore("habit_completions").index("by_habitId").getAll(record.id);
      req.onerror = () => fail(req.error);
      req.onsuccess = () => {
        try { checkStartDate(record, req.result || []); } catch (e) { fail(e); return; }
        putRecord(tx.objectStore("habits"), record);
      };
    };
  });
  emit("progress.habit.updated", { id: record.id });
  return record;
}

/**
 * Pausing and archiving keep a history so statistics never expect sessions
 * while a habit was paused. Restoring an archived habit turns the archived gap into a pause.
 */
export function nextStatus(habit, status, today = localToday()) {
  if (!STATUSES.includes(status)) throw new Error("Unknown habit status.");
  const pauses = (habit.pauses || []).map((p) => ({ ...p }));
  const close = (to) => {
    const open = pauses.find((p) => !p.to);
    if (!open) return;
    if (to < open.from) pauses.splice(pauses.indexOf(open), 1);
    else open.to = to;
  };
  let archivedOn = habit.archivedOn || "";
  if (status === "paused" && habit.status !== "paused") {
    if (archivedOn) { close(addDays(today, -1)); }
    pauses.push({ from: archivedOn && archivedOn < today ? archivedOn : today, to: null });
    archivedOn = "";
  }
  if (status === "active") {
    if (archivedOn) {
      if (archivedOn < today) pauses.push({ from: archivedOn, to: addDays(today, -1) });
      archivedOn = "";
    }
    close(addDays(today, -1));
  }
  if (status === "archived" && habit.status !== "archived") {
    const open = pauses.find((p) => !p.to);
    archivedOn = open ? open.from : today;
    close(addDays(archivedOn, -1));
  }
  const next = nowStamp();
  return { ...habit, status, pauses, archivedOn, updatedAt: habit.updatedAt && next <= habit.updatedAt ? new Date(Date.parse(habit.updatedAt) + 1).toISOString() : next };
}

export async function setHabitStatus(habit, status) {
  let record;
  await run(["habits"], "readwrite", (tx, done, fail) => {
    tx.objectStore("habits").get(habit.id).onsuccess = (e) => {
      const current = e.target.result;
      if (!current) return fail(new Error("Habit not found."));
      try { assertCurrent(current, habit, "habit"); }
      catch (error) { return fail(error); }
      record = nextStatus(current, status);
      putRecord(tx.objectStore("habits"), record);
    };
  });
  emit("progress.habit.updated", { id: record.id });
  return record;
}

export const completionId = (habit, date) =>
  habit.allowMultiple ? `hc:${habit.id}:${date}:${crypto.randomUUID().slice(0, 8)}` : `hc:${habit.id}:${date}`;

export function buildCompletion(habit, input, existing = null, today = localToday()) {
  const date = requireIso(String(input.date || existing?.date || today), "date");
  if (date > today) throw new Error("Completions can be recorded for today or earlier.");
  if (date < habit.startDate) throw new Error(`This habit starts on ${habit.startDate}.`);
  const value = parseNumber(input.value ?? "", "the amount");
  if (value != null && value < 0) throw new Error("The amount cannot be negative.");
  const partial = habit.target != null && value != null && value < habit.target;
  const stamp = nowStamp();
  const sameDay = existing && existing.date === date;
  return {
    id: sameDay ? existing.id : completionId(habit, date),
    habitId: habit.id,
    date,
    status: partial ? "partial" : "done",
    value,
    note: cleanText(input.note, 1000),
    createdAt: existing?.createdAt || stamp,
    updatedAt: existing?.updatedAt && stamp <= existing.updatedAt ? new Date(Date.parse(existing.updatedAt) + 1).toISOString() : stamp
  };
}

/** Records a completion. Habits without multiple daily entries get one record per date. */
export async function recordCompletion(habit, input) {
  const record = buildCompletion(habit, input);
  try {
    await run(["habit_completions"], "readwrite", (tx) => { addRecord(tx.objectStore("habit_completions"), record); });
  } catch (error) {
    throw friendly(error, `${habit.name} is already marked for ${record.date}. Open that day to edit it.`);
  }
  emit("progress.habit.completed", { id: record.id, habitId: habit.id });
  return record;
}

/** Corrects an earlier completion. Moving it to another date keeps one record per date. */
export async function updateCompletion(habit, existing, input) {
  const record = buildCompletion(habit, input, existing);
  try {
    await run(["habit_completions"], "readwrite", (tx, done, fail) => {
      const store = tx.objectStore("habit_completions");
      store.get(existing.id).onsuccess = (e) => {
        const current = e.target.result;
        if (!current) return fail(new Error("Habit record not found."));
        try { assertCurrent(current, existing, "habit record"); }
        catch (error) { return fail(error); }
        if (record.id !== existing.id) {
          store.delete(existing.id);
          addRecord(store, record);
        } else putRecord(store, record);
      };
    });
  } catch (error) {
    throw friendly(error, `${habit.name} is already marked for ${record.date}.`);
  }
  emit("progress.habit.completed", { id: record.id, habitId: habit.id });
  return record;
}

export async function undoCompletion(completion) {
  await run(["habit_completions"], "readwrite", (tx, done, fail) => {
    const store = tx.objectStore("habit_completions");
    store.get(completion.id).onsuccess = (e) => {
      try { assertCurrent(e.target.result, completion, "habit record"); }
      catch (error) { fail(error); return; }
      store.delete(completion.id);
    };
  });
  emit("progress.habit.completed", { id: completion.id, habitId: completion.habitId });
}

/**
 * Deletes a habit with its completions. Journal links to it are removed, and milestones
 * that counted its sessions keep the last counted value as a manual number.
 */
export async function deleteHabit(habit) {
  await run(["habits", "habit_completions", "journal_entries", "milestones"], "readwrite", (tx, done, fail) => {
    tx.objectStore("habits").get(habit.id).onsuccess = (got) => {
      try { assertCurrent(got.target.result, habit, "habit"); }
      catch (error) { fail(error); return; }
      const completions = tx.objectStore("habit_completions");
      const req = completions.index("by_habitId").getAll(habit.id);
      req.onerror = () => fail(req.error);
      req.onsuccess = () => {
        const rows = req.result || [];
        for (const row of rows) completions.delete(row.id);
        tx.objectStore("habits").delete(habit.id);
        const entries = tx.objectStore("journal_entries");
        entries.getAll().onsuccess = (e) => {
          for (const entry of e.target.result || []) {
            if (!(entry.links || []).some((l) => l.kind === "habit" && l.id === habit.id)) continue;
            entries.put({ ...entry, links: entry.links.filter((l) => !(l.kind === "habit" && l.id === habit.id)), updatedAt: nowStamp() });
          }
        };
        const milestones = tx.objectStore("milestones");
        milestones.getAll().onsuccess = (e) => {
          for (const m of e.target.result || []) {
            if (m.source?.kind !== "habit" || m.source.id !== habit.id) continue;
            const counted = rows.filter((r) => r.status === "done" && r.date >= (m.startDate || "")).length;
            milestones.put({ ...m, source: null, currentValue: counted, updatedAt: nowStamp() });
          }
        };
      };
    };
  });
  emit("progress.habit.updated", { id: habit.id });
}
