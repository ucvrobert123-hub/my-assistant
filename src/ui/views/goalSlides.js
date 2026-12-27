import { h } from "./shared.js";
import { formatAmount } from "../../finance/money.js";

const text = (t, className = "") => h("p", { textContent: t, className });
const row = (a, b) => h("div", { className: "row" }, h("span", { textContent: a }), h("strong", { textContent: b }));

// entries: [{ date, amount }] with positive = progress. All figures come from them.
export function goalSlides({ currency, current, target, currentLabel, entries, actions }) {
  const money = (v) => formatAmount(v, currency);
  const months = new Map();
  for (const e of entries) months.set(e.date.slice(0, 7), (months.get(e.date.slice(0, 7)) || 0n) + e.amount);
  const sorted = [...months].sort();
  const largest = sorted.reduce((m, [, v]) => (v > m ? v : -v > m ? -v : m), 1n);
  const percent = target ? Number((current * 100n) / target) : 0;

  const slides = [
    { title: "Current situation", render: () => [text(money(current), "figure"), text(currentLabel)] },
    { title: "Progress", render: () => {
      const ring = h("span", { className: "ring ring--big", textContent: `${percent}%` });
      ring.style.setProperty("--p", Math.min(percent, 100));
      const marks = [25, 50, 75, 100].map((m) => row(`${m}% milestone`, percent >= m ? "Reached" : "Not yet"));
      return [ring, text(`${money(target > current ? target - current : 0n)} remaining of ${money(target)}`), ...marks];
    } },
    { title: "Monthly development", render: () => (sorted.length ? sorted.map(([month, v]) => {
      const bar = h("progress", { max: 100, value: Number(((v < 0n ? -v : v) * 100n) / largest), ariaLabel: month });
      return h("div", {}, row(month, money(v)), bar);
    }) : [text("No entries yet.")]) },
    { title: "Recent activity", render: () => (entries.length ? [...entries].reverse().slice(0, 6).map((e) => row(e.date, money(e.amount))) : [text("No entries yet.")]) },
    { title: "Forecast", render: () => {
      // Only completed months count, so a partial month cannot distort the pace.
      const now = new Date().toLocaleDateString("en-CA").slice(0, 7);
      const full = sorted.filter(([m]) => m < now).slice(-3);
      const pace = full.reduce((s, [, v]) => s + v, 0n) / BigInt(full.length || 1);
      if (current >= target) return [text("The target is reached.")];
      if (full.length < 2 || pace <= 0n) return [text("Not enough history for an honest forecast. It needs at least two earlier months with progress.")];
      return [text(`About ${(target - current + pace - 1n) / pace} more months`, "figure"), text(`Estimate based on ${money(pace)} per recorded month (last ${full.length}).`)];
    } },
    { title: "Actions", render: (close) => actions.map(([label, run]) => h("button", { type: "button", className: "btn", textContent: label, onclick: () => { close(); setTimeout(run, 200); } })) }
  ];
  // Without a target there is no progress or forecast to show.
  return target ? slides : slides.filter((s) => !["Progress", "Forecast"].includes(s.title));
}
