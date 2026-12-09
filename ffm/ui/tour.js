/* The walkthrough: nine stops over the page, each with an optional `before` that sets the page up for it. */

import { $, $$, h, reducedMotion, toast } from "./core/util.js";
import { guide, state } from "./core/state.js";
import { loadDemo } from "./files.js";
import { openRun } from "./runs.js";
import { backToMemo, enterOption, progress, renderGuide } from "./route-stage.js";
import { useSuggestion } from "./guide.js";
import { setMode, showInputs } from "./modes.js";
import { currentTab, selectTab } from "./memo/tabs.js";

const toTab = id => () => { selectTab(id, { scroll: false }); };

/* The walkthrough follows the development manager's flow (docs/user-flows.md, flow 1) from the top bar to an issued
   run, then shows the other two readers. A step's `before` sets the page up for it (a mode, a guide stop, a tab) and
   `action: "run"` runs the rules when the reader presses Next; the mode the reader started in comes back at the end. */
const TOUR = [
  { target: "#role-btn", title: "Who you are lays the page out", before: () => setMode("manager", false, false),
    text: "Say who you are here: a non-profit, a developer, an architect, a homeowner, a city planner, a cohousing planner or an operator. The page lays itself out for that person, in their words, and keeps the choice in this browser. This walkthrough follows a development manager; the last stop says how the others differ." },
  { target: "#guide", title: "Three stops", before: () => { guide.over = false; if (!state.run) { guide.step = 1; renderGuide(); } },
    text: "The left column is the route: the site, the option, the run. Each row shows its decision once made, and a click brings its card back. Nothing else lives here." },
  { target: "#stage-card", fallback: "#memo", title: "01 The site", before: () => { if (state.run) { guide.step = 1; guide.over = true; } else guide.step = 1; renderGuide(); },
    text: "Type an address: the City's address list gives the point, its open data the zoning district and the parcel, drawn on the map to be checked. Then the card asks only what the open data could not tell, each question with who answers it; 'not sure' is a normal answer and comes back as an open item." },
  { target: "#stage-card", fallback: "#memo", title: "02 The option", before: async () => { if (!progress().site) await loadDemo(); guide.step = 2; guide.over = !!state.run; renderGuide(); enterOption(); },
    text: "The programs in view, what the site allows before any option, and where to start: Funder-ready, Outright, Benchmark or a saved option, derived from the rules. The building is four figures; click one to make it yours. Every other figure, with the rule it rests on, is behind one fold." },
  { target: "#stage-card", fallback: "#memo", title: "03 Money in, then run", action: "run",
    before: async () => { if (!progress().site) await loadDemo(); if (!progress().option && guide.suggestion) useSuggestion(); if (progress().option) { guide.step = 3; guide.over = !!state.run; renderGuide(); } },
    text: "Land, equity and other grants are the three figures only the manager knows; everything else the money counts with is a dated, cited assumption. Then one button runs the rules. A run made here is a draft until it is marked issued. Here the walkthrough opens the demo case's own memo instead, R1, as Council approved it, so it makes no draft." },
  { target: ".answers", fallback: "#memo", title: "The four answers", before: () => { if (guide.over) backToMemo(); selectTab("answers", { scroll: false }); },
    text: "Is it allowed? Does it fit the funders? What is still unsure, and who resolves it? Does the money work? Every finding prints the numbers it used and links the clause it came from; the third answer names a person for each open item. Once a memo is in, the route folds to the left edge so the memo has the width." },
  { target: "#memo-actions", fallback: "#step-export", title: "Download PDF, and send it",
    text: "Download PDF is the memo for the board, laid out for paper. Send R1, in the top bar beside the revision, makes an unlisted link and a file of the memo for your own email: whoever opens it sees R1 as you sent it, laid out for them, and can send it back. On this machine a draft takes the site's next revision number as it goes." },
  { target: "#memo-tabs", fallback: "#memo", title: "The memo, one part at a time",
    text: "Answers, Drawings and areas, Clauses, Ledger, Inputs and sources: each part is a tab under a strip that stays in reach as you scroll, and the comparison is a tab of its own while two memos are compared. The arrow keys move between them, and the link names the tab, so it can be sent." },
  { target: "#rail-view", fallback: "#role-btn", title: "Every input, and the other roles", before: () => showInputs(true, false),
    text: "Every input, over the stops, shows the site and the option as schedules, one row per input, each citing the rules that read it. An architect opens on them, with every ledger layer open, the block editor on the plans and Build it in Revit. A board member opens a memo sent to them on its own, read only; an operator opens on the operating figures to enter and sign. Change who you are in the top bar. That is the whole page." },
];

/* The operator's walkthrough (25 Nov 2026, the third panel: the operator had none): the desk, the signature, the
   checklist on the plans, then the memo, without leaving Operator mode. */
const OPERATOR_TOUR = [
  { target: "#operator-desk", fallback: "#memo", title: "The operator's figures", before: toTab("operating"),
    text: "What it takes to run the building for the years after it opens: rents by tier, vacancy, the running cost a home and a bed, support staffing, the operating subsidy and its term. Each figure you enter stands over the screen's placeholder; blank keeps the placeholder, and the memo says which it used." },
  { target: "#op-sign", fallback: "#operator-desk", title: "Sign them as yours", before: toTab("operating"),
    text: "Your name and organization go on the memo beside the figures once you Run again, with how many you left as the screen's placeholders; with none of your own there is nothing to sign. Change a figure after signing and the signature is withdrawn at once, so the memo never reads an edited figure as signed." },
  { target: "#op-checks-h", fallback: "#operator-desk", title: "What an operator checks on the plans", before: toTab("operating"),
    text: "A checklist read off the first plans: the elevators, a desk that sees the entry, laundry, the services room and the accessible homes; the plans and the area schedule are in the Drawings and areas tab. The plans are the tool's first layout, not the architect's, so a missing item is a question for the architect." },
  { target: ".answers", fallback: "#memo", title: "Then the memo", before: toTab("answers"),
    text: "The four answers, as every reader has them, in the Answers tab; the money's operating page reads your figures once you Run again. Issue it back to the development manager when the figures are yours." },
];

/* The reader's walkthrough: the memo as it is on their screen, without switching them to the manager's layout
   (24 Nov 2026: the walkthrough moved a reader into the manager's route and described stops they never use). */
const READER_TOUR = [
  { target: ".memo-head", fallback: "#memo", title: "The title block",
    text: "The site, the option, the date the rules were read as of, and the memo's revision: R1, R2 and so on, numbered as they were issued. A comparison with another memo is named here too, with its result and a link to it." },
  { target: ".answers", fallback: "#memo", title: "The four answers",
    text: "Is it allowed? Does it fit the funders? What is still unsure, and who resolves it? Does the money work? Every finding prints the numbers it used and links the clause it came from; the third answer names a person for each open item." },
  { target: "#memo-index", fallback: "#memo", title: "In this memo",
    text: "The memo's parts, as a drawing set lists its sheets: the answers, the drawings, the clauses, the full ledger, the inputs, the sources and the fingerprint that lets anyone reproduce it." },
  { target: "#memo-actions", fallback: "#memo", title: "Download PDF and Print",
    text: "The PDF is the memo laid out for paper, with the clauses, the ledger and the sources numbered; Print gives the same pages." },
];

/* The city planner's walkthrough (8 Dec 2026, the planner's test: the walkthrough ran the development manager's tour,
   switched the layout and left the planner on "No memo is open"): the planner's own page, never another layout. */
const PLANNER_TOUR = [
  { target: "#role-btn", title: "The planner's page",
    text: "As a city planner the page is a map of the lots round an address, and a sheet beside it to test a rezoning on the lots you choose. It reads the City's open data and the rules the tool holds; nothing is sent anywhere but the address." },
  { target: "#pl-find-form", fallback: "#pl-sheet", title: "1 The lots",
    text: "Find an address to add its lot, or press lots on the drawing to add or take them off. Lots that share a lot line are read as one site for a new building; a lot that touches none of the others is read alone, and the sheet says so." },
  { target: ".pl-mode", fallback: "#pl-map", title: "Plan and axonometric",
    text: "The plan shows the lots, the buildings standing in the City's 2009 footprints, the street trees and the transit rings. The axonometric stands the envelope tested beside the envelope as zoned among the neighbours; turn and tilt it with the buttons, or drag with the right button." },
  { target: "#pl-sheet", title: "2 The test",
    text: "Choose a district and the tenure to read it for: its outright figures, the most its clauses allow, or an envelope of your own. Choose the district already in force and the sheet reads what the lots allow today. R1-1 has the architect's multiplex forms instead." },
  { target: "#pl-sheet", title: "3 What changes, and keeping it",
    text: "Homes, people, floor area and FSR as zoned beside tested, and the change, with what stands on the lots today. Keep a scenario under a name to set others beside it, download the comparison, copy a link that rebuilds it, or print the view." },
  { target: "#pl-scheme", fallback: "#pl-sheet", title: "Schemes from architects",
    text: "An architect can send a scheme from their memo. It arrives in the chip in the top bar and under Schemes from architects, or as a file you open here; it stands on its lots among the neighbours and is read against the zoning in force and any district you test." },
];

const TOUR_KEY = "ffm.walkthrough.seen";

const tour = { active: false, i: 0, list: TOUR, spot: null, card: null, raf: 0, timer: 0, returnTo: null, modeBefore: null, tabBefore: null };

function tourTarget(step) {
  return document.querySelector(step.target) || (step.fallback ? document.querySelector(step.fallback) : null);
}

export function startTour(at = 0) {
  if (tour.active) endTour();
  tour.active = true;
  tour.modeBefore = state.mode;
  tour.tabBefore = currentTab();
  // a reader with a memo open is walked through the memo they have; anyone else through the manager's flow
  tour.list = document.querySelector(".planner") ? PLANNER_TOUR
    : state.mode === "reader" && state.run ? READER_TOUR : state.mode === "operator" && state.run ? OPERATOR_TOUR : TOUR;
  tour.returnTo = document.activeElement && document.activeElement !== document.body ? document.activeElement : $("#tour-link");
  tour.spot = document.createElement("div");
  tour.spot.className = "tour-spot";
  tour.card = document.createElement("div");
  tour.card.className = "tour-card";
  tour.card.setAttribute("role", "dialog");
  tour.card.setAttribute("aria-modal", "true");
  tour.card.setAttribute("aria-labelledby", "tour-title");
  tour.card.setAttribute("aria-describedby", "tour-text");
  document.body.append(tour.spot, tour.card);
  showTourStep(at);
  window.addEventListener("resize", positionTourSoon);
  window.addEventListener("scroll", positionTourSoon, { passive: true });
  document.addEventListener("keydown", tourKeys);
}

function endTour() {
  if (!tour.active) return;
  tour.active = false;
  tour.spot.remove(); tour.card.remove();
  tour.spot = tour.card = null;
  cancelAnimationFrame(tour.raf);
  clearTimeout(tour.timer);
  window.removeEventListener("resize", positionTourSoon);
  window.removeEventListener("scroll", positionTourSoon);
  document.removeEventListener("keydown", tourKeys);
  // the page goes back to the layout and the tab the reader had before the walkthrough set them up
  if (tour.modeBefore && tour.modeBefore !== state.mode) setMode(tour.modeBefore, false, false);
  if (tour.tabBefore && tour.tabBefore !== currentTab()) selectTab(tour.tabBefore, { scroll: false });
  tour.modeBefore = tour.tabBefore = null;
  try { localStorage.setItem(TOUR_KEY, "1"); } catch (e) { /* private window: fine */ }
  // the link that started it no longer names it, so a reload does not start it again (20 Nov 2026)
  try {
    const q = new URLSearchParams(location.search);
    if (q.has("tour")) { q.delete("tour"); const s = q.toString().replace(/%2F/g, "/"); history.replaceState(history.state, "", `${location.pathname}${s ? `?${s}` : ""}`); }
  } catch (e) { /* no history to change */ }
  // focus goes back where it was before the walkthrough
  const back = tour.returnTo;
  tour.returnTo = null;
  if (back && document.contains(back) && typeof back.focus === "function") back.focus({ preventScroll: true });
}

function tourKeys(e) {
  if (e.key === "Escape") { e.preventDefault(); endTour(); return; }
  if (e.key === "Tab") {             // the walkthrough holds the keyboard: Tab cycles inside its card
    const f = $$("button:not([disabled])", tour.card);
    if (!f.length) return;
    const first = f[0], last = f[f.length - 1];
    if (!tour.card.contains(document.activeElement)) { e.preventDefault(); first.focus(); }
    else if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    return;
  }
  // the arrows page through the walkthrough, except where they belong to a field or the 3D view
  if (e.target && e.target.closest && e.target.closest("input, select, textarea, [contenteditable], .fig3d, [role='radio']")) return;
  if (e.key === "ArrowRight") { e.preventDefault(); tourNext(); }
  else if (e.key === "ArrowLeft") { e.preventDefault(); showTourStep(tour.i - 1); }
}

/* The run the walkthrough shows: the demo case's committed memo, opened, never made (20 Nov 2026: every walkthrough ran
   the rules, so each wrote an outputs folder and a new revision, R4, R5…). */
const TOUR_RUN = "998-e-19th-ave/as-approved";

async function tourNext() {
  const step = tour.list[tour.i];
  if (step.action === "run" && !state.run) {
    const btn = $(".tour-next", tour.card);
    if (btn) { btn.disabled = true; btn.textContent = "Opening the memo…"; }
    try { await openRun(TOUR_RUN); } catch (e) { toast(`Could not open the demo's memo: ${e.message}`, true); }
    if (!tour.active) return;
    if (!state.run) { showTourStep(tour.i); return; }   // it could not open; the status line says why
  }
  showTourStep(tour.i + 1);
}

async function showTourStep(i) {
  if (!tour.active) return;
  if (i < 0) i = 0;
  if (i >= tour.list.length) {
    const said = tour.list === READER_TOUR ? "That is the memo. Download PDF keeps a copy."
      : tour.list === OPERATOR_TOUR ? "That is the operator's desk. Enter the figures, sign them, then Run again."
      : tour.list === PLANNER_TOUR ? "That is the planner's page. Find an address to begin."
      : "That is the whole page. Start from an address whenever you like.";
    endTour(); toast(said); return;
  }
  tour.i = i;
  const step = tour.list[i];
  // a stop may set the page up for itself, a demo loaded or a card brought forward, and may wait for it
  if (step.before) { try { await step.before(); } catch (e) { toast(e.message, true); } }
  if (!tour.active || tour.i !== i) return;
  // a step that points into the inputs opens a folded rail, without changing the reader's kept choice
  const aim = tourTarget(step);
  if (aim && aim.closest(".inputs-body") && $(".panes").classList.contains("no-inputs")) showInputs(true, false);
  const last = i === tour.list.length - 1;
  const primary = step.action === "run" && !state.run ? "Open the memo and continue" : (last ? "Done" : "Next");
  tour.card.innerHTML = `
    <button class="tour-close" type="button" aria-label="Close the walkthrough">×</button>
    <h3 id="tour-title">${h(step.title)}</h3>
    <p id="tour-text">${h(step.text)}</p>
    <div class="tour-nav">
      <button class="btn btn-quiet btn-small tour-back" type="button"${i === 0 ? " disabled" : ""}>Back</button>
      <span class="spacer"></span>
      <span class="counter">${i + 1} of ${tour.list.length} · Esc closes</span>
      <button class="btn btn-primary btn-small tour-next" type="button">${h(primary)}</button>
    </div>`;
  $(".tour-close", tour.card).addEventListener("click", endTour);
  $(".tour-back", tour.card).addEventListener("click", () => showTourStep(tour.i - 1));
  $(".tour-next", tour.card).addEventListener("click", tourNext);
  const el = tourTarget(step);
  if (el) {
    const r = el.getBoundingClientRect();
    const tall = r.height > innerHeight * 0.6;
    const top = r.top + scrollY - (tall ? 120 : Math.max(16, (innerHeight - r.height) / 2));
    window.scrollTo({ top: Math.max(0, top), behavior: reducedMotion() ? "auto" : "smooth" });
  }
  positionTour();
  setTimeout(positionTour, 350);
  $(".tour-next", tour.card).focus({ preventScroll: true });
}

function positionTour() {
  if (!tour.active) return;
  const step = tour.list[tour.i];
  const el = tourTarget(step);
  if (!el) return;
  const r = el.getBoundingClientRect();
  const pad = 8;
  const maxH = innerHeight * 0.62;
  const top = r.top + scrollY - pad, left = r.left + scrollX - pad;
  const w = r.width + 2 * pad, hgt = Math.min(r.height, maxH) + 2 * pad;
  Object.assign(tour.spot.style, { top: `${top}px`, left: `${left}px`, width: `${w}px`, height: `${hgt}px` });
  const cw = tour.card.offsetWidth, ch = tour.card.offsetHeight;
  const cx = Math.min(Math.max(left, scrollX + 16), scrollX + innerWidth - cw - 16);
  let cy = top + hgt + 14;
  if (cy - scrollY + ch > innerHeight - 12 && (top - scrollY) - ch - 14 > 110) cy = top - ch - 14;
  if (cy - scrollY + ch > innerHeight - 12) cy = scrollY + innerHeight - ch - 12;
  Object.assign(tour.card.style, { top: `${cy}px`, left: `${cx}px` });
}

function positionTourSoon() {   // scroll and resize: one update per frame, with a fallback when frames do not run
  if (!tour.active) return;
  cancelAnimationFrame(tour.raf);
  clearTimeout(tour.timer);
  tour.raf = requestAnimationFrame(positionTour);
  tour.timer = setTimeout(positionTour, 120);
}

/* The walkthrough is offered by its link at the end of the status line, not by a banner (16 Nov 2026: the banner
   was a fourth bar over a guide that already guides); a first visit marks the link until the walkthrough is seen. */
export function offerTour() {
  let seen = false;
  try { seen = !!localStorage.getItem(TOUR_KEY); } catch (e) { seen = false; }
  const link = $("#tour-link");
  if (link) link.classList.toggle("unseen", !seen && state.mode !== "reader");
}
