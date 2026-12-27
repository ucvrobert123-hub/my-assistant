import { DB_SCHEMA_V1, STORE_NAMES } from "./schema.js";
import { DB_ERROR_CODES, DatabaseError } from "./errors.js";

function applyStoreSchema(db, tx, storeName, spec) {
  let store;
  if (!db.objectStoreNames.contains(storeName)) {
    store = db.createObjectStore(storeName, { keyPath: spec.keyPath });
  } else {
    store = tx.objectStore(storeName);
  }
  for (const idx of spec.indexes || []) {
    if (!store.indexNames.contains(idx.name)) {
      store.createIndex(idx.name, idx.keyPath, { unique: Boolean(idx.unique) });
    }
  }
}

export const DB_MIGRATIONS = Object.freeze({
  1(db, tx) {
    for (const storeName of Object.values(STORE_NAMES)) {
      const spec = DB_SCHEMA_V1[storeName];
      if (!spec) {
        throw new DatabaseError(DB_ERROR_CODES.MIGRATION_FAILED, `Missing schema v1 definition for store "${storeName}".`);
      }
      applyStoreSchema(db, tx, storeName, spec);
    }
  }
});

export function runMigrations(db, tx, oldVersion, newVersion) {
  const from = Math.max(0, Number(oldVersion) || 0);
  const to = Number(newVersion) || 1;
  for (let version = from + 1; version <= to; version += 1) {
    const migration = DB_MIGRATIONS[version];
    if (typeof migration === "function") migration(db, tx);
  }
}
