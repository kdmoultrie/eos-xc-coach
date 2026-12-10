'use client';
// 06.13 Program Templates (VR-092–VR-095): governed copies of authorized records. A template version is
// immutable once authorized; using one starts a new draft of the same kind.
import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { BookCopy, FilePlus2, LayoutGrid, Plus, Wand2 } from 'lucide-react';
import {
  createDraft,
  editDraft,
  rulesFor,
  type ContentOf,
  type PlanVersion,
} from '../../lib/planning/lifecycle';
import { weeksIn, type SeasonPlan } from '../../lib/planning/season';
import {
  TEMPLATE_CATEGORIES,
  useTemplate as fromTemplate,
  validateTemplate,
  type Template,
  type TemplateCategory,
} from '../../lib/planning/templates';
import { addDays, mondayOf } from '../../lib/planning/week';
import { SNAPSHOT_DATE } from '../../lib/snapshot';
import { Panel } from '../design';
import { describeBody } from './describe';
import {
  LifecycleActions,
  MessageBanner,
  RecordPicker,
  RulesPanel,
  StateChip,
  VersionHistory,
  now,
  useRecords,
} from './records';

const APPROVED = new Set(['authorized', 'scheduled', 'published']);
export const CATEGORY_LABELS: Record<TemplateCategory, string> = {
  season: 'Season templates',
  block: 'Phase & block templates',
  week: 'Weekly templates',
  practice: 'Practice templates',
  workout: 'Workout templates',
};
const BUILDER: Record<TemplateCategory, [string, string]> = {
  season: ['/planning/season-planner/', 'ss'],
  block: ['/planning/phase-block-builder/', 'bk'],
  week: ['/planning/weekly-planner/', 'wk'],
  practice: ['/planning/practice-builder/', 'px'],
  workout: ['/planning/workout-builder/', 'rx'],
};
const titleOfContent = (c: ContentOf[TemplateCategory]) =>
  'title' in c ? c.title : 'name' in c ? (c as { name: string }).name : '';

function Summary({ t }: { t: Template }) {
  switch (t.category) {
    case 'workout': {
      const w = t.content as ContentOf['workout'];
      return <p>{describeBody(w.body)}</p>;
    }
    case 'practice': {
      const p = t.content as ContentOf['practice'];
      return (
        <ol className="objective-list">
          {p.components.map((c) => (
            <li key={c.id}>
              {c.text || c.workout?.copy.title}
              {c.minutes ? ` · ${c.minutes} min` : ''}
              {c.events ? ` · ${c.events} events` : ''}
            </li>
          ))}
        </ol>
      );
    }
    case 'week': {
      const w = t.content as ContentOf['week'];
      return (
        <ol className="objective-list">
          {w.days.map((d, i) => (
            <li key={i}>{d.focus}</li>
          ))}
        </ol>
      );
    }
    case 'block': {
      const b = t.content as ContentOf['block'];
      return (
        <>
          <p>
            {weeksIn(b.start, b.end)} weeks · {b.objective}
          </p>
          <ol className="objective-list">
            {b.weeklyFocus.map((f, i) => (
              <li key={i}>{f}</li>
            ))}
          </ol>
        </>
      );
    }
    case 'season': {
      const s = t.content as SeasonPlan;
      return (
        <ol className="objective-list">
          {s.phases.map((p) => (
            <li key={p.id}>
              {p.name} · {weeksIn(p.start, p.end)} weeks
            </li>
          ))}
        </ol>
      );
    }
  }
}

export function ProgramTemplates() {
  const records = useRecords('template', 'tp', (t: Template) => t.name);
  const { ready, list, current, draft, setDraft, actor, versions, editable, run, repo } = records;
  const [sources, setSources] = useState<PlanVersion[]>([]);
  const [season, setSeason] = useState<PlanVersion<'season'> | null>(null);
  const [category, setCategory] = useState<TemplateCategory>('week');
  const [sourceKey, setSourceKey] = useState('');
  const [useDate, setUseDate] = useState(mondayOf(addDays(SNAPSHOT_DATE, 7)));
  const [phaseId, setPhaseId] = useState('');
  const [created, setCreated] = useState<{ href: string; title: string } | null>(null);

  useEffect(() => {
    if (!ready || !repo.current) return;
    (async () => {
      const r = repo.current!;
      const out: PlanVersion[] = [];
      for (const v of await r.latest()) {
        if (!TEMPLATE_CATEGORIES.includes(v.kind as TemplateCategory)) continue;
        const ok = (await r.versions(v.recordId)).filter((x) => APPROVED.has(x.state));
        if (ok.length) out.push(ok[ok.length - 1]);
      }
      setSources(out);
      const seasons = (await r.latest('season'))
        .slice()
        .sort((a, b) => b.content.start.localeCompare(a.content.start));
      setSeason(seasons[0] ?? null);
    })();
  }, [ready, repo, versions]);

  const issues = useMemo(() => (draft ? validateTemplate(draft, rulesFor) : []), [draft]);
  if (!ready) return <p>Loading planning records…</p>;

  const approved = list.filter((v) => APPROVED.has(v.state));
  const counts = (c: TemplateCategory) => list.filter((v) => v.content.category === c).length;
  const options = sources.filter((v) => v.kind === category);
  const set = (patch: Partial<Template>) => draft && setDraft({ ...draft, ...patch });

  const startFrom = () => {
    const src = options.find((v) => `${v.recordId}@${v.version}` === sourceKey) ?? options[0];
    if (!src) return;
    setCreated(null);
    records.startNew({
      name: `${titleOfContent(src.content as ContentOf[TemplateCategory])} template`,
      description: '',
      category,
      appliesTo: 'All groups',
      source: { recordId: src.recordId, version: src.version },
      content: src.content as ContentOf[TemplateCategory],
    } as Template);
  };

  const saveDraft = () =>
    run(
      () =>
        current
          ? editDraft(current, draft!, actor, now())
          : createDraft(`tp-${Date.now().toString(36)}`, draft!, actor, now(), 'template'),
      'Template saved as a draft.',
    );

  const canUse = !!current && APPROVED.has(current.state);
  const use = async () => {
    if (!current) return;
    const t = current.content;
    const phase = season?.content.phases.find((p) => p.id === phaseId) ?? season?.content.phases[0];
    const content = fromTemplate(t, {
      date:
        t.category === 'week' || t.category === 'practice' || t.category === 'block' ? useDate : undefined,
      seasonId: season?.recordId,
      phaseId: phase?.id,
    });
    const [href, param] = BUILDER[t.category];
    const id = `${param}-${Date.now().toString(36)}`;
    try {
      await repo.current!.save(createDraft(id, content, actor, now(), t.category));
      setCreated({
        href: `${href}?${param}=${id}`,
        title: titleOfContent(content as ContentOf[TemplateCategory]),
      });
      records.setMessage({
        tone: 'ok',
        text: `Draft created from “${t.name}” v${current.version}. The template is unchanged.`,
      });
    } catch (e) {
      records.setMessage({ tone: 'error', text: (e as Error).message });
    }
  };

  return (
    <div className="builder templates">
      <RecordPicker
        label="Template"
        newLabel="Unsaved new template"
        list={list}
        current={current}
        titleOf={(t) => t.name}
        onSelect={(id) => {
          setCreated(null);
          records.select(id);
        }}
        actorId={records.actorId}
        onActor={records.setActorId}
        onReset={records.resetSamples}
      />

      <dl className="plan-kpis" aria-label="Template summary">
        <div>
          <dt>Templates</dt>
          <dd>{list.length}</dd>
        </div>
        <div>
          <dt>Governed</dt>
          <dd>{approved.length}</dd>
          <dd className="kpi-note">Authorized versions, locked</dd>
        </div>
        <div>
          <dt>Categories</dt>
          <dd>{TEMPLATE_CATEGORIES.filter((c) => counts(c) > 0).length}</dd>
        </div>
        <div>
          <dt>Selected</dt>
          <dd>{current ? <StateChip state={current.state} /> : draft ? 'Not saved' : '—'}</dd>
        </div>
      </dl>

      <Panel title="Template categories" icon={<LayoutGrid size={18} />}>
        <ul className="template-categories">
          {TEMPLATE_CATEGORIES.map((c) => (
            <li key={c}>
              <b>{CATEGORY_LABELS[c]}</b>
              <small>
                {counts(c)} template{counts(c) === 1 ? '' : 's'}
              </small>
            </li>
          ))}
          <li className="held">
            <b>Supplemental training templates</b>
            <small>Held · needs approved strength, plyometric and recovery content</small>
          </li>
          <li className="held">
            <b>Competition templates</b>
            <small>Held · needs Competition data (release 011)</small>
          </li>
        </ul>
      </Panel>

      <div className="practice-grid">
        <Panel title="Create a template" icon={<FilePlus2 size={18} />} detail="From an authorized record">
          <div className="field-row">
            <label className="field">
              <span>Category</span>
              <select
                value={category}
                onChange={(e) => {
                  setCategory(e.target.value as TemplateCategory);
                  setSourceKey('');
                }}
              >
                {TEMPLATE_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {CATEGORY_LABELS[c]}
                  </option>
                ))}
              </select>
            </label>
            <label className="field">
              <span>Source (authorized)</span>
              <select value={sourceKey} onChange={(e) => setSourceKey(e.target.value)}>
                {options.length === 0 && <option value="">No authorized records yet</option>}
                {options.map((v) => (
                  <option key={v.recordId} value={`${v.recordId}@${v.version}`}>
                    {titleOfContent(v.content as ContentOf[TemplateCategory])} · v{v.version}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <button type="button" className="secondary" disabled={!options.length} onClick={startFrom}>
            <Plus size={18} aria-hidden="true" /> Start template
          </button>
        </Panel>

        <Panel
          title={draft ? draft.name || 'Untitled template' : 'Selected template'}
          icon={<BookCopy size={18} />}
          action={current ? <StateChip state={current.state} /> : undefined}
          className="template-detail"
        >
          {!draft ? (
            <p>Choose a template or start one.</p>
          ) : (
            <>
              <fieldset disabled={!editable} className="builder-form">
                {!editable && current && (
                  <p className="locked-note">
                    Version {current.version} is locked. Use “Revise as new version” to change it.
                  </p>
                )}
                <div className="field-row">
                  <label className="field">
                    <span>Template name</span>
                    <input value={draft.name} onChange={(e) => set({ name: e.target.value })} />
                  </label>
                  <label className="field">
                    <span>Applies to</span>
                    <input value={draft.appliesTo} onChange={(e) => set({ appliesTo: e.target.value })} />
                  </label>
                </div>
                <label className="field">
                  <span>When to use it</span>
                  <input value={draft.description} onChange={(e) => set({ description: e.target.value })} />
                </label>
              </fieldset>
              <p className="muted-note">
                {CATEGORY_LABELS[draft.category]} · from {draft.source.recordId} v{draft.source.version}
              </p>
              <Summary t={draft} />
            </>
          )}
        </Panel>
      </div>

      {canUse && current && (
        <Panel
          title="Use template"
          icon={<Wand2 size={18} />}
          detail="Creates a new draft; the template stays as it is"
          className="use-template"
        >
          <div className="field-row">
            {(current.content.category === 'week' || current.content.category === 'block') && (
              <label className="field">
                <span>Starts (Monday)</span>
                <input type="date" value={useDate} onChange={(e) => setUseDate(e.target.value)} />
              </label>
            )}
            {current.content.category === 'practice' && (
              <label className="field">
                <span>Practice date</span>
                <input type="date" value={useDate} onChange={(e) => setUseDate(e.target.value)} />
              </label>
            )}
            {current.content.category === 'block' && season && (
              <label className="field">
                <span>Phase</span>
                <select
                  value={phaseId || season.content.phases[0]?.id}
                  onChange={(e) => setPhaseId(e.target.value)}
                >
                  {season.content.phases.map((p, i) => (
                    <option key={p.id} value={p.id}>
                      P{i + 1} {p.name}
                    </option>
                  ))}
                </select>
              </label>
            )}
          </div>
          <button type="button" className="primary" onClick={use}>
            <Wand2 size={18} aria-hidden="true" /> Create draft from template
          </button>
          {created && (
            <p className="created-link">
              New draft: <Link href={created.href}>{created.title}</Link>
            </p>
          )}
        </Panel>
      )}

      <RulesPanel issues={issues} title="Template governance" />
      <MessageBanner message={records.message} />
      <LifecycleActions
        label="Template"
        records={records}
        noPublish
        issues={issues}
        onSaveDraft={saveDraft}
      />
      <VersionHistory versions={versions} />
    </div>
  );
}
