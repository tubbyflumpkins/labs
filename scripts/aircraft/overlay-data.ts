/** Dump the full-size lines as JSON so they can be drawn over the reference three-view. */
import * as L from '../../src/lib/aircraft/goose/lines';
import { catmullRom } from '../../src/lib/aircraft/kernel/geom2d';
const xs = L.profileStations();
const fs: number[] = []; for (let s = 0; s <= 78; s++) fs.push(s);
const ys: number[] = []; for (let y = 0; y <= 294; y += 1) ys.push(y);
const ts: number[] = []; for (let y = 0; y <= 106.5; y += 0.5) ts.push(y);
const side = [
  xs.map((x) => [x, L.hullTop(x)]), xs.map((x) => [x, L.hullBottom(x)]),
  xs.filter((x) => x > 3 && x < 324).map((x) => [x, L.hullStation(x).zChine]),
  catmullRom(L.FIN_OUTLINE, 6), L.wingSection(0),
  fs.map((s) => L.floatToAircraft(s, L.floatDeck(s))), fs.map((s) => L.floatToAircraft(s, L.floatKeel(s))),
  [[L.stabLE(0), L.STAB.z], [L.stabTE(30), L.STAB.z]],
];
const plan = [
  xs.map((x) => [x, L.halfBreadth(x)]), ys.map((y) => [L.wingLE(y), y]), ys.map((y) => [L.wingTE(y), y]),
  ts.map((y) => [L.stabLE(y), y]), ts.map((y) => [L.stabTE(y), y]),
  fs.map((s) => [L.FLOAT.xBow + s, L.FLOAT.y + L.floatHalf(s)]), fs.map((s) => [L.FLOAT.xBow + s, L.FLOAT.y - L.floatHalf(s)]),
  [84, 95, 106, 120, 140, 160, 180, 195, 205].map((x) => [x, L.NACELLE.y + L.nacelleHalfWidth(x)]),
  [84, 95, 106, 120, 140, 160, 180, 195, 205].map((x) => [x, L.NACELLE.y - L.nacelleHalfWidth(x)]),
];
console.log(JSON.stringify({ side, plan }));
