# Design System

Obsidian Signature remains the visual system.

## Palette

- Background `#101113`
- Secondary `#151619`
- Surface `#1B1C20`
- Elevated `#25262B`
- Deep `#141518`
- Champagne gold `#C6A96C`
- Soft gold `#D8BE8A`
- Text `#F1EBDD` / `#A7A39B` / `#77756F`
- Border `#39383A`
- Destructive `#D67A7A`

## Tokens

Defined in `src/styles/tokens.css`: colour, type, spacing 4–64, radius, motion, z-index, and breakpoints.

## Typography

- Display: Manrope
- Interface: Inter
- Figures use tabular numerals

## Shell additions in v5.0

- Search, Quick add, and Notifications controls
- Floating gold assistant button
- Assistant conversation panel
- Unread notification count

## Motion

Existing reduced-motion rules in `src/styles/base.css` still apply.

## Validation notes

The Obsidian identity was kept. Validation repairs changed behaviour and stray `null` text only. No redesign was introduced. Long dialogs keep `max-height: 92dvh` and scroll so actions remain reachable.
