import { h, view } from "./shared.js";
import { load, between } from "../../finance/service.js";
import { formatAmount, BASE_CURRENCY } from "../../finance/money.js";
import { loadJournalData, events } from "../../journal/journal.js";
import { all, save } from "../../health/records.js";
import { periodRange } from "../components/period.js";
import { present } from "../components/presentation.js";
import { toast } from "../components/overlay.js";

const row = (a, b) => h("div", { className: "row" }, h("span", { textContent: a }), h("strong", { textContent: b }));
function deltaPct(curr, prev) {
  if (!prev) return curr ? "New (no prior)" : "No data";
  const diff = Number(curr - prev);
  const pct = Math.round((diff / Number(prev)) * 100);
  return `${pct >= 0 ? "+" : ""}${pct}%`;
}

export const weeklyReviewView = {
  id: "review", label: "Weekly Review", title: "Weekly Review — My Assistant",
  render() {
    const body = h("div", { className: "stack" }, h("p", { textContent: "Loading…" }));
    const draw = async () => {
      const [fin, jData, meta] = await Promise.all([load(), loadJournalData(), all("meta")]);
      const now = new Date();
      const prevDate = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 7, 12);
      const [from, to] = periodRange("week", now);
      const [pFrom, pTo] = periodRange("week", prevDate);

      const fCurr = between(fin, from, to, BASE_CURRENCY);
      const fPrev = between(fin, pFrom, pTo, BASE_CURRENCY);
      const allEvs = events(jData);
      const evs = allEvs.filter((e) => e.date >= from && e.date <= to);
      const prevEvs = allEvs.filter((e) => e.date >= pFrom && e.date <= pTo);

      const workouts = evs.filter((e) => e.domain === "Workouts").length;
      const prevWorkouts = prevEvs.filter((e) => e.domain === "Workouts").length;
      const foodLogs = evs.filter((e) => e.domain === "Food").length;
      const prevFoodLogs = prevEvs.filter((e) => e.domain === "Food").length;

      const archive = meta
        .filter((m) => m.id.startsWith("review:"))
        .sort((a, b) => b.periodTo.localeCompare(a.periodTo));

      const snapshot = {
        id: `review:${from}:${to}`,
        periodFrom: from,
        periodTo: to,
        savedAt: new Date().toISOString(),
        incomeMinor: String(fCurr.income),
        expenseMinor: String(fCurr.expense),
        flowMinor: String(fCurr.flow),
        foodLogs,
        workouts,
        eventsCount: evs.length
      };

      const openSlides = () => present(`Weekly Review (${from} to ${to})`, [
        { title: "Your Week", render: () => [h("p", { className: "figure", textContent: `${evs.length} events` }), h("p", { textContent: `${from} to ${to} (vs ${deltaPct(BigInt(evs.length), BigInt(prevEvs.length))})` })] },
        { title: "Financial Performance (EUR)", render: () => [
          row("Income", formatAmount(fCurr.income, BASE_CURRENCY)),
          row("Expenses", `${formatAmount(fCurr.expense, BASE_CURRENCY)} (${deltaPct(fCurr.expense, fPrev.expense)})`),
          row("Cash flow", formatAmount(fCurr.flow, BASE_CURRENCY))
        ] },
        { title: "Health & Activity", render: () => [
          row("Food entries", `${foodLogs} (${deltaPct(BigInt(foodLogs), BigInt(prevFoodLogs))})`),
          row("Workouts completed", `${workouts} (${deltaPct(BigInt(workouts), BigInt(prevWorkouts))})`)
        ] },
        { title: "Previous Week Baseline", render: () => [
          row("Period", `${pFrom} to ${pTo}`),
          row("Prev Expenses", formatAmount(fPrev.expense, BASE_CURRENCY)),
          row("Prev Events", String(prevEvs.length))
        ] }
      ]);

      const saveSnapshotBtn = h("button", {
        type: "button",
        className: "btn",
        textContent: "Save review snapshot",
        onclick: async () => {
          try {
            await save("meta", snapshot);
            toast("Weekly review saved to archive.");
            await draw();
          } catch (e) {
            toast(e.message, "error");
          }
        }
      });

      const archiveRows = archive.length
        ? archive.map((a) => h("div", { className: "row" },
            h("span", { textContent: `${a.periodFrom} to ${a.periodTo}` }),
            h("strong", { textContent: `${formatAmount(BigInt(a.flowMinor || 0), BASE_CURRENCY)} · ${a.workouts}w · ${a.foodLogs}f` })
          ))
        : [h("p", { textContent: "No saved weekly reviews yet." })];

      body.replaceChildren(
        h("div", { className: "panel" },
          h("h2", { className: "section-heading", textContent: `${from} to ${to}` }),
          row("Income (EUR)", formatAmount(fCurr.income, BASE_CURRENCY)),
          row("Expenses (EUR)", `${formatAmount(fCurr.expense, BASE_CURRENCY)} (${deltaPct(fCurr.expense, fPrev.expense)})`),
          row("Net cash flow (EUR)", formatAmount(fCurr.flow, BASE_CURRENCY)),
          row("Food entries logged", `${foodLogs} (${deltaPct(BigInt(foodLogs), BigInt(prevFoodLogs))})`),
          row("Workouts completed", `${workouts} (${deltaPct(BigInt(workouts), BigInt(prevWorkouts))})`),
          row("Total journal events", `${evs.length} (prev: ${prevEvs.length})`),
          h("div", { className: "row" },
            h("button", { type: "button", className: "btn", textContent: "Open Weekly Presentation", onclick: openSlides }),
            saveSnapshotBtn
          )
        ),
        h("div", { className: "panel" },
          h("h2", { className: "section-heading", textContent: `Saved Review Archive (${archive.length})` }),
          ...archiveRows
        )
      );
    };
    draw().catch((e) => body.replaceChildren(h("p", { textContent: `Storage error: ${e.message}` })));
    return view("Weekly Review", body);
  }
};
