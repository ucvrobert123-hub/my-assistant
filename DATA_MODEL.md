# Data Model

Database: `my-assistant-db`  
Version: `4` (v6.0 Personal OS; unchanged in v6.1)  
Data format: `DATA_VERSION = 1` (`src/core/version.js`)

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
- `app:schema` (reserved since v6.1). v6.1 does not write it. If a later version changes record shapes without raising the database version, it records `{ id: "app:schema", dataVersion }` here. v6.1 refuses to open a database, or restore a backup, whose `dataVersion` is above `1`.

## Milestone fields added in v6.1

- `completedValue` (numeric milestones) is the progress value recorded at completion. A later change in the linked source does not change a completed milestone. It is `null` for other milestones.
- "Complete with date" moves `startDate` back when the chosen date is earlier. The edit form refuses a completion date before the start date. Both refuse future completion dates.

## Task fields (v7.0)

No database version change. Records written by older versions are read unchanged.

- `tasks` rows: `id`, `title`, `notes`, `priority` (`normal`, `high`), `dueDate`, `goalId` (links the task to a personal goal), `reminderId`, `completed`, `completedAt`, `createdAt`, `updatedAt`.
- `recurrence` (new, optional): `daily`, `weekdays`, `weekly`, or `monthly`. Absent means the task does not repeat. A repeating task without a date starts today.
- `recurringFrom` (new, optional): on the completed copy stored when a repeating task is completed. Its id is `<task id>@<date it was due>`. The task itself keeps its id and moves to its next date after today.
- Monthly repeats keep the day of the month when it exists and otherwise use the last day of the month, so a task due on 31 January moves to 28 February and then 28 March.

## Device preferences (v7.0)

These are kept in the browser's `localStorage`, not in IndexedDB, and are not part of backups:

- `my-assistant-prefs`: start screen and the order and visibility of Today sections.
- `my-assistant-recent-searches`: the last five searches, shown when Search opens empty and cleared from Settings.
- `my-assistant-theme`: Light, Dark, or System.

## Records added in v7.1

The database stays at version 4 and `DATA_VERSION` stays 1. New records are extra `meta` rows, so v7.0 can still open the database. Older backups restore, and the new records start empty. New backups include these rows because `meta` is already exported.

| Id prefix | Purpose |
| --- | --- |
| `plan:income:` | Estimated income. Cadence `weekly` or `monthly`. Never posted as a ledger transaction. |
| `plan:bill:` | Estimated bill. Optional category. Never posted as spending. |
| `plan:week:` | Weekly category budget for one week start. Separate from the monthly budget. |
| `plan:emergency` | Points at an existing savings goal. Does not copy the money. |
| `event:` | Personal calendar event. Optional links to a task, goal, and reminder. `cancelled` hides it. |
| `measure:` | Body measurement: name, value, unit, date. Weight stays in `weight:` records. |
| `backup:local` | Local backup settings: enabled, frequency, stale warning. The password is not stored. |

Local backup copies live in a separate database, `my-assistant-local-backups`, store `snapshots`. They are encrypted with the same password format as a downloaded backup. Clearing site data removes them together with the main records.

## Backup file

Format 1 (`{ app: "my-assistant", format: 1, dbVersion, appVersion, exportedAt, data, checksum }`) is wrapped by format 2 (PBKDF2-SHA-256 with 210,000 iterations and AES-GCM). Since v6.1, format 1 includes `appVersion`, and the format 2 wrapper repeats `dbVersion` and `appVersion` in clear text, so a newer backup is refused before the password is asked for. Older backups without `appVersion` are still accepted. Checksums are calculated for each `dbVersion`.

## Obsolete AI data

V5.3 removes `ai:config` and `ai:secret` from `meta` on startup, and clears the session API key. Other personal records are left unchanged. Historical `conversations` rows are not deleted automatically.

## Shopping compatibility

Existing `shopping_items` without `listId` are assigned to `list:default` when Shopping opens. Linked finance checkouts still use `linkedTransactionId` to prevent a second expense.

## Migration rules

- A database above version 4, or with a newer `app:schema.dataVersion`, is never opened for writing, upgraded, deleted, or rewritten (v6.1 and later). V5.10 and older lack this guard. They stop with an IndexedDB "requested version is less than the existing version" error and leave the data unchanged.
- Version 4 creates `journal_entries`, `habits`, `habit_completions`, and `milestones` with their indexes. It changes nothing else. A failed upgrade rolls back to version 3 with every record.
- Version 3 creates missing stores only.
- Existing records are preserved.
- No store is deleted.
- User data is not reset.
- New debt opening entries store EUR. Older non-EUR debts keep their original stored values and are not converted.
- `shop:currentList` remembers the selected shopping list.
