# First Read panel, 8 Dec 2026: the multiplex architect (slug `multiplex`)

Tested in the built-in browser (my own tab). An API usage limit cut the run off partway, and the browser pane was closed when I came back. I opened a new tab (tab-1), reopened my run from its URL and finished. One caution for whoever reads this: other sessions were editing the working copy while I tested. Files changed between 20:25 and 20:29 include `ffm/ui/preapp.js`, `ffm/ui/preapp-flow.js`, `ffm/area.py`, `ffm/r11.py` and `CLAUDE.md`. A finding below may therefore read differently against the code as it stands at review.

## 1. Persona and project

I play the principal of a small Vancouver studio that has designed R1-1 multiplexes (3 to 8 homes) for small builders and homeowners since the 2023-24 changes.

- **Lot 1:** a standard 10.0 × 37.3 m (373.4 m²) R1-1 interior lot with a lane, second from the corner, in East Vancouver. I tested a courtyard scheme (strata, 4 homes, stair between the buildings), then a single building (rental) as option B, then the comparison. I also looked at the CMHC catalogue on this lot.
- **Lot 2:** a 16.7 × 36.7 m (612.4 m²) R1-1 interior lot in the same area. I tested a courtyard scheme (rental, 8 homes, stair between the buildings), side by side, rowhouses, and the CMHC Courtyard Sixplex as option B.
- **Not tested:** a two-lot assembly (I took a wide lot instead) and keeping the existing house.

## 2. The walk

1. **Step 01, the site.** I zoomed the map to an R1-1 block in East Vancouver (through the page's Leaflet map) and picked the lot from "Or pick from the nearest lots" (the list shows lot areas). "Read this lot" gave "R1-1 · 373.4 m² · 10 × 37.3 m"; then "Use this site".

2. **Step 02, zoning and setbacks.**
   - The setbacks filled in as Front 4.9 / Side 1.2 / Rear 10.7 (s.3.1.2.6 / 3.1.2.7 / 3.1.2.8(b)), "The plate they leave is 7.6 × 16.37 m". Note 16.37 is the FSR spread over 3 storeys, not the yards.
   - **Tenure opened on "Social housing"** (pressed by default). I chose "Owned, to live in or to sell".
   - Read from the site:
     - Transit: "No, Nanaimo … about 1,343 m".
     - Lane behind: "Yes … its centre line about **10.8 m** past the rear lot line".
   - I answered water and sewer Yes, lot lines No, buildings stay No.
   - The fold "What R1-1 allows this lot, clause by clause":
     - Use: "Multiple Dwelling … conditional … **an apartment building** here is not allowed outright".
     - FSR 1.00, 373 m², 11.5 m and 3 storeys.
     - **Homes "at most 8"** with social housing, **"at most 6"** with owned, on a lot whose band is 4.
     - Rear yard 10.7 m, "Plate the yards leave 7.5 × 21.6 m, 163 m²".

3. **Step 03, the building, on lot 1.**
   - **Forms offered:** Single building, Courtyard, Side by side, "CMHC catalogue 2 fit". "Homes laid out as" offers The tool's pick (up to 4) or Rowhouses (up to 1 on the single form, up to 2 on the courtyard form). Homes 1–4, "Up to 4 here: strata or mixed tenure (s.3.1.1.3(b)(i))".
   - **Single building:** 7.6 × 16.4 m, 3 storeys, "depth cut from 19.8 m to keep FSR 1.00". U1 and U2 are 1-bed flats of 62 m², U3 and U4 are 3-bed homes of 124 m² on two levels above. Family units "2 … minimum 2 for 4 units, other tenure s.2.2.8".
   - **CMHC catalogue:** "2 of 9 catalogue options fit":
     - Duplex + ADU 01 (3 homes, FSR 0.86); its duplex homes read "3-bed + den 153 m²" each.
     - Duplex alone.
     - **Fourplex 01 does not fit:** "catalogue gross building area 374 m² on 373 m² = FSR 1.00 … Not met".
   - **Courtyard:**
     - Front building 7.6 × 11.4 m, 3 storeys, "depth cut from 17.9 m to keep FSR 1.00", one 2-bed flat of 86 m² per floor (U1–U3).
     - Rear building 7.6 × 7.5 m, 2 storeys, 8.5 m, a 3-bed townhouse of 114 m² (U4).
     - Table: "Courtyard 6.10 m (min 6.1 m)".
     - Upper homes reached by: I set "One exit stair between the buildings, in the courtyard". The note reads "2.4 x 5.37 m … for the taller floor-to-floor of the two buildings (4.25 m)", with the by-law caveat and "is the City's to confirm".

4. **Run the rules** (lot 1, option A, Draft 18:31; 408 ms).
   - Summary: FSR 1, 11.5 m, yards 4.9 / 1.2 / 0.9, all Pass; Use Conditional; "The schedule's 9 checks met". The R1-1 table gives "Site coverage 143.4 m² = 38%" and "Average unit area 93 m²".
   - IS IT ALLOWED: "Not outright: within what the Director of Planning may allow. No rezoning needed".
   - **Four open items:** A6 uses, B1 SSMUH (bus stop), C7 trees, D2 exits (Part 9).

5. **02 Site plan.**
   - FIG 01 dimensions front 4.9 / 31.5 / rear 0.9 / 37.3 along the foot and 1.2 / 7.5 / 1.2 / 9.9 on the right. North arrow bottom right, scale bar bottom left. Caption: "Lot 371 m²".
   - FIG 06 code site plan:
     - Dimensions lot 37.25 × 9.95, 31.45, 7.55. Footprints named "Front building 7.6 × 11.37 m" and "Rear building 7.6 × 7.5 m".
     - The checker table reads "Height, rear building 8.5 m, 2 storeys | **11.5 m outright** | pass" and "**Allowed outright: yes, with conditions**".

6. **03 Drawings.**
   - Plans: one plan a floor with both buildings, dimensioned 11.37 / **12.57** / 7.5 / 31.44 m and 7.6 m wide. The stair is drawn in the courtyard; the walkway is dashed on L2 and L3.
   - Exits: Ground pass. L2 and L3 conditional, "farthest door is 2.1 m from the stair's landing".
   - The help line under the exits prints **with every figure missing** (section 4).
   - Section: "3 × 3.83 m" and a caption "plate 86.4 m² × 3 = 373.2 m²".
   - Stacking and elevations: the front building at 3.83 m floors, the rear at 4.25 m. The rear elevation shows "Outright maximum height 11.5 m".
   - Axonometric: each building's floors lifted apart, separately.
   - **Edit blocks:**
     - The front building is in hand and the rear stands in half tone, "Rear building · select to edit". The courtyard stair is drawn and labelled "exit stair".
     - **Pressing the rear building took it in hand.** The status line read "Rear building: the flats the R1-1 form gives it, on its 7.6 × 7.5 m plate, 1 of 1 homes placed", and the front went to half tone.
     - L2 shows the open walkway and the stair. The say line: "The exit stair between the buildings stands in the 12.57 m courtyard".

7. **04 Area schedule.**
   - "Homes and program": Two-bedroom 3 × (60.2 net, **65 gross**) = 195; Three-bedroom+ 1 × (97.2, **105**) = 105; Homes 300; "Services, bicycles 40".
   - The floor table under it reads 80 net / **86 gross** a floor for the front building and 53/57 for the rear; total 346 / 373 m², 93%.

8. **05 Ledger.**
   - 196 rules. Layer A: 1 Conditional, 3 Pass, 1 Info, 156 not applicable.
   - The "Check fire distances" fold lists **only the front building's four faces**:
     - The right face is "a street from the streets on file, 1.11 m, 11.16 m to the centre line".
     - The rear face is "the lane, 20.97 m, 31.77 m to the centre line of the lane".

9. **Pre-application package**, rendered with `preappDocument(state.run)`: 35 `.pg` sheets, some of them blank padding. Read sheet by sheet in section 5.
   - **The generation flow** (opened, never made):
     - Seven steps: office, submission, team, lot today, letter, questions, check and make.
     - "One thing stops the package: The office's name".
     - Questions offers only the trees question.
     - Check lists the missing office name, PID and homes today.
     - Close said "The pre-application package was not made".

10. **Option B on lot 1** (rental, single building): step 3 read "Up to 4 here: 100% residential rental", family minimum 1. "Save as option B and run" gave Draft 20:25, plus a new open item **C1 "Below-market rental housing policy for rezonings"**.

11. **Comparison**, B with A selected:
    - The lead reads "**Draft 20:25 and Draft 18:31 propose the same building.**" (one is a single building for rent, the other a courtyard of two for strata).
    - The building table: storeys, height, floor area, FSR, yards, homes, family homes (2 against 4), trees. It has no form, building count, tenure, mix or coverage row.

12. **Lot 2** (16.7 × 36.7 m, 612.4 m²):
    - The lookup said "Lane behind: No. The City's lanes show none behind the lot". The plan shows a light strip directly behind the rear line, so I answered the lane question Yes.
    - Rental tenure, step 3:
      - "Up to 8 here: 100% residential rental (s.3.1.1.3(a))", "CMHC catalogue 7 fit".
      - **Single building:** 14.3 × 14.3 m, 2 ground flats of 102 m² and 3 flats of 4.8 × 14.3 m (68 m²) per upper floor. The homes buttons read 1–6 and 8, **with no 7**.
      - **Courtyard + stair between:** front 14.3 × 9.3 m (6 two-beds of 66 m²), rear 14.3 × 7.5 m (2 three-beds of 107 m²), "depth cut from 17.3 m".
    - **Run (Draft 20:28):**
      - 9 checks met; "Unit band up to 6 units" with 8 homes passing.
      - Plans: courtyard dimensioned **13.46 m**, walkways on both courtyard faces at L2, and a **bridge about 10 m long** from the stair (against the front building) across the courtyard to the rear walkway.
      - Exits: L2 conditional, farthest door 5.7 m.
    - **Side by side, tool's pick:**
      - 8 homes: Building A holds one 102 m² 2-bed and one 204 m² "3-bed + den". Building B holds six 51 m² 1-beds.
      - "Family units: 2 of 8; minimum 3 … **Not met**".
      - Side by side with Rowhouses: 2 homes, each "3-bed + den 306 m²".
    - **CMHC:** "7 of 13 … fit"; the Courtyard Sixplex fits at FSR 0.94. Saved as option B and run (Draft 20:29): both buildings as blocks, courtyard 11.43 m.

## 3. What works

- **The R1-1 numbers I checked agree with the schedule as I know it.**
  - Unit band: 4 homes on a 10 m / 306 m²+ lot, for strata and for rental. On 15.1 m / 557 m²+, 6 for strata and 8 for 100% rental.
  - FSR 1.00, 11.5 m / 3 storeys, a rear building at 8.5 m / 2 storeys.
  - The 6.1 m separation, the 0.9 m courtyard rear yard, the 33.5 m courtyard depth (30.4 m otherwise), the 19.8 m depth and 17.4 m width caps.
  - Family-unit minimums that change with tenure.
  - Each figure carries its clause, which is what I would cite back to an enquiry officer. (I could not re-verify s.2.2.8's exact counts from memory; the tool's are shown as read.)
- **Step 3 is the best part for my practice.**
  - The live checks under the form, "depth cut from 17.9 m to keep FSR 1.00", and the honest "the by-law's exclusions … are not modelled".
  - The mix boxes that say "up to N", and "Rowhouses up to N".
  - In ten seconds I can see what a 33 ft lot takes in each form.
- **The CMHC catalogue tested as drawn, with the reason each design fails** (width in the envelope, front + courtyard + rear against the depth, FSR). This is how I screen catalogue designs with clients.
- **The courtyard stair option is handled the way a careful architect would.**
  - It is offered on the courtyard form only and sized (2.4 × 5.37 m, 1.2 m walkways).
  - The exits read conditional, never pass, and the by-law's unread conditions and the 3.1.2.11(c) separation question are said plainly.
  - It is drawn on the Plans tab with walkways and a bridge.
- **Plans tab:** both buildings on one plan a floor, dimensions to the right and the foot, the north arrow at the bottom right, a scale bar, the street named. At 640–800 px the labels are legible. This drawing is close to what I would sketch for a client.
- **Block editor on two buildings.** Both stand on one canvas, a press on the other building takes it in hand, the stair is drawn and not editable, and the say line names the 12.57 m courtyard. That is exactly the behaviour Kai asked for.
- **Stale marking and option B.** "2 changes since this memo: tenure …; the R1-1 form", "Save as option B and run" and the Compare picker work without hunting.
- **The pre-application flow's check step** names what a planner looks for first (PID, homes today), and closing it makes nothing and says so.

## 4. What is not working

Each entry is reproduced on lot 1's run (Draft 18:31) unless it says otherwise.

1. **The front building stands in the right side yard.**
   - **Where:** lot 1, the courtyard form; every output.
   - **What happened:** the R1-1 form reads the lot's equivalent rectangle (10.0 m), so the building is 7.6 m wide. The parcel is about 9.94 m wide and its plate box is 7.51 m (FIG 01 caption; code site plan "7.55 m").
     - `massing.json`: the proposed footprint runs x −8.8 to −1.2; the lot's right line is at x ≈ −0.05 to −0.1.
     - The fire fold gives left 1.22 m and **right 1.11 m**.
     - The Summary, the code site plan and the package all say "Side yard 1.2 m … Pass".
   - **Expected:** the building sized to the parcel's plate box, or the 0.09 m encroachment said.
   - **Severity:** P1. A City plan checker measures the survey, not the equivalent rectangle.

2. **The massing behind the package and the fire read holds only the front building.**
   - **Where:** `massing.json` (one "proposed" mass, 7.6 × 11.37 m), ledger fire fold, package, section caption.
   - **What happened:**
     - The fire read lists only the front building's faces. Its rear face is read to the lane, 20.97 m and 31.77 m, straight through the rear building. There is no reading of the face between the two buildings.
     - Site coverage reads **23%** (the front building alone) on the package's Project Overview and Massing in Context, but **38%** on the code site plan (sheet 15) of the same package and in the R1-1 table.
     - The section caption says "plate 86.4 m² × 3 = 373.2 m²"; 86.4 × 3 is 259.2.
     - The letter and the header say "Plate 7.6 × 11.4 m".
   - **Expected:** both buildings in the massing, and so in coverage, fire, section, axon and package.
   - **Severity:** P1.

3. **The fire read takes an interior lot's side for a street.**
   - **Where:** ledger, Check fire distances.
   - **What happened:** "Right face 11.4 m long | a street from the streets on file | 1.11 m | 11.16 m to the centre line". The lot is second from the corner; the right side faces the neighbour's lot.
   - **Evidence:**
     - The site's `osm.frame.snapped_m.cross_street` names the corner's avenue with `"side": "right"` (in the run's ledger.json).
     - `ffm/fire.py:67-69` reads that key with no test that the street adjoins the lot. `lookup.adjoins` / `CROSS_FROM_LOT_M` exist for this case.
   - **Expected:** "a neighbouring lot", with the limiting distance at the lot line.
   - **Severity:** P1. It overstates the limiting distance by about 10 m on the face that matters most for openings.

4. **The lane's centre line is read as 10.8 m past the rear lot line.**
   - **Where:** step 02 "Lane behind" line; the fire read.
   - **What happened:** a standard City lane (6.1 m) puts its centre line about 3 m past the line. `ffm/fire.py:88` takes the lookup's figure (`site.suggested["context.lane_behind"].also`) when nothing else is recorded, so the lane face's limiting distance is inflated too. `lookup.lane_behind` accepts anything up to 12 m (`LANE_BEYOND_REAR_M`, lookup.py:441).
   - **On lot 2**, the lookup said no lane, while the plan view shows a light strip directly behind. That one is my reading of the map, not proven.
   - **Severity:** P1 for the fire figure; P2 for the lane offer.

5. **Home and area figures disagree between screens and inside the area schedule.**
   - **What happened:**
     - Step 3 / Summary: 2-beds of 86 m², a 3-bed of 114 m².
     - Area schedule, first table: 2-bed 60.2 net / 65 gross, 3-bed 97.2 / 105, homes 300 m².
     - Area schedule, floor table: 80 net / 86 gross a floor, 346 / 373 m².
     - Drawings program line: "3 two-bedroom 195 m², three-bedroom+ 105 m²".
     - Package, Unit Composition and Program: 60.2 / 97.2 net, "Each home at BC Housing's minimum net area". Project Overview: "Home sizes, net: BC Housing's minimums, 60.2 to 97.2 m²".
   - **Why it matters:** BC Housing's minimums do not apply to a strata multiplex (the area schedule's own lead says the R1-1 form sizes homes by its bands). A builder's pro-forma and a strata plan start from the unit areas, so this is the figure I most need right.
   - **Seen on lot 2 too:** the CMHC sixplex's program line reads "2 one-bedroom 76 m²" against the catalogue's 66 m² each.
   - **Severity:** P1.

6. **The package cites the rezoning family policy instead of R1-1's own rule, and leaves out the unit band.**
   - **Where:** package sheets 9 (Project Overview), 12 (Policy Context) and 20 (Unit Composition).
   - **What happened:**
     - "Family homes | at least 35% with two bedrooms or more, 5% three (the City's policy)".
     - The Policy Context lists "Family-unit requirement in rezonings" as applying to this lot, though no rezoning is sought.
     - The R1-1 s.2.2.8 minimum, which step 3 applies, is not on the overview.
     - "Homes | Permitted: Not checked": the unit band (4) is the multiplex's main figure. "Frontage × depth | Not checked" though the band and the 33.5 m courtyard depth depend on them.
   - **Severity:** P1, for a document addressed to the City.

7. **The rear building is held to 11.5 m in two drawings.**
   - **Where:** code site plan table ("Height, rear building 8.5 m, 2 storeys | 11.5 m outright | pass"); rear building elevation ("Outright maximum height 11.5 m").
   - **Expected:** 8.5 m / 2 storeys (s.3.1.2.5(a)), as step 3 and the ledger's A4 text say.
   - **Severity:** P1.

8. **"Outright" contradicts itself.**
   - Summary: "Outright: No".
   - The heights fold under it ends "**Allowed outright; no rezoning is needed**".
   - The code site plan says "**Allowed outright: yes, with conditions**".
   - All three are in the same run; the package reprints the code site plan.
   - **Severity:** P1.

9. **The comparison says two different schemes are the same building.**
   - **Where:** 02 Comparison, lot 1, B (single building, rental) against A (courtyard, strata).
   - **What happened:** "Draft 20:25 and Draft 18:31 propose the same building." The table has no rows for form, buildings, tenure, mix, home sizes or coverage, so it shows "same" almost everywhere.
   - **Severity:** P1 for the sentence; P2 for the table.

10. **The side-by-side form's own mix fails the family-unit minimum.**
    - **Where:** lot 2, rental, Side by side, the tool's pick.
    - **What happened:** six 51 m² one-beds in Building B and a 204 m² "3-bed + den" over two floors in Building A: "Family units: 2 of 8; minimum 3 … Not met". The courtyard form upgrades one-beds automatically; this form does not (r11.py:1103-1105 upgrades only a home whose `cap` reaches 2 beds).
    - **Expected:** a default that meets s.2.2.8, and homes of similar size across the two buildings.
    - **Severity:** P1.

11. **Step 02's "What R1-1 allows this lot" gives the district's caps, not the lot's.**
    - **What happened:** "Homes at most 8" (social housing) or "at most 6" (owned) on a 10 m lot whose band is 4. The Use row says "an apartment building here is not allowed outright" (the run later says "a multiplex of 4 homes").
    - **Severity:** P2.

12. **The courtyard is reported at its minimum while the drawings show double that.**
    - **What happened:** step 3 and the Summary read "Courtyard 6.10 m (min 6.1 m)". The Plans dimension **12.57 m** (lot 1) and **13.46 m** (lot 2). The FSR trim comes entirely off the front building's depth (17.9 → 11.37 m; 17.3 → 9.27 m), so the "Courtyard (m)" chips (6.1 / 7.5 / 9 / 12) have no visible effect.
    - **The consequence on lot 2:** a bridge about 10 m long crosses the courtyard to the rear walkway.
    - **Severity:** P2. My reading as a designer: I would keep a 6.1–9 m courtyard and give the floor area to the rear building or a deeper front.

13. **The exits help line prints with every figure blank.**
    - **Where:** 03 Drawings, under Exits, on every R1-1 run (both lots, the CMHC run too).
    - **What happened:** "Two exits over m² or persons; travel at most m (not sprinklered, assumed); stairs at least the lesser of m and half the diagonal apart; a dead end at most m. A core m wide holds two stairs of m."
    - **Evidence:** `ffm/ui/figures/cards.js:587` interpolates `eg.limits.*`, which is empty on these plans.
    - Related: the card's head says "BC Building Code 2024, Part 3" while D2 says "Part 9", and a 4-home multiplex is Part 9.
    - **Severity:** P2.

14. **Floor to floor is the height divided by the storeys.**
    - **What happened:** 3.83 m (front) and 4.25 m (rear). The letter of intent says "3 storeys at 3.8 m floor to floor", and the courtyard stair is sized for 4.25 m (5.37 m long). There is no floor-to-floor control on the R1-1 forms.
    - **Expected:** about 3.0–3.1 m with the roof in the height, or a control.
    - **Severity:** P2. I would not send a letter saying 3.8 m.

15. **CMHC Fourplex 01 is refused on the lot it was designed for.**
    - **What happened:** "374 m² on 373 m² = FSR 1.00 … Not met", 0.6 m² over on gross area, while the by-law's exclusions (7.5 m² per stacked unit, among others) are not modelled.
    - **Related:** the duplex homes read 153 m² each, which counts the half storey as a full floor (102.2 × 3 / 2). The catalogue's gross is 322 m² with a 52 m² ADU, so the duplex is about 270 m², not 306.
    - **Severity:** P2.

16. **Package questions and variances miss the scheme's real question.**
    - **What happened:** the only drafted question is trees. The tool itself says, of the stair between the buildings, "is the City's to confirm" (3.1.2.11(c) separation) and that more than one principal building needs the Director's approval (2.2.9). Neither is offered as a question in the flow's Questions step.
    - **Related:** "Variances Sought" (sheet 24) lists only the conditional use, which is not a variance.
    - **Severity:** P2.

17. **The package's floor plans draw each building alone, as one block.**
    - **What happened:** sheets 28–29, at 1:75, the conventions followed. But there is no stair, walkway, bridge, entries or lot lines, and the rear "3 bed 57 m²" is half a 114 m² two-level home. The Plans tab in the app draws both buildings together with the stair, which is the better drawing.
    - **Severity:** P2.

18. **The site plans do not dimension the buildings or their separation.**
    - FIG 01 dimensions only the yards and the plate box.
    - The code site plan names the buildings but gives no separation; neither draws the courtyard stair (CLAUDE.md lists this gap).
    - **Severity:** P2. Separation is the first thing an enquiry officer checks on a courtyard multiplex.

19. **Open items and program carry other kinds of project.**
    - C1 "Below-market rental housing policy for rezonings" is opened on a rental R1-1 permit, and "E1 BC Builds" on strata.
    - "Services, bicycles 40 m² … below grade" sits in the program, area schedule and package of a multiplex with no basement.
    - **Severity:** P2.

20. **Block editor program rows give impossible figures.**
    - The rear building's row: "105 m² · 19.5 m wide = 111 m²", on a 7.6 m plate. The front's: "65 m² · 13.5 m wide = 65 m²" for an 86 m² block.
    - "The flats the R1-1 form gives it" is said of a townhouse.
    - **Severity:** P2/P3.

21. **Smaller gaps in the homes controls.**
    - The single building on lot 2 offers homes 1–6 and 8, with no 7.
    - Fewer homes still fill every storey: 2 rowhouses become two 306 m² homes.
    - The tenure defaults to Social housing on an R1-1 lot.
    - The lane question's help speaks only of RT-3.
    - **Severity:** P2.

22. **Polish.**
    - **Rounding:** lot width 10 / 9.9 / 9.95, plate 7.6 / 7.55 / 7.51 / 7.5, depth 37.3 / 37.25, area 373.4 / 371 / 370 / 370.5 m², plate depth 21.6 / 21.7 m. All are in one package.
    - **Labels:**
      - The package's Section A–A caption says "Across the frontage" for a section along the depth.
      - The Axonometric view is headed "FIG 03 · PLANS BY PROGRAM".
      - "Unit band up to 6 units" with 8 rental homes passing.
      - Heights read 11.49 against 11.5.
    - **Severity:** P3.

## 5. The outputs

- **01 Summary.** Clear, and the R1-1 fold (floor by floor, the checks) is useful. The outright contradiction (item 8) and the district-wide caps at step 02 (item 11) need fixing.
- **02 Site plan.**
  - FIG 01 follows the conventions: north arrow bottom right, scale bar, dimensions at the foot and the right, thin lines. At this scale the lot is about 210 px long, so the buildings are hard to read; it needs a zoomed sheet.
  - The code site plan is the right drawing to send. It needs the separation and building depths dimensioned, the stair drawn, and the rear building's 8.5 m limit.
- **03 Drawings.**
  - **Plans:** the best drawing in the tool for a multiplex. It needs entries for every home (the rear townhouse's path down the 1.2 m side yard is not shown) and the side-yard path to the courtyard stair.
  - **Section:** fine as a diagram, but the caption arithmetic and the 3.83 m floors are wrong, there is no stair, and the rear building's height is not labelled.
  - **Elevations:** carry the wrong limit for the rear building.
  - **Axonometric:** two exploded stacks. I would rather see the pair on the lot.
- **04 Area schedule.** The two tables contradict each other (item 5). For a City enquiry or a strata budget I need instead:
  - one row per home (U1… with floor, levels, bedrooms, gross and net);
  - FSR by building and storey;
  - the exclusions taken.
- **05 Ledger.** Thorough and cited; the 156 not-applicable rows are noise for an R1-1 lot. The fire fold is wrong for a two-building lot (items 2–4).
- **Pre-application package, sheet by sheet** (35 sheets with padding, for 4 homes):

  | Sheet(s) | What it holds | My verdict |
  |---|---|---|
  | Cover (1) | Axon in context | Fine once the office name is filled in |
  | Project Team (2) | "Office not given", arborist to be engaged | Fine |
  | Letter of Intent (3) | Clear structure | Redo "3.8 m floor to floor" and the one-plate description; add the separation and multiple-building questions |
  | Contents (4) and dividers | | Too many dividers for this scale |
  | Site Overview (8) | Site data | Good; PID to be given |
  | Project Overview (9) | Figure table | Redo: coverage 23%, family policy, Homes "Not checked", home sizes from BC Housing |
  | Policy Context (12) | Policies | Remove the rezoning family policy |
  | Site and Context (13) | Site plan in context | OK |
  | Existing Site (14) | | OK |
  | Code Site Plan (15) | | Fix the rear height limit and "Allowed outright: yes" |
  | Massing in Context (18) | | Coverage 23% |
  | Section (19) | | Caption and floor to floor |
  | Unit Composition and Program (20–21) | | Areas from BC Housing minimums: redo |
  | Shadows (22) | | Shows only the front mass |
  | Elevations (23) | | Rear limit |
  | Variances (24) | | Nothing to vary: drop it or say "none" |
  | Questions (25) | | Add separation and 2.2.9 |
  | Floor Plans (28–29) | | Redo as both buildings with the stair |
  | Area Schedule (30) | | Matches the floor table; keep |
  | Clauses, Sources, About (31–34) | | Fine |

  **Would I send it?** Not as is. A City enquiry for a 4–8 home multiplex is 6–10 pages in my practice: site data and overview table, code site plan, plans, section, elevations, area schedule, questions. With the fixes above and a short mode, I would send it.

## 6. Features and scenarios I want next (ranked)

1. **4 against 5, 6 and 8 homes, strata against rental, side by side.** Run one lot as 4 strata, 6 strata and 8 rental and compare home sizes, mix, family units, coverage, outdoor space and the money for each tenure (strata sales against rental NOI), so a builder can pick a tenure in one meeting.
2. **Where the FSR trim goes on a courtyard.** Keep a 6.1 m courtyard and choose to deepen the front, deepen the rear, or step the rear down. That gives a real courtyard instead of a 12–14 m gap with a 10 m bridge.
3. **Keep the existing house.** Retain the front house (character house, existing suite), add a rear building and infill, and see the unit count, the FSR and the separation it leaves.
4. **The by-law's floor area exclusions.** Take the 7.5 m² per stacked unit stair, exterior stairs and walkways, and storage and bicycle rooms off the FSR. That turns Fourplex 01's "374 on 373 m²" into a pass and gives back the 10–20 m² a builder pays for.
5. **Fire access and separation for the rear building.** The travel distance from the street, the side-yard path width, sprinklers, and the limiting distance between the two buildings and to the lane. On a 33 ft lot this decides whether the rear building works at all.
6. **A laneway-side building with no parking.** Show the rear building's lane face, garbage and bicycle storage at the lane, and say that no parking is required.
7. **Basement and cellar suites.** Test a below-grade suite in the front building as one of the homes, with its egress and the floor area it does or does not count.
8. **Drawings closer to a permit set.** Unit plans with stairs and doors, every entry, a site plan DXF with both buildings, and the City's multiplex permit checklist as a cover sheet.
9. **Two 33 ft lots assembled to 66 ft.** Merge two lots, read the band for the assembly (8 rental, rows front and back), and compare it with two separate fourplexes.
10. **A short "multiplex enquiry" package of 6–10 sheets.** For a small multiplex, cut the package to that length (described in section 5).

## 7. My top three changes, in order

1. **One scheme, one set of figures, everywhere.**
   - Put both buildings in the massing, so coverage, fire, section caption, axon, shadows and package read the pair.
   - Size homes by the R1-1 form in the area schedule, program and package; drop the BC Housing minimums for R1-1 forms.
   - Report the courtyard as drawn.
   - Hold the rear building to 8.5 m / 2 storeys on every sheet.
   - Give one outright answer.
2. **Build the R1-1 form on the real parcel.** Size the building to the parcel's plate box (7.51 m, not 7.6 m) or say the encroachment, and fix the fire read's inputs: the cross street on an interior lot (fire.py:67-69) and the 10.8 m lane centre line (fire.py:88, lookup.py:441).
3. **A small-multiplex package and a real form comparison.**
   - Cut the package to about 10 sheets.
   - Project Overview with the unit band, s.2.2.8 and separation.
   - Questions drafted from the stair-between separation and 2.2.9.
   - Floor plans of both buildings together with the stair.
   - Make the comparison name form, buildings, tenure, mix, home sizes and coverage, so it never says two different schemes are "the same building".

## 8. Files my testing wrote

All under the repository's `outputs/`; each folder holds 14 files: area-schedule.csv, axon.svg, elevations.svg, layout.json, ledger.json, massing.json, massing.svg, memo-short.md, memo.html, memo.md, plans.svg, proforma.json, site-plan.svg and stacking.svg. The site-id folder names contain the private lots' addresses, so they are given here by lot and timestamp. Each timestamp is unique under `outputs/`:

- `outputs/<10 m lot's site id>/2026-12-08T18-31-07`: lot 1, option A, courtyard, strata, 4 homes.
- `outputs/<10 m lot's site id>/2026-12-08T20-25-49`: lot 1, option B, single building, rental.
- `outputs/<16.7 m lot's site id>/2026-12-08T20-28-04`: lot 2, option A, courtyard, rental, 8 homes.
- `outputs/<16.7 m lot's site id>/2026-12-08T20-29-07`: lot 2, option B, CMHC Courtyard Sixplex.

To find them: `Get-ChildItem outputs -Recurse -Directory | Where-Object Name -in '2026-12-08T18-31-07','2026-12-08T20-25-49','2026-12-08T20-28-04','2026-12-08T20-29-07'`. If those site folders end up empty, remove them too.

- **Nothing else:** no files under `sites/` or `options/`, no downloads, no repository edits, no git commands.
- **Shared browser storage:** I moved the step-01 map's saved view to my R1-1 block. I typed nothing into the pre-application flow, office, name or theme.
- **This report:** `C:\Users\kaili\AppData\Local\Temp\claude\s\354851818356\scratchpad\panel\multiplex.md`.
