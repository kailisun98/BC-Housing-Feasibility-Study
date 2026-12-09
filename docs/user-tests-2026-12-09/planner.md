# First Read, the planner view, second walk (9 Dec 2026)

*An AI role-play (Opus) of a City of Vancouver rezoning planner, walking the planner view in the browser preview after
the 9 Dec changes (the scheme in one column, planning's items first, "What the rezoning changes", one stepped scheme
inside the tested district's outline, no label on it). It is not a practitioner's review: never quote or credit it as
one. The findings below are the role-play's; those marked "checked" were confirmed against the code afterwards, the
rest are not yet verified.*

Walked: the 703-721 Heatley Ave scheme opened on a fresh page, and again after a test of RM-4 on 512-526 Union St; lots
chosen by address and on the map; RM-4 tested for ownership and social housing; Plan and Axonometric; every fold; a
role switch to Architect and back; the walkthrough; Copy a link. Nothing downloaded. No console errors.

## 1. What works better than on 8 Dec

- The scheme reads as a referral sheet: who sent it, three tiles (Height 9.9 m, FSR 1.6, Homes 14), the route, and the
  stepping in one line. On 8 Dec it was only marks against the zoning in force.
- "What the rezoning changes" (RT-3 today, R3-1 asked, the scheme) is the table a planner would paste into a
  pre-application response; the marks on the moved limits help.
- Planning's items lead and are tagged; the tables and the planner's own test are folded under the scheme.
- Yard depths on the plan; the RT-3 row says its front yard is the tool's placeholder instead of failing on it.
- The planner's own walkthrough; switching role and back keeps the map, the lots and the test (after 6-10 s).
- The lot hover (address, district, area, as zoned, what stands today, the TOA tier); the schedules side by side; the
  TOA minimum column; the levies fold naming the DCL waiver rather than applying it.

## 2. What still does not feel good (most serious first)

1. **A scheme is read against the district last tested, and calls it "the district asked"** (checked: `openScheme`
   sets the scheme's own district only when none is tested). After an RM-4 test on Union St, the Heatley scheme read
   "Against RM-4, the district asked", tiles at 10.7 m and 1.45, a new red "FSR against RM-4", while the route said
   "Rezoning to R3-1" and the comparison was headed "RT-3 to RM-4". A false fail in front of an applicant; the one
   thing that would stop its use in a meeting.
2. **Three heights for R3-1 on one screen:** the tile's 23 m, the schedules table's 11.5 m (s.3.2.2.1, other uses),
   "Test it yourself"'s 19.8 m at 6 storeys; the comparison says storeys "not set". 23 m is believed right for a
   low-rise apartment.
3. **The corner lot's front changes with the district** (Heatley under R3-1, E Georgia under RM-4); the scheme's site
   notes name both fronts; the R3 exterior side yard (3.7 m, s.3.1.2.4(a)) is read as a 1.8 m interior side; under
   RM-4 "9.1 m into the side yards" of 2.1 m. One front per site, shown, is wanted.
4. **A tick records nothing useful:** no outcome or note; "3 for planning" did not change on a tick; the scheme (and so
   its ticks) is gone after a reload; Copy a link carries the lots and test but not the scheme or ticks; the boxes'
   accessible name read "on".
5. **The items speak to the applicant, not the planner:** "Ask whether a rezoning … is supportable … Asks: rezoning
   centre, a rezoning planner" on a page "For you to resolve"; the yards on a rezoning are planning's and urban
   design's, not the permit desk's.
6. **Homes shown as a limit:** "Homes 4 → 11 ▲" and "about 11 as zoned" (11 is the R3-1 estimate; R3-1 caps no
   count), so 14 reads as an overage. The as-zoned baseline looked low against the provincial SSMUH minimums
   (unverified).
7. **RT-3's figures:** a 20 m rear yard on a 15.2 m deep lot; the front yard 1.8 in one table, blank in the other;
   45% coverage listed but a ~71% coverage raises nothing.
8. **RM-4 social housing reads "Outright" at 19.8 m and FSR 3.0**, though its source calls 19.9 m a Director / DPB
   variance (s.3.1.2.11); the floor area did not close (about 2,420 m² against 2,632 m² claimed); the north envelope
   (s.3.1.2.8) is not drawn.
9. **The TOA wording** "a floor the City may not refuse, not a rezoning" reads as zoned density; a rezoning is still
   needed.
10. Smaller: at 800 px the sheet covers the chosen lots; yard labels unreadable at maximum zoom; in the axonometric +
    zooms away from the scheme and there is no "frame the scheme"; the limit outline is mostly hidden behind the solid;
    "620 Union St" chose no lot; 566 m² against 567 m².

## 3. Features still wanted (by value to a planner's day)

1. A response per item (an outcome and a note), kept with the scheme across reloads, in the link and the PDF, building
   into a draft pre-application letter.
2. One front per corner site, shown on the plan and settable by the planner, with the exterior side yard applied.
3. The siting checks a planner runs first: coverage, building depth, separation, frontage, the north envelope.
4. Policy overlays: Strathcona heritage and character, the Rental Housing Stock ODP and the Tenant Relocation and
   Protection Policy, the Secured Rental Policy's location tests; shadows on parks.
5. An inbox of schemes with revisions, to compare a draft with its resubmission.
6. More of the scheme's figures: unit mix, parking, the below-market share.

## 4. The interface

- The scheme column has a clear order; the green and red tiles read at a glance; the Planning tags work.
- Below the tiles the type is small, grey and dense, and each item carries three lines of "Asks:"; shorter items with
  the who behind a disclosure would help.
- The map is the strength: 2009 footprints, street trees and contours make a believable context; hover is quick.
- The scheme as one unlabelled solid is clean but hides the limit outline; a translucent solid or a heavier outline,
  and a one-line height and storeys label as the test envelope has, would help.
- The status bar repeats the verdict well; the levies fold and "What these figures are" are honest but long.

## 5. Verdict

Useful now for preparing a pre-application meeting (the schedule comparison, the yards on the plan and the lot hover
brief a planner in ten minutes), not yet for the table in front of an applicant: the scheme re-read against another
test, R3-1's three heights and the flipping corner front can each put a wrong figure in front of them. Fix those three
and let a tick carry a note that survives a reload.

Not tested: the PDF, spreadsheet and print contents (nothing downloaded), "Keep this scenario", the real file dialog,
the web build.

## 6. What was done (9 Dec 2026, the same day)

All ten problems and the first five features were worked; checked in the browser on the Heatley Ave scheme unless said.

| # | What changed |
|---|---|
| P1 | The scheme is read against the district it was asked for (`asked_district`), the tested one only as a second reading, marked "planner". |
| P2 | R3-1's height is one figure per scheme; the other-uses rows of the height table are left out. |
| P3 | The corner front is chosen once (a select in the scheme facts and step 1, `front` in the read and the link) and kept across districts; the flanking street takes the exterior side yard (R3-1: 3.7 m). The read had never sent the streets, so no front or flank was found before. |
| P4 | A tick became an outcome and a note per item (P/F1, below). |
| P5 | The items speak to the planner ("decide whether a rezoning … is supportable"), the who behind a disclosure. |
| P6 | Homes are an estimate, not a limit (no ▲ against a cap). |
| P7 | RT-3: one row says the yards leave no building on this lot as fronted, front and rear on the depth, with the other front, a lane or the Director's variance to weigh; the front yard is called the tool's placeholder. |
| P8 | RM-4 social housing above the outright height is a variance (s.3.1.2.11), its floor area cut to the outright height's storeys; the north envelope (s.3.1.2.8) is read: 1.7 m over on this scheme. |
| P9 | TOA: "the City may not refuse a rezoning to that density …; the rezoning is still needed; it is not the zoning in force." |
| P10 | A street-only geocode says no such number and chooses no lot; the map pans the chosen lots clear of the sheet; + and − zoom about the scheme and a Frame button brings it back; the limit outline is drawn over the scheme; the sheet's area is the lots' sum where within 2% of the scheme's own. |
| F1 | Six outcomes (Open … Not supportable) and a note per item, kept per scheme in this browser, carried in the link (`resp`), printed, and drafted into a pre-application letter (Copy, Print). |
| F2 | As P3. |
| F3 | Coverage, building depth, separation, site area, frontage and the RM-4 north envelope as rows of each reading. RT-3: coverage 71% against 45% fail, frontage 37.1 m against 15.3 m fail. |
| F4 | "Policies to weigh", read from the City's open data in the browser: the heritage register on and beside the lots (three group B houses on E Georgia, 4 to 15 m away), the parks within 250 m and the scheme's equinox shadow on them (none reached; Maclean Park 29 m), and the facts the Secured Rental Policy's location tests turn on (nearest arterial, park, station). The Rental Housing Stock ODP and TRPP turn on tenancies the open data does not hold: said, not read. None of it passes or fails. |
| F5 | Each scheme read is kept (40 at most); a resubmission is set beside its earlier revision (figures and status changes; a draft and an R2 with 10% less floor area compared), and the inbox lists "Read here before" to stand one again. |

Later the same day (the remainder):

- **Feature 6.** "The homes" on the scheme sheet (`planner-homes.js`): the mix asked and drawn (14 asked, 7 drawn on
  the first plans), the share with two bedrooms or more, and, for a secured market rental rezoning, the Below-Market
  Rental Housing policy's four asks (`cov.below_market_rental`); parking against `cov.parking_minimums` (none since
  26 June 2024); bicycle minimums said to be not in the rules. A line in the print.
- **Pre-1940 houses.** The heritage row reads each lot's year built from the City's property tax report: all four
  Heatley lots are recorded as 1901. Said as possible character houses, the City's to judge.
- **Responses on the server.** A scheme opened from this machine's inbox keeps each response in its run folder too
  (`responses.json`, `GET`/`POST /api/runs/<site>/<run>/responses`), so another planner at the machine reads them; the
  web build keeps them in the browser only.
- **Checked.** The north envelope against s.3.1.2.8's text: a 7.3 m vertical at the north line and a plane 120° from
  the vertical, so rising 30° from the horizontal, as read. R3-1's 2.6 m into the rear yard is the geometry with the
  front on Heatley (8.5 m between the yards on a 15.3 m lot, a mass about 11 m deep). The letter, its Print, the
  printed responses and the 800 px layout seen in the browser.

Still not done: the Secured Rental Policy's own location tests (the policy PDF could not be read by the tool; the
search's summaries disagree on its distances); the web build was not seen (the published site is behind its passcode). Not checked: the letter's print, the PDF, the
800 px pan and the axonometric's Frame button by eye; the web build. `tests/test_planner_third_pass.py`.
