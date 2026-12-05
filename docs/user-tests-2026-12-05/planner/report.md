# First Read, city planner session (simulated), 5 Dec 2026

**This is an AI role-play, not a user test with a real person.** One model played both a senior independent UX/UI designer running a think-aloud session and the participant: a City of Vancouver area planner who knows the Zoning and Development By-law and the district schedules, wants to test "what if these lots were rezoned to X" near a SkyTrain station, needs something to show colleagues or a public meeting, and distrusts numbers whose assumptions are hidden. Nothing here is a real planner's words or opinion. **Area:** six adjoining R1-1 lots (about 290 to 390 m² each, 2,039 m² together) on the west side of Atlin St between E 28th and E 29th Ave, about a block from 29th Avenue Station. **Inputs:** home page address box "29th Avenue Station" with "City planner"; the planner's Find box; districts tested RM-8A (homes to own or sell) and RR-3A (secured market rental); the planner's own envelope at 60 m on 45% of the lot as a stand-in for a station-area tower; rules as of 2026-12-05. **Widths:** the pane's desktop size (1179 × 1249 CSS px) and a 1366 × 768 laptop. About 55 browser actions. No rules run was made: the planner's view never asks for one. Two scenarios were kept in the browser during the session and let go at the end; nothing was saved, issued, signed or downloaded. Source read: `ffm/ui/roles.js`, `ffm/ui/planner.js`, `ffm/ui/planner-scenarios.js`, `ffm/area.py`, `ffm/ui/who-block.html`, `PRODUCT.md`. Test caveat: the browser's stored role (`ffm.role`) read "cohousing" during the session, set by a parallel session; this tab took its role from the link and showed no effect of it.

## The walk

1. **Home page, the planner's door.** Expected: a door that says this works for planners. Saw the City planner card with a fold labelled "Not covered yet", which holds the role's limits, ending "Saving and comparing scenarios isn't built yet."
2. **Address box: "29th Avenue Station" with "I'm a City planner", Read this lot.** Expected the map at the station. The tool opened as a city planner, but the map showed the demo block by Kingsway and E 17th to 20th Ave. The status line said "Found 29th Avenue, …, Renfrew-Collingwood, Vancouver: R1-1, 22,865.7 m². Check the parcel on the map, then use it." No such parcel was on the map, there was nothing to "use", and the planner's Find box was empty.
3. **Typed the station again in the planner's own Find box.** The map moved to the station, which worked. It also chose a lot: "1 lot chosen", listed as "A lot · R1-1 · 22,865.7 m²". On the map it is the long strip that follows the SkyTrain line through the station, not a lot anyone would rezone.
4. **Removed it and hovered lots on Atlin St.** Each tooltip gave the district, the area, "as zoned: 5 homes, 3 storeys, FSR 1" and "stands today: about 112 m² of floor". The participant found this useful straight away.
5. **Chose six lots by pressing them.** At the opening zoom the lots are a strip about 12 to 16 px tall: four presses gave two chosen lots. After zooming in one step, four more presses chose four more, six in all.
6. **Opened "What these figures are, and are not" before testing anything.** It held "The schedules, side by side" (R1-1 in force, with by-law consolidation dates) and "What they rest on". The participant thought this was the best part of the session, but stopped at the people figure: "2.1 people a home … as recalled from the 2021 Census, typed from recollection and to confirm."
7. **Tested RM-8A.** The table read Homes 25 → 31 (+6), People 52 → 65 (+13), Floor area 2,040 → 2,447 m², FSR 1.00 → 1.20, Homes a hectare 122.6 → 152. The sheet added "Read as one site for the new building … a consolidation is the City's to approve." That matched expectations.
8. **Axonometric.** It opened at full extent with the block a few pixels wide. It took about six zoom and pan presses to frame the lots, and the first drag went the wrong way. The envelope's label read "RM-8A · 9.9 m · 31 homes · 6 lots as one", where the schedule table said RM-8A height 11.5 m. Street names and a contour label ("92 m") were drawn far larger than the buildings.
9. **Pressed "Keep this scenario".** It worked: "Kept … Test another to set beside it", and a "Kept scenarios" table appeared. This contradicts the note in step 1.
10. **Set "Read for: Secured market rental", then tested RR-3A.** RM-8A read the same for rental, and the status line explained why rental might differ. RR-3A gave 25 → 63 homes (+38), 52 → 132 people, FSR 2.40, 4 storeys. The lot-by-lot table described the assembly as "as one site, 2,039 m², 32.1 m across".
11. **Looked for the Province's Transit-Oriented Area (TOA) designation.** This was the participant's real question this close to a station. It is not among the 43 districts on offer and not mentioned in the assumptions. As a stand-in, the participant used "Shape the envelope yourself" at 60 m on 45%, which gave 214 homes, FSR 8.10 and "1049.4" homes a hectare. The status line said "Your own figures, not a schedule's", but nothing said how far 60 m stands over RR-3A's 15.3 m. Kept it as a second scenario.
12. **Put the first kept scenario back on the drawing.** The status line said it was "back on the drawing, read again under the rules as of 2026-12-05", and the district and tenure were restored. That worked.
13. **1366 × 768.** The sheet was 384 px wide and the results table fitted. "Kept scenarios" started about 1,190 px down inside the sheet. Resizing reset the 3D view to full extent and re-read the whole area for about 10 s: "Reading…", the table greyed out and Keep was disabled.
14. **Panned and zoomed out to find the 200 m edge.** The lots that were read show as a coloured patch, and the hint said "(within 200 m of the centre; drag to read further out)". The six chosen lots stayed chosen off screen ("6 lots chosen: test a rezoning").
15. **Opened "I am a City planner".** The dialog says "Works today", followed by the same "isn't built yet" note. Closed it without changing role. Then let both kept scenarios go, one press each, with no undo.

## What is working

- **The assumptions sit next to the numbers** (sheet, "What these figures are, and are not"). It covers the schedules side by side by density, height, siting and uses, the by-law consolidation each figure comes from, and a plain list of what the figures rest on: "Capacity under the written rules, not a forecast", "Density is over the lots' own area", "every CD-1, is counted as not assessed, never as zero". This is what wins a sceptical planner over. Keep it, and open it by default for this role.
- **"Tested, not in force" is said every time.** The status line ("RM-8A on 6 lots: +6 homes and +13 people of capacity. Tested, not in force.") and the table's foot line both say it. A planner would not carry a figure into a meeting without that caveat, and here it is already attached.
- **As zoned, tested and change in one five-row table** (Homes, People, Floor area, FSR, Homes a hectare). It is the right shape and the right length for this person.
- **Adjoining lots are read as one site, and the sheet says so** ("As zoned, each stays a parcel of its own; a consolidation is the City's to approve."). It is correct in planning terms and it shows how the figure was reached.
- **Lot tooltips on hover** give the district, the area, what the lot takes as zoned and what stands on it today. A planner can scan a block without choosing anything.
- **The tenure switch and its explanation** ("Read again for that tenure: many schedules allow more for rental or social housing.").
- **The planner's own envelope** (height and footprint) for what no schedule offers, labelled "Your own figures, not a schedule's". It was the only way to approach a station-area tower.
- **Kept scenarios** compared side by side and put back on the drawing "read again under today's rules", with an honest "Kept in this browser only."
- **Chosen lots survive panning**, and the area that was read is visible as a patch on the map.

## What is not working

### P1: costs real time or trust

**F1. The home page's address does not reach the planner's map.**
- *Where:* home page address box and "I'm a City planner", then the tool on arrival.
- *Seen:* the link was `app.html?address=29th+Avenue+Station&role=planner`. The map opened on the demo block, which `planner.js` sets as `HOME` ("the demo case's block, 998 E 19th Ave"). The Find box was empty. The status line meanwhile said "Found 29th Avenue … R1-1, 22,865.7 m². Check the parcel on the map, then use it.", which is the manager's lookup with nothing to use.
- *Fix:* in the planner role, pass `address` into the planner's Find, centre the map there without choosing a lot (see F10), and keep the manager's lookup message out of this view.

**F2. A station-area test has no Transit-Oriented Area.**
- *Where:* "To the district" and "What they rest on".
- *Seen:* the 43 districts on offer are zoning schedules only. The assumptions never mention the TOA. The situation page lists the Province's layer as "the Province's small-scale minimum" only. `ffm/area.py` has no reference to transit, stations or the TOA (inferred from the source; the repository's rules do hold `bc.toa.minimum_density`). For lots about a block from 29th Avenue Station, the Province's minimum is the first figure a planner checks. The tool neither reads it nor says that it doesn't.
- *Fix:* add "Transit-Oriented Area tier (Province)" as a test, read from the station distance the lookup already computes (`toa_from_stations`). Until then, add "The Province's transit-oriented minimums are not read" to "What they rest on".

**F3. Nothing can be shown at a meeting.**
- *Where:* the sheet's only output.
- *Seen:* "Download the comparison" writes "a Markdown file" (the status text in `planner.js`; not pressed in this session). The axonometric, the table and the assumptions have no image, PDF or print view. `who-block.html` promises "Yours to keep: the area's figures lot by lot, and the envelopes in 3D."
- *Fix:* "Export this view": the axonometric as PNG or SVG with the as-zoned and tested table and a three-line assumptions caption (rules date, "capacity, not a forecast", the people factor) on one page, plus a print stylesheet for the sheet.

**F4. The people figure is the one the public asks about, and it is unverified.**
- *Where:* People row; "What they rest on".
- *Seen:* "People are homes times 2.1 people a home: the City of Vancouver's average household size as recalled from the 2021 Census, typed from recollection and to confirm". The table still prints exact counts ("+13", "+397", and 449 people for the own envelope). The factor appears only inside the fold, not on the row.
- *Fix:* cite the Census table that gives the figure (one source, dated), print the factor on the row ("People, at 2.1 a home"), round people to the nearest 5 or 10, and if possible use household sizes by home size or type.

### P2: friction that matters

**F5. The tool says saving and comparing is not built, but it works.**
- *Where:* home page planner card, the role dialog, `who-block.html`.
- *Seen:* all three say saving and comparing is not built: "Saving and comparing scenarios isn't built yet." (home card and role dialog) and "scenarios can't be saved yet" (the situation page). The sheet offers "Keep this scenario", "Kept scenarios" and "Download the comparison". A planner who believes the note won't look for the feature.
- *Fix:* update `ROLES.planner.note` and the situation page: "Scenarios are kept in this browser only; there is no shared link yet."

**F6. "Not covered yet" reads as the role's status.**
- *Where:* home page, City planner card.
- *Seen:* the fold's label is "Not covered yet". The role dialog calls the same role "Works today".
- *Fix:* label the fold "What it doesn't do yet", or "Limits".

**F7. The drawing's height disagrees with the schedule.**
- *Where:* axonometric label against the schedules table.
- *Seen:* "RM-8A · 9.9 m · 31 homes · 6 lots as one" against "Height, m … 11.5" and "Storeys … 3" for RM-8A. The assumptions say the envelope is drawn "at the height its schedule allows". 9.9 m is probably 3 storeys × 3.3 m (inferred).
- *Fix:* draw and label the schedule's height, or label both ("3 storeys, 9.9 m; the schedule allows 11.5 m").

**F8. The assembly's frontage is its depth.**
- *Where:* "Lot by lot, in homes".
- *Seen:* the six lots along Atlin St are "as one site, 2,039 m², 32.1 m across". The assumption "A lot's frontage is taken as the shorter side of its equivalent rectangle" gives an assembly its depth as its frontage. RR-3A "sets some figures by frontage". Six lots of about 10 m frontage (inferred from about 320 m² over about 32 m) give roughly 60 m along the street.
- *Fix:* take an assembly's frontage from its street edge (`lookup.street_bearing` already does this for one lot), or say "32.1 m, the shorter side; not read from the street".

**F9. An envelope 4× the tested height gets no warning.**
- *Where:* own envelope on an assembly.
- *Seen:* "Your envelope, against RR-3A" at 60 m, where RR-3A's height is 15.3 m. No "taller than RR-3A allows" line appeared, though `planner.js` has one (`overHtml`); it may not cover assemblies (inferred).
- *Fix:* show the over line for assemblies too: "4× RR-3A's height, 3.4× its FSR".

**F10. Finding a station chooses the transit land as a lot.**
- *Where:* planner's Find box.
- *Seen:* "29th Avenue Station" chose "A lot · R1-1 · 22,865.7 m²", the strip along the line.
- *Fix:* when the search finds a place rather than a civic address, centre the map and choose nothing. Flag parcels far over the usual lot size, or with no address, before choosing them.

**F11. Choosing a block one lot at a time is fiddly.**
- *Where:* plan view, step 5.
- *Seen:* four presses gave two lots at the opening zoom. A second press silently unchooses a lot (inferred from the count).
- *Fix:* shift-drag to box-select, "choose this block face", and a status line on every toggle ("Unchose …").

**F12. The axonometric is hard to frame and to present.**
- *Where:* Axonometric.
- *Seen:* it opens at full extent with the block a few pixels wide, and a resize resets it. Street names and the "92 m" contour label are drawn larger than the buildings. The envelope label is small and blue on blue. The open sheet covers the right third of the view.
- *Fix:* open on the chosen lots ("Frame the chosen lots"), keep the view across a resize, size labels to the buildings, give the envelope label a light backing, and let the sheet collapse to a slim rail.

**F13. There is no route from the area to one site's full memo.**
- *Where:* the sheet.
- *Seen:* the situation page says "one lot's memo reads all six" layers, but the sheet has no link to it. `roles.js` carries the chosen lots to a working role (`offerLots`), but the role dialog does not say so. Not tried in this session.
- *Fix:* "Read this site in full under RR-3A" from the sheet, opening the assembled site with `tested_district` set.

### P3: polish

**F14.** The plan view shows the chosen lots in blue but no envelope or footprint for the test. Seeing the change takes a switch to 3D. *Fix:* draw the tested footprint, dashed, in plan.

**F15.** After removing the only chosen lot, the status line still said "1 lot chosen. Choose a district to test on it." *Fix:* restate the status on every removal.

**F16.** Manager-flow wording in the planner's assumptions: "a single lot read at stop 02 may place fewer". *Fix:* "a single lot read in full may place fewer".

**F17.** "Rules as of 2026-12-05" is an ISO date where the rest of the tool writes dates in words, and "Homes a hectare 122.6" and "1049.4" show false precision. *Fix:* "5 December 2026"; whole numbers for homes a hectare.

**F18.** A kept scenario is let go with one press and no undo ("That scenario is no longer kept."). *Fix:* an Undo in the status line for a few seconds.

**F19.** For assistive technology, the map's region is named "The memo" (it read as `region "The memo"` in the accessibility tree). *Fix:* name it after the planner's section ("The city planner's drawing …", which `planner.js` already writes as the section's label).

**F20.** At 1366 × 768, "Kept scenarios" starts about 1,190 px down inside the sheet, and a window resize re-reads the whole area (about 10 s, table greyed out, Keep disabled). *Fix:* put Kept scenarios in a tab or fold at the head of the sheet, and redraw on resize without re-reading.

## What could be added

- **Transit-Oriented Area tiers and station rings** (200, 400 and 800 m drawn on the map, and the TOA as a test). This is the planner's first question near a station. *Medium.*
- **A one-page export or print** of the 3D view, the table and the assumptions, for a staff report or an open-house board. *Medium.*
- **A link that opens the same lots and test** for a colleague, since kept scenarios live in one browser. *Small to medium.*
- **Homes standing today, not only floor area** ("roughly 1,270 m² of floor in 6 buildings"), so the change reads today → as zoned → tested, including how many existing homes would be replaced. A planner is asked about displacement first. *Medium* (needs a data source).
- **A richer comparison of kept scenarios:** floor area, storeys, height and homes a hectare beside homes, people and FSR, and two scenarios in 3D side by side. *Medium.*
- **Names on the district list** ("RM-8A, townhouses", "RR-3A, rental, 4 storeys"), for colleagues who don't know every code. *Small.*
- **Shadows on the area view.** Neighbours ask about shadows at a public meeting, and the block editor already has an equinox shadow function. *Medium.*
- **Selecting by area:** a drawn boundary or a "whole block face" pick, and reading an area wider than 200 m for a station-area plan. *Large.*
- **People by home size,** and a rough count of school-age children, with sources. *Small to medium.*

## Top three

1. **Read the Transit-Oriented Area around stations.** Add the TOA tier as a test and draw the station rings. Until then, say plainly in "What they rest on" that the TOA is not read. (F2)
2. **Make the result something to show.** One export or print page with the 3D view, the as-zoned and tested table and a short assumptions caption, plus a shareable link to the scenario. (F3; it also makes F5's note true in the other direction)
3. **Close the trust leaks in the figures.** Cite and round the people factor and show it on the row (F4). Make the drawn height match the schedule (F7). Read an assembly's frontage from the street (F8). Warn when the planner's envelope runs past the tested district (F9). Alongside these, carry the home page's address into the planner's map (F1): it is small and it fixes the first screen.

Findings by severity: P0 0, P1 4, P2 9, P3 7 (20 in all).
