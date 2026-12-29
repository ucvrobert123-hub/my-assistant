// v7.0 browser checks in headless Chrome, each in a fresh temporary profile (no real browser data is touched).
// 1. Today: quick capture with its preview and reasons, undo, inline complete and move, the brief line.
// 2. Plan: tabs, a repeating task completed from the list, the task menu. Reminders and Money insights.
// 3. Navigation: bottom bar and More on phones, sidebar on wider screens, keyboard shortcuts.
// 4. Settings: start screen and Today sections, kept across reloads.
// 5. Real V5.10, V6.0 and V6.1 backups restore, through the Settings screen for V6.0; a wrong password changes nothing.
// 6. Offline: after one visit the app opens and moves between screens with the network off.
// 7. Every screen at 390×844, 844×390, 820×1180 and 1440×900: no sideways scroll, no broken text.
// 8. axe-core scan of the new and redesigned screens in Light and Dark, at phone and desktop width.
//
// Setup: python3 -m http.server 8765 --bind 127.0.0.1   (repository root)
// Run: NODE_PATH=<folder with playwright and axe-core>/node_modules node tests/e2e/v7-browser.cjs
// Optional: SHOTS=<folder> saves screenshots, RECORD=<folder> saves one video per flow.

const { chromium } = require("playwright");
const fs = require("fs");
const os = require("os");
const path = require("path");

const BASE = process.env.BASE || "http://127.0.0.1:8765";
const CHROME = process.env.CHROME || "/usr/local/bin/google-chrome";
const SHOTS = process.env.SHOTS || "";
const RECORD = process.env.RECORD || "";
const PACE = RECORD ? 450 : 30;
let AXE = "";
try { AXE = fs.readFileSync(require.resolve("axe-core/axe.min.js"), "utf8"); } catch { AXE = ""; }

const PHONE = { width: 390, height: 844 };
const DESKTOP = { width: 1440, height: 900 };
const VIEWPORTS = [["phone-portrait", PHONE], ["phone-landscape", { width: 844, height: 390 }], ["tablet-portrait", { width: 820, height: 1180 }], ["desktop", DESKTOP]];
const ROUTES = ["dashboard", "finance", "planning", "health", "more", "progress", "habits", "milestones", "goals", "review", "reality", "journal", "calendar", "analytics", "reminders", "shopping", "settings"];

const results = [];
const check = (name, ok, detail = "") => results.push({ name, ok: Boolean(ok), detail: ok ? "" : String(detail) });

// Visible cursor and labels for special keys and shortcuts, drawn without taking focus or blocking clicks.
const OVERLAY = () => {
  const ready = () => {
    if (document.getElementById("pw-cursor")) return;
    const dot = document.createElement("div");
    dot.id = "pw-cursor";
    dot.style.cssText = "position:fixed;left:-40px;top:-40px;width:18px;height:18px;margin:-9px 0 0 -9px;border-radius:50%;background:rgba(220,60,40,.55);border:2px solid #fff;box-shadow:0 0 0 1px rgba(0,0,0,.4);pointer-events:none;z-index:2147483647;transition:left .08s linear,top .08s linear";
    document.documentElement.append(dot);
    addEventListener("mousemove", (e) => { dot.style.left = `${e.clientX}px`; dot.style.top = `${e.clientY}px`; }, true);
    addEventListener("mousedown", () => { dot.style.transform = "scale(.7)"; }, true);
    addEventListener("mouseup", () => { dot.style.transform = ""; }, true);
    addEventListener("keydown", (e) => {
      const typing = /^(INPUT|TEXTAREA|SELECT)$/.test(e.target?.tagName || "") || e.target?.isContentEditable;
      const special = { Enter: "↵ Enter", Escape: "Esc", Tab: "Tab", Backspace: "⌫" }[e.key];
      const shortcut = !typing && e.key.length === 1;
      if (!special && !shortcut && !e.metaKey && !e.ctrlKey) return;
      if (e.target?.type === "password") return;
      const tag = document.createElement("div");
      tag.textContent = `${e.ctrlKey ? "Ctrl " : ""}${e.metaKey ? "⌘ " : ""}${special || e.key.toUpperCase()}`;
      tag.style.cssText = "position:fixed;right:16px;bottom:96px;padding:6px 12px;border-radius:8px;background:rgba(20,20,20,.85);color:#fff;font:600 14px system-ui;pointer-events:none;z-index:2147483647";
      document.documentElement.append(tag);
      setTimeout(() => tag.remove(), 1000);
    }, true);
  };
  if (document.readyState === "loading") addEventListener("DOMContentLoaded", ready); else ready();
};

async function open(browser, label, viewport, options = {}) {
  const recordDir = RECORD && options.record ? fs.mkdtempSync(path.join(os.tmpdir(), `v7-${label}-`)) : null;
  const context = await browser.newContext({
    viewport, locale: "en-GB", timezoneId: "Europe/Bucharest", acceptDownloads: true,
    serviceWorkers: options.serviceWorkers ? "allow" : "block",
    ...(options.colorScheme ? { colorScheme: options.colorScheme } : {}),
    ...(recordDir ? { recordVideo: { dir: recordDir, size: viewport } } : {})
  });
  await context.addInitScript(OVERLAY);
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => { if (m.type() === "error" && !/\/favicon\.ico$/.test(m.location()?.url || "") && !/ERR_INTERNET_DISCONNECTED/.test(m.text())) errors.push(`${m.text()} ${m.location()?.url || ""}`.trim()); });
  const finish = async () => {
    const video = page.video();
    await context.close();
    if (video && RECORD) fs.copyFileSync(await video.path(), path.join(RECORD, `v7-${label}.webm`));
  };
  return { context, page, errors, finish };
}

const pause = (page, ms = PACE) => page.waitForTimeout(ms);
// Screens redraw shortly after a change; an element replaced mid-click is looked up again.
const click = async (page, locator) => {
  for (let attempt = 0; ; attempt += 1) {
    try {
      await locator.scrollIntoViewIfNeeded({ timeout: 5000 });
      await locator.hover({ timeout: 5000 });
      await pause(page);
      await locator.click({ timeout: 5000 });
      break;
    } catch (e) {
      if (attempt >= 3 || !/not attached|not stable|detached/i.test(e.message)) throw e;
      await page.waitForTimeout(150);
    }
  }
  await pause(page);
};
const shot = async (page, name, fullPage = false) => { if (SHOTS) await page.screenshot({ path: path.join(SHOTS, `v7-${name}.png`), fullPage }); };
const noOverflow = (page) => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);
const brokenText = (page) => page.evaluate(() => {
  const text = [document.querySelector("main")?.innerText || "", ...[...document.querySelectorAll("dialog[open]")].map((d) => d.innerText)].join("\n");
  return (text.match(/\b(null|undefined|NaN)\b|\[object Object\]/) || [""])[0];
});
const ready = async (page) => { await page.locator("main h1.view-title").first().waitFor(); await page.waitForFunction(() => !document.querySelector("main .loading-state, main [aria-busy=true]")); await pause(page, 120); };
const go = async (page, route) => { await page.evaluate((r) => { location.hash = `#/${r}`; }, route); await page.waitForFunction((r) => location.hash === `#/${r}`, route); await ready(page); };
const toastText = (page) => page.locator(".toast").last().innerText().catch(() => "");
const typeCapture = async (page, text) => {
  const field = page.getByRole("textbox", { name: /Quick capture|Add to your plan/ });
  await field.click();
  await field.fill("");
  await field.pressSequentially(text, { delay: RECORD ? 45 : 0 });
  await pause(page, RECORD ? 700 : 60);
  return field;
};
const today = () => new Date().toLocaleDateString("en-CA", { timeZone: "Europe/Bucharest" });
const app = (page, fn, arg) => page.evaluate(fn, arg);

async function axeScan(page, label) {
  if (!AXE) return check(`${label}: axe-core available`, false, "axe-core not installed next to playwright");
  await page.addScriptTag({ content: AXE });
  const found = await page.evaluate(async () => {
    const r = await window.axe.run(document, { resultTypes: ["violations"] });
    return r.violations.filter((v) => v.impact === "serious" || v.impact === "critical").map((v) => `${v.id}: ${v.nodes.slice(0, 3).map((n) => n.target.join(" ")).join(" | ")}`);
  });
  check(`${label}: no serious or critical accessibility issues`, found.length === 0, found.join("; "));
}

async function seedAccount(page) {
  await app(page, async () => {
    const F = await import("/src/finance/service.js");
    await F.openAccount("acct:e2e", { name: "Main account", opening: "500.00" });
    await F.addCategory("cat:e2e-food", { name: "Food", kind: "expense" });
  });
}

// ------------------------------------------------------------------ 1. Today
async function todayFlow(browser) {
  const { page, errors, finish } = await open(browser, "today-phone", PHONE, { record: true });
  await page.goto(`${BASE}/index.html`);
  await ready(page);
  check("Today opens first, titled Today", await page.title() === "Today — My Assistant" && await page.getByRole("heading", { level: 1, name: "Today" }).isVisible());
  const nav = page.locator(".app-nav");
  const navNames = await nav.locator("a").evaluateAll((links) => links.filter((a) => a.offsetParent).map((a) => a.textContent.trim()));
  check("phone bottom bar shows Today, Money, Plan, Health and More", JSON.stringify(navNames) === JSON.stringify(["Today", "Money", "Plan", "Health", "More"]), JSON.stringify(navNames));
  check("Today is marked as the current screen", await nav.getByRole("link", { name: "Today" }).getAttribute("aria-current") === "page");
  await seedAccount(page);
  await shot(page, "today-empty");

  await typeCapture(page, "12.50 lunch");
  const preview = page.locator("#capture-preview");
  check("capture preview: an amount becomes an expense", await preview.getByRole("button", { name: "Expense" }).getAttribute("aria-pressed") === "true");
  check("capture preview explains why", /Because: Contains an amount\./.test(await preview.innerText()), await preview.innerText());
  await shot(page, "capture-preview");
  await page.keyboard.press("Enter");
  await page.locator(".toast", { hasText: "Expense of €12.50 recorded." }).waitFor();
  let ops = await app(page, async () => (await (await import("/src/finance/service.js")).load()).operations.map((o) => `${o.type}:${o.description || ""}`));
  check("capture records the expense on the account", ops.includes("expense:lunch"), ops.join());
  await click(page, page.locator(".toast").getByRole("button", { name: "Reverse" }));
  await page.locator(".toast", { hasText: "Undone." }).waitFor();
  ops = await app(page, async () => (await (await import("/src/finance/service.js")).load()).operations.map((o) => o.type));
  check("Reverse from the toast adds a reversal and keeps the history", ops.includes("reversal") && ops.includes("expense"), ops.join());

  await typeCapture(page, "Phone the insurer tomorrow at 9:30");
  check("the capture field keeps focus and text while Today redraws after a change", await page.evaluate(() => document.activeElement?.getAttribute("aria-label")) === "Quick capture" && await page.getByRole("textbox", { name: "Quick capture" }).inputValue() === "Phone the insurer tomorrow at 9:30");
  check("a time and a date word make a reminder", await preview.getByRole("button", { name: "Reminder" }).getAttribute("aria-pressed") === "true" && /Date word “tomorrow”; Has a time \(09:30\)/.test(await preview.innerText()), await preview.innerText());
  await page.keyboard.press("Enter");
  await page.locator(".toast", { hasText: /Reminder set for .* at 09:30\./ }).waitFor();
  await page.locator("main", { hasText: "Phone the insurer" }).waitFor();
  check("the reminder appears under Next 7 days", await page.getByRole("region", { name: "Next 7 days" }).getByText("Phone the insurer").isVisible());
  await click(page, page.locator(".toast").last().getByRole("button", { name: "Undo" }));
  await page.waitForFunction(() => !document.querySelector("main")?.innerText.includes("Phone the insurer"));
  check("Undo removes the reminder", (await app(page, async () => (await (await import("/src/reminders/reminders.js")).listReminders()).length)) === 0);

  await typeCapture(page, "12.50 lunch");
  await click(page, preview.getByRole("button", { name: "Task" }));
  check("a type chip overrides the rules and says so", await preview.getByRole("button", { name: "Task" }).getAttribute("aria-pressed") === "true" && /Type chosen by you/.test(await preview.innerText()));
  await page.getByRole("textbox", { name: "Quick capture" }).fill("");

  await typeCapture(page, "Water the plants today !");
  await page.keyboard.press("Enter");
  const attention = page.getByRole("region", { name: "Needs attention" });
  await attention.getByText("Water the plants").waitFor();
  check("a dated task lands in Needs attention with high priority", /High/.test(await attention.locator(".agenda-item", { hasText: "Water the plants" }).innerText()));
  check("the brief line counts it", /1 due today/.test(await page.locator(".today-brief").innerText()), await page.locator(".today-brief").innerText());
  await shot(page, "today-agenda");
  await click(page, attention.getByRole("button", { name: "Complete Water the plants" }));
  await page.locator(".toast", { hasText: "Done: Water the plants." }).waitFor();
  await page.waitForFunction(() => !document.querySelector("[aria-label='Needs attention']")?.innerText.includes("Water the plants"));
  check("completing from Today removes it from the agenda", true);
  await click(page, page.locator(".toast", { hasText: "Done: Water the plants." }).getByRole("button", { name: "Undo" }));
  await attention.getByText("Water the plants").waitFor();
  check("Undo brings the task back", await attention.getByText("Water the plants").isVisible());
  await click(page, attention.getByRole("button", { name: "Move Water the plants to tomorrow" }));
  await page.locator(".toast", { hasText: "Moved “Water the plants” to tomorrow." }).waitFor();
  await page.getByRole("region", { name: "Next 7 days" }).getByText("Water the plants").waitFor();
  const moved = await app(page, async () => (await (await import("/src/tasks/tasks.js")).listTasks()).find((t) => t.title === "Water the plants").dueDate);
  check("Move to tomorrow changes the date only", moved > new Date().toLocaleDateString("en-CA"), moved);

  await click(page, nav.getByRole("link", { name: "More" }));
  await ready(page);
  check("More lists every other area", await page.getByRole("heading", { level: 1, name: "More" }).isVisible() && await page.locator(".hub-tile").count() >= 11);
  await shot(page, "more-phone");
  await click(page, page.locator(".hub-tile", { hasText: "Habits" }));
  await ready(page);
  check("a More tile opens its screen; More stays highlighted without claiming to be the page", await page.evaluate(() => location.hash) === "#/habits"
    && await nav.getByRole("link", { name: "More" }).evaluate((a) => a.classList.contains("active") && !a.hasAttribute("aria-current")));
  check("[today] no console errors", errors.length === 0, errors.join(" | "));
  await finish();
}

// ------------------------------------------------------------------ 2. Plan, Reminders, Money, Goals
async function planFlow(browser) {
  const { page, errors, finish } = await open(browser, "plan-money-desktop", DESKTOP, { record: true });
  await page.goto(`${BASE}/index.html#/planning`);
  await ready(page);
  await seedAccount(page);
  const t = today();
  await app(page, async (t) => {
    const T = await import("/src/tasks/tasks.js");
    const D = await import("/src/progress/dates.js");
    await T.createTask("task:e2e-overdue", { title: "Renew passport", dueDate: D.addDays(t, -2) });
    await T.createTask("task:e2e-later", { title: "Book flights", dueDate: D.addDays(t, 3) });
    await T.createTask("task:e2e-anytime", { title: "Sort photos" });
  }, t);
  await ready(page);
  const tabs = page.locator(".segmented");
  check("Plan shows Today, Upcoming, Anytime and Done tabs with counts", /Today\s*1/.test(await tabs.innerText()) && /Upcoming\s*1/.test(await tabs.innerText()) && /Anytime\s*1/.test(await tabs.innerText()), await tabs.innerText());
  check("overdue work sits at the top of Today", await page.locator(".agenda-group", { hasText: "Overdue" }).getByText("Renew passport").isVisible());

  await click(page, page.getByRole("button", { name: "Add task with details" }));
  const form = page.getByRole("dialog", { name: "Add task" });
  await form.getByLabel("Task").fill("Stretch");
  await form.getByLabel("Repeats").selectOption("daily");
  await click(page, form.getByRole("button", { name: "Save" }));
  await page.locator(".agenda-item", { hasText: "Stretch" }).waitFor();
  check("a repeating task shows how it repeats", /Every day/.test(await page.locator(".agenda-item", { hasText: "Stretch" }).innerText()));
  await shot(page, "plan-today");
  await click(page, page.getByRole("button", { name: "Complete Stretch" }));
  await page.locator(".toast", { hasText: /Done\. Next: / }).waitFor();
  const stretch = await app(page, async () => (await (await import("/src/tasks/tasks.js")).listTasks()).filter((x) => x.title === "Stretch").map((x) => ({ id: x.id, done: x.completed, due: x.dueDate })));
  check("completing a repeating task keeps a done copy and moves it to tomorrow", stretch.length === 2 && stretch.some((x) => x.done) && stretch.some((x) => !x.done && x.due > t), JSON.stringify(stretch));
  await click(page, tabs.getByRole("button", { name: /Upcoming/ }));
  check("Upcoming now lists the next Stretch", await page.locator(".agenda-item", { hasText: "Stretch" }).isVisible());
  await click(page, tabs.getByRole("button", { name: /Done/ }));
  check("Done lists the completed Stretch", await page.getByRole("button", { name: "Stretch" }).first().isVisible());
  await click(page, tabs.getByRole("button", { name: /Anytime/ }));
  await click(page, page.getByRole("button", { name: "More actions for Sort photos" }));
  await click(page, page.getByRole("dialog").getByRole("button", { name: "Move to today" }));
  await click(page, tabs.getByRole("button", { name: /^Today/ }));
  await page.locator(".agenda-item", { hasText: "Sort photos" }).waitFor();
  check("the task menu moves an undated task to today", true);
  await click(page, page.getByRole("button", { name: "Sort photos", exact: true }));
  const edit = page.getByRole("dialog", { name: "Edit task" });
  await edit.waitFor();
  check("a task title opens its edit form", await edit.getByLabel("Task").inputValue() === "Sort photos");
  await page.keyboard.press("Escape");
  await edit.waitFor({ state: "detached" });

  await app(page, async (t) => {
    const R = await import("/src/reminders/reminders.js");
    await R.createReminder("rem:e2e", { title: "Dentist", date: t, time: "23:59" });
  }, t);
  await go(page, "reminders");
  check("Reminders lists today's reminder with its time", /23:59/.test(await page.locator(".agenda-item", { hasText: "Dentist" }).innerText()));
  await click(page, page.getByRole("button", { name: "More actions for Dentist" }));
  await click(page, page.getByRole("dialog").getByRole("button", { name: "Reschedule to tomorrow" }));
  await page.locator(".toast", { hasText: "Reminder rescheduled." }).waitFor();
  const remDate = await app(page, async () => (await (await import("/src/reminders/reminders.js")).listReminders())[0].date);
  check("a reminder can be rescheduled from its menu", remDate > t, remDate);

  await app(page, async (t) => {
    const F = await import("/src/finance/service.js");
    await F.post("op:e2e-1", { accountId: "acct:e2e", type: "expense", amount: "30.00", description: "Groceries", categoryId: "cat:e2e-food", occurredOn: t });
  }, t);
  await go(page, "finance");
  const insights = page.getByRole("region", { name: "Spending insights" });
  check("Money shows what is available to spend", /€470\.00/.test(await page.locator(".hero-card").innerText()), await page.locator(".hero-card").innerText());
  check("spending insights list categories with their share", /Food\s*€30\.00 · 100%/.test(await insights.innerText()), await insights.innerText());
  check("a month-end figure is labelled as an estimate, or explained when there is none", /Estimate|month-end estimate appears/.test(await insights.innerText()));
  await click(page, page.getByRole("button", { name: "Record expense" }));
  const money = page.getByRole("dialog", { name: /expense/i });
  await money.getByLabel(/Amount/).fill("7.30");
  await money.getByLabel(/Note|Description/).fill("Coffee");
  await click(page, money.getByRole("button", { name: "Save" }));
  await page.locator("[data-finance-section='Activity Log'] .txn", { hasText: "Coffee" }).waitFor();
  check("Record expense adds it to the activity log", true);
  check("Money keeps its Activity Log with search", await page.getByLabel("Search transactions").isVisible());
  await shot(page, "money-desktop");

  await app(page, async () => {
    const G = await import("/src/goals/personal.js");
    await G.savePersonalGoal("goal:e2e", { name: "Learn Spanish", category: "learning" });
  });
  await go(page, "goals");
  await click(page, page.getByRole("button", { name: "Add task for this goal" }));
  const goalTask = page.getByRole("dialog", { name: "Add task for Learn Spanish" });
  await goalTask.getByLabel("Task").fill("Lesson 1");
  await click(page, goalTask.getByRole("button", { name: "Save" }));
  await page.getByText("0 of 1 done").waitFor();
  check("a goal shows the tasks linked to it", await page.getByText("Next: Lesson 1").isVisible());
  check("[plan] no console errors", errors.length === 0, errors.join(" | "));
  await finish();
}

// ------------------------------------------------------------------ 3. keyboard and 4. settings
async function keyboardAndSettings(browser) {
  const { page, errors, finish } = await open(browser, "keyboard-settings-desktop", DESKTOP, { record: true });
  await page.goto(`${BASE}/index.html`);
  await ready(page);
  check("desktop shows the sidebar with search and every area", await page.locator("#open-command-desktop").isVisible() && await page.locator(".app-sidebar").getByRole("link", { name: "Journal" }).isVisible() && await page.locator(".app-sidebar").getByRole("link", { name: "Shopping" }).isVisible());
  await page.keyboard.press("?");
  const help = page.getByRole("dialog", { name: "Keyboard shortcuts" });
  await help.waitFor();
  check("? lists the keyboard shortcuts", /g then m/i.test(await help.innerText()) || /Money/.test(await help.innerText()));
  await shot(page, "shortcuts");
  await page.keyboard.press("Escape");
  await help.waitFor({ state: "detached" });
  await page.keyboard.press("g");
  await page.keyboard.press("m");
  await ready(page);
  check("g then m opens Money", await page.evaluate(() => location.hash) === "#/finance");
  await page.keyboard.press("g");
  await page.keyboard.press("p");
  await ready(page);
  check("g then p opens Plan", await page.evaluate(() => location.hash) === "#/planning");
  await page.keyboard.press("n");
  const quick = page.getByRole("dialog", { name: /Quick add/ });
  await quick.waitFor();
  check("n opens Quick add", await quick.isVisible());
  await page.keyboard.press("Escape");
  await quick.waitFor({ state: "detached" });
  await page.keyboard.press("/");
  const search = page.locator("dialog[open]");
  await search.waitFor();
  await page.keyboard.type("money", { delay: RECORD ? 60 : 0 });
  await page.waitForFunction(() => /Open Money/.test(document.querySelector("dialog[open]")?.innerText || "")).catch(() => {});
  check("/ opens search and finds screens by their new names", /Open Money/.test(await search.innerText()));
  await page.keyboard.press("Escape");
  await go(page, "settings");
  const field = page.getByRole("textbox").first();
  await field.focus();
  await page.keyboard.press("g");
  await page.keyboard.press("m");
  await pause(page, 150);
  check("shortcuts are ignored while typing", await page.evaluate(() => location.hash) === "#/settings");
  await page.locator("body").click({ position: { x: 5, y: 5 } }).catch(() => {});

  const personalize = page.locator(".panel", { has: page.getByRole("heading", { name: "Personalize" }) });
  await personalize.scrollIntoViewIfNeeded();
  await click(page, personalize.getByRole("checkbox", { name: "Money this month" }));
  await click(page, personalize.getByRole("button", { name: "Move up Next 7 days" }));
  await personalize.locator("#pref-start").selectOption("planning");
  await shot(page, "settings-personalize");
  await go(page, "dashboard");
  check("a hidden Today section is not shown", !(await page.getByRole("region", { name: "Money this month" }).count()));
  await page.goto(`${BASE}/index.html`);
  await ready(page);
  check("the chosen start screen opens after a reload", await page.evaluate(() => location.hash) === "#/planning");
  await page.goto(`${BASE}/index.html#/dashboard`);
  await ready(page);
  check("preferences survive a reload", !(await page.getByRole("region", { name: "Money this month" }).count()));
  await go(page, "settings");
  await click(page, page.getByRole("button", { name: "Reset layout" }));
  await page.locator("#pref-start").selectOption("dashboard");
  await go(page, "dashboard");
  check("Reset layout brings the sections back", await page.getByRole("region", { name: "Money this month" }).count() === 1);
  check("[keyboard and settings] no console errors", errors.length === 0, errors.join(" | "));
  await finish();
}

// ------------------------------------------------------------------ 5. backups from earlier versions
async function backups(browser) {
  const { page, errors, finish } = await open(browser, "restore-v6.0", PHONE, { record: true });
  await page.goto(`${BASE}/index.html#/settings`);
  await ready(page);
  const fixture = (name) => path.join(__dirname, "..", "fixtures", name);
  const dump = () => app(page, async () => {
    const { readStores } = await import("/src/progress/store.js");
    const { STORES } = await import("/src/core/backup/validation.js");
    return JSON.stringify(await readStores([...STORES]));
  });

  await page.getByLabel("Backup file").setInputFiles(fixture("v6.0-backup.json"));
  await click(page, page.getByRole("button", { name: "Restore backup" }));
  const unlock = page.getByRole("dialog", { name: "Unlock this backup" });
  await unlock.getByLabel("Password", { exact: true }).fill("fixture-v6.0-pass");
  await click(page, unlock.getByRole("button", { name: "Continue" }));
  const review = page.getByRole("dialog", { name: "Review restore" });
  await review.waitFor();
  check("V6.0 backup: the review names its version", /v6\.0|database version 4/.test(await review.innerText()), await review.innerText());
  await shot(page, "restore-review-v6.0");
  await click(page, review.getByRole("button", { name: "Continue to restore" }));
  await page.waitForFunction(() => /Restore completed/.test(document.querySelector("main p[role=status]")?.textContent || ""));
  await go(page, "progress");
  check("V6.0 backup: its journal entry is back, diacritics intact", await page.locator(".journal-card", { hasText: "Ședință cu banca v6.0" }).isVisible());
  await go(page, "finance");
  check("V6.0 backup: its expense is back", await page.locator(".txn", { hasText: "Piață v6.0" }).isVisible());
  await go(page, "habits");
  check("V6.0 backup: its habit is back", await page.getByText("Citit 20 de pagini").first().isVisible());
  await go(page, "planning");
  check("V6.0 backup: its task shows as overdue in Plan", await page.locator(".agenda-group", { hasText: "Overdue" }).getByText("Plătește chiria").isVisible());

  const before = await dump();
  const wrong = await app(page, async (file) => {
    const B = await import("/src/core/backup/backup.js");
    try { await B.decryptBackup(file, "not-the-password"); return "accepted"; } catch (e) { return e.message; }
  }, JSON.parse(fs.readFileSync(fixture("v6.1-backup.json"), "utf8")));
  check("a wrong password is refused with a plain message", wrong !== "accepted" && /password/i.test(wrong), wrong);
  check("a refused backup changes nothing", await dump() === before);

  for (const [name, password, probe] of [["v6.1-backup.json", "fixture-v6.1-pass", "Ședință cu banca v6.1"], ["v5.10-backup.json", "fixture-pass-2026", null]]) {
    const outcome = await app(page, async ({ file, password }) => {
      const B = await import("/src/core/backup/backup.js");
      const data = await B.validate(await B.decryptBackup(file, password));
      await B.restore(data);
      const { readStores } = await import("/src/progress/store.js");
      const s = await readStores(["accounts", "journal_entries", "habits", "tasks", "meta"]);
      return { accounts: s.accounts.length, journal: s.journal_entries.map((j) => j.title), habits: s.habits.length, tasks: s.tasks.length };
    }, { file: JSON.parse(fs.readFileSync(fixture(name), "utf8")), password });
    if (probe) check(`${name}: restores with its records`, outcome.accounts === 1 && outcome.journal.includes(probe) && outcome.habits === 1 && outcome.tasks === 1, JSON.stringify(outcome));
    else check(`${name}: restores, newer areas start empty`, outcome.accounts >= 1 && outcome.journal.length === 0 && outcome.habits === 0, JSON.stringify(outcome));
    await go(page, "dashboard");
    check(`${name}: Today opens on the restored data without errors`, await page.getByRole("heading", { level: 1, name: "Today" }).isVisible() && !(await brokenText(page)));
  }
  check("[backups] no console errors", errors.length === 0, errors.join(" | "));
  await finish();
}

// ------------------------------------------------------------------ 6. offline
async function offline(browser) {
  const { context, page, errors, finish } = await open(browser, "offline", PHONE, { serviceWorkers: true });
  await page.goto(`${BASE}/index.html`);
  await ready(page);
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.waitForFunction(async () => {
    const { APP_VERSION } = await import("/src/core/version.js");
    if (!(await caches.has(`my-assistant-v${APP_VERSION}`))) return false;
    const cache = await caches.open(`my-assistant-v${APP_VERSION}`);
    return (await cache.keys()).length > 90;
  }, null, { timeout: 30000, polling: 250 });
  check("the offline cache is filled on the first visit", true);
  await context.setOffline(true);
  await page.reload();
  await ready(page);
  check("offline: Today opens", await page.getByRole("heading", { level: 1, name: "Today" }).isVisible());
  for (const route of ["finance", "planning", "more", "progress", "settings"]) {
    await go(page, route);
    check(`offline: ${route} opens`, await page.locator("main h1.view-title").isVisible() && !(await brokenText(page)));
  }
  await context.setOffline(false);
  check("[offline] no console errors", errors.length === 0, errors.join(" | "));
  await finish();
}

// ------------------------------------------------------------------ 7. layouts
async function layouts(browser) {
  for (const [label, viewport] of VIEWPORTS) {
    const { page, errors, finish } = await open(browser, `layout-${label}`, viewport);
    await page.goto(`${BASE}/index.html`);
    await ready(page);
    await seedAccount(page);
    await app(page, async () => {
      const T = await import("/src/tasks/tasks.js");
      await T.createTask("task:layout", { title: "A rather long task title that should wrap politely on a small phone screen", dueDate: new Date().toLocaleDateString("en-CA"), recurrence: "weekly" });
    });
    const overflow = [];
    const broken = [];
    for (const route of ROUTES) {
      await go(page, route);
      if (!(await noOverflow(page))) overflow.push(route);
      const b = await brokenText(page);
      if (b) broken.push(`${route}: ${b}`);
    }
    check(`[${label}] no screen scrolls sideways`, overflow.length === 0, overflow.join(", "));
    check(`[${label}] no null, undefined or NaN text`, broken.length === 0, broken.join("; "));
    const bar = await page.locator(".app-nav").evaluate((n) => getComputedStyle(n).position);
    check(`[${label}] navigation suits the width`, viewport.width < 768 ? bar === "fixed" : bar !== "fixed", bar);
    await go(page, "dashboard");
    await shot(page, `layout-${label}`);
    check(`[${label}] no console errors`, errors.length === 0, errors.join(" | "));
    await finish();
  }
}

// ------------------------------------------------------------------ 8. accessibility
async function accessibility(browser) {
  for (const scheme of ["light", "dark"]) {
    for (const [label, viewport] of [["phone", PHONE], ["desktop", DESKTOP]]) {
      const { page, finish } = await open(browser, `axe-${scheme}-${label}`, viewport, { colorScheme: scheme });
      await page.goto(`${BASE}/index.html`);
      await ready(page);
      await seedAccount(page);
      await app(page, async () => {
        const T = await import("/src/tasks/tasks.js");
        await T.createTask("task:axe", { title: "Check accessibility", dueDate: new Date().toLocaleDateString("en-CA"), priority: "high" });
        const F = await import("/src/finance/service.js");
        await F.post("op:axe", { accountId: "acct:e2e", type: "expense", amount: "9.99", description: "Lunch", categoryId: "cat:e2e-food" });
      });
      for (const route of ["dashboard", "more", "planning", "finance", "goals", "reminders", "journal", "settings", "review"]) {
        await go(page, route);
        await axeScan(page, `[${scheme}, ${label}] ${route}`);
      }
      await go(page, "dashboard");
      await page.getByRole("textbox", { name: "Quick capture" }).fill("12.50 lunch");
      await pause(page, 100);
      await axeScan(page, `[${scheme}, ${label}] capture preview`);
      await finish();
    }
  }
}

(async () => {
  if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
  if (RECORD) fs.mkdirSync(RECORD, { recursive: true });
  const browser = await chromium.launch({ executablePath: fs.existsSync(CHROME) ? CHROME : undefined });
  const only = (process.env.ONLY || "").split(",").filter(Boolean);
  const flows = { todayFlow, planFlow, keyboardAndSettings, backups, offline, layouts, accessibility };
  for (const [name, flow] of Object.entries(flows)) {
    if (only.length && !only.includes(name)) continue;
    try { await flow(browser); } catch (e) { check(`${name} finished`, false, e.stack || e.message); }
  }
  await browser.close();
  for (const r of results) console.log(`${r.ok ? "PASS" : "FAIL"} ${r.name}${r.detail ? ` — ${r.detail}` : ""}`);
  const failed = results.filter((r) => !r.ok).length;
  console.log(`${results.length - failed} passed, ${failed} failed`);
  process.exit(failed ? 1 : 0);
})();
