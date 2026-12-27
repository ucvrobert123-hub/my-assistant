export const SUPPORTED_CURRENCIES = Object.freeze(["RON", "EUR"]);
export const ACCOUNT_TYPES = Object.freeze({ CASH: "cash", BANK: "bank", CARD: "card", SAVINGS: "savings", OTHER: "other" });
export const ACCOUNT_STATUSES = Object.freeze({ ACTIVE: "active", ARCHIVED: "archived" });
export const CATEGORY_TYPES = Object.freeze({ INCOME: "income", EXPENSE: "expense" });
export const CATEGORY_STATUSES = Object.freeze({ ACTIVE: "active", ARCHIVED: "archived" });
export const BUDGET_STATUSES = Object.freeze({ ACTIVE: "active", ARCHIVED: "archived" });
export const DEBT_TYPES = Object.freeze({ PAYABLE: "payable", RECEIVABLE: "receivable" });
export const DEBT_STATUSES = Object.freeze({ ACTIVE: "active", SETTLED: "settled", ARCHIVED: "archived" });
export const DEBT_ENTRY_TYPES = Object.freeze({ OPENING: "opening", REPAYMENT: "repayment", ADJUSTMENT: "adjustment", REVERSAL: "reversal" });
export const SAVINGS_GOAL_STATUSES = Object.freeze({ ACTIVE: "active", COMPLETED: "completed", ARCHIVED: "archived" });
export const SAVINGS_ENTRY_TYPES = Object.freeze({ ALLOCATION: "allocation", WITHDRAWAL: "withdrawal", REVERSAL: "reversal" });
export const OPERATION_TYPES = Object.freeze({
  OPENING_BALANCE: "opening_balance", INCOME: "income", EXPENSE: "expense", TRANSFER: "transfer",
  FX_CONVERSION: "fx_conversion", CASH_ADJUSTMENT: "cash_adjustment", BUDGET_CREATED: "budget_created",
  DEBT_CREATED: "debt_created", DEBT_REPAYMENT: "debt_repayment", DEBT_ADJUSTMENT: "debt_adjustment",
  SAVINGS_ALLOCATION: "savings_allocation", SAVINGS_WITHDRAWAL: "savings_withdrawal", REVERSAL: "reversal"
});
export const OPERATION_STATUSES = Object.freeze({ POSTED: "posted" });
export const LEDGER_ENTRY_TYPES = Object.freeze({
  OPENING_BALANCE: "opening_balance", INCOME: "income", EXPENSE: "expense", TRANSFER_OUT: "transfer_out",
  TRANSFER_IN: "transfer_in", FX_OUT: "fx_out", FX_IN: "fx_in", CASH_ADJUSTMENT: "cash_adjustment",
  DEBT_PAYMENT: "debt_payment", DEBT_COLLECTION: "debt_collection", REVERSAL: "reversal"
});
export const AUDIT_ACTIONS = Object.freeze({
  ACCOUNT_CREATED: "account_created", ACCOUNT_UPDATED: "account_updated", OPENING_BALANCE_POSTED: "opening_balance_posted",
  CATEGORY_CREATED: "category_created", CATEGORY_UPDATED: "category_updated", INCOME_POSTED: "income_posted",
  EXPENSE_POSTED: "expense_posted", TRANSFER_POSTED: "transfer_posted", FX_CONVERSION_POSTED: "fx_conversion_posted",
  CASH_ADJUSTMENT_POSTED: "cash_adjustment_posted", OPERATION_REVERSED: "operation_reversed", BUDGET_CREATED: "budget_created",
  BUDGET_UPDATED: "budget_updated", BUDGET_ARCHIVED: "budget_archived", DEBT_CREATED: "debt_created",
  DEBT_UPDATED: "debt_updated", DEBT_REPAYMENT_POSTED: "debt_repayment_posted", DEBT_ADJUSTMENT_POSTED: "debt_adjustment_posted",
  SAVINGS_GOAL_CREATED: "savings_goal_created", SAVINGS_GOAL_UPDATED: "savings_goal_updated",
  SAVINGS_ALLOCATION_POSTED: "savings_allocation_posted", SAVINGS_WITHDRAWAL_POSTED: "savings_withdrawal_posted"
});
