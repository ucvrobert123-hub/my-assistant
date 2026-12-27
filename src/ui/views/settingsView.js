import { h, view } from "./shared.js";
import { exportBackup, restore, validate } from "../../core/backup/backup.js";
import { confirmAction, toast } from "../components/overlay.js";
import { input, labeled } from "../components/forms.js";
import { loadProviderConfig, saveProviderConfig, clearApiKey, connectionMode, testConnection } from "../../ai/provider.js";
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
    const proxyUrl = input("proxyUrl", "Optional local proxy URL");
    const model = input("model", "Model name");
    const apiKey = h("input", { type: "password", name: "apiKey", className: "field", ariaLabel: "API key, stored only on this device", autocomplete: "off" });
    const aiStatus = h("p", { className: "kpi-sub" });
    const ruleReminder = h("input", { type: "checkbox", ariaLabel: "Reminder due warnings" });
    const ruleBudget = h("input", { type: "checkbox", ariaLabel: "Budget threshold warnings" });
    const ruleGoal = h("input", { type: "checkbox", ariaLabel: "Goal deadline warnings" });
    const ruleTask = h("input", { type: "checkbox", ariaLabel: "Task due warnings" });
    const ruleReview = h("input", { type: "checkbox", ariaLabel: "Weekly review reminder" });

    const paintAiStatus = (config) => {
      const mode = connectionMode(config);
      if (mode === "unavailable") aiStatus.textContent = "AI provider is not configured. The assistant will not invent replies.";
      else if (mode === "proxy") aiStatus.textContent = "A local proxy URL is configured. The browser will not send the API key to the proxy.";
      else aiStatus.textContent = "A direct provider endpoint is configured. Requests leave this device only when you send a message. Many public APIs block browser calls.";
    };

    Promise.all([loadProviderConfig(), loadRules()]).then(([config, rules]) => {
      endpoint.value = config.endpoint;
      proxyUrl.value = config.proxyUrl;
      model.value = config.model;
      paintAiStatus(config);
      ruleReminder.checked = rules.reminderDue !== false;
      ruleBudget.checked = rules.budgetWarning !== false;
      ruleGoal.checked = rules.goalDeadline !== false;
      ruleTask.checked = rules.taskDue !== false;
      ruleReview.checked = rules.weeklyReview !== false;
    }).catch((e) => { aiStatus.textContent = e.message; });

    return view("Settings & Backup",
      h("div", { className: "panel stack" },
        h("p", { textContent: "My Assistant v5.2. New financial activity uses EUR only. Historical non-EUR records, if present, stay preserved." }),
        h("p", { className: "kpi-sub", textContent: `Interface language: ${LANGUAGE} (${LOCALE}).` }),
        h("p", { className: "kpi-sub", textContent: "Backup files are not encrypted and may contain sensitive personal information. Export and restore stay on this device." }),
        saveBackup, file, load, status),
      h("div", { className: "panel stack" },
        h("h2", { className: "section-heading", textContent: "Assistant provider" }),
        h("p", { className: "kpi-sub", textContent: "A key stored on this device remains readable to anyone who can open this browser profile. Session-only storage keeps the key until the tab closes. Browser-side encryption would not hide a key stored beside the data. Leave the key field empty to keep the saved key." }),
        labeled(endpoint, "Direct endpoint URL"), labeled(proxyUrl, "Local proxy URL, optional"), labeled(model, "Model"), labeled(apiKey, "API key, optional"),
        h("div", { className: "row" },
          h("button", { type: "button", className: "btn btn--primary", textContent: "Save provider", onclick: guard(async () => {
            await saveProviderConfig({ endpoint: endpoint.value, proxyUrl: proxyUrl.value, model: model.value, apiKey: apiKey.value });
            apiKey.value = "";
            paintAiStatus(await loadProviderConfig());
            toast("Provider settings saved.");
          }) }),
          h("button", { type: "button", className: "btn", textContent: "Test connection", onclick: guard(async () => {
            const result = await testConnection();
            aiStatus.textContent = result.message;
            toast(result.ok ? "Provider answered." : result.message, result.ok ? "ok" : "error");
          }) }),
          h("button", { type: "button", className: "btn", textContent: "Clear saved key", onclick: guard(async () => {
            if (!(await confirmAction("Clear API key", "Remove the API key stored in this browser?", "Clear"))) return;
            await clearApiKey();
            paintAiStatus(await loadProviderConfig());
            toast("Saved API key cleared.");
          }) })
        ),
        h("p", { className: "kpi-sub", textContent: "Optional proxy: set MY_ASSISTANT_AI_ENDPOINT and MY_ASSISTANT_AI_KEY, then run tools/ai-proxy.ps1 and enter http://127.0.0.1:8787/v1/chat." }),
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
        h("label", { className: "row" }, ruleTask, h("span", { textContent: "Task due and overdue warnings" })),
        h("label", { className: "row" }, ruleReview, h("span", { textContent: "Sunday weekly review reminder" })),
        h("button", { type: "button", className: "btn", textContent: "Save rules", onclick: guard(async () => {
          await save("meta", { id: "rules:config", reminderDue: ruleReminder.checked, budgetWarning: ruleBudget.checked, goalDeadline: ruleGoal.checked, taskDue: ruleTask.checked, weeklyReview: ruleReview.checked });
          toast("Rules saved.");
        }) }))
    );
  }
};
