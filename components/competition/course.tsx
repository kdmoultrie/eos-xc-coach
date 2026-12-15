'use client';
// 011-C.2 Course & Environmental Intelligence (UX-008.07, UX-008-B §4). The coach records what is known
// about a course: venue, surface, named segments and observations. Course maps, GPX files, elevation and
// weather are not loaded yet and are shown as such; no time is added or subtracted for difficulty.
import { useState } from 'react';
import { Mountain, Plus, Trash2 } from 'lucide-react';
import {
  KM,
  SURFACE_LABEL,
  courseId,
  newCourse,
  validateCourse,
  type CourseSegment,
  type Surface,
} from '../../lib/competition/race';
import { SAMPLE_COACHES } from '../../lib/planning/seed';
import { Panel } from '../design';
import { MessageBanner, RulesPanel, STORE_BLOCKED, StateChip } from '../planning/records';
import {
  ActingAs,
  CompetitionTabs,
  MeetPicker,
  NotLoaded,
  STORE_LOADING,
  useCompetition,
  useVersioned,
} from './shared';

const ENV = ['Temperature', 'Humidity', 'Wind', 'Surface conditions'];

export function CourseIntelligence() {
  const c = useCompetition();
  const [actorId, setActorId] = useState(SAMPLE_COACHES[1].id);
  const actor = SAMPLE_COACHES.find((x) => x.id === actorId)!;
  const id = c.meet ? courseId(c.meet.id) : null;
  const r = useVersioned(c, 'course', id, () => (c.meet ? newCourse(c.meet) : null));
  const [selected, setSelected] = useState(0);
  if (c.state === 'blocked') return <p className="muted-note">{STORE_BLOCKED}</p>;
  if (!c.data || !c.meet) return STORE_LOADING;
  const n = r.draft;
  const issues = n ? validateCourse(n) : [];
  const setSeg = (i: number, patch: Partial<CourseSegment>) =>
    n && r.setDraft({ ...n, segments: n.segments.map((s, j) => (j === i ? { ...s, ...patch } : s)) });
  const sel = n?.segments[selected] ?? null;

  return (
    <div className="comp-page">
      <CompetitionTabs current="course" meet={c.meet.id} />
      <div className="comp-controls">
        <MeetPicker c={c} />
        <ActingAs actorId={actorId} onChange={setActorId} />
      </div>
      <MessageBanner message={r.message} />
      {!n ? (
        STORE_LOADING
      ) : (
        <div className="comp-grid wide-left">
          <Panel
            title={`Course — ${c.meet.name}`}
            icon={<Mountain size={18} />}
            detail={r.current ? `Saved · v${r.current.version}` : 'Not saved yet'}
          >
            <div className="field-row">
              <label className="field">
                <span>Venue</span>
                <input
                  value={n.venue}
                  onChange={(e) => r.setDraft({ ...n, venue: e.target.value })}
                  placeholder="Not recorded"
                />
              </label>
              <label className="field">
                <span>Surface</span>
                <select
                  value={n.surface}
                  onChange={(e) => r.setDraft({ ...n, surface: e.target.value as Surface })}
                >
                  {(Object.keys(SURFACE_LABEL) as Surface[]).map((s) => (
                    <option key={s} value={s}>
                      {SURFACE_LABEL[s]}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <div
              className="course-strip"
              role="group"
              aria-label="Course segments along 5 km"
              style={{ height: `${44 + Math.min(3, n.segments.length) * 48}px` }}
            >
              {Array.from({ length: KM }, (_, i) => (
                <span key={i} className="course-km">
                  KM {i + 1}
                </span>
              ))}
              {n.segments.map((s, i) =>
                s.fromKm < s.toKm && s.toKm <= KM ? (
                  <button
                    key={s.id}
                    type="button"
                    className="course-seg"
                    aria-pressed={i === selected}
                    style={{
                      left: `${(s.fromKm / KM) * 100}%`,
                      width: `${((s.toKm - s.fromKm) / KM) * 100}%`,
                      top: `${36 + (i % 3) * 48}px`,
                    }}
                    onClick={() => setSelected(i)}
                  >
                    {s.name || `Segment ${i + 1}`}
                  </button>
                ) : null,
              )}
            </div>
            <p className="muted-note">
              Course profile: <NotLoaded what="course maps, GPX and elevation arrive later" />
            </p>
            <h4 className="practice-subhead">Segments</h4>
            {n.segments.length === 0 && <p className="muted-note">No segments recorded.</p>}
            <ul className="course-segments">
              {n.segments.map((s, i) => (
                <li key={s.id} className={i === selected ? 'focused' : undefined}>
                  <label className="field">
                    <span>Segment {i + 1} name</span>
                    <input
                      value={s.name}
                      onChange={(e) => setSeg(i, { name: e.target.value })}
                      onFocus={() => setSelected(i)}
                    />
                  </label>
                  <label className="field">
                    <span>From km</span>
                    <input
                      type="number"
                      min={0}
                      max={KM}
                      step={0.1}
                      value={s.fromKm}
                      onChange={(e) => setSeg(i, { fromKm: Number(e.target.value) })}
                    />
                  </label>
                  <label className="field">
                    <span>To km</span>
                    <input
                      type="number"
                      min={0}
                      max={KM}
                      step={0.1}
                      value={s.toKm}
                      onChange={(e) => setSeg(i, { toKm: Number(e.target.value) })}
                    />
                  </label>
                  <label className="field course-note">
                    <span>Coaching note</span>
                    <input value={s.note} onChange={(e) => setSeg(i, { note: e.target.value })} />
                  </label>
                  <button
                    type="button"
                    className="icon-button"
                    aria-label={`Remove segment ${i + 1}`}
                    onClick={() => r.setDraft({ ...n, segments: n.segments.filter((_, j) => j !== i) })}
                  >
                    <Trash2 size={18} aria-hidden="true" />
                  </button>
                </li>
              ))}
            </ul>
            <button
              type="button"
              className="secondary"
              onClick={() => {
                const last = n.segments.at(-1)?.toKm ?? 0;
                const from = Math.min(last, KM - 1);
                r.setDraft({
                  ...n,
                  segments: [
                    ...n.segments,
                    {
                      id: `seg-${Date.now().toString(36)}`,
                      name: '',
                      fromKm: from,
                      toKm: Math.min(KM, from + 1),
                      note: '',
                    },
                  ],
                });
                setSelected(n.segments.length);
              }}
            >
              <Plus size={16} aria-hidden="true" /> Add segment
            </button>
            <label className="field">
              <span>Course observations</span>
              <textarea
                rows={3}
                value={n.observations}
                onChange={(e) => r.setDraft({ ...n, observations: e.target.value })}
              />
            </label>
            <button
              type="button"
              className="primary big"
              disabled={!r.unsaved || issues.some((x) => x.level === 'error')}
              onClick={() => r.saveDraft(actor, 'Course notes saved.')}
            >
              Save course notes
            </button>
            {r.current && <StateChip state={r.current.state} />}
          </Panel>
          <div className="lineup-side">
            <Panel title="Selected segment">
              {sel ? (
                <dl className="dosage">
                  <div>
                    <dt>{sel.name || `Segment ${selected + 1}`}</dt>
                    <dd>
                      {sel.fromKm}–{sel.toKm} km
                    </dd>
                  </div>
                  <div>
                    <dt>Coaching note</dt>
                    <dd>{sel.note || '—'}</dd>
                  </div>
                </dl>
              ) : (
                <p className="muted-note">Add a segment to describe a climb, turn or narrowing.</p>
              )}
            </Panel>
            <Panel title="Environmental information">
              <dl className="dosage">
                {ENV.map((e) => (
                  <div key={e}>
                    <dt>{e}</dt>
                    <dd>
                      <NotLoaded what="" />
                    </dd>
                  </div>
                ))}
              </dl>
            </Panel>
            <RulesPanel issues={issues} title="Course rules" />
            <small className="panel-detail">
              Course difficulty never adds or subtracts seconds from an athlete’s performance here; any
              adjustment needs a defensible method.
            </small>
          </div>
        </div>
      )}
    </div>
  );
}
