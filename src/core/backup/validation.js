export const LEGACY_STORES = "meta operations accounts categories ledger_transactions savings_goals savings_allocations debts debt_entries budgets audit_log foods meal_logs workout_programs workout_sessions shopping_categories shopping_items shopping_checkouts shopping_checkout_lines".split(" ");
export const EXTRA_STORES = "shopping_lists reminders tasks notifications conversations".split(" ");
export const PROGRESS_STORES = "journal_entries habits habit_completions milestones".split(" ");
export const STORES = [...LEGACY_STORES, ...EXTRA_STORES, ...PROGRESS_STORES];
export const BACKUP_DB_VERSION = 4;

// Each backup's checksum covers exactly the stores that existed when it was written,
// in that order, so older files keep verifying after new stores are added.
const CHECKSUM_STORES = {
  1: LEGACY_STORES,
  3: [...LEGACY_STORES, ...EXTRA_STORES],
  4: STORES
};

export async function checksum(data) {
  const bytes = new TextEncoder().encode(JSON.stringify(data));
  const hash = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(hash), (b) => b.toString(16).padStart(2, "0")).join("");
}

const recordsOk = (rows) => Array.isArray(rows) && rows.every((r) => typeof r?.id === "string" && r.id.length > 0);
const isoDate = (value) => typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value);

export async function validate(backup) {
  const check = (ok, message) => { if (!ok) throw new Error(`Backup rejected: ${message}.`); };
  check(backup?.app === "my-assistant" && backup.format === 1 && Object.hasOwn(CHECKSUM_STORES, backup.dbVersion), "unsupported file or version");
  const data = { ...(backup.data || {}) };
  check(LEGACY_STORES.every((n) => recordsOk(data[n])), "missing or malformed data");
  for (const n of [...EXTRA_STORES, ...PROGRESS_STORES]) {
    if (data[n] == null) data[n] = [];
    check(recordsOk(data[n]), `malformed ${n} data`);
  }
  const checksumSource = backup.dbVersion === 1
    ? Object.fromEntries(LEGACY_STORES.map((n) => [n, backup.data[n]]))
    : Object.fromEntries(CHECKSUM_STORES[backup.dbVersion].map((n) => [n, data[n]]));
  check(backup.checksum === await checksum(checksumSource), "checksum does not match");
  const ids = (n) => new Set(data[n].map((r) => r.id));
  const operations = ids("operations"), accounts = ids("accounts");
  const knownCurrency = (code) => code === "EUR" || code === "RON";
  check(data.accounts.every((a) => typeof a.name === "string" && a.name.trim() && knownCurrency(a.currency)), "invalid account");
  check(data.ledger_transactions.every((r) => operations.has(r.operationId) && accounts.has(r.accountId) && Number.isSafeInteger(r.amountMinor) && knownCurrency(r.currency)), "invalid ledger entry");
  const debts = ids("debts");
  check(data.debts.every((d) => typeof d.name === "string" && knownCurrency(d.currency)), "invalid debt");
  check(data.debt_entries.every((r) => operations.has(r.operationId) && debts.has(r.debtId) && Number.isSafeInteger(r.deltaMinor)), "invalid debt entry");
  const goals = ids("savings_goals");
  check(data.savings_goals.every((g) => typeof g.name === "string" && knownCurrency(g.currency) && Number.isSafeInteger(g.targetMinor)), "invalid savings goal");
  check(data.savings_allocations.every((r) => operations.has(r.operationId) && goals.has(r.goalId) && Number.isSafeInteger(r.amountMinor)), "invalid savings entry");
  const used = new Set([...data.ledger_transactions, ...data.debt_entries, ...data.savings_allocations].map((r) => r.operationId));
  check([...operations].every((id) => used.has(id)), "operation without entries");
  const ledgerAccounts = new Set(data.ledger_transactions.map((r) => r.accountId));
  check(data.accounts.every((a) => ledgerAccounts.has(a.id) || a.currency === "EUR" || a.currency === "RON"), "account without a usable currency");

  check(data.journal_entries.every((e) => typeof e.title === "string" && e.title.trim() && isoDate(e.eventDate)), "invalid journal entry");
  check(data.habits.every((h) => typeof h.name === "string" && h.name.trim() && isoDate(h.startDate) && typeof h.frequency?.type === "string"), "invalid habit");
  const habits = ids("habits");
  check(data.habit_completions.every((c) => habits.has(c.habitId) && isoDate(c.date)), "habit completion without its habit");
  check(data.milestones.every((m) => typeof m.title === "string" && m.title.trim() && typeof m.status === "string"), "invalid milestone");
  return data;
}
