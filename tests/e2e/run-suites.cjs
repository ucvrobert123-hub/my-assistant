// Runs tests.html, tests-personal-os.html, tests-v61.html and tests-v7.html in headless Chrome and prints every result.
// tests-personal-os.html, tests-v61.html and tests-v7.html run once per time zone so local-date handling is checked away from UTC.
// Serve the repository first: python3 -m http.server 8765 --bind 127.0.0.1
// Run: NODE_PATH=<folder with playwright>/node_modules node tests/e2e/run-suites.cjs
// Each run uses a fresh temporary browser profile.

const { chromium } = require("playwright");
const fs = require("fs");

const BASE = process.env.BASE || "http://127.0.0.1:8765";
const CHROME = process.env.CHROME || "/usr/local/bin/google-chrome";
const ZONES = (process.env.ZONES || "Europe/Bucharest,UTC,Pacific/Kiritimati,America/Los_Angeles").split(",");

async function runPage(browser, file, timezoneId) {
  const context = await browser.newContext({ timezoneId });
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto(`${BASE}/${file}`);
  await page.waitForFunction(() => document.title === "Tests passed" || document.title === "Tests failed", null, { timeout: 120000 });
  const text = await page.locator("#out").innerText();
  await context.close();
  const lines = text.split("\n");
  const passed = lines.filter((l) => l.startsWith("PASS")).length;
  const failed = lines.filter((l) => l.startsWith("FAIL")).length;
  return { file, timezoneId, passed, failed, text, errors };
}

(async () => {
  const browser = await chromium.launch({ executablePath: fs.existsSync(CHROME) ? CHROME : undefined });
  const runs = [await runPage(browser, "tests.html", ZONES[0])];
  for (const zone of ZONES) runs.push(await runPage(browser, "tests-personal-os.html", zone));
  for (const zone of ZONES) runs.push(await runPage(browser, "tests-v61.html", zone));
  for (const zone of ZONES) runs.push(await runPage(browser, "tests-v7.html", zone));
  for (const zone of ZONES) runs.push(await runPage(browser, "tests-v71.html", zone));
  await browser.close();
  let bad = 0;
  for (const r of runs) {
    console.log(`\n=== ${r.file} (${r.timezoneId}): ${r.passed} passed, ${r.failed} failed`);
    if (process.env.VERBOSE || r.failed) console.log(r.text);
    if (r.errors.length) console.log(`page errors: ${r.errors.join(" | ")}`);
    bad += r.failed + r.errors.length;
  }
  process.exit(bad ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
