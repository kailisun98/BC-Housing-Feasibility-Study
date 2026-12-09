# Four architects walk the architect's flow (8 Dec 2026)

**This is an AI role-play, not people.** Kai asked for four architects (a midrise rezoning, a high-rise rezoning, an
R1-1 multiplex, a laneway home) to run through their flow and say what works, what does not, what they would want to
play with, and what they make of the outputs. Each was played by its own agent (Opus) in its own tab of the built-in
browser. Never quote or credit any of it as a practitioner's words.

**What was walked.** The local server (port 8779) over the working tree, so with other sessions' uncommitted work in it:
the package as 11 × 17 spreads and its generation flow, the stair between two buildings, the rowhouses. Each walked from
an address (or a saved site) to a run, the read's five tabs, the block editor, a second option and the comparison, and
read the pre-application package in the page (`preappDocument(state.run)`), downloading nothing. Private lots are
described, never addressed; the two named sites are public applications. The fifteen runs they made were deleted
afterwards. Their full reports are in `architects/` (midrise, highrise, multiplex, laneway).

| | Project | Sites | Verdict in a line |
|---|---|---|---|
| Midrise | Six-storey wood-frame rental, a rezoning | 998 E 19th Ave as RM-4; three RT-2 lots on an arterial as RR-2B and RR-3B | Choosing the district is the best screen in the tool; the yield on a small plate (16 homes at 43% efficiency) is the number a developer would walk away on |
| High-rise | A concrete tower on a podium near SkyTrain | 375 Glen Drive at 15 storeys; a three-lot RM-4 assembly 108 m from a station as R5-1 at 24 storeys | The R5 reading and the point tower are good; a tower's floor area is three numbers, and the package then tells the City an over-limit scheme meets the zoning |
| Multiplex | 4 to 8 homes under R1-1 | A 10 × 37 m lot with a lane; a 16.7 × 36.7 m lot | Step 3 is the best part (the R1-1 figures, the forms, the CMHC catalogue, the courtyard stair); the outputs carry only the front building and size homes by BC Housing's minimums |
| Laneway | A laneway home behind a kept house | Two R1-1 lots with a lane, one without | The lot, the lane, the house from the City's footprints and the clear zone behind it are right; nothing at step 3 keeps the house, so the read calls a laneway a rezoning |

## What they found in common

1. **One scheme, several sets of figures.** The figure drawn, the figure checked and the figure printed differ:
   - A tower's mass is the placeholder tower plate times the storeys, whatever floor area the option asks (`massing.py`
     512-526): on Glen Drive 14,727 m² asked, 9,750 m² drawn, FSR 4.57 in the header, 6.9 in the table and 3.35 in the
     editor.
   - A step-back cuts the floors but not the mass's own total: the section reads 8,430.9 m², FSR 3.00, the header
     8,252.4 m², FSR 2.94, the area schedule 8,145 m² (`cards.js:326` prints `pm.gfa_m2`; `massing.build` does not
     take the tiers off it).
   - An R1-1 courtyard's massing holds the front building only, so coverage reads 23% on two package sheets and 38% on
     a third, the fire read has only the front building's faces, and the section caption says 86.4 × 3 = 373.2 m².
   - A kept house gives FSR 1.00 in the R1-1 panel and the title block, and 1.48 (fail) in the Summary and the ledger.
   - The area schedule, the program and the package size homes at BC Housing's minimums for an R1-1 form (60.2 m² two
     bedrooms where the form drew 86 m²), against the area schedule's own lead.
2. **The package says what is not so.**
   - The high-rise: "FSR at most 6.8 | 7.29 | Meets" and "None of the zoning's figures is exceeded": the status and the
     departures come from the ledger's rows, the figure from the drawn mass (`preapp.js`, the departures line at 796).
   - The laneway: a homeowner's laneway is a "Rezoning enquiry" asking for FSR 1.48.
   - The midrise: RM-4's 45.8 m frontage limit sits in the RM-1 column; the "outright" mass is FSR 1.555 where RM-1
     allows 1.2.
   - The multiplex: the rezoning family-unit policy is cited for an R1-1 permit; "Allowed outright: yes, with
     conditions" on the code site plan beside "Outright: No" in the Summary.
   - The questions for staff miss each project's real question: the laneway (is one allowed, at what size), the
     courtyard's separation and more than one principal building (2.2.9), the enabling policy that fired (the IRP on
     998).
3. **Buildings placed where they do not fit.**
   - An R1-1 form is placed from the plate box with no fit test, only a warning (`massing.py:636`, the warning at 656
     blaming the "equivalent rectangle" on a parcel that is a 0.999 rectangle): two buildings drawn over each other and
     5.4 m into the lane; a single building drawn over the kept house.
   - The R1-1 forms read the equivalent rectangle, so a 7.6 m building stands 0.09 m into a 7.51 m plate box (the side
     yard reads 1.11 m in the fire read and "1.2 m, Pass" everywhere else).
   - On 998 the corner's 6 m exterior side yard is named but not applied; with it, FSR 3.00 does not fit six storeys.
   - The tower's 29 m width check reads the plate's area and passes drawn sides of 30.8 and 33.2 m.
4. **The rear building is held to 11.5 m** on the code site plan's table and its elevation, where step 3 and the ledger
   say 8.5 m and 2 storeys (s.3.1.2.5(a)). Found separately by the multiplex and the laneway architects.
5. **Floor to floor is the height over the storeys** on the R1-1 forms (3.83 and 4.25 m), with no control; the letter
   then says "3.8 m floor to floor" and the courtyard stair is sized for 4.25 m.
6. **Yield.** On a 25 m double-loaded plate the solver keeps the 7 m core with its two stairs and adds an exit stair at
   each end (`layout.py:1653-1656`): four stairs and one lift for two or three homes a floor, 6.8 m leftovers that take
   only studios, and the fixed mix runs out of studios. 16 homes on 2,491 m² at 0.427; the midrise expected 28 to 32.
   A 24-storey tower drew ten floors with no homes.
7. **The fire read's inputs.** An interior lot's side is read as a street because the frame names a cross street on
   that side, with no test that it adjoins (`fire.py:67-69`); the lane's centre line comes from the lookup at 10.8 m
   (`fire.py:88`; `lookup.py` accepts up to 12 m).
8. **The comparison.** Two different schemes (a strata courtyard, a rental single building) "propose the same building"
   whenever the trade-off line finds nothing (`side-by-side.js:289`); no rows for form, buildings, tenure, mix, home
   sizes, coverage or efficiency; option B loses A's step-back and construction type.
9. **Inputs only under Every input.** The tower's podium storeys, plate and floor area; the owner's intent (laneway);
   the lot edges (the corner's flanking street).
10. **The non-profit case on private projects.** Proponent type "Non-profit society", funder open items for the
    development manager, BC Housing's minimums, an indicative grant in the ledger, a below-grade services room on a
    multiplex.

## What works, by more than one of them

- The lookup: the lot's area, frontage, depth and zoning from the City's records in seconds, and the lane read right
  both ways (yes with its centre line, no where there is none).
- The tested district's framing: "a condition of the rezoning, not a permission", the Director's route "No", "whether
  the City would support it is not tested". Step 2's comparison of districts by tenure answers "RR-2B or RR-3B?" in a
  minute, with clauses.
- The R1-1 figures and clauses (the unit band, FSR 1.0, 11.5 and 8.5 m, the 6.1 m separation, the depth caps, the
  family minimums by tenure), the CMHC catalogue screened with the reason each design fails, and the courtyard stair
  read as conditional with the by-law's open conditions said.
- The block editor: two buildings on one board, a press takes the other in hand, step-backs recompute the FSR and name
  the conflicts they make, + Level gated by the FSR with the reason.
- The drawing conventions on FIG 01, the code site plan and the floor plans (north arrow bottom right, dimensions right
  and bottom, thin lines, scale bars); the in-app plans of a courtyard with the stair, walkways and bridge.
- The ledger's citations, the open items with who resolves them, and the tool's own warnings (efficiency, homes over
  their brief, deep homes, unstacked plans).
- The package's structure: existing, permitted and proposed; context, trees, code site plan, shadows, plans at a shared
  scale, area schedule, clauses and sources.

## The outputs

- **Pre-application package.** The midrise put it at about 70% of a Preliminary Project Inquiry (a planner would stop at
  the policy page and the questions). The multiplex would not send 35 sheets for four homes: a short enquiry of 6 to 10
  sheets with both buildings together. The laneway would send nothing as is, but would reuse the site data, The Lot
  Today, the context plan and the trees page. The high-rise found it dangerous until the Meets column reads the drawn
  figures.
- **Area schedule.** Liked by all; it must reconcile with the header, size R1-1 homes by the form, carry the kept house,
  and add what a developer asks (net rentable, average home size, counts by type, exclusions, bicycles and parking).
- **Drawings.** The plans tab is the best drawing for a multiplex; the section and elevations need the real floor to
  floor, the rear building's limit, the kept house, and (for a tower) a scale bar. The Overview and single-floor plans
  are turned 180° from each other.

## What they want to play with next (merged, most asked first)

1. **A short enquiry package**: 6 to 10 sheets for a multiplex or a laneway, both buildings on one plan with the stair.
2. **A laneway mode under R1-1**: keep the house (its footprint editable, drawn everywhere, the separation dimensioned),
   one rear building or a CMHC ADU in the clear zone, the laneway clauses once saved; the owner's intent choosing it;
   house + suite + laneway; laneway against the multiplex the zoning allows, side by side.
3. **Yield a developer can trust**: the mix as a target, leftovers filled with what fits, two stairs and a lift when end
   stairs exist, stacked bays, homes placed and efficiency in the header.
4. **Comparing tenures and counts on one lot**: 4 strata against 6 strata against 8 rental, with home sizes, family
   units, coverage and the money each way.
5. **The code checks of the construction type**: six-storey wood frame (area a storey, top-floor height), floor area
   exclusions (stacked-unit stairs, exterior stairs, storage), a taller ground floor and parapet, lifts by homes.
6. **The tower's own levers**: podium and plate on the sheet, TOA inferred for an assembly and setting a floor under the
   envelope, tower separation to neighbours, solstice shadows, view cones, podium retail, parking levels.
7. **Edges from the data**: the flanking street from the known cross street, side yards from the neighbours' districts,
   the lane from the site file.
8. **Where the courtyard's FSR trim goes** (deepen the front, the rear, or step the rear) so a 6.1 m courtyard stays one.
9. **Mixed use where the district asks it** (RR-3B, C-2), daylight envelopes drawn (RM-4 s.3.1.2.8), cost ranges for a
   laneway.

## Checked in the code (this session, after the reports)

| Claim | Holds? | Where |
|---|---|---|
| A tower's mass ignores the option's floor area | Yes | `ffm/massing.py` 512-526 |
| The package's Meets and departures come from the ledger's rows | Yes, in the direction stated | `ffm/ui/preapp.js` 411-432, 796 (another session is editing this file) |
| R1-1 buildings placed with no fit test, only a warning | Yes | `ffm/massing.py` 636, 656 |
| The laneway and kept-building items are not drafted as questions | Yes (no match in the file) | `ffm/ui/preapp.js` |
| The fire read takes a cross street by side with no adjoining test | Yes | `ffm/fire.py` 67-69 |
| The exits help line prints blanks where the plans carry no limits | Yes | `ffm/ui/figures/cards.js` 587 |
| "propose the same building" whenever the trade-off finds nothing | Yes | `ffm/ui/memo/side-by-side.js` 289 |
| End stairs added round an unchanged 7 m core | Yes (the report cited 1618-1625) | `ffm/layout.py` 1653-1656 |
| The section caption prints the mass's unstepped totals | Yes | `ffm/ui/figures/cards.js` 326 |

Not checked here: the figures each architect quoted from the screens, the 29 m width check, TOA on an assembly, the
package page numbers (the package was being rebuilt by another session during the walk).

## What to fix first (proposed, not decided)

1. **One floor area everywhere**: the tower's mass from the option's floor area (or the plate solved from it), the
   step-back tiers off the mass's total, both R1-1 buildings in the massing, the kept house counted the same way on
   every screen, and the area schedule summing to the header. Then the package's Meets column and departures read the
   drawn figures.
2. **Never draw what does not fit**: refuse or fit the R1-1 forms in the parcel's own plate box and clear of a kept
   building; apply the corner's flanking yard from the known cross street.
3. **The rear building at 8.5 m and 2 storeys** on the site plan table and the elevations, and a floor to floor control
   on the R1-1 forms.
4. **The fire read**: the cross street only where it adjoins; the lane's centre line from a standard lane where the
   lookup's figure is past about 6 m; every building's faces.
5. **The comparison** names form, buildings, tenure, mix, sizes, coverage and efficiency, and never calls two schemes
   the same building.
6. **Yield on small plates**: with end stairs, the central core keeps the lift and lobby only.
7. **The private projects**: no non-profit defaults, no funder items, R1-1 home sizes from the form.
8. **A laneway answer that does not say rezoning**, and the laneway question first among the questions for staff.
