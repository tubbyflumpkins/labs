/**
 * Lightening holes and engraved labels.
 *
 * Both are placed with a distance field: the part (after its joints are cut)
 * is rasterised, each cell gets its distance to the nearest edge, and holes go
 * where that distance is greatest. Circles are placed greedily, biggest first,
 * each keeping `margin` from every edge and slot and `web` from its
 * neighbours, which is the look of a pressed aircraft rib.
 */
import { Path, Pt, Shape, bbox, circle, difference, largest } from './geom2d';
import { textWidth } from './font';
import { Label, Part } from './part';

interface Field {
  w: number;
  h: number;
  cell: number;
  x0: number;
  y0: number;
  /** distance from each cell centre to the nearest edge (in), 0 outside */
  e: Float32Array;
}

function rasterDistance(s: Shape, cell: number): Field {
  const bb = bbox([s.outer]);
  const x0 = bb.minX - cell,
    y0 = bb.minY - cell;
  const w = Math.ceil((bb.maxX - bb.minX) / cell) + 3;
  const h = Math.ceil((bb.maxY - bb.minY) / cell) + 3;
  const inside = new Uint8Array(w * h);
  const paths = [s.outer, ...s.holes];
  const xs: number[] = [];
  for (let j = 0; j < h; j++) {
    const y = y0 + (j + 0.5) * cell;
    xs.length = 0;
    for (const p of paths) {
      for (let i = 0, n = p.length; i < n; i++) {
        const a = p[i],
          b = p[(i + 1) % n];
        if (a[1] <= y !== b[1] <= y) xs.push(a[0] + ((y - a[1]) / (b[1] - a[1])) * (b[0] - a[0]));
      }
    }
    xs.sort((p, q) => p - q);
    for (let k = 0; k + 1 < xs.length; k += 2) {
      const i0 = Math.max(0, Math.ceil((xs[k] - x0) / cell - 0.5));
      const i1 = Math.min(w - 1, Math.floor((xs[k + 1] - x0) / cell - 0.5));
      for (let i = i0; i <= i1; i++) inside[j * w + i] = 1;
    }
  }
  // exact Euclidean distance transform (Felzenszwalb & Huttenlocher)
  const INF = 1e20;
  const f = new Float64Array(Math.max(w, h));
  const d = new Float64Array(Math.max(w, h));
  const v = new Int32Array(Math.max(w, h));
  const z = new Float64Array(Math.max(w, h) + 1);
  const g = new Float64Array(w * h);
  const dt1 = (n: number) => {
    let k = 0;
    v[0] = 0;
    z[0] = -INF;
    z[1] = INF;
    for (let q = 1; q < n; q++) {
      let sx = (f[q] + q * q - (f[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]);
      while (sx <= z[k]) {
        k--;
        sx = (f[q] + q * q - (f[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]);
      }
      k++;
      v[k] = q;
      z[k] = sx;
      z[k + 1] = INF;
    }
    k = 0;
    for (let q = 0; q < n; q++) {
      while (z[k + 1] < q) k++;
      d[q] = (q - v[k]) * (q - v[k]) + f[v[k]];
    }
  };
  for (let i = 0; i < w; i++) {
    for (let j = 0; j < h; j++) f[j] = inside[j * w + i] ? INF : 0;
    dt1(h);
    for (let j = 0; j < h; j++) g[j * w + i] = d[j];
  }
  const e = new Float32Array(w * h);
  for (let j = 0; j < h; j++) {
    for (let i = 0; i < w; i++) f[i] = g[j * w + i];
    dt1(w);
    for (let i = 0; i < w; i++) e[j * w + i] = inside[j * w + i] ? Math.max(0, (Math.sqrt(d[i]) - 0.5) * cell) : 0;
  }
  return { w, h, cell, x0, y0, e };
}

export interface LightenOptions {
  /** min material between a hole and any edge or slot */
  margin: number;
  /** min material between two holes */
  web: number;
  minR: number;
  maxR: number;
  maxHoles?: number;
  /** only place hole centres where this is true (part coords) */
  where?: (p: Pt) => boolean;
  /** part is symmetric about u = 0: place holes for u > 0 and mirror them */
  mirrorU?: boolean;
  /** engrave this id on the part */
  label?: string;
  labelSizes?: number[];
  holes?: boolean;
}

function solid(p: Part): Shape | null {
  return largest(difference(p.base, [...p.cutters, ...p.holes]));
}

/** Place the label, then the lightening holes. Mutates the part. */
export function lighten(p: Part, o: LightenOptions): void {
  const s = solid(p);
  if (!s) return;
  const bb = bbox([s.outer]);
  const areaBB = (bb.maxX - bb.minX) * (bb.maxY - bb.minY);
  const cell = Math.min(0.1, Math.max(0.035, Math.sqrt(areaBB / 45000)));
  const F = rasterDistance(s, cell);
  const { w, h, x0, y0, e } = F;
  const cx = (i: number) => x0 + (i + 0.5) * cell;
  const cy = (j: number) => y0 + (j + 0.5) * cell;
  const at = (x: number, y: number) => {
    const i = Math.floor((x - x0) / cell),
      j = Math.floor((y - y0) / cell);
    return i < 0 || j < 0 || i >= w || j >= h ? 0 : e[j * w + i];
  };
  // allowed hole radius at each cell
  const f = new Float32Array(w * h);
  for (let k = 0; k < f.length; k++) f[k] = e[k] - o.margin;
  const stamp = (c: Pt, r: number) => {
    const reach = r + o.web + o.maxR + cell;
    const i0 = Math.max(0, Math.floor((c[0] - reach - x0) / cell)),
      i1 = Math.min(w - 1, Math.ceil((c[0] + reach - x0) / cell));
    const j0 = Math.max(0, Math.floor((c[1] - reach - y0) / cell)),
      j1 = Math.min(h - 1, Math.ceil((c[1] + reach - y0) / cell));
    for (let j = j0; j <= j1; j++)
      for (let i = i0; i <= i1; i++) {
        const dd = Math.hypot(cx(i) - c[0], cy(j) - c[1]) - r - o.web;
        if (dd < f[j * w + i]) f[j * w + i] = dd;
      }
  };

  // ---- label
  if (o.label) {
    let placed: Label | undefined;
    for (const size of o.labelSizes ?? [0.3, 0.22, 0.16]) {
      const tw = textWidth(o.label, size);
      const need = size / 2 + 0.07;
      const n = Math.max(2, Math.ceil(tw / size) + 1);
      let best = -1,
        bx = 0,
        by = 0,
        ba = 0;
      const stepCells = Math.max(1, Math.round(0.08 / cell));
      for (const ang of [0, Math.PI / 2]) {
        const dx = Math.cos(ang),
          dy = Math.sin(ang);
        for (let j = 0; j < h; j += stepCells)
          for (let i = 0; i < w; i += stepCells) {
            if (e[j * w + i] < need) continue;
            const x = cx(i),
              y = cy(j);
            let m = Infinity;
            for (let q = 0; q < n && m >= need; q++) {
              const t = (q / (n - 1) - 0.5) * tw;
              m = Math.min(m, at(x + t * dx, y + t * dy));
            }
            if (m >= need && m > best + 1e-6) {
              best = m;
              bx = x;
              by = y;
              ba = ang;
            }
          }
      }
      if (best > 0) {
        placed = { text: o.label, at: [bx, by], size, angle: ba };
        const n2 = Math.max(2, Math.ceil(tw / (size * 0.6)) + 1);
        for (let q = 0; q < n2; q++) {
          const t = (q / (n2 - 1) - 0.5) * tw;
          stamp([bx + t * Math.cos(ba), by + t * Math.sin(ba)], size / 2 + 0.05 - o.web + 0.1);
        }
        break;
      }
    }
    p.label = placed;
  }

  if (o.holes === false) return;
  // ---- holes
  if (o.mirrorU || o.where) {
    for (let j = 0; j < h; j++)
      for (let i = 0; i < w; i++) {
        const x = cx(i),
          y = cy(j);
        if (o.mirrorU && x < o.web / 2 + f[j * w + i]) f[j * w + i] = Math.min(f[j * w + i], x - o.web / 2);
        if (o.where && !o.where([x, y])) f[j * w + i] = Math.min(f[j * w + i], 0);
      }
  }
  const out: Path[] = [];
  const max = o.maxHoles ?? 400;
  while (out.length < max) {
    let bi = -1,
      bv = o.minR;
    for (let k = 0; k < f.length; k++)
      if (f[k] > bv + 1e-4) {
        bv = f[k];
        bi = k;
        if (bv >= o.maxR) break;
      }
    if (bi < 0) break;
    const c: Pt = [cx(bi % w), cy(Math.floor(bi / w))];
    const r = Math.min(o.maxR, bv) - cell * 0.5;
    if (r < o.minR) {
      f[bi] = 0;
      continue;
    }
    stamp(c, r);
    f[bi] = -1;
    out.push(circle(c, r, 0.0015));
    if (o.mirrorU) out.push(circle([-c[0], c[1]], r, 0.0015));
  }
  p.holes.push(...out);
}
