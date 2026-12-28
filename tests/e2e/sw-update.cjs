// Update check: a browser that already runs V6.1 receives the current build on the same address.
// 1. Opens the real V6.1 app, lets its service worker take control, and saves a task with V6.1's own module.
// 2. Points the same folder at the current build and asks the service worker to look for an update.
// 3. V6.1 offers the update; tapping it must reload into the current version with the task, the database
//    version, and only the new cache, and the app must still open offline.
//
// Setup (one origin whose folder is switched by a symbolic link):
//   git archive 229db8bdb0b12e4ccc7977538909e55630f272d5 | tar -x -C /tmp/v61
//   mkdir -p /tmp/swap && ln -sfn /tmp/v61 /tmp/swap/site
//   (cd /tmp/swap && python3 -m http.server 8771 --bind 127.0.0.1)
// Run: NODE_PATH=<folder with playwright>/node_modules node tests/e2e/sw-update.cjs
// The browser uses a fresh temporary profile, so no real browser data is touched.
// Set RECORD=<folder> to save a video of the run.

const { chromium } = require("playwright");
const fs = require("fs");
const path = require("path");

const BASE = process.env.BASE || "http://127.0.0.1:8771/site/";
const CHROME = process.env.CHROME || "/usr/local/bin/google-chrome";
const LINK = process.env.SWAP_LINK || "/tmp/swap/site";
const OLD_DIR = process.env.OLD_DIR || "/tmp/v61";
const NEW_DIR = process.env.NEW_DIR || path.resolve(__dirname, "../..");
const RECORD = process.env.RECORD || "";
const TITLE = "Plătește factura la gaz";

const point = (target) => { fs.rmSync(LINK, { force: true }); fs.symlinkSync(target, LINK); };
const results = [];
const check = (ok, name) => { results.push(ok); console.log(`${ok ? "PASS" : "FAIL"} ${name}`); };

const CURSOR = `(() => { if (window.__cursor) return; window.__cursor = 1;
  const add = () => { const c = document.createElement("div");
    c.style.cssText = "position:fixed;width:18px;height:18px;border-radius:50%;background:rgba(220,60,60,.55);border:2px solid #fff;pointer-events:none;z-index:2147483647;transform:translate(-50%,-50%);left:-50px;top:-50px;transition:left .12s,top .12s";
    document.documentElement.appendChild(c);
    addEventListener("mousemove", (e) => { c.style.left = e.clientX + "px"; c.style.top = e.clientY + "px"; }, true); };
  document.readyState === "loading" ? addEventListener("DOMContentLoaded", add) : add(); })();`;

async function tap(page, locator) {
  const box = await locator.boundingBox();
  if (box) await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2, { steps: 8 });
  await page.waitForTimeout(250);
  await locator.click();
}

(async () => {
  point(OLD_DIR);
  const browser = await chromium.launch({ executablePath: CHROME });
  const size = { width: 390, height: 844 };
  const ctx = await browser.newContext({ viewport: size, ...(RECORD && { recordVideo: { dir: RECORD, size } }) });
  if (RECORD) await ctx.addInitScript(CURSOR);
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  try {
    await page.goto(BASE);
    await page.waitForSelector("h1.view-title");
    await page.evaluate(() => navigator.serviceWorker.ready);
    await page.reload();
    await page.waitForSelector("h1.view-title");
    const before = await page.evaluate(async (title) => {
      const { APP_VERSION } = await import("./src/core/version.js");
      const { createTask } = await import("./src/tasks/tasks.js");
      const due = new Date(Date.now() + 2 * 86400000);
      const iso = `${due.getFullYear()}-${String(due.getMonth() + 1).padStart(2, "0")}-${String(due.getDate()).padStart(2, "0")}`;
      await createTask("task:sw-update", { title, dueDate: iso, priority: "high" });
      return { version: APP_VERSION, controlled: !!navigator.serviceWorker.controller, caches: await caches.keys() };
    }, TITLE);
    check(before.version === "6.1" && before.controlled && before.caches.includes("my-assistant-v6.1"), `V6.1 is installed and controls the page (${before.caches.join(", ")})`);
    await page.waitForTimeout(600);

    point(NEW_DIR);
    await page.evaluate(async () => (await navigator.serviceWorker.getRegistration()).update());
    const banner = page.locator("button.update");
    await banner.waitFor({ timeout: 30000 });
    check(true, `V6.1 offers the update: "${(await banner.textContent()).trim()}"`);
    await page.waitForTimeout(600);
    await Promise.all([page.waitForEvent("load", { timeout: 30000 }), tap(page, banner)]);
    await page.waitForSelector("h1.view-title");
    await page.waitForTimeout(600);

    const after = await page.evaluate(async () => {
      const { APP_VERSION } = await import("./src/core/version.js");
      const { listTasks } = await import("./src/tasks/tasks.js");
      const task = (await listTasks()).find((t) => t.id === "task:sw-update");
      const db = (await indexedDB.databases()).find((d) => d.name === "my-assistant-db");
      return {
        version: APP_VERSION, title: document.querySelector("h1.view-title").textContent.trim(),
        task: task?.title, priority: task?.priority, caches: await caches.keys(), db: db?.version
      };
    });
    check(after.version !== "6.1" && after.title === "Today", `tapping reloads into v${after.version} on Today`);
    check(after.task === TITLE && after.priority === "high", "the task saved by V6.1 is kept, diacritics intact");
    check(after.db === 4, `the database stays at version ${after.db}`);
    check(after.caches.length === 1 && after.caches[0] === `my-assistant-v${after.version}`, `the V6.1 cache is removed; caches: ${after.caches.join(", ")}`);
    check(await page.locator(`text=${TITLE} >> visible=true`).count() > 0, "Today lists the task under the next 7 days");

    await tap(page, page.locator(".app-nav").getByText("Plan", { exact: true }));
    await page.waitForFunction(() => document.querySelector("h1.view-title")?.textContent.trim() === "Plan");
    await tap(page, page.locator(".segmented button").filter({ hasText: "Upcoming" }).first());
    await page.waitForTimeout(500);
    check(await page.locator(`text=${TITLE} >> visible=true`).count() > 0, "Plan Upcoming lists the task");
    await page.waitForTimeout(800);

    await ctx.setOffline(true);
    await page.goto(BASE + "#/dashboard");
    await page.waitForSelector("h1.view-title");
    check((await page.locator("h1.view-title").textContent()).trim() === "Today", "offline after the update, Today opens from the new cache");
    await page.waitForTimeout(800);
    check(errors.length === 0, `no page errors${errors.length ? ": " + errors.join(" / ") : ""}`);
  } finally {
    point(OLD_DIR);
    await ctx.close();
    await browser.close();
  }
  const failed = results.filter((ok) => !ok).length;
  console.log(`\n${results.length - failed} passed, ${failed} failed`);
  process.exit(failed ? 1 : 0);
})().catch((e) => { console.error(e); point(OLD_DIR); process.exit(1); });
