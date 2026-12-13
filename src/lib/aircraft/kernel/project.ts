/** Orthographic wireframe drawings of an assembled set of parts, as SVG. */
import { Part } from './part';
import { V3 } from './vec3';

export interface View {
  /** screen right and screen up, as world vectors */
  right: V3;
  up: V3;
}
export const VIEWS: Record<string, View> = {
  side: { right: [1, 0, 0], up: [0, 0, 1] },
  top: { right: [0, 1, 0], up: [-1, 0, 0] },
  plan: { right: [1, 0, 0], up: [0, 1, 0] },
  front: { right: [0, 1, 0], up: [0, 0, 1] },
  iso: { right: [0.82, -0.57, 0], up: [-0.25, -0.36, 0.9] },
  iso2: { right: [0.6, 0.8, 0], up: [-0.38, 0.28, 0.88] },
};

const GROUP_COLOR: Record<string, string> = {
  hull: '#2C2C2C',
  wing: '#1f5fa8',
  tail: '#7a3fa0',
  nacelle: '#b3541e',
  float: '#2f7d32',
  prop: '#8a6d1a',
};

export interface Projected {
  paths: string[];
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

export function projectParts(parts: Part[], view: View, filter?: (p: Part) => boolean): { svgBody: string; box: [number, number, number, number] } {
  let minX = Infinity,
    minY = Infinity,
    maxX = -Infinity,
    maxY = -Infinity;
  const out: string[] = [];
  for (const p of parts) {
    if (filter && !filter(p)) continue;
    for (const m of p.mirror ? [1, -1] : [1]) {
      const f = p.frame;
      const pr = (a: number, b: number): [number, number] => {
        const w: V3 = [f.o[0] + a * f.u[0] + b * f.v[0], m * (f.o[1] + a * f.u[1] + b * f.v[1]), f.o[2] + a * f.u[2] + b * f.v[2]];
        const sx = w[0] * view.right[0] + w[1] * view.right[1] + w[2] * view.right[2];
        const sy = -(w[0] * view.up[0] + w[1] * view.up[1] + w[2] * view.up[2]);
        if (sx < minX) minX = sx;
        if (sx > maxX) maxX = sx;
        if (sy < minY) minY = sy;
        if (sy > maxY) maxY = sy;
        return [sx, sy];
      };
      let d = '';
      for (const path of [p.shape.outer, ...p.shape.holes]) {
        d += 'M' + path.map(([a, b]) => pr(a, b).map((v) => v.toFixed(2)).join(',')).join('L') + 'Z';
      }
      const c = GROUP_COLOR[p.group] ?? '#444';
      out.push(`<path d="${d}" fill="${c}" fill-opacity="0.10" fill-rule="evenodd" stroke="${c}" stroke-width="0.035"/>`);
    }
  }
  return { svgBody: out.join('\n'), box: [minX, minY, maxX, maxY] };
}

export function viewSvg(parts: Part[], viewName: string, pxPerIn = 16, filter?: (p: Part) => boolean): string {
  const { svgBody, box } = projectParts(parts, VIEWS[viewName], filter);
  const pad = 1;
  const w = box[2] - box[0] + 2 * pad,
    h = box[3] - box[1] + 2 * pad;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${box[0] - pad} ${box[1] - pad} ${w} ${h}" width="${Math.round(w * pxPerIn)}" height="${Math.round(h * pxPerIn)}"><rect x="${box[0] - pad}" y="${box[1] - pad}" width="${w}" height="${h}" fill="#F5F5F0"/>${svgBody}</svg>`;
}
