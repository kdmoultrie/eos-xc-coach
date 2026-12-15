'use client';
// 009.3 supplemental execution (UX-006.10): strength, plyometrics and recovery recorded per athlete.
// Nothing is filled in for an athlete until the coach records it: marking a component done for some
// athletes never creates results for the others.
import { useState } from 'react';
import { Dumbbell, Save } from 'lucide-react';
import type { TrainingGroup } from '../../lib/domain/types';
import { repository } from '../../lib/repository';
import {
  recordSupplemental,
  type PracticeSession,
  type SupplementalStatus,
} from '../../lib/execution/session';
import type { Actor } from '../../lib/planning/lifecycle';
import { Panel } from '../design';
import { NumberInput } from '../planning/fields';

const name = (id: string) => repository.get(id)?.name ?? id;
const KIND_LABEL = { strength: 'Strength', plyometrics: 'Plyometrics', recovery: 'Recovery' } as const;
const STATUS: { v: SupplementalStatus; label: string }[] = [
  { v: 'completed', label: 'As prescribed' },
  { v: 'partial', label: 'Partial' },
  { v: 'notCompleted', label: 'Not done' },
];

export function Supplemental({
  session,
  group,
  ids,
  actor,
  commit,
}: {
  session: PracticeSession;
  group: TrainingGroup;
  ids: string[];
  actor: Actor;
  commit: (s: PracticeSession, ok: string) => Promise<void>;
}) {
  const comps = session.practice.components.filter(
    (c) => c.kind === 'strength' || c.kind === 'plyometrics' || c.kind === 'recovery',
  );
  const [compId, setCompId] = useState(comps[0]?.id ?? '');
  const [draft, setDraft] = useState<Record<string, { status?: SupplementalStatus; amount?: number }>>({});
  if (!comps.length)
    return <p className="muted-note">This practice has no strength, plyometric or recovery components.</p>;
  if (!ids.length)
    return <p className="muted-note">Record attendance first: no athletes in this group are present.</p>;
  const comp = comps.find((c) => c.id === compId) ?? comps[0];
  const unit = comp.kind === 'plyometrics' ? 'events' : 'min';
  const prescribed = comp.kind === 'plyometrics' ? comp.events : comp.minutes;
  const done = ids.filter((id) => session.supplemental[id]?.[comp.id]).length;
  const chosen = ids.filter((id) => draft[id]?.status);
  return (
    <Panel
      title={`Practice components — ${group}`}
      icon={<Dumbbell size={18} />}
      detail={`${done}/${ids.length} recorded`}
      className="supplemental"
    >
      <div className="component-tabs" role="tablist" aria-label="Components">
        {comps.map((c) => (
          <button
            key={c.id}
            type="button"
            role="tab"
            aria-selected={c.id === comp.id}
            onClick={() => {
              setCompId(c.id);
              setDraft({});
            }}
          >
            <b>{KIND_LABEL[c.kind as keyof typeof KIND_LABEL]}</b>
            <small>
              {c.text}
              {c.minutes ? ` · ${c.minutes} min` : ''}
              {c.events ? ` · ${c.events} events` : ''}
            </small>
          </button>
        ))}
      </div>
      <ul className="supp-rows">
        {ids.map((id) => {
          const saved = session.supplemental[id]?.[comp.id];
          const d = draft[id] ?? {};
          return (
            <li key={id}>
              <span>
                <b>{name(id)}</b>
                <small>
                  {saved
                    ? `Saved: ${STATUS.find((s) => s.v === saved.status)?.label}${saved.minutes !== undefined ? ` · ${saved.minutes} min` : ''}${saved.events !== undefined ? ` · ${saved.events} events` : ''}`
                    : 'Not recorded'}
                </small>
              </span>
              <select
                aria-label={`${name(id)} ${KIND_LABEL[comp.kind as keyof typeof KIND_LABEL]}`}
                value={d.status ?? ''}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    [id]: {
                      status: (e.target.value || undefined) as SupplementalStatus | undefined,
                      amount: e.target.value === 'completed' ? prescribed : d.amount,
                    },
                  })
                }
              >
                <option value="">—</option>
                {STATUS.map((s) => (
                  <option key={s.v} value={s.v}>
                    {s.label}
                  </option>
                ))}
              </select>
              {d.status && d.status !== 'notCompleted' && (
                <NumberInput
                  hideLabel
                  label={`${name(id)} ${unit}`}
                  unit={unit}
                  integer
                  value={d.amount}
                  onChange={(n) => setDraft({ ...draft, [id]: { ...d, amount: n } })}
                />
              )}
            </li>
          );
        })}
      </ul>
      <button
        type="button"
        className="primary big"
        disabled={!chosen.length}
        onClick={async () => {
          let s = session;
          const at = new Date().toISOString();
          for (const id of chosen) {
            const d = draft[id];
            s = recordSupplemental(
              s,
              id,
              comp.id,
              {
                status: d.status!,
                ...(comp.kind === 'plyometrics'
                  ? { events: d.status === 'notCompleted' ? 0 : d.amount }
                  : { minutes: d.status === 'notCompleted' ? 0 : d.amount }),
              },
              actor,
              at,
            );
          }
          await commit(
            s,
            `${chosen.length} ${KIND_LABEL[comp.kind as keyof typeof KIND_LABEL].toLowerCase()} ${chosen.length === 1 ? 'record' : 'records'} saved.`,
          );
          setDraft({});
        }}
      >
        <Save size={18} aria-hidden="true" /> Save {chosen.length}{' '}
        {chosen.length === 1 ? 'record' : 'records'}
      </button>
      <small className="panel-detail">
        Only athletes you mark are saved. Exercise-level entry arrives with approved strength and plyometric
        content.
      </small>
    </Panel>
  );
}
