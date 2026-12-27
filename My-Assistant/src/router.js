export const ROUTES = [
  { path: "/dashboard", label: "Dashboard" },
  { path: "/finance", label: "Finance" },
  { path: "/health", label: "Health" },
  { path: "/settings", label: "Settings" },
];

export function getRoute() {
  const hash = window.location.hash || "#/dashboard";
  const clean = hash.replace(/^#/, "");
  return ROUTES.some((r) => r.path === clean) ? clean : "/dashboard";
}
