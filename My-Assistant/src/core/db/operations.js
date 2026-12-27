import { getDatabase } from "./client.js";
import { DB_ERROR_CODES, DatabaseError } from "./errors.js";
import { APPEND_ONLY_STORES, STORE_NAMES } from "./schema.js";

function assertKnownStore(storeName) {
  if (!Object.values(STORE_NAMES).includes(storeName)) {
    throw new DatabaseError(DB_ERROR_CODES.STORE_NOT_FOUND, `Unknown object store "${storeName}".`, { storeName });
  }
}

function assertMutableStore(storeName, action) {
  assertKnownStore(storeName);
  if (APPEND_ONLY_STORES.has(storeName)) {
    throw new DatabaseError(DB_ERROR_CODES.APPEND_ONLY_VIOLATION, `Store "${storeName}" is append-only; "${action}" is forbidden.`, { storeName, action });
  }
}

function reqToPromise(request, code, message, details = null) {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(new DatabaseError(code, message, details, request.error));
  });
}

function createTxAdapter(idbTx) {
  return {
    raw: idbTx,
    objectStore(storeName) { assertKnownStore(storeName); return idbTx.objectStore(storeName); },
    get(storeName, key) { return reqToPromise(this.objectStore(storeName).get(key), DB_ERROR_CODES.TRANSACTION_FAILED, `Failed get in "${storeName}".`, { key }); },
    getAll(storeName) { return reqToPromise(this.objectStore(storeName).getAll(), DB_ERROR_CODES.TRANSACTION_FAILED, `Failed getAll in "${storeName}".`); },
    getByIndex(storeName, indexName, key) {
      const store = this.objectStore(storeName);
      if (!store.indexNames.contains(indexName)) return Promise.reject(new DatabaseError(DB_ERROR_CODES.INDEX_NOT_FOUND, `Missing index "${indexName}".`));
      return reqToPromise(store.index(indexName).get(key), DB_ERROR_CODES.TRANSACTION_FAILED, `Failed getByIndex "${indexName}".`);
    },
    getAllByIndex(storeName, indexName, query) {
      const store = this.objectStore(storeName);
      if (!store.indexNames.contains(indexName)) return Promise.reject(new DatabaseError(DB_ERROR_CODES.INDEX_NOT_FOUND, `Missing index "${indexName}".`));
      return reqToPromise(store.index(indexName).getAll(query), DB_ERROR_CODES.TRANSACTION_FAILED, `Failed getAllByIndex "${indexName}".`);
    },
    add(storeName, value) { return reqToPromise(this.objectStore(storeName).add(value), DB_ERROR_CODES.TRANSACTION_FAILED, `Failed add in "${storeName}".`); },
    update(storeName, value) {
      assertMutableStore(storeName, "update");
      return reqToPromise(this.objectStore(storeName).put(value), DB_ERROR_CODES.TRANSACTION_FAILED, `Failed update in "${storeName}".`);
    },
    delete(storeName, key) {
      assertMutableStore(storeName, "delete");
      return reqToPromise(this.objectStore(storeName).delete(key), DB_ERROR_CODES.TRANSACTION_FAILED, `Failed delete in "${storeName}".`);
    }
  };
}

export async function runTransaction(storeNames, mode, work) {
  const stores = Array.isArray(storeNames) ? storeNames : [storeNames];
  for (const s of stores) assertKnownStore(s);
  const db = await getDatabase();
  return new Promise((resolve, reject) => {
    let idbTx;
    try { idbTx = db.transaction(stores, mode); }
    catch (err) { reject(new DatabaseError(DB_ERROR_CODES.TRANSACTION_FAILED, "Failed to start transaction.", { stores, mode }, err)); return; }
    let workResult, workError = null, settled = false;
    idbTx.oncomplete = () => { if (settled) return; settled = true; workError ? reject(workError) : resolve(workResult); };
    idbTx.onabort = () => { if (settled) return; settled = true; reject(workError || new DatabaseError(DB_ERROR_CODES.TRANSACTION_ABORTED, "Transaction aborted.", { stores }, idbTx.error)); };
    idbTx.onerror = () => { if (!workError) workError = new DatabaseError(DB_ERROR_CODES.TRANSACTION_FAILED, "Transaction error.", { stores }, idbTx.error); };
    Promise.resolve().then(() => work(createTxAdapter(idbTx))).then((res) => { workResult = res; }).catch((err) => { workError = err; try { idbTx.abort(); } catch {} });
  });
}

export const getByKey = (storeName, key) => runTransaction(storeName, "readonly", (tx) => tx.get(storeName, key));
export const getAll = (storeName) => runTransaction(storeName, "readonly", (tx) => tx.getAll(storeName));
export const getByIndex = (storeName, indexName, key) => runTransaction(storeName, "readonly", (tx) => tx.getByIndex(storeName, indexName, key));
export const getAllByIndex = (storeName, indexName, query) => runTransaction(storeName, "readonly", (tx) => tx.getAllByIndex(storeName, indexName, query));
export const addRecord = (storeName, value) => runTransaction(storeName, "readwrite", (tx) => tx.add(storeName, value));
export const updateRecord = (storeName, value) => { assertMutableStore(storeName, "update"); return runTransaction(storeName, "readwrite", (tx) => tx.update(storeName, value)); };
export const deleteRecord = (storeName, key) => { assertMutableStore(storeName, "delete"); return runTransaction(storeName, "readwrite", (tx) => tx.delete(storeName, key)); };
