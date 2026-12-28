// v6.1 browser checks in headless Chrome, each in a fresh temporary profile (no real browser data is touched).
// 1. A newer database (IndexedDB version 5) blocks the app with a clear screen and stays byte-for-byte unchanged.
// 2. The real V5.10 app opened on a v6.1 database leaves it intact (V5.10 has no guard; it only fails to open it).
// 3. Restore: review screen, cancel, safety copy, replace; newer and damaged files are refused.
// 4. A change in one tab redraws the other tab. Long finance histories draw in pages; search still reaches old rows.
// 5. Phone and desktop sizes in portrait and landscape: no overflow, no broken text, dashboard links, search.
// 6. axe-core accessibility scan of the main screens in Light and Dark, at phone and desktop width.
//
// Setup:
//   python3 -m http.server 8765 --bind 127.0.0.1                 (repository root)
//   V5.10 on one origin with this copy, as in v510-upgrade.cjs:
//   git archive bcadbb61a93cda66dade94f800eabde563faa93f | tar -x -C /tmp/v510
//   mkdir -p /tmp/serve && ln -s /tmp/v510 /tmp/serve/v510 && ln -s "$PWD" /tmp/serve/current
//   (cd /tmp/serve && python3 -m http.server 8766 --bind 127.0.0.1)
// Run: NODE_PATH=<folder with playwright and axe-core>/node_modules node tests/e2e/v61-browser.cjs
// Optional: SHOTS=<folder> saves screenshots, RECORD=<folder> saves one video per flow.

const { chromium } = require("playwright");
const fs = require("fs");
const os = require("os");
const path = require("path");

const BASE = process.env.BASE || "http://127.0.0.1:8765";
const BASE510 = process.env.BASE510 || "http://127.0.0.1:8766";
const CHROME = process.env.CHROME || "/usr/local/bin/google-chrome";
const SHOTS = process.env.SHOTS || "";
const RECORD = process.env.RECORD || "";
const PACE = RECORD ? 450 : 40;
let AXE = "";
try { AXE = fs.readFileSync(require.resolve("axe-core/axe.min.js"), "utf8"); } catch { AXE = ""; }

const VIEWPORTS = [
  ["phone-portrait", { width: 390, height: 844 }],
  ["phone-landscape", { width: 844, height: 390 }],
  ["tablet-portrait", { width: 820, height: 1180 }],
  ["desktop-landscape", { width: 1440, height: 900 }]
];

const results = [];
const check = (name, ok, detail = "") => results.push({ name, ok: Boolean(ok), detail: ok ? "" : String(detail) });

// Visible cursor and labels for special keys, drawn without taking focus or blocking clicks.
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
      const special = { Enter: "↵ Enter", Escape: "Esc", Tab: "Tab", Backspace: "⌫" }[e.key];
      if (!special && !e.metaKey && !e.ctrlKey) return;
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
  const recordDir = RECORD && options.record ? fs.mkdtempSync(path.join(os.tmpdir(), `v61-${label}-`)) : null;
  const context = await browser.newContext({
    viewport, locale: "en-GB", timezoneId: "Europe/Bucharest", acceptDownloads: true,
    ...(options.colorScheme ? { colorScheme: options.colorScheme } : {}),
    ...(recordDir ? { recordVideo: { dir: recordDir, size: viewport } } : {})
  });
  await context.addInitScript(OVERLAY);
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  // The JSON page used to seed a database asks for /favicon.ico; the app itself declares its icon.
  page.on("console", (m) => { if (m.type() === "error" && !/\/favicon\.ico$/.test(m.location()?.url || "")) errors.push(`${m.text()} ${m.location()?.url || ""}`.trim()); });
  const finish = async () => {
    const video = page.video();
    await context.close();
    if (video && RECORD) fs.copyFileSync(await video.path(), path.join(RECORD, `v6.1-${label}.webm`));
  };
  return { context, page, errors, finish };
}

const pause = (page, ms = PACE) => page.waitForTimeout(ms);
const click = async (page, locator) => { await locator.scrollIntoViewIfNeeded(); await locator.hover(); await pause(page); await locator.click(); await pause(page); };
const shot = async (page, name, fullPage = false) => { if (SHOTS) await page.screenshot({ path: path.join(SHOTS, `v6.1-${name}.png`), fullPage }); };
const noOverflow = (page) => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);
const brokenText = (page) => page.evaluate(() => {
  const text = [document.querySelector("main")?.innerText || "", ...[...document.querySelectorAll("dialog[open]")].map((d) => d.innerText)].join("\n");
  return (text.match(/\b(null|undefined|NaN)\b|\[object Object\]/) || [""])[0];
});

/** Every store, version and row of the app database, read without upgrading it. */
const dumpDb = (page) => page.evaluate(async () => {
  const db = await new Promise((resolve, reject) => { const r = indexedDB.open("my-assistant-db"); r.onsuccess = () => resolve(r.result); r.onerror = () => reject(r.error); });
  const out = { version: db.version, stores: [...db.objectStoreNames].sort(), rows: {} };
  for (const n of out.stores) out.rows[n] = await new Promise((resolve) => { db.transaction(n).objectStore(n).getAll().onsuccess = (e) => resolve(e.target.result); });
  db.close();
  return out;
});

// With a modal open, the page behind it is inert and dimmed by the backdrop, so only the dialog is scanned.
async function axeScan(page, where, scope = null) {
  if (!AXE) return check(`${where}: accessibility scan`, false, "axe-core is not installed next to playwright");
  await page.addScriptTag({ content: AXE });
  const violations = await page.evaluate(async (sel) => (await window.axe.run(sel ? document.querySelector(sel) : document, { resultTypes: ["violations"] })).violations
    .filter((v) => v.impact === "serious" || v.impact === "critical")
    .map((v) => `${v.id} (${v.nodes.length}): ${v.nodes[0]?.target.join(" ")}`), scope);
  check(`${where}: no serious or critical accessibility issues`, violations.length === 0, violations.join(" | "));
}

/** Records in every Personal OS area plus finance, through the app's own modules. */
async function seedRich(page, prefix = "") {
  await page.evaluate(async (p) => {
    const J = await import(`${p}/src/progress/journal.js`);
    const H = await import(`${p}/src/progress/habits.js`);
    const M = await import(`${p}/src/progress/milestones.js`);
    const F = await import(`${p}/src/finance/service.js`);
    const { localToday, addDays } = await import(`${p}/src/progress/dates.js`);
    const t = localToday();
    await F.openAccount("acct:v61", { name: "Current account", opening: "1500.00" });
    await F.post("op:v61-exp", { accountId: "acct:v61", type: "expense", amount: "42.50", description: "Cumpărături", occurredOn: addDays(t, -3) });
    await F.addGoal("sg:v61", { name: "Vacanță", amount: "800.00" });
    await F.allocate("op:v61-alloc", { goalId: "sg:v61", direction: "add", amount: "200.00" });
    await J.saveEntry({ title: "Sănătate: am alergat 10 km", type: "achievement", category: "Sport", tags: "alergare, sănătate", importance: 3, eventDate: addDays(t, -2) });
    await J.saveEntry({ title: "A very long reflection title that should wrap cleanly on a narrow phone screen without overflowing", type: "reflection", description: "x".repeat(400), eventDate: addDays(t, -10) });
    const walk = await H.saveHabit({ name: "Walk", frequency: "daily", startDate: addDays(t, -40), target: "30", unit: "min" });
    for (let i = 1; i <= 30; i += 1) if (i % 4) await H.recordCompletion(walk, { date: addDays(t, -i), value: "30" });
    const gym = await H.saveHabit({ name: "Gym", frequency: "times_per_week", times: "3", startDate: addDays(t, -20) });
    for (const d of [1, 3, 5, 8, 10, 15]) await H.recordCompletion(gym, { date: addDays(t, -d) });
    await M.saveMilestone({ title: "Vacation fund", kind: "numeric", sourceKind: "savings_goal", sourceId: "sg:v61", targetValue: "800" });
    for (const status of ["planned", "in_progress", "paused", "cancelled"]) await M.saveMilestone({ title: `Milestone ${status.replace("_", " ")}`, status, targetDate: addDays(t, status === "planned" ? 30 : -5) });
    const done = await M.saveMilestone({ title: "Read 12 books", kind: "numeric", targetValue: "12", currentValue: "12" });
    await M.setMilestoneStatus(done, "completed", addDays(t, -1));
  }, prefix);
}

// ------------------------------------------------------------------ 1. newer database
async function newerDatabase(browser, label, viewport, record) {
  const { page, errors, finish } = await open(browser, `newer-database-${label}`, viewport, { record });
  await page.goto(`${BASE}/tests/fixtures/v5.10-backup.json`);
  await page.evaluate(() => new Promise((resolve, reject) => {
    const r = indexedDB.open("my-assistant-db", 5);
    r.onupgradeneeded = () => {
      const db = r.result;
      const meta = db.createObjectStore("meta", { keyPath: "id" });
      db.createObjectStore("journal_entries", { keyPath: "id" }).put({ id: "pj:future", title: "Saved by a newer version", eventDate: "2027-03-01" });
      db.createObjectStore("future_area", { keyPath: "id" }).put({ id: "x", value: 1 });
      meta.put({ id: "owner", name: "Robert" });
      meta.put({ id: "app:schema", dataVersion: 2, appVersion: "7.0" });
    };
    r.onsuccess = () => { r.result.close(); resolve(); };
    r.onerror = () => reject(r.error);
  }));
  const before = await dumpDb(page);
  await page.goto(`${BASE}/index.html#/finance`);
  const blocked = page.locator(".db-blocked");
  await blocked.waitFor({ timeout: 10000 });
  await pause(page, RECORD ? 1500 : 200);
  check(`[${label}] a newer database shows the block screen`, await page.getByRole("heading", { name: "Your records belong to a newer version" }).isVisible());
  const text = await blocked.innerText();
  check(`[${label}] the block screen names both versions and says nothing changed`, /database version 5/.test(text) && /v6\.1/.test(text) && /Nothing was changed/.test(text), text);
  check(`[${label}] navigation, quick add and search are hidden`, await page.evaluate(() => [...document.querySelectorAll(".app-nav, .shell-actions, .search-fab")].every((n) => !n.offsetParent) && !document.getElementById("search-fab")));
  check(`[${label}] the block screen fits without sideways scrolling`, await noOverflow(page));
  await shot(page, `newer-database-${label}`);
  await page.evaluate(() => { location.hash = "#/settings"; });
  await pause(page, 300);
  check(`[${label}] changing the address does not open a screen`, await blocked.isVisible() && (await page.locator("h1").allInnerTexts()).join() === "Your records belong to a newer version" && (await page.title()) === "Newer data found — My Assistant");
  if (label === "phone-portrait") await axeScan(page, `[${label}] block screen`);
  const reload = page.getByRole("button", { name: "Load the newest version" });
  await click(page, reload);
  await page.waitForLoadState("load");
  await page.locator(".db-blocked").waitFor({ timeout: 10000 });
  check(`[${label}] still blocked after loading the newest available copy`, await page.locator(".db-blocked").isVisible());
  await pause(page, 500);
  const after = await dumpDb(page);
  check(`[${label}] the newer database keeps version, stores and every record`, JSON.stringify(after) === JSON.stringify(before), JSON.stringify({ before: before.version, after: after.version, stores: after.stores }));
  check(`[${label}] no console errors on the block screen`, errors.length === 0, errors.join(" | "));
  await finish();
}

// ------------------------------------------------------------- 2. real V5.10 on v6.1 data
async function v510OnNewerData(browser) {
  const { page, finish } = await open(browser, "v510-on-v61-data", { width: 1280, height: 800 });
  await page.goto(`${BASE510}/current/index.html#/dashboard`);
  await page.waitForSelector("h1.view-title");
  await seedRich(page, "/current");
  const before = await dumpDb(page);
  check("v6.1 database for the V5.10 check is version 4 with records", before.version === 4 && before.rows.habits.length === 2 && before.rows.journal_entries.length === 2);
  for (const route of ["finance", "journal", "health", "settings", "dashboard"]) {
    await page.goto(`${BASE510}/v510/index.html#/${route}`);
    await page.waitForTimeout(1200);
  }
  const v510Text = await page.locator("main").innerText();
  await shot(page, "v510-opening-v61-database");
  const after = await dumpDb(page);
  check("V5.10 opening a v6.1 database leaves version, stores and records unchanged", JSON.stringify(after) === JSON.stringify(before), `version ${after.version}`);
  // V5.10 has no downgrade guard of its own: it shows the raw IndexedDB message on each screen.
  check("V5.10 shows a raw storage error, not a clear explanation (older versions lack the v6.1 guard)", /The requested version \(3\) is less than the existing version \(4\)/.test(v510Text), v510Text.slice(0, 200));
  results.at(-1).note = `V5.10 shows: ${v510Text.replace(/\s+/g, " ").slice(0, 160)}`;
  await page.goto(`${BASE510}/current/index.html#/progress`);
  await page.waitForSelector("h1.view-title");
  await pause(page, 500);
  check("v6.1 still opens the same records afterwards", await page.locator(".journal-card__title", { hasText: "Sănătate: am alergat 10 km" }).isVisible());
  await finish();
}

// --------------------------------------------------------------------------- 3. restore
async function restoreFlow(browser, record) {
  const viewport = { width: 1280, height: 800 };
  const { page, errors, finish } = await open(browser, "restore-review", viewport, { record });
  await page.goto(`${BASE}/index.html#/dashboard`);
  await page.waitForSelector("h1.view-title");
  const backup = await page.evaluate(async () => {
    const J = await import("/src/progress/journal.js");
    const H = await import("/src/progress/habits.js");
    const F = await import("/src/finance/service.js");
    await F.openAccount("acct:r", { name: "Backup account", opening: "300.00" });
    await J.saveEntry({ title: "Kept in the backup" });
    await J.saveEntry({ title: "Also in the backup" });
    await H.saveHabit({ name: "Backup habit", frequency: "daily" });
    const { buildBackup } = await import("/src/core/backup/backup.js");
    const b = await buildBackup();
    const M = await import("/src/progress/milestones.js");
    await J.saveEntry({ title: "Only on this device" });
    await M.saveMilestone({ title: "Device-only milestone" });
    return b;
  });
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "v61-restore-"));
  const plainFile = path.join(dir, "my-assistant-backup.json");
  fs.writeFileSync(plainFile, JSON.stringify(backup));
  const newerFile = path.join(dir, "from-newer-version.json");
  fs.writeFileSync(newerFile, JSON.stringify({ app: "my-assistant", format: 2, encrypted: { salt: "x", iv: "y", data: "z" }, dbVersion: 5, appVersion: "7.0" }));
  const brokenFile = path.join(dir, "truncated.json");
  fs.writeFileSync(brokenFile, JSON.stringify(backup).slice(0, 200));

  await page.goto(`${BASE}/index.html#/settings`);
  await page.waitForSelector("h1.view-title");
  const status = page.locator("main p[role=status]").first();
  const fileInput = page.getByLabel("Backup file");
  const restoreButton = page.getByRole("button", { name: "Restore backup" });
  const before = await dumpDb(page);

  await fileInput.setInputFiles(newerFile);
  await click(page, restoreButton);
  await pause(page, 300);
  const statusInView = await status.evaluate((n) => { const r = n.getBoundingClientRect(); return r.height > 0 && r.top >= 0 && r.bottom <= innerHeight + 1; });
  check("restore: the refusal message is on screen, styled as a warning", statusInView && await status.evaluate((n) => n.classList.contains("warning")));
  await shot(page, "restore-refused-newer");
  check("restore: a backup from a newer version is refused before the password", /newer version.*database version 5, app v7\.0.*Nothing was changed/.test(await status.innerText()) && !(await page.locator("dialog[open]").count()), await status.innerText());
  await fileInput.setInputFiles(brokenFile);
  await click(page, restoreButton);
  await pause(page, 300);
  check("restore: a truncated file gets a plain message", /not a readable My Assistant backup/.test(await status.innerText()), await status.innerText());

  await fileInput.setInputFiles(plainFile);
  await click(page, restoreButton);
  await click(page, page.getByRole("dialog", { name: "Unencrypted backup" }).getByRole("button", { name: "Continue" }));
  const review = page.getByRole("dialog", { name: "Review restore" });
  await review.waitFor();
  await pause(page, RECORD ? 1500 : 100);
  const reviewText = await review.innerText();
  check("restore review names the backup's app and database version", /by My Assistant v6\.1, database version 4/.test(reviewText), reviewText);
  check("restore review compares areas and flags losses", /Journal entries\s+3\s+2 \(1 fewer\)/.test(reviewText) && /Milestones\s+1\s+0 \(1 fewer\)/.test(reviewText) && /more records than the backup in: journal entries, milestones/.test(reviewText), reviewText);
  await shot(page, "restore-review");
  await axeScan(page, "restore review dialog", "dialog[open]");
  await click(page, review.getByRole("button", { name: "Cancel" }));
  await review.waitFor({ state: "detached" });
  check("restore: cancelling the review changes nothing", JSON.stringify(await dumpDb(page)) === JSON.stringify(before));

  await click(page, restoreButton);
  await click(page, page.getByRole("dialog", { name: "Unencrypted backup" }).getByRole("button", { name: "Continue" }));
  await click(page, page.getByRole("dialog", { name: "Review restore" }).getByRole("button", { name: "Continue to restore" }));
  const safety = page.getByRole("dialog", { name: "Protect the safety copy" });
  await safety.waitFor();
  await safety.getByLabel("Password", { exact: true }).fill("short");
  await safety.getByLabel("Confirm password").fill("short");
  await click(page, safety.getByRole("button", { name: "Continue" }));
  check("restore: the safety copy password needs 8 characters", /at least 8 characters/.test(await safety.innerText()));
  await safety.getByLabel("Password", { exact: true }).fill("safety-copy-2026");
  await safety.getByLabel("Confirm password").fill("safety-copy-2026");
  const download = page.waitForEvent("download");
  await click(page, safety.getByRole("button", { name: "Continue" }));
  const file = await download;
  const safetyJson = JSON.parse(fs.readFileSync(await file.path(), "utf8"));
  check("restore: the safety copy is a password-protected backup of this device", safetyJson.app === "my-assistant" && safetyJson.format === 2 && safetyJson.dbVersion === 4 && safetyJson.appVersion === "6.1" && !JSON.stringify(safetyJson).includes("Only on this device"));
  const decrypted = await page.evaluate(async (f) => {
    const { decryptBackup, validate } = await import("/src/core/backup/backup.js");
    const data = await validate(await decryptBackup(f, "safety-copy-2026"));
    return { journal: data.journal_entries.length, milestones: data.milestones.length };
  }, safetyJson);
  check("restore: the safety copy holds the records about to be replaced", decrypted.journal === 3 && decrypted.milestones === 1, JSON.stringify(decrypted));
  await click(page, page.getByRole("dialog", { name: "Replace all data" }).getByRole("button", { name: "Replace" }));
  await page.waitForFunction(() => /Restore completed/.test(document.querySelector("main p[role=status]")?.textContent || ""));
  await pause(page, RECORD ? 1500 : 100);
  const after = await dumpDb(page);
  check("restore: the device now holds exactly the backup", after.rows.journal_entries.length === 2 && after.rows.milestones.length === 0 && after.rows.habits.length === 1 && after.rows.accounts.length === 1);
  check("restore: the status says other tabs refresh", /Other open My Assistant tabs refresh on their own/.test(await status.innerText()));
  check("restore: no console errors", errors.length === 0, errors.join(" | "));
  await shot(page, "restore-completed");
  await finish();
}

// ------------------------------------------------------------------------ 4. other tabs
async function otherTabs(browser) {
  const { context, page, errors, finish } = await open(browser, "two-tabs", { width: 1280, height: 800 });
  await page.goto(`${BASE}/index.html#/progress`);
  await page.waitForSelector("h1.view-title");
  const second = await context.newPage();
  await second.goto(`${BASE}/index.html#/progress`);
  await second.waitForSelector("h1.view-title");
  await page.evaluate(async () => (await import("/src/progress/journal.js")).saveEntry({ title: "Written in the first tab" }));
  const seen = await second.getByText("Written in the first tab").waitFor({ timeout: 4000 }).then(() => true, () => false);
  check("a journal entry saved in one tab appears in the other without reloading", seen);
  await second.goto(`${BASE}/index.html#/habits`);
  await second.waitForSelector("h1.view-title");
  await page.evaluate(async () => (await import("/src/progress/habits.js")).saveHabit({ name: "Habit from the first tab", frequency: "daily" }));
  check("a habit saved in one tab appears in the other", await second.getByText("Habit from the first tab").first().waitFor({ timeout: 4000 }).then(() => true, () => false));
  check("two tabs: no console errors", errors.length === 0, errors.join(" | "));
  await finish();
}

// ------------------------------------------------------------ finance activity paging
async function financePaging(browser) {
  const { page, errors, finish } = await open(browser, "finance-paging", { width: 1280, height: 800 });
  await page.goto(`${BASE}/index.html#/dashboard`);
  await page.waitForSelector("h1.view-title");
  await page.evaluate(async () => {
    const F = await import("/src/finance/service.js");
    await F.openAccount("acct:p", { name: "Paging account", opening: "5000.00" });
    await F.post("op:p-oldest", { accountId: "acct:p", type: "expense", amount: "1.00", description: "Oldest purchase", occurredOn: "2026-01-02" });
    for (let i = 0; i < 129; i += 1) await F.post(`op:p-${i}`, { accountId: "acct:p", type: "expense", amount: "2.00", description: `Purchase ${i}` });
  });
  await page.goto(`${BASE}/index.html#/finance`);
  await page.waitForSelector("h1.view-title");
  const log = page.locator("[data-finance-section='Activity Log']");
  await log.locator(".txn").first().waitFor();
  check("finance: a long history shows the newest 100 transactions first", (await log.locator(".txn").count()) === 100 && /Showing 100 of 131 transactions/.test(await log.innerText()));
  await click(page, log.getByRole("button", { name: "Show 31 more" }));
  check("finance: Show more reveals the rest", (await log.locator(".txn").count()) === 131 && !(await log.getByRole("button", { name: /Show \d+ more/ }).count()));
  await log.getByLabel("Search transactions").fill("oldest");
  check("finance: the transaction search still covers the whole history", (await log.locator(".txn").count()) === 1);
  await page.goto(`${BASE}/index.html#/dashboard`);
  await page.waitForSelector("h1.view-title");
  await page.keyboard.press("Control+k");
  const field = page.getByLabel("Search commands and records");
  await field.fill("oldest purchase");
  await page.locator(".search-hit", { hasText: "Oldest purchase" }).first().waitFor();
  await field.press("Enter");
  const hit = page.locator(".txn.is-search-hit");
  check("finance: search opens a transaction beyond the first 100", await hit.waitFor({ timeout: 5000 }).then(() => true, () => false) && /Oldest purchase/.test(await hit.innerText()));
  check("finance paging: no console errors", errors.length === 0, errors.join(" | "));
  await finish();
}

// ------------------------------------------------------------- 5. sizes and orientation
const ROUTES = ["dashboard", "progress", "habits", "milestones", "reality", "finance", "health", "journal", "goals", "calendar", "review", "planning", "reminders", "shopping", "settings"];

async function layouts(browser, label, viewport, record) {
  const { page, errors, finish } = await open(browser, `layout-${label}`, viewport, { record });
  await page.goto(`${BASE}/index.html#/dashboard`);
  await page.waitForSelector("h1.view-title");
  await seedRich(page);
  const overflow = [];
  const broken = [];
  for (const route of ROUTES) {
    await page.goto(`${BASE}/index.html#/${route}`);
    await page.waitForSelector("h1.view-title");
    await pause(page, 450);
    if (!(await noOverflow(page))) overflow.push(route);
    const bad = await brokenText(page);
    if (bad) broken.push(`${route}: ${bad}`);
    if (["dashboard", "habits", "milestones", "reality", "progress"].includes(route)) await shot(page, `${label}-${route}`);
  }
  check(`[${label}] no screen scrolls sideways`, overflow.length === 0, overflow.join(", "));
  check(`[${label}] no null, undefined or NaN text`, broken.length === 0, broken.join(", "));

  await page.goto(`${BASE}/index.html#/dashboard`);
  await page.waitForSelector("h1.view-title");
  await pause(page, 600);
  const hrefs = await page.evaluate(() => [...new Set([...document.querySelectorAll("main a[href^='#/']")].map((a) => a.getAttribute("href")))]);
  const wrong = [];
  for (const href of hrefs) {
    await page.goto(`${BASE}/index.html${href}`);
    await page.waitForSelector("h1.view-title");
    if ((await page.evaluate(() => location.hash)) !== href) wrong.push(href);
  }
  check(`[${label}] every dashboard link opens its own screen (${hrefs.length} links)`, hrefs.length >= 8 && wrong.length === 0, wrong.join(", "));

  // Search: two taps on the floating button within 2.5 s, then a query typed without diacritics.
  await page.goto(`${BASE}/index.html#/dashboard`);
  await page.waitForSelector("h1.view-title");
  const fab = page.locator("#search-fab");
  if (await fab.isVisible()) {
    await click(page, fab);
    await click(page, fab);
    const field = page.getByLabel("Search commands and records");
    await field.waitFor({ timeout: 2500 });
    await field.pressSequentially("sanatate alergat", { delay: RECORD ? 90 : 10 });
    const hit = page.locator(".search-hit", { hasText: "Sănătate: am alergat 10 km" });
    check(`[${label}] search finds Romanian text typed without diacritics`, await hit.first().waitFor({ timeout: 3000 }).then(() => true, () => false));
    await shot(page, `${label}-search`);
    await field.press("Enter");
    await page.waitForFunction(() => location.hash === "#/progress", null, { timeout: 3000 }).catch(() => {});
    check(`[${label}] Enter opens the first search result`, (await page.evaluate(() => location.hash)) === "#/progress");
  } else {
    check(`[${label}] floating search button is visible`, false);
  }
  check(`[${label}] no console errors`, errors.length === 0, errors.join(" | "));
  await finish();
}

// ------------------------------------------------------------------ 6. accessibility
async function accessibility(browser, scheme, width = "phone") {
  const viewport = width === "phone" ? { width: 390, height: 844 } : { width: 1440, height: 900 };
  const { page, finish } = await open(browser, `a11y-${scheme}-${width}`, viewport, { colorScheme: scheme });
  await page.goto(`${BASE}/index.html#/dashboard`);
  await page.waitForSelector("h1.view-title");
  await seedRich(page);
  for (const route of ["dashboard", "progress", "habits", "milestones", "reality", "settings"]) {
    await page.goto(`${BASE}/index.html#/${route}`);
    await page.waitForSelector("h1.view-title");
    await pause(page, 500);
    await axeScan(page, `[${scheme}, ${width}] ${route}`);
  }
  await page.goto(`${BASE}/index.html#/habits`);
  await page.waitForSelector("h1.view-title");
  await click(page, page.getByRole("button", { name: /New habit|Add habit/ }).first());
  const sheet = page.locator("dialog[open]");
  await sheet.waitFor();
  const focused = await page.evaluate(() => ({ tag: document.activeElement?.tagName, inDialog: Boolean(document.activeElement?.closest("dialog")), type: document.activeElement?.type }));
  check(`[${scheme}, ${width}] a form opens with its first field focused`, focused.inDialog && focused.tag === "INPUT" && focused.type === "text", JSON.stringify(focused));
  await axeScan(page, `[${scheme}, ${width}] habit form`, "dialog[open]");
  await finish();
}

(async () => {
  if (RECORD) fs.mkdirSync(RECORD, { recursive: true });
  if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
  const browser = await chromium.launch({ executablePath: fs.existsSync(CHROME) ? CHROME : undefined });
  await newerDatabase(browser, "phone-portrait", VIEWPORTS[0][1], true);
  await newerDatabase(browser, "desktop-landscape", VIEWPORTS[3][1], false);
  await v510OnNewerData(browser);
  await restoreFlow(browser, true);
  await otherTabs(browser);
  await financePaging(browser);
  for (const [label, viewport] of VIEWPORTS) await layouts(browser, label, viewport, label === "phone-portrait");
  for (const scheme of ["light", "dark"]) for (const width of ["phone", "desktop"]) await accessibility(browser, scheme, width);
  await browser.close();
  for (const r of results) console.log(`${r.ok ? "PASS" : "FAIL"} ${r.name}${r.detail ? ` — ${r.detail}` : ""}${r.note ? `\n     ${r.note}` : ""}`);
  const failed = results.filter((r) => !r.ok).length;
  console.log(`${results.length - failed} passed, ${failed} failed`);
  process.exit(failed ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
