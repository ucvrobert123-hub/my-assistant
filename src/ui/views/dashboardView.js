import { h } from "./shared.js";
import { loadingSkeleton, errorCard, svgSparkline } from "../components/kit_signature.js";
import { goalTotal, available } from "../../finance/service.js";
import { monthInsights, changeSentence } from "../../finance/insights.js";
import { formatAmount, BASE_CURRENCY } from "../../finance/money.js";
import { totals } from "../../health/nutrition.js";
import { toast } from "../components/overlay.js";
import { greetingForHour, formatDate, todayIso } from "../../core/locale.js";
import { bindLive } from "../../core/live.js";
import { exportBackup } from "../../core/backup/backup.js";
import { askBackupPassword } from "../backupPrompt.js";
import { readStores } from "../../progress/store.js";
import { fromLegacy, isLegacyJournal, sortEntries } from "../../progress/journal.js";
import { recentAchievements } from "../../progress/reality.js";
import { milestoneTimeline } from "../../progress/milestones.js";
import { formatDay } from "../../progress/dates.js";
import { queueSearchOpen } from "../../search/pending.js";
import { setChildren } from "../progress/parts.js";
import { buildAgenda, briefLine } from "../../today/agenda.js";
import { agendaRow, signalRow } from "../components/agendaRow.js";
import { captureBox } from "../components/capture.js";
import { readPrefs, visibleSections, PREFS_EVENT } from "../../core/prefs.js";
import { eventsOn } from "../../calendar/events.js";

const STORES = [
  "accounts", "operations", "ledger_transactions", "categories", "budgets", "savings_goals", "savings_allocations",
  "meta", "meal_logs", "workout_sessions", "reminders", "tasks", "journal_entries", "habits", "habit_completions", "milestones"
];
const MAIN = new Set(["agenda", "week"]);

const panel = (title, link, ...children) => h("section", { className: "panel", "aria-label": title },
  h("div", { className: "panel__head" },
    h("h2", { className: "panel__title", textContent: title }),
    link ? h("a", { className: "panel__link", href: link[1], textContent: link[0] }) : null),
  ...children);

/** Compact Personal Progress snapshot. Each card opens its module; nothing is duplicated in full. */
function progressPanel(snapshot, overview, today) {
  const journal = snapshot.journal;
  const month = today.slice(0, 7);
  const milestones = milestoneTimeline(snapshot.milestones);
  const recent = recentAchievements(snapshot, today, 3);
  const hasAny = journal.length || snapshot.habits.length || snapshot.milestones.length;
  const card = (label, value, detail, href) => h("a", { className: "stat-card", href },
    h("span", { className: "kpi-sub", textContent: label }),
    h("strong", { className: "kpi-value", textContent: value }),
    h("span", { className: "kpi-sub", textContent: detail }));
  const dueDone = overview.dueToday.filter((d) => d.done).length;
  const nextMilestone = milestones.active.find((m) => m.targetDate) || milestones.active[0];
  const achievements = recentAchievements(snapshot, today, 99).length;
  return h("section", { className: "panel progress-panel", "data-space": "progress" },
    h("div", { className: "panel__head" },
      h("h2", { className: "panel__title", textContent: "Personal progress" }),
      h("a", { className: "panel__link", href: "#/reality", textContent: "Reality Check" })),
    hasAny ? null : h("p", { className: "kpi-sub", textContent: "Record achievements, habits, and milestones. This area then shows where you stand, using only your own records." }),
    h("div", { className: "stat-grid" },
      card("Habits today", overview.dueToday.length ? `${dueDone} of ${overview.dueToday.length}` : String(overview.weekly.length ? overview.weekly.reduce((n, w) => n + w.done, 0) : 0),
        overview.dueToday.length ? "scheduled habits completed" : overview.weekly.length ? "weekly sessions so far" : snapshot.habits.length ? "Nothing scheduled today" : "Create a habit", "#/habits"),
      card("Journal this month", String(journal.filter((e) => String(e.eventDate).startsWith(month) && e.eventDate <= today).length),
        journal[0] ? `Latest: ${journal[0].title}` : "Write the first entry", "#/progress"),
      card("Active milestones", String(milestones.active.length),
        nextMilestone ? `${nextMilestone.title}${nextMilestone.targetDate ? ` · ${formatDay(nextMilestone.targetDate)}` : ""}` : `${milestones.completed.length} completed`, "#/milestones"),
      card("Achievements", String(achievements), "in the last 90 days", "#/reality")),
    recent.length ? h("div", { className: "stack-xs" },
      h("p", { className: "section-heading", textContent: "Recent achievements" }),
      ...recent.map((r) => h("button", {
        type: "button", className: "link-row",
        onclick: () => { queueSearchOpen(r.kind, r.id); location.hash = r.kind === "milestone" ? "#/milestones" : "#/progress"; }
      }, h("span", { textContent: r.title }), h("span", { className: "kpi-sub", textContent: formatDay(r.date) })))) : null);
}

function agendaPanel(agenda, today) {
  const group = (title, items, render, extra = null) => items.length ? h("div", { className: "agenda-group" },
    h("div", { className: "agenda-group__title" }, h("p", { className: "section-heading", textContent: title }), extra),
    ...items.map(render)) : null;
  const total = agenda.overdue.length + agenda.today.length + agenda.habits.length + agenda.signals.length;
  return h("section", { className: "panel agenda-panel", "aria-label": "Needs attention", "data-space": "today" },
    h("div", { className: "panel__head" },
      h("h2", { className: "panel__title", textContent: "Needs attention" }),
      h("a", { className: "panel__link", href: "#/planning", textContent: "Open Plan" })),
    total ? h("div", { className: "agenda" },
      group("Overdue", agenda.overdue, (i) => agendaRow(i, today)),
      group("Today", agenda.today, (i) => agendaRow(i, today)),
      group("Habits", agenda.habits, (i) => agendaRow(i, today),
        agenda.counts.habitsDue ? h("span", { className: "kpi-sub", textContent: `${agenda.counts.habitsDone} of ${agenda.counts.habitsDue} done` }) : null),
      group("Heads-up", agenda.signals, signalRow))
      : h("div", { className: "empty-card" },
        h("strong", { className: "empty-card__title", textContent: "You are clear for today" }),
        h("p", { className: "kpi-sub", textContent: "Nothing is overdue or due today. Use quick capture to plan something, or look at the week ahead." })));
}

function weekPanel(agenda, today) {
  const byDate = new Map();
  for (const item of agenda.upcoming) byDate.set(item.date, [...(byDate.get(item.date) || []), item]);
  return panel("Next 7 days", ["Plan the week", "#/planning"],
    byDate.size
      ? h("div", { className: "agenda" }, ...[...byDate.entries()].map(([date, items]) => h("div", { className: "agenda-group" },
        h("p", { className: "section-heading", textContent: formatDay(date) }),
        ...items.map((i) => agendaRow(i, today, { showMove: false })))))
      : h("p", { className: "kpi-sub", textContent: "Nothing dated in the next 7 days." }));
}

function moneyPanel(data, insights) {
  const free = available(data, BASE_CURRENCY);
  const top = insights.categories.slice(0, 3);
  const max = top.reduce((m, c) => (c.amount > m ? c.amount : m), 0n) || 1n;
  return h("section", { className: "panel", "aria-label": "Money this month", "data-space": "money" },
    h("div", { className: "panel__head" },
      h("h2", { className: "panel__title", textContent: "Money this month" }),
      h("a", { className: "panel__link", href: "#/finance", textContent: "Open Money" })),
    h("div", { className: "inline" },
      h("strong", { className: "kpi-value", textContent: formatAmount(insights.spent, BASE_CURRENCY) }),
      h("span", { className: "kpi-sub", textContent: "spent so far" })),
    h("p", { className: "kpi-sub", textContent: changeSentence(insights) }),
    top.length ? h("div", { className: "bars" }, ...top.map((c) => h("div", { className: "bar" },
      h("span", { className: "bar__label", textContent: c.name }),
      h("span", { className: "bar__value", textContent: formatAmount(c.amount, BASE_CURRENCY) }),
      h("span", { className: "bar__track" }, h("span", { className: "bar__fill", style: `width:${Math.max(2, Number((c.amount * 100n) / max))}%` }))))) : null,
    h("p", { className: "kpi-sub", textContent: `Available, not set aside: ${formatAmount(free, BASE_CURRENCY)}` }));
}

function healthPanel(data, today) {
  const meals = data.meal_logs.filter((l) => l.date === today);
  const t = totals(meals);
  const weights = data.meta.filter((m) => m.id.startsWith("weight:")).sort((a, b) => a.date.localeCompare(b.date));
  const workouts = data.workout_sessions.filter((s) => s.status === "completed" && s.date === today).length;
  return h("section", { className: "panel", "aria-label": "Health today", "data-space": "health" },
    h("div", { className: "panel__head" },
      h("h2", { className: "panel__title", textContent: "Health today" }),
      h("a", { className: "panel__link", href: "#/health", textContent: "Open Health" })),
    h("div", { className: "stat-grid" },
      h("div", { className: "stat-card" }, h("span", { className: "kpi-sub", textContent: "Eaten" }), h("strong", { className: "kpi-value", textContent: `${Math.round(t.kcal.value / 100)} kcal` }), h("span", { className: "kpi-sub", textContent: `${Math.round(t.protein.value / 100)} g protein · ${meals.length} foods` })),
      h("div", { className: "stat-card" }, h("span", { className: "kpi-sub", textContent: "Weight" }), h("strong", { className: "kpi-value", textContent: weights.length ? `${weights.at(-1).kg} kg` : "—" }), h("span", { className: "kpi-sub", textContent: weights.length ? formatDay(weights.at(-1).date) : "No weight yet" })),
      h("div", { className: "stat-card" }, h("span", { className: "kpi-sub", textContent: "Workouts" }), h("strong", { className: "kpi-value", textContent: String(workouts) }), h("span", { className: "kpi-sub", textContent: "completed today" }))),
    weights.length > 1 ? svgSparkline(weights.slice(-30).map((w) => w.kg), { stroke: "var(--domain)", height: 48 }) : null);
}

function goalsPanel(data) {
  const personal = data.meta.filter((m) => m.id.startsWith("goal:") && m.status !== "completed")
    .sort((a, b) => (a.deadline || "9999").localeCompare(b.deadline || "9999")).slice(0, 3);
  const savings = data.savings_goals.filter((g) => !g.archived && g.targetMinor).slice(0, 3);
  if (!personal.length && !savings.length) {
    return panel("Goals", ["Open Goals", "#/goals"], h("p", { className: "kpi-sub", textContent: "No active goals. Add one in Goals to keep it in view here." }));
  }
  return h("section", { className: "panel", "aria-label": "Goals", "data-space": "progress" },
    h("div", { className: "panel__head" }, h("h2", { className: "panel__title", textContent: "Goals" }), h("a", { className: "panel__link", href: "#/goals", textContent: "Open Goals" })),
    h("div", { className: "bars" },
      ...personal.map((g) => h("div", { className: "bar" },
        h("span", { className: "bar__label", textContent: g.name }),
        h("span", { className: "bar__value", textContent: g.deadline ? `by ${formatDay(g.deadline)}` : "No deadline" }))),
      ...savings.map((g) => {
        const cur = goalTotal(data.savings_allocations, g.id);
        const pct = Math.min(100, Number((cur * 100n) / BigInt(g.targetMinor)));
        return h("div", { className: "bar", "data-space": "money" },
          h("span", { className: "bar__label", textContent: g.name }),
          h("span", { className: "bar__value", textContent: `${formatAmount(cur, g.currency)} of ${formatAmount(g.targetMinor, g.currency)}` }),
          h("span", { className: "bar__track" }, h("span", { className: "bar__fill", style: `width:${Math.max(2, pct)}%` })));
      })));
}

function backupPanel(lastBackup, backupAge, reload) {
  const due = backupAge == null || backupAge >= 7;
  return h("section", { className: `panel backup-strip${due ? " backup-strip--due" : ""}`, "aria-label": "Backup", "data-space": "system" },
    h("div", { className: "panel__head" },
      h("h2", { className: "panel__title", textContent: "Backup" }),
      h("a", { className: "panel__link", href: "#/settings", textContent: "Settings" })),
    h("p", { className: "kpi-sub", textContent: lastBackup?.exportedAt
      ? `Last export ${formatDay(lastBackup.exportedAt.slice(0, 10))}${due ? ". Export a fresh password-protected copy." : "."}`
      : "No backup recorded on this device yet. Export a password-protected copy so these records are not only in this browser." }),
    h("button", { type: "button", className: `btn${due ? " btn--primary" : ""}`, textContent: "Export backup", onclick: async () => {
      try {
        const password = await askBackupPassword({ title: "Protect this backup" });
        if (!password) return;
        await exportBackup(password);
        const { rememberBackupPassword } = await import("../../core/backup/session.js");
        rememberBackupPassword(password);
        toast("Backup download started.");
        await reload();
      } catch (e) { toast(e.message, "error"); }
    } }));
}

export const dashboardView = {
  id: "dashboard", label: "Today", title: "Today — My Assistant",
  render() {
    const brief = h("p", { className: "today-brief", textContent: " " });
    const dateLine = h("p", { className: "today-head__date" });
    const capture = captureBox();
    const body = h("div", { className: "stack" }, loadingSkeleton(4));
    let now = new Date();
    let today = todayIso(now);

    const loadAll = async () => {
      try {
        now = new Date();
        today = todayIso(now);
        dateLine.textContent = formatDate(now);
        const data = await readStores(STORES);
        const journal = sortEntries([...data.journal_entries, ...data.meta.filter(isLegacyJournal).map(fromLegacy)]);
        const insights = monthInsights(data, today);
        const lastBackup = data.meta.find((m) => m.id === "backup:last");
        const backupAge = lastBackup?.exportedAt ? Math.floor((Date.now() - Date.parse(lastBackup.exportedAt)) / 86400000) : null;
        const agenda = buildAgenda({
          today, time: now.toTimeString().slice(0, 5),
          tasks: data.tasks, reminders: data.reminders, habits: data.habits, completions: data.habit_completions,
          goals: data.meta.filter((m) => m.id.startsWith("goal:")), budgets: insights.budgets, backupAgeDays: backupAge
        });
        const todayEvents = eventsOn(data.meta.filter((row) => row.id.startsWith("event:") && !row.cancelled), today);
        brief.replaceChildren(h("strong", { textContent: `${greetingForHour(now.getHours())}, Robert. ` }), briefLine(agenda),
          todayEvents.length ? ` ${todayEvents.length} event${todayEvents.length === 1 ? "" : "s"} today.` : "");

        const sections = {
          agenda: () => agendaPanel(agenda, today),
          week: () => weekPanel(agenda, today),
          money: () => moneyPanel(data, insights),
          progress: () => progressPanel({ ...data, journal }, agenda.overview, today),
          health: () => healthPanel(data, today),
          goals: () => goalsPanel(data),
          backup: () => backupPanel(lastBackup, backupAge, loadAll)
        };
        const order = visibleSections(readPrefs());
        const main = h("div", { className: "today-col today-col--main" });
        const side = h("div", { className: "today-col today-col--side" });
        for (const id of order) {
          if (!sections[id]) continue;
          (MAIN.has(id) ? main : side).append(sections[id]());
        }
        const eventsPanel = todayEvents.length ? panel("Events today", ["Calendar", "#/calendar"],
          ...todayEvents.map((event) => h("p", { className: "kpi-sub", textContent: `${event.start || "Any time"} · ${event.title}` }))) : null;
        if (eventsPanel) main.append(eventsPanel);
        const grid = h("div", { className: "today-grid" }, main.childElementCount ? main : null, side.childElementCount ? side : null);
        // Redraws leave the capture box in place, so typing there keeps focus and text when data changes.
        if (order.includes("capture") && body.firstElementChild === capture) {
          while (capture.nextSibling) capture.nextSibling.remove();
          body.append(grid);
        } else setChildren(body, order.includes("capture") ? capture : null, grid);
      } catch (err) {
        body.replaceChildren(errorCard("Storage Error", err.message, loadAll));
      }
    };

    loadAll();
    const tick = setInterval(() => {
      const hour = new Date().getHours();
      if (hour !== now.getHours() || todayIso() !== today) loadAll();
    }, 60000);
    const onPrefs = () => loadAll();
    addEventListener(PREFS_EVENT, onPrefs);
    body.addEventListener("dashboard-stop", () => { clearInterval(tick); removeEventListener(PREFS_EVENT, onPrefs); });
    bindLive(body, loadAll);
    return h("section", { className: "view view--today", "data-space": "today" },
      h("header", { className: "view-header today-head" },
        h("div", { className: "stack-xs" },
          dateLine,
          h("h1", { className: "view-title", textContent: "Today" }),
          brief)),
      body);
  }
};
