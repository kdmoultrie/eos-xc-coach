'use client';
// Pieces shared by the Season Planner, Phase & Block Builder and Dashboard (008.4).
import { useEffect, useState } from 'react';
import type { PlanVersion } from '../../lib/planning/lifecycle';
import {
  EMPHASES,
  EMPHASIS_LABELS,
  TRAINING_QUALITIES,
  seasonWeek,
  weeksIn,
  type Emphasis,
  type SeasonPlan,
} from '../../lib/planning/season';
import { monthDay } from '../../lib/snapshot';
import type { BrowserPlanningRepository } from '../../lib/planning/browser-repository';

/** The season's phases as a strip of whole weeks, as in VR-022 and VR-079. */
export function PhaseStrip({
  season,
  selected,
  onSelect,
  current,
}: {
  season: SeasonPlan;
  selected?: string;
  onSelect?: (phaseId: string) => void;
  /** Date to mark as “now”. */
  current?: string;
}) {
  return (
    <ol className="phase-strip" aria-label="Season phases">
      {season.phases.map((p, i) => {
        const weeks = weeksIn(p.start, p.end);
        const first = seasonWeek(season, p.start);
        const last = seasonWeek(season, p.end);
        const now = current && p.start <= current && current <= p.end;
        const body = (
          <>
            <b>
              P{i + 1} {p.name}
            </b>
            <small>
              Weeks {first}–{last} · {weeks} wk
            </small>
            <small>
              {monthDay(p.start)} – {monthDay(p.end)}
            </small>
            {now && <span className="phase-now">Current</span>}
          </>
        );
        return (
          <li
            key={p.id}
            className={`phase phase-${i % 4}${selected === p.id ? ' selected' : ''}`}
            style={{ flexGrow: Math.max(1, weeks) }}
          >
            {onSelect ? (
              <button type="button" aria-pressed={selected === p.id} onClick={() => onSelect(p.id)}>
                {body}
              </button>
            ) : (
              <div>{body}</div>
            )}
          </li>
        );
      })}
    </ol>
  );
}

/** Qualities × columns grid of P/S/M/– choices (season phases or block weeks). */
export function EmphasisGrid({
  columns,
  values,
  onChange,
  caption,
}: {
  columns: readonly string[];
  /** [quality][column] */
  values: readonly (readonly Emphasis[])[];
  onChange?: (quality: number, column: number, value: Emphasis) => void;
  caption: string;
}) {
  return (
    <div className="table-scroll" role="region" aria-label={caption} tabIndex={0}>
      <table className="emphasis">
        <caption className="visually-hidden">{caption}</caption>
        <thead>
          <tr>
            <th scope="col">Training quality</th>
            {columns.map((c) => (
              <th scope="col" key={c}>
                {c}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {TRAINING_QUALITIES.map((q, qi) => (
            <tr key={q}>
              <th scope="row">{q}</th>
              {columns.map((c, ci) => {
                const v = values[qi]?.[ci] ?? '-';
                return (
                  <td key={c} className={`em em-${v === '-' ? 'none' : v}`}>
                    {onChange ? (
                      <select
                        aria-label={`${q}, ${c}`}
                        value={v}
                        onChange={(e) => onChange(qi, ci, e.target.value as Emphasis)}
                      >
                        {EMPHASES.map((x) => (
                          <option key={x} value={x} title={EMPHASIS_LABELS[x]}>
                            {x === '-' ? '–' : x}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <span title={EMPHASIS_LABELS[v]}>{v === '-' ? '–' : v}</span>
                    )}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
      <p className="emphasis-key">P primary · S secondary · M maintenance · – not emphasized</p>
    </div>
  );
}

/** Newest version of the season record(s), for screens that depend on the season. */
export function useLatestSeason(repo: { current: BrowserPlanningRepository | null }, ready: boolean) {
  const [season, setSeason] = useState<PlanVersion<'season'> | null>(null);
  useEffect(() => {
    if (!ready || !repo.current) return;
    void repo.current
      .latest('season')
      .then((l) =>
        setSeason([...l].sort((a, b) => b.content.start.localeCompare(a.content.start))[0] ?? null),
      );
  }, [ready, repo]);
  return season;
}
