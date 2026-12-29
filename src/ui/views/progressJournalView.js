import { h, view } from "./shared.js";
import { confirmAction, openOverlay, toast } from "../components/overlay.js";
import { emptyState, loadingSkeleton, errorCard } from "../components/kit_signature.js";
import { bindLive } from "../../core/live.js";
import { bindSearchOpen, takeSearchOpen } from "../../search/pending.js";
import { ENTRY_TYPES, typeLabel, saveEntry, deleteEntry, filterEntries, categoriesOf, journalInsights, readImageFile } from "../../progress/journal.js";
import { loadSnapshot } from "../../progress/snapshot.js";
import { IMPORTANCE, importanceLabel } from "../../progress/store.js";
import { formatDay, formatMonth, localToday, presetRange } from "../../progress/dates.js";
import { setChildren, field, textInput, dateInput, textArea, selectInput, checkboxGroup, sheetForm, tone, chip, statCard, barChart, metaLine } from "../progress/parts.js";

const PAGE = 25;
const TYPE_TONES = { achievement: "accent", financial: "accent", career: "accent", learning: "accent", health: "info", reflection: "ink", note: "ink", life_event: "warning", challenge: "warning" };
export const entryTone = (type) => TYPE_TONES[type] || "ink";

/** Builds link choices from records the user already has. Nothing is linked automatically. */
function linkOptions(snapshot) {
  return [
    ...snapshot.milestones.map((m) => [`milestone:${m.id}`, `Milestone · ${m.title}`]),
    ...snapshot.habits.filter((x) => x.status !== "archived").map((x) => [`habit:${x.id}`, `Habit · ${x.name}`]),
    ...snapshot.savings_goals.filter((g) => !g.archived).map((g) => [`savings:${g.id}`, `Savings goal · ${g.name}`]),
    ...snapshot.meta.filter((m) => m.id.startsWith("goal:")).map((g) => [`goal:${g.id}`, `Personal goal · ${g.name}`])
  ];
}

const parseLink = (value) => {
  const at = value.indexOf(":");
  return { kind: value.slice(0, at), id: value.slice(at + 1) };
};

export function linkTarget(link, snapshot) {
  if (link.kind === "milestone") {
    const m = snapshot.milestones.find((x) => x.id === link.id);
    return m && { label: `Milestone · ${m.title}`, href: "#/milestones", kind: "milestone" };
  }
  if (link.kind === "habit") {
    const x = snapshot.habits.find((y) => y.id === link.id);
    return x && { label: `Habit · ${x.name}`, href: "#/habits", kind: "habit" };
  }
  if (link.kind === "savings") {
    const g = snapshot.savings_goals.find((y) => y.id === link.id);
    return g && { label: `Savings goal · ${g.name}`, href: "#/finance", kind: "savings" };
  }
  if (link.kind === "goal") {
    const g = snapshot.meta.find((y) => y.id === link.id);
    return g && { label: `Personal goal · ${g.name}`, href: "#/goals", kind: "goal" };
  }
  if (link.kind === "transaction") {
    const op = (snapshot.operations || []).find((y) => y.id === link.id);
    return op && { label: `Transaction · ${op.description || op.type.replaceAll("_", " ")}`, href: "#/finance", kind: "transaction" };
  }
  return null;
}

/** Create or edit form. `preset` can pre-fill fields, e.g. a milestone link. */
export function openEntryForm(snapshot, existing = null, { onSaved, preset = {} } = {}) {
  const source = existing || preset;
  const title = textInput("title", source.title, { placeholder: "What happened?", maxLength: 200, required: true });
  const type = selectInput("type", ENTRY_TYPES, source.type || "note");
  const eventDate = dateInput("eventDate", source.eventDate || localToday());
  const description = textArea("description", source.description, { placeholder: "Details, optional" });
  const categories = categoriesOf(snapshot.journal);
  const listId = `journal-categories-${crypto.randomUUID().slice(0, 6)}`;
  const category = textInput("category", source.category, { placeholder: "e.g. Gym, Work, Family", maxLength: 60 });
  category.setAttribute("list", listId);
  const datalist = h("datalist", { id: listId }, ...categories.map((c) => h("option", { value: c })));
  const tags = textInput("tags", (source.tags || []).join(", "), { placeholder: "Comma separated, optional" });
  const importance = selectInput("importance", IMPORTANCE, source.importance || 0);
  const value = textInput("value", source.value ?? "", { inputMode: "decimal", placeholder: "Optional number" });
  const unit = textInput("unit", source.unit, { placeholder: "e.g. km, €, hours", maxLength: 24 });
  const links = checkboxGroup("Links to existing records, optional", linkOptions(snapshot), (source.links || []).map((l) => `${l.kind}:${l.id}`));
  let image = existing?.image || null;
  const preview = h("div", { className: "journal-image-field" });
  const file = h("input", { type: "file", accept: "image/*", className: "field", ariaLabel: "Attach an image" });
  const paintImage = () => preview.replaceChildren(...(image ? [
    h("img", { className: "journal-image", src: image.dataUrl, alt: image.name || "Attached image" }),
    h("button", { type: "button", className: "btn", textContent: "Remove image", onclick: () => { image = null; file.value = ""; paintImage(); } })
  ] : []));
  file.onchange = async () => {
    try { image = await readImageFile(file.files[0]); paintImage(); } catch (e) { toast(e.message, "error"); file.value = ""; }
  };
  paintImage();
  const extras = h("details", { className: "form-more", open: Boolean(existing?.image || (source.links || []).length) },
    h("summary", { textContent: "Links and image, optional" }),
    h("div", { className: "stack" },
      links.element.querySelector("input") ? links.element : h("p", { className: "kpi-sub", textContent: "Milestones, habits and goals you create can be linked here." }),
      field("Image", file, "Stored on this device in a reduced size."), preview));
  const rows = [
    field("Title", title, existing ? "" : "Only the title is required. Press Enter to save."),
    h("div", { className: "form-grid" }, field("Type", type), field("Date it happened", eventDate)),
    field("Description", description),
    h("div", { className: "form-grid" }, field("Category", category, "Your own grouping, optional"), field("Importance", importance)),
    datalist,
    field("Tags", tags),
    h("div", { className: "form-grid" }, field("Value", value), field("Unit", unit)),
    extras
  ];
  return sheetForm(existing ? "Edit journal entry" : "New journal entry", rows, () => saveEntry({
    title: title.value, type: type.value, eventDate: eventDate.value, description: description.value,
    category: category.value, tags: tags.value, importance: Number(importance.value), value: value.value, unit: unit.value,
    links: links.value().map(parseLink), image
  }, existing), {
    onSaved: async (record) => { toast(existing ? "Journal entry updated." : "Journal entry saved."); await onSaved?.(record); }
  });
}

export function openEntryDetail(entry, snapshot, { onChange } = {}) {
  const targets = (entry.links || []).map((l) => ({ link: l, target: linkTarget(l, snapshot) }));
  const close = openOverlay(entry.title, h("div", { className: "stack" },
    h("div", { className: "row journal-detail__meta" },
      h("span", { className: "badge-domain" }, tone(entryTone(entry.type)), ` ${typeLabel(entry.type)}`),
      h("span", { className: "kpi-sub", textContent: formatDay(entry.eventDate) })),
    entry.description ? h("p", { className: "journal-detail__body", textContent: entry.description }) : h("p", { className: "kpi-sub", textContent: "No description." }),
    entry.image ? h("img", { className: "journal-image", src: entry.image.dataUrl, alt: entry.image.name || "Attached image" }) : null,
    metaLine(entry.category && `Category: ${entry.category}`, entry.importance ? `Importance: ${importanceLabel(entry.importance)}` : "",
      entry.value != null ? `Value: ${entry.value}${entry.unit ? ` ${entry.unit}` : ""}` : "", entry.mood && `Mood: ${entry.mood}`),
    (entry.tags || []).length ? h("div", { className: "chip-row" }, ...entry.tags.map((t) => chip(`#${t}`))) : null,
    targets.length ? h("div", { className: "stack-xs" },
      h("p", { className: "section-heading", textContent: "Linked records" }),
      ...targets.map(({ link, target }) => target
        ? h("a", { className: "ghost-link ghost-link--start", href: target.href, textContent: target.label })
        : h("p", { className: "kpi-sub", textContent: `A linked ${link.kind} no longer exists.` }))) : null,
    metaLine(entry.createdAt && `Created ${formatDay(entry.createdAt.slice(0, 10))}`, entry.updatedAt && entry.updatedAt !== entry.createdAt ? `edited ${formatDay(entry.updatedAt.slice(0, 10))}` : "",
      entry.legacy ? "Written before Personal OS. Editing moves it into the Progress Journal." : ""),
    h("div", { className: "confirm-actions" },
      h("button", { type: "button", className: "btn btn--danger", textContent: "Delete", onclick: async () => {
        if (!(await confirmAction("Delete journal entry", `“${entry.title}” will be removed from this device. This cannot be undone.`, "Delete"))) return;
        try { await deleteEntry(entry); close(); toast("Journal entry deleted."); await onChange?.(); } catch (e) { toast(e.message, "error"); }
      } }),
      h("button", { type: "button", className: "btn btn--primary", textContent: "Edit", onclick: () => { close(); setTimeout(() => openEntryForm(snapshot, entry, { onSaved: onChange }), 200); } }))
  ), undefined, { kind: "detail" });
  return close;
}

function entryCard(entry, open) {
  return h("button", { type: "button", className: `timeline-item journal-card journal-card--${entryTone(entry.type)}`, "data-search-record": `journal:${entry.id}`, onclick: open },
    h("div", { className: "timeline-item__meta" },
      h("span", { className: "badge-domain" }, tone(entryTone(entry.type)), ` ${typeLabel(entry.type)}`),
      h("span", { textContent: formatDay(entry.eventDate) })),
    h("strong", { className: "journal-card__title" }, entry.title, entry.importance === 3 ? h("span", { className: "importance-mark", textContent: " ★", ariaLabel: "High importance" }) : null),
    entry.description ? h("span", { className: "kpi-sub journal-card__excerpt", textContent: entry.description }) : null,
    (entry.category || (entry.tags || []).length) ? h("div", { className: "chip-row" },
      entry.category ? chip(entry.category, "chip--quiet") : null, ...(entry.tags || []).slice(0, 4).map((t) => chip(`#${t}`))) : null);
}

export const progressJournalView = {
  id: "progress", label: "Journal", title: "Journal — My Assistant",
  render() {
    const body = h("div", { className: "stack" }, loadingSkeleton(3));
    const state = { q: "", type: "all", category: "all", minImportance: 0, from: "", to: "", shown: PAGE };

    async function refresh() {
      try {
        const snapshot = await loadSnapshot();
        draw(snapshot);
        const pending = takeSearchOpen(["journal"]);
        const hit = pending && snapshot.journal.find((e) => e.id === pending.id);
        if (hit) openEntryDetail(hit, snapshot, { onChange: refresh });
      } catch (e) {
        body.replaceChildren(errorCard("Storage error", e.message, refresh));
      }
    }

    function draw(snapshot) {
      const today = localToday();
      const entries = snapshot.journal;
      const create = () => openEntryForm(snapshot, null, { onSaved: refresh });
      const head = h("div", { className: "view-actions" },
        h("button", { type: "button", className: "btn btn--primary", textContent: "New entry", onclick: create }));
      if (!entries.length) {
        body.replaceChildren(head, emptyState({
          title: "Your journal is empty",
          description: "Record achievements, reflections, and important moments as they happen. A title and a date are enough. Entries stay on this device and feed the Reality Check.",
          actionLabel: "Write the first entry", onAction: create
        }));
        return;
      }
      const insights = journalInsights(entries, today);
      const insightPanel = h("section", { className: "panel" },
        h("h2", { className: "section-heading", textContent: "Insights" }),
        h("div", { className: "stat-grid" },
          statCard("This month", String(insights.thisMonth), insights.thisMonth === 1 ? "entry" : "entries"),
          statCard("Last 30 days", String(insights.last30), insights.last30 === 1 ? "entry" : "entries"),
          statCard("Most active", insights.topTypes[0]?.label || "—", insights.topTypes.length ? insights.topTypes.map((t) => `${t.label} ${t.count}`).join(" · ") + " (90 days)" : "No entries in 90 days")),
        barChart(insights.months.map((m) => ({ label: formatMonth(m.month), short: formatMonth(m.month).slice(0, 3), value: m.count, muted: m.month === today.slice(0, 7) })),
          { caption: "Entries per month, last 12 months. The current month is still running." }),
        insights.achievements.length ? h("div", { className: "stack-xs" },
          h("p", { className: "section-heading", textContent: "Important achievements" }),
          ...insights.achievements.slice(0, 3).map((e) => h("button", { type: "button", className: "link-row", onclick: () => openEntryDetail(e, snapshot, { onChange: refresh }) },
            h("span", { textContent: e.title }), h("span", { className: "kpi-sub", textContent: formatDay(e.eventDate) })))) : null,
        snapshot.milestones.some((m) => m.status === "completed") ? h("div", { className: "stack-xs" },
          h("p", { className: "section-heading", textContent: "Recent milestones" }),
          ...snapshot.milestones.filter((m) => m.status === "completed" && m.completedDate).sort((a, b) => b.completedDate.localeCompare(a.completedDate)).slice(0, 3)
            .map((m) => h("a", { className: "link-row", href: "#/milestones" }, h("span", { textContent: m.title }), h("span", { className: "kpi-sub", textContent: formatDay(m.completedDate) })))) : null);

      const search = textInput("q", state.q, { type: "search", placeholder: "Title, description, tag", ariaLabel: "Search journal" });
      const type = selectInput("type", [["all", "All types"], ...ENTRY_TYPES], state.type, { ariaLabel: "Type" });
      const category = selectInput("category", [["all", "All categories"], ...categoriesOf(entries).map((c) => [c, c])], state.category, { ariaLabel: "Category" });
      const importance = selectInput("importance", [[0, "Any importance"], [1, "Low or higher"], [2, "Medium or higher"], [3, "High only"]], state.minImportance, { ariaLabel: "Importance" });
      const from = dateInput("from", state.from, { ariaLabel: "From" });
      const to = dateInput("to", state.to, { ariaLabel: "To" });
      const quick = h("div", { className: "tab-bar" }, ...[["30d", "30 days"], ["90d", "90 days"], ["12m", "12 months"], ["all", "All time"]].map(([id, label]) =>
        h("button", { type: "button", className: "btn", textContent: label, onclick: () => {
          [state.from, state.to] = id === "all" ? ["", ""] : presetRange(id, today);
          from.value = state.from; to.value = state.to; state.shown = PAGE; paintList();
        } })));
      const clear = h("button", { type: "button", className: "btn", textContent: "Clear filters", onclick: () => {
        Object.assign(state, { q: "", type: "all", category: "all", minImportance: 0, from: "", to: "", shown: PAGE });
        draw(snapshot);
      } });
      const filters = h("section", { className: "panel" },
        h("h2", { className: "section-heading", textContent: "Find entries" }),
        h("div", { className: "filter-grid" }, field("Search", search), field("Type", type), field("Category", category), field("Importance", importance), field("From", from), field("To", to)),
        h("div", { className: "row row--plain" }, quick, clear));
      const list = h("div", { className: "stack" });
      const count = h("p", { className: "kpi-sub", role: "status" });

      function paintList() {
        const found = filterEntries(entries, state);
        count.textContent = `${found.length} of ${entries.length} ${entries.length === 1 ? "entry" : "entries"}`;
        if (!found.length) {
          list.replaceChildren(h("p", { className: "empty-state", textContent: "No entries match these filters. Clear the filters to see everything." }));
          return;
        }
        const groups = new Map();
        for (const e of found.slice(0, state.shown)) {
          const key = String(e.eventDate).slice(0, 7);
          groups.set(key, [...(groups.get(key) || []), e]);
        }
        setChildren(list, 
          ...[...groups].map(([month, items]) => h("section", { className: "timeline-group journal-month" },
            h("div", { className: "timeline-group__header" },
              h("h2", { className: "section-heading", textContent: formatMonth(month) }),
              h("span", { className: "kpi-sub", textContent: `${items.length} shown` })),
            h("div", { className: "timeline" }, ...items.map((e) => entryCard(e, () => openEntryDetail(e, snapshot, { onChange: refresh })))))),
          found.length > state.shown ? h("button", { type: "button", className: "btn", textContent: `Show ${Math.min(PAGE, found.length - state.shown)} more`, onclick: () => { state.shown += PAGE; paintList(); } }) : null);
      }

      let timer = 0;
      search.oninput = () => { clearTimeout(timer); timer = setTimeout(() => { state.q = search.value; state.shown = PAGE; paintList(); }, 120); };
      type.onchange = () => { state.type = type.value; state.shown = PAGE; paintList(); };
      category.onchange = () => { state.category = category.value; state.shown = PAGE; paintList(); };
      importance.onchange = () => { state.minImportance = Number(importance.value); state.shown = PAGE; paintList(); };
      from.onchange = () => { state.from = from.value; state.shown = PAGE; paintList(); };
      to.onchange = () => { state.to = to.value; state.shown = PAGE; paintList(); };
      paintList();
      setChildren(body, head, insightPanel, filters, count, list);
    }

    refresh();
    bindLive(body, refresh);
    bindSearchOpen(body, refresh);
    return view("Journal", body);
  }
};
