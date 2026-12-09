# BCHFT: the BC Housing funding check

BCHFT is the internal name for the specialist tool: a funding-fit memo for BC non-profit housing. It asks for a site
and a building option, runs the zoning and the funders' tests, and writes a dated memo and a two-page PDF for a board.

It is First Read as it stood on 26 Nov 2026 (commit `c6c5e21`), before First Read was widened into a general tool for
several kinds of user. It has none of what came after: no "Who are you?" roles, planner, cohousing, homeowner flow,
package or Revit handoff, tested district or lot assembly. First Read links to it as a specialist case.

## It stands on its own

Everything it runs on is in this folder: the engine (`ffm/`), the rules (`rules/`), the sites and options, the
committed runs (`outputs/`) and the tests. Nothing here imports from the folder above, and nothing above imports from
here, so a change to one tool cannot break the other.

The rules are a copy, frozen as they were on 26 Nov 2026. To update a rule or change anything for this tool only, edit
the files in this folder and run this folder's tests. A rule changed in the general tool does not arrive here unless it
is copied in by hand.

## Commands

Run them from inside this folder (`cd bchft`):

```powershell
python -m unittest                  # this tool's own tests
python -m ffm ui                    # the local web UI at http://127.0.0.1:8766 (First Read's is 8765)
python -m ffm pages --out _site     # the static site
```

The Python package inside is still named `ffm`, as it was. That is why the commands must be run from this folder: from
the repository root, `ffm` is the general tool.

## How it is published

The repository's Pages workflow runs this folder's tests, then builds it into `bchft/` of First Read's site. The
published pages carry a link back to First Read. Where the site is closed by a passcode (`site-gate.json` at the
repository root), this tool is closed by the same one, and a visitor who has entered it is not asked again.

## What differs from commit c6c5e21

- Browser storage keys are `bchft.*` instead of `ffm.*`, because both tools are served from one address and would
  otherwise read each other's drafts and settings. The day or night choice and a person's own Claude key are shared.
- The local server's default port is 8766.
- `ffm/pages.py` adds the passcode gate and the link back to First Read.
- The tool's status strip ends with "Switch to the general tool" (5 Dec 2026), since First Read's non-profit choice
  lands here. Run on a machine it opens First Read's own local server (http://127.0.0.1:8765/app.html); the published
  build points it at First Read's tool beside this one (`../app.html`).
- `tests/test_bchft_apart.py` holds these.
- First Read's current design (8 Dec 2026), below.
- First Read's pre-application package, as the architect's own button (8 Dec 2026), below.

## The pre-application package, in the architect's layout (8 Dec 2026)

Kai asked that this tool's architect mode also have First Read's pre-application package for the City. Chosen: a
separate **Pre-application package** button beside Download PDF, shown in the architect's layout only. Download PDF
stays the memo; the board PDF, the short PDF, Print and the other layouts are unchanged.

- **The modules** are First Read's as committed in `a4623ac`: `ffm/ui/preapp.js` (the package: 11 × 17 landscape
  pages, the cover alone and the rest two to a spread on the screen; printed, every page its own 17 × 11 sheet, since
  9 Dec 2026: below), `preapp-flow.js` (the seven-step dialog asked before it is made:
  the office, the submission, the team, the lot today, the letter, the questions for staff, a check) and `office.js`
  (what the flow keeps, in this browser only, under `bchft.office` and `bchft.preapp.<site>[.<option>]`, never
  First Read's `ffm.*` keys). They load with `paper.js` on first use (`exportPreapp`), never from the first page load.
- **What First Read had and this tool did not.** `paperFit` (now exported from `figures/common.js`), `yardWords`
  (exported from `figures/cards.js`, reading massing's envelope; FIG 01's caption reads the same as before) and
  `rulesChangedBy` (in `runs.js`) were brought over. First Read's engine sends the district's limits with every run
  (`package.guidelines`); this engine does not, so `preapp-limits.js` reads the same table from the ledger in the
  page. No roles, no tested district (`preapp.js` sets `tested` false) and no lot assembly came across.
- **The CSS** of the button and the dialog is at the end of the "BCHFT's own" block in `app.css`.
- `tests/test_preapp.py`. Printed on 998 E 19th Ave as approved through the server's headless Edge (`python -m ffm ui`
  from a shell): a 17-page PDF, the 11 × 17 cover and 16 spreads at 34 × 11 in. No page's text or table runs off its
  sheet; the engine's code site plan, stacking and elevation sheets stop above their own notes, as First Read's do.
- **Printed on 11 × 17 sheets (9 Dec 2026, Kai: "when i print as PDF. it should publish as 11x17 sheets i can print
  out on paper", made in First Read, then "BCHFT too").** `@page` is 17 × 11 in and `@page cover` is gone: a browser's
  print dialog gives every sheet the first one's size, so the 17 × 11 cover had squeezed the 34 × 11 spreads to half
  their width there. Under `@media print` a spread is a 17 in block and every `.pg` breaks after itself; a blank that
  only fills the last spread is not printed. The blanks and colour fields before the dividers stay, so page n of the
  PDF is the page numbered n and the sheets printed double-sided, flipped on the short edge, face each other as the
  spreads do. Checked through headless Edge: every page 17 × 11 in; 998 E 19th Ave as approved 33 sheets, 375 Glen
  Drive as proposed 35, 1010 Expo Blvd's 12-storey what-if 34 (its filler blank left off). `tests/test_preapp.py`
  `PreappSheets`.

## First Read's design, one landing page (8 Dec 2026)

Kai asked for this tool's look to follow First Read's latest changes, with none of First Read's general functions:

- **The tool.** `ffm/ui/app.css` is First Read's stylesheet as committed on 8 Dec 2026, whole, followed by a block
  headed "BCHFT's own" with the 68 rules for what only this tool has (the mode switch and its thumb, the link to the
  general tool, the confidential band, the pre-development budget, the decisions card, the ledger's and the stack's
  column widths, the status glyphs, `#open-editor-btn` outside architect mode). `brand.css`, `site.css` and `site.js`
  are First Read's. No JavaScript or HTML of the tool changed.
- **The site is one page.** `ffm/ui/home.html` is First Read's case page turned into this tool's landing page: what
  the funding check does, the 998 E 19th Ave case (page one, one row, the revisions, the problem, two more sites), how
  it works (First Read's pipeline drawn with this tool's own 176 rules and 44 districts), and Open the tool. The
  navigation moves through the page; the published build adds "The general tool" back to First Read. `how.html`,
  `who.html`, `case.html` and `brand.html` were deleted, and `server.SITE_PAGES` is `("home.html",)`.
  `tests/test_one_page.py`.

## Three funder wishes, built 5 Dec 2026

Three things a funder asked for, built into this tool only (First Read, the root `ffm/`, `rules/`, `tests/` and the
docs are untouched):

**1. The funder's answer and the board's decision, against a revision.** A card on the memo, "Funder answers and the
board's decision" (`ffm/ui/decisions.js`, `wireDecisions`/`decisionsSection`), records what the manager is told —
never invented by the tool: a funder's answer (program, date, invited / declined / asked for more / would consider it
with conditions, what the officer said, who recorded it) or the board's decision (approved / approved with conditions
/ declined / deferred, conditions, date, who recorded it). `POST /api/runs/<site>/<folder>/decision` validates against
a fixed vocabulary (`server.FUNDER_ANSWERS`, `BOARD_DECISIONS`; no free text for the answer or decision itself) and
appends to `decisions.json` beside the run's `ledger.json` — `issues.json`'s twin, stored with the run, never guessed.
Recording rewrites `memo.md`/`memo.html` in place at once (the record is not an engine input, so nothing re-runs); the
title block carries the latest of each (`memo.funder_answer_words` / `board_decision_words` / `decisions_words`, the
page's twins in `memo/memo.js`), the memo's own section lists every one oldest-first (`memo.decisions_markdown`), both
print in the full PDF and the two-page board PDF (`paper.js` `decisionsPaper`), and the comparison between two
revisions gets a "Funder / board" row, on screen (`side-by-side.js`) and in the PDF (`decisionsCompareCell`). The web
(GitHub Pages) build shows recorded answers read-only, as it does issuing; recording needs the local server.
`tests/test_decisions.py`, 15 tests.

**2. A pre-development budget.** Beside the money answer, a "Pre-development budget" section
(`ffm/predev.py`, `ffm/ui/memo/predev.js`) costs closing each open item against a pre-development loan ceiling: one
row a role (surveyor, arborist, geotechnical, code consultant, cost consultant, lawyer, or whatever an open item's
`contact` names), each row showing which of this run's own open items it closes. Per memo the manager picks "Start
from placeholders" (declared, unsourced starting figures from `rules/f_predev.json`, each visibly tagged
`PLACEHOLDER` and kept as a dated assumption, backdated 2020-01-01 since nothing about them changes over time) or
"Type every figure" (every row blank until typed — a blank line stays blank, never zero). The ceiling itself is always
typed, with its source; it is never assumed. The total against the ceiling (over/under, and what share of it) prints
beside the table and in the PDF (full memo only, not the board PDF or the short memo). Editing a figure follows this
codebase's own "mark stale → Run again" convention, the same one `option.operations` already uses.
`tests/test_predev.py`.

*The placeholders labelled (5 Dec 2026, Kai: "keep the pre-dev placeholders but label them as placeholders").* The
figures stay, and each says it is a placeholder wherever it prints: the tag sits on the figure itself (on the page,
for every role; for the manager over a "type a quote" box, since the old greyed hint read as an empty field; in the
PDF under the figure; `**(placeholder)**` in memo.md); a lead line says they are "unsourced starting figures, not
estimates or quotes" (`predev.PLACEHOLDER_LEAD`, the page's `PLACEHOLDER_LEAD`); the total says how much of it is
placeholders ("$69,000, including $59,500 in placeholders (5 of 6 figures)", `predev.placeholder_words` and its twin
`placeholderWords`; `build` returns `placeholders` {count, of, total}); and the reading against the ceiling adds "read
on placeholder figures, so it moves when the quotes come in". The note no longer prints the backdated 2020-01-01,
which read as a date of the figure. Six tests in `PlaceholdersLabelled`; 535 tests.

**3. A confidential-address mode for transition housing.** `site.confidential` (a switch in the Site schedule's
Identity group): on, nothing issued or exported — `memo.md`, `memo.html`, the full PDF, the board PDF, the
downloaded memo, `massing.svg` — names the address, the site's own id, the map, street names, the parcel's
coordinates or the context drawing (`memo.siteHeading`/`confidentialWords`, `massing.build`'s `confidential` flag,
`figures/common.js` `siteContext` drawing no street, lane, neighbour or OSM shape). The district and the lot's size
stand in instead ("A confidential RM-4 lot, 464 m²"). A band on screen and on every printed page says the mode is on
(`memo.confidentialBand`). `massing.json` itself (never shown to a board) keeps the real site id, so the file is
still useful to whoever holds it. `tests/test_confidential.py` checks that the address string survives in none of
memo.md, memo.html or massing.svg when the switch is on, and that it prints as before when it is off.

### Checked in the browser (998 E 19th Ave, as approved; drafts removed afterwards)

Feature 1: recorded a funder's answer (BC Builds, invited to apply) and a board decision (approved with conditions)
against R1; confirmed both in the card, in the title block, in the full and board PDFs (`paperDocument()`), and —
comparing R1 against the committed `what-if-funder-ready` run — in the Side by side card's and the PDF's "Funder /
board" row. Feature 2: built the table from placeholders, typed a ceiling, and confirmed "over by" and the PDF's
numbered section; switched to typing every figure and confirmed every row reads blank. Feature 3 was checked earlier
the same day against `tests/test_confidential.py` and the figures' own code. The run folders this testing made under
`outputs/` were deleted, and the one committed run touched in place (`as-approved`, by recording a decision against
it) had its `decisions.json` removed and its memo files regenerated to match what they were before.
