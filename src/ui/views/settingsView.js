import { h, view } from "./shared.js";
import { exportBackup, restore, validate } from "../../core/backup/backup.js";
import { confirmAction, toast } from "../components/overlay.js";
import { input, labeled } from "../components/forms.js";
import { loadProviderConfig, saveProviderConfig, providerReady } from "../../ai/provider.js";
import { requestBrowserPermission } from "../../notifications/center.js";
import { loadRules } from "../../rules/engine.js";
import { save } from "../../health/records.js";
import { LANGUAGE, LOCALE } from "../../core/locale.js";

export const settingsView = {
  id: "settings", label: "Settings", title: "Settings — My Assistant",
  render() {
    const status = h("p", { role: "status" });
    const guard = (work) => async () => { try { await work(); } catch (e) { status.textContent = e.message; } };
    const file = h("input", { type: "file", accept: ".json,application/json", className: "field", ariaLabel: "Backup file" });
    const saveBackup = h("button", { className: "btn", textContent: "Export backup", onclick: guard(async () => {
      await exportBackup(); toast("Backup download started.");
    }) });
    const load = h("button", { className: "btn", textContent: "Restore backup", onclick: guard(async () => {
      if (!file.files[0]) throw new Error("Choose a backup file first.");
      const data = await validate(JSON.parse(await file.files[0].text()));
      await exportBackup();
      if (!(await confirmAction("Replace all data", "A safety copy of the current data was downloaded. Check that you have it. Restore replaces stored records.", "Replace"))) return;
      await restore(data);
      toast("Restore completed. Reload other open tabs.");
    }) });
    navigator.storage?.persist?.().then((ok) => {
      if (!ok) status.textContent = "The browser may delete stored data. Keep backups.";
    });

    const endpoint = input("endpoint", "AI endpoint URL");
    const model = input("model", "Model name");
    const apiKey = h("input", { type: "password", name: "apiKey", className: "field", ariaLabel: "API key, stored only on this device", autocomplete: "off" });
    const aiStatus = h("p", { className: "kpi-sub" });
    const ruleReminder = h("input", { type: "checkbox", ariaLabel: "Reminder due warnings" });
    const ruleBudget = h("input", { type: "checkbox", ariaLabel: "Budget threshold warnings" });
    const ruleGoal = h("input", { type: "checkbox", ariaLabel: "Goal deadline warnings" });

    Promise.all([loadProviderConfig(), loadRules()]).then(([config, rules]) => {
      endpoint.value = config.endpoint;
      model.value = config.model;
      aiStatus.textContent = providerReady(config)
        ? "A provider endpoint is configured. Requests leave this device only when you send a message."
        : "AI provider is not configured. The assistant will not invent replies.";
      ruleReminder.checked = rules.reminderDue !== false;
      ruleBudget.checked = rules.budgetWarning !== false;
      ruleGoal.checked = rules.goalDeadline !== false;
    }).catch((e) => { aiStatus.textContent = e.message; });

    return view("Settings & Backup",
      h("div", { className: "panel stack" },
        h("p", { textContent: "My Assistant v5.0. Accounts can use EUR or RON. Totals stay separated by currency." }),
        h("p", { className: "kpi-sub", textContent: `Interface language: ${LANGUAGE} (${LOCALE}). Currency is a separate setting.` }),
        h("p", { className: "kpi-sub", textContent: "Backup files are not encrypted and may contain sensitive personal information. Export and restore stay on this device." }),
        saveBackup, file, load, status),
      h("div", { className: "panel stack" },
        h("h2", { className: "section-heading", textContent: "Assistant provider" }),
        h("p", { className: "kpi-sub", textContent: "Keys stay in this browser. Do not paste secrets into shared devices. A browser-only app cannot hide a key from this device. Leave the key field empty to keep the saved key." }),
        labeled(endpoint, "Endpoint URL"), labeled(model, "Model"), labeled(apiKey, "API key, optional"),
        h("button", { type: "button", className: "btn btn--primary", textContent: "Save provider", onclick: guard(async () => {
          await saveProviderConfig({ endpoint: endpoint.value, model: model.value, apiKey: apiKey.value });
          aiStatus.textContent = providerReady({ endpoint: endpoint.value, model: model.value }) ? "Provider saved." : "Provider is still incomplete.";
          toast("Provider settings saved.");
        }) }),
        aiStatus),
      h("div", { className: "panel stack" },
        h("h2", { className: "section-heading", textContent: "Notifications" }),
        h("p", { className: "kpi-sub", textContent: "In-app notifications work without permission. Browser notifications require explicit permission and are not guaranteed while the app is closed." }),
        h("button", { type: "button", className: "btn", textContent: "Enable browser notifications", onclick: guard(async () => {
          const result = await requestBrowserPermission();
          toast(result === "granted" ? "Browser notifications enabled." : `Permission: ${result}`);
        }) })),
      h("div", { className: "panel stack" },
        h("h2", { className: "section-heading", textContent: "Rules" }),
        h("label", { className: "row" }, ruleReminder, h("span", { textContent: "Reminder due and overdue warnings" })),
        h("label", { className: "row" }, ruleBudget, h("span", { textContent: "Budget threshold warnings" })),
        h("label", { className: "row" }, ruleGoal, h("span", { textContent: "Goal deadline warnings" })),
        h("button", { type: "button", className: "btn", textContent: "Save rules", onclick: guard(async () => {
          await save("meta", { id: "rules:config", reminderDue: ruleReminder.checked, budgetWarning: ruleBudget.checked, goalDeadline: ruleGoal.checked });
          toast("Rules saved.");
        }) }))
    );
  }
};
