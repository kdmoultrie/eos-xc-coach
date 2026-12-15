'use client';
// 011-I Post-Race Review (UX-008-D §1–4, §9, §13): results from the race-day finish captures with their
// verification state (manual, reviewed; official pending), reported personal bests, each athlete's plan
// against observed splits, and a report draft the coach edits. Decisions go to the Decision Center.
import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { ArrowUpRight, FileText, Medal } from 'lucide-react';
import {
  draftReport,
  postRaceSummary,
  raceReportId,
  resultRows,
  validateRaceReport,
} from '../../lib/competition/postrace';
import {
  BrowserRaceDayRepository,
  CHECKPOINTS,
  executionRows,
  raceDayId,
  type RaceDay,
} from '../../lib/competition/raceday';
import { formatMs, formatSeconds } from '../../lib/execution/timer';
import { SAMPLE_COACHES } from '../../lib/planning/seed';
import { repository } from '../../lib/repository';
import { Panel } from '../design';
import { MessageBanner, RulesPanel, STORE_BLOCKED } from '../planning/records';
import { ActingAs, CompetitionTabs, MeetPicker, STORE_LOADING, useCompetition, useVersioned } from './shared';

const name = (id: string) => repository.get(id)?.name ?? id;
const sec = (s: number | null) => (s === null ? '—' : formatSeconds(s));

export function PostRaceReview() {
  const c = useCompetition();
  const repo = useMemo(() => new BrowserRaceDayRepository(), []);
  const [day, setDay] = useState<RaceDay | null | undefined>(undefined);
  const [raceKey, setRaceKey] = useState<string | null>(null);
  const [actorId, setActorId] = useState(SAMPLE_COACHES[0].id);
  const actor = SAMPLE_COACHES.find((x) => x.id === actorId)!;
  const meetId = c.meet?.id;
  useEffect(() => {
    if (!meetId) return;
    void repo.get(raceDayId(meetId)).then((d) => setDay(d ?? null));
  }, [meetId, repo]);
  const rep = useVersioned(c, 'raceReport', meetId ? raceReportId(meetId) : null, () =>
    c.meet ? { competitionId: c.meet.id, competitionName: c.meet.name, text: '' } : null,
  );

  if (c.state === 'blocked') return <p className="muted-note">{STORE_BLOCKED}</p>;
  if (!c.data || !c.meet || day === undefined) return STORE_LOADING;
  const meet = c.meet;
  const roster = repository.list();
  if (!day)
    return (
      <div className="comp-page">
        <CompetitionTabs current="review" meet={meet.id} />
        <div className="comp-controls">
          <MeetPicker c={c} />
        </div>
        <Panel title="Post-Race Review" icon={<Medal size={18} />}>
          <p>No race-day records for {meet.name} on this device.</p>
          <Link className="text-action" href={`/competition/live/?meet=${meet.id}`}>
            Open Live Competition <ArrowUpRight size={14} aria-hidden="true" />
          </Link>
        </Panel>
      </div>
    );
  const sum = postRaceSummary(day, roster);
  const key = raceKey && day.races[raceKey] ? raceKey : day.order[0];
  const race = day.races[key];
  const rows = resultRows(race, roster);
  const plans = c.strategiesFor(meet.id);
  const report = rep.draft;
  const reportIssues = report ? validateRaceReport(report) : [];

  return (
    <div className="comp-page">
      <CompetitionTabs current="review" meet={meet.id} />
      <div className="comp-controls">
        <MeetPicker c={c} />
        <ActingAs actorId={actorId} onChange={setActorId} />
      </div>
      <section className="comp-hero" aria-label="Post-competition">
        <div>
          <span className="live-badge">Post-competition review</span>
          <h3 className="live-title">{meet.name}</h3>
          <small>
            {day.date} · 5,000 m · Priority {meet.priority} ·{' '}
            {sum.openRaces ? `${sum.openRaces} race records still open` : 'race records closed'}
          </small>
        </div>
        <div className="comp-countdown">
          <b>Pending</b>
          <small>Official result verification</small>
        </div>
      </section>
      <dl className="plan-kpis comp-kpis">
        <div>
          <dt>Race finishers</dt>
          <dd>
            {sum.finished}
            <small> of {sum.started} starters</small>
          </dd>
        </div>
        <div>
          <dt>Reported personal bests</dt>
          <dd>{sum.reportedBests}</dd>
        </div>
        <div>
          <dt>Finish times reviewed</dt>
          <dd>{sum.reviewed}</dd>
        </div>
        <div>
          <dt>Verified results</dt>
          <dd>0</dd>
        </div>
      </dl>
      <div className="group-switcher race-switcher" role="group" aria-label="Race">
        {day.order.map((k) => (
          <button key={k} type="button" aria-pressed={k === key} onClick={() => setRaceKey(k)}>
            <b>{day.races[k].label}</b>
            <small>{day.races[k].status === 'closed' ? 'Closed' : 'Open'}</small>
          </button>
        ))}
      </div>
      <Panel
        title={`Results & evidence — ${race.label}`}
        icon={<Medal size={18} />}
        detail="Coach-reported, not official"
      >
        <div className="table-scroll" tabIndex={0} role="region" aria-label="Results">
          <table className="prescriptions results-table">
            <thead>
              <tr>
                <th scope="col">Athlete</th>
                <th scope="col">Finish</th>
                <th scope="col">Evidence</th>
                <th scope="col">Previous best</th>
                <th scope="col">Against best</th>
                <th scope="col">Splits</th>
                <th scope="col">
                  <span className="visually-hidden">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.athleteId} className={r.reportedBest ? 'pb' : undefined}>
                  <th scope="row">{name(r.athleteId)}</th>
                  <td>
                    {r.status === 'dns'
                      ? 'Did not start'
                      : r.status === 'noFinish'
                        ? 'No finish recorded'
                        : sec(r.seconds)}
                  </td>
                  <td>
                    {r.review === null
                      ? '—'
                      : `${r.review === 'reviewed' ? 'Reviewed' : 'Manual'}${r.corrected ? ', corrected' : ''}`}
                  </td>
                  <td>{sec(r.previousBest)}</td>
                  <td>
                    {r.vsBest === null
                      ? '—'
                      : r.vsBest < 0
                        ? `${Math.abs(r.vsBest)} s faster · reported PB`
                        : r.vsBest === 0
                          ? 'Equal'
                          : `${r.vsBest} s slower`}
                  </td>
                  <td>
                    {r.splitsRecorded}/{CHECKPOINTS.length}
                  </td>
                  <td>
                    <Link
                      className="text-action"
                      href={`/intelligence/decisions/?new=1&athlete=${r.athleteId}&race=${meet.id}`}
                    >
                      Decision
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <small className="panel-detail">
          A reported personal best is a manual phone time faster than the recorded best; it becomes a result
          only after official verification. Corrected times keep the original on the race-day record.
        </small>
      </Panel>
      <div className="comp-grid">
        <Panel
          title="Race execution against plan"
          detail={`${plans.filter((p) => race.entered.includes(p.content.athleteId)).length} race plans`}
        >
          <div className="table-scroll" tabIndex={0} role="region" aria-label="Race execution against plan">
            <table className="prescriptions">
              <thead>
                <tr>
                  <th scope="col">Athlete</th>
                  {CHECKPOINTS.map((cp) => (
                    <th key={cp} scope="col">
                      {cp}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {race.entered.map((id) => {
                  const p = plans.find((x) => x.content.athleteId === id)?.content;
                  const ex = executionRows(race, id, p?.objective === 'time' ? p.splits : null);
                  return (
                    <tr key={id}>
                      <th scope="row">{name(id)}</th>
                      {ex.map((x) => (
                        <td key={x.checkpoint}>
                          {x.observedMs === null ? '—' : formatMs(x.observedMs)}
                          {x.diff !== null && (
                            <small className={x.diff > 0 ? 'behind' : 'ahead'}>
                              {' '}
                              {x.diff > 0 ? `+${x.diff}` : x.diff === 0 ? '±0' : `−${-x.diff}`} s
                            </small>
                          )}
                        </td>
                      ))}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <small className="panel-detail">
            Missing splits are not estimated. Being ahead of a pacing plan is not the same as racing better.
          </small>
        </Panel>
        <Panel title="Race observations" detail={`${race.observations.length} recorded`}>
          {race.observations.length ? (
            <ul className="obs-log">
              {race.observations.map((o) => (
                <li key={o.id}>
                  <b>
                    {name(o.athleteId)} · {CHECKPOINTS[o.checkpoint]}
                  </b>
                  <span>{[...o.tags, o.note].filter(Boolean).join(' · ')}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="muted-note">No observations recorded.</p>
          )}
          <p className="muted-note">
            Training-to-race translation and discrepancy investigation connect to the XC Intelligence
            platform.
          </p>
        </Panel>
      </div>
      <Panel
        title="Post-race report draft"
        icon={<FileText size={18} />}
        detail={rep.current ? 'Draft saved' : 'Not saved yet'}
      >
        <MessageBanner message={rep.message} />
        {report && (
          <>
            <button
              type="button"
              className="secondary"
              onClick={() => rep.setDraft({ ...report, text: draftReport(day, roster, name) })}
            >
              Fill from race records
            </button>
            <label className="field">
              <span>Report</span>
              <textarea
                rows={10}
                value={report.text}
                onChange={(e) => rep.setDraft({ ...report, text: e.target.value })}
              />
            </label>
            <RulesPanel issues={reportIssues} title="Report rules" />
            <button
              type="button"
              className="primary"
              disabled={!rep.unsaved || reportIssues.length > 0}
              onClick={() => rep.saveDraft(actor, 'Report draft saved. It is not sent to anyone.')}
            >
              Save report draft
            </button>
            <small className="panel-detail">
              Drafts are not sent to athletes or parents. Communication arrives with Operations.
            </small>
          </>
        )}
      </Panel>
    </div>
  );
}
