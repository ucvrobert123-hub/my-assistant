import { listReminders, dueState } from "../reminders/reminders.js";
import { listTasks } from "../tasks/tasks.js";
import { all } from "../health/records.js";
import { todayIso } from "../core/locale.js";

const rank = { high: 0, normal: 1, low: 2 };

export async function buildDailyPlan(today = todayIso()) {
  const [reminders, tasks, meta] = await Promise.all([listReminders(), listTasks(), all("meta")]);
  const openReminders = reminders
    .filter((r) => !r.completed)
    .map((r) => ({ ...r, state: dueState(r, today) }))
    .filter((r) => r.state === "overdue" || r.state === "due" || r.state === "today" || r.date === today)
    .sort((a, b) => `${a.date}${a.time}`.localeCompare(`${b.date}${b.time}`));
  const openTasks = tasks
    .filter((t) => !t.completed)
    .sort((a, b) => (rank[a.priority] ?? 1) - (rank[b.priority] ?? 1) || (a.dueDate || "9999").localeCompare(b.dueDate || "9999"));
  const soon = new Date(`${today}T12:00:00`);
  soon.setDate(soon.getDate() + 7);
  const limit = soon.toLocaleDateString("en-CA");
  const goals = meta.filter((m) => m.id.startsWith("goal:") && m.status !== "completed" && m.deadline && m.deadline <= limit);
  const overdueTasks = openTasks.filter((t) => t.dueDate && t.dueDate < today);
  const todayTasks = openTasks.filter((t) => !t.dueDate || t.dueDate === today);
  const laterTasks = openTasks.filter((t) => t.dueDate && t.dueDate > today);
  return {
    today,
    reminders: openReminders,
    overdueTasks,
    todayTasks,
    laterTasks: laterTasks.slice(0, 8),
    goals,
    summary: [
      openReminders.length ? `${openReminders.length} reminder${openReminders.length === 1 ? "" : "s"} ${openReminders.length === 1 ? "needs" : "need"} attention` : "No reminders due today",
      overdueTasks.length ? `${overdueTasks.length} overdue task${overdueTasks.length === 1 ? "" : "s"}` : null,
      todayTasks.length ? `${todayTasks.length} task${todayTasks.length === 1 ? "" : "s"} for today` : "No tasks dated today",
      goals.length ? `${goals.length} goal deadline${goals.length === 1 ? "" : "s"} this week` : null
    ].filter(Boolean)
  };
}
