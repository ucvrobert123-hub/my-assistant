import { h } from "../views/shared.js";

export function svgIcon(name, cls = "icon") {
  const paths = {
    dashboard: "M4 4h7v7H4zm9 0h7v4h-7zm0 7h7v9h-7zM4 14h7v6H4z",
    finance: "M3 7h18v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7zm0 0l2.5-3h13L21 7M12 11v6m-3-3h6",
    health: "M12 20s-7-4.6-7-10.3A4.2 4.2 0 0 1 9.2 5.5c1.3 0 2.2.6 2.8 1.5.6-.9 1.5-1.5 2.8-1.5A4.2 4.2 0 0 1 19 9.7C19 15.4 12 20 12 20z",
    settings: "M12 8.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7zM4.5 12l1.6-.9-.5-1.8 1.8-.5.9-1.6 1.8.5.9-1.6 1.8.5.9 1.6 1.8-.5.5 1.8 1.6.9-.9 1.6.5 1.8-1.8.5-.9 1.6-1.8-.5-.9 1.6-1.8-.5-.9 1.6-1.8-.5-.5-1.8z",
    spark: "M12 3l2.2 5.3L20 10.5l-5.8 2.2L12 18l-2.2-5.3L4 10.5l5.8-2.2z",
    calendar: "M4 6h16v14H4zM8 3v4M16 3v4M4 11h16",
    timeline: "M6 5v14M12 8h8M12 13h6M12 18h7",
    target: "M12 3a9 9 0 1 0 9 9M12 7a5 5 0 1 0 5 5M12 11a1 1 0 1 0 2 0",
    search: "M11 5a6 6 0 1 0 0 12 6 6 0 0 0 0-12zM16.2 16.2L21 21"
  };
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
  p.setAttribute("d", paths[name] || paths.spark);
  svg.append(p);
  return svg;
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
