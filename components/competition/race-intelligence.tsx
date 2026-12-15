'use client';
// 011-C.2 Race Intelligence (UX-008.05, UX-008-B §1–2): recorded race history and training execution
// for each athlete. Projections, equivalencies and readiness come from the Intelligence platform when
// it is integrated; until then they read "Not loaded" and nothing is estimated here.
import Link from 'next/link';
import { ArrowUpRight, LineChart } from 'lucide-react';
import { DIVISION_LABEL, divisionOf, selectionEvidence } from '../../lib/competition/competition';
import { raceHistory } from '../../lib/competition/race';
import { formatSeconds } from '../../lib/execution/timer';
import { repository } from '../../lib/repository';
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

const time = (s: number | null) => (s === null ? '—' : formatSeconds(s));
const pct = (v: number | null) => (v === null ? '—' : `${v}%`);
const initials = (n: string) =>
  n
    .split(' ')
    .map((p) => p[0])
    .join('');

export function RaceIntelligence() {
  const c = useCompetition();
  if (c.state === 'blocked') return <p className="muted-note">{STORE_BLOCKED}</p>;
  if (!c.data) return STORE_LOADING;
  const { meet, division } = c;
  if (!meet) return <p className="muted-note">No dated competitions are in the season plan.</p>;
  const roster = repository
    .list()
    .filter((a) => divisionOf(a.group) === division)
    .sort((a, b) => (raceHistory(a).best ?? Infinity) - (raceHistory(b).best ?? Infinity));
  const focus = roster.find((a) => a.id === c.athlete) ?? roster[0];
  const h = raceHistory(focus);
  const ev = selectionEvidence(focus);
  const plans = c.strategiesFor(meet.id).filter((v) => v.content.division === division);
  const plan = plans.find((v) => v.content.athleteId === focus.id);
  const max = Math.max(...h.races);
  const min = Math.min(...h.races);

  return (
    <div className="comp-page">
      <CompetitionTabs current="intelligence" meet={meet.id} division={division} />
      <div className="comp-controls">
        <MeetPicker c={c} />
        <DivisionChips c={c} />
      </div>
      <dl className="plan-kpis comp-kpis">
        <div>
          <dt>Athletes · {DIVISION_LABEL[division]}</dt>
          <dd>{roster.length}</dd>
        </div>
        <div>
          <dt>Race plans for {meet.name}</dt>
          <dd>{plans.length}</dd>
        </div>
        <div>
          <dt>Projection reviews</dt>
          <dd className="kpi-note">
            <NotLoaded what="Intelligence platform" />
          </dd>
        </div>
        <div>
          <dt>Verified results</dt>
          <dd className="kpi-note">With Live Competition (011-C.3)</dd>
        </div>
      </dl>

      <div className="comp-grid wide-left ri-grid">
        <Panel title="Athlete performance" icon={<LineChart size={18} />} detail="Best recorded 5K first">
          <ul className="ri-list">
            {roster.map((a) => (
              <li key={a.id}>
                <button
                  type="button"
                  className="lineup-athlete"
                  aria-pressed={a.id === focus.id}
                  onClick={() => c.select({ athlete: a.id })}
                >
                  <span className="avatar" aria-hidden="true">
                    {initials(a.name)}
                  </span>
                  <span className="ri-name">
                    <b>{a.name}</b>
                    <small>{a.group}</small>
                  </span>
                  <span className="ri-best">{time(raceHistory(a).best)}</span>
                </button>
              </li>
            ))}
          </ul>
          <small className="panel-detail">Fictional athlete records.</small>
        </Panel>

        <div className="lineup-side">
          <Panel title={focus.name} detail={`${focus.group} · 5,000 m`} className="ri-athlete">
            <dl className="dosage">
              <div>
                <dt>Best recorded 5K</dt>
                <dd>{time(h.best)}</dd>
              </div>
              <div>
                <dt>Improvement since first recorded race</dt>
                <dd>{h.improvement === null ? '—' : `${h.improvement} s`}</dd>
              </div>
              <div>
                <dt>Projection and equivalency</dt>
                <dd>
                  <NotLoaded what="methodology arrives with the Intelligence platform" />
                </dd>
              </div>
              <div>
                <dt>Race readiness</dt>
                <dd>
                  <NotLoaded what="" />
                </dd>
              </div>
              <div>
                <dt>Sessions completed · pace adherence</dt>
                <dd>
                  {pct(ev.sessions)} · {pct(ev.pace)}
                </dd>
              </div>
            </dl>
            <h4 className="practice-subhead">Recorded 5K races</h4>
            {h.races.length ? (
              <ol className="race-bars" aria-label={`${focus.name} recorded races, oldest first`}>
                {h.races.map((r, i) => (
                  <li key={i}>
                    <span>Race {i + 1}</span>
                    <span className="race-bar">
                      <span
                        style={{ width: `${max === min ? 100 : 40 + ((max - r) / (max - min)) * 60}%` }}
                      />
                    </span>
                    <b>{time(r)}</b>
                  </li>
                ))}
              </ol>
            ) : (
              <p className="muted-note">No races recorded.</p>
            )}
            <div className="comp-links">
              <Link
                className="primary"
                href={`/competition/race-strategy/?meet=${meet.id}&division=${division}&athlete=${focus.id}`}
              >
                {plan ? 'Open race strategy' : 'Create race strategy'}{' '}
                <ArrowUpRight size={14} aria-hidden="true" />
              </Link>
              {plan && <StateChip state={plan.state} />}
            </div>
            <small className="panel-detail">
              A projection must trace to its method, source records, assumptions and date. None is shown until
              that method is connected.
            </small>
          </Panel>
        </div>
      </div>
    </div>
  );
}
