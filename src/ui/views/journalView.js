import { h, view } from "./shared.js";
import { line } from "./kit.js";
import { input, select } from "../components/forms.js";
import { periodPicker } from "../components/period.js";
import { loadJournalData, events } from "../../journal/journal.js";

export const journalView = {
  id: "journal", label: "Life Timeline", title: "Life Timeline — My Assistant",
  render() {
    const body = h("div", { className: "stack" }, h("p", { textContent: "Loading…" }));
    loadJournalData().then((data) => {
      const all = events(data);
      const search = input("search", "Search timeline & journal");
      const domain = select("domain", "Area", ["All", "Finance", "Shopping", "Food", "Health", "Workouts", "Goals"].map((d) => [d, d]));
      const list = h("div");
      const period = periodPicker(() => draw());
      let limit = 100;
      function draw() {
        const [from, to] = period.range(), text = search.value.trim().toLowerCase();
        const found = all.filter((e) => e.date >= from && e.date <= to && (domain.value === "All" || e.domain === domain.value) &&
          `${e.title} ${e.detail}`.toLowerCase().includes(text));
        const parts = [h("p", { textContent: `${found.length} entries` })];
        let day = "";
        for (const e of found.slice(0, limit)) {
          if (e.date !== day) parts.push(h("h2", { className: "section-heading", textContent: (day = e.date) }));
          parts.push(line(`${e.domain}: ${e.title}${e.detail ? `, ${e.detail}` : ""}`));
        }
        if (found.length > limit) parts.push(h("button", { type: "button", className: "btn", textContent: "Show more", onclick: () => { limit += 100; draw(); } }));
        list.replaceChildren(...parts);
      }
      search.oninput = domain.onchange = draw;
      body.replaceChildren(period.element, search, domain, list);
    }).catch((e) => body.replaceChildren(h("p", { textContent: `Storage error: ${e.message}` })));
    return view("Life Timeline & Journal", body);
  }
};
