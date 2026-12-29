const KEY = "my-assistant-theme";
const THEMES = new Set(["light", "dark", "system"]);

export function readThemePreference() {
  try {
    const stored = localStorage.getItem(KEY);
    return THEMES.has(stored) ? stored : "system";
  } catch {
    return "system";
  }
}

export function resolvedTheme(preference = readThemePreference()) {
  if (preference === "dark" || preference === "light") return preference;
  return window.matchMedia?.("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

let themeTimer = 0;

export function applyTheme(preference = readThemePreference()) {
  const theme = resolvedTheme(preference);
  const root = document.documentElement;
  const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;
  if (!reduce) {
    root.classList.add("theme-animate");
    clearTimeout(themeTimer);
    themeTimer = setTimeout(() => root.classList.remove("theme-animate"), 200);
  }
  root.dataset.theme = theme;
  root.style.colorScheme = theme;
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute("content", theme === "dark" ? "#161411" : "#f3efe6");
  const label = document.querySelector(".sidebar-footer__label");
  if (label) label.textContent = theme === "dark" ? "Ink" : "Paper";
  return theme;
}

export function setThemePreference(preference) {
  const next = THEMES.has(preference) ? preference : "system";
  try { localStorage.setItem(KEY, next); } catch {}
  return applyTheme(next);
}

export function startTheme() {
  applyTheme();
  window.matchMedia?.("(prefers-color-scheme: dark)")?.addEventListener?.("change", () => {
    if (readThemePreference() === "system") applyTheme("system");
  });
  window.addEventListener("storage", (event) => {
    if (event.key !== KEY) return;
    applyTheme();
    dispatchEvent(new Event("my-assistant:theme"));
  });
}
