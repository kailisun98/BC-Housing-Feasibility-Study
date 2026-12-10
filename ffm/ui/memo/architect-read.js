/* The architect's read, in five parts (8 Dec 2026). Kai: "Redesign the Results viewer. It should be cleaner. the current
   header is nice and can be kept but for below 01. Summary, 2 Site plan 3. Drawings 4. Area Schedule 5. Ledger."
     Summary        the build as applied to the zoning district (a rezoning shows the zoning before and after), then
                    "Is it allowed?", then "What should be resolved?"
     Site plan      the plan with its context, and the code site plan
     Drawings       the layout tool (the plans and the block editor), with the axonometric and the section a press away
     Area schedule  the homes by type and the areas floor by floor
     Ledger         the limits clause by clause, the clauses applied, the full ledger, the inputs and the sources
   memo.js draws these panels for the Architect only; every other layout reads the memo as before.

   Nothing here is worked out: the build's figures are the run's massing and layout, the build against the schedule is
   the engine's guidelines table (ffm/package.py), and the zoning before and after a rezoning are two readings of the
   site from /api/read-site (ffm/limits.py), one without the tested district and one with it. */

import { $, $$, fmtNum, h, pill } from "../core/util.js";
import { editor, state } from "../core/state.js";
import { postJSON } from "../core/api.js";
import { loaded } from "../core/lazy.js";
import { answerAllowed, answerUnsure, unverifiedLine } from "./answers.js";
import { r11BuildingsHtml, r11ChecksHtml, r11Lead, r11MixWords } from "../r11.js";
import { isLaneway } from "../figures/lane-plans.js";

const KIND = { maximum: "at most", minimum: "at least" };
const cap = s => String(s || "").charAt(0).toUpperCase() + String(s || "").slice(1);
const proposedMass = run => ((run.massing || {}).masses || []).find(x => x.name === "proposed") || null;
const homesOf = units => Object.values(units || {}).reduce((t, v) => t + (Number(v) || 0), 0);

function figure(v, unit) {
  if (v == null || v === "") return `<span class="ar-none">not set</span>`;
  if (typeof v !== "number") return h(String(v));
  return `${h(Number.isInteger(v) ? fmtNum(v) : String(Math.round(v * 100) / 100))}${unit ? ` ${h(unit)}` : ""}`;
}

/* The zoning before and after, read once for a memo: {before, after} are the limits sheets (limits.py `sheet_`). */
const READ = new Map();

function readZoning(run) {
  const L = run.ledger, site = L.inputs.site;
  if (!site.tested_district) return null;
  if (READ.has(run.run_id)) return READ.get(run.run_id);
  const as_of = L.run.as_of;
  const before = { ...site }; delete before.tested_district;
  const one = s => postJSON("/api/read-site", { site: s, as_of }).then(r => (r && r.limits) || null).catch(() => null);
  const p = Promise.all([one(before), one(site)]).then(([b, a]) => ({ before: b, after: a }));
  READ.set(run.run_id, p);
  return p;
}

const cellOf = (row, t) => (row && ((row.by_tenure && row.by_tenure[t]) || row.same)) || null;
const rowOf = (sheet, name) => ((sheet && sheet.rows) || []).find(r => String(r.figure || "").toLowerCase() === String(name || "").toLowerCase()) || null;

function limitCell(sheet, name, t) {
  if (!sheet) return `<span class="ar-none">not read</span>`;
  const r = rowOf(sheet, name), c = cellOf(r, t);
  if (!c || c.text == null) return `<span class="ar-none">not set</span>`;
  // a cell may carry its own kind and a line under it (RT-3's front yard: at most 3.7 m, at least the neighbours' average)
  const kind = c.kind ? KIND[c.kind] : c.value != null ? KIND[r.kind] : "";
  return `${kind ? `<span class="gl-kind">${kind}</span> ` : ""}${h(c.text)}${c.sub ? `<br><span class="gl-kind">${h(c.sub)}</span>` : ""}`;
}

function fillCell(sheet, t) {
  const f = sheet && (sheet.fill || {})[t];
  if (!sheet) return `<span class="ar-none">not read</span>`;
  if (!f || !f.storeys) return `<span class="ar-none">no building in the limits</span>`;
  return `${h(fmtNum(f.gfa_m2))} m² · ${h(f.storeys)} ${f.storeys === 1 ? "storey" : "storeys"}`;
}

/* 1. The build as applied to the zoning district. */
function buildHtml(run, L) {
  const g = run.guidelines || {}, site = L.inputs.site, opt = L.inputs.option;
  const pm = proposedMass(run), lay = run.layout;
  const tested = !!site.tested_district && g.basis === "tested";
  const district = g.district || site.tested_district || site.zoning_district || "the zoning";
  const homes = lay ? lay.units_total : homesOf(opt.units);
  const facts = [
    pm && pm.storeys ? [`${pm.storeys}`, pm.storeys === 1 ? "storey" : "storeys"] : null,
    pm && pm.height_m ? [`${fmtNum(pm.height_m)} m`, "high"] : null,
    pm && pm.gfa_m2 ? [`${fmtNum(Math.round(pm.gfa_m2))} m²`, "floor area"] : null,
    pm && pm.fsr != null ? [Number(pm.fsr).toFixed(2), "FSR"] : null,
    homes ? [`${homes}`, homes === 1 ? "home" : "homes"] : null,
  ].filter(Boolean);
  const rows = (g.rows || []).filter(r => r.figure);
  const cols = tested
    ? `<th scope="col" class="num">Current zoning<span class="ar-d">${h(g.in_force || site.zoning_district || "not found")}</span></th><th scope="col" class="num ar-on">Zoning proposed<span class="ar-d">${h(district)}</span></th>`
    : `<th scope="col" class="num ar-on">The zoning<span class="ar-d">${h(district)}</span></th>`;
  // the build is what the table is about: its column is set off from the zoning's, its header names the option, its
  // figures are the larger (8 Dec 2026, Kai: "add hierarchy by distinguishing 'This Build'")
  // the option's short name under the head ("A · Courtyard"; a long name to its first clause, "What-if")
  const nm = String(opt.name || "").trim(), two = nm.split(" · ").slice(0, 2).join(" · ");
  const thisName = two.length <= 32 ? two : nm.split(/[:(·]/)[0].trim().slice(0, 32);
  const body = rows.map(r => {
    const limit = r.limit_kind === "listed" ? figure(r.limit, "") : `${KIND[r.limit_kind] ? `<span class="gl-kind">${KIND[r.limit_kind]}</span> ` : ""}${figure(r.limit, r.unit)}`;
    const mine = r.figure === "Use" && r.building && r.building !== r.proposed ? ` title="${h(cap(r.building))}"` : "";
    // the status is the build's: shaded with its column (8 Dec 2026, Kai: "status should be shaded in with 'this build'")
    return `<tr><th scope="row">${h(r.figure)}</th>${tested ? `<td class="num ar-before" data-before="${h(r.figure)}"><span class="ar-none">reading…</span></td>` : ""}<td class="num ar-on">${limit}</td><td class="num ar-this"${mine}><b>${figure(r.drawn ?? r.proposed, r.unit)}</b>${r.drawn != null ? `<br><span class="gl-kind">${figure(r.proposed, r.unit)} asked</span>` : ""}</td><td class="ar-st">${pill(r.drawn_status || r.status)}</td></tr>`;
  }).join("");
  const most = tested ? `<tr class="ar-most"><th scope="row">The most the limits allow</th><td class="num ar-before" data-before-fill><span class="ar-none">reading…</span></td><td class="num ar-on" data-after-fill><span class="ar-none">reading…</span></td><td class="num ar-this"><b>${pm && pm.gfa_m2 ? `${h(fmtNum(Math.round(pm.gfa_m2)))} m² · ${h(pm.storeys)} ${pm.storeys === 1 ? "storey" : "storeys"}` : `<span class="ar-none">not set</span>`}</b></td><td class="ar-st"></td></tr>` : "";
  const table = rows.length
    ? `<div class="table-scroll" tabindex="0" role="region" aria-labelledby="ar-build-h"><table class="gl-table ar-table"><thead><tr><th scope="col">Figure</th>${cols}<th scope="col" class="num ar-this">This build<span class="ar-d">${h(thisName || "as drawn")}</span></th><th scope="col" class="ar-st">Status</th></tr></thead><tbody>${most}${body}</tbody></table></div>`
    : `<p class="quiet">${h(g.note || "The rules hold no schedule for this zoning, so the build cannot be set against its limits.")}</p>`;
  const lead = tested
    ? `A rezoning from ${h(g.in_force || site.zoning_district || "the current zoning")} to ${h(district)}, proposed here and not in force: meeting ${h(district)}'s limits is a condition of the rezoning, not a permission.`
    : `Read against ${h(district)}, the zoning in force.`;
  return `<section class="card ar-build" id="ar-build" aria-labelledby="ar-build-h">
      <h2 id="ar-build-h"><span class="badge">1</span> The build under ${h(district)}</h2>
      ${facts.length ? `<dl class="ar-facts">${facts.map(([v, w]) => `<div><dt>${h(w)}</dt><dd>${h(v)}</dd></div>`).join("")}</dl>` : ""}
      <p class="ar-lead">${lead}</p>
      ${table}
      ${g.note && rows.length ? `<p class="quiet">${h(g.note)}</p>` : ""}
      ${opt.r11 ? `<h3 class="ar-sub" id="ar-r11-h">The R1-1 form, as the schedule's multiplex rules read it</h3><div id="ar-r11" aria-live="polite"><p class="quiet">Reading the form…</p></div>` : ""}
    </section>`;
}

/* Which of the Summary's folds are open, kept across redraws of the memo (8 Dec 2026, Kai: "all the text below looks
   too cluttered below the table. Use best UI practices and group/collapse non-essential information", and for answer
   2 "also collapse nonessential information"): the answer stays in view, the reasons fold under it. */
const FOLD = {};

function foldHtml(id, summary, inner, open = false) {
  return `<details class="ar-fold" data-fold="${h(id)}"${(FOLD[id] ?? open) ? " open" : ""}><summary>${summary}</summary><div class="ar-fold-body">${inner}</div></details>`;
}

function keepFolds(root) {
  $$("details.ar-fold[data-fold]", root || document).forEach(d => {
    if (d._kept) return;
    d._kept = true;
    d.addEventListener("toggle", () => { FOLD[d.dataset.fold] = d.open; });
  });
}

/* Answer 2 for the architect: the verdict and the three routes stay; the drawing of allowed against proposed, the
   finding and the rules read by figure fold under them. The answer's own markup (answers.js) is unchanged. */
function foldAllowed(html) {
  const t = document.createElement("template");
  t.innerHTML = String(html).trim();
  const card = t.content.firstElementChild;
  if (!card) return html;
  const rest = [...card.children].filter(el => !el.matches("h2, .verdict, .routes"));
  if (!rest.length) return html;
  const n = card.querySelectorAll(".rule-list > li").length;
  const wrap = document.createElement("div");
  rest.forEach(el => wrap.appendChild(el));
  const tpl = document.createElement("template");
  tpl.innerHTML = foldHtml("allowed", `Why: the heights to scale and the rules read${n ? ` <span class="cont">· ${n} ${n === 1 ? "rule" : "rules"}</span>` : ""}`, wrap.innerHTML);
  card.appendChild(tpl.content);
  return card.outerHTML;
}

export function archSummaryHtml(run, L) {
  return `${buildHtml(run, L)}
    <div class="answers ar-answers">
      ${foldAllowed(answerAllowed(L, run, { n: 2 }))}
      ${answerUnsure(L, run, { n: 3, title: "What should be resolved?" })}
      ${unverifiedLine(L)}
    </div>`;
}

/* An R1-1 form (option.r11, r11.js): the buildings, the homes in them and the schedule's checks, read again from the
   memo's own site and option by the engine (ffm/r11.py through /api/read-design); nothing is worked out here. */
function wireR11Read(run) {
  const L = run.ledger, o = L.inputs.option || {};
  const box = $("#ar-r11");
  if (!box || !o.r11) return;
  postJSON("/api/read-design", { site: L.inputs.site, design: { tenure: o.tenure, r11: o.r11 }, as_of: L.run.as_of }).then(res => {
    const D = res && res.design, R = D && D.r11;
    if (state.run !== run || !$("#ar-r11")) return;
    if (!R || !R.option || !(R.option.blocks || []).length) { box.innerHTML = `<p class="quiet">The form could not be read again from this memo's site.</p>`; return; }
    const n = Number(R.option.units) || 0, nb = (R.option.blocks || []).length;
    // one line in view, the buildings and the checks folded under it; a check not met opens its fold (8 Dec 2026)
    const oks = [...(R.option.checks || []).map(c => !!c.ok), ...(((R.stats || {}).rows) || []).filter(r => r.ok != null).map(r => !!r.ok)];
    const short = oks.filter(ok => !ok).length, met = oks.length - short;
    box.innerHTML = `<p class="ar-lead"><b>${h(String((R.form || {}).name || "").split(":")[0])}</b>: ${n} ${n === 1 ? "home" : "homes"}${r11MixWords(R.option.mix) ? ` (${h(r11MixWords(R.option.mix))})` : ""} in ${nb} ${nb === 1 ? "building" : "buildings"}. ${oks.length ? (short ? `<b class="warn-text">${short} of the schedule's ${oks.length} checks not met.</b>` : `The schedule's ${oks.length} checks met.`) : ""}</p>
      ${foldHtml("r11-buildings", "The buildings, floor by floor", `<dl class="arch-derived r11-derived">${r11BuildingsHtml(R)}</dl>`)}
      ${foldHtml("r11-checks", `The schedule's checks${oks.length ? ` <span class="cont">· ${met} met${short ? `, ${short} not` : ""}</span>` : ""}`, `<p class="ar-lead">${r11Lead(R)}</p>${r11ChecksHtml(R)}`, short > 0)}`;
    keepFolds(box);
  }).catch(() => { box.innerHTML = `<p class="quiet">The form could not be read again.</p>`; });
}

/* The zoning before and after, filled in once the two readings are back. */
export function wireArchSummary(run) {
  keepFolds($("#panel-summary"));
  wireR11Read(run);
  const p = readZoning(run);
  if (!p) return;
  const t = (run.ledger.inputs.option || {}).tenure || "social_housing";
  p.then(z => {
    const card = $("#ar-build");
    if (!card || state.run !== run) return;
    const tOf = sheet => ((sheet && sheet.tenures) || []).some(x => x.key === t) ? t : (((sheet && sheet.tenures) || [])[0] || {}).key || t;
    $$("[data-before]", card).forEach(td => { td.innerHTML = limitCell(z.before, td.dataset.before, tOf(z.before)); });
    const bf = $("[data-before-fill]", card), af = $("[data-after-fill]", card);
    if (bf) bf.innerHTML = fillCell(z.before, tOf(z.before));
    if (af) af.innerHTML = fillCell(z.after, tOf(z.after));
  });
}

/* Area schedule, first card: the homes by type as the layout sizes them, asked and placed. */
export function archUnitsHtml(run) {
  const lay = run.layout;
  if (!lay || !(lay.program || []).length) return "";
  const placed = ((lay.area_schedule || {}).totals || {}).homes || {};
  const units = lay.program.filter(b => b.net_m2_each != null);
  const rest = lay.program.filter(b => b.net_m2_each == null);
  const n = v => (v == null ? `<span class="ar-none">not set</span>` : h(fmtNum(Math.round(v * 10) / 10)));
  const unitRows = units.map(b => `<tr><th scope="row">${h(b.label)}</th><td class="num">${h(b.count)}</td><td class="num">${h(placed[b.key] ?? 0)}</td><td class="num">${n(b.net_m2_each)}</td><td class="num">${n(b.gross_m2_each)}</td><td class="num">${n(b.area_m2)}</td></tr>`).join("");
  const sum = units.reduce((t, b) => t + (Number(b.area_m2) || 0), 0);
  const restRows = rest.map(b => `<tr><th scope="row">${h(b.label)}</th><td class="num">${b.count > 1 ? h(b.count) : ""}</td><td></td><td></td><td></td><td class="num">${n(b.area_m2)}</td></tr>`).join("");
  // a by-law form (R1-1's multiplex, layout.py `building_option`) sizes its homes by its own floor-area bands: BC
  // Housing's minimums are not what it is drawn to (8 Dec 2026, Kai: that line "does not apply")
  const o = ((run.ledger || {}).inputs || {}).option || {};
  const form = o.r11 ? "the R1-1 form" : (o.massing || {}).form ? "the form" : "";
  const note = form
    ? `Each home as ${form} sizes it, by its own floor-area bands, gross with its walls; the floors below say where they stand.`
    : "Each home at BC Housing's minimum net area and the allowance the option carries, gross with its partitions; the floors below say where they stand.";
  return `<section class="card ar-units" id="ar-units" aria-labelledby="ar-units-h">
      <h2 id="ar-units-h">Homes and program <span class="cont">· ${h(lay.units_placed)} of ${h(lay.units_total)} homes placed by the first plans</span></h2>
      <div class="table-scroll" tabindex="0" role="region" aria-labelledby="ar-units-h"><table class="plain area-table"><thead><tr><th scope="col">Type</th><th scope="col" class="num">Asked</th><th scope="col" class="num">Placed</th><th scope="col" class="num">Net m² each</th><th scope="col" class="num">Gross m² each</th><th scope="col" class="num">Area m²</th></tr></thead>
        <tbody>${unitRows}${units.length ? `<tr class="total"><th scope="row">Homes</th><td class="num">${h(lay.units_total)}</td><td class="num">${h(lay.units_placed)}</td><td></td><td></td><td class="num">${n(sum)}</td></tr>` : ""}${restRows}</tbody></table></div>
      <p class="cont">${h(note)}</p>
    </section>`;
}

// ---- Drawings: one drawing at a time

let drawView = "layout";
// 8 Dec 2026 (Kai: "change 'layout' to 'plans'"): the label only; the key stays, so the CSS and the state read as before
// 9 Dec 2026 (Kai: "show approximate bubble program floor plans in the drawings tab"): Bubble plans, after the plans
const DRAW = [["layout", "Plans"], ["bubbles", "Bubble plans"], ["axon", "Axonometric"], ["section", "Section"], ["more", "Stacking and elevations"]];

/* The drawing switch, and the block editor's one way in at its right end (8 Dec 2026, Kai: "Edit blocks is too hidden",
   laid out by a UX designer's brief the same day): an Ink pill on every view, where it had been a small grey pill in
   FIG 03's head behind the amber stamp, with a second way in ("Massing and plans") under another name and an editor
   that opened by itself. The pill turns quiet and reads "Close the editor" while the editor is open (editors/blocks.js). */
export function drawViewHtml(run, { homes = false } = {}) {
  if (!(run.layout && run.sheets)) return "";
  // a cohousing group (8 Dec 2026, Kai: "simple blocks sized by unit that can be played with by everyday people, not
  // specialized like architects"): the plans are the homes board (homes-board.js), the three drawings a group reads, and
  // no block editor
  // a laneway house is one home: its first view is its rooms (figures/lane-plans.js)
  if (homes) return `<div class="ar-draw-bar"><div class="seg ar-draw" role="group" aria-label="Which drawing">${DRAW_HOMES.map(([k, w]) => [k, k === "layout" && isLaneway(run) ? "The rooms" : w]).map(([k, w]) => `<button type="button" class="segbtn" data-draw="${k}" aria-pressed="${(drawView === "more" ? "layout" : drawView) === k}">${w}</button>`).join("")}</div></div>`;
  return `<div class="ar-draw-bar"><div class="seg ar-draw" role="group" aria-label="Which drawing">${DRAW.map(([k, w]) => `<button type="button" class="segbtn" data-draw="${k}" aria-pressed="${drawView === k}">${w}</button>`).join("")}</div>
      <button type="button" class="btn btn-primary" id="edit-blocks" aria-expanded="false" aria-controls="sheet-editor" title="Move, size, add or remove the blocks of the plans, floor by floor; the engine checks every move">Edit blocks</button></div>`;
}
const DRAW_HOMES = [["layout", "The homes"], ["axon", "In 3D"], ["section", "Section"]];

function showDraw(panel, k, refit) {
  drawView = k;
  panel.dataset.draw = k;
  $$("[data-draw]", panel).forEach(b => b.setAttribute("aria-pressed", String(b.dataset.draw === k)));
  // the plans sheet holds both the plans and their axonometric: its own switch is pressed for the one asked
  if (k === "layout" || k === "axon") {
    const want = k === "axon" ? "axon" : "plans";
    const b = $(`.figure.sheet[data-sheet="plans"] [data-sheet-view="${want}"]`, panel);
    if (b && b.getAttribute("aria-pressed") !== "true" && !(want === "plans" && editor.open)) b.click();
  }
  // the editor stands on the plans: another drawing puts it away
  if (k !== "layout" && editor.open && loaded.blocks) loaded.blocks.closeEditor();
  // a drawing measured while hidden is measured again once shown: the section, and the homes board's own 3D (figures/
  // cards.js, 10 Dec 2026)
  if ((k === "section" || k === "axon") && refit) requestAnimationFrame(refit);
}

/* Another drawing while the editor holds changes not applied asks first: closing it drops them (8 Dec 2026). */
function leaveEditor() {
  if (!editor.open || !editor.dirty) return true;
  return window.confirm("The block editor has changes not applied to the option. Close it without applying them?");
}

export function wireDrawView(refit) {
  const panel = $("#panel-drawings");
  if (!panel || !$(".ar-draw", panel)) return;
  if (!$$(".ar-draw [data-draw]", panel).some(b => b.dataset.draw === drawView)) drawView = "layout";
  showDraw(panel, drawView, refit);
  $$(".ar-draw [data-draw]", panel).forEach(b => b.addEventListener("click", () => {
    if (b.dataset.draw !== drawView && b.dataset.draw !== "layout" && !leaveEditor()) return;
    showDraw(panel, b.dataset.draw, refit);
  }));
}

/* Edit blocks, and an open item's link to it (figures/cards.js `openBlocks`), land on the plans. */
export function drawLayout() { const panel = $("#panel-drawings"); if (panel && $(".ar-draw", panel)) showDraw(panel, "layout", null); }

/* The plan with its context and the code site plan leave the drawings for their own part. Called once the memo is in
   the page and before the figures are wired, so every id and handler stands where it is found. */
export function placeSitePlan(memoEl) {
  const to = $("#panel-siteplan .figures", memoEl);
  if (!to) return;
  const plan = $('#panel-drawings .figure[data-fig="plan"]', memoEl), code = $('#panel-drawings .figure[data-sheet="site"]', memoEl);
  if (plan) to.appendChild(plan);
  if (code) to.appendChild(code);
  if (!plan && !code) to.innerHTML = `<div class="card figure"><p class="note">No site plan in this run: the massing could not be drawn.</p></div>`;
}
