import { h } from "./shared.js";
import { toast, confirmAction } from "../components/overlay.js";
import { askBackupPassword } from "../backupPrompt.js";
import { listLocalBackups, saveLocalBackup, readLocalBackup, deleteLocalBackup, pruneLocalBackups } from "../../core/backup/localArchive.js";
import { readLocalPolicy, writeLocalPolicy, backupAgeDays } from "../../core/backup/localPolicy.js";
import { rememberBackupPassword } from "../../core/backup/session.js";
import { exportBackup, restore, currentSummary, hasUserRecords, summarizeData } from "../../core/backup/backup.js";
import { reviewRestore } from "../restoreReview.js";
import { bindLive } from "../../core/live.js";
import { readRestoreId, withFormGuard } from "../../core/db/revision.js";

export function localBackupPanel(status) {
  const host = h("div", { className: "stack", "data-settings-section": "local-backup" });

  const draw = async () => {
    const [rows, policy, restoreId] = await Promise.all([listLocalBackups(), readLocalPolicy(), readRestoreId()]);
    const latest = rows[0];
    const age = backupAgeDays(latest?.createdAt);
    const stale = age == null || age >= policy.staleDays;
    const enabled = h("input", { type: "checkbox", checked: policy.enabled, ariaLabel: "Automatic local backup" });
    const every = h("select", { className: "field", ariaLabel: "Local backup frequency" },
      ...[[1, "Daily"], [3, "Every 3 days"], [7, "Weekly"]].map(([value, label]) => h("option", { value: String(value), textContent: label, selected: policy.everyDays === value })));
    const staleDays = h("select", { className: "field", ariaLabel: "Warn when a local backup is older than" },
      ...[3, 7, 14, 30].map((value) => h("option", { value: String(value), textContent: `${value} days`, selected: policy.staleDays === value })));

    host.replaceChildren(
      h("h2", { className: "section-heading", textContent: "Local backup history" }),
      h("p", { className: "kpi-sub", textContent: "Local copies stay in a separate store on this device. They use the same password protection as a downloaded backup. The password is not saved. If this browser clears site data, these copies disappear with the rest of the app. A downloaded file is the copy that can survive that." }),
      h("p", { className: stale ? "warning" : "kpi-sub", textContent: latest ? `Latest local backup ${latest.createdAt}${stale ? ". This is older than the warning you set." : "."}` : "No local backup yet." }),
      h("label", { className: "row" }, enabled, h("span", { textContent: "Make a local backup while the app is open, if this session knows the password" })),
      every, staleDays,
      h("button", { type: "button", className: "btn", textContent: "Save local backup settings", onclick: async () => {
        try {
          await withFormGuard(restoreId, () => writeLocalPolicy({ enabled: enabled.checked, everyDays: Number(every.value), staleDays: Number(staleDays.value) }, policy));
          toast("Local backup settings saved.");
          await draw();
        } catch (e) { status.textContent = e.message; }
      } }),
      h("button", { type: "button", className: "btn btn--primary", textContent: "Create local backup", onclick: async () => {
        try {
          const password = await askBackupPassword({ title: "Protect this local backup" });
          if (!password) return;
          rememberBackupPassword(password);
          await saveLocalBackup(password);
          toast("Local backup saved on this device.");
          await draw();
        } catch (e) { status.textContent = e.message; }
      } }),
      ...rows.map((row) => h("div", { className: "row" },
        h("span", { textContent: `${row.createdAt}${row.automatic ? " · automatic" : ""}` }),
        h("button", { type: "button", className: "btn", textContent: "Download", onclick: async () => {
          const password = await askBackupPassword({ title: "Open this local backup", confirm: false });
          if (!password) return;
          try {
            const { backup } = await readLocalBackup(row.id, password);
            const url = URL.createObjectURL(new Blob([JSON.stringify(row.payload)], { type: "application/json" }));
            Object.assign(document.createElement("a"), { href: url, download: `my-assistant-local-${backup.exportedAt.replace(/[:.]/g, "-")}.json` }).click();
            setTimeout(() => URL.revokeObjectURL(url), 10000);
          } catch (e) { status.textContent = e.message; }
        } }),
        h("button", { type: "button", className: "btn", textContent: "Restore", onclick: async () => {
          const password = await askBackupPassword({ title: "Restore this local backup", confirm: false });
          if (!password) return;
          try {
            const { backup, data } = await readLocalBackup(row.id, password);
            const current = await currentSummary();
            if (!(await reviewRestore({ backup, incoming: summarizeData(data), current }))) return;
            if (hasUserRecords(current)) {
              const safety = await askBackupPassword({ title: "Protect the safety copy", hint: "A password-protected copy of what is on this device now will download before the restore." });
              if (!safety) return;
              await exportBackup(safety);
              if (!(await confirmAction("Replace all data", "A safety copy was downloaded. Restore now replaces every record on this device with the local backup.", "Replace"))) return;
            }
            await restore(data);
            status.textContent = "Restore completed.";
            toast("Restore completed.");
          } catch (e) { status.textContent = e.message; }
        } }),
        h("button", { type: "button", className: "btn", textContent: "Delete", onclick: async () => {
          if (!(await confirmAction("Delete local backup", "This deletes only this local copy. Your records and downloaded files stay.", "Delete"))) return;
          await deleteLocalBackup(row.id);
          await draw();
        } })
      )),
      h("button", { type: "button", className: "btn", textContent: "Keep only the newest 10 local backups", onclick: async () => {
        if (!(await confirmAction("Remove older local backups", "The 10 newest local copies stay. Older local copies are deleted. Records are not changed.", "Remove older copies"))) return;
        const removed = await pruneLocalBackups(10);
        toast(removed ? `Removed ${removed} older local copies.` : "Nothing older to remove.");
        await draw();
      } })
    );
  };
  draw().catch((e) => { host.replaceChildren(h("p", { className: "warning", textContent: e.message })); });
  bindLive(host, draw);
  return host;
}
