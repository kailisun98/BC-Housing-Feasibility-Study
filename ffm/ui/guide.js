/* The route's actions: look up an address, use a found or saved site, read the site (layers A to C), derive an
   option from the rules and use it. */

import { $, cap, fmtNum, getPath, h, leadCont, pill, setPath, setStatus, toast, todayISO } from "./core/util.js";
import { guide, state } from "./core/state.js";
import { api, postJSON } from "./core/api.js";
import { ANSWERS, GUIDE_FIELDS, OPTION_FIELDS, shareFromScreen, SITE_FIELDS } from "./fields.js";
import { envelopeLive, refreshSummary, renderForm } from "./schedule.js";
import { blankOption, blankSite, loadOptions, markStale, onOptionChange, onSiteChange } from "./files.js";
import { fillRunSelects, loadRuns, rev } from "./runs.js";
import { dateWords, placeRunTools, renderQuiet } from "./memo/memo.js";
import { continueWords, defaultPrograms, focusStage, renderGuide, renderStage } from "./route-stage.js";
import { setStep } from "./modes.js";
import { applyReading } from "./roles.js";
import { applyCohousing } from "./cohousing.js";
import { pickClear, pickFollow } from "./site-map.js";

// ---- the stops' work: the lookup, the site, the reading, the suggestion, the option

/* A lot pressed on the map while a lookup is under way (9 Dec 2026, the Strathcona group's walk: the address typed was
   on another block, the lookup took about 40 s, and presses on the right lots did nothing, with no word why). The press
   wins: the lookup is set aside, its answer dropped when it comes (`guide.lookupSeq`), and the lots pressed are read
   instead. Each lookup takes a number; one whose number is no longer the latest changes nothing. */
const nextLookup = () => (guide.lookupSeq = (guide.lookupSeq || 0) + 1);
const stillLatest = seq => seq === guide.lookupSeq;
export function setAsideLookup() {
  if (!guide.busy.lookup) return false;
  nextLookup();
  guide.busy.lookup = false; guide.picking = false;
  setStatus("The lookup under way is set aside: the lots pressed on the map are read instead.", "info");
  return true;
}

export async function guideLookup() {
  const q = (guide.address || "").trim();
  // a problem with the lookup is said under the field too (route-stage.js reads guide.lookupError), where a phone
  // reader is looking, not only in the status line at the top (20 Nov 2026)
  if (q.length < 4) { guide.lookupError = "Type an address first: a number and a street, such as 609 Heatley Ave."; toast(guide.lookupError, true); renderGuide(); const a = $("#guide-address"); if (a) a.focus(); return; }
  guide.lookupError = null; guide.pickError = null;
  guide.busy.lookup = true; renderGuide();
  const seq = nextLookup();
  setStatus(`Looking up ${q}: the point, the district, the parcel, and the streets, buildings and trees around it… A lot pressed on the map meanwhile is read instead.`, "busy");
  try {
    const found = await api(`/api/lookup?q=${encodeURIComponent(q)}`);
    if (!stillLatest(seq)) return;
    guide.lookup = found;
    const s = guide.lookup.site;
    pickFollow((s.lookup || {}).center, s);    // the map under the field goes to the address's block, its lot chosen
    setStatus(`Found ${s.address}: ${s.zoning_district || "district not found"}, ${s.site_area_m2 ? `${fmtNum(s.site_area_m2)} m²` : "no parcel"}. Check the parcel on the map, then use it.`, "ok");
  } catch (e) {
    if (!stillLatest(seq)) return;
    guide.lookup = null;
    guide.lookupError = `The lookup failed: ${String(e.message || "no answer").replace(/[.\s]*$/, ".")} Or choose a saved site below.`;
    toast(`Lookup failed: ${e.message}`, true);
  } finally {
    if (stillLatest(seq)) {
      guide.busy.lookup = false; renderGuide();
      const b = $("#guide-use-site") || $("#guide-address"); if (b) b.focus({ preventScroll: true });
    }
  }
}

/* A lot pressed on stop 01's map (5 Dec 2026, Kai's proposal A; site-map.js): read by the City's parcel id, as a lot
   beside a site is, into the same "Is this the parcel?" card an address gives. Nothing is typed; the address field,
   if the person turns back to it, holds the lot's civic address. */
export async function guidePickLot(lot) {
  if (!lot || !lot.site_id || guide.busy.lookup) return;
  const name = String(lot.address || "the lot").replace(/,\s*Vancouver.*$/i, "");
  guide.pickError = null; guide.lookupError = null;
  guide.busy.lookup = true; guide.picking = true; renderGuide();
  const seq = nextLookup();
  setStatus(`Reading ${name}: its district, its parcel, and the streets, buildings and trees around it…`, "busy");
  try {
    const found = await api(`/api/lookup?site_id=${encodeURIComponent(lot.site_id)}`);
    if (!stillLatest(seq)) return;
    guide.lookup = found;
    const s = guide.lookup.site;
    guide.address = String(s.address || "").replace(/,\s*Vancouver.*$/i, "");
    setStatus(`Found ${s.address}: ${s.zoning_district || "district not found"}, ${s.site_area_m2 ? `${fmtNum(s.site_area_m2)} m²` : "no parcel"}. Check the parcel on the map, then use it.`, "ok");
  } catch (e) {
    if (!stillLatest(seq)) return;
    guide.lookup = null;
    guide.pickError = `${name} could not be read: ${String(e.message || "no answer").replace(/[.\s]*$/, ".")} Press it again, or look it up by its address.`;
    toast(guide.pickError, true);
  } finally {
    if (stillLatest(seq)) {
      guide.busy.lookup = false; guide.picking = false; renderGuide();
      const b = $("#guide-use-site") || $("#stage-pick-read"); if (b) b.focus({ preventScroll: true });
    }
  }
}

/* Several lots pressed on stop 01's map (5 Dec 2026, Kai: "Allow for the selection tool to select multiple sites in
   step one, this can save some time"). Their outlines, as the map drew them, are merged first, so lots that share no
   lot line are refused in the engine's words before any is read; then each is read by its parcel id, four at a time,
   and the engine merges them as "Add an adjoining lot" does (ffm/assembly.py assemble_sites), the lots on the street
   most of them are addressed on giving the street and the context (the first pressed on a tie). The card that
   follows is the same "Is this the parcel?", for the whole site. A refusal is said under the map and the lots chosen
   are kept, to let one go. */
export async function guidePickLots(lots) {
  const list = (lots || []).filter(l => l && l.site_id && Array.isArray(l.polygon_lonlat));
  if (list.length < 2) return guidePickLot(list[0]);
  if (guide.busy.lookup) return;
  guide.pickError = null; guide.lookupError = null;
  guide.busy.lookup = true; guide.picking = true; renderGuide();
  const seq = nextLookup();
  setStatus(`Reading ${list.length} lots: whether they share lot lines, then each one's district, parcel and surroundings…`, "busy");
  try {
    await postJSON("/api/assemble", { sites: list.map(l => ({ address: l.address || null, zoning_district: l.district || null,
      parcel: { polygon_lonlat: l.polygon_lonlat, site_id: l.site_id } })) });
    if (!stillLatest(seq)) return;
    const found = await inTurns(list, 4, l => api(`/api/lookup?site_id=${encodeURIComponent(l.site_id)}`));
    if (!stillLatest(seq)) return;
    const s = (await postJSON("/api/assemble", { sites: found.map(f => f.site) })).site;
    if (!stillLatest(seq)) return;
    // read as chosen on the map (the card's words and "Choose another lot" go by it), centred on the whole outline
    const first = found[0].site.lookup || {};
    s.lookup = { ...first, center: (s.osm && s.osm.center) || first.center };
    guide.lookup = { ...found[0], site: s };
    guide.address = String(found[0].site.address || "").replace(/,\s*Vancouver.*$/i, "");
    setStatus(`Found ${list.length} lots as one site: ${fmtNum(s.site_area_m2)} m²${s.zoning_district ? `, ${s.zoning_district}` : ", in different districts"}. Check the outline on the map, then use it.`, "ok");
  } catch (e) {
    if (!stillLatest(seq)) return;
    guide.lookup = null;
    guide.pickError = `Not read as one site: ${String(e.message || "no answer").replace(/[.\s]*$/, ".")} Let go of a lot that does not touch the others, or read them one at a time.`;
    toast(guide.pickError, true);
  } finally {
    if (stillLatest(seq)) {
      guide.busy.lookup = false; guide.picking = false; renderGuide();
      const b = $("#guide-use-site") || $("#stage-pick-read"); if (b) b.focus({ preventScroll: true });
    }
  }
}

/* fn over the items, at most n at a time, the answers in the items' order. */
async function inTurns(items, n, fn) {
  const out = new Array(items.length);
  let next = 0;
  const worker = async () => { while (next < items.length) { const i = next++; out[i] = await fn(items[i]); } };
  await Promise.all(Array.from({ length: Math.min(n, items.length) }, worker));
  return out;
}

/* The found site becomes a new, unsaved site; the card then asks what the open data could not tell. */
export async function guideUseSite() {
  if (!guide.lookup) return;
  // a site that was typed into and never saved is asked about on the page itself: the first click warns
  const touched = state.siteDirty && state.site && (state.siteId || state.site.address) && !guide.changing;
  if (touched && !guide.confirmSite) {
    guide.confirmSite = true;
    const b = $("#guide-use-site");
    if (b) b.textContent = "Replace the edited site";
    setStatus("The site on screen holds edits that were never saved. Click again to replace it with the found site, or keep it as a file first.", "busy");
    return;
  }
  guide.confirmSite = false;
  pickClear();
  state.siteId = null;
  state.site = Object.assign(blankSite(), guide.lookup.site);
  applyReading(state.site);      // a homeowner's or a cohousing group's lot is read for an owner, not a non-profit
  state.siteDirty = true;
  $("#site-select").value = "__new__";
  renderForm($("#site-form"), SITE_FIELDS, state.site, onSiteChange);
  $("#site-dirty").hidden = false;
  refreshSummary("site");
  await loadOptions();
  await loadRuns();
  fillRunSelects();
  guide.reading = null; guide.suggestion = null; guide.mine = {}; guide.answers = {}; guide.proposal = null; guide.suggestionUsed = false;
  guide.coh = null; guide.cohousing = null;      // another site: the last one's shared spaces and mix do not follow
  guide.step = 1; guide.changing = false; guide.lookup = null;
  // more lots chosen on the planner's map (roles.js `offerLots`): the next one waits in the adjoining lot's field
  const next = (guide.fromPlanner || []).shift();
  guide.adjoin = next || "";
  renderGuide();
  focusStage();
  setStep(1);
  setStatus("The site is set, unsaved. Answer what the open data could not tell, or leave it not sure, then continue"
    + (state.mode === "architect" ? " to the building." : " to the option.")
    + (next ? ` The next lot you chose on the map, ${next}, is in the adjoining lot's field: add it if it is part of the site.` : ""), "ok");
}

/* Another lot joins the site (29 Nov 2026, the generalist plan's WP3): the address is looked up, and the engine merges
   its parcel with the site's where they share a lot line (ffm/assembly.py). A lot that does not adjoin is refused in
   the engine's own words, under the field. The answers already given on the site are kept. */
export async function guideAdjoin() {
  const q = (guide.adjoin || "").trim();
  if (!state.site) return;
  if (q.length < 4) { guide.adjoinError = "Type the next lot's address: a number and a street."; renderGuide(); const a = $("#guide-adjoin"); if (a) a.focus(); return; }
  guide.adjoinError = null;
  await adjoin(`/api/lookup?q=${encodeURIComponent(q)}`, `Looking up ${q} and merging it with the site…`, null);
}

/* A lot beside the site, pressed on the map or in the list under the field (5 Dec 2026, the wish list's piece 5; the
   architect's and the cohousing walk-throughs both stalled on a neighbour's exact civic number): it is found by the
   City's parcel id, so nothing is typed, and merged as a typed lot is. Only lots the engine found sharing a lot line
   are offered (ffm/assembly.py neighbours), so the merge does not refuse them. */
export async function guideAdjoinLot(n, viaButton = false) {
  if (!state.site || !n || !n.site_id || guide.busy.adjoin) return;
  guide.adjoinError = null;
  await adjoin(`/api/lookup?site_id=${encodeURIComponent(n.site_id)}`, `Adding ${n.address || "the lot"} to the site: its district, its parcel and the streets round it…`, n);
  // a button pressed from the keyboard is drawn again with the card: the keyboard stays in the lots' block, where the
  // next lot is offered, and the status line says what was merged
  if (viaButton) { const b = $("#stage-lots"); if (b) b.focus({ preventScroll: true }); }
}

const shortAddr = a => String(a || "").replace(/,\s*Vancouver.*$/i, "").trim().toLowerCase();

async function adjoin(url, busyWords, pressed) {
  guide.busy.adjoin = true; renderGuide();
  setStatus(busyWords, "busy");
  try {
    const found = await api(url);
    if (found.refused) throw new Error(`the City's list has no such number on that street (${found.refused})`);
    const was = state.site.reading_as;
    const res = await postJSON("/api/assemble", { sites: [state.site, found.site] });
    const s = res.site;
    state.siteId = null;
    state.site = Object.assign(blankSite(), s);
    // the reading the site was given goes with it (5 Dec 2026, the cohousing walk-through: a group's owned homes turned
    // into "Social housing by a non-profit" when the second lot joined); a role that seeks no funding reads a merged site
    // with none for an owner, as it read the first lot
    if (was && !state.site.reading_as) state.site.reading_as = { ...was };
    applyReading(state.site);
    state.siteDirty = true;
    $("#site-select").value = "__new__";
    renderForm($("#site-form"), SITE_FIELDS, state.site, onSiteChange);
    $("#site-dirty").hidden = false;
    refreshSummary("site");
    // the field moves on to the planner's next lot when its own lot was the one added, typed or pressed
    if (!pressed || shortAddr(guide.adjoin) === shortAddr(pressed.address)) guide.adjoin = (guide.fromPlanner || []).shift() || "";
    guide.reading = null; guide.suggestion = null; guide.suggestionUsed = false;
    markStale();
    const n = s.assembly.lots.length;
    setStatus(`${n} lots as one site: ${fmtNum(s.site_area_m2)} m², ${s.frontage_m} × ${s.depth_m} m`
      + (s.zoning_district ? `, ${s.zoning_district}.` : ". The lots are in different districts: choose one to test, below.") + " The lots stay separate parcels until they are consolidated; the memo lists it.", "ok");
  } catch (e) {
    guide.adjoinError = `Not added: ${String(e.message || "no answer").replace(/[.\s]*$/, ".")}`;
    toast(guide.adjoinError, true);
  } finally {
    guide.busy.adjoin = false; renderGuide();
    const a = $("#guide-adjoin"); if (a && !pressed) a.focus({ preventScroll: true });
  }
}

/* The lots that share a lot line with the site (ffm/assembly.py neighbours), asked once for each parcel outline:
   `sig` is the stage map's signature, so a merged site asks again. Only the outline and the lots' ids are sent. */
export async function guideNeighbours(site, sig) {
  const N = guide.neighbours;
  if (N && N.sig === sig && (N.list || N.busy || N.error)) return N;
  const parcel = (site && site.parcel) || {};
  if (!parcel.polygon_lonlat) { guide.neighbours = { sig, busy: false, list: [], error: null }; return guide.neighbours; }
  const lots = ((site.assembly || {}).lots || []).map(x => ({ site_id: x.site_id }));
  guide.neighbours = { sig, busy: true, list: null, error: null };
  try {
    const res = await postJSON("/api/neighbours", { site: { parcel: { polygon_lonlat: parcel.polygon_lonlat, site_id: parcel.site_id || null }, assembly: lots.length ? { lots } : null } });
    if (guide.neighbours && guide.neighbours.sig === sig) guide.neighbours = { sig, busy: false, list: res.neighbours || [], error: null };
  } catch (e) {
    if (guide.neighbours && guide.neighbours.sig === sig) guide.neighbours = { sig, busy: false, list: null, error: String(e.message || e) };
  }
  return guide.neighbours;
}

/* The district the run reads: the zoning in force (blank), or one of the rules' schedules tested in its place. */
export function guideTestDistrict(value) {
  if (!state.site) return;
  if (value) state.site.tested_district = value; else delete state.site.tested_district;
  state.siteDirty = true;
  $("#site-dirty").hidden = false;
  renderForm($("#site-form"), SITE_FIELDS, state.site, onSiteChange);
  refreshSummary("site");
  guide.reading = null; guide.suggestion = null; guide.suggestionUsed = false;
  markStale();
  renderGuide();
  setStatus(value ? `The next run reads ${value}'s schedule as if Council had rezoned the lot to it. A pass against it is a condition, never a permission, and the outright answer is left to a run of the lot as zoned.`
                  : "The next run reads the lot as it is zoned.", "info");
}

export async function guideReadSite() {
  if (!state.site) return;
  const site = state.site;
  guide.busy.read = true; guide.readStale = false; renderGuide();
  try {
    const R = await postJSON("/api/read-site", { site, as_of: $("#as-of").value || todayISO() });
    if (state.site !== site) return;      // another site was chosen meanwhile: its own read follows
    guide.reading = R; guide.readFailedFor = null;
    // the Option schedule's floor-area line waits on this reading (schedule.js fsrCap no longer asks for its own)
    const live = $('[data-live="envelope"]');
    if (live && state.option) live.innerHTML = envelopeLive(state.option);
    renderSiteReading(guide.reading);
  } catch (e) {
    guide.readFailedFor = site;
    toast(`Could not read the site: ${e.message}`, true);
  } finally {
    guide.busy.read = false; renderGuide();
    // the architect's pane says what came of the read (the limits, or that they could not be read)
    if (state.mode === "architect" && !state.run) renderQuiet();
  }
}

/* The site's reading sits in the memo pane until a run replaces it: the manager's stage carries it at 02, the
   architect's pane the limits and the reading together (memo.js renderQuiet, 5 Dec 2026); the reader's page, which no
   flow brings here now, the findings alone. */
function renderSiteReading(R) {
  if (state.mode === "manager") { renderStage(); return; }
  if (state.mode === "architect") return;      // drawn by renderQuiet once the read is done
  const site = R.site || state.site || {};
  const rows = R.results.map(r => `<li class="finding-row">${pill(r.status)} <div><b>${h(r.title)}</b> <span class="rule-id">${h(r.rule_id)}</span><p class="finding">${leadCont(r.finding)}</p>${r.action ? `<p class="who">${h(r.action)}</p>` : ""}</div></li>`).join("");
  placeRunTools(false);
  $("#memo").innerHTML = `
    <div class="card memo-head">
      <h1>${h(site.address || site.id || "A site")}</h1>
      <div class="memo-meta">
        <div><b>District</b><span>${h(site.zoning_district || "—")}</span></div>
        <div><b>Lot</b><span>${site.site_area_m2 ? `${h(fmtNum(site.site_area_m2))} m²` : "—"}${site.frontage_m ? ` · ${h(site.frontage_m)} × ${h(site.depth_m)} m` : ""}</span></div>
        <div><b>Rules as of</b><span>${h(dateWords(R.as_of))}</span></div>
        <div><b>Reading</b><span>the site alone, layers A to C</span></div>
      </div>
      <p class="quiet">What the site allows and asks before any option exists. The option's own answers come with the run.</p>
    </div>
    <section class="card section reading"><h2>What the rules say about the site</h2><ul class="reading-findings">${rows}</ul></section>`;
  $("#memo").className = "memo landed";
}

/* The manager's own storeys, height, floor area and unit counts, as the derivation takes them: the homes, the rent
   tiers and the accessible units then follow what the manager typed, not the suggestion's own envelope (17 Nov 2026). */
function fixedFigures() {
  const num = k => {
    const raw = guide.mine[k];
    if (raw === undefined || String(raw).trim() === "") return null;
    const v = Number(String(raw).trim());
    return Number.isFinite(v) && v > 0 ? v : null;
  };
  const out = {};
  for (const k of ["storeys", "height_m", "gfa_m2"]) { const v = num(k); if (v != null) out[k] = k === "storeys" ? Math.round(v) : v; }
  const units = {};
  for (const u of ["studio", "one_bed", "two_bed", "three_bed_plus", "four_bed"]) {
    const raw = guide.mine[`units.${u}`];
    if (raw === undefined || String(raw).trim() === "") continue;
    const v = Number(String(raw).trim());
    if (Number.isFinite(v) && v >= 0) units[u] = Math.round(v);
  }
  if (Object.keys(units).length) out.units = units;
  // what the manager said of the building at 02 shapes the derivation (24 Nov 2026): the kind of housing, the building
  // type and a tower's podium, from the answers before the suggestion is used, else the option
  for (const k of ["housing_type", "building_type", "podium_storeys", "beds", "construction_type"]) {
    const v = guide.answers && k in guide.answers ? guide.answers[k] : getPath(state.option || {}, k);
    if (v !== undefined && v !== null && v !== "") out[k] = v;
  }
  return Object.keys(out).length ? out : null;
}

/* What the suggestion is, in a few words: the engine's own label for what it built where the response carries one
   (`label`), else the candidate's title (20 Nov 2026: the status line printed the candidate asked for, so a 4-home
   option sized to the outright envelope read "funder-ready"). */
export function suggestionName(S) {
  if (!S) return "";
  const own = S.label || S.suggestion_label || (S.summary && S.summary.label);
  if (own) return String(own);
  const c = (S.candidates || []).find(x => x.id === S.candidate);
  return c ? c.title : cap(String(S.candidate || "suggested"));
}

/* The suggestion in one word for the route's line ("Outright" from "Outright: 3 storeys, 4 homes"). */
export const suggestionWord = S => String(suggestionName(S)).split(":")[0];

/* A derived option's name: the candidate, then the figures that tell it apart ("Funder-ready · 6 storeys · 99 homes"),
   with what the manager typed or left blank said after. Short enough for the title block and a run picker. Pure. */
export function defaultOptionName(opt, S, chosen = 0, blank = []) {
  const cand = (((S && S.candidates) || []).find(x => x.id === S.candidate) || {}).title || cap(String((S && S.candidate) || "suggested"));
  const homes = Object.values(opt.units || {}).reduce((t, v) => t + (Number(v) || 0), 0);
  const bits = [String(cand).split(":")[0].trim(), opt.storeys != null ? `${opt.storeys} storeys` : null, homes ? `${homes} homes` : null].filter(Boolean);
  const tail = blank.length ? ` (${blank.join(", ").toLowerCase()} not given)` : chosen ? ` (${chosen === 1 ? "one figure" : `${chosen} figures`} of the manager's)` : "";
  return `${bits.join(" · ")}${tail}`;
}

/* What the suggestion falls short of, as plain lines: the engine's `falls_short` (a list of sentences or of records
   with a why), empty without one. */
export function fallsShort(S) {
  const fs = S && (S.falls_short ?? S.fallsShort);
  const list = Array.isArray(fs) ? fs : (fs ? [fs] : []);
  return list.map(x => (typeof x === "string" ? x : (x && (x.why || x.text || x.note || x.what || x.finding)) || "")).map(x => String(x).trim().replace(/\.$/, "")).filter(Boolean);
}

/* The figures that other figures follow: a change to one re-derives the option. */
export const DERIVES = k => ["storeys", "height_m", "gfa_m2"].includes(k) || k.startsWith("units.");

/* `said`: the sentence for the status line when a figure of the manager's caused the derivation; the derived homes
   follow it, rather than the suggestion's own summary, which would contradict the figure just typed. */
export async function guideSuggest(opts = {}) {
  if (!state.site) return;
  guide.busy.suggest = true; guide.suggestStale = false; guide.editFig = null; renderGuide();
  setStatus(opts.said ? `${opts.said} Deriving the homes and the funders' figures from it…` : `Deriving the ${guide.candidate} option from the rules…`, "busy");
  try {
    const programs = guide.programs || (state.option && state.optionId && state.option.target_programs) || defaultPrograms();
    guide.suggestion = await postJSON("/api/suggest", { site: state.site, programs, as_of: $("#as-of").value || todayISO(), candidate: guide.candidate, mix_shares: guide.mixShares || null, fixed: fixedFigures() });
    guide.suggestionUsed = false;   // a fresh suggestion waits for Continue; the stage shows it as such
    if (state.optionId) { state.optionId = null; $("#option-select").value = "__new__"; }   // a derived option replaces the saved one on the stage until Continue
    // a blank Mine row that stood in for a figure no rule gave gives way once the derivation has one (16 Nov 2026)
    for (const k of ["storeys", "height_m", "gfa_m2"]) if (guide.mine[k] === "" && (guide.suggestion.fields[k] || {}).value != null) delete guide.mine[k];
    const asked = guide.candidate;
    guide.candidate = guide.suggestion.candidate;
    const o = guide.suggestion.option;
    // raised to a transit-oriented tier, the suggestion is not "the outright envelope" whatever the Community Vision answer
    const toa = (guide.suggestion.fields.storeys || {}).basis === "toa";
    const cv = !toa && guide.suggestion.unsure.some(u => u.key === "in_former_community_vision_area") && guide.candidate !== "outright";
    const rough = ["storeys", "height_m", "gfa_m2"].some(k => (guide.suggestion.fields[k] || {}).basis === "envelope");
    const swapped = guide.suggestion.candidate_note && asked !== guide.candidate;
    const homes = Object.values(o.units || {}).reduce((t, v) => t + (v || 0), 0);
    const short = fallsShort(guide.suggestion);
    if (opts.said) setStatus(`${opts.said} ${opts.ownHomes ? `The rent tiers and the accessible units follow them; the floor area is ${o.gfa_m2 ? `${fmtNum(o.gfa_m2)} m²` : "not given"}.` : (homes ? `${homes} homes follow from the figures, the rent tiers and accessible units with them.` : "No homes follow yet: enter a floor area.")} ${continueWords()}`, "info");
    // what was built, in the engine's words where it gives them (20 Nov 2026: a 4-home option sized to the outright
    // envelope read "Suggested, funder-ready"), and what it falls short of
    else setStatus(`${guide.suggestion.label ? `Suggested, ${guide.suggestion.label}${o.gfa_m2 ? ` in ${fmtNum(o.gfa_m2)} m²` : ""}.` : `Suggested, ${suggestionName(guide.suggestion).toLowerCase()}: ${o.storeys ?? "?"} storeys, ${o.gfa_m2 ? `${fmtNum(o.gfa_m2)} m²` : "no floor area"}, ${homes || "no"} homes.`}${toa ? " Raised to the transit-oriented tier's minimum, by rezoning under the City's TOA policy." : ""}${rough ? " The envelope is rough, from the lot and the code, not a permitted figure." : ""}${cv ?" The benchmark needs the Community Vision answer at 01; until then this is the outright envelope." : ""}${swapped ? ` ${guide.suggestion.candidate_note}` : ""}${short.length ? ` It falls short: ${short.join("; ")}.` : ""}`, cv || swapped || short.length ? "info" : "ok");
    // after a run, a new derivation (another candidate, a mix, the programs) is a change to the memo's option
    if (state.run) useSuggestion({ live: true });
  } catch (e) {
    toast(`Could not derive the option: ${e.message}`, true);
  } finally {
    guide.busy.suggest = false; renderGuide();
    // the figure just typed keeps the keyboard's place once the card is drawn again
    if (opts.focus) { const b = $(opts.focus); if (b) b.focus(); }
  }
}

/* The suggestion, with the manager's own figures where they chose Mine, becomes the option; true when it did.
   `live`: a change made at 02 after a run, applied at once so the memo on screen is marked out of date (17 Nov
   2026: the figure waited for Continue, and the memo kept reading as current). */
export function useSuggestion(opts = {}) {
  try { return useSuggestionNow(opts); }
  catch (e) { toast(`Could not use the option: ${e.message}`, true); console.error(e); return false; }
}

/* Whether the option on screen differs from its file only in what a derivation carries over: the answers given at 02,
   the money in, the decision wanted. A stable stringify, so key order does not count. */
export function onlyCarriedEdits() {
  if (!state.optionAsSaved || !state.option) return false;
  try {
    const was = JSON.parse(state.optionAsSaved), now = JSON.parse(JSON.stringify(state.option));
    for (const k of [...Object.keys(guide.answers || {}), "finance", "decision_sought", "target_programs"]) { setPath(was, k, null); setPath(now, k, null); }
    const stable = o => JSON.stringify(o, (k, v) => (v && typeof v === "object" && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => a.localeCompare(b))) : v));
    return stable(was) === stable(now);
  } catch (e) { return false; }
}

function useSuggestionNow({ live = false } = {}) {
  const S = guide.suggestion;
  if (!S) return false;
  // an option edited some other way and never saved (a saved option changed in the architect's schedule) is asked
  // about on the page itself: the first click warns and marks the button, the second goes ahead. The option this
  // suggestion wrote itself is the manager's own and is replaced without asking (17 Nov 2026: it was mistaken for
  // "edits that were never saved", so every change after a run needed a second Continue).
  // (26 Nov 2026, a manager's session: the manager's own answers to the questions counted as "edits never saved", and
  // the warning did not say what would be replaced.) Answers, the money in and the decision travel to the new option,
  // so they are not edits a derivation loses; what is left is said by name.
  const touched = !live && state.optionDirty && state.option && state.option !== guide.appliedOption
    && (state.optionId || state.option.storeys != null) && !onlyCarriedEdits();
  if (touched && !guide.confirmUse) {
    guide.confirmUse = true;
    renderGuide();
    const was = state.option.name || "the option on screen";
    setStatus(`“${was}” has figures you changed and did not save. Continue again to replace its figures with ${S.option && S.option.name ? `“${S.option.name}”` : "these"}; your answers, the money in and the decision are kept.`, "busy");
    return false;
  }
  guide.confirmUse = false;
  const opt = Object.assign(blankOption(state.site && state.site.id), JSON.parse(JSON.stringify(S.option)));
  applyCohousing(opt);     // a cohousing group's shared spaces and mix, chosen at 02, travel with the option
  for (const [k, label, kind] of GUIDE_FIELDS) {
    if (guide.mine[k] === undefined) continue;
    const raw = String(guide.mine[k]).trim();
    const v = kind === "text" ? (raw || null) : (raw === "" ? null : (kind === "int" ? parseInt(raw, 10) : shareFromScreen(k, Number(raw))));
    if (kind !== "text" && raw !== "" && !Number.isFinite(v)) { toast(`${label}: not a number.`, true); return false; }
    setPath(opt, k, v);
  }
  for (const [k, v] of Object.entries(guide.answers || {})) if ((ANSWERS[k] && ANSWERS[k].on === "option") || k === "program_brief") setPath(opt, k, v);
  if (guide.programs) opt.target_programs = guide.programs.slice();
  if (state.option && state.option.finance) opt.finance = Object.assign({}, state.option.finance);   // the money in survives a change of option
  if (state.option && state.option.decision_sought && !opt.decision_sought) opt.decision_sought = state.option.decision_sought;   // and the decision wanted
  if (!opt.rent_tiers_units || Object.values(opt.rent_tiers_units).every(v => v == null)) opt.rent_tiers_units = null;
  // only a figure actually typed counts as the manager's own; a blank Mine row is a blank, and the strip says what it costs
  const typed = GUIDE_FIELDS.filter(([k]) => guide.mine[k] !== undefined && String(guide.mine[k]).trim() !== "");
  const blank = GUIDE_FIELDS.filter(([k]) => ["storeys", "height_m", "gfa_m2"].includes(k) && getPath(opt, k) == null).map(([, label]) => label);
  const chosen = typed.length;
  opt.notes = (opt.notes || "") + (chosen ? ` ${chosen} figure${chosen === 1 ? "" : "s"} entered by the manager: ${typed.map(([, label]) => label).join(", ")}.` : "");
  // the name is a name: the candidate and how much of it is the manager's; the figures typed are listed in the notes
  // (17 Nov 2026: the name ran "…; rezoning path, storeys, height (m), floor area (m²), studios… entered by the
  // manager" across ten lines of the title block and cut off every run picker)
  // named so two options can be told apart in a list (25 Nov 2026, the third panel: every run read "Suggested,
  // funder-ready", printed twice in the title block); the manager can rename it at 03
  opt.name = defaultOptionName(opt, S, chosen, blank);
  state.optionId = null;
  state.option = opt;
  state.optionDirty = true;
  guide.suggestionUsed = true;
  guide.appliedOption = opt;
  $("#option-select").value = "__new__";
  renderForm($("#option-form"), OPTION_FIELDS, state.option, onOptionChange);
  $("#option-dirty").hidden = false;
  refreshSummary("option");
  markStale("the option");
  setStep(2);
  if (live) {
    setStatus(`The option changed after ${rev(state.run.run_id)}: the memo on screen is ${rev(state.run.run_id)}'s until the rules run again.${blank.length ? ` ${blank.join(", ")} ${blank.length === 1 ? "is" : "are"} blank.` : ""}`, "busy");
    return true;
  }
  if (blank.length) setStatus(`The option is set (${suggestionName(S)}${chosen ? `, with ${chosen} of your own figures` : ""}), but ${blank.join(", ").toLowerCase()} ${blank.length === 1 ? "is" : "are"} blank: the run will answer allowed and funders, say the money is unsure and draw the plate the setbacks leave. Enter ${blank.length === 1 ? "it" : "them"} at 02 for all four answers, or run as it stands.`, "busy");
  else setStatus(`03 Run: the option is set (${suggestionName(S)}${chosen ? `, with ${chosen} of your own figures` : ""}). Enter the money only you know, or leave it blank, then run the rules.`, "ok");
  return true;
}
