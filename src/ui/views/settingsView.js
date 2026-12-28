import { h, view } from "./shared.js";
import { exportBackup, restore, validate, decryptBackup, parseBackupText, inspectBackupFile, currentSummary, hasUserRecords, summarizeData } from "../../core/backup/backup.js";
import { reviewRestore } from "../restoreReview.js";
import { APP_VERSION } from "../../core/version.js";
import { confirmAction, toast } from "../components/overlay.js";
import { requestBrowserPermission } from "../../notifications/center.js";
import { loadRules } from "../../rules/engine.js";
import { all, save } from "../../health/records.js";
import { LANGUAGE, LOCALE } from "../../core/locale.js";
import { readThemePreference, setThemePreference } from "../../core/theme.js";
import { askBackupPassword } from "../backupPrompt.js";

export const settingsView = {
  id: "settings", label: "Settings", title: "Settings — My Assistant",
  render() {
    const status = h("p", { role: "status" });
    const backupNote = h("p", { className: "kpi-sub", textContent: "Checking last backup…" });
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
    const saveBackup = h("button", { className: "btn", textContent: "Export backup", onclick: guard(async () => {
      const password = await askBackupPassword({ title: "Protect this backup" });
      if (!password) return;
      await exportBackup(password);
      toast("Backup download started.");
      backupNote.textContent = `Last export ${new Date().toLocaleDateString("en-CA")} · password protected.`;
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

    loadRules().then((rules) => {
      ruleReminder.checked = rules.reminderDue !== false;
      ruleBudget.checked = rules.budgetWarning !== false;
      ruleGoal.checked = rules.goalDeadline !== false;
      ruleTask.checked = rules.taskDue !== false;
      ruleReview.checked = rules.weeklyReview !== false;
      ruleHabit.checked = rules.habitReminder !== false;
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
            const toggle = document.getElementById("toggle-theme");
            if (toggle) {
              const dark = document.documentElement.dataset.theme === "dark";
              toggle.textContent = dark ? "Light mode" : "Dark mode";
              toggle.setAttribute("aria-pressed", dark ? "true" : "false");
            }
          }
        });
        button.setAttribute("aria-pressed", String(current === value));
        return button;
      }));
    };
    paintAppearance();

    return view("Settings & Backup",
      h("div", { className: "panel stack" },
        h("h2", { className: "section-heading", textContent: "Appearance" }),
        h("p", { className: "kpi-sub", textContent: "Light, dark, or follow this device." }),
        appearance),
      h("div", { className: "panel stack" },
        h("p", { textContent: `My Assistant v${APP_VERSION} Personal OS. Personal edition for Robert. New financial activity uses EUR only. Historical non-EUR records, if present, stay preserved.` }),
        h("p", { className: "kpi-sub", textContent: `Interface language: ${LANGUAGE} (${LOCALE}).` }),
        h("p", { className: "kpi-sub", textContent: "Records stay in this browser. GitHub stores the app code, not personal or financial data. New backup files are password protected and include the Progress Journal, habits, completions, and milestones. Older backups, including unencrypted and v5.10 files, can still be restored; the new modules then start empty. Before a restore you see what the backup holds next to what is on this device, and a safety copy downloads first. Backups from a newer version are refused without changing anything. Export and restore stay on this device." }),
        backupNote, saveBackup, file, load, status),
      h("div", { className: "panel stack" },
        h("h2", { className: "section-heading", textContent: "Notifications" }),
        h("p", { className: "kpi-sub", textContent: "Dated tasks and reminders notify 3 days ahead, then each day, then several times on the due date until you complete or delete them. In-app notices work without permission. Browser notifications need permission and are not guaranteed while the app is closed." }),
        h("button", { type: "button", className: "btn", textContent: "Enable browser notifications", onclick: guard(async () => {
          const result = await requestBrowserPermission();
          toast(result === "granted" ? "Browser notifications enabled." : `Permission: ${result}`);
        }) })),
      h("div", { className: "panel stack" },
        h("h2", { className: "section-heading", textContent: "Rules" }),
        h("label", { className: "row" }, ruleReminder, h("span", { textContent: "Reminder due and overdue warnings" })),
        h("label", { className: "row" }, ruleBudget, h("span", { textContent: "Budget threshold warnings" })),
        h("label", { className: "row" }, ruleGoal, h("span", { textContent: "Goal deadline warnings" })),
        h("label", { className: "row" }, ruleTask, h("span", { textContent: "Task due and overdue warnings" })),
        h("label", { className: "row" }, ruleReview, h("span", { textContent: "Sunday weekly review reminder" })),
        h("label", { className: "row" }, ruleHabit, h("span", { textContent: "Habit reminders at the time set on each habit" })),
        h("button", { type: "button", className: "btn", textContent: "Save rules", onclick: guard(async () => {
          await save("meta", { id: "rules:config", reminderDue: ruleReminder.checked, budgetWarning: ruleBudget.checked, goalDeadline: ruleGoal.checked, taskDue: ruleTask.checked, weeklyReview: ruleReview.checked, habitReminder: ruleHabit.checked });
          toast("Rules saved.");
        }) }))
    );
  }
};
