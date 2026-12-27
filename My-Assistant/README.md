# My Assistant

Aplicație web minimalistă (Vanilla JS ES Modules, HTML, CSS) cu persistență locală IndexedDB (`my-assistant-db`, schema v1, 19 object stores) și design Obsidian v1.0.

## Pornire rapidă
Pornește un server HTTP local din rădăcina proiectului:

```bash
python3 -m http.server 8080
```

Deschide `http://localhost:8080/#/dashboard`.

## Funcționalități implementate
- App Shell & Hash Router (Dashboard, Finance, Health)
- IndexedDB Foundation (19 object stores, migrații versionate, tranzacții atomice, politici append-only)
- Finance Core (conturi, categorii, venituri, cheltuieli, transferuri, conversii valutare FX, ajustări cash, reversări, audit, idempotență)
- Debts & Savings Core (datorii, rambursări, ajustări, obiective de economii, alocări virtuale)
- Budgets Core (bugete lunare, metrici derivate din ledger, rapoarte)
