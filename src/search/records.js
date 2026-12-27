import { h } from "../ui/views/shared.js";
import { openOverlay } from "../ui/components/overlay.js";
import { load, balance, remaining, debtPrincipal, debtPaid } from "../finance/service.js";
import { formatAmount } from "../finance/money.js";
import { all } from "../health/records.js";
import { listReminders } from "../reminders/reminders.js";
import { listTasks, listRoutines } from "../tasks/tasks.js";
import { persistList } from "../ui/views/shoppingView.js";

async function visit(hash) {
  const target = hash.startsWith("#") ? hash : `#${hash}`;
  if (location.hash !== target) {
    await new Promise((resolve) => {
      const onChange = () => { removeEventListener("hashchange", onChange); resolve(); };
      addEventListener("hashchange", onChange);
      location.hash = target;
    });
  }
  await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
}

function showDetail(title, lines) {
  openOverlay(title, h("div", { className: "stack" },
    ...lines.filter(Boolean).map((text) => h("p", { textContent: text }))
  ), undefined, { kind: "detail" });
}

function moneyLine(label, value, currency) {
  return `${label}: ${formatAmount(value, currency)}`;
}

export async function openSearchRecord(kind, id) {
  if (kind === "transaction") {
    const data = await load();
    const op = data.operations.find((row) => row.id === id);
    if (!op) throw new Error("Transaction not found.");
    const rows = data.ledger_transactions.filter((row) => row.operationId === op.id);
    const amounts = rows.map((row) => {
      const account = data.accounts.find((a) => a.id === row.accountId)?.name || "Account";
      return `${account}: ${formatAmount(row.amountMinor, row.currency)}`;
    });
    await visit("#/finance");
    showDetail("Transaction", [
      op.description || op.type.replaceAll("_", " "),
      `Type: ${op.type.replaceAll("_", " ")}`,
      `Date: ${op.occurredOn}`,
      ...amounts
    ]);
    return;
  }

  if (kind === "account") {
    const data = await load();
    const account = data.accounts.find((row) => row.id === id);
    if (!account) throw new Error("Account not found.");
    await visit("#/finance");
    showDetail(account.name, [
      `Currency: ${account.currency}`,
      account.type ? `Type: ${account.type}` : "",
      account.archived ? "Archived" : "Active",
      moneyLine("Balance", balance(data.ledger_transactions, account.id), account.currency)
    ]);
    return;
  }

  if (kind === "savings") {
    const data = await load();
    const goal = data.savings_goals.find((row) => row.id === id);
    if (!goal) throw new Error("Savings goal not found.");
    const allocated = data.savings_allocations.filter((row) => row.goalId === goal.id)
      .reduce((sum, row) => sum + BigInt(row.amountMinor), 0n);
    await visit("#/goals");
    showDetail(goal.name, [
      goal.kind ? `Kind: ${goal.kind}` : "Savings goal",
      moneyLine("Allocated", allocated, goal.currency),
      goal.targetMinor ? moneyLine("Target", goal.targetMinor, goal.currency) : "No target set"
    ]);
    return;
  }

  if (kind === "budget") {
    const data = await load();
    const budget = data.budgets.find((row) => row.id === id);
    if (!budget) throw new Error("Budget not found.");
    const category = data.categories.find((row) => row.id === budget.categoryId)?.name || budget.categoryId || "Budget";
    await visit("#/finance");
    showDetail(category, [
      "Budget",
      budget.period ? `Period: ${budget.period}` : "",
      moneyLine("Limit", budget.amountMinor ?? 0, budget.currency || "EUR")
    ]);
    return;
  }

  if (kind === "debt") {
    const data = await load();
    const debt = data.debts.find((row) => row.id === id);
    if (!debt) throw new Error("Debt not found.");
    await visit("#/finance");
    showDetail(debt.name, [
      debt.direction === "receivable" ? "Owed to me" : "I owe",
      moneyLine("Principal", debtPrincipal(data.debt_entries, data.operations, debt.id), debt.currency),
      moneyLine("Paid", debtPaid(data.debt_entries, data.operations, debt.id), debt.currency),
      moneyLine("Remaining", remaining(data.debt_entries, debt.id), debt.currency)
    ]);
    return;
  }

  if (kind === "repayment") {
    const data = await load();
    const entry = data.debt_entries.find((row) => row.id === id);
    const op = data.operations.find((row) => row.id === (entry?.operationId || id));
    const debt = data.debts.find((row) => row.id === entry?.debtId);
    if (!entry && !op) throw new Error("Repayment not found.");
    await visit("#/finance");
    showDetail("Repayment", [
      debt?.name || "Debt",
      op?.occurredOn ? `Date: ${op.occurredOn}` : "",
      op?.description || "",
      entry ? moneyLine("Amount", entry.deltaMinor, debt?.currency || "EUR") : ""
    ]);
    return;
  }

  if (kind === "task") {
    const task = (await listTasks()).find((row) => row.id === id);
    if (!task) throw new Error("Task not found.");
    await visit("#/planning");
    showDetail(task.title, [
      task.completed ? "Completed" : "Open",
      task.dueDate ? `Due: ${task.dueDate}` : "No due date",
      task.priority ? `Priority: ${task.priority}` : "",
      task.notes || ""
    ]);
    return;
  }

  if (kind === "routine") {
    const routine = (await listRoutines()).find((row) => row.id === id);
    if (!routine) throw new Error("Routine not found.");
    await visit("#/planning");
    showDetail(routine.name, routine.items?.length ? routine.items : ["No checklist items."]);
    return;
  }

  if (kind === "reminder") {
    const reminder = (await listReminders()).find((row) => row.id === id);
    if (!reminder) throw new Error("Reminder not found.");
    await visit("#/reminders");
    showDetail(reminder.title, [
      reminder.completed ? "Completed" : "Open",
      `Date: ${reminder.date}${reminder.time ? ` · ${reminder.time}` : ""}`,
      reminder.priority ? `Priority: ${reminder.priority}` : "",
      reminder.category || "",
      reminder.recurrence && reminder.recurrence !== "none" ? `Repeats: ${reminder.recurrence}` : "One-time",
      reminder.description || ""
    ]);
    return;
  }

  if (kind === "journal") {
    const entry = (await all("meta")).find((row) => row.id === id);
    if (!entry) throw new Error("Journal entry not found.");
    await visit("#/journal");
    showDetail(entry.title, [
      `Date: ${entry.date}`,
      entry.mood ? `Mood: ${entry.mood}` : "",
      entry.body || ""
    ]);
    return;
  }

  if (kind === "goal") {
    const goal = (await all("meta")).find((row) => row.id === id);
    if (!goal) throw new Error("Goal not found.");
    await visit("#/goals");
    showDetail(goal.name, [
      goal.description || "No description.",
      [goal.category, goal.target && `${goal.target} ${goal.unit || ""}`.trim(), goal.deadline && `Deadline ${goal.deadline}`, goal.status].filter(Boolean).join(" · ")
    ]);
    return;
  }

  if (kind === "shopping-list") {
    const list = (await all("shopping_lists")).find((row) => row.id === id);
    if (!list) throw new Error("Shopping list not found.");
    await persistList(list.id);
    await visit("#/shopping");
    return;
  }

  if (kind === "shopping-item") {
    const item = (await all("shopping_items")).find((row) => row.id === id);
    if (!item) throw new Error("Shopping item not found.");
    const listId = item.listId || "list:default";
    const list = (await all("shopping_lists")).find((row) => row.id === listId);
    await persistList(listId);
    await visit("#/shopping");
    showDetail(item.name, [
      list?.name ? `List: ${list.name}` : "",
      [item.quantity, item.unit].filter(Boolean).join(" "),
      item.category || "",
      item.purchased ? "Purchased" : "Still needed",
      item.notes || ""
    ]);
    return;
  }

  if (kind === "weight") {
    const record = (await all("meta")).find((row) => row.id === id);
    if (!record) throw new Error("Weight record not found.");
    await visit("#/health");
    showDetail("Weight record", [
      `${record.kg} kg`,
      `Date: ${record.date}`,
      record.waist ? `Waist: ${record.waist} cm` : ""
    ]);
    return;
  }

  if (kind === "food") {
    const food = (await all("foods")).find((row) => row.id === id);
    if (!food) throw new Error("Food not found.");
    await visit("#/health");
    showDetail(food.name, [
      food.estimate ? "Estimate" : "Recorded food",
      food.per100?.kcal != null ? `${food.per100.kcal} kcal / 100 g` : "Calories unknown"
    ]);
    return;
  }

  if (kind === "meal") {
    const meal = (await all("meal_logs")).find((row) => row.id === id);
    if (!meal) throw new Error("Meal not found.");
    await visit("#/health");
    showDetail(meal.name, [
      meal.meal,
      `Date: ${meal.date}`,
      `${meal.quantity / 100} g`
    ]);
    return;
  }

  if (kind === "workout") {
    const session = (await all("workout_sessions")).find((row) => row.id === id);
    if (!session) throw new Error("Workout not found.");
    await visit("#/health");
    showDetail(session.name || "Workout", [
      `Date: ${session.date}`,
      session.status ? `Status: ${session.status}` : "",
      `${session.sets?.length || 0} sets`,
      session.durationMin ? `${session.durationMin} min` : ""
    ]);
    return;
  }

  throw new Error("That record cannot be opened.");
}
