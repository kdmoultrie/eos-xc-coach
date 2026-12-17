'use strict';
// EEF-011-TA15.A gate: delegation and role scope (TA15-D091–D094, D020). The head coach has every area; an
// assistant coach has only the areas assigned on Operations Home; open pages and standard coaching are never
// gated; withheld items are counted, not shown; links and deadlines map to their owning area.
require('../lib/load-ts.cjs');
const test = require('node:test');
const assert = require('node:assert/strict');
const d = require('../../lib/operations/delegation.ts');
const home = require('../../lib/operations/home.ts');

const HEAD = { id: 'coach-head', role: 'head' };
const ASST = { id: 'coach-asst', role: 'assistant' };
const S = { by: 'coach-head', at: '2027-07-13T15:00:00.000Z' };

test('head coach has every area; the assistant only the areas assigned to them', () => {
  let h = home.normalizeHome(home.sampleHome());
  assert.equal(d.delegatedAreas(h, HEAD), 'all');
  assert.deepEqual([...d.delegatedAreas(h, ASST)], ['equipment']);
  h = home.assign(h, 'travel', 'coach-asst', 'head', S);
  const g = d.delegatedAreas(h, ASST);
  assert.ok(g.has('travel') && g.has('equipment') && !g.has('finance'));
  assert.equal(
    h.assignments.find((a) => a.area === 'travel').status,
    'assigned',
    'delegated on assignment, before acceptance',
  );
});

test('open pages and standard coaching are never gated', () => {
  const none = new Set();
  for (const id of ['home', 'intelligence', 'competition', 'settings'])
    assert.equal(d.allowed(none, d.NAV_AREA[id]), true);
  assert.equal(d.allowed(none, d.DEP_AREA.lineup), true);
  assert.equal(d.allowed(none, d.DIM_AREA.competition), true);
  assert.equal(d.allowed(none, 'finance'), false);
  assert.equal(d.allowed('all', 'finance'), true);
});

test('every Operations area and readiness dimension maps to its owner', () => {
  for (const a of home.AREAS)
    assert.ok(
      Object.values(d.NAV_AREA).includes(a) ||
        (a === 'competition' && d.areaOfHref('/competition/meet-operations/') === a),
      a,
    );
  const x = {
    book: require('../../lib/operations/seed.ts').sampleEquipment(),
    trips: [],
    meets: [],
    lineups: [],
    roster: [],
    today: '2027-07-13',
    team: 'all',
  };
  for (const dim of home.readiness(x)) assert.ok(dim.id in d.DIM_AREA, dim.id);
});

test('links and deadline sources map to areas; Meet Operations belongs to Competition Management', () => {
  assert.equal(d.areaOfHref('/operations/meet-hosting/?tab=x'), 'hosting');
  assert.equal(d.areaOfHref('/operations/finance/'), 'finance');
  assert.equal(d.areaOfHref('/competition/meet-operations/?meet=c1'), 'competition');
  assert.equal(d.areaOfHref('/competition/lineup-builder/?meet=c1'), null);
  assert.equal(d.areaOfHref('/operations/'), null);
  assert.equal(d.areaOfSource('Documents (TA-013)'), 'documents');
  assert.equal(d.areaOfSource('Season plan'), null);
});

test('scoped lists count what is withheld and never show it', () => {
  const items = [{ a: 'equipment' }, { a: 'finance' }, { a: null }, { a: 'documents' }];
  const r = d.scoped(new Set(['equipment']), items, (i) => i.a);
  assert.deepEqual(
    r.shown.map((i) => i.a),
    ['equipment', null],
  );
  assert.equal(r.withheld, 2);
  assert.equal(d.scoped('all', items, (i) => i.a).withheld, 0);
});
