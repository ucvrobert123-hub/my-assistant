# Product Vision

My Assistant is a local-first personal operating system. It stores money, health, planning, shopping, reminders, and notes on the device, then connects those records so one action can update the rest of the product.

## Current product identity

- Name: My Assistant
- Visual system: Obsidian Signature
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

Version 5.0 adds reminders, planning, multi-list shopping, notifications, search, quick add, and a provider-based assistant shell on top of the working V4.2 finance, health, goals, calendar, journal, and weekly review modules.

A real language model is used only after the user configures an endpoint. Without that configuration the assistant reports that it is unavailable. Local search and commands still work.

Version 5.0 is intended for daily use on this device: records persist, related modules stay in sync, and backup restore can recover a known-good file. External AI, background push, and native packaging remain outside the current local app.
