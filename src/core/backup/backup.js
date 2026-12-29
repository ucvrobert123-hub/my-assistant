import { run } from "../db/client.js";
import { save } from "../../health/records.js";
import { emit } from "../events.js";
import { APP_VERSION } from "../version.js";
import { STORES, BACKUP_DB_VERSION, checksum, validate, newerBackupError, summarizeData, totalRecords } from "./validation.js";

const encoder = new TextEncoder();
const decoder = new TextDecoder();
const ITERATIONS = 210000;

function toB64(bytes) {
  let binary = "";
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  return btoa(binary);
}
const fromB64 = (text) => Uint8Array.from(atob(text), (c) => c.charCodeAt(0));

async function deriveKey(password, salt, iterations) {
  const base = await crypto.subtle.importKey("raw", encoder.encode(password), "PBKDF2", false, ["deriveKey"]);
  return crypto.subtle.deriveKey(
    { name: "PBKDF2", salt, iterations, hash: "SHA-256" },
    base,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"]
  );
}

async function readAll() {
  return run(STORES, "readonly", (tx, done, fail) => {
    const out = {};
    let left = STORES.length;
    for (const n of STORES) {
      out[n] = [];
      const req = tx.objectStore(n).getAll();
      req.onsuccess = (e) => {
        out[n] = e.target.result || [];
        if (--left === 0) done(out);
      };
      req.onerror = () => fail(req.error);
    }
  });
}

export async function buildBackup() {
  const data = await readAll();
  return { app: "my-assistant", format: 1, dbVersion: BACKUP_DB_VERSION, appVersion: APP_VERSION, exportedAt: new Date().toISOString(), data, checksum: await checksum(data) };
}

/** Counts of the records stored on this device, in the same areas as `summarizeData`. */
export async function currentSummary() {
  return summarizeData(await readAll());
}

/** Counts user records only; settings rows such as the owner name do not need a safety copy. */
export const hasUserRecords = (summary) => totalRecords(summary) > 0;

/** Parses a chosen file. Empty, truncated or non-JSON files get a readable message. */
export function parseBackupText(text) {
  if (!String(text ?? "").trim()) throw new Error("The backup file is empty. Nothing was changed.");
  try {
    return JSON.parse(text);
  } catch {
    throw new Error("This file is not a readable My Assistant backup. It may be incomplete or damaged. Nothing was changed.");
  }
}

/**
 * Checks the outside of a file before asking for its password: is it a My Assistant
 * backup, and was it made by a version this app can restore?
 */
export function inspectBackupFile(file) {
  if (!file || typeof file !== "object" || file.app !== "my-assistant") {
    throw new Error("This file is not a My Assistant backup. Nothing was changed.");
  }
  if (Number.isInteger(file.dbVersion) && file.dbVersion > BACKUP_DB_VERSION) throw newerBackupError(file.dbVersion, file.appVersion);
  if (Number(file.format) > 2) throw newerBackupError(`unknown (file format ${file.format})`, file.appVersion);
  if (file.format === 2 && !file.encrypted) throw new Error("This backup file is damaged. Nothing was changed.");
  return {
    encrypted: file.format === 2 && Boolean(file.encrypted),
    exportedAt: typeof file.exportedAt === "string" ? file.exportedAt : "",
    appVersion: typeof file.appVersion === "string" ? file.appVersion : "",
    dbVersion: Number.isInteger(file.dbVersion) ? file.dbVersion : null
  };
}

export async function encryptBackup(backup, password) {
  if (!password || password.length < 8) throw new Error("Use a password with at least 8 characters.");
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await deriveKey(password, salt, ITERATIONS);
  const cipher = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, encoder.encode(JSON.stringify(backup))));
  return {
    app: "my-assistant",
    format: 2,
    encrypted: true,
    kdf: "PBKDF2-SHA-256",
    iterations: ITERATIONS,
    salt: toB64(salt),
    iv: toB64(iv),
    ciphertext: toB64(cipher),
    exportedAt: backup.exportedAt,
    appVersion: backup.appVersion || APP_VERSION,
    dbVersion: backup.dbVersion
  };
}

export async function decryptBackup(file, password) {
  if (file?.format !== 2 || !file.encrypted) return file;
  if (!password) throw new Error("Enter the backup password.");
  try {
    const key = await deriveKey(password, fromB64(file.salt), file.iterations || ITERATIONS);
    const plain = await crypto.subtle.decrypt({ name: "AES-GCM", iv: fromB64(file.iv) }, key, fromB64(file.ciphertext));
    return JSON.parse(decoder.decode(plain));
  } catch {
    throw new Error("The password is wrong, or the backup file is damaged. Nothing was changed.");
  }
}

function download(payload, exportedAt) {
  const name = `my-assistant-${exportedAt.replace(/[:.]/g, "-")}.json`;
  const url = URL.createObjectURL(new Blob([JSON.stringify(payload)], { type: "application/json" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.rel = "noopener";
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
  return name;
}

/** Decrypts and checks a backup without changing any record. */
export async function verifyBackupPayload(payload, password) {
  const backup = await decryptBackup(payload, password);
  const data = await validate(backup);
  return { backup, data, summary: summarizeData(data) };
}

export async function exportBackup(password) {
  if (!password) throw new Error("Choose a backup password.");
  const backup = await buildBackup();
  const payload = await encryptBackup(backup, password);
  await verifyBackupPayload(payload, password);
  const fileName = download(payload, backup.exportedAt);
  try {
    await save("meta", { id: "backup:last", exportedAt: backup.exportedAt, encrypted: true, fileName });
    emit("backup.exported", { exportedAt: backup.exportedAt });
  } catch {}
  return { ...backup, fileName };
}

/** Replaces every store in one transaction. Stores missing from older backups restore as empty. */
export async function restore(data) {
  await run(STORES, "readwrite", (tx) => {
    for (const n of STORES) {
      const store = tx.objectStore(n);
      store.clear();
      for (const record of data[n] || []) {
        if (!record || typeof record.id !== "string" || !record.id.trim()) {
          throw new Error(`Backup record in ${n} is missing an id.`);
        }
        store.add(record);
      }
    }
    tx.objectStore("meta").put({
      id: "app:restore",
      restoreId: crypto.randomUUID(),
      restoredAt: new Date().toISOString()
    });
  }, { skipRestoreGuard: true });
  emit("backup.restored", {});
}
export { validate, summarizeData };
