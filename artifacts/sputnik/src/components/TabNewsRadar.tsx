import { useGetNews, getGetNewsQueryKey } from "@workspace/api-client-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { useRef, useEffect } from "react";

function SignalDot({ signal }: { signal: string }) {
  const colorMap: Record<string, string> = {
    bullish: "bg-[hsl(270,90%,65%)]",
    watch:   "bg-[hsl(320,88%,65%)]",
    mixed:   "bg-[hsl(211,95%,65%)]",
    bearish: "bg-[hsl(0,72%,54%)]",
    neutral: "bg-[hsl(215,12%,40%)]",
  };
  const glowMap: Record<string, string> = {
    bullish: "shadow-[0_0_6px_hsl(270,90%,65%,0.7)]",
    watch:   "shadow-[0_0_6px_hsl(320,88%,65%,0.6)]",
    mixed:   "shadow-[0_0_6px_hsl(211,95%,65%,0.6)]",
    bearish: "shadow-[0_0_6px_hsl(0,72%,54%,0.5)]",
    neutral: "",
  };
  return (
    <div
      className={`w-2.5 h-2.5 rounded-full shrink-0 mt-0.5 ${colorMap[signal] ?? colorMap.neutral} ${glowMap[signal] ?? ""}`}
    />
  );
}

function SignalBadge({ signal }: { signal: string }) {
  const classes: Record<string, string> = {
    bullish: "bg-[hsl(270,90%,65%)]/15 text-[hsl(270,90%,65%)] border border-[hsl(270,90%,65%)]/30",
    watch:   "bg-[hsl(320,88%,65%)]/15 text-[hsl(320,88%,65%)] border border-[hsl(320,88%,65%)]/30",
    mixed:   "bg-[hsl(211,95%,65%)]/15 text-[hsl(211,95%,65%)] border border-[hsl(211,95%,65%)]/30",
    bearish: "bg-[hsl(0,72%,54%)]/15 text-[hsl(0,72%,54%)] border border-[hsl(0,72%,54%)]/30",
    neutral: "bg-muted/30 text-muted-foreground border border-border/30",
  };
  return (
    <span className={`inline-flex items-center px-1.5 py-0.5 rounded text-[9px] font-bold uppercase tracking-widest ${classes[signal] ?? classes.neutral}`}>
      {signal}
    </span>
  );
}

function NewsTape({ headlines }: { headlines: string[] }) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    let pos = 0;
    let raf: number;
    const speed = 0.45;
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
    <div className="overflow-hidden border border-[hsl(270,90%,65%)]/20 bg-[hsl(270,90%,65%)]/5 rounded-md h-9 flex items-center">
      <div ref={ref} className="flex gap-10 whitespace-nowrap will-change-transform pl-4">
        {doubled.map((h, i) => (
          <span key={i} className="text-[12px] font-sans text-foreground/70">
            <span className="text-[hsl(270,90%,65%)] mr-2 opacity-80">▸</span>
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
        <Skeleton className="h-9 w-full" />
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {[...Array(6)].map((_, i) => (
            <Card key={i} className="border-border">
              <CardHeader className="p-4 pb-2">
                <Skeleton className="h-5 w-32" />
              </CardHeader>
              <CardContent className="p-4 pt-0 space-y-3">
                <Skeleton className="h-4 w-full" />
                <Skeleton className="h-4 w-4/5" />
                <Skeleton className="h-4 w-3/5" />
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
      {/* Scrolling news tape */}
      {data.newsTape?.length > 0 && (
        <NewsTape headlines={data.newsTape} />
      )}

      {/* Sections grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {mainSections.map((section: any, idx: number) => (
          <Card key={idx} className="border-border bg-card/50 flex flex-col">
            <CardHeader className="p-4 pb-3 border-b border-border/40">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <SignalDot signal={section.signal} />
                  <CardTitle className="text-sm font-bold uppercase tracking-wider text-foreground">
                    {section.area}
                  </CardTitle>
                </div>
                <SignalBadge signal={section.signal} />
              </div>
            </CardHeader>
            <CardContent className="p-4 flex flex-col gap-3 flex-1">
              {section.headlineRead && (
                <p className="text-[13px] font-sans text-muted-foreground italic leading-relaxed border-l-2 border-primary/30 pl-3">
                  {section.headlineRead}
                </p>
              )}
              {section.goldEvnMeaning && (
                <p className="text-[13px] font-sans text-[hsl(270,90%,75%)] leading-relaxed font-medium">
                  {section.goldEvnMeaning}
                </p>
              )}
              {section.headlines?.length > 0 && (
                <ul className="space-y-2.5 mt-1">
                  {section.headlines.slice(0, 4).map((h: string, i: number) => (
                    <li key={i} className="flex items-start gap-2.5">
                      <span className="text-muted-foreground/40 font-mono text-[11px] pt-0.5 shrink-0 select-none">
                        {String(i + 1).padStart(2, "0")}
                      </span>
                      <span className="text-[13px] font-sans text-foreground/85 leading-snug">{h}</span>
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
        <Card className="border-[hsl(270,90%,65%)]/30 bg-[hsl(270,90%,65%)]/5">
          <CardContent className="p-5">
            <div className="flex items-start gap-3">
              <div className="w-1 self-stretch rounded-full bg-[hsl(270,90%,65%)] shrink-0" />
              <div>
                <div className="text-[10px] font-bold uppercase tracking-widest text-[hsl(270,90%,65%)] mb-2">
                  Session Bottom Line
                </div>
                <p className="text-[14px] font-sans leading-relaxed text-foreground">{bottomLine}</p>
              </div>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
