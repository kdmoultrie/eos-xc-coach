// Pixel-compare two screenshot folders. Usage: node compare.cjs <dirA> <dirB> [diffDir]
// Prints the share of differing pixels per image; size changes are reported separately.
const fs = require('node:fs');
const path = require('node:path');
const { PNG } = require('pngjs');
const pixelmatch = require('pixelmatch');

const [a, b, diffDir] = process.argv.slice(2);
if (diffDir) fs.mkdirSync(diffDir, { recursive: true });
let worst = 0;
for (const f of fs.readdirSync(a).filter((x) => x.endsWith('.png')).sort()) {
  if (!fs.existsSync(path.join(b, f))) { console.log(`${f.padEnd(28)} missing in B`); continue; }
  const A = PNG.sync.read(fs.readFileSync(path.join(a, f)));
  const B = PNG.sync.read(fs.readFileSync(path.join(b, f)));
  if (A.width !== B.width || A.height !== B.height) { console.log(`${f.padEnd(28)} size ${A.width}x${A.height} -> ${B.width}x${B.height}`); worst = 100; continue; }
  const d = new PNG({ width: A.width, height: A.height });
  const n = pixelmatch(A.data, B.data, d.data, A.width, A.height, { threshold: 0.1 });
  const pct = (100 * n) / (A.width * A.height);
  worst = Math.max(worst, pct);
  console.log(`${f.padEnd(28)} ${pct.toFixed(3)}% (${n} px)`);
  if (diffDir && n) fs.writeFileSync(path.join(diffDir, f), PNG.sync.write(d));
}
console.log('WORST', worst.toFixed(3) + '%');
