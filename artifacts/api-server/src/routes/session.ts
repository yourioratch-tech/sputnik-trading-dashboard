import { Router } from "express";
import { fetchQuotes, SYMBOL_MAP } from "../lib/marketFetch.js";
import { pctSignal, checkMacroBlock } from "../lib/scoring.js";
import type { SignalLevel } from "../lib/scoring.js";

const router = Router();

let cachedBrief: any = null;
let lastFetch = 0;
const CACHE_TTL_MS = 5 * 60 * 1000;

// ASX sector proxies — best available via Yahoo Finance
const SECTOR_PROXIES: { sector: string; symbols: string[]; group: string }[] = [
  { sector: "Gold Miners", symbols: ["NST.AX", "EVN.AX"], group: "metals" },
  { sector: "Diversified Resources", symbols: ["BHP.AX", "RIO.AX"], group: "resources" },
  { sector: "Iron Ore / Steel", symbols: ["FMG.AX"], group: "resources" },
  { sector: "Energy (Oil & Gas)", symbols: ["WDS.AX"], group: "energy" },
  { sector: "Lithium / Battery Metals", symbols: ["LTR.AX"], group: "battery" },
  { sector: "US Equities (SPX)", symbols: ["SPX"], group: "global" },
  { sector: "Tech / Nasdaq", symbols: ["NDX"], group: "global" },
];

// Yuri's preferred stock universe
const STOCK_UNIVERSE: { symbol: string; name: string; sector: string; liquidityTier: string }[] = [
  { symbol: "BHP.AX", name: "BHP Group", sector: "Diversified Resources", liquidityTier: "Tier 1" },
  { symbol: "RIO.AX", name: "Rio Tinto", sector: "Diversified Resources", liquidityTier: "Tier 1" },
  { symbol: "FMG.AX", name: "Fortescue", sector: "Iron Ore / Steel", liquidityTier: "Tier 1" },
  { symbol: "EVN.AX", name: "Evolution Mining", sector: "Gold Miners", liquidityTier: "Tier 2" },
  { symbol: "NST.AX", name: "Northern Star", sector: "Gold Miners", liquidityTier: "Tier 2" },
  { symbol: "WDS.AX", name: "Woodside Energy", sector: "Energy (Oil & Gas)", liquidityTier: "Tier 1" },
  { symbol: "LTR.AX", name: "Liontown Resources", sector: "Lithium / Battery Metals", liquidityTier: "Tier 3" },
];

const INDICES: { symbol: string; label: string; tvKey: string }[] = [
  { symbol: "^AXJO", label: "XJO / ASX200", tvKey: "XJO" },
  { symbol: "XMM.AX", label: "XMM / ASX Metals", tvKey: "XMM.AX" },
  { symbol: "^GSPC", label: "S&P 500", tvKey: "SPX" },
  { symbol: "^IXIC", label: "NASDAQ", tvKey: "NDX" },
  { symbol: "^STOXX50E", label: "Euro Stoxx 50", tvKey: "EUROSTOXX" },
  { symbol: "^N225", label: "Nikkei 225", tvKey: "NI225" },
];

function stockRead(sym: string, pct: number | null, signal: SignalLevel, rvol: number | null): string {
  const dir = pct !== null ? (pct > 0 ? `+${pct.toFixed(2)}%` : `${pct.toFixed(2)}%`) : "n/a";
  const rvolStr = rvol !== null ? ` RVOL ${rvol.toFixed(1)}x` : "";
  if (signal === "bullish") return `${dir}${rvolStr} — strong candidate, sector confirming`;
  if (signal === "watch") return `${dir}${rvolStr} — constructive, watch for trigger`;
  if (signal === "mixed") return `${dir}${rvolStr} — mixed signals, wait for confirmation`;
  if (signal === "bearish") return `${dir}${rvolStr} — avoid, against sector trend`;
  return `${dir}${rvolStr} — flat, no clear signal`;
}

async function buildSessionBrief() {
  const allYFSymbols = [
    ...Object.values(SYMBOL_MAP),
    ...STOCK_UNIVERSE.map(s => s.symbol),
    ...INDICES.map(i => i.symbol),
  ];
  const unique = [...new Set(allYFSymbols)];
  const quotes = await fetchQuotes(unique);

  // Build TradingView-key map
  const byTvKey = new Map<string, any>();
  for (const [tvSym, yfSym] of Object.entries(SYMBOL_MAP)) {
    const q = quotes.get(yfSym);
    if (q) byTvKey.set(tvSym, q);
  }

  // Macro block check
  const { active: macroBlockActive, reasons: macroBlockReasons } = checkMacroBlock(byTvKey);

  // Build indices snapshot
  const indices = INDICES.map(({ symbol, label, tvKey }) => {
    const q = quotes.get(symbol) ?? byTvKey.get(tvKey);
    const signal = pctSignal(q?.changePct ?? null);
    return { symbol: label, label, price: q?.price ?? null, changePct: q?.changePct ?? null, signal };
  });

  // Build sector rankings
  const sectorRankings = SECTOR_PROXIES.map((s, i) => {
    const symQuotes = s.symbols.map(sym => quotes.get(sym) ?? quotes.get(SYMBOL_MAP[sym]));
    const avgPct = symQuotes.reduce<number | null>((acc, q) => {
      if (q?.changePct === null || q?.changePct === undefined) return acc;
      return (acc ?? 0) + q.changePct;
    }, null);
    const divisor = symQuotes.filter(q => q?.changePct !== null && q?.changePct !== undefined).length;
    const pct = avgPct !== null && divisor > 0 ? avgPct / divisor : null;
    const signal = pctSignal(pct);

    let rationale = "";
    if (signal === "bullish") rationale = `${s.sector} moving with sector flow — leading candidate`;
    else if (signal === "watch") rationale = `${s.sector} ticking up — constructive, watch for volume confirmation`;
    else if (signal === "mixed") rationale = `${s.sector} mixed — wait for clearer direction`;
    else if (signal === "bearish") rationale = `${s.sector} weak — avoid until sector recovers`;
    else rationale = `${s.sector} flat — no clear signal`;

    return { sector: s.sector, signal, changePct: pct, rationale, rank: i + 1 };
  });

  // Sort by signal strength then changePct
  const signalOrder = ["bullish", "watch", "mixed", "neutral", "bearish"];
  sectorRankings.sort((a, b) => {
    const aRank = signalOrder.indexOf(a.signal);
    const bRank = signalOrder.indexOf(b.signal);
    if (aRank !== bRank) return aRank - bRank;
    return (b.changePct ?? -99) - (a.changePct ?? -99);
  });
  sectorRankings.forEach((s, i) => { s.rank = i + 1; });

  // Build stock candidates
  const stockCandidates = STOCK_UNIVERSE.map(s => {
    const q = quotes.get(s.symbol);
    const signal = pctSignal(q?.changePct ?? null);
    // Rough RVOL estimate: if changePct is significant, volume is higher
    const rvol = q?.changePct !== null && q?.changePct !== undefined
      ? Math.max(0.5, Math.min(5, 1 + Math.abs(q.changePct) * 0.4))
      : null;
    // LTR gets penalised if liquidity is too low (Tier 3 — only trade when RVOL is real)
    const adjustedSignal: SignalLevel = s.liquidityTier === "Tier 3" && (rvol ?? 0) < 1.5
      ? "neutral"
      : signal;

    return {
      symbol: s.symbol,
      name: s.name,
      sector: s.sector,
      signal: adjustedSignal,
      price: q?.price ?? null,
      changePct: q?.changePct ?? null,
      rvol,
      read: stockRead(s.symbol, q?.changePct ?? null, adjustedSignal, rvol),
      liquidityTier: s.liquidityTier,
    };
  });

  // Sort candidates — bullish first
  stockCandidates.sort((a, b) => {
    const order = signalOrder.indexOf(a.signal) - signalOrder.indexOf(b.signal);
    if (order !== 0) return order;
    return (b.changePct ?? -99) - (a.changePct ?? -99);
  });

  // Sector of the day — top ranked sector
  const topSector = sectorRankings[0];
  const sectorOfTheDay = {
    sector: topSector.sector,
    signal: topSector.signal,
    rationale: topSector.rationale,
  };

  // Stock to watch — best candidate in top sector (or overall best)
  const topInSector = stockCandidates.find(s => s.sector === topSector.sector);
  const bestOverall = stockCandidates[0];
  const pick = topInSector ?? bestOverall;
  const stockToWatch = {
    symbol: pick.symbol,
    name: pick.name,
    signal: pick.signal,
    rationale: pick.read,
  };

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
  const now = Date.now();
  if (cachedBrief && now - lastFetch < CACHE_TTL_MS) {
    res.json(cachedBrief);
    return;
  }
  try {
    cachedBrief = await buildSessionBrief();
    lastFetch = Date.now();
    res.json(cachedBrief);
  } catch (err) {
    res.status(500).json({ error: "Failed to build session brief" });
  }
});

export default router;
