import { all, save, remove } from "../health/records.js";
import { emit } from "../core/events.js";

const now = () => new Date().toISOString();

export const listNotifications = async () => (await all("notifications")).sort((a, b) => b.createdAt.localeCompare(a.createdAt));

export async function pushNotification({ id, type, title, body, href }) {
  const existing = (await all("notifications")).find((n) => n.id === id);
  if (existing) return existing;
  const record = { id, type, title, body: body || "", href: href || "#/dashboard", read: false, createdAt: now() };
  await save("notifications", record);
  emit("notification.created", { id, title });
  return record;
}

export async function markRead(id) {
  const current = (await all("notifications")).find((n) => n.id === id);
  if (!current) return;
  await save("notifications", { ...current, read: true });
  emit("notification.read", { id });
}

export async function markAllRead() {
  for (const item of await all("notifications")) {
    if (!item.read) await save("notifications", { ...item, read: true });
  }
  emit("notification.read", { id: "all" });
}

export async function clearNotification(id) {
  await remove("notifications", id);
  emit("notification.cleared", { id });
}

export async function unreadCount() {
  return (await all("notifications")).filter((n) => !n.read).length;
}

export async function requestBrowserPermission() {
  if (!("Notification" in window)) throw new Error("This browser does not support notifications.");
  const result = await Notification.requestPermission();
  await save("meta", { id: "notify:permission", value: result, updatedAt: now() });
  return result;
}

export async function showBrowserNotification(title, body, href = "#/dashboard") {
  if (!("Notification" in window) || Notification.permission !== "granted") return false;
  const options = { body, icon: "./icon-192.png", data: { href }, tag: title };
  try {
    const registration = await navigator.serviceWorker?.getRegistration();
    if (registration?.showNotification) {
      await registration.showNotification(title, options);
      return true;
    }
  } catch { /* Fall through to the page notification, which some browsers still allow. */ }
  try {
    new Notification(title, options);
    return true;
  } catch {
    return false;
  }
}
