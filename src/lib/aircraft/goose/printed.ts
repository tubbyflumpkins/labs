/**
 * 3D-printed parts. Only the engine cowl is printed in v0.1: it is the one
 * shape on the aircraft that flat plywood cannot suggest. It is generated here
 * as a body of revolution so it always matches the firewall and engine plates.
 */
import { GooseModel } from './build';

export interface Mesh {
  /** flat list of triangle vertices, 9 numbers per triangle, in mm */
  tris: Float32Array;
}

/** Outer and inner profile of the cowl: (distance from front lip, radius), model inches. */
export function cowlProfile(m: GooseModel): { outer: [number, number][]; inner: [number, number][] } {
  const { rOuter: R, length: len, lipR, wall } = m.cowl;
  const nose = len * 0.42;
  const outer: [number, number][] = [];
  const inner: [number, number][] = [];
  // nose: part of an ellipse, starting 38 degrees round so it prints lip-down without support
  const a0 = (38 * Math.PI) / 180;
  const n = 28;
  const c0 = Math.cos(a0),
    s0 = Math.sin(a0);
  for (let i = 0; i <= n; i++) {
    const a = a0 + ((Math.PI / 2 - a0) * i) / n;
    const x = (nose * (c0 - Math.cos(a))) / c0;
    const r = lipR + ((R - lipR) * (Math.sin(a) - s0)) / (1 - s0);
    outer.push([x, r]);
  }
  outer.push([len, R * 0.992]);
  for (const [x, r] of outer) inner.push([x, r - wall]);
  // round the lip: the inner wall starts a little behind the front
  inner[0] = [wall * 0.6, inner[0][1] + wall * 0.25];
  return { outer, inner };
}

export function cowlMesh(m: GooseModel, segments = 120): Mesh {
  const { outer, inner } = cowlProfile(m);
  const loop = [...outer, ...inner.slice().reverse()];
  const mm = 25.4;
  const tris: number[] = [];
  const pt = (j: number, i: number): [number, number, number] => {
    const [x, r] = loop[j % loop.length];
    const a = (i / segments) * 2 * Math.PI;
    // print orientation: axis vertical, front lip on the bed
    return [r * Math.cos(a) * mm, r * Math.sin(a) * mm, x * mm];
  };
  for (let j = 0; j < loop.length; j++)
    for (let i = 0; i < segments; i++) {
      const a = pt(j, i),
        b = pt(j + 1, i),
        c = pt(j + 1, i + 1),
        d = pt(j, i + 1);
      tris.push(...a, ...d, ...c, ...a, ...c, ...b);
    }
  return { tris: new Float32Array(tris) };
}

export function stlBinary(mesh: Mesh, name = 'goose'): Uint8Array {
  const n = mesh.tris.length / 9;
  const buf = new ArrayBuffer(84 + n * 50);
  const dv = new DataView(buf);
  for (let i = 0; i < Math.min(79, name.length); i++) dv.setUint8(i, name.charCodeAt(i));
  dv.setUint32(80, n, true);
  let o = 84;
  const t = mesh.tris;
  for (let i = 0; i < n; i++) {
    const p = i * 9;
    const ux = t[p + 3] - t[p],
      uy = t[p + 4] - t[p + 1],
      uz = t[p + 5] - t[p + 2];
    const vx = t[p + 6] - t[p],
      vy = t[p + 7] - t[p + 1],
      vz = t[p + 8] - t[p + 2];
    let nx = uy * vz - uz * vy,
      ny = uz * vx - ux * vz,
      nz = ux * vy - uy * vx;
    const l = Math.hypot(nx, ny, nz) || 1;
    nx /= l;
    ny /= l;
    nz /= l;
    dv.setFloat32(o, nx, true);
    dv.setFloat32(o + 4, ny, true);
    dv.setFloat32(o + 8, nz, true);
    for (let q = 0; q < 9; q++) dv.setFloat32(o + 12 + q * 4, t[p + q], true);
    dv.setUint16(o + 48, 0, true);
    o += 50;
  }
  return new Uint8Array(buf);
}
