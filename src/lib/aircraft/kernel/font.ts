/**
 * Minimal single-stroke font for engraving part numbers. Glyphs live on a
 * 4 x 6 grid; strokes separated by '|', points by spaces.
 */
import { Path, Pt } from './geom2d';

const O = '1,0 0,1 0,5 1,6 3,6 4,5 4,1 3,0 1,0';
const P = '0,0 0,6 3,6 4,5 4,4 3,3 0,3';
const GLYPHS: Record<string, string> = {
  A: '0,0 2,6 4,0|0.7,2 3.3,2',
  B: '0,0 0,6 3,6 4,5 4,4 3,3 0,3|3,3 4,2 4,1 3,0 0,0',
  C: '4,5 3,6 1,6 0,5 0,1 1,0 3,0 4,1',
  D: '0,0 0,6 2.5,6 4,4.5 4,1.5 2.5,0 0,0',
  E: '4,6 0,6 0,0 4,0|0,3 3,3',
  F: '4,6 0,6 0,0|0,3 3,3',
  G: '4,5 3,6 1,6 0,5 0,1 1,0 3,0 4,1 4,3 2,3',
  H: '0,0 0,6|4,0 4,6|0,3 4,3',
  I: '1,0 3,0|2,0 2,6|1,6 3,6',
  J: '0,1 1,0 3,0 4,1 4,6',
  K: '0,0 0,6|4,6 0,2.5|1.3,3.6 4,0',
  L: '0,6 0,0 4,0',
  M: '0,0 0,6 2,3 4,6 4,0',
  N: '0,0 0,6 4,0 4,6',
  O,
  P,
  Q: `${O}|2.5,1.5 4,0`,
  R: `${P}|2,3 4,0`,
  S: '4,5 3,6 1,6 0,5 0,4 1,3 3,3 4,2 4,1 3,0 1,0 0,1',
  T: '0,6 4,6|2,6 2,0',
  U: '0,6 0,1 1,0 3,0 4,1 4,6',
  V: '0,6 2,0 4,6',
  W: '0,6 1,0 2,4 3,0 4,6',
  X: '0,0 4,6|0,6 4,0',
  Y: '0,6 2,3 4,6|2,3 2,0',
  Z: '0,6 4,6 0,0 4,0',
  '0': `${O}`,
  '1': '1,5 2,6 2,0|1,0 3,0',
  '2': '0,5 1,6 3,6 4,5 4,4 0,0 4,0',
  '3': '0,5 1,6 3,6 4,5 4,4 3,3 1.5,3|3,3 4,2 4,1 3,0 1,0 0,1',
  '4': '3,0 3,6 0,2 4,2',
  '5': '4,6 0,6 0,3.5 3,3.5 4,2.5 4,1 3,0 1,0 0,1',
  '6': '3.5,6 1.5,6 0,4.5 0,1 1,0 3,0 4,1 4,2.5 3,3.5 1,3.5 0,2.5',
  '7': '0,6 4,6 1.5,0',
  '8': '1,3 0,4 0,5 1,6 3,6 4,5 4,4 3,3 1,3 0,2 0,1 1,0 3,0 4,1 4,2 3,3',
  '9': '4,3.5 3,2.5 1,2.5 0,3.5 0,5 1,6 3,6 4,5 4,1.5 2.5,0 0.5,0',
  '-': '0.5,3 3.5,3',
  '.': '1.8,0 2.2,0 2.2,0.4 1.8,0.4 1.8,0',
  '/': '0,0 4,6',
  '+': '0.5,3 3.5,3|2,1.5 2,4.5',
  ' ': '',
};

const ADV = 5.5;

const parsed: Record<string, Path[]> = {};
for (const [ch, def] of Object.entries(GLYPHS)) {
  parsed[ch] = def
    ? def.split('|').map((s) =>
        s
          .trim()
          .split(/\s+/)
          .map((q) => q.split(',').map(Number) as Pt),
      )
    : [];
}

export function textWidth(text: string, size: number): number {
  return ((text.length * ADV - 1.5) * size) / 6;
}

/**
 * Stroke text as open polylines. `at` is the centre of the text block, `size`
 * the cap height, `angle` in radians.
 */
export function strokeText(text: string, at: Pt, size: number, angle = 0): Path[] {
  const k = size / 6;
  const w = textWidth(text, size);
  const cs = Math.cos(angle),
    sn = Math.sin(angle);
  const out: Path[] = [];
  let x = -w / 2;
  for (const ch of text.toUpperCase()) {
    const g = parsed[ch] ?? parsed['-'];
    for (const stroke of g) {
      out.push(
        stroke.map(([gx, gy]) => {
          const lx = x + gx * k,
            ly = gy * k - size / 2;
          return [at[0] + lx * cs - ly * sn, at[1] + lx * sn + ly * cs] as Pt;
        }),
      );
    }
    x += ADV * k;
  }
  return out;
}
