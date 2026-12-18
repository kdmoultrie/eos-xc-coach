'use strict';
// EEF-011-TA15.C gate: shared tools (TA15-D034–D064). One action per source condition; states and transitions;
// completion needs evidence and verifies nothing; delegation applies; calendar statuses and collisions with no
// cancellation; inbox read/acknowledged/resolved kept apart; workflows start once per source, check
// prerequisites against records and need intervention when unmet; rollover is a draft that carries no
// approvals; search covers approved fields only within delegated areas.
require('../lib/load-ts.cjs');
const test = require('node:test');
const assert = require('node:assert/strict');
const T = require('../../lib/operations/tools.ts');
const home = require('../../lib/operations/home.ts');
const docs = require('../../lib/operations/documents.ts');
const { repository } = require('../../lib/repository.ts');

const TODAY = '2027-07-13';
const H = { by: 'coach-head', at: '2027-07-13T15:00:00.000Z' };
const A = { by: 'coach-asst', at: '2027-07-13T15:05:00.000Z' };
const HEAD = { id: 'coach-head', role: 'head' };
const ASST = { id: 'coach-asst', role: 'assistant' };
const roster = repository.list();
const input = (over = {}) => ({
  book: require('../../lib/operations/seed.ts').sampleEquipment(),
  trips: [],
  meets: require('../../lib/planning/seed.ts').SEASON_2027_COMPETITIONS,
  lineups: [],
  roster,
  today: TODAY,
  team: 'all',
  registration: require('../../lib/operations/registration.ts').sampleRegistration(roster),
  clearance: require('../../lib/operations/clearance.ts').sampleClearance(roster),
  finance: require('../../lib/operations/finance.ts').sampleFinance(roster),
  staff: require('../../lib/operations/staff.ts').sampleStaff(),
  facilities: require('../../lib/operations/facilities.ts').sampleFacilities(),
  hosting: require('../../lib/operations/hosting.ts').sampleHosting(),
  volunteers: require('../../lib/operations/volunteers.ts').sampleVolunteers(),
  documents: docs.sampleDocuments(),
  communications: require('../../lib/operations/communications.ts').sampleCommunications(),
  meetops: require('../../lib/competition/meetops.ts').emptyBook(),
  home: home.normalizeHome(home.sampleHome()),
  ...over,
});
const asstDeleg = new Set(['equipment']);

test('one action per source condition with a stable key; nothing is stored until someone acts', () => {
  const x = input();
  const items = T.actionItems(T.emptyTools(), x);
  assert.equal(new Set(items.map((i) => i.record.key)).size, items.length);
  assert.ok(items.every((i) => i.virtual && i.record.state === 'open'));
  const eq = items.find((i) => i.record.area === 'equipment');
  assert.equal(eq.record.owner, 'coach-asst', 'owner from the area assignment');
  let t = T.startAction(T.emptyTools(), eq, ASST, asstDeleg, A);
  const again = T.actionItems(t, x);
  assert.equal(again.length, items.length, 'acting creates no duplicate');
  assert.equal(again.find((i) => i.record.key === eq.record.key).record.state, 'inProgress');
});

test('transitions: delegation, evidence, review, block owner, snooze limits, head-only assign and cancel', () => {
  const x = input();
  const items = T.actionItems(T.emptyTools(), x);
  const eq = items.find((i) => i.record.area === 'equipment');
  const fin = items.find((i) => i.record.area === 'finance');
  const imm = items.find((i) => i.level === 'immediate' && i.record.area === 'equipment');
  let t = T.emptyTools();
  assert.throws(() => T.startAction(t, fin, ASST, asstDeleg, A), /not delegated/);
  assert.throws(() => T.completeAction(t, eq, ' ', ASST, asstDeleg, A), /evidence/);
  assert.throws(() => T.requestReview(t, eq, 'coach-asst', ASST, asstDeleg, A), /someone else/);
  t = T.requestReview(t, eq, 'coach-head', ASST, asstDeleg, A);
  assert.equal(t.actions[eq.record.key].state, 'review');
  const cur = () => T.actionItems(t, x).find((i) => i.record.key === eq.record.key);
  assert.throws(
    () => T.blockAction(t, cur(), { area: 'finance', owner: 'coach-head', note: '' }, ASST, asstDeleg, A),
    /blocking/,
  );
  t = T.blockAction(
    t,
    cur(),
    { area: 'finance', owner: 'coach-head', note: 'Waiting on purchase approval' },
    ASST,
    asstDeleg,
    A,
  );
  assert.deepEqual(t.actions[eq.record.key].blocked, {
    area: 'finance',
    owner: 'coach-head',
    note: 'Waiting on purchase approval',
  });
  assert.throws(() => T.snoozeAction(t, imm, '2027-07-20', TODAY, ASST, asstDeleg, A), /Immediate/);
  assert.throws(() => T.assignAction(t, cur(), 'coach-head', ASST, A), /head coach/);
  assert.throws(() => T.cancelAction(t, cur(), 'x', ASST, A), /head coach/);
  t = T.completeAction(t, cur(), 'Item returned and logged', ASST, asstDeleg, A);
  const done = cur();
  assert.equal(done.record.state, 'completed');
  assert.equal(done.present, true, 'completion verifies nothing: the source still reports the condition');
  assert.throws(() => T.completeAction(t, done, 'again', ASST, asstDeleg, A), /closed/);
  t = T.reopenAction(t, done, ASST, asstDeleg, A);
  assert.equal(cur().record.state, 'open');
  assert.ok(cur().record.history.length >= 4, 'history kept');
});

test('snooze hides until the date and never past the due date; acknowledgment changes no state', () => {
  const x = input();
  const it = T.actionItems(T.emptyTools(), x).find((i) => i.level !== 'immediate' && i.record.due);
  let t = T.emptyTools();
  assert.throws(() => T.snoozeAction(t, it, TODAY, TODAY, HEAD, 'all', H), /later date/);
  assert.throws(() => T.snoozeAction(t, it, '2099-01-01', TODAY, HEAD, 'all', H), /due date/);
  t = T.ackAction(t, it, HEAD, 'all', H);
  assert.equal(t.actions[it.record.key].state, 'open');
  assert.ok(t.actions[it.record.key].acks['coach-head']);
});

test('an action whose source condition disappears stays until someone closes it', () => {
  let t = T.emptyTools();
  const x = input();
  const it = T.actionItems(t, x)[0];
  t = T.startAction(t, it, HEAD, 'all', H);
  const ghost = { ...t.actions[it.record.key], key: 'documents:gone', area: 'documents' };
  t = { ...t, actions: { ...t.actions, [ghost.key]: ghost } };
  const g = T.actionItems(t, x).find((i) => i.record.key === 'documents:gone');
  assert.equal(g.present, false);
});

test('calendar: items by source with status; collisions by resource and time; nothing cancelled', () => {
  const x = input();
  const items = T.calendarItems(x, '2027-07-06', '2027-09-11');
  assert.ok(items.every((i) => i.source && T.CAL_LABEL[i.status]));
  assert.ok(items.some((i) => i.source === 'Season plan' && i.title === 'Season Opener'));
  assert.equal(items.find((i) => i.key === 'res:RES-5').status, 'proposed');
  assert.equal(items.find((i) => i.key === 'res:RES-4').status, 'tentative');
  assert.deepEqual(T.collisions(items), []);
  const fac = x.facilities;
  const clash = {
    ...fac.reservations[0],
    id: 'RES-X',
    start: '16:30',
    end: '18:00',
    state: 'requested',
    history: [],
  };
  const withClash = T.calendarItems(
    { ...x, facilities: { ...fac, reservations: [...fac.reservations, clash] } },
    '2027-07-06',
    '2027-09-11',
  );
  const c = T.collisions(withClash);
  assert.equal(c.length, 1);
  assert.equal(c[0].minutes, 60);
  assert.equal(
    withClash.find((i) => i.key === 'res:RES-X').status,
    'tentative',
    'a collision cancels nothing',
  );
  const cancelled = { ...clash, state: 'cancelled' };
  assert.equal(
    T.collisions(
      T.calendarItems(
        { ...x, facilities: { ...fac, reservations: [...fac.reservations, cancelled] } },
        '2027-07-06',
        '2027-09-11',
      ),
    ).length,
    0,
  );
  assert.equal(T.weekStart('2027-07-15'), '2027-07-12');
  assert.equal(T.weekDays('2027-07-12').length, 7);
});

test('inbox: one reference per record; read, acknowledged and resolved stay separate; membership respected', () => {
  const x = input();
  let t = T.emptyTools();
  const head = T.inboxItems(t, x, 'coach-head');
  const asst = T.inboxItems(t, x, 'coach-asst');
  assert.equal(new Set(head.map((i) => i.key)).size, head.length);
  assert.ok(head.some((i) => i.key === 'conv:CONV-4'));
  assert.ok(!asst.some((i) => i.key === 'conv:CONV-4'), 'not a member of the restricted conversation');
  const k = head[0].key;
  t = T.markRead(t, 'coach-head', k, true, H.at);
  assert.ok(t.read['coach-head'][k]);
  assert.ok(!t.acked['coach-head']);
  t = T.ackInbox(t, 'coach-head', k, H.at);
  assert.equal(
    T.inboxItems(t, x, 'coach-head').find((i) => i.key === k).resolved,
    head[0].resolved,
    'acknowledging resolves nothing',
  );
  t = T.markRead(t, 'coach-head', k, false, '');
  assert.equal(t.read['coach-head'][k], undefined);
});

test('workflows: once per source, prerequisites checked against records, intervention when unmet', () => {
  let x = input();
  const cand = T.renewalCandidates(x);
  assert.deepEqual(cand.map((c) => c.ref).sort(), ['DI-REQ-2-avery', 'DI-REQ-2-demo-5']);
  let t = T.startWorkflow(T.emptyTools(), 'renewal', cand[0], x, HEAD, H);
  assert.throws(() => T.startWorkflow(t, 'renewal', cand[0], x, HEAD, H), /already running/);
  const id = t.workflows[0].id;
  assert.equal(id, `WF-renewal-${cand[0].ref}`);
  t = T.completeStep(t, id, x, HEAD, H);
  t = T.completeStep(t, id, x, HEAD, H);
  let w = t.workflows[0];
  assert.equal(w.steps[1].status, 'intervention');
  assert.equal(w.state, 'exception');
  x = { ...x, documents: docs.startRenewal(x.documents, cand[0].ref, H) };
  t = T.completeStep(t, id, x, HEAD, H);
  assert.equal(t.workflows[0].steps[1].status, 'done', 'retry succeeds once the source shows the renewal');
  assert.throws(() => T.completeStep(t, id, x, { id: 'coach-asst', role: 'assistant' }, A), /step owner/);
  t = T.completeStep(t, id, x, HEAD, H);
  assert.equal(t.workflows[0].state, 'review');
  assert.throws(() => T.finishWorkflow(t, id, ASST, A), /head coach/);
  t = T.finishWorkflow(t, id, HEAD, H);
  assert.equal(t.workflows[0].state, 'complete');
});

test('rollover is the head coach’s draft; preview lists what never carries forward; steps can be reassigned', () => {
  const x = input();
  assert.throws(() => T.startWorkflow(T.emptyTools(), 'rollover', null, x, ASST, A), /head coach/);
  let t = T.startWorkflow(T.emptyTools(), 'rollover', null, x, HEAD, H);
  const w = t.workflows[0];
  assert.equal(w.id, 'WF-rollover-season-2027');
  assert.match(w.history[0].action, /no record changes/);
  const pv = T.rolloverPreview(x);
  assert.equal(pv.carry[0].n, 48);
  assert.ok(pv.excluded.some((e) => /Accepted documents/.test(e.label) && e.n === 11));
  assert.ok(pv.excluded.some((e) => /consents/.test(e.label) && e.n === 2));
  assert.throws(() => T.reassignStep(t, w.id, 'members', 'coach-asst', '', ASST, A), /head coach/);
  t = T.reassignStep(t, w.id, 'members', 'coach-asst', '2027-07-30', HEAD, H);
  assert.equal(t.workflows[0].steps[0].owner, 'coach-asst');
  assert.equal(t.workflows[0].state, 'waiting');
  assert.match(t.workflows[0].history.at(-1).note, /coach-asst · due 2027-07-30/);
  assert.throws(() => T.cancelWorkflow(t, w.id, '', HEAD, H), /reason/);
});

test('search: approved fields, grouped, within delegated areas only', () => {
  const x = input();
  const t = T.emptyTools();
  assert.deepEqual(
    T.search('avery', x, t, 'all').map((h) => h.group),
    ['Athletes'],
  );
  assert.ok(T.search('physical', x, t, 'all').some((h) => h.group === 'Documents'));
  assert.equal(T.search('physical', x, t, asstDeleg).filter((h) => h.group === 'Documents').length, 0);
  assert.ok(T.search('finance', x, t, 'all').some((h) => h.group === 'Workspaces'));
  assert.equal(T.search('finance', x, t, asstDeleg).filter((h) => h.group === 'Workspaces').length, 0);
  assert.deepEqual(T.search('   ', x, t, 'all'), []);
});
