import { h } from "../views/shared.js";

export function present(title, slides, { onClose } = {}) {
  const safeSlides = Array.isArray(slides) && slides.length ? slides : [
    { title: "No data available", render: () => [h("p", { className: "kpi-sub", textContent: "There are not enough records yet to build this presentation." })] }
  ];
  let index = 0, startX = null, closing = false;
  const opener = document.activeElement;

  const progressFill = h("div", { className: "slides-progress__fill" });
  const progressBar = h("div", { className: "slides-progress", "aria-hidden": "true" }, progressFill);
  const stage = h("div", { className: "slides", tabIndex: 0 });
  const counter = h("p", { className: "slides__dots", ariaLive: "polite" });
  const back = h("button", { type: "button", className: "btn", textContent: "Previous" });
  const next = h("button", { type: "button", className: "btn btn--primary", textContent: "Next" });
  const closeBtn = h("button", { type: "button", className: "btn overlay__close", textContent: "Close", ariaLabel: "Close presentation" });
  const dialog = h("dialog", { className: "presentation-shell", ariaLabel: title },
    h("div", { className: "presentation-shell__body" },
      h("div", { className: "row presentation-shell__head" },
        h("div", {}, h("p", { className: "eyebrow", textContent: "Presentation" }), h("h2", { className: "panel__title", textContent: title })),
        closeBtn),
      progressBar, stage, counter,
      h("div", { className: "row presentation-shell__controls" }, back, next)));

  const close = () => {
    if (closing) return;
    closing = true;
    dialog.classList.add("is-closing");
    removeEventListener("keydown", onKey);
    setTimeout(() => {
      dialog.close();
      dialog.remove();
      if (!document.querySelector("dialog[open]")) document.body.style.overflow = "";
      opener?.focus?.();
      onClose?.();
    }, 180);
  };

  function go(to) {
    if (to < 0 || to >= safeSlides.length) return;
    const forward = to >= index;
    index = to;
    const item = safeSlides[to];
    let children = [];
    try {
      const rendered = typeof item.render === "function" ? item.render(close) : [];
      children = Array.isArray(rendered) ? rendered : [rendered];
    } catch (e) {
      children = [h("p", { className: "warning", textContent: e.message || "This slide could not be loaded." })];
    }
    const slide = h("section", { className: `slide ${forward ? "slide--next" : "slide--back"}` },
      h("h3", { textContent: item.title || `Slide ${to + 1}` }),
      ...(children.filter(Boolean).length ? children.filter(Boolean) : [h("p", { className: "kpi-sub", textContent: "No details recorded." })])
    );
    stage.replaceChildren(slide);
    progressFill.style.width = `${Math.round(((to + 1) / safeSlides.length) * 100)}%`;
    counter.textContent = `${to + 1} / ${safeSlides.length}`;
    back.disabled = to === 0;
    next.disabled = false;
    next.textContent = to === safeSlides.length - 1 ? "Done" : "Next";
    next.className = to === safeSlides.length - 1 ? "btn" : "btn btn--primary";
  }

  const onKey = (e) => {
    if (e.key === "Escape") { e.preventDefault(); close(); }
    if (e.key === "ArrowRight") { e.preventDefault(); index === safeSlides.length - 1 ? close() : go(index + 1); }
    if (e.key === "ArrowLeft") { e.preventDefault(); go(index - 1); }
  };

  back.onclick = () => go(index - 1);
  next.onclick = () => (index === safeSlides.length - 1 ? close() : go(index + 1));
  closeBtn.onclick = close;
  dialog.oncancel = (e) => { e.preventDefault(); close(); };
  dialog.onclick = (e) => { if (e.target === dialog) close(); };
  stage.addEventListener("pointerdown", (e) => { startX = e.clientX; });
  stage.addEventListener("pointerup", (e) => {
    if (startX === null) return;
    const dx = e.clientX - startX;
    startX = null;
    if (Math.abs(dx) > 48) go(dx < 0 ? index + 1 : index - 1);
  });

  document.body.append(dialog);
  document.body.style.overflow = "hidden";
  dialog.showModal();
  addEventListener("keydown", onKey);
  go(0);
  stage.focus?.();
  return close;
}
