# СПУТНИК Trading Dashboard

Dark cosmic trading command dashboard for intraday ASX gold-miner trading (primary: EVN.AX).
Decision-support only — no trade execution.

## Run & Operate

- `pnpm --filter @workspace/api-server run dev` — API server
- `pnpm --filter @workspace/sputnik run dev` — React frontend
- `pnpm run typecheck` — typecheck all packages
- `pnpm --filter @workspace/api-spec run codegen` — regenerate API hooks from openapi.yaml (run after every schema change)

## Stack

- pnpm workspaces, Node.js 24, TypeScript 5.9
- API: Express 5 + in-memory cache (`lib/cache.ts`)
- Frontend: React + Vite + Recharts + shadcn/ui
- API codegen: Orval (OpenAPI → React Query hooks)
- Data: Yahoo Finance (quotes, RVOL, intraday candles), public RSS feeds (news)
- No database — all data fetched live and cached in memory

## Where things live

- `artifacts/api-server/src/routes/market.ts` — `/api/market-data`, `/api/score`, `/api/refresh`; `buildMarketSnapshot()` and `buildMarketHealth()`
- `artifacts/api-server/src/routes/session.ts` — `/api/session-brief`; sector scoring, real RVOL
- `artifacts/api-server/src/routes/news.ts` — `/api/news`; 11 RSS feeds in parallel
- `artifacts/api-server/src/lib/marketFetch.ts` — `fetchQuotes()`, `fetchIntradayCandles()`, RVOL logic
- `artifacts/sputnik/src/pages/Dashboard.tsx` — app shell: tabs, refresh control, Session Brief modal
- `artifacts/sputnik/src/components/TabMarketCommand.tsx` — EVN trade block, intraday chart, market health panels, quotes grid
- `artifacts/sputnik/src/components/SessionBriefModal.tsx` — daily pre-session briefing modal
- `lib/api-spec/openapi.yaml` — **source of truth** for API contract; edit here, then run codegen

## Dashboard panel order (must be preserved)

1. EVN Trade Block (ticker selector, price/PnL stats, intraday chart)
2. USD / Rates (DXY, US10Y, EURUSD)
3. Asia (HSI, Nikkei, Yuan, Copper)
4. Europe (DAX, Euro Stoxx)
5. Metals / {TICKER} Drivers (Gold USD, XAUAUD, GDX, ASX resources, Oil)
6. Live Quotes grid
7. News Radar (second tab)

Panel order is controlled by `buildMarketHealth()` in `market.ts`. Do not reorder without explicit user instruction.

## Architecture decisions

- **No database**: All data is fetched live from Yahoo Finance + RSS and held in a shared in-memory cache with a 5-minute TTL. Intentional — avoids stale historical data for an intraday tool.
- **Candles reuse quote fetch**: `fetchOne()` extracts 1-minute candle data from the same Yahoo intraday JSON used for price/volume — no extra network call for the chart.
- **Ticker score cache**: `/api/score` reads from `"quote-map"` key set by `buildMarketSnapshot()` so ticker switches are ~120ms instead of ~600ms.
- **OpenAPI codegen**: All frontend data access goes through generated hooks in `lib/api-client-react/` — never call the API directly from components.

## Key constants (do not change without user approval)

| Constant     | Value     | File                        |
|--------------|-----------|-----------------------------|
| EVN entry    | A$12.15   | `TabMarketCommand.tsx` top  |
| EVN position | 5,950 shs | `TabMarketCommand.tsx` top  |

## Files to preserve — do not delete

- `main.py` — Python entry point (reserved for future scripting)
- `requirements.txt` — Python dependencies (reserved)
- `scripts/` — Utility scripts directory
- `docs/replit_handoff_sputnik.md` — Full project handoff document

## User preferences

- Dashboard is named СПУТНИК (Cyrillic) — always spell it this way
- Dark cosmic visual theme — do not change to light or generic styles
- Decision-support only — never add trade execution features
- Panel order in "Dashboard panel order" section above is fixed unless Yuri explicitly changes it
- EVN entry price and position size are fixed constants — never auto-calculate or change them

## Gotchas

- Always run codegen after editing `openapi.yaml`, then run `pnpm run typecheck`
- The `"quote-map"` cache key is populated by `buildMarketSnapshot()` — the `/api/score` fast path depends on this being populated first
- Session Brief modal uses AEST UTC+10 for date comparison (no DST — intentional simplification)
- Yahoo Finance `interval=1m&range=1d` returns null closes during pre/post market — `fetchIntradayCandles` filters these out
