import { Router } from "express";
import { fetchQuotes, SYMBOL_MAP } from "../lib/marketFetch.js";
import { computeThesisScore, dxySignal, pctSignal, yieldSignal, symbolRead } from "../lib/scoring.js";
import type { SignalLevel } from "../lib/scoring.js";

const router = Router();

// Cached snapshot — refreshed on demand or on first request
let cachedSnapshot: any = null;
let lastFetch = 0;
const CACHE_TTL_MS = 5 * 60 * 1000; // 5 minutes

const EVN_ENTRY = 12.15;
const EVN_SIZE = 5950;

function buildMarketHealthRow(area: string, signal: SignalLevel, read: string) {
  return { area, signal, read };
}

function buildMarketHealth(quotes: Map<string, any>) {
  const get = (sym: string) => quotes.get(SYMBOL_MAP[sym] ?? sym) ?? quotes.get(sym);

  const dxy = get("DXY");
  const us10y = get("US10Y");
  const eurusd = get("EURUSD");
  const usdjpy = get("USDJPY");
  const hsi = get("HSI");
  const ni225 = get("NI225");
  const copper = get("COPPER");
  const usdcnh = get("USDCNH");
  const audusd = get("AUDUSD");
  const dax = get("DAX");
  const eurostoxx = get("EUROSTOXX");
  const uk100 = get("UK100");
  const xauusd = get("XAUUSD");
  const silver = get("SILVER");
  const gdx = get("GDX");
  const gdxj = quotes.get("GDXJ");
  const nst = get("NST.AX");
  const xmm = get("XMM.AX");
  const bhp = get("BHP.AX");
  const oil = get("OILUSD");

  // XAUAUD synthetic
  const xauPct = xauusd?.changePct ?? null;
  const audPct = audusd?.changePct ?? null;
  const xauaudPct = xauPct !== null && audPct !== null ? xauPct - audPct : xauPct;

  const dxySig = dxySignal(dxy?.changePct ?? null);
  const yieldSig = yieldSignal(us10y?.changePct ?? null);
  const asiaSig = pctSignal(hsi?.changePct ?? ni225?.changePct ?? null);
  const yuanSig = pctSignal(usdcnh?.changePct ?? null, true); // CNH falling vs USD = better for risk
  const copperSig = pctSignal(copper?.changePct ?? null);
  const europeSig = pctSignal(eurostoxx?.changePct ?? dax?.changePct ?? null);
  const daxSig = pctSignal(dax?.changePct ?? null);
  const xauSig = pctSignal(xauPct);
  const xauaudSig = pctSignal(xauaudPct);
  const minersSig = pctSignal(gdx?.changePct ?? null);
  const asxResSig = pctSignal(xmm?.changePct ?? bhp?.changePct ?? null);
  const oilSig = pctSignal(oil?.changePct ?? null);

  const dxyPrice = dxy?.price?.toFixed(3) ?? "n/a";
  const us10yPrice = us10y?.price?.toFixed(3) ?? "n/a";
  const hsiPct = hsi?.changePct?.toFixed(2) ?? "n/a";
  const ni225Pct = ni225?.changePct?.toFixed(2) ?? "n/a";
  const daxPct = dax?.changePct?.toFixed(2) ?? "n/a";
  const xauPrice = xauusd?.price?.toFixed(2) ?? "n/a";
  const gdxPct = gdx?.changePct?.toFixed(2) ?? "n/a";
  const xmmPct = xmm?.changePct?.toFixed(2) ?? "n/a";
  const oilPrice = oil?.price?.toFixed(2) ?? "n/a";

  return [
    {
      title: "USD / Rates",
      rows: [
        buildMarketHealthRow("DXY", dxySig,
          dxySig === "bullish" ? `Dollar falling (${dxyPrice}) — supportive for gold`
          : dxySig === "bearish" ? `Dollar rising (${dxyPrice}) — pressuring gold miners`
          : `Dollar mixed (${dxyPrice}) — watch for direction`),
        buildMarketHealthRow("US Yields (10Y)", yieldSig,
          yieldSig === "bullish" ? `Yields falling (${us10yPrice}%) — tailwind for gold`
          : yieldSig === "bearish" ? `Yields rising (${us10yPrice}%) — headwind for miners`
          : `Yields steady (${us10yPrice}%) — neutral`),
        buildMarketHealthRow("EURUSD", pctSignal(eurusd?.changePct ?? null),
          `${eurusd?.changePct !== null && eurusd?.changePct !== undefined ? (eurusd.changePct > 0 ? "EUR stronger" : "EUR weaker") : "EUR flat"} — USD risk barometer`),
      ],
    },
    {
      title: "Asia",
      rows: [
        buildMarketHealthRow("Asia / HSI", asiaSig,
          `Hang Seng ${hsi?.changePct !== null && hsi?.changePct !== undefined ? (hsi.changePct > 0 ? `+${hsi.changePct.toFixed(2)}%` : `${hsi.changePct.toFixed(2)}%`) : "n/a"} — ${asiaSig === "bullish" ? "risk-on helping metals" : asiaSig === "bearish" ? "Asia weak, not supporting resources" : "mixed Asia session"}`),
        buildMarketHealthRow("Nikkei / Japan", pctSignal(ni225?.changePct ?? null),
          `Nikkei ${ni225Pct}% — ${pctSignal(ni225?.changePct ?? null) === "bullish" ? "risk handoff positive" : "risk tone cautious"}`),
        buildMarketHealthRow("Yuan / USDCNH", yuanSig,
          `Yuan ${usdcnh?.changePct !== null && usdcnh?.changePct !== undefined ? (usdcnh.changePct < 0 ? "strengthening" : "weakening") : "flat"} — ${yuanSig === "bullish" ? "supportive for AUD and copper" : "cautious China tone"}`),
        buildMarketHealthRow("Copper / Risk", copperSig,
          `Copper ${copper?.changePct !== null && copper?.changePct !== undefined ? (copper.changePct > 0 ? `+${copper.changePct.toFixed(2)}%` : `${copper.changePct.toFixed(2)}%`) : "n/a"} — ${copperSig === "bullish" ? "resources tone positive" : copperSig === "bearish" ? "resources tone soft" : "copper mixed"}`),
      ],
    },
    {
      title: "Europe",
      rows: [
        buildMarketHealthRow("DAX / Germany", daxSig,
          `DAX ${daxPct}% — ${daxSig === "bullish" ? "strong European risk tone" : daxSig === "bearish" ? "Europe weak" : "Europe mixed"}`),
        buildMarketHealthRow("Euro Stoxx / FTSE", europeSig,
          `${europeSig === "bullish" ? "European equities supportive — positive risk handoff" : europeSig === "bearish" ? "European equities weak — risk-off tone" : "European equities mixed"}`),
      ],
    },
    {
      title: "Metals / EVN Drivers",
      rows: [
        buildMarketHealthRow("Gold USD (XAUUSD)", xauSig,
          `Gold ${xauPrice} ${xauPct !== null ? (xauPct > 0 ? `+${xauPct.toFixed(2)}%` : `${xauPct.toFixed(2)}%`) : "n/a"} — ${xauSig === "bullish" ? "gold rising, thesis supported" : xauSig === "bearish" ? "gold falling — EVN thesis weakened" : "gold mixed, needs direction"}`),
        buildMarketHealthRow("XAUAUD (synthetic)", xauaudSig,
          `XAUAUD synthetic ${xauaudPct !== null ? (xauaudPct > 0 ? `+${xauaudPct.toFixed(2)}%` : `${xauaudPct.toFixed(2)}%`) : "n/a"} — ${xauaudSig === "bullish" ? "AUD gold margin positive for EVN" : xauaudSig === "bearish" ? "AUD gold margin not confirming EVN" : "mixed AUD gold margin"}`),
        buildMarketHealthRow("Gold Miners (GDX/GDXJ/NST)", minersSig,
          `GDX ${gdxPct}% — ${minersSig === "bullish" ? "sector confirming EVN thesis" : minersSig === "bearish" ? "miners weak — EVN sector not confirming" : "miners mixed, partial confirmation"}`),
        buildMarketHealthRow("ASX Resources (XMM/BHP)", asxResSig,
          `XMM ${xmmPct}% — ${asxResSig === "bullish" ? "ASX resources tone positive" : asxResSig === "bearish" ? "ASX resources soft, headwind for EVN" : "ASX resources mixed"}`),
        buildMarketHealthRow("Oil", oilSig,
          `WTI ${oilPrice} — ${oilSig === "bullish" ? "oil up, resources risk tone positive" : oilSig === "bearish" ? "oil weak, dampening resources appetite" : "oil mixed"}`),
      ],
    },
  ];
}

async function buildSnapshot() {
  // All symbols to fetch
  const allYFSymbols = Object.values(SYMBOL_MAP);
  // Deduplicate
  const unique = [...new Set(allYFSymbols)];

  const quotes = await fetchQuotes(unique);

  // Build a lookup by TradingView key
  const byTvKey = new Map<string, any>();
  for (const [tvSym, yfSym] of Object.entries(SYMBOL_MAP)) {
    const q = quotes.get(yfSym);
    if (q) byTvKey.set(tvSym, q);
  }

  // Thesis score
  const thesis = computeThesisScore(byTvKey);

  const evnQ = byTvKey.get("EVN.AX");
  const evnPrice = evnQ?.price ?? null;
  const estimatedPnl = evnPrice !== null ? (evnPrice - EVN_ENTRY) * EVN_SIZE : null;

  const evnBlock = {
    symbol: "EVN.AX",
    price: evnPrice,
    entryPrice: EVN_ENTRY,
    positionSize: EVN_SIZE,
    estimatedPnl,
    thesisHealthScore: thesis.score,
    tradeState: thesis.state,
    stateRationale: thesis.rationale,
  };

  // Build flat quotes array for the quotes grid
  const quotesToShow: [string, string][] = [
    ["DXY", "DXY"],
    ["US10Y", "US10Y"],
    ["EURUSD", "EURUSD"],
    ["USDJPY", "USDJPY"],
    ["XAUUSD", "XAUUSD"],
    ["SILVER", "SILVER"],
    ["GDX", "GDX"],
    ["GDXJ", "GDXJ"],
    ["NST.AX", "NST.AX"],
    ["EVN.AX", "EVN.AX"],
    ["USDCNH", "USDCNH"],
    ["AUDUSD", "AUDUSD"],
    ["HSI", "HSI"],
    ["NI225", "NI225"],
    ["COPPER", "COPPER"],
    ["EUROSTOXX", "EUROSTOXX"],
    ["DAX", "DAX"],
    ["UK100", "UK100"],
    ["OILUSD", "OILUSD"],
    ["XMM.AX", "XMM.AX"],
    ["BHP.AX", "BHP.AX"],
    ["RIO.AX", "RIO.AX"],
    ["FMG.AX", "FMG.AX"],
    ["WDS.AX", "WDS.AX"],
    ["LTR.AX", "LTR.AX"],
    ["XJO", "XJO"],
    ["SPX", "SPX"],
    ["NDX", "NDX"],
  ];

  const quotesArr = quotesToShow.map(([display, tvKey]) => {
    const q = byTvKey.get(tvKey);
    const sig = tvKey === "DXY" ? dxySignal(q?.changePct ?? null)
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
    evn: evnBlock,
    marketHealth: buildMarketHealth(byTvKey),
    quotes: quotesArr,
  };
}

router.get("/market-data", async (_req, res) => {
  const now = Date.now();
  if (cachedSnapshot && now - lastFetch < CACHE_TTL_MS) {
    res.json(cachedSnapshot);
    return;
  }
  try {
    cachedSnapshot = await buildSnapshot();
    lastFetch = Date.now();
    res.json(cachedSnapshot);
  } catch (err) {
    res.status(500).json({ error: "Failed to fetch market data" });
  }
});

router.post("/refresh", async (_req, res) => {
  try {
    cachedSnapshot = await buildSnapshot();
    lastFetch = Date.now();
    res.json({
      success: true,
      fetchedAt: cachedSnapshot.fetchedAt,
      message: "Market data refreshed successfully",
    });
  } catch (err) {
    res.status(500).json({ error: "Refresh failed" });
  }
});

export { cachedSnapshot, lastFetch };
export default router;
