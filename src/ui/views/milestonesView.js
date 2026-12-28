import { h, view } from "./shared.js";
import { confirmAction, openOverlay, toast } from "../components/overlay.js";
import { emptyState, loadingSkeleton, errorCard } from "../components/kit_signature.js";
import { bindLive } from "../../core/live.js";
import { bindSearchOpen, takeSearchOpen } from "../../search/pending.js";
import {
  MILESTONE_CATEGORIES, MILESTONE_STATUSES, SOURCE_KINDS, categoryLabel, statusLabel, saveMilestone, setMilestoneStatus,
  updateMilestoneValue, deleteMilestone, resolveProgress, formatFigure, milestoneTimeline
} from "../../progress/milestones.js";
import { setEntryLinks, typeLabel } from "../../progress/journal.js";
import { loadSnapshot } from "../../progress/snapshot.js";
import { IMPORTANCE, importanceLabel } from "../../progress/store.js";
import { formatDay, formatDuration, localToday } from "../../progress/dates.js";
import { setChildren, field, textInput, dateInput, textArea, selectInput, checkboxGroup, sheetForm, progressBar, metaLine } from "../progress/parts.js";
import { openEntryForm, openEntryDetail } from "./progressJournalView.js";

const FILTERS = [["open", "Active"], ["completed", "Completed"], ["paused", "Paused"], ["cancelled", "Cancelled"], ["all", "All"]];

export function openMilestoneForm(snapshot, existing = null, { onSaved } = {}) {
  const m = existing || {};
  const title = textInput("title", m.title, { placeholder: "e.g. Emergency fund of €3,000", maxLength: 160 });
  const description = textArea("description", m.description, { placeholder: "Optional", rows: 3 });
  const category = selectInput("category", MILESTONE_CATEGORIES, m.category || "personal");
  const customCategory = textInput("customCategory", m.customCategory, { placeholder: "Your category name", maxLength: 60 });
  const status = selectInput("status", MILESTONE_STATUSES, m.status || "planned");
  const importance = selectInput("importance", IMPORTANCE, m.importance || 0);
  const startDate = dateInput("startDate", m.startDate || localToday());
  const targetDate = dateInput("targetDate", m.targetDate || "");
  const completedDate = dateInput("completedDate", m.completedDate || "");
  const kind = selectInput("kind", [["binary", "Done or not done"], ["numeric", "Reach a number"]], m.kind || "binary");
  const progress = textInput("progress", m.progress ?? "", { inputMode: "numeric", placeholder: "0–100, optional" });
  const sourceKind = selectInput("sourceKind", SOURCE_KINDS, m.source?.kind || "manual");
  const goals = snapshot.savings_goals.filter((g) => !g.archived || g.id === m.source?.id);
  const habits = snapshot.habits.filter((x) => x.status !== "archived" || x.id === m.source?.id);
  const goalPick = selectInput("goalId", [["", "Choose a savings goal"], ...goals.map((g) => [g.id, g.name])], m.source?.kind === "savings_goal" ? m.source.id : "");
  const habitPick = selectInput("habitId", [["", "Choose a habit"], ...habits.map((x) => [x.id, x.name])], m.source?.kind === "habit" ? m.source.id : "");
  const unit = textInput("unit", m.unit, { placeholder: "e.g. €, kg, hours", maxLength: 20 });
  const targetValue = textInput("targetValue", m.targetValue ?? "", { inputMode: "decimal", placeholder: "e.g. 3000" });
  const startValue = textInput("startValue", m.startValue ?? "", { inputMode: "decimal", placeholder: "Optional, defaults to 0" });
  const currentValue = textInput("currentValue", m.currentValue ?? "", { inputMode: "decimal", placeholder: "Optional" });
  const notes = textArea("notes", m.notes, { placeholder: "Optional", rows: 3 });

  const customRow = field("Custom category", customCategory);
  const completedRow = field("Completed on", completedDate);
  const progressRow = field("Progress %", progress, "Optional estimate for a done-or-not milestone.");
  const sourceRow = field("Where the number comes from", sourceKind, "A linked record updates the value for you. Nothing is linked unless you choose it here.");
  const goalRow = field("Savings goal", goalPick, goals.length ? "" : "No savings goals in Finance yet.");
  const habitRow = field("Habit", habitPick, habits.length ? "Counts completed sessions from the start date." : "No habits yet.");
  const unitRow = field("Unit", unit);
  const currentRow = field("Current value", currentValue);
  const numberGrid = h("div", { className: "form-grid" }, field("Target", targetValue), field("Starting value", startValue));
  const sync = () => {
    const numeric = kind.value === "numeric";
    const src = sourceKind.value;
    customRow.hidden = category.value !== "custom";
    completedRow.hidden = status.value !== "completed";
    progressRow.hidden = numeric;
    sourceRow.hidden = numberGrid.hidden = !numeric;
    goalRow.hidden = !numeric || src !== "savings_goal";
    habitRow.hidden = !numeric || src !== "habit";
    unitRow.hidden = currentRow.hidden = !numeric || src !== "manual";
  };
  category.onchange = status.onchange = kind.onchange = sourceKind.onchange = sync;
  sync();
  return sheetForm(existing ? "Edit milestone" : "New milestone", [
    field("Title", title), field("Description", description),
    h("div", { className: "form-grid" }, field("Category", category), field("Importance", importance)), customRow,
    h("div", { className: "form-grid" }, field("Status", status), field("Started on", startDate)),
    h("div", { className: "form-grid" }, field("Target date, optional", targetDate), completedRow),
    field("Type", kind), progressRow, sourceRow, goalRow, habitRow, numberGrid, h("div", { className: "form-grid" }, unitRow, currentRow),
    field("Notes", notes)
  ], () => {
    const sourceId = sourceKind.value === "savings_goal" ? goalPick.value : sourceKind.value === "habit" ? habitPick.value : "";
    const live = resolveProgress({ kind: "numeric", status: "in_progress", startDate: startDate.value, source: sourceKind.value === "manual" ? null : { kind: sourceKind.value, id: sourceId } }, snapshot);
    return saveMilestone({
      title: title.value, description: description.value, category: category.value, customCategory: customCategory.value,
      status: status.value, importance: Number(importance.value), startDate: startDate.value, targetDate: targetDate.value,
      completedDate: completedDate.value, kind: kind.value, progress: progress.value, sourceKind: sourceKind.value, sourceId,
      unit: unit.value, targetValue: targetValue.value, startValue: startValue.value, currentValue: currentValue.value, notes: notes.value,
      resolvedValue: live.current
    }, existing);
  }, { onSaved: async (record) => { toast(existing ? "Milestone updated." : "Milestone created."); await onSaved?.(record); } });
}

function progressText(m, p) {
  if (m.kind === "numeric") {
    const parts = [`${formatFigure(p.current, m.unit)} of ${formatFigure(m.targetValue, m.unit)}`];
    if (typeof m.startValue === "number") parts.push(`from ${formatFigure(m.startValue, m.unit)}`);
    return parts.join(" ");
  }
  return p.percent == null ? "Done or not done" : `${p.percent}% estimated`;
}

export function openMilestoneDetail(milestoneId, { onChange } = {}) {
  const content = h("div", { className: "stack" });
  let closed = false;
  const close = openOverlay("Milestone", content, () => { closed = true; }, { kind: "detail" });

  async function reload() {
    if (closed) return;
    try {
      const snapshot = await loadSnapshot();
      const m = snapshot.milestones.find((x) => x.id === milestoneId);
      if (!m) { close(); toast("Milestone not found.", "error"); return; }
      paint(m, snapshot);
    } catch (e) { content.replaceChildren(errorCard("Storage error", e.message, reload)); }
  }
  const after = async () => { await reload(); await onChange?.(); };

  function paint(m, snapshot) {
    const today = localToday();
    const p = resolveProgress(m, snapshot);
    const linked = snapshot.journal.filter((e) => (e.links || []).some((l) => l.kind === "milestone" && l.id === m.id));
    const head = content.closest("dialog")?.querySelector(".overlay__head .panel__title");
    if (head) head.textContent = m.title;
    const statusButtons = {
      planned: [["Start", "in_progress"], ["Mark complete", "completed"], ["Pause", "paused"], ["Cancel", "cancelled"]],
      in_progress: [["Mark complete", "completed"], ["Pause", "paused"], ["Cancel", "cancelled"]],
      paused: [["Resume", "in_progress"], ["Cancel", "cancelled"]],
      cancelled: [["Reopen", "in_progress"]],
      completed: [["Reopen", "in_progress"]]
    }[m.status] || [];
    const changeStatus = async (status) => {
      if (status === "completed") {
        const date = dateInput("completedDate", today, { max: today, min: m.startDate });
        sheetForm("Mark complete", [
          field("Completed on", date),
          m.kind === "numeric" ? h("p", { className: "kpi-sub", textContent: `The value today, ${formatFigure(p.current, m.unit)}, is kept with the milestone as its final value.` }) : null
        ], () => setMilestoneStatus(m, "completed", date.value, p.current), {
          saveLabel: "Mark complete", onSaved: async () => { toast("Milestone completed."); await after(); }
        });
        return;
      }
      try { await setMilestoneStatus(m, status); toast(`Milestone ${statusLabel(status).toLowerCase()}.`); await after(); } catch (e) { toast(e.message, "error"); }
    };
    const linkJournal = () => {
      const candidates = snapshot.journal.slice(0, 200);
      if (!candidates.length) { toast("Write a journal entry first."); return; }
      const group = checkboxGroup("Journal entries", candidates.map((e) => [e.id, `${formatDay(e.eventDate)} · ${e.title}`]), linked.map((e) => e.id));
      sheetForm("Link journal entries", [group.element], async () => {
        const chosen = new Set(group.value());
        for (const e of candidates) {
          const has = (e.links || []).some((l) => l.kind === "milestone" && l.id === m.id);
          if (has === chosen.has(e.id)) continue;
          const links = has ? e.links.filter((l) => !(l.kind === "milestone" && l.id === m.id)) : [...(e.links || []), { kind: "milestone", id: m.id }];
          await setEntryLinks(e, links);
        }
      }, { onSaved: async () => { toast("Links updated."); await after(); } });
    };
    setChildren(content, 
      h("div", { className: "row row--plain" },
        statusPill(m.status),
        h("span", { className: "kpi-sub", textContent: [categoryLabel(m), m.importance ? `${importanceLabel(m.importance)} importance` : ""].filter(Boolean).join(" · ") })),
      m.description ? h("p", { textContent: m.description }) : null,
      h("div", { className: "stack-xs" },
        h("strong", { textContent: progressText(m, p) }),
        p.percent != null ? progressBar(p.percent, `${m.title} progress`) : null,
        metaLine(p.percent != null ? `${p.percent}%` : "", m.kind === "numeric" ? p.sourceLabel : ""),
        p.missing ? h("p", { className: "kpi-sub", textContent: "The linked record could not be found. Edit the milestone to choose another source or enter the value yourself." }) : null,
        p.reached ? h("p", { className: "notice", textContent: "The target value is reached. Mark the milestone complete when you are ready." }) : null),
      metaLine(`Started ${formatDay(m.startDate)}`, targetNote(m, today),
        m.completedDate && `completed ${formatDay(m.completedDate)} after ${formatDuration(m.startDate, m.completedDate).toLowerCase()}`),
      m.notes ? h("p", { className: "kpi-sub", textContent: m.notes }) : null,
      h("div", { className: "row row--plain" },
        ...statusButtons.map(([label, status]) => h("button", { type: "button", className: status === "completed" ? "btn btn--primary" : "btn", textContent: label, onclick: () => changeStatus(status) })),
        m.kind === "numeric" && !m.source && m.status !== "completed" ? h("button", { type: "button", className: "btn", textContent: "Update value", onclick: () => {
          const value = textInput("value", m.currentValue ?? "", { inputMode: "decimal" });
          sheetForm("Update value", [field(`Current value${m.unit ? ` (${m.unit})` : ""}`, value)], () => updateMilestoneValue(m, value.value), { onSaved: async () => { toast("Value updated."); await after(); } });
        } }) : null,
        h("button", { type: "button", className: "btn", textContent: "Edit", onclick: () => openMilestoneForm(snapshot, m, { onSaved: after }) }),
        h("button", { type: "button", className: "btn btn--danger", textContent: "Delete", onclick: async () => {
          if (!(await confirmAction("Delete milestone", `Delete “${m.title}”? Links from journal entries are removed. The entries themselves stay. This cannot be undone.`, "Delete"))) return;
          try { await deleteMilestone(m); close(); toast("Milestone deleted."); await onChange?.(); } catch (e) { toast(e.message, "error"); }
        } })),
      h("section", { className: "stack-xs" },
        h("div", { className: "row row--plain" },
          h("h3", { className: "section-heading", textContent: "Journal entries" }),
          h("span", { className: "row row--plain" },
            h("button", { type: "button", className: "btn", textContent: "Link entries", onclick: linkJournal }),
            h("button", { type: "button", className: "btn", textContent: "Write entry", onclick: () => openEntryForm(snapshot, null, { preset: { type: m.status === "completed" ? "achievement" : "note", links: [{ kind: "milestone", id: m.id }] }, onSaved: after }) }))),
        linked.length ? h("div", { className: "stack-xs" }, ...linked.map((e) => h("button", { type: "button", className: "link-row", onclick: () => openEntryDetail(e, snapshot, { onChange: after }) },
          h("span", { textContent: e.title }), h("span", { className: "kpi-sub", textContent: `${typeLabel(e.type)} · ${formatDay(e.eventDate)}` }))))
          : h("p", { className: "kpi-sub", textContent: "No journal entries are linked yet." }))
    );
  }

  reload();
  return close;
}

/** Status shown by text and a drawn mark as well as colour (see progress.css), so it reads without colour. */
export const statusPill = (status) => h("span", { className: `status-pill status-pill--ms-${status}`, textContent: statusLabel(status) });

const targetNote = (m, today) => {
  if (!m.targetDate || m.status === "completed" || m.status === "cancelled") return "";
  return m.targetDate < today ? `target date ${formatDay(m.targetDate)} has passed` : `target ${formatDay(m.targetDate)}`;
};

function milestoneCard(m, snapshot, open) {
  const p = resolveProgress(m, snapshot);
  return h("button", { type: "button", className: `panel panel--interactive milestone-card milestone-card--${m.status}${m.status === "completed" ? " panel--complete" : ""}`, "data-search-record": `milestone:${m.id}`, onclick: open },
    h("div", { className: "row row--plain" },
      h("strong", { className: "milestone-card__title", textContent: m.title }),
      statusPill(m.status)),
    metaLine(categoryLabel(m), targetNote(m, localToday()), m.completedDate && `completed ${formatDay(m.completedDate)}`),
    m.kind === "numeric" || p.percent != null ? h("div", { className: "stack-xs" },
      h("span", { className: "kpi-sub", textContent: `${progressText(m, p)}${p.percent != null ? ` · ${p.percent}%` : ""}` }),
      p.percent != null ? progressBar(p.percent, `${m.title} progress`) : null) : null);
}

export const milestonesView = {
  id: "milestones", label: "Milestones", title: "Milestones — My Assistant",
  render() {
    const body = h("div", { className: "stack" }, loadingSkeleton(3));
    let filter = "open";
    let category = "all";

    async function refresh() {
      try {
        const snapshot = await loadSnapshot();
        draw(snapshot);
        const pending = takeSearchOpen(["milestone"]);
        if (pending && snapshot.milestones.some((m) => m.id === pending.id)) openMilestoneDetail(pending.id, { onChange: refresh });
      } catch (e) {
        body.replaceChildren(errorCard("Storage error", e.message, refresh));
      }
    }

    function draw(snapshot) {
      const all = snapshot.milestones;
      const create = () => openMilestoneForm(snapshot, null, { onSaved: refresh });
      const open = (m) => () => openMilestoneDetail(m.id, { onChange: refresh });
      const head = h("div", { className: "view-actions" }, h("button", { type: "button", className: "btn btn--primary", textContent: "New milestone", onclick: create }));
      if (!all.length) {
        body.replaceChildren(head, emptyState({
          title: "No milestones yet",
          description: "Keep a record of the big things: paying off a debt, finishing a course, a savings target, a trip. A milestone can follow a savings goal, a habit, or your weight once you link it.",
          actionLabel: "Add a milestone", onAction: create
        }));
        return;
      }
      const t = milestoneTimeline(all);
      const year = localToday().slice(0, 4);
      const summaryCard = (id, label, value, detail) => h("button", {
        type: "button", className: `stat-card stat-card--button milestone-summary--${id}`, "aria-pressed": String(filter === id),
        onclick: () => { filter = id; draw(snapshot); }
      }, h("span", { className: "kpi-sub", textContent: label }), h("strong", { className: "kpi-value kpi-value--compact", textContent: value }), h("span", { className: "kpi-sub", textContent: detail }));
      const summary = h("section", { className: "stat-grid", ariaLabel: "Milestones by status" },
        summaryCard("open", "Active", String(t.active.length), "planned or in progress"),
        summaryCard("completed", "Completed", String(t.completed.length), `${t.completed.filter((m) => m.completedDate.startsWith(year)).length} this year`),
        summaryCard("paused", "Paused", String(t.paused.length), t.cancelled.length ? `${t.cancelled.length} cancelled` : "Plans can change"));
      const tabs = h("div", { className: "tab-bar", role: "group", ariaLabel: "Milestone status" },
        ...FILTERS.map(([id, label]) => h("button", { type: "button", className: "btn", textContent: label, "aria-pressed": String(filter === id), onclick: () => { filter = id; draw(snapshot); } })));
      const categories = selectInput("category", [["all", "All categories"], ...MILESTONE_CATEGORIES], category, { ariaLabel: "Category" });
      categories.onchange = () => { category = categories.value; draw(snapshot); };
      const inCategory = (m) => category === "all" || m.category === category;
      const pick = filter === "open" ? t.active : filter === "completed" ? t.completed : filter === "paused" ? t.paused : filter === "cancelled" ? t.cancelled : [...t.active, ...t.paused, ...t.completed, ...t.cancelled];
      const shown = pick.filter(inCategory);
      let list;
      if (filter === "completed") {
        list = shown.length ? h("ol", { className: "milestone-timeline" }, ...shown.map((m) => h("li", { className: "milestone-timeline__item" },
          h("span", { className: "milestone-timeline__date", textContent: formatDay(m.completedDate) }),
          h("button", { type: "button", className: "timeline-item", "data-search-record": `milestone:${m.id}`, onclick: open(m) },
            h("strong", { textContent: m.title }),
            metaLine(categoryLabel(m), `took ${formatDuration(m.startDate, m.completedDate).toLowerCase()}`,
              m.kind !== "numeric" ? "" : typeof m.completedValue === "number" ? `${formatFigure(m.completedValue, m.unit)} of ${formatFigure(m.targetValue, m.unit)}` : `target ${formatFigure(m.targetValue, m.unit)}`)))))
          : h("p", { className: "empty-state", textContent: "No completed milestones in this category yet." });
      } else if (filter === "all") {
        const groups = [["Active", t.active], ["Paused", t.paused], ["Completed", t.completed], ["Cancelled", t.cancelled]]
          .map(([label, items]) => [label, items.filter(inCategory)]).filter(([, items]) => items.length);
        list = groups.length ? h("div", { className: "stack" }, ...groups.map(([label, items]) => h("section", { className: "stack-xs" },
          h("h2", { className: "section-heading", textContent: `${label} (${items.length})` }),
          h("div", { className: "milestone-grid" }, ...items.map((m) => milestoneCard(m, snapshot, open(m)))))))
          : h("p", { className: "empty-state", textContent: "Nothing here in this category." });
      } else {
        list = shown.length ? h("div", { className: "milestone-grid" }, ...shown.map((m) => milestoneCard(m, snapshot, open(m))))
          : h("p", { className: "empty-state", textContent: filter === "cancelled" ? "Nothing cancelled. Cancelled milestones stay here as part of your history." : "Nothing here in this category." });
      }
      setChildren(body, head, summary,
        h("section", { className: "panel" }, h("div", { className: "row row--plain" }, tabs, field("Category", categories)),
          filter === "cancelled" ? h("p", { className: "kpi-sub", textContent: "Cancelled milestones stay in your history." }) : null),
        list);
    }

    refresh();
    bindLive(body, refresh);
    bindSearchOpen(body, refresh);
    return view("Milestones", body);
  }
};
