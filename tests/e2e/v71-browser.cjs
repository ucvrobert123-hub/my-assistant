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
