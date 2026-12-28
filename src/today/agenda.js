import { addDays, daysBetween } from "../progress/dates.js";
import { todayOverview } from "../progress/consistency.js";

const PRIORITY_RANK = { high: 0, normal: 1, low: 2 };

const byWhen = (a, b) =>
  (a.date || "9999").localeCompare(b.date || "9999") ||
  (a.time || "99:99").localeCompare(b.time || "99:99") ||
  (PRIORITY_RANK[a.priority] ?? 1) - (PRIORITY_RANK[b.priority] ?? 1) ||
  a.title.localeCompare(b.title);

export function taskItem(task, today) {
  const state = !task.dueDate ? "anytime" : task.dueDate < today ? "overdue" : task.dueDate === today ? "today" : "upcoming";
  return {
    key: `task:${task.id}`, kind: "task", id: task.id, title: task.title, date: task.dueDate || "", time: "",
    priority: task.priority || "normal", state, recurrence: task.recurrence || "none", goalId: task.goalId || "",
    done: Boolean(task.completed), href: "#/planning", record: task
  };
}

export function reminderItem(reminder, today, time) {
  let state = reminder.date < today ? "overdue" : reminder.date === today ? "today" : "upcoming";
  if (state === "today" && reminder.time && reminder.time <= time) state = "due";
  return {
    key: `reminder:${reminder.id}`, kind: "reminder", id: reminder.id, title: reminder.title, date: reminder.date, time: reminder.time || "",
    priority: reminder.priority || "normal", state, recurrence: reminder.recurrence || "none",
    done: Boolean(reminder.completed), href: "#/reminders", record: reminder
  };
}

/**
 * Everything that needs Robert today, from stored records only.
 * Overdue and today's tasks and reminders, habits still due, goal deadlines this week,
 * budgets at 80 % or more, and an overdue backup.
 */
export function buildAgenda({ today, time = "23:59", tasks = [], reminders = [], habits = [], completions = [], goals = [], budgets = [], backupAgeDays = null }) {
  const open = [
    ...tasks.filter((t) => !t.completed).map((t) => taskItem(t, today)),
    ...reminders.filter((r) => !r.completed && r.date).map((r) => reminderItem(r, today, time))
  ];
  const overdue = open.filter((i) => i.state === "overdue").sort(byWhen);
  const dueToday = open.filter((i) => i.state === "today" || i.state === "due").sort(byWhen);
  const week = addDays(today, 7);
  const upcoming = open.filter((i) => i.state === "upcoming" && i.date <= week).sort(byWhen);
  const anytime = open.filter((i) => i.state === "anytime").sort(byWhen);

  const overview = todayOverview(habits.filter((h) => h.status === "active"), completions, today);
  const habitItems = [
    ...overview.dueToday.map(({ habit, done, partial }) => ({
      key: `habit:${habit.id}`, kind: "habit", id: habit.id, title: habit.name, done, partial,
      detail: habit.reminderTime ? `Usually at ${habit.reminderTime}` : "Scheduled today", habit
    })),
    ...overview.weekly.filter((w) => w.done < w.target).map(({ habit, done, target }) => ({
      key: `habit:${habit.id}`, kind: "habit", id: habit.id, title: habit.name, done: false, weekly: true,
      detail: `${done} of ${target} this week`, habit
    }))
  ];

  const signals = [];
  for (const goal of goals) {
    if (goal.status === "completed" || !goal.deadline || goal.deadline > week) continue;
    const days = daysBetween(today, goal.deadline);
    signals.push({
      key: `goal:${goal.id}`, kind: "goal", id: goal.id, title: goal.name, href: "#/goals", tone: days < 0 ? "danger" : "warn",
      detail: days < 0 ? `Deadline passed ${-days} day${days === -1 ? "" : "s"} ago` : days === 0 ? "Deadline today" : `Deadline in ${days} day${days === 1 ? "" : "s"}`
    });
  }
  for (const budget of budgets) {
    if (!budget.limit || budget.share < 0.8) continue;
    signals.push({
      key: `budget:${budget.id}`, kind: "budget", id: budget.id, title: `${budget.name} budget`, href: "#/finance", tone: budget.share >= 1 ? "danger" : "warn",
      detail: budget.share >= 1 ? `Over budget: ${budget.spentText} of ${budget.limitText}` : `${Math.round(budget.share * 100)}% used: ${budget.spentText} of ${budget.limitText}`
    });
  }
  if (backupAgeDays == null || backupAgeDays >= 7) {
    signals.push({
      key: "backup", kind: "backup", id: "backup", title: "Back up your records", href: "#/settings", tone: "warn",
      detail: backupAgeDays == null ? "No backup recorded on this device yet" : `Last backup ${backupAgeDays} days ago`
    });
  }

  const habitsLeft = habitItems.filter((i) => !i.done).length;
  return {
    overdue, today: dueToday, upcoming, anytime, habits: habitItems, signals, overview,
    counts: {
      overdue: overdue.length,
      today: dueToday.length,
      habitsLeft,
      habitsDone: overview.dueToday.filter((d) => d.done).length,
      habitsDue: overview.dueToday.length,
      upcoming: upcoming.length,
      signals: signals.length,
      attention: overdue.length + dueToday.length + habitsLeft + signals.length
    }
  };
}

/** One plain sentence describing the day, built from the agenda counts. */
export function briefLine(agenda) {
  const c = agenda.counts;
  const parts = [];
  if (c.overdue) parts.push(`${c.overdue} overdue`);
  if (c.today) parts.push(`${c.today} due today`);
  if (c.habitsLeft) parts.push(`${c.habitsLeft} habit${c.habitsLeft === 1 ? "" : "s"} to do`);
  if (!parts.length && !c.signals) return c.upcoming ? `Nothing is due today. ${c.upcoming} item${c.upcoming === 1 ? "" : "s"} coming up this week.` : "Nothing is due today.";
  if (!parts.length) return `Nothing is due today, but ${c.signals} thing${c.signals === 1 ? "" : "s"} need${c.signals === 1 ? "s" : ""} a look.`;
  return `${parts.join(", ")}.`;
}
