import { Router } from "express";
import RSSParser from "rss-parser";
import { sharedCache } from "../lib/cache.js";

const router = Router();
const parser = new RSSParser({ timeout: 8000 });

const NEWS_KEY = "news";
const CACHE_TTL_MS = 10 * 60 * 1000;

const RSS_FEEDS = [
  { url: "https://www.cnbc.com/id/100003114/device/rss/rss.html", label: "CNBC US" },
  { url: "https://www.cnbc.com/id/19854910/device/rss/rss.html", label: "CNBC Economy" },
  { url: "https://www.cnbc.com/id/10001147/device/rss/rss.html", label: "CNBC Bonds" },
  { url: "https://www.cnbc.com/id/10000115/device/rss/rss.html", label: "CNBC Asia" },
  { url: "https://www.cnbc.com/id/10000101/device/rss/rss.html", label: "CNBC Europe" },
  { url: "https://feeds.bbci.co.uk/news/business/rss.xml", label: "BBC Business" },
  { url: "https://finance.yahoo.com/news/rssindex", label: "Yahoo Finance" },
  { url: "https://www.mining.com/feed/", label: "Mining.com" },
  { url: "https://www.investing.com/rss/news_301.rss", label: "Investing.com Metals" },
  { url: "https://www.investing.com/rss/news_25.rss", label: "Investing.com Forex" },
  { url: "https://www.abc.net.au/news/feed/51120/rss.xml", label: "ABC Australia Business" },
];

const THEME_KEYWORDS: Record<string, string[]> = {
  "USD / Rates": ["federal reserve", "fed", "dollar", "dxy", "yield", "inflation", "rate", "treasury", "fomc", "interest rate", "powell", "bonds", "bond market", "10-year", "two-year", "rate cut", "rate hike", "monetary policy", "cpi", "pce", "debt ceiling", "usd", "greenback"],
  "Asia": ["china", "yuan", "renminbi", "cnh", "asia", "japan", "nikkei", "hang seng", "boj", "pboc", "yen", "beijing", "shanghai", "hong kong", "taiwan", "south korea", "india", "sensex", "kospi", "bse", "samsung", "alibaba", "tencent", "toyota", "softbank", "asian market"],
  "Europe": ["europe", "ecb", "dax", "stoxx", "ftse", "lagarde", "euro zone", "eurozone", "uk", "germany", "france", "spain", "italy", "boe", "bank of england", "bundesbank", "european", "eu ", "brexit", "sterling", "pound", "euro ", "eur/"],
  "Gold / EVN": ["gold", "xau", "silver", "gdx", "miner", "evn", "nst", "bullion", "precious metal", "gold price", "gold miner", "newmont", "barrick", "agnico", "copper", "zinc", "mining stock", "evolution mining", "palladium", "platinum"],
  "Oil / Supply Chains": ["oil", "crude", "wti", "brent", "opec", "supply chain", "iran", "middle east", "shipping", "energy", "natural gas", "lng", "refinery", "gasoline", "petroleum", "saudi", "russia", "ukraine", "pipeline", "tanker"],
  "Australia": ["australia", "asx", "asx 200", "rba", "bhp", "rio tinto", "fortescue", "fmg", "aussie", "aud", "reserve bank of australia", "sydney", "melbourne", "cba", "westpac", "anz ", "nab ", "woodside", "woolworths", "coles", "macquarie"],
};

type SignalLevel = "bullish" | "mixed" | "bearish" | "watch" | "neutral";

function classifyHeadline(text: string): { theme: string; signal: SignalLevel } {
  const lower = text.toLowerCase();

  let theme = "General";
  let maxMatches = 0;
  for (const [t, keywords] of Object.entries(THEME_KEYWORDS)) {
    const matches = keywords.filter(k => lower.includes(k)).length;
    if (matches > maxMatches) { maxMatches = matches; theme = t; }
  }

  const bullishWords = ["rally", "surge", "rise", "gain", "record", "high", "strong", "boost", "jump", "bull", "up", "higher", "advance", "climb"];
  const bearishWords = ["fall", "drop", "plunge", "sink", "weak", "slump", "crash", "decline", "loss", "bear", "down", "lower", "retreat", "tumble"];
  const bullishScore = bullishWords.filter(w => lower.includes(w)).length;
  const bearishScore = bearishWords.filter(w => lower.includes(w)).length;

  let signal: SignalLevel = "neutral";
  if (bullishScore > bearishScore + 1) signal = "watch";
  else if (bearishScore > bullishScore + 1) signal = "mixed";
  else if (bullishScore > 0 && bullishScore === bearishScore) signal = "neutral";

  return { theme, signal };
}

function goldEvnMeaning(theme: string, signal: SignalLevel): string {
  const map: Record<string, Record<SignalLevel, string>> = {
    "USD / Rates": {
      bullish: "Dollar easing — constructive for gold and gold miners",
      watch: "Dollar mildly lower — mild support for gold",
      mixed: "Dollar mixed — neutral for gold, watch for direction",
      neutral: "Dollar/yields stable — no strong directional bias",
      bearish: "Dollar/yield pressure — watch gold support levels",
    },
    "Asia": {
      bullish: "Risk-on Asia tone — supportive for AUD and copper, constructive for ASX resources",
      watch: "Asia recovering — mild positive for AUD and metals",
      mixed: "Mixed Asia session — limited directional cue for EVN",
      neutral: "Flat Asia session — no strong cue for AUD/metals",
      bearish: "Asia weak — risk-off tone dampens resources and AUD; watch EVN for sector follow-through",
    },
    "Europe": {
      bullish: "European risk handoff positive — sets constructive open for ASX",
      watch: "Europe ticking up — modest positive risk handoff",
      mixed: "European session mixed — limited directional impact",
      neutral: "Europe flat — no clear handoff cue",
      bearish: "European weakness — negative risk handoff, watch ASX open for confirmation",
    },
    "Gold / EVN": {
      bullish: "Direct gold/miner catalyst — monitor EVN tape for confirmation of sector move",
      watch: "Gold ticking up — watch EVN for follow-through above entry",
      mixed: "Gold/miner news active but mixed — wait for clear direction before acting",
      neutral: "Gold news present — no strong directional catalyst yet",
      bearish: "Gold/miner negative catalyst — EVN thesis under pressure, protect stops",
    },
    "Oil / Supply Chains": {
      bullish: "Oil rising — resources risk appetite improving, mild positive for ASX energy/resources",
      watch: "Oil constructive — supportive for ASX resources tone",
      mixed: "Oil mixed — limited sector impact",
      neutral: "Oil stable — no directional resource sector cue",
      bearish: "Oil weak — dampens resources appetite, limited direct EVN impact",
    },
    "Australia": {
      bullish: "ASX/AUD fundamentals positive — supportive context for EVN and gold miners",
      watch: "ASX/AUD constructive — needs live market confirmation",
      mixed: "ASX/AUD mixed — watch for sector confirmation",
      neutral: "ASX news present — no strong directional catalyst",
      bearish: "ASX/AUD negative — sector headwind, monitor EVN for independent strength",
    },
  };
  return map[theme]?.[signal] ?? "Monitor impact on gold and ASX resources";
}

export async function buildNewsData() {
  const allItems: { title: string; link: string; pubDate: string; theme: string; signal: SignalLevel }[] = [];

  const results = await Promise.allSettled(
    RSS_FEEDS.map(feed => parser.parseURL(feed.url))
  );

  for (const result of results) {
    if (result.status !== "fulfilled") continue;
    const parsed = result.value;
    if (!parsed?.items) continue;
    for (const item of parsed.items.slice(0, 20)) {
      const title = item.title ?? "";
      if (!title) continue;
      const { theme, signal } = classifyHeadline(title);
      allItems.push({ title, link: item.link ?? "", pubDate: item.pubDate ?? item.isoDate ?? "", theme, signal });
    }
  }

  const themeOrder = ["USD / Rates", "Asia", "Europe", "Gold / EVN", "Oil / Supply Chains", "Australia"];
  const grouped = new Map<string, typeof allItems>();
  for (const t of themeOrder) grouped.set(t, []);
  for (const item of allItems) {
    if (grouped.has(item.theme)) grouped.get(item.theme)!.push(item);
  }

  const sections = themeOrder.map(theme => {
    const items = grouped.get(theme) ?? [];
    const headlines = items.slice(0, 4).map(i => i.title);
    const signals = items.map(i => i.signal);
    const bearCount = signals.filter(s => s === "mixed" || s === "bearish").length;
    const bullCount = signals.filter(s => s === "watch" || s === "bullish").length;
    let signal: SignalLevel = "neutral";
    if (bullCount > bearCount && bullCount > 0) signal = "watch";
    else if (bearCount > bullCount && bearCount > 0) signal = "mixed";

    return {
      area: theme,
      signal,
      headlineRead: headlines[0] ?? `No recent ${theme} headlines`,
      goldEvnMeaning: goldEvnMeaning(theme, signal),
      headlines,
      publishedAt: items[0]?.pubDate ?? null,
    };
  });

  const tape = allItems
    .sort((a, b) => new Date(b.pubDate || 0).getTime() - new Date(a.pubDate || 0).getTime())
    .slice(0, 10)
    .map(i => i.title);

  const goldSection = sections.find(s => s.area === "Gold / EVN");
  const ratesSection = sections.find(s => s.area === "USD / Rates");
  const bottomLine = goldSection?.headlines[0]
    ? `Key focus: ${goldSection.headlines[0]}. Rates context: ${ratesSection?.headlines[0] ?? "USD/yields watching key levels"}.`
    : "Monitor gold, DXY, and XJO for session direction. No major catalysts confirmed yet.";

  return {
    fetchedAt: new Date().toISOString(),
    newsTape: tape,
    sections,
    bottomLine,
  };
}

router.get("/news", async (_req, res) => {
  if (!sharedCache.isStale(NEWS_KEY, CACHE_TTL_MS)) {
    const entry = sharedCache.get(NEWS_KEY);
    if (entry) { res.json(entry.data); return; }
  }
  try {
    const data = await buildNewsData();
    sharedCache.set(NEWS_KEY, data);
    res.json(data);
  } catch {
    res.status(500).json({ error: "Failed to fetch news" });
  }
});

export default router;
