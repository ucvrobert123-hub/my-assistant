import { h, view } from "./shared.js";
import { emptyState, loadingSkeleton, errorCard } from "../components/kit_signature.js";
import { bindLive } from "../../core/live.js";
import { loadSnapshot } from "../../progress/snapshot.js";
import { buildRealityCheck } from "../../progress/reality.js";
import { formatDay, localToday } from "../../progress/dates.js";
import { queueSearchOpen } from "../../search/pending.js";
import { setChildren } from "../progress/parts.js";

const basis = (o) => [o.period.label, `Source: ${o.source}`, o.records != null ? `${o.records} ${o.records === 1 ? "record" : "records"} included` : ""].filter(Boolean).join(" · ");

function observation(o) {
  return h("li", { className: "observation" },
    h("p", { className: "observation__text", textContent: o.text }),
    h("p", { className: "kpi-sub", textContent: basis(o) }));
}

const method = (text) => text ? h("details", { className: "reality-method" },
  h("summary", { textContent: "How this is calculated" }),
  h("p", { className: "kpi-sub", textContent: text })) : null;

export const realityView = {
  id: "reality", label: "Reality Check", title: "Reality Check — My Assistant",
  render() {
    const body = h("div", { className: "stack" }, loadingSkeleton(3));

    async function refresh() {
      try {
        const today = localToday();
        const report = buildRealityCheck(await loadSnapshot(), today);
        if (!report.areas.length) {
          body.replaceChildren(emptyState({
            title: "Not enough records yet",
            description: "The Reality Check only describes what is stored on this device: finance entries, habits, milestones, workouts, journal entries, and weight. Once you record some of these, plain statements with their period and source appear here.",
            actionLabel: "Write a journal entry", onAction: () => { location.hash = "#/progress"; }
          }));
          return;
        }
        setChildren(body, 
          h("p", { className: "kpi-sub reality-intro", textContent: `Built on ${formatDay(today)} from records stored on this device. No estimates, no external data. A section appears only when it has records, and two periods are compared only when both are complete and covered by your records.` }),
          h("div", { className: "reality-grid" }, ...report.areas.map((area) => h("section", { className: "panel" },
            h("div", { className: "row row--plain" },
              h("h2", { className: "section-heading", textContent: area.title }),
              h("a", { className: "ghost-link ghost-link--small", href: area.href, textContent: "Open" })),
            h("ul", { className: "observation-list" }, ...area.observations.map(observation)),
            method(area.method)))),
          report.comparisons.length ? h("section", { className: "panel" },
            h("h2", { className: "section-heading", textContent: "Comparisons" }),
            h("ul", { className: "observation-list" }, ...report.comparisons.map((c) => h("li", { className: "observation" },
              h("p", { className: "observation__label", textContent: c.label }),
              h("p", { className: "observation__text", textContent: c.text }),
              h("p", { className: "kpi-sub", textContent: basis(c) }))),
            method("Two periods are compared only when they have the same number of days and your records in that area already existed on the first day of the earlier period. Otherwise a gap in the records could look like a decline, so no comparison is shown.")))
            : h("p", { className: "kpi-sub", textContent: "Comparisons appear once your records cover two complete periods of the same length. Until then nothing is compared, so a gap in your records cannot look like a decline." }),
          report.recent.length ? h("section", { className: "panel" },
            h("h2", { className: "section-heading", textContent: "Recent achievements, last 90 days" }),
            ...report.recent.map((r) => h("button", {
              type: "button", className: "link-row",
              onclick: () => { queueSearchOpen(r.kind, r.id); location.hash = r.kind === "milestone" ? "#/milestones" : "#/progress"; }
            }, h("span", { textContent: r.title }), h("span", { className: "kpi-sub", textContent: `${r.detail} · ${formatDay(r.date)}` })))) : null
        );
      } catch (e) {
        body.replaceChildren(errorCard("Storage error", e.message, refresh));
      }
    }

    refresh();
    bindLive(body, refresh);
    return view("Reality Check", body);
  }
};
