// Consistency statistics are derived from habits and completion records on demand.
// Nothing here is stored. Rules that keep the numbers honest:
// - A day or week that has not ended yet only counts once it is completed, so "today"
//   never shows as missed.
// - Paused, archived, not-yet-started and ended periods are never expected.
// - Weekly-quota habits (several times per week, weekly) are measured per Monday–Sunday
//   week against their own target, never against a daily streak. Weeks only partly inside
//   the habit's active dates or the selected range get a proportionally smaller target.

import { addDays, addMonths, daysBetween, eachDay, maxIso, minIso, monthEnd, monthStart, weekStart, weekday } from "./dates.js";

export const isQuota = (habit) => habit.frequency?.type === "times_per_week" || habit.frequency?.type === "weekly";
export const quotaPerWeek = (habit) => (habit.frequency?.type === "times_per_week" ? habit.frequency.times : 1);
export const streakUnit = (habit) => (isQuota(habit) ? "week" : "day");

export function isPaused(habit, date) {
  return (habit.pauses || []).some((p) => date >= p.from && (!p.to || date <= p.to));
}

/** True when the habit exists, has not ended, and is neither paused nor archived on `date`. */
export function isActiveOn(habit, date) {
  if (!habit.startDate || date < habit.startDate) return false;
  if (habit.endDate && date > habit.endDate) return false;
  if (habit.archivedOn && date >= habit.archivedOn) return false;
  return !isPaused(habit, date);
}

/** Whether a day-based habit expects a session on `date` (ignores active state). */
export function isScheduled(habit, date) {
  const f = habit.frequency || { type: "daily" };
  if (f.type === "days") return (f.days || []).includes(weekday(date));
  if (f.type === "interval") return daysBetween(habit.startDate, date) % f.interval === 0;
  if (isQuota(habit)) return false;
  return true;
}

function groupByDate(completions) {
  const map = new Map();
  for (const c of completions) {
    const list = map.get(c.date);
    if (list) list.push(c); else map.set(c.date, [c]);
  }
  return map;
}

// Screens ask for every habit's records in turn; grouping the whole array once keeps that linear.
// Records are never edited in place, and an appended row changes the length, which rebuilds the cache.
const grouped = new WeakMap();

/** Groups a habit's completions by date. The returned map is shared and must not be changed. */
export function indexCompletions(completions, habitId) {
  if (!habitId) return groupByDate(completions);
  let cached = grouped.get(completions);
  if (!cached || cached.length !== completions.length) {
    const byHabit = new Map();
    for (const c of completions) {
      const list = byHabit.get(c.habitId);
      if (list) list.push(c); else byHabit.set(c.habitId, [c]);
    }
    cached = { length: completions.length, byHabit: new Map([...byHabit].map(([id, rows]) => [id, groupByDate(rows)])) };
    grouped.set(completions, cached);
  }
  return cached.byHabit.get(habitId) || new Map();
}

const doneCount = (list = []) => list.filter((c) => c.status === "done").length;
const partialCount = (list = []) => list.filter((c) => c.status === "partial").length;

/**
 * Neutral state of one day:
 * done · partial · not_completed · rest · open · in_progress · paused · future · outside
 */
export function dayState(habit, date, byDate, today) {
  const list = byDate.get(date) || [];
  if (doneCount(list)) return "done";
  if (partialCount(list)) return "partial";
  if (date > today) return "future";
  if (!habit.startDate || date < habit.startDate || (habit.endDate && date > habit.endDate) || (habit.archivedOn && date >= habit.archivedOn)) return "outside";
  if (isPaused(habit, date)) return "paused";
  if (isQuota(habit)) return date === today ? "in_progress" : "open";
  if (!isScheduled(habit, date)) return "rest";
  return date === today ? "in_progress" : "not_completed";
}

export const STATE_LABELS = {
  done: "Completed",
  partial: "Partly done",
  not_completed: "Not completed",
  rest: "Rest day",
  open: "No session",
  in_progress: "In progress",
  paused: "Paused",
  future: "Upcoming",
  outside: "Not active"
};

function activeDays(habit, from, to) {
  let n = 0;
  for (const d of eachDay(from, to)) if (isActiveOn(habit, d)) n += 1;
  return n;
}

/** Target for one Monday–Sunday week clipped to [from, to]. */
function weekTarget(habit, ws, from, to, perWeek) {
  const wFrom = maxIso(ws, from);
  const wTo = minIso(addDays(ws, 6), to);
  const days = activeDays(habit, wFrom, wTo);
  if (!days) return { wFrom, wTo, days, target: 0 };
  const target = days === 7 ? perWeek : Math.min(days, Math.round((perWeek * days) / 7));
  return { wFrom, wTo, days, target };
}

function sessionsIn(byDate, from, to) {
  let done = 0;
  let partial = 0;
  for (const [date, list] of byDate) {
    if (date < from || date > to) continue;
    done += doneCount(list);
    partial += partialCount(list);
  }
  return { done, partial };
}

function valueIn(byDate, from, to) {
  let total = 0;
  let any = false;
  for (const [date, list] of byDate) {
    if (date < from || date > to) continue;
    for (const c of list) if (typeof c.value === "number") { total += c.value; any = true; }
  }
  return any ? total : null;
}

/**
 * Completion summary for [from, to].
 * `expected` and `met` are occurrences (days for day-based habits, sessions for quota habits).
 */
export function summarize(habit, completions, from, to, today) {
  const byDate = completions instanceof Map ? completions : indexCompletions(completions, habit.id);
  const end = minIso(to, today);
  const empty = { from, to, end, expected: 0, met: 0, rate: null, sessions: 0, partial: 0, value: null, unit: streakUnit(habit) };
  if (end < from) return empty;
  const { done: sessions, partial } = sessionsIn(byDate, from, end);
  let expected = 0;
  let met = 0;
  if (isQuota(habit)) {
    const perWeek = quotaPerWeek(habit);
    // A range that reaches today covers the whole running week, so its target is not cut short.
    const targetTo = to >= today ? maxIso(to, addDays(weekStart(today), 6)) : to;
    for (let ws = weekStart(from); ws <= end; ws = addDays(ws, 7)) {
      const { wFrom, wTo, target } = weekTarget(habit, ws, from, targetTo, perWeek);
      if (!target) continue;
      const done = sessionsIn(byDate, wFrom, minIso(wTo, end)).done;
      // A week that is still running only adds what is already done.
      const counted = wTo < today ? target : Math.min(target, done);
      expected += counted;
      met += Math.min(done, counted);
    }
  } else {
    for (const d of eachDay(from, end)) {
      if (!isActiveOn(habit, d) || !isScheduled(habit, d)) continue;
      const done = doneCount(byDate.get(d)) > 0;
      if (d === today && !done) continue;
      expected += 1;
      if (done) met += 1;
    }
  }
  return { ...empty, expected, met, rate: expected ? met / expected : null, sessions, partial, value: valueIn(byDate, from, end) };
}

/** Units used for streaks: scheduled days, or weeks for quota habits. */
function streakUnits(habit, byDate, today) {
  const units = [];
  if (!habit.startDate || habit.startDate > today) return units;
  if (isQuota(habit)) {
    const perWeek = quotaPerWeek(habit);
    for (let ws = weekStart(habit.startDate); ws <= today; ws = addDays(ws, 7)) {
      const { wFrom, wTo, target } = weekTarget(habit, ws, habit.startDate, addDays(ws, 6), perWeek);
      if (!target) continue;
      const met = sessionsIn(byDate, wFrom, minIso(wTo, today)).done >= target;
      const inProgress = addDays(ws, 6) >= today;
      if (inProgress && !met) continue;
      units.push(met);
    }
  } else {
    for (const d of eachDay(habit.startDate, today)) {
      if (!isActiveOn(habit, d) || !isScheduled(habit, d)) continue;
      const done = doneCount(byDate.get(d)) > 0;
      if (d === today && !done) continue;
      units.push(done);
    }
  }
  return units;
}

/** Current and longest runs of met days or weeks. Paused time neither adds nor breaks a run. */
export function streaks(habit, completions, today) {
  const byDate = completions instanceof Map ? completions : indexCompletions(completions, habit.id);
  const units = streakUnits(habit, byDate, today);
  let longest = 0;
  let run = 0;
  for (const met of units) {
    run = met ? run + 1 : 0;
    longest = Math.max(longest, run);
  }
  let current = 0;
  for (let i = units.length - 1; i >= 0 && units[i]; i -= 1) current += 1;
  return { current, longest, unit: streakUnit(habit) };
}

/** Weekly target per week: an explicit weekly target, the quota, or the scheduled days. */
function plannedForWeek(habit, ws, from, to) {
  if (habit.weeklyTarget) return weekTarget(habit, ws, from, to, habit.weeklyTarget).target;
  if (isQuota(habit)) return weekTarget(habit, ws, from, to, quotaPerWeek(habit)).target;
  let n = 0;
  for (const d of eachDay(maxIso(ws, from), minIso(addDays(ws, 6), to))) if (isActiveOn(habit, d) && isScheduled(habit, d)) n += 1;
  return n;
}

/** Recent weeks with sessions and target. The current week is flagged in progress. */
export function weeklyOverview(habit, completions, today, weeks = 8) {
  const byDate = completions instanceof Map ? completions : indexCompletions(completions, habit.id);
  const out = [];
  const current = weekStart(today);
  for (let i = weeks - 1; i >= 0; i -= 1) {
    const ws = addDays(current, -7 * i);
    const we = addDays(ws, 6);
    const { done, partial } = sessionsIn(byDate, ws, we);
    out.push({ weekStart: ws, weekEnd: we, done, partial, target: plannedForWeek(habit, ws, ws, we), inProgress: we >= today });
  }
  return out;
}

/** Completed weeks in [from, to] where the weekly target was reached. */
export function weeklyTargetAchievement(habit, completions, from, to, today) {
  const byDate = completions instanceof Map ? completions : indexCompletions(completions, habit.id);
  let weeks = 0;
  let achieved = 0;
  for (let ws = weekStart(from); ws <= to; ws = addDays(ws, 7)) {
    const we = addDays(ws, 6);
    if (we >= today || ws < from || we > to) continue;
    const target = plannedForWeek(habit, ws, ws, we);
    if (!target) continue;
    weeks += 1;
    if (sessionsIn(byDate, ws, we).done >= target) achieved += 1;
  }
  return { weeks, achieved, target: habit.weeklyTarget || (isQuota(habit) ? quotaPerWeek(habit) : null) };
}

/** Month-by-month summary, oldest first. The running month is flagged in progress. */
export function monthlyOverview(habit, completions, today, months = 12) {
  const byDate = completions instanceof Map ? completions : indexCompletions(completions, habit.id);
  const out = [];
  for (let i = months - 1; i >= 0; i -= 1) {
    const from = addMonths(monthStart(today), -i);
    const to = monthEnd(from);
    out.push({ month: from.slice(0, 7), inProgress: to >= today, ...summarize(habit, byDate, from, to, today) });
  }
  return out;
}

/** One cell per day in [from, to] for the calendar heatmap. */
export function heatmap(habit, completions, from, to, today) {
  const byDate = completions instanceof Map ? completions : indexCompletions(completions, habit.id);
  const cells = [];
  for (const d of eachDay(from, to)) {
    const list = byDate.get(d) || [];
    cells.push({ date: d, state: dayState(habit, d, byDate, today), count: list.length, value: valueIn(byDate, d, d) });
  }
  return cells;
}

/** Today's snapshot across habits for the dashboard and Consistency header. */
export function todayOverview(habits, completions, today) {
  const live = habits.filter((h) => h.status !== "archived");
  const byHabit = new Map(live.map((h) => [h.id, indexCompletions(completions, h.id)]));
  const dueToday = [];
  const weekly = [];
  for (const habit of live) {
    if (!isActiveOn(habit, today)) continue;
    const byDate = byHabit.get(habit.id);
    if (isQuota(habit)) {
      const ws = weekStart(today);
      weekly.push({ habit, done: sessionsIn(byDate, ws, addDays(ws, 6)).done, target: weekTarget(habit, ws, ws, addDays(ws, 6), quotaPerWeek(habit)).target });
    } else if (isScheduled(habit, today)) {
      dueToday.push({ habit, done: doneCount(byDate.get(today)) > 0, partial: partialCount(byDate.get(today)) > 0 });
    }
  }
  return { dueToday, weekly, active: live.filter((h) => h.status === "active").length, paused: live.filter((h) => h.status === "paused").length };
}

export const formatRate = (summary) =>
  summary.rate == null ? "No scheduled sessions yet" : `${Math.round(summary.rate * 100)}% · ${summary.met} of ${summary.expected} ${summary.unit === "week" ? "sessions" : "scheduled days"}`;
