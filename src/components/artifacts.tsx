import { useEffect, useId, useRef, useState } from "react";
import * as echarts from "echarts";
import mermaid from "mermaid";
import { PackageIcon } from "lucide-react";
import { useAui, useAuiState } from "@assistant-ui/react";
import { Button } from "@/components/ui/button";

mermaid.initialize({
  startOnLoad: false,
  theme: "default",
  securityLevel: "strict",
  fontFamily: "inherit",
});

interface EChartProps {
  option: echarts.EChartsOption;
  height?: number | string;
}

export function EChart({ option, height = 320 }: EChartProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const instanceRef = useRef<echarts.ECharts | null>(null);

  useEffect(() => {
    if (!containerRef.current) return;

    const instance = echarts.init(containerRef.current);
    instanceRef.current = instance;

    const observer = new ResizeObserver(() => instance.resize());
    observer.observe(containerRef.current);

    return () => {
      observer.disconnect();
      instance.dispose();
      instanceRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (!instanceRef.current) return;
    try {
      instanceRef.current.setOption(option, { notMerge: true });
    } catch (err) {
      console.warn(
        "[EChart] setOption failed (likely streaming partial); will retry on next option change.",
        { err, option },
      );
    }
  }, [option]);

  return <div ref={containerRef} style={{ width: "100%", height }} />;
}

interface MermaidProps {
  source: string;
}

export function Mermaid({ source }: MermaidProps) {
  const baseId = useId().replace(/[^a-zA-Z0-9_-]/g, "_");
  const renderToken = useRef(0);
  const [svg, setSvg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const token = ++renderToken.current;
    setError(null);
    mermaid
      .render(`mermaid-${baseId}-${Date.now()}`, source)
      .then(({ svg }) => {
        if (token === renderToken.current) {
          setSvg(svg);
        }
      })
      .catch((e) => {
        if (token === renderToken.current) {
          setSvg(null);
          setError(e instanceof Error ? e.message : String(e));
        }
      });
  }, [source, baseId]);

  if (error) {
    return (
      <div className="rounded-md border border-destructive/40 bg-destructive/5 p-3 text-sm">
        <div className="mb-1 font-medium text-destructive">
          Mermaid syntax error
        </div>
        <pre className="overflow-x-auto whitespace-pre-wrap text-xs text-destructive/90">
          {error}
        </pre>
      </div>
    );
  }

  if (!svg) {
    return (
      <div className="text-sm text-muted-foreground">Rendering diagram…</div>
    );
  }

  return (
    <div
      className="overflow-x-auto [&_svg]:max-w-full [&_svg]:h-auto"
      dangerouslySetInnerHTML={{ __html: svg }}
    />
  );
}

export interface CatalogItemCardData {
  sys_id: string;
  name: string;
  short_description?: string;
}

export function CatalogItemCard({ item }: { item: CatalogItemCardData }) {
  const api = useAui();
  // Cards render in the workspace *while the agent is still streaming* (it calls
  // update_workspace mid-run). Appending during an active run collides with the
  // runtime's optimistic assistant message and corrupts the message tree
  // ("a message with the same id already exists in the parent tree"), so block
  // ordering until the run settles.
  const isRunning = useAuiState((s) => s.thread.isRunning);

  const handleOrder = () => {
    if (isRunning) return;
    api.thread().append({
      role: "user",
      content: [
        {
          type: "text",
          text: `Order this item: ${item.name} (sys_id: ${item.sys_id})`,
        },
      ],
    });
  };

  return (
    <div className="flex flex-col gap-3 rounded-lg border bg-card p-3 shadow-sm transition-shadow hover:shadow">
      <div className="flex items-start gap-2">
        <div className="flex size-9 shrink-0 items-center justify-center rounded-md bg-muted text-muted-foreground">
          <PackageIcon className="size-4" />
        </div>
        <div className="min-w-0 flex-1">
          <div className="truncate text-sm font-medium">{item.name}</div>
          {item.short_description ? (
            <p className="mt-0.5 line-clamp-2 text-xs text-muted-foreground">
              {item.short_description}
            </p>
          ) : null}
        </div>
      </div>
      <Button
        type="button"
        size="sm"
        onClick={handleOrder}
        disabled={isRunning}
        className="self-end"
      >
        Order now
      </Button>
    </div>
  );
}
