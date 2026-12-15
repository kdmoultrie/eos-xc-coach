'use strict';
// EEF-011-C.1 gate: the UX-008 competition calendar in the season plan, meet preparation and lineups
// (UX-008.01–.04). Lineups are coach decisions under the shared lifecycle; nothing is entered by default.
require('../lib/load-ts.cjs');
const test = require('node:test');
const assert = require('node:assert/strict');
const cp = require('../../lib/competition/competition.ts');
const seed = require('../../lib/planning/seed.ts');
const lc = require('../../lib/planning/lifecycle.ts');
const { MemoryPlanningRepository } = require('../../lib/planning/repository.ts');
const { repository } = require('../../lib/repository.ts');

const T = '2027-07-13T15:30:00Z';
const [head, asst] = seed.SAMPLE_COACHES;
const season = () => seed.sampleVersions().find((v) => v.recordId === seed.SAMPLE_IDS.season).content;
const codes = (issues) => issues.map((i) => `${i.level}:${i.code}`);
const girls = () => repository.list().filter((a) => a.group.startsWith('Girls'));

test('season holds the six UX-008 meets with weeks 13, 15, 18, 20, 22, 23 and priorities C C B B B A', () => {
  const ss = season();
  const meets = cp.datedCompetitions(ss);
  assert.deepEqual(
    meets.map((m) => [m.name, m.date, m.priority, cp.competitionWeek(ss, m.date).week]),
    [
      ['Season Opener', '2027-08-28', 'C', 13],
      ['Developmental Invitational', '2027-09-11', 'C', 15],
      ['APS Championship', '2027-09-29', 'B', 18],
      ['Preparatory Invitational', '2027-10-16', 'B', 20],
      ['Sectional Championship', '2027-10-30', 'B', 22],
      ['State Championship', '2027-11-07', 'A', 23],
    ],
  );
  assert.deepEqual(cp.priorityCounts(ss), { A: 1, B: 3, C: 2 });
  assert.equal(cp.nextCompetition(ss, '2027-07-13').name, 'Season Opener');
  assert.equal(cp.daysUntil('2027-08-28', '2027-07-13'), 46);
  assert.equal(cp.nextCompetition(ss, '2027-09-12').name, 'APS Championship');
  assert.equal(cp.nextCompetition(ss, '2027-11-08'), null);
  assert.deepEqual(
    lc.rulesFor('season', ss).filter((i) => i.level === 'error'),
    [],
  );
});

test('an untouched 008 season sample is updated; a coach-changed season is left alone', async () => {
  const sample = seed.sampleVersions().find((v) => v.recordId === seed.SAMPLE_IDS.season);
  const old = {
    ...sample,
    content: {
      ...sample.content,
      competitions: [
        { id: 'c1', name: 'Season opener', date: '2027-08-28', priority: 'C' },
        { id: 'c2', name: 'Early invitational', date: null, priority: 'C' },
        { id: 'c3', name: 'Conference championship', date: null, priority: 'B' },
        { id: 'c4', name: 'Sectionals', date: '2027-10-30', priority: 'A' },
        { id: 'c5', name: 'State championship', date: '2027-11-06', priority: 'A' },
      ],
    },
  };
  const r = new MemoryPlanningRepository();
  await r.save(old);
  await seed.ensureSamples(r);
  assert.equal((await r.versions(sample.recordId)).at(-1).content.competitions[5].name, 'State Championship');

  const edited = {
    ...old,
    content: { ...old.content, title: 'Our 2027 season' },
    history: [...old.history, { action: 'edit', from: 'draft', to: 'draft', at: T, by: head.id }],
  };
  const r2 = new MemoryPlanningRepository();
  await r2.save(edited);
  await seed.ensureSamples(r2);
  const kept = (await r2.versions(sample.recordId)).at(-1).content;
  assert.equal(kept.title, 'Our 2027 season');
  assert.equal(kept.competitions[0].name, 'Season opener');
});

test('meet preparation: 8 tasks, progress, who checked it; unknown tasks refused', () => {
  const meet = season().competitions[0];
  let p = cp.newMeetPrep(meet);
  assert.deepEqual(cp.prepProgress(p), { done: 0, total: 8, percent: 0 });
  assert.deepEqual(cp.prepProgress(null), { done: 0, total: 8, percent: 0 });
  p = cp.toggleTask(p, 'info', true, asst.id, T);
  assert.deepEqual(cp.prepProgress(p), { done: 1, total: 8, percent: 13 });
  assert.deepEqual(p.tasks.info, { done: true, by: asst.id, at: T });
  p = cp.toggleTask(p, 'info', false, head.id, T);
  assert.equal(cp.prepProgress(p).done, 0);
  assert.equal(p.tasks.info.by, head.id);
  assert.throws(() => cp.toggleTask(p, 'nope', true, head.id, T));
  assert.deepEqual(lc.rulesFor('meetPrep', p), []);
  const v = lc.createDraft(cp.meetPrepId(meet.id), p, asst, T, 'meetPrep');
  assert.equal(lc.editDraft(v, cp.toggleTask(p, 'course', true, asst.id, T), asst, T).history.length, 2);
});

test('lineup: nothing entered by default; limit is an error, fewer than five varsity a warning', () => {
  const meet = season().competitions[0];
  let l = cp.newLineup(meet, 'girls');
  const roster = repository.list();
  assert.deepEqual(cp.lineupCounts(l, roster), { varsity: 0, jv: 0, notEntered: 26, entered: 0, roster: 26 });
  assert.ok(codes(cp.validateLineup(l, roster)).includes('warning:lineup.scoring'));
  const g = girls();
  for (const a of g.slice(0, 8)) l = cp.setEntry(l, a.id, 'varsity');
  l = cp.setEntry(l, g[8].id, 'jv');
  assert.deepEqual(cp.lineupCounts(l, roster), { varsity: 8, jv: 1, notEntered: 17, entered: 9, roster: 26 });
  assert.ok(codes(cp.validateLineup(l, roster)).includes('error:lineup.overLimit'));
  l = cp.setEntry(l, g[7].id, 'notEntered');
  assert.equal(cp.entryOf(l, g[7].id), 'notEntered');
  assert.equal(g[7].id in l.entries, false);
  assert.deepEqual(cp.validateLineup(l, roster), []);
  const boy = roster.find((a) => a.group.startsWith('Boys'));
  assert.ok(codes(cp.validateLineup(cp.setEntry(l, boy.id, 'jv'), roster)).includes('error:lineup.division'));
  assert.ok(codes(cp.validateLineup({ ...l, varsityLimit: 0 }, roster)).includes('error:lineup.limit'));
});

test('a lineup goes through the shared lifecycle; only the head coach authorizes; authorized is locked', async () => {
  const meet = season().competitions[0];
  let l = cp.newLineup(meet, 'girls');
  for (const a of girls().slice(0, 7)) l = cp.setEntry(l, a.id, 'varsity');
  const r = new MemoryPlanningRepository();
  let v = lc.createDraft(cp.lineupId(meet.id, 'girls'), l, asst, T, 'lineup');
  assert.equal(v.recordId, 'lu-c1-girls');
  v = lc.submitForReview(lc.validate(v, asst, T), asst, T);
  assert.throws(() => lc.authorize(v, asst, T), /may not authorize/);
  v = lc.authorize(v, head, T);
  await r.save(v);
  await assert.rejects(() => r.save({ ...v, content: cp.setEntry(v.content, girls()[10].id, 'jv') }));
  const v2 = lc.revise(v, 2, asst, T);
  assert.equal(v2.state, 'draft');
  assert.equal(v2.basedOn, 1);
});

test('selection evidence: best, latest, trend, races and training execution, missing stays null', () => {
  const avery = repository.get('avery');
  const e = cp.selectionEvidence(avery);
  assert.equal(e.best, 1164);
  assert.equal(e.latest, 1164);
  assert.equal(e.trend, -16);
  assert.equal(e.races, 5);
  assert.equal(e.sessions, 96);
  const none = cp.selectionEvidence({ ...avery, races: [], sessions: [0, 0] });
  assert.equal(none.best, null);
  assert.equal(none.trend, null);
  assert.equal(none.sessions, null);
});
