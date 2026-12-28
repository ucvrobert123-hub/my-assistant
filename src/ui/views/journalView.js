import { h, view } from "./shared.js";
import { input, select, labeled } from "../components/forms.js";
import { periodPicker } from "../components/period.js";
import { loadJournalData, events } from "../../journal/journal.js";
import { openOverlay } from "../components/overlay.js";
import { bindLive } from "../../core/live.js";
import { bindSearchOpen, queueSearchOpen, takeSearchOpen } from "../../search/pending.js";
import { loadingState } from "../components/kit_signature.js";
import { setChildren } from "../progress/parts.js";
import { foldText, matchesWords } from "../../progress/store.js";

function groupKey(dateStr, mode) {
  if (mode === "year") return dateStr.slice(0, 4);
  if (mode === "month") return dateStr.slice(0, 7);
  if (mode === "week") {
    const d = new Date(`${dateStr}T12:00:00`);
    const day = (d.getDay() + 6) % 7;
    d.setDate(d.getDate() - day);
    return `Week of ${d.toLocaleDateString("en-CA")}`;
  }
  return dateStr;
}

function openIn(kind, id, hash) {
  queueSearchOpen(kind, id);
  location.hash = hash;
}

export const journalView = {
  id: "journal", label: "Life Timeline", title: "Life Timeline — My Assistant",
  render() {
    const body = h("div", { className: "stack" }, loadingState("Loading timeline…"));

    async function refresh() {
      const data = await loadJournalData();
      const all = events(data).sort((a, b) => b.date.localeCompare(a.date));
      const search = input("search", "Search timeline");
      const domain = select("domain", "Area", ["All", "Finance", "Shopping", "Food", "Health", "Workouts", "Goals", "Milestones", "Journal", "Reminders", "Planning"].map((d) => [d, d]));
      const grouping = select("group", "Group by", [["day", "Day"], ["week", "Week"], ["month", "Month"], ["year", "Year"]]);
      const period = periodPicker(() => draw());
      const list = h("div", { className: "stack" });

      function openDetail(ev) {
        if (ev.domain === "Journal") return openIn("journal", ev.id, "#/progress");
        if (ev.domain === "Milestones") return openIn("milestone", ev.id, "#/milestones");
        openOverlay(`${ev.domain} · ${ev.date}`, h("div", { className: "stack" },
          h("h3", { className: "panel__title", textContent: ev.title }),
          h("p", { textContent: ev.detail || "No additional details." }),
          h("p", { className: "kpi-sub", textContent: `Recorded on ${ev.date}` })
        ));
      }

      function draw() {
        const [from, to] = period.range();
        const q = foldText(search.value.trim());
        const found = all.filter((e) => e.date >= from && e.date <= to &&
          (domain.value === "All" || e.domain === domain.value) &&
          matchesWords(`${e.title} ${e.detail}`, q));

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
      const pending = takeSearchOpen(["journal"]);
      if (pending) openIn("journal", pending.id, "#/progress");
      setChildren(body, 
        h("div", { className: "panel stack-xs" },
          h("h2", { className: "section-heading", textContent: "Journal" }),
          h("p", { className: "kpi-sub", textContent: "Journal entries, including notes written before Personal OS, are written and edited in the Progress Journal. They still appear here in the timeline." }),
          h("div", { className: "row row--plain" }, h("a", { className: "ghost-link", href: "#/progress", textContent: "Open Progress Journal" }))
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
    return view("Life Timeline", body);
  }
};
