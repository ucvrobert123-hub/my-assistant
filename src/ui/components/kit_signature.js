import { h } from "../views/shared.js";

export function svgIcon(name, cls = "icon") {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("fill", "none");
  svg.setAttribute("stroke", "currentColor");
  svg.setAttribute("stroke-width", "1.7");
  svg.setAttribute("stroke-linecap", "round");
  svg.setAttribute("stroke-linejoin", "round");
  svg.setAttribute("class", cls);
  svg.setAttribute("aria-hidden", "true");
  const p = document.createElementNS("http://www.w3.org/2000/svg", "path");
  p.setAttribute("d", ICON_PATHS[name] || ICON_PATHS.spark);
  svg.append(p);
  return svg;
}

const ICON_PATHS = {
  dashboard: "M4 4h7v7H4zm9 0h7v4h-7zm0 7h7v9h-7zM4 14h7v6H4z",
  today: "M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4",
  finance: "M3 7h18v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7zm0 0l2.5-3h13L21 7M12 11v6m-3-3h6",
  money: "M4 7.5A2.5 2.5 0 0 1 6.5 5H18v3M4 7.5V17a2 2 0 0 0 2 2h14V8H6.5A2.5 2.5 0 0 1 4 5.5M16.5 13.5h.01",
  plan: "M9 11.5l2.2 2.2L15.5 9M5 4h14a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1z",
  health: "M12 20s-7-4.6-7-10.3A4.2 4.2 0 0 1 9.2 5.5c1.3 0 2.2.6 2.8 1.5.6-.9 1.5-1.5 2.8-1.5A4.2 4.2 0 0 1 19 9.7C19 15.4 12 20 12 20z",
  more: "M5 5h5v5H5zM14 5h5v5h-5zM5 14h5v5H5zM14 14h5v5h-5z",
  journal: "M6 4h11a1 1 0 0 1 1 1v15H7a2 2 0 0 1-2-2V5a1 1 0 0 1 1-1zM5 18a2 2 0 0 1 2-2h11M9 8h6",
  habits: "M4 12a8 8 0 0 1 13.7-5.6L20 8.5M20 4v4.5h-4.5M20 12a8 8 0 0 1-13.7 5.6L4 15.5M4 20v-4.5h4.5",
  milestones: "M6 21V4M6 4h11l-2 4 2 4H6",
  goals: "M12 3a9 9 0 1 0 9 9M12 7a5 5 0 1 0 5 5M12 11a1 1 0 1 0 1 1M13 11l6-6M16 5h3v3",
  review: "M4 6h16v14H4zM8 3v4M16 3v4M4 11h16M9 15.5l2 2 4-4",
  reality: "M12 4v16M7 20h10M5 7h14M5 7l-3 6a3 3 0 0 0 6 0zM19 7l-3 6a3 3 0 0 0 6 0z",
  reminders: "M12 21a2 2 0 0 0 2-2h-4a2 2 0 0 0 2 2zM18 16V11a6 6 0 1 0-12 0v5l-2 2h16z",
  bell: "M12 21a2 2 0 0 0 2-2h-4a2 2 0 0 0 2 2zM18 16V11a6 6 0 1 0-12 0v5l-2 2h16z",
  shopping: "M6 7h12l-1 13H7zM9 7a3 3 0 0 1 6 0",
  settings: "M4 7h10M18 7h2M4 17h4M12 17h8M14 5v4M8 15v4",
  theme: "M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z",
  plus: "M12 5v14M5 12h14",
  check: "M5 12.5l4.5 4.5L19 7.5",
  arrow: "M5 12h14M13 6l6 6-6 6",
  later: "M12 7v5l3 2M12 3a9 9 0 1 0 9 9",
  close: "M6 6l12 12M18 6L6 18",
  spark: "M12 3l2.2 5.3L20 10.5l-5.8 2.2L12 18l-2.2-5.3L4 10.5l5.8-2.2z",
  calendar: "M4 6h16v14H4zM8 3v4M16 3v4M4 11h16",
  timeline: "M6 5v14M12 8h8M12 13h6M12 18h7",
  target: "M12 3a9 9 0 1 0 9 9M12 7a5 5 0 1 0 5 5M12 11a1 1 0 1 0 2 0",
  search: "M11 5a6 6 0 1 0 0 12 6 6 0 0 0 0-12zM16.2 16.2L21 21",
  keyboard: "M3 7h18v10H3zM7 11h.01M11 11h.01M15 11h.01M8 14h8"
};

export function hydrateIcons(root = document) {
  for (const slot of root.querySelectorAll("[data-icon]")) {
    if (slot.firstElementChild) continue;
    slot.replaceWith(svgIcon(slot.dataset.icon));
  }
}

export function heroCard({ eyebrow, title, value, subtitle, meta = [], actions = [] }) {
  return h("section", { className: "hero-card" },
    h("div", { className: "hero-card__top" },
      h("div", { className: "stack-xs" },
        eyebrow ? h("span", { className: "eyebrow", textContent: eyebrow }) : null,
        h("h2", { className: "hero-card__title", textContent: title })
      ),
      value ? h("div", { className: "hero-card__value", textContent: value }) : null
    ),
    subtitle ? h("p", { className: "kpi-sub", textContent: subtitle }) : null,
    meta.length ? h("div", { className: "hero-meta" }, ...meta.map(([k, v]) =>
      h("div", { className: "hero-meta__item" }, h("span", { textContent: k }), h("strong", { textContent: v }))
    )) : null,
    actions.length ? h("div", { className: "row" }, ...actions) : null
  );
}

export function emptyState({ title, description, actionLabel, onAction }) {
  return h("div", { className: "empty-card" },
    h("strong", { className: "empty-card__title", textContent: title }),
    h("p", { className: "kpi-sub", textContent: description }),
    actionLabel && onAction ? h("button", { type: "button", className: "btn btn--primary", textContent: actionLabel, onclick: onAction }) : null
  );
}

export function loadingState(text = "Loading…") {
  return h("p", { className: "loading-state", textContent: text, ariaBusy: "true" });
}

export function loadingSkeleton(lines = 3) {
  return h("div", { className: "panel stack", "aria-busy": "true" },
    ...Array.from({ length: lines }, (_, i) => h("div", { className: `skeleton skeleton--${i === 0 ? "title" : "row"}` }))
  );
}

export function errorCard(title, message, onRetry) {
  return h("div", { className: "panel error-card" },
    h("span", { className: "badge-danger", textContent: title }),
    h("p", { className: "warning", textContent: message }),
    onRetry ? h("button", { type: "button", className: "btn", textContent: "Retry", onclick: onRetry }) : null
  );
}

export function svgSparkline(values, { height = 68, stroke = "var(--color-accent)" } = {}) {
  if (!Array.isArray(values) || values.length < 2) return null;
  const w = 320, pad = 6;
  const min = Math.min(...values), max = Math.max(...values);
  const span = max - min || 1;
  const pts = values.map((v, i) => {
    const x = pad + (i / (values.length - 1)) * (w - pad * 2);
    const y = height - pad - ((v - min) / span) * (height - pad * 2);
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  }).join(" ");
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("viewBox", `0 0 ${w} ${height}`);
  svg.setAttribute("class", "sparkline");
  svg.setAttribute("aria-hidden", "true");
  const poly = document.createElementNS("http://www.w3.org/2000/svg", "polyline");
  poly.setAttribute("points", pts);
  poly.setAttribute("fill", "none");
  poly.setAttribute("stroke", stroke);
  poly.setAttribute("stroke-width", "2.2");
  poly.setAttribute("stroke-linecap", "round");
  poly.setAttribute("stroke-linejoin", "round");
  svg.append(poly);
  return svg;
}
