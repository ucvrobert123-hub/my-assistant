import { h } from "../views/shared.js";
import { openOverlay } from "./overlay.js";

// slides: [{ title, render(close) }]
export function present(title, slides) {
  let index = 0, startX = null;
  const stage = h("div", { className: "slides", tabIndex: 0 });
  const dots = h("p", { className: "slides__dots", ariaLive: "polite" });
  const nav = (text, step) => h("button", { type: "button", className: "btn", textContent: text, onclick: () => go(index + step) });
  const back = nav("Previous", -1), next = nav("Next", 1);
  const root = h("div", { className: "stack presentation" }, stage, dots, h("div", { className: "row" }, back, next));
  const close = openOverlay(title, root);
  function go(to) {
    if (to < 0 || to >= slides.length) return;
    const forward = to >= index;
    index = to;
    const slide = h("section", { className: `slide ${forward ? "slide--next" : "slide--back"}` },
      h("h3", { className: "eyebrow", textContent: slides[to].title }), ...slides[to].render(close));
    stage.replaceChildren(slide);
    dots.textContent = `${"●".repeat(to + 1)}${"○".repeat(slides.length - to - 1)}  ${to + 1} of ${slides.length}`;
    back.disabled = to === 0;
    next.disabled = to === slides.length - 1;
    if (document.activeElement?.disabled) stage.focus();
  }
  root.onkeydown = (e) => { if (e.key === "ArrowRight") go(index + 1); if (e.key === "ArrowLeft") go(index - 1); };
  stage.ontouchstart = (e) => { startX = e.touches[0].clientX; };
  stage.ontouchend = (e) => {
    const moved = e.changedTouches[0].clientX - startX;
    if (Math.abs(moved) > 50) go(index + (moved < 0 ? 1 : -1));
  };
  go(0);
}
