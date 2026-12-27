import { h, view } from "./shared.js";
export const healthView = {
  id: "health", label: "Health", title: "Health — My Assistant",
  render: () => view("Health", h("p", { textContent: "Nutrition, workouts and shopping are not built yet." }))
};
