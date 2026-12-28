# Design System

Paper & Ink, second edition (v7.0). Light is warm paper with ink; Dark is ink with paper-coloured text. Appearance can be Light, Dark, or System. The app uses system fonts only, so nothing is fetched from another host.

## Principles

- One primary action per screen, drawn in ink (`.btn--primary`). Everything else is a quiet outlined button.
- Each area has its own hue, used sparingly: the space dot in the header, the active navigation marker, chips, bars and progress. Text and buttons stay ink.
- Plain language, sentence case, no jargon. Estimates are labelled "Estimate"; missing days are "no data", never failure.
- Numbers use tabular figures. Amounts stay on one line.

## Palette

| Token | Light | Dark |
| --- | --- | --- |
| `--color-bg` | `#f3efe6` paper | `#161411` ink |
| `--color-surface` | `#fdfbf7` | `#1f1c18` |
| `--color-ink` (primary button) / `--color-on-ink` | `#1c1915` / `#fbf8f2` | `#f3efe6` / `#161411` |
| `--color-accent` (links, focus) | `#2d4f9e` fountain-pen blue | `#93b1f0` |
| `--color-warning` / `--color-danger` | `#8f4e00` / `#a8302f` | `#e9b25e` / `#f59490` |

| Space hue | Light | Dark |
| --- | --- | --- |
| `--space-today` | `#984709` | `#f0a96a` |
| `--space-money` | `#1d6646` | `#62c495` |
| `--space-plan` | `#2d4f9e` | `#93b1f0` |
| `--space-health` | `#a22f4c` | `#f08ca4` |
| `--space-progress` | `#633d9c` | `#c0a4f2` |
| `--space-system` | `#514b41` | `#c8c0b2` |

Space hues are chosen per theme for at least AA contrast on the surface colour. An element with `data-space="money"` (and so on) sets `--domain`, `--domain-soft` and `--domain-border` for everything inside it. The app shell sets `data-space` from the current route.

## Tokens

Defined in `src/styles/tokens.css`: colour, space hues, type scale (`--text-xs` … `--text-2xl`, `--text-figure`), spacing 4–64, radius, shadows, motion, z-index, `--touch-min: 44px`, and breakpoints.

## Typography

- System UI stack for interface and display; headings use a heavier weight and tight tracking instead of a second font.
- Tabular numerals for figures.

## Shell

- Phones (under 768 px): a top bar with the screen name, Robert, Quick add (+) and Notifications; a five-item bottom bar: Today, Money, Plan, Health, More. More opens a hub of every other area with a live status line on each tile.
- Wider screens: a sticky sidebar with Search (Ctrl K), Quick add, the four main areas, then grouped links (Progress, Reflect, Lists), and at the bottom Notifications, Settings & Backup, the theme toggle and the version. A breadcrumb header shows the space dot and screen name.
- The floating Search button stays on every screen.
- Keyboard: `/` or Ctrl K search, `n` quick add, `g` then a letter to move between areas, `?` lists them. Shortcuts are ignored while typing or when a dialog is open.

## Components

- Agenda rows (`.agenda-item`): a round mark to complete (square for habits), the title (a button that opens the edit form where one exists), timing and chips, "tomorrow", and an optional actions menu. Every control is at least 44 px.
- Quick capture (`.capture`): one field, a live preview with type chips (the chosen one is filled in ink with a check), the facts that will be saved, and "Because: …" listing the rules that fired.
- Segmented tabs (`.segmented`), bars (`.bars`), month columns (`.columns`), hub tiles (`.hub-tile`), the period picker (`.period`).
- Rows that hold only controls read as toolbars and stay together on the left.
- Toasts: plain feedback for 4 s; with an action (Undo, Reverse) for 7 s. At most three at once.

## Overlays

- Bottom sheets on small screens, centred dialogs from 768 px.
- Form sheets keep Save in a sticky action row while fields scroll; the first field is focused.
- Confirmation dialogs for destructive or financial actions.

## Motion

Short entrances and a brief fade on close. `prefers-reduced-motion` turns motion off.
