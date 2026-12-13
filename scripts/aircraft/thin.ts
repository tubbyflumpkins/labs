import { buildGoose } from '../../src/lib/aircraft/goose/build';
import { GOOSE_DEFAULTS } from '../../src/lib/aircraft/goose/params';
import { offsetShape, shapeArea, bbox } from '../../src/lib/aircraft/kernel/geom2d';
const m = buildGoose(GOOSE_DEFAULTS);
for (const id of process.argv.slice(2)) {
  const p = m.parts.find((q) => q.id === id)!;
  for (const w of [0.04, 0.08, 0.12]) {
    const er = offsetShape(p.shape, -w / 2);
    console.log(id, 'web', w, 'pieces', er.length, er.map((e) => { const b = bbox([e.outer]); return `${shapeArea(e).toFixed(2)}@${((b.minX + b.maxX) / 2).toFixed(1)},${((b.minY + b.maxY) / 2).toFixed(1)}`; }).slice(0, 8).join(' '));
  }
}
