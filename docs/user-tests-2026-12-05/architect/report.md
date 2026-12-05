# First Read in the browser: the architect's flow (5 Dec 2026)

**This is an AI role-play, not a usability study with a real person.** One AI agent played two people: a senior
independent UX/UI designer running a think-aloud session, and the participant, a project architect at a small
Vancouver practice (missing-middle housing and small rental buildings) whose client wants to know what a lot can take
before the practice commits fees. Nothing here is a practitioner's words or opinion, and none of it may be quoted or
credited as one. **Inputs:** from the home page's address box with "I'm a: Architect", "3820 Main St" first (no such
civic number; the geocoder landed on an FC-1 parcel of 664 m² near the False Creek Flats, and the tool refused it),
then **3825 Main St**, a C-2A commercial lot in Riley Park (235.5 m², 9.4 × 25.1 m, a one-storey building on it, a
lane behind, one lot south of the E 22nd Ave corner). Two neighbouring Main St numbers were typed to assemble a
second lot; neither is in the City's address list, and both were refused. The program: 4 storeys, 12 m, 889 m² (the
page's own "Use it"), 200 m² non-residential, 2 studios, 5 one-bedroom and 3 two-bedroom homes, secured market
rental, a private proponent, no public funding. Three runs were made (drafts 13:01, 13:03 and 13:05 under
`outputs/3825-main-st/`). Nothing was saved, issued, sent or downloaded. **Widths:** the browser pane at
1179 × 1249 CSS px, which is where most of the walk happened, then 1366 × 768 and 375 × 812.

## The walk

1. **Home page, address and "I'm a: Architect", Read this lot.** *Expected:* the lot. *Happened:* the tool opened in
   the architect's layout on "Is this the parcel?" with the lookup running. The address form skips the role dialog,
   so the six steps the role promises never appear.
2. **The lookup refuses a number that does not exist.** The card read "NOT TAKEN · You typed 3820; the City's list has
   no such number on this street… The City's nearest number on that street is 3825 Main St" with a "Look up 3825 Main
   St" button. The status strip above it said the opposite: "Found [the FC-1 parcel]… Check the parcel on the map,
   then use it."
3. **3825 Main St.** "C-2A · schedule in the rules · 235.5 m² · 9.4 × 25.1 m". The participant checked the outline on
   the map, saw it was the second lot from the corner, and pressed Use this site.
4. **"What the open data could not tell."** Nine questions, repeated in the left-hand Site schedule. The participant
   took the lane suggestion ("a lane runs behind the lot, its centre line about 3.3 m past the rear lot line. Use
   it"), answered "Do buildings on this street stand on their lot lines?" Yes and "Do the buildings on the lot stay?"
   No. Adding the neighbour failed twice ("Not added: the City's list has no such number on that street…"), so the
   participant gave up on assembling.
5. **"Use this site: open its schedules →".** *Expected (step 2 of the role):* the site plan, the section and the
   district guidelines. *Happened:* an empty memo with four placeholder answers ("DOES IT FIT THE FUNDERS?", "DOES THE
   MONEY WORK?") and the line "load the program under Option, set the date the rules are read on, then run the
   rules." No drawing and no limits.
6. **Option tab ("Load the program").** A 56-row schedule. Proponent type was already "Non-profit society", tenure
   "Social housing", and the Community Housing Fund and BC Builds were ticked. There was no suggestion to start from.
7. **Run with nothing entered**, to get the limits. The run went through ("Needed to run 2 of 5"). The guidelines
   table had Use and three yards only, with no FSR row and no height row.
8. **Entered 4 storeys.** The page offered "floor area up to 889 m² … Use it · height 12 m (4 × 3 m) Use it". The
   participant took both, added 200 m² non-residential and the mix, and set rental, private and no public funding.
   Ran again.
9. **Read the answers.** The guidelines table now read "Floor space ratio · at most 3.5 · 3.78 · Fail" and "Building
   height · at most 23 m · 12 m · Pass", each with its clause. Answer 1: "Not outright: rezoning required." Answer 2:
   "Not assessed… Not sought", with E2 "Fail… proponent type (private) is not eligible" under it. Answer 4: "Needs
   more sources… a $5.0M gap, 86%". The ask listed "WHICH PROGRAM: BC Builds, the Community Housing Fund".
10. **Drawings and areas.** FIG 01 drew the plan, north up. FIG 02, Section A–A, had the neighbours, the 23 m limit and
    "outright 7 storeys, 21.0 m". FIG 03 placed 4 of 10 homes, all at the plate's street and lane ends, with "level 2,
    no homes".
11. **The block editor** opened on the memo's own plan with "Fail · no core large enough for an elevator on every
    floor". Folding the inputs to give it room brought up a red banner, "Something went wrong: ResizeObserver loop…
    Reload the page". On level 2 the participant turned a non-residential block into a home (it became a studio, not
    the two-bedroom intended, which was probably our keyboard handling of the select). "Apply with 1 problem and run
    the rules" made Draft 13:05 and put the editor back on L2.
12. **Compare options.** Draft 13:05 against 13:03: "propose the same building". "Homes that fit the plate" read 5
    against 4, and most of the remaining rows were money. The two plans were not shown side by side.
13. **Check fire distances.** "Right face 24 m long · a street from the streets on file · 0 m · 10.05 m to the centre
    line of the street." That side is the corner lot, not a street.
14. **Export or issue back.** "Build it in Revit…" opened PowerShell and pyRevit instructions. "More formats" offered
    Short PDF, Memo as HTML, Memo as Markdown, massing.json and "Package for an architect". The only DXF is the block
    editor's "Export DXF". The Send panel was opened and closed with "Not now".
15. **Other widths.** At 1366 × 768 with the export panels open, the Answers panel starts at 1,233 px, below the fold.
    At 375 × 812 the guidelines table is 716 px wide inside a 306 px scroller.

## What is working

- **The lookup's refusal (stop 01).** It names the mistake and offers the real nearest number as one button. An
  architect who mistyped an address is back on track in a single press, and the tool did not quietly read the wrong
  parcel.
- **The lane and lot-line questions (stop 01).** The lane comes from the City's streets with its centre-line distance
  and a "Use it". "Do buildings on this street stand on their lot lines?" is exactly the right question for a C-2 lot,
  and its effect shows later: the setbacks go to 0 m and are marked Conditional against the schedule's 2.5 m with the
  Director's relaxation clause (s.3.1.2.7).
- **The guidelines table at the head of Answers, once figures exist.** The FSR row prints its clause and also says how
  the tool read it: "The tool reads social housing and secured market rental as rental tenure". The height row gives
  23 m and the 27.5 m a transit-oriented area allows. The Use row says "Mixed-Use Residential Building: conditional",
  and A4 spells out the C-2 trap: "it lists homes as a Mixed-Use Residential Building (conditional), which needs floors
  that are not homes". This is the table the participant came for and can check against the by-law.
- **Stale marking.** "The option changed after Draft 13:01: the memo on screen is Draft 13:01's until the rules run
  again." Nobody is left wondering which figures they are reading.
- **Plans that respect a blank-walled narrow lot (FIG 03).** With both side walls on the lot line, the plan puts homes
  only at the street and lane ends and says so: "Did not fit: … more storeys, a larger plate or a smaller program."
  That is the constraint an architect would find by hand, now found in a minute.
- **The editor's capacity line.** "FSR 3.78 of 3.50 · no room for a level (222 m² needed, 0 m² left) · height 12 of
  23 m" puts the limit beside the plate the architect is drawing.
- **Editing in place.** A block changes its program where it stands. Apply and run is one button, the editor reopens on
  the same floor, and "Run the rules reproduces this placement" says what happens next.
- **The fire-distance table's honesty.** Each face shows what it looks at and where that reading came from ("said",
  "from the streets on file", "assumed"). It ends "Uncertain" and passes nothing, which is right while the spatial
  separation tables are not in the rules. The values are another matter (see below).
- **Section A–A.** The neighbours' heights, the limit line and the proposed and outright storeys sit on one ground
  line, which is the drawing that sells the reading to a client.
- **Drafts before revisions.** Nothing gets an R number until it is sent, so experiments are cheap.

## What is not working

**P1 · The limits arrive after the program, and with no figures the table drops FSR and height.** *Where:* after
"Use this site: open its schedules", then Run. *Seen:* step 2 of the role ("Site plan, section and the district
guidelines") has nothing on screen until a run, and a run needs a program (step 3). A run with no figures was allowed
("Needed to run 2 of 5"), but its table had only "Use", "Front yard", "Side yard" and "Rear yard". FSR and height were
missing without a word: answer 1 just said "Floor space ratio cannot be computed: site area or gross floor area
missing." `package.guidelines` skips a figure row when the check recorded no limit. *Fix:* as soon as a site is used,
show the district's limits for this lot whatever the option says: FSR by tenure as m² for this lot (here 3.5 × 235.5 =
824 m² rental, 2.5 otherwise), height, the yards, the uses, and non-dwelling floor at grade (0.35 FSR). Mark "this
option: not given" until figures arrive, and add a pre-run card with FIG 01 and FIG 02 (lot, yards, envelope, height
limit).

**P1 · The floor area the page offers breaks the zoning.** *Where:* Option schedule, Building group. *Seen:* "From 4
storeys: floor area up to 889 m² (the plate box 9.25 × 24.04 m inside the setback envelope…) Use it". Taking it gave
FSR 3.78 against 3.5, a Fail, and "Not outright: rezoning required". The figure comes from the plate box alone; the
FSR is never mentioned. *Fix:* offer the lesser of the plate box and the FSR's floor area for the chosen tenure, and
say which one governs, for example "824 m², FSR 3.5 governs (rental); the plate box allows 889".

**P1 · An architect's private rental is read as a non-profit's social housing, and the funders and money stay in the
way.** *Where:* Option schedule defaults; the Answers tab; Comparison. *Seen:* the proponent type started at
"Non-profit society", tenure at "Social housing", Target programs at the Community Housing Fund and BC Builds, ticked,
and the site at "The lot is read for: Social housing by a non-profit (as before)". After the participant set Private,
rental and "Public funding sought: No", the ask still read "WHICH PROGRAM: BC Builds, the Community Housing Fund" and
"Still to find: $5.0M (86% of the cost)". Answer 2 read "Not sought", yet "E2 … Fail: proponent type (private) is not
eligible" sat under it, the two programs stayed ticked, answer 4 opened on "Needs more sources", and half of the
Comparison's rows were debt, funding and "gap per home". `roles.js` gives the architect `money: "off"` ("not shown
first"), and about 30 of the 56 option rows are funding, money or operating. *Fix:* ask the client type once at stop
01 (private, non-profit, not known) and let it set the proponent, tenure and funding defaults. When public funding is
No, fold the Funding, Money and Operating groups, answer 2 and the ask's program and amount lines into one "Money and
funders (not sought)" fold.

**P1 · Fire distances read a mid-block lot as a corner.** *Where:* Answers, "Check fire distances". *Seen:* "Right
face 24 m long · a street from the streets on file · 0 m · 10.05 m to the centre line of the street". The map shows
the corner lot (labelled "22nd & Main 3803") between the site and E 22nd Ave. The run's ledger records
`osm.frame.snapped_m.cross_street {"name": "E 22nd Ave", "side": "right"}`, and the frame was "nudged" 4.3 m to set
that street beside the lot (inferred: the drawn context may be shifted by as much). A party wall is reported as having
a 10 m limiting distance. *Fix:* take a cross street only where it touches this parcel's own ring with no other parcel
between them (the 12 m `adjoins` tolerance lets a ~10 m corner lot through). Add a one-press "this side is a
neighbour" correction in the table that writes `lot_edges.right`.

**P1 · The memo's own plan fails the editor's elevator check.** *Where:* the block editor, opened on the memo's plan.
*Seen:* "Fail · no core large enough for an elevator on every floor: a building of 4 storeys needs one, in a core at
least 5 m wide and deep". FIG 03's notes for the same plan read "two exit stairs and the elevator between them" with
exits passing, and the editor's button then reads "Apply with 1 problem", a problem the tool made itself. *Fix:* make
the narrow-lot ("ends") layout's lift core meet `ELEVATOR_CORE_M`, or let the check read a lift-only core
(`stairs: "none"`) as the elevator.

**P1 · Folding the inputs raises an error banner that tells you to reload an unsaved site.** *Where:* the rail's "Fold
the inputs" while the editor is open. *Seen:* "Something went wrong: ResizeObserver loop completed with undelivered
notifications.. Reload the page; saved sites, options and runs are files and are kept." The site and option were
unsaved, and the URL still carried `address=3820+Main+St`, the refused address (inferred: a reload would look that up
again). *Fix:* treat the ResizeObserver loop message as noise in the error handler, as `transitionNoise` does for view
transitions, and keep `address=` in step with the site in use.

**P1 · Getting the massing into Revit or CAD is three places and a command line.** *Where:* "Build it in Revit…", "More
formats", the editor's "Export DXF". *Seen:* the Revit route is a PowerShell block of `$env:FFM_MASSING_JSON = "C:\…"`
and `pyrevit run … --revit=2026`, with "Two scripts, two jobs". "More formats" has "Package for an architect", which
reads oddly when you are the architect, and no CAD file. The only DXF sits in the block editor, so you would not find
it from the memo. *Fix:* one "Export" panel for the architect with a 2D DXF (lot, yards, envelope, plates, blocks), a
3D massing file (DXF 3D faces or OBJ, and IFC if possible), and "Revit package (needs pyRevit)" with its how-to
folded. Rename the package "Package for Revit and CAD".

**P2 · Assembling a second lot needs its exact civic number.** *Where:* stop 01, "More than one lot? Add an adjoining
lot". *Seen:* "Not added: the City's list has no such number on that street (the parcel found is number […], 1,055
civic numbers from 3803…)" (the number is left out here: the parcel may be a home), then a second refusal. Unlike the first lookup, no nearest number was offered, and the
neighbouring parcels on the map cannot be picked. *Fix:* list the parcels that share a lot line (the parcel dataset
has them) as buttons, or let a press on the map add one, and offer the nearest number as the first lookup does.

**P2 · The status strip contradicts the card on a refused parcel.** *Where:* stop 01. *Seen:* the strip read
"Found [the FC-1 parcel]… Check the parcel on the map, then use it." while the card said "NOT TAKEN… this parcel is
not the site". *Fix:* the strip should repeat the refusal and point at the nearest-number button.

**P2 · Site questions are asked twice, and several are not the architect's.** *Where:* stop 01 and the Site schedule.
*Seen:* the same questions appear in both columns. The stage tells an architect "you, or the architect". It asks about
the Community Vision area, the owner type (for "the land at a nominal value"), water and sewer, and, in the schedule,
"What the owner means to do: Keep the house and divide it into homes…" on a commercial lot. *Fix:* for the architect,
keep the questions that shape the building (lane, lot lines, the buildings staying, the front, the lot edges, a
district to test). Move the rest to a "For the client" fold and write "who answers" in the architect's voice.

**P2 · "Allowed today: 7 storeys" is a 5.6 m-wide sliver.** *Where:* answer 1's heights drawing and FIG 02. *Seen:*
"Allowed today, no vote needed. 7 storeys, 21.0 m · FSR 3.5", and "Outright: 7 storeys, 21.0 m". The run's
`massing.json` gives the outright mass a 5.61 × 21.0 m plate. Cut along the lot's depth, the section shows 7 full
storeys, and a client would hear "seven storeys outright". *Fix:* draw the outright mass at the proposed plate (FSR
3.5 is about 3.7 floors of it), or print its width in the caption: "7 storeys on a 5.6 m-wide plate".

**P2 · A rezoning policy fails a building that asks for no rezoning.** *Where:* the ask's "Top 3 of 8 open items" and
answer 3. *Seen:* "Fail · Family-unit requirement in rezonings… Change the unit mix: add family units" was the second
item, on a C-2A building whose approval route was "Not sure" and which states no rezoning path. *Fix:* while the route
is not stated, read rezoning-only rules as "if you rezone" and keep them out of the top three.

**P2 · Options are indistinguishable, and the comparison does not compare plans.** *Where:* the "Open a memo" and
"Compare with…" pickers, and the Comparison tab. *Seen:* "Draft 13:01 · 3825-main-st-option", "Draft 13:03 ·
3825-main-st-option", "Draft 13:05 · 3825-main-st-option". The comparison says "propose the same building". The only
architectural difference shown is "Homes that fit the plate 5 / 4", the hand-placed and solver plans are not set side
by side, and "What changed" says only "No rule changed version or status". That last point repeats a 1 Dec item that
is still open. *Fix:* name a run by what changed (the manager's `defaultOptionName` pattern, plus "plan placed by
hand, L2"), and when the layouts differ, put FIG 03 A | B and the program tracker in the Comparison tab.

**P2 · The block editor stacks at a normal laptop width.** *Where:* FIG 03 with the inputs open (1179 px). *Seen:* the
program list sits above the canvas, so dragging a program onto the plate means dragging across a scroll. It goes side
by side only after the rail is folded (`ed-wide`), and nothing says so. *Fix:* fold the rail when the editor opens and
unfold it when the editor closes, or lay the canvas out first.

**P2 · The six steps the role promises are never shown.** *Where:* the architect's layout. *Seen:* arriving from the
home page with an address skips the role dialog, and the architect's layout has no route or step marker. After stop 01
the page falls back to a manager's placeholder memo. *Fix:* a slim step line for the architect (Site · Limits ·
Program · Blocks · Compare · Export) that matches `roles.js` and marks where you are.

**P3 · FSR printed two ways.** The title block reads "889 m² · FSR 3.77", the guidelines table "3.78", and the
comparison "3.77" (889 / 235.5 = 3.775). *Fix:* one rounding everywhere, or two decimals with the m² beside them.

**P3 · Block labels on the turned canvas are rotated and too small to read** at this width. *Fix:* keep labels upright
with `upright` as FIG 01 does, and drop to the program's short code when a block is narrow.

**P3 · On a phone the guidelines table is 716 px wide inside a 306 px scroller,** and the Use row's schedule cell wraps
one word to a line. *Fix:* stack each row as a card under 640 px (figure, limit, this option, status, then the clause
folded).

**P3 · "I am a Architect".** The top bar's role button takes its prefix from CSS, `content: "I am a "`. *Fix:* put
the article in the label ("an architect" is already in `roles.js` as `who`).

**P3 · The yard rows repeat one long clause three times, and print "Side yard · at least not recorded".** *Fix:* one
clause cell spanning the yard rows, and "none, except 1.8 m beside an R district" for C-2A's side yard.

**P3 · The export panels stay open across tab switches.** At 1366 × 768 the Answers panel then starts at 1,233 px.
*Fix:* close "Build it in Revit…" and "More formats" when a tab is chosen.

**P3 · The URL keeps the refused address** (`address=3820+Main+St`) through every run. *Fix:* replace it with the site
in use (`syncUrl`).

**P3 · The editor's problem count jumped once.** Just after "Compare with…" was chosen it read "Apply with 5 problems
and run the rules", while the status said "Nothing broken on L2. 1 on other floors". It read "1 problem" again later.
Seen once and not reproduced; worth a look at what recounts on a compare.

## What could be added

- **A limits sheet by tenure, before any program** (medium). It is what the client is paying for at this stage. For
  this lot it would list FSR 3.5 rental, 2.5 otherwise, as m² of this lot; height 23 m (27.5 m in a transit area);
  yards; uses; non-dwelling at grade 0.35 FSR; and frontage and site-area thresholds (3.70 on a 45.7 m, 1,672 m²
  corner). It should print as a one-page checklist with the clause and the page it was read from (`read_from`), so it
  can be ticked against the by-law.
- **"Fill the envelope" for a target** (medium). The largest building under the outright limits for the chosen tenure:
  storeys, a part top floor or a step-back, and floor area. This is the architect's first question, asked the other
  way round.
- **A light-well preset for narrow lots** (small to medium). A cut-out that counts as a window wall for daylight and
  unit proportions. On a 9.4 m lot built wall to wall it is the move that takes 2 homes a floor to 3 or 4.
- **A ground-floor commercial default** (small). On a C-2 lot, set the ground floor height to about 4.5 m when there is
  non-residential floor, and draw it in the section. The 3.0 m floor-to-floor at grade reads wrong to an architect.
- **Pick neighbouring lots on the map** (medium). Clicking adjoining parcels to assemble them replaces guessing civic
  numbers. It also covers the common case of a client who owns two 33-foot commercial lots.
- **A client type at the start** (small). Private developer, non-profit, owner or not known. One answer sets the
  proponent, tenure and funding and decides which answers lead.
- **Named options with plans side by side** (medium). A one-line "what changed" and FIG 03 A | B, so an architect can
  show a client two schemes.
- **CAD and 3D exports from the memo** (medium). A DXF of the site plan (lot, yards, envelope, plates), a 3D massing
  file and the limits table as CSV, each one press from the title block.
- **A survey in place of the City's parcel** (large). Importing a surveyor's DXF lot line and replacing the parcel ring
  is the step before fees are committed in earnest.

## Top three

1. **Limits first.** When "Use this site" is pressed, draw the site plan and section with the setback envelope and the
   height limit, and print the full limits table for this lot (FSR by tenure in m², height, yards, uses, non-dwelling
   at grade) before any program. Make every derived floor area the lesser of the plate box and the FSR.
2. **An architect's page, not a non-profit's.** Ask the client type once. With no public funding, fold the funding,
   money and operating rows, answers 2 and 4 and the ask's program and amount into one "not sought" fold, as
   `roles.js` already promises. Keep only the building-shaping questions at stop 01.
3. **Make the tool agree with itself.** Stop reading a mid-block lot's side as a street in the fire distances, give
   the narrow-lot plan an elevator core its own editor accepts, draw "allowed outright" at a buildable plate, and stop
   the ResizeObserver banner from telling the user to reload unsaved work.

*Counts:* P0 0 · P1 7 · P2 8 · P3 8.
