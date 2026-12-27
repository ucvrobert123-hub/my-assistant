import { h, view } from "./shared.js";
import { load, goalTotal, remaining } from "../../finance/service.js";
import { formatAmount } from "../../finance/money.js";
import { all, save, remove } from "../../health/records.js";
import { input, select, formSheet } from "../components/forms.js";
import { present } from "../components/presentation.js";
import { openOverlay, openMenu, confirmAction, toast } from "../components/overlay.js";
import { goalSlides } from "./goalSlides.js";
import { emptyState } from "../components/kit_signature.js";

function personalSlides(goals) {
  if (!goals.length) return [{ title: "Personal goals", render: () => [h("p", { className: "empty-state", textContent: "No personal goals yet." })] }];
  return goals.flatMap((g) => ([
    { title: g.name, render: () => [
      h("p", { className: "figure", textContent: g.status === "completed" ? "Completed" : "Active" }),
      h("p", { textContent: g.description || "No description." }),
      h("p", { className: "kpi-sub", textContent: [g.category, g.target && `${g.target} ${g.unit || ""}`.trim(), g.deadline && `Deadline ${g.deadline}`].filter(Boolean).join(" · ") })
    ] }
  ]));
}

export const goalCenterView = {
  id: "goals", label: "Goal Center", title: "Goal Center — My Assistant",
  render() {
    const body = h("div", { className: "stack" }, h("p", { textContent: "Loading…" }));
    const reload = () => goalCenterView.render() && location.reload();
    Promise.all([load(), all("meta")]).then(([data, meta]) => {
      const cards = [];
      const personal = meta.filter((m) => m.id.startsWith("goal:"));
      const openCenter = () => present("Goal Center", [
        ...personalSlides(personal.filter((g) => g.status !== "completed")),
        ...data.savings_goals.flatMap((g) => {
          const cur = goalTotal(data.savings_allocations, g.id);
          return goalSlides({
            currency: g.currency, current: cur, target: BigInt(g.targetMinor || 0),
            currentLabel: g.kind === "emergency" ? "Emergency fund balance" : "Allocated to goal",
            entries: data.savings_allocations.filter((r) => r.goalId === g.id).map((r) => {
              const op = data.operations.find((o) => o.id === r.operationId);
              return op ? { date: op.occurredOn, amount: BigInt(r.amountMinor) } : null;
            }).filter(Boolean).sort((a, b) => a.date.localeCompare(b.date)),
            actions: []
          }).map((slide) => ({ ...slide, title: `${g.name}: ${slide.title}` }));
        })
      ]);
      cards.push(h("div", { className: "row" },
        h("button", { type: "button", className: "btn btn--primary", textContent: "Add personal goal", onclick: () => formSheet("Add personal goal", [
          input("name", "Title"), input("description", "Description, optional"),
          select("category", "Category", [["financial", "Financial"], ["health", "Health"], ["weight", "Weight"], ["nutrition", "Nutrition"], ["fitness", "Fitness"], ["productivity", "Productivity"], ["learning", "Learning"], ["personal", "Personal"], ["custom", "Custom"]]),
          input("target", "Target, optional", "decimal"), input("unit", "Unit, optional"), input("deadline", "Deadline YYYY-MM-DD, optional")
        ], async (id, d) => {
          if (!d.name?.trim()) throw new Error("Enter a goal title.");
          await save("meta", { id: `goal:${id}`, name: d.name.trim(), description: d.description?.trim() || "", category: d.category, target: d.target || "", unit: d.unit || "", deadline: d.deadline || "", status: "active", createdAt: new Date().toISOString() });
        }, reload) }),
        h("button", { type: "button", className: "btn", textContent: "Goal Center presentation", onclick: openCenter })
      ));
      for (const g of personal) {
        const openDetails = () => openOverlay(g.name, h("div", { className: "stack" },
          h("p", { textContent: g.description || "No description." }),
          h("p", { className: "kpi-sub", textContent: [g.category, g.target && `${g.target} ${g.unit || ""}`.trim(), g.deadline && `Deadline ${g.deadline}`, g.status].filter(Boolean).join(" · ") }),
          h("button", { type: "button", className: "btn", textContent: "Edit", onclick: () => {
            const fields = [
              input("name", "Title"), input("description", "Description, optional"),
              select("category", "Category", [["financial", "Financial"], ["health", "Health"], ["weight", "Weight"], ["nutrition", "Nutrition"], ["fitness", "Fitness"], ["productivity", "Productivity"], ["learning", "Learning"], ["personal", "Personal"], ["custom", "Custom"]]),
              input("target", "Target, optional", "decimal"), input("unit", "Unit, optional"), input("deadline", "Deadline YYYY-MM-DD, optional")
            ];
            fields.forEach((f) => { if (g[f.name] != null) f.value = g[f.name]; });
            formSheet("Edit goal", fields, async (_, d) => {
              if (!d.name?.trim()) throw new Error("Enter a goal title.");
              await save("meta", { ...g, name: d.name.trim(), description: d.description?.trim() || "", category: d.category, target: d.target || "", unit: d.unit || "", deadline: d.deadline || "" });
            }, reload);
          } }),
          h("button", { type: "button", className: "btn btn--primary", textContent: g.status === "completed" ? "Mark active" : "Mark complete", onclick: async () => {
            await save("meta", { ...g, status: g.status === "completed" ? "active" : "completed" });
            toast(g.status === "completed" ? "Goal reopened." : "Goal completed.");
            reload();
          } })
        ));
        cards.push(h("div", { className: `panel${g.status === "completed" ? " panel--complete" : ""}` },
          h("div", { className: "row" }, h("strong", { textContent: g.name }), h("span", { className: `status-pill${g.status === "completed" ? " status-pill--done" : ""}`, textContent: g.status || "active" })),
          h("p", { textContent: g.description || "No description." }),
          h("p", { className: "kpi-sub", textContent: [g.category, g.target && `${g.target} ${g.unit || ""}`.trim(), g.deadline && `Deadline ${g.deadline}`].filter(Boolean).join(" · ") }),
          h("div", { className: "row" },
            h("button", { type: "button", className: "btn", textContent: "Details", onclick: openDetails }),
            h("button", { type: "button", className: "btn", textContent: "Actions", onclick: () => openMenu(g.name, [
              ["Open details", openDetails],
              ["Open presentation", openCenter],
              [g.status === "completed" ? "Mark active" : "Mark complete", async () => { await save("meta", { ...g, status: g.status === "completed" ? "active" : "completed" }); reload(); }],
              ["Delete", async () => { if (await confirmAction("Delete goal", `Delete ${g.name}?`, "Delete")) { await remove("meta", g.id); toast("Goal deleted."); reload(); } }, "danger"]
            ]) })
          )
        ));
      }
      for (const g of data.savings_goals) {
        const cur = goalTotal(data.savings_allocations, g.id);
        const pct = g.targetMinor ? Math.min(100, Number((cur * 100n) / BigInt(g.targetMinor))) : 0;
        const btn = h("button", { type: "button", className: "btn", textContent: "Open presentation", onclick: () =>
          present(g.name, goalSlides({ currency: g.currency, current: cur, target: BigInt(g.targetMinor || 0),
            currentLabel: g.kind === "emergency" ? "Emergency fund balance" : "Allocated to goal",
            entries: data.savings_allocations.filter((r) => r.goalId === g.id).map((r) => {
              const op = data.operations.find((o) => o.id === r.operationId);
              return op ? { date: op.occurredOn, amount: BigInt(r.amountMinor) } : null;
            }).filter(Boolean).sort((a, b) => a.date.localeCompare(b.date)),
            actions: [] })) });
        cards.push(h("div", { className: "panel" },
          h("div", { className: "row" }, h("strong", { textContent: g.name }), h("span", { className: "status-pill", textContent: g.kind })),
          h("p", { className: "kpi-value", textContent: formatAmount(cur, g.currency) }),
          h("p", { className: "kpi-sub", textContent: g.targetMinor ? `${formatAmount(g.targetMinor, g.currency)} target · ${pct}%` : "Saved" }),
          g.targetMinor ? h("progress", { max: 100, value: pct }) : h("span"), btn));
      }
      for (const d of data.debts) {
        const left = remaining(data.debt_entries, d.id);
        cards.push(h("div", { className: "panel" },
          h("div", { className: "row" }, h("strong", { textContent: `Debt: ${d.name}` }), h("span", { textContent: d.direction === "payable" ? "I owe" : "Owed to me" })),
          h("p", { textContent: `${formatAmount(left, d.currency)} remaining` })));
      }
      if (cards.length === 1) {
        cards.push(emptyState({ title: "No goals yet", description: "Add a personal goal, or create a savings goal or debt in Finance.", actionLabel: "Add personal goal", onAction: () => document.querySelector(".view .btn--primary")?.click() }));
      }
      body.replaceChildren(...cards);
    }).catch((e) => body.replaceChildren(h("p", { textContent: `Storage error: ${e.message}` })));
    return view("Goal Center", body);
  }
};
