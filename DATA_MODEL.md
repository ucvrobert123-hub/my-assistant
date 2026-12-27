# Data Model

Database: `my-assistant-db`  
Version: `3`

## Existing V4 stores

`meta`, `operations`, `accounts`, `categories`, `ledger_transactions`, `savings_goals`, `savings_allocations`, `debts`, `debt_entries`, `budgets`, `audit_log`, `foods`, `meal_logs`, `workout_programs`, `workout_sessions`, `shopping_categories`, `shopping_items`, `shopping_checkouts`, `shopping_checkout_lines`

## Stores added in version 3

| Store | Purpose |
| --- | --- |
| `shopping_lists` | Named shopping lists. Default list id is `list:default`. |
| `reminders` | Title, date, time, priority, category, recurrence, completion. |
| `tasks` | Daily planning tasks. |
| `notifications` | In-app notification history. |
| `conversations` | Assistant messages stored on this device. |

## Meta records used by the new modules

- `shop_tpl:*` reusable shopping items
- `routine:*` user-created routines
- `rules:config` rule toggles
- `ai:config` endpoint and model
- `ai:secret` optional API key stored only in this browser
- `notify:permission` last browser permission result
- existing `weight:*`, `goal:*`, `journal:*`, `review:*`, `profile`

## Shopping compatibility

Existing `shopping_items` without `listId` are assigned to `list:default` when Shopping opens. Linked finance checkouts still use `linkedTransactionId` to prevent a second expense.

## Migration rules

- Version 3 creates missing stores only.
- Existing records are preserved.
- No store is deleted.
- User data is not reset.
- New debt opening entries store EUR. Older non-EUR debts keep their original stored values and are not converted.
- `shop:currentList` remembers the selected shopping list.
