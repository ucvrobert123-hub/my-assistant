import { h } from "./shared.js";
import { button, line, section, act } from "./kit.js";
import { input, select, formSheet } from "../components/forms.js";
import { all, save, remove } from "../../health/records.js";
import { checkout } from "../../finance/service.js";
import { formatAmount, BASE_CURRENCY } from "../../finance/money.js";
import { toast } from "../components/overlay.js";

async function addItem(id, { name, category, quantity }) {
  if (!name.trim()) throw new Error("Enter an item name.");
  const record = { id, name: name.trim(), category: category.trim() || "Other", quantity: quantity.trim(), purchased: false, linkedTransactionId: null };
  await save("shopping_items", record);
  await save("meta", { id: `shop_tpl:${record.name.toLowerCase()}`, name: record.name, category: record.category, quantity: record.quantity });
}

export const shoppingView = () => section(async (refresh) => {
  const [items, accounts, meta] = [
    await all("shopping_items"),
    (await all("accounts")).filter((a) => a.currency === BASE_CURRENCY),
    await all("meta")
  ];
  const templates = meta.filter((m) => m.id.startsWith("shop_tpl:"));
  const open = items.filter((i) => !i.linkedTransactionId).sort((a, b) => a.category.localeCompare(b.category));
  const bought = open.filter((i) => i.purchased);
  const parts = [button("Add item", () => formSheet("Add item", [input("name", "Item name"), input("category", "Category"), input("quantity", "Quantity and unit")], addItem, refresh))];
  if (bought.length && accounts.length) parts.push(button("Record purchase (EUR)", () => formSheet("Record purchase (EUR)",
    [select("accountId", "Paid from", accounts.map((a) => [a.id, `${a.name} (EUR)`])), ...bought.map((i) => input(i.id, `Price paid for ${i.name} (EUR)`, "decimal"))], checkout, refresh)));
  parts.push(...open.map((i) => {
    const box = h("input", { type: "checkbox", checked: i.purchased, ariaLabel: `Bought ${i.name}`, onchange: act(refresh, () => save("shopping_items", { ...i, purchased: box.checked })) });
    return line(`${i.category}: ${i.name} ${i.quantity}`, h("label", { className: "btn" }, box), button("Delete", act(refresh, () => remove("shopping_items", i.id))));
  }));
  if (!open.length) parts.push(h("p", { textContent: "Your list is empty." }));

  if (templates.length) {
    parts.push(h("h2", { className: "section-heading", textContent: "Reusable items" }),
      ...templates.slice(0, 12).map((t) => line(`${t.category}: ${t.name} ${t.quantity}`, button("Re-add", async () => {
        await save("shopping_items", { id: crypto.randomUUID(), name: t.name, category: t.category, quantity: t.quantity, purchased: false, linkedTransactionId: null });
        toast("Added to shopping list.");
        await refresh();
      }))));
  }

  const history = (await all("shopping_checkouts")).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  parts.push(h("h2", { className: "section-heading", textContent: "Purchase history" }),
    ...history.map((c) => line(`${c.createdAt.slice(0, 10)}: ${formatAmount(c.totalMinor, c.currency)}`)));
  return parts;
});
