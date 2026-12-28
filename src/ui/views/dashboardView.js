import { h, view } from "./shared.js";
import { heroCard, emptyState, loadingSkeleton, errorCard, svgIcon, svgSparkline } from "../components/kit_signature.js";
import { load, between, goalTotal, activeAccounts } from "../../finance/service.js";
import { formatAmount, BASE_CURRENCY } from "../../finance/money.js";
import { loadFood, totals } from "../../health/nutrition.js";
import { all } from "../../health/records.js";
import { openMenu, toast } from "../components/overlay.js";
import { greetingForHour, formatDate, todayIso } from "../../core/locale.js";
import { listReminders, dueState } from "../../reminders/reminders.js";
import { listTasks } from "../../tasks/tasks.js";
import { ensureDefaultList } from "../../shopping/lists.js";
import { bindLive } from "../../core/live.js";
import { buildDailyPlan } from "../../planning/daily.js";
import { exportBackup } from "../../core/backup/backup.js";
import { askBackupPassword } from "../backupPrompt.js";
import { readStores } from "../../progress/store.js";
import { fromLegacy, isLegacyJournal, sortEntries } from "../../progress/journal.js";
import { todayOverview } from "../../progress/consistency.js";
import { buildRealityCheck } from "../../progress/reality.js";
import { milestoneTimeline } from "../../progress/milestones.js";
import { formatDay as formatShortDay } from "../../progress/dates.js";
import { queueSearchOpen } from "../../search/pending.js";
import { setChildren } from "../progress/parts.js";

/** Compact Personal Progress snapshot. Each card opens its module; nothing is duplicated in full. */
function progressPanel(snapshot, today) {
  const journal = snapshot.journal;
  const month = today.slice(0, 7);
  const habits = todayOverview(snapshot.habits, snapshot.habit_completions, today);
  const milestones = milestoneTimeline(snapshot.milestones);
  const report = buildRealityCheck(snapshot, today);
  const firstObservation = report.areas.flatMap((a) => a.observations)[0];
  const hasAny = journal.length || snapshot.habits.length || snapshot.milestones.length;
  const card = (label, value, detail, href) => h("a", { className: "stat-card", href },
    h("span", { className: "kpi-sub", textContent: label }),
    h("strong", { className: "kpi-value", textContent: value }),
    h("span", { className: "kpi-sub", textContent: detail }));
  const dueDone = habits.dueToday.filter((d) => d.done).length;
  const nextMilestone = milestones.active.find((m) => m.targetDate) || milestones.active[0];
  return h("section", { className: "panel progress-panel" },
    h("div", { className: "row" },
      h("h2", { className: "section-heading", textContent: "Personal progress" }),
      h("a", { className: "ghost-link", href: "#/reality", textContent: "Reality Check" })),
    hasAny ? null : h("p", { className: "kpi-sub", textContent: "Record achievements, habits, and milestones. This area then shows where you stand, using only your own records." }),
    h("div", { className: "stat-grid" },
      card("Habits today", habits.dueToday.length ? `${dueDone} of ${habits.dueToday.length}` : String(habits.weekly.length ? habits.weekly.reduce((n, w) => n + w.done, 0) : 0),
        habits.dueToday.length ? "scheduled habits completed" : habits.weekly.length ? "weekly sessions so far" : snapshot.habits.length ? "Nothing scheduled today" : "Create a habit", "#/habits"),
      card("Journal this month", String(journal.filter((e) => String(e.eventDate).startsWith(month) && e.eventDate <= today).length),
        journal[0] ? `Latest: ${journal[0].title}` : "Write the first entry", "#/progress"),
      card("Active milestones", String(milestones.active.length),
        nextMilestone ? `${nextMilestone.title}${nextMilestone.targetDate ? ` · ${formatShortDay(nextMilestone.targetDate)}` : ""}` : `${milestones.completed.length} completed`, "#/milestones"),
      card("Areas with records", String(report.areas.length), firstObservation ? firstObservation.text : "Areas appear once records exist", "#/reality")),
    report.recent.length ? h("div", { className: "stack-xs" },
      h("p", { className: "section-heading", textContent: "Recent achievements" }),
      ...report.recent.slice(0, 3).map((r) => h("button", {
        type: "button", className: "link-row",
        onclick: () => { queueSearchOpen(r.kind, r.id); location.hash = r.kind === "milestone" ? "#/milestones" : "#/progress"; }
      }, h("span", { textContent: r.title }), h("span", { className: "kpi-sub", textContent: formatShortDay(r.date) })))) : null);
}

async function exportProtectedBackup() {
  const password = await askBackupPassword({ title: "Protect this backup" });
  if (!password) return false;
  await exportBackup(password);
  return true;
}

function todayExpenses(fin, today) {
  const reversed = new Set(fin.operations.filter((op) => op.reversesOperationId).map((op) => op.reversesOperationId));
  return fin.operations
    .filter((op) => op.type === "expense" && op.occurredOn === today && !reversed.has(op.id))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

function expenseAmount(fin, op) {
  const rows = fin.ledger_transactions.filter((row) => row.operationId === op.id);
  const total = rows.reduce((sum, row) => sum + BigInt(row.amountMinor), 0n);
  return formatAmount(total < 0n ? -total : total, rows[0]?.currency || BASE_CURRENCY);
}

export const dashboardView = {
  id: "dashboard", label: "Dashboard", title: "Dashboard — My Assistant",
  render() {
    const body = h("div", { className: "stack" }, loadingSkeleton(4));
    let now = new Date();
    let today = todayIso(now);
    let dateLabel = formatDate(now);

    const loadAll = async () => {
      try {
        now = new Date();
        today = todayIso(now);
        dateLabel = formatDate(now);
        await ensureDefaultList();
        const [fin, food, meta, sessions, reminders, tasks, shopItems, progress] = await Promise.all([
          load(), loadFood(), all("meta"), all("workout_sessions"), listReminders(), listTasks(), all("shopping_items"),
          readStores(["journal_entries", "habits", "habit_completions", "milestones"])
        ]);
        const accounts = activeAccounts(fin.accounts).filter((a) => a.currency === BASE_CURRENCY);
        const dayFlow = between(fin, today, today, BASE_CURRENCY);
        const meals = food.meal_logs.filter((l) => l.date === today);
        const dayTotals = totals(meals);
        const kcal = Math.round(dayTotals.kcal.value / 100);
        const protein = Math.round(dayTotals.protein.value / 100);
        const weights = meta.filter((m) => m.id.startsWith("weight:")).sort((a, b) => a.date.localeCompare(b.date));
        const savingsGoals = fin.savings_goals.filter((g) => !g.archived);
        const personalGoals = meta.filter((m) => m.id.startsWith("goal:") && m.status !== "completed");
        const spends = todayExpenses(fin, today);
        const dueReminders = reminders.filter((r) => !r.completed && ["overdue", "due", "today"].includes(dueState(r, today)));
        const openTasks = tasks.filter((t) => !t.completed);
        const openShop = shopItems.filter((i) => !i.purchased && !i.linkedTransactionId);
        const plan = await buildDailyPlan(today);
        const doneToday = sessions.filter((s) => s.status === "completed" && s.date === today);

        const hero = heroCard({
          eyebrow: `${greetingForHour(now.getHours())} · ${dateLabel}`,
          title: "Today",
          value: formatAmount(dayFlow.expense, BASE_CURRENCY),
          subtitle: accounts.length
            ? `Spent today · ${meals.length} foods logged · ${kcal} kcal`
            : "Add a EUR account in Finance to start tracking spending.",
          meta: [
            ["Weight", weights.length ? `${weights.at(-1).kg} kg` : "—"],
            ["Protein today", `${protein} g`],
            ["Open tasks", String(openTasks.length)],
            ["Active goals", String(personalGoals.length + savingsGoals.length)]
          ],
          actions: [
            h("button", { type: "button", className: "btn btn--primary", textContent: "Quick actions", onclick: () => openMenu("Quick actions", [
              ["Log food", () => { location.hash = "#/health"; }],
              ["Add expense", () => { location.hash = "#/finance"; }],
              ["Add task", () => { location.hash = "#/planning"; }],
              ["Write journal", () => { location.hash = "#/progress"; }],
              ["Record habits", () => { location.hash = "#/habits"; }],
              ["Add reminder", () => { location.hash = "#/reminders"; }],
              ["Open shopping", () => { location.hash = "#/shopping"; }]
            ]) }),
            h("a", { className: "ghost-link", href: "#/finance", textContent: "Open Finance" }),
            h("a", { className: "ghost-link", href: "#/health", textContent: "Open Health" })
          ]
        });

        const goalsCard = h("section", { className: "panel" },
          h("div", { className: "row" },
            h("h2", { className: "section-heading", textContent: "Goals" }),
            h("a", { className: "ghost-link", href: "#/goals", textContent: "Open Goal Center" })
          ),
          personalGoals.length || savingsGoals.length
            ? h("div", { className: "stack" },
              ...personalGoals.map((g) => h("a", { className: "stat-card", href: "#/goals" },
                h("div", { className: "row" }, h("strong", { textContent: g.name }), h("span", { className: "status-pill", textContent: g.status || "active" })),
                h("span", { className: "kpi-sub", textContent: [g.category, g.target && `${g.target} ${g.unit || ""}`.trim(), g.deadline && `Deadline ${g.deadline}`].filter(Boolean).join(" · ") })
              )),
              ...savingsGoals.map((g) => {
                const cur = goalTotal(fin.savings_allocations, g.id);
                const pct = g.targetMinor ? Math.min(100, Number((cur * 100n) / BigInt(g.targetMinor))) : 0;
                return h("a", { className: "stat-card", href: "#/finance" },
                  h("div", { className: "row" }, h("strong", { textContent: g.name }), h("span", { className: "kpi-sub", textContent: g.kind })),
                  h("span", { className: "kpi-value", textContent: formatAmount(cur, g.currency) }),
                  h("span", { className: "kpi-sub", textContent: g.targetMinor ? `${formatAmount(g.targetMinor, g.currency)} target · ${pct}%` : "No target set" }),
                  g.targetMinor ? h("progress", { max: 100, value: pct }) : h("span")
                );
              }))
            : emptyState({ title: "No goals yet", description: "Create a personal or savings goal to keep it in view every day.", actionLabel: "Open Goal Center", onAction: () => { location.hash = "#/goals"; } })
        );

        const foodCard = h("a", { className: "panel", href: "#/health" },
          h("h2", { className: "section-heading", textContent: "Eaten today" }),
          h("div", { className: "stat-grid" },
            h("div", { className: "stat-card" }, h("span", { className: "kpi-sub", textContent: "Calories" }), h("strong", { className: "kpi-value", textContent: `${kcal} kcal` }), h("span", { className: "kpi-sub", textContent: `${meals.length} entries` })),
            h("div", { className: "stat-card" }, h("span", { className: "kpi-sub", textContent: "Protein" }), h("strong", { className: "kpi-value", textContent: `${protein} g` }), h("span", { className: "kpi-sub", textContent: weights.length ? `Weight ${weights.at(-1).kg} kg` : "No weight logged" }))
          ),
          meals.length
            ? h("div", { className: "stack" }, ...meals.slice(0, 8).map((meal) =>
              h("p", { textContent: `${meal.meal}: ${meal.name}, ${meal.quantity / 100} g` })
            ))
            : h("p", { className: "kpi-sub", textContent: "Nothing logged yet today." })
        );

        const spendCard = h("section", { className: "panel" },
          h("div", { className: "row" },
            h("h2", { className: "section-heading", textContent: "Spendings today" }),
            h("a", { className: "ghost-link", href: "#/finance", textContent: "Open Finance" })
          ),
          h("p", { className: "kpi-value", textContent: formatAmount(dayFlow.expense, BASE_CURRENCY) }),
          spends.length
            ? h("div", { className: "stack" }, ...spends.slice(0, 8).map((op) =>
              h("div", { className: "row" },
                h("span", { textContent: op.description || "Expense" }),
                h("strong", { textContent: expenseAmount(fin, op) })
              )
            ))
            : h("p", { className: "kpi-sub", textContent: "No spending recorded today." })
        );

        const planCard = h("section", { className: "panel" },
          h("h2", { className: "section-heading", textContent: "Due today" }),
          h("p", { className: "kpi-sub", textContent: plan.summary.join(" · ") }),
          h("div", { className: "stat-grid" },
            h("a", { className: "stat-card", href: "#/reminders" }, h("span", { className: "kpi-sub", textContent: "Reminders due" }), h("strong", { className: "kpi-value", textContent: String(dueReminders.length) }), h("span", { className: "kpi-sub", textContent: dueReminders[0]?.title || "None due" })),
            h("a", { className: "stat-card", href: "#/planning" }, h("span", { className: "kpi-sub", textContent: "Open tasks" }), h("strong", { className: "kpi-value", textContent: String(openTasks.length) }), h("span", { className: "kpi-sub", textContent: openTasks[0]?.title || "No open tasks" })),
            h("a", { className: "stat-card", href: "#/shopping" }, h("span", { className: "kpi-sub", textContent: "Shopping remaining" }), h("strong", { className: "kpi-value", textContent: String(openShop.length) }), h("span", { className: "kpi-sub", textContent: openShop[0]?.name || "List is clear" }))
          )
        );

        const lastBackup = meta.find((m) => m.id === "backup:last");
        const backupAge = lastBackup?.exportedAt ? Math.floor((Date.now() - Date.parse(lastBackup.exportedAt)) / 86400000) : null;
        const backupCard = h("section", { className: `panel backup-strip${backupAge == null || backupAge >= 7 ? " backup-strip--due" : ""}` },
          h("div", { className: "row" },
            h("div", { className: "stack-xs" },
              h("h2", { className: "section-heading", textContent: "Backup" }),
              h("p", { textContent: lastBackup?.exportedAt ? `Last export ${lastBackup.exportedAt.slice(0, 10)}` : "No backup recorded on this device yet." }),
              h("p", { className: "kpi-sub", textContent: backupAge == null || backupAge >= 7 ? "Export a password-protected copy so these records are not only in this browser." : "A recent backup is stored on this device." })
            ),
            h("button", { type: "button", className: "btn btn--primary", textContent: "Export backup", onclick: async () => {
              try {
                if (!(await exportProtectedBackup())) return;
                toast("Backup download started.");
                await loadAll();
              } catch (e) { toast(e.message, "error"); }
            } })
          )
        );

        const shortcuts = h("section", { className: "panel" },
          h("h2", { className: "section-heading", textContent: "Go to" }),
          h("div", { className: "shortcut-grid" },
            ...[
              ["Shopping", "#/shopping", "spark"],
              ["Planning", "#/planning", "target"],
              ["Reminders", "#/reminders", "calendar"],
              ["Journal", "#/progress", "timeline"],
              ["Consistency", "#/habits", "calendar"]
            ].map(([label, href, icon]) => h("a", { className: "ghost-link", href }, svgIcon(icon, "nav-link__icon"), h("span", { textContent: label })))
          )
        );

        const healthCard = h("a", { className: "panel", href: "#/health" },
          h("h2", { className: "section-heading", textContent: "Health" }),
          h("div", { className: "stat-grid" },
            h("div", { className: "stat-card" }, h("span", { className: "kpi-sub", textContent: "Latest weight" }), h("strong", { className: "kpi-value", textContent: weights.length ? `${weights.at(-1).kg} kg` : "—" }), h("span", { className: "kpi-sub", textContent: weights.length ? weights.at(-1).date : "No weight logs yet" })),
            h("div", { className: "stat-card" }, h("span", { className: "kpi-sub", textContent: "Workouts today" }), h("strong", { className: "kpi-value", textContent: String(doneToday.length) }), h("span", { className: "kpi-sub", textContent: "Completed sessions" }))
          ),
          weights.length > 1 ? svgSparkline(weights.map((w) => w.kg)) : h("p", { className: "kpi-sub", textContent: weights.length ? "Add another measurement to draw the weight trend." : "Record a weight to start the journey." })
        );

        const progressCard = progressPanel({
          ...fin, ...progress, meta, workout_sessions: sessions,
          journal: sortEntries([...progress.journal_entries, ...meta.filter(isLegacyJournal).map(fromLegacy)])
        }, today);

        setChildren(body, hero, goalsCard, foodCard, spendCard, planCard, progressCard, healthCard, shortcuts, backupCard);
      } catch (err) {
        body.replaceChildren(errorCard("Storage Error", err.message, loadAll));
      }
    };

    loadAll();
    const tick = setInterval(() => {
      const hour = new Date().getHours();
      if (hour !== now.getHours() || todayIso() !== today) loadAll();
    }, 60000);
    body.addEventListener("dashboard-stop", () => { clearInterval(tick); });
    bindLive(body, loadAll);
    return view("Dashboard", body);
  }
};
