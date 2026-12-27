import { load, post, balance, remaining, goalTotal, monthly, changeDebt, between } from "../finance/service.js";
import { formatAmount, BASE_CURRENCY } from "../finance/money.js";
import { activeAccounts } from "../finance/service.js";
import { all } from "../health/records.js";
import { loadFood, totals, addFood, logMeal } from "../health/nutrition.js";
import { saveWeightRecord } from "../ui/views/profileView.js";
import { listReminders, createReminder, completeReminder, deleteReminder, updateReminder } from "../reminders/reminders.js";
import { listTasks, createTask, completeTask } from "../tasks/tasks.js";
import { createList, addItem, setPurchased, ensureDefaultList } from "../shopping/lists.js";
import { loadJournalData, events } from "../journal/journal.js";
import { todayIso } from "../core/locale.js";
import { emit } from "../core/events.js";
import { save } from "../health/records.js";
import { buildDailyPlan } from "../planning/daily.js";

const executed = new Set();

function requireText(value, label) {
  const text = String(value || "").trim();
  if (!text) throw new Error(`${label} is required.`);
  return text;
}

async function firstAccount(currency) {
  const fin = await load();
  const account = fin.accounts.find((a) => !currency || a.currency === currency) || fin.accounts[0];
  if (!account) throw new Error("Add an account in Finance first.");
  return account;
}

export const TOOLS = [
  {
    id: "finance.read_balances",
    description: "Read account balances by currency.",
    permission: "read",
    schema: {},
    async execute() {
      const fin = await load();
      const accounts = activeAccounts(fin.accounts).filter((a) => a.currency === BASE_CURRENCY);
      return accounts.length ? [{ currency: BASE_CURRENCY, total: formatAmount(accounts.reduce((s, a) => s + balance(fin.ledger_transactions, a.id), 0n), BASE_CURRENCY), accounts: accounts.map((a) => a.name) }] : [];
    }
  },
  {
    id: "finance.read_debts",
    description: "Read remaining debts.",
    permission: "read",
    schema: {},
    async execute() {
      const fin = await load();
      return fin.debts.map((d) => ({ name: d.name, remaining: formatAmount(remaining(fin.debt_entries, d.id), d.currency), direction: d.direction }));
    }
  },
  {
    id: "finance.read_savings",
    description: "Read savings goals and allocations.",
    permission: "read",
    schema: {},
    async execute() {
      const fin = await load();
      return fin.savings_goals.map((g) => ({ name: g.name, saved: formatAmount(goalTotal(fin.savings_allocations, g.id), g.currency), target: g.targetMinor ? formatAmount(g.targetMinor, g.currency) : null }));
    }
  },
  {
    id: "finance.summary",
    description: "Generate this month's financial summary.",
    permission: "read",
    schema: {},
    async execute() {
      const fin = await load();
      const month = todayIso().slice(0, 7);
      const m = monthly(fin, month, BASE_CURRENCY);
      return [{ currency: BASE_CURRENCY, income: formatAmount(m.income, BASE_CURRENCY), expense: formatAmount(m.expense, BASE_CURRENCY), debtPaid: formatAmount(m.debtPaid, BASE_CURRENCY), flow: formatAmount(m.flow, BASE_CURRENCY) }];
    }
  },
  {
    id: "finance.record_expense",
    description: "Record an expense. Requires amount and optional currency, account, description.",
    permission: "sensitive",
    schema: { amount: "string", currency: "string?", description: "string?", accountId: "string?" },
    async execute(input) {
      const account = input.accountId ? (await load()).accounts.find((a) => a.id === input.accountId) : await firstAccount(input.currency);
      if (!account) throw new Error("Account not found.");
      const id = input.operationId || crypto.randomUUID();
      await post(id, { accountId: account.id, type: "expense", amount: requireText(input.amount, "Amount"), description: input.description || "Expense" });
      emit("finance.transaction.created", { id, type: "expense" });
      return { id, account: account.name, amount: input.amount, currency: account.currency };
    }
  },
  {
    id: "finance.record_income",
    description: "Record income. Requires amount.",
    permission: "sensitive",
    schema: { amount: "string", currency: "string?", description: "string?" },
    async execute(input) {
      const account = await firstAccount(input.currency);
      const id = input.operationId || crypto.randomUUID();
      await post(id, { accountId: account.id, type: "income", amount: requireText(input.amount, "Amount"), description: input.description || "Income" });
      emit("finance.transaction.created", { id, type: "income" });
      return { id, account: account.name, amount: input.amount, currency: account.currency };
    }
  },
  {
    id: "finance.record_debt_payment",
    description: "Record a debt repayment.",
    permission: "sensitive",
    schema: { debtId: "string", amount: "string", accountId: "string?" },
    async execute(input) {
      const fin = await load();
      const debt = fin.debts.find((d) => d.id === input.debtId) || fin.debts[0];
      if (!debt) throw new Error("No debt found.");
      const account = input.accountId ? fin.accounts.find((a) => a.id === input.accountId) : await firstAccount(debt.currency);
      const id = input.operationId || crypto.randomUUID();
      await changeDebt(id, { debtId: debt.id, accountId: account.id, amount: requireText(input.amount, "Amount"), reason: "Repayment" });
      emit("finance.debt.updated", { id: debt.id });
      return { debt: debt.name, amount: input.amount };
    }
  },
  {
    id: "health.read_weight",
    description: "Read weight history.",
    permission: "read",
    schema: {},
    async execute() {
      return (await all("meta")).filter((m) => m.id.startsWith("weight:")).sort((a, b) => a.date.localeCompare(b.date)).map((w) => ({ date: w.date, kg: w.kg, waist: w.waist }));
    }
  },
  {
    id: "health.record_weight",
    description: "Record weight in kg.",
    permission: "low",
    schema: { kg: "string", date: "string?", waist: "string?" },
    async execute(input) {
      const record = await saveWeightRecord(null, { kg: requireText(input.kg, "Weight"), date: input.date, waist: input.waist });
      emit("health.weight.recorded", { id: record.id });
      return record;
    }
  },
  {
    id: "health.read_nutrition",
    description: "Read today's meals and calories.",
    permission: "read",
    schema: {},
    async execute() {
      const food = await loadFood();
      const today = todayIso();
      const logs = food.meal_logs.filter((l) => l.date === today);
      return { meals: logs.map((l) => ({ meal: l.meal, name: l.name, grams: l.quantity / 100 })), kcal: Math.round(totals(logs).kcal.value / 100) };
    }
  },
  {
    id: "health.add_meal",
    description: "Add a meal from an existing food, or create a manual food first.",
    permission: "low",
    schema: { name: "string", meal: "string?", grams: "string?" },
    async execute(input) {
      const name = requireText(input.name, "Food name");
      const food = await loadFood();
      let item = food.foods.find((f) => f.name.toLowerCase() === name.toLowerCase());
      if (!item) {
        const id = crypto.randomUUID();
        await addFood(id, { name, estimate: "yes" });
        item = { id, name };
      }
      const logId = crypto.randomUUID();
      await logMeal(logId, { foodId: item.id, meal: input.meal || "Other", grams: input.grams || "100", date: todayIso() });
      emit("nutrition.meal.created", { id: logId });
      return { id: logId, name: item.name };
    }
  },
  {
    id: "goals.list",
    description: "List personal and savings goals.",
    permission: "read",
    schema: {},
    async execute() {
      const [meta, fin] = await Promise.all([all("meta"), load()]);
      return {
        personal: meta.filter((m) => m.id.startsWith("goal:")).map((g) => ({ name: g.name, status: g.status, deadline: g.deadline })),
        savings: fin.savings_goals.map((g) => g.name)
      };
    }
  },
  {
    id: "reminders.list",
    description: "Read reminders.",
    permission: "read",
    schema: {},
    execute: listReminders
  },
  {
    id: "reminders.create",
    description: "Create a reminder.",
    permission: "low",
    schema: { title: "string", date: "string", time: "string?" },
    async execute(input) {
      return createReminder(crypto.randomUUID(), { title: input.title, date: input.date || todayIso(), time: input.time, description: input.description, recurrence: input.recurrence });
    }
  },
  {
    id: "reminders.complete",
    description: "Complete a reminder.",
    permission: "low",
    schema: { id: "string" },
    execute: (input) => completeReminder(requireText(input.id, "Reminder"))
  },
  {
    id: "reminders.delete",
    description: "Delete a reminder.",
    permission: "sensitive",
    schema: { id: "string" },
    execute: (input) => deleteReminder(requireText(input.id, "Reminder"))
  },
  {
    id: "reminders.update",
    description: "Update a reminder.",
    permission: "low",
    schema: { id: "string", title: "string?" },
    execute: (input) => updateReminder(requireText(input.id, "Reminder"), input)
  },
  {
    id: "tasks.create",
    description: "Create a daily task.",
    permission: "low",
    schema: { title: "string", dueDate: "string?" },
    execute: (input) => createTask(crypto.randomUUID(), input)
  },
  {
    id: "tasks.complete",
    description: "Complete a task.",
    permission: "low",
    schema: { id: "string" },
    execute: (input) => completeTask(requireText(input.id, "Task"))
  },
  {
    id: "shopping.create_list",
    description: "Create a shopping list.",
    permission: "low",
    schema: { name: "string" },
    execute: (input) => createList(crypto.randomUUID(), input)
  },
  {
    id: "shopping.add_item",
    description: "Add a shopping item.",
    permission: "low",
    schema: { name: "string", listId: "string?" },
    async execute(input) {
      await ensureDefaultList();
      return addItem(crypto.randomUUID(), input);
    }
  },
  {
    id: "shopping.mark_purchased",
    description: "Mark a shopping item purchased.",
    permission: "low",
    schema: { id: "string" },
    execute: (input) => setPurchased(requireText(input.id, "Item"), true)
  },
  {
    id: "timeline.search",
    description: "Search the timeline.",
    permission: "read",
    schema: { query: "string" },
    async execute(input) {
      const q = String(input.query || "").toLowerCase();
      return events(await loadJournalData()).filter((e) => `${e.title} ${e.detail} ${e.domain}`.toLowerCase().includes(q)).slice(0, 20);
    }
  },
  {
    id: "finance.read_budgets",
    description: "Read this month's budgets.",
    permission: "read",
    schema: {},
    async execute() {
      const fin = await load();
      const month = todayIso().slice(0, 7);
      return fin.budgets.filter((b) => b.period === month).map((b) => ({
        category: fin.categories.find((c) => c.id === b.categoryId)?.name || "Category",
        amount: formatAmount(b.amountMinor, b.currency),
        currency: b.currency
      }));
    }
  },
  {
    id: "planning.daily_plan",
    description: "Prepare today's deterministic plan from reminders, tasks, and goal deadlines.",
    permission: "read",
    schema: {},
    execute: () => buildDailyPlan()
  },
  {
    id: "review.weekly",
    description: "Summarize this week's recorded activity.",
    permission: "read",
    schema: {},
    async execute() {
      const fin = await load();
      const journal = events(await loadJournalData());
      const today = todayIso();
      const now = new Date(`${today}T12:00:00`);
      const monday = now.getDate() - ((now.getDay() + 6) % 7);
      const from = new Date(now.getFullYear(), now.getMonth(), monday, 12).toLocaleDateString("en-CA");
      const week = journal.filter((e) => e.date >= from && e.date <= today);
      return {
        from, to: today, events: week.length,
        finance: (() => { const m = between(fin, from, today, BASE_CURRENCY); return { currency: BASE_CURRENCY, income: formatAmount(m.income, BASE_CURRENCY), expense: formatAmount(m.expense, BASE_CURRENCY), flow: formatAmount(m.flow, BASE_CURRENCY) }; })()
      };
    }
  },
  {
    id: "goals.update",
    description: "Update a personal goal name, status, or deadline.",
    permission: "low",
    schema: { id: "string", name: "string?", status: "string?", deadline: "string?" },
    async execute(input) {
      const id = requireText(input.id, "Goal");
      const goalId = id.startsWith("goal:") ? id : `goal:${id}`;
      const current = (await all("meta")).find((m) => m.id === goalId);
      if (!current) throw new Error("Goal not found.");
      const next = {
        ...current,
        name: String(input.name ?? current.name).trim(),
        status: input.status === "completed" || input.status === "active" ? input.status : current.status,
        deadline: input.deadline ?? current.deadline
      };
      if (!next.name) throw new Error("Enter a goal title.");
      await save("meta", next);
      emit("goal.updated", { id: goalId });
      return next;
    }
  },
  {
    id: "navigate",
    description: "Navigate to a module.",
    permission: "read",
    schema: { route: "string" },
    async execute(input) {
      const route = requireText(input.route, "Route").replace(/^#\/?/, "");
      location.hash = `#/${route}`;
      return { route };
    }
  }
];

export function getTool(id) {
  return TOOLS.find((t) => t.id === id);
}

export function toolSchemas() {
  return TOOLS.map((t) => ({ type: "function", function: { name: t.id.replaceAll(".", "_"), description: t.description, parameters: { type: "object", properties: Object.fromEntries(Object.keys(t.schema).map((k) => [k, { type: "string" }])) } } }));
}

function validateToolInput(tool, input) {
  if (input == null || typeof input !== "object" || Array.isArray(input)) throw new Error("Tool arguments must be an object.");
  for (const [key, spec] of Object.entries(tool.schema || {})) {
    const required = !String(spec).endsWith("?");
    if (required && (input[key] == null || String(input[key]).trim() === "")) throw new Error(`${key} is required.`);
  }
  return input;
}

export async function executeTool(id, input = {}, { confirmed = false, proposalId } = {}) {
  const tool = getTool(id) || TOOLS.find((t) => t.id.replaceAll(".", "_") === id);
  if (!tool) throw new Error("Unknown tool.");
  validateToolInput(tool, input);
  if ((tool.permission === "sensitive" || tool.permission === "low") && !confirmed) {
    const error = new Error("Confirmation required.");
    error.code = "CONFIRM";
    error.tool = tool;
    error.input = input;
    throw error;
  }
  const key = proposalId || `${tool.id}:${JSON.stringify(input)}`;
  if (tool.permission !== "read" && executed.has(key)) throw new Error("This action was already executed.");
  const result = await tool.execute(input);
  if (tool.permission !== "read") executed.add(key);
  await all("meta");
  return { tool: tool.id, permission: tool.permission, result, auditAt: new Date().toISOString() };
}
