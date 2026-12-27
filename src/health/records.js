import { run } from "../core/db/client.js";
export const all = (name) => run([name], "readonly", (tx, done) => { tx.objectStore(name).getAll().onsuccess = (e) => done(e.target.result); });
export const save = (name, record) => run([name], "readwrite", (tx) => { tx.objectStore(name).put(record); });
export const remove = (name, id) => run([name], "readwrite", (tx) => { tx.objectStore(name).delete(id); });
