// Browser walkthrough of the Personal OS screens at phone and desktop widths.
// Covers empty states, create, edit, delete, filters, the floating search, the dashboard,
// Light, Dark and System appearance, horizontal overflow, and console errors.
// Serve the repository first: python3 -m http.server 8765 --bind 127.0.0.1
// Run: NODE_PATH=<folder with playwright>/node_modules node tests/e2e/personal-os-ui.cjs
// Optional: SHOTS=<folder> saves screenshots, RECORD=<folder> saves one video per width.
// Each width uses a fresh temporary browser profile, so no real browser data is touched.

const { chromium } = require("playwright");
const fs = require("fs");
const path = require("path");

const BASE = process.env.BASE || "http://127.0.0.1:8765";
const CHROME = process.env.CHROME || "/usr/local/bin/google-chrome";
const SHOTS = process.env.SHOTS || "";
const RECORD = process.env.RECORD || "";
const PACE = RECORD ? 350 : 60;
const WIDTHS = [["mobile", { width: 390, height: 844 }], ["desktop", { width: 1280, height: 800 }]];

// Visible cursor and labels for special keys, drawn without taking focus or blocking clicks.
const OVERLAY = () => {
  const ready = () => {
    if (document.getElementById("pw-cursor")) return;
    const dot = document.createElement("div");
    dot.id = "pw-cursor";
    dot.style.cssText = "position:fixed;left:-40px;top:-40px;width:18px;height:18px;margin:-9px 0 0 -9px;border-radius:50%;background:rgba(220,60,40,.55);border:2px solid #fff;box-shadow:0 0 0 1px rgba(0,0,0,.4);pointer-events:none;z-index:2147483647;transition:left .08s linear,top .08s linear";
    document.documentElement.append(dot);
    addEventListener("mousemove", (e) => { dot.style.left = `${e.clientX}px`; dot.style.top = `${e.clientY}px`; }, true);
    addEventListener("mousedown", () => { dot.style.transform = "scale(.7)"; }, true);
    addEventListener("mouseup", () => { dot.style.transform = ""; }, true);
    addEventListener("keydown", (e) => {
      const special = { Enter: "↵ Enter", Escape: "Esc", Tab: "Tab", Backspace: "⌫" }[e.key];
      if (!special && !e.metaKey && !e.ctrlKey) return;
      if (e.target?.type === "password") return;
      const tag = document.createElement("div");
      tag.textContent = `${e.ctrlKey ? "Ctrl " : ""}${e.metaKey ? "⌘ " : ""}${special || e.key.toUpperCase()}`;
      tag.style.cssText = "position:fixed;right:16px;bottom:96px;padding:6px 12px;border-radius:8px;background:rgba(20,20,20,.85);color:#fff;font:600 14px system-ui;pointer-events:none;z-index:2147483647";
      document.documentElement.append(tag);
      setTimeout(() => tag.remove(), 1000);
    }, true);
  };
  if (document.readyState === "loading") addEventListener("DOMContentLoaded", ready); else ready();
};

async function walk(browser, label, viewport) {
  const recordDir = RECORD ? fs.mkdtempSync(path.join(require("os").tmpdir(), `pos-${label}-`)) : null;
  const context = await browser.newContext({ viewport, locale: "en-GB", timezoneId: "Europe/Bucharest", ...(recordDir ? { recordVideo: { dir: recordDir, size: viewport } } : {}) });
  await context.addInitScript(OVERLAY);
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
  const results = [];
  const check = (name, ok, detail = "") => results.push({ name: `[${label}] ${name}`, ok: Boolean(ok), detail });
  const pause = (ms = PACE) => page.waitForTimeout(ms);
  const shot = async (name, fullPage = false) => { if (SHOTS) await page.screenshot({ path: path.join(SHOTS, `personal-os-${label}-${name}.png`), fullPage }); };
  const click = async (locator) => { await locator.scrollIntoViewIfNeeded(); await locator.hover(); await pause(); await locator.click(); await pause(); };
  const dialog = (name) => page.getByRole("dialog", { name });
  const artifacts = [];
  const scanText = async (where) => {
    const text = await page.evaluate(() => [document.querySelector("main")?.innerText || "", ...[...document.querySelectorAll("dialog[open]")].map((d) => d.innerText)].join("\n"));
    const bad = text.match(/\b(null|undefined|NaN)\b|\[object Object\]/);
    if (bad) artifacts.push(`${where}: "${bad[0]}"`);
  };
  const go = async (route) => { await page.goto(`${BASE}/#/${route}`); await page.waitForSelector("h1.view-title"); await pause(400); await scanText(route); };
  const noOverflow = async () => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);
  const exact = (text) => new RegExp(`^${text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`);
  const control = (scope, label) => scope.locator("label.field-wrap")
    .filter({ has: page.locator(":scope > .field-label", { hasText: exact(label) }) }).locator("input, select, textarea").first();
  const fill = async (scope, label, value) => { const f = control(scope, label); await f.scrollIntoViewIfNeeded(); await f.hover(); await f.fill(value); await pause(); };
  const pick = async (scope, label, value) => { const f = control(scope, label); await f.scrollIntoViewIfNeeded(); await f.hover(); await f.selectOption(value); await pause(); };
  const save = async (d) => { await click(d.getByRole("button", { name: "Save", exact: true })); await d.waitFor({ state: "detached" }); await pause(250); };

  // Empty states
  await go("dashboard");
  check("dashboard shows the Personal progress panel", await page.getByRole("heading", { name: "Personal progress" }).isVisible());
  await shot("dashboard-empty");
  await go("progress");
  check("journal empty state", await page.getByText("Your journal is empty").isVisible());
  await shot("journal-empty");
  await go("habits");
  check("habits empty state", await page.getByText("No habits yet").isVisible());
  await go("milestones");
  check("milestones empty state", await page.getByText("No milestones yet").isVisible());
  await shot("milestones-empty");
  await go("reality");
  check("reality check empty state", await page.locator(".empty-card").first().isVisible() && await page.locator(".observation").count() === 0);
  await shot("reality-empty");

  // Progress Journal: create, validate, edit, filter, delete
  await go("progress");
  await click(page.getByRole("button", { name: "Write the first entry" }));
  let d = dialog("New journal entry");
  await click(d.getByRole("button", { name: "Save" }));
  check("journal form keeps the sheet open and explains a missing title", await d.getByRole("alert").innerText() === "Enter a title.");
  await fill(d, "Title", "First 10 km run");
  await pick(d, "Type", "achievement");
  await fill(d, "Description", "Ran 10 km without stopping along the river.");
  await fill(d, "Category", "Fitness");
  await pick(d, "Importance", "3");
  await fill(d, "Tags", "running, health");
  await shot("journal-form");
  await save(d);
  check("journal entry appears in the timeline", await page.locator(".journal-card", { hasText: "First 10 km run" }).isVisible());
  await click(page.getByRole("button", { name: "New entry" }));
  d = dialog("New journal entry");
  await fill(d, "Title", "Quiet reflection");
  await pick(d, "Type", "reflection");
  await fill(d, "Description", "A calmer week after the deadline.");
  await save(d);
  await click(page.getByRole("button", { name: "New entry" }));
  d = dialog("New journal entry");
  await fill(d, "Title", "Entry to delete");
  await save(d);
  check("three entries listed", await page.locator(".journal-card").count() === 3);
  await shot("journal-list");
  const search = page.getByLabel("Search journal");
  await search.hover();
  await search.fill("10 km");
  await pause(400);
  check("text filter narrows the timeline", await page.locator(".journal-card").count() === 1);
  await click(page.getByRole("button", { name: "Clear filters" }));
  await pick(page, "Type", "reflection");
  await pause(300);
  check("type filter narrows the timeline", await page.locator(".journal-card").count() === 1 && await page.locator(".journal-card", { hasText: "Quiet reflection" }).isVisible());
  await pick(page, "Importance", "3");
  await pause(300);
  check("combined filters can show no results", await page.getByText("No entries match these filters.").isVisible());
  await shot("journal-filtered");
  await click(page.getByRole("button", { name: "Clear filters" }));
  await click(page.locator(".journal-card", { hasText: "First 10 km run" }));
  d = dialog("First 10 km run");
  check("entry detail opens", await d.getByText("Ran 10 km without stopping").isVisible());
  await scanText("journal detail");
  await shot("journal-detail");
  await click(d.getByRole("button", { name: "Edit" }));
  d = dialog("Edit journal entry");
  await fill(d, "Title", "First 10 km run (river path)");
  await save(d);
  check("edited title shows in the timeline", await page.locator(".journal-card", { hasText: "First 10 km run (river path)" }).isVisible());
  await click(page.locator(".journal-card", { hasText: "Entry to delete" }));
  await click(dialog("Entry to delete").getByRole("button", { name: "Delete" }));
  await click(dialog("Delete journal entry").getByRole("button", { name: "Delete" }));
  await pause(400);
  check("deleted entry is gone", await page.locator(".journal-card", { hasText: "Entry to delete" }).count() === 0 && await page.locator(".journal-card").count() === 2);
  check("journal page has no horizontal overflow", await noOverflow());

  // Consistency: create, complete, undo, quota, detail, pause, delete
  await go("habits");
  await click(page.getByRole("button", { name: "Create a habit" }));
  d = dialog("New habit");
  await fill(d, "Name", "Evening walk");
  await pick(d, "Category", "fitness");
  await pick(d, "Icon", "walk");
  await shot("habit-form");
  await save(d);
  await click(page.getByRole("button", { name: "New habit" }));
  d = dialog("New habit");
  await fill(d, "Name", "Gym");
  await pick(d, "Frequency", "times_per_week");
  await pick(d, "Times per week", "3");
  await save(d);
  await click(page.getByRole("button", { name: "New habit" }));
  d = dialog("New habit");
  await fill(d, "Name", "Habit to delete");
  await save(d);
  check("three habit cards", await page.locator(".habit-card").count() === 3);
  await click(page.getByRole("button", { name: "Complete Evening walk for today" }));
  await pause(400);
  check("complete marks today", await page.locator(".habit-today", { hasText: "Evening walk" }).getByText("Completed").isVisible());
  await click(page.getByRole("button", { name: "Undo Evening walk for today" }));
  await pause(400);
  check("undo clears today", await page.getByRole("button", { name: "Complete Evening walk for today" }).isVisible());
  await click(page.getByRole("button", { name: "Complete Evening walk for today" }));
  await pause(400);
  await click(page.locator(".habit-today", { hasText: "Gym" }).getByRole("button", { name: "Log session" }));
  await pause(400);
  check("weekly quota counts the session", await page.locator(".habit-today", { hasText: "Gym" }).getByText("1 of 3 this week").isVisible());
  await shot("habits-today");
  await click(page.getByRole("button", { name: "90 days" }));
  check("period picker switches to 90 days", (await page.getByRole("button", { name: "90 days" }).getAttribute("aria-pressed")) === "true");
  await click(page.locator(".habit-card", { hasText: "Evening walk" }).locator(".habit-card__head"));
  d = page.locator("dialog.overlay--detail");
  check("habit detail shows calendar and history", await d.getByText("Calendar", { exact: true }).isVisible() && await d.getByText("History", { exact: true }).isVisible());
  await scanText("habit detail");
  check("habit detail has no empty placeholders", !(await d.innerText()).match(/\bnull\b/));
  await shot("habit-detail");
  await click(d.getByRole("button", { name: "Pause" }));
  await pause(400);
  await click(d.getByRole("button", { name: "Close" }));
  await pause(300);
  check("paused habit moves to the Paused tab", await page.getByRole("button", { name: "Paused (1)" }).isVisible());
  await click(page.getByRole("button", { name: "Paused (1)" }));
  await click(page.locator(".habit-card", { hasText: "Evening walk" }).locator(".habit-card__head"));
  await click(page.locator("dialog.overlay--detail").getByRole("button", { name: "Resume" }));
  await pause(300);
  await click(page.locator("dialog.overlay--detail").getByRole("button", { name: "Close" }));
  await click(page.getByRole("button", { name: /^Active/ }));
  await click(page.locator(".habit-card", { hasText: "Habit to delete" }).locator(".habit-card__head"));
  await click(page.locator("dialog.overlay--detail").getByRole("button", { name: "Delete" }));
  await click(dialog("Delete habit").getByRole("button", { name: "Delete" }));
  await pause(500);
  check("deleted habit is gone", await page.locator(".habit-card", { hasText: "Habit to delete" }).count() === 0);
  check("habits page has no horizontal overflow", await noOverflow());

  // Milestones: binary, numeric linked to a habit, complete, filter, delete
  await go("milestones");
  await click(page.getByRole("button", { name: "New milestone" }).first());
  d = dialog("New milestone");
  await fill(d, "Title", "Run a half marathon");
  await pick(d, "Category", "fitness");
  await save(d);
  await click(page.getByRole("button", { name: "New milestone" }).first());
  d = dialog("New milestone");
  await fill(d, "Title", "Walk 30 evenings");
  await pick(d, "Type", "numeric");
  await pick(d, "Where the number comes from", "habit");
  await pick(d, "Habit", { label: "Evening walk" });
  await fill(d, "Target", "30");
  await shot("milestone-form");
  await save(d);
  const walkCard = page.locator(".milestone-card", { hasText: "Walk 30 evenings" });
  check("linked milestone reads the habit sessions", await walkCard.getByText("1 sessions of 30 sessions").isVisible() || await walkCard.getByText(/1 sessions? of 30/).isVisible());
  await click(page.locator(".milestone-card", { hasText: "Run a half marathon" }));
  d = page.locator("dialog.overlay--detail");
  await click(d.getByRole("button", { name: "Mark complete" }));
  await click(dialog("Mark complete").getByRole("button", { name: "Mark complete" }));
  await pause(500);
  await scanText("milestone detail");
  check("milestone completed", await page.locator("dialog.overlay--detail").getByText("Completed", { exact: true }).first().isVisible());
  await click(page.locator("dialog.overlay--detail").getByRole("button", { name: "Link entries" }));
  d = dialog("Link journal entries");
  await click(d.getByText(/First 10 km run/));
  await save(d);
  check("journal entry linked from the milestone", await page.locator("dialog.overlay--detail").getByText(/First 10 km run/).isVisible());
  await click(page.locator("dialog.overlay--detail").getByRole("button", { name: "Close" }));
  await pause(300);
  await click(page.getByRole("button", { name: /^Completed/ }).first());
  const completedText = await page.locator("main").innerText();
  check("completed filter shows only the completed milestone", completedText.includes("Run a half marathon") && !completedText.includes("Walk 30 evenings"));
  await shot("milestones-completed");
  await click(page.getByRole("button", { name: /^All/ }).first());
  await click(page.locator(".milestone-card", { hasText: "Walk 30 evenings" }));
  await click(page.locator("dialog.overlay--detail").getByRole("button", { name: "Delete" }));
  await click(dialog("Delete milestone").getByRole("button", { name: "Delete" }));
  await pause(500);
  check("deleted milestone is gone", await page.locator(".milestone-card", { hasText: "Walk 30 evenings" }).count() === 0);
  check("milestones page has no horizontal overflow", await noOverflow());

  // Reality Check with records
  await go("reality");
  const reality = (await page.locator("main").innerText()).toLowerCase();
  check("reality check lists areas from the new records", reality.includes("habit consistency") && reality.includes("journal activity") && reality.includes("milestones"));
  check("reality check counts this week's quota session", reality.includes("1 session of gym in the last 30 days, with a target of 3 per week. met so far: 1 of 1 expected session."));
  check("reality check shows recent achievements", reality.includes("run a half marathon") && reality.includes("first 10 km run"));
  await shot("reality", true);

  // Floating search: two taps within 2.5 seconds
  await go("dashboard");
  const fab = page.locator("#search-fab");
  await click(fab);
  check("first tap arms the search button", (await fab.getAttribute("aria-pressed")) === "true");
  await click(fab);
  const field = page.getByLabel("Search commands and records");
  await field.waitFor();
  await field.pressSequentially("river path", { delay: RECORD ? 60 : 0 });
  await pause(700);
  const hit = page.getByRole("listbox", { name: "Search results" }).getByText("First 10 km run (river path)");
  check("search finds the journal entry", await hit.isVisible());
  await shot("search-journal");
  await click(hit);
  await page.waitForURL(/#\/progress/);
  await pause(600);
  check("search result opens the entry in the Progress Journal", await dialog("First 10 km run (river path)").isVisible());
  await page.keyboard.press("Escape");
  await pause(300);
  await go("dashboard");
  await click(fab);
  await click(fab);
  await page.getByLabel("Search commands and records").pressSequentially("Gym", { delay: RECORD ? 60 : 0 });
  await pause(700);
  const habitHit = page.getByRole("listbox", { name: "Search results" }).locator("button, [role=option]").filter({ hasText: "Habit" }).filter({ hasText: "Gym" }).first();
  check("search finds habits", await habitHit.isVisible());
  await click(habitHit);
  await page.waitForURL(/#\/habits/);
  await pause(600);
  check("habit result opens its detail", await page.locator("dialog.overlay--detail").getByText("Calendar", { exact: true }).isVisible());
  await page.keyboard.press("Escape");
  await pause(300);

  // Dashboard with records
  await go("dashboard");
  const dash = await page.locator("main").innerText();
  check("dashboard progress panel shows today's habits", /Habits today\s*1 of 1/.test(dash));
  check("dashboard lists recent achievements", dash.includes("Run a half marathon"));
  check("dashboard has no horizontal overflow", await noOverflow());
  await shot("dashboard", true);

  // Appearance: Dark, then System following the device
  await page.evaluate(() => localStorage.setItem("my-assistant-theme", "dark"));
  await page.reload();
  for (const route of ["dashboard", "progress", "habits", "milestones", "reality"]) {
    await go(route);
    check(`${route} renders in Dark`, (await page.evaluate(() => document.documentElement.dataset.theme)) === "dark" && await noOverflow());
    await shot(`${route}-dark`);
  }
  await page.evaluate(() => localStorage.setItem("my-assistant-theme", "system"));
  await page.emulateMedia({ colorScheme: "dark" });
  await go("habits");
  const sysDark = await page.evaluate(() => document.documentElement.dataset.theme);
  await page.emulateMedia({ colorScheme: "light" });
  await go("habits");
  const sysLight = await page.evaluate(() => document.documentElement.dataset.theme);
  check("System follows the device appearance", sysDark === "dark" && sysLight === "light");
  for (const route of ["journal", "calendar", "finance", "health", "goals", "settings"]) {
    await go(route);
    check(`${route} still renders without overflow`, await noOverflow());
  }
  check("no null, undefined or NaN text on any screen", artifacts.length === 0, artifacts.join(" | "));
  check("no console errors", errors.length === 0, errors.join(" | "));

  const video = page.video();
  await context.close();
  if (video && RECORD) {
    fs.mkdirSync(RECORD, { recursive: true });
    fs.copyFileSync(await video.path(), path.join(RECORD, `personal-os-walkthrough-${label}.webm`));
  }
  return results;
}

(async () => {
  if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
  const browser = await chromium.launch({ executablePath: fs.existsSync(CHROME) ? CHROME : undefined });
  const results = [];
  for (const [label, viewport] of WIDTHS) results.push(...await walk(browser, label, viewport));
  await browser.close();
  for (const r of results) console.log(`${r.ok ? "PASS" : "FAIL"} ${r.name}${r.detail ? ` — ${r.detail}` : ""}`);
  const failed = results.filter((r) => !r.ok).length;
  console.log(`${results.length - failed} passed, ${failed} failed`);
  process.exit(failed ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
