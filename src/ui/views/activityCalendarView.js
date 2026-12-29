import { h, view } from "./shared.js";
import { loadJournalData, events } from "../../journal/journal.js";
import { openOverlay } from "../components/overlay.js";
import { bindLive } from "../../core/live.js";
import { loadingState } from "../components/kit_signature.js";
import { personalEventsPanel } from "./personalEventsView.js";

const DOMAINS = ["All", "Finance", "Shopping", "Food", "Health", "Workouts", "Goals", "Milestones", "Reminders", "Planning", "Journal", "Events"];
const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

export const activityCalendarView = {
  id: "calendar", label: "Calendar", title: "Calendar — My Assistant",
  render() {
    const body = h("div", { className: "stack" }, loadingState("Loading calendar…"));
    const now = new Date();
    const todayKey = now.toLocaleDateString("en-CA");
    let y = now.getFullYear(), m = now.getMonth();
    let mode = "month";
    let domain = "All";
    let selected = todayKey;
    const reload = () => loadJournalData().then((data) => {
      const viewedEvents = () => {
        const from = mode === "year" ? `${y}-01-01` : `${y}-${String(m + 1).padStart(2, "0")}-01`;
        const to = mode === "year" ? `${y}-12-31` : `${y}-${String(m + 1).padStart(2, "0")}-${String(new Date(y, m + 1, 0).getDate()).padStart(2, "0")}`;
        return events(data, { from, to });
      };
      const filteredEvents = () => {
        const all = viewedEvents();
        return domain === "All" ? all : all.filter((e) => e.domain === domain);
      };
      const byDayMap = () => {
        const map = new Map();
        for (const e of filteredEvents()) map.set(e.date, [...(map.get(e.date) || []), e]);
        return map;
      };

      const openDay = (key, byDay) => {
        selected = key;
        const list = byDay.get(key) || [];
        const isFuture = key > todayKey;
        openOverlay(`Day: ${key}`, h("div", { className: "stack" },
          h("p", { className: "figure", textContent: list.length ? `${list.length} records` : "No records" }),
          ...(list.length
            ? list.map((ev) => h("div", { className: "timeline-item" },
              h("div", { className: "timeline-item__meta" }, h("span", { className: "badge-domain", textContent: ev.domain }), h("span", { textContent: ev.date })),
              h("strong", { textContent: ev.title }),
              h("span", { className: "kpi-sub", textContent: ev.detail || "No notes." })
            ))
            : [h("p", { className: "kpi-sub", textContent: isFuture ? "Future date — no records yet." : "No records logged for this day. Missing data is not the same as inactivity." })])
        ), undefined, { kind: "detail" });
      };

      const dayClass = (key, count) => {
        const cls = ["cal-day"];
        if (count >= 3) cls.push("cal-day--high");
        else if (count > 0) cls.push("cal-day--active");
        if (key === todayKey) cls.push("cal-day--today");
        if (key === selected) cls.push("cal-day--selected");
        return cls.join(" ");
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

        let activeDays = 0;
        if (mode === "month") {
          const labels = h("div", { className: "heatmap heatmap--labels" }, ...WEEKDAYS.map((d) => h("span", { className: "heatmap__label", textContent: d })));
          const grid = h("div", { className: "heatmap" });
          const pad = (new Date(y, m, 1).getDay() + 6) % 7;
          for (let i = 0; i < pad; i++) grid.append(h("span", { className: "cal-day cal-day--empty", ariaHidden: "true" }));
          const daysInMonth = new Date(y, m + 1, 0).getDate();
          for (let d = 1; d <= daysInMonth; d++) {
            const key = `${y}-${String(m + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
            const list = byDay.get(key) || [];
            if (list.length) activeDays++;
            grid.append(h("button", { type: "button", className: dayClass(key, list.length), textContent: `${d}${list.length ? ` (${list.length})` : ""}`, onclick: () => { openDay(key, byDay); draw(); } }));
          }
          body.replaceChildren(h("div", { className: "panel" }, controls, h("p", { className: "kpi-sub", textContent: `${MONTHS[m]} ${y} · ${activeDays} ${activeDays === 1 ? "day" : "days"} with records (${domain})` }), labels, grid));
        } else {
          const wrap = h("div", { className: "year-heatmap" });
          for (let month = 0; month < 12; month++) {
            const grid = h("div", { className: "heatmap heatmap--year" });
            const daysInMonth = new Date(y, month + 1, 0).getDate();
            for (let d = 1; d <= daysInMonth; d++) {
              const key = `${y}-${String(month + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
              const count = (byDay.get(key) || []).length;
              if (count > 0) activeDays++;
              grid.append(h("button", { type: "button", className: dayClass(key, count), title: `${key}: ${count ? `${count} records` : "no records"}`, textContent: count ? String(count) : "·", onclick: () => { openDay(key, byDay); draw(); } }));
            }
            wrap.append(h("div", { className: "year-month" }, h("p", { className: "section-heading", textContent: MONTHS[month] }), grid));
          }
          body.replaceChildren(h("div", { className: "panel" }, controls, h("p", { className: "kpi-sub", textContent: `Year ${y} · ${activeDays} ${activeDays === 1 ? "day" : "days"} with records (${domain}). Empty days mean no data, not inactivity.` }), wrap));
        }
      };
      draw();
    }).catch((e) => body.replaceChildren(h("p", { className: "warning", textContent: `Storage error: ${e.message}` })));
    reload();
    bindLive(body, reload);
    return view("Calendar", personalEventsPanel(), body);
  }
};
