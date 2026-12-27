import { h, view } from "./shared.js";
import { input, select } from "../components/forms.js";
import { periodPicker } from "../components/period.js";
import { loadJournalData, events } from "../../journal/journal.js";
import { openOverlay } from "../components/overlay.js";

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
  id: "journal", label: "Life Timeline", title: "Life Timeline — My Assistant",
  render() {
    const body = h("div", { className: "stack" }, h("p", { textContent: "Loading timeline…" }));
    loadJournalData().then((data) => {
      const all = events(data).sort((a, b) => b.date.localeCompare(a.date));
      const search = input("search", "Search timeline & journal");
      const domain = select("domain", "Area", ["All", "Finance", "Shopping", "Food", "Health", "Workouts", "Goals"].map((d) => [d, d]));
      const grouping = select("group", "Group by", [["day", "Day"], ["week", "Week"], ["month", "Month"], ["year", "Year"]]);
      const period = periodPicker(() => draw());
      const list = h("div", { className: "stack" });

      function openDetail(ev) {
        openOverlay(`${ev.domain} · ${ev.date}`, h("div", { className: "stack" },
          h("h3", { className: "panel__title", textContent: ev.title }),
          h("p", { textContent: ev.detail || "No additional details." }),
          h("p", { className: "kpi-sub", textContent: `Recorded on ${ev.date}` })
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
              ev.detail ? h("span", { className: "kpi-sub", textContent: ev.detail }) : null
            ))
          ));
        }
        list.replaceChildren(...nodes);
      }

      search.oninput = draw;
      domain.onchange = draw;
      grouping.onchange = draw;
      draw();
      body.replaceChildren(
        h("div", { className: "panel" },
          h("div", { className: "row" }, search, domain, grouping),
          period.el
        ),
        list
      );
    }).catch((e) => body.replaceChildren(h("p", { className: "warning", textContent: `Storage error: ${e.message}` })));
    return view("Life Timeline", body);
  }
};
