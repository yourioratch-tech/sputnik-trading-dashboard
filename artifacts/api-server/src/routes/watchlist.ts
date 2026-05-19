import { Router } from "express";
import { readJsonFile } from "../lib/dataFiles.js";

const router = Router();

export interface WatchlistEntry {
  symbol: string;
  scoreable: boolean;
}

export interface WatchlistFile {
  quotes: WatchlistEntry[];
}

/** Fallback when watchlist.json is missing (mirrors the original hardcoded list). */
export const WATCHLIST_FALLBACK: WatchlistEntry[] = [
  { symbol: "DXY",       scoreable: false },
  { symbol: "US10Y",     scoreable: false },
  { symbol: "EURUSD",    scoreable: false },
  { symbol: "USDJPY",    scoreable: false },
  { symbol: "XAUUSD",    scoreable: false },
  { symbol: "SILVER",    scoreable: false },
  { symbol: "GDX",       scoreable: false },
  { symbol: "GDXJ",      scoreable: false },
  { symbol: "EVN.AX",    scoreable: true  },
  { symbol: "NST.AX",    scoreable: true  },
  { symbol: "USDCNH",    scoreable: false },
  { symbol: "AUDUSD",    scoreable: false },
  { symbol: "HSI",       scoreable: false },
  { symbol: "NI225",     scoreable: false },
  { symbol: "COPPER",    scoreable: false },
  { symbol: "EUROSTOXX", scoreable: false },
  { symbol: "DAX",       scoreable: false },
  { symbol: "UK100",     scoreable: false },
  { symbol: "OILUSD",    scoreable: false },
  { symbol: "XMM.AX",   scoreable: false },
  { symbol: "BHP.AX",   scoreable: true  },
  { symbol: "RIO.AX",   scoreable: true  },
  { symbol: "FMG.AX",   scoreable: true  },
  { symbol: "WDS.AX",   scoreable: true  },
  { symbol: "LTR.AX",   scoreable: true  },
  { symbol: "XJO",      scoreable: false },
  { symbol: "SPX",      scoreable: false },
  { symbol: "NDX",      scoreable: false },
];

export async function loadWatchlist(): Promise<WatchlistEntry[]> {
  try {
    const data = await readJsonFile<WatchlistFile>("watchlist.json");
    if (Array.isArray(data.quotes) && data.quotes.length > 0) return data.quotes;
  } catch { /* file missing in dev — use fallback */ }
  return WATCHLIST_FALLBACK;
}

/** GET /api/watchlist — returns the canonical quote/ticker list */
router.get("/watchlist", async (_req, res) => {
  const quotes = await loadWatchlist();
  res.json({ quotes });
});

export default router;
