import { h, view } from "./shared.js";
import { exportBackup, restore, validate } from "../../core/backup/backup.js";
import { confirmAction, toast } from "../components/overlay.js";

export const settingsView = {
  id: "settings", label: "Settings", title: "Settings — My Assistant",
  render() {
    const status = h("p", { role: "status" });
    const guard = (work) => async () => { try { await work(); } catch (e) { status.textContent = e.message; } };
    const file = h("input", { type: "file", accept: ".json,application/json", className: "field", ariaLabel: "Backup file" });
    const save = h("button", { className: "btn", textContent: "Export backup", onclick: guard(async () => {
      await exportBackup(); toast("Backup download started.");
    }) });
    const load = h("button", { className: "btn", textContent: "Restore backup", onclick: guard(async () => {
      if (!file.files[0]) throw new Error("Choose a backup file first.");
      const data = await validate(JSON.parse(await file.files[0].text()));
      await exportBackup();
      if (!(await confirmAction("Replace all data", "A safety copy of the current data was downloaded. Check that you have it.", "Replace"))) return;
      await restore(data);
      toast("Restore completed. Reload other open tabs.");
    }) });
    navigator.storage?.persist?.().then((ok) => {
      if (!ok) status.textContent = "The browser may delete stored data. Keep backups.";
    });
    return view("Settings & Backup",
      h("div", { className: "panel stack" },
        h("p", { textContent: "My Assistant V4.2. Accounts can use EUR or RON. Totals stay separated by currency." }),
        h("p", { className: "kpi-sub", textContent: "Backup files are not encrypted. Export and restore stay on this device." }),
        save, file, load, status));
  }
};
