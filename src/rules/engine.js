import { all } from "../health/records.js";
import { load, spent } from "../finance/service.js";
import { listReminders } from "../reminders/reminders.js";
import { listTasks } from "../tasks/tasks.js";
import { pushNotification, showBrowserNotification } from "../notifications/center.js";
import { todayIso } from "../core/locale.js";
import { countdownNotices } from "../planning/countdown.js";
import { loadHabitData } from "../progress/habits.js";
import { isActiveOn, isScheduled, isQuota, quotaPerWeek } from "../progress/consistency.js";
import { weekStart } from "../progress/dates.js";

const DEFAULTS = {
  reminderDue: true,
  budgetWarning: true,
  goalDeadline: true,
  taskDue: true,
  weeklyReview: true,
  habitReminder: true
};

/** Habits with a reminder time that is scheduled today, has passed, and is not yet recorded. */
export function habitReminderCandidates(habits, completions, today, now) {
  const week = weekStart(today);
  return habits.filter((habit) => {
    if (habit.status !== "active" || !habit.reminderTime || now < habit.reminderTime || !isActiveOn(habit, today)) return false;
    const own = completions.filter((c) => c.habitId === habit.id);
    if (own.some((c) => c.date === today)) return false;
    if (isQuota(habit)) return own.filter((c) => c.status === "done" && c.date >= week && c.date <= today).length < quotaPerWeek(habit);
    return isScheduled(habit, today);
  });
}

export async function loadRules() {
  const meta = await all("meta");
  return { ...DEFAULTS, ...(meta.find((m) => m.id === "rules:config") || {}) };
}

async function announce(spec, created) {
  const before = (await all("notifications")).some((n) => n.id === spec.id);
  const note = await pushNotification(spec);
  created.push(note);
  if (!before) showBrowserNotification(note.title, note.body);
}

export async function evaluateRules() {
  const rules = await loadRules();
  const today = todayIso();
  const hour = new Date().getHours();
  const created = [];

  if (rules.reminderDue !== false) {
    for (const reminder of await listReminders()) {
      if (reminder.completed || !reminder.date) continue;
      for (const notice of countdownNotices({
        id: reminder.id, title: reminder.title, dueDate: reminder.date, today, hour,
        href: "#/reminders", kind: "reminder"
      })) {
        await announce({ ...notice, type: "reminder" }, created);
      }
    }
  }

  if (rules.budgetWarning !== false) {
    const fin = await load();
    const month = today.slice(0, 7);
    for (const budget of fin.budgets.filter((b) => b.period === month && !b.archived)) {
      const used = spent(fin, budget);
      if (used * 100n < BigInt(budget.amountMinor) * 80n) continue;
      const category = fin.categories.find((c) => c.id === budget.categoryId)?.name || "Category";
      await announce({
        id: `notif:budget:${budget.id}:${month}:${used >= BigInt(budget.amountMinor) ? "over" : "warn"}`,
        type: "budget",
        title: used >= BigInt(budget.amountMinor) ? `Budget reached: ${category}` : `Budget warning: ${category}`,
        body: `${month} spending is at or above 80% of the planned amount.`,
        href: "#/finance"
      }, created);
    }
  }

  if (rules.goalDeadline !== false) {
    const soon = new Date();
    soon.setDate(soon.getDate() + 7);
    const limit = soon.toLocaleDateString("en-CA");
    for (const goal of (await all("meta")).filter((m) => m.id.startsWith("goal:") && m.status !== "completed" && m.deadline)) {
      if (goal.deadline > limit) continue;
      await announce({
        id: `notif:goal:${goal.id}:${goal.deadline}`,
        type: "goal",
        title: `Goal deadline: ${goal.name}`,
        body: `Deadline ${goal.deadline}`,
        href: "#/goals"
      }, created);
    }
  }

  if (rules.taskDue !== false) {
    for (const task of await listTasks()) {
      if (task.completed || !task.dueDate) continue;
      for (const notice of countdownNotices({
        id: task.id, title: task.title, dueDate: task.dueDate, today, hour,
        href: "#/planning", kind: "task"
      })) {
        await announce({ ...notice, type: "task" }, created);
      }
    }
  }

  if (rules.habitReminder !== false) {
    const now = new Date().toTimeString().slice(0, 5);
    const { habits, completions } = await loadHabitData();
    for (const habit of habitReminderCandidates(habits, completions, today, now)) {
      await announce({
        id: `notif:habit:${habit.id}:${today}`,
        type: "habit",
        title: `Scheduled today: ${habit.name}`,
        body: "Mark it in Consistency when it is done. A rest day is fine too.",
        href: "#/habits"
      }, created);
    }
  }

  if (rules.weeklyReview !== false && new Date(`${today}T12:00:00`).getDay() === 0) {
    await announce({
      id: `notif:review:${today}`,
      type: "review",
      title: "Weekly review is ready",
      body: "Open Weekly Review to inspect this week's stored records.",
      href: "#/review"
    }, created);
  }

  return created;
}
