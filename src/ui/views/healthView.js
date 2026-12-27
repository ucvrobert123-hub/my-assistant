import { h, view } from "./shared.js";
import { button } from "./kit.js";
import { foodView } from "./foodView.js";
import { workoutView } from "./workoutView.js";
import { profileView } from "./profileView.js";
import { present } from "../components/presentation.js";
import { all } from "../../health/records.js";
import { loadFood } from "../../health/nutrition.js";
import { weightJourneySlides, nutritionSlides, fitnessSlides, healthOverviewSlides } from "./healthSlides.js";
import { openMenu } from "../components/overlay.js";
import { bindSearchOpen, peekSearchOpen } from "../../search/pending.js";

const tabs = [["Food", () => foodView.render()], ["Workouts", workoutView], ["Profile", profileView]];
let current = 0;

export const healthView = {
  id: "health", label: "Health", title: "Health — My Assistant",
  render() {
    const bar = h("div", { className: "tab-bar" });
    const host = h("div", { className: "stack" });

    const openHealthPresentation = async () => {
      const [meta, food, programs, sessions] = await Promise.all([all("meta"), loadFood(), all("workout_programs"), all("workout_sessions")]);
      present("Health and Fitness", healthOverviewSlides({
        profile: meta.find((m) => m.id === "profile"),
        weights: meta.filter((m) => m.id.startsWith("weight:")),
        mealLogs: food.meal_logs,
        targets: meta.find((m) => m.id === "nutrition_targets"),
        programs, sessions,
        goals: meta.filter((m) => m.id.startsWith("goal:"))
      }));
    };
    const slideBar = h("div", { className: "shortcut-grid" },
      button("Health Presentation", openHealthPresentation),
      button("Weight Journey Slides", async () => {
        const meta = await all("meta");
        const profile = meta.find((m) => m.id === "profile");
        const weights = meta.filter((m) => m.id.startsWith("weight:"));
        present("Weight Journey", weightJourneySlides(profile, weights));
      }),
      button("Nutrition Slides", async () => {
        const { meal_logs, meta } = await loadFood();
        const targets = meta.find((m) => m.id === "nutrition_targets");
        present("Nutrition Presentation", nutritionSlides(meal_logs, targets, new Date().toLocaleDateString("en-CA")));
      }),
      button("Fitness Slides", async () => {
        const [programs, sessions] = await Promise.all([all("workout_programs"), all("workout_sessions")]);
        present("Fitness Presentation", fitnessSlides(programs, sessions));
      }),
      button("Health actions", () => openMenu("Health actions", [
        ["Open health presentation", openHealthPresentation],
        ["Record weight", () => show(2)],
        ["Open shopping", () => { location.hash = "#/shopping"; }],
        ["Log food", () => show(0)],
        ["Open workouts", () => show(1)]
      ]))
    );

    const tabFor = (kind) => kind === "workout" ? 1 : kind === "weight" ? 2 : 0;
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
    if (pending && ["food", "meal", "workout", "weight"].includes(pending.kind)) current = tabFor(pending.kind);
    if (current >= tabs.length) current = 0;
    show(current);
    const root = view("Health", slideBar, bar, host);
    bindSearchOpen(root, () => {
      const next = peekSearchOpen();
      if (next && ["food", "meal", "workout", "weight"].includes(next.kind)) show(tabFor(next.kind));
    });
    return root;
  }
};
