// Upgrade check against the real V5.10 code.
// 1. Opens the V5.10 app, records data with its own modules, and exports an encrypted backup.
// 2. Opens the current app on the same origin, which upgrades that database from version 3 to 4.
// 3. Confirms every V5.10 record survived, the new stores exist, and the new modules work.
//
// Setup (one origin, two folders):
//   git archive bcadbb61a93cda66dade94f800eabde563faa93f | tar -x -C /tmp/v510
//   mkdir -p /tmp/serve && ln -s /tmp/v510 /tmp/serve/v510 && ln -s "$PWD" /tmp/serve/current
//   (cd /tmp/serve && python3 -m http.server 8766 --bind 127.0.0.1)
// Run: NODE_PATH=<folder with playwright>/node_modules node tests/e2e/v510-upgrade.cjs
// The browser uses a fresh temporary profile, so no real browser data is touched.
// Set WRITE_FIXTURE=1 to rewrite tests/fixtures/v5.10-backup.json from this run.

const { chromium } = require("playwright");
const fs = require("fs");
const path = require("path");

const BASE = process.env.BASE || "http://127.0.0.1:8766";
const CHROME = process.env.CHROME || "/usr/local/bin/google-chrome";
const FIXTURE_PASSWORD = "fixture-pass-2026";

(async () => {
  const browser = await chromium.launch({ executablePath: fs.existsSync(CHROME) ? CHROME : undefined });
  const context = await browser.newContext();
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
  const results = [];
  const check = (name, ok, detail = "") => { results.push({ name, ok: Boolean(ok), detail }); };

  await page.goto(`${BASE}/v510/index.html#/dashboard`);
  await page.waitForSelector("h1.view-title");
  const seeded = await page.evaluate(async (password) => {
    const finance = await import("/v510/src/finance/service.js");
    const { save } = await import("/v510/src/health/records.js");
    const backup = await import("/v510/src/core/backup/backup.js");
    await finance.openAccount("acct:fixture-current", { name: "Fixture current account", opening: "1000.00" });
    await finance.post("op:fixture-income", { accountId: "acct:fixture-current", type: "income", amount: "250.00", description: "Fixture income", occurredOn: "2026-11-15" });
    await finance.post("op:fixture-expense", { accountId: "acct:fixture-current", type: "expense", amount: "42.50", description: "Fixture groceries", occurredOn: "2026-11-16" });
    await finance.addGoal("sg:fixture-emergency", { name: "Fixture emergency fund", amount: "500.00", kind: "emergency" });
    await finance.allocate("op:fixture-allocation", { goalId: "sg:fixture-emergency", direction: "add", amount: "100.00" });
    await save("meta", { id: "journal:fixture-legacy", date: "2026-11-20", title: "Fixture legacy note", body: "Written with V5.10.", mood: "calm", tags: [], updatedAt: "2026-11-20T18:00:00.000Z" });
    await save("meta", { id: "weight:fixture-1", date: "2026-11-01", kg: 82.4 });
    await save("meta", { id: "weight:fixture-2", date: "2026-11-29", kg: 81.6 });
    await save("workout_sessions", { id: "ws:fixture", name: "Fixture workout", exercises: [], sets: [], status: "completed", startedAt: "2026-11-18T07:00:00.000Z", date: "2026-11-18" });
    await save("reminders", { id: "rem:fixture", title: "Fixture reminder", dueAt: "2026-12-31T09:00:00.000Z", done: false });
    const plain = await backup.buildBackup();
    const encrypted = await backup.encryptBackup(plain, password);
    const db = await new Promise((resolve, reject) => { const r = indexedDB.open("my-assistant-db"); r.onsuccess = () => resolve(r.result); r.onerror = () => reject(r.error); });
    const counts = {};
    for (const name of db.objectStoreNames) counts[name] = await new Promise((resolve) => { db.transaction(name).objectStore(name).count().onsuccess = (e) => resolve(e.target.result); });
    const version = db.version;
    const metaIds = await new Promise((resolve) => { db.transaction("meta").objectStore("meta").getAllKeys().onsuccess = (e) => resolve(e.target.result); });
    db.close();
    return { plain, encrypted, counts, version, metaIds };
  }, FIXTURE_PASSWORD);
  check("V5.10 database is version 3", seeded.version === 3, `version ${seeded.version}`);
  check("V5.10 backup is format 1, dbVersion 3", seeded.plain.format === 1 && seeded.plain.dbVersion === 3);
  check("V5.10 encrypted backup is format 2", seeded.encrypted.format === 2 && seeded.encrypted.encrypted === true);

  if (process.env.WRITE_FIXTURE) {
    const file = path.join(__dirname, "..", "fixtures", "v5.10-backup.json");
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, `${JSON.stringify(seeded.encrypted, null, 2)}\n`);
    console.log(`fixture written: ${file}`);
  }

  await page.goto(`${BASE}/current/index.html#/dashboard`);
  await page.waitForSelector("h1.view-title");
  await page.waitForTimeout(500);
  const upgraded = await page.evaluate(async () => {
    const db = await new Promise((resolve, reject) => { const r = indexedDB.open("my-assistant-db"); r.onsuccess = () => resolve(r.result); r.onerror = () => reject(r.error); });
    const counts = {};
    const indexes = {};
    for (const name of db.objectStoreNames) {
      const store = db.transaction(name).objectStore(name);
      indexes[name] = [...store.indexNames];
      counts[name] = await new Promise((resolve) => { store.count().onsuccess = (e) => resolve(e.target.result); });
    }
    const version = db.version;
    const metaIds = await new Promise((resolve) => { db.transaction("meta").objectStore("meta").getAllKeys().onsuccess = (e) => resolve(e.target.result); });
    db.close();
    const journal = await import("/current/src/progress/journal.js");
    const entries = await journal.loadEntries();
    const habits = await import("/current/src/progress/habits.js");
    const habit = await habits.saveHabit({ name: "Upgrade probe habit", frequency: "daily" });
    await habits.recordCompletion(habit, {});
    const legacy = entries.find((e) => e.id === "journal:fixture-legacy");
    const moved = await journal.saveEntry({ ...legacy, title: "Fixture legacy note (edited)" }, legacy);
    const after = await journal.loadEntries();
    const { readStores } = await import("/current/src/progress/store.js");
    const { meta } = await readStores(["meta"]);
    return {
      version, counts, indexes, metaIds,
      legacyVisible: Boolean(legacy && legacy.legacy && legacy.type === "note"),
      movedOnce: after.filter((e) => e.id === "journal:fixture-legacy").length === 1 && !after.find((e) => e.id === moved.id).legacy,
      metaRowGone: !meta.some((m) => m.id === "journal:fixture-legacy"),
      habitData: await habits.loadHabitData()
    };
  });
  check("current app upgrades the database to version 4", upgraded.version === 4, `version ${upgraded.version}`);
  const kept = Object.entries(seeded.counts).filter(([name, n]) => name !== "meta" && upgraded.counts[name] !== n);
  check("every V5.10 store keeps its record count", kept.length === 0, kept.map(([n]) => n).join(", "));
  const lostMeta = seeded.metaIds.filter((id) => !upgraded.metaIds.includes(id));
  check("meta keeps every V5.10 row (owner, weights, legacy note)", lostMeta.length === 0, lostMeta.join(", "));
  check("new stores exist", ["journal_entries", "habits", "habit_completions", "milestones"].every((n) => n in upgraded.counts));
  check("habit_completions has its indexes", ["by_habitId", "by_date", "by_habit_date"].every((i) => upgraded.indexes.habit_completions.includes(i)));
  check("V5.10 journal note shows as a General note", upgraded.legacyVisible);
  check("editing the V5.10 note moves it once into journal_entries", upgraded.movedOnce && upgraded.metaRowGone);
  check("habit and completion can be recorded after the upgrade", upgraded.habitData.habits.length === 1 && upgraded.habitData.completions.length === 1);

  for (const route of ["dashboard", "progress", "habits", "milestones", "reality", "finance", "health", "journal"]) {
    await page.goto(`${BASE}/current/index.html#/${route}`);
    await page.waitForSelector("h1.view-title");
    await page.waitForTimeout(300);
  }
  const realityText = await (async () => { await page.goto(`${BASE}/current/index.html#/reality`); await page.waitForTimeout(600); return page.locator("main").innerText(); })();
  check("Reality Check reads the upgraded finance records", realityText.includes("Your EUR account balance is"));
  await page.reload();
  await page.waitForSelector("h1.view-title");
  const reopened = await page.evaluate(async () => {
    const db = await new Promise((resolve, reject) => { const r = indexedDB.open("my-assistant-db"); r.onsuccess = () => resolve(r.result); r.onerror = () => reject(r.error); });
    const v = db.version;
    db.close();
    const { loadHabitData } = await import("/current/src/progress/habits.js");
    return { v, habits: (await loadHabitData()).habits.length };
  });
  check("reopening keeps version 4 and the new records", reopened.v === 4 && reopened.habits === 1);
  check("no console errors", errors.length === 0, errors.join(" | "));

  await browser.close();
  for (const r of results) console.log(`${r.ok ? "PASS" : "FAIL"} ${r.name}${r.detail ? ` — ${r.detail}` : ""}`);
  const failed = results.filter((r) => !r.ok).length;
  console.log(`${results.length - failed} passed, ${failed} failed`);
  process.exit(failed ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
