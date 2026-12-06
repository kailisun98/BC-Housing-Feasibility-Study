/* The pre-development budget, beside the money answer (5 Dec 2026, a funder's wish): the cost of closing each open
   item that needs a paid consultant against a pre-development loan ceiling. ffm.predev.build is the engine twin that
   computes run.predev; this module only shows it and lets the manager pick a mode, type figures and a ceiling. Edits
   here follow the same "mark stale, then Run again" convention as the operator's figures (memo/operator.js): nothing
   here recomputes live. */

import { $, $$, h, toast } from "../core/util.js";
import { state } from "../core/state.js";
import { markStale, saveDraft } from "../files.js";

const money = x => (x == null ? "" : `$${Math.round(x).toLocaleString("en-CA")}`);
const MODE_WORD = { placeholders: "started from placeholders", typed: "typing every figure" };
// How a placeholder is labelled (5 Dec 2026, Kai: "keep the pre-dev placeholders but label them as placeholders"): on
// the figure itself, in the total and on the ceiling reading. Twins of ffm.predev's PLACEHOLDER_LEAD and
// placeholder_words; a test keeps the words equal.
export const PLACEHOLDER_LEAD = "Started from placeholders: unsourced starting figures, not estimates or quotes. Each is labelled a placeholder until the project's own quote is typed over it.";
const PH_TAG = '<span class="ph-tag">placeholder</span>';

// read from the items, so a predev.json written before `placeholders` was added says the same
export function placeholderWords(pd) {
  const held = ((pd && pd.items) || []).filter(i => i.placeholder && i.value != null);
  if (!held.length) return "";
  const of = pd.items.length;
  if (held.length === of) return `every figure a placeholder (${held.length} of ${of})`;
  return `including ${money(held.reduce((s, i) => s + i.value, 0))} in placeholders (${held.length} of ${of} figures)`;
}

export function predevSection(run) {
  const pd = run.predev;
  const opt = state.option || ((run.ledger || {}).inputs || {}).option || {};
  const manager = state.mode === "manager";
  if (!pd || !pd.available) {
    if (!manager) return "";
    return `<section class="card predev-budget" id="predev-budget" aria-labelledby="predev-h">
      <h2 id="predev-h">Pre-development budget</h2>
      <p class="cont">Not started: pick how to cost closing the open items below against a pre-development loan ceiling. Placeholders are unsourced starting figures, each labelled one until you type a quote over it. Blank until you pick one; nothing here is mandatory.</p>
      <div class="form-actions">
        <button type="button" class="btn btn-small" id="predev-mode-placeholders">Start from placeholders</button>
        <button type="button" class="btn btn-small" id="predev-mode-typed">Type every figure</button>
      </div>
    </section>`;
  }
  const rows = pd.items.map(i => {
    const closes = i.closes.length ? h(i.closes.map(c => c.title).join("; ")) : `<span class="cont">—</span>`;
    // a placeholder is labelled on the figure itself: the figure in words, the tag beside it, and for the manager a
    // box to type the quote over it (the box alone would read as an empty field)
    const cell = manager
      ? (i.placeholder
        ? `<span class="ph-figure">${h(money(i.value))} ${PH_TAG}</span><input type="number" step="any" min="0" inputmode="decimal" class="predev-item" data-key="${h(i.key)}" value="" placeholder="type a quote" aria-label="${h(i.label)}: ${h(money(i.value))} is a placeholder; type the project's own quote">`
        : `<input type="number" step="any" min="0" inputmode="decimal" class="predev-item" data-key="${h(i.key)}" value="${i.value != null ? h(i.value) : ""}" placeholder="blank" aria-label="${h(i.label)}">`)
      : (i.value == null ? "" : `${h(money(i.value))}${i.placeholder ? ` ${PH_TAG}` : ""}`);
    return `<tr${i.placeholder ? ' class="is-placeholder"' : ""}><th scope="row">${h(i.label)}</th><td class="cont">${h(i.task || "")}</td><td class="num">${cell}</td><td class="cont">${closes}</td><td class="cont">${h(i.note)}</td></tr>`;
  }).join("");
  const total = pd.total != null ? money(pd.total) : null;
  const held = placeholderWords(pd);
  const against = pd.against_ceiling;
  const ceilingCell = manager
    ? `<input type="number" step="any" min="0" inputmode="decimal" id="predev-ceiling" value="${pd.ceiling.value != null ? h(pd.ceiling.value) : ""}" placeholder="blank">`
    : (pd.ceiling.value != null ? h(money(pd.ceiling.value)) : `<span class="cont">not typed</span>`);
  const sourceCell = manager
    ? `<input type="text" id="predev-ceiling-source" value="${h(pd.ceiling.source || "")}" placeholder="its source" maxlength="160">`
    : h(pd.ceiling.source || "");
  return `<section class="card predev-budget" id="predev-budget" aria-labelledby="predev-h">
    <h2 id="predev-h">Pre-development budget <span class="cont">· ${h(MODE_WORD[pd.mode] || "")}${manager ? ` <button type="button" class="btn-quiet btn-small" id="predev-switch" data-to="${pd.mode === "placeholders" ? "typed" : "placeholders"}">Switch to ${pd.mode === "placeholders" ? "typing every figure" : "placeholders"}</button>` : ""}</span></h2>
    ${pd.mode === "placeholders" ? `<p class="cont predev-lead">${h(PLACEHOLDER_LEAD)}</p>` : ""}
    <div class="table-scroll"><table class="plain predev-table">
      <thead><tr><th scope="col">Role</th><th scope="col">Closes what it studies</th><th scope="col" class="num">Cost</th><th scope="col">Closes this run's own open items</th><th scope="col">Note</th></tr></thead>
      <tbody>${rows}</tbody>
      <tfoot><tr><th scope="row">Total</th><td></td><td class="num"><b>${total != null ? h(total) : `<span class="cont">not yet complete</span>`}</b></td><td colspan="2">${held ? `<span class="predev-held">${PH_TAG} ${h(held[0].toUpperCase() + held.slice(1))}.</span> ` : ""}${pd.total_is_partial ? `<span class="cont">Every figure needs a number before this totals.</span>` : ""}</td></tr></tfoot>
    </table></div>
    <dl class="pf-four predev-ceiling">
      <div><dt>Pre-development loan ceiling</dt><dd><b>${ceilingCell}</b><span class="cont">${sourceCell}</span></dd></div>
      <div><dt>Against the ceiling</dt><dd><b>${against ? h(`${against.over >= 0 ? "over" : "under"} by ${money(Math.abs(against.over))}`) : `<span class="cont">waiting on every figure and a typed ceiling</span>`}</b>${against ? `<span class="cont">${h(Math.round(against.share * 100))}% of the ceiling${held ? "; read on placeholder figures, so it moves when the quotes come in" : ""}</span>` : ""}</dd></div>
    </dl>
  </section>`;
}

export function wirePredev(run) {
  const sec = $("#predev-budget");
  if (!sec) return;
  const changed = what => {
    if (!state.option) { toast("Open the option first: the budget belongs to it.", true); return false; }
    state.optionDirty = true;
    const dirty = $("#option-dirty"); if (dirty) dirty.hidden = false;
    markStale(what);
    saveDraft();
    return true;
  };
  const setMode = mode => {
    if (!state.option) { toast("Open the option first: the budget belongs to it.", true); return; }
    state.option.predev = state.option.predev || {};
    state.option.predev.mode = mode;
    changed("the pre-development budget");
  };
  const bp = $("#predev-mode-placeholders", sec); if (bp) bp.addEventListener("click", () => setMode("placeholders"));
  const bt = $("#predev-mode-typed", sec); if (bt) bt.addEventListener("click", () => setMode("typed"));
  const sw = $("#predev-switch", sec); if (sw) sw.addEventListener("click", () => setMode(sw.dataset.to));
  $$(".predev-item", sec).forEach(inp => inp.addEventListener("change", () => {
    if (!state.option) return;
    const raw = inp.value.trim();
    state.option.predev = state.option.predev || {};
    state.option.predev.items = state.option.predev.items || {};
    if (raw === "") delete state.option.predev.items[inp.dataset.key];
    else state.option.predev.items[inp.dataset.key] = Number(raw);
    changed("the pre-development budget");
  }));
  const ceil = $("#predev-ceiling", sec); if (ceil) ceil.addEventListener("change", () => {
    if (!state.option) return;
    const raw = ceil.value.trim();
    state.option.predev = state.option.predev || {};
    state.option.predev.ceiling_cad = raw === "" ? null : Number(raw);
    changed("the pre-development ceiling");
  });
  const src = $("#predev-ceiling-source", sec); if (src) src.addEventListener("change", () => {
    if (!state.option) return;
    state.option.predev = state.option.predev || {};
    state.option.predev.ceiling_source = src.value.trim() || null;
    changed("the pre-development ceiling's source");
  });
}
