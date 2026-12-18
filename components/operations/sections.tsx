'use client';
// 011-TA15.D Teams and More (TA15-D015, D021–D024). Teams sets the shared team and season context that Operations
// Home, Operational Intelligence and the readiness measures follow; it changes no record. More lists every
// Operations area and shared tool, with the same Not delegated and Planned states as the desktop menu.
import Link from 'next/link';
import { CalendarDays, GitPullRequest, Inbox, ListTodo, Search, Users } from 'lucide-react';
import { OPERATIONS_GROUPS } from '../../lib/operations/areas';
import { NAV_AREA, allowed } from '../../lib/operations/delegation';
import { TEAM_LABEL, type TeamContext } from '../../lib/operations/home';
import { repository } from '../../lib/repository';
import { Panel } from '../design';
import { SEASONS, contextLabel, useOpsSeason, useOpsTeam } from './context';
import { useDelegation } from './delegation';
import { OperationsLayout } from './shared';

const inTeam = (t: TeamContext, group: string) =>
  t === 'all' || (t === 'girls' ? group.startsWith('Girls') : group.startsWith('Boys'));

export function TeamsSection() {
  const [team, setTeam] = useOpsTeam();
  const [season, setSeason] = useOpsSeason();
  const roster = repository.list();
  return (
    <OperationsLayout current="teams">
      <div className="comp-page ops">
        <Panel title="Team and season" icon={<Users size={18} />} detail={contextLabel(team, season)}>
          <label className="field">
            <span>Season</span>
            <select value={season} onChange={(e) => setSeason(e.target.value)}>
              {SEASONS.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.label}
                  {s.state === 'current' ? ' (current)' : ' (archived, read-only)'}
                </option>
              ))}
            </select>
          </label>
          <ul className="team-cards">
            {(Object.keys(TEAM_LABEL) as TeamContext[]).map((t) => {
              const members = roster.filter((a) => inTeam(t, a.group));
              const groups = [...new Set(members.map((a) => a.group))].sort();
              return (
                <li key={t}>
                  <button type="button" aria-pressed={team === t} onClick={() => setTeam(t)}>
                    <b>{TEAM_LABEL[t]}</b>
                    <span>
                      {members.length} athletes · {groups.length} training groups
                    </span>
                    <small>{groups.join(', ')}</small>
                    <span className="ob-cell ob-ok">{team === t ? 'Current context' : 'Use this team'}</span>
                  </button>
                </li>
              );
            })}
          </ul>
          <small className="panel-detail">
            The team and season you choose here are shown on every Operations page. Operations Home,
            Operational Intelligence and the readiness measures follow them; each area keeps its own records
            and scope. No earlier seasons exist in this review build; an archived season would open read-only.
          </small>
        </Panel>
      </div>
    </OperationsLayout>
  );
}

const TOOLS: [string, string, typeof Search][] = [
  ['/operations/actions/', 'Action Center', ListTodo],
  ['/operations/calendar/', 'Operational Calendar', CalendarDays],
  ['/operations/inbox/', 'Operational Inbox', Inbox],
  ['/operations/workflows/', 'Workflow Center', GitPullRequest],
  ['/operations/search/', 'Search', Search],
];

export function MoreSection() {
  const { delegation } = useDelegation();
  const open = (id: string) => delegation === null || allowed(delegation, NAV_AREA[id]);
  return (
    <OperationsLayout current="more">
      <div className="comp-page ops">
        <Panel title="Shared tools">
          <ul className="more-list">
            {TOOLS.map(([href, label, Icon]) => (
              <li key={href}>
                <Link href={href}>
                  <Icon size={18} aria-hidden="true" /> {label}
                </Link>
              </li>
            ))}
          </ul>
        </Panel>
        {OPERATIONS_GROUPS.map((g) => (
          <Panel key={g.name} title={g.name}>
            <ul className="more-list">
              {g.areas.map((a) => (
                <li key={a.id}>
                  {a.href && open(a.id) ? (
                    <Link href={a.href}>
                      {a.name}
                      {a.note && <small> · {a.note}</small>}
                    </Link>
                  ) : (
                    <span className="more-off">
                      {a.name}
                      <small>{a.href ? 'Not delegated' : `Planned · ${a.pkg}`}</small>
                    </span>
                  )}
                </li>
              ))}
            </ul>
          </Panel>
        ))}
      </div>
    </OperationsLayout>
  );
}
