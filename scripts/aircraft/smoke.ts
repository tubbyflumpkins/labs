import { buildGoose } from '../../src/lib/aircraft/goose/build';
import { GOOSE_DEFAULTS } from '../../src/lib/aircraft/goose/params';
import { bbox } from '../../src/lib/aircraft/kernel/geom2d';
const t0 = Date.now();
const m = buildGoose(GOOSE_DEFAULTS);
console.log('build ms', Date.now() - t0);
console.log(m.dims, m.stats, m.warnings);
for (const q of m.parts) {
  const bb = bbox([q.shape.outer]);
  console.log(q.id.padEnd(7), q.group.padEnd(8), `${(bb.maxX - bb.minX).toFixed(1)}x${(bb.maxY - bb.minY).toFixed(1)}`.padEnd(11), 'joints', String(q.joints.length).padEnd(3), 'holes', String(q.shape.holes.length).padEnd(3), 'pieces', q.pieces, 'sliver', (q.sliverArea ?? 0).toFixed(2), q.label ? '' : 'NOLABEL');
}
