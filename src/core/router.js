export function parseHashRoute(hash = "") {
  const withoutHash = String(hash).replace(/^#/, "");
  const pathOnly = withoutHash.split("?")[0];
  return pathOnly.replace(/^\/+|\/+$/g, "").toLowerCase();
}
export function formatHash(routeId) { return `#/${routeId}`; }

export function createRouter({ routes, defaultRoute, onRouteChange }) {
  if (!routes || typeof routes !== "object") throw new Error("Router requires a routes object.");
  if (!Object.prototype.hasOwnProperty.call(routes, defaultRoute)) throw new Error(`Default route "${defaultRoute}" is not registered.`);
  let currentRouteId = null, started = false;

  const resolveRouteId = (rawHash) => {
    const candidate = parseHashRoute(rawHash);
    return candidate && Object.prototype.hasOwnProperty.call(routes, candidate) ? candidate : defaultRoute;
  };
  const syncUrl = (routeId, { replace = false } = {}) => {
    const targetHash = formatHash(routeId);
    if (window.location.hash === targetHash) return;
    if (replace && window.history?.replaceState) window.history.replaceState(null, "", targetHash);
    else window.location.hash = targetHash;
  };
  function activateRoute(routeId, { isInitial = false, replaceInvalid = false } = {}) {
    if (replaceInvalid) syncUrl(routeId, { replace: true });
    if (currentRouteId === routeId && !isInitial) return;
    const previousRoute = currentRouteId ? routes[currentRouteId] : null;
    currentRouteId = routeId;
    onRouteChange?.(routes[routeId], { isInitial, previousRoute });
  }
  const handleHashChange = () => {
    const rawHash = window.location.hash;
    const resolvedId = resolveRouteId(rawHash);
    activateRoute(resolvedId, { isInitial: false, replaceInvalid: rawHash !== formatHash(resolvedId) });
  };
  return {
    start() {
      if (started) return;
      started = true;
      const rawHash = window.location.hash;
      const resolvedId = resolveRouteId(rawHash);
      window.addEventListener("hashchange", handleHashChange);
      activateRoute(resolvedId, { isInitial: true, replaceInvalid: rawHash !== formatHash(resolvedId) });
    },
    stop() { if (!started) return; started = false; window.removeEventListener("hashchange", handleHashChange); },
    navigate(routeId) {
      const resolvedId = Object.prototype.hasOwnProperty.call(routes, routeId) ? routeId : defaultRoute;
      const targetHash = formatHash(resolvedId);
      if (window.location.hash !== targetHash) { window.location.hash = targetHash; return; }
      if (currentRouteId !== resolvedId) activateRoute(resolvedId, { isInitial: false });
    },
    getCurrentRoute: () => (currentRouteId ? routes[currentRouteId] : null)
  };
}
