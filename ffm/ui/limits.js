/* The limits before any program (5 Dec 2026, wish list piece 3; the architect's walk-through: "the limits arrive after
   the program", and a run with no figures dropped FSR and height from its table). As soon as an architect uses a site,
   the memo pane shows what the district allows this lot by tenure, each figure with its clause and pages (ffm/limits.py,
   read with the site at /api/read-site); the envelope filled for one tenure, drawn as FIG 01 and FIG 02 with the
   memo's own plan and section; and "Fill the envelope", which writes that building's storeys, height and floor area
   into the option. Nothing here is a verdict: those come with the run. */

import { $, $$, fmtNum, h, setStatus } from "./core/util.js";
import { guide, state } from "./core/state.js";
import { OPTION_FIELDS } from "./fields.js";
import { refreshSummary, renderForm } from "./schedule.js";
import { blankOption, onOptionChange } from "./files.js";
import { fitLabels, outrightLimit, siteContext } from "./figures/common.js";
import { figPlan } from "./figures/plan.js";
import { figSection } from "./figures/section.js";
import { dateWords } from "./memo/memo.js";

const STATUS_WORD = { pass: "Outright", conditional: "Conditional approval", uncertain: "A question for the City", fail: "Not listed" };
const KIND = { maximum: "at most", minimum: "at least" };

/* The tenure drawn and offered to fill: the one chosen here, else the option's, else the one the lot is read for. */
export function limitsTenure(L) {
  const keys = ((L && L.tenures) || []).map(t => t.key);
  const pick = [guide.limitsTenure, state.option && state.option.tenure, state.site && state.site.reading_as && state.site.reading_as.tenure, "social_housing"];
  return pick.find(t => t && keys.includes(t)) || keys[0] || "social_housing";
}

const cellOf = (row, t) => (row.by_tenure && row.by_tenure[t]) || row.same || {};

function cellHtml(c, row) {
  if (!c || c.text == null) return `<i class="muted">not recorded</i>`;
  // a cell may carry its own kind (RT-3's front yard: at most 3.7 m; limits.py)
  const k = c.kind ? KIND[c.kind] : c.value != null ? KIND[row.kind] : "";
  const kind = k ? `<span class="gl-kind">${k}</span> ` : "";
  const text = row.figure === "Use" ? h(STATUS_WORD[c.status] || c.text) : h(c.text);
  return `${kind}<b>${text}</b>${c.note ? `<span class="lim-note">${h(c.note)}</span>` : ""}`;
}

function clauseHtml(cite) {
  if (!cite) return `<span class="gl-kind">derived</span>`;
  const what = cite.clause || "the schedule";
  const link = cite.url ? `<a href="${h(cite.url)}" target="_blank" rel="noopener">${h(what)}</a>` : h(what);
  return `${link}${cite.pages ? ` <span class="gl-kind">${h(cite.pages.replace(/^pages?/, "p."))}</span>` : ""}${cite.verified ? "" : ` <span class="gl-unverified">unverified</span>`}`;
}

/* The sheet's rows for one tenure, as Figure | Limit | Clause: the architect's sheet and Inputs column (architect.js,
   7 Dec 2026), where the tenure is chosen beside it and three columns of tenures would not fit. */
export function limitsRowsHtml(L, t) {
  if (!L || !(L.rows || []).length) return `<p class="help">${h((L && L.note) || "The rules hold no schedule for this district.")}</p>`;
  const body = L.rows.map(r => `<tr><th scope="row">${h(r.figure)}</th><td>${cellHtml(cellOf(r, t), r)}</td><td class="gl-clause">${clauseHtml(r.cite)}</td></tr>`).join("");
  return `<div class="table-scroll"><table class="gl-table lim-table arch-lim"><thead><tr><th scope="col">Figure</th><th scope="col">Limit</th><th scope="col">Clause</th></tr></thead><tbody>${body}</tbody></table></div>${L.note ? `<p class="help">${h(L.note)}</p>` : ""}`;
}

/* The fill for the tenure in words, with the button that writes it into the option (or says it is there). */
function fillHtml(L, t) {
  const f = (L.fill || {})[t];
  const word = ((L.tenures || []).find(x => x.key === t) || {}).word || t;
  const seg = (L.tenures || []).length > 1 && L.rows.some(r => r.by_tenure)
    ? `<div class="seg lim-tenures" role="group" aria-label="Fill the envelope for">${L.tenures.map(x => `<button type="button" class="segbtn" data-lim-tenure="${h(x.key)}" aria-pressed="${x.key === t}">${h(x.word)}</button>`).join("")}</div>` : "";
  if (!f || !f.storeys) {
    return `<div class="lim-fill">${seg}<p class="help warn-text">The envelope gives no building for ${h(word.toLowerCase())}: ${h((f && f.words) || "the rules hold no height or floor area for this district")}.</p></div>`;
  }
  const o = state.option || {};
  const inOption = Number(o.storeys) === f.storeys && Math.abs(Number(o.gfa_m2) - f.gfa_m2) < 1 && o.tenure === t;
  const nd = f.non_residential_gfa_m2 ? `, with ${fmtNum(f.non_residential_gfa_m2)} m² of non-dwelling floor at the street` : "";
  return `<div class="lim-fill">
      ${seg}
      <p class="lim-fill-line"><span class="cont">Filled for ${h(word.toLowerCase())}:</span> <b>${h(f.storeys)} storeys, ${h(fmtNum(f.height_m))} m, ${h(fmtNum(f.gfa_m2))} m²</b>${h(nd)} <span class="cont">· ${h(f.words)}; ${h(fmtNum(f.floor_to_floor_m))} m floor to floor, a placeholder.</span></p>
      ${inOption ? `<p class="help">These figures are in the option. Load the program (the homes) under Option, then run the rules.</p>`
        : `<button type="button" class="btn btn-small" id="lim-fill">Fill the envelope: put these in the option</button><span class="help"> Writes the storeys, height and floor area${f.non_residential_gfa_m2 ? ", the non-dwelling floor" : ""} and the tenure; the homes and the money stay yours.</span>`}
    </div>`;
}

/* The pre-run memo pane's limits card. `R` is the site's reading (guide.reading); null while it is read. */
export function limitsHtml(R) {
  if (guide.busy.read && !(R && R.limits)) return `<section class="card limits" id="limits"><p class="help">Reading the limits for this lot from the rules…</p></section>`;
  const L = R && R.limits;
  if (!L) return "";
  const district = L.district || "the district";
  const basis = L.basis === "tested" ? `<span class="gl-basis gl-tested">Tested, not in force</span>` : `<span class="gl-basis">In force</span>`;
  if (!(L.rows || []).length) {
    return `<section class="card limits guidelines" id="limits" aria-labelledby="limits-h"><div class="eyebrow">Limits · before any program</div>
      <h2 id="limits-h">What ${h(district)} allows this lot</h2><p class="quiet">${h(L.note || "The rules hold no schedule for this district.")}</p></section>`;
  }
  const t = limitsTenure(L);
  const split = L.rows.some(r => r.by_tenure);
  const cols = split ? L.tenures : [{ key: t, word: "This lot" }];
  const head = `<tr><th scope="col">Figure</th>${cols.map(c => `<th scope="col"${split && c.key === t ? ' class="lim-on"' : ""}>${h(c.word)}</th>`).join("")}<th scope="col">Clause</th></tr>`;
  const body = L.rows.map(r => {
    const cells = r.by_tenure || !split
      ? cols.map(c => `<td${split && c.key === t ? ' class="lim-on"' : ""}>${cellHtml(cellOf(r, c.key), r)}</td>`).join("")
      : `<td colspan="${cols.length}">${cellHtml(r.same, r)}</td>`;
    return `<tr><th scope="row">${h(r.figure)}${r.note ? `<span class="lim-note">${h(r.note)}</span>` : ""}</th>${cells}<td class="gl-clause">${clauseHtml(r.cite)}</td></tr>`;
  }).join("");
  // the clauses in full, once each, for ticking against the by-law
  const seen = new Set();
  const full = L.rows.filter(r => r.cite && r.cite.section && !seen.has(r.cite.rule_id) && seen.add(r.cite.rule_id))
    .map(r => `<li><b>${h(r.cite.rule_id)}</b> ${h(r.cite.section)}${r.cite.read_from ? ` <span class="gl-kind">Read from ${h(r.cite.read_from)}.</span>` : ""}</li>`).join("");
  const m = (L.massing || {})[t];
  const figs = m ? `<figure class="figure lim-fig">
        <div class="eyebrow">FIG 01 · Plan · the envelope filled for ${h(((L.tenures.find(x => x.key === t) || {}).word || "").toLowerCase())}</div>
        <div class="fig-body" id="lim-plan"></div>
        <div class="legend"><span><i class="fig-proposed"></i>the envelope filled</span><span><i class="fig-env"></i>setback envelope</span><span><i class="fig-building"></i>building</span><span><i class="fig-context"></i>road</span></div>
      </figure>
      <figure class="figure lim-fig">
        <div class="eyebrow">FIG 02 · Section A–A through the lot</div>
        <div class="fig-section" id="lim-section"></div>
        <div class="legend"><span><i class="fig-proposed"></i>the envelope filled</span>${outrightLimit(m) ? `<span><i class="fig-limit"></i>outright height limit</span>` : ""}<span><i class="fig-env"></i>setback envelope</span></div>
        ${(m.warnings || []).map(w => `<p class="note">${h(String(w).replace(/(\d) x (\d)/g, "$1 × $2"))}</p>`).join("")}
      </figure>` : "";
  return `<section class="card limits guidelines" id="limits" aria-labelledby="limits-h">
      <div class="eyebrow">Limits · before any program</div>
      <h2 id="limits-h">What ${h(district)} allows this lot ${basis}</h2>
      <p class="quiet">Outright, as the rules in force on ${h(dateWords(L.as_of || ""))} read the schedule, by tenure where the schedule reads them differently. What the Director of Planning may allow above a figure is said beside it and never taken. Rough, a starting point, not a permission: the verdicts come with the run.</p>
      ${L.note ? `<p class="quiet gl-note">${h(L.note)}</p>` : ""}
      <div class="table-scroll"><table class="gl-table lim-table"><thead>${head}</thead><tbody>${body}</tbody></table></div>
      ${full ? `<details class="fold lim-clauses"><summary>The clauses in full, with the pages they were read from</summary><ul>${full}</ul></details>` : ""}
      ${fillHtml(L, t)}
      ${figs}
    </section>`;
}

/* After the card is in the page: the figures drawn at their card's width, the tenure and the fill wired. */
export function wireLimits(root, rerender) {
  const R = guide.reading, L = R && R.limits;
  if (!L || !root) return;
  const t = limitsTenure(L);
  const m = (L.massing || {})[t];
  if (m) {
    const ctx = siteContext(state.site, m);
    const plan = $("#lim-plan", root), sec = $("#lim-section", root);
    if (plan) fitLabels(plan, fs => figPlan(m, ctx, fs));
    if (sec) fitLabels(sec, fs => figSection(m, fs, ctx));
  }
  $$("[data-lim-tenure]", root).forEach(b => b.addEventListener("click", () => {
    guide.limitsTenure = b.dataset.limTenure;
    rerender();
    const again = $(`[data-lim-tenure="${guide.limitsTenure}"]`);
    if (again) again.focus({ preventScroll: true });
  }));
  const fill = $("#lim-fill", root);
  if (fill) fill.addEventListener("click", () => {
    fillEnvelope(t);
    rerender();
    // the focus stays on the fill, whose line now says the figures are in the option
    const line = $("#limits .lim-fill");
    if (line) { line.tabIndex = -1; line.focus({ preventScroll: true }); }
  });
}

/* The fill for a tenure into the option: storeys, height, floor area, floor to floor, the tenure, the non-dwelling floor a
   rental figure asks for, and the yards the plate was read with where the option states none. The homes, the money and
   every answer stay as they are. */
export function fillEnvelope(t) {
  const L = guide.reading && guide.reading.limits;
  const f = L && L.options && L.options[t];
  if (!f || !state.site) return false;
  if (!state.option) state.option = blankOption(state.site.id);
  const o = state.option;
  Object.assign(o, { tenure: t, storeys: f.storeys, height_m: f.height_m, gfa_m2: f.gfa_m2, floor_to_floor_m: f.floor_to_floor_m });
  if (f.non_residential_gfa_m2 && !(Number(o.non_residential_gfa_m2) >= f.non_residential_gfa_m2)) o.non_residential_gfa_m2 = f.non_residential_gfa_m2;
  const sb = o.setbacks_m || {};
  const none = !Object.values(sb).some(v => Number(v) > 0);
  if (f.setbacks_m && none) o.setbacks_m = { ...f.setbacks_m };
  guide.limitsTenure = t;
  renderForm($("#option-form"), OPTION_FIELDS, o, onOptionChange);
  onOptionChange();
  refreshSummary("option");
  const word = ((L.tenures || []).find(x => x.key === t) || {}).word || t;
  setStatus(`The envelope is filled for ${word.toLowerCase()}: ${f.storeys} storeys, ${fmtNum(f.height_m)} m and ${fmtNum(f.gfa_m2)} m²${f.non_residential_gfa_m2 ? `, ${fmtNum(f.non_residential_gfa_m2)} m² of it non-dwelling at the street` : ""} are in the option${none && f.setbacks_m ? ", with the yards the plate was read on" : ""}. Load the program (the homes) under Option, then run the rules.`, "ok");
  return true;
}
