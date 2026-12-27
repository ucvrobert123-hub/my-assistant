import { FINANCE_ERROR_CODES, FinanceError } from "./errors.js";
import { assertCurrency, assertPositiveMinorUnits, formatMinorToMajorString, fromBigIntMinor, toBigIntMinor } from "./money.js";
import { ACCOUNT_STATUSES, SAVINGS_GOAL_STATUSES } from "./types.js";
import { validateNonEmptyString, validateOccurredOn, validateOptionalString } from "./validators.js";

export function validateCreateGoalInput(input) {
  if (!input || typeof input !== "object") throw new FinanceError(FINANCE_ERROR_CODES.INVALID_ARGUMENT, "Invalid goal input.");
  return {
    title: validateNonEmptyString(input.title, "title", { maxLength: 160 }),
    description: validateOptionalString(input.description, "description", { maxLength: 500 }),
    currency: assertCurrency(input.currency),
    targetAmountMinor: assertPositiveMinorUnits(input.targetAmountMinor, "targetAmountMinor"),
    targetDate: input.targetDate ? validateOccurredOn(input.targetDate, "targetDate") : null
  };
}

export function validateUpdateGoalInput(input, existing) {
  const title = input.title !== undefined ? validateNonEmptyString(input.title, "title", { maxLength: 160 }) : existing.title;
  const description = input.description !== undefined ? validateOptionalString(input.description, "description", { maxLength: 500 }) : existing.description;
  const targetAmountMinor = input.targetAmountMinor !== undefined ? assertPositiveMinorUnits(input.targetAmountMinor, "targetAmountMinor") : existing.targetAmountMinor;
  const targetDate = input.targetDate === undefined ? existing.targetDate : input.targetDate ? validateOccurredOn(input.targetDate, "targetDate") : null;
  const status = input.status !== undefined ? input.status : existing.status;
  if (!Object.values(SAVINGS_GOAL_STATUSES).includes(status)) throw new FinanceError(FINANCE_ERROR_CODES.INVALID_ARGUMENT, "Invalid goal status.");
  return { ...existing, title, description, targetAmountMinor, targetDate, status };
}

export function calculateGoalProgress(goal, allocations = []) {
  let allocatedBig = 0n;
  for (const entry of allocations) allocatedBig += toBigIntMinor(entry.amountMinor, "entry.amountMinor");
  if (allocatedBig < 0n) allocatedBig = 0n;
  const allocatedAmountMinor = fromBigIntMinor(allocatedBig, "allocatedAmountMinor");
  const targetBig = BigInt(goal.targetAmountMinor || 0);
  const remainingAmountMinor = fromBigIntMinor(targetBig > allocatedBig ? targetBig - allocatedBig : 0n, "remainingAmountMinor");
  const progressBasisPoints = targetBig > 0n ? Number((allocatedBig * 10000n) / targetBig) : 0;
  return {
    goalId: goal.id, currency: goal.currency, targetAmountMinor: goal.targetAmountMinor,
    targetFormatted: formatMinorToMajorString(goal.targetAmountMinor, goal.currency),
    allocatedAmountMinor, allocatedFormatted: formatMinorToMajorString(allocatedAmountMinor, goal.currency),
    remainingAmountMinor, remainingFormatted: formatMinorToMajorString(remainingAmountMinor, goal.currency),
    progressBasisPoints, progressPercent: progressBasisPoints / 100
  };
}

export function resolveGoalStatus(currentStatus, allocatedAmountMinor, targetAmountMinor) {
  if (currentStatus === SAVINGS_GOAL_STATUSES.ARCHIVED) return SAVINGS_GOAL_STATUSES.ARCHIVED;
  return toBigIntMinor(allocatedAmountMinor) >= toBigIntMinor(targetAmountMinor) ? SAVINGS_GOAL_STATUSES.COMPLETED : SAVINGS_GOAL_STATUSES.ACTIVE;
}

export function calculateAvailableForSavings({ currency, accounts = [], ledgerEntries = [], allocations = [] }) {
  const cur = assertCurrency(currency);
  const activeIds = new Set(accounts.filter((a) => a.currency === cur && a.status === ACCOUNT_STATUSES.ACTIVE).map((a) => a.id));
  let cashBig = 0n;
  for (const e of ledgerEntries) if (e.currency === cur && activeIds.has(e.accountId)) cashBig += toBigIntMinor(e.amountMinor);
  let allocBig = 0n;
  for (const a of allocations) if (a.currency === cur) allocBig += toBigIntMinor(a.amountMinor);
  const totalCashMinor = fromBigIntMinor(cashBig, "totalCashMinor");
  const totalAllocatedMinor = fromBigIntMinor(allocBig, "totalAllocatedMinor");
  const availableForSavingsMinor = fromBigIntMinor(cashBig - allocBig, "availableForSavingsMinor");
  return {
    currency: cur, totalCashMinor, totalCashFormatted: formatMinorToMajorString(totalCashMinor, cur),
    totalAllocatedMinor, totalAllocatedFormatted: formatMinorToMajorString(totalAllocatedMinor, cur),
    availableForSavingsMinor, availableForSavingsFormatted: formatMinorToMajorString(availableForSavingsMinor, cur)
  };
}

export function buildGoalTimeline(goal, allocations = []) {
  const sorted = [...allocations].sort((a, b) => (a.occurredOn || "").localeCompare(b.occurredOn || "") || (a.createdAt || "").localeCompare(b.createdAt || ""));
  return { goal, progress: calculateGoalProgress(goal, sorted), entries: sorted };
}
