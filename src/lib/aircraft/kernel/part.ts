/**
 * Flat parts and the joints between them.
 *
 * A Part is a 2D shape cut from sheet stock plus a Frame that places it in the
 * assembled model. Joints are computed from the 3D placement: `halfLap` finds
 * the line where two parts' mid-planes cross, works out where both parts have
 * material along that line, and splits that overlap between two slots. Because
 * the slots come from the assembled geometry, a part can never be drawn with a
 * slot its mate does not have.
 */
import {
  Path,
  Pt,
  Shape,
  add,
  cleanShape,
  circle,
  difference,
  intersectIntervals,
  largest,
  lineShapeIntervals,
  mul,
  orientedRect,
  perp,
  shapeArea,
  sub,
} from './geom2d';
import { Frame, V3, add3, cross3, dot3, frameNormal, len3, mul3, norm3, toLocal } from './vec3';

export interface Label {
  text: string;
  at: Pt;
  size: number; // cap height
  angle: number; // radians
}

export interface Part {
  id: string;
  name: string;
  group: string; // hull | wing | tail | float | nacelle | prop | gear | interior | jig
  thickness: number;
  /** Outline before joints: profile and structural openings only. */
  base: Shape;
  /** Slot / mortise cutters accumulated by joints (closed paths in part coords). */
  cutters: Path[];
  /** Lightening holes etc. added after joints (closed paths). */
  holes: Path[];
  /** Final shape = base - cutters - holes. Filled in by finalizePart. */
  shape: Shape;
  frame: Frame;
  /** Engraved open polylines (station marks, mating lines). */
  marks: Path[];
  label?: Label;
  /** Free-text notes shown in the parts list. */
  note?: string;
  /** Records of the joints cut into this part (for verification + docs). */
  joints: JointRecord[];
  /** Area lost to slivers when finalizing (should be ~0). */
  sliverArea?: number;
  pieces?: number;
  /** A second copy is installed mirrored across the aircraft centreline. The
   *  cut part is identical: it is the same piece flipped over. */
  mirror?: boolean;
  /** Built up from several glued plies of sheet stock. `thickness` is the
   *  total. `cuts[i]` lists the local-u positions where ply i is butt-jointed. */
  laminate?: { plies: number; cuts: number[][] };
}

export interface JointRecord {
  mate: string;
  kind: 'lap' | 'mortise' | 'tenon';
  /** slot centre line in part coords, from open end to closed end */
  a: Pt;
  b: Pt;
  width: number;
  depth: number;
}

export function makePart(
  id: string,
  name: string,
  group: string,
  thickness: number,
  base: Shape,
  frame: Frame,
): Part {
  return {
    id,
    name,
    group,
    thickness,
    base,
    cutters: [],
    holes: [],
    shape: base,
    frame,
    marks: [],
    joints: [],
  };
}

export interface JointOptions {
  /** Clearance added to slot width (total). */
  kSlot: number;
  /** Extra depth at the bottom of each slot so parts seat on their edges. */
  kBottom?: number;
  /** Router bit diameter, for dog-bone relief. 0 disables relief. */
  bit: number;
  /** Fraction of the overlap cut out of part A (rest out of B). Default 0.5. */
  ratio?: number;
  /**
   * Which end of the crossing line part A's slot opens to: '+' or '-' along
   * `dir` (or along the computed line direction when dir is not given).
   * Default: whichever leaves the shortest open channel.
   */
  aFrom?: '+' | '-';
  /** Reference direction used to give '+'/'-' a stable meaning. */
  dir?: V3;
  /** Ignore overlaps shorter than this. */
  minLen?: number;
  /** Only consider overlaps whose midpoint satisfies this (world coords). */
  where?: (p: V3) => boolean;
  /** Max overlaps to joint (closest to `near` first if given). */
  near?: V3;
  maxCount?: number;
}

export interface LapResult {
  count: number;
  /** World-space midpoints of each joint made. */
  at: V3[];
}

function slotCutter(a: Pt, b: Pt, w: number, bit: number): Path[] {
  // rectangle from a (open end) to b (closed end) plus dog-bone relief at b
  const out: Path[] = [orientedRect(a, b, w)];
  if (bit > 0 && w > bit * 1.02) {
    const d = sub(b, a);
    const l = Math.hypot(d[0], d[1]) || 1;
    const t: Pt = [d[0] / l, d[1] / l];
    const n = perp(t);
    const r = bit / 2;
    const k = r / Math.SQRT2;
    for (const s of [1, -1]) {
      const corner = add(b, mul(n, (s * w) / 2));
      const c = add(add(corner, mul(t, -k)), mul(n, -s * k));
      out.push(circle(c, r * 1.02, 0.0008));
    }
  }
  return out;
}

/**
 * Cut a halved (egg-crate) joint between two parts wherever their planes cross
 * and both have material.
 */
export function halfLap(A: Part, B: Part, o: JointOptions): LapResult {
  const res: LapResult = { count: 0, at: [] };
  const nA = frameNormal(A.frame),
    nB = frameNormal(B.frame);
  const dRaw = cross3(nA, nB);
  const sinPhi = len3(dRaw);
  if (sinPhi < 0.2) return res; // parallel or too oblique for a slot joint
  let d = norm3(dRaw);
  if (o.dir && dot3(d, o.dir) < 0) d = mul3(d, -1);
  const cosPhi = Math.abs(dot3(nA, nB));
  // point on both planes
  const hA = dot3(nA, A.frame.o),
    hB = dot3(nB, B.frame.o);
  const p0 = mul3(add3(mul3(cross3(nB, dRaw), hA), mul3(cross3(dRaw, nA), hB)), 1 / (sinPhi * sinPhi));

  const oA = toLocal(A.frame, p0),
    oB = toLocal(B.frame, p0);
  const dA: Pt = [dot3(d, A.frame.u), dot3(d, A.frame.v)];
  const dB: Pt = [dot3(d, B.frame.u), dot3(d, B.frame.v)];
  const iA = lineShapeIntervals(oA, dA, A.base);
  const iB = lineShapeIntervals(oB, dB, B.base);
  let common = intersectIntervals(iA, iB).filter(([c0, c1]) => c1 - c0 >= (o.minLen ?? 0.08));
  if (o.where) common = common.filter(([c0, c1]) => o.where!(add3(p0, mul3(d, (c0 + c1) / 2))));
  if (o.near) {
    const key = (c: [number, number]) => len3(add3(add3(p0, mul3(d, (c[0] + c[1]) / 2)), mul3(o.near!, -1)));
    common.sort((x, y) => key(x) - key(y));
  }
  if (o.maxCount !== undefined) common = common.slice(0, o.maxCount);

  const wA = B.thickness / sinPhi + (A.thickness * cosPhi) / sinPhi + o.kSlot;
  const wB = A.thickness / sinPhi + (B.thickness * cosPhi) / sinPhi + o.kSlot;
  const kb = o.kBottom ?? 0.01;
  const ratio = o.ratio ?? 0.5;

  for (const [c0, c1] of common) {
    const ia = iA.find(([x0, x1]) => x0 <= c0 + 1e-9 && x1 >= c1 - 1e-9)!;
    const ib = iB.find(([x0, x1]) => x0 <= c0 + 1e-9 && x1 >= c1 - 1e-9)!;
    let aFrom = o.aFrom;
    if (!aFrom) {
      // open channel length beyond the overlap for each assignment
      const costMinus = c0 - ia[0] + (ib[1] - c1); // A from -, B from +
      const costPlus = ia[1] - c1 + (c0 - ib[0]); // A from +, B from -
      aFrom = costMinus <= costPlus ? '-' : '+';
    }
    const L = c1 - c0;
    let aOpen: number, aClosed: number, bOpen: number, bClosed: number;
    if (aFrom === '-') {
      const m = c0 + ratio * L;
      aOpen = ia[0] - Math.max(wA, 0.12);
      aClosed = m + kb;
      bOpen = ib[1] + Math.max(wB, 0.12);
      bClosed = m - kb;
    } else {
      const m = c1 - ratio * L;
      aOpen = ia[1] + Math.max(wA, 0.12);
      aClosed = m - kb;
      bOpen = ib[0] - Math.max(wB, 0.12);
      bClosed = m + kb;
    }
    const pa = (t: number): Pt => add(oA, mul(dA, t));
    const pb = (t: number): Pt => add(oB, mul(dB, t));
    // ratio 1 (or 0) is a tongue in a notch: only one part is cut
    if (ratio > 0.001) A.cutters.push(...slotCutter(pa(aOpen), pa(aClosed), wA, o.bit));
    if (ratio < 0.999) B.cutters.push(...slotCutter(pb(bOpen), pb(bClosed), wB, o.bit));
    A.joints.push({
      mate: B.id,
      kind: 'lap',
      a: pa(aFrom === '-' ? ia[0] : ia[1]),
      b: pa(aClosed),
      width: wA,
      depth: Math.abs(aClosed - (aFrom === '-' ? ia[0] : ia[1])),
    });
    B.joints.push({
      mate: A.id,
      kind: 'lap',
      a: pb(aFrom === '-' ? ib[1] : ib[0]),
      b: pb(bClosed),
      width: wB,
      depth: Math.abs(bClosed - (aFrom === '-' ? ib[1] : ib[0])),
    });
    res.count++;
    res.at.push(add3(p0, mul3(d, (c0 + c1) / 2)));
  }
  return res;
}

/**
 * Through joint: B passes completely through A in a closed (or edge-open)
 * mortise and is not notched. Used where B is a strip threaded through A.
 */
export function throughMortise(A: Part, B: Part, o: JointOptions): LapResult {
  const res: LapResult = { count: 0, at: [] };
  const nA = frameNormal(A.frame),
    nB = frameNormal(B.frame);
  const dRaw = cross3(nA, nB);
  const sinPhi = len3(dRaw);
  if (sinPhi < 0.2) return res;
  const d = norm3(dRaw);
  const cosPhi = Math.abs(dot3(nA, nB));
  const hA = dot3(nA, A.frame.o),
    hB = dot3(nB, B.frame.o);
  const p0 = mul3(add3(mul3(cross3(nB, dRaw), hA), mul3(cross3(dRaw, nA), hB)), 1 / (sinPhi * sinPhi));
  const oA = toLocal(A.frame, p0),
    oB = toLocal(B.frame, p0);
  const dA: Pt = [dot3(d, A.frame.u), dot3(d, A.frame.v)];
  const dB: Pt = [dot3(d, B.frame.u), dot3(d, B.frame.v)];
  const iA = lineShapeIntervals(oA, dA, A.base);
  const iB = lineShapeIntervals(oB, dB, B.base);
  let common = intersectIntervals(iA, iB).filter(([c0, c1]) => c1 - c0 >= (o.minLen ?? 0.08));
  if (o.where) common = common.filter(([c0, c1]) => o.where!(add3(p0, mul3(d, (c0 + c1) / 2))));
  const wA = B.thickness / sinPhi + (A.thickness * cosPhi) / sinPhi + o.kSlot;
  for (const [c0, c1] of common) {
    const ib = iB.find(([x0, x1]) => x0 <= c0 + 1e-9 && x1 >= c1 - 1e-9)!;
    const lo = ib[0] - o.kSlot / 2,
      hi = ib[1] + o.kSlot / 2;
    const pa = (t: number): Pt => add(oA, mul(dA, t));
    A.cutters.push(orientedRect(pa(lo), pa(hi), wA));
    if (o.bit > 0 && wA > o.bit * 1.02) {
      // relief at all four corners
      const r = o.bit / 2,
        k = r / Math.SQRT2;
      const n = perp(dA);
      for (const [t, st] of [
        [lo, 1],
        [hi, -1],
      ] as [number, number][])
        for (const s of [1, -1]) {
          const corner = add(pa(t), mul(n, (s * wA) / 2));
          A.cutters.push(circle(add(add(corner, mul(dA, st * k)), mul(n, -s * k)), r * 1.02, 0.0008));
        }
    }
    A.joints.push({ mate: B.id, kind: 'mortise', a: pa(lo), b: pa(hi), width: wA, depth: hi - lo });
    B.joints.push({ mate: A.id, kind: 'tenon', a: add(oB, mul(dB, lo)), b: add(oB, mul(dB, hi)), width: 0, depth: 0 });
    res.count++;
    res.at.push(add3(p0, mul3(d, (c0 + c1) / 2)));
  }
  return res;
}

/** Apply cutters and holes to the base outline. */
export function finalizePart(p: Part): Part {
  const pieces = difference(p.base, [...p.cutters, ...p.holes]);
  const main = largest(pieces);
  if (!main) {
    p.shape = p.base;
    p.pieces = 0;
    return p;
  }
  const total = pieces.reduce((acc, s) => acc + shapeArea(s), 0);
  p.sliverArea = total - shapeArea(main);
  p.pieces = pieces.length;
  p.shape = cleanShape(main);
  return p;
}

export function partCentroidWorld(p: Part): V3 {
  let sx = 0,
    sy = 0;
  for (const q of p.base.outer) {
    sx += q[0];
    sy += q[1];
  }
  const n = p.base.outer.length || 1;
  const f = p.frame;
  return add3(f.o, add3(mul3(f.u, sx / n), mul3(f.v, sy / n)));
}
