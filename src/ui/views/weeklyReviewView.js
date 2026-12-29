import { h, view } from "./shared.js";
import { load, between, goalTotal, remaining } from "../../finance/service.js";
import { formatAmount, BASE_CURRENCY } from "../../finance/money.js";
import { todayIso } from "../../core/locale.js";
import { loadJournalData, events } from "../../journal/journal.js";
import { all, save } from "../../health/records.js";
import { listReminders } from "../../reminders/reminders.js";
import { listTasks } from "../../tasks/tasks.js";
import { loadFood, totals } from "../../health/nutrition.js";
import { periodRange } from "../components/period.js";
import { present } from "../components/presentation.js";
import { toast } from "../components/overlay.js";
import { bindLive } from "../../core/live.js";
import { loadingState } from "../components/kit_signature.js";
import { readStores } from "../../progress/store.js";
import { goalTaskProgress } from "../../goals/personal.js";
import { fromLegacy, isLegacyJournal } from "../../progress/journal.js";
import { readRestoreId, withFormGuard } from "../../core/db/revision.js";

const row = (a, b) => h("div", { className: "row" }, h("span", { textContent: a }), h("strong", { textContent: b }));

/** A dated open task is missed only when its due date is before today, in the local timezone. */
export function isMissedTask(task, today) {
  return Boolean(task && !task.completed && task.dueDate && task.dueDate < today);
}

export function openDebtRows(debts, entries, remainingOf) {
  return (debts || []).filter((debt) => !debt.archived).map((debt) => ({
    name: debt.name,
    currency: debt.currency,
    remaining: remainingOf(entries, debt.id)
  }));
}
function deltaPct(curr, prev) {
  if (!prev) return curr ? "New (no prior)" : "No data";
  const pct = Math.round((Number(curr - prev) / Number(prev)) * 100);
  return `${pct >= 0 ? "+" : ""}${pct}%`;
}

export const weeklyReviewView = {
  id: "review", label: "Weekly Review", title: "Weekly Review — My Assistant",
  render() {
    const body = h("div", { className: "stack" }, loadingState("Preparing your weekly review…"));
    const draw = async () => {
      const [fin, jData, meta, reminders, tasks, food, mine, restoreId] = await Promise.all([load(), loadJournalData(), all("meta"), listReminders(), listTasks(), loadFood(),
        readStores(["habits", "habit_completions", "journal_entries", "milestones"]), readRestoreId()]);
      const now = new Date();
      const prevDate = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 7, 12);
      const [from, to] = periodRange("week", now);
      const [pFrom, pTo] = periodRange("week", prevDate);

      const fCurr = between(fin, from, to, BASE_CURRENCY);
      const fPrev = between(fin, pFrom, pTo, BASE_CURRENCY);
      const evs = events(jData, { from, to }).filter((e) => e.date >= from && e.date <= to);
      const prevEvs = events(jData, { from: pFrom, to: pTo }).filter((e) => e.date >= pFrom && e.date <= pTo);

      const workouts = evs.filter((e) => e.domain === "Workouts").length;
      const foodLogs = evs.filter((e) => e.domain === "Food").length;
      const activeDays = new Set(evs.map((e) => e.date)).size;
      const prevActiveDays = new Set(prevEvs.map((e) => e.date)).size;

      const goals = fin.savings_goals.filter((g) => g.currency === BASE_CURRENCY && !g.archived);
      const goalRows = goals.length
        ? goals.map((g) => row(g.name, `${formatAmount(goalTotal(fin.savings_allocations, g.id), BASE_CURRENCY)}${g.targetMinor ? ` / ${formatAmount(g.targetMinor, BASE_CURRENCY)}` : ""}`))
        : [h("p", { className: "kpi-sub", textContent: "No EUR savings goals configured yet." })];

      const weights = meta.filter((m) => m.id.startsWith("weight:") && m.date >= from && m.date <= to).sort((a, b) => a.date.localeCompare(b.date));
      const weightChange = weights.length >= 2 ? `${(weights.at(-1).kg - weights[0].kg).toFixed(1)} kg` : "Not enough measurements";
      const weekMeals = food.meal_logs.filter((l) => l.date >= from && l.date <= to);
      const weekKcal = Math.round(totals(weekMeals).kcal.value / 100);
      const weekReminders = reminders.filter((r) => r.date >= from && r.date <= to);
      const weekTasks = tasks.filter((t) => (t.dueDate || t.createdAt.slice(0, 10)) >= from && (t.dueDate || t.createdAt.slice(0, 10)) <= to);
      const completedTasks = weekTasks.filter((t) => t.completed).length;
      const today = todayIso();
      const missedTasks = weekTasks.filter((t) => isMissedTask(t, today)).length;
      const shopEvents = evs.filter((e) => e.domain === "Shopping");
      const openDebts = openDebtRows(fin.debts, fin.debt_entries, remaining);
      const eurDebtLeft = openDebts.filter((debt) => debt.currency === BASE_CURRENCY).reduce((sum, debt) => sum + debt.remaining, 0n);
      const historicalDebts = openDebts.filter((debt) => debt.currency !== BASE_CURRENCY);
      const inWeek = (d) => d >= from && d <= to;
      const habitDone = mine.habit_completions.filter((c) => inWeek(c.date)).length;
      const habitNames = new Set(mine.habit_completions.filter((c) => inWeek(c.date)).map((c) => c.habitId));
      const journalWeek = [...mine.journal_entries, ...meta.filter(isLegacyJournal).map(fromLegacy)].filter((e) => inWeek(String(e.eventDate)));
      const milestonesDone = mine.milestones.filter((m) => m.status === "completed" && inWeek(String(m.completedDate)));
      const personalGoals = meta.filter((m) => m.id.startsWith("goal:") && m.status !== "completed");
      const tasksDoneWeek = tasks.filter((t) => t.completed && t.completedAt && inWeek(new Date(t.completedAt).toLocaleDateString("en-CA"))).length;
      const progressRows = [
        row("Habit check-ins", `${habitDone} across ${habitNames.size} habit${habitNames.size === 1 ? "" : "s"}`),
        row("Journal entries", String(journalWeek.length)),
        row("Milestones completed", milestonesDone.length ? milestonesDone.map((m) => m.title).join(", ") : "None"),
        row("Tasks completed this week", String(tasksDoneWeek)),
        ...personalGoals.map((g) => {
          const p = goalTaskProgress(g.id, tasks);
          return row(`Goal · ${g.name}`, p.total ? `${p.done} of ${p.total} linked tasks done` : "No linked tasks");
        }),
        h("p", { className: "kpi-sub", textContent: "Counts come from your own records. A week without records shows as no data, not as failure." })
      ];
      const slides = [
        { title: "1. Your Week", render: () => [h("p", { className: "figure", textContent: `${evs.length} events` }), h("p", { className: "kpi-sub", textContent: `${from} to ${to} · ${activeDays} ${activeDays === 1 ? "day" : "days"} with records` })] },
        { title: "2. Finance", render: () => [
          row("Income", formatAmount(fCurr.income, BASE_CURRENCY)),
          row("Operating expenses", formatAmount(fCurr.expense, BASE_CURRENCY)),
          row("Debt repayments", formatAmount(fCurr.debtPaid, BASE_CURRENCY)),
          row("Adjustments", formatAmount(fCurr.adjustments, BASE_CURRENCY)),
          row("Savings allocated", formatAmount(fCurr.savingsAllocated, BASE_CURRENCY)),
          row("Net cash flow", formatAmount(fCurr.flow, BASE_CURRENCY)),
          row("Debts remaining", formatAmount(eurDebtLeft, BASE_CURRENCY)),
          ...historicalDebts.map((debt) => row(`${debt.name} remaining`, formatAmount(debt.remaining, debt.currency)))
        ] },
        { title: "3. Health", render: () => weights.length ? [...weights.map((w) => row(w.date, `${w.kg} kg`)), row("Change this week", weightChange)] : [h("p", { className: "empty-state", textContent: "No weight recorded this week." })] },
        { title: "4. Nutrition", render: () => [row("Meals logged", String(foodLogs)), row("Calories from logged meals", `${weekKcal} kcal`), h("p", { className: "kpi-sub", textContent: foodLogs ? "Recorded in Health food diary." : "No meals logged this week." })] },
        { title: "5. Fitness", render: () => [row("Completed workouts", String(workouts)), h("p", { className: "kpi-sub", textContent: workouts ? "Keep momentum steady." : "No completed workouts this week." })] },
        { title: "6. Goals", render: () => goalRows },
        { title: "Personal progress", render: () => progressRows },
        { title: "7. Activity", render: () => [row("Days with records", `${activeDays} of 7`), row("Events this week", String(evs.length)), h("p", { className: "kpi-sub", textContent: "Days without records are shown as no data, not as inactivity." })] },
        { title: "8. Shopping and Planning", render: () => [row("Shopping events", String(shopEvents.length)), row("Reminders dated this week", String(weekReminders.length)), row("Tasks dated this week", String(weekTasks.length)), row("Completed tasks", String(completedTasks)), row("Missed tasks", String(missedTasks))] },
        { title: "9. Comparison", render: () => [
          row("Recorded events", `${evs.length} vs ${prevEvs.length}`),
          row("EUR expenses vs previous week", `${formatAmount(fCurr.expense, BASE_CURRENCY)} vs ${formatAmount(fPrev.expense, BASE_CURRENCY)} (${deltaPct(fCurr.expense, fPrev.expense)})`),
          row("EUR net cash flow vs previous week", `${formatAmount(fCurr.flow, BASE_CURRENCY)} vs ${formatAmount(fPrev.flow, BASE_CURRENCY)}`),
          row("Active days vs previous week", `${activeDays} vs ${prevActiveDays}`)
        ] },
        { title: "10. Next Week", render: () => [
          h("p", { textContent: fCurr.flow < 0n ? "Review spending and remaining budgets before adding new commitments." : "Keep recording income, expenses, and allocations as they happen." }),
          h("p", { className: "kpi-sub", textContent: workouts === 0 ? "No workouts were recorded this week." : "Completed workouts are stored in Health." })
        ] }
      ].map((slide, i) => ({ ...slide, title: `${i + 1}. ${slide.title.replace(/^\d+\.\s*/, "")}` }));

      const archive = meta.filter((m) => m.id.startsWith("review:")).sort((a, b) => b.periodTo.localeCompare(a.periodTo));
      const snapshot = {
        id: `review:${from}:${to}`, periodFrom: from, periodTo: to, savedAt: new Date().toISOString(),
        incomeMinor: String(fCurr.income), expenseMinor: String(fCurr.expense), flowMinor: String(fCurr.flow),
        foodLogs, workouts, eventsCount: evs.length
      };

      body.replaceChildren(
        h("div", { className: "panel" },
          h("h2", { className: "panel__title", textContent: `Weekly Review · ${from} to ${to}` }),
          h("p", { className: "kpi-sub", textContent: `Explore all ${slides.length} sections in the interactive presentation or archive a snapshot. Figures use the same EUR calculations as Money.` }),
          h("div", { className: "row" },
            h("button", { type: "button", className: "btn btn--primary", textContent: `Open ${slides.length}-slide review`, onclick: () => present(`Weekly Review (${from} to ${to})`, slides) }),
            h("button", { type: "button", className: "btn", textContent: "Save snapshot", onclick: async () => {
              try { await withFormGuard(restoreId, () => save("meta", snapshot, archive.find((row) => row.id === snapshot.id))); toast("Snapshot saved."); await draw(); }
              catch (e) { toast(e.message, "error"); }
            } })
          )
        ),
        h("div", { className: "panel" },
          h("h2", { className: "section-heading", textContent: `Saved Archive (${archive.length})` }),
          ...(archive.length ? archive.map((a) => row(`${a.periodFrom} → ${a.periodTo}`, `${formatAmount(BigInt(a.flowMinor || 0), BASE_CURRENCY)} · ${a.workouts}w · ${a.foodLogs}f`))
            : [h("p", { className: "kpi-sub", textContent: "No saved snapshots yet." })])
        )
      );
    };
    draw().catch((e) => body.replaceChildren(h("p", { className: "warning", textContent: `Storage error: ${e.message}` })));
    bindLive(body, draw);
    return view("Weekly Review", body);
  }
};
