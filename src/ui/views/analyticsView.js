import { h, view } from "./shared.js";
import { readStores } from "../../progress/store.js";
import { lifeReport } from "../../analytics/life.js";
import { todayIso } from "../../core/locale.js";
import { bindLive } from "../../core/live.js";
import { loadingState } from "../components/kit_signature.js";

const STORES = ["operations", "ledger_transactions", "savings_allocations", "tasks", "workout_sessions", "habit_completions", "journal_entries", "milestones", "meta"];

export const analyticsView = {
  id: "analytics", label: "Life Analytics", title: "Life Analytics — My Assistant",
  render() {
    const body = h("div", { className: "stack" }, loadingState("Counting stored records…"));
    let days = 30;
    const draw = async () => {
      const data = await readStores(STORES);
      const report = lifeReport(data, todayIso(), days);
      body.replaceChildren(
        h("div", { className: "inline" },
          ...[[7, "7 days"], [30, "30 days"], [180, "6 months"]].map(([value, label]) => {
            const btn = h("button", { type: "button", className: `btn${days === value ? " btn--primary" : ""}`, textContent: label, onclick: () => { days = value; draw(); } });
            return btn;
          })),
        h("p", { className: "kpi-sub", textContent: `${report.from} to ${report.to}. Counts come from records on this device. There is no personal score.` }),
        ...report.sentences.map((text) => h("p", { textContent: text })),
        h("div", { className: "stat-grid" },
          stat("Tasks finished", report.counts.tasksDone),
          stat("Workouts", report.counts.workouts),
          stat("Habit marks", report.counts.habitMarks),
          stat("Journal entries", report.counts.journal),
          stat("Active goals", report.counts.activeGoals)
        )
      );
    };
    const stat = (label, value) => h("div", { className: "stat-card" }, h("span", { className: "kpi-sub", textContent: label }), h("strong", { className: "kpi-value", textContent: String(value) }));
    draw().catch((e) => body.replaceChildren(h("p", { className: "warning", textContent: e.message })));
    bindLive(body, draw);
    return view("Life Analytics", body);
  }
};
