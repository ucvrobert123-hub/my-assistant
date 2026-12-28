const V3_STORES = "meta operations accounts categories ledger_transactions savings_goals savings_allocations debts debt_entries budgets audit_log foods meal_logs workout_programs workout_sessions shopping_categories shopping_items shopping_checkouts shopping_checkout_lines shopping_lists reminders tasks notifications conversations".split(" ");
export const PROGRESS_STORES = ["journal_entries", "habits", "habit_completions", "milestones"];
const STORES = [...V3_STORES, ...PROGRESS_STORES];
export const DEFAULT_DB_NAME = "my-assistant-db";
export const DB_VERSION = 4;
let dbName = DEFAULT_DB_NAME;
let upgradeFault = null;
let opening;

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

function openDb() {
  return (opening ??= new Promise((resolve, reject) => {
    const req = indexedDB.open(dbName, DB_VERSION);
    let upgradeError = null;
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
    req.onsuccess = () => {
      const db = req.result;
      const missing = STORES.filter((n) => !db.objectStoreNames.contains(n));
      if (missing.length) {
        db.close();
        opening = undefined;
        return reject(new Error("An older database is incompatible. Nothing was changed."));
      }
      try {
        const bad = STORES.filter((n) => db.transaction(n, "readonly").objectStore(n).keyPath !== "id");
        if (bad.length) {
          db.close();
          opening = undefined;
          return reject(new Error(`Database store key is incompatible (${bad.join(", ")}). Nothing was changed.`));
        }
      } catch (e) {
        db.close();
        opening = undefined;
        return reject(e);
      }
      db.onversionchange = () => {
        db.close();
        opening = undefined;
      };
      resolve(db);
    };
    req.onerror = () => reject(upgradeError
      ? new Error(`The database update failed and was rolled back. Your records were not changed. (${upgradeError.message})`)
      : req.error);
    req.onblocked = () => reject(new Error("Close other My Assistant tabs, then reload."));
  }).catch((e) => { opening = undefined; throw e; }));
}

export async function run(stores, mode, work) {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(stores, mode);
    let result, failure;
    tx.oncomplete = () => resolve(result);
    tx.onerror = () => { failure = tx.error || failure; };
    tx.onabort = () => reject(failure || tx.error || new Error("Transaction aborted."));
    const fail = (e) => { failure = e instanceof Error ? e : new Error(String(e)); tx.abort(); };
    try { work(tx, (v) => (result = v), fail); } catch (e) { fail(e); }
  });
}
