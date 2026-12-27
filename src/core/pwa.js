export function registerServiceWorker() {
  if (!("serviceWorker" in navigator)) return;
  let accepted = false;
  navigator.serviceWorker.addEventListener("controllerchange", () => { if (accepted) location.reload(); });
  const offer = (worker) => {
    if (document.querySelector(".update")) return;
    const button = Object.assign(document.createElement("button"), { type: "button", className: "btn btn--primary update", textContent: "A new version is ready. Tap to update." });
    button.onclick = () => { accepted = true; worker.postMessage("skipWaiting"); };
    const main = document.getElementById("app-content");
    if (main) {
      let stage = document.querySelector(".app-stage");
      if (!stage) {
        stage = document.createElement("div");
        stage.className = "app-stage";
        main.before(stage);
        stage.append(main);
      }
      stage.prepend(button);
    } else document.body.append(button);
  };
  navigator.serviceWorker.register("./sw.js").then((reg) => {
    if (reg.waiting && navigator.serviceWorker.controller) offer(reg.waiting);
    reg.addEventListener("updatefound", () => {
      const worker = reg.installing;
      worker.addEventListener("statechange", () => { if (worker.state === "installed" && navigator.serviceWorker.controller) offer(worker); });
    });
  }).catch((e) => console.warn("Offline mode unavailable:", e));
}
