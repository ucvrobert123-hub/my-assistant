import { run } from "../core/db/client.js";
import { spent } from "../finance/service.js";
import { pushNotification, showBrowserNotification } from "../notifications/center.js";
import { occurrences } from "../calendar/events.js";
import { todayIso } from "../core/locale.js";
import { countdownNotices } from "../planning/countdown.js";
import { isActiveOn, isScheduled, isQuota, quotaPerWeek } from "../progress/consistency.js";
import { weekStart } from "../progress/dates.js";
import { readStores } from "../progress/store.js";
import { on, onRemoteChange } from "../core/events.js";

const DEFAULTS = {
  reminderDue: true,
  budgetWarning: true,
  goalDeadline: true,
  taskDue: true,
  weeklyReview: true,
  habitReminder: true,
  eventDue: true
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
  const meta = await readStores(["meta"]).then((d) => d.meta);
  return rulesFrom(meta);
}

const rulesFrom = (meta) => ({ ...DEFAULTS, ...(meta.find((m) => m.id === "rules:config") || {}) });

// Finance rows are the largest read the check needs. They are kept between checks and
// dropped whenever this tab or another tab changes any record.
let financeCache = null;
const dropCache = () => { financeCache = null; };
on("*", (payload) => { if (!String(payload.type || "").startsWith("notification.")) dropCache(); });
onRemoteChange(dropCache);

function financeRows() {
  financeCache ??= readStores(["operations", "ledger_transactions", "categories"]).catch((e) => { financeCache = null; throw e; });
  return financeCache;
}

/** Completions dated in [from, to], read through the date index instead of the whole store. */
function completionsBetween(from, to) {
  return run(["habit_completions"], "readonly", (tx, done, fail) => {
    const req = tx.objectStore("habit_completions").index("by_date").getAll(IDBKeyRange.bound(from, to));
    req.onsuccess = () => done(req.result || []);
    req.onerror = () => fail(req.error);
  });
}

async function evaluateOnce() {
  const today = todayIso();
  const hour = new Date().getHours();
  const created = [];
  const { meta, reminders, tasks, budgets, notifications, habits } = await readStores(["meta", "reminders", "tasks", "budgets", "notifications", "habits"]);
  const rules = rulesFrom(meta);
  const known = new Set(notifications.map((n) => n.id));

  const announce = async (spec) => {
    if (known.has(spec.id)) return;
    known.add(spec.id);
    const note = await pushNotification(spec);
    created.push(note);
    await showBrowserNotification(note.title, note.body, note.href, note.id);
  };

  if (rules.reminderDue !== false) {
    for (const reminder of reminders) {
      if (reminder.completed || !reminder.date) continue;
      for (const notice of countdownNotices({ id: reminder.id, title: reminder.title, dueDate: reminder.date, today, hour, href: "#/reminders", kind: "reminder" })) {
        await announce({ ...notice, type: "reminder" });
      }
    }
  }

  if (rules.budgetWarning !== false) {
    const month = today.slice(0, 7);
    const live = budgets.filter((b) => b.period === month && !b.archived);
    if (live.length) {
      const fin = await financeRows();
      for (const budget of live) {
        const used = spent(fin, budget);
        if (used * 100n < BigInt(budget.amountMinor) * 80n) continue;
        const category = fin.categories.find((c) => c.id === budget.categoryId)?.name || "Category";
        await announce({
          id: `notif:budget:${budget.id}:${month}:${used >= BigInt(budget.amountMinor) ? "over" : "warn"}`,
          type: "budget",
          title: used >= BigInt(budget.amountMinor) ? `Budget reached: ${category}` : `Budget warning: ${category}`,
          body: `${month} spending is at or above 80% of the planned amount.`,
          href: "#/finance"
        });
      }
    }
  }

  if (rules.goalDeadline !== false) {
    const soon = new Date();
    soon.setDate(soon.getDate() + 7);
    const limit = soon.toLocaleDateString("en-CA");
    for (const goal of meta.filter((m) => m.id.startsWith("goal:") && m.status !== "completed" && m.deadline)) {
      if (goal.deadline > limit) continue;
      await announce({ id: `notif:goal:${goal.id}:${goal.deadline}`, type: "goal", title: `Goal deadline: ${goal.name}`, body: `Deadline ${goal.deadline}`, href: "#/goals" });
    }
  }

  if (rules.taskDue !== false) {
    for (const task of tasks) {
      if (task.completed || !task.dueDate) continue;
      for (const notice of countdownNotices({ id: task.id, title: task.title, dueDate: task.dueDate, today, hour, href: "#/planning", kind: "task" })) {
        await announce({ ...notice, type: "task" });
      }
    }
  }

  if (rules.habitReminder !== false) {
    const now = new Date().toTimeString().slice(0, 5);
    const timed = habits.filter((h) => h.status === "active" && h.reminderTime && now >= h.reminderTime);
    if (timed.length) {
      const completions = await completionsBetween(weekStart(today), today);
      for (const habit of habitReminderCandidates(timed, completions, today, now)) {
        await announce({
          id: `notif:habit:${habit.id}:${today}`,
          type: "habit",
          title: `Scheduled today: ${habit.name}`,
          body: "Mark it in Consistency when it is done. A rest day is fine too.",
          href: "#/habits"
        });
      }
    }
  }

  if (rules.eventDue !== false) {
    const time = new Date().toTimeString().slice(0, 5);
    for (const event of meta.filter((row) => row.id.startsWith("event:") && !row.cancelled)) {
      if (!occurrences(event, today, today).length) continue;
      if (event.start && time < event.start) continue;
      await announce({
        id: `notif:event:${event.id}:${today}`,
        type: "event",
        title: event.title,
        body: event.start ? `Today at ${event.start}` : "Today",
        href: "#/calendar"
      });
    }
  }

  if (rules.weeklyReview !== false && new Date(`${today}T12:00:00`).getDay() === 0) {
    await announce({ id: `notif:review:${today}`, type: "review", title: "Weekly review is ready", body: "Open Weekly Review to inspect this week's stored records.", href: "#/review" });
  }

  return created;
}

let running = null;
let again = false;

/**
 * Checks every enabled rule once. Calls that arrive while a check runs share it and
 * trigger one more pass afterwards, so a burst of writes never stacks overlapping checks.
 */
export function evaluateRules() {
  if (running) { again = true; return running; }
  running = (async () => {
    let created = [];
    try {
      do { again = false; created = await evaluateOnce(); } while (again);
      return created;
    } finally {
      running = null;
    }
  })();
  return running;
}
