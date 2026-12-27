import { h, view } from "./shared.js";
import { button } from "./kit.js";
import { foodView } from "./foodView.js";
import { workoutView } from "./workoutView.js";
import { shoppingView } from "./shoppingView.js";
import { profileView } from "./profileView.js";

const tabs = [["Food", () => foodView.render()], ["Workouts", workoutView], ["Shopping", shoppingView], ["Profile", profileView]];
let current = 0;

export const healthView = {
  id: "health", label: "Health", title: "Health — My Assistant",
  render() {
    const body = h("div");
    const buttons = tabs.map(([name], i) => button(name, () => pick(i)));
    function pick(i) {
      current = i;
      buttons.forEach((b, n) => b.setAttribute("aria-pressed", String(n === i)));
      body.replaceChildren(tabs[i][1]());
    }
    pick(current);
    return view("Health", h("div", { className: "row" }, ...buttons), body);
  }
};
