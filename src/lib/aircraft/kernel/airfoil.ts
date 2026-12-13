/**
 * NACA 4-digit thickness distribution with either a symmetric section or the
 * NACA 230 (5-digit, design CL 0.3, max camber at 15% chord) mean line used on
 * the Grumman Goose wing (23015 root, 23009 tip).
 */
import { Path, Pt } from './geom2d';

export type CamberLine = 'symmetric' | '230';

/** Half-thickness at chordwise x (0..1) for thickness ratio t. Closed TE. */
export function nacaThickness(x: number, t: number): number {
  const xc = Math.max(0, Math.min(1, x));
  return (
    5 *
    t *
    (0.2969 * Math.sqrt(xc) - 0.126 * xc - 0.3516 * xc * xc + 0.2843 * xc * xc * xc - 0.1036 * xc * xc * xc * xc)
  );
}

/** NACA 230 mean line: returns [yc, dyc/dx]. */
export function camber230(x: number): [number, number] {
  const r = 0.2025,
    k1 = 15.957;
  if (x < r) {
    const yc = (k1 / 6) * (x * x * x - 3 * r * x * x + r * r * (3 - r) * x);
    const dy = (k1 / 6) * (3 * x * x - 6 * r * x + r * r * (3 - r));
    return [yc, dy];
  }
  const yc = ((k1 * r * r * r) / 6) * (1 - x);
  const dy = (-k1 * r * r * r) / 6;
  return [yc, dy];
}

export interface AirfoilSurface {
  /** Upper surface z at chord fraction x (unit chord). */
  upper: (x: number) => number;
  lower: (x: number) => number;
}

/**
 * Upper / lower surface heights as functions of chord fraction (unit chord).
 * Thickness is applied perpendicular to the camber line as NACA specifies; we
 * tabulate and interpolate so callers can ask for z at an exact x (needed for
 * spar heights and slot depths).
 */
export function airfoilSurface(t: number, line: CamberLine, n = 160): AirfoilSurface {
  const xu: number[] = [],
    zu: number[] = [],
    xl: number[] = [],
    zl: number[] = [];
  for (let i = 0; i <= n; i++) {
    const beta = (i / n) * Math.PI;
    const x = (1 - Math.cos(beta)) / 2;
    const yt = nacaThickness(x, t);
    const [yc, dy] = line === '230' ? camber230(x) : [0, 0];
    const th = Math.atan(dy);
    xu.push(x - yt * Math.sin(th));
    zu.push(yc + yt * Math.cos(th));
    xl.push(x + yt * Math.sin(th));
    zl.push(yc - yt * Math.cos(th));
  }
  const interp = (xs: number[], zs: number[]) => (x: number) => {
    if (x <= xs[0]) return zs[0];
    if (x >= xs[xs.length - 1]) return zs[zs.length - 1];
    let i = 0,
      j = xs.length - 1;
    while (j - i > 1) {
      const k = (i + j) >> 1;
      if (xs[k] <= x) i = k;
      else j = k;
    }
    const u = (x - xs[i]) / (xs[j] - xs[i] || 1);
    return zs[i] + (zs[j] - zs[i]) * u;
  };
  // the upper table can dip slightly negative in x at the nose; make monotone
  for (let i = 1; i < xu.length; i++) if (xu[i] <= xu[i - 1]) xu[i] = xu[i - 1] + 1e-9;
  for (let i = 1; i < xl.length; i++) if (xl[i] <= xl[i - 1]) xl[i] = xl[i - 1] + 1e-9;
  return { upper: interp(xu, zu), lower: interp(xl, zl) };
}

/**
 * Closed airfoil outline for a unit chord: starts at the trailing edge, runs
 * forward along the upper surface, around the nose and back along the lower
 * surface. x is chordwise (0 = LE), y is up. Clockwise in a y-up frame.
 */
export function airfoilOutline(t: number, line: CamberLine, n = 90): Path {
  const up: Pt[] = [],
    lo: Pt[] = [];
  for (let i = 0; i <= n; i++) {
    const beta = (i / n) * Math.PI;
    const x = (1 - Math.cos(beta)) / 2;
    const yt = nacaThickness(x, t);
    const [yc, dy] = line === '230' ? camber230(x) : [0, 0];
    const th = Math.atan(dy);
    up.push([x - yt * Math.sin(th), yc + yt * Math.cos(th)]);
    lo.push([x + yt * Math.sin(th), yc - yt * Math.cos(th)]);
  }
  // TE -> LE along upper, then LE -> TE along lower (skip duplicate LE / TE)
  return [...up.slice().reverse(), ...lo.slice(1, -1)];
}
