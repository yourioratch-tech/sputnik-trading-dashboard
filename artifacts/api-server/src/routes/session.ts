import { Router } from "express";
import { fetchQuotes, SYMBOL_MAP } from "../lib/marketFetch.js";
import { pctSignal, dxySignal, yieldSignal, checkMacroBlock } from "../lib/scoring.js";
import { sharedCache } from "../lib/cache.js";
import type { SignalLevel } from "../lib/scoring.js";

const router = Router();

const SESSION_KEY = "session";
const CACHE_TTL_MS = 5 * 60 * 1000;

/**
 * Sector scoring methodology (proxy-based, no live heatmap API).
 *
 * Because no free programmatic ASX heatmap-flow API exists, sector rankings
 * are derived from two inputs that are strong proxies for heatmap flow:
 *
 * 1. Proxy symbol % change — the average intraday % change of representative
 *    sector stocks (e.g. EVN.AX + NST.AX for Gold Miners). These are the same
 *    stocks visible in the TradingView ASX heatmap, so the direction closely
 *    tracks visible heatmap flow.
 *
 * 2. Macro alignment bonus (−0.5 to +0.5 pct points) — adjusts the base score
 *    based on macro drivers that historically amplify or dampen sector moves:
 *      - Gold Miners: gold price, DXY, US 10Y yields
 *      - Resources:   copper, CNH/yuan, DXY
 *      - Energy:      crude oil (WTI)
 *      - Battery:     copper, CNH/yuan
 *      - Global:      no bonus (scored on own index change only)
 *
 * RVOL (relative volume): computed from real Yahoo Finance daily volume data
 * for each stock — today's volume vs. 5-session average — and used to gate
 * Tier 3 stocks (require RVOL > 1.5x to be flagged as actionable).
 *
 * Limitation: proxy % change is a close but imperfect substitute for true
 * heatmap breadth data. The macro bonus provides directionality correction.
 */
interface SectorProxy {
  sector: string;
  symbols: string[];
  group: "metals" | "resources" | "energy" | "battery" | "global";
}

const SECTOR_PROXIES: SectorProxy[] = [
  { sector: "Gold Miners", symbols: ["NST.AX", "EVN.AX"], group: "metals" },
  { sector: "Diversified Resources", symbols: ["BHP.AX", "RIO.AX"], group: "resources" },
  { sector: "Iron Ore / Steel", symbols: ["FMG.AX"], group: "resources" },
  { sector: "Energy (Oil & Gas)", symbols: ["WDS.AX"], group: "energy" },
  { sector: "Lithium / Battery Metals", symbols: ["LTR.AX"], group: "battery" },
  { sector: "US Equities (SPX)", symbols: ["SPX"], group: "global" },
  { sector: "Tech / Nasdaq", symbols: ["NDX"], group: "global" },
];

const STOCK_UNIVERSE: { symbol: string; name: string; sector: string; liquidityTier: "Tier 1" | "Tier 2" | "Tier 3" }[] = [
  { symbol: "BHP.AX", name: "BHP Group", sector: "Diversified Resources", liquidityTier: "Tier 1" },
  { symbol: "RIO.AX", name: "Rio Tinto", sector: "Diversified Resources", liquidityTier: "Tier 1" },
  { symbol: "FMG.AX", name: "Fortescue", sector: "Iron Ore / Steel", liquidityTier: "Tier 1" },
  { symbol: "EVN.AX", name: "Evolution Mining", sector: "Gold Miners", liquidityTier: "Tier 2" },
  { symbol: "NST.AX", name: "Northern Star", sector: "Gold Miners", liquidityTier: "Tier 2" },
  { symbol: "WDS.AX", name: "Woodside Energy", sector: "Energy (Oil & Gas)", liquidityTier: "Tier 1" },
  { symbol: "LTR.AX", name: "Liontown Resources", sector: "Lithium / Battery Metals", liquidityTier: "Tier 3" },
];

const INDICES = [
  { yfSym: "^AXJO", label: "XJO / ASX200" },
  { yfSym: "XMM.AX", label: "XMM / ASX Metals" },
  { yfSym: "^GSPC", label: "S&P 500" },
  { yfSym: "^IXIC", label: "NASDAQ" },
  { yfSym: "^STOXX50E", label: "Euro Stoxx 50" },
  { yfSym: "^N225", label: "Nikkei 225" },
];

/**
 * Macro alignment bonus: returns a pct adjustment (-0.5 to +0.5) for each sector
 * based on macro drivers (gold, DXY, yields, copper, oil, China).
 */
function macroAlignmentBonus(
  group: SectorProxy["group"],
  byTvKey: Map<string, any>
): number {
  const goldPct = byTvKey.get("XAUUSD")?.changePct ?? 0;
  const dxyPct = byTvKey.get("DXY")?.changePct ?? 0;
  const yieldsPct = byTvKey.get("US10Y")?.changePct ?? 0;
  const copperPct = byTvKey.get("COPPER")?.changePct ?? 0;
  const oilPct = byTvKey.get("OILUSD")?.changePct ?? 0;
  const yuanPct = byTvKey.get("USDCNH")?.changePct ?? 0; // negative = CNY stronger = positive for resources

  switch (group) {
    case "metals": {
      // Gold miners: gold up + DXY down + yields down = aligned
      const goldBonus = goldPct > 0.2 ? 0.3 : goldPct < -0.2 ? -0.3 : 0;
      const dxyBonus = dxyPct < -0.2 ? 0.15 : dxyPct > 0.3 ? -0.15 : 0;
      const yieldBonus = yieldsPct < -0.5 ? 0.1 : yieldsPct > 0.5 ? -0.1 : 0;
      return goldBonus + dxyBonus + yieldBonus;
    }
    case "resources": {
      // Diversified/Iron ore: copper up + China positive + XJO positive
      const copperBonus = copperPct > 0.3 ? 0.2 : copperPct < -0.3 ? -0.2 : 0;
      const chinaBonus = yuanPct < -0.2 ? 0.15 : yuanPct > 0.3 ? -0.15 : 0;
      const dxyPenalty = dxyPct > 0.5 ? -0.1 : 0;
      return copperBonus + chinaBonus + dxyPenalty;
    }
    case "energy": {
      // Energy: oil up + risk-on (SPX positive)
      const oilBonus = oilPct > 0.5 ? 0.25 : oilPct < -0.5 ? -0.25 : 0;
      return oilBonus;
    }
    case "battery": {
      // Battery metals: copper + China + risk-on
      const copperBonus = copperPct > 0.3 ? 0.15 : copperPct < -0.3 ? -0.15 : 0;
      const chinaBonus = yuanPct < -0.2 ? 0.1 : yuanPct > 0.3 ? -0.1 : 0;
      return copperBonus + chinaBonus;
    }
    case "global":
      return 0; // Global equities scored only on own index change
  }
}

function sectorRationale(sector: string, signal: SignalLevel, group: SectorProxy["group"], bonus: number): string {
  const macroNote = bonus > 0.15 ? " (macro-aligned)" : bonus < -0.15 ? " (macro headwind)" : "";
  switch (signal) {
    case "bullish": return `${sector} leading${macroNote} — sector flow confirmed, leading candidate`;
    case "watch": return `${sector} constructive${macroNote} — watch for volume trigger`;
    case "mixed": return `${sector} mixed${macroNote} — await clearer direction`;
    case "bearish": return `${sector} weak${macroNote} — avoid until sector recovers`;
    default: return `${sector} flat — no clear signal`;
  }
}

/**
 * Resolve RVOL for a stock.
 *
 * Primary source: real RVOL computed in marketFetch.ts from Yahoo Finance daily
 * volume bars (today's session volume / 5-session average volume).
 *
 * Fallback when real volume data is unavailable (e.g. after-hours, no data):
 * estimate from absolute price move — larger moves statistically correlate with
 * higher relative volume. This is a transparent proxy, not a substitute.
 *
 * Tier 3 stocks (very low liquidity) are penalised regardless of source.
 */
function resolveRvol(q: import("../lib/marketFetch.js").QuoteResult | undefined, liquidityTier: string): number | null {
  // Use real RVOL from volume data if available
  if (q?.rvol !== null && q?.rvol !== undefined) {
    const raw = q.rvol;
    if (liquidityTier === "Tier 3") return Math.min(raw, raw * 0.75);
    return raw;
  }

  // Fallback: estimate from price move magnitude
  const pct = q?.changePct ?? null;
  if (pct === null) return null;
  const abs = Math.abs(pct);
  const estimated = 1 + abs * 0.7 + (abs > 1 ? (abs - 1) * 0.4 : 0);
  const capped = Math.min(5.0, Math.max(0.5, estimated));
  if (liquidityTier === "Tier 3") return Math.min(capped, capped * 0.75);
  return Math.round(capped * 10) / 10;
}

function stockRead(symbol: string, pct: number | null, signal: SignalLevel, rvol: number | null, sector: string): string {
  const dir = pct !== null ? (pct > 0 ? `+${pct.toFixed(2)}%` : `${pct.toFixed(2)}%`) : "n/a";
  const rvolStr = rvol !== null ? ` RVOL ~${rvol.toFixed(1)}x` : "";
  const sectorContext: Record<string, string> = {
    "Gold Miners": "gold/AUD-aligned move",
    "Diversified Resources": "China/copper move",
    "Iron Ore / Steel": "iron ore/steel demand move",
    "Energy (Oil & Gas)": "oil price move",
    "Lithium / Battery Metals": "battery metals move",
  };
  const context = sectorContext[sector] ?? "sector move";

  switch (signal) {
    case "bullish": return `${dir}${rvolStr} — strong ${context}, leading candidate`;
    case "watch": return `${dir}${rvolStr} — constructive ${context}, watch for trigger`;
    case "mixed": return `${dir}${rvolStr} — mixed ${context}, wait for confirmation`;
    case "bearish": return `${dir}${rvolStr} — against ${context}, avoid`;
    default: return `${dir}${rvolStr} — flat, no clear signal`;
  }
}

export async function buildSessionBrief() {
  const allYFSymbols = [
    ...Object.values(SYMBOL_MAP),
    ...STOCK_UNIVERSE.map(s => s.symbol),
    ...INDICES.map(i => i.yfSym),
  ];
  const unique = [...new Set(allYFSymbols)];
  const quotes = await fetchQuotes(unique);

  // Resolve TradingView-key map
  const byTvKey = new Map<string, any>();
  for (const [tvSym, yfSym] of Object.entries(SYMBOL_MAP)) {
    const q = quotes.get(yfSym);
    if (q) byTvKey.set(tvSym, q);
  }

  // Also register stock universe directly by YF symbol
  for (const s of STOCK_UNIVERSE) {
    const q = quotes.get(s.symbol);
    if (q) byTvKey.set(s.symbol, q);
  }

  const { active: macroBlockActive, reasons: macroBlockReasons } = checkMacroBlock(byTvKey);

  // Indices snapshot
  const indices = INDICES.map(({ yfSym, label }) => {
    const q = quotes.get(yfSym);
    const signal = pctSignal(q?.changePct ?? null);
    // symbol is required by the IndicesSnapshot OpenAPI schema
    return { symbol: label, label, price: q?.price ?? null, changePct: q?.changePct ?? null, signal };
  });

  // Sector rankings with macro-alignment bonus
  const signalOrder = ["bullish", "watch", "mixed", "neutral", "bearish"];

  const sectorRankings = SECTOR_PROXIES.map(s => {
    // Base: average % change across proxy symbols
    const symQuotes = s.symbols.map(sym => quotes.get(sym) ?? byTvKey.get(sym));
    const validPcts = symQuotes.filter(q => q?.changePct !== null && q?.changePct !== undefined).map(q => q!.changePct as number);
    const avgPct = validPcts.length > 0 ? validPcts.reduce((a, b) => a + b, 0) / validPcts.length : null;

    // Macro alignment adjustment
    const bonus = macroAlignmentBonus(s.group, byTvKey);
    const adjustedPct = avgPct !== null ? avgPct + bonus : bonus;

    // Signal from adjusted pct
    const signal = pctSignal(adjustedPct);
    const rationale = sectorRationale(s.sector, signal, s.group, bonus);

    return { sector: s.sector, signal, changePct: avgPct, adjustedPct, rationale, rank: 0 };
  });

  // Sort: by signal tier first, then adjustedPct descending
  sectorRankings.sort((a, b) => {
    const aRank = signalOrder.indexOf(a.signal);
    const bRank = signalOrder.indexOf(b.signal);
    if (aRank !== bRank) return aRank - bRank;
    return (b.adjustedPct ?? -99) - (a.adjustedPct ?? -99);
  });
  sectorRankings.forEach((s, i) => { s.rank = i + 1; });

  // Stock candidates
  const stockCandidates = STOCK_UNIVERSE.map(s => {
    const q = quotes.get(s.symbol);
    const rvol = resolveRvol(q, s.liquidityTier);

    // Apply macro-alignment bonus to signal assessment
    const sectorProxy = SECTOR_PROXIES.find(p => p.sector === s.sector);
    const bonus = sectorProxy ? macroAlignmentBonus(sectorProxy.group, byTvKey) : 0;
    const adjustedPct = (q?.changePct ?? 0) + bonus;
    const signal = pctSignal(adjustedPct);

    // Tier 3 stocks only show as actionable if RVOL is genuinely elevated (> 1.5x)
    const adjustedSignal: SignalLevel =
      s.liquidityTier === "Tier 3" && (rvol ?? 0) < 1.5 ? "neutral" : signal;

    return {
      symbol: s.symbol,
      name: s.name,
      sector: s.sector,
      signal: adjustedSignal,
      price: q?.price ?? null,
      changePct: q?.changePct ?? null,
      rvol,
      read: stockRead(s.symbol, q?.changePct ?? null, adjustedSignal, rvol, s.sector),
      liquidityTier: s.liquidityTier,
    };
  });

  stockCandidates.sort((a, b) => {
    const order = signalOrder.indexOf(a.signal) - signalOrder.indexOf(b.signal);
    if (order !== 0) return order;
    return (b.changePct ?? -99) - (a.changePct ?? -99);
  });

  const topSector = sectorRankings[0];
  const sectorOfTheDay = { sector: topSector.sector, signal: topSector.signal, rationale: topSector.rationale };

  const topInSector = stockCandidates.find(s => s.sector === topSector.sector);
  const pick = topInSector ?? stockCandidates[0];
  const stockToWatch = { symbol: pick.symbol, name: pick.name, signal: pick.signal, rationale: pick.read };

  return {
    fetchedAt: new Date().toISOString(),
    sectorOfTheDay,
    stockToWatch,
    sectorRankings,
    stockCandidates,
    indices,
    macroBlockActive,
    macroBlockReasons,
  };
}

router.get("/session-brief", async (_req, res) => {
  if (!sharedCache.isStale(SESSION_KEY, CACHE_TTL_MS)) {
    const entry = sharedCache.get(SESSION_KEY);
    if (entry) { res.json(entry.data); return; }
  }
  try {
    const data = await buildSessionBrief();
    sharedCache.set(SESSION_KEY, data);
    res.json(data);
  } catch {
    res.status(500).json({ error: "Failed to build session brief" });
  }
});

export default router;
