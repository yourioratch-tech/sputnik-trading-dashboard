import { useState } from "react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { TabMarketCommand } from "@/components/TabMarketCommand";
import { TabNewsRadar } from "@/components/TabNewsRadar";
import { TabSectorsStocks } from "@/components/TabSectorsStocks";
import { RefreshCw, ChevronDown, Printer } from "lucide-react";
import { useTriggerRefresh, getGetMarketDataQueryKey, getGetNewsQueryKey, getGetSessionBriefQueryKey } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";

const INTERVAL_OPTIONS = [
  { label: "Off", ms: 0 },
  { label: "5 min", ms: 5 * 60 * 1000 },
  { label: "15 min", ms: 15 * 60 * 1000 },
  { label: "30 min", ms: 30 * 60 * 1000 },
];

export default function Dashboard() {
  const [activeTab, setActiveTab] = useState("market-command");
  const [refreshInterval, setRefreshInterval] = useState(0);
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [isSpinning, setIsSpinning] = useState(false);
  
  const triggerRefresh = useTriggerRefresh();
  const queryClient = useQueryClient();

  const handleRefresh = async () => {
    setIsSpinning(true);
    try {
      await triggerRefresh.mutateAsync();
      queryClient.invalidateQueries({ queryKey: getGetMarketDataQueryKey() });
      queryClient.invalidateQueries({ queryKey: getGetNewsQueryKey() });
      queryClient.invalidateQueries({ queryKey: getGetSessionBriefQueryKey() });
    } finally {
      setTimeout(() => setIsSpinning(false), 600);
    }
  };

  return (
    <div className="min-h-screen bg-background text-foreground flex flex-col font-sans">
      <header className="sticky top-0 z-50 border-b border-border bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/60">
        <div className="flex h-14 items-center px-4 gap-4 justify-between max-w-[1600px] mx-auto w-full">
          <div className="flex items-center gap-2">
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg" className="text-primary">
              <path d="M12 2C6.48 2 2 6.48 2 12C2 17.52 6.48 22 12 22C17.52 22 22 17.52 22 12C22 6.48 17.52 2 12 2ZM12 20C7.59 20 4 16.41 4 12C4 7.59 7.59 4 12 4C16.41 4 20 7.59 20 12C20 16.41 16.41 20 12 20Z" fill="currentColor"/>
              <path d="M12 6C8.69 6 5.89 8.21 5.2 11.27C6.88 11.75 8.78 12 10.82 12C12.86 12 14.76 11.75 16.44 11.27C15.75 8.21 12.95 6 12 6Z" fill="currentColor"/>
              <path d="M12 18C15.31 18 18.11 15.79 18.8 12.73C17.12 12.25 15.22 12 13.18 12C11.14 12 9.24 12.25 7.56 12.73C8.25 15.79 11.05 18 12 18Z" fill="currentColor"/>
            </svg>
            <span className="font-mono font-bold tracking-widest text-lg">СПУТНИК</span>
          </div>
          
          <div className="flex-1 flex justify-center items-center">
            <span className="text-sm font-semibold tracking-widest text-muted-foreground mr-2">MARKET COMMAND</span>
          </div>
          
          <div className="flex items-center gap-3 print:hidden relative">
            <div className="flex items-center rounded-md border border-border overflow-hidden h-8 text-xs bg-muted/50">
              <button onClick={handleRefresh} disabled={triggerRefresh.isPending} className="flex items-center gap-1 px-3 h-full hover:bg-muted transition-colors disabled:opacity-50">
                <RefreshCw className={`w-3.5 h-3.5 ${isSpinning || triggerRefresh.isPending ? "animate-spin" : ""}`} />
                Refresh
              </button>
              <div className="w-px h-full bg-border" />
              <div className="relative">
                <button onClick={() => setDropdownOpen(!dropdownOpen)} className="flex items-center justify-center px-2 h-full hover:bg-muted transition-colors">
                  <span className="mr-1">{INTERVAL_OPTIONS.find(o => o.ms === refreshInterval)?.label || "Off"}</span>
                  <ChevronDown className="w-3.5 h-3.5" />
                </button>
                {dropdownOpen && (
                  <div className="absolute right-0 top-full mt-1 w-32 bg-popover border border-border rounded-md shadow-md overflow-hidden z-50">
                    {INTERVAL_OPTIONS.map(opt => (
                      <button
                        key={opt.label}
                        className="w-full text-left px-3 py-2 text-xs hover:bg-muted transition-colors"
                        onClick={() => {
                          setRefreshInterval(opt.ms);
                          setDropdownOpen(false);
                        }}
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
              className="flex items-center justify-center w-8 h-8 rounded-md border border-border bg-muted/50 hover:bg-muted transition-colors"
              aria-label="Export as PDF"
            >
              <Printer className="w-4 h-4" />
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 p-4 max-w-[1600px] mx-auto w-full">
        <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full space-y-4">
          <TabsList className="bg-muted/50 border border-border w-full justify-start h-10 px-1 print:hidden">
            <TabsTrigger value="market-command" className="data-[state=active]:bg-background font-mono text-xs uppercase tracking-wider">Market Command</TabsTrigger>
            <TabsTrigger value="news-radar" className="data-[state=active]:bg-background font-mono text-xs uppercase tracking-wider">News Radar</TabsTrigger>
            <TabsTrigger value="sectors-stocks" className="data-[state=active]:bg-background font-mono text-xs uppercase tracking-wider">Sectors & Stocks</TabsTrigger>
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
    </div>
  );
}
