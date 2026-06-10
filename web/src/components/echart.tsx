import { useEffect, useRef } from "react";
import * as echarts from "echarts";

export function EChart({
  option,
  height = "60vh",
}: {
  option: Record<string, unknown>;
  height?: string;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const chartRef = useRef<echarts.ECharts | null>(null);

  useEffect(() => {
    if (!containerRef.current) return;
    const chart = echarts.init(containerRef.current);
    chartRef.current = chart;
    const observer = new ResizeObserver(() => chart.resize());
    observer.observe(containerRef.current);
    return () => {
      observer.disconnect();
      chart.dispose();
      chartRef.current = null;
    };
  }, []);

  useEffect(() => {
    try {
      chartRef.current?.setOption(option as echarts.EChartsOption, {
        notMerge: true,
      });
    } catch {
      // mid-stream partial options can be momentarily invalid — final option wins
    }
  }, [option]);

  return <div ref={containerRef} style={{ height, width: "100%" }} />;
}
