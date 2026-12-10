/* The memo pane: the quiet cards before a run, "No memo is open" for the reader, and the memo itself (title block,
   answers, figures, clauses, ledger, inputs, sources, stamp), with the run tools moved into its title block. */

import { areaScheduleHtml, operatorDesk, wireAreaSchedule, wireOperatorDesk } from "./operator.js";
import { $, $$, cap, floorOf, fmtNum, h, leadCont, pill, REV, scrollBehavior, toast, todayISO } from "../core/util.js";
import { archBoard, archCoop, archHome, archMoney, guide, state, STATIC } from "../core/state.js";
import { limitsHtml, wireLimits } from "../limits.js";
import { guideReadSite } from "../guide.js";
import { optWord, tenureWords } from "../fields.js";
import { syncStaleBand } from "../files.js";
import { byRev, isDraft, nextRev, openRun, rev, rulesChangedBy, runName } from "../runs.js";
import { answerAllowed, answerFunders, answerMoney, answerUnsure, unverifiedLine, wireMoneyFold } from "./answers.js";
import { renderClauses, UNIT_WORD, withPlans } from "./clauses.js";
import { renderLedger, wireLedger } from "./ledger.js";
import { compareFoldLine, compareResult, renderSideBySide, wireSideBySide } from "./side-by-side.js";
import { changesPhrase, renderChanges } from "./changes.js";
import { wordsHtml } from "./words.js";
import { frontHtml, wireFront } from "./front.js";

/* A date as a reader writes it, "23 Oct 2026", in the title block, the answers and the paper (20 Nov 2026: ISO dates
   read as machine text); a time, where there is one and it is asked for, follows: "18 Nov 2026, 14:03". The machine's
   own places (shell lines, the fingerprint card's file list) keep ISO. Pure. */
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
export function dateWords(iso, withTime = false) {
  const m = /^(\d{4})-(\d\d)-(\d\d)(?:[T ](\d\d):(\d\d))?/.exec(String(iso || ""));
  if (!m) return String(iso || "");
  return `${Number(m[3])} ${MONTHS[Number(m[2]) - 1]} ${m[1]}${withTime && m[4] ? `, ${m[4]}:${m[5]}` : ""}`;
}

/* An option's name as a short title (20 Nov 2026: the Option cell ran six lines in 160 px; Side by side named "R1 · As
   approved"): the part before the colon, the site's own address taken off its front, a bracket kept to its first
   phrase, and a long name cut at its first comma or bracket. Pure. */
export function briefName(name, site = null) {
  let s = String(name || "").trim();
  const colon = s.indexOf(":");
  if (colon >= 6) s = s.slice(0, colon).trim();
  const addr = String((site && site.address) || "").split(",")[0].trim();
  if (addr && s.toLowerCase().startsWith(`${addr.toLowerCase()},`)) s = s.slice(addr.length + 1).trim().replace(/^./, c => c.toUpperCase());
  s = s.replace(/\s*\(([^(),;]+)[,;][^()]*\)/g, " ($1)");
  if (s.length > 34 && s.includes(",")) s = s.split(",")[0].trim();
  if (s.length > 40 && s.includes(" (")) s = s.split(" (")[0].trim();
  return s;
}
import { refitFigures, renderFigures, wireFigures } from "../figures/cards.js";
import { foot, renderStage, stageShown } from "../route-stage.js";
import { syncArchitectRail } from "../architect.js";
import { applyModeToMemo } from "../modes.js";
import { myName, syncIssueButton } from "../issue.js";
import { renderTabs, selectTab, tabbed, tabOf, whenShown } from "./tabs.js";
import { archSummaryHtml, archUnitsHtml, drawLayout, drawViewHtml, placeSitePlan, wireArchSummary, wireDrawView } from "./architect-read.js";
import { guidelinesHtml } from "./guidelines.js";
import { plainFrontHtml, wirePlainFront } from "./plain.js";
// the cohousing group's summary, checklist and plans (9 Dec 2026)
import { coopFrontHtml, wireCoopFront } from "./coop-front.js";
import { cohousingCardHtml } from "../cohousing.js";
import { coopFundingHtml } from "../coop-sheet.js";
import { homesBoardHtml, wireHomesBoard } from "../homes-board.js";
import { isLaneway, lanePlansHtml, laneScheduleHtml } from "../figures/lane-plans.js";
import { printEnquiry } from "./enquiry.js";

// the drawings measure their labels against their card's width, which is 0 in a hidden tab: refit when shown
// (8 Dec 2026: the block editor no longer opens by itself with the Drawings; Edit blocks in the drawing bar opens it)
whenShown("drawings", () => requestAnimationFrame(() => refitFigures()));
whenShown("siteplan", () => requestAnimationFrame(() => refitFigures()));   // the architect's plan has its own part
document.addEventListener("ffm:layout-tool", () => drawLayout());   // Edit blocks, and an open item's link to it, go to the plans

export function renderQuiet() {
  if (state.run) return;  // a run is on screen: leave it
  if (state.mode !== "architect") syncArchitectRail();   // leaving the architect's layout puts its column and the compare picker back
  if (state.mode === "manager") { renderStage(); return; }   // the manager's pane answers each stop as it is taken
  if (stageShown()) { renderStage(); return; }               // an architect with no site chosen is asked for one (route-stage.js `sitePick`)
  // the reader and the operator work on a memo someone made: with none open, the page offers the ones there are
  if (state.mode === "reader" || state.mode === "operator") { renderNoMemo(); return; }
  syncArchitectRail();   // the architect who chose Every input has the way back to the guided steps over the schedules
  const site = state.site || {}, opt = state.option || {};
  const n = state.rules.length;
  // the architect with a site in use: the limits first, before any program (5 Dec 2026, wish list piece 3); read from
  // the rules once, and again when the site changes (a failed read is not tried again for the same site)
  const limitsFirst = state.mode === "architect" && !!state.site;
  if (limitsFirst && !guide.busy.read && (guide.readStale || (!guide.reading && guide.readFailedFor !== state.site))) guideReadSite();
  placeRunTools(false);
  $(".memo-pane").classList.remove("staging", "has-memo");
  $("#memo").className = "memo";
  const R = guide.reading;
  const findings = limitsFirst && R && (R.results || []).length
    ? `<details class="card fold reading-fold lim-reading"><summary>What the rules ask of the site <span class="cont">· ${R.results.length} rule${R.results.length === 1 ? "" : "s"}, layers A to C, before any option</span></summary>
        <ul class="reading-findings">${R.results.map(r => `<li class="finding-row">${pill(r.status)} <div><b>${h(r.title)}</b> <span class="rule-id">${h(r.rule_id)}</span><p class="finding">${leadCont(r.finding)}</p>${r.action ? `<p class="who">${h(r.action)}</p>` : ""}</div></li>`).join("")}</ul>
      </details>` : "";
  const failed = limitsFirst && !R && !guide.busy.read && guide.readFailedFor === state.site
    ? `<section class="card limits"><p class="help warn-text">The limits could not be read for this lot. Change a site figure to read them again; the run still tests every one.</p></section>` : "";
  $("#memo").innerHTML = `
    <div class="card memo-head">
      <h1>${h(site.address || site.id || "A site")}</h1>
      <div class="memo-meta">
        ${limitsFirst ? `<div><b>District</b><span>${h(site.tested_district ? `${site.tested_district}, tested` : site.zoning_district || "—")}</span></div><div><b>Lot</b><span>${site.site_area_m2 ? `${h(fmtNum(site.site_area_m2))} m²` : "—"}${site.frontage_m ? ` · ${h(fmtNum(site.frontage_m))} × ${h(fmtNum(site.depth_m))} m` : ""}</span></div>` : ""}
        <div><b>Option</b><span>${h(opt.name || opt.id || "—")}</span></div>
        ${limitsFirst ? "" : `<div><b>Proponent</b><span>${h(opt.proponent || "—")}</span></div>`}
        <div><b>Rules as of</b><span>${h(dateWords($("#as-of").value || todayISO()))}</span></div>
      </div>
      <p class="quiet">Run the rules evaluates this site and option against the ${n || "dated"} rules in force on that date, ${STATIC ? "in your browser, with nothing uploaded, and keeps the memo in this tab" : "writes the memo to <code>outputs/</code>"}, and reads it here: ${limitsFirst ? "the answers with their verdicts, the drawings of the option, the clauses and the full ledger. Before then, the limits below are the lot's." : "four answers first, then the massing and the full ledger."}</p>
    </div>
    ${limitsFirst ? `${limitsHtml(R)}${failed}${findings}` : `<div class="answers">
      ${quietCard("01 · Is it allowed", "Is it allowed?", "Outright under the district, then by rezoning under the City policy that applies.")}
      ${quietCard("02 · Does it fit the funders", "Does it fit the funders?", "The programs the option targets, tested against their published criteria.")}
      ${quietCard("03 · Still unsure", "What is still unsure, and who resolves it?", "Every open item names the person and the document.")}
      ${quietCard("04 · Does the money work", "Does the money work?", "Capital cost, net operating income, the funding stack and the gap, feasibility grade, every line citing its assumption.")}
    </div>`}`;
  if (limitsFirst) wireLimits($("#memo"), renderQuiet);
}

/* The reader with no memo open (16 Nov 2026; before, four placeholder verdicts and an instruction to run, with the
   run controls hidden): where a memo comes from, and this site's memos to open. */
export function renderNoMemo() {
  placeRunTools(false);
  $(".memo-pane").classList.remove("staging", "has-memo");
  const runs = byRev(state.runs || []).filter(r => !isDraft(r.run_id));   // the reader is offered issued memos only
  const memo = $("#memo");
  memo.className = "memo landed";
  // a link that names a run is opening one: say so, not "No memo is open" (17 Nov 2026: it flashed while the run loaded)
  const asked = new URLSearchParams(location.search).get("run");
  if (asked && !state.run && !state.runLinkFailed) {
    memo.innerHTML = `<div class="card memo-head no-memo"><h1>Opening the memo…</h1><p class="quiet">${h(asked.split("/")[0].replace(/-/g, " "))}, ${h(asked.split("/")[1] || "")}</p></div>`;
    return;
  }
  // since 1 Dec 2026 a memo arrives as a link or a file (send.js), and no switch in the bar makes one: who you are does
  const op = state.mode === "operator";
  memo.innerHTML = `<div class="card memo-head no-memo">
      <h1>No memo is open</h1>
      <p class="quiet">${op ? "The operating figures open with a memo: the one the development manager sent you, from their link, or from its file with" : "A memo someone sends you opens here from their link, or from its file with"} <button type="button" class="linkish" data-open-package>Open a file someone sent you</button>. A PDF they attach is the same memo on paper. To make a memo yourself, say who you are in the top bar.</p>
      ${runs.length ? `<p class="stage-memos"><span class="cont">Or open one of ${h(String((state.site && state.site.address) || "this site's").split(",")[0])}'s memos:</span> ${runs.map(r => `<button type="button" class="linkish" data-open-run="${h(r.run_id)}">${h(runName(r))}</button>`).join(`<span class="cont"> · </span>`)}</p>` : ""}
    </div>`;
  $$("[data-open-run]", memo).forEach(b => b.addEventListener("click", () => openRun(b.dataset.openRun).catch(e => toast(e.message, true))));
}

function quietCard(eyebrow, title, line) {
  const n = String(eyebrow).trim().charAt(1);   // "01 · …" → 1
  return `<section class="card answer">
    <h2><span class="badge">${h(n)}</span> ${h(title)}</h2>
    <p class="verdict quiet">${h(line)}</p>
  </section>`;
}

/* The memo's disclaimer: in the Reader's title block, and at the foot of the answers where the memo is in tabs. */
const DISCLAIMER = "A feasibility screen, not legal, planning or funding advice. It applies the rules listed under Sources to the inputs, so the same inputs and rules give the same memo, and every number links to the document it came from. An independent student tool, not affiliated with or reviewed by BC Housing, the Province, CMHC or the City of Vancouver, and it does not speak for them.";

export function renderMemo(run) {
  const L = run.ledger, res = L.results, ans = L.summary.answers;
  const site = L.inputs.site, opt = L.inputs.option;
  const parts = [];

  // 1. header: the memo's title block. A comparison adds a cell: Revision (with the delta) when the rules moved, or
  // Compared with when two options are read under the same rules
  const d = run.diff;
  const kind = d ? compareKind(d) : null;
  const B = d && run.compareLedger ? run.compareLedger : null;
  const prevRev = state.compareRun ? rev(state.compareRun) : "an earlier memo";
  // the comparison's result where the title block names it, with a jump to the card that shows it (24 Nov 2026)
  const cmpTo = kind === "options" && B ? "side-by-side" : "changes";
  const cmpWhat = !d ? "" : cmpTo === "side-by-side" ? compareResult(run) : changesPhrase(d);
  const cmpLine = cmpWhat ? `<span class="cmp-result">${h(cap(cmpWhat))}. <a href="#${cmpTo}" class="jump">${cmpTo === "side-by-side" ? "Side by side" : "What changed"}</a></span>` : "";
  const cmpCell = !d ? "" : kind === "rules"
    ? `<div class="rev-cell"><b>Revised from</b><span>${REV} ${h(prevRev)} <span class="cont">(rules as of ${h(dateWords(d.previous_as_of))})</span>${cmpLine}</span></div>`
    : `<div class="cmp-cell"><b>Compared with</b><span><b class="rev-no">${h(prevRev)}</b> ${B ? h(briefName(optionName(B), site)) : "a run"} <span class="cont">(as of ${h(dateWords(d.previous_as_of))})</span>${cmpLine}</span></div>`;
  // the option's short name in the cell, its whole name beneath in a quieter line (20 Nov 2026: 375 Glen Drive's name
  // ran six lines in a 160 px cell); the engine's version leaves the reading path for the fingerprint card
  const fullName = String(opt.name || opt.id || "");
  const shortOpt = briefName(fullName, site);
  // the architect's title is the site in a few words, its whole address in a cell of its own (7 Dec 2026, Kai: "site
  // address at the top should be a few words, not a long one. u can put the full long address in a separate area")
  const whole = String(site.address || site.id || "");
  const few = state.mode === "architect" ? whole.split(",")[0].trim() || whole : whole;
  parts.push(`<div class="card memo-head">
    <h1>${h(few)}</h1>
    <div class="memo-meta">
      ${few !== whole ? `<div class="addr-cell"><b>Address</b><span>${h(whole)}</span></div>` : ""}
      <div class="opt-cell${fullName.length > 90 ? " long" : ""}"><b>Option</b><span>${h(shortOpt)}${shortOpt !== fullName ? `<span class="opt-full">${h(fullName)}</span>` : ""}</span></div>
      <div><b>Proponent</b><span>${opt.proponent ? h(opt.proponent) : "<i>not named</i>"}${opt.proponent_type ? ` <span class="cont">· ${h(optWord("option", "proponent_type", opt.proponent_type))}</span>` : ""}</span></div>
      <div><b>Rules as of</b><span>${h(dateWords(L.run.as_of))}<span class="cont next-asof" id="memo-next-asof">${nextAsOfWords(run)}</span></span></div>
      <div><b>Revision</b><span><b class="rev-no">${h(rev(run.run_id))}</b>${isDraft(run.run_id) ? ` <span class="cont">· not issued; ${STATIC ? "a draft in this tab" : `issuing makes it ${h(nextRev())}`}${run.made_by ? `; made by ${h(run.made_by)}` : ""}</span>` : ""}${issuedLine(run)}</span></div>
      ${cmpCell}
    </div>
    ${optionFiguresHtml(site, opt, run)}
    <div class="memo-actions" id="memo-actions"></div>
    <nav class="memo-index" id="memo-index" aria-label="In this memo"></nav>
    <p class="quiet memo-disclaimer head-disclaimer">${DISCLAIMER}</p>
  </div>`);
  // a run handed to this reader carries the sender's note, where the reader can see it (15 Nov 2026)
  // the note addressed to this browser's name, else to the layout on screen where it named no one (26 Nov 2026)
  const me = myName().toLowerCase();
  const note = (run.issues || []).filter(i => (i.to_name ? me && String(i.to_name).trim().toLowerCase() === me : i.to === state.mode)).slice(-1)[0];
  if (note) parts.push(`<div class="card issue-note"><b>From ${note.name ? `${h(note.name)} (the ${h(note.by)})` : `the ${h(note.by)}`}, ${h(dateWords(note.issued_at, true))}:</b> ${note.note ? h(note.note) : "<i>no note</i>"}</div>`);

  // 2. the four answers come first in every layout (20 Nov 2026: a manager read ~1,200 px of comparison tables before
  // answer 01, and on a phone the first answer moved from 1,236 px to 4,279 px), with the words they use and the rules
  // not yet checked; 3. the comparison: the two runs side by side, their pickers heading the columns, then What
  // changed, folded to one line for the reader; 4. the massing figures beside the answers at >=1600 px, under them
  // otherwise; 5. the clauses; 6. the full ledger, inputs, sources, version stamp. Only a change in the rules carries
  // the delta into the clauses and the ledger (the Revision Rule); two options differ in their numbers, not their rules.
  state.refOf = memoRefs(res);   // the paper's A1, C4 references, the same on screen (15 Nov 2026)
  const compareParts = [B ? renderSideBySide(run) : "", d ? renderChanges(d, L, run) : ""].filter(Boolean).join("\n");
  const compare = !compareParts ? "" : `<details class="compare-fold"${state.mode === "reader" ? "" : " open"}>
      <summary>${compareFoldLine(run)}</summary>
      ${compareParts}
    </details>`;
  const changed = new Set(kind === "rules" ? (d.changes || []).map(c => c.rule_id) : []);
  const rest = [];
  // the ledger reads the exits as the plans found them, as the clauses and answer 3 do (17 Nov 2026: Pass in the
  // clauses, Info in the ledger)
  rest.push(renderLedger(withPlans(res, run), changed));
  rest.push(renderInputs(site, opt));
  rest.push(renderSources(res, site, opt));
  rest.push(renderStamp(L.run, run.run_id));
  // The memo in parts, each a tab's panel (26 Nov 2026, a UX designer's brief: 19,400 px of memo for the architect, the
  // ledger 10,800 px down): the operator's figures (the Operator's first), the answers with the ask beside them, the
  // comparison while two runs are compared, the drawings with the area schedule, the clauses, the ledger, the inputs
  // with the sources and the fingerprint. The Reader reads them in one column, in the paper's order (app.css).
  const figures = renderFigures(run);
  // a reader in plain words (a homeowner, roles.js): the memo opens on a few sentences and who to ask, and the funders
  // stay in the ledger (memo/plain.js). The money is answer 4 only as the rough building cost the role asks for
  // (5 Dec 2026, Kai: "building cost only"; the pro-forma's cost view, no rents, loans or grants)
  const plain = document.documentElement.dataset.plain === "1";
  const plainMoney = plain && run.proforma && run.proforma.view ? answerMoney(run) : "";
  // the architect reads the district's limits in one table before anything else (1 Dec 2026, an architect's run: the
  // table the role promises sat on the third tab, behind the funders); the other layouts keep it at the head of Clauses
  const archFirst = state.mode === "architect";
  const desk = operatorDesk(run);
  // a laneway house's area schedule lists its rooms (figures/lane-plans.js, 9 Dec 2026): the engine's counts homes and cores
  const lane = isLaneway(run);
  const areas = lane ? laneScheduleHtml(run) : areaScheduleHtml(run);
  parts.push(`<div class="memo-tabs" id="memo-tabs" role="tablist" aria-label="The memo's parts" hidden></div>`);
  // the architect reads five parts (8 Dec 2026, Kai; memo/architect-read.js): Summary, Site plan, Drawings, Area schedule,
  // Ledger. The comparison keeps its own part while two runs are compared; the limits clause by clause, the clauses
  // applied, the inputs and the sources stand with the ledger, so nothing the other layouts show is left out
  // the developer reads the same parts with the money as one of its own, second (8 Dec 2026; core/state.js archMoney):
  // answer 4 open, as the manager's layout reads it, and no answer on the funders anywhere
  // a homeowner's money is the building's rough cost (8 Dec 2026, core/state.js archHome), and its part says so
  const home = archFirst && archHome();
  const moneyPart = archFirst && archMoney()
    ? `<section class="memo-panel" id="panel-money" data-tab="money"${home ? ` data-label="Cost"` : ""}>${answerMoney(run) || `<section class="card answer money" data-verdict="uncertain"><h2><span class="badge">4</span> Does the money work?</h2><p class="verdict"><em>Not computed.</em></p><p class="finding">This run carries no money: run the rules again.</p></section>`}</section>` : "";
  // the cohousing group's own part, second (8 Dec 2026; core/state.js archCoop): which of the programs that fund a co-op's
  // homes fits (coop-sheet.js), and what each household carries (answer 4, the cost per household, open). Its Drawings
  // part draws the homes as blocks to move about (homes-board.js) in place of the architect's block editor
  const coop = archFirst && archCoop();
  // a group that builds as a strata reads no co-op program (9 Dec 2026, ffm/coop.py for_a_strata): its part is named so
  const strataRun = !!((((L.summary || {}).answers || {}).funded || {}).strata);
  const coopPart = coop
    ? `<section class="memo-panel" id="panel-coop" data-tab="coop"${strataRun ? ` data-label="Funding and cost"` : ""}>${coopFundingHtml(run) || `<section class="card"><p class="quiet">This memo was not read for a housing co-operative: run the rules again from the sheet.</p></section>`}${answerMoney(run)}</section>` : "";
  // the homes board in place of the block editor for the everyday people (core/state.js archBoard); a laneway house,
  // one home, has its rooms drawn instead (figures/lane-plans.js, 9 Dec 2026)
  const board = archFirst && archBoard();
  const boardHtml = !board ? "" : isLaneway(run) ? lanePlansHtml(run) : homesBoardHtml(run);
  if (archFirst) parts.push(`<div class="memo-panels ar-panels">
    <section class="memo-panel" id="panel-summary" data-tab="summary">
      ${home ? plainFrontHtml(run) : ""}
      ${coop ? coopFrontHtml(run) : ""}
      ${coop ? cohousingCardHtml(run) : ""}
      ${coop ? `<details class="ar-fold cf-full" data-fold="coop-full"><summary>The full read: the build against the zoning, the routes and every open item</summary><div class="ar-fold-body">${archSummaryHtml(run, L)}</div></details>` : archSummaryHtml(run, L)}
      ${coop ? "" : cohousingCardHtml(run)}
      <p class="quiet memo-disclaimer panel-disclaimer">${DISCLAIMER}</p>
    </section>
    ${moneyPart}
    ${coopPart}
    ${compare ? `<section class="memo-panel" id="panel-comparison" data-tab="comparison"><div class="memo-compare">${compare}</div></section>` : ""}
    <section class="memo-panel" id="panel-siteplan" data-tab="siteplan"><aside class="figures ar-siteplan"></aside></section>
    <section class="memo-panel${board ? " coop-draw" : ""}" id="panel-drawings" data-tab="drawings" data-label="${board ? "Homes and drawings" : "Drawings"}">${drawViewHtml(run, { homes: board })}${boardHtml}${figures}</section>
    <section class="memo-panel" id="panel-areas" data-tab="areas">${lane ? "" : archUnitsHtml(run)}${areas ? `<div class="memo-areas">${areas}</div>` : !lane && archUnitsHtml(run) ? "" : `<div class="card"><p class="quiet">No area schedule in this run: the plans could not be laid out.</p></div>`}</section>
    <section class="memo-panel" id="panel-ledger" data-tab="ledger">
      ${rest[0]}
      <details class="fold ar-fold"><summary>The zoning's limits, clause by clause, and the fire distances</summary>${guidelinesHtml(run)}</details>
      <details class="fold ar-fold"><summary>Clauses applied</summary><div class="memo-clauses">${renderClauses(res, L, changed, run)}</div></details>
      <details class="fold ar-fold"><summary>Inputs, sources and the rules' fingerprint</summary><div class="inputs-grid">${rest.slice(1).join("\n")}</div>${wordsHtml(run)}</details>
    </section>
  </div>`);
  else parts.push(`<div class="memo-panels">
    ${desk ? `<section class="memo-panel" id="panel-operating" data-tab="operating">${desk}</section>` : ""}
    <section class="memo-panel" id="panel-answers" data-tab="answers">
      ${plain ? `<div class="answers-grid plain-grid">${plainFrontHtml(run)}<div class="answers">${answerAllowed(L, run)}${answerUnsure(L, run)}${plainMoney}${unverifiedLine(L)}${wordsHtml(run)}</div></div>`
        : `${archFirst ? guidelinesHtml(run) : ""}<div class="answers-grid">${frontHtml(run)}<div class="answers">${answerAllowed(L, run)}${answerFunders(L, run)}${answerUnsure(L, run)}${answerMoney(run)}${unverifiedLine(L)}${wordsHtml(run)}</div></div>`}
      ${cohousingCardHtml(run)}
      <p class="quiet memo-disclaimer panel-disclaimer">${DISCLAIMER}</p>
    </section>
    ${compare ? `<section class="memo-panel" id="panel-comparison" data-tab="comparison"><div class="memo-compare">${compare}</div></section>` : ""}
    <section class="memo-panel" id="panel-drawings" data-tab="drawings">${figures}${areas ? `<div class="memo-areas">${areas}</div>` : ""}</section>
    <section class="memo-panel" id="panel-clauses" data-tab="clauses">${archFirst ? "" : guidelinesHtml(run)}<div class="memo-clauses">${renderClauses(res, L, changed, run)}</div></section>
    <section class="memo-panel" id="panel-ledger" data-tab="ledger">${rest[0]}</section>
    <section class="memo-panel" id="panel-inputs" data-tab="inputs"><div class="inputs-grid">${rest.slice(1).join("\n")}</div></section>
  </div>`);

  // the run pickers leave the memo before it is replaced and come back after; a picker that had focus keeps it
  const memoEl = $("#memo");
  const focused = document.activeElement && ["open-run", "compare-run"].includes(document.activeElement.id) ? document.activeElement : null;
  placeRunTools(false);
  memoEl.innerHTML = parts.join("\n");
  memoEl.className = "memo";
  memoEl.dataset.issuedManager = (run.issues || []).some(i => i.to === "manager") ? "1" : "";
  $(".memo-pane").classList.remove("no-run", "staging");
  $(".memo-pane").classList.add("has-memo");
  void memoEl.offsetWidth;  // restart the fade
  memoEl.classList.add("landed");
  placeRunTools(true);
  if (archFirst) placeSitePlan(memoEl);
  indexMemo(memoEl);
  // a picker in hand that has just made or changed a comparison sits in the Comparison tab now: show it, so the
  // keyboard is not left in a hidden panel
  renderTabs(memoEl, focused && compare ? "comparison" : null);
  wireJumps(memoEl);
  wireEnquiry(memoEl);
  if (focused && document.activeElement !== focused) focused.focus({ preventScroll: !!focused.closest("#side-by-side") });
  wireSideBySide(run);
  wireFigures(run);
  if (archFirst) { wireDrawView(refitFigures); wireArchSummary(run); }
  if (archFirst && archBoard()) wireHomesBoard(run);
  wireLedger();
  applyModeToMemo();
  wireMoneyFold();
  wireOperatorDesk();
  wireFront(() => renderMemo(run));
  wirePlainFront(run);
  if (archFirst && archCoop()) wireCoopFront(run, selectTab);
  wireAreaSchedule(run);
  setPrintFooter(run);
  syncStaleBand();
  syncIssueButton();
  syncArchitectRail();   // the architect's answers, on the left as Inputs, stand at this memo's option (architect.js)
}

/* The memo's sheet index, in its title block, as a drawing set lists its sheets (24 Nov 2026: 11,000 to 19,000 px of
   memo with no way across it but the scroll bar). Only the parts this memo has; the layouts that leave a part out hide
   its link (app.css), and a jump opens any fold the part sits in. */
// in the Reader's order, the paper's: the clauses before the drawings (app.css `order`)
const MEMO_INDEX = [
  ["plain", ".memo-panel #plain-front", "In plain words"],
  ["ask", ".memo-ask", "The ask"],
  ["build", "#ar-build", "The build under the zoning"],
  ["answers", ".memo-panel .answers:not(.ar-answers)", "The four answers"],
  ["ar-answers", ".memo-panel .ar-answers", "Allowed, and to resolve"],
  ["money", "#panel-money .answer.money", "The money"],
  ["coop", "#coop-funding", "Co-op funding"],
  ["board", "#homes-board", "The homes, floor by floor"],
  ["compare", ".memo-compare", "The comparison"],
  ["clauses", ".memo-clauses", "Clauses"],
  ["figures", ".memo-panel .figures", "Drawings"],
  ["areas", ".memo-areas", "Area schedule"],
  ["ledger", "#panel-ledger .ledger", "Ledger"],
  ["inputs", ".inputs-grid .inputs-used", "Inputs"],
  ["sources", ".inputs-grid .sources", "Sources"],
  ["stamp", ".inputs-grid .stampbox", "Fingerprint"],
];

function indexMemo(memoEl) {
  const nav = $("#memo-index", memoEl);
  if (!nav) return;
  const links = [];
  for (const [k, sel, word] of MEMO_INDEX) {
    const el = $(sel, memoEl);
    if (!el) continue;
    if (!el.id) el.id = `memo-${k}`;
    // a homeowner's money is the building's rough cost (core/state.js archHome)
    const w = k === "money" && archHome() ? "A rough cost" : word;
    links.push(`<li><a href="#${el.id}" class="jump" data-k="${k}">${h(w)}</a></li>`);
  }
  nav.innerHTML = `<span class="mi-key" aria-hidden="true">In this memo</span><ol>${links.join("")}</ol>`;
}

/* A jump inside the memo (the index, the title block's comparison): opens the folds the target sits in, brings the
   layout that shows it when this one leaves it out, scrolls to it and moves the keyboard there. Wired once on #memo. */
function wireJumps(memoEl) {
  if (memoEl.dataset.jumps) return;
  memoEl.dataset.jumps = "1";
  memoEl.addEventListener("click", e => {
    const a = e.target.closest("a.jump[href^='#']");
    if (!a) return;
    const t = document.getElementById(a.getAttribute("href").slice(1));
    if (!t) return;
    e.preventDefault();
    // a part in another tab: that tab first (26 Nov 2026), then the folds the part sits in
    const tab = tabOf(t);
    if (tab && tabbed()) selectTab(tab, { scroll: false });
    for (let d = t.closest("details"); d; d = d.parentElement ? d.parentElement.closest("details") : null) d.open = true;
    t.scrollIntoView({ behavior: scrollBehavior(), block: "start" });
    if (!t.hasAttribute("tabindex")) t.tabIndex = -1;
    t.focus({ preventScroll: true });
    // a rule's row, reached from its reference, is marked for a moment so the eye finds it in the table
    if (t.matches("tr")) { t.classList.add("is-landed"); setTimeout(() => t.classList.remove("is-landed"), 2400); }
  });
}

/* The enquiry sheet for the City, from answer 3's "By who must be hired" (5 Dec 2026, the wish list's piece 6). Wired
   once on #memo; it prints the memo on screen now. The wired flag must not share the button's attribute: it was
   `data-enquiry` on #memo itself, so every click in the memo (a tab, a fold, a link) found it and opened the print
   dialog (5 Dec 2026). */
function wireEnquiry(memoEl) {
  if (memoEl.dataset.enquiryWired) return;
  memoEl.dataset.enquiryWired = "1";
  memoEl.addEventListener("click", e => {
    if (!e.target.closest("button[data-enquiry]") || !state.run) return;
    printEnquiry(state.run, refOf);
  });
}

/* Who issued the memo, to whom and when: the first issue, which gave it its number, and the latest where there is
   another (26 Nov 2026, the third panel: the title block and the paper had no issued-by). The paper prints the same. */
const ROLE_WORD = { architect: "the architect", manager: "the development manager", operator: "the operator", reader: "the board" };

export function issuedWords(i) {
  if (!i) return "";
  const from = i.name ? `${i.name} (${ROLE_WORD[i.by] || i.by})` : (ROLE_WORD[i.by] || i.by);
  const to = i.to_name ? `${i.to_name} (${ROLE_WORD[i.to] || i.to})` : (ROLE_WORD[i.to] || i.to);
  return `issued by ${from} to ${to}, ${dateWords(i.issued_at, true)}`;
}

function issuedLine(run) {
  const list = (run.issues || []).slice().sort((a, b) => String(a.issued_at).localeCompare(String(b.issued_at)));
  if (!list.length) return "";
  const first = list[0], last = list[list.length - 1];
  return `<span class="cont issued-by">${h(cap(issuedWords(first)))}${last !== first ? `; last ${h(issuedWords(last))}` : ""}</span>`;
}

/* Beside the memo's own rules date, the next run's where the top bar's differs (26 Nov 2026, Kai: opening a memo no
   longer resets the top bar's date). The reader runs nothing, so the line is not theirs (app.css hides it). */
const nextAsOfWords = run => {
  const next = $("#as-of").value || todayISO();
  if (next === run.as_of) return "";
  // whether that matters, in the same breath (26 Nov 2026): a rule this memo read with another version by then, or none
  const n = rulesChangedBy(run, next).length;
  return ` · the next run reads ${h(dateWords(next))}: ${n ? `${n} rule${n === 1 ? "" : "s"} this memo read ${n === 1 ? "has" : "have"} another version by then` : `no rule this memo read has changed by then`}`;
};

export function syncNextAsOf() {
  const el = $("#memo-next-asof");
  if (el && state.run) el.innerHTML = nextAsOfWords(state.run);
}

/* An option's name as the reader knows it. */
export const optionName = L => (L && L.inputs && L.inputs.option && (L.inputs.option.name || L.inputs.option.id)) || "option";

/* The option in figures, under the title block, in every view (16 Nov 2026: after a run the stage's figures left
   the screen and only the folded Option card still had them): the envelope, the homes, the tiers, the tenure. */
function optionFiguresHtml(site, opt, run) {
  const units = opt.units || {};
  const n = Object.values(units).reduce((t, v) => t + (v || 0), 0);
  const tiers = opt.rent_tiers_units;
  const pm = run && run.massing && run.massing.masses && run.massing.masses.find(x => x.name === "proposed");
  // the floor area as drawn and its FSR as the engine counts it, a building kept included (8 Dec 2026, an architects'
  // panel: this cell read FSR 1.00, the option's floor area over the lot, where the ledger read 1.48 with the house
  // kept, and 9,750 m² drawn for a tower read 14,727 m² here); the option's figure beside it where the two differ.
  // Without a massing, the FSR the ledger checked.
  const F = floorOf(run && run.ledger, run && run.massing);
  const gfaShown = F.gfa;
  // a laneway house under Section 11 (R1-1) has a floor area of its own, not counted in the lot's FSR (massing.fsr_excluded)
  const ownFloor = ((((run && run.massing) || {}).masses || []).find(x => x.name === "proposed") || {}).fsr_excluded;
  const fsrSub = F.fsr != null ? `· FSR&nbsp;${h(F.fsr.toFixed(2))}${F.kept ? ` with the ${h(fmtNum(Math.round(F.kept)))}&nbsp;m² kept` : ""}${F.asked ? ` · <span class="nw">${h(fmtNum(F.asked))}&nbsp;m² asked</span>` : ""}`
    : ownFloor ? `· allowable in zoned FSR (${h(ownFloor)})` : "";
  // the interpunct that opens a cell's second part is tied to what follows it, so it never hangs at a line's end
  const cell = (k, v, sub) => `<div><b>${h(k)}</b><span>${v}${sub ? ` <span class="cont">${String(sub).replace(/^· /, "·&nbsp;")}</span>` : ""}</span></div>`;
  // the homes the plans place, beside the count the money and the funders read (17 Nov 2026: the title block said 170
  // while answer 3 said 114 fit, and nothing near the 170 said so)
  const lay = run && run.layout;
  const placed = lay && lay.units_total && lay.units_placed != null && lay.units_placed < lay.units_total ? lay.units_placed : null;
  // the homes' count in its cell and the mix on a line of its own across two cells' width (20 Nov 2026: "105 · 30
  // studio, 37 1-bed, 26 2-bed, 12 3-bed+ · 69 fit the plate (answer 3)" wrapped to four lines beside one-line cells)
  const mix = Object.entries(units).filter(([, v]) => v).map(([k, v]) => `<span class="nw">${v} ${UNIT_WORD[k] || k}</span>`).join(", ");
  return `<div class="memo-figures">
    ${cell("Storeys", opt.storeys != null ? h(opt.storeys) : "<i>not given</i>", opt.height_m != null ? `· ${h(opt.height_m)}&nbsp;m` : "")}
    ${cell("Floor area", gfaShown != null ? `${h(fmtNum(gfaShown))}&nbsp;m²` : "<i>not given</i>", fsrSub)}
    ${cell("Homes", n ? h(n) : "<i>not given</i>", placed != null ? `<span class="warn-text">·&nbsp;<span class="nw">${h(placed)} fit</span> the floors in the first plans (answer 3)</span>` : "")}
    ${mix ? `<div class="mix-cell"><b>Mix</b><span>${mix}</span></div>` : ""}
    ${cell("Rent tiers", tiers ? tierWords(tiers, n) : "<i>not split</i>", "")}
    ${cell("Tenure", h(tenureWords(opt) || "not set"), opt.housing_agreement_years ? `· <span class="nw">${h(opt.housing_agreement_years)}‑year agreement</span>` : "")}
    ${plateCell(cell, pm)}
  </div>`;
}

/* The plate, or why there is none: a dimension at or below zero means the yards leave no room on the lot, and the
   memo says so in words instead of printing a negative width (17 Nov 2026: 609 Heatley Ave read "34.2 × -6.6 m ·
   -225.7 m² a floor" under "Allowed outright"). */
function plateCell(cell, pm) {
  if (!pm) return cell("Plate", "<i>no massing</i>", "");
  const w = Number(pm.plate_width_m), d = Number(pm.plate_depth_m), a = Number(pm.plate_area_m2);
  if (!(w > 0) || !(d > 0) || !(a > 0)) return cell("Plate", `<span class="warn-text">no plate fits</span>`, "· the yards leave no room on the lot; the architect checks the setbacks");
  return cell("Plate", `${h(pm.plate_width_m)} × ${h(pm.plate_depth_m)}&nbsp;m`, `· <span class="nw">${h(fmtNum(pm.plate_area_m2))} m²</span> a floor`);
}

/* The rent tiers, and a warning where they do not add up to the homes (17 Nov 2026: 30 / 49 / 20 printed under 176
   homes, the split of an earlier 99, and the fund's check failed on it without the title block saying why). */
function tierWords(t, n) {
  const sum = (t.market || 0) + (t.rgi || 0) + (t.deep_subsidy || 0);
  const words = `${h(t.market || 0)} market · ${h(t.rgi || 0)} RGI · ${h(t.deep_subsidy || 0)} deep subsidy`;
  return n && sum !== n ? `${words} <span class="warn-text">· ${h(sum)} of ${h(n)} homes</span>` : words;
}

/* Whether a ledger result takes a reference: every rule that applies to this site does, whatever its status; one
   written for another district, or with no version in force on the date, is listed but not numbered (20 Nov 2026,
   Kai: with 48 other districts' schedules in the stack, 998 E 19th Ave's rezoning policy had become A20). The engine
   marks those results `elsewhere`; a ledger written before that says so in its finding. engine.takes_ref is the twin. */
export const takesRef = r => !(r && (r.elsewhere || (r.status === "not_applicable" && /^(Written for |No version of this rule is in force)/.test(r.finding || ""))));

/* The paper memo's references, A1 to F7: the layer's letter and the rule's place among the rules that apply here, in
   the ledger's order. The screen cites the same, so a planner's "re C5" means the same thing in both renderings. Pure. */
export function memoRefs(res) {
  const refOf = {}, n = {};
  for (const r of res || []) {
    if (!takesRef(r)) continue;
    n[r.layer] = (n[r.layer] || 0) + 1;
    refOf[r.rule_id] = `${r.layer}${n[r.layer]}`;
  }
  return refOf;
}

export const refOf = id => (state.refOf && state.refOf[id]) || "";

/* A rule's reference, A1 and on, as a link to its row in the ledger: its numbers, its version and its source (26 Nov 2026,
   an architect's session: tracing A3 to its clause took the answer, the Clauses tab and the Ledger tab, by eye). The
   ledger row links to nothing but its source. */
export const refTagOf = (id, self = false) => (!refOf(id) ? ""
  : self ? `<b class="ref">${h(refOf(id))}</b> `
  : `<a class="ref jump" href="#rule-${h(id)}" title="${h(refOf(id))} in the ledger: its numbers and its source">${h(refOf(id))}</a> `);

/* A rule id with a break allowed after each dot and underscore, so a narrow column wraps it between its words. */
export const idBreak = id => h(id).replace(/([._])/g, "$1<wbr>");

/* What kind of comparison this is: the rules moved (another as-of date or other rule files), two options were read
   under the same rules, or the two runs are the same. attachCause decides it from the two ledgers when it can. */
export function compareKind(d) {
  if (d.kind) return d.kind;
  return d.rules_changed || d.previous_as_of !== d.current_as_of ? "rules" : "options";
}

/* Every printed page carries the address, the date and the memo's revision in its footer, and its page number. */
function setPrintFooter(run) {
  let st = $("#print-page");
  if (!st) { st = document.createElement("style"); st.id = "print-page"; document.head.appendChild(st); }
  const site = (run.ledger && run.ledger.inputs && run.ledger.inputs.site) || {};
  const text = `First Read · ${site.address || site.id || ""} · rules as of ${dateWords(run.as_of)} · ${rev(run.run_id)}`.replace(/["\\\n]/g, " ");
  st.textContent = `@media print { @page { margin: 14mm 14mm 16mm;
    @bottom-left { content: "${text}"; font: 7.5pt "IBM Plex Mono", monospace; color: #444; }
    @bottom-right { content: counter(page) " / " counter(pages); font: 7.5pt "IBM Plex Sans", sans-serif; color: #444; } } }`;
}

/* The two run pickers. With two runs compared they head the Side by side card's A and B columns, so the choice
   sits above what it changes; otherwise, and whenever the memo is about to be replaced, they sit above the memo.
   In the card their keys name the column; a hidden phrase keeps what each one does in its accessible name. */
const RUN_TOOLS = [["open", "#tool-open", "This memo", " (open another memo)"], ["compare", "#tool-compare", "Compared with", " (choose the memo to compare with)"]];

export function placeRunTools(intoMemo) {
  placeActions(intoMemo);
  const tools = $(".memo-tools");
  for (const [slot, id, word, purpose] of RUN_TOOLS) {
    const label = $(id), eyebrow = $(".eyebrow", label);
    if (!eyebrow.dataset.text) eyebrow.dataset.text = eyebrow.textContent;
    let hint = $(".tool-purpose", label);
    if (!hint) { hint = document.createElement("span"); hint.className = "sr-only tool-purpose"; eyebrow.after(hint); }
    const cell = intoMemo ? $(`#side-by-side [data-slot="${slot}"]`) : null;
    if (cell) { cell.prepend(label); eyebrow.textContent = word; hint.textContent = purpose; }
    else { tools.insertBefore(label, $("#compare-note")); eyebrow.textContent = eyebrow.dataset.text; hint.textContent = ""; }
  }
  // with both pickers in the Side by side card the row above the memo has nothing left to show
  tools.hidden = !$(".tool", tools);
}

/* The memo's actions, Download PDF first, sit in its title block (16 Nov 2026; before, at the foot of a page some
   9,000 px long), with the issue form and the Export to Revit panel opening under them (24 Nov 2026: the Revit panel
   opened some 17,900 px below its button). Whenever the memo is about to be replaced they go back to the export
   footer, so they are never thrown away with it; the footer shows only while it holds them. */
function placeActions(intoMemo) {
  // (26 Nov 2026) issuing moved to the top bar, beside the Revision it numbers; its form goes with it
  const bar = $("#export-actions"), board = $("#board-panel"), revit = $("#export-panel"), foot = $("#step-export");
  if (!bar || !foot) return;
  const slot = intoMemo ? $("#memo-actions") : null;
  if (slot) { slot.append(bar, board, revit); foot.hidden = true; return; }
  if (bar.parentElement !== foot) { $("h2", foot).after(bar); bar.after(board); foot.append(revit); }
  foot.hidden = false;
}

function renderInputs(site, opt) {
  const u = opt.units || {};
  // the counts as the title block gives them, and what is not given said in words (17 Nov 2026: "owner: —.",
  // "units studio 35, one bed 70")
  const units = Object.entries(u).filter(([, v]) => v != null).map(([k, v]) => `${v} ${UNIT_WORD[k] || k.replace(/_/g, " ")}`).join(", ");
  const tenure = tenureWords(opt);
  const owner = site.owner || optWord("site", "owner_type", site.owner_type);
  const given = (x, unit) => (x == null ? null : `${fmtNum(x)}${unit}`);
  const figs = [given(opt.storeys, " storeys"), given(opt.height_m, " m"), given(opt.gfa_m2, " m² of floor area")].filter(Boolean).join(", ") || "storeys, height and floor area not given";
  return `<section class="card section inputs-used">
    <h2>Inputs</h2>
    <ul>
      <li>Site <code>${h(site.id)}</code>: ${h(site.zoning_district || "district not given")}, ${site.site_area_m2 != null ? `${h(fmtNum(site.site_area_m2))} m²` : "lot area not given"}${site.frontage_m != null ? `, ${h(site.frontage_m)} × ${h(site.depth_m)} m` : ""}; ${owner ? `owner ${h(owner)}` : "owner not given"}.</li>
      <li>Option <code>${h(opt.id)}</code>: ${h(figs)}; ${units ? `homes ${h(units)}` : "homes not given"}; ${tenure ? `tenure ${h(tenure)}` : "tenure not given"}.</li>
      ${site.notes ? `<li>Site notes: <span class="cont">${h(site.notes)}</span></li>` : ""}
      ${opt.notes ? `<li>Option notes: <span class="cont">${h(opt.notes)}</span></li>` : ""}
    </ul>
  </section>`;
}

function renderSources(res, site, opt) {
  const seen = new Set();
  const items = [];
  // the documents behind the rules that applied here; a rule for another district or program is named under Clauses,
  // its document is not this memo's source (17 Nov 2026: a C-2 memo listed the RM-1, RT-4 and CD-1 sources)
  for (const r of res) {
    if (r.status === "not_applicable") continue;
    const s = r.source || {};
    const key = `${s.title || ""}|${s.url || ""}`;
    if (!s.title && !s.url) continue;
    if (seen.has(key)) continue;
    seen.add(key);
    items.push(`<li>${s.url ? `<a href="${h(s.url)}" target="_blank" rel="noopener">${h(s.title || s.url)}</a>` : h(s.title)}${s.verify ? ` <span class="verify">(verify: ${h(s.verify)})</span>` : ""}</li>`);
  }
  for (const s of (site.sources || []).concat(opt.sources || [])) {
    const key = `${s.title || ""}|${s.url || ""}`;
    if (seen.has(key)) continue;
    seen.add(key);
    items.push(`<li>${s.url ? `<a href="${h(s.url)}" target="_blank" rel="noopener">${h(s.title || s.url)}</a>` : h(s.title)}</li>`);
  }
  return `<section class="card section sources">
    <h2>Sources</h2>
    <ul>${items.join("")}</ul>
  </section>`;
}

/* The rules this memo read, and their fingerprint: the one place the stamp's hash is shown. */
function renderStamp(run, runId) {
  const st = run.stamp;
  const files = Object.entries(st.rules_files || {}).map(([f, hsh]) => `<li><code>${h(f)}</code> <span class="hash">${h(hsh.slice(0, 16))}…</span></li>`).join("");
  return `<section class="card section stampbox">
    <h2>Rules fingerprint</h2>
    <p>This memo, ${h(rev(runId))} on this site, read the rule files below and the versions in force on ${h(dateWords(run.as_of))}, with engine ${h(run.engine_version || "")}. Together they are fingerprinted, so the same inputs under the same fingerprint always give the same memo; change one number in one rule and the fingerprint changes. A site's memos are numbered as revisions, R1, R2 and so on, in the order they were issued; a run not yet issued is a draft, named by the time it was made.</p>
    <p class="hash">Fingerprint ${h(st.stamp)} · rules hash (SHA-256 over all rule files) ${h(st.rules_hash)}</p>
    <ul>${files}</ul>
  </section>`;
}
