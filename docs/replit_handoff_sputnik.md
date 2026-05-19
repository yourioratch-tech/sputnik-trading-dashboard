# СПУТНИК — Replit Handoff Document

## What this project is

СПУТНИК ("Sputnik") is a dark cosmic trading command dashboard built for Yuri's
intraday trading of ASX gold-miner stocks (primary: EVN.AX) and related instruments.
It is decision-support only — no trade execution. Data is sourced from Yahoo Finance
and public RSS feeds; no brokerage API is connected.

## Architecture overview

```
pnpm workspaces (monorepo)
├── artifacts/api-server/          Express 5 API (port from $PORT env)
│   └── src/routes/
│       ├── market.ts              /api/market-data, /api/score, /api/refresh
│       ├── session.ts             /api/session-brief (sector scoring, RVOL)
│       └── news.ts                /api/news (11 RSS feeds, parallel fetch)
├── artifacts/sputnik/             React + Vite frontend
│   └── src/
│       ├── pages/Dashboard.tsx    Shell: tabs, refresh, Session Brief modal
│       └── components/
│           ├── TabMarketCommand.tsx   EVN trade block + intraday chart + market health
│           ├── TabNewsRadar.tsx       News feed with keyword filter
│           ├── TabSectorsStocks.tsx   Sector rankings + stock candidates
│           └── SessionBriefModal.tsx  Daily pre-session briefing modal
├── lib/api-spec/openapi.yaml      Source of truth for API contract
└── lib/api-client-react/          Generated hooks (Orval codegen)
```

## Dashboard panel order (must be preserved)

1. **EVN Trade Block** — current price, entry, position size, P&L, thesis score, intraday chart
2. **USD / Rates** — DXY, US10Y yields, EURUSD
3. **Asia** — HSI, Nikkei, Yuan, Copper
4. **Europe** — DAX, Euro Stoxx / FTSE
5. **Metals / {TICKER} Drivers** — Gold USD, XAUAUD, GDX miners, ASX resources, Oil
6. **News Radar** (second tab)

The panel order is set in `buildMarketHealth()` in `artifacts/api-server/src/routes/market.ts`.
Do not reorder without explicit user instruction.

## Key constants (do not change without user sign-off)

| Constant       | Value     | Location                                      |
|----------------|-----------|-----------------------------------------------|
| EVN entry      | A$12.15   | `TabMarketCommand.tsx` top + `market.ts` top  |
| EVN position   | 5,950 shs | `TabMarketCommand.tsx` top                    |
| Cache TTL      | 5 min     | `sharedCache` in `lib/cache.ts`               |

## Supported tickers (7 pills in the UI)

EVN.AX · NST.AX · BHP.AX · RIO.AX · FMG.AX · WDS.AX · LTR.AX

## Cache keys

| Key          | Populated by              | Used by                    |
|--------------|---------------------------|----------------------------|
| `"market"`   | buildMarketSnapshot()     | GET /api/market-data       |
| `"news"`     | buildNewsData()           | GET /api/news              |
| `"session"`  | buildSessionBrief()       | GET /api/session-brief     |
| `"quote-map"`| buildMarketSnapshot()     | GET /api/score (fast path) |

All keys cleared atomically by `POST /api/refresh` → `sharedCache.clearAll()`.

## Files to preserve

The following files must not be deleted by agents:

- `main.py` — Python entry point (reserved for future scripting)
- `requirements.txt` — Python dependencies (reserved)
- `scripts/` — Utility scripts directory
- `docs/replit_handoff_sputnik.md` — This handoff document

## Codegen workflow

After editing `lib/api-spec/openapi.yaml`, always run:
```
pnpm --filter @workspace/api-spec run codegen
```
Then verify with:
```
pnpm run typecheck
```

## Session Brief modal

Appears once per trading day (AEST) on first page load.
Dismissed via "Begin Session" button or clicking outside the modal.
Stored in localStorage key `sputnik_brief_dismissed_v1` = YYYY-MM-DD (AEST).
