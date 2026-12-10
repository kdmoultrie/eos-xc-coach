'use client';
import { useEffect, useState } from 'react';
import type { Athlete } from '../lib/domain/types';
import { clock, metricRows, percent } from '../lib/domain/metrics';
import { Chart } from './chart';
import { useChartColors } from './theme';

/** True on narrow screens, where radar axis labels need more room. */
function useNarrow(max = 479) {
  const [narrow, setNarrow] = useState(false);
  useEffect(() => {
    const m = matchMedia(`(max-width: ${max}px)`);
    const on = () => setNarrow(m.matches);
    on();
    m.addEventListener('change', on);
    return () => m.removeEventListener('change', on);
  }, [max]);
  return narrow;
}

/** Execution radar: six recorded ratios against a 100% target. Withheld if any value is unavailable. */
export function ExecutionRadar({ athlete }: { athlete: Athlete }) {
  const [compare, setCompare] = useState(true);
  const { ink, line, accent } = useChartColors();
  const narrow = useNarrow();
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
        table={{
          caption: `${athlete.name} execution: recorded against target`,
          head: ['Metric', 'Recorded', 'Target', 'Percent'],
          rows: metrics.map(({ label, ratio }) => [label, ratio[0], ratio[1], `${percent(ratio)}%`]),
        }}
        option={{
          tooltip: {},
          radar: {
            indicator: metrics.map(({ label }) => ({ name: label, max: 100 })),
            axisName: {
              color: ink,
              fontSize: narrow ? 10 : 11,
              // Two-line labels on narrow screens so none are clipped.
              formatter: (name?: string) => (narrow && name ? name.replace(' ', '\n') : (name ?? '')),
            },
            radius: narrow ? '48%' : '65%',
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
  const { ink, line, accent, dark } = useChartColors();
  const best = athlete.races.length ? Math.min(...athlete.races) : null;
  return (
    <Chart
      label={athlete.races.map(clock).join(', ')}
      table={{
        caption: `${athlete.name} 5K race times by race ordinal`,
        head: ['Race', 'Time'],
        rows: athlete.races.map((r, i) => [
          `Race ${i + 1}`,
          clock(r) + (r === best ? ' (personal best)' : ''),
        ]),
      }}
      option={{
        tooltip: { trigger: 'axis', valueFormatter: (v) => clock(Number(v)) },
        grid: { left: 52, right: 28, top: 40, bottom: 35 },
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
            // The personal best carries a PR callout.
            data: athlete.races.map((r) =>
              r === best
                ? {
                    value: r,
                    symbolSize: 12,
                    label: {
                      show: true,
                      position: 'top' as const,
                      formatter: `${clock(r)}  PR`,
                      color: dark ? '#071923' : '#fff',
                      backgroundColor: accent,
                      padding: [4, 8],
                      borderRadius: 4,
                      fontWeight: 'bold' as const,
                    },
                  }
                : r,
            ),
            itemStyle: { color: accent },
            lineStyle: { width: 3 },
            symbolSize: 7,
            areaStyle: { origin: 'end' as const, color: accent, opacity: 0.08 },
          },
        ],
      }}
    />
  );
}
