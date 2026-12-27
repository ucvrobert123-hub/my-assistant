import { h, view } from "./shared.js";
import { load, balance } from "../../finance/service.js";
import { formatAmount } from "../../finance/money.js";

export const dashboardView = {
  id: "dashboard", label: "Dashboard", title: "Dashboard — My Assistant",
  render() {
    const body = h("div", { className: "panel stack" });
    load().then(({ accounts, ledger_transactions: rows }) => {
      if (!accounts.length) return body.append(h("p", { textContent: "No accounts yet." }), h("a", { className: "ghost-link", href: "#/finance", textContent: "Add your first account" }));
      for (const c of ["EUR", "RON"]) {
        const mine = accounts.filter((a) => a.currency === c);
        if (mine.length) body.append(h("div", { className: "row" }, h("span", { textContent: `Available in ${c}` }),
          h("strong", { textContent: formatAmount(mine.reduce((s, a) => s + balance(rows, a.id), 0n), c) })));
      }
    }).catch((e) => (body.textContent = `Storage error: ${e.message}`));
    return view("Dashboard", body, h("a", { className: "ghost-link", href: "#/settings", textContent: "Settings and backup" }));
  }
};
