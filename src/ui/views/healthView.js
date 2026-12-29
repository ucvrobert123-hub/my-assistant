import { h, view } from "./shared.js";
import { button } from "./kit.js";
import { foodView } from "./foodView.js";
import { workoutView } from "./workoutView.js";
import { profileView } from "./profileView.js";
import { fitnessProgressView } from "./fitnessProgressView.js";
import { all } from "../../health/records.js";
import { loadFood, totals } from "../../health/nutrition.js";
import { openMenu } from "../components/overlay.js";
import { bindSearchOpen, peekSearchOpen } from "../../search/pending.js";
import { loadingState, svgSparkline } from "../components/kit_signature.js";
import { todayIso } from "../../core/locale.js";
import { bindLive } from "../../core/live.js";

const tabs = [["Food", () => foodView.render()], ["Workouts", workoutView], ["Profile", profileView], ["Progress", fitnessProgressView]];
let current = 0;

export const healthView = {
  id: "health", label: "Health", title: "Health — My Assistant",
  render() {
    const summary = h("section", { className: "panel" }, loadingState("Loading health summary…"));
    const bar = h("div", { className: "tab-bar" });
    const host = h("div", { className: "stack" });

    const paintSummary = async () => {
      const today = todayIso();
      const [meta, food, programs, sessions] = await Promise.all([
        all("meta"), loadFood(), all("workout_programs"), all("workout_sessions")
      ]);
      const weights = meta.filter((m) => m.id.startsWith("weight:")).sort((a, b) => a.date.localeCompare(b.date));
      const meals = food.meal_logs.filter((l) => l.date === today);
      const dayTotals = totals(meals);
      const kcal = Math.round(dayTotals.kcal.value / 100);
      const protein = Math.round(dayTotals.protein.value / 100);
      const doneToday = sessions.filter((s) => s.status === "completed" && s.date === today);
      summary.replaceChildren(
        h("div", { className: "row" },
          h("h2", { className: "section-heading", textContent: "Today in Health" }),
          button("Health actions", () => openMenu("Health actions", [
            ["Record weight", () => show(2)],
            ["Log food", () => show(0)],
            ["Open workouts", () => show(1)]
          ]))
        ),
        h("div", { className: "stat-grid" },
          h("button", { type: "button", className: "stat-card", onclick: () => show(2) },
            h("span", { className: "kpi-sub", textContent: "Latest weight" }),
            h("strong", { className: "kpi-value", textContent: weights.length ? `${weights.at(-1).kg} kg` : "—" }),
            h("span", { className: "kpi-sub", textContent: weights.length ? weights.at(-1).date : "No weight logs yet" })
          ),
          h("button", { type: "button", className: "stat-card", onclick: () => show(0) },
            h("span", { className: "kpi-sub", textContent: "Food today" }),
            h("strong", { className: "kpi-value", textContent: `${kcal} kcal` }),
            h("span", { className: "kpi-sub", textContent: `${meals.length} entries · protein ${protein} g` })
          ),
          h("button", { type: "button", className: "stat-card", onclick: () => show(1) },
            h("span", { className: "kpi-sub", textContent: "Workouts today" }),
            h("strong", { className: "kpi-value", textContent: String(doneToday.length) }),
            h("span", { className: "kpi-sub", textContent: `${programs.length} programs` })
          )
        ),
        meals.length
          ? h("div", { className: "stack" }, ...meals.slice(0, 6).map((meal) =>
            h("p", { className: "kpi-sub", textContent: `${meal.meal}: ${meal.name}, ${meal.quantity / 100} g` })
          ))
          : h("p", { className: "kpi-sub", textContent: "No food logged today." }),
        ...(weights.length > 1 ? [svgSparkline(weights.map((w) => w.kg))] : [])
      );
    };

    const tabFor = (kind) => kind === "workout" ? 1 : kind === "weight" ? 2 : kind === "measure" ? 3 : 0;
    const show = (i) => {
      current = i;
      bar.replaceChildren(...tabs.map(([label], idx) => {
        const b = button(label, () => show(idx));
        b.setAttribute("aria-pressed", String(idx === i));
        if (idx === i) b.classList.add("btn--primary");
        return b;
      }));
      host.replaceChildren(tabs[i][1]());
    };
    const pending = peekSearchOpen();
    if (pending && ["food", "meal", "workout", "weight", "measure"].includes(pending.kind)) current = tabFor(pending.kind);
    if (current >= tabs.length) current = 0;
    show(current);
    paintSummary().catch((e) => summary.replaceChildren(h("p", { className: "warning", textContent: e.message })));
    const root = view("Health", summary, bar, host);
    const refreshLive = () => {
      paintSummary().catch(() => {});
      show(current);
    };
    bindSearchOpen(root, () => {
      const next = peekSearchOpen();
      if (next && ["food", "meal", "workout", "weight", "measure"].includes(next.kind)) show(tabFor(next.kind));
      paintSummary().catch(() => {});
    });
    bindLive(root, refreshLive);
    return root;
  }
};
