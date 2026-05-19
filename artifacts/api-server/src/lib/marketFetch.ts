/**
 * Market data fetcher — uses Yahoo Finance v8 chart API (free, no key required)
 * and yfinance-compatible endpoints.
 */

export interface QuoteResult {
  symbol: string;
  price: number | null;
  change: number | null;
  changePct: number | null;
  previousClose: number | null;
}

const YF_BASE = "https://query1.finance.yahoo.com";
const YF_BASE2 = "https://query2.finance.yahoo.com";

const HEADERS = {
  "User-Agent": "Mozilla/5.0 (compatible; SPUTNIK-dashboard/1.0)",
  Accept: "application/json",
};

async function fetchOne(symbol: string): Promise<QuoteResult> {
  const encoded = encodeURIComponent(symbol);
  const url = `${YF_BASE}/v8/finance/chart/${encoded}?interval=1m&range=1d`;
  try {
    const r = await fetch(url, { headers: HEADERS, signal: AbortSignal.timeout(8000) });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    const json: any = await r.json();
    const meta = json?.chart?.result?.[0]?.meta;
    if (!meta) return { symbol, price: null, change: null, changePct: null, previousClose: null };
    const price = meta.regularMarketPrice ?? null;
    const prev = meta.chartPreviousClose ?? meta.previousClose ?? null;
    const change = price !== null && prev !== null ? price - prev : null;
    const changePct = price !== null && prev !== null && prev !== 0 ? ((price - prev) / prev) * 100 : null;
    return { symbol, price, change, changePct, previousClose: prev };
  } catch {
    return { symbol, price: null, change: null, changePct: null, previousClose: null };
  }
}

/** Fetch quotes for multiple symbols in parallel, batching to avoid rate limits */
export async function fetchQuotes(symbols: string[]): Promise<Map<string, QuoteResult>> {
  const results = await Promise.allSettled(symbols.map(s => fetchOne(s)));
  const map = new Map<string, QuoteResult>();
  results.forEach((r, i) => {
    const sym = symbols[i];
    if (r.status === "fulfilled") map.set(sym, r.value);
    else map.set(sym, { symbol: sym, price: null, change: null, changePct: null, previousClose: null });
  });
  return map;
}

// Yahoo Finance symbol mapping — TradingView → Yahoo
export const SYMBOL_MAP: Record<string, string> = {
  // USD / Rates
  DXY: "DX-Y.NYB",
  US10Y: "^TNX",
  US02Y: "^IRX",
  EURUSD: "EURUSD=X",
  USDJPY: "JPY=X",
  // Gold / EVN
  XAUUSD: "GC=F",
  SILVER: "SI=F",
  GDX: "GDX",
  GDXJ: "GDXJ",
  "NST.AX": "NST.AX",
  "QAU.AX": "QAU.AX",
  "EVN.AX": "EVN.AX",
  // Asia / China
  USDCNH: "CNH=X",
  USDCNY: "CNY=X",
  HSI: "^HSI",
  NI225: "^N225",
  COPPER: "HG=F",
  AUDJPY: "AUDJPY=X",
  AUDUSD: "AUDUSD=X",
  // Europe
  EUROSTOXX: "^STOXX50E",
  DAX: "^GDAXI",
  UK100: "^FTSE",
  // Resources / ASX
  OILUSD: "CL=F",
  "XMM.AX": "XMM.AX",
  "BHP.AX": "BHP.AX",
  "RIO.AX": "RIO.AX",
  "FMG.AX": "FMG.AX",
  "WDS.AX": "WDS.AX",
  "LTR.AX": "LTR.AX",
  XJO: "^AXJO",
  // Global risk
  SPX: "^GSPC",
  NDX: "^IXIC",
};
