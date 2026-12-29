const PREFIX = "my-assistant-";
const CACHE = PREFIX + "v7.2";
const FILES = ["./", "./icon-192.png", "./icon-512.png", "./index.html", "./manifest.webmanifest", "./src/commands/registry.js", "./src/core/ai-retire.js", "./src/core/backup/backup.js", "./src/core/backup/validation.js", "./src/core/backup/localArchive.js", "./src/core/backup/localPolicy.js", "./src/core/backup/session.js", "./src/finance/plan.js", "./src/calendar/events.js", "./src/health/measures.js", "./src/analytics/life.js", "./src/core/db/client.js", "./src/core/db/record.js", "./src/core/db/revision.js", "./src/core/events.js", "./src/core/live.js", "./src/core/locale.js", "./src/core/owner.js", "./src/core/prefs.js", "./src/core/pwa.js", "./src/core/router.js", "./src/core/theme.js", "./src/core/version.js", "./src/finance/insights.js", "./src/finance/money.js", "./src/finance/service.js", "./src/goals/personal.js", "./src/health/metabolism.js", "./src/health/nutrition.js", "./src/health/records.js", "./src/journal/journal.js", "./src/main.js", "./src/notifications/center.js", "./src/planning/countdown.js", "./src/planning/daily.js", "./src/progress/consistency.js", "./src/progress/dates.js", "./src/progress/habits.js", "./src/progress/journal.js", "./src/progress/milestones.js", "./src/progress/reality.js", "./src/progress/snapshot.js", "./src/progress/store.js", "./src/reminders/reminders.js", "./src/rules/engine.js", "./src/search/pending.js", "./src/search/records.js", "./src/shopping/lists.js", "./src/styles/base.css", "./src/styles/components.css", "./src/styles/layout.css", "./src/styles/progress.css", "./src/styles/tokens.css", "./src/tasks/tasks.js", "./src/today/agenda.js", "./src/today/capture.js", "./src/ui/backupPrompt.js", "./src/ui/compatibility.js", "./src/ui/components/agendaRow.js", "./src/ui/components/capture.js", "./src/ui/components/forms.js", "./src/ui/components/kit_signature.js", "./src/ui/components/overlay.js", "./src/ui/components/period.js", "./src/ui/components/presentation.js", "./src/ui/progress/parts.js", "./src/ui/restoreReview.js", "./src/ui/shell.js", "./src/ui/shortcuts.js", "./src/ui/views/activityCalendarView.js", "./src/ui/views/analyticsView.js", "./src/ui/views/financePlanSection.js", "./src/ui/views/fitnessProgressView.js", "./src/ui/views/localBackupPanel.js", "./src/ui/views/personalEventsView.js", "./src/ui/views/dashboardView.js", "./src/ui/views/debtSection.js", "./src/ui/views/distribute.js", "./src/ui/views/financeSlides.js", "./src/ui/views/financeView.js", "./src/ui/views/foodTools.js", "./src/ui/views/foodView.js", "./src/ui/views/goalCenterView.js", "./src/ui/views/goalSlides.js", "./src/ui/views/habitsView.js", "./src/ui/views/healthSlides.js", "./src/ui/views/healthView.js", "./src/ui/views/journalView.js", "./src/ui/views/kit.js", "./src/ui/views/milestonesView.js", "./src/ui/views/moneyInsights.js", "./src/ui/views/moreView.js", "./src/ui/views/planSection.js", "./src/ui/views/planningView.js", "./src/ui/views/profileView.js", "./src/ui/views/progressJournalView.js", "./src/ui/views/realityView.js", "./src/ui/views/remindersView.js", "./src/ui/views/reportSection.js", "./src/ui/views/settingsView.js", "./src/ui/views/shared.js", "./src/ui/views/shoppingView.js", "./src/ui/views/weeklyReviewView.js", "./src/ui/views/workoutView.js", "./sw.js"];
const CRITICAL = new Set(["./", "./index.html", "./src/main.js"]);

self.addEventListener("install", (e) => e.waitUntil(caches.open(CACHE).then(async (cache) => {
  const results = await Promise.allSettled(FILES.map((f) => cache.add(new Request(f, { cache: "reload" }))));
  const failed = FILES.filter((_, i) => results[i].status === "rejected");
  if (failed.some((f) => CRITICAL.has(f))) throw new Error(`Critical cache files failed: ${failed.join(", ")}`);
})));
self.addEventListener("message", (e) => { if (e.data === "skipWaiting") self.skipWaiting(); });
self.addEventListener("activate", (e) => e.waitUntil(caches.keys()
  .then((keys) => Promise.all(keys.filter((k) => k.startsWith(PREFIX) && k !== CACHE).map((k) => caches.delete(k))))
  .then(() => self.clients.claim())));
self.addEventListener("push", (e) => {
  let payload = { title: "My Assistant", body: "Open My Assistant.", href: "#/dashboard" };
  try { if (e.data) payload = { ...payload, ...e.data.json() }; } catch { /* A push with no readable body still opens the app. */ }
  e.waitUntil(self.registration.showNotification(payload.title, {
    body: payload.body,
    icon: "./icon-192.png",
    badge: "./icon-192.png",
    tag: payload.tag || payload.title,
    renotify: false,
    data: { href: payload.href || "#/dashboard" },
    actions: [{ action: "open", title: "Open" }]
  }));
});
self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  if (e.action && e.action !== "open") return;
  const href = e.notification.data?.href || "./#/dashboard";
  const target = new URL(href.replace(/^#/, "./#"), self.registration.scope).href;
  e.waitUntil(self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((clients) => {
    const open = clients.find((client) => client.url.startsWith(self.registration.scope));
    if (open) {
      open.focus();
      if ("navigate" in open) return open.navigate(target);
      return open.postMessage({ type: "open-route", href });
    }
    return self.clients.openWindow(target);
  }));
});
self.addEventListener("fetch", (e) => {
  const { request } = e;
  if (request.method !== "GET" || !request.url.startsWith(self.registration.scope)) return;
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    try {
      const fresh = await fetch(request);
      if (fresh && fresh.ok) cache.put(request, fresh.clone());
      return fresh;
    } catch {
      const hit = await cache.match(request, { ignoreSearch: true });
      if (hit) return hit;
      return request.mode === "navigate" ? cache.match("./index.html") : Response.error();
    }
  })());
});
