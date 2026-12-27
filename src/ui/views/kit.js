import { h } from "./shared.js";
import { toast } from "../components/overlay.js";
export const button = (text, onclick) => h("button", { type: "button", className: "btn", textContent: text, onclick });
export const line = (text, ...extra) => h("div", { className: "row" }, h("span", { textContent: text }), ...extra);
// Builds a self-refreshing section; action errors are shown, never swallowed.
export function section(draw) {
  const body = h("div", { className: "stack" });
  const refresh = async () => { try { body.replaceChildren(...await draw(refresh)); } catch (e) { toast(e.message, "error"); } };
  refresh();
  return body;
}
export const act = (refresh, work) => async () => { try { await work(); await refresh(); } catch (e) { toast(e.message, "error"); } };
