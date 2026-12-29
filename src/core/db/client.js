import { APP_VERSION, DATA_VERSION } from "../version.js";
import { RESTORE_RECORD_ID, assertFormRestore, formGuardActive } from "./revision.js";

const V3_STORES = "meta operations accounts categories ledger_transactions savings_goals savings_allocations debts debt_entries budgets audit_log foods meal_logs workout_programs workout_sessions shopping_categories shopping_items shopping_checkouts shopping_checkout_lines shopping_lists reminders tasks notifications conversations".split(" ");
export const PROGRESS_STORES = ["journal_entries", "habits", "habit_completions", "milestones"];
const STORES = [...V3_STORES, ...PROGRESS_STORES];
export const DEFAULT_DB_NAME = "my-assistant-db";
export const DB_VERSION = 4;
export const SCHEMA_RECORD_ID = "app:schema";
export const TOO_NEW_EVENT = "my-assistant:database-too-new";
const BLOCKED_GRACE_MS = 5000;
let dbName = DEFAULT_DB_NAME;
let upgradeFault = null;
let opening;
let tooNew = null;

/**
 * Raised when the stored database belongs to a newer app version. The data is never
 * upgraded, rewritten or deleted in that case; every later read or write is refused too.
 */
export class DatabaseTooNewError extends Error {
  constructor(found, kind = "database") {
    const what = kind === "data" ? `data format ${found}` : `database version ${found}`;
    super(`The records on this device were saved by a newer version of My Assistant (${what}). This copy is v${APP_VERSION} and supports database version ${DB_VERSION}. Nothing was opened, changed, or deleted. Open the newest version of My Assistant to use these records.`);
    this.name = "DatabaseTooNewError";
    this.found = found;
    this.kind = kind;
  }
}

/** The refusal recorded for this page, or null while the database is compatible. */
export const databaseTooNew = () => tooNew;

function refuseNewer(error) {
  tooNew = error;
  try { globalThis.dispatchEvent?.(new CustomEvent(TOO_NEW_EVENT, { detail: { found: error.found, kind: error.kind } })); } catch { /* no window in workers */ }
  return error;
}

/** Reads the stored version without upgrading. Only used after a VersionError, so the database exists. */
function storedVersion(name) {
  return new Promise((resolve) => {
    const req = indexedDB.open(name);
    req.onupgradeneeded = () => { try { req.transaction.abort(); } catch { /* nothing to undo */ } };
    req.onsuccess = () => { const v = req.result.version; req.result.close(); resolve(v); };
    req.onerror = () => resolve(null);
  });
}

const INDEXES = {
  operations: [["by_reversesOperationId", "reversesOperationId", { unique: true }]],
  ledger_transactions: [["by_operationId", "operationId"]],
  journal_entries: [["by_eventDate", "eventDate"], ["by_type", "type"]],
  habits: [["by_status", "status"]],
  habit_completions: [["by_habitId", "habitId"], ["by_date", "date"], ["by_habit_date", ["habitId", "date"]]],
  milestones: [["by_status", "status"], ["by_category", "category"]]
};

function ensureIndexes(store, name) {
  for (const [index, keyPath, options] of INDEXES[name] || []) {
    if (!store.indexNames.contains(index)) store.createIndex(index, keyPath, options);
  }
}

/**
 * Points the client at another database, closing the current connection.
 * Used by tests so they never open the owner's `my-assistant-db`.
 * `fault` is called inside the upgrade transaction to prove a failed upgrade rolls back.
 */
export async function useDatabase(name = DEFAULT_DB_NAME, { fault = null } = {}) {
  const current = opening;
  opening = undefined;
  try { (await current)?.close(); } catch { /* connection never opened */ }
  dbName = name;
  upgradeFault = fault;
  tooNew = null;
}

export const databaseName = () => dbName;

function readStoreRows(store) {
  return new Promise((resolve, reject) => {
    const rows = [];
    const req = store.openCursor();
    req.onsuccess = () => {
      const cursor = req.result;
      if (!cursor) return resolve(rows);
      rows.push({ key: cursor.primaryKey, value: cursor.value });
      cursor.continue();
    };
    req.onerror = () => reject(req.error);
  });
}

function migratedRecord(row) {
  const value = row?.value;
  if (value && typeof value === "object" && !Array.isArray(value)) {
    const record = { ...value };
    if (typeof record.id !== "string" || !record.id.trim()) {
      if (typeof record.key === "string" && record.key.trim()) record.id = record.key;
      else if (typeof row.key === "string" || typeof row.key === "number") record.id = String(row.key);
    }
    return typeof record.id === "string" && record.id.trim() ? record : null;
  }
  if (typeof row?.key === "string" || typeof row?.key === "number") {
    return { id: String(row.key), value };
  }
  return null;
}

function migrateStore(db, tx, name, done, fail) {
  if (!db.objectStoreNames.contains(name)) {
    const created = db.createObjectStore(name, { keyPath: "id" });
    ensureIndexes(created, name);
    done();
    return;
  }
  const current = tx.objectStore(name);
  if (current.keyPath === "id") {
    ensureIndexes(current, name);
    done();
    return;
  }
  readStoreRows(current).then((rows) => {
    db.deleteObjectStore(name);
    const next = db.createObjectStore(name, { keyPath: "id" });
    ensureIndexes(next, name);
    for (const row of rows) {
      const record = migratedRecord(row);
      if (record) next.put(record);
    }
    done();
  }, fail);
}

function migrateStores(db, tx, names, index, done, fail) {
  if (index >= names.length) return done();
  migrateStore(db, tx, names[index], () => migrateStores(db, tx, names, index + 1, done, fail), fail);
}

/** Refuses data whose `meta` schema record names a newer data format, without writing anything. */
function checkDataFormat(db) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction("meta", "readonly");
    const req = tx.objectStore("meta").get(SCHEMA_RECORD_ID);
    req.onsuccess = () => {
      const found = Number(req.result?.dataVersion);
      resolve(Number.isFinite(found) && found > DATA_VERSION ? found : null);
    };
    req.onerror = () => reject(req.error);
  });
}

function openDb() {
  if (tooNew) return Promise.reject(tooNew);
  return (opening ??= new Promise((resolve, reject) => {
    const name = dbName;
    const req = indexedDB.open(name, DB_VERSION);
    let upgradeError = null;
    let settled = false;
    const fail = (error) => { settled = true; reject(error); };
    req.onupgradeneeded = (event) => {
      const db = req.result;
      const tx = req.transaction;
      const abort = (error) => {
        upgradeError = error instanceof Error ? error : new Error(String(error || "Upgrade failed."));
        try { tx.abort(); } catch { /* upgrade already finished */ }
      };
      // Version 4 only adds the Personal OS stores and indexes. Existing stores keep their records.
      migrateStores(db, tx, STORES, 0, () => {
        try { upgradeFault?.({ db, tx, oldVersion: event.oldVersion }); } catch (e) { abort(e); }
      }, abort);
    };
    req.onsuccess = async () => {
      const db = req.result;
      // A blocked open was already reported; this late connection must not stay open unwatched.
      if (settled) { db.close(); return; }
      // Set before any await, so an upgrade from another tab is never blocked by this connection.
      db.onversionchange = () => {
        db.close();
        opening = undefined;
      };
      const refuse = (error) => { db.close(); opening = undefined; fail(error); };
      const missing = STORES.filter((n) => !db.objectStoreNames.contains(n));
      if (missing.length) return refuse(new Error("An older database is incompatible. Nothing was changed."));
      try {
        const bad = STORES.filter((n) => db.transaction(n, "readonly").objectStore(n).keyPath !== "id");
        if (bad.length) return refuse(new Error(`Database store key is incompatible (${bad.join(", ")}). Nothing was changed.`));
        const newer = await checkDataFormat(db);
        if (newer != null) return refuse(refuseNewer(new DatabaseTooNewError(newer, "data")));
      } catch (e) {
        return refuse(e);
      }
      settled = true;
      resolve(db);
    };
    req.onerror = async () => {
      if (req.error?.name === "VersionError") {
        const found = await storedVersion(name);
        return fail(refuseNewer(new DatabaseTooNewError(found ?? `above ${DB_VERSION}`)));
      }
      fail(upgradeError
        ? new Error(`The database update failed and was rolled back. Your records were not changed. (${upgradeError.message})`)
        : req.error);
    };
    // "blocked" also fires for connections that are already closing, so it is often over within
    // milliseconds. Only a block that lasts is reported; the upgrade then still finishes on its own.
    req.onblocked = () => {
      setTimeout(() => {
        if (!settled) fail(new Error("Another My Assistant tab is still using the older database. Close or reload the other tabs, then reload this one. Nothing was changed."));
      }, BLOCKED_GRACE_MS);
    };
  }).catch((e) => { opening = undefined; throw e; }));
}

/** Opens the database once so the app can refuse to start before any screen reads or writes. */
export async function probeDatabase() {
  try {
    await openDb();
    return { ok: true };
  } catch (error) {
    return { ok: false, tooNew: error instanceof DatabaseTooNewError, error };
  }
}

export async function run(stores, mode, work, { skipRestoreGuard = false } = {}) {
  if (tooNew) throw tooNew;
  const db = await openDb();
  const guarded = mode === "readwrite" && !skipRestoreGuard && formGuardActive();
  const names = guarded && !stores.includes("meta") ? [...stores, "meta"] : stores;
  return new Promise((resolve, reject) => {
    const tx = db.transaction(names, mode);
    let result, failure;
    tx.oncomplete = () => resolve(result);
    tx.onerror = () => { failure = tx.error || failure; };
    tx.onabort = () => reject(failure || tx.error || new Error("Transaction aborted."));
    const fail = (e) => { failure = e instanceof Error ? e : new Error(String(e)); tx.abort(); };
    const start = () => {
      try { work(tx, (v) => (result = v), fail); } catch (e) { fail(e); }
    };
    if (!guarded) return start();
    const req = tx.objectStore("meta").get(RESTORE_RECORD_ID);
    req.onsuccess = () => {
      try { assertFormRestore(req.result?.restoreId || ""); start(); }
      catch (e) { fail(e); }
    };
    req.onerror = () => fail(req.error);
  });
}
