import { useEffect, useRef } from "react";
import * as echarts from "echarts";
import { makeAssistantToolUI } from "@assistant-ui/react";

interface EChartProps {
  option: echarts.EChartsOption;
  height?: number;
}

function EChart({ option, height = 320 }: EChartProps) {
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
    instanceRef.current?.setOption(option, { notMerge: true });
  }, [option]);

  return <div ref={containerRef} style={{ width: "100%", height }} />;
}

interface ChartToolArgs {
  title?: string;
  option: echarts.EChartsOption;
}

export const ChartToolUI = makeAssistantToolUI<ChartToolArgs, { ok: boolean }>({
  toolName: "render_chart",
  render: ({ args, status }) => {
    if (status.type !== "complete") {
      return (
        <div className="my-2 rounded-md border bg-card p-4 text-sm text-muted-foreground">
          Preparing chart…
        </div>
      );
    }

    return (
      <div className="my-2 rounded-md border bg-card p-3">
        {args.title ? (
          <div className="mb-2 text-sm font-medium">{args.title}</div>
        ) : null}
        <EChart option={args.option} />
      </div>
    );
  },
});
