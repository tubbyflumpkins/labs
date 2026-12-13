/**
 * 2D geometry kernel for flat-pack (CNC sheet) structures.
 *
 * Everything is polylines: a Path is a closed polygon unless a function says
 * otherwise (no repeated closing point). Units are whatever the caller uses
 * (inches at model scale throughout the aircraft collection).
 *
 * Booleans and offsets go through clipper-lib (integer Clipper 6.4), scaled by
 * CLIP_SCALE so one unit of resolution is 1/20000 in.
 */
import ClipperLib from 'clipper-lib';

export type Pt = [number, number];
export type Path = Pt[];

/** One connected region: an outer boundary (CCW) and zero or more holes (CW). */
export interface Shape {
  outer: Path;
  holes: Path[];
}

const CLIP_SCALE = 20000;

// ---------------------------------------------------------------- vectors

export const add = (a: Pt, b: Pt): Pt => [a[0] + b[0], a[1] + b[1]];
export const sub = (a: Pt, b: Pt): Pt => [a[0] - b[0], a[1] - b[1]];
export const mul = (a: Pt, s: number): Pt => [a[0] * s, a[1] * s];
export const dot = (a: Pt, b: Pt): number => a[0] * b[0] + a[1] * b[1];
export const cross = (a: Pt, b: Pt): number => a[0] * b[1] - a[1] * b[0];
export const len = (a: Pt): number => Math.hypot(a[0], a[1]);
export const dist = (a: Pt, b: Pt): number => Math.hypot(a[0] - b[0], a[1] - b[1]);
export const norm = (a: Pt): Pt => {
  const l = len(a) || 1;
  return [a[0] / l, a[1] / l];
};
export const perp = (a: Pt): Pt => [-a[1], a[0]];
export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
export const lerpPt = (a: Pt, b: Pt, t: number): Pt => [lerp(a[0], b[0], t), lerp(a[1], b[1], t)];
export const clamp = (x: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, x));

// ---------------------------------------------------------------- paths

export function signedArea(p: Path): number {
  let a = 0;
  for (let i = 0; i < p.length; i++) {
    const q = p[(i + 1) % p.length];
    a += p[i][0] * q[1] - q[0] * p[i][1];
  }
  return a / 2;
}

export const area = (p: Path): number => Math.abs(signedArea(p));

export function shapeArea(s: Shape): number {
  return area(s.outer) - s.holes.reduce((acc, h) => acc + area(h), 0);
}

export function perimeter(p: Path, closed = true): number {
  let l = 0;
  const n = closed ? p.length : p.length - 1;
  for (let i = 0; i < n; i++) l += dist(p[i], p[(i + 1) % p.length]);
  return l;
}

export function shapeCutLength(s: Shape): number {
  return perimeter(s.outer) + s.holes.reduce((acc, h) => acc + perimeter(h), 0);
}

export interface BBox {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

export function bbox(paths: Path[]): BBox {
  let minX = Infinity,
    minY = Infinity,
    maxX = -Infinity,
    maxY = -Infinity;
  for (const p of paths)
    for (const [x, y] of p) {
      if (x < minX) minX = x;
      if (y < minY) minY = y;
      if (x > maxX) maxX = x;
      if (y > maxY) maxY = y;
    }
  return { minX, minY, maxX, maxY };
}

export const translate = (p: Path, d: Pt): Path => p.map((q) => [q[0] + d[0], q[1] + d[1]]);
export const scalePath = (p: Path, sx: number, sy = sx): Path => p.map((q) => [q[0] * sx, q[1] * sy]);
export function rotate(p: Path, ang: number, c: Pt = [0, 0]): Path {
  const cs = Math.cos(ang),
    sn = Math.sin(ang);
  return p.map(([x, y]) => {
    const dx = x - c[0],
      dy = y - c[1];
    return [c[0] + dx * cs - dy * sn, c[1] + dx * sn + dy * cs];
  });
}

export function mapShape(s: Shape, f: (p: Path) => Path): Shape {
  return { outer: f(s.outer), holes: s.holes.map(f) };
}

/** Point in polygon (even-odd). */
export function pointInPath(pt: Pt, p: Path): boolean {
  let inside = false;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
    const [xi, yi] = p[i];
    const [xj, yj] = p[j];
    if (yi > pt[1] !== yj > pt[1] && pt[0] < ((xj - xi) * (pt[1] - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

export function pointInShape(pt: Pt, s: Shape): boolean {
  if (!pointInPath(pt, s.outer)) return false;
  for (const h of s.holes) if (pointInPath(pt, h)) return false;
  return true;
}

/** Distance from a point to a closed path's boundary. */
export function distToPath(pt: Pt, p: Path): number {
  let best = Infinity;
  for (let i = 0; i < p.length; i++) {
    const a = p[i],
      b = p[(i + 1) % p.length];
    const ab = sub(b, a);
    const t = clamp(dot(sub(pt, a), ab) / (dot(ab, ab) || 1), 0, 1);
    const d = dist(pt, add(a, mul(ab, t)));
    if (d < best) best = d;
  }
  return best;
}

/** Distance from a point to the nearest boundary (outer or hole) of a shape. */
export function distToShapeBoundary(pt: Pt, s: Shape): number {
  let d = distToPath(pt, s.outer);
  for (const h of s.holes) d = Math.min(d, distToPath(pt, h));
  return d;
}

/**
 * Parameter intervals [t0,t1] along the line o + t*d (d need not be unit)
 * that lie inside the shape. Sorted, non-overlapping.
 */
export function lineShapeIntervals(o: Pt, d: Pt, s: Shape): [number, number][] {
  const ts: number[] = [];
  const dd = dot(d, d);
  const n: Pt = perp(d);
  for (const p of [s.outer, ...s.holes]) {
    for (let i = 0; i < p.length; i++) {
      const a = p[i],
        b = p[(i + 1) % p.length];
      const sa = dot(sub(a, o), n),
        sb = dot(sub(b, o), n);
      // half-open rule so vertices on the line are counted once
      if (sa > 0 !== sb > 0) {
        const u = sa / (sa - sb);
        const x = lerpPt(a, b, u);
        ts.push(dot(sub(x, o), d) / dd);
      }
    }
  }
  ts.sort((x, y) => x - y);
  const out: [number, number][] = [];
  for (let i = 0; i + 1 < ts.length; i += 2) if (ts[i + 1] - ts[i] > 1e-9) out.push([ts[i], ts[i + 1]]);
  return out;
}

export function intersectIntervals(a: [number, number][], b: [number, number][]): [number, number][] {
  const out: [number, number][] = [];
  for (const [a0, a1] of a)
    for (const [b0, b1] of b) {
      const lo = Math.max(a0, b0),
        hi = Math.min(a1, b1);
      if (hi - lo > 1e-9) out.push([lo, hi]);
    }
  return out.sort((x, y) => x[0] - y[0]);
}

// ---------------------------------------------------------------- primitives

export function rect(x0: number, y0: number, x1: number, y1: number): Path {
  const a = Math.min(x0, x1),
    b = Math.max(x0, x1),
    c = Math.min(y0, y1),
    d = Math.max(y0, y1);
  return [
    [a, c],
    [b, c],
    [b, d],
    [a, d],
  ];
}

/** Rectangle of half-width w/2 around the segment a→b (oriented). */
export function orientedRect(a: Pt, b: Pt, w: number): Path {
  const n = mul(norm(perp(sub(b, a))), w / 2);
  return [sub(a, n), sub(b, n), add(b, n), add(a, n)];
}

export function circle(c: Pt, r: number, tol = 0.002): Path {
  const n = Math.max(16, Math.ceil(Math.PI / Math.acos(Math.max(0, 1 - tol / Math.max(r, tol * 2)))));
  const out: Path = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    out.push([c[0] + r * Math.cos(a), c[1] + r * Math.sin(a)]);
  }
  return out;
}

export function ellipse(c: Pt, rx: number, ry: number, n = 64): Path {
  const out: Path = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    out.push([c[0] + rx * Math.cos(a), c[1] + ry * Math.sin(a)]);
  }
  return out;
}

/** Stadium (obround) between two centres with radius r. */
export function stadium(a: Pt, b: Pt, r: number, n = 20): Path {
  const d = norm(sub(b, a));
  const base = Math.atan2(d[1], d[0]);
  const out: Path = [];
  for (let i = 0; i <= n; i++) {
    const ang = base - Math.PI / 2 + (i / n) * Math.PI;
    out.push([b[0] + r * Math.cos(ang), b[1] + r * Math.sin(ang)]);
  }
  for (let i = 0; i <= n; i++) {
    const ang = base + Math.PI / 2 + (i / n) * Math.PI;
    out.push([a[0] + r * Math.cos(ang), a[1] + r * Math.sin(ang)]);
  }
  return out;
}

/** Rounded rectangle. */
export function roundRect(x0: number, y0: number, x1: number, y1: number, r: number, n = 8): Path {
  const a = Math.min(x0, x1),
    b = Math.max(x0, x1),
    c = Math.min(y0, y1),
    d = Math.max(y0, y1);
  const rr = Math.max(0, Math.min(r, (b - a) / 2, (d - c) / 2));
  if (rr < 1e-6) return rect(a, c, b, d);
  const out: Path = [];
  const corner = (cx: number, cy: number, a0: number) => {
    for (let i = 0; i <= n; i++) {
      const ang = a0 + (i / n) * (Math.PI / 2);
      out.push([cx + rr * Math.cos(ang), cy + rr * Math.sin(ang)]);
    }
  };
  corner(b - rr, c + rr, -Math.PI / 2);
  corner(b - rr, d - rr, 0);
  corner(a + rr, d - rr, Math.PI / 2);
  corner(a + rr, c + rr, Math.PI);
  return out;
}

// ---------------------------------------------------------------- curves

/** Remove consecutive duplicates (and closing duplicate). */
export function dedupe(p: Path, eps = 1e-6, closed = true): Path {
  const out: Path = [];
  for (const q of p) if (!out.length || dist(out[out.length - 1], q) > eps) out.push(q);
  if (closed && out.length > 1 && dist(out[0], out[out.length - 1]) <= eps) out.pop();
  return out;
}

/** Ramer-Douglas-Peucker on an open polyline. */
export function simplifyOpen(p: Path, tol: number): Path {
  if (p.length < 3) return p.slice();
  const keep = new Uint8Array(p.length);
  keep[0] = keep[p.length - 1] = 1;
  const stack: [number, number][] = [[0, p.length - 1]];
  while (stack.length) {
    const [i0, i1] = stack.pop()!;
    const a = p[i0],
      b = p[i1];
    const ab = sub(b, a);
    const l2 = dot(ab, ab);
    let worst = -1,
      wd = tol;
    for (let i = i0 + 1; i < i1; i++) {
      let d: number;
      if (l2 < 1e-18) d = dist(p[i], a);
      else {
        const t = clamp(dot(sub(p[i], a), ab) / l2, 0, 1);
        d = dist(p[i], add(a, mul(ab, t)));
      }
      if (d > wd) {
        wd = d;
        worst = i;
      }
    }
    if (worst >= 0) {
      keep[worst] = 1;
      stack.push([i0, worst], [worst, i1]);
    }
  }
  return p.filter((_, i) => keep[i]);
}

/** Simplify a closed path, anchoring at the two farthest-apart vertices. */
export function simplifyClosed(p: Path, tol: number): Path {
  if (p.length < 8) return p.slice();
  let i0 = 0;
  for (let i = 1; i < p.length; i++) if (p[i][0] < p[i0][0]) i0 = i;
  let i1 = 0,
    best = -1;
  for (let i = 0; i < p.length; i++) {
    const d = dist(p[i], p[i0]);
    if (d > best) {
      best = d;
      i1 = i;
    }
  }
  const r = [...p.slice(i0), ...p.slice(0, i0)];
  const k = (i1 - i0 + p.length) % p.length;
  const a = simplifyOpen(r.slice(0, k + 1), tol);
  const b = simplifyOpen([...r.slice(k), r[0]], tol);
  return dedupe([...a.slice(0, -1), ...b.slice(0, -1)]);
}

/** Resample an open polyline to n points evenly spaced by arc length. */
export function resample(p: Path, n: number): Path {
  const cum = [0];
  for (let i = 1; i < p.length; i++) cum.push(cum[i - 1] + dist(p[i - 1], p[i]));
  const total = cum[cum.length - 1];
  const out: Path = [];
  let j = 0;
  for (let i = 0; i < n; i++) {
    const s = (i / (n - 1)) * total;
    while (j < cum.length - 2 && cum[j + 1] < s) j++;
    const seg = cum[j + 1] - cum[j] || 1;
    out.push(lerpPt(p[j], p[j + 1], clamp((s - cum[j]) / seg, 0, 1)));
  }
  return out;
}

/**
 * Monotone cubic (Fritsch-Carlson) interpolant through (x_i, y_i), x strictly
 * increasing. No overshoot, C1, which is what lofted hull lines want.
 */
export function monotoneCubic(xs: number[], ys: number[]): (x: number) => number {
  const n = xs.length;
  if (n === 1) return () => ys[0];
  const h: number[] = [],
    d: number[] = [];
  for (let i = 0; i < n - 1; i++) {
    h.push(xs[i + 1] - xs[i]);
    d.push((ys[i + 1] - ys[i]) / h[i]);
  }
  const m: number[] = new Array(n);
  m[0] = d[0];
  m[n - 1] = d[n - 2];
  for (let i = 1; i < n - 1; i++) {
    if (d[i - 1] * d[i] <= 0) m[i] = 0;
    else {
      const w1 = 2 * h[i] + h[i - 1],
        w2 = h[i] + 2 * h[i - 1];
      m[i] = (w1 + w2) / (w1 / d[i - 1] + w2 / d[i]);
    }
  }
  return (x: number) => {
    if (x <= xs[0]) return ys[0] + m[0] * (x - xs[0]);
    if (x >= xs[n - 1]) return ys[n - 1] + m[n - 1] * (x - xs[n - 1]);
    let i = 0,
      j = n - 1;
    while (j - i > 1) {
      const k = (i + j) >> 1;
      if (xs[k] <= x) i = k;
      else j = k;
    }
    const t = (x - xs[i]) / h[i];
    const t2 = t * t,
      t3 = t2 * t;
    return (
      (2 * t3 - 3 * t2 + 1) * ys[i] +
      (t3 - 2 * t2 + t) * h[i] * m[i] +
      (-2 * t3 + 3 * t2) * ys[i + 1] +
      (t3 - t2) * h[i] * m[i + 1]
    );
  };
}

/** Natural-ish Catmull-Rom through points (open), returns dense polyline. */
export function catmullRom(pts: Path, perSeg = 12, alpha = 0.5): Path {
  if (pts.length < 3) return pts.slice();
  const p = [pts[0], ...pts, pts[pts.length - 1]];
  const out: Path = [];
  for (let i = 1; i < p.length - 2; i++) {
    const p0 = p[i - 1],
      p1 = p[i],
      p2 = p[i + 1],
      p3 = p[i + 2];
    const t0 = 0;
    const t1 = t0 + Math.pow(dist(p0, p1), alpha) || 1e-6;
    const t2 = t1 + Math.pow(dist(p1, p2), alpha) || t1 + 1e-6;
    const t3 = t2 + Math.pow(dist(p2, p3), alpha) || t2 + 1e-6;
    for (let k = 0; k < perSeg; k++) {
      const t = lerp(t1, t2, k / perSeg);
      const a1 = lerpPt(p0, p1, t1 - t0 > 1e-9 ? (t - t0) / (t1 - t0) : 0);
      const a2 = lerpPt(p1, p2, (t - t1) / (t2 - t1));
      const a3 = lerpPt(p2, p3, t3 - t2 > 1e-9 ? (t - t2) / (t3 - t2) : 1);
      const b1 = lerpPt(a1, a2, (t - t0) / (t2 - t0));
      const b2 = lerpPt(a2, a3, (t - t1) / (t3 - t1));
      out.push(lerpPt(b1, b2, (t - t1) / (t2 - t1)));
    }
  }
  out.push(pts[pts.length - 1]);
  return out;
}

// ---------------------------------------------------------------- clipper

type IntPoint = { X: number; Y: number };

const toClip = (p: Path): IntPoint[] => p.map(([x, y]) => ({ X: Math.round(x * CLIP_SCALE), Y: Math.round(y * CLIP_SCALE) }));
const fromClip = (p: IntPoint[]): Path => p.map((q) => [q.X / CLIP_SCALE, q.Y / CLIP_SCALE]);

/* eslint-disable @typescript-eslint/no-explicit-any */
function polyTreeToShapes(tree: any): Shape[] {
  const out: Shape[] = [];
  const visit = (node: any) => {
    for (const child of node.Childs()) {
      // child is an outer
      const shape: Shape = { outer: fromClip(child.Contour()), holes: [] };
      for (const hole of child.Childs()) {
        shape.holes.push(fromClip(hole.Contour()));
        visit(hole); // islands inside holes
      }
      if (signedArea(shape.outer) < 0) shape.outer.reverse();
      shape.holes.forEach((h) => {
        if (signedArea(h) > 0) h.reverse();
      });
      out.push(shape);
    }
  };
  visit(tree);
  return out;
}

function shapesToPaths(shapes: Shape[]): IntPoint[][] {
  const paths: IntPoint[][] = [];
  for (const s of shapes) {
    const o = signedArea(s.outer) < 0 ? s.outer.slice().reverse() : s.outer;
    paths.push(toClip(o));
    for (const h of s.holes) paths.push(toClip(signedArea(h) > 0 ? h.slice().reverse() : h));
  }
  return paths;
}

function clipOp(subj: Shape[], clip: Path[], type: number): Shape[] {
  const c = new ClipperLib.Clipper();
  c.AddPaths(shapesToPaths(subj), ClipperLib.PolyType.ptSubject, true);
  if (clip.length) c.AddPaths(clip.map(toClip), ClipperLib.PolyType.ptClip, true);
  const tree = new ClipperLib.PolyTree();
  c.Execute(type, tree, ClipperLib.PolyFillType.pftNonZero, ClipperLib.PolyFillType.pftNonZero);
  return polyTreeToShapes(tree);
}
/* eslint-enable @typescript-eslint/no-explicit-any */

const ccw = (p: Path): Path => (signedArea(p) < 0 ? p.slice().reverse() : p);

/** shape minus the union of cutters. May return several pieces (or none). */
export function difference(s: Shape | Shape[], cutters: Path[]): Shape[] {
  const subj = Array.isArray(s) ? s : [s];
  if (!cutters.length) return subj;
  return clipOp(subj, cutters.map(ccw), ClipperLib.ClipType.ctDifference);
}

export function unionPaths(paths: Path[]): Shape[] {
  return clipOp(
    paths.map((p) => ({ outer: ccw(p), holes: [] })),
    [],
    ClipperLib.ClipType.ctUnion,
  );
}

export function unionShapes(shapes: Shape[], extra: Path[] = []): Shape[] {
  return clipOp(shapes, extra.map(ccw), ClipperLib.ClipType.ctUnion);
}

export function intersection(s: Shape | Shape[], clip: Path[]): Shape[] {
  const subj = Array.isArray(s) ? s : [s];
  return clipOp(subj, clip.map(ccw), ClipperLib.ClipType.ctIntersection);
}

/** Offset a shape (positive = grow). Round joins. */
export function offsetShape(s: Shape | Shape[], delta: number, arcTol = 0.002): Shape[] {
  const subj = Array.isArray(s) ? s : [s];
  const co = new ClipperLib.ClipperOffset(2, arcTol * CLIP_SCALE);
  co.AddPaths(shapesToPaths(subj), ClipperLib.JoinType.jtRound, ClipperLib.EndType.etClosedPolygon);
  const tree = new ClipperLib.PolyTree();
  co.Execute(tree, delta * CLIP_SCALE);
  return polyTreeToShapes(tree);
}

/** Offset a closed path; returns resulting outer paths (largest first). */
export function offsetPath(p: Path, delta: number, arcTol = 0.002): Path[] {
  return offsetShape({ outer: ccw(p), holes: [] }, delta, arcTol)
    .map((s) => s.outer)
    .sort((a, b) => area(b) - area(a));
}

/** Largest piece by area (used after cuts that may shed slivers). */
export function largest(shapes: Shape[]): Shape | null {
  let best: Shape | null = null,
    ba = -1;
  for (const s of shapes) {
    const a = shapeArea(s);
    if (a > ba) {
      ba = a;
      best = s;
    }
  }
  return best;
}

/**
 * Round the convex corners of a closed path with radius r (fillet), and leave
 * concave ones alone. Implemented as open (erode then dilate) so it is robust.
 */
export function roundConvexCorners(s: Shape, r: number): Shape {
  if (r <= 0) return s;
  const eroded = offsetShape(s, -r);
  if (!eroded.length) return s;
  const back = largest(offsetShape(eroded, r));
  return back ?? s;
}

/** Fillet concave (inside) corners with radius r: close = dilate then erode. */
export function roundConcaveCorners(s: Shape, r: number): Shape {
  if (r <= 0) return s;
  const grown = offsetShape(s, r);
  const back = largest(offsetShape(grown, -r));
  return back ?? s;
}

export function cleanShape(s: Shape, tol = 0.0015): Shape {
  const f = (p: Path) => simplifyClosed(dedupe(p, 1e-5), tol);
  return { outer: f(s.outer), holes: s.holes.map(f).filter((h) => h.length >= 3 && area(h) > 1e-5) };
}
