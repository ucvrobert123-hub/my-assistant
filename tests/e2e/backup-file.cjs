// Checks that a password-protected download can be restored after this site's stored data is cleared.
// Fresh temporary profile. The owner's browser data is not touched.
// Serve the repository first: python3 -m http.server 8765 --bind 127.0.0.1
// Run: NODE_PATH=<folder with playwright>/node_modules node tests/e2e/backup-file.cjs

const { chromium } = require("playwright");
const fs = require("fs");
const os = require("os");
const path = require("path");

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

  await page.evaluate(async () => {
    const T = await import("/src/tasks/tasks.js");
    await T.createTask("task:backup-file", { title: "Keep this after restore", dueDate: new Date().toLocaleDateString("en-CA") });
  });

  const downloadPromise = page.waitForEvent("download");
  const exported = await page.evaluate(async () => {
    const B = await import("/src/core/backup/backup.js");
    return B.exportBackup("backup-file-pass");
  });
  const download = await downloadPromise;
  const file = path.join(os.tmpdir(), download.suggestedFilename());
  await download.saveAs(file);
  const raw = JSON.parse(fs.readFileSync(file, "utf8"));
  check("the download is a password-protected file", raw.app === "my-assistant" && raw.format === 2 && raw.encrypted === true && download.suggestedFilename().endsWith(".json"), download.suggestedFilename());
  check("the export reports the downloaded file name", exported.fileName === download.suggestedFilename(), `${exported.fileName} ${download.suggestedFilename()}`);
  check("the downloaded file does not contain the task title in clear text", !fs.readFileSync(file, "utf8").includes("Keep this after restore"));

  const verified = await page.evaluate(async (payload) => {
    const B = await import("/src/core/backup/backup.js");
    const checked = await B.verifyBackupPayload(payload, "backup-file-pass");
    return checked.data.tasks.some((task) => task.id === "task:backup-file");
  }, raw);
  check("the downloaded file passes the integrity check", verified);

  let wrong = false;
  try {
    await page.evaluate(async (payload) => {
      const B = await import("/src/core/backup/backup.js");
      await B.verifyBackupPayload(payload, "wrong-password");
    }, raw);
  } catch { wrong = true; }
  check("a wrong password fails the integrity check", wrong);

  const damaged = { ...raw, ciphertext: `${raw.ciphertext.slice(0, -2)}aa` };
  let damagedRejected = false;
  try {
    await page.evaluate(async (payload) => {
      const B = await import("/src/core/backup/backup.js");
      await B.verifyBackupPayload(payload, "backup-file-pass");
    }, damaged);
  } catch { damagedRejected = true; }
  check("a damaged file fails the integrity check", damagedRejected);

  await page.evaluate(async () => {
    for (const registration of await navigator.serviceWorker.getRegistrations()) await registration.unregister();
    for (const key of await caches.keys()) await caches.delete(key);
    const names = await indexedDB.databases();
    await Promise.all(names.map((db) => new Promise((resolve) => {
      const req = indexedDB.deleteDatabase(db.name);
      req.onsuccess = req.onerror = req.onblocked = () => resolve();
    })));
    localStorage.clear();
    sessionStorage.clear();
  });
  await page.goto(`${BASE}/index.html#/settings`);
  await page.waitForSelector("h1.view-title");
  const gone = await page.evaluate(async () => {
    const T = await import("/src/tasks/tasks.js");
    return (await T.listTasks()).some((task) => task.id === "task:backup-file");
  });
  check("clearing site data removes the task", gone === false);

  await page.locator("input[aria-label='Backup file']").setInputFiles(file);
  await page.getByRole("button", { name: "Check backup file" }).click();
  await page.locator("input[name='password']").fill("backup-file-pass");
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByText("This file is readable").waitFor();
  const stillGone = await page.evaluate(async () => (await (await import("/src/tasks/tasks.js")).listTasks()).some((task) => task.id === "task:backup-file"));
  check("checking the file does not restore anything", stillGone === false);

  await page.getByRole("button", { name: "Restore backup" }).click();
  await page.locator("input[name='password']").fill("backup-file-pass");
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByRole("button", { name: "Continue to restore" }).click();
  const safety = page.getByRole("button", { name: "Replace" });
  if (await page.locator("input[name='password']").isVisible().catch(() => false)) {
    const safetyDownload = page.waitForEvent("download");
    await page.locator("input[name='password']").fill("safety-pass-1");
    await page.locator("input[name='confirm']").fill("safety-pass-1");
    await page.getByRole("button", { name: "Continue" }).click();
    await safetyDownload;
    await safety.click();
  }
  await page.locator("p[role='status']").filter({ hasText: "Restore completed" }).waitFor();
  const restored = await page.evaluate(async () => (await (await import("/src/tasks/tasks.js")).listTasks()).some((task) => task.title === "Keep this after restore"));
  check("the downloaded file restores the task after site data was cleared", restored);
  check("no page errors", errors.length === 0, errors.join(" | "));

  await context.close();
  await browser.close();
  fs.rmSync(file, { force: true });
  let failed = 0;
  for (const row of results) {
    console.log(`${row.ok ? "PASS" : "FAIL"} ${row.name}${row.detail ? ` — ${row.detail}` : ""}`);
    if (!row.ok) failed++;
  }
  console.log(`\n${results.length - failed} passed, ${failed} failed`);
  process.exit(failed ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
