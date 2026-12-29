import { h } from "./shared.js";
import { button, line, section, act } from "./kit.js";
import { input, select, formSheet } from "../components/forms.js";
import { all, save } from "../../health/records.js";
import { checkout, suggestedCheckoutCategory } from "../../finance/service.js";
import { formatAmount, BASE_CURRENCY } from "../../finance/money.js";
import { confirmAction, toast, openMenu } from "../components/overlay.js";
import { ensureDefaultList, createList, renameList, archiveList, duplicateList, addItem, updateItem, setPurchased, removeItem, applyTemplate, TEMPLATES, DEFAULT_LIST_ID } from "../../shopping/lists.js";

let currentListId = DEFAULT_LIST_ID;
export const focusShoppingList = (id) => { if (id) currentListId = id; };

export async function persistList(id) {
  const list = (await all("shopping_lists")).find((row) => row.id === id);
  if (list?.archived) throw new Error("This shopping list is archived.");
  currentListId = id;
  await save("meta", { id: "shop:currentList", listId: id, updatedAt: new Date().toISOString() });
}

async function addShoppingItem(id, data) {
  await addItem(id, { ...data, listId: currentListId });
}

export const shoppingView = () => section(async (refresh) => {
  await ensureDefaultList();
  const [lists, items, accounts, meta, categories] = [
    await all("shopping_lists"),
    await all("shopping_items"),
    await all("accounts"),
    await all("meta"),
    await all("categories")
  ];
  const saved = meta.find((m) => m.id === "shop:currentList")?.listId;
  if (saved) currentListId = saved;
  const activeLists = lists.filter((l) => !l.archived);
  if (!activeLists.some((l) => l.id === currentListId)) currentListId = activeLists[0]?.id || DEFAULT_LIST_ID;
  const current = lists.find((l) => l.id === currentListId);
  const open = items.filter((i) => (i.listId || DEFAULT_LIST_ID) === currentListId && !i.linkedTransactionId)
    .sort((a, b) => a.category.localeCompare(b.category) || (a.sort || 0) - (b.sort || 0));
  const bought = open.filter((i) => i.purchased);
  const remaining = open.length - bought.length;
  const templates = meta.filter((m) => m.id.startsWith("shop_tpl:"));
  const eurAccounts = accounts.filter((a) => a.currency === BASE_CURRENCY && !a.archived);
  const parts = [
    h("div", { className: "row" },
      select("listId", "List", activeLists.map((l) => [l.id, l.name])),
      button("New list", () => formSheet("New shopping list", [input("name", "List name")], async (id, data) => { await createList(id, data); await persistList(id); }, refresh)),
      button("Templates", () => openMenu("List templates", Object.entries(TEMPLATES).map(([key, t]) => [t.name, async () => { await persistList(await applyTemplate(null, key)); toast("Template list created."); await refresh(); }])))
    ),
    h("div", { className: "panel" },
      h("div", { className: "row" }, h("strong", { textContent: current?.name || "Shopping list" }), h("span", { className: "kpi-sub", textContent: `${bought.length} done · ${remaining} remaining` })),
      h("progress", { max: Math.max(open.length, 1), value: bought.length, ariaLabel: "List completion" }),
      h("div", { className: "row" },
        button("Add item", () => formSheet("Add item", [input("name", "Item name"), input("quantity", "Quantity"), input("unit", "Unit, optional"), input("category", "Category"), input("notes", "Notes, optional")], addShoppingItem, refresh)),
        button("List actions", () => openMenu(current?.name || "List", [
          ["Rename", () => formSheet("Rename list", [input("name", "List name")], (_, d) => renameList(currentListId, d.name, current), refresh)],
          ["Duplicate", async () => { await persistList(await duplicateList(currentListId)); toast("List duplicated."); await refresh(); }],
          ["Archive", async () => {
            if (!(await confirmAction("Archive list", "The list leaves the active selector. Items stay stored.", "Archive"))) return;
            await archiveList(currentListId, true, current); toast("List archived."); await refresh();
          }]
        ]))
      )
    )
  ];
  const listSelect = parts[0].querySelector("select");
  if (listSelect) {
    listSelect.value = currentListId;
    listSelect.onchange = async () => { await persistList(listSelect.value); await refresh(); };
  }
  const expenseCategories = categories.filter((c) => c.kind === "expense");
  if (bought.length && eurAccounts.length) {
    parts.push(button("Record purchase in Finance", () => {
      const category = select("categoryId", "Finance category", [["", "Uncategorized"], ...expenseCategories.map((c) => [c.id, c.name])]);
      const suggested = suggestedCheckoutCategory(bought, expenseCategories);
      if (suggested) category.value = suggested;
      formSheet("Record purchase",
        [select("accountId", "Paid from", eurAccounts.map((a) => [a.id, a.name])), category, ...bought.map((i) => input(i.id, `Price paid for ${i.name} in EUR`, "decimal"))],
        async (id, data) => {
          if (!(await confirmAction("Record spending", "This creates one EUR Finance expense for the purchased items. It will not be recorded twice.", "Record"))) throw new Error("Recording cancelled.");
          await checkout(id, data);
        }, refresh);
    }));
  } else if (bought.length && !eurAccounts.length) {
    parts.push(h("p", { className: "warning", textContent: "Add a EUR account in Money before recording a purchase." }));
  }
  const groups = new Map();
  for (const item of open) groups.set(item.category, [...(groups.get(item.category) || []), item]);
  for (const [category, rows] of groups) {
    parts.push(h("h2", { className: "section-heading", textContent: category }));
    for (const item of rows) {
      const box = h("input", { type: "checkbox", checked: item.purchased, ariaLabel: `Bought ${item.name}`, onchange: act(refresh, () => setPurchased(item.id, box.checked, item)) });
      parts.push(line(`${item.name} ${[item.quantity, item.unit].filter(Boolean).join(" ")}`.trim(),
        h("label", { className: "btn" }, box),
        h("button", { type: "button", className: "btn", textContent: "Edit", "data-search-edit": `shopping-item:${item.id}`, onclick: () => {
          const fields = [input("name", "Item name"), input("quantity", "Quantity"), input("unit", "Unit, optional"), input("category", "Category"), input("notes", "Notes, optional")];
          fields.forEach((f) => { if (item[f.name] != null) f.value = item[f.name]; });
          formSheet("Edit item", fields, (_, d) => updateItem(item.id, d, item), refresh);
        } }),
        button("Delete", async () => {
          if (!(await confirmAction("Delete item", `Delete ${item.name} from this list?`, "Delete"))) return;
          await removeItem(item.id, item);
          toast("Item deleted.");
          await refresh();
        })));
    }
  }
  if (!open.length) parts.push(h("p", { className: "empty-state", textContent: "This list is empty." }));
  if (templates.length) {
    parts.push(h("h2", { className: "section-heading", textContent: "Reusable items" }),
      ...templates.slice(0, 12).map((t) => line(`${t.category}: ${t.name} ${t.quantity}`, button("Re-add", async () => {
        await addItem(crypto.randomUUID(), { listId: currentListId, name: t.name, category: t.category, quantity: t.quantity });
        toast("Added to shopping list.");
        await refresh();
      }))));
  }
  const history = (await all("shopping_checkouts")).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  parts.push(h("h2", { className: "section-heading", textContent: "Purchase history" }),
    ...(history.length ? history.map((c) => line(`${c.createdAt.slice(0, 10)}: ${formatAmount(c.totalMinor, c.currency)}${c.reversed ? " (reversed)" : ""}`)) : [h("p", { className: "kpi-sub", textContent: "No purchases recorded yet." })]));
  return parts;
});

export const shoppingRouteView = {
  id: "shopping", label: "Shopping", title: "Shopping — My Assistant",
  render() {
    return h("section", { className: "view" },
      h("header", { className: "view-header" },
        h("h1", { className: "view-title", textContent: "Shopping" }),
        h("p", { className: "view-lead", textContent: "Lists, templates, and optional EUR spending records after you confirm." })
      ),
      shoppingView());
  }
};
