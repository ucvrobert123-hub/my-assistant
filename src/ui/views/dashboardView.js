import { h, view } from "./shared.js";
import { heroCard, emptyState, loadingSkeleton, errorCard, svgIcon } from "../components/kit_signature.js";
import { load, balance, monthly, remaining, goalTotal } from "../../finance/service.js";
import { formatAmount, CURRENCIES } from "../../finance/money.js";
import { loadFood, totals } from "../../health/nutrition.js";
import { all } from "../../health/records.js";
import { loadJournalData, events } from "../../journal/journal.js";
import { present } from "../components/presentation.js";
import { openOverlay, openMenu } from "../components/overlay.js";
import { financeOverviewSlides } from "./financeSlides.js";
import { healthOverviewSlides } from "./healthSlides.js";
import { svgSparkline } from "../components/kit_signature.js";
import { greetingForHour, formatDate, todayIso } from "../../core/locale.js";
import { listReminders, dueState } from "../../reminders/reminders.js";
import { listTasks } from "../../tasks/tasks.js";
import { all as readStore } from "../../health/records.js";
import { ensureDefaultList } from "../../shopping/lists.js";
import { on } from "../../core/events.js";
import { buildDailyPlan } from "../../planning/daily.js";

function dailySlides({ fin, food, meta, sessions, programs, today }) {
  const weights = meta.filter((m) => m.id.startsWith("weight:")).sort((a, b) => a.date.localeCompare(b.date));
  const goals = meta.filter((m) => m.id.startsWith("goal:") && m.status !== "completed");
  const dayTotals = totals(food.meal_logs.filter((l) => l.date === today));
  const kcal = Math.round(dayTotals.kcal.value / 100);
  const doneToday = sessions.filter((s) => s.status === "completed" && s.date === today);
  const currencyRows = CURRENCIES.flatMap(([currency]) => {
    const accounts = fin.accounts.filter((a) => a.currency === currency);
    if (!accounts.length) return [];
    const total = accounts.reduce((s, a) => s + balance(fin.ledger_transactions, a.id), 0n);
    const flow = monthly(fin, today.slice(0, 7), currency);
    return [`${currency}: ${formatAmount(total, currency)} · month flow ${formatAmount(flow.flow, currency)}`];
  });
  return [
    { title: "Today", render: () => [h("p", { className: "figure", textContent: today }), h("p", { className: "kpi-sub", textContent: "A guided overview from your stored records." })] },
    { title: "Finance", render: () => currencyRows.length ? currencyRows.map((t) => h("p", { textContent: t })) : [h("p", { className: "empty-state", textContent: "No accounts yet." })] },
    { title: "Nutrition", render: () => [h("p", { className: "figure", textContent: `${kcal} kcal` }), h("p", { textContent: `${food.meal_logs.filter((l) => l.date === today).length} meals logged today.` })] },
    { title: "Weight", render: () => weights.length ? [h("p", { className: "figure", textContent: `${weights.at(-1).kg} kg` }), h("p", { textContent: `Recorded ${weights.at(-1).date}` })] : [h("p", { className: "empty-state", textContent: "No weight logs yet." })] },
    { title: "Activity", render: () => [h("p", { textContent: `${doneToday.length} workouts completed today.` }), h("p", { textContent: `${programs.length} programs configured.` })] },
    { title: "Goals", render: () => goals.length ? goals.map((g) => h("p", { textContent: `${g.name}${g.deadline ? ` · ${g.deadline}` : ""}` })) : [h("p", { className: "empty-state", textContent: "No active personal goals." })] },
    { title: "Next step", render: () => [h("p", { textContent: !fin.accounts.length ? "Add an account in Finance." : !weights.length ? "Record today's weight in Health." : "Review today's meals and any open goals." })] }
  ];
}

export const dashboardView = {
  id: "dashboard", label: "Dashboard", title: "Dashboard — My Assistant",
  render() {
    const body = h("div", { className: "stack" }, loadingSkeleton(4));
    let now = new Date();
    let today = todayIso(now);
    let month = today.slice(0, 7);
    let dateLabel = formatDate(now);

    const loadAll = async () => {
      try {
        now = new Date();
        today = todayIso(now);
        month = today.slice(0, 7);
        dateLabel = formatDate(now);
        await ensureDefaultList();
        const [fin, food, meta, sessions, programs, jData, reminders, tasks, shopItems] = await Promise.all([
          load(), loadFood(), all("meta"), all("workout_sessions"), all("workout_programs"), loadJournalData(), listReminders(), listTasks(), readStore("shopping_items")
        ]);
        const currencyTotals = CURRENCIES.map(([currency]) => {
          const accounts = fin.accounts.filter((a) => a.currency === currency);
          return { currency, accounts, total: accounts.reduce((s, a) => s + balance(fin.ledger_transactions, a.id), 0n), flow: monthly(fin, month, currency) };
        }).filter((row) => row.accounts.length);
        const primary = currencyTotals[0];
        const mFlow = primary?.flow || { income: 0n, expense: 0n, flow: 0n };
        const dayTotals = totals(food.meal_logs.filter((l) => l.date === today));
        const kcal = Math.round(dayTotals.kcal.value / 100);
        const protein = Math.round(dayTotals.protein.value / 100);
        const doneSessions = sessions.filter((s) => s.status === "completed");
        const weights = meta.filter((m) => m.id.startsWith("weight:")).sort((a, b) => a.date.localeCompare(b.date));
        const profile = meta.find((m) => m.id === "profile");
        const targets = meta.find((m) => m.id === "nutrition_targets");
        const goals = fin.savings_goals;
        const debts = fin.debts;
        const personalGoals = meta.filter((m) => m.id.startsWith("goal:"));
        const recentEvents = events(jData).sort((a, b) => b.date.localeCompare(a.date)).slice(0, 6);
        const openDaily = () => present("Daily overview", dailySlides({ fin, food, meta, sessions, programs, today }));

        const hero = heroCard({
          eyebrow: `${greetingForHour(now.getHours())} · ${dateLabel}`,
          title: "Personal Command Center",
          value: primary ? formatAmount(primary.total, primary.currency) : "No balance yet",
          subtitle: primary
            ? currencyTotals.map((row) => `${row.currency}: ${formatAmount(row.total, row.currency)} · flow ${formatAmount(row.flow.flow, row.currency)}`).join(" · ")
            : "Add a EUR or RON account in Finance to activate live treasury tracking.",
          meta: [
            ["Savings goals", String(goals.length)],
            ["Debts", String(debts.length)],
            ["Calories today", `${kcal} kcal`],
            ["Workouts", String(doneSessions.length)]
          ],
          actions: [
            h("button", { type: "button", className: "btn btn--primary", textContent: "Daily overview", onclick: openDaily }),
            h("button", { type: "button", className: "btn", textContent: "Quick actions", onclick: () => openMenu("Quick actions", [
              ["Daily overview", openDaily],
              ["Record weight", () => { location.hash = "#/health"; }],
              ["Add income or expense", () => { location.hash = "#/finance"; }],
              ["Write journal", () => { location.hash = "#/journal"; }],
              ["Open goals", () => { location.hash = "#/goals"; }],
              ["Add reminder", () => { location.hash = "#/reminders"; }],
              ["Open shopping", () => { location.hash = "#/shopping"; }],
              ["Open planning", () => { location.hash = "#/planning"; }]
            ]) }),
            h("button", { type: "button", className: "btn", textContent: "Financial Briefing", onclick: () => present("Financial Briefing", financeOverviewSlides(fin)) }),
            h("a", { className: "ghost-link", href: "#/finance", textContent: "Open Finance" }),
            h("a", { className: "ghost-link", href: "#/health", textContent: "Open Health" })
          ]
        });

        const bento = h("div", { className: "bento-grid bento-grid--command" },
          h("button", {
            type: "button", className: "panel panel--interactive panel--span-2",
            onclick: () => present("Financial Briefing", financeOverviewSlides(fin))
          },
            h("div", { className: "row" }, h("span", { className: "section-heading", textContent: "Treasury & Obligations" }), h("span", { className: "badge-domain", textContent: "Slides" })),
            h("div", { className: "kpi-value", textContent: primary ? formatAmount(mFlow.flow, primary.currency) : "—" }),
            h("p", { className: "kpi-sub", textContent: primary ? `Income ${formatAmount(mFlow.income, primary.currency)} · Expenses ${formatAmount(mFlow.expense, primary.currency)}` : "No accounts yet" })
          ),
          h("button", {
            type: "button", className: "panel panel--interactive",
            onclick: () => present("Health overview", healthOverviewSlides({ profile, weights, mealLogs: food.meal_logs, targets, programs, sessions, goals: personalGoals.filter((g) => ["health", "weight", "nutrition", "fitness"].includes(g.category)) }))
          },
            h("span", { className: "section-heading", textContent: "Nutrition Today" }),
            h("div", { className: "kpi-value", textContent: `${kcal} kcal` }),
            h("p", { className: "kpi-sub", textContent: `Protein ${protein} g · ${food.meal_logs.filter((l) => l.date === today).length} entries` })
          ),
          h("button", {
            type: "button", className: "panel panel--interactive",
            onclick: () => present("Weight Journey", healthOverviewSlides({ profile, weights, mealLogs: food.meal_logs, targets, programs, sessions, goals: personalGoals }).filter((s) => /Weight|profile|chart|Measurement|Change|Recent Log/i.test(s.title) || s.title.startsWith("1.") || s.title.startsWith("2.") || s.title.startsWith("3.") || s.title.startsWith("4.") || s.title.startsWith("5.")))
          },
            h("span", { className: "section-heading", textContent: "Weight" }),
            h("div", { className: "kpi-value", textContent: weights.length ? `${weights.at(-1).kg} kg` : "—" }),
            h("p", { className: "kpi-sub", textContent: weights.length ? `Recorded ${weights.at(-1).date}` : "No weight logs yet" })
          ),
          h("button", {
            type: "button", className: "panel panel--interactive",
            onclick: () => present("Health and Fitness", healthOverviewSlides({ profile, weights, mealLogs: food.meal_logs, targets, programs, sessions, goals: personalGoals }))
          },
            h("span", { className: "section-heading", textContent: "Fitness" }),
            h("div", { className: "kpi-value", textContent: String(doneSessions.length) }),
            h("p", { className: "kpi-sub", textContent: `${programs.length} programs configured` })
          )
        );

        const financeCards = h("section", { className: "stack" },
          h("h2", { className: "section-heading", textContent: "Financial overview" }),
          currencyTotals.length
            ? h("div", { className: "stat-grid" }, ...currencyTotals.flatMap((row) => {
              const debtLeft = fin.debts.filter((d) => d.currency === row.currency).reduce((s, d) => s + remaining(fin.debt_entries, d.id), 0n);
              const saved = fin.savings_allocations.filter((a) => a.currency === row.currency).reduce((s, a) => s + BigInt(a.amountMinor), 0n);
              const emergency = fin.savings_goals.filter((g) => g.currency === row.currency && (g.kind === "emergency" || /emergency|urgenta|urgență/i.test(g.name)))
                .reduce((s, g) => s + goalTotal(fin.savings_allocations, g.id), 0n);
              return [
                ["Available", formatAmount(row.total, row.currency), `${row.accounts.length} accounts`],
                ["Income", formatAmount(row.flow.income, row.currency), "This month"],
                ["Expenses", formatAmount(row.flow.expense, row.currency), "This month"],
                ["Debt", formatAmount(debtLeft, row.currency), "Remaining"],
                ["Savings", formatAmount(saved, row.currency), "Allocated"],
                ["Emergency fund", formatAmount(emergency, row.currency), emergency ? "Current balance" : "No emergency goal yet"]
              ].map(([label, value, detail]) => h("button", {
                type: "button", className: "stat-card panel--interactive",
                onclick: () => present("Financial Briefing", financeOverviewSlides(fin))
              }, h("span", { className: "section-heading", textContent: `${label} · ${row.currency}` }), h("strong", { className: "kpi-value", textContent: value }), h("span", { className: "kpi-sub", textContent: detail })));
            }))
            : emptyState({ title: "No accounts yet", description: "Add a EUR or RON account to activate live treasury tracking.", actionLabel: "Open Finance", onAction: () => { location.hash = "#/finance"; } })
        );

        const goalsCard = h("section", { className: "panel" },
          h("h2", { className: "section-heading", textContent: "Goals" }),
          personalGoals.length || goals.length
            ? h("div", { className: "stack" },
              ...personalGoals.slice(0, 4).map((g) => h("div", { className: `stat-card${g.status === "completed" ? " panel--complete" : ""}` },
                h("div", { className: "row" }, h("strong", { textContent: g.name }), h("span", { className: `status-pill${g.status === "completed" ? " status-pill--done" : ""}`, textContent: g.status || "active" })),
                h("span", { className: "kpi-sub", textContent: [g.category, g.target && `${g.target} ${g.unit || ""}`.trim(), g.deadline && `Deadline ${g.deadline}`].filter(Boolean).join(" · ") })
              )),
              ...goals.slice(0, 3).map((g) => {
                const cur = goalTotal(fin.savings_allocations, g.id);
                const pct = g.targetMinor ? Math.min(100, Number((cur * 100n) / BigInt(g.targetMinor))) : 0;
                return h("div", { className: "stat-card" },
                  h("div", { className: "row" }, h("strong", { textContent: g.name }), h("span", { className: "kpi-sub", textContent: g.kind })),
                  h("span", { className: "kpi-value", textContent: formatAmount(cur, g.currency) }),
                  h("span", { className: "kpi-sub", textContent: g.targetMinor ? `${formatAmount(g.targetMinor, g.currency)} target · ${pct}%` : "No target set" }),
                  g.targetMinor ? h("progress", { max: 100, value: pct }) : h("span")
                );
              }))
            : emptyState({ title: "No goals yet", description: "Create a personal or savings goal to track progress here.", actionLabel: "Open Goal Center", onAction: () => { location.hash = "#/goals"; } })
        );

        const healthCard = h("section", { className: "panel" },
          h("h2", { className: "section-heading", textContent: "Health overview" }),
          h("div", { className: "stat-grid" },
            h("div", { className: "stat-card" }, h("span", { className: "kpi-sub", textContent: "Latest weight" }), h("strong", { className: "kpi-value", textContent: weights.length ? `${weights.at(-1).kg} kg` : "—" }), h("span", { className: "kpi-sub", textContent: weights.length ? weights.at(-1).date : "No weight logs yet" })),
            h("div", { className: "stat-card" }, h("span", { className: "kpi-sub", textContent: "Calories today" }), h("strong", { className: "kpi-value", textContent: `${kcal} kcal` }), h("span", { className: "kpi-sub", textContent: `Protein ${protein} g` })),
            h("div", { className: "stat-card" }, h("span", { className: "kpi-sub", textContent: "Workouts" }), h("strong", { className: "kpi-value", textContent: String(doneSessions.length) }), h("span", { className: "kpi-sub", textContent: `${programs.length} programs` }))
          ),
          weights.length > 1 ? svgSparkline(weights.map((w) => w.kg)) : h("p", { className: "kpi-sub", textContent: weights.length ? "Add another measurement to draw the weight trend." : "Record a weight to start the journey." })
        );

        const dueReminders = reminders.filter((r) => !r.completed && ["overdue", "due", "today"].includes(dueState(r, today)));
        const openTasks = tasks.filter((t) => !t.completed);
        const openShop = shopItems.filter((i) => !i.purchased && !i.linkedTransactionId);
        const plan = await buildDailyPlan(today);
        const planCard = h("section", { className: "panel" },
          h("h2", { className: "section-heading", textContent: "Today" }),
          h("p", { className: "kpi-sub", textContent: plan.summary.join(" · ") }),
          h("div", { className: "stat-grid" },
            h("a", { className: "stat-card", href: "#/reminders" }, h("span", { className: "kpi-sub", textContent: "Reminders due" }), h("strong", { className: "kpi-value", textContent: String(dueReminders.length) }), h("span", { className: "kpi-sub", textContent: dueReminders[0]?.title || "None due" })),
            h("a", { className: "stat-card", href: "#/planning" }, h("span", { className: "kpi-sub", textContent: "Open tasks" }), h("strong", { className: "kpi-value", textContent: String(openTasks.length) }), h("span", { className: "kpi-sub", textContent: openTasks[0]?.title || "No open tasks" })),
            h("a", { className: "stat-card", href: "#/shopping" }, h("span", { className: "kpi-sub", textContent: "Shopping remaining" }), h("strong", { className: "kpi-value", textContent: String(openShop.length) }), h("span", { className: "kpi-sub", textContent: openShop[0]?.name || "List is clear" }))
          )
        );

        const quickActions = h("section", { className: "panel" },
          h("h2", { className: "section-heading", textContent: "Quick Destinations" }),
          h("div", { className: "shortcut-grid" },
            ...[
              ["Goal Center", "#/goals", "target"],
              ["Weekly Review", "#/review", "spark"],
              ["Life Timeline", "#/journal", "timeline"],
              ["Activity Calendar", "#/calendar", "calendar"],
              ["Reminders", "#/reminders", "calendar"],
              ["Shopping", "#/shopping", "spark"],
              ["Planning", "#/planning", "target"]
            ].map(([label, href, icon]) => h("a", { className: "ghost-link", href }, svgIcon(icon, "nav-link__icon"), h("span", { textContent: label })))
          )
        );

        const activityCard = h("section", { className: "panel" },
          h("h2", { className: "section-heading", textContent: "Recent Activity" }),
          recentEvents.length
            ? h("div", { className: "stack" }, ...recentEvents.map((ev) => h("button", {
                type: "button", className: "timeline-item",
                onclick: () => openOverlay(`${ev.domain} · ${ev.date}`, h("div", { className: "stack" },
                  h("h3", { className: "panel__title", textContent: ev.title }),
                  h("p", { textContent: ev.detail || "No additional notes." }),
                  h("a", { className: "ghost-link", href: ev.domain === "Finance" || ev.domain === "Shopping" ? "#/finance" : ev.domain === "Journal" ? "#/journal" : ev.domain === "Goals" ? "#/goals" : "#/health", textContent: "Open originating module" })
                ))
              },
                h("div", { className: "timeline-item__meta" }, h("span", { className: "badge-domain", textContent: ev.domain }), h("span", { textContent: ev.date })),
                h("strong", { textContent: ev.title })
              )))
            : emptyState({ title: "No recent activity", description: "Transactions, meals, workouts, and goals appear here automatically.", actionLabel: "Open Timeline", onAction: () => { location.hash = "#/journal"; } })
        );

        body.replaceChildren(hero, planCard, financeCards, bento, healthCard, goalsCard, quickActions, activityCard);
      } catch (err) {
        body.replaceChildren(errorCard("Storage Error", err.message, loadAll));
      }
    };

    loadAll();
    const tick = setInterval(() => {
      const hour = new Date().getHours();
      if (hour !== now.getHours() || todayIso() !== today) loadAll();
    }, 60000);
    let refreshTimer = 0;
    const stopEvents = on("*", (payload) => {
      if (String(payload.type || "").startsWith("notification.")) return;
      clearTimeout(refreshTimer);
      refreshTimer = setTimeout(() => { if (document.body.contains(body)) loadAll(); }, 80);
    });
    body.addEventListener("dashboard-stop", () => { clearInterval(tick); clearTimeout(refreshTimer); stopEvents(); });
    return view("Dashboard", body);
  }
};
