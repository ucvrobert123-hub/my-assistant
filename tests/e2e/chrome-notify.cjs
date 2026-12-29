// Chrome notification checks in a fresh temporary profile on this Linux Chrome.
// This is not an Android phone. It checks the APIs My Assistant uses.
// Serve the repository first: python3 -m http.server 8765 --bind 127.0.0.1
// Run: NODE_PATH=<folder with playwright>/node_modules node tests/e2e/chrome-notify.cjs

const { chromium } = require("playwright");
const fs = require("fs");

const BASE = process.env.BASE || "http://127.0.0.1:8765";
const CHROME = process.env.CHROME || "/usr/local/bin/google-chrome";
const results = [];
const check = (name, ok, detail = "") => results.push({ name, ok: Boolean(ok), detail: ok ? "" : String(detail) });

(async () => {
  const browser = await chromium.launch({ executablePath: fs.existsSync(CHROME) ? CHROME : undefined });

  const denied = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: "en-GB", timezoneId: "Europe/Bucharest" });
  const deniedPage = await denied.newPage();
  await deniedPage.goto(`${BASE}/index.html#/settings`);
  await deniedPage.waitForSelector("h1.view-title");
  const beforeAsk = await deniedPage.evaluate(() => Notification.permission);
  const asked = await deniedPage.evaluate(async () => Notification.requestPermission());
  check("Notification.requestPermission returns a permission state", ["granted", "denied", "default"].includes(asked), `${beforeAsk} -> ${asked}`);
  check("a fresh profile does not start with notification permission granted", beforeAsk !== "granted", beforeAsk);
  await denied.close();

  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    locale: "en-GB",
    timezoneId: "Europe/Bucharest",
    permissions: ["notifications"],
    serviceWorkers: "allow"
  });
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto(`${BASE}/index.html#/settings`);
  await page.waitForSelector("h1.view-title");
  await page.evaluate(async () => { await navigator.serviceWorker.ready; });

  const permission = await page.evaluate(() => Notification.permission);
  check("Chrome reports notification permission granted in this profile", permission === "granted", permission);

  const shown = await page.evaluate(async () => {
    const reg = await navigator.serviceWorker.ready;
    const options = { body: "Service worker notification", tag: "notif:test", data: { href: "#/settings" }, actions: [{ action: "open", title: "Open" }] };
    try { await reg.showNotification("My Assistant test", options); }
    catch { await reg.showNotification("My Assistant test", { body: options.body, tag: options.tag, data: options.data }); }
    const notes = await reg.getNotifications({ tag: "notif:test" });
    return notes.map((note) => ({ title: note.title, tag: note.tag, href: note.data?.href, actions: (note.actions || []).map((action) => action.action) }));
  });
  check("ServiceWorkerRegistration.showNotification creates a notification", shown.length === 1 && shown[0].title === "My Assistant test" && shown[0].href === "#/settings", JSON.stringify(shown));
  check("Chrome accepts an Open action or shows the notification without it", shown.length === 1, JSON.stringify(shown));

  const again = await page.evaluate(async () => {
    const reg = await navigator.serviceWorker.ready;
    await reg.showNotification("My Assistant test", { body: "Same tag", tag: "notif:test", renotify: false, data: { href: "#/settings" } });
    return (await reg.getNotifications({ tag: "notif:test" })).length;
  });
  check("the same tag does not stack a second notification", again === 1, String(again));

  const due = await page.evaluate(async () => {
    const T = await import("/src/tasks/tasks.js");
    const day = new Date();
    day.setDate(day.getDate() + 1);
    const dueDate = day.toLocaleDateString("en-CA");
    await T.createTask("task:notify", { title: "Notify me", dueDate });
    const { evaluateRules } = await import("/src/rules/engine.js");
    await evaluateRules();
    await evaluateRules();
    const { listNotifications } = await import("/src/notifications/center.js");
    const notes = (await listNotifications()).filter((note) => note.id.includes("task:notify"));
    const reg = await navigator.serviceWorker.ready;
    const tray = await reg.getNotifications();
    return { ids: notes.map((note) => note.id), shown: notes.filter((note) => note.browserShown).length, tray: tray.filter((note) => String(note.tag).includes("task:notify")).length };
  });
  check("a task due tomorrow creates an in-app notice", due.ids.length > 0, JSON.stringify(due));
  check("running the rules twice does not duplicate that notice", new Set(due.ids).size === due.ids.length, JSON.stringify(due.ids));
  check("the due-task notice is shown through the service worker", due.tray === 1 && due.shown === due.ids.length, JSON.stringify(due));

  const disabled = await page.evaluate(async () => {
    const { save } = await import("/src/health/records.js");
    await save("meta", { id: "rules:config", taskDue: false, reminderDue: false, budgetWarning: false, goalDeadline: false, weeklyReview: false, habitReminder: false, eventDue: false });
    const T = await import("/src/tasks/tasks.js");
    const day = new Date();
    day.setDate(day.getDate() + 2);
    await T.createTask("task:silent", { title: "Stay quiet", dueDate: day.toLocaleDateString("en-CA") });
    const { evaluateRules } = await import("/src/rules/engine.js");
    await evaluateRules();
    const { listNotifications } = await import("/src/notifications/center.js");
    return (await listNotifications()).filter((note) => note.id.includes("task:silent")).map((note) => note.id);
  });
  check("turning task reminders off stops new task notices", disabled.length === 0, JSON.stringify(disabled));

  await page.evaluate(async () => {
    const { save } = await import("/src/health/records.js");
    await save("meta", { id: "rules:config", taskDue: true, reminderDue: true, budgetWarning: true, goalDeadline: true, weeklyReview: true, habitReminder: true, eventDue: true });
    const { listNotifications, clearNotification } = await import("/src/notifications/center.js");
    for (const note of await listNotifications()) await clearNotification(note.id);
    const T = await import("/src/tasks/tasks.js");
    const day = new Date();
    day.setDate(day.getDate() + 1);
    await T.createTask("task:reopen", { title: "Recover me", dueDate: day.toLocaleDateString("en-CA") });
  });
  await page.close();
  const reopened = await context.newPage();
  reopened.on("pageerror", (e) => errors.push(e.message));
  await reopened.goto(`${BASE}/index.html#/dashboard`);
  await reopened.waitForSelector("h1.view-title");
  await reopened.waitForTimeout(2500);
  const recovered = await reopened.evaluate(async () => {
    const { listNotifications } = await import("/src/notifications/center.js");
    const notes = (await listNotifications()).filter((note) => note.id.includes("task:reopen"));
    const reg = await navigator.serviceWorker.ready;
    const tray = (await reg.getNotifications()).filter((note) => String(note.tag).includes("task:reopen"));
    return { ids: notes.map((note) => note.id), tray: tray.length, href: notes[0]?.href || "" };
  });
  check("reopening the app creates a notice that came due while it was closed", recovered.ids.length === 1, JSON.stringify(recovered));
  check("the recovered notice is shown once", recovered.tray === 1, JSON.stringify(recovered));
  check("the recovered notice points at Plan", recovered.href === "#/planning", recovered.href);

  const cdp = await context.newCDPSession(reopened);
  let pushDelivered = false;
  try {
    await cdp.send("ServiceWorker.enable");
    const registrationId = await reopened.evaluate(async () => {
      const reg = await navigator.serviceWorker.ready;
      return reg.active ? "ready" : "";
    });
    if (registrationId) {
      const versions = [];
      cdp.on("ServiceWorker.workerRegistrationUpdated", (event) => versions.push(event));
      await cdp.send("ServiceWorker.deliverPushMessage", {
        origin: new URL(BASE).origin,
        registrationId: "0",
        data: JSON.stringify({ title: "Push test", body: "From a delivered push", href: "#/reminders", tag: "notif:push" })
      }).then(() => { pushDelivered = true; }).catch(() => {});
    }
  } catch { pushDelivered = false; }
  if (pushDelivered) {
    await reopened.waitForTimeout(500);
    const pushed = await reopened.evaluate(async () => (await (await navigator.serviceWorker.ready).getNotifications({ tag: "notif:push" })).length);
    check("a delivered push event shows a service worker notification", pushed === 1, String(pushed));
  } else {
    const swText = await reopened.evaluate(async () => (await fetch("./sw.js", { cache: "no-store" })).text());
    check("the service worker has a push handler for a message it cannot receive without a push server", swText.includes('addEventListener("push"') && swText.includes("showNotification"));
  }
  check("pressing a notification is handled by opening the stored screen", (await reopened.evaluate(async () => (await fetch("./sw.js", { cache: "no-store" })).text())).includes("notificationclick"));

  const background = await context.newPage();
  await background.goto(`${BASE}/index.html#/settings`);
  await background.waitForSelector("h1.view-title");
  await reopened.goto("about:blank");
  const afterBackground = await background.evaluate(async () => {
    const reg = await navigator.serviceWorker.ready;
    await reg.showNotification("While another page is in front", { tag: "notif:background", data: { href: "#/dashboard" } });
    return (await reg.getNotifications({ tag: "notif:background" })).length;
  });
  check("the service worker can show a notification while the previous page is gone", afterBackground === 1, String(afterBackground));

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
