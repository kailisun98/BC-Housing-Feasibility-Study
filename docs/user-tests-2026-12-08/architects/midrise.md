# midrise: a mid-sized practice's project architect walks First Read (8 Dec 2026)

This is an AI role-play, not a practitioner. Figures are quoted from the tool's screens, run files or rule files. Where something is my own judgement or recollection, I say so.

## 1. Persona and project

I am a project architect at a mid-sized Vancouver practice. We do four- to six-storey wood-frame rental and below-market buildings on arterials, mostly rezonings to RM-4, the RR districts and CD-1s modelled on them. I know the VBBL six-storey wood-frame envelope. A developer typically asks us for three things in two weeks:

- what district the site supports and at what height
- how many homes, in what mix
- a sheet set good enough for a Preliminary Project Inquiry

I tested two ways in:

1. **998 E 19th Ave, the saved site.** A public, approved six-storey social-housing rezoning: RM-1, 2,810.7 m², 75.6 × 37.2 m, Windsor St on the left, a 6 m lane. I ran it as a rezoning to RM-4 in the architect flow, then made a stepped variant (A2) and a families-mix option B.
2. **A site of my own.** Three adjoining RT-2 lots on Fraser Street, an arterial in Kensington-Cedar Cottage: about 1,038 m², 30.1 × 34.5 m, with a lane. I ran it as a rezoning to RR-2B, six storeys, secured market rental, then as option B under RR-3B. Private addresses are left out.

## 2. The walk (figures quoted)

### Site 1: 998 E 19th Ave as an RM-4 rezoning, social housing

**Step 2 under RM-1** (the zoning in force):
- every tenure reads "up to 3,372 m² · 2 storeys"
- placeholder setbacks 3.7 / 3 / 6

**Step 2 under RM-4:**
- social housing reads "up to 4,369 m² · 3 storeys"; rental and owned read 4,075 m² · 3 storeys
- yards are 6.1 / 2.1 / 10.7 m, each with its clause
- "Up to" stops at the outright 10.7 m, although FSR 3.00 is allowed for social housing.
- The clause fold names a 45.8 m maximum frontage (a variance). It also names an exterior side yard (corner) of at least 6 m, "which side is the flanking street is not set". But the site file names Windsor St on the left, and FIG 01 draws Windsor Street.
- The plate uses 2.1 m on both sides: 71.4 = 75.6 − 2 × 2.1.

**Step 3, the building:**
- Chips: Wood frame 3.0 ("read to 6 storeys"), Mass timber 3.3 ("read to 18 storeys"), Concrete 2.9.
- 6 × 3.0 gives 18 m against "outright limit 10.7 m": "Not refused".
- Floor area 8,432 m², FSR 3.00: "FSR 3.00 governs… 1,405 m² a storey on a plate of 1,457".
- There is one floor-to-floor for every floor: no taller ground floor and no parapet.
- The step-3 section draws only the 10.7 m line. It does not show the Director's 19.9 m or the IRP band.
- The starting mix 20/40/32/8 gives 98 homes (20 studio, 39 one-bed, 31 two-bed, 8 three-bed). Sizes are at least 33 / 49 / 67 / 86 m² net, plus 10%.

**Run A1** (outputs …\998-e-19th-ave\2026-12-08T18-29-21):
- Routes: Outright **No**. Director **No**: "may relax RM-1's limits, not give the lot RM-4's". Rezoning **yes, with conditions**: "whether the City would support… not tested".
- Area schedule:

  | Floor | Homes |
  |---|---|
  | Ground | 10 homes (8 three-bed), efficiency 0.634 |
  | L2–L3 | 14 two-bed each |
  | L4 | 3 two-bed, 14 one-bed, 1 studio |
  | L5 | 18 one-bed, 1 studio |
  | L6 | 6 one-bed, 17 studio, 111.4 m² spare |
  | Total | 98 homes, 8,430.4 m² gross, efficiency 0.739 |

- Cores take 102 m² a floor.
- layout.json, egress: 4 exits a floor where 2 are required; separation 69.2 m; farthest travel 15.9 m against 45 m; "sprinklered (assumed)"; BCBC 2024 Part 3.
- layout.json, plate: 71.4 × 19.68 m, unit depth 8.94 m, corridor 1.8 m, core bay 7.0 m.
- Ledger: 196 rules.
  - A1 IRP: **Pass**, "within the staff benchmark" (19.9–21.3 m).
  - A3 FSR: Conditional, "within the outright maximum of 3.0 for 100% social housing".
  - C5 family units: 39.8% two-bed+ and 8.2% three-bed+, against 35% and 5%.
  - D1 and D2 are marked UNVERIFIED.

**Block editor:**
- The status line reads "FSR 3.00 of 3.00 · no room for a level (1,405 m² needed, 0 m² left) · height 18 of 21.3 m".
- Step back from L6, front 2.5 m plus rear 2 m:
  - FSR 2.89, a 321 m² cut-out, 5 studios back to the program
  - "Fail: Core (stairs, elevator) and Cut-out overlap on level 6", three times
- Front 2.5 m only: FSR 2.94, 179 m² left, "Nothing broken on L6".
- Dragging a studio into free space worked ("4 to place").
- After Apply, the step-back fold resets its From select to L5.

**Run A2, stepped** (…T18-32-41):
- Header: "FLOOR AREA 8,252.4 m² · FSR 2.94" and "HOMES 98 · 94 fit the floors". The option name still says 98 homes.
- The area schedule totals 94 homes and 8,145.0 m² gross, efficiency 0.745. L6 reads 19 homes and Spare 0.0.
- The section caption still reads "plate 1,405.2 m² × 6 = 8,430.9 m², FSR 3.00".

**Option B, "Families" mix** (…T18-34-41):
- 87 homes: 9 studio, 22 one-bed, 39 two-bed, 17 three-bed.
- f2f 3.1, 8,432 m², 18.6 m.
- B's plate has no `construction_type`, so its code basis reads "No construction type is chosen".
- B does not carry A2's step-back.
- The Comparison tab appeared only after I picked "Compare with…".

**Pre-application flow** (opened, nothing typed, "Make the PDF" never pressed):
- Seven steps: office, submission, team, lot today, letter, questions, check.
- Package for B: 35 pages, read through the preappDocument snippet.

### Site 2: three Fraser Street lots, rezoning to the RR districts, secured market rental

**Assembly.** Pressing three lots worked: "3 lots · 1,038 m² together", "separate parcels until they are consolidated".
- "Read from the site: Lane behind Yes, centre line about 3.2 m past the rear lot line."
- TOA was left "Not sure" (the nearest station, King Edward, is about 1,836 m away).

**District comparison at step 2** (rental tenure):

| District | Rental floor area | Storeys | What step 2 said |
|---|---|---|---|
| RR-2B | 2,491 m² | 5 | FSR 2.40 for sites ≥ 920 m²; 19.8 m and 6 storeys; yards 3.7 / 2.4 / 7.6; Apartment conditional |
| RR-2A | 1,788 m² | 3 | |
| RM-4 | 1,505 m² | 3 | |
| C-2 | 3,634 m² | 6 | owned 778 m² · 2 storeys |
| RR-3B | 3,530 m² | 6 | FSR 3.40, 23.0 m and 6 storeys; Use is "a question for the City": only a Mixed-Use Residential Building, conditional |

**Run A, RR-2B, 6 storeys, wood frame 3.0** (outputs …\<three-lot folder>\2026-12-08T20-29-36):
- "18 m = 6 × 3 m · outright limit 19.8 m".
- 2,491 m², FSR 2.40, "415 m² a storey on a plate of 569 m²".
- The rail announced **"16 homes: 3 studio, 7 one-bedroom, 5 two-bedroom, 1 three-bedroom"** before the run.
- Plate 25.04 × 16.58 m, double-loaded, unit depth 7.39 m.
- Area schedule totals:

  | Item | m² | Share of gross |
  |---|---|---|
  | Homes (net) | 1,064.1 | 42.7% |
  | Cores | 505.8 | 20.3% |
  | Corridors | 295.6 | 11.9% |
  | Spare | 460.8 | 18.5% |
  | Gross | 2,491.4 | |

  Efficiency is **0.427**.
- Typical floor (L5–L6): "3 one-bedroom · 101 m² spare".
- Egress: "4 exits, 2 required · travel 4.3 m".
- layout.json warnings:
  - "The homes are 43% of the floor area (net to gross), under the 70% this screen flags"
  - "stacked, the plates held 14 homes against 16"
  - 14 homes drawn more than 5% over their brief
- Summary: eight open items, including "B1 Small-scale multi-unit housing minimum unit counts" and "C1 Below-market rental housing policy for rezonings" (20% of floor area at 20% under CMHC average rent, per `rules/c_city_policies.json:85-90`).
- Suggest a grid plan also placed 16 of 16 homes, with one 13.5 × 7.39 m core. It does not add homes. I closed the editor without applying.

**Option B, RR-3B** (…T20-31-53):
- Switching the tested district kept RR-2B's yards (3.7 / 2.4 / 7.6) and my 2,491 m² as "yours". I had to press "Back to the schedule's" and "Use the most allowed".
- Then: yards 2.5 / 2.4 / 6.1, "FSR 3.40 governs: 3,530 m² over 6 storeys, 588 m² a storey on a plate of 633 m²", **30 homes**.
- Run B:
  - plate 25.02 × 23.51 m, unit depth 10.86 m
  - efficiency **0.596**; cores 123.8 m² a floor (21%); 134.6 m² spare
  - daylight warning: "19 homes run 10.9 m from the window wall"
- Summary Use row: "not set | an apartment building | Info". The mixed-use requirement from step 2 is not carried.
- Comparison (picked by hand):
  - 16 → 30 homes, 2,491 → 3,530 m², family homes 6 → 12, trees 7 / 7
  - the CHANGE column is "Draft 20:29 less Draft 20:31" (A − B, with B in the first column)
- I typed 7 storeys to probe the limit, then put 6 back:
  - "21 m = 7 × 3 m · outright limit 23 m"
  - "7 storeys is over the 6 the schedule allows. Not refused here"
  - the wood-frame chip stayed selected, with no warning that wood frame is read to 6 storeys

## 3. What works

- **Choosing a district.** Step 2's comparison of districts by tenure is the most useful screen for a rezoning feasibility. It answers "RR-2B or RR-3B?" in a minute, with clauses (RR-2B's ≥ 920 m² site-area FSR, RR-3B's mixed-use condition).
- **Honest framing of the tested district:**
  - "meeting RR-2B's limits is a condition of the rezoning, not a permission"
  - the Director route is "No" because the Director cannot give the lot another district's limits
  - "whether the City would support that rezoning is not tested"
  - This is how a rezoning feasibility should talk.
- **Assembly.** Three lots merged correctly. The lane, with its centre-line distance, was read from the City's data.
- **Ledger depth:**
  - IRP A1 passes against the 19.9–21.3 m benchmark
  - parking has had no minimums since June 2024
  - C5 family shares are computed against 35% / 5%
  - BMR policy terms appear for the rental rezoning
  - every rule has its source
- **Drawing conventions hold:**
  - FIG 01, FIG 06 and the floor plans have the north arrow bottom right, dimension chains right and bottom, and scale bars
  - FIG 01 on 998: 2.1 / 71.4 / 2.1 / 75.6 and 6.1 / 20.4 / 10.7 / 37.2
  - package floor plans at 1:300, project north up
- **Block editor:**
  - step-backs recompute FSR and report the conflicts they cause
  - drag and drop works
  - "+ Level" is gated by FSR room, and says why
  - the change list ("4 changes since this memo: zoning RR-2B → RR-3B; …") is a good audit trail
- **The tool tells on itself.** layout.json flags low efficiency, homes over their brief, deep homes and unstacked plans, though see P1-1.
- **The package's sheet set is close to what a PPI needs:**
  - site in context; trees table (19 replacement + 1 retained against 20)
  - code site plan; equinox shadows at 10 / 12 / 2
  - unit mix, stacking, elevations, plans at 1:300
  - area schedule, clauses and sources

## 4. What is not working

| # | Where | What | Expected | Sev. | Evidence |
|---|---|---|---|---|---|
| 1 | Layout solver, small plates (site 2) | 16 homes on 2,491 m². Efficiency 0.427, 460.8 m² spare (18.5%), cores 20.3%. On a 25 m plate the solver keeps the central 7 m core with its two stairs *and* adds an end stair at each end: **four stairs and one lift for 2–3 homes a floor**. The two lane-side pieces left (25.04 − 7 − 2 × 2.2 = 13.64 m, so 6.82 m each) fit only a studio (6 m wide). The fixed mix has 3 studios, so each typical floor leaves 2 × 6.82 × 7.39 = **100.8 m² spare**, exactly the CSV figure. The rail's count is cut to what the solver places, so the low number looks authoritative. | My judgement: about 28–32 homes on 2,491 m² at about 75% efficiency, with two exit stairs and one lift. When end stairs are added, the central core should keep only the lift and lobby. Leftover strips should take whatever home fits. | **P1** | area-schedule.csv (L5–L6: 3 homes, 100.8 spare); layout.json warnings; plans drawing (stair, SV, stair, lift, stair … stair); `ffm/layout.py:1618-1625` (end stairs added around an unchanged 7 m core). RR-3B run B: same pattern, 0.596 efficiency. |
| 2 | Section caption after a step-back (A2) | "plate 1,405.2 m² × 6 = 8,430.9 m², FSR 3.00", while the header says 8,252.4 m² · FSR 2.94. | The caption follows the stepped tiers. | **P1** | 18-32-41\massing.json: the proposed mass has gfa 8430.9 and fsr 3.0 with two tiers (L6 inset front 2.5 m); `ffm/ui/figures/cards.js:326` prints `pm.gfa_m2` / `pm.fsr`. So `massing.build` does not take the step off the mass's own totals. |
| 3 | Area schedule vs header (A2) | The schedule's gross is 8,145.0 m²; the header says 8,252.4 m². L6 reads Spare 0.0, so the 107 m² difference is in neither. | The schedule reconciles with the header, and the leftover is counted as spare. | **P1** | 18-32-41\area-schedule.csv against the A2 header. |
| 4 | Outright mass in the section and axon, package PG 18 | "Outright: 3 storeys, 9.0 m (9.3 m in B)… FSR 1.555", described as "the mass RM-1 allows outright". The rules give RM-1 1.2 and RM-4 1.45. | The outright mass is held to the outright FSR, or not called "allowed outright". | **P1** | A2 section caption; package PG 18; `rules/a_zoning_district.json:18` (RM-1 1.2) and `:157` (RM-4 1.45). |
| 5 | Package PG 9, Project Overview | "Frontage × depth · 75.6 × 37.2 · Permitted RM-1: at most 45.8 m · Sought RM-4: Not checked". 45.8 m is RM-4's limit, put in the RM-1 column. The Summary shows RM-1 frontage "not set". | 45.8 m goes under RM-4 with a status, and RM-1 reads "not set". | **P1** | Package for B, PG 9, against the Summary table. |
| 6 | "The most allowed" on a corner lot (998) | The tool names a ≥ 6 m exterior side yard for a corner and knows Windsor St is on the left (site file, FIG 01), yet lays the plate with 2.1 m on both sides. With 6.0 m on the Windsor side, the box is 67.5 × 20.4 = 1,377 m² a storey: under the 1,405 m² FSR 3.00 needs at 6 storeys (about 170 m² short). The headline "FSR 3.00 governs" would not hold. | The flanking street is taken from the site's own cross street, or the guided flow asks for it. (lot_edges exists only in the Every input schedule.) | **P1** | Step 2 clause fold; plate 71.4 m; `sites/998-e-19th-ave.json` cross_street "left". The arithmetic is mine, from the tool's figures. |
| 7 | Option B | B lost A2's step-back. f2f 3.1 dropped `construction_type`, so B's code basis reads "No construction type is chosen". | Editor geometry and construction type carry into a saved option, or the rail says they don't. | P2 | 18-34-41\layout.json plate (no construction_type) against 18-32-41's (wood_frame); B's section and code basis. |
| 8 | Comparison | It appears only after a manual "Compare with…". CHANGE is "A less B" with B in the first column ("homes −14 (16 against 30)"). Drafts are labelled by time. Missing rows: efficiency, net, average home size, counts by type, cores, parking, bikes. | B is compared with A by default; the change reads B − A; the developer's rows are there. | P2 | Comparison tab on both sites. |
| 9 | Rear step-back meets the cores | A lane-side step-back fails "Core and Cut-out overlap on level 6" three times. | The step stops at the core, or the core is offered for moving. Already a known open item. | P2 | Block editor on 998 L6. |
| 10 | Stacking | Floors are filled by type: all three-beds on the ground, studios on top. layout.json says "placed floor by floor, not stacked in bays: stacked, the plates held 14 homes against 16". No plumbing stacks. | A stacked-bay default with a mixed floor, or both offered with the trade-off. | P2 | 998 schedule (ground 8 three-bed, L6 17 studios); site 2 warnings. |
| 11 | Plans floor picker | Overview says "street at the bottom". The single-floor views draw "street side" at the top, the layout turned 180° from the Overview. | One orientation across views. | P2 | 998 Drawings › Plans, Overview against Ground. |
| 12 | Six-storey checks | There is no check of the combustible six-storey building area per storey or top-floor height (my recollection: about 18 m to the top floor and a per-storey area cap; to be verified). Typing 7 storeys with wood frame warns only about the schedule, not about wood frame. There is no lift count against homes and no bike room ("40 m² services + 0 bicycle spaces"). | D-layer checks for the construction type chosen. | P2 | 998 ledger D1 and D2 (UNVERIFIED); site 2 rail at 7 storeys; layout.json program. |
| 13 | Preapp enabling policy | The placeholder is "Rezoning to RM-4 (tested here, not in force)", not the IRP that A1 passes, and the check did not flag it. PG 12 then reads "We seek a rezoning to RM-4 under Rezoning to RM-4 (tested here, not in force)". | The policy that fired in the ledger (IRP for 998; Secured Rental or BMR for site 2) is prefilled. | P2 | preapp flow step "letter"; package PG 12. |
| 14 | Preapp questions (PG 25) | Whole clause text is pasted ("We propose a exterior side yard (corner)…"). The frontage question carries unrelated yard clauses. The height question asks "RM-4 or CD-1?" when 18.6 m is under the Director's 19.9 m. | One plain question per variance. | P2 | Package PG 24–25. |
| 15 | Daylight envelope | RM-4 s.3.1.2.8 (7.3 m at a north property line, rising at 120°) is quoted in the letter but not drawn or checked. | Drawn on the section and checked. | P2 | Package letter; sections. |
| 16 | Missing corner yard rows | FIG 06 and PG 9 have no exterior side yard row, although the Summary has one and question 3 is about it. FIG 06 names only "E 19TH AVE · STREET SIDE": no Windsor, no lane. | A row, and both streets and the lane named. | P2 | FIG 06; PG 9. |
| 17 | Height reading at step 3 | The section shows only the 10.7 m line. The IRP band appears on A2's drawings but not where the storeys are chosen. | The tested district's discretionary or policy heights are drawn at step 3. | P2 | Step 3 section. |
| 18 | Homes in the header | "HOMES 98 · 94 fit the floors", but the option name and the Comparison's "Homes asked" lead with 98. | Lead with homes placed. | P2 | A2 header. |
| 19 | Switching the tested district | RR-2B's yards and my "most allowed" 2,491 m² stayed as "yours" under RR-3B. | Re-offer the new district's figures, or say plainly they were carried over. | P2 | Site 2 rail after RR-2B → RR-3B. |
| 20 | RR-3B use | The Summary's Use row reads "not set / an apartment building / Info". Step 2 said RR-3B permits only a Mixed-Use Residential Building (conditional). | Use is Conditional, and the commercial ground floor is asked for. | P2 | B Summary against step 2. |
| 21 | Side yards by neighbour zoning | "3.7 m where it adjoins the side yard of a site in an R district… whether it does is not recorded, so the side is not tested", although the lookup knows the neighbours' zoning. | Read from the adjoining parcels' districts. | P2 | Site 2 rail, Side yard note. |
| 22 | Single floor-to-floor | The rail has no taller ground floor and no parapet (the option model has `ground_floor_height_m`). | Offered in step 3. | P2 | Step 3. |
| 23 | Lane read on a saved site | 998's lane shows "Not sure" and PG 8 "Lane: Not recorded", although the site file has a 6 m lane. | Prefilled. | P3 | Step 1 questions; PG 8. |
| 24 | TOA left "Not sure" | Site 2's TOA stays "Not sure" with the nearest station about 1,836 m away. | "No (over 800 m)" offered. | P3 | Site 2 step 1. |
| 25 | Funders in an architect's rezoning | E1 BC Builds and E2 CHF are open items ("Development manager"), although the sheet says money is not asked. The ledger shows an indicative $17.4M grant. | Folded away, or named as not asked. | P3 | 998 Summary and ledger. |
| 26 | Small text defects | Several small text faults; see the notes after this table. | | P3 | Screens and package as cited. |

Notes on #26:
- "ign space" is clipped in the Ground plan.
- The status line says "Download PDF is under the title", but the button reads "Pre-application PDF".
- FIG 06 reads "Floor space ratio 3.00 | 3.0 outright | conditional".
- PG 19 says "within" the 19.9–21.3 m benchmark at 18.6 m, which is below it.
- The RR-3B side yard reads "at least not set".
- B1 (SSMUH minimum unit counts) is an open item on a six-storey rezoning.

Caveat: other sessions edited repository files during my run (see §8), including `ffm/ui/preapp-flow.js` (20:28) and `ffm/ui/preapp.js` (20:29). My package reading was before those times, so #5, #13, #14 and #16 may already have moved.

## 5. The outputs

**The five tabs:**
- **Summary.** Strong on routes and open items with who resolves them. It should lead with homes placed and efficiency, and carry the IRP pass, which is buried in the ledger.
- **Site plan.** FIG 01 and FIG 06 meet the conventions. FIG 06 lacks the corner yard, the second street and the lane. It also says "conditional" for figures inside the tested limits.
- **Drawings.**
  - Plans by program are clear and egress is drawn.
  - The Overview and single-floor plans disagree on orientation.
  - The section caption goes stale after a step-back.
  - The outright mass breaks the outright FSR.
  - "Axonometric" is an exploded floor diagram, which is fine.
- **Area schedule.**
  - It has what a developer asks: homes by type per floor, net, corridors, cores, amenity, services, spare, partitions, gross and efficiency.
  - It lacks net rentable vs saleable, average home size, FSR-exempt areas, bike and parking counts, and outdoor amenity.
  - It must reconcile with the header (P1-3).
  - The efficiency column is the most useful number in the tool, and on site 2 it showed the problem (0.427).
- **Ledger.** 196 rules, cited and well laid out. D1 and D2 are UNVERIFIED; there are no six-storey combustible checks.

**Package, sheet by sheet** (B on 998, 35 pages):

| Page | Sheet | My reading |
|---|---|---|
| Cover | | |
| PG 2 | Team | "Office not given" |
| PG 3 | Letter | Quotes the daylight envelope it never draws |
| PG 8 | Site | "Lane: Not recorded"; PID "To be given" |
| PG 9 | Overview | 45.8 m in the wrong column; no corner yard row; parking and bicycles "Not set" |
| PG 12 | Policy | The "under Rezoning to RM-4 (tested here…)" sentence; a table with A1 IRP, C5, C6, C7 |
| PG 13 | Context | Good |
| PG 14 | Trees | Good |
| PG 15 | Code site plan | |
| PG 18 | Axon | Wrong outright claim |
| PG 19 | Section | "Within" the benchmark |
| PG 20–21 | Mix and stacking | |
| PG 22 | Shadows | Good |
| PG 23 | Elevations | |
| PG 24 | Beyond RM-4 | Clause bloat |
| PG 25 | Questions | Unreadable; "Contact: The applicant" |
| PG 28–30 | Plans | 1:300, conventions met; area labels small |
| PG 31 | Area schedule | "8,431 m² as drawn… under it by 1 m²" |
| PG 32–35 | Clauses, sources, about | |

As a Preliminary Project Inquiry it is about 70% there. A planner would stop at PG 12 and PG 25.

## 6. Features and scenarios, ranked

1. **Yield that a developer can trust on small arterial plates.**
   - Mix as a target, not a ceiling: fill leftover strips with what fits and report the drift.
   - Two exit stairs plus one lift when end stairs exist.
   - A target efficiency, flagged in the header.
2. **Six-storey wood-frame checks.**
   - Building area per storey and top-floor height (to be verified against the BCBC and VBBL).
   - A taller ground floor, a parapet, f2f per floor.
   - Lifts by homes; bike room and garbage sized by by-law.
3. **A developer's area schedule.**
   - Net rentable, average size, counts by type, FSR exclusions, parking and bikes, outdoor amenity.
   - A one-line yield in the header: homes placed, efficiency, m² per home.
4. **Comparison that compares.**
   - A against B by default, B − A.
   - The developer's rows, plus cores and spare.
   - Carry editor geometry and construction type into B.
5. **Rezoning eligibility.** Which policy enables the tested district on this lot (Secured Rental Policy location tests on arterials, IRP, the area plan), carried into the Summary and the preapp letter. The location criteria are my recollection.
6. **Edges from the data.**
   - The flanking-street yard from the known cross street.
   - Side yards from the neighbours' districts.
   - The lane from the site file.
7. **Stacked bays by default**, with mixed floors and plumbing stacks.
8. **Mixed use under RR-3B and C-2.** A commercial ground floor offered when the district asks for it.
9. **Daylight envelopes and shadows** drawn per district clause (RM-4 s.3.1.2.8).
10. **Plate shapes for deep sites.** An L, U or courtyard option where the daylight warning fires (site 2 B: 19 homes 10.9 m deep).

## 7. Top three changes

1. **Fix yield on small plates.** At `ffm/layout.py:1618-1625`, when end stairs are added, the central core should keep only the lift and lobby. Let leftover strips take any home that fits instead of staying spare. Put homes placed and efficiency in the header. Site 2's 16 homes at 0.427 is the number a developer would walk away on.
2. **Make the figures reconcile after edits.**
   - The mass's gfa and FSR must follow its step-back tiers (A2's 8,430.9 / 3.00 caption against 8,252.4 / 2.94).
   - The area schedule must sum to the header (8,145 vs 8,252.4).
   - The outright mass must obey the outright FSR, or not be called "allowed outright".
   - Option B must keep the step-back and construction type.
3. **Complete the rezoning reading at the edges and in the ask.**
   - Take the flanking street from the site's own cross street: on 998 it decides whether FSR 3.00 fits in 6 storeys.
   - Read side yards from the neighbours' districts.
   - Carry the enabling policy that actually fired (IRP; Secured Rental and BMR) into the Summary and the PPI letter and questions, replacing "Rezoning to RM-4 (tested here, not in force)".

## 8. Files your testing wrote

**Run folders under the repository's `outputs\`.** Each holds 14 files: ledger.json, massing.json, massing.svg, layout.json, area-schedule.csv, stacking.svg, plans.svg, elevations.svg, axon.svg, site-plan.svg, proforma.json, memo.md, memo-short.md and memo.html. There is no made.json, because I set no name.
- `outputs\998-e-19th-ave\2026-12-08T18-29-21\` (A1)
- `outputs\998-e-19th-ave\2026-12-08T18-32-41\` (A2, stepped)
- `outputs\998-e-19th-ave\2026-12-08T18-34-41\` (B)
- `outputs\<the three-lot assembly folder, named by the lots' civic addresses on Fraser St>\2026-12-08T20-29-36\` (site 2, A, RR-2B)
- `outputs\<same folder>\2026-12-08T20-31-53\` (site 2, B, RR-3B)
- The three-lot site folder is new and holds only my two runs, so it can be deleted whole. The other folders under `outputs\` dated today belong to other testers.

**Nothing else in the repository:**
- No site or option files were saved.
- No preapp, office, name or theme keys were set.
- I did not press Download, Print, More formats, Export DXF or Send.

**Browser storage:**
- Loading `app.html?role=architect&mode=architect` keeps the architect role and mode, as the brief intends.
- My Leaflet `setView` on the pick map moved its saved map view (the view key in `ffm/ui/site-map.js`).
- The tab's sessionStorage drafts went with tab-4, which I closed.

**Scratchpad:** `C:\Users\kaili\AppData\Local\Temp\claude\s\354851818356\scratchpad\panel\midrise.md` (this report).

**Not mine.** These repository files were modified during my run by other sessions:
- `ffm/area.py`, `ffm/r11.py`, `ffm/limits.py`
- `ffm/ui/tour.js`, `ffm/ui/preapp-flow.js`, `ffm/ui/planner.js`, `ffm/ui/preapp.js`
- `CLAUDE.md`, `DESIGN.md`, `tests/test_generalist.py`
- `docs/user-tests-2026-12-08/README.md` and `planner.md`
