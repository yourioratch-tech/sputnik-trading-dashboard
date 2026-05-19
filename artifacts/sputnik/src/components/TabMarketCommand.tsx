import { useGetMarketData, getGetMarketDataQueryKey } from "@workspace/api-client-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Progress } from "@/components/ui/progress";

export function TabMarketCommand({ refreshInterval }: { refreshInterval: number }) {
  const query = useGetMarketData({ query: { queryKey: getGetMarketDataQueryKey(), refetchInterval: refreshInterval || false } });
  const loading = query.isLoading || query.isFetching;
  const data = query.data;

  const getSignalColor = (signal: string) => {
    switch (signal) {
      case "bullish": return "bg-[hsl(152,80%,46%)]";
      case "bearish": return "bg-[hsl(0,72%,54%)]";
      case "mixed": return "bg-[hsl(38,95%,56%)]";
      case "watch": return "bg-[hsl(38,80%,62%)]";
      default: return "bg-[hsl(215,12%,52%)]";
    }
  };

  const getSignalTextColor = (signal: string) => {
    switch (signal) {
      case "bullish": return "text-[hsl(152,80%,46%)]";
      case "bearish": return "text-[hsl(0,72%,54%)]";
      case "mixed": return "text-[hsl(38,95%,56%)]";
      case "watch": return "text-[hsl(38,80%,62%)]";
      default: return "text-[hsl(215,12%,52%)]";
    }
  };

  return (
    <div className="space-y-4">
      {/* EVN Trade Block */}
      <Card className="border-border bg-card/50">
        <CardContent className="p-6">
          {loading && !data ? (
            <div className="space-y-4">
              <Skeleton className="h-6 w-48" />
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                <Skeleton className="h-16 w-full" />
                <Skeleton className="h-16 w-full" />
                <Skeleton className="h-16 w-full" />
                <Skeleton className="h-16 w-full" />
              </div>
            </div>
          ) : data ? (
            <div>
              <div className="flex items-center justify-between mb-4">
                <div>
                  <h2 className="text-xl font-bold font-mono tracking-tight">{data.evn.symbol} POSITION</h2>
                  <p className="text-xs text-muted-foreground mt-1">Primary Trade Block</p>
                </div>
                <div className="text-right">
                  <div className={`inline-flex items-center px-2.5 py-0.5 rounded text-xs font-semibold uppercase tracking-wider ${
                    data.evn.tradeState === 'aligned' ? 'bg-[hsl(152,80%,46%)]/20 text-[hsl(152,80%,46%)] border border-[hsl(152,80%,46%)]/30' :
                    data.evn.tradeState === 'mixed' ? 'bg-[hsl(38,95%,56%)]/20 text-[hsl(38,95%,56%)] border border-[hsl(38,95%,56%)]/30' :
                    'bg-[hsl(0,72%,54%)]/20 text-[hsl(0,72%,54%)] border border-[hsl(0,72%,54%)]/30'
                  }`}>
                    {data.evn.tradeState}
                  </div>
                  <p className="text-xs italic text-muted-foreground mt-1.5">{data.evn.stateRationale}</p>
                </div>
              </div>
              
              <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
                <div className="p-3 bg-background/50 rounded-md border border-border/50">
                  <div className="text-[10px] uppercase text-muted-foreground mb-1">Current Price</div>
                  <div className="font-mono text-lg">${data.evn.price?.toFixed(2) || '--'}</div>
                </div>
                <div className="p-3 bg-background/50 rounded-md border border-border/50">
                  <div className="text-[10px] uppercase text-muted-foreground mb-1">Entry Price</div>
                  <div className="font-mono text-lg">${data.evn.entryPrice.toFixed(2)}</div>
                </div>
                <div className="p-3 bg-background/50 rounded-md border border-border/50">
                  <div className="text-[10px] uppercase text-muted-foreground mb-1">Position Size</div>
                  <div className="font-mono text-lg">{data.evn.positionSize.toLocaleString()}</div>
                </div>
                <div className="p-3 bg-background/50 rounded-md border border-border/50">
                  <div className="text-[10px] uppercase text-muted-foreground mb-1">Est P/L</div>
                  <div className={`font-mono text-lg ${data.evn.estimatedPnl && data.evn.estimatedPnl >= 0 ? 'text-[hsl(152,80%,46%)]' : 'text-[hsl(0,72%,54%)]'}`}>
                    ${data.evn.estimatedPnl?.toLocaleString() || '--'}
                  </div>
                </div>
                <div className="p-3 bg-background/50 rounded-md border border-border/50">
                  <div className="flex justify-between items-center mb-1">
                    <div className="text-[10px] uppercase text-muted-foreground">Thesis Health</div>
                    <div className="text-xs font-mono">{data.evn.thesisHealthScore}/100</div>
                  </div>
                  <Progress value={data.evn.thesisHealthScore} className="h-1.5 mt-2 bg-muted" />
                </div>
              </div>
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
                <CardTitle className="text-xs font-bold uppercase tracking-wider text-muted-foreground">{section.title}</CardTitle>
              </CardHeader>
              <CardContent className="p-0">
                <div className="divide-y divide-border/50">
                  {section.rows.map((row, rIdx) => (
                    <div key={rIdx} className="p-3 flex items-start gap-3 hover:bg-muted/20 transition-colors">
                      <div className={`w-2.5 h-2.5 rounded-full mt-0.5 shrink-0 ${getSignalColor(row.signal)}`} />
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

      {/* Quotes Grid */}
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
              {data.quotes.map((quote, idx) => (
                <div key={idx} className="p-2 border border-border/50 bg-background/50 rounded hover:bg-muted/30 transition-colors">
                  <div className="flex justify-between items-center mb-1">
                    <span className="text-[10px] font-bold text-muted-foreground tracking-wider">{quote.symbol}</span>
                    <div className={`w-1.5 h-1.5 rounded-full ${getSignalColor(quote.signal)}`} />
                  </div>
                  <div className="font-mono text-sm">{quote.price ? quote.price.toLocaleString(undefined, {minimumFractionDigits: 2, maximumFractionDigits: 4}) : '--'}</div>
                  <div className={`text-[10px] font-mono mt-0.5 ${quote.changePct && quote.changePct >= 0 ? 'text-[hsl(152,80%,46%)]' : quote.changePct && quote.changePct < 0 ? 'text-[hsl(0,72%,54%)]' : 'text-muted-foreground'}`}>
                    {quote.changePct ? `${quote.changePct > 0 ? '+' : ''}${quote.changePct.toFixed(2)}%` : '--'}
                  </div>
                </div>
              ))}
            </div>
          ) : null}
        </CardContent>
      </Card>
    </div>
  );
}
