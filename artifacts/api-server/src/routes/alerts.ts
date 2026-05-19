import { Router } from "express";
import { appendJsonlLine, readJsonlLines } from "../lib/dataFiles.js";

const router = Router();

/** Shared secret read once at startup (undefined = no auth required). */
const ALERT_SECRET = process.env["TV_ALERT_SECRET"] ?? null;

/**
 * POST /api/tradingview-alert
 * Accepts any JSON body from a TradingView webhook.
 * Validates X-Alert-Secret header (or body.secret) when TV_ALERT_SECRET is set.
 * Appends the sanitised payload to alerts.jsonl and responds fast.
 */
router.post("/tradingview-alert", async (req, res) => {
  if (ALERT_SECRET) {
    const headerSecret = req.headers["x-alert-secret"];
    const bodySecret = req.body?.secret;
    if (headerSecret !== ALERT_SECRET && bodySecret !== ALERT_SECRET) {
      return res.status(401).json({ error: "Unauthorized — invalid or missing alert secret" });
    }
  }

  // Build the stored payload: strip secret field, add server-side timestamp
  const { secret: _secret, ...payload } = req.body ?? {};
  const record = {
    ...payload,
    _receivedAt: new Date().toISOString(),
  };

  try {
    await appendJsonlLine("alerts.jsonl", record);
  } catch (err) {
    // Log but still return 200 — TradingView retries on non-200
    console.error("Failed to append alert to alerts.jsonl:", err);
    return res.status(500).json({ error: "Failed to store alert" });
  }

  return res.json({ ok: true, receivedAt: record._receivedAt });
});

/**
 * GET /api/alerts?limit=50
 * Returns recent TradingView alerts, most recent first.
 */
router.get("/alerts", async (req, res) => {
  const rawLimit = req.query["limit"];
  const limit = typeof rawLimit === "string"
    ? Math.min(Math.max(1, parseInt(rawLimit, 10) || 50), 500)
    : 50;

  const lines = await readJsonlLines("alerts.jsonl", limit);
  res.json({ alerts: lines.reverse() });
});

export default router;
