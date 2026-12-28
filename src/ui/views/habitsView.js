import { h, view } from "./shared.js";
import { confirmAction, openOverlay, toast } from "../components/overlay.js";
import { emptyState, loadingSkeleton, errorCard } from "../components/kit_signature.js";
import { bindLive } from "../../core/live.js";
import { bindSearchOpen, takeSearchOpen } from "../../search/pending.js";
import {
  FREQUENCIES, HABIT_CATEGORIES, HABIT_ICONS, HABIT_COLORS, iconGlyph, frequencyLabel,
  loadHabitData, saveHabit, setHabitStatus, recordCompletion, updateCompletion, undoCompletion, deleteHabit
} from "../../progress/habits.js";
import {
  summarize, streaks, weeklyOverview, weeklyTargetAchievement, monthlyOverview, heatmap, todayOverview,
  indexCompletions, isQuota, dayState, STATE_LABELS, formatRate
} from "../../progress/consistency.js";
import { addDays, addMonths, daysBetween, formatDay, formatMonth, formatRange, localToday, monthEnd, monthStart, weekday } from "../../progress/dates.js";
import { setChildren, field, textInput, dateInput, textArea, selectInput, checkboxGroup, sheetForm, statCard, barChart, rangePicker, metaLine } from "../progress/parts.js";

const WEEKDAY_NAMES = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const STATUS_TABS = [["active", "Active"], ["paused", "Paused"], ["archived", "Archived"]];

export function openHabitForm(existing = null, { onSaved } = {}) {
  const x = existing || {};
  const f = x.frequency || { type: "daily" };
  const name = textInput("name", x.name, { placeholder: "e.g. Reading", maxLength: 80 });
  const description = textArea("description", x.description, { placeholder: "Why it matters, optional", rows: 3 });
  const category = selectInput("category", HABIT_CATEGORIES, x.category || "other");
  const icon = selectInput("icon", HABIT_ICONS.map(([id, glyph]) => [id, `${glyph}  ${id}`]), x.icon || "spark");
  const color = selectInput("color", HABIT_COLORS, x.color || "accent");
  const frequency = selectInput("frequency", FREQUENCIES, f.type);
  const days = checkboxGroup("Days", WEEKDAY_NAMES.map((d, i) => [i, d]), f.days || [0, 2, 4]);
  const times = selectInput("times", [1, 2, 3, 4, 5, 6, 7].map((n) => [n, `${n}× per week`]), f.times || 3);
  const interval = selectInput("interval", [2, 3, 4, 5, 6, 7, 10, 14, 21, 30].map((n) => [n, `Every ${n} days`]), f.interval || 2);
  const startDate = dateInput("startDate", x.startDate || localToday());
  const endDate = dateInput("endDate", x.endDate || "");
  const weeklyTarget = selectInput("weeklyTarget", [["", "No separate weekly target"], ...[1, 2, 3, 4, 5, 6, 7].map((n) => [n, `${n} per week`])], x.weeklyTarget ?? "");
  const target = textInput("target", x.target ?? "", { inputMode: "decimal", placeholder: "Optional, e.g. 30" });
  const unit = textInput("unit", x.unit, { placeholder: "e.g. minutes, pages, km", maxLength: 20 });
  const allowMultiple = h("input", { type: "checkbox", name: "allowMultiple", checked: Boolean(x.allowMultiple) });
  const reminderTime = h("input", { type: "time", name: "reminderTime", className: "field", value: x.reminderTime || "" });
  const daysRow = days.element;
  const timesRow = field("Times per week", times);
  const intervalRow = field("Interval", interval);
  const sync = () => {
    daysRow.hidden = frequency.value !== "days";
    timesRow.hidden = frequency.value !== "times_per_week";
    intervalRow.hidden = frequency.value !== "interval";
  };
  frequency.onchange = sync;
  sync();
  return sheetForm(existing ? "Edit habit" : "New habit", [
    field("Name", name), field("Description", description),
    h("div", { className: "form-grid" }, field("Category", category), field("Icon", icon)),
    field("Colour", color),
    field("Frequency", frequency, existing ? "Changing the rhythm recalculates past statistics with the new schedule. Your records stay as they are." : ""), daysRow, timesRow, intervalRow,
    h("div", { className: "form-grid" }, field("Start date", startDate), field("End date, optional", endDate)),
    field("Weekly target", weeklyTarget, "Optional. Measured on completed Monday to Sunday weeks."),
    h("div", { className: "form-grid" }, field("Amount per session", target, "Below this amount a session counts as partly done."), field("Unit", unit)),
    h("label", { className: "check-chip" }, allowMultiple, h("span", { textContent: "Allow several entries on the same day" })),
    field("Reminder time, optional", reminderTime, "Uses in-app notifications on scheduled days. Not guaranteed while the app is closed.")
  ], () => saveHabit({
    name: name.value, description: description.value, category: category.value, icon: icon.value, color: color.value,
    frequency: frequency.value, days: days.value(), times: Number(times.value), interval: Number(interval.value),
    startDate: startDate.value, endDate: endDate.value, weeklyTarget: weeklyTarget.value, target: target.value, unit: unit.value,
    allowMultiple: allowMultiple.checked, reminderTime: reminderTime.value
  }, existing), { onSaved: async (record) => { toast(existing ? "Habit updated." : "Habit created."); await onSaved?.(record); } });
}

function openCompletionForm(habit, { date, existing = null, onSaved } = {}) {
  const dateField = dateInput("date", existing?.date || date || localToday(), { max: localToday(), min: habit.startDate });
  const value = textInput("value", existing?.value ?? "", { inputMode: "decimal", placeholder: habit.target ? `Target ${habit.target}` : "Optional" });
  const note = textArea("note", existing?.note, { placeholder: "Optional note", rows: 3 });
  const measured = habit.target != null || habit.unit;
  return sheetForm(existing ? `Edit ${habit.name}` : `Record ${habit.name}`, [
    field("Date", dateField),
    measured ? field(`Amount${habit.unit ? ` (${habit.unit})` : ""}`, value, habit.target ? `Less than ${habit.target} is saved as partly done.` : "") : null,
    field("Note", note)
  ], () => (existing
    ? updateCompletion(habit, existing, { date: dateField.value, value: value.value, note: note.value })
    : recordCompletion(habit, { date: dateField.value, value: value.value, note: note.value })), {
    onSaved: async () => { toast(existing ? "Record corrected." : "Recorded."); await onSaved?.(); }
  });
}

/** Marks today done in one tap, or opens the form when an amount is tracked. */
async function quickComplete(habit, after) {
  if (habit.target != null) { openCompletionForm(habit, { onSaved: after }); return; }
  try {
    await recordCompletion(habit, { date: localToday() });
    toast(`${habit.name}: completed.`);
    await after?.();
  } catch (e) { toast(e.message, "error"); }
}

function heatStrip(habit, byDate, [from, to], today) {
  const cells = heatmap(habit, byDate, from, to, today);
  const lead = weekday(from);
  return h("div", { className: "habit-heat", role: "img", ariaLabel: `Daily record from ${formatRange(from, to)}` },
    h("div", { className: "habit-heat__grid" },
      ...Array.from({ length: lead }, () => h("span", { className: "habit-heat__cell habit-heat__cell--pad" })),
      ...cells.map((c) => h("span", { className: `habit-heat__cell habit-heat__cell--${c.state}`, title: `${formatDay(c.date)}: ${STATE_LABELS[c.state]}${c.count > 1 ? ` (${c.count})` : ""}` }))));
}

function legend() {
  return h("div", { className: "habit-legend" }, ...["done", "partial", "not_completed", "rest", "paused"].map((s) =>
    h("span", { className: "habit-legend__item" }, h("span", { className: `habit-heat__cell habit-heat__cell--${s}` }), STATE_LABELS[s])));
}

function statsFor(habit, byDate, range, today) {
  const s = summarize(habit, byDate, ...range, today);
  const st = streaks(habit, byDate, today);
  const wt = weeklyTargetAchievement(habit, byDate, ...range, today);
  const unit = st.unit === "week" ? "weeks" : "days";
  return [
    statCard("Completion", s.rate == null ? "—" : `${Math.round(s.rate * 100)}%`, s.expected ? `${s.met} of ${s.expected} ${isQuota(habit) ? "expected sessions" : "scheduled days"}` : "Nothing expected yet in this period"),
    statCard("Sessions", String(s.sessions), [s.partial ? `${s.partial} partly done` : "", s.value != null ? `${Math.round(s.value * 100) / 100}${habit.unit ? ` ${habit.unit}` : ""} total` : ""].filter(Boolean).join(" · ") || "Completed in this period"),
    statCard("Current run", st.current >= 2 ? `${st.current} ${unit}` : "—", `Longest: ${st.longest} ${st.longest === 1 ? unit.slice(0, -1) : unit}`),
    statCard("Weekly target", wt.weeks ? `${wt.achieved} of ${wt.weeks}` : "—", wt.weeks ? `completed weeks reached ${wt.target ? `${wt.target} per week` : "the scheduled days"}` : "No completed week in this period yet")
  ];
}

function habitCard(habit, completions, range, today, open) {
  const byDate = indexCompletions(completions, habit.id);
  const span = daysBetween(range[0], range[1]) + 1;
  const visual = span <= 92
    ? heatStrip(habit, byDate, range, today)
    : barChart(monthlyOverview(habit, byDate, today, 12).map((m) => ({ label: formatMonth(m.month), short: formatMonth(m.month).slice(0, 3), value: m.sessions, muted: m.inProgress, note: formatRate(m) })), { caption: "Sessions per month. The current month is still running." });
  return h("article", { className: `panel habit-card habit-card--${habit.color || "accent"}`, "data-search-record": `habit:${habit.id}` },
    h("button", { type: "button", className: "habit-card__head", onclick: open, ariaLabel: `Open ${habit.name}` },
      h("span", { className: "habit-icon", textContent: iconGlyph(habit.icon), ariaHidden: "true" }),
      h("span", { className: "stack-xs" },
        h("strong", { className: "habit-card__name", textContent: habit.name }),
        h("span", { className: "kpi-sub", textContent: [frequencyLabel(habit.frequency), habit.weeklyTarget ? `target ${habit.weeklyTarget}/week` : ""].filter(Boolean).join(" · ") })),
      habit.status !== "active" ? h("span", { className: "status-pill status-pill--quiet", textContent: habit.status === "paused" ? "Paused" : "Archived" }) : null),
    h("div", { className: "stat-grid stat-grid--tight" }, ...statsFor(habit, byDate, range, today)),
    visual);
}

export function openHabitDetail(habitId, { range: initialRange, onChange } = {}) {
  const content = h("div", { className: "stack" });
  let month = monthStart(localToday());
  let range = initialRange?.range || [addDays(localToday(), -29), localToday()];
  let preset = initialRange?.preset || "30d";
  let closed = false;
  const close = openOverlay("Habit", content, () => { closed = true; }, { kind: "detail" });
  const titleEl = () => content.closest("dialog")?.querySelector(".overlay__head .panel__title");

  async function reload() {
    if (closed) return;
    try {
      const { habits, completions } = await loadHabitData();
      const habit = habits.find((x) => x.id === habitId);
      if (!habit) { close(); toast("Habit not found.", "error"); return; }
      paint(habit, completions.filter((c) => c.habitId === habit.id));
    } catch (e) { content.replaceChildren(errorCard("Storage error", e.message, reload)); }
  }
  const after = async () => { await reload(); await onChange?.(); };

  function openDay(habit, date, byDate, today) {
    const list = byDate.get(date) || [];
    const canAdd = date <= today && date >= habit.startDate && (habit.allowMultiple || !list.length);
    const closeDay = openOverlay(formatDay(date), h("div", { className: "stack" },
      h("p", { className: "kpi-sub", textContent: STATE_LABELS[dayState(habit, date, byDate, today)] }),
      ...list.map((c) => h("div", { className: "row" },
        h("span", { className: "stack-xs" },
          h("strong", { textContent: c.status === "partial" ? "Partly done" : "Completed" }),
          metaLine(c.value != null ? `${c.value}${habit.unit ? ` ${habit.unit}` : ""}` : "", c.note)),
        h("span", { className: "row row--plain" },
          h("button", { type: "button", className: "btn", textContent: "Edit", onclick: () => { closeDay(); setTimeout(() => openCompletionForm(habit, { existing: c, onSaved: after }), 200); } }),
          h("button", { type: "button", className: "btn btn--danger", textContent: "Undo", onclick: async () => {
            try { await undoCompletion(c); closeDay(); toast("Completion removed."); await after(); } catch (e) { toast(e.message, "error"); }
          } })))),
      canAdd ? h("button", { type: "button", className: "btn btn--primary", textContent: list.length ? "Add another entry" : "Mark complete", onclick: () => {
        closeDay();
        setTimeout(() => (habit.target != null || habit.unit || date !== today
          ? openCompletionForm(habit, { date, onSaved: after })
          : recordCompletion(habit, { date }).then(() => { toast("Recorded."); return after(); }, (e) => toast(e.message, "error"))), 200);
      } }) : null,
      !list.length && !canAdd ? h("p", { className: "kpi-sub", textContent: date > today ? "This day has not happened yet." : "This date is before the habit started." }) : null
    ), undefined, { kind: "confirm" });
  }

  function paint(habit, completions) {
    const today = localToday();
    const byDate = indexCompletions(completions);
    if (titleEl()) titleEl().textContent = `${iconGlyph(habit.icon)} ${habit.name}`;
    const picker = rangePicker(today, (r, p) => { range = r; preset = p; paint(habit, completions); }, preset, range);
    const first = monthStart(month);
    const lead = weekday(first);
    const calendar = h("div", { className: "stack-xs" },
      h("div", { className: "row row--plain" },
        h("button", { type: "button", className: "btn", textContent: "‹", ariaLabel: "Previous month", onclick: () => { month = addMonths(month, -1); paint(habit, completions); } }),
        h("strong", { textContent: formatMonth(month) }),
        h("button", { type: "button", className: "btn", textContent: "›", ariaLabel: "Next month", onclick: () => { month = addMonths(month, 1); paint(habit, completions); } })),
      h("div", { className: "heatmap heatmap--labels" }, ...WEEKDAY_NAMES.map((d) => h("span", { className: "heatmap__label", textContent: d }))),
      h("div", { className: "heatmap" },
        ...Array.from({ length: lead }, () => h("span", { className: "cal-day cal-day--empty", ariaHidden: "true" })),
        ...heatmap(habit, byDate, first, monthEnd(first), today).map((c) => h("button", {
          type: "button", className: `cal-day habit-day habit-day--${c.state}${c.date === today ? " cal-day--today" : ""}`,
          ariaLabel: `${formatDay(c.date)}: ${STATE_LABELS[c.state]}`, onclick: () => openDay(habit, c.date, byDate, today)
        }, h("span", { textContent: String(Number(c.date.slice(8))) }), c.count > 1 ? h("small", { textContent: `×${c.count}` }) : null))),
      legend());
    const weeks = weeklyOverview(habit, byDate, today, 8);
    const months = monthlyOverview(habit, byDate, today, 12);
    const history = [...completions].sort((a, b) => b.date.localeCompare(a.date) || String(b.createdAt).localeCompare(String(a.createdAt)));
    const statusActions = habit.status === "active"
      ? [["Pause", "paused", "paused"], ["Archive", "archived", "archived"]]
      : habit.status === "paused" ? [["Resume", "active", "resumed"], ["Archive", "archived", "archived"]] : [["Restore", "active", "restored"]];
    setChildren(content, 
      habit.description ? h("p", { textContent: habit.description }) : null,
      metaLine(frequencyLabel(habit.frequency), `Since ${formatDay(habit.startDate)}`, habit.endDate && `until ${formatDay(habit.endDate)}`,
        habit.status === "active" ? "Active" : habit.status === "paused" ? "Paused" : `Archived ${habit.archivedOn ? formatDay(habit.archivedOn) : ""}`,
        habit.reminderTime && `Reminder ${habit.reminderTime}`),
      h("div", { className: "row row--plain" },
        habit.status !== "archived" ? h("button", { type: "button", className: "btn btn--primary", textContent: "Record today", onclick: () => openDay(habit, today, byDate, today) }) : null,
        h("button", { type: "button", className: "btn", textContent: "Edit", onclick: () => openHabitForm(habit, { onSaved: after }) }),
        ...statusActions.map(([label, status, done]) => h("button", { type: "button", className: "btn", textContent: label, onclick: async () => {
          try { await setHabitStatus(habit, status); toast(`${habit.name} ${done}.`); await after(); } catch (e) { toast(e.message, "error"); }
        } })),
        h("button", { type: "button", className: "btn btn--danger", textContent: "Delete", onclick: async () => {
          if (!(await confirmAction("Delete habit", `Delete ${habit.name} and its ${completions.length} ${completions.length === 1 ? "record" : "records"}? Archiving keeps the history instead. This cannot be undone.`, "Delete"))) return;
          try { await deleteHabit(habit); close(); toast("Habit deleted."); await onChange?.(); } catch (e) { toast(e.message, "error"); }
        } })),
      picker.element,
      h("div", { className: "stat-grid stat-grid--tight" }, ...statsFor(habit, byDate, range, today)),
      h("section", { className: "stack-xs" }, h("h3", { className: "section-heading", textContent: "Calendar" }), calendar),
      h("section", { className: "stack-xs" }, h("h3", { className: "section-heading", textContent: "Last 8 weeks" }),
        barChart(weeks.map((wk) => ({ label: `Week of ${formatDay(wk.weekStart)}`, short: wk.weekStart.slice(5).replace("-", "/"), value: wk.done, muted: wk.inProgress, note: wk.target ? `target ${wk.target}` : "" })),
          { max: Math.max(1, ...weeks.map((wk) => Math.max(wk.done, wk.target))), caption: `Sessions per week${weeks.some((wk) => wk.target) ? `; targets ${weeks.map((wk) => wk.target).join(", ")}` : ""}. The current week is still running.` })),
      h("section", { className: "stack-xs" }, h("h3", { className: "section-heading", textContent: "Last 12 months" }),
        barChart(months.map((m) => ({ label: formatMonth(m.month), short: formatMonth(m.month).slice(0, 3), value: m.rate == null ? 0 : Math.round(m.rate * 100), display: m.rate == null ? "–" : `${Math.round(m.rate * 100)}%`, muted: m.inProgress || m.rate == null, note: formatRate(m) })),
          { max: 100, format: (v) => `${v}%`, caption: "Completion rate per month against the habit's own schedule. “–” means nothing was expected that month, for example before the habit started or while it was paused." })),
      h("section", { className: "stack-xs" }, h("h3", { className: "section-heading", textContent: "History" }),
        history.length ? h("div", { className: "stack-xs" }, ...history.slice(0, 30).map((c) => h("div", { className: "row" },
          h("span", { className: "stack-xs" },
            h("strong", { textContent: formatDay(c.date) }),
            metaLine(c.status === "partial" ? "Partly done" : "Completed", c.value != null ? `${c.value}${habit.unit ? ` ${habit.unit}` : ""}` : "", c.note)),
          h("span", { className: "row row--plain" },
            h("button", { type: "button", className: "btn", textContent: "Edit", onclick: () => openCompletionForm(habit, { existing: c, onSaved: after }) }),
            h("button", { type: "button", className: "btn btn--danger", textContent: "Undo", onclick: async () => {
              try { await undoCompletion(c); toast("Completion removed."); await after(); } catch (e) { toast(e.message, "error"); }
            } }))))) : h("p", { className: "kpi-sub", textContent: "No records yet. Tap a day in the calendar to add one." }),
        history.length > 30 ? h("p", { className: "kpi-sub", textContent: `Showing the latest 30 of ${history.length}. Use the calendar to open older days.` }) : null)
    );
  }

  reload();
  return close;
}

export const habitsView = {
  id: "habits", label: "Consistency", title: "Consistency — My Assistant",
  render() {
    const body = h("div", { className: "stack" }, loadingSkeleton(3));
    let tab = "active";
    let range = null;
    let preset = "30d";

    async function refresh() {
      try {
        const { habits, completions } = await loadHabitData();
        draw(habits, completions);
        const pending = takeSearchOpen(["habit"]);
        if (pending && habits.some((x) => x.id === pending.id)) open(pending.id);
      } catch (e) {
        body.replaceChildren(errorCard("Storage error", e.message, refresh));
      }
    }

    const open = (id) => openHabitDetail(id, { range: range && { range, preset }, onChange: refresh });

    function draw(habits, completions) {
      const today = localToday();
      const create = () => openHabitForm(null, { onSaved: refresh });
      const head = h("div", { className: "view-actions" }, h("button", { type: "button", className: "btn btn--primary", textContent: "New habit", onclick: create }));
      if (!habits.length) {
        body.replaceChildren(head, emptyState({
          title: "No habits yet",
          description: "Track things like walking, reading, or the gym at the rhythm you intend: every day, on chosen days, or a few times a week. Missed days are shown neutrally, and paused time is never counted against you.",
          actionLabel: "Create a habit", onAction: create
        }));
        return;
      }
      const overview = todayOverview(habits, completions, today);
      const todayPanel = h("section", { className: "panel" },
        h("div", { className: "row row--plain" },
          h("h2", { className: "section-heading", textContent: `Today · ${formatDay(today)}` }),
          h("span", { className: "kpi-sub", textContent: overview.dueToday.length ? `${overview.dueToday.filter((d) => d.done).length} of ${overview.dueToday.length} scheduled completed` : "Nothing scheduled for today" })),
        ...overview.dueToday.map(({ habit, done, partial }) => {
          const record = completions.find((c) => c.habitId === habit.id && c.date === today);
          return h("div", { className: "row habit-today" },
            h("button", { type: "button", className: "habit-today__name", onclick: () => open(habit.id) },
              h("span", { className: "habit-icon habit-icon--small", textContent: iconGlyph(habit.icon), ariaHidden: "true" }),
              h("span", { textContent: habit.name }),
              h("span", { className: `status-pill${done ? " status-pill--done" : " status-pill--quiet"}`, textContent: done ? "Completed" : partial ? "Partly done" : "In progress" })),
            done || partial
              ? h("button", { type: "button", className: "btn", textContent: "Undo", ariaLabel: `Undo ${habit.name} for today`, onclick: async () => {
                try { await undoCompletion(record); toast(`${habit.name}: completion removed.`); await refresh(); } catch (e) { toast(e.message, "error"); }
              } })
              : h("button", { type: "button", className: "btn btn--primary", textContent: "Complete", ariaLabel: `Complete ${habit.name} for today`, onclick: () => quickComplete(habit, refresh) }));
        }),
        ...overview.weekly.map(({ habit, done, target }) => {
          const loggedToday = completions.some((c) => c.habitId === habit.id && c.date === today);
          return h("div", { className: "row habit-today" },
            h("button", { type: "button", className: "habit-today__name", onclick: () => open(habit.id) },
              h("span", { className: "habit-icon habit-icon--small", textContent: iconGlyph(habit.icon), ariaHidden: "true" }),
              h("span", { textContent: habit.name }),
              h("span", { className: "kpi-sub", textContent: `${done} of ${target} this week` })),
            loggedToday && !habit.allowMultiple
              ? h("span", { className: "status-pill status-pill--done", textContent: "Logged today" })
              : h("button", { type: "button", className: "btn", textContent: "Log session", onclick: () => quickComplete(habit, refresh) }));
        }));
      const picker = rangePicker(today, (r, p) => { range = r; preset = p; paintCards(); }, preset, range);
      range = range || picker.range();
      const tabs = h("div", { className: "tab-bar", role: "group", ariaLabel: "Habit status" });
      const cards = h("div", { className: "habit-grid" });
      function paintTabs() {
        tabs.replaceChildren(...STATUS_TABS.map(([id, label]) => h("button", {
          type: "button", className: "btn", "aria-pressed": String(tab === id),
          textContent: `${label} (${habits.filter((x) => x.status === id).length})`,
          onclick: () => { tab = id; paintTabs(); paintCards(); }
        })));
      }
      function paintCards() {
        const shown = habits.filter((x) => x.status === tab);
        setChildren(cards, ...(shown.length
          ? shown.map((habit) => habitCard(habit, completions, range, today, () => open(habit.id)))
          : [h("p", { className: "empty-state", textContent: tab === "active" ? "No active habits. Resume a paused habit or create a new one." : `No ${tab} habits.` })]));
      }
      paintTabs();
      paintCards();
      setChildren(body, head,
        overview.dueToday.length || overview.weekly.length ? todayPanel : null,
        h("section", { className: "panel" }, h("h2", { className: "section-heading", textContent: "Period" }), picker.element, tabs,
          h("p", { className: "kpi-sub", textContent: "Rates compare completions with each habit's own schedule. Today and the current week count once completed. Paused days are not expected." })),
        cards);
    }

    refresh();
    bindLive(body, refresh);
    bindSearchOpen(body, refresh);
    return view("Consistency", body);
  }
};
