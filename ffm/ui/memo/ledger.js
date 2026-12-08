/* The full ledger, layer by layer (A zoning to F assumptions), each finding with its rule and source. */

import { $, $$, fmtNum, h, keyWords, paramWords, pill, REV, STATUS_WORD, unverifiedTag, withoutRepeat } from "../core/util.js";
import { refTagOf } from "./memo.js";

/* A figure the rules call a share prints as a percentage wherever the key says share, as the rest of the memo prints
   it (20 Nov 2026: "share below hils: 0.3" in Numbers used beside "30%" in the clauses). Pure. */
export const isShare = (k, x) => typeof x === "number" && /(^|_)shares?(_|$)/.test(String(k)) && x >= 0 && x <= 1;
export const pctWords = x => `${fmtNum(Math.round(x * 1000) / 10)}%`;
export function numberWords(k, x) {
  if (isShare(k, x)) return `${keyWords(k)}: ${pctWords(x)}`;
  return paramWords(k, x);
}
/* Every figure a result carries that is a number, a word or a yes/no, in words, as [key, figure] pairs; a share as a
   percentage, and a small object of shares (the CHF's mix) as its parts. */
export function valuesPairs(v) {
  const pairs = [];
  for (const [k, x] of Object.entries(v || {})) {
    if (x === null || x === undefined) continue;
    if (typeof x === "object" && !Array.isArray(x) && /share|mix/.test(k) && Object.values(x).every(y => typeof y === "number" && y >= 0 && y <= 1)) {
      pairs.push([keyWords(k), Object.entries(x).map(([a, y]) => `${a.replace(/_/g, " ").replace(/\brgi\b/, "RGI")} ${pctWords(y)}`).join(", ")]);
      continue;
    }
    if (typeof x === "object") continue;
    const w = numberWords(k, x), at = w.indexOf(": ");
    pairs.push(at < 0 ? [w, ""] : [w.slice(0, at), w.slice(at + 2)]);
  }
  return pairs;
}
/* The same in one line, for the paper. */
export const valuesWords = v => valuesPairs(v).map(([k, x]) => (x === "" ? k : `${k}: ${x}`)).join("; ");
/* The same as a key and figure a line, for the ledger on screen (8 Dec 2026: one mono run of "fsr: 0.999; maximum fsr
   outright: 1; gfa: 605 m²…" was the hardest cell in the ledger to read). */
function valuesList(v) {
  const pairs = valuesPairs(v);
  return pairs.length ? `<dl class="nums-list">${pairs.map(([k, x]) => `<div><dt>${h(k)}</dt><dd>${h(x)}</dd></div>`).join("")}</dl>` : "";
}

/* A finding's first sentence in ink and the rest in grey, split only where a sentence ends: a finding's clauses after a
   semicolon or a colon are often its reason ("…; only 0 have three or more, below the 5.0% minimum"), which must not
   go grey. Pure. */
export function leadSentence(text) {
  const t = String(text || "");
  const m = t.match(/^(.+?[.!?])\s+(?=[A-Z(“"])(.+)$/s);
  if (!m) return `<span class="lead">${h(t)}</span>`;
  return `<span class="lead">${h(m[1])}</span> <span class="cont">${h(m[2])}</span>`;
}

/* The ledger opens one layer at a time, or all at once; printing opens every layer and closes them again after. */
export function wireLedger() {
  const btn = $(".ledger .open-all");
  if (!btn) return;
  const sync = () => { const all = $$(".ledger details.layer").every(x => x.open); btn.textContent = all ? "Close all layers" : "Open all layers"; btn.setAttribute("aria-expanded", String(all)); };
  btn.addEventListener("click", () => { const open = !$$(".ledger details.layer").every(x => x.open); $$(".ledger details.layer").forEach(x => { x.open = open; }); sync(); });
  $$(".ledger details.layer").forEach(x => x.addEventListener("toggle", sync));
  sync();
}

/* The worst first, in every layer's counts (17 Nov 2026: each layer listed its pills in the order its rows came). */
const COUNT_ORDER = ["fail", "conditional", "uncertain", "pass", "info", "not_applicable"];

/* A rule's source: the document as a link, its section in a line, a long section folded under its first words
   (17 Nov 2026: a whole clause in the Source cell made rows 630 px tall and layer A 23,000 px open). */
function sourceCell(src) {
  if (!src || (!src.title && !src.url)) return "";
  const doc = src.url ? `<a href="${h(src.url)}" target="_blank" rel="noopener">${h(src.title || src.url)}</a>` : h(src.title);
  const sec = String(src.section || "");
  const secHtml = !sec ? "" : sec.length <= 140 ? `<span class="rule-sec">${h(sec)}</span>`
    : `<details class="rule-sec-fold"><summary>${h(sec.slice(0, Math.max(40, sec.lastIndexOf(" ", 90))))}…</summary><span class="rule-sec">${h(sec)}</span></details>`;
  return doc + unverifiedTag(src) + secHtml;
}

export function renderLedger(res, changed = new Set()) {
  const layers = [];
  for (const r of res) {
    let L = layers.find(x => x.layer === r.layer);
    if (!L) { L = { layer: r.layer, title: r.layer_title, rows: [] }; layers.push(L); }
    L.rows.push(r);
  }
  // 8 Dec 2026 (Kai: "institute hierarchy to make it easier to read"): the rule's title over its id, the finding's
  // first sentence in ink and the rest in grey, the numbers a key and figure a line, a failing rule's row washed
  const row = r => `<tr id="rule-${h(r.rule_id)}" class="st-${h(r.status)}">
      <td>${refTagOf(r.rule_id, true)}<span class="rule-title">${h(r.title)}${changed.has(r.rule_id) ? REV : ""}</span><code class="rule-id">${h(r.rule_id)} · <span class="nw">v ${h(r.version_effective_from || "—")}</span></code></td>
      <td class="status">${pill(r.status)}</td>
      <td class="finding" data-k="Finding">${leadSentence(withoutRepeat(r.title, r.finding))}</td>
      <td class="nums" data-k="Numbers used">${valuesList(r.values)}</td>
      <td class="src" data-k="Source">${sourceCell(r.source)}</td>
    </tr>`;
  const blocks = layers.map(L => {
    const counts = {};
    for (const r of L.rows) counts[r.status] = (counts[r.status] || 0) + 1;
    // the counts that ask something of the reader are pills; the rules that did not apply are a quiet count after them
    const countPills = COUNT_ORDER.filter(s => counts[s] && s !== "not_applicable").map(s => `<span class="pill pill-${h(s)}">${counts[s]} ${h(STATUS_WORD[s] || s)}</span>`).join("")
      + (counts.not_applicable ? `<span class="na-count">${counts.not_applicable} not applicable</span>` : "");
    // the layer's name, its document in grey after it: "Zoning district" (City of Vancouver Zoning and Development By-law)
    const tm = String(L.title || "").match(/^(.+?)\s*\((.+)\)\s*$/);
    const titleHtml = tm ? `<span class="layer-name">${h(tm[1])}</span><span class="layer-doc">${h(tm[2])}</span>` : `<span class="layer-name">${h(L.title)}</span>`;
    // the rules that did not apply here, folded into one row, the reason for each kept inside (17 Nov 2026: 57 of
    // them made layer A the longest thing in the architect's page)
    const applied = L.rows.filter(r => r.status !== "not_applicable" || changed.has(r.rule_id));
    const na = L.rows.filter(r => !applied.includes(r));
    const naRow = na.length ? `<tr class="na-row"><td colspan="5"><details class="fold na-fold"><summary>${na.length} rule${na.length === 1 ? "" : "s"} not applicable here, for other districts, policies or programs</summary>
        <table class="plain"><tbody>${na.map(row).join("")}</tbody></table></details></td></tr>` : "";
    const rows = applied.map(row).join("") + naRow;
    const revised = L.rows.some(r => changed.has(r.rule_id));
    return `<details class="layer" data-layer="${h(L.layer)}"${revised ? " open" : ""}>
      <summary><span class="layer"><span class="sr-only">Layer </span>${h(L.layer)}</span><span class="layer-title">${titleHtml}</span>${revised ? REV : ""}<span class="counts">${countPills}</span></summary>
      <table class="plain"><colgroup><col class="c-rule"><col class="c-status"><col class="c-finding"><col class="c-nums"><col class="c-src"></colgroup><thead><tr><th>Rule</th><th>Status</th><th>Finding</th><th>Numbers used</th><th>Source</th></tr></thead><tbody>${rows}</tbody></table>
    </details>`;
  });
  return `<section class="card section ledger">
    <h2>Full ledger by layer · ${res.length} rules</h2>
    <p class="intro">The same rules by layer, with the engine's finding, every number it used and the clause it came from, including the rules that did not apply. Open a layer to read its rows.</p>
    <div class="tools"><button class="btn btn-quiet btn-small open-all" type="button" aria-expanded="false">Open all layers</button></div>
    ${blocks.join("")}
  </section>`;
}
