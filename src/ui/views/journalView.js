import { h, view } from "./shared.js";
import { input, select, labeled } from "../components/forms.js";
import { periodPicker } from "../components/period.js";
import { loadJournalData, events } from "../../journal/journal.js";
import { confirmAction, openOverlay, toast } from "../components/overlay.js";
import { save, remove } from "../../health/records.js";
import { emit } from "../../core/events.js";
import { bindLive } from "../../core/live.js";
import { bindSearchOpen, takeSearchOpen } from "../../search/pending.js";
import { loadingState } from "../components/kit_signature.js";

function groupKey(dateStr, mode) {
  if (mode === "year") return dateStr.slice(0, 4);
  if (mode === "month") return dateStr.slice(0, 7);
  if (mode === "week") {
    const d = new Date(`${dateStr}T12:00:00`);
    const day = (d.getDay() + 6) % 7;
    d.setDate(d.getDate() - day);
    return `Week of ${d.toISOString().slice(0, 10)}`;
  }
  return dateStr;
}

export const journalView = {
  id: "journal", label: "Life Timeline", title: "Timeline & Journal — My Assistant",
  render() {
    const body = h("div", { className: "stack" }, loadingState("Loading timeline…"));

    async function refresh() {
      const data = await loadJournalData();
      const all = events(data).sort((a, b) => b.date.localeCompare(a.date));
      const journals = data.meta.filter((m) => m.id.startsWith("journal:"));
      const search = input("search", "Search timeline & journal");
      const domain = select("domain", "Area", ["All", "Finance", "Shopping", "Food", "Health", "Workouts", "Goals", "Journal", "Reminders", "Planning"].map((d) => [d, d]));
      const grouping = select("group", "Group by", [["day", "Day"], ["week", "Week"], ["month", "Month"], ["year", "Year"]]);
      const period = periodPicker(() => draw());
      const list = h("div", { className: "stack" });

      function openDetail(ev) {
        const entry = journals.find((j) => j.id === ev.id);
        const actions = [];
        if (entry) {
          actions.push(h("button", { type: "button", className: "btn", textContent: "Edit", onclick: () => {
            title.value = entry.title; note.value = entry.body; date.value = entry.date; mood.value = entry.mood || "";
            editingId = entry.id;
          } }));
          actions.push(h("button", { type: "button", className: "btn btn--danger", textContent: "Delete", onclick: async () => {
            if (!(await confirmAction("Delete journal entry", "This note will be removed from this device.", "Delete"))) return;
            try { await remove("meta", entry.id); emit("journal.updated", { id: entry.id }); toast("Journal entry deleted."); await refresh(); }
            catch (e) { toast(e.message, "error"); }
          } }));
        }
        openOverlay(`${ev.domain} · ${ev.date}`, h("div", { className: "stack" },
          h("h3", { className: "panel__title", textContent: ev.title }),
          h("p", { textContent: ev.detail || "No additional details." }),
          entry?.mood ? h("p", { className: "kpi-sub", textContent: `Mood: ${entry.mood}` }) : h("span"),
          h("p", { className: "kpi-sub", textContent: `Recorded on ${ev.date}` }),
          ...actions
        ));
      }

      function draw() {
        const [from, to] = period.range();
        const q = search.value.trim().toLowerCase();
        const found = all.filter((e) => e.date >= from && e.date <= to &&
          (domain.value === "All" || e.domain === domain.value) &&
          `${e.title} ${e.detail}`.toLowerCase().includes(q));

        if (!found.length) {
          list.replaceChildren(h("div", { className: "empty-state", textContent: "No events match this period or filter." }));
          return;
        }

        const groups = new Map();
        for (const ev of found) {
          const k = groupKey(ev.date, grouping.value);
          groups.set(k, [...(groups.get(k) || []), ev]);
        }

        const nodes = [];
        for (const [k, items] of groups.entries()) {
          nodes.push(h("section", { className: "panel timeline-group" },
            h("div", { className: "timeline-group__header" },
              h("h2", { className: "section-heading", textContent: k }),
              h("span", { className: "kpi-sub", textContent: `${items.length} events` })
            ),
            ...items.slice(0, 60).map((ev) => h("button", {
              type: "button", className: "timeline-item", onclick: () => openDetail(ev)
            },
              h("div", { className: "timeline-item__meta" },
                h("span", { className: "badge-domain", textContent: ev.domain }),
                h("span", { textContent: ev.date })
              ),
              h("strong", { textContent: ev.title }),
              ...(ev.detail ? [h("span", { className: "kpi-sub", textContent: ev.detail })] : [])
            ))
          ));
        }
        list.replaceChildren(...nodes);
      }

      search.oninput = draw;
      domain.onchange = draw;
      grouping.onchange = draw;
      draw();
      const title = input("title", "Journal title");
      const note = h("textarea", { name: "body", className: "field", ariaLabel: "Journal entry", placeholder: "Write a private note. It stays on this device." });
      const date = h("input", { type: "date", name: "date", className: "field", ariaLabel: "Journal date", value: new Date().toLocaleDateString("en-CA") });
      const mood = input("mood", "Mood, optional");
      let editingId = null;
      const pending = takeSearchOpen(["journal"]);
      const entry = pending && journals.find((j) => j.id === pending.id);
      if (entry) {
        title.value = entry.title;
        note.value = entry.body;
        date.value = entry.date;
        mood.value = entry.mood || "";
        editingId = entry.id;
      }
      body.replaceChildren(
        h("div", { className: "panel stack journal-editor" },
          h("h2", { className: "section-heading", textContent: "Journal" }),
          h("p", { className: "kpi-sub", textContent: "Journal notes stay in this browser. They are not sent to any server." }),
          labeled(date, "Date"), labeled(title, "Title"), labeled(mood, "Mood, optional"), labeled(note, "Note"),
          h("button", { type: "button", className: "btn btn--primary", textContent: "Save journal entry", onclick: async () => {
            try {
              if (!title.value.trim() || !note.value.trim()) throw new Error("Enter a title and a note.");
              if (!/^\d{4}-\d{2}-\d{2}$/.test(date.value)) throw new Error("Choose a valid date.");
              const id = editingId || `journal:${crypto.randomUUID()}`;
              await save("meta", { id, date: date.value, title: title.value.trim(), body: note.value.trim(), mood: mood.value.trim(), tags: [], updatedAt: new Date().toISOString() });
              emit("journal.updated", { id });
              toast(editingId ? "Journal entry updated." : "Journal entry saved.");
              await refresh();
            } catch (e) { toast(e.message, "error"); }
          } })
        ),
        h("div", { className: "panel" },
          h("div", { className: "row" }, labeled(search, "Search"), labeled(domain, "Area"), labeled(grouping, "Group by")),
          period.element
        ),
        list
      );
    }

    refresh().catch((e) => body.replaceChildren(h("p", { className: "warning", textContent: `Storage error: ${e.message}` })));
    bindLive(body, refresh);
    bindSearchOpen(body, refresh);
    return view("Timeline & Journal", body);
  }
};
