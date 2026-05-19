import { Router } from "express";
import { readJsonFile, writeJsonFile } from "../lib/dataFiles.js";

const router = Router();

export type AssetType =
  | "gold_miner"
  | "oil_stock"
  | "iron_ore_miner"
  | "bank"
  | "index"
  | "currency";

export interface KeyLevels {
  support?: number[];
  resistance?: number[];
  target?: number | null;
  stop?: number | null;
  notes?: string;
}

export interface Trade {
  symbol: string;
  name: string;
  asset_type: AssetType;
  entry_price: number;
  position_size: number;
  key_levels: KeyLevels;
  active: boolean;
}

interface TradesFile {
  trades: Trade[];
}

/** GET /api/trades — return full trade registry */
router.get("/trades", async (_req, res) => {
  try {
    const data = await readJsonFile<TradesFile>("trades.json");
    res.json(data);
  } catch (err) {
    res.status(500).json({ error: "Failed to read trades.json" });
  }
});

/** POST /api/trades — upsert a trade by symbol */
router.post("/trades", async (req, res) => {
  try {
    const incoming = req.body as Partial<Trade>;

    if (!incoming.symbol || typeof incoming.symbol !== "string") {
      return res.status(400).json({ error: "symbol is required" });
    }

    const data = await readJsonFile<TradesFile>("trades.json");
    const idx = data.trades.findIndex((t) => t.symbol === incoming.symbol);

    if (idx >= 0) {
      // Update existing trade (merge fields)
      data.trades[idx] = { ...data.trades[idx], ...incoming };
    } else {
      // Add new trade with safe defaults
      data.trades.push({
        symbol: incoming.symbol,
        name: incoming.name ?? incoming.symbol,
        asset_type: incoming.asset_type ?? "gold_miner",
        entry_price: incoming.entry_price ?? 0,
        position_size: incoming.position_size ?? 0,
        key_levels: incoming.key_levels ?? {},
        active: incoming.active ?? true,
      });
    }

    await writeJsonFile("trades.json", data);
    const saved = data.trades.find((t) => t.symbol === incoming.symbol)!;
    res.json(saved);
  } catch (err) {
    res.status(500).json({ error: "Failed to update trades.json" });
  }
});

export default router;
