export { buildGoose } from './build';
export type { GooseModel, CutPart } from './build';
export { GOOSE_DEFAULTS, SCALE_PRESETS } from './params';
export type { GooseParams } from './params';
export { cowlMesh, cowlProfile, stlBinary } from './printed';
import { layoutSheets, Sheet } from '../kernel/sheets';
import { GooseModel } from './build';

/** Nest the cut list onto sheets of the size given in the parameters. */
export function nestGoose(m: GooseModel): { sheets: Sheet[]; unplaced: string[] } {
  const p = m.params;
  return layoutSheets(
    m.cutParts.map((c) => ({ id: c.id, name: c.name, shape: c.shape, label: c.label, marks: c.marks, qty: c.qty, stock: 'ply' })),
    { sheetL: p.sheetL, sheetW: p.sheetW, margin: p.sheetMargin, gap: p.partGap },
  );
}
