const STORES = "meta operations accounts categories ledger_transactions savings_goals savings_allocations debts debt_entries budgets audit_log foods meal_logs workout_programs workout_sessions shopping_categories shopping_items shopping_checkouts shopping_checkout_lines".split(" ");
let opening;
function openDb() {
  return (opening ??= new Promise((resolve, reject) => {
    const req = indexedDB.open("my-assistant-db", 1);
    req.onupgradeneeded = () => {
      for (const name of STORES) {
        if (!req.result.objectStoreNames.contains(name)) {
          const s = req.result.createObjectStore(name, { keyPath: "id" });
          if (name === "operations") s.createIndex("by_reversesOperationId", "reversesOperationId", { unique: true });
          if (name === "ledger_transactions") s.createIndex("by_operationId", "operationId");
        }
      }
    };
    req.onsuccess = () => {
      const db = req.result;
      const missing = STORES.filter((n) => !db.objectStoreNames.contains(n));
      if (missing.length) { db.close(); return reject(new Error("An older database is incompatible. Nothing was changed.")); }
      db.onversionchange = () => db.close();
      resolve(db);
    };
    req.onerror = () => reject(req.error);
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
