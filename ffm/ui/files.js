/* The site and option files: listing, choosing, blank ones, editing, Save asâ€¦, the stale band an edit raises over a
   memo, and the unsaved draft kept in sessionStorage. */

import { $, h, setStatus, toast } from "./core/util.js";
import { guide, PRELOAD_OPTION, PRELOAD_SITE, state } from "./core/state.js";
import { api, postJSON } from "./core/api.js";
import { CONSTRUCTION_TYPES, OPTION_FIELDS, SITE_FIELDS } from "./fields.js";
import {
  envelopeLive, refreshNeeds, refreshSummary, renderForm, setCollapsed, syncCards, unitsLive
} from "./schedule.js";
import { fillRunSelects, loadRuns, rev, runRules, syncRunButton } from "./runs.js";
import { renderQuiet } from "./memo/memo.js";
import { setCompareNote } from "./memo/changes.js";
import { enterOption, focusStage, renderGuide, stopOf } from "./route-stage.js";
import { pollIssues } from "./issue.js";
import { setStep } from "./modes.js";

/* Load the demo case: the committed site and its as-approved option, then 02 with the option in place. */
export async function loadDemo() {
  const first = state.sites.some(s => s.id === PRELOAD_SITE) ? PRELOAD_SITE : (state.sites[0] ? state.sites[0].id : null);
  if (!first) { toast("No saved site to load.", true); return; }
  state.optionId = PRELOAD_OPTION;
  state.sitePreloaded = false;        // asked for by name: it is the person's choice now
  $("#site-select").value = first;
  await selectSite(first);
  guide.lookup = null; guide.changing = false;
  guide.programs = state.option && state.option.target_programs ? state.option.target_programs.slice() : null;
  if (state.mode === "manager") { guide.step = 2; renderGuide(); focusStage(); enterOption(); }
  setStatus(`The demo case is loaded: ${state.site.address}, the option as approved by Council. Continue to the run, or start from another candidate.`, "ok");
}

/* rent_tiers_units: all three blank means "not stated" (null), which the engine reads as unsure. */
export function tidyOption(opt) {
  const t = opt.rent_tiers_units;
  if (t && typeof t === "object" && ["market", "rgi", "deep_subsidy"].every(k => t[k] == null)) opt.rent_tiers_units = null;
  if (opt.setbacks_m && typeof opt.setbacks_m === "object") {
    for (const k of ["front", "rear", "side"]) if (opt.setbacks_m[k] == null) opt.setbacks_m[k] = 0;
  }
  return opt;
}

function fillSelect(sel, items, current, extraLabel) {
  sel.innerHTML = "";
  for (const it of items) {
    const o = document.createElement("option");
    o.value = it.value; o.textContent = it.label;
    if (it.group) o.dataset.group = it.group;
    sel.appendChild(o);
  }
  const n = document.createElement("option");
  n.value = "__new__"; n.textContent = extraLabel;
  sel.appendChild(n);
  sel.value = current ?? "";
}

/* The page with no site on it, as it opens for a manager or an architect: the demo case that stood under a reader's
   page or the planner's map (main.js `sitePreloaded`) is put away when the person takes a role that works on a site,
   so they are asked for theirs. Nothing is lost: it was never edited (the caller checks) and is one click away. */
export async function clearPreloadedSite() {
  state.sitePreloaded = false;
  state.siteId = null; state.site = null; state.siteDirty = false;
  state.option = null; state.optionId = null; state.optionDirty = false;
  $("#site-select").value = "__new__";
  for (const id of ["#site-form", "#option-form"]) { const f = $(id); if (f) f.innerHTML = ""; }
  for (const id of ["#site-dirty", "#option-dirty"]) { const d = $(id); if (d) d.hidden = true; }
  guide.reading = null; guide.suggestion = null; guide.mine = {}; guide.answers = {}; guide.optionSeen = false; guide.suggestionUsed = false;
  guide.lookup = null; guide.changing = false; guide.step = 1;
  await loadRuns();
  fillRunSelects();
  renderGuide();
}

export function blankSite() {
  return { id: null, address: null, municipality: "City of Vancouver", zoning_district: null, site_area_m2: null, frontage_m: null, depth_m: null,
    in_former_community_vision_area: null, in_transit_oriented_area: null, toa_tier: null, frequent_bus_stop_within_400m: null,
    has_water_and_sewer: null, owner_type: null, owner: null, land_tenure_plan: null, keep_existing_buildings: null, existing_trees_on_site: [], street_trees: { count: null }, notes: null, sources: [] };
}

/* A new option is read as the site is (5 Dec 2026, the role pass: a developer's or a homeowner's blank option was a
   non-profit's social housing until 02 derived another): the site's reading_as where it has one (roles.js
   applyReading), else social housing by a non-profit, as First Read began. */
export function blankOption(siteId) {
  const ras = (state.site && state.site.reading_as) || {};
  const owned = !!ras.tenure && ras.tenure !== "social_housing";
  return { id: siteId ? `${siteId}-option` : null, site: siteId || null, name: null, proponent: null, proponent_type: owned ? (ras.proponent_type || "private") : "non_profit_society", developer_partner: null,
    tenure: ras.tenure || "social_housing", ...(ras.public_funding === false ? { public_funding: false } : {}),
    rezoning_path: null, storeys: null, height_m: null, gfa_m2: null, residential_gfa_m2: null, non_residential_gfa_m2: null,
    units: { studio: null, one_bed: null, two_bed: null, three_bed_plus: null }, rent_tiers_units: null, share_below_hils: null, max_rent_share_of_income: null,
    owner_type_at_completion: null, housing_agreement_years: null, accessible_units: null, below_market_unit_share: null, below_market_discount: null,
    site_control: null, parking_spaces: null, bicycle_spaces: null, replacement_trees_proposed: null,
    target_programs: ras.public_funding === false ? [] : state.rules.filter(r => r.layer === "E" && /chf|bcbuilds/.test(r.id)).map(r => r.id),
    floor_to_floor_m: 3.0, setbacks_m: { front: 0, rear: 0, side: 0 }, notes: null, sources: [] };
}

export async function loadSites() {
  state.sites = await api("/api/sites");
  fillSelect($("#site-select"), state.sites.map(s => ({ value: s.id, label: `${s.address || s.id} · ${s.zoning_district || "?"}` })), state.siteId, "New site…");
}

export async function selectSite(id) {
  if (id === "__new__") {
    state.siteId = null;
    state.site = blankSite();
    state.siteDirty = true;
  } else {
    state.siteId = id;
    state.site = await api(`/api/sites/${encodeURIComponent(id)}`);
    state.siteDirty = false;
  }
  // what the guide read belongs to the last site: cleared as soon as this one stands, not after the loads below. Loading
  // the options draws the page, which reads the new site; clearing it after them threw that reading away and read the
  // site a second time (9 Dec 2026, Kai: "selecting a site takes a hot second": two reads of about 0.9 s each on 375
  // Glen Drive in the browser's engine, and the building read twice after them)
  guide.reading = null; guide.suggestion = null; guide.mine = {}; guide.optionSeen = false;
  if (state.compareRun && !state.compareRun.startsWith((state.siteId || "") + "/")) { state.compareRun = null; setCompareNote(null); }   // a comparison never crosses sites
  renderForm($("#site-form"), SITE_FIELDS, state.site, onSiteChange);
  $("#site-dirty").hidden = !state.siteDirty;
  refreshSummary("site");
  setCollapsed("site", id !== "__new__" && state.mode !== "architect");
  await loadOptions();
  await loadRuns();
  fillRunSelects();
  setStep(state.step);
  renderGuide();
  pollIssues();
}

export function onSiteChange() {
  state.siteDirty = true;
  $("#site-dirty").hidden = false;
  refreshSummary("site");
  refreshNeeds($("#site-form"), SITE_FIELDS, state.site);
  markStale("the site");
  saveDraft();
  // what the lot allows may move with the change: read again, and the architect's limits redrawn once the typing stops
  // (5 Dec 2026, wish list piece 3)
  guide.readStale = true;
  clearTimeout(siteChangeTimer);
  if (state.mode === "architect" && !state.run) siteChangeTimer = setTimeout(() => { if (state.mode === "architect" && !state.run) renderQuiet(); }, 700);
}
let siteChangeTimer = 0;

/* Only the site's own options are offered (17 Nov 2026: the others were listed as "(other site)…", so choosing 375
   Glen Drive offered 998 E 19th Ave's). A site with no saved file yet (a lookup) has none: its option is new. */
export async function loadOptions() {
  const sid = state.siteId || (state.site && state.site.id) || "";
  state.options = sid ? await api(`/api/options?site=${encodeURIComponent(sid)}`) : [];
  // the option stays only if it is the site's own: a site switch takes the new site's first option, not the old site's
  const current = (state.optionId && state.options.some(o => o.id === state.optionId)) ? state.optionId : (state.options[0] ? state.options[0].id : "__new__");
  fillSelect($("#option-select"), state.options.map(o => ({ value: o.id, label: o.name })), current, "New option…");
  await selectOption(current);
}

export async function selectOption(id) {
  if (id === "__new__") {
    state.optionId = null;
    state.option = blankOption(state.site && state.site.id);
    state.optionDirty = true;
  } else {
    state.optionId = id;
    state.option = await api(`/api/options/${encodeURIComponent(id)}`);
    state.optionDirty = false;
  }
  // the option as its file holds it, to tell the manager's answers (carried into any option derived next) from edits a
  // derivation would lose (guide.js useSuggestionNow; 26 Nov 2026, a manager's session)
  state.optionAsSaved = id === "__new__" ? null : JSON.stringify(state.option);
  renderForm($("#option-form"), OPTION_FIELDS, state.option, onOptionChange);
  $("#option-dirty").hidden = !state.optionDirty;
  refreshSummary("option");
  setCollapsed("option", id !== "__new__" && state.mode !== "architect");
  renderQuiet();
  setStep(state.step);
}

export function onOptionChange(key) {
  state.optionDirty = true;
  $("#option-dirty").hidden = false;
  // the construction type sets the floor to floor (5 Dec 2026, the wish list's building model): the type's placeholder,
  // which the Option schedule then shows and a person can change; the storeys it allows are the memo's to test
  if (key === "construction_type" && state.option) {
    const t = CONSTRUCTION_TYPES.find(([k]) => k === state.option.construction_type);
    if (t && Number(state.option.floor_to_floor_m) !== t[3]) {
      state.option.floor_to_floor_m = t[3];
      renderForm($("#option-form"), OPTION_FIELDS, state.option, onOptionChange);
      setStatus(`${t[1]}: the floor to floor is now ${t[3].toFixed(1)} m, the type's placeholder; ${t[2] ? `up to ${t[2]} storeys` : "no storey limit from the type"}. Run to see it in the memo.`, "info");
    }
  }
  refreshSummary("option");
  refreshNeeds($("#option-form"), OPTION_FIELDS, state.option);
  markStale("the option");
  saveDraft();
  if (key && key.startsWith("units.")) {
    const live = $('[data-live="units"]');
    if (live) live.innerHTML = unitsLive(state.option);
  }
  if (!key || ["storeys", "height_m", "floor_to_floor_m", "gfa_m2"].includes(key) || key.startsWith("setbacks_m.")) {
    const live = $('[data-live="envelope"]');
    if (live) live.innerHTML = envelopeLive(state.option);
  }
}

/* Save as… opens an inline id field under the card (no browser prompt, which some browsers do not have); Save
   writes it, and an id that already exists comes back as a 409 the strip reports (15 Nov 2026). */
export function saveAs(kind) {
  const obj = kind === "site" ? state.site : state.option;
  if (!obj) return;
  const box = $(`#save-${kind}-inline`);
  const open = box.hidden;
  box.hidden = !open;
  $(`#save-${kind}`).setAttribute("aria-expanded", String(open));
  if (open) {
    const idEl = $(`#save-${kind}-id`);
    idEl.value = obj.id && obj.id !== "__new__" ? obj.id : (kind === "option" && state.site ? `${state.site.id || "site"}-${String(obj.name || guide.candidate || "option").toLowerCase().split(/[;,]/)[0].trim().replace(/[^a-z0-9._-]+/g, "-")}` : "");
    if (kind === "option") $("#save-option-name").value = obj.name || "";
    idEl.focus();
  }
}

/* Writes the site or the option as a file; true when it did. The id (and an option's name) come from the inline
   fields under the schedule, or from the caller (the manager's card at 01 has its own). */
export async function saveNow(kind, given = null) {
  const obj = kind === "site" ? state.site : tidyOption(state.option);
  if (!obj) return false;
  const idEl = $(`#save-${kind}-id`);
  const id = given ? given.id : idEl.value;
  if (!id || !id.trim()) { toast("Give the file an id first.", true); if (!given) idEl.focus(); return false; }
  const clean = id.trim().toLowerCase().replace(/[^a-z0-9._-]+/g, "-");
  const body = Object.assign({}, obj, { id: clean });
  if (kind === "option") {
    body.name = ((given ? given.name : $("#save-option-name").value) || "").trim() || obj.name || clean;
    // the option names its site, so it stays that site's whatever its id (17 Nov 2026)
    const sid = state.siteId || (state.site && state.site.id) || obj.site || null;
    if (sid) body.site = sid;
  }
  try {
    const r = await postJSON(kind === "site" ? "/api/sites" : "/api/options", body);
    if (r.downloaded) {
      obj.id = clean;
      toast(`Downloaded ${r.file}. Put it in the ${kind}s/ folder of the repository to keep it.`);
      return true;
    }
    toast(`Saved ${kind}s/${r.file}`);
    obj.id = clean;
    if (kind === "site") {
      state.siteDirty = false; $("#site-dirty").hidden = true;
      await loadSites(); state.siteId = clean; $("#site-select").value = clean;
      renderForm($("#site-form"), SITE_FIELDS, state.site, onSiteChange);
    } else {
      state.optionDirty = false; $("#option-dirty").hidden = true;
      state.optionId = clean;
      state.optionAsSaved = JSON.stringify(state.option);
      const sid = state.siteId || (state.site && state.site.id) || "";
      state.options = sid ? await api(`/api/options?site=${encodeURIComponent(sid)}`) : [];
      fillSelect($("#option-select"), state.options.map(o => ({ value: o.id, label: o.name })), clean, "New option…");
      renderForm($("#option-form"), OPTION_FIELDS, state.option, onOptionChange);
    }
    $(`#save-${kind}-inline`).hidden = true;
    $(`#save-${kind}`).setAttribute("aria-expanded", "false");
    saveDraft();
    return true;
  } catch (e) {
    toast(e.message, true);
    return false;
  }
}

/* An edit to the site, the option or the money after a run leaves the answers on screen out of date: a band over the
   memo says so, and Issue waits for a new run. runRules and openRun clear it. The rules date is not an edit: a date
   off the memo's own is said in its title block and on Run again (26 Nov 2026). */
export function markStale(what) {
  if (!state.run || state.runStale) { if (state.run) syncStaleBand(); return; }
  state.runStale = what || "the inputs";
  syncStaleBand();
  // the status line says so once, at the change that left the memo out of date (20 Nov 2026: a three-state answer
  // after a run changed nothing on screen but the band); a caller with more to say writes after this
  const r = rev(state.run.run_id), w = state.runStale;
  setStatus(`${w.charAt(0).toUpperCase() + w.slice(1)} changed after ${r}: the memo on screen is ${r}'s until the rules run again (${state.mode === "manager" ? "Run again, in the top bar" : "Run the rules"}).`, "busy");
}

export function syncStaleBand() {
  const memo = $("#memo");
  if (!memo) return;
  let band = $("#stale-band", memo);
  const stale = !!(state.run && state.runStale);
  syncRunButton();   // the manager's Run again is live exactly while the memo is out of date
  // the top bar's Issue reads the same state (syncRunButton calls syncIssueButton): it says "Run again first" while stale
  if (!stale) { if (band) band.remove(); return; }
  // a card brought over the memo (the manager's route) holds the pane: the band waits for the memo, which draws it
  if (memo.classList.contains("stage-on")) return;
  if (!band) { band = document.createElement("div"); band.id = "stale-band"; band.className = "card stale-band"; band.setAttribute("role", "status"); memo.prepend(band); }
  band.innerHTML = `<b>${h(state.runStale[0].toUpperCase() + state.runStale.slice(1))} changed after ${h(rev(state.run.run_id))}.</b> The answers and the drawings below are ${h(rev(state.run.run_id))}'s. <button type="button" class="btn btn-primary btn-small" id="stale-run">Run the rules again</button>`;
  $("#stale-run", band).addEventListener("click", runRules);
}

/* The guide's state and the unsaved site and option are kept in this tab's session storage, so a refresh offers to
   resume rather than starting from nothing. */
const DRAFT_KEY = "ffm.draft";

let draftTimer = null;

export function saveDraft() {
  clearTimeout(draftTimer);
  draftTimer = setTimeout(() => {
    try {
      // nothing to keep yet: the draft already in the tab stays, so the blank stage's "Resume where you were" still has
      // it to resume (20 Nov 2026: the blank page's first render removed it ~400 ms after a reload, and Resume threw on
      // null). Start fresh (discardDraft) is what removes it.
      if (state.mode !== "manager" || (!state.site && !guide.lookup)) return;
      const d = { version: 3, saved_at: new Date().toISOString(), as_of: $("#as-of").value, siteId: state.siteId, site: state.siteId ? null : state.site, siteDirty: state.siteDirty,
        optionId: state.optionId, option: state.optionId ? null : state.option, optionDirty: state.optionDirty,
        guide: { step: guide.step, address: guide.address, way: guide.way, programs: guide.programs, candidate: guide.candidate, mine: guide.mine, answers: guide.answers,
                 lookup: guide.lookup, suggestion: guide.suggestion, suggestionUsed: guide.suggestionUsed, reading: guide.reading, optionSeen: !!guide.optionSeen } };
      sessionStorage.setItem(DRAFT_KEY, JSON.stringify(d));
    } catch (e) { /* storage off or full: the draft is not kept */ }
  }, 400);
}

export function readDraft() {
  try { const d = JSON.parse(sessionStorage.getItem(DRAFT_KEY) || "null"); return d && (d.site || d.siteId || (d.guide && d.guide.lookup)) ? d : null; } catch (e) { return null; }
}

export async function resumeDraft(d) {
  if (!d) {
    // the tab's storage was cleared under the offer (another tab, the browser): say so and offer the blank stage again
    setStatus("There is nothing left to resume in this tab: start with the site.", "info");
    renderGuide();
    return;
  }
  if (d.as_of) $("#as-of").value = d.as_of;
  if (d.siteId && state.sites.some(s => s.id === d.siteId)) { $("#site-select").value = d.siteId; await selectSite(d.siteId); }
  else if (d.site) {
    state.siteId = null; state.site = d.site; state.siteDirty = !!d.siteDirty;
    $("#site-select").value = "__new__";
    renderForm($("#site-form"), SITE_FIELDS, state.site, onSiteChange);
    $("#site-dirty").hidden = !state.siteDirty;
    refreshSummary("site");
    await loadOptions(); await loadRuns(); fillRunSelects();
  }
  if (d.optionId && state.options.some(o => o.id === d.optionId)) { $("#option-select").value = d.optionId; await selectOption(d.optionId); }
  else if (d.option) {
    state.optionId = null; state.option = d.option; state.optionDirty = !!d.optionDirty;
    $("#option-select").value = "__new__";
    renderForm($("#option-form"), OPTION_FIELDS, state.option, onOptionChange);
    $("#option-dirty").hidden = !state.optionDirty;
    refreshSummary("option");
  }
  Object.assign(guide, d.guide || {});
  guide.busy = {};
  guide.step = d.version === 3 ? (guide.step || 1) : stopOf(guide.step);   // a draft from the seven-stop guide
  guide.optionSeen = !!guide.optionSeen || guide.step >= 2;   // a draft from before the flag: past 01 means 02 was seen
  if (!guide.mine) guide.mine = {};
  syncCards();
  renderGuide();
  focusStage();
  setStatus(`Resumed where you were: ${state.site ? (state.site.address || state.site.id) : "a lookup"}, at 0${guide.step || 1}.`, "ok");
}

export function discardDraft() {
  try { sessionStorage.removeItem(DRAFT_KEY); } catch (e) { /* fine */ }
}
