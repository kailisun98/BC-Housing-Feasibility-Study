# Eight households in Strathcona: a cohousing group's walk (9 Dec 2026)

An AI role-play, not a test with real people: never quote it as theirs or credit it. Kai asked for eight individuals
and families planning a cohousing project in Strathcona, on two lots they have secured in the middle of a block, with
a community room, to use the tool and say what is missing that would help them plan.

**The group, as played.** Eight households: two young families (one with three children), a single parent with a
teen, two retired couples (one of them needing a home without stairs), a couple who work from home, and two single
people. Some have equity from homes they are selling; two are renters with little saved. They want to own their homes,
eat together a few times a week in a room big enough for everyone, and keep a guest room and a workshop.

**The site.** Two adjoining mid-block RT-3 lots on a Strathcona street (the addresses stay out of the repository),
570 m² together, 15.3 × 37.3 m, a lane behind. A two-house lot under contract at about $3.2M in all (the group's figure).

**The browser.** The local server, the tool as a cohousing planner, the run deleted afterwards.

## What they did

1. **Found the lots.** The first address they typed was on a different block. The search took about 40 s, and pressing
   lots on the map meanwhile did nothing, with no word why. Once it finished, pressing the neighbour lot added it ("2 lots,
   570 m² together"), and "Read these 2 lots as one site" gave one site: RT-3, the lane, and the Downtown Eastside Plan
   said as a fact. They liked that last one: nobody had to know the plan.
2. **Zoning at 02.** RT-3 as zoned: 342 m² over 2 storeys (0.75 FSR at the Director's discretion), a 17.5 m rear yard.
   They read that as no room for eight homes and a common room. They tried R1-1 as a rezoning: 570 m² over 3 storeys.
   The (i) beside "How the group holds it" explained the three forms; its card was cut off by the guided panel's edge
   (fixed the same day, below). They chose strata.
3. **The houses.** "Keep one house, build new on the other lots" with "Which house stays?" drew the kept house and left
   a 3.8 m strip for the new building, 109 m². That settled it: both houses come down, and the common house goes in the
   new building.
4. **The building at 03.** A single building gave 5 homes plus a common room in place of a ground-floor flat. The
   courtyard gave 6 homes, the strata maximum on this lot: three one-bedrooms of 46 to 63 m² and two two-bedrooms in
   front, and one three-bedroom-and-den townhouse of 194 m² alone in the rear building. "Add the usual shared spaces"
   put the common room and kitchen and the guest room in the one 63 m² shared room, and found no room for the workshop
   and laundry. They found the eight-home cap only by trying other tenures: secured rental allows 8 here.
5. **Money at 04, and the memo.** With the land at $3.2M: about $6.9M in all, $756,000 for a one-bedroom up to $2.48M
   for the townhouse, $3,940 to $12,910 a month at 20% down over 25 years. Twelve open items, each naming who to ask.
   The homes board showed both buildings on the lot, with the lane, the neighbours, the street trees and the street.

## What the group says is missing, most needed first

1. **Start from us: eight households.** The count of homes is an output here, capped by the tenure. The group found by
   trial that strata stops at 6 and rental reaches 8. They want to say "we are eight households" first and be told
   which routes hold eight: the tenure (whether a co-op counts as rental for the unit count), the form, or a different
   rezoning. The tool says "Up to 6 here" but not what eight would take.
2. **Each household's own figures.** Each household wants to enter the home it needs (bedrooms, stairs or none), what
   it can put in, and what it can carry a month. Then they want to see which home fits whom, and who cannot afford
   which home. Today the tool has a cost share per home type and one down payment for all. The memo says "a group may
   split the shared part by home size instead" but gives no way to do it.
3. **The money over time, not only at the end.** When each household has to put money in: before the rezoning (survey,
   arborist, architect, application fees), at the permit, during construction. They also want the construction loan a
   group of owners can get, and what a lender asks of them. The memo leaves out the fees before construction and says so.
4. **What a strata group needs, and a fair comparison of the three forms.** They chose strata, yet the funding tab reads
   "Which co-op funding fits?" with Build Canada Homes "read for a housing co-operative", and the open item E3 asks for
   non-market housing charges (a defect, below). A strata group wants to know what selling homes to its own members
   before they are built asks of it. They also want to know who holds the common house, and what each form does to the
   home count and the financing. They want strata, equity co-op and non-equity co-op side by side for their eight
   households.
5. **Whether the rezoning is likely, and what RT-3 itself offers.** The memo tests R1-1 "as if Council had rezoned"
   and sends them to the rezoning centre. They want the policy a rezoning here would be judged under, the time and
   fees it takes, and what RT-3 allows without one, in the same table. That includes whether keeping a character
   house earns more floor or homes. The tool's keep-one-house reading counts the kept house against the new
   building only.
6. **A common house sized for the group.** They want a dining room that seats every household at once, a kitchen to cook
   for them, and a children's corner. The tool's starting list is 40 m² for the common room and kitchen, and one shared
   room of 63 m² takes only part of the list. They want a size suggested from the number of people, shown against what
   it costs each household, and whether it counts as floor area (the by-law's amenity exclusions are not modelled).
7. **Homes the group finds fair, and one without stairs.** The courtyard puts one 194 m² townhouse alone in the rear and
   46 m² flats in front. They want to choose what goes in each building before the run (the board moves homes only
   after it). They also want to mark a home as accessible or adaptable on the ground floor for the older couple.
8. **A timeline.** Months from now to moving in, through the rezoning, the development permit, the building permit and
   construction. Each gate should say what the group decides there and what it costs to reach.
9. **Planning as a group.** Eight households need to see the same scheme, comment on it, compare two options with each
   household's cost side by side, and record what they agreed. Today identity is a name in one browser, and sending
   goes to the City.
10. **The running costs.** Strata fees or housing charges, the common house's upkeep, property tax and insurance: the
    month leaves them out and says so, but the group decides on the whole month.

## Defects met on the way

- **The (i) card was cut off** by the guided panel's right edge (it hung from the icon). Fixed the same day: beside a
  field's label the card hangs from the field and spans it (`.arch-label-row .info-pop` in app.css).
- **The funding step ignored the legal form.** Strata was chosen at 02, but 04 and the Co-op funding tab read the co-op
  programs "for a housing co-operative" and E3's open item asked for non-market charges. Fixed the same day: for a
  strata no co-op program is read (`coop.for_a_strata`; not applicable, no reference, no open item), answer 2 reads
  "Not read for a strata" and says why, 04 is "Funding and cost" with the cost alone, the memo's part is named the same,
  and the option no longer names a housing co-operative as its proponent. A co-op form reads the programs as before.
- **The shared spaces table was cramped** in the guided panel: "m²" ran under "Remove" and the row scrolled sideways.
  Fixed the same day: the households' rows put the label over the value, and below 380 px each space is its name over
  its area and Remove, in the page's own case.
- **A press on the map did nothing while a lookup ran** (about 40 s here), with no word why. Fixed the same day: the
  press sets the lookup aside (its answer is dropped when it comes) and the lots pressed are chosen; the status line
  says so, and the lookup's own line says a press meanwhile is read instead.

## What worked for them

Picking the two lots on the map and reading them as one site; the area plan found, not asked; the three zonings in one
table (as zoned, proposed, this build); the eight-home answer once found; the cost and month per home; the open items
with who to ask and the enquiry sheet for the City; the homes board with the lot, the lane, the neighbours and the
street in one view.
