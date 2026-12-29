import { h, view } from "./shared.js";
import { exportBackup, restore, validate, decryptBackup, parseBackupText, inspectBackupFile, currentSummary, hasUserRecords, summarizeData, verifyBackupPayload } from "../../core/backup/backup.js";
import { reviewRestore } from "../restoreReview.js";
import { APP_VERSION } from "../../core/version.js";
import { confirmAction, toast } from "../components/overlay.js";
import { requestBrowserPermission } from "../../notifications/center.js";
import { all, save } from "../../health/records.js";
import { LANGUAGE, LOCALE } from "../../core/locale.js";
import { readThemePreference, setThemePreference } from "../../core/theme.js";
import { askBackupPassword } from "../backupPrompt.js";
import { readPrefs, writePrefs, moveSection, START_ROUTES, TODAY_SECTIONS } from "../../core/prefs.js";
import { openShortcutHelp } from "../shortcuts.js";
import { clearRecentSearches } from "../shell.js";
import { localBackupPanel } from "./localBackupPanel.js";
import { bindLive } from "../../core/live.js";
import { PREFS_EVENT } from "../../core/prefs.js";
import { readRestoreId, withFormGuard } from "../../core/db/revision.js";

function personalizePanel() {
  const body = h("div", { className: "stack" });
  const paint = () => {
    const prefs = readPrefs();
    const start = h("select", { className: "field", id: "pref-start", onchange: () => { writePrefs({ startRoute: start.value }); toast("Start screen saved."); } },
      ...START_ROUTES.map(([id, label]) => h("option", { value: id, textContent: label, selected: prefs.startRoute === id })));
    const hidden = new Set(prefs.hiddenSections);
    const names = new Map(TODAY_SECTIONS);
    const rows = prefs.sectionOrder.map((id, i) => {
      const box = h("input", { type: "checkbox", checked: !hidden.has(id), onchange: () => {
        const next = new Set(readPrefs().hiddenSections);
        if (box.checked) next.delete(id); else next.add(id);
        writePrefs({ hiddenSections: [...next] });
      } });
      const move = (delta, label, glyph, disabled) => {
        const btn = h("button", { type: "button", className: "btn pref-move", textContent: glyph, disabled, onclick: () => {
          writePrefs(moveSection(readPrefs(), id, delta));
          paint();
          body.querySelector(`[data-pref-section="${id}"] button[aria-label^="${label}"]`)?.focus();
        } });
        btn.setAttribute("aria-label", `${label} ${names.get(id)}`);
        return btn;
      };
      return h("div", { className: "row pref-row", "data-pref-section": id },
        h("label", { className: "inline" }, box, h("span", { textContent: names.get(id) })),
        h("span", { className: "inline" }, move(-1, "Move up", "↑", i === 0), move(1, "Move down", "↓", i === prefs.sectionOrder.length - 1)));
    });
    body.replaceChildren(
      h("label", { className: "stack-xs", htmlFor: "pref-start" }, h("span", { textContent: "Open the app on" }), start),
      h("div", { className: "stack-xs" }, h("p", { className: "section-heading", textContent: "Today screen sections" }), ...rows),
      h("div", { className: "inline" },
        h("button", { type: "button", className: "btn", textContent: "Keyboard shortcuts", onclick: () => openShortcutHelp() }),
        h("button", { type: "button", className: "btn", textContent: "Clear recent searches", onclick: () => { clearRecentSearches(); toast("Recent searches cleared."); } }),
        h("button", { type: "button", className: "btn btn--quiet", textContent: "Reset layout", onclick: () => { writePrefs({ hiddenSections: [], sectionOrder: TODAY_SECTIONS.map(([id]) => id) }); paint(); toast("Today layout reset."); } })));
  };
  paint();
  const panel = h("div", { className: "panel stack" },
    h("h2", { className: "section-heading", textContent: "Personalize" }),
    h("p", { className: "kpi-sub", textContent: "These choices stay in this browser and are not part of backups. Records are never changed by them." }),
    body);
  const onPrefs = () => paint();
  addEventListener(PREFS_EVENT, onPrefs);
  panel.addEventListener("view-stop", () => removeEventListener(PREFS_EVENT, onPrefs));
  return panel;
}

export const settingsView = {
  id: "settings", label: "Settings", title: "Settings — My Assistant",
  render() {
    const status = h("p", { role: "status" });
    const backupNote = h("p", { className: "kpi-sub", textContent: "Checking last backup…" });
    let rulesLoaded = null;
    let rulesRestoreReady = readRestoreId();
    all("meta").then((meta) => {
      const last = meta.find((m) => m.id === "backup:last");
      backupNote.textContent = last?.exportedAt ? `Last export ${last.exportedAt.slice(0, 10)}${last.encrypted ? " · password protected" : ""}.` : "No backup recorded on this device yet.";
    }).catch((e) => { backupNote.textContent = e.message; });
    // The message sits below the backup buttons, which can be under the fold, so it is brought into view.
    const guard = (work) => async () => {
      status.classList.remove("warning");
      try { await work(); } catch (e) {
        status.textContent = e.message;
        status.classList.add("warning");
        status.scrollIntoView({ block: "nearest" });
      }
    };
    const file = h("input", { type: "file", accept: ".json,application/json", className: "field", ariaLabel: "Backup file" });
    const saveBackup = h("button", { type: "button", className: "btn btn--primary", textContent: "Export backup", onclick: guard(async () => {
      const password = await askBackupPassword({ title: "Protect this backup" });
      if (!password) return;
      const saved = await exportBackup(password);
      const { rememberBackupPassword } = await import("../../core/backup/session.js");
      rememberBackupPassword(password);
      toast("Backup download started.");
      backupNote.textContent = `Last export ${new Date().toLocaleDateString("en-CA")} · ${saved.fileName} · password protected and checked before download.`;
    }) });
    const load = h("button", { className: "btn", textContent: "Restore backup", onclick: guard(async () => {
      status.textContent = "";
      if (!file.files[0]) throw new Error("Choose a backup file first.");
      const raw = parseBackupText(await file.files[0].text());
      const info = inspectBackupFile(raw);
      let backup = raw;
      if (info.encrypted) {
        const password = await askBackupPassword({
          title: "Unlock this backup",
          confirm: false,
          hint: "Enter the password used when this file was exported."
        });
        if (!password) return;
        backup = await decryptBackup(raw, password);
      } else if (raw.format === 1) {
        if (!(await confirmAction("Unencrypted backup", "This older file is not password protected. Restore it only if you trust the source.", "Continue"))) return;
      }
      const data = await validate(backup);
      const current = await currentSummary();
      if (!(await reviewRestore({ backup, incoming: summarizeData(data), current }))) return;
      if (hasUserRecords(current)) {
        const safety = await askBackupPassword({
          title: "Protect the safety copy",
          hint: "A password-protected copy of what is on this device now will download before the restore. Use at least 8 characters."
        });
        if (!safety) return;
        await exportBackup(safety);
        if (!(await confirmAction("Replace all data", "A safety copy of the current data was downloaded. Check that you have it. Restore now replaces every record on this device with the backup.", "Replace"))) return;
      }
      await restore(data);
      status.textContent = "Restore completed. Other open My Assistant tabs refresh on their own.";
      toast("Restore completed.");
    }) });
    navigator.storage?.persist?.().then((ok) => {
      if (!ok) status.textContent = "The browser may delete stored data. Keep backups.";
    });

    const ruleReminder = h("input", { type: "checkbox", ariaLabel: "Reminder due warnings" });
    const ruleBudget = h("input", { type: "checkbox", ariaLabel: "Budget threshold warnings" });
    const ruleGoal = h("input", { type: "checkbox", ariaLabel: "Goal deadline warnings" });
    const ruleTask = h("input", { type: "checkbox", ariaLabel: "Task due warnings" });
    const ruleReview = h("input", { type: "checkbox", ariaLabel: "Weekly review reminder" });
    const ruleHabit = h("input", { type: "checkbox", ariaLabel: "Habit reminders" });
    const ruleEvent = h("input", { type: "checkbox", ariaLabel: "Calendar event reminders" });

    const paintRules = (rules, row) => {
      rulesLoaded = row || null;
      rulesRestoreReady = readRestoreId();
      ruleReminder.checked = rules.reminderDue !== false;
      ruleBudget.checked = rules.budgetWarning !== false;
      ruleGoal.checked = rules.goalDeadline !== false;
      ruleTask.checked = rules.taskDue !== false;
      ruleReview.checked = rules.weeklyReview !== false;
      ruleHabit.checked = rules.habitReminder !== false;
      ruleEvent.checked = rules.eventDue !== false;
    };
    all("meta").then((meta) => {
      const row = meta.find((m) => m.id === "rules:config");
      paintRules({ reminderDue: true, budgetWarning: true, goalDeadline: true, taskDue: true, weeklyReview: true, habitReminder: true, eventDue: true, ...(row || {}) }, row);
    }).catch((e) => { status.textContent = e.message; });

    const appearance = h("div", { className: "tab-bar" });
    const paintAppearance = () => {
      const current = readThemePreference();
      appearance.replaceChildren(...[
        ["light", "Light"],
        ["dark", "Dark"],
        ["system", "System"]
      ].map(([value, label]) => {
        const button = h("button", {
          type: "button",
          className: `btn${current === value ? " btn--primary" : ""}`,
          textContent: label,
          onclick: () => {
            setThemePreference(value);
            paintAppearance();
            dispatchEvent(new Event("my-assistant:theme"));
          }
        });
        button.setAttribute("aria-pressed", String(current === value));
        return button;
      }));
    };
    paintAppearance();
    addEventListener("my-assistant:theme", paintAppearance);

    const root = view("Settings & Backup",
      h("div", { className: "panel stack" },
        h("h2", { className: "section-heading", textContent: "Appearance" }),
        h("p", { className: "kpi-sub", textContent: "Light, dark, or follow this device." }),
        appearance),
      personalizePanel(),
      h("div", { className: "panel stack", "data-settings-section": "backup" },
        h("h2", { className: "section-heading", textContent: "Backup and restore" }),
        h("p", { className: "kpi-sub", textContent: "Records stay in this browser. GitHub stores the app code, not personal or financial data. New backup files are password protected and include the Progress Journal, habits, completions, and milestones. Older backups, including unencrypted and v5.10 files, can still be restored; the new modules then start empty. Before a restore you see what the backup holds next to what is on this device, and a safety copy downloads first. Backups from a newer version are refused without changing anything. Export and restore stay on this device." }),
        backupNote,
        h("div", { className: "inline" }, saveBackup),
        h("div", { className: "stack-xs" }, file, h("div", { className: "inline" }, load,
          h("button", { type: "button", className: "btn", textContent: "Check backup file", onclick: guard(async () => {
            status.textContent = "";
            if (!file.files[0]) throw new Error("Choose a backup file first.");
            const raw = parseBackupText(await file.files[0].text());
            const info = inspectBackupFile(raw);
            let payload = raw;
            let password = "";
            if (info.encrypted) {
              password = await askBackupPassword({ title: "Check this backup", confirm: false, hint: "The file is opened and checked. Nothing on this device is changed." });
              if (!password) return;
            }
            const checked = info.encrypted ? await verifyBackupPayload(payload, password) : { backup: raw, summary: summarizeData(await validate(raw)) };
            const count = checked.summary.reduce((sum, [, n]) => sum + n, 0);
            status.textContent = `This file is readable. It holds ${count} records. Nothing on this device was changed.`;
          }) }))),
        h("p", { className: "kpi-sub", textContent: "Export asks the browser to download a password-protected file. On a phone, Chrome usually puts it in Downloads. The app cannot choose that folder, and it cannot save a file in the background while the phone is locked. If the browser opens the file instead of saving it, use the browser menu to save it. A file in Downloads stays after this site's data is cleared. A copy kept only inside the browser does not." }),
        status),
      h("div", { className: "panel stack" }, localBackupPanel(status)),
      h("div", { className: "panel stack" },
        h("h2", { className: "section-heading", textContent: "Notifications" }),
        h("p", { className: "kpi-sub", textContent: "Dated tasks and reminders notify 3 days ahead, then each day, then several times on the due date until you complete or delete them. On the due date the first notice is at 08:00. Calendar events notify on the day, after the start time if one is set. In-app notices work without permission. Browser notifications need permission and use the service worker when Chrome allows it. The same notice is not created twice. If the app was closed when a notice came due, My Assistant creates it the next time you open the app, and shows it once if notification permission is already on. A closed PWA cannot schedule its own Android notification. That needs Web Push and a server that stays online. This app has no such server, and GitHub Pages cannot send push messages. Periodic background checks are not used, because Chrome does not guarantee when they run." }),
        h("button", { type: "button", className: "btn", textContent: "Enable browser notifications", onclick: guard(async () => {
          const result = await requestBrowserPermission();
          toast(result === "granted" ? "Browser notifications enabled." : `Permission: ${result}`);
        }) }),
        h("button", { type: "button", className: "btn", textContent: "Send a test notification", onclick: guard(async () => {
          if (Notification.permission !== "granted") throw new Error("Enable browser notifications first.");
          const { showBrowserNotification } = await import("../../notifications/center.js");
          const shown = await showBrowserNotification("My Assistant", "Test notification from this device.", "#/settings", "notif:test");
          toast(shown ? "Test notification sent." : "This browser did not show the notification.");
        }) })),
      h("div", { className: "panel stack" },
        h("h2", { className: "section-heading", textContent: "Rules" }),
        h("label", { className: "row" }, ruleReminder, h("span", { textContent: "Reminder due and overdue warnings" })),
        h("label", { className: "row" }, ruleBudget, h("span", { textContent: "Budget threshold warnings" })),
        h("label", { className: "row" }, ruleGoal, h("span", { textContent: "Goal deadline warnings" })),
        h("label", { className: "row" }, ruleTask, h("span", { textContent: "Task due and overdue warnings" })),
        h("label", { className: "row" }, ruleReview, h("span", { textContent: "Sunday weekly review reminder" })),
        h("label", { className: "row" }, ruleHabit, h("span", { textContent: "Habit reminders at the time set on each habit" })),
        h("label", { className: "row" }, ruleEvent, h("span", { textContent: "Calendar events on the day" })),
        h("button", { type: "button", className: "btn", textContent: "Save rules", onclick: guard(async () => {
          await withFormGuard(await rulesRestoreReady, () => save("meta", { id: "rules:config", reminderDue: ruleReminder.checked, budgetWarning: ruleBudget.checked, goalDeadline: ruleGoal.checked, taskDue: ruleTask.checked, weeklyReview: ruleReview.checked, habitReminder: ruleHabit.checked, eventDue: ruleEvent.checked }, rulesLoaded || { id: "rules:config", updatedAt: "" }));
          rulesLoaded = (await all("meta")).find((row) => row.id === "rules:config") || rulesLoaded;
          const { emit } = await import("../../core/events.js");
          emit("rules.updated", { id: "rules:config" });
          toast("Rules saved.");
        }) })),
      h("div", { className: "panel stack" },
        h("h2", { className: "section-heading", textContent: "About" }),
        h("p", { textContent: `My Assistant v${APP_VERSION} Personal OS. Personal edition for Robert. New financial activity uses EUR only. Historical non-EUR records, if present, stay preserved.` }),
        h("p", { className: "kpi-sub", textContent: `Interface language: ${LANGUAGE} (${LOCALE}). No account, no cloud sync, no tracking: everything runs and stays on this device.` }))
    );
    const refreshLive = () => {
      all("meta").then((meta) => {
        const last = meta.find((m) => m.id === "backup:last");
        backupNote.textContent = last?.exportedAt ? `Last export ${last.exportedAt.slice(0, 10)}${last.encrypted ? " · password protected" : ""}.` : "No backup recorded on this device yet.";
      }).catch((e) => { backupNote.textContent = e.message; });
      all("meta").then((meta) => {
        const row = meta.find((m) => m.id === "rules:config");
        paintRules({ reminderDue: true, budgetWarning: true, goalDeadline: true, taskDue: true, weeklyReview: true, habitReminder: true, eventDue: true, ...(row || {}) }, row);
      }).catch((e) => { status.textContent = e.message; });
      paintAppearance();
    };
    bindLive(root, refreshLive);
    root.addEventListener("view-stop", () => removeEventListener("my-assistant:theme", paintAppearance));
    return root;
  }
};
