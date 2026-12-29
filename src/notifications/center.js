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

async function workerRegistration() {
  if (!navigator.serviceWorker) return null;
  const existing = await navigator.serviceWorker.getRegistration();
  if (existing?.active) return existing;
  return Promise.race([
    navigator.serviceWorker.ready,
    new Promise((resolve) => setTimeout(() => resolve(existing || null), 3000))
  ]);
}

async function markBrowserShown(id) {
  const current = (await all("notifications")).find((n) => n.id === id);
  if (!current || current.browserShown) return;
  await save("notifications", { ...current, browserShown: true });
}

export async function showBrowserNotification(title, body, href = "#/dashboard", tag = title) {
  if (!("Notification" in window) || Notification.permission !== "granted") return false;
  const options = {
    body,
    icon: "./icon-192.png",
    badge: "./icon-192.png",
    data: { href },
    tag,
    renotify: false
  };
  try {
    const registration = await workerRegistration();
    if (registration?.showNotification) {
      try {
        await registration.showNotification(title, { ...options, actions: [{ action: "open", title: "Open" }] });
      } catch {
        await registration.showNotification(title, options);
      }
      if (tag.startsWith("notif:")) await markBrowserShown(tag);
      return true;
    }
  } catch { /* Fall through to the page notification, which some browsers still allow. */ }
  try {
    new Notification(title, options);
    if (tag.startsWith("notif:")) await markBrowserShown(tag);
    return true;
  } catch {
    return false;
  }
}

/** Shows unread notices that never reached the system tray, once each, when the app opens again. */
export async function recoverBrowserNotifications(limit = 5) {
  if (!("Notification" in window) || Notification.permission !== "granted") return 0;
  const pending = (await listNotifications()).filter((note) => !note.read && !note.browserShown).slice(0, limit);
  let shown = 0;
  for (const note of pending) {
    if (await showBrowserNotification(note.title, note.body, note.href, note.id)) shown += 1;
  }
  return shown;
}
