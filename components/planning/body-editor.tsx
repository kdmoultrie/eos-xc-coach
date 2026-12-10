'use client';
import { Plus, Trash2 } from 'lucide-react';
import type { MixedBlock, Rep, WorkoutBody, WorkoutType } from '../../lib/planning/workout';
import { NumberInput, RecoveryFields, RepFields, RunFields } from './fields';

export const TYPE_LABELS: Record<WorkoutType, string> = {
  continuous: 'Continuous',
  interval: 'Interval',
  multiSet: 'Multi-set',
  broken: 'Broken',
  progression: 'Progression',
  mixed: 'Mixed',
};

export const TYPE_HINTS: Record<WorkoutType, string> = {
  continuous: 'One steady run: distance, duration or pace',
  interval: 'Repeated efforts with recovery between',
  multiSet: 'Sets of intervals with a longer break between sets',
  broken: 'One effort split into parts with short breaks',
  progression: 'Stages run back to back, each faster',
  mixed: 'Continuous and interval blocks in one session',
};

export function defaultBody(type: WorkoutType): WorkoutBody {
  switch (type) {
    case 'continuous':
      return { type, run: { meters: 8047, pace: 360 } };
    case 'interval':
      return { type, reps: 5, rep: { meters: 1000, seconds: 255 }, recovery: { kind: 'time', seconds: 90 } };
    case 'multiSet':
      return {
        type,
        sets: 2,
        reps: 4,
        rep: { meters: 400, seconds: 80 },
        recovery: { kind: 'time', seconds: 60 },
        setRecovery: { kind: 'time', seconds: 180 },
      };
    case 'broken':
      return {
        type,
        parts: [400, 400, 400, 400].map((m) => ({ meters: m, seconds: 75 })),
        recovery: { kind: 'time', seconds: 15 },
      };
    case 'progression':
      return {
        type,
        stages: [
          { meters: 3219, pace: 342 },
          { meters: 3219, pace: 326 },
          { meters: 1609, pace: 311 },
        ],
      };
    case 'mixed':
      return {
        type,
        blocks: [
          {
            body: { type: 'continuous', run: { meters: 3219, pace: 326 } },
            after: { kind: 'time', seconds: 180 },
          },
          { body: defaultBody('interval') as MixedBlock['body'], after: { kind: 'none' } },
        ],
      };
  }
}

/** Editor for one workout body. Mixed blocks are limited to continuous and interval in this release. */
export function BodyEditor({ body, onChange }: { body: WorkoutBody; onChange: (b: WorkoutBody) => void }) {
  switch (body.type) {
    case 'continuous':
      return <RunFields run={body.run} onChange={(run) => onChange({ ...body, run })} />;
    case 'interval':
      return (
        <>
          <NumberInput
            label="Repetitions"
            integer
            value={body.reps}
            onChange={(n) => onChange({ ...body, reps: n ?? 0 })}
          />
          <RepFields rep={body.rep} onChange={(rep) => onChange({ ...body, rep })} />
          <RecoveryFields recovery={body.recovery} onChange={(recovery) => onChange({ ...body, recovery })} />
        </>
      );
    case 'multiSet':
      return (
        <>
          <div className="field-row">
            <NumberInput
              label="Sets"
              integer
              value={body.sets}
              onChange={(n) => onChange({ ...body, sets: n ?? 0 })}
            />
            <NumberInput
              label="Repetitions per set"
              integer
              value={body.reps}
              onChange={(n) => onChange({ ...body, reps: n ?? 0 })}
            />
          </div>
          <RepFields rep={body.rep} onChange={(rep) => onChange({ ...body, rep })} />
          <RecoveryFields recovery={body.recovery} onChange={(recovery) => onChange({ ...body, recovery })} />
          <RecoveryFields
            label="Between sets"
            recovery={body.setRecovery}
            onChange={(setRecovery) => onChange({ ...body, setRecovery })}
          />
        </>
      );
    case 'broken': {
      const first: Rep = body.parts[0] ?? { meters: 400, seconds: 75 };
      return (
        <>
          <NumberInput
            label="Parts"
            integer
            value={body.parts.length}
            onChange={(n) =>
              onChange({
                ...body,
                parts: Array.from({ length: Math.max(0, Math.min(20, n ?? 0)) }, () => first),
              })
            }
          />
          <RepFields
            label="Each part"
            rep={first}
            onChange={(rep) => onChange({ ...body, parts: body.parts.map(() => rep) })}
          />
          <RecoveryFields
            label="Break"
            recovery={body.recovery}
            onChange={(recovery) => onChange({ ...body, recovery })}
          />
        </>
      );
    }
    case 'progression':
      return (
        <>
          {body.stages.map((s, i) => (
            <fieldset className="stage" key={i}>
              <legend>Stage {i + 1}</legend>
              <RunFields
                run={s}
                onChange={(run) =>
                  onChange({ ...body, stages: body.stages.map((x, j) => (j === i ? run : x)) })
                }
              />
              {body.stages.length > 1 && (
                <button
                  type="button"
                  className="icon-text"
                  onClick={() => onChange({ ...body, stages: body.stages.filter((_, j) => j !== i) })}
                >
                  <Trash2 size={16} aria-hidden="true" /> Remove stage {i + 1}
                </button>
              )}
            </fieldset>
          ))}
          <button
            type="button"
            className="icon-text"
            onClick={() =>
              onChange({
                ...body,
                stages: [...body.stages, body.stages.at(-1) ?? { meters: 1609, pace: 311 }],
              })
            }
          >
            <Plus size={16} aria-hidden="true" /> Add stage
          </button>
        </>
      );
    case 'mixed':
      return (
        <>
          {body.blocks.map((b, i) => (
            <fieldset className="stage" key={i}>
              <legend>
                Block {i + 1} · {TYPE_LABELS[b.body.type]}
              </legend>
              <BodyEditor
                body={b.body}
                onChange={(nb) =>
                  onChange({
                    ...body,
                    blocks: body.blocks.map((x, j) =>
                      j === i ? { ...x, body: nb as MixedBlock['body'] } : x,
                    ),
                  })
                }
              />
              {i < body.blocks.length - 1 && (
                <RecoveryFields
                  label="Then recover"
                  recovery={b.after}
                  onChange={(after) =>
                    onChange({ ...body, blocks: body.blocks.map((x, j) => (j === i ? { ...x, after } : x)) })
                  }
                />
              )}
              {body.blocks.length > 1 && (
                <button
                  type="button"
                  className="icon-text"
                  onClick={() => onChange({ ...body, blocks: body.blocks.filter((_, j) => j !== i) })}
                >
                  <Trash2 size={16} aria-hidden="true" /> Remove block {i + 1}
                </button>
              )}
            </fieldset>
          ))}
          <div className="field-row">
            {(['continuous', 'interval'] as const).map((t) => (
              <button
                key={t}
                type="button"
                className="icon-text"
                onClick={() =>
                  onChange({
                    ...body,
                    blocks: [
                      ...body.blocks.slice(0, -1),
                      ...body.blocks.slice(-1).map((x) => ({
                        ...x,
                        after: x.after.kind === 'none' ? ({ kind: 'time', seconds: 120 } as const) : x.after,
                      })),
                      { body: defaultBody(t) as MixedBlock['body'], after: { kind: 'none' } },
                    ],
                  })
                }
              >
                <Plus size={16} aria-hidden="true" /> Add {TYPE_LABELS[t].toLowerCase()} block
              </button>
            ))}
          </div>
        </>
      );
  }
}
