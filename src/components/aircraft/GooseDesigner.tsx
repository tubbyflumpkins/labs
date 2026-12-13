'use client';

import { useEffect, useMemo, useState } from 'react';
import dynamic from 'next/dynamic';
import { GOOSE_DEFAULTS, SCALE_PRESETS, buildGoose, cowlMesh, nestGoose, stlBinary } from '@/lib/aircraft/goose';
import type { GooseModel, GooseParams } from '@/lib/aircraft/goose';
import { bbox } from '@/lib/aircraft/kernel/geom2d';
import { sheetDxf, sheetSvg } from '@/lib/aircraft/kernel/sheets';
import type { Sheet } from '@/lib/aircraft/kernel/sheets';
import { findCollisions } from '@/lib/aircraft/kernel/check';

const ModelViewer = dynamic(() => import('./ModelViewer'), { ssr: false });

const GROUPS = ['hull', 'wing', 'tail', 'nacelle', 'float', 'prop'];
const ACCENT = '#4a9b4e';
const muted = 'rgba(44,44,44,0.6)';

const ftIn = (inches: number) => {
  const ft = Math.floor(inches / 12);
  const r = inches - ft * 12;
  return `${ft} ft ${r.toFixed(1)} in`;
};

function download(name: string, data: string | Uint8Array, type: string) {
  const blob = new Blob([data as BlobPart], { type });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

function Num({
  label,
  value,
  onChange,
  step,
  min,
  max,
  unit,
  hint,
}: {
  label: string;
  value: number;
  onChange: (v: number) => void;
  step: number;
  min: number;
  max: number;
  unit?: string;
  hint?: string;
}) {
  return (
    <label style={{ display: 'block', marginBottom: '14px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '13px', marginBottom: '4px' }}>
        <span style={{ fontWeight: 500 }}>{label}</span>
        <span style={{ color: muted }}>
          {value}
          {unit ? ` ${unit}` : ''}
        </span>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        style={{ width: '100%', accentColor: ACCENT }}
      />
      {hint && <div style={{ fontSize: '11px', color: muted, marginTop: '2px', lineHeight: 1.4 }}>{hint}</div>}
    </label>
  );
}

const btn: React.CSSProperties = {
  fontSize: '12px',
  fontWeight: 500,
  padding: '6px 10px',
  borderRadius: '6px',
  border: '1px solid rgba(44,44,44,0.2)',
  background: '#fff',
  cursor: 'pointer',
};

export default function GooseDesigner() {
  const [params, setParams] = useState<GooseParams>(GOOSE_DEFAULTS);
  const [model, setModel] = useState<GooseModel | null>(null);
  const [sheets, setSheets] = useState<Sheet[] | null>(null);
  const [unplaced, setUnplaced] = useState<string[]>([]);
  const [collisions, setCollisions] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(true);
  const [hidden, setHidden] = useState<Record<string, boolean>>({});
  const [colorByGroup, setColorByGroup] = useState(false);
  const [showCowl, setShowCowl] = useState(true);
  const [showCords, setShowCords] = useState(true);
  const set = <K extends keyof GooseParams>(key: K, v: GooseParams[K]) => setParams((p) => ({ ...p, [key]: v }));

  // rebuild shortly after the last change; nesting follows in a second step
  useEffect(() => {
    setBusy(true);
    const id = setTimeout(() => {
      try {
        const m = buildGoose(params);
        setModel(m);
        setError(null);
        setSheets(null);
        setCollisions(null);
        setTimeout(() => {
          try {
            const n = nestGoose(m);
            setSheets(n.sheets);
            setUnplaced(n.unplaced);
            setCollisions(findCollisions(m.parts).length);
          } catch (e) {
            setError(String(e));
          }
          setBusy(false);
        }, 30);
      } catch (e) {
        setError(String(e));
        setBusy(false);
      }
    }, 250);
    return () => clearTimeout(id);
  }, [params]);

  const rows = useMemo(() => {
    if (!model) return [];
    return model.cutParts.map((c) => {
      const b = bbox([c.shape.outer]);
      return { id: c.id, name: c.name, group: c.group, qty: c.qty, w: b.maxX - b.minX, h: b.maxY - b.minY };
    });
  }, [model]);

  const tag = `goose-1to${params.scale}`;
  const mm = (params.t * 25.4).toFixed(1);

  return (
    <div>
      <div style={{ display: 'grid', gridTemplateColumns: '280px 1fr', gap: '32px', alignItems: 'start' }}>
        {/* ---------------- controls */}
        <div>
          <div style={{ fontSize: '12px', fontWeight: 600, color: muted, textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: '12px' }}>Size</div>
          <label style={{ display: 'block', marginBottom: '14px' }}>
            <div style={{ fontSize: '13px', fontWeight: 500, marginBottom: '4px' }}>Scale</div>
            <select
              value={params.scale}
              onChange={(e) => set('scale', Number(e.target.value))}
              style={{ width: '100%', padding: '6px', fontSize: '13px', border: '1px solid rgba(44,44,44,0.2)', borderRadius: '6px', background: '#fff' }}
            >
              {SCALE_PRESETS.map((s) => (
                <option key={s.scale} value={s.scale}>
                  {s.label}
                </option>
              ))}
            </select>
          </label>
          <Num label="Sheet length" value={params.sheetL} onChange={(v) => set('sheetL', v)} step={1} min={30} max={120} unit="in" />
          <Num label="Sheet width" value={params.sheetW} onChange={(v) => set('sheetW', v)} step={1} min={24} max={60} unit="in" />

          <div style={{ fontSize: '12px', fontWeight: 600, color: muted, textTransform: 'uppercase', letterSpacing: '0.06em', margin: '20px 0 12px' }}>Stock and fit</div>
          <Num
            label="Ply thickness"
            value={params.t}
            onChange={(v) => set('t', v)}
            step={0.001}
            min={0.11}
            max={0.5}
            unit={`in (${mm} mm)`}
            hint="Measure your sheet with calipers. Every slot follows this number."
          />
          <Num label="Slot clearance" value={params.kSlot} onChange={(v) => set('kSlot', v)} step={0.001} min={0} max={0.03} unit="in" hint="Added to every slot width. Cut the test coupon first." />
          <Num label="Bit diameter" value={params.bit} onChange={(v) => set('bit', v)} step={0.0625} min={0.0625} max={0.25} unit="in" hint="Sets the dog-bone relief in slot corners." />

          <div style={{ fontSize: '12px', fontWeight: 600, color: muted, textTransform: 'uppercase', letterSpacing: '0.06em', margin: '20px 0 12px' }}>Structure</div>
          <Num label="Hull frame pitch" value={params.framePitch} onChange={(v) => set('framePitch', v)} step={0.5} min={8} max={24} unit="in full size" hint="The aircraft averages about 12.5 in." />
          <Num label="Frame ring width" value={params.ringWall} onChange={(v) => set('ringWall', v)} step={0.05} min={0.6} max={1.2} unit="in" />
          <Num label="Propeller layers" value={params.propLayers} onChange={(v) => set('propLayers', v)} step={1} min={3} max={7} />
          <Num label="Propeller parked at" value={params.propAngle} onChange={(v) => set('propAngle', v)} step={5} min={-90} max={90} unit="deg" />
          <label style={{ display: 'flex', gap: '8px', alignItems: 'center', fontSize: '13px', marginBottom: '8px' }}>
            <input type="checkbox" checked={params.lighten} onChange={(e) => set('lighten', e.target.checked)} style={{ accentColor: ACCENT }} />
            Lightening holes
          </label>
          <button style={{ ...btn, marginTop: '8px' }} onClick={() => setParams(GOOSE_DEFAULTS)}>
            Reset to defaults
          </button>
        </div>

        {/* ---------------- viewer + numbers */}
        <div>
          <div style={{ position: 'relative' }}>
            <ModelViewer model={model} hidden={hidden} colorByGroup={colorByGroup} showCowl={showCowl} showCords={showCords} />
            {busy && (
              <div style={{ position: 'absolute', top: 12, left: 12, fontSize: '12px', background: 'rgba(255,255,255,0.9)', padding: '4px 8px', borderRadius: '6px' }}>
                {model ? 'Nesting sheets...' : 'Building...'}
              </div>
            )}
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '14px', fontSize: '12px', margin: '10px 0 20px', color: muted }}>
            {GROUPS.map((g) => (
              <label key={g} style={{ display: 'flex', gap: '4px', alignItems: 'center' }}>
                <input type="checkbox" checked={!hidden[g]} onChange={(e) => setHidden((h) => ({ ...h, [g]: !e.target.checked }))} style={{ accentColor: ACCENT }} />
                {g}
              </label>
            ))}
            <span style={{ flex: 1 }} />
            <label style={{ display: 'flex', gap: '4px', alignItems: 'center' }}>
              <input type="checkbox" checked={showCowl} onChange={(e) => setShowCowl(e.target.checked)} style={{ accentColor: ACCENT }} />
              printed cowls
            </label>
            <label style={{ display: 'flex', gap: '4px', alignItems: 'center' }}>
              <input type="checkbox" checked={showCords} onChange={(e) => setShowCords(e.target.checked)} style={{ accentColor: ACCENT }} />
              hang cords
            </label>
            <label style={{ display: 'flex', gap: '4px', alignItems: 'center' }}>
              <input type="checkbox" checked={colorByGroup} onChange={(e) => setColorByGroup(e.target.checked)} style={{ accentColor: ACCENT }} />
              colour by group
            </label>
          </div>

          {error && <div style={{ padding: '12px', background: '#fde8e8', borderRadius: '6px', fontSize: '13px', marginBottom: '16px' }}>{error}</div>}

          {model && (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '12px', marginBottom: '16px' }}>
              {[
                ['Wingspan', ftIn(model.dims.span)],
                ['Length', ftIn(model.dims.length)],
                ['Height', `${model.dims.height.toFixed(1)} in`],
                ['Weight (ply)', `${model.stats.weightLb.toFixed(1)} lb`],
                ['Pieces to cut', String(model.stats.pieces)],
                ['Sheets', sheets ? String(sheets.length) : '...'],
                ['Joints', String(model.stats.joints)],
                ['Cut length', `${(model.stats.cutLength / 12).toFixed(0)} ft`],
              ].map(([k, v]) => (
                <div key={k} style={{ padding: '12px', background: '#fff', border: '1px solid rgba(44,44,44,0.1)', borderRadius: '8px' }}>
                  <div style={{ fontSize: '11px', color: muted, marginBottom: '4px' }}>{k}</div>
                  <div style={{ fontSize: '16px', fontWeight: 600 }}>{v}</div>
                </div>
              ))}
            </div>
          )}
          {model && (
            <div style={{ fontSize: '12px', color: muted, lineHeight: 1.6, marginBottom: '8px' }}>
              Propeller {model.dims.propDia.toFixed(1)} in across. Cowl {model.dims.cowlDia.toFixed(1)} in ({(model.dims.cowlDia * 25.4).toFixed(0)} mm) outside diameter
              {model.dims.cowlDia * 25.4 > 250 ? ', too big for a 256 mm printer bed in one piece' : ', prints in one piece on a 256 mm bed'}.
              {collisions !== null && (
                <span style={{ color: collisions ? '#b00020' : ACCENT, fontWeight: 600 }}> Interference check: {collisions ? `${collisions} overlaps` : 'clear'}.</span>
              )}
            </div>
          )}
          {model && [...model.warnings, ...(unplaced.length ? [`Too big for the sheet: ${[...new Set(unplaced)].join(', ')}`] : [])].map((w) => (
            <div key={w} style={{ padding: '8px 12px', background: '#fff4d6', borderRadius: '6px', fontSize: '12px', marginTop: '6px' }}>
              {w}
            </div>
          ))}
        </div>
      </div>

      {/* ---------------- sheets */}
      {model && sheets && (
        <div style={{ marginTop: '40px' }}>
          <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', marginBottom: '12px' }}>
            <h2 style={{ fontSize: '18px', fontWeight: 600 }}>
              Cut sheets <span style={{ fontSize: '13px', fontWeight: 400, color: muted }}>{params.sheetL} x {params.sheetW} in, {mm} mm Baltic birch</span>
            </h2>
            <div style={{ display: 'flex', gap: '8px' }}>
              <button
                style={btn}
                onClick={() =>
                  sheets.forEach((s, i) => setTimeout(() => download(`${tag}-sheet-${i + 1}.svg`, sheetSvg(s, { title: `Goose sheet ${i + 1}` }), 'image/svg+xml'), i * 300))
                }
              >
                All SVG
              </button>
              <button style={btn} onClick={() => sheets.forEach((s, i) => setTimeout(() => download(`${tag}-sheet-${i + 1}.dxf`, sheetDxf(s), 'application/dxf'), i * 300))}>
                All DXF
              </button>
              <button style={btn} onClick={() => download(`${tag}-cowl.stl`, stlBinary(cowlMesh(model), 'goose cowl'), 'model/stl')}>
                Cowl STL
              </button>
              <button
                style={btn}
                onClick={() =>
                  download(`${tag}-parts.csv`, ['id,name,group,qty,width_in,height_in', ...rows.map((r) => `${r.id},"${r.name}",${r.group},${r.qty},${r.w.toFixed(2)},${r.h.toFixed(2)}`)].join('\n'), 'text/csv')
                }
              >
                Parts CSV
              </button>
            </div>
          </div>
          <div style={{ fontSize: '12px', color: muted, marginBottom: '12px' }}>
            Black: cut outside the line. Blue: cut inside the line. Red: engrave (part numbers). Slots have dog-bone relief for a {params.bit} in bit.
          </div>
          {sheets.map((s, i) => (
            <div key={i} style={{ marginBottom: '20px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '12px', color: muted, marginBottom: '4px' }}>
                <span>
                  Sheet {i + 1} of {sheets.length}: {s.items.length} pieces
                </span>
                <span style={{ display: 'flex', gap: '8px' }}>
                  <a style={{ color: ACCENT, cursor: 'pointer' }} onClick={() => download(`${tag}-sheet-${i + 1}.svg`, sheetSvg(s, { title: `Goose sheet ${i + 1}` }), 'image/svg+xml')}>
                    SVG
                  </a>
                  <a style={{ color: ACCENT, cursor: 'pointer' }} onClick={() => download(`${tag}-sheet-${i + 1}.dxf`, sheetDxf(s), 'application/dxf')}>
                    DXF
                  </a>
                </span>
              </div>
              <div
                style={{ border: '1px solid rgba(44,44,44,0.15)', borderRadius: '4px', overflow: 'hidden', lineHeight: 0 }}
                dangerouslySetInnerHTML={{ __html: sheetSvg(s, { preview: true }).replace(/width="[\d.]+in" height="[\d.]+in"/, 'width="100%"') }}
              />
            </div>
          ))}
        </div>
      )}

      {/* ---------------- parts */}
      {model && (
        <div style={{ marginTop: '32px' }}>
          <h2 style={{ fontSize: '18px', fontWeight: 600, marginBottom: '12px' }}>Parts</h2>
          <div style={{ columnCount: 2, columnGap: '32px', fontSize: '12px' }}>
            {rows.map((r) => (
              <div key={r.id} style={{ display: 'flex', gap: '8px', padding: '3px 0', borderBottom: '1px solid rgba(44,44,44,0.06)', breakInside: 'avoid' }}>
                <span style={{ width: '56px', fontWeight: 600 }}>{r.id}</span>
                <span style={{ flex: 1, color: muted }}>{r.name}</span>
                <span style={{ width: '24px', textAlign: 'right' }}>x{r.qty}</span>
                <span style={{ width: '88px', textAlign: 'right', color: muted }}>
                  {r.w.toFixed(1)} x {r.h.toFixed(1)}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
