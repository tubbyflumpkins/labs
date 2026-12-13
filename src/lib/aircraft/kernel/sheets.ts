/** Nest cut parts onto sheets and write them out as SVG and DXF. */
import { Path, Pt, Shape } from './geom2d';
import { strokeText } from './font';
import { Placement, applyPlacement, nest } from './nest';
import type { Label } from './part';

export interface SheetItem {
  id: string;
  name: string;
  shape: Shape;
  label?: Label;
  marks: Path[];
  qty: number;
  stock: string;
}

export interface PlacedItem {
  item: SheetItem;
  copy: number;
  outer: Path;
  holes: Path[];
  engrave: Path[];
}

export interface Sheet {
  index: number;
  stock: string;
  w: number;
  h: number;
  items: PlacedItem[];
  /** fraction of the sheet covered by parts */
  used: number;
}

export interface SheetOptions {
  sheetL: number;
  sheetW: number;
  margin: number;
  gap: number;
  cell?: number;
  stride?: number;
}

export function layoutSheets(items: SheetItem[], o: SheetOptions): { sheets: Sheet[]; unplaced: string[] } {
  const flat: { key: string; item: SheetItem; copy: number }[] = [];
  for (const item of items) for (let c = 0; c < item.qty; c++) flat.push({ key: `${item.id}#${c}`, item, copy: c });
  const res = nest(
    flat.map((f) => ({ id: f.key, shape: f.item.shape, stock: f.item.stock })),
    { sheetW: o.sheetL, sheetH: o.sheetW, margin: o.margin, gap: o.gap, cell: o.cell, stride: o.stride },
  );
  const byKey = new Map(flat.map((f) => [f.key, f]));
  const sheets: Sheet[] = res.sheets.map((s) => ({ index: s.index, stock: s.stock, w: o.sheetL, h: o.sheetW, items: [], used: s.used }));
  const find = (pl: Placement) => sheets.find((s) => s.stock === pl.stock && s.index === pl.sheet)!;
  for (const pl of res.placements) {
    const f = byKey.get(pl.id)!;
    const engrave: Path[] = [];
    if (f.item.label) engrave.push(...strokeText(f.item.label.text, f.item.label.at, f.item.label.size, f.item.label.angle));
    engrave.push(...f.item.marks);
    find(pl).items.push({
      item: f.item,
      copy: f.copy,
      outer: applyPlacement(f.item.shape.outer, pl),
      holes: f.item.shape.holes.map((h) => applyPlacement(h, pl)),
      engrave: engrave.map((e) => applyPlacement(e, pl)),
    });
  }
  return { sheets, unplaced: res.unplaced.map((u) => u.split('#')[0]) };
}

const d = (p: Path, h: number, close: boolean) => 'M' + p.map(([x, y]) => `${x.toFixed(3)},${(h - y).toFixed(3)}`).join('L') + (close ? 'Z' : '');

/** One sheet, true size in inches. Layers: cut-outside, cut-inside, engrave. */
export function sheetSvg(s: Sheet, opts: { title?: string; preview?: boolean } = {}): string {
  const sw = opts.preview ? 0.05 : 0.01;
  const outside = s.items.map((it) => `<path d="${d(it.outer, s.h, true)}"/>`).join('');
  const inside = s.items.map((it) => it.holes.map((h) => `<path d="${d(h, s.h, true)}"/>`).join('')).join('');
  const engrave = s.items.map((it) => it.engrave.map((e) => `<path d="${d(e, s.h, false)}"/>`).join('')).join('');
  const fill = opts.preview
    ? s.items.map((it) => `<path d="${d(it.outer, s.h, true)}${it.holes.map((h) => d(h, s.h, true)).join('')}" fill="#e8d9b5" fill-rule="evenodd" stroke="none"/>`).join('')
    : '';
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${s.w}in" height="${s.h}in" viewBox="0 0 ${s.w} ${s.h}">
${opts.title ? `<title>${opts.title}</title>` : ''}
<g id="sheet" fill="${opts.preview ? '#fbf8f0' : 'none'}" stroke="#999" stroke-width="${sw}"><rect x="0" y="0" width="${s.w}" height="${s.h}"/></g>
${fill}
<g id="engrave" fill="none" stroke="#d00000" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round">${engrave}</g>
<g id="cut-inside" fill="none" stroke="#0050d0" stroke-width="${sw}">${inside}</g>
<g id="cut-outside" fill="none" stroke="#000000" stroke-width="${sw}">${outside}</g>
</svg>`;
}

/** Minimal ASCII DXF (R12 polylines), inches, y up. */
export function dxf(entities: { layer: string; path: Path; closed: boolean }[]): string {
  const out: string[] = ['0', 'SECTION', '2', 'HEADER', '9', '$INSUNITS', '70', '1', '0', 'ENDSEC', '0', 'SECTION', '2', 'TABLES', '0', 'TABLE', '2', 'LAYER'];
  const layers = [...new Set(entities.map((e) => e.layer))];
  const color: Record<string, number> = { CUT_OUTSIDE: 7, CUT_INSIDE: 5, ENGRAVE: 1, SHEET: 8 };
  for (const l of layers) out.push('0', 'LAYER', '2', l, '70', '0', '62', String(color[l] ?? 7), '6', 'CONTINUOUS');
  out.push('0', 'ENDTAB', '0', 'ENDSEC', '0', 'SECTION', '2', 'ENTITIES');
  for (const e of entities) {
    out.push('0', 'POLYLINE', '8', e.layer, '66', '1', '70', e.closed ? '1' : '0');
    for (const [x, y] of e.path) out.push('0', 'VERTEX', '8', e.layer, '10', x.toFixed(4), '20', y.toFixed(4));
    out.push('0', 'SEQEND');
  }
  out.push('0', 'ENDSEC', '0', 'EOF');
  return out.join('\n');
}

export function sheetDxf(s: Sheet): string {
  const ents: { layer: string; path: Path; closed: boolean }[] = [
    { layer: 'SHEET', path: [[0, 0], [s.w, 0], [s.w, s.h], [0, s.h]] as Pt[], closed: true },
  ];
  for (const it of s.items) {
    ents.push({ layer: 'CUT_OUTSIDE', path: it.outer, closed: true });
    for (const h of it.holes) ents.push({ layer: 'CUT_INSIDE', path: h, closed: true });
    for (const e of it.engrave) ents.push({ layer: 'ENGRAVE', path: e, closed: false });
  }
  return dxf(ents);
}
