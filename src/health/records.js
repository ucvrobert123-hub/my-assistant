import { run } from "../core/db/client.js";
import { putRecord, requireId } from "../core/db/record.js";
export const all = (name) => run([name], "readonly", (tx, done) => { tx.objectStore(name).getAll().onsuccess = (e) => done(e.target.result); });
export const save = (name, record) => {
  try { requireId(record); }
  catch (e) { return Promise.reject(e); }
  return run([name], "readwrite", (tx) => { putRecord(tx.objectStore(name), record); });
};
export const remove = (name, id) => run([name], "readwrite", (tx) => { tx.objectStore(name).delete(id); });
