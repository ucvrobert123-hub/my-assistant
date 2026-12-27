import { h, view } from "./shared.js";
import { button } from "./kit.js";
import { foodView } from "./foodView.js";
import { workoutView } from "./workoutView.js";
import { shoppingView } from "./shoppingView.js";
import { profileView } from "./profileView.js";
import { present } from "../components/presentation.js";
import { all } from "../../health/records.js";
import { loadFood } from "../../health/nutrition.js";
import { weightJourneySlides, nutritionSlides, fitnessSlides } from "./healthSlides.js";

const tabs = [["Food", () => foodView.render()], ["Workouts", workoutView], ["Shopping", shoppingView], ["Profile", profileView]];
let current = 0;

export const healthView = {
  id: "health", label: "Health", title: "Health — My Assistant",
  render() {
    const bar = h("div", { className: "row" });
    const host = h("div", { className: "stack" });

    const slideBar = h("div", { className: "shortcut-grid" },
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
      })
    );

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
    show(current);
    return view("Health", slideBar, bar, host);
  }
};
