'use client';
// 011-C.3 Live Competition (UX-008-C): race-day check-in, athlete briefing, the race clock with one-tap
// checkpoint capture, live execution against the race plan, field observations, observed team
// positions, staff assignments and post-race reconciliation. Phone timing is manual timing: it is never
// official. The race day is saved on this device after every action and survives a reload or a locked
// phone; there is no multi-device sync until release 012.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import {
  ArrowUpRight,
  ClipboardCheck,
  Eye,
  Flag,
  ListChecks,
  Play,
  Route,
  Square,
  Timer as TimerIcon,
  Trophy,
  UserCheck,
  Users,
} from 'lucide-react';
import { DIVISIONS, DIVISION_LABEL, lineupCounts } from '../../lib/competition/competition';
import {
  CHECKIN_LABEL,
  CHECKPOINTS,
  OBSERVATION_TAGS,
  RECONCILE_TASKS,
  RaceDayError,
  BrowserRaceDayRepository,
  addObservation,
  capture,
  capturedCount,
  checkInAllPending,
  checkInCounts,
  checkInOf,
  closeRace,
  correctSplit,
  executionRows,
  markReviewed,
  openRaceDay,
  parseRaceTime,
  raceDayId,
  reconcileSummary,
  setCheckIn,
  setCheckpoint,
  setClock,
  setPosition,
  setStaff,
  splitOf,
  teamAtCheckpoint,
  toggleReconcile,
  type CheckIn,
  type Race,
  type RaceDay,
} from '../../lib/competition/raceday';
import { raceHistory } from '../../lib/competition/race';
import { elapsed, formatMs, formatSeconds, heartbeat, pause, reset, start } from '../../lib/execution/timer';
import { SAMPLE_COACHES } from '../../lib/planning/seed';
import { repository } from '../../lib/repository';
import { longDate } from '../../lib/snapshot';
import { Panel } from '../design';
import { STORE_BLOCKED, StateChip } from '../planning/records';
import { ActingAs, CompetitionTabs, MeetPicker, STORE_LOADING, useCompetition } from './shared';

type Mode = 'checkin' | 'timing' | 'briefing' | 'execution' | 'observations' | 'team' | 'staff' | 'reconcile';
const MODES: [Mode, string, typeof Flag][] = [
  ['checkin', 'Check-in', UserCheck],
  ['timing', 'Timing', TimerIcon],
  ['briefing', 'Briefing', Route],
  ['execution', 'Execution', Flag],
  ['observations', 'Observations', Eye],
  ['team', 'Team', Trophy],
  ['staff', 'Staff', Users],
  ['reconcile', 'Reconcile', ClipboardCheck],
];
const ROLES = ['Not assigned', 'Race oversight', 'Split capture', 'Race observations', 'Athlete preparation'];
const name = (id: string) => repository.get(id)?.name ?? id;
const coach = (id: string) => SAMPLE_COACHES.find((c) => c.id === id)?.name ?? id;
const clockTime = (iso: string) =>
  new Date(iso).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', second: '2-digit' });
const sec = (s: number | null | undefined) => (s === null || s === undefined ? '—' : formatSeconds(s));
const ms = (v: number | null | undefined) => (v === null || v === undefined ? '—' : formatMs(v));

type Msg = { tone: 'ok' | 'error'; text: string } | null;

function useRaceDay(meetId: string | undefined) {
  const repo = useMemo(() => new BrowserRaceDayRepository(), []);
  const [day, setDay] = useState<RaceDay | null | undefined>(undefined);
  const [status, setStatus] = useState<'idle' | 'saved' | 'error'>('idle');
  useEffect(() => {
    if (!meetId) return;
    const load = () => void repo.get(raceDayId(meetId)).then((d) => setDay(d ?? null));
    load();
    const onShow = () => document.visibilityState === 'visible' && load();
    document.addEventListener('visibilitychange', onShow);
    return () => document.removeEventListener('visibilitychange', onShow);
  }, [meetId, repo]);
  const commit = useCallback(
    async (next: RaceDay) => {
      setDay(next);
      try {
        await repo.save(next);
        setStatus('saved');
      } catch {
        setStatus('error');
      }
    },
    [repo],
  );
  const discard = async () => {
    if (!meetId) return;
    await repo.remove(raceDayId(meetId));
    setDay(null);
  };
  return { day, commit, status, discard };
}

export function LiveCompetition() {
  const c = useCompetition();
  const rd = useRaceDay(c.meet?.id);
  const [actorId, setActorId] = useState(SAMPLE_COACHES[1].id);
  const [raceKey, setRaceKey] = useState<string | null>(null);
  const [mode, setMode] = useState<Mode>('checkin');
  const [msg, setMsg] = useState<Msg>(null);
  const [now, setNow] = useState(() => Date.now());
  const actor = SAMPLE_COACHES.find((x) => x.id === actorId)!;
  const day = rd.day;
  const key = day ? (raceKey && day.races[raceKey] ? raceKey : day.order[0]) : null;
  const race = day && key ? day.races[key] : null;

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 100);
    return () => clearInterval(t);
  }, []);
  // Heartbeat while the race clock runs, so a locked phone shows up as a gap on later captures.
  const latest = useRef<RaceDay | null | undefined>(day);
  latest.current = day;
  const commitRef = useRef(rd.commit);
  commitRef.current = rd.commit;
  const runningKeys = day ? day.order.filter((k) => day.races[k].clock.running).join(',') : '';
  useEffect(() => {
    if (!runningKeys) return;
    const t = setInterval(() => {
      let d = latest.current;
      if (!d) return;
      for (const k of runningKeys.split(','))
        if (d.races[k].clock.running) d = setClock(d, k, heartbeat(d.races[k].clock, Date.now()));
      void commitRef.current(d);
    }, 5000);
    return () => clearInterval(t);
  }, [runningKeys]);

  if (c.state === 'blocked') return <p className="muted-note">{STORE_BLOCKED}</p>;
  if (!c.data || !c.meet || day === undefined) return STORE_LOADING;
  const meet = c.meet;

  const act = async (f: () => RaceDay, ok = '') => {
    try {
      await rd.commit(f());
      setMsg(ok ? { tone: 'ok', text: ok } : null);
    } catch (e) {
      setMsg({ tone: 'error', text: e instanceof RaceDayError ? e.message : (e as Error).message });
    }
  };
  const at = () => new Date().toISOString();

  // ---------- Not opened yet ----------
  if (!day) {
    const lineups = DIVISIONS.map((d) => ({ d, v: c.lineupOf(meet.id, d) }));
    const roster = repository.list();
    return (
      <div className="comp-page">
        <CompetitionTabs current="live" meet={meet.id} />
        <div className="comp-controls">
          <MeetPicker c={c} />
          <ActingAs actorId={actorId} onChange={setActorId} />
        </div>
        {msg && <p className={`builder-message ${msg.tone}`}>{msg.text}</p>}
        <Panel
          title="Live Competition"
          icon={<Flag size={18} />}
          detail={`${meet.name} · ${longDate(meet.date!)}`}
          className="live-launch"
        >
          <p>
            Race day runs from the competition’s lineups. Entries are copied when race day opens, so a later
            lineup revision does not change who was entered.
          </p>
          <dl className="dosage">
            {lineups.map(({ d, v }) => {
              const n = lineupCounts(v?.content ?? null, roster);
              return (
                <div key={d}>
                  <dt>{DIVISION_LABEL[d]} lineup</dt>
                  <dd>
                    {v ? (
                      <>
                        {n.varsity} varsity · {n.jv} JV <StateChip state={v.state} />
                      </>
                    ) : (
                      'No lineup'
                    )}
                  </dd>
                </div>
              );
            })}
          </dl>
          <button
            type="button"
            className="primary big"
            onClick={() =>
              act(
                () =>
                  openRaceDay(
                    { id: meet.id, name: meet.name, date: meet.date! },
                    lineups.flatMap((l) => (l.v ? [{ content: l.v.content, version: l.v.version }] : [])),
                    actor.id,
                    at(),
                  ),
                'Race day opened. Records are saved on this device.',
              )
            }
          >
            <Play size={18} aria-hidden="true" /> Open race day
          </button>
          {lineups.every((l) => !l.v) && (
            <Link className="text-action" href={`/competition/lineup-builder/?meet=${meet.id}`}>
              Build a lineup first <ArrowUpRight size={14} aria-hidden="true" />
            </Link>
          )}
        </Panel>
      </div>
    );
  }

  const r = race!;
  const counts = checkInCounts(r);
  const locked = r.status === 'closed';

  return (
    <div className="comp-page live-comp">
      <CompetitionTabs current="live" meet={meet.id} />
      <section className="comp-hero race-hero" aria-label="Race day">
        <div>
          <span className="live-badge">Live competition · {longDate(meet.date!)}</span>
          <h3 className="live-title">{meet.name}</h3>
          <small>
            Priority {meet.priority} · {r.label}
            {r.startTime ? ` · ${r.startTime} start` : ''}
          </small>
        </div>
        <div className="comp-countdown">
          <b className="race-clock-small">{formatMs(elapsed(r.clock, now))}</b>
          <small>
            {r.clock.running
              ? 'Race clock running'
              : r.clock.accumulatedMs
                ? 'Race clock stopped'
                : 'Race clock not started'}
          </small>
        </div>
        <dl className="live-counts race-counts">
          <div>
            <dt>Entered</dt>
            <dd>{counts.entered}</dd>
          </div>
          <div>
            <dt>Checked in</dt>
            <dd>{counts.checkedIn}</dd>
          </div>
          <div>
            <dt>Pending</dt>
            <dd>{counts.pending}</dd>
          </div>
        </dl>
      </section>

      <div className="group-switcher race-switcher" role="group" aria-label="Race">
        {day.order.map((k) => {
          const x = day.races[k];
          const n = checkInCounts(x);
          return (
            <button key={k} type="button" aria-pressed={k === key} onClick={() => setRaceKey(k)}>
              <b>{x.label}</b>
              <small>
                {n.checkedIn}/{n.entered} checked in
                {x.status === 'closed' ? ' · closed' : x.clock.running ? ' · running' : ''}
              </small>
            </button>
          );
        })}
      </div>

      <div className="live-modes">
        <div className="mode-tabs" role="tablist" aria-label="Race-day tools">
          {MODES.map(([m, label, Icon]) => (
            <button key={m} type="button" role="tab" aria-selected={mode === m} onClick={() => setMode(m)}>
              <Icon size={16} aria-hidden="true" /> {label}
            </button>
          ))}
        </div>
        <ActingAs actorId={actorId} onChange={setActorId} />
      </div>
      <p className="save-status" role="status">
        {locked
          ? 'Race closed · records locked'
          : rd.status === 'error'
            ? 'Not saved: storage unavailable'
            : rd.status === 'saved'
              ? 'Saved on this device'
              : 'Nothing changed yet'}
        {' · manual phone timing, not official'}
      </p>
      {msg && <p className={`builder-message ${msg.tone}`}>{msg.text}</p>}

      {mode === 'checkin' && (
        <CheckInPanel
          r={r}
          locked={locked}
          onSet={(id, s) => act(() => setCheckIn(day, r.key, id, s, actor.id, at()))}
          onAll={() =>
            act(() => checkInAllPending(day, r.key, actor.id, at()), 'Pending athletes checked in.')
          }
        />
      )}
      {mode === 'timing' && (
        <TimingPanel
          day={day}
          r={r}
          now={now}
          locked={locked}
          actorId={actor.id}
          act={act}
          onBrief={(id) => {
            setMode('briefing');
            c.select({ athlete: id });
          }}
        />
      )}
      {mode === 'briefing' && <BriefingPanel r={r} c={c} meetId={meet.id} />}
      {mode === 'execution' && <ExecutionPanel r={r} c={c} meetId={meet.id} />}
      {mode === 'observations' && (
        <ObservationPanel
          r={r}
          locked={locked}
          onSave={(o) => act(() => addObservation(day, r.key, o, actor.id, at()), 'Observation saved.')}
        />
      )}
      {mode === 'team' && (
        <TeamPanel
          r={r}
          locked={locked}
          onSet={(cp, id, p) => act(() => setPosition(day, r.key, cp, id, p))}
        />
      )}
      {mode === 'staff' && (
        <StaffPanel day={day} onSave={(s) => act(() => setStaff(day, s), 'Staff assignments saved.')} />
      )}
      {mode === 'reconcile' && (
        <ReconcilePanel
          r={r}
          locked={locked}
          onToggle={(t, d) => act(() => toggleReconcile(day, r.key, t, d, actor.id, at()))}
          onClose={() =>
            act(
              () => closeRace(day, r.key, actor.id, at()),
              `${r.label} closed. Records are kept for Post-Race Review.`,
            )
          }
        />
      )}

      <div className="live-foot">
        <small className="review-only">
          Fictional athletes. Records stay on this device; multi-coach sync and official results arrive in
          later releases.
        </small>
        <button type="button" className="secondary" onClick={() => void rd.discard()}>
          Discard race day (review only)
        </button>
      </div>
    </div>
  );
}

// ---------- Check-in ----------

function CheckInPanel({
  r,
  locked,
  onSet,
  onAll,
}: {
  r: Race;
  locked: boolean;
  onSet: (id: string, s: CheckIn) => void;
  onAll: () => void;
}) {
  const [filter, setFilter] = useState<'all' | 'pending' | 'checkedIn'>('all');
  const n = checkInCounts(r);
  const ids = r.entered.filter((id) => filter === 'all' || checkInOf(r, id) === filter);
  return (
    <Panel
      title={`Athlete check-in — ${r.label}`}
      icon={<UserCheck size={18} />}
      detail={`${n.checkedIn}/${n.entered} checked in`}
    >
      <dl className="lineup-counts checkin-counts">
        {(['checkedIn', 'pending', 'withdrawn', 'absent'] as CheckIn[]).map((s) => (
          <div key={s}>
            <dt>{CHECKIN_LABEL[s]}</dt>
            <dd>{n[s]}</dd>
          </div>
        ))}
      </dl>
      <div className="chip-row" role="group" aria-label="Show">
        {(
          [
            ['all', 'All'],
            ['pending', 'Pending'],
            ['checkedIn', 'Checked in'],
          ] as const
        ).map(([v, l]) => (
          <button key={v} type="button" aria-pressed={filter === v} onClick={() => setFilter(v)}>
            {l}
          </button>
        ))}
      </div>
      <ul className="attendance-list">
        {ids.map((id) => {
          const st = checkInOf(r, id);
          return (
            <li key={id} className={`att-${st}`}>
              <span>
                <b>{name(id)}</b>
                <small>{CHECKIN_LABEL[st]}</small>
              </span>
              <select
                aria-label={`${name(id)} check-in`}
                value={st}
                disabled={locked}
                onChange={(e) => onSet(id, e.target.value as CheckIn)}
              >
                {(Object.keys(CHECKIN_LABEL) as CheckIn[]).map((s) => (
                  <option key={s} value={s}>
                    {CHECKIN_LABEL[s]}
                  </option>
                ))}
              </select>
            </li>
          );
        })}
      </ul>
      <button type="button" className="primary big" disabled={locked || n.pending === 0} onClick={onAll}>
        <ListChecks size={18} aria-hidden="true" /> Check in all pending athletes
      </button>
      <small className="panel-detail">
        Arrival does not establish eligibility or medical clearance; those are separate records and are not
        verified here.
      </small>
    </Panel>
  );
}

// ---------- Timing ----------

function TimingPanel({
  day,
  r,
  now,
  locked,
  actorId,
  act,
  onBrief,
}: {
  day: RaceDay;
  r: Race;
  now: number;
  locked: boolean;
  actorId: string;
  act: (f: () => RaceDay, ok?: string) => Promise<void>;
  onBrief: (id: string) => void;
}) {
  const [confirmStop, setConfirmStop] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const [editing, setEditing] = useState<string | null>(null);
  const [text, setText] = useState('');
  const [reason, setReason] = useState('');
  const [last, setLast] = useState<string | null>(null);
  const cp = r.checkpoint;
  const started = r.clock.running || r.clock.accumulatedMs > 0;
  const anyCapture = Object.values(r.splits).some((x) => Object.keys(x).length);
  const cpLabel = CHECKPOINTS[cp];
  const order = [...r.entered].sort((a, b) => {
    // Captured athletes move to the bottom in capture order so the next runners stay near the thumb.
    const sa = splitOf(r, a, cp);
    const sb = splitOf(r, b, cp);
    if (!!sa !== !!sb) return sa ? 1 : -1;
    if (sa && sb) return sa.capturedAt - sb.capturedAt;
    return 0;
  });

  return (
    <Panel
      title={`Race timing — ${r.label}`}
      icon={<TimerIcon size={18} />}
      detail="Manual phone timing, not official"
      className="race-timing"
    >
      <div className="timer-face race-face" aria-live="off">
        <small>Elapsed race time</small>
        <b>{formatMs(elapsed(r.clock, now))}</b>
        {r.clock.gaps.length > 0 && (
          <span className="timer-warn">
            The phone was away while timing: captures right after are flagged for review
          </span>
        )}
      </div>
      {!locked && (
        <div className="timer-controls">
          {!r.clock.running ? (
            <button
              type="button"
              className="primary big"
              onClick={() =>
                act(
                  () =>
                    setClock(day, r.key, start(r.clock, Date.now()), {
                      by: actorId,
                      at: new Date().toISOString(),
                    }),
                  started ? 'Race clock resumed.' : 'Race clock started.',
                )
              }
            >
              <Play size={20} aria-hidden="true" /> {started ? 'Resume race clock' : 'Start race clock'}
            </button>
          ) : (
            <button
              type="button"
              className="secondary stop-clock"
              onClick={() => {
                if (!confirmStop) return setConfirmStop(true);
                setConfirmStop(false);
                void act(() => setClock(day, r.key, pause(r.clock, Date.now())), 'Race clock stopped.');
              }}
            >
              <Square size={16} aria-hidden="true" />{' '}
              {confirmStop ? 'Tap again to stop the race clock' : 'Stop race clock'}
            </button>
          )}
          {!r.clock.running && started && !anyCapture && (
            <button
              type="button"
              className="secondary"
              onClick={() => {
                if (!confirmReset) return setConfirmReset(true);
                setConfirmReset(false);
                void act(() => setClock(day, r.key, reset(r.clock)), 'Race clock reset.');
              }}
            >
              {confirmReset ? 'Tap again to reset' : 'Reset clock'}
            </button>
          )}
        </div>
      )}

      <div className="checkpoint-tabs" role="group" aria-label="Active checkpoint">
        {CHECKPOINTS.map((label, i) => (
          <button
            key={label}
            type="button"
            aria-pressed={i === cp}
            onClick={() => act(() => setCheckpoint(day, r.key, i))}
          >
            <b>{label === 'Finish' ? 'FIN' : label.replace(' km', 'K')}</b>
            <small>
              {capturedCount(r, i)}/{r.entered.length}
            </small>
          </button>
        ))}
      </div>

      <ul className="capture-list">
        {order.map((id) => {
          const st = checkInOf(r, id);
          const s = splitOf(r, id, cp);
          const prev = cp > 0 ? splitOf(r, id, cp - 1) : null;
          const out = st === 'withdrawn' || st === 'absent';
          return (
            <li key={id} className={s ? 'captured' : out ? 'out' : undefined}>
              <button
                type="button"
                className="capture-name"
                onClick={() => onBrief(id)}
                aria-label={`${name(id)} race plan`}
              >
                <b>{name(id)}</b>
                <small>
                  {out
                    ? CHECKIN_LABEL[st]
                    : s
                      ? s.ms === null
                        ? 'Voided'
                        : `${cpLabel} · ${s.review === 'reviewed' ? 'reviewed' : 'manual'}${s.corrections.length ? ' · corrected' : ''}${s.afterGap ? ' · review' : ''}`
                      : 'Awaiting capture'}
                  {prev?.ms != null && ` · ${CHECKPOINTS[cp - 1]} ${formatMs(prev.ms)}`}
                </small>
              </button>
              {s ? (
                <button
                  type="button"
                  className="capture-time"
                  aria-label={`${name(id)} ${cpLabel} ${s.ms === null ? 'voided' : formatMs(s.ms)}: correct`}
                  disabled={locked}
                  onClick={() => {
                    setEditing(editing === id ? null : id);
                    setText(s.ms === null ? '' : formatMs(s.ms));
                    setReason('');
                  }}
                >
                  {s.ms === null ? 'Voided' : formatMs(s.ms)}
                </button>
              ) : (
                <button
                  type="button"
                  className="primary capture-btn"
                  disabled={locked || out || !started}
                  aria-label={`Capture ${name(id)} at ${cpLabel}`}
                  onClick={() => {
                    const t = Date.now();
                    const e = elapsed(r.clock, t);
                    setLast(`${name(id)} · ${cpLabel} · ${formatMs(e)}`);
                    void act(() => capture(day, r.key, id, e, t, actorId));
                    if (typeof navigator !== 'undefined' && 'vibrate' in navigator) navigator.vibrate?.(15);
                  }}
                >
                  Capture
                </button>
              )}
              {editing === id && s && (
                <div className="correct-form">
                  <label className="field">
                    <span>Corrected time (m:ss.t)</span>
                    <input
                      value={text}
                      onChange={(e) => setText(e.target.value)}
                      inputMode="decimal"
                      aria-invalid={text !== '' && parseRaceTime(text) === undefined}
                    />
                  </label>
                  <label className="field">
                    <span>Reason</span>
                    <input
                      value={reason}
                      onChange={(e) => setReason(e.target.value)}
                      placeholder="e.g. Tapped late"
                    />
                  </label>
                  <div className="timer-secondary">
                    <button
                      type="button"
                      className="primary"
                      disabled={parseRaceTime(text) === undefined || !reason.trim()}
                      onClick={() => {
                        setEditing(null);
                        void act(
                          () =>
                            correctSplit(
                              day,
                              r.key,
                              id,
                              cp,
                              parseRaceTime(text)!,
                              reason,
                              actorId,
                              new Date().toISOString(),
                            ),
                          'Correction saved; the original time is kept.',
                        );
                      }}
                    >
                      Save correction
                    </button>
                    <button
                      type="button"
                      className="secondary"
                      disabled={!reason.trim()}
                      onClick={() => {
                        setEditing(null);
                        void act(
                          () =>
                            correctSplit(day, r.key, id, cp, null, reason, actorId, new Date().toISOString()),
                          'Capture voided; the original time is kept.',
                        );
                      }}
                    >
                      Void capture
                    </button>
                  </div>
                  <small className="muted-note">
                    First captured {formatMs(s.originalMs)} by {coach(s.by)}
                    {s.corrections
                      .map(
                        (x) =>
                          ` · ${x.toMs === null ? 'voided' : formatMs(x.toMs)} by ${coach(x.by)} (${x.reason})`,
                      )
                      .join('')}
                  </small>
                </div>
              )}
            </li>
          );
        })}
      </ul>
      {last && (
        <p className="last-action" role="status">
          Last capture: {last}
        </p>
      )}
      {!locked && capturedCount(r, cp) > 0 && (
        <button
          type="button"
          className="secondary"
          onClick={() => act(() => markReviewed(day, r.key, cp), `${cpLabel} captures marked reviewed.`)}
        >
          Mark {cpLabel} captures reviewed
        </button>
      )}
      <small className="panel-detail">
        The clock is stored as clock readings, so changing pages, reloading or locking the phone does not
        reset it. Tap a name for the race plan; tap a time to correct it.
      </small>
    </Panel>
  );
}

// ---------- Briefing and execution ----------

function useAthlete(r: Race, c: ReturnType<typeof useCompetition>) {
  return r.entered.includes(c.athlete ?? '') ? c.athlete! : r.entered[0];
}

function AthleteSelect({ r, c, value }: { r: Race; c: ReturnType<typeof useCompetition>; value: string }) {
  return (
    <label className="field inline">
      <span>Athlete</span>
      <select value={value} onChange={(e) => c.select({ athlete: e.target.value })}>
        {r.entered.map((id) => (
          <option key={id} value={id}>
            {name(id)}
          </option>
        ))}
      </select>
    </label>
  );
}

function BriefingPanel({ r, c, meetId }: { r: Race; c: ReturnType<typeof useCompetition>; meetId: string }) {
  const id = useAthlete(r, c);
  const a = repository.get(id)!;
  const plan = c.strategiesFor(meetId).find((v) => v.content.athleteId === id) ?? null;
  const s = plan?.content;
  return (
    <Panel title="Athlete race briefing" icon={<Route size={18} />} detail={`${a.group} · ${r.label}`}>
      <AthleteSelect r={r} c={c} value={id} />
      <div className="lineup-focus">
        <div>
          <h3 className="live-title">{a.name}</h3>
          <small>Best recorded 5K {sec(raceHistory(a).best)}</small>
        </div>
      </div>
      {!s ? (
        <p className="muted-note">
          No race plan for this athlete.{' '}
          <Link href={`/competition/race-strategy/?meet=${meetId}&division=${r.division}&athlete=${id}`}>
            Create one in Race Strategy
          </Link>
        </p>
      ) : (
        <>
          <p>
            <b>{s.objective === 'time' ? `Race objective ${sec(s.targetSeconds)}` : 'Execution objective'}</b>{' '}
            {s.objective === 'time' &&
              `· ${s.profile === 'even' ? 'Even' : s.profile === 'progressive' ? 'Progressive' : 'Controlled start'} pacing`}{' '}
            <StateChip state={plan!.state} />
          </p>
          <ol className="brief-plan">
            {s.cues.map((cue, i) => (
              <li key={i}>
                <b>{i + 1}</b>
                <span>
                  Kilometer {i + 1}
                  <small>{cue}</small>
                </span>
                <b>{sec(s.splits[i])}</b>
              </li>
            ))}
          </ol>
          {s.instructions && <p className="vs-best">{s.instructions}</p>}
          <Link
            className="text-action"
            href={`/competition/race-strategy/?meet=${meetId}&division=${r.division}&athlete=${id}`}
          >
            Open in Race Strategy (revisions keep the original) <ArrowUpRight size={14} aria-hidden="true" />
          </Link>
        </>
      )}
    </Panel>
  );
}

function ExecutionPanel({ r, c, meetId }: { r: Race; c: ReturnType<typeof useCompetition>; meetId: string }) {
  const id = useAthlete(r, c);
  const plan = c.strategiesFor(meetId).find((v) => v.content.athleteId === id)?.content ?? null;
  const rows = executionRows(r, id, plan?.objective === 'time' ? plan.splits : null);
  const valid = rows.filter((x) => x.observedMs !== null).length;
  return (
    <Panel
      title="Live race execution"
      icon={<Flag size={18} />}
      detail={`${valid}/${CHECKPOINTS.length} observations`}
    >
      <AthleteSelect r={r} c={c} value={id} />
      <p className="muted-note">
        {plan?.objective === 'time'
          ? `Race objective ${sec(plan.targetSeconds)}`
          : plan
            ? 'Execution objective: no time plan to compare'
            : 'No race plan: observed splits only'}
      </p>
      <table className="prescriptions exec-table">
        <thead>
          <tr>
            <th scope="col">Checkpoint</th>
            <th scope="col">Plan</th>
            <th scope="col">Observed</th>
            <th scope="col">Against plan</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((x) => (
            <tr key={x.checkpoint}>
              <th scope="row">{x.checkpoint}</th>
              <td>{x.plannedMs === null ? '—' : formatSeconds(x.plannedMs / 1000)}</td>
              <td>{ms(x.observedMs)}</td>
              <td className={x.diff === null ? undefined : x.diff > 0 ? 'behind' : 'ahead'}>
                {x.diff === null
                  ? '—'
                  : x.diff === 0
                    ? 'On plan'
                    : `${x.diff > 0 ? '+' : '−'}${Math.abs(x.diff)} s`}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <small className="panel-detail">
        Missing splits are not estimated. Being ahead of a pacing plan is not the same as racing better:
        terrain, tactics and timing reliability matter.
      </small>
    </Panel>
  );
}

// ---------- Observations ----------

function ObservationPanel({
  r,
  locked,
  onSave,
}: {
  r: Race;
  locked: boolean;
  onSave: (o: { athleteId: string; checkpoint: number; tags: string[]; note: string }) => Promise<void>;
}) {
  const [athlete, setAthlete] = useState(r.entered[0]);
  const [cp, setCp] = useState(r.checkpoint);
  const [tags, setTags] = useState<string[]>([]);
  const [note, setNote] = useState('');
  return (
    <div className="comp-grid">
      <Panel title="Capture race observation" icon={<Eye size={18} />}>
        <label className="field">
          <span>Athlete</span>
          <select value={athlete} onChange={(e) => setAthlete(e.target.value)}>
            {r.entered.map((id) => (
              <option key={id} value={id}>
                {name(id)}
              </option>
            ))}
          </select>
        </label>
        <fieldset className="chip-row">
          <legend>Course location</legend>
          {CHECKPOINTS.map((l, i) => (
            <button key={l} type="button" aria-pressed={cp === i} onClick={() => setCp(i)}>
              {l}
            </button>
          ))}
        </fieldset>
        <fieldset className="chip-row">
          <legend>Quick observation tags</legend>
          {OBSERVATION_TAGS.map((t) => (
            <button
              key={t}
              type="button"
              aria-pressed={tags.includes(t)}
              onClick={() => setTags(tags.includes(t) ? tags.filter((x) => x !== t) : [...tags, t])}
            >
              {t}
            </button>
          ))}
        </fieldset>
        <label className="field">
          <span>Additional coaching notes</span>
          <textarea rows={2} value={note} onChange={(e) => setNote(e.target.value)} />
        </label>
        <button
          type="button"
          className="primary big"
          disabled={locked || (!tags.length && !note.trim())}
          onClick={async () => {
            await onSave({ athleteId: athlete, checkpoint: cp, tags, note });
            setTags([]);
            setNote('');
          }}
        >
          Save observation
        </button>
      </Panel>
      <Panel title={`Observation log (${r.observations.length})`} detail={r.label}>
        {r.observations.length === 0 ? (
          <p className="muted-note">No observations captured yet.</p>
        ) : (
          <ul className="obs-log">
            {[...r.observations].reverse().map((o) => (
              <li key={o.id}>
                <b>
                  {name(o.athleteId)} · {CHECKPOINTS[o.checkpoint]}
                </b>
                <span>{[...o.tags, o.note].filter(Boolean).join(' · ')}</span>
                <small>
                  {coach(o.by)} · {clockTime(o.at)}
                </small>
              </li>
            ))}
          </ul>
        )}
        <small className="panel-detail">
          Observations are a coach’s notes, not diagnoses or physiological assessments.
        </small>
      </Panel>
    </div>
  );
}

// ---------- Team positions ----------

function TeamPanel({
  r,
  locked,
  onSet,
}: {
  r: Race;
  locked: boolean;
  onSet: (cp: number, id: string, place: number | null) => void;
}) {
  const [cp, setCp] = useState(r.checkpoint);
  const t = teamAtCheckpoint(r, cp);
  return (
    <Panel
      title={`Live team positions — ${r.label}`}
      icon={<Trophy size={18} />}
      detail={`Observed at ${CHECKPOINTS[cp]}`}
    >
      <div className="chip-row" role="group" aria-label="Checkpoint">
        {CHECKPOINTS.map((l, i) => (
          <button key={l} type="button" aria-pressed={cp === i} onClick={() => setCp(i)}>
            {l}
          </button>
        ))}
      </div>
      <dl className="lineup-counts">
        <div>
          <dt>Provisional points</dt>
          <dd>{t.points ?? '—'}</dd>
        </div>
        <div>
          <dt>First-to-fifth gap</dt>
          <dd>{t.gapMs === null ? '—' : formatMs(t.gapMs)}</dd>
        </div>
      </dl>
      <ul className="supp-rows">
        {r.entered.map((id) => (
          <li key={id}>
            <span>
              <b>{name(id)}</b>
              <small>
                {splitOf(r, id, cp)?.ms != null
                  ? `${CHECKPOINTS[cp]} ${formatMs(splitOf(r, id, cp)!.ms!)}`
                  : 'No capture'}
              </small>
            </span>
            <label className="field">
              <span className="visually-hidden">{name(id)} observed place</span>
              <input
                type="number"
                min={1}
                inputMode="numeric"
                disabled={locked}
                value={r.positions[cp]?.[id] ?? ''}
                placeholder="Place"
                onChange={(e) =>
                  onSet(cp, id, e.target.value === '' ? null : Math.round(Number(e.target.value)))
                }
              />
            </label>
          </li>
        ))}
      </ul>
      <small className="panel-detail">
        Places are what a coach observed. Without a verified full-field scoring feed, team rank cannot be
        established from these observations.
      </small>
    </Panel>
  );
}

// ---------- Staff ----------

function StaffPanel({ day, onSave }: { day: RaceDay; onSave: (s: RaceDay['staff']) => void }) {
  const [rows, setRows] = useState(() =>
    SAMPLE_COACHES.map(
      (c) =>
        day.staff.find((s) => s.coachId === c.id) ?? { coachId: c.id, role: 'Not assigned', location: '' },
    ),
  );
  return (
    <Panel title="Coaching assignments" icon={<Users size={18} />} detail={day.competitionName}>
      <ul className="staff-rows">
        {rows.map((row, i) => (
          <li key={row.coachId}>
            <b>{coach(row.coachId)}</b>
            <label className="field">
              <span>Responsibility</span>
              <select
                value={row.role}
                onChange={(e) => setRows(rows.map((x, j) => (j === i ? { ...x, role: e.target.value } : x)))}
              >
                {ROLES.map((r) => (
                  <option key={r}>{r}</option>
                ))}
              </select>
            </label>
            <label className="field">
              <span>Location</span>
              <input
                value={row.location}
                placeholder="e.g. 1 km checkpoint"
                onChange={(e) =>
                  setRows(rows.map((x, j) => (j === i ? { ...x, location: e.target.value } : x)))
                }
              />
            </label>
          </li>
        ))}
      </ul>
      <button type="button" className="primary" onClick={() => onSave(rows)}>
        Save assignments
      </button>
      <dl className="dosage">
        {['Athlete check-ins', 'Checkpoint timing', 'Race observations', 'Finish records'].map((x) => (
          <div key={x}>
            <dt>{x}</dt>
            <dd>This device only</dd>
          </div>
        ))}
      </dl>
      <small className="panel-detail">
        Every record keeps the coach and time it was made. Sharing records between coaches’ phones needs the
        server release (012). The head coach keeps authority over lineups, official submissions and coaching
        decisions.
      </small>
    </Panel>
  );
}

// ---------- Reconciliation ----------

function ReconcilePanel({
  r,
  locked,
  onToggle,
  onClose,
}: {
  r: Race;
  locked: boolean;
  onToggle: (t: string, d: boolean) => void;
  onClose: () => void;
}) {
  const s = reconcileSummary(r);
  const [confirm, setConfirm] = useState(false);
  return (
    <Panel
      title={`Post-race reconciliation — ${r.label}`}
      icon={<ClipboardCheck size={18} />}
      detail={`${s.done}/${s.total} checked`}
      className="race-reconcile"
    >
      <dl className="live-counts small summary-counts">
        <div>
          <dt>Started</dt>
          <dd>{s.started}</dd>
        </div>
        <div>
          <dt>Finish captured</dt>
          <dd>{s.finished}</dd>
        </div>
        <div>
          <dt>Finish missing</dt>
          <dd>{s.missingFinish.length}</dd>
        </div>
        <div>
          <dt>Finish times not reviewed</dt>
          <dd>{s.unreviewed.length}</dd>
        </div>
      </dl>
      {s.missingFinish.length > 0 && (
        <p className="timer-warn">
          No finish time: {s.missingFinish.map(name).join(', ')}. Missing times stay missing.
        </p>
      )}
      {s.pending.length > 0 && (
        <p className="timer-warn">Still pending check-in: {s.pending.map(name).join(', ')}.</p>
      )}
      <ul className="prep-list">
        {RECONCILE_TASKS.map((t) => {
          const st = r.reconcile[t.id];
          return (
            <li key={t.id} className={st?.done ? 'done' : undefined}>
              <label className="prep-check">
                <input
                  type="checkbox"
                  checked={!!st?.done}
                  disabled={locked}
                  onChange={(e) => onToggle(t.id, e.target.checked)}
                />
                <span>
                  <b>{t.label}</b>
                  <small>{t.detail}</small>
                  {st && (
                    <small className="prep-who">
                      {st.done ? 'Checked' : 'Unchecked'} by {coach(st.by)}
                    </small>
                  )}
                </span>
              </label>
            </li>
          );
        })}
      </ul>
      <p className="muted-note">
        Official results: pending. Checking the list does not verify official results or resolve
        discrepancies.
      </p>
      {locked ? (
        <div className="closed-note">
          <b>Race closed</b>
          <span>Closed by {coach(r.closed!.by)}. Records are kept for Post-Race Review (011-I).</span>
        </div>
      ) : !confirm ? (
        <button
          type="button"
          className="primary big"
          disabled={s.done < s.total}
          onClick={() => setConfirm(true)}
        >
          Review and close race record
        </button>
      ) : (
        <div className="adjust-confirm">
          <p>Close {r.label}? Captures and check-ins can no longer change.</p>
          <button type="button" className="primary big" onClick={onClose}>
            Close race record
          </button>
          <button type="button" className="secondary" onClick={() => setConfirm(false)}>
            Back
          </button>
        </div>
      )}
    </Panel>
  );
}
