# Four flows, each walked by a UX designer with its user (5 Dec 2026)

**These are AI role-plays, not people.** Kai asked for "independent UX UI designers, each paired up with an architect,
homeowner, city planner, and someone who want to start cohousing" to walk the tool in their own flows and say what is
working, what is not, and what could be added. Four subagents (Opus) each played a senior UX/UI designer running a
think-aloud session with one participant. They worked apart, each in its own tab of the app's browser on the local
server, starting from the home page as a visitor would. Nothing here is a practitioner's or a resident's words; never
quote or credit it as one. No private house is named: the homeowner's and the cohousing group's lots are described by
zoning and size only. Every run they made was moved out of the repository afterwards.

| Pair | Participant | What they walked | P0 | P1 | P2 | P3 |
|---|---|---|---|---|---|---|
| [Architect](architect/report.md) | A project architect at a small practice, asked what a lot can take before fees | 3825 Main St (C-2A, 9.4 × 25.1 m), private rental: lookup, limits, program, block editor, compare, export | 0 | 7 | 8 | 8 |
| [Homeowner](homeowner/report.md) | An owner of a detached house who has heard multiplexes are allowed; no planning background | A 10.1 × 33.5 m R1-1 lot in Renfrew–Collingwood: address, intent, homes, run, the plain memo; laptop and phone | 0 | 7 | 9 | 5 |
| [City planner](planner/report.md) | An area planner testing more housing near a station | Six R1-1 lots on Atlin St by 29th Avenue Station: map, choose lots, RM-8A and RR-3A, an own envelope, kept scenarios | 0 | 4 | 9 | 7 |
| [Cohousing](cohousing/report.md) | A founder of a forming group of six to eight households | Two adjoining R1-1 lots in Dunbar-Southlands (797 m² merged): assembly, households, shared spaces, mixes, cost each | 1 | 4 | 10 | 4 |

## What the four agree on

Ranked by how many flows it hurts. "Checked" means I confirmed the cause in the source after the sessions.

1. **The roles are the non-profit manager's flow with a new label** (homeowner, cohousing, architect). A homeowner and a
   cohousing group are asked about Community Vision areas, the Downtown Eastside Plan, a church owning the land, BC
   Builds, site control, the operator and a 60-year lease. They read "the manager", "the society", "the board" in the
   copy, and get a rental pro-forma with an 84% "gap" as answer 4. An architect's option starts as a non-profit
   doing social housing with two funds ticked, and the ask still names those funds after public funding is set to No.
   *Checked:* `no_funders` only sets `public_funding` and the site's `reading_as` (`roles.js`, `runs.js`); nothing
   filters the questions or the answers by role. The blank option defaults to `non_profit_society` and
   `social_housing` (`files.js`). Adding a second lot drops the cohousing reading: `guideAdjoin` rebuilds the site
   without `applyReading` (`guide.js`), so owned homes silently become "Social housing by a non-profit".
2. **The count before the run disagrees with the run** (homeowner, cohousing, architect). The homeowner is told "at
   least 4 homes", then 3, then "4 homes need about 389 m²… a rezoning". The cohousing group is offered 7 to 10
   households, and the run then says "7 homes exceed the schedule's 6". The architect's "Use it" floor area breaks the
   FSR (3.78 against 3.5, a Fail). *Checked:* `cohousing.mixes` sizes by floor area alone and never reads the
   district's home count; the stage's floor-area offer is the plate × storeys with no FSR cap (`schedule.js`). Answer
   1 also says "Not outright" and "Allowed outright" on one card (homeowner).
3. **"Keep what is there" is accepted, then dropped** (homeowner, cohousing). "Keep the house and divide it into homes"
   and "the buildings stay: Yes" are taken, then a new building is tested and drawn over the house, with the caption
   "the building now on the lot left out". For cohousing this blocks the role's own step 2, "Reuse or build new" (the
   one P0): there is no way to keep a house as the common house.
4. **The site promises things the tool does not do, or denies what it does** (homeowner, planner, cohousing).
   `who-house.html` leads with "A house you'd like to divide into homes", while conversion is not read. The planner's
   note says "Saving and comparing scenarios isn't built yet", but keeping, comparing and reopening scenarios all work.
   The doors' fold "Not covered yet" reads as the role's status. *Checked:* `ROLES.planner.note` (`roles.js`).
5. **The role's own steps never show** (homeowner, cohousing, architect). Each role has steps in `roles.js`, but the
   rail shows the generic "01 The site · 02 The option · 03 Run… the four answers, the PDF, issuing". Arriving from the
   home page's address box skips the role dialog, the only place the steps appear. The architect's step 2, the site
   plan, section and limits, cannot be seen before a program is typed.
6. **Nothing to hand on in the form the person needs** (all four). A planner has only a Markdown comparison to take to
   a meeting. The cohousing group's table, the answer it came for, is the last card (about 9,500 px down on a phone).
   The homeowner has two unexplained download routes. The architect reaches Revit through PowerShell and pyRevit, and
   the only DXF is inside the block editor.
7. **A harmless browser notice shows as "Something went wrong… Reload the page"** (homeowner, architect), at stop 02
   and when the rail folds beside the editor. *Checked:* the page's error handler (`main.js`) shows every error,
   including "ResizeObserver loop completed with undelivered notifications".
8. **Adding a neighbouring lot needs its exact civic number** (cohousing, architect). Both failed twice. A wrong number
   gets no "nearest number" button there, unlike the first lookup. Both asked to pick the neighbour on the map.
9. **One lot, two areas** (homeowner 337.4 against 335 m²; cohousing 796.7 against 790 m², FIG 01's caption against the
   site card).

## Each flow in brief

**Architect.** *Working:* the refusal of a wrong number with the nearest real one; the lane and "lot lines" questions;
the guidelines table with clauses once figures exist; stale marking; a narrow-lot plan that finds the blank-wall
constraint; Section A–A. *Not working:* limits only after a program, and a run with no figures drops FSR and height
silently; the offered floor area breaks the FSR; fire distances read a mid-block lot's side as E 22nd Ave; the memo's
own plan fails the editor's elevator check; "Allowed today: 7 storeys" is a 5.6 m-wide sliver. *Add:* a limits sheet
by tenure before any program; "fill the envelope"; CAD and 3D exports from the memo; named options with plans side by
side.

**Homeowner.** *Working:* the parcel confirmed on a map; facts read for you with their source; "Not sure is a fine
answer"; "What your lot takes" in one sentence; "Not worked out for an owner yet… the memo does not guess"; the "In
plain words" box with "Ask:" and who to call. *Not working:* the funder questions; three home counts; "Not outright" and
"Allowed outright" together; "keep the house" ignored; jargon at input with the glossary at the end; metric only.
*Add:* a four-line answer (homes, size each, storeys, what stands in the way); the house drawn, keep against replace;
contact links for each "Ask:"; feet beside metres.

**City planner.** *Working:* "What these figures are, and are not" beside the numbers; "Tested, not in force" every
time; the five-row as zoned / tested / change table; lots read as one site with the consolidation caveat; tooltips;
kept scenarios. *Not working:* the home page's address does not reach the map (it opens on the demo block); no
Transit-Oriented Area near a station; nothing to show a meeting; people printed exactly from a factor "typed from
recollection". *Checked:* `ffm/area.py` reads no TOA; `planner.js` opens on a fixed `HOME`. *Add:* TOA tiers and station
rings; a one-page export; a link to a scenario; homes standing today, for displacement.

**Cohousing.** *Working:* address and role travel together; the refusal with the nearest number; lot assembly with
"separate parcels until consolidated"; shared spaces as an input whose mixes follow; the group's table; the legal-form
item naming who to ask. *Not working:* no common house from a kept building (P0); the household count; owned tenure
lost on assembly; a rental pro-forma as the money; the group's table last; non-profit words throughout. *Add:* "our
common house is this building"; households and people first; an owner's cost view per household; a one-page summary for
the other households.

## Small fixes that answer several findings

- Ignore "ResizeObserver loop" in `main.js`'s error handler (7).
- Call `applyReading` after `guideAdjoin` merges a lot (1).
- Cap the stage's floor-area offer at the FSR for the tenure, and say which governs (2).
- Cap the cohousing mixes and the outright suggestion at the district's home count, and say the route above it (2).
- Rewrite `ROLES.planner.note` and `who-block.html`: scenarios are kept in this browser; no shared link yet (4).
- Label the doors' fold "What it doesn't cover yet" (4).
- Send the home page's `?address=` to the planner's Find, centring without choosing a lot (planner).
- Say in the planner's "What they rest on" that the Province's transit-oriented minimums are not read (planner).
- "I am an Architect": take the article from `roles.js`'s `who` (architect).

### What was fixed (5 Dec 2026, at Kai's word: "yes fix all of these")

All nine are done, in First Read only; BCHFT is untouched. `tests/test_walkthrough_fixes.py` covers them (12 tests).

| Fix | What changed |
|---|---|
| ResizeObserver noise | `main.js`'s error handler drops "ResizeObserver loop" messages before they reach the status line. |
| Owned reading on assembly | `guideAdjoin` keeps the site's `reading_as` across the merge and calls `applyReading`. Checked on two adjoining private R1-1 lots as cohousing: the merged site is still read for an owner. |
| Floor area capped at the FSR | `suggest.fsr_limits_by_tenure` → `lot_reading`'s `fsr_limits`; `schedule.js` `fsrCap` reads it (asks `/api/read-site` once if no reading is on the page) and `envelopeLive` offers the lesser of plate × storeys and the FSR, saying which governs. A rental figure applies only with the non-dwelling floor it needs. An option that states or has a rezoning is not capped by the schedule in force (`proposesRezoning`, twin of `checks.proposes_rezoning`); a district tested here still caps. On 998 E 19th Ave, a new option with no rezoning is offered 3,372 m² (FSR 1.2), not 16,874; the rezoned option as approved is offered the plate as before. |
| Home count on a lot | `suggest.units_cap` (R1-1 s.3.1.1.3: 6, or 8 if every home is rental). An outright suggestion over it is cut to the cap with the floor area kept, each home larger, and the units note says so. Homes the person typed are not cut. `cohousing.mixes` carries `cap` and `over_cap`; `cohousing.js` prints the cap line over the table and marks a mix over it "over 6: a rezoning" (kept, muted). On the two adjoining private R1-1 lots: outright 6 homes; all four mixes (8 to 11 households) marked. |
| The planner's note | `ROLES.planner.note`, home.html's fold and who-block.html: kept scenarios stay in this browser and can be written out as one comparison; no link to share one yet. |
| The doors' fold | "What it doesn't cover yet", three times on home.html. |
| `?address=` for the planner | `main.js` sends it to `plannerGoTo` (planner.js): the map is taken there once it stands, nothing is chosen, and the manager's lookup does not run. A miss puts the address in Find with the error. |
| Transit-oriented minimums | `area.py`'s assumptions (the planner's "What they rest on") say the Province's TOA minimums are not read and that the City's map says which lots are in one. |
| "I am an Architect" | `syncRoleButton` writes `<span class="role-pre">I am an</span> Architect` from the role's `who`; the stylesheet's `content: "I am a "` is gone. |

## Larger pieces, Kai's to choose

- **A role pass on questions, copy and answers**: each role's own question set at stop 01, its own words (no manager,
  society, board for a homeowner or a group), its own money (none for a homeowner, cost per household for a group,
  folded for an architect with no funding), and the rail labelled with its steps.
- **Keeping an existing building**: a kept house drawn, subtracted from the plate, and for cohousing used as the common
  house; or, until then, plain words on the door and at stop 01 that it is not read.
- **Limits first for the architect**: the plan, section and limits table as soon as a site is used.
- **The planner's transit test and export**: TOA tiers and rings; one printable page; a scenario link.
- **Pick neighbouring lots on the map** for assembly.

## How it ran, and what to discount

- The four ran at the same time in one browser, so they shared its storage: the planner's tab found `ffm.role` set to
  cohousing by another session (its link's role won), and the homeowner's phone check resumed a draft. Neither changed
  a finding.
- The cohousing session set some answers through the page's own controls by script, as emulated clicks at 1366 px
  landed in the wrong place, and looked up the neighbour's real number outside the tool after two misses.
- No run was made in the planner's view (it never asks for one). Nothing was saved, issued, signed or downloaded.
- Five runs were made (homeowner 1, cohousing 1, architect 3) and moved out of `outputs/` once the sessions ended.
