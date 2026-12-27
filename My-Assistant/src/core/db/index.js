import { closeDatabase, getDatabase, openDatabase } from "./client.js";
import { DB_VERSION, STORE_NAMES } from "./schema.js";

export { DB_ERROR_CODES, DatabaseError } from "./errors.js";
export { APPEND_ONLY_STORES, DB_NAME, DB_SCHEMA_V1, DB_VERSION, STORE_NAMES } from "./schema.js";
export { DB_MIGRATIONS, runMigrations } from "./migrations.js";
export { generateId, isIndexedDbAvailable } from "./storage.js";
export { closeDatabase, getDatabase, openDatabase } from "./client.js";
export { addRecord, deleteRecord, getAll, getAllByIndex, getByIndex, getByKey, runTransaction, updateRecord } from "./operations.js";

export async function initializeDatabase() {
  const db = await getDatabase();
  return {
    name: db.name,
    version: db.version ?? DB_VERSION,
    stores: Array.from(db.objectStoreNames),
    expectedStoreCount: Object.keys(STORE_NAMES).length
  };
}
