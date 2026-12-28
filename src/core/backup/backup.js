import { run } from "../db/client.js";
import { save } from "../../health/records.js";
import { STORES, BACKUP_DB_VERSION, checksum, validate } from "./validation.js";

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
  return { app: "my-assistant", format: 1, dbVersion: BACKUP_DB_VERSION, exportedAt: new Date().toISOString(), data, checksum: await checksum(data) };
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
    exportedAt: backup.exportedAt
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
    throw new Error("The password is wrong, or the backup file is damaged.");
  }
}

function download(payload, exportedAt) {
  const url = URL.createObjectURL(new Blob([JSON.stringify(payload)], { type: "application/json" }));
  Object.assign(document.createElement("a"), { href: url, download: `my-assistant-${exportedAt.replace(/[:.]/g, "-")}.json` }).click();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}

export async function exportBackup(password) {
  if (!password) throw new Error("Choose a backup password.");
  const backup = await buildBackup();
  const payload = await encryptBackup(backup, password);
  download(payload, backup.exportedAt);
  try { await save("meta", { id: "backup:last", exportedAt: backup.exportedAt, encrypted: Boolean(password) }); } catch {}
  return backup;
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
  });
}
export { validate };
