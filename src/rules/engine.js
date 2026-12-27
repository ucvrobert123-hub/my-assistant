import { all } from "../health/records.js";
import { load, spent } from "../finance/service.js";
import { listReminders, dueState } from "../reminders/reminders.js";
import { listTasks } from "../tasks/tasks.js";
import { pushNotification, showBrowserNotification } from "../notifications/center.js";
import { todayIso } from "../core/locale.js";

const DEFAULTS = {
  reminderDue: true,
  budgetWarning: true,
  goalDeadline: true,
  taskDue: true,
  weeklyReview: true
};

export async function loadRules() {
  const meta = await all("meta");
  return { ...DEFAULTS, ...(meta.find((m) => m.id === "rules:config") || {}) };
}

export async function evaluateRules() {
  const rules = await loadRules();
  const today = todayIso();
  const created = [];

  if (rules.reminderDue !== false) {
    for (const reminder of await listReminders()) {
      const state = dueState(reminder, today);
      if (state !== "due" && state !== "overdue" && state !== "today") continue;
      const note = await pushNotification({
        id: `notif:reminder:${reminder.id}:${reminder.date}:${state}`,
        type: "reminder",
        title: state === "overdue" ? `Overdue: ${reminder.title}` : `Reminder: ${reminder.title}`,
        body: [reminder.date, reminder.time, reminder.category].filter(Boolean).join(" · "),
        href: "#/reminders"
      });
      created.push(note);
      showBrowserNotification(note.title, note.body);
    }
  }

  if (rules.budgetWarning !== false) {
    const fin = await load();
    const month = today.slice(0, 7);
    for (const budget of fin.budgets.filter((b) => b.period === month && !b.archived)) {
      const used = spent(fin, budget);
      if (used * 100n < BigInt(budget.amountMinor) * 80n) continue;
      const category = fin.categories.find((c) => c.id === budget.categoryId)?.name || "Category";
      const note = await pushNotification({
        id: `notif:budget:${budget.id}:${month}:${used >= BigInt(budget.amountMinor) ? "over" : "warn"}`,
        type: "budget",
        title: used >= BigInt(budget.amountMinor) ? `Budget reached: ${category}` : `Budget warning: ${category}`,
        body: `${month} spending is at or above 80% of the planned amount.`,
        href: "#/finance"
      });
      created.push(note);
    }
  }

  if (rules.goalDeadline !== false) {
    const soon = new Date();
    soon.setDate(soon.getDate() + 7);
    const limit = soon.toLocaleDateString("en-CA");
    for (const goal of (await all("meta")).filter((m) => m.id.startsWith("goal:") && m.status !== "completed" && m.deadline)) {
      if (goal.deadline > limit) continue;
      created.push(await pushNotification({
        id: `notif:goal:${goal.id}:${goal.deadline}`,
        type: "goal",
        title: `Goal deadline: ${goal.name}`,
        body: `Deadline ${goal.deadline}`,
        href: "#/goals"
      }));
    }
  }

  if (rules.taskDue !== false) {
    for (const task of await listTasks()) {
      if (task.completed || !task.dueDate) continue;
      if (task.dueDate > today) continue;
      const state = task.dueDate < today ? "overdue" : "due";
      created.push(await pushNotification({
        id: `notif:task:${task.id}:${task.dueDate}:${state}`,
        type: "task",
        title: state === "overdue" ? `Overdue task: ${task.title}` : `Task due: ${task.title}`,
        body: task.dueDate,
        href: "#/planning"
      }));
    }
  }

  if (rules.weeklyReview !== false && new Date(`${today}T12:00:00`).getDay() === 0) {
    created.push(await pushNotification({
      id: `notif:review:${today}`,
      type: "review",
      title: "Weekly review is ready",
      body: "Open Weekly Review to inspect this week's stored records.",
      href: "#/review"
    }));
  }

  return created;
}
