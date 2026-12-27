import { run } from "../db/client.js";
import { save } from "../../health/records.js";
import { STORES, checksum, validate } from "./validation.js";

export async function exportBackup() {
  const data = await run(STORES, "readonly", (tx, done, fail) => {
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
  const backup = { app: "my-assistant", format: 1, dbVersion: 3, exportedAt: new Date().toISOString(), data, checksum: await checksum(data) };
  const url = URL.createObjectURL(new Blob([JSON.stringify(backup)], { type: "application/json" }));
  Object.assign(document.createElement("a"), { href: url, download: `my-assistant-${backup.exportedAt.replace(/[:.]/g, "-")}.json` }).click();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
  try { await save("meta", { id: "backup:last", exportedAt: backup.exportedAt }); } catch {}
}

export async function restore(data) {
  await run(STORES, "readwrite", (tx) => {
    for (const n of STORES) {
      const store = tx.objectStore(n);
      store.clear();
      for (const record of data[n]) {
        if (!record || typeof record.id !== "string" || !record.id.trim()) {
          throw new Error(`Backup record in ${n} is missing an id.`);
        }
        store.add(record);
      }
    }
  });
}
export { validate };
