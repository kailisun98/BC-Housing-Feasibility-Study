# First Read, architect flow: the high-rise associate (`highrise`)

Tested 8 Dec 2026 at http://localhost:8779/app.html?role=architect, in one browser tab of my own. This is an AI role-play, not a practitioner's review. Figures are quoted as the tool printed them. Where something is my inference or taste, I say so.

## 1. Persona and project

I'm an associate at a Vancouver firm that does concrete residential towers of 18 to 40 storeys on podiums, near SkyTrain, under TOA and CD-1 rezonings. In a first read I look at:
- the tower floor plate (about 600 to 700 m² net, no side over about 29 m);
- the core (two stairs or a scissor, two or more lifts);
- tower separation and setbacks;
- shadows;
- whether the TOA tier's FSR and storeys are being used or exceeded;
- whether what I'd send the City in a pre-application holds together.

I tested two projects:
- **375 Glen Drive**, a saved site: CD-1 (819), 2,134.4 m². I tested it as a 15-storey concrete tower, first without a podium, then with a 3-storey podium and a 700 m² plate.
- **My own assembly**: three adjoining mid-block RM-4 lots, with a lane behind. The tool merged them into one site of 2,138.8 m², 56.1 × 38.1 m. I tested it as a rezoning to R5-1 (the tested district), secured rental, concrete, 24 storeys, a point tower. Later I added a 3-storey podium, 600 m² of non-residential space and a 20% below-market share.
  - **This assembly is not the 200 to 400 m case the brief asked for.** I aimed for 200 to 400 m, but the tool measured "Commercial - Broadway, about 108 m away". That puts the site in TOA tier 1, not tier 2. I didn't walk a tier-2 site asking for more than its 12 storeys.

## 2. The walk

### 375 Glen Drive

**Steps 1 and 2.**
- The site header read "CD-1 (819) · 2,134.4 m² · 34.6 × 56.1 m". The plan dimensions the same lot as 60.3 m × 37.0 m (it's a trapezoid).
- Every tenure card read "up to 14,727 m² · 14 storeys".
- The setbacks were placeholders (3.7 / 3 / 6), leaving a 39.3 × 27.3 m plate box.
- TOA was already answered No.

**Step 3.**
- The default was 14 storeys at 3.3 m (mass timber). I picked Concrete 2.9 and 15 storeys, which gave 43.5 m.
- The sheet read "FSR 6.90 governs: 14,727 m² over 15 storeys, 982 m² a storey on a plate of 1,072 m²".
- The "Laid out as" suggestion changed to "From the figures: a tower". The engine suggested 144 homes.
- The sheet has no control for podium storeys, tower plate or floor area.

**Run 1 (no podium).**
- The drawn tower was 30.82 × 21.09 m (650 m²) × 15 floors = 9,750 m², FSR 4.57. The option said 14,727 m².
- 80 of 144 homes were placed.
- The plan was a double-loaded corridor with four exits (end stairs plus a two-stair core), a core of 138.8 m² a floor, and 59% efficiency on typical floors (56% overall, flagged under 70%).
- The ground floor had 2 homes, 216 m² of amenity and no lobby.

**Every input run (podium_storeys 3, tower_plate_m2 700).**
- Massing: "a 3-storey podium of 39.3 × 27.3 m and 12 floors of 33.2 × 21.1 m (700 m²)", 11,615 m², FSR 5.44, 116 homes placed.
- The typical tower floor was 69.6% efficient, with a 113.8 m² core and still four stairs.

**Block editor, Drawings and pre-app.** I went through the block editor at tower scale, the Drawings (site plan, 3D, section, elevations, code site plan), the area schedule and the ledger. Then I opened the pre-application flow up to its last step without entering anything, and rendered the package with the brief's snippet.

### The assembly

**Picking the lots.**
- I picked five lots first. The tool refused them with a message that contradicts itself (see P2-1).
- An unparcelled strip turned out to separate the west two lots. I dropped those two, and the three remaining lots merged into one site.

**Step 2 under RM-4.**
- Social housing: 3,410 m² / 3 storeys. Other tenures: 3,101 m² / 3 storeys.
- "Inside a transit-oriented area?" was asked, although the sheet printed the station 108 m away. The tier defaulted to "Not sure".
- Choosing tier 1 didn't change RM-4's limits.

**Zoning tested: R5-1.**
- Social housing: up to 13,902 m² · 11 storeys. Secured rental: 5,133 m² · 4 storeys. Owned: 3,742 m² · 3 storeys.
- The plate the yards leave: 49.5 × 27.2 m, 1,345 m².

**Step 3.** Rental, concrete, 24 storeys gave "FSR 2.40 governs: 5,133 m² over 24 storeys, 214 m² a storey". There's no way to type the floor area I'd seek.

**Run 1.**
- Massing: "24 storeys, a tower, FSR 7.29", 15,600 m² (a point tower, 25.73 × 25.26 m), against the option's 5,133 m².
- Levels 15–24 were drawn with 0 homes at 283 m² gross each.
- The area schedule totalled 11,744 m², 38% efficient.

**Every input run** (gfa 10,694 m², non-residential 600 m², podium 3, below-market share 0.2, 135 homes):
- Massing: "a 3-storey podium of 25.7 × 25.3 m and 21 floors of 25.7 × 25.3 m", still 15,600 m² / FSR 7.29. The layout's gross was 14,360.8 m², 61%.
- The typical point-tower floor had 7 homes, 71.3% efficiency and a 74 m² core with a scissor stair.
- Levels 23–24 had no homes.

**Pre-app package.** Rendered with the snippet; 35 pages.

## 3. What works

- **The R5 tested district.** The FSR ladder and its conditions work. With 20% below-market and mixed use, the R5-1 FSR row moved to "6.8 for a high-rise mixed-use … 20% below-market", and the cited clause came with it. For a rezoning test this is the right idea: try a district, see which condition unlocks which FSR.
- **The TOA rule, once the tier is given.** The ledger row read "Tier 1 …: the City may not refuse at least 20 storeys and an FSR of 5 for this parcel; the option proposes 24". That's the sentence I'd want, from the right statute.
- **The point-tower plan.** A centred core with a scissor stair drawn crossed, a corridor ringing the core, corner homes, 7 homes a floor at 71.3% efficiency. It's a credible first plate. The egress reasoning ("scissor stair … 17.4 m apart as smoke would go round the core") is the kind of check a code consultant would ask about.
- **Honest heuristics.**
  - The lift count ("2 elevators for 135 homes on 24 storeys") states its basis.
  - The efficiency flag under 70% is right to raise.
  - "116 of the 144 … the package describes the 116 drawn" is candid.
- **3D in context.** Proposed against outright (Glen: proposed 43.5 m, outright cage 49.3 m), with the neighbours and shadows on the ground. That's useful for a first conversation.
- **FIG 01 and the floor plans follow the drawing conventions.** North arrow bottom right, scale bar bottom left, dimension lines along the bottom and right.
- **The area schedule.** Per floor, net and gross, efficiency per floor and overall. It's what I'd build in a spreadsheet anyway.
- **The package's structure.** Existing / permitted / sought / proposed columns; existing-site estimates (2,411 m², FSR 1.13, 10.3 m, 41% coverage); the rezoning route in words ("Rezoning to R5-1 (tested here, not in force)"). It's the right skeleton for a pre-app letter.
- **Separation readout.** The block editor gives the distance to neighbours ("14.3 m to the nearest neighbouring building; 3.0 m to the nearest lot line").
- **The lane behind.** It was picked up for the assembly, and its adjacency message was clear.

## 4. What is not working

Severity: **P0** means the tool gives a wrong answer I could pass on to the City or a client. **P1** means a wrong or contradictory figure, or a missing control that stops a tower study. **P2** is a real gap or a drawing that's wrong. **P3** is polish.

### P0-1. A tower's floor area is not one number

The massing ignores the option's floor area for a tower. The option's figure, the drawn massing, the layout and the area schedule each give a different floor area, and different parts of the read quote different ones.

**Evidence, Glen run 1:**
- The option holds 14,727 m² (FSR 6.90); the massing draws 9,750 m² (FSR 4.57).
- The Summary header says "9,750 m², FSR 4.57". The Summary table says "Floor space ratio at most 6.9 | 6.9 | Pass".
- The title block says "14,727 m² · FSR 6.90".

**Evidence, Glen Every input run:**
- The header reads 11,615 m² / 5.44, and the table still reads 6.9 Pass.
- The block editor reads "FSR 3.35 of 6.90", a third figure.

**Evidence, assembly run 1:**
- Option 5,133 m², massing 15,600 m² (FSR 7.29), area schedule 11,744 m².
- After I typed 10,694 m² in Every input: massing still 15,600 m², layout gross 14,360.8 m².
- The header's FSR 7.29 sits over the R5-1 limit of 6.8 with no flag.

**Cause:** `ffm/massing.py:512–561`.
- The tower's total is `plate * P + t_area * (storeys - P)`, the placeholder plate (650 m² unless `tower_plate_m2` is set) times the storeys.
- The option's `gfa_m2` enters only as the podium's size, and is clamped.
- The ledger's FSR rows read the option's floor area, not the massing's, which is why the Summary table and the header disagree.

### P0-2. The pre-app package tells the City an over-limit scheme meets the zoning

**Evidence, assembly package:**
- Project overview, FSR row: Sought "at most 6.8", Proposed "7.29", standing "Meets".
- Floor area: Sought "at most 14,544 m²", Proposed "15,600 m²".
- The letter: "Departures: None of the zoning's figures is exceeded."

**Evidence, Glen package:** Appendix A1 shows "FSR 6.90 (14,727 m²) Meets", while the overview prints 11,615 m² / 5.44.

**Cause:** `ffm/ui/preapp.js:1255`.
- The Proposed cell prints `fsr`, which is the massing's (`pm.fsr`, line 479).
- The standing comes from the ledger's row (`st` → `standing(G(fig))`, line 1241), which was read on the option's floor area.
- The variances list (lines 504–530) is built from the same ledger rows, so the letter finds no departures.

This is the document an architect would sign and send, so it's the most serious finding.

### P1-1. The tower inputs exist only in Every input

**Evidence:** The sheet's step 3 has storeys, floor to floor, height, mix, size factor and "Laid out as". Podium storeys, tower plate, floor area and non-residential space are only reachable in Every input (`ffm/ui/fields.js:223–236`; no `podium` or `tower_plate` in `ffm/ui/architect.js`).
- The floor area is fixed at the tenure's maximum, with only "Use less".
- So on the sheet a tower is always a podium-less 650 m² placeholder plate, whatever the FSR.
- A re-run from Every input makes a new "Draft" still named after the old option ("A · 24 storeys · 66 homes" while showing 135 homes), and there's no "Save as option B" for those edits.

For a CD-1 or TOA rezoning, the first thing I enter is the FSR or floor area I'm seeking. Here I can't.

### P1-2. The tower-dimension guideline passes towers wider than 29 m

**Evidence:**
- Glen run 1 drew a 30.82 m side; the Every input run drew 33.19 m (33.2 × 21.1 m).
- Both read "Tower standards … Pass … no side need be over 29 m (S2.3.1)".
- The package's policy context repeats it: "Meets as proposed".

**Cause:** `ffm/checks.py:1973–1981` tests whether a plate of that *area* could be drawn with no side over 29 m (`least = round(plate / max_dim, 1)`), not the plate as drawn. `ffm/massing.py:543` makes the plate wider by fitting it to the depth the tower setbacks leave (`tw_ = min(aw, max(sqrt(t_area), t_area / ad))`). So the massing breaks the guideline and the check passes it.

### P1-3. TOA is not read for an assembly, and once given it doesn't change the envelope

**Evidence:**
- On the assembly the sheet printed "The nearest SkyTrain station is Commercial - Broadway, about 108 m away" and still asked "Inside a transit-oriented area?", with the tier at "Not sure".
- Setting tier 1 left RM-4's tenure limits as they were (3,410 / 3,101 m², 3 storeys). The RM-4 clause table has no TOA row.
- Under R5-1 the TOA appears only as an Info ledger row. The Summary has no TOA row.
- The package says "Within a transit-oriented area, tier 1; Commercial - Broadway station, 108 m" and "For information".

**Cause:**
- `ffm/ui/architect.js:198–216` takes the tier from `site.suggested`.
- `ffm/assembly.py:553–565` builds `suggested` for the merged site with the lane only, so the lots' own TOA reading is dropped.
- `ffm/ui/route-stage.js:783–786` then prints only the distance.

The tier's "may not refuse 20 storeys and FSR 5" should set a floor under the permitted column and the tenure cards. **That's my reading of the TOA legislation, so treat it as inference, but it's how my office would read it.**

### P1-4. When the floor area is under the tower floors, the podium shrinks to the tower

**Evidence:** Assembly Every input: "a 3-storey podium of 25.7 × 25.3 m and 21 floors of 25.7 × 25.3 m".
- The site plan shows the tower standing 3.7 m from the street with no podium.
- The section says "podium 650 m² × 3 + tower 650 m² × 21 = 15,600 m²".

**Cause:** `ffm/massing.py:518–520`: `pod_area = (gfa - (storeys - P) * t_area) / P`, clamped to at least `t_area`.
- The podium should take the lot's envelope or a street-wall depth.
- The storeys, or the plate, should give way to the floor area.

### P1-5. Tower floors drawn with no homes

**Evidence:**
- Assembly run 1: levels 15–24 had "0" homes at 283 m² gross each, and the area schedule's efficiency was 38%.
- Every input run: levels 23–24 had no homes, and the top floor was drawn as an empty full plate with only the core.

The layout fills the homes the option asked for and leaves the rest of the drawn tower empty. That follows from P0-1, but it shows on the plans and in the package.

### P2-1. The adjacency message for a loose lot contradicts itself

**Evidence:** With five lots picked, the tool printed "Lot … does not adjoin the others: it meets the others only along 37.3 m of lot line". The real cause was an unparcelled strip between the west two lots and the rest.

**Cause:** `ffm/assembly.py:145–153` measures `touch` against any lot, including another loose lot. The message should name which lots are cut off and by what (a gap of X m).

### P2-2. The package's plans name the wrong street

**Evidence:** In the app, 375 Glen's plans read "E HASTINGS ST · STREET SIDE" (the massing's `front_face`). The package's floor plans at 1:250 read "GLEN DRIVE" at the foot.

**Cause:** `ffm/ui/preapp.js:690` takes `site.context.street.name || site.front_street` and ignores `front_face`; line 1022 passes it to `floorSvg`.

### P2-3. The package doesn't describe a tower

**Evidence:**
- The Glen letter says "Laid out as a tower on a 39.3 × 27.3 m plate". That's the podium; the 700 m² tower plate and the 3-storey podium are never mentioned.
- The overview has no rows for podium height or storeys, tower plate, tower dimensions or tower separation.
- The questions page offers only the below-market policy and trees. There's nothing on the CD-1 route, the TOA policy or separation to neighbouring towers, which are the first things I'd ask staff.

### P2-4. Tower floor plans keep the podium's dimensions

**Evidence:** In the Glen Every input run, the tower floors' plans carry the podium's 39.31 × 27.26 m dimension lines. The stepback is drawn as "Cut-out" blocks around the 33.2 × 21.1 m tower.
- A plan of a tower floor should dimension the tower.
- In plan, FIG 01 draws only `masses.proposed.footprint` (`ffm/ui/figures/plan.js:99`), so the tower's outline over the podium isn't shown.

### P2-5. The shadows are clipped, with no solstice and no full extents

**Evidence:**
- FIG 01's shadows (equinox 10 am, noon and 2 pm, flat ground) run off the top of the figure on both sites. The figure can't be zoomed out to see them.
- The package's shadow page shows the podium outline only, also clipped.
- There's no solstice option.
- In 3D, the assembly's 10 am shadow crosses the next street, which is exactly what I'd need to measure.

### P2-6. Lifts are counted but not drawn

**Evidence:**
- Glen: "3 elevators for 144 homes … the plans draw no elevator shafts: … room for 2 … 3 wanted". The plan nonetheless shows one lift symbol in the core.
- Assembly: "2 elevators for 135 homes on 24 storeys … plans draw no elevator shafts".

For a tower, the lift bank sizes the core, and the core sizes the efficiency.

### P2-7. The slab tower plan is a mid-rise plan stretched up

**Evidence:**
- Glen run 1 (30.82 × 21.09 m): a double-loaded corridor with stairs at both ends plus a two-stair core. That's four exits, 138.8 m² of core and 59% efficiency.
- With a 700 m² plate it was still four stairs, at 69.6%.
- The ground floor had no lobby.

A 650 to 700 m² tower plate would normally take one compact core with two stairs (or a scissor stair) and the lifts, at 80% or more. The point-tower solver does this well (71.3%); the slab solver doesn't. Partly taste: an 80% target is my office's rule of thumb, not a code figure.

### P2-8. The R5-1 FSR row on the first run read a low-rise apartment

**Evidence:** Assembly run 1, a 24-storey tower: R5-1 FSR row "within the outright maximum of 2.4 for a low-rise apartment under the R3-1 district". The Summary's "most the limits allow" still read "5,133 m² · 4 storeys" after the second run had moved the row to 6.8.

My inference is that the R5 ladder picks its building form from the tenure and conditions, not from the 24 storeys drawn. I didn't check whether R5-1 has a high-rise residential row without mixed use.

### P2-9. The section and elevations don't carry a tower

**Evidence:**
- The section has no scale bar and dimensions only the envelope, not the tower's depth.
- There are two elevations, front and one side, with one 1.5 m window per home, at a small size and with no neighbours.

For a pre-app I'd need all four elevations, the podium/tower stepback dimensioned, and the neighbours in outline.

### P2-10. The block editor's readouts at tower scale disagree

**Evidence, Glen Every input run:**
- "FSR 3.35 of 6.90 · room for 7 more levels · height 43.5 of 51 m". At 2.9 m a storey, 51 m allows 2 more storeys, not 7.
- "Step back the upper floors · none", although the tower is set back from the podium.
- The daylight conditional "16 homes run 12.7 m from the window wall" shows on the L5 tower floor, whose homes are 9.64 m deep.

### P3

- **The same lot has three dimensions.**
  - Glen: "34.6 × 56.1 m" (header and package), 60.3 × 37.0 m (plan), "lot 51.6 m" (FIG 06).
  - Assembly: 56.1 × 38.1 m at step 1, 56.9 / 37.0 m on the site plan.
  - The equivalent rectangle should be labelled as one.
- **Funders appear when they weren't asked.** The Summary listed FUNDERS items (E1 BC Builds, E2 CHF), although the architect sheet says the funders aren't asked.
- **The below-market policy contradicts the FSR row.** It stayed Uncertain ("share or rent discount not stated") after I entered `below_market_unit_share` 0.2, while the R5-1 FSR row was already reading that same 20% share.
- **The option name goes stale** after an Every input re-run (P1-1).
- **The pre-app flow's office step needs a name**, which is kept in shared localStorage. I left it blank, so I couldn't see the flow's last step with a name filled in.

## 5. The outputs

### Tabs

- **Summary:** the header figures are the massing's and the table's are the option's (P0-1). It has no TOA row and no tower row (plate, podium, separation).
- **Site plan (FIG 01):** follows the conventions; the shadows are clipped; there's no TOA ring or station on the map; the tower outline isn't drawn over the podium. The 3D view is the best drawing in the read.
- **Drawings:**
  - The plans by floor are good: the floor picker reaches every level, and the point tower reads well.
  - The tower floors carry the podium's dimensions (P2-4).
  - The section has no scale bar.
  - The elevations are thin (P2-9).
  - FIG 06, the code site plan, has a different lot length.
- **Area schedule:** the right table. It shows the empty tower floors honestly, which is how I found P1-5.
- **Ledger:** cited and dated, the R5 conditions are visible, and the TOA row is right once the tier is given. The tower standards row's reasoning is wrong (P1-2).

### Drawing conventions

- **FIG 01:** north arrow bottom right, scale bar bottom left, dimensions bottom and right. Pass.
- **App floor plans:** pass.
- **Section:** no scale bar.
- **Package floor plans:** at 1:250, with the wrong street named on Glen (P2-2).

### Area schedule figures

| Run | Efficiency | Note |
|---|---|---|
| Glen run 1 | 59% typical, 56% overall | flagged under 70% |
| Glen Every input | 69.6% typical tower floor | |
| Assembly run 1 | 38%, total 11,744 m² | 10 floors with 0 homes |
| Assembly Every input | 61%, gross 14,360.8 m²; 71.3% typical tower floor | levels 23–24 empty |

### Pre-app package (35 pages each)

I read the pages below closely and skimmed the rest.

**Glen package:**
- **Letter:** "Laid out as a tower on a 39.3 × 27.3 m plate" (the podium); no podium or tower plate given. The letter step said "No figure goes past a limit as read".
- **Project overview:** Frontage × depth "34.6 × 56.1 m"; floor area 11,615 m² / FSR 5.44, "Meets". There are no rows for podium, tower plate or separation.
- **Policy context:** tower standards "Meets as proposed" (P1-2).
- **Shadows:** the podium outline only, clipped.
- **Floor plans at 1:250:** "GLEN DRIVE" at the foot (P2-2).
- **Appendix A1:** FSR 6.90 (14,727 m²) "Meets", a different figure from the overview.

**Assembly package:**
- **p2, Letter:** "a tower of 24 storeys … 15,600 m² … FSR of 7.29, as secured market rental"; "We seek the rezoning under Rezoning to R5-1 (tested here, not in force)"; "Departures: None of the zoning's figures is exceeded" (P0-2).
- **Existing site:** 2,411 m² estimated, FSR 1.13, 10.3 m, 41% coverage. A good page.
- **p8, Project overview:** Sought R5-1 "at most 14,544 m²", Proposed "15,600 m²"; FSR "at most 6.8 | 7.29 | Meets" (P0-2). Family homes "40%/9%" read "Meets as drawn".
- **p11, Policy context:** TOA tier 1 "For information"; tower standards "Meets as proposed".
- **p12, Site and context:** "Within a transit-oriented area, tier 1; Commercial - Broadway station, 108 m".
- **p17, Massing:** the podium-equals-tower massing (P1-4).
- **p23, Questions:** the below-market policy and trees only (P2-3).

I didn't press the flow's final make or any download.

## 6. Features and scenarios, ranked

1. **Tower inputs on the sheet, solved together.** On the sheet: podium storeys and podium height (street wall), tower plate area with a maximum side and aspect, floor to floor per part (retail ground floor), and the FSR or floor area sought. Storeys, plate and floor area should solve against each other, so the option, the massing, the layout and the package quote one floor area.
2. **TOA as an envelope, not a footnote.** Infer the tier for single lots and assemblies. Make the tier's storeys and FSR the floor under the permitted column and the tenure cards. Show it in the Summary and on the package's overview, and name the ask above it ("TOA tier 2 gives 12 storeys / FSR 4; we seek 24 / 7.3 by CD-1").
3. **Tower separation drawn.** The engine already holds the City's tower setbacks (`tower_setbacks_m`, 24.4 m between towers shared between sites). Draw the room they leave on FIG 01 and in the package, with existing or potential towers on adjoining sites, and the distance to each.
4. **A shadow study a planner would accept.** Equinox and solstice at the City's standard times, full shadow extents with the figure zoomed out, shadows on parks, school yards and the opposite sidewalk measured, and the same drawing in the package.
5. **A core designer.** A lift bank drawn and counted, two stairs or a scissor, the core as a share of the plate, and an efficiency target the solver aims for on the typical tower floor.
6. **Massing options at tower scale.** Plate 600 / 650 / 700 / 750 m², podium 3 to 6, storeys. A table of FSR, homes, efficiency, tower width and shadow length, kept as options A, B, C (not drafts of A).
7. **A CD-1 route.** A "CD-1 sought" option with the FSR, height and storeys asked, the area plan or policy that supports it, and placeholders for CACs and DCLs.
8. **Section and four elevations of a podium tower.** The stepback dimensioned, a scale bar, neighbours in outline, benchmark lines.
9. **Parkade and loading at tower scale.** Levels, ramp, loading bay. The editor's first count is a start.
10. **Scenarios I'd want walked next:**
    - a tier-2 site (200 to 400 m) asking above its 12 storeys;
    - a corner assembly with the podium on two streets;
    - two towers on one large site, where separation decides the plan;
    - an assembly with existing rental, where replacement rental changes the floor area.

## 7. Top three changes

1. **One floor area for a tower** (P0-1, P1-1, P1-4, P1-5).
   - Put podium storeys, the tower plate (area and maximum side) and the FSR or floor area sought on the sheet.
   - Let the podium take the lot's envelope.
   - Solve storeys or plate so the option, the massing, the layout, the Summary and the package quote one floor area. Today `massing.py:512–561` draws placeholder plate × storeys whatever the option says.
2. **Make the checks and the package read what is drawn** (P0-2, P1-2, P2-2, P2-3).
   - The package's FSR standing and its departures should come from the drawn figure (`preapp.js:1255`, 479, 504–530).
   - S2.3.1 should test the drawn plate's sides (`checks.py:1973–1981`), and the massing should stop widening the plate past 29 m (`massing.py:543`).
   - The package plans should name the street the plans front (`preapp.js:690`).
   - The letter and overview should describe the podium and the tower.
3. **TOA and the rezoning route up front** (P1-3, feature 2).
   - Carry the TOA tier through an assembly (`assembly.py:553–565`).
   - Let the tier set the floor of the permitted envelope.
   - Show it in the Summary and the package, and offer a CD-1 or TOA route with the storeys and FSR asked.
   - Draw the tower separation room and unclipped equinox and solstice shadows with it.

## 8. Files your testing wrote

**Run folders**, written by Run, under `C:\Users\kaili\OneDrive - UBC\Desktop\M.Arch\02_Classes\ARCH 540\02 A2\BC Housing Feasibility Study\outputs\`:
- `375-glen-drive\2026-12-08T18-28-31\`
- `375-glen-drive\2026-12-08T18-31-48\`
- The assembly's own folder: the only folder under `outputs\` holding the two subfolders below. **I've withheld its name here because it is made of the three lots' street addresses**, private homes. Find it with `Get-ChildItem outputs -Directory -Recurse -Filter 2026-12-08T20-27-42`. Both runs were mine, and so is the folder itself; it holds only these two run folders.
  - `<assembly folder>\2026-12-08T20-27-42\`
  - `<assembly folder>\2026-12-08T20-29-01\`

**The report:** `C:\Users\kaili\AppData\Local\Temp\claude\s\354851818356\scratchpad\panel\highrise.md`

**Browser localStorage** (shared):
- `ffm.preapp.375-glen-drive` = `{"team":[],"existing":{}}` and `ffm.preapp.375-glen-drive.375-glen-drive-option-a` = `{"rationale":{},"questions":[]}`. These are empty, and most likely made when I opened the pre-app flow on Glen. I typed nothing.
- `ffm.planner.view` holds a last map view. It may be mine or another tester's.
- `ffm.role` stayed "architect" and `ffm.theme` stayed "light"; I changed neither.

**Nothing else:**
- No sites or options saved.
- No downloads, PDFs, prints, DXF or sends.
- No repository edits and no git command that changes anything.
- My browser tab is closed.
