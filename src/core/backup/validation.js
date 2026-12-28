import { DATA_VERSION } from "../version.js";

export const LEGACY_STORES = "meta operations accounts categories ledger_transactions savings_goals savings_allocations debts debt_entries budgets audit_log foods meal_logs workout_programs workout_sessions shopping_categories shopping_items shopping_checkouts shopping_checkout_lines".split(" ");
export const EXTRA_STORES = "shopping_lists reminders tasks notifications conversations".split(" ");
export const PROGRESS_STORES = "journal_entries habits habit_completions milestones".split(" ");
export const STORES = [...LEGACY_STORES, ...EXTRA_STORES, ...PROGRESS_STORES];
export const BACKUP_DB_VERSION = 4;
const SCHEMA_RECORD_ID = "app:schema";

// Each backup's checksum covers exactly the stores that existed when it was written,
// in that order, so older files keep verifying after new stores are added.
const CHECKSUM_STORES = {
  1: LEGACY_STORES,
  3: [...LEGACY_STORES, ...EXTRA_STORES],
  4: STORES
};

const FREQUENCY_TYPES = new Set(["daily", "days", "times_per_week", "weekly", "interval"]);
const HABIT_STATUSES = new Set(["active", "paused", "archived"]);
const COMPLETION_STATUSES = new Set(["done", "partial"]);
const MILESTONE_STATUSES = new Set(["planned", "in_progress", "completed", "paused", "cancelled"]);

export async function checksum(data) {
  const bytes = new TextEncoder().encode(JSON.stringify(data));
  const hash = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(hash), (b) => b.toString(16).padStart(2, "0")).join("");
}

const recordsOk = (rows) => Array.isArray(rows) && rows.every((r) => typeof r?.id === "string" && r.id.length > 0);
const isoDate = (value) => typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value);
const optionalNumber = (value) => value == null || (typeof value === "number" && Number.isFinite(value));

export function newerBackupError(dbVersion, appVersion = "") {
  return new Error(`Backup rejected: unsupported newer version. It was made by a newer version of My Assistant (database version ${dbVersion}${appVersion ? `, app v${appVersion}` : ""}). This version restores backups up to database version ${BACKUP_DB_VERSION}. Nothing was changed.`);
}

export async function validate(backup) {
  const check = (ok, message) => { if (!ok) throw new Error(`Backup rejected: ${message}. Nothing was changed.`); };
  check(backup && typeof backup === "object" && backup.app === "my-assistant", "this is not a My Assistant backup file");
  if (Number.isInteger(backup.dbVersion) && backup.dbVersion > BACKUP_DB_VERSION) throw newerBackupError(backup.dbVersion, backup.appVersion);
  check(backup.format === 1 && Object.hasOwn(CHECKSUM_STORES, backup.dbVersion), "unsupported file or version");
  check(backup.data && typeof backup.data === "object", "the file has no records, so it is incomplete");
  const data = { ...backup.data };
  check(LEGACY_STORES.every((n) => recordsOk(data[n])), "missing or malformed data, so the file is incomplete or damaged");
  for (const n of [...EXTRA_STORES, ...PROGRESS_STORES]) {
    if (data[n] == null) data[n] = [];
    check(recordsOk(data[n]), `malformed ${n} data`);
  }
  const checksumSource = backup.dbVersion === 1
    ? Object.fromEntries(LEGACY_STORES.map((n) => [n, backup.data[n]]))
    : Object.fromEntries(CHECKSUM_STORES[backup.dbVersion].map((n) => [n, data[n]]));
  check(backup.checksum === await checksum(checksumSource), "checksum does not match, so the file was changed or damaged");
  for (const n of STORES) {
    const seen = new Set();
    for (const r of data[n]) {
      check(!seen.has(r.id), `duplicate record id "${r.id}" in ${n}`);
      seen.add(r.id);
    }
  }
  const schema = data.meta.find((r) => r.id === SCHEMA_RECORD_ID);
  if (Number(schema?.dataVersion) > DATA_VERSION) throw newerBackupError(`${backup.dbVersion}, data format ${schema.dataVersion}`, backup.appVersion);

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

  check(data.journal_entries.every((e) => typeof e.title === "string" && e.title.trim() && isoDate(e.eventDate) && optionalNumber(e.value)), "invalid journal entry");
  check(data.habits.every((h) => typeof h.name === "string" && h.name.trim() && isoDate(h.startDate) && FREQUENCY_TYPES.has(h.frequency?.type) && (h.status == null || HABIT_STATUSES.has(h.status))), "invalid habit");
  const habits = ids("habits");
  check(data.habit_completions.every((c) => habits.has(c.habitId) && isoDate(c.date)), "habit completion without its habit");
  check(data.habit_completions.every((c) => (c.status == null || COMPLETION_STATUSES.has(c.status)) && optionalNumber(c.value)), "invalid habit completion");
  check(data.milestones.every((m) => typeof m.title === "string" && m.title.trim() && MILESTONE_STATUSES.has(m.status)), "invalid milestone");
  check(data.milestones.every((m) => optionalNumber(m.targetValue) && optionalNumber(m.currentValue) && optionalNumber(m.startValue) && (!m.completedDate || isoDate(m.completedDate))), "invalid milestone values");
  return data;
}

/** Record counts per area, used to show what a restore will bring back and what it replaces. */
export function summarizeData(data = {}) {
  const meta = data.meta || [];
  const count = (n) => (data[n] || []).length;
  const metaCount = (prefix) => meta.filter((m) => String(m.id).startsWith(prefix)).length;
  return [
    ["Finance entries", count("operations")],
    ["Accounts", count("accounts")],
    ["Savings goals", count("savings_goals")],
    ["Debts", count("debts")],
    ["Journal entries", count("journal_entries") + metaCount("journal:")],
    ["Habits", count("habits")],
    ["Habit records", count("habit_completions")],
    ["Milestones", count("milestones")],
    ["Personal goals", metaCount("goal:")],
    ["Tasks", count("tasks")],
    ["Reminders", count("reminders")],
    ["Shopping items", count("shopping_items")],
    ["Meals logged", count("meal_logs")],
    ["Workouts", count("workout_sessions")],
    ["Weight records", metaCount("weight:")]
  ];
}

export const totalRecords = (summary) => summary.reduce((n, [, c]) => n + c, 0);
