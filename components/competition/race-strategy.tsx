'use client';
// 011-C.2 Individual Race Strategy Builder (UX-008.06, UX-008-B §3): a kilometer-by-kilometer plan
// with cues, or an execution objective with no finishing time. The pacing profiles are arithmetic on the
// coach's target, not a prediction. A race plan is a coach decision: drafted, validated, reviewed and
// authorized by the head coach.
import { useState } from 'react';
import { Route } from 'lucide-react';
import { DIVISION_LABEL, divisionOf } from '../../lib/competition/competition';
import {
  KM,
  PROFILE_LABEL,
  elapsed,
  newStrategy,
  perMile,
  raceHistory,
  strategyId,
  validateStrategy,
  versusBest,
  withSplit,
  withTarget,
  type PacingProfile,
} from '../../lib/competition/race';
import { formatSeconds } from '../../lib/execution/timer';
import { SAMPLE_COACHES } from '../../lib/planning/seed';
import { repository } from '../../lib/repository';
import { Panel } from '../design';
import { ClockInput } from '../planning/fields';
import {
  LifecycleActions,
  MessageBanner,
  RulesPanel,
  STORE_BLOCKED,
  StateChip,
  VersionHistory,
} from '../planning/records';
import {
  ActingAs,
  CompetitionTabs,
  DivisionChips,
  MeetPicker,
  STORE_LOADING,
  useCompetition,
  useVersioned,
} from './shared';

const time = (s: number | null | undefined) => (s === null || s === undefined ? '—' : formatSeconds(s));
const PROFILES: PacingProfile[] = ['even', 'progressive', 'controlledStart'];

export function RaceStrategyBuilder() {
  const c = useCompetition();
  const [actorId, setActorId] = useState(SAMPLE_COACHES[1].id);
  const actor = SAMPLE_COACHES.find((x) => x.id === actorId)!;
  const roster = repository
    .list()
    .filter((a) => divisionOf(a.group) === c.division)
    .sort((a, b) => (raceHistory(a).best ?? Infinity) - (raceHistory(b).best ?? Infinity));
  const athlete = roster.find((a) => a.id === c.athlete) ?? roster[0];
  const id = c.meet && athlete ? strategyId(c.meet.id, athlete.id) : null;
  const best = athlete ? raceHistory(athlete).best : null;
  const r = useVersioned(c, 'raceStrategy', id, () =>
    c.meet && athlete ? newStrategy(c.meet, athlete, c.division, best) : null,
  );

  if (c.state === 'blocked') return <p className="muted-note">{STORE_BLOCKED}</p>;
  if (!c.data || !c.meet) return STORE_LOADING;
  const s = r.draft;
  const meet = c.meet;
  const issues = s ? validateStrategy(s) : [];
  const vs = s ? versusBest(s, best) : null;
  const run = elapsed(s?.splits ?? []);
  const avg = s?.targetSeconds ? s.targetSeconds / KM : null;
  const ed = r.editable;

  return (
    <div className="comp-page">
      <CompetitionTabs current="strategy" meet={meet.id} division={c.division} />
      <div className="comp-controls">
        <MeetPicker c={c} />
        <DivisionChips c={c} />
        <label className="field inline">
          <span>Athlete</span>
          <select value={athlete.id} onChange={(e) => c.select({ athlete: e.target.value })}>
            {roster.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name} · {a.group.replace(/^(Girls|Boys) /, '')}
              </option>
            ))}
          </select>
        </label>
        <ActingAs actorId={actorId} onChange={setActorId} />
      </div>
      <MessageBanner message={r.message} />
      {!s ? (
        STORE_LOADING
      ) : (
        <>
          <section className="lineup-head" aria-label="Race plan summary">
            <div>
              <small>
                {meet.name} · {DIVISION_LABEL[c.division]} · 5,000 m
              </small>
              <h3 className="live-title">{athlete.name}</h3>
              {r.current ? (
                <StateChip state={r.current.state} />
              ) : (
                <span className="muted-note">Not saved yet</span>
              )}
            </div>
            <dl className="lineup-counts">
              <div>
                <dt>Best recorded</dt>
                <dd>{time(best)}</dd>
              </div>
              <div>
                <dt>Target</dt>
                <dd>{s.objective === 'time' ? time(s.targetSeconds) : 'Execution'}</dd>
              </div>
            </dl>
          </section>

          <div className="comp-grid wide-left">
            <Panel
              title="Race plan"
              icon={<Route size={18} />}
              detail="Mathematical pacing, not a prediction"
            >
              <fieldset className="chip-row" disabled={!ed}>
                <legend>Objective</legend>
                <button
                  type="button"
                  aria-pressed={s.objective === 'time'}
                  onClick={() => r.setDraft(withTarget(s, s.targetSeconds ?? best ?? 1200))}
                >
                  Finishing time
                </button>
                <button
                  type="button"
                  aria-pressed={s.objective === 'execution'}
                  onClick={() => r.setDraft(withTarget(s, null))}
                >
                  Execution only
                </button>
              </fieldset>
              {s.objective === 'time' && (
                <>
                  <div className="field-row">
                    {ed ? (
                      <ClockInput
                        label="Target finishing time (m:ss)"
                        value={s.targetSeconds ?? undefined}
                        onChange={(v) => v !== undefined && r.setDraft(withTarget(s, Math.round(v)))}
                      />
                    ) : (
                      <p className="muted-note">Target {time(s.targetSeconds)}</p>
                    )}
                    <dl className="dosage compact">
                      <div>
                        <dt>Average km</dt>
                        <dd>{avg ? formatSeconds(Math.round(avg)) : '—'}</dd>
                      </div>
                      <div>
                        <dt>Average mile</dt>
                        <dd>{avg ? formatSeconds(perMile(avg)) : '—'}</dd>
                      </div>
                    </dl>
                  </div>
                  <fieldset className="chip-row" disabled={!ed}>
                    <legend>Pacing approach</legend>
                    {PROFILES.map((p) => (
                      <button
                        key={p}
                        type="button"
                        aria-pressed={s.profile === p}
                        onClick={() => r.setDraft(withTarget(s, s.targetSeconds, p))}
                      >
                        {PROFILE_LABEL[p]}
                      </button>
                    ))}
                  </fieldset>
                  {vs !== null && (
                    <p className="vs-best">
                      {vs === 0 ? 'Equal to' : `${Math.abs(vs)} s ${vs < 0 ? 'faster than' : 'slower than'}`}{' '}
                      the best recorded 5K. An ambitious objective is not evidence of current capacity, and it
                      does not change the athlete’s training pace baseline.
                    </p>
                  )}
                </>
              )}
              {s.objective === 'execution' && (
                <p className="muted-note">
                  No finishing time is prescribed. Use the cues and instructions to set how the race should be
                  run.
                </p>
              )}
              <ol className="km-plan">
                {Array.from({ length: KM }, (_, i) => (
                  <li key={i}>
                    <b className="km-label">KM {i + 1}</b>
                    {s.objective === 'time' &&
                      (ed ? (
                        <ClockInput
                          hideLabel
                          label={`Kilometer ${i + 1} split`}
                          value={s.splits[i] ?? undefined}
                          onChange={(v) =>
                            r.setDraft(withSplit(s, i, v === undefined ? null : Math.round(v)))
                          }
                        />
                      ) : (
                        <span className="km-split">{time(s.splits[i])}</span>
                      ))}
                    <label className="field km-cue">
                      <span className="visually-hidden">Kilometer {i + 1} cue</span>
                      <input
                        value={s.cues[i] ?? ''}
                        disabled={!ed}
                        onChange={(e) =>
                          r.setDraft({ ...s, cues: s.cues.map((x, j) => (j === i ? e.target.value : x)) })
                        }
                      />
                    </label>
                    {s.objective === 'time' && <small className="km-elapsed">{time(run[i])} elapsed</small>}
                  </li>
                ))}
              </ol>
              {s.objective === 'time' && (
                <p className="km-total">
                  Total planned time <b>{time(s.targetSeconds)}</b>
                </p>
              )}
            </Panel>
            <div className="lineup-side">
              <Panel title="Coaching instructions" detail="Saved with the race plan">
                <label className="field">
                  <span>Instructions</span>
                  <textarea
                    rows={4}
                    value={s.instructions}
                    disabled={!ed}
                    onChange={(e) => r.setDraft({ ...s, instructions: e.target.value })}
                    placeholder="e.g. Establish rhythm early, stay composed through the middle and compete over the final kilometer."
                  />
                </label>
              </Panel>
              <RulesPanel issues={issues} title="Race plan rules" />
            </div>
          </div>
          <LifecycleActions
            label="Race plan"
            records={{
              current: r.current,
              draft: s,
              editable: ed,
              unsaved: r.unsaved,
              actor,
              run: r.run,
              repo: c.repo,
            }}
            onSaveDraft={() => r.saveDraft(actor, 'Race strategy draft saved.')}
            issues={issues}
            noPublish
          />
          <VersionHistory versions={r.versions} />
        </>
      )}
    </div>
  );
}
