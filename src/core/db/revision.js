export const RESTORE_RECORD_ID = "app:restore";

const guards = [];

let lastStamp = "";
export function nowStamp() {
  let next = new Date().toISOString();
  if (next <= lastStamp) next = new Date(Date.parse(lastStamp) + 1).toISOString();
  lastStamp = next;
  return next;
}

/** Revision token for a stored record. Missing `updatedAt` is an empty token, not "skip the check". */
export function revisionOf(record) {
  if (!record || typeof record !== "object") return "";
  return record.updatedAt ? String(record.updatedAt) : "";
}

export function conflictError(kind) {
  return new Error(`This ${kind} was changed in another tab. Reload it and save again.`);
}

export function missingError(kind) {
  return new Error(`This ${kind} is no longer stored. Reload it and save again.`);
}

export function restoredError() {
  return new Error("The records on this device were restored. Reload this record and save again.");
}

export function isConflictMessage(message) {
  return /another tab|no longer stored|were restored/i.test(String(message || ""));
}

/**
 * `loaded` is undefined when the caller did not offer a revision (programmatic updates).
 * A loaded record, or an explicit token including "", is always compared.
 */
export function expectedRevision(loaded) {
  if (loaded === undefined) return undefined;
  if (loaded == null) return "";
  if (typeof loaded === "object") return revisionOf(loaded);
  return String(loaded);
}

export function assertCurrent(current, loaded, kind) {
  const expected = expectedRevision(loaded);
  if (expected === undefined) {
    if (!current) throw missingError(kind);
    return;
  }
  if (!current) throw missingError(kind);
  if (revisionOf(current) !== expected) throw conflictError(kind);
}

export function stamp(record, stampAt = nowStamp()) {
  const previous = record?.updatedAt ? String(record.updatedAt) : "";
  let next = stampAt;
  if (previous && next <= previous) {
    const ms = Date.parse(previous);
    next = new Date((Number.isNaN(ms) ? Date.now() : ms) + 1).toISOString();
  }
  return { ...record, updatedAt: next };
}

export async function readRestoreId() {
  const { run } = await import("./client.js");
  const row = await run(["meta"], "readonly", (tx, done) => {
    tx.objectStore("meta").get(RESTORE_RECORD_ID).onsuccess = (e) => done(e.target.result?.restoreId || "");
  });
  return row || "";
}

export function beginFormGuard(restoreId) {
  guards.push(String(restoreId || ""));
}

export function endFormGuard() {
  guards.pop();
}

export function formGuardActive() {
  return guards.length > 0;
}

export function assertFormRestore(storedRestoreId) {
  if (!guards.length) return;
  if (String(storedRestoreId || "") !== guards[guards.length - 1]) throw restoredError();
}

export function withFormGuard(restoreId, work) {
  beginFormGuard(restoreId);
  return Promise.resolve().then(work).finally(endFormGuard);
}
