import { h, view } from "./shared.js";
import { load, between, goalTotal } from "../../finance/service.js";
import { formatAmount, BASE_CURRENCY, CURRENCIES } from "../../finance/money.js";
import { loadJournalData, events } from "../../journal/journal.js";
import { all, save } from "../../health/records.js";
import { listReminders } from "../../reminders/reminders.js";
import { listTasks } from "../../tasks/tasks.js";
import { loadFood, totals } from "../../health/nutrition.js";
import { periodRange } from "../components/period.js";
import { present } from "../components/presentation.js";
import { toast } from "../components/overlay.js";

const row = (a, b) => h("div", { className: "row" }, h("span", { textContent: a }), h("strong", { textContent: b }));
function deltaPct(curr, prev) {
  if (!prev) return curr ? "New (no prior)" : "No data";
  const pct = Math.round((Number(curr - prev) / Number(prev)) * 100);
  return `${pct >= 0 ? "+" : ""}${pct}%`;
}

export const weeklyReviewView = {
  id: "review", label: "Weekly Review", title: "Weekly Review — My Assistant",
  render() {
    const body = h("div", { className: "stack" }, h("p", { textContent: "Preparing your weekly review…" }));
    const draw = async () => {
      const [fin, jData, meta, reminders, tasks, food] = await Promise.all([load(), loadJournalData(), all("meta"), listReminders(), listTasks(), loadFood()]);
      const now = new Date();
      const prevDate = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 7, 12);
      const [from, to] = periodRange("week", now);
      const [pFrom, pTo] = periodRange("week", prevDate);

      const fCurr = between(fin, from, to, BASE_CURRENCY);
      const fPrev = between(fin, pFrom, pTo, BASE_CURRENCY);
      const allEvs = events(jData);
      const evs = allEvs.filter((e) => e.date >= from && e.date <= to);
      const prevEvs = allEvs.filter((e) => e.date >= pFrom && e.date <= pTo);

      const workouts = evs.filter((e) => e.domain === "Workouts").length;
      const prevWorkouts = prevEvs.filter((e) => e.domain === "Workouts").length;
      const foodLogs = evs.filter((e) => e.domain === "Food").length;
      const prevFoodLogs = prevEvs.filter((e) => e.domain === "Food").length;
      const activeDays = new Set(evs.map((e) => e.date)).size;
      const prevActiveDays = new Set(prevEvs.map((e) => e.date)).size;

      const goals = fin.savings_goals.filter((g) => g.currency === BASE_CURRENCY);
      const goalRows = goals.length
        ? goals.map((g) => row(g.name, `${formatAmount(goalTotal(fin.savings_allocations, g.id), BASE_CURRENCY)}${g.targetMinor ? ` / ${formatAmount(g.targetMinor, BASE_CURRENCY)}` : ""}`))
        : [h("p", { className: "kpi-sub", textContent: "No EUR savings goals configured yet." })];

      const weights = meta.filter((m) => m.id.startsWith("weight:") && m.date >= from && m.date <= to);
      const weekMeals = food.meal_logs.filter((l) => l.date >= from && l.date <= to);
      const weekKcal = Math.round(totals(weekMeals).kcal.value / 100);
      const weekReminders = reminders.filter((r) => r.date >= from && r.date <= to);
      const weekTasks = tasks.filter((t) => (t.dueDate || t.createdAt.slice(0, 10)) >= from && (t.dueDate || t.createdAt.slice(0, 10)) <= to);
      const shopEvents = evs.filter((e) => e.domain === "Shopping");
      const slides = [
        { title: "1. Your Week", render: () => [h("p", { className: "figure", textContent: `${evs.length} events` }), h("p", { className: "kpi-sub", textContent: `${from} to ${to} · ${activeDays} days with records` })] },
        { title: "2. Finance", render: () => CURRENCIES.flatMap(([currency]) => {
          const cur = between(fin, from, to, currency);
          return [row(`Income ${currency}`, formatAmount(cur.income, currency)), row(`Expenses ${currency}`, formatAmount(cur.expense, currency)), row(`Net flow ${currency}`, formatAmount(cur.flow, currency))];
        }) },
        { title: "3. Health", render: () => weights.length ? weights.map((w) => row(w.date, `${w.kg} kg`)) : [h("p", { className: "empty-state", textContent: "No weight recorded this week." })] },
        { title: "4. Nutrition", render: () => [row("Meals logged", String(foodLogs)), row("Calories from logged meals", `${weekKcal} kcal`), h("p", { className: "kpi-sub", textContent: foodLogs ? "Recorded in Health food diary." : "No meals logged this week." })] },
        { title: "5. Fitness", render: () => [row("Completed workouts", String(workouts)), h("p", { className: "kpi-sub", textContent: workouts ? "Keep momentum steady." : "No completed workouts this week." })] },
        { title: "6. Goals", render: () => goalRows },
        { title: "7. Activity", render: () => [row("Days with records", `${activeDays} of 7`), row("Events this week", String(evs.length)), h("p", { className: "kpi-sub", textContent: "Days without records are shown as no data, not as inactivity." })] },
        { title: "8. Shopping and Planning", render: () => [row("Shopping events", String(shopEvents.length)), row("Reminders dated this week", String(weekReminders.length)), row("Tasks dated this week", String(weekTasks.length))] },
        { title: "9. Comparison", render: () => [
          row("Recorded events", `${evs.length} vs ${prevEvs.length}`),
          row("EUR expenses vs prev week", `${formatAmount(fCurr.expense, BASE_CURRENCY)} vs ${formatAmount(fPrev.expense, BASE_CURRENCY)} (${deltaPct(fCurr.expense, fPrev.expense)})`),
          ...CURRENCIES.filter(([currency]) => currency !== BASE_CURRENCY).map(([currency]) => {
            const cur = between(fin, from, to, currency);
            const prev = between(fin, pFrom, pTo, currency);
            return row(`${currency} expenses vs prev week`, `${formatAmount(cur.expense, currency)} vs ${formatAmount(prev.expense, currency)} (${deltaPct(cur.expense, prev.expense)})`);
          }),
          row("Active days vs prev week", `${activeDays} vs ${prevActiveDays}`)
        ] },
        { title: "10. Next Week", render: () => [
          h("p", { textContent: fCurr.flow < 0n ? "Prioritize expense control and review monthly budgets." : "Maintain positive cash flow and allocate surplus to goals." }),
          h("p", { className: "kpi-sub", textContent: workouts === 0 ? "Schedule at least one workout session." : "Repeat your strongest workout program." })
        ] }
      ];

      const archive = meta.filter((m) => m.id.startsWith("review:")).sort((a, b) => b.periodTo.localeCompare(a.periodTo));
      const snapshot = {
        id: `review:${from}:${to}`, periodFrom: from, periodTo: to, savedAt: new Date().toISOString(),
        incomeMinor: String(fCurr.income), expenseMinor: String(fCurr.expense), flowMinor: String(fCurr.flow),
        foodLogs, workouts, eventsCount: evs.length
      };

      body.replaceChildren(
        h("div", { className: "panel" },
          h("h2", { className: "panel__title", textContent: `Weekly Review · ${from} to ${to}` }),
          h("p", { className: "kpi-sub", textContent: "Explore all 10 sections in the interactive presentation or archive a snapshot." }),
          h("div", { className: "row" },
            h("button", { type: "button", className: "btn btn--primary", textContent: "Open 10-Slide Review", onclick: () => present(`Weekly Review (${from} to ${to})`, slides) }),
            h("button", { type: "button", className: "btn", textContent: "Save snapshot", onclick: async () => {
              try { await save("meta", snapshot); toast("Snapshot saved."); await draw(); }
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
    return view("Weekly Review", body);
  }
};
