/**
 * Write the Goose cut package for the default parameters:
 *   cut/sheet-N.svg + .dxf   nested sheets, true size, layers cut-outside / cut-inside / engrave
 *   print/goose-cowl.stl     engine cowl (print two)
 *   parts.csv                cut list
 *   drawings/*.svg           views of the assembled structure
 * Usage: npx tsx scripts/aircraft/export-goose.ts [outDir] ['{"scale":6.125}']
 */
import { mkdirSync, writeFileSync } from 'fs';
import { GOOSE_DEFAULTS, buildGoose, cowlMesh, nestGoose, stlBinary } from '../../src/lib/aircraft/goose';
import { bbox } from '../../src/lib/aircraft/kernel/geom2d';
import { viewSvg } from '../../src/lib/aircraft/kernel/project';
import { sheetDxf, sheetSvg } from '../../src/lib/aircraft/kernel/sheets';

const out = process.argv[2] ?? 'docs/aircraft/goose/v0.1';
const p = { ...GOOSE_DEFAULTS, ...(process.argv[3] ? JSON.parse(process.argv[3]) : {}) };
for (const d of ['cut', 'print', 'drawings']) mkdirSync(`${out}/${d}`, { recursive: true });
const m = buildGoose(p);
const { sheets, unplaced } = nestGoose(m);
sheets.forEach((s, i) => {
  writeFileSync(`${out}/cut/sheet-${i + 1}.svg`, sheetSvg(s, { title: `Goose 1:${p.scale} sheet ${i + 1} of ${sheets.length}, ${p.sheetL} x ${p.sheetW} in, ${p.t} in ply` }));
  writeFileSync(`${out}/cut/sheet-${i + 1}.dxf`, sheetDxf(s));
  writeFileSync(`${out}/drawings/sheet-${i + 1}-preview.svg`, sheetSvg(s, { preview: true }).replace(/width="[\d.]+in" height="[\d.]+in"/, `width="${s.w * 16}" height="${s.h * 16}"`));
});
writeFileSync(`${out}/print/goose-cowl.stl`, stlBinary(cowlMesh(m), 'goose cowl'));
writeFileSync(
  `${out}/parts.csv`,
  ['id,name,group,qty,width_in,height_in', ...m.cutParts.map((c) => { const b = bbox([c.shape.outer]); return `${c.id},"${c.name}",${c.group},${c.qty},${(b.maxX - b.minX).toFixed(2)},${(b.maxY - b.minY).toFixed(2)}`; })].join('\n') + '\n',
);
for (const v of ['side', 'top', 'front', 'iso', 'iso2']) writeFileSync(`${out}/drawings/structure-${v}.svg`, viewSvg(m.parts, v, 14));
console.log(JSON.stringify({ dims: m.dims, stats: m.stats, sheets: sheets.length, unplaced, warnings: m.warnings }, null, 1));
