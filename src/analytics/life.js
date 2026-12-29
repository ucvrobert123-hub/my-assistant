import { between } from "../finance/service.js";
import { BASE_CURRENCY, formatAmount } from "../finance/money.js";
import { addDays, isoDateOf } from "../progress/dates.js";
import { fromLegacy, isLegacyJournal } from "../progress/journal.js";

/*
 * Life Analytics counts records that are already stored. It does not score the person
 * and it does not fill gaps. A sentence is emitted only when its numbers come from data.
 */

const inPeriod = (date, from, to) => Boolean(date) && date >= from && date <= to;

export function periodBounds(today, days) {
  return { from: addDays(today, 1 - days), to: today };
}

/** Date a savings movement from its operation, then from any stored timestamp. Older backups have no `createdAt` on the allocation. */
export function allocationDate(row, operations) {
  const op = (operations || []).find((item) => item.id === row.operationId);
  return op?.occurredOn || isoDateOf(row.createdAt) || isoDateOf(op?.createdAt) || String(row.createdAt || "").slice(0, 10) || "";
}

export function lifeReport(data, today, days) {
  const { from, to } = periodBounds(today, days);
  const tasksDone = (data.tasks || []).filter((t) => t.completed && inPeriod(isoDateOf(t.completedAt) || String(t.completedAt || "").slice(0, 10), from, to));
  const workouts = (data.workout_sessions || []).filter((s) => s.status === "completed" && inPeriod(s.date, from, to));
  const habitMarks = (data.habit_completions || []).filter((c) => c.status === "done" && inPeriod(c.date, from, to));
  const journalRows = [
    ...(data.journal_entries || []),
    ...(data.meta || []).filter(isLegacyJournal).map(fromLegacy)
  ];
  const journal = journalRows.filter((e) => inPeriod(e.eventDate, from, to));
  const milestones = (data.milestones || []).filter((m) => m.status === "completed" && inPeriod(m.completedDate, from, to));
  const money = between(data, from, to, BASE_CURRENCY);
  const saved = (data.savings_allocations || []).filter((row) => row.currency === BASE_CURRENCY && inPeriod(allocationDate(row, data.operations), from, to))
    .reduce((sum, row) => sum + BigInt(row.amountMinor), 0n);
  const weights = (data.meta || []).filter((row) => row.id.startsWith("weight:") && inPeriod(row.date, from, to)).sort((a, b) => a.date.localeCompare(b.date));
  const events = (data.meta || []).filter((row) => row.id.startsWith("event:") && !row.cancelled);
  const activeGoals = (data.meta || []).filter((row) => row.id.startsWith("goal:") && row.status !== "completed");
  const doneGoals = (data.meta || []).filter((row) => row.id.startsWith("goal:") && row.status === "completed");

  const sentences = [];
  const bits = [];
  if (tasksDone.length) bits.push(`finished ${tasksDone.length} task${tasksDone.length === 1 ? "" : "s"}`);
  if (workouts.length) bits.push(`recorded ${workouts.length} workout${workouts.length === 1 ? "" : "s"}`);
  if (saved > 0n) bits.push(`moved ${formatAmount(saved, BASE_CURRENCY)} into savings`);
  if (bits.length) sentences.push(`In the last ${days} days you ${bits.join(", ")}.`);
  else sentences.push(`In the last ${days} days there are no finished tasks, workouts, or savings movements to count.`);

  if (money.income || money.expense) {
    sentences.push(`Recorded income was ${formatAmount(money.income, BASE_CURRENCY)} and recorded spending was ${formatAmount(money.expense, BASE_CURRENCY)}. These are ledger totals, not estimates.`);
  }
  if (habitMarks.length) sentences.push(`Habits were marked done ${habitMarks.length} time${habitMarks.length === 1 ? "" : "s"}.`);
  if (journal.length) sentences.push(`The journal has ${journal.length} entr${journal.length === 1 ? "y" : "ies"} in this period.`);
  if (milestones.length) sentences.push(`${milestones.length} milestone${milestones.length === 1 ? "" : "s"} reached.`);
  if (weights.length >= 2) {
    const change = (weights.at(-1).kg - weights[0].kg).toFixed(1);
    sentences.push(`Weight went from ${weights[0].kg} kg on ${weights[0].date} to ${weights.at(-1).kg} kg on ${weights.at(-1).date} (${change > 0 ? "+" : ""}${change} kg).`);
  } else if (weights.length === 1) {
    sentences.push(`One weight was recorded: ${weights[0].kg} kg on ${weights[0].date}.`);
  }

  return {
    from, to, days,
    counts: {
      tasksDone: tasksDone.length,
      workouts: workouts.length,
      habitMarks: habitMarks.length,
      journal: journal.length,
      milestones: milestones.length,
      events: events.length,
      activeGoals: activeGoals.length,
      doneGoals: doneGoals.length
    },
    money, saved, sentences
  };
}
