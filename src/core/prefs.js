const KEY = "my-assistant-prefs";
export const PREFS_EVENT = "my-assistant:prefs";

export const START_ROUTES = [["dashboard", "Today"], ["planning", "Plan"], ["finance", "Money"], ["health", "Health"], ["progress", "Journal"], ["habits", "Habits"]];

export const TODAY_SECTIONS = [
  ["agenda", "Needs attention"],
  ["capture", "Quick capture"],
  ["money", "Money this month"],
  ["progress", "Personal progress"],
  ["week", "Next 7 days"],
  ["health", "Health today"],
  ["goals", "Goals"],
  ["backup", "Backup"]
];

const DEFAULTS = Object.freeze({ startRoute: "dashboard", hiddenSections: [], sectionOrder: TODAY_SECTIONS.map(([id]) => id) });

/** Keeps only known values, so a damaged or older preference never breaks the app. */
export function normalizePrefs(raw) {
  const source = raw && typeof raw === "object" ? raw : {};
  const known = new Set(TODAY_SECTIONS.map(([id]) => id));
  const startRoute = START_ROUTES.some(([id]) => id === source.startRoute) ? source.startRoute : DEFAULTS.startRoute;
  const hiddenSections = Array.isArray(source.hiddenSections) ? [...new Set(source.hiddenSections.filter((id) => known.has(id)))] : [];
  const given = Array.isArray(source.sectionOrder) ? source.sectionOrder.filter((id) => known.has(id)) : [];
  const sectionOrder = [...new Set([...given, ...DEFAULTS.sectionOrder])];
  return { startRoute, hiddenSections, sectionOrder };
}

export function readPrefs() {
  try {
    return normalizePrefs(JSON.parse(localStorage.getItem(KEY) || "{}"));
  } catch {
    return normalizePrefs({});
  }
}

export function writePrefs(patch) {
  const next = normalizePrefs({ ...readPrefs(), ...patch });
  try { localStorage.setItem(KEY, JSON.stringify(next)); } catch { /* private mode: keep defaults */ }
  dispatchEvent(new CustomEvent(PREFS_EVENT, { detail: next }));
  return next;
}

if (typeof addEventListener === "function") {
  addEventListener("storage", (event) => {
    if (event.key !== KEY) return;
    dispatchEvent(new CustomEvent(PREFS_EVENT, { detail: readPrefs() }));
  });
}

/** Sections in the chosen order, without hidden ones. */
export function visibleSections(prefs = readPrefs()) {
  const hidden = new Set(prefs.hiddenSections);
  return prefs.sectionOrder.filter((id) => !hidden.has(id));
}

export function moveSection(prefs, id, delta) {
  const order = [...prefs.sectionOrder];
  const from = order.indexOf(id);
  const to = from + delta;
  if (from < 0 || to < 0 || to >= order.length) return prefs;
  [order[from], order[to]] = [order[to], order[from]];
  return normalizePrefs({ ...prefs, sectionOrder: order });
}
