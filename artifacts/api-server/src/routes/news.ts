import { Router } from "express";
import RSSParser from "rss-parser";

const router = Router();
const parser = new RSSParser({ timeout: 8000 });

let cachedNews: any = null;
let lastFetch = 0;
const CACHE_TTL_MS = 10 * 60 * 1000; // 10 minutes

// Free RSS sources covering the required themes
const RSS_FEEDS = [
  // Gold / metals
  { url: "https://feeds.content.dowjones.io/public/rss/mw-realtimeheadlines", label: "MarketWatch" },
  { url: "https://www.kitco.com/rss/kitconews.xml", label: "Kitco" },
  // Broad financial
  { url: "https://feeds.content.dowjones.io/public/rss/mw-topstories", label: "MarketWatch Top" },
  // Reuters (fallback URL)
  { url: "https://feeds.reuters.com/reuters/businessNews", label: "Reuters Business" },
];

const THEME_KEYWORDS: Record<string, string[]> = {
  "USD / Rates": ["federal reserve", "fed", "dollar", "dxy", "yield", "inflation", "rate", "treasury", "fomc", "interest rate"],
  "Asia": ["china", "yuan", "renminbi", "cnh", "asia", "japan", "nikkei", "hang seng", "boj", "pboc", "yen"],
  "Europe": ["europe", "ecb", "dax", "stoxx", "ftse", "draghi", "lagarde", "euro zone", "eurozone"],
  "Gold / EVN": ["gold", "xau", "silver", "gdx", "miner", "evn", "nst", "bullion", "precious metal"],
  "Oil / Supply Chains": ["oil", "crude", "wti", "brent", "opec", "supply chain", "iran", "middle east", "shipping"],
  "Australia": ["australia", "asx", "asx200", "rba", "bhp", "rio tinto", "fortescue", "fmg", "aussie"],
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

  // Simple sentiment
  const bullishWords = ["rally", "surge", "rise", "gain", "record", "high", "strong", "boost", "jump", "bull"];
  const bearishWords = ["fall", "drop", "plunge", "sink", "weak", "slump", "crash", "decline", "loss", "bear"];
  const bullishScore = bullishWords.filter(w => lower.includes(w)).length;
  const bearishScore = bearishWords.filter(w => lower.includes(w)).length;

  let signal: SignalLevel = "neutral";
  if (bullishScore > bearishScore) signal = "watch";
  else if (bearishScore > bullishScore) signal = "mixed";

  return { theme, signal };
}

function goldEvnMeaning(theme: string, signal: SignalLevel): string {
  const map: Record<string, string> = {
    "USD / Rates": signal === "mixed" ? "Dollar/yield pressure remains — watch gold support levels"
      : "Dollar/yield easing — positive for gold and gold miners",
    "Asia": "China/Asia tone affects AUD, copper, and ASX resources",
    "Europe": "European risk handoff affects global risk appetite",
    "Gold / EVN": signal === "watch" ? "Direct gold/miner catalyst — monitor EVN tape response"
      : "Gold/miner news active — check EVN confirmation",
    "Oil / Supply Chains": "Supply chain and oil moves affect resources sector and risk tone",
    "Australia": "ASX fundamentals relevant — needs live market confirmation",
  };
  return map[theme] ?? "Monitor impact on gold and ASX resources";
}

async function fetchNewsData() {
  const allItems: { title: string; link: string; pubDate: string; theme: string; signal: SignalLevel }[] = [];

  for (const feed of RSS_FEEDS) {
    try {
      const parsed = await parser.parseURL(feed.url).catch(() => null);
      if (!parsed?.items) continue;
      for (const item of parsed.items.slice(0, 15)) {
        const title = item.title ?? "";
        const { theme, signal } = classifyHeadline(title);
        allItems.push({
          title,
          link: item.link ?? "",
          pubDate: item.pubDate ?? item.isoDate ?? "",
          theme,
          signal,
        });
      }
    } catch {
      // silent — try next feed
    }
  }

  // Group by theme
  const themeOrder = ["USD / Rates", "Asia", "Europe", "Gold / EVN", "Oil / Supply Chains", "Australia"];
  const grouped = new Map<string, typeof allItems>();
  for (const t of themeOrder) grouped.set(t, []);

  for (const item of allItems) {
    if (grouped.has(item.theme)) grouped.get(item.theme)!.push(item);
  }

  // Build sections
  const sections = themeOrder.map(theme => {
    const items = grouped.get(theme) ?? [];
    const headlines = items.slice(0, 4).map(i => i.title);

    // Dominant signal in theme
    const signals = items.map(i => i.signal);
    const bearCount = signals.filter(s => s === "mixed").length;
    const bullCount = signals.filter(s => s === "watch").length;
    let signal: SignalLevel = "neutral";
    if (bullCount > bearCount) signal = "watch";
    else if (bearCount > bullCount) signal = "mixed";

    return {
      area: theme,
      signal,
      headlineRead: headlines[0] ?? `No recent ${theme} headlines`,
      goldEvnMeaning: goldEvnMeaning(theme, signal),
      headlines,
      publishedAt: items[0]?.pubDate ?? null,
    };
  });

  // News tape — latest 10 across all themes
  const tape = allItems
    .sort((a, b) => new Date(b.pubDate).getTime() - new Date(a.pubDate).getTime())
    .slice(0, 10)
    .map(i => i.title);

  // Bottom line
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
  const now = Date.now();
  if (cachedNews && now - lastFetch < CACHE_TTL_MS) {
    res.json(cachedNews);
    return;
  }
  try {
    cachedNews = await fetchNewsData();
    lastFetch = Date.now();
    res.json(cachedNews);
  } catch (err) {
    res.status(500).json({ error: "Failed to fetch news" });
  }
});

export default router;
