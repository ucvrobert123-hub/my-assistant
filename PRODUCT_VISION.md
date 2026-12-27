# Product Vision

My Assistant is a local-first personal operating system. It stores money, health, planning, shopping, reminders, and notes on the device, then connects those records so one action can update the rest of the product.

## Current product identity

- Name: My Assistant
- Visual system: Paper & Ink
- Language: English (`en-GB`)
- Currency: EUR for all new financial activity. Historical non-EUR records, if present, stay preserved.
- Storage: IndexedDB `my-assistant-db`
- Delivery: installable PWA, not a native Google Play app

## What the product must answer

- Where am I financially?
- What should I pay or save?
- What are my priorities today?
- What happened this week?
- What should I do next?

## Current implementation boundary

Version 5.10 is the personal edition for Robert. It keeps reminders, planning, multi-list shopping, notifications, search, and quick add on top of the working finance, health, goals, calendar, journal, and weekly review modules. The product has no AI assistant, no login, and no multi-user profiles.

Local search and commands still work. Records persist on this device, related modules stay in sync, and password-protected backup restore can recover a known-good file. GitHub stores the app code. Personal and financial records stay in the browser. Background push and native packaging remain outside the current local app.
