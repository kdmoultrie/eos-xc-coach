'use client';
import { useEffect, useRef } from 'react';
import type { EChartsOption } from 'echarts';
import * as echarts from 'echarts/core';
import { LineChart, RadarChart } from 'echarts/charts';
import { GridComponent, LegendComponent, RadarComponent, TooltipComponent } from 'echarts/components';
import { CanvasRenderer } from 'echarts/renderers';

// Only the chart types the app uses are bundled (was the full ECharts build).
echarts.use([
  LineChart,
  RadarChart,
  GridComponent,
  LegendComponent,
  RadarComponent,
  TooltipComponent,
  CanvasRenderer,
]);

export interface ChartTable {
  caption: string;
  head: readonly string[];
  rows: readonly (readonly (string | number)[])[];
}

/**
 * ECharts wrapper. One instance per mount; option changes update it in place instead of
 * re-creating it. Animation is off when the user prefers reduced motion. Every chart carries a
 * screen-reader data table (CTP-009 chart tables).
 */
export function Chart({ option, label, table }: { option: EChartsOption; label: string; table: ChartTable }) {
  const ref = useRef<HTMLDivElement>(null);
  const chartRef = useRef<echarts.ECharts | null>(null);
  const lastKey = useRef<string>('');

  useEffect(() => {
    if (!ref.current) return;
    const chart = echarts.init(ref.current);
    chartRef.current = chart;
    const observer = new ResizeObserver(() => chart.resize());
    observer.observe(ref.current);
    return () => {
      observer.disconnect();
      chart.dispose();
      chartRef.current = null;
      lastKey.current = '';
    };
  }, []);

  useEffect(() => {
    const chart = chartRef.current;
    if (!chart) return;
    // Options are rebuilt on every render; only apply them when their data or styling changed.
    const key = JSON.stringify(option);
    if (key === lastKey.current) return;
    lastKey.current = key;
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
    chart.setOption({ ...option, animation: reduced ? false : option.animation }, { notMerge: true });
  });

  return (
    <>
      <div ref={ref} role="img" aria-label={label} style={{ height: 280, width: '100%' }} />
      <div className="visually-hidden">
        <table data-chart-table="">
          <caption>{table.caption}</caption>
          <thead>
            <tr>
              {table.head.map((h) => (
                <th key={h} scope="col">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {table.rows.map((r, i) => (
              <tr key={i}>
                {r.map((c, j) =>
                  j === 0 ? (
                    <th key={j} scope="row">
                      {c}
                    </th>
                  ) : (
                    <td key={j}>{c}</td>
                  ),
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
