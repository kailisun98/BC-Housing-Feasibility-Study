/* The cohousing planner on the architect's sheet, and the co-op's funding in the memo (8 Dec 2026). Kai: "match the
   cohousing view UX UI with the architect's view. Change the funding fit search in this instance to focus on
   cooperatives like https://www.bch-mc.ca/ Remove everything that does not apply."

   The cohousing planner works on the architect's sheet (architect.js, core/state.js `archCoop`), in four steps, as the
   developer does:
     01 the site, 02 zoning and setbacks   as the architect's
     03 the building and its households    storeys and floor to floor; then the households and the spaces they share
                                           (cohousing.js), in place of the architect's mix, sizes and building type
     04 co-op funding and cost             the programs that fund a co-op's homes (Build Canada Homes first), the things
                                           Build Canada Homes says it looks for that only the group knows, the land and
                                           the building's cost
   The option is read for a housing co-operative (`funding_focus: "cooperative"`, ffm/coop.py): the engine reads those
   programs only, and every other one is not applicable, takes no reference and is no open item. In the memo the
   group's own part, "Co-op funding and cost" (memo.js), holds what each program says and what each household carries.

   COOP_PROGRAMS is ffm/coop.py's twin, in plain words (tests/test_coop_focus.py keeps the ids equal). Nothing here reads
   a rule or works a figure out. */

import { $, $$, fmtNum, getPath, h, marked, setPath } from "./core/util.js";
import { applyCohousing, cohousingBlock, wireCohousing } from "./cohousing.js";
import { LEGAL_FORMS } from "./fields.js";

/* The programs that fund a housing co-operative's homes: rule id → [name, one line]. Build Canada Homes leads. */
export const COOP_PROGRAMS = {
  "canada.bch.coop_fit": ["Build Canada Homes", "The federal agency: capital funding and development support for non-market homes, with co-ops among its partners. It takes proposals at any time."],
  "bc.bcbuilds.eligibility": ["BC Builds", "The Province's program for buildings that co-ops and non-profits own and run."],
  "bch.chf.eligibility": ["The Community Housing Fund", "BC Housing's fund for mixed-income rental homes, which a co-op may propose."],
  "cov.chip.program": ["The City's housing grant", "A City of Vancouver grant to non-profits and co-ops building non-market homes on their own land."],
};
export const TARGET_DEFAULT = ["canada.bch.coop_fit"];

/* What Build Canada Homes says it looks for that only the group can answer (option.coop; checks.bch_coop_fit). */
const ASKS = [
  ["non_market", "Will the homes be non-market?", "Each household's housing charge held at no more than 30% of its income before tax, for the long term."],
  ["modern_methods", "Built by a modern method?", "Factory-built, modular, or a standard design from a catalogue."],
  ["partners", "Partners beside the group?", "The City, a lender, a non-profit or an Indigenous organization."],
];
const YES_NO = [["yes", "Yes", true], ["no", "No", false], ["unsure", "Not sure", null]];
// the land: in hand, on its way, not yet (option.site_control; the readiness words of fields.js SITE_CONTROL)
const LAND = [["finalized", "In hand"], ["letter_of_intent", "On its way"], ["none", "Not yet"], ["", "Not sure"]];
const IN_HAND = ["finalized", "purchase_agreement"], ON_ITS_WAY = ["letter_of_intent", "council_resolution"];
const landGroup = v => (IN_HAND.includes(v) ? "finalized" : ON_ITS_WAY.includes(v) ? "letter_of_intent" : v === "none" ? "none" : "");
const MONEY = {
  "finance.land_cost_cad": ["Land ($)", "The price agreed. Blank: each household's share is the building alone."],
  "finance.hard_cost_per_m2_cad": ["Building cost ($ a m²)", "A builder's or cost consultant's rate. Blank: a catalogue price, a placeholder."],
  // a household's month (8 Dec 2026, the cohousing walk-through; cohousing.month_terms reads them)
  "finance.household_down_payment_pct": ["Down payment (%)", "What each household puts in at the start, a share of what it carries. Blank: 20%, a placeholder."],
  "finance.household_rate_pct": ["Mortgage rate (%)", "Your lender's rate. Blank: the banks' posted five-year rate this screen reads (Bank of Canada), above what a lender usually offers."],
  "finance.household_amortization_years": ["Years to repay", "Blank: 40, a placeholder: a loan on the whole building can run that long; a household's own mortgage usually runs 25 to 30."],
};

/* What the group has said: the programs, the answers, the land, the money, and how it holds the land and the homes
   (option.legal_form; fields.js LEGAL_FORMS). Blank is "not said". */
const C = { programs: [...TARGET_DEFAULT], answers: { non_market: null, modern_methods: null, partners: null }, land: "", money: {}, form: "" };

export function coopReset() {
  C.programs = [...TARGET_DEFAULT];
  C.answers = { non_market: null, modern_methods: null, partners: null };
  C.land = "";
  C.money = {};
  C.form = "";
}

/* The group's legal form, asked at 02 under the tenure (architect.js lotBody). */
export const coopForm = () => C.form;
export function setCoopForm(v) { C.form = LEGAL_FORMS.some(([k]) => k === v) ? v : ""; }

/* A group that builds as a strata (9 Dec 2026, the Strathcona group's walk: strata chosen at 02, and 04 still read the
   co-op programs "for a housing co-operative"): the programs are for homes a co-op or a non-profit holds, so none is read
   (ffm/coop.py for_a_strata is the engine's twin), and step 04 is the cost alone. */
export const isStrata = () => C.form === "strata";
export const coopTitle = () => (isStrata() ? "Funding and cost" : "Co-op funding and cost");
const STRATA_NOTE = "In a strata each household owns its home and may sell it. The programs that fund a co-op's homes (Build Canada Homes, BC Builds, the Community Housing Fund, the City's grant) are for homes a co-operative or a non-profit holds, so none is read for this option. A co-op form at 02 has them read.";

/* The memo's own option into what the group has said, so the column opens on the answers the memo was run with. */
export function coopAdopt(o) {
  o = o || {};
  coopReset();
  const t = (o.target_programs || []).filter(id => COOP_PROGRAMS[id]);
  if (t.length) C.programs = t;
  const a = o.coop && typeof o.coop === "object" ? o.coop : {};
  for (const [k] of ASKS) C.answers[k] = typeof a[k] === "boolean" ? a[k] : null;
  C.land = o.site_control || "";
  setCoopForm(o.legal_form || "");
  for (const k of Object.keys(MONEY)) { const v = getPath(o, k); if (v != null && v !== "" && Number.isFinite(Number(v))) C.money[k] = Number(v); }
}

/* The option read for a housing co-operative: the group's answers over it. Called by the sheet as it writes the option
   (architect.js writeOption), so whatever the tenure chosen at 02, public funding is sought, from the co-op programs. */
export function coopWrite(o) {
  if (!o) return o;
  applyCohousing(o);
  o.cohousing = true;
  o.funding_focus = "cooperative";
  // a strata is not a housing co-operative, and no co-op program is read for it (isStrata)
  if (isStrata()) delete o.proponent_type; else o.proponent_type = "housing_cooperative";
  o.public_funding = true;
  o.target_programs = isStrata() ? [] : C.programs.filter(id => COOP_PROGRAMS[id]);
  o.coop = { ...C.answers };
  o.site_control = C.land || null;
  if (C.form) o.legal_form = C.form; else delete o.legal_form;
  for (const k of Object.keys(MONEY)) setPath(o, k, C.money[k] ?? null);
  return o;
}

/* The option the sheet would write, for the households at 03: the homes derived and the building read, with the
   group's shared spaces and mix laid over. Nothing is written. */
export function coopPreview(suggested, design) {
  if (!design) return null;
  const o = Object.assign({}, suggested ? JSON.parse(JSON.stringify(suggested)) : {}, JSON.parse(JSON.stringify(design)));
  return applyCohousing(o);
}

/* What the left column's figures stand at, to say what changed since the memo (architect.js snap). */
export const coopSnap = () => JSON.stringify([C.programs, C.answers, landGroup(C.land), Object.entries(C.money), C.form]);

// ---- 03, the households

const UNIT_WORD = { studio: "studio", one_bed: "one-bedroom", two_bed: "two-bedroom", three_bed_plus: "three-bedroom", four_bed: "four-bedroom" };

export function coopHouseholdsHtml(o, renderAgain) {
  if (!o) return `<p class="help" role="status">The households follow once the building is read.</p>`;
  const units = o.units || {};
  const n = Object.values(units).reduce((t, v) => t + (Number(v) || 0), 0);
  const kinds = Object.entries(units).filter(([, v]) => Number(v) > 0).map(([k, v]) => `${v} ${UNIT_WORD[k] || k.replace(/_/g, " ")}`).join(", ");
  return `<h3 class="pl-sub" id="coop-hh-h">Households and shared spaces</h3>
    <p class="arch-homes"><b>${n} household${n === 1 ? "" : "s"}</b>${kinds ? `: ${h(kinds)} homes` : ""}. <span class="cont">${o.r11 ? "The homes by type above change them." : "A mix below changes them."}</span></p>
    <dl class="arch-derived coh-dl">${cohousingBlock(o, renderAgain, true)}</dl>`;
}

export const coopHouseholdsSum = o => {
  const n = Object.values((o && o.units) || {}).reduce((t, v) => t + (Number(v) || 0), 0);
  return n ? `${n} household${n === 1 ? "" : "s"}` : "The households";
};

// ---- 04, co-op funding and cost

const pressed = (on) => `aria-pressed="${on ? "true" : "false"}"`;

export function coopBody() {
  const picks = Object.entries(COOP_PROGRAMS).map(([id, [name, line]], i) => `<label class="coop-pick" for="coop-prog-${i}">
      <input type="checkbox" id="coop-prog-${i}" data-coop-prog="${h(id)}"${C.programs.includes(id) ? " checked" : ""}>
      <span><b>${h(name)}</b><span class="arch-note">${h(line)}</span></span></label>`).join("");
  const asks = ASKS.map(([k, q, note]) => `<div class="coop-q" role="group" aria-labelledby="coop-q-${k}">
      <span class="arch-label" id="coop-q-${k}">${h(q)}</span>
      <div class="arch-chips">${YES_NO.map(([v, w, b]) => `<button type="button" class="arch-chip" id="coop-${k}-${v}" data-coop-ans="${k}" data-v="${v}" ${pressed(C.answers[k] === b)}>${w}</button>`).join("")}</div>
      <span class="arch-note">${h(note)}</span></div>`).join("");
  const land = `<div class="coop-q" role="group" aria-labelledby="coop-q-land">
      <span class="arch-label" id="coop-q-land">The land</span>
      <div class="arch-chips">${LAND.map(([v, w]) => `<button type="button" class="arch-chip" id="coop-land-${v || "unsure"}" data-coop-land="${v}" ${pressed(landGroup(C.land) === v)}>${w}</button>`).join("")}</div>
      <span class="arch-note">Build Canada Homes looks for homes ready to build: the land in hand and the zoning in place.</span></div>`;
  const moneyRow = ([k, [label, note]]) => { const id = `coop-m-${k.split(".")[1]}`;
    return `<label class="arch-field" for="${id}"><span class="arch-label">${h(label)}</span>
      <input type="number" id="${id}" data-coop-money="${h(k)}" min="0" step="any" inputmode="decimal" value="${h(C.money[k] ?? "")}" placeholder="blank" aria-describedby="${id}-n">
      <span class="arch-note" id="${id}-n">${h(note)}</span></label>`; };
  // the down payment, rate and years make a household's month (hidden on 9 Dec 2026, back the same day: Kai, "add it back in")
  const month = ([k]) => k.startsWith("finance.household_");
  const money = Object.entries(MONEY).filter(e => !month(e)).map(moneyRow).join("")
    + `<h3 class="pl-sub">A household's month</h3><p class="help">Each household carries its home's own floor and an equal share of the rest; the memo turns that into a month, set against 30% of an income.</p>`
    + Object.entries(MONEY).filter(month).map(moneyRow).join("");
  if (isStrata()) return `<p class="help" id="coop-strata-note">${h(STRATA_NOTE)}</p>
    <h3 class="pl-sub">The cost</h3>${money}
    <p class="help">Blank is fine: the memo says what it counts instead.</p>`;
  return `<p class="help">Read for a housing co-operative: only the programs that fund a co-op's homes. Every other program is set aside.</p>
    <fieldset class="coop-picks"><legend class="arch-label">The programs to read</legend>${picks}
      ${C.programs.length ? "" : `<p class="arch-note">None ticked: Build Canada Homes is read.</p>`}</fieldset>
    <h3 class="pl-sub">What Build Canada Homes looks for</h3>${asks}${land}
    <h3 class="pl-sub">The cost</h3>${money}
    <p class="help">Blank or not sure is fine: the memo says what it counts instead.</p>`;
}

export function coopSum() {
  const names = isStrata() ? ["no co-op program read"] : (C.programs.length ? C.programs : TARGET_DEFAULT).map(id => (COOP_PROGRAMS[id] || [id])[0]);
  const said = [];
  if (C.answers.non_market === true) said.push("non-market");
  if (C.answers.non_market === false) said.push("not non-market");
  const lg = landGroup(C.land);
  if (lg) said.push(`land ${(LAND.find(([v]) => v === lg) || ["", ""])[1].toLowerCase()}`);
  if (C.money["finance.land_cost_cad"] != null) said.push(`land $${fmtNum(C.money["finance.land_cost_cad"])}`);
  return [names.join(", "), ...said].join(" · ");
}

/* The step's controls. `changed(what)` is the sheet's: after a run, the answer goes into the option and the memo is
   out of date; before one, the sheet is drawn again. `renderAgain` draws the sheet again (the households' table). */
export function wireCoop(el, { changed, renderAgain }) {
  wireCohousing(el, renderAgain);
  $$("[data-coop-prog]", el).forEach(b => b.addEventListener("change", () => {
    C.programs = $$("[data-coop-prog]", el).filter(x => x.checked).map(x => x.dataset.coopProg);
    changed("the co-op programs");
  }));
  $$("[data-coop-ans]", el).forEach(b => b.addEventListener("click", () => {
    const v = (YES_NO.find(([k]) => k === b.dataset.v) || [])[2];
    C.answers[b.dataset.coopAns] = v === undefined ? null : v;
    changed("the co-op's answers");
  }));
  $$("[data-coop-land]", el).forEach(b => b.addEventListener("click", () => { C.land = b.dataset.coopLand; changed("the land"); }));
  $$("[data-coop-money]", el).forEach(i => i.addEventListener("change", () => {
    const k = i.dataset.coopMoney, v = Number(String(i.value).trim());
    if (String(i.value).trim() === "" || !Number.isFinite(v) || v < 0) delete C.money[k]; else C.money[k] = v;
    changed("the cost");
  }));
}

// ---- the memo's part: Co-op funding and cost

const WORD = { pass: "Lines up", conditional: "Lines up, with things to work on", uncertain: "Not yet known", fail: "Does not line up", info: "Open to co-ops, not tested here", not_applicable: "Not read" };

function listOf(head, xs) {
  return xs && xs.length ? `<div class="coop-list"><b>${h(head)}</b><ul>${xs.map(x => `<li>${h(x.charAt(0).toUpperCase() + x.slice(1))}</li>`).join("")}</ul></div>` : "";
}

/* The funders' answer for a co-op's option (summary.answers.funded, ffm/engine.py): each co-op program, what it says,
   whether it takes proposals now, and its source; Build Canada Homes' reading as lists. Empty for any other option. */
export function coopFundingHtml(run) {
  const L = (run && run.ledger) || {};
  const f = (((L.summary || {}).answers || {}).funded) || {};
  if (f.focus !== "cooperative") return "";
  // a group that builds as a strata (9 Dec 2026, ffm/engine.py): no co-op program is read, and the part says why
  if (f.strata) return `<section class="card coop-funding" id="coop-funding" aria-labelledby="coop-funding-h">
      <h2 id="coop-funding-h"><span class="badge">2</span> Which funding fits?</h2>
      <p class="coop-word">${marked("not_applicable", f.words || "Not read for a strata")}</p>
      <p class="finding">${h(f.scope || "")}</p>
      <p class="quiet">The programs stay in the ledger, marked not applicable. Building as a co-op is a choice at 02, under the tenure.</p>
    </section>`;
  const results = L.results || [];
  const progs = (f.coop_programs || []).map(p => {
    const r = results.find(x => x.rule_id === p.rule_id) || {};
    const v = r.values || {};
    const name = (COOP_PROGRAMS[p.rule_id] || [p.program])[0];
    const intake = p.intake && p.intake.note ? `${p.intake.open === false ? "Not taking proposals: " : ""}${p.intake.note}` : "";
    const src = p.source && p.source.url ? `<a href="${h(p.source.url)}" target="_blank" rel="noopener">${h(p.source.title || "Its page")}</a>` : "";
    const lists = p.rule_id === "canada.bch.coop_fit"
      ? `${listOf("In line", v.aligned)}${listOf("To work on", (v.fails || []).concat(v.conds || []))}${listOf("Not yet known", v.unknown)}${listOf("Good to know", v.notes)}`
      : `<p class="finding">${h(p.finding)}</p>`;
    return `<li class="coop-prog${p.targeted ? " targeted" : ""}">
        <h3>${h(name)}${p.targeted ? ` <span class="cont">· read for this option</span>` : ""}</h3>
        <p class="coop-word">${marked(p.status, WORD[p.status] || p.status)}</p>
        ${lists}
        ${r.action ? `<p class="coop-next"><span class="cont">Next:</span> ${h(r.action)}</p>` : ""}
        <p class="cont">${intake ? `${h(intake.charAt(0).toUpperCase() + intake.slice(1))}. ` : ""}${src}</p>
      </li>`;
  }).join("");
  return `<section class="card coop-funding" id="coop-funding" aria-labelledby="coop-funding-h">
      <h2 id="coop-funding-h"><span class="badge">2</span> Which co-op funding fits?</h2>
      <p class="finding">${h(f.scope || "")}</p>
      ${progs ? `<ul class="coop-progs">${progs}</ul>` : `<p class="quiet">No program that funds a co-op's homes is in force on this memo's date.</p>`}
      <p class="quiet">The other programs in the rules are set aside for this option: none of them funds a co-op's homes. They stay in the ledger, marked not applicable. What each program publishes is read, not its assessment, its terms or its amounts.</p>
    </section>`;
}
