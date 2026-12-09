# Six households and their architect walk the cohousing flow (8 Dec 2026)

**This is an AI role-play, not people.** Kai asked for "the role of six families trying to start a cohousing project
with the help of an architect at Schemata Workshop" to run through their flow and say what works, what does not, what
they hope to see, and how the screens read. One session played all seven parts and drove the tool itself. The
architect is played as someone who designs cohousing with its future residents. Schemata Workshop took no part, and
nothing here is the firm's words or its people's. Never quote or credit any of it as a resident's or a practitioner's.

**What was walked.** The local server (port 8779), started after the last engine edit, so it ran the working tree:
the rowhouse choice and the narrowing for FSR, which are not committed and not on the live site yet. The visitor's
way in: the home page, an address, "Cohousing planner", then 01 to 04 and Run the rules. The site is three adjoining
private RT-3 lots at a corner, read as one (565.6 m², 37.2 × 15.2 m, fronted on its long side). Their addresses are
kept out of the repository, as before. Two runs were made (A, rowhouses; B, flats with a common room on the ground)
and moved out of `outputs/` afterwards.

## The group

| | Household | Needs | What they watched for |
|---|---|---|---|
| H1 | A couple with two children, 8 and 11 (the group's founders) | Three bedrooms | Whether the money is real before anyone gives notice on a rental |
| H2 | A single parent with a teenager; works from home | Two bedrooms, a workshop to share | Shared spaces that are counted, not promised |
| H3 | A retired couple in their seventies; one walks with a walker | One bedroom, no stairs | A home at grade |
| H4 | A couple expecting a second child | Three bedrooms | Whether a three-bedroom fits a budget |
| H5 | Two friends sharing | Two bedrooms | The legal form: they cannot get a mortgage together easily |
| H6 | A couple whose parents visit for months at a time | Two bedrooms, a guest room to share | The guest room |

Their mix: 2 three-bedroom, 3 two-bedroom, 1 one-bedroom. Their shared spaces: the tool's usual four (common room and
kitchen 40 m², guest room 16, workshop and storage 20, laundry 10; 86 m² in all).

**The architect** ran the laptop at the group's meeting and spoke for the design questions: the R1-1 forms, the yards,
the stair, what a common house needs to work.

## The walk, in short

1. **01 The site.** One address found one lot (188.5 m²). Pressing the two neighbours on the map marked them "Chosen"
   but the step still showed one lot. "Change the site" showed the list of chosen lots, without the address's own lot;
   it had to be added back from "the nearest lots". Then "Read these 3 lots as one site": 565.6 m², "separate parcels
   until they are consolidated".
2. **02 Zoning and setbacks.** RT-3 as zoned leaves "no plate on the lot". The group picked R1-1 from a list of 51
   districts ("a rezoning"). Tenure offered social, rental or owned; it read "Owned, to live in or to sell". The
   questions under it are the non-profit manager's (Community Vision area, the Downtown Eastside Plan).
3. **03 The building and its households.** Single building: 6 homes asked, 5 given ("of 2 that fit" under Two-bed).
   Side by side, Rowhouses: two rows of three, 14.5 × 6.5 m each, "depth cut from 9.1 m and width cut from 16.2 m to
   keep FSR 1.00", gap 5.80 m, every check met. The group's mix typed by hand. "Add the usual shared spaces": 86 m²,
   "15% of the floor".
4. **04 Co-op funding and cost.** Four programs, four Build Canada Homes questions (answered Not sure, Not sure, No,
   Not yet), land $5,100,000 (the group's guess for the three lots), building cost left blank.
5. **The memo, run A.** Not allowed outright (RT-3); by rezoning not yet confirmed; 13 open items; Build Canada Homes
   "Not yet known"; each household $1,465,152.
6. **Run B.** Back in the inputs: the tool's pick, ground floor "Collective space". A common room on building A's
   ground floor, H3's one-bedroom at grade beside it. The hand mix was gone (5 two-bed, 1 one-bed), so the rezoning's
   family-unit rule failed.
7. **A phone.** The memo starts about 3,600 px down, under the inputs.

## What works

- **The assembly says what it is.** Three lots read as one site, with "separate parcels until they are consolidated"
  and an open item that names a BC land surveyor. H1: "that's the first thing our lawyer will ask."
- **The rezoning is honest.** "A rezoning from RT-3 to R1-1, proposed here and not in force: meeting R1-1's limits is a
  condition of the rezoning, not a permission." The group understood they were looking at a what-if.
- **The corner reading is explained.** The back read as a side yard of 1.2 m, with the clauses and "Confirm this reading
  with the City". The architect would bring this exact paragraph to a pre-application enquiry.
- **Rowhouses are legal and say why.** Two rows of three, the 17.4 m width cap named, and the trim said in words:
  "depth cut from 9.1 m and width cut from 16.2 m to keep FSR 1.00". The checks table reads like a plan checker's.
- **The funding part is for a co-op.** Only programs that fund a co-op's homes; the Community Housing Fund's call "did
  not proceed"; Build Canada Homes split into "In line", "To work on", "Not yet known". H5: "I can see what we have to
  decide, not just that we failed."
- **Who to hire.** "By who must be hired" (a lawyer who works with cohousing groups or co-ops, a surveyor, an
  architect, an arborist) was the most useful list of the evening for H1 and H4.
- **Placeholders are named.** "Placeholders in use: Hard cost base, Soft costs, Contingency." Nobody mistook $8.8M for
  a quote.
- **Trees.** "Schedule C asks 2, the plan leaves 0" started the garden conversation.

## What is not working

Ranked by how much it gets in the way of the group's decision. "Checked" means the cause was confirmed in the source.

### P1: the group cannot trust the answer to its own question

1. **The shared spaces have no place.** On both runs the open item reads "did not fit: common room and kitchen, guest
   room, workshop and storage, shared laundry, common room and kitchen, guest room, …": the four spaces twice, and none
   drawn. The 86 m² sits on top of a building already at FSR 1.00. Run B's ground-floor common room does not count
   against the list either: one screen has a "Collective space" ground floor, another a list of shared spaces, and
   they never meet. For cohousing the common house is the point of the project. H2: "so the workshop is a wish?"
2. **The homes board contradicts the memo.** Run A's memo: six rowhouses of three levels, 126, 78, 78, 143, 88 and
   52 m². The board under Homes and drawings shows three homes in one building, "2 floors" each, 42 and 26 m², "3 of 6
   homes on the floors", with its labels overlapping. *Checked:* `homes-board.js` draws the general layout's plate
   (`layout.floors`), not the R1-1 form's buildings; with several buildings it says only "the stair between them is
   not drawn here yet".
3. **Equal rows, unequal homes.** Every row is 4.8 × 6.5 m over three levels (about 94 m²), but the group's hand mix
   printed homes from 52 to 143 m² in those rows. Either the party walls moved and the drawing does not show it, or the
   areas are wrong. The architect stopped here: "I can't put this in front of them." Cause not checked.
4. **A co-op reads as owned to sell.** Tenure at 02 and in the title block: "owned, to live in or to sell". The
   proponent line says "housing co-operative". There is no co-op tenure to choose, and the six-home cap is quoted as
   "strata or mixed tenure". H5, who came for the legal form, read this as the tool deciding it.
5. **Each household carries the same.** "$1,465,152 a household, shared equally over 6 households", for homes from 52
   to 143 m². H3 (one bedroom) and H1 (three) will not split it evenly, and no group does. The engine already has a
   split by size (`cohousing.read`: `homes[].carries_m2`, `cost_cad`), but it did not appear on this run. Why it did
   not show was not checked. Nothing turns the total into a monthly figure, which is what Build Canada Homes' 30%
   question needs.

### P2: the flow loses the group's work or speaks to someone else

6. **Adding the neighbours' lots.** After an address, pressing neighbours on the map changes nothing visible until
   "Change the site"; then the address's own lot is missing from the chosen list and must be found again.
7. **The hand mix is wiped without a word.** Changing the form, "Homes laid out as", the ground floor or the stair clears
   the count and the mix (*checked:* `fresh()` in `ui/r11.js`). Run B lost the two three-bedrooms and failed the
   family-unit rule for it.
8. **Households and shared spaces vanish after a run.** In the inputs above the memo, an R1-1 option has no
   "Households and shared spaces" group (*checked:* `architect.js` shows it only `!isR11`). To change the guest room the
   group has to know to go back through 03.
9. **The open items are addressed to people the group does not have.** "Development manager", "Developer", "Manager:
   state the below-market share". In a cohousing project the group is all of these.
10. **One step, several floor areas.** Step 03 gives "475 m² for homes" (single building), "566 m²" (rows), and "What
    371 m² (then 355 m²) of home floor holds" in Mixes that may work; the site plan says 561 m², the site 565.6 m². The
    mixes table also suggests 5 households to a group of 6.
11. **Asked six, given five.** A single building with six homes typed gave five, the two-bedroom count "of 2 that
    fit". Nothing said the group's mix had been cut.
12. **Drawings behind the numbers.** FIG 02's section dimensions 9.1 m (the envelope), not the 6.5 m rows; the form's
    note says "2.4 m apart" where the checks say 5.80 m.
13. **A and B cannot be set side by side.** After run B there was no compare control in view. Choosing between two
    schemes is the group meeting's whole job.
14. **The run changes the layout under them.** After a run the address bar reads `mode=architect`, and the tab strip
    differs from run to run (A: Summary, Co-op funding, Site plan, Homes and drawings, Every part; B: the same with
    Area schedule and Ledger in place of Every part).

### P3: smaller

15. **Phone.** The top bar takes four rows (about a quarter of the screen); the memo starts 3,600 px down; the R1-1
    table runs 3 px past the edge.
16. "Dwelling units 6 (1 × 1-bed, 5 × 2-bed, 1 x common room)": a common room in the dwelling-unit count, with an x.
17. The homes board says "The stairs, the lift and the hall stay where they are" over rowhouses that have none.
18. FIG 06: "Allowed outright: no · No rezoning path stated", while the memo tests a rezoning to R1-1.
19. Step 02 still asks a co-op about Community Vision areas and the Downtown Eastside Plan (the 5 Dec finding, still
    partly open), from a list of 51 districts.
20. Rowhouses put every home on stairs, H3's one-bedroom on three levels, with no word about access. Run B (flats under
    two-level homes) gave H3 a home at grade, but the group found it by accident.

## What they hope to see

- **A common house that is part of the building** (all six). Offer a home given up for a common house, or a common
  house in the gap between the rows, and count it in the floor area. Whether shared amenity space is excluded from FSR
  under R1-1 is not modelled; the architect would ask the City.
- **Cost by home, then by month** (H1, H4, H5). Split by floor area with the shared spaces spread, then a monthly charge
  at a down payment and a rate the group types, set against 30% of a household's income, the Build Canada Homes test.
- **The legal form compared** (H5). Strata, an equity co-op and a non-equity co-op: what each household puts in at the
  start, what a lender will finance, who can sell.
- **Each household's own brief** (H3, H6). Bedrooms, needs a home at grade, budget: the tool says whether the mix and
  the form hold everyone, and which home is whose.
- **The courtyard drawn as a garden** (H2, H1). The 5.8 m gap measured as shared open space, with the trees Schedule C
  asks for. The architect added: the multiplex needs vehicle access from a lane, and there is none, so a parking
  relaxation is the group's question for the City.
- **Land from a member** (H1). In real groups a household often brings its house or lot: count it as that household's
  equity, not a price.
- **A and B for the meeting** (the architect). Both schemes on one page, homes, money each and open items, printable.
- **One project for six households** (H6). A link each household opens, with notes from each household. The "Send"
  button and "Your name" assume one person.
- **When the money is needed** (H4). What each household pays before construction (the lawyer, the surveyor, the
  architect), in order.

## The screens (UX/UI)

- **The words are plain and cited.** The group read clauses without help. The exceptions are the borrowed roles
  ("manager", "developer"), "strata or mixed tenure" and "conditional use".
- **Step 03 is too long, and the group's own part is last.** The form, the layout, the count, the ground floor, the
  stair, the homes table, nine checks, notes, then households, shared spaces and mixes. The households part is what
  the group came for. It should lead, or have its own step.
- **Two answers to one question.** The mixes table proposes five households beside a building of six; the board
  shows three homes beside a memo of six. When two parts disagree, the group stops trusting both.
- **The chips work.** "Rowhouses up to 6", "The tool's pick up to 6", "CMHC catalogue 0 fit": the counts on the chips
  answered "can we?" before anyone pressed.
- **Feedback is quiet where it matters.** A mix cut, a mix wiped and an assembly missing its first lot all happened with
  no message. Each needs one line where it happened.
- **The homes board's labels** are sized for big blocks; on 4.8 m rows they run into each other.
- **On a phone** the memo should come first after a run, and the top bar fold into one row.

## What to fix first (the group's order)

1. Give the shared spaces a place: one source for the common room (ground-floor use or the list), drawn, counted, and
   listed once (1, 16).
2. Make the homes board draw the R1-1 form's buildings and homes, or hide it where it cannot (2, 17).
3. Settle the rowhouse sizes under a hand mix: walls that move and are drawn, or equal homes (3).
4. A co-op tenure, and a cost split by floor with a monthly figure (4, 5).
5. Keep the mix across layout changes or say it was cleared; say when a typed mix is cut (7, 11).
6. Keep Households and shared spaces in the inputs after a run on R1-1 (8).
7. Address the group, not a manager or developer, in the cohousing role's open items (9).
8. The assembly's first lot stays chosen when neighbours are added (6).

## What was fixed

**Fix 1, the shared spaces (8 Dec 2026, Kai's choice; defects 1 and 16, and 8 with it).** The form's shared rooms are
now the one place for the group's list. With the collective space on the ground floor, step 03 asks how many shared
rooms (1 to 3; with rowhouses, common houses from the ground to the roof), each with the most homes it leaves. The list
goes into them in its own order; the plans draw each space by name in its room and the rest of the room as "Shared, not
yet given a use". The other buildings no longer carry a copy, so a space with no room is listed once, under its own open
item ("Shared spaces with no room"), not under the homes. The dwelling count lists dwellings only; a "Not dwellings" row
gives the shared rooms' floor. The households list gives each space's room or says it has none, with a button to give
the ground floor or one more room. Households and shared spaces stay in the inputs after a run (8).
On a lot like the group's (side by side): one common room of 94 m² holds the usual list for six households (86 m²) and
six homes. With rowhouses a common house leaves five homes, but each of its floors is about 31 m², so the 40 m² common
room fits in none of them; the page and the open item say so. The details are in CLAUDE.md, "The shared spaces have a
place". Checked in the browser on a standard 10 m R1-1 lot. That check found and fixed three more things: the Room
column crowded the list, the form's sentence called a shared room a flat, and two shared rooms offered four one-bedrooms
that miss the family-unit minimum (the tool now offers the most homes that meet it: one room 3 homes, two rooms 2).

**Fixes 2 to 8 (8 Dec 2026, Kai: "fix the remaining on the list").** Fix 6 came with fix 1. CLAUDE.md, "The rest of the
cohousing walk-through's list", has the details.

| Fix | Defects | What changed | Not done |
|---|---|---|---|
| 2, the homes board | 2, 17 | The board draws every building the R1-1 form lays out, one at a time, with a building picker ("Building A (side 1) · 3 of 3") and a dot on one with something to fix. "Use these plans" writes each edited building into the option. A home over several floors counts its floors right, its labels fit the block, and rowhouses no longer read "the stairs, the lift and the hall stay where they are". | On a row where one home fills each floor there is nothing to move; the board shows it as it is. |
| 3, rowhouse sizes | 3 | Under a typed mix no home is drawn narrower than 4.5 m: the walls move, each home keeps at least that width and the rest goes by size. Step 03 gives each home's width. | |
| 4, a co-op and the cost by home | 4, 5 | A co-op is a legal form beside the tenure (not decided, non-equity co-op, equity co-op, strata), asked at 02 under the tenure picks. For a group the "other" pick reads "A co-op or a strata (any other tenure)". The form changes the words and the open item, not the schedule's count, and a non-equity co-op asks the City whether it counts as rental. The cost is split by the floor each home carries, as the plans draw it, plus an equal share of the rest. Each kind of home gets its share, a month at a down payment, a rate and years the group can type (blank: 20%, the screen's five-year rate, 25 years), and the income that month is 30% of. This shows in the money answer, the front sheet, the memo's text and the group's card. | Property tax, insurance and running costs are not in the month. The legal forms are not compared side by side. A form that draws equal homes gives equal shares. |
| 5, the hand mix | 7, 11 | A typed mix is kept through a change of form, layout, ground floor or stair. Where the new form cannot hold it, a line under the homes says what was asked and what was laid out, and that the typed mix is kept. A count of homes above what the buildings lay out is said the same way. | |
| 7, the group addressed | 9 | In a cohousing project, open items addressed to a manager, a developer, an owner or a proponent are addressed to the group, and "the manager" in an action reads "the group". Who resolves what has a lane for the group. The architect, the City and the funders keep theirs. | |
| 8, the assembly's first lot | 6 | After an address, its lot is the first chosen on the map. A neighbour pressed while the found parcel is shown is added to it, and the sheet shows "2 lots · Read these 2 lots as one site". | |

Checked in the browser as a cohousing planner on two adjoining R1-1 inside lots (747 m² together; the run folders were
deleted after). The address's lot and a neighbour read as one site. At 02 the non-equity co-op is kept, and the title
block's tenure reads "a housing co-operative, non-equity, counted as any other tenure". At 03 a typed mix of 2, 3 and 1
stayed through side by side. With rowhouses it read "does not fit these buildings: they lay out 2 homes", and back to
the tool's pick the six homes returned. After a run the money table gave $812,218 a household and $4,231 a month. A
4.5% rate typed at 04 made it $3,596. The open items named the group, and the homes board drew both buildings, 6 of 6.
The check found one more thing, fixed then: the co-op check's own "The group:" was read as an unaddressed action and
came out "Group: The group: …". It also showed the group's card rounding the month to $4,000; it now rounds to $10.
`tests/test_cohousing_fixes.py`, 14 tests.

## Method notes

- One session played the six households and the architect, walking the tool in the app's browser at 1024 × 768 and at
  375 × 812. Answers were entered through the page's own controls, by click or by script.
- Nothing private is named: the lots are described by zoning and size. The two runs (A and B) were moved out of
  `outputs/`.
- The rowhouse choice and the FSR narrowing seen here are uncommitted work in the same tree.
