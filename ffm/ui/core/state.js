/* Where the page runs and what it remembers while it is open. Every object here is mutated in place by the modules
   that use it (an ES module cannot reassign another module's binding), so they are const and shared by reference.
   The walkthrough's `tour` and FIG 01's mass placement `mass` are local to tour.js and figures/cards.js. */

/* The static build (GitHub Pages): `python -m ffm pages` sets window.FFM_STATIC before the modules load, and
   core/api.js then reads data files and runs the engine in the browser. Null under the local server. */
export const STATIC = window.FFM_STATIC || null;

/* The files, the run on screen, the mode and the rules. */
export const state = {
  sites: [], options: [], rules: [],
  siteId: null, optionId: null,
  site: null, option: null,
  siteDirty: false, optionDirty: false,
  run: null,            // the last /api/run response
  runs: [],             // past runs for the site
  compareRun: null,     // run_id to diff against on the next run
  step: 1,              // the step the reader is on, for the step bar
  revisions: new Map(), // run_id -> "R1", "R2"…: the memo's revision on its site
  mode: "manager",      // who is reading: manager, architect, reader, operator (setMode); the memo's tab is memo/tabs.js's
  issues: [],           // the site's issue notes, from the local server
  sent: null,           // a memo someone sent, opened from a link or a file (send.js): {made, source, runId, …}
  sentRevisions: new Map(), // run_id -> the revision its sender gave it ("R1", "R1a"), kept over noteRevisions
};

/* The architect's layout with the money in it (8 Dec 2026, Kai: "match the developer view UX UI with the architect's
   view but with the financials included. Remove the 'Does it fit the funders' areas as this does not apply"): the
   developer works on the architect's sheet and reads the architect's parts (roles.js gives the role mode "architect"),
   with a fourth step for the money (architect.js) and a Money part in the memo; no funder is asked or answered.
   The homeowner too (8 Dec 2026, archHome below): their money is the building's rough cost, and no funder is sought. */
export const archMoney = () => state.mode === "architect" && (state.role === "developer" || state.role === "homeowner");

/* The homeowner on the architect's sheet (8 Dec 2026, Kai: "Make the homeowner flow match the UX UI of the redesigned
   flows we made"): the map and the stepped sheet in plain words, a fourth step for a rough building cost (archMoney's,
   read as roles.js money "cost"), and the architect's parts with the plain-words summary leading the first and the
   homes board in place of the block editor (memo.js), as for the cohousing group: blocks an everyday person can move. */
export const archHome = () => state.mode === "architect" && state.role === "homeowner";

/* The cohousing planner on the same sheet (8 Dec 2026, Kai: "match the cohousing view UX UI with the architect's view.
   Change the funding fit search in this instance to focus on cooperatives like https://www.bch-mc.ca/"): a fourth step
   for the co-op's funding and the cost per household (coop-sheet.js), a Co-op funding part in the memo, and a homes board
   in place of the architect's block editor (homes-board.js). Only the programs that fund a co-op are read (ffm/coop.py). */
export const archCoop = () => state.mode === "architect" && state.role === "cohousing";

/* A client working in the architect's layout (a developer, a homeowner, a cohousing group): the memo is theirs, and is
   handed to the architect. */
export const archClient = () => archMoney() || archCoop();

/* The everyday people of the architect's layout (a cohousing group, a homeowner): the plans are the homes board
   (homes-board.js), not the architect's block editor, which an open item's "Edit blocks" leaves to the architect. */
export const archBoard = () => archCoop() || archHome();

export const PRELOAD_SITE = "998-e-19th-ave";

export const PRELOAD_OPTION = "998-e-19th-ave-as-approved";

/* The manager's route (route-stage.js, guide.js): the stop, the address and the lookup, the programs, the reading,
   the suggestion and the candidate, the manager's own figures and answers, what is busy, whether a route row's
   card is over the memo, and whether the manager has been to 02 on this site (a saved option counts only then). */
export const guide = { step: 1, address: "", lookup: null, programs: null, reading: null, suggestion: null, candidate: "funder-ready", mine: {}, answers: {}, busy: {}, over: false, optionSeen: false };

/* The boundary editor on FIG 01 (editors/boundary.js; the plan draws its handles while it is open). */
export const bnd = { open: false, ring: null, sel: null, drag: null, busy: false };

/* The block editor on FIG 03 (editors/blocks.js; a re-rendered memo closes it, and leaving architect mode). */
export const editor = { open: false, level: 0, zones: null, sel: null, dirty: false, result: null, timer: 0, busy: false, applied: false, bay: 6, divide: 4, history: [], dragging: false, pendingRender: false, seq: 0 };
