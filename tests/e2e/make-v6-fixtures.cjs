// Builds tests/fixtures/v6.0-backup.json and v6.1-backup.json with the real V6.0 and V6.1 code,
// in fresh temporary browser profiles. The records use fixed past dates, so the files stay valid.
//
// Setup (each released version on its own origin):
//   git archive 99f1dd3 | tar -x -C /tmp/v60      (V6.0)   then serve it: python3 -m http.server 8768 --bind 127.0.0.1
//   git archive 229db8b | tar -x -C /tmp/v61      (V6.1)   then serve it: python3 -m http.server 8767 --bind 127.0.0.1
// Run: NODE_PATH=<folder with playwright>/node_modules node tests/e2e/make-v6-fixtures.cjs

const { chromium } = require("playwright");
const fs = require("fs");
const path = require("path");

const CHROME = process.env.CHROME || "/usr/local/bin/google-chrome";
const TARGETS = [
  ["v6.0", process.env.BASE60 || "http://127.0.0.1:8768", "fixture-v6.0-pass"],
  ["v6.1", process.env.BASE61 || "http://127.0.0.1:8767", "fixture-v6.1-pass"]
];

(async () => {
  const browser = await chromium.launch({ executablePath: fs.existsSync(CHROME) ? CHROME : undefined });
  for (const [label, base, password] of TARGETS) {
    const context = await browser.newContext({ locale: "en-GB", timezoneId: "Europe/Bucharest" });
    const page = await context.newPage();
    await page.goto(`${base}/index.html#/dashboard`);
    await page.locator("main h1").first().waitFor();
    const file = await page.evaluate(async ({ label, password }) => {
      const finance = await import("./src/finance/service.js");
      const journal = await import("./src/progress/journal.js");
      const habits = await import("./src/progress/habits.js");
      const milestones = await import("./src/progress/milestones.js");
      const tasks = await import("./src/tasks/tasks.js");
      const reminders = await import("./src/reminders/reminders.js");
      const backup = await import("./src/core/backup/backup.js");
      await finance.openAccount("acct:fixture", { name: "Cont curent", opening: "250.00" });
      await finance.addCategory("cat:fixture", { name: "Cumpărături", kind: "expense" });
      await finance.post("op:fixture-1", { accountId: "acct:fixture", type: "expense", amount: "42.50", description: `Piață ${label}`, categoryId: "cat:fixture", occurredOn: "2026-11-20" });
      await finance.post("op:fixture-2", { accountId: "acct:fixture", type: "income", amount: "1200.00", description: "Salariu", occurredOn: "2026-11-05" });
      await journal.saveEntry({ title: `Ședință cu banca ${label}`, type: "achievement", category: "Finanțe", eventDate: "2026-11-15", description: "Am închis creditul.", importance: 3 });
      const habit = await habits.saveHabit({ name: "Citit 20 de pagini", frequency: "daily", startDate: "2026-11-01", category: "learning" });
      const saved = habit?.id ? habit : (await habits.loadHabitData()).habits[0];
      for (const date of ["2026-11-02", "2026-11-03", "2026-11-05"]) await habits.recordCompletion(saved, { date });
      await milestones.saveMilestone({ title: `Primul semimaraton ${label}`, startDate: "2026-10-01", targetDate: "2027-04-01", status: "in_progress" });
      await tasks.createTask("task:fixture", { title: "Plătește chiria", dueDate: "2026-11-25", priority: "high" });
      await reminders.createReminder("rem:fixture", { title: "Programare dentist", date: "2026-11-26", time: "09:30" });
      const plain = await backup.buildBackup();
      return backup.encryptBackup(plain, password);
    }, { label, password });
    const out = path.join(__dirname, "..", "fixtures", `${label}-backup.json`);
    fs.writeFileSync(out, JSON.stringify(file, null, 1) + "\n");
    console.log(`${label}: wrote ${out} (password ${password})`);
    await context.close();
  }
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
