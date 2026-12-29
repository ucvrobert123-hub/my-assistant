import { h } from "./shared.js";
import { toast } from "../components/overlay.js";
import { bindLive } from "../../core/live.js";
import { bindSearchOpen, takeSearchOpen } from "../../search/pending.js";
export const button = (text, onclick) => h("button", { type: "button", className: "btn", textContent: text, onclick });
export const line = (text, ...extra) => h("div", { className: "row" }, h("span", { textContent: text }), ...extra);
export function section(draw) {
  const body = h("div", { className: "stack" });
  const refresh = async () => {
    try {
      body.replaceChildren(...await draw(refresh));
      const pending = takeSearchOpen(["shopping-item", "shopping-list", "weight", "workout", "measure"]);
      if (!pending) return;
      body.querySelector(`[data-search-edit="${pending.kind}:${pending.id}"]`)?.click();
      const hit = body.querySelector(`[data-search-record="${pending.kind}:${pending.id}"]`);
      hit?.scrollIntoView({ block: "center" });
      hit?.classList.add("is-search-hit");
    } catch (e) { toast(e.message, "error"); }
  };
  refresh();
  bindLive(body, refresh);
  bindSearchOpen(body, refresh);
  return body;
}
export const act = (refresh, work) => async () => { try { await work(); await refresh(); } catch (e) { toast(e.message, "error"); } };
