// CTP-009 source gate. Assertions are unchanged from the EEF-007R candidate; only the module
// paths moved (percent/clock now live in lib/domain/metrics.ts) and the syntax check is recursive.
const fs = require('node:fs'),
  path = require('node:path'),
  assert = require('node:assert/strict'),
  ts = require('typescript');
require('./lib/load-ts.cjs');
const walk = (d) =>
  fs
    .readdirSync(d, { withFileTypes: true })
    .flatMap((e) => (e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]));
for (const dir of ['app', 'components', 'lib'])
  for (const f of walk(dir).filter((x) => /\.tsx?$/.test(x))) {
    const r = ts.transpileModule(fs.readFileSync(f, 'utf8'), {
      compilerOptions: {
        jsx: ts.JsxEmit.ReactJSX,
        target: ts.ScriptTarget.ES2022,
        module: ts.ModuleKind.CommonJS,
      },
      reportDiagnostics: true,
    });
    assert.equal(r.diagnostics.length, 0, f);
  }
const { athletes } = require('../lib/data.ts');
const { percent, clock } = require('../lib/domain/metrics.ts');
assert.equal(athletes.length, 48);
assert.equal(new Set(athletes.map((a) => a.id)).size, 48);
assert.equal(new Set(athletes.map((a) => a.group)).size, 8);
assert.equal(percent([24, 25]), 96);
assert.equal(percent([32.6, 34]), 96);
assert.equal(percent([0, 0]), null);
assert.equal(clock(1164), '19:24');
console.log(
  'PASS: TS/TSX syntax, 48 unique IDs, 8 groups, completion, mileage, missing denominator, race time',
);
