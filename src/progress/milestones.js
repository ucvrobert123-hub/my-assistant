import { run } from "../core/db/client.js";
import { putRecord } from "../core/db/record.js";
import { assertCurrent } from "../core/db/revision.js";
import { parseAmount, formatAmount } from "../finance/money.js";
import { readStores, cleanText, parseNumber, clampImportance, nowStamp, newId, emit } from "./store.js";
import { localToday, requireIso, isValidIso, daysBetween } from "./dates.js";

export const MILESTONE_CATEGORIES = [
  ["financial", "Financial"], ["career", "Career"], ["education", "Education"], ["health", "Health"],
  ["fitness", "Fitness"], ["personal", "Personal development"], ["travel", "Travel"],
  ["relationships", "Relationships and personal life"], ["purchase", "Major purchase"], ["custom", "Custom"]
];
export const MILESTONE_STATUSES = [
  ["planned", "Planned"], ["in_progress", "In progress"], ["completed", "Completed"], ["paused", "Paused"], ["cancelled", "Cancelled"]
];
export const SOURCE_KINDS = [
  ["manual", "I will update the number myself"],
  ["savings_goal", "A savings goal in Finance"],
  ["habit", "Completed sessions of a habit"],
  ["weight", "My latest recorded weight"]
];
const CATEGORY_IDS = new Set(MILESTONE_CATEGORIES.map(([id]) => id));
const STATUS_IDS = new Set(MILESTONE_STATUSES.map(([id]) => id));
export const categoryLabel = (m) => (m.category === "custom" && m.customCategory) ? m.customCategory : (MILESTONE_CATEGORIES.find(([id]) => id === m.category)?.[1] || "Personal development");
export const statusLabel = (id) => MILESTONE_STATUSES.find(([v]) => v === id)?.[1] || "Planned";

const finiteOrNull = (value) => (typeof value === "number" && Number.isFinite(value) ? value : null);

const isMoney = (unit, sourceKind) => sourceKind === "savings_goal" || /^(€|eur)$/i.test(String(unit || "").trim());

function parseFigure(value, money, label) {
  const text = String(value ?? "").trim();
  if (!text) return null;
  if (money) return Number(parseAmount(text)) / 100;
  return parseNumber(text, label);
}

/**
 * Builds a milestone from form input. A numeric milestone can read its current value from one
 * existing record, but only the record the user picked. Nothing is matched by name.
 */
export function buildMilestone(input, existing = null, today = localToday()) {
  const title = cleanText(input.title, 160);
  if (!title) throw new Error("Enter a milestone title.");
  const kind = input.kind === "numeric" ? "numeric" : "binary";
  const sourceKind = kind === "numeric" && SOURCE_KINDS.some(([id]) => id === input.sourceKind) ? input.sourceKind : "manual";
  const sourceId = String(input.sourceId || "").trim();
  if ((sourceKind === "savings_goal" || sourceKind === "habit") && !sourceId) throw new Error("Choose the record this milestone should follow.");
  const unit = sourceKind === "savings_goal" ? "€" : sourceKind === "habit" ? "sessions" : sourceKind === "weight" ? "kg" : cleanText(input.unit, 20);
  const money = isMoney(unit, sourceKind);
  const targetValue = kind === "numeric" ? parseFigure(input.targetValue, money, "the target") : null;
  if (kind === "numeric" && targetValue == null) throw new Error("Enter a numeric target.");
  const startValue = kind === "numeric" ? parseFigure(input.startValue, money, "the starting value") : null;
  const currentValue = kind === "numeric" && sourceKind === "manual" ? parseFigure(input.currentValue, money, "the current value") : null;
  const progressText = String(input.progress ?? "").trim();
  const progress = kind === "binary" && progressText ? parseNumber(progressText, "progress") : null;
  if (progress != null && (progress < 0 || progress > 100)) throw new Error("Progress must be between 0 and 100.");
  const startDate = requireIso(String(input.startDate || existing?.startDate || today), "start date");
  const targetDate = String(input.targetDate || "").trim();
  if (targetDate && !isValidIso(targetDate)) throw new Error("Choose a valid target date.");
  let status = STATUS_IDS.has(input.status) ? input.status : (existing?.status || "planned");
  let completedDate = String(input.completedDate || existing?.completedDate || "").trim();
  if (status === "completed") {
    completedDate = completedDate || today;
    requireIso(completedDate, "completion date");
    if (completedDate < startDate) throw new Error("The completion date cannot be before the start date.");
    if (completedDate > today) throw new Error("The completion date cannot be in the future.");
  } else completedDate = "";
  // A manual number is the user's own correction; a linked source keeps the value it had on completion.
  const completedValue = status !== "completed" || kind !== "numeric" ? null
    : sourceKind === "manual" ? currentValue
      : existing?.status === "completed" && typeof existing.completedValue === "number" ? existing.completedValue
        : finiteOrNull(input.resolvedValue);
  const category = CATEGORY_IDS.has(input.category) ? input.category : "personal";
  const stamp = nowStamp();
  return {
    id: existing?.id || newId("ms"),
    title,
    description: cleanText(input.description, 4000),
    category,
    customCategory: category === "custom" ? cleanText(input.customCategory, 60) : "",
    createdAt: existing?.createdAt || stamp,
    updatedAt: existing?.updatedAt && stamp <= existing.updatedAt ? new Date(Date.parse(existing.updatedAt) + 1).toISOString() : stamp,
    startDate,
    targetDate,
    completedDate,
    status,
    importance: clampImportance(input.importance ?? existing?.importance ?? 0),
    kind,
    targetValue,
    startValue,
    currentValue,
    unit,
    progress,
    completedValue,
    notes: cleanText(input.notes, 4000),
    source: sourceKind === "manual" ? null : { kind: sourceKind, ...(sourceId ? { id: sourceId } : {}) }
  };
}

export async function loadMilestones() {
  const { milestones } = await readStores(["milestones"]);
  return milestones;
}

export async function saveMilestone(input, existing = null) {
  const record = buildMilestone(input, existing);
  await run(["milestones"], "readwrite", (tx, done, fail) => {
    const store = tx.objectStore("milestones");
    if (!existing) {
      store.get(record.id).onsuccess = (e) => {
        if (e.target.result) return fail(new Error("This milestone already exists."));
        putRecord(store, record);
      };
      return;
    }
    store.get(record.id).onsuccess = (e) => {
      try {
        assertCurrent(e.target.result, existing, "milestone");
        putRecord(store, record);
      } catch (error) {
        fail(error);
      }
    };
  });
  emit("progress.milestone.updated", { id: record.id });
  return record;
}

/**
 * Changes the status. Completing a numeric milestone stores the value it had on that day
 * (`resolvedValue` from its source), so later changes to the source do not rewrite history.
 */
export function withStatus(milestone, status, today = localToday(), completedDate = "", resolvedValue = null) {
  if (!STATUS_IDS.has(status)) throw new Error("Unknown milestone status.");
  const date = status === "completed" ? (completedDate || today) : "";
  if (date) {
    requireIso(date, "completion date");
    if (date > today) throw new Error("The completion date cannot be in the future.");
  }
  const completedValue = status === "completed" && milestone.kind === "numeric"
    ? (milestone.status === "completed" && typeof milestone.completedValue === "number" ? milestone.completedValue : finiteOrNull(resolvedValue ?? milestone.currentValue))
    : null;
  // Reached before the recorded start means it started no later than that day; keeps start ≤ completion.
  const startDate = date && milestone.startDate && date < milestone.startDate ? date : milestone.startDate;
  const next = nowStamp();
  return { ...milestone, status, startDate, completedDate: date, completedValue, updatedAt: milestone.updatedAt && next <= milestone.updatedAt ? new Date(Date.parse(milestone.updatedAt) + 1).toISOString() : next };
}

export async function setMilestoneStatus(milestone, status, completedDate = "", resolvedValue = null) {
  let record;
  await run(["milestones"], "readwrite", (tx, done, fail) => {
    tx.objectStore("milestones").get(milestone.id).onsuccess = (e) => {
      try {
        const current = e.target.result;
        assertCurrent(current, milestone, "milestone");
        record = withStatus(current, status, localToday(), completedDate, resolvedValue);
        putRecord(tx.objectStore("milestones"), record);
      } catch (error) {
        fail(error);
      }
    };
  });
  emit("progress.milestone.updated", { id: record.id });
  return record;
}

/** Updates only the current number of a manual numeric milestone. */
export async function updateMilestoneValue(milestone, value) {
  if (milestone.kind !== "numeric" || milestone.source) throw new Error("This milestone reads its value from a linked record.");
  const currentValue = parseFigure(value, isMoney(milestone.unit), "the current value");
  if (currentValue == null) throw new Error("Enter the current value.");
  let record;
  await run(["milestones"], "readwrite", (tx, done, fail) => {
    tx.objectStore("milestones").get(milestone.id).onsuccess = (e) => {
      try {
        const current = e.target.result;
        assertCurrent(current, milestone, "milestone");
        if (current.kind !== "numeric" || current.source) return fail(new Error("This milestone reads its value from a linked record."));
        const next = nowStamp();
        record = { ...current, currentValue, status: current.status === "planned" ? "in_progress" : current.status, updatedAt: current.updatedAt && next <= current.updatedAt ? new Date(Date.parse(current.updatedAt) + 1).toISOString() : next };
        putRecord(tx.objectStore("milestones"), record);
      } catch (error) {
        fail(error);
      }
    };
  });
  emit("progress.milestone.updated", { id: record.id });
  return record;
}

/** Deletes a milestone and removes links to it from journal entries. */
export async function deleteMilestone(milestone) {
  await run(["milestones", "journal_entries"], "readwrite", (tx, done, fail) => {
    tx.objectStore("milestones").get(milestone.id).onsuccess = (got) => {
      try { assertCurrent(got.target.result, milestone, "milestone"); }
      catch (error) { fail(error); return; }
      tx.objectStore("milestones").delete(milestone.id);
      const entries = tx.objectStore("journal_entries");
      entries.getAll().onsuccess = (e) => {
        for (const entry of e.target.result || []) {
          if (!(entry.links || []).some((l) => l.kind === "milestone" && l.id === milestone.id)) continue;
          entries.put({ ...entry, links: entry.links.filter((l) => !(l.kind === "milestone" && l.id === milestone.id)), updatedAt: nowStamp() });
        }
      };
    };
  });
  emit("progress.milestone.updated", { id: milestone.id });
}

/**
 * Resolves the current value and progress of a milestone.
 * `context` holds the records a source can read: savings goals and allocations,
 * habits and completions, and weight rows from `meta`.
 */
export function resolveProgress(milestone, context = {}) {
  let current = milestone.currentValue;
  let sourceLabel = "Updated manually";
  let missing = false;
  const source = milestone.source;
  if (source?.kind === "savings_goal") {
    const goal = (context.savings_goals || []).find((g) => g.id === source.id);
    if (!goal) missing = true;
    else {
      const minor = (context.savings_allocations || []).filter((r) => r.goalId === goal.id).reduce((s, r) => s + Number(r.amountMinor || 0), 0);
      current = minor / 100;
      sourceLabel = `Savings goal: ${goal.name}`;
    }
  } else if (source?.kind === "habit") {
    const habit = (context.habits || []).find((h) => h.id === source.id);
    if (!habit) missing = true;
    else {
      current = (context.habit_completions || []).filter((c) => c.habitId === habit.id && c.status === "done" && c.date >= (milestone.startDate || "")).length;
      sourceLabel = `Habit: ${habit.name}, sessions since ${milestone.startDate}`;
    }
  } else if (source?.kind === "weight") {
    const weights = (context.weights || []).filter((w) => isValidIso(w.date)).sort((a, b) => a.date.localeCompare(b.date));
    if (!weights.length) missing = true;
    else {
      current = Number(weights.at(-1).kg);
      sourceLabel = `Latest weight on ${weights.at(-1).date}`;
    }
  }
  if (milestone.status === "completed" && typeof milestone.completedValue === "number") {
    current = milestone.completedValue;
    sourceLabel = `Value when completed on ${milestone.completedDate}`;
    missing = false;
  }
  let percent = null;
  if (milestone.status === "completed") percent = 100;
  else if (milestone.kind === "numeric" && typeof current === "number" && typeof milestone.targetValue === "number") {
    const start = typeof milestone.startValue === "number" ? milestone.startValue : 0;
    const span = milestone.targetValue - start;
    percent = span === 0 ? (current === milestone.targetValue ? 100 : 0) : ((current - start) / span) * 100;
    percent = Math.max(0, Math.min(100, Math.round(percent)));
  } else if (milestone.kind === "binary" && typeof milestone.progress === "number") percent = Math.round(milestone.progress);
  const reached = milestone.kind === "numeric" && percent === 100 && milestone.status !== "completed";
  return { current: typeof current === "number" ? current : null, percent, sourceLabel, missing, reached };
}

export function formatFigure(value, unit) {
  if (value == null) return "—";
  if (isMoney(unit)) return formatAmount(Math.round(value * 100), "EUR");
  const text = Number.isInteger(value) ? String(value) : value.toFixed(2).replace(/\.?0+$/, "");
  return unit ? `${text} ${unit}` : text;
}

/** Milestone history for the timeline: completed with durations, and open goals by status. */
export function milestoneTimeline(milestones) {
  const completed = milestones.filter((m) => m.status === "completed" && m.completedDate)
    .sort((a, b) => b.completedDate.localeCompare(a.completedDate))
    .map((m) => ({ ...m, tookDays: daysBetween(m.startDate || m.completedDate, m.completedDate) }));
  const byStatus = (s) => milestones.filter((m) => m.status === s)
    .sort((a, b) => String(a.targetDate || "9999").localeCompare(String(b.targetDate || "9999")) || a.title.localeCompare(b.title));
  return { completed, active: [...byStatus("in_progress"), ...byStatus("planned")], paused: byStatus("paused"), cancelled: byStatus("cancelled") };
}
