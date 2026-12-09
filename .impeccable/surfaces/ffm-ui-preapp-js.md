---
version: 1
slug: "ffm-ui-preapp-js"
primary_target: "ffm/ui/preapp.js"
related_targets: ["ffm/ui/paper.js"]
---

# The architect's pre-application package (preapp.js)

Scope: the PDF the architect's layout prints ("Pre-application PDF"), built by `preappDocument(run)` in ffm/ui/preapp.js
and opened through paper.js, and the small dialog that asks for the office and the project's team before it prints.
Mode: Read (a City planner reads it to understand the proposal and answer its questions; the architect signs it as theirs).
World: the precedent's, a practice's Preliminary Project Inquiry to the City of Vancouver (that office's document, kept
outside the repository), carried into First Read's own type (IBM Plex Sans 300 display) and its signal blue for the field.

Audience and job: the planner at the City who triages an inquiry (what is the site, what is the zoning, what is proposed,
which route, what is asked of staff) and the architect who submits it under their own office's name.

Kai's answers (8 Dec 2026): the office's identity on the cover and the running feet, First Read only as a one-line credit
with the disclaimer; the Project Overview in three columns (existing, permitted, proposed); reviewers Opus (an architect
who would submit it, a planner who would review it; AI role-plays, never quoted or credited).

Constraints: nothing about the office or the team is written to the option, the run or the repository (kept in this
browser only); the money is not printed; every figure is the run's; the tool is not affiliated with the City.

## Direction contract (8 Dec 2026: the package as the precedent's spreads)

THESIS: The package is a set of 11 x 17 landscape pages bound two to a spread, as the practice's own inquiry is: a single
cover, then numbered pages in pairs, each section opened by a field-and-title divider, the planner's questions answered in
the order they ask them. It refuses the screening report: no status board on the opening pages, no tool branding in charge.

OWN-WORLD: White paper, IBM Plex Sans 300 titles at presentation size, a ruled running head over each page with the section
on the outer edge, the running foot with the office on the left page and the project on the right, the signal blue field
(#2a6fb8, white type) for the cover and the dividers, hairline-ruled tables, drawings to Kai's conventions (north arrow
bottom right, thin dimensions pulled right and down).

STORY: The planner opens the cover (the project, the address, the document, the date, the office), turns to the team and the
letter of intent, the contents, then the site and project overviews side by side with the lot as it stands, what its zoning
permits and what is proposed in three columns, then the site in context, the proposal and its rationale, the relaxations
and the questions for staff, and the plans and the clauses as appendices.

FIRST VIEWPORT: The cover, a single 17 x 11 page: the signal field at its right with the project name light and large, the
address, a rule, "Preliminary Project Inquiry", the date, and the office's name (and logo where given) at its foot; the
building in its block on the white at its left.

FORM: seed: none (pinned). Kai: "lay it out like two 11x17 pages side by side like the precedent"; the order and the pairings
are the precedent's (Project Team | Letter of Intent, Table of Contents, 1 Introduction: Site Overview | Project Overview, 2
Site Context & Analysis, 3 Preliminary Proposal, 4 Appendices: Floor Plans). Signature: the PDF page is the 34 x 11 spread,
each half numbered and footed as the precedent's are.

FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance
