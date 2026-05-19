import { useGetSessionBrief, getGetSessionBriefQueryKey } from "@workspace/api-client-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { TradingViewWidget } from "./TradingViewWidget";

function SignalDot({ signal, size = "sm" }: { signal: string; size?: "sm" | "md" }) {
  const colorMap: Record<string, string> = {
    bullish: "bg-[hsl(152,80%,46%)]",
    watch: "bg-[hsl(38,80%,62%)]",
    mixed: "bg-[hsl(38,95%,56%)]",
    bearish: "bg-[hsl(0,72%,54%)]",
    neutral: "bg-[hsl(215,12%,52%)]",
  };
  const sz = size === "md" ? "w-3 h-3" : "w-2 h-2";
  return <div className={`${sz} rounded-full shrink-0 ${colorMap[signal] ?? colorMap.neutral}`} />;
}

function SignalText({ signal }: { signal: string }) {
  const colorMap: Record<string, string> = {
    bullish: "text-[hsl(152,80%,46%)]",
    watch: "text-[hsl(38,80%,62%)]",
    mixed: "text-[hsl(38,95%,56%)]",
    bearish: "text-[hsl(0,72%,54%)]",
    neutral: "text-muted-foreground",
  };
  return (
    <span className={`text-[10px] uppercase font-bold tracking-widest ${colorMap[signal] ?? "text-muted-foreground"}`}>
      {signal}
    </span>
  );
}

function PctBar({ pct }: { pct: number | null }) {
  if (pct === null) return <span className="text-muted-foreground font-mono text-[11px]">--</span>;
  const isPositive = pct >= 0;
  return (
    <span
      className={`font-mono text-[11px] ${isPositive ? "text-[hsl(152,80%,46%)]" : "text-[hsl(0,72%,54%)]"}`}
    >
      {isPositive ? "+" : ""}{pct.toFixed(2)}%
    </span>
  );
}

export function TabSectorsStocks({ refreshInterval }: { refreshInterval: number }) {
  const query = useGetSessionBrief({
    query: { queryKey: getGetSessionBriefQueryKey(), refetchInterval: refreshInterval || false },
  });
  const loading = query.isLoading;
  const data = query.data;

  if (loading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-20 w-full" />
        <Skeleton className="h-12 w-full" />
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <Skeleton className="h-32 w-full" />
          <Skeleton className="h-32 w-full" />
        </div>
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  if (!data) return null;

  return (
    <div className="space-y-4">
      {/* Macro Block Alert */}
      {data.macroBlockActive && (
        <div className="flex items-start gap-3 border border-[hsl(0,72%,48%)]/40 bg-[hsl(0,72%,48%)]/10 rounded-md p-4">
          <div className="w-1 self-stretch rounded-full bg-[hsl(0,72%,54%)] shrink-0" />
          <div>
            <div className="text-sm font-bold text-[hsl(0,72%,60%)] mb-1 uppercase tracking-wider">
              Macro Block Active
            </div>
            <div className="text-[11px] text-muted-foreground leading-relaxed">
              High-risk conditions detected — do not enter new positions
            </div>
            {data.macroBlockReasons?.length > 0 && (
              <ul className="mt-2 space-y-1">
                {data.macroBlockReasons.map((r: string, i: number) => (
                  <li key={i} className="flex items-center gap-2 text-[11px] text-foreground/80">
                    <span className="w-1.5 h-1.5 rounded-full bg-[hsl(0,72%,54%)] shrink-0" />
                    {r}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}

      {/* Indices Snapshot */}
      {data.indices?.length > 0 && (
        <div className="grid grid-cols-3 md:grid-cols-6 gap-2">
          {data.indices.map((idx: any, i: number) => (
            <div
              key={i}
              className="p-2.5 border border-border/60 bg-card/50 rounded-md hover:bg-muted/20 transition-colors"
            >
              <div className="flex items-center gap-1.5 mb-1">
                <SignalDot signal={idx.signal} />
                <span className="text-[9px] font-bold uppercase tracking-widest text-muted-foreground truncate">
                  {idx.label?.split("/")[0]?.trim() ?? idx.symbol}
                </span>
              </div>
              <div className="font-mono text-sm">
                {idx.price !== null ? idx.price.toLocaleString(undefined, { maximumFractionDigits: 2 }) : "--"}
              </div>
              <PctBar pct={idx.changePct} />
            </div>
          ))}
        </div>
      )}

      {/* Sector of Day + Stock to Watch */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {data.sectorOfTheDay && (
          <Card className="border-border bg-card/50">
            <CardHeader className="p-3 pb-1 border-b border-border/50">
              <div className="text-[9px] uppercase font-bold tracking-widest text-muted-foreground">
                Sector of the Day
              </div>
            </CardHeader>
            <CardContent className="p-3">
              <div className="flex items-center gap-2 mb-2">
                <SignalDot signal={data.sectorOfTheDay.signal} size="md" />
                <span className="font-bold text-base">{data.sectorOfTheDay.sector}</span>
                <SignalText signal={data.sectorOfTheDay.signal} />
              </div>
              <p className="text-[12px] text-muted-foreground leading-relaxed">
                {data.sectorOfTheDay.rationale}
              </p>
            </CardContent>
          </Card>
        )}
        {data.stockToWatch && (
          <Card className="border-border bg-card/50">
            <CardHeader className="p-3 pb-1 border-b border-border/50">
              <div className="text-[9px] uppercase font-bold tracking-widest text-muted-foreground">
                Stock to Watch
              </div>
            </CardHeader>
            <CardContent className="p-3">
              <div className="flex items-center gap-2 mb-2">
                <SignalDot signal={data.stockToWatch.signal} size="md" />
                <span className="font-mono font-bold text-base">{data.stockToWatch.symbol}</span>
                <span className="text-sm text-muted-foreground">{data.stockToWatch.name}</span>
                <SignalText signal={data.stockToWatch.signal} />
              </div>
              <p className="text-[12px] text-muted-foreground leading-relaxed">
                {data.stockToWatch.rationale}
              </p>
            </CardContent>
          </Card>
        )}
      </div>

      {/* Sector Rankings */}
      {data.sectorRankings?.length > 0 && (
        <Card className="border-border bg-card/50">
          <CardHeader className="p-3 pb-2 border-b border-border/50">
            <CardTitle className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground">
              Sector Rankings
            </CardTitle>
          </CardHeader>
          <CardContent className="p-0">
            <div className="divide-y divide-border/40">
              {data.sectorRankings.map((row: any, idx: number) => (
                <div
                  key={idx}
                  className="flex items-center gap-3 px-3 py-2.5 hover:bg-muted/20 transition-colors"
                >
                  <span className="font-mono text-[11px] text-muted-foreground w-5 text-right shrink-0">
                    {String(row.rank).padStart(2, "0")}
                  </span>
                  <SignalDot signal={row.signal} />
                  <span className="text-xs font-semibold flex-1 min-w-0">{row.sector}</span>
                  <PctBar pct={row.changePct} />
                  <SignalText signal={row.signal} />
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Stock Candidates */}
      {data.stockCandidates?.length > 0 && (
        <div>
          <div className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground mb-2 px-0.5">
            Stock Candidates
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
            {data.stockCandidates.map((stock: any, idx: number) => (
              <Card key={idx} className="border-border bg-card/50 hover:bg-muted/10 transition-colors">
                <CardContent className="p-3">
                  <div className="flex items-center justify-between mb-1.5">
                    <div className="flex items-center gap-2">
                      <SignalDot signal={stock.signal} />
                      <span className="font-mono font-bold text-sm">{stock.symbol}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      {stock.rvol !== null && (
                        <span className="text-[9px] text-muted-foreground font-mono">
                          R{stock.rvol.toFixed(1)}x
                        </span>
                      )}
                      <span
                        className={`text-[9px] px-1.5 py-0.5 rounded font-bold uppercase ${
                          stock.liquidityTier === "Tier 1"
                            ? "bg-[hsl(152,80%,46%)]/15 text-[hsl(152,80%,46%)]"
                            : stock.liquidityTier === "Tier 2"
                            ? "bg-[hsl(38,95%,56%)]/15 text-[hsl(38,95%,56%)]"
                            : "bg-muted text-muted-foreground"
                        }`}
                      >
                        {stock.liquidityTier}
                      </span>
                    </div>
                  </div>
                  <div className="text-[11px] text-muted-foreground mb-1.5">{stock.name}</div>
                  <div className="flex items-center justify-between mb-1.5">
                    <span className="font-mono text-xs">
                      {stock.price !== null
                        ? `$${stock.price.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 3 })}`
                        : "--"}
                    </span>
                    <PctBar pct={stock.changePct} />
                  </div>
                  <p className="text-[10px] text-muted-foreground leading-snug">{stock.read}</p>
                </CardContent>
              </Card>
            ))}
          </div>
        </div>
      )}

      {/* TradingView Widgets */}
      {/* Row 1: ASX Heatmap + Global Indices Heatmap */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Card className="border-border bg-card/50">
          <CardHeader className="p-3 pb-2 border-b border-border/50">
            <CardTitle className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground">
              ASX Heatmap
            </CardTitle>
          </CardHeader>
          <CardContent className="p-0">
            <TradingViewWidget
              type="heatmap"
              config={{
                exchanges: ["ASX"],
                dataSource: "AllAUS",
                grouping: "sector",
                blockSize: "market_cap_basic",
                blockColor: "change",
                locale: "en",
                colorTheme: "dark",
                hasTopBar: false,
                isDataSetEnabled: false,
                isZoomEnabled: true,
                hasSymbolTooltip: true,
              }}
              height={380}
            />
          </CardContent>
        </Card>

        <Card className="border-border bg-card/50">
          <CardHeader className="p-3 pb-2 border-b border-border/50">
            <CardTitle className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground">
              Global Indices Heatmap
            </CardTitle>
          </CardHeader>
          <CardContent className="p-0">
            <TradingViewWidget
              type="heatmap"
              config={{
                exchanges: [],
                dataSource: "SPX500",
                grouping: "sector",
                blockSize: "market_cap_basic",
                blockColor: "change",
                locale: "en",
                colorTheme: "dark",
                hasTopBar: false,
                isDataSetEnabled: false,
                isZoomEnabled: true,
                hasSymbolTooltip: true,
              }}
              height={380}
            />
          </CardContent>
        </Card>
      </div>

      {/* Row 2: Economic Calendar + News Feed */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Card className="border-border bg-card/50">
          <CardHeader className="p-3 pb-2 border-b border-border/50">
            <CardTitle className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground">
              Economic Calendar
            </CardTitle>
          </CardHeader>
          <CardContent className="p-0">
            <TradingViewWidget
              type="events"
              config={{
                colorTheme: "dark",
                isTransparent: true,
                width: "100%",
                height: 380,
                locale: "en",
                importanceFilter: "0,1",
                countryFilter: "us,au,cn,eu,gb,jp",
              }}
              height={380}
            />
          </CardContent>
        </Card>

        <Card className="border-border bg-card/50">
          <CardHeader className="p-3 pb-2 border-b border-border/50">
            <CardTitle className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground">
              Metals &amp; Resources News
            </CardTitle>
          </CardHeader>
          <CardContent className="p-0">
            <TradingViewWidget
              type="timeline"
              config={{
                feedMode: "symbol",
                symbol: "NASDAQ:GDX",
                colorTheme: "dark",
                isTransparent: true,
                displayMode: "compact",
                width: "100%",
                height: 380,
                locale: "en",
              }}
              height={380}
            />
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
