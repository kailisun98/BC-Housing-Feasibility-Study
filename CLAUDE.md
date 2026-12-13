# CLAUDE.md — First Read

The tool's name is "First Read" (decided by Kai on 23 Oct 2026 for the mid review; it replaced
"Lot by lot" from earlier that day, which replaced "Funding-Fit Memo"). Subtitle since 30 Nov 2026:
"the first read on what can be designed here" (Kai's wording, when First Read became the tool for five
kinds of user); "a funding-fit memo for BC non-profit housing", the subtitle before, is now the name of
the first worked case. Only visible names changed: the `ffm` module, the repository
name and the GitHub Pages URL stay. Do not revert the name without Kai saying so.

Context for Claude Code working in this repository on Kai's Windows machine.

## What this is

ARCH 540 Assignment 2 (UBC SALA, fall 2026). A deterministic feasibility screen for BC non-profit
housing: a cited, dated rule stack (`rules/*.json`) → engine (`ffm/`) → memo + ledger + version
stamp + rule-derived massing (`massing.json`, `massing.svg`) → Revit masses via a pyRevit script
(`revit/ffm_massing_pyrevit.py`). Mid review is Friday 23 Oct 2026; final review 10 Dec 2026.
`README.md` explains the design; `docs/pitch-outline.md` has the demo script.

The engine is pure Python 3.10+ standard library. Do not add dependencies to it. No language model
runs inside the engine, and that is a design decision, not an omission.

## Everyday commands

```powershell
python -m unittest -v                                   # 23 tests must pass
python -m ffm run --site sites/998-e-19th-ave.json --option options/998-e-19th-ave-as-approved.json --out outputs/998-e-19th-ave/as-approved --as-of 2026-10-23
python -m ffm run --site sites/998-e-19th-ave.json --option options/998-e-19th-ave-as-approved.json --out outputs/998-e-19th-ave/as-approved-rules-2026-10-27 --as-of 2026-10-27 --previous outputs/998-e-19th-ave/as-approved/ledger.json
python -m ffm run --site sites/998-e-19th-ave.json --option options/998-e-19th-ave-what-if-funder-ready.json --out outputs/998-e-19th-ave/what-if-funder-ready --as-of 2026-10-23 --previous outputs/998-e-19th-ave/as-approved/ledger.json
python -m ffm run --site sites/1010-expo-blvd.json --option options/1010-expo-blvd-as-permitted.json --out outputs/1010-expo-blvd/as-permitted --as-of 2026-10-23
python -m ffm run --site sites/1010-expo-blvd.json --option options/1010-expo-blvd-what-if-12-storey.json --out outputs/1010-expo-blvd/what-if-12-storey --as-of 2026-10-23 --previous outputs/1010-expo-blvd/as-permitted/ledger.json
python -m ffm ui                                        # the web UI at http://127.0.0.1:8765 (--port, --no-browser)
```

On this machine `python` is the Microsoft Store stub; use uv's interpreter (`uv python find 3.12`).

## The Revit step

State on 21 Oct 2026 (from `outputs/998-e-19th-ave/2026-10-23/ffm_revit_result.json`): the
replaced script ran headlessly on this machine with all five stages ok (links, masses, views,
annotations, sheet) plus the PDF and PNG exports, from the office template at Kai's instruction
(`FFM_TEMPLATE`). Fixes made against the live API, Revit 2026: element ids cast to `int` (IronPython
`long` is not JSON-serialisable); TextNote widths are paper feet; view templates detached before
showing masses; the axon cropped to the lot box in view coordinates (else its viewport spans the
whole model); the sheet laid out from the title block's bounding box with the scale chosen to fit
(1:500 on this title block); project information filled from the ledger; a 3 mm text type; one
label per label pair. Earlier background:

- The script has since been replaced with the version that also makes views, annotations, a sheet
  and exports (the local edits that chose the template and removed links were overwritten; the
  replacement takes `FFM_TEMPLATE` instead). Prefer Revit's own default metric template (leave
  `FFM_TEMPLATE` unset) over the office template: it is clean, ships title blocks, and carries no
  links. Use `FFM_TEMPLATE` only if the default is missing on this install.
- That office template belongs to Kai's former employer and links to a live office project. The
  brief forbids putting anyone's documents in the public repository without permission, so the
  `.rvt`, and any result JSON that names that template or its link paths, stay local: `.gitignore`
  now excludes `outputs/**/*.rvt`; before any commit, check `ffm_revit_result.json` for office paths
  and regenerate it from the default template. Ask Kai before using the office template at all.

Goal of the next run: prove the replaced script builds the masses and puts them on an annotated
sheet (axon, dimensioned plan, section with the benchmark lines, text blocks taken from
`ledger.json`), exports the sheet as PDF/PNG, and leaves a saved `.rvt` Kai can open for the demo.
Revit is only on this Windows machine; nothing here can be done in a cloud sandbox. The script runs
in five stages, each in its own transaction (masses, views, annotations, sheet, export); a failure
in a later stage is recorded in `ffm_revit_result.json` under `errors` with its traceback and the
earlier stages stand. Fix stage by stage; expect the sheet and export stages to need one or two
iterations against the live API (text-note placement, PDF export options differ by Revit year).

Preferred route, headless through the pyRevit CLI:

1. Check the tools: `where pyrevit` and `pyrevit env` (lists installed Revit years and the CLI
   version). If `pyrevit` is missing, pyRevit (with its CLI) installs from
   https://github.com/pyrevitlabs/pyRevit/releases — ask Kai before installing anything.
2. Make sure a fresh run exists: run the first `python -m ffm run ...` command above.
3. Set the environment variables and run, in PowerShell:
   ```powershell
   $env:FFM_MASSING_JSON = (Resolve-Path "outputs\998-e-19th-ave\2026-10-23\massing.json").Path
   $env:FFM_SAVE_AS      = (Join-Path (Split-Path $env:FFM_MASSING_JSON) "ffm_massing.rvt")
   $env:FFM_TEMPLATE     = "C:\Users\kaili\OneDrive - UBC\Desktop\Work\0000 Public Template\PUBLIC TEMPLATE.rte"   # Kai's choice, 21 Oct 2026
   $script = (Resolve-Path "revit\ffm_massing_pyrevit.py").Path
   pyrevit run "$script" --revit=2026
   ```
   Use the Revit year `pyrevit env` reports (2026 here). The script path must be absolute: the
   runner resolves it from a temp folder and a relative path exits 0 having run nothing. Leave
   `--purge` off, it deletes the run log. A run takes about a minute; the CLI prints the log path.
   Revit must be closed first (the `.rvt` is overwritten); if a Revit window is open, close it
   from the UI and answer No to saving the generated model.
4. Verify without opening Revit: read `outputs\998-e-19th-ave\2026-10-23\ffm_revit_result.json`.
   `ok` must be true; `stages` should read ok for masses, views, annotations and sheet; `built` must
   list two masses (`FFM proposed` 22.3 m, 6 storeys; `FFM outright` 9.9 m, 3 storeys), five floor
   plates, 4 + 4 model lines, three views, the annotations line, and sheet `FFM-01`; `exports` should
   name `ffm_sheet.pdf` and/or `ffm_sheet.png`; `saved_as` must point at an `.rvt` that now exists.
   `ffm_sheet_notes.json` holds the exact text placed on the sheet. Then run
   `python -m ffm memo --out outputs\998-e-19th-ave\2026-10-23` so the memo gains its
   "Built in Revit" section (with the sheet image if the PNG exported). Report stages, element ids,
   exports and the stamp back to Kai, and look at `ffm_sheet.png` yourself to check the layout
   (viewports not overlapping the text column, labels legible); adjust the placements in
   `stage_sheet` if needed.
5. If the result file is missing, read the pyRevit run log the CLI named; the script prints its
   traceback there. The usual causes: the Revit year flag does not match an installed Revit; a
   Revit dialog (unsigned add-in, journal recovery) blocking a headless start — in that case run
   it interactively instead (below); a path with spaces not quoted.

Interactive route (if the CLI is unavailable or blocked): Kai opens Revit, starts a new metric
project, and runs the script with pyRevit > Tools > Run (or pastes it into RevitPythonShell).
Set `FFM_MASSING_JSON` first in the shell Revit is launched from, or let the file dialog ask. The
script makes its own views with Mass visibility on and opens nothing, so tell Kai to open sheet
FFM-01 from the Project Browser. The script still writes `ffm_revit_result.json`, so the
verification step is the same.

Order of the whole job: UI first (docs/ui-brief.md), Revit step when Kai is at the machine with
Revit closed, then `python -m ffm memo` and the UI's Export panel will show the sheet.

Do not edit the script to need pyRevit-only modules at import time; it must also run in
RevitPythonShell and under `pyrevit run` (IronPython 2.7). No f-strings or type annotations in it.

## The UI (next piece of work)

`docs/ui-brief.md` is the brief: a local web app started with `python -m ffm ui`, no build step,
one `index.html` + JS + CSS under `ffm/ui/`, a small Python server with JSON endpoints, the memo
rendered from `ledger.json`, the massing SVG beside it, past runs and a compare table. The engine
is not touched. Read the brief before writing any UI code; it has the layout, the colours, the
endpoints, the two-day order of work and the definition of done.

State on 21 Oct 2026: both days' scope is built (`ffm/ui/server.py`, `index.html`, `app.js`,
`app.css`; `ui` subcommand in `cli.py`). Server with the brief's endpoints plus `/api/rules`,
`/api/diff` and `GET /api/runs/<site>/<folder>`; the memo pane (header, three answers, FIG 01 plan
and FIG 02 section drawn from `massing.json`, FIG 03 the Revit sheet when a result exists, What
changed, full ledger, inputs, sources, stamp); forms bound to the JSON with *Save as…*; *Open a past
run* and *Compare with…* (diff computed by the engine); the step strip; downloads and Print; the
Export to Revit panel with *Check Revit result* (which also rewrites the memo). Each Run writes
`outputs/<site>/<timestamp>/`. `docs/pitch-outline.md` has the UI version of the live run. Not
done: nothing launches Revit from the server (by design); no dark-mode polish pass.

Added 23 Oct 2026: FIG 01 carries a Plan | 3D segmented switch; the 3D view (`fig3d` in `app.js`)
is a dependency-free orbitable axonometric drawn from `massing.json`. A second case study,
`sites/1010-expo-blvd.json` with `options/1010-expo-blvd-as-permitted.json` and the run in
`outputs/1010-expo-blvd/2026-10-23/`, comes from public City pages (see README); it is a CD-1 site,
so the outright rules are not applicable and the memo's outright answer reads "not assessed" (since 15 Nov 2026;
before that it read "yes", an engine limitation noted in the site file).

Comparison demo (23 Oct 2026): `options/998-e-19th-ave-what-if-funder-ready.json` is the five-storey
what-if with every funder question answered (rent tiers 30/50/20, 5 accessible units, 60-year
agreement, 19 replacement trees, land tenure stated as settled), so its run in
`outputs/998-e-19th-ave/what-if-funder-ready/` reads by rezoning: yes, funders: yes, nothing outstanding.
Run folders are named by option, not date (`as-approved`, `as-approved-rules-2026-10-27`,
`what-if-funder-ready`; `as-permitted`, `what-if-12-storey`); the 5-storey what-if was deleted on
23 Oct 2026 as a duplicate of the funder-ready one.
The 998 site's transit-oriented answer is now No (nearest SkyTrain stations over 800 m; confirm on
the City's map). The home page's compare links ("or see two options compared", "Compare two options") open
`app.html?run=998-e-19th-ave/what-if-funder-ready&compare=998-e-19th-ave/as-approved`; when two runs are
compared, a Side by side card follows the title block with the two run pickers (`#tool-open`,
`#tool-compare`, moved there by `placeRunTools` in `app.js`, keeping focus) in a row over its A and B
columns, a one-line trade-off, the four answers, and only the rules whose status differs (the rest behind
a disclosure); then What changed. `compareKind` tells a change of rules (Revision, the delta) from two
options under the same rules ("What changed between the two options", no delta). The answer cards carry
no A | B strip any more. Opening a run that has a stored diff.json compares it with the run it was
recorded against when the list can tell which (`recordedAgainst`). The UI no longer shows the stamp's
hash: each memo on a site is a revision, R1, R2… (`noteRevisions` / `madeHere` / `rev` in `app.js`):
the committed base runs first, then those recorded against another (they have a diff.json), each by
as-of date and folder, then runs made in the tool in the order made. On 998 E 19th Ave: as-approved R1,
what-if-funder-ready R2, as-approved-rules-2026-10-27 R3; on 1010 Expo Blvd: as-permitted R1,
what-if-12-storey R2. The hash appears only in the memo's Rules fingerprint card; the engine's
memo.md/memo.html and the Revit Comments still carry it. Inputs carry marks (needed to run, read by a
rule, drawings only) and (i) explanations from `FIELD_META` in `app.js`; the memo has a
"Clauses applied" table (proposed, permitted or required, the ask) before the layered ledger.

PDF and the inputs rail (23 Oct 2026): Download PDF and Print both use `paperDocument(run)` in `app.js`,
a self-contained paper layout of the memo for a reviewer (title block; the three answers with the rules
that decide them; open items with who resolves them; the comparison; clauses; massing figures; the full
ledger by layer; inputs; numbered sources with URLs; how to reproduce it), with every rule referred to as
A1…E4. `POST /api/pdf` in `server.py` prints that HTML with a headless Edge or Chrome (`find_browser`,
`FFM_BROWSER` overrides) and returns the PDF; without a browser (501), or on GitHub Pages, the page
opens the same document in the print dialog. The preview server the Claude app starts cannot launch
Edge (its sandbox), so test the PDF against a server started from a shell (`python -m ffm ui`). The
step bar's "Hide inputs" button is gone: the rail folds with the chevron row at its top
(`#rail-toggle`, `showInputs`), remembered in localStorage (`ffm.inputs.collapsed`).

Context from OpenStreetMap (23 Oct 2026): `python -m ffm context --site sites/<id>.json [--radius 120]
[--center lat,lon]` (`ffm/osm.py`, standard library) locates the address with Nominatim, fetches
roads, buildings and trees from the Overpass API, converts them into the lot frame (front street
matched by name, frame nudged so the front and any cross street sit half a right-of-way outside the
lot lines, buildings on the lot itself omitted) and stores the block under the site's `osm` key. The
figures read that block; without it they fall back to a schematic context. The block carries the
ODbL attribution, which the figure caption and README repeat. Re-run the command to refresh; it
reuses the saved centre, so Nominatim is asked once per site.

The page also runs on GitHub Pages (https://kailisun98.github.io/BC-Housing-Feasibility-Study/):
`python -m ffm pages` (`ffm/pages.py`) builds a static site (since 3 Nov 2026 every page names its scripts and
styles with a hash of their contents, `site.css?v=…`, so a browser that cached the last deploy fetches the new
one; Pages serves with max-age=600 and Edge kept the old app.js past that; since 16 Nov 2026 the tool's ES
modules each carry their own hash through an import map, below) whose modules detect
`window.FFM_STATIC` (`core/state.js`), read the committed runs from `data/` and run the engine in Pyodide from
`engine/`. Published by the Actions workflow in `.github/workflows/pages.yml` on every push to
`main` (Pages is set to build from Actions; the old `gh-pages` branch is no longer used). The gh
CLI login on this machine has the `workflow` scope since 22 Oct 2026. Never let the pages build
copy office-template files; `pages.py` lists the run files it copies.

## The site and the brand (2 Nov 2026)

Kai asked for a landing site with fewer words, explained by diagrams and short blocks, after hamol.studio
(the pinned example) and prime-exits.bigly.studio, with several pages, the user flows mapped, the tool's UI
redesigned from those flows, and a brand package. State now:

- `docs/user-flows.md`: the three readers' flows (manager, architect, board/planner/funder) and the site map.
- The site, under `ffm/ui/`: `home.html` (served at `/`), `how.html`, `who.html`, `case.html`, `brand.html`,
  on `site.css` and `site.js`; dark ("the desk at night"), IBM Plex Sans 300 display type, numbered sections,
  the research document's diagrams redrawn in HTML (the gate, inputs to outputs, the tool logic, who reads
  which layer when, the flows). The hero's isometric massing is an SVG generated from
  `outputs/998-e-19th-ave/as-approved/massing.json` numbers (the generator was a scratch script; the SVG is
  inline in `home.html`). All numbers on the site come from the committed ledgers.
- The brand: `ffm/ui/brand.css` (tokens shared by site and tool), `ffm/ui/brand/` (mark, mark-tile,
  wordmark, lockup, lockup-stacked SVGs); `brand.html` is the guidelines page. The mark is the research
  diagrams' diamond on a five-stage timeline. `DESIGN.md` records the system.
- The tool: `index.html` links `brand.css` before `app.css` and carries the mark; the top bar is the ink
  chrome, Run the rules is signal blue, the steps are a progress line, Download PDF leads the export bar.
  `app.js` was not touched; its DOM contract (ids, `.steps a[data-step]`, `.panes`) is unchanged.
- `server.py` serves any `*.html|js|css|svg|jpg|png` beside it (and `brand/*`) by a whitelist pattern;
  `pages.py` copies `SITE_PAGES`, `SITE_FILES` and `brand/`. `home.css`, `home.js` and the hero JPEGs were
  deleted. `.claude/launch.json` in this folder starts the UI for the browser preview.
- Who is reading (2 Nov 2026, second pass): the tool's top bar carries a Manager · Architect · Reader switch
  (`#mode-switch` in `index.html`; `setMode`, `MODES`, `applyModeToMemo`, `initialMode` in `app.js`; the
  `[data-mode]` rules at the end of `app.css`). `?mode=` in a link picks it for a visitor (the site's flows and
  case page link that way), localStorage `ffm.mode` keeps it. Manager: the rail open with the cards collapsed,
  PDF leads Export. Architect: the forms open (selectSite/selectOption no longer collapse them), every ledger
  layer open, the figures beside the answers from 1280px, Export to Revit leads. Reader: the rail, steps, run
  controls, pickers, massing and Revit buttons hidden; the memo in a 980px reading column at 14px. The memo's
  answer headings are now the site's keys (a mono "01" and tracked caps) over a 24px light verdict; the memo
  title is 30px light; buttons are pills. The engine and the memo's content are the same in every mode.
- Audit fixes (2 Nov 2026, `/impeccable audit` 17/20): white text sits only on the deep signal (#2A6FB8); long
  buttons wrap under 560px; print blocks in app.css, site.css and brand.css use selectors that beat the dark-mode
  block; 44px mode switch and nav links on touch; the who-reads-what grid is a `role="group"`; prose on a wash
  takes the wash's ink via the never-flipped `--lt-*` constants in brand.css; the info popover lost its blue
  side bar; DESIGN.md's frontmatter now lists the site's tokens. Still open, by choice: the site's kickers and
  section numbers (the Hamol brief), the hero's 1.02 leading, and the stale `.impeccable/design.json` sidecar.
- Motion (2 Nov 2026, `/impeccable animate`; DESIGN.md "Motion" has the timings): the site hero's massing builds
  itself (clip-path rises in `site.css`); section reveals are fades with a short list stagger; the gate's early
  diamond rings once. In the tool: the mode switch's `.seg-thumb` slides (`placeModeThumb` in `app.js`); the
  Site and Option forms sit in a `.form-fold` grid row (index.html) that goes 0fr to 1fr instead of
  `display: none`; the answers land staggered; the rail column and the status wash ease. Every effect has a
  reduced-motion path. The preview pane throttles transitions while hidden, so measure after a wait.
- Not done: no screenshot of the tool is used anywhere (by design). Changed 30 Nov 2026: the home page now shows
  real captures of the tool, at Kai's choice (see "The home page redesigned" below).
- Hero drawings on the inner pages (17 Nov 2026): `how.html`, `who.html` and `case.html` carry `hero page two` (the home
  page's two columns) with an inline SVG beside the text, each on the home hero's classes and motion (`hero-iso` plus
  `hero-hw` / `hero-who` / `hero-case`; site.js adds `.play` to the first `.hero-iso`): the option over the six exploded
  rule layers beside the R1 memo sheet; the memo three times, one sheet a reader, fanned from the mark's diamond on the
  five-stage timeline; the case's street elevation at 6.2 px to the metre with the outright line, the benchmark band and
  the twenty trees. Two things learned: an animated SVG `<g>` must not carry a `transform` attribute (the CSS animation's
  `transform: none` replaces it), so each who sheet's translate sits on an inner group; and the preview pane, hidden, runs
  the page as a background tab, where delayed CSS animations never leave their delay: finish them with
  `document.getAnimations().forEach(a => a.finish())` before a screenshot. The pane's `ffm-pages` server serves the
  `_site` folder named in its command line (a different scratchpad path than the session's own), so build there.
- Scroll motion (17 Nov 2026, after an /impeccable exploration; DESIGN.md "Motion" has the timings): the gate's early
  diamond travels back along the memo's row on a view timeline (`dia-travel`, `.marks` is a size container, the distance
  in `cqw`) and rings when site.js adds `.landed`; the logic diagram's twelve nodes carry `--i` (their reading order, also
  printed in the kind label) and arrive in that order; the who-reads-what memo cells carry `--r` and fill top to bottom;
  `.nav::after` is a scroll-timeline progress line; `@view-transition { navigation: auto }` crossfades the site's pages
  with `.nav` held still (app.html does not opt in). The hero foot's counter is now five section links (`aria-current`).

## Phase 1 of the workflows proposal (3 Nov 2026; `docs/proposal-workflows.md`)

Built and verified in the browser:
- `ffm/suggest.py`: rule-derived suggestions. `suggest(site, programs, on, candidate)` walks layers A to E and
  returns an option plus `fields` (value, rule_id, note per dotted key), `unsure` (what a person settles),
  `assumptions` (declared placeholders: floor to floor 3.3 m, setbacks 3.7/6.0/3.0, net efficiency 0.78,
  10% over the BC Housing minimums, a starting mix). Candidates: outright, benchmark, funder-ready. On
  998 E 19th Ave funder-ready gives 6 storeys, 19.8 m, FSR 3.0, 109 units, tiers 33/54/22, 19 trees.
  `read_site(site, on)` runs layers A to C with a bare social-housing probe. Tests in `tests/test_suggest.py`.
  `suggest(..., fixed={storeys, height_m, gfa_m2, units})` (17 Nov 2026) carries the derivation on from the
  manager's own figures: the homes follow the floor area typed, and the rent tiers, the accessible count and the
  below-market share follow the homes; `fields` keep the rules' own figures. The stage sends `fixed` on every
  derivation (`guide.js` `fixedFigures`), and a changed storeys, height, floor area or unit count re-derives. Found
  on 3475 E Hastings St (the City's 19-storey TOA application of 23 Feb 2026): 176 homes ran with tiers split for
  99 and the Community Housing Fund "failed" on the tool's arithmetic. With FSR 6.01 typed the tool now derives 170
  homes against the City's 176. `tests/test_suggest_fixed.py`. The FSR figure at 02 takes an FSR and writes the
  floor area (it opened a floor-area field under the word FSR). `bc.toa.minimum_density` has a 2026-11-17 version
  with the bus-exchange tiers 4 (12 storeys, 4.0) and 5 (8, 3.0), `verified: false` until B.C. Reg. 265/2023's
  schedule is read.
  A tower and plans that hold it (17 Nov 2026, second pass): above six storeys `massing.plate_dims` keeps a 21 m
  plate depth (PLATE_TOWER_DEPTH_M) and gives up width; `layout.solve` stands the core on the lane side of the
  corridor on a double-loaded plate (the street side's homes run past it) and, where the corridor is longer than the
  core and two 6 m dead ends, puts an exit stair at each end; `suggest.fit_to_plans` cuts the derived homes to what
  `homes_placed` (the layout's own solver on a bare massing) places, and the units' note says so. Funder-ready on a
  site with a recorded TOA tier is raised to the tier's storeys and FSR by the TOA rezoning path (`toa_tier`). On
  3475 E Hastings at the City's figures: 135 homes on a 32.8 × 21 m plate, all placed, exits pass on every floor
  (the City's 176 are smaller homes than BC Housing's minimums + 10%). On 998 E 19th Ave funder-ready now derives 99
  homes (the plate's), and exits pass with the end stairs. Stop 02's Continue waits while a figure is impossible
  (under 2.8 m a floor; a floor larger than the plate box): `figureProblems` in route-stage.js. `tests/test_tower.py`.
  Machine text out of the reading path (17 Nov 2026, third pass): the drawings' foot line is "Rules as of … · drawn
  from …, not a design / not a survey" (the stamp's hash stays in the ledger, as the UI dropped it); egress reads
  "4 exits, 2 required · travel 30.1 m, limit 45 m · separation …, at least 9 m" (`layout.egress_line`, answers.js
  `egressLine`); in Clauses applied a layer F row is the assumption's summary, the exits row (bcbc.exits) a sentence
  (`exitsWords`), and a `*_note` key never prints; `paramWords`/`param_words` move a mid-key unit ("max_height_m_
  outright") to the figure. FIG 02 draws each mass at its own footprint width and names the outright limit beside
  its storeys (`massing.outright_height_limit_m`, kept off the mass record so the committed massing.json compares).
  who.html's grid, stacked on a phone, drops its empty cells and labels each entry with its stage (`data-stage`).
  A scissor stair for a slim tower (17 Nov 2026): where the corridor is too short for a stair at each end, `solve`
  first lengthens the core until the corridor runs no further past it than a dead end may (any height: a 19-23.4 m
  plate had run 6-8 m dead ends), and above six storeys, where the core's stairs would stand closer than 3.4.2.3 asks
  (half the diagonal, not more than 9 m), runs it to that separation + one stair (11.2 m) as a scissor stair, its
  doors at the core's two ends (`stairs: "scissor"` on the core zone, kept through `zones_of`, `place_zones` and the
  block editor). Basis read from the Vancouver Building By-law 2014 text on bcpublications.ca, not yet BCBC 2024:
  3.4.4.4.(2)-(3) (a smoke-tight rated separation between the two stairs, no openings in it), 3.4.1.2.(3) (no
  contiguous stairs in a 5 or 6 storey wood-frame building, so only above six), 3.4.2.3.(3) (separation measured as
  smoke travels). The egress summary and FIG 05 say so. On 3475 E Hastings with no floor area typed (19 storeys,
  a 19.1 × 21 m plate): every floor passes, 48 homes against 55, since the 3.9 m left either side of the core on
  the lane side holds no home. `tests/test_tower.py` `SlimTower`.
  A point tower (17 Nov 2026, after the scissor stair): `solve` lays a compact tower plate out both ways, along a
  corridor (`_solve(..., None)`) and as a point tower (`_point_geometry`: above six storeys, no grid or architect's
  cores, sides within POINT_ASPECT_MAX 1.4 of each other, every strip at least `min_home_depth_m` 4.0 deep), and
  keeps the one that places more homes with exits no worse, the point tower on a tie. The point tower: a
  `core_bay_m`-square core at the centre holding a scissor stair, a corridor ringing it (four corridor zones), and
  the homes in four strips round that, the street and lane strips taking the corners (runs now carry `axis`,
  `edge`, `at`, `depth`; `_run_rect` turns a run's next length into a rectangle). egress() reads a scissor stair in
  a ringed core (`_ringed`) as doors on opposite faces, apart by half the core's perimeter as smoke goes round it
  (3.4.2.3.(3)): 14 m for 7 × 7. The plate record says `arrangement` ("double", "single", "point") with
  `side_depth_m` for a point tower; place_zones recognises an edited one. Homes per plate width (21 m deep, 19
  storeys, the default mix): 19.1-21 m the same both ways (the side strips beside the ring are too short for more than
  studios), 21.8 m 79 against 55, 23 m 91 against 66, 27 m 111 against 100; 3475 E Hastings with no floor area
  typed (19.1 m) stays a corridor plan with 48 homes. The homes are blocks of their area, so a shallow strip's home
  runs long along the facade (the plans say so).
- `ffm/lookup.py`: `lookup(address)` finds the point in the City's own `property-addresses` dataset first
  (`parse_address` turns "609 heatley" into civic number 609 and street "HEATLEY" for an ODSQL `like`; the
  record's `site_id` names the parcel, fetched by id) and only otherwise geocodes with Nominatim kept inside
  Metro Vancouver (`geocode_vancouver`: countrycodes, a bounded viewbox, a building preferred over a street,
  ", Vancouver, BC" tried second; without this "609 heatley" was a street in South Carolina and the full
  address once landed on the 300 block). The zoning district comes from `zoning-districts-and-labels` at the
  point and the parcel polygon from `property-parcel-polygons` (by `site_id`, else within 15 m with
  `pick_parcel` matching the civic number); `parcel_metrics` (pure) gives the area and an
  equivalent rectangle; `assemble` is pure so the browser build fetches and hands the records in. Since
  3 Nov 2026 it also fetches the surroundings around the parcel's centre and builds the site's `osm` block
  with `osm.build`: first from the City's own datasets (`public-streets`, `building-footprints-2009` with
  `hgt_agl` heights, `public-trees`; `city_records` pages them a hundred at a time in parallel threads and
  `city_elements` converts them to Overpass-shaped elements, about 2 s in all; the block's `source` and
  `attribution` then name the Open Government Licence – Vancouver), and only where the City has no streets
  from Overpass (half a minute). The figures draw the real context, and `street_bearing` (pure) takes the
  frontage as the parcel side parallel to the street the parcel is named for (OSM way matched by name, else
  the nearest road; 609 Heatley Ave: 37.2 m along Heatley, Keefer as the cross street). Overpass can take
  half a minute; the status strip says so. Tests in `tests/test_lookup.py` with the real parcel rings.
  Districts with no coded envelope (RT-3, CD-1) still show the storeys, height and GFA rows in the guide,
  set to Mine, so the manager can enter them and run. The suggestion's placeholder setbacks scale to the lot
  (`suggest.setbacks_for`: the committed 3.7 / 6.0 / 3.0 m capped at 12% and 20% of the depth and 8% of the
  frontage), and `massing.build` lays a plate smaller than the envelope at a usable depth (at least 12 m where
  the envelope allows, `PLATE_MIN_DEPTH_M`) giving up width instead, at the street corner the context frame
  names (`at_street_corner`); on 609 Heatley Ave (37.2 × 15.2 m, Keefer on the right) that turns a 5 m strip
  into a block at the corner. `tests/test_massing_shape.py`. `memo.markdown` prints "not given" for a blank site
  or option figure (`_n`) instead of failing on a `:,` format of None (`tests/test_memo_blanks.py`).
- CLI: `python -m ffm lookup "<address>" [--out]`, `python -m ffm suggest --site … --programs … [--candidate] [--out]`.
- Server: `GET /api/lookup?q=`, `POST /api/read-site`, `POST /api/suggest`, `GET /api/issues?site=`,
  `POST /api/runs/<site>/<folder>/issue` (writes `issues.json` in the run folder). The static build runs
  suggest and read-site in Pyodide and does the lookup's fetches in the browser; issuing needs the local server.
- The tool, manager mode: a "Start from an address" card at the top of the rail (`#guide`, `renderGuide` and
  the `guide*` functions in `app.js`) with six stops: find the site, choose the programs, read the site (the
  reading renders in the memo pane), shape the option (candidates; every figure Suggested | Mine with its rule;
  what is left to a person has its own control: Community Vision, transit area, bus stop, tenure, developer
  partner, site control), run, issue. A Summary | Detailed | 3D preview switch above the memo (`setView`,
  `renderPreview3D`: the plan with dimensions, the section and an orbitable axon, from the memo's own figure
  functions). "Issue to the architect" / "Issue to the board" in the Export bar; the page polls the local
  server every 15 s and shows an amber chip in the top bar for an issue addressed to the current role.
- Not built yet: hosting (phase 5). A restarted preview server is needed after editing `server.py`; the Claude
  app's preview does not reload Python.

## The manager's stage (11 Nov 2026): one way in, feedback per stop, cited money

- Manager mode opens blank: nothing loaded, stop 1 open. The demo case (998 E 19th Ave, as approved) comes
  only with `?run=`, `?tour=`, `?demo=1`, the "Load the demo case" button (`loadDemo`), or the architect and
  reader modes, which still land on it. `init()` decides (`wantsDemo`).
- Stop 1 is one way in at a time: "An address" (the lookup) or "A saved site" (`guide.way`); once a site is
  chosen the stop collapses to a line with "Change the site" (`guide.changing`). The Site and Option cards are
  hidden in manager mode until a site or an option exists (`syncCards()`, called from `refreshSummary`,
  `setMode`, `init`), so the guide and the cards never offer the same choice twice. Stop 4 offers the site's
  saved options in a select above "Or derive one from the rules".
- Before a run the memo pane is the stage (`renderStage`, routed from `renderQuiet` in manager mode; `STAGE`):
  one card per stop, the current stop marked, empty ones saying which stop fills them. 01 The site: the parcel
  on an OpenStreetMap map (Leaflet 1.9.4 from cdnjs, loaded only when a site is on the stage, OSM tiles with
  attribution; the parcel ring from `site.parcel.polygon_lonlat` when the lookup found one, else a marker at
  `site.lookup.center`), district, lot, street, owner, the "not sure" fields, the sources. 02 The programs:
  each chosen layer-E rule's `params` and `source` as the rule file has them (`server.list_rules` now returns
  `params` minus `observations`, and `source`). 03 The reading (A to C). 04 The option with its rule ids.
  05 The layer-F assumptions with their sources and the three figures that are the manager's. A signature
  (`stageSig`) stops a guide re-render from rebuilding the map for nothing; `renderSiteReading` defers to the
  stage in manager mode.
- The pro-forma's "Every line" table opens by default and its From column names the rule and links the
  source the ledger carries for it (title, section, URL); the option's own figures say so.
- Form rows (`.field-row`) wrap on narrow columns (`auto-fit, minmax(108px, 1fr)`) instead of squeezing three
  labels into 400 px; the (i) buttons sit on the label line.
- Architect mode: answers on top, then the drawings full width two per row (`[data-mode="architect"]
  .memo-body` / `.figures`), the plans sheet and the block editor spanning both columns, the ledger after.
- The committed Expo runs were regenerated on 11 Nov 2026 with the polygon massing (below); the 998 runs are
  unchanged (a rectangle). Browser-test runs (timestamp folders) are deleted before a commit, as before.

## The design review (15 Nov 2026): three UX critiques, two architects' tests, and what changed

`docs/design-review-2026-11-15/` holds the five reports and the evidence pack, and its README lists what changed
that day and what is still open. The engine changes a later session must know: a blank `site_control` or
`developer_partner` is uncertain, never a fail, and no finding prints a Python None (`tests/test_blank_answers.py`);
`checks.smallest_split` and the suggester say when a unit count cannot meet the fund's mix; `engine.summarise(results,
option, site)` returns `"not assessed"` for the outright verdict (and for by-rezoning outside the City of Vancouver)
with a `why`, and adds a `coverage.*` open item, when the stack has no schedule for the district or the site's
`municipality` is not Vancouver; `proforma.build(site, option, ledger, massing)` takes the floor area from the
massing when the option has none and says so; `massing.build` labels a mass drawn without a storey count as a
placeholder; `lookup.assemble` reads the municipality from the point and records `lookup.civic_mismatch` and
`lookup.outside_vancouver`; `server.list_issues(None)` lists every site's issues and `run_payload` carries `issues`.
In the page: the stage previews a found parcel before "Use this site"; `stageOption` shows the suggestion until it is
used (`guide.suggestionUsed`); `layoutOpenItems(run)` joins answer 3 and the paper; the paper has a money section;
`syncInputsTo` loads an unsaved site's inputs from the run; `focusKeyOf` keeps focus across guide re-renders;
`front_street` is a site answer that swaps frontage and depth on a corner lot; `scheduleFor(district)` says whether
the stack has a schedule; the rail's Run button carries `aria-disabled` until a site and an option exist.
The second pass the same day (the README in that folder lists it): `markStale`/`syncStaleBand` (a memo whose inputs
changed wears a band and Issue waits), `saveAs`/`saveNow` (an inline id field, no browser prompt), `saveDraft`/
`resumeDraft` (the guide and unsaved files in sessionStorage, "Resume where you were" on the blank stage),
`envelopeLive` (floor area and height derived under the Building group, "Use it"), `coverage.yards`,
`coverage.existing_buildings` and `coverage.heritage` open items in `engine.summarise` (the site field
`keep_existing_buildings`), the sheets and the block editor with the street at the bottom (`layout._plan`,
`svg_site_plan`, `renderEditor`), FIG 05 as tall as the section, `memoRefs`/`refOf` (A1 refs on screen) and the
reader's order by CSS `order`, the Side by side card's building-and-money table and two sections
(`run.compareProforma`, `compareLayout`, `compareMassing` from `attachCause`), `syncUrl`, `runLabel` with the run
date, the block editor's snapping/`freeSpot`/oversize flag, the boundary editor's edge table and "Set the site
area", the pyRevit script's levels and blocks from `layout.json`, and `.layout-sheet`/`.layout-wait` (the manager
sees the plans only once the architect has issued the run; `memo[data-issued-manager]`).

## The route and the stage (16 Nov 2026): the inputs rebuilt after an /impeccable audit

The audit that day (technical 14/20, heuristics 24/40; `.impeccable/critique/2026-11-17T04-06-13Z__ffm-ui-index-html.md`)
found the rail doing three jobs at once (a seven-stop accordion over a Site form of ~18 fields and an Option form of ~40)
while what each stop found landed in the other column. Kai confirmed `docs/ui-route-and-stage.md` and it is built:
- **One field list.** `FIELDS` in `app.js` holds every input once (`on`, `group`/`rowOf`, `type`, `need`, `reads` = the
  checks in `ffm/checks.py` that read it, `ref`, `info`, `ask` {stop, q, who, when}, `figure`, `money`). `SITE_FIELDS`,
  `OPTION_FIELDS` (`layoutOf`), `FIELD_META`, `GUIDE_FIELDS`, `FINANCE_FIELDS` and `ANSWERS` are views of it. A new input
  is one entry there; add its checks to `reads` so the schedule cites the right rules.
- **Manager:** the left column is the route (`renderRoute`, `#guide` is now a `nav.route`): three rows, 01 The site,
  02 The option, 03 Run, done rows carrying their decision. The memo pane is the stage (`renderStage`, `stageHtml`,
  `cardSite`, `cardOption`, `cardRun`, `wireStage`): one card, its input above what it found. `progress()` is the one
  source for what is decided (Run, the route, `syncRunButton`). Entering 02 reads the site and derives an option without
  a button (`enterOption`); the four-figure block edits `guide.mine` in place (`figureBlock`, `setFigure`); "All 21
  figures" keeps Suggested | Mine (`allFigures`); Continue applies the suggestion (`useSuggestion`, which replaced
  `guideUseOption`). The questions the open data could not answer are asked once, at 01 (`askTable(1)`: Community
  Vision, transit area and tier, water and sewer, owner type, buildings staying, land tenure, the front of a corner
  lot) and 02 (`askTable(2)`: developer partner, tenure, site control). After a run the route folds (`showInputs(false,
  false)`) and the memo takes the pane; a route row brings its card over the memo (`guide.over`, Back to R1). The map is
  kept across card renders by its `data-sig`. `guide.loading` became `guide.busy` {lookup, read, suggest, claude,
  schedule}; drafts carry `version: 3`, and an older draft's step 1–7 folds to 1–3 (`stopOf`).
- **Architect:** the left column holds the Site and Option schedules under two tabs (`#rail-tabs`, `setRailTab`,
  localStorage `ffm.rail.tab`): `renderForm` now draws Item | Value | Ref rows (`scheduleRow`, `controlFor`, `refsFor`);
  the Ref is the memo's own A1 count (`refNow`: before a run the engine's count over every rule in force, each layer
  by rule id, checked equal to a run's `memoRefs` on 36 rules). The (i) popovers, `labelHtml`, `renderField` and the
  Edit/Done collapse are gone. Claude lives here only (`renderClaude`, `wireClaude`: `#site-claude` at the Site
  schedule's head, `#claude-schedule-slot` under the district row when the rules have no schedule).
- **Chrome:** the step bar, `#guide-progress` and the walkthrough banner are gone (`--bars-h` 88px); the Walkthrough link
  ends the status line, dotted until seen. The manager's top-bar Run is hidden until a memo exists, then "Run again",
  live only when stale (`.btn-again`). The memo's action bar (`#export-actions`) moves into the title block
  (`placeActions`, called from `placeRunTools`; it must leave the memo before `#memo` is redrawn); Revit is hidden for
  the manager. Reader mode without a run shows "No memo is open" and the site's memos (`renderNoMemo`). Runs listed to a
  person are in revision order (`byRev`). The walkthrough has nine stops; `showTourStep` awaits a stop's `before`.
- Placeholders take `--muted` at full strength (5.8:1).
- The polish pass the same evening (the rest of the audit's list): `.issue-note` and `.stale-band` lost their 3px amber
  side stripe (a hairline and a wash all round); the 10.5px leftovers came up to the 11px floor; the export note has a
  68ch measure; a programme's terms (`dl.found-site.terms`) read in sentence case; the spinners hold still under reduced
  motion; coded values reach a sentence through `optWord(on, key, value)` (the field's own option label, so
  "non-profit society", never `non_profit_society`); `stagePrograms` prints booleans as yes/no; the run pickers list
  R1 first (`byRev`); the wordmark is the page's H1; the manager's Run again goes live the moment the memo is stale
  (`syncStaleBand` calls `syncRunButton`); the mode switch's thumb is re-measured by a ResizeObserver on the top bar;
  Leaflet loads with SRI (`LEAFLET_JS_SRI`, `LEAFLET_CSS_SRI`, cdnjs's own hashes); issue polling runs only while the
  tab is visible. `server.py`: static files carry an ETag and `no-cache` (an edit shows at once, an unchanged file is a
  304), and text (static files, API JSON, run files) is gzipped where the browser accepts it: app.js 421 KB → 126 KB
  on the wire. About 70 lines of CSS the rebuild orphaned (the seven-stop guide, the (i) popovers, the field rows,
  the old stage cards, `.answer-ctl`, `.sg-unsure`) are gone. Left by choice: ES modules (a separate piece of work),
  the 9.5px glyph in the status marks and the mode thumb's width transition (both in DESIGN.md), the chip's #ffe3a6.
- The 17 Nov 2026 critique's four tool P1s (`.impeccable/critique/2026-11-17T07-53-36Z__ffm-ui-index-html.md`):
  - **Edits after a run go stale.** A change at 02 after a run (a figure, "Use these three", an "All 21 figures" row,
    a new derivation) is applied to the option at once (`applyAfterRun` in route-stage.js, `useSuggestion({live:true})`
    in guide.js). So the memo is marked stale, Run again goes live and the route shows the new figures; the band waits
    for the memo while a card is over it (`syncStaleBand`). The replace guard now protects only an option the
    suggestion did not write (`guide.appliedOption`).
  - **Answer 3 at night.** `.answer[data-verdict="plain"]` takes `--panel`: `--paper` was never defined in the tool, so
    the card stayed white under light text. The map's zoom and tooltip take the drawing's `--c-paper` / `--c-drawink`.
  - **Impossible numbers.** The memo's Plate cell reads "no plate fits" instead of a negative width (`plateCell` in
    memo/memo.js), and the Height figure at 02 warns when the storeys at the floor-to-floor need more height.
  - **The route sticks.** `[data-mode="manager"] .inputs-body` is the sticky element (the route inside it was sticky
    in a box no taller than itself).

## The page as ES modules (16 Nov 2026): where each piece of the old app.js lives

`ffm/ui/app.js` (6,000 lines) is now native ES modules, still with no build step; `index.html` loads
`<script type="module" src="main.js">`. The code moved verbatim: every DOM id, storage key and URL parameter is as
before. Older sections that say "in `app.js`" mean the module below. Paths are under `ffm/ui/`:
- `main.js`: `init`, `followLink`, the error handlers. Nothing imports it.
- `core/`: `util.js` (`$`, `h`, `fmtNum`, `pill`, `setStatus`, `toast`, `getPath`/`setPath`, `copyText`); `state.js`
  (`STATIC` and the shared objects `state`, `guide`, `bnd`, `editor`, mutated in place, because a module cannot
  reassign another's binding; a top-level `let` stays in the module that writes it); `api.js` (`api`, `postJSON`,
  `staticApi`); `engine.js` (Pyodide and its shim); `lazy.js` (`loadPaper`, `loadBlocks`, `loadBoundary`, `loaded`).
- `fields.js` (`FIELDS` and its views, `optWord`, `cornerStreets`); `schedule.js` (the architect's schedules,
  `renderForm`, `refNow`, `syncCards`); `files.js` (site and option files, `saveAs`, `markStale`, drafts); `runs.js`
  (`runRules`, `openRun`, `applyCompare`, `rev`/`byRev`, `syncUrl`, `syncRunButton`).
- `route-stage.js` (the manager's route and cards: `renderRoute`, `renderStage`, `cardSite`/`cardOption`/`cardRun`,
  `wireStage`, `progress`, the Leaflet map); `guide.js` (`guideLookup`, `guideReadSite`, `guideSuggest`, `useSuggestion`).
- `memo/`: `memo.js` (`renderMemo`, `renderQuiet`, `renderNoMemo`, `placeRunTools`, `refOf`), `answers.js`,
  `clauses.js`, `ledger.js`, `side-by-side.js`, `changes.js` (What changed).
- `figures/`: `common.js` (palette, context, labels), `plan.js` (`figPlan`, and the boundary editor's handles and
  toolbar), `section.js`, `fig3d.js`, `cards.js` (`renderFigures`, `wireFigures`, the sheets, the mass placement,
  `renderPreview3D`).
- `revit.js`, `tour.js`, `issue.js`, `claude.js`, `modes.js` (`setMode`, `showInputs`, `setView`, the step strip).
- Loaded with `import()` on first use, so the manager's first load (28 modules) does not carry them:
  `editors/blocks.js` (the block editor), `editors/boundary.js` (its wiring and Use this boundary), `paper.js`
  (`paperDocument`, PDF, Print). Code that runs only while an editor is open calls it through `loaded`.

A new function goes in the module of the part it belongs to; import what it uses, and export it if another module
calls it. `tests/test_ui_modules.py` checks that main.js reaches every module, that every named import is exported,
and that the lazy modules are never imported statically. `server.py` serves the module folders (`MODULE_DIRS` in
`STATIC_PATH`). `pages.py` finds the modules from main.js (`module_graph`) and writes an import map that names each by
a hash of its own contents (`import_map`), so a deploy changes the URL of exactly the modules that changed and a
cached old module never runs beside a new one. One fix came with the split: `paperDocument` read its section
numbers before it declared them, so PDF and Print threw "Cannot access 's' before initialization" on every run with
money (the committed app.js had it too); the numbering now comes first.

Three defects found while testing the split, fixed the same day (none caused by it):
- Yards larger than the lot: `massing.build` clamps the equivalent-rectangle envelope at zero and warns which yards left no plate (609 Heatley Ave: RT-3's 20 m rear yard on a lot 15.2 m deep gave a -6.6 m envelope, a negative FSR in the memo and nine negative `<rect>`s per memo); `layout._plate` never takes a negative plate and the sheets' scales never divide by zero (`tests/test_layout.py`, `ShallowLot`).
- What the tool does when the yards leave no envelope (Kai's choice, 17 Nov 2026): `checks.district_setbacks` returns uncertain with `values.no_envelope` when the yards (at least the schedule's) leave no plate on the lot as fronted (`lot_as_fronted`). Its finding offers the corner lot's other street as the front with its numbers (`other_front`; offered, never switched), a lane behind, and the Director's variance (`affordable_variance`, s.3.1.2.21, an open item, never assumed). `engine.counts_outright` lets that result make the outright answer "not yet confirmed" (609 Heatley Ave read "yes" at FSR 0.60 with no plate). The suggester lists the same words as its `yards` item. RT-3's lane clause (`rear_yard_lane_reduction`, s.3.1.2.17) takes the distance to the lane's centre line off the rear yard where `site.context.lane_behind` is true: `context.lane_to_centre_line_m`, else `checks.LANE_TO_CENTRE_LINE_M` = 3.05 m (half a standard 6.1 m lane, a declared placeholder). The page asks "A lane behind the lot?" at 01. The page's "Which street is the front?" now sets `site.front_face {street}` instead of swapping frontage and depth. The swap had left the parcel polygon 11 m off the envelope. `boundary._road_frontage` counts a road only within 45° of an edge's normal, so `front_face {"street": "Keefer St"}` turns the lot (`tests/test_suggest.py`, `YardsLeaveNoEnvelope`).
- `paperDocument` (`paper.js`) prints "3 Compared with…" before "4 The money", as numbered; the template had them the other way round. Refs (A1…) unchanged.
- Static build: `loadStaticRun` (`core/api.js`) asks for `diff.json` only when `data/runs.json` lists the run with `has_diff`, so a base run logs no 404.

## The lot as a polygon (11 Nov 2026): odd sites, the parcel survey, the boundary editor

- `ffm/parcel_shapes.py` (written by a survey agent, reviewed): shape metrics and a class for one parcel
  polygon (rectangle, near_rectangle, trapezoid, l_shape, flag_lot, irregular, multi_part), a `confidence` from
  nudged re-runs and an `alternative`. `evals/parcels/` holds the survey of all 99,680 City parcels
  (`shape-survey.json`: 89.7% rectangles, 3.4% irregular, 2.0% trapezoids, 0.2% L shapes, 41 flag lots, 2
  multi-part; its README has the thresholds and what surprised the survey), `uncertain.json` (the 40 parcels
  the classifier is least sure of, thumbnails included, `label` and `labels_by` null for a person; since 12 Nov
  2026 every one is a taxable lot with an address, checked against the City's tax report, zoning and parks
  datasets and the rapid-transit lines and stations, so parks, rights-of-way, strata plans, air-space parcels,
  station land and untaxed remnants are kept out; the eighteen the first set held are listed in the file and the
  README), and
  `label.html` (built by `make_label_page.py`: a page to label them in a browser and download labels.json; the
  draft in the browser is keyed by site_id, so labels made before the refill carry over).
  The 53.6 MB export and the fetch/survey scripts stay outside the repository; the README says how it was run.
- `ffm/boundary.py`: `lot_ring(site)` gives the lot's outline in the lot frame from `site.boundary_m` (drawn in
  the tool) or `site.parcel.polygon_lonlat` placed in the site's context frame (`osm.center`, `frame.
  x_axis_bearing_deg`, `snapped_m`, reconstructed as `osm.build` made it) or, without a frame, turned so the
  frontage runs along x with the street side assumed. `inset(ring, setbacks)` moves each edge inward by its
  kind (front faces the street, rear faces away, side otherwise), dropping edges that collapse (acute tips,
  short edges); `largest_rect(polygon)` finds the plate box on a 0.5 m grid, a cell counting only when inside
  at its top and bottom edge so the box never overhangs a slanted line. `tests/test_boundary.py`.
- `massing.build`: with a ring, `lot` carries `polygon` (the ring), `corners` (simplified, what a hand would
  draw), `bbox`, `source` (parcel | drawn), `frame`, `polygon_area_m2`, `shape` and `note`; `envelope` is the
  inset polygon with `box` {x, y, w, d, area_m2}, and the masses stand in the box (`plate_cap` = its area, a
  warning when the plate exceeds it). A polygon area more than 5% off the recorded site area is a warning
  (1010 Expo: the parcel is 2,690 m² in the context frame against the 3,908 m² the application implies; the
  site file now carries the City's ring and says so). Rectangular sites are unchanged (no `bbox`, no `box`).
  `massing.svg`, `layout.svg_site_plan` and the UI's FIG 01, FIG 02 and the 3D view draw the polygon, the
  envelope and the dotted plate box on the polygon's own extent.
- The lookup records `parcel.shape` (class, note, confidence) for a found parcel; the manager's stage says it
  on the Lot line.
- The boundary editor (architect mode, FIG 01 plan, `bnd` in app.js): "Edit boundary" puts handles on the lot's
  corners (`lot.corners`); drag moves one, a square on an edge adds one, Delete removes the selected, the arrow
  keys nudge 0.5 m; "Use this boundary" writes `site.boundary_m` (site dirty, Save site as… keeps it) and
  rebuilds the massing, the layout and the sheets through `POST /api/layout` (`rerenderFigures`); "Back to the
  parcel" clears it. The next run reproduces the drawn lot and the memo says "boundary drawn by hand". The
  handles are wired to the SVG each time it is refitted (`wireBoundaryCanvas` from `fit`), because a refit
  replaces the element.
- Labelled (15 Nov 2026): `evals/parcels/labels.json` is Kai's pass over the 40 (33 classed, 4 "other", 3 blank,
  39 frontage edges). `score_labels.py` and `score_frontage.py` beside it score the classifier and the frontage
  rule; the labels moved the near-rectangle line to 0.88 and added the five-cornered convex trapezoid (8 → 21 of
  33 right; the frontage rule 35 of 39, the four misses corner lots where Kai put the front on the other street
  with nothing in the geometry to say so, so `lookup.street_bearing` now names the `cross_street` of a corner
  lot and the site's notes ask which side is the front). `uncertain.json` is frozen as the labelled set. The L
  rule is not settled by the labels (one of ten L guesses confirmed). Which of 2,712 and 3,908 m² is the Expo development
  site is a question for a person.

## The block editor rebuilt (17 Nov 2026): a grid, the program beside the plate, a suggested plan, linked cores

Kai found the editor clunky; `editors/blocks.js` was rewritten (the section below describes the first version).
- **Grid.** `option.layout.grid` {bay_m, divide}: the bay is wall to wall (6, 7.5, 8 m or 3 to 12), `divide` 1, 2 or 4
  (walls on whole, half or quarter bays), counted from the plate's left edge (`layout.grid_of`; the plate record
  carries `grid`). With a grid `layout.solve` gives a unit the nearest whole number of modules that keeps it at or
  over the BC Housing minimum with partitions (`min_gross_m2_each` on a program block), else the next module up;
  `place_zones` then reads `undersized` against that minimum, not the gross. `option.layout.cores` [{x, y, w, d}]
  stands the given cores on every floor and the runs go round them. Neither key: the layout of 3 Nov, unchanged.
- **Editor.** The program (`programHtml`, `programTracker`) sits beside the plate with placed and left to place; a row
  is dragged onto the plate (`placeAt`: the strip under the pointer, the nearest free place on the module) or clicked
  (`freeSpot`). A press on a block selects and drags in one gesture; walls go to a neighbour's wall within 0.4 m, else
  the module; a block dropped on the program is removed. Any change to a core is copied to every floor (`syncCores`,
  through `commit(core)`). `suggestPlan` asks the engine for a plan on the grid, round the cores once one was moved
  (`editor.coreMoved`); the editor opens on one when the option has no zones. Undo (`snapshot`, Ctrl+Z), Repeat this
  floor above, Clear the plates (cores and corridors stay). Apply writes `layout.zones` and `layout.grid`. A check's
  redraw waits for a drag to end (`editor.dragging`, `pendingRender`), and stale replies are dropped (`editor.seq`).

- **Changing a block's program, adding a level (same day).** The selection line's name is a select (`#ed-kind`): the
  block becomes another program where it stands, a unit taking that unit's width on the grid. `layout.capacity(site,
  massing, outright)` (in every layout record as `capacity`) gives the FSR room: against the rezoning policy's benchmark
  FSR where one fired, else the outright maximum, `fsr_limit` None with neither; `levels_room` is how many more plates
  fit (998 E 19th Ave what-if: FSR 2.49 of 3.0, one level). "+ Level" (`addLevel`, live only with room, or with no limit
  in the rules) adds a storey with the cores and corridor of the level under it; `withLevels` sends storeys, a plate more
  of `gfa_m2` and `residential_gfa_m2` and a floor more of `height_m` with every check, so the plate stays; Apply writes
  them into the option, redraws the Option schedule and marks the memo stale. Committed `layout.json` files predate
  `capacity`; the editor reads it from its first check.

- **Two fixes the same day.** (1) The boundary editor on a lot turned to a chosen front (`site.front_face`): the
  handles are in the turned frame the plan is drawn in, `site.boundary_m` is kept in the frame as found, so
  `editors/boundary.js` turns a saved ring on the way in (`toShown`) and back on the way out (`toStored`, the inverse of
  massing's `lot.orientation`; `boundary.unapply_orientation` is the engine's twin). Before, the shown ring was saved as
  it was and turned a second time: the lot jumped on Use this boundary. A boundary saved by the old code is wrong in the
  site file; "Back to the parcel" clears it. `tests/test_boundary.py`, `DrawnOnATurnedLot`. (2) Plans by program has a
  floor picker (`planFloor`, `floorPlanHtml`, `refreshPlanFloor` in `figures/cards.js`): Overview is the engine's sheet
  (ground, typical, top), any other button draws that floor from `layout.floors` in the page; the block editor's checks
  redraw it and write the sheet into `.plans-overview`.

- **The architect's own blocks, the plate's shape, the site behind it (17 Nov 2026, later).** Three block kinds no
  program asks for (`layout.EDITABLE_BLOCKS`): `design_space` (a lobby, an atrium), `commercial`, and `void` (a cut-out:
  open to below, a notch, a courtyard). They are measured and drawn, never short; a `void` is not floor area, so it
  comes off the floor area `layout.capacity` reads the FSR on (`void_m2`) and is never spare. Commercial is not counted
  toward `non_residential_gfa_m2`. The plate: `option.massing.width_m` / `depth_m` (`massing._given_plate`) set its
  dimensions, kept inside the plate box with a warning; without them the plate is GFA over storeys as before. In the
  editor: Plate W × D inputs and two dark handles on the plate's right and far edges (`setPlate`: width to the module,
  depth to 0.5 m, the program laid out again, cut-outs that still fit kept by `suggestPlan`), `withPlate` sends the
  dimensions and the floor area they give with every check, and Apply writes `massing.width_m/depth_m` and
  `gfa_m2` = plate × storeys less the cut-outs (a cut-out pins the plate's dimensions first). A plate is still a
  rectangle everywhere (massing, sheets, Revit): another shape is that rectangle with cut-outs. The canvas draws the
  site behind the plate (`viewOf`, `contextSvg`, from `figures/common.js` `siteContext`): streets, neighbours, trees, the
  property line dash-dot, the setback envelope red; the "site context" box (localStorage `ffm.ed.context`) puts it away
  and the plate fills the canvas again.

- **North up (17 Nov 2026, Kai: "plan needs to show north as up always").** FIG 01's plan (`figures/plan.js`) and the
  block editor's canvas are still drawn in the lot frame (the street along x) but turned as a whole so north is up the
  page, wherever the context gives the bearing of the x axis (`ctx.osm.bearing`): `turnOf`, `turnFrame` and `upright`
  in `figures/common.js` (the rotation, the larger frame and the `.plan-turn` group, and labels kept readable). The
  scale bar and the north arrow stay level. Pointers are read in the turned group's coordinates (`loc` in the block
  editor, `toLot` in the boundary editor). A site with no context frame has no bearing and stays street-down. The
  engine's own sheets (the Plans by program overview, the code site plan, the PDF's figures other than FIG 01) are
  still drawn with the street at the bottom, as are the floor picker's plans.

- **Turning the mass (17 Nov 2026).** `option.massing.angle_deg` (counter-clockwise in the lot frame, about the plate's
  centre; `massing._given_angle`, `_turn`) turns the proposed mass on the lot by any angle; the older `rotate` flag is
  still the quarter turn that swaps width and depth. The mass's `footprint` is then the turned outline (FIG 01's plan,
  the 3D view, `massing.svg`, the code site plan and the Revit masses draw it), with `angle_deg` and `plate_origin` (the
  plate's front-left corner before the turn); the plate and every block on it stay in the plate's own frame
  (`layout._plate` reads `plate_origin`, the layout's `plate.angle_deg` says it is turned), so a turn moves no block.
  Nothing is clamped: corners past the setback envelope are a massing warning. In the block editor: Turn ⟲ [°] ⟳
  (`setAngle`, 15° a click), the plate, grid and blocks in one group (`.ed-mass-turn`) turned over the site context,
  pointers read in that group; Apply writes the angle. FIG 01's "Place the mass" has a Turn (°) box and no longer drops
  the plate's `width_m`/`depth_m`. Not turned: the Plans by program sheets and the floor picker (the plate's own frame,
  by design), and the Revit script's floor blocks from `layout.json` (the masses turn, the blocks do not yet).

- **Five fixes from a three-architect run of the block editor (23 Nov 2026; a simulated review, on 998 E 19th Ave).**
  (1) `layout.capacity` also carries `height_m`, `height_limit_m` (the benchmark's upper height where the policy fired,
  else the outright maximum), `height_from` and `height_with_one_more`; the editor says an FSR or height overrun under
  the plate (`oversOf`, `.ed-over`), in the plate and add-level status lines and on the + Level tooltip. Nothing is
  blocked. (2) `commercial` zones count toward the non-residential program (`place_zones` shortfall, `_check`, the
  editor's `programTracker`). (3) The editor's grid defaults to quarter bays (`editor.divide` 4), so a studio is 4.5 m
  and a one-bedroom 6 m on a 6 m bay; a unit's program row shows the area it is drawn at. (4) `place_zones` adds one
  `no_elevator` geometry problem where a building over `WALKUP_MAX_STOREYS` has a floor with no core at least
  `ELEVATOR_CORE_M` (5 m, a declared placeholder) wide and deep. (5) A block added by click or Enter with no free place
  is not added (it used to land on the front-left corner over what stood there). Still open from that review: stepped
  massing, unit depth and daylight, naming and typing a block's size, copy and mirror, the editor closing on Run, the
  plate drifting after Auto with an added level, "Suggest a plan" in messages against the "Suggest a grid plan" button.

- **The rest of that review (23 Nov 2026).** (a) *Stepped massing.* The editor's "Step back the upper floors" (`setStep`,
  `rebuildSteps`, `editor.steps`: one entry {from_level, front, rear, left, right}) draws the step as cut-outs marked
  `step` along the named sides of every floor from that level up, shortens those floors' corridors (the zone keeps its
  own length in `full`), and takes the blocks standing in a strip off (back to the program). New blocks on a stepped
  floor are sized for the shallower strip (`bandsOf` gives `frontD`/`rearD`, `fitBand`). Apply writes
  `option.massing.steps`; `massing.build` then gives the proposed mass `tiers` (each its own outline, turned with the
  mass), which the 3D view stacks (`fig3d.js`). The floor area a step takes off is the cut-outs', so the FSR follows.
  The section, the elevations and the Revit masses still draw the unstepped box. A side step that meets an end stair
  is an overlap for the architect to resolve (the cores are the same on every floor). (b) *Daylight.* `layout.daylight`
  (in every layout as `daylight`): homes deeper than `UNIT_DEPTH_MAX_M` (10 m, a declared placeholder) from their
  window wall, and homes with no wall on a plate edge or a cut-out; conditional, never a failure; a note in the
  layout's warnings and a line under the plate. (c) A block takes a `name` (kept by the engine, drawn on the plans) and
  a typed width and depth. (d) Duplicate (Ctrl+D) and Mirror this floor (cores stay). (e) A re-rendered memo reopens an
  open editor on its floor in architect mode (`editor.resume`, `openEditor(resume)`). (f) Auto returns to the plate
  there was before one was set (`editor.base.auto`), so an added level no longer carries a stale plate. (g) Messages
  say "Suggest a grid plan", as the button.

- **Unit widths and proportions (23 Nov 2026; figures Kai accepted as placeholders).** `layout.UNIT_MIN_WIDTH_M` (studio
  4.0, one-bedroom 5.5, two-bedroom 7.5, three-bedroom 9.5 m along the window wall) and `UNIT_DEPTH_RATIO_MAX` (2.5: a
  home at most that many times as deep as wide). The solver's `unit_width` never sizes a home under either, with or
  without a grid (a walk-up's through homes are exempt); a program block carries `min_width_m`; the editor's `unitW`
  does the same. `layout.proportions` (in every layout as `proportions`) counts homes drawn narrower or more slender by
  hand: conditional, a note in the warnings and a line under the plate, never a geometry failure; the selection line
  says it for the block in hand. This changes the memo's own plan on deep plates (strips over about 10 m), so committed
  runs on such plates differ from a fresh run until they are regenerated. A home drawn by hand narrower than its minimum is also a `narrow` geometry problem in `place_zones` (it counts in Apply and in the memo's open item), the depth ratio stays a note. Of the committed runs only `375-glen-drive/as-proposed` and `375-glen-drive/first-run` hold homes under these widths (strips of 11.85 and 11.06 m); `as-proposed` was regenerated the same evening with the rest of the tree (a fresh run matches it file for file: studios 4.74 m, one-bedrooms 5.5 m, two-bedrooms 7.5 m, three-bedrooms 9.5 m, 144 of 163 homes); `first-run` is that site's frozen first revision under the earlier rules and is left as it was made. On a strip past 12.5 m the depth ask alone
  makes a studio as wide as a one-bedroom; the daylight note says the plate is too deep.

- **More of the block editor's open list (23 Nov 2026, late).** A block's `name` is carried onto a fresh plan's nearest
  block of the same kind on the same floor (`suggestPlan`). "Fit the plate to the turn" beside the turned-mass warning
  (`fitTurned`): the largest plate of the present proportions that stands inside the setback envelope when turned, at
  the middle of the plate box (`editor.anchor` = "centre", written as `option.massing.anchor`; a plate against a corner
  of the envelope puts a corner out at any angle). "Export DXF" (`dxfOf`): every floor's plate and blocks as closed
  polylines, a layer per block kind (`FR-…`), names and areas as text, metres, the floors side by side; made in the
  page from the editor's own state, so it needs no run. FIG 02's section cuts a stepped mass tier by tier
  (`figures/section.js`). The floor picker's plan is north up (`floorPlanHtml`: the site's bearing less the mass's own
  angle). Real mouse drags on the turned, north-up canvas were tested (a block dragged off onto the program, a studio
  dragged on). Still open: shadow and separation distances; a column grid in both directions and the parkade; the
  elevations and the Revit script for a stepped or turned mass (the Revit script cannot be tried without Revit); more
  than one step-back; comparing massing options inside the editor (runs compare in the Side by side card).

- **The last of the block editor's open list (24 Nov 2026).** *Step-backs:* `editor.steps` holds one a level (`stepAt`
  gives the deepest inset a side at a level; the form adds or replaces, each has Remove); the elevations draw a stepped
  floor in from the face below (`layout._step_insets`, from the cut-outs marked `step`). *Options to compare:* "Keep as
  an option to compare" stores the plan with its plate, turn, steps and levels (`editor.variants`, for this site and
  option, in the page only) and a table sets them beside what is on the plate now; Restore brings one back. *Shadows
  and separation:* the "shadows" box draws the mass's shadow at the equinox at 10 am, noon and 2 pm daylight time
  (`shadowsOf`: one box of the full height on flat ground, Vancouver's hour angles, the site's latitude; a first
  reading, not the City's shadow study); the status line gives the distance to the nearest neighbouring building and
  lot line (`ringGap`). *Structure and parking:* the canvas draws the grid across the plate too, with a column where
  the bays meet, and a "Parkade, a first count" line (stalls at the layout's 30 m² each, the levels that takes under
  what the setbacks leave, a 24 m ramp a level at 12.5%, stalls a bay at 2.6 m): placeholders, nothing is checked
  against them. *Revit:* `revit/ffm_massing_pyrevit.py` builds a stepped mass tier by tier (and its floor plates on
  the tier's outline), turns the floor blocks with a turned mass, names a block by its `name`, and builds nothing for a
  cut-out; it compiles, and has NOT been run in Revit since: run it on a stepped or turned scheme before relying on it.
  A lane-side step-back meets the cores where they stand on that edge, an overlap for the architect to resolve.

- **Project north, and FIG 01's two switches (24 Nov 2026).** Kai: a plan turned to true north stood 1.6° off the page
  on 375 Glen Drive and "looks weird"; "the plans should always show project north". `projectTurn(bearing)` in
  `figures/common.js` is the quarter turn nearest true north: FIG 01's plan, the block editor's canvas and the floor
  picker's plans are turned by it, so the building stays square to the sheet, and their north arrows show true north
  tilted by what is left (`northArrow(.., bearing - turn, ..)`). This replaces the true-north-up of 17 Nov. FIG 01's
  head has two switches, held in `VIEW3D` and read by both its views: **Shadows** (`sunShadows`, `massParts` in
  `common.js`: the equinox at 10 am, noon and 2 pm, the stepped mass tier by tier, on the ground in plan and in the
  axonometric; a first reading) and **Program** (the axonometric draws every floor's blocks as boxes in their tones in
  place of the plain mass, turned with it, the outright mass left out so the colours show; the plan draws the ground
  floor's blocks; a key under the drawing). `BLOCK_TONE` / `BLOCK_WORD` in `common.js` are the tones and words. The
  editor's shadows use the same function.

- **A second architects' run, and its fixes (25 Nov 2026; simulated, on 375 Glen Drive, 15 storeys).** *Way in and out:*
  the title block's action bar has "Massing and plans" (`#open-editor-btn`, architect only; wired in `wireSheets`),
  which goes to FIG 03 and opens the editor (retired 8 Dec 2026: Edit blocks in the Drawings' bar is the one way in);
  a run brings the page back to the editor (`openEditor(resume)` scrolls);
  "Apply and run the rules" does both in one. *Chrome:* the toolbar is the floors (labelled "Floor · homes", a red dot
  for a floor with a problem), + Level, Plate | Site, Undo and Suggest, over three folds (`details.ed-group`: Plate,
  grid and turn; Options to compare; Step back the upper floors; open state in `editor.groups`). What the editor says is
  said in a line over the plate too (`say`, `#ed-msg`). The status box lists failures, then conditionals, then the
  exits, with separation, parkade and adjacency folded. The program panel scrolls by itself. *View:* `editor.zoom`
  "plate" (default: the plate with a margin of the site round it, 44% of the canvas where it was 18%) or "site".
  *Step-backs keep the homes:* `rebuildSteps` makes the homes and rooms on a stepped face shallower and as much wider
  as their area needs, closes them up along the strip past the cores, and takes off only what no longer fits (`pre`
  keeps what each was; 134 homes became 130 where 43 blocks were taken off before). *Counts* in the plate and grid-plan
  messages are read from the plates after the step-backs. *Engine:* `place_zones` gives rounded neighbours 2.5 cm of
  grace (the memo's own plan opened with two overlaps); `_square_small_rooms` (ROOM_MIN_WIDTH_M 2.4, a declared
  placeholder) gathers neighbouring rooms narrower than that into one width, one behind another, each keeping its area
  and the first the strip's outer face, and a narrow room alone takes a corner of its wide neighbour, which becomes
  two rectangles; homes and structure are not touched. The two 375 Glen Drive runs that held such rooms
  (`as-proposed`, `what-if-chf`) were regenerated: only their layout, plans, axon and memo.html changed.

- **Block editor, third architects' run (25 Nov 2026, 1010 Expo Blvd 12-storey point tower).** A program block dropped on any white area takes that free place (`gapAt` / `fitGap` / `bestGap` in `ffm/ui/editors/blocks.js`; its width runs along the plate edge or cut-out the place stands on), and a new block is never laid over another: with no place that holds it, it stays in the program and the editor says so. Blocks are labelled w × d; a point tower's program rows say "sized to its bay". A third plate handle (round, at the plate's front-left corner) moves the plate inside the plate box; it is carried as `massing.anchor: front-left` with `dx_m` / `dy_m` (`editor.shift`, in undo and the kept options), and an anchor picked in the editor zeroes the shift. The street side of the plate is named; grid lines are numbered from the left of the page. A step-back's edge is a window wall for the width and proportion checks (`_wide_deep(..., voids)` in `ffm/layout.py`), and a home a step-back would refit past 2.5:1 goes back to the program. The plate message gives one FSR (net of cut-outs) and says when a new plate size changed the building type and what that cost in homes. Not verified in the browser: moving a plate that is also turned (`angle_deg`), and a tower with a podium.

## Phase 4 (3 Nov 2026): the block editor over the solver

- Engine: `layout.solve()` returns `place_zones(...)` when the option carries `layout.zones` ({"0": [{block, x,
  y, w, d, accessible?}], "1": …}): nothing is moved, every zone is measured (area, side), the rules are read
  back as before, and `geometry` lists what broke (`outside` the plate, `overlap` between zones other than
  corridor × core, `undersized` unit under its gross area, `no_corridor`, `no_core`, `bad_zone`); `shortfall`
  is the program still lacking, extra units a warning. `edited: true`, `derived_from` names the zones, the
  memo section says "Placed by hand in the block editor"; `zones_of(L)` is the solver's placement in that form.
  `tests/test_layout_editor.py`.
- Server `POST /api/layout` {site, option, as_of} → {layout, sheets, massing} (nothing written); the shim's
  `ffm_layout` does the same in Pyodide, so the editor works on the web too.
- Tool: "Edit blocks" on FIG 03, the architect's tool: always rendered, hidden in manager and reader modes by
  CSS (`[data-mode="manager"] #edit-blocks`), so a mode switch after a run shows or hides it without a
  re-render (a JS gate at render time once left the architect without it); leaving architect mode closes an
  open editor; the figure head wraps so the button is not pushed out of the 400 px column (`openEditor`,
  `renderEditor`, `wireEditor`, `checkPlacement`,
  `applyEditor`): floor buttons, Add a block, the plate as an SVG canvas; click selects, drag moves, the right
  and bottom handles resize, arrows move 0.5 m (shift 2 m), Delete removes; "to floor" moves a block; a unit
  can be marked accessible. Every change is debounced 350 ms into `/api/layout`; the status lists what broke
  on this floor and the counts; the axon, stacking, elevations and site plan redraw from the same check. "Apply
  to the option" writes `state.option.layout.zones` (dirty, saved with the option; Run the rules reproduces it);
  "Back to the solver's" clears it. The plate's edges clamp the drag; the engine still reports `outside` for
  zones that arrive by file.

## Phase 3 of the workflows proposal (3 Nov 2026): the architect's first layout

- `ffm/layout.py`, standard library, deterministic. `blocks(option, ledger)`: units by type at the BC Housing
  minimum net areas (layer D) plus the suggestion's 10% design allowance and an 8% partition allowance
  (`LAYOUT_ASSUMPTIONS`, declared); non-residential from the option; amenity 1.5 m²/unit (at least 40 m²);
  services 40 m² plus 1 m² per bicycle space; parking 30 m² per stall below grade, reported not placed.
  `ADJACENCIES`: seven rules in plain words (non-residential on the ground floor facing the street; amenity on the
  ground floor by the entry; services on the lane side; one core bay at the centre; units both sides of the
  corridor; three-bedroom units lowest; accessible units nearest the core), overridden or extended by
  `option.layout.adjacencies` (matched by id). `solve(site, option, ledger, massing)`: the proposed mass's plate
  (`plate_width_m` × `plate_depth_m`, `storeys`) gets a 1.8 m corridor and a 7 m core bay per floor and four runs
  (front/rear × left/right); the ground floor takes the other uses first (a hall may run through to the lane);
  every unit is placed whole in the first run with room, family units bottom up to studios at the top, the
  accessible ones first; what does not fit goes to `shortfall`, never squeezed; spare run length is drawn white.
  `adjacencies` are read back from the zones as pass / conditional / info with a note. A plate under 9.8 m deep
  is single-loaded and says so. `L["outright"]` carries the schedule's maximum FSR and height for the elevation.
- Five sheets as SVG (`svg_stacking`, `svg_plans` with the ground, a typical and the top floor, `svg_elevations`
  front and side with a window per unit, `svg_axon` oblique stacked floors, `svg_site_plan` with the yards
  dimensioned, the envelope, the footprint, tree barriers where `site.context.trees` has positions, and a
  table against the schedule); `sheets()` returns them, `write()` puts `layout.json` and the five beside the
  ledger; `markdown()` is the memo's "Layouts derived from the option" section (`memo.html_page` now inlines
  any SVG in its `svgs` dict). `python -m ffm run` writes them; the server's `do_run` and `run_payload` carry
  `layout` and `sheets`; the static build runs the solver in Pyodide (`ffm_run` returns them) and fetches the
  files for committed runs. The tool shows FIG 03 Plans by program (Plan | Axon tab) with the rules as a list,
  FIG 04 Stacking, FIG 05 Elevations, FIG 06 Code site plan (`renderSheets`, `wireSheets`); the Revit sheet
  numbers after them; the paper memo has Figures 3 to 6. Tests in `tests/test_layout.py` (overlaps, counts,
  rules, SVG well-formedness, determinism, an override, the shallow corner lot).
- Flow fixes from the 3 Nov audit of all three modes: in manager mode the four step links give way to the
  guide's own progress (`#guide-progress`, "Stop n of 7 · title · k done"); the guide's stops are now 5 Money in
  (land, equity, other grants, before the run) → 6 Run the rules (the four answers as a list, Run again) → 7
  Issue, so one run answers everything; after a run on a stacked (≤1100 px) window the page scrolls to the memo;
  the architect's forms start folded on a stacked window; the export bar shows four actions and folds the
  three file formats behind "More formats"; the key box and the proposal box lost their 3 px side tab (a
  hairline and a faint amber wash instead); stop heads and inputs reach 40 to 44 px under a coarse pointer.

## Phases 2 and 6 of the workflows proposal (3 Nov 2026)

Phase 2, the cost layer and the pro-forma:
- `rules/f_assumptions.json` is **layer F**: seven dated, cited assumptions with the check `assumption`
  (always `info`; the ledger carries them, the stamp covers them, `engine.LAYER_ORDER` ends in F). Hard cost
  base $4,693/m² from the Province's Class D estimate for its standardized designs (Aug 2024; the catalogue is
  2- to 4-unit wood frame, so the source's `verify` says a six-storey figure should replace it); escalation
  from Statistics Canada table 18-10-0289-01 (Vancouver, residential, division composite, 2023=100; the
  observations sit in the rule params and are kept out of the ledger values); soft costs 25% and contingency
  10% (placeholders, `source.placeholder: true`); land nominal where the owner is a church, a society or a
  government, else entered; the Bank of Canada conventional 5-year rate (6.19%, series V80691335) with CMHC MLI
  Select's 1.10 coverage ratio and a 40-year amortization; CMHC rents (October 2025 survey: two-bedroom $2,363,
  all units $1,963, vacancy 3.7%; the other bedroom types are null until typed from the data tables), RGI at
  30% of an income taken at half the fund's limit (placeholder), the $500 shelter rate; operating $6,500 and
  reserve $600 per unit (placeholders). Nothing in it is invented silently: a placeholder says so in the memo.
- `ffm/proforma.py`: `build(site, option, ledger)` is arithmetic over layers F and E read from the ledger.
  Capital = hard × escalation + soft + contingency + land; the escalation uses the last quarter published by the
  run date (`BCPI_PUBLISHING_LAG_DAYS` = 120, so a memo as of 23 Oct 2026 uses the second quarter's index);
  revenue by tier from `rent_tiers_units`; NOI less vacancy, operating cost and reserve; funding = the CHF
  provisional grant (when targeted) + `option.finance.equity_cad` + supportable debt (NOI over the DCR at the
  mortgage constant); the gap; a verdict **likely / unlikely / unsure** (gap ≤ 0; gap above 15% of capital,
  `GAP_UNLIKELY_SHARE`; or a missing land price, floor area or an assumption not in force). `lines` carry every
  figure with its rule id, note and placeholder flag. `markdown(pf)` is the memo's section "4. Does the money
  work? (feasibility grade)". The option's `finance` block (land_cost_cad, equity_cad, other_grants_cad) is the
  manager's; the Option form has a Finance group. The real funder-ready what-if reads unlikely: $45.7M capital,
  $25.4M funding, a $20.3M gap. `tests/test_proforma.py`.
- `python -m ffm refresh [--write]` (`ffm/refresh.py`): fetches the StatCan series through the WDS
  (`getDataFromCubePidCoordAndLatestNPeriods`) and the Bank of Canada Valet series, reports moved / current /
  unreached, lists what is by hand (the Class D PDF, the CMHC tables, the placeholders), and with `--write`
  appends a new dated version (never edits one). `plan()` and `apply()` are pure; `tests/test_refresh.py`.
- `python -m ffm proforma --site … --option … [--as-of] [--json]` prints it; `run` writes `proforma.json`
  beside the ledger and the memo picks it up; the server's run payload and the static build carry `proforma`.
- The tool: a fourth answer card "Does the money work?" (`answerMoney` in `app.js`; verdict, the four lines,
  "Every line and its source" folded) in Summary and Detailed; the paper memo's answers table gets a row; the
  guide has **seven stops** (6 is Pro-forma: the five lines from the run, the three finance inputs, "Run again
  with these"; 7 is Issue).
- The money's words (17 Nov 2026, Kai): the key `verdict.word` stays likely / unlikely / unsure in `proforma.json`,
  but nothing a person reads says "Unlikely" any more. `proforma.VERDICT_WORDS` shows "unlikely" as **Needs more
  sources** and `proforma.next_step(pf)` adds a line for the development manager (more sources as well: other grants
  with CMHC's Affordable Housing Fund named, equity, a land contribution, a partner; then enter them and run again;
  for an "unsure" gap inside 15% with the land settled, "another source, or firmer placeholders"). The tool mirrors
  both (`MONEY_WORD`, `moneyNext` in `memo/answers.js`; the paper memo uses them) and the card reads
  `conditional`, no longer `fail`. The committed memos were rewritten with `python -m ffm memo --out <run>` (the
  ledgers untouched); home, case, how and who say "Needs more sources". An option with a floor area but no homes
  entered reads **unsure** ("no homes entered, so there is no rent, debt or grant to set against the capital cost",
  the unit mix left to a person) before any gap is read, and gets no next step: Expo as permitted had read a 100%
  gap as "unlikely". Its committed `proforma.json` was rebuilt from its own ledger and massing (only the verdict
  moved; the other six runs rebuild unchanged).
- The architect's money folds (17 Nov 2026, Kai: "too long … more of a developer's thing"): answer 4 keeps its
  verdict and puts the next step, the four figures, the reasons and the line table behind "Show the pro-forma ·
  capital, funding, gap" (`details.money-more`); the choice is kept (`ffm.architect.money`) and ledger layer F
  opens and folds with it (`wireMoneyFold`, `applyModeToMemo`). The line table is folded in every mode now.
- What changed folds the rules that apply to neither run (17 Nov 2026, Kai; `naChange` in `memo/changes.js`: every
  status present is not applicable): between the two Glen Drive runs 52 of 61 rows were districts added since. They
  sit in one `na-fold` row at the foot of the table; a status moving to or from not applicable (family units, fail →
  not applicable) stays in view. `changesPhrase` and the paper memo's comparison count and list the same way.
- Day or night by hand (17 Nov 2026): `#theme-btn` at the end of the top bar, `initTheme` / `setTheme` in
  `modes.js`, `ffm.theme` in localStorage applied by a one-line script in index.html's head; app.css repeats the
  night tokens under `:root[data-theme="dark"]` (brand.css already did for the statuses). The site pages stay dark.

Phase 6, Claude in the loop (the model proposes, a person confirms, the engine decides):
- `ffm/propose.py`, behind `FFM_CLAUDE_KEY` in the environment (never in the repository; `available()` is what
  the server reports at `GET /api/capabilities`; without the key every call raises `NoKey`). The official SDK is
  imported lazily, so the engine and tests stay standard library: `uv run --with anthropic python -m ffm
  propose …`. Model `claude-sonnet-5-5` as the proposal chose for extraction, `FFM_CLAUDE_MODEL` overrides.
  One strict tool per job (`propose_rule_clauses`, `propose_site_facts`): a list of items {key, value,
  confidence, evidence, section, page}; the beta Messages endpoint with `fallbacks: "default"` where the SDK
  knows it, the plain one otherwise; a `refusal` stop raises `Refused`, never silently empty. A PDF goes as a
  document block (cached), an image as an image, text inline.
- `propose_rule(document, district, url)` → a proposal with `source: "claude"` on every item and the call
  logged (model, date, prompt hash, usage, the document's name and sha256, never its bytes); `clauses_from`
  turns the items into engine rules: `cov.<district>.outright_fsr` (`district_outright_fsr`),
  `.outright_height` (with `max_storeys`), `.setbacks` (the new check `district_setbacks`: pass / conditional
  against the option's setbacks), `.site_coverage` (`info_only`). The base maximum is the outright figure; the
  Director's conditional increases travel in the source's `verify` note.
- `propose_site(site, document=None)` sends the site's public fields and the context frame (not the long
  `osm` block) plus an optional survey or plan; items: district, area, frontage, depth, frontage street, corner
  lot, lane behind, the equivalent-rectangle reasoning, easements / buildings / slope / trees notes.
- `python -m ffm confirm --proposal … --by "Name" [--only key,key]`: a person moves a rule proposal into
  `rules/a_zoning_district.json` (a new rule, or a new version of an existing id; the source title names the
  model and who confirmed it and when; `source.confirmed` records the proposal file and the confidence) or a
  site proposal into the site file (`site.confirmed[key] = {by, on, source, proposal, confidence, evidence}`).
  `suggest._district_rule` finds any district's outright and setback rules by check, so a confirmed RT-3
  schedule drives the suggestion (and replaces the placeholder setbacks, citing the rule). `tests/test_propose.py`
  runs it all on a stub model.
- Eval set: `evals/propose/<case>/document.* + expected.json`; `python -m ffm propose eval` scores field by
  field (`propose.score`). The first case is a synthetic RT-9 schedule (not a real district). The real RT-3
  schedule is not in the repo: `bylaws.vancouver.ca` refuses automated downloads, so a person saves the PDF and
  runs `propose rule --from <pdf> --district RT-3 --url <its address>`, then `confirm`.
- A person's own key (3 Nov 2026, "allow users to input their own tokens"): stops 1 and 3 hold a fold "Ask
  Claude …" with a key box (`renderKeyBox`, `KEY_STORE = "ffm.claude.key"` in localStorage, shown as its last
  four characters, "Forget it"). `callClaude(kind, args)` sends the key with each request to the local server
  (`api_key` in the body; `server._key_of` hands it to `propose` and never stores or logs it) or, on the web,
  calls the Messages API straight from the page (`CLAUDE_API`, header `anthropic-dangerous-direct-browser-access`)
  with the request the engine builds in Pyodide (`propose.browser_request`) and parses (`propose.browser_proposal`;
  the shim's `ffm_propose_request` / `ffm_proposal_from_response`). `GET /api/capabilities` says `accepts_key`
  and `writes_rules`. Without the SDK on the machine `propose._send` falls back to `_send_http` (urllib, the
  same request), so `python -m ffm ui` needs no extra package; API errors come back as the API's own words
  (a bad key: "authentication_error: invalid x-api-key", status 502 from the server).
- Stop 1: "Ask Claude about this site"; the proposal renders with confidence and evidence, each field has
  Confirm (a name is required: it goes on the site file), and "Confirm all". Stop 3: "Read the district
  schedule with Claude", open by itself when the stack has no outright schedule for the site's district
  (`list_rules` now carries `check`): a PDF chosen from disk goes base64 to `POST /api/propose/rule` (the server
  passes the bytes to the model and writes nothing but the proposal's log with the name and hash); the clauses
  render with their quotes; "Confirm all into the rules" under a name calls `POST /api/confirm` (→
  `propose.confirm` into `rules/a_zoning_district.json`), reloads the rules and asks for the site to be read
  again. On the web the schedule can be read but not confirmed (the rules are the published files).
- The site pages say six layers and 24 rules and assumptions from 25 sources (home.html, how.html).
- The committed runs under `outputs/` were regenerated on 3 Nov 2026 with layer F and the layouts (their
  original as-of dates kept): the fingerprint for 23 Oct 2026 is now `e51e3a0350b87718` (quoted on case.html)
  and for 27 Oct `83993057d297734a`. The local Revit result on the as-approved run still carries the old stamp
  `20e44f1445ecaff9`, so its section stays out of that memo until the pyRevit script is run again on the folder.

## The six-reviewer critique and its fixes (20 Nov 2026)

Kai asked for a re-critique with several opinions per part; six reviewers (a design director, a development manager,
an architect, a board/funder reader, a tester, the detector) wrote `.impeccable/critique/2026-11-18T23-07-55Z__*`
(tool 24/40, site 19/28), and Kai chose "everything found". Decisions Kai made: an option over the outright limits
**fails the outright test, with rezoning named as required**; the money is **drawn as a stack**; 609 Heatley Ave
**should fit** (below). What a later session must know:
- **Corner lots** (`lookup.corner_yard_front`; replaced on 8 Dec 2026, when Kai made the long side the default front with
  this one offered: see "The long side is the default front" in the 8 Dec section): where the address street runs along
  the lot's longer side and a cross street along the shorter, the lookup set `site.front_face` and `site.front_street` to the cross street. Kai's words:
  the building's long side is along Heatley, but the side by the neighbour is a side yard, as it is from Keefer St. So
  the yards are read from the short side (the 20 m RT-3 rear yard falls at the far end) while the address frontage
  stays the named street's (the 39 frontage labels put six corner fronts on the longer, named street; making the
  shorter side the frontage scored 30 of 39 against 35). 609 Heatley Ave: envelope 11.5 × 13.0 m, outright yes, FSR
  0.60, 340 m², a walk-up of 4 homes (3 placed).
- **Engine** (`checks.py`): exceeding the outright FSR, height or homes cap with a rezoning path is `fail` ("not allowed
  outright; rezoning is required (…)"), never an open item (`engine.answered_by_rezoning`); the by-rezoning answer is
  unchanged. The no-envelope yards finding leads with the consequence and a named task, clauses last. The funders answer
  has `funded.words` ("Meets the criteria of …") and `funded.intake` [{rule_id, program, open, note, more, status}];
  the CHF's cancelled 2025 call is `open: false`. `proforma`: a missing land price with a gap already over 15% before
  land reads unlikely; line notes explain land at $0 (F3), the 15% screening line and the 1.10 coverage.
  `suggest` returns `label` / `falls_short` (funder-ready under the fund's smallest split) and, with `fixed.units` and
  no gfa, `floor_area_from_homes` (the floor area follows the homes, capped at the envelope, storeys on plates of at
  most 500 m², a placeholder). `layout`: a building of at most 3 storeys on a plate of at most 150 m² is also tried as
  a **walk-up** (one 2.6 × 5.5 m stair, no lift, `WALKUP_ASSUMPTIONS`, one exit marked a placeholder) and kept where
  it places more homes; the sheets carry scale bars, north arrows, street names, stairs, doors and an entry, measured
  text (`SheetsReadAsDrawings` checks no overlap); heights print half-up (88.45 stays 88.45).
- **The committed runs were regenerated**: 998 now holds 84 rules (48 not applicable from the 17 Nov schedules), so its
  refs moved until they were counted over the rules that apply only (below); fingerprints 6e72488249c79837 (23 Oct) and
  6400258c88ac57c8 (27 Oct); homes placed 67 of 105 and exits pass (the solver already at HEAD). `375-glen-drive/
  first-run` was rerun with the rule files as at f3db4f1 (`git show f3db4f1:rules/…` into a scratch folder, `--rules`),
  keeping fingerprint 8a8459a0c650a9c2; with today's rules it would duplicate as-proposed. The site pages quote the new
  figures (seven open items on R1, 67 of 105).
- **Tool**: the walkthrough's Run stop opens the committed R1 (no run folder); Back/Forward move between runs
  (`followHistory`); drafts are removed only by Start fresh; stop 02 leads with Homes, refuses impossible figures and
  draws a small section; the block editor opens on the memo's own plan, works by keyboard, and has "Suggest a grid
  plan"; touch targets are 44px; the as-of date is labelled "Rules as of". **Memo**: the comparison follows the
  answers (`.memo-compare`, folded for the reader); new modules `memo/stack.js` (capital stack), `memo/lanes.js`
  (who resolves what), `memo/words.js` ("Words in this memo"), `figures/envelope.js` (answer 1's drawing); FIG 02 is
  Section A–A; dates read as words. **Site**: how.html gains the lanes (section 05) and drawn layer slabs; case.html the
  R1–R3 sections; claims sourced in the sentence; brand.html for designers. DESIGN.md records each.
- **References count only the rules that apply** (Kai, 20 Nov 2026): a result written for another district or not
  in force on the date takes no A1… number (`engine.takes_ref` / `memo_refs`, the page's `takesRef` / `memoRefs`;
  the engine marks such results `elsewhere: "district" | "date"`, and older ledgers are read by their finding). The
  schedule's pre-run count (`refNow`) numbers only the rules `appliesHere` keeps; the paper drops those rules from its
  ledger and source list with one line counting them. On 998 R1: the policy A1, the RM-1 outright FSR and height A3
  and A4, the trees C6 (the area-plan family rule in layer C still applies city-wide).

## The simulated user tests and their fixes (23 Nov 2026)

`docs/user-tests-2026-11-23/` holds four role-played reviews (an architect, two development managers, a funder-side
reader; AI role-plays, never to be quoted as practitioners or credited in the README), a browser walk, their wish
lists, and a README that lists what was fixed and what is still open. What a later session must know:
- **Housing type.** `option.housing_type` (independent, supportive, transitional, shelter; `checks.housing_kind`, which
  also reads an option whose homes are all `supportive_units` as supportive). For the last three `chf_fit` and
  `bc_builds_fit` return not applicable ("not the test for this option"), `engine.summarise` makes the funders verdict
  `"not assessed"` with a `coverage.funders` open item, and `family_unit_share` returns uncertain (the City's to say).
  The page asks it at stop 02 (`HOUSING_TYPES` in `fields.js`). `funded.scope` says which programs were tested.
- **No rezoning.** `checks.proposes_rezoning(option)`: a `rezoning_path` that is blank or begins "none" is not a
  rezoning. The family rule is then not applicable (where the path says "none…"), and an option allowed outright that
  proposes none gets `by_rezoning.verdict == "not needed"` with the rezoning-only rules left out of the open items.
- **Grants follow answer 2.** `proforma.build` counts the Community Housing Fund grant only where its check is not a
  fail or not applicable (`funding.not_counted` otherwise); a counted grant is `illustrative`, and "likely" becomes
  "unsure" where the cost is covered only by a grant from a fund with no open intake or unconfirmed criteria.
  `verdict.operating_shortfall` (rents under the running costs) forces "unlikely" and `OPERATING_FUNDER` as the next step.
- **C-2's rental FSR** needs `rental_min_non_dwelling_fsr` (0.35) of `non_residential_gfa_m2` over the site area;
  `fsr_limit` returns `rental_short` and the base figure otherwise; `suggest.street_floor_m2` puts it in the suggestion.
- **memo.md** carries `memo.layout_open_items` (the twin of the page's `layoutOpenItems`), prints only the rules
  `takes_ref` keeps, and takes `massing_error`. Wording: "passes the eligibility items this screen checks", "did not
  proceed" for a cancelled call, no "inbox/" or stop numbers in an action.
- **Lookup.** The City's `civic_number` is text: `city_nearest` asks for a range as a list of numbers. On a civic
  mismatch the geocoder's parcel stays the site and `lookup.nearest_on_street` names the other candidate; the CLI
  refuses `--out` without `--accept-nearest`. A cross-street front the context does not show adjoining is not written.
  The static build's own lookup (in the page) was not changed.
- The committed runs were regenerated (fingerprints cd95334f97a184b5 for 23 Oct, ed83d80023e8f142 for 27 Oct,
  ab455d78c14492b9 for 17 Nov; `375-glen-drive/first-run` untouched). Glen Drive as proposed now reads a 76% gap.
- **The operating page** (same day, later). `option.operations` {rent_market_monthly_cad, rent_rgi_monthly_cad,
  rent_deep_monthly_cad, operating_cost_per_unit_year_cad, support_staffing_cad_year, operating_subsidy_cad_year,
  subsidy_confirmed, subsidy_source}: each stands over the layer F placeholder (`proforma.build`, the line's rule id is
  then None and its note says "entered"). `operating.page` holds the table's figures; `proforma.operating_rows` /
  `operating_markdown` and the page's `operatingRows` / `operatingTable` (memo/answers.js) are twins. `noi` is now after
  support staffing and before any subsidy; a subsidy sizes debt only when confirmed; `staffing_missing` (supportive,
  transitional or shelter housing with none entered) and an unconfirmed subsidy both stop "likely". The inputs are
  `OPERATING_FIELDS` (`ops: true` in fields.js), a fold at stop 03 beside the money. `paper.js` prints the same rows
  (`opTable`, after the money's line table).
- **Sources and leftovers** (same day, final pass; the user-tests README has the list). `option.approval_route`
  (rezoning | development_permit | outright; `checks.approval_route`, `APPROVAL_ROUTES`): by permit or outright the
  rezoning-only rules are not applicable and `by_rezoning.verdict` is "not needed". `engine.summarise` drops open items
  of layer-E programs the option does not target and appends "Ask: <contact>." (`CONTACTS`, `contact_for`; the item
  carries `contact`). `finance.non_residential_cost_per_m2_cad` / `_income_cad_year` / `_funding_cad` are pro-forma
  lines (`hard_nonres`, `nonres_income`, `nonres_funding`). `option.ground_floor_height_m` adds to the height
  (`layout.ground_extra`, `plate.ground_floor_m`, absent when not set). `suggest` returns `same_building_note`.
  `memo.markdown` ends with "Words in this memo" (`GLOSSARY`). `massing.svg` has the street at the bottom.
  `bch.chf.eligibility` and `bc.bcbuilds.eligibility` have 2026-01-01 versions read from BC Housing's HTML pages
  (verified); `cmhc.ahf.readiness` says its intake closed 19 Dec 2025. BC Housing's PDFs (Housing Income Limits, Design
  Guidelines, the program frameworks) were **not** read: a download needs Kai's permission, and the browser pane
  answers a bchousing.org PDF link with a save dialog. Fingerprints now 8bc2390c7cd9cbdb (23 Oct), 00b916863ab4ff5b
  (27 Oct), 16df88bd0f50baba (17 Nov); gaps read 43%; 342 tests.
- **BC Housing's PDFs read** (same day, with Kai's permission; `inbox/bc-housing-2026-11-23/`, fourteen files, text
  extracted with `uv run --with pypdf`). New rules: `f.rgi_rents` (from 1 Dec 2025: Vancouver Housing Income Limits,
  RGI rent at 30% of 70% of the limit as the fund's 2023 call estimates it, deep-subsidy rent by bedroom; `proforma`
  reads it over `f.rents`' placeholder, line rule id `f.rgi_rents`) and `bch.shelter.bed_space` (check `shelter_beds`:
  4.6 m² a bed space, four beds a room; not applicable unless `housing_type` is shelter). New versions:
  `bch.chf.eligibility` from 1 Apr 2026 (`provisional_grant_per_unit_cad` 178,059, `grant_fiscal_year`; `checks._chf_grant`
  reads either key) and `bch.design_guidelines.unit_areas` from 23 Nov 2026 (verified; `edition_status: archived`, since
  BC Housing's own copy of the 2019 edition is stamped archived with no replacement named; four-bedroom 112 m²).
  `program_match` prints `owner` and `rents` where a rule has them (the Supportive Housing Fund's buildings are owned by
  the Province). Rules made earlier this session and never committed were edited in place, not re-versioned.
  Fingerprints now e270210b5ed562c7 (23 Oct), 7c057234c9d4da8d (27 Oct), 46276d4e929a2c2f (17 Nov); 998 as approved
  reads a 22% gap ($11.8M), funder-ready 45%; 95 rules; 350 tests. Not found in any of them: a cost per square metre
  by building type, the fund's mix tolerance, a replacement for the archived guidelines.
- **A CD-1 lot and a key; seventeen City schedules** (24 Nov 2026; the user-tests README has the table). The manager's
  site card shows the schedule form for a CD-1 lot the rules do not hold (`cd1Slot` in route-stage.js; `renderClaude`
  draws the one form into `#stage-cd1-slot` in manager mode, else `#claude-schedule-slot`; kept across card re-renders
  by its `data-sig`). The tool cannot fetch a CD-1 by-law: `cd1-bylaws.vancouver.ca` returns 403 to a program, as the
  other City hosts do. Layer A gained 51 verified rules from PDFs Kai saved (`inbox/city-2026-11-23/`): RT-4/4A, RT-5,
  RT-7, RT-8, RT-10, RT-11, RM-6, RM-7/7A, RM-8/8A, RM-9A, RM-9, RM-9B, RM-10, RM-11, RM-12, FM-1, M-1 and the
  Downtown-Eastside/Oppenheimer plan (district `DEOD`). `cov.rt.*` (from memory) now covers only RT-6 and the N
  variants. New in `checks.py`: `_for_sub_area` (a rule's `by_sub_area` table read by `site.odp_sub_area`; uncertain
  until it is recorded; asked at stop 01 for a DEOD lot), `housing_not_permitted` on a schedule (M-1: the FSR rule fails
  for housing), and a height rule whose maximum is None (sub-area 4: discretion only, conditional). `suggest` handles
  all three. The schedule generator was a scratch script; the rules file is the record. Fingerprints now
  53056660a42fb57b (23 Oct), 30cfd9b9ac04c178 (27 Oct), a3bef23d7edb36b9 (17 Nov); 146 rules; 361 tests.
- **Corrected by Kai, 24 Nov 2026** (this stands over the two bullets above where they differ): RT-6 and the N variants
  are not districts (the City's map has RT-1, 2, 3, 4, 4A, 5, 7, 8, 9, 10, 11), so `cov.rt.*` is deleted and no RT site is
  unverified; BC Housing's 2019 Design Guidelines are the standard (its page says so; the "archived" stamp is on the
  PDF only), so `edition_status` is `current` and the unit-areas finding raises nothing. 144 rules, five unverified.
  Fingerprints 31193259023b85e0 (23 Oct), 2c0cee962e81cc28 (27 Oct), 5cfd6a34b23f68ab (17 Nov). Kai saves by-law PDFs
  in `02 A2\00 Research`, beside the repo.
## The tool critique and audit of 24 Nov 2026, and its fixes

`.impeccable/critique/2026-11-24T18-33-25Z__ffm-ui-index-html.md` (26/40, three P1s). Kai chose: trust contradictions
first, **only issued runs get a number**, everything listed. What a later session must know:
- **Drafts.** A run made in the tool is a draft ("Draft 14:03") until marked issued; `noteRevisions` (runs.js) numbers
  committed runs, then runs made here in the order first issued (`issued_at`, the earliest in the folder's
  `issues.json`, which `server.list_runs` now returns). `isDraft`, `nextRev`, `runName`, `afterIssue` in runs.js. The
  Issue button reads "Mark issued to the architect / development manager"; the board is no longer offered (it reads the
  PDF). The web build's runs stay drafts.
- **Run guards.** `runRefused` (runs.js): the reader never runs; the manager's memo runs again only when stale (Ctrl+Enter
  and Enter on the aria-disabled Run again said "Nothing has changed since R1"). A "Rules as of" date off the memo's
  own marks it stale (`DATE_STALE` in files.js; back to the memo's date clears it unless an edit is pending), and the
  button reads "Run again as of 27 Oct 2026". `guide.optionSeen`: a saved site's first option counts at 02 only once
  02 was visited.
- **Stop 02's reading** shows "applies / needs your figures / not here" (`readingMark`), never status pills.
- **Title block:** the comparison's result and a jump in the Compared-with cell (`compareResult` in side-by-side.js,
  `changesPhrase` exported from changes.js); the sheet index "In this memo" (`MEMO_INDEX`, `indexMemo`, `wireJumps` in
  memo/memo.js); the view switch stays while comparing; the Export to Revit panel opens under its button
  (`placeActions` moves `#export-panel`, the footer hides while empty).
- **Plans** show in every layout with a "First layout from the rules · not yet checked by the architect" stamp until
  issued back to the manager (`.layout-stamp`); the `layout-wait` card is gone.
- **FIG 06 to project north** (`layout.project_turn`, twin of the page's `projectTurn`): the code site plan turns by the
  quarter turn nearest north, the street named on its side; 998 and Expo now have the street at the top, 375 Glen
  Drive's first-run on the right. Drawings' foot lines read the date in words (`massing.date_words`). All committed
  sheets, massing.svg files and memos were redrawn from their own JSON; `375-glen-drive/first-run/massing.svg` kept its
  geometry as made, only its date changed. Ledgers and fingerprints untouched.
- Copy: the money's next steps say "a revised memo counts…" (no "run again", no "at 03") in `proforma.MORE_SOURCES` /
  `OPERATING_FUNDER` and their twins in answers.js; "Proposed" (not "(simulated)"); the 15% line said by size; land
  tenure asked once, at 02, with one "Not sure"; the CD-1 and Oppenheimer schedule rows show only where they apply
  (`only` in fields.js); the architect's schedule says "the manager" for "you"; the Reader has its own walkthrough
  (`READER_TOUR`). One h1 a screen (the wordmark is a `p`).
- Also: the ledger stacks on a phone; Leaflet waits while a `?run=` link opens; `/api/issues` and `/api/diff` are not
  asked twice; tree ids and the elevations' limit labels meet contrast; the gap label fits its box; Side by side
  changes read off the printed figures, in points for percentages; the answers keep a 920px width.

## The second simulated panel (24 Nov 2026) and its fixes

`docs/user-tests-2026-11-24/`: three architects (small lots, towers, supportive housing) and a non-profit operator, AI
role-plays (never to be quoted or credited). Its README ranks the thirteen defects they found, all re-run and fixed the
same day, and lists what is still open. What a later session must know:
- `checks.housing_parts(option)`: the kinds of housing in a building with their counts (supportive homes from
  `supportive_units`, shelter beds from `beds`). `program_match`, `shelter_beds`, the proforma's staffing test and
  `engine.summarise` (`coverage.funders_parts`) read it; `housing_kind` still names the main kind.
- `checks._over_outright`: over an outright limit, the finding follows the approval route (rezoning / a permit that
  cannot approve it / none stated); a permit route over the limits makes `by_rezoning.verdict` "needed".
- `checks._other_front_fsr`: on a corner lot where the other front would allow the floor area (a narrow-site cap), the
  density answer is uncertain and asks the City which street is the front.
- `checks.MIN_ENVELOPE_M` (5.0 m, a declared placeholder): a narrower or shallower envelope is no envelope.
- `side_yard_narrow` {max_width_m, share, clause} on the RT setback rules; `yard_minimums` applies it.
- `proforma`: `operations.subsidy_term_years` (a loan on the subsidy only where the term covers the amortization);
  `operations.replacement_reserve_per_unit_year_cad` and `vacancy_rate`; a beds-only shelter counted per bed; the
  subsidy needed withheld where staffing is missing; no CHF grant without rent tiers; `PROGRAM_ROUTE` for supportive,
  transitional and shelter housing; `own_figures` on the page. The page's twins are in `memo/answers.js`.
- `boundary.inset` counts a corner on the lot line as inside (`_on_edge`). `massing` warns when the storeys need more
  height than stated, and the proposed mass carries `level_z_m`, which the Revit script uses for its plates.
- `suggest.envelope_for` caps a TOA tier's floor area at the tier's FSR.
- `options/375-glen-drive-as-proposed.json` carries `beds: 80` (the referral report's shelter). R1 at 998 E 19th Ave
  reads a 56% gap now (no rent tiers, so no grant). Fingerprints d8114c4301640d47 (23 Oct), 9da6dabc8def1912 (27 Oct),
  c0cd775dd41c5779 (17 Nov); 373 tests. `tests/fixtures/1130-jervis-st.json` is a public lookup kept for the corner test.

## The operator flow, the program brief, two building types and the area schedule (24 Nov 2026)

Built at Kai's request from the second panel's list (`docs/user-tests-2026-11-24/README.md`, last section, has the detail).
- `layout.py`: `BUILDING_TYPES` / `building_type(option)` ("apartment", "ground_oriented", "tower"); `_solve_ground_oriented`
  (rows, `home` ids and `levels` on each zone, `z["unit"]` the unit key on the entry floor only, `_ground_egress`);
  `_solve_tower` (reads massing's `tower` and `podium_storeys`, joins two `_solve_plate` results like `_solve_parts`);
  `TYPOLOGY_ASSUMPTIONS`; `lifts_needed`; `BRIEF_DEFAULTS` / `program_brief(option)` (brief items become `other` blocks with
  `brief`, `next_to` "entry" placed straight after the lobby, `where` "upper" starting above the ground floor; a dining item
  replaces the amenity block); `area_schedule` / `area_schedule_csv` / `area_schedule_markdown`; `operability(L, option)`.
  `_assemble` adds `area_schedule` and `operability` to every layout; `write` adds `area-schedule.csv`.
- `massing.py`: a tower's podium plate, `tower` rect, `podium_storeys` and two `tiers`.
- `suggest.py`: `DESCRIBES` keys pass `check_fixed` and travel to the option; supportive housing derives studios.
- `engine.operator_items`: the Operator lane (`operator.figures`, `.subsidy`, `.term`, `.staffing`), only where an operator
  is in play. `memo.py` prints "Operating figures: signed by …" from `operations.signed`.
- Page: `memo/operator.js` (the operator's desk, the area schedule table and its CSV twin), `brief.js` (the editor and the
  JS twin of `BRIEF_DEFAULTS`, a test keeps the labels equal), Operator mode in `modes.js` / `index.html` / app.css,
  `ISSUE_ALSO` in issue.js, the Operator lane in `memo/lanes.js`, `ROLES` in server.py, the stop-02 questions in
  fields.js (`building_type`, `podium_storeys`, `tower_plate_m2`; a question's `when(site, answerValue)` can read another
  answer). The PDF prints the area schedule, the brief and the checklist as a section after the massing (`paper.js`
  `areasPaper`, `signedWords`). 387 tests.
- Gaps closed the same day: accessible ground-oriented homes are one-floor homes at grade with a home over them
  (`left_count` in `_solve_ground_oriented`); `suggest.suggest_building_type` → `building_type_suggested` (offered at stop
  02 by `typeOffer`, never applied unasked; applying it automatically changed seven tests' towers); `place_zones` /
  `zones_of` keep `home` / `levels` (a home counted on its entry floor, no corridor/core/lift asked on a ground-oriented
  plan), and the block editor's `syncHomes` carries a change to a home onto every floor it spans. 391 tests.

## The memo as an ask (24 Nov 2026, piece 1 of Kai's plan)

The plan is `02 A2\00 Research\First Read - wish list and plan.docx` (six pieces; 2 is the site before an option).
`docs/user-tests-2026-11-24/README.md`, last section, has the detail.
- `engine.routes` / `by_discretion`: `allowed.routes` {outright, discretion, rezoning}, each {label, verdict, why, rules}.
  Discretion verdicts: possible, not needed, none in the schedule, no, not yet confirmed, not assessed. The old keys stay.
- `proforma`: `named_sources(fin)` reads `finance.sources`; `contributions(...)` → `funding.sources` (the contributions
  ledger), `funding.uncommitted`, `funding.land_contribution` (from `finance.land_value_cad`); `SOURCE_*` and
  `CONTRIBUTION_STATUS_WORDS` (twin `CONTRIBUTION_WORD` in memo/answers.js, a test keeps them equal); `sources_markdown`;
  `markdown(pf, short)`.
- `memo.front_sheet` / `front_markdown` (twin: `memo/front.js` `frontOf`, `frontHtml`, `routesHtml`, `amountWords`,
  `routeStatus`); `memo.markdown(..., short=True)`; `write` adds `memo-short.md`; Sources limited by `takes_ref`.
- Page: the front sheet before the answers (`.memo-ask`, first in `MEMO_INDEX`); `sourcesTable` in answer 4;
  `sourcesEditor` and the "What are you asking for?" field at 03 (route-stage.js); `finance.land_value_cad` and
  `decision_sought` in FIELDS; `paperDocument(run, {short})`, `exportPdf(short)`, `#pdf-short-btn`. 409 tests.

## The site before an option (25 Nov 2026, piece 2 of Kai's plan)

`docs/user-tests-2026-11-24/README.md`, last section, has the detail.
- `rules/a_zoning_district.json`: 32 `cov.<district>.uses` rules (check `district_outright_use`, params `uses` {use: {approval,
  as, page}}), generated from the schedules' use tables by a scratch script that quoted each row; the rules file is the
  record. `checks.district_outright_use`, `uses_for`, `APARTMENT_USES` / `GROUND_USES` / `SHELTER_USES` / `CLINIC_USES`. The
  check's name starts `district_outright`, so the outright answer and `isOutrightLimit` read it; `values.conditional_use`
  makes `engine.by_discretion` count it as the Director's discretion. RT-3, RM-4, R1-1 and C-2A sites now read outright
  "yes, with conditions" (a conditional use).
- `suggest.lot_reading` / `ssmuh_homes`: `read_site` returns `lot` {plate, yield, ssmuh, uses}; the page's `lotTakes` draws it
  at 02.
- `lookup`: `assemble(..., extra={zoning_centre, stations, nearest_rows})` (the caller fetches; `lookup()` and the web
  build's `staticLookup` in core/api.js both do); `refuse_nearest`, `nearest_from_rows(same_side)`, `nearest_where`,
  `toa_from_stations` (`TOA_SKYTRAIN_BANDS`, a test keeps them equal to `bc.toa.minimum_density`'s `tiers_where`),
  `lane_behind`, `city_elements(..., lanes)` (the City's `lanes` dataset; lanes tagged service=alley). `site.suggested`
  {key: {value, why, source, also}}, `lookup.refused`, `lookup.district_at_point`, `lookup.nearest_station`. The page:
  `siteOffer` under each stop-01 question, `#guide-lookup-nearest`. Fingerprints 7846c8b6a3414798 (23 Oct), 750597987a837e2e
  (27 Oct), 7532496a9e6ef1ff (17 Nov). 423 tests.

## The third simulated panel and its fixes (25 Nov 2026)

`docs/user-tests-2026-11-25/`: five AI role-plays walked the site and the tool in a browser (never quote or credit them).
Its README ranks 21 defects and, in "What was fixed", says what changed for each and what did not. What a later session
must know:
- **An approved rezoning** is `option.rezoning_approved_on` (ISO date; `checks.rezoning_approved_on` gives it in words):
  `by_rezoning.verdict` "approved", the rezoning-only rules leave the open items, `_over_outright` says the rezoning was
  approved and sets no action. `VERDICT_STATUS` / `ROUTE_STATUS` map "approved" to pass. 998 as approved carries
  2024-07-25; Expo as permitted carries `approval_route: development_permit` instead (outright yes, rezoning not needed).
- **Reopening a run** restores the run's own option and site where they differ from the saved files (`runs.differs`),
  and the guide takes that option as used: signed operating figures and capital sources survive Run again.
- `checks.operator_of` (operator, else the signing organization, else "operator X" in the proponent line);
  `checks.non_residential_m2` (adds brief items with `use: "community"`); `fsr_limit` reads RT-style
  `max_fsr_conditional` and `max_fsr_affordable_multiple_dwelling` as the Director's discretion (`NON_PROFIT_OWNERS`).
- `proforma`: supportive homes at the deep-subsidy (shelter) tier, transitional at RGI (`tier_basis`); beds beside homes
  cost `operations.operating_cost_per_bed_year_cad` or a home's figure, with a reserve a room of four (page keys
  `beds_operating_cost`, `beds_cost_per_bed`, `beds_cost_from`); a vacancy over 1 is a percent, capped at 0.5; a loan
  source takes `rate_pct` / `amortization_years` and its payment comes off the income before the mortgage is sized
  (`named_loan_service`); `hard_rate` is a placeholder until a rate is entered; `_money` never prints $-0.
- `layout.lifts_needed(..., beds)`; `operability` holds the lifts wanted against ground-floor cores of at least
  `ELEVATOR_CORE_M` (one each), so the committed apartment runs read elevators "missing" in the operator checklist.
- `lookup.adjoins` / `CROSS_FROM_LOT_M` (12 m): a cross street must run along the lot to make a corner.
- `boundary.largest_rect` pushes the grid's box out to the polygon (`_grow`, `_rect_in`).
- Page: `figures/common.js` `sectionCut` cuts through every tier; `tour.js` `OPERATOR_TOUR`; who.html has a fourth
  flow (the operator), `.flows` is two columns.
- Block editor, homes through floors: `snapshot()` records the floor in view's homes (`editor.homesWas`), and
  `syncHomes` carries only what changed there since (a removal to every floor the home spans, a move or resize as a
  shift); `rebuildSteps` clears it and shrinks a home's `levels` to the floors it keeps; `programTracker` counts a home
  once by its `home` id.
- Second pass the same evening (the README's #10, #17, #21 and the "reported once" list):
  - `layout._solve_ground_oriented` packs homes in columns (`pack(largest_first, tall, stack_first, acc_first)`, sixteen
    tries, the best by homes placed, accessible homes, doors at grade, then m² drawn over the program); a home spans the
    floors its area needs within `go_oversize_max` (1.3, a placeholder), smaller homes stack over by their own stair,
    services go after the homes, and a plate of 2 × `go_row_min_m` to the courtyard's depth takes two rows back to back
    (`ground_oriented.back_to_back`). `home_spans` is now the sorted set of spans drawn.
  - `suggest.plans_for/homes_placed/fit_to_plans(..., building)` lay out townhouses with that solver when the manager
    chose ground-oriented; `suggest._outright_beats_benchmark` withdraws the benchmark (and keeps funder-ready outright)
    where the schedule allows at least the benchmark's floor area; `massing.policy_benchmark` only with a rezoning.
  - `memo.layout_open_items` (twin `layoutOpenItems`): "Floor area drawn under the floor area tested" from
    `layout.totals.gfa_tested_m2` against the area schedule's gross; a ground-oriented exit item asks for Part 9.
  - `lookup.street_bearing` returns `cross_streets`; `assemble` keeps the first that adjoins the lot.
  - Page: `fetchedOn` (Vancouver's day, in words); `splitValues` gives a not-applicable rule's finding; the front picked
    at 01 replaces the lookup's corner sentence in `site.notes`; the site promises no "two pages".
- Not done: the money still counts homes the plans do not place (answer 3 says so). Fingerprints unchanged; 461 tests.

## The flow after the third panel, and the 24 Nov critique's leftovers (26 Nov 2026)

Kai's choices (asked): a name per browser, a two-page board PDF, the rules date kept when a memo opens. What a later
session must know:
- **Rules date.** `openRun` no longer sets `#as-of`; `dateMovedFrom(run)` (runs.js) is true where the top bar's date
  differs from the memo's: Run again is live and says the date (`syncRunButton`, `runRefused`, stop 03's button), the
  title block's Rules as of cell says "· the next run reads …" (`#memo-next-asof`, `syncNextAsOf` in memo/memo.js). The
  24 Nov `DATE_STALE` is gone: a moved date is not an edit, so no band and Issue stays available.
- **Comparisons.** `openRun(runId, { compare })`: only a link, Back, or the This memo picker inside the Side by side
  card passes one; otherwise a memo opens alone. `recordedAgainst` (exported) no longer applies itself: the note beside
  the pickers offers "Compare with it" (`setCompareNote`, `run.storedDiff` keeps the run's diff.json).
- **Names.** `defaultOptionName` (guide.js): "Funder-ready · 6 storeys · 99 homes"; stop 03's "The option's name"
  (`data-key="name"`, `data-what` names the change for `markStale`). `runName` uses `briefName`.
- **Identity.** `myName()` / `wireMe` / `syncMe` in issue.js (key `ffm.issue.name`, the issue form's, so an old name
  carries over); `#me-btn` / `#me-panel` in the top bar. Issues carry `to_name` (server `add_issue`); `showMine` shows an
  issue addressed to this name, or one addressed to no one as "issued to the architect"; `issuedWords` (memo/memo.js)
  for the title block and `issuedPaper` (paper.js). A run made here writes `made.json` {made_by} (server `do_run`,
  `_made_by`; `list_runs` and `run_payload` carry `made_by`); a draft says whose it is.
- **Board PDF.** `paperDocument(run, { board, decision })` and `exportPdf("board", { decision })`; `BOARD_CSS`;
  `#pdf-board-btn`, `#board-panel` (moved with the actions by `placeActions`), `boardPdf` in main.js asks for the
  decision when the memo states none. Checked with the server's headless Edge: 998 R1, Glen Drive and Expo's 12-storey
  what-if each print on 2 letter pages. `tests/test_memo_as_an_ask.py` checks it is there.
- **24 Nov leftovers.** First visit: the manager opens on Summary (`firstView` in main.js); answer 2's verdict is
  `fundedWord` short, the engine's sentence under it (`.verdict-words`); stop 02's rule reading folds to its count;
  a saved option's 21 figures are editable at 02 (`savedFigures`, inputs with `data-share` for percentages) instead of
  sending the manager to Architect; "Export to Revit" is "Build it in Revit…"; the formats note sits inside More formats.
- Not done: stop 02 is still a long card (programs, the lot, the rules, the start, the building, the questions, the
  brief); identity is a name, not a login, and runs made on the web build stay unnamed drafts in the tab.

## The panels' flow items, the memo in tabs, Issue on top (26 Nov 2026)

Kai: "fix the items from the panels defects and flow items, especially the long card… too much scrolling… create tabs…
Issue button should also be more visible on top", laid out by a UX designer's brief (AI, Opus) the same day; Kai chose
**the money counts the placed homes only**. `docs/user-tests-2026-11-25/README.md`, last section, has the figures.
- **Engine.** `proforma.build(..., layout=None)` and `placed_units(layout)`: where the first plans place fewer homes than
  entered, the money counts the placed ones (`inputs.homes_basis` "placed", a "homes" line); cli, server and the page's
  engine shim pass the layout. `layout.lift_room(core)` (`lift_shaft_m` 2.6, an assumption): a core holds 1 + one lift
  per 2.6 m past 7 m; `_solve` and `_point_geometry` grow the core for the lifts `lifts_needed` asks, so the committed
  apartment runs' elevators pass. A budget per part of a mixed building: `operations.parts.<supportive|shelter|…>`
  {operating_cost_cad_year, staffing_cad_year, operating_subsidy_cad_year, subsidy_confirmed} → `page["parts"]`, drawn by
  `parts_markdown` and the page's twin `partsTable` (`PART_COLUMNS`). What is already decided: `option.permit_issued_on`,
  `land_agreement_signed_on` (`checks.permit_issued_on`, `land_signed_on`, `_date_words`); `engine.summarise` returns
  `decided` and a permit drops `PERMIT_SETTLES`; the front sheet has an "Already decided" row (`memo.front_sheet`,
  `memo/front.js`). `tests/test_panel3_flow.py`.
- **The memo in tabs** (`memo/tabs.js`: `TABS`, `renderTabs`, `selectTab`, `tabOf`, `whenShown`, `currentTab`): renderMemo
  draws `#memo-tabs` after the title block and `section.memo-panel#panel-<id>[data-tab]` for operating (Operator only),
  answers (`.answers-grid`: the ask, then the answers; the disclaimer at its foot), comparison (while comparing),
  drawings (figures + `.memo-areas`), clauses, ledger, inputs (inputs, sources, fingerprint). `.memo-body` and
  `.memo-rest` are gone. The Reader has no strip (`tabbed()`), every panel shows and `display: contents` keeps the paper's
  CSS order. A jump (`wireJumps`) selects its panel; `?tab=` is written by replaceState; `refitFigures` (figures/cards.js)
  refits FIG 01/02 when Drawings is shown, and Edit blocks (Massing and plans until 8 Dec 2026) and a resumed editor
  select Drawings first. **Retired:**
  `#view-switch`, `setView`, `VIEW_KEY`, `state.view`, `renderPreview3D` and the 3D preview page (FIG 01's Plan | 3D is
  the 3D view). `--bars-h` is measured (main.js), `--tabs-h` 41px, `--memo-max` 1600px; container queries on the panels
  replace the 920px caps, the 460px figure column and the architect's 1600/1800px rules.
- **Issue on top** (`#issue-top` in `.topbar-controls`, `#issue-pop`): `syncIssueButton()` in issue.js is the one place
  its state is set (called by renderMemo, syncRunButton, setMode; `issueButtonLabel` is its alias): hidden with no memo or
  in the Reader; aria-disabled with a reason on the web build, while running, and while stale ("Run again first: …", a
  press opens the reason with Run the rules again); a draft has the amber dot; "again" only after an issue. The title
  block's actions no longer hold it; `placeActions` no longer moves an issue panel. The Board PDF panel says when the
  memo is a draft ("Mark issued first").
- **Stop 02** (`cardOption`): For (`#stage-for`, one sentence: the kind of housing, Indigenous-led / leaving violence,
  the programs; opened, those questions, the chips and the terms), Start from (`CAND_ORDER`, `lotLine`), The building
  (`building_type`, `podium_storeys`, then `figureBlock`), Questions (`#stage-questions`, `askRows` without a Who column),
  What it runs on; `stageAside(R)` holds `lotTakes` and the rules reading (beside the card from 1600px via
  `.memo.stage-on[data-stage="2"]`'s grid, folded under it below; `WIDE_STAGE`). The folds keep their state in
  `guide.forOpen`, `questionsOpen`, `asideOpen`. `.stage-foot` sticks at every width. Route row 02: `optionPending()`.
- **Cheap fixes**: the bar is one row at 1366 (`.wordmark em` and `#mode-key` hidden under 1500px); the issue chip capped
  at 260px with its whole text as its name; answer 2's other programs fold behind their count (`doors-fold`); answer 4's
  operating table opens for the Operator only; `followHistory` restores any of `MODES`; one formats note; the operator
  desk's `h3` follows the Key Rule. `tests/test_memo_tabs.py`.
- **After the designer's review of the build** (same evening): the engine's sheets are never two to a row (they are
  drawn at their own 640 to ~1,000 px and two-up shrank their 9 px labels to 6.9 px); only FIG 01 | FIG 02 pair, in a
  grid (`.figures`), sheets centred. `.wordmark em` / `#mode-key` hide under 1720 px. `scrollUnderBars(el)` (cards.js,
  used by blocks.js too) lands a jump under the bars and the strip. The ask is sticky at any height. The Issue popover
  is a `role="dialog"` with a name, keeps typed text on an outside click (`hideIssuePanel`; Not now, Esc and a send
  clear it), and one Esc handler (`wirePop`). Inputs and sources sit in `.inputs-grid`; Side by side's children take a
  1,120 px measure; the operator desk's signing (`.op-signing`) heads the right column.

## The critique of the screens built after 24 Nov, and its five fixes (26 Nov 2026)

`/impeccable critique` of the new screens (27/40; snapshot `.impeccable/critique/2026-11-26T07-12-37Z__ffm-ui-index-html.md`,
untracked). Kai chose all five priority issues, the board's page first, pills as the button record. What a later
session must know:
- **`marked(status, words)`** (core/util.js, `.mw` in app.css): a finding's own word with its status's mark and no wash,
  the Marked Word Rule for words that are not the six. Used by the ask's answers, `routesHtml`, `sourcesTable`
  (`CONTRIBUTION_ST`: "to find" is conditional now), the operator's checks (`OP_STATUS`: missing is uncertain) and
  stop 02's `lotTakes` uses (`USE_WORD`, a grid column `.lot-uses`).
- **The ask leads with the decision** (memo/front.js `decisionHtml`, `.ask-head` / `.ask-wanted`; `wireFront` from
  renderMemo): blank, the manager types it there (kept in the option, `keptDecision(run)`, not marked stale); others
  read "This memo states no decision." `frontOf` verdicts carry `status`; the funders' row is `fundedWord`; "Which
  program" is names only; "none named yet"; the homes line says the plans place N of M and the money counts those N.
  Twins in memo.py (`front_sheet`, `front_markdown`, `FUNDED_WORD`); the committed runs' memos were regenerated (only
  the ask table changed). FUNDED_WORD's "Screen not yet confirmed" is "Not yet confirmed".
- **Board PDF**: `.board-decision` (15pt) above the title block; the board's title block has no fingerprint cell (Run
  spans two) and 10.5pt figures; blank: "This memo states no decision: the board sets it." `boardPdf` (main.js) asks
  only the manager, and only where nothing is kept; checked at 2 pages either way through `/api/pdf`.
- **Operator signature**: `figureTally(opt)` / `placeholderWords(sg)` (memo/operator.js); `#op-tally` and `.op-attest`
  above Sign; no own figure, no signature; `signed` records `figures` and `placeholders`, printed after "signed by" on
  the desk, the front sheet, paper (`signedWords`) and memo.md (`_placeholders_left`). The name is `myName()` /
  `setIssueName` (now exported from issue.js); `ffm.operator.name` is only read as a fallback. Tour step 3 targets
  `#op-checks-h`.
- **Stop 02**: the saved option's fold leaves out storeys, height and floor area ("The option's other N figures");
  Tenure, Site control and Teamed with a developer have `why`; `.ask-table.ask-two tbody th` is `auto` under 640px.
- **Phone and resize**: `.form-actions` wraps; `.operator-desk h2` / `.area-schedule h2` wrap their sub-line; the area
  schedule's scroller is a focusable region; the sources editor's cells carry `data-label` under 640px with 44px
  fields; `.me-panel` hangs from the bar with 16px gutters under 520px; the block editor re-renders when the box
  crosses 760px (`box._edResize`, a ResizeObserver). The brief fold's summary counts its rows.
- DESIGN.md: buttons are pills (the record), "The ask leads with the decision", the Marked Word Rule's `marked`.

## The second critique and the fourth panel, and their top fixes (26 Nov 2026)

`docs/user-tests-2026-11-26/README.md` (AI role-plays: a UX designer with a development manager, and with an
architect; never quote or credit them) has the findings, the table of what changed and what is left. What a later
session must know:
- **Board paper** (`paper.js`): `dollars` ($M on the board), `boardNext(pf)` replaces the manager's next step there,
  `.decision-rule` for a blank decision, "The answers"; the rezoning row's note where the policy only supports it.
- **The decision** (`memo/front.js`): `keptDecision` also reads `ffm.decisions` {optionId: text} (`storeDecision`) and puts
  it back on the option; `editingDecision`, Change / Not now, a textarea (Ctrl+Enter keeps it); `boardPdf` (main.js)
  no longer has its own field ("Type it in the ask" selects Answers and focuses `#ask-wanted-in`).
- **Issue** (`issue.js`): opener "Issue to … …", `.issue-lead` first ("First Read sends nothing …"), "Record R2 as
  issued" / "Record it as R4"; app.css: below 760px `.topbar .me-panel, .topbar .issue-pop` hang from the bar, and
  their primary is Ink.
- **Stop 02**: answers given on a saved option go into `guide.answers` too; `state.optionAsSaved` (files.js) and
  `onlyCarriedEdits()` (guide.js) decide whether Continue or a switch must ask; `confirmSwitch` replaces `confirm()`;
  a derived option keeps `decision_sought`. `siteOffer("front_street")` says when the lookup set a corner's front.
- **Run again** (`runs.js` `rulesChangedBy(run, date)`, from `ledger.run.stamp.rule_versions` of the rules that apply):
  the title block's `nextAsOfWords(run)` and the button say whether any changed; `.btn-again.is-quiet` otherwise.
- **Approved rezonings and outright passes**: `engine.routes` gives rezoning "not needed" where outright passes and the
  option's `approval_route` is not "rezoning"; answers.js `outrightOk` (no "By rezoning:" then, "Rezoned" pills under an
  approved rezoning); clauses.js `approvedOf`; blocks.js `oversWords`. Committed runs regenerated (memo text, routes,
  plans legend); fingerprints unchanged.
- **References** (`memo/memo.js` `refTagOf(id, self)`): `a.ref.jump` to `#rule-<id>` (ledger.js rows); `wireJumps` marks
  the row `.is-landed`.
- Smaller: `.answers` and ledger rows have scroll margins; `html:has(#stage-card .stage-foot)` scroll padding; answer 4's
  verdict and sentence split; "homes placed by the first plans, of N entered"; Side by side's `vword` is `marked`;
  `.mw` glyphs carry empty alternative text; money placeholders "blank" where the help says what blank uses;
  `layout.svg_plans` adds the drawn kinds to the legend (`BLOCK_LABEL["other"]`); `#op-sign` aria-disabled with
  `#op-sign-msg` beside it. 494 tests.

## Street frontages and the lane, set by the architect (26 Nov 2026)

Kai: "allow architects to set multiple primary full street frontages and define lane location". The case was 183 E Georgia St
(CD-1 (553), 36.5 × 40.2 m, E Georgia St in front, Main St on the right, a lane behind; none of the three needs a yard). Before,
the second street took the side setback and the lane was whatever faced away from the front.
- **The site** carries `lot_edges` {"left" | "right" | "rear" | "front" | "<lot edge number>": "street" | "lane" | "neighbour"}.
  Sides are of the lot as fronted (after `front_face`), left and right as seen from the front street looking in. A side
  covers every edge on it (`boundary.side_of`). An edge number (as `lot.corners` numbers them) wins over its side. The front
  is always a street. Blank means as before.
- **The engine.** `boundary.edge_roles(site)` returns {corners, roles per edge, sides, problems}, or None when nothing is
  set. A bad value is a massing warning, never an exception. `yard_for(kind, role, sb)`: a street takes the front setback; the
  lane takes `setbacks_m.lane`, else the rear one; otherwise the position's setback. `side_yards(sb, roles)` gives the yard
  on each side. `inset(ring, sb, roles)` matches each ring edge to a lot edge (`_role_at`). `massing.build` records
  `lot.edge_roles` / `lot.sides` and `envelope.yards_m` / `envelope.sides`, and lays the rectangle's envelope from the
  per-side yards. `checks.lot_edge_roles`, `lane_behind_of` (the lot edges win over `context.lane_behind`), `kept_yards`
  (a street held to the front minimum, the lane to the minimum of its side), `_short_yards` and `edges_words`.
  `district_setbacks` and `_no_envelope` test the envelope on the per-side yards. `coverage.yards` says the edges.
  `suggest._plate` follows. The code site plan has "Front yard, every street" and "Lane yard" rows and labels its
  dimensions "street"/"lane". With no `lot_edges`, every output is as before (fingerprints and committed runs unchanged).
- **The page.** Three rows in the architect's Site schedule, Lot group (`lot_edges.left/right/rear`, `EDGE_OPTIONS` in
  fields.js), and "Lane setback (m)" (`setbacks_m.lane`, no `figure`, so the 21 figures are unchanged). FIG 01's yard
  dimensions and caption (`yardWords(env)`, exported from figures/cards.js, also used by paper.js),
  `envelopeLive`'s rectangle and Side by side's yards read them. `tests/test_lot_edges.py`; 509 tests.
- Checked in the browser on 183 E Georgia St. With right = street, rear = lane, front 0 and lane 0, the plate box went from
  30.7 × 30.5 m to 33.5 × 40.0 m, keeping 2.9 m only on the left neighbour. Not done: the controls are only in the Site
  schedule, not in FIG 01's "Place the mass and choose the front" fold. The manager's "A lane behind the lot?" at 01 does
  not show an architect's answer.
- **The plans follow the lane** (same evening; Kai said yes to it). `layout.lane_side(massing)` is the lane's side in the
  plate's own frame, from `lot.sides`, turned with a mass's `angle_deg`. `_lane_end(lane, across)` is where that is in
  `_solve`'s frame: y0/y1 are the strips' outer faces, x0/x1 the strips' ends. With no lane set it reads as the rear,
  and every layout is as before.
  - **A lane along the corridor:** the core takes the lane's strip (`core_y`). In the corridor-across arrangement, a lane on
    the lot's left puts the core on that frame's front strip.
  - **A lane at an end of the corridor:** `lane_pull` moves the main core toward the exit stair at that end, only with
    a stair at each end. `_solve_plate` tries a pull of 1.0, then 0.5, and keeps one only where it places as many homes
    with exits no worse. The moved core zone carries `toward: "lane"`. The lobby goes to the street's other end
    (`lobby_at`) and the amenity goes with it. The services are placed first, so the street's rooms do not fill the
    lane's end.
  - **The services:** `serv_prefer` and `place(..., at="lane")` work in either frame now. Point towers use their
    lane-side strip. Walk-ups are unchanged (services behind the landing). Each ground-floor services zone carries
    `lane` (whether it stands against the lane), which `_check` reads ("on the ground floor, against the lane").
  - **The record:** `plate.lane` and one warning line say where the services and the core went.
  - **Tests:** `tests/test_lot_edges.py` `LanePlans`; 513 tests.
  - **Checked in the browser** on 183 E Georgia St: with the lane behind, the services are against it and the core is on
    its side. Set to the left as a test, the plans put SV and the core at the left end and the entry and amenity at the
    E Georgia end; exits pass and 35 homes are placed either way.
  - **Not done:** ground-oriented homes and towers on a podium have not been checked with a side lane.

## The generalist tool, first pieces (29 Nov 2026; the plan is `docs/generalist-plan.md`)

Kai: First Read becomes the tool for five kinds of user (developer, architect, homeowner, city planner, cohousing
planner), with the non-profit funding memo as one case of it. "First Read" stays the name of the whole tool; the
subtitle and the case's own name are Kai's to decide and are unchanged. Built this day, WP0 to WP4, WP6 and WP9:
- **Roles (WP0).** `ffm/ui/roles.js`: `ROLES` (label, the layout it opens in, `depth` per function, `built`,
  `plain`, `no_funders`), `setRole`, `initRoles`, the "Who are you?" `<dialog id="role-dialog">` and `#role-btn` in the
  top bar. The role is kept per browser (`ffm.role`, also `?role=`), sets `data-role` and `data-plain` on `<html>`, and
  calls `setMode`. The question opens by itself only on a first visit with no `run`, `tour`, `demo`, `mode`, `site`,
  `option` or `tab` in the link. Planner and cohousing are `built: false`: the dialog says "Drawn, not built yet" and
  opens the nearest layout. A `plain` role (homeowner) reads the six statuses in plain words through `pill`
  (`core/util.js` `PLAIN_STATUS_WORD`; the status's own word stays in the title). The homeowner flow itself (WP5) is
  not built: the page is the manager's with plain status words.
- **The package (WP1).** `ffm/package.py`: `build(ledger, massing, layout, proforma, made)` gives
  `first-read.package/1`: who hands it over, the run's stamp, the site and option, the lot, the envelope and masses,
  `guidelines`, `schedule` (the layout's program, each row with an id P01…), `blocks` (every zone with its row's id),
  `placed` (asked against drawn per row), the answers and open items. `check`, `inputs`, `write`.
  `python -m ffm package --out <run folder> --by … --to … --role … --revision …`; `POST /api/package`; in the browser
  `engine.pack`. The page has no "open a package" button yet: the architect opens the run as before.
- **A tested district (WP2).** `site.tested_district` (a district in the rules; a CD-1 or the district in force is
  ignored: `rules_loader.tested_district`). `district_of` returns it; `in_force_district_of` is the old meaning.
  `Rule.applies_to_site` matches layer A against the tested district and every other layer against the zoning in
  force. `engine.evaluate` marks each of the tested schedule's results ("Read against RM-4, a district tested here;
  the lot is zoned RM-1"), turns a pass into conditional, and records `run.zoning` {basis, district, in_force}.
  `summarise`: outright reads "not assessed" (the lot as zoned was not read), by rezoning is the verdict of the policy
  rules and the tested schedule together, and `coverage.tested_district` is an open item for a rezoning planner. With
  no tested district every output is as before. The page: "Zoning the run reads" on the site card
  (`route-stage.js` `lotsAndZoning`, `testableDistricts`; `guide.js` `guideTestDistrict`) and a row in the Site
  schedule. The page's `districtOf` is still the zoning in force.
- **Lot assembly (WP3).** `ffm/assembly.py`: `merge_rings` (corners within 0.3 m are one point, a corner on a
  neighbour's line splits it and is moved onto it, lots adjoin on 1.0 m or more of shared line; a lot across a lane or
  meeting at a corner is refused with the reason), `merge_lonlat`, `assemble_sites` (the merged parcel, its area and
  equivalent rectangle, the first lot's context moved into the merged lot's frame, `site.assembly` {lots, shared,
  districts, one_district}; an assembled site passed in is taken as its lots, so a third lot joins two). Lots in
  different districts give `zoning_district` None. The engine adds `coverage.assembly` and, with no tested district,
  `coverage.assembly_districts`. `python -m ffm assemble a.json b.json [--test-district RM-4] --out …`;
  `POST /api/assemble`; `engine.assemble`; on the page "Add an adjoining lot" on the site card (`guideAdjoin`).
  Checked on the City's parcels: two adjoining private R1-1 lots (addresses kept out of the repository) merge to
  747.8 m² (373.9 + 373.9), and the lot behind them is refused, 6.1 m away across the lane.
- **District guidelines (WP4, the table).** `package.guidelines(ledger)`: one row per figure the schedule sets (use,
  FSR, height, each yard) with the limit, the option's figure, the status, the clause and the document. Sent with every
  run (`run.guidelines`; `pages.py` writes `guidelines.json` beside each published run) and drawn at the head of the
  Clauses tab by `memo/guidelines.js`. Not built: the site section as its own sheet, and fire distances (they wait on
  the Vancouver Building By-law's spatial separation tables, which Kai saves by hand).
- **No public funding (WP6).** `option.public_funding` false: answer 2 reads "Not sought", no layer E result is an
  open item, the programs stay in the ledger (`funded.not_sought`). A role with `no_funders` sets it on an option that
  has not answered, at Run (`runs.js`). The Option schedule has the row.
- **A package in Revit (WP9, parts 2 and 3).** `revit/first_read_package_pyrevit.py` (set `FIRST_READ_PACKAGE`; the
  same three ways to run as the massing script): the lot as a flat toposolid with lot and envelope lines, one Mass
  DirectShape per block with the block's id in Mark and "P02 | Two-bedroom | asked 318.4 m2 in all" in Comments, a
  Mass schedule grouped by Comments, and `first_read_package_result.json` with asked against built per row. Run
  headless in Revit 2026 from the office template on 29 Nov: site, blocks and schedule all "ok", 42 blocks. The .rvt
  has not been opened and looked at; the script does not strip the template's links as the massing script does. Not
  built: elevations, each lot of an assembly as its own property line, asked area as a schedule column (needs a shared
  parameter), anything written back from Revit.
- `tests/test_generalist.py`; 540 tests. Committed 29 Nov (19d6c48).
- **Open and download a package on the page (30 Nov).** `ffm/ui/handoff.js`: `downloadPackage` (More formats,
  "Package for an architect"), `openPackage` and `wireHandoff` ("Open a package…" in the Site schedule and "open a
  package" on the stage's first card; `#package-file`). Opening sets the package's site and option as the page's,
  unsaved, says who sent it and its run's stamp, and runs nothing. `guide.package` keeps who it came from.
- **The started packages finished (30 Nov).**
  - WP2: `suggest()` names the route on a tested district ("Rezoning to RM-4 (tested here, not in force)",
    `fields.rezoning_path.basis` "tested"). It still assumes a non-profit and social housing tenure for every role.
  - WP3: `boundary.assembly_lots(site, orientation)` gives each lot's ring in the lot's own frame; `massing.build`
    records them as `lot.lots`, FIG 01 draws them in a long dash (`plan.js`), the package carries `lot.lots_m`.
    `assembly._replace_context` adds what the other lots' own lookups saw (by id) to the first lot's surroundings.
  - WP4: `ffm/fire.py` `read(site, massing)`: each face of the proposed mass, the lot line it looks at, what runs
    along it (said or assumed), the distance, and the limiting distance (to the lot line beside a neighbour, to the
    centre line of a street or lane). It ends in an uncertain item, `coverage.fire_openings`, never a pass: the
    spatial separation tables are not in the rules. `DEFINITION` is typed from recollection (`verified: false`);
    10.05 m to a street's centre line and `LANE_TO_CENTRE_LINE_M` are declared placeholders
    (`context.street_to_centre_line_m` / `lane_to_centre_line_m` override them). It rides in `guidelines.fire`
    (`package.guidelines(ledger, massing)`) and is the "Check fire distances" fold in the guidelines card.
  - WP9: the Revit script binds five shared instance parameters to Mass (`FR Row`, `FR Program`, `FR Level`,
    `FR Asked m2`, `FR Block m2`; the file is written beside the package), fills them on every block, puts them in the
    schedule grouped by row with totals, draws each lot of an assembly, and reads the model back: `read_back` finds the
    masses by application id and sizes them by their own boxes, the check compares those with the asked areas, and
    `package_from_revit.json` is the package with the blocks as they stand. `FIRST_READ_READBACK=1` on an open model
    builds nothing and only reads. Run headless 30 Nov: parameters, site, blocks, schedule "ok", 42 read back. Still
    not built: elevations, and the page opening `package_from_revit.json` as an edited layout.
  - WP0: `memo/tabs.js` `ROLE_TABS`: a homeowner opens on Answers and Drawings, a developer and a cohousing planner
    on those plus Clauses and the comparison; "Every part (n)" on the strip shows the rest for the visit. A link with
    `?role=` and no `?mode=` lays the page out for that role even when it opens a run.
- **Who a lot is read for, and the homeowner's first stop (30 Nov, WP5 begun).**
  - `site.reading_as` {tenure, proponent_type, public_funding}: `suggest.reading_as(site)` is the tenure the limits are
    read under in `envelope_for`, `_envelope`, `_social_fsr`/`_social_height`, `lot_reading` and `read_site`; blank is
    social housing, as every suggestion was (`SOCIAL_PROBE`). The suggested option takes its tenure, proponent type and
    `public_funding` from it. A role with `no_funders` (homeowner, cohousing) gives a site that has none
    {other, private, false} (`roles.applyReading`, on taking the role and in `guideUseSite`) and starts from the
    outright candidate with no program in view. Asked at 01 as "Will the homes be rented, or owned?"
    (`reading_as.tenure`, for a homeowner, a developer and a cohousing planner).
  - `site.intent` (convert, laneway, both, rebuild), asked of a homeowner at 01: the engine adds `coverage.laneway`
    and `coverage.conversion` as uncertain items with who to ask (no laneway house clause and no building by-law
    reading of a converted house are in the rules), and the page sets `keep_existing_buildings` from it.
  - "On the lot today" on the site card (`standsToday`): the buildings the lookup found on the lot, their ground area
    and share of the lot, from `osm.buildings_on_site_omitted`, which now keeps each one's `polygon`, `levels` and
    `footprint_m2`.
  - The homeowner's stops 02 and 03 (30 Nov, later the same day; `plainRole()` in route-stage.js reads `data-plain`):
    02 "What could go on your lot?" says what the lot takes in one sentence from `reading.lot.yield` and the
    Province's small-scale minimum, then the building type and the four figures, with no programs, candidates or
    operating brief; 03 "Check it, then run the rules" asks for no decision and no money and says the money is not
    worked out for an owner. The other roles' cards are unchanged (two older tests read their markup).
  - The memo's front in plain words (`memo/plain.js`): `plainSentences(run)` (the lot, the intent, what was tested, the
    building area the yards leave, how many homes the first plans fit, the verdict in a sentence that never says
    approved, how many things are open), the open items with the plain status and who to ask, "Download the summary"
    (`plainDocument`: one HTML page with the massing drawing, that prints) and "Get the file for an architect" (the
    package). For a plain reader the funders and money answers are left off the Answers tab and the board PDF button
    is hidden; the ledger still holds them.
  - A kept house on the plan: with `keep_existing_buildings` true, `massing.build` records `lot.existing` (the
    footprints the lookup found, turned with the lot) and FIG 01 draws them in a fine dash. Drawn, not subtracted.
  - Walked in the browser on a private R1-1 lot (373.9 m², address kept out of the repository): address, "keep the house and divide it", 4 homes on 3
    storeys at FSR 1.00, the run, the plain front with six open items. Not built: laneway house rules (they wait on
    the R1-1 sections Kai saves), any reading of the building by-law for a conversion, a cost range for an owner.
- **The companion site one level up (30 Nov; built by a subagent on Opus, checked here).** `home.html` is "Who are
  you?" with five doors, each from `roles.js`, each "Works today" or "Drawn, not built yet", into `app.html?role=<id>`.
  `who.html` is the five roles' flows; `case.html` is "Cases · Case 01 · a funding-fit memo for BC non-profit housing",
  with a new first section setting the case beside a market developer, an architect and a homeowner; `how.html` says it
  holds for every role and has the six statuses with the plain words. The subtitle everywhere (the site's headers and
  home eyebrow, the tool's top bar, the brand page's lockups and `brand/lockup-stacked.svg`) is **"the first read on
  what can be designed here"**, Kai's wording of 30 Nov after a role-played marketing panel offered others; "a
  funding-fit memo for BC non-profit housing" is now only the first case's name. Do not change it without Kai saying
  so. No page was added. A door to an unbuilt flow says so once
  the tool has opened (`roles.announceUnbuilt`, called by main.js after the link is followed).
- **Cohousing (30 Nov, WP7).** `ffm/cohousing.py`: `shared_spaces(households)` (a common room and kitchen at 4 m² a
  household, at least 40; a guest room 16; a workshop 20; a laundry 10: every figure a declared placeholder, in the
  module, not in the rules), `mixes(site, on, gfa, shared_m2)` (the suggester's `MIX_PRESETS` on the net floor less
  the shared spaces) and `read(ledger, layout, proforma)`, the group's table where `option.cohousing` is true:
  households, the shared spaces and their share of the floor, and for each kind of home its own floor, what it
  carries (its floor and an equal share of everything that is not a home) and its share of the pro-forma's capital
  cost, which add up to the total. The shared spaces are `option.layout.extra_programs`, so the plans, the package
  and the Revit schedule already carry them. `summarise` adds `coverage.cohousing_tenure` (how the group holds the
  land: a lawyer and a lender). `POST /api/cohousing` and `engine.cohousing` answer before a run; `run.cohousing`
  rides with every run. The page (`ffm/ui/cohousing.js`): at 02, "Shared spaces" and "Mixes that may work" for the
  cohousing role; while the option on the stage is still a suggestion the choices live in `guide.coh` and
  `applyCohousing` lays them over it (`stageOptionNow`, `useSuggestionNow`); the memo's Answers tab ends with the
  group's card. The role is `built: true`, sets `option.cohousing` at Run, and is asked the intent question; the site's
  door and flow say "Works today". Walked in the browser on two adjoining private R1-1 lots assembled (747.8 m²): the
  usual spaces (86 m²), the family mix, 7 households at about 107 m² a household. Not built: reuse of an existing
  building as its own reading, a split of the shared cost by home size, the land's legal form, operating costs.
- **The city planner's area (1 Dec, WP8).** `ffm/area.py`: `fetch(lat, lon, radius_m)` (the City's parcels, zoning
  districts and 2009 building footprints around a point; network) and `read(data, on, tested, selected, tenure)`
  (pure): every lot read by `suggest.lot_reading` under its own district (found by the lot's centre in the zoning
  polygons) and, for the selected lots, under a tested one; `totals` {as_zoned, scenario, change, existing} in homes,
  people, floor, FSR and homes a hectare; `by_district`; each lot's ring, buildings and a schematic envelope in metres.
  Lots of one district and size are read once (a cache). Placeholders, printed with every result: 2.1 people a home
  (`PERSONS_PER_HOME`, typed from recollection of the 2021 Census, to confirm), frontage as the shorter side, density
  over lot area only, a floor every 3 m of the 2009 footprints' height, schematic envelopes; a district not in the
  rules is "not assessed", never zero. `GET /api/area?q=&radius=` and `POST /api/area/read` on the server;
  `staticAreaFetch` and `engine.areaRead` on the web. The page (`ffm/ui/planner.js`): the planner role (`built: true`,
  mode reader, `planner: true`) takes the memo pane with an address and radius, a district to test, a tenure, the plan
  (lots by district, footprints, envelopes, homes on each lot; a lot pressed joins the lots the test is put on), the
  same in a simple axonometric, the totals table and every lot in a fold. Checked on a private R1-1 lot at 90 m: 58 R1-1
  lots, 268 homes as zoned, 424 with RM-4 on all (+156 homes, +327 people), +3 with RM-4 on one lot. The drawings
  were checked by their coordinates, not by eye (the browser pane was hidden). Not built: a city-wide map, saving and
  comparing scenarios, a report to download, streets in the density, indicators beyond these.
- **The planner's home redesigned (1 Dec, through /impeccable; Kai: "home page should be plan view or axon view with
  current buildings and their current massings... search for site/sites or select a site from the map and test
  rezonings... a results panel should pop up"; he chose a pannable city map and a sheet docked on the drawing).**
  `planner.js` is rewritten: a Leaflet map fills everything under the bars (`.planner`, fixed; the tiles in half tone);
  below zoom 14 a hint, 14 to 16 the zoning districts' outlines (`GET /api/area/zoning`, `area.zoning_around`), from 17
  the lots within 200 m of the centre with the 2009 footprints on them (`GET /api/area?lat=&lon=&radius=`), read as
  zoned. Plan | Axonometric swaps the map for the same lots on white paper, the buildings as massing. A lot is chosen
  by pressing it or by `Find` (`GET /api/geocode`; the lot under the found point is chosen once drawn; each find adds
  one). The first lot chosen brings in the sheet (`.pl-sheet`, right edge; a bottom sheet under 760 px): the district
  to test, the tenure, the table as zoned / tested / change for the lots chosen (a second `POST /api/area/read` on
  the chosen parcels alone, with every zoning and building record seen kept so lots off screen are still read), the
  lots with Remove, and what the figures are not. The view is kept per browser (`ffm.planner.view`); it opens on the
  demo case's block. The drawing's colours are the `--c-*` tokens; seven district washes are `--c-district-1..7` on
  `.planner`. Two engine changes came with it: `suggest(..., _fit_plans=False)` and `lot_reading(..., fit_plans=False)`
  skip the floor-plan fitter (an area of 142 varied lots took half an hour to read with it and takes half a second
  without; the homes are then the floor area's count), and `area.fetch` asks every page of a dataset at once. Lots
  and buildings carry `ring_lonlat`; a lot carries its `index` among the parcels. Inspected once at 1366 px and 375
  px with real data; the fixes after that round (the sheet's entrance playing once, the token colours) were checked
  in the DOM only, because the browser pane had suspended the page's network.
- **The axonometric after Kai looked (1 Dec: "pan and zoom in axon... show the proposed rezoning envelopes...
  annotations for streets and topography"; then "allow planners to edit heights and footprints of proposed rezonings").**
  - `area.fetch` also brings the City's `public-streets` and `elevation-contour-lines-1-metre-contours` (each contour
    runs across the city, so `clip_contours` keeps only the runs inside the radius; `streets_from` names the blocks);
    `area.read` returns `streets` [{name, points_m, ground_m}], `contours` [{elevation_m, points_m, points}], `ground`
    {lowest_m, highest_m} and each lot's `ground_m`, the height of the contour nearest its centre above the lowest in
    view. The web build fetches and clips the same in `staticAreaFetch`.
  - `axoSvg` draws, from the ground up: the contours at their heights (every fifth heavier, each elevation named
    once), the lots at their ground level, the streets with each name once along its longest block, the buildings,
    and over each chosen lot its own schedule's envelope and the tested one, drawn last with "RM-4 · 9.9 m · 7 homes";
    a building under a tested envelope is ghosted. `wireAxo` makes the sheet drag and zoom by moving the SVG's view
    box (wheel about the cursor, drag, + − and All buttons, arrow keys, + − 0; `V.axoView`, reset when another area
    is read; a drag that ends on a lot is not a choice). The plan carries the contours too.
  - A planner's own envelope: `area.read(..., own={"height_m", "coverage"})` and `_own_envelope`: on the lots chosen
    the floors are the height over 3.3 m, the floor area the footprint times the floors, the homes what that floor
    holds; `lot.own.over` says where the figures go past the tested schedule (or the zoning in force). The sheet's
    "Shape the envelope yourself" fold (height in metres, footprint as a share of the lot; both needed) sends it, the
    table's column reads "Your envelope", and a line says how far past the schedule it is. Arithmetic on the
    planner's figures, said so beside the result; it works with or without a tested district.
  - Checked in the page with real data: 38 contour runs named 43 to 54 m, ten street names, two tested envelopes with
    their labels, the wheel changing the view box; the own envelope through the server route. Not seen by eye: the
    preview pane crops its captures and suspends the page's network. `tests/test_generalist.py`; 567 tests.
  - Later on 1 Dec (Kai: the massing "offset" in axon; then "transparency to the tab on the right... full comparisons
    for the zoning changes in the 'what these figures are' expand... from actual district schedules... rotate the axon...
    street trees... when two sites are combined, the combined lots should be considered as one property"). The chosen
    lots are read from the area's own centre (`readSelection`; the first lot's centre had shifted every tested envelope)
    and `axoSvg` re-places envelopes by `shiftOf` after a pan. `area.read(..., assemble=True)` (the planner sends it):
    chosen lots that share a lot line (`_adjoining_groups`, `assembly.merge_rings` per pair) are one site in the scenario
    (`_assemblies`: merged outline, frontage the merged rectangle's shorter side, one reading, one envelope); `assemblies`
    in the result, members carry `assembly`; totals count the assembly once; as zoned each lot stays a parcel. Trees:
    `area.fetch` and `staticAreaFetch` bring `public-trees` (`trees_from`), `read` returns `trees` in metres (crown
    `TREE_CROWN_SHARE` 0.6 of the height, `TREE_HEIGHT_UNKNOWN_M` 6 m, both placeholders); plan circles and axon trees.
    The axon turns (`V.axoAngle`; ⟲ ⟳ 45°, [ ] 15°, Shift-drag; about the middle of the view, `axoGeom` fixes the scale by
    the area's reach so a turn never resizes), walls drawn far to near, a compass overlay. The sheet is frosted
    (`backdrop-filter`, opaque under reduced transparency). The fold holds `schedulesHtml` (the in-force and tested
    schedules' figures from `state.rules`, differences marked, sources linked) and `lotsCompareHtml` (lot by lot, an
    assembly as one row). Checked in the page on 876 + 882 E 19th Ave (748 m² as one, 14 homes under RM-4) with 855 alone.
- **Three role-played architects ran the architect flow, and the top ten findings were fixed (1 Dec;
  `docs/user-tests-2026-12-01/README.md` has the ranking, what was fixed and what was left with the reason).**
  `fire._runs_along` returns a basis ("said", "on file", "assumed"): a corner's other street
  (`site.osm.frame.snapped_m.cross_street.side`) and a lane the lookup suggested are read before a neighbour is
  assumed, and the centre line is half a recorded `context.street.width_m` / `context.lane.width_m`. The memo's
  outright sentence takes the routes' word where the two would contradict. `cli` says which homes the money counts.
  A rule of the zoning in force, on a tested run, reads "this run reads RM-4, tested in place of the zoning in force
  (R1-1)". `package.guidelines` adds a "Yards" row (uncertain) where the rules hold no yard clause, `to_confirm` and
  `verify` on a figure cited at second hand (`engine.source_unverified`; the run's `coverage.schedule_unverified`
  item keeps to `verified: false`, as decided on 16 Nov), and a note where a rezoning is approved; `guidelines.js`
  prints the clause whole. In the Architect layout the table heads the Answers tab (`archFirst` in memo.js). The
  suggester keeps the floor area's homes where the first plans place under half of them. The massing labels a tested
  schedule's mass "RM-4, tested, not in force". `boundary._face_edge` matches a road by `osm.norm_name`. The package
  script makes a Level per floor (`levels_for`), removes an earlier run's masses (`clear_previous`), keeps each block's
  floor, kind and label in the read-back and addresses it back to the sender as the next revision. Left: the plan
  solver's spare floor and its core and corridor overlap, the FSR comparison's rounding (Kai's choice), exits passing
  on unverified figures, the limits a held schedule does not test, the diff's silence on the option's own figures.
  `tests/test_generalist.py` `AfterTheArchitectsRun`; 572 tests, one of which (`test_ui_modules`) fails while another
  session's uncommitted `ffm/ui/home-hero.js` sits in the tree unreached from main.js.
- **The plan solver after the architects' run (1 Dec, Kai: "Yes, the solver"; `ffm/layout.py`).** Three changes.
  (1) *The core stands beside the corridor, never across it.* The solver's cores are the lane strip's depth (the street
  strip's where the lane runs along the front), and the corridor runs past them unbroken, so the blocks sum to the
  plates (before, every core counted the corridor's 1.8 m twice: 308 m² on 375 Glen Drive). The corridor along a core's
  face is its elevator lobby: `_with_lobby` adds it back for `lift_room(core, zones)` and for the egress note on a deep
  core's front-and-rear stairs, so the elevators a core holds and the exits' readings are what they were.
  `net_corridors` (called in `_assemble` and `place_zones`) takes a core's crossing off a corridor drawn through one by
  hand or kept from an older plan (`crossed_m2`), so that floor is counted once too. (2) *A leftover too short for any
  home goes to the homes beside it.* In the bays the plan's slots share the run's leftover, and a smaller home in a
  larger bay takes the bay; homes placed one by one are lengthened at the end. Only where the leftover is shorter than
  the narrowest home of the program at that depth and no more than `SLACK_SHARE_MAX` (35%, a placeholder) of the homes'
  length; never on a grid or in a walk-up. A warning counts the homes more than `SLACK_SAID` (5%) over their brief.
  The home counts do not change; the spare floor does (998 E 19th Ave: 356 to 69 m²). (3) *A narrow, deep plate has its
  homes at its two ends* (`_ends_geometry`, `plate.arrangement` "ends"): homes across the width at the street end and
  the lane end, a short corridor at the middle of the width, an exit stair at each end of it on opposite sides (apart
  by 3.4.2.3's separation), the elevator behind one (a core with `stairs: "none"`, which `egress` does not count as an
  exit and `lift_room` reads as one elevator) and a room with no window wall in front of the other (the services on
  the ground floor). Tried on a plate deeper than wide, under two core bays and a corridor wide (15.8 m), of at most
  six storeys, with no grid or cores given; kept where it places more homes with exits no worse. On the 11.1 × 28.4 m
  plate of 3207 Main St it places 10 homes against 9, every one on the street or the lane (before, 4.7 m strips
  against the side lot lines), exits pass, and the homes are 50% of the floor against 28%. What is still short there
  is the mix: two one-bedrooms do not fit side by side on an 11 m plate. `zones_of`, `place_zones` and the editor's
  `zonesFromLayout` keep `stairs: "none"`. (4) *A wall on a neighbour's lot line has no windows* (Kai: "Yes, fix
  daylight"). `blank_sides(site, massing)` names the plate's sides (left, right, rear; never the front) where every
  face of the mass looks at a lot line with a neighbour beyond (`fire.read`, said or assumed) and stands under
  `blank_wall_m` from it (0.3 m: on the line, no side yard; a wall set back further is the fire distances' reading).
  `_assemble` puts them on `plate.blank_sides` and `daylight`, `proportions` and `_wide_deep` no longer take such a
  side as a window wall (a plate laid out turned a quarter reads them in its own frame, `turned`). `_solve_plate`
  does not take the corridor across the plate where that makes more windowless homes than the corridor along the
  street, unless that one's homes run past daylight too, and compares the narrow-lot plan on the homes that have a
  window wall. None for a mass turned on its lot.
  `tests/test_generalist.py` `ThePlanSolverAfterTheArchitects`; 579 tests, the two failing ones both read the other
  session's uncommitted home page (`home-hero.js` unreached, "two pages" in `home.html`).
- **Limits the schedules held and nothing tested (1 Dec, Kai: "Untested schedule limits"; `checks.district_setbacks`).**
  Three, each read again from the schedule saved in `inbox/` before it was written. (1) *Maximum site frontage*
  (RM-4 s.3.1.2.2, 45.8 m, `max_site_frontage_m` with `max_site_frontage_clause` and `max_site_frontage_variance`): a
  site wider than it is conditional, with the Director's power to vary it (s.3.1.2.11(a), for 100% social housing) and
  the other way out, keeping the lots apart; two lots assembled are where it bites. (2) *A corner site's exterior side
  yard* (`exterior_side_yard` {share_of_width, min_m, max_m, clause, plus?} on RM-3, RM-3A, RM-4 and RM-5: 20% of the
  width, 3.0 to 6.0 m; RM-3 adds 0.3 m for each 1.5 m or fraction over 12.2 m of height). `checks.exterior_side_yard`
  works it out where the lot's edges name a side as a street, or the site is a corner with no edges named. A named
  side is held to it with the front setback, which a street side takes (before, to the front minimum); with no edges
  named the side setback is read against it and the finding says to name the edges. (3) *The height the Director may
  vary to* is in the height check's values whoever may ask (`height_by_discretion`: max_m, clause, for, open), and the
  guidelines table prints it under the outright figure, "not this option" where the tenure does not open it. The
  table gains "Site frontage" and "Exterior side yard (corner)" rows, and a row takes its own standing where the check
  records one (`values.row_status`), so a site over its frontage no longer marks its yards conditional. Still held in
  notes and not tested: building depth and width limits (R1-1, RT-5, RT-7, RT-8, RT-10, RT-11, RM-7, RM-8, RM-10,
  RM-12), dwelling units a hectare (RT-5, RT-8, RT-10, RT-11, RM-7 to RM-9), a side yard that depends on the
  neighbour's district (C-2 family, RR-3, M-1), RM-4's minimum site area (550 m², s.3.1.2.1) and its height envelope
  from the north property line (s.3.1.2.8), front yards set by the neighbours' average (RT-3, RT-8, RT-10, RT-11).
  *The suggester sets it* (Kai: "Yes, the suggester"): an option may state `setbacks_m.exterior_side`, the yard a
  corner's side on its flanking street takes (`boundary.yard_for`: blank, the front's, as before; the field is in
  fields.js as "Flanking street setback"). Where the lot's edges name the flanking street, `suggest` sets it to the
  schedule's figure (the most the schedule asks where it grows with height, RM-3) and cites the clause; where no
  edge is named it keeps the side yard on both sides and asks the architect to name the edges (`unsure`, key
  `lot_edges`). The schedule's own page (schedule.js) still shows the front's figure for that side.
  `TheSuggestionKeepsACornersExteriorSideYard`. `tests/test_generalist.py` `LimitsTheScheduleHeldButNothingTested`; 593 tests pass.
- **The planner's kept scenarios (1 Dec, Kai: "Planner scenarios next"; `ffm/ui/planner-scenarios.js`, wired in
  planner.js).** Under a reading in the sheet, "Keep it as" and "Keep this scenario" keep what is tested: the lots
  (with their parcel records), the district or the planner's own envelope, the tenure, the engine's totals as zoned and
  as tested with its changes, its notes, the date and the rules date (`snapshot`). They live in this browser
  (`localStorage` "ffm.planner.scenarios", twelve at most, the oldest let go), like the name and the map's view. "Kept
  scenarios" in the sheet is a row a scenario: homes, people and floor space ratio as tested, each with the engine's
  change from the zoning in force beneath; the caption says they are on the same lots only if the planner chose the
  same lots. Pressing a name puts its lots and its test back on the drawing and asks the engine again under today's
  rules (`openScenario`, `V.reopen` read at the end of `loadView`), so a kept figure and a fresh one can differ, and
  the row is the kept one. With no lot chosen the bar offers "Kept scenarios (n)" and the sheet holds them alone.
  "Download the comparison" writes a Markdown file (`reportMarkdown`): a table across the scenarios, then each with
  its lots, its test, its figures, what stands today, the lots not assessed, and the engine's notes once. The page
  works no figure out. Not built: scenarios shared between people, the report as a PDF, a drawing in the report.
  `tests/test_generalist.py` `ThePlannersKeptScenarios`; walked in the browser on two lots on E 20th Ave.
- **An architect with no site chosen is asked for one (1 Dec, Kai: "it should prompt the architect to select
  site/sites if none have been chosen so far").** Before, the demo case loaded under every layout but the manager's, so
  an architect landed on 998 E 19th Ave whether or not they had chosen it. Now `main.js` loads the demo unasked only
  under a reader's or operator's page (and so under the planner's map), marked `state.sitePreloaded`; the architect
  starts with no site, like the manager. `route-stage.js` `sitePick()` (architect, no run, no site chosen or
  `guide.pickingSite`) joins `stageShown`: the stage shows its first stop only (the address, the parcel to check, what
  the open data could not tell, adjoining lots, a district to test), with "Use this site: open its schedules", which
  gives the pane back to the quiet memo and the schedules (`goStop`). Taking a role that works on a site puts an
  unasked, unedited demo away (`roles.setRole`, `files.clearPreloadedSite`); a site the person chose, typed into or
  ran is never replaced by a change of role. *The planner's lots come along:* leaving the planner with lots chosen on
  the map (`planner.chosenAddresses`), the first is looked up and shown for the person to confirm (`roles.offerLots`),
  and each of the others waits in the adjoining lot's field in turn (`guide.fromPlanner`, guide.js). Walked in the
  browser: planner to architect with no lot, and with two lots on E 20th Ave assembled. `tests/test_site_prompt.py`.
- **The question that opens the tool (7 Dec, Kai: "after users open the tool from the website for the first time,
  there should be an automatic prompt asking for roles"; "a small graphic for each role along with descriptions";
  through /impeccable, Kai choosing from two wireframes).** *Every first visit is asked*, whatever the link: before,
  a first visit on a link to a memo or the walkthrough opened with no role and never asked. `roles.initRoles` opens
  the question whenever no role is kept and the link names none; the link's memo opens underneath, and a layout the
  link named (`?mode=`) is kept by the first answer (`keepLayout`). Since 9 Dec (Kai: "when opening the tool, it
  should ask what you are") a kept role is asked too, once a tab (`ASKED_KEY`, sessionStorage), with the question
  opening on it, so Continue, Close or Esc keeps it. Not asked: a reload or a link inside a tab already asked, a link
  that names the role (the site's doors and its address form), and a memo a person sent (`#send=`, laid out for whoever it was sent
  to). *The question is a list and a panel* (Kai chose it over a grid of tiles with pop-up text): the roles down the
  left, each with a small drawing; the panel beside them shows the role in hand, with the drawing larger, its line,
  its steps, its note and the one button. The panel follows a mouse down the list and the keyboard's focus (arrow
  keys, Home, End); a finger presses. On a phone the list runs sideways above the panel. *The drawings*
  (`ffm/ui/role-art.js`, `roleArt(id, small)`) are line drawings of the kind of work, in the drawing tokens on white
  paper, one drawing at both sizes: a memo sheet, lots taken as one site, a plan with its section line, a house on its
  lot, a block of lots, homes round a court, a building in section. They are pictures, not data. Motion: the dialog
  rises 8 px once and the panel's contents 4 px on a change, off under reduced motion. `tests/test_role_prompt.py`.
  *One size, short words* (8 Dec, Kai: "the window size should remain consistent"; "the text is too long in all the
  descriptions"; "best UX UI design practices in this initial flow"): the dialog is a fixed height with the button
  held at its foot. Each role has the prompt's own words beside the ones other code reads: `ask` (one line, at most 16
  words) and `flow` (three or four steps of at most three words, printed in a row with a drawn chevron between); `line`,
  `steps` and `note` stay as they were for the status line and the tests that read them. What a flow does not cover
  (`note`) is a closed fold, "What it doesn't cover yet". The first visit's button reads "Skip for now", and the panel
  says the answer can be changed from the top bar. The panel follows the pointer after a 70 ms wait and only until a
  role is pressed or focused (`held`), so a hand crossing the list to the button does not change the answer; pressing
  a role twice takes it; the keyboard starts on the question, not on Skip.
  *The first screen after it says less* (8 Dec, Kai: "Yes, that too"): on "Start with the site" (the manager's
  stage, `route-stage.js` `stageHtml` and `cardSite`, and the map's lines in `site-map.js`, which the architect's flow
  shares) each explaining sentence is one short line, and what stood in brackets beside the demo case and the sent file
  is now each link's title. Nothing offered was removed. The architect's own first step (`architect.js`) is the
  architect session's and was left alone. `tests/test_first_screen_words.py`.
- **The low-rise, mid-rise and high-rise apartment districts, and the City's tower standards (8 Dec, Kai: "add in the
  tower typologies to the tool for midrise apartments and highrise apartment district guidelines"; "R3,4 and 5").** Read
  from four PDFs Kai saved in `..\00 Research\` (the R3, R4 and R5 schedules, consolidation of October 2026, and the
  City-wide Design and Development Guidelines, approved 27 Oct 2026); the Residential Tower Floor Plates bulletin was not
  saved and is not read. *The schedules* are 18 layer A rules, each verified: a floor space ratio rule a sub-district
  (R3-1, R3-2, R3-3, R4-1, R5-1 to R5-4), and height, yards and uses per schedule. Every figure is a row of `fsr_table`
  or `height_table`; `checks._row_fits` gained the conditions these schedules attach: `toa` (a transit-oriented area),
  `min_below_market_share` (the schedule says of the residential floor area; read from `option.below_market_unit_share`,
  a share of homes), `min_social_share` (all of it for a social housing option, else `option.social_housing_share`, a
  field no form asks for yet) and `min_non_residential_m2` (139 m² makes a building mixed-use). A condition the option
  does not state is not met. R4 and R5 carry the R3 rows too, since a low-rise building there is regulated by the R3
  district; the tall form needs 1,532 m² with 45.7 m of frontage, or a corner of 1,348 m² with 40.0 m. Yards:
  `yards_by_height` (`checks.low_form_yards`) gives a building of at most 27.5 m the R3 yards and no maximum frontage;
  taller ones take 3.7 / 3.7 / 6.1 m and the 60.7 m maximum frontage. Not tested: rental secured where rental housing
  is demolished, R5-1's 6.60 with a City child day care, the frontage the Director may reduce to 30.2 m, the 7.3 m
  between buildings on one site. *The tower standards* are one layer C rule, `cov.design_guidelines.towers`, check
  `tower_guidelines`: the floorplate against Table 2.3 (about 670 m², 746 m² for non-market housing or a tall tower),
  no side over 29.0 m (S2.3.1), whether the plate stands in the room the typical tower setbacks leave on the lot (24.4 m
  between residential towers: 3.7 m front, 12.2 m interior sides, 9.1 m to a rear lane, 12.2 m without one), and the
  podium against 15.2 m (21.3 m for non-market housing). Guidelines are weighed by the Director, so a figure outside
  one is conditional, never a fail; not applicable to a building that is neither laid out as a tower nor over 27.5 m.
  The plate is the massing's 650 m² placeholder unless the option states `tower_plate_m2`. *The suggester*: where a
  schedule allows a building past the wood-frame standard and more floor area than six storeys hold on the plate, it
  takes the fewest storeys that hold the floor area on a tower plate, up to the height (R5-1: 18 storeys; R4-1: 12),
  with no construction type chosen. A rule with no version in force on a date now still names its source
  (`engine`). *The massing places the tower by those setbacks* (Kai: "Yes, place the tower"): `tower_guidelines`
  records `tower_setbacks_m` (front, rear, left, right in the lot's frame; a corner's flanking side from the lot's
  edges, else its right side, `flanking_side_assumed`), and `massing.build` stands the tower inside that room, cut to
  the yards' envelope, where the room holds the plate (`tower.placed_by`); where it does not, the tower stays centred
  and the warning says so. Over a podium, the podium now runs from the street back to at least the tower's rear face
  and is never narrower than the tower (before, a shallow slab let the tower hang past it front and back). Not for a
  plate box turned on the lot. Not done: the planner's envelopes do not draw a tower; no form asks for the social
  housing share. `tests/test_r3_r4_r5.py`.
- **The published site behind a passcode (30 Nov, Kai: "temporarily... closed to the public... a passcode to open
  for a test").** `python -m ffm gate --new | --set <passcode> | --off` writes or removes `site-gate.json` at the
  repository root (a salt and the passcode's SHA-256, never the passcode; `--new` writes the passcode to
  `site-gate.local.txt`, gitignored). `pages.build` reads it (`read_gate`) and `_gated` puts a small inline script at
  the top of every published page's head: the page stays hidden behind a form until the hash matches, and the browser
  keeps the match (`localStorage` `first-read.gate`). The local server is not gated. It keeps casual visitors out and
  nothing more: the files are still served and the repository is public. To open the site again: `gate --off`, then
  publish. **Opened on 12 Dec 2026** (Kai, for the final submission due 13 Dec, whose tool link must open for anyone):
  `site-gate.json` is removed, so First Read and BCHFT are published with no gate. Do not close it again unasked.
- **The home page redesigned (30 Nov, `/impeccable`; Kai chose a hero drawn from the tool's data, real captures of the
  tool, the doors right under the hero, and a warm, plain voice to "you").** This replaces the "Who are you?" home of
  the bullet above; the doors and the subtitle stand.
  - **The hero** is an axonometric of 998 E 19th Ave drawn by `ffm/home_art.py` (`python -m ffm.home_art`) from
    `sites/998-e-19th-ave.json`'s `osm` block and `outputs/998-e-19th-ave/as-approved/massing.json`, inlined into
    `home.html` between `<!-- block-drawing:start -->` and `<!-- block-drawing:end -->`. Neighbours' heights are guessed
    from their OSM kind (`NEIGHBOUR_HEIGHT_M`; the credit says so). Re-run it after the massing or the context changes.
  - **The address form** on the drawing sends `?address=&role=` to app.html; `main.js` `followLink` puts the address
    into `guide.address` and calls `guideLookup()` when the link opens no run or tour. Arriving from the site, a
    cross-document view transition could throw "Transition was aborted"; `transitionNoise` in main.js ignores it.
  - **The doors** carry no "Works today" any more (every role is built); each is one stretched link from its h3, with
    the role's words from `roles.js` (rewritten warmer that day, and `who.html` to match).
  - **Captures of the tool** (this ends "no screenshot of the tool is used anywhere"): `ffm/ui/shot-memo.png`,
    `shot-drawings.png`, `shot-homeowner.png`, and for phones (`<picture>`, under 600 px, at 2x)
    `shot-memo-phone.png`, `shot-drawings-phone.png`. All are headless-Edge captures of the committed R1, cropped,
    each with its provenance in a PNG tEXt chunk (`impeccable embed-prompt`). They are in `server.SITE_FILES`, so
    `pages.py` publishes them. Retake them when R1's look changes.
  - No eyebrow, kicker or section number above a heading on home; "By the numbers" was cut and its figures went into
    the pipeline's caption. The surface brief is `.impeccable/surfaces/ffm-ui-home-html.md` (its direction contract).
  - Reviewed by a finish reviewer (Opus, two rounds): the eight fixes it asked for were made; the last round left the
    phone captures and the doors' accessible names, both fixed after it.
- **The hero animated, the Who page as situations, a sixth role, and the site critique's fixes (1 Dec 2026).**
  - **The home hero is 375 Glen Drive, live** (Kai: "change the hero image into an animation", "build for 375 Glen Dr
    instead"). `ffm/home_art.py` is now two configurations, `HOME` (375, live) and `WHO` (998, a still for who.html);
    `python -m ffm.home_art` redraws both. HOME writes the still SVG (`svg.ha[data-live]`) and the drawing as data,
    `<script type="application/json" id="ha-data">`, in metres in the lot's frame (the City's context turned by
    `lot.orientation`). `ffm/ui/home-hero.js` (a classic script, in SITE_FILES and excluded from the module test)
    projects it every frame: the block swings ±9° over 56 s and the building grows and shrinks floor by floor through
    three readings (as proposed: 15 storeys, 51.0 m, 163 homes, 80 shelter beds; the CHF what-if: 45.75 m, 110 homes;
    CD-1 (819) built out: 16 storeys, 48.8 m), 6.2 s each. The caption's `.ha-pick` buttons say which is up (a line
    fills over the hold); pressing one stops the advance; `.ha-pause` stops everything. Off screen, in a hidden tab
    and under reduced motion nothing moves. home_art checks each reading's "N storeys · H m" against its run. The
    home page's `#found` still reads 998 E 19th Ave and now names it ("a church lot on E 19th Ave").
  - **Supporting motion** (site.css, after "the home page's supporting motion"): the pipeline's steps arrive in order
    and its six layers tick A to F; the four answers land one at a time with their marks; "Read this lot" says
    "Reading…" once pressed (site.js, reset on `pageshow`).
  - **A sixth role, `nonprofit`** (Kai: "add non profit and developer as separate options"), first in `ROLES`
    (roles.js): the manager's flow with the funders sought and a board PDF; no ROLE_TABS entry, so it sees every tab.
    The home and Who forms' role select starts on a disabled "Choose who you are" and is `required`. Home has six
    doors (three by two), each "How a … uses it" linking to its situation page; what a flow does not cover folds behind
    `details.door-more` "Not covered yet". The site never promises "two pages" (a test guards home, how, who).
  - **Who it's for is a sheet index** (Kai locked it on the decision page; a UX designer's brief, Opus, guided it):
    `who.html` has a shorter hero drawn of 998 E 19th Ave (home_art WHO), the BC Housing case first at full width
    (`#nonprofit`, the case page's street elevation, copied in by who_art), then five rows smallest to largest, each
    one stretched link with a small drawing and its role, keeping the old anchors (`#homeowner`, `#cohousing`,
    `#developer`, `#architect`, `#planner`); the address form is the close. Six situation pages, top-level and in
    SITE_PAGES: `who-church-lot` (nonprofit, 998's memo and R1–R3), `who-house` (homeowner), `who-households`
    (cohousing, the group's table with no figures), `who-two-lots` (developer, joining and refusing lots),
    `who-supportive-housing` (architect, 375 Glen Drive, `shot-375-plan.png` and its phone crop), `who-block`
    (planner, a schematic block). `ffm/who_art.py` draws the small drawings (schematics in metres, no real house;
    the tower is 375's own mass) between `<!-- thumb:<id>:… -->` markers, and the elevation between `<!-- elevation:… -->`.
    (A row's drawing and its page's hero shared a `view-transition-name` until later that day; see below.) The surface brief is
    `.impeccable/surfaces/ffm-ui-who-html.md`.
  - **The site critique** (`.impeccable/critique/2026-12-01T15-55-58Z__*`, 22/36; Kai chose the top four): the eyebrows
    are gone from how, case and brand (brand's components text now teaches pills and no kickers); how.html gained
    `#roles` (what a role changes, for six roles, with the statuses table), the six calls merged into `#logic`, and the
    who-reads-which-layer-when grid from the case page; case.html leads with page one, the row and R1–R3, folds the
    two other sites into `<details>` (`#sites`), and says plainly that role-played reviews tested it and no practitioner
    has yet. Not done: the critique's P3 (phone tap targets elsewhere, `#keep`'s gap on home).
  - **Each situation's flow, and the heroes that build** (later on 1 Dec; Kai: "flow diagrams … inputs, rules and outputs
    as it applies", "build once, as a story", "in place of the give list"). Each situation page's "What you give it"
    list became `figure.pipe.pipe-sit`: the home pipeline with each of the six layers saying what it reads for that
    situation, and `li.off` (an empty ring, the reason kept readable) where a layer is not read or not sought. The
    readings were checked against the committed ledgers, roles.js and ffm/area.py (a block reads only the district's
    schedule and the Province's small-scale minimum). The heroes (`data-build`) build once when first seen: ground,
    neighbours, what stands today, then the building a storey at a time (who_art.py and home_art.py's WHO still draw
    each storey's walls as `.st` with `--i`, and a `.roof` with `--dy` that steps up in `steps(--n, start)`), then the
    dashed limits; "Play again" re-runs it; reduced motion stands built.
  - **The cohousing hero is a before and after, and "How it goes" is gone** (Kai, same day). who_art.py `households()`
    draws two houses on two lots (`kind="old"`, `.ha-before`) and the line between them (`.ha-lotline`), both hidden at
    rest; site.css (`svg.wt-households.play`) shows the houses, gives way the line as the joined site is outlined, clears
    the houses, then raises the shared floor and the homes. The situation pages' numbered steps were removed (the flow
    says the same); their "not yet" line and the church lot's three memos moved into What you get back (`.get-text`).
  - **Every animation plays on load** (Kai, same day: "animations should play when the pages first load... right now
    they show the end"). site.js arms every `[data-build]` drawing on every load; the view-transition names that carried
    a Who row's drawing onto its page, and the head `pagereveal` scripts (`window.frReveal`) that kept such an arrival
    built, are gone. home-hero.js opens on the empty lot and raises the first reading a storey at a time (`OPEN` 2.8 s,
    0.35 s after load, the label hidden until it stands); reduced motion keeps the still. Checked in the app's pane:
    the home roof climbs over about 3.2 s, and a Who row opens its page with the drawing building.
    To check a build at an exact moment, a temporary same-origin page that loads the situation in an iframe, adds
    `.play` and pauses its animations at `currentTime` works in headless Edge (virtual time does not say where the
    build is); delete it after.

## Send and Open (1 Dec 2026; the flow critique's P0, A/B tested with simulated users, Kai's choices)

A memo now reaches a second computer. Kai chose: a link carrying the memo's inputs plus a file as the record, no
hosting; a passcode note while the site is gated; a reply is R1a; the file holds the memo as recorded.
- `ffm/ui/send.js`: `makeLink` (the run's ledger inputs, deflate-raw and base64url after `#send=1.`, the context's
  query, trees, buildings and roads dropped in that order until the token is at most `LINK_MAX` 8000 characters; the
  link names `PUBLISHED_URL` from the local server, the page itself on the web build), `fileOf` (schema
  `first-read.send/1`, the inputs and the run as recorded: ledger, massing, plans, money; about 440 KB for 998 R1),
  `openSent` (a file shows its recorded run; a link reruns through `POST /api/read` and compares fingerprints),
  `syncArrival` (the `#arrival` band under the status line: who sent which revision for whom, "Read only." for a board
  member, the note, a changed-rules warning), `replyRevision` (R1 → R1a → R1b), `followSentLink`.
- `issue.js`: "Issue to…" is "Send R1…" / "Send back to Priya…"; the form (who it is for: architect, operator, board
  member, development manager; their name; from; a note) makes the link and the file (`sendNow`, `showSent`: Copy the
  link, Save the file, Copy a line for the email). On the local server a send is still recorded as an issue first, so
  a draft takes its number; a reply and the web build record nothing.
- `server.py`: `do_read` (the run made in a temp folder, nothing kept), `POST /api/read`, `capabilities.published_gated`;
  `pages.py` puts `gated` in the static config; `core/api.js` `/api/read` runs without keeping (`staticRun(body, false)`).
- `runs.js`: `presentRun(run)` (openRun's display half), `state.sentRevisions` kept over `noteRevisions`, the `#send=`
  hash kept by `syncUrl`; `roles.linkDecides` and `main.js` treat a `#send=` link as deciding the layout.
- Opening: the link, or "Open a file someone sent you" (Site schedule, the stage's first card; the home page points to it).
- Checked in the browser on the local server and on a local static build: link 5.5 KB for 998 R1, opened in a fresh
  browser in the architect's layout with matching fingerprints, Send back makes R1a, the file opens read-only for a
  board member, a tampered fingerprint shows the warning, nothing written under `outputs/`. `tests/test_send.py`; 584 tests.
- Not done: a link opens only on the published site once it is rebuilt and pushed; recipients need the passcode while
  the gate is on; there are no read receipts, by design.

## One control in the bar (1 Dec 2026; the critique's P1, the A/B test's T3, Kai's choices)

The Manager · Architect · Reader · Operator switch (`#mode-switch`, `placeModeThumb`, `.seg-mode` CSS) is gone; the role
button is the bar's one control. Kai chose: Operator becomes a role; every role with inputs gets a schedules view.
- `roles.js`: `operator` in ROLES (last; `nonprofit` stays first), mode "operator". `linkDecides` counts a `#send=` link.
- `modes.js`: `setMode` titles the page by the role where the role is in its layout (`titleWho`); `railView`,
  `setRailView`, `syncRailView`, `schedulesShown` (the architect's column, or the manager's on Every input; kept as
  `ffm.rail.view`, `html[data-rail]`); `setMode` calls `syncArrival`. `schedule.js` `syncCards` and `route-stage.js`
  `renderRoute` read `schedulesShown()`.
- `index.html`: `#rail-view` (Stops | Every input) over `#guide`. `app.css`: `.rail-view` on its own line, manager only.
- `send.js` `syncArrival`: a memo in the reader's layout with no sender (a `?mode=reader` link) gets "Read only." and
  "Work on it as <role>" / "Work on it…" (`workOnHtml`, `wireWorkOn`); `presentRun` calls it.
- `memo/memo.js`: `renderQuiet` and `renderNoMemo` serve the operator too ("No memo is open", the site's memos, Open a
  file someone sent you); main.js says so. `tour.js`: the first stop is `#role-btn`, the last `#rail-view`.
- Checked in the browser: developer (Stops ↔ Every input), a reader link → Work on it as a developer, the Operator role
  from cold (opens R1 on the operating figures), the architect, the role dialog (seven roles), the walkthrough; the bar
  52px at desktop, 110px on a phone (was 220–272). `tests/test_one_control.py`; 600 tests.
- The home page's seventh door (Operator) and its role select are the home-page session's to add (home.html is theirs).

## BCHFT, the BC Housing funding check, a tool of its own (1 Dec 2026)

Kai: "for the specialist tool of bc housing funding checks, lets make it a separate tool entirely. Remove all the extra
functions we've added for that one. u can just use the old version"; and "name that as BCHFT internally so we don't
confuse the two tools". Kai's choices (asked): a folder in this repository, commit `c6c5e21` as it was, its own frozen
rules that can be changed there, and the general tool keeps its non-profit role and points it at the specialist.
- **Two tools, two names.** "First Read" in these notes means the general tool at the repository root (`ffm/`, `rules/`,
  `tests/`). **BCHFT** is the folder `bchft/`: the funding memo as it stood at `c6c5e21` (26 Nov 2026, 01:37), the last
  commit before the roles. It has no roles, planner, cohousing, homeowner flow, package or Revit handoff, tested
  district or lot assembly, and none of the 26 Nov afternoon fixes (the second critique, the fourth panel, the
  architect's street frontages and lane), which were committed together with the first generalist pieces. On screen it
  still reads "First Read · a funding-fit memo for BC non-profit housing", as it did then; BCHFT is an internal name.
- **Apart.** `bchft/` holds its own `ffm/` package, `rules/`, `sites/`, `options/`, `outputs/`, `revit/`, `evals/` and
  `tests/` (499 tests). Nothing in it reads the folder above and nothing above imports it, so a change to one cannot
  break the other. Its package is still named `ffm`: every BCHFT command is run from inside the folder
  (`cd bchft; python -m unittest`, `python -m ffm ui`, `python -m ffm pages --out _site`). It has no top-level
  `__init__.py`, so the root's test discovery never walks into it. A fix wanted in both tools is made twice; say which
  tool a request is about before editing, and ask Kai if it is not clear.
- **Its rules are frozen** as of 26 Nov 2026. A rule update or any change for BCHFT only is made in `bchft/rules/` and
  `bchft/`, with BCHFT's tests; nothing arrives there from the general tool unless it is copied by hand.
- **What differs from c6c5e21** (`bchft/README.md` lists it): browser storage keys are `bchft.*` (both tools are served
  from one address; `ffm.theme` and `ffm.claude.key` are shared on purpose); the local port is 8766; `bchft/ffm/pages.py`
  carries the passcode gate (it reads `site-gate.json` in its own folder, then one level up, with the same storage key,
  so one passcode opens both) and adds a "The general tool" link (`../`) to the published pages' navigation
  (`_with_parent`; the local pages have none). `bchft/tests/test_bchft_apart.py`.
- **The tool's way back** (5 Dec 2026, Kai: "right now if i switch to first read for Non-profits, there is no button to
  navigate back to the main tool. add a button to be able to switch back to the gneralist tool"). BCHFT's tool
  (`bchft/ffm/ui/index.html`) ends its status strip with a pill, "Switch to the general tool" ("General tool" under
  760px, where the strip wraps and the status keeps its own row), after the walkthrough and in its blue. It is in the
  strip, not the top bar, because the bar holds one row at 1366px with a memo open only with nothing more in it (with
  the pill beside the wordmark it went to 83px). Its href is First Read's local server
  (`pages.GENERAL_LOCAL`, http://127.0.0.1:8765/app.html); the static build rewrites it to `../app.html`
  (`_with_general`). It opens First Read's tool as it would open anyway: the role kept in that browser, or the "Who are
  you?" question where there is none (the non-profit choice is never kept).
- **Published** by the same workflow: after the site is built, `pages.yml` runs BCHFT's tests and builds it into
  `_site/bchft` (the site's own build empties `_site` first, so the order matters). It is at
  https://kailisun98.github.io/BC-Housing-Feasibility-Study/bchft/.
- **The links from First Read.** `case.html` (hero) and `who-church-lot.html` (hero) link to `bchft/`. On a machine any
  `/bchft/…` address on First Read's server is a note saying how to start BCHFT, its link keeping the page and run asked
  for (`BCHFT_LOCAL`, `BCHFT_PORT` in `ffm/ui/server.py`). `tests/test_bchft_link.py`.
- **The non-profit role redirects** (Kai, same day: "Yes, remove them", "it should redirect them [to] the BCHFT").
  `ROLES.nonprofit.specialist` {href, app, label, line} makes the role a way out, not a layout: `setRole` leaves for
  `specialistUrl(id, location.search)` (`bchft/app.html?mode=manager` with `run`, `compare`, `tour`, `demo`, `tab`,
  `site`, `option` carried over; the committed runs have the same names in both tools), a link naming the role
  (`app.html?role=nonprofit…`, as the home page's door and the church-lot page use) leaves at once when roles.js loads,
  and the dialog's card reads "A tool of its own" with "Open the BC Housing funding check" as its button. The role is
  never remembered: a `ffm.role` of `nonprofit` kept from before is ignored and removed, so no visit is sent away
  without a choice. So First Read lays no page out for a non-profit any more.
- **Left in First Read:** the engine still holds layer E and reads the funders for the other roles' memos (a developer
  or an architect who names a program; an operator opening a memo sent to them); homeowner and cohousing seek none, as
  before. Nothing was taken out of the engine, the rules or the committed runs. BCHFT's site pages (home, how, who,
  case) are the old ones and still describe the tool as it was; its who page lists user-session dates from then.
- **Three funder wishes** (5 Dec 2026, BCHFT only; built by a separate session, commit `64d934d`, which touches only
  `bchft/`; `bchft/README.md`, "Three funder wishes", is the record): the funder's answer and the board's decision
  recorded against a revision from a fixed vocabulary (`decisions.json` beside the run, `POST
  /api/runs/<site>/<folder>/decision`, printed in the title block, both PDFs and the comparison); a pre-development
  budget (`ffm/predev.py`, `rules/f_predev.json` with its own `items` key, not run as rules, so no fingerprint moves),
  from declared placeholders or every figure typed, against a typed loan ceiling; a confidential-address mode
  (`site.confidential`: no address, map, street names or context in any issued output; the district and lot size stand
  in). The pre-development placeholders are dollar figures with no source (surveyor $8,000, geotechnical $15,000, …);
  Kai chose to keep them, labelled as placeholders wherever they print: on each figure, in the total ("including
  $59,500 in placeholders (5 of 6 figures)") and on the ceiling reading (`bchft/README.md` has the detail). 535 tests.
- **First Read's design, one landing page** (8 Dec 2026, Kai: "update BCHFT UI design to match with lates changes made";
  chosen: the tool and site restyled, the site as one page, no general functions; commit `81a20e3`). `bchft/ffm/ui/app.css`
  is the root's committed app.css whole plus a "BCHFT's own" block of 68 rules for what only BCHFT has (mode switch,
  general link, confidential band, predev, decisions, ledger widths); `brand.css`, `site.css`, `site.js` are the root's.
  The site is `home.html` alone (First Read's case page made the funding check's page, with the home page's pipeline at
  176 rules); its how, who, case and brand pages were deleted (`SITE_PAGES = ("home.html",)`,
  `bchft/tests/test_one_page.py`). This stands over "BCHFT's site pages ? are the old ones" above. To follow a later
  restyle of First Read, copy the root's committed stylesheets again and keep the BCHFT block at the end of app.css.
- **The pre-application package** (8 Dec 2026, Kai; chosen: a separate button beside Download PDF in architect mode,
  everything else unchanged; commit `1bc0f34`). `bchft/ffm/ui/preapp.js`, `preapp-flow.js` and `office.js` are the root's
  as of `a4623ac` (storage keys `bchft.office` / `bchft.preapp.*`), loaded through `paper.js` `exportPreapp`;
  `preapp-limits.js` reads the district's limits from the ledger, since BCHFT's engine has no `package.guidelines`. No
  roles, tested district or assembly. A later change to the root's package is copied by hand. `bchft/README.md` has the
  detail; `bchft/tests/test_preapp.py`.

## Four role walk-throughs and the nine small fixes (5 Dec 2026)

`docs/user-tests-2026-12-05/`: four UX designers, each paired with an architect, a homeowner, a city planner and a group
starting cohousing, walked First Read in their flows (AI role-plays, never to be quoted or credited; the homeowner's
and cohousing lots are not named anywhere in the repository and their runs stayed outside it). Its README has the
findings, the larger pieces left for Kai, and a table of the nine small fixes Kai approved ("yes fix all of these"),
all done in First Read only (BCHFT untouched). What a later session must know:
- `suggest.units_cap(rules, on, district, tenure)`: the homes a schedule allows on a lot outright (R1-1 s.3.1.1.3: 6, or 8
  if every home is rental), or None. An **outright** suggestion over it is cut to the cap with the floor area kept (each
  home larger; homes the person typed in `fixed.units` are not cut). `cohousing.mixes` gives each mix `cap` and
  `over_cap`; the page prints the cap over the mixes (`capLine` in cohousing.js) and keeps a mix over it, marked
  "over N: a rezoning" (`.coh-over`, `.coh-over-note`, `.coh-cap`).
- `suggest.fsr_limits_by_tenure(site, p)` → `lot_reading`'s `fsr_limits` {social_housing, secured_market_rental, other}.
  `schedule.js` `fsrCap` reads it (asking `/api/read-site` once, quietly, when no reading is on the page) and
  `envelopeLive` offers the lesser of plate × storeys and the FSR for the option's tenure, saying which governs. A
  rental figure needs its non-dwelling floor; an option that states or has a rezoning (`proposesRezoning`, the twin of
  `checks.proposes_rezoning`) is not capped by the schedule in force, unless a district is tested here.
- `guideAdjoin` keeps `site.reading_as` across a merge and calls `applyReading`. `main.js` drops "ResizeObserver loop"
  errors. `?address=` for the planner goes to `plannerGoTo` (planner.js: the map is taken there, nothing is chosen, the
  manager's lookup does not run). `area.py`'s assumptions say the Province's transit-oriented minimums are not read.
  The role button is `<span class="role-pre">I am a|an</span> Label` from the role's `who` (the CSS prefix is gone). The
  planner's note (roles.js, home.html, who-block.html) says kept scenarios stay in the browser and can be written out,
  with no link to share one yet; home.html's door folds read "What it doesn't cover yet".
- `tests/test_walkthrough_fixes.py` (12 tests). The full suite: 638 of 639 pass; the one failure is
  `test_options_by_site` on `options/636-keefer-st-option2.json`, an untracked option saved on 1 Dec that names no saved
  site, not part of this work.

## The wish list, piece 1: the role pass (5 Dec 2026)

Kai ranked the 5 Dec walk-throughs' wishes with pieces 3 to 6 of the 24 Nov wish list (`02 A2\00 Research\First Read -
wish list and plan.docx`) into seven pieces for the 10 Dec review: 1 the role pass, 2 keep the house, 3 the architect's
limits first, 4 the planner (TOA tiers, a printable sheet, a link to a kept scenario), 5 neighbours on the map, 6 the City
hand-off, 7 the building model. Money over time was not chosen. BCHFT's funder wishes went to a separate session, in
`bchft/` only. Piece 1, built and walked in the browser as homeowner, developer (sale and rental) and cohousing:
- **Each role's money** (Kai: developer "both, chosen by tenure"; homeowner "building cost only"; cohousing a cost per
  household). `option.money_view` ∈ `proforma.MONEY_VIEWS` (rental, sale, cost, household), set at each run by
  `runs.js` from `roles.js` `moneyViewFor(role, option)`: a role's `money` ("cost", "household", or "tenure": a rental
  tenure reads "rental", "other" reads "sale", and public funding sought reads the funding memo as before). With no
  view every output is as before. `proforma.build`: a view counts no grant (`no_grants`, also `public_funding` false);
  cost and household leave the land out unless entered; `_priced` gives cost/household ("estimate", $ a household over
  the households entered, the same figure as `cohousing.read`) and sale (saleable m² from the layout's homes × the
  `finance.sale_price_per_m2_cad` the person types, no default; "margin" or "loss", unsure with no price, `SALE_PRICE`
  next step). Rental: every home at the CMHC market rent, `RENTAL_GAP` next step. `MONEY_QUESTION` per view heads
  answer 4 (twins in `memo/answers.js`: `MONEY_QUESTION`, `moneyQuestion`, `MONEY_WORD`, `moneyNext`).
  `memo.view_amount` / `front.js` `viewAmount` are the front sheet's amount; "Which program" reads "None: no public
  funding is sought" and the funders' verdict "Not sought". `memo/stack.js` `stackable`: the capital stack only for the
  funding and rental reads. The plain (homeowner) memo shows answer 4 when the run has a view, and `plainSentences`
  says the rough cost.
- **No non-profit default.** `roles.js` gives developer, homeowner and cohousing a `reading` {tenure "other",
  proponent private, public_funding false} and a `route` (the role's own rail lines). The suggester, on a lot read for
  owned homes or a market rental, writes a private proponent, no non-profit owner at completion (it had opened RT-3's
  s.3.1.1.2, FSR 1.00 for a non-profit's multiple dwelling, to a homeowner), none of the City's social-housing terms, no
  benchmark (the social housing rezoning policy's, in the candidates and in funder-ready's envelope), and names
  funder-ready "Fullest" (`suggest.UNFUNDED_FULLEST`, twin in route-stage.js). A lot with no reading is social housing by
  a non-profit as before, so committed runs are unchanged. `memo.OWN_TENURE_WORDS` / front.js: "homes to own or to sell",
  "secured market rental" on the front sheet.
- **The route.** The developer is asked "Will you seek public funding?" at 02 (in the For row); `fundingSought()` and
  `askedHere(k)` keep the funders' questions (`ask.funders` in fields.js) off the route when none is sought, and the
  run card's not-sure count (`schedule.js` `countUnsure(..., noFunding, asked)`) counts only the route's own questions.
  Changing "rented, or owned?" at 01 after an option exists changes the option's tenure too (these roles are not asked
  it at 02). Card 03 shows the money inputs per view (a sale price; equity; the homeowner's rate). The "All N figures"
  fold names only the groups it holds (`figuresHold`). `TENURES`' "other" reads "Owned, to live in or to sell".
  `modes.js` `syncTitle`: a link naming a role and a layout titles the tab for the role.
- `tests/test_role_pass.py` (15 tests). 654 tests; the one failure is still the untracked 636 Keefer option.
- Not done in piece 1: the saleable area uses BC Housing's minimum home sizes, so a sale on a small lot reads a low
  saleable share (164 of 340 m² on a 609 Heatley walk-up); the "assumptions the money counts with" fold still lists the
  mortgage for a sale or cost read; "Needs more sources" is still the word for a market rental's gap.

## The wish list, piece 2: keep the house (5 Dec 2026)

Kai: "a kept building leaves the plate and its floor counts toward the FSR, with an open item for the City. A cohousing
group can name it the common house." Built and walked in the browser as a cohousing planner on 609 Heatley Ave:
- **The kept floor.** `checks.kept_floor(site)` (None unless `keep_existing_buildings` is true): the person's
  `site.kept_floor_area_m2` first, else each `osm.buildings_on_site_omitted` footprint × its storeys (levels, else
  height / `KEPT_STOREY_M` 3 m, a placeholder); `kept_floor_m2` is 0 when nothing is known. `checks.fsr` and
  `district_outright_fsr` count it ("160 m² new and 180 m² kept, 340 m² over 566.7 m²"); each mass's `fsr` and label
  count it, and the outright mass gets the FSR's floor less the kept floor (`kept_floor_m2` on it; the section caption
  says "with the 180 m² kept").
- **The plate stands clear.** `massing.KEPT_GAP_M` 3 m, a placeholder until the City says the separation (said in
  `engine.KEPT_GAP_WORDS`). `massing.kept_on_lot` / `kept_clear` give the kept outlines in the lot frame and their
  bounding boxes grown by the gap; `boundary.largest_rect` / `_rect_in` / `_grow` take a list of excludes. With a kept
  building the box is the largest rectangle clear of them (never turned, no wing), in both the polygon and the rectangle
  branch; `envelope.clear_of_kept_m` and `layout.totals.clear_of_kept_m` mark it. No room is one warning ("no new
  building is drawn. Check the kept outline…"); the City's footprints on file can take in more than the house (609
  Heatley has 587 m² of footprint on a 567 m² lot), so the plan caption, the section and the memo's "floor area drawn"
  item say "clear of the building kept" (`memo.layout_open_items` / `answers.js` twins).
- **The suggester.** `suggest._plate` uses the same exclusion; `envelope_for` and `_envelope` record `fsr_floor_m2`, and
  `suggest()` gives the new building what the FSR leaves after the kept floor (the note says "less the 192 m² of the
  building kept on the lot… (a reading for the City to confirm)"). The lot summary's `plate.clear_of_kept_m` makes the
  02 lines say "The building kept, with 3 m round it, leaves no plate inside the yards".
- **The City's open item** `coverage.kept_building` (replacing "drawn, not subtracted"): conditional when the floor is
  known (the architect measures; the City confirms how the floor counts and the separation), uncertain with "Manager:
  enter the kept building's floor area" when not. Contact: the Development and Building Services Centre, an enquiry
  officer. A permit issued settles it (`PERMIT_SETTLES`).
- **The questions at 01** (fields.js): "How much floor does the building that stays have?" (`kept_floor_area_m2`, a
  number; asked once the house stays) and, for a cohousing group, "What will the house that stays be?" (`kept_as`:
  "common_house"). A number question at the route is now a number box kept as a number (`ANSWERS` kind "number",
  `askControl`, `takeAnswer`); `podium_storeys` at 02 is the other one.
- **The common house.** The group's shared spaces go in `option.common_house.shared` in place of
  `layout.extra_programs`, so the plans do not place them and they take none of the new floor or cost. `cohousing.js`
  `placeShared` moves the list with the answer at 01 (route-stage calls it for `kept_as`, `keep_existing_buildings`,
  `intent`); `applyCohousing` writes to the right place. `cohousing.common_house(site, option)` {floor_m2, holds_m2,
  fits, words}; `cohousing.guide(site, option, on)` is what stop 02 shows, returned by both `server.py` and the static
  page's `engine.js` twin (the mixes' net area takes off only the spaces in the new building); `cohousing.read` marks
  each space `in` "common_house" or "new", `shared_share` and `shared_cad` count the new ones, and "not counted" adds
  renovating the house. The plan names the largest kept outline "Common house", any other "Kept building".
- `tests/test_keep_house.py` (33 tests); `test_suggest` now expects `fsr_floor_m2`. 687 tests; the one failure is still
  the untracked 636 Keefer option.
- Not done in piece 2: the kept outline can't be redrawn in the tool (only its floor entered), so a lot whose footprints
  on file run over the neighbour's leaves no plate; the section does not draw the kept building; renovating it is not
  costed; stop 02's own section (`figures/envelope.js`) still says "no plate fits on the lot as fronted".

## The wish list, piece 3: the architect's limits first (5 Dec 2026)

Kai: "plan, section and limits table by tenure as soon as a site is used, plus 'fill the envelope'" (the 5 Dec
architect's walk-through: the limits came only after a program, and a run with no figures dropped FSR and height from
its table). Built and walked in the browser as an architect on 609 Heatley Ave (RT-3):
- **`ffm/limits.py`** (new, in `pages.ENGINE_FILES`). `sheet(site, on, rules, lot)`: one row per figure the district's
  schedule sets (Use, FSR, floor area, non-dwelling floor at the street, height, homes, site frontage, the yards, the
  plate the yards leave), each with a cell per tenure (social housing, secured market rental, owned) read by the run's
  own `checks.fsr_limit` / `height_limit` / `yard_minimums` / `exterior_side_yard`, or one cell where the tenures read
  alike (RM-1 and CD-1 (819) are one column). Each row cites its clause (each yard its own: C-2A front s.3.1.2.2, side
  s.3.1.2.3, rear s.3.1.2.4) and the pages from `read_from`. The Director's discretion is said beside a figure ("up to
  0.75 at the Director of Planning's discretion (s.3.1.1.1), never assumed") and never taken. A rental figure that
  asks for non-dwelling floor gives the higher FSR with the floor it asks (C-2A: 3.50 with 83 m², 2.50 without). Floor
  areas are floored, never rounded past the limit (588 m², not 589); a kept building's floor comes off them.
- **The fill** (`fill_for`): whole storeys of 3.3 m (`F2F_M`, the suggester's placeholder) under the height, the
  schedule's storey count where it sets one, each the plate the yards leave, cut to the FSR's floor area where that is
  less. What the FSR leaves over whole storeys: under 5% of a plate is left unbuilt and said (`SPARE_MAX`); under 25%
  (`PART_FLOOR_MIN`) the floor area is spread over one more storey of a smaller plate (RT-3: 340 m² over 3 storeys of
  113 m², not 2 and a 16 m² stair head); from 25% up a part top floor. `fill_option` turns it into option figures
  (storeys, height, floor area, floor to floor, tenure, the non-dwelling floor, the yards the plate was read with).
  Tested: the run passes the fill's FSR and height on C-2A and RM-1 for every tenure.
- **The figures before a run** (`massing_for`): `massing.build` on the fill with an empty ledger; the proposed mass is
  the fill ("Filled: 5 storeys, 823 m²"), no outright mass (the fill is the most the outright limits allow; the old
  spread-thin outright mass would only confuse), `outright_height_limit_m` set, `filled.tenures` the tenures that share
  the drawing. `suggest.read_site` returns all of it as `limits` (`limits.read`), so `/api/read-site` and the static
  page's twin both carry it; about 0.05 to 0.2 s.
- **The page** (`ffm/ui/limits.js`): after "Use this site: open its schedules" the architect's memo pane (`memo.js`
  `renderQuiet`, architect with a site and no run) shows the title block with the district and lot, the limits card
  (the table with the chosen tenure's column marked, the clauses in full in a fold), the fill for a tenure with a
  tenure switch and "Fill the envelope: put these in the option" (`fillEnvelope`: writes the figures, keeps the homes,
  the money and the answers; says so in the status line), then FIG 01 and FIG 02 drawn by the memo's own `figPlan` /
  `figSection` (the section's tag reads "filled" when `m.filled`), then the site's reading (layers A to C) in a fold.
  The four placeholder answers are gone for the architect. The read starts as the pane opens, again 700 ms after a site
  change (`files.js onSiteChange` sets `guide.readStale`), and a failed read is said and not retried for the same site
  (`guide.readFailedFor`). `guide.js` no longer draws the findings-only page for the architect.
- `tests/test_limits.py` (21 tests). 708 tests; the one failure is still the untracked 636 Keefer option.
- Not done in piece 3: the post-run guidelines table still drops FSR and height when the option has no figures (the
  limits card covers the need before a run); the sheet does not print as its own one-page checklist; on a phone the
  table scrolls sideways in its box rather than stacking; other roles (developer, homeowner) do not get the card (it is
  the architect's pane; their stop 02 aside still has "What the lot takes"); a step-back is not drawn (the fill's mass
  spreads its floor area evenly over its storeys).

## The wish list, piece 4: the planner's transit tiers, print and link (5 Dec 2026)

Kai: "TOA tiers and station rings, TOA minimums as their own column, a one-page printable sheet, a link that reopens a
kept scenario" (the 5 Dec planner's walk-through, F2, F3 and its "shareable link"). Built and walked in the browser at
29th Avenue Station (two R1-1 lots on Atlin St, tier 1):
- **The tiers** (`ffm/area.py`): `fetch` also fetches the City's SkyTrain stations (`stations_fetch`, once a session;
  a failure leaves `stations: None`). `read` gives each lot `toa` {tier, station, distance_m, where, storeys, fsr} by
  `toa_of` (lookup's `toa_from_stations` on the stations whose 800 m could reach the lot) and `toa_min`, the lot at the
  Province's minimum for its tier (`_toa_yield`: the tier's FSR on the lot's area, floored; in as few storeys as the
  plate its own schedule's yards leave will take, never more than the tier's; homes by `_homes_for`, now shared with
  `_own_envelope`). The minimum is a floor, not a cap: a lot whose zoning already allows more keeps that reading
  (`toa_kept_zoned`), a lot not assessed as zoned is not assessed here (whether housing is permitted is not known), a
  lot in no tier keeps `as_zoned`. `totals.toa` (with its own `change` from as zoned) only where a lot is in a tier;
  `R.toa` {read, rule_id, lots, tiers, stations near}; `persons_per_home`. The assumptions say how the tier is read (to
  confirm on the City's TOA map; bus exchanges, tiers 4 and 5, not read; the TOA Rezoning Policy decides form and
  site) and fall back to "not read here" when the stations did not come.
- **Both twins**: `/api/area` and `/api/area/zoning` (server.py `do_zoning_around`) carry `stations`; the static
  page's `staticAreaFetch` / `staticZoning` fetch them once (`staticStations`). The planner posts them back with the
  chosen lots (`readSelection`, `V.stationRecords`).
- **The map** (`planner.js paintMap`): 200, 400 and 800 m rings round each station within reach of the view (tier 1
  solid, 2 dashed, 3 dotted, `--c-toa` violet set on `.planner`), "Tier n · r m" where each ring crosses north, the
  station named; at the lots zoom and the districts zoom; a key in the caption. A lot's tooltip gives its tier.
- **The column**: the sheet's table (`resultsTable`, shared with the print) is As zoned | TOA minimum | the test |
  Change (the test's from as zoned, as the engine gives it); with lots in a tier and nothing tested yet it shows As
  zoned | TOA minimum | Change at once. "People, at 2.1 a home" names the factor (F4, in part). `toaNote` says which
  lots are in which tier by which station, the tier's figures, and that it is a floor, not a rezoning; or that no lot
  is within 800 m; or that the tiers were not read. The lot list tags "TOA tier n"; "Lot by lot" gains the column.
- **One printed page** (`printView`, also on Ctrl+P while the planner is open via `beforeprint`): a landscape page
  appended to the body (`#pl-print`, the only thing printed while `body.pl-printing`): title, the axonometric framed on
  the chosen lots (`printFrame`; or the planner's own zoom), its words drawn twice the frame's size for paper
  (`PRINT_TEXT`), the table, the TOA note, the lots, three lines (rules date and "capacity, not a forecast"; the people
  factor; the TOA reading), sources and the link. "Save as PDF" in the dialog makes the file. About 133 mm of the
  196 mm a Letter landscape page leaves.
- **The link** (`planner-scenarios.js scenarioLink` / `readLink`): `app.html?role=planner&at=lat,lon&lots=id~id&test=
  &for=&own=h,cover&name=`: the choices, never a figure. "Link" on each kept scenario and "Copy a link" under the test
  copy it (the clipboard where allowed; it always shows in a field in the sheet). `main.js` hands `?lots=` to
  `plannerOpenLink`; the map opens at `at`, and the first read there chooses the named lots and reads the test again
  (`loadView`), saying how many were not found within 200 m. The Markdown comparison carries each scenario's link
  and its TOA line. The role note, home.html and who-block.html now say a link opens one (`test_walkthrough_fixes`
  updated).
- `tests/test_planner_toa.py` (15 tests). 723 tests; the one failure is still the untracked 636 Keefer option.
- Not done in piece 4: bus exchanges (tiers 4 and 5) are not in the City's station data and are not read; the tier is
  the distance to the City's station point, not the Province's own TOA boundaries; the axonometric does not draw a
  TOA envelope (the column and the rings carry it); people are still exact counts, not rounded, and the 2.1 factor is
  still uncited (F4's other half); the print shows the axonometric, never the plan map; a link names at most 60 lots
  and finds only those within 200 m of its point.

## The wish list, piece 5: the lots beside the site, pressed on its map (5 Dec 2026)

Kai: "Neighbours on the map: press an adjoining lot to add it" (the architect's walk-through P2 and the cohousing
walk-through both stalled on a neighbour's exact civic number). Built and walked in the browser as a developer at
4395 Atlin St (a public demo lot by 29th Avenue Station; never the private walk-through lots): two presses made three
lots, 1,101.3 m².
- **The engine** (`ffm/assembly.py`): `neighbours(site, parcels, zoning=None)` keeps the parcel records that share at
  least `MIN_SHARED_M` of lot line with the site's outline, by the same `merge_rings` test `assemble_sites` makes, so
  every lot offered is one the merge takes. The site's own parcels are left out (its `parcel.site_id`, an assembly's
  lots' ids, or a parcel whose centre lies inside the outline); a lot across a lane, at a corner or overlapping is
  not one. Each is {site_id, address (its own civic number), civic_number, polygon_lonlat, shared_m, area_m2,
  district, cd1 (at its centre, from the zoning records if given), centre}, the longest shared line first, at most
  `NEIGHBOURS_MAX` 16. `neighbours_reach(site)` is the point and radius to ask the City for (the farthest corner,
  plus 30 m). Pure.
- **A lot by its parcel id** (`ffm/lookup.py`): `lookup(address, ..., site_id=)` finds the City's parcel of that id
  (`SITE_ID_RE` refuses anything else before a request), takes its centre as the point and its own civic number as
  the address, then reads as an address lookup does (district at the centre, stations, context). `display` carries
  `ON_MAP` ("City of Vancouver property parcel"): `assemble` then says "Chosen on the map by First Read, as a lot
  sharing a lot line with the site", treats it as Vancouver, and cites the parcel and zoning data, not the address
  list or Nominatim.
- **Both twins**: `GET /api/lookup?site_id=` and `POST /api/neighbours {site}` (server.py `do_lookup`, `do_neighbours`:
  the parcels and the zoning round the site, three pages and one); the static page's `staticLookup(q, siteId)` and
  `staticNeighbours`, with `ffm_neighbours` / `ffm_neighbours_reach` in the Pyodide shim.
- **The page** (`route-stage.js`): the chosen site's map (`data-near="1"`; not the "Is this the parcel?" preview, and a
  preview map kept on "Use this site" gains them) outlines each lot beside the site dashed with its civic number on it
  (`paintNeighbours`); a press adds it (`guide.js guideAdjoinLot`, which shares `adjoin` with the typed field, so the
  answers given and the reading go with the merged site). Under the adjoining-lot field the same lots are buttons
  (`nearHtml`, "Or press a lot beside it, on the map or here", with each lot's area and district, "another district"
  where it differs); hovering or focusing one lights its lot on the map; a keyboard press keeps focus in the lots'
  block. The list says when it is finding them, when none share a line, and when the City's data did not answer. The
  merged site asks again (the map's signature changes), so a third lot is one press more. `who-two-lots.html`'s
  inputs now read "one address, then the lot beside it pressed on the map".
- `tests/test_neighbours.py` (13 tests: synthetic parcels in metres, the lots offered and refused, an assembly's
  neighbours, the merge taking every lot offered, the on-map lookup's words and sources, the id refused before any
  request, the Pyodide shim run in CPython giving the engine's answer, the routes). 736 tests; the one failure is
  still the untracked 636 Keefer option.
- Not done in piece 5: the static web build's fetch path was not walked in a browser (the shim is tested, the
  fetches mirror `staticAreaFetch`); a neighbour's district is read at its centre, so a lot on a district line is
  not flagged; a parcel with no civic number is offered as "A lot with no civic number"; the "Is this the parcel?"
  preview shows no neighbours; the planner's own map is unchanged (it already chooses lots by pressing them).

## The wish list, piece 6: the City hand-off (5 Dec 2026)

Kai: "a pre-application enquiry sheet for the City, what staff said recorded and dated against the assumption it
replaces, and open items grouped by who must be hired". On a staff answer Kai chose: the answer sets the field and the
next run reads it; the memo shows "City staff said …, 4 Dec 2026" as its source. **Staff are recorded by role, never by
name.** Walked in the browser on 998 E 19th Ave as a developer (record at 01, run, answer 3, the sheet, a changed
answer, 375 px).
- **Who must be hired** (`ffm/engine.py`): each open item carries `hire` (`hire_for`: `HIRES` by coverage id or check,
  else "an architect" where the action starts "Architect") and `answered_by` ("city" / "funder" from its contact's
  words, `_CITY_WORDS` / `_FUNDER_WORDS`, else None). `summary.answers.by_hire` (`hire_groups`): the trades first in the
  order they come, then what City staff, a funder or the project settles (`HIRE_GROUP_WORDS`). On 998 R1: an architect
  (yards, heritage), a certified arborist (trees), the funder (BC Builds, CHF). memo.md prints "By who must be hired"
  under answer 3's table; the page's twin is `memo/lanes.js` `hireGroups` / `hireHtml` (the drawings' own items join
  the architect's group; an architect reading sees "You, the architect"). A ledger from before the groups shows none.
- **What City staff said** (`site.staff_said` {field: {value, said, role, on, words?}}): `engine.STAFF_ROLES` (seven
  roles; anything else reads "City staff, role not recorded") and `STAFF_READS` (the eight site questions staff can
  answer and the checks that read each). `staff_said(site)` returns each record with `current` (the field still holds
  the value staff gave) and the memo's `line`; `cite_staff` (called at the end of `evaluate`) adds "Read with what City
  staff said …" to every finding of those checks, a not-applicable one too (staff said the lot is outside a TOA: that
  is why the minimum does not apply), never to a rule written for another district or date. `summary.answers.staff_said`;
  memo.md and answer 3 list the current ones. `engine.sentence` / lanes.js `sentence` end a line without a second full
  stop after a quote.
- **The record at 01** (`route-stage.js`): the questions with `staff: true` in fields.js (the same eight keys; a test
  keeps them and `STAFF_ROLES` equal to the engine's) show, once answered, "City staff said this…" in Who answers; it
  opens a form under the row (role, date, their words; no name field). Record writes `site.staff_said[key]` (the site
  is dirty, the memo stale); the cell then shows the date, the role and the words with Remove. `takeAnswer` removes the
  record when the answer changes from the one staff gave, and says so.
- **The enquiry sheet** (`memo/enquiry.js`, `enquiryHtml`, `printEnquiry`): "Enquiry sheet for the City" under answer 3
  where any open item is the City's (memo.js `wireEnquiry`). One portrait page (`@page enq`, `body.enq-printing`, as the
  planner's sheet): the site and what is proposed; the open items City staff answer, each with what the memo reads
  meanwhile and who answers, and lines for staff's answer, role (not a name) and date; the site questions staff can
  answer that the record leaves open (`openSiteQuestions`); what staff already said. The browser's print, so Save as PDF
  makes the file; nothing is sent to the City.
- The planner's print (piece 4) now uses a named page, `@page planner`: its bare `@page { size: landscape }` had made
  every print from the app landscape, the memo's too.
- `tests/test_city_handoff.py` (16 tests). 752 tests; the one failure is still the untracked 636 Keefer option.
- Not done in piece 6: the paper memo (`paper.js`, PDF and board PDF) does not print the groups or the staff lines (the
  enquiry sheet is the City's paper); a record travels with the site (Save site as… keeps it, an unsaved site's lives
  in the browser's draft); the sheet was checked on screen, not printed through the dialog; the static web build was
  not walked; the architect's Site schedule has no control for it (the record is made at the manager's 01).
- **Fixed the same evening (Kai: "when i click any tab … a print screen occurs").** `wireEnquiry` (memo/memo.js) marked
  #memo as wired with `data-enquiry`, the enquiry button's own attribute, and its handler asked
  `closest("[data-enquiry]")`: every click in the memo found #memo and printed the sheet. The flag is now
  `data-enquiry-wired` and the handler asks for `button[data-enquiry]`. `tests/test_ui_wiring_flags.py` finds every
  "wired once" flag in ffm/ui (a name a file tests before returning and sets to "1") and fails if any is also a
  `[data-…]` selector; BCHFT has no enquiry sheet and no such clash. Checked in the browser with `window.print`
  counted: five tabs, the keyboard and plain text print nothing; the enquiry button prints once.

## The wish list, piece 7: the building model (5 Dec 2026)

Kai: the construction type (wood frame, mass timber, concrete) sets the storeys allowed, the floor to floor and the core,
**with no cost change** (the memo says the type is not costed); a height per storey; four-bedroom homes. Walked in the
browser as an architect on 998 E 19th Ave (Concrete chosen, heights "4.5, , 3.6", 4 four-bedroom homes, run, FIG 02 and
the plans checked).
- **The rule.** `bc.code_basis` has a version from 2026-12-05 (runs before it read as they did) with `construction_types`
  {wood_frame: 6 storeys, 3.0 m, a 7.0 m core bay; mass_timber: 18, 3.3, 7.4; concrete: no storey limit, 2.9, 7.4},
  each with its core in words and its basis, and `construction_types_note`. Every figure is a declared placeholder
  (`verified: false`) until a source is read.
- **The engine.** `option.construction_type`; `checks.construction_of(option, p)`. `code_basis_flags` adds the type's
  figures to its values (`costed: False`) and its sentence ("built in mass timber: up to 18 storeys, 3.3 m floor to
  floor and a concrete core … The type is not costed: the hard cost stays on the pro-forma's base rate"); over the
  type's storeys it is conditional with "Architect: build it in mass timber or concrete, or plan at most 6 storeys.";
  no type, or one the rules do not hold, is info and reads as none. The option's own `floor_to_floor_m` wins over the
  type's. `massing.build` takes the type's floor to floor and records `construction_type` and `core_bay_m` on the
  mass; `layout.core_bay(pm)` (5–12 m, else 7.0) sizes the core in `_solve_plate`, `_point_geometry` and
  `_ends_geometry`; the plan note names the type. `suggest.built_in` / `_type_cap`: the envelope's storeys are capped
  at the type's limit (concrete: none; the TOA raise too) and the derived option carries the type. The pro-forma does
  not read it.
- **A height per storey.** `option.storey_heights_m` (a list; a blank entry takes the floor to floor;
  `STOREY_HEIGHT_RANGE_M` 2.4–8.0): `layout.storey_heights` / `own_storey_heights` / `_floor_z`; `ground_extra` reads
  the first entry first. The massing's height and `level_z_m` (now floats from 0.0), the mass's `storey_heights_m`, the
  tower floors and the elevations ("6 storeys at their own heights (4.5 + 2.9 + 3.6 + … m)") follow it; the page's
  `storeyZs(p)` (figures/section.js) draws the section's and the 3D view's floor lines from it. The input is "Each
  storey's height (m)" (`type: "heights"`, `parseHeights` in schedule.js).
- **Four-bedroom homes.** `units.four_bed`, sized from BC Housing's 112 m² (`checks.FOUR_BED_NET_M2`, or the unit-areas
  rule's figure; 123.2 m² with the allowance), 11.5 m wide at least (a placeholder), four rooms for egress. They count
  in `family_unit_share`'s two- and three-bedroom-or-more shares; the pro-forma prices them at the three-bedroom-or-more
  rents and says the tables have no four-bedroom column. Every unit table in the page has them (tone `#4f87c2`, "4B").
- **The page.** "Built in what?" at 02 and the Building group's select (`CONSTRUCTION_TYPES` in fields.js); choosing a
  type writes its floor to floor into the option and says so (files.js `onOptionChange`).
- **A recovery.** A PowerShell replace helper given a one-pair `@(@(a, b))` unrolled it and replaced single letters
  through `memo/clauses.js` ('e' → 'x'), `paper.js`, `memo/side-by-side.js` and `cohousing.js` ('c' → 'o'). All four
  were rebuilt from HEAD and the session's own edits, checked by re-applying the swap to the rebuilt file and matching
  the damaged one byte for byte, then edited again with the Edit tool. For one replacement, use the Edit tool.
- `tests/test_building_model.py` (19 tests). 771 tests; the one failure is still the untracked 636 Keefer option.
- Not done in piece 7: no cost by type (by Kai's choice; a source is still to find); the Side by side card and the paper
  memo do not print the type or the storey heights; stop 02's "Homes" split (route-stage.js, `UNIT_KEYS`) and its mix
  presets leave four-bedroom homes out; the Revit scripts were not run with own heights (the massing script reads
  `level_z_m`, so its plates should follow); the static web build was not walked; the 4-bed field's placeholder reads
  "not sure" where blank means none; the courtyard plate and a shared core stay "later" on the wish list.

## Stop 01 on the map: a second way in (5 Dec 2026)

Kai asked "do you think a mapped based interface to start would be better?"; my answer was to keep the address first
and add a map beside it. Kai asked for wireframes, saw three proposals (A: a map tab beside the address; B: the map as
the whole start; C: A with the role choosing which opens first) and chose **A alone**. Built as a switch ("An address |
On the map"), then changed the same evening (Kai: "make it so that the address search is on one screen with the map. It
can be right above"): **no switch; the address field, then "Or press the lot on the map" and the map right under it,
on one card for every role.** Walked in the browser as a developer on the demo case's block (998 E 19th Ave): 66 lots in
view at zoom 18, a press, "Read this lot", the same "Is this the parcel?" card, back, the keyboard path, 375 px; then,
on the one-screen card, 998 E 19th Ave typed and looked up, "Look up another" back to the map on its block, and a lot
beside it chosen from the list and read (no private house is named here).
- **The engine** (`ffm/assembly.py`): `lots_near(lat, lon, parcels, zoning=None, max_lots=LOTS_NEAR_MAX 400)` shapes
  the parcel records round a point as `neighbours` does ({site_id, address, civic_number, polygon_lonlat, area_m2,
  district, cd1, centre, distance_m}), nearest first; a record with no site_id (it could not be read by one), no
  outline or a second record of the same parcel is left out. `_outer_lonlat(rec)` is now shared with `neighbours`.
  Pure.
- **Both twins**: `GET /api/lots?lat=&lon=&radius=` (server.py `do_lots`: the radius held to 30–200 m, a point outside
  Metro Vancouver refused before any request, the parcels (four pages) and the zoning asked together; only those two
  datasets, not the planner's buildings and trees, so a block comes in a second or two); the static page's `staticLots`
  with `ffm_lots_near` in the Pyodide shim. `staticNeighbours` now shares `cityWithin` with it.
- **The page.** `cardSite`'s blank card: the address field and Look up, then `.pick-label` "Or press the lot on the
  map" and `pickHtml()`, then the saved site, the demo case and the file. The map is `ffm/ui/site-map.js`: a Leaflet
  map of the city (the last view kept in `P.view` and `localStorage` "ffm.stage.pick"; a `?run=` link loads no tiles
  until its memo fails, as `mountStageMap`), the wheel zooming only once the map is pressed; from zoom 17
  the lots in view are drawn thin (`.stage-pick-lot`), named on hover, with civic numbers from zoom 18 (hidden from
  screen readers). A press chooses a lot: blue on the map and a sheet under it ("998 E 19th Ave · RM-1 · 2,812 m²",
  "Read this lot"). The ten lots nearest the middle are buttons too (`data-pick-lot`; hovering or focusing one lights it;
  Enter chooses it and, since several lots can be chosen (below), the keyboard stays on that button for the next; it
  keeps its place when the lots reload after a pan). "Read this lot" is
  `guide.js guidePickLot`: `/api/lookup?site_id=` into `guide.lookup`, so the "Is this the parcel?" card follows
  unchanged except its words: "chosen on the map, from the City's parcel data", "Choose another lot", "choose another
  lot on the map". The map is kept across drawings of the card (`placePick`, as `#stage-map` is). Nothing after 01
  changes. The two halves agree: a lot read from the map fills the field with its address (the field's button keeps
  "Look up" while a lot is read, `guide.picking`); an address looked up moves the map to its block at zoom 18 and lets
  a chosen lot go (`pickFollow`), so "Look up another" comes back to the lots round it. Back from the parcel card, the
  keyboard lands where the lot was found: "Read this lot" for a map pick, the field for an address.
- `tests/test_map_start.py` (13 tests: the lots nearest first, named and measured, the ones left out, the cap,
  neighbours unchanged, the server's refusals, the routes, the shim run in CPython, the field right above the map with
  no switch, an address moving the map, the press read by parcel id, the map kept, the web build publishing
  site-map.js). 787 tests; the one failure is still the untracked 636 Keefer option.
- Not done: the static web build's fetch path was not walked (as piece 5); no transit rings or zoning washes on this map
  (the planner has them); a lot on a district line is named by the district at its centre; one-finger drags on a phone
  pan the map, as the stage's parcel map does; the planner's own map start is unchanged.

## The architect is not asked three site questions (5 Dec 2026)

Kai: "For the architect flow. remove the question of community vision areas, ownership of land questions. and area
plan questions". The architect's role (roles.js) has `skips: ["in_former_community_vision_area", "owner_type",
"area_plan"]`, and `roleSkips(key)` spares a role a question: `askedHere` (route-stage.js) leaves it out of 01's table,
and the run card's count of the route's unsure answers (schedule.js `countUnsure`, `asked`) leaves it uncounted. The
architect's 01 now asks six questions, not nine. The fields stay in the Site schedule (Policy areas, Owner); left
blank, a run reads them as Not sure does (the Community Vision rule uncertain, "not confirmed"; the city-wide
family-unit rule; the owner a note). The enquiry sheet still lists the Community Vision and area plan questions for
City staff where they are open. No other role changes (a developer seeking no funding was already not asked the two
funders' questions). Walked in the browser as an architect and as a developer on 998 E 19th Ave.
`tests/test_architect_questions.py` (6 tests).

## The funders' terms folded, and several lots chosen at 01 (5 Dec 2026)

Kai, after the three questions: "also u can remove funders' terms for unit mixes. Allow for the selection tool to
select multiple sites in step one, this can save some time". Asked which way for the first (take the rows out, or keep
them out of sight), Kai answered: "by standard show regular unit mix. and have the others hidden by default".
- **The funders' terms, folded.** `fields.js TERMS_GROUP` ("The funders' terms") is one Option-schedule group: the
  whole old Funding group (public funding, target programs, the rent tiers market / RGI / deep subsidy, the
  below-market share and discount, site control, the land tenure plan and how the land is held, the land agreement's
  date) and Tenure's four social-housing terms (share below HILs, max rent / income, agreement years, owner at
  completion): 15 rows. `layoutOf` places the group after Tenure; `schedule.js renderForm` draws it as a
  `<details class="sch-group sch-terms">`, closed by default, its summary the head with "· 6 of 15 filled; the rules
  still read them" (kept current by `refreshNeeds`); opened, it stays open while the schedule is drawn again
  (`termsOpen`). Homes keeps the bedroom mix, its live total and **accessible units** (moved from Funding: the
  architect lays them out); Tenure keeps the tenure. Nothing leaves the file or the rules: a folded blank still counts
  in "Read by a rule" and still comes back uncertain. Every role's Option schedule has the fold, not only the
  architect's; no figure changes. Stop 02's "All figures" fold is unchanged (it already holds a "The funders' terms"
  group, and the architect never sees 02).
- **Several lots at once on 01's map.** `site-map.js`: `P.picked` (in the order pressed; the first gives the street
  and the context) replaces `P.chosen`. A press, on the map or a list button, adds a lot, and a second press lets it go
  (`aria-pressed` on the list). One lot: the sheet and "Read this lot" as before. Two or more: "N lots · the area
  together", each lot a chip that lets it go ("Let go of …", for a keyboard that cannot reach it on the map), and "Read
  these N lots as one site". At most `PICK_MAX` 12 (assembly.MAX_LOTS). `guide.js guidePickLots`: the outlines the map
  already holds are sent to `/api/assemble` first, so lots that share no lot line are refused in the engine's words
  under the map in about a second, before any lookup ("Not read as one site: … does not adjoin the others … Let go of
  a lot that does not touch the others"), the lots kept; then each lot is read by `/api/lookup?site_id=`, four at a
  time, and merged by `/api/assemble`, the merged site taking the first lot's `lookup` (so "chosen on the map")
  centred on the whole outline. The "Is this the parcel?" card adds a Lots row (how many, the shared lot line,
  separate parcels until consolidated), names districts that differ, and its quiet button reads "Change the lots",
  which returns to the map with the lots still chosen. "Use this site" lets them go (`pickClear`), so "Change the site"
  opens on a map with none. The site card after is the assembled site's, as "Add an adjoining lot" leaves it.
- Walked in the browser as an architect on the demo case's block: the fold closed after Tenure and opening; two lots
  across the lane refused at once and kept; one let go by its chip, the lot beside the demo lot added, the two read
  in about 3 s (3,374 m², merged along 37.2 m), "Change the lots" and back, "Use this site" ("An assembly of 2 lots"),
  "Change the site" with nothing chosen; one lot still read alone; 375 px with no overflow.
- `tests/test_terms_and_many_lots.py` (11 tests: the 15 folded keys and no Funding group left, the mix and tenure
  open, the fold after Tenure and closed, the needs line still counting it; outlines merged and refused through
  `do_assemble`, the cap equal to the engine's, the press toggling, one lot read as before, the pre-check before the
  lookups, the card's Lots row and `pickClear`). `test_map_start.py` now reads `guidePickLot(P.picked[0])`. 804 tests;
  the one failure is still the untracked 636 Keefer option.
- Not done: the static web build's path for several lots was not walked; lots are read four at a time, so twelve take
  three rounds of lookups; lots on a district line are named by the district at their centre, as before.

## The site's spacing and its words, one pass (7 Dec 2026)

Kai: "review the current website and fix all the weird spacing and gaps" (/impeccable, the layout playbook), then
"/humanizer act as a copywriter and rewrite the text to fit better". First Read's site only (`ffm/ui/site.css` and
the site's pages); the tool and BCHFT were not touched.

- Spacing, each fix commented in `site.css` with the date. A phone's bar puts the four links on one row, each an even
  part of the pill (at 375 px "Cases" wrapped alone). The home hero's three readings and the pause share one row
  under 480 px. The answer sheet's mark hangs in the margin and its words run as one line of text (as a flex row the
  plain and italic words split into two columns). The home page's 04: the site plan with the homeowner's capture
  under it (caption beside it where there is room), the plans sheet the full height beside the two, so both columns
  end level (the site plan stood over a hole about 630 px tall; the sheet now shows nearly its whole page). A
  situation page: the crumb no longer clears the bar on a phone, where the bar is static (90 px stood empty);
  "Play again" rises 12/320 of the drawing's width into its bottom margin (it stood about 60 px under the house); a
  `.fit` capture in "What you get back" sets its column's width (`fit-content(60%)`), so no hole opens before the
  words; the pager's links stand on one foot line. who.html's closing link lost its extra left margin.
- Checked at 1440 and 375: the 04 columns 956 px each; on all six situation pages "Play again" overlaps no part of
  its drawing and the pager's links share one bottom; nav and hero controls one row each at 375 with no overflow.
  The layout detector still flags only cramped-padding on sections with 72 to 128 px of padding and the body's
  overflow guard, both false.
- Words: a light pass, since the copy was mostly plain already. Fragments in the drawing captions made into
  sentences (home, who), the "nothing hidden" slogan heading now "What you leave with.", "there to be argued with,
  not built from" now "for the architect to question and redraw", a repeated CD-1 (819) sentence cut from
  who-supportive-housing's flow caption, and a few long sentences split (how, who-block, who-two-lots,
  who-church-lot). No figure, date or name changed. The doors' words on home were left alone: they come from
  `roles.js` and the tool says them too; the pinned phrases (`test_walkthrough_fixes`, `test_planner_toa`) stand.
- 804 tests; the one failure is still the untracked 636 Keefer option.

## The site critique's 36 findings, fixed (7 Dec 2026)

`/impeccable critique` of the site (dual assessment, 23/36; `.impeccable/critique/2026-12-08T05-14-54Z__ffm-ui-home-html.md`,
untracked) found F1 to F36. Kai: "clarify and fix all of the issues", scope everything, and **375 Glen Drive is the home
page's one lot** (it had shown 375 in the hero and 998 E 19th Ave below). First Read's site only; the tool and BCHFT
were not touched. What a later session must know:
- **One lot.** Every answer on home is 375 Glen Drive's as-proposed run (R2, rules as of 17 Nov 2026): outright yes
  under CD-1 (819) at FSR 6.90 against 6.9 and 51.0 m against 51.0 (draft by-law, unverified); the Community Housing
  Fund screen not passed (54.6 / 22.7 / 22.7 against 30 / 50 / 20); nine open items, 134 of 163 homes placed; needs
  more sources, a gap of $90.7M, 94% of $96.2M. New captures `shot-375-open(-phone)`, `shot-375-homeowner`,
  `shot-375-floor` (in `server.py` SITE_FILES); `shot-drawings*.png` deleted; `shot-memo*` and `shot-homeowner.png`
  stay for who-church-lot and who-house. The homeowner capture lists eight open items (the ninth, the layout's, has its
  own line); the caption says so.
- **The hero's leaders answer the h1** (`ffm/home_art.py` HOME readings: "As proposed in 2021: within the limits", "The
  social homes alone: within the limits", "The most the limits allow"; the limit "The limits: 51 m high, FSR 6.9 / from
  the draft by-law, not yet verified"). The pills (As proposed, Social homes only, Most allowed) are typed in home.html
  and must equal `short`. Regenerate with `python -m ffm.home_art`.
- **The forms** (home hero, home close, who close): `novalidate`; "Who you are" starts on "Not sure yet: the tool asks"
  (value "", never required; site.js disables it on submit so no `role=` is sent); a missing address is said in
  `.addr-msg` (`role="alert"`, `aria-invalid`). The bar's "Open the tool" is `.is-quiet` (a ghost) while the hero form
  is in view (site.js). The notes say no account, only the address leaves the computer, the role can be changed in the
  tool, and who made it, free.
- **The doors are gone** from home: `.sits-list`, the six situations as rows (role label, title, arrow), links to
  `who-*.html`. Their "What it doesn't cover yet" folds are not repeated on home; each situation page has its own
  `.sit-not`. `test_walkthrough_fixes` and `test_planner_toa` were changed to read roles.js and who-block.html only.
- **#keep**: the site plan and the homeowner's column side by side, one floor of `plans.svg` (typical, levels 9 to 13,
  a 4x capture shown at the site plan's width) under the site plan, its caption in the homeowner's column. **#try** repeats the hero form and cites the $200,000 to $500,000 pre-development
  figure (Future of Good, WC Studio).
- **One footer** on every site page (not index.html): the credit, no advice, MIT; Source, Brand, "Sent a memo? Open it
  in the tool", the 20-minute session.
- **how.html**: "The page in six lines" (`.how-index`) after the hero; the twelve steps and the lanes fold
  (`details.fold`; site.js's reveal fallback skips a closed fold, the lanes' connectors redraw on open through their
  ResizeObserver); the statuses line no longer says nothing reads "approved" (a decided rezoning is recorded). The hero
  sheet's words were cut to fit 12 units (11 px at 1366 and wider).
- **who-house** is titled "A house lot that could hold a few homes" and says house division is not read; its capture is
  still 998's six storeys, captioned as such, because no house-sized run is committed (609 Heatley Ave's runs are
  untracked tool runs). **Follow-up:** a committed house-lot run to show there.
- **Motion**: the situation heroes stand on their ground (streets, lot, neighbours, trees) from the first frame; the
  building rises from 0.5 s; the fallback plays after 0.4 s (site.js `arm`).
- Smaller: case.html says what the BC Housing funding check is in words (`#bchft-d`) and says homes, not units (the
  rule ids kept); who.html's rows are sheet-index columns from 1100 px; the answer sheet's question and sentence take the
  paper's inks (colour only on the mark and the verdict); `.pipe-sit` side nodes keep their height; a layer not read keeps
  its number in Night Fg 2; `.words dd` and the descriptions wrap pretty; `.rid` 12 px; small text links 44 px under a
  coarse pointer. DESIGN.md (night-fg-3 #808B9A, the form, the situation list, the captures, the build timings) and the
  home surface brief (THESIS, STORY, FIRST VIEWPORT) were brought up to date.

## The architect's one flow, from an address to a read (7 Dec 2026)

Kai: "too many steps right now with two step 1s", "the site/options tab on the left feels redundant, build the questions
into the main flow", "just ask for stories and floor to floor heights", "floor area, use the max allowed", "hide all of
the money/operations/funders stops for the architect flow", and at the read: the answers on the left, a short site name,
no comparison until there is more to compare. Kai's choices (asked): the drawing is the page; the homes by mix shares and
home sizes; the inputs edited in place after the read; the comparison only once a second option exists; the planner's
visual language. Supersedes "the architect's limits first" (5 Dec) for the way in: the limits are now step 2's picks.
- **Engine** (every figure is worked out there, none in the page). `limits.design(site, lot, sheet, run, d)` and
  `suggest.read_design(site, on, design)`: from {tenure, storeys, floor_to_floor_m, setbacks_m, gfa_m2} the height, the
  most floor area the tenure allows at those storeys, what governs, the yards (each with its minimum and `yours`), the
  plate, `over` (said, never refused), an `option` and a `massing` to draw. `F2F_RANGE_M` (2.4 to 6.0). `POST
  /api/read-design`; `ffm_read_design` in the Pyodide shim and core/api.js's static twin. `suggest(..., fixed=
  {design_allowance})` (`DESIGN_ALLOWANCE_RANGE` 1.0 to 1.5, `design_allowance_of`) sizes the homes by a person's factor
  and writes it to the option as `unit_area_allowance`, the key `layout.blocks` already read, so the plans draw the homes
  at the size they were counted at.
- **The flow** (`ffm/ui/architect.js`: `renderArchitect`, `architectRun`, `syncArchitectRail`; module state `A`).
  `sitePick()` (route-stage.js) is now true for an architect until the rules have run, unless `guide.everyInput`;
  `renderStage` hands the pane to `renderArchitect`. The page is the drawing (`.arch-*` in app.css on the planner's
  `.pl-*` kit): the map, then the plan (step 2) and the section (step 3), a Map | Plan | Section switch, and one frosted
  sheet docked left with three steps, done ones folded to a line: 01 the site (the address, a saved site or a pressed lot;
  the lookup turns into "Is this the parcel?" in place and the map flies to the outlined lot), 02 Zoning and yards (the
  zoning the run reads, the tenure picks with the floor area each allows, the yards, `askTable(1)`'s questions), 03 The
  building and its homes (storeys, floor to floor with construction chips, the derived height and floor area, "Use
  less", the mix, home sizes, "Laid out as"). The building type is the engine's suggestion, applied once per design
  (`A.autoType`) with a select to change it. "Run the rules" writes the option (`writeOption`: no programs, private and
  `public_funding: false` for a tenure other than social housing) and runs (`runRules({ sheet: true })`; runs.js sends
  the top bar's Run to `architectRun` while the sheet is up).
- **At the read.** The left column is `#arch-rail` (`syncArchitectRail`, called at the end of `renderMemo` and from
  `renderQuiet`; `html[data-arch-rail]` = sheet | guided | every hides `#rail-tabs`, `#step-site`, `#step-option` unless
  Every input): the same groups, folded; an edit marks the memo stale, lists what changed, and "Save as option B and run"
  makes the next lettered option ("B · 3 storeys · 4 homes"). Guided | Every input is the way to the schedules and back.
  The memo's h1 is the address before its first comma, with an Address cell first in the title block when they differ
  (architect only). `#tool-compare` is hidden for the architect until the site's runs hold two option names
  (`syncCompare`). Other roles are as before; roles.js and the `.role-*` rules were not touched.
- **Checked in the browser** at 1440 and 375 px from an empty start to a read (609 Heatley Ave, 636 Keefer St), the
  edit and the second option, the developer and planner pages. Reduced motion is in the CSS and `showSite` (no fly);
  it was not emulated in the browser. `tests/test_architect_flow.py`; `test_site_prompt.py` pins the new `sitePick`.
- **No step ends with nowhere to go (8 Dec 2026).** A corner assembly of two lots ended at step 3 with no building:
  `assembly.assemble_sites` dropped the corner front, so the rear yard took the merged lot's whole depth. It now applies
  `lookup.corner_yard_front` to the merged outline (checked with `oriented_ring`, said in the notes) and names lots that
  share an address once ("… (2 lots)"). `limits.design` returns `reason` where it gives no building: `no_plate` (the
  page warns at the yards, shows the map in place of blank paper, and offers "Back to zoning and setbacks"), `no_limit` (a
  CD-1 the rules do not hold: step 3 asks the storeys), `not_permitted` (another tenure). Walked through the engine on
  nine addresses and two assemblies, and in the browser on four cases to a memo. The fixture
  `tests/fixtures/525-campbell-ave-lots.json` holds the two lookups the test merges.
- **The corner from any lot of an assembly, and the lane behind it (8 Dec 2026).** Kai pressed two interior lots on a
  street and then the corner lot addressed on the cross street; the first lot saw no corner, so the merged lot read
  37.2 m along the address street by 15.2 m deep and R1-1 refused a multiplex on its 30.4 m site depth (3.1.2.4(b)).
  Kai's reading: the address street stays the main frontage, the cross street is the second street frontage, the lane
  is past the far end. `assemble_sites` now takes the cross street from any lot (`_corner_street`: another lot's own
  street or cross street that runs along an end of the merged lot in its context, `_road_side`), writes it as
  `parcel.street.cross_street` and the frame's `snapped_m.cross_street`, and `corner_yard_front` then reads the yards
  from it as for a single corner lot. The lane behind the lots as so fronted is read from the context's roads
  (`_lane_behind`: an unnamed service way parallel to the front within `LANE_BEYOND_REAR_M` past the rear line) and
  offered as `site.suggested["context.lane_behind"]` as the lookup offers it (True, or False where the City's lanes were
  read); the architect's flow takes it ("Read from the site"). The main frontage is the street most of the lots are
  addressed on, whatever order they are pressed in (Kai, the same evening): `_main_street` counts each lot, an assembly
  handed in as each of its lots (`assembly.lots[].street`, recorded since), and the lots on that street come first, the
  first of them giving the street and the context; on a tie the first pressed leads, as before. Checked in the browser:
  the three lots, the corner lot pressed first or last, as R1-1, Owned, give a single building of 6 homes (8 as rental)
  on 15.2 × 37.0 m. `tests/test_assembly_corner.py` (invented streets, no real addresses).
- **The second step in plainer words, and what the site tells (8 Dec 2026, a second pass the same day).** Step 02 is
  "Zoning and setbacks": "Zoning proposed" (the current zoning, or "X, a rezoning"), "Tenure", "Setbacks (m)" filled in
  from the zoning proposed. A setback the architect changes says "Confirm with the City for a relaxation" under it when
  it is under the schedule's minimum (`yardNote`). The rented-or-owned question is no longer asked under the tenure
  picks (`askTable(stop, skip)` in route-stage.js; `questionsHtml`). What the lookup's records tell is taken, not asked
  (`INFERRED`, `inferFromSite`, `inferredHtml`: "Read from the site", each with its reason and Change, which asks it as a
  question; an answer already given is never overwritten). For that the lookup now also suggests **No**: a lot past
  800 m of every SkyTrain station is suggested outside a transit-oriented area (the reason names bus exchanges, which
  the station data does not hold), and where the City's lanes were read and none is behind the lot, no lane. Other
  roles are still only offered these. A corner lot keeps "Which street is the front?" as a question.
- **The plan to the edges of the page.** At steps 2 and 3 the plan's context shows through to every edge and under the
  sheet (`#arch-paper[data-bleed]`, app.css: the SVG's overflow is visible, so what the drawing holds past its frame is
  seen); only where the context is the real one (`ctx.osm`).
- **The architect's read in five parts** (`memo/architect-read.js`; `renderMemo` draws these panels where
  `state.mode === "architect"`, every other layout is unchanged): 01 Summary (`archSummaryHtml`: "The build under X", the
  engine's guidelines rows against this build, and for a rezoning the current zoning beside the zoning proposed, from
  two `/api/read-site` readings, `wireArchSummary`; then "Is it allowed?" and "What should be resolved?", which is
  `answerUnsure` with another heading; no funders, no money), 02 Site plan (FIG 01 and the code site plan, moved out of
  the drawings by `placeSitePlan` before the figures are wired), 03 Drawings (one at a time: Plans, Axonometric,
  Section, Stacking and elevations, `#panel-drawings[data-draw]`; the block editor opens only from Edit blocks, since
  8 Dec 2026, see "The architect's panel, tabs, ledger, site plan and drawings" below), 04 Area schedule (`archUnitsHtml`: homes asked and placed by type, then the
  floor-by-floor schedule), 05 Ledger (the ledger, with the limits clause by clause, Clauses applied, and the inputs,
  sources and fingerprint in folds). tabs.js: `summary`, `siteplan`, `areas`; `ALIAS` lets a tab asked for by another
  layout's name open its nearest part; a panel's `data-label` words its tab.
- **R1-1 as Lotwise does it** (Kai's item 7, ported 8 Dec 2026; Lotwise is Kai's tool, kailisun98/r1-1-massing).
  - `ffm/r11.py` is the port of Lotwise's `core.js`, `massing.js` and `units.js` into the engine: `evaluate` (the lot's
    unit band and envelope), `form_scheme` (single / courtyard / side by side), `configure` (tenure cap 6 or 8 rental,
    family minimums s.2.2.8, ground use, access by exterior stair or core, layouts, the FSR 1.0 trim, the mix by floor
    area or by hand), `stats` (the checks table), `read(frontage, depth, area, opts)`. `tests/test_r11.py` holds
    Lotwise's selftest figures. Capacity is by floor area only.
  - `limits.r11_design` (called first by `suggest.read_design`) answers for a design read under R1-1 (in force or
    tested): asked `d.r11` {scheme, units, ground, access, courtyard_m, rear_depth_m, mix}; the option then carries
    `option.r11` and `option.massing.form` / `massing.buildings` [{key, name, dx, dy, w, d, storeys, height_m, at}].
    `massing.build` draws every building (`masses.proposed.buildings`; a rear building is anchored to the box's rear),
    the first is the plate; plan, section, 3D and shadows draw them all. A courtyard form's rear yard is 0.9 m:
    `min_rear_yard_courtyard_m` in `cov.r1_1.setbacks`' 2026-12-08 version, read by `checks.yard_minimums(site, p,
    option)` (earlier dates and committed runs unchanged).
  - Page: `ffm/ui/r11.js` (`r11Body`, `wireR11`, `r11ChecksHtml`, `r11BuildingsHtml`) is step 3 of the architect's
    flow on an R1-1 design (`A.d.r11` in architect.js; the homes step is skipped); the memo's Summary has "The R1-1
    form, as the schedule's multiplex rules read it" (`wireR11Read` in memo/architect-read.js, a fresh
    `/api/read-design`). `tests/test_r11_in_first_read.py`.
  - **Plans building by building** (same day, Kai: "I can not seem to edit the rear building in a courtyard plan").
    Each entry of `option.massing.buildings` also carries `units` (its homes by type), `cells` (`limits.r11_cells`: the
    form's own flats floor by floor, in shares of the building's width and depth, a home on several floors with `home`
    and `levels`) and `unit_min_m2` (Lotwise's floor-area bands 28 / 38 / 65 / 105). `layout.solve` hands a form to
    `_solve_buildings`: `building_option` makes each building an option and massing of its own (plate, storeys, homes;
    `building_type` ground-oriented, so no corridor, core or amenity is asked; `layout.form` {no_amenity,
    unit_gross_m2} read by `blocks()`), and its first placement is `form_zones` of its cells (`from_form`, not
    `edited`). The record is the layout of the building `option.layout.building` names, else the first with every
    building's homes counted; `building` {key, name, of} and `buildings` [{key, name, units_total, units_placed,
    problems, edited}]. A plan drawn for the first building is `layout.zones` as ever, another's is
    `layout.by_building[<key>]` {zones, cores}. The block editor (`editors/blocks.js`): `editor.buildings`,
    `editor.building`, `editor.byBuilding`, the Building switch (`data-ed-building`, `switchBuilding`), `forBuilding`
    (what `ask` sends), `applyBuildings`; on a form of several buildings + Level, the plate handles, the step-backs and
    Options to compare are hidden (`.ed-multi`), since the plates are the form's. `tests/test_r11_plans.py`.
  - **Every building on the sheets** (same day, Kai: "show both buildings in the memo's plan sheets"). The layout
    record carries `others` (the other buildings' own layouts, each with `building` {key, name, of, index}), and
    `layout.sheets` draws the plans, the stacking and the axonometric for every building, one under another under its
    name, in the form's order (`_svg_stack`: each building's own SVG nested whole). A form building's `adjacencies`
    are empty (they are an apartment building's rules). The elevations too (`building_massing` gives each its own
    height). The whole option's layout (no building in hand) carries `area_schedule` = `merged_schedule` (each
    building's floors named "Front building · Ground floor", one total; `buildings` lists them), `totals.gfa_tested_m2`
    of all of them, and a `program` whose homes are every building's.
  - **The site plan and the floor picker** (same day, Kai: "show both buildings in the site plan and floor picker
    too"). `svg_site_plan` draws every building of `masses.proposed.buildings`, each named in its outline with its size
    and storeys where they fit, reads the coverage on all the footprints ("39% (234 m², 2 buildings)") and gives each
    building its own Height row against the schedule's figure (within it a pass, over it the ledger's word, never a
    pass). The page's floor picker (`figures/cards.js`: `everyBuilding`, `pickedLayout`, `planBuilding`) lists every
    building's floors ("Front · Ground, L2, L3, Rear · Ground, L2", in the form's order from `L.others`), keeps the
    building with the floor, and draws the picked one from that building's own layout; a plate behind the front one
    says "toward the street", not "street side". It reads `editor.result` as before, so it holds with the editor on
    either building. `tests/test_r11_plans.py`.
  - **The CMHC catalogue** (same day, Kai: "also port over the CMHC catalogue work from the R1-1 tool"). `ffm/cmhc_catalogue.py`
    is Lotwise's `web/cmhc.js` without its drawing: `DESIGNS` (CMHC's seven British Columbia designs: two accessory
    dwelling units, Duplex, Fourplex 01 and 02, Rowhouse, Courtyard Sixplex, with homes, storeys, footprint, width, depth,
    roof-peak and mid-slope heights, gross building area, the unit list and each floor's split across / deep / grid),
    cited in `SOURCE` (the catalogue's BC listing, read 28 Sep 2026 by Lotwise and copied from it, not re-read) and
    `DERIVED` (what is Lotwise's, not CMHC's: the rowhouse's repeat unit as half the pair, the floor splits, homes' areas as
    shares of the footprint, blocks to the roof peak). `fits(ev)` tests each principal design alone (the rowhouse also
    at every longer row the envelope takes), the sixplex, each principal that sits in the envelope with an accessory unit
    as the rear building of a courtyard (a turned ADU where only that fits), and side-by-side pairs (listed only when they
    fit), against the envelope width and depth, storeys and roof-peak height (8.5 m / 2 for a rear building), the
    courtyard depth string, the site's unit band and FSR 1.0 on the catalogue's gross building area; fitting first, most
    homes, then most floor area. Lotwise checks no 2.2.8 family minimum and no 17.4 m width cap here, and neither does
    the port. `form` places an option as Lotwise does (centred between the side yards; front on the front yard line, rear
    0.9 m off the lane; a pair 2.4 m apart, centred); `laid_out` makes it an option `r11.stats` and `limits.r11_design`
    read (`source` "cmhc", `gfa_m2` the catalogue's). The rule figures are r11.py's.
    - `limits.r11_design` attaches `r11.catalogue` {source, derived, site, fit, count, picked, words, options [{key, name,
      how, ok, units, homes, size, fsr, links, reason, failing}]} to every R1-1 read. Asked `d.r11` {scheme: "cmhc",
      catalogue: key}, the design is that design (else the first that fits): `option.r11` {scheme, catalogue, tenure},
      `option.massing.form` the by-law form it is shaped like (so a sixplex or a design + ADU takes the courtyard's 0.9 m
      rear yard in `checks.yard_minimums`), `massing.buildings` with each building's floors drawn (a 2.5-storey design has
      3, the third in the roof) and `massing.gfa_m2` the catalogue's area, which `massing.build` takes as the total over
      its boxes. `limits.r11_cells` reads a floor split "deep" as homes one behind another. The f2f is the tallest
      building's.
    - Page: step 3's Form chips gain "CMHC catalogue · N fit" (`r11Body`, `catalogueList`, `drawnHtml` in r11.js): the
      designs that fit as rows with a "Draw it" / "Drawn" pill (`data-r11-cat`), the rest folded with the rules each fails,
      then the drawn design's buildings, CMHC's pages linked, its checks. The memo's R1-1 read words a catalogue design as
      CMHC's (`r11Lead`). Lotwise's catalogue list, unit table and drawn massing are what is shown; its stack diagram,
      unit colours and room plans are not. `tests/test_cmhc_catalogue.py`: Lotwise's selftest figures on its 15.24 x 38.10
      lot, and three lots worked by hand from cmhc.js (10.06 x 36.6, 15.24 x 33.53, 20.12 x 38.10).
  - Not ported: Lotwise's room plans, its site plan (car share, outdoor space), the access
    drawing, its own 3D and PDF. The exits listed under the plans read one building (the first, or the one the editor
    has in hand), and the code site plan's height rows are read against the district's one outright height (a rear
    building's own 8.5 m is the form's, not a rule in the ledger); the form is read on the lot's equivalent rectangle; the tenure comes from step 2
    (rental unless "other"). A plan drawn for a building is not cleared when the form is changed at step 3.
  - **The planner tests the same forms** (same day, Kai: "If selecting R1-1 massing, like in the architects tool, allow
    the planner to do the same in testing configurations"). `area.read(..., r11={scheme, courtyard_m, rear_depth_m,
    units, ground, access})`: with R1-1 tested, each chosen lot and each assembly is read by `r11.read` (`_r11_yield`;
    tenure by `limits.r11_tenure`), a form that does not fit falls back to one building (`r11.fell_back`) and a lot too
    small for any keeps `suggest.lot_reading`'s reading (`r11.none`). `_lot_frame` / `_r11_on` lay the buildings out on
    the lot's smallest box, the front the end nearer a street that is not a lane; the envelope carries `buildings`, which
    the axon draws in place of the shrunk ring. The result's `r11` counts what was read (`fits` per form, `fell_back`,
    `none`, `homes_most`, `core_offered`, `checks_failed`) and carries the choices. The lots as zoned are untouched
    (still the schedule's derivation, so an R1-1 lot tested R1-1 may differ a little). Page: `r11Html` in planner.js
    (chips with "fits k of n", courtyard and rear depth, homes a lot, ground floor, stair), `V.r11`; kept scenarios and
    links carry it (`r11Clean`, `r11Words`, `?form=scheme:courtyard~units:6` in planner-scenarios.js). No mix by hand
    (one mix for many lots means nothing). `tests/test_generalist.py`
    `test_r1_1_tested_reads_the_lots_in_the_form_the_planner_chose`.
  - **The planner's page like the tool's** (same day, Kai: "make the UI consistent with the tool… allow for the planner
    to input total height or floor to floor and stories. they should also see the setbacks on the site… have a UX
    designer look at the AXon view… greater hierarchy on the sidebar"; Kai chose the planner's sheet only, the
    architect's stays on the left). The sheet (planner.js `sheetHtml`, `stepHtml`) is the architect's numbered steps on
    the right, open from the start: 1 The lots (the address search moved in from the bar), 2 The test (district,
    tenure, R1-1's forms, the own envelope, `yardsHtml`), 3 What changes (`headlineHtml`: the change in homes large,
    then the table, the warnings, Keep); steps open and fold one by one (`V.steps`), step 1 folds by itself once a test
    is set; Copy a link and Print sit in the sheet's foot. The bar holds only "Show the steps" and Plan | Axonometric.
    **Own envelope** `V.own {by: height | storeys, height_m, storeys, f2f, cover_pct}`; `ownGiven()` asks the engine
    `{height_m | storeys, floor_to_floor_m?, coverage}` (`area._own_figures`: 3.3 m a floor unless given); links read
    `own=18,40`, `own=18,40,3.1` or `own=6x3.1,40` (`ownFromLink`, `ownWords` in planner-scenarios.js). **Setbacks**:
    `area._yards_on` gives each reading's yards as a box on the lot's frame (`lot.yards_as_zoned` on every lot,
    `lot.yards` / `assembly.yards` under test, `ring`, `ring_lonlat`, `marks`); envelopes stand inside it
    (`_footprint`), and an own footprint too large for it is `over.footprint`. The map and the axon draw it as the
    architect's red dash (`chosenYards`), the axon with each yard's depth. **The axon after the UX review** (an Opus
    agent's, not kept in the repo): walls shaded by facing and back walls skipped (`prism`), the as-zoned envelope a
    dashed cage (`cage`) drawn over the tested solid, the chosen lot a blue line over the buildings, context in half
    tone fading past 80 and 140 m, quieter trees and contours (heights on the fifth metres only), labels 11px with a dot
    on the roof, text one size on screen (`--s` on the svg), zoom states (`data-zoom` far | mid | near), the view framed
    on the chosen lots until the planner moves it (`frameOn`, `V.axoUser`), the zoom tools a pill at the top right and
    the compass first in the caption. Left from the review: contours still amber (its P3, the owner's call), labels in
    one line. Also fixed: a comment had swallowed `sheetOpen`, `notesOpen`, `find` and `findError` from `V` since
    66cdd75. `test_the_planners_own_envelope_by_storeys_and_the_yards_on_the_lot`.
  - **The most a district allows, roofs, sidewalks, more context** (same day, Kai: "if testing rezoning to midrise or
    highrise, introduce option for planner to select max density/height or input their own numbers. also the axon
    should allow for panning up and down for more context. show the roofs on the houses… also sidewalks").
    *Limits:* `area.read(..., limits="outright" | "most")`; `_most_yield` reads the tested schedule through
    `checks.fsr_limit` / `height_limit` for the tenure and takes the higher of the outright figure and the Director's
    (`max_fsr_discretionary`, `max_fsr_conditional`, the affordable multiple dwelling, `max_height_m_discretionary`,
    the social housing variance), clauses named; floors = height ÷ 3.3 m (the storey cap only where the outright height
    stands), floor area = min(FSR × area, plate × floors), and where the FSR governs the floors are cut to what that
    area needs (RM-5 on 370 m² had read 17 floors of 33 m²). The tested reading carries `most`, `limit_fsr`,
    `limit_height_m`, `clauses`, `outright`; the result's `limits` {asked, higher (by property), fsr, height_m,
    clauses} is None with no district tested or R1-1. The sheet's step 2: "Read RM-6 at Outright | The most it allows |
    Your own" (`limitsHtml`, `mostOn`, `V.limits`, `V.ownPick`; "the most" is aria-disabled where nothing reads higher);
    links `limits=most`, kept scenarios `limits` (`testWords`, `defaultName`). *Roofs:* `area._roof_of` gives
    `{pitch_deg}` from `rooftype` Pitched and `med_slope` 10–60° on each `buildings_m`; the record's `hgt_agl` is the
    ridge (top less base elevation). The axon's `pitched` draws walls to the eaves and a face from each wall to a ridge
    along the longest side (a gable on a rectangle), faces culled by their normal against the view (1, 1, −1), shaded
    `.ax-building.roof.l/.r`. *Sidewalks:* `area.fetch` and the static `core/api.js` fetch `sidewalk-condition-rating`
    (`sidewalks_from`: block, rating, a line a part); `read` gives `sidewalks` in metres and `sidewalk_width_m` 1.8 (a
    placeholder: the inventory has no width); a band on the axon (`.ax-sidewalk`, under the street lines) and on the
    plan (`.pl-sidewalk`, the width in pixels at the zoom), a caption key. *Pan:* the axon's clamp is a sheet past each
    edge; once the view's middle is over 0.45 of the area's radius from its centre (`axoReachOut`, `axoGround`,
    `axoSheet`) the map is moved there, `loadView` reads the area, and `axoSvg` puts the same ground back in the middle
    at the same scale (`V.axoKeep`). Checked in the browser on 935 E 20th Ave and its neighbour (RT-10 → RM-6: +32
    homes at the most, FSR 2.5 s.3.1.1.1, 64 m s.3.1.2.8(a)). `test_a_tested_district_at_the_most_its_clauses_allow`,
    `test_pitched_roofs_and_the_sidewalks_come_with_the_area`.
- Also not done: answers 2 and 4 still print for the other layouts of an architect's run; the static
  (Pages) build's flow was not walked by hand; the new parts were checked at 800, 1440 and 375 px on one R1-1 rezoning.

## The site's layout: one page head, one section rhythm (8 Dec 2026)

Kai (`/impeccable`, with four captures at 2400 px): "All the heros are currently different sizes. Make it consistent
and apply best UI design practices for text spacing and layouts." DESIGN.md has the rules ("One page head on every
page", "Sections", the home page's paragraph); what a later session must know:
- **Ten tokens** in site.css's `:root` set the site's scale: `--h1`, `--h2`, `--h3`, `--lede`, `--hero-top`,
  `--hero-bot`, `--hero-h` (736px), `--hero-gap`, `--sec-y`, `--sec-near`. Size a heading, a hero or a section's
  padding with them, never with a new clamp.
- **The page head.** All eleven pages open on a 736px frame with the h1 at the same place and size (measured at 1000
  to 1920px: h1 top 136px from 1280px, 60px from 1364px). Three shells: `.hh` (home, who), `.hero.page` / `.two` (how,
  case, brand), `.sit-hero` with `.crumb` in the band above it (the six situations). The home hero needs 734px, so
  736 is the floor: a hero whose words outgrow the frame loses words to below it, as case.html's inputs note went
  under its drawing (`.hero-cap`). brand.html's hero gained the mark as its drawing (`.hero-mark`, the page's own
  `#mark-i` symbol). Below 980px the inner heroes stack at their own height.
- **Sections.** `.sec-head` is stacked (heading, then the sub under it); `.sec-foot` holds a section's closing links;
  `.sec` pads by `--sec-y`. The two-column head and the `.sec-head .eyebrow` rules are gone.
- **Home, `#found`:** the glossary (`.words`) and the links (`.sec-foot`) are inside `.read-pair`, a grid whose left
  column ends on the answers sheet's foot.
- **Home, `#keep`:** four figures in two rows, `.keep` > `.keep-row.keep-drawn` (site plan, typical floor) and
  `.keep-row.keep-read` (stacking sheet, the homeowner's column). Each row's `fr` values are its two captures'
  widths at one height (575 and 598; 688 and 452), which is what makes the frames equal: a capture that is re-cropped
  changes its `width`/`height` in home.html and its row's `fr` in site.css together. `keep-wide`, and `fit` on the
  homeowner's figure, are gone from home.html (`.shot.fit` is still the house situation page's).
- **`ffm/ui/shot-375-stack.png`** (in `SITE_FILES`, server.py; added at Kai's yes): a 2x crop of
  `outputs/375-glen-drive/as-proposed/stacking.svg`, the bars and the key only (x 28, y 48, 688 by 602 units), made by a
  scratch script with headless Edge. Make it again if that run's stacking changes.
- **The pipeline's steps** keep their own heights (`.pipe-steps { align-items: start }`), on home and on the six
  situation pages.
- **Checking a layout here:** headless Edge will not lay a page out narrower than about 500px, so a "375" capture from
  it is clipped: use the browser pane's mobile preset for phone views. Measured in an off-screen iframe, lazy images
  and fonts need about a second before the numbers are true.
- Left as they are: between 1001 and 1239px the stacking sheet and the homeowner's column each take a row (they
  cannot pair at full size there); how.html's statuses table and "What it does not know yet" box stop at about three
  quarters of the width; the close's right third is empty beside the form. The detector's "cramped padding" on every
  `.sec` is false (it does not resolve the padding's variable).

## The captures at night (8 Dec 2026)

Kai: "The white screencaps are too bright... change it so it matches the dark theme". First Read's site only; the tool
was not touched (another session had uncommitted work in it, so nothing was recaptured from it).
- **All ten `ffm/ui/shot-*.png`** (home's five and two phone crops, `shot-memo(-phone)`, `shot-homeowner`) are their day
  captures recoloured, framing, words and figures unchanged. Per pixel, in OKLab: with S the surface `#161b22`
  (`--bg-2`), I the day ink `#1f2933` and N the night ink `#e8ecf1` (`--fg`), L' = A + B·L − 0.2·max(L − L_I, 0)·(1 − L),
  where A + B = L_S and A + B·L_I = L_N; with w = clamp((L − L_I) / (1 − L_I), 0, 1), a' = a + a_S·w + (a_N − a_I)·(1 − w)
  and the same for b; clipped to sRGB. White comes out exactly `#161b22`, the ink exactly `#e8ecf1`; every text colour
  keeps its day contrast or better. Each PNG's `impeccable:prompt` text gains a sentence saying so.
- **Never map a night capture again**: the map is not its own inverse, so run it on the day file (`git show` the
  capture as of `cb0911f`, or a new day capture). A new capture is taken by day, as before, then mapped.
- `.shot-frame`'s background is `var(--bg-2)` (was `#fff`).
- **The HTML sheets went dark too** (Kai, asked: "Yes, darken them"): `.paper` (home's `#found` answers, case.html's page
  one and memo row, brand.html's title-block sample), `.sit-table` and the how hero's R1 sheet (`.hw-sheet`) sit on
  `--bg-2` with a `--line-2` hairline. Inside them `--paper-ink/-muted/-line/-group` are re-pointed to `--fg`, `--fg-2`,
  `--line`, `--bg-3`, so a rule written for the white sheet reads the same; washes and pills are the night `--st-*` set
  (the `--lt-*` light set and the `.paper .pill*` overrides are gone from those sheets). Answer-card prose and the
  "Who resolves it" band take `color-mix(in oklab, <status text> 30%, var(--paper-ink))`. Print is white again (site.css
  and brand.css print blocks). Left white on purpose: brand.html's `.paper-tile` / `.icon-tile` specimens and
  `.btn-paper`. `.who-sheet` rules follow `.hw-sheet` but no page uses them now.
- **Phone views from a script:** a DevTools-protocol session (`Emulation.setDeviceMetricsOverride` with `mobile: true`)
  lays a page out at 375 px, which `--window-size` cannot; scroll each figure into view before
  `Page.captureScreenshot`, or a tall `<picture>` comes back blank.

## The architect's panel, tabs, ledger, site plan and drawings (8 Dec 2026)

Kai (`/impeccable colorize`, and a list of bugs): the setup "feels a little jumbled", shade the tab you are in, make
the ledger easier to read; Program lost the rear building; the code site plan's dimensions belong at the bottom and the
right; the massing ran over the setbacks with no property or setback line shown; "Layout" should read "Plans"; Edit
blocks was too hidden (a UX designer, AI, Opus, was consulted); the page jittered between tabs. DESIGN.md has the
visual rules ("The Setup as a Stepper" and the others after "The Architect's Five Parts"). What a later session must know:
- **The setup as a stepper** (architect.js `stepHtml`, the `.arch-step*` / `.arch-n` rules in app.css): a 20px badge a
  step (Ink with a check once done, the deep signal with its number on the open step, which also says ", the step you
  are on:" to a screen reader, a grey ring ahead) and a line down the sheet. Field labels are sentence case at 12px 500;
  only a section's `.pl-sub` is the key. Where every yard is a placeholder, one line says so under the grid instead of
  one a yard (`allPlaceholder` in `lotBody`). On an R1-1 design the rail has no Homes and sizes group (`isR11(A.D)`):
  the form's own step holds the homes.
- **The tabs** (`memo/tabs.js` `renderTabs`, app.css `.memo-tab`): the selected tab is Ink 600 on a 12% Blue wash with
  the 2px Ink rule. The label is `.mt-l` with `data-text`, an inline grid whose hidden 600 copy (`::after`) holds the
  bold width, so selecting a tab moves nothing.
- **The jitter**: a short panel made the page shorter than where it was scrolled, the browser clamped the scroll and the
  sticky strip moved. `.memo-panels` has a min-height of the window under the bars and the strip (the strip alone under
  760px) outside the Reader; the panel's fade starts at .6 opacity, 140ms. Measured at 1440 × 900: the strip held at
  88px and every panel's top at 136px across every switch.
- **The ledger** (`memo/ledger.js`): a layer's summary is a tinted band with the letter in a ruled square, the name and
  its document split from the title (`.layer-name`, `.layer-doc`), the counts on the right and "N not applicable" as
  muted text (`.na-count`). Rows carry `st-<status>` (a fail row on a 60% fail wash); a finding leads with its first
  sentence (`leadSentence`, which splits only at a sentence's end: `leadCont`'s split at ";" greyed out the reason a
  rule failed); the numbers are a `dl.nums-list` of key and figure (`valuesPairs`, `valuesList`; `valuesWords` is the
  same pairs as words). Rows stay in rule order so A1… read in sequence (a worst-first sort was declined). On a phone
  the summary wraps letter, name, chevron, then the counts, and an empty "Numbers used" hides.
- **Program keeps every building** (`figures/common.js` `programLayouts(L, mass)`): FIG 01's Program switch, in plan
  and in 3D, draws each building of a form from its own layout (`layout.others`); a layout whose plate no longer
  matches its mass is left out and that building is drawn plain. Before, only the front building's blocks were drawn
  and the rear building vanished.
- **FIG 06, the code site plan** (`layout.svg_site_plan`): the dimension chains run along the foot and the right of the
  lot, outside it (the yards, then the lot's overall size, `TIER` 24 apart), with slash ticks; the property line and the
  setback line are drawn over the footprints, and its key names both. FIG 01's plan does the same (`plan.js`:
  `.setback-line`, `.property-line` over the buildings; while the boundary editor is open the lot's own outline stays
  under the handles) and its legend has both lines (`.fig-lot` in app.css). A mass over the setbacks now shows over
  them. `tests/test_ui_pass_2026_12_08.py` checks the chains sit outside the lot on 998 and Expo.
- **Drawings: Plans, and Edit blocks** (`memo/architect-read.js` `DRAW`, `drawViewHtml`, `wireDrawView`;
  `figures/cards.js` `openBlocks`, `showPlanFloor`; `editors/blocks.js` `openEditor(resume, at)`, `editorAt`,
  `syncEditButton`). "Layout" reads "Plans". `#edit-blocks` is an Ink pill at the right end of the drawing bar on
  every drawing, the one way into the editor: it selects Plans and opens the editor on the floor and building the
  plans' picker shows (Overview opens the ground floor and gives the Overview back on close); closing puts the picker on
  the editor's floor. While the editor has changes it reads "Close without applying" (Quiet), and closing says the
  option keeps the plan it had; switching to another drawing with changes asks first (`leaveEditor`). An open item that
  says "Edit blocks" (blocks that break the plate, exits) links it on the floor it names (`edit` {level} in answers.js,
  `a.edit-blocks-link`). **Retired:** `#open-editor-btn` (Massing and plans), `openLayoutTool` (the editor opening by
  itself on the first Drawings), `.ar-draw-note`, and the old Edit blocks button in the plans' figure tools.
- Checked in the browser at 1440 and 375px on a run of 3567 W 27th Ave (an R1-1 courtyard; the run was deleted
  before the commit), FIG 06 on 998 and Expo by the tests; the pane was hidden, so screenshots came from headless
  Edge.
- **At night** (checked the same day at 1024 and 375px, on 998 E 19th Ave): the ledger held (Muted text 5.5:1 on the
  layer band, 6.3:1 on a failing row). The architect's frosted sheet did not: at 62% the dark panel over the drawing's
  light paper read mid-grey, so its Muted labels stood near 2:1, the step line vanished and the open step's deep signal
  badge was 2.5:1. At night `.pl-sheet` is now the panel at 92% (`--sheet-a`; the day keeps 62%, reduced transparency
  keeps it opaque), its `--line` is #3c4551, and the open step's badge is the night signal with dark ink (`--step-on`,
  `--step-on-ink`): labels 5.1:1, badge 5.7:1, numeral 7.9:1. The planner's sheet takes the same night strength.
  The tabs held at night (selected Ink 600 at 12.4:1 on a 1.2:1 blue tint, the day's is 1.14:1; the rest Muted 7.1:1).
  The drawing switch did not: `.seg` reads the drawing's paper tokens, so on the dark page it stood as a white box beside
  the Ink pill, as did Guided | Every input (`.arch-rail-view`) and the route's Stops | Every input (`.rail-view`). At
  night those three set `--c-paper`, `--c-drawink`, `--c-drawmuted` and `--c-rule` to the page's tokens (app.css, after
  `.ar-draw`): panel, Muted 6.4:1, pressed Ink 13.5:1, edge 3.08:1. A figure's own switches stay on paper.

## A front on the long side, the mix by hand, one plan for a courtyard, the drawing conventions (8 Dec 2026)

Kai, on a three-lot R1-1 assembly whose long side is on the main street (its addresses stay out of the repository):
"It's still not allowing me to put [the main street] as the main st frontage … the back of the lot facing the other
houses can be considered a side yard setback"; "put north arrow in bottom right corner, always pull dimension lines to
right and bottom, dimension lines should be thinner. remember these"; "delete you or the architect"; "Allow architect to
choose unit count … if the architect chooses 4 2 beds, you would limit the number of 3 beds"; "show the front and rear
units together in one plan … courtyard"; "when doing comparison, align each column, remove the funding aspect". What a
later session must know:
- **The back as a side yard.** `limits.r11_back_as_side(site, W, D)`: a corner lot (`checks.corner_streets`) fronted
  on its long side (as fronted, wider than deep by more than 0.5 m). The R1-1 multiplex (`r11.evaluate(...,
  back_as_side)`, `BACK_AS_SIDE_NOTE`) then takes the back at the side yard, 1.2 m (s.3.1.2.7; the schedule's
  4.1.2(c)(iii) names the case), and the 30.4 m depth minimum is said, not applied. `limits.r11_design` writes
  `setbacks_m.rear` 1.2, a rear row "Back yard, read as a side yard" and `back_as_side: True`, and drops the stale
  `reason` of the base design. `limits.read` runs that design for each tenure on such a lot and fills the tenure from
  it (`fill[t].governs` "r11", with storeys, height, floor area and floor to floor); the Rear yard row carries the note.
  Under RT-3 the long front still leaves no plate, which is right. On the assembly: Front 4.9 / Side 1.2 / Back 1.2,
  every tenure up to 475 m² in 3 storeys, a 17.4 × 9.1 m plate.
- **The long side is the default front** (Kai, the same evening: "make it default but keep it as a choice"; this stands
  over the 20 Nov corner rule below). `lookup.assemble` and `assembly.assemble_sites` no longer set `front_face` to the
  cross street: a corner lot whose address street runs along its longer side keeps the front on that street,
  `front_street` = the address street, and `lookup.corner_front_note` puts the sentence in the notes (it runs from
  "A corner lot:" to "the envelope and the massing.", the span the page replaces when a person chooses). The lookup's
  lane behind is read from the address street. `corner_yard_front` keeps its name and now means the other front, the
  one offered. The page: `siteOffer("front_street")` says "Set by the lookup: … the long side the address is on" with
  "Use <cross street>" (a site saved before 8 Dec with the cross street set still reads as it did), and the architect's
  sheet, where the setbacks leave no plate, has "Front it on <other street>" (`otherFrontBtn` in architect.js, answered
  through `wireAsk` as the question is). Under RT-3 this default leaves no plate (609 Heatley Ave, the 525 Campbell Ave
  fixture): one press on the other street gives one back (609 Heatley: 12.2 × 13.3 m). Saved site files keep the
  front they hold. `tests/test_assembly_corner.py`, `test_lookup.py`, `test_architect_flow.py`.
- **The mix by hand** (`r11.MIX_TYPES`, `_assign`, `_size_homes`, `_blocks_for_total`, `mix_room`, `configure`):
  `option.mix.limits.room` gives each type's most with the other counts held (`max3`…`max0`) and on its own (`alone`),
  with `cap`, `home_m2`, `min_m2` (a three-bedroom from 105 m², a two-bedroom 65, a one-bedroom 38, a studio 28) and
  `example`. A mix the floor area cannot hold is cut back and said ("The mix asked … does not fit the floor area of
  these buildings; laid out as …"); `mix.asked` keeps what was asked. On a 15.24 × 38.10 m lot: four three-bedroom homes
  fit alone, one with four two-bedroom homes held. The page (`r11.js` `mixChooser`, `mixCountWords`): four count boxes
  in one row (`.arch-mix`, a phone too). In the tool's own mix they are blank with its counts as placeholders and say
  "up to N" (alone); a typed count sets the mix by hand and the others then say "of N that fit" (held). A blank box
  counts as 0.
- **Both buildings on one plan.** `layout.svg_plans_together(every, bearing, street)`, which `sheets()` uses where every
  building's plate has x, y, width and depth: "Plans by program · every building on one plan a floor", each building at
  its place on the lot, named short on the plan and whole in the `aria-label`. The floor picker (`figures/cards.js`
  `planFloorButtons`, one button a level, `floorPlanHtml(L, lv, all)`) draws every building on the floor, at most
  760 × 600 px with a `max-width`.
- **The drawing conventions** (Kai: "remember these"; the memory `drawing-conventions.md` too): every plan has its north
  arrow at the bottom right, its dimension lines pulled out to the right and the bottom, and thin lines (0.5 with
  `vector-effect: non-scaling-stroke` on each line and path: it is not inherited from a `<g>`, so `${NS}` goes on every
  element, `dimLine` included). FIG 01 (`plan.js` `pageChains`, `CHAIN_GAP` 2.4: the lot's and the envelope's edges as
  chains along the page's foot and right, then the overall line; a label on the near side where it fits, else the far
  side; the section line's ends pushed past the chains; the scale bar bottom left, else top left, else top right, clear
  of the chains and the arrow), the code site plan, `svg_plans`, `svg_plans_together`, the floor picker and the block
  editor's arrow. Not changed: `massing.svg` (no dimensions or arrow), `envelope.js` (not a plan), `preapp.js` (another
  session's). The committed runs' `plans.svg` and `site-plan.svg` were redrawn from their own JSON and their memo.html
  rewritten (identical outside the drawings); `375-glen-drive/first-run` was left as made.
- **"you, or the architect" is gone** from the architect's own page: `schedule.js` `whoFor` returns "" and the `sch-who`
  line is left out; `route-stage.js` `answersOwn()` heads the Left to confirm column "City staff" and drops ", with the
  person on the right named to settle it". A developer, homeowner or cohousing group in that layout (`archClient`) keeps
  the line, since it names two people for them.
- **The comparison** (`memo/side-by-side.js`). The pickers and every table in the Side by side card share one column grid
  (`SIDE_COLS`: name, A, B, change; app.css `--side-label` 32% and `--side-ab` 26%, 25% / 28.5% under 760px; a table
  with no change leaves the column empty), and figures start at their column's left edge. On 998 R2 against R1 at 1440
  each run's column starts at 337 and 583 px in all three tables and the pickers. `designOnly()` (the architect's own
  page) leaves out the funders' criteria, the money, the money rows ("The building" heads the table), the capital
  stacks, the gaps in the title block's Compared-with line, and the rules and open items of layers E and F. `sidesOf`
  drops the pro-formas there, so the paper's comparison loses its money too. The manager's card changes only in its
  grid.
- `tests/test_architect_dec8.py` (an invented corner lot and a mid-block lot); `test_r11_plans` and
  `test_developer_flow` follow the one plan and the funders' condition.

## The developer on the architect's sheet, with the money (8 Dec 2026)

Kai: "match the developer view UX UI with the architect's view but with the financials included. Remove the 'Does it
fit the funders' areas as this does not apply." What a later session must know:
- **The role** (`roles.js` `ROLES.developer`): `mode: "architect"`, `no_funders`, `money: "tenure"`, `hands_to:
  "architect"`, no `route`. `archMoney()` (core/state.js) is true for the developer in the architect's layout, and is
  the one test the page uses for "the architect's sheet with the money".
- **The sheet** (architect.js): a fourth step, 04 The money (`stepList`, `MONEY_FIELDS`, `MONEY_KEYS`, `moneyBody`,
  `moneySum`), whose fields follow the tenure through `moneyViewFor`: sale (land, building cost, sale price a m²),
  rental (land, building cost, equity, market rent, operating cost, vacancy), social (land, building cost, equity).
  `writeOption` writes them and `public_funding: false`; `adopt` reads them back from a memo's option; `snap` /
  `changes` count "the money"; the rail has a "The money" group. A figure changed after a run goes into the option at
  once and marks the memo stale ("The money changed after …"); the sheet is redrawn on a timeout so a Tab keeps its
  focus.
- **The read**: a Money tab after Summary (`#panel-money`, answer 4 open, not folded); the developer has every tab
  (out of `ROLE_TABS`); answer 4's next step never points at an answer 2; the ledger folds layer E and opens F
  (`applyModeToMemo`). No funders anywhere the developer reads: Side by side's "Funders' criteria" row, the paper's
  "Does it fit the funders?", "Which program" and the funders' verdict and citations, and the plans' open items
  ("the funders read the option's figure"). The engine's memo.md is not role-aware and still says it.
- **Issue** sends to the architect as the manager (`issueTo`, `sentAs` in issue.js); `schedule.js` says "the manager"
  only for the architect's own role. `titleWho` (modes.js) names the role in the opening status.
- `tests/test_developer_flow.py`. Checked in the browser on 609 Heatley Ave (port 8813, `ffm-developer` in `02 A2\.claude\
  launch.json`): four steps, the sale view, a run with a margin, the Money tab, a stale band on a money edit, no console
  errors; the run folder was deleted. Not checked: the rental view's run, the paper PDF, a phone width.

## The homeowner on the architect's sheet, in plain words (8 Dec 2026)

Kai: "Make the homeowner flow match the UX UI of the redesigned flows we made" (the developer's and the cohousing
group's, above). What a later session must know:
- **The role** (`roles.js` `ROLES.homeowner`): `mode: "architect"`, still `plain`, `no_funders`, `money: "cost"`,
  `hands_to: "architect"`, handoff "download"; no `route` (the manager's route lines are not read on the sheet).
  core/state.js: `archHome()` is the homeowner in the architect's layout; `archMoney()` now holds for the developer
  **and** the homeowner (the sheet with the money: no funders asked, answered, compared or printed, the ledger's layer E
  folded and F open, the Money part); `archBoard()` = `archCoop() || archHome()`, the everyday people whose plans are
  the homes board. `archClient()` includes the homeowner through `archMoney()`, so Issue goes to the architect.
- **The sheet** (architect.js): the same four steps as the developer's, in plain words where `archHome()`: "Where is
  your lot?" / "Is this your lot?" / "Your lot", "What your zoning allows" (Zoning, Owned or rented, Setbacks from your
  lot lines), "Your building and its homes" (an R1-1 lot gets the forms and the CMHC catalogue as the architect does),
  "A rough cost". 04 is the money's step with the view "cost": `MONEY_KEYS.cost` is the rate alone
  (`finance.hard_cost_per_m2_cad`; the land is not asked, as Kai's 5 Dec "building cost only"), `MONEY_LEAD.cost`,
  `MONEY_NOTE.cost` (a builder's rate). Status lines are `HOME_SAYS`. The intent question ("What do you want to do with
  the house?") is asked at 02 under Left to confirm, by `askTable(1)` as before. The rail's groups say the same words;
  a change of rate says "the cost" in the stale band and the change list.
- **The read**: the architect's parts; Summary opens with `plainFrontHtml` (memo/plain.js: the sentences, who to ask,
  Download the summary, Get the file for an architect) over the architect's build table and answers; a Cost part
  (`#panel-money`, `data-label="Cost"`, answer 4 "What would it cost to build?" open); Site plan; Homes and drawings
  (the homes board, no Edit blocks pill; an open item's "Edit blocks" is not linked where `archBoard()`).
  `ROLE_TABS.homeowner` is summary, money, comparison, siteplan, drawings; the area schedule and ledger are behind
  Every part. The memo index gains "In plain words" and calls the money "A rough cost". No Revit button
  (`:root[data-mode="architect"][data-role="homeowner"] #revit-btn` in app.css); the board PDF stays hidden by
  `data-plain`.
- route-stage.js's plain-words cards (`plainRole`) stay for a homeowner who opens the manager's layout by a link
  (`?mode=manager`); nothing else reaches them now.
- `tests/test_homeowner_flow.py`. Checked in the browser (port 8825, `ffm-homeowner` in `02 A2\.claude\launch.json`) on
  an R1-1 lot from an empty start: the four steps, a run with the catalogue rate, a typed rate after the run (stale
  band, Run A again, the cost and the plain sentence follow it), the homes board, no funder on any part, 375 px with
  no sideways overflow, no console errors; the developer's, architect's and cohousing sheets unchanged. The run folder
  was deleted. Not checked: the downloaded summary, the paper PDF, an R1-1 courtyard on the homes board (it shows the
  front building only, as for the cohousing group). who-house.html and the home page's homeowner figure were not
  changed.

## The architect's PDF is a pre-application package for the City (8 Dec 2026)

Kai: "For the architect view, the PDF generated should be laid out with the information showing like a
preapplication to the city", with a practice's Preliminary Project Inquiry to the City of Vancouver as the model (kept
outside the repository: it is that office's document). What a later session must know:
- **The module** `ffm/ui/preapp.js` (`preappDocument(run)`, `PREAPP_TITLE`), imported only by paper.js (lazy), never the
  other way. In the architect's layout (`state.mode === "architect"`: the architect, the developer, the cohousing group
  and the homeowner) Download PDF (`exportPdf()`, labelled "Pre-application PDF" by `setMode`) and Print
  (`paperFor(run)`) give the package; `exportPdf("memo")` / `#pdf-memo-btn` (More formats, architect's layout only) is
  the memo itself; the other layouts are unchanged. `paperFit` moved to figures/common.js for both papers.
- **The sheets**: 11 × 17 landscape, one fixed `.pg` each (so the contents give page numbers; a long table is cut into
  sheets by an estimate of its rows' lines, `chunk`). Cover (the axon in its context, the signal field), Project team |
  Letter of intent, At a glance | Contents, then four sections each opened by a divider: 1 Introduction (site data and
  build summary | permitted by zoning against proposed, from `run.guidelines`, and the three routes); 2 Site context
  (FIG 01 at print size, the existing site with the trees beside the code site plan); 3 Preliminary proposal (massing
  and rationale with the axon and Section A–A, homes and program | stacking, elevations, the figures past the schedule |
  the numbered questions for City staff, each with what the package reads until it is answered and who is asked);
  4 Appendices (floor plans, area schedule, the zoning and code clauses of layers A to D with a source column, sources |
  about this package, with the disclaimer naming the City). No money: the pro-forma stays in the memo.
- **Words follow the route** (`routeKind`, `PAST`): a figure past the schedule is a relaxation for the Director's
  discretion; "beyond the schedule, for the rezoning to set" on a rezoning or a tested district; and under a rezoning
  Council approved, "set by the rezoning" with a Rezoned mark (the guidelines table is then the zoning before it).
  `questionsOf` keeps the City's open items for staff and leaves out the funders' and the operator's.
- **Floor plans** are drawn here (`floorSvg`), to Kai's conventions: dimensions to the right and the foot on 0.3 pt
  lines, the scale bar under the plan and the north arrow at its bottom right, project north up (`projectTurn`), the
  street named on its side, block names fitted to their width (`fitWords`). Every plan in a package shares one standard
  scale (`plansLayout`: the fewest sheets at a scale no more than two steps under one plan a sheet, then the largest;
  998 E 19th Ave two a sheet at 1:300, Expo's tower two a sheet at 1:200, Glen Drive 1:250). Identical floors in a row
  are drawn once ("Levels 3 to 5"). The engine's sheets (code site plan, stacking, elevations) print at their screen
  size (`sheetAt`), never blown up. FIG 01 and the code site plan are the shared drawings, so they follow whatever
  convention those modules draw.
- Found on the way: `figures/fig3d.js` called `storeyZs` (section.js) without importing it, so every axon of a proposed
  mass threw (the cover and the massing sheet came out blank); now imported.
- `tests/test_preapp.py`. Checked by printing through headless Edge with `render_pdf`'s flags on 998 E 19th Ave as
  approved (19 sheets), Expo's 12-storey what-if (20), 375 Glen Drive as proposed (21) and the 636/648 Keefer St
  assembly draft (20): each prints exactly its sheet count, nothing clipped. Not checked: the in-page print dialog
  without a server, a multi-building R1-1 form's plans, a run with no massing.

**Redesigned the same day as spreads, with a generation flow** (Kai: "lay it out like two 11x17 pages side by side like
the precedent… a generation flow… somewhere to input office name… project overview should show current existing stats
vs proposed stats"; redesigned with an AI architect who would submit it and an AI planner who would review it, role-plays
never to be quoted or credited). This stands over the bullets above where they differ:
- **Pages.** A 17 × 11 cover, then 34 × 11 spreads of two 17 × 11 pages (`@page { size: 34in 11in }`, `@page cover`,
  `.pg.cover`, `.spread`); pages padded so the spreads pair. Feet: the left page "N Office", the right page "Project
  Preliminary Project Inquiry N". Order: cover; Project Team | Letter of Intent; Letter continued | Contents; then four
  dividers (Introduction: Site Overview | Project Overview; Site Context & Analysis: Policy Context, Site and Context,
  Existing Site and Trees, Code Site Plan; Preliminary Proposal: Massing in Context, Section and Height, Unit
  Composition, Homes Program and Stacking, Shadows, Elevations, the departures page, Questions for City Staff;
  Appendices: Floor Plans, Area Schedule, Zoning and Code Clauses, Sources, About this Package with the disclaimer).
- **Identity is the office's** (Kai's choice): the office's name, address and optional logo on the cover and the left
  feet, its colour on the cover field and dividers (`--field`, ink by luminance); First Read is one credit line with
  the disclaimer. Office and project details live only in localStorage (`office.js`: `ffm.office`,
  `ffm.preapp.<site>`, `ffm.preapp.<site>.<option>`), never in options, runs or the repository. The name panel in the
  bar (issue.js) takes the office name and address earlier in the process.
- **The flow** (`preapp-flow.js`, `preappFlow(run, {action})`, lazy with paper.js): a dialog before the PDF or Print,
  seven steps (office, submission with the enquiry kind, policy, issue and a CD-1's by-law and limits, team, the lot
  today, the letter's words and a reason per variance, questions for staff at most six, check and make). Saves as
  typed; only a missing office name or an option with no homes stops it. `paper.js` `exportPdf` and `printRun` call it;
  closing makes nothing and says so.
- **The facts** (`preappFacts(run, info)`): the route ("approved" | "rezoning" | "outright" | "relax"), the tested
  district against the zoning in force, the variances (past the district read, coverage, a tested district's FSR from
  the rule stack when the ledger has no row, the policy benchmark unless an approved CD-1's own limit is given; each
  with its one clause, `clauseFor`), drafted questions (one per variance; a district sought asks "could staff support
  it under RM-8, or would it call for a CD-1 instead?"; heritage, area plan and tree replacement offered unticked; the
  applicant's own open items, a yard clause to read, are left out).
- **The Project Overview** (`overviewTable`): Figure | Existing | Permitted (the zoning in force, or the CD-1 under an
  approved rezoning) | Sought (a tested district only) | Proposed | As read. Existing comes from the City's data and the
  flow; a cell with no figure says why ("Not known: survey", "Not provided", "Not given"), and a figure with no limit at
  all stays empty. Words follow the route (`standing`): "Exceeds: rezoning sought", "Below minimum: relaxation sought",
  "Exceeds: question for staff" against a district sought, "Set by the rezoning" under an approved CD-1; a past row is
  shaded with its question's number.
- The engine's sheets print without their own notes (`drawingOnly` cuts the view box above "What the plan checker
  reads", "N of M units placed", the elevation's notes): the package says those things in its own words.
- Checked through headless Edge on 998 E 19th Ave as approved, the Keefer RT-3 → RM-8 draft and Expo's 12-storey
  what-if (17, 17 and 18 pages, each a cover and paired spreads), and the flow in the browser pane.
- **The reviewers' second pass (same day; the same AI role-plays).** This stands over the bullets above where they differ:
  - *A CD-1 lot* (zoned CD-1, no tested district, no approved rezoning) is route "cd1" (`F.cd1Lot`): "Development permit
    enquiry under CD-1 (324)", outright "Not applicable: the CD-1 governs", "Departures from the CD-1", and no
    departures page when nothing is past a limit (the questions page opens "Departures: none as read here").
  - *An approved rezoning* with no by-law number or enactment date from the flow reads "…a rezoning to CD-1 Council
    approved on D; the CD-1 by-law's enactment to be confirmed" (`F.enacted`, `F.zoning.long`), in the route and the
    overview too; the flow warns. The by-law number comes only from the flow: the site's `cd1_bylaw_number` is the CD-1's
    own number and had printed "By-law No. 324".
  - *Uses:* `usesWanted` / `useIn` are the page's twin of `checks.uses_for`. A tested district that lists no use for the
    building is a use variance and the first question; a conditional use reads "Conditional use: the Director's approval".
  - *Questions:* two or more yard variances are one question (`yardsQuestion`, `v.ask = "yards"`); rented homes on the
    lot today (`existing.rental`, buildings not kept) add a Tenant Relocation and Protection Policy row and a ticked
    question; the trees question is ticked, heritage and area plan not; at most six ticked.
  - *Family homes* are read on the homes as drawn (`familyOnDrawn`): "Meets as drawn" or "Below the policy's minimum:
    staff to advise".
  - *Another site's words never print:* `ownOnly` / `sectionOnly` drop a citation part that names another address
    (`CIVIC`, with a lookbehind so "800-1100 Pacific" is a range) or an "N of M" count.
  - *The letter* is blocks (summary, asks, departures, route, next step, signature) on one page when its longest
    column fits about 38 lines, else two. A reason column only when some reason is given; otherwise one line says the
    reasons will be presented at the meeting. The cover carries no statistics. Site Data adds PID and legal description
    and Heritage (the flow has a heritage field and warns on a missing PID).
  - *Standing* is words set in weight and colour (the glyph discs are gone); a row past a limit is ruled at its two
    ends in amber (`tr.past`), no wash.
  - Re-checked through headless Edge on the same three runs (17, 17 and 18 pages; the letter on one page on each).
- **One sheet size, the cover too (same evening; Kai on the web site: "everything feels stretched and squished").** The
  web build has no server, so its PDF comes from the browser's print dialog (`printPaper`), and the dialog gives every
  sheet the first sheet's size: the 17 × 11 cover made every 34 × 11 spread print squeezed to half its width (Kai's
  screenshot: condensed titles, a lot drawn as a strip, an oval north arrow). The server's headless print sizes each
  sheet on its own, which is why the check through `/api/pdf` missed it. Now `@page cover` is gone and the cover is a
  spread (`.spread.cover`: `.pg.l.cv-left` the massing across the page, `.pg.r.cv-front` the field and title;
  `pages[0].art` and `.body`). The type went up a step for a whole sheet read on a screen (body 9.6pt, facts 10.4pt,
  tables 9.2pt), and the estimates that page with it moved: the letter's columns 71/67 characters and 35 lines, the
  clauses 33, the sources 58, the area schedule 21 floors. Checked: no element past a page's margin on the three
  runs (measured in the page), every sheet 34 × 11 (998 18 sheets, Keefer 17, Expo 18; Keefer's letter now two
  pages). Not checked: the print dialog itself, which a script cannot drive.
- **Kai's markups on the Keefer package (9 Dec 2026; `602 Keefer markups.pdf`, outside the repository: 602 Keefer St and
  616 Princess Ave, RT-3 tested as R3-1).** What a later session must know:
  - *Cover alone:* `pages[0]` has no `art`; the left page of the first sheet is white. *Contents on a right page:* a
    blank is pushed before it where it would fall on a left. *Dividers* are the title alone (no `dv-list`).
  - *The letter* has "What the Rezoning Changes" (`changes`, `changesHtml`), from `zoningSides`.
  - *Project Overview* (`overviewTable`): no Existing column; "Existing and permitted, <district> (in force)" holds the
    lot's figure with the zoning's ask under it (`both`). `scheduleIn` reads `site_area_min`, `site_frontage_max` /
    `site_frontage_none` and `exterior_side_yard` from the setbacks rule (RT-3 510 m², 15.3 m; R3-1 460 m², no
    minimum, added to `rules/a_zoning_district.json` in place, read from the schedules in `00 Research`). Parking from
    the rule stack's `parking_minimums` (`parkingRule`), bicycles "Set by the Parking By-law; not read here". Home
    sizes "Not checked" (Kai: BC Housing's minimum areas as the zoning's "is inaccurate"). An Exterior side yard row
    where the ledger read one.
  - *PID and legal description:* `cityLegal(site)` in `core/api.js` (preapp-flow.js may not `fetch`): the site's
    `site_id`s (the parcel's, an assembly's lots) → `property-parcel-polygons` `tax_coord` → `property-tax-report` by
    `land_coordinate`, latest year, LAND titles as "PID …: Lot, Block, District Lot, …, Plan …", a strata plan as one
    line. It asks only for `LEGAL_FIELDS` (never an assessed value; a test keeps the money fields out). The flow looks it
    up on open when the field is blank, keeps `legal_from {source: "city", year, text}`, and the Site Overview says "(the
    City's property tax report, <year>)" while the text is unchanged. Checked on 602 Keefer + 616 Princess: both PIDs.
  - *Policy Context:* `asksOf` drops SSMUH under a rezoning or an approved one (it sets what the zoning in force must
    allow and asks nothing of a rezoning; printed as a "Without the rezoning…" sentence) and the below-market rental
    policy unless the FSR row's finding names below-market homes (Kai chose: leave it out at 1.6).
  - *Site plan in context:* `figPlan(m, ctx, fs, {aspect, paper, sidewalks})` (plan.js; FIG 01 passes no options and
    is unchanged): the frame grown to the box's aspect and clipped (the "two tones" were context drawn past the
    viewBox), a white ground, sidewalks offset from walked roads' centre lines at `rowHalf(w) - 0.9` (`SIDEWALK_M` 1.8,
    assumed, said so). `mPlan` leaves out the outright mass; the lot as it stands is not drawn. Every drawing's caption
    has a legend (`keyOf`, `KEY_SWATCH`, class `lgd`: `.key` is the floor plans' own, absolutely placed, and a legend
    that took it sat over the scale bar).
  - *Massing in Context:* the Form beside "Against the Rezoning" (`formCmp`: proposed | sought | in force). Under a
    tested district the grey mass and the line drawn are that district's: `greyName`, `limitName`, and `greyLabel`
    rewrites the drawings' own "outright" labels (axon, section, program axon, elevations) in the package only.
  - *Also:* the program lists the homes the plans place (`placedProgram`) with a Floor by Floor list; a corner is never
    "an interior lot" (`cornerNames` mirrors `checks.corner_streets`, names compared by `sameStreet`); the City's
    licence line is a sentence of its own (`creditOf`). The variance yards drawn red on the code site plan are the
    Architect view session's (3cb2a52). Checked on Keefer (17 sheets), 998 (18) and Expo (18): no element past a page.

## The stair outside, between two buildings (8 Dec 2026)

Kai: "for cohousing, look at the precedent floorplan i put in allow the single exit stair be placed in between the
buildings". The precedent is Capitol Hill Urban Cohousing (Schemata Workshop, Seattle, 2014), its floor 3 marketing plan
in `02 A2\00 Research\14_1027-1007_CHUC-Floor-3-Marketing-Plan.pdf` (outside the repository): two wings either side of an
open courtyard, one stair and the elevator in the gap at the back, an open walkway along each wing to its homes. What a
later session must know:
- **The reading.** One exit stair outside is read under the Vancouver Building By-law's external single egress stair:
  Council approved it on 10 Dec 2025 for buildings up to six storeys, enactment expected 20 Jan 2026. The source is the
  City's news release (`stair_between.SOURCE`, `verified: False`); the by-law's conditions were not read, so a floor
  served by the stair outside is **conditional, never pass**, and says to confirm with the code consultant. It is not a
  rule-file entry (that would move every run's fingerprint): its figures are declared assumptions
  (`stair_between.ASSUMPTIONS`, added to a plan's `assumptions` only where it has the stair outside).
- **The engine** (`ffm/stair_between.py`, listed in `pages.ENGINE_FILES`): `arrange(L, at="lane", gx=None)` lays a strip
  GAP_M (5 m) wide across the plate from the street to the back, by default at the middle: the stairs and lifts inside
  go, the halls are cut where the strip crosses them (`cut_hall`: each building keeps its part, which meets its
  walkway), cut-outs in the strip go (step-backs stay), and what stood in the strip is set aside (a home over several
  floors from all of them). In the strip on every floor: the stair (a core with `stairs: "exterior"`) at the back, an
  open walkway (corridor `open: true`, 1.5 m) along each building's face and the courtyard (a void named "Courtyard")
  between them, either side of the stair. `fits(plate, lifts)` refuses over six storeys, a plate under 13 m wide (5 m
  and 4 m of home either side) or too shallow, with the reason. The stair is 5.5 m long, or with the lifts the building
  needs (`lifts_for` → `layout.lifts_needed`) a core bay (7 m) and 2.6 m a lift past the first, so `layout.lift_room`
  reads them and the operator's elevators pass; `lift` on the core is true for one lift, a number for more.
  `stair_y` keeps the stair on the plate, on the half metre, and takes it to an end when it comes within 2 m of one.
- **The exits.** `layout.egress()` is now `stair_between.read(_egress_read(...))`: `_egress_read` is the old body, and a
  plan with no stair outside reads exactly as before. For a floor whose only stair is outside, at six storeys or under,
  `read` drops the 3.4.2.1 (two exits) and 3.3.1.9 (dead end) notes, sets one exit required, keeps the travel distance
  (a 3.4.2.5 failure still fails), and notes the by-law, homes that reach the walkway along a hall inside (whether its
  conditions allow that is to confirm; the precedent has every door on the walkway), and homes that reach neither
  (`reached`: the stair, the walkways and the halls that meet them). Over six storeys the floors still need two exits.
  `egress["exterior_stair"]` {served, storeys, storeys_max, source}. `place_zones` labels the stair "Stair and 2 lifts,
  outside" and the walkways "Open walkway"; `zones_of` keeps `lift` and `open`; the `core_centre` adjacency passes with
  a sentence on the stair outside.
- **The homes board** (`ffm/ui/homes-board.js`, cohousing only: `archCoop()` and not ground-oriented): "The stair" over
  the floors, "Inside, with the hall" | "Outside, between two buildings", with a line on the precedent and the by-law,
  or the reason it cannot (`outWhy`: several buildings on the lot, over six storeys, too narrow or shallow). `toBetween`
  is `arrange`'s twin with the same figures (a test keeps them equal); what stood in the courtyard goes to the tray.
  The stair is dragged along the courtyard (`moveStair`, on every floor; the walkways and the courtyard are rebuilt
  round it), or moved with Up/Down (Shift 2 m; a step off an end goes past the 2 m snap); Left, Right, R and Delete say
  it stays in the courtyard. The say line counts homes on the floor that reach no walkway or hall (`offRoute`). "Inside"
  puts back the plans as they were before the switch (`B.inside`), else clears `option.layout.zones` and runs again. A
  run whose plans hold a stair outside opens in that mode (`stripOf`). `KEEP` carries `lift` and `open` into the option.
  app.css `.hb-stair`, `.hb-out`, `.hb-b.out`, `.hb-b.court`.
- `tests/test_stair_between.py` (15). Checked in the browser on 998 E 19th Ave funder-ready as the cohousing group (on
  another session's server, so the page was today's and the Python was not): the stair with 2 lifts at the back of
  every floor, 5 blocks to the tray (the engine's `arrange` on the same committed plan sets the same 5 aside), no
  overlaps, keys and a pointer drag move it on every floor, "Inside" restores all five floors and the tray, no console
  errors; the homeowner's board has no stair choice. In the engine on a fresh solve: egress conditional on every floor
  (travel 28.4 m of 45), the round trip through the option gives the same exits. **Not done:** "Use these plans" was
  not run against the new engine in a browser (it needs a server started after these edits); the R1-1 side-by-side form
  and a lot with several buildings (`L.buildings`) have no stair between them (the courtyard form has one, below); the
  engine's adjacency rules still speak of "one core bay at the centre"; the sheets and the Revit script draw the stair
  outside as a core.
- **The R1-1 courtyard form** (same day, later; Kai: "add the stair between buildings to the R1-1 courtyard form as an
  option as well"). A third way to reach the upper homes, `r11.ACCESS` "between" ("One exit stair between the buildings,
  in the courtyard"), listed in `choices.access` for the courtyard form only. `r11.between_stair(blds)` sizes it in the
  exterior stair's own figures (`EXTERIOR_STAIR`: two 1.2 m flights side by side, 2.4 m across the courtyard;
  `stair_length` of the taller floor-to-floor along the faces, 5.37 m at 4.25 m; 1.2 m walkways) and refuses a
  courtyard under 4.8 m or buildings facing each other across less than the stair's length. `configure` keeps no core in
  either building, writes `option.between` {figures, `levels` {front, rear}: the floors homes are entered on above
  grade, `_upper_entries`} and two notes (the by-law reading, 3.1.2.11(c) for the City, floors meeting the stair at one
  level, walkways not counted as floor area); asked on another form it falls back to "exterior" with a note.
  `limits.r11_design` passes the figures as `option.massing.between`; `layout._solve_buildings` hands both buildings'
  layouts to `stair_between.courtyard(each, spec)`: `courtyard_plan` stands the stair against the walkway of the building
  entered higher up (the front), centred on the width they face each other across, walkways on each courtyard face on
  the entry floors, and a bridge (the landing's width) from the stair's landing end to the far walkway where the stair
  stands back from it. The FSR trim shortens the front building, so the courtyard drawn is often wider than 6.1 m:
  14.73 m and a 9.93 m bridge on the 15.24 × 38.1 m test lot. `L["between"]` (on both layouts) {drawn, why, against,
  stair, walks, bridges}; the upper floors' exits read conditional (`COURT_NOTE`, the farthest door's walk to the
  landing), the summary names 3.1.2.11(c), `exterior_stair.courtyard`. `svg_plans_together` draws the stair with its
  treads, the walkways and bridge dashed and named, and the foot line says it. **Found and fixed with it:**
  `_ground_egress` counted only homes over several floors, so every R1-1 form's stacked flats read "no home is placed on
  the plates"; a one-floor flat is now a home with its own door, and `access` (from `option.r11.access`) names the stair
  its upper flats use (an exterior stair and walkway, or the core's). Planner: the select offers it on the courtyard form
  only, `between_offered` counts the lots it fits, `r11Words` says it. `tests/test_r11_between.py` (12). Checked: the
  plan sheet rendered by headless Edge; the page's own `r11.js` given the new engine's read in the browser shows the three
  choices with this one selected. **Not done:** no server could be started (five other chats' servers), so the whole
  step was not run against the new engine in a browser; the code site plan, the axonometric and the Revit script do not
  draw the stair; the block editor shows each building without it.

## Kai's second review of the architect's view (8 Dec 2026)

Kai, on an RT-3 assembly tested at R1-1 (addresses out of the repository): "in architects view this initial setback is
definitely drawn incorrectly", with a list for each part. What a later session must know:
- **The setbacks.** FIG 01's dimension chains measured the lot's bounding box (a parcel a fraction of a degree off square
  read 15.52 against 15.3 m, a side yard 1.6 against 1.5). `plan.js` `midSpans` / `yardWordsOnPage` now print each side's
  yard and the lot's width and depth across the ring at its middle. `limits._clause_for` reads a pair of clauses
  ("s.3.1.2.7 and 3.1.2.17 (rear yard …"); before, the yard took the section's first clause (RT-3's rear yard was cited
  as s.3.1.2.4; RM-3, RM-3A, RM-4, RM-5, RM-8, RT-4, RT-5 and M-1 the same). RT-3's front yard, the neighbours' average at
  most 3.7 m, is the schedule's row with that note, never "no setback here" (`limits.sheet`, `architect.js` `yardNote`).
  Still open: the drawn depth is the parcel's (37.0 m) where the site line gives the equivalent rectangle's (37.3 m).
- **The plan.** The section line is drawn outside the lot only, as two segments. An assembly's old lot lines are no longer
  drawn (Kai: "hide the old property lines"; `lot.lots` stays in the massing and the package). Zoom on the plan and the
  section (`figures/common.js` `wireZoom`, `zoomApply`, `zoomBy`, `ZOOM_MIN`/`ZOOM_MAX`): a CSS transform kept per view in
  `A.zoom`, the wheel about the pointer, a drag pans, a double click fits, − 100% + in the bar (`architect.js` `zoomStep`).
- **The Summary.** The Status column takes This build's shade (`.ar-st`). Folds (`details.ar-fold`, `foldHtml`, open
  state kept across redraws in `FOLD`): an R1-1 form's buildings floor by floor, and its checks (open while one is not
  met), under a one-line précis; answer 2's heights and rules under "Why: …" (`foldAllowed`). The area schedule's lead
  says an R1-1 form sizes each home by its own floor-area bands (Kai: BC Housing's minimum "does not apply").
- **Who resolves what, in colour.** `--who-*` tokens, day and both night selectors, hues kept off the six status colours,
  on the lanes and the open items' Who cell (`memo/lanes.js` `whoKey`, `whoChip`); the name always beside its dot.
- **The block editor on a form of several buildings** (Kai: "show the front and rear building together. not separated
  when editing. Also show proposed stair access where applies"). One building is in hand; the others stand on the same
  canvas in half tone (`othersHere`, `otherSvg`), each named on its side away from the courtyard, and a press or Enter
  takes one in hand on the floor in view (`switchBuilding` keeps the level where that building has it; a building with no
  floor there is a dashed outline). The view takes in every plate and is held to about the canvas's width in height
  (`viewOf(..., more)`). The courtyard's exit stair, walkways and bridge (`layout.between`, `stair_between.courtyard`) are
  drawn on the floors they serve (`courtyardSvg`), never edited, with a line under the plan. `zonesFromLayout` keeps
  `stairs: "exterior"`, `lift` and `open` (it kept only scissor and none, so Apply wrote an outside stair back as a core);
  those blocks read "Exterior stair" and "Open walkway". The foot line packs into as many lines as the width needs.
- **The layout stamp** (Kai: "user would be architect"): in the Architect layout it reads "First layout from the rules ·
  yours to check and edit", and nothing once placed by hand; the other layouts keep "not yet checked by the architect"
  (CSS on `data-mode`, so a switch needs no redraw).
- Not here: outright under a tested district ("Not outright", another session's engine change); the floor picker's plans,
  the code site plan and the axonometric do not draw the courtyard stair. `tests/test_architect_view_dec8.py` (14).

## An R1-1 form's use, This build, and a PDF after a deploy (8 Dec 2026)

Kai, testing two lots on E Pender St as a cohousing planner: "it is listed as an apartment building for this build which
is inaccurate. Multiple Dwelling. Also add hierarchy by distinguishing 'This Build'. Bug is I can not export a pdf."
- **Use.** `checks.uses_for` reads an option with an R1-1 form (`option.r11`) as "a multiplex of N homes", tried under
  Multiple Dwelling then Multiplex (never Apartment). `package.guidelines`' Use row shows the use the schedule reads
  the build under, named as its limit column names it ("Multiple Dwelling"; the check's pick, outright first), and the
  building in words as `building` (the cell's title). The finding says "a multiplex of 6 homes here is not allowed".
- **This build** (`memo/architect-read.js`, `.ar-this` in app.css): the column has a two-line head like the zoning's (the
  option's short name under it: "A · Courtyard", a long name to its first clause), an ink rule at its left, a faint
  wash and 15px semibold figures; the zoning's figures a shade lighter.
- **PDF on the web build.** The page said "The requested module './figures/common.js' does not provide an export named
  'paperFit'": `paperFit` moved into common.js in a54b5f6, and a tab opened before that deploy fetched the new
  `paper.js` (Pages serves a file's current contents whatever its `?v=`) against the old common.js it held. The live
  site was consistent. `core/lazy.js` now fetches the three lazy parts once the web build is idle (`prefetchLazy`,
  called from main.js on `STATIC`), so a later deploy cannot mix versions in an open tab, and a part that still fails
  says so in words (`stale`, `STALE_WORDS`) instead of the browser's. Not done: content-named module files (a hash
  in the file name, not the query) would make a mix impossible even for a tab whose app.html came from the cache.
- `tests/test_build_use_and_stale_parts.py`.

## Rowhouses in the R1-1 multiplex (8 Dec 2026)

Kai, on a three-lot R1-1 corner assembly fronted on its long side (37 × 15.2 m; addresses out of the repository), with
the CMHC rowhouses all failing on depth: "rowhouses should work?" The catalogue rowhouse is 12.8 m deep in a 9.1 m
envelope there, and placed as drawn, never turned, so it still fails. The by-law form now offers rows of its own:
- **`r11.HOMES_AS`**: "any" (Lotwise's pick, unchanged) or "rows". `r11.read(..., {"homes_as": "rows"})` holds every
  building to townhouses one deep (`candidates(..., rows=True)`), each home its own door at grade and running from the
  ground to the roof. A row is one building, so the 17.4 m maximum width [3.1.2.10] keeps it to three homes at the
  4.5 m least; a longer front takes two rows in the side-by-side form. A ground-floor shop or day care and a shared
  stair are set aside with a note (`ROWS_NOTE`); `choices.homes_as` gives each choice's `most` homes, and with rows
  the shared stairs are not offered. `option.r11.homes_as` is written only for rows (`limits.r11_design`), and the
  page's `adopt` reads it back.
- **The page** (`r11.js` `r11Body`): "Homes laid out as" chips, The tool's pick | Rowhouses, each "up to N", under the
  form; with rows the ground floor and stair questions are not asked.
- **Narrowed for FSR** (the same evening; Kai: "narrow them"). `effective` trims depth first, never under
  `MIN_UNIT_DEPTH_M` 6.5 m (Lotwise's), and where every storey full is still over FSR 1.00 it now narrows the front-row
  buildings by one ratio, each against its own side yard (B, side 2, against the right one), never under
  `MIN_BUILDING_WIDTH_M`; a block carries `narrowed_from_m`, the side-by-side gap grows (`effective` returns `gaps`,
  `configure` and `stats` read them) and a note says each cut. This applies to every layout, not rows alone: before,
  such an option failed the floor area check. Step 3 says "depth cut from … and width cut from … to keep FSR 1.00"
  (`cutWords` in r11.js).
- On the assembly (and the invented lot in `tests/test_r11_rows.py`): one building is a row of three, 5.8 × 9.1 m over
  three storeys, FSR 0.84; two rows side by side are six two-bedroom rowhouses of 4.8 × 6.5 m over three storeys (about
  94 m² each), the buildings 14.5 m wide with 5.6 m between them, FSR 1.00. Both pass. The row of six in one 34.6 m
  building, first offered in chat, breaks 3.1.2.10 and is not made.
- Not changed: `cmhc_catalogue` still checks no 17.4 m width cap (Lotwise's own gap), so its rowhouse x4 to x6 can read as
  fitting on a long, deep front; the planner's R1-1 test has no rowhouse choice (`area.R11_PLANNER_ASKS`).

## The shared spaces have a place (8 Dec 2026; fix 1 of the cohousing walk-through)

`docs/user-tests-2026-12-08/` (six cohousing households and a Schemata Workshop architect, AI role-plays: never quote or
credit them) ranked first that a group's shared spaces never fit an R1-1 form and were listed twice, while the form's own
ground-floor "common room" was a separate cell counted as a dwelling ("1 x common room"). Kai chose to fix it first. Now
the form's shared rooms are the one place for the group's list:
- **`r11`**: `opts.common` (1 to `COMMON_MAX` 3, default 1) is how many of the first building's ground cells the
  collective space takes (`_ground_cells`, keys C, or C1, C2…); with rowhouses each is a whole row from the ground to the
  roof, a "Common house" (the collective space is no longer set aside with rows; a shop or day care still is,
  `_first_cells`). `candidates(b, reserve_ground: int, …)` reserves that many cells. A shared cell carries `area_est_m2`
  and `levels`; `_unit_mix` lists dwellings only and `stats` has a "Not dwellings" row (`_cells_line`); the option's name
  says "a common room at ground" / "2 common rooms at ground" / "a common house" (`_cells_words`), its key ends `_c<n>`
  past one, `option.common` is the count and a note says the floor ("Shared, not homes: …"). `choices.common` (with the
  collective space only) gives each count's `most` homes and `room_m2`, one floor of one room (`_common_choices`).
- **`limits`**: `R11_ASKS` has "common"; `option.r11.common` is written past one. `r11_cells` makes a shared cell an
  `amenity` block with `kind: "common"` (a shop or day care stays `non_residential`).
- **`cohousing`**: `rooms_of(building)` / `rooms(option)` (the form's shared rooms floor by floor, from the cells; None
  for an option that is no R1-1 form), `place(spaces, rooms)` (first fit in the list's order, 1 m² of grace;
  {rooms with `holds` and `free_m2`, placed, left}). `guide` and `read` return `rooms` and mark each new-building space
  with `room` (words) or `no_room`; `guide` offers no preset mixes for a form (the form lays out its own).
- **`layout`**: `building_option` drops `layout.extra_programs` from every building but the first (each building took a
  copy, so each space was short once a building) and, on the first building's form plan, `shared_rooms` cuts each shared
  room along its longer side into one `other` block a space (by label, so `place_zones` counts it against the program)
  and leaves the rest an amenity named `SPARE_SHARED` ("Shared, not yet given a use"). `form_zones` keeps `key` and
  `kind`. A space larger than a whole room is short with `larger_than_room_m2`.
- **The open item**: `memo.shared_spaces_item` / answers.js `sharedSpacesItem` (twins): "Shared spaces with no room",
  each space once with its area and, where it applies, "larger than a whole shared room (31 m²)". The homes' row
  ("Homes that do not fit the plates") no longer lists them.
- **The page**: step 03's R1-1 controls (`r11.js` `sharedRooms`) show "Shared rooms" or "Common houses" chips 1 to 3,
  each with its homes, under the ground floor (with rows the ground question is back, Homes only | A common house). The
  households list (`cohousing.js`, `cohousingBlock(o, renderAgain, withControls)`) has a Room column and a line under it
  (`roomsLine`): every space has a room, or what has none and why, with a `data-r11-set` button ("Give them the ground
  floor", "Make it 2 shared rooms") that `wireR11` applies. The households group shows after a run on an R1-1 lot too;
  `adopt` reads `common` back.
- On the invented corner lot (`tests/test_shared_rooms.py`, 37 × 15.3 m, side by side): one common room of 94 m² holds
  the usual list for six households (86 m²) with 6 homes; with rowhouses a common house leaves 5 homes but each floor is
  31 m², so the 40 m² common room has no room in it however many houses are added (the line says so).
- **Checked in the browser** the same evening, as a cohousing planner on a public 10 × 37.3 m R1-1 inside lot (the run
  folder deleted after): the usual list, "Give them the ground floor", the chips, "Make it 2 shared rooms", a run, the
  open item and the homes board (the shared room drawn cut into Common 40 m², Guest room 16 m² and a 6 m² spare strip;
  the two left over under "Not on a floor yet"). It found three things, fixed then:
  - The Room column pushed Remove out of the sheet's narrow column: the room is now a line under the space's name
    (`.coh-room`, app.css).
  - The form's sentence counted a shared cell as a flat ("2 ground-floor flats" over a common room and one flat):
    `_layout_text(c, b, ground_cells)` names it ("1 ground-floor flat and a common room of …", "2 townhouses and a common
    house of …"); a shop or day care had been miscounted the same way.
  - Two rooms there left four 62 m² one-bedrooms, "0 of 4" family units, and the chip offered "4 homes". With shared
    rooms and no count asked, `configure` now picks the most homes that meet the family-unit minimum
    (`_most_meeting_family`, a note "The tool's pick is 2 homes, not 4: …") and `choices.common[].most` is that pick, so
    more rooms can show more or fewer homes (the chips' note no longer says fewer). A count asked by hand stands.
  `tests/test_shared_rooms.py` `ANarrowLot`; 18 tests.

## The rest of the cohousing walk-through's list (8 Dec 2026; fixes 2 to 8)

Kai: "fix the remaining on the list". `docs/user-tests-2026-12-08/README.md`, "What was fixed", has the table; fix 6 came
with fix 1. `tests/test_cohousing_fixes.py`.
- **The homes board draws every building (fix 2, `homes-board.js`).** `load` makes `B.list` from `[L, ...L.others]` (each
  {key, name, index, own (the form's `buildings[].units_total`), plate, floors, tray, …}); `PER` names the fields `keep()`
  and `show(i)` swap between `B.list[bi]` and `B`; `B.many` draws the picker (`.hb-bldgs`, `data-hb-bldg`). `useThem`
  writes an edited first building as `layout.zones` and another as `layout.by_building[key].zones` (what
  `layout.building_option` reads), only the buildings changed. `spanOf(z)` (a zone's `levels` is [first, last]),
  `homeM2`, label sizing (`fit`), `fixedWords()` (no "stairs, lift and hall" over rowhouses), `LEAD`.
- **Rowhouse widths under a hand mix (fix 3, `r11.py`).** `_least_m2(blk)` = `MIN_UNIT_WIDTH_M` × the block's depth;
  `_spread(room, weights, least)` shares a floor out by weight with none under the least (equal when it cannot);
  `_home_floors` gives each home `least`, `_assign` loads a floor by at least it, `_size_homes` spreads with it. A home had
  been drawn 2.65 m wide. `r11.js` `homeWidth(b, key)`: the homes line says each home's width.
- **A co-op's legal form (fix 4).** `option.legal_form` ∈ `cohousing.LEGAL_FORMS` (co_op_non_equity, co_op_equity,
  strata), never a tenure (`option.tenure` is read in about 40 places). `LEGAL_FORM_WORDS` / `LEGAL_FORM_SHORT`, twins in
  `fields.js` (`LEGAL_FORMS` with "Not decided yet", `LEGAL_FORM_SHORT`, a `legal_form` field in the Tenure group,
  `tenureWords(o)` for the title block's Tenure cell) and `memo/front.js` (the front sheet's housed words "homes in a
  housing co-operative, non-equity"; `memo.front_sheet` is the twin). At 02, for `archCoop()`, the "other" pick reads "A
  co-op or a strata (any other tenure)" (`tenureWord`) and `coopFormHtml` puts `#arch-legal-form` under the picks; the
  choice is `coop-sheet.js` `C.form` (`coopForm`, `setCoopForm`, written by `coopWrite`, read by `coopAdopt`, in
  `coopSnap`). `engine.summarise`'s `coverage.cohousing_tenure` names a stated form ("The group builds as …"), says the
  schedule's count is the tenure's, and for a non-equity co-op on "other" asks the City whether it counts as rental tenure.
- **The cost by home and the month (fix 4).** `cohousing.drawn_homes(layout)` (each home's floor summed over the floors it
  spans, by its `home` id, across `others`), `household_split(option, layout, total, gfa, rate_pct)` → {households, basis
  "drawn" | "program" | None, homes [{key, label, count, home_m2, carries_m2, cost_cad, down_cad, monthly_cad,
  income_cad}], terms}: each home carries its own floor and an equal share of the rest. `monthly_payment` compounds
  half-yearly (`i = (1 + r/200)^(1/6) − 1`); `month_terms` reads `finance.household_down_payment_pct`,
  `household_rate_pct`, `household_amortization_years` (`*_own` flags; blanks `HOUSEHOLD_DOWN_PCT` 20, the f.mortgage
  rate through `mortgage_rate(ledger)`, `HOUSEHOLD_YEARS` 25); `INCOME_SHARE` 0.30. `cohousing.read` returns
  `split_basis` and `month`; `proforma._priced`'s household view adds `basis`, `by_home`, `terms` to `out["household"]`
  and the range to its sentence; `proforma.markdown` prints each kind's share and month. The page: `answers.js`
  `householdTable` (`.hh-split`) and `moneyPhrase`'s range, `front.js` / `memo.py` `household_range` and
  `monthly_range` in `viewAmount` / `view_amount`, the group's card's "A month" column (`cohousing.js` `perMonth`, to
  $10), and the three month inputs under "A household's month" at 04 (`coop-sheet.js` `MONEY`).
- **The hand mix kept (fix 5, `r11.js`).** `fresh(a)` deletes the count but keeps a typed mix (`a.mix.b1` set); the engine
  lays it out again and cuts it with `mix.asked` where the form cannot hold it. `cutLine(mix, ask, n)` says the cut (or a
  count above what the buildings lay out) in the homes' live region; `drawnHtml` takes `ask`.
- **The group addressed (fix 7).** `engine.for_the_group(action)`, applied in `summarise` when `option.cohousing` is
  True after `hire_for`: "Manager", "Developer", "Development manager", "Owner", "Proponent", "The group" at the start
  become "Group" ("Manager and architect" → "Group and architect"), an unaddressed action is the group's, and "the
  manager" inside reads "the group" ("the developer" stays: a partner the group may hire). `memo/lanes.js` `WHO` and
  `LANES` have "Group" ("The group", in the manager's colour: `[data-who="group"]` in app.css).
- **The first lot stays chosen (fix 8, `site-map.js`).** `pickFollow(center, site)` makes the looked-up lot the first
  chosen (`lotOfSite`, none for an assembly); `choose(l)` while a found parcel is shown adds the lot to it, sets
  `guide.lookup` to null and calls `renderGuide()`, so the sheet shows "2 lots · Read these 2 lots as one site", with a
  status line and the focus on that button.
- Checked in the browser as a cohousing planner on two adjoining R1-1 inside lots (private addresses, kept out; run
  folders deleted). The check found two more things, fixed then: the co-op check's "The group:" came out "Group: The
  group: …", and the card rounded the month to the thousand. Not done: tax, insurance and running costs in the month; the
  legal forms compared; equal homes drawn give equal shares.

## An architect's scheme sent to the city planner (8 Dec 2026)

Kai: "allow architects to send files for testing to the city planner"; Kai's choices: **stand it on the map** (the masses
among the neighbours, read against the zoning) and **a file, and an inbox** (a file to send any way, plus the inbox on
the local server).
- **Engine.** `boundary.lot_to_lonlat(site, orientation)` is the inverse of the lot frame: the context frame where the
  site has one (a drawn boundary too), else the parcel turned to its frontage; a turned lot's `lot.orientation` is undone
  first. On 375 Glen Drive (turned 91°) the lot lands on the City's parcel within centimetres. `package.geo(site, massing)`
  is the package's new `geo` key: `lot_lonlat`, the masses other than the outright one with `footprint_lonlat` (and
  `tiers`), and `frame` {origin, x, y at `step_m` 100 m along each axis, `box_m`}; the 100 m step matters, as 1 m points
  rounded to 7 decimals put a 75 m lot 0.4 m off. `area.read(..., scheme=…)` → `_scheme_read`: the masses in the area's
  metres, the lots under the scheme's lot, the lot read as one site for the scheme's own tenure (`scheme.tenure`, else the
  planner's), and per schedule (in force, and the tested district where one is) rows for Height, Storeys, FSR (pass, the
  Director's discretion as conditional, fail; `_scheme_limits`, `_against`), Yards (the footprint against the yards set off
  the lot's own front by `_yards_framed`, naming which yard and by how much; placeholder yards make a pass uncertain) and
  Homes (info). The result is `scheme` in the read; `server.do_area_read` and the Pyodide shim pass it.
- **Server.** `ROLES` gains "planner". `POST /api/runs/<site>/<folder>/scheme` (`send_scheme`) keeps the package as
  `scheme.json` in the run folder and adds an issue note to the planner; `GET` the same path (`load_scheme`) returns it;
  `list_issues` marks those notes `scheme: true`.
- **Architect.** "Send to the city planner" (`#to-planner-btn` in the export actions, architect layout only;
  `handoff.js` `sendToPlanner`) builds the package with `made.to` "planner", downloads `<site>-<rev>.for-planner.json`, and
  on the local server posts it to the inbox. A site with no parcel and no context frame is refused with the reason.
- **Planner** (`planner.js`): `schemeOf(pkg)`, `openScheme`, `openFromInbox`, `chooseSchemeLots`. The sheet has "Schemes
  from architects" (the inbox, from the issue notes, and "Open a scheme file…") under the steps; with a scheme open, "A
  scheme from an architect" heads the sheet: who sent it, its figures, a table per schedule, "Take it off the map". The
  map draws the footprints in violet (`--c-scheme`), the axonometric the masses as solids (`.ax-scheme`), the scheme's
  lot's buildings ghosted, its framed yards in place of the area's. The planner's issue chip offers a scheme to the
  planner role (`issue.js`, the `ffm:open-scheme` event planner.js listens for).
- Checked in the browser on a fresh 998 E 19th Ave run (deleted after): sent from the architect's memo, shown in the
  planner's chip and inbox, stood on the map; against RM-1 it fails height and FSR, inside the (placeholder) yards;
  against RM-4 for social housing FSR 2.95 is within 3.0, 22.3 m is past the 19.9 m the Director may allow, and it stands
  2.4 m into the 6.1 m front yard. `tests/test_generalist.py` `SchemeToThePlanner`.
- Not done: the scheme is read against the schedule's limits and yards only (not uses, frontage, fire or the architect's
  own checks); a corner lot's exterior side yard is read as a side yard; nothing goes back from the planner to the
  architect yet.

## The planner's walk and its fixes (8 Dec 2026)

`docs/user-tests-2026-12-08/planner.md` is an AI role-play: never quote or credit it. Its two "Fixed" sections list
what changed.
- **The top four** (evening). Placeholder yards make no fail; only a schedule's own yard does. A district chosen that is
  the zoning in force on every lot reads as what the lots allow today (`inForceTest`, `todaySay`, `testTail` in
  planner.js). What stands today counts a storey for each whole 3 m of wall height (`area._storeys_in`, the average
  height under a pitched roof; `totals.existing.how` says so). The planner's page has its own walkthrough
  (`PLANNER_TOUR`).
- **The rest, and three wishes** (later; Kai: "fix the remaining issues and add" PDF/spreadsheet, levies, block or corridor):
  - **Zoning on the map.** `DISTRICT_FAMILIES`, `familyOf`, `districtWords`, `zoneLabel` and `zonesInView` label the
    districts and key them in the caption (`.pl-zkeys`). The district select is grouped by family. The home page's
    address chooses its lot (`goTo` sets `V.pending`).
  - **Setbacks.** `yardsHtml` gives a line per district, marked tested or in force. A narrow side yard gives its clause
    from `side_yard_narrow`. A supplied yard quotes the schedule's `*_yard_note`. `siteSizeHtml` says whether the
    tested district sets its density by site size (`fsr_table`, `narrow_site`).
  - **Height and storeys.** `area._totals` returns `height_m`, `height_low_m`, `storeys` and `storeys_low`, and
    `change` carries `height_m` and `storeys`. `FIG_ROWS` rows take `(v, T)` and print a range (`spanOf`).
  - **Levies.** `ffm/levies.py` (standard library, outside the rule stack, so no fingerprint moved) gives
    `estimate(props, tenure, on)` → `R.levies`, drawn by `levyHtml`. It covers the DCL and, from 30 Sep 2026, the ACC,
    by FSR band. The rates are from secondary summaries (`VERIFIED = False`). `pages.py` ships the module.
  - **Block or corridor.** `V.draw`, `V.area` and `V.lotByLot` hold the state. The functions are `startDraw`,
    `finishDraw`, `chooseArea` and `areaShape`. The area is read in 200 m circles on a 260 m grid (at most 16), and the
    lots are capped at 300. `readSelection` sends `assemble: !V.lotByLot`. Lots outside `V.read` are drawn from
    `V.result.lots`. Past `LABELS_EACH_MAX` (6) lots, the axonometric labels each kind of envelope once and drops the
    yard figures.
  - **Kept scenarios and links.** A kept scenario stores `area` and `lot_by_lot`. A link carries
    `area=block~lat,lon~…` or `corridor40~…` (`areaParam`, `areaOfParam`) or `each=1`. main.js opens a planner link
    on `lots` or `area`. `sameScenario` stops a second keep of the same scenario.
  - **Exports.** `xlsx.js` (`workbookBytes`, `downloadWorkbook`) is a stored-zip OOXML writer. `comparisonSheets` and
    `viewSheets` are in planner-scenarios.js. The kept comparison downloads as .xlsx (Markdown is under `#pl-report-md`).
    `pdfView` posts `pdfDocument()` (the page's own CSS inlined, letter landscape) to `/api/pdf`, else it prints. The
    PDF was checked at one page for 15 lots, using a server started from a shell. `frameOn` frames height at 1.6×.
  - `tests/test_planner_second_pass.py`.
  - **Not done.** Uses, frontage and fire in the scheme panel. The corner street-side yard. A reply to the architect.
    The sent scheme's framing was not checked in the browser.

## One floor area on every screen and in the package (8 Dec 2026; fix 1 of the four architects' panel)

`docs/user-tests-2026-12-08/architects.md` (four AI role-plays: a midrise rezoning, a high-rise rezoning, an R1-1
multiplex, a laneway home; never quote or credit them) found one scheme's floor area read four ways: the title block
said the option's figure, the drawing another, the area schedule a third, the package's Meets column the ledger's.
Kai: "Yes, fix 1". What a later session must know:
- **The proposed mass's `gfa_m2` is the floor area drawn.** A stepped mass sums its tiers (`plates_m2` keeps plate ×
  storeys); a tower adds podium and tower. New keys on the proposed mass: `kept_floor_m2` (a kept house),
  `gfa_asked_m2` (only where drawn and asked differ by more than max(1 m², 0.5%)), `gfa_from` ("option.massing.gfa_m2"
  where a design states its gross area), and `coverage_m2` for a form of several buildings (every footprint). A single
  mass has no `coverage_m2` (its outline is its coverage), so the committed massing.json files keep their keys.
- **The tower plate** has one source, `checks.tower_plate_of(option)`, read by `massing.build` and `tower_guidelines`.
  It takes a stated `tower_plate_m2` (at least `TOWER_PLATE_MIN_M2`, 250 m²). Otherwise it takes the floor area over the
  storeys, at least 250 m², unless a podium is given and the floor area covers the 650 m² placeholder on every storey;
  then, and with nothing to go on, it is the placeholder. `basis` "given" | "floor area" | "placeholder" is recorded
  as `tower.plate_basis` and `values.tower_plate_basis`. 375 Glen Drive's tower (15 storeys, 14,727 m², no plate) drew
  9,750 m² at FSR 4.57 against the 6.9 asked; it now draws 14,727 m² at 6.90. A podium tower draws within 0.5% of its
  floor area. `tests/test_r3_r4_r5.py`'s small-lot tower now asks 17,000 m² so that it still stands the placeholder plate.
- **Layout.** `capacity` reads `plates_m2` (else `gfa_m2`) less the voids. `area_schedule` counts the white the blocks
  leave on a plate (W × D less voids less the blocks) as spare, so its gross equals the mass's floor area. The 998
  step-back: 8,252.4 m² in the header, 8,253 m² in the schedule.
- **Package.** `package._drawn(rows, massing, tested, site, option, results)` gives the FSR and height rows `drawn` and
  `drawn_status` where the massing differs from the option. The FSR moves by (drawn − asked) / area, on a CD-1's fixed
  area where the check recorded one. A maximum the drawing crosses and the asked figure did not is a fail; one only the
  asked figure crossed is a pass (conditional on a tested district).
  `preapp.js` prints the drawn figure in the Meets column with the asked one beside it, so a departure and its staff
  question follow the drawing. The panel's 24-storey tower on a private three-lot assembly: 2.81 drawn against 2.4
  asked, Exceeds, Q1.
- **Page.** `floorOf(ledger, massing)` (core/util.js) returns {gfa, fsr, kept, asked} from the proposed mass, else the
  ledger. The title block (memo.js), the plain read, Side by side and the enquiry read it. The guideline tables
  (`memo/guidelines.js`, `architect-read.js`) print `r.drawn ?? r.proposed` with "X asked" under it, and
  `r.drawn_status || r.status`. The section caption names each building (`cards.js` `plateWords`, `sectionCaption`).
  For a stepped mass it gives each tier's plate × storeys. preapp's coverage reads `coverage_m2` first.
- `tests/test_one_floor_area.py` (17 tests). Checked in the browser at desktop and phone width, on Glen Drive, the 998
  step-back, a private R1-1 lot with two buildings and a kept house (373.3 m², FSR 1.48 with the 180 m² kept), and the
  three-lot tower. Private lots are described here, never addressed.
- Not done: the R1-1 panel's own FSR (`r11.py`'s `gfa / area`, and `r11.js`) does not count a kept house. Those files
  were another session's uncommitted work.

## The plates meet the setbacks, the plans north up and larger (8 Dec 2026)

Kai, from screenshots of a three-storey apartment on a 15.2 × 37.2 m lot: "when I manually change setback line, the
floorplates should also change to meet the setbacks for a midrise. Orient the plans so that up is always north. also
fix the layouts of the overview here. it should not be this small." Asked how to keep the FSR when the plate grows, Kai
chose **"Top storey steps back"**: the lower storeys fill what the setbacks leave, and the top one takes the rest.
- **The step-back.** `limits.step_back(gfa, plate, storeys)` → {whole, upper_m2} or None. It is None under two storeys,
  where the floor area fills every storey, and where the top would be within `SPARE_MAX` (5%) of the plate or under
  `PART_FLOOR_MIN` (25%) of it. `limits.stepped_words` gives the sentence: "2 of the whole 352 m² plate and the top one
  stepped back to 199 m²". `massing.build` applies it only where the option sets `top_steps_back: true`. `limits.design`
  (the architect's building) and `limits.fill_option` (the envelope filled) set it. It applies only to an apartment of
  2 to `MIDRISE_MAX_STOREYS` (6) storeys, with storeys and floor area given, no wing, no turn, no `option.massing` and
  no layout zones or cores. The committed options do not set it, so their runs are unchanged.
  - A deep plate keeps its width and steps back from the rear. A wide one keeps its depth and steps back from the side
    away from the street corner.
  - The proposed mass gains `upper` {x, y, w, d, area_m2, from_level} and two `tiers` (the second with `inset_m`).
    `plates_m2` is plate × storeys and `gfa_m2` the tiers' sum.
  - A warning says how the floor area is split between the floors.
- **The plans.** `layout._solve_any` sends a mass with `upper` to `_solve_tower`, with P = `from_level`. The roof round
  the top is voids named "Roof" with `step: true`. The top keeps the lower floors' cores where every core it meets
  stands wholly inside it. Otherwise it is laid out with its own core, and the warning says one core through both is
  the architect's to draw. The plate record carries `upper` {…, cores: "through" | "own"}.
  - `_step_insets` reads a full-width step void as a front or rear step only. A deep rear void had read as a left step
    of the whole width.
  - `memo.markdown` prints a stepped mass by its tiers ("352 m² × 2 + 200 m² × 1 storeys").
  - On the invented lot the top keeps its own core and its exits fail separation (4.8 m against 9 m). That is said in
    the plans, not fixed.
- **North up.** `layout._plan_frame(plate, turn)` turns a plate by a quarter turn (`rot`, the turned extents, the
  street's side on the sheet). `_plan(..., turn=q)` draws every zone, stair, door swing, travel path and entry through
  it. The labels stay level, the street is named on its own side (rotated on the left or right), and the dimensions
  stay to the right and bottom. `svg_plans` and `svg_plans_together` turn by `project_turn(plate_bearing)`, as the code
  site plan and the page's floor picker already did. Their north arrows show `bearing - q`, and their titles say
  "project north up" where the site has a bearing. A site with no context frame stays street-down.
- **Larger.** The overview is laid out for a 960 px sheet. Plans taller than wide stand side by side, scaled to 400 px
  tall; others go one a row, up to 260 px tall. The probe's plate went from 74 to 148 px wide, and 998's from 560 to 800.
  The travel figure has four more places to go, past a short path's ends, so it no longer sits on a corridor's label.
- The eight committed runs' `plans.svg`, and the copy inlined in each `memo.html`, are redrawn from their own
  `layout.json`, `massing.json` and ledger, with nothing else in them changed. That is a separate commit, made after the
  window-wall session's re-run of those runs, which was made from the code before this change.
- `tests/test_setbacks_north_up.py` (13 tests). Checked in the browser on 998 E 19th Ave at 2 storeys: the ground fills
  69.6 × 27.5 m, Level 2 steps back with its roof at the left end, and exits pass. The plans sheet is 818 px in the
  column; at phone width it fits without sideways scroll.
- Not done: the title block's Plate cell gives the lower plate only. The section and elevations draw the tiers through
  the existing tier code, which was not looked at again for this.

## A yard asking a variance, drawn in red (9 Dec 2026)

Kai's markup of a pre-application package's code site plan: "if asking for a variance, highlight in red". The package
draws the run's `site-plan.svg` as it comes, so this is all in the engine:
- `checks.short_yard_sides(sb, mins, sides, ext, flank)` gives the sides of the lot as fronted (front, rear, left,
  right) whose yard is under the minimum, each with its figure and the minimum. It runs the same tests as
  `_short_yards`, side by side; the yards rule's finding does not use it, so ledgers and fingerprints are unchanged.
  Where the lot's edges do not name a corner's flanking street, `flank` is the side the massing stood the block at
  (`at_street_corner`), used only where the context recorded the cross street's side or the lot was turned a quarter.
  With neither, the exterior side yard marks no side; its table row still reads conditional.
- `layout.svg_site_plan`: a short yard's dimension line, ticks (`#tick-red`) and figure are drawn in `VARIANCE_TONE`,
  the figure in semibold. The key gains "red: below the zoning's minimum, a variance asked" (shortened where the key
  would not fit). The table gains an "Exterior side yard, corner" row where the schedule sets one. A plan with no short
  yard is drawn byte for byte as before; every committed run's site plan renders the same, except
  `375-glen-drive/first-run`, which was frozen as first made and already differed.
- `tests/test_yards_in_red.py` (invented R3-1 corner lot: the rear 1.8 m against 3.1 m and the flanking side 1.8 m
  against 3.7 m red, the interior side not). Not done: only the code site plan marks a variance; FIG 01 and the
  package's own drawings do not.

## The stepped top on the stair below, two end stairs, and the start's count (9 Dec 2026)

Kai, of the Plans by program overview of a three-storey stepped building on 609 Heatley Ave: "there are some things
overlayed. Also why are there four stairs... this is not needed or correct. There is also so much unutilized space on
level 4 which is not laying out the 14 homes that is shown on the starting size." Three defects, each fixed in the engine:
- **The overlay.** The block editor's check sends the plan's zones, and `massing.build` dropped the step-back for an
  option with `layout.zones` or `layout.cores`. The plate then shrank to the floor area over the storeys (25.6 m) under
  blocks drawn on the 33.8 m the setbacks leave. The step-back now stays with blocks; this stands over "no layout zones
  or cores" in the 8 Dec section above.
  - `place_zones` reads a stepped top's exits on the top's own plate (the mass's `upper`), as `_solve_tower` does. It had
    read a 128 m² top as the 389 m² floor below and asked for two exits.
  - `svg_plans` gives blocks drawn past the plate room of their own on the sheet (`past`, `over`). `_plan(..., lift,
    inset)` keeps the title and the exits line clear of them, so nothing sits under the key or the next plan. A sheet
    with nothing past the plate is drawn as before.
- **Four stairs.** `_solve` puts no core between the corridor's two end stairs where the building wants no elevator.
  `any_lift` reads `lifts_needed` by the building's own storeys; the core's growth for lifts still reads the plate's
  (`want_lifts`), since a stepped mid-rise's lower floors are laid out as a plate of fewer storeys.
  - A stepped top is laid out round the stair below it (`_landing_geometries`, B3 in `_solve_tower`) where all of these
    hold: one exit may serve its floor (bcbc.exits, at most 150 m²); exactly one lower core meets it; that core stands
    inside it on its street or lane face. It is kept only where it places as many homes with exits no worse.
  - Two ways are tried. `through`: a home the top's full depth on each side of a 1.2 m landing. `split`: a street-side
    and a lane-side home on each side, meeting at a landing as wide as the corridor. A tie keeps the first.
  - The plate record says `upper.cores` "through" and `upper.arrangement` "walkup". The warning says the stair runs up
    into the top and the other stairs stop at the roof below. These homes are held to the minimum widths and take a
    strip's leftover, unlike a walk-up's.
  - This replaces the 8 Dec section's "the top keeps its own core and its exits fail separation" on such a top.
- **The start's count.** `suggest` takes `setbacks_m` and `top_steps_back` in `fixed` (`PLATE_ASKS`, not figures to
  check). A yard within 5 mm of the schedule's is not the architect's; the others' notes say "yours, the setback the
  architect set".
  - With `top_steps_back` on an apartment of 2 to 6 storeys, `fit_to_plans` lays the homes out on the stepped building:
    `plans_for(..., step, core_bay_m)` gives the bare mass its `upper`.
  - The under-half fallback is off there, so the count is what the plans place. The type offer stays "apartment"
    however few the homes, and the units' note says "the top stepped back" and what takes the rest.
  - `architect.js` `homesAsk` sends the design's yards and its top step with `fixed`.
- **Checked in the browser** on 609 Heatley Ave, R3-1 tested, yards 1.9 / 1.7 / 1.51 m, 906 m², 3 storeys of mass timber:
  - The start says 8 homes, and the plans place 8 of 8.
  - The ground floor and level 2 have a stair at each end and no core between.
  - The 11 × 11.6 m top holds two studios on the stair from below.
  - Exits pass on every floor, in the plans and in the block editor's check.
  - The 14 the start promised before were fitted on a plate with no step-back. The floor area alone holds that many at
    these sizes; the corridor, the stairs and the ground floor's amenity and services take the rest.
- All 27 committed runs are unchanged (massing, layout and sheets compared with HEAD). `tests/test_stepped_plans.py`,
  9 tests.
- Not done: a lift-only core for 4 to 6 storeys, with the end stairs as the exits. It would change the committed 998 and
  Glen Drive runs and their money, so it waits until after the review.

## Sidewalks placed (9 Dec 2026)

Kai, of the package's assumed sidewalks: "Yes, place them", then "make these visible in the site plans of all views",
"where applicable", and "OpenStreetMap, else City" (asked: City records only / OpenStreetMap, else City / keep assumed).
- **The records.** The City's `sidewalk-condition-rating` (2021) has one line per block side ("600 KEEFER ST S"), drawn
  about 5 m off the street's centre line on every street: it says which side has a sidewalk and how far along, not where
  across, and no width. OpenStreetMap's `footway=sidewalk` ways are traced where they stand. The City's right-of-way
  widths dataset was tried for the far property line and left out: 6 points within 130 m of 602 Keefer St, none on Keefer.
- **The lookup** (`lookup.py`): `CITY_CONTEXT["sidewalks"]`, `sidewalk_side(hblock)`, and `city_elements(..., lanes,
  sidewalks)` makes each City line (each line of a MultiLineString) a way tagged `footway=sidewalk` with `ffm:source`
  city, `ffm:street`, `ffm:side`, and no `name`. **Cut the same evening (Kai: "cut it then"):** the lookups (`lookup.py`
  and the web build's `core/api.js` `staticLookup`) no longer ask OpenStreetMap for its sidewalks, and
  `osm.overpass_sidewalks` is gone; see "Choosing a site, faster". OpenStreetMap's sidewalks still come in with a context
  read from Overpass (`python -m ffm context`, or the lookup's fallback where the City has no streets). `assemble` names
  OpenStreetMap in the block's source and attribution (`OSM_SIDEWALKS_CREDIT`) and adds its source to `site.sources`
  only where one of its sidewalks is kept.
- **The context** (`osm.build`): sidewalks never count as roads (`is_sidewalk`), so a named one is never the front street.
  `sidewalks_in_frame` gives `osm.sidewalks` [{id, source "osm" | "city", street, side, width_m, points}]: OpenStreetMap's
  first (a tagged width of 0.5 to 6 m, else None), then the runs of each City line farther than `SIDEWALK_SAME_M` (7 m)
  from every mapped one, at least 4 m long. No `sidewalks` key means a context from before this; an empty list means
  none recorded. `assembly._replace_context` moves them like roads and writes the key only where a lot's context had it.
- **The drawing** (`figures/common.js`, `SIDEWALK_M`, `SIDEWALK_FILL`, `sidewalkBands`, `drawnSidewalks`, `sidewalkKind`):
  OpenStreetMap's as traced; the City's placed per point on the nearest block of their street at the property line less
  0.9 m, on their own side. The property line is per street, the same on all its blocks and both sides: measured from the
  lot outline where a block runs along the lot (within 20° and 25 m), else `rowHalf(width)`, the half right-of-way the
  context frame assumes. `osmContext` pushes them onto `ctx.ground` after the roads (the block editor's site and the 3D
  view draw them over the paving); `plan.js` draws recorded bands after the ground and assumed ones before it, and
  `opts.sidewalks` (the package's site and shadow plans) asks for assumed bands only where the context has no record.
  `preapp.js` keys and captions say which kind (`walkKey`, `walkNote`); the Lot Today note keeps the City's credit only.
- `tests/test_sidewalks.py` (12). Checked on 602 Keefer St + 616 Princess Ave (11 bands, all OpenStreetMap's) and on
  603 Princess Ave with Overpass timed out (14 City bands), in FIG 01, the 3D view and the package. Committed sample
  sites and older lookups carry no record and show none except the package's assumed ones until looked up again.
  FIG 01's caption (cards.js) credits the attribution but does not say how the City's are placed.

## Kai's list on a Strathcona assembly, read as cohousing (9 Dec 2026)

Six items from Kai on a four-lot Heatley Ave assembly (RT-3, R1-1 tested, a courtyard form, an equity co-op; the
addresses stay out of the repository). `tests/test_dec9_fixes.py`.
- **The Downtown Eastside Plan.** `lookup.dtes_plan_why(district, local_area)`: inside the Plan's area where the City's
  local area is Strathcona (`DTES_LOCAL_AREAS`, from `local-area-boundary`, `LOCAL_AREA_DATASET`) or the district is DEOD,
  HA-1, HA-1A or HA-2 (`DTES_DISTRICTS`). `assemble` then sets `site.area_plan` "downtown_eastside", `lookup.area_plan`
  {why, source}, `lookup.local_area` and a note. The web build fetches the local area too (`staticLookup`); stop 01 offers
  it (`siteOffer("area_plan")`) and the architect's inferred table has an "Area plan" row. The local area and the
  districts stand in for the Plan's own map, which is still the word (the note says to confirm on it).
- **Typed yards on an R1-1 lot hold.** `r11.asked_yards`, `r11.evaluate(..., yards=)`: the forms stand on the yards typed
  at 02 and the stats' Yards row says "(front typed)", failing under the schedule's minimum. `limits.r11_design` keeps
  them in the option's `r11.yards`, so the memo's own reading of the form (`architect-read.js` `wireR11Read`, which sends
  `{tenure, r11}` alone) is on the same yards, and `adopt` (architect.js) puts them back in the column after a run.
- **RT-3's front yard has a figure.** Its cell is "at most 3.7 m" (`kind` "maximum", `value` None so `design()` reads no
  minimum) with "at least the neighbours' average" under it (`sub`); `limitCell` (memo/architect-read.js) and `cellHtml`
  (limits.js) read the cell's own kind.
- **Folds and routes.** Only the Ledger's three folds are boxed (`.fold.ar-fold`); the R1-1 form's folds are hairline
  rows like the rest. Answer 02's routes are a three-column grid (route, marked verdict, why at a 70ch measure) with tone
  hairlines, stacking under 640 px (`routesHtml` in memo/front.js, `.routes` in app.css).
- **No smaller home drawn larger.** `r11._in_size_order(blocks, t_of)` after `_size_homes`: where a home of fewer bedrooms
  is drawn over 1 m² larger than one of more on the same number of floors, the two types swap places while every home
  still meets its type's minimum and the inversions fall (a studio alone beside the common room had taken the floor's
  half, 62 m², over the one-bedrooms' 46). The co-op card's month says which terms the group typed ("(the group's)");
  `cohousing.month_terms` defaults are 25 years, 20% down, `f.mortgage`'s rate.
- **The tool's own mix meets the family-unit minimum where one fits** (Kai: "yes you should make that the default").
  With no mix asked, a floor split evenly left every one-bedroom just under a two-bedroom's 65 m², so the upgrade of the
  largest one-bedrooms found none (a collective courtyard of six: 1 three-bedroom, 5 one-bedrooms, "1 of 6; minimum 2").
  `r11._family_fit` then sizes the homes by their types as a mix asked is: the one-bedrooms (then studios) the minimum
  lacks become two-bedrooms, and only where the floor area asks it the fewest others become studios; a note says so and
  the mix stays the tool's (`custom` False, so the memo reads it again the same way). A mix asked is left as asked. Since
  `_most_meeting_family` picks the most homes that meet the minimum, some forms now take more homes. On a 15.24 × 38.1 m
  lot: a collective courtyard for rent 8 homes where it was 7, for strata 6 where it was 5; a plain courtyard for rent
  stays 8 but now meets the minimum (it had 2 of 3). The sixplex and fourplex are unchanged.
- **The homes board draws every building** (`homes-board.js` `canvasHtml`, `blockHtml`, `pick`, `setLevel`): the
  buildings where they stand on the lot, the courtyard between them, and for the single exit stair between buildings
  (`L.between.drawn`) the stair outside with its flight and, on the floors it serves, the open walkways and any bridges
  (`hb-x`, not movable here: the form's, at 03). A building that stops lower shows its roof dashed. Names in the left
  margin (the one in hand in ink), thin dimensions to the right and bottom, the street at the bottom, the north arrow
  bottom right where the context has a bearing. One floor switch for all (the union of levels, each count summed); the
  "Which building" switch is gone; picking a block of another building puts that building in hand; the tray lists every
  building's blocks and places one in its own building. Checked in the browser on a 15.24 × 38.1 m R1-1 test lot
  (ground and floor 2, a pick in the rear building, a drag flagged as an overlap, Start again).

## Four storeys stepped to the lot's end, the stairs through the top, the start's count (9 Dec 2026)

Kai, of 609 Heatley Ave (R3-1 tested, yards 1.8 m all round, 906 m² over four storeys of mass timber, a mix of
50/40/10/0): "the plate is incorrect now... it is not extending to the end of the lot as it is supposed to", then "it
also does not show the correct unit counts", "in the blocking tool". Each fixed in the engine:
- **The plate.** `limits.step_back` took only the most whole storeys (floor of floor area over plate). Where that left
  the storeys above under `PART_FLOOR_MIN` of a plate, it gave no step, and the plate shrank to the floor area over the
  storeys (226 m²). It now tries one whole storey fewer each time and takes the first that leaves each storey above at
  least `PART_FLOOR_MIN`; still None where the top would be within `SPARE_MAX` of the plate. 906 m² on a 381 m² plate
  over four storeys: one whole storey and three of 175 m². This stands over "under `PART_FLOOR_MIN` (25%) of it" in the
  8 Dec section (`step_back(720, 352.26, 3)` is now {1, 183.87}; `step_back(400, 352.26, 3)` is still None).
- **The stairs through the top.** In `_solve_tower`, a top over one exit's 150 m² with no core aligned and no
  `layout.cores` tries the lower floors again with their largest core moved inside the top (clamped to it; skipped on a
  clash, or where a core the top meets is not wholly inside), and the top on those cores (B4). It is kept where it
  places as many homes with exits no worse, and the plate says "through". On Heatley the 7.4 m core and the end stair
  stand under the 15.3 m top at the Keefer end.
- **The start's count.** It now equals what the run places:
  - `plans_for(..., step_right, exits)` puts the top at the plate's right end where the street corner is on the right
    (`massing.street_corner_right`, factored out of `build`), as the run does. It carries the exit rule (bcbc.exits,
    with a `version_effective_from`) in its bare ledger, since `_solve_tower` reads a top's exits only with it; without
    it the start skipped B4 and counted a home the run could not place (5 against 4).
  - `fit_to_plans` on a stepped building takes what the plans place of the full count where that beats the bisected
    count (`placed_by_type`, checked again up to three times). The three-bedroom fitted nowhere and the bisection fell
    to one studio.
  - Where those homes miss the family-unit minimums (cov.family_units), the units' note says so and an unsure item
    `plan` names the architect's ways round: a wider plate, fewer storeys, the larger homes by hand.
- **The mix.** `unit_mix`'s family move takes from whichever of studio and one-bed is furthest over its share (count
  over share), and stops when the one-beds run out, so a studio-only supportive mix stays studios. Kai's 50/40/10/0 at
  705 m² net: 5 studios, 4 one-beds, 4 two-beds, 1 three-bed by area (the one-beds had been emptied first). The
  family minimums (35% with two or more bedrooms, 5% with three, on a rezoning) are why the larger homes rise.
- **Checked in the browser** on 609 Heatley Ave as Kai had it: the Site plan's plate is 33.3 × 11.43 m, the whole plate
  box, its top stepped to the Keefer end; the start says 4 homes (3 one-bed, 1 two-bed) and the block editor places
  4 of 4, exits passing. Start against run on that lot: 3 storeys 8 of 8, 4 storeys 4 of 4, 5 storeys 6 of 6,
  6 storeys 7 of 7, exits passing in each.
- The yield at four storeys is low: the 11.4 m plate gives 4.9 m strips, the homes at the asked sizes run 8 to 21 m
  along them, and the 7.4 m lift core takes much of a 175 m² top. Three storeys place 8.
- All 27 committed runs are unchanged. `tests/test_stepped_plans.py` (`FourStoreysRunToTheLotsEnd`,
  `TheFamilyMinimumsKeepYourShares`), `tests/test_setbacks_north_up.py`; 1,278 tests.
- Not done: three stairs for 4 to 6 storey slabs (a lift-only core), after the review.

## Kai's second list on the Strathcona assembly, and the common house (9 Dec 2026)

Four items and one more ("also allow residents to add a common house space for all the development options"; Kai chose
both places: asked once at 01, and every form at 03 can hold it). `tests/test_dec9_second_list.py`.
- **How the group holds it** names the forms only (`LEGAL_FORMS` short names); what each is sits behind an (i)
  (`LEGAL_FORM_ABOUT`; `infoTip` / `wireInfoTips` in core/util.js: hover, focus or a press, Esc or a press elsewhere puts
  it away; `.info-tip` in app.css). architect.js `coopFormHtml`.
- **The area plan is not asked.** Its field has no `ask` now: the lookup sets it (`lookup.dtes_plan_why`) and stop 01
  says it as a fact (`areaPlanFact` in route-stage.js); the full schedule's row still changes it. `engine.STAFF_READS`
  keeps it, so the City hand-off's test leaves it out of the keys asked.
- **The house on each lot of an assembly.** `site.lot_plans` {lot key: keep | common_house | rebuild}, the key the
  parcel's `site_id` else its index (`boundary.LOT_PLANS`, `lot_key`, `lot_plans`; the page's twin is `ffm/ui/lots.js`
  `LOT_PLANS`). `site.intent` gains keep_one and mix where there are two or more lots (`INTENTS_ALL`, `optionsFor` on an
  ask: a question's options may depend on the site). "Which house stays?" (`type`/`kind` "lots", `lotPlansControl`):
  one select for keep_one, a row a lot for mix. `syncHouses(site, key)` keeps intent, lot_plans,
  keep_existing_buildings, common_house and kept_as in step (all rebuild clears the house; a common house kept turns
  the kept lot to common_house). Engine: `boundary.buildings_staying` (the houses whose middle stands on a lot kept,
  each with `lot` and `as`), `massing.kept_on_lot` (`as`, `lot`), `checks.kept_floor` (`common_floor_m2`,
  `common_count`, `plan_words`), `cohousing.common_house`, the kept-floor finding in `engine.summarise`; FIG 01 labels
  only the outline kept as the common house (`isCommon`, `commonAt`). With no lot plans every output is as before.
- **The common house, asked at 01** for a cohousing group: `site.common_house` kept | new | none ("Where will the
  group's common house be?"; "kept" offered only where a house stays, and it mirrors `kept_as` "common_house"). The
  kept_as question no longer asks a cohousing group. "new" reaches every form at 03 (`limits.r11_design`): a by-law
  form's ground floor becomes "collective" unless the ground was asked, and a CMHC catalogue design gives one home to it
  (`limits.r11_common_home`: the smallest home, in the smallest building where there are several; that home's kind
  "common", the mix and the count one less, `option.common_home` and a note; fewer than two homes are left alone).
  r11.js `commonHome(R)`: "One home as the common house" / "Every home a home" on a catalogue design for a cohousing
  group, kept as `r11.common_home` (architect.js `adopt` restores it). Courtyard sixplex: 6 homes become 5 and the rear
  building's U5 the common house.
- **Every building on the site, without a click.** The homes board (`homes-board.js`) draws the whole lot under the
  plates where the run gives one and the mass is not turned (`B.site`, `siteHtml`): ground and neighbours from
  `siteContext`, the lot line dash-dot, an assembly's lot lines long-dashed, a house kept outlined and named, "Lane"
  (`laneBehind`: lot_edges.rear, else context.lane_behind) and "Neighbour" labels, the street named in front, the north
  arrow bottom right, and the dimension chains run lot line to lot line so the yards are measured. Building names sit
  outside the lot line. "In 3D" is one axonometric of every building at its place (`layout.svg_axon_together`, used by
  `sheets()` for a placed form): the lot ring on the ground, the rear building, the stair, walks and bridges between,
  then the front one, each name on the side it stands out to. Checked in the browser on a 15.24 × 38.1 m R1-1 test
  courtyard (a throwaway run, deleted).
- Not checked in the browser: the per-lot control on a real assembly and the catalogue chip (lots.js was run in node).

## Three defects from the Strathcona cohousing walk (9 Dec 2026)

`docs/user-tests-2026-12-09/cohousing-strathcona.md` (an AI role-play: never quote or credit it). Kai said yes to fixing:
- **A strata reads no co-op program.** `coop.for_a_strata(option)` (a co-op-focused option with `legal_form` "strata"):
  every layer E rule is not applicable (`not_for_a_strata`, `elsewhere: "focus"`, no reference, no open item);
  `funded` carries `strata`, `form`, `set_aside` and its own `words` / `scope`; `STRATA_WORD` "Not read for a strata" is
  answer 2's short word (memo.py `front_sheet`, answers.js `fundedWord` / `STRATA_WORD`, front.js). The page:
  coop-sheet.js `isStrata` / `coopTitle` ("Funding and cost"), 04 holds the cost alone, `coopWrite` names no proponent
  type and no target for a strata, `coopFundingHtml` says why, the memo's part is labelled "Funding and cost"
  (memo.js `strataRun`). A co-op form, or none, reads the programs as before. `tests/test_coop_focus.py` `AStrataGroup`.
- **The shared spaces in the sheet's column.** `.coh-dl > div` puts each label over its value; `.coh-block` is an
  inline-size container and below 380 px a space is its name over its area and Remove (app.css).
- **A map press during a lookup.** guide.js `setAsideLookup`, `guide.lookupSeq`: every lookup takes a number, and a
  press on the map (site-map.js `choose`) sets the one under way aside, so its answer is dropped when it comes; a press
  on a lot already being read lets the reading go on. Checked in the browser: a typed lookup set aside by a press, its
  answer arriving 20 s later and changing nothing.

## A laneway house behind the house kept (9 Dec 2026)

Kai, testing a homeowner's laneway house on an RT-3 lot 7.6 × 37.3 m with a lane: "I tried to test a laneway house in
this example and it wont let me ... it should be allowed in this case". Step 3 said the setbacks leave no plate. There
were two causes. (a) The City's 2009 footprint kept as "the house" took in the house next door too: 172.7 m², 12.3 m wide
on a 7.6 m lot. With 3 m round it, no plate was left inside the house's yards. (b) The new building was only ever looked
for inside the principal building's own yards. A laneway house stands in the rear yard. What a later session must know:
- **The rules.** `cov.rt3.outright_height`'s params carry `rear_building` {max_height_m 8.5, max_storeys 2,
  upper_partial_share 0.5, clause s.3.1.2.13, `reading` (the "lesser of" (a) and (b) read as 8.5 m and 2 storeys, the
  upper a partial storey of at most 50%), permitted_by s.2.2.2 (conditional), max_site_coverage 0.5 (s.3.1.2.20),
  fsr_clause s.3.1.1.1(a), yards_varied_by, retained_house_relaxation s.3.1.1.3 / s.5.1}. They were read from the June
  2026 consolidation in `02 A2\00 Research`. Only RT-3 has them. Another district keeps the old open item ("not in the
  rules read here") and the old sizing.
- **`ffm/laneway.py`** (in `pages.ENGINE_FILES`):
  - `wanted(site)` is true for intent laneway or both with the house kept.
  - `place(site, sb, coverage)`: the laneway house stands between the side yards, from the back of the kept outline +
    `KEPT_GAP_M` to `REAR_LANE_M` (0.9 m, a declared placeholder; `setbacks_m.lane` overrides it) off the rear lot line.
    It is shortened from the house's side to the site coverage the house leaves. On a lot with its outline on file it is
    the box massing will find (`_ring_box`, `front_offset`).
  - `design(...)` is limits.design read on that place under the rear building's height and storeys. The floor area is
    capped by the FSR left after the house (0.75 less the kept floor) and by a partial upper storey. Where the FSR leaves
    less, the ground floor shrinks from the house's side so the upper stays at most 50%. Nothing is refused: a house
    that uses the whole FSR still gets its laneway house drawn, with an `over` line (enter the house's own floor area,
    or ask for the relaxation for a house kept).
  - The option keeps the house's yards in `setbacks_m` (the yards check reads them) and carries
    `rear_building` {kind, setbacks_m, width_m, depth_m}. `rear_setbacks` gives the latter to `massing.build`, which
    then lays the plate from them, skips the kept clearance and the outright mass, and marks `envelope.rear_building`.
  - `read_into` (engine.evaluate) makes the district height rule's result read the option against 8.5 m and 2 storeys:
    conditional, citing s.3.1.2.13 and s.2.2.2, or fail when it is over.
  - `open_items` (engine.summarise) replaces the old `coverage.laneway` item where the rules read it: a conditional item
    naming the two placeholders, the 3 m between the buildings and the 0.9 m to the lane.
- **Read design**: `suggest.read_design` tries R1-1, then `laneway.design`, then `limits.design`.
- **The outline on this lot**: `boundary._on_this_lot` (called by `buildings_staying`) cuts each kept outline to the lot
  ring when the ring is convex (`clip_convex`, Sutherland–Hodgman; `_convex`). The footprint becomes the City's figure ×
  the share left, with `clipped` {whole_m2, share}, and `kept_floor`'s words say the outline ran past the lot line. On
  the test lot: 172.7 → 75.5 m².
- **The page**: architect.js `laneLead(D)` (where it stands and the clauses), "limit behind the house", "behind the
  house, by the lane", a `no_plate` message for a laneway house. Step 3 and its group read "Your laneway house" /
  "The laneway house" (`laneway()`). `writeOption` drops a stale `rear_building`. The words in fields.js (the intent's
  why and info), roles.js (the homeowner's note) and who-house.html no longer say a laneway house isn't covered.
- `tests/test_laneway.py` (20 tests); `test_homeowner_flow` follows the step title. Checked in the browser on the test
  lot (port 8825): a 6.0 × 11.0 m laneway house behind the house, 99 m² over two storeys (the upper 32 m²), drawn in plan
  and section, and the FSR note with the City's estimate of the house. No run was made, so no run folder holds the
  address. Not done: what RT-3's use table calls a house with a laneway house (the uses check still reads the option as
  a multiple dwelling), a basement counted as a storey under s.3.1.2.13(b), and the section does not draw the house kept.

### The laneway house, second pass (9 Dec 2026)

Kai, on the homeowner's run at 856 Keefer St, asked for seven things. What was done, and what a later session must know:
- **The use.** RT-3's use table (June 2026 consolidation) was re-read: every dwelling use is conditional, with minimum
  site areas (s.3.1.2.1: multiple dwelling 510 m², infill 418, duplex and single detached house 260; s.3.1.2.9 lets the
  Director decrease only the last two, for lots on record before 3 Nov 1992). `cov.rt3.uses` rows now carry
  `min_site_area_m2`, `site_area_clause` and `site_area_varied_by`, plus four rows: Single Detached House, and the
  "in combination with another principal building" rows (s.2.2.2) for a single detached house, a duplex and a multiple
  dwelling. `checks.uses_for(option, site)` reads a laneway house as a house with another principal building
  (`LANEWAY_USES`; intent both puts the duplex first). `district_outright_use` fails a use the lot is too small for
  where no clause varies it (`values.site_too_small`), and a `regulated_by` row is conditional, naming s.2.2.2, with
  the Owner's enquiry as its action. So Kai's "shouldn't this be allowed as multidwelling?" is no on a 283 m² lot: a
  multiple dwelling needs 510 m².
- **Height.** `laneway.read_into` now reads the laneway house against its own limit (8.5 m, 2 storeys): pass when
  within, fail when over, no approval wording. `values.max_height_m_outright` is the rear building's limit, the house's
  kept as `max_height_m_principal`.
- **Rooms, not a mix** (architect.js): for a laneway house step 3's group is "What goes in it" (`laneBody`, `LANE_BEDS`,
  `LANE_EXTRA`, `LANE_PARK`, `laneSpaces`, `laneWords`): bedrooms, bathrooms, a den, laundry, storage, and parking
  (a pad by the lane, a garage in it, none). No mix or "laid out as" is asked and no basement is offered (s.3.1.2.13(b)).
  `writeLane` writes one home (`units`), `laneway_spaces` and `building_type: ground_oriented`. A garage is counted at
  `GARAGE_M2` 18 m², a placeholder; the note cites s.4.1.2(c) and leaves whether it counts to the City. The plans draw
  the home, not its rooms. The summary's sentences say the rooms (`plain.js` `laneRooms`).
- **No manager for a homeowner** (`memo/lanes.js`): `whoOf`, `todoOf` and the new `actionOf` read the role
  (`NO_MANAGER`); for a homeowner a Manager's item is the Architect's, and "the development manager" in its words is "the
  architect". The paper's open items print `actionOf`. Other roles are unchanged.
- **North up** (`homes-board.js`): the homes board turns by `projectTurn(bearing)` like FIG 01 (`B.turn`, `turnFrame`,
  `upright`, the drawing in `.hb-turn-in` where the pointer is read). The dimension chains move to whichever lot side
  lands at the page's right and bottom, and the north arrow sits level at the page's bottom right. Arrow keys move a
  block the way they point on the page (`keyVec`). A site with no bearing stays street-down.
- **The homeowner's export** (`plain.js` `plainDocument`, `consultList`): the summary, a checklist of the open items
  (a box, the plain status, what to do, who does it and whom to ask), and "Who to consult" (each person or office once,
  with its item numbers; an office named with a note counts once). `paper.js` `exportSummary`/`plainReader`: a homeowner's
  Download PDF and Print give it (PDF through `/api/pdf`, else the print dialog). The bar's button reads "Download the
  summary" (`modes.js` `syncPdfLabel`, called by setMode and setRole). The board PDF and More formats are hidden for the
  homeowner (app.css); "Get the file for an architect" stays on the summary card.
- **The cost (Kai's decision, 9 Dec 2026).** Kai asked for a lower laneway rate; the Province's Class D figures for its
  garden suites ($529–585/sf) are higher, not lower, than the catalogue rate in use ($4,693/m², about $436/sf, F1). Told
  so, Kai chose to keep the lower estimate: a laneway house is costed at the same catalogue rate, with no rate of its own.
  Do not add a laneway rate or read the Class D PDF for one unless Kai asks again.
- **Not done.** The FSR still fails on the lookup's estimate of the house kept (226 m², the City's footprint × its
  storeys): enter the house's own floor area. The memo's plate (gfa ÷ storeys, 4.48 × 11.05 m) differs from step 3's
  ground floor (5.99 × 11.04 m, the upper a partial storey), so the board draws the narrower home. Committed runs were
  not regenerated; the rules change moves every fingerprint. Browser-checked on the lot (port 8831); the test run's
  folder was deleted.

### The laneway house's rooms, and the homeowner's summary (9 Dec 2026, third pass)

Kai: "instead of having him drop the plans, for a laneway home, draw schematic plans with approximate area bubbles
similar to the R1-1 tool", and "the summary … should be a summary of the build with a screen cap of the axon, and
checklist of things to verify and do with whom can solve it". What a later session must know:
- **The massing steps back** (`massing.py`): the stepped condition also admits a laneway house (`rear_bldg`), so its
  66 m² ground floor and 33 m² upper floor are a stepped mass (`upper`, two `tiers`, the upper at the garden end) and
  not two 49.5 m² floors 4.48 m wide. No step-back warning for it (the partial storey is the rule, s.3.1.2.13). This
  supersedes the second pass's "the board draws the narrower home". `layout._solve_ground_oriented` still ignores
  `upper`, so the engine's own axon sheet draws two full floors; the page does not use it for a laneway house.
- **`figures/lane-plans.js`** (new): `isLaneway`, `laneGeometry`, `laneLayout`, `lanePlanSvg`, `lanePlans`,
  `lanePlansHtml`, `laneAxon`, `axonOf`. The rooms come from `laneway_spaces` (`ROOM` table: a want in m², a minimum
  width, front or back; `MIN_AREA`), packed by an order-preserving binary split scored by `badness`. A straight stair
  runs across the plate at the upper floor's back edge (a U turn where it does not fit; 0.2 m rise, 0.26 m tread,
  0.9 m landing), the entry beside it below, the hall above; a garage (18 m², 3.0 × 6.0 m) at the lane end; bedrooms
  upstairs with one bath, the rest moved down with a note; a band wanted under 80% gets a "Flex room" (`withSpare`).
  Every figure is a placeholder; the areas add to the floor areas. Each floor is drawn north up (`projectTurn`), labels
  placed level after the turn (`turnPt`), dimensions thin on the page's right and bottom, the lane and garden named,
  a scale bar and the north arrow in a strip under the plan. Kai's conventions held.
- **The page:** Homes and drawings shows "Your laneway house, room by room" in place of the homes board
  (`memo.js`; the switch reads "The rooms", `architect-read.js`). "In 3D" on a laneway run is fig3d seen from the lane,
  12 m round the lot (`laneAxon` in `cards.js`; `fig3d(..., reach)` is new, 30 by default). fig3d now draws the
  buildings kept (`m.lot.existing`) in grey.
- **The summary** (`plain.js` `plainDocument`): The build (the axon as an SVG "screen cap", its caption, and a facts
  table, `buildFacts`), In plain words, The rooms, roughly (laneway only), The zoning's figures (`limitRows`: the
  guideline rows with both numbers; on a laneway house the yards are "the house kept"), the Checklist in two tables
  (To verify: what nobody has checked; To do: a fail or a condition), each row with a box, a number, what to do and
  "Who can settle it" (`ask <office>` under the person), Who to consult (numbers match), What this is.
- Checked in the browser on 856 Keefer St (garage and den chosen) and on 998 as approved (no rooms, the homes board,
  the summary with its axon and five checklist rows). No console errors. The test run's folder was deleted.

### A laneway house on an R1-1 lot, under Section 11 (9 Dec 2026, fourth pass)

Kai, on a private R1-1 lot as a homeowner: keeping the house and adding a laneway house drew R1-1's "Single building ·
4 homes" over the kept buildings, and step 3 showed the multiplex form picker. Kai: a homeowner who chose a laneway house
goes straight to its rooms; "this should only apply for homeowner"; "in other flows, users can select laneway home or
from the existing options". Kai saved Section 11 (`02 A2\00 Research\zoning-by-law-section-11.pdf`, Oct 2026).
- **The rule.** `cov.r1_1.laneway_house` (check `district_outright_laneway_house`, from 2026-10-01, verified, s.11.3.8 with
  the R1-1 schedule): 8.5 m and 2 storeys; floor area the lesser of 0.25 × the site and 186 m²; coverage 50% with the
  house; 4.9 m from the house, 0.9 m rear, 1.2 m sides; site width 9.8 m (7.3 m by the Director); a lane required; rooms
  (main 16.7 m², bedroom 8.4 m², 2.1 m across); parking open on 2 sides and at most 7.3 m long is not floor area; below
  grade counts unless the ceiling is under 1.2 m. R1-1 s.2.2.4 hands a laneway house to Section 11 (sections 3 and 4 of
  the schedule do not apply to it) and s.4.1.2(a) leaves its floor area out of the site's. `cov.r1_1.uses` has a
  2026-12-09 version adding Laneway House (conditional, p.2, `regulated_in`) and Single Detached House (outright, p.3).
- **The engine.** `laneway.rear_params` returns the Section 11 rule's params with `regulated: "section_11"` before the
  RT-3 route; `design` sizes the floor area by the cap (no FSR share, `out["fsr"]` None) and cuts the place from the
  house's side; `read_into` marks R1-1's FSR, height and yards not applicable for it; `open_items` names no placeholder.
  `boundary.ACCESSORY_MAX_M2` (48 m², R1-1 s.2.2.13(c)'s total, used as a reading) and `_laneway_split`: with intent
  laneway or both, the largest building stays and smaller ones are taken down. `suggest.read_design` takes the laneway
  first when the page asks `laneway: true`. `massing.build` gives the proposed mass `fsr` None and `fsr_excluded`
  "Section 11" (and adds no kept floor); `massing.svg`, memo.md, the code site plan's table and the page's title block
  and FIG 02 caption say "not counted in the lot's FSR". `engine.summarise`'s "Yards not checked" counts the laneway
  rule as the yards tested. `package._FIGURES` has its rows.
- **The page.** `architect.js`: a homeowner whose intent is laneway or both with the house kept (`laneIntent`) asks
  `laneway: true`, so step 3 is "Your laneway house" with its rooms and the Section 11 rooms rule (`roomsRule`). Other
  roles see a "Laneway house" chip after R1-1's forms (`r11Body(..., extraChip)`); `pickLane` sets intent laneway and the
  house kept, keeping what was there in `A.lanePrev`, and "Back to the other forms" puts it back. `plain.js` says the
  floor area is its own under Section 11 and that the outbuilding is taken down.
- `tests/test_laneway.py` `SectionElevenOnR11` (synthetic lot). Checked in the browser as a homeowner and as an
  architect (chip, pick, back, run): 92 m² on 2 storeys, 10.4 m from the house, the 38 m² garage taken down. The test
  runs were deleted. Still rough: the massing's plate is 6.04 m deep where the design says 6.14 (92 against 93 m²).
- **Fifth pass, the same evening** (Kai, on the screens): the section draws the buildings on the lot now
  (`section.js` `lotBuildings`: kept ones from `lot.existing` in the plan's kept tone, the others from
  `osm.buildings_on_site_omitted`, which `common.js` `orientedOsm` now turns with the lot, as a dashed outline "there
  now"; at the City's height, else storeys × 3 m, else 7 m unlabelled; one under the building asked is named in the
  right column, else over its roof; the step view's key adds "kept" / "there now"). FIG 01's grey ground runs past
  the frame (`plan.js`: a wide box's context showed past the viewBox on white, "the two shades … look bad"), and its
  caption says the garage is taken down. Kai's wording for the laneway house's floor area is **"allowable in zoned
  FSR"** everywhere it was "not counted in the lot's FSR" (step 3, the title block, FIG 02, plain.js, massing.svg,
  memo.md, the code site plan, laneway.py's cell). The summary's checklist and Who to consult are a
  `section.checklist` with `break-before: page` (checked through `/api/pdf` from a shell server: 3 pages, the checklist
  on its own). Kai on the room bubbles: "look amazinggg".
- **In plain words, trimmed** (Kai: "is it necessary? it feels redundant with the views below", then "trim it"):
  `plainSentences(run, where)` is a short lead, only what no other view says: the intent on which lot (a 374 m² R1-1
  lot; "this tested N homes" for all but a laneway house), the garage taken down, homes the first plans could not fit,
  the verdict, and how many things are open, pointing at `where` (on screen section 3 "What should be resolved?", in
  the summary the checklist on the last page). Gone: what was tested, the rooms, the footprint, the building area, the
  cost (the title block, the build table, the Cost tab, the drawings) and the screen's own open-items list (`.plain-open`).
- **A laneway house's area schedule is its rooms** (Kai: "change the area schedule in this case by listing rooms and
  breakdowns. add an area schedule to the summary sheet as well"). `lane-plans.js` `laneSchedule(run)` reads the room
  sketch (`laneLayout`): the rooms floor by floor (the entry's two pieces one row, repeated names numbered, the stair on
  each floor, sorted by use then size), each floor's sum, and the areas by use (`USES`: living, bedrooms, bathrooms and
  laundry, storage, den and flex, entry/hall/stair, garage) a column a floor; areas to the plate's outline, no walls off
  (`laneScheduleNote` says so and compares the rooms' sum with the mass's `gfa_m2`). `laneScheduleHtml` replaces
  `areaScheduleHtml` and `archUnitsHtml` in memo.js for a laneway run; `wireAreaSchedule` (operator.js) downloads
  `laneScheduleCsv`. The summary (`plain.js` `areasSection`) carries the same two tables after the room plans, or for
  any other build the first plans' schedule a row a floor (homes, by type, gross); 4 pages on 2565 Dundas St through
  `/api/pdf`. `tests/test_lane_schedule.py`. Port 8840 was another chat's static build that evening: print from a free
  port. Kai's 2565 Dundas St screenshot without the house in the section was older code (the local run draws "kept,
  6.3 m").
- **The owner's summary in three parts** (10 Dec 2026; Kai: "work with the gaps and spacing. follow best practices in
  document design, there are weird breaks right now. separate the rooms and area schedule and checklist of things to
  do"). Before, it printed 5 pages on a laneway lot: page 1 half empty, the area schedule split over two pages, one
  checklist item alone on the last. `plainDocument` (`plain.js`) is now three `section.page`s, each from the top of a
  letter page (`.page + .page { break-before: page }`):
  1. the address, the plain sentences as one lead paragraph, the 3D view beside its facts, the zoning's figures, and
     "What this is";
  2. "The rooms and their areas": the plans, then the area schedule as three narrow tables side by side
     (`laneScheduleTables` now also returns `floors`, a table a floor, and `usesBrief`). For any other building it is
     "The floor areas" alone, and with neither there is no part 2;
  3. the checklist as one table with "To verify" and "To do" as row groups (only "To do" items carry their status
     word), then "Who to consult" (`.consult-sec`, moved whole rather than split).
  `DOC_CSS` holds one spacing scale (4/8/12/16/24 px) and one style per level. `@page` margin boxes print the address,
  the rules date and "Page n of N" (Edge 158 prints them under `--no-pdf-header-footer`). On screen the parts are
  sheets. A floor's rooms are their own `tbody.floor`, kept together on paper.
  Checked through `server.render_pdf` on a scratch R1-1 laneway lot (3 pages, nothing split) and on
  `998-e-19th-ave/as-approved` (3 pages). The check runs headless Edge over CDP: it loads the page from a local server,
  calls `plainDocument` on an `api/read` payload, prints it, and renders the PDF pages with `pypdfium2` (the scripts
  were scratch).
- **Every export in Helvetica Neue** (10 Dec 2026; Kai: "for all the exports, change the fonts to Helvetica Neue LT
  family"). `PRINT_FONT` in `core/util.js` is the one stack: "Helvetica Neue LT Pro", "Helvetica Neue LT Std" (and the
  legacy "HelveticaNeueLT Pro/Std"), then "Helvetica Neue" (the name of the sixteen weights installed per-user on this
  machine, `HelveticaNeue*.otf`, and a Mac's), Helvetica, Arial. Named, never embedded or hosted: the LT fonts are
  licensed, so on the web build a reader without them gets Helvetica or Arial. `PRINT_SVG` sets it on the drawings (a
  stylesheet outranks their `font-family` attribute, so the screen's figures keep Plex). Used by `paper.js` (the memo,
  short and board), `preapp.js`, `memo/plain.js` (its serif titles are now the family's Medium, the lead its Light),
  `memo/coop-front.js`, `memo/memo.js`'s print footer and `planner.js`'s draft letter; the Google Fonts links for Plex
  are gone from the paper. app.css's `@media print` block sets `--sans`/`--mono`/`--serif` to the same stack (the
  planner's view and its PDF, the enquiry sheet, a memo printed from the screen); `memo.py` `PRINT_FONT` sets memo.html;
  `xlsx.js` names "Helvetica Neue" (a cell takes one name). `tests/test_print_font.py` keeps the three stacks equal.
  Checked through `render_pdf`: the summary (3 pages), the memo (36), the board memo (2), the package (34, nothing past
  any sheet's edge), the group summary and memo.html embed only Helvetica Neue weights, except a glyph the family lacks
  (→ in Arial, ✗ in Segoe UI Symbol). Edge writes the `.otf` weights as Type 3 fonts: they print and search, but a
  print shop's preflight may flag them. Not changed: the DXF (its text takes the CAD program's font), the screen, and
  `bchft/` (frozen).

## Every home on a corridor, the stairs and the elevator drawn apart (9 Dec 2026)

Kai, on 532 Main St's plans: "every unit must be accesible with a corridor. if using scissors stairs, why are they
drawn as being in the elevator… there should never be a situation where an elevator is surrounded by two stairs". All
in `ffm/layout.py`; `tests/test_core_and_corridor.py`.
- **A door on a corridor.** `_has_door(z, corrs)` (1.2 m of shared wall) and `_bring_to_corridor(fl)` (reorders a
  strip's homes, or widens one by at most 35% of itself and 15% of a neighbour); what is left is a warning and
  `plate.homes_off_corridor`. A point tower's front and rear ring corridors run on past the ring as stubs to the corner
  homes (`_point_geometry(..., stubs=True)`, at most the 6 m dead end; "Storage lockers" services zones, `storage:
  True`, fill what a stub leaves short; `plate.stub_m`). `_solve_plate` lays out both the stubbed ring and the plain
  one and keeps the one with fewer homes off the corridor, then more homes. The point core grows so no strip is deeper
  than `max_home_depth` (12 m).
- **Stair and elevator apart.** `_stair_boxes` / `_draw_stair`: a scissor stair is one shaft with a wall down its
  middle and an arrow up each flight, its doors at opposite ends (slab) or on opposite faces (ringed core); the
  elevator is its own crossed box beside it, on the corridor. The X across the stair is gone.
- **Never stair, elevator, stair.** A two-stair core draws its stairs side by side from one end and the elevators past
  them (`_core_stairs_along`; `_egress_along` reads the same positions). A slab whose corridor takes a stair at each
  end has an elevator-only core at the middle (`stairs: "none"`, as wide as its shafts; `end_stairs()` in `_solve`),
  also on a shorter corridor where no scissor stair is allowed (six storeys or fewer) and the end stairs stand the
  separation apart: two exits, not four. `_ends_plan(floors)` now tells the two-buildings "ends" arrangement by its
  corridors, not by a `none` core. `lift_room` counts a `none` core's cars along its corridor.
- **Sizes kept, not changed:** corridor 1.8 m, door 0.9 m, stair 2.2 m wide, scissor shaft 6.8 × 2.8 m, elevator shaft
  2.6 m. They are the declared placeholders as before; none was checked against the Building By-law's text this day.
- On a 39.8 × 30.6 m five-storey plate: the point tower 47 of 47 homes, none off the corridor; the wood-frame slab 34
  of 60 with two end stairs (27 before). `test_the_family_homes_take_the_corners` now asks one family home on a corner:
  end stairs leave two corners a floor and the family homes go to the lowest floors first. Committed runs were not
  regenerated (their plans differ from a fresh run). BCHFT's own `bchft/ffm/layout.py` is not changed.
- **A small tower plate, a floor too small, the editor on a plate without strips (same day, Kai's three screenshots).**
  - *Tower, 18.2 m square, 15 storeys* (drawn as a corridor with an 11.2 m core on the lane side; Kai's reference: a
    scissor stair at the centre, elevators beside it, the corridor round, homes round that). `_point_geometry`: where
    the `core_bay_m` square leaves strips under `min_home_depth_m`, the core is the scissor shaft with one row of
    elevators (6.8 × 5.4 m) and the strips may be `POINT_COMPACT_MIN_DEPTH_M` (3.8, a placeholder) deep. A third
    variant, `corners="sides"`: the homes beside the core take the plate's whole depth and the street and lane homes
    stand between them; `_solve_plate` tries it with the other two. `_stair_boxes`: a core no longer than the stair
    has the stair along it, a door at each end, a row of cars in front and, where the core is deep enough, behind.
    `_wide_deep` reads a home down the plate's side by its side wall. On that plate: 35 of 58 homes, four a floor,
    exits pass (24 before).
  - *Two exits above a walk-up.* `_egress_along` asked one exit of any floor under 150 m² and 60 people, whatever the
    height; now only up to `WALKUP_MAX_STOREYS` (3.4.2.1.(2) is two storeys, from recollection: the third is the
    walk-up's own declared placeholder). A 15-storey 7.6 × 19.3 m plate now fails its exits (two stairs 2.6 m apart).
  - *A floor too small.* `_assemble`: where a top floor's cores and corridors take `PLATE_WAY_SHARE_MAX` (45%, a
    placeholder) of the plate in a building over three storeys, the first warning says so and names the storeys the
    same floor area makes on the plate the setbacks leave; `plate.too_small`. No better plan is drawn: none fits.
  - *Block editor* (`editors/blocks.js`): `bandsOf` returns `loose` for a plate whose homes are not in a street and a
    lane strip (corridor across, walk-up, a strip over 12.5 m) and `size`, a new block's starting depth. There a
    program row reads "sized to its place", and a click or a drop takes the largest free place (`freeSpot`,
    `placeAt`). `fitGap`: a place on the plate's edge both ways has its window wall on its longer side (a home dropped
    on a 4.85 × 33.4 m side strip was sized 13.5 × 33.4 m and refused). Syntax-checked; not dragged in a browser.

## The site brought up to the tool of 9 Dec 2026

Kai: "there's been some changes to the tool, update the site". The words of the site pages (`ffm/ui/*.html`) now say
what the tool does after the 8 and 9 Dec work; the captures were not retaken (they were current, 5d278a1).
- **who-block.html** (planner): a scheme an architect sends (read against its district, siting rows, an outcome and a note
  per item drafted into a pre-application letter, a resubmission beside its earlier revision), what else to weigh
  (heritage and pre-1940 houses, park shadows, the Secured Rental Policy's facts), the levies, a block or a corridor
  drawn (up to 300 lots), the spreadsheet and the one-page PDF; layer C lit for a scheme (`cov.below_market_rental`).
- **who-households.html** (cohousing): layer E lit (the programs that fund a co-op's homes, Build Canada Homes first;
  none for a strata), a co-op or a strata asked, the group's table as the memo's `householdTable` (Home, Floor carried,
  Its share, A month; its count and income columns left out, empty without a run), shared rooms, what the month leaves
  out, the legal forms named and not compared.
- **who-house.html** (homeowner): layer F lit (a catalogue rate until a builder's), the rough cost, the downloaded
  summary with its checklist and who to consult; conversion still not read.
- **who-two-lots.html** (developer): layer E dimmed (`no_funders`), the money by tenure (`MONEY_LEAD`'s sale, rental,
  social). **who-supportive-housing.html** (architect): the pre-application package and Send to the city planner.
- **who.html** blurbs for the four; **how.html** #roles (the non-profit's three stops, the architect's three steps, the
  architect's sheet with a fourth for the money; the cohousing group's co-op programs) and the layer counts.
- **Counts on 9 Dec 2026**: A 161, B 2, C 7, E 14, D 4, F 8 = 196 rules (25 Nov: 176); new since are the R3, R4-1 and R5
  schedules (eight districts), `cov.design_guidelines.towers` and `canada.bch.coop_fit`. Districts: home.html's count
  52 (25 Nov's 44, `applies_to_districts` less `*` and `CD-1`), how.html's 50 (its 42 and the eight). Unverified: six,
  `bc.code_basis` (its 5 Dec version's construction types) joining the five.
- site.css: `.sit-table` under 520px (cells 8px, row labels on one line). Checked at 1440 and at 375 px (CDP, mobile):
  no page wider than the screen.

## The package printed on 11 × 17 sheets (9 Dec 2026)

Kai: "when i print as PDF. it should publish as 11x17 sheets i can print out on paper". This stands over the 34 × 11
sheets in "The architect's PDF is a pre-application package for the City" above. BCHFT's copy prints the same since
the same evening (Kai: "BCHFT too"; `bchft/README.md` has it).
- `preapp.js` CSS: `@page { size: 17in 11in }`. On the screen the pages still stand two to a `.spread` (34 × 11, flex).
  Under `@media print` a spread is a 17 in block and every `.pg` breaks after itself. The cover's white left page
  (`.cv-left`) is not printed, nor is a blank that only fills the last spread (`.pg.blank:last-child`; the page before
  it stops breaking through `:has()`). The blanks and colour fields before the dividers stay: page n of the PDF is the
  page numbered n, the contents' numbers hold, and the sheets printed double-sided, flipped on the short edge, face
  each other as the spreads do.
- The print notes (`paper.js` `exportPdf`, `printRun`) and the flow's last step (`preapp-flow.js`) say 11 × 17 sheets.
- Checked through headless Edge: every page 17.00 × 11.00 in; 602 Keefer St + 616 Princess Ave 33 sheets, 998 E 19th
  Ave 34 (its filler blank left off), 375 Glen Drive 35, 1010 Expo Blvd 35. Not checked: the print dialog itself.

## Less text in the sidebar, the group's output, the drawings' spacing, the stair that moves (9 Dec 2026)

Kai: "tooooooo much text in the sidebar. collapse or hide text where applicable", "afix spacing of dimension lines and
do a general graphics check", "allow users to change and rotate location of exit stair", "the fonts and text is quite
squished in some of the drawings", and for the cohousing output "a summary, followed by a checklist of what they need to
answer, and schematic plans they can handoff to the architect".
- **The sheet folds its explanations** (`fold-help.js` `foldHelp(root)`, called from architect.js `paint()` and
  `drawRail()`): a label's long note goes behind an (i) (`.fold-tip` / `.fold-note`), a long paragraph shows two lines
  and More (`.fold-clamp`), the questions left to confirm fold to one counted line (`details.qs-fold`), and who answers
  moves into the row (`.ask-who-said`). Warnings, errors and live lines are never folded. r11.js `limitsFold` folds the
  checks; the `.arch-then` line is one short sentence.
- **The group's output** (`memo/coop-front.js`, the cohousing planner's Summary panel, before the full read, which folds
  under `.cf-full`): 1 Summary (the figures, the routes and funding read in a line each, the cost a household), 2 What
  the group answers (a checklist ticked in this browser, `ffm.coop.done`; what the architect, the City or a funder
  answers folded under it; `checklistOf` drops an action's "Developer or architect:" head), 3 Schematic plans
  (homes-board.js `boardPlans(run)`: every floor of the homes board as drawn, without its controls), with the summary
  PDF, the package for an architect and Move the homes. `coopDocument(run)` is the same on paper (paper.js `summaryOf`:
  `_group-summary.pdf`; modes.js labels the button "Summary and plans PDF").
- **Two strings of dimensions** on the homes board (homes-board.js `canvasHtml`): the parts `off` from the lot, the
  whole a step (3.2 × the figures' size) further out, each figure the same distance outward from its line, a part too
  short for its figure stepped half-way out or, at a string's end, put past the end. The margins hold both strings
  (`band`), and the street's, the lane's and the neighbours' names move clear of them (`frame.dims`); a building's name
  goes on the side away from the depths' string. Block, courtyard and stair words stay level on a turned board.
- **The exit stair between a courtyard form's buildings moves and turns.** On the board it is a block (`STAIR_ID` -1):
  dragged along the courtyard and across it to either building's walkway, arrow keys and R, "Turn it" (its flights
  across the courtyard). `placeStair` is the page's twin of the engine; Use these plans writes
  `option.massing.between` `x_m`, `against`, `turned`, which `stair_between.courtyard_plan` reads (clamped to the faces;
  a turned stair needs the courtyard deep enough for its length and the walkways, else it is refused with the reason).
  `limits.r11_design` still writes the stair's figures only; since the section below, the page keeps where the stair was
  put when the form is read again. `layout.svg_plans_together` names the courtyard in the widest stretch nothing crosses at the name's height.
  `tests/test_stair_between.py` `CourtyardStairMoves`. Checked in the browser on a throwaway R1-1 courtyard run (dragged,
  turned, run again: the run kept it at x 8.5 m against the rear walkway, turned, exits conditional).
- **Words that read.** The stair's name is two-thirds of a flight's depth, or beside the stair where a flight cannot hold
  it. FIG 02's section looks 15 m past the lot (was 25) and puts a label over 28 characters on two lines (`tagLines`): on
  648 Keefer St its view box went from 130 × 20 m to 94 × 18 m, about 40% larger on the page.

## Each building's exterior stair drawn and moved, the stair kept on a re-read, the 3D's words (9 Dec 2026)

Kai: "keep the stair where it was put when the form is re-derived also it should show the stair location if selecting
exterior stair and open walkway", "in 3d, hide the outright as well", "with program selected, show the unis in text on
the surfaces like the R1-1 tool", and "remove the board pdf button from all the views that dont apply".
- **Exterior stairs** (r11 access "exterior", the default): `stair_between.exterior_plan` / `exterior`, called from
  `layout._solve_buildings` on every R1-1 form (one building too), put each building's stair where Lotwise's access.js
  does: beyond a 1.2 m open walkway on the face its upper homes open onto (a rear building's courtyard face only), a rear
  face's stair at the left end and a front face's at the right, `r11.stair_length` long. `L["exterior"]` {drawn, stairs,
  walks, faces, notes, spec}; `faces[key]` is where every upper home touches, so where a stair may go.
  `option.massing.exterior` {<building key>: {face, x_m, turned}} moves, sends and turns it; a turned stair past the lot
  line or into another building runs along the face again, said in the warnings. `svg_plans_together` draws the walks
  dashed and the stairs as switchbacks; a single building's plans sheet is now drawn there too (`sheets`).
- **On the homes board** (homes-board.js `B.ext`, ids `EXT_ID - i`, `placeExterior` the engine's twin, `setExt`,
  `bldOf`): dragged along the face or to the other face where `faces` allows, arrow keys, R and "Turn it"; Use these
  plans writes `option.massing.exterior`.
- **Kept on a re-read** (architect.js `writeOption`): the design read writes the stairs afresh, so the previous option's
  `massing.between` `x_m` / `against` / `turned` and `massing.exterior` are carried over on the same site. A courtyard
  stair turned in a courtyard the re-read made too shallow runs along the buildings again with a note
  (`courtyard_plan`), where before it was not drawn.
- **3D** (fig3d.js): no outright mass and no outright label (FIG 01's key drops it in 3D, `.leg-outright`); the program
  view writes each block's words on the walls that face the viewer (`faceText`, an affine map of the wall's plane, bold,
  the tone at 42%: `wallWords` "2 BED", with the home's id before it where the zone has one, a shared room's name, STAIR) and draws the exit stairs and walkways
  ("EXIT STAIR") of `layout.between` and `layout.exterior`, unturned forms only.
- **Board PDF** only in the manager's layout (app.css; `.for-board` in the formats note): no board reads the architect's
  sheet (developer, architect, homeowner, cohousing), the planner's reader or the operator's desk.
- `tests/test_exterior_stair.py`. Checked in the browser on a throwaway R1-1 courtyard run: the stairs on every floor and
  the walkways from floor 2, one dragged and turned, run again at x 7 m turned; on 648 Keefer St tested as R1-1, a
  changed home count kept the front stair at 1.5 m turned and the courtyard stair at 8 m.

## Choosing a site, faster (9 Dec 2026)

Kai: "selecting a site takes a hot second". Measured on a local copy of the web build, as an architect, on the three saved
sites:
- **One reading a site.** `selectSite` (files.js) clears `guide.reading` as soon as the new site stands, before the options
  load. It used to clear it after them, which threw away the reading the option's drawing had started, so the site was
  read twice (375 Glen Drive: two reads of about 0.9 s). The Option schedule's quiet read (`schedule.js` `fsrCap`) now
  waits a tick and asks only if the guide's own reading has not started; `guideReadSite` redraws its floor-area line
  (`[data-live="envelope"]`).
- **One layout a count.** `suggest.fit_to_plans` keeps each count's layout (`solved`): its bisection asks the same counts
  again (Glen: 15 layouts, 9 counts). Its output is unchanged on every saved site with the hash seed fixed.
- **The reading repeats.** `lot_reading`'s `yield.rule_ids` came from a set, so the height and FSR rules swapped order
  from one Python process to the next (string hashes are seeded per process). They are the storeys' rule, then the floor
  area's. Every saved option's run (84 files) and the readings were then the same under three hash seeds.
  `tests/test_reading_repeats.py` reads 998 E 19th Ave in two processes under different seeds. A new set of strings that
  reaches an output should be sorted or kept in order.
- **The engine's files** (`core/engine.js` `loadEngine`) are fetched all at once while Pyodide starts, not one after
  another once it has.
- Before → after, local: engine ready 4.0–4.6 s → 2.9–3.3 s; choosing 375 Glen Drive 2.4 s → 0.9–1.0 s, 1010 Expo Blvd
  1.3 s → 0.8–1.0 s, 998 E 19th Ave 0.4–0.6 s → 0.3 s. What is left is the reading itself in Pyodide (Glen 0.7–0.9 s,
  mostly `lot_reading`'s layouts) and Pyodide's own start.
- **The address lookup** (`core/api.js` `staticLookup`, `lookup.py` `lookup`; Kai: "still very slow at reading the
  site"). Every lookup waited 25 s for OpenStreetMap's sidewalks: overpass-api.de refuses this machine's network (its
  status page: "permanently banned", 9 Dec 2026), and from the browser the request hangs until it is aborted. 609 Heatley
  Ave took 25.8 s with the City's records in after 1.2 s. First the wait was capped at 4 s with a day's skip after a
  failure (c5b578e); the same evening Kai chose to cut the request ("cut it then"), so the sidewalks are the City's
  inventory only and nothing waits on OpenStreetMap. (Browsers that ran c5b578e keep a harmless `ffm.osm.walks.failed`
  in localStorage; nothing reads it.) The City's six requests before the surroundings are asked together. 609 Heatley
  Ave after the cut, local copy of the web build: 1.0 s to find it (every time), 0.3 s more to use it and read it, its 19
  sidewalks all the City's. Do not work round the ban with another public Overpass server. The Overpass
  fallback for a lot where the City has no streets still asks overpass-api.de; on this network it fails, and the plan
  draws a schematic context.

## One house question, each building measured, setback lines, rooms in the homes (9 Dec 2026)

Kai, on a cohousing courtyard form: "do the buildings on the lot stay" and "what do you want to do with the house" "are
redundant"; FIG 02's "envelope" string "should be measured for each individual building in this case"; "Setback lines
are also barely visible"; "add bubble diagrams showing diagrammatic programs in units like the homeowners plan views".
- **One question.** `fields.js` `intentAsked(site, val)`: "What do you want to do with the house?" is asked of a homeowner
  and a cohousing group, or wherever `intent` is answered; "Do the buildings on the lot stay?" is asked only where it is
  not (its `when`), since `lots.js` `syncHouses` sets `keep_existing_buildings` from the intent.
- **FIG 02 by building** (`figures/section.js`): where the cut crosses more than one building (`cutBlds`, `byBld`), the
  string under the ground is front yard, each building, the courtyard (or "between" past two), rear yard, each figure
  with its name under it in the longest form every building holds ("front building", "front bldg", "building", "bldg");
  the lot's whole depth is a second string under it (`ROW2`). One building: the yards and the envelope as before.
- **Setback lines** in FIG 01 and FIG 02: 1.6 px, 8-4 dashed (were 1 to 1.3 px, 4-3); in the section drawn over the masses
  and named "front setback" / "rear setback" at their tops. The legend reads "setback line", its swatch a 2 px dash.
- **Rooms in the homes** (`figures/home-rooms.js`, pure; `homes-board.js` `roomsHtml`): each home's block holds its rooms
  as bubbles, the day side (living at the window, kitchen and the door behind, where the home's name and area are
  written) and the night side (bedrooms at the window, the bath behind), each room its usual size against the others',
  in the laneway plans' tones (`ROOM_TONE`). A rowhouse has living, kitchen and its stair on the entry floor and the
  bedrooms upstairs, the stair at the same place on every floor. The window face (`windowFace`) is the one away from an
  open walkway along the home (the run's exterior or courtyard walkways), else its building edge. "Rooms shown" / "Show
  rooms" (`#hb-rooms`, localStorage `ffm.hb.rooms`, on by default) beside the floors; the key gains the room tones; the
  summary's and the handoff PDF's plans always draw them (`boardPlans`). Schematic: no walls, doors or windows, and no
  minimum is read from the bubbles. `tests/test_home_rooms.py` (its room checks run the module in node where node is
  installed).
- Checked in the browser on a throwaway R1-1 courtyard run (cohousing, exterior access, 8 homes): the questions list the
  house question alone; FIG 02 reads "front 4.9 | 10.1 building | 14.7 courtyard | 7.5 building | rear 0.9" over "lot
  38.1 m"; the gallery homes face away from the walkways; the switch hides and restores the rooms; the summary's three
  floor plans carry 43 room bubbles. On that run the memo's FIG 02 card was not shown in the cohousing tabs, so the
  section was checked by drawing `figSection` from the run at a readable size.

## Homes numbered, shared rooms as bubbles, no month, the group's summary a part a sheet (9 Dec 2026)

Kai: "for the cohousing, label by unit.. it is currently unclear which unit belongs to which"; "also show common spaces in
the same way, overall space and then bubble diagram"; "also hide the by month cost"; "In the printable summary, spearate
the checklist to a separate sheet. add the area schedule showing the shared spaces and include the shared areas' breakdown
in cost of construction also the "ask someone" tags feel redundant. Do a UX UI pass on the export".
- **Home numbers** (`homes-board.js` `numberHomes`, called in `load`): building by building, each from its lowest floor up,
  a floor's homes front to back and left to right; a home over several floors (`z.home`) one number; homes on the tray
  after. `z.no` is the page's, never in KEEP, so it never reaches the option; `putAside` and `place` carry it, so a moved
  home keeps its number. Drawn by `tagHtml` (an ink disc `.hb-no` with the figure, then the kind and the area, the area
  dropped first where they do not fit) in the home's tag bubble, or in its middle with the rooms off; said in the block's
  aria-label, the selection line and the tray ("Home 3 · …"). A home drawn with its rooms has an ink outline
  (`.hb-b.rooms > rect`, before `.hb-b.sel` so a picked or wrong block still restyles).
- **Shared rooms as their rooms** (`figures/home-rooms.js` `sharedRooms(z, face, label)`, `SHARED`): a common room is a
  dining room and a lounge at the window, a kitchen, the entry and a WC behind, its name and area in the dining room; a
  guest room a room and a bath; a workshop a room and storage; anything else one room. One bubble a room carries the tag
  (`r.tag`); the board draws `amenity` and `other` blocks this way (`isShared`).
- **No household month**: `monthly_cad` is still worked out (`cohousing.household_split`, the pro-forma's `by_home`, the
  front sheet's `monthly_range`) but no screen, paper or memo.md says it: `proforma.markdown`, `memo.view_amount` and its
  twin `viewAmount`, answers.js `householdTable`, cohousing.js's card, coop-front's money line. The co-op sheet no longer
  asks the down payment, rate and years (figures already on an option stay on it); the month's placeholder line is gone.
- **The cost by what the floor holds** (`cohousing.cost_by_area`, in `run.cohousing.cost.by_area` with `per_m2_cad`): the
  homes' own floor, each shared space in the new building with a room (`no_room` rows have no floor and no cost; the house
  kept as the common house is not in it), and the rest ("Halls, stairs, walls and floor not yet given a use", `REST_WORDS`),
  at one cost a square metre, the rounding to the largest row so the rows add up to the total to the dollar.
  `cost.shared_cad` is now their shared rows (only the spaces with a room, where the rooms are known), else as before.
- **The group's summary** (`memo/coop-front.js`): on screen the summary folds "Areas and cost" (`areaTable`: each home by
  its number on the plans from `boardPlans(run).homes`, each shared room as the plans draw it (`.shared`), the spaces with
  no room yet, the rest of the floor area, the total; `costTable` from `by_area`; `householdTable` with each kind's home
  numbers). The checklist shows a status only where it says more than "open" (`saysMore`: no "Uncertain" / "Ask
  someone"); whom to ask is in "What to do"; the others' items are grouped under who answers them (`byWho`). The PDF is a
  part a sheet (`section.sheet.new { break-before: page }`, a running head on sheets 2 to 4): 1 the summary with each
  household's share and the note on what this is; 2 the areas and the cost; 3 the checklist, the group's then each
  other's under its head, no who column; 4 the plans two across (330 px high in print) with the key in an odd count's
  empty cell. At letter width (710 px, 939 px a page) on the test run the four parts measured 825, 933, 1,111 (two
  pages) and 932 px.
- Checked in the browser on a throwaway R1-1 courtyard run (cohousing, exterior access, 8 homes, the four shared spaces):
  homes 1 to 5 in the front building and 6 to 8 at the rear, the same with the rooms off; the common and guest rooms as
  bubbles; picking home 1 reads "Home 1 · 1 bed · …"; the area schedule's 515.9 m² of homes and 64.7 m² of shared rooms
  make the 580.6 m² tested, and the cost rows add up to $3,788,899. The PDF was checked as its HTML with the print rules
  on at letter width, not printed through Edge (the sandbox stopped the page's document from reaching a local file).
  `tests/test_units_numbered_export.py`.

## A plain-words pass on the site, the tool and its memos; How it works cut to its diagrams (9 Dec 2026)

Kai: "/humanizer review all the text on the site and the tool and outputs it creates. Rewrite artificial sounding text.
Consult with architects and planners as needed", then "also have a separate graphic designer review the website. There
still appears to be too much text in 'how it works'". Three AI role-plays read the work (an architect and a city planner
on Sonnet, a graphic designer on Opus, each model Kai's choice); never quote or credit them. Every fact was kept; rule
JSON was not touched (its text is in the versions and the fingerprints).
- **The engine's and the page's words** (twins kept equal): `memo.finding_item` (status · title. finding, the program not
  said twice) and ": " in place of " — " in memo.md's lists and sources; one disclaimer in memo.py, memo.js, paper.js and
  preapp.js ("A feasibility screen, not legal, planning or funding advice…"); `checks.entry_words` / answers.js
  `entryWords`; "Options: more storeys…" and "Still to settle:" (memo.py, answers.js, proforma.py); "make an enquiry to the
  City about…" (checks.py, laneway.py); "…is for the City to say" (planner-policy.js); "20% of floor area at 20% below"
  spelled out; "from memory" for "from recollection" where a person reads it (area.py, fire.py, engine.py's fallback,
  util.js, guidelines.js); the homeowner's pass is "Within the rules" (`PLAIN_STATUS_WORD`) and plain.js says "What the rules
  say about your lot" with no "read here"; architect.js varies "is a fine answer". Pins moved in test_planner_third_pass,
  test_preapp, test_user_tests_2026_11_23 and test_generalist.
- **The committed memos** were rewritten with `python -m ffm memo --out <run>` for the seven runs (not
  `375-glen-drive/first-run`): memo.md, memo.html and memo-short.md only; ledgers and fingerprints unchanged.
- **how.html**, after the designer: a jump list under the hero (five sections); "The page in six lines", the "Three
  stops" section, the unknowns box and the six layer item lists are gone; the inputs diagram's bands are names; the logic
  diagram is open (no fold) with four person nodes in a row for the calls people make; the six layers are one table
  (`.layers-table`, each cell the layer's rule count, what it holds and, in amber, what is not yet checked; F has its own
  `.when-f` row); the roles are one table (`.roles-table`: the page each opens on, its status words, funders); the lanes are
  unfolded. At 1440 the page went from 8,290 to 7,515 px with nothing folded.
- **The other pages**: case.html (the BC Housing check named in its link, the placeholders said once in the hero caption,
  the memo row's sub one line, R1 and R3 without a repeat of answers 3 and 4, R2 cut, the two more sites as short cards
  with 54.6 / 22.7 / 22.7 as home has it); home.html (the hero and drawing captions trimmed, the district count moved to
  how.html's layer A cell: 52 districts, 50 from the City's PDFs, RM-1 and RM-1N from a referral report, two CD-1 by-laws);
  the role pages' last two diagram nodes are short labels and their lists carry the detail; who-block's schematic caption
  sits under its drawing (`.sh-cap`) and what it leaves out is a list (`ul.sit-not`, kept as `class="sit-not"` for
  test_walkthrough_fixes); the role pages' section headings end in a period as the other pages' do.
- **The homeowner captures retaken** (same day, Kai: "Yes, retake them"): `shot-375-homeowner.png` (home, 456 × 432) and
  `shot-homeowner.png` (who-house, 472 × 442 with 5 px round the panel) are day captures at 2x of `#plain-front`, the panel
  as it is since its lead was shortened (ad48163: the sentences, the two buttons, the note; the open items are in section 3
  under it), mapped to the night as "The captures at night" says; their tEXt says so. home.html's and who-house.html's
  widths, heights, alt text and home's caption follow, and site.css's 452 px plain column is 456. The capture showed
  `verdictSentence` (plain.js) telling an owner of 998 E 19th Ave the building is over the zoning, "the list below says
  which limit", while Council had rezoned the lot and no open item lists a limit: with `by_rezoning` "approved" and
  `option.rezoning_approved_on`, an outright "no" now reads "As drawn, this is more than the lot's RM-1 zoning allows, and
  Council rezoned the lot for it on 25 Jul 2024. You still need a permit." (still never "approved").
- **After e3355cb** (three stairs a floor, the same evening, which redrew 998 E 19th Ave's plans and left its memos to this
  pass): the seven memos were regenerated again, so 998's read 67 of 105 placed and a 71% gap; `shot-homeowner.png` was
  retaken to read 67, and case.html's R2 paragraph says "from R1's 71%".
- The role pages' H1s keep the shared hero size.

## The money counts every building; a household's month back, over 40 years (9 Dec 2026)

Kai, on the month hidden above: "the monthly numbers seemed high"; "If split over 40 years for that previous test case,
what would it show"; "it still feels really high..."; then, on the count below, "Yes, fix it" and "add it back in".
- **Every building's homes** (`proforma.placed_units`): the pro-forma counted the homes on the main layout's floors only,
  so a courtyard or side-by-side form was priced on its front building (the 8-home courtyard test: 5 homes, rents
  $127,380 against $202,848, a $2.6M gap against $1.9M). It now walks `layout["others"]` as `cohousing.drawn_homes` does;
  `layout.units_placed` already summed the buildings. A household's share was never affected (it is by floor area).
- **The month is back** everywhere it was: memo.md (`proforma.markdown`), `memo.view_amount` / `viewAmount`, answer 4's
  household table, the cohousing card, the group's summary and PDF (`coop-front.js` money line and household table), and
  the co-op sheet's "A household's month" (down payment, rate, years). `cohousing.HOUSEHOLD_YEARS` is **40** (was 25), a
  placeholder: a loan on the whole building can run that long, as the screen's own debt test does (f.mortgage); a
  household's own mortgage usually runs 25 to 30, and the words say so. The rate is still f.mortgage's 6.19%, the
  banks' posted five-year rate, said as such ("a lender usually offers less"); the group's own rate replaces it.
  `cohousing.month_placeholders(terms)` and the page's `monthTerms(t)` (cohousing.js, used by answers.js and
  coop-front.js) say what the month rests on.
- Why the figures run high, for the record (the 8-home courtyard, 580 m² on R1-1): about $6,533 a m² all in before land
  (the Province's Class D $4,693 a m² for quadplexes and townhouses, the BCPI 1.031, soft costs 25% and contingency 10%,
  both placeholders); the posted rate (the lowest advertised five-year fixed was about 4.34% in late October 2026, a
  broker's figure, not in the rules); and homes drawn larger than asked, because the plans fill the floor area tested
  (one-bedrooms 48 to 65 m² against 38, two-bedrooms 82 to 96 m² against 65). One-bedroom $387,137, two-bedroom
  $617,738: $1,730 and $2,760 a month over 40 years at 6.19% (they were $2,017 and $3,218 over 25).
- Checked in the browser on a throwaway run of that courtyard: the summary's table and money line, the card, answer 4
  (money read per household), the co-op sheet's three fields and the PDF's HTML all show the month and its terms.
  `tests/test_units_numbered_export.py` `TheMoneyCountsEveryBuilding`; `tests/test_cohousing_fixes.py`.

## Each home in its colour, as the R1-1 tool tags its units (10 Dec 2026)

Kai: "/impeccable polish how these look" on the cohousing homes board, then "show units by colour code and a small
annotation like the R1-1 tool" (Lotwise: each unit tinted, a coloured "U1" chip at its top left, "1 bed / 1 bath, ~83 m2"
beside it).
- **Colours** (`homes-board.js` `HOME_COLOURS`, `homeColour(no)`, `homeWash(no, t)`, `chipInk(hex)`, all exported): the
  R1-1 tool's eight by the home's number, its teal and rose a shade off so the chip's figure reads at 4.5:1 or more,
  white or ink chosen by contrast. A home's rooms take `ROOM_WASH` (0.2 of the way from white), the block round them
  `FRAME_WASH` (0.5), a home with its rooms off `BLOCK_WASH` (0.32); a stair in a home stays grey.
- **The chip** (`chipHtml`): "U1" at the home's top left as the page shows it (`CORNER`, `RIGHT`, `DOWN` by the board's
  turn), and beside it the longest of `homeNotes` that fits ("3 bed / 2 bath · 110 m²"), haloed in the home's wash. Room
  names under the chip move below it, or are left off under 0.44 m. With the rooms off the chip is a size up and the
  kind and area sit under it. `homeWord` is "U1"; the summary's area schedule and household table use the same chips
  (`coop-front.js` `chip`), and the key lists each home in its colour with its note (`homeKeys`; the room-type tones
  left the key, but for "Stair in a home"). The door's room is named "Entry".
- **Words level on a turned board.** The old tag was a group turned back by -T, and `upright` (figures/common.js) reads
  only each word's own turn, so it turned those words again: the tags printed upside down on a board turned 180°. Each
  piece now carries its own turn. `upright` also turns a word set on its middle (`dominant-baseline` central) about its
  own y, not 0.35 of its size above it, which had moved the dimension figures off their lines.
- **The drawing:** the exit stair has treads, its name beside it at the rooms' size (0.62 m, was 0.8); the dimension
  figures are 0.8 of the street's size; a short end part's figure stands past the whole's string (a 0.92 m rear yard's
  figure had crossed the lot line's extension); a bedroom reads "Bedroom" only where that is near "Bed"'s size; the
  shared rooms' bold names keep a margin; "No room on floor 3" (it said "the floor 3 floor").
- Checked in the browser on throwaway runs turned 0°, 90°, -90° and 180° (each chip at its home's top left, no word
  tilted or upside down, rooms on and off), a common room and a guest room placed from the tray, the summary's
  tables and plans, and the PDF's HTML. A lot whose frame bearing was changed by hand put the courtyard across the lot:
  that test site was wrong (the parcel's outline turns with the bearing), not the board. `tests/test_unit_chips.py`.
- Not done: the section and the 3D view do not colour the homes yet (done the same evening, below).

## The section and the 3D view in the homes' colours (10 Dec 2026)

Kai: "yes fix the section and 3d", after the homes board had coloured each home.
- **One numbering for every drawing.** `figures/homes.js` (pure) holds the colours, `homeWash`, `homeInk` (the colour at
  42%, a home's words on its `PROGRAM_WASH` 0.5 wash, 4.5:1 or more for all eight), `chipInk`, `bedBath` and
  `homeNumbers(buildings)`, which the homes board's `numberHomes` now calls. `layoutHomes(L)` numbers the run's own plans
  the same way (the main layout and `others` by `building.index`; cached per layout), so a home is U3 on the board, in
  FIG 01, FIG 02 and the 3D view. `homes-board.js` no longer exports the colours: `memo/coop-front.js` imports them from
  `figures/homes.js` (`test_ui_modules`' parser does not read `export { … }` lists).
- **FIG 01, Program on.** The 3D view's blocks take the home's wash and "U3 · 3 BED" on their walls in `homeInk`; the
  plan's ground floor takes the washes and a level "U1" at each home's middle, and the plate's size label gives way
  (it lay over U1 and U2). The key (`programKey` in cards.js) lists each home "U1 · 3 bed / 2 bath · 110 m²" in its
  colour up to `KEY_HOMES` 12, else one entry for the range, then the other blocks' tones.
- **FIG 02.** `figSection(m, fs, ctx, program)`: with a layout, `programCut` cuts every building's floors where the
  section crosses them, each home in its wash with "U4" once over all its floors, the other blocks in their tones, the
  outlines stroked again over the cut. It cuts the program when FIG 01's Program is on, and always for the homes board's
  people (`homesView(run)`: `archBoard()`, a layout, not a laneway house), whose Section sits beside their homes.
- **"In 3D" in Homes and drawings** is now the group's own 3D (`data-fig="homes3d"`, `homes3dSvg`: `fig3d` with Program
  on and shadows off, `HOMES3D` its own azimuth and tilt, `wireOrbit(svg, view, draw)` shared with FIG 01) in place of
  the plans sheet's oblique stack, which drew every home in one blue. CSS shows it only on that view of a
  `.coop-draw` panel; `showDraw` refits on "axon" as on "section", since it is measured while hidden.
- Checked in the browser on a throwaway 6-home courtyard run (R1-1, exterior stairs): the 3D view's walls U1 to U6,
  the key's six homes, the section's U2/U4 front and U5/U6 rear, the plan's U1, U2, U5 level, no console errors.
  `tests/test_unit_chips.py` (`EveryDrawingOfTheHomesHasTheirColours`, `EveryDrawingNumbersTheHomesAsTheBoardDoes`).
- Not done: the 3D view's words and the section's labels are small at the default zoom (about 7 to 12 px); a turned
  plate's 3D blocks are drawn but not checked on a turned courtyard; the group's PDF has no 3D or section.

## The final presentation as a page (13 Dec 2026, the course's final submission)

The brief for the final submission (due by the end of Sun 13 Dec 2026, by email): a link that opens the tool, the
repository's link, and the final presentation as a web page in a public repository, with a narrative so it reads
without a presenter (title, short description, demo video, tool link, diagrams and images). Kai chose: the page lives
in this repository and kailisun.com (a Wix site) links to it.
- **The page** is `ffm/ui/presentation.html`, in `SITE_PAGES`, published at `…/presentation.html`; home.html's footer
  links to it ("The final presentation"). It is the final review's deck of 10 Dec 2026 (fifteen slides,
  `02 A2\05 final presentation\First Read - final review.pptx`) in its order: who it is for, the logic, the four cases
  (homeowner, cohousing group, architect to city planner, non-profit), the evidence on 375 Glen Drive, the limits, the
  close. The words are the slides' and the speaker notes', cut short. The diagrams are the site's own, as live HTML and
  SVG: the four situation drawings (`<!-- thumb:…:start -->` in who-house, who-households, who-block and
  who-supportive-housing), each situation's flow (`figure.pipe-sit`, without its caption), and how.html's twelve steps.
  Its own styles (`.pp-*`) are a `<style>` block in the page, so site.css was not touched. It was written by a scratch
  script that pasted those pieces in; the page is the record, so a change to a situation's flow does not reach it.
- **`ffm/ui/media/`** holds what the page plays: four recordings (`case-homeowner`, `case-cohousing`,
  `case-architect-planner`, `case-bc-housing`, each `.mp4` with a `.jpg` poster and a `.vtt` captions file) and the
  homeowner's three summary pages as JPEGs. The first three recordings are the deck's own files, unchanged; the fourth
  (the 375 Glen Drive demo) was re-encoded from 47 MB to 20 MB with CapCut's ffmpeg (`h264_nvenc`; that ffmpeg has no
  libx264). About 56 MB in all. The captions are the voice-over scripts at their times
  (`02 A2\03 presentation\First Read - final review - voiceover script.md` and the 375 Glen Drive demo's): the voiced
  captures run 1.2 s and 0.5 s behind the scripts' times, the architect-to-planner one has no sound so its captions
  are on by default, and the fourth's cues sit at the top because it has captions burnt in at the foot.
- **Serving and building.** `server.STATIC_PATH` serves `media/*.mp4|vtt|jpg|png` (and a recording or a captions file
  from nowhere else); `STATIC_TYPES` has both types. The local server sends no byte ranges, so a recording plays but
  does not seek there; GitHub Pages does both. `pages.build` copies `media/` whole.
- **Addresses.** The homeowner and cohousing recordings show two house lots' addresses that were not in the
  repository before. Kai was asked and chose to publish all four recordings as presented (13 Dec 2026). This does not
  change the rule for other private lots: they are still described, never addressed.
- **Figures.** The page says 197 rules (the rule ids on 13 Dec 2026; the deck says 196) and "1,500 and
  more" tests (1,542 then). `tests/test_presentation_page.py` keeps the page's rule count equal to the rule list, and
  checks that every file it names exists and is served, every recording has a poster and ordered captions, every jump
  lands, and the static build carries the page and its media.
- **The home page borrows three things from it** (13 Dec 2026, the same evening: Kai asked whether the presentation
  should replace the home page, and chose to keep the home page and add these). (1) Under the hero's form, "Watch it
  run on 375 Glen Drive" (`.hh-watch`) jumps to `#watch`. (2) `#watch`, after `#found`: the fourth recording
  (`media/case-bc-housing.*`) in a `figure.clip`, with `preload="none"` so a visitor who came to type an address
  fetches only the poster. Its caption says it was recorded in the BC Housing check with the rules as of 27 Nov 2026,
  because that tool's screens and figures are not the ones the address box opens. (3) `#checked`: the presentation's
  evidence table (`.proof`, the readings as `.rd`) and, beside it, the rezoning miss traced in three figures
  (`ol.trace`), each a committed ledger's: `first-run` fails `cov.family_units` at 24.5% against 35%, and
  `as-proposed` passes `cov.dtes.family_units` at 29.0% against 25%. Its button opens the two runs side by side. The
  home page states no second rule count. The styles are in site.css.
  `tests/test_home_recording.py` keeps the two tables' rows equal, the figures equal to the ledgers, and the recording
  waiting for play. Smooth scrolling does not run in the Claude app's browser pane, so a jump to `#watch` is checked
  there with `scroll-behavior: auto`.
- **The site's rule counts brought up to 197** (13 Dec 2026, Kai's yes). home.html and how.html had said 196 since the
  evening of 9 Dec, when `cov.r1_1.laneway_house` made layer A 162 (B 2, C 7, D 4, E 14, F 8 as before). Both now
  say 197 and how.html's layer A says 162; its six not yet checked are the same six. `tests/test_site_rule_counts.py`
  keeps every count a site page states equal to `server.list_rules`, how.html's count per layer and its "six"
  included, so a new rule fails a test until the pages say it. "Counts on 9 Dec 2026" above is the count before
  that rule.

## Rules from the assignment brief (binding)

- Ask permission before using anyone's documents or data.
- Never put confidential drawings, client information or personal data in this repository or in an
  AI tool without permission. Everything here now comes from public City of Vancouver documents;
  keep it that way. Real practitioner sites are run locally and only shareable substitutes are
  committed.
- Credit practitioners in the README with their consent.
- The repo stays public where data allow.

## Known placeholders (say so, do not silently "fix")

- `sites/998-e-19th-ave.json`: red pine DBH 40 cm (species named in the referral report, diameter
  not); `in_transit_oriented_area` left null on purpose until the City's TOA map is checked.
- `options/*.json`: setbacks 3.7 / 6.0 / 3.0 m assumed; rent tiers and accessible units null in the
  as-approved option; the what-if option is hypothetical and labelled as such.
- Room widths along the window wall (`ffm/rooms.py`, 8 Dec 2026): dimensions.com's typical layouts, not minimums; the
  0.15 m of wall a room is First Read's own.
- RM-1 outright figures (FSR 1.20, 10.7 m) are cited from the referral report; verify against the
  consolidated district schedule when convenient.
- District schedules (16 Nov 2026, `rules/a_zoning_district.json`): RT-3 is read from Kai's saved PDF
  (`inbox/`, `source.verified: true`); the RT family (RT-4 to RT-11 bar RT-9), RM-3 and RM-3A are typed
  from recollection (`source.verified: false` plus a `verify` sentence) and raise `coverage.schedule_unverified`
  in `engine.summarise` until a person confirms them against the PDF. Districts not entered read "not assessed";
  CD-1 sites carry `cd1_bylaw_number` from the lookup.
- Each site picks its own schedule (17 Nov 2026): a CD-1 rule carries `applies_to_cd1` (the CD-1 number) and matches only
  a CD-1 site with that number (`site.cd1_bylaw_number`, else the number in "CD-1 (819)"; `rules_loader.cd1_number`,
  `district_of`, `Rule.applies_to_site`; in the page `cd1Of`, `districtOf`, `appliesHere` in `fields.js`); a CD-1 with no
  number matches none. `propose confirm` writes a CD-1's clauses that way (`cov.cd1_<n>.*`). A district or CD-1 not in
  the stack says so ("No I-2 schedule in the rules", "CD-1 (9999) is not in the rules", "A CD-1 site with no CD-1
  number"). RM-4 is now read from Kai's October 2026 PDF (multiple dwelling: FSR 1.45, 3.00 for 100% social housing
  `max_fsr_social_housing`; 10.7 m, the Director's 19.9 m for social housing `max_height_m_social_housing_variance` →
  conditional; yards 6.1/2.1/10.7 m `cov.rm4.setbacks`); the recalled 0.75 was wrong and RM-4N, not in that PDF, is out.
  CD-1 (819) (375 Glen Dr / 1015 E Hastings) is from the draft by-law in its referral report (`inbox/rr5.pdf`,
  `verified: false`, `unverified_because`; FSR 6.90 on the fixed 2,134.4 m², `fsr_site_area_m2`; 51.0 m).
  The City posts no PDF for CD-1 (819) (its CD-1 index lists 1015 East Hastings Street with no link), so it stays unverified.
  CD-1 (324) (By-law No. 7248, consolidated to No. 14009, 23 Apr 2024, `inbox/cd-1(324).PDF`, verified):
  `cov.cd1_324.floor_area` caps the residential floor area by sub-area (s.6.2 Table 1a: A 19,300 m², B 23,600 m²;
  `sub_area_residential_floor_area_m2`, read against `site.cd1_sub_area`, uncertain where it is not recorded) and
  `cov.cd1_324.outright_height` is 91 m (s.7.1). `sites/1010-expo-blvd.json` carries `cd1_bylaw_number` 324 and
  `cd1_sub_area` "B" (read off Schedule A), so Expo's outright answer is now assessed; its committed runs and `case.html` still
  say "not assessed" until they are regenerated. The checks read every schedule through `checks.fsr_limit` / `height_limit`
  (tenure, site-size tables, social-housing and rental figures, the Director's discretion as conditional, formula increases,
  unit caps, a sub-area's fixed floor area); the suggester takes its figures from them.
- Twelve more schedules read from the PDFs Kai saved into `inbox/` (17 Nov 2026; October 2026 consolidations, R1-1 June
  2026), 46 rules, all `verified: true` with `read_from` pages, written by a generator that found each clause's page in the
  extracted text: RM-3 (FSR 1.00 plus the formula increases, `fsr_increases` → uncertain above 1.00; 36.6 m; replaces the
  recollection rule, whose 10.7 m was wrong), RM-3A (3.00 and the Director's 19.9 m for 100% social housing), RM-5 family
  (`cov.rm5*`: 1.00, the Director's 1.50 / 2.20 / 2.75 as conditional, `narrow_site` caps; RM-5D 7.00 and 58.0 m with social
  housing), R1-1 multiplex (1.00, 8 homes rental / 6 otherwise, 11.5 m and 3 storeys), C-2, C-2B, C-2C, C-2C1 (a rental
  mixed-use building 3.50, 3.70 on a big corner, 19.8 m and 6 storeys; other tenures 0.75 with the Director's 2.50 / 2.50 /
  3.00 / 3.00), C-2A (3.50 rental, 2.50 other, 23.0 m, 27.5 m in a transit-oriented area), RR-1, RR-2A, RR-2B (rental only;
  `fsr_table` rows by site area, depth and a corner's frontage; RR-2B 3.00 and 27.5 m for social housing) and RR-3A, RR-3B/3C
  (2.40 / 3.40, the Director's +0.10 only on a big corner, 920 m² minimum). Side yards that apply only beside an R district
  are left untested (the site does not record its neighbours). The tool reads social housing and secured market rental as
  rental tenure. Only the RT family (bar RT-3) is still typed from memory.
- Also 16 Nov 2026: `bcbc.exits` (`rules/d_design_standards.json`, `verified: false`) is read by `layout.egress`
  into `L["egress"]`; `option.sprinklered` switches its limits. `option.massing` {anchor, dx_m, dy_m, rotate} and
  `site.front_face` {street | side | edge} place the mass and turn the lot (`massing.place`,
  `boundary.oriented_ring`; the page applies `lot.orientation` to the stored context). `option.layout.extra_programs`
  [{label, area_m2}] are the architect's own blocks (kind `other`). `suggest()` takes `mix_shares` and returns
  `envelope`, `mix` and `candidate_note`. An issue note carries `name`.
- Area-plan family target (17 Nov 2026): `cov.dtes.family_units` (`rules/c_city_policies.json`, `verified: false`, read
  from the 1015 East Hastings referral report, not the Plan) is the Downtown Eastside Plan's 25% two-bedroom-plus
  target; it applies only where a person set `site.area_plan` to `downtown_eastside`, leaves `option.supportive_units`
  out of the count (`exclude_supportive_units`), and the city-wide `cov.family_units` then reads not applicable
  (`checks.AREA_PLAN_FAMILY_TARGETS`, `tests/test_area_plan_family.py`). Neither field is in `FIELDS` yet, so the page
  has no input for them. Third case study: `sites/375-glen-drive.json` with
  `options/375-glen-drive-as-proposed.json` (the referral report's figures; the report PDF is `02 A2\rr5.pdf`, outside
  the repository) and the run in `outputs/375-glen-drive/as-proposed/`.
- `rules/f_assumptions.json`: soft costs 25%, contingency 10%, operating $6,500 and reserve $600 per unit,
  are declared placeholders (`placeholder: true`; the RGI income at half the fund's limit is overridden by
  `f.rgi_rents` from 1 Dec 2025); the hard-cost base
  is a 2- to 4-unit catalogue figure; bachelor, one-bedroom and three-bedroom rents are null until typed from
  the CMHC data tables.
