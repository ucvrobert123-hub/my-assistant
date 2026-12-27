import { h, view } from "./shared.js";
import { heroCard, emptyState, loadingSkeleton, errorCard, svgIcon } from "../components/kit_signature.js";
import { load, balance, monthly, goalTotal, remaining } from "../../finance/service.js";
import { formatAmount, BASE_CURRENCY } from "../../finance/money.js";
import { loadFood, totals } from "../../health/nutrition.js";
import { all } from "../../health/records.js";
import { loadJournalData, events } from "../../journal/journal.js";
import { present } from "../components/presentation.js";
import { openOverlay } from "../components/overlay.js";
import { debtSlides, emergencyFundSlides, savingsSlides, budgetSlides } from "./financeSlides.js";
import { weightJourneySlides, nutritionSlides, fitnessSlides } from "./healthSlides.js";

function greetingForHour(hour) {
  if (hour < 12) return "Good morning";
  if (hour < 18) return "Good afternoon";
  return "Good evening";
}

export const dashboardView = {
  id: "dashboard", label: "Dashboard", title: "Dashboard — My Assistant",
  render() {
    const body = h("div", { className: "stack" }, loadingSkeleton(4));
    const now = new Date();
    const today = now.toLocaleDateString("en-CA");
    const month = today.slice(0, 7);
    const dateLabel = now.toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long", year: "numeric" });

    const loadAll = async () => {
      try {
        const [fin, food, meta, sessions, programs, jData] = await Promise.all([
          load(), loadFood(), all("meta"), all("workout_sessions"), all("workout_programs"), loadJournalData()
        ]);
        const eurAccounts = fin.accounts.filter((a) => a.currency === BASE_CURRENCY);
        const totalBalance = eurAccounts.reduce((s, a) => s + balance(fin.ledger_transactions, a.id), 0n);
        const mFlow = monthly(fin, month, BASE_CURRENCY);
        const dayTotals = totals(food.meal_logs.filter((l) => l.date === today));
        const kcal = Math.round(dayTotals.kcal.value / 100);
        const protein = Math.round(dayTotals.protein.value / 100);
        const doneSessions = sessions.filter((s) => s.status === "completed");
        const weights = meta.filter((m) => m.id.startsWith("weight:")).sort((a, b) => a.date.localeCompare(b.date));
        const profile = meta.find((m) => m.id === "profile");
        const targets = meta.find((m) => m.id === "nutrition_targets");
        const goals = fin.savings_goals.filter((g) => g.currency === BASE_CURRENCY);
        const totalSaved = goals.reduce((s, g) => s + goalTotal(fin.savings_allocations, g.id), 0n);
        const debts = fin.debts.filter((d) => d.currency === BASE_CURRENCY);
        const totalDebtRem = debts.reduce((s, d) => s + remaining(fin.debt_entries, d.id), 0n);
        const recentEvents = events(jData).sort((a, b) => b.date.localeCompare(a.date)).slice(0, 6);

        const hero = heroCard({
          eyebrow: `${greetingForHour(now.getHours())} · ${dateLabel}`,
          title: "Personal Command Center",
          value: eurAccounts.length ? formatAmount(totalBalance, BASE_CURRENCY) : "No EUR balance yet",
          subtitle: eurAccounts.length
            ? `Net monthly flow (${month}): ${formatAmount(mFlow.flow, BASE_CURRENCY)} across ${eurAccounts.length} accounts.`
            : "Add your first EUR account in Finance to activate live treasury tracking.",
          meta: [
            ["Savings", formatAmount(totalSaved, BASE_CURRENCY)],
            ["Debt left", formatAmount(totalDebtRem, BASE_CURRENCY)],
            ["Calories today", `${kcal} kcal`],
            ["Workouts", String(doneSessions.length)]
          ],
          actions: [
            h("button", { type: "button", className: "btn btn--primary", textContent: "Financial Briefing", onclick: () => present("Financial Briefing", [...savingsSlides(fin), ...budgetSlides(fin, month)]) }),
            h("a", { className: "ghost-link", href: "#/finance", textContent: "Open Finance" }),
            h("a", { className: "ghost-link", href: "#/health", textContent: "Open Health" })
          ]
        });

        const bento = h("div", { className: "bento-grid bento-grid--command" },
          h("button", {
            type: "button", className: "panel panel--interactive panel--span-2",
            onclick: () => present("Debts & Emergency Fund", [...emergencyFundSlides(fin), ...debtSlides(fin)])
          },
            h("div", { className: "row" }, h("span", { className: "section-heading", textContent: "Treasury & Obligations" }), h("span", { className: "badge-domain", textContent: "Slides" })),
            h("div", { className: "kpi-value", textContent: formatAmount(mFlow.flow, BASE_CURRENCY) }),
            h("p", { className: "kpi-sub", textContent: `Income ${formatAmount(mFlow.income, BASE_CURRENCY)} · Expenses ${formatAmount(mFlow.expense, BASE_CURRENCY)}` })
          ),
          h("button", {
            type: "button", className: "panel panel--interactive",
            onclick: () => present("Nutrition Today", nutritionSlides(food.meal_logs, targets, today))
          },
            h("span", { className: "section-heading", textContent: "Nutrition Today" }),
            h("div", { className: "kpi-value", textContent: `${kcal} kcal` }),
            h("p", { className: "kpi-sub", textContent: `Protein ${protein} g · ${food.meal_logs.filter((l) => l.date === today).length} entries` })
          ),
          h("button", {
            type: "button", className: "panel panel--interactive",
            onclick: () => present("Weight Journey", weightJourneySlides(profile, weights))
          },
            h("span", { className: "section-heading", textContent: "Weight" }),
            h("div", { className: "kpi-value", textContent: weights.length ? `${weights.at(-1).kg} kg` : "—" }),
            h("p", { className: "kpi-sub", textContent: weights.length ? `Recorded ${weights.at(-1).date}` : "No weight logs yet" })
          ),
          h("button", {
            type: "button", className: "panel panel--interactive",
            onclick: () => present("Fitness Overview", fitnessSlides(programs, sessions))
          },
            h("span", { className: "section-heading", textContent: "Fitness" }),
            h("div", { className: "kpi-value", textContent: String(doneSessions.length) }),
            h("p", { className: "kpi-sub", textContent: `${programs.length} programs configured` })
          )
        );

        const quickActions = h("section", { className: "panel" },
          h("h2", { className: "section-heading", textContent: "Quick Destinations" }),
          h("div", { className: "shortcut-grid" },
            ...[
              ["Goal Center", "#/goals", "target"],
              ["Weekly Review", "#/review", "spark"],
              ["Life Timeline", "#/journal", "timeline"],
              ["Activity Calendar", "#/calendar", "calendar"]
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
                  h("p", { textContent: ev.detail || "No additional notes." })
                ))
              },
                h("div", { className: "timeline-item__meta" }, h("span", { className: "badge-domain", textContent: ev.domain }), h("span", { textContent: ev.date })),
                h("strong", { textContent: ev.title })
              )))
            : emptyState({ title: "No recent activity", description: "Transactions, meals, workouts, and goals appear here automatically.", actionLabel: "Open Timeline", onAction: () => { location.hash = "#/journal"; } })
        );

        body.replaceChildren(hero, bento, quickActions, activityCard);
      } catch (err) {
        body.replaceChildren(errorCard("Storage Error", err.message, loadAll));
      }
    };

    loadAll();
    return view("Dashboard", body);
  }
};
