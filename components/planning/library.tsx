'use client';
// 06.15 Program Library (VR-099–VR-104): every planning record in one place — search and filter,
// version history, governance (who authorized it and when), the week's integrated totals, related
// templates, and export of a version as a file. Read only.
import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { Download, History, Library, Search, ShieldCheck } from 'lucide-react';
import { repository } from '../../lib/repository';
import { dayProgram, weekTotals } from '../../lib/planning/calendar';
import type { PlanVersion, RecordKind } from '../../lib/planning/lifecycle';
import type { Practice } from '../../lib/planning/practice';
import { SAMPLE_COACHES } from '../../lib/planning/seed';
import { Panel } from '../design';
import { KIND_LABELS } from './dashboard';
import { STATE_LABELS, StateChip, STORE_BLOCKED, usePlanningStore } from './records';

const APPROVED = new Set(['authorized', 'scheduled', 'published']);
const DRAFTISH = new Set(['draft', 'validated', 'inReview']);
const KINDS: readonly RecordKind[] = [
  'season',
  'block',
  'week',
  'practice',
  'workout',
  'pods',
  'adjustment',
  'template',
];
const HREF: Partial<Record<RecordKind, [string, string]>> = {
  season: ['/planning/season-planner/', 'ss'],
  block: ['/planning/phase-block-builder/', 'bk'],
  week: ['/planning/weekly-planner/', 'wk'],
  practice: ['/planning/practice-builder/', 'px'],
  workout: ['/planning/workout-builder/', 'rx'],
  template: ['/planning/program-templates/', 'tp'],
};

export function recordTitle(v: PlanVersion): string {
  const c = v.content as unknown as Record<string, unknown>;
  if (v.kind === 'adjustment') {
    const a = v.content as PlanVersion<'adjustment'>['content'];
    return `${repository.get(a.athleteId)?.name ?? a.athleteId} · ${a.reason}`;
  }
  return String(c.title ?? c.name ?? v.recordId);
}

function population(v: PlanVersion): string {
  switch (v.kind) {
    case 'practice':
      return `${(v.content as Practice).groups.filter((g) => g.included).length} groups`;
    case 'adjustment':
      return (v.content as PlanVersion<'adjustment'>['content']).group;
    case 'template':
      return (v.content as PlanVersion<'template'>['content']).appliesTo;
    default:
      return 'All groups';
  }
}

const who = (id: string) => SAMPLE_COACHES.find((c) => c.id === id)?.name ?? id;
const when = (at: string) =>
  new Date(at).toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short' });

export function ProgramLibrary() {
  const { repo, state } = usePlanningStore();
  const [latest, setLatest] = useState<PlanVersion[] | null>(null);
  const [versions, setVersions] = useState<PlanVersion[]>([]);
  const [practices, setPractices] = useState<Map<string, Practice>>(new Map());
  const [query, setQuery] = useState('');
  const [kind, setKind] = useState<RecordKind | 'all'>('all');
  const [status, setStatus] = useState<'all' | 'approved' | 'draft'>('all');
  const [selected, setSelected] = useState<string | null>(null);

  useEffect(() => {
    if (state !== 'ready') return;
    (async () => {
      const all = await repo.current!.latest();
      setLatest(all);
      setPractices(
        new Map(all.filter((v) => v.kind === 'practice').map((v) => [v.recordId, v.content as Practice])),
      );
      setSelected((s) => s ?? 'wk-2027-07-12');
    })();
  }, [state, repo]);

  const loadVersions = useCallback(
    async (id: string) => setVersions([...(await repo.current!.versions(id))]),
    [repo],
  );
  useEffect(() => {
    if (selected && state === 'ready') void loadVersions(selected);
  }, [selected, state, loadVersions]);

  const shown = useMemo(
    () =>
      (latest ?? [])
        .filter((v) => kind === 'all' || v.kind === kind)
        .filter(
          (v) => status === 'all' || (status === 'approved' ? APPROVED.has(v.state) : DRAFTISH.has(v.state)),
        )
        .filter((v) => !query.trim() || recordTitle(v).toLowerCase().includes(query.trim().toLowerCase()))
        .sort(
          (a, b) =>
            KINDS.indexOf(a.kind) - KINDS.indexOf(b.kind) || recordTitle(a).localeCompare(recordTitle(b)),
        ),
    [latest, kind, status, query],
  );

  if (state === 'blocked') return <p className="muted-note">{STORE_BLOCKED}</p>;
  if (!latest) return <p>Loading planning records…</p>;

  const v = latest.find((x) => x.recordId === selected) ?? shown[0];
  const authorizedEntry = (x: PlanVersion) => [...x.history].reverse().find((h) => h.action === 'authorize');
  const lastApproved = [...versions].reverse().find((x) => APPROVED.has(x.state));
  const auth = lastApproved ? authorizedEntry(lastApproved) : undefined;
  const templates = latest.filter(
    (t) =>
      t.kind === 'template' &&
      (t.content as PlanVersion<'template'>['content']).source.recordId === v?.recordId,
  );
  const week = v?.kind === 'week' ? (v.content as PlanVersion<'week'>['content']) : undefined;
  const totals = week
    ? weekTotals(week.days.map((_, i) => dayProgram(week, i, 'Girls G3', practices)))
    : undefined;
  const link = v && HREF[v.kind];

  const exportVersion = () => {
    if (!v) return;
    const blob = new Blob([JSON.stringify(v, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${v.recordId}-v${v.version}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="library">
      <dl className="plan-kpis" aria-label="Library summary">
        <div>
          <dt>Total programs</dt>
          <dd>{latest.length}</dd>
          <dd className="kpi-note">Newest version of each record</dd>
        </div>
        <div>
          <dt>Authorized</dt>
          <dd>{latest.filter((x) => APPROVED.has(x.state)).length}</dd>
        </div>
        <div>
          <dt>Draft or in review</dt>
          <dd>{latest.filter((x) => DRAFTISH.has(x.state)).length}</dd>
        </div>
        <div>
          <dt>Seasons</dt>
          <dd>{latest.filter((x) => x.kind === 'season').length}</dd>
        </div>
      </dl>

      <div className="library-grid">
        <Panel title="Program explorer" icon={<Library size={18} />} detail={`${shown.length} shown`}>
          <label className="field">
            <span className="icon-label">
              <Search size={14} aria-hidden="true" /> Search programs
            </span>
            <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Title or name" />
          </label>
          <div className="field-row">
            <label className="field">
              <span>Type</span>
              <select value={kind} onChange={(e) => setKind(e.target.value as RecordKind | 'all')}>
                <option value="all">All types</option>
                {KINDS.map((k) => (
                  <option key={k} value={k}>
                    {KIND_LABELS[k]}
                  </option>
                ))}
              </select>
            </label>
            <label className="field">
              <span>Status</span>
              <select value={status} onChange={(e) => setStatus(e.target.value as typeof status)}>
                <option value="all">All statuses</option>
                <option value="approved">Authorized or later</option>
                <option value="draft">Draft or in review</option>
              </select>
            </label>
          </div>
          <ul className="program-list">
            {shown.map((x) => (
              <li key={x.recordId}>
                <button
                  type="button"
                  aria-pressed={x.recordId === v?.recordId}
                  onClick={() => setSelected(x.recordId)}
                >
                  <span>
                    <b>{recordTitle(x)}</b>
                    <small>
                      {KIND_LABELS[x.kind]} · {population(x)} · v{x.version}
                    </small>
                  </span>
                  <StateChip state={x.state} />
                </button>
              </li>
            ))}
            {shown.length === 0 && <li className="muted-note">No programs match.</li>}
          </ul>
        </Panel>

        {v && (
          <div className="library-detail">
            <Panel
              title={recordTitle(v)}
              icon={<Library size={18} />}
              action={<StateChip state={v.state} />}
              className="program-overview"
            >
              <dl className="dosage">
                <div>
                  <dt>Type</dt>
                  <dd>{KIND_LABELS[v.kind]}</dd>
                </div>
                <div>
                  <dt>Population</dt>
                  <dd>{population(v)}</dd>
                </div>
                <div>
                  <dt>Record</dt>
                  <dd>
                    {v.recordId} · v{v.version}
                  </dd>
                </div>
                {v.scheduledFor && (
                  <div>
                    <dt>Scheduled for</dt>
                    <dd>{v.scheduledFor}</dd>
                  </div>
                )}
              </dl>
              {week && totals && (
                <>
                  <h4 className="practice-subhead">Weekly totals · Girls G3</h4>
                  <dl className="cal-totals library-totals">
                    <div>
                      <dt>Running</dt>
                      <dd>{totals.miles} mi</dd>
                    </div>
                    <div>
                      <dt>Strength</dt>
                      <dd>{totals.strengthMinutes} min</dd>
                    </div>
                    <div>
                      <dt>Plyometrics</dt>
                      <dd>{totals.plyoEvents} events</dd>
                    </div>
                    <div>
                      <dt>Recovery</dt>
                      <dd>{totals.recoveryPrescribed + totals.recoveryOptional} min</dd>
                    </div>
                    <div>
                      <dt>Full rest</dt>
                      <dd>{totals.restDays}</dd>
                    </div>
                  </dl>
                </>
              )}
              <div className="add-component">
                {link && (
                  <Link className="text-action" href={`${link[0]}?${link[1]}=${v.recordId}`}>
                    Open in its workspace
                  </Link>
                )}
                <button type="button" className="secondary" onClick={exportVersion}>
                  <Download size={18} aria-hidden="true" /> Export v{v.version} (JSON)
                </button>
              </div>
            </Panel>

            <div className="practice-grid">
              <Panel
                title="Version history"
                icon={<History size={18} />}
                detail={`${versions.length} versions`}
              >
                <ol className="versions library-versions">
                  {[...versions].reverse().map((x) => (
                    <li key={x.version}>
                      <b>v{x.version}</b> <StateChip state={x.state} />
                      <small>
                        {STATE_LABELS[x.state]} · {when(x.history[x.history.length - 1].at)}
                        {x.basedOn ? ` · from v${x.basedOn}` : ''}
                      </small>
                    </li>
                  ))}
                </ol>
              </Panel>

              <Panel title="Governance & usage" icon={<ShieldCheck size={18} />}>
                <dl className="dosage governance">
                  <div>
                    <dt>Approval status</dt>
                    <dd>
                      {lastApproved
                        ? `${STATE_LABELS[lastApproved.state]} (v${lastApproved.version})`
                        : 'Not yet authorized'}
                    </dd>
                  </div>
                  <div>
                    <dt>Authorized by</dt>
                    <dd>{auth ? who(auth.by) : '—'}</dd>
                  </div>
                  <div>
                    <dt>Authorization date</dt>
                    <dd>{auth ? when(auth.at) : '—'}</dd>
                  </div>
                  <div>
                    <dt>Related templates</dt>
                    <dd>
                      {templates.length
                        ? templates
                            .map((t) => (t.content as PlanVersion<'template'>['content']).name)
                            .join(', ')
                        : 'None'}
                    </dd>
                  </div>
                </dl>
                <small className="panel-detail">
                  Review-only governance: roles are not enforced on a server.
                </small>
              </Panel>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
