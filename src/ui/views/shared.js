export function h(tag, props = {}, ...children) {
  const el = Object.assign(document.createElement(tag), props);
  el.append(...children);
  return el;
}
export const view = (title, ...children) =>
  h("section", { className: "view" }, h("header", { className: "view-header" }, h("h1", { className: "view-title", textContent: title })), ...children);
