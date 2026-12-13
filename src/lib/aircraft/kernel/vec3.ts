export type V3 = [number, number, number];

export const v3 = (x: number, y: number, z: number): V3 => [x, y, z];
export const add3 = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const sub3 = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const mul3 = (a: V3, s: number): V3 => [a[0] * s, a[1] * s, a[2] * s];
export const dot3 = (a: V3, b: V3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross3 = (a: V3, b: V3): V3 => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
export const len3 = (a: V3): number => Math.hypot(a[0], a[1], a[2]);
export const norm3 = (a: V3): V3 => {
  const l = len3(a) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};

/**
 * A part's placement: local 2D point (a, b) maps to o + a*u + b*v.
 * u and v are orthonormal; n = u x v is the sheet normal. The part occupies
 * +-thickness/2 either side of the plane.
 */
export interface Frame {
  o: V3;
  u: V3;
  v: V3;
}

export const frameNormal = (f: Frame): V3 => cross3(f.u, f.v);
export const toWorld = (f: Frame, a: number, b: number): V3 => [
  f.o[0] + a * f.u[0] + b * f.v[0],
  f.o[1] + a * f.u[1] + b * f.v[1],
  f.o[2] + a * f.u[2] + b * f.v[2],
];
export const toLocal = (f: Frame, p: V3): [number, number] => {
  const d = sub3(p, f.o);
  return [dot3(d, f.u), dot3(d, f.v)];
};
