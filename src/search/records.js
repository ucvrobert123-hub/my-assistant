import { load } from "../finance/service.js";
import { all } from "../health/records.js";
import { listReminders } from "../reminders/reminders.js";
import { listTasks, listRoutines } from "../tasks/tasks.js";
import { persistList } from "../ui/views/shoppingView.js";
import { emitSearchOpen, queueSearchOpen } from "./pending.js";
import { getRecord } from "../progress/store.js";

async function visit(hash) {
  const target = hash.startsWith("#") ? hash : `#${hash}`;
  if (location.hash !== target) {
    await new Promise((resolve) => {
      const onChange = () => { removeEventListener("hashchange", onChange); resolve(); };
      addEventListener("hashchange", onChange);
      location.hash = target;
    });
  } else {
    emitSearchOpen();
  }
  await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
}

async function land(hash, kind, id) {
  queueSearchOpen(kind, id);
  await visit(hash);
}

export async function openSearchRecord(kind, id) {
  if (kind === "transaction") {
    const data = await load();
    if (!data.operations.find((row) => row.id === id)) throw new Error("Transaction not found.");
    await land("#/finance", kind, id);
    return;
  }

  if (kind === "account") {
    const data = await load();
    if (!data.accounts.find((row) => row.id === id)) throw new Error("Account not found.");
    await land("#/finance", kind, id);
    return;
  }

  if (kind === "savings") {
    const data = await load();
    if (!data.savings_goals.find((row) => row.id === id)) throw new Error("Savings goal not found.");
    await land("#/finance", kind, id);
    return;
  }

  if (kind === "budget") {
    const data = await load();
    if (!data.budgets.find((row) => row.id === id)) throw new Error("Budget not found.");
    await land("#/finance", kind, id);
    return;
  }

  if (kind === "debt") {
    const data = await load();
    if (!data.debts.find((row) => row.id === id)) throw new Error("Debt not found.");
    await land("#/finance", kind, id);
    return;
  }

  if (kind === "repayment") {
    const data = await load();
    const entry = data.debt_entries.find((row) => row.id === id);
    const op = data.operations.find((row) => row.id === (entry?.operationId || id));
    if (!entry && !op) throw new Error("Repayment not found.");
    await land("#/finance", kind, id);
    return;
  }

  if (kind === "task") {
    if (!(await listTasks()).find((row) => row.id === id)) throw new Error("Task not found.");
    await land("#/planning", kind, id);
    return;
  }

  if (kind === "routine") {
    if (!(await listRoutines()).find((row) => row.id === id)) throw new Error("Routine not found.");
    await land("#/planning", kind, id);
    return;
  }

  if (kind === "reminder") {
    if (!(await listReminders()).find((row) => row.id === id)) throw new Error("Reminder not found.");
    await land("#/reminders", kind, id);
    return;
  }

  if (kind === "journal") {
    const [meta, entry] = await Promise.all([all("meta"), getRecord("journal_entries", id)]);
    if (!entry && !meta.find((row) => row.id === id)) throw new Error("Journal entry not found.");
    await land("#/progress", kind, id);
    return;
  }

  if (kind === "habit") {
    if (!(await getRecord("habits", id))) throw new Error("Habit not found.");
    await land("#/habits", kind, id);
    return;
  }

  if (kind === "milestone") {
    if (!(await getRecord("milestones", id))) throw new Error("Milestone not found.");
    await land("#/milestones", kind, id);
    return;
  }

  if (kind === "goal") {
    if (!(await all("meta")).find((row) => row.id === id)) throw new Error("Goal not found.");
    await land("#/goals", kind, id);
    return;
  }

  if (kind === "shopping-list") {
    const list = (await all("shopping_lists")).find((row) => row.id === id);
    if (!list) throw new Error("Shopping list not found.");
    if (list.archived) throw new Error("This shopping list is archived.");
    await persistList(list.id);
    await land("#/shopping", kind, id);
    return;
  }

  if (kind === "shopping-item") {
    const item = (await all("shopping_items")).find((row) => row.id === id);
    if (!item) throw new Error("Shopping item not found.");
    if (item.linkedTransactionId) throw new Error("This shopping item was checked out and recorded in Money.");
    const list = (await all("shopping_lists")).find((row) => row.id === (item.listId || "list:default"));
    if (list?.archived) throw new Error("This shopping list is archived.");
    await persistList(item.listId || "list:default");
    await land("#/shopping", kind, id);
    return;
  }

  if (kind === "weight") {
    if (!(await all("meta")).find((row) => row.id === id)) throw new Error("Weight record not found.");
    await land("#/health", kind, id);
    return;
  }

  if (kind === "measure") {
    if (!(await all("meta")).find((row) => row.id === id)) throw new Error("Measurement not found.");
    await land("#/health", kind, id);
    return;
  }

  if (kind === "food") {
    if (!(await all("foods")).find((row) => row.id === id)) throw new Error("Food not found.");
    await land("#/health", kind, id);
    return;
  }

  if (kind === "meal") {
    if (!(await all("meal_logs")).find((row) => row.id === id)) throw new Error("Meal not found.");
    await land("#/health", kind, id);
    return;
  }

  if (kind === "event") {
    if (!(await all("meta")).find((row) => row.id === id && !row.cancelled)) throw new Error("Event not found.");
    await land("#/calendar", kind, id);
    return;
  }

  if (kind === "plan") {
    if (!(await all("meta")).find((row) => row.id === id)) throw new Error("Plan item not found.");
    await land("#/finance", kind, id);
    return;
  }

  if (kind === "workout") {
    if (!(await all("workout_sessions")).find((row) => row.id === id)) throw new Error("Workout not found.");
    await land("#/health", kind, id);
    return;
  }

  throw new Error("That record cannot be opened.");
}
