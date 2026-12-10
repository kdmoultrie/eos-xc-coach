'use client';
// Shared record handling for the planning builders (008.3): loading the browser store, selecting a
// record through the URL, saving through the lifecycle, the actions bar and the version history.
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import {
  CalendarCheck,
  CheckCircle2,
  Copy,
  History,
  RotateCcw,
  Save,
  Send,
  ShieldCheck,
  Undo2,
  Upload,
} from 'lucide-react';
import {
  LifecycleError,
  REVIEW_ONLY_POLICY,
  authorize,
  publish,
  returnToDraft,
  revise,
  schedule,
  submitForReview,
  validate,
  type Actor,
  type AuthorizationPolicy,
  type ContentOf,
  type PlanVersion,
  type RecordKind,
  type VersionState,
} from '../../lib/planning/lifecycle';
import { BrowserPlanningRepository } from '../../lib/planning/browser-repository';
import { SAMPLE_COACHES, ensureSamples } from '../../lib/planning/seed';
import type { Issue } from '../../lib/planning/workout';
import { Panel } from '../design';

export { RulesPanel } from './rules';

export const STATE_LABELS: Record<VersionState, string> = {
  draft: 'Draft',
  validated: 'Validated',
  inReview: 'In review',
  authorized: 'Authorized',
  scheduled: 'Scheduled',
  published: 'Published',
};

export const now = () => new Date().toISOString();

export function StateChip({ state }: { state: VersionState }) {
  return <span className={`state-chip state-${state}`}>{STATE_LABELS[state]}</span>;
}

export interface Message {
  tone: 'ok' | 'error';
  text: string;
  issues?: readonly Issue[];
}

/** Opens the browser store (adding any missing samples) once per page. */
export function usePlanningStore() {
  const repo = useRef<BrowserPlanningRepository | null>(null);
  const [state, setState] = useState<'loading' | 'ready' | 'blocked'>('loading');
  useEffect(() => {
    (async () => {
      const r = new BrowserPlanningRepository();
      try {
        await ensureSamples(r);
        repo.current = r;
        setState('ready');
      } catch {
        setState('blocked');
      }
    })();
  }, []);
  return { repo, state };
}

export const STORE_BLOCKED = 'This browser cannot store planning records (storage is blocked or private).';

/** Selection, draft and lifecycle steps for one kind of record, selected by a URL parameter. */
export function useRecords<K extends RecordKind>(
  kind: K,
  param: string,
  titleOf: (c: ContentOf[K]) => string,
) {
  const { repo, state } = usePlanningStore();
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const selectedId = params.get(param);

  const [list, setList] = useState<readonly PlanVersion<K>[]>([]);
  const [versions, setVersions] = useState<readonly PlanVersion<K>[]>([]);
  const [current, setCurrent] = useState<PlanVersion<K> | null>(null);
  const [draft, setDraft] = useState<ContentOf[K] | null>(null);
  const [actorId, setActorId] = useState(SAMPLE_COACHES[1].id);
  const [message, setMessage] = useState<Message | null>(null);
  const actor: Actor = SAMPLE_COACHES.find((c) => c.id === actorId)!;
  const titleRef = useRef(titleOf);

  const refresh = useCallback(
    async (id: string | null) => {
      const r = repo.current!;
      const latest = [...(await r.latest(kind))].sort((a, b) =>
        titleRef.current(a.content).localeCompare(titleRef.current(b.content)),
      );
      setList(latest);
      const target = id ?? latest[0]?.recordId ?? null;
      const vs = target ? await r.versions<K>(target) : [];
      setVersions(vs);
      const last = vs.at(-1) ?? null;
      setCurrent(last);
      setDraft(last ? last.content : null);
    },
    [kind, repo],
  );

  useEffect(() => {
    if (state === 'ready') void refresh(selectedId);
    if (state === 'blocked') setMessage({ tone: 'error', text: STORE_BLOCKED });
    // Load once the store is ready; later selections call refresh directly.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state]);

  const go = (id: string | null) =>
    router.replace(id ? `${pathname}?${param}=${encodeURIComponent(id)}` : pathname, { scroll: false });

  const select = (id: string) => {
    setMessage(null);
    go(id);
    void refresh(id);
  };

  /** Starts an unsaved record. */
  const startNew = (content: ContentOf[K]) => {
    setMessage(null);
    setCurrent(null);
    setVersions([]);
    setDraft(content);
  };

  async function run(step: () => PlanVersion<K> | Promise<PlanVersion<K>>, ok: string) {
    try {
      const v = await step();
      await repo.current!.save(v);
      setMessage({ tone: 'ok', text: ok });
      if (v.recordId !== selectedId) go(v.recordId);
      await refresh(v.recordId);
    } catch (e) {
      if (e instanceof LifecycleError) setMessage({ tone: 'error', text: e.message, issues: e.issues });
      else setMessage({ tone: 'error', text: (e as Error).message });
    }
  }

  const resetSamples = async () => {
    if (!repo.current) return;
    await repo.current.clear();
    await ensureSamples(repo.current);
    setMessage({ tone: 'ok', text: 'Sample data restored.' });
    go(null);
    await refresh(null);
  };

  const unsaved = !!draft && (!current || JSON.stringify(draft) !== JSON.stringify(current.content));
  const editable = !current || current.state === 'draft';

  return {
    repo,
    ready: state !== 'loading',
    list,
    versions,
    current,
    draft,
    setDraft,
    actor,
    actorId,
    setActorId,
    message,
    setMessage,
    select,
    startNew,
    run,
    resetSamples,
    unsaved,
    editable,
  };
}

/** Record picker, reviewer selector and reset, shown above each builder. */
export function RecordPicker<K extends RecordKind>(props: {
  label: string;
  newLabel: string;
  list: readonly PlanVersion<K>[];
  current: PlanVersion<K> | null;
  titleOf: (c: ContentOf[K]) => string;
  onSelect: (id: string) => void;
  actorId: string;
  onActor: (id: string) => void;
  onReset: () => void;
  children?: ReactNode;
}) {
  const { label, newLabel, list, current, titleOf, onSelect, actorId, onActor, onReset, children } = props;
  return (
    <section className="builder-bar" aria-label={`${label} and reviewer`}>
      <label className="field">
        <span>{label}</span>
        <select value={current?.recordId ?? ''} onChange={(e) => onSelect(e.target.value)} aria-label={label}>
          {!current && <option value="">{newLabel}</option>}
          {list.map((v) => (
            <option key={v.recordId} value={v.recordId}>
              {titleOf(v.content)} · v{v.version} · {STATE_LABELS[v.state]}
            </option>
          ))}
        </select>
      </label>
      {children}
      <label className="field">
        <span>Acting as (review only)</span>
        <select value={actorId} onChange={(e) => onActor(e.target.value)} aria-label="Acting as">
          {SAMPLE_COACHES.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
      </label>
      <button type="button" className="icon-text" onClick={onReset}>
        <RotateCcw size={16} aria-hidden="true" /> Reset sample data
      </button>
    </section>
  );
}

export function MessageBanner({ message }: { message: Message | null }) {
  if (!message) return null;
  return (
    <div className={`builder-message ${message.tone}`} role={message.tone === 'error' ? 'alert' : 'status'}>
      {message.text}
      {message.issues && message.issues.length > 0 && (
        <ul>
          {message.issues
            .filter((i) => i.level === 'error')
            .map((i, k) => (
              <li key={k}>{i.message}</li>
            ))}
        </ul>
      )}
    </div>
  );
}

/**
 * Lifecycle buttons for the current version. `fixedDate` schedules on the record's own date (a
 * practice's day, a week's Monday); without it the coach picks a date.
 */
export function LifecycleActions<K extends RecordKind>(props: {
  label: string;
  records: {
    current: PlanVersion<K> | null;
    draft: ContentOf[K] | null;
    editable: boolean;
    unsaved: boolean;
    actor: Actor;
    run: (step: () => PlanVersion<K> | Promise<PlanVersion<K>>, ok: string) => Promise<void>;
    repo: { current: BrowserPlanningRepository | null };
  };
  onSaveDraft: () => void;
  /** Issues computed with the screen's extra context (e.g. a week's linked practices). */
  issues?: readonly Issue[];
  fixedDate?: string;
  defaultDate?: string;
  publishNote?: string;
  /** Who may act (default: the review-only head-coach policy). */
  policy?: AuthorizationPolicy;
  /** Hide schedule and publish (records that are not published on a date). */
  noPublish?: boolean;
}) {
  const { label, records, onSaveDraft, issues, fixedDate, defaultDate = '', publishNote, noPublish } = props;
  const policy = props.policy ?? REVIEW_ONLY_POLICY;
  const { current, draft, editable, unsaved, actor, run, repo } = records;
  const [date, setDate] = useState(defaultDate);
  const [note, setNote] = useState('');
  const when = fixedDate ?? date;
  return (
    <section className="builder-actions" aria-label={`${label} actions`}>
      {draft && editable && (
        <button type="button" className="primary" onClick={onSaveDraft} disabled={!unsaved}>
          <Save size={18} aria-hidden="true" /> Save draft
        </button>
      )}
      {current?.state === 'draft' && (
        <button
          type="button"
          className="secondary"
          disabled={unsaved}
          onClick={() =>
            run(() => validate(current, actor, now(), policy, issues), 'Validated: all rules met.')
          }
        >
          <CheckCircle2 size={18} aria-hidden="true" /> Validate
        </button>
      )}
      {current?.state === 'validated' && (
        <button
          type="button"
          className="primary"
          onClick={() => run(() => submitForReview(current, actor, now(), policy), 'Submitted for review.')}
        >
          <Send size={18} aria-hidden="true" /> Submit for review
        </button>
      )}
      {current?.state === 'inReview' && (
        <button
          type="button"
          className="primary"
          onClick={() =>
            run(
              () => authorize(current, actor, now(), policy),
              'Authorized (review only). This version is now locked.',
            )
          }
        >
          <ShieldCheck size={18} aria-hidden="true" /> Authorize
        </button>
      )}
      {(current?.state === 'validated' || current?.state === 'inReview') && (
        <>
          <label className="field inline">
            <span>Return note</span>
            <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="What should change" />
          </label>
          <button
            type="button"
            className="secondary"
            onClick={() =>
              run(
                () => returnToDraft(current, actor, now(), note || 'Returned to draft', policy),
                'Returned to draft.',
              )
            }
          >
            <Undo2 size={18} aria-hidden="true" /> Return to draft
          </button>
        </>
      )}
      {!noPublish && (current?.state === 'authorized' || current?.state === 'scheduled') && (
        <>
          {!fixedDate && (
            <label className="field inline">
              <span>Practice date</span>
              <input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
            </label>
          )}
          <button
            type="button"
            className="secondary"
            onClick={() => run(() => schedule(current, when, actor, now(), policy), `Scheduled for ${when}.`)}
          >
            <CalendarCheck size={18} aria-hidden="true" />{' '}
            {current.state === 'scheduled'
              ? 'Reschedule'
              : fixedDate
                ? `Schedule for ${fixedDate}`
                : 'Schedule'}
          </button>
        </>
      )}
      {!noPublish && current?.state === 'scheduled' && (
        <button
          type="button"
          className="primary"
          onClick={() => run(() => publish(current, actor, now(), policy), publishNote ?? 'Published.')}
        >
          <Upload size={18} aria-hidden="true" /> Publish
        </button>
      )}
      {current && current.state !== 'draft' && (
        <button
          type="button"
          className="secondary"
          onClick={() =>
            run(
              async () =>
                revise(current, await repo.current!.nextVersion(current.recordId), actor, now(), policy),
              'New draft version created. The previous version is unchanged.',
            )
          }
        >
          <Copy size={18} aria-hidden="true" /> Revise as new version
        </button>
      )}
      <small className="review-only">
        {REVIEW_ONLY_POLICY.label}. Fictional records saved in this browser only.
      </small>
    </section>
  );
}

export function VersionHistory({ versions }: { versions: readonly PlanVersion[] }) {
  if (!versions.length) return null;
  return (
    <Panel
      title="Version history"
      icon={<History size={18} />}
      detail={`${versions.length} version${versions.length > 1 ? 's' : ''}`}
    >
      <ol className="versions">
        {[...versions].reverse().map((v) => (
          <li key={v.version}>
            <div className="version-head">
              <b>v{v.version}</b> <StateChip state={v.state} />
              {v.basedOn && <small>revised from v{v.basedOn}</small>}
              {v.scheduledFor && <small>for {v.scheduledFor}</small>}
            </div>
            <ul className="history">
              {v.history.map((h, i) => (
                <li key={i}>
                  {STATE_LABELS[h.to]} · {SAMPLE_COACHES.find((c) => c.id === h.by)?.name ?? h.by} ·{' '}
                  {new Date(h.at).toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short' })}
                  {h.note && <em> — {h.note}</em>}
                </li>
              ))}
            </ul>
          </li>
        ))}
      </ol>
    </Panel>
  );
}
