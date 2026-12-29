import { all, save, remove } from "../health/records.js";
import { run } from "../core/db/client.js";
import { assertCurrent, expectedRevision, stamp } from "../core/db/revision.js";
import { emit } from "../core/events.js";
import { parseAmount, BASE_CURRENCY } from "./money.js";
import { between, spent, goalTotal, remaining, debtPaid } from "./service.js";
import { addDays, addMonths, daysInMonth, monthEnd } from "../progress/dates.js";
import { todayIso } from "../core/locale.js";

/*
 * Financial planning is a layer on top of Money. Real income and expenses stay in the ledger.
 * These records are estimates and plans only. They are stored in `meta` so the database
 * version stays 4 and older backups keep restoring. Planned amounts are never posted as transactions.
 */

const now = () => new Date().toISOString();
const CADENCE = new Set(["weekly", "monthly"]);

const metaRows = async () => all("meta");

export const listPlanItems = async (kind) => (await metaRows()).filter((row) => row.id.startsWith(`plan:${kind}:`) && !row.archived);

function cleanCadence(value) {
  if (!CADENCE.has(value)) throw new Error("Choose weekly or monthly.");
  return value;
}

function cleanTitle(value) {
  const title = String(value || "").trim();
  if (!title) throw new Error("Enter a name.");
  return title;
}

export async function savePlanItem(kind, id, input, loaded) {
  if (!["income", "bill"].includes(kind)) throw new Error("Unknown plan item.");
  const amountMinor = parseAmount(input.amount);
  if (amountMinor <= 0) throw new Error("Enter an amount greater than zero.");
  const recordId = id || `plan:${kind}:${crypto.randomUUID()}`;
  let record;
  await run(["meta"], "readwrite", (tx, done, fail) => {
    tx.objectStore("meta").get(recordId).onsuccess = (e) => {
      try {
        const current = e.target.result;
        if (id) assertCurrent(current, loaded ?? (input.updatedAt !== undefined ? input.updatedAt : undefined), "plan item");
        else if (current) return fail(new Error("This plan item already exists."));
        record = stamp({
          updatedAt: current?.updatedAt,
          id: recordId,
          kind,
          title: cleanTitle(input.title),
          amountMinor,
          currency: BASE_CURRENCY,
          cadence: cleanCadence(input.cadence),
          categoryId: kind === "bill" ? String(input.categoryId || "").trim() : "",
          debtId: kind === "bill" ? String(input.debtId || "").trim() : "",
          archived: false,
          createdAt: current?.createdAt || input.createdAt || now()
        });
        tx.objectStore("meta").put(record);
      } catch (error) { fail(error); }
    };
  });
  emit("plan.updated", { id: record.id });
  return record;
}

export async function archivePlanItem(id, loaded) {
  await run(["meta"], "readwrite", (tx, done, fail) => {
    tx.objectStore("meta").get(id).onsuccess = (e) => {
      try {
        const current = e.target.result;
        assertCurrent(current, loaded, "plan item");
        tx.objectStore("meta").put(stamp({ ...current, archived: true }));
      } catch (error) { fail(error); }
    };
  });
  emit("plan.updated", { id });
}

export async function saveEmergencyFund(goalId, loaded) {
  await run(["meta"], "readwrite", (tx, done, fail) => {
    tx.objectStore("meta").get("plan:emergency").onsuccess = (e) => {
      try {
        const current = e.target.result;
        if (!current && expectedRevision(loaded)) throw new Error("This emergency fund link is no longer stored. Reload it and save again.");
        if (current && loaded !== undefined) assertCurrent(current, loaded, "emergency fund link");
        tx.objectStore("meta").put(stamp({ id: "plan:emergency", goalId: String(goalId || "").trim(), updatedAt: current?.updatedAt }));
      } catch (error) { fail(error); }
    };
  });
  emit("plan.updated", { id: "plan:emergency" });
}

export async function saveWeekBudget(id, { weekStart, categoryId, amount, updatedAt }, loaded) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(weekStart || "")) throw new Error("Choose a week.");
  if (!categoryId) throw new Error("Choose a category.");
  const amountMinor = parseAmount(amount);
  if (amountMinor <= 0) throw new Error("Enter an amount greater than zero.");
  const recordId = id || `plan:week:${weekStart}:${categoryId}`;
  let record;
  await run(["meta"], "readwrite", (tx, done, fail) => {
    tx.objectStore("meta").get(recordId).onsuccess = (e) => {
      try {
        const current = e.target.result;
        if (id && !current) throw new Error("This weekly budget is no longer stored. Reload it and save again.");
        if (!id && current) throw new Error("That weekly budget already exists.");
        if (current) assertCurrent(current, loaded ?? (updatedAt !== undefined ? updatedAt : undefined), "weekly budget");
        record = stamp({ id: recordId, weekStart, categoryId, amountMinor, currency: BASE_CURRENCY, updatedAt: current?.updatedAt });
        tx.objectStore("meta").put(record);
      } catch (error) { fail(error); }
    };
  });
  emit("plan.updated", { id: record.id });
  return record;
}

export async function deleteWeekBudget(id, loaded) {
  await remove("meta", id, loaded);
  emit("plan.updated", { id });
}

/** How many times a cadence falls inside a month. Weekly counts each Monday that falls in the month. */
export function occurrencesInMonth(cadence, month) {
  if (cadence === "monthly") return 1;
  const start = `${month}-01`;
  const end = monthEnd(start);
  let count = 0;
  for (let day = start; day <= end; day = addDays(day, 1)) {
    if (new Date(`${day}T12:00:00`).getDay() === 1) count += 1;
  }
  return count;
}

export function plannedTotal(items, month) {
  return items.filter((item) => !item.archived).reduce((sum, item) => sum + BigInt(item.amountMinor) * BigInt(occurrencesInMonth(item.cadence, month)), 0n);
}

/**
 * Month picture. `actual` comes only from the ledger. `planned` comes only from plan records.
 * The two are never added together as if the estimate had already been received.
 */
export function categorySpent(data, categoryId, from, to) {
  const ops = new Map((data.operations || []).map((op) => [op.id, op]));
  let total = 0n;
  for (const row of data.ledger_transactions || []) {
    const op = ops.get(row.operationId);
    if (!op || row.currency !== BASE_CURRENCY) continue;
    const source = op.type === "reversal" ? ops.get(op.reversesOperationId) : op;
    if (!source || source.type !== "expense" || source.categoryId !== categoryId) continue;
    if (op.occurredOn < from || op.occurredOn > to) continue;
    total -= BigInt(row.amountMinor);
  }
  return total;
}

/** The emergency fund is the planning link when it is set, otherwise a savings goal marked as emergency. */
export function resolveEmergencyFund(data) {
  const goals = data.savings_goals || [];
  const link = (data.meta || []).find((row) => row.id === "plan:emergency");
  if (link?.goalId) {
    const linked = goals.find((goal) => goal.id === link.goalId && !goal.archived);
    if (linked) return linked;
  }
  return goals.find((goal) => !goal.archived && goal.kind === "emergency") || null;
}

export function monthPlan(data, month, today = todayIso()) {
  const from = `${month}-01`;
  const to = monthEnd(from);
  const actual = between(data, from, to, BASE_CURRENCY);
  const incomes = (data.meta || []).filter((row) => row.id.startsWith("plan:income:") && !row.archived);
  const bills = (data.meta || []).filter((row) => row.id.startsWith("plan:bill:") && !row.archived);
  const plannedIncome = plannedTotal(incomes, month);
  const plannedBills = plannedTotal(bills, month);
  const budgets = (data.budgets || []).filter((b) => !b.archived && b.period === month && b.currency === BASE_CURRENCY);
  const overspent = budgets.map((budget) => {
    const used = spent(data, budget);
    return { budget, used, over: used > BigInt(budget.amountMinor) };
  }).filter((row) => row.over);
  const goal = resolveEmergencyFund(data);
  const saved = goal ? goalTotal(data.savings_allocations || [], goal.id) : 0n;
  const debts = (data.debts || []).filter((d) => !d.archived).map((debt) => ({
    id: debt.id,
    name: debt.name,
    currency: debt.currency,
    remaining: remaining(data.debt_entries || [], debt.id),
    paid: debtPaid(data.debt_entries || [], data.operations || [], debt.id)
  }));
  const day = today.slice(0, 7) === month ? Number(today.slice(8, 10)) : daysInMonth(from);
  return {
    month, actual, plannedIncome, plannedBills, incomes, bills, overspent, debts,
    emergency: goal ? { goal, saved, target: BigInt(goal.targetMinor) } : null,
    day,
    days: daysInMonth(from),
    // Available cash now, plus income still only planned, minus bills still only planned.
    // This is an estimate. It is not a ledger balance.
    estimateEnd: actual.income - actual.expense + plannedIncome - plannedBills
  };
}

export function historyMonths(today, count = 12) {
  const first = `${today.slice(0, 7)}-01`;
  return Array.from({ length: count }, (_, i) => addMonths(first, i - count + 1).slice(0, 7));
}
