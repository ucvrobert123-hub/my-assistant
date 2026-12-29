import { h } from "./shared.js";
import { input, select, formSheet } from "../components/forms.js";
import { openOverlay, toast } from "../components/overlay.js";
import { NUTRIENTS, addFood, editFood, saveFood } from "../../health/nutrition.js";
import { foldText, matchesWords } from "../../progress/store.js";

const button = (text, onclick) => h("button", { type: "button", className: "btn", textContent: text, onclick });

export function foodForm(refresh, food, draft = food) {
  const name = input("name", "Food name");
  const fields = NUTRIENTS.map(([k, label, unit]) => input(k, `${label} (${unit}), optional`, "decimal"));
  const estimate = select("estimate", "Values are", [["no", "Exact (per 100 g)"], ["yes", "Estimated (per 100 g)"]]);
  if (draft) {
    name.value = draft.name;
    NUTRIENTS.forEach(([k], i) => { if (draft.per100[k] != null) fields[i].value = draft.per100[k] / 100; });
    estimate.value = draft.estimate ? "yes" : "no";
  }
  formSheet(food ? "Edit food" : "Add food", [name, ...fields, estimate], food ? (_, d) => editFood(food, d) : addFood, refresh);
}

async function lookup(code, refresh) {
  if (!/^\d{8,14}$/.test(code)) throw new Error("A barcode has 8 to 14 digits.");
  const url = `https://world.openfoodfacts.org/api/v2/product/${code}.json?fields=product_name,brands,nutriments`;
  let data;
  try {
    const res = await fetch(url);
    if (!res.ok && res.status !== 404) throw new Error();
    data = await res.json();
  } catch { throw new Error("Open Food Facts is unreachable. Add the food manually."); }
  if (!data.product) throw new Error("Product not found. Add it manually.");
  const n = data.product.nutriments || {};
  const value = (key) => { const v = n[`${key}_100g`]; return typeof v === "number" && v >= 0 ? Math.round(v * 100) : null; };
  const draft = { name: [data.product.product_name, data.product.brands].filter(Boolean).join(", "), estimate: true,
    per100: { kcal: value("energy-kcal"), protein: value("proteins"), carbs: value("carbohydrates"), fat: value("fat"), fiber: value("fiber") } };
  toast("From Open Food Facts. Check against the package.");
  setTimeout(() => foodForm(refresh, undefined, draft), 250);
}

export const scanButton = (refresh) => button("Barcode", () => {
  const manual = input("code", "Barcode number", "numeric"), error = h("p", { role: "alert", className: "warning" });
  const video = h("video", { muted: true, playsInline: true, className: "scanner", hidden: true });
  let stream, timer, done = false;
  const stop = () => { done = true; clearTimeout(timer); stream?.getTracks().forEach((t) => t.stop()); };
  const submit = async (code) => {
    try { await lookup(code.trim(), refresh); close(); }
    catch (e) { error.textContent = e.message; }
  };
  const camera = button("Scan with camera", async () => {
    camera.disabled = true;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" } });
      if (done) return stop();
      video.srcObject = stream; video.hidden = false; await video.play();
      const detector = new BarcodeDetector({ formats: ["ean_13", "ean_8", "upc_a", "upc_e"] });
      const tick = async () => {
        if (done) return;
        try {
          const [found] = await detector.detect(video);
          if (found) { manual.value = found.rawValue; stop(); video.hidden = true; return submit(found.rawValue); }
        } catch (e) { error.textContent = `Scanning failed: ${e.message}`; return stop(); }
        timer = setTimeout(tick, 300);
      };
      tick();
    } catch { error.textContent = "Camera unavailable. Type the number instead."; camera.disabled = false; }
  });
  const supported = "BarcodeDetector" in window && navigator.mediaDevices;
  const close = openOverlay("Barcode", h("div", { className: "stack" },
    supported ? camera : h("p", { textContent: "This browser cannot scan. Type the number under the barcode." }),
    video, manual, button("Look up", () => submit(manual.value)), error, h("p", { textContent: "Data: Open Food Facts. The number is sent to their server." })), stop);
});

export function rank(foods, logs) {
  const last = new Map();
  for (const l of logs) if (l.date > (last.get(l.name) || "")) last.set(l.name, l.date);
  return [...foods].sort((a, b) => Boolean(b.favorite) - Boolean(a.favorite) || (last.get(b.name) || "").localeCompare(last.get(a.name) || "") || a.name.localeCompare(b.name));
}

export function foodLibrary(foods, logs, refresh) {
  const search = input("search", "Search my foods"), list = h("div");
  const draw = () => {
    const query = foldText(search.value.trim());
    const found = rank(foods, logs).filter((f) => !query || matchesWords(f.name, query));
    if (!found.length) {
      list.replaceChildren(h("p", { className: "empty-state", textContent: query ? "Nothing matched." : "No foods in the library yet." }));
      return;
    }
    list.replaceChildren(...found.map((f) =>
      h("div", { className: "row" }, h("span", { textContent: f.name }),
        button(f.favorite ? "★" : "☆", async () => {
          try { await saveFood({ ...f, favorite: !f.favorite }); await refresh(); } catch (e) { toast(e.message, "error"); }
        }),
        h("button", { type: "button", className: "btn", textContent: "Edit", "data-search-edit": `food:${f.id}`, onclick: () => foodForm(refresh, f) }))));
  };
  search.oninput = draw;
  draw();
  return h("div", { className: "stack" }, search, list);
}
