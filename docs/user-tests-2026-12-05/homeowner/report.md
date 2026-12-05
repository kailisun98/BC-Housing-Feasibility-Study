# First Read: the homeowner's flow, a simulated think-aloud session (5 Dec 2026)

**This is an AI role-play.** One model played both a senior independent UX/UI designer running the session and the participant. Nothing here is a real person's words or opinion, and the participant's reactions are the model's guess at how such a person would react. The participant is a homeowner with a detached house on an ordinary Vancouver lot. They have heard multiplexes are now allowed and might build one for family or to rent. They have no design or planning background, don't know what FSR, setbacks or "R1-1" mean, are wary of jargon and of being sold to, and want plain answers to five questions: can I build more homes, how many, roughly how big, what stops me, and who do I call. The session used one real address, described here only as **a 10.1 × 33.5 m (337 m²) R1-1 lot in East Vancouver (Renfrew–Collingwood)**. The lookup found one existing building of about 79 m² on the ground, about 2 storeys, with a lane behind. Answers given: owned, private owner, "keep the house and divide it into homes", lane yes, 4 homes, ground-oriented. The rules were run once, which wrote one draft run folder under `outputs/`. Nothing was saved, issued or downloaded, and no repository file was edited. Widths looked at: a laptop viewport (about 1180 px wide) for the whole flow, and 375 × 812 (phone) for the address card, the site questions, the option card and the memo. The session took about 70 browser actions.

---

## 1. The walk

1. **Home page (laptop).** *Expected:* somewhere to type an address, something about houses. *Seen:* "What can this lot take?" with an address box and an "I'm a…" picker. The hero drawing is a 15-storey, 163-home scheme ("As referred to public hearing, 2021 · 15 storeys · 51.0 m · 163 homes, 80 shelter beds"). The worked example lower down is a church lot with six storeys of social housing. The participant took the "Homeowner" door's "How a homeowner uses it" link.
2. **Situation page (`who-house.html`).** *Expected:* "is this for me?" *Seen:* the headline "A house you'd like to divide into homes", and "a few homes where there is one, or the house kept and divided". The example ("What you get back") is "a six-storey scheme on a church lot". Only at the bottom: "Converting the house you have, or adding a laneway house, isn't read yet". The participant took the headline at its word and set out to divide the house.
3. **Tool, stop 01: the address.** *Expected:* type the address, see my lot. *Seen:* the lookup ran in a few seconds and returned "Is this the parcel?" with a map outline, "DISTRICT R1-1 · schedule in the rules" and "LOT 337.4 m² · 10.1 × 33.5 m". The participant recognised the lot from the outline but not "R1-1" or square metres. Pressed "Use this site".
4. **Stop 01: what the open data could not tell.** *Expected:* a couple of questions about my house. *Seen:* one card with a map and "ON THE LOT TODAY One building, about 79 m² … about 2 storeys". Then "Add an adjoining lot", a "Zoning the run reads" list of about 40 "Test a rezoning to …" districts (including C-2 and M-1), and ten questions. These include "Inside a former Community Vision area? Decides whether the social housing rezoning policy, and its staff benchmark, applies", "Who owns the land? A church, society or government owner lets the money count the land at a nominal value" (default "Not sure"), and "Inside an area plan … Downtown Eastside". The participant answered owner = Private, lane = "Use it" (the tool had found the lane), and "What do you want to do with the house?" = "Keep the house and divide it into homes". That last answer quietly set "Do the buildings on the lot stay?" to Yes. Community Vision and transit area were left at "Not sure" because the participant couldn't answer them.
5. **Stop 02: what could go on your lot.** *Expected:* "how many homes, how big". *Seen:* a good plain sentence: "the zoning allows, with no rezoning, a building of up to 3 storeys and 337 m² of floor, about 4 homes …" and "At least 4 homes on a lot of 337 m², by the Province's small-scale housing rule." Then "What kind of building?" defaulting to "Not said (an apartment building)", with "A tower: a podium and a tower plate over it" as an option. Pressing the suggested "Ground-oriented … Use it" **dropped HOMES from 4 to 3**, and a red banner appeared: "Something went wrong: ResizeObserver loop completed with undelivered notifications.. Reload the page…". The participant typed 4 homes back. The card answered "about 84 m² a home, corridors and cores included", and the status line read "Homes: 4, yours (2 studios, 0 one-bed, 1 two-bed, 1 three-bed+). The rent tiers and the accessible units follow them". Opening "the mix" showed percentages (Studio 20 %, 1-bed 40 %…) "sized at the BC Housing minimum net areas". "Questions the memo carries" asked about BC Builds, social housing tenure, the Community Housing Fund's site control, the operator and a 60-year lease. It also said "4 homes need about 389 m²; the outright FSR allows 337 m² … Manager: fewer homes, smaller ones, or a path to more floor area (a rezoning)."
6. **Stop 03: check it, then run.** *Expected:* a button. *Seen:* "Outright · 3 storeys · 4 homes (4 figures of the manager's) … other · 7 option answers not sure · 4 site answers not sure". Under THE MONEY: "Not worked out for an owner yet … A builder or a quantity surveyor prices a house; the memo does not guess." The participant relaxed at that line. Pressed "Run the rules". The run took about half a second.
7. **The memo, Answers tab.** *Expected:* "yes/no, how many, what next". *Seen:* first a header block (Option, Proponent "not named · private", Revision "Draft 13:01 · not issued; issuing makes it R1", Mix "2 studio, 1 2-bed, 1 3-bed+", Rent tiers "not split", Tenure "other · 60-year agreement", Plate). Then the **IN PLAIN WORDS** box: "You said you want to keep the house and divide it into homes. What was tested: 4 homes on 3 storeys, 9.9 m tall …", "A permit is still needed, and only the City approves one", and six open items, each with "Ask: …". "Converting the house: the building by-law is not read" was one of them. Further down, answer 1 says "Not outright: within what the Director of Planning may allow", but the same card ends "Allowed outright; no rezoning is needed". Answer 3 counts "Seven open items".
8. **Drawings tab.** *Expected:* my house and the new homes. *Seen:* a north-up plan of the lot with a blue rectangle and the yards. The caption says "the building now on the lot left out", so the house the participant said they would keep isn't drawn.
9. **Download.** (Not pressed.) Two sets of buttons: "Download PDF / Print / More formats" at the top, and "Download the summary" / "Get the file for an architect" under the plain words. From the source (`ffm/ui/memo/plain.js`): the summary is a one-page HTML file holding the plain sentences, the plan, the open items with "Ask: …", and a note on what the tool is. "Get the file for an architect" downloads the package file (`downloadPackage`). The page doesn't say what that file is or how an architect opens it.
10. **Phone (375 × 812).** The address card, the site questions and the option card stack cleanly. Yes / No / Not sure are large targets, and Continue sticks to the foot. On the memo, the first screen is the metadata header. The plain words start after one scroll.

---

## 2. What is working

- **Parcel confirmation with a map** (stop 01, "Is this the parcel?"). The homeowner sees their own lot outlined before anything else happens. That builds trust and catches a wrong lookup early.
- **Facts read for you, with their source** (stop 01). "One building, about 79 m² on the ground · 23% of the lot · about 2 storeys · from the building footprints on file, to confirm". The lane behind was found, with a one-press "Use it". The participant didn't have to know these things.
- **"Not sure is a fine answer"** (stop 01 and 02). It takes the exam feeling out of the questions, and the memo turns each "not sure" into a named person to ask.
- **The intent question's candid help** (stop 01, "What do you want to do with the house?"): "the rules here hold nothing on laneway houses or on what converting a house takes: the memo says so and names who to ask." It is honest, and the memo follows through (see below).
- **"WHAT YOUR LOT TAKES" at stop 02.** One sentence with storeys, floor area and about 4 homes, plus "A starting point from the written rules, not a permission." This is the closest the input steps come to what a homeowner wants.
- **Live per-home size** (stop 02, after typing homes): "about 84 m² a home". This answers "roughly how big" directly.
- **Money honesty** (stop 03): "Not worked out for an owner yet … the memo does not guess." For someone afraid of being sold to, this is the most reassuring line in the tool.
- **The IN PLAIN WORDS box** (memo, Answers). It echoes what the participant said they wanted, says what was tested, says "A permit is still needed, and only the City approves one", and lists open items as "Needs an approval" / "Ask someone" with **Ask:** and a named office or trade. "Converting the house … Ask: an architect or a building code consultant; then the City of Vancouver's building review staff" answers "who do I call".
- **Disclaimer in plain terms** (memo): "A first read by an independent student tool, not the City's and not advice." It is clear and not hidden.
- **Plain status words** for the homeowner role ("Needs an approval", "Ask someone") in place of pass/conditional pills.
- **Phone layout of the input cards.** The cards stack in one column, the targets are comfortable, and Continue stays at the foot.

---

## 3. What is not working

### P1: costs real time or trust

**F1 · P1 · Non-profit and funder questions shown to a homeowner with no public funding.**
*Where:* stop 01 question table; stop 02 "Questions the memo carries"; the memo header; answer 3's foot.
*Seen:* at 01: "Inside a former Community Vision area? Decides whether the social housing rezoning policy, and its staff benchmark, applies"; "Who owns the land? A church, society or government owner lets the money count the land at a nominal value" (default "Not sure", so the lot summary reads "OWNER not sure"); "Inside an area plan … Downtown Eastside"; "Social housing by a non-profit (as before)". At 02: "Teamed with a developer or builder? BC Builds asks a non-profit…", "Tenure: Social housing pays no development cost levies…", "Site control: The Community Housing Fund's readiness bar…", "Who will operate the homes? A funder asks…", "How will the land under the homes be held? The Community Housing Fund needs ownership, or a lease of 60 years…". In the memo: "TENURE other · 60‑year agreement", and "Also uncertain …: E1 BC Builds: eligibility and below-market requirement". `roles.js` gives the homeowner `no_funders: true` and `depth` "plain" throughout, but these rows still render.
*Why it hurts:* the participant read it as "this is a developer's tool and I'm in the wrong place". It also inflates the "not sure" counts ("7 option answers not sure").
*Fix:* when the role has `no_funders`, drop every ask whose only readers are layer E or the social-housing rezoning policy (Community Vision, DTES plan, developer partner, tenure, site control, operator, land tenure). Default the owner to Private, and show it as "You (private owner)". Hide the Rent tiers and Tenure cells in the memo header, and leave layer E out of answer 3's "also uncertain" line.

**F2 · P1 · The number of homes contradicts itself, and the tool suggests a rezoning.**
*Where:* stop 02, figure block and "Questions the memo carries".
*Seen:* "about 4 homes" and "At least 4 homes on a lot of 337 m², by the Province's small-scale housing rule". Choosing the suggested ground-oriented type changed the suggestion to "Outright · 3 storeys · 3 homes". After 4 was typed back: "4 homes need about 389 m²; the outright FSR allows 337 m² … Manager: fewer homes, smaller ones, or a path to more floor area (a rezoning)". The 389 m² comes (by inference) from the default mix's two studios and two larger homes at BC Housing minimum areas plus allowances.
*Why it hurts:* "how many homes" is the participant's first question, and the tool gives three answers (4, 3, "4 don't fit"). It then points a homeowner at a rezoning, a route they can't realistically take.
*Fix:* for a homeowner, read the homes against the zoning's own unit count and floor area, not BC Housing minimums. If 4 homes are allowed on the lot, say so once and size them from the floor area (337 ÷ 4 ≈ 84 m², which the card already computes). Never suggest a rezoning in this role. Say "smaller homes, or fewer" instead.

**F3 · P1 · "Is it allowed?" says both "Not outright" and "Allowed outright".**
*Where:* memo, answer 1.
*Seen:* the headline "Not outright: within what the Director of Planning may allow. No rezoning needed." and "Outright: No · the building is a conditional approval use". The same card also shows "Allowed today, no vote needed" and ends "Allowed outright; no rezoning is needed". The option is named "Outright · 3 storeys · 4 homes", and the plain box says "This is within the zoning limits read here if the conditions listed below are met."
*Why it hurts:* "can I build it?" is the decisive answer, and the card contradicts itself in its own footer.
*Fix:* give one verdict in homeowner words, e.g. "Allowed with a development permit. The City's planners have some say over a multiplex here (a 'conditional' use); no rezoning is needed." Remove "Allowed outright" from the footer when the outright route reads No, and don't name the option "Outright" in that case.

**F4 · P1 · "Keep the house and divide it" is accepted, then ignored by the test and the drawings.**
*Where:* stop 01 intent question → stop 02 → memo plan.
*Seen:* after choosing "Keep the house and divide it into homes", stop 02 and the run tested a new building ("4 homes on 3 storeys, 9.9 m tall"). FIG 01 says "the building now on the lot left out". The open item "A building kept on the lot" tells the homeowner to "Draw the kept footprint and reduce the plate (the boundary editor, or a smaller site area)", which is a tool they don't have in this role. The memo does say "Have an architect or a code consultant look at the house itself before relying on the number of homes."
*Why it hurts:* a hurried reader takes "You said you want to keep the house … What was tested: 4 homes" to mean "my house can become 4 homes". The limit is stated only as one item among six.
*Fix:* when the intent is convert, laneway or both, say at stop 01, right under the answer: "First Read can't test dividing your house yet. It will test what the zoning allows if the lot were built new, so you can compare, and the summary will name who reads your house." Draw the existing footprint on the plan and the section. Replace the "boundary editor" instruction with "an architect draws your house's footprint" for this role.

**F5 · P1 · The way in promises what the tool doesn't test, and shows big buildings.**
*Where:* `who-house.html` headline; home page hero and worked example.
*Seen:* the headline "A house you'd like to divide into homes" and "or the house kept and divided", then at the foot "Converting the house you have … isn't read yet". The example is "a six-storey scheme on a church lot". The home hero is a 15-storey, 163-home scheme.
*Why it hurts:* it sets the expectation that led the participant to pick "divide the house" (F4), and the imagery says "developers' tool".
*Fix:* retitle the situation page to what is tested, e.g. "A house lot, and the multiplex it could hold". Move the "not covered yet" line up beside the headline, and show a house-lot example (a 3-storey, 4-home multiplex on a 33-ft lot) in place of the church lot.

**F6 · P1 · A browser warning shown as a red "Something went wrong" banner.**
*Where:* stop 02, right after choosing "Ground-oriented … Use it".
*Seen:* "Something went wrong: ResizeObserver loop completed with undelivered notifications.. Reload the page; saved sites, options and runs are files and are kept." Nothing was actually broken; the flow continued.
*Why it hurts:* to a non-technical, wary user this says the tool is unreliable at the moment they are setting their homes.
*Fix:* ignore "ResizeObserver loop" messages in the page's global error handler (inferred to be in `main.js`). They are benign browser notices.

**F7 · P1 · Jargon at the point of input, with the glossary only at the end of the memo.**
*Where:* stops 01–03.
*Seen:* "R1-1 · schedule in the rules", "FSR 1.00", rule refs "A3", "A4", "D3" under the figures, "plate box", "transit-oriented area … minimum height and density by tier", "small-scale multiplex minimums apply only on a serviced lot", "A lane behind can shorten the rear yard (RT-3 takes off the distance to its centre line)" on an R1-1 lot, "Director of Planning", "conditional approval use", "Part 9". The memo has "Words in this memo · 16 terms", folded at the very end.
*Why it hurts:* the participant (who doesn't know FSR, setbacks or R1-1) stalled on the first card and answered "Not sure" by reflex.
*Fix:* in the plain role, replace codes with words ("R1-1: the City's zone for most house lots", "FSR 1.0: you can build floor area equal to your lot's area"). Hide the A3/D3 refs. Put a one-line "what this means" under each term the first time it appears, and drop the RT-3 clause from an R1-1 lot's lane question.

### P2: friction

**F8 · P2 · Options a homeowner should never see.**
*Where:* stop 01 and 02.
*Seen:* "Zoning the run reads: Test a rezoning to C-2 … M-1 … RT-11" (about 40 entries); "More than one lot? Add an adjoining lot"; "What kind of building?" defaulting to "Not said (an apartment building)", with "A tower: a podium and a tower plate over it" offered on a 337 m² lot.
*Fix:* for the homeowner, hide the rezoning picker and lot assembly. Preselect "ground-oriented (a multiplex)" and say why, and offer only the house-scale types.

**F9 · P2 · Setting the homes is done in a non-profit's terms.**
*Where:* stop 02, "the mix" and the status line.
*Seen:* percentages ("Studio % 20, 1-bed % 40, 2-bed % 32, 3-bed+ % 8"), the presets "Family / Seniors singles / Balanced", "Homes sized at the BC Housing minimum net areas", and the status "2 studios … The rent tiers and the accessible units follow them".
*Why it hurts:* the participant thinks "a 3-bed for us, a 2-bed for my parents, two to rent", not percentages, and has no use for rent tiers.
*Fix:* for 1–8 homes, ask "How many homes, and how many bedrooms each?" as a short list of counts, and drop the rent-tier and accessible-unit wording.

**F10 · P2 · The memo opens on a metadata block before the plain words.**
*Where:* memo title block, laptop and phone.
*Seen:* Proponent, Rules as of, Revision ("Draft 13:01 · not issued; issuing makes it R1"), Storeys, Floor area, Homes, Mix, Rent tiers ("not split"), Tenure, Plate, then Download PDF. A "Send R1…" button sits in the top bar. On a 375 px phone this fills the whole first screen.
*Fix:* for the homeowner, lead with IN PLAIN WORDS. Fold the title block under "Details for an architect", and hide Send/issue.

**F11 · P2 · Other roles' names leak into the homeowner's screens.**
*Where:* stop 02, stop 03, memo.
*Seen:* "Manager: fewer homes…", "(4 figures of the manager's)", the "Development manager" lane heading in answer 3, owner column "Manager" for items B1/B2. The URL the tool writes after a run carries `mode=manager`, and opening it showed the tab title "First Read · for the development manager".
*Fix:* map role words through the active role ("you"). Don't let `mode=manager` override `role=homeowner` in the title.

**F12 · P2 · The route and status text promise money, funders, a board and issuing.**
*Where:* left route and status line.
*Seen:* "03 Run: The money in, then the rules"; "Then the memo: the four answers, the PDF, issuing."; before a run, the memo placeholder lists "Does it fit the funders?" and "Does the money work?" and ends "a PDF for the board". At 03 the status says "Enter the money only you know", although the card says money is not worked out for an owner. `roles.js` defines the homeowner's own five steps ("Enter your address … Download, and ask an architect"), but they appear only in the role dialog, which this entry route never shows.
*Fix:* render the role's `steps` as the route's labels, and drop the funder, money and board lines for the homeowner.

**F13 · P2 · Counts and figures disagree.**
*Where:* memo.
*Seen:* plain words "6 things are still open" against answer 3 "Seven open items". The lot is "337.4 m²" in the text but "Lot 335 m²" in FIG 01's caption.
*Fix:* count from one list, and say which item the plain box leaves out (probably the exits item). Print one lot area, or explain the two (parcel against recorded).

**F14 · P2 · Alarming rule title.**
*Where:* plain words item 3 and answer 1.
*Seen:* "Needs an approval: R1-1 uses: housing, shelters and clinics."
*Why it hurts:* a homeowner reads "shelters and clinics" as something proposed for their lot.
*Fix:* title it by what was tested: "A multiplex (up to 8 homes) needs the City's approval here".

**F15 · P2 · Metric only.**
*Where:* everywhere.
*Seen:* "337.4 m² · 10.1 × 33.5 m", "about 84 m² a home". Vancouver house lots and homes are talked about in feet and square feet (inference: the participant would think "33-by-110 lot", "900 sq ft").
*Fix:* show feet and square feet beside metres in the homeowner role (337 m² ≈ 3,630 sq ft; 84 m² ≈ 900 sq ft).

**F16 · P2 · The two download routes and the "file for an architect" are unexplained.**
*Where:* memo top ("Download PDF / Print / More formats") and plain box ("Download the summary" / "Get the file for an architect").
*Seen:* no line says what each gives. From the source, the summary is a one-page `.html` file, and the architect's file is the package.
*Fix:* one primary action under the plain words, "Save a one-page summary (PDF)". Add a sentence for the other: "A file your architect opens in First Read: it carries your lot and these answers."

### P3: polish

**F17 · P3 · Answer numbering skips.** The memo's answers read "1 IS IT ALLOWED?" then "3 WHAT IS STILL UNSURE" (2 and 4 hidden for this role). *Fix:* renumber the shown answers for the role.

**F18 · P3 · The stop-02 section is an abstract box.** "Section, schematic: proposed filled, outright dashed" is a small blue rectangle with no house, neighbours or people for scale. *Fix:* draw the existing house's outline and a neighbouring house at their recorded heights, as FIG 01 already does for context.

**F19 · P3 · "Questions the memo carries · 1 answered, 5 not sure"** stayed the same after several answers at 01, and it is unclear what it counts. *Fix:* count only this card's questions and say "of N".

**F20 · P3 · Revision "R1" beside zoning "R1-1."** "Draft 13:01 · not issued; issuing makes it R1" sits a line away from "zoned R1-1". *Fix:* hide revisions for the homeowner, or call it "Version 1".

**F21 · P3 · Machine-sounding sentence on a resumed option** (stop 02, seen at phone width after "Resume where you were"): "Outright · 3 storeys · 4 homes (4 figures of the manager's): its figures are its file's; change any of them here." *Fix:* "These are the figures you set last time; change any of them here."

---

## 4. What could be added

- **A four-line homeowner answer at the top of stop 02 and the memo**: homes (number), size each (m² and sq ft), storeys and height, and the one thing that most stands in the way. *Why:* it is exactly the participant's question list, and the data is already on the card. *Size:* small.
- **The existing house drawn, with "keep" against "replace" side by side**: the footprint already comes from the City's building footprints. *Why:* keeping the house is the most common homeowner starting point, and today it disappears. *Size:* medium.
- **Laneway house and conversion coverage** (the intents the tool already asks about). *Why:* that is what many homeowners mean by "more homes". *Size:* large.
- **Contact cards for "Ask:"**: the Development and Building Services Centre's web page and phone, the AIBC's find-an-architect directory, the ISA arborist directory, the City's multiplex info page. *Why:* "who do I call next" becomes a link, not a job title. *Size:* small.
- **A rough cost range for an owner-built multiplex, or links to the City's fee and levy pages**, cited and dated in the tool's own style. *Why:* cost is the homeowner's next question after "how many", and the tool currently stops honestly at "not worked out". *Size:* large (medium for links only).
- **Answer questions the data can answer**: the tool knows the nearest SkyTrain is about 923 m away. It could say "probably not in a transit-oriented area (those reach 800 m from a station); check the City's map", in place of a bare Yes / No / Not sure. *Why:* fewer reflex "not sure"s. *Size:* small.
- **What happens next, as a short timeline**: enquiry, architect, development permit, building permit, with the open items placed on it. *Why:* it shows what the "Ask:" items lead to. *Size:* medium.
- **Inline definitions** (tap a term: R1-1, FSR, setbacks, conditional use). *Why:* the glossary exists but sits at the end of the memo. *Size:* small.
- **Feet and square feet toggle.** *Why:* see F15. *Size:* small.
- **Owned against rented explained**: one sentence on what changes if the homes are secured rental (the card says only "the answer changes what the lot takes"). *Why:* family-plus-rental is this participant's plan. *Size:* small.
- **A homeowner worked example on the site** (a 4-home multiplex on a 33-ft lot) in place of the church case on the situation page. *Size:* small to medium.

---

## 5. Top three

1. **Take the non-profit and funder machinery out of the homeowner's route** (F1, F8, F11, F12). Render only the asks, fields and labels a private owner with no public funding needs. Default the owner to "you", and use the role's own five steps as the route. That single pass removes most of the jargon and the "wrong tool" feeling.
2. **Give one consistent answer on "allowed?" and "how many homes?"** (F2, F3, F9). Size the homes from the zoning's floor area and unit count, not BC Housing minimums. Ask for homes and bedrooms as counts, never suggest a rezoning in this role, and make answer 1 a single plain verdict ("allowed with a development permit; no rezoning").
3. **Be honest about "keep the house" before the run, and show the house** (F4, F5). Change the situation page's headline to what is tested. When convert or laneway is chosen, say at stop 01 what will be tested instead, and draw the existing house on the plan and section. (Quick win alongside: silence the ResizeObserver banner, F6.)

**Findings by severity:** P0: 0 · P1: 7 · P2: 9 · P3: 5 (21 in all).
