'use client';
// 011-I Coaching Decision Center (UX-007.10–.11, UX-008-D §9–10). A decision keeps the evidence as it
// stood, the disposition, rationale, affected athletes and a review checkpoint; an adjustment is
// previewed (deterministic dosage) before authorization. Authorizing records the decision only:
// prescriptions change through the planning adjustment workflow, never silently from here.
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowUpRight, Gavel, Plus } from 'lucide-react';
import {
  DISPOSITIONS,
  decisionId,
  impact,
  validateDecision,
  type Decision,
  type ImpactInput,
} from '../../lib/intelligence/decisions';
import { LifecycleError, createDraft, editDraft, type PlanVersion } from '../../lib/planning/lifecycle';
import { formatSeconds } from '../../lib/execution/timer';
import { SAMPLE_COACHES } from '../../lib/planning/seed';
import { repository } from '../../lib/repository';
import { Panel } from '../design';
import {
  LifecycleActions,
  MessageBanner,
  RulesPanel,
  STORE_BLOCKED,
  StateChip,
  VersionHistory,
  now,
  type Message,
} from '../planning/records';
import { INTEL_LOADING, IntelligenceTabs, PlaceholderNote, useIntelligence, type Intel } from './shared';

const name = (id: string) => repository.get(id)?.name ?? id;
const ORIGINAL: ImpactInput = { reps: 5, meters: 1000, repSeconds: 255, recoverySeconds: 90 };
const clock = (s: number) => formatSeconds(s);

function freshDecision(
  i: Intel,
  athlete: string | null,
  findingId: string | null,
  race: string | null,
): Decision {
  const f = i.findings.find((x) => x.id === findingId) ?? null;
  const id = f?.athleteId ?? athlete ?? repository.list()[0].id;
  return {
    athleteIds: [id],
    source: f
      ? { kind: 'finding', id: f.id, title: `${name(id)} · ${f.title}` }
      : race
        ? { kind: 'race', id: race, title: `${name(id)} · race review` }
        : { kind: 'coach', id: 'coach', title: `${name(id)} · coach observation` },
    evidence: f ? f.evidence : [],
    disposition: null,
    rationale: '',
    reviewCheckpoint: 'Next comparable workout',
    proposal: null,
  };
}

export function DecisionCenter() {
  const i = useIntelligence();
  const [actorId, setActorId] = useState(SAMPLE_COACHES[1].id);
  const actor = SAMPLE_COACHES.find((x) => x.id === actorId)!;
  const [versions, setVersions] = useState<readonly PlanVersion<'decision'>[]>([]);
  const [draft, setDraft] = useState<Decision | null>(null);
  const [recordId, setRecordId] = useState<string | null>(null);
  const [message, setMessage] = useState<Message | null>(null);

  // Open the decision in the URL, or start a new one from the athlete and finding.
  useEffect(() => {
    if (!i.ready || !i.repo.current) return;
    if (i.decision) {
      void i.repo.current.versions<'decision'>(i.decision).then((vs) => {
        setVersions(vs);
        setDraft(vs.at(-1)?.content ?? null);
        setRecordId(i.decision);
      });
    } else if (i.isNew) {
      setVersions([]);
      setRecordId(null);
      setDraft(freshDecision(i, i.athlete, i.finding, i.race));
      setMessage(null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [i.ready, i.decision, i.isNew, i.athlete, i.finding]);

  if (i.state === 'blocked') return <p className="muted-note">{STORE_BLOCKED}</p>;
  if (!i.ready) return INTEL_LOADING;
  const current = versions.at(-1) ?? null;
  const editable = !current || current.state === 'draft';
  const unsaved = !!draft && (!current || JSON.stringify(current.content) !== JSON.stringify(draft));
  const issues = draft ? validateDecision(draft) : [];
  const run = async (step: () => PlanVersion<'decision'> | Promise<PlanVersion<'decision'>>, ok: string) => {
    try {
      const v = await step();
      await i.repo.current!.save(v);
      const vs = await i.repo.current!.versions<'decision'>(v.recordId);
      setVersions(vs);
      setDraft(vs.at(-1)!.content);
      setRecordId(v.recordId);
      await i.reload();
      if (i.decision !== v.recordId) i.select({ decision: v.recordId, new: null });
      setMessage({ tone: 'ok', text: ok });
    } catch (e) {
      if (e instanceof LifecycleError) setMessage({ tone: 'error', text: e.message, issues: e.issues });
      else setMessage({ tone: 'error', text: (e as Error).message });
    }
  };
  const save = () =>
    run(
      () =>
        current
          ? editDraft(current, draft!, actor, now())
          : createDraft(recordId ?? decisionId(Date.now().toString(36)), draft!, actor, now(), 'decision'),
      'Decision draft saved. No prescription has changed.',
    );
  const set = (patch: Partial<Decision>) => draft && setDraft({ ...draft, ...patch });
  const prop = draft?.proposal ?? null;
  const setProp = (p: Partial<ImpactInput>) =>
    prop && set({ proposal: { ...prop, proposed: { ...prop.proposed, ...p } } });
  const im = prop ? impact(prop.original, prop.proposed) : null;

  return (
    <div className="comp-page intel">
      <IntelligenceTabs current="decisions" athlete={i.athlete} />
      <PlaceholderNote />
      <div className="comp-controls">
        <Link
          className="secondary link-secondary-plain"
          href={`/intelligence/decisions/?new=1${i.athlete ? `&athlete=${i.athlete}` : ''}`}
        >
          <Plus size={16} aria-hidden="true" /> New decision
        </Link>
        <label className="field inline">
          <span>Acting as</span>
          <select value={actorId} onChange={(e) => setActorId(e.target.value)}>
            {SAMPLE_COACHES.map((x) => (
              <option key={x.id} value={x.id}>
                {x.name}
              </option>
            ))}
          </select>
        </label>
      </div>
      <MessageBanner message={message} />
      <div className="comp-grid wide-left">
        {!draft ? (
          <Panel title="Coaching Decision Center" icon={<Gavel size={18} />}>
            <p>Choose a decision, or start one from a finding in Training Response.</p>
          </Panel>
        ) : (
          <Panel
            title="Coaching decision"
            icon={<Gavel size={18} />}
            detail={current ? undefined : 'Not saved yet'}
            className="decision-editor"
          >
            <div className="decision-head">
              <div>
                <small>Observed finding</small>
                <h3 className="live-title">{draft.source.title}</h3>
                {current && <StateChip state={current.state} />}
              </div>
              {editable && (
                <label className="field inline">
                  <span>Athlete</span>
                  <select
                    value={draft.athleteIds[0]}
                    onChange={(e) =>
                      set({
                        athleteIds: [e.target.value],
                        source: {
                          ...draft.source,
                          title: draft.source.title.replace(/^[^·]+·/, `${name(e.target.value)} ·`),
                        },
                      })
                    }
                  >
                    {repository.list().map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.name}
                      </option>
                    ))}
                  </select>
                </label>
              )}
            </div>
            {draft.evidence.length > 0 && (
              <dl className="dosage">
                {draft.evidence.map((e) => (
                  <div key={e.label}>
                    <dt>{e.label}</dt>
                    <dd>{e.value}</dd>
                  </div>
                ))}
              </dl>
            )}
            <p className="muted-note">
              Cause not established. The evidence above is kept with the decision as it stood.
            </p>
            <fieldset className="disposition" disabled={!editable}>
              <legend>Select coaching disposition</legend>
              {DISPOSITIONS.map((d) => (
                <button
                  key={d.id}
                  type="button"
                  aria-pressed={draft.disposition === d.id}
                  onClick={() =>
                    set({
                      disposition: d.id,
                      proposal:
                        d.id === 'adjust'
                          ? (draft.proposal ?? { original: ORIGINAL, proposed: { ...ORIGINAL } })
                          : null,
                    })
                  }
                >
                  <b>{d.label}</b>
                  <small>{d.detail}</small>
                </button>
              ))}
            </fieldset>
            {prop && im && (
              <section className="impact" aria-label="Decision impact preview">
                <h4 className="practice-subhead">Decision impact preview</h4>
                <p className="muted-note">
                  Original: {prop.original.reps} × {prop.original.meters} m at{' '}
                  {clock(prop.original.repSeconds)} with {prop.original.recoverySeconds} s recovery (CTP-006
                  fixture threshold set)
                </p>
                <fieldset className="chip-row" disabled={!editable}>
                  <legend>Repetitions</legend>
                  {[3, 4, 5, 6].map((n) => (
                    <button
                      key={n}
                      type="button"
                      aria-pressed={prop.proposed.reps === n}
                      onClick={() => setProp({ reps: n })}
                    >
                      {n}
                    </button>
                  ))}
                </fieldset>
                <fieldset className="chip-row" disabled={!editable}>
                  <legend>Target repetition time</legend>
                  {[245, 250, 255, 260, 265].map((n) => (
                    <button
                      key={n}
                      type="button"
                      aria-pressed={prop.proposed.repSeconds === n}
                      onClick={() => setProp({ repSeconds: n })}
                    >
                      {clock(n)}
                    </button>
                  ))}
                </fieldset>
                <fieldset className="chip-row" disabled={!editable}>
                  <legend>Recovery duration</legend>
                  {[60, 90, 120, 150, 180].map((n) => (
                    <button
                      key={n}
                      type="button"
                      aria-pressed={prop.proposed.recoverySeconds === n}
                      onClick={() => setProp({ recoverySeconds: n })}
                    >
                      {n}s
                    </button>
                  ))}
                </fieldset>
                <table className="prescriptions">
                  <thead>
                    <tr>
                      <th scope="col">Dosage metric</th>
                      <th scope="col">Original</th>
                      <th scope="col">Proposed</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <th scope="row">Main-set volume</th>
                      <td>{im.original.volume.toLocaleString()} m</td>
                      <td>{im.proposed.volume.toLocaleString()} m</td>
                    </tr>
                    <tr>
                      <th scope="row">Work duration</th>
                      <td>{clock(im.original.work)}</td>
                      <td>{clock(im.proposed.work)}</td>
                    </tr>
                    <tr>
                      <th scope="row">Total recovery</th>
                      <td>{clock(im.original.rest)}</td>
                      <td>{clock(im.proposed.rest)}</td>
                    </tr>
                    <tr>
                      <th scope="row">Main-set duration</th>
                      <td>{clock(im.original.mainSet)}</td>
                      <td>{clock(im.proposed.mainSet)}</td>
                    </tr>
                    <tr>
                      <th scope="row">Work-to-rest ratio</th>
                      <td>{im.original.workToRest === null ? '—' : `${im.original.workToRest}:1`}</td>
                      <td>{im.proposed.workToRest === null ? '—' : `${im.proposed.workToRest}:1`}</td>
                    </tr>
                    <tr>
                      <th scope="row">Volume change</th>
                      <td>Baseline</td>
                      <td>
                        {im.volumeChange === null
                          ? '—'
                          : `${im.volumeChange > 0 ? '+' : ''}${im.volumeChange}%`}
                      </td>
                    </tr>
                  </tbody>
                </table>
                <small className="panel-detail">
                  Deterministic dosage preview. Warm-up and cool-down excluded; no final recovery counted. No
                  physiological response or race improvement is implied.
                </small>
              </section>
            )}
            <label className="field">
              <span>Coaching rationale</span>
              <textarea
                rows={3}
                value={draft.rationale}
                disabled={!editable}
                onChange={(e) => set({ rationale: e.target.value })}
              />
            </label>
            <label className="field">
              <span>Review checkpoint</span>
              <input
                value={draft.reviewCheckpoint}
                disabled={!editable}
                onChange={(e) => set({ reviewCheckpoint: e.target.value })}
              />
            </label>
            <p className="intel-note">
              Authorizing records this decision. It does not change any prescription: apply an adjustment in{' '}
              <Link href="/planning/athlete-group-programming/">Athlete &amp; Group Programming</Link>, where
              it is authorized again.
            </p>
          </Panel>
        )}
        <div className="lineup-side">
          <Panel title="Decisions" detail={`${i.decisions.length} recorded`}>
            {i.decisions.length === 0 ? (
              <p className="muted-note">No decisions recorded yet.</p>
            ) : (
              <ul className="comp-priorities">
                {i.decisions.map((d) => (
                  <li key={d.recordId}>
                    <Link href={`/intelligence/decisions/?decision=${d.recordId}`}>
                      <span>
                        {d.content.source.title}
                        <small>
                          {' '}
                          ·{' '}
                          {DISPOSITIONS.find((x) => x.id === d.content.disposition)?.label ??
                            'No disposition'}
                        </small>
                      </span>
                      <StateChip state={d.state} />
                    </Link>
                  </li>
                ))}
              </ul>
            )}
            <Link className="text-action" href="/intelligence/outcomes/">
              Decision outcomes <ArrowUpRight size={14} aria-hidden="true" />
            </Link>
          </Panel>
          {draft && <RulesPanel issues={issues} title="Decision rules" />}
        </div>
      </div>
      {draft && (
        <>
          <LifecycleActions
            label="Decision"
            records={{ current, draft, editable, unsaved, actor, run, repo: i.repo }}
            onSaveDraft={save}
            issues={issues}
            noPublish
          />
          <VersionHistory versions={versions} />
        </>
      )}
    </div>
  );
}
