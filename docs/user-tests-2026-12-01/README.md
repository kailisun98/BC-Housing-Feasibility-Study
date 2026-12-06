# Three architects run the architect flow (1 Dec 2026)

Role-played by three AI agents on Opus, each given a persona and told to run the tool from the command line on real
inputs and read the page's source. **None of this is a practitioner's opinion, and none of it may be quoted or
credited as one.** It stands in for a walk-through until the session at Urban Arts Architecture on 4 Dec.

| | Persona | What they ran |
|---|---|---|
| A | A feasibility architect, a new site | 3207 Main St (C-2A, a 13.4 m corner lot): lookup, suggest, two runs, a package |
| B | An architect who receives a package and takes it to Revit | two adjoining private R1-1 lots assembled (addresses kept out of the repository), RM-4 tested, packaged; read the Revit script |
| C | A technical architect checking the checks | 998 E 19th Ave and 375 Glen Drive: the guidelines table, fire distances, yards, exits |

## What they found, ranked, and what was done the same day

**Fixed**

1. *Fire distances ignored what the lookup already knew* (A, C). A corner lot's flanking street read as a party wall at
   0 m, a lane the lookup had found read as a neighbour, and "no width is recorded" was printed beside a recorded
   width. `fire._runs_along` now reads a person's lot edges first, then the corner's other street and the lane the
   streets on file show ("from the streets on file", to confirm), and only then assumes a neighbour; the centre line
   is half a recorded street or lane width where the site has one. The definition now says what is measured: the
   shortest distance from the face to the line, never more than the right-angle distance.
2. *Outright read "no" and "yes, with conditions" two lines apart* (A). Where a building is within the Director's
   discretion, the memo's sentence now takes the routes' word: "Outright: no; by the Director's discretion: possible".
3. *The command line said the money counts every home; the memo and the pro-forma said the placed ones* (A, C). The
   note now reads the pro-forma and says which it counts.
4. *A tested run said "this site is zoned RM-4"* (B). The rules of the zoning in force now read "this run reads
   RM-4, tested in place of the zoning in force (R1-1)".
5. *The table hid what it did not test* (C). A district with no yard clause in the rules gets a "Yards" row,
   uncertain, with the option's own setbacks; a figure cited at second hand (RM-1's, from the referral report) is
   marked "cited at second hand, to confirm"; an approved rezoning adds a note that the table is the zoning before
   it; the clause is printed whole (cut at its first colon, a draft by-law's "draft" was lost).
6. *The table the architect is promised sat on the third tab* (A). In the Architect layout it now heads Answers.
7. *The suggester cut the homes to a plan that could not fill a narrow plate* (A: six homes on 1,892 m²). Where the
   first plans place under half of what the floor area holds, the floor area's count is kept and the plan is named as
   the architect's to lay out.
8. *A tested district's limit was labelled "Outright"* on the massing (B). It reads "RM-4, tested, not in force".
9. *"Windsor St" was refused as a front where the site knew "Windsor Street"* (C). Road names compare by their
   normalised form.
10. *The Revit model was not a place to start* (B). The script now makes a Level for each floor, removes an earlier
    run's masses before building, carries each block's floor, kind and label through the read-back, and addresses the
    read-back to whoever sent the package, as the next revision. Its docstring and the page's Revit panel say which
    of the two scripts does what. Run headless in Revit 2026: every stage ok, five levels made.

**Not fixed, with the reason**

- *The plan solver leaves spare floor and overlaps core and corridor* (A, B). **Fixed the same day, after Kai said
  to take it on.** The core now stands beside the corridor, so the blocks sum to the plates; a leftover too short for
  any home goes to the homes beside it; and a narrow, deep plate (A's 11.1 × 28.4 m) is laid out with its homes across
  the street end and the lane end and two exit stairs between them, 10 homes against 9, each on a window wall. What
  stays short on that plate is the mix: two one-bedrooms do not fit side by side on 11 m. The daylight check no
  longer takes a wall on a neighbour's lot line (no side yard) as a window wall.
- *FSR "within 6.9" while 1.6 m² over on 375 Glen Drive* (C): the comparison rounds to two places, a choice Kai made
  and documented; left for him.
- *Every exit check passes on figures entered from recollection* (C), and nothing on high buildings: left as it is
  until the exits rule is read from the code; the memo already says the figures are unverified.
- *Untested limits in a schedule the rules hold* (C). **Fixed the same day:** RM-4's maximum site frontage, a corner
  site's exterior side yard (RM-3, RM-3A, RM-4, RM-5) and the height the Director may vary to are now tested or shown
  in the table, each read again from the saved schedule. Other limits still sit in notes (building depth and width,
  dwelling units a hectare, yards that depend on the neighbour's district); `CLAUDE.md` lists them.
- *Turning the front forgets the old front street* (C): the turned lot's other sides are now "assumed" rather than
  read from a frame that no longer applies; naming the old front as a street on the new side is not built.
- *The diff shows no change to the option's own figures* (A), *the page drops a package's blocks when it opens one*
  (B), *Issue goes to "the development manager" whoever sent it* (B), *no true north or survey point in Revit* (B).
- *Lookup oddities to check by hand* (A, B): 4508 Fraser St as one 8,140 m² parcel; a frontage bearing that looks a
  quarter turn off on the assembled R1-1 lots.

## What they would keep

The lookup's refusals with their reasons and distances; the zoning block that says tested or in force everywhere;
block ids that tie a mass to its schedule row; C-2A's floor space ratio read with its conditions and clause; openings
left uncertain with a person named; an exits finding that says the fix in plain words.
