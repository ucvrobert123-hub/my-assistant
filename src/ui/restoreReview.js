import { h } from "./views/shared.js";
import { openOverlay } from "./components/overlay.js";
import { totalRecords } from "../core/backup/validation.js";

const dateText = (iso) => {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "an unknown date" : d.toLocaleString("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
};

/**
 * Shows what a restore brings back next to what is on this device, before anything changes.
 * Resolves true only when the user chooses to continue.
 */
export function reviewRestore({ backup, incoming, current }) {
  return new Promise((resolve) => {
    const rows = incoming.map(([label, count], i) => [label, current[i][1], count]).filter(([, here, there]) => here || there);
    const removed = rows.filter(([, here, there]) => here > there);
    const made = backup.appVersion ? `My Assistant v${backup.appVersion}` : backup.dbVersion >= 4 ? "My Assistant v6.0" : "My Assistant v5.10 or older";
    const table = h("table", { className: "restore-table" },
      h("caption", { className: "kpi-sub", textContent: "Records per area" }),
      h("thead", {}, h("tr", {},
        h("th", { scope: "col", textContent: "Area" }),
        h("th", { scope: "col", textContent: "On this device now" }),
        h("th", { scope: "col", textContent: "In the backup" }))),
      h("tbody", {}, ...(rows.length ? rows : [["No records", 0, 0]]).map(([label, here, there]) => h("tr", { className: here > there ? "restore-table__loss" : "" },
        h("th", { scope: "row", textContent: label }),
        h("td", { textContent: String(here) }),
        h("td", { textContent: `${there}${here > there ? ` (${here - there} fewer)` : ""}` })))));
    const cancel = h("button", { type: "button", className: "btn", textContent: "Cancel" });
    const proceed = h("button", { type: "button", className: "btn btn--danger", textContent: "Continue to restore" });
    const close = openOverlay("Review restore", h("div", { className: "stack" },
      h("p", { textContent: `Backup made on ${dateText(backup.exportedAt)} by ${made}, database version ${backup.dbVersion}.` }),
      h("p", { className: "notice notice--warning", textContent: "Restoring replaces every record on this device with the records in this backup. Anything on this device that is not in the backup will be removed." }),
      removed.length ? h("p", { className: "warning", textContent: `This device has more records than the backup in: ${removed.map(([label]) => label.toLowerCase()).join(", ")}. Those extra records will be removed.` }) : null,
      backup.dbVersion < 4 ? h("p", { className: "kpi-sub", textContent: "This backup was made before the Progress Journal, Consistency and Milestones existed. Those areas will start empty. Older journal notes in the backup still appear in the Progress Journal." }) : null,
      table,
      h("p", { className: "kpi-sub", textContent: totalRecords(current) ? "Next you will download a password-protected safety copy of what is on this device now, so you can go back." : "This device has no records yet, so no safety copy is needed." }),
      h("div", { className: "confirm-actions" }, cancel, proceed)
    ), (value) => resolve(value === true), { kind: "confirm" });
    cancel.onclick = () => close(false);
    proceed.onclick = () => close(true);
  });
}
