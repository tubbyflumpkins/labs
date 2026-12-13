/**
 * Parameters of the plywood Goose. Lengths marked "model" are real inches on
 * the finished model and do not change with scale; everything about the
 * aircraft's shape lives in lines.ts at full size and is divided by `scale`.
 */
export interface GooseParams {
  /** scale denominator: 5 means 1:5 */
  scale: number;
  /** measured sheet thickness (in). Nominal 1/4 in Baltic birch is 6 mm. */
  t: number;
  /** total clearance added to every slot width (in) */
  kSlot: number;
  /** router bit diameter (in), sets dog-bone relief */
  bit: number;
  /** sheet long side, short side, edge margin and part gap (in). Defaults suit a full sheet on the AltMill 4x8. */
  sheetL: number;
  sheetW: number;
  sheetMargin: number;
  partGap: number;
  /** full-size distance between hull frames (in). The aircraft averages 12.5. */
  framePitch: number;
  /** model: radial width of a ring frame */
  ringWall: number;
  /** model: depth of the keel plate and the frame floors */
  keelDepth: number;
  floorDepth: number;
  /** model: depth of the top spine plate */
  spineDepth: number;
  /** model: width of the side longerons */
  longeronW: number;
  /** model: width of the leading edge strip and the tip bow */
  leW: number;
  /** lightening holes on / off, and their minimum edge distance and web (model) */
  lighten: boolean;
  holeMargin: number;
  holeWeb: number;
  /** plywood layers in each propeller */
  propLayers: number;
  /** angle of the parked propeller blades from vertical (deg) */
  propAngle: number;
}

export const GOOSE_DEFAULTS: GooseParams = {
  scale: 5,
  t: 0.236,
  kSlot: 0.008,
  bit: 0.125,
  sheetL: 96,
  sheetW: 48,
  sheetMargin: 0.5,
  partGap: 0.25,
  framePitch: 12,
  ringWall: 0.8,
  keelDepth: 1.6,
  floorDepth: 1.3,
  spineDepth: 1.2,
  longeronW: 0.7,
  leW: 0.9,
  lighten: true,
  holeMargin: 0.26,
  holeWeb: 0.24,
  propLayers: 5,
  propAngle: 25,
};

export interface ScalePreset {
  scale: number;
  label: string;
}
export const SCALE_PRESETS: ScalePreset[] = [
  { scale: 8, label: '1:8  (span 6 ft 2 in)' },
  { scale: 6.125, label: '1:6.1  (span 8 ft)' },
  { scale: 5, label: '1:5  (span 9 ft 10 in, hull fits one sheet)' },
  { scale: 4, label: '1:4  (span 12 ft 3 in)' },
];
