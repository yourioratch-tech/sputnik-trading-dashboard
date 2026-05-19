/**
 * Thesis health scoring for EVN.AX gold-miner position.
 * Rules from the СПУТНИК handoff documents.
 */

import type { QuoteResult } from "./marketFetch.js";

export type SignalLevel = "bullish" | "mixed" | "bearish" | "watch" | "neutral";
export type TradeState = "aligned" | "mixed" | "defensive" | "invalidated";

export function pctSignal(pct: number | null, invertBearish = false): SignalLevel {
  if (pct === null) return "neutral";
  const v = invertBearish ? -pct : pct;
  if (v > 0.3) return "bullish";
  if (v > 0) return "watch";
  if (v >= -0.3) return "mixed";
  return "bearish";
}

/** Invert: DXY rising = bearish for gold, falling = bullish */
export function dxySignal(pct: number | null): SignalLevel {
  if (pct === null) return "neutral";
  if (pct < -0.3) return "bullish";   // DXY falling = good for gold
  if (pct < 0) return "watch";
  if (pct < 0.3) return "mixed";
  return "bearish";                    // DXY rising = bad for gold
}

/** Yields rising = bearish for gold miners */
export function yieldSignal(pct: number | null): SignalLevel {
  if (pct === null) return "neutral";
  if (pct < -0.5) return "bullish";
  if (pct < 0) return "watch";
  if (pct < 0.5) return "mixed";
  return "bearish";
}

export function signalScore(s: SignalLevel): number {
  switch (s) {
    case "bullish": return 25;
    case "watch": return 18;
    case "mixed": return 10;
    case "neutral": return 12;
    case "bearish": return 0;
  }
}

export interface ThesisScore {
  score: number;
  state: TradeState;
  rationale: string;
  components: Record<string, { signal: SignalLevel; label: string }>;
}

export function computeThesisScore(quotes: Map<string, QuoteResult>, primaryTicker = "EVN.AX"): ThesisScore {
  const get = (sym: string) => quotes.get(sym);

  const xauusd = get("XAUUSD");
  const primaryQ = get(primaryTicker);
  const dxy = get("DXY");
  const us10y = get("US10Y");
  const gdx = get("GDX");
  const xmm = get("XMM.AX");

  // Synthetic XAUAUD: gold up + AUD stable/up = XAUAUD up
  const audusd = get("AUDUSD");
  const xauusdPct = xauusd?.changePct ?? null;
  const audusdPct = audusd?.changePct ?? null;
  const xauaudPct = xauusdPct !== null && audusdPct !== null ? xauusdPct - audusdPct : xauusdPct;

  const tickerLabel = primaryTicker.replace(".AX", "");

  const signals: Record<string, { signal: SignalLevel; label: string; weight: number }> = {
    gold: {
      signal: pctSignal(xauusdPct),
      label: "Gold (XAUUSD)",
      weight: 20,
    },
    xauaud: {
      signal: pctSignal(xauaudPct),
      label: "Gold AUD (XAUAUD synthetic)",
      weight: 15,
    },
    miners: {
      signal: pctSignal(gdx?.changePct ?? null),
      label: "Gold miners (GDX)",
      weight: 15,
    },
    tapePrimary: {
      signal: pctSignal(primaryQ?.changePct ?? null),
      label: `${tickerLabel} tape`,
      weight: 20,
    },
    dxy: {
      signal: dxySignal(dxy?.changePct ?? null),
      label: "DXY (USD pressure)",
      weight: 15,
    },
    yields: {
      signal: yieldSignal(us10y?.changePct ?? null),
      label: "US10Y yields",
      weight: 10,
    },
    asxResources: {
      signal: pctSignal(xmm?.changePct ?? null),
      label: "ASX resources (XMM)",
      weight: 5,
    },
  };

  let weightedScore = 0;
  let totalWeight = 0;
  const components: Record<string, { signal: SignalLevel; label: string }> = {};

  for (const [key, { signal, label, weight }] of Object.entries(signals)) {
    const s = signalScore(signal);
    weightedScore += (s / 25) * weight;
    totalWeight += weight;
    components[key] = { signal, label };
  }

  const rawScore = totalWeight > 0 ? (weightedScore / totalWeight) * 100 : 50;
  const score = Math.round(Math.min(100, Math.max(0, rawScore)));

  // Determine trade state
  const bearishCount = Object.values(signals).filter(s => s.signal === "bearish").length;
  const bullishCount = Object.values(signals).filter(s => s.signal === "bullish" || s.signal === "watch").length;
  const tapeSignal = signals.tapePrimary.signal;
  const dxyBad = signals.dxy.signal === "bearish";
  const yieldsBad = signals.yields.signal === "bearish";

  let state: TradeState;
  let rationale: string;

  if (score >= 70 && bullishCount >= 4 && tapeSignal !== "bearish") {
    state = "aligned";
    rationale = `Gold, miners, and ${tickerLabel} tape all confirming. Macro supportive.`;
  } else if (score >= 45 && bearishCount <= 2) {
    state = "mixed";
    rationale = "Some alignment but mixed signals — confirmation required before adding.";
  } else if (score >= 25 || (dxyBad && yieldsBad)) {
    state = "defensive";
    rationale = dxyBad && yieldsBad
      ? "DXY and yields both working against gold miners. Reduce risk, hold stops tight."
      : "Multiple bearish signals active. Protect capital, no new entries.";
  } else {
    state = "invalidated";
    rationale = `Thesis broken. Gold, miners, and macro all against ${tickerLabel}. Exit or hold only with clear plan.`;
  }

  return { score, state, rationale, components };
}

/** Check if macro block conditions are met (from block rules in handoff) */
export function checkMacroBlock(quotes: Map<string, QuoteResult>): { active: boolean; reasons: string[] } {
  const reasons: string[] = [];
  const dxy = quotes.get("DXY");
  const us10y = quotes.get("US10Y");
  const xjo = quotes.get("XJO");

  if (dxy?.changePct !== null && dxy?.changePct !== undefined && dxy.changePct > 0.5) {
    reasons.push("DXY ripping upward — dollar pressure against metals");
  }
  if (us10y?.changePct !== null && us10y?.changePct !== undefined && us10y.changePct > 1.5) {
    reasons.push("US10Y yields rising hard — against gold miners");
  }
  if (xjo?.changePct !== null && xjo?.changePct !== undefined && xjo.changePct < -1.0) {
    reasons.push("ASX200 collapsing — risk-off environment");
  }

  return { active: reasons.length >= 2, reasons };
}

/** Derive a one-line read for a symbol */
export function symbolRead(sym: string, q: QuoteResult, signal: SignalLevel): string {
  const dir = (q.changePct ?? 0) > 0 ? "up" : (q.changePct ?? 0) < 0 ? "down" : "flat";
  const pct = q.changePct !== null ? `${q.changePct.toFixed(2)}%` : "n/a";

  const readMap: Record<string, Record<SignalLevel, string>> = {
    DXY: {
      bullish: "Dollar falling — supportive for gold",
      watch: "Dollar easing — mild support for gold",
      mixed: "Dollar mixed — neutral for gold",
      neutral: "Dollar flat — no clear direction",
      bearish: "Dollar rising — pressuring gold miners",
    },
    US10Y: {
      bullish: "Yields falling — supportive for gold",
      watch: "Yields easing — mild tailwind",
      mixed: "Yields mixed — neutral signal",
      neutral: "Yields flat",
      bearish: "Yields rising — headwind for gold miners",
    },
    XAUUSD: {
      bullish: "Gold rising strongly — thesis confirms",
      watch: "Gold edging up — constructive",
      mixed: "Gold flat/mixed — needs direction",
      neutral: "Gold unchanged",
      bearish: "Gold falling — EVN thesis under pressure",
    },
    "EVN.AX": {
      bullish: "EVN confirming — moving with gold",
      watch: "EVN ticking up — watch for follow-through",
      mixed: "EVN mixed — needs confirmation",
      neutral: "EVN flat — no clear signal",
      bearish: "EVN falling — seller pressure despite gold",
    },
    GDX: {
      bullish: "Gold miners rallying — sector confirmation",
      watch: "Miners edging up — constructive for EVN",
      mixed: "Miners mixed — partial sector support",
      neutral: "Miners flat",
      bearish: "Miners weak — sector not confirming EVN",
    },
  };

  if (readMap[sym]?.[signal]) return readMap[sym][signal];

  // Generic fallback
  if (signal === "bullish") return `${dir} ${pct} — supportive`;
  if (signal === "bearish") return `${dir} ${pct} — headwind`;
  return `${dir} ${pct}`;
}
