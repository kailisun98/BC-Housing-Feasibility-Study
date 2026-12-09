# First Read panel, 8 Dec 2026: the laneway architect (slug `laneway`)

## 1. Persona and project

I'm a sole practitioner in Vancouver. Most of my work is laneway homes and secondary suites for homeowners: the existing house stays, and a one- to two-storey house goes at the back of the lot on the lane. The first meeting is usually about what is possible, before the owner pays for a survey.

Lots I used (no addresses given):
- **Lot A**, the main test: a 10.1 × 37.1 m (373.5 m²) R1-1 interior lot with a lane, in Kensington-Cedar Cottage, East Vancouver.
- **Lot B**, the wider case: a 15.1 × 37.2 m (561.5 m²) R1-1 interior lot with a lane, a few doors along.
- **Lot 0**: a 10.1 × 37.1 m R1-1 lot across the street with no lane behind. I used it to test the lane reading.
- **The corner case**: I tried the lot at the end of Lot A's block. First Read did not read it as a corner (a strip of land lies between it and the cross street on the City's parcel map), so I have no real corner-lot result.

What I tested:
- Can the tool hold the project at all: the house kept, a small building at the lane, its size and height, and its distance from the house?
- What it does with "Do the buildings on the lot stay?", the courtyard form's rear building, the CMHC catalogue's accessory units and the owner's "laneway" intent.
- Does it mislead a homeowner?
- Are the drawings and the City package any use at laneway scale?

I used the architect's sheet (`app.html?role=architect`) in my own browser tab. The usage-limit cut-off closed that tab partway through. I reopened my run in a new tab and finished there.

## 2. The walk

1. **Lot 0 at step 01.** First Read found it from the City's address list: "R1-1 · 373.4 m² · 10.1 × 37.1 m". At step 02 it read "Lane behind: **No**. The City's lanes show none behind the lot as it is fronted." I checked this against the road data the run loaded (`state.site.osm.roads`): the City's lane pieces at the lot's rear line run on the blocks either side, not this one. The map also shows a lot facing the side street sitting behind it. **So the reading is right.** Because a laneway needs a lane, I moved across the street.
2. **Lot A at steps 01 and 02.** "Lane behind: **Yes**. A lane runs behind the lot, its centre line about 3.0 m past the rear lot line." The setbacks filled in from R1-1: front 4.9 (s.3.1.2.6), side 1.2 (s.3.1.2.7), rear 10.7 (s.3.1.2.8(b)). The line under them read "The plate they leave is 7.7 × 16.16 m." I chose "Owned, to live in or to sell", "Do buildings on this street stand on their lot lines? No", and **"Do the buildings on the lot stay? Yes"**.
   - The plan then said: "The building kept on the lot, with 3 m round it, leaves no room inside the setbacks for a new plate: no new building is drawn."
   - A new question appeared: "How much floor does the building that stays have?"
   - The City's footprint for the house is 141.9 m², 6.3 m high, about 7.3 to 27.2 m back from the front line (from `buildings_on_site_omitted`).
   - "What R1-1 allows this lot, clause by clause" now read: "Floor area at most 89 m²: 373 m² less the 284 m² the building kept on the lot uses (a reading for the City to confirm)". That is the footprint × 2 storeys, from 6.3 m ÷ 3 m.
   - Below the warning, the line still read "The plate they leave is 7.7 × 16.16 m".
3. **Lot A, step 03, Single building.** The default was "Single building · 4 homes". The panel read "7.7 × 16.2 m 3 storeys, 11.5 m … Floor area 373 m² FSR 1.00 · every storey full", with all checks "Met". **The house I had just said stays is not in it.**
4. **Lot A, step 03, Courtyard.** The form is "a rear building 0.9 m off the lane (8.5 m / 2 storeys), with a courtyard of at least 6.1 m". With rear depth 6 m and 2 homes it gave:
   - front building "7.7 × 12.2 m 3 storeys, 11.5 m … U1 3-bed + den 281 m²";
   - rear building "7.7 × 6.0 m 2 storeys, 8.5 m … U2 2-bed 92 m²";
   - table rows "Courtyard 6.10 m (min 6.1 m) Within" and "FSR 1.00 … Within".

   The rear building is the right size for a laneway house. But the front building is a new 281 m² townhouse, not the existing house.

   The stop's plan and section (zoomed in) put both new buildings **behind the house, overlapping each other, the lower one past the rear lot line into the lane**. A note read "Front building runs past what the setbacks leave on the lot as it is drawn: the form was read on the lot's equivalent rectangle, 10.1 × 37.1 m."
5. **Every input → Site schedule.** I set "What the owner means to do: Keep the house and add a laneway house". This question is not on the guided architect sheet. I also set "Floor area of the building that stays (m²)" to 180 (a likely BC Assessment figure). The Option schedule still showed "Proponent type: Non-profit society", "Indigenous-led or partnered", "For women and children leaving violence".
6. **Run the rules (Courtyard, 2 homes).** Folder `…/2026-12-08T18-33-25`.
   - Title block: "FLOOR AREA 373 m² · FSR 1.00".
   - 01 Summary, "The build under R1-1": "FSR 1.48", table row "Floor space ratio at most 1 · 1.48 · Fail", "Use Multiple Dwelling: conditional".
   - Directly under that: "Courtyard: 2 homes … The schedule's 9 checks met".
   - "IS IT ALLOWED? **Not outright: rezoning required.**"
   - Six open items. Among them: "A laneway house: not in the rules read here · Uncertain · Owner · Ask whether a laneway house is allowed on this lot with what is proposed, and its size limits, before any drawing is paid for", and "A building kept on the lot · Conditional · Architect". The other four were A3 FSR (Manager), A6 uses, B1 SSMUH and C7 trees.
7. **02 Site plan.** The context plan shows "Kept building" dashed, with the new mass behind it and past the lane line. Caption: "Lot 371 m² … yards front 4.9, rear 0.9, sides 1.2 m leave **7.6 × 5.8 m** of plate box 3 m clear of the building kept". FIG 06, the code site plan, does not draw the house at all.
8. **03 Drawings.**
   - Plans: "Rear · Two-bedroom" is drawn at the "[the front street] · STREET SIDE" edge, overlapping the front building's "Three-bedroom+", with the entry arrow into it.
   - Section: the 3-storey 11.5 m mass sits across the rear lot line. The house is not drawn.
   - Axonometric and Stacking: as expected for two buildings.
9. **04 Area schedule.** Front building 3 × 93.6 m², rear building 2 × 46.2 m², "Total … 373.2". The kept house has no row.
10. **05 Ledger.** A3 "FSR 1.48 exceeds the outright maximum of 1.0 … new gfa 373 m², kept floor 180 m²". Layer E lists BC Housing CHF "Fail: proponent type (private) is not eligible", the Indigenous Housing Fund, the Women's Transition Housing Fund and Build Canada Homes.
11. **The pre-application package**, read in the page with `preappDocument(state.run)`. Cover: "Preliminary Project Inquiry · **Rezoning enquiry**". Letter: "We propose a floor space ratio of 1.48 against the 1 maximum of the R1-1 … would staff support it through the rezoning". "Questions for City Staff" has three questions: the FSR, enabling policy and trees. **The laneway question is not in it.** Sheet-by-sheet notes are in section 5.
12. **Lot A, Single building, run again with the house kept.** Folder `…/2026-12-08T20-24-50`. Title block: "Single building · 4 homes · 373 m² · FSR 1.00"; summary "FSR 1.48 … Fail … rezoning required". The site plan draws the new 4-home building **on top of** "Kept building". `massing.json` places the new footprint at (1.2, 4.9)–(8.9, 21.06) against the house's (1.0–8.7, 7.3–27.2), while its warning says "no new building is drawn".
13. **Lot B (15 m), steps 02 and 03, house kept.** City data: house footprint 108.9 m², 7.5 m high, 6.4–16.2 m back from the front. The clause list read "Floor area at most 343 m²: 561 m² less the 218 m² the building kept on the lot uses" and "Plate the yards leave 12.7 × 7.1 m, 90 m², … 3 m clear of the building kept". Step 03 still opened on "**Single building · 6 homes · 561 m²**": "12.7 × 14.7 m 3 storeys … 6 × 2-bed 94 m² … FSR 1.00 · every storey full", all Met.
    - "CMHC catalogue 6 fit" includes "Rowhouse + Accessory Dwelling Unit 01: … + 6.7 × 8.0 m, 1 storey" (the ADU 4.6 m to the peak, "U1 1-bed 52 m²") and ADU 02 at 5.6 × 8.2 m, 2 storeys. Those are real laneway-scale designs.
    - I drew ADU 01. The stop-03 plan puts the new rowhouse behind the kept house and the ADU overlapping it and past the rear lot line. The check "Front + courtyard + rear … = 32.70 m of 37.20 m · Met" leaves out the house.
    - I did not run Lot B.

## 3. What works

- **The lot, fast and right.** Area, frontage and depth from the City's parcel. R1-1 from the zoning map. This is the first thing a homeowner asks, and I normally pull it from VanMap by hand.
- **The lane reading is correct both ways** (Lot 0 no, Lot A yes, with the lane's centre line 3.0 m past the rear line). For my practice, "is there a lane?" is the first yes/no on a laneway. A tool that says no when there is none, rather than assuming one, earns trust.
- **The existing house is known before a survey.** Footprint, height and position come from the City's 2009 footprints. The package's "The Lot Today" says "142 m², 38% of the lot · 6.3 m, 2 storeys". The kept floor has a sensible default (footprint × storeys) and a box to type the BC Assessment figure, with a link to where to find it. **This is most of what a laneway mode needs on the input side.**
- **The clear zone behind the house is what I would sketch.** With the house kept, the run finds the plate box 3 m clear of it and 0.9 m off the lane: 7.62 × 5.84 m on Lot A, 12.7 × 7.1 m (90 m²) on Lot B. That is the laneway house's ground, roughly what I would draw on a napkin. (The 3 m gap is the tool's declared placeholder; I would want the schedule's figure.)
- **Rear building and CMHC ADUs come close.** The courtyard form's rear building can be set to 6 m deep, 0.9 m off the lane, 8.5 m and 2 storeys max ("7.7 × 6.0 m … 2-bed 92 m²"). The CMHC catalogue's ADU 01 and 02 are a 1-storey and a 2-storey laneway-scale home, checked against the rear-building limits ("roof peak 4.6 m under 8.5 m for a rear building, s.3.1.2.5(a)"). The parts of a laneway answer exist; they are tied to a new front building.
- **Honest about what it doesn't read.** "A laneway house: not in the rules read here … before any drawing is paid for", with who to ask (the DBS Centre's enquiry officer). That is exactly what I tell a homeowner. The roles note says the same.
- **Clauses cited with page numbers** at step 02 (s.3.1.1.2 p. 8 and 9, s.3.1.2.5(b) p. 9 …). The tree item (Schedule C, 3 trees on 374 m², an arborist report) is real for laneway work too.
- **Drawing conventions on the code site plan.** Dimensions on the right and bottom, thin lines (0.45 and 0.35 strokes), a 0–5–10 m scale bar, a north arrow bottom right turned to true north (−1.3°), the street named. The plans have a scale bar and north arrow. The appendix plans say 1:75 on 11 × 17.
- **The package's structure is a usable template.** Site data; the Existing / Permitted / Proposed / As read table; context plan; questions for staff. With the right content I would use this layout.

## 4. What is not working

**4.1 A laneway project can't be represented. "The buildings stay" is ignored by every R1-1 form at step 03.** P0 for this use; not the tool's core case.
- *Where:* step 03, all forms (Single building, Courtyard, Side by side, CMHC catalogue).
- *What happened:*
  - Lot A, house kept: Single building "4 homes … 373 m² FSR 1.00 · every storey full" (step 02 had just said 89 m² is left).
  - Lot B, house kept: "6 homes · 561 m²" (step 02 said 343 m²).
  - The courtyard's "front building" is always new, and there is no "rear building only".
- *Expected:* with the house kept and the intent "laneway", one new building in the clear zone, sized by the laneway clauses (or by FSR left, flagged as not the laneway test).
- *Evidence:* reproduced on Lot A and Lot B as in walk steps 3, 4 and 13.
  - `ffm/r11.py` never reads the kept floor (grep "kept": lines 564–571, a local list of kept items, and 1126, a comment; nothing about a kept building).
  - The module's own source line is "R1-1 District Schedule, s.3.1 Multiple dwelling" (r11.py:64), and its assumptions say "Single principal building" (r11.py:88).
  - CLAUDE.md:1514: laneway house rules "wait on the R1-1 sections Kai saves".

**4.2 The same read gives three FSRs and two verdicts.** P1.
- *Where:* 01 Summary and title block.
- *What happened:* title block "FSR 1.00"; R1-1 form "FSR 1.00 … Within … 9 met"; summary and ledger A3 "FSR 1.48 · Fail"; then "Not outright: rezoning required".
- *Expected:* one floor area. If the kept house counts, count it in the form panel and the title block too.
- *Evidence:* runs `…T18-33-25` and `…T20-24-50` (page text). `massing.json` "fsr": 1.481 with "kept_floor_m2": 180.

**4.3 A homeowner's laneway is called a rezoning, and the package is drafted as a rezoning enquiry.** P1.
- *Where:* 01 Summary "IS IT ALLOWED?"; package cover and letter.
- *What happened:*
  - "Not outright: rezoning required"; "Use · Multiple Dwelling: conditional".
  - Package: "Rezoning enquiry"; "We propose a floor space ratio of 1.48 … would staff support it through the rezoning"; "Beyond the Zoning in Force: Floor space ratio 1.48".
  - Cause: the kept house's floor is set against the multiplex FSR 1.00, plus the new multiplex.
- *Expected:* a laneway beside a kept house is not a rezoning question. The verdict should be "laneway house not tested here: ask DBS", not a rezoning. A homeowner reading "rezoning required" walks away from a project that is normally a permit.
- *Evidence:* `ffm/ui/preapp.js:554` picks the enquiry kind from the route ("rezoning" → "Rezoning enquiry").

**4.4 New buildings drawn on top of each other and past the rear lot line into the lane.** P1.
- *Where:* step 02/03 figures; 02 Site plan; 03 Plans and Section; package code site plan, section and cover axon.
- *What happened:* Lot A, Courtyard with the house kept:
  - `massing.json` front building y = 30.20–42.36 on a lot 36.97 deep, so 5.4 m into and across the lane.
  - Rear building y = 30.04–36.04, inside the same 7.62 × 5.84 m box.
  - The code site plan prints the labels "Front / 3 st." and "Rear / 2 st." on top of each other (site-plan.svg lines 11–14, y 377.4 and 376.0).
  - The courtyard check still reads "Courtyard 6.10 m (min 6.1 m) Within".
  - The warning blames "the lot's equivalent rectangle", but the parcel is a 0.999 rectangle.
  - The same overlap and overrun with CMHC "Rowhouse + ADU 01" on Lot B at step 03.
- *Expected:* refuse the form, or fit what fits in the clear zone and say so. Never draw buildings over the lane.
- *Evidence:* `ffm/massing.py:636` places each given building from the plate box (`box["y"] + b["dy"]`, or the box's rear for `at: "rear"`). Nothing checks that the form's total depth fits the box. The only result is the "runs past" warning at :656.

**4.5 With the house kept, the single building is drawn on top of the house.** P1.
- *Where:* 02 Site plan, run `…T20-24-50`.
- *What happened:* the 4-home building's footprint (1.2, 4.9)–(8.9, 21.06) sits over the house (1.0–8.7, 7.3–27.2). The run's own warning says "no new building is drawn".
- *Expected:* no building, or one in the clear zone.
- *Evidence:* reproduced (walk step 12; screenshot of FIG 01 with the blue mass over "Kept building"; `massing.json` of that run).

**4.6 The laneway question and the kept-building question are dropped from the City package.** P1.
- *Where:* package, "Questions for City Staff" and "Also for Staff's Advice".
- *What happened:* the read's open items say to ask the City whether a laneway is allowed, its size limits, and the separation from the house. The package asks only about FSR 1.48, an enabling policy and trees (and lists SSMUH and trees for advice).
- *Expected:* "Is a laneway house allowed on this lot, and at what floor area, height and separation?" should be question 1.
- *Evidence:* `ffm/ui/preapp.js:556–584` drafts questions from variances, the rezoning policy, tenants, trees, heritage and area plans only. Neither `coverage.laneway` nor `coverage.kept_building` is drafted, although `engine.py:336–340` gives the laneway item a City contact. preapp.js was edited by someone else at 20:26, after I read the package at about 18:40. The lines cited are from the file as it stands now, and they still have no such question.

**4.7 The "outright" mass at the lane is drawn at the front building's height.** P1.
- *Where:* 03 Section; package Section and Height, Massing in Context.
- *What happened:* "Outright: 3 storeys, 11.49 m, FSR 0.839 with the 180 m² kept", drawn in the 7.62 × 5.84 m box 0.9 m off the lane. The caption reads "limit 11.5 m, the outright mass at it (3 storeys)".
- *Expected:* a building that close to the lane is a rear building, 8.5 m / 2 storeys by the tool's own clause (`r11.py:106`). Under the laneway clauses I would expect lower still (my knowledge, not checked in the tool). A homeowner shown an 11.5 m box at the lane will expect a fight with the neighbours that need not happen.
- *Evidence:* run `…T18-33-25` `massing.json` outright mass (footprint y 30.2–36.04, height_m 11.49).

**4.8 Site coverage given two ways, both without the house.** P1. Coverage is a figure the City reads on every laneway application.
- *What happened:* package Project Overview "Site coverage: existing 38%, proposed **25%**". Code site plan "Site coverage **37%** (140 m², 2 buildings)".
- *Expected:* new + kept. My arithmetic: 140 + 141.9 = 281.9 m², about 75% of 373.5 m².
- *Evidence:* package text and site-plan.svg line 77.

**4.9 The kept house is missing from the code site plan, the plans, every section, the elevations and the area schedule. No separation is dimensioned.** P1 for laneway work.
- *What happened:* only FIG 01 (context plan) draws it, dashed, labelled "Kept building". site-plan.svg has no polygon for it. area-schedule.csv has no row for it.
- *Expected:* the house drawn in every drawing, with the dimension between the house and the new building. That dimension is what a reviewer checks first on a laneway.
- *Evidence:* the files in `…T18-33-25`. CLAUDE.md "keep the house" lists "the section does not draw the kept building" as not done.

**4.10 The package's home sizes aren't the drawn homes.** P2.
- *What happened:* "Unit Composition: Two bedroom 60.2 m² net, Three bedroom 97.2" and "Each home at BC Housing's minimum net area with the design allowance". The read drew a 92 m² 2-bed and a 281 m² 3-bed + den. BC Housing minimums mean nothing on an owner's laneway.
- *Evidence:* package text against the step-03 panel.

**4.11 Non-profit and funder residue on an owner's laneway.** P2.
- *What happened:*
  - The Option schedule asks proponent type (default "Non-profit society"), Indigenous-led, and leaving violence.
  - The ledger's layer E tests CHF ("Fail: proponent type (private) is not eligible") and lists IHF, WTHF and Build Canada Homes.
  - The package clause table row C2 reads "treatment of social housing … Proposed: social housing · DCL payable, CAC payable", although the tenure is "owned".
  - The title block shows "RENT TIERS not split".
  - A3 and B1 are given to "Development manager".
- *Expected:* for an owned project with no public money, none of this. The brief says the architect's sheet doesn't ask money or funders, but the ledger and package still carry them.

**4.12 Floor-to-floor is the height limit divided by the storeys.** P2.
- *What happened:* rear building "2 storeys × 4.25 m"; front "3 × 3.83 m"; package "3 storeys at 3.8 m floor to floor".
- *Expected:* a laneway storey is around 2.7–3.0 m in my practice (my judgement, not a by-law figure). At 4.25 m the elevations and the section exaggerate the building.

**4.13 The rear building is checked and drawn against the 11.5 m line.** P2.
- *What happened:* code site plan "Height, rear building 8.5 m, 2 storeys · 11.5 m outright · pass"; the rear building's elevations dash "outright 11.5 m". The tool's own clause text (ledger A4) says "rear buildings 8.5 m and 2 storeys, s.3.1.2.5(a)".
- *Expected:* the rear building against 8.5 m / 2 storeys.

**4.14 The owner's intent is not asked on the architect's sheet, and changes only an open item.** P2.
- *What happened:* "What the owner means to do" exists only in Every input → Site schedule. Set to "Keep the house and add a laneway house", it adds the "A laneway house" item. The forms, the verdict and the package wording don't change.
- *Expected:* asked at 02 beside "Do the buildings on the lot stay?" (the homeowner's sheet asks it, per CLAUDE.md "The homeowner on the architect's sheet"). It should steer the form.
- *Evidence:* walk step 5. `fields.js:51–52` holds INTENTS; `engine.py:336` reads it only for the open item.

**4.15 Step 02 contradicts itself after "the buildings stay".** P2.
- *What happened:* "The plate they leave is 7.7 × 16.16 m" stays under the setbacks while the figure says the kept building leaves no plate.
- *Evidence:* walk step 2 (page text after Yes).

**4.16 Lot area given three ways.** P3.
- *What happened:* 373.5 m² (site and code site plan table), "Lot 371 m²" (FIG 01 caption), "Lot polygon 370 m²" (code site plan note).

**4.17 Mix counter contradicts itself.** P3.
- *What happened:* "2 homes: 1 three-bedroom, 1 two-bedroom" beside "Three-bed up to 0" and "373 m² for homes holds, for example, 4 two-bedrooms … up to 4 homes".

**4.18 Switching the form resets the home count, and the change list misses the form switch.** P3.
- *What happened:* switching Courtyard → Single building reset Number of homes from 2 to 4. "1 change since this memo: homes 2 → 4" didn't list the form change itself.

**4.19 The rear building's elevation is "Front elevation · from the street".** P3.
- *Expected:* a laneway house is read from the lane.

**4.20 The "Every input" toggle can't be clicked.** P3.
- *What happened:* the toggle at the top of the inputs is covered by the docked sheet (a click lands on the sheet's `<section>`). The link at the sheet's foot works.

## 5. The outputs

**The read's tabs:**
- **01 Summary.** Well built for a multiplex. For a laneway it is wrong at the top line (rezoning required, FSR 1.48) and contradicts itself (4.2). The open items are the best part. The laneway item is the right advice.
- **02 Site plan.** FIG 01 is the one drawing that shows the kept house (dashed) and the 7.6 × 5.8 m clear zone. With the overrun fixed it would be useful to a homeowner. FIG 06 (code site plan) follows the conventions (dimensions right and bottom, thin lines, scale bar, north arrow, street named), but it omits the house, draws the buildings over the lot line and overlaps the two labels.
- **03 Drawings.**
  - Plans: overlapping buildings, the rear building at the street edge.
  - Section: mass in the lane, no house.
  - Axonometric and Stacking: fine as diagrams.
  - Elevations: storeys of 3.83 / 4.25 m, the 11.5 m line on the rear building.

  At laneway scale nothing here is usable yet. The 1:75 blocking plans would be the right scale for a 46 m² floor if the geometry were right.
- **04 Area schedule.** Clean per floor, but no row for the kept house, so it can't support the FSR it sits beside.
- **05 Ledger.** Traceable and cited. A3 shows "new gfa 373 m², kept floor 180 m²", which is the honest version of the arithmetic. Layers C2 and E are noise for this client.

**The pre-application package, sheet by sheet (the index lists 34 pages):**

| Sheet | As is? | What to do |
|---|---|---|
| Cover: axonometric of the block, "proposed 3 storeys, 11.5 m" | No | Redo: the house is missing and the mass sits at the lane |
| Project Team ("Office not given") | Fine | Fill in |
| Letter of Intent, "Rezoning enquiry" | No | Wrong kind of enquiry (4.3) |
| Contents | Fine | — |
| Site Overview: site data, The Lot Today, Build Summary | Mostly yes | Keep site data and Lot Today; Build Summary needs the house |
| Project Overview: Existing / Permitted / Proposed | Format yes | Fix floor area (180 kept + new), coverage (4.8) and use; drop the family-unit and BC Housing rows |
| Policy Context: SSMUH, family units, trees | Partly | Drop the rezoning family-unit policy; trees stay |
| Site and Context: context plan with "Kept building" | Yes, once fixed | Fix the mass overrun |
| Existing Site and Trees | Yes | Needs the arborist's trees |
| Code Site Plan | No | Add the house and the separation; fix the overlap (4.4, 4.9) |
| Massing in Context | No | 11.5 m at the lane |
| Section and Height | No | No house; mass in the lane |
| Unit Composition; Homes, Program and Stacking | No | BC Housing minimums (4.10) |
| Shadows | Would be useful | A laneway's shadow on the next yard is a real question, once the mass is right |
| Preliminary Elevations | No | 4.12, 4.13, 4.19 |
| Beyond the Zoning in Force | No | FSR 1.48 is an artefact |
| Questions for City Staff | No | The laneway question is missing (4.6) |
| Floor Plans, 1:75 | Format yes | Geometry wrong |
| Area Schedule | No | No kept house |
| Zoning and Code Clauses; Sources; About | Fine | Multiplex clauses only |

What I would send to the City as is: nothing for this project. What I would reuse: the site data, The Lot Today, the context plan, the trees page, and the layout of the whole package.

## 6. Features and scenarios I want next, ranked

1. **A laneway house mode under R1-1.** "The owner keeps the house; what fits at the lane?" One screen:
   - the schedule's laneway clauses: floor area allowance, storeys and height, separation from the house, lane and side setbacks, coverage, the parking pad or space;
   - the clear zone already found behind the house;
   - one sentence for the owner.

   Until those sections are in the rules, a "rear building only" option (the courtyard's rear building, or a CMHC ADU, without the new front building), marked "not tested against the laneway clauses".
2. **The existing house as a real object.** The City's footprint as an editable outline, its storeys and floor area (BC Assessment), drawn in every drawing and schedule, with the separation dimensioned. "Survey later; this is from City records."
3. **House + suite + laneway (the "both" intent).** "Keep the house, add a secondary suite, add a laneway: how many homes is that, and does anything change?"
4. **A one-page "what fits at the lane" sketch for a homeowner.** Plan, section and three numbers, in plain words, printable, before they pay for a survey.
5. **Cost ranges.** A laneway's build cost as a range, with the usual extras named (services from the lane, removing a garage, trees). "Is this $X or $2X?"
6. **Lane and access conditions.** Lane width, an existing garage, and the route from the street to the rear building for fire and servicing. That path is a frequent laneway issue (my experience; the fire distances module could grow into it).
7. **Say plainly when a laneway isn't possible.** No lane behind (as on Lot 0) and not a corner: say it at step 02 when the intent is laneway.
8. **Laneway vs multiplex side by side.** "Keep the house and add a laneway" against "take it down and build the 4-plex the zoning allows". The Side by side card is already the tool's strength. Owners ask exactly this now.
9. **Trees near the lane.** Root protection zones from the City's tree data against the clear zone.

## 7. My top three changes, in order

1. **Make "the buildings stay" binding everywhere.**
   - One kept floor in the form panel, title block, summary and package.
   - The house drawn in every drawing and in the area schedule.
   - New buildings placed only in the clear zone, and refused (never overlapped or pushed over the lane) when they don't fit. Fix `massing.py:636`.
2. **Add a laneway form under R1-1 (keep the house + one rear building) and make the owner's intent choose it.** Use the schedule's laneway clauses once Kai has saved them. Until then, the rear-building or ADU geometry alone, honestly labelled.
3. **Stop calling a laneway a rezoning.** With the house kept and a laneway intended, the verdict and the package should read "laneway house: not tested here, ask the DBS Centre", and that question should lead "Questions for City Staff" (`preapp.js:556–584`). Drop the non-profit and funder rows for an owned project.

## 8. Files my testing wrote

All under the repository's `outputs\`. The folder names are slugs of the private address of Lot A, so I give them by timestamp; `outputs\*\2026-12-08T18-33-25` and `outputs\*\2026-12-08T20-24-50` find them.
- `outputs\<Lot A's slug>\2026-12-08T18-33-25\`: the Courtyard run, 14 files (area-schedule.csv, axon.svg, elevations.svg, layout.json, ledger.json, massing.json, massing.svg, memo-short.md, memo.html, memo.md, plans.svg, proforma.json, site-plan.svg, stacking.svg).
- `outputs\<Lot A's slug>\2026-12-08T20-24-50\`: the Single building run, the same 14 files.
- The parent folder `outputs\<Lot A's slug>\` was created by these runs and holds nothing else.

Nothing else was written:
- No site or option was saved, and no PDF, CSV, DXF, package or memo was downloaded.
- Lots 0 and B and the end-of-block lot were looked up only, not saved or run.
- Outside the repo, only this report: `C:\Users\kaili\AppData\Local\Temp\claude\s\354851818356\scratchpad\panel\laneway.md`.

Browser:
- I closed my second tab (tab-3).
- My first tab disappeared when the pane closed at the usage cut-off.
- The shared page state may still hold my last unsaved draft: the end-of-block lot, taken to step 02. I did not change the role, theme or "Your name".
