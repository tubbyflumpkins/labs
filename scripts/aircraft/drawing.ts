/**
 * The Goose spec drawing: plan, side and front views of the assembled plywood
 * structure with overall dimensions and the variables table.
 * Usage: npx tsx scripts/aircraft/drawing.ts [out.svg] ['{"scale":6.125}']
 */
import { mkdirSync, writeFileSync } from 'fs';
import { dirname } from 'path';
import { GOOSE_DEFAULTS, buildGoose, nestGoose } from '../../src/lib/aircraft/goose';
import * as L from '../../src/lib/aircraft/goose/lines';
import { VIEWS, projectParts } from '../../src/lib/aircraft/kernel/project';

const out = process.argv[2] ?? 'docs/aircraft/goose/v0.1/drawings/goose-drawing.svg';
const p = { ...GOOSE_DEFAULTS, ...(process.argv[3] ? JSON.parse(process.argv[3]) : {}) };
const m = buildGoose(p);
const { sheets } = nestGoose(m);
const k = 1 / p.scale;
const INK = '#2C2C2C',
  DIM = '#4a9b4e';
const f1 = (v: number) => v.toFixed(1);
const ftin = (v: number) => `${Math.floor(v / 12)} ft ${f1(v - 12 * Math.floor(v / 12))} in`;

/** place a view with its bounding box corner at (x, y); returns body and a mapper from view coordinates */
function place(view: string, x: number, y: number) {
  const { svgBody, box } = projectParts(m.parts, VIEWS[view]);
  const dx = x - box[0],
    dy = y - box[1];
  return { body: `<g transform="translate(${dx.toFixed(2)} ${dy.toFixed(2)})">${svgBody}</g>`, dx, dy, w: box[2] - box[0], h: box[3] - box[1] };
}
const text = (x: number, y: number, s: string, size = 1.5, anchor = 'middle', fill = INK, extra = '') =>
  `<text x="${x.toFixed(2)}" y="${y.toFixed(2)}" font-size="${size}" text-anchor="${anchor}" fill="${fill}" ${extra}>${s}</text>`;
/** horizontal dimension between x1 and x2 at height y, with witness lines from yFrom */
function hdim(x1: number, x2: number, y: number, label: string, yFrom?: number) {
  const a = 0.6;
  let s = `<line x1="${x1}" y1="${y}" x2="${x2}" y2="${y}" stroke="${DIM}" stroke-width="0.12"/>`;
  for (const [x, d] of [[x1, 1], [x2, -1]] as const) s += `<path d="M${x + d * a * 1.6},${y - a}L${x},${y}L${x + d * a * 1.6},${y + a}" fill="none" stroke="${DIM}" stroke-width="0.12"/>`;
  if (yFrom !== undefined) for (const x of [x1, x2]) s += `<line x1="${x}" y1="${yFrom}" x2="${x}" y2="${y + Math.sign(y - yFrom) * 0.8}" stroke="${DIM}" stroke-width="0.06"/>`;
  return s + text((x1 + x2) / 2, y - 0.7, label, 1.5, 'middle', DIM);
}
function vdim(y1: number, y2: number, x: number, label: string, xFrom?: number) {
  const a = 0.6;
  let s = `<line x1="${x}" y1="${y1}" x2="${x}" y2="${y2}" stroke="${DIM}" stroke-width="0.12"/>`;
  for (const [y, d] of [[y1, 1], [y2, -1]] as const) s += `<path d="M${x - a},${y + d * a * 1.6}L${x},${y}L${x + a},${y + d * a * 1.6}" fill="none" stroke="${DIM}" stroke-width="0.12"/>`;
  if (xFrom !== undefined) for (const y of [y1, y2]) s += `<line x1="${xFrom}" y1="${y}" x2="${x + Math.sign(x - xFrom) * 0.8}" y2="${y}" stroke="${DIM}" stroke-width="0.06"/>`;
  return s + text(x - 0.8, (y1 + y2) / 2, label, 1.5, 'middle', DIM, `transform="rotate(-90 ${x - 0.8} ${(y1 + y2) / 2})"`);
}

const W = 262,
  H = 142;
let body = '';

// ---- plan view (nose up), left
const top = place('top', 8, 14);
body += top.body + text(8, 10, 'PLAN', 1.8, 'start');
const cx = top.dx; // screen x of the centreline
const noseY = top.dy; // screen y of x = 0
body += hdim(cx - m.dims.span / 2, cx + m.dims.span / 2, noseY + m.dims.length + 6, `span ${f1(m.dims.span)} in (${ftin(m.dims.span)})`, noseY + L.wingTE(294) * k);
body += hdim(cx - L.STAB.semiSpan * k, cx + L.STAB.semiSpan * k, noseY + m.dims.length + 2.2, `tailplane ${f1(2 * L.STAB.semiSpan * k)}`, noseY + L.stabTE(L.STAB.semiSpan) * k);
body += vdim(noseY, noseY + m.dims.length, cx - m.dims.span / 2 - 2.5, `length ${f1(m.dims.length)} in (${ftin(m.dims.length)})`, cx);
body += hdim(cx, cx + L.NACELLE.y * k, noseY + L.NACELLE.xProp * k - 3, `thrust line ${f1(L.NACELLE.y * k)}`, noseY + L.NACELLE.xProp * k);
body += hdim(cx, cx + L.FLOAT.y * k, noseY + L.FLOAT.xBow * k - 7.5, `float ${f1(L.FLOAT.y * k)}`, noseY + L.FLOAT.xBow * k);
body += `<line x1="${cx}" y1="${noseY - 2}" x2="${cx}" y2="${noseY + m.dims.length + 1}" stroke="${INK}" stroke-width="0.05" stroke-dasharray="1.2 0.5 0.3 0.5"/>`;

// ---- side view, right top
const sx = 136;
const side = place('side', sx, 16);
body += side.body + text(sx, 10, 'SIDE', 1.8, 'start');
const hrl = side.dy; // screen y of z = 0
body += `<line x1="${sx - 2}" y1="${hrl}" x2="${sx + m.dims.length + 2}" y2="${hrl}" stroke="${INK}" stroke-width="0.05" stroke-dasharray="1.2 0.5 0.3 0.5"/>` + text(sx + m.dims.length + 2.5, hrl + 0.5, 'HRL', 1.2, 'start');
body += vdim(16, 16 + side.h, sx + m.dims.length + 9, `height ${f1(m.dims.height)}`, sx + m.dims.length);
body += hdim(side.dx, side.dx + L.X_STEP * k, 16 + side.h + 3.5, `step ${f1(L.X_STEP * k)}`, hrl);
body += hdim(side.dx, side.dx + L.WING.xMainSpar * k, 16 + side.h + 7.5, `main spar ${f1(L.WING.xMainSpar * k)}`, hrl);

// ---- front view, right middle
const front = place('front', sx, 68);
body += front.body + text(sx, 64, 'FRONT', 1.8, 'start');
const fcx = front.dx,
  fz0 = front.dy;
body += hdim(fcx - (L.BEAM / 2) * k, fcx + (L.BEAM / 2) * k, 68 + front.h + 3, `beam ${f1(L.BEAM * k)}`, fz0);
body += hdim(fcx + L.NACELLE.y * k - m.dims.propDia / 2, fcx + L.NACELLE.y * k + m.dims.propDia / 2, 68 + front.h + 3, `prop ${f1(m.dims.propDia)}`, fz0 - L.NACELLE.z * k);
body += hdim(fcx - L.NACELLE.y * k - m.dims.cowlDia / 2, fcx - L.NACELLE.y * k + m.dims.cowlDia / 2, 68 + front.h + 3, `cowl ${f1(m.dims.cowlDia)}`, fz0 - L.NACELLE.z * k);

// ---- variables table, right bottom
const rows: [string, string, string][] = [
  ['scale', `1 : ${p.scale}`, 'everything in lines.ts is full size and divided by this'],
  ['t', `${p.t} in`, 'measured ply thickness; every slot follows it'],
  ['kSlot', `${p.kSlot} in`, 'clearance added to every slot width'],
  ['bit', `${p.bit} in`, 'cutter diameter; sets dog-bones and narrowest slot'],
  ['sheet', `${p.sheetL} x ${p.sheetW} in`, `${sheets.length} sheets at these values`],
  ['framePitch', `${p.framePitch} in full size`, `${m.stations.length} hull frames`],
  ['ringWall', `${p.ringWall} in`, 'radial width of a ring frame'],
  ['keelDepth / spineDepth', `${p.keelDepth} / ${p.spineDepth} in`, 'the two full-length hull plates'],
  ['longeronW / leW', `${p.longeronW} / ${p.leW} in`, 'side longerons; leading-edge strip and tip bow'],
  ['holeMargin / holeWeb', `${p.holeMargin} / ${p.holeWeb} in`, 'lightening holes: edge distance, web between holes'],
  ['propLayers / propAngle', `${p.propLayers} / ${p.propAngle} deg`, 'plywood layers per propeller; parked angle'],
  ['pieces', `${m.stats.pieces} (${m.stats.uniqueParts} shapes)`, `${m.stats.joints} joints, ${Math.round(m.stats.cutLength / 12)} ft of cut`],
  ['weight', `${m.stats.weightLb.toFixed(1)} lb`, 'plywood only, before glue and the two printed cowls'],
];
const tx = sx,
  ty = 112,
  rh = 2.05;
body += text(tx, ty - 1.2, 'VARIABLES', 1.8, 'start');
rows.forEach(([a, b, c], i) => {
  const y = ty + (i + 1) * rh;
  body += `<line x1="${tx}" y1="${y - rh + 0.55}" x2="${W - 6}" y2="${y - rh + 0.55}" stroke="${INK}" stroke-width="0.04" opacity="0.4"/>`;
  body += text(tx + 0.5, y, a, 1.35, 'start', INK, 'font-weight="600"') + text(tx + 27, y, b, 1.35, 'start') + text(tx + 50, y, c, 1.35, 'start', '#666');
});

// ---- title
body += text(8, 5.2, `GRUMMAN GOOSE  plywood skeleton  1:${p.scale}`, 2.6, 'start', INK, 'font-weight="700" letter-spacing="0.15"');
body += text(W - 6, 5.2, 'v0.1 · dimensions in inches on the model · drawn by the generator', 1.3, 'end', '#666');
body += text(8, H - 3, 'hull black · wing blue · tail purple · nacelle orange · float green · propeller ochre', 1.3, 'start', '#666');

mkdirSync(dirname(out), { recursive: true });
writeFileSync(
  out,
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W * 8}" height="${H * 8}" font-family="Helvetica, Arial, sans-serif"><rect width="${W}" height="${H}" fill="#F5F5F0"/>${body}</svg>\n`,
);
console.log('wrote', out);
