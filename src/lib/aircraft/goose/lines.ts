/**
 * Grumman G-21A / JRF-5 Goose: full-size lines.
 *
 * Everything in this file is FULL SIZE, in inches, in aircraft axes:
 *   x  aft from the bow tip
 *   y  to starboard from the centreline
 *   z  up from the hull reference line (HRL)
 *
 * Sources (see docs/aircraft/goose/research.md):
 *   [NACA]  NACA RM L9K29 fig. 1, dimensioned general arrangement of the JRF-5
 *           (span 588, length 460, beam 60, step at 185, sternpost at 323,
 *           tail semi-span 106.5, float station 200.3). Hull profile, plan
 *           half-breadths, wing and tail planforms were traced from this
 *           drawing at 2.43 px per inch.
 *   [SAC]   US Navy Standard Aircraft Characteristics JRF-5 (BuAer three-view):
 *           NACA 23015 root / 23009 tip, MAC 97.4, prop 8 ft 6 in, nacelles.
 *   [GRUM]  Grumman drawing data as transcribed by aviationcadtechnotes.com:
 *           rib chord stations 11.6 / 37.5 / 81.6 %, rib stations 85, 97, 109,
 *           123 ... 271, hull frame Sta 17 (roof 55 above ref, corner radius
 *           10.4, half-breadth 29.94), fin and rudder rib heights, tip-float
 *           offsets.
 */
import { Path, Pt, monotoneCubic } from '../kernel/geom2d';
import { airfoilOutline } from '../kernel/airfoil';

const tab = (pts: number[][]) => {
  const f = monotoneCubic(
    pts.map((p) => p[0]),
    pts.map((p) => p[1]),
  );
  const lo = pts[0][0],
    hi = pts[pts.length - 1][0];
  return (x: number) => f(Math.max(lo, Math.min(hi, x)));
};

// ------------------------------------------------------------------ overall

export const SPAN = 588;
export const LENGTH = 460;
export const BEAM = 60;
export const X_STEP = 185;
export const X_STERNPOST = 324;
export const X_RUDDER_POST = 432.6;
export const DEADRISE_AFT = 25;

// ------------------------------------------------------------------ hull

/** Top centreline of the hull proper (cabin roof runs inside the wing). */
export const hullTop = tab([
  [0, -12.5], [0.5, -6.5], [1.5, -2.5], [3, 0], [5, 1.8], [10, 4.1], [20, 7.3], [30, 9.3], [40, 11.3],
  [50, 13.3], [60, 15.3], [70, 17.2], [80, 18.8], [89, 20.6], [91, 22.4], [93, 26], [96, 32], [100, 39.5],
  [105, 44.5], [112, 47.8], [120, 50], [130, 52], [145, 54], [165, 55], [190, 55], [215, 53.8], [240, 51.6],
  [260, 50.1], [280, 49.1], [300, 47.3], [320, 46.2], [340, 44.9], [360, 44.4], [380, 44], [400, 43.5],
  [420, 43], [432, 42.6], [440, 42.3],
]);

const keelFore = tab([
  [0, -12.5], [0.5, -18.5], [1.5, -23], [3, -26.3], [5, -28.6], [10, -32], [20, -38.9], [30, -43.3],
  [40, -46], [50, -47.7], [60, -49], [70, -49.3], [80, -49.2], [100, -48.5], [130, -48.2], [160, -47.4],
  [185, -46.9],
]);
const keelAft = tab([
  [185, -41.4], [190, -40.5], [220, -35.2], [250, -29.8], [280, -24.3], [300, -21.1], [320, -17.6],
  [324, -16.9],
]);
const tailBottom = tab([
  [324, -13.2], [330, -11.2], [340, -7.9], [350, -4.6], [360, -1.2], [370, 2], [380, 5.5], [390, 8.7],
  [400, 11.9], [410, 15.3], [420, 18.4], [432, 22.3], [440, 25],
]);

/** Bottom centreline (keel, then tail-cone belly aft of the sternpost). */
export function hullBottom(x: number): number {
  if (x < X_STEP) return keelFore(x);
  if (x < X_STERNPOST) return keelAft(x);
  return tailBottom(x);
}

const chineZFore = tab([
  [3, -13], [6, -13.6], [10, -14.5], [20, -19.5], [30, -24.9], [40, -28.9], [50, -31.7], [60, -33.6],
  [70, -34.7], [80, -35.3], [100, -35.7], [120, -36.1], [140, -35.4], [160, -34.5], [185, -33],
]);
const chineZAft = tab([
  [185, -29], [190, -28.2], [220, -23.8], [250, -17.9], [280, -13.2], [300, -11.2], [324, -8.4],
]);

/** Maximum half-breadth (plan view). */
export const halfBreadth = tab([
  [0, 0], [0.5, 3.2], [1.5, 5.6], [3, 7.9], [5, 10.3], [8, 13.4], [16, 18.5], [24, 21.8], [32, 24.5],
  [40, 26.1], [48, 27.5], [56, 28.2], [64, 28.7], [72, 29.2], [88, 29.8], [100, 30], [225, 30],
  [240, 29.3], [256, 27.6], [272, 25.5], [288, 24], [304, 22.3], [320, 20.6], [336, 18.6], [352, 16.6],
  [368, 14.5], [384, 12.4], [400, 10.1], [416, 7.8], [432, 5.3], [440, 4],
]);

// crown height (vertical extent of the rounded top) and its squareness
const crownB = tab([
  [0, 6], [10, 9], [20, 11], [40, 13], [60, 14], [90, 14], [96, 22], [105, 26], [115, 18], [125, 12.5],
  [135, 11.6], [250, 11.6], [280, 16], [300, 20], [324, 24],
]);
const crownN = tab([
  [0, 2], [90, 2.3], [100, 2.0], [110, 2.4], [125, 3.2], [135, 3.6], [250, 3.6], [280, 2.8], [324, 2.2],
]);
// hollow of the forebody bottom (0 = straight V, 1 = fully hollow)
const hollow = tab([
  [0, 0.6], [30, 0.55], [80, 0.45], [185, 0.3],
]);

export interface HullStation {
  x: number;
  zKeel: number;
  zTop: number;
  yMax: number;
  /** chine point, if this station has one */
  yChine?: number;
  zChine?: number;
  zone: 'fore' | 'aft' | 'tail';
}

export function hullStation(x: number): HullStation {
  const zone = x < X_STEP ? 'fore' : x < X_STERNPOST ? 'aft' : 'tail';
  const s: HullStation = { x, zKeel: hullBottom(x), zTop: hullTop(x), yMax: halfBreadth(x), zone };
  if (zone === 'fore') {
    s.zChine = chineZFore(x);
    s.yChine = s.yMax * (x < 12 ? 0.8 + (0.2 * x) / 12 : 1);
  } else if (zone === 'aft') {
    s.zChine = chineZAft(x);
    s.yChine = Math.min((s.zChine - s.zKeel) / Math.tan((DEADRISE_AFT * Math.PI) / 180), s.yMax - 1.5);
  }
  return s;
}

/**
 * Half section at station x: points (y, z) from the keel up the starboard
 * side to the top centreline. y >= 0.
 */
export function hullHalfSection(x: number, n = 28): Pt[] {
  const s = hullStation(x);
  const pts: Pt[] = [];
  if (s.zone === 'tail') {
    const zm = (s.zTop + s.zKeel) / 2;
    const steps = n * 2;
    for (let i = 0; i <= steps; i++) {
      const phi = -Math.PI / 2 + (i / steps) * Math.PI;
      const up = phi >= 0;
      const e = 2 / (up ? 2.2 : 2.0);
      const cy = Math.pow(Math.abs(Math.cos(phi)), e);
      const sz = Math.pow(Math.abs(Math.sin(phi)), e) * (up ? 1 : -1);
      pts.push([s.yMax * cy, zm + (s.zTop - zm) * sz]);
    }
    pts[0][0] = 0;
    pts[pts.length - 1][0] = 0;
    return pts;
  }
  const yC = s.yChine!,
    zC = s.zChine!;
  const h = s.zone === 'fore' ? hollow(x) : 0;
  // bottom: keel to chine
  const nb = Math.max(6, Math.round(n * 0.6));
  for (let i = 0; i <= nb; i++) {
    const u = i / nb;
    const f = (1 - h) * u + h * (1 - (1 - u) * (1 - u));
    pts.push([yC * u, s.zKeel + (zC - s.zKeel) * f]);
  }
  // bilge (afterbody: body is wider than the planing bottom)
  let zSideStart = zC;
  if (s.yMax - yC > 0.3) {
    const dy = s.yMax - yC;
    const bh = 1.3 * dy + 1;
    for (let i = 1; i <= 8; i++) {
      const t = (i / 8) * (Math.PI / 2);
      pts.push([yC + dy * Math.sin(t), zC + bh * (1 - Math.cos(t))]);
    }
    zSideStart = zC + bh;
  }
  // crown
  const b = Math.min(crownB(x), (s.zTop - zSideStart) * 0.92);
  const e = 2 / crownN(x);
  const zSh = s.zTop - b;
  if (zSh - zSideStart > 0.05) pts.push([s.yMax, zSh]);
  for (let i = 1; i <= n; i++) {
    const phi = (i / n) * (Math.PI / 2);
    pts.push([s.yMax * Math.pow(Math.cos(phi), e), zSh + b * Math.pow(Math.sin(phi), e)]);
  }
  pts[pts.length - 1][0] = 0;
  return pts;
}

/** Full closed section (y, z), counter-clockwise, starting at the keel. */
export function hullSection(x: number, n = 28): Path {
  const half = hullHalfSection(x, n);
  const left = half
    .slice(1, -1)
    .reverse()
    .map(([y, z]) => [-y, z] as Pt);
  return [...half, ...left];
}

/** Hull half-breadth at height z for station x (0 if outside). */
export function hullHalfBreadthAt(x: number, z: number): number {
  const half = hullHalfSection(x, 40);
  let best = 0;
  for (let i = 0; i + 1 < half.length; i++) {
    const [y0, z0] = half[i],
      [y1, z1] = half[i + 1];
    if (z0 <= z !== z1 <= z) {
      const y = y0 + ((z - z0) / (z1 - z0)) * (y1 - y0);
      if (y > best) best = y;
    }
  }
  return best;
}

/** Lowest hull z at buttock y for station x (bottom surface), or null. */
export function hullBottomAt(x: number, y: number): number | null {
  const half = hullHalfSection(x, 40);
  let best: number | null = null;
  for (let i = 0; i + 1 < half.length; i++) {
    const [y0, z0] = half[i],
      [y1, z1] = half[i + 1];
    if (y0 <= y !== y1 <= y) {
      const z = z0 + ((y - y0) / (y1 - y0)) * (z1 - z0);
      if (best === null || z < best) best = z;
    }
  }
  return best;
}

/** Highest hull z at buttock y for station x (deck surface), or null. */
export function hullTopAt(x: number, y: number): number | null {
  const half = hullHalfSection(x, 40);
  let best: number | null = null;
  for (let i = 0; i + 1 < half.length; i++) {
    const [y0, z0] = half[i],
      [y1, z1] = half[i + 1];
    if (y0 <= y !== y1 <= y) {
      const z = z0 + ((y - y0) / (y1 - y0)) * (z1 - z0);
      if (best === null || z > best) best = z;
    }
  }
  return best;
}

/** Stations used to draw profiles: dense at the bow and at the steps. */
export function profileStations(x0 = 0, x1 = 440): number[] {
  const xs = new Set<number>();
  for (const v of [0, 0.25, 0.5, 1, 1.5, 2, 3, 4, 5, 6, 8]) xs.add(v);
  for (let x = 10; x <= 440; x += 2) xs.add(x);
  for (const v of [X_STEP - 0.01, X_STEP, X_STERNPOST - 0.01, X_STERNPOST, 89, 90, 91, 92, 93, 95]) xs.add(v);
  return [...xs].filter((x) => x >= x0 - 1e-9 && x <= x1 + 1e-9).sort((a, b) => a - b);
}

// ------------------------------------------------------------------ fin + rudder

/** Fin and rudder outline in the side view (x, z), from the hull top at the
 *  fin root around to the tail-cone bottom. */
export const FIN_OUTLINE: Pt[] = [
  [340, 44.9], [352, 45.6], [360, 47.3], [366, 51], [370, 55.8], [375, 63], [380, 73.1], [390, 92.2],
  [400, 109.5], [406, 119], [410, 124.6], [415, 128.4], [420, 130.1], [425, 130.4], [430, 129.6],
  [435, 127.6], [440, 123.3], [445, 118], [450, 111.5], [454, 102], [457, 91], [459, 80], [460, 70],
  [459.5, 60], [458, 50], [455, 41], [450, 33], [445, 28.6], [440, 25.6], [432, 22.3],
];
/** Fin rib heights above HRL [GRUM], plus two rudder-top ribs. */
export const FIN_RIB_Z = [73.75, 81.75, 90.75, 99.75, 109.25, 118, 125];
export const FIN_TC = 0.09;

// ------------------------------------------------------------------ wing

export const WING = {
  semiSpan: 294,
  chordRoot: 126.8, // theoretical, at the centreline
  taper: 0.2267, // chord lost per inch of span
  xLE0: 131.8,
  leSlope: 0.064, // LE sweeps aft 3.7 deg
  zLE0: 53.6,
  incidenceDeg: 2.0,
  dihedralDeg: 1.8,
  tcRoot: 0.15,
  tcTip: 0.09,
  /** chord fractions of the Grumman box-beam webs and the flap/aileron spar */
  fracFront: 0.116,
  fracMain: 0.375,
  fracHinge: 0.816,
  /** main spar is straight and square to the centreline at this station */
  xMainSpar: 177.5,
  flapEndY: 164,
  aileronEndY: 267,
};

const tipLE = tab([
  [250, 147.8], [255, 148.6], [265, 151.3], [275, 155.2], [285, 160.8], [290, 166], [292, 168.7],
  [293.5, 173], [294, 178],
]);
const tipTE = tab([
  [250, 217.8], [255, 216.6], [265, 213.2], [275, 208], [285, 199.5], [290, 191.9], [292, 187.4],
  [293.5, 183], [294, 178],
]);

export function wingLE(y: number): number {
  const a = Math.abs(y);
  return a <= 250 ? WING.xLE0 + WING.leSlope * a : tipLE(a);
}
export function wingTE(y: number): number {
  const a = Math.abs(y);
  return a <= 250 ? WING.xLE0 + WING.leSlope * a + (WING.chordRoot - WING.taper * a) : tipTE(a);
}
export const wingChord = (y: number) => wingTE(y) - wingLE(y);
export const wingTC = (y: number) => WING.tcRoot + ((WING.tcTip - WING.tcRoot) * Math.abs(y)) / WING.semiSpan;
export const wingZLE = (y: number) => WING.zLE0 + Math.abs(y) * Math.tan((WING.dihedralDeg * Math.PI) / 180);
/** x of a constant-chord-fraction line on the untapered-tip (theoretical) planform. */
export function wingFracX(y: number, frac: number): number {
  const a = Math.abs(y);
  return WING.xLE0 + WING.leSlope * a + frac * (WING.chordRoot - WING.taper * a);
}

/** Airfoil section at span station y, in aircraft (x, z). TE -> upper -> LE -> lower. */
export function wingSection(y: number, n = 70): Path {
  const c = wingChord(y),
    xle = wingLE(y),
    zle = wingZLE(y);
  const i = (WING.incidenceDeg * Math.PI) / 180;
  const cs = Math.cos(i),
    sn = Math.sin(i);
  return airfoilOutline(wingTC(y), '230', n).map(([s, t]) => [xle + c * (s * cs + t * sn), zle + c * (t * cs - s * sn)]);
}

/** Upper and lower surface z at (x, y); null outside the planform. */
export function wingSurfaces(x: number, y: number): { upper: number; lower: number } | null {
  const sec = wingSection(y, 60);
  let up = -Infinity,
    lo = Infinity;
  for (let k = 0; k < sec.length; k++) {
    const a = sec[k],
      b = sec[(k + 1) % sec.length];
    if (a[0] <= x !== b[0] <= x) {
      const z = a[1] + ((x - a[0]) / (b[0] - a[0])) * (b[1] - a[1]);
      if (z > up) up = z;
      if (z < lo) lo = z;
    }
  }
  if (!isFinite(up) || !isFinite(lo)) return null;
  return { upper: up, lower: lo };
}

/** Rib stations per side (centre rib at 0 is the hull spine). Outer-panel
 *  stations 97..263 are Grumman's; 200.3 is the float station. */
export const WING_RIB_Y = [40, 52, 64, 76, 88, 97, 109, 123, 137, 151, 165, 179, 193, 200.3, 207, 221, 235, 249, 263, 271];

// ------------------------------------------------------------------ tailplane

export const STAB = {
  z: 64,
  semiSpan: 106.5,
  tc: 0.08,
  xRearSpar: 421,
  xElevSpar: 428.6,
  xHinge: 425.1,
  /** swept front spar: (y, x) at two stations */
  frontSpar: [
    [14, 397.2],
    [95, 414.6],
  ] as [number, number][],
};
export const stabLE = tab([
  [0, 382.9], [93, 408.3], [101, 413.7], [104, 417.7], [106, 423], [106.5, 426.5],
]);
export const stabTE = tab([
  [0, 442.8], [15, 442.8], [19, 455], [29, 456.4], [93, 446.7], [101, 442.3], [104, 437.6], [106, 431.5],
  [106.5, 426.5],
]);
/** [GRUM] stabilizer rib stations, with three short tip ribs added. */
export const STAB_RIB_Y = [14, 23, 32, 41, 50, 59, 68, 77, 86, 95, 101, 105];

// ------------------------------------------------------------------ nacelles

export const NACELLE = {
  y: 76,
  /** thrust line height: the Navy three-view gives 55, the NACA drawing 62 */
  z: 58,
  xProp: 80,
  propDia: 102,
  cowlFront: 84,
  cowlLength: 22,
  cowlR: 23.5,
  xFirewall: 106,
  xEngine: 94,
  engineR: 22.9, // R-985 is 45.75 in across the rocker boxes
  /** ribs either side of the thrust line that are extended into nacelle side plates */
  sideRibs: [64, 88],
};
/** Nacelle upper and lower lines in the plane of the thrust line. */
export const nacelleTop = tab([
  [84, 80.5], [95, 81.5], [106, 81.2], [120, 79.6], [140, 76.5], [160, 72.5], [180, 67.8], [200, 62.6], [208, 60.2],
]);
export const nacelleBottom = tab([
  [84, 35.5], [95, 34.5], [106, 34.8], [120, 36.5], [135, 41], [150, 45.5], [168, 49],
]);
export const nacelleHalfWidth = tab([
  [84, 22.5], [95, 23.5], [106, 23.2], [120, 22.3], [140, 19.5], [160, 15], [180, 9], [195, 3], [205, 0],
]);
export const NACELLE_X_END_TOP = 205;
export const NACELLE_X_END_BOTTOM = 166;

/** Nacelle surface z (top and bottom) at lateral offset dy from the thrust line. */
export function nacelleZ(x: number, dy: number): { top: number; bottom: number } | null {
  const w = nacelleHalfWidth(x);
  if (Math.abs(dy) >= w || x > NACELLE_X_END_TOP) return null;
  const k = Math.sqrt(1 - (dy / w) * (dy / w));
  const zt = nacelleTop(x),
    zb = nacelleBottom(Math.min(x, 168));
  const zc = (zt + zb) / 2;
  return { top: zc + (zt - zc) * k, bottom: zc + (zb - zc) * k };
}

// ------------------------------------------------------------------ tip floats

/** [GRUM] float offsets: distance from bow, keel, chine, deck heights above the
 *  float reference line, and half-breadth. */
export const FLOAT_TABLE = [
  [0, 21.12, 21.12, 21.12, 0],
  [2.17, 15.63, 20.75, 25.59, 4.9],
  [4.33, 13.58, 19.98, 26.9, 6.81],
  [6.5, 12, 19, 27.6, 8.05],
  [8.67, 10.76, 17.9, 27.96, 8.97],
  [17.33, 7.28, 14.17, 28.15, 10.94],
  [26, 5.2, 11.5, 27.56, 11.46],
  [34.67, 3.81, 9.45, 26.5, 11.2],
  [43.33, 2.78, 7.81, 25.1, 10.66],
  [52, 1.98, 6.31, 23.32, 9.88],
  [60.67, 1.24, 4.63, 21.2, 7.2],
  [69.33, 0.61, 2.61, 19.0, 4.28],
  [78, 0, 0.04, 16.91, 0.09],
];
export const FLOAT = {
  y: 200.3,
  length: 78,
  xBow: 119,
  /** float reference line is pitched bow-down by this much so the keel runs level */
  pitchDeg: 5,
  /** height of the float reference line at the bow above HRL. Both side views
   *  put the float keel at about -11 and the deck at about +10. */
  zRef: -18,
  /** tandem struts (x) and the stations of the plain float formers */
  strutX: [146, 171],
  formerStations: [9, 18, 36, 44, 61, 69],
  /** ribs that take the tops of the diagonal braces (wires on the aircraft) */
  braceRibs: [165, 235],
};
const fl = (col: number) => tab(FLOAT_TABLE.map((r) => [r[0], r[col]]));
export const floatKeel = fl(1);
export const floatChine = fl(2);
export const floatDeck = fl(3);
export const floatHalf = fl(4);

/** Float half section in float coords (y, h) from keel to deck centre. */
export function floatHalfSection(s: number, n = 14): Pt[] {
  const k = floatKeel(s),
    c = floatChine(s),
    d = floatDeck(s),
    w = Math.max(floatHalf(s), 0.05);
  const pts: Pt[] = [
    [0, k],
    [w, c],
  ];
  // sides rise to the deck, which is a half-ellipse of half-breadth w
  const r = Math.min(w, d - c);
  if (d - r - c > 0.05) pts.push([w, d - r]);
  for (let i = 1; i <= n; i++) {
    const phi = (i / n) * (Math.PI / 2);
    pts.push([w * Math.cos(phi), d - r + r * Math.sin(phi)]);
  }
  pts[pts.length - 1][0] = 0;
  return pts;
}

/** Float coords (s along, h up) -> aircraft (x, z). */
export function floatToAircraft(s: number, h: number): Pt {
  const a = (FLOAT.pitchDeg * Math.PI) / 180;
  // rotate about the bow reference point so the stern rises
  return [FLOAT.xBow + s, FLOAT.zRef + h + s * Math.sin(a)];
}

// ------------------------------------------------------------------ propeller

export const PROP = {
  dia: 102,
  blades: 2,
  hubR: 5.2,
  /** radius fraction, chord / R, pitch angle (deg), thickness / chord */
  stations: [
    [0.1, 0.09, 62, 0.9],
    [0.2, 0.105, 52, 0.42],
    [0.3, 0.135, 42, 0.2],
    [0.45, 0.16, 32, 0.13],
    [0.6, 0.155, 25, 0.1],
    [0.75, 0.135, 20, 0.085],
    [0.9, 0.1, 16.5, 0.075],
    [0.97, 0.065, 15, 0.07],
    [1.0, 0.012, 14.5, 0.07],
  ],
};
