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
import { formatDay, formatMonth, weekStart, isValidIso, fromIso } from "../../progress/dates.js";

const WEEKDAY = new Intl.DateTimeFormat("en-GB", { weekday: "long" });
const SPACE = { Finance: "money", Shopping: "money", Food: "health", Health: "health", Workouts: "health", Goals: "progress", Milestones: "progress", Journal: "progress", Reminders: "plan", Planning: "plan", Events: "plan" };
const AREA_LABEL = { Finance: "Money", Planning: "Plan", Events: "Events" };

function groupKey(dateStr, mode) {
  if (!isValidIso(dateStr)) return "Undated";
  if (mode === "year") return dateStr.slice(0, 4);
  if (mode === "month") return formatMonth(dateStr);
  if (mode === "week") return `Week of ${formatDay(weekStart(dateStr))}`;
  return `${WEEKDAY.format(fromIso(dateStr))}, ${formatDay(dateStr)}`;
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
      const search = input("search", "Search timeline");
      const domain = select("domain", "Area", ["All", "Finance", "Shopping", "Food", "Health", "Workouts", "Goals", "Milestones", "Journal", "Reminders", "Planning", "Events"].map((d) => [d, AREA_LABEL[d] || d]));
      const grouping = select("group", "Group by", [["day", "Day"], ["week", "Week"], ["month", "Month"], ["year", "Year"]]);
      const period = periodPicker(() => draw());
      const list = h("div", { className: "stack" });

      function openDetail(ev) {
        if (ev.domain === "Journal") return openIn("journal", ev.id, "#/progress");
        if (ev.domain === "Milestones") return openIn("milestone", ev.id, "#/milestones");
        openOverlay(`${AREA_LABEL[ev.domain] || ev.domain} · ${formatDay(ev.date) || ev.date}`, h("div", { className: "stack" },
          h("h3", { className: "panel__title", textContent: ev.title }),
          h("p", { textContent: ev.detail || "No additional details." }),
          h("p", { className: "kpi-sub", textContent: `Dated ${formatDay(ev.date) || ev.date}` })
        ));
      }

      function draw() {
        const [from, to] = period.range();
        const all = events(data, { from, to }).sort((a, b) => String(b.date || "").localeCompare(String(a.date || "")));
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
              h("span", { className: "kpi-sub", textContent: `${items.length} ${items.length === 1 ? "event" : "events"}` })
            ),
            ...items.slice(0, 60).map((ev) => h("button", {
              type: "button", className: "timeline-item", "data-space": SPACE[ev.domain] || "system", onclick: () => openDetail(ev)
            },
              h("div", { className: "timeline-item__meta" },
                h("span", { className: "badge-domain", textContent: AREA_LABEL[ev.domain] || ev.domain }),
                grouping.value === "day" ? null : h("span", { textContent: formatDay(ev.date) || ev.date })
              ),
              h("strong", { textContent: ev.title.charAt(0).toUpperCase() + ev.title.slice(1) }),
              ...(ev.detail ? [h("span", { className: "kpi-sub", textContent: ev.detail })] : [])
            )),
            items.length > 60 ? h("p", { className: "kpi-sub", textContent: `Showing 60 of ${items.length}. Narrow the period or search to see the rest.` }) : null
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
        h("div", { className: "panel stack" },
          h("div", { className: "filter-grid" }, labeled(search, "Search"), labeled(domain, "Area"), labeled(grouping, "Group by")),
          period.element,
          h("p", { className: "kpi-sub" }, "Everything you recorded, by date. Journal entries are written and edited in the ", h("a", { href: "#/progress", textContent: "Journal" }), ".")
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
