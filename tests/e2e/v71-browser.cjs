// v7.1 browser checks in a fresh temporary profile. No real browser data is touched.
// Serve the repository first: python3 -m http.server 8765 --bind 127.0.0.1
// Run: NODE_PATH=<folder with playwright>/node_modules node tests/e2e/v71-browser.cjs

const { chromium } = require("playwright");
const fs = require("fs");

const BASE = process.env.BASE || "http://127.0.0.1:8765";
const CHROME = process.env.CHROME || "/usr/local/bin/google-chrome";
const results = [];
const check = (name, ok, detail = "") => results.push({ name, ok: Boolean(ok), detail: ok ? "" : String(detail) });

(async () => {
  const browser = await chromium.launch({ executablePath: fs.existsSync(CHROME) ? CHROME : undefined });
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: "en-GB", timezoneId: "Europe/Bucharest", acceptDownloads: true });
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto(`${BASE}/index.html#/dashboard`);
  await page.waitForSelector("h1.view-title");

  const today = await page.evaluate(() => new Date().toLocaleDateString("en-CA"));
  await page.evaluate(async (day) => {
    const F = await import("/src/finance/service.js");
    const P = await import("/src/finance/plan.js");
    const E = await import("/src/calendar/events.js");
    const M = await import("/src/health/measures.js");
    await F.openAccount("acct:v71", { name: "Daily", opening: "80.00" });
    await F.post("op:v71", { type: "income", amount: "25.00", accountId: "acct:v71", occurredOn: day, description: "Recorded pay" });
    await P.savePlanItem("income", "", { title: "Expected wage", amount: "100", cadence: "monthly" });
    await E.saveEvent("", { title: "Dentist", date: day, start: "10:00", kind: "medical", repeat: "none" });
    await M.saveMeasure("", { name: "Waist", value: "82", unit: "cm", date: day });
  }, today);

  await page.goto(`${BASE}/index.html#/dashboard`);
  await page.waitForSelector("h1.view-title");
  await page.waitForTimeout(400);
  const brief = await page.locator(".today-brief").innerText();
  check("Today mentions the event", /1 event today/.test(brief), brief);
  check("Today lists the event", await page.getByText("10:00 · Dentist").isVisible());

  await page.goto(`${BASE}/index.html#/planning`);
  await page.waitForSelector("h1.view-title");
  await page.waitForTimeout(400);
  check("Plan lists the same event", await page.getByText("10:00 · Dentist").isVisible());

  await page.goto(`${BASE}/index.html#/calendar`);
  await page.waitForSelector("h1.view-title");
  await page.waitForTimeout(400);
  check("Calendar shows the personal event", await page.getByText("Dentist").first().isVisible());
  check("Calendar still has the activity history controls", await page.getByRole("button", { name: "Month", exact: true }).count() === 1);

  await page.goto(`${BASE}/index.html#/finance`);
  await page.waitForSelector("h1.view-title");
  await page.waitForTimeout(500);
  const money = await page.locator("#app-content").innerText();
  check("Money shows recorded income separately from the plan", money.includes("Recorded income") && money.includes("Planned income") && money.includes("Expected wage") && money.includes("€25.00"), money.slice(0, 400));
  check("Money says plans are estimates", money.includes("Plans are estimates"));

  await page.goto(`${BASE}/index.html#/health`);
  await page.waitForSelector("h1.view-title");
  await page.getByRole("button", { name: "Progress", exact: true }).click();
  await page.waitForTimeout(400);
  check("Health Progress shows the measurement", await page.getByText("Waist 82 cm").isVisible());
  let progressText = await page.locator("#app-content").innerText();
  check("Health Progress says there are no habits", progressText.includes("There are no habits.") && !progressText.includes("0%"), progressText.slice(0, 400));

  const habitFigure = await page.evaluate(async (day) => {
    const H = await import("/src/progress/habits.js");
    const habit = await H.saveHabit({ name: "Fitness journey habit", category: "fitness", frequency: "daily", startDate: day });
    return habit.id;
  }, today);
  await page.getByText("Fitness journey habit: 0 stored sessions").waitFor();
  progressText = await page.locator("#app-content").innerText();
  check("an incomplete habit shows zero stored sessions and no fake rate", /Fitness journey habit: 0 stored sessions/.test(progressText) && progressText.includes("No scheduled sessions yet") && progressText.includes("—") && !progressText.includes("0%"), progressText.slice(0, 600));

  await page.evaluate(async ({ id, day }) => {
    const H = await import("/src/progress/habits.js");
    const habit = (await H.loadHabitData()).habits.find((row) => row.id === id);
    await H.recordCompletion(habit, { date: day });
  }, { id: habitFigure, day: today });
  await page.getByText("Fitness journey habit: 1 stored session").waitFor();
  progressText = await page.locator("#app-content").innerText();
  check("Health Progress shows the stored habit session count", progressText.includes("Habit sessions, last 30 days") && /Fitness journey habit: 1 stored session/.test(progressText), progressText.slice(0, 500));
  check("Health Progress still says it reads stored habits", progressText.includes("This view reads weight, workouts and habits already stored."));
  check("habit setup stored a habit", Boolean(habitFigure));

  await page.evaluate(async (id) => {
    const H = await import("/src/progress/habits.js");
    const habit = (await H.loadHabitData()).habits.find((row) => row.id === id);
    await H.saveHabit({ name: "Renamed journey habit", category: "fitness", frequency: "daily", startDate: habit.startDate }, habit);
  }, habitFigure);
  await page.getByText("Renamed journey habit: 1 stored session").waitFor();
  check("the open Fitness Progress screen updates after a habit edit", (await page.locator("#app-content").innerText()).includes("Renamed journey habit: 1 stored session"));

  await page.evaluate(async (id) => {
    const H = await import("/src/progress/habits.js");
    const habit = (await H.loadHabitData()).habits.find((row) => row.id === id);
    await H.setHabitStatus(habit, "paused");
  }, habitFigure);
  await page.getByText("Paused").waitFor();
  check("a paused habit still shows its stored sessions", /Renamed journey habit: 1 stored session/.test(await page.locator("#app-content").innerText()) && (await page.locator("#app-content").innerText()).includes("Paused"));

  await page.evaluate(async (id) => {
    const H = await import("/src/progress/habits.js");
    const habit = (await H.loadHabitData()).habits.find((row) => row.id === id);
    await H.setHabitStatus(habit, "archived");
  }, habitFigure);
  await page.getByText("There are no habits.").waitFor();
  check("an archived habit does not appear as active progress", !(await page.locator("#app-content").innerText()).includes("Renamed journey habit"));

  await page.evaluate(async (day) => {
    const H = await import("/src/progress/habits.js");
    const habit = await H.saveHabit({ name: "Temporary habit", category: "fitness", frequency: "daily", startDate: day });
    await H.recordCompletion(habit, { date: day });
  }, today);
  await page.getByText("Temporary habit: 1 stored session").waitFor();
  await page.evaluate(async () => {
    const H = await import("/src/progress/habits.js");
    const habit = (await H.loadHabitData()).habits.find((row) => row.name === "Temporary habit");
    await H.deleteHabit(habit);
  });
  await page.getByText("There are no habits.").waitFor();
  check("the open Fitness Progress screen updates after a habit delete", !(await page.locator("#app-content").innerText()).includes("Temporary habit"));

  const repay = await page.evaluate(async () => {
    const F = await import("/src/finance/service.js");
    await F.openDebt("debt:v71", { name: "Bike loan", direction: "payable", amount: "50.00" });
    await F.changeDebt("op:v71-repay", { debtId: "debt:v71", accountId: "acct:v71", amount: "12.00" });
    const data = await F.load();
    return data.debt_entries.find((row) => row.operationId === "op:v71-repay")?.id || "";
  });
  await page.evaluate(async (id) => {
    const { openSearchRecord } = await import("/src/search/records.js");
    await openSearchRecord("repayment", id);
  }, repay);
  await page.waitForTimeout(500);
  const repayHit = page.locator(`[data-search-record="repayment:${repay}"]`);
  check("a repayment search hit opens the matching history row", await repayHit.count() === 1 && await repayHit.evaluate((el) => el.classList.contains("is-search-hit") && Boolean(el.closest("details")?.open)), repay);
  check("a repayment search hit opens the matching debt", await page.locator('[data-search-record="debt:debt:v71"]').evaluate((el) => el.open));

  await page.evaluate(async (day) => {
    const J = await import("/src/progress/journal.js");
    await J.saveEntry({ title: "Linked shop note", eventDate: day, links: [{ kind: "transaction", id: "op:v71" }] });
  }, today);
  await page.goto(`${BASE}/index.html#/progress`);
  await page.waitForSelector("h1.view-title");
  await page.getByRole("button", { name: /Linked shop note/ }).click();
  await page.getByText("Linked records").waitFor();
  const detail = await page.locator(".overlay, [role='dialog'], .sheet, body").last().innerText().catch(async () => page.locator("body").innerText());
  const journalText = await page.locator("body").innerText();
  check("a journal transaction link resolves to the stored operation", journalText.includes("Transaction · Recorded pay") && !journalText.includes("A linked transaction no longer exists."), journalText.slice(0, 400));
  check("journal detail opened", /Linked shop note/.test(detail) || journalText.includes("Linked shop note"));

  await page.goto(`${BASE}/index.html#/analytics`);
  await page.waitForSelector("h1.view-title");
  await page.getByText("Recorded income was").waitFor();
  const analytics = await page.locator("#app-content").innerText();
  check("Life Analytics reports recorded income", analytics.includes("€25.00") && analytics.includes("No personal score"), analytics);

  await page.goto(`${BASE}/index.html#/settings`);
  await page.waitForSelector("[data-settings-section='local-backup']");
  check("Settings explains local backup limits", (await page.locator("[data-settings-section='local-backup']").innerText()).includes("If this browser clears site data"));

  await page.getByRole("button", { name: "Create local backup" }).click();
  await page.locator("input[name='password']").fill("local-pass-1");
  await page.locator("input[name='confirm']").fill("local-pass-1");
  await page.getByRole("button", { name: "Continue" }).click();
  await page.waitForTimeout(800);
  check("a local backup appears in the history", await page.locator("[data-settings-section='local-backup']").getByRole("button", { name: "Restore" }).count() > 0);

  const phone = await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);
  check("Settings does not scroll sideways on a phone", phone);
  check("no page errors", errors.length === 0, errors.join(" | "));

  await context.close();
  await browser.close();
  let failed = 0;
  for (const row of results) {
    console.log(`${row.ok ? "PASS" : "FAIL"} ${row.name}${row.detail ? ` — ${row.detail}` : ""}`);
    if (!row.ok) failed++;
  }
  console.log(`\n${results.length - failed} passed, ${failed} failed`);
  process.exit(failed ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
