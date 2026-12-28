# Personal OS (v6.0)

Four modules that record progress over time: Progress Journal, Consistency, Milestones, and Reality Check. Everything stays in this browser's IndexedDB. There is no login, no AI, and no external service. Nothing is pre-filled: every number on these screens comes from records the owner entered.

## Routes

| Route | Screen | What it does |
| --- | --- | --- |
| `#/progress` | Progress Journal | Achievements, reflections, and life events with type, date, category, importance, tags, optional value, optional image, and links to other records |
| `#/habits` | Consistency | Habits with their own rhythm, today's checklist, completion history, statistics, pause and archive |
| `#/milestones` | Milestones | Big goals: done-or-not or numeric, optionally following a savings goal, a habit, or the latest weight |
| `#/reality` | Reality Check | Plain statements from stored records, each with its period and source, plus like-for-like comparisons |
| `#/journal` | Life Timeline | The earlier combined timeline, now also showing journal entries and completed milestones |

Navigation: the desktop sidebar has a "Personal progress" group. On a phone, More opens the same four screens first. The floating Search and Quick add can open and create all of them.

## Progress Journal

- Types: Achievement, Personal reflection, Financial progress, Health and fitness, Career progress, Learning and skills, Important life event, Challenge overcome, General note.
- Only the title is required. The date defaults to today and must be a real calendar date.
- Images are reduced in the browser to at most 1024 px and stored as JPEG inside the entry. Large photos are refused rather than stored at full size.
- Links point to milestones, habits, savings goals, personal goals, or transactions. Links are stored on the entry only. A milestone finds its entries by looking for links to it.
- Filters: text (title, description, category, type, tags), type, category, minimum importance, date range, quick periods. The timeline is grouped by month and shows 25 entries at a time.
- Insights: entries this month and in the last 30 days, most frequent types in 90 days, important achievements, life events, and a 12-month bar chart. All counts come from stored entries.
- Journal notes written before v6.0 (`meta` rows `journal:*`) appear as General notes without being rewritten. Editing one moves it into `journal_entries` under the same id, in the same transaction that removes the old row. Deleting one removes the old row.

## Consistency

- Frequencies: every day, chosen weekdays, several times per week, once a week, every N days. Optional end date, weekly target, amount per session with unit, several entries per day, and a reminder time.
- One completion per habit and day, enforced by the record id `hc:<habitId>:<date>`. A second tap shows "already marked" instead of creating a duplicate. Habits that allow several entries per day get a random suffix.
- Completions can be added for past days, corrected (including moving to another date), and undone. Future dates and dates before the habit's start are refused. A value below the amount per session is stored as partly done.
- Pause, resume, archive, and restore keep the history. Paused and archived days are never expected, so they do not lower rates or break streaks.

Statistics rules (`src/progress/consistency.js`):

- Today and the current week count only once completed. They never show as missed.
- Day-based habits are measured on scheduled days. Rest days are neutral.
- Several-times-per-week and weekly habits are measured per Monday–Sunday week against their own target, never as a daily streak. Weeks only partly inside the habit's active dates or a custom range get a proportional target.
- Streaks count scheduled days or weeks. Paused time neither adds to nor breaks a run.
- Statistics are computed from records on demand. Nothing derived is stored, so nothing can go stale.

## Milestones

- Statuses: Planned, In progress, Completed, Paused, Cancelled. Completing asks for the date. Reopening clears it.
- Done-or-not milestones can carry an optional progress estimate.
- Numeric milestones have a target and optional starting value. The current number is either entered by hand or read from one record the owner explicitly chooses: a savings goal (allocated EUR), a habit (completed sessions since the milestone's start date), or the latest recorded weight. Nothing is matched by name.
- A starting value above the target (for example weight 90 → 80 kg) counts progress downwards.
- If the chosen record is deleted, the milestone says so. Deleting a habit turns milestones that followed it into manual ones that keep the last counted value.
- The completed list is a timeline with how long each milestone took.

## Reality Check

Rules (`src/progress/reality.js`):

- An area appears only when it has records: Finance (active EUR accounts), Milestones, Habit consistency, Workouts, Journal activity, Health weight, Personal goals.
- Every observation shows its period and the records it comes from.
- Two periods are compared only when they have the same length and records already existed when the earlier one started. Otherwise a missing record would look like a decline.
- Wording is neutral: more, fewer, the same, higher, lower. No scores, no percentages without their counts, no motivational text.
- Historical RON records are mentioned and left out of EUR figures. They are never converted.
- The same records on the same day always give the same text.

## Dashboard, Search, notifications

- Dashboard: a "Personal progress" panel with habits done today, journal entries this month, active milestones, Reality Check areas with the first observation, and recent achievements. Each card opens its module. Quick actions include Write journal and Record habits.
- Search: the existing floating control (tap once to arm, tap again within 2.5 seconds) now finds journal entries (including notes from before v6.0), habits, habit completion notes, and milestones. A result opens the record's detail on its own screen. New commands open and create each module.
- Quick add: Journal entry, Habit, and Milestone open the same forms as the modules.
- Rules engine: "Habit reminders" (Settings, on by default) adds one in-app notice per habit and day after the habit's reminder time, only on days it is scheduled, not on rest or paused days, and not once a weekly quota is met.
- Life Timeline and Activity Calendar include journal entries and completed milestones.

## Database

`my-assistant-db` moves from version 3 to 4. All stores keep `keyPath: "id"`.

| Store | Indexes | Record id |
| --- | --- | --- |
| `journal_entries` | `by_eventDate`, `by_type` | `pj:<uuid>`, or the original `journal:*` id for moved notes |
| `habits` | `by_status` | `habit:<uuid>` |
| `habit_completions` | `by_habitId`, `by_date`, `by_habit_date` (`[habitId, date]`) | `hc:<habitId>:<date>` |
| `milestones` | `by_status`, `by_category` | `ms:<uuid>` |

Field details are in `DATA_MODEL.md`.

### Migration from V5.10

- The upgrade only creates the four stores and their indexes. Existing stores, indexes, and records are not touched. Nothing is deleted or rewritten.
- The upgrade runs in IndexedDB's version-change transaction. If any step fails, IndexedDB rolls the whole upgrade back: the database stays at version 3 with every record, and the app shows "The database update failed and was rolled back. Your records were not changed." The next normal open tries again.
- Opening again after the upgrade is a no-op.
- A tab still running V5.10 closes its connection when the upgrade starts, so the upgrade is not blocked. That tab cannot open the version 4 database again, so its next save shows a storage error until it reloads. The existing "A new version is ready. Tap to update." banner offers that reload. Going back to V5.10 code after upgrading is not supported.

### Backup compatibility

- New exports are format 2 (PBKDF2-SHA-256, AES-GCM, password of at least 8 characters) wrapping format 1 with `dbVersion: 4`. They include the four new stores.
- The checksum of each backup covers the stores that existed when it was written, in that order. Version 1 (V4), version 3 (V5.x), and version 4 backups therefore all verify.
- Restoring a V5.10 or older backup brings back its records and leaves the four new stores empty, because those backups have no such records. Restore always replaces every store in one transaction, as before.
- Validation also checks the new records: journal titles and dates, habit names, start dates and frequencies, that every completion belongs to a habit in the same file, and milestone titles and statuses.
- V5.10 cannot restore a version 4 backup. It rejects it as an unsupported version without changing anything.

## Code layout

| Path | Role |
| --- | --- |
| `src/progress/dates.js` | Local calendar dates as `YYYY-MM-DD`, computed at local noon so daylight saving changes never shift a day |
| `src/progress/store.js` | Shared reads (one transaction for several stores), validation helpers, ids |
| `src/progress/journal.js`, `habits.js`, `milestones.js` | Validation and writes for each module |
| `src/progress/consistency.js` | Habit statistics, pure functions |
| `src/progress/reality.js` | Reality Check observations, pure functions |
| `src/progress/snapshot.js` | One read of everything the Reality Check and milestone sources need |
| `src/ui/progress/parts.js` | Form fields, sheet form, stat cards, accessible bar chart, period picker |
| `src/ui/views/progressJournalView.js`, `habitsView.js`, `milestonesView.js`, `realityView.js` | Screens |
| `src/styles/progress.css` | Styles built only from the Paper & Ink tokens, so Light, Dark, and System all apply |

Data logic has no DOM access and is tested directly. Views re-render through the existing event bus (`bindLive`) and remove their listeners on navigation.

## Tests

Serve the repository: `python3 -m http.server 8765 --bind 127.0.0.1`, then:

- `http://127.0.0.1:8765/tests.html`: the existing suite. Its live probes use this origin's database and restore it afterwards, as before.
- `http://127.0.0.1:8765/tests-personal-os.html`: the Personal OS suite. It only opens temporary databases named `my-assistant-test-…`, deletes them at the end, and never opens `my-assistant-db`. It covers dates, statistics, Reality Check, validation, migration from a V5.10-shaped database (including an injected failure), journal, habit and milestone data, search, and backup (including a real encrypted V5.10 backup in `tests/fixtures/v5.10-backup.json`, password `fixture-pass-2026`).

Headless scripts in `tests/e2e/` need Playwright (`NODE_PATH=<folder with playwright>/node_modules node <script>`):

- `run-suites.cjs` runs both pages, the Personal OS suite in four time zones.
- `personal-os-ui.cjs` walks every new screen at 390×844 and 1280×800: empty states, create, edit, delete, filters, two-tap Search, Dashboard, Light, Dark, and System, horizontal overflow, console errors.
- `v510-upgrade.cjs` opens the real V5.10 code (commit `bcadbb6`), records data and exports a backup with it, then opens v6.0 on the same origin and checks the upgrade.
- `perf.cjs` loads 3,000 journal entries, about 5,200 completions, and 150 milestones and times every screen.

Each script uses a fresh temporary browser profile.

## Known limitations

- Reminder notices are in-app and appear when the app is open or next opened. There is no background push.
- Images are stored inside IndexedDB and backups. Many photos make backups larger.
- Statistics are recomputed when a screen renders. With several years of data this measured under 300 ms per screen. Much larger histories may need cached summaries later.
- Downgrading to V5.10 after the upgrade is not supported, and V5.10 cannot restore v6.0 backups.
- Reality Check compares like-for-like periods only. A new user sees observations without comparisons until enough history exists.
