'use client';
// 011-TA.8 Administrative & Operational Intelligence (EOS-TA-014): rules and placeholders over the Operations
// records, with no XC Intelligence connection. Command brief, sixteen readiness dimensions, findings with
// evidence and a risk register, dependencies and deadlines for the next competition, recommendations with a
// disposition lifecycle and the war room, planning laboratories with saved scenarios, performance indicators,
// and access. Every number links back to its originating area; nothing here changes an operational record.
import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import {
  Activity,
  Calculator,
  ClipboardList,
  GitBranch,
  Gauge,
  Lock,
  Radar,
  ShieldAlert,
} from 'lucide-react';
import { repository } from '../../lib/repository';
import { RecordError } from '../../lib/operations/errors';
import { BrowserOperationsRepository } from '../../lib/operations/repository';
import { TEAM_LABEL, normalizeHome, type TeamContext, type LineupState } from '../../lib/operations/home';
import {
  AGENDA,
  CLASSES,
  CLASS_LABEL,
  DEADLINE_LABEL,
  DEP_IDS,
  RISK_FAMILY_LABEL,
  STATUS_LABEL,
  acknowledgeFinding,
  addLink,
  addRisk,
  alternatives,
  criticalPath,
  daysBetween,
  deadlines,
  disposeRecommendation,
  disposeScenario,
  equipmentCapacity,
  financeForecast,
  findings,
  growth,
  indicators,
  meetDependencies,
  overlapMinutes,
  readiness16,
  recommendations,
  recordExecution,
  recordOutcome,
  removeLink,
  routeRisk,
  saveScenario,
  setRiskState,
  statusCounts,
  throughput,
  tickAgenda,
  transport,
  workforceCapacity,
  workstreams,
  type Classification,
  type IntelBook,
  type IntelInput,
  type RecState,
  type RiskFamily,
  type Status,
} from '../../lib/operations/opsintel';
import { dollars } from '../../lib/operations/equipment';
import type { SeasonPlan } from '../../lib/planning/season';
import { SAMPLE_COACHES } from '../../lib/planning/seed';
import { SNAPSHOT_DATE, longDate } from '../../lib/snapshot';
import { ActingAs } from '../competition/shared';
import { Panel } from '../design';
import { STORE_BLOCKED, usePlanningStore } from '../planning/records';
import { OperationsLayout } from './shared';
import { useOpsActor } from './delegation';
import { StateNote, useParam } from './states';
import { withReturn } from '../../lib/operations/links';
import {
  DEP_AREA,
  DIM_AREA,
  INDICATOR_AREA,
  allowed,
  areaOfSource,
  delegatedAreas,
  scoped,
  type Delegation,
} from '../../lib/operations/delegation';
import { useOpsTeam } from './context';

type Tab =
  | 'command'
  | 'readiness'
  | 'findings'
  | 'dependencies'
  | 'decisions'
  | 'forecasting'
  | 'performance'
  | 'access';
const TABS: [Tab, string, typeof Gauge][] = [
  ['command', 'Command center', Gauge],
  ['readiness', 'Readiness', Radar],
  ['findings', 'Findings & risks', ShieldAlert],
  ['dependencies', 'Dependencies & deadlines', GitBranch],
  ['decisions', 'Decisions & war room', ClipboardList],
  ['forecasting', 'Forecasting & scenarios', Calculator],
  ['performance', 'Performance', Activity],
  ['access', 'Access', Lock],
];
const TODAY = SNAPSHOT_DATE;
const coach = (id: string) => SAMPLE_COACHES.find((c) => c.id === id)?.name ?? id;
const statusTone = (s: Status) =>
  s === 'confirmed'
    ? 'ob-ok'
    : s === 'notApplicable'
      ? 'ob-na'
      : s === 'restricted' || s === 'unresolved'
        ? 'ob-open'
        : 'ob-review';
const classTone = (c: Classification) =>
  c === 'critical' ? 'ob-open' : c === 'info' ? 'ob-na' : 'ob-review';
type Act = (f: (b: IntelBook) => IntelBook, ok: string) => Promise<boolean>;
interface P {
  deleg: Delegation;
  x: IntelInput;
  book: IntelBook;
  act: Act;
  role: string;
  stamp: () => { by: string; at: string };
}

function Num({
  label,
  value,
  on,
  step = 1,
}: {
  label: string;
  value: number;
  on: (n: number) => void;
  step?: number;
}) {
  return (
    <label className="field">
      <span>{label}</span>
      <input type="number" min={0} step={step} value={value} onChange={(e) => on(Number(e.target.value))} />
    </label>
  );
}

export function OperationalIntelligence() {
  const repo = useMemo(() => new BrowserOperationsRepository(), []);
  const store = usePlanningStore();
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const [x, setX] = useState<Omit<IntelInput, 'meets' | 'lineups' | 'team'> | null>(null);
  const [book, setBook] = useState<IntelBook | null>(null);
  const [season, setSeason] = useState<SeasonPlan | null | undefined>(undefined);
  const [lineups, setLineups] = useState<LineupState[]>([]);
  const [team, setTeam] = useOpsTeam();
  const [actorId, setActorId] = useOpsActor();
  const [msg, setMsg] = useState<{ tone: 'ok' | 'error'; text: string } | null>(null);
  const actor = SAMPLE_COACHES.find((c) => c.id === actorId)!;
  const tab = (TABS.find(([t]) => t === params.get('tab'))?.[0] ?? 'command') as Tab;
  const reload = useCallback(async () => {
    setX({
      book: await repo.equipment(),
      trips: await repo.trips(),
      home: normalizeHome(await repo.home()),
      registration: await repo.registration(),
      clearance: await repo.clearance(),
      finance: await repo.finance(),
      staff: await repo.staff(),
      facilities: await repo.facilities(),
      meetops: await repo.meetops(),
      hosting: await repo.hosting(),
      volunteers: await repo.volunteers(),
      documents: await repo.documents(),
      communications: await repo.communications(),
      roster: repository.list(),
      today: TODAY,
    });
    setBook(await repo.intel());
  }, [repo]);
  useEffect(() => {
    void reload();
  }, [reload]);
  useEffect(() => {
    if (store.state !== 'ready' || !store.repo.current) return;
    void Promise.all([store.repo.current.latest('season'), store.repo.current.latest('lineup')]).then(
      ([s, l]) => {
        setSeason(s[0]?.content ?? null);
        setLineups(
          l.map((v) => ({
            competitionId: v.content.competitionId,
            division: v.content.division,
            state: v.state,
            entries: Object.keys(v.content.entries).length,
          })),
        );
      },
    );
  }, [store.state, store.repo]);
  const go = (t: Tab, extra?: Record<string, string>) => {
    const q = new URLSearchParams(params.toString());
    q.set('tab', t);
    for (const [k, v] of Object.entries(extra ?? {})) q.set(k, v);
    router.replace(`${pathname}?${q.toString()}`, { scroll: false });
  };
  if (store.state === 'blocked')
    return (
      <OperationsLayout current="intelligence">
        <p className="muted-note">{STORE_BLOCKED}</p>
      </OperationsLayout>
    );
  if (!x || !book || season === undefined)
    return (
      <OperationsLayout current="intelligence">
        <p>Loading operations records…</p>
      </OperationsLayout>
    );
  const input: IntelInput = { ...x, meets: season?.competitions ?? [], lineups, team };
  const stamp = () => ({ by: actor.id, at: new Date().toISOString() });
  const act: Act = async (f, ok) => {
    try {
      const next = f(book);
      await repo.saveIntel(next);
      setBook(next);
      setMsg(ok ? { tone: 'ok', text: ok } : null);
      return true;
    } catch (e) {
      setMsg({ tone: 'error', text: e instanceof RecordError ? e.message : (e as Error).message });
      return false;
    }
  };
  const deleg = delegatedAreas(input.home, actor);
  const p: P = { x: input, deleg, book, act, role: actor.role, stamp };
  return (
    <OperationsLayout current="intelligence">
      <div className="comp-page ops">
        <div className="live-modes">
          <div className="mode-tabs" role="tablist" aria-label="Intelligence workspaces">
            {TABS.map(([t, label, Icon]) => (
              <button key={t} type="button" role="tab" aria-selected={tab === t} onClick={() => go(t)}>
                <Icon size={16} aria-hidden="true" /> {label}
              </button>
            ))}
          </div>
        </div>
        <div className="comp-controls">
          <label className="field">
            <span>Team context</span>
            <select value={team} onChange={(e) => setTeam(e.target.value as TeamContext)}>
              {(Object.keys(TEAM_LABEL) as TeamContext[]).map((t) => (
                <option key={t} value={t}>
                  {TEAM_LABEL[t]}
                </option>
              ))}
            </select>
          </label>
          <p className="ops-context">
            Rules and placeholders · no XC Intelligence connection · changes no record
          </p>
          <ActingAs actorId={actorId} onChange={setActorId} />
        </div>
        {msg && <p className={`builder-message ${msg.tone}`}>{msg.text}</p>}
        {tab === 'command' && <Command {...p} go={go} />}
        {tab === 'readiness' && <Readiness x={input} deleg={deleg} />}
        {tab === 'findings' && <Findings {...p} />}
        {tab === 'dependencies' && <Dependencies {...p} />}
        {tab === 'decisions' && <Decisions {...p} />}
        {tab === 'forecasting' && <Forecasting {...p} />}
        {tab === 'performance' && <Performance x={input} deleg={deleg} />}
        {tab === 'access' && <Access />}
        <small className="review-only">
          Derived from fictional Operations records on this device. Intelligence explains and organizes; each
          area keeps its records and authority, and nothing here authorizes participation.
        </small>
      </div>
    </OperationsLayout>
  );
}

function Command({ x, deleg, book, go }: P & { go: (t: Tab, extra?: Record<string, string>) => void }) {
  const fsc = scoped(deleg, findings(x), (f) => f.area);
  const fs = fsc.shown;
  const depAll = meetDependencies(x, book.links);
  const dep = { ...depAll, deps: depAll.deps.filter((d) => allowed(deleg, DEP_AREA[d.id])) };
  const withheld = fsc.withheld + depAll.deps.length - dep.deps.length;
  const open = dep.deps.filter((d) => ['unresolved', 'unknown', 'partial'].includes(d.status));
  const recs = recommendations(fs, TODAY);
  const pending =
    fs.filter((f) => f.classification === 'monitoring').length + recs.filter((r) => !book.recs[r.id]).length;
  const soon = fs.filter((f) => f.due && daysBetween(TODAY, f.due) <= 14).length;
  const tiles: [string, number, Tab][] = [
    ['Open findings', fs.length, 'findings'],
    [
      'Time-sensitive',
      fs.filter((f) => ['critical', 'timeSensitive'].includes(f.classification)).length,
      'findings',
    ],
    ['Deadlines within 14 days', soon, 'dependencies'],
    ['Unresolved dependencies', open.length, 'dependencies'],
    ['Pending decisions', pending, 'decisions'],
  ];
  const top = fs.filter((f) => ['critical', 'timeSensitive'].includes(f.classification)).slice(0, 6);
  return (
    <>
      <Panel title="Operational intelligence brief" icon={<Gauge size={18} />} detail={longDate(TODAY)}>
        <ScopeNote n={withheld} />
        <ul className="doc-tiles">
          {tiles.map(([label, v, t]) => (
            <li key={label}>
              <button type="button" onClick={() => go(t)}>
                <span className="readiness-value">{v}</span>
                <span>{label}</span>
              </button>
            </li>
          ))}
        </ul>
        {dep.meet && (
          <p className="ops-context">
            Next competition: {dep.meet.name}, {longDate(dep.meet.date)} · {open.length} of {dep.deps.length}{' '}
            preparation dependencies not confirmed
          </p>
        )}
        <small className="panel-detail">
          Counts of findings, not a readiness score. Findings come from each area’s rules and keep their
          source.
        </small>
      </Panel>
      <Panel title="Priority intelligence" icon={<ShieldAlert size={18} />}>
        <ul className="obs-log">
          {top.map((f) => (
            <li key={f.id}>
              <span className="ob-head">
                <b>{f.title}</b>
                <span className={`ob-cell ${classTone(f.classification)}`}>
                  {CLASS_LABEL[f.classification]}
                </span>
              </span>
              <span>
                {f.source} · responsible {coach(f.authority)}
                {f.due ? ` · ${longDate(f.due)}` : ''}
              </span>
              <span className="exception-entry">
                <button type="button" className="secondary" onClick={() => go('findings', { finding: f.id })}>
                  Explain {f.title}
                </button>
              </span>
            </li>
          ))}
        </ul>
      </Panel>
    </>
  );
}

function Readiness({ x, deleg }: { x: IntelInput; deleg: Delegation }) {
  const dsc = scoped(deleg, readiness16(x), (d) => DIM_AREA[d.id]);
  const ds = dsc.shown;
  const c = statusCounts(ds);
  return (
    <Panel title="Sixteen readiness dimensions" icon={<Radar size={18} />} detail={TEAM_LABEL[x.team]}>
      <ScopeNote n={dsc.withheld} />
      <p className="calc-result" role="status">
        {c.confirmed} confirmed · {c.open} unresolved, partial or unknown · {c.restricted} restricted ·{' '}
        {c.notApplicable} not applicable
      </p>
      <div className="table-scroll" tabIndex={0} role="region" aria-label="Readiness dimensions">
        <table className="prescriptions">
          <thead>
            <tr>
              <th scope="col">Dimension</th>
              <th scope="col">Status</th>
              <th scope="col">Evidence</th>
              <th scope="col">Originating authority</th>
            </tr>
          </thead>
          <tbody>
            {ds.map((d) => (
              <tr key={d.id}>
                <th scope="row">
                  {d.label}
                  <small>{d.rule}</small>
                </th>
                <td>
                  <span className={`ob-cell ${statusTone(d.status)}`}>{STATUS_LABEL[d.status]}</span>
                </td>
                <td>{d.evidence}</td>
                <td>{d.authority}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <small className="panel-detail">
        These counts are not a composite score. Unknown is never treated as confirmed, the absence of a
        recorded problem is not readiness, and even all confirmed would not authorize participation.
      </small>
    </Panel>
  );
}

function Findings({ x, deleg, book, act, role, stamp }: P) {
  const here = useSearchParams();
  const fsc = scoped(deleg, findings(x), (f) => f.area);
  const fs = fsc.shown;
  const [clsRaw, setCls] = useParam('class', 'all');
  const cls = clsRaw as Classification | 'all';
  const list = cls === 'all' ? fs : fs.filter((f) => f.classification === cls);
  const [sel, setSel] = useParam('finding', '');
  const cur = fs.find((f) => f.id === sel) ?? list[0] ?? null;
  const [risk, setRisk] = useState({
    title: '',
    family: 'logistics' as RiskFamily,
    consequence: 'material' as 'limited' | 'material' | 'major',
    basis: 'observation' as 'observation' | 'forecast' | 'unverified',
    evidence: '',
    date: '2027-08-20',
    restriction: false,
  });
  const [note, setNote] = useState('');
  const route = routeRisk({
    consequence: risk.consequence,
    days: risk.date ? daysBetween(TODAY, risk.date) : null,
    basis: risk.basis,
    restriction: risk.restriction,
  });
  return (
    <>
      <div className="comp-grid wide-left">
        <Panel title="Findings" icon={<ShieldAlert size={18} />} detail={`${list.length} shown`}>
          <ScopeNote n={fsc.withheld} />
          <label className="field">
            <span>Classification</span>
            <select value={cls} onChange={(e) => setCls(e.target.value as 'all')}>
              <option value="all">All findings</option>
              {CLASSES.map((c) => (
                <option key={c} value={c}>
                  {CLASS_LABEL[c]}
                </option>
              ))}
            </select>
          </label>
          <ul className="doc-queue">
            {list.map((f) => (
              <li key={f.id}>
                <button type="button" aria-pressed={cur?.id === f.id} onClick={() => setSel(f.id)}>
                  <span>
                    <b>{f.title}</b>
                    <small>{f.source}</small>
                  </span>
                  <span className={`ob-cell ${classTone(f.classification)}`}>
                    {CLASS_LABEL[f.classification]}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </Panel>
        {cur ? (
          <Panel title={cur.title} icon={<ShieldAlert size={18} />} detail={CLASS_LABEL[cur.classification]}>
            <dl className="dosage">
              <div>
                <dt>Observed</dt>
                <dd>{cur.detail}</dd>
              </div>
              <div>
                <dt>Rule</dt>
                <dd>{cur.rationale}</dd>
              </div>
              <div>
                <dt>Source</dt>
                <dd>{cur.source}</dd>
              </div>
              <div>
                <dt>Responsible authority</dt>
                <dd>{coach(cur.authority)}</dd>
              </div>
              <div>
                <dt>Time dependency</dt>
                <dd>{cur.due ? longDate(cur.due) : 'No date recorded'}</dd>
              </div>
              <div>
                <dt>Uncertainty</dt>
                <dd>{cur.uncertainty}</dd>
              </div>
            </dl>
            <div className="exception-entry">
              <Link
                className="secondary button-link"
                href={withReturn(cur.href, `/operations/intelligence/?${here.toString()}`)}
              >
                Open in {cur.source}
              </Link>
              <button
                type="button"
                className="secondary"
                onClick={() =>
                  act(
                    (b) => acknowledgeFinding(b, cur.id, stamp()),
                    'Acknowledged; the finding stays open until its source changes.',
                  )
                }
              >
                Acknowledge
              </button>
            </div>
            {book.acks[cur.id] && (
              <p className="ops-context">
                Acknowledged by {coach(book.acks[cur.id].by)} · still open: acknowledgment resolves nothing
              </p>
            )}
          </Panel>
        ) : (
          <Panel title="Finding">
            <StateNote kind="empty" title="No findings in this view">
              Choose another classification, or nothing currently needs attention in your areas.
            </StateNote>
          </Panel>
        )}
      </div>
      <div className="comp-grid wide-left">
        <Panel title="Risk register" detail={`${book.risks.length} records`}>
          <ul className="obs-log">
            {book.risks.map((r) => (
              <li key={r.id} className={r.state === 'closed' ? 'cancelled' : undefined}>
                <span className="ob-head">
                  <b>{r.title}</b>
                  <span className={`ob-cell ${r.state === 'closed' ? 'ob-na' : 'ob-review'}`}>
                    {r.state === 'open' ? 'Open' : r.state === 'mitigating' ? 'Mitigating' : 'Closed'}
                  </span>
                </span>
                <span>
                  {RISK_FAMILY_LABEL[r.family]} · {r.consequence} consequence · {r.basis} · {r.evidence}
                  {r.dependencyDate ? ` · by ${longDate(r.dependencyDate)}` : ''}
                </span>
                <span>
                  Routing:{' '}
                  {
                    CLASS_LABEL[
                      routeRisk({
                        consequence: r.consequence,
                        days: r.dependencyDate ? daysBetween(TODAY, r.dependencyDate) : null,
                        basis: r.basis,
                        restriction: r.restriction,
                      }).classification
                    ]
                  }
                </span>
                {r.state !== 'closed' && (
                  <span className="exception-entry">
                    <label className="field">
                      <span>{r.title}: update note</span>
                      <input value={note} onChange={(e) => setNote(e.target.value)} />
                    </label>
                    {r.state === 'open' && (
                      <button
                        type="button"
                        className="secondary"
                        onClick={() =>
                          act(
                            (b) => setRiskState(b, r.id, 'mitigating', note, role, stamp()),
                            'Mitigation recorded.',
                          )
                        }
                      >
                        Record mitigation
                      </button>
                    )}
                    <button
                      type="button"
                      className="secondary"
                      disabled={role !== 'head'}
                      onClick={() =>
                        act(
                          (b) => setRiskState(b, r.id, 'closed', note, role, stamp()),
                          'Risk closed; history kept.',
                        )
                      }
                    >
                      Close risk
                    </button>
                  </span>
                )}
              </li>
            ))}
          </ul>
        </Panel>
        <Panel title="Record a risk">
          <div className="checkout-form">
            <label className="field">
              <span>Risk title</span>
              <input value={risk.title} onChange={(e) => setRisk({ ...risk, title: e.target.value })} />
            </label>
            <label className="field">
              <span>Risk family</span>
              <select
                value={risk.family}
                onChange={(e) => setRisk({ ...risk, family: e.target.value as RiskFamily })}
              >
                {(Object.keys(RISK_FAMILY_LABEL) as RiskFamily[]).map((k) => (
                  <option key={k} value={k}>
                    {RISK_FAMILY_LABEL[k]}
                  </option>
                ))}
              </select>
            </label>
            <label className="field">
              <span>Potential consequence</span>
              <select
                value={risk.consequence}
                onChange={(e) => setRisk({ ...risk, consequence: e.target.value as 'major' })}
              >
                <option value="limited">Limited disruption</option>
                <option value="material">Material disruption</option>
                <option value="major">Major disruption</option>
              </select>
            </label>
            <label className="field">
              <span>Evidence basis</span>
              <select
                value={risk.basis}
                onChange={(e) => setRisk({ ...risk, basis: e.target.value as 'forecast' })}
              >
                <option value="observation">Verified observation</option>
                <option value="forecast">Forecast</option>
                <option value="unverified">Unverified report</option>
              </select>
            </label>
            <label className="field">
              <span>Supporting evidence</span>
              <input value={risk.evidence} onChange={(e) => setRisk({ ...risk, evidence: e.target.value })} />
            </label>
            <label className="field">
              <span>Dependency date</span>
              <input
                type="date"
                value={risk.date}
                onChange={(e) => setRisk({ ...risk, date: e.target.value })}
              />
            </label>
            <label className="ack">
              <input
                type="checkbox"
                checked={risk.restriction}
                onChange={(e) => setRisk({ ...risk, restriction: e.target.checked })}
              />
              <span>An authorized restriction is already in effect</span>
            </label>
          </div>
          <p className="calc-result" role="status">
            {CLASS_LABEL[route.classification]}: {route.reason}
          </p>
          <button
            type="button"
            className="primary"
            onClick={() =>
              act(
                (b) =>
                  addRisk(
                    b,
                    {
                      title: risk.title,
                      family: risk.family,
                      consequence: risk.consequence,
                      basis: risk.basis,
                      evidence: risk.evidence,
                      dependencyDate: risk.date || null,
                      restriction: risk.restriction,
                      mitigation: '',
                    },
                    stamp(),
                  ),
                'Risk recorded with its evidence.',
              )
            }
          >
            Record risk
          </button>
          <small className="panel-detail">
            Routing rules, not risk probabilities or safety determinations. An unverified report may still
            need urgent escalation.
          </small>
        </Panel>
      </div>
    </>
  );
}

function Dependencies({ x, deleg, book, act }: P) {
  const { meet, deps: allDeps } = meetDependencies(x, book.links);
  const deps = allDeps.filter((d) => allowed(deleg, DEP_AREA[d.id]));
  const name = (id: string) => deps.find((d) => d.id === id)?.label ?? id;
  const [from, setFrom] = useState('itinerary');
  const [to, setTo] = useState('staff');
  const dlc = scoped(deleg, deadlines(x), (d) => areaOfSource(d.source));
  const dl = dlc.shown;
  const withheld = allDeps.length - deps.length + dlc.withheld;
  return (
    <div className="comp-grid wide-left">
      <Panel
        title={meet ? `${meet.name} preparation` : 'Competition preparation'}
        icon={<GitBranch size={18} />}
        detail={meet ? longDate(meet.date) : 'No upcoming competition'}
      >
        <ScopeNote n={withheld} />
        <ul className="obs-log">
          {deps.map((d) => (
            <li key={d.id}>
              <span className="ob-head">
                <b>{d.label}</b>
                <span className={`ob-cell ${statusTone(d.status)}`}>{STATUS_LABEL[d.status]}</span>
              </span>
              <span>
                {d.evidence} · {d.authority}
              </span>
              {d.dependsOn.length > 0 && <span>Depends on: {d.dependsOn.map(name).join(', ')}</span>}
            </li>
          ))}
        </ul>
        <h4 className="practice-subhead">Add a dependency</h4>
        <div className="checkout-form">
          <label className="field">
            <span>Dependency</span>
            <select value={from} onChange={(e) => setFrom(e.target.value)}>
              {DEP_IDS.map((id) => (
                <option key={id} value={id}>
                  {name(id)}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            <span>Depends on</span>
            <select value={to} onChange={(e) => setTo(e.target.value)}>
              {DEP_IDS.map((id) => (
                <option key={id} value={id}>
                  {name(id)}
                </option>
              ))}
            </select>
          </label>
        </div>
        <button
          type="button"
          className="secondary"
          onClick={() => act((b) => addLink(b, allDeps, from, to), 'Dependency added.')}
        >
          Add dependency
        </button>
        {book.links.length > 0 && (
          <ul className="supp-rows">
            {book.links.map((l) => (
              <li key={`${l.from}-${l.to}`}>
                <span>
                  {name(l.from)} depends on {name(l.to)}
                </span>
                <button
                  type="button"
                  className="secondary"
                  aria-label={`Remove ${name(l.from)} depends on ${name(l.to)}`}
                  onClick={() => act((b) => removeLink(b, l.from, l.to), 'Dependency removed.')}
                >
                  Remove
                </button>
              </li>
            ))}
          </ul>
        )}
        <small className="panel-detail">
          Each dependency is read from its originating record. Circular dependencies are refused. This is not
          a competition authorization workflow.
        </small>
      </Panel>
      <Panel title="Deadlines" detail="Next 60 days">
        <ul className="supp-rows">
          {dl.map((d, k) => (
            <li key={k}>
              <span>
                <b>{d.title}</b>
                <small>
                  {DEADLINE_LABEL[d.kind]} · {longDate(d.date)}
                  {d.date < TODAY ? ' (passed)' : ''} · {d.source}
                </small>
              </span>
            </li>
          ))}
        </ul>
        <small className="panel-detail">
          Submission deadlines, review deadlines, expiration dates and schedules stay distinct. Dates are
          Eastern time; expired evidence is never renewed automatically.
        </small>
      </Panel>
    </div>
  );
}

function Decisions({ x, deleg, book, act, role, stamp }: P) {
  const fsc = scoped(deleg, findings(x), (f) => f.area);
  const fs = fsc.shown;
  const recs = recommendations(fs, TODAY);
  const [note, setNote] = useState<Record<string, string>>({});
  const [ref, setRef] = useState<Record<string, string>>({});
  const ws = workstreams(x, fs);
  const head = role === 'head';
  return (
    <>
      <div className="comp-grid wide-left">
        <Panel
          title="Next best actions"
          icon={<ClipboardList size={18} />}
          detail={`${recs.length} recommendations`}
        >
          <ScopeNote n={fsc.withheld} />
          <ul className="obs-log">
            {recs.map((r) => {
              const d = book.recs[r.id];
              return (
                <li key={r.id}>
                  <span className="ob-head">
                    <b>{r.finding.title}</b>
                    <span className={`ob-cell ${d?.outcome ? 'ob-ok' : d ? 'ob-review' : 'ob-na'}`}>
                      {d?.outcome
                        ? 'Outcome verified'
                        : d?.execution
                          ? 'Executed: outcome not verified'
                          : d
                            ? d.state[0].toUpperCase() + d.state.slice(1)
                            : 'Awaiting review'}
                    </span>
                  </span>
                  <span>{r.action}</span>
                  <span>
                    Alternatives: {r.alternatives.join('; ')} · responsible {coach(r.finding.authority)} ·
                    valid to {longDate(r.validUntil)}
                  </span>
                  <span className="exception-entry">
                    {!d?.execution && (
                      <>
                        <label className="field">
                          <span>{r.finding.title}: disposition note</span>
                          <input
                            value={note[r.id] ?? ''}
                            onChange={(e) => setNote({ ...note, [r.id]: e.target.value })}
                          />
                        </label>
                        {(['accepted', 'deferred', 'rejected'] as RecState[]).map((s) => (
                          <button
                            key={s}
                            type="button"
                            className="secondary"
                            disabled={!head}
                            aria-label={`${s === 'accepted' ? 'Accept' : s === 'deferred' ? 'Defer' : 'Reject'} ${r.finding.title}`}
                            onClick={() =>
                              act(
                                (b) => disposeRecommendation(b, r.id, s, note[r.id] ?? '', role, stamp()),
                                `Recommendation ${s}.`,
                              )
                            }
                          >
                            {s === 'accepted' ? 'Accept' : s === 'deferred' ? 'Defer' : 'Reject'}
                          </button>
                        ))}
                      </>
                    )}
                    {d && ['accepted', 'amended'].includes(d.state) && !d.execution && (
                      <>
                        <label className="field">
                          <span>{r.finding.title}: workflow reference</span>
                          <input
                            value={ref[r.id] ?? ''}
                            onChange={(e) => setRef({ ...ref, [r.id]: e.target.value })}
                          />
                        </label>
                        <button
                          type="button"
                          className="secondary"
                          aria-label={`Record execution for ${r.finding.title}`}
                          onClick={() =>
                            act(
                              (b) => recordExecution(b, r.id, ref[r.id] ?? '', stamp()),
                              'Execution reference recorded; not yet resolved.',
                            )
                          }
                        >
                          Record execution
                        </button>
                      </>
                    )}
                    {d?.execution && !d.outcome && (
                      <button
                        type="button"
                        className="primary"
                        aria-label={`Verify outcome for ${r.finding.title}`}
                        onClick={() =>
                          act(
                            (b) =>
                              recordOutcome(
                                b,
                                r.id,
                                fs.map((f) => f.id),
                                stamp(),
                              ),
                            'Outcome verified: the condition is no longer observed.',
                          )
                        }
                      >
                        Verify outcome
                      </button>
                    )}
                  </span>
                </li>
              );
            })}
          </ul>
          <small className="panel-detail">
            Accepting is not doing, and doing is not resolving: an outcome is verified only when the
            originating condition is no longer observed. Only the head coach records dispositions in this
            build.
          </small>
        </Panel>
        <div>
          <Panel title="War room workstreams" detail="Owners keep their authority">
            <div className="table-scroll" tabIndex={0} role="region" aria-label="Workstreams">
              <table className="prescriptions">
                <thead>
                  <tr>
                    <th scope="col">Workstream</th>
                    <th scope="col">Open</th>
                    <th scope="col">Time-sensitive</th>
                    <th scope="col">Decisions</th>
                    <th scope="col">Owner</th>
                  </tr>
                </thead>
                <tbody>
                  {ws.map((w) => (
                    <tr key={w.area}>
                      <th scope="row">{w.label}</th>
                      <td>{w.open}</td>
                      <td>{w.timeSensitive}</td>
                      <td>{w.decisions}</td>
                      <td>{coach(w.owner)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Panel>
          <Panel
            title="Review agenda"
            detail={`${Object.keys(book.agenda).length}/${AGENDA.length} reviewed`}
          >
            <ul className="supp-rows">
              {AGENDA.map((k) => (
                <li key={k}>
                  <label className="ack">
                    <input
                      type="checkbox"
                      checked={!!book.agenda[k]}
                      onChange={(e) => act((b) => tickAgenda(b, k, e.target.checked, stamp()), '')}
                    />
                    <span>{k}</span>
                  </label>
                </li>
              ))}
            </ul>
            <small className="panel-detail">Agenda ticks record planning acknowledgment only.</small>
          </Panel>
        </div>
      </div>
    </>
  );
}

function Forecasting({ book, act, role, stamp }: P) {
  const [cp, setCp] = useState({ a: 3, b: 2, c: 4, d: 1, w: 10 });
  const cpr = criticalPath(cp.a, cp.b, cp.c, cp.d, cp.w);
  const [ff, setFf] = useState({ budget: 18000, actual: 9500, committed: 3500, forecast: 4200 });
  const ffr = financeForecast(ff.budget * 100, ff.actual * 100, ff.committed * 100, ff.forecast * 100);
  const [eq, setEq] = useState({ demand: 36, inventory: 42, restricted: 4, other: 6 });
  const eqr = equipmentCapacity(eq.demand, eq.inventory, eq.restricted, eq.other);
  const [wf, setWf] = useState({ required: 48, people: 8, hours: 5, reserve: 10 });
  const wfr = workforceCapacity(wf.required, wf.people, wf.hours, wf.reserve);
  const [fo, setFo] = useState({ start: '16:00', dur: 2 });
  const fom = overlapMinutes(fo.start, fo.dur * 60, '16:30', '18:00');
  const [tr, setTr] = useState({ athletes: 42, staff: 5, other: 3, vehicles: 2, seats: 24 });
  const trr = transport(tr.athletes, tr.staff, tr.other, tr.vehicles, tr.seats);
  const [gr, setGr] = useState({ enrollment: 80, pct: 25, reqs: 5, minutes: 6, uniforms: 95 });
  const grr = growth(gr.enrollment, gr.pct, gr.reqs, gr.minutes, gr.uniforms);
  const [al, setAl] = useState({
    budget: 2500,
    demand: 50,
    aCost: 2200,
    aSeats: 48,
    bCost: 2700,
    bSeats: 56,
  });
  const [alA, alB] = alternatives(al.budget * 100, al.demand, [
    { cost: al.aCost * 100, seats: al.aSeats },
    { cost: al.bCost * 100, seats: al.bSeats },
  ]);
  const [ref, setRef] = useState('');
  const save = (kind: string, inputs: Record<string, number>, result: string) =>
    act(
      (b) => saveScenario(b, kind, inputs, result, stamp()),
      'Scenario saved apart from operational records.',
    );
  const money = (c: number) => (c < 0 ? `−${dollars(-c)}` : dollars(c));
  const lab = (
    title: string,
    fields: [string, number, (n: number) => void][],
    result: string,
    kind: string,
    note: string,
  ) => (
    <Panel title={title}>
      <div className="checkout-form">
        {fields.map(([label, v, on]) => (
          <Num key={label} label={label} value={v} on={on} />
        ))}
      </div>
      <p className="calc-result" role="status">
        {result}
      </p>
      <button
        type="button"
        className="secondary"
        onClick={() => save(kind, Object.fromEntries(fields.map(([l, v]) => [l, v])), result)}
      >
        Save {title.toLowerCase()} scenario
      </button>
      <small className="panel-detail">{note}</small>
    </Panel>
  );
  const ptr = (n: number | null) => (n === null ? 'n/a' : dollars(n));
  return (
    <>
      <div className="comp-grid">
        {lab(
          'Critical path',
          [
            ['A: requirements review (days)', cp.a, (n) => setCp({ ...cp, a: n })],
            ['B: transportation (days)', cp.b, (n) => setCp({ ...cp, b: n })],
            ['C: document review (days)', cp.c, (n) => setCp({ ...cp, c: n })],
            ['D: final review (days)', cp.d, (n) => setCp({ ...cp, d: n })],
            ['Planning window (days)', cp.w, (n) => setCp({ ...cp, w: n })],
          ],
          `Critical path ${cpr.duration} days · planning margin ${cpr.margin} days`,
          'Critical path',
          'B and C run together after A; D follows both. Holidays, external delays and approvals excluded.',
        )}
        {lab(
          'Season expenditure',
          [
            ['Approved budget ($)', ff.budget, (n) => setFf({ ...ff, budget: n })],
            ['Actual expenditure ($)', ff.actual, (n) => setFf({ ...ff, actual: n })],
            ['Remaining commitments ($)', ff.committed, (n) => setFf({ ...ff, committed: n })],
            ['Additional forecast ($)', ff.forecast, (n) => setFf({ ...ff, forecast: n })],
          ],
          `Projected ${money(ffr.projected)} · budget margin ${money(ffr.margin)}`,
          'Season expenditure',
          'Actuals, commitments and forecast assumed not to overlap. Margin is not cash or spending authority (TA-004).',
        )}
        {lab(
          'Equipment allocation',
          [
            ['New equipment demand', eq.demand, (n) => setEq({ ...eq, demand: n })],
            ['Represented inventory', eq.inventory, (n) => setEq({ ...eq, inventory: n })],
            ['Restricted or unavailable', eq.restricted, (n) => setEq({ ...eq, restricted: n })],
            ['Other allocations', eq.other, (n) => setEq({ ...eq, other: n })],
          ],
          `${eqr.remaining} units remaining · shortfall ${eqr.shortfall}`,
          'Equipment allocation',
          'Interchangeable units in one window assumed; fit, inspection and serviceability are governed in TA-005.',
        )}
        {lab(
          'Workforce demand',
          [
            ['Required person-hours', wf.required, (n) => setWf({ ...wf, required: n })],
            ['Qualified people available', wf.people, (n) => setWf({ ...wf, people: n })],
            ['Hours per person', wf.hours, (n) => setWf({ ...wf, hours: n })],
            ['Planning reserve (%)', wf.reserve, (n) => setWf({ ...wf, reserve: n })],
          ],
          `Planning capacity ${wfr.capacity.toFixed(1)} h · shortfall ${wfr.shortfall.toFixed(1)} h`,
          'Workforce demand',
          'Person-hours do not establish simultaneous staffing, role qualifications or safeguarding.',
        )}
        <Panel title="Facility overlap">
          <p className="ops-context">Existing reservation 16:30–18:00</p>
          <div className="checkout-form">
            <label className="field">
              <span>Proposed start</span>
              <input type="time" value={fo.start} onChange={(e) => setFo({ ...fo, start: e.target.value })} />
            </label>
            <Num label="Duration (hours)" value={fo.dur} on={(n) => setFo({ ...fo, dur: n })} step={0.5} />
          </div>
          <p className="calc-result" role="status">
            {fom} minutes of overlap
          </p>
          <small className="panel-detail">
            Exclusive use assumed; facility authorities decide restrictions (TA-011).
          </small>
        </Panel>
        {lab(
          'Transportation demand',
          [
            ['Athletes traveling', tr.athletes, (n) => setTr({ ...tr, athletes: n })],
            ['Staff traveling', tr.staff, (n) => setTr({ ...tr, staff: n })],
            ['Other travelers', tr.other, (n) => setTr({ ...tr, other: n })],
            ['Vehicles', tr.vehicles, (n) => setTr({ ...tr, vehicles: n })],
            ['Usable seats per vehicle', tr.seats, (n) => setTr({ ...tr, seats: n })],
          ],
          `Demand ${trr.demand} · capacity ${trr.capacity} · ${trr.need} more seats needed · ${trr.spare} spare`,
          'Transportation demand',
          'Demand is not a reservation; capacity is not suitability, accessibility or driver qualification.',
        )}
        {lab(
          'Season growth',
          [
            ['Current enrollment', gr.enrollment, (n) => setGr({ ...gr, enrollment: n })],
            ['Enrollment change (%)', gr.pct, (n) => setGr({ ...gr, pct: n })],
            ['Document requirements per athlete', gr.reqs, (n) => setGr({ ...gr, reqs: n })],
            ['Review minutes per requirement', gr.minutes, (n) => setGr({ ...gr, minutes: n })],
            ['Usable uniform sets', gr.uniforms, (n) => setGr({ ...gr, uniforms: n })],
          ],
          `${grr.projected} athletes · ${grr.instances} requirement instances · ${grr.hours.toFixed(1)} h review · uniform shortfall ${grr.uniformShortfall}`,
          'Season growth',
          'Hypothetical growth, rounded up to whole athletes. Not a validated enrollment prediction.',
        )}
        <Panel title="Travel alternatives">
          <div className="checkout-form">
            <Num label="Budget allocation ($)" value={al.budget} on={(n) => setAl({ ...al, budget: n })} />
            <Num label="Traveler demand" value={al.demand} on={(n) => setAl({ ...al, demand: n })} />
            <Num label="Alternative A cost ($)" value={al.aCost} on={(n) => setAl({ ...al, aCost: n })} />
            <Num label="Alternative A seats" value={al.aSeats} on={(n) => setAl({ ...al, aSeats: n })} />
            <Num label="Alternative B cost ($)" value={al.bCost} on={(n) => setAl({ ...al, bCost: n })} />
            <Num label="Alternative B seats" value={al.bSeats} on={(n) => setAl({ ...al, bSeats: n })} />
          </div>
          <p className="calc-result" role="status">
            A: margin {money(alA.margin)} · {alA.shortfall} seats short · {ptr(alA.perTraveler)} per traveler
          </p>
          <p className="calc-result" role="status">
            B: margin {money(alB.margin)} · {alB.shortfall} seats short · {ptr(alB.perTraveler)} per traveler
          </p>
          <small className="panel-detail">
            Neither alternative is selected; budget and seats stay separate dimensions.
          </small>
        </Panel>
      </div>
      <Panel
        title="Saved scenarios"
        icon={<Calculator size={18} />}
        detail={`${book.scenarios.length} records`}
      >
        <label className="field">
          <span>Adoption or rejection reference</span>
          <input value={ref} onChange={(e) => setRef(e.target.value)} />
        </label>
        <ul className="supp-rows">
          {book.scenarios.map((s) => (
            <li key={s.id}>
              <span>
                <b>
                  {s.id} · {s.kind}
                </b>
                <small>
                  {s.result} ·{' '}
                  {s.state === 'draft'
                    ? 'Draft'
                    : `${s.state[0].toUpperCase()}${s.state.slice(1)} (${s.disposition?.reference})`}
                </small>
              </span>
              {s.state === 'draft' && (
                <span className="asg-actions">
                  <button
                    type="button"
                    className="secondary"
                    disabled={role !== 'head'}
                    aria-label={`Adopt ${s.id}`}
                    onClick={() =>
                      act(
                        (b) => disposeScenario(b, s.id, 'adopted', ref, role, stamp()),
                        'Adopted; source records unchanged until their workflow acts.',
                      )
                    }
                  >
                    Adopt
                  </button>
                  <button
                    type="button"
                    className="secondary"
                    disabled={role !== 'head'}
                    aria-label={`Reject ${s.id}`}
                    onClick={() =>
                      act(
                        (b) => disposeScenario(b, s.id, 'rejected', ref, role, stamp()),
                        'Rejected; kept for history.',
                      )
                    }
                  >
                    Reject
                  </button>
                </span>
              )}
            </li>
          ))}
        </ul>
        <small className="panel-detail">
          Scenarios stay apart from forecasts and records. Adoption is a recorded decision; the originating
          area still makes the change through its own workflow.
        </small>
      </Panel>
    </>
  );
}

function Performance({ x, deleg }: { x: IntelInput; deleg: Delegation }) {
  const indc = scoped(deleg, indicators(x), (z) => INDICATOR_AREA[z.id]);
  const ind = indc.shown;
  const [bm, setBm] = useState({ a: 120, ah: 24, b: 80, bh: 20 });
  const ta = throughput(bm.a, bm.ah);
  const tb = throughput(bm.b, bm.bh);
  return (
    <div className="comp-grid wide-left">
      <Panel title="Operational indicators" icon={<Activity size={18} />}>
        <ScopeNote n={indc.withheld} />
        <div className="table-scroll" tabIndex={0} role="region" aria-label="Indicators">
          <table className="prescriptions">
            <thead>
              <tr>
                <th scope="col">Indicator</th>
                <th scope="col">Value</th>
                <th scope="col">Population</th>
                <th scope="col">Period</th>
              </tr>
            </thead>
            <tbody>
              {ind.map((z) => (
                <tr key={z.id}>
                  <th scope="row">{z.label}</th>
                  <td>{z.n ? `${z.v}/${z.n} (${((z.v / z.n) * 100).toFixed(1)}%)` : 'Not applicable'}</td>
                  <td>{z.population}</td>
                  <td>{z.period}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <small className="panel-detail">
          Each indicator names its population and period; a zero denominator is Not applicable. Indicators
          never rank coaches, athletes, families or staff.
        </small>
      </Panel>
      <Panel title="Workload benchmarking">
        <div className="checkout-form">
          <Num label="Program A completed reviews" value={bm.a} on={(n) => setBm({ ...bm, a: n })} />
          <Num label="Program A reviewer hours" value={bm.ah} on={(n) => setBm({ ...bm, ah: n })} />
          <Num label="Program B completed reviews" value={bm.b} on={(n) => setBm({ ...bm, b: n })} />
          <Num label="Program B reviewer hours" value={bm.bh} on={(n) => setBm({ ...bm, bh: n })} />
        </div>
        <p className="calc-result" role="status">
          A: {ta === null ? 'not applicable' : `${ta.toFixed(2)} reviews/h`} · B:{' '}
          {tb === null ? 'not applicable' : `${tb.toFixed(2)} reviews/h`}
        </p>
        <small className="panel-detail">
          Throughput is not staff performance: complexity, verification quality and case mix are not
          represented.
        </small>
      </Panel>
    </div>
  );
}

const ACCESS: [string, string, string][] = [
  ['Findings, readiness and dependencies', 'Shown', 'Shown'],
  ['Clearance', 'Minimum-necessary projection only', 'Minimum-necessary projection only'],
  ['Finance', 'Totals and counts only', 'Totals and counts only'],
  ['Record recommendation dispositions and adopt scenarios', 'Yes', 'No'],
  ['Record risks, mitigation and execution references', 'Yes', 'Yes'],
  ['Close risks', 'Yes', 'No'],
  ['XC Intelligence or model-generated findings', 'Not connected', 'Not connected'],
  ['Director multi-program view', 'Planned (Director Experience)', 'Planned'],
];
function Access() {
  return (
    <Panel title="Intelligence access" icon={<Lock size={18} />} detail="This review build">
      <div className="table-scroll" tabIndex={0} role="region" aria-label="Intelligence access">
        <table className="prescriptions">
          <thead>
            <tr>
              <th scope="col">Information or action</th>
              <th scope="col">Head coach</th>
              <th scope="col">Assistant coach</th>
            </tr>
          </thead>
          <tbody>
            {ACCESS.map(([i, h, a]) => (
              <tr key={i}>
                <th scope="row">{i}</th>
                <td>{h}</td>
                <td>{a}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <small className="panel-detail">
        Derived findings inherit their source restrictions. No autonomous action is taken: every change
        happens in its originating area by an authorized person.
      </small>
    </Panel>
  );
}

/** Restricted-state note (TA15-D020): what is withheld is counted, never shown. */
function ScopeNote({ n }: { n: number }) {
  return n > 0 ? (
    <StateNote kind="restricted">
      {n} item{n === 1 ? '' : 's'} from areas not delegated to you {n === 1 ? 'is' : 'are'} not shown.
    </StateNote>
  ) : null;
}
