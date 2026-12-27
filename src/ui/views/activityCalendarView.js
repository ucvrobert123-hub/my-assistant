import { h, view } from "./shared.js";
import { loadJournalData, events } from "../../journal/journal.js";
import { present } from "../components/presentation.js";

const DOMAINS = ["All", "Finance", "Shopping", "Food", "Health", "Workouts", "Goals"];

export const activityCalendarView = {
  id: "calendar", label: "Activity Calendar", title: "Activity Calendar — My Assistant",
  render() {
    const body = h("div", { className: "stack" }, h("p", { textContent: "Loading calendar…" }));
    loadJournalData().then((data) => {
      const all = events(data);
      const now = new Date();
      const todayKey = now.toLocaleDateString("en-CA");
      let y = now.getFullYear(), m = now.getMonth();
      let mode = "month";
      let domain = "All";

      const filteredEvents = () => domain === "All" ? all : all.filter((e) => e.domain === domain);
      const byDayMap = () => {
        const map = new Map();
        for (const e of filteredEvents()) map.set(e.date, [...(map.get(e.date) || []), e]);
        return map;
      };

      const openDay = (key, byDay) => {
        const list = byDay.get(key) || [];
        const isFuture = key > todayKey;
        const slides = list.length
          ? [
              { title: "Daily Summary", render: () => [h("p", { className: "figure", textContent: `${list.length} records` }), h("p", { className: "kpi-sub", textContent: key })] },
              ...list.slice(0, 8).map((ev) => ({
                title: `${ev.domain} · ${ev.date}`,
                render: () => [h("h4", { className: "panel__title", textContent: ev.title }), h("p", { textContent: ev.detail || "No notes." })]
              }))
            ]
          : [{ title: isFuture ? "No data yet" : "No records", render: () => [h("p", { className: "kpi-sub", textContent: isFuture ? "Future date — no records yet." : "No records logged for this day. Missing data is not the same as inactivity." })] }];
        present(`Day: ${key}`, slides);
      };

      const draw = () => {
        const byDay = byDayMap();
        const domainSelect = h("select", {
          className: "field", ariaLabel: "Filter domain",
          onchange: (e) => { domain = e.target.value; draw(); }
        }, ...DOMAINS.map((d) => h("option", { value: d, selected: d === domain, textContent: d })));

        const controls = h("div", { className: "row" },
          h("button", { type: "button", className: "btn", textContent: "‹ Prev", onclick: () => { if (mode === "month") { m--; if (m < 0) { m = 11; y--; } } else y--; draw(); } }),
          h("button", { type: "button", className: "btn", "aria-pressed": String(mode === "month"), textContent: "Month", onclick: () => { mode = "month"; draw(); } }),
          h("button", { type: "button", className: "btn", "aria-pressed": String(mode === "year"), textContent: "Year", onclick: () => { mode = "year"; draw(); } }),
          h("button", { type: "button", className: "btn", textContent: "Next ›", onclick: () => { if (mode === "month") { m++; if (m > 11) { m = 0; y++; } } else y++; draw(); } }),
          domainSelect
        );

        const grid = h("div", { className: "heatmap" });
        let activeDays = 0;
        if (mode === "month") {
          const daysInMonth = new Date(y, m + 1, 0).getDate();
          for (let d = 1; d <= daysInMonth; d++) {
            const key = `${y}-${String(m + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
            const list = byDay.get(key) || [];
            if (list.length) activeDays++;
            const cls = list.length >= 3 ? "cal-day cal-day--high" : list.length > 0 ? "cal-day cal-day--active" : "cal-day";
            grid.append(h("button", { type: "button", className: cls, textContent: `${d}${list.length ? ` (${list.length})` : ""}`, onclick: () => openDay(key, byDay) }));
          }
          body.replaceChildren(h("div", { className: "panel" }, controls, h("p", { className: "kpi-sub", textContent: `${y}-${String(m + 1).padStart(2, "0")} · ${activeDays} active days (${domain})` }), grid));
        } else {
          const start = new Date(y, 0, 1, 12);
          const end = new Date(y, 11, 31, 12);
          for (let dt = new Date(start); dt <= end; dt.setDate(dt.getDate() + 1)) {
            const key = dt.toLocaleDateString("en-CA");
            const count = (byDay.get(key) || []).length;
            if (count > 0) activeDays++;
            const cls = count >= 3 ? "cal-day cal-day--high" : count > 0 ? "cal-day cal-day--active" : "cal-day";
            grid.append(h("button", { type: "button", className: cls, title: `${key}: ${count}`, textContent: count ? String(count) : "·", onclick: () => openDay(key, byDay) }));
          }
          body.replaceChildren(h("div", { className: "panel" }, controls, h("p", { className: "kpi-sub", textContent: `Year ${y} · ${activeDays} active days (${domain})` }), grid));
        }
      };
      draw();
    }).catch((e) => body.replaceChildren(h("p", { className: "warning", textContent: `Storage error: ${e.message}` })));
    return view("Activity Calendar", body);
  }
};
