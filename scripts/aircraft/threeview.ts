/** Render the full-size lines as a three-view SVG for comparison with the references. */
import { writeFileSync, mkdirSync } from 'fs';
import * as L from '../../src/lib/aircraft/goose/lines';

const out = process.argv[2] ?? 'out/aircraft';
mkdirSync(out, { recursive: true });
const P = (pts: number[][], close = false) =>
  'M' + pts.map((p) => `${p[0].toFixed(2)},${p[1].toFixed(2)}`).join('L') + (close ? 'Z' : '');
let side = '', plan = '', front = '';
const xs = L.profileStations();
// side view: x right, z up -> svg y = -z
side += `<path d="${P(xs.map((x) => [x, -L.hullTop(x)]))}"/>`;
side += `<path d="${P(xs.map((x) => [x, -L.hullBottom(x)]))}"/>`;
side += `<path d="${P(xs.filter((x) => x >= 3 && x < L.X_STERNPOST).map((x) => [x, -(L.hullStation(x).zChine ?? 0)]))}" stroke="#888"/>`;
side += `<path d="${P(L.FIN_OUTLINE.map(([x, z]) => [x, -z]))}"/>`;
for (const y of [0, 76, 200.3, 271]) side += `<path d="${P(L.wingSection(y).map(([x, z]) => [x, -z]), true)}" stroke="#06c"/>`;
side += `<path d="${P([84, 95, 106, 120, 140, 160, 180, 200, 205].map((x) => [x, -L.nacelleTop(x)]))}" stroke="#c60"/>`;
side += `<path d="${P([84, 95, 106, 120, 135, 150, 166].map((x) => [x, -L.nacelleBottom(x)]))}" stroke="#c60"/>`;
side += `<line x1="${L.NACELLE.xProp}" x2="${L.NACELLE.xProp}" y1="${-L.NACELLE.z - 51}" y2="${-L.NACELLE.z + 51}" stroke="#c60"/>`;
const fs = []; for (let s = 0; s <= 78; s += 1) fs.push(s);
for (const f of [L.floatKeel, L.floatChine, L.floatDeck])
  side += `<path d="${P(fs.map((s) => { const [x, z] = L.floatToAircraft(s, f(s)); return [x, -z]; }))}" stroke="#090"/>`;
side += `<line x1="0" x2="460" y1="0" y2="0" stroke="#bbb" stroke-dasharray="6 3"/>`;
// stabilizer section
side += `<line x1="${L.stabLE(0)}" x2="${L.stabTE(30)}" y1="${-L.STAB.z}" y2="${-L.STAB.z}" stroke="#06c"/>`;
// plan view: y right, x down
const hb = xs.map((x) => [L.halfBreadth(x), x]);
plan += `<path d="${P([...hb, ...hb.slice().reverse().map(([y, x]) => [-y, x])], true)}"/>`;
const ys: number[] = []; for (let y = -294; y <= 294; y += 1) ys.push(y);
plan += `<path d="${P([...ys.map((y) => [y, L.wingLE(y)]), ...ys.slice().reverse().map((y) => [y, L.wingTE(y)])], true)}" stroke="#06c"/>`;
for (const f of [L.WING.fracFront, L.WING.fracHinge])
  for (const sgn of [1, -1]) plan += `<path d="${P([[sgn * 27, L.wingFracX(27, f)], [sgn * 271, L.wingFracX(271, f)]])}" stroke="#9cf"/>`;
plan += `<line x1="-289" x2="289" y1="${L.WING.xMainSpar}" y2="${L.WING.xMainSpar}" stroke="#9cf"/>`;
for (const y of L.WING_RIB_Y) for (const sgn of [1, -1]) plan += `<line x1="${sgn * y}" x2="${sgn * y}" y1="${L.wingLE(y)}" y2="${L.wingTE(y)}" stroke="#cde"/>`;
const ts: number[] = []; for (let y = -106.5; y <= 106.5; y += 0.5) ts.push(y);
plan += `<path d="${P([...ts.map((y) => [y, L.stabLE(Math.abs(y))]), ...ts.slice().reverse().map((y) => [y, L.stabTE(Math.abs(y))])], true)}" stroke="#06c"/>`;
for (const sgn of [1, -1]) {
  const nx = [84, 95, 106, 120, 140, 160, 180, 195, 205];
  plan += `<path d="${P([...nx.map((x) => [sgn * 76 + L.nacelleHalfWidth(x), x]), ...nx.slice().reverse().map((x) => [sgn * 76 - L.nacelleHalfWidth(x), x])], true)}" stroke="#c60"/>`;
  plan += `<path d="${P([...fs.map((s) => [sgn * 200.3 + L.floatHalf(s), L.FLOAT.xBow + s]), ...fs.slice().reverse().map((s) => [sgn * 200.3 - L.floatHalf(s), L.FLOAT.xBow + s])], true)}" stroke="#090"/>`;
}
// front view: sections
for (const x of [10, 30, 60, 90, 100, 110, 130, 177.5, 184, 200, 240, 280, 320, 340, 380, 420])
  front += `<path d="${P(L.hullSection(x).map(([y, z]) => [y, -z]), true)}" stroke="${x < 185 ? '#000' : '#a33'}"/>`;
const up = ys.map((y) => { const s = L.wingSurfaces(Math.min(L.wingTE(y) - 1, Math.max(L.wingLE(y) + 1, 177.5)), y); return s ? [y, -s.upper] : [y, -L.wingZLE(y)]; });
const lo = ys.map((y) => { const s = L.wingSurfaces(Math.min(L.wingTE(y) - 1, Math.max(L.wingLE(y) + 1, 177.5)), y); return s ? [y, -s.lower] : [y, -L.wingZLE(y)]; });
front += `<path d="${P([...up, ...lo.reverse()], true)}" stroke="#06c"/>`;
for (const sgn of [1, -1]) {
  front += `<circle cx="${sgn * 76}" cy="${-L.NACELLE.z}" r="${L.NACELLE.cowlR}" stroke="#c60"/><circle cx="${sgn * 76}" cy="${-L.NACELLE.z}" r="51" stroke="#fc9"/>`;
  const h = L.floatHalfSection(26); const z0 = L.floatToAircraft(26, 0)[1];
  front += `<path d="${P([...h.map(([y, hh]) => [sgn * 200.3 + y, -(z0 + hh)]), ...h.slice().reverse().map(([y, hh]) => [sgn * 200.3 - y, -(z0 + hh)])], true)}" stroke="#090"/>`;
}
front += `<line x1="-106.5" x2="106.5" y1="${-L.STAB.z}" y2="${-L.STAB.z}" stroke="#06c"/>`;
const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-320 -160 1140 1180" width="1900" height="1967" fill="none" stroke="#000" stroke-width="0.6">
<rect x="-320" y="-160" width="1140" height="1180" fill="#fff" stroke="none"/>
<g transform="translate(330,0)">${side}</g><g transform="translate(0,250)">${plan}</g><g transform="translate(560,400)">${front}</g></svg>`;
writeFileSync(`${out}/lines-threeview.svg`, svg);
console.log('ok');
