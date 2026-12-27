import { all, save, remove } from "../health/records.js";
import { emit } from "../core/events.js";

const now = () => new Date().toISOString();
export const DEFAULT_LIST_ID = "list:default";

export const TEMPLATES = {
  weekly: { name: "Weekly groceries", items: [["Milk", "1 L", "Dairy"], ["Eggs", "10", "Dairy"], ["Bread", "1", "Bakery"], ["Chicken", "500 g", "Meat"], ["Rice", "1 kg", "Pantry"], ["Apples", "1 kg", "Produce"], ["Tomatoes", "500 g", "Produce"]] },
  household: { name: "Household essentials", items: [["Washing liquid", "1", "Cleaning"], ["Bin bags", "1 pack", "Cleaning"], ["Toilet paper", "1 pack", "Household"], ["Sponges", "1 pack", "Cleaning"]] },
  care: { name: "Personal care", items: [["Toothpaste", "1", "Care"], ["Shampoo", "1", "Care"], ["Soap", "1", "Care"], ["Deodorant", "1", "Care"]] },
  travel: { name: "Travel preparation", items: [["Passport or ID", "1", "Documents"], ["Phone charger", "1", "Electronics"], ["Toiletries kit", "1", "Care"], ["Medicines", "1", "Health"]] },
  lidl: { name: "Lidl grocery list", items: [["Bananas", "1 kg", "Produce"], ["Yoghurt", "4", "Dairy"], ["Pasta", "500 g", "Pantry"], ["Olive oil", "1", "Pantry"], ["Frozen vegetables", "1", "Frozen"], ["Water", "6 x 1.5 L", "Drinks"]] }
};

export async function ensureDefaultList() {
  const lists = await all("shopping_lists");
  if (!lists.some((l) => l.id === DEFAULT_LIST_ID)) {
    await save("shopping_lists", { id: DEFAULT_LIST_ID, name: "Shopping list", archived: false, createdAt: now() });
  }
  const items = await all("shopping_items");
  for (const item of items) {
    if (!item.listId) await save("shopping_items", { ...item, listId: DEFAULT_LIST_ID });
  }
  return (await all("shopping_lists")).find((l) => l.id === DEFAULT_LIST_ID);
}

export async function createList(id, { name }) {
  const title = String(name || "").trim();
  if (!title) throw new Error("Enter a list name.");
  const record = { id, name: title, archived: false, createdAt: now() };
  await save("shopping_lists", record);
  emit("shopping.list.created", { id, name: title });
  return record;
}

export async function renameList(id, name) {
  const list = (await all("shopping_lists")).find((l) => l.id === id);
  if (!list) throw new Error("List not found.");
  const title = String(name || "").trim();
  if (!title) throw new Error("Enter a list name.");
  await save("shopping_lists", { ...list, name: title });
  emit("shopping.list.updated", { id });
}

export async function archiveList(id, archived = true) {
  const list = (await all("shopping_lists")).find((l) => l.id === id);
  if (!list) throw new Error("List not found.");
  await save("shopping_lists", { ...list, archived });
  emit("shopping.list.updated", { id });
}

export async function duplicateList(id) {
  await ensureDefaultList();
  const list = (await all("shopping_lists")).find((l) => l.id === id);
  if (!list) throw new Error("List not found.");
  const copyId = crypto.randomUUID();
  await save("shopping_lists", { id: copyId, name: `${list.name} copy`, archived: false, createdAt: now() });
  const items = (await all("shopping_items")).filter((i) => (i.listId || DEFAULT_LIST_ID) === id && !i.linkedTransactionId);
  for (const item of items) {
    await save("shopping_items", { ...item, id: crypto.randomUUID(), listId: copyId, purchased: false, linkedTransactionId: null });
  }
  emit("shopping.list.created", { id: copyId });
  return copyId;
}

export async function addItem(id, input) {
  await ensureDefaultList();
  const name = String(input.name || "").trim();
  if (!name) throw new Error("Enter an item name.");
  const record = {
    id, listId: input.listId || DEFAULT_LIST_ID, name,
    category: String(input.category || "Other").trim() || "Other",
    quantity: String(input.quantity || "").trim(),
    unit: String(input.unit || "").trim(),
    notes: String(input.notes || "").trim(),
    priceMinor: null, purchased: false, linkedTransactionId: null, sort: Date.now()
  };
  await save("shopping_items", record);
  await save("meta", { id: `shop_tpl:${record.name.toLowerCase()}`, name: record.name, category: record.category, quantity: record.quantity });
  emit("shopping.item.created", { id, listId: record.listId });
  return record;
}

export async function updateItem(id, input) {
  const item = (await all("shopping_items")).find((i) => i.id === id);
  if (!item) throw new Error("Item not found.");
  const next = { ...item, ...input, id, name: String(input.name ?? item.name).trim() };
  if (!next.name) throw new Error("Enter an item name.");
  await save("shopping_items", next);
  emit("shopping.item.updated", { id });
  return next;
}

export async function setPurchased(id, purchased) {
  const item = (await all("shopping_items")).find((i) => i.id === id);
  if (!item) throw new Error("Item not found.");
  await save("shopping_items", { ...item, purchased, updatedAt: new Date().toISOString() });
  emit(purchased ? "shopping.item.purchased" : "shopping.item.updated", { id });
}

export async function removeItem(id) {
  await remove("shopping_items", id);
  emit("shopping.item.deleted", { id });
}

export async function applyTemplate(listId, key) {
  const template = TEMPLATES[key];
  if (!template) throw new Error("Unknown template.");
  await ensureDefaultList();
  let target = listId;
  if (!target) {
    target = crypto.randomUUID();
    await createList(target, { name: template.name });
  }
  for (const [name, quantity, category] of template.items) {
    await addItem(crypto.randomUUID(), { listId: target, name, quantity, category });
  }
  return target;
}
