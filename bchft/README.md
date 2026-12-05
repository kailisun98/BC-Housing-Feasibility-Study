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
