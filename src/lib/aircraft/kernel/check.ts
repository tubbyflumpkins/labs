/**
 * Whole-model checks, run on the finished parts.
 *
 *  - collisions: any two parts whose material overlaps in the assembled model
 *    (a crossing that never got a joint, or a slot that is too short)
 *  - joints: every joint has a mate that exists, and slots are wider than the bit
 *  - webs: the thinnest material left anywhere on a part
 */
import { Pt, Shape, bbox, intersectIntervals, intersection, lineShapeIntervals, offsetShape, shapeArea } from './geom2d';
import { Part } from './part';
import { Frame, V3, add3, cross3, dot3, frameNormal, len3, mul3, norm3, toLocal } from './vec3';

export interface Instance {
  part: Part;
  frame: Frame;
  mirrored: boolean;
  lo: V3;
  hi: V3;
}

const mv = (v: V3): V3 => [v[0], -v[1], v[2]];

export function instances(parts: Part[]): Instance[] {
  const out: Instance[] = [];
  for (const part of parts) {
    for (const mirrored of part.mirror ? [false, true] : [false]) {
      const f = part.frame;
      const frame: Frame = mirrored ? { o: mv(f.o), u: mv(f.u), v: mv(f.v) } : f;
      const lo: V3 = [Infinity, Infinity, Infinity],
        hi: V3 = [-Infinity, -Infinity, -Infinity];
      for (const [a, b] of part.shape.outer)
        for (let i = 0; i < 3; i++) {
          const w = frame.o[i] + a * frame.u[i] + b * frame.v[i];
          if (w < lo[i]) lo[i] = w;
          if (w > hi[i]) hi[i] = w;
        }
      const pad = part.thickness / 2;
      out.push({ part, frame, mirrored, lo: [lo[0] - pad, lo[1] - pad, lo[2] - pad], hi: [hi[0] + pad, hi[1] + pad, hi[2] + pad] });
    }
  }
  return out;
}

export interface Collision {
  a: string;
  b: string;
  /** length (crossing parts) or area (parallel parts) of the overlap */
  amount: number;
  kind: 'crossing' | 'parallel';
  at: V3;
}

export function findCollisions(parts: Part[], tol = 0.06): Collision[] {
  const inst = instances(parts);
  const out: Collision[] = [];
  for (let i = 0; i < inst.length; i++)
    for (let j = i + 1; j < inst.length; j++) {
      const A = inst[i],
        B = inst[j];
      if (A.part === B.part && A.mirrored === B.mirrored) continue;
      if (A.lo[0] > B.hi[0] || B.lo[0] > A.hi[0] || A.lo[1] > B.hi[1] || B.lo[1] > A.hi[1] || A.lo[2] > B.hi[2] || B.lo[2] > A.hi[2]) continue;
      const nA = frameNormal(A.frame),
        nB = frameNormal(B.frame);
      const dRaw = cross3(nA, nB);
      const s = len3(dRaw);
      if (s > 0.05) {
        const d = norm3(dRaw);
        const hA = dot3(nA, A.frame.o),
          hB = dot3(nB, B.frame.o);
        const p0 = mul3(add3(mul3(cross3(nB, dRaw), hA), mul3(cross3(dRaw, nA), hB)), 1 / (s * s));
        const dA: Pt = [dot3(d, A.frame.u), dot3(d, A.frame.v)],
          dB: Pt = [dot3(d, B.frame.u), dot3(d, B.frame.v)];
        const common = intersectIntervals(lineShapeIntervals(toLocal(A.frame, p0), dA, A.part.shape), lineShapeIntervals(toLocal(B.frame, p0), dB, B.part.shape));
        let worst = 0,
          at = 0;
        for (const [c0, c1] of common)
          if (c1 - c0 > worst) {
            worst = c1 - c0;
            at = (c0 + c1) / 2;
          }
        if (worst > tol) out.push({ a: A.part.id + (A.mirrored ? "'" : ''), b: B.part.id + (B.mirrored ? "'" : ''), amount: worst, kind: 'crossing', at: add3(p0, mul3(d, at)) });
      } else {
        const gap = Math.abs(dot3(nA, B.frame.o) - dot3(nA, A.frame.o));
        if (gap > (A.part.thickness + B.part.thickness) / 2 - 0.01) continue;
        // B's outline in A's coordinates
        const map = (q: Pt): Pt => toLocal(A.frame, [B.frame.o[0] + q[0] * B.frame.u[0] + q[1] * B.frame.v[0], B.frame.o[1] + q[0] * B.frame.u[1] + q[1] * B.frame.v[1], B.frame.o[2] + q[0] * B.frame.u[2] + q[1] * B.frame.v[2]]);
        const bs: Shape = { outer: B.part.shape.outer.map(map), holes: [] };
        const inter = intersection(A.part.shape, [bs.outer]);
        let ar = 0;
        for (const sh of inter) ar += shapeArea(sh);
        // ignore area inside B's holes
        if (ar > 0.02) {
          const holesB = B.part.shape.holes.map((h) => h.map(map));
          let inHoles = 0;
          for (const h of holesB) for (const sh of intersection(A.part.shape, [h])) inHoles += shapeArea(sh);
          ar -= inHoles;
        }
        if (ar > 0.02) {
          const bb = bbox(inter.map((x) => x.outer));
          const c: Pt = [(bb.minX + bb.maxX) / 2, (bb.minY + bb.maxY) / 2];
          out.push({ a: A.part.id + (A.mirrored ? "'" : ''), b: B.part.id + (B.mirrored ? "'" : ''), amount: ar, kind: 'parallel', at: [A.frame.o[0] + c[0] * A.frame.u[0] + c[1] * A.frame.v[0], A.frame.o[1] + c[0] * A.frame.u[1] + c[1] * A.frame.v[1], A.frame.o[2] + c[0] * A.frame.u[2] + c[1] * A.frame.v[2]] });
        }
      }
    }
  return out;
}

export interface JointIssue {
  part: string;
  mate: string;
  issue: string;
}

export function checkJoints(parts: Part[], bit: number): JointIssue[] {
  const ids = new Map(parts.map((p) => [p.id, p]));
  const out: JointIssue[] = [];
  for (const p of parts) {
    if ((p.pieces ?? 1) === 0) out.push({ part: p.id, mate: '-', issue: 'part vanished' });
    for (const j of p.joints) {
      const m = ids.get(j.mate);
      if (!m) {
        out.push({ part: p.id, mate: j.mate, issue: 'mate does not exist' });
        continue;
      }
      if (!m.joints.some((q) => q.mate === p.id)) out.push({ part: p.id, mate: j.mate, issue: 'mate has no matching joint' });
      if (j.kind !== 'tenon' && j.width > 0 && j.width < bit + 0.02) out.push({ part: p.id, mate: j.mate, issue: `slot ${j.width.toFixed(3)} narrower than the bit` });
    }
    if (!p.joints.length) out.push({ part: p.id, mate: '-', issue: 'part has no joints' });
  }
  return out;
}

/** Largest w such that eroding the part by w/2 leaves it in one piece with
 *  nearly all of its area: an estimate of the thinnest web. */
export function minWeb(s: Shape, candidates = [0.3, 0.25, 0.2, 0.16, 0.12, 0.09, 0.06]): number {
  for (const w of candidates) {
    const er = offsetShape(s, -w / 2);
    if (er.length !== 1) continue;
    const back = offsetShape(er, w / 2);
    let a = 0;
    for (const b of back) a += shapeArea(b);
    if (a > shapeArea(s) * 0.985) return w;
  }
  return 0;
}
