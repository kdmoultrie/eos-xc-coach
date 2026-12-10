'use strict';
// EEF-008.5 gate: overrides never change the original; template versions are immutable; the founder's
// role rule (head coach for any group, assistant coaches for their own groups).
require('../lib/load-ts.cjs');
const test = require('node:test');
const assert = require('node:assert/strict');
const lc = require('../../lib/planning/lifecycle.ts');
const pr = require('../../lib/planning/programming.ts');
const tp = require('../../lib/planning/templates.ts');
const seed = require('../../lib/planning/seed.ts');
const { repository } = require('../../lib/repository.ts');
const { MemoryPlanningRepository, ImmutableVersionError } = require('../../lib/planning/repository.ts');

const T = '2027-07-12T12:00:00Z';
const [head, asst] = seed.SAMPLE_COACHES;
const all = () => seed.sampleVersions();
const get = (id) => all().find((v) => v.recordId === id);
const week = () => JSON.parse(JSON.stringify(get(seed.SAMPLE_IDS.week).content));
const idOf = (name) => repository.list().find((a) => a.name === name).id;
const codes = (issues) => issues.map((i) => `${i.level}:${i.code}`);
const adj = (over = {}) => ({
  athleteId: idOf('Riley Hayes'),
  group: 'Girls G3',
  weekId: seed.SAMPLE_IDS.week,
  weekStart: '2027-07-12',
  reason: 'Returning from illness',
  days: [{ day: 1, kind: 'modify', miles: 5, note: '' }],
  ...over,
});

test('role rule: head coach for any group; assistant only for their own groups (Girls G3, Girls G4)', () => {
  assert.deepEqual(asst.groups, ['Girls G3', 'Girls G4']);
  const g3 = pr.adjustmentPolicy('Girls G3');
  const b1 = pr.adjustmentPolicy('Boys G1');
  assert.equal(g3.allows('authorize', asst), true);
  assert.equal(b1.allows('edit', asst), false);
  assert.equal(b1.allows('authorize', head), true);
  const d = lc.createDraft(
    'adj-x',
    adj({ athleteId: idOf('Lucas Hayes'), group: 'Boys G1' }),
    head,
    T,
    'adjustment',
  );
  assert.throws(() => lc.validate(d, asst, T, b1), { code: 'role.denied' });
  const ok = lc.authorize(
    lc.submitForReview(
      lc.validate(lc.createDraft('adj-y', adj(), asst, T, 'adjustment'), asst, T, g3),
      asst,
      T,
      g3,
    ),
    asst,
    T,
    g3,
  );
  assert.equal(ok.state, 'authorized');
});

test('overrides never change the original: the group plan is untouched and the athlete sees the effective week', () => {
  const w = week();
  const before = JSON.stringify(w);
  const eff = pr.effectiveWeek(
    w,
    'Girls G3',
    adj({
      days: [
        { day: 1, kind: 'modify', miles: 5, note: '' },
        { day: 3, kind: 'restrict', miles: null, note: 'Cross-train' },
      ],
    }),
  );
  assert.equal(JSON.stringify(w), before);
  assert.deepEqual(
    eff.map((d) => [d.planned, d.effective, d.status]),
    [
      [5, 5, 'aligned'],
      [6, 5, 'modified'],
      [5, 5, 'aligned'],
      [6, null, 'restricted'],
      [4, 4, 'aligned'],
      [8, 8, 'aligned'],
      [null, null, 'aligned'],
    ],
  );
  // the sample: one approved modification (Riley) and one draft restriction (Nora) for Girls G3
  const approved = all().filter(
    (v) => v.kind === 'adjustment' && ['authorized', 'scheduled', 'published'].includes(v.state),
  );
  assert.equal(approved.length, 1);
  assert.equal(
    JSON.stringify(get(seed.SAMPLE_IDS.week).content.mileage['Girls G3']),
    JSON.stringify([5, 6, 5, 6, 4, 8, null]),
  );
});

test('group alignment over athlete-days', () => {
  const ids = repository
    .list()
    .filter((a) => a.group === 'Girls G3')
    .map((a) => a.id);
  assert.equal(ids.length, 7);
  const m = new Map([[idOf('Riley Hayes'), adj()]]);
  const a = pr.groupAlignment(week(), 'Girls G3', ids, m);
  assert.equal(a.athleteDays, 49);
  assert.equal(Math.round(a.aligned * 1000) / 10, 98);
  assert.equal(Math.round(a.modified * 1000) / 10, 2);
  assert.equal(a.restricted, 0);
});

test('adjustment rules', () => {
  assert.deepEqual(codes(pr.validateAdjustment(adj(), week(), 'Girls G3')), []);
  assert.ok(codes(pr.validateAdjustment(adj({ reason: '' }))).includes('error:title.empty'));
  assert.ok(codes(pr.validateAdjustment(adj({ days: [] }))).includes('error:adjustment.empty'));
  assert.ok(codes(pr.validateAdjustment(adj(), week(), 'Boys G1')).includes('error:adjustment.group'));
  assert.ok(
    codes(pr.validateAdjustment(adj({ weekStart: '2027-07-19' }), week())).includes('error:adjustment.week'),
  );
  assert.ok(
    codes(pr.validateAdjustment(adj({ days: [{ day: 1, kind: 'modify', miles: null, note: '' }] }))).includes(
      'error:adjustment.miles',
    ),
  );
  assert.ok(
    codes(
      pr.validateAdjustment(adj({ days: [{ day: 3, kind: 'restrict', miles: null, note: '' }] })),
    ).includes('error:adjustment.note'),
  );
  assert.ok(
    codes(
      pr.validateAdjustment(
        adj({
          days: [
            { day: 1, kind: 'modify', miles: 5, note: '' },
            { day: 1, kind: 'modify', miles: 4, note: '' },
          ],
        }),
      ),
    ).includes('error:adjustment.duplicate'),
  );
  assert.ok(
    codes(
      pr.validateAdjustment(adj({ days: [{ day: 6, kind: 'modify', miles: 3, note: '' }] }), week()),
    ).includes('warning:adjustment.rest'),
  );
  assert.ok(
    codes(
      pr.validateAdjustment(adj({ days: [{ day: 1, kind: 'modify', miles: 6, note: '' }] }), week()),
    ).includes('warning:adjustment.same'),
  );
});

test('pods: every athlete assigned A/B/C within their group; rules catch bad assignments', () => {
  const p = get(seed.SAMPLE_IDS.pods).content;
  const groups = new Map(repository.list().map((a) => [a.id, a.group]));
  assert.deepEqual(codes(pr.validatePods(p, groups)), []);
  assert.equal(Object.keys(p.assignments).length, repository.list().length);
  assert.equal(p.assignments[idOf('Avery Carter')], 'A');
  const bad = { ...p, assignments: { ...p.assignments, [idOf('Avery Carter')]: 'Z' } };
  assert.ok(codes(pr.validatePods(bad, groups)).includes('error:pod.assignment'));
  const dup = { ...p, pods: { ...p.pods, 'Girls G3': [...p.pods['Girls G3'], p.pods['Girls G3'][0]] } };
  assert.ok(codes(pr.validatePods(dup, groups)).includes('error:pod.duplicate'));
});

test('template versions are immutable once authorized; revising makes v2 and keeps v1', async () => {
  const repo = new MemoryPlanningRepository();
  const v1 = get(seed.SAMPLE_IDS.foundationTemplate);
  assert.equal(v1.state, 'authorized');
  await repo.save(v1);
  const changed = { ...v1, content: { ...v1.content, name: 'Changed' } };
  await assert.rejects(() => repo.save(changed), ImmutableVersionError);
  assert.throws(() => lc.editDraft(v1, changed.content, head, T), { code: 'transition.invalid' });
  const v2 = lc.editDraft(lc.revise(v1, 2, head, T), changed.content, head, T);
  await repo.save(v2);
  const vs = await repo.versions(seed.SAMPLE_IDS.foundationTemplate);
  assert.deepEqual(
    vs.map((v) => [v.version, v.state, v.content.name]),
    [
      [1, 'authorized', 'Summer foundation block'],
      [2, 'draft', 'Changed'],
    ],
  );
});

test('template rules and use: a new draft from the template, the template unchanged', () => {
  const t = get(seed.SAMPLE_IDS.foundationTemplate).content;
  assert.deepEqual(codes(lc.rulesFor('template', t)), []);
  assert.ok(codes(lc.rulesFor('template', { ...t, name: '' })).includes('error:title.empty'));
  assert.ok(
    codes(lc.rulesFor('template', { ...t, content: { ...t.content, name: '' } })).includes(
      'error:template.content',
    ),
  );
  const b = tp.useTemplate(t, { date: '2028-06-05', seasonId: 'ss-2028', phaseId: 'p1' });
  assert.deepEqual([b.start, b.end, b.seasonId, b.phaseId], ['2028-06-05', '2028-07-02', 'ss-2028', 'p1']);
  assert.equal(t.content.start, '2027-05-31');
  const wkT = { ...t, category: 'week', content: week() };
  const w = tp.useTemplate(wkT, { date: '2027-07-19' });
  assert.equal(w.weekStart, '2027-07-19');
  assert.ok(w.days.every((d) => d.practiceId === null));
  assert.equal(wkT.content.days[1].practiceId, seed.SAMPLE_IDS.thresholdPractice);
});
