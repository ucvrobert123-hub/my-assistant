# Test Results

Date: 2026-12-28  
Build: V5.9  
Environment: isolated Cursor browser at `http://127.0.0.1:8765/`  
Owner Brave / GitHub Pages data was not opened.

## Unit checks (`tests.html`)

All 56 checks passed.

Existing money, backup, planning, appearance, and Search checks remained green. New checks covered:

- writable EUR accounts hide archived and historical rows
- default Robert owner profile
- existing Robert profile reused
- header shows Robert
- Quick Add uses writable EUR accounts
- correction no longer splits reverse and post
- Robert profile created once
- invalid correction keeps the original entry
- successful correction reverses the original and writes the replacement
- isolated finance snapshot restored

## Live checks

- Desktop 1280 px and phone 390 px: 11 routes, no horizontal overflow, Robert visible
- Quick Add Expense and Income listed only `Keep EUR` even when archived EUR and historical RON accounts were present
- Invalid correction left the original expense unreversed; successful correction wrote the replacement
- Reload kept Robert, Keep EUR, and 81 kg
- Search two-tap opened Search; armed icon returned to idle after 2.5 seconds
- Settings showed v5.9, Robert, Light/Dark/System, and password backup
- Backup encrypt/decrypt roundtrip succeeded; wrong password rejected
- Export backup asked for a password

## Isolated data after verification

- Account `Keep EUR`, empty ledger
- `legacy-keep`, `nutrition_targets`, `owner` Robert, `weight:2026-12-27` 81 kg
- `list:default`
- Unread weekly-review notification
