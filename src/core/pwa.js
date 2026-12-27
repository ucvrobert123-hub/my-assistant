export function registerServiceWorker() {
  if (!("serviceWorker" in navigator)) return;
  let accepted = false;
  navigator.serviceWorker.addEventListener("controllerchange", () => { if (accepted) location.reload(); });
  const offer = (worker) => {
    if (document.querySelector(".update")) return;
    const button = Object.assign(document.createElement("button"), { type: "button", className: "btn update", textContent: "New version available. Tap to reload." });
    // The reload happens only on tap, so a form being filled in is not lost.
    button.onclick = () => { accepted = true; worker.postMessage("skipWaiting"); };
    document.body.append(button);
  };
  navigator.serviceWorker.register("./sw.js").then((reg) => {
    if (reg.waiting && navigator.serviceWorker.controller) offer(reg.waiting);
    reg.addEventListener("updatefound", () => {
      const worker = reg.installing;
      worker.addEventListener("statechange", () => { if (worker.state === "installed" && navigator.serviceWorker.controller) offer(worker); });
    });
  }).catch((e) => console.warn("Offline mode unavailable:", e));
}
