import { FINANCE_ERROR_CODES, FinanceError } from "./errors.js";
import { assertCurrency, assertPositiveMinorUnits, formatMinorToMajorString, fromBigIntMinor, toBigIntMinor } from "./money.js";
import { DEBT_ENTRY_TYPES, DEBT_STATUSES, DEBT_TYPES } from "./types.js";
import { validateNonEmptyString, validateOccurredOn, validateOptionalString } from "./validators.js";

export function validateCreateDebtInput(input) {
  if (!input || typeof input !== "object") throw new FinanceError(FINANCE_ERROR_CODES.INVALID_ARGUMENT, "Invalid debt input.");
  if (!Object.values(DEBT_TYPES).includes(input.type)) throw new FinanceError(FINANCE_ERROR_CODES.INVALID_ARGUMENT, "Invalid debt type.");
  return {
    title: validateNonEmptyString(input.title, "title", { maxLength: 160 }),
    description: validateOptionalString(input.description, "description", { maxLength: 500 }),
    type: input.type,
    currency: assertCurrency(input.currency),
    initialAmountMinor: assertPositiveMinorUnits(input.initialAmountMinor, "initialAmountMinor"),
    counterparty: validateOptionalString(input.counterparty, "counterparty", { maxLength: 160 }),
    dueDate: input.dueDate ? validateOccurredOn(input.dueDate, "dueDate") : null
  };
}

export function validateUpdateDebtInput(input, existing) {
  const title = input.title !== undefined ? validateNonEmptyString(input.title, "title", { maxLength: 160 }) : existing.title;
  const description = input.description !== undefined ? validateOptionalString(input.description, "description", { maxLength: 500 }) : existing.description;
  const counterparty = input.counterparty !== undefined ? validateOptionalString(input.counterparty, "counterparty", { maxLength: 160 }) : existing.counterparty;
  const dueDate = input.dueDate === undefined ? existing.dueDate : input.dueDate ? validateOccurredOn(input.dueDate, "dueDate") : null;
  const status = input.status !== undefined ? input.status : existing.status;
  if (!Object.values(DEBT_STATUSES).includes(status)) throw new FinanceError(FINANCE_ERROR_CODES.INVALID_ARGUMENT, "Invalid debt status.");
  return { ...existing, title, description, counterparty, dueDate, status };
}

export function calculateDebtBalance(debt, entries = []) {
  let remainingBig = 0n;
  let repaidBig = 0n;
  for (const entry of entries) {
    const amt = toBigIntMinor(entry.amountMinor, "entry.amountMinor");
    if (entry.type === DEBT_ENTRY_TYPES.OPENING) remainingBig += amt;
    else if (entry.type === DEBT_ENTRY_TYPES.REPAYMENT) { remainingBig += amt; repaidBig += -amt; }
    else if (entry.type === DEBT_ENTRY_TYPES.ADJUSTMENT || entry.type === DEBT_ENTRY_TYPES.REVERSAL) remainingBig += amt;
  }
  if (remainingBig < 0n) remainingBig = 0n;
  const remainingAmountMinor = fromBigIntMinor(remainingBig, "remainingAmountMinor");
  const repaidAmountMinor = fromBigIntMinor(repaidBig < 0n ? 0n : repaidBig, "repaidAmountMinor");
  return {
    debtId: debt.id, currency: debt.currency, initialAmountMinor: debt.initialAmountMinor,
    remainingAmountMinor, remainingFormatted: formatMinorToMajorString(remainingAmountMinor, debt.currency),
    repaidAmountMinor, repaidFormatted: formatMinorToMajorString(repaidAmountMinor, debt.currency),
    isSettled: remainingBig === 0n
  };
}

export function resolveDebtStatus(currentStatus, remainingAmountMinor) {
  if (currentStatus === DEBT_STATUSES.ARCHIVED) return DEBT_STATUSES.ARCHIVED;
  return toBigIntMinor(remainingAmountMinor) === 0n ? DEBT_STATUSES.SETTLED : DEBT_STATUSES.ACTIVE;
}

export function buildDebtTimeline(debt, entries = []) {
  const sorted = [...entries].sort((a, b) => (a.occurredOn || "").localeCompare(b.occurredOn || "") || (a.createdAt || "").localeCompare(b.createdAt || ""));
  return { debt, balance: calculateDebtBalance(debt, sorted), entries: sorted };
}
