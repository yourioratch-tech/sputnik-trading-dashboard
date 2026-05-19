import { useRef, useState } from "react";
import {
  useGetMarketData,
  getGetMarketDataQueryKey,
  useGetTickerScore,
  getGetTickerScoreQueryKey,
  useGetTrades,
  getGetTradesQueryKey,
  useGetWatchlist,
  getGetWatchlistQueryKey,
} from "@workspace/api-client-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Progress } from "@/components/ui/progress";
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  ReferenceLine,
  ResponsiveContainer,
  CartesianGrid,
} from "recharts";

const FALLBACK_TICKERS = ["EVN.AX", "NST.AX", "BHP.AX", "RIO.AX", "FMG.AX", "WDS.AX", "LTR.AX"];
const STORAGE_KEY = "sputnik_selected_ticker";

function getInitialTicker(): string {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (stored) return stored;
  } catch { /* ignore */ }
  return "EVN.AX";
}

function fmtTime(epochSec: number): string {
  const d = new Date(epochSec * 1000);
  const h = (d.getUTCHours() + 10) % 24;
  const m = d.getUTCMinutes();
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

const SIG: Record<string, string> = {
  bullish: "hsl(270,90%,65%)",
  mixed:   "hsl(211,95%,65%)",
  watch:   "hsl(320,88%,65%)",
  bearish: "hsl(0,72%,54%)",
  neutral: "hsl(215,12%,42%)",
};

function sigColor(signal: string): string {
  return SIG[signal] ?? SIG.neutral;
}

function EvnIntradayChart({
  data,
  entryPrice,
  currentPrice,
}: {
  data: { time: number; close: number }[];
  entryPrice: number;
  currentPrice: number | null;
}) {
  if (!data || data.length < 2) {
    return (
      <div className="flex items-center justify-center h-[110px] text-[11px] text-muted-foreground">
        Intraday data unavailable — market may be closed
      </div>
    );
  }

  const closes = data.map((d) => d.close);
  const minClose = Math.min(...closes);
  const maxClose = Math.max(...closes);
  const pad = Math.max((maxClose - minClose) * 0.15, 0.02);
  const yMin = Math.max(0, +(minClose - pad).toFixed(3));
  const yMax = +(maxClose + pad).toFixed(3);

  const aboveEntry = currentPrice !== null && currentPrice >= entryPrice;
  const areaColor = aboveEntry ? SIG.bullish : SIG.bearish;

  const step = Math.max(1, Math.floor(data.length / 120));
  const thinned = data.filter((_, i) => i % step === 0 || i === data.length - 1);

  return (
    <ResponsiveContainer width="100%" height={110}>
      <AreaChart data={thinned} margin={{ top: 4, right: 4, left: 0, bottom: 0 }}>
        <defs>
          <linearGradient id="evnGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="10%" stopColor={areaColor} stopOpacity={0.30} />
            <stop offset="95%" stopColor={areaColor} stopOpacity={0.02} />
          </linearGradient>
        </defs>
        <CartesianGrid strokeDasharray="3 3" stroke="hsl(217,18%,10%)" vertical={false} />
        <XAxis
          dataKey="time"
          tickFormatter={fmtTime}
          tick={{ fill: "hsl(215,12%,38%)", fontSize: 9 }}
          tickLine={false}
          axisLine={false}
          interval="preserveStartEnd"
          minTickGap={40}
        />
        <YAxis
          domain={[yMin, yMax]}
          tick={{ fill: "hsl(215,12%,38%)", fontSize: 9 }}
          tickLine={false}
          axisLine={false}
          width={44}
          tickFormatter={(v) => `A$${v.toFixed(2)}`}
        />
        <Tooltip
          contentStyle={{
            background: "hsl(222,45%,5%)",
            border: "1px solid hsl(217,18%,12%)",
            borderRadius: 4,
            fontSize: 10,
            padding: "4px 8px",
            color: "hsl(210,18%,82%)",
          }}
          labelFormatter={(t) => fmtTime(t as number) + " AEST"}
          formatter={(v: number) => [`A$${v.toFixed(3)}`, "EVN.AX"]}
          cursor={{ stroke: "hsl(215,12%,32%)", strokeWidth: 1 }}
        />
        <ReferenceLine
          y={entryPrice}
          stroke="hsl(38,95%,56%)"
          strokeDasharray="4 3"
          strokeWidth={1.2}
          label={{
            value: `Entry $${entryPrice.toFixed(2)}`,
            position: "insideTopRight",
            fill: "hsl(38,95%,56%)",
            fontSize: 9,
            dy: -4,
          }}
        />
        <Area
          type="monotone"
          dataKey="close"
          stroke={areaColor}
          strokeWidth={1.5}
          fill="url(#evnGrad)"
          dot={false}
          isAnimationActive={false}
        />
      </AreaChart>
    </ResponsiveContainer>
  );
}

export function TabMarketCommand({ refreshInterval }: { refreshInterval: number }) {
  const [selectedTicker, setSelectedTicker] = useState<string>(getInitialTicker);
  const tradeBlockRef = useRef<HTMLDivElement>(null);

  const marketQuery = useGetMarketData({
    query: { queryKey: getGetMarketDataQueryKey(), refetchInterval: refreshInterval || false },
  });
  const tradesQuery = useGetTrades({
    query: { queryKey: getGetTradesQueryKey(), staleTime: 60_000 },
  });
  const watchlistQuery = useGetWatchlist({
    query: { queryKey: getGetWatchlistQueryKey(), staleTime: 5 * 60_000 },
  });

  // Resolve selected ticker against watchlist before passing to /score
  const scoreableTickers: string[] =
    watchlistQuery.data?.quotes
      .filter((q) => q.scoreable)
      .map((q) => q.symbol) ?? FALLBACK_TICKERS;

  const resolvedSelected = scoreableTickers.includes(selectedTicker)
    ? selectedTicker
    : scoreableTickers[0] ?? "EVN.AX";

  const scoreQuery = useGetTickerScore(
    { ticker: resolvedSelected },
    {
      query: {
        queryKey: [...getGetTickerScoreQueryKey({ ticker: resolvedSelected }), resolvedSelected],
        refetchInterval: refreshInterval || false,
      },
    }
  );

  const loading = marketQuery.isLoading || marketQuery.isFetching;
  const scoreLoading = scoreQuery.isLoading || scoreQuery.isFetching;
  const data = marketQuery.data;
  const score = scoreQuery.data;

  const activeTrade =
    tradesQuery.data?.trades.find((t) => t.symbol === resolvedSelected && t.active) ?? null;
  const hasTrade = activeTrade !== null;

  const handleTickerChange = (ticker: string) => {
    setSelectedTicker(ticker);
    try { localStorage.setItem(STORAGE_KEY, ticker); } catch { /* ignore */ }
  };

  const tradeState = score?.tradeState ?? data?.evn?.tradeState;
  const stateRationale = score?.stateRationale ?? data?.evn?.stateRationale;
  const thesisScore = score?.thesisHealthScore ?? data?.evn?.thesisHealthScore;
  const currentPrice = score?.price ?? (resolvedSelected === "EVN.AX" ? data?.evn?.price : null);
  const changePct = score?.changePct ?? null;
  const isEVN = resolvedSelected === "EVN.AX";
  const tickerLabel = resolvedSelected.replace(".AX", "");

  const entryPrice = activeTrade?.entry_price ?? null;
  const positionSize = activeTrade?.position_size ?? null;
  const tradePnl =
    hasTrade && currentPrice != null && entryPrice != null && positionSize != null
      ? (currentPrice - entryPrice) * positionSize
      : null;

  const tradeStateBadgeClass =
    tradeState === "aligned"
      ? "bg-[hsl(270,90%,65%)]/15 text-[hsl(270,90%,65%)] border border-[hsl(270,90%,65%)]/30"
      : tradeState === "mixed"
      ? "bg-[hsl(211,95%,65%)]/15 text-[hsl(211,95%,65%)] border border-[hsl(211,95%,65%)]/30"
      : "bg-[hsl(0,72%,54%)]/15 text-[hsl(0,72%,54%)] border border-[hsl(0,72%,54%)]/30";

  return (
    <div className="space-y-4">
      {/* Trade Block */}
      <Card ref={tradeBlockRef} className="border-border bg-card/50">
        <CardContent className="p-6">
          {loading && !data ? (
            <div className="space-y-4">
              <Skeleton className="h-6 w-48" />
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                {[...Array(4)].map((_, i) => <Skeleton key={i} className="h-16 w-full" />)}
              </div>
              <Skeleton className="h-[110px] w-full" />
            </div>
          ) : data ? (
            <div>
              {/* Header row */}
              <div className="flex items-start justify-between mb-4 gap-4">
                <div>
                  <div className="flex items-center gap-3 flex-wrap">
                    <h2 className="text-xl font-bold font-mono tracking-tight">
                      {tickerLabel} {isEVN ? "POSITION" : "TAPE SIGNAL"}
                    </h2>
                  </div>
                  <p className="text-xs text-muted-foreground mt-1">
                    {isEVN ? "Primary Trade Block" : "Secondary Ticker — macro weights unchanged"}
                  </p>
                </div>
                <div className="text-right shrink-0">
                  <div className={`inline-flex items-center px-2.5 py-0.5 rounded text-xs font-semibold uppercase tracking-wider ${tradeStateBadgeClass}`}>
                    {scoreLoading ? "…" : (tradeState ?? "—")}
                  </div>
                  <p className="text-xs italic text-muted-foreground mt-1.5 max-w-[280px]">
                    {scoreLoading ? "" : (stateRationale ?? "")}
                  </p>
                </div>
              </div>

              {/* Ticker pill selector — driven by watchlist */}
              <div className="flex flex-wrap gap-1.5 mb-5">
                {watchlistQuery.isLoading
                  ? FALLBACK_TICKERS.map((_, i) => <Skeleton key={i} className="h-7 w-12 rounded" />)
                  : scoreableTickers.map((t) => (
                    <button
                      key={t}
                      onClick={() => handleTickerChange(t)}
                      className={`px-2.5 py-1 rounded text-[11px] font-mono font-semibold tracking-wider transition-colors border ${
                        resolvedSelected === t
                          ? "bg-primary text-primary-foreground border-primary shadow-[0_0_8px_hsl(270,90%,65%,0.35)]"
                          : "bg-background/50 text-muted-foreground border-border/60 hover:border-primary/50 hover:text-foreground"
                      }`}
                    >
                      {t.replace(".AX", "")}
                    </button>
                  ))}
              </div>

              {/* Stats grid */}
              <div className={`grid gap-4 ${hasTrade ? "grid-cols-2 lg:grid-cols-5" : "grid-cols-2 lg:grid-cols-3"}`}>
                <div className="p-3 bg-background/50 rounded-md border border-border/50">
                  <div className="text-[10px] uppercase text-muted-foreground mb-1">Current Price</div>
                  <div className="font-mono text-lg">
                    {currentPrice != null ? `$${currentPrice.toFixed(2)}` : "—"}
                  </div>
                  {changePct != null && (
                    <div
                      className="text-[10px] font-mono mt-0.5"
                      style={{ color: changePct >= 0 ? SIG.bullish : SIG.bearish }}
                    >
                      {changePct > 0 ? "+" : ""}{changePct.toFixed(2)}%
                    </div>
                  )}
                </div>

                {hasTrade && entryPrice != null && positionSize != null && (
                  <>
                    <div className="p-3 bg-background/50 rounded-md border border-border/50">
                      <div className="text-[10px] uppercase text-muted-foreground mb-1">Entry Price</div>
                      <div className="font-mono text-lg">${entryPrice.toFixed(2)}</div>
                    </div>
                    <div className="p-3 bg-background/50 rounded-md border border-border/50">
                      <div className="text-[10px] uppercase text-muted-foreground mb-1">Position Size</div>
                      <div className="font-mono text-lg">{positionSize.toLocaleString()}</div>
                    </div>
                    <div className="p-3 bg-background/50 rounded-md border border-border/50">
                      <div className="text-[10px] uppercase text-muted-foreground mb-1">Est P/L</div>
                      <div
                        className="font-mono text-lg"
                        style={{ color: tradePnl != null && tradePnl >= 0 ? SIG.bullish : SIG.bearish }}
                      >
                        {tradePnl != null
                          ? `$${tradePnl.toLocaleString(undefined, { minimumFractionDigits: 0, maximumFractionDigits: 0 })}`
                          : "—"}
                      </div>
                    </div>
                  </>
                )}

                <div className="p-3 bg-background/50 rounded-md border border-border/50">
                  <div className="flex justify-between items-center mb-1">
                    <div className="text-[10px] uppercase text-muted-foreground">Thesis Health</div>
                    <div className="text-xs font-mono">{scoreLoading ? "…" : `${thesisScore ?? "—"}/100`}</div>
                  </div>
                  <Progress value={thesisScore ?? 0} className="h-1.5 mt-2 bg-muted" />
                </div>
              </div>

              {/* Intraday chart — EVN only */}
              {isEVN && (
                <div className="mt-4 border border-border/40 rounded-md bg-background/30 px-2 pt-3 pb-1">
                  <div className="text-[9px] uppercase tracking-widest text-muted-foreground mb-1 px-1">
                    EVN.AX Intraday · 1m · AEST
                  </div>
                  <EvnIntradayChart
                    data={data.intradayChart ?? []}
                    entryPrice={entryPrice ?? 0}
                    currentPrice={currentPrice ?? null}
                  />
                </div>
              )}

              {/* Signal components row */}
              {score?.components && !scoreLoading && (
                <div className="mt-4 flex flex-wrap gap-2">
                  {Object.entries(score.components).map(([key, comp]) => (
                    <div
                      key={key}
                      className="flex items-center gap-1.5 px-2 py-1 rounded bg-background/40 border border-border/40"
                    >
                      <div
                        className="w-1.5 h-1.5 rounded-full shrink-0"
                        style={{ background: sigColor(comp.signal) }}
                      />
                      <span
                        className="text-[10px] font-mono"
                        style={{ color: sigColor(comp.signal) }}
                      >
                        {comp.label}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ) : null}
        </CardContent>
      </Card>

      {/* Market Health Panels */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        {loading && !data ? (
          [...Array(4)].map((_, i) => (
            <Card key={i} className="border-border">
              <CardHeader className="p-4 pb-2"><Skeleton className="h-5 w-24" /></CardHeader>
              <CardContent className="p-4 pt-0">
                <div className="space-y-3 mt-4">
                  {[...Array(3)].map((_, j) => <Skeleton key={j} className="h-8 w-full" />)}
                </div>
              </CardContent>
            </Card>
          ))
        ) : data ? (
          data.marketHealth.map((section, idx) => (
            <Card key={idx} className="border-border bg-card/50">
              <CardHeader className="p-3 pb-2 border-b border-border/50">
                <CardTitle className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                  {section.title.replace(/\bEVN\b/, tickerLabel)}
                </CardTitle>
              </CardHeader>
              <CardContent className="p-0">
                <div className="divide-y divide-border/50">
                  {section.rows.map((row, rIdx) => (
                    <div key={rIdx} className="p-3 flex items-start gap-3 hover:bg-muted/20 transition-colors">
                      <div
                        className="w-2.5 h-2.5 rounded-full mt-0.5 shrink-0"
                        style={{ background: sigColor(row.signal) }}
                      />
                      <div>
                        <div className="text-xs font-semibold mb-0.5">{row.area}</div>
                        <div className="text-[11px] text-muted-foreground leading-relaxed">{row.read}</div>
                      </div>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          ))
        ) : null}
      </div>

      {/* Live Quotes Grid */}
      <Card className="border-border bg-card/50">
        <CardHeader className="p-4 pb-2 border-b border-border/50">
          <CardTitle className="text-xs font-bold uppercase tracking-wider text-muted-foreground">LIVE QUOTES</CardTitle>
        </CardHeader>
        <CardContent className="p-4">
          {loading && !data ? (
            <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-6 lg:grid-cols-8 gap-2">
              {[...Array(16)].map((_, i) => <Skeleton key={i} className="h-16 w-full" />)}
            </div>
          ) : data ? (
            <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-6 lg:grid-cols-8 gap-2">
              {data.quotes.map((quote, idx) => {
                const sym = quote.symbol;
                const isSelected = sym === resolvedSelected || sym === resolvedSelected.replace(".AX", "");
                const resolvedTicker = scoreableTickers.includes(sym)
                  ? sym
                  : scoreableTickers.includes(sym + ".AX")
                  ? sym + ".AX"
                  : null;
                const isClickable = resolvedTicker !== null && !isSelected;
                return (
                  <div
                    key={idx}
                    onClick={
                      isClickable
                        ? () => {
                            handleTickerChange(resolvedTicker!);
                            tradeBlockRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
                          }
                        : undefined
                    }
                    className={`relative overflow-hidden p-2 border rounded transition-colors ${
                      isClickable ? "cursor-pointer" : ""
                    } ${
                      isSelected
                        ? "border-primary bg-primary/10 shadow-[inset_0_0_0_1px_hsl(270,90%,65%,0.12)]"
                        : isClickable
                        ? "border-border/50 bg-background/50 hover:bg-muted/30 hover:border-primary/40 hover:ring-1 hover:ring-primary/20"
                        : "border-border/50 bg-background/50"
                    }`}
                  >
                    {isSelected && (
                      <div className="absolute inset-x-0 top-0 h-[2px] bg-primary rounded-t" />
                    )}
                    <div className="flex justify-between items-center mb-1">
                      <span className={`text-[10px] font-bold tracking-wider ${isSelected ? "text-primary" : "text-muted-foreground"}`}>
                        {sym}
                      </span>
                      <div
                        className="w-1.5 h-1.5 rounded-full"
                        style={{ background: sigColor(quote.signal) }}
                      />
                    </div>
                    <div className={`font-mono text-sm ${isSelected ? "font-bold text-foreground" : ""}`}>
                      {quote.price
                        ? quote.price.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 4 })
                        : "—"}
                    </div>
                    <div
                      className="text-[10px] font-mono mt-0.5"
                      style={{
                        color:
                          quote.changePct && quote.changePct >= 0
                            ? SIG.bullish
                            : quote.changePct && quote.changePct < 0
                            ? SIG.bearish
                            : "hsl(215,12%,40%)",
                      }}
                    >
                      {quote.changePct
                        ? `${quote.changePct > 0 ? "+" : ""}${quote.changePct.toFixed(2)}%`
                        : "—"}
                    </div>
                  </div>
                );
              })}
            </div>
          ) : null}
        </CardContent>
      </Card>
    </div>
  );
}
