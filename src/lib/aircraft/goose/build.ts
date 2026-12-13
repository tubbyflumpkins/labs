/**
 * The plywood Goose: every flat part, placed in 3D, with its joints cut.
 *
 * All parts are planar and all joints are halved (egg-crate) slots, tongues in
 * notches, or through tenons, generated from where the parts cross in the
 * assembled model. Only the starboard copy of each handed part is built; its
 * port twin is the same piece flipped over (`mirror`).
 *
 * World axes (model inches): x aft from the bow, y to starboard, z up from the
 * hull reference line.
 */
import {
  Path,
  Pt,
  Shape,
  bbox,
  catmullRom,
  circle,
  dedupe,
  difference,
  intersection,
  largest,
  monotoneCubic,
  offsetShape,
  orientedRect,
  rect,
  roundConvexCorners,
  roundRect,
  shapeArea,
  shapeCutLength,
  signedArea,
  stadium,
  unionShapes,
} from '../kernel/geom2d';
import { nacaThickness } from '../kernel/airfoil';
import { JointOptions, Part, finalizePart, halfLap, makePart, throughMortise } from '../kernel/part';
import { Frame, V3, dot3, mul3, norm3, sub3 } from '../kernel/vec3';
import { lighten } from '../kernel/lighten';
import { strokeText } from '../kernel/font';
import * as L from './lines';
import { GooseParams } from './params';

const RAD = Math.PI / 180;
const X: V3 = [1, 0, 0],
  Y: V3 = [0, 1, 0],
  Z: V3 = [0, 0, 1];
const ccw = (p: Path): Path => (signedArea(p) < 0 ? p.slice().reverse() : p);
const pad3 = (n: number) => String(Math.round(n)).padStart(3, '0');
/** plane x = const, part coords (y, z) */
const frameX = (x: number): Frame => ({ o: [x, 0, 0], u: Y, v: Z });
/** plane y = const, part coords (x, z) */
const frameY = (y: number): Frame => ({ o: [0, y, 0], u: X, v: Z });
/** plane z = const, part coords (x, y) */
const frameZ = (z: number): Frame => ({ o: [0, 0, z], u: X, v: Y });
const mirrorV = (v: V3): V3 => [v[0], -v[1], v[2]];
const mirrorFrame = (f: Frame): Frame => ({ o: mirrorV(f.o), u: mirrorV(f.u), v: mirrorV(f.v) });

export interface CutPart {
  /** id engraved on the piece */
  id: string;
  /** the Part it belongs to */
  partId: string;
  name: string;
  group: string;
  shape: Shape;
  label?: Part['label'];
  marks: Path[];
  qty: number;
  thickness: number;
}

export interface GooseModel {
  params: GooseParams;
  parts: Part[];
  cutParts: CutPart[];
  /** model dimensions (in) */
  dims: { span: number; length: number; height: number; beam: number; propDia: number; cowlDia: number };
  stats: { uniqueParts: number; pieces: number; area: number; weightLb: number; cutLength: number; joints: number };
  /** stations of the hull frames (full-size inches) */
  stations: number[];
  warnings: string[];
  /** geometry the printed parts are generated from (model inches) */
  cowl: { rOuter: number; rInner: number; length: number; lipR: number; wall: number };
  hang: { name: string; at: V3 }[];
}

/** Dog-boned rectangular mortise, centred on c, sides a (along u) by b. */
function mortise(c: Pt, a: number, b: number, bit: number): Path[] {
  const out: Path[] = [rect(c[0] - a / 2, c[1] - b / 2, c[0] + a / 2, c[1] + b / 2)];
  if (bit > 0) {
    const r = bit / 2,
      q = r / Math.SQRT2;
    for (const sx of [1, -1])
      for (const sy of [1, -1]) out.push(circle([c[0] + sx * (a / 2 - q), c[1] + sy * (b / 2 - q)], r * 1.02, 0.0008));
  }
  return out;
}

export function buildGoose(p: GooseParams): GooseModel {
  const k = 1 / p.scale;
  const t = p.t;
  const J: JointOptions = { kSlot: p.kSlot, bit: p.bit };
  const parts: Part[] = [];
  const warnings: string[] = [];
  const add = (q: Part): Part => {
    parts.push(q);
    return q;
  };
  const S = (pts: Pt[]): Path => pts.map(([a, b]) => [a * k, b * k]);
  const one = (shapes: Shape[], what: string): Shape => {
    const s = largest(shapes);
    if (!s) throw new Error(`empty shape: ${what}`);
    return s;
  };

  /** Joint between a centreline part and a handed part: cut the centre part
   *  for both the starboard part and its mirrored twin. */
  const lapBoth = (center: Part, side: Part, o: JointOptions, fn: typeof halfLap = halfLap) => {
    const r = fn(center, side, o);
    const ghost: Part = { ...side, frame: mirrorFrame(side.frame), cutters: [], joints: [], holes: [] };
    fn(center, ghost, {
      ...o,
      dir: o.dir ? mirrorV(o.dir) : undefined,
      where: o.where ? (q: V3) => o.where!(mirrorV(q)) : undefined,
    });
    // the centre part now lists the mate twice, which is right: two joints
    return r;
  };

  // =================================================================== HULL
  const between = (a: number, b: number): number[] => {
    const n = Math.max(1, Math.round((b - a) / p.framePitch));
    return Array.from({ length: n + 1 }, (_, i) => a + ((b - a) * i) / n);
  };
  // Frames skip the windshield (89 to 112), the main spar (177.5) and the inboard
  // end of the hinge spar (232), and stand clear of the step and the sternpost so
  // their slots do not land on the keel's two knees.
  const xStepFrame = L.X_STEP - 5,
    xPostFrame = L.X_STERNPOST - 5;
  const stations = [...between(16, 88), ...between(112, 166), xStepFrame, ...between(196, 226), ...between(240, xPostFrame), ...between(335, 426)];
  const nearest = (x: number) => stations.reduce((a, b) => (Math.abs(b - x) < Math.abs(a - x) ? b : a));
  const bulkheadAt = new Set([40, 128, 252, xPostFrame].map(nearest));

  const formers: Part[] = stations.map((x) => {
    const outer = ccw(S(L.hullSection(x, 30)));
    const sh: Shape = { outer, holes: [] };
    const st = L.hullStation(x);
    const zFloor = st.zKeel * k + p.floorDepth;
    const openings: Path[] = [];
    const isBulkhead = bulkheadAt.has(x);
    if (!isBulkhead) {
      const inner = intersection(offsetShape(sh, -p.ringWall), [rect(-1e3, zFloor, 1e3, 1e3)]);
      for (const s of inner) {
        const r = roundConvexCorners(s, 0.3);
        if (shapeArea(r) > 1.0) openings.push(r.outer);
      }
    } else {
      // watertight bulkhead with a doorway
      const top = st.zTop * k - 1.5,
        bot = zFloor + 0.25,
        w = Math.min(st.yMax * k * 0.42, 1.3);
      if (top - bot > 1.6 && w > 0.5) openings.push(roundRect(-w, bot, w, top, Math.min(w * 0.85, 0.9)));
    }
    const q = makePart(
      'F' + pad3(x),
      `Hull ${isBulkhead ? 'bulkhead' : 'frame'}, station ${x.toFixed(1)}`,
      'hull',
      t,
      one(difference(sh, openings), 'former'),
      frameX(x * k),
    );
    q.note = isBulkhead ? 'bulkhead' : 'frame';
    return add(q);
  });

  // ---- keel and spine: the hull side profile as a ring, split top and bottom
  const xsH = L.profileStations(0, L.X_RUDDER_POST);
  if (xsH[xsH.length - 1] < L.X_RUDDER_POST - 1e-6) xsH.push(L.X_RUDDER_POST);
  const Hs: Shape = {
    outer: ccw(
      dedupe([
        ...xsH.map((x) => [x * k, L.hullBottom(x) * k] as Pt),
        ...xsH
          .slice()
          .reverse()
          .map((x) => [x * k, L.hullTop(x) * k] as Pt),
      ]),
    ),
    holes: [],
  };
  // top edge of the keel: a constant depth above the bottom, ramping up ahead of
  // the step and the sternpost so the keel carries through both as a knee
  const keelTop = (x: number): number => {
    let z = L.hullBottom(x) * k + p.keelDepth;
    for (const xs of [L.X_STEP, L.X_STERNPOST])
      if (x < xs && x > xs - 14) z += (L.hullBottom(xs + 0.01) * k + p.keelDepth - z) * Math.min(1, (x - (xs - 14)) / 6);
    return z;
  };
  const raised: Path = [
    ...xsH.map((x) => [x * k, keelTop(x)] as Pt),
    [L.X_RUDDER_POST * k + 5, 500],
    [-5, 500],
  ];
  const cabin = intersection(offsetShape(Hs, -p.spineDepth), [raised])
    .map((s) => roundConvexCorners(s, 0.35))
    .filter((s) => shapeArea(s) > 0.5);
  // fin + rudder, closed along a line just inside the top of the hull
  const finCurve = catmullRom(L.FIN_OUTLINE, 6);
  finCurve[finCurve.length - 1] = [L.X_RUDDER_POST, L.hullBottom(L.X_RUDDER_POST)];
  const finPoly: Path = S([
    ...finCurve,
    [L.X_RUDDER_POST - 0.6, L.hullTop(L.X_RUDDER_POST) - 2.5],
    ...L.profileStations(340, L.X_RUDDER_POST - 1)
      .reverse()
      .map((x) => [x, L.hullTop(x) - 2.5] as Pt),
  ]);
  const ringAll = unionShapes(
    difference(
      Hs,
      cabin.map((c) => c.outer),
    ),
    [ccw(finPoly)],
  );
  const zMid = (x: number) => (L.hullTop(x) + L.hullBottom(x)) / 2;
  const xb1 = 9,
    xb2 = 13.5,
    zLedge = L.hullTop(11) - p.spineDepth / k / 2;
  const xTailStep = L.X_RUDDER_POST + 5.5;
  const spineMask: Path = S([
    [xb1, 600],
    [xb1, zLedge],
    [xb2, zLedge],
    ...L.profileStations(xb2, L.X_RUDDER_POST).map((x) => [x, zMid(x)] as Pt),
    [xTailStep, zMid(L.X_RUDDER_POST)],
    [xTailStep, -600],
    [900, -600],
    [900, 600],
  ]);
  const centreAirfoil = ccw(S(L.wingSection(0, 80)));
  const spine = add(
    makePart(
      'SPINE',
      'Top spine, centre wing rib, fin and rudder',
      'hull',
      t,
      one(unionShapes([one(intersection(ringAll, [spineMask]), 'spine')], [centreAirfoil]), 'spine+rib'),
      frameY(0),
    ),
  );
  const keel = add(makePart('KEEL', 'Keel with stem, step and sternpost', 'hull', t, one(difference(ringAll, [ccw(spineMask)]), 'keel'), frameY(0)));

  for (const f of formers) {
    halfLap(f, keel, { ...J, aFrom: '-', dir: Z });
    halfLap(f, spine, { ...J, aFrom: '+', dir: Z });
  }

  // ---- longerons: strips lying in planes that follow the chine, waist and cabin top
  const longeron = (id: string, name: string, zAt: (x: number) => number, x0: number, x1: number, secX?: (x: number) => number): Part | null => {
    const th = Math.atan2(zAt(x1) - zAt(x0), x1 - x0);
    const fr: Frame = { o: [x0 * k, 0, zAt(x0) * k], u: [Math.cos(th), 0, Math.sin(th)], v: Y };
    const yMin = t / 2 + 0.02;
    const out: Pt[] = [],
      inn: Pt[] = [];
    const n = Math.ceil((x1 - x0) / 2);
    for (let i = 0; i <= n; i++) {
      const x = x0 + ((x1 - x0) * i) / n;
      const yo = L.hullHalfBreadthAt(secX ? secX(x) : x, zAt(x)) * k;
      if (yo < yMin + 0.3) continue;
      const a = ((x - x0) * k) / Math.cos(th);
      out.push([a, yo]);
      inn.push([a, Math.max(yo - p.longeronW, yMin)]);
    }
    if (out.length < 3) return null;
    const sh = roundConvexCorners({ outer: ccw([...out, ...inn.reverse()]), holes: [] }, 0.08);
    const q = makePart(id, name, 'hull', t, sh, fr);
    q.mirror = true;
    return add(q);
  };
  const xFirst = stations[0],
    xLast = stations[stations.length - 1];
  const endPad = (t / 2 + 0.02) / k; // a longeron ends flush with the far face of its last frame
  const zWaist = (x: number) => ((x - 20) * 32) / 412;
  const zChineAft = (x: number) => -27.5 + ((x - 185) * (20.6 / 139));
  const xUpper0 = stations.find((x) => x > 112)!,
    xUpper1 = stations.filter((x) => x < 373).pop()!;
  const longerons = [
    longeron('L1', 'Forebody chine longeron', () => -32.5, 11, xStepFrame + endPad),
    longeron('L2', 'Afterbody chine longeron', zChineAft, xStepFrame - endPad, xPostFrame + endPad),
    longeron('L3', 'Waist longeron', zWaist, xFirst - endPad - 1.5, xLast + endPad),
    longeron('L4', 'Cabin top longeron', () => 38, xUpper0 - endPad, xUpper1 + endPad),
  ].filter((q): q is Part => !!q);
  for (const lg of longerons) for (const f of formers) lapBoth(f, lg, { ...J, aFrom: '+', dir: Y });

  // =================================================================== WING
  const W = L.WING;
  const inc = W.incidenceDeg * RAD;
  const uC: V3 = [Math.cos(inc), 0, -Math.sin(inc)];
  let vC: V3 = norm3([W.leSlope, 1, Math.tan(W.dihedralDeg * RAD)]);
  vC = norm3(sub3(vC, mul3(uC, dot3(vC, uC))));
  /** the chord plane of the starboard wing; part coords (chordwise, spanwise) */
  const frameC: Frame = { o: [W.xLE0 * k, 0, W.zLE0 * k], u: uC, v: vC };
  const toC = (x: number, y: number): Pt => {
    const b = (y * k) / vC[1];
    return [((x - W.xLE0) * k - b * vC[0]) / uC[0], b];
  };
  const yRoot = 30 - p.ringWall / k / 2;
  const ribYs = [yRoot, ...L.WING_RIB_Y];
  const teWidth = (y: number) => Math.max(0.8, Math.min(1.4, 0.07 * L.wingChord(y) * k));

  const nacelleProfile = (dy: number, xStart: number): Path | null => {
    const top: Pt[] = [],
      bot: Pt[] = [];
    const yy = L.NACELLE.y + dy;
    for (let x = xStart; x <= L.NACELLE_X_END_TOP; x += 1) {
      const nz = L.nacelleZ(x, dy);
      if (!nz) break;
      let zt = nz.top,
        zb = nz.bottom;
      const xle = L.wingLE(yy);
      const zChord = L.wingZLE(yy) - (x - xle) * Math.tan(inc);
      if (x > xle + 4) zb = Math.min(zb, zChord);
      if (x > L.NACELLE_X_END_BOTTOM - 2) zb = Math.max(zb, zChord - 1);
      if (x < L.NACELLE.xFirewall - 0.7) {
        // ahead of the firewall the plates must clear the inside of the cowl
        const lim = 19 * Math.sqrt(Math.max(0, 1 - (dy / 23) ** 2));
        zt = Math.min(zt, L.NACELLE.z + lim);
        zb = Math.max(zb, L.NACELLE.z - lim);
      }
      if (zt - zb < 1) continue;
      top.push([x, zt]);
      bot.push([x, zb]);
    }
    if (top.length < 3) return null;
    return ccw(S([...top, ...bot.reverse()]));
  };

  const floatProfile = (): Path => {
    const deck: Pt[] = [],
      keelPts: Pt[] = [];
    for (let s = 0; s <= L.FLOAT.length + 1e-6; s += 1) {
      deck.push(L.floatToAircraft(s, L.floatDeck(s)));
      keelPts.push(L.floatToAircraft(s, L.floatKeel(s)));
    }
    return ccw(S(dedupe([...keelPts, ...deck.reverse()])));
  };
  const floatDeckZ = (x: number) => L.floatToAircraft(x - L.FLOAT.xBow, L.floatDeck(x - L.FLOAT.xBow))[1];

  const tongueH = 0.76; // model: height of the propeller tongue
  const nProp = Math.max(3, Math.round(p.propLayers));
  const ribs = new Map<number, Part>();
  for (const y of ribYs) {
    const sec = ccw(S(L.wingSection(y, 80)));
    const c = L.wingChord(y) * k;
    const le: Pt = [L.wingLE(y) * k, L.wingZLE(y) * k];
    const ux: Pt = [Math.cos(inc), -Math.sin(inc)],
      nz: Pt = [Math.sin(inc), Math.cos(inc)];
    const along = (s: number, h = 0): Pt => [le[0] + s * ux[0] + h * nz[0], le[1] + s * ux[1] + h * nz[1]];
    const s1 = c - teWidth(y);
    // the tail of the rib becomes a tongue that lies in the trailing edge strip
    const tailCut: Path = [along(s1, -20), along(c + 5, -20), along(c + 5, 20), along(s1, 20)];
    let sh = one(difference({ outer: sec, holes: [] }, [tailCut]), 'rib');
    const extra: Path[] = [orientedRect(along(s1 - 0.4), along(c - 0.35), t)];
    let name = `Wing rib, station ${y.toFixed(1)}`;
    let id = 'R' + pad3(y);
    if (y === yRoot) {
      // saddle: the root rib reaches down inside the cabin wall and slots onto the frames
      extra.push(roundRect(136 * k, 41 * k, 244 * k, 50.5 * k, 0.4));
      name = 'Wing root rib and hull saddle';
    }
    const dyN = y - L.NACELLE.y;
    if (Math.abs(dyN) < 13) {
      const prof = nacelleProfile(dyN, dyN === 0 ? L.NACELLE.xFirewall - 1.5 : L.NACELLE.xFirewall - 4.5);
      if (prof) extra.push(prof);
      name = dyN === 0 ? 'Nacelle keel, engine bearer and wing rib' : `Nacelle side plate and wing rib, station ${y}`;
      if (dyN === 0) {
        const zt = L.NACELLE.z * k;
        const xTongue0 = L.NACELLE.xProp * k - (nProp * t) / 2 - 0.03;
        const xShoulder = L.NACELLE.xProp * k + (nProp * t) / 2;
        extra.push(rect(xShoulder, zt - 1.1, L.NACELLE.xFirewall * k, zt + 1.1));
        extra.push(rect(xTongue0, zt - tongueH / 2, xShoulder + 0.2, zt + tongueH / 2));
        id = 'NK';
      }
    }
    if (Math.abs(y - L.FLOAT.y) < 0.01) {
      extra.push(floatProfile());
      const zl = (x: number) => (L.wingSurfaces(x, y)?.lower ?? 50) * k;
      const [xa, xb] = L.FLOAT.strutX;
      for (const xs of [xa, xb]) extra.push(rect(xs * k - 0.34, floatDeckZ(xs) * k - 0.4, xs * k + 0.34, zl(xs) + 0.4));
      extra.push(stadium([xa * k, floatDeckZ(xa) * k], [xb * k, zl(xb)], 0.15));
      extra.push(stadium([xb * k, floatDeckZ(xb) * k], [xa * k, zl(xa)], 0.15));
      name = 'Float pylon: wing rib, struts and float keel';
    }
    sh = one(unionShapes([sh], extra.map(ccw)), 'rib+');
    const q = add(makePart(id, name, 'wing', t, sh, frameY(y * k)));
    q.mirror = true;
    if (id === 'NK') q.group = 'nacelle';
    ribs.set(y, q);
  }
  const rootRib = ribs.get(yRoot)!;

  // ---- spars. The main spar is straight and square to the centreline so it
  // can run tip to tip; the front web and hinge spar follow their chord lines.
  const sparShape = (pts: { a: number; x: number; y: number }[]): Shape => {
    const top: Pt[] = [],
      bot: Pt[] = [];
    for (const q of pts) {
      const s = L.wingSurfaces(q.x, q.y);
      if (!s) continue;
      top.push([q.a, s.upper * k]);
      bot.push([q.a, s.lower * k]);
    }
    return { outer: ccw([...bot, ...top.reverse()]), holes: [] };
  };
  const yMainEnd = 275;
  const mainPts: { a: number; x: number; y: number }[] = [];
  for (let y = -yMainEnd; y <= yMainEnd + 1e-6; y += 2.5) mainPts.push({ a: y * k, x: W.xMainSpar, y: Math.abs(y) });
  const mainSpar = add(makePart('MS', 'Main spar (two plies glued)', 'wing', 2 * t, sparShape(mainPts), frameX(W.xMainSpar * k)));
  {
    // butt joints of the two plies, staggered either side of the centreline and
    // placed midway between two ribs
    const half = yMainEnd * k,
      usable = p.sheetL - 2 * p.sheetMargin - 0.5;
    if (2 * half > usable) {
      const want = Math.min(usable - half - 0.5, half * 0.4) / k;
      const mids = ribYs.slice(0, -1).map((y, i) => (y + ribYs[i + 1]) / 2);
      const cut = mids.reduce((a, b) => (Math.abs(b - want) < Math.abs(a - want) && b <= want ? b : a), mids[0]) * k;
      mainSpar.laminate = { plies: 2, cuts: [[cut], [-cut]] };
      if (half + cut > usable) warnings.push('Main spar ply is longer than the sheet: reduce scale or use a longer sheet.');
    } else mainSpar.laminate = { plies: 2, cuts: [[], []] };
  }
  const sweptSpar = (id: string, name: string, frac: number, y0: number, y1: number): Part => {
    const xOf = (y: number) => L.wingFracX(y, frac);
    const dir = norm3([xOf(y1) - xOf(y0), y1 - y0, 0]);
    const fr: Frame = { o: [xOf(y0) * k, y0 * k, 0], u: dir, v: Z };
    const pts: { a: number; x: number; y: number }[] = [];
    const n = Math.ceil((y1 - y0) / 2.5);
    for (let i = 0; i <= n; i++) {
      const y = y0 + ((y1 - y0) * i) / n;
      pts.push({ a: ((y - y0) * k) / dir[1], x: xOf(y), y });
    }
    const q = add(makePart(id, name, 'wing', t, sparShape(pts), fr));
    q.mirror = true;
    return q;
  };
  // the front web stops where the rounded tip brings the leading edge strip too close
  const yFrontEnd =
    ribYs.filter((y) => (L.wingFracX(y, W.fracFront) - L.wingLE(y)) * k >= p.leW + 0.2).pop()! + (t / 2 + 0.35) / k;
  const frontWeb = sweptSpar('WF', 'Front web (11.6% chord)', W.fracFront, yRoot - 3, yFrontEnd);
  const hingeSpar = sweptSpar('WH', 'Flap and aileron hinge spar (81.6% chord)', W.fracHinge, yRoot - 3, 271 + (t / 2 + 0.35) / k);

  for (const r of ribs.values()) {
    lapBoth(mainSpar, r, { ...J, aFrom: '+', dir: Z });
    halfLap(frontWeb, r, { ...J, aFrom: '+', dir: Z });
    halfLap(hingeSpar, r, { ...J, aFrom: '+', dir: Z });
  }
  halfLap(mainSpar, spine, { ...J, aFrom: '-', dir: Z });
  for (const f of formers) lapBoth(f, rootRib, { ...J, aFrom: '+', dir: Z });

  // ---- leading edge, tip bow and trailing edge: strips lying in the chord plane
  const ySide = (y: number, sgn: number) => y + (sgn * (t / 2 + 0.012)) / k;
  const [nacIn, nacOut] = L.NACELLE.sideRibs;
  const stripC = (ya: number, yb: number, outer: (y: number) => number, inner: (y: number) => number): Shape => {
    const o: Pt[] = [],
      i: Pt[] = [];
    const n = Math.ceil((yb - ya) / 3);
    for (let j = 0; j <= n; j++) {
      const y = ya + ((yb - ya) * j) / n;
      o.push(toC(outer(y), y));
      i.push(toC(inner(y), y));
    }
    return { outer: ccw([...o, ...i.reverse()]), holes: [] };
  };
  const le1 = add(
    makePart(
      'LE1',
      'Leading edge, root to nacelle',
      'wing',
      t,
      stripC(yRoot - 3, ySide(nacIn, -1), L.wingLE, (y) => L.wingLE(y) + p.leW / k),
      frameC,
    ),
  );
  le1.mirror = true;
  // outer leading edge runs on round the tip (a J): planform minus its inset
  const yJ0 = ySide(nacOut, 1);
  const ySplit = 271 + (t / 2 + 0.5) / k;
  const tipYs: number[] = [];
  for (let y = yJ0 - 6; y < 250; y += 3) tipYs.push(y);
  for (let y = 250; y < 290; y += 1) tipYs.push(y);
  tipYs.push(290, 291, 292, 292.75, 293.5, 293.85, 294);
  const planform: Shape = {
    outer: ccw(
      dedupe([
        ...tipYs.map((y) => toC(L.wingLE(y), y)),
        ...tipYs
          .slice(0, -1)
          .reverse()
          .map((y) => toC(L.wingTE(y), y)),
      ]),
    ),
    holes: [],
  };
  const bJ0 = toC(0, yJ0)[1],
    bSplit = toC(0, ySplit)[1];
  const aMid = toC(W.xMainSpar, 200)[0];
  let jShape = one(
    difference(
      intersection(
        difference(
          planform,
          offsetShape(planform, -p.leW).map((s) => s.outer),
        ),
        [rect(-100, bJ0, 100, 500)],
      ),
      [rect(aMid, -100, 100, bSplit)],
    ),
    'tip bow',
  );
  // trailing edge strip, with a dovetail key into the tip bow
  const teShape0 = stripC(yRoot - 3, ySplit, L.wingTE, (y) => L.wingTE(y) - teWidth(y) / k);
  const aKey = (toC(L.wingTE(ySplit), ySplit)[0] + toC(L.wingTE(ySplit) - teWidth(ySplit) / k, ySplit)[0]) / 2;
  const key: Path = [
    [aKey - 0.12, bSplit - 0.1],
    [aKey + 0.12, bSplit - 0.1],
    [aKey + 0.21, bSplit + 0.3],
    [aKey - 0.21, bSplit + 0.3],
  ];
  const teShape = one(unionShapes([teShape0], [key]), 'te');
  jShape = one(
    difference(
      jShape,
      offsetShape({ outer: ccw(key), holes: [] }, p.kSlot / 2).map((s) => s.outer),
    ),
    'tip bow key',
  );
  const le2 = add(makePart('LE2', 'Leading edge, nacelle to tip, and tip bow', 'wing', t, jShape, frameC));
  le2.mirror = true;
  const te = add(makePart('TE', 'Trailing edge strip', 'wing', t, teShape, frameC));
  te.mirror = true;
  le2.joints.push({ mate: 'TE', kind: 'mortise', a: [aKey, bSplit], b: [aKey, bSplit + 0.3], width: 0.42, depth: 0.3 });
  te.joints.push({ mate: 'LE2', kind: 'tenon', a: [aKey, bSplit], b: [aKey, bSplit + 0.3], width: 0.42, depth: 0.3 });
  for (const [y, r] of ribs) {
    if (y < nacIn - 1) halfLap(le1, r, { ...J, aFrom: '+', dir: X });
    if (y > nacOut + 1) halfLap(le2, r, { ...J, aFrom: '+', dir: X });
    halfLap(te, r, { ...J, ratio: 1, aFrom: '-', dir: X });
  }

  // =================================================================== NACELLES
  const N = L.NACELLE;
  const cowlWall = 0.1;
  const cowlRo = N.cowlR * k,
    cowlRi = cowlRo - cowlWall;
  const nc: Pt = [N.y * k, N.z * k];
  const nacelleSection = (x: number): Path => {
    const w = L.nacelleHalfWidth(x) * k,
      zt = L.nacelleTop(x) * k,
      zb = L.nacelleBottom(Math.min(x, 168)) * k;
    const zc = (zt + zb) / 2;
    const pts: Pt[] = [];
    for (let i = 0; i < 72; i++) {
      const a = (i / 72) * 2 * Math.PI;
      pts.push([nc[0] + w * Math.cos(a), zc + ((zt - zb) / 2) * Math.sin(a)]);
    }
    return pts;
  };
  const firewall = add(makePart('NF', 'Firewall: cowl seat', 'nacelle', t, { outer: circle(nc, cowlRi - 0.01, 0.001), holes: [] }, frameX(N.xFirewall * k)));
  const nac2 = add(makePart('N2', 'Nacelle former, station 122', 'nacelle', t, { outer: nacelleSection(122), holes: [] }, frameX(122 * k)));
  const nac3 = add(makePart('N3', 'Nacelle former, station 158', 'nacelle', t, { outer: nacelleSection(158), holes: [] }, frameX(158 * k)));
  // nine-cylinder radial, as a silhouette
  const engineShape = (): Shape => {
    const paths: Path[] = [circle(nc, 9 * k, 0.001)];
    for (let i = 0; i < 9; i++) {
      const a = (i * 40 * Math.PI) / 180;
      const d: Pt = [Math.sin(a), Math.cos(a)];
      const at = (r: number): Pt => [nc[0] + d[0] * r * k, nc[1] + d[1] * r * k];
      paths.push(stadium(at(6), at(18.4), 3.1 * k));
      paths.push(stadium(at(17.5), at(N.engineR - 3.6), 3.6 * k));
    }
    return one(unionShapes([], paths), 'engine');
  };
  const engine = add(makePart('NE', 'Engine: R-985 silhouette, carries the cowl', 'nacelle', t, engineShape(), frameX(N.xEngine * k)));
  for (const q of [firewall, nac2, nac3, engine]) q.mirror = true;
  const nk = ribs.get(N.y)!;
  const nacPlates = [ribs.get(nacIn)!, nk, ribs.get(nacOut)!];
  for (const f of [firewall, nac2, nac3])
    for (const pl of nacPlates) halfLap(f, pl, { ...J, aFrom: '-', dir: Z, ratio: f === firewall && pl === nk ? 0.62 : 0.5 });
  halfLap(engine, nk, { ...J, aFrom: '-', dir: Z });

  // ---- propellers: slices of a twisted blade, one per ply, stacked on the tongue
  {
    const R = (L.PROP.dia / 2) * k;
    const st = L.PROP.stations;
    const fr = st.map((s) => s[0]);
    const chordF = monotoneCubic(fr, st.map((s) => s[1]));
    const betaF = monotoneCubic(fr, st.map((s) => s[2]));
    const tcF = monotoneCubic(fr, st.map((s) => s[3]));
    const phi = p.propAngle * RAD;
    const er: Pt = [Math.sin(phi), Math.cos(phi)],
      es: Pt = [Math.cos(phi), -Math.sin(phi)];
    const total = nProp * t;
    const hub = circle(nc, L.PROP.hubR * k, 0.001);
    for (let j = 0; j < nProp; j++) {
      const lo = -total / 2 + j * t,
        hi = lo + t;
      const left: Pt[] = [],
        right: Pt[] = [];
      const runs: Path[] = [];
      const flush = () => {
        if (left.length >= 2) runs.push([...left, ...right.slice().reverse()]);
        left.length = 0;
        right.length = 0;
      };
      const nr = 140;
      for (let i = 0; i <= nr; i++) {
        const f = 0.08 + (0.92 * i) / nr;
        const c = chordF(f) * R,
          beta = betaF(f) * RAD,
          tc = tcF(f);
        // section polygon in (tangential s, axial q)
        let smin = Infinity,
          smax = -Infinity;
        const m = 48;
        const sec: Pt[] = [];
        for (let q = 0; q < 2 * m; q++) {
          const u = q < m ? q / m : 2 - q / m;
          const w = (q < m ? 1 : -1) * nacaThickness(u, tc) * c;
          const uu = (u - 0.42) * c;
          sec.push([uu * Math.cos(beta) - w * Math.sin(beta), uu * Math.sin(beta) + w * Math.cos(beta)]);
        }
        for (let q = 0; q < sec.length; q++) {
          const a = sec[q],
            b = sec[(q + 1) % sec.length];
          if (a[1] >= lo && a[1] <= hi) {
            smin = Math.min(smin, a[0]);
            smax = Math.max(smax, a[0]);
          }
          for (const lim of [lo, hi])
            if (a[1] < lim !== b[1] < lim) {
              const sx = a[0] + ((lim - a[1]) / (b[1] - a[1])) * (b[0] - a[0]);
              smin = Math.min(smin, sx);
              smax = Math.max(smax, sx);
            }
        }
        if (smax - smin < 0.04) {
          flush();
          continue;
        }
        const r = f * R;
        left.push([r, smin]);
        right.push([r, smax]);
      }
      flush();
      const blades: Path[] = [];
      for (const run of runs)
        for (const sg of [1, -1])
          blades.push(ccw(run.map(([r, s]) => [nc[0] + sg * (r * er[0] + s * es[0]), nc[1] + sg * (r * er[1] + s * es[1])] as Pt)));
      const sh = one(unionShapes([], [hub, ...blades]), 'prop layer');
      const xj = N.xProp * k + lo + t / 2;
      const q = add(makePart(`P${j + 1}`, `Propeller layer ${j + 1} of ${nProp} (front to back)`, 'prop', t, sh, frameX(xj)));
      q.mirror = true;
      q.cutters.push(...mortise(nc, t + p.kSlot, tongueH + p.kSlot, p.bit));
      q.joints.push({ mate: 'NK', kind: 'mortise', a: [nc[0], nc[1] - tongueH / 2], b: [nc[0], nc[1] + tongueH / 2], width: t + p.kSlot, depth: tongueH });
      nk.joints.push({ mate: q.id, kind: 'tenon', a: [xj, nc[1] - tongueH / 2], b: [xj, nc[1] + tongueH / 2], width: t, depth: tongueH });
    }
  }

  // =================================================================== FLOATS
  {
    const F = L.FLOAT;
    const pylon = ribs.get(F.y)!;
    const a = F.pitchDeg * RAD;
    const section = (s: number): Path => {
      const half = L.floatHalfSection(s);
      const z0 = F.zRef + s * Math.sin(a);
      const pts: Pt[] = [
        ...half.map(([y, h]) => [F.y + y, z0 + h] as Pt),
        ...half
          .slice(1, -1)
          .reverse()
          .map(([y, h]) => [F.y - y, z0 + h] as Pt),
      ];
      return ccw(S(pts));
    };
    const braceS = F.strutX[1] - F.xBow;
    for (const s of [...F.formerStations, F.strutX[0] - F.xBow].sort((m, n) => m - n)) {
      const q = add(makePart('FL' + String(Math.round(s)).padStart(2, '0'), `Float former, ${s.toFixed(0)} in from the float bow`, 'float', t, { outer: section(s), holes: [] }, frameX((F.xBow + s) * k)));
      q.mirror = true;
      halfLap(pylon, q, { ...J, aFrom: '-', dir: Z });
    }
    // brace bulkhead at the rear strut: float former plus two legs up to the wing ribs
    const xB = F.strutX[1];
    const zDeck = floatDeckZ(xB);
    const legs: Path[] = [];
    for (const yr of F.braceRibs) {
      const sgn = yr < F.y ? -1 : 1;
      const zl = L.wingSurfaces(xB, yr)!.lower;
      legs.push(stadium([(F.y + sgn * 4.6) * k, (zDeck - 3) * k], [yr * k, (zl + 1.4) * k], 0.2));
    }
    const fb = add(
      makePart('FB', 'Float brace bulkhead (stands in for the bracing wires)', 'float', t, one(unionShapes([{ outer: section(braceS), holes: [] }], legs), 'float brace'), frameX(xB * k)),
    );
    fb.mirror = true;
    halfLap(pylon, fb, { ...J, aFrom: '-', dir: Z });
    for (const yr of F.braceRibs) halfLap(fb, ribs.get(yr)!, { ...J, aFrom: '+', dir: Z });
  }

  // =================================================================== TAIL
  {
    const T = L.STAB;
    const zS = T.z * k;
    const wS = 0.7;
    const ribY = [6.4, ...L.STAB_RIB_Y.filter((y) => y <= 95)];
    const stabRibs: [number, Part][] = ribY.map((y) => {
      const x0 = L.stabLE(y) * k,
        c = (L.stabTE(y) - L.stabLE(y)) * k;
      const up: Pt[] = [],
        lo: Pt[] = [];
      const n = 50;
      for (let i = 0; i <= n; i++) {
        const u = wS / c + ((1 - (2 * wS) / c) * i) / n;
        const h = nacaThickness(u, T.tc) * c;
        up.push([x0 + u * c, zS + h]);
        lo.push([x0 + u * c, zS - h]);
      }
      const body: Shape = { outer: ccw([...lo, ...up.reverse()]), holes: [] };
      const sh = one(
        unionShapes([body], [rect(x0 + 0.3, zS - t / 2, x0 + wS + 0.3, zS + t / 2), rect(x0 + c - wS - 0.3, zS - t / 2, x0 + c - 0.3, zS + t / 2)]),
        'stab rib',
      );
      const q = add(makePart('T' + pad3(y), `Stabilizer rib, station ${y}`, 'tail', t, sh, frameY(y * k)));
      q.mirror = true;
      return [y, q];
    });
    const stabSpar = (id: string, name: string, x: number, yEnd: number): Part => {
      const top: Pt[] = [],
        bot: Pt[] = [];
      for (let y = -yEnd; y <= yEnd + 1e-6; y += yEnd / 40) {
        const ya = Math.abs(y);
        const c = L.stabTE(ya) - L.stabLE(ya);
        const h = Math.max(0.12, nacaThickness((x - L.stabLE(ya)) / c, T.tc) * c * k);
        top.push([y * k, zS + h]);
        bot.push([y * k, zS - h]);
      }
      return add(makePart(id, name, 'tail', t, { outer: ccw([...bot, ...top.reverse()]), holes: [] }, frameX(x * k)));
    };
    const pad = (t / 2 + 0.3) / k;
    const sparA = stabSpar('TA', 'Stabilizer spar', 418, 95 + pad);
    const sparB = stabSpar('TB', 'Elevator spar', 432, 95 + pad);
    for (const sp of [sparA, sparB]) {
      throughMortise(spine, sp, J);
      for (const [, r] of stabRibs) lapBoth(sp, r, { ...J, aFrom: '+', dir: Z });
    }
    // outline frame: leading edge, tip and trailing edge in one flat piece per side
    const ys: number[] = [];
    for (let y = -8; y < 90; y += 2) ys.push(y);
    for (let y = 90; y < 106; y += 0.5) ys.push(y);
    ys.push(106, 106.3, 106.5);
    const pf: Shape = {
      outer: ccw(
        dedupe([
          ...ys.map((y) => [L.stabLE(Math.abs(y)) * k, y * k] as Pt),
          ...ys
            .slice(0, -1)
            .reverse()
            .map((y) => [L.stabTE(Math.abs(y)) * k, y * k] as Pt),
        ]),
      ),
      holes: [],
    };
    const frameShape = one(
      intersection(
        difference(
          pf,
          offsetShape(pf, -wS).map((s) => s.outer),
        ),
        [rect(-1e3, t / 2 + 0.006, 1e3, 1e3)],
      ),
      'stab frame',
    );
    const tf = add(makePart('TF', 'Stabilizer and elevator outline', 'tail', t, frameShape, frameZ(zS)));
    tf.mirror = true;
    for (const [, r] of stabRibs) halfLap(tf, r, { ...J, ratio: 1 });

    // fin half ribs, tabbed into the fin plate from each side
    const finShape: Shape = { outer: ccw(finPoly), holes: [] };
    for (const zr of L.FIN_RIB_Z) {
      const xsCross: number[] = [];
      const o = finShape.outer;
      for (let i = 0; i < o.length; i++) {
        const a = o[i],
          b = o[(i + 1) % o.length];
        if (a[1] <= zr * k !== b[1] <= zr * k) xsCross.push(a[0] + ((zr * k - a[1]) / (b[1] - a[1])) * (b[0] - a[0]));
      }
      if (xsCross.length < 2) continue;
      const x0 = Math.min(...xsCross),
        c = Math.max(...xsCross) - x0;
      const hMax = nacaThickness(0.3, L.FIN_TC) * c;
      if (hMax - t / 2 < 0.3) continue;
      const pts: Pt[] = [];
      for (let i = 0; i <= 80; i++) {
        const u = i / 80;
        const h = nacaThickness(u, L.FIN_TC) * c;
        if (h > t / 2 + 0.03) pts.push([x0 + u * c, h]);
      }
      if (pts.length < 4) continue;
      const base: Path = [[pts[0][0], t / 2], ...pts, [pts[pts.length - 1][0], t / 2]];
      const tabs: Path[] = [];
      const tabL = 0.7;
      const q = makePart('V' + pad3(zr), `Fin half rib, ${zr} in above the hull reference line`, 'tail', t, { outer: ccw(base), holes: [] }, frameZ(zr * k));
      for (const u of [0.24, 0.62]) {
        const xc = x0 + u * c;
        tabs.push(rect(xc - tabL / 2, 0, xc + tabL / 2, t / 2 + 0.05));
        spine.cutters.push(...mortise([xc, zr * k], tabL + p.kSlot, t + p.kSlot, p.bit));
        spine.joints.push({ mate: q.id, kind: 'mortise', a: [xc - tabL / 2, zr * k], b: [xc + tabL / 2, zr * k], width: t + p.kSlot, depth: tabL });
        q.joints.push({ mate: 'SPINE', kind: 'tenon', a: [xc, 0], b: [xc, t / 2], width: tabL, depth: t / 2 });
      }
      q.base = one(unionShapes([q.base], tabs), 'fin rib');
      q.mirror = true;
      add(q);
    }
  }

  // =================================================================== HOLES + LABELS
  // The fin and rudder are one plate. Windows between the rib lines leave the
  // leading edge, ribs, rudder post and trailing edge standing as bands.
  {
    const finS: Shape = { outer: ccw(finPoly), holes: [] };
    const inner = offsetShape(finS, -0.5);
    const lines: [number, number][] = [[L.STAB.z * k, 0.8], ...L.FIN_RIB_Z.map((z) => [z * k, 0.36] as [number, number])];
    const zBase = 47.4 * k; // just above the top of the spine strip
    const zs = [zBase - 0.36, ...lines.map((l) => l[0]), 140 * k].sort((a, b) => a - b);
    const half = (z: number) => lines.find((l) => Math.abs(l[0] - z) < 1e-6)?.[1] ?? 0.36;
    const xPost = L.X_RUDDER_POST * k;
    const windows: Path[] = [];
    // [z0, z1, also ahead of the rudder post?]
    const bays: [number, number, boolean][] = [[12 * k, zBase - 0.9, false]];
    for (let i = 0; i + 1 < zs.length; i++) bays.push([zs[i] + half(zs[i]), zs[i + 1] - half(zs[i + 1]), true]);
    for (const [z0, z1, fwd] of bays) {
      if (z1 - z0 < 0.5) continue;
      const spans: [number, number][] = [[xPost + 0.32, 500 * k]];
      if (fwd) spans.push([300 * k, xPost - 0.32]);
      for (const [xa, xb] of spans)
        for (const w of intersection(inner, [rect(xa, z0, xb, z1)])) {
          const r = roundConvexCorners(w, 0.22);
          if (shapeArea(r) > 0.35) windows.push(r.outer);
        }
    }
    spine.holes.push(...windows);
  }
  for (const q of parts) {
    const base = { margin: p.holeMargin, web: p.holeWeb, minR: 0.3, label: q.id, holes: p.lighten };
    const sym = !q.mirror && q.frame.u === Y;
    if (q.id === 'SPINE') {
      lighten(q, { ...base, maxR: 2.2, where: ([x]) => x > 133 * k && x < 258 * k });
      lighten(q, { ...base, label: undefined, minR: 0.22, maxR: 0.42, where: ([x]) => x < 338 * k });
    } else if (q.id === 'KEEL') lighten(q, { ...base, minR: 0.22, maxR: 0.42 });
    else if (q.id === 'MS') {
      const cuts = (q.laminate?.cuts ?? []).flat();
      lighten(q, { ...base, maxR: 0.9, mirrorU: true, where: ([u]) => cuts.every((cu) => Math.abs(Math.abs(u) - Math.abs(cu)) > 1.4) });
    } else if (q.group === 'prop' || q.id === 'NE') lighten(q, { ...base, maxR: 1, holes: false });
    else if (q.note === 'frame') lighten(q, { ...base, minR: 0.22, maxR: 0.4, mirrorU: true });
    else if (q.note === 'bulkhead') lighten(q, { ...base, minR: 0.25, maxR: 0.8, mirrorU: true });
    else if (q.id === 'TE' || q.group === 'tail') lighten(q, { ...base, minR: 0.22, maxR: 0.6, holes: p.lighten && q.id !== 'TE' && q.id !== 'TF' });
    else lighten(q, { ...base, maxR: 2.2, mirrorU: sym });
    finalizePart(q);
    if ((q.pieces ?? 1) > 1 && (q.sliverArea ?? 0) > 0.03) warnings.push(`${q.id}: joints cut the part into ${q.pieces} pieces`);
  }

  // =================================================================== CUT LIST
  const cutParts: CutPart[] = [];
  for (const q of parts) {
    const qty = q.mirror ? 2 : 1;
    if (!q.laminate) {
      cutParts.push({ id: q.id, partId: q.id, name: q.name, group: q.group, shape: q.shape, label: q.label, marks: q.marks, qty, thickness: q.thickness });
      continue;
    }
    const bb = bbox([q.shape.outer]);
    q.laminate.cuts.forEach((cuts, ply) => {
      const edges = [bb.minX - 1, ...cuts.slice().sort((m, n) => m - n), bb.maxX + 1];
      for (let i = 0; i + 1 < edges.length; i++) {
        const piece = largest(intersection(q.shape, [rect(edges[i], bb.minY - 1, edges[i + 1], bb.maxY + 1)]));
        if (!piece) continue;
        const id = `${q.id}-${'ABCD'[ply]}${edges.length > 2 ? i + 1 : ''}`;
        const tmp = makePart(id, q.name, q.group, t, piece, q.frame);
        lighten(tmp, { margin: p.holeMargin, web: p.holeWeb, minR: 0.2, maxR: 1, label: id, holes: false });
        cutParts.push({ id, partId: q.id, name: `${q.name}: ply ${'ABCD'[ply]}${edges.length > 2 ? ', piece ' + (i + 1) : ''}`, group: q.group, shape: piece, label: tmp.label, marks: [], qty, thickness: t });
      }
    });
  }

  // fit coupon: five slots stepping the clearance, to test on an offcut before cutting sheets
  {
    const steps = [-0.006, -0.003, 0, 0.003, 0.006];
    const cutters: Path[] = [];
    const marks: Path[] = [];
    steps.forEach((d, i) => {
      const xc = 0.9 + i * 1.05,
        w = t + p.kSlot + d;
      cutters.push(rect(xc - w / 2, 0.9, xc + w / 2, 1.8));
      const r = p.bit / 2,
        q = r / Math.SQRT2;
      if (w > p.bit * 1.02) for (const sg of [1, -1]) cutters.push(circle([xc + sg * (w / 2 - q), 0.9 + q], r * 1.02, 0.0008));
      marks.push(...strokeText(String(i + 1), [xc, 0.5], 0.22));
    });
    marks.push(...strokeText('FIT', [5.55, 0.5], 0.2));
    const sh = one(difference({ outer: rect(0, 0, 6, 1.6), holes: [] }, cutters), 'coupon');
    cutParts.push({ id: 'COUPON', partId: 'COUPON', name: `Fit coupon: slots 1 to 5 are ${steps.map((d) => (t + p.kSlot + d).toFixed(3)).join(', ')} in`, group: 'jig', shape: sh, marks, qty: 1, thickness: t });
  }

  let areaSum = 0,
    cut = 0,
    pieces = 0,
    joints = 0;
  for (const c of cutParts) {
    areaSum += shapeArea(c.shape) * c.qty;
    cut += shapeCutLength(c.shape) * c.qty;
    pieces += c.qty;
  }
  for (const q of parts) joints += (q.joints.length * (q.mirror ? 2 : 1)) / 2;
  const all = parts.flatMap((q) => q.shape.outer.map((pt) => [q.frame.o[2] + pt[0] * q.frame.u[2] + pt[1] * q.frame.v[2]]));
  let zMin = Infinity,
    zMax = -Infinity;
  for (const [z] of all) {
    zMin = Math.min(zMin, z);
    zMax = Math.max(zMax, z);
  }
  return {
    params: p,
    parts,
    cutParts,
    stations,
    warnings,
    dims: {
      span: L.SPAN * k,
      length: L.LENGTH * k,
      height: zMax - zMin,
      beam: L.BEAM * k,
      propDia: L.PROP.dia * k,
      cowlDia: 2 * cowlRo,
    },
    stats: {
      uniqueParts: cutParts.length,
      pieces,
      area: areaSum,
      weightLb: areaSum * t * 0.0246,
      cutLength: cut,
      joints: Math.round(joints),
    },
    cowl: { rOuter: cowlRo, rInner: cowlRi, length: N.cowlLength * k, lipR: cowlRo * 0.72, wall: cowlWall },
    hang: [
      { name: 'main spar, port', at: [W.xMainSpar * k, -100 * k, 62 * k] },
      { name: 'main spar, starboard', at: [W.xMainSpar * k, 100 * k, 62 * k] },
      { name: 'spine, bow', at: [60 * k, 0, 15 * k] },
      { name: 'spine, tail', at: [356 * k, 0, 46 * k] },
    ],
  };
}
