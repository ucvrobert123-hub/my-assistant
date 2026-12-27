import { loadJournalData, events } from "../journal/journal.js";
import { listReminders, createReminder } from "../reminders/reminders.js";
import { listTasks, listRoutines } from "../tasks/tasks.js";
import { all } from "../health/records.js";
import { formSheet, input, select } from "../ui/components/forms.js";
import { createList } from "../shopping/lists.js";
import { persistList } from "../ui/views/shoppingView.js";
import { load, post, remaining } from "../finance/service.js";
import { formatAmount } from "../finance/money.js";
import { todayIso } from "../core/locale.js";
import { savePersonalGoal } from "../goals/personal.js";
import { h } from "../ui/views/shared.js";
import { openSearchRecord } from "../search/records.js";
import { setThemePreference } from "../core/theme.js";

async function createExpense() {
  const data = await load();
  const accounts = data.accounts.filter((a) => a.currency === "EUR" && !a.archived);
  if (!accounts.length) { location.hash = "#/finance"; return; }
  formSheet("Record expense", [
    select("accountId", "Account", accounts.map((a) => [a.id, a.name])),
    input("amount", "Amount in EUR", "decimal"),
    input("description", "Note, optional")
  ], (id, d) => post(id, { ...d, type: "expense" }), () => { location.hash = "#/finance"; });
}

function createReminderForm() {
  formSheet("Add reminder", [
    input("title", "Title"),
    h("input", { type: "date", name: "date", className: "field", ariaLabel: "Date", value: todayIso() }),
    h("input", { type: "time", name: "time", className: "field", ariaLabel: "Time" })
  ], createReminder, () => { location.hash = "#/reminders"; });
}

export const COMMANDS = [
  { id: "nav.dashboard", label: "Open Dashboard", keywords: "dashboard home", run: () => { location.hash = "#/dashboard"; } },
  { id: "nav.finance", label: "Open financial overview", keywords: "finance money debts expenses", run: () => { location.hash = "#/finance"; } },
  { id: "nav.health", label: "Open Health", keywords: "health weight nutrition", run: () => { location.hash = "#/health"; } },
  { id: "nav.goals", label: "Open active goals", keywords: "goals", run: () => { location.hash = "#/goals"; } },
  { id: "nav.shopping", label: "Open Shopping", keywords: "shopping groceries list", run: () => { location.hash = "#/shopping"; } },
  { id: "nav.reminders", label: "Open reminders", keywords: "reminders", run: () => { location.hash = "#/reminders"; } },
  { id: "nav.planning", label: "Open daily planning", keywords: "tasks planning today", run: () => { location.hash = "#/planning"; } },
  { id: "nav.review", label: "Open weekly review", keywords: "weekly review", run: () => { location.hash = "#/review"; } },
  { id: "nav.calendar", label: "Open calendar", keywords: "calendar", run: () => { location.hash = "#/calendar"; } },
  { id: "nav.journal", label: "Open timeline and journal", keywords: "journal timeline", run: () => { location.hash = "#/journal"; } },
  { id: "nav.settings", label: "Open settings", keywords: "settings backup", run: () => { location.hash = "#/settings"; } },
  { id: "backup.export", label: "Export a backup", keywords: "export backup password", run: () => { location.hash = "#/settings"; } },
  { id: "create.expense", label: "Create expense", keywords: "create expense spent", run: createExpense },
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

const hit = (q, ...parts) => parts.filter(Boolean).join(" ").toLowerCase().includes(q);
const take = (rows, n = 6) => rows.slice(0, n);
const record = (kind, id, type, title, detail) => ({
  kind: "record", id, type, title, detail, label: `${type}: ${title}`,
  run: () => openSearchRecord(kind, id)
});

export async function searchCommands(query) {
  const q = String(query || "").trim().toLowerCase();
  const commands = COMMANDS.filter((c) => !q || `${c.label} ${c.keywords}`.toLowerCase().includes(q))
    .map((c) => ({ kind: "command", type: "Command", title: c.label, detail: "Action", label: c.label, run: c.run }));
  if (!q) return commands;

  const [journal, reminders, tasks, routines, meta, finance, lists, items, foods, meals, workouts] = await Promise.all([
    loadJournalData(), listReminders(), listTasks(), listRoutines(), all("meta"), load(),
    all("shopping_lists"), all("shopping_items"), all("foods"), all("meal_logs"), all("workout_sessions")
  ]);

  const records = [
    ...take(finance.operations.filter((op) => hit(q, op.description, op.type, op.occurredOn)).map((op) => {
      const rows = finance.ledger_transactions.filter((row) => row.operationId === op.id);
      const amount = rows[0] ? formatAmount(rows.reduce((sum, row) => sum + BigInt(row.amountMinor), 0n), rows[0].currency) : "";
      return record("transaction", op.id, "Transaction", op.description || op.type.replaceAll("_", " "), [op.occurredOn, amount].filter(Boolean).join(" · "));
    })),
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
    ...take(meta.filter((row) => row.id.startsWith("journal:") && hit(q, row.title, row.body, row.mood)).map((entry) =>
      record("journal", entry.id, "Journal", entry.title, entry.date))),
    ...take(meta.filter((row) => row.id.startsWith("goal:") && hit(q, row.name, row.description, row.category)).map((goal) =>
      record("goal", goal.id, "Goal", goal.name, goal.status || "active"))),
    ...take(lists.filter((list) => hit(q, list.name)).map((list) =>
      record("shopping-list", list.id, "Shopping list", list.name, list.archived ? "Archived" : "Active"))),
    ...take(items.filter((item) => hit(q, item.name, item.category, item.notes, item.quantity)).map((item) =>
      record("shopping-item", item.id, "Shopping item", item.name, [item.quantity, item.unit, item.category].filter(Boolean).join(" · ")))),
    ...take(meta.filter((row) => row.id.startsWith("weight:") && hit(q, row.kg, row.date, "weight")).map((row) =>
      record("weight", row.id, "Weight", `${row.kg} kg`, row.date))),
    ...take(foods.filter((food) => hit(q, food.name)).map((food) =>
      record("food", food.id, "Food", food.name, food.estimate ? "Estimate" : "Food"))),
    ...take(meals.filter((meal) => hit(q, meal.name, meal.meal, meal.date)).map((meal) =>
      record("meal", meal.id, "Meal", meal.name, `${meal.meal} · ${meal.date}`))),
    ...take(workouts.filter((session) => hit(q, session.name, session.date, session.status)).map((session) =>
      record("workout", session.id, "Workout", session.name || "Workout", [session.date, session.status].filter(Boolean).join(" · ")))),
    ...take(events(journal).filter((event) => event.domain === "Finance" && hit(q, event.title, event.detail)).map((event) =>
      record("transaction", event.id, "Transaction", event.title, event.detail)), 4)
  ];

  const seen = new Set();
  const unique = records.filter((row) => {
    const key = `${row.type}:${row.id}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  return [...commands, ...unique];
}
