import { h } from "../views/shared.js";
import { toast } from "./overlay.js";
import { parseCapture, captureProblem, CAPTURE_KINDS } from "../../today/capture.js";
import { createTask, deleteTask } from "../../tasks/tasks.js";
import { createReminder, deleteReminder } from "../../reminders/reminders.js";
import { load, post, reverse, writableAccounts } from "../../finance/service.js";
import { formatAmount, BASE_CURRENCY } from "../../finance/money.js";
import { saveEntry, deleteEntry } from "../../progress/journal.js";
import { formatDay } from "../../progress/dates.js";
import { todayIso } from "../../core/locale.js";

async function save(parsed, { accountId, categoryId }) {
  const id = crypto.randomUUID();
  if (parsed.kind === "task") {
    await createTask(id, { title: parsed.title, dueDate: parsed.date || "", priority: parsed.priority });
    return { message: `Task added${parsed.date ? ` for ${formatDay(parsed.date)}` : ""}.`, undo: () => deleteTask(id) };
  }
  if (parsed.kind === "reminder") {
    await createReminder(id, { title: parsed.title, date: parsed.date, time: parsed.time || "", priority: parsed.priority });
    return { message: `Reminder set for ${formatDay(parsed.date)}${parsed.time ? ` at ${parsed.time}` : ""}.`, undo: () => deleteReminder(id) };
  }
  if (parsed.kind === "expense" || parsed.kind === "income") {
    if (!accountId) throw new Error("Open a EUR account in Money first.");
    await post(id, { accountId, type: parsed.kind, amount: parsed.amountText, description: parsed.title, categoryId: categoryId || "", occurredOn: parsed.date || "" });
    return { message: `${parsed.kind === "income" ? "Income" : "Expense"} of ${formatAmount(parsed.amount, BASE_CURRENCY)} recorded.`, undo: () => reverse(id), undoLabel: "Reverse" };
  }
  const entry = await saveEntry({ title: parsed.title, type: "note", eventDate: parsed.date || todayIso() });
  return { message: "Journal note saved.", undo: () => deleteEntry(entry) };
}

/**
 * One line that becomes a task, reminder, expense, income or journal note.
 * The preview shows what will be saved and why; a chip changes the type.
 */
export function captureBox({ placeholder = "Add a task, reminder or expense…", label = "Quick capture" } = {}) {
  let forced = "";
  let finance = null;
  const field = h("input", { className: "field", ariaLabel: label, placeholder, autocomplete: "off", enterKeyHint: "done", "aria-describedby": "capture-preview" });
  const submit = h("button", { type: "submit", className: "btn btn--primary", textContent: "Add" });
  const preview = h("div", { className: "capture__preview", id: "capture-preview", ariaLive: "polite" });
  const money = h("div", { className: "inline", hidden: true });
  const account = h("select", { className: "field", ariaLabel: "Account" });
  const category = h("select", { className: "field", ariaLabel: "Category, optional" });
  money.append(account, category);

  const loadFinance = async () => {
    if (finance) return finance;
    const data = await load();
    finance = { accounts: writableAccounts(data.accounts), categories: data.categories.filter((c) => !c.archived) };
    account.replaceChildren(...finance.accounts.map((a) => h("option", { value: a.id, textContent: a.name })));
    return finance;
  };
  const fillCategories = (kind) => {
    const list = (finance?.categories || []).filter((c) => c.kind === kind);
    const keep = category.value;
    category.replaceChildren(h("option", { value: "", textContent: "No category" }), ...list.map((c) => h("option", { value: c.id, textContent: c.name })));
    if (list.some((c) => c.id === keep)) category.value = keep;
  };

  const paint = () => {
    const parsed = parseCapture(field.value, todayIso(), forced);
    if (parsed.empty) {
      preview.replaceChildren(h("span", { textContent: "Try “12.50 lunch”, “Call the bank tomorrow”, or “Dentist friday at 9:30”." }));
      money.hidden = true;
      return parsed;
    }
    const isMoney = parsed.kind === "expense" || parsed.kind === "income";
    money.hidden = !isMoney;
    if (isMoney) {
      loadFinance().then(() => {
        fillCategories(parsed.kind);
        account.hidden = finance.accounts.length < 2;
      }).catch(() => {});
    }
    const facts = [
      parsed.amount ? formatAmount(parsed.amount, BASE_CURRENCY) : null,
      parsed.title ? `“${parsed.title}”` : null,
      parsed.date ? formatDay(parsed.date) : null,
      parsed.time ? `at ${parsed.time}` : null,
      parsed.priority === "high" ? "high priority" : null
    ].filter(Boolean).join(" · ");
    preview.replaceChildren(
      h("span", { className: "field-label", textContent: "Will add" }),
      ...CAPTURE_KINDS.map(([id, text]) => h("button", {
        type: "button", className: `chip${id === parsed.kind ? " chip--space" : ""}`, textContent: text,
        "aria-pressed": String(id === parsed.kind),
        onclick: () => { forced = id; paint(); field.focus(); }
      })),
      h("span", { textContent: facts }),
      h("span", { className: "kpi-sub", textContent: `Because: ${parsed.reasons.join("; ")}.` })
    );
    return parsed;
  };

  const form = h("form", { className: "capture", ariaLabel: label },
    h("div", { className: "capture__row" }, field, submit), preview, money);
  field.addEventListener("input", () => { if (!field.value.trim()) forced = ""; paint(); });
  field.addEventListener("focus", () => { finance = null; });
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const parsed = paint();
    const problem = captureProblem(parsed);
    if (problem) { toast(problem, "warn"); field.focus(); return; }
    submit.disabled = true;
    try {
      if (parsed.kind === "expense" || parsed.kind === "income") await loadFinance();
      const result = await save(parsed, { accountId: account.value || finance?.accounts[0]?.id, categoryId: category.value });
      field.value = "";
      forced = "";
      paint();
      toast(result.message, "ok", { label: result.undoLabel || "Undo", run: result.undo });
    } catch (err) {
      toast(err.message, "error");
    } finally {
      submit.disabled = false;
      field.focus();
    }
  });
  paint();
  return h("section", { className: "panel capture-panel", "aria-labelledby": "capture-title" },
    h("div", { className: "panel__head" },
      h("h2", { className: "panel__title", id: "capture-title", textContent: label }),
      h("span", { className: "kpi-sub", textContent: "Fixed rules, stays on this device" })),
    form);
}
