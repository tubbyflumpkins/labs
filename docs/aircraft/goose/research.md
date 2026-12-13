# Grumman Goose: research notes

What the lines in `src/lib/aircraft/goose/lines.ts` are based on, what came from where, and what could not be found. All dimensions here are full size in inches unless stated.

## Sources used

### NACA tank-test reports on the JRF-5 (public domain, NASA NTRS)

Langley towed a 1/8 scale powered model of the JRF-5 in the late 1940s. The reports carry a dimensioned general arrangement and hull lines.

| Report | NTRS id | Used for |
| --- | --- | --- |
| RM L9K29, Wadlin and Ramsen, 1950, "Tank investigation of the Grumman JRF-5 airplane fitted with hydro-skis suitable for operation on water, snow, and ice" | 19930086089 | Fig. 1 general arrangement: span 588, length 460, beam 60, step at 185, sternpost at 323, tailplane semi-span 106.5, tip float at station 200.3. I traced the hull profile, plan half-breadths, wing and tailplane planforms, fin and float from this figure at 2.43 px per inch |
| RM L51E21, Ramsen and Gray, 1951, "... with a single hydro-ski and an extended afterbody" | 19930086708 | Second copy of the side view, used to cross-check the float height and afterbody |
| RM SL52D17, Ramsen and Gray, 1952, "... equipped with twin hydro-skis" | 20050029449 | Third copy of the general arrangement, cross-check only |

### US Navy Standard Aircraft Characteristics, JRF-5 (BuAer)

Three-view and data sheet. Used for: NACA 23015 root and 23009 tip sections, mean aerodynamic chord 97.4, wing area 375 sq ft, propeller 8 ft 6 in, nacelle side view and thrust line.

### Grumman drawing data, as transcribed by aviationcadtechnotes.com

A CAD modeller rebuilding the Goose from the Grumman drawing set has published tables and screenshots. Used for:

- wing rib stations 85, 97, 109, 123, 137 ... 271 and spar lines at 11.6 %, 37.5 % and 81.6 % of chord
- hull frame at station 17: roof 55 above the reference line, corner radius 10.4, half-breadth 29.94
- fin and rudder rib heights (73.75 to 125 above the reference line)
- tip float offsets (keel, chine, deck, half-breadth by station)
- hull frame spacing, about 12.5 on average

These are second-hand readings of the factory drawings. Where a number could be checked against the NACA figure it agreed to within an inch.

### General references

Three-view drawings on Wikimedia Commons and several aviation history sites were collected for comparison of proportions only. None was traced.

## How the lines were checked

- Wing area from my planform integrates to 373.4 sq ft against 375 published.
- Mean aerodynamic chord from my planform is 97.40 against 97.4 published.
- Hinge spar position at rib 155 is 216.5 from my 81.6 % line against 216.45 traced.
- `v0.1/review/overlay-side-naca.png` and `overlay-plan-naca.png` lay my generated outline over the NACA figure. Hull profile, step, sternpost, fin, wing root, float, and both planforms sit on the drawing lines.

## Where the sources disagree

| Item | Readings | Used | Why |
| --- | --- | --- | --- |
| Thrust line above hull reference line | Navy three-view scales to 55, NACA to 62 | 58 | Midpoint. Open item |
| Tip float height | NACA front view puts the keel at -5 and the deck at +19; both NACA side views put them near -12 and +9 | side views | Two drawings agree, and the front view of a tank model is the less careful one |
| Nacelle width in plan | NACA model nacelles are narrow and close in | wider, at station 76 | The tank model's nacelles are simplified and not to scale. Mine follow the Navy three-view and the R-985 engine diameter |

## What I did not find

- A Grumman hull lines drawing with a table of offsets. The hull sections between the traced profile, the traced half-breadth and the station 17 frame are my own fairing: flat-sided cabin, radiused roof corners, V bottom with the chine from the NACA profile.
- A dimensioned nacelle drawing.
- Internal structure drawings of the nacelle, float struts and tailplane. Those assemblies are designed for plywood, not copied from the aircraft. The fin and wing rib positions are real; the rest is arranged to look right and to hold together.
- The original Grumman structural repair manual and the Goose erection and maintenance handbook, which would have station diagrams. I could not retrieve a copy of either.

## What is deliberately not to scale

- Material thickness. A 6 mm plate at 1:5 stands for 30 mm of aircraft, so every member is far heavier than the real thing.
- The main spar is one straight plate tip to tip. The real wing has a centre section and outer panels.
- Float bracing wires are replaced by a plywood brace.
- Control surfaces are not separate. Ailerons, flaps, elevators and rudder are part of the fixed structure, with the hinge spar marking the break.
- No landing gear.
