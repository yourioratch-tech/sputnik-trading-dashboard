# СПУТНИК — ASX Trading Command Dashboard

Dark cosmic trading decision-support dashboard for intraday ASX/gold-miner trading.
**Decision support only — no trade execution.**

---

## Architecture

```
/
├── artifacts/
│   ├── api-server/          # Express 5 backend (TypeScript)
│   └── sputnik/             # React + Vite frontend (TypeScript)
├── lib/
│   ├── api-spec/            # OpenAPI 3.1 schema (source of truth)
│   └── api-client-react/    # Auto-generated React Query hooks
└── pnpm-workspace.yaml
```

### Backend — `artifacts/api-server`

| File | Purpose |
|---|---|
| `src/routes/market.ts` | `/api/market-data` — market health, EVN trade block, quotes grid. Also owns `POST /api/refresh` (eagerly rebuilds all three domains in parallel). |
| `src/routes/news.ts` | `/api/news` — RSS ingestion from Kitco, Reuters, MarketWatch. Classified by theme (Gold/EVN, USD/Rates, Asia, Europe, Oil, Australia). |
| `src/routes/session.ts` | `/api/session-brief` — sector rankings (proxy % + macro alignment bonus), stock candidates with real RVOL, indices snapshot, EVN thesis score. |
| `src/lib/marketFetch.ts` | Yahoo Finance v8 chart fetcher. Fetches intraday quote + 10-day daily OHLCV for real RVOL (today's volume / 5-session avg). |
| `src/lib/scoring.ts` | Signal classification (`pctSignal`, `dxySignal`, `yieldSignal`), thesis score computation, macro block check. |
| `src/lib/cache.ts` | Shared in-memory cache (keyed by domain: `market`, `news`, `session`). `clearAll()` used for atomic refresh. |
| `src/lib/logger.ts` | Pino logger config. |
| `src/openapi.yaml` | OpenAPI 3.1 spec — edit this to extend the API contract. |

### Frontend — `artifacts/sputnik`

| File | Purpose |
|---|---|
| `src/pages/Dashboard.tsx` | Root layout: sticky header (refresh button + last-updated), three tabs. |
| `src/components/TabMarketCommand.tsx` | Tab 1: EVN trade block (entry/P&L/thesis), market health panels (USD/Asia/Europe/Metals), quotes grid. |
| `src/components/TabNewsRadar.tsx` | Tab 2: Themed news sections, news tape, bottom-line read. |
| `src/components/TabSectorsStocks.tsx` | Tab 3: Sector rankings, stock candidates (with RVOL), TradingView heatmap + economic calendar + curated metals news feed. |
| `src/components/TradingViewWidget.tsx` | TradingView embed wrapper (heatmap, timeline, economic calendar). |

---

## API Endpoints

| Method | Path | Description |
|---|---|---|
| `GET` | `/api/market-data` | Market health + EVN block + quotes. Cached 5 min. |
| `GET` | `/api/news` | Themed RSS news digest. Cached 10 min. |
| `GET` | `/api/session-brief` | Sector rankings + stock candidates + indices. Cached 5 min. |
| `POST` | `/api/refresh` | Clear all caches, rebuild all three domains in parallel, return `{ success, fetchedAt }`. |
| `GET` | `/health` | Health check. |

---

## EVN Trade Constants

```typescript
// artifacts/api-server/src/routes/market.ts
const EVN_ENTRY = 12.15;   // Entry price (AUD)
const EVN_SIZE  = 5950;    // Position size (shares)
```

---

## Sector Scoring Methodology

Sector rankings use two inputs (no live heatmap API exists):

1. **Proxy symbol % change** — average intraday % change of representative sector stocks  
   (e.g. `EVN.AX + NST.AX` for Gold Miners — the same stocks shown in the TradingView ASX heatmap)

2. **Macro alignment bonus** (−0.5 to +0.5 pct pts):
   - Gold Miners → gold price, DXY, US 10Y yields
   - Resources → copper, CNH/yuan, DXY
   - Energy → crude oil (WTI)
   - Battery metals → copper, CNH/yuan
   - Global equities → no bonus

**RVOL** is computed from real Yahoo Finance daily volume data:  
`RVOL = today_session_volume / 5_session_average_volume`  
Tier 3 stocks require RVOL > 1.5× to be flagged as actionable.

---

## Extending the Backend (for Codex)

### Add a new API endpoint

1. Create `artifacts/api-server/src/routes/myroute.ts` (export a Router)
2. Register it in `artifacts/api-server/src/routes/index.ts`
3. Add the route to `lib/api-spec/openapi.yaml`
4. Run `pnpm --filter @workspace/api-spec run generate` to regenerate client hooks

### Add a TradingView Webhook Receiver

Add a `POST /api/webhook/tradingview` route in a new `webhook.ts` file:
```typescript
router.post("/webhook/tradingview", express.json(), async (req, res) => {
  // req.body contains the TradingView alert payload
  // Store to trade registry, trigger refresh, fire alerts, etc.
});
```

### Add a Trade Registry

Create `artifacts/api-server/src/lib/tradeRegistry.ts` as a simple append-only
in-memory or file-backed log. Expose via `GET /api/trades` and `POST /api/trades`.

### Dashboard Config

Editable constants live in:
- `artifacts/api-server/src/routes/market.ts` — EVN entry, size, sector symbols
- `artifacts/api-server/src/routes/session.ts` — STOCK_UNIVERSE, SECTOR_PROXIES, scoring thresholds
- `artifacts/sputnik/src/components/TradingViewWidget.tsx` — TradingView widget config

---

## Running Locally

```bash
pnpm install
pnpm --filter @workspace/api-server run dev   # API on PORT env var (default 8080)
pnpm --filter @workspace/sputnik run dev       # Frontend on PORT env var
```

TypeScript check:
```bash
pnpm --filter @workspace/api-server run build
pnpm --filter @workspace/sputnik run typecheck
```

Regenerate API client after schema changes:
```bash
pnpm --filter @workspace/api-spec run generate
```

---

## Data Sources

- **Prices / Volume**: Yahoo Finance v8 chart API (free, no key required)
- **News**: RSS — Kitco, Reuters Business, MarketWatch
- **Charts**: TradingView embedded widgets (free, no key required)
- **No brokerage / no trade execution**
