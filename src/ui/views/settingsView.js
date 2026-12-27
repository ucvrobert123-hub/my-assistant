import { h, view } from "./shared.js";
import { exportBackup, restore, validate } from "../../core/backup/backup.js";

export const settingsView = {
  id: "settings", label: "Settings", title: "Settings — My Assistant",
  render() {
    const status = h("p", { role: "status" });
    const guard = (work) => async () => { try { await work(); } catch (e) { status.textContent = e.message; } };
    const file = h("input", { type: "file", accept: ".json,application/json", className: "field", ariaLabel: "Backup file" });
    const save = h("button", { className: "btn", textContent: "Export backup", onclick: guard(async () => {
      await exportBackup(); status.textContent = "Download started. Check that the file was saved.";
    }) });
    const load = h("button", { className: "btn", textContent: "Restore backup", onclick: guard(async () => {
      if (!file.files[0]) throw new Error("Choose a backup file first.");
      const data = await validate(JSON.parse(await file.files[0].text()));
      await exportBackup();
      if (!confirm("A safety copy of the current data was downloaded. Check that you have it. Replace all current data?")) return;
      await restore(data);
      status.textContent = "Restored. Reload any other open tabs.";
    }) });
    navigator.storage?.persist?.().then((ok) => {
      if (!ok) status.textContent = "The browser may delete stored data. Keep backups.";
    });
    return view("Settings", h("p", { textContent: "Backup files are not encrypted." }), save, file, load, status);
  }
};
