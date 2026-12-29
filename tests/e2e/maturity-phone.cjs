// Phone-width checks for collapsed toasts and reachable Calendar row actions.
// Serve the repository first: python3 -m http.server 8765 --bind 127.0.0.1
// Run: NODE_PATH=<folder with playwright>/node_modules node tests/e2e/maturity-phone.cjs

const { chromium } = require("playwright");
const fs = require("fs");

const BASE = process.env.BASE || "http://127.0.0.1:8765";
const CHROME = process.env.CHROME || "/usr/local/bin/google-chrome";
const results = [];
const check = (name, ok, detail = "") => results.push({ name, ok: Boolean(ok), detail: ok ? "" : String(detail) });

const overlaps = (a, b) => a && b && a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;

(async () => {
  let browser;
  try {
    browser = await chromium.launch({ executablePath: fs.existsSync(CHROME) ? CHROME : undefined });
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: "en-GB", timezoneId: "Europe/Bucharest" });
    const page = await context.newPage();
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.goto(`${BASE}/index.html#/dashboard`);
    await page.waitForSelector("h1.view-title");

    const today = await page.evaluate(() => new Date().toLocaleDateString("en-CA"));
    await page.evaluate(async (day) => {
      const finance = await import("/src/finance/service.js");
      const events = await import("/src/calendar/events.js");
      await finance.openAccount("acc:phone", { name: "Daily", opening: "50.00" });
      await finance.post("op:phone", { type: "expense", amount: "6.40", accountId: "acc:phone", occurredOn: day, description: "Phone lunch" });
      await events.saveEvent("", { title: "Rent day", date: day, start: "", kind: "personal", repeat: "none" });
    }, today);

    await page.goto(`${BASE}/index.html#/finance`);
    await page.waitForSelector("[data-finance-section='Financial planning']");
    await page.evaluate(async () => {
      const { toast } = await import("/src/ui/components/overlay.js");
      toast("Saved.");
      toast("Saved.");
      toast("Saved.");
    });
    const toastCount = await page.locator(".toast").count();
    check("repeat Saved toasts collapse on a phone", toastCount === 1, String(toastCount));
    const moneyBoxes = await page.evaluate(() => {
      const toast = document.querySelector(".toast")?.getBoundingClientRect();
      const figure = [...document.querySelectorAll(".kpi-value, .stat-card, .hero-card")].map((node) => node.getBoundingClientRect()).find((box) => box.width > 0);
      return { toast, figure };
    });
    check("a Saved toast does not cover the Money figures", !overlaps(moneyBoxes.toast, moneyBoxes.figure), JSON.stringify(moneyBoxes));

    await page.goto(`${BASE}/index.html#/calendar`);
    await page.waitForSelector("[data-personal-events]");
    await page.getByText("Rent day").waitFor();
    const calendarBoxes = await page.evaluate(() => {
      const cancel = [...document.querySelectorAll("[data-personal-events] button")].find((btn) => btn.textContent === "Cancel");
      const fab = document.getElementById("search-fab");
      const cancelBox = cancel?.getBoundingClientRect();
      const fabBox = fab?.getBoundingClientRect();
      const hit = cancelBox ? document.elementFromPoint(cancelBox.left + cancelBox.width / 2, cancelBox.top + cancelBox.height / 2) : null;
      return {
        cancel: cancelBox,
        fab: fabBox,
        hit: hit ? `${hit.tagName}:${hit.textContent}` : "",
        reachable: Boolean(hit && (hit === cancel || cancel.contains(hit)))
      };
    });
    check("Calendar Cancel stays reachable beside the Search button", calendarBoxes.reachable && !overlaps(calendarBoxes.cancel, calendarBoxes.fab), JSON.stringify(calendarBoxes));
    check("no page errors", errors.length === 0, errors.join(" | "));
    await context.close();
    await browser.close();
  } catch (error) {
    check("phone suite finished without an unexpected error", false, error.message);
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
