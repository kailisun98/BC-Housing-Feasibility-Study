# A City of Vancouver planner walks the planner's flow (8 Dec 2026)

An AI role-play, not a practitioner: never quote it or credit it as one. Claude played a rezoning planner in the City's
planning department and drove the local server (`python -m ffm ui`, today's code at 990e765) in a browser. Every
finding below was seen on screen; the wishes are the persona's, labelled as wishes.

## The planner's three tasks

1. **A counter enquiry.** "What can 609 Heatley Ave take?" From the home page, with City planner chosen.
2. **A rezoning test.** RT-3 lots at Keefer St and Heatley Ave, facing MacLean Park: R1-1, then RM-4 and RM-1 for
   social housing. Keep the scenarios, compare them, download the comparison and copy a link for a colleague.
3. **An applicant's scheme.** A 15-storey 375 Glen Drive scheme sent by an architect, opened from the chip in the top bar.

The test run and the scenarios kept in the browser were deleted afterwards.

## What works

- **Finding and choosing lots.** The address box adds the lot at once. Pressing neighbours adds them. The sheet says
  which lots join into one site ("668 + 658 + 648 Keefer St, 1,133 m², sharing 74.4 m of lot line") and which stand
  alone ("609 Heatley Ave touches none of the others"), and that a consolidation is the City's to approve. That is
  how a planner thinks about it.
- **As zoned beside tested.** Homes, people, floor area, FSR and homes a hectare, as zoned against tested, with the
  change. Reading the same lots for a tenure ("social housing by a non-profit") changes the figures and says why.
- **The axonometric.** The tested envelope among the 2009 footprints, with the as-zoned cage, the setback lines and
  each building labelled ("RM-4 · 19.8 m · 44 homes · 3 lots as one"). Turn and tilt work. This is the view the
  planner would put in front of a manager.
- **Honest framing.** "Capacity under the written rules, not a forecast"; "tested, not in force"; placeholder yards
  named as placeholders. The transit-oriented line says plainly that no tier applies and that bus exchanges are not read.
- **Kept scenarios.** A typed name is kept. Each has a link that rebuilds the lots and the test. The comparison
  downloads with every lot, its district and area, and a link back.
- **The scheme hand-off.** The chip says who sent what; one click moves the map to the site, chooses the lots and reads
  the scheme against the zoning in force, Height and FSR each with a mark.

## What is not working

Ranked by how much they would stop a planner trusting or finishing the work.

1. **The walkthrough throws the planner out of their page.** Walkthrough on the planner's page runs the development
   manager's tour ("This walkthrough follows a development manager"). Closing it leaves the page on the reader's
   "No memo is open", with the map gone and the role still "City planner". The planner has no tour of their own.
2. **A scheme fails on yards the tool made up.** On 375 Glen Drive the Yards row reads a red fail ("stands 0.7 m into
   the front yard") while saying in the same breath that the yards are "the tool's placeholders, not the schedule's".
   The status line then says the scheme is "past its limits", though Height and FSR are within. Placeholder yards
   should make the row uncertain, never a fail (inside them it already reads uncertain).
3. **The district in force is called a test.** Choosing RT-3 on an RT-3 lot reads "Tested, not in force" and "0 homes
   and 0 people of capacity". The planner's first question, what the lot allows today, has no answer until a district
   is chosen, and choosing the one in force words it as a rezoning.
4. **"Standing today" is not believable.** 609 Heatley Ave (567 m²) shows "roughly 2,059 m² of floor in 2 buildings",
   FSR 3.6 on a lot zoned 0.60; the four lots show 2,689 m² against 1,020 m² as zoned. It is the 2009 footprints times
   storeys guessed from the recorded height at 3 m a storey, so a pitched roof counts as a floor. The sheet doesn't say how
   it is estimated, and there is no way to see which buildings were counted.
5. **The map has no zoning on it.** Districts are not drawn or labelled until a lot is chosen, and the address from
   the home page centres the map but marks no lot ("Press its lot … nothing is chosen yet"). The planner must type the
   address a second time.
6. **The setbacks line is hard to read on several lots.** "front 6.1 m, side 2.1 m, rear 10.7 m (RM-4) on 2; front
   3.7 m, side 0.38 m, rear 20 m (RT-3) on 1; …" mixes the tested and in-force schedules in one sentence, and a 0.38 m
   side yard reads as an error. "The schedule, as the rules hold it, sets none" for RT-3's front yard should be
   checked against the schedule before a planner sees it.
7. **The tables have no height or storeys.** The comparison table, the kept scenarios and the downloaded comparison
   carry homes, people, floor area and FSR, but not height or storeys, the first figures a planner reports. A single
   567 m² lot reading FSR 3.0 and 22 homes at 19.8 m raises no question about frontage or site-size minimums.
8. **Smaller.**
   - The comparison downloads as Markdown (`.md`); planners work in Word and Excel.
   - The same scenario can be kept twice without a word.
   - The district list is a flat list of 52 codes with no names or grouping.
   - The axonometric opens zoomed far out on a sent scheme, which is small in the middle.

### Fixed the same day (Kai: "Fix the top four")

1. **The planner's own walkthrough** (`tour.js` `PLANNER_TOUR`, chosen when the planner's page is on screen): six stops
   over the role, the lots, Plan and axonometric, the test, what changes and keeping it, and schemes from architects.
   It changes no layout, so closing it leaves the map and the sheet where they were.
2. **Placeholder yards make no fail** (`area._scheme_read`). A scheme standing into a yard the tool made up reads
   uncertain; a fail stays only where it stands into a yard the schedule sets. 375 Glen Drive now reads uncertain.
3. **The zoning in force reads as today** (`planner.js` `inForceTest`, `todaySay`). With RT-3 chosen on an RT-3 lot,
   the headline is "4 homes · RT-3 is the zoning in force on this lot: what it allows today, not a change". The status
   line, step 3's summary, the foot line and the print view say so too. The most a district's clauses allow, the
   planner's own envelope and R1-1's forms still read as changes.
4. **"Standing today" counts whole storeys and says how** (`area._storeys_in`, `EXISTING_WORDS`). It counts a storey
   for each whole 3 m of wall height, with half a metre's grace, using the City's average height under a pitched roof.
   The sheet names the method. 609 Heatley Ave now reads 1,467 m² in its two flat-roofed buildings (282 and 310 m² on the
   ground, 10.9 and 8.3 m tall) where it read 2,059 m².

Checked in the browser and by `tests/test_generalist.py` (`SchemeToThePlanner`, three tests more).

### Fixed later the same day (Kai: "fix the remaining issues and add" three wishes)

5. **Zoning on the map** (`planner.js` `DISTRICT_FAMILIES`, `zoneLabel`, `zonesInView`). Each district is named on the
   map: on the larger outlines when zoomed out, and once on a lot near the middle of its lots when zoomed in. The caption
   has a key: each district's wash, its code, and its family's words once. The home page's address now chooses its lot
   once the lots are drawn (`goTo` sets `V.pending`), and a press takes it off.
6. **The setbacks line** (`yardsHtml`) lists each district's yards on its own line, marked tested or in force. A side yard
   under the schedule's figure gives its reason: "0.76 m (10% of a lot 7.6 m wide, s.3.1.2.6)". A yard the tool supplied
   quotes the schedule's own note, for example RT-3's front: the average of the neighbours' front yards, at most 3.7 m.
7. **Height and storeys** are in the results table, with a range where the lots differ, and in the headline, the kept
   scenarios, the Markdown and both spreadsheets (`area._totals` `height_m`, `height_low_m`, `storeys`, `storeys_low`).
   A note under the test (`siteSizeHtml`) says whether the district sets its density by the lot's area, frontage or
   width. Where it sets nothing, the note says a small lot reads the full ratio and counts the lots under 920 m² or
   15.2 m wide.
8. **Smaller.** The comparison downloads as a spreadsheet, with Markdown under "As text". The same lots under the same
   test are kept once (`sameScenario`). The district list is grouped by family (`<optgroup>`). A tall scheme is
   framed at 1.6 times its height, where it was 3 (`frameOn`).

Added from the wishes:
- **Exports.** "PDF, one page" prints the view through the local server's headless Edge (`pdfView`, `POST /api/pdf`),
  with the print dialog as the fallback on the web build. It was checked at one page for a block of 15 lots. When more
  than six lots are drawn, the drawing labels each kind of envelope once ("· on 13 lots"); the print lists six lots
  and counts the rest. "Spreadsheet" writes the view as an .xlsx (`planner-scenarios.js` `viewSheets`): Summary, Lots
  and Notes. `xlsx.js` is a small Office Open XML writer, a stored zip with no library. Both files opened in Excel.
- **Levies, a first figure** (`ffm/levies.py`, `R.levies`, `levyHtml`). It covers the City-wide and Utilities DCLs and,
  from 30 Sep 2026, the amenity cost charge, each by floor space ratio band, on the floor area of the buildings the
  test gives. It also shows the floor area past what the zoning in force allows. Social housing reads as exempt, with
  the amount it would otherwise be. It leaves out area-specific DCLs, Metro Vancouver's and TransLink's charges, a
  rezoning's negotiated contribution, and waivers. The rates come from secondary summaries of the City's bulletin and
  council reports (`VERIFIED = False`): confirm them before quoting a figure. The module is outside the rule stack, so
  no fingerprint moved.
- **A whole block or a corridor** (`chooseArea`, `startDraw`, `areaShape`). "Draw round a block" or "Draw along a
  street" (with a width either side, 40 m by default): the planner presses points on the map and then Finish. The
  City's records are read in 200 m circles that cover the area, up to about a kilometre across. Every parcel whose
  middle falls inside is chosen, up to 300, and read lot by lot (`assemble: false`), never merged into one site. The
  area travels with a kept scenario and a link (`area=block~lat,lon~…`), and its lots are gathered again on opening.
  Checked: a block of 15 lots by Heatley Ave and Keefer St, and a corridor of 46 lots along E Pender St.

Still open: uses, frontage and fire in the scheme panel's limits; the corner lot's street-side yard; a reply to the
architect; policy overlays; shadows on parks. The sent scheme's framing was not checked in the browser.
`tests/test_planner_second_pass.py` covers the levies, the totals and the page's pieces.

## Features the planner hopes to see

- **Policy overlays.** The Heritage Register and heritage areas (609 Heatley Ave is in Strathcona), the Rental Housing
  Stock ODP and the Tenant Relocation and Protection Policy (existing rental homes to be replaced), view cones, and
  area plans. Without them a tested district reads cleaner than it would at the counter.
- **Shadows on parks.** These lots face MacLean Park. The architect's drawing already draws equinox shadows; the
  planner's axonometric should too, with the shadow falling on the park measured.
- **Per-lot results.** One row a lot, so a planner can see which lot carries the capacity and which is a remnant (the
  141.7 m² lot at 668 Keefer St).
- **Height and storeys everywhere**, and a site-size or frontage check where a schedule sets one.
- **A reply to the architect.** From the scheme panel: comments per row, "revise and resend", or "ready for a
  pre-application meeting", sent back through the same inbox. Today the hand-off is one way.
- **Exports a planner can file.** A one-page PDF of the view, the table and the drawing for a manager or a report
  appendix; the comparison as a spreadsheet.
- **Amenity and levies.** A first figure for the development cost levy and the community amenity contribution on the
  floor area added, or at least the floor area they would apply to.

## Other workflows the planner would use it for

- **Area-plan capacity.** Draw or pick a whole block or corridor and test a district or envelope across it: homes,
  people and floor area added, net of what stands. Today it is lot by lot within 200 m of the centre.
- **Counter enquiries.** A lot's reading under the zoning in force, printed or linked for the enquirer, with the
  questions it cannot answer listed (heritage, tenants, trees).
- **Pre-application triage.** Rank schemes in the inbox by how far each is past the limits, so a planner knows which
  to meet first.
- **Policy what-ifs.** Compare a district change with a transit-oriented tier, or two versions of a district's
  limits, on the same lots, side by side.
- **Monitoring.** Keep a scenario and re-read it when the rules change, with the difference shown, as the memos do
  with "Run again".
