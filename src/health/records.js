import { run } from "../core/db/client.js";
import { putRecord, requireId } from "../core/db/record.js";
const normalize = (record) => {
  if (!record || typeof record !== "object") return record;
  if (typeof record.id === "string" && record.id.trim()) return record;
  if (typeof record.key === "string" && record.key.trim()) return { ...record, id: record.key };
  return record;
};
export const all = (name) => run([name], "readonly", (tx, done) => {
  tx.objectStore(name).getAll().onsuccess = (e) => done((e.target.result || []).map(normalize));
});
export const save = (name, record) => {
  try { requireId(record); }
  catch (e) { return Promise.reject(e); }
  return run([name], "readwrite", (tx) => { putRecord(tx.objectStore(name), record); });
};
export const remove = (name, id) => run([name], "readwrite", (tx) => { tx.objectStore(name).delete(id); });
