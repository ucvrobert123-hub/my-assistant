import { all, save } from "../../health/records.js";
import { listLocalBackups, saveLocalBackup } from "./localArchive.js";
import { recallBackupPassword } from "./session.js";

const DEFAULTS = { enabled: false, everyDays: 1, staleDays: 7, keep: 0 };

export async function readLocalPolicy() {
  const row = (await all("meta")).find((m) => m.id === "backup:local");
  return {
    enabled: row?.enabled === true,
    everyDays: [1, 3, 7].includes(row?.everyDays) ? row.everyDays : DEFAULTS.everyDays,
    staleDays: [3, 7, 14, 30].includes(row?.staleDays) ? row.staleDays : DEFAULTS.staleDays,
    keep: Number.isInteger(row?.keep) && row.keep >= 0 ? row.keep : 0
  };
}

export async function writeLocalPolicy(patch) {
  const current = await readLocalPolicy();
  const next = { ...current, ...patch };
  await save("meta", { id: "backup:local", ...next, updatedAt: new Date().toISOString() });
  return next;
}

export function backupAgeDays(iso) {
  if (!iso) return null;
  const then = Date.parse(iso);
  if (Number.isNaN(then)) return null;
  return Math.floor((Date.now() - then) / 86400000);
}

/** Creates a local snapshot only while this tab is open and the password was entered in this session. */
export async function maybeAutoLocalBackup() {
  const policy = await readLocalPolicy();
  if (!policy.enabled) return { skipped: "off" };
  const password = recallBackupPassword();
  if (!password) return { skipped: "password" };
  const latest = (await listLocalBackups())[0];
  const age = backupAgeDays(latest?.createdAt);
  if (age != null && age < policy.everyDays) return { skipped: "fresh" };
  const row = await saveLocalBackup(password, { automatic: true });
  return { saved: row.id };
}
