import { all, save } from "../../health/records.js";
import { run } from "../db/client.js";
import { assertCurrent, stamp } from "../db/revision.js";
import { listLocalBackups, saveLocalBackup } from "./localArchive.js";
import { recallBackupPassword } from "./session.js";

const DEFAULTS = { enabled: false, everyDays: 1, staleDays: 7, keep: 0 };

export async function readLocalPolicy() {
  const row = (await all("meta")).find((m) => m.id === "backup:local");
  return {
    enabled: row?.enabled === true,
    everyDays: [1, 3, 7].includes(row?.everyDays) ? row.everyDays : DEFAULTS.everyDays,
    staleDays: [3, 7, 14, 30].includes(row?.staleDays) ? row.staleDays : DEFAULTS.staleDays,
    keep: Number.isInteger(row?.keep) && row.keep >= 0 ? row.keep : 0,
    updatedAt: row?.updatedAt || ""
  };
}

export async function writeLocalPolicy(patch, loaded) {
  let next;
  await run(["meta"], "readwrite", (tx, done, fail) => {
    tx.objectStore("meta").get("backup:local").onsuccess = (e) => {
      try {
        const current = e.target.result;
        if (!current && loaded?.updatedAt) throw new Error("This setting is no longer stored. Reload it and save again.");
        if (current && loaded !== undefined) assertCurrent(current, loaded, "setting");
        const base = {
          enabled: current?.enabled === true,
          everyDays: [1, 3, 7].includes(current?.everyDays) ? current.everyDays : DEFAULTS.everyDays,
          staleDays: [3, 7, 14, 30].includes(current?.staleDays) ? current.staleDays : DEFAULTS.staleDays,
          keep: Number.isInteger(current?.keep) && current.keep >= 0 ? current.keep : 0
        };
        next = stamp({ id: "backup:local", ...base, ...patch, updatedAt: current?.updatedAt });
        tx.objectStore("meta").put(next);
      } catch (error) { fail(error); }
    };
  });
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
