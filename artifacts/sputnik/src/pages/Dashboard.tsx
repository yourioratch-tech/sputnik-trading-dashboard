import { useState } from "react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { TabMarketCommand } from "@/components/TabMarketCommand";
import { TabNewsRadar } from "@/components/TabNewsRadar";
import { TabSectorsStocks } from "@/components/TabSectorsStocks";
import { RefreshCw, ChevronDown, Printer } from "lucide-react";
import {
  useTriggerRefresh,
  getGetMarketDataQueryKey,
  getGetNewsQueryKey,
  getGetSessionBriefQueryKey,
  getGetWatchlistQueryKey,
  useGetMarketData,
  useGetSessionBrief,
} from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { SessionBriefModal, wasAlreadyDismissedToday } from "@/components/SessionBriefModal";

const INTERVAL_OPTIONS = [
  { label: "Off", ms: 0 },
  { label: "5 min", ms: 5 * 60 * 1000 },
  { label: "15 min", ms: 15 * 60 * 1000 },
  { label: "30 min", ms: 30 * 60 * 1000 },
];

function formatFetchedAt(iso: string | undefined): string {
  if (!iso) return "--";
  try {
    const d = new Date(iso);
    return d.toLocaleTimeString("en-AU", { hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false });
  } catch {
    return "--";
  }
}

export default function Dashboard() {
  const [activeTab, setActiveTab] = useState("market-command");
  const [refreshInterval, setRefreshInterval] = useState(0);
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [isSpinning, setIsSpinning] = useState(false);
  // Show brief on first load unless already dismissed today
  const [showBrief, setShowBrief] = useState(() => !wasAlreadyDismissedToday());

  const triggerRefresh = useTriggerRefresh();
  const queryClient = useQueryClient();

  // Pull fetchedAt from market data (as it's always the first to load)
  const marketQuery = useGetMarketData({ query: { queryKey: getGetMarketDataQueryKey(), refetchInterval: refreshInterval || false } });
  const fetchedAt = marketQuery.data?.fetchedAt;

  // Session brief — fetched once, used by the modal
  const sessionBriefQuery = useGetSessionBrief({ query: { queryKey: getGetSessionBriefQueryKey() } });

  const handleRefresh = async () => {
    setIsSpinning(true);
    try {
      await triggerRefresh.mutateAsync();
      // Invalidate all domain caches — backend already wiped them atomically
      await queryClient.invalidateQueries({ queryKey: getGetMarketDataQueryKey() });
      await queryClient.invalidateQueries({ queryKey: getGetNewsQueryKey() });
      await queryClient.invalidateQueries({ queryKey: getGetSessionBriefQueryKey() });
      // Watchlist rarely changes but invalidate so edits to watchlist.json surface immediately
      await queryClient.invalidateQueries({ queryKey: getGetWatchlistQueryKey() });
    } finally {
      setTimeout(() => setIsSpinning(false), 600);
    }
  };

  // Both datasets must be ready before showing the modal
  const briefReady = showBrief && !!marketQuery.data && !!sessionBriefQuery.data;

  return (
    <div className="min-h-screen bg-background text-foreground flex flex-col font-sans">
      <header className="sticky top-0 z-50 border-b border-border bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/60">
        <div className="flex h-14 items-center px-4 gap-4 justify-between max-w-[1600px] mx-auto w-full">
          {/* Left: logo */}
          <div className="flex items-center gap-2.5 shrink-0">
            <svg
              width="24" height="24" viewBox="0 0 24 24" fill="none"
              xmlns="http://www.w3.org/2000/svg"
              className="neon-glow-violet text-primary shrink-0"
            >
              {/* Satellite body */}
              <rect x="8.5" y="8.5" width="7" height="7" rx="1" stroke="currentColor" strokeWidth="1.5"/>
              {/* Left solar panel */}
              <rect x="1" y="10.25" width="5.5" height="3.5" rx="0.5" stroke="currentColor" strokeWidth="1.2"/>
              {/* Left strut */}
              <line x1="6.5" y1="12" x2="8.5" y2="12" stroke="currentColor" strokeWidth="1.2"/>
              {/* Right solar panel */}
              <rect x="17.5" y="10.25" width="5.5" height="3.5" rx="0.5" stroke="currentColor" strokeWidth="1.2"/>
              {/* Right strut */}
              <line x1="15.5" y1="12" x2="17.5" y2="12" stroke="currentColor" strokeWidth="1.2"/>
              {/* Antenna */}
              <line x1="12" y1="8.5" x2="12" y2="4" stroke="currentColor" strokeWidth="1.2"/>
              {/* Dish */}
              <circle cx="12" cy="3.5" r="1" fill="currentColor"/>
              {/* Signal arc */}
              <path d="M9.8 2.2 Q12 0.2 14.2 2.2" stroke="currentColor" strokeWidth="1" fill="none" strokeLinecap="round"/>
            </svg>
            <span className="font-mono font-bold tracking-widest text-base neon-text-violet">СПУТНИК</span>
          </div>

          {/* Centre: title + last refreshed */}
          <div className="flex-1 flex flex-col items-center justify-center min-w-0">
            <span className="text-[11px] font-bold tracking-widest text-muted-foreground uppercase">
              Market Command
            </span>
            {fetchedAt && (
              <span className="text-[10px] text-muted-foreground/60 font-mono">
                Last updated {formatFetchedAt(fetchedAt)}
              </span>
            )}
          </div>

          {/* Right: refresh controls + print */}
          <div className="flex items-center gap-3 print:hidden shrink-0 relative">
            <div className="flex items-center rounded-md border border-border overflow-hidden h-8 text-xs bg-muted/40">
              <button
                onClick={handleRefresh}
                disabled={triggerRefresh.isPending}
                className="flex items-center gap-1.5 px-3 h-full hover:bg-muted transition-colors disabled:opacity-50 text-foreground/80"
              >
                <RefreshCw className={`w-3 h-3 ${isSpinning || triggerRefresh.isPending ? "animate-spin" : ""}`} />
                Refresh
              </button>
              <div className="w-px h-full bg-border" />
              <div className="relative">
                <button
                  onClick={() => setDropdownOpen(o => !o)}
                  className="flex items-center justify-center px-2 h-full hover:bg-muted transition-colors text-foreground/70"
                >
                  <span className="mr-1 font-mono">{INTERVAL_OPTIONS.find(o => o.ms === refreshInterval)?.label ?? "Off"}</span>
                  <ChevronDown className="w-3 h-3" />
                </button>
                {dropdownOpen && (
                  <div className="absolute right-0 top-full mt-1 w-32 bg-popover border border-border rounded-md overflow-hidden z-50 shadow-lg">
                    {INTERVAL_OPTIONS.map(opt => (
                      <button
                        key={opt.label}
                        className={`w-full text-left px-3 py-2 text-xs hover:bg-muted transition-colors font-mono ${refreshInterval === opt.ms ? "text-primary" : ""}`}
                        onClick={() => { setRefreshInterval(opt.ms); setDropdownOpen(false); }}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>
            <button
              onClick={() => window.print()}
              className="flex items-center justify-center w-8 h-8 rounded-md border border-border bg-muted/40 hover:bg-muted transition-colors text-foreground/70"
              aria-label="Print / Export PDF"
            >
              <Printer className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 p-4 max-w-[1600px] mx-auto w-full">
        <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full space-y-4">
          <TabsList className="bg-muted/40 border border-border w-full justify-start h-9 px-1 print:hidden gap-0.5">
            <TabsTrigger value="market-command" className="data-[state=active]:bg-background font-mono text-[11px] uppercase tracking-wider">
              Market Command
            </TabsTrigger>
            <TabsTrigger value="news-radar" className="data-[state=active]:bg-background font-mono text-[11px] uppercase tracking-wider">
              News Radar
            </TabsTrigger>
            <TabsTrigger value="sectors-stocks" className="data-[state=active]:bg-background font-mono text-[11px] uppercase tracking-wider">
              Sectors & Stocks
            </TabsTrigger>
          </TabsList>

          <TabsContent value="market-command" className="m-0 border-none p-0 outline-none">
            <TabMarketCommand refreshInterval={refreshInterval} />
          </TabsContent>
          <TabsContent value="news-radar" className="m-0 border-none p-0 outline-none">
            <TabNewsRadar refreshInterval={refreshInterval} />
          </TabsContent>
          <TabsContent value="sectors-stocks" className="m-0 border-none p-0 outline-none">
            <TabSectorsStocks refreshInterval={refreshInterval} />
          </TabsContent>
        </Tabs>
      </main>

      {/* Session Brief modal — appears on first load of the day */}
      {briefReady && (
        <SessionBriefModal
          brief={sessionBriefQuery.data!}
          marketData={marketQuery.data!}
          onDismiss={() => setShowBrief(false)}
        />
      )}
    </div>
  );
}
