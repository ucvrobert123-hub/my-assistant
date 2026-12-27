import { DB_ERROR_CODES, DatabaseError } from "./errors.js";
import { runMigrations } from "./migrations.js";
import { DB_NAME, DB_VERSION } from "./schema.js";
import { isIndexedDbAvailable } from "./storage.js";

let cachedDbPromise = null;
let cachedDbInstance = null;

export function openDatabase({ name = DB_NAME, version = DB_VERSION, onBlocked } = {}) {
  if (!isIndexedDbAvailable()) {
    return Promise.reject(new DatabaseError(DB_ERROR_CODES.UNSUPPORTED, "IndexedDB is not available."));
  }
  return new Promise((resolve, reject) => {
    let request;
    try {
      request = indexedDB.open(name, version);
    } catch (err) {
      reject(new DatabaseError(DB_ERROR_CODES.OPEN_FAILED, `Failed to open "${name}".`, null, err));
      return;
    }
    request.onblocked = (event) => {
      if (typeof onBlocked === "function") onBlocked(event);
      reject(new DatabaseError(DB_ERROR_CODES.BLOCKED, `Database "${name}" upgrade blocked.`));
    };
    request.onupgradeneeded = (event) => {
      const db = request.result;
      const tx = request.transaction;
      try {
        runMigrations(db, tx, event.oldVersion, event.newVersion || version);
      } catch (err) {
        if (tx) tx.abort();
        reject(err instanceof DatabaseError ? err : new DatabaseError(DB_ERROR_CODES.MIGRATION_FAILED, "Migration failed.", null, err));
      }
    };
    request.onsuccess = () => {
      const db = request.result;
      db.onversionchange = () => {
        db.close();
        cachedDbInstance = null;
        cachedDbPromise = null;
      };
      resolve(db);
    };
    request.onerror = () => {
      reject(new DatabaseError(DB_ERROR_CODES.OPEN_FAILED, `Could not open "${name}".`, { error: request.error?.name || null }, request.error));
    };
  });
}

export async function getDatabase() {
  if (cachedDbInstance) return cachedDbInstance;
  if (!cachedDbPromise) {
    cachedDbPromise = openDatabase()
      .then((db) => { cachedDbInstance = db; return db; })
      .catch((err) => { cachedDbPromise = null; throw err; });
  }
  return cachedDbPromise;
}

export function closeDatabase() {
  if (cachedDbInstance) { cachedDbInstance.close(); cachedDbInstance = null; }
  cachedDbPromise = null;
}
