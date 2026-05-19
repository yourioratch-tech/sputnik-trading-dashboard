import { useEffect, useRef } from "react";

interface TradingViewWidgetProps {
  type: "heatmap" | "events" | "timeline" | "stock-heatmap";
  config?: Record<string, unknown>;
  height?: number;
}

const WIDGET_TYPE_MAP: Record<string, string> = {
  heatmap: "stock-heatmap",
  "stock-heatmap": "stock-heatmap",
  events: "events",
  timeline: "timeline",
};

export function TradingViewWidget({ type, config = {}, height = 400 }: TradingViewWidgetProps) {
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    el.innerHTML = "";

    const widgetName = WIDGET_TYPE_MAP[type] ?? type;
    const script = document.createElement("script");
    script.src = `https://s3.tradingview.com/external-embedding/embed-widget-${widgetName}.js`;
    script.type = "text/javascript";
    script.async = true;

    const finalConfig = {
      colorTheme: "dark",
      width: "100%",
      height,
      locale: "en",
      isTransparent: true,
      ...config,
    };

    script.innerHTML = JSON.stringify(finalConfig);
    el.appendChild(script);

    return () => {
      if (containerRef.current) containerRef.current.innerHTML = "";
    };
  }, [type, height, JSON.stringify(config)]);

  return (
    <div
      className="tradingview-widget-container bg-background/30"
      style={{ height, minHeight: height, overflow: "hidden" }}
    >
      <div ref={containerRef} className="tradingview-widget-container__widget h-full" />
    </div>
  );
}
