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
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, locale: "en-GB", timezoneId: "Europe/Bucharest", acceptDownloads: true });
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

  const habitStamp = await first.evaluate(async () => {
    const habits = await import("/src/progress/habits.js");
    const created = await habits.saveHabit({ name: "Shared habit", frequency: "daily", startDate: new Date().toLocaleDateString("en-CA") });
    return { id: created.id, updatedAt: created.updatedAt, startDate: created.startDate };
  });
  await first.evaluate(async (habit) => {
    const habits = await import("/src/progress/habits.js");
    await habits.saveHabit({ name: "Shared habit A", frequency: "daily", startDate: habit.startDate }, habit);
  }, habitStamp);
  const staleHabit = await second.evaluate(async (habit) => {
    const habits = await import("/src/progress/habits.js");
    try {
      await habits.saveHabit({ name: "Shared habit B", frequency: "daily", startDate: habit.startDate }, habit);
      return "saved";
    } catch (error) {
      return error.message;
    }
  }, habitStamp);
  check("a stale habit save from the other tab is refused", /another tab/i.test(staleHabit), staleHabit);
  const habitName = await first.evaluate(async (id) => {
    const habits = await import("/src/progress/habits.js");
    return (await habits.loadHabitData()).habits.find((row) => row.id === id)?.name;
  }, habitStamp.id);
  check("the newer habit name stays after the refused save", habitName === "Shared habit A", habitName);

  const reminderStamp = await first.evaluate(async () => {
    const reminders = await import("/src/reminders/reminders.js");
    const created = await reminders.createReminder("rem:shared", { title: "Shared reminder", date: new Date().toLocaleDateString("en-CA") });
    return created.updatedAt;
  });
  await first.evaluate(async () => {
    const reminders = await import("/src/reminders/reminders.js");
    const current = (await reminders.listReminders()).find((row) => row.id === "rem:shared");
    await reminders.updateReminder("rem:shared", { title: "Shared reminder A", updatedAt: current.updatedAt });
  });
  const staleReminder = await second.evaluate(async (updatedAt) => {
    const reminders = await import("/src/reminders/reminders.js");
    try {
      await reminders.updateReminder("rem:shared", { title: "Shared reminder B", updatedAt });
      return "saved";
    } catch (error) {
      return error.message;
    }
  }, reminderStamp);
  check("a stale reminder save from the other tab is refused", /another tab/i.test(staleReminder), staleReminder);
  const reminderTitle = await first.evaluate(async () => {
    const reminders = await import("/src/reminders/reminders.js");
    return (await reminders.listReminders()).find((row) => row.id === "rem:shared")?.title;
  });
  check("the newer reminder title stays after the refused save", reminderTitle === "Shared reminder A", reminderTitle);

  const journalStamp = await first.evaluate(async () => {
    const journal = await import("/src/progress/journal.js");
    const created = await journal.saveEntry({ title: "Shared note", eventDate: new Date().toLocaleDateString("en-CA") });
    return { id: created.id, updatedAt: created.updatedAt, eventDate: created.eventDate };
  });
  await first.evaluate(async (entry) => {
    const journal = await import("/src/progress/journal.js");
    await journal.saveEntry({ title: "Shared note A", eventDate: entry.eventDate }, entry);
  }, journalStamp);
  const staleJournal = await second.evaluate(async (entry) => {
    const journal = await import("/src/progress/journal.js");
    try {
      await journal.saveEntry({ title: "Shared note B", eventDate: entry.eventDate }, entry);
      return "saved";
    } catch (error) {
      return error.message;
    }
  }, journalStamp);
  check("a stale journal save from the other tab is refused", /another tab/i.test(staleJournal), staleJournal);
  const journalTitle = await first.evaluate(async (id) => {
    const journal = await import("/src/progress/journal.js");
    return (await journal.loadEntries()).find((row) => row.id === id)?.title;
  }, journalStamp.id);
  check("the newer journal title stays after the refused save", journalTitle === "Shared note A", journalTitle);

  const shoppingStamp = await first.evaluate(async () => {
    const shopping = await import("/src/shopping/lists.js");
    const list = await shopping.createList("list:shared", { name: "Shared list" });
    await shopping.addItem("item:shared", { listId: list.id, name: "Shared item", quantity: "1" });
    const item = (await (await import("/src/health/records.js")).all("shopping_items")).find((row) => row.id === "item:shared");
    return { list, item };
  });
  await first.evaluate(async (loaded) => {
    const shopping = await import("/src/shopping/lists.js");
    await shopping.renameList(loaded.list.id, "Shared list A", loaded.list);
    await shopping.updateItem(loaded.item.id, { name: "Shared item A" }, loaded.item);
  }, shoppingStamp);
  const staleShop = await second.evaluate(async (loaded) => {
    const shopping = await import("/src/shopping/lists.js");
    const messages = [];
    try { await shopping.renameList(loaded.list.id, "Shared list B", loaded.list); messages.push("list saved"); }
    catch (error) { messages.push(error.message); }
    try { await shopping.updateItem(loaded.item.id, { name: "Shared item B" }, loaded.item); messages.push("item saved"); }
    catch (error) { messages.push(error.message); }
    return messages.join(" | ");
  }, shoppingStamp);
  check("a stale shopping list and item save from the other tab are refused", /another tab/i.test(staleShop) && (staleShop.match(/another tab/gi) || []).length === 2, staleShop);
  const shopNow = await first.evaluate(async () => {
    const records = await import("/src/health/records.js");
    return {
      list: (await records.all("shopping_lists")).find((row) => row.id === "list:shared")?.name,
      item: (await records.all("shopping_items")).find((row) => row.id === "item:shared")?.name
    };
  });
  check("the newer shopping names stay after the refused saves", shopNow.list === "Shared list A" && shopNow.item === "Shared item A", JSON.stringify(shopNow));

  const eventStamp = await first.evaluate(async () => {
    const events = await import("/src/calendar/events.js");
    return events.saveEvent("", { title: "Shared event", date: new Date().toLocaleDateString("en-CA"), kind: "personal", repeat: "none" });
  });
  await first.evaluate(async (event) => {
    const events = await import("/src/calendar/events.js");
    await events.saveEvent(event.id, { title: "Shared event A", date: event.date, kind: "personal", repeat: "none", updatedAt: event.updatedAt }, event);
  }, eventStamp);
  const staleEvent = await second.evaluate(async (event) => {
    const events = await import("/src/calendar/events.js");
    try {
      await events.saveEvent(event.id, { title: "Shared event B", date: event.date, kind: "personal", repeat: "none", updatedAt: event.updatedAt }, event);
      return "saved";
    } catch (error) {
      return error.message;
    }
  }, eventStamp);
  check("a stale event save from the other tab is refused", /another tab/i.test(staleEvent), staleEvent);

  const goalStamp = await first.evaluate(async () => {
    const goals = await import("/src/goals/personal.js");
    return goals.savePersonalGoal("goal:shared", { name: "Shared goal" });
  });
  await first.evaluate(async (goal) => {
    const goals = await import("/src/goals/personal.js");
    await goals.savePersonalGoal(goal.id, { name: "Shared goal A" }, goal);
  }, goalStamp);
  const staleGoal = await second.evaluate(async (goal) => {
    const goals = await import("/src/goals/personal.js");
    try {
      await goals.savePersonalGoal(goal.id, { name: "Shared goal B" }, goal);
      return "saved";
    } catch (error) {
      return error.message;
    }
  }, goalStamp);
  check("a stale personal goal save from the other tab is refused", /another tab/i.test(staleGoal), staleGoal);

  const milestoneStamp = await first.evaluate(async () => {
    const milestones = await import("/src/progress/milestones.js");
    return milestones.saveMilestone({ title: "Shared milestone" });
  });
  await first.evaluate(async (milestone) => {
    const milestones = await import("/src/progress/milestones.js");
    await milestones.saveMilestone({ title: "Shared milestone A" }, milestone);
  }, milestoneStamp);
  const staleMilestone = await second.evaluate(async (milestone) => {
    const milestones = await import("/src/progress/milestones.js");
    try {
      await milestones.saveMilestone({ title: "Shared milestone B" }, milestone);
      return "saved";
    } catch (error) {
      return error.message;
    }
  }, milestoneStamp);
  check("a stale milestone save from the other tab is refused", /another tab/i.test(staleMilestone), staleMilestone);

  const heldBeforeRestore = await second.evaluate(async () => {
    const tasks = await import("/src/tasks/tasks.js");
    const revision = await import("/src/core/db/revision.js");
    const task = (await tasks.listTasks()).find((row) => row.id === "task:shared");
    return { updatedAt: task.updatedAt, restoreId: await revision.readRestoreId() };
  });
  await first.evaluate(async () => {
    const backup = await import("/src/core/backup/backup.js");
    const built = await backup.buildBackup();
    await backup.restore(built.data);
  });
  const staleAfterRestore = await second.evaluate(async (held) => {
    const tasks = await import("/src/tasks/tasks.js");
    const revision = await import("/src/core/db/revision.js");
    try {
      await revision.withFormGuard(held.restoreId, () => tasks.updateTask("task:shared", { title: "Restored stale", updatedAt: held.updatedAt }));
      return "saved";
    } catch (error) {
      return error.message;
    }
  }, heldBeforeRestore);
  check("a form held open before restore cannot save over restored data", /restored/i.test(staleAfterRestore), staleAfterRestore);
  const restoredTitle = await first.evaluate(async () => {
    const tasks = await import("/src/tasks/tasks.js");
    return (await tasks.listTasks()).find((row) => row.id === "task:shared")?.title;
  });
  check("restore keeps the task title from the backup", restoredTitle === "Shared task A", restoredTitle);

  await first.goto(`${BASE}/index.html#/settings`);
  await second.goto(`${BASE}/index.html#/settings`);
  await first.waitForSelector("h1.view-title");
  await second.waitForSelector(".kpi-sub");
  await first.evaluate(async () => {
    const backup = await import("/src/core/backup/backup.js");
    await backup.exportBackup("two-tab-export");
  });
  const exportSeen = await second.getByText(/Last export/).waitFor({ timeout: 4000 }).then(() => true, () => false);
  check("an export in one tab updates the backup stamp in the other", exportSeen, await second.locator("[data-settings-section='backup']").innerText());

  await first.evaluate(async () => {
    const workouts = await import("/src/ui/views/workoutView.js");
    await workouts.startActiveSession({ id: "ws:shared", name: "Shared session", exercises: ["Squat"], sets: [], status: "active", startedAt: new Date().toISOString(), date: new Date().toLocaleDateString("en-CA") });
  });
  const secondStart = await second.evaluate(async () => {
    const workouts = await import("/src/ui/views/workoutView.js");
    try {
      await workouts.startActiveSession({ id: "ws:other", name: "Other session", exercises: ["Squat"], sets: [], status: "active", startedAt: new Date().toISOString(), date: new Date().toLocaleDateString("en-CA") });
      return "started";
    } catch (error) {
      return error.message;
    }
  });
  check("a second tab cannot start another workout while one is in progress", /already in progress/i.test(secondStart), secondStart);
  await Promise.all([
    first.evaluate(async () => {
      const workouts = await import("/src/ui/views/workoutView.js");
      await workouts.updateActiveSession("ws:shared", (fresh) => ({ ...fresh, sets: [...(fresh.sets || []), { exercise: "Squat", reps: "5", weight: "40" }] }));
    }),
    second.evaluate(async () => {
      const workouts = await import("/src/ui/views/workoutView.js");
      await workouts.updateActiveSession("ws:shared", (fresh) => ({ ...fresh, sets: [...(fresh.sets || []), { exercise: "Squat", reps: "6", weight: "42" }] }));
    })
  ]);
  const sets = await first.evaluate(async () => {
    const { all } = await import("/src/health/records.js");
    return (await all("workout_sessions")).find((row) => row.id === "ws:shared")?.sets || [];
  });
  check("two tabs recording workout sets keep both sets", sets.length === 2, JSON.stringify(sets));

  const planStamp = await first.evaluate(async () => {
    const plan = await import("/src/finance/plan.js");
    return plan.savePlanItem("income", "", { title: "Shared plan", amount: "20", cadence: "monthly" });
  });
  await first.evaluate(async (item) => {
    const plan = await import("/src/finance/plan.js");
    await plan.savePlanItem("income", item.id, { title: "Shared plan A", amount: "25", cadence: "monthly" }, item);
  }, planStamp);
  const stalePlan = await second.evaluate(async (item) => {
    const plan = await import("/src/finance/plan.js");
    try {
      await plan.savePlanItem("income", item.id, { title: "Shared plan B", amount: "30", cadence: "monthly" }, item);
      return "saved";
    } catch (error) {
      return error.message;
    }
  }, planStamp);
  check("a stale plan item edit from the other tab is refused", /another tab/i.test(stalePlan), stalePlan);

  const measureStamp = await first.evaluate(async () => {
    const measures = await import("/src/health/measures.js");
    return measures.saveMeasure("", { name: "Shared waist", value: "80", unit: "cm", date: new Date().toLocaleDateString("en-CA") });
  });
  await first.evaluate(async (row) => {
    const measures = await import("/src/health/measures.js");
    await measures.saveMeasure(row.id, { name: "Shared waist", value: "81", unit: "cm", date: row.date, createdAt: row.createdAt }, row);
  }, measureStamp);
  const staleMeasure = await second.evaluate(async (row) => {
    const measures = await import("/src/health/measures.js");
    try {
      await measures.saveMeasure(row.id, { name: "Shared waist", value: "82", unit: "cm", date: row.date, createdAt: row.createdAt }, row);
      return "saved";
    } catch (error) {
      return error.message;
    }
  }, measureStamp);
  check("a stale measurement edit from the other tab is refused", /another tab/i.test(staleMeasure), staleMeasure);

  await first.evaluate(async () => {
    const workouts = await import("/src/ui/views/workoutView.js");
    await workouts.updateActiveSession("ws:shared", (fresh) => ({ ...fresh, status: "completed", finishedAt: new Date().toISOString(), durationMin: 15 }));
  });
  const workoutStamp = await first.evaluate(async () => {
    const { all } = await import("/src/health/records.js");
    return (await all("workout_sessions")).find((row) => row.id === "ws:shared");
  });
  await first.evaluate(async (session) => {
    const workouts = await import("/src/ui/views/workoutView.js");
    await workouts.correctCompletedSession(session.id, { name: "Shared session A", date: session.date, sets: session.sets }, session);
  }, workoutStamp);
  const staleWorkout = await second.evaluate(async (session) => {
    const workouts = await import("/src/ui/views/workoutView.js");
    try {
      await workouts.correctCompletedSession(session.id, { name: "Shared session B", date: session.date, sets: session.sets }, session);
      return "saved";
    } catch (error) {
      return error.message;
    }
  }, workoutStamp);
  check("a stale finished workout correction from the other tab is refused", /another tab/i.test(staleWorkout), staleWorkout);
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
