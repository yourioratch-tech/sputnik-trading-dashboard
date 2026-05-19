/**
 * Market data fetcher — uses Yahoo Finance v8 chart API (free, no key required).
 *
 * Intraday quote: /v8/finance/chart/{symbol}?interval=1m&range=1d
 * Daily OHLCV:    /v8/finance/chart/{symbol}?interval=1d&range=10d
 *
 * Both endpoints return volume in indicators.quote[0].volume[] (daily) or
 * in the same array for intraday (sum of 1m volumes = today's session volume).
 */

export interface QuoteResult {
  symbol: string;
  price: number | null;
  change: number | null;
  changePct: number | null;
  previousClose: number | null;
  /** Today's session volume (from intraday sum or daily bar) */
  volume: number | null;
  /** 5-session average volume (from daily bars, excluding today) */
  avgVolume: number | null;
  /** Volume relative to 5-session average (null if not available) */
  rvol: number | null;
  /**
   * 1-minute intraday candles for this symbol, extracted from the same
   * intraday fetch used for price/volume — no extra network call required.
   * Consumers should filter to the symbol they need (e.g. EVN.AX).
   */
  candles: IntradayPoint[];
}

const YF_BASE = "https://query1.finance.yahoo.com";

const HEADERS = {
  "User-Agent": "Mozilla/5.0 (compatible; SPUTNIK-dashboard/1.0)",
  Accept: "application/json",
};

/**
 * Fetch a single symbol:
 * - Intraday chart (1m/1d) for current price + change
 * - Daily chart (1d/10d) for volume RVOL computation
 *
 * Both calls are made in parallel to minimise latency.
 */
async function fetchOne(symbol: string): Promise<QuoteResult> {
  const encoded = encodeURIComponent(symbol);
  const intradayUrl = `${YF_BASE}/v8/finance/chart/${encoded}?interval=1m&range=1d`;
  const dailyUrl    = `${YF_BASE}/v8/finance/chart/${encoded}?interval=1d&range=10d`;

  const [intradayRes, dailyRes] = await Promise.allSettled([
    fetch(intradayUrl, { headers: HEADERS, signal: AbortSignal.timeout(8000) }),
    fetch(dailyUrl,    { headers: HEADERS, signal: AbortSignal.timeout(8000) }),
  ]);

  // --- Intraday (price + change + candles) ---
  let price: number | null = null;
  let change: number | null = null;
  let changePct: number | null = null;
  let previousClose: number | null = null;
  let todayVolume: number | null = null;
  const candles: IntradayPoint[] = [];

  if (intradayRes.status === "fulfilled" && intradayRes.value.ok) {
    try {
      const json: any = await intradayRes.value.json();
      const result = json?.chart?.result?.[0];
      const meta   = result?.meta;
      if (meta) {
        price = meta.regularMarketPrice ?? null;
        const prev = meta.chartPreviousClose ?? meta.previousClose ?? null;
        previousClose = prev;
        if (price !== null && prev !== null) {
          change    = price - prev;
          changePct = prev !== 0 ? ((price - prev) / prev) * 100 : null;
        }
        // Sum all 1-minute volumes for today's session volume
        const volumes: (number | null)[] = result?.indicators?.quote?.[0]?.volume ?? [];
        const validVols = volumes.filter((v): v is number => v !== null && v > 0);
        todayVolume = validVols.length > 0 ? validVols.reduce((a, b) => a + b, 0) : null;

        // Extract 1-minute candle data from the same payload — no extra fetch needed.
        // Stored on QuoteResult.candles so buildMarketSnapshot can use it for EVN.AX
        // without a duplicate Yahoo Finance round-trip.
        const timestamps: number[] = result?.timestamp ?? [];
        const closes: (number | null)[] = result?.indicators?.quote?.[0]?.close ?? [];
        for (let i = 0; i < timestamps.length; i++) {
          const c = closes[i];
          if (typeof c === "number" && isFinite(c)) {
            candles.push({ time: timestamps[i], close: Math.round(c * 1000) / 1000 });
          }
        }
      }
    } catch { /* ignore */ }
  }

  // --- Daily (historical volume for RVOL) ---
  let avgVolume: number | null = null;
  let rvol: number | null = null;

  if (dailyRes.status === "fulfilled" && dailyRes.value.ok) {
    try {
      const json: any = await dailyRes.value.json();
      const result = json?.chart?.result?.[0];
      // Daily volume bars — last entry is today (possibly partial), prior entries are full sessions
      const dailyVols: (number | null)[] = result?.indicators?.quote?.[0]?.volume ?? [];

      // Use up to 5 completed prior sessions (exclude today = last element)
      const priorSessions = dailyVols.slice(-6, -1).filter((v): v is number => v !== null && v > 0);
      if (priorSessions.length >= 2) {
        avgVolume = priorSessions.reduce((a, b) => a + b, 0) / priorSessions.length;
      }

      // If intraday sum is unavailable, use today's daily bar volume
      if (todayVolume === null) {
        const lastDailyVol = dailyVols[dailyVols.length - 1];
        todayVolume = typeof lastDailyVol === "number" && lastDailyVol > 0 ? lastDailyVol : null;
      }

      // RVOL = today's volume / 5-session average
      if (todayVolume !== null && avgVolume !== null && avgVolume > 0) {
        rvol = todayVolume / avgVolume;
        // Round to 1dp, cap at 10x to avoid outliers distorting UI
        rvol = Math.min(10, Math.round(rvol * 10) / 10);
      }
    } catch { /* ignore */ }
  }

  return { symbol, price, change, changePct, previousClose, volume: todayVolume, avgVolume, rvol, candles };
}

/** One 1-minute bar of price data for a symbol. */
export interface IntradayPoint {
  /** Unix epoch seconds */
  time: number;
  /** Close price for this 1-minute bar */
  close: number;
}

/**
 * Fetch 1-minute intraday candles for a single symbol.
 * Returns an array of { time, close } points for today's session.
 * Returns [] on any error so callers get an empty chart rather than a failure.
 */
export async function fetchIntradayCandles(symbol: string): Promise<IntradayPoint[]> {
  const encoded = encodeURIComponent(symbol);
  const url = `${YF_BASE}/v8/finance/chart/${encoded}?interval=1m&range=1d`;
  try {
    const r = await fetch(url, { headers: HEADERS, signal: AbortSignal.timeout(8000) });
    if (!r.ok) return [];
    const json: any = await r.json();
    const result = json?.chart?.result?.[0];
    const timestamps: number[] = result?.timestamp ?? [];
    const closes: (number | null)[] = result?.indicators?.quote?.[0]?.close ?? [];
    const points: IntradayPoint[] = [];
    for (let i = 0; i < timestamps.length; i++) {
      const c = closes[i];
      if (typeof c === "number" && isFinite(c)) {
        points.push({ time: timestamps[i], close: Math.round(c * 1000) / 1000 });
      }
    }
    return points;
  } catch {
    return [];
  }
}

/**
 * Fetch quotes for multiple symbols in parallel.
 * Uses allSettled so one failing symbol doesn't block the rest.
 */
export async function fetchQuotes(symbols: string[]): Promise<Map<string, QuoteResult>> {
  const results = await Promise.allSettled(symbols.map(s => fetchOne(s)));
  const map = new Map<string, QuoteResult>();
  results.forEach((r, i) => {
    const sym = symbols[i];
    if (r.status === "fulfilled") {
      map.set(sym, r.value);
    } else {
      map.set(sym, { symbol: sym, price: null, change: null, changePct: null, previousClose: null, volume: null, avgVolume: null, rvol: null, candles: [] });
    }
  });
  return map;
}

// Yahoo Finance symbol map — СПУТНИК key → Yahoo Finance ticker
export const SYMBOL_MAP: Record<string, string> = {
  // USD / Rates
  DXY:      "DX-Y.NYB",
  US10Y:    "^TNX",
  US02Y:    "^IRX",
  EURUSD:   "EURUSD=X",
  USDJPY:   "JPY=X",
  // Gold / EVN (core thesis)
  XAUUSD:   "GC=F",
  SILVER:   "SI=F",
  GDX:      "GDX",
  GDXJ:     "GDXJ",
  "NST.AX": "NST.AX",
  "QAU.AX": "QAU.AX",
  "EVN.AX": "EVN.AX",
  // Asia / China
  USDCNH:   "CNH=X",
  USDCNY:   "CNY=X",
  HSI:      "^HSI",
  NI225:    "^N225",
  COPPER:   "HG=F",
  AUDJPY:   "AUDJPY=X",
  AUDUSD:   "AUDUSD=X",
  // Europe
  EUROSTOXX: "^STOXX50E",
  DAX:       "^GDAXI",
  UK100:     "^FTSE",
  // Resources / ASX
  OILUSD:    "CL=F",
  "XMM.AX":  "XMM.AX",
  "BHP.AX":  "BHP.AX",
  "RIO.AX":  "RIO.AX",
  "FMG.AX":  "FMG.AX",
  "WDS.AX":  "WDS.AX",
  "LTR.AX":  "LTR.AX",
  XJO:       "^AXJO",
  // Global risk
  SPX:       "^GSPC",
  NDX:       "^IXIC",
};
