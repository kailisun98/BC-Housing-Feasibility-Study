/* The memo's front sheet, shaped as an ask (25 Nov 2026; all four first-panel reviewers: "who is housed, who operates,
   which program, the amount, the top three risks"), and answer 1's three verdicts. frontOf is the twin of
   memo.front_sheet in the engine; it reads the ledger, the pro-forma and the layout and adds no figure of its own. */

import { $, cap, h, marked, pill, verdictStatus } from "../core/util.js";
import { state } from "../core/state.js";
import { fundedWord, layoutOpenItems, moneyWord, MONEY_STATUS, STRATA_WORD } from "./answers.js";
import { rev } from "../runs.js";

const HOUSING = { supportive: "supportive housing", transitional: "transitional housing", shelter: "a shelter" };
const TIERS = [["market", "at market rent"], ["rgi", "rent geared to income"], ["deep_subsidy", "deep subsidy"]];
const RANK = { fail: 0, uncertain: 1, conditional: 2 };

/* Dollars as a board reads them: $45.7M, $890,295. */
export function cad(x) {
  if (x == null) return "not computed";
  return Math.abs(x) >= 1e6 ? `$${(x / 1e6).toLocaleString("en-CA", { minimumFractionDigits: 1, maximumFractionDigits: 1 })}M` : `$${Math.round(x).toLocaleString("en-CA")}`;
}

/* engine.program_name: the rule title before its colon, less "BC Housing" and a bracket. */
function programName(r) {
  let n = String(r.title || r.rule_id || "").split(":")[0].replace(/\s*\(.*?\)\s*/g, " ").trim().replace(/^BC Housing\s+/, "");
  return /(fund|program|programme|initiative)$/i.test(n) ? `the ${n}` : n;
}

/* checks.housing_kind */
function kindOf(o) {
  const k = String(o.housing_type || "").trim().toLowerCase();
  if (["independent", "supportive", "transitional", "shelter"].includes(k)) return k;
  const total = Object.values(o.units || {}).reduce((a, v) => a + (Number(v) || 0), 0);
  return total && Number(o.supportive_units || 0) >= total ? "supportive" : "independent";
}

/* checks.operator_of: the option's operator, the organization that signed the operating figures, or one named in the
   proponent line. */
export function operatorOf(o) {
  const op = String(o.operator || "").trim();
  if (op) return op;
  const sg = (o.operations || {}).signed;
  if (sg && typeof sg === "object" && String(sg.org || "").trim()) return String(sg.org).trim();
  const m = /\boperat(?:or|ed by)\s+([^;,()]+)/i.exec(String(o.proponent || ""));
  return m ? m[1].trim() : "";
}

// who is housed, where the homes are not social housing (memo.OWN_TENURE_WORDS is the twin; 5 Dec 2026)
const OWN_TENURE_WORDS = { other: "homes to own or to sell", secured_market_rental: "secured market rental" };
// cohousing.LEGAL_FORM_SHORT is the twin (tests/test_cohousing_fixes.py)
const LEGAL_FORM_SHORT = { co_op_non_equity: "a housing co-operative, non-equity", co_op_equity: "a housing co-operative, equity", strata: "a strata" };

export function frontOf(run) {
  const L = run.ledger, o = L.inputs.option || {}, ans = L.summary.answers, pf = run.proforma;
  const kind = kindOf(o);
  const homes = Object.values(o.units || {}).reduce((a, v) => a + (typeof v === "number" ? v : 0), 0);
  const beds = typeof o.beds === "number" && o.beds > 0 ? o.beds : null;
  const head = (homes ? `${homes} home${homes === 1 ? "" : "s"}` : "") + (beds ? `${homes ? " and " : ""}${beds} beds` : "");
  // a group's legal form says what the homes are (8 Dec 2026: a co-op read "homes to own or to sell"; fields.js LEGAL_FORMS)
  const form = LEGAL_FORM_SHORT[o.legal_form];
  const own = kind === "independent" ? (form ? `homes in ${form}` : OWN_TENURE_WORDS[o.tenure]) : null;
  let housed = `${head || "No homes entered"}, ${own || (kind === "independent" ? "independent rental" : HOUSING[kind])}`;
  if (o.tenure && !own) housed += ` (${String(o.tenure).replace(/_/g, " ")})`;
  const sup = Number(o.supportive_units || 0);
  if (sup && kind === "independent") housed += `, ${sup} of them supportive homes`;
  const t = o.rent_tiers_units || {};
  if (TIERS.some(([k]) => t[k])) housed += ": " + TIERS.filter(([k]) => t[k]).map(([k, w]) => `${t[k]} ${w}`).join(", ");
  // homes the plans do not hold are said beside the count the money prices (25 Nov 2026), and why it matters (26 Nov:
  // "70 of the 105 fit the first plans" reached the board unexplained)
  const lay = run.layout || {};
  if (homes && lay.units_total && lay.units_placed != null && lay.units_placed < lay.units_total) {
    // a cost or a household's share is read by floor area and the households entered (memo.front_sheet is the twin)
    const placed = (((pf || {}).inputs || {}).homes_basis) === "placed" && !["cost", "household"].includes((pf || {}).view);
    housed += `; the first plans place ${lay.units_placed} of the ${lay.units_total}${placed ? `, and the money counts those ${lay.units_placed}` : ""}`;
  }
  const ops = o.operations || {}, signed = ops.signed && typeof ops.signed === "object" ? ops.signed : null;
  const op = operatorOf(o);
  const left = signed && Number(signed.placeholders) > 0 ? `, ${signed.placeholders} of the ${Number(signed.figures) || signed.placeholders} left as the screen's placeholders` : "";
  const operator = (op || "Not named") + (signed && signed.by ? `; the operating figures are signed by ${signed.by}${left}` : op ? "; the operating figures are not signed by an operator" : "");
  const targets = o.target_programs || [];
  const named = L.results.filter(r => r.layer === "E" && targets.includes(r.rule_id)).map(programName);
  const fd = ans.funded || {};
  let programs;
  // the programs by name only: whether the option meets them is the answers row's (26 Nov 2026: the engine's sentence
  // here repeated answer 2 a third time)
  // an owner, a group or a market developer (5 Dec 2026, the role pass; twin of memo.front_sheet)
  if (o.public_funding === false) programs = "None: no public funding is sought";
  // a cohousing group that builds as a strata (9 Dec 2026; twin of memo.front_sheet, ffm/coop.py for_a_strata)
  else if (fd.strata) programs = "None read: the group builds as a strata, and the co-op programs are for homes a co-op or a non-profit holds";
  else if (named.length) programs = named.join(", ");
  else {
    const doors = (fd.matches || []).filter(m => !m.ended && !(m.if || []).length).map(m => m.program);
    programs = doors.length ? `None targeted; written for this kind of housing and not tested: ${doors.join(", ")}` : "None targeted";
  }
  let money = null;
  if (pf && pf.available) {
    const rows = (pf.funding || {}).sources || [];
    const gap = (pf.gap || {}).value;
    money = { capital: (pf.capital || {}).total, asked: rows.filter(r => r.counted && ["illustrative", "applied", "assumed"].includes(r.status)).map(r => ({ label: r.label, value: r.value, status: r.status })),
      to_find: gap != null && gap > 0 ? gap : gap != null ? 0 : null, share: (pf.gap || {}).share_of_capital,
      surplus: gap != null && gap < 0 ? -gap : null, verdict: (pf.verdict || {}).word };
    if (pf.view) Object.assign(money, { view: pf.view, per_household: (pf.household || {}).per_household ?? null, sale: pf.sale || null });
    // each home its own floor (8 Dec 2026; twin of memo.front_sheet): the least and the most, and the month of each
    const by = (((pf.household || {}).by_home) || []).filter(x => x.cost_cad != null);
    if (pf.view && by.length) {
      const costs = by.map(x => x.cost_cad), months = by.map(x => x.monthly_cad).filter(x => x != null);
      money.household_range = [Math.min(...costs), Math.max(...costs)];
      money.monthly_range = months.length ? [Math.min(...months), Math.max(...months)] : null;
    }
  }
  const rts = (ans.allowed || {}).routes;
  // each verdict with the status its mark wears (26 Nov 2026: the funders' row printed the engine's long sentence with no
  // status; it takes answer 2's short word now, as a cell does)
  const verdicts = (rts ? Object.values(rts).map(v => ({ label: v.label, verdict: v.verdict }))
    : [{ label: "Outright", verdict: ans.allowed.outright.verdict }, { label: "By rezoning", verdict: ans.allowed.by_rezoning.verdict }])
    .map(v => ({ ...v, status: routeStatus(v.verdict) }));
  verdicts.push(fd.not_sought || fd.strata ? { label: "The funders' criteria", verdict: fd.strata ? STRATA_WORD : "Not sought", status: "na" }
    : { label: "The funders' criteria", verdict: fundedWord(fd), status: verdictStatus(fd.verdict) || "uncertain" });
  if (money) verdicts.push({ label: "The money", verdict: moneyWord(pf.verdict), status: MONEY_STATUS[(pf.verdict || {}).word] || "uncertain" });
  const items = [...(ans.unsure || []), ...layoutOpenItems(run)];
  const top = items.map((u, i) => [u, i]).sort((a, b) => (RANK[a[0].status] ?? 3) - (RANK[b[0].status] ?? 3) || a[1] - b[1]).slice(0, 3)
    .map(([u]) => ({ title: u.title, status: u.status, action: u.action || "" }));
  // what is already decided (26 Nov 2026; twin of memo.front_sheet): the engine's list, and the capital committed
  const decided = (ans.decided || []).map(d => d.words);
  const committed = ((pf && pf.funding) || {}).sources ? pf.funding.sources.filter(r => r.status === "committed" && r.value) : [];
  if (committed.length) decided.push("Committed: " + committed.map(r => `${r.label} ${cad(r.value)}`).join(", "));
  return { housed, operator, programs, money, decision: String(o.decision_sought || "").trim() || null, decided, verdicts, open_items: top, open_total: items.length };
}

/* A route's verdict as a status, for its mark. */
const ROUTE_STATUS = { yes: "pass", "yes, with conditions": "conditional", no: "fail", "not yet confirmed": "uncertain", "not assessed": "uncertain",
  possible: "conditional", "not needed": "na", "none in the schedule": "na", needed: "conditional", approved: "pass" };
export const routeStatus = v => ROUTE_STATUS[v] || "";

export function amountWords(m) {
  if (!m) return "Not computed.";
  if (m.view) return viewAmount(m);
  const ask = m.asked.map(a => `${a.label}, ${cad(a.value)} (${a.status})`).join("; ") || "none named yet";
  return `Capital cost ${cad(m.capital)}. Asked: ${ask}. ` + (m.to_find ? `Still to find: ${cad(m.to_find)}${m.share != null ? ` (${Math.round(m.share * 100)}% of the cost)` : ""}.`
    : m.surplus ? `The sources counted cover it, ${cad(m.surplus)} to spare.` : "The sources counted cover it.");
}

/* The amount for a money view (memo.view_amount is the twin): the cost, a household's share, the sales and the margin,
   or what a market rental's equity must close. */
export function viewAmount(m) {
  const cap = m.capital;
  if (cap == null) return "Not computed: no floor area.";
  if (m.view === "cost") return `A rough building cost of ${cad(cap)}, a catalogue placeholder, not a quote.`;
  if (m.view === "household") {
    const span = r => (r[0] === r[1] ? cad(r[0]) : `${cad(r[0])} to ${cad(r[1])}`);
    // the share and its month (hidden on 9 Dec 2026, back the same day over 40 years: Kai, "add it back in"; memo.view_amount's twin)
    if (m.household_range) return `A rough building cost of ${cad(cap)}: ${span(m.household_range)} a household, each home its own floor${m.monthly_range ? `; about ${span(m.monthly_range)} a month.` : "."}`;
    return `A rough building cost of ${cad(cap)}${m.per_household != null ? `, ${cad(m.per_household)} a household.` : "."}`;
  }
  if (m.view === "sale") {
    const s = m.sale || {};
    if (s.revenue == null) return `Capital cost ${cad(cap)}. Sales not computed: no sale price is entered.`;
    const mg = s.margin;
    return `Capital cost ${cad(cap)}. Sales ${cad(s.revenue)}. ` + (mg != null && mg > 0 ? `Margin ${cad(mg)}${s.margin_on_cost != null ? ` (${Math.round(s.margin_on_cost * 100)}% of the cost).` : "."}`
      : mg != null ? `${cad(-mg)} less than it costs.` : "");
  }
  const share = m.share != null ? ` (${Math.round(m.share * 100)}% of the cost)` : "";
  return `Capital cost ${cad(cap)}. ` + (m.to_find ? `Still to find: ${cad(m.to_find)}${share}, from equity or a lower cost.`
    : m.surplus ? `The debt the rents carry and the equity cover it, ${cad(m.surplus)} to spare.` : "The debt the rents carry and the equity cover it.");
}

/* The decision the memo states, else the one the manager has typed for the next run (kept in the option, on screen and
   on the board PDF, not in the run). */
export function keptDecision(run) {
  const o = state.option, ran = ((run.ledger.inputs || {}).option || {});
  if (!o || (ran.id && o.id !== ran.id)) return "";
  // kept in this browser as well, by option, so a reload or a link opened again still has it (26 Nov 2026, a manager's
  // session: "Keep it" was gone on reopening the memo); the option carries it to the next run once it is back in hand
  const own = String(o.decision_sought || "").trim();
  if (own) return own;
  const stored = storedDecisions()[o.id || ran.id || ""];
  if (stored) { o.decision_sought = stored; return stored; }
  return "";
}

const DECISION_KEY = "ffm.decisions";
function storedDecisions() { try { return JSON.parse(localStorage.getItem(DECISION_KEY) || "{}") || {}; } catch (e) { return {}; } }
function storeDecision(id, text) {
  if (!id) return;
  try { const all = storedDecisions(); if (text) all[id] = text; else delete all[id]; localStorage.setItem(DECISION_KEY, JSON.stringify(all)); } catch (e) { /* kept for this visit */ }
}

let editingDecision = false;

/* The decision wanted, the card's verdict line (26 Nov 2026, the critique: it was row 5 of 7, muted when blank, while the
   board decides from this card). Blank, or on Change: the manager types it here, the one place it is asked (the Board
   PDF sends the manager here); anyone else reads that the memo states none. */
function decisionHtml(run, f) {
  const manager = state.mode === "manager";
  const kept = f.decision ? "" : keptDecision(run);
  const shown = (state.option && String(state.option.decision_sought || "").trim()) || f.decision || kept;
  const change = manager && shown && !editingDecision ? ` <button type="button" class="linkish ask-wanted-change">Change</button>` : "";
  if (shown && !editingDecision) {
    const fresh = shown !== f.decision;
    return `<p class="ask-wanted">${h(shown)}</p>${fresh ? `<p class="cont ask-wanted-note" role="status">Typed for the next run: the PDF prints it; ${h(rev(run.run_id))} itself ${f.decision ? `states "${h(f.decision)}"` : "states none"}.${change}</p>` : change ? `<p class="cont ask-wanted-note">${change.trim()}</p>` : ""}`;
  }
  if (!manager) return `<p class="ask-wanted is-blank">This memo states no decision.</p>`;
  // in words any reader of the memo uses (5 Dec 2026, the role pass: a developer and a cohousing group were asked what
  // "the board" should decide)
  return `<form class="ask-wanted-form" aria-label="The decision wanted">
      <label class="ask-wanted-label" for="ask-wanted-in">What should be decided, and by whom?</label>
      <textarea id="ask-wanted-in" rows="2" maxlength="200" placeholder="e.g. Approve $250,000 for design, or a go-ahead to buy the lot">${h(shown || "")}</textarea>
      <div class="ask-wanted-actions"><button type="submit" class="btn btn-small">Keep it</button>${editingDecision ? `<button type="button" class="btn btn-quiet btn-small ask-wanted-cancel">Not now</button>` : ""}</div>
    </form>
    <p class="cont ask-wanted-note">Printed on the PDF and kept in the option for the next run; ${h(rev(run.run_id))} itself does not change.</p>`;
}

/* The front sheet on screen: the first card of the memo in every layout. The decision wanted leads it, as a verdict
   leads an answer; then who, what, how much, and the answers with their marks. */
export function frontHtml(run) {
  const f = frontOf(run);
  const row = (k, v) => `<div><dt>${h(k)}</dt><dd>${v}</dd></div>`;
  const marks = f.verdicts.map(v => `<li><span class="ask-k">${h(v.label)}</span> ${marked(v.status, cap(String(v.verdict || "")))}</li>`).join("");
  const open = f.open_items.length ? `<ol class="ask-open">${f.open_items.map(u => `<li>${pill(u.status)} <span>${h(u.title)}</span></li>`).join("")}</ol>${f.open_total > f.open_items.length ? `<p class="cont">${f.open_total - f.open_items.length} more in answer 3.</p>` : ""}` : `<p class="cont">Nothing open.</p>`;
  return `<section class="card memo-ask" aria-labelledby="ask-h">
    <h2 id="ask-h">The ask</h2>
    <div class="ask-head"><span class="ask-head-k" id="ask-wanted-k">The decision wanted</span>${decisionHtml(run, f)}</div>
    <dl class="ask-dl">
      ${row("Who is housed", h(f.housed))}
      ${row("Who operates", h(f.operator))}
      ${row("Which program", h(f.programs))}
      ${row("The amount", h(amountWords(f.money)))}
      ${f.decided.length ? row("Already decided", `<ul class="ask-decided">${f.decided.map(d => `<li>${h(d)}</li>`).join("")}</ul>`) : ""}
      ${row("The answers", `<ul class="ask-verdicts">${marks}</ul>`)}
      ${row(f.open_items.length ? `The top ${f.open_items.length} of ${f.open_total} open items` : "Open items", open)}
    </dl>
  </section>`;
}

/* The decision typed into the ask: kept in the option for the next run, as the Board PDF's prompt keeps it; the memo is
   not marked out of date, since nothing it says has changed. `rerender` draws the memo again. */
export function wireFront(rerender) {
  const change = $(".ask-wanted-change");
  if (change) change.addEventListener("click", () => { editingDecision = true; rerender(); const t = $("#ask-wanted-in"); if (t) { t.focus(); t.select(); } });
  const form = $(".ask-wanted-form");
  if (!form) return;
  const area = $("#ask-wanted-in", form);
  const cancel = $(".ask-wanted-cancel", form);
  const done = () => { editingDecision = false; rerender(); const lead = $(".memo-ask .ask-wanted"); if (lead) { lead.setAttribute("tabindex", "-1"); lead.focus({ preventScroll: true }); } };
  if (cancel) cancel.addEventListener("click", done);
  // Ctrl+Enter keeps it, as it runs elsewhere; a plain Enter is a new line in a decision of two lines
  area.addEventListener("keydown", e => {
    if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) { e.preventDefault(); e.stopPropagation(); form.requestSubmit(); }
    if (e.key === "Escape" && editingDecision) { e.preventDefault(); done(); }
  });
  form.addEventListener("submit", e => {
    e.preventDefault();
    const text = (area.value || "").trim();
    if (!state.option) return;
    if (!text && !editingDecision) { area.focus(); return; }
    state.option.decision_sought = text || null;
    storeDecision(state.option.id, text);
    state.optionDirty = true;
    const dirty = $("#option-dirty"); if (dirty) dirty.hidden = false;
    done();
  });
}

/* Answer 1's three verdicts, under its verdict line, each with its mark: the route, its verdict and the reason in three
   columns (9 Dec 2026, Kai: the text under "Is it allowed?" "is not organized"; each route ran as one line that wrapped
   its reason under the label wherever it fell). */
export function routesHtml(allowed) {
  const r = allowed && allowed.routes;
  if (!r) return "";
  return `<ul class="routes">${Object.values(r).map(v => `<li><span class="ask-k rt-k">${h(v.label)}</span><span class="rt-v">${marked(routeStatus(v.verdict), cap(v.verdict))}</span>${v.why ? `<span class="cont rt-why">${h(cap(v.why))}</span>` : ""}</li>`).join("")}</ul>`;
}
