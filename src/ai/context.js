import { load, balance, remaining, goalTotal } from "../finance/service.js";
import { formatAmount, CURRENCIES } from "../finance/money.js";
import { all } from "../health/records.js";
import { loadFood, totals } from "../health/nutrition.js";
import { listReminders, dueState } from "../reminders/reminders.js";
import { listTasks } from "../tasks/tasks.js";
import { todayIso, greetingForHour } from "../core/locale.js";

export async function buildContext({ route } = {}) {
  const today = todayIso();
  const now = new Date();
  const [fin, meta, food, reminders, tasks] = await Promise.all([load(), all("meta"), loadFood(), listReminders(), listTasks()]);
  const weights = meta.filter((m) => m.id.startsWith("weight:")).sort((a, b) => a.date.localeCompare(b.date));
  const goals = meta.filter((m) => m.id.startsWith("goal:") && m.status !== "completed");
  const dayKcal = Math.round(totals(food.meal_logs.filter((l) => l.date === today)).kcal.value / 100);
  const balances = CURRENCIES.flatMap(([currency]) => {
    const accounts = fin.accounts.filter((a) => a.currency === currency);
    if (!accounts.length) return [];
    return [`${currency} ${formatAmount(accounts.reduce((s, a) => s + balance(fin.ledger_transactions, a.id), 0n), currency)}`];
  });
  const debts = fin.debts.map((d) => `${d.name}: ${formatAmount(remaining(fin.debt_entries, d.id), d.currency)}`);
  const savings = fin.savings_goals.map((g) => `${g.name}: ${formatAmount(goalTotal(fin.savings_allocations, g.id), g.currency)}`);
  return {
    today,
    localTime: now.toLocaleTimeString("en-GB"),
    greeting: greetingForHour(now.getHours()),
    route: route || "dashboard",
    balances,
    debts,
    savings,
    latestWeight: weights.at(-1) ? `${weights.at(-1).kg} kg on ${weights.at(-1).date}` : "No weight recorded",
    caloriesToday: dayKcal,
    activeGoals: goals.map((g) => g.name),
    openReminders: reminders.filter((r) => !r.completed).slice(0, 8).map((r) => `${r.title} (${dueState(r)}, ${r.date})`),
    openTasks: tasks.filter((t) => !t.completed).slice(0, 8).map((t) => t.title)
  };
}

export function contextPrompt(ctx) {
  return [
    `Local date ${ctx.today}, time ${ctx.localTime}. ${ctx.greeting}.`,
    `Current screen: ${ctx.route}.`,
    `Balances: ${ctx.balances.join("; ") || "none"}.`,
    `Debts: ${ctx.debts.join("; ") || "none"}.`,
    `Savings: ${ctx.savings.join("; ") || "none"}.`,
    `Weight: ${ctx.latestWeight}. Calories today: ${ctx.caloriesToday}.`,
    `Active goals: ${ctx.activeGoals.join(", ") || "none"}.`,
    `Reminders: ${ctx.openReminders.join("; ") || "none"}.`,
    `Tasks: ${ctx.openTasks.join("; ") || "none"}.`,
    "Use only this recorded data. Do not invent missing amounts, dates, or history. Ask for missing essential details. Sensitive financial writes require confirmation."
  ].join("\n");
}
