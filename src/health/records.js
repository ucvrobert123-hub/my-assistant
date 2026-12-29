import { run } from "../core/db/client.js";
import { putRecord, requireId } from "../core/db/record.js";
import { assertCurrent, expectedRevision, stamp } from "../core/db/revision.js";

const normalize = (record) => {
  if (!record || typeof record !== "object") return record;
  if (typeof record.id === "string" && record.id.trim()) return record;
  if (typeof record.key === "string" && record.key.trim()) return { ...record, id: record.key };
  return record;
};

const kindOf = (name, record) => {
  const id = String(record?.id || "");
  if (id.startsWith("event:")) return "event";
  if (id.startsWith("goal:")) return "goal";
  if (id.startsWith("measure:")) return "measurement";
  if (id.startsWith("weight:")) return "weight record";
  if (id.startsWith("routine:")) return "routine";
  if (id.startsWith("plan:")) return "plan item";
  if (id === "profile" || id === "nutrition_targets" || id === "rules:config" || id === "backup:local") return "setting";
  if (name === "shopping_lists") return "shopping list";
  if (name === "shopping_items") return "shopping item";
  if (name === "foods") return "food";
  if (name === "meal_logs") return "meal";
  if (name === "workout_sessions") return "workout";
  if (name === "workout_programs") return "workout program";
  return "record";
};

export const all = (name) => run([name], "readonly", (tx, done) => {
  tx.objectStore(name).getAll().onsuccess = (e) => done((e.target.result || []).map(normalize));
});

/**
 * Writes a record. When `loaded` is given, the write is refused inside the transaction
 * if the stored revision is no longer the one that was loaded, or if the record is gone.
 */
export const save = (name, record, loaded) => {
  try { requireId(record); }
  catch (e) { return Promise.reject(e); }
  if (loaded === undefined) {
    return run([name], "readwrite", (tx) => { putRecord(tx.objectStore(name), record); });
  }
  return run([name], "readwrite", (tx, done, fail) => {
    const store = tx.objectStore(name);
    store.get(record.id).onsuccess = (e) => {
      try {
        const current = e.target.result;
        if (!current && expectedRevision(loaded)) throw new Error(`This ${kindOf(name, record)} is no longer stored. Reload it and save again.`);
        if (current) assertCurrent(current, loaded, kindOf(name, record));
        putRecord(store, stamp({ ...record, updatedAt: current?.updatedAt || record.updatedAt }));
      } catch (error) {
        fail(error);
      }
    };
  });
};

export const remove = (name, id, loaded) => run([name], "readwrite", (tx, done, fail) => {
  const store = tx.objectStore(name);
  if (loaded === undefined) {
    store.delete(id);
    return;
  }
  store.get(id).onsuccess = (e) => {
    try {
      assertCurrent(e.target.result, loaded, kindOf(name, { id }));
      store.delete(id);
    } catch (error) {
      fail(error);
    }
  };
});

/** Creates a record only when that id is still free. */
export const add = (name, record) => {
  try { requireId(record); }
  catch (e) { return Promise.reject(e); }
  const next = stamp(record);
  return run([name], "readwrite", (tx) => { tx.objectStore(name).add(next); }).then(() => next);
};
