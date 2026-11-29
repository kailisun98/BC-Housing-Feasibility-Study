# The fourth simulated panel (26 Nov 2026): UX designers with a development manager and an architect

**These are AI role-plays, not people.** Two subagents (Opus) each played a senior UX designer facilitating a
think-aloud session, one with a development manager at a Vancouver non-profit housing society, one with a project
architect at a small Vancouver practice. Nothing here is a practitioner's words; never quote or credit it as one.
They ran beside a re-run of `/impeccable critique` of the whole tool (27/40, snapshot
`.impeccable/critique/2026-11-26T18-12-41Z__ffm-ui-index-html.md`, untracked), on the build after commit c6c5e21
(the memo in tabs, Issue on top, stop 02 laid out again) and the first critique's five fixes the same day.

Both sessions worked read-only in their own browser tab on the local server: no run, issue, signature, save or
download. The manager walked home page → 01 → 02 → 03 → the committed R2 and R1 → the board paper (rendered in the page)
→ the Issue form → a phone. The architect opened the issued R2 from a link, traced answers to clauses and the ledger,
read the drawings, worked the block editor (every change undone), compared R2 with R1 and the 27 Oct rules, read the
Revit hand-off, and looked at Expo's tower and Glen Drive's shelter.

## What the three agreed on, and what was fixed (26 Nov 2026)

| # | Finding (who found it) | What changed |
|---|---|---|
| 1 | The board paper spoke to the wrong reader: "For the development manager: …", "answer 2 lists …", dollars to the cent beside $M, a blank decision printed as grey prose (critique, manager) | `paper.js`: the board's money in $M (`dollars`), its next step in the board's voice (`boardNext`), "The answers", no "printed" twice, a ruled line "To be set by the board"; the rezoning row says Council has not decided where the policy only supports it |
| 2 | The decision was asked in two places, lost on reload, could not be changed, unstyled at night (critique, manager, detector) | `memo/front.js`: one two-line field in the ask, kept by option in this browser (`ffm.decisions`) and carried by the option; Change / Not now; the Board PDF prompt sends the manager to it ("Type it in the ask") or prints a blank line |
| 3 | "Mark issued" read as sending, and at 390 px its form ran off the screen with its primary unreachable; the primary was signal blue (manager, architect, critique, detector) | `issue.js`: "Issue to the architect…", the form opens on "First Read sends nothing. To send R2: Download PDF or Copy the link, and email it", the primary "Record R2 as issued" in Ink; below 760 px the name and Issue forms hang from the bar with 16 px gutters |
| 4 | Stop 02 dropped answers given on a saved option when a candidate was chosen, then warned of "edits never saved"; a native confirm() made choosing a saved option do nothing (manager) | `route-stage.js` keeps such answers in `guide.answers`; `guide.js` `onlyCarriedEdits` (against `state.optionAsSaved`, files.js) asks only where figures would be lost, and names them; the decision travels to a derived option; `confirmSwitch` asks on the page |
| 5 | The front street was preset to the side street with no reason, and it moves the homes by about a third (manager) | `siteOffer`: "Set by the lookup: Windsor St, the shorter street side, as a corner site's yards are read, although the address is on E 19th Ave … confirm it with the City. [Use E 19th Ave]" (Kai's 20 Nov corner rule is unchanged) |
| 6 | Every memo opened offered "Run again as of …", as if out of date (critique, manager, architect) | `runs.js` `rulesChangedBy` (from the fingerprint's versions); the title block says "no rule this memo read has changed by then" or how many have; the button names the date only then, dashed and muted otherwise |
| 7 | The tabs disagreed: Clauses said "a rezoning is required" on the approved R1, the editor called the benchmark a limit, Glen Drive read "Allowed outright. By rezoning: not yet confirmed" (critique, architect) | `clauses.js` (settled by the approved rezoning), `blocks.js` `oversWords` ("Past the staff benchmark, to be negotiated"), `answers.js` (outright yes needs no rezoning; outright rows read "Rezoned" under an approved rezoning), `engine.routes` (rezoning "not needed" where outright passes and the route is not rezoning); committed runs regenerated |
| 8 | References were not links: tracing A3 took three tabs (architect) | `refTagOf` is a link to the ledger row (`#rule-<id>`), which is marked for a moment on landing |
| 9 | Jumps and focus under the sticky bars; answer 4's 25-word verdict; "59 homes as entered"; Side by side without marks; money placeholders against their help; DS and OT in no legend; Sign live at 0 figures (detector, critique, manager, architect) | scroll margins on `.answers` and ledger rows, `scroll-padding-bottom` at the stage; the verdict and its sentence split; "59 homes placed by the first plans, of 88 entered"; `marked()` in Side by side with silent glyphs; "blank"; the plans' legend adds the kinds drawn (`layout.svg_plans`, "A space from the brief"); Sign aria-disabled with its reason said beside it |

## Not done: for Kai, or larger pieces

- **The money's homes (manager, P1).** The cost is the whole building's while the money counts the homes the first plans
  place (Kai's choice on 26 Nov). The session argued cost and revenue should describe the same building. Kai's call.
- **The Revit hand-off is local and one-way (architect, P1):** a downloadable package with relative paths, DXF/IFC, and
  reading a moved mass back.
- **One register of assumptions and placeholders (architect, P1)**, linked from every caption; and the RM-1 yards, which
  the rules do not hold, so every drawing on 998 stands on assumed setbacks (the schedule PDF is Kai's to save by hand).
- **One drawing set (architect, P2):** FIG 03's plans drawn street-down against every other sheet; the area schedule's
  gross per floor and net to gross; sheets that do not scale on wide screens; trees drawn differently on FIG 01 and 06.
- **The editor at 1366 to 1440 px (architect, P2):** a wide mode, legible labels and handles, a "Checking…" state, a dirty
  flag that knows an undo.
- **The first screen at 1366 × 768 (critique, P1):** a one-row title block, the run pickers in the Comparison tab.
- **Answer 2 with no intake open (manager, P2)** reads "Passes the screen" in green; the open items carry none of the
  manager's own work (the gap, the intake, the operator).
