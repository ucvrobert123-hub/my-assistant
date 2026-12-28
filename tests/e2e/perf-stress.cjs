// Stress variant of perf-v61.cjs, for finding what makes screens slow on a busy or slow machine.
// Same data set and the same 2-second screen limit; adds Chrome CPU throttling (THROTTLE, default 4),
// runs the screen pass ROUNDS times (default 2), times the background alert check on the full data set,
// and adds an "eager" pass that opens each screen 300 ms after a page load, while start-up work may still run.
// Serve the repository first: python3 -m http.server 8765 --bind 127.0.0.1
// Run: NODE_PATH=<folder with playwright>/node_modules THROTTLE=4 node tests/e2e/perf-stress.cjs

const { chromium } = require("playwright");
const fs = require("fs");

const BASE = process.env.BASE || "http://127.0.0.1:8765";
const CHROME = process.env.CHROME || "/usr/local/bin/google-chrome";
const LIMIT_MS = Number(process.env.LIMIT_MS || 2000);
const COLD_LIMIT_MS = Number(process.env.COLD_LIMIT_MS || 6000);
const THROTTLE = Number(process.env.THROTTLE || 4);
const ROUNDS = Number(process.env.ROUNDS || 2);

(async () => {
  const browser = await chromium.launch({ executablePath: fs.existsSync(CHROME) ? CHROME : undefined });
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, timezoneId: "Europe/Bucharest" });
  const page = await context.newPage();
  const cdp = await context.newCDPSession(page);
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
  await page.goto(`${BASE}/#/settings`);
  await page.waitForSelector("h1.view-title");

  const seeded = await page.evaluate(async () => {
    const { run } = await import("/src/core/db/client.js");
    const { readStores } = await import("/src/progress/store.js");
    const F = await import("/src/finance/service.js");
    const D = await import("/src/progress/dates.js");
    const today = D.localToday();

    // Real finance rows first, so the bulk copies have exactly the shape the app writes.
    const accounts = ["Current", "Savings", "Cash", "Card", "Joint", "Travel"];
    for (const [i, name] of accounts.entries()) await F.openAccount(`acct:load-${i}`, { name, opening: "5000.00" });
    await F.post("op:shape-exp", { accountId: "acct:load-0", type: "expense", amount: "12.34", description: "shape", occurredOn: D.addDays(today, -1) });
    await F.addGoal("sg:load", { name: "Load goal", amount: "100000.00" });
    await F.allocate("op:shape-alloc", { goalId: "sg:load", direction: "add", amount: "1.00" });
    const shape = await readStores(["operations", "ledger_transactions", "savings_allocations"]);
    const expOp = shape.operations.find((o) => o.id === "op:shape-exp");
    const expRows = shape.ledger_transactions.filter((r) => r.operationId === "op:shape-exp");
    const allocOp = shape.operations.find((o) => o.id === "op:shape-alloc");
    const allocRows = shape.savings_allocations.filter((r) => r.operationId === "op:shape-alloc");
    const allocLedger = shape.ledger_transactions.filter((r) => r.operationId === "op:shape-alloc");

    const ops = [], ledger = [], allocations = [];
    for (let i = 0; i < 6000; i += 1) {
      const date = D.addDays(today, -Math.floor(i * 0.18));
      const income = i % 9 === 0;
      const id = `op:load-${i}`;
      const amount = income ? 150000 + (i % 7) * 1000 : -(500 + (i * 37) % 9000);
      ops.push({ ...expOp, id, type: income ? "income" : "expense", occurredOn: date, description: income ? `Salariu ${i}` : `Cumpărături ${i}`, createdAt: `${date}T12:00:00.000Z` });
      for (const [k, row] of expRows.entries()) ledger.push({ ...row, id: `lt:load-${i}-${k}`, operationId: id, accountId: `acct:load-${i % 6}`, amountMinor: amount });
    }
    for (let i = 0; i < 400; i += 1) {
      const date = D.addDays(today, -i * 2);
      const id = `op:load-alloc-${i}`;
      ops.push({ ...allocOp, id, occurredOn: date, createdAt: `${date}T13:00:00.000Z` });
      for (const [k, row] of allocRows.entries()) allocations.push({ ...row, id: `sa:load-${i}-${k}`, operationId: id, amountMinor: 1000 });
      for (const [k, row] of allocLedger.entries()) ledger.push({ ...row, id: `lt:load-alloc-${i}-${k}`, operationId: id });
    }

    const types = ["achievement", "reflection", "financial", "health", "career", "learning", "life_event", "challenge", "note"];
    const entries = [];
    for (let i = 0; i < 3000; i += 1) {
      const date = D.addDays(today, -Math.floor(i * 0.37));
      entries.push({ id: `pj:load-${i}`, title: `Încărcare ${i} sănătate`, description: `Generated load-test entry number ${i}.`, type: types[i % types.length], category: ["Work", "Gym", "Family", ""][i % 4], eventDate: date, createdAt: `${date}T10:00:00.000Z`, updatedAt: `${date}T10:00:00.000Z`, tags: i % 5 ? [] : ["load"], importance: i % 4, value: null, unit: "", links: [] });
    }

    // 100 habits × 100 completions = 10,000 rows, spread over the last year.
    const habits = [], completions = [];
    const start = D.addDays(today, -365);
    for (let h = 0; h < 100; h += 1) {
      const frequency = h % 4 === 0 ? { type: "times_per_week", times: 3 } : h % 4 === 1 ? { type: "days", days: [0, 2, 4] } : h % 4 === 2 ? { type: "interval", interval: 2 } : { type: "daily" };
      const habit = { id: `habit:load-${h}`, name: `Habit ${h}`, description: "", category: "other", icon: "spark", color: "accent", frequency, startDate: start, endDate: "", status: h % 25 === 24 ? "archived" : h % 20 === 7 ? "paused" : "active", pauses: h % 10 === 5 ? [{ from: D.addDays(today, -200), to: D.addDays(today, -170) }] : [], archivedOn: h % 25 === 24 ? D.addDays(today, -30) : "", weeklyTarget: null, target: null, unit: "", allowMultiple: false, reminderTime: "", createdAt: `${start}T08:00:00.000Z`, updatedAt: `${start}T08:00:00.000Z` };
      habits.push(habit);
      for (let c = 0; c < 100; c += 1) {
        const date = D.addDays(today, -1 - c * 3 - (h % 3));
        completions.push({ id: `hc:${habit.id}:${date}`, habitId: habit.id, date, status: c % 11 ? "done" : "partial", value: null, note: c % 97 ? "" : "load note", createdAt: `${date}T20:00:00.000Z`, updatedAt: `${date}T20:00:00.000Z` });
      }
    }

    const statuses = ["planned", "in_progress", "paused", "completed", "cancelled"];
    const milestones = [];
    for (let m = 0; m < 500; m += 1) {
      const startDate = D.addDays(today, -m * 2);
      const status = statuses[m % 5];
      const numeric = m % 2 === 1;
      milestones.push({ id: `ms:load-${m}`, title: `Milestone ${m}`, description: "", category: "personal", customCategory: "", createdAt: `${startDate}T09:00:00.000Z`, updatedAt: `${startDate}T09:00:00.000Z`, startDate, targetDate: m % 3 ? D.addDays(startDate, 90) : "", completedDate: status === "completed" ? D.addDays(startDate, 1) > today ? today : D.addDays(startDate, 1) : "", completedValue: status === "completed" && numeric ? 100 : null, status, importance: m % 4, kind: numeric ? "numeric" : "binary", targetValue: numeric ? 100 : null, startValue: null, currentValue: numeric ? m % 100 : null, unit: numeric ? "pages" : "", progress: null, notes: "", source: m % 10 === 1 ? { kind: "habit", id: "habit:load-1" } : m % 10 === 3 ? { kind: "savings_goal", id: "sg:load" } : null });
    }

    await run(["operations", "ledger_transactions", "savings_allocations", "journal_entries", "habits", "habit_completions", "milestones"], "readwrite", (tx) => {
      for (const r of ops) tx.objectStore("operations").put(r);
      for (const r of ledger) tx.objectStore("ledger_transactions").put(r);
      for (const r of allocations) tx.objectStore("savings_allocations").put(r);
      for (const e of entries) tx.objectStore("journal_entries").put(e);
      for (const h of habits) tx.objectStore("habits").put(h);
      for (const c of completions) tx.objectStore("habit_completions").put(c);
      for (const m of milestones) tx.objectStore("milestones").put(m);
    });
    const counts = await readStores(["operations", "ledger_transactions", "savings_allocations", "journal_entries", "habits", "habit_completions", "milestones"]);
    return Object.fromEntries(Object.entries(counts).map(([k, v]) => [k, v.length]));
  });
  console.log(`seeded ${JSON.stringify(seeded)}`);
  await cdp.send("Emulation.setCPUThrottlingRate", { rate: THROTTLE });
  console.log(`CPU throttling ${THROTTLE}x`);
  const rules = await page.evaluate(async () => {
    const { evaluateRules } = await import("/src/rules/engine.js");
    const out = [];
    for (let i = 0; i < 3; i += 1) { const t = performance.now(); await evaluateRules(); out.push(Math.round(performance.now() - t)); }
    return out;
  });
  console.log(`alert check (ms, 3 runs): ${JSON.stringify(rules)}`);

  const timings = {};
  const SCREENS = [["dashboard", ".progress-panel"], ["progress", ".journal-card"], ["habits", ".habit-card"], ["milestones", ".milestone-card"], ["reality", ".observation"], ["finance", "main .panel"], ["journal", "main .timeline-item, main .empty-state"], ["calendar", "main .heatmap"], ["goals", "main h1.view-title"], ["planning", "main h1.view-title"]];
  const settle = (selector) => page.waitForSelector(selector, { timeout: 60000 });
  for (let round = 1; round <= ROUNDS; round += 1) {
    for (const [route, ready] of SCREENS) {
      await page.goto(`${BASE}/#/settings`);
      await page.waitForSelector("h1.view-title");
      await page.waitForTimeout(2500);
      const t0 = Date.now();
      await page.evaluate((r) => { location.hash = `#/${r}`; }, route);
      await settle(ready);
      await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
      const ms = Date.now() - t0;
      timings[route] = Math.max(timings[route] || 0, ms);
      console.log(`round ${round} ${route} ${ms} ms`);
    }
  }
  for (const [route, ready] of SCREENS) {
    await page.goto(`${BASE}/#/settings`);
    await page.waitForSelector("h1.view-title");
    await page.waitForTimeout(300);
    const t0 = Date.now();
    await page.evaluate((r) => { location.hash = `#/${r}`; }, route);
    await settle(ready);
    await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
    timings[`eager ${route}`] = Date.now() - t0;
    console.log(`eager ${route} ${timings[`eager ${route}`]} ms`);
  }

  // Cold start: a full page load straight into the dashboard, including the app's start-up.
  await page.goto(`${BASE}/#/settings`);
  await page.waitForSelector("h1.view-title");
  const tCold = Date.now();
  await page.goto(`${BASE}/#/dashboard`);
  await page.waitForSelector(".progress-panel", { timeout: 60000 });
  timings.coldStartDashboard = Date.now() - tCold;
  const searchTimes = await page.evaluate(async () => {
    const { searchCommands } = await import("/src/commands/registry.js");
    const out = {};
    for (const q of ["load note", "sanatate 2999", "cumparaturi", "Milestone 499"]) {
      const t = performance.now();
      const hits = await searchCommands(q);
      out[q] = { ms: Math.round(performance.now() - t), hits: hits.length };
    }
    return out;
  });
  for (const [q, v] of Object.entries(searchTimes)) timings[`search "${q}"`] = v.ms;

  await page.goto(`${BASE}/#/habits`);
  await page.waitForSelector(".habit-card");
  const t1 = Date.now();
  await page.locator(".habit-card__head").first().click();
  await page.locator("dialog.overlay--detail").getByText("History", { exact: true }).waitFor();
  timings.habitDetail = Date.now() - t1;

  const backup = await page.evaluate(async () => {
    const B = await import("/src/core/backup/backup.js");
    let t = performance.now();
    const plain = await B.buildBackup();
    const build = performance.now() - t;
    t = performance.now();
    const encrypted = await B.encryptBackup(plain, "load-test-password");
    const encrypt = performance.now() - t;
    t = performance.now();
    const data = await B.validate(await B.decryptBackup(encrypted, "load-test-password"));
    const verify = performance.now() - t;
    t = performance.now();
    B.summarizeData(data);
    await B.currentSummary();
    const summary = performance.now() - t;
    return { build: Math.round(build), encrypt: Math.round(encrypt), decryptAndValidate: Math.round(verify), restoreSummary: Math.round(summary), sizeMB: +(JSON.stringify(encrypted).length / 1048576).toFixed(1) };
  });
  await browser.close();

  console.log(`timings (ms): ${JSON.stringify(timings)}`);
  console.log(`search hits: ${JSON.stringify(Object.fromEntries(Object.entries(searchTimes).map(([q, v]) => [q, v.hits])))}`);
  console.log(`backup (ms): ${JSON.stringify(backup)}`);
  console.log(`page errors: ${errors.length ? errors.join(" | ") : "none"}`);
  const slow = Object.entries(timings).filter(([k, ms]) => ms > (k === "coldStartDashboard" ? COLD_LIMIT_MS : LIMIT_MS));
  console.log(slow.length ? `SLOW: ${slow.map(([k, v]) => `${k} ${v} ms`).join(", ")}` : `all screens and searches under ${LIMIT_MS} ms, cold start under ${COLD_LIMIT_MS} ms`);
  process.exit(errors.length || slow.length ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
