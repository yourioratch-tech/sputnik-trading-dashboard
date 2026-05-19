import { X, ShieldAlert, TrendingUp, User, Zap } from "lucide-react";
import type { SessionBrief, MarketSnapshot } from "@workspace/api-client-react";

// ── localStorage helpers ──────────────────────────────────────────────────────

/** AEST date string YYYY-MM-DD (UTC+10, no DST adjustment — close enough for daily key). */
function aestDateStr(): string {
  const now = new Date();
  const aest = new Date(now.getTime() + 10 * 60 * 60 * 1000);
  return aest.toISOString().slice(0, 10);
}

const STORAGE_KEY = "sputnik_brief_dismissed_v1";

export function wasAlreadyDismissedToday(): boolean {
  try {
    return localStorage.getItem(STORAGE_KEY) === aestDateStr();
  } catch {
    return false;
  }
}

export function dismissBriefForToday(): void {
  try {
    localStorage.setItem(STORAGE_KEY, aestDateStr());
  } catch {}
}

// ── Signal helpers ────────────────────────────────────────────────────────────

type Signal = "bullish" | "bearish" | "watch" | "mixed" | "add" | "hold" | "avoid" | string;

function signalColors(s: Signal): { text: string; border: string; bg: string } {
  switch (s) {
    case "bullish":
    case "aligned":
      return { text: "text-green-400", border: "border-green-700", bg: "bg-green-900/20" };
    case "bearish":
    case "defensive":
    case "invalidated":
      return { text: "text-red-400", border: "border-red-700", bg: "bg-red-900/20" };
    case "watch":
      return { text: "text-amber-400", border: "border-amber-700", bg: "bg-amber-900/20" };
    case "mixed":
      return { text: "text-violet-400", border: "border-violet-700", bg: "bg-violet-900/20" };
    default:
      return { text: "text-muted-foreground", border: "border-border", bg: "bg-muted/20" };
  }
}

function SignalBadge({ signal }: { signal: Signal }) {
  const c = signalColors(signal);
  return (
    <span
      className={`inline-block px-1.5 py-0.5 rounded border text-[10px] font-mono uppercase tracking-wider shrink-0 ${c.text} ${c.border} ${c.bg}`}
    >
      {signal}
    </span>
  );
}

// ── Bottom-line synthesis ─────────────────────────────────────────────────────

function synthesiseBottomLine(brief: SessionBrief, evn: MarketSnapshot["evn"]): string {
  const { macroBlockActive, sectorOfTheDay, stockToWatch } = brief;
  const state = evn.tradeState;

  if (macroBlockActive) {
    return `Macro headwind active — hold EVN at A$${evn.price?.toFixed(2) ?? "--"}, await sector alignment before adding.`;
  }
  if (state === "invalidated") {
    return `Thesis invalidated — risk-off. Watch ${stockToWatch.symbol} (${sectorOfTheDay.sector}) for any reversal signal.`;
  }
  if (state === "aligned") {
    return `Setup aligned — EVN near entry A$${evn.entryPrice?.toFixed(2) ?? "--"}. ${sectorOfTheDay.sector} leading. Look for volume trigger.`;
  }
  if (state === "mixed") {
    return `Mixed signals — hold EVN, no add yet. ${sectorOfTheDay.sector} is today's top sector; ${stockToWatch.symbol} is the stock to watch.`;
  }
  if (state === "defensive") {
    return `Defensive stance — hold EVN at A$${evn.price?.toFixed(2) ?? "--"}. Monitor ${sectorOfTheDay.sector} and ${stockToWatch.symbol} for momentum shift.`;
  }
  return `EVN A$${evn.price?.toFixed(2) ?? "--"} · Thesis ${evn.thesisHealthScore}/100 · ${sectorOfTheDay.sector} leads today.`;
}

// ── Row component ─────────────────────────────────────────────────────────────

function Row({ label, value, signal }: { label: string; value: string; signal?: Signal }) {
  return (
    <div className="flex items-start gap-2 py-[5px] border-b border-border/40 last:border-0">
      <span className="text-[10px] text-muted-foreground font-mono uppercase tracking-wider w-24 shrink-0 pt-px">
        {label}
      </span>
      <span className="text-[11px] text-foreground/85 flex-1 leading-tight">{value}</span>
      {signal && <SignalBadge signal={signal} />}
    </div>
  );
}

// ── Section header ────────────────────────────────────────────────────────────

function SectionHeader({ icon, title }: { icon: React.ReactNode; title: string }) {
  return (
    <div className="flex items-center gap-1.5 mb-2 mt-4 first:mt-0">
      <span className="text-primary/70">{icon}</span>
      <span className="text-[10px] font-mono font-bold uppercase tracking-widest text-muted-foreground">
        {title}
      </span>
      <div className="flex-1 h-px bg-border/50" />
    </div>
  );
}

// ── Thesis health bar ─────────────────────────────────────────────────────────

function ThesisBar({ score }: { score: number }) {
  const pct = Math.max(0, Math.min(100, score));
  const color = pct >= 70 ? "bg-green-500" : pct >= 45 ? "bg-amber-500" : "bg-red-500";
  return (
    <div className="flex items-center gap-2 mt-1">
      <div className="flex-1 h-1.5 bg-muted/60 rounded-full overflow-hidden">
        <div className={`h-full rounded-full ${color}`} style={{ width: `${pct}%` }} />
      </div>
      <span className="text-[10px] font-mono text-muted-foreground tabular-nums">{pct}/100</span>
    </div>
  );
}

// ── Main modal ────────────────────────────────────────────────────────────────

interface Props {
  brief: SessionBrief;
  marketData: MarketSnapshot;
  onDismiss: () => void;
}

export function SessionBriefModal({ brief, marketData, onDismiss }: Props) {
  const { evn, marketHealth } = marketData;
  const { sectorOfTheDay, stockToWatch, macroBlockActive, macroBlockReasons } = brief;

  // Extract DXY and Gold rows from marketHealth
  const usdSection = marketHealth.find((s) => s.title.toLowerCase().includes("usd") || s.title.toLowerCase().includes("rate"));
  const metalsSection = marketHealth.find((s) => s.title.toLowerCase().includes("metal") || s.title.toLowerCase().includes("evn"));
  const dxyRow = usdSection?.rows?.find((r) => r.area === "DXY");
  const yieldsRow = usdSection?.rows?.find((r) => r.area.includes("Yield") || r.area.includes("10Y"));
  const goldRow = metalsSection?.rows?.find((r) => r.area.includes("Gold USD") || r.area.includes("XAUUSD"));
  const xauaudRow = metalsSection?.rows?.find((r) => r.area.includes("XAUAUD"));

  const bottomLine = synthesiseBottomLine(brief, evn);

  // AEST date for the header
  const displayDate = new Date(new Date().getTime() + 10 * 60 * 60 * 1000)
    .toLocaleDateString("en-AU", { weekday: "long", day: "numeric", month: "long", year: "numeric" });

  const handleDismiss = () => {
    dismissBriefForToday();
    onDismiss();
  };

  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm"
      onClick={handleDismiss}
    >
      <div
        className="relative w-full max-w-md bg-[hsl(222,47%,7%)] border border-border rounded-xl shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header bar */}
        <div className="flex items-center justify-between px-4 py-3 border-b border-border bg-[hsl(222,47%,9%)]">
          <div>
            <div className="flex items-center gap-2">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" className="text-primary shrink-0">
                <circle cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="1.5" fill="none" />
                <ellipse cx="12" cy="12" rx="4" ry="10" stroke="currentColor" strokeWidth="1.5" fill="none" />
                <ellipse cx="12" cy="12" rx="10" ry="4" stroke="currentColor" strokeWidth="1.5" fill="none" />
                <circle cx="12" cy="12" r="2" fill="currentColor" />
              </svg>
              <span className="text-[11px] font-mono font-bold tracking-widest text-foreground uppercase">
                Session Brief
              </span>
            </div>
            <p className="text-[10px] text-muted-foreground font-mono mt-0.5">{displayDate} · AEST</p>
          </div>
          <button
            onClick={handleDismiss}
            className="p-1 rounded hover:bg-muted/60 transition-colors text-muted-foreground hover:text-foreground"
            aria-label="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="px-4 py-3 max-h-[70vh] overflow-y-auto">
          {/* EVN Position */}
          <SectionHeader icon={<Zap className="w-3 h-3" />} title="EVN Position" />

          <div className="flex items-center gap-2 mb-1.5">
            <span className="text-[11px] text-muted-foreground font-mono">Trade state</span>
            <SignalBadge signal={evn.tradeState} />
            {macroBlockActive && (
              <span className="flex items-center gap-1 text-[10px] text-red-400 font-mono">
                <ShieldAlert className="w-3 h-3" /> macro blocked
              </span>
            )}
          </div>

          <ThesisBar score={evn.thesisHealthScore} />

          <p className="text-[11px] text-foreground/70 mt-1.5 leading-snug">
            {evn.stateRationale}
          </p>

          {macroBlockActive && macroBlockReasons.length > 0 && (
            <div className="mt-2 rounded border border-red-800/50 bg-red-900/10 px-2.5 py-1.5">
              {macroBlockReasons.map((r, i) => (
                <p key={i} className="text-[10px] text-red-300/80 font-mono leading-snug">· {r}</p>
              ))}
            </div>
          )}

          {/* Key Levels */}
          <SectionHeader icon={<TrendingUp className="w-3 h-3" />} title="Key Levels · Macro" />

          {goldRow && <Row label="Gold USD" value={goldRow.read} signal={goldRow.signal as Signal} />}
          {xauaudRow && <Row label="XAUAUD" value={xauaudRow.read} signal={xauaudRow.signal as Signal} />}
          {dxyRow && <Row label="DXY" value={dxyRow.read} signal={dxyRow.signal as Signal} />}
          {yieldsRow && <Row label="US 10Y" value={yieldsRow.read} signal={yieldsRow.signal as Signal} />}

          {/* Top Sector · Stock */}
          <SectionHeader icon={<User className="w-3 h-3" />} title="Focus · Today" />

          <Row
            label="Top sector"
            value={sectorOfTheDay.rationale}
            signal={sectorOfTheDay.signal as Signal}
          />
          <Row
            label="Stock watch"
            value={`${stockToWatch.symbol} — ${stockToWatch.rationale}`}
            signal={stockToWatch.signal as Signal}
          />

          {/* Bottom line */}
          <div className="mt-4 mb-1 rounded border border-primary/25 bg-primary/5 px-3 py-2.5">
            <p className="text-[10px] font-mono uppercase tracking-wider text-primary/60 mb-1">Bottom line</p>
            <p className="text-[12px] text-foreground/90 leading-snug font-medium">{bottomLine}</p>
          </div>
        </div>

        {/* Footer */}
        <div className="px-4 py-3 border-t border-border bg-[hsl(222,47%,9%)] flex items-center justify-between gap-3">
          <p className="text-[10px] text-muted-foreground/60 font-mono">
            Dismissed until tomorrow · click anywhere to close
          </p>
          <button
            onClick={handleDismiss}
            className="shrink-0 px-4 py-1.5 rounded-md bg-primary text-primary-foreground text-xs font-mono font-bold tracking-wider hover:bg-primary/90 transition-colors"
          >
            Begin Session
          </button>
        </div>
      </div>
    </div>
  );
}
