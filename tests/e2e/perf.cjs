// Load check: several years of Personal OS records in a temporary browser profile.
// Seeds 3,000 journal entries, 12 habits with about 3 years of completions (~5,200 rows),
// and 150 milestones, then times each screen and a search.
// Serve the repository first: python3 -m http.server 8765 --bind 127.0.0.1
// Run: NODE_PATH=<folder with playwright>/node_modules node tests/e2e/perf.cjs

const { chromium } = require("playwright");
const fs = require("fs");

const BASE = process.env.BASE || "http://127.0.0.1:8765";
const CHROME = process.env.CHROME || "/usr/local/bin/google-chrome";

(async () => {
  const browser = await chromium.launch({ executablePath: fs.existsSync(CHROME) ? CHROME : undefined });
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, timezoneId: "Europe/Bucharest" });
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto(`${BASE}/#/settings`);
  await page.waitForSelector("h1.view-title");
  const seeded = await page.evaluate(async () => {
    const { run } = await import("/src/core/db/client.js");
    const D = await import("/src/progress/dates.js");
    const today = D.localToday();
    const types = ["achievement", "reflection", "financial", "health", "career", "learning", "life_event", "challenge", "note"];
    const entries = [];
    for (let i = 0; i < 3000; i += 1) {
      const date = D.addDays(today, -Math.floor(i * 0.37));
      entries.push({ id: `pj:load-${i}`, title: `Load entry ${i}`, description: `Generated load-test entry number ${i}.`, type: types[i % types.length], category: ["Work", "Gym", "Family", ""][i % 4], eventDate: date, createdAt: `${date}T10:00:00.000Z`, updatedAt: `${date}T10:00:00.000Z`, tags: i % 5 ? [] : ["load"], importance: i % 4, value: null, unit: "", links: [] });
    }
    const habits = [];
    const completions = [];
    const start = D.addDays(today, -1095);
    for (let h = 0; h < 12; h += 1) {
      const frequency = h % 3 === 0 ? { type: "times_per_week", times: 3 } : h % 3 === 1 ? { type: "days", days: [0, 2, 4] } : { type: "daily" };
      const habit = { id: `habit:load-${h}`, name: `Load habit ${h}`, description: "", category: "other", icon: "spark", color: "accent", frequency, startDate: start, endDate: "", status: h === 11 ? "archived" : "active", pauses: h === 5 ? [{ from: D.addDays(today, -200), to: D.addDays(today, -170) }] : [], archivedOn: h === 11 ? D.addDays(today, -30) : "", weeklyTarget: null, target: null, unit: "", allowMultiple: false, reminderTime: "", createdAt: `${start}T08:00:00.000Z`, updatedAt: `${start}T08:00:00.000Z` };
      habits.push(habit);
      let n = 0;
      for (const date of D.eachDay(start, D.addDays(today, -1))) {
        n += 1;
        if ((n * (h + 3)) % 7 < 2) continue;
        if (frequency.type === "days" && !frequency.days.includes(D.weekday(date))) continue;
        if (frequency.type === "times_per_week" && n % 2) continue;
        completions.push({ id: `hc:${habit.id}:${date}`, habitId: habit.id, date, status: "done", value: null, note: n % 97 ? "" : "load note", createdAt: `${date}T20:00:00.000Z`, updatedAt: `${date}T20:00:00.000Z` });
      }
    }
    const milestones = [];
    for (let m = 0; m < 150; m += 1) {
      const startDate = D.addDays(today, -m * 6);
      const completed = m % 3 === 0;
      milestones.push({ id: `ms:load-${m}`, title: `Load milestone ${m}`, description: "", category: "personal", customCategory: "", createdAt: `${startDate}T09:00:00.000Z`, updatedAt: `${startDate}T09:00:00.000Z`, startDate, targetDate: "", completedDate: completed ? D.addDays(startDate, 3) > today ? today : D.addDays(startDate, 3) : "", status: completed ? "completed" : m % 5 === 1 ? "paused" : "in_progress", importance: m % 4, kind: m % 2 ? "numeric" : "binary", targetValue: m % 2 ? 100 : null, startValue: null, currentValue: m % 2 ? m % 100 : null, unit: m % 2 ? "pages" : "", progress: null, notes: "", source: m % 10 === 1 ? { kind: "habit", id: "habit:load-1" } : null });
    }
    await run(["journal_entries", "habits", "habit_completions", "milestones"], "readwrite", (tx) => {
      for (const e of entries) tx.objectStore("journal_entries").put(e);
      for (const h of habits) tx.objectStore("habits").put(h);
      for (const c of completions) tx.objectStore("habit_completions").put(c);
      for (const m of milestones) tx.objectStore("milestones").put(m);
    });
    return { entries: entries.length, habits: habits.length, completions: completions.length, milestones: milestones.length };
  });
  console.log(`seeded ${JSON.stringify(seeded)}`);

  const timings = {};
  const settle = (selector) => page.waitForSelector(selector, { timeout: 60000 });
  for (const [route, ready] of [["dashboard", ".progress-panel"], ["progress", ".journal-card"], ["habits", ".habit-card"], ["milestones", ".milestone-card"], ["reality", ".observation"], ["journal", "main .timeline-item, main .empty-state"], ["calendar", "main .heatmap"]]) {
    await page.goto(`${BASE}/#/settings`);
    await page.waitForSelector("h1.view-title");
    const t0 = Date.now();
    await page.evaluate((r) => { location.hash = `#/${r}`; }, route);
    await settle(ready);
    timings[route] = Date.now() - t0;
  }
  await page.goto(`${BASE}/#/dashboard`);
  await page.waitForSelector(".progress-panel");
  const t0 = Date.now();
  const results = await page.evaluate(async () => (await (await import("/src/commands/registry.js")).searchCommands("load note")).length);
  timings.search = Date.now() - t0;
  await page.goto(`${BASE}/#/habits`);
  await page.waitForSelector(".habit-card");
  const t1 = Date.now();
  await page.locator(".habit-card__head").first().click();
  await page.locator("dialog.overlay--detail").getByText("History", { exact: true }).waitFor();
  timings.habitDetail = Date.now() - t1;
  const cards = await page.locator(".journal-card").count();
  await browser.close();
  console.log(`timings (ms): ${JSON.stringify(timings)}`);
  console.log(`search results: ${results}; page errors: ${errors.length ? errors.join(" | ") : "none"}`);
  const slow = Object.entries(timings).filter(([, ms]) => ms > 2000);
  console.log(slow.length ? `SLOW: ${slow.map(([k, v]) => `${k} ${v} ms`).join(", ")}` : "all screens under 2 s");
  process.exit(errors.length || slow.length ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
