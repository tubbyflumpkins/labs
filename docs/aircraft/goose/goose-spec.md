# Grumman Goose, plywood skeleton

Spec v0.1 (first pass). Collection: aircraft. Generator: `src/lib/aircraft/goose/`. Page: `/aircraft/goose`.

A hanging scale model of the Grumman G-21A / JRF-5 Goose built as an open skeleton: every frame, rib, spar and longeron is a flat piece of Baltic birch cut on the CNC and slotted into its neighbours. No screws, no hand-shaped wood. The only parts that are not plywood are the two engine cowls, which are printed.

![drawing](v0.1/drawings/goose-drawing.png)

![model](v0.1/drawings/model-3d.png)

## What is in this folder

| Path | What |
| --- | --- |
| `goose-spec.md` | this document |
| `research.md` | sources, what was taken from each, what could not be found |
| `v0.1/cut/sheet-1..3.svg`, `.dxf` | nested cut files, true size in inches. Layers: `cut-outside` (black), `cut-inside` (blue), `engrave` (red, part labels) |
| `v0.1/print/goose-cowl.stl` | engine cowl, millimetres, print two |
| `v0.1/parts.csv` | cut list |
| `v0.1/drawings/` | spec drawing, views of the structure, sheet previews, 3D renders |
| `v0.1/review/` | my lines laid over the NACA general arrangement drawing |

Everything in `v0.1/` is generated. Regenerate with `npm run export:goose` and `npm run draw:goose`; check with `npm run verify:goose`.

## Variables

All geometry of the aircraft lives full size in `lines.ts` and is divided by `scale`. Everything below is a real inch on the model.

| Variable | Default | Meaning |
| --- | --- | --- |
| `scale` | 5 | 1:5. Span 117.6 in, length 92.0 in, height 35.9 in |
| `t` | 0.236 in | measured ply thickness (6 mm, sold as 1/4 in). Every slot follows it |
| `kSlot` | 0.008 in | clearance added to every slot width |
| `bit` | 0.125 in | cutter diameter. Sets dog-bone size and the narrowest internal feature |
| `sheetL`, `sheetW` | 96, 48 in | sheet size for nesting |
| `sheetMargin`, `partGap` | 0.5, 0.25 in | sheet edge margin, spacing between parts |
| `framePitch` | 12 in full size | hull frame spacing (the aircraft averages 12.5) |
| `ringWall` | 0.8 in | radial width of a ring frame |
| `keelDepth`, `spineDepth` | 1.6, 1.2 in | depth of the two full-length hull plates |
| `floorDepth` | 1.3 in | depth of the frame floors where they sit on the keel |
| `longeronW` | 0.7 in | width of the side longerons |
| `leW` | 0.9 in | width of the leading-edge strip and tip bow |
| `lighten`, `holeMargin`, `holeWeb` | on, 0.26, 0.24 in | lightening holes: edge distance and web between holes |
| `propLayers`, `propAngle` | 5, 25 deg | plywood layers per propeller, parked blade angle |

Derived at the defaults: 172 pieces (108 different shapes) on 3 sheets, 614 joints, about 1,220 ft of cut, 26.1 lb of plywood.

## Rules

These hold at any setting. Numbers come from the generator, never from this page.

1. **Every part is flat.** Nothing is bent, bevelled or cut from two sides. Curves are suggested by many flat parts.
2. **Joints come from the 3D model.** Wherever two parts cross, the generator cuts a half-lap slot in each along their line of intersection. Slot width is `t + kSlot`, widened where the parts cross at an angle. Nobody draws a slot by hand, so a slot cannot be in the wrong place.
3. **Every inside corner gets a dog-bone** sized to `bit`.
4. **Handed parts are cut once and flipped.** A starboard rib and its port twin are the same shape. Both copies are engraved on the same face, so the port copy shows its label on the opposite side once it is flipped.
5. **Long members are single pieces** where they fit the sheet: keel, spine (which is also the fin and rudder), four longerons per side, and the spars.
6. **The main spar is two plies glued face to face**, each ply in two lengths with the butt joints staggered either side of the centreline, so one straight spar runs tip to tip.
7. **Lightening holes** are the largest circles that fit, placed after joints, keeping `holeMargin` from every edge and slot and `holeWeb` between holes. The part ID is engraved first and holes avoid it.
8. **Stations follow Grumman's where they are known.** From station 97 outboard the wing ribs sit at Grumman's rib stations (97, 109, 123, 137 ... 271 in from the centreline). Inboard of that they are spaced to suit the nacelle (40, 52, 64, 76, 88). Spars sit at the real 11.6 %, 37.5 % and 81.6 % chord lines.
9. **No part may pass through another.** The page runs a live interference check and shows it next to the stats.

## Structure

| Group | Parts | How it works |
| --- | --- | --- |
| Hull | 35 frames `F016` to `F426` (number is the station in inches from the bow, full size), `KEEL`, `SPINE`, longerons `L1` to `L4` each side | Ring frames stand on the keel and under the spine. Four frames are bulkheads with doorways (stations 40, 123, 251 and 319). The keel has knees at the step and the sternpost. The spine carries on aft as the fin and rudder in one plate. Longerons: `L1` fore chine, `L2` aft chine, `L3` waist, `L4` cabin top |
| Wing | 20 ribs per side `R028` to `R271` plus `NK` at station 76, main spar `MS-A1/A2/B1/B2`, front web `WF`, hinge spar `WH`, leading edge `LE1`, `LE2`, trailing edge `TE` | NACA 23015 at the root thinning to 23009 at the tip, 2 deg incidence, 1.8 deg dihedral. The root rib `R028` has a saddle that reaches down inside the cabin wall and slots onto nine hull frames. `LE2` carries on round the wing tip as one J-shaped piece and locks to `TE` with a dovetail key |
| Nacelles | keel plate `NK`, side plates (ribs `R064`, `R088`), firewall `NF`, formers `N2`, `N3`, engine `NE` | `NK` is rib 76, the nacelle side profile, the engine bearer and the propeller shaft in one piece. `NE` is a nine-cylinder silhouette of the R-985 that also centres the cowl |
| Propellers | `P1` to `P5`, two of each | Slices of a twisted two-blade propeller, one per ply. Stack them in number order on the tongue at the front of `NK`. Diameter 20.4 in. You sand the steps into a blade |
| Floats | `R200` (rib, both struts, cross brace and float keel in one piece), formers `FL09` to `FL69`, brace `FB` | `FB` is a small bulkhead at the rear strut with legs up to ribs `R165` and `R235`. It stands in for the bracing wires |
| Tail | stabilizer spars `TA`, `TB`, 11 ribs per side `T006` to `T095`, outline frame `TF`, fin half-ribs `V074` to `V109` | The two spars pass through mortises in the fin plate. Each fin half-rib has two tabs that enter the plate from its side |
| Jig | `COUPON` | Five test slots stepping the clearance from 0.006 in tight to 0.006 in loose |
| Printed | `goose-cowl.stl` x 2 | NACA-style cowl, 239 mm diameter, 112 mm deep, 2.5 mm wall. Slides over `NE` and seats on `NF` |

## Joints

| Joint | Where |
| --- | --- |
| Half lap (egg-crate), both parts slotted half way | frames to keel and spine, ribs to spars, formers to plates |
| Edge notch, strip let into the outside of a frame | longerons |
| Tongue in notch, only the strip is cut | rib tails into `TE`, tail rib noses and tails into `TF` |
| Through mortise | `TA`, `TB` through the fin; propeller layers on the `NK` tongue |
| Tab in mortise | fin half-ribs |
| Dovetail key | `TE` to the tip bow |
| Stepped ledge | keel to spine at the bow and under the tail |
| Laminated butt, staggered | main spar plies |

All joints are glued. The slots locate everything; the glue only stops parts from walking out.

## Assembly order

Every joint was checked for the direction it has to slide in (`npx tsx scripts/aircraft/assembly.ts`). The order below needs no part to be sprung into place.

1. **Coupon.** Cut `COUPON` from an offcut of the actual sheet. Push a scrap into each slot. Pick the one that goes in by hand and holds its own weight. Slot 3 is the current setting; each step is 0.003 in. Change `kSlot` (or `t`) on the page and download the sheets again.
2. **Main spar.** Glue ply A (`MS-A1` + `MS-A2`) to ply B (`MS-B1` + `MS-B2`) on a flat surface under weights. The slots line them up: drop a few offcut scraps through matching rib slots while the glue sets.
3. **Hull.** Stand the `KEEL` upright. Drop every frame onto it from above, bow to tail. Lower the `SPINE` onto the frames; its ends land on the stepped ledges of the keel. Press the longerons in from each side.
4. **Wing.** Lower the main spar onto the spine. Drop the two root ribs `R028` over the spar and onto the hull frames. Bring `WF` and `WH` up from below into the root rib, then drop the rest of the ribs on from above, root to tip, including `R064`, `NK`, `R088` and `R200`.
5. **Edges.** Slide `LE1` and `LE2` aft onto the rib noses. Drop `TE` straight down over the rib tails and the dovetail key. It sits flush with the top and bottom of the rib tongues.
6. **Nacelles.** Drop `NF`, `N2`, `N3` onto the three nacelle plates, then `NE` onto `NK`.
7. **Floats.** Push the float formers and `FB` up onto `R200` from below.
8. **Tail.** Slide `TA` and `TB` through the fin until equal lengths show each side. Drop the tail ribs onto them, then drop `TF` over the rib tongues. Push the fin half-ribs into their mortises.
9. **Cowls and propellers.** Slide each cowl on from the front. Stack `P1` to `P5` on the tongue with glue between layers, clamp, then sand the steps fair.

Dry fit steps 3 to 8 completely before any glue goes on.

## Fabrication notes

- **Machine.** AltMill 4 x 8. Its working area is about 49.8 x 104 in (about 98.7 in long with the tool rack fitted), so a full 48 x 96 in sheet cuts in one setup with no tiling.
- **Stock.** 6 mm (1/4 in) Baltic birch, three 4 x 8 ft sheets. Measure the sheet with calipers and enter it as `t`; nominal 6 mm sheets vary by a few thousandths and the joints care.
- **Cutter.** 1/8 in, which needs a 1/8 in collet for the spindle. The smallest slot is `t` wide, so a 1/4 in cutter cannot be used at this thickness.
- **Hold-down.** The files have no tabs. Add tabs in CAM. The sheets are mostly holes by the end, so screw or tape through the waste as well.
- **Cut order.** Engrave, then inside cuts (blue), then outside cuts (black).
- **Machine time.** About 1,220 ft of cut. At 60 in/min in two passes that is roughly 8 hours of cutting; at 100 in/min, roughly 5. These are estimates from path length, not a simulated job.
- **Longest part.** 90.2 in (`SPINE`). It runs the length of the sheet, so the sheet goes on square to the long axis.
- **Cowl.** Prints lip down with no supports. 239 mm across, so it fits a 256 mm bed with 8 mm to spare each side. Brim recommended.
- **Hanging.** Four cords: one round the main spar each side about 20 in out from the centreline, one round the spine near the bow, one round the spine ahead of the fin. Loop each cord round the member between two ribs or frames. The model weighs about 26 lb in plywood and about 28 lb finished. Fix to the building structure, not to a ceiling grid, and rate each anchor for the whole weight.

## Checks (v0.1, defaults)

`npm run verify:goose`: all 32 checks pass.

- Lines against published figures: span 588, length 460, beam 60, tailplane 213, float station 200.3; wing area 373.4 sq ft (published 375); mean aerodynamic chord 97.40 in (published 97.4).
- Lines against the NACA drawing: see `v0.1/review/`. Hull profile, step, sternpost, fin, wing and tail planforms agree closely.
- Interference: 0 parts pass through another. Joints: every slot has its mate and clears the cutter. Every part is one piece and labelled.
- Nesting: everything places on 3 sheets, longest part 90.2 in of 95 usable.
- Type check and production build pass. The repo has no lint configuration, so lint was not run.

## Known limits

- **1:8** builds with 9 small overlaps where parts crowd (nacelle and tail). Not cut-ready without changes.
- **1:4** builds clean but the keel, spine and waist longerons are longer than an 8 ft sheet. Splicing is not implemented.
- **1/2 in ply** produces an interference at 1:4 and is untested elsewhere. The design is sized for 6 mm.
- **Frame pitch 16** produces one overlap at the front web. Pitches near 12 are clean.
- **A bed shorter than 8 ft** (the LongMill 48 x 30, for example) leaves 16 long parts unplaced. Splitting them is not implemented.
- Assembly directions are checked joint by joint, but nobody has dry-fitted this. Expect a v0.2 after the first cut.

## Decisions I made (say if you want any changed)

- 1:5 rather than an 8 ft span. It is the largest scale at which the hull, 92 in, still comes out of one sheet in single pieces. An 8 ft span is the 1:6.1 preset.
- 6 mm ply rather than the shop default 1/2 in. At this size 1/2 in would look heavy and weigh about twice as much on the ceiling.
- Glue on every joint. Slots alone will not hold a 26 lb model overhead.
- Only the cowls are printed. Engine, propellers, floats and struts are plywood.
- Thrust line 58 in above the hull reference line. The Navy drawing scales to 55 and the NACA drawing to 62; I split them.
- No wheels, cabin floor, seats or windows in this pass.

## Settled

- The CNC is the AltMill 4 x 8, so full sheets and single-piece long members stand.

## Open items

1. Is 6 mm Baltic birch available in 4 x 8? It is more often sold 5 x 5. The sheet size is a variable, but 5 x 5 would force splices in the keel and spine.
2. Confirm 1:5 (9 ft 10 in span) against the room.
3. Confirm the ceiling can take 28 lb at four points.
4. Printed detail for v0.2: radial engine, cockpit, wheels, pilot.
5. Thrust-line height, and nacelle shape in plan, are the least certain lines. A Grumman nacelle drawing would settle both.
