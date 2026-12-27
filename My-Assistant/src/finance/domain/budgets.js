import { FINANCE_ERROR_CODES, FinanceError } from "./errors.js";
import { assertCurrency, assertPositiveMinorUnits, formatMinorToMajorString, fromBigIntMinor, toBigIntMinor } from "./money.js";
import { BUDGET_STATUSES, LEDGER_ENTRY_TYPES } from "./types.js";
import { validateNonEmptyString, validateOccurredOn, validateOptionalString } from "./validators.js";

const PERIOD_RE = /^\d{4}-(0[1-9]|1[0-2])$/;

export function validatePeriod(period) {
  if (typeof period !== "string" || !PERIOD_RE.test(period.trim())) throw new FinanceError(FINANCE_ERROR_CODES.INVALID_PERIOD, "Period must be YYYY-MM.");
  return period.trim();
}

export function getMonthDateRange(period) {
  const validPeriod = validatePeriod(period);
  const [y, m] = validPeriod.split("-").map(Number);
  const lastDay = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const mm = String(m).padStart(2, "0");
  return { period: validPeriod, startDate: `${y}-${mm}-01`, endDate: `${y}-${mm}-${String(lastDay).padStart(2, "0")}` };
}

export function validateDateRange(startDate, endDate) {
  const start = validateOccurredOn(startDate, "startDate");
  const end = validateOccurredOn(endDate, "endDate");
  if (start > end) throw new FinanceError(FINANCE_ERROR_CODES.INVALID_DATE, "startDate > endDate.");
  return { startDate: start, endDate: end };
}

export function rangesOverlap(aStart, aEnd, bStart, bEnd) { return aStart <= bEnd && bStart <= aEnd; }

export function listPeriodsInRange(startPeriod, endPeriod) {
  const start = validatePeriod(startPeriod);
  const end = validatePeriod(endPeriod);
  if (start > end) throw new FinanceError(FINANCE_ERROR_CODES.INVALID_PERIOD, "startPeriod > endPeriod.");
  let [y, m] = start.split("-").map(Number);
  const [ey, em] = end.split("-").map(Number);
  const out = [];
  while (y < ey || (y === ey && m <= em)) {
    out.push(`${y}-${String(m).padStart(2, "0")}`);
    if (++m > 12) { m = 1; y += 1; }
  }
  return out;
}

export function calculateUtilizationBasisPoints(spentMinor, limitMinor) {
  const spent = BigInt(spentMinor || 0);
  const limit = BigInt(limitMinor || 0);
  return limit > 0n ? Number((spent * 10000n) / limit) : 0;
}

export function formatBasisPointsPercent(bp) { return `${(Number(bp || 0) / 100).toFixed(2)}%`; }

export function resolveBudgetState(bp) {
  if (bp >= 10000) return "exceeded";
  if (bp >= 8000) return "warning";
  return "ok";
}

export function validateCreateBudgetInput(input) {
  if (!input || typeof input !== "object") throw new FinanceError(FINANCE_ERROR_CODES.INVALID_ARGUMENT, "Invalid budget input.");
  const period = validatePeriod(input.period);
  const range = getMonthDateRange(period);
  const startDate = input.startDate ? validateOccurredOn(input.startDate, "startDate") : range.startDate;
  const endDate = input.endDate ? validateOccurredOn(input.endDate, "endDate") : range.endDate;
  validateDateRange(startDate, endDate);
  return {
    categoryId: validateNonEmptyString(input.categoryId, "categoryId", { maxLength: 120 }),
    currency: assertCurrency(input.currency),
    limitAmountMinor: assertPositiveMinorUnits(input.limitAmountMinor, "limitAmountMinor"),
    period, startDate, endDate,
    title: validateOptionalString(input.title, "title", { maxLength: 160 }),
    notes: validateOptionalString(input.notes, "notes", { maxLength: 500 })
  };
}

export function isBudgetInUse(budget, ledgerEntries = []) {
  return ledgerEntries.some((e) => {
    if (e.categoryId !== budget.categoryId) return false;
    const d = e.occurredOn || e.occurredAt || "";
    return d >= budget.startDate && d <= budget.endDate && (e.type === LEDGER_ENTRY_TYPES.EXPENSE || e.type === LEDGER_ENTRY_TYPES.REVERSAL);
  });
}

export function validateUpdateBudgetInput(input, existing, inUse = false) {
  if (existing.status === BUDGET_STATUSES.ARCHIVED && (input.limitAmountMinor !== undefined || input.categoryId !== undefined || input.currency !== undefined || input.period !== undefined)) {
    throw new FinanceError(FINANCE_ERROR_CODES.BUDGET_ARCHIVED, "Archived budgets cannot change limits or structure.");
  }
  const nextCurrency = input.currency !== undefined ? assertCurrency(input.currency) : existing.currency;
  const nextCategoryId = input.categoryId !== undefined ? validateNonEmptyString(input.categoryId, "categoryId", { maxLength: 120 }) : existing.categoryId;
  if (inUse && (nextCurrency !== existing.currency || nextCategoryId !== existing.categoryId)) {
    throw new FinanceError(FINANCE_ERROR_CODES.BUDGET_IMMUTABLE_IN_USE, "Cannot edit currency/category of budget in use.");
  }
  const limitAmountMinor = input.limitAmountMinor !== undefined ? assertPositiveMinorUnits(input.limitAmountMinor, "limitAmountMinor") : existing.limitAmountMinor;
  const period = input.period !== undefined ? validatePeriod(input.period) : existing.period;
  const startDate = input.startDate !== undefined ? validateOccurredOn(input.startDate, "startDate") : existing.startDate;
  const endDate = input.endDate !== undefined ? validateOccurredOn(input.endDate, "endDate") : existing.endDate;
  validateDateRange(startDate, endDate);
  const title = input.title !== undefined ? validateOptionalString(input.title, "title", { maxLength: 160 }) : existing.title;
  const notes = input.notes !== undefined ? validateOptionalString(input.notes, "notes", { maxLength: 500 }) : existing.notes;
  return { ...existing, categoryId: nextCategoryId, currency: nextCurrency, limitAmountMinor, period, startDate, endDate, title, notes };
}

export function calculateBudgetMetrics(budget, ledgerEntries = []) {
  let spentBig = 0n, txCount = 0, mismatchCount = 0;
  for (const e of ledgerEntries) {
    if (e.categoryId !== budget.categoryId) continue;
    const d = e.occurredOn || e.occurredAt || "";
    if (d < budget.startDate || d > budget.endDate) continue;
    if (e.type !== LEDGER_ENTRY_TYPES.EXPENSE && e.type !== LEDGER_ENTRY_TYPES.REVERSAL) continue;
    if (e.currency !== budget.currency) { mismatchCount += 1; continue; }
    spentBig += -toBigIntMinor(e.amountMinor);
    txCount += 1;
  }
  const spentAmountMinor = fromBigIntMinor(spentBig, "spentAmountMinor");
  const availableAmountMinor = fromBigIntMinor(BigInt(budget.limitAmountMinor) - spentBig, "availableAmountMinor");
  const utilizationBasisPoints = calculateUtilizationBasisPoints(spentAmountMinor, budget.limitAmountMinor);
  return {
    currency: budget.currency, limitAmountMinor: budget.limitAmountMinor, limitFormatted: formatMinorToMajorString(budget.limitAmountMinor, budget.currency),
    spentAmountMinor, spentFormatted: formatMinorToMajorString(spentAmountMinor, budget.currency),
    availableAmountMinor, availableFormatted: formatMinorToMajorString(availableAmountMinor, budget.currency),
    utilizationBasisPoints, utilizationPercent: utilizationBasisPoints / 100, utilizationFormatted: formatBasisPointsPercent(utilizationBasisPoints),
    state: resolveBudgetState(utilizationBasisPoints), transactionCount: txCount, excludedCurrencyMismatch: { count: mismatchCount }
  };
}

export function buildCategorySummary({ startDate, endDate, currency = null, categories = [], budgets = [], ledgerEntries = [] }) {
  const map = new Map();
  for (const c of categories) map.set(c.id, { categoryId: c.id, categoryName: c.name, categoryType: c.type, budgetLimitMinor: 0, spentAmountMinor: 0, transactionCount: 0 });
  for (const b of budgets) {
    if (currency && b.currency !== currency) continue;
    if (!rangesOverlap(b.startDate, b.endDate, startDate, endDate)) continue;
    const item = map.get(b.categoryId);
    if (item) item.budgetLimitMinor = fromBigIntMinor(toBigIntMinor(item.budgetLimitMinor) + toBigIntMinor(b.limitAmountMinor));
  }
  for (const e of ledgerEntries) {
    if (!e.categoryId || (currency && e.currency !== currency)) continue;
    const d = e.occurredOn || e.occurredAt || "";
    if (d < startDate || d > endDate) continue;
    if (e.type !== LEDGER_ENTRY_TYPES.EXPENSE && e.type !== LEDGER_ENTRY_TYPES.REVERSAL) continue;
    const item = map.get(e.categoryId);
    if (item) {
      item.spentAmountMinor = fromBigIntMinor(toBigIntMinor(item.spentAmountMinor) - toBigIntMinor(e.amountMinor));
      item.transactionCount += 1;
    }
  }
  return Array.from(map.values());
}
