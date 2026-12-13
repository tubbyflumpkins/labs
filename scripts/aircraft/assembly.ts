/**
 * Assembly analysis: for every part, the direction it must travel to seat each
 * of its lap joints (world axes: x aft, y starboard, z up). A part whose joints
 * all want the same direction drops straight in; one with differing directions
 * needs its mates added in order, or sprung into place.
 * Usage: npx tsx scripts/aircraft/assembly.ts [partId ...]
 */
import { GOOSE_DEFAULTS, buildGoose } from '../../src/lib/aircraft/goose';

const m = buildGoose(GOOSE_DEFAULTS);
const only = process.argv.slice(2);
const name = (d: number[]) => {
  const ax = ['aft', 'stbd', 'up'],
    neg = ['fwd', 'port', 'down'];
  let s = '';
  d.forEach((v, i) => {
    if (Math.abs(v) > 0.2) s += (s ? '+' : '') + (v > 0 ? ax[i] : neg[i]) + (Math.abs(v) < 0.98 ? `(${v.toFixed(2)})` : '');
  });
  return s || '?';
};
for (const q of m.parts) {
  if (only.length && !only.some((o) => q.id.startsWith(o))) continue;
  const by = new Map<string, string[]>();
  for (const j of q.joints) {
    let key: string;
    if (j.kind !== 'lap') key = j.kind;
    else {
      const du = j.a[0] - j.b[0],
        dv = j.a[1] - j.b[1],
        len = Math.hypot(du, dv) || 1;
      const d = [0, 1, 2].map((i) => (du * q.frame.u[i] + dv * q.frame.v[i]) / len);
      key = name(d);
    }
    by.set(key, [...(by.get(key) ?? []), j.mate]);
  }
  console.log(q.id.padEnd(7), [...by].map(([k, v]) => `${k}: ${[...new Set(v)].join(' ')}`).join('  |  '));
}
