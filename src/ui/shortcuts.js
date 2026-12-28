import { h } from "./views/shared.js";
import { openOverlay } from "./components/overlay.js";

export const GO_KEYS = [["t", "dashboard", "Today"], ["m", "finance", "Money"], ["p", "planning", "Plan"], ["h", "health", "Health"], ["j", "progress", "Journal"], ["b", "habits", "Habits"], ["r", "review", "Weekly Review"], ["s", "settings", "Settings"]];

export const SHORTCUTS = [
  [["Ctrl", "K"], "Search records and commands"],
  [["/"], "Search records and commands"],
  [["N"], "Quick add"],
  [["?"], "Show these shortcuts"],
  ...GO_KEYS.map(([key, , label]) => [["G", key.toUpperCase()], `Go to ${label}`]),
  [["Esc"], "Close a dialog"]
];

const typing = (target) => target instanceof HTMLElement &&
  (target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName));

export function openShortcutHelp() {
  if (document.querySelector("dialog.overlay[open]")) return;
  openOverlay("Keyboard shortcuts", h("dl", { className: "shortcut-list" },
    ...SHORTCUTS.flatMap(([keys, text]) => [
      h("dt", {}, ...keys.map((k) => h("kbd", { className: "kbd", textContent: k }))),
      h("dd", { textContent: text })
    ])), undefined, { kind: "detail" });
}

/** Single-key shortcuts work only while no field has focus and no dialog is open. */
export function installShortcuts({ openSearch, openQuick }) {
  let goPending = 0;
  addEventListener("keydown", (e) => {
    if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey) return;
    if (typing(e.target) || document.querySelector("dialog[open]") || document.body.classList.contains("is-db-blocked")) return;
    const key = e.key.length === 1 ? e.key.toLowerCase() : e.key;
    if (goPending) {
      clearTimeout(goPending);
      goPending = 0;
      const target = GO_KEYS.find(([k]) => k === key);
      if (target) { e.preventDefault(); location.hash = `#/${target[1]}`; }
      return;
    }
    if (key === "/") { e.preventDefault(); openSearch(); return; }
    if (key === "?") { e.preventDefault(); openShortcutHelp(); return; }
    if (key === "n") { e.preventDefault(); openQuick(); return; }
    if (key === "g") { goPending = setTimeout(() => { goPending = 0; }, 1200); }
  });
}
