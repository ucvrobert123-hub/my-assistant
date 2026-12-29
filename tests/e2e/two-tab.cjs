// Two-tab checks in a fresh temporary profile. The owner's browser database is never opened.
// Serve the repository first: python3 -m http.server 8765 --bind 127.0.0.1
// Run: NODE_PATH=<folder with playwright>/node_modules node tests/e2e/two-tab.cjs

const { chromium } = require("playwright");
const fs = require("fs");

const BASE = process.env.BASE || "http://127.0.0.1:8765";
const CHROME = process.env.CHROME || "/usr/local/bin/google-chrome";
const results = [];
const check = (name, ok, detail = "") => results.push({ name, ok: Boolean(ok), detail: ok ? "" : String(detail) });

(async () => {
  let browser;
  try {
  browser = await chromium.launch({ executablePath: fs.existsSync(CHROME) ? CHROME : undefined });
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, locale: "en-GB", timezoneId: "Europe/Bucharest" });
  const first = await context.newPage();
  const second = await context.newPage();
  const errors = [];
  for (const page of [first, second]) page.on("pageerror", (e) => errors.push(e.message));

  await first.goto(`${BASE}/index.html#/calendar`);
  await second.goto(`${BASE}/index.html#/calendar`);
  await first.waitForSelector("h1.view-title");
  await second.waitForSelector("h1.view-title");

  const today = await first.evaluate(() => new Date().toLocaleDateString("en-CA"));
  await first.evaluate(async (day) => {
    const events = await import("/src/calendar/events.js");
    await events.saveEvent("", { title: "Live tab event", date: day, start: "09:15", kind: "personal", repeat: "none" });
  }, today);
  await second.waitForTimeout(400);
  const calendarText = await second.locator("[data-personal-events]").innerText();
  check("Calendar in the other tab shows an event created in the first tab", calendarText.includes("Live tab event"), calendarText);

  await first.goto(`${BASE}/index.html#/settings`);
  await second.goto(`${BASE}/index.html#/dashboard`);
  await first.waitForSelector("#pref-start");
  await second.waitForSelector("h1.view-title");
  await first.evaluate(() => {
    const theme = document.documentElement.dataset.theme;
    return theme;
  });
  await first.getByRole("button", { name: "Dark", exact: true }).click();
  await second.waitForTimeout(200);
  const otherTheme = await second.evaluate(() => document.documentElement.dataset.theme);
  check("theme change reaches the other tab", otherTheme === "dark", otherTheme);

  await first.selectOption("#pref-start", "planning");
  await first.locator(".pref-row").filter({ hasText: "Money this month" }).locator("input[type=checkbox]").uncheck();
  await second.waitForTimeout(300);
  const todayText = await second.locator("#app-content").innerText();
  check("hiding a Today section reaches the other tab", !todayText.includes("Money this month"), todayText.slice(0, 400));

  await first.goto(`${BASE}/index.html#/planning`);
  await second.goto(`${BASE}/index.html#/planning`);
  await first.waitForSelector("h1.view-title");
  await second.waitForSelector("h1.view-title");
  const stamp = await first.evaluate(async () => {
    const tasks = await import("/src/tasks/tasks.js");
    const created = await tasks.createTask("task:shared", { title: "Shared task", dueDate: new Date().toLocaleDateString("en-CA") });
    return created.updatedAt;
  });
  await first.waitForTimeout(300);
  await second.waitForTimeout(300);
  await first.getByRole("button", { name: "Shared task", exact: true }).click();
  await first.locator("form.form-sheet input[name='title']").fill("Shared task A");
  await first.getByRole("button", { name: "Save" }).click();
  await first.waitForTimeout(300);
  const stale = await second.evaluate(async (updatedAt) => {
    const tasks = await import("/src/tasks/tasks.js");
    try {
      await tasks.updateTask("task:shared", { title: "Shared task B", updatedAt });
      return "saved";
    } catch (error) {
      return error.message;
    }
  }, stamp);
  check("a stale task save from the other tab is refused", /another tab/i.test(stale), stale);
  const title = await first.evaluate(async () => {
    const tasks = await import("/src/tasks/tasks.js");
    return (await tasks.listTasks()).find((row) => row.id === "task:shared")?.title;
  });
  check("the newer task title stays after the refused save", title === "Shared task A", title);
  check("no page errors", errors.length === 0, errors.join(" | "));

  await context.close();
  await browser.close();
} catch (error) {
  check("two-tab suite finished without an unexpected error", false, error.message);
  try { await browser.close(); } catch {}
}

let failed = 0;
for (const row of results) {
  console.log(`${row.ok ? "PASS" : "FAIL"} ${row.name}${row.detail ? ` — ${row.detail}` : ""}`);
  if (!row.ok) failed++;
}
console.log(`\n${results.length - failed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
})();
