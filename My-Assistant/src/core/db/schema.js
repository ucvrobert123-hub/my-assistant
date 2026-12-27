export const DB_NAME = "my-assistant-db";
export const DB_VERSION = 1;

export const STORE_NAMES = Object.freeze({
  META: "meta",
  OPERATIONS: "operations",
  ACCOUNTS: "accounts",
  CATEGORIES: "categories",
  LEDGER_TRANSACTIONS: "ledger_transactions",
  SAVINGS_GOALS: "savings_goals",
  SAVINGS_ALLOCATIONS: "savings_allocations",
  DEBTS: "debts",
  DEBT_ENTRIES: "debt_entries",
  BUDGETS: "budgets",
  AUDIT_LOG: "audit_log",
  FOODS: "foods",
  MEAL_LOGS: "meal_logs",
  WORKOUT_PROGRAMS: "workout_programs",
  WORKOUT_SESSIONS: "workout_sessions",
  SHOPPING_CATEGORIES: "shopping_categories",
  SHOPPING_ITEMS: "shopping_items",
  SHOPPING_CHECKOUTS: "shopping_checkouts",
  SHOPPING_CHECKOUT_LINES: "shopping_checkout_lines"
});

export const APPEND_ONLY_STORES = Object.freeze(
  new Set([
    STORE_NAMES.OPERATIONS,
    STORE_NAMES.LEDGER_TRANSACTIONS,
    STORE_NAMES.SAVINGS_ALLOCATIONS,
    STORE_NAMES.DEBT_ENTRIES,
    STORE_NAMES.AUDIT_LOG,
    STORE_NAMES.SHOPPING_CHECKOUTS,
    STORE_NAMES.SHOPPING_CHECKOUT_LINES
  ])
);

export const DB_SCHEMA_V1 = Object.freeze({
  [STORE_NAMES.META]: { keyPath: "key", indexes: [] },
  [STORE_NAMES.OPERATIONS]: {
    keyPath: "id",
    indexes: [
      { name: "by_idempotencyKey", keyPath: "idempotencyKey", unique: true },
      { name: "by_type", keyPath: "type", unique: false },
      { name: "by_accountId", keyPath: "accountId", unique: false },
      { name: "by_occurredOn", keyPath: "occurredOn", unique: false }
    ]
  },
  [STORE_NAMES.ACCOUNTS]: {
    keyPath: "id",
    indexes: [
      { name: "by_currency", keyPath: "currency", unique: false },
      { name: "by_status", keyPath: "status", unique: false },
      { name: "by_type", keyPath: "type", unique: false }
    ]
  },
  [STORE_NAMES.CATEGORIES]: {
    keyPath: "id",
    indexes: [
      { name: "by_type", keyPath: "type", unique: false },
      { name: "by_status", keyPath: "status", unique: false },
      { name: "by_parentId", keyPath: "parentId", unique: false }
    ]
  },
  [STORE_NAMES.LEDGER_TRANSACTIONS]: {
    keyPath: "id",
    indexes: [
      { name: "by_accountId", keyPath: "accountId", unique: false },
      { name: "by_operationId", keyPath: "operationId", unique: false },
      { name: "by_categoryId", keyPath: "categoryId", unique: false },
      { name: "by_occurredAt", keyPath: "occurredAt", unique: false }
    ]
  },
  [STORE_NAMES.SAVINGS_GOALS]: {
    keyPath: "id",
    indexes: [
      { name: "by_currency", keyPath: "currency", unique: false },
      { name: "by_status", keyPath: "status", unique: false }
    ]
  },
  [STORE_NAMES.SAVINGS_ALLOCATIONS]: {
    keyPath: "id",
    indexes: [
      { name: "by_goalId", keyPath: "goalId", unique: false },
      { name: "by_operationId", keyPath: "operationId", unique: false },
      { name: "by_occurredAt", keyPath: "occurredAt", unique: false }
    ]
  },
  [STORE_NAMES.DEBTS]: {
    keyPath: "id",
    indexes: [
      { name: "by_direction", keyPath: "direction", unique: false },
      { name: "by_type", keyPath: "type", unique: false },
      { name: "by_status", keyPath: "status", unique: false },
      { name: "by_currency", keyPath: "currency", unique: false }
    ]
  },
  [STORE_NAMES.DEBT_ENTRIES]: {
    keyPath: "id",
    indexes: [
      { name: "by_debtId", keyPath: "debtId", unique: false },
      { name: "by_operationId", keyPath: "operationId", unique: false },
      { name: "by_occurredAt", keyPath: "occurredAt", unique: false }
    ]
  },
  [STORE_NAMES.BUDGETS]: {
    keyPath: "id",
    indexes: [
      { name: "by_period", keyPath: "period", unique: false },
      { name: "by_categoryId", keyPath: "categoryId", unique: false },
      { name: "by_currency", keyPath: "currency", unique: false },
      { name: "by_period_category", keyPath: ["period", "categoryId"], unique: true }
    ]
  },
  [STORE_NAMES.AUDIT_LOG]: {
    keyPath: "id",
    indexes: [
      { name: "by_entity", keyPath: ["entityType", "entityId"], unique: false },
      { name: "by_operationId", keyPath: "operationId", unique: false },
      { name: "by_createdAt", keyPath: "createdAt", unique: false }
    ]
  },
  [STORE_NAMES.FOODS]: { keyPath: "id", indexes: [{ name: "by_name", keyPath: "name", unique: false }] },
  [STORE_NAMES.MEAL_LOGS]: { keyPath: "id", indexes: [{ name: "by_date", keyPath: "date", unique: false }] },
  [STORE_NAMES.WORKOUT_PROGRAMS]: { keyPath: "id", indexes: [{ name: "by_status", keyPath: "status", unique: false }] },
  [STORE_NAMES.WORKOUT_SESSIONS]: { keyPath: "id", indexes: [{ name: "by_date", keyPath: "date", unique: false }] },
  [STORE_NAMES.SHOPPING_CATEGORIES]: { keyPath: "id", indexes: [{ name: "by_name", keyPath: "name", unique: false }] },
  [STORE_NAMES.SHOPPING_ITEMS]: { keyPath: "id", indexes: [{ name: "by_categoryId", keyPath: "categoryId", unique: false }] },
  [STORE_NAMES.SHOPPING_CHECKOUTS]: { keyPath: "id", indexes: [{ name: "by_occurredAt", keyPath: "occurredAt", unique: false }] },
  [STORE_NAMES.SHOPPING_CHECKOUT_LINES]: { keyPath: "id", indexes: [{ name: "by_checkoutId", keyPath: "checkoutId", unique: false }] }
});
