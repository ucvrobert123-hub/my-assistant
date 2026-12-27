import { h } from "../views/shared.js";
import { openOverlay } from "./overlay.js";

export function present(title, slides, { onClose } = {}) {
  const safeSlides = Array.isArray(slides) && slides.length ? slides : [
    { title: "No data available", render: () => [h("p", { className: "kpi-sub", textContent: "There are not enough records yet to build this presentation." })] }
  ];
  let index = 0, startX = null;

  const progressFill = h("div", { className: "slides-progress__fill" });
  const progressBar = h("div", { className: "slides-progress", "aria-hidden": "true" }, progressFill);
  const stage = h("div", { className: "slides", tabIndex: 0 });
  const dots = h("p", { className: "slides__dots", ariaLive: "polite" });

  const back = h("button", { type: "button", className: "btn", textContent: "← Back", onclick: () => go(index - 1) });
  const next = h("button", { type: "button", className: "btn btn--primary", textContent: "Next →", onclick: () => go(index + 1) });
  const controls = h("div", { className: "row" }, back, next);
  const root = h("div", { className: "stack presentation" }, progressBar, stage, dots, controls);

  const close = openOverlay(title, root, onClose);

  function go(to) {
    if (to < 0 || to >= safeSlides.length) return;
    const forward = to >= index;
    index = to;
    const item = safeSlides[to];
    const children = typeof item.render === "function" ? item.render(close) : [];
    const bodyNodes = Array.isArray(children) ? children : [children];
    const slide = h("section", { className: `slide ${forward ? "slide--next" : "slide--back"}` },
      h("h3", { className: "eyebrow", textContent: item.title || `Slide ${to + 1}` }),
      ...(bodyNodes.length ? bodyNodes : [h("p", { className: "kpi-sub", textContent: "No details recorded." })])
    );
    stage.replaceChildren(slide);
    const pct = Math.round(((to + 1) / safeSlides.length) * 100);
    progressFill.style.width = `${pct}%`;
    dots.textContent = `${"●".repeat(to + 1)}${"○".repeat(safeSlides.length - to - 1)}  ${to + 1} / ${safeSlides.length}`;
    back.disabled = to === 0;
    next.disabled = to === safeSlides.length - 1;
    next.textContent = to === safeSlides.length - 1 ? "Done" : "Next →";
    if (to === safeSlides.length - 1) {
      next.disabled = false;
      next.className = "btn";
      next.onclick = () => close();
    } else {
      next.className = "btn btn--primary";
      next.onclick = () => go(index + 1);
    }
  }

  stage.addEventListener("keydown", (e) => {
    if (e.key === "ArrowRight") { e.preventDefault(); go(index + 1); }
    else if (e.key === "ArrowLeft") { e.preventDefault(); go(index - 1); }
  });
  stage.addEventListener("pointerdown", (e) => { startX = e.clientX; });
  stage.addEventListener("pointerup", (e) => {
    if (startX === null) return;
    const dx = e.clientX - startX;
    startX = null;
    if (Math.abs(dx) > 48) go(dx < 0 ? index + 1 : index - 1);
  });

  go(0);
  stage.focus?.();
  return close;
}
