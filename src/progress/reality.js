// Reality Check builds plain statements from stored records only. Rules:
// - An area appears only when it has records.
// - Every observation names its period and the records it comes from.
// - Two periods are compared only when they have the same length and records already
//   existed when the earlier period started. Otherwise a missing record could look like a decline.
// - Wording stays neutral: "more", "fewer", "the same". No judgement, no motivational text.

import { between } from "../finance/service.js";
import { resolveEmergencyFund } from "../finance/plan.js";
import { formatAmount } from "../finance/money.js";
import { addDays, addMonths, daysBetween, daysInMonth, formatDay, formatMonth, formatRange, maxIso, minIso, monthEnd, monthStart, weekStart } from "./dates.js";
import { summarize, isQuota, quotaPerWeek, indexCompletions } from "./consistency.js";
import { typeLabel } from "./journal.js";

const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const eur = (minor) => formatAmount(minor, "EUR");
const signedEur = (minor) => (minor > 0n ? `+${eur(minor)}` : eur(minor));
const earliest = (dates) => dates.filter(Boolean).sort()[0] || "";

function period(from, to, note = "") {
  return { from, to, label: `${formatRange(from, to)}${note ? ` (${note})` : ""}` };
}

function compareWords(current, previous, noun) {
  if (current === previous) return `the same number of ${noun}`;
  return current > previous ? `${current - previous} more ${noun}` : `${previous - current} fewer ${noun}`;
}

/** Standard windows relative to `today`. */
export function windows(today) {
  const day = Number(today.slice(8));
  const thisMonth = monthStart(today);
  const prevMonth = addMonths(thisMonth, -1);
  const year = Number(today.slice(0, 4));
  const ytdPrevEnd = minIso(`${year - 1}${today.slice(4)}`, monthEnd(`${year - 1}${today.slice(4, 8)}01`));
  return {
    mtd: [thisMonth, today],
    prevMtd: [prevMonth, minIso(addDays(prevMonth, day - 1), monthEnd(prevMonth))],
    // On the 29th–31st the previous month can be shorter, so "the same days last month" would not be the same length.
    mtdComparable: day <= daysInMonth(prevMonth),
    lastMonth: [prevMonth, monthEnd(prevMonth)],
    monthBefore: [addMonths(thisMonth, -2), monthEnd(addMonths(thisMonth, -2))],
    last30: [addDays(today, -29), today],
    prev30: [addDays(today, -59), addDays(today, -30)],
    last90: [addDays(today, -89), today],
    prev90: [addDays(today, -179), addDays(today, -90)],
    ytd: [`${year}-01-01`, today],
    prevYtd: [`${year - 1}-01-01`, ytdPrevEnd]
  };
}

const countIn = (dates, [from, to]) => dates.filter((d) => d && d >= from && d <= to).length;

function financeArea(snapshot, today, w) {
  const accounts = (snapshot.accounts || []).filter((a) => a.currency === "EUR" && !a.archived);
  const accountIds = new Set(accounts.map((a) => a.id));
  const ops = new Map((snapshot.operations || []).map((o) => [o.id, o]));
  const rows = (snapshot.ledger_transactions || []).filter((r) => r.currency === "EUR" && accountIds.has(r.accountId) && ops.has(r.operationId));
  const observations = [];
  const comparisons = [];
  if (!rows.length) return { observations, comparisons };
  const dateOf = (r) => ops.get(r.operationId).occurredOn;
  const first = earliest(rows.map(dateOf));
  const balanceAsOf = (date) => rows.reduce((s, r) => (dateOf(r) <= date ? s + BigInt(r.amountMinor) : s), 0n);
  const source = "Finance ledger, active EUR accounts";
  const now = balanceAsOf(today);
  const upToToday = rows.filter((r) => dateOf(r) <= today).length;
  const rowsIn = ([from, to]) => rows.filter((r) => dateOf(r) >= from && dateOf(r) <= to).length;

  const lastMonthEnd = w.lastMonth[1];
  if (first <= lastMonthEnd) {
    const then = balanceAsOf(lastMonthEnd);
    observations.push({
      id: "finance-position-month",
      text: `Your EUR account balance is ${eur(now)}. On ${formatDay(lastMonthEnd)} it was ${eur(then)}, a change of ${signedEur(now - then)}.`,
      period: period(lastMonthEnd, today), source, records: upToToday
    });
  } else {
    observations.push({ id: "finance-position", text: `Your EUR account balance is ${eur(now)}. Records start on ${formatDay(first)}, so there is no earlier month-end position yet.`, period: period(first, today), source, records: upToToday });
  }
  const ninety = addDays(today, -90);
  if (first <= ninety) {
    const then = balanceAsOf(ninety);
    comparisons.push({
      id: "finance-position-90", area: "Finance", label: "EUR balance now vs 90 days ago",
      text: `${eur(now)} today, ${eur(then)} on ${formatDay(ninety)} (${signedEur(now - then)}).`,
      period: period(ninety, today), source
    });
  }

  const mtd = between(snapshot, ...w.mtd, "EUR");
  if (mtd.income || mtd.expense) {
    observations.push({
      id: "finance-mtd",
      text: `So far this month you recorded ${eur(mtd.income)} income and ${eur(mtd.expense)} expenses.`,
      period: period(...w.mtd, "month to date"), source: "Finance ledger, income and expense entries in EUR", records: rowsIn(w.mtd)
    });
  }
  if (first <= w.prevMtd[0] && w.mtdComparable) {
    const prev = between(snapshot, ...w.prevMtd, "EUR");
    comparisons.push({
      id: "finance-mtd-vs-prev", area: "Finance", label: "Expenses, this month so far vs same days last month",
      text: `${eur(mtd.expense)} from ${formatRange(...w.mtd)}, ${eur(prev.expense)} from ${formatRange(...w.prevMtd)}. Income: ${eur(mtd.income)} and ${eur(prev.income)}.`,
      period: period(w.prevMtd[0], today), source: "Finance ledger, income and expense entries in EUR"
    });
  }
  if (first <= w.monthBefore[0]) {
    const last = between(snapshot, ...w.lastMonth, "EUR");
    const before = between(snapshot, ...w.monthBefore, "EUR");
    const diff = last.expense - before.expense;
    comparisons.push({
      id: "finance-last-full-months", area: "Finance", label: `${formatMonth(w.lastMonth[0])} vs ${formatMonth(w.monthBefore[0])}`,
      text: `Expenses were ${eur(last.expense)} in ${formatMonth(w.lastMonth[0])} and ${eur(before.expense)} in ${formatMonth(w.monthBefore[0])}${diff === 0n ? ", the same amount" : `, ${eur(diff < 0n ? -diff : diff)} ${diff < 0n ? "lower" : "higher"}`}. Both months are complete.`,
      period: period(w.monthBefore[0], w.lastMonth[1]), source: "Finance ledger, expense entries in EUR"
    });
  }

  const allocations = snapshot.savings_allocations || [];
  for (const goal of (snapshot.savings_goals || []).filter((g) => !g.archived && g.currency === "EUR")) {
    const own = allocations.filter((r) => r.goalId === goal.id && ops.has(r.operationId) && ops.get(r.operationId).occurredOn <= today);
    if (!own.length) continue;
    const total = own.reduce((s, r) => s + BigInt(r.amountMinor), 0n);
    const month = own.filter((r) => { const d = ops.get(r.operationId).occurredOn; return d >= w.mtd[0] && d <= today; })
      .reduce((s, r) => s + BigInt(r.amountMinor), 0n);
    const emergency = resolveEmergencyFund(snapshot);
    const name = emergency && emergency.id === goal.id ? "Your emergency fund" : `Savings goal ${goal.name}`;
    const change = month === 0n ? "had no allocations this month" : month > 0n ? `increased by ${eur(month)} this month` : `went down by ${eur(-month)} this month`;
    observations.push({ id: `finance-goal-${goal.id}`, text: `${name} ${change}. It now holds ${eur(total)}.`, period: period(...w.mtd, "month to date"), source: `Savings allocations for ${goal.name}`, records: own.length });
  }
  if ((snapshot.ledger_transactions || []).some((r) => r.currency === "RON")) {
    observations.push({ id: "finance-ron", text: "Historical RON records are kept as they are and are not included in these EUR figures.", period: period(first, today), source: "Finance ledger" });
  }
  return { observations, comparisons };
}

function habitArea(snapshot, today, w) {
  const habits = (snapshot.habits || []).filter((h) => h.status !== "archived");
  const completions = snapshot.habit_completions || [];
  const observations = [];
  const comparisons = [];
  for (const habit of habits) {
    const byDate = indexCompletions(completions, habit.id);
    // A habit started within the window is measured from its start date, and the period says so.
    const from = maxIso(w.last30[0], habit.startDate);
    if (from > today) continue;
    const s = summarize(habit, byDate, from, today, today);
    if (!s.expected && !s.sessions) continue;
    // Days before the start were never scheduled, so "in the last 30 days" stays true; the period names the real start.
    const span = "in the last 30 days";
    const habitPeriod = from > w.last30[0] ? period(from, today, `last 30 days, counted from the habit's start on ${formatDay(from)}`) : period(...w.last30, "last 30 days");
    const source = `Consistency records for ${habit.name}`;
    const records = s.sessions + s.partial;
    if (isQuota(habit)) {
      const lastWeekEnd = addDays(weekStart(today), -1);
      const fourWeeksFrom = addDays(lastWeekEnd, -27);
      let text = `You recorded ${plural(s.sessions, "session")} of ${habit.name} ${span}, with a target of ${quotaPerWeek(habit)} per week.`;
      if (s.expected) text += ` Met so far: ${s.met} of ${s.expected} expected ${s.expected === 1 ? "session" : "sessions"}.`;
      if (habit.startDate <= fourWeeksFrom) {
        const four = summarize(habit, byDate, fourWeeksFrom, lastWeekEnd, today);
        text += ` Over the last 4 complete weeks that is ${(four.sessions / 4).toFixed(1).replace(/\.0$/, "")} per week.`;
      }
      observations.push({ id: `habit-${habit.id}`, text, period: habitPeriod, source, records });
    } else {
      const covered = daysBetween(from, today) + 1;
      const perWeek = s.met && covered >= 14 ? ` That is about ${(s.met / (covered / 7)).toFixed(1).replace(/\.0$/, "")} days per week.` : "";
      observations.push({
        id: `habit-${habit.id}`,
        text: `You completed ${habit.name} on ${s.met} of ${plural(s.expected, "scheduled day")} ${span}.${perWeek}`,
        period: habitPeriod, source, records
      });
    }
  }
  const settled = habits.filter((h) => h.startDate <= w.prev90[0]);
  if (settled.length) {
    const total = (range) => settled.reduce((n, h) => n + summarize(h, indexCompletions(completions, h.id), ...range, today).sessions, 0);
    const cur = total(w.last90);
    const prev = total(w.prev90);
    if (cur || prev) {
      comparisons.push({
        id: "habits-90", area: "Consistency", label: "Habit sessions, last 90 days vs previous 90 days",
        text: `${plural(cur, "session")} from ${formatRange(...w.last90)} and ${plural(prev, "session")} from ${formatRange(...w.prev90)}: ${compareWords(cur, prev, "sessions")}. Counts only the ${plural(settled.length, "habit")} that existed in both periods.`,
        period: period(w.prev90[0], today), source: "Consistency records"
      });
    }
  }
  return { observations, comparisons };
}

function countArea({ id, area, dates, noun: [one, many], source, w, today, month = true, thirty = false, year = true }) {
  const observations = [];
  const comparisons = [];
  if (!dates.length) return { observations, comparisons };
  const first = earliest(dates);
  const title = `${many[0].toUpperCase()}${many.slice(1)}`;
  const compare = (key, label, cur, prev) => {
    const n = countIn(dates, cur);
    const p = countIn(dates, prev);
    comparisons.push({ id: `${id}-${key}`, area, label: `${title}, ${label}`, text: `${n} from ${formatRange(...cur)}, ${p} from ${formatRange(...prev)}: ${compareWords(n, p, many)}.`, period: period(prev[0], today), source });
  };
  if (month) {
    observations.push({ id: `${id}-mtd`, text: `You recorded ${plural(countIn(dates, w.mtd), one, many)} this month.`, period: period(...w.mtd, "month to date"), source });
    if (first <= w.prevMtd[0] && w.mtdComparable) compare("mtd-vs-prev", "this month so far vs same days last month", w.mtd, w.prevMtd);
  }
  if (thirty) {
    observations.push({ id: `${id}-30`, text: `You recorded ${plural(countIn(dates, w.last30), one, many)} in the last 30 days.`, period: period(...w.last30, "last 30 days"), source });
    if (first <= w.prev30[0]) compare("30-vs-prev", "last 30 days vs previous 30 days", w.last30, w.prev30);
  }
  if (year && first <= w.prevYtd[0]) compare("ytd", "this year so far vs same dates last year", w.ytd, w.prevYtd);
  return { observations, comparisons };
}

function milestoneArea(snapshot, today, w) {
  const milestones = snapshot.milestones || [];
  const observations = [];
  const comparisons = [];
  if (!milestones.length) return { observations, comparisons };
  const done = milestones.filter((m) => m.status === "completed" && m.completedDate);
  const source = "Milestones";
  const ytd = countIn(done.map((m) => m.completedDate), w.ytd);
  observations.push({ id: "milestones-ytd", text: `You completed ${plural(ytd, "milestone")} this year.`, period: period(...w.ytd, "year to date"), source });
  const active = milestones.filter((m) => m.status === "in_progress" || m.status === "planned").length;
  const paused = milestones.filter((m) => m.status === "paused").length;
  observations.push({ id: "milestones-open", text: `${plural(active, "milestone")} ${active === 1 ? "is" : "are"} planned or in progress${paused ? `, and ${paused} ${paused === 1 ? "is" : "are"} paused` : ""}.`, period: period(today, today, "today"), source });
  const first = earliest(milestones.flatMap((m) => [m.startDate, m.completedDate]));
  if (first <= w.prevYtd[0]) {
    const p = countIn(done.map((m) => m.completedDate), w.prevYtd);
    comparisons.push({ id: "milestones-ytd-vs-prev", area: "Milestones", label: "Milestones completed, this year so far vs same dates last year", text: `${ytd} from ${formatRange(...w.ytd)}, ${p} from ${formatRange(...w.prevYtd)}: ${compareWords(ytd, p, "milestones")}.`, period: period(w.prevYtd[0], today), source });
  }
  return { observations, comparisons };
}

function weightArea(snapshot, today, w) {
  const weights = (snapshot.meta || []).filter((m) => m.id?.startsWith("weight:") && m.date >= w.last90[0] && m.date <= today && Number.isFinite(Number(m.kg)))
    .sort((a, b) => a.date.localeCompare(b.date));
  if (weights.length < 2) return { observations: [], comparisons: [] };
  const a = weights[0];
  const b = weights.at(-1);
  const diff = Math.round((Number(b.kg) - Number(a.kg)) * 10) / 10;
  return {
    observations: [{
      id: "weight-90",
      text: `Your recorded weight went from ${a.kg} kg on ${formatDay(a.date)} to ${b.kg} kg on ${formatDay(b.date)} (${diff > 0 ? "+" : ""}${diff} kg, ${plural(weights.length, "measurement")}).`,
      period: period(...w.last90, "last 90 days"), source: "Health weight records"
    }],
    comparisons: []
  };
}

function goalArea(snapshot, today) {
  const goals = (snapshot.meta || []).filter((m) => m.id?.startsWith("goal:"));
  if (!goals.length) return { observations: [], comparisons: [] };
  const completed = goals.filter((g) => g.status === "completed").length;
  return {
    observations: [{ id: "goals-count", text: `You have ${plural(goals.length - completed, "active personal goal")} and ${completed} completed.`, period: period(today, today, "today"), source: "Goal Center personal goals" }],
    comparisons: []
  };
}

/** Recent achievements: achievement entries and completed milestones from the last 90 days. */
export function recentAchievements(snapshot, today, limit = 5) {
  const since = addDays(today, -89);
  const fromJournal = (snapshot.journal || []).filter((e) => e.type === "achievement" && e.eventDate >= since && e.eventDate <= today)
    .map((e) => ({ kind: "journal", id: e.id, title: e.title, date: e.eventDate, detail: typeLabel(e.type) }));
  const fromMilestones = (snapshot.milestones || []).filter((m) => m.status === "completed" && m.completedDate >= since && m.completedDate <= today)
    .map((m) => ({ kind: "milestone", id: m.id, title: m.title, date: m.completedDate, detail: "Milestone completed" }));
  return [...fromJournal, ...fromMilestones].sort((a, b) => b.date.localeCompare(a.date)).slice(0, limit);
}

/**
 * Builds the Reality Check from a snapshot: finance stores, `meta`, `workout_sessions`,
 * `journal` (normalised entries), `habits`, `habit_completions` and `milestones`.
 */
export const METHODS = {
  finance: "Balances add every EUR ledger entry of active EUR accounts dated on or before the day shown, so future-dated entries are left out. Income and expenses add the EUR income and expense entries dated inside the period. RON records are neither converted nor included.",
  milestones: "Counts milestones by their status today, and completed milestones by the completion date you recorded.",
  habits: "Each habit is measured against its own schedule from the later of its start date and the start of the period. A scheduled day counts as expected once it has ended or was completed, so today never counts as missed. Paused, archived and not-yet-started days are never expected. Weekly habits are measured per Monday to Sunday week.",
  workouts: "Counts workout sessions marked completed, by their date.",
  journal: "Counts Progress Journal entries, including notes written before v6.0, by the date the event happened. Entries dated in the future are left out.",
  weight: "Compares the first and the latest weight recorded in the last 90 days. Needs at least two measurements.",
  goals: "Counts Goal Center personal goals by their status today."
};

export function buildRealityCheck(snapshot, today) {
  const w = windows(today);
  const areas = [];
  const comparisons = [];
  const add = (id, title, href, result) => {
    comparisons.push(...result.comparisons);
    if (result.observations.length) areas.push({ id, title, href, method: METHODS[id], observations: result.observations });
  };
  add("finance", "Financial development", "#/finance", financeArea(snapshot, today, w));
  add("milestones", "Milestones", "#/milestones", milestoneArea(snapshot, today, w));
  add("habits", "Habit consistency", "#/habits", habitArea(snapshot, today, w));
  add("workouts", "Workouts", "#/health", countArea({
    id: "workouts", area: "Workouts", noun: ["completed workout", "completed workouts"], source: "Health workout sessions marked completed", w, today,
    dates: (snapshot.workout_sessions || []).filter((s) => s.status === "completed").map((s) => s.date)
  }));
  add("journal", "Journal activity", "#/progress", countArea({
    id: "journal", area: "Journal", noun: ["journal entry", "journal entries"], source: "Progress Journal entries", w, today, month: false, thirty: true,
    dates: (snapshot.journal || []).map((e) => e.eventDate).filter((d) => d <= today)
  }));
  add("weight", "Health", "#/health", weightArea(snapshot, today, w));
  add("goals", "Personal goals", "#/goals", goalArea(snapshot, today));
  return { today, areas, comparisons, recent: recentAchievements(snapshot, today) };
}
