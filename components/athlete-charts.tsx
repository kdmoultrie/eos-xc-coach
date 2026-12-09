'use client';
import { useState } from 'react';
import type { Athlete } from '../lib/domain/types';
import { clock, metricRows, percent } from '../lib/domain/metrics';
import { Chart } from './chart';
import { useChartColors } from './theme';

/** Execution radar: six recorded ratios against a 100% target. Withheld if any value is unavailable. */
export function ExecutionRadar({ athlete }: { athlete: Athlete }) {
  const [compare, setCompare] = useState(true);
  const { ink, line, accent } = useChartColors();
  const metrics = metricRows(athlete);
  if (metrics.some(({ ratio }) => percent(ratio) === null))
    return <p>Execution radar unavailable: incomplete source totals.</p>;
  return (
    <>
      <div className="chart-controls">
        <span>
          <i className="legend-current" /> Recorded execution
        </span>
        <label>
          <input type="checkbox" checked={compare} onChange={(e) => setCompare(e.target.checked)} /> Show 100%
          target
        </label>
      </div>
      <Chart
        label={metrics.map(({ label, ratio }) => `${label}: ${percent(ratio)}%`).join(', ')}
        option={{
          tooltip: {},
          radar: {
            indicator: metrics.map(({ label }) => ({ name: label, max: 100 })),
            axisName: { color: ink, fontSize: 11 },
            radius: '65%',
            splitArea: { show: false },
            splitLine: { lineStyle: { color: line } },
            axisLine: { lineStyle: { color: line } },
          },
          series: [
            {
              type: 'radar',
              data: [
                ...(compare
                  ? [
                      {
                        value: metrics.map(() => 100),
                        name: 'Target (100%)',
                        symbol: 'none',
                        lineStyle: { color: ink, type: 'dashed' as const, width: 1 },
                        itemStyle: { color: ink },
                      },
                    ]
                  : []),
                {
                  value: metrics.map(({ ratio }) => percent(ratio) ?? NaN),
                  name: 'Execution',
                  areaStyle: { color: accent, opacity: 0.16 },
                  lineStyle: { color: accent, width: 2 },
                  itemStyle: { color: accent },
                },
              ],
            },
          ],
        }}
      />
    </>
  );
}

/** 5K race development by race ordinal (faster is higher). */
export function RaceTrend({ athlete }: { athlete: Athlete }) {
  const { ink, line, accent } = useChartColors();
  return (
    <Chart
      label={athlete.races.map(clock).join(', ')}
      option={{
        tooltip: { trigger: 'axis', valueFormatter: (v) => clock(Number(v)) },
        grid: { left: 52, right: 20, top: 22, bottom: 35 },
        xAxis: {
          type: 'category',
          data: athlete.races.map((_, i) => `Race ${i + 1}`),
          axisLabel: { color: ink },
          axisLine: { lineStyle: { color: line } },
          axisTick: { show: false },
        },
        yAxis: {
          type: 'value',
          scale: true,
          inverse: true,
          axisLabel: { color: ink, formatter: (v: number) => clock(v) },
          splitLine: { lineStyle: { color: line, type: 'dashed' } },
        },
        series: [
          {
            type: 'line',
            data: [...athlete.races],
            itemStyle: { color: accent },
            lineStyle: { width: 3 },
            symbolSize: 7,
          },
        ],
      }}
    />
  );
}
