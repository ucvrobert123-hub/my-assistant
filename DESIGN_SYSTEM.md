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
- KPI values stay on one line so currency labels do not wrap away from the amount

## Shell

- Search, Quick add, and Notifications controls
- Floating Search button with reduced idle opacity
- Desktop sidebar and mobile bottom navigation
- Version label `v5.3 EUR`

## Overlays

- Bottom sheets on small screens, centred dialogs from 768px
- Form sheets keep Save in a sticky action row while fields scroll
- Confirmation dialogs for destructive or financial actions
- Toasts for save and error feedback

## Motion

Sheet and modal entrance remain short. Closing uses a brief fade and translate. Reduced-motion preferences are respected by the existing stylesheet.
