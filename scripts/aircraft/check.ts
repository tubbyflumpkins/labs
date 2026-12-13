import { buildGoose } from '../../src/lib/aircraft/goose/build';
import { GOOSE_DEFAULTS } from '../../src/lib/aircraft/goose/params';
import { findCollisions, checkJoints, minWeb } from '../../src/lib/aircraft/kernel/check';
const m = buildGoose({ ...GOOSE_DEFAULTS, ...(process.argv[2] ? JSON.parse(process.argv[2]) : {}) });
const t0 = Date.now();
const col = findCollisions(m.parts).sort((a, b) => b.amount - a.amount);
console.log('collisions', col.length, 'ms', Date.now() - t0);
const k = m.params.scale;
for (const c of col.slice(0, 80)) console.log(c.kind.padEnd(9), c.a.padEnd(7), c.b.padEnd(7), c.amount.toFixed(2), 'at full-size', c.at.map((v) => (v * k).toFixed(0)).join(','));
const ji = checkJoints(m.parts, m.params.bit);
console.log('joint issues', ji.length);
for (const j of ji.slice(0, 40)) console.log(j);
if (process.argv[3] === 'web') for (const p of m.parts) { const w = minWeb(p.shape); if (w < 0.16) console.log('thin', p.id, w); }
console.log(m.warnings);
