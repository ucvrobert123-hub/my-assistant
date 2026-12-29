import { buildBackup, encryptBackup, decryptBackup } from "./backup.js";
import { validate } from "./validation.js";

/*
 * Local backups live in a separate IndexedDB database, `my-assistant-local-backups`.
 * They are not the main records, and they are not a downloaded file.
 * If the browser clears site data, these copies disappear with the main database.
 * A downloaded password-protected file is still the copy that survives that.
 */

const DB_NAME = "my-assistant-local-backups";
const STORE = "snapshots";

function openArchive() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE, { keyPath: "id" });
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function txDone(tx) {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error || new Error("The local backup could not be saved."));
  });
}

export async function listLocalBackups() {
  const db = await openArchive();
  try {
    const rows = await new Promise((resolve, reject) => {
      const req = db.transaction(STORE, "readonly").objectStore(STORE).getAll();
      req.onsuccess = () => resolve(req.result || []);
      req.onerror = () => reject(req.error);
    });
    return rows.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  } finally {
    db.close();
  }
}

export async function saveLocalBackup(password, { automatic = false } = {}) {
  const backup = await buildBackup();
  const payload = await encryptBackup(backup, password);
  const row = {
    id: `local:${backup.exportedAt}:${crypto.randomUUID().slice(0, 8)}`,
    createdAt: backup.exportedAt,
    automatic: Boolean(automatic),
    appVersion: backup.appVersion,
    dbVersion: backup.dbVersion,
    payload
  };
  const db = await openArchive();
  try {
    const tx = db.transaction(STORE, "readwrite");
    tx.objectStore(STORE).put(row);
    await txDone(tx);
  } finally {
    db.close();
  }
  return row;
}

export async function readLocalBackup(id, password) {
  const db = await openArchive();
  let row;
  try {
    row = await new Promise((resolve, reject) => {
      const req = db.transaction(STORE, "readonly").objectStore(STORE).get(id);
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => reject(req.error);
    });
  } finally {
    db.close();
  }
  if (!row) throw new Error("That local backup is no longer stored.");
  const backup = await decryptBackup(row.payload, password);
  const data = await validate(backup);
  return { row, backup, data };
}

export async function deleteLocalBackup(id) {
  const db = await openArchive();
  try {
    const tx = db.transaction(STORE, "readwrite");
    tx.objectStore(STORE).delete(id);
    await txDone(tx);
  } finally {
    db.close();
  }
}

export async function pruneLocalBackups(keep) {
  const limit = Number(keep);
  if (!Number.isInteger(limit) || limit < 1) throw new Error("Keep at least one local backup.");
  const rows = await listLocalBackups();
  const extra = rows.slice(limit);
  for (const row of extra) await deleteLocalBackup(row.id);
  return extra.length;
}
