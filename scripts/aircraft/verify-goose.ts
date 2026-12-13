/**
 * Pins the numbers the Goose spec quotes and runs the whole-model checks.
 * Run: npm run verify:goose
 */
import { GOOSE_DEFAULTS, buildGoose, nestGoose } from '../../src/lib/aircraft/goose';
import { checkJoints, findCollisions } from '../../src/lib/aircraft/kernel/check';
import { bbox } from '../../src/lib/aircraft/kernel/geom2d';
import * as L from '../../src/lib/aircraft/goose/lines';

let failed = 0;
const ok = (name: string, cond: boolean, detail = '') => {
  if (!cond) failed++;
  console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${detail ? '  ' + detail : ''}`);
};
const near = (name: string, got: number, want: number, tol: number) => ok(name, Math.abs(got - want) <= tol, `got ${got.toFixed(3)}, want ${want} +/- ${tol}`);

// ---- full-size lines against the published dimensions
near('span', L.SPAN, 588, 0);
near('length', L.LENGTH, 460, 0);
near('beam (max hull breadth)', 2 * Math.max(...L.profileStations().map(L.halfBreadth)), 60, 0.1);
near('step depth', L.hullBottom(185.01) - L.hullBottom(184.99), 5.5, 0.3);
near('fin top above HRL', Math.max(...L.FIN_OUTLINE.map((q) => q[1])), 130.4, 0.2);
near('rudder trailing edge', Math.max(...L.FIN_OUTLINE.map((q) => q[0])), 460, 0.1);
near('tailplane semi-span', L.STAB.semiSpan, 106.5, 0);
near('float station', L.FLOAT.y, 200.3, 0);
{
  // mean aerodynamic chord of the planform, published as 97.4 in
  let s = 0, c2 = 0;
  for (let y = 0.25; y < 294; y += 0.5) { const c = L.wingChord(y); s += c * 0.5; c2 += c * c * 0.5; }
  near('wing area (sq ft)', (2 * s) / 144, 375, 6);
  near('mean aerodynamic chord', c2 / s, 97.4, 1.5);
}
near('hinge spar at rib 155 (traced 216.45)', L.wingFracX(155, L.WING.fracHinge), 216.45, 0.8);

// ---- the default model
const m = buildGoose(GOOSE_DEFAULTS);
near('model span (in)', m.dims.span, 117.6, 0.01);
near('model length (in)', m.dims.length, 92, 0.01);
near('model height (in)', m.dims.height, 35.9, 0.3);
near('cowl diameter (in)', m.dims.cowlDia, 9.4, 0.01);
ok('cowl fits a 256 mm printer bed', m.dims.cowlDia * 25.4 < 250, `${(m.dims.cowlDia * 25.4).toFixed(0)} mm`);
near('propeller diameter (in)', m.dims.propDia, 20.4, 0.01);
ok('hull frames', m.stations.length === 35, String(m.stations.length));
ok('pieces to cut', m.stats.pieces === 172, String(m.stats.pieces));
ok('unique cut shapes', m.cutParts.length === 108, String(m.cutParts.length));
near('plywood weight (lb)', m.stats.weightLb, 26, 1.5);
ok('no build warnings', m.warnings.length === 0, m.warnings.join('; '));
ok('every part is one piece', m.parts.every((p) => (p.sliverArea ?? 0) < 0.05), m.parts.filter((p) => (p.sliverArea ?? 0) >= 0.05).map((p) => p.id).join(','));
ok('every part is labelled', m.cutParts.every((c) => c.label || c.id === 'COUPON'), m.cutParts.filter((c) => !c.label).map((c) => c.id).join(','));
const col = findCollisions(m.parts);
ok('no part passes through another', col.length === 0, col.slice(0, 5).map((c) => `${c.a}x${c.b}`).join(' '));
const ji = checkJoints(m.parts, GOOSE_DEFAULTS.bit);
ok('every joint has its mate and clears the bit', ji.length === 0, ji.slice(0, 5).map((j) => `${j.part}/${j.mate}: ${j.issue}`).join('; '));
const usable = GOOSE_DEFAULTS.sheetL - 2 * GOOSE_DEFAULTS.sheetMargin;
const longest = Math.max(...m.cutParts.map((c) => { const b = bbox([c.shape.outer]); return Math.max(b.maxX - b.minX, b.maxY - b.minY); }));
ok('longest piece fits the sheet', longest <= usable, `${longest.toFixed(1)} in of ${usable}`);
const n = nestGoose(m);
ok('everything nests', n.unplaced.length === 0, n.unplaced.join(','));
ok('sheets needed', n.sheets.length === 3, String(n.sheets.length));

// ---- other scales must at least build
for (const scale of [8, 6.125, 4]) {
  const mm = buildGoose({ ...GOOSE_DEFAULTS, scale });
  const c = findCollisions(mm.parts).length;
  ok(`1:${scale} builds`, mm.parts.length > 90, `${mm.stats.pieces} pieces, ${c} overlaps, span ${mm.dims.span.toFixed(1)} in`);
}
console.log(failed ? `\n${failed} check(s) failed` : '\nall checks passed');
process.exit(failed ? 1 : 0);
