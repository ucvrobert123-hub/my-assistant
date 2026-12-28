import { h } from "./views/shared.js";
import { APP_VERSION } from "../core/version.js";
import { DB_VERSION } from "../core/db/client.js";

async function reloadLatest(button, status) {
  button.disabled = true;
  status.textContent = "Checking for the newest version…";
  try {
    const reg = await navigator.serviceWorker?.getRegistration?.();
    await reg?.update?.();
    reg?.waiting?.postMessage("skipWaiting");
  } catch { /* offline: the reload below still uses the newest cached copy */ }
  location.reload();
}

/**
 * Replaces the app with an explanation when the stored records belong to a newer version.
 * Navigation, Search, Quick add and Alerts are hidden so nothing can read or write the data.
 */
export function showDatabaseTooNew(error) {
  document.body.classList.add("is-db-blocked");
  document.getElementById("search-fab")?.remove();
  for (const dialog of document.querySelectorAll("dialog[open]")) { dialog.close(); dialog.remove(); }
  document.body.style.overflow = "";
  const content = document.getElementById("app-content");
  if (!content || content.querySelector(".db-blocked")) return;
  const found = error?.kind === "data" ? `data format ${error.found}` : `database version ${error?.found ?? "newer than " + DB_VERSION}`;
  const status = h("p", { className: "kpi-sub", role: "status" });
  const reload = h("button", { type: "button", className: "btn btn--primary", textContent: "Load the newest version" });
  reload.onclick = () => reloadLatest(reload, status);
  content.replaceChildren(h("section", { className: "view" },
    h("div", { className: "stack db-blocked", role: "alert" },
      h("h1", { className: "view-title", textContent: "Your records belong to a newer version" }),
      h("div", { className: "panel stack" },
        h("p", { textContent: `The records on this device were saved by a newer version of My Assistant (${found}). This copy of the app is v${APP_VERSION}, which understands database version ${DB_VERSION} or older.` }),
        h("p", { textContent: "To protect your records, this copy will not open, change, or delete them. Nothing was changed." }),
        h("p", { textContent: "Open the newest version of My Assistant to keep using your data. If you are online, the button below reloads the latest published version." }),
        reload, status,
        h("p", { className: "kpi-sub", textContent: "If you meant to go back to an older version, export a backup from the newer version first. Older versions cannot read newer backups either." })))));
  document.title = "Newer data found — My Assistant";
}
