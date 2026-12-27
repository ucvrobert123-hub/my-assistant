import { FINANCE_ERROR_CODES, FinanceError } from "./errors.js";
import { assertCurrency, assertNonNegativeMinorUnits, assertPositiveMinorUnits } from "./money.js";
import { ACCOUNT_STATUSES, ACCOUNT_TYPES, CATEGORY_STATUSES, CATEGORY_TYPES } from "./types.js";

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export function validateNonEmptyString(value, fieldName, { maxLength = 200 } = {}) {
  if (typeof value !== "string") throw new FinanceError(FINANCE_ERROR_CODES.INVALID_ARGUMENT, `${fieldName} must be a string.`);
  const trimmed = value.trim();
  if (!trimmed) throw new FinanceError(FINANCE_ERROR_CODES.INVALID_ARGUMENT, `${fieldName} must not be empty.`);
  if (trimmed.length > maxLength) throw new FinanceError(FINANCE_ERROR_CODES.INVALID_ARGUMENT, `${fieldName} too long.`);
  return trimmed;
}

export function validateOptionalString(value, fieldName, { maxLength = 500 } = {}) {
  if (value === undefined || value === null) return "";
  if (typeof value !== "string") throw new FinanceError(FINANCE_ERROR_CODES.INVALID_ARGUMENT, `${fieldName} must be a string.`);
  const trimmed = value.trim();
  if (trimmed.length > maxLength) throw new FinanceError(FINANCE_ERROR_CODES.INVALID_ARGUMENT, `${fieldName} too long.`);
  return trimmed;
}

export function validateOccurredOn(value, fieldName = "occurredOn") {
  if (typeof value !== "string" || !DATE_RE.test(value.trim())) throw new FinanceError(FINANCE_ERROR_CODES.INVALID_DATE, `${fieldName} must be YYYY-MM-DD.`);
  const trimmed = value.trim();
  const [y, m, d] = trimmed.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== m - 1 || dt.getUTCDate() !== d) throw new FinanceError(FINANCE_ERROR_CODES.INVALID_DATE, `Invalid date: ${trimmed}.`);
  return trimmed;
}

export function validateReason(value) {
  const reason = validateNonEmptyString(value, "reason", { maxLength: 300 });
  if (reason.length < 2) throw new FinanceError(FINANCE_ERROR_CODES.INVALID_REASON, "Reason too short.");
  return reason;
}

export function validateCreateAccountInput(input) {
  if (!input || typeof input !== "object") throw new FinanceError(FINANCE_ERROR_CODES.INVALID_ARGUMENT, "Invalid account input.");
  return {
    name: validateNonEmptyString(input.name, "name", { maxLength: 120 }),
    type: Object.values(ACCOUNT_TYPES).includes(input.type) ? input.type : ACCOUNT_TYPES.OTHER,
    currency: assertCurrency(input.currency),
    notes: validateOptionalString(input.notes, "notes", { maxLength: 500 })
  };
}

export function validateUpdateAccountInput(input, existing) {
  const name = input.name !== undefined ? validateNonEmptyString(input.name, "name", { maxLength: 120 }) : existing.name;
  const type = input.type !== undefined ? input.type : existing.type;
  if (!Object.values(ACCOUNT_TYPES).includes(type)) throw new FinanceError(FINANCE_ERROR_CODES.INVALID_ARGUMENT, "Invalid account type.");
  const status = input.status !== undefined ? input.status : existing.status;
  if (!Object.values(ACCOUNT_STATUSES).includes(status)) throw new FinanceError(FINANCE_ERROR_CODES.INVALID_ARGUMENT, "Invalid account status.");
  const notes = input.notes !== undefined ? validateOptionalString(input.notes, "notes", { maxLength: 500 }) : existing.notes;
  return { ...existing, name, type, status, notes };
}

export function validateCreateCategoryInput(input) {
  if (!input || typeof input !== "object") throw new FinanceError(FINANCE_ERROR_CODES.INVALID_ARGUMENT, "Invalid category input.");
  const name = validateNonEmptyString(input.name, "name", { maxLength: 120 });
  if (!Object.values(CATEGORY_TYPES).includes(input.type)) throw new FinanceError(FINANCE_ERROR_CODES.INVALID_ARGUMENT, "Invalid category type.");
  const parentId = input.parentId ? validateNonEmptyString(input.parentId, "parentId", { maxLength: 120 }) : null;
  return { name, type: input.type, parentId };
}

export function validateUpdateCategoryInput(input, existing) {
  const name = input.name !== undefined ? validateNonEmptyString(input.name, "name", { maxLength: 120 }) : existing.name;
  const status = input.status !== undefined ? input.status : existing.status;
  if (!Object.values(CATEGORY_STATUSES).includes(status)) throw new FinanceError(FINANCE_ERROR_CODES.INVALID_ARGUMENT, "Invalid category status.");
  const parentId = input.parentId === undefined ? existing.parentId : input.parentId ? validateNonEmptyString(input.parentId, "parentId", { maxLength: 120 }) : null;
  return { ...existing, name, status, parentId };
}

export { assertNonNegativeMinorUnits, assertPositiveMinorUnits };
