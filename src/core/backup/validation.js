export const STORES = "meta operations accounts categories ledger_transactions savings_goals savings_allocations debts debt_entries budgets audit_log foods meal_logs workout_programs workout_sessions shopping_categories shopping_items shopping_checkouts shopping_checkout_lines".split(" ");

export async function checksum(data) {
  const bytes = new TextEncoder().encode(JSON.stringify(data));
  const hash = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(hash), (b) => b.toString(16).padStart(2, "0")).join("");
}

export async function validate(backup) {
  const check = (ok, message) => { if (!ok) throw new Error(`Backup rejected: ${message}.`); };
  check(backup?.app === "my-assistant" && backup.format === 1 && backup.dbVersion === 1, "unsupported file or version");
  const data = backup.data;
  check(data && STORES.every((n) => Array.isArray(data[n]) && data[n].every((r) => typeof r?.id === "string" && r.id.length > 0)), "missing or malformed data");
  check(backup.checksum === await checksum(data), "checksum does not match");
  const ids = (n) => new Set(data[n].map((r) => r.id));
  const operations = ids("operations"), accounts = ids("accounts");
  check(data.ledger_transactions.every((r) => operations.has(r.operationId) && accounts.has(r.accountId) && Number.isSafeInteger(r.amountMinor)), "invalid ledger entry");
  const debts = ids("debts");
  check(data.debt_entries.every((r) => operations.has(r.operationId) && debts.has(r.debtId) && Number.isSafeInteger(r.deltaMinor)), "invalid debt entry");
  const goals = ids("savings_goals");
  check(data.savings_allocations.every((r) => operations.has(r.operationId) && goals.has(r.goalId) && Number.isSafeInteger(r.amountMinor)), "invalid savings entry");
  const used = new Set([...data.ledger_transactions, ...data.debt_entries, ...data.savings_allocations].map((r) => r.operationId));
  check([...operations].every((id) => used.has(id)), "operation without entries");
  return data;
}
