/* First Read, the page. Vanilla JS, native ES modules, no build step.
   It formats what the engine wrote (ledger.json, massing.json); it never calculates a rule.
   This is the entry point (index.html loads it as a module): it wires the page and decides what opens first.
   CLAUDE.md, "The page as ES modules", says where each part lives. */

import { $, $$, fmtNum, h, scrollBehavior, setPath, setStatus, toast, todayISO } from "./core/util.js";
import { guide, PRELOAD_OPTION, PRELOAD_SITE, state, STATIC } from "./core/state.js";
import { guideLookup } from "./guide.js";
import { api } from "./core/api.js";
import { checkForNewerBuild, loadEngine } from "./core/engine.js";
import { OPTION_FIELDS } from "./fields.js";
import { renderForm, setRailTab, syncCards } from "./schedule.js";
import { loadSites, onOptionChange, saveAs, saveNow, selectOption, selectSite } from "./files.js";
import { applyCompare, fillRunSelects, followHistory, isDraft, loadRuns, nextRev, openRun, rev, runRules, syncRunButton } from "./runs.js";
import { dateWords, renderNoMemo, renderQuiet, syncNextAsOf } from "./memo/memo.js";
import { keptDecision } from "./memo/front.js";
import { selectTab } from "./memo/tabs.js";
import { closeExportPanel, renderExportPanel } from "./revit.js";
import { offerTour, startTour } from "./tour.js";
import { enterOption, renderGuide, renderStage, stageShown } from "./route-stage.js";
import { renderClaude } from "./claude.js";
import { closeIssuePanel, issueButtonLabel, openIssuePanel, startIssuePolling, wireMe } from "./issue.js";
import {
  firstOpenStep, initialMode, initTheme, RAIL_KEY, setMode, setRailView, setStep, showInputs, titleWho, watchSteps
} from "./modes.js";
import { loadPaper, prefetchLazy } from "./core/lazy.js";
import { announceUnbuilt, initRoles } from "./roles.js";
import { wireHandoff } from "./handoff.js";
import { plannerGoTo, plannerOpenLink } from "./planner.js";
import { followSentLink } from "./send.js";

async function init() {
  $("#as-of").value = todayISO();
  // what this machine can offer beyond the rules: a model behind a key on the local server, never on the web
  state.caps = { claude: false, model: null };
  api("/api/capabilities").then(c => { state.caps = c || state.caps; if (state.caps.claude) renderClaude(); }).catch(() => { /* an older server: rules only */ });
  checkForNewerBuild();
  $("#run-btn").addEventListener("click", runRules);
  // the paper memo is fetched the first time it is asked for (core/lazy.js)
  // in the architect's layout Download PDF and Print give the pre-application package for the City (preapp.js), and
  // Memo PDF the memo itself (8 Dec 2026)
  $("#print-btn").addEventListener("click", () => { if (state.run) loadPaper().then(p => p.printRun(state.run)).catch(err => toast(err.message, true)); });
  $("#pdf-btn").addEventListener("click", () => loadPaper().then(p => p.exportPdf()).catch(err => toast(err.message, true)));
  $("#pdf-memo-btn").addEventListener("click", () => loadPaper().then(p => p.exportPdf("memo")).catch(err => toast(err.message, true)));
  $("#pdf-short-btn").addEventListener("click", () => loadPaper().then(p => p.exportPdf(true)).catch(err => toast(err.message, true)));
  $("#pdf-board-btn").addEventListener("click", boardPdf);
  $("#save-site").addEventListener("click", () => saveAs("site"));
  $("#save-option").addEventListener("click", () => saveAs("option"));
  $$("[data-save]").forEach(b => b.addEventListener("click", () => saveNow(b.dataset.save)));
  // "Use it" under the Building group: the derived floor area or height goes into the option
  $("#option-form").addEventListener("click", e => {
    const b = e.target.closest("[data-use]");
    if (!b || !state.option) return;
    setPath(state.option, b.dataset.use, Number(b.dataset.value));
    renderForm($("#option-form"), OPTION_FIELDS, state.option, onOptionChange);
    onOptionChange(b.dataset.use);
    setStatus(`${b.dataset.use === "gfa_m2" ? "Floor area" : "Height"} set to ${b.dataset.use === "gfa_m2" ? fmtNum(Number(b.dataset.value)) + " m²" : b.dataset.value + " m"} from the storeys and the plate.`, "info");
  });
  $$("[data-save-cancel]").forEach(b => b.addEventListener("click", () => { $(`#save-${b.dataset.saveCancel}-inline`).hidden = true; $(`#save-${b.dataset.saveCancel}`).setAttribute("aria-expanded", "false"); $(`#save-${b.dataset.saveCancel}`).focus(); }));
  $$(".save-inline input").forEach(i => i.addEventListener("keydown", e => { if (e.key === "Enter") { e.preventDefault(); saveNow(i.closest(".save-inline").id.includes("site") ? "site" : "option"); } if (e.key === "Escape") { i.closest(".save-inline").hidden = true; } }));
  // leaving the page with unsaved work: the browser asks first
  window.addEventListener("beforeunload", e => {
    // a memo someone sent is theirs, and its link or file still holds it: leaving it loses nothing (send.js)
    const unsaved = (state.siteDirty && state.site) || (state.optionDirty && state.option) || (state.run && state.run.in_browser && !state.run.sent);
    if (unsaved) { e.preventDefault(); e.returnValue = ""; }
  });
  // switching files discards unsaved edits, so ask first
  $("#site-select").addEventListener("change", e => {
    if ((state.siteDirty || state.optionDirty) && !confirm("Switch the site file? The unsaved edits to the site and option will be lost.")) { e.target.value = state.siteId || "__new__"; return; }
    state.sitePreloaded = false;      // the person chose this one
    selectSite(e.target.value).catch(err => toast(err.message, true));
  });
  $("#option-select").addEventListener("change", e => {
    if (state.optionDirty && !confirm("Switch the option file? The unsaved edits to the option will be lost.")) { e.target.value = state.optionId || "__new__"; return; }
    selectOption(e.target.value).catch(err => toast(err.message, true));
  });
  $$("#rail-tabs .segbtn").forEach(b => b.addEventListener("click", () => setRailTab(b.dataset.tab)));
  $("#rail-toggle").addEventListener("click", () => showInputs($(".panes").classList.contains("no-inputs")));
  try { if (localStorage.getItem(RAIL_KEY) === "1") showInputs(false, false); } catch (e) { /* storage off: the rail starts open */ }
  // the left column's view for the route: the stops, or every input as schedules (modes.js)
  $$("#rail-view .segbtn").forEach(b => b.addEventListener("click", () => setRailView(b.dataset.view)));
  // the layout from the link or the last visit applies before the inputs load; the role then lays the page out (1 Dec
  // 2026: no switch in the bar picks a layout any more)
  setMode(initialMode(), false, false);
  // who the person is: a kept role lays the page out; a first visit that no link steers is asked (roles.js)
  initRoles();
  wireHandoff();
  initTheme();
  // the bars' real height, for everything that sticks under them (the memo's tabs) and every jump's landing (26 Nov 2026:
  // a fixed 88 px, where the bar wraps to 119 px at 1366, landed the area schedule's heading under the bars)
  const bars = $(".bars");
  const barsH = () => { const hh = Math.round(bars.getBoundingClientRect().height); if (hh > 0) document.documentElement.style.setProperty("--bars-h", `${hh}px`); };
  if (bars && "ResizeObserver" in window) new ResizeObserver(barsH).observe(bars);
  if (bars) barsH();
  // the top bar's date is the next run's: the memo on screen keeps its own, its title block says when they differ, and
  // Run again goes live and names the date (24 Nov 2026; since 26 Nov, Kai, no band and Issue stays available: the
  // memo is still what it was, read on its own date)
  $("#as-of").addEventListener("change", () => {
    const asOf = $("#as-of").value || todayISO();
    if (!state.run) { renderQuiet(); syncRunButton(); return; }
    const r = rev(state.run.run_id);
    syncNextAsOf();
    if (asOf !== state.run.as_of) {
      setStatus(`The next run reads the rules as of ${dateWords(asOf)}; ${r} on screen read them as of ${dateWords(state.run.as_of)}.${state.mode === "reader" ? "" : ` ${state.mode === "architect" ? "Run the rules" : "Run again, in the top bar,"} reads them on the new date.`}`, "info");
    } else {
      setStatus(`The next run reads the rules as of ${dateWords(asOf)}, ${r}'s own date.`, "info");
    }
    syncRunButton();
    if (stageShown()) renderStage();
  });
  $$(".steps a[data-step]").forEach(a => a.addEventListener("click", e => {
    e.preventDefault();
    const target = document.querySelector(a.getAttribute("href"));
    if (target && target.closest(".inputs")) showInputs(true);
    if (target) {
      target.scrollIntoView({ behavior: scrollBehavior(), block: "start" });
      target.focus({ preventScroll: true });
    }
    setStep(Number(a.dataset.step));
  }));
  $("#revit-btn").addEventListener("click", () => {
    if (!state.run) return;
    const panel = $("#export-panel");
    if (!panel.hidden) { closeExportPanel(); return; }
    renderExportPanel(state.run);
    setStep(4);
    setStatus(`Build it in Revit: the two lines that build sheet FFM-01 for this memo, ${rev(state.run.run_id)}, on a machine with Revit.`, "info");
    // the panel opens under the button now (memo.js placeActions); the keyboard goes to its heading
    panel.scrollIntoView({ behavior: scrollBehavior(), block: "nearest" });
    const head = $("h3", panel);
    if (head) { head.tabIndex = -1; head.focus({ preventScroll: true }); }
  });
  // printing opens every ledger layer, and closes the ones it opened afterwards
  // the ledger's layers and the clauses' folded text print open
  window.addEventListener("beforeprint", () => $$(".ledger details:not([open]), .rule-sec-fold:not([open])").forEach(d => { d.open = true; d.dataset.printOpened = "1"; }));
  window.addEventListener("afterprint", () => $$("details[data-print-opened]").forEach(d => { d.open = false; delete d.dataset.printOpened; }));
  $("#tour-link").addEventListener("click", e => { e.preventDefault(); $("#tour-link").classList.remove("unseen"); startTour(0); });
  // the Summary | Detailed | 3D preview switch is gone (26 Nov 2026): the memo is in tabs (memo/tabs.js), the Answers
  // tab is the old Summary, and FIG 01's own Plan | 3D switch is the 3D view, full width in the Drawings tab
  try { localStorage.removeItem("ffm.view"); } catch (e) { /* fine */ }
  $("#issue-btn").addEventListener("click", () => { if ($("#issue-pop").hidden) openIssuePanel(); else closeIssuePanel(); });
  // the This memo picker in the Side by side card keeps the comparison chosen; above the memo it opens one alone
  $("#open-run").addEventListener("change", e => openRun(e.target.value, { compare: e.target.closest("#side-by-side") ? state.compareRun : null }).catch(err => toast(err.message, true)));
  $("#compare-run").addEventListener("change", e => { state.compareRun = e.target.value || null; applyCompare().catch(err => toast(err.message, true)); });
  document.addEventListener("keydown", e => {
    if ((e.ctrlKey || e.metaKey) && e.key === "Enter") { e.preventDefault(); runRules(); }
  });

  try {
    state.rules = await api(`/api/rules?as_of=${$("#as-of").value}`);
    await loadSites();
    // the manager starts with nothing loaded and the guide's first stop open; the demo case comes only with a
    // link (?run=, ?tour=, ?demo=1) or the "Load the demo case" button. The architect and the reader arrive on
    // a run (an issued revision, a link) and otherwise see the demo, as before.
    const q = new URLSearchParams(location.search);
    // a memo someone sent, in the link after the # (send.js): it opens on its own, with no demo case under it
    const sentLink = /^#send=/.test(location.hash);
    // since 1 Dec 2026 the architect, like the manager, starts with no site and is asked for one (route-stage.js
    // `sitePick`); the demo case still stands under a reader's or an operator's page, and under the planner's map
    const asked = q.has("run") || q.has("tour") || q.has("demo");
    const wantsDemo = !sentLink && (asked || state.mode === "reader" || state.mode === "operator");
    if (sentLink) {
      state.site = null; state.siteId = null; state.option = null; state.optionId = null;   // followLink opens the memo sent
    } else if (wantsDemo) {
      // a demo case nobody asked for is no one's choice of site: a role that works on a site starts fresh (roles.js)
      state.sitePreloaded = !asked;
      const first = state.sites.some(s => s.id === PRELOAD_SITE) ? PRELOAD_SITE : (state.sites[0] ? state.sites[0].id : "__new__");
      state.optionId = PRELOAD_OPTION;
      $("#site-select").value = first;
      await selectSite(first);
      if (state.mode === "manager" && state.site && !q.has("run")) {
        guide.programs = state.option && state.option.target_programs ? state.option.target_programs.slice() : null;
        guide.step = q.has("tour") ? 1 : 2;
        renderGuide();
        if (guide.step === 2) enterOption();
      }
    } else {
      state.site = null; state.siteId = null; state.option = null; state.optionId = null;
      $("#site-select").value = "__new__";
      await loadRuns();
      fillRunSelects();
      renderStage();
    }
    syncCards();
    if ((state.mode === "reader" || state.mode === "operator") && !q.has("run") && !sentLink) renderNoMemo();
    if (!sentLink) setStatus(state.mode === "reader" || state.mode === "operator"
      ? `${state.mode === "operator" ? "The operating figures open with a memo" : "The memo reads here as on paper"}: open the one you were sent, from its link or its file, or one of this site's memos below.`
      : state.mode === "manager"
        ? (wantsDemo && state.site ? `The demo case is loaded: ${state.site.address}, the option as approved by Council. Continue to the run, or start from another candidate.` : "Start with the site: look up an address, or choose a saved site.")
        : state.site ? `Laid out for ${titleWho(state.mode)}. The Site and Option schedules are on the left; set the date the rules are read on, then run the rules.`
          : `Laid out for ${titleWho(state.mode)}. Start with the site: look up its address, choose a saved site, or open a package someone issued to you.`, "info");
  } catch (e) {
    toast(`Could not load the inputs: ${e.message}`, true);
  }
  setStep(firstOpenStep());
  watchSteps();
  offerTour();
  renderGuide();
  issueButtonLabel();
  wireMe();
  startIssuePolling();
  if (STATIC) loadEngine().catch(() => { /* the chip says why; past runs still open */ });
  // the web build holds the PDF and the editors from the deploy it opened with (core/lazy.js, 8 Dec 2026)
  if (STATIC) prefetchLazy();
  await followLink();
  announceUnbuilt();
  // Back and Forward open the run and the comparison each entry names (runs.js pushes one per run or comparison)
  window.addEventListener("popstate", () => { if (!/^#send=/.test(location.hash)) followHistory(); });
  // a second link pasted into the same tab opens that memo
  window.addEventListener("hashchange", () => { if (/^#send=/.test(location.hash)) followSentLink(); });
}

/* Board PDF, two pages (26 Nov 2026, Kai): straight to the download where the memo states the decision wanted; where
   it does not, a line under the actions asks for it first. What is typed is printed on this PDF and kept in the option
   for the next run; the memo on screen is not changed, so it is not marked out of date. */
function boardPdf() {
  const run = state.run, panel = $("#board-panel"), btn = $("#pdf-board-btn");
  if (!run) return;
  const download = decision => loadPaper().then(p => p.exportPdf("board", { decision })).catch(err => toast(err.message, true));
  const close = (focusBack = false) => { panel.hidden = true; panel.innerHTML = ""; btn.setAttribute("aria-expanded", "false"); if (focusBack) btn.focus(); };
  if (!panel.hidden) { close(); return; }
  const stated = String(((run.ledger.inputs || {}).option || {}).decision_sought || "").trim();
  // a draft prints as one, not as a revision: said, never blocking (26 Nov 2026)
  const draft = isDraft(run.run_id) && !STATIC;
  const draftLine = draft ? `A draft: the board PDF prints ${rev(run.run_id)}, not issued. Issue it first to print it as ${nextRev()}.` : "";
  if (stated) { download(null); if (draft) setStatus(`${draftLine} (Issue, in the top bar.)`, "info"); return; }
  // the decision the manager typed in the ask goes straight onto the PDF; anyone but the manager downloads it as the
  // memo stands, its line saying the board sets the decision (26 Nov 2026, the critique: a Reader was asked what the
  // board should decide, and the answer was written into the option)
  const kept = keptDecision(run);
  if (kept || state.mode !== "manager") { download(kept || null); if (draft) setStatus(`${draftLine} (Issue, in the top bar.)`, "info"); return; }
  // the decision is typed in one place, the ask (26 Nov 2026, the second critique and a manager's session: this panel
  // asked it a second time while the ask's own field stood beside it); the panel says so and takes the manager there
  panel.innerHTML = `<div class="issue-panel board-form" role="group" aria-label="The decision the board is asked for">
      ${draft ? `<p class="board-draft">${h(draftLine)} <button type="button" class="btn btn-quiet btn-small" data-board-issue>Issue it first</button></p>` : ""}
      <p class="board-ask-line">${h(rev(run.run_id))} states no decision for the board. Type it in the ask, beside the answers, and the board PDF prints it; or print a line for the board to write it on.</p>
      <div class="form-actions"><button type="button" class="btn btn-primary btn-small" data-board-type>Type it in the ask</button><button type="button" class="btn btn-quiet btn-small" data-board-skip>Download with a blank line</button><button type="button" class="btn btn-quiet btn-small" data-board-cancel>Not now</button></div>
    </div>`;
  const toIssue = $("[data-board-issue]", panel);
  if (toIssue) toIssue.addEventListener("click", () => { close(); openIssuePanel(); });
  panel.hidden = false;
  btn.setAttribute("aria-expanded", "true");
  const typeBtn = $("[data-board-type]", panel);
  typeBtn.focus();
  typeBtn.addEventListener("click", () => {
    close();
    selectTab("answers", { scroll: false });
    const field = $("#ask-wanted-in");
    if (field) { field.scrollIntoView({ block: "center", behavior: scrollBehavior() }); field.focus({ preventScroll: true }); }
  });
  $("[data-board-skip]", panel).addEventListener("click", () => { close(); download(null); });
  $("[data-board-cancel]", panel).addEventListener("click", () => close(true));
  panel.addEventListener("keydown", e => { if (e.key === "Escape") { e.preventDefault(); close(true); } });
}

// ?tour=1 starts the walkthrough; ?run=<site>/<folder>&compare=<site>/<folder> opens a past run and compares it
// with another. The run renders first, so on the web it shows while the engine loads for the comparison.
async function followLink() {
  // a memo someone sent (#send=…, send.js) is what this link is for: nothing else in it is followed
  if (/^#send=/.test(location.hash)) { await followSentLink(); return; }
  const q = new URLSearchParams(location.search);
  const run = q.get("run"), cmp = q.get("compare");
  if (run) {
    try {
      await openRun(run, { compare: cmp || null });
      $("#step-run").scrollIntoView({ block: "start" });
    } catch (e) {
      toast(`Could not open run ${run}: ${e.message}`, true);
      // the reader's pane stops saying "Opening the memo…" and offers what it can
      state.runLinkFailed = true;
      if (state.mode === "reader" || state.mode === "operator") renderNoMemo();
      else if (stageShown()) renderStage();   // the stage held its map back for the memo; it draws it now
    }
  }
  // ?address=<words> (30 Nov 2026, the home page's hero: "What can this lot take?" with a working field): stop 01 looks
  // the address up at once, as if typed and Look up pressed; the role comes with it as ?role= (roles.js)
  const addr = String(q.get("address") || "").trim().slice(0, 120);
  // the city planner has no stop 01: the address goes to the map's Find, which takes the map there and chooses nothing
  // (5 Dec 2026, the planner's walk-through: the map opened on the demo block under the manager's lookup message)
  // ?lots=…&at=… (5 Dec 2026, the wish list's piece 4): a planner's scenario sent as a link opens on its lots, read again
  const linked = state.role === "planner" && !run && (q.get("lots") || q.get("area")) ? plannerOpenLink(q) : false;
  if (addr && !run && !q.get("tour") && !linked) {
    if (state.role === "planner") plannerGoTo(addr);
    else { guide.address = addr; guideLookup(); }
  }
  if (q.get("tour")) startTour(0);
}

/* Nothing fails silently: an error the page did not expect is written to the status strip, with what to do. */
// the browser's "ResizeObserver loop…" notice is not an error: a box that observes its size redrew within one frame and
// the rest waited for the next. It said "Something went wrong… Reload the page" at stop 02 and when the rail folded
// beside the editor (5 Dec 2026, the homeowner's and the architect's walk-throughs), over work that was never saved
const resizeNoise = msg => /ResizeObserver loop/i.test(String(msg || ""));
window.addEventListener("error", e => {
  const s = $("#status");
  if (resizeNoise(e.message)) { e.preventDefault(); return; }
  if (s && e.message) setStatus(`Something went wrong: ${e.message}${e.lineno ? ` (${String(e.filename || "").split("/").pop().split("?")[0] || "the page"} line ${e.lineno})` : ""}. Reload the page; saved sites, options and runs are files and are kept.`, "error");
});

// a page-to-page transition the browser gave up on is not the page's error: the site's pages opt into cross-document
// view transitions and this one does not, so arriving from them rejects a promise the page never made (30 Nov 2026:
// from the home page's address field, the strip said "Something went wrong: Transition was aborted…" over the lookup)
const transitionNoise = r => !!r && (r.name === "InvalidStateError" || r.name === "AbortError") && /transition/i.test(String(r.message || ""));

window.addEventListener("unhandledrejection", e => {
  if (transitionNoise(e.reason)) { e.preventDefault(); return; }
  const s = $("#status"), msg = e.reason && e.reason.message ? e.reason.message : String(e.reason || "");
  if (s && msg) setStatus(`Something went wrong: ${msg}. Reload the page; saved sites, options and runs are files and are kept.`, "error");
});

// the page's first layout is placed, not animated: until init has opened what the link asks for, the mode thumb and
// the route column take their places without sliding in (17 Nov 2026: both moved on every load)
const settle = () => setTimeout(() => document.documentElement.classList.add("settled"), 300);
// a module runs before DOMContentLoaded; the check keeps init from being missed if this file ever runs after it
if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", () => init().finally(settle));
else init().finally(settle);
