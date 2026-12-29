import { loadJournalData } from "../journal/journal.js";
import { listReminders, createReminder } from "../reminders/reminders.js";
import { listTasks, listRoutines, createTask, TASK_RECURRENCE } from "../tasks/tasks.js";
import { all } from "../health/records.js";
import { formSheet, input, select } from "../ui/components/forms.js";
import { createList } from "../shopping/lists.js";
import { persistList } from "../ui/views/shoppingView.js";
import { load, remaining } from "../finance/service.js";
import { formatAmount } from "../finance/money.js";
import { todayIso } from "../core/locale.js";
import { savePersonalGoal } from "../goals/personal.js";
import { h } from "../ui/views/shared.js";
import { openSearchRecord } from "../search/records.js";
import { setThemePreference } from "../core/theme.js";
import { readStores, foldText, matchesWords } from "../progress/store.js";
import { listMeasures } from "../health/measures.js";
import { fromLegacy, isLegacyJournal, typeLabel } from "../progress/journal.js";
import { frequencyLabel } from "../progress/habits.js";
import { categoryLabel, statusLabel } from "../progress/milestones.js";
import { formatDay } from "../progress/dates.js";

export async function openProgressForm(kind) {
  const { loadSnapshot } = await import("../progress/snapshot.js");
  const snapshot = await loadSnapshot();
  if (kind === "journal") {
    const { openEntryForm } = await import("../ui/views/progressJournalView.js");
    openEntryForm(snapshot, null, { onSaved: () => { location.hash = "#/progress"; } });
  } else if (kind === "habit") {
    const { openHabitForm } = await import("../ui/views/habitsView.js");
    openHabitForm(null, { onSaved: () => { location.hash = "#/habits"; } });
  } else {
    const { openMilestoneForm } = await import("../ui/views/milestonesView.js");
    openMilestoneForm(snapshot, null, { onSaved: () => { location.hash = "#/milestones"; } });
  }
}

const openMoneyForm = async (type) => (await import("../ui/shell.js")).openMoneyForm(type);
const createExpense = () => openMoneyForm("expense");

function createTaskForm() {
  formSheet("Add task", [
    input("title", "Task"),
    h("input", { type: "date", name: "dueDate", className: "field", ariaLabel: "Due date, optional", value: todayIso() }),
    select("priority", "Priority", [["normal", "Normal"], ["high", "High"], ["low", "Low"]]),
    select("recurrence", "Repeats", TASK_RECURRENCE)
  ], createTask, () => { location.hash = "#/planning"; });
}

function createReminderForm() {
  formSheet("Add reminder", [
    input("title", "Title"),
    h("input", { type: "date", name: "date", className: "field", ariaLabel: "Date", value: todayIso() }),
    h("input", { type: "time", name: "time", className: "field", ariaLabel: "Time" }),
    select("recurrence", "Recurrence", [["none", "One-time"], ["daily", "Daily"], ["weekly", "Weekly"], ["monthly", "Monthly"]])
  ], createReminder, () => { location.hash = "#/reminders"; });
}

export const COMMANDS = [
  { id: "nav.dashboard", label: "Open Today", keywords: "today dashboard home agenda", run: () => { location.hash = "#/dashboard"; } },
  { id: "nav.finance", label: "Open Money", keywords: "money finance debts expenses budget spending", run: () => { location.hash = "#/finance"; } },
  { id: "nav.health", label: "Open Health", keywords: "health weight nutrition", run: () => { location.hash = "#/health"; } },
  { id: "nav.goals", label: "Open Goals", keywords: "goals goal center", run: () => { location.hash = "#/goals"; } },
  { id: "nav.shopping", label: "Open Shopping", keywords: "shopping groceries list", run: () => { location.hash = "#/shopping"; } },
  { id: "nav.reminders", label: "Open Reminders", keywords: "reminders", run: () => { location.hash = "#/reminders"; } },
  { id: "nav.planning", label: "Open Plan", keywords: "plan tasks planning today upcoming", run: () => { location.hash = "#/planning"; } },
  { id: "nav.review", label: "Open Weekly Review", keywords: "weekly review", run: () => { location.hash = "#/review"; } },
  { id: "nav.calendar", label: "Open Calendar", keywords: "calendar activity events appointments", run: () => { location.hash = "#/calendar"; } },
  { id: "nav.analytics", label: "Open Life Analytics", keywords: "analytics report progress month", run: () => { location.hash = "#/analytics"; } },
  { id: "nav.journal", label: "Open Life Timeline", keywords: "timeline history activity", run: () => { location.hash = "#/journal"; } },
  { id: "nav.progress", label: "Open Journal", keywords: "journal progress achievements reflections notes", run: () => { location.hash = "#/progress"; } },
  { id: "nav.habits", label: "Open Habits", keywords: "habits consistency streak routine tracker", run: () => { location.hash = "#/habits"; } },
  { id: "nav.milestones", label: "Open Milestones", keywords: "milestones life goals achievements", run: () => { location.hash = "#/milestones"; } },
  { id: "nav.reality", label: "Open Reality Check", keywords: "reality check progress overview evidence", run: () => { location.hash = "#/reality"; } },
  { id: "create.journal", label: "Write a journal entry", keywords: "create journal entry achievement reflection note", run: () => openProgressForm("journal") },
  { id: "create.habit", label: "Create a habit", keywords: "create habit consistency", run: () => openProgressForm("habit") },
  { id: "create.milestone", label: "Add a milestone", keywords: "create milestone", run: () => openProgressForm("milestone") },
  { id: "nav.settings", label: "Open Settings & Backup", keywords: "settings backup restore preferences", run: () => { location.hash = "#/settings"; } },
  { id: "backup.export", label: "Export a backup", keywords: "export backup password", run: () => { location.hash = "#/settings"; } },
  { id: "nav.more", label: "Open More", keywords: "more all sections modules lists", run: () => { location.hash = "#/more"; } },
  { id: "create.expense", label: "Record an expense", keywords: "create expense spent paid", run: createExpense },
  { id: "create.income", label: "Record income", keywords: "create income salary earned", run: () => openMoneyForm("income") },
  { id: "create.task", label: "Add a task", keywords: "create task todo plan", run: createTaskForm },
  { id: "help.shortcuts", label: "Show keyboard shortcuts", keywords: "keyboard shortcuts keys help", run: async () => { const { openShortcutHelp } = await import("../ui/shortcuts.js"); openShortcutHelp(); } },
  { id: "create.reminder", label: "Add a reminder", keywords: "add reminder", run: createReminderForm },
  { id: "create.goal", label: "Add a personal goal", keywords: "create goal", run: () => formSheet("Add personal goal", [
    input("name", "Title"), input("description", "Description, optional"),
    select("category", "Category", [["personal", "Personal"], ["financial", "Financial"], ["health", "Health"]]),
    h("input", { type: "date", name: "deadline", className: "field", ariaLabel: "Deadline, optional" })
  ], savePersonalGoal, () => { location.hash = "#/goals"; }) },
  { id: "create.list", label: "Create shopping list", keywords: "create shopping list", run: () => formSheet("New shopping list", [input("name", "List name")], async (id, data) => { await createList(id, data); await persistList(id); }, () => { location.hash = "#/shopping"; }) },
  { id: "show.weight", label: "Show my weight history", keywords: "weight history", run: () => { location.hash = "#/health"; } },
  { id: "theme.dark", label: "Use dark mode", keywords: "dark theme appearance night", run: () => { setThemePreference("dark"); } },
  { id: "theme.light", label: "Use light mode", keywords: "light theme appearance day", run: () => { setThemePreference("light"); } },
  { id: "theme.system", label: "Use system appearance", keywords: "system theme appearance", run: () => { setThemePreference("system"); } }
];

const hit = (q, ...parts) => matchesWords(parts.filter((p) => p != null && p !== "").join(" "), q);
const take = (rows, n = 6) => rows.slice(0, n);
/** The first `n` rows that pass `test`, without testing or formatting the rest. */
function firstMatches(rows, test, n = 6) {
  const out = [];
  for (const row of rows) {
    if (!test(row)) continue;
    out.push(row);
    if (out.length === n) break;
  }
  return out;
}
const record = (kind, id, type, title, detail) => ({
  kind: "record", id, type, title, detail, label: `${type}: ${title}`,
  run: () => openSearchRecord(kind, id)
});

function rowsByOperation(list) {
  const map = new Map();
  for (const row of list || []) {
    const rows = map.get(row.operationId);
    if (rows) rows.push(row);
    else map.set(row.operationId, [row]);
  }
  return map;
}

/** Same amount text Life Timeline puts on a money event, so an amount query still finds the stored transaction. */
function timelineAmount(op, ledger, allocations, debts) {
  const rows = [ledger.get(op.id), allocations.get(op.id), debts.get(op.id)].find((group) => group && group.length) || [];
  return rows.map((row) => formatAmount(row.amountMinor ?? row.deltaMinor, row.currency)).join(" → ");
}

function transactionRecord(op, rows) {
  const amount = rows[0] ? formatAmount(rows.reduce((sum, row) => sum + BigInt(row.amountMinor), 0n), rows[0].currency) : "";
  return record("transaction", op.id, "Transaction", op.description || op.type.replaceAll("_", " "), [op.occurredOn, amount].filter(Boolean).join(" · "));
}

const loadSources = () => Promise.all([
  loadJournalData(), listReminders(), listTasks(), listRoutines(), all("meta"), load(),
  all("shopping_lists"), all("shopping_items"), all("foods"), all("meal_logs"), all("workout_sessions"),
  readStores(["journal_entries", "habits", "habit_completions", "milestones"]), listMeasures()
]);

export function clearSearchSession(session) {
  if (session) session.sources = null;
}

/**
 * Searches commands and records. Pass the same `session` object for every query typed into one
 * open search panel: records are read once per panel instead of on every keystroke. A write in
 * this tab or another tab clears that copy so the next query sees the new records.
 */
export async function searchCommands(query, session = null) {
  const q = foldText(String(query || "").trim());
  const commands = COMMANDS.filter((c) => !q || matchesWords(`${c.label} ${c.keywords}`, q))
    .map((c) => ({ kind: "command", type: "Command", title: c.label, detail: "Action", label: c.label, run: c.run }));
  if (!q) return commands;

  if (session && !session.sources) {
    const loading = loadSources();
    session.sources = loading;
    loading.catch(() => { if (session.sources === loading) session.sources = null; });
  }
  const [journal, reminders, tasks, routines, meta, finance, lists, items, foods, meals, workouts, progress, measures] = await (session?.sources || loadSources());
  const habitsById = new Map(progress.habits.map((habit) => [habit.id, habit]));
  const entries = [...progress.journal_entries, ...meta.filter(isLegacyJournal).map(fromLegacy)];
  const ledgerByOp = rowsByOperation(finance.ledger_transactions);
  const allocationsByOp = rowsByOperation(finance.savings_allocations);
  const debtsByOp = rowsByOperation(finance.debt_entries);
  const reversedOps = new Set(finance.operations.map((op) => op.reversesOperationId).filter(Boolean));

  const records = [
    ...finance.operations
      .filter((op) => hit(
        q,
        op.description,
        op.type,
        op.type.replaceAll("_", " "),
        op.occurredOn,
        timelineAmount(op, ledgerByOp, allocationsByOp, debtsByOp),
        reversedOps.has(op.id) ? "reversed" : ""
      ))
      .sort((a, b) => String(b.occurredOn || "").localeCompare(String(a.occurredOn || "")) || String(b.createdAt || "").localeCompare(String(a.createdAt || "")))
      .slice(0, 20)
      .map((op) => transactionRecord(op, ledgerByOp.get(op.id) || [])),
    ...take(finance.accounts.filter((account) => hit(q, account.name, account.currency, account.type)).map((account) =>
      record("account", account.id, "Account", account.name, `${account.currency}${account.archived ? " · archived" : ""}`))),
    ...take(finance.savings_goals.filter((goal) => hit(q, goal.name, goal.kind)).map((goal) =>
      record("savings", goal.id, "Savings goal", goal.name, goal.currency))),
    ...take(finance.budgets.filter((budget) => {
      const category = finance.categories.find((row) => row.id === budget.categoryId)?.name;
      return hit(q, category, budget.period, budget.categoryId);
    }).map((budget) => {
      const category = finance.categories.find((row) => row.id === budget.categoryId)?.name || "Budget";
      return record("budget", budget.id, "Budget", category, budget.period || "Current period");
    })),
    ...take(finance.debts.filter((debt) => hit(q, debt.name, debt.direction, debt.currency)).map((debt) =>
      record("debt", debt.id, "Debt", debt.name, `${debt.direction === "receivable" ? "Owed to me" : "I owe"} · ${formatAmount(remaining(finance.debt_entries, debt.id), debt.currency)} left`))),
    ...take(finance.debt_entries.filter((entry) => {
      const op = finance.operations.find((row) => row.id === entry.operationId);
      const debt = finance.debts.find((row) => row.id === entry.debtId);
      return op && (op.type === "debt_payment" || op.type === "debt_receipt") && hit(q, debt?.name, op.description, op.occurredOn, "repayment");
    }).map((entry) => {
      const op = finance.operations.find((row) => row.id === entry.operationId);
      const debt = finance.debts.find((row) => row.id === entry.debtId);
      return record("repayment", entry.id, "Repayment", debt?.name || "Repayment", [op?.occurredOn, formatAmount(entry.deltaMinor, debt?.currency || "EUR")].filter(Boolean).join(" · "));
    })),
    ...take(tasks.filter((task) => hit(q, task.title, task.notes, task.priority)).map((task) =>
      record("task", task.id, "Task", task.title, [task.completed ? "Completed" : "Open", task.dueDate].filter(Boolean).join(" · ")))),
    ...take(routines.filter((routine) => hit(q, routine.name, ...(routine.items || []))).map((routine) =>
      record("routine", routine.id, "Routine", routine.name, `${(routine.items || []).length} items`))),
    ...take(reminders.filter((reminder) => hit(q, reminder.title, reminder.description, reminder.category)).map((reminder) =>
      record("reminder", reminder.id, "Reminder", reminder.title, [reminder.date, reminder.time].filter(Boolean).join(" · ")))),
    ...take(entries.filter((entry) => hit(q, entry.title, entry.description, entry.category, entry.mood, typeLabel(entry.type), ...(entry.tags || []).map((tag) => `#${tag} ${tag}`)))
      .sort((a, b) => String(b.eventDate).localeCompare(String(a.eventDate))).map((entry) =>
        record("journal", entry.id, "Journal", entry.title, [typeLabel(entry.type), formatDay(entry.eventDate), ...(entry.tags || []).map((tag) => `#${tag}`)].filter(Boolean).join(" · "))), 8),
    ...take(progress.habits.filter((habit) => hit(q, habit.name, habit.description, habit.category, habit.unit)).map((habit) =>
      record("habit", habit.id, "Habit", habit.name, [frequencyLabel(habit.frequency), habit.status === "active" ? "" : habit.status].filter(Boolean).join(" · ")))),
    ...take(progress.habit_completions.filter((row) => row.note && habitsById.has(row.habitId) && hit(q, row.note)).sort((a, b) => b.date.localeCompare(a.date)).map((row) =>
      record("habit", row.habitId, "Habit note", habitsById.get(row.habitId).name, `${formatDay(row.date)} · ${row.note}`)), 4),
    ...take(progress.milestones.filter((m) => hit(q, m.title, m.description, m.notes, categoryLabel(m), statusLabel(m.status))).map((m) =>
      record("milestone", m.id, "Milestone", m.title, [statusLabel(m.status), categoryLabel(m), m.completedDate && formatDay(m.completedDate)].filter(Boolean).join(" · ")))),
    ...take(meta.filter((row) => row.id.startsWith("goal:") && hit(q, row.name, row.description, row.category)).map((goal) =>
      record("goal", goal.id, "Goal", goal.name, goal.status || "active"))),
    ...take(lists.filter((list) => hit(q, list.name)).map((list) =>
      record("shopping-list", list.id, "Shopping list", list.name, list.archived ? "Archived" : "Active"))),
    ...take(items.filter((item) => hit(q, item.name, item.category, item.notes, item.quantity)).map((item) =>
      record("shopping-item", item.id, "Shopping item", item.name, [item.quantity, item.unit, item.category, item.linkedTransactionId ? "Checked out" : ""].filter(Boolean).join(" · ")))),
    ...take(meta.filter((row) => row.id.startsWith("weight:") && hit(q, row.kg, row.date, "weight")).map((row) =>
      record("weight", row.id, "Weight", `${row.kg} kg`, row.date))),
    ...take((measures || []).filter((row) => hit(q, row.name, row.value, row.unit, row.date, row.note, "measurement")).map((row) =>
      record("measure", row.id, "Measurement", `${row.name} ${row.value} ${row.unit}`, row.date))),
    ...take(foods.filter((food) => hit(q, food.name)).map((food) =>
      record("food", food.id, "Food", food.name, food.estimate ? "Estimate" : "Food"))),
    ...take(meals.filter((meal) => hit(q, meal.name, meal.meal, meal.date)).map((meal) =>
      record("meal", meal.id, "Meal", meal.name, `${meal.meal} · ${meal.date}`))),
    ...take(workouts.filter((session) => hit(q, session.name, session.date, session.status)).map((session) =>
      record("workout", session.id, "Workout", session.name || "Workout", [session.date, session.status].filter(Boolean).join(" · ")))),
    ...take(meta.filter((row) => row.id.startsWith("event:") && !row.cancelled && hit(q, row.title, row.notes, row.date, row.kind)).map((row) =>
      record("event", row.id, "Event", row.title, [row.date, row.start].filter(Boolean).join(" · ")))),
    ...take(meta.filter((row) => row.id.startsWith("plan:") && row.title && hit(q, row.title, row.kind)).map((row) =>
      record("plan", row.id, "Plan", row.title, row.cadence || "")))
  ];

  const seen = new Set();
  const unique = records.filter((row) => {
    const key = row.type === "Transaction" ? `Transaction:${row.id}` : `${row.type}:${row.id}:${row.detail}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  return [...commands, ...unique];
}
