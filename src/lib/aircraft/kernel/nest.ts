/**
 * True-shape raster nesting.
 *
 * Each part is rasterised (grown by half the part gap) at a few rotations and
 * dropped into the first free position found scanning along the sheet's long
 * axis. Because the test is per-cell, small parts fall inside ring formers and
 * between curved members, which is where most of an aircraft skeleton's waste
 * would otherwise go. This is a layout to count sheets and to cut from as-is;
 * a CAM nester can always be run on the individual part files instead.
 */
import { Path, Pt, Shape, bbox, rotate, translate } from './geom2d';

export interface NestItem {
  id: string;
  shape: Shape;
  /** Extra closed paths that travel with the part (none needed for packing). */
  allowRotate?: boolean;
  /** Stock key: items only share a sheet with the same key. */
  stock: string;
}

export interface Placement {
  id: string;
  sheet: number;
  stock: string;
  /** Rotation (radians) applied about the origin, then translation. */
  angle: number;
  dx: number;
  dy: number;
}

export interface NestOptions {
  sheetW: number; // long axis
  sheetH: number;
  margin: number; // keep-out at sheet edge
  gap: number; // min distance between parts
  cell?: number; // raster cell (in)
  rotations?: number[]; // radians
  stride?: number; // scan step in cells
}

export interface NestResult {
  placements: Placement[];
  sheets: { stock: string; index: number; used: number }[];
  unplaced: string[];
}

interface Raster {
  w: number; // cells
  h: number;
  rows: Uint32Array; // h * words
  words: number;
  /** offset from raster origin (cell 0,0 lower-left) to part-local origin after rotation */
  ox: number;
  oy: number;
  angle: number;
  /** first and last set cell in each row (for quick reject) */
  cells: number;
}

function rasterize(shape: Shape, angle: number, cell: number, grow: number): Raster {
  const outer = rotate(shape.outer, angle);
  const holes = shape.holes.map((h) => rotate(h, angle));
  const bb = bbox([outer]);
  const pad = grow + cell;
  const minX = bb.minX - pad,
    minY = bb.minY - pad;
  const w = Math.ceil((bb.maxX - bb.minX + 2 * pad) / cell);
  const h = Math.ceil((bb.maxY - bb.minY + 2 * pad) / cell);
  const words = Math.ceil(w / 32);
  const fill = new Uint8Array(w * h);
  // scanline fill (even-odd over outer + holes)
  const paths = [outer, ...holes];
  for (let j = 0; j < h; j++) {
    const y = minY + (j + 0.5) * cell;
    const xs: number[] = [];
    for (const p of paths)
      for (let i = 0; i < p.length; i++) {
        const a = p[i],
          b = p[(i + 1) % p.length];
        if (a[1] > y !== b[1] > y) xs.push(a[0] + ((y - a[1]) / (b[1] - a[1])) * (b[0] - a[0]));
      }
    xs.sort((x, z) => x - z);
    for (let k = 0; k + 1 < xs.length; k += 2) {
      const i0 = Math.max(0, Math.floor((xs[k] - minX) / cell));
      const i1 = Math.min(w - 1, Math.floor((xs[k + 1] - minX) / cell));
      for (let i = i0; i <= i1; i++) fill[j * w + i] = 1;
    }
  }
  // also mark boundary cells so thin features are never missed
  for (const p of paths)
    for (let i = 0; i < p.length; i++) {
      const a = p[i],
        b = p[(i + 1) % p.length];
      const n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / (cell * 0.5)));
      for (let k = 0; k <= n; k++) {
        const x = a[0] + ((b[0] - a[0]) * k) / n,
          y = a[1] + ((b[1] - a[1]) * k) / n;
        const ci = Math.floor((x - minX) / cell),
          cj = Math.floor((y - minY) / cell);
        if (ci >= 0 && cj >= 0 && ci < w && cj < h) fill[cj * w + ci] = 1;
      }
    }
  // dilate by grow (in cells) with a square-ish structuring element in two passes
  const r = Math.ceil(grow / cell);
  let cur = fill;
  if (r > 0) {
    const tmp = new Uint8Array(w * h);
    for (let j = 0; j < h; j++)
      for (let i = 0; i < w; i++) {
        if (!cur[j * w + i]) continue;
        const a = Math.max(0, i - r),
          b = Math.min(w - 1, i + r);
        for (let k = a; k <= b; k++) tmp[j * w + k] = 1;
      }
    const out = new Uint8Array(w * h);
    for (let j = 0; j < h; j++)
      for (let i = 0; i < w; i++) {
        if (!tmp[j * w + i]) continue;
        const a = Math.max(0, j - r),
          b = Math.min(h - 1, j + r);
        for (let k = a; k <= b; k++) out[k * w + i] = 1;
      }
    cur = out;
  }
  const rows = new Uint32Array(h * words);
  let cells = 0;
  for (let j = 0; j < h; j++)
    for (let i = 0; i < w; i++)
      if (cur[j * w + i]) {
        rows[j * words + (i >> 5)] |= 1 << (i & 31);
        cells++;
      }
  return { w, h, rows, words, ox: -minX, oy: -minY, angle, cells };
}

class SheetGrid {
  W: number;
  H: number;
  words: number;
  rows: Uint32Array;
  used = 0;
  constructor(W: number, H: number) {
    this.W = W;
    this.H = H;
    this.words = Math.ceil(W / 32) + 1;
    this.rows = new Uint32Array(H * this.words);
  }
  fits(r: Raster, x: number, y: number): boolean {
    const sh = x & 31,
      w0 = x >> 5;
    for (let j = 0; j < r.h; j++) {
      const base = (y + j) * this.words + w0;
      const rb = j * r.words;
      let carry = 0;
      for (let k = 0; k < r.words; k++) {
        const v = r.rows[rb + k];
        const lo = ((v << sh) | carry) >>> 0;
        carry = sh ? v >>> (32 - sh) : 0;
        if (this.rows[base + k] & lo) return false;
      }
      if (carry && this.rows[base + r.words] & carry) return false;
    }
    return true;
  }
  place(r: Raster, x: number, y: number) {
    const sh = x & 31,
      w0 = x >> 5;
    for (let j = 0; j < r.h; j++) {
      const base = (y + j) * this.words + w0;
      const rb = j * r.words;
      let carry = 0;
      for (let k = 0; k < r.words; k++) {
        const v = r.rows[rb + k];
        this.rows[base + k] |= ((v << sh) | carry) >>> 0;
        carry = sh ? v >>> (32 - sh) : 0;
      }
      if (carry) this.rows[base + r.words] |= carry;
    }
    this.used += r.cells;
  }
}

export function nest(items: NestItem[], o: NestOptions): NestResult {
  const cell = o.cell ?? 0.125;
  const rots = o.rotations ?? [0, Math.PI / 2, Math.PI, -Math.PI / 2];
  const W = Math.floor((o.sheetW - 2 * o.margin) / cell);
  const H = Math.floor((o.sheetH - 2 * o.margin) / cell);
  const grow = o.gap / 2;
  const stride = o.stride ?? 2;

  const byStock = new Map<string, NestItem[]>();
  for (const it of items) {
    if (!byStock.has(it.stock)) byStock.set(it.stock, []);
    byStock.get(it.stock)!.push(it);
  }

  const placements: Placement[] = [];
  const sheetsOut: NestResult['sheets'] = [];
  const unplaced: string[] = [];

  for (const [stock, list] of byStock) {
    const prepared = list.map((it) => {
      const bb = bbox([it.shape.outer]);
      const dx = bb.maxX - bb.minX,
        dy = bb.maxY - bb.minY;
      return { it, long: Math.max(dx, dy), areaBB: dx * dy };
    });
    // Long members first (they only fit a few ways), then by footprint, so the
    // big ring frames go down before the small parts that can sit inside them.
    const longLimit = 0.45 * o.sheetW;
    prepared.sort((a, b) => {
      const la = a.long > longLimit ? 1 : 0,
        lb = b.long > longLimit ? 1 : 0;
      if (la !== lb) return lb - la;
      return la ? b.long - a.long : b.areaBB - a.areaBB;
    });
    const grids: SheetGrid[] = [];
    // per-sheet scan hints: lowest x at which anything might still fit, per size class
    for (const { it } of prepared) {
      const rasters: Raster[] = [];
      for (const ang of it.allowRotate === false ? [0] : rots) {
        const r = rasterize(it.shape, ang, cell, grow);
        if (r.w <= W && r.h <= H) rasters.push(r);
      }
      if (!rasters.length) {
        unplaced.push(it.id);
        continue;
      }
      let done = false;
      for (let s = 0; !done; s++) {
        if (s >= grids.length) grids.push(new SheetGrid(W, H));
        const g = grids[s];
        let best: { r: Raster; x: number; y: number } | null = null;
        for (const r of rasters) {
          // scan x outer (fill sheet along its length), y inner
          let found = false;
          for (let x = 0; x <= W - r.w && !found; x += stride) {
            if (best && x >= best.x) break;
            for (let y = 0; y <= H - r.h; y += stride) {
              if (g.fits(r, x, y)) {
                if (!best || x < best.x || (x === best.x && y < best.y)) best = { r, x, y };
                found = true;
                break;
              }
            }
          }
        }
        if (best) {
          g.place(best.r, best.x, best.y);
          placements.push({
            id: it.id,
            sheet: s,
            stock,
            angle: best.r.angle,
            dx: o.margin + best.x * cell + best.r.ox,
            dy: o.margin + best.y * cell + best.r.oy,
          });
          done = true;
        } else if (s > 40) {
          unplaced.push(it.id);
          done = true;
        }
      }
    }
    grids.forEach((g, i) => sheetsOut.push({ stock, index: i, used: (g.used * cell * cell) / (o.sheetW * o.sheetH) }));
  }
  return { placements, sheets: sheetsOut, unplaced };
}

export function applyPlacement(p: Path, pl: Placement): Path {
  return translate(rotate(p, pl.angle), [pl.dx, pl.dy]);
}

export function applyPlacementPt(q: Pt, pl: Placement): Pt {
  const cs = Math.cos(pl.angle),
    sn = Math.sin(pl.angle);
  return [q[0] * cs - q[1] * sn + pl.dx, q[0] * sn + q[1] * cs + pl.dy];
}
