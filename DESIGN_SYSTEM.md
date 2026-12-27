# Design System

Paper & Ink is the visual system. Light is the paper palette. Dark is the ink palette. Appearance can be Light, Dark, or System.

## Palette

- Background `#F3EFE6`
- Secondary `#EBE6DB`
- Surface `#FBF8F2`
- Elevated `#FFFFFF`
- Deep `#E4DDD0`
- Mineral green `#1F6B4A`
- Text `#1C1915` / `#5C564C` / `#857E72`
- Border `#D9D0C2`
- Warning `#9A5B12`
- Destructive `#A33B3B`

## Tokens

Defined in `src/styles/tokens.css`: colour, type, spacing 4–64, radius, motion, z-index, and breakpoints.

## Typography

- Display: Fraunces
- Interface: Outfit
- Figures use tabular numerals
- KPI values stay on one line so currency labels do not wrap away from the amount

## Shell

- Search, Quick add, and Notifications controls
- Owner name Robert in the header
- Floating Search button with reduced idle opacity
- Desktop sidebar and mobile bottom navigation
- Version label `v5.10 EUR`
- Shared spacing, 44px touch targets, theme-aware borders, and short motion
- Search overlay keeps the two-tap control and 2.5-second arm timeout
- Appearance: Light, Dark, or System

## Overlays

- Bottom sheets on small screens, centred dialogs from 768px
- Form sheets keep Save in a sticky action row while fields scroll
- Confirmation dialogs for destructive or financial actions
- Toasts for save and error feedback

## Motion

Sheet and modal entrance remain short. Closing uses a brief fade and translate. Reduced-motion preferences are respected by the existing stylesheet.
