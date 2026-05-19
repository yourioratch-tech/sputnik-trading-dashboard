import { Router } from "express";
import { fetchQuotes, SYMBOL_MAP } from "../lib/marketFetch.js";
import { computeThesisScore, dxySignal, pctSignal, yieldSignal, symbolRead } from "../lib/scoring.js";
import { sharedCache } from "../lib/cache.js";
import { readJsonFile } from "../lib/dataFiles.js";
import type { Trade } from "./trades.js";
import { loadWatchlist } from "./watchlist.js";
import { buildNewsData } from "./news.js";
import { buildSessionBrief } from "./session.js";

const router = Router();

const MARKET_KEY = "market";
const CACHE_TTL_MS = 5 * 60 * 1000;

// Fallback constants used when trades.json cannot be read
const EVN_ENTRY_FALLBACK = 12.15;
const EVN_SIZE_FALLBACK = 5950;

/** Load the active EVN trade from trades.json; falls back to hardcoded constants. */
async function loadEvnTrade(): Promise<{ entryPrice: number; positionSize: number }> {
  try {
    const data = await readJsonFile<{ trades: Trade[] }>("trades.json");
    const evn = data.trades.find((t) => t.symbol === "EVN.AX" && t.active);
    if (evn) return { entryPrice: evn.entry_price, positionSize: evn.position_size };
  } catch { /* ignore — file may not exist in dev */ }
  return { entryPrice: EVN_ENTRY_FALLBACK, positionSize: EVN_SIZE_FALLBACK };
}

type SignalLevel = "bullish" | "mixed" | "bearish" | "watch" | "neutral";

function buildMarketHealthRow(area: string, signal: SignalLevel, read: string) {
  return { area, signal, read };
}

function buildMarketHealth(byTvKey: Map<string, any>) {
  const get = (sym: string) => byTvKey.get(sym);

  const dxy = get("DXY");
  const us10y = get("US10Y");
  const eurusd = get("EURUSD");
  const hsi = get("HSI");
  const ni225 = get("NI225");
  const copper = get("COPPER");
  const usdcnh = get("USDCNH");
  const audusd = get("AUDUSD");
  const dax = get("DAX");
  const eurostoxx = get("EUROSTOXX");
  const xauusd = get("XAUUSD");
  const gdx = get("GDX");
  const xmm = get("XMM.AX");
  const bhp = get("BHP.AX");
  const oil = get("OILUSD");

  const xauPct = xauusd?.changePct ?? null;
  const audPct = audusd?.changePct ?? null;
  const xauaudPct = xauPct !== null && audPct !== null ? xauPct - audPct : xauPct;

  const dxySig = dxySignal(dxy?.changePct ?? null);
  const yieldSig = yieldSignal(us10y?.changePct ?? null);
  const asiaSig = pctSignal(hsi?.changePct ?? ni225?.changePct ?? null);
  const yuanSig: SignalLevel = (usdcnh?.changePct ?? 0) < 0 ? "bullish" : (usdcnh?.changePct ?? 0) > 0.3 ? "bearish" : "mixed";
  const copperSig = pctSignal(copper?.changePct ?? null);
  const europeSig = pctSignal(eurostoxx?.changePct ?? dax?.changePct ?? null);
  const daxSig = pctSignal(dax?.changePct ?? null);
  const xauSig = pctSignal(xauPct);
  const xauaudSig = pctSignal(xauaudPct);
  const minersSig = pctSignal(gdx?.changePct ?? null);
  const asxResSig = pctSignal(xmm?.changePct ?? bhp?.changePct ?? null);
  const oilSig = pctSignal(oil?.changePct ?? null);

  const fmt = (n: number | null | undefined, decimals = 2) => n !== null && n !== undefined ? n.toFixed(decimals) : "n/a";
  const dir = (n: number | null | undefined) => (n ?? 0) > 0 ? "+" : "";

  return [
    {
      title: "USD / Rates",
      rows: [
        buildMarketHealthRow("DXY", dxySig,
          dxySig === "bullish" ? `Dollar falling (${fmt(dxy?.price, 3)}) — supportive for gold`
          : dxySig === "bearish" ? `Dollar rising (${fmt(dxy?.price, 3)}) — pressuring gold miners`
          : `Dollar mixed (${fmt(dxy?.price, 3)}) — watch for direction`),
        buildMarketHealthRow("US Yields (10Y)", yieldSig,
          yieldSig === "bullish" ? `Yields falling (${fmt(us10y?.price, 3)}%) — tailwind for gold`
          : yieldSig === "bearish" ? `Yields rising (${fmt(us10y?.price, 3)}%) — headwind for miners`
          : `Yields steady (${fmt(us10y?.price, 3)}%) — neutral`),
        buildMarketHealthRow("EURUSD", pctSignal(eurusd?.changePct ?? null),
          `EUR ${(eurusd?.changePct ?? 0) > 0 ? "stronger" : "weaker"} ${dir(eurusd?.changePct)}${fmt(eurusd?.changePct)}% — USD risk barometer`),
      ],
    },
    {
      title: "Asia",
      rows: [
        buildMarketHealthRow("HSI / Hong Kong", asiaSig,
          `Hang Seng ${dir(hsi?.changePct)}${fmt(hsi?.changePct)}% — ${asiaSig === "bullish" ? "risk-on helping metals" : asiaSig === "bearish" ? "Asia weak, not supporting resources" : "mixed Asia session"}`),
        buildMarketHealthRow("Nikkei / Japan", pctSignal(ni225?.changePct ?? null),
          `Nikkei ${dir(ni225?.changePct)}${fmt(ni225?.changePct)}% — ${pctSignal(ni225?.changePct ?? null) === "bullish" ? "risk handoff positive" : "risk tone cautious"}`),
        buildMarketHealthRow("Yuan / USDCNH", yuanSig,
          `Yuan ${(usdcnh?.changePct ?? 0) < 0 ? "strengthening" : "weakening"} — ${yuanSig === "bullish" ? "supportive for AUD and copper" : "cautious China tone"}`),
        buildMarketHealthRow("Copper / Risk", copperSig,
          `Copper ${dir(copper?.changePct)}${fmt(copper?.changePct)}% — ${copperSig === "bullish" ? "resources tone positive" : copperSig === "bearish" ? "resources tone soft" : "copper mixed"}`),
      ],
    },
    {
      title: "Europe",
      rows: [
        buildMarketHealthRow("DAX / Germany", daxSig,
          `DAX ${dir(dax?.changePct)}${fmt(dax?.changePct)}% — ${daxSig === "bullish" ? "strong European risk tone" : daxSig === "bearish" ? "Europe weak" : "Europe mixed"}`),
        buildMarketHealthRow("Euro Stoxx / FTSE", europeSig,
          `${europeSig === "bullish" ? "European equities supportive — positive risk handoff" : europeSig === "bearish" ? "European equities weak — risk-off tone" : "European equities mixed"}`),
      ],
    },
    {
      title: "Metals / EVN Drivers",
      rows: [
        buildMarketHealthRow("Gold USD (XAUUSD)", xauSig,
          `Gold ${fmt(xauusd?.price, 2)} ${dir(xauPct)}${fmt(xauPct)}% — ${xauSig === "bullish" ? "gold rising, thesis supported" : xauSig === "bearish" ? "gold falling — EVN thesis weakened" : "gold mixed, needs direction"}`),
        buildMarketHealthRow("XAUAUD (synthetic)", xauaudSig,
          `XAUAUD synthetic ${dir(xauaudPct)}${fmt(xauaudPct)}% — ${xauaudSig === "bullish" ? "AUD gold margin positive for EVN" : xauaudSig === "bearish" ? "AUD gold margin not confirming EVN" : "mixed AUD gold margin"}`),
        buildMarketHealthRow("Gold Miners (GDX/GDXJ/NST)", minersSig,
          `GDX ${dir(gdx?.changePct)}${fmt(gdx?.changePct)}% — ${minersSig === "bullish" ? "sector confirming EVN thesis" : minersSig === "bearish" ? "miners weak — sector not confirming" : "miners mixed, partial confirmation"}`),
        buildMarketHealthRow("ASX Resources (XMM/BHP)", asxResSig,
          `XMM ${dir(xmm?.changePct)}${fmt(xmm?.changePct)}% — ${asxResSig === "bullish" ? "ASX resources tone positive" : asxResSig === "bearish" ? "ASX resources soft, headwind for EVN" : "ASX resources mixed"}`),
        buildMarketHealthRow("Oil", oilSig,
          `WTI ${fmt(oil?.price, 2)} — ${oilSig === "bullish" ? "oil up, resources risk tone positive" : oilSig === "bearish" ? "oil weak, dampening resources appetite" : "oil mixed"}`),
      ],
    },
  ];
}

/**
 * Cache key for the raw TV-key → QuoteResult map.
 * Stored separately from the market snapshot so /score can reuse quote data
 * without a new Yahoo Finance round-trip. Cleared atomically with MARKET_KEY
 * on /refresh via sharedCache.clearAll().
 */
const QUOTE_MAP_KEY = "quote-map";

export async function buildMarketSnapshot() {
  const allYFSymbols = Object.values(SYMBOL_MAP);
  const unique = [...new Set(allYFSymbols)];

  // Load EVN trade config, watchlist, and market quotes in parallel
  const [evnTrade, watchlist, quotes] = await Promise.all([
    loadEvnTrade(),
    loadWatchlist(),
    fetchQuotes(unique),
  ]);

  const byTvKey = new Map<string, any>();
  for (const [tvSym, yfSym] of Object.entries(SYMBOL_MAP)) {
    const q = quotes.get(yfSym);
    if (q) byTvKey.set(tvSym, q);
  }

  // Cache the raw quote map so /score can reuse it without a new network fetch
  sharedCache.set(QUOTE_MAP_KEY, byTvKey);

  const thesis = computeThesisScore(byTvKey, "EVN.AX");
  const evnQ = byTvKey.get("EVN.AX");
  const evnPrice = evnQ?.price ?? null;
  const estimatedPnl = evnPrice !== null
    ? (evnPrice - evnTrade.entryPrice) * evnTrade.positionSize
    : null;

  // Quotes array is now driven by watchlist.json — add/remove symbols there
  const quotesToShow: [string, string][] = watchlist.map((e) => [e.symbol, e.symbol]);

  const quotesArr = quotesToShow.map(([display, tvKey]) => {
    const q = byTvKey.get(tvKey);
    const sig: SignalLevel = tvKey === "DXY" ? dxySignal(q?.changePct ?? null)
              : tvKey === "US10Y" ? yieldSignal(q?.changePct ?? null)
              : pctSignal(q?.changePct ?? null);
    return {
      symbol: display,
      price: q?.price ?? null,
      change: q?.change ?? null,
      changePct: q?.changePct ?? null,
      signal: sig,
      read: q ? symbolRead(tvKey, q, sig) : "Data unavailable",
    };
  });

  return {
    fetchedAt: new Date().toISOString(),
    evn: {
      symbol: "EVN.AX",
      price: evnPrice,
      entryPrice: evnTrade.entryPrice,
      positionSize: evnTrade.positionSize,
      estimatedPnl,
      thesisHealthScore: thesis.score,
      tradeState: thesis.state,
      stateRationale: thesis.rationale,
    },
    marketHealth: buildMarketHealth(byTvKey),
    quotes: quotesArr,
    // Candles are stored on the EVN.AX QuoteResult by fetchOne at no extra cost
    intradayChart: quotes.get("EVN.AX")?.candles ?? [],
  };
}

const SCOREABLE_KEY = "scoreable-tickers";

/** Returns scoreable tickers from sharedCache (populated by buildMarketSnapshot or /score itself).
 *  Cache is cleared by POST /refresh, so watchlist.json changes take effect on next refresh. */
async function getScoreableTickers(): Promise<string[]> {
  const entry = sharedCache.get<string[]>(SCOREABLE_KEY);
  if (entry) return entry.data;
  const wl = await loadWatchlist();
  const tickers = wl.filter((e) => e.scoreable).map((e) => e.symbol);
  sharedCache.set(SCOREABLE_KEY, tickers);
  return tickers;
}

router.get("/score", async (req, res) => {
  const scoreableTickers = await getScoreableTickers();
  const rawTicker = typeof req.query.ticker === "string" ? req.query.ticker.toUpperCase() : "EVN.AX";
  const ticker = scoreableTickers.includes(rawTicker) ? rawTicker : "EVN.AX";

  try {
    // Reuse the cached quote map populated by buildMarketSnapshot().
    // This avoids a new Yahoo Finance round-trip on every ticker switch —
    // the map is stored under QUOTE_MAP_KEY with the same TTL as market data
    // and is cleared atomically with all other caches on /refresh.
    let byTvKey: Map<string, any>;

    const cachedMap = sharedCache.get<Map<string, any>>(QUOTE_MAP_KEY);
    if (cachedMap && !sharedCache.isStale(QUOTE_MAP_KEY, CACHE_TTL_MS)) {
      byTvKey = cachedMap.data;
    } else {
      // Cache miss or stale — fetch fresh and warm the cache
      const allYFSymbols = Object.values(SYMBOL_MAP);
      const unique = [...new Set(allYFSymbols)];
      const quotes = await fetchQuotes(unique);
      byTvKey = new Map<string, any>();
      for (const [tvSym, yfSym] of Object.entries(SYMBOL_MAP)) {
        const q = quotes.get(yfSym);
        if (q) byTvKey.set(tvSym, q);
      }
      sharedCache.set(QUOTE_MAP_KEY, byTvKey);
    }

    const thesis = computeThesisScore(byTvKey, ticker);
    const tickerQ = byTvKey.get(ticker);

    res.json({
      ticker,
      price: tickerQ?.price ?? null,
      change: tickerQ?.change ?? null,
      changePct: tickerQ?.changePct ?? null,
      thesisHealthScore: thesis.score,
      tradeState: thesis.state,
      stateRationale: thesis.rationale,
      components: thesis.components,
    });
  } catch {
    res.status(500).json({ error: "Failed to compute score" });
  }
});

router.get("/market-data", async (_req, res) => {
  if (!sharedCache.isStale(MARKET_KEY, CACHE_TTL_MS)) {
    const entry = sharedCache.get(MARKET_KEY);
    if (entry) { res.json(entry.data); return; }
  }
  try {
    const snapshot = await buildMarketSnapshot();
    sharedCache.set(MARKET_KEY, snapshot);
    res.json(snapshot);
  } catch {
    res.status(500).json({ error: "Failed to fetch market data" });
  }
});

router.post("/refresh", async (_req, res) => {
  // Clear all domain caches atomically before rebuilding
  sharedCache.clearAll();
  try {
    // Rebuild all three domains in parallel so the response contains fully
    // populated data for every domain — no lazy-on-next-GET gaps.
    const [snapshot, newsData, sessionData] = await Promise.all([
      buildMarketSnapshot(),
      buildNewsData(),
      buildSessionBrief(),
    ]);
    sharedCache.set(MARKET_KEY, snapshot);
    sharedCache.set("news", newsData);
    sharedCache.set("session", sessionData);
    res.json({
      success: true,
      fetchedAt: snapshot.fetchedAt,
      message: "All data domains refreshed",
    });
  } catch {
    res.status(500).json({ error: "Refresh failed" });
  }
});

export default router;
