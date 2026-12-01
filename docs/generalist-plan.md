# Work plan: First Read for everyday users

Written 29 Nov 2026, from the flows Kai confirmed that day (role question, five role flows, and the later
owner-to-architect-to-Revit handoff). The current tool is one detailed case: a non-profit manager and an architect
screening one Vancouver site against the funders. This plan widens it to five kinds of user without writing a second
engine.

Dates this plan works to: user tests at Urban Arts Architecture on 4 Dec 2026, final review on 10 Dec 2026. Most of
the plan lands after the course.

## 0. Where it stands (1 Dec 2026)

"First Read" is the name of the whole tool; its subtitle is "the first read on what can be designed here", and the
non-profit funding memo is its first worked case. Everything below is committed and published behind a passcode.
`CLAUDE.md` has the build notes; `docs/user-tests-2026-12-01/README.md` has three role-played architects' run.

| Package | Built | Not built yet |
|---|---|---|
| WP0 roles | "Who are you?", five roles kept per browser, plain status words, the memo's parts by role | A title block of its own for a homeowner |
| WP1 package | `package.json` from any run; Open a package and Package for an architect on the page | Opening a package's blocks as an edited layout |
| WP2 tested district | Engine, memo, picker, the suggestion's route, the massing's label | The limits a held schedule does not test |
| WP3 assembly | Merge with refusals, each lot drawn, the lots' surroundings merged | |
| WP4 architect's site information | The district guidelines table first in the Architect layout; fire distances by face | The share of openings a distance allows (needs the code's tables) |
| WP5 homeowner | Address to a plain memo, a summary to keep, the kept house drawn | Laneway house rules; a conversion's code reading; any cost |
| WP6 developer | No public funding; who the lot is read for | A yield card of its own |
| WP7 cohousing | Shared spaces, mixes, what each household carries | Sourced sizes; the legal form; a split by home size |
| WP8 city planner | A map as the home, plan or axonometric on the contours, lots chosen by press or address, a rezoning or the planner's own envelope tested, scenarios kept in the browser, compared and written out | Scenarios shared between people; a true setback envelope |
| WP9 Revit | Toposolid, a level a floor, blocks tied to schedule rows, schedule columns, a read-back as the next revision | Elevations; true north; native floor areas |

## 1. The idea in one paragraph

The engine always runs everything: site, zoning, envelope, program, massing, checks, money, record. A **role
profile** decides how much of each result a person sees and how much of each input they are asked for. A homeowner
and an architect on the same lot get the same ledger and the same version stamp; the homeowner sees six sentences and
one drawing, the architect sees the arithmetic and the clauses. Nothing is calculated in the UI and no role gets its
own rules.

## 2. Assumptions that stand

Kai confirmed the flows without changes, so these are settled until he says otherwise:

- The homeowner chooses convert the house, add a laneway house, or both. Demolish-and-rebuild is the developer flow on
  one lot and is not a homeowner choice yet.
- Today's manager, operator, board reader and funder layers stay as the non-profit variant of Developer. They are not
  a sixth role. Reader and Operator remain people a memo is issued to, not entry roles.
- The developer flow checks "within limits?" before issuing to the architect.
- The architect can start from a new site or from a package someone issued.
- "Fire distances" means spatial separation: limiting distance to lot lines and the share of unprotected openings.
  It is an optional check in the architect flow.
- City planner indicators are homes, population and density (FSR and homes per hectare). Others are added later.
- Cohousing replaces the unit mix with households and shared spaces, and the funder pro-forma with cost per household.
- Assembled lots must adjoin. "Rezone" means testing another district schedule already in the rules, not writing a
  custom CD-1.
- Vancouver only.

## 3. Every function in every flow, at a different depth

| Function | Developer | Architect | Homeowner | City planner | Cohousing planner |
|---|---|---|---|---|---|
| Site | address or several, assemble | same, plus boundary editing and lot edges | one address, their own lot | pick lots or a block on the map | one or several, assemble |
| Zoning | current or a target district | same, with the guidelines table and clauses | current only, in plain words | current against a tested district, per lot | current or a target district |
| Envelope | three figures: FSR, height, yield | plan, section and 3D with setbacks drawn | one drawing: what fits on the lot | 3D maximum over existing buildings, many lots | plan and one 3D view |
| Program | target unit mix and sizes | loads the issued pro-forma, edits as blocks | "add the homes": house, suites, laneway | homes derived from the envelope by rule | households and shared spaces |
| Massing | the suggested one, read only | full block editor, options compared | simple shaping with guard rails | maximum envelope only | suggested, lightly editable |
| Checks | pass, conditional, fail in a short list | full ledger, plus fire distances | "allowed / needs permission / ask someone" | counts per status across the area | short list |
| Money | pro-forma, full | read only unless opened | rough cost range, declared as an assumption | none by default | cost per household |
| Area effect | none by default | context drawing | the neighbours' yards in the drawing | the main output | none by default |
| Handoff | issue to the architect | export DXF or Revit, issue back | download, ask an architect | scenario report | issue to the architect |

"None by default" means computed and one click away, not removed.

## 4. What exists and what is new

Already in the repository and reused as it is:

- `lookup.py`, `osm.py`, `parcel_shapes.py`: address to parcel, district, context and lot shape.
- `engine.py`, `checks.py`, `rules_loader.py`, `rules/*.json`: dated rules, statuses, version stamp. Layer A already
  holds R1-1 multiplex rules and the RT, RR, RM, C-2, FM-1, M-1 and DEOD schedules.
- `boundary.py`, `massing.py`: polygon lot, setback envelope, lot edges (street, lane, neighbour).
- `suggest.py`, `layout.py`, `proforma.py`: rule-derived option, block editor and solver, pro-forma.
- `memo.py`, `ui/issue.js`, `ui/memo/side-by-side.js`: memo, issue with revisions, compare.
- `ui/figures/plan.js`, `section.js`, `fig3d.js`, `envelope.js`: the drawings.
- `ui/modes.js`: the four reading modes, which become role profiles.
- `revit/ffm_massing_pyrevit.py`: masses, plates and a sheet from `massing.json` and `layout.json`.

Not in the repository (searched 29 Nov 2026): lot assembly, a target-district choice, laneway house rules, an
existing-house model, any fire distance check, a many-lot run, neighbourhood indicators, a cohousing program type, a
single handoff package, a toposolid, a Revit schedule.

## 5. Work packages

Sizes: S is a day or less, M is two to four days, L is a week or more.

### WP0 · Role question and role profiles (S to M)
- A first screen: "Who are you?" with five choices. The choice is kept per browser, like the name, and can be changed
  from the top bar.
- `ffm/ui/roles.js`: one profile per role listing, for each function in the table above, a depth (`plain`,
  `summary`, `full`) and whether inputs are asked or defaulted. `modes.js` reads the profile; Manager maps to
  Developer (non-profit), Architect to Architect.
- `ffm/ui/memo/words.js` gains the plain wording for each status.
- Done when: the same run opened under two roles shows the same stamp and different depth, and no number differs.

### WP1 · The package (S)
- One versioned file, `package.json`: site (parcels, assembled ring, edges), zoning basis (current or target),
  program schedule, blocks, ledger stamp, who issued it to whom and when. Built from files the run already writes.
- Every flow's last step writes it; the architect flow and the Revit plugin read it. Defining it first stops each
  later package from inventing its own handoff.
- Done when: a developer's issue opens in the architect flow with nothing retyped.

### WP2 · Target district (S to M)
- The site file gains `zoning.basis`: `in_force` or `tested`, with the tested district's id.
- The engine evaluates the tested district's layer A rules and reports them as **conditional**, never pass: a rezoning
  needs Council. Layer C says whether a policy supports that rezoning on this lot; where no rule answers, the result
  is uncertain and names the planner.
- The picker lists only districts the rules hold. Others read "not assessed".
- Done when: one lot run as in force and as tested shows in Side by side with the changed figures marked.

### WP3 · Lot assembly (M)
- `ffm/assembly.py`, standard library: merge parcel rings that share an edge into one outer ring, carry street and
  lane roles to the merged edges, recompute area and frontage. Lots that do not touch are refused with the reason.
- Lots in different districts with no tested district give an uncertain result, not a guess. Consolidation is listed
  as an open item with who resolves it.
- Lookup and the site card accept several addresses; the map sketch lets a lot be added or dropped.
- Done when: two real adjoining lots merge to the area of their sum, and the envelope runs across the old shared line.

### WP4 · Architect's site information (M)
- A district guidelines table built from the ledger: each figure, the limit, the clause, the status.
- Site plan and site section from the existing figures, with setbacks and the envelope dimensioned.
- Fire distances, optional: `ffm/fire.py` and new layer D rules for limiting distance and unprotected openings, read
  from each block face to the lot edge it faces (to the street centreline where the edge is a street). Reported per
  face as info or conditional, and labelled a first read, not a code review.
- Needs from Kai: the Vancouver Building By-law spatial separation tables, saved by hand; the City site blocks
  scripts.
- Done when: a face moved closer to a neighbour's line changes its allowed opening share, with the table cited.

### WP5 · Homeowner (M to L)
- New layer A rules for the laneway house in R1-1 and for adding homes to an existing house. Kai saves the schedule
  sections; each rule is dated and cited like the rest.
- An existing-house record on the site: footprint from the context data, storeys and floor area confirmed by the
  owner. What the data cannot tell is asked as a plain question with "not sure" as a normal answer.
- A reduced program step ("add the homes") and a massing step with guard rails: the shape cannot be dragged outside
  the envelope, and the reason appears where it stops.
- A plain download: one drawing sheet, six sentences, the open items with who to ask. Then "ask an architect", which
  issues the package.
- Unsupported zoning ends early at "not assessed: who to ask".
- Done when: a person with no training gets from an address to a download in under ten minutes in a test.

### WP6 · Developer (S to M)
- Mostly a profile over what exists: yield summary from `suggest.py`, target mix and sizes into `proforma.py`, the
  check, then issue.
- New: the funders become optional. A market developer skips layer E and the memo says so, instead of reading as a
  funding failure.
- Done when: a developer run with no funder chosen shows no funder findings and still issues a complete package.

### WP7 · Cohousing planner (M)
- A program type with households and shared spaces (common house, kitchen, guest room, workshop), with sizes as
  declared assumptions in layer F.
- Reuse or new build: reuse draws on WP5's existing-building record; new build draws on the multiplex and apartment
  types in `layout.py`.
- `proforma.py` reports cost per household and the share carried by shared space.
- Done when: the same lot shows a reuse scheme and a new-build scheme side by side with cost per household.

### WP8 · City planner (L)
- A map of zoning districts from the City's open data, lots selectable singly or by block.
- A many-lot run: the envelope for each selected lot, drawn in 3D over existing building footprints.
- Indicators per scenario: homes, people, FSR, homes per hectare. People per home is a layer F assumption cited to
  the census; it is declared on every page that uses it.
- Scenario compare and a report where every figure links to its rule.
- Open questions to settle before building: whether the browser build can run a block of lots fast enough or the
  results must be computed ahead and stored; which City dataset carries building heights; what the open-data licence
  asks for in attribution.
- Done when: one block run as in force and as tested reports the change in homes and people, and a planner can
  trace any one lot's figure back to its clause.

### WP9 · Owner to architect to Revit (L, in three parts)
1. **Review loop.** An owner's package arrives in the architect flow as R1; the architect adjusts blocks and
   adjacencies and issues R2 back. This is the existing issue flow reading WP1's package.
2. **Site into Revit.** A pyRevit button that reads the package, builds the lot as a toposolid with property lines,
   setback lines and project information (address, district, basis, stamp). Elevation source is undecided: City
   contours where they exist, flat with a note where they do not.
3. **Schedule and blocks.** The owner's program becomes a Revit schedule; each row has a generic mass block carrying
   the same id, so area in the model and area asked for sit in one table. Editing a block updates its row; a row
   with no block, or a block over its row, is flagged. The existing result check (`ffm_revit_result.json`) reports
   the model back against the package.
- Anything built from the office template stays out of the repository, as now.
- Done when: an architect opens a homeowner's package in Revit and has a site, a schedule and linked blocks without
  typing a number, and the first wall can be drawn against them.

### Running through all of it
- Each package adds evaluation cases and unit tests, and every new rule carries its date, source and `verify` note.
- `PRODUCT.md`, `README.md` and `docs/user-flows.md` are rewritten for five users once WP0 lands. The subtitle
  "a funding-fit memo for BC non-profit housing" no longer describes the tool and needs Kai's decision.

## 6. Order and dates

| When | What | Why then |
|---|---|---|
| 29 Nov to 3 Dec | WP0, WP1, WP2, WP6; WP5 as far as convert-to-multiplex on R1-1, which the rules already cover | Small, and they give the 4 Dec session three roles to try |
| 4 Dec | User tests at Urban Arts: architect and developer flows hands-on, homeowner flow as a walk-through | Practitioners can judge the handoff they would receive |
| 5 to 9 Dec | Fixes from the session; WP3; WP4's table and section; laneway house if the schedule is saved in time | The architect flow in the deck needs assembly |
| 10 Dec | Final review: role question, developer to architect handoff, homeowner flow live. Planner, cohousing and Revit shown as drawn flows with one prepared example each, labelled as not built | Honest about what runs |
| January 2027 on | WP4 fire distances, WP7, WP8, then WP9 parts 1 to 3 | Each needs sources or data not yet in hand |

If the days before 4 Dec run short, drop in this order: WP6's optional funders, then WP5. WP0 to WP2 are the minimum
that makes the tool read as a generalist one.

## 7. Risks

- **Rules before screens.** Laneway and fire distance rules depend on documents Kai saves by hand. A flow with no
  rule behind it must say "not assessed", not approximate.
- **Plain words that overpromise.** A homeowner reading "allowed" may hear "approved". Each plain status needs a
  fixed sentence, tested with someone outside the field.
- **Rezoning read as entitlement.** A tested district is always conditional and says who decides.
- **Assembly geometry.** Open-data parcel edges do not always meet exactly; the merge needs a tolerance and a refusal
  when it is unsure.
- **Scale.** The planner flow is the only one that runs hundreds of lots. Measure it before designing the screen.
- **Scope creep before 10 Dec.** Five flows half-built would test worse than three that work.

## 8. Decisions for Kai

1. Which three flows go in front of Urban Arts on 4 Dec (this plan assumes architect, developer, homeowner).
2. The tool's subtitle now that it is not only for non-profit housing.
3. The planner's other indicators beyond homes, people and density.
4. Whether demolish-and-rebuild becomes a homeowner choice.
5. Where site elevation comes from for the toposolid.
