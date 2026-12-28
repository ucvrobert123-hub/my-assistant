# Data Model

Database: `my-assistant-db`  
Version: `4` (v6.0 Personal OS)

## Existing V4 stores

`meta`, `operations`, `accounts`, `categories`, `ledger_transactions`, `savings_goals`, `savings_allocations`, `debts`, `debt_entries`, `budgets`, `audit_log`, `foods`, `meal_logs`, `workout_programs`, `workout_sessions`, `shopping_categories`, `shopping_items`, `shopping_checkouts`, `shopping_checkout_lines`

## Stores added in version 3

| Store | Purpose |
| --- | --- |
| `shopping_lists` | Named shopping lists. Default list id is `list:default`. |
| `reminders` | Title, date, time, priority, category, recurrence, completion. |
| `tasks` | Daily planning tasks. |
| `notifications` | In-app notification history. |
| `conversations` | Unused historical assistant messages. Kept so existing databases and backups still open. |

## Stores added in version 4

All four use `keyPath: "id"`. Dates are local calendar dates `YYYY-MM-DD`; timestamps are ISO strings.

| Store | Indexes | Fields |
| --- | --- | --- |
| `journal_entries` | `by_eventDate`, `by_type` | `id` (`pj:<uuid>`, or `journal:*` for moved notes), `title`, `description`, `type`, `category`, `eventDate`, `createdAt`, `updatedAt`, `tags[]`, `importance` 0–3, `value`, `unit`, `links[]` of `{kind, id}` (`milestone`, `habit`, `savings`, `goal`, `transaction`), optional `image {dataUrl, width, height, name}`, optional `mood` kept from older notes |
| `habits` | `by_status` | `id` (`habit:<uuid>`), `name`, `description`, `category`, `icon`, `color`, `frequency` (`{type: "daily"}`, `{type: "days", days: [0–6, Monday = 0]}`, `{type: "times_per_week", times}`, `{type: "weekly"}`, `{type: "interval", interval}`), `startDate`, `endDate`, `status` (`active`, `paused`, `archived`), `pauses[]` of `{from, to}`, `archivedOn`, `weeklyTarget`, `target`, `unit`, `allowMultiple`, `reminderTime`, `createdAt`, `updatedAt` |
| `habit_completions` | `by_habitId`, `by_date`, `by_habit_date` (`[habitId, date]`) | `id` (`hc:<habitId>:<date>`, with a random suffix when several entries per day are allowed), `habitId`, `date`, `status` (`done`, `partial`), `value`, `note`, `createdAt`, `updatedAt` |
| `milestones` | `by_status`, `by_category` | `id` (`ms:<uuid>`), `title`, `description`, `category`, `customCategory`, `startDate`, `targetDate`, `completedDate`, `status` (`planned`, `in_progress`, `completed`, `paused`, `cancelled`), `importance`, `kind` (`binary`, `numeric`), `targetValue`, `startValue`, `currentValue`, `unit`, `progress`, `notes`, `source` (`null` or `{kind: "savings_goal" \| "habit" \| "weight", id}`), `createdAt`, `updatedAt` |

Relationships: completions point to their habit; journal entries hold links; milestones may follow one chosen record. Deleting a habit deletes its completions, removes journal links to it, and turns milestones that followed it into manual ones with the last counted value. Deleting a milestone removes journal links to it. Statistics are never stored.

## Meta records used by the modules

- `shop_tpl:*` reusable shopping items
- `routine:*` user-created routines
- `rules:config` rule toggles, including `habitReminder`
- `notify:permission` last browser permission result
- `owner` personal profile for Robert. Created automatically if missing. This is not a finance account.
- existing `weight:*`, `goal:*`, `review:*`, `profile`
- `journal:*` notes from before v6.0. They show as General notes in the Progress Journal and move into `journal_entries` when edited.

## Obsolete AI data

V5.3 removes `ai:config` and `ai:secret` from `meta` on startup, and clears the session API key. Other personal records are left unchanged. Historical `conversations` rows are not deleted automatically.

## Shopping compatibility

Existing `shopping_items` without `listId` are assigned to `list:default` when Shopping opens. Linked finance checkouts still use `linkedTransactionId` to prevent a second expense.

## Migration rules

- Version 4 creates `journal_entries`, `habits`, `habit_completions`, and `milestones` with their indexes. It changes nothing else. A failed upgrade rolls back to version 3 with every record.
- Version 3 creates missing stores only.
- Existing records are preserved.
- No store is deleted.
- User data is not reset.
- New debt opening entries store EUR. Older non-EUR debts keep their original stored values and are not converted.
- `shop:currentList` remembers the selected shopping list.
