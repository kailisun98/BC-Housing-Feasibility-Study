/* The architect's way to a first read (7 Dec 2026). Kai: "there are too many steps right now with two step 1s entering
   the sites, and confirming the sites"; "the site/options tab on the left feels redundant, build the questions into
   the main flow in steps"; "just ask for stories and floor to floor heights, you can derive the total building height";
   "Floor area, use the max allowed"; "Setbacks: move to the site step"; "hide all of the money/operations/funders stops
   for the architect flow"; "Have a proforma/unit mix question area"; and, of the look, "apply the same visual effects
   and be consistent with the planners' tool". Kai chose the layout where the drawing is the page.

   So, as on the planner's page (planner.js), the drawing fills everything under the bars: the map of the City's lots,
   or the plan or the section of the building asked, on white paper. One sheet is docked over its left edge, the
   planner's sheet mirrored, and holds three steps, one open at a time, the done ones folded to a line:
     01 the site      an address or a lot pressed on the map; the same step then shows the parcel found, to check
     02 zoning, setbacks  the zoning proposed, the tenure, the setbacks that zoning asks (a change is a relaxation
                          to confirm with the City), what the site itself told, and what is left to confirm
     03 the building  storeys and floor to floor; the height and the floor area follow; the homes by mix and size
   then Run the rules. After the read the same three groups are the left column's Inputs (`syncArchitectRail`), where a
   change can be run again or saved as a new option; the Site and Option schedules stay one press away (Every input).

   Nothing here works a figure out: the plate, the height, the floor area and what governs come from /api/read-design
   (ffm/limits.py `design`), the homes from /api/suggest (ffm/suggest.py), the limits from /api/read-site.

   The developer works on this same sheet (8 Dec 2026, Kai: "match the developer view UX UI with the architect's view but
   with the financials included"; core/state.js `archMoney`), with a fourth step:
     04 the money     the land, the building's cost, and a sale price or the rents, as the tenure reads the money
                      (roles.js moneyViewFor); every figure may be left blank, and the memo says what it counts instead
   and the same group in the Inputs column after the read. No funder is asked: the developer seeks no public funding.

   The homeowner works on it too (8 Dec 2026, Kai: "Make the homeowner flow match the UX UI of the redesigned flows we
   made"; core/state.js `archHome`), in plain words (your lot, what your zoning allows, your building and its homes), and
   with a fourth step of the money's kind:
     04 a rough cost  a builder's rate a m², if they have one; blank, the memo prices the floor at a catalogue rate for
                      small wood-frame buildings and says it is a placeholder (roles.js money "cost") */

import { $, $$, fmtNum, getPath, h, infoTip, reducedMotion, setPath, setStatus, toast, todayISO } from "./core/util.js";
import { archCoop, archHome, archMoney, guide, state } from "./core/state.js";
import { postJSON } from "./core/api.js";
import { ANSWERS, CONSTRUCTION_TYPES, cornerStreets, LEGAL_FORM_ABOUT, LEGAL_FORMS, OPTION_FIELDS } from "./fields.js";
import { refreshSummary, renderForm } from "./schedule.js";
import { blankOption, clearPreloadedSite, loadDemo, markStale, onOptionChange } from "./files.js";
import { byRev, openRun, runName, runRules, syncRunButton } from "./runs.js";
import { placeRunTools, renderQuiet } from "./memo/memo.js";
import { askTable, progress, sitePick, testableDistricts, useSavedSite, wireAsk } from "./route-stage.js";
import { guideLookup, guideReadSite, guideTestDistrict, guideUseSite } from "./guide.js";
import { limitsRowsHtml, limitsTenure } from "./limits.js";
import { pickClear, placePick, pickRefresh } from "./site-map.js";
import { fitLabels, outrightLimit, siteContext, wireZoom, zoomApply, zoomBy, ZOOM_MAX, ZOOM_MIN } from "./figures/common.js";
import { figPlan } from "./figures/plan.js";
import { figSection, lotBuildings } from "./figures/section.js";
import { showInputs } from "./modes.js";
import { isR11, r11Body, r11Sum, wireR11 } from "./r11.js";
import { moneyViewFor, roleProfile } from "./roles.js";
// the sheet's explanations folded behind an (i) or two lines and More (9 Dec 2026, Kai: "too much text in the sidebar")
import { foldHelp } from "./fold-help.js";
// the cohousing planner's households at 03 and co-op funding at 04 (8 Dec 2026; core/state.js archCoop)
import { coopAdopt, coopBody, coopForm, coopHouseholdsHtml, coopHouseholdsSum, coopPreview, coopReset, coopSnap, coopSum, coopTitle, coopWrite, isStrata, setCoopForm, wireCoop } from "./coop-sheet.js";

const CHECK = `<svg class="route-check" viewBox="0 0 16 16" aria-hidden="true"><path d="M3.5 8.4 6.6 11.3 12.5 4.9"/></svg>`;
const MIX_KEYS = ["studio", "one_bed", "two_bed", "three_bed_plus"];
const MIX_WORD = { studio: "Studio", one_bed: "One-bed", two_bed: "Two-bed", three_bed_plus: "Three-bed +" };
const HOME_WORD = { studio: "studio", one_bed: "one-bedroom", two_bed: "two-bedroom", three_bed_plus: "three-bedroom", four_bed: "four-bedroom" };
const PRESET_WORD = { starting: "Starting mix", family: "Families", seniors_singles: "Seniors, singles", balanced: "Balanced" };
const LETTERS = "ABCDEFGHJKLMNPQRSTUVWXYZ";

/* What the architect has asked (`d`), what the engine made of it (`D`, the design; `S`, the homes), and where the
   sheet is. `d` holds only what was typed: blank is "the most the limits allow". */
const A = {
  step: 1, view: "map", hidden: false, siteRef: null, seen: 1, drawn: 0, mapSig: "",
  d: { storeys: null, f2f: null, sb: {}, gfa: null, ctype: null, btype: null }, less: false,
  D: null, dFor: null, dKey: "", dBusy: false, dSeq: 0, dErr: "",
  preset: "starting", shares: null, factor: null, S: null, sKey: "", sBusy: false, sSeq: 0, sErr: "",
  under: null, letter: 0, ran: null, forRun: null, touched: false, open: { building: true, homes: true, money: true },
  money: {},          // the developer's money figures, by the option's own paths; blank is absent
  lane: null,         // a laneway house's rooms and parking (`laneSpaces`); null until one is chosen
};

const shortName = site => String((site && (site.address || site.id)) || "").split(",")[0].trim() || "A site";
const siteNow = () => (progress().site ? state.site : null);
const limitsNow = () => (guide.reading && guide.reading.limits) || null;
const tenureNow = () => limitsTenure(limitsNow());
const asOf = () => ($("#as-of") || {}).value || todayISO();
const clone = x => JSON.parse(JSON.stringify(x));
const num = v => { const n = Number(String(v ?? "").trim()); return String(v ?? "").trim() !== "" && Number.isFinite(n) ? n : null; };
const homesOf = units => Object.values(units || {}).reduce((t, v) => t + (Number(v) || 0), 0);
const m = x => `${fmtNum(x)} m`;

function resetDesign() {
  A.d = { storeys: null, f2f: null, sb: {}, gfa: null, ctype: null, btype: null, r11: {}, mixed: false };
  A.less = false; A.D = null; A.dFor = null; A.dKey = ""; A.dErr = ""; A.dSeq++; A.dBusy = false;
  A.preset = "starting"; A.shares = null; A.factor = null; A.S = null; A.sKey = ""; A.sErr = ""; A.sSeq++; A.sBusy = false;
  A.letter = 0; A.ran = null; A.touched = false;
  A.money = {};       // a land price is the site's: another site starts blank
  A.lane = null;      // as are a laneway house's rooms
  A.lanePrev = null;  // and what "Laneway house" among the R1-1 forms put aside
  coopReset();        // and the co-op's answers are the site's too
}

// ---- what the engine is asked

function asked() {
  const d = { tenure: tenureNow() };
  if (A.d.storeys) d.storeys = A.d.storeys;
  if (A.d.f2f) d.floor_to_floor_m = A.d.f2f;
  if (Object.keys(A.d.sb).length) d.setbacks_m = A.d.sb;
  if (A.d.gfa) d.gfa_m2 = A.d.gfa;
  if (A.d.mixed) d.mixed_use = true;      // shops or offices on the ground floor (limits.design, 9 Dec 2026)
  // an R1-1 lot's form and homes (r11.js); the engine reads them only where the zoning read is R1-1
  if (A.d.r11 && Object.keys(A.d.r11).length) d.r11 = A.d.r11;
  // the house kept and a laneway house behind it: the laneway house is read first, before any R1-1 form (9 Dec 2026, Kai:
  // on R1-1 the homeowner who chose it was shown the multiplex forms drawn over the house; suggest.read_design)
  if (laneIntent()) d.laneway = true;
  return d;
}

/* The owner means to keep the house and add a laneway house: the homeowner's answer at step 1, or "Laneway house" picked
   among the R1-1 forms by anyone else (`pickLane`). */
const LANE_INTENTS = ["laneway", "both"];
const laneIntent = () => { const s = state.site || {}; return LANE_INTENTS.includes(s.intent) && s.keep_existing_buildings === true; };

/* "Laneway house" among the R1-1 forms, for a person who is not the homeowner (9 Dec 2026, Kai: "in other flows, users
   can select laneway home or from the existing options"): the house on the lot is kept and the laneway house is read
   behind it; "Back to the other forms" puts the site's answers back as they were. */
function pickLane(on) {
  const s = state.site;
  if (!s) return;
  if (on && !A.lanePrev) {
    A.lanePrev = { intent: s.intent ?? null, keep: s.keep_existing_buildings ?? null };
    s.intent = "laneway"; s.keep_existing_buildings = true;
  } else if (!on) {
    const was = A.lanePrev || {};
    if (was.intent == null) delete s.intent; else s.intent = was.intent;
    if (was.keep == null) delete s.keep_existing_buildings; else s.keep_existing_buildings = was.keep;
    if (LANE_INTENTS.includes(s.intent)) delete s.intent;     // a laneway intent the pick found is not put back
    A.lanePrev = null;
  } else return;
  state.siteDirty = true; guide.readStale = true;
}

const needDesign = () => !!guide.reading && (A.dFor !== guide.reading || A.dKey !== JSON.stringify(asked()));

async function readDesign() {
  const site = state.site, R = guide.reading;
  if (!site || !R) return;
  const design = asked();
  A.dFor = R; A.dKey = JSON.stringify(design);
  const seq = ++A.dSeq;
  A.dBusy = true; redraw();
  try {
    const res = await postJSON("/api/read-design", { site, design, as_of: asOf() });
    if (seq !== A.dSeq || state.site !== site) return;
    A.D = res.design; A.dErr = "";
  } catch (e) {
    if (seq !== A.dSeq) return;
    A.dErr = `The building could not be read from the limits: ${String(e.message || "no answer").replace(/[.\s]*$/, ".")}`;
  } finally {
    if (seq === A.dSeq) { A.dBusy = false; afterRead(); }
  }
}

function homesAsk() {
  const D = A.D;
  const fixed = { storeys: D.storeys, height_m: D.height_m, gfa_m2: D.gfa_m2 };
  if (A.factor) fixed.design_allowance = A.factor;
  if (A.d.ctype) fixed.construction_type = A.d.ctype;
  // the building type is the architect's where one was chosen, else the one the engine suggested for these figures
  // (Kai: "should be selected automatically ... don't need to ask again"), taken once for each building asked
  const type = A.d.btype || (A.autoType && A.autoType.key === A.dKey ? A.autoType.value : null);
  if (type) fixed.building_type = type;
  // the building asked (read-design): its yards and its top stepped back, so the homes counted here are the ones its
  // plans place (9 Dec 2026, Kai: the start said 14 homes and the plans laid out 7)
  const sb = (D.option && D.option.setbacks_m) || A.d.sb;
  if (sb && Object.keys(sb).length) fixed.setbacks_m = sb;
  if (D.option && D.option.top_steps_back === true) fixed.top_steps_back = true;
  // a mixed-use building's shops: the homes are derived on the floor left over them
  if (D.mixed_use && D.mixed_use.non_residential_gfa_m2) fixed.non_residential_gfa_m2 = D.mixed_use.non_residential_gfa_m2;
  const body = { programs: [], candidate: "outright", fixed };
  if (A.shares) body.mix_shares = A.shares;
  return body;
}

// a laneway house is one home whose rooms are asked (`laneBody`): no mix is derived for it
const needHomes = () => !!(A.D && A.D.storeys) && !isR11(A.D) && !laneway() && A.sKey !== JSON.stringify([A.dKey, homesAsk()]);

async function readHomes() {
  const site = state.site;
  if (!site || !A.D || !A.D.storeys) return;
  const body = homesAsk();
  A.sKey = JSON.stringify([A.dKey, body]);
  const seq = ++A.sSeq;
  A.sBusy = true; redraw();
  try {
    const S = await postJSON("/api/suggest", { site, as_of: asOf(), ...body });
    if (seq !== A.sSeq || state.site !== site) return;
    A.S = S; A.sErr = "";
    const off = S.building_type_suggested;
    if (!A.d.btype && off && off.value && !(A.autoType && A.autoType.key === A.dKey)) A.autoType = { key: A.dKey, value: off.value };
  } catch (e) {
    if (seq !== A.sSeq) return;
    A.sErr = `The homes could not be derived: ${String(e.message || "no answer").replace(/[.\s]*$/, ".")}`;
  } finally {
    if (seq === A.sSeq) { A.sBusy = false; afterRead(); }
  }
}

/* The reads in their order: the site against layers A to C (the limits), the building under them, the homes in it.
   Each is asked once for what it was asked with; a change asks again. */
function ensure() {
  const site = state.site;
  if (!site || !progress().site) return;
  if (!guide.busy.read && (guide.readStale || (!guide.reading && guide.readFailedFor !== site))) {
    const p = guideReadSite();
    if (state.run && p && p.then) p.then(() => { if (state.run) { ensure(); drawRail(); } });
    return;
  }
  if (!guide.reading || guide.busy.read) return;
  if (needDesign()) { readDesign(); return; }
  if (A.dBusy || !A.D || !A.D.storeys) return;
  const wanted = state.run ? A.touched : A.step >= 3;      // the homes are wanted from the building's step on (04 is the money)
  if (wanted && needHomes()) readHomes();
}

/* A read came back: after a run, an edit is in the option at once and the memo is out of date; then the next read. */
function afterRead() {
  if (state.run && A.touched && A.D && A.D.option && !A.dBusy && !A.sBusy && !needHomes()) { writeOption(false); markStale("the option"); }
  ensure();
  redraw();
}

function redraw() {
  if (state.run) drawRail();
  else if (sitePick() && $("#arch")) paint();
}

// ---- what the site itself tells

/* The answers the lookup's own records give (lookup.assemble's `site.suggested`: the transit-oriented tier from the
   distance to the nearest SkyTrain station, a lane behind from the City's lanes) are taken for the architect, not asked
   (8 Dec 2026, Kai: "TOA should also be inferred from site and distance to nearest station"; "lane behind, should be
   inferred from site"). Each is shown with what it was read from and can be changed, which asks it as a question. An
   answer already given is never overwritten. */
const INFERRED = ["in_transit_oriented_area", "toa_tier", "context.lane_behind"];

function inferFromSite(site) {
  A.inferred = {}; A.asking = {};
  const sug = (site && site.suggested) || {};
  let took = false;
  for (const k of INFERRED) {
    const s = sug[k];
    if (!s || s.value == null) continue;
    const cur = getPath(site, k);
    if (cur == null || cur === "") {
      setPath(site, k, s.value);
      for (const [p, v] of Object.entries(s.also || {})) setPath(site, p, v);
      took = true;
    }
    if (String(getPath(site, k)) === String(s.value)) A.inferred[k] = s;
  }
  if (took) { state.siteDirty = true; if (guide.reading) guide.readStale = true; }
}

const stillInferred = k => !!(A.inferred && A.inferred[k]) && !(A.asking && A.asking[k]) && String(getPath(state.site || {}, k)) === String(A.inferred[k].value);

function inferredHtml() {
  const site = state.site || {};
  const rows = [];
  const cap = t => String(t || "").charAt(0).toUpperCase() + String(t || "").slice(1);
  const change = k => `<button type="button" class="linkish" data-ask="${h(k)}">Change</button>`;
  if (stillInferred("in_transit_oriented_area")) {
    const yes = site.in_transit_oriented_area === true, tier = stillInferred("toa_tier") ? site.toa_tier : null;
    rows.push(`<div><dt>Transit-oriented area</dt><dd><b>${yes ? `Yes${tier ? `, tier ${h(tier)}` : ""}` : "No"}</b> <span class="cont">${h(cap(A.inferred.in_transit_oriented_area.why))}.</span> ${change("in_transit_oriented_area")}</dd></div>`);
  }
  if (stillInferred("context.lane_behind")) {
    rows.push(`<div><dt>Lane behind</dt><dd><b>${getPath(site, "context.lane_behind") ? "Yes" : "No"}</b> <span class="cont">${h(cap(A.inferred["context.lane_behind"].why))}.</span> ${change("context.lane_behind")}</dd></div>`);
  }
  // the area plan the lot is inside (9 Dec 2026, Kai: "detect if the site is in the downtown eastside plan";
  // lookup.dtes_plan_why). Not asked on this sheet, so it is said here, with what it changes
  if (site.area_plan === "downtown_eastside") {
    const plan = (site.lookup || {}).area_plan;
    const why = plan && plan.plan === site.area_plan ? `${cap(plan.why)}. ` : "";
    rows.push(`<div><dt>Area plan</dt><dd><b>The Downtown Eastside Plan</b> <span class="cont">${h(why)}The Plan's family-unit target (25%, supportive homes left out) is read in place of the city-wide one; confirm on the Plan's map.</span></dd></div>`);
  }
  return rows.length ? `<div class="arch-told"><h3 class="pl-sub">Read from the site</h3><dl class="found-site arch-facts">${rows.join("")}</dl></div>` : "";
}

/* A corner lot's other street, as a button that answers "Which street is the front?" where the setbacks leave no plate
   (8 Dec 2026: the long side is the default front, and on an RT-3 corner its rear yard can take the whole depth; the
   sheet said "choose the other street as the front" with nothing here to press). Wired by wireAsk. */
function otherFrontBtn(site) {
  const streets = cornerStreets(site || {});
  if (streets.length < 2) return "";
  const now = (site.front_face && site.front_face.street) || site.front_street || streets[0];
  const other = streets.find(s => s && s !== now);
  return other ? `<span class="arch-front-alt"><button type="button" class="btn btn-small" data-use-answer="front_street" data-value="${h(other)}">Front it on ${h(other)}</button></span>` : "";
}

/* The questions left for a person at 02: not the tenure (the picks above answer it), not what the site told. */
function questionsHtml(tenurePicks) {
  const skip = INFERRED.filter(k => stillInferred(k) || (k === "toa_tier" && stillInferred("in_transit_oriented_area")));
  if (tenurePicks) skip.push("reading_as.tenure");
  return askTable(1, skip);
}

// ---- the three groups, drawn the same in the sheet's steps and in the Inputs column

/* Under a setback: where it is from. One the architect changed is a relaxation to ask the City for (8 Dec 2026, Kai:
   "If architects change it, show, 'Confirm with city for a relaxation'"); a larger one than the schedule asks needs none. */
function yardNote(y) {
  if (y.yours && y.minimum != null && Number(y.value) < Number(y.minimum)) return `Confirm with the City for a relaxation: ${m(y.minimum)} is the minimum${y.clause ? ` (${y.clause})` : ""}`;
  if (y.yours && y.minimum != null && Number(y.value) > Number(y.minimum)) return `Your figure is over the ${m(y.minimum)} minimum: no relaxation needed`;
  if (y.yours && y.note) return `Yours; the schedule's is ${y.note}${y.clause ? ` (${y.clause})` : ""}`;
  if (y.yours) return "Yours: confirm with the City, the rules hold no setback here";
  if (y.short) return `Confirm with the City for a relaxation: ${m(y.minimum)} is the minimum`;
  // a yard the schedule sets from the neighbours (RT-3's front) says so, with its clause (8 Dec 2026)
  if (y.placeholder && y.note) return `${y.note.charAt(0).toUpperCase()}${y.note.slice(1)}${y.clause ? ` (${y.clause})` : ""}`;
  if (y.placeholder) return "A placeholder: the rules hold no setback here";
  return y.clause || "the schedule's";
}

function parcelFacts(site, found) {
  const info = site.lookup || {};
  const A_ = site.assembly && Array.isArray(site.assembly.lots) ? site.assembly : null;
  const picked = String(info.geocoded_as || "").includes("chosen on the map");
  const district = site.tested_district ? `${site.tested_district}, tested; zoned ${site.zoning_district || "—"}` : site.zoning_district;
  return `<dl class="found-site arch-facts">
      <div><dt>Address</dt><dd><b>${h(site.address || site.id || "not given")}</b>${found ? `<span class="cont"> · ${picked ? "chosen on the map, from the City's parcel data" : "from the City's address list"}</span>` : ""}</dd></div>
      ${A_ ? `<div><dt>Lots</dt><dd><b>${A_.lots.length}</b>, read as one site <span class="cont">· separate parcels until they are consolidated</span></dd></div>` : ""}
      <div><dt>District</dt><dd>${district ? `<b>${h(district)}</b>` : A_ ? "the lots are in different districts: choose the one to test at the next step" : "<i>not found</i>"}</dd></div>
      <div><dt>Lot</dt><dd>${site.site_area_m2 ? `<b>${h(fmtNum(site.site_area_m2))} m²</b>${site.frontage_m ? ` · ${h(fmtNum(site.frontage_m))} × ${h(fmtNum(site.depth_m))} m` : ""}` : "<i>no parcel at the point</i>"}</dd></div>
      ${found && info.refused ? `<div><dt>Not taken</dt><dd class="warn-text">You typed ${h(info.civic_typed)}; the City's list has no such number on this street, and this parcel is not the site: ${h(info.refused)}.</dd></div>`
        : found && info.civic_mismatch ? `<div><dt>Check</dt><dd class="warn-text">You typed ${h(info.civic_typed)}; the City's list has no such number on this street. This is the parcel nearest the address: use it only if it is the site.</dd></div>` : ""}
      ${found && info.outside_vancouver ? `<div><dt>Check</dt><dd class="warn-text">${h(site.municipality)} is outside the City of Vancouver: the rules here cannot read its zoning.</dd></div>` : ""}
    </dl>`;
}

/* 01, three ways: no site yet (the address, the map, a saved site); a parcel found, to check; the site in use. */
function siteBody() {
  const lk = guide.lookup && guide.lookup.site;
  const site = siteNow();
  // the facts rise in once for each parcel found, not at every drawing of the sheet
  const freshFound = !!lk && A.foundFor !== lk;
  A.foundFor = lk || null;
  if (lk) return `<div class="arch-found${freshFound ? " fresh" : ""}">${parcelFacts(lk, true)}<p class="help">The outline is on the map. If it is the wrong lot, ${String((lk.lookup || {}).geocoded_as || "").includes("chosen on the map") ? "choose another on the map" : "look up another address"}.</p></div>`;
  if (site && !guide.changing) {
    const runs = byRev((state.runs || []).filter(r => r.run_id.startsWith((state.siteId || site.id || "") + "/")));
    const memos = runs.length ? `<p class="stage-memos"><span class="cont">This site has ${runs.length} memo${runs.length === 1 ? "" : "s"}:</span> ${runs.map(r => `<button type="button" class="linkish" data-open-run="${h(r.run_id)}">${h(runName(r))}</button>`).join(`<span class="cont"> · </span>`)}</p>` : "";
    return `${parcelFacts(site, false)}${memos}`;
  }
  const busy = !!guide.busy.lookup, typed = busy && !guide.picking;
  const err = !busy && guide.lookupError;
  const saved = state.sites.map(s => `<option value="${h(s.id)}">${h(s.address || s.id)} · ${h(s.zoning_district || "?")}</option>`).join("");
  return `<label class="addr-label" for="guide-address">${archHome() ? "Your address" : "The site's address"}</label>
    <div class="addr-row">
      <input type="text" id="guide-address" value="${h(guide.address)}" placeholder="e.g. 609 Heatley Ave" autocomplete="off" spellcheck="false"${err ? ' aria-invalid="true" aria-describedby="guide-address-err"' : ""}>
      <button class="btn btn-primary" type="button" id="guide-lookup"${busy ? " disabled" : ""}>${typed ? "Looking up…" : "Look up"}</button>
    </div>
    ${err ? `<p class="field-err" id="guide-address-err" role="alert">${h(err)}</p>` : ""}
    <p class="addr-label pick-label">${archHome() ? "Or press your lot on the map" : "Or press the lot on the map, or every lot if the site is several"}</p>
    <div id="arch-under-slot"></div>
    <div class="addr-alt">
      ${saved ? `<label class="addr-saved"><span class="cont">or a saved site</span><select id="guide-saved-site"><option value="">choose…</option>${saved}</select></label>` : ""}
      <span><span class="cont">or</span> <button type="button" class="linkish" id="arch-demo">the demo case</button></span>
      <span><span class="cont">or</span> <button type="button" class="linkish" data-open-package>open a file someone sent you</button></span>
    </div>`;
}

function siteSum() {
  const s = siteNow();
  if (guide.lookup) return "A parcel was found: check it";
  if (!s) return "An address, or a lot on the map";
  return [s.tested_district ? `${s.tested_district}, tested` : s.zoning_district, s.site_area_m2 ? `${fmtNum(s.site_area_m2)} m²` : "", s.frontage_m ? `${fmtNum(s.frontage_m)} × ${fmtNum(s.depth_m)} m` : ""].filter(Boolean).join(" · ");
}

/* A tenure's word on the sheet: for a cohousing group, "other" is what a co-op or a strata is counted as, not homes to
   sell (8 Dec 2026, the cohousing walk-through: "owned, to live in or to sell" read as the tool deciding the legal form). */
const tenureWord = x => (archCoop() && x.key === "other" ? "A co-op or a strata (any other tenure)" : x.word);

/* The group's legal form, under the tenure (option.legal_form; fields.js LEGAL_FORMS): it changes the words and what is
   left open, not the schedule's count. */
function coopFormHtml(t) {
  const v = coopForm();
  const note = v === "co_op_non_equity" && t === "other"
    ? "Counted as any other tenure here. Whether the City reads a non-equity co-op as rental, which some schedules allow more homes for, is left open in the memo for the City to answer."
    : v ? "The schedule's limits stay those of the tenure above; the memo says what the form leaves to a lawyer and a lender."
    : "A co-op or a strata decides what a lender will finance and who owns the shared spaces. You can leave it undecided for now.";
  // the names in the list, what each is behind the (i) (9 Dec 2026, Kai)
  const about = `<dl class="info-list">${LEGAL_FORMS.filter(([k]) => LEGAL_FORM_ABOUT[k]).map(([k, w]) => `<div><dt>${h(w)}</dt><dd>${h(LEGAL_FORM_ABOUT[k])}</dd></div>`).join("")}</dl>`;
  return `<div class="arch-field coop-form"><span class="arch-label-row"><label class="arch-label" for="arch-legal-form">How the group holds it</label>${infoTip("arch-legal-form-tip", "What the co-ops and a strata are", about)}</span>
      <select id="arch-legal-form">${LEGAL_FORMS.map(([k, w]) => `<option value="${h(k)}"${k === v ? " selected" : ""}>${h(w)}</option>`).join("")}</select>
      <span class="arch-note">${h(note)}</span></div>`;
}

/* Under the tenure, where the district takes homes over shops or offices (limits.mixed_use_of: its use table lists a
   mixed-use residential building, or the rules hold no use table for it), whether the building is homes only or mixed
   use (9 Dec 2026, Kai on a lot in HA-1A: "allow Tenure to also include mixed use for multi program zonings"). The homes
   keep the tenure above; the shops take part of the ground floor, the engine's figure. Not for a homeowner's lot or an
   R1-1 form, whose own choices hold a shop at grade. */
function mixedHtml(L) {
  const M = (L && L.mixed_use) || {};
  if (!M.offer || archHome() || isR11(A.D)) return "";
  const D = A.D, on = !!A.d.mixed;
  const said = on && D && D.mixed_use ? D.mixed_use.words : M.words;
  return `<div class="arch-field arch-mixed"><span class="arch-label" id="arch-mixed-h">Uses</span>
      <div class="arch-choice" role="group" aria-labelledby="arch-mixed-h">
        <button type="button" class="arch-pick" data-mixed="0" aria-pressed="${!on}"><b>Homes only</b><span>every floor homes</span></button>
        <button type="button" class="arch-pick" data-mixed="1" aria-pressed="${on}"><b>Mixed use</b><span>shops or offices at grade, homes above</span></button>
      </div>
      <span class="arch-note${M.listed === null ? " warn-text" : ""}">${h(said.charAt(0).toUpperCase() + said.slice(1))}.</span></div>`;
}

/* 02: the zoning proposed, the tenure (each with the floor area the limits give it), the setbacks that zoning asks,
   what the site itself told, the questions left for a person, and the limits clause by clause for whoever wants them. */
function lotBody() {
  const site = siteNow(), L = limitsNow(), D = A.D;
  if (!site) return "";
  const zoned = site.zoning_district || "";
  const districts = testableDistricts().filter(d => d.toUpperCase() !== zoned.toUpperCase());
  const zoning = `<div class="arch-field"><label for="arch-tested">${archHome() ? "Zoning" : "Zoning proposed"}</label>
      <select id="arch-tested"><option value="">${h(zoned ? `${zoned}, the current zoning` : "The current zoning")}</option>${districts.map(d => `<option value="${h(d)}"${site.tested_district === d ? " selected" : ""}>${h(d)}, a rezoning</option>`).join("")}</select>
      ${site.tested_district ? `<p class="help">A rezoning from ${h(zoned || "the current zoning")} to ${h(site.tested_district)}: meeting ${h(site.tested_district)}'s limits is a condition of the rezoning, not a permission.</p>` : ""}</div>`;
  if (!L) {
    return `${zoning}<p class="help${guide.busy.read ? "" : " warn-text"}" role="status">${guide.busy.read || guide.readFailedFor !== site ? "Reading the limits for this lot from the rules…" : "The limits could not be read for this lot. Answer a question below to read them again; the run still tests every rule."}</p>${inferredHtml()}<div class="arch-qs">${questionsHtml(false)}</div>`;
  }
  const t = tenureNow();
  const tenures = (L.tenures || []).length > 1
    ? `<div class="arch-field"><span class="arch-label" id="arch-tenure-h">${archHome() ? "Owned or rented" : "Tenure"}</span>
        <div class="arch-choice" role="group" aria-labelledby="arch-tenure-h">${L.tenures.map(x => {
          const f = (L.fill || {})[x.key];
          const st = n => `${h(n)} ${n === 1 ? "storey" : "storeys"}`;
          // the tenure in hand reads the building as asked (the architect's own yards or storeys may give one where
          // the schedule's alone give none); the others, the most the limits allow them
          const mine = x.key === t && D && D.storeys && D.tenure === x.key && !(f && f.storeys) ? `${h(fmtNum(D.gfa_m2))} m² · ${st(D.storeys)}, on what you set` : "";
          return `<button type="button" class="arch-pick" id="arch-tenure-${h(x.key)}" data-tenure="${h(x.key)}" aria-pressed="${x.key === t}"><b>${h(tenureWord(x))}</b><span>${f && f.storeys ? `up to ${h(fmtNum(f.gfa_m2))} m² · ${st(f.storeys)}` : mine || "no building in the limits"}</span></button>`;
        }).join("")}</div>${archCoop() ? coopFormHtml(t) : ""}${mixedHtml(L)}</div>` : "";
  // every yard a placeholder: the line under the grid says so once, not once a yard (8 Dec 2026, the UI pass)
  const allPlaceholder = !!D && (D.yards || []).every(y => y.placeholder && !y.yours);
  const yards = D && (D.yards || []).length
    ? `<fieldset class="arch-field arch-yards${A.dBusy ? " busy" : ""}"><legend class="arch-label">${archHome() ? "Setbacks from your lot lines (m)" : "Setbacks (m)"}</legend>
        <div class="arch-yard-grid">${D.yards.map(y => `<label class="arch-yard" for="arch-yard-${h(y.key)}"><span>${h(y.word.replace(/ yard.*$/i, "").replace(/^Exterior side$/i, "Street side"))}</span>
          <input type="number" id="arch-yard-${h(y.key)}" data-yard="${h(y.key)}" min="0" step="0.1" inputmode="decimal" value="${h(y.value)}"${y.short ? ' aria-invalid="true"' : ""}${allPlaceholder ? "" : ` aria-describedby="arch-yard-n-${h(y.key)}"`}>
          ${allPlaceholder ? "" : `<span class="arch-note${y.short || (y.yours && !(Number(y.value) > Number(y.minimum))) ? " warn-text" : ""}" id="arch-yard-n-${h(y.key)}">${h(yardNote(y))}</span>`}</label>`).join("")}</div>
        ${D.plate && D.plate.area_m2
          ? `<p class="help">${D.yards.every(y => y.placeholder && !y.yours) ? "Placeholders: the rules hold no setbacks for this zoning." : `Filled in from ${h((L.district || zoned || "the zoning") + (site.tested_district ? ", the zoning proposed" : ""))}.`} The plate they leave is <b>${h(fmtNum(D.plate.width_m))} × ${h(fmtNum(D.plate.depth_m))} m</b>.${Object.keys(A.d.sb).length ? ` <button type="button" class="linkish" id="arch-yards-reset">Back to the schedule's</button>` : ""}</p>`
          : `<p class="pl-warn" role="status">These setbacks leave no plate on the lot (${h(fmtNum(site.frontage_m))} × ${h(fmtNum(site.depth_m))} m), so no building can be sized. ${otherFrontBtn(site) ? "Front the lot on its other street, or set" : "Set"} the setbacks you are testing: one under the schedule's minimum is a relaxation to confirm with the City.${Object.keys(A.d.sb).length ? ` <button type="button" class="linkish" id="arch-yards-reset">Back to the schedule's</button>` : ""}</p>${otherFrontBtn(site) ? `<p>${otherFrontBtn(site)}</p>` : ""}`}
      </fieldset>` : (A.dBusy ? `<p class="help" role="status">Reading the setbacks and the plate they leave…</p>` : "");
  const qs = questionsHtml(!!tenures);
  const district = L.district || zoned || "the district";
  return `${zoning}${tenures}${yards}
    ${A.dErr ? `<p class="field-err" role="alert">${h(A.dErr)}</p>` : ""}
    ${inferredHtml()}
    ${qs ? `<div class="arch-qs"><h3 class="pl-sub">Left to confirm</h3>${qs}</div>` : ""}
    <details class="pl-notes arch-limits"${guide.limitsOpen ? " open" : ""}><summary>What ${h(district)} allows this lot, clause by clause</summary>${limitsRowsHtml(L, t)}</details>`;
}

function lotSum() {
  const L = limitsNow(), D = A.D;
  const ask = archHome() ? "Zoning, owned or rented, setbacks" : "Zoning proposed, tenure, setbacks";
  if (!siteNow()) return ask;
  if (!L) return guide.busy.read ? "Reading the limits…" : ask;
  const x = (L.tenures || []).find(y => y.key === tenureNow());
  const form = archCoop() && coopForm() ? (LEGAL_FORMS.find(([k]) => k === coopForm()) || ["", ""])[1] : "";
  const word = form || (x ? tenureWord(x) : "");
  const yards = D && (D.yards || []).length ? `setbacks ${D.yards.map(y => fmtNum(y.value)).join(" / ")} m` : "";
  return [word, A.d.mixed && D && D.mixed_use ? "mixed use" : "", yards].filter(Boolean).join(" · ");
}

const cap1 = s => String(s).charAt(0).toUpperCase() + String(s).slice(1);

/* A laneway house behind the house kept (9 Dec 2026, Kai on 856 Keefer St: "it should be allowed in this case";
   ffm/laneway.py): where it stands and the clauses it is read under, as the engine gives them. */
function laneLead(D) {
  const L = D.laneway || {}, P = L.place || {};
  const district = (limitsNow() || {}).district || (state.site || {}).zoning_district || "The district";
  // a laneway house under the by-law's own regulations for one (R1-1 s.2.2.4: Section 11, s.11.3.8)
  const back = !archHome() && sec11(D) ? ` <button type="button" class="linkish" data-lane-pick="0">Back to the other forms</button>` : "";
  if (sec11(D)) {
    const ds = L.distances || {}, cl = L.clause ? String(L.clause).replace(/\.\d+$/, "") : "s.11.3.8";
    const limits = [L.height_m != null ? `at most ${fmtNum(L.height_m)} m and ${L.storeys || 2} storeys (${L.clause || cl})` : "",
      L.floor_area_words ? `a floor area of at most ${L.floor_area_words}` : "",
      ds.house_m != null ? `at least ${fmtNum(ds.house_m)} m from the house, ${fmtNum(ds.rear_m)} m from the rear lot line and ${fmtNum(ds.side_m)} m from each side lot line (${ds.clause || cl})` : ""].filter(Boolean);
    return `<p class="help arch-lane">A laneway house ${h(P.words || "behind the house")}. ${h(district)} hands a laneway house to Section 11 of the Zoning By-law: ${h(limits.join("; "))}. It is a conditional use, approved by the Director of Planning${L.fsr_excluded ? `, and its floor area is allowable in zoned FSR (${h(L.fsr_excluded)})` : ""}.${back}</p>`;
  }
  const limit = L.height_m != null ? `${fmtNum(L.height_m)} m${L.storeys ? ` and ${L.storeys} storeys` : ""}` : "its own limits";
  const upper = L.upper_partial_share ? `, the upper a partial storey of at most ${Math.round(L.upper_partial_share * 100)}% of the one below` : "";
  return `<p class="help arch-lane">A laneway house ${h(P.words || "behind the house")}. ${h(district)} holds a building behind the house to ${h(limit)}${h(upper)} (${h(L.clause || "the schedule")})${L.permitted_by ? `, and a second building on the lot is the Director of Planning's to permit (${h(L.permitted_by)})` : ""}. The house's floor counts toward the floor space ratio with it.</p>`;
}

const sec11 = D => ((D || {}).laneway || {}).regulated === "section_11";

/* 03, the building: two figures asked, the rest derived and said with what governs. */
function buildingBody() {
  const D = A.D;
  if (!D) return `<p class="help" role="status">${A.dErr ? h(A.dErr) : "Reading what the limits allow on this lot…"}</p>`;
  // on an R1-1 lot anyone but the homeowner (whose answer at step 1 says it) may pick a laneway house among the forms
  if (isR11(D)) return r11Body(D, A.d.r11 || {}, A.dBusy, A.dErr, archHome() ? ""
    : `<button type="button" class="arch-chip" id="r11-scheme-laneway" data-lane-pick="1" aria-pressed="false" title="The house on the lot kept, and a laneway house behind it by the lane, under Section 11 of the Zoning By-law">Laneway house</button>`);
  const chips = CONSTRUCTION_TYPES.map(([k, word, most, f2f]) => `<button type="button" class="arch-chip" id="arch-ctype-${h(k)}" data-ctype="${h(k)}" aria-pressed="${A.d.ctype === k}" title="${h(word)}: ${f2f.toFixed(1)} m floor to floor, a placeholder${most ? `; read to ${most} storeys` : ""}">${h(word)} <span>${f2f.toFixed(1)}</span></button>`).join("");
  const asks = `<div class="arch-pair">
      <label class="arch-field" for="arch-storeys"><span class="arch-label">Storeys</span>
        <input type="number" id="arch-storeys" min="1" max="80" step="1" inputmode="numeric" value="${h(D.storeys || "")}"></label>
      <label class="arch-field" for="arch-f2f"><span class="arch-label">Floor to floor (m)</span>
        <input type="number" id="arch-f2f" min="2.4" max="6" step="0.1" inputmode="decimal" value="${h(D.floor_to_floor_m)}"></label>
    </div>
    <div class="arch-chips" role="group" aria-label="Floor to floor by construction">${chips}</div>`;
  if (!D.storeys) {
    // no building from the limits: each reason has the control that mends it (the engine says which, limits.design)
    const district = (limitsNow() || {}).district || (state.site || {}).zoning_district || "this district";
    const toYards = `<button type="button" class="btn btn-small" data-go="2">Back to zoning and setbacks</button>`;
    if (D.reason === "no_limit") return `<p class="pl-warn">The rules hold no height or density for ${h(district)}, so nothing here caps the building. Enter the storeys you are testing: the floor area is those storeys on the ${D.plate && D.plate.area_m2 ? `${h(fmtNum(D.plate.width_m))} × ${h(fmtNum(D.plate.depth_m))} m ` : ""}plate the setbacks leave, and the run says what the rules cannot read.</p>
      ${asks}<p class="help">Or propose a zoning the rules hold, at zoning and setbacks. ${toYards}</p>`;
    // a laneway house that finds no room behind the house (ffm/laneway.py): the engine says why
    if (D.reason === "no_plate" && D.laneway) return `${laneLead(D)}<p class="pl-warn">${h(cap1(D.words || "no laneway house fits behind the house"))}. Narrower side setbacks, or the house's own outline, may leave room.</p><p>${toYards}</p>`;
    if (D.reason === "no_plate") {
      const alt = otherFrontBtn(state.site);
      return `<p class="pl-warn">The setbacks leave no plate on this lot as it is fronted, so there is no building to size yet. ${alt ? "Front the lot on its other street, or set" : "Set"} the setbacks you are testing.</p><p>${alt} ${toYards}</p>`;
    }
    if (D.reason === "not_permitted") return `<p class="pl-warn">${h(district)} does not permit this tenure, so the limits give it no building. Choose another tenure, or propose another zoning.</p><p>${toYards}</p>`;
    return `<p class="pl-warn">The limits leave no room for a building here: ${h(D.words || "the rules hold no height or floor area for this district")}.</p><p>${toYards} <button type="button" class="linkish" data-every>Enter the figures yourself, as schedules</button></p>`;
  }
  const lim = D.limit || {};
  const less = A.less || D.gfa_yours;
  const LW = D.laneway;
  return `${LW ? laneLead(D) : ""}${asks}
    <dl class="arch-derived${A.dBusy ? " busy" : ""}" aria-live="polite">
      <div><dt>Height</dt><dd><b>${h(m(D.height_m))}</b> <span class="cont">${h(String(D.height_words || "").replace(/^[\d.]+ m /, ""))}${lim.height_m != null ? ` · ${LW ? (sec11(D) ? "Section 11's limit" : "limit behind the house") : "outright limit"} ${h(m(lim.height_m))}` : ""}</span></dd></div>
      <div><dt>Floor area</dt><dd><b>${h(fmtNum(D.gfa_m2))} m²</b>${D.fsr != null ? ` <span class="cont">FSR ${h(fmtNum(D.fsr))}</span>` : sec11(D) ? ` <span class="cont">allowable in zoned FSR</span>` : ""}
        <span class="arch-why">${h(D.words || "")}</span>
        ${less ? `<label class="arch-less" for="arch-gfa"><span>Your floor area (m²)</span><input type="number" id="arch-gfa" min="1" max="${h(D.gfa_most_m2)}" step="1" inputmode="numeric" value="${h(D.gfa_yours ? D.gfa_m2 : "")}" placeholder="${h(D.gfa_most_m2)}"> <button type="button" class="linkish" id="arch-most">Use the most allowed</button></label>`
          : `<button type="button" class="linkish" id="arch-less">Use less</button>`}</dd></div>
      <div><dt>Plate</dt><dd>${D.plate && D.plate.area_m2 ? `${h(fmtNum(D.plate.width_m))} × ${h(fmtNum(D.plate.depth_m))} m <span class="cont">· ${LW ? "behind the house, by the lane" : "what the setbacks leave"}</span>` : "none"}</dd></div>
    </dl>
    ${belowBody()}
    ${(D.over || []).map(w => `<p class="pl-warn">${h(w.charAt(0).toUpperCase() + w.slice(1))}. Not refused here: the run says what that needs.</p>`).join("")}
    ${A.dErr ? `<p class="field-err" role="alert">${h(A.dErr)}</p>` : ""}`;
}

/* 03, below grade (9 Dec 2026, ffm/basement.py; Kai: "allow creation of basement levels for storage etc or for parking in
   the case of mid and high rises"): levels under the ground floor's plate, what they hold, and the stalls asked. The
   engine lays them out at the run; nothing here is a rule. */
function belowBody() {
  // a laneway house: a basement is a storey for a building behind the house (RT-3 s.3.1.2.13(b)), so none is offered
  if (laneway() && sec11(A.D)) return `<p class="help">No basement: ${h((A.D.laneway || {}).basement_words || "Section 11 counts a laneway house's floors below grade in its floor area")}.</p>`;
  if (laneway()) return `<p class="help">No basement: for a building behind the house a basement counts as one of its ${h((A.D.laneway || {}).storeys || 2)} storeys (${h((A.D.laneway || {}).clause || "the schedule")}(b)).</p>`;
  const b = A.d.below || {};
  const n = Number(b.levels) || 0;
  const chip = (k, word, why) => `<button type="button" class="arch-chip" data-below="${k}" aria-pressed="${b[k] !== false}" title="${h(why)}">${h(word)}</button>`;
  return `<div class="arch-pair">
      <label class="arch-field" for="arch-basement"><span class="arch-label">Basement levels</span>
        <input type="number" id="arch-basement" min="0" max="4" step="1" inputmode="numeric" value="${n ? h(n) : ""}" placeholder="none"></label>
      ${n && b.parking !== false ? `<label class="arch-field" for="arch-stalls"><span class="arch-label">Parking stalls</span>
        <input type="number" id="arch-stalls" min="0" max="2000" step="1" inputmode="numeric" value="${b.stalls != null ? h(b.stalls) : ""}" placeholder="as many as fit"></label>` : ""}
    </div>
    ${n ? `<div class="arch-chips" role="group" aria-label="What the basement levels hold">${chip("parking", "Parking", "A ramp, a drive aisle and stalls at right angles to it, where the plate is deep enough (placeholders)")}${chip("storage", "Storage lockers", "A locker for each home, about 2 m² with its aisle (a placeholder)")}</div>
      <p class="help">Under the ground floor's plate, ${n * 3} m deep; the cores run down. Not counted in the floor area the FSR reads, and not costed. The run lays them out.</p>` : ""}`;
}

/* 03, a laneway house's rooms (9 Dec 2026, Kai: "when doing laneway house, the homes and sizes tab should not ask for
   unit mix or "laid out" as... instead ask for spaces to include in the laneway house. and keep the parking? etc."). It is
   one home, so the bedrooms say what home it is (option.units); the bathrooms, a den, laundry, storage and where the car
   goes are the brief the option carries (option.laneway_spaces) and the summary says. The first plans draw the home at
   its kind's size; the rooms inside it are the architect's. */
const LANE_BEDS = [["studio", "Studio"], ["one_bed", "1 bedroom"], ["two_bed", "2 bedrooms"], ["three_bed_plus", "3 bedrooms"]];
const LANE_EXTRA = [["den", "A den or office"], ["laundry", "Laundry"], ["storage", "Storage"]];
const LANE_PARK = [["pad", "A parking pad by the lane"], ["garage", "A garage in it"], ["none", "No parking"]];
const GARAGE_M2 = 18;       // a one-car garage, about 3 × 6 m inside: a placeholder
const laneBedsFor = g => (g >= 75 ? "two_bed" : g >= 50 ? "one_bed" : "studio");     // a first guess from the floor area
function laneSpaces() {
  if (A.lane) return A.lane;
  return { bedrooms: laneBedsFor(Number((A.D || {}).gfa_m2) || 0), bathrooms: 1, den: false, laundry: true, storage: true, parking: "pad" };
}
function laneWords(L = laneSpaces()) {
  const beds = L.bedrooms === "studio" ? "a studio" : (LANE_BEDS.find(([k]) => k === L.bedrooms) || [, "a home"])[1];
  const rooms = [beds, `${L.bathrooms} bathroom${L.bathrooms === 1 ? "" : "s"}`,
    ...LANE_EXTRA.filter(([k]) => L[k]).map(([, w]) => w.toLowerCase())];
  const park = (LANE_PARK.find(([k]) => k === L.parking) || [, ""])[1].toLowerCase();
  return `${rooms.join(", ")}; ${park}`;
}
/* The rooms Section 11 asks of a laneway house (s.11.3.8.7), said beside the choice; nothing here tests them. */
function roomsRule(D) {
  const R = ((D || {}).laneway || {}).rooms || {};
  if (!R.main_m2 || !R.bedroom_m2) return "";
  return `<p class="help">Section 11 asks for a main room of at least ${h(fmtNum(R.main_m2))} m² that is not a bedroom (an open living, dining and kitchen counts) and a bedroom of at least ${h(fmtNum(R.bedroom_m2))} m², each at least ${h(fmtNum(R.min_dimension_m || 2.1))} m across, unless it has no separate bedroom (${h(R.clause || "s.11.3.8.7")}). The sketch's rooms are rough; the plans must hold them.</p>`;
}

function laneBody() {
  const D = A.D, L = laneSpaces();
  const seg = (key, list, now, label) => `<div class="arch-chips" role="group" aria-label="${h(label)}">${list.map(([k, w]) => `<button type="button" class="arch-chip" data-lane="${key}" data-v="${h(k)}" aria-pressed="${String(now) === String(k)}">${h(w)}</button>`).join("")}</div>`;
  const extras = `<div class="arch-chips" role="group" aria-label="Also in it">${LANE_EXTRA.map(([k, w]) => `<button type="button" class="arch-chip" data-lane="${k}" data-v="toggle" aria-pressed="${!!L[k]}">${h(w)}</button>`).join("")}</div>`;
  const g = Number(D.gfa_m2) || 0, garage = L.parking === "garage";
  const left = Math.max(0, g - (garage ? GARAGE_M2 : 0));
  return `<h3 class="pl-sub" id="arch-homes-h">What goes in it</h3>
    <p class="help">One home of ${h(fmtNum(g))} m² over ${h(D.storeys)} ${D.storeys === 1 ? "storey" : "storeys"}. Choose its rooms and where the car goes: Homes and drawings sketches them floor by floor at about their size, and the summary carries the sketch.</p>
    <p class="arch-label">Bedrooms</p>${seg("bedrooms", LANE_BEDS, L.bedrooms, "Bedrooms")}
    <p class="arch-label">Bathrooms</p>${seg("bathrooms", [[1, "1"], [2, "2"]], L.bathrooms, "Bathrooms")}
    <p class="arch-label">Also in it</p>${extras}
    <p class="arch-label">Parking</p>${seg("parking", LANE_PARK, L.parking, "Parking")}
    <div class="arch-live" aria-live="polite"><p class="arch-homes"><b>1 home</b>: ${h(laneWords(L))}.${garage ? ` About ${h(fmtNum(left))} m² is left for the rooms.` : ""}</p></div>
    ${roomsRule(D)}
    ${garage ? `<p class="help">A garage inside the laneway house is counted in its floor area here, and takes about ${GARAGE_M2} m² of the ground floor (a placeholder). ${sec11(D) && D.laneway.parking_words ? `${h(D.laneway.parking_words)}.` : "RT-3 leaves parking out of the floor area only at or below the base surface, or in an accessory building in the rear yard (s.4.1.2(c)): whether a garage in the laneway house counts is the City's to say."}</p>` : ""}
    ${L.parking !== "none" ? `<p class="help">How many spaces the City asks for, if any, is the Parking By-law's, which is not read here.</p>` : `<p class="help">Whether the City asks for a space is the Parking By-law's, which is not read here.</p>`}`;
}

/* 03, the homes: a mix by share, how generous the homes are over the minimums, and what that places. */
function homesBody() {
  const D = A.D, S = A.S;
  if (!D || !D.storeys || isR11(D)) return "";
  if (laneway()) return laneBody();
  const mix = (S && S.mix) || {};
  const presets = mix.presets || {};
  const shares = A.shares || (presets[A.preset] || {}).shares || mix.shares || null;
  const pct = k => (shares && shares[k] != null ? Math.round(shares[k] * 100) : "");
  const sum = shares ? MIX_KEYS.reduce((t, k) => t + Math.round((shares[k] || 0) * 100), 0) : 100;
  const keys = Object.keys(presets).length ? Object.keys(presets) : Object.keys(PRESET_WORD);
  const seg = `<div class="arch-chips" role="group" aria-label="The mix to start from">${keys.map(k => `<button type="button" class="arch-chip" id="arch-preset-${h(k)}" data-preset="${h(k)}" aria-pressed="${A.preset === k}"${presets[k] && presets[k].note ? ` title="${h(presets[k].note)}"` : ""}>${h(PRESET_WORD[k] || k.replace(/_/g, " "))}</button>`).join("")}${A.preset === "mine" ? `<button type="button" class="arch-chip" id="arch-preset-mine" data-preset="mine" aria-pressed="true">Mine</button>` : ""}</div>`;
  const areas = mix.unit_areas_m2 || {};
  const grid = `<div class="arch-mix">${MIX_KEYS.map(k => `<label class="arch-yard" for="arch-share-${k}"><span>${MIX_WORD[k]}</span>
      <input type="number" id="arch-share-${k}" data-share="${k}" min="0" max="100" step="5" inputmode="numeric" value="${h(pct(k))}" aria-describedby="arch-share-n-${k}">
      <span class="arch-note" id="arch-share-n-${k}">%${areas[k] ? ` · at least ${h(fmtNum(areas[k]))} m²` : ""}</span></label>`).join("")}</div>
    ${sum !== 100 ? `<p class="field-err" role="alert">The shares add to ${sum}%: make them 100% and the homes follow.</p>` : ""}`;
  const allowance = A.factor || mix.allowance || null;
  const size = `<label class="arch-field arch-size" for="arch-factor"><span class="arch-label">Home sizes, over BC Housing's minimums (%)</span>
      <input type="number" id="arch-factor" min="0" max="50" step="5" inputmode="numeric" value="${allowance ? Math.round((allowance - 1) * 100) : ""}">
      <span class="arch-note">0 is the minimum net area; the tool starts at ${mix.allowance && !A.factor ? Math.round((mix.allowance - 1) * 100) : 10}%.</span></label>`;
  const units = state.run && !A.touched ? (state.option || {}).units : S ? (S.option || {}).units : null;
  const n = homesOf(units);
  const byType = units ? Object.entries(units).filter(([, v]) => Number(v) > 0).map(([k, v]) => `${v} ${HOME_WORD[k] || k.replace(/_/g, " ")}`).join(", ") : "";
  const off = S && S.building_type_suggested;
  const typeNow = A.d.btype || (A.autoType && A.autoType.key === A.dKey && A.autoType.value) || (S && S.option && S.option.building_type) || (off && off.value) || "";
  const types = (ANSWERS.building_type || {}).options || [];
  const typeWord = v => String((types.find(([k]) => k === v) || [, v || "an apartment building"])[1]).split(":")[0];
  const type = `<div class="arch-field arch-type"><label for="arch-btype">Laid out as</label>
      <select id="arch-btype">${types.filter(([k]) => k).map(([k, w]) => `<option value="${h(k)}"${typeNow === k ? " selected" : ""}>${h(String(w).split(":")[0])}</option>`).join("")}</select>
      <span class="arch-note">${A.d.btype ? `Yours. <button type="button" class="linkish" id="arch-btype-reset">Back to what the figures suggest</button>` : off && off.why ? `From the figures: ${h(String(off.why).split(": ").slice(1).join(": ") || off.why)}.` : `From the figures: ${h(typeWord(typeNow).toLowerCase())}.`}</span></div>`;
  const result = units
    ? `<p class="arch-homes"><b>${n} home${n === 1 ? "" : "s"}</b>${byType ? `: ${h(byType)}` : ""}.${n === 0 ? " <span class=\"warn-text\">The floor area holds none at these sizes.</span>" : ""}</p>`
    : `<p class="help" role="status">${A.sErr ? h(A.sErr) : "Deriving the homes the floor area holds…"}</p>`;
  return `<h3 class="pl-sub" id="arch-homes-h">Homes and sizes</h3>${seg}${grid}${size}
    <div class="arch-live${A.sBusy ? " busy" : ""}" aria-live="polite">${result}${A.sErr && units ? `<p class="field-err" role="alert">${h(A.sErr)}</p>` : ""}</div>${type}`;
}

function buildingSum() {
  const D = A.D;
  if (!siteNow()) return "Storeys, floor to floor, the homes";
  if (isR11(D)) return A.dBusy && !D.storeys ? "Reading the limits…" : r11Sum(D);
  if (!D || !D.storeys) return A.dBusy ? "Reading the limits…" : "Storeys, floor to floor, the homes";
  const n = laneway() ? 1 : A.S ? homesOf((A.S.option || {}).units) : 0;
  return [`${D.storeys} ${D.storeys === 1 ? "storey" : "storeys"}`, m(D.height_m), `${fmtNum(D.gfa_m2)} m²`, n ? `${n} ${n === 1 ? "home" : "homes"}` : ""].filter(Boolean).join(" · ");
}

/* 04, the developer's money (archMoney): the figures the money is read with, by the tenure chosen at 02. Homes sold read
   a sale price; a market rental its rents and running costs; social housing, with no public funding, the land, the cost
   and the equity, with no grant counted. Labels as the Option schedule's (fields.js); each says what a blank means. */
const MONEY_FIELDS = {
  "finance.land_cost_cad": ["Land ($)", "The price agreed, or the assessed value. Blank leaves the money unsure.", "land"],
  "finance.hard_cost_per_m2_cad": ["Building cost ($ a m²)", "A cost consultant's rate. Blank: the tool's wood-frame base, a placeholder.", "to build", "a m²"],
  "finance.sale_price_per_m2_cad": ["Sale price ($ a m² of the homes)", "What homes like these sell for nearby, a m² of their own floor. Blank: no sale is assumed.", "selling at", "a m²"],
  "finance.equity_cad": ["Equity ($)", "Cash you bring. Blank: none.", "equity"],
  "operations.rent_market_monthly_cad": ["Market rent ($ a home a month)", "Blank: the CMHC survey's average.", "rent", "a month"],
  "operations.operating_cost_per_unit_year_cad": ["Operating cost ($ a home a year)", "Blank: the placeholder in the assumptions.", "running", "a year"],
  "operations.vacancy_rate": ["Vacancy and bad debt (%)", "Blank: the CMHC market rate, 3.7%.", "vacancy"],
};
const MONEY_ALL = Object.keys(MONEY_FIELDS);
const MONEY_KEYS = {
  sale: ["finance.land_cost_cad", "finance.hard_cost_per_m2_cad", "finance.sale_price_per_m2_cad"],
  rental: ["finance.land_cost_cad", "finance.hard_cost_per_m2_cad", "finance.equity_cad", "operations.rent_market_monthly_cad", "operations.operating_cost_per_unit_year_cad", "operations.vacancy_rate"],
  social: ["finance.land_cost_cad", "finance.hard_cost_per_m2_cad", "finance.equity_cad"],
  // the homeowner's (8 Dec 2026; 5 Dec, Kai: "building cost only"): the rate alone; the land is theirs already
  cost: ["finance.hard_cost_per_m2_cad"],
};
const MONEY_LEAD = {
  sale: "The homes are sold: the memo sets their sales against what it costs to build them, the land included.",
  rental: "A market rental: every home at the market rent, the debt the rent can carry, and the gap equity must close.",
  social: "Social housing, read with no public funding: what it costs, what the rents carry, and no grant counted.",
  cost: "The summary gives a rough building cost: the floor area at a rate a m², with fees, permits and a contingency. It leaves out the land, and it is not a quote.",
};
// a field's note where a view says it in its own words (the homeowner's: a builder, not a cost consultant)
const MONEY_NOTE = {
  cost: { "finance.hard_cost_per_m2_cad": "A builder's or a quantity surveyor's rate, if you have one. Blank: a catalogue rate for small wood-frame buildings, a placeholder." },
};
const moneyView = () => moneyViewFor(roleProfile(), { tenure: (A.D && A.D.tenure) || tenureNow(), public_funding: false }) || "social";

function moneyBody() {
  const view = moneyView();
  const field = k => {
    const [label, note0] = MONEY_FIELDS[k], id = `arch-m-${k.split(".")[1]}`;
    const note = (MONEY_NOTE[view] || {})[k] || note0;
    return `<label class="arch-field" for="${id}"><span class="arch-label">${h(label)}</span>
      <input type="number" id="${id}" data-money="${h(k)}" min="0" step="any" inputmode="decimal" value="${h(A.money[k] ?? "")}" placeholder="blank" aria-describedby="${id}-n">
      <span class="arch-note" id="${id}-n">${h(note)}</span></label>`;
  };
  return `<p class="help">${h(MONEY_LEAD[view])}</p>${MONEY_KEYS[view].map(field).join("")}
    <p class="help">${view === "cost" ? "You can leave it blank: the summary says which rate it used. A builder or a quantity surveyor prices the real thing." : "Only you know these. Leave any blank and the memo says what it counts in its place."}</p>`;
}

function moneySum() {
  const view = moneyView();
  if (!siteNow()) return view === "cost" ? "A builder's rate, if you have one" : "Land, cost, and a sale price or the rents";
  const said = MONEY_KEYS[view].filter(k => A.money[k] != null);
  if (!said.length) return view === "cost" ? "A catalogue rate, a placeholder" : view === "sale" ? "Land, cost and a sale price: all blank" : "Land, cost and rents: all blank";
  const words = said.map(k => { const [, , word, per] = MONEY_FIELDS[k], v = A.money[k]; return k.endsWith("vacancy_rate") ? `${word} ${fmtNum(v)}%` : `${word} $${fmtNum(v)}${per ? ` ${per}` : ""}`; }).join(" · ");
  return words.charAt(0).toUpperCase() + words.slice(1);
}

// ---- the sheet

// the homeowner's in plain words (8 Dec 2026, archHome): their lot, what its zoning allows, their building, a rough cost
// a laneway house behind the house kept is sized at 03 where the district's rules hold its clauses (ffm/laneway.py)
const laneway = () => !!(A.D && A.D.laneway);
const STEP_TITLE = () => archHome()
  ? [guide.lookup ? "Is this your lot?" : siteNow() && !guide.changing ? "Your lot" : "Where is your lot?", "What your zoning allows", laneway() ? "Your laneway house" : "Your building and its homes", "A rough cost"]
  : [guide.lookup ? "Is this the parcel?" : siteNow() && !guide.changing ? "The site" : "Where is the site?", "Zoning and setbacks",
    archCoop() ? "The building and its households" : "The building and its homes", archCoop() ? coopTitle() : "The money"];
const stepList = () => (archMoney() || archCoop() ? [1, 2, 3, 4] : [1, 2, 3]);

/* The cohousing planner (archCoop): the option the sheet would write, for the households at 03 (coop-sheet.js); after a
   run, the memo's own until a figure changes. Nothing is written. */
const previewOption = () => (state.run && !A.touched && state.option ? state.option : coopPreview(A.S && A.S.option, A.D && A.D.option));

/* An answer at 04: after a run it goes into the option at once and the memo is out of date; the sheet is drawn again
   once the keyboard has moved on. */
function coopChanged(what) {
  if (state.run && state.option) {
    coopWrite(state.option); state.optionDirty = true;
    const form = $("#option-form"); if (form) renderForm(form, OPTION_FIELDS, state.option, onOptionChange);
    markStale(what);
  }
  setTimeout(redraw, 0);
}

function stepHtml(n, fresh) {
  const site = siteNow();
  const open = A.step === n;
  const done = n === 1 ? !!site && !guide.changing && !guide.lookup : n < A.seen && !!site;
  const enabled = n === 1 || !!site;
  const sum = [siteSum, lotSum, buildingSum, archCoop() ? coopSum : moneySum][n - 1]();
  const body = !open ? "" : n === 1 ? siteBody() : n === 2 ? lotBody() : n === 3 ? `${buildingBody()}${archCoop() ? (A.D && A.D.storeys ? coopHouseholdsHtml(previewOption(), redraw) : "") : homesBody()}` : archCoop() ? coopBody() : moneyBody();
  return `<li class="arch-step${open ? " open" : ""}${done ? " done" : ""}">
      <h2><button type="button" class="arch-step-h" id="arch-step-${n}" data-step="${n}" aria-expanded="${open}"${open ? ` aria-controls="arch-body-${n}"` : ""}${enabled ? "" : " disabled"}>
        <span class="arch-n">${done && !open ? `${CHECK}<span class="sr-only">done:</span>` : open ? `${n}<span class="sr-only">, the step you are on:</span>` : n}</span>
        <span class="arch-t">${h(STEP_TITLE()[n - 1])}</span>
        <span class="arch-s">${h(sum)}</span>
      </button></h2>
      ${open ? `<div class="arch-step-body${fresh ? " fresh" : ""}" id="arch-body-${n}">${body}</div>` : ""}
    </li>`;
}

function footHtml() {
  const site = siteNow(), lk = guide.lookup && guide.lookup.site;
  const back = n => `<button type="button" class="btn btn-quiet" data-go="${n}">Back</button>`;
  if (A.step === 1) {
    if (lk) {
      const info = lk.lookup || {};
      const picked = String(info.geocoded_as || "").includes("chosen on the map");
      const lot = archHome() ? "lot" : "site";
      const main = info.refused ? "" : `<button type="button" class="btn btn-primary" id="guide-use-site"${info.outside_vancouver ? " disabled" : ""}>${info.civic_mismatch ? `Yes, ${h(shortName(lk))} is the ${lot}` : `Use this ${lot}`}</button>`;
      return `<button type="button" class="btn btn-quiet" id="arch-again">${picked ? (lk.assembly ? "Change the lots" : "Choose another lot") : "Look up another"}</button>${main}`;
    }
    if (site && !guide.changing) return `<button type="button" class="btn btn-quiet" id="arch-change">${archHome() ? "Change the lot" : "Change the site"}</button><button type="button" class="btn btn-primary" data-go="2">Continue</button>`;
    if (site && guide.changing) return `<button type="button" class="btn btn-quiet" id="arch-keep">Keep ${h(shortName(site))}</button>`;
    return "";
  }
  if (A.step === 2) return `${back(1)}<button type="button" class="btn btn-primary" data-go="3">Continue to ${archHome() ? "your building" : "the building"}</button>`;
  if (A.step === 3 && archHome()) return `${back(2)}<button type="button" class="btn btn-primary" data-go="4">Continue to the cost</button>`;
  if (A.step === 3 && archMoney()) return `${back(2)}<button type="button" class="btn btn-primary" data-go="4">Continue to the money</button>`;
  if (A.step === 3 && archCoop()) return `${back(2)}<button type="button" class="btn btn-primary" data-go="4">Continue to funding and cost</button>`;
  const ok = !!(A.D && A.D.storeys) && !A.dBusy && !state.running;
  return `${back(A.step - 1)}<button type="button" class="btn btn-primary" id="arch-run"${ok ? "" : " disabled"}>${state.running ? "Running…" : "Run the rules"}</button>`;
}

function sheetHtml(first, fresh) {
  const site = siteNow();
  const foot = footHtml();
  return `<aside class="pl-sheet arch-sheet${first ? " fresh" : ""}" id="arch-sheet" aria-labelledby="arch-h">
      <header class="pl-sheet-head"><h1 id="arch-h">${h(site && !guide.changing ? shortName(site) : archHome() ? "A first read of your lot" : "A first read of a site")}</h1><button type="button" class="btn btn-quiet btn-small" id="arch-hide">Hide</button></header>
      <div class="pl-sheet-body">
        <ol class="arch-steps">${stepList().map(n => stepHtml(n, fresh)).join("")}</ol>
        <p class="pl-fine arch-then">${archHome() ? "Then a summary in plain words." : "Then the memo."} <button type="button" class="linkish" data-every>See every input</button></p>
      </div>
      ${foot ? `<footer class="arch-foot">${foot}</footer>` : ""}
    </aside>`;
}

function chromeHtml() {
  const has = !!(A.D && A.D.massing);
  const views = [["map", "Map"], ["plan", "Plan"], ["section", "Section"]];
  const busy = guide.busy.lookup ? "Reading the parcel…" : guide.busy.read ? "Reading the limits…" : A.dBusy ? "Reading the building…" : A.sBusy ? "Deriving the homes…" : "";
  // the buildings on the lot now, which the section draws (9 Dec 2026): kept, or there now and taken down
  const now = A.view === "section" && has ? lotBuildings(A.D.massing, siteContext(state.site, A.D.massing)) : [];
  const keys = A.view === "map"
    ? `<span class="pl-key"><i class="k-chosen"></i>the site</span><span class="pl-key"><i></i>the City's lots</span>`
    : `<span class="pl-key"><i class="k-chosen"></i>the building asked</span><span class="pl-key"><i class="k-env"></i>setback envelope</span>${A.view === "section" && has && outrightLimit(A.D.massing) ? `<span class="pl-key"><i class="k-limit"></i>outright height limit</span>` : ""}`
      + (now.some(x => x.kept) ? `<span class="pl-key"><i class="k-kept"></i>kept</span>` : "")
      + (now.some(x => !x.kept) ? `<span class="pl-key"><i class="k-now"></i>there now</span>` : "");
  return `<div class="pl-bar arch-bar">
      ${A.hidden ? `<button type="button" class="btn btn-small" id="arch-show">Show the steps</button>` : ""}
      <div class="seg pl-mode" role="group" aria-label="The drawing">${views.map(([k, w]) => `<button type="button" class="segbtn" id="arch-view-${k}" data-view="${k}" aria-pressed="${A.view === k}"${k !== "map" && !has ? ' disabled title="Once the site is read"' : ""}>${w}</button>`).join("")}</div>
      ${A.view !== "map" && has ? `<div class="seg pl-zoom" role="group" aria-label="Zoom the drawing" title="Zoom with the wheel, drag to move, double-click to fit">
        <button type="button" class="segbtn" id="arch-zoom-out" data-zoom="out" aria-label="Zoom out">−</button><button type="button" class="segbtn pl-zoom-fit" id="arch-zoom-fit" data-zoom="fit" aria-label="Fit the drawing to the page">100%</button><button type="button" class="segbtn" id="arch-zoom-in" data-zoom="in" aria-label="Zoom in">+</button>
      </div>` : ""}
    </div>
    <p class="pl-caption arch-caption"><span class="pl-keys">${keys}</span>${busy ? `<span role="status">${busy}</span>` : A.view !== "map" && has ? `<span>Drawn from the rules, not a design.</span>` : ""}</p>`;
}

/* The drawing under the sheet: the building asked in plan or in section, on paper, at the size the page leaves. */
function drawPaper() {
  const box = $("#arch-paper");
  if (!box || A.view === "map") return;
  const mass = A.D && A.D.massing;
  if (!mass) { box.dataset.bleed = ""; box.innerHTML = `<p class="arch-paper-note">The drawing follows once the site is read.</p>`; return; }
  const word = A.view === "plan" ? "Plan" : "Section A–A through the lot";
  box.innerHTML = `<figure class="figure arch-fig${A.dBusy ? " busy" : ""}"><div class="${A.view === "plan" ? "fig-body" : "fig-section"}" id="arch-fig" role="img" aria-label="${word}: the building asked, ${h(buildingSum())}"></div>
      ${(mass.warnings || []).map(w => `<p class="note">${h(String(w).replace(/(\d) x (\d)/g, "$1 × $2"))}</p>`).join("")}</figure>`;
  const ctx = siteContext(state.site, mass);
  // the plan's surroundings run past its frame to the page's edges, where the context is the real one (app.css)
  box.dataset.bleed = A.view === "plan" && ctx.osm ? "1" : "";
  fitLabels($("#arch-fig", box), fs => (A.view === "plan" ? figPlan(mass, ctx, fs) : figSection(mass, fs, ctx)));
  // zoom and pan, kept a view across redraws (8 Dec 2026, Kai: "Allow us to zoom in and out")
  zoomApply($("#arch-fig svg", box), zoomNow());
  wireZoom(box, zoomNow, syncZoom);
  syncZoom();
}

const freshZoom = () => ({ plan: { k: 1, x: 0, y: 0 }, section: { k: 1, x: 0, y: 0 } });
const zoomNow = () => (A.view === "map" ? null : (A.zoom || (A.zoom = freshZoom()))[A.view]);

/* The zoom's buttons say the zoom in force; the paper stops scrolling while the drawing is zoomed (a pan moves it). */
function syncZoom() {
  const z = zoomNow(), box = $("#arch-paper");
  const on = !!z && (z.k !== 1 || !!z.x || !!z.y);
  if (box) box.classList.toggle("is-zoomed", on);
  const fit = $("#arch-zoom-fit");
  if (fit && z) { fit.textContent = `${Math.round(z.k * 100)}%`; fit.disabled = !on; }
  const out = $("#arch-zoom-out"), inn = $("#arch-zoom-in");
  if (out && z) out.disabled = z.k <= ZOOM_MIN + 1e-3;
  if (inn && z) inn.disabled = z.k >= ZOOM_MAX - 1e-3;
}

function zoomStep(how) {
  const z = zoomNow(), svg = $("#arch-fig svg");
  if (!z || !svg) return;
  if (how === "fit") { Object.assign(z, { k: 1, x: 0, y: 0 }); zoomApply(svg, z); }
  else zoomBy(svg, z, how === "in" ? 1.25 : 0.8);
  syncZoom();
}

/* The site, or the parcel found, outlined on the map, and the map brought to it clear of the sheet. */
function showSite() {
  const box = $("#stage-pick"), map = box && box._map, Lf = window.L;
  if (!map || !Lf) return;
  const s = (guide.lookup && guide.lookup.site) || (!guide.changing && siteNow()) || null;
  let ring = s && s.parcel && s.parcel.polygon_lonlat;
  if (ring && ring[0] && Array.isArray(ring[0][0])) ring = ring[0];
  const c = s && ((s.lookup || {}).center || (s.osm || {}).center);
  const sig = s ? `${s.address}|${ring ? ring.length : 0}|${ring ? ring[0] : c ? `${c.lat},${c.lon}` : ""}` : "";
  if (sig === A.mapSig) return;
  A.mapSig = sig;
  if (box._archSite) { map.removeLayer(box._archSite); box._archSite = null; }
  if (!s) return;
  let layer = null, bounds = null;
  if (ring && ring.length > 2) { layer = Lf.polygon(ring.map(p => [p[1], p[0]]), { className: "arch-site-lot", interactive: false }); bounds = layer.getBounds(); }
  else if (c && Number.isFinite(Number(c.lat))) { layer = Lf.circleMarker([c.lat, c.lon], { radius: 8, className: "arch-site-lot", interactive: false }); bounds = Lf.latLng(c.lat, c.lon).toBounds(80); }
  if (!layer) return;
  box._archSite = layer.addTo(map);
  const wide = innerWidth > 760 && !A.hidden;
  map.fitBounds(bounds, { paddingTopLeft: wide ? [470, 90] : [24, 90], paddingBottomRight: wide ? [70, 80] : [24, Math.round(innerHeight * 0.5)], maxZoom: 19, animate: !reducedMotion(), duration: 0.7 });
}

/* The focused control is found again after a drawing, by its id or by the question it answers. */
function keyOf(el, root) {
  if (!el || !root || !root.contains(el)) return null;
  if (el.id) return `#${CSS.escape(el.id)}`;
  const d = el.dataset || {};
  if (d.answer) return d.value !== undefined ? `[data-answer="${d.answer}"][data-value="${d.value}"]` : `[data-answer="${d.answer}"]`;
  if (d.go) return `[data-go="${d.go}"]`;
  // any other control by its tag and every data attribute it carries: Homes only / Mixed use, the tenure, a yard
  // (9 Dec 2026, Kai: "fix the focus dropping after pressing Mixed use"; the sheet is drawn again, and again once the
  // building is read, and the button pressed had no key to be found by)
  const keys = Object.keys(d);
  if (keys.length) return el.tagName.toLowerCase() + keys.map(k => `[data-${k.replace(/[A-Z]/g, c => `-${c.toLowerCase()}`)}="${CSS.escape(d[k])}"]`).join("");
  return null;
}

function paint() {
  const root = $("#arch");
  if (!root) return;
  const slot = $("#arch-sheet-slot", root);
  const act = document.activeElement;
  const inUnder = A.under && A.under.contains(act) ? act : null;
  const key = inUnder ? null : keyOf(act, root);
  const body0 = $(".pl-sheet-body", slot);
  const scroll = body0 ? body0.scrollTop : 0;
  const fresh = A.drawn !== A.step;
  const first = !$("#arch-sheet", slot) && !A.drawn;
  // the plan comes forward by itself the first time the building is read, once the step is past the map; after that
  // the drawing is whichever the architect chose
  if (A.autoView && A.step > 1 && A.view === "map" && A.D && A.D.massing) { A.view = A.step === 2 ? "plan" : "section"; A.autoView = false; }
  // with no building to draw (the yards leave no plate, or the rules hold no limit) the page goes back to the map, and
  // the plan comes forward again by itself once there is one: never a blank sheet of paper
  if (A.view !== "map" && A.D && !A.D.massing && !A.dBusy) { A.view = "map"; A.autoView = true; }
  root.dataset.step = String(A.step);
  root.dataset.view = A.view;
  root.dataset.mode = A.view === "map" ? "plan" : "axo";      // the planner's own switch between its map and its paper
  root.classList.toggle("sheet-open", !A.hidden);
  $("#arch-chrome", root).innerHTML = chromeHtml();
  slot.innerHTML = A.hidden ? "" : sheetHtml(first, fresh);
  foldHelp($(".pl-sheet-body", slot));
  const u = $("#arch-under-slot", slot);
  if (u) { u.replaceWith(A.under); pickRefresh(); }
  wire(root);
  const body = $(".pl-sheet-body", slot);
  if (body) body.scrollTop = fresh ? 0 : scroll;
  if (inUnder && inUnder.isConnected) inUnder.focus({ preventScroll: true });
  else if (key) { const again = $(key, root); if (again && !again.disabled) again.focus({ preventScroll: true }); }
  A.drawn = A.step;
  drawPaper();
  showSite();
}

const HOME_SAYS = [
  "Your lot: type your address, or press your lot on the map.",
  "What your zoning allows: whether the homes are owned or rented, the setbacks from your lot lines, and what you want to do with the house. Not sure is a fine answer.",
  "Your building: the storeys, or the form your lot takes, and the homes in it. The floor area follows from the zoning; then a rough cost.",
  "A rough cost: a builder's rate, if you have one, or leave it blank. Then run the rules.",
];

function goStep(n, say = true) {
  if (n > 1 && !siteNow()) return;
  A.step = n; A.seen = Math.max(A.seen, n);
  guide.changing = false;
  if (n === 1) A.view = "map";
  else if (A.D && A.D.massing) A.view = n === 2 ? "plan" : "section";
  ensure();
  paint();
  const head = $(`#arch-step-${n}`);
  if (head) head.focus({ preventScroll: true });
  // the homeowner's in plain words (8 Dec 2026, archHome)
  if (say && archHome()) { setStatus(HOME_SAYS[n - 1], "info"); return; }
  if (say) setStatus(n === 1 ? "The site: an address, or a lot pressed on the map." : n === 2 ? "Zoning and setbacks: the zoning proposed, the tenure, and the setbacks that zoning asks. What the site told is shown; answer the rest, or say you are not sure."
    : n === 4 && archCoop() && isStrata() ? "Funding and cost: a strata's homes are its households' own, so no co-op program is read; the land, the building's cost and a household's month. Leave any of them blank, then run the rules."
    : n === 4 && archCoop() ? "Co-op funding and cost: the programs that fund a co-op's homes, what Build Canada Homes looks for, the land and the cost. Answer what you know, then run the rules."
    : n === 4 ? "The money: the land, the building's cost, and a sale price or the rents. Leave any of them blank, then run the rules."
    : archCoop() ? "The building: storeys and floor to floor; then the households and the spaces they share. Then the co-op funding."
    : `The building: storeys and floor to floor. The height, the floor area and the homes follow from the limits; then ${archMoney() ? "the money" : "run the rules"}.`, "info");
}

/* A typed figure: what was asked changes, and the engine reads the building again. */
function setAsked(fn) {
  fn();
  A.touched = true;
  ensure();
  redraw();
}

function wireGroups(el) {
  const on = (sel, fn) => { const b = $(sel, el); if (b) b.addEventListener("click", fn); };
  // 02
  const tested = $("#arch-tested", el);
  if (tested) tested.addEventListener("change", () => { guideTestDistrict(tested.value); A.touched = true; ensure(); redraw(); });
  $$("[data-tenure]", el).forEach(b => b.addEventListener("click", () => setAsked(() => {
    const t = b.dataset.tenure;
    guide.limitsTenure = t;
    // the homes are derived for whoever they are read for (suggest.reading_as): a non-profit's social housing, or an owner's
    const ras = { ...((state.site || {}).reading_as || {}), tenure: t };
    if (t === "social_housing") { delete ras.proponent_type; delete ras.public_funding; } else { ras.proponent_type = ras.proponent_type || "private"; ras.public_funding = false; }
    if (state.site) { state.site.reading_as = ras; state.siteDirty = true; guide.readStale = true; }
  })));
  // homes only, or mixed use: the building is read again with shops at grade, and the homes on what is left
  // (the button keeps focus through each redraw by its data attribute: `keyOf`)
  $$("[data-mixed]", el).forEach(b => b.addEventListener("click", () => setAsked(() => { A.d.mixed = b.dataset.mixed === "1"; })));
  $$("[data-yard]", el).forEach(i => i.addEventListener("change", () => setAsked(() => {
    const v = num(i.value);
    if (v == null || v < 0) delete A.d.sb[i.dataset.yard]; else A.d.sb[i.dataset.yard] = v;
  })));
  on("#arch-yards-reset", () => setAsked(() => { A.d.sb = {}; }));
  // the group's legal form: words and open items only, so nothing is read again; after a run the memo goes stale
  const lf = $("#arch-legal-form", el);
  if (lf) lf.addEventListener("change", () => {
    setCoopForm(lf.value);
    A.touched = true;
    if (state.run && state.option) { coopWrite(state.option); state.optionDirty = true; markStale("how the group holds it"); }
    redraw();
    const again = $("#arch-legal-form"); if (again) again.focus();
  });
  $$("[data-ask]", el).forEach(b => b.addEventListener("click", () => {
    A.asking = { ...(A.asking || {}), [b.dataset.ask]: true };
    if (b.dataset.ask === "in_transit_oriented_area") A.asking.toa_tier = true;
    redraw();
    const q = $(`[data-answer="${b.dataset.ask}"]`); if (q) q.focus();
  }));
  // the other street as the front, where the setbacks leave none (answered as "Which street is the front?" is)
  $$(".arch-front-alt", el).forEach(box => {
    wireAsk(box);
    box.addEventListener("click", () => { if (state.run) setTimeout(() => { A.touched = true; ensure(); drawRail(); }, 0); });
  });
  const lim = $(".arch-limits", el);
  if (lim) lim.addEventListener("toggle", () => { guide.limitsOpen = lim.open; });
  const qs = $(".arch-qs", el);
  if (qs) {
    wireAsk(qs);
    // after a run nothing else draws the column again when a question is answered
    const later = () => { if (state.run) setTimeout(() => { A.touched = true; ensure(); drawRail(); }, 0); };
    qs.addEventListener("click", e => { if (e.target.closest("button")) later(); });
    qs.addEventListener("change", later);
  }
  // 03
  wireR11(el, A.d.r11 || {}, fn => setAsked(() => { A.d.r11 = A.d.r11 || {}; fn(A.d.r11); }));
  // a laneway house among the R1-1 forms, and back (not the homeowner's: their step 1 answer says it)
  $$("[data-lane-pick]", el).forEach(b => b.addEventListener("click", () => setAsked(() => pickLane(b.dataset.lanePick === "1"))));
  const st = $("#arch-storeys", el);
  if (st) st.addEventListener("change", () => setAsked(() => { const v = num(st.value); A.d.storeys = v != null && v >= 1 ? Math.round(v) : null; }));
  const ff = $("#arch-f2f", el);
  if (ff) ff.addEventListener("change", () => setAsked(() => { const v = num(ff.value); A.d.f2f = v != null && v > 0 ? v : null; A.d.ctype = null; }));
  $$("[data-ctype]", el).forEach(b => b.addEventListener("click", () => setAsked(() => {
    const t = CONSTRUCTION_TYPES.find(([k]) => k === b.dataset.ctype);
    if (t) { A.d.ctype = t[0]; A.d.f2f = t[3]; }
  })));
  // below grade: what is asked changes and the next run lays it out; the limits are not read again for it
  const bl = $("#arch-basement", el);
  if (bl) bl.addEventListener("change", () => {
    const v = num(bl.value);
    A.d.below = { ...(A.d.below || {}), levels: v != null && v >= 1 ? Math.min(4, Math.round(v)) : 0 };
    A.touched = true; redraw();
    const again = $("#arch-basement"); if (again) again.focus();
  });
  const bs = $("#arch-stalls", el);
  if (bs) bs.addEventListener("change", () => {
    const v = num(bs.value);
    A.d.below = { ...(A.d.below || {}), stalls: v != null && v >= 0 ? Math.round(v) : null };
    A.touched = true; redraw();
  });
  $$("[data-below]", el).forEach(b => b.addEventListener("click", () => {
    const k = b.dataset.below, cur = A.d.below || {};
    A.d.below = { ...cur, [k]: cur[k] === false };
    A.touched = true; redraw();
    const again = $(`[data-below="${k}"]`); if (again) again.focus();
  }));
  // a laneway house's rooms and parking: nothing for the engine to read again; after a run they go into the option at
  // once and the memo is out of date
  $$("[data-lane]", el).forEach(b => b.addEventListener("click", () => {
    const k = b.dataset.lane, v = b.dataset.v, L = { ...laneSpaces() };
    L[k] = v === "toggle" ? !L[k] : k === "bathrooms" ? Number(v) : v;
    A.lane = L; A.touched = true;
    if (state.run && state.option) { writeLane(state.option); state.optionDirty = true; markStale("the laneway house's rooms"); }
    redraw();
    const again = $(`[data-lane="${k}"][data-v="${v}"]`); if (again) again.focus();
  }));
  on("#arch-less", () => { A.less = true; redraw(); const i = $("#arch-gfa"); if (i) i.focus(); });
  on("#arch-most", () => setAsked(() => { A.less = false; A.d.gfa = null; }));
  const g = $("#arch-gfa", el);
  if (g) g.addEventListener("change", () => setAsked(() => { const v = num(g.value); A.d.gfa = v != null && v > 0 ? Math.round(v) : null; }));
  $$("[data-preset]", el).forEach(b => b.addEventListener("click", () => setAsked(() => {
    const k = b.dataset.preset, p = (((A.S || {}).mix || {}).presets || {})[k];
    if (k === "mine") return;
    A.preset = k;
    A.shares = k === "starting" || !p ? null : { ...p.shares };
  })));
  $$("[data-share]", el).forEach(i => i.addEventListener("change", () => {
    const shares = {};
    for (const x of $$("[data-share]", el)) { const v = num(x.value); shares[x.dataset.share] = v != null && v >= 0 ? v / 100 : 0; }
    const sum = Math.round(MIX_KEYS.reduce((t, k) => t + (shares[k] || 0), 0) * 100);
    A.preset = "mine"; A.shares = shares; A.touched = true;
    // shares that do not add to 100% are kept on screen and said, and no homes are asked for them
    if (sum === 100) ensure(); else A.sKey = JSON.stringify([A.dKey, homesAsk()]);
    redraw();
  }));
  const fac = $("#arch-factor", el);
  if (fac) fac.addEventListener("change", () => setAsked(() => { const v = num(fac.value); A.factor = v != null && v >= 0 && v <= 50 ? 1 + v / 100 : null; }));
  const bt = $("#arch-btype", el);
  if (bt) bt.addEventListener("change", () => setAsked(() => { A.d.btype = bt.value || null; }));
  on("#arch-btype-reset", () => setAsked(() => { A.d.btype = null; }));
  // 04, the developer's money: nothing for the engine to read again, so a figure goes into the option at once after a
  // run (the memo is then out of date), and into the option the sheet writes before one
  $$("[data-money]", el).forEach(i => i.addEventListener("change", () => {
    const k = i.dataset.money, v = num(i.value);
    if (v == null || v < 0) delete A.money[k]; else A.money[k] = v;
    if (state.run && state.option) {
      setPath(state.option, k, A.money[k] ?? null); state.optionDirty = true;
      const form = $("#option-form"); if (form) renderForm(form, OPTION_FIELDS, state.option, onOptionChange);
      markStale(archHome() ? "the cost" : "the money");
    }
    // drawn again once the keyboard has moved on (a Tab out of the field fires this first), so the field it moved to
    // is found again by its id and keeps the focus
    setTimeout(redraw, 0);
  }));
  // 03 and 04, the cohousing planner's households and co-op funding (coop-sheet.js)
  if (archCoop()) wireCoop(el, { changed: coopChanged, renderAgain: redraw });
  $$("[data-every]", el).forEach(b => b.addEventListener("click", () => everyInput(true)));
  $$("[data-open-run]", el).forEach(b => b.addEventListener("click", () => openRun(b.dataset.openRun).catch(e => toast(e.message, true))));
}

function wire(root) {
  const on = (sel, fn) => { const b = $(sel, root); if (b) b.addEventListener("click", fn); };
  $$("[data-view]", root).forEach(b => b.addEventListener("click", () => { A.view = b.dataset.view; A.autoView = false; paint(); if (A.view === "map") { const box = $("#stage-pick"); if (box && box._map) setTimeout(() => box._map.invalidateSize(), 0); } }));
  $$("[data-zoom]", root).forEach(b => b.addEventListener("click", () => zoomStep(b.dataset.zoom)));
  on("#arch-hide", () => { A.hidden = true; paint(); const s = $("#arch-show"); if (s) s.focus(); });
  on("#arch-show", () => { A.hidden = false; paint(); const s = $(`#arch-step-${A.step}`); if (s) s.focus(); });
  $$(".arch-step-h", root).forEach(b => b.addEventListener("click", () => { const n = Number(b.dataset.step); if (n !== A.step) goStep(n); }));
  $$("[data-go]", root).forEach(b => b.addEventListener("click", () => goStep(Number(b.dataset.go))));
  // 01
  const addr = $("#guide-address", root);
  if (addr) {
    addr.addEventListener("input", () => { guide.address = addr.value; });
    addr.addEventListener("keydown", e => { if (e.key === "Enter") { e.preventDefault(); guideLookup(); } });
  }
  on("#guide-lookup", guideLookup);
  on("#guide-use-site", guideUseSite);
  on("#arch-again", () => { guide.lookup = null; setStatus("The site: an address, or a lot pressed on the map.", "info"); paint(); const a = $("#stage-pick-read") || $("#guide-address"); if (a) a.focus(); });
  on("#arch-change", () => { guide.changing = true; guide.lookup = null; paint(); const a = $("#guide-address"); if (a) { a.focus(); a.select(); } });
  on("#arch-keep", () => { guide.changing = false; guide.lookup = null; paint(); });
  on("#arch-demo", () => loadDemo().catch(e => toast(e.message, true)));
  const saved = $("#guide-saved-site", root);
  if (saved) saved.addEventListener("change", () => useSavedSite(saved.value));
  on("#arch-run", architectRun);
  const sheet = $("#arch-sheet", root);
  if (sheet) wireGroups(sheet);
}

/* Takes the memo pane for the architect's drawing and its sheet; route-stage.js `renderStage` calls it for an
   architect with no memo on screen, every time the guide is drawn. */
export function renderArchitect() {
  const memo = $("#memo");
  if (!memo) return;
  if (!A.under) { A.under = document.createElement("div"); A.under.className = "pick-under"; A.under.id = "stage-pick-under"; }
  const site = siteNow();
  if (site !== A.siteRef) {
    // another site (or none): the building asked of the last one does not follow
    resetDesign();
    A.siteRef = site;
    inferFromSite(site);
    A.step = site ? 2 : 1; A.seen = A.step; A.view = "map"; A.autoView = true;
    A.zoom = freshZoom();
    guide.limitsTenure = null;
  }
  if (!site) A.step = 1;
  // a developer's fourth step does not stand in the architect's three (a change of role with the money open)
  A.step = Math.min(A.step, stepList().length);
  // a parcel just found is checked at the first step, on the map (once: using it moves on while the lookup still stands)
  if (guide.lookup && guide.lookup !== A.lookupFor) { A.step = 1; A.view = "map"; }
  A.lookupFor = guide.lookup || null;
  if (!$("#arch", memo)) {
    placeRunTools(false);
    memo.className = "memo planner-host arch-host";
    memo.innerHTML = `<section class="planner arch" id="arch" aria-label="The drawing: the site, then the building the limits allow">
        <div class="stage-map stage-pick pl-map arch-map" id="stage-pick" role="region" aria-label="A map of Vancouver to find the site on: zoom in to a block, then press a lot, or each of the lots that make up the site. The lots nearest the middle of the map are also buttons in the first step."></div>
        <div class="pl-axo-box arch-paper" id="arch-paper"></div>
        <div class="pl-chrome arch-chrome" id="arch-chrome"></div>
        <div id="arch-sheet-slot"></div>
      </section>`;
    const pane = $(".memo-pane"); if (pane) pane.classList.remove("staging", "no-run", "has-memo");
    A.drawn = 0; A.mapSig = "";
    placePick(memo, null, { page: true, ready: () => { A.mapSig = ""; showSite(); } });
  }
  syncArchitectRail();
  ensure();
  paint();
}

// ---- the option, the run

function optionName() {
  const D = A.D, S = A.S;
  if (isR11(D)) return `${LETTERS[A.letter % LETTERS.length]} · ${r11Sum(D)}`;
  if (laneway()) return [LETTERS[A.letter % LETTERS.length], "A laneway house", `${D.storeys} ${D.storeys === 1 ? "storey" : "storeys"}`].join(" · ");
  const n = S ? homesOf((S.option || {}).units) : homesOf((state.option || {}).units);
  return [LETTERS[A.letter % LETTERS.length], `${D.storeys} ${D.storeys === 1 ? "storey" : "storeys"}`, n ? `${n} ${n === 1 ? "home" : "homes"}` : ""].filter(Boolean).join(" · ");
}

/* A laneway house's one home and its rooms into the option: the bedrooms are the home (units), laid out as a home with
   its own door at grade; the rest is the brief (laneway_spaces). It has no basement (s.3.1.2.13(b) counts one as a
   storey), and no stalls are laid out for it. */
function writeLane(o) {
  const L = laneSpaces();
  o.units = { [L.bedrooms]: 1 };
  o.laneway_spaces = clone(L);
  o.building_type = "ground_oriented";
  delete o.basement; delete o.parking_spaces; delete o.unit_area_allowance;
}

/* The building asked becomes the option the rules run: the suggestion's homes and answers, the engine's figures over
   them, no funding programs (the architect's flow asks for none), and a name that says which option it is. */
function writeOption(fresh) {
  const site = state.site, D = A.D, S = A.S;
  if (!site || !D || !D.option) return false;
  const keep = !fresh && state.option ? state.option : null;
  const r11 = isR11(D);
  // where the exit stairs were put on the homes board (homes-board.js: option.massing.between's x_m, against and turned;
  // option.massing.exterior), kept when the form is read again (9 Dec 2026, Kai: "keep the stair where it was put when
  // the form is re-derived"): the design read writes the stair's figures afresh, not where it stood
  const was = state.option && (state.option.site || null) === (site.id || null) ? clone(state.option.massing || {}) : {};
  const o = Object.assign(keep || blankOption(site.id), S && S.option && !r11 ? clone(S.option) : {}, clone(D.option));
  if (r11) {
    const at = was.between || {}, ms = o.massing || {};
    if (ms.between) for (const k of ["x_m", "against", "turned"]) if (k in at) ms.between[k] = at[k];
    if (was.exterior && !ms.exterior) ms.exterior = was.exterior;
    if (Object.keys(ms).length) o.massing = ms;
  }
  if (keep && !S && !r11) o.units = keep.units;
  // a laneway house's own place (ffm/laneway.py) leaves with it: the next building is drawn in the house's yards
  if (!D.option.rear_building) delete o.rear_building;
  // a building that is not an R1-1 form carries none of one: the form and its buildings leave the option
  if (!r11) { delete o.r11; if (o.massing) { delete o.massing.form; delete o.massing.buildings; if (!Object.keys(o.massing).length) delete o.massing; } }
  else { delete o.unit_area_allowance; delete o.building_type; }
  if (S && !A.factor) delete o.unit_area_allowance;   // the size factor taken back: the plans return to the tool's own
  // homes only again: a mixed-use building's shops leave with it (the schedule's own street floor stays in D.option)
  if (!r11 && !D.option.non_residential_gfa_m2) { delete o.non_residential_gfa_m2; if (o.residential_gfa_m2 != null && o.gfa_m2) o.residential_gfa_m2 = o.gfa_m2; }
  if (!r11 && D.mixed_use) o.mixed_use = true; else delete o.mixed_use;
  o.id = `${site.id || "site"}-option-${LETTERS[A.letter % LETTERS.length].toLowerCase()}`;
  o.site = site.id || o.site || null;
  o.name = optionName();
  o.target_programs = [];
  if (A.d.ctype) o.construction_type = A.d.ctype;
  // below grade (ffm/basement.py): the levels and what they hold, and the stalls asked where they were set here
  const below = A.d.below;
  if (below && !r11) {
    if (below.levels >= 1) o.basement = { levels: below.levels, parking: below.parking !== false, storage: below.storage !== false };
    else delete o.basement;
    if ("stalls" in below) { if (below.stalls != null) o.parking_spaces = below.stalls; else delete o.parking_spaces; }
  }
  if (!r11 && A.d.btype) o.building_type = A.d.btype;
  else if (!r11 && A.autoType && A.autoType.key === A.dKey) o.building_type = A.autoType.value;
  if (laneway()) writeLane(o); else delete o.laneway_spaces;
  if (D.tenure && D.tenure !== "social_housing") { o.proponent_type = o.proponent_type && o.proponent_type !== "non_profit_society" ? o.proponent_type : "private"; o.public_funding = false; }
  // the developer's money (04), over the option's own figures, a blank taking one away; and no public funding sought,
  // whatever the tenure, so no funder's criteria are read (roles.js `no_funders`)
  if (archMoney()) {
    for (const k of MONEY_ALL) setPath(o, k, A.money[k] ?? null);
    o.public_funding = false;
  }
  // the cohousing planner's: the group's shared spaces and mix, and the option read for a housing co-operative's funding
  // (ffm/coop.py), whatever the tenure chosen at 02
  if (archCoop()) coopWrite(o);
  state.option = o; state.optionId = null; state.optionDirty = true;
  guide.suggestionUsed = true;
  const form = $("#option-form");
  if (form) renderForm(form, OPTION_FIELDS, o, onOptionChange);
  const dirty = $("#option-dirty"); if (dirty) dirty.hidden = false;
  refreshSummary("option");
  return true;
}

/* Run the rules from the sheet (and Ctrl+Enter while it is up, runs.js): the homes are waited for, the option written. */
export async function architectRun() {
  if (state.running || !state.site || !A.D || !A.D.storeys) { if (!A.D || !A.D.storeys) setStatus("Nothing to run yet: the site is still being read, or the limits leave no room for a building. Every input, as schedules, takes your own figures.", "info"); return; }
  if (!isR11(A.D) && !laneway() && (needHomes() || A.sBusy)) { A.step = 3; await readHomes(); }
  if (!writeOption(true)) return;
  A.touched = false;
  await runRules({ sheet: true });
  if (state.run) { showInputs(true, false); syncArchitectRail(); }
  else paint();
}

/* What the left column's figures stand at, to say what has changed since the memo on screen. */
function snap() {
  const D = A.D || {};
  const units = isR11(D) && D.option ? D.option.units : A.touched && A.S ? (A.S.option || {}).units : (state.option || {}).units;
  return { r11: isR11(D) && D.option ? JSON.stringify(D.option.r11 || {}) : "", tenure: D.tenure, storeys: D.storeys, f2f: D.floor_to_floor_m, gfa: D.gfa_m2, homes: homesOf(units), yards: (D.yards || []).map(y => fmtNum(y.value)).join(" / "),
    mix: A.preset === "mine" ? JSON.stringify(A.shares) : A.preset, size: A.factor, type: A.d.btype, district: (state.site || {}).tested_district || "",
    money: JSON.stringify(MONEY_ALL.filter(k => A.money[k] != null).map(k => [k, A.money[k]])), coop: archCoop() ? coopSnap() : "",
    below: belowSnap(), lane: laneway() ? JSON.stringify(laneSpaces()) : "" };
}

/* What is asked below grade, as one string, so a change since the memo is said. */
function belowSnap() {
  const b = A.d.below || {};
  return b.levels >= 1 ? JSON.stringify([b.levels, b.parking !== false, b.storage !== false, b.stalls ?? null]) : "";
}

function changes() {
  const was = A.ran, now = snap();
  if (!was) return [];
  const L = limitsNow(), word = t => ((((L || {}).tenures || []).find(x => x.key === t) || {}).word || t || "").toLowerCase();
  const out = [];
  if (was.district !== now.district) out.push(`zoning ${was.district || "current"} → ${now.district || "current"}`);
  if (was.tenure !== now.tenure) out.push(`tenure: ${word(now.tenure)}`);
  if (was.yards !== now.yards) out.push(`setbacks ${was.yards} → ${now.yards} m`);
  if (was.storeys !== now.storeys) out.push(`storeys ${was.storeys} → ${now.storeys}`);
  if (was.f2f !== now.f2f) out.push(`floor to floor ${fmtNum(was.f2f)} → ${fmtNum(now.f2f)} m`);
  if (was.gfa !== now.gfa) out.push(`floor area ${fmtNum(was.gfa)} → ${fmtNum(now.gfa)} m²`);
  if (was.mix !== now.mix || was.size !== now.size) out.push("the mix or the sizes");
  if (was.homes !== now.homes) out.push(`homes ${was.homes} → ${now.homes}`);
  if (was.type !== now.type) out.push("the building type");
  if ((was.r11 || "") !== (now.r11 || "") && was.homes === now.homes) out.push("the R1-1 form or its homes");
  if ((was.money || "") !== (now.money || "")) out.push(archHome() ? "the cost" : "the money");
  if ((was.coop || "") !== (now.coop || "")) out.push("the co-op funding or the cost");
  if ((was.below || "") !== (now.below || "")) out.push(now.below ? "the levels below grade" : "no levels below grade");
  if ((was.lane || "") !== (now.lane || "") && now.lane) out.push("the laneway house's rooms or parking");
  return out;
}

/* The memo's own option into what was asked, so the column opens on the figures the memo was run with. */
function adopt(o) {
  o = o || {};
  const sb = {};
  for (const [k, v] of Object.entries(o.setbacks_m || {})) if (Number(v) > 0) sb[k] = Number(v);
  A.d = { storeys: Number(o.storeys) || null, f2f: Number(o.floor_to_floor_m) || null, sb, gfa: Number(o.gfa_m2) || null, ctype: o.construction_type || null, btype: o.building_type || null, r11: {} };
  // the levels below grade the memo was run with (a bare number is a count of levels, as ffm/basement.py reads it)
  const bm = typeof o.basement === "number" ? { levels: o.basement } : (o.basement && typeof o.basement === "object" ? o.basement : {});
  A.d.below = { levels: Math.min(4, Math.max(0, Math.round(Number(bm.levels) || 0))), parking: bm.parking !== false, storage: bm.storage !== false,
                stalls: Number.isFinite(Number(o.parking_spaces)) && o.parking_spaces !== null && o.parking_spaces !== "" ? Number(o.parking_spaces) : null };
  // an R1-1 form: what was asked of it comes back, and its own figures are the engine's again, not asked ones
  if (o.r11 && typeof o.r11 === "object") {
    for (const k of ["scheme", "courtyard_m", "rear_depth_m", "units", "ground", "access", "mix", "catalogue", "homes_as", "common", "common_home"]) if (o.r11[k] != null) A.d.r11[k] = clone(o.r11[k]);
    A.d.storeys = null; A.d.f2f = null; A.d.gfa = null; A.d.btype = null;
    // only the yards the architect typed come back (limits.r11_design keeps them as `r11.yards`, 9 Dec 2026)
    A.d.sb = {};
    for (const [k, v] of Object.entries(o.r11.yards || {})) if (Number(v) >= 0) A.d.sb[k] = Number(v);
  }
  A.less = false;
  // the money the memo was run with (04)
  A.money = {};
  for (const k of MONEY_ALL) { const v = getPath(o, k); if (v != null && v !== "" && Number.isFinite(Number(v))) A.money[k] = Number(v); }
  coopAdopt(o);      // the co-op's programs and answers (04)
  A.lane = o.laneway_spaces && typeof o.laneway_spaces === "object" ? clone(o.laneway_spaces) : null;    // a laneway house's rooms
  if (o.tenure) guide.limitsTenure = o.tenure;
  A.d.mixed = o.mixed_use === true;      // homes over shops, as chosen at 02 (the shops' floor is read again)
  const mark = /^([A-Z]) · /.exec(String(o.name || ""));
  A.letter = mark ? Math.max(0, LETTERS.indexOf(mark[1])) : 0;
}

// ---- after the read: the same groups as the left column's Inputs

function everyInput(on) {
  guide.everyInput = !!on;
  if (state.run) { syncArchitectRail(); showInputs(true, false); }
  else { if (on) showInputs(true, false); renderQuiet(); syncRunButton(); }
  setStatus(on ? "Every input, as the Site and Option schedules: each row cites the rules that read it. Guided brings the steps back." : `The guided inputs: the site, the zoning and setbacks, the building and its homes${archHome() ? ", the cost" : archMoney() ? ", the money" : ""}.`, "info");
}

/* Another site: back to the very beginning, as the page opens (9 Dec 2026, Kai: "when I click the another site button,
   it should take me to the very beginning again"; it had kept the last site and opened on its second step). The memo
   is put away, no site or option stands, the lots chosen on the map and the address typed are let go, and the sheet is
   on its first step with its questions unanswered. The site's memos and files stay where they were saved. */
async function anotherSite() {
  state.run = null; state.runStale = null; state.compareRun = null;
  const stamp = $("#stamp-box"); if (stamp) stamp.hidden = true;
  guide.everyInput = false; guide.address = ""; guide.adjoin = ""; guide.proposal = null; guide.package = null;
  guide.coh = null; guide.cohousing = null; guide.readStale = false; guide.readFailedFor = null;
  pickClear();
  try { const q = new URLSearchParams(location.search); q.delete("run"); q.delete("compare"); q.delete("tab"); q.delete("site"); q.delete("option"); history.replaceState(history.state, "", `${location.pathname}${q.toString() ? `?${q}` : ""}`); } catch (e) { /* a page without history */ }
  await clearPreloadedSite();      // no site and no option, the guide at 01 (files.js)
  A.lane = null; A.money = {}; A.open = { building: true, homes: true, money: true }; A.hidden = false;
  renderQuiet();
  syncRunButton();
  setStatus("Another site: an address, or a lot pressed on the map.", "info");
  const a = $("#guide-address"); if (a) a.focus();
}

function groupHtml(key, title, sum, body) {
  const open = !!A.open[key];
  return `<details class="arch-group" data-group="${key}"${open ? " open" : ""}><summary><span class="arch-t">${h(title)}</span><span class="arch-s">${h(sum)}</span></summary><div class="arch-group-body">${body}</div></details>`;
}

function railHtml() {
  const run = state.run, site = state.site || {}, o = state.option || {};
  const every = !!guide.everyInput;
  const view = `<div class="seg arch-rail-view" role="group" aria-label="What the left column shows"><button type="button" class="segbtn" data-rail="guided" aria-pressed="${!every}">Guided</button><button type="button" class="segbtn" data-rail="every" aria-pressed="${every}">Every input</button></div>`;
  if (!run || every) return view;
  const list = changes();
  const letter = LETTERS[A.letter % LETTERS.length], next = LETTERS[(A.letter + 1) % LETTERS.length];
  const busy = A.dBusy || A.sBusy || guide.busy.read;
  const over = A.D && Number(o.gfa_m2) > Number(A.D.gfa_most_m2) + 1 && !A.touched
    ? `<p class="pl-warn">The memo's option holds ${h(fmtNum(o.gfa_m2))} m², more than the ${h(fmtNum(A.D.gfa_most_m2))} m² the outright limits allow here. A change below returns to the limits; Every input keeps the option's own figures.</p>` : "";
  const foot = list.length
    ? `<p class="arch-changed"><b>${list.length} change${list.length === 1 ? "" : "s"} since this memo:</b> ${h(list.join("; "))}.</p>
       <div class="arch-rail-actions"><button type="button" class="btn btn-primary" id="arch-save-new"${busy ? " disabled" : ""}>Save as option ${next} and run</button><button type="button" class="btn" id="arch-run-again"${busy ? " disabled" : ""}>Run ${letter} again</button></div>`
    : `<p class="arch-changed">${busy ? "Reading…" : "Change a figure to try another design: it can be run again, or saved as a new option to compare."}</p>`;
  return `${view}
    <section class="arch-inputs" aria-labelledby="arch-inputs-h">
      <h2 id="arch-inputs-h">${h(String(o.name || "The option"))}</h2>
      ${over}
      ${groupHtml("parcel", archHome() ? "Your lot" : "The site", siteSum(), `${parcelFacts(site, false)}<p><button type="button" class="btn btn-quiet btn-small" id="arch-another">${archHome() ? "Another lot" : "Another site"}</button></p>`)}
      ${groupHtml("lot", archHome() ? "What your zoning allows" : "Zoning and setbacks", lotSum(), lotBody())}
      ${groupHtml("building", laneway() ? (archHome() ? "Your laneway house" : "The laneway house") : archHome() ? "Your building" : "The building", buildingSum(), buildingBody())}
      ${archCoop() ? groupHtml("homes", "Households and shared spaces", coopHouseholdsSum(previewOption()), coopHouseholdsHtml(previewOption(), redraw).replace(/<h3 class="pl-sub" id="coop-hh-h">[^<]*<\/h3>/, "")) : ""}
      ${isR11(A.D) || archCoop() ? "" : groupHtml("homes", laneway() ? "What goes in it" : "Homes and sizes", laneway() ? cap1(laneWords()) : (k => `${k} ${k === 1 ? "home" : "homes"}`)(homesOf(A.touched && A.S ? (A.S.option || {}).units : o.units)), homesBody().replace(/<h3 class="pl-sub" id="arch-homes-h">[^<]*<\/h3>/, ""))}
      ${archMoney() ? groupHtml("money", archHome() ? "A rough cost" : "The money", moneySum(), moneyBody()) : ""}
      ${archCoop() ? groupHtml("coop", coopTitle(), coopSum(), coopBody()) : ""}
      <div class="arch-rail-foot" aria-live="polite">${foot}</div>
    </section>`;
}

function drawRail() {
  const el = $("#arch-rail");
  if (!el) return;
  const act = document.activeElement;
  const key = keyOf(act, el);
  if (state.run && !A.ran && A.D && !A.dBusy && !A.touched && !needDesign()) A.ran = snap();
  el.innerHTML = railHtml();
  foldHelp(el);
  $$("[data-rail]", el).forEach(b => b.addEventListener("click", () => { everyInput(b.dataset.rail === "every"); const again = $(`[data-rail="${b.dataset.rail}"]`); if (again) again.focus(); }));
  $$("details.arch-group", el).forEach(d => d.addEventListener("toggle", () => { A.open[d.dataset.group] = d.open; }));
  const on = (sel, fn) => { const b = $(sel, el); if (b) b.addEventListener("click", fn); };
  on("#arch-another", () => anotherSite().catch(e => toast(e.message, true)));
  on("#arch-run-again", () => { if (writeOption(false)) runRules({ sheet: true }); });
  on("#arch-save-new", () => { A.letter += 1; if (writeOption(true)) { setStatus(`Option ${LETTERS[A.letter % LETTERS.length]} is new and unsaved; the rules are running on it. Use Compare with, above the memo, to set it beside the last.`, "busy"); runRules({ sheet: true }); } });
  wireGroups(el);
  if (key) { const again = $(key, el); if (again && !again.disabled) again.focus({ preventScroll: true }); }
}

/* The comparison waits for something to compare (Kai: "Hide the comparison until there are more options to compare"):
   the architect's Compare with… shows once this site's memos hold a second option. */
function syncCompare() {
  const tool = $("#tool-compare");
  if (!tool) return;
  const names = new Set((state.runs || []).map(r => r.option_name || r.option_id || ""));
  tool.hidden = state.mode === "architect" && names.size < 2 && !state.compareRun;
}

/* The left column for the architect: the guided inputs beside a memo, or the schedules (Every input). Called whenever
   a memo or the quiet pane is drawn, and by the sheet. Other layouts never see it (app.css). */
export function syncArchitectRail() {
  const arch = state.mode === "architect";
  document.documentElement.dataset.archRail = !arch ? "" : guide.everyInput || !state.run ? (guide.everyInput ? "every" : "sheet") : "guided";
  syncCompare();
  let el = $("#arch-rail");
  if (!arch) { if (el) el.hidden = true; return; }
  if (!el) {
    const body = $("#inputs-body");
    if (!body) return;
    el = document.createElement("div");
    el.id = "arch-rail"; el.className = "arch-rail";
    body.prepend(el);
  }
  el.hidden = false;
  const run = state.run;
  if (run && A.forRun !== run.run_id) {
    // a memo just made or opened: the column stands at its option's figures, and what changes is counted from them
    A.forRun = run.run_id; A.touched = false; A.ran = null;
    if (A.siteRef !== state.site) { resetDesign(); A.siteRef = state.site; inferFromSite(state.site); }
    adopt(state.option);
  }
  if (!run) A.forRun = null;
  if (run && !guide.everyInput) ensure();
  drawRail();
}
