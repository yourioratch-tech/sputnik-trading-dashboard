import { useGetNews, getGetNewsQueryKey } from "@workspace/api-client-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { useRef, useEffect } from "react";

function SignalDot({ signal }: { signal: string }) {
  const colorMap: Record<string, string> = {
    bullish: "bg-[hsl(152,80%,46%)]",
    watch: "bg-[hsl(38,80%,62%)]",
    mixed: "bg-[hsl(38,95%,56%)]",
    bearish: "bg-[hsl(0,72%,54%)]",
    neutral: "bg-[hsl(215,12%,52%)]",
  };
  return (
    <div
      className={`w-2 h-2 rounded-full shrink-0 mt-1 ${colorMap[signal] ?? colorMap.neutral}`}
    />
  );
}

function NewsTape({ headlines }: { headlines: string[] }) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    let pos = 0;
    let raf: number;
    const speed = 0.5;
    const loop = () => {
      pos += speed;
      if (pos > el.scrollWidth / 2) pos = 0;
      el.style.transform = `translateX(-${pos}px)`;
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [headlines]);

  const doubled = [...headlines, ...headlines];

  return (
    <div className="overflow-hidden border-y border-border/60 bg-muted/30 h-8 flex items-center">
      <div ref={ref} className="flex gap-8 whitespace-nowrap will-change-transform">
        {doubled.map((h, i) => (
          <span key={i} className="text-[11px] text-muted-foreground font-mono">
            <span className="text-primary mr-2">●</span>
            {h}
          </span>
        ))}
      </div>
    </div>
  );
}

export function TabNewsRadar({ refreshInterval }: { refreshInterval: number }) {
  const query = useGetNews({
    query: { queryKey: getGetNewsQueryKey(), refetchInterval: refreshInterval || false },
  });
  const loading = query.isLoading;
  const data = query.data;

  if (loading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-8 w-full" />
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {[...Array(6)].map((_, i) => (
            <Card key={i} className="border-border">
              <CardHeader className="p-4 pb-2">
                <Skeleton className="h-4 w-32" />
              </CardHeader>
              <CardContent className="p-4 pt-0 space-y-2">
                <Skeleton className="h-3 w-full" />
                <Skeleton className="h-3 w-4/5" />
                <Skeleton className="h-3 w-3/5" />
              </CardContent>
            </Card>
          ))}
        </div>
      </div>
    );
  }

  if (!data) return null;

  const sections = data.sections ?? [];
  const mainSections = sections.filter((s: any) => s.area !== "Bottom Line");
  const bottomLine = data.bottomLine;

  return (
    <div className="space-y-4">
      {/* News Tape */}
      {data.newsTape?.length > 0 && (
        <NewsTape headlines={data.newsTape} />
      )}

      {/* Sections grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {mainSections.map((section: any, idx: number) => (
          <Card key={idx} className="border-border bg-card/50 flex flex-col">
            <CardHeader className="p-3 pb-2 border-b border-border/50">
              <div className="flex items-center gap-2">
                <SignalDot signal={section.signal} />
                <CardTitle className="text-xs font-bold uppercase tracking-wider text-foreground">
                  {section.area}
                </CardTitle>
              </div>
            </CardHeader>
            <CardContent className="p-3 flex flex-col gap-2 flex-1">
              {section.headlineRead && (
                <p className="text-[11px] text-muted-foreground italic leading-relaxed border-l-2 border-border pl-2">
                  {section.headlineRead}
                </p>
              )}
              {section.goldEvnMeaning && (
                <p className="text-[11px] text-primary/80 leading-relaxed">
                  {section.goldEvnMeaning}
                </p>
              )}
              {section.headlines?.length > 0 && (
                <ul className="space-y-1.5 mt-1">
                  {section.headlines.slice(0, 4).map((h: string, i: number) => (
                    <li key={i} className="flex items-start gap-2">
                      <span className="text-muted-foreground/40 font-mono text-[10px] pt-0.5 shrink-0">
                        {String(i + 1).padStart(2, "0")}
                      </span>
                      <span className="text-[11px] text-foreground/80 leading-snug">{h}</span>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Bottom Line */}
      {bottomLine && (
        <Card className="border-primary/30 bg-primary/5">
          <CardContent className="p-4">
            <div className="flex items-start gap-3">
              <div className="w-1 self-stretch rounded-full bg-primary shrink-0" />
              <div>
                <div className="text-[10px] font-bold uppercase tracking-widest text-primary mb-1.5">
                  Session Bottom Line
                </div>
                <p className="text-sm leading-relaxed text-foreground">{bottomLine}</p>
              </div>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
