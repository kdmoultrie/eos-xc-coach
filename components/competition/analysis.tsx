'use client';
// 011-C.2 Competitive Benchmarks, Team Scoring Simulator and Championship Intelligence (UX-008.08–.10,
// UX-008-B §5–7). Own-team figures are computed from recorded races; opponent results are not loaded.
// The scoring simulator is simplified five-runner arithmetic on places the coach enters, held only on
// screen: a scenario is never a prediction and is not saved.
import { useState } from 'react';
import Link from 'next/link';
import { ArrowUpRight, BarChart3, Calculator, Trophy } from 'lucide-react';
import { DIVISION_LABEL, competitionWeek, divisionOf, entryOf } from '../../lib/competition/competition';
import { duplicatePlaces, packSummary, teamScore } from '../../lib/competition/race';
import { formatSeconds } from '../../lib/execution/timer';
import { repository } from '../../lib/repository';
import { longDate } from '../../lib/snapshot';
import { Panel } from '../design';
import { STORE_BLOCKED, StateChip } from '../planning/records';
import {
  CompetitionTabs,
  DivisionChips,
  MeetPicker,
  NotLoaded,
  STORE_LOADING,
  useCompetition,
} from './shared';

type C = ReturnType<typeof useCompetition>;
const time = (s: number | null) => (s === null ? '—' : formatSeconds(s));

/** The varsity of the meet's lineup when it has five or more, else the fastest recorded five. */
function usePack(c: C) {
  const roster = repository.list().filter((a) => divisionOf(a.group) === c.division);
  const lineup = c.meet ? c.lineupOf(c.meet.id, c.division) : null;
  const varsity = roster.filter((a) => entryOf(lineup?.content ?? null, a.id) === 'varsity');
  return varsity.length >= 5
    ? { pack: packSummary(varsity, 'lineup'), lineup }
    : { pack: packSummary(roster, 'fastest'), lineup };
}

export function Benchmarks() {
  const c = useCompetition();
  if (c.state === 'blocked') return <p className="muted-note">{STORE_BLOCKED}</p>;
  if (!c.data || !c.meet) return STORE_LOADING;
  return <BenchmarksView c={c} />;
}

function BenchmarksView({ c }: { c: C }) {
  const { pack, lineup } = usePack(c);
  const max = Math.max(...pack.runners.map((r) => r.best));
  const min = Math.min(...pack.runners.map((r) => r.best));
  return (
    <div className="comp-page">
      <CompetitionTabs current="benchmarks" meet={c.meet!.id} division={c.division} />
      <div className="comp-controls">
        <MeetPicker c={c} />
        <DivisionChips c={c} />
      </div>
      <dl className="plan-kpis comp-kpis">
        <div>
          <dt>Five-runner average (best 5K)</dt>
          <dd>{time(pack.average)}</dd>
        </div>
        <div>
          <dt>Fifth runner</dt>
          <dd>{time(pack.fifth)}</dd>
        </div>
        <div>
          <dt>First-to-fifth spread</dt>
          <dd>{pack.spread === null ? '—' : `${pack.spread} s`}</dd>
        </div>
        <div>
          <dt>Opponent field</dt>
          <dd className="kpi-note">
            <NotLoaded what="no opponent results" />
          </dd>
        </div>
      </dl>
      <div className="comp-grid">
        <Panel
          title={`${DIVISION_LABEL[c.division]} pack`}
          icon={<BarChart3 size={18} />}
          detail={pack.source === 'lineup' ? `${c.meet!.name} varsity lineup` : 'Fastest recorded 5Ks'}
        >
          <ol className="race-bars pack" aria-label="Pack by best recorded 5K">
            {pack.runners.map((r, i) => (
              <li key={r.id} className={i < 5 ? 'scoring' : undefined}>
                <span>
                  {i + 1}. {r.name}
                </span>
                <span className="race-bar">
                  <span
                    style={{ width: `${max === min ? 100 : 40 + ((max - r.best) / (max - min)) * 60}%` }}
                  />
                </span>
                <b>{time(r.best)}</b>
              </li>
            ))}
          </ol>
          <small className="panel-detail">
            {pack.source === 'lineup'
              ? 'From the varsity athletes in this meet’s lineup'
              : `No varsity lineup of five or more for ${c.meet!.name}; showing the fastest recorded 5Ks`}
            {lineup && (
              <>
                {' '}
                · lineup <StateChip state={lineup.state} />
              </>
            )}
            . Scoring five shaded.
          </small>
        </Panel>
        <Panel title="Competitive field" icon={<Trophy size={18} />}>
          <p>
            Opponent results are not recorded in this review build, so no comparison with other teams is
            shown.
          </p>
          <p className="muted-note">
            Field benchmarks, historical meet results and team rankings arrive when the Intelligence platform
            is connected. A personal-best average is not an official ranking.
          </p>
        </Panel>
      </div>
    </div>
  );
}

export function TeamScoring() {
  const c = useCompetition();
  if (c.state === 'blocked') return <p className="muted-note">{STORE_BLOCKED}</p>;
  if (!c.data || !c.meet) return STORE_LOADING;
  return <ScoringView key={`${c.meet.id}-${c.division}`} c={c} />;
}

function ScoringView({ c }: { c: C }) {
  const { pack } = usePack(c);
  const five = pack.runners.slice(0, 5);
  const [baseline, setBaseline] = useState<(number | null)[]>([null, null, null, null, null]);
  const [scenario, setScenario] = useState<(number | null)[]>([null, null, null, null, null]);
  const [other, setOther] = useState<number | null>(null);
  const eff = scenario.map((p, i) => p ?? baseline[i]);
  const base = teamScore(baseline);
  const scen = teamScore(eff);
  const dupB = duplicatePlaces(baseline);
  const dupS = duplicatePlaces(eff);
  const num = (v: string) => (v.trim() === '' ? null : Math.max(0, Math.round(Number(v))));
  return (
    <div className="comp-page">
      <CompetitionTabs current="scoring" meet={c.meet!.id} division={c.division} />
      <div className="comp-controls">
        <MeetPicker c={c} />
        <DivisionChips c={c} />
      </div>
      <div className="comp-grid wide-left">
        <Panel
          title="Team scoring simulator"
          icon={<Calculator size={18} />}
          detail={`${DIVISION_LABEL[c.division]} · ${c.meet!.name}`}
        >
          <p className="muted-note">
            Enter baseline places, then change scenario places to see the effect on the team score. Places are
            yours to enter; nothing is predicted.
          </p>
          <table className="prescriptions scoring-table">
            <thead>
              <tr>
                <th scope="col">Scoring runner</th>
                <th scope="col">Baseline place</th>
                <th scope="col">Scenario place</th>
                <th scope="col">Change</th>
              </tr>
            </thead>
            <tbody>
              {five.map((r, i) => {
                const d = baseline[i] !== null && eff[i] !== null ? eff[i]! - baseline[i]! : null;
                return (
                  <tr key={r.id}>
                    <th scope="row">
                      {r.name}
                      <small> Runner {i + 1}</small>
                    </th>
                    <td>
                      <input
                        type="number"
                        min={1}
                        inputMode="numeric"
                        aria-label={`${r.name} baseline place`}
                        value={baseline[i] ?? ''}
                        onChange={(e) =>
                          setBaseline(baseline.map((x, j) => (j === i ? num(e.target.value) : x)))
                        }
                      />
                    </td>
                    <td>
                      <input
                        type="number"
                        min={1}
                        inputMode="numeric"
                        aria-label={`${r.name} scenario place`}
                        placeholder={baseline[i] === null ? '' : String(baseline[i])}
                        value={scenario[i] ?? ''}
                        onChange={(e) =>
                          setScenario(scenario.map((x, j) => (j === i ? num(e.target.value) : x)))
                        }
                      />
                    </td>
                    <td>
                      {d === null || d === 0
                        ? 'Unchanged'
                        : d < 0
                          ? `${-d} places gained`
                          : `${d} places lost`}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {(dupB.length > 0 || dupS.length > 0) && (
            <p className="timer-warn">
              Two runners share place {[...new Set([...dupB, ...dupS])].join(', ')}.
            </p>
          )}
          <div className="scoring-row">
            <label className="field">
              <span>Comparison team score</span>
              <input
                type="number"
                min={15}
                inputMode="numeric"
                value={other ?? ''}
                onChange={(e) => setOther(num(e.target.value))}
              />
            </label>
            <button
              type="button"
              className="secondary"
              onClick={() => {
                setScenario([null, null, null, null, null]);
              }}
            >
              Reset scenario
            </button>
          </div>
        </Panel>
        <div className="lineup-side">
          <Panel title="Scenario outcome" className="scoring-outcome">
            <dl className="lineup-counts">
              <div>
                <dt>Baseline</dt>
                <dd>{base ?? '—'}</dd>
              </div>
              <div>
                <dt>Scenario</dt>
                <dd>{scen ?? '—'}</dd>
              </div>
              <div>
                <dt>Comparison</dt>
                <dd>{other ?? '—'}</dd>
              </div>
            </dl>
            <p className="scoring-verdict" role="status">
              {base === null
                ? 'Enter all five baseline places.'
                : scen === base
                  ? 'Same as baseline.'
                  : `${Math.abs(scen! - base)} points ${scen! < base ? 'better' : 'worse'} than baseline.`}
              {scen !== null && other !== null && (
                <>
                  {' '}
                  {scen === other
                    ? ' Tied with the comparison team.'
                    : ` ${Math.abs(other - scen)} points ${scen < other ? 'ahead of' : 'behind'} the comparison team.`}
                </>
              )}
            </p>
            <small className="panel-detail">
              Simplified five-runner scoring: lowest total wins. Full-field displacement, sixth and seventh
              runners and tiebreak rules are not simulated. Scenarios are not saved.
            </small>
          </Panel>
        </div>
      </div>
    </div>
  );
}

export function Championship() {
  const c = useCompetition();
  if (c.state === 'blocked') return <p className="muted-note">{STORE_BLOCKED}</p>;
  if (!c.data || !c.season) return STORE_LOADING;
  const season = c.season;
  const a = c.meets.find((m) => m.priority === 'A') ?? null;
  if (!a)
    return (
      <div className="comp-page">
        <CompetitionTabs current="championship" meet={c.meet?.id} />
        <p className="muted-note">No Priority A competition is in the season plan.</p>
      </div>
    );
  const aw = competitionWeek(season, a.date!).week;
  const weeks = [aw - 3, aw - 2, aw - 1, aw].filter((w) => w >= 1);
  const q = `?meet=${a.id}`;
  const links: [string, string][] = [
    ['Competitive field', `/competition/benchmarks/${q}`],
    ['Scoring scenarios', `/competition/team-scoring/${q}`],
    ['Lineup analysis', `/competition/lineup-builder/${q}`],
    ['Race strategy', `/competition/race-strategy/${q}`],
    ['Athlete development', '/athletes/'],
    ['Championship programming', '/planning/season-planner/'],
  ];
  return (
    <div className="comp-page">
      <CompetitionTabs current="championship" meet={a.id} />
      <section className="comp-hero" aria-label="Primary competitive objective">
        <div>
          <span className="live-badge">
            {season.title.replace(/ XC season$/, '')} primary competitive objective
          </span>
          <h3 className="live-title">{a.name}</h3>
          <small>
            {longDate(a.date!)} · Week {aw} · Priority A
          </small>
        </div>
        <div className="comp-countdown">
          <b>Unconfirmed</b>
          <small>Qualification status</small>
        </div>
      </section>
      <div className="comp-grid">
        <Panel title="Championship preparation timeline" icon={<Trophy size={18} />}>
          <ol className="champ-timeline">
            {weeks.map((w) => {
              const meets = c.meets.filter((m) => competitionWeek(season, m.date!).week === w);
              const start = new Date(Date.parse(`${season.start}T12:00:00Z`) + (w - 1) * 7 * 86_400_000)
                .toISOString()
                .slice(0, 10);
              const phase = competitionWeek(season, start).phase;
              return (
                <li key={w} className={meets.some((m) => m.priority === 'A') ? 'primary' : undefined}>
                  <b>W{w}</b>
                  <span>
                    <b>{meets.length ? meets.map((m) => m.name).join(', ') : 'Championship preparation'}</b>
                    <small>
                      {meets.length
                        ? meets.map((m) => `Priority ${m.priority}`).join(', ')
                        : 'No competition'}
                      {phase ? ` · ${phase}` : ''}
                    </small>
                  </span>
                </li>
              );
            })}
          </ol>
        </Panel>
        <Panel title="Championship workspaces" icon={<Trophy size={18} />}>
          <ul className="comp-priorities">
            {links.map(([n, h]) => (
              <li key={n}>
                <Link href={h}>
                  {n} <ArrowUpRight size={14} aria-hidden="true" />
                </Link>
              </li>
            ))}
          </ul>
        </Panel>
      </div>
      <small className="review-only">
        Championship workspace concept: no qualification or championship prediction is established here.
      </small>
    </div>
  );
}
