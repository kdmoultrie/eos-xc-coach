'use strict';
// EEF-011-TA15.B gate: return routes (TA15-D018) accept only in-app Operations and Competition paths, keep
// existing query strings, and label known origins; the out-of-date notice ignores the tab's own saves.
require('../lib/load-ts.cjs');
const test = require('node:test');
const assert = require('node:assert/strict');
const l = require('../../lib/operations/links.ts');
const sync = require('../../lib/operations/sync.ts');

test('withReturn appends the return route and keeps the existing query and hash', () => {
  assert.equal(
    l.withReturn('/operations/finance/', '/operations/'),
    '/operations/finance/?from=%2Foperations%2F',
  );
  assert.equal(
    l.withReturn(
      '/operations/documents/?tab=review#q',
      '/operations/intelligence/?tab=findings&class=critical',
    ),
    '/operations/documents/?tab=review&from=%2Foperations%2Fintelligence%2F%3Ftab%3Dfindings%26class%3Dcritical#q',
  );
});

test('returnTarget accepts only in-app paths and labels known views', () => {
  assert.deepEqual(l.returnTarget('/operations/'), { href: '/operations/', label: 'Operations Home' });
  assert.equal(
    l.returnTarget('/operations/intelligence/?tab=findings&class=critical').label,
    'Operational Intelligence',
  );
  assert.equal(l.returnTarget('/competition/meet-operations/?meet=c1').label, 'previous view');
  assert.equal(l.returnTarget('/operations/search/?q=avery').label, 'Search');
  assert.equal(l.returnTarget('/operations/actions/?state=completed').label, 'Action Center');
  for (const bad of [
    null,
    '',
    'https://example.com/',
    '//example.com/operations/',
    '/operations//x',
    'javascript:alert(1)',
    '/athletes/',
    '/operations/?x=<b>',
  ])
    assert.equal(l.returnTarget(bad), null, String(bad));
});

test('the out-of-date notice ignores this tab’s own saves', async () => {
  let heard = 0;
  const stop = sync.onExternalChange(() => heard++);
  sync.announceChange('documents');
  await new Promise((r) => setTimeout(r, 50));
  stop();
  assert.equal(heard, 0);
  const other = new BroadcastChannel('eos-ops-records');
  const stop2 = sync.onExternalChange(() => heard++);
  other.postMessage({ tab: 'another-tab', what: 'finance' });
  await new Promise((r) => setTimeout(r, 50));
  stop2();
  other.close();
  assert.equal(heard, 1);
});
