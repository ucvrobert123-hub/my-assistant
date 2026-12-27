import { run } from "../db/client.js";
import { STORES, checksum, validate } from "./validation.js";

export async function exportBackup() {
  const data = await run(STORES, "readonly", (tx, done) => {
    const out = {};
    for (const n of STORES) out[n] = [];
    for (const n of STORES) tx.objectStore(n).getAll().onsuccess = (e) => { out[n] = e.target.result; };
    done(out);
  });
  const backup = { app: "my-assistant", format: 1, dbVersion: 1, exportedAt: new Date().toISOString(), data, checksum: await checksum(data) };
  const url = URL.createObjectURL(new Blob([JSON.stringify(backup)], { type: "application/json" }));
  Object.assign(document.createElement("a"), { href: url, download: `my-assistant-${backup.exportedAt.replace(/[:.]/g, "-")}.json` }).click();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}

// Replace only, in one transaction: any failure keeps the old data.
export async function restore(data) {
  await run(STORES, "readwrite", (tx) => {
    for (const n of STORES) {
      const store = tx.objectStore(n);
      store.clear();
      for (const record of data[n]) store.add(record);
    }
  });
}
export { validate };
