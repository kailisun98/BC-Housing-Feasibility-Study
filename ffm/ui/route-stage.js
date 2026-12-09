/* The manager's route and stage. Flow 1 in docs/user-flows.md, laid out by docs/ui-route-and-stage.md (16 Nov 2026;
   before, a seven-stop accordion down the rail with the Site and Option forms under it, while what each stop found
   landed in the other column). The left column is the route: three read-only rows, each a stop with its decision
   once made. The memo pane is the stage: one card, the current stop's input above what it found. 01 The site: an
   address or a saved site, the parcel on the map, then what the open data could not tell. 02 The option: the
   programs, what the site allows, a candidate and its four figures, what the rules leave to the manager. 03 Run:
   the money in, then the rules. After a run the memo takes the pane and the route folds; a route row brings its
   card back over the memo. progress() is the one source for what is decided; `guide` (core/state.js) holds the
   route. The engine does every derivation (ffm/suggest.py); this only asks and shows. The stage's map is Leaflet,
   loaded only when a site is on the stage. The route's actions (look up, read, derive) are guide.js. */

import { briefEditor, wireBriefEditor } from "./brief.js";
import {
  $, $$, cap, fmtNum, getPath, h, keyWords, marked, pill, scrollBehavior, setPath, setStatus, toast, todayISO
} from "./core/util.js";
import { archClient, guide, state } from "./core/state.js";
import { loadScript } from "./core/engine.js";
import {
  ANSWERS, appliesHere, cd1Of, cornerStreets, districtOf, fieldOf, FINANCE_FIELDS, GUIDE_FIELDS, hasPart, isShare, OPERATING_FIELDS, OPTION_FIELDS,
  optWord, shareFromScreen, shareToScreen, SITE_FIELDS, STAFF_ROLES
} from "./fields.js";
import { renderClaude } from "./claude.js";
import { optionSummary, refNow, renderForm } from "./schedule.js";
import {
  discardDraft, loadDemo, markStale, onOptionChange, onSiteChange, readDraft, resumeDraft, saveDraft, saveNow,
  selectOption, selectSite
} from "./files.js";
import { byRev, dateMovedFrom, openRun, rev, runName, runRules, syncRunButton } from "./runs.js";
import { dateWords, placeRunTools, renderMemo, renderQuiet } from "./memo/memo.js";
import { money, MONEY_QUESTION } from "./memo/answers.js";
import { tok } from "./figures/common.js";
import {
  DERIVES, fallsShort, guideAdjoin, guideAdjoinLot, guideLookup, guideNeighbours, guideReadSite, guideTestDistrict, guideSuggest, guideUseSite, onlyCarriedEdits, suggestionName, suggestionWord, useSuggestion
} from "./guide.js";
import { schedulesShown, showInputs } from "./modes.js";
import { applyCohousing, cohousingBlock, placeShared, wireCohousing } from "./cohousing.js";
import { moneyViewFor, roleProfile, roleSkips } from "./roles.js";
import { lotPlansControl, lotPlansWords, plansKeepingOne, plansWith, syncHouses } from "./lots.js";
import { pickHtml, placePick, wirePick } from "./site-map.js";
import { renderArchitect } from "./architect.js";

/* A parcel's shape in a manager's words, without the classifier's figures. */
const shapeWords = shape => shape.class === "rectangle" ? "a rectangle"
  : String(shape.note || cap(String(shape.class || "").replace(/_/g, " "))).replace(/\s*\([^)]*\)/g, "").replace(/,\s*[\d,.]+ m2\b.*$/, "").replace(/\.$/, "") + (shape.class !== "near_rectangle" ? "; the massing follows the polygon" : "");

/* The programs' published terms, from the rule files themselves (the version in force on the as-of date). */
function stagePrograms(ids) {
  const rules = state.rules.filter(r => r.layer === "E" && ids.includes(r.id));
  if (!rules.length) return `<p class="quiet">No program chosen: the funders' answer will list every program as information.</p>`;
  // the file's keys and codes in words (17 Nov 2026: "non_profit_society, housing_cooperative", "rgi 50%",
  // "Min lease years nominal")
  const human = k => keyWords(k.replace(/_cad(_\d{4}_\d{2})?$/, " ($)").replace(/_m2$/, " (m²)"));
  const val = v => typeof v === "boolean" ? (v ? "yes" : "no") : Array.isArray(v) ? v.map(val).join(", ") : (v && typeof v === "object" ? Object.entries(v).map(([k, x]) => `${keyWords(k)} ${typeof x === "number" && x <= 1 ? Math.round(x * 100) + "%" : fmtNum(x)}`).join(" / ") : (typeof v === "number" ? (v <= 1 && String(v).includes(".") ? Math.round(v * 100) + "%" : fmtNum(v)) : String(v).replace(/_/g, " ")));
  return rules.map(r => {
    const p = r.params || {}, s = r.source || {};
    const rows = Object.entries(p).filter(([k, v]) => !["status", "submission", "criteria_note"].includes(k) && v !== null && v !== undefined && typeof v !== "string").slice(0, 7)
      .map(([k, v]) => `<div><dt>${h(cap(human(k)))}</dt><dd>${h(val(v))}</dd></div>`).join("");
    return `<div class="stage-program">
      <h3>${h(r.title)} <span class="cont">· ${h(r.jurisdiction)} · in force from ${h(r.version_effective_from || "—")}</span></h3>
      <dl class="found-site terms">${rows}${p.status ? `<div><dt>Status</dt><dd class="cont">${h(p.status)}</dd></div>` : ""}</dl>
      <p class="stage-src">${s.url ? `<a href="${h(s.url)}" target="_blank" rel="noopener">${h(s.title || s.url)}</a>` : h(s.title || "")}${s.section ? ` <span class="cont">· ${h(s.section)}</span>` : ""}</p>
    </div>`;
  }).join("");
}

/* The assumptions the pro-forma reads, from layer F as it stands on the as-of date, each with its source. */
function stageMoney() {
  const F = state.rules.filter(r => r.layer === "F");
  const fin = (state.option && state.option.finance) || {};
  return `<dl class="found-site stage-money">
      <div><dt>Yours</dt><dd>land ${fin.land_cost_cad != null ? "$" + fmtNum(fin.land_cost_cad) : "<i>blank</i>"} · equity ${fin.equity_cad != null ? "$" + fmtNum(fin.equity_cad) : "<i>blank</i>"} · other grants ${fin.other_grants_cad != null ? "$" + fmtNum(fin.other_grants_cad) : "<i>blank</i>"}</dd></div>
    </dl>
    <ul class="stage-assumptions">${F.map(r => `<li><b>${h(r.title)}</b>${(r.source || {}).placeholder ? ' <span class="ph-tag">placeholder</span>' : ""}<div class="cont">${h((r.params || {}).summary || "")}</div><div class="stage-src">${(r.source || {}).url ? `<a href="${h(r.source.url)}" target="_blank" rel="noopener">${h(r.source.title)}</a>` : h((r.source || {}).title || "")}</div></li>`).join("")}</ul>`;
}

/* The parcel on an OpenStreetMap map (Leaflet from a CDN, OSM tiles, loaded only when a site is on the stage). */
const LEAFLET_JS = "https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.min.js";

const LEAFLET_CSS = "https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.min.css";

// the files' own hashes (cdnjs publishes the same): a changed file on the CDN is refused, not run
const LEAFLET_JS_SRI = "sha512-puJW3E/qXDqYp9IfhAI54BJEaWIfloJ7JWs7OeD5i6ruC9JZL1gERT1wjtwXFlh7CjE7ZJ+/vcRZRkIYIb6p4g==";

const LEAFLET_CSS_SRI = "sha512-h9FcoyWjHcOcmEVkxOfTLnmZFWIH0iZhZT1H2TbOq55xssQGEJHEaIm+PgoUaZbRvQTNTluNOEfb1ZRy6D3BOw==";

let leafletPromise = null;

export function loadLeaflet() {
  if (window.L) return Promise.resolve();
  if (leafletPromise) return leafletPromise;
  leafletPromise = new Promise((resolve, reject) => {
    if (!document.querySelector(`link[href="${LEAFLET_CSS}"]`)) { const l = document.createElement("link"); l.rel = "stylesheet"; l.href = LEAFLET_CSS; l.integrity = LEAFLET_CSS_SRI; l.crossOrigin = "anonymous"; document.head.appendChild(l); }
    loadScript(LEAFLET_JS, LEAFLET_JS_SRI).then(resolve, reject);
  });
  return leafletPromise;
}

async function mountStageMap(site, box = $("#stage-map")) {
  if (!box || !site) return;
  // a link that names a memo opens it over this stage: Leaflet and its tiles wait until the stage is what stays on
  // screen (24 Nov 2026: a ?run= link loaded Leaflet and 12 tiles for a map the memo replaced within a second)
  if (new URLSearchParams(location.search).has("run") && !state.run && !state.runLinkFailed) return;
  const ring = site.parcel && site.parcel.polygon_lonlat;
  const c = (site.lookup && site.lookup.center) || (site.osm && site.osm.center) || ((site.context || {}).center) || null;
  if (!ring && !c) { box.innerHTML = `<p class="help">No coordinates for this site: look it up by address to place it on the map.</p>`; return; }
  try { await loadLeaflet(); } catch (e) { box.innerHTML = `<p class="help">The map could not load (${h(e.message)}); the plan still draws the lot.</p>`; return; }
  if (!box.isConnected) return;   // the card was drawn again while Leaflet loaded
  box.innerHTML = "";
  const map = L.map(box, { zoomControl: true, attributionControl: true, scrollWheelZoom: false });
  box._map = map;   // the stage keeps this map across re-renders of its card while the parcel is the same
  L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", { maxZoom: 19, attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors' }).addTo(map);
  if (ring && ring.length >= 3) {
    const latlngs = ring.map(p => [p[1], p[0]]);
    // the parcel in the signal blue of the proposed mass, the one colour on a half-tone map (brand.css)
    const poly = L.polygon(latlngs, { color: tok("--c-envelope-line", "#2a6fb8"), weight: 1.6, fillColor: tok("--c-envelope", "#3c8cdc"), fillOpacity: 0.28 }).addTo(map);
    poly.bindTooltip(`${site.address || site.id} · ${site.site_area_m2 ? fmtNum(site.site_area_m2) + " m²" : "parcel"}`);
    map.fitBounds(poly.getBounds().pad(0.6));
  } else {
    map.setView([c.lat, c.lon], 17);
    L.circleMarker([c.lat, c.lon], { radius: 6, color: tok("--c-envelope-line", "#2a6fb8"), fillColor: tok("--c-envelope", "#3c8cdc"), fillOpacity: 0.5 }).addTo(map);
  }
  setTimeout(() => map.invalidateSize(), 50);
  if (box.dataset.near === "1" && ring && ring.length >= 3) paintNeighbours(map, site, box);
}

/* The lots that share a lot line with the chosen site, on its map (5 Dec 2026, the wish list's piece 5): each outlined,
   its civic number on it, and a press adds it to the site (guideAdjoinLot). The list under the adjoining-lot field
   offers the same lots as buttons, for a keyboard and a screen reader. */
async function paintNeighbours(map, site, box) {
  const sig = box.dataset.sig;
  const N = await guideNeighbours(site, sig);
  if (box._map !== map || box.dataset.sig !== sig) return;    // the map was drawn again for another outline meanwhile
  refreshNear();
  if (box._nearGroup) { map.removeLayer(box._nearGroup); box._nearGroup = null; }
  if (!N || !N.list || !N.list.length) return;
  const group = L.featureGroup(), lots = [];
  N.list.forEach((n, i) => {
    const latlngs = n.polygon_lonlat.map(p => [p[1], p[0]]);
    const lot = L.polygon(latlngs, { className: "stage-near-lot", bubblingMouseEvents: false });
    lot.bindTooltip(`<b>${h(shortAddress(n.address) || "A lot with no civic number")}</b> · ${h(fmtNum(n.area_m2))} m²${n.district ? ` · ${h(n.district)}` : ""}<br>Press to add it to the site`, { sticky: true });
    lot.on("click", () => guideAdjoinLot(n));
    lot.addTo(group);
    lots.push(lot);
    if (n.civic_number) L.circleMarker([n.centre.lat, n.centre.lon], { radius: 0, stroke: false, fill: false, interactive: false })
      .bindTooltip(h(String(n.civic_number)), { permanent: true, direction: "center", className: "stage-near-n", interactive: false }).addTo(group);
  });
  group.addTo(map);
  box._nearGroup = group;
  box._near = lots;
  // the view widens to take them in, where the parcel's own framing left one out
  const all = group.getBounds();
  if (all.isValid() && !map.getBounds().contains(all)) map.fitBounds(all.extend(map.getBounds()).pad(0.05));
}

const shortAddress = a => String(a || "").replace(/,\s*Vancouver.*$/i, "").trim();

/* The lots beside the site as buttons, under the adjoining-lot field: what guide.neighbours holds for this outline. */
function nearHtml(site) {
  const has = site && site.parcel && site.parcel.polygon_lonlat;
  if (!has) return `<div class="lots-near" id="stage-near" hidden></div>`;
  const N = guide.neighbours;
  const help = t => `<div class="lots-near" id="stage-near"><p class="help">${t}</p></div>`;
  if (!N || N.sig !== mapSig(site) || N.busy) return help("Finding the lots that share a lot line with it, to press on the map…");
  if (N.error) return help(`The lots beside it could not be read (${h(N.error)}); type the next lot's address above.`);
  if (!N.list.length) return help("No other parcel in the City's data shares a lot line with it.");
  const here = String(site.zoning_district || "").toUpperCase();
  const busy = !!guide.busy.adjoin;
  return `<div class="lots-near" id="stage-near">
      <span class="lots-near-h" id="stage-near-h">Or press a lot beside it, on the map or here:</span>
      <span class="lots-near-list" role="group" aria-labelledby="stage-near-h">${N.list.map((n, i) => {
        const other = here && n.district && n.district.toUpperCase() !== here;
        return `<button type="button" class="btn btn-quiet btn-small near-lot" data-adjoin-lot="${i}"${busy ? " disabled" : ""}>${h(shortAddress(n.address) || "A lot with no civic number")}<span class="cont"> · ${h(fmtNum(n.area_m2))} m²${n.district ? ` · ${h(n.district)}` : ""}</span>${other ? `<span class="near-other"> another district</span>` : ""}</button>`;
      }).join("")}</span>
    </div>`;
}

/* The list drawn again once the lots arrive, without drawing the card again (a half-typed address keeps its caret). */
function refreshNear() {
  const el = $("#stage-near");
  if (!el || !state.site) return;
  el.outerHTML = nearHtml(state.site);
  wireNear($("#stage-near"));
}

function wireNear(root) {
  if (!root) return;
  const N = guide.neighbours;
  const lit = (i, on) => { const m = $("#stage-map"), lot = m && m._near && m._near[i], el = lot && lot.getElement(); if (el) el.classList.toggle("on", on); };
  $$("[data-adjoin-lot]", root).forEach(b => {
    const i = Number(b.dataset.adjoinLot);
    b.addEventListener("click", () => { if (N && N.list && N.list[i]) guideAdjoinLot(N.list[i], true); });
    b.addEventListener("mouseenter", () => lit(i, true));
    b.addEventListener("mouseleave", () => lit(i, false));
    b.addEventListener("focus", () => lit(i, true));
    b.addEventListener("blur", () => lit(i, false));
  });
}

const GUIDE_STOPS = [
  { n: 1, title: "The site", what: "An address, or a saved site" },
  { n: 2, title: "The option", what: "What goes on the site" },
  { n: 3, title: "Run", what: "The money in, then the rules" },
];

/* A draft or a link from before 16 Nov 2026 counted seven stops; they fold into the three. */
export const stopOf = n => (!n || n <= 1 ? 1 : n <= 4 ? 2 : 3);

const CHECK_SVG = `<svg class="route-check" viewBox="0 0 16 16" aria-hidden="true"><path d="M3.5 8.4 6.6 11.3 12.5 4.9"/></svg>`;

/* What a rule asks of the site before the run, in a word that is not a status: it applies, it waits on the option's
   figures, or it does not apply here. The status pills and their verdicts belong to the memo. Pure. */
const READING_MARK = { not_applicable: ["not here", "rm-not"], uncertain: ["needs your figures", "rm-needs"] };
const readingMark = s => { const [w, c] = READING_MARK[s] || ["applies", "rm-applies"]; return `<span class="rmark ${c}">${w}</span>`; };

/* What is decided so far. The manager's option counts once it is a saved one, a used suggestion, or the option of a
   run; the architect's whenever there is one to run. Run, the route and the status line all read this. */
export function progress() {
  const site = !!(state.site && (state.siteId || state.site.zoning_district || state.site.address));
  // a saved site brings its first saved option with it: the manager's 02 counts it only once they have been to 02
  // (24 Nov 2026: row 02 wore its check mark while the manager was still at 01)
  const saved = !!state.optionId && (state.mode !== "manager" || !!guide.optionSeen);
  const option = !!(state.option && (saved || guide.suggestionUsed || state.run
    || (state.mode !== "manager" && (state.option.storeys != null || state.option.gfa_m2 != null))));
  return { site, option, run: !!state.run };
}

/* The run on screen, the stop on screen, or both: a card brought over a memo by a route row. */
export const stageShown = () => (state.mode === "manager" && (!state.run || guide.over)) || sitePick();

/* An architect with no site chosen is asked for one (1 Dec 2026, Kai: "it should prompt the architect to select
   site/sites if none have been chosen so far"; before, the demo case stood in). The stage shows its first stop only:
   the address, the parcel to check, what the open data could not tell, and the lots that adjoin. It stays until they
   continue (`guide.pickingSite`), then the schedules and the quiet memo take over as before. */
/* Since 7 Dec 2026 the architect's whole way to a read is one guided flow on the drawing (architect.js; Kai: "too many
   steps right now with two step 1s", "build the questions into the main flow"): the stage is theirs until the rules
   have run, whether or not a site is chosen. `guide.everyInput` is the way out to the Site and Option schedules. */
export const sitePick = () => state.mode === "architect" && !state.run && !guide.everyInput;

export function ruleTitle(id) {
  const r = state.rules.find(x => x.id === id);
  return r ? r.title : id;
}

/* The rule stack's outright schedule for a district, or null: RM-1, RT-3, RM-4 read from the schedules; others entered
   unverified; a CD-1 site's own by-law, matched on its CD-1 number (`cd1`, the site's cd1_bylaw_number) and no other. */
export function scheduleFor(district, cd1) {
  const d = String(district || "").toUpperCase();
  if (!d) return null;
  return state.rules.find(r => r.check === "district_outright_fsr" && !(r.applies_to_districts || []).includes("*") && appliesHere(r, d, cd1)) || null;
}

/* What to say beside the district: the schedule in the rules (verified or not), or the CD-1 by-law, or that a rough
   envelope stands in and the architect confirms it. The manager is not asked to read a schedule in. */
function districtWords(site) {
  const d = site.zoning_district; if (!d) return "";
  const cd1 = cd1Of(d, site.cd1_bylaw_number);
  const r = scheduleFor(d, cd1);
  const what = cd1 ? `CD-1 (${h(cd1)})'s by-law` : "its schedule";
  if (r) return r.source && r.source.verified === false ? ` <span class="cont warn-text">· ${what} is in the rules, entered unverified; the architect confirms the figures</span>` : ` <span class="cont">· ${cd1 ? `${what} is in the rules` : "schedule in the rules"}</span>`;
  if (cd1) return ` <span class="cont warn-text">· a site-specific district: ${what} is not in the rules, so a rough envelope stands in; the architect confirms it</span>`;
  if (/^CD-1/i.test(d)) return ` <span class="cont warn-text">· a site-specific district with no CD-1 number recorded, so no by-law can be matched: a rough envelope stands in; the architect confirms it</span>`;
  return ` <span class="cont warn-text">· no ${h(d)} schedule in the rules: a rough envelope stands in; the architect confirms it</span>`;
}

/* The focused control survives a re-render of the card: the thing the reader was on is found again by what it is. */
function focusKeyOf(el, root) {
  if (!el || !root || !root.contains(el)) return null;
  if (el.id) return `#${el.id}`;
  const row = el.closest(".sg-row");
  if (el.dataset.answer) return el.dataset.value !== undefined ? `[data-answer="${el.dataset.answer}"][data-value="${el.dataset.value}"]` : `[data-answer="${el.dataset.answer}"]`;
  if (row && el.dataset.pick) return `.sg-row[data-key="${row.dataset.key}"] [data-pick="${el.dataset.pick}"]`;
  if (row && el.classList.contains("sg-input")) return `.sg-row[data-key="${row.dataset.key}"] .sg-input`;
  if (el.dataset.cand) return `.cands [data-cand="${el.dataset.cand}"]`;
  if (el.dataset.fig) return `[data-fig="${el.dataset.fig}"]`;
  if (el.classList.contains("guide-program")) return `.guide-program[value="${el.value}"]`;
  return null;
}

/* The route and the stage together; every change in the flow comes through here. */
export function renderGuide() {
  renderRoute();
  if (stageShown()) renderStage();
  syncRunButton();
  saveDraft();
}

// ---- the route

function siteLine(s) {
  if (!s) return "";
  const dims = s.frontage_m != null && s.depth_m != null ? `${fmtNum(s.frontage_m)} × ${fmtNum(s.depth_m)} m` : (s.site_area_m2 ? `${fmtNum(s.site_area_m2)} m²` : "");
  return [String(s.address || s.id || "a site").split(",")[0], s.zoning_district, dims].filter(Boolean).join(" · ");
}

function optionLine(o) {
  if (!o) return "";
  const homes = Object.values(o.units || {}).reduce((t, v) => t + (Number(v) || 0), 0);
  // the option's name first, then its figures: "Funder-ready · 6 storeys · 98 homes" (26 Nov 2026)
  const bits = [guide.suggestion && !state.optionId ? suggestionWord(guide.suggestion) : (o.name ? String(o.name).split(/[;,:·]/)[0].trim() : ""),
    o.storeys != null ? `${o.storeys} storeys` : "", homes ? `${homes} homes` : ""];
  return bits.filter(Boolean).join(" · ") || "an option";
}

/* Row 02 before an option is decided (26 Nov 2026: it fell back to "What goes on the site" with a suggestion on the
   card): the derivation under way, the suggestion as it stands, or the figure Continue waits for. "" before 01 is
   done, so the row keeps its own words. */
function optionPending() {
  if (!progress().site) return "";
  if (guide.busy.suggest) return `Deriving the ${guide.candidate || "funder-ready"} option…`;
  const S = guide.suggestion;
  if (!S || guide.suggestionUsed) return "";
  const o = stageOptionNow();
  if (!o) return "";
  const probs = figureProblems(o, S);
  if (probs.length) return { text: `Waits for ${probs[0].split(" (")[0]}`, warn: true };
  const homes = Object.values(o.units || {}).reduce((t, v) => t + (Number(v) || 0), 0);
  return `Suggested: ${[suggestionWord(S), o.storeys != null ? `${o.storeys} storeys` : "", homes ? `${homes} homes` : ""].filter(Boolean).join(" · ")}`;
}

export function renderRoute() {
  const el = $("#guide");
  if (!el) return;
  // the route is the manager's column, unless its view is Every input (the schedules, modes.js)
  if (state.mode !== "manager" || schedulesShown()) { el.hidden = true; return; }
  el.hidden = false;
  const p = progress();
  const cur = stageShown() ? (guide.step || 1) : 0;
  const done = { 1: p.site, 2: p.option, 3: p.run };
  const open = { 1: true, 2: p.site, 3: p.site && p.option };
  const sum = { 1: p.site ? siteLine(state.site) : "", 2: p.option ? optionLine(state.option) : optionPending(), 3: p.run ? `${rev(state.run.run_id)} · rules as of ${dateWords(state.run.as_of)}` : "" };
  // each stop's line before it is decided, and the line after the stops, in the role's own words (roles.js `route`)
  const own = (roleProfile() || {}).route || {};
  const rows = GUIDE_STOPS.map(s => {
    const here = cur === s.n;
    const line = sum[s.n] && typeof sum[s.n] === "object" ? sum[s.n] : { text: sum[s.n] || own[s.n] || s.what };
    return `<li><button type="button" class="route-row${here ? " current" : ""}${done[s.n] ? " done" : ""}" data-stop="${s.n}"${here ? ' aria-current="step"' : ""}${open[s.n] ? "" : " disabled"}>
      <span class="route-n">${done[s.n] && !here ? `${CHECK_SVG}<span class="sr-only">done:</span>` : `0${s.n}`}</span>
      <span class="route-t">${h(s.title)}</span>
      <span class="route-s${line.warn ? " route-wait" : ""}">${h(line.text)}</span>
    </button></li>`;
  }).join("");
  const tail = state.run
    ? `<button type="button" class="route-memo${cur === 0 ? " current" : ""}"${cur === 0 ? ' aria-current="page"' : ""}><span class="route-n">${h(rev(state.run.run_id))}</span><span class="route-t">The memo</span></button>`
    : `<p class="route-then">${h(own.then || "Then the memo: the four answers, the PDF, issuing.")}</p>`;
  el.innerHTML = `<ol class="route-list">${rows}</ol>${tail}`;
  $$(".route-row", el).forEach(b => b.addEventListener("click", () => goStop(Number(b.dataset.stop))));
  const m = $(".route-memo", el); if (m) m.addEventListener("click", backToMemo);
}

/* A route row: its card on the stage, over the memo if one is on screen (Back returns to it). */
function goStop(n, say = true) {
  const p = progress();
  if ((n === 2 && !p.site) || (n === 3 && !(p.site && p.option))) return;
  if (sitePick() && n >= 2) {
    // the architect's site is chosen: the stage gives the pane back, and the schedules beside it are theirs to work in
    guide.pickingSite = false; guide.changing = false;
    showInputs(true, false);
    renderQuiet();
    renderGuide();
    // the limits come first (5 Dec 2026, wish list piece 3): read for the lot as the pane opens (memo.js renderQuiet)
    setStatus(`${String(state.site.address || state.site.id || "The site").split(",")[0]} is the site. Its limits are in the memo pane, by tenure: fill the envelope, or load the program under Option on the left, then run the rules.`, "ok");
    return;
  }
  if (state.mode !== "manager") return;
  guide.step = n;
  guide.over = !!state.run;
  guide.changing = false;
  if (guide.over) showInputs(true, false);
  renderGuide();
  focusStage();
  // every stop says where the reader is and what it asks (20 Nov 2026: on the saved-site path the status line still
  // read "…is the site" at 02 and 03); a derivation that starts at 02 writes over this with its own
  if (say) setStatus(stopWords(n), "info");
  if (n === 2) enterOption();
}

/* The status line on arriving at a stop. */
function stopWords(n) {
  const where = state.site ? String(state.site.address || state.site.id || "the site").split(",")[0] : "";
  const back = state.run && guide.over ? ` Back to ${rev(state.run.run_id)} returns to the memo.` : "";
  if (n === 1) return (where ? `01 The site: ${where}. Answer what the open data could not tell, or leave it not sure, then continue to the option.` : "Start with the site: look up an address, or choose a saved site.") + back;
  if (n === 2) {
    const named = state.optionId && state.option ? (state.option.name || state.optionId) : "";
    return `02 The option for ${where || "the site"}. ${named ? `The saved one is on the card ("${named}"); choose a candidate to derive another, or click a figure to change it.` : "The rules derive a candidate; click a figure to make it yours."} Continue to the run when it reads right.${back}`;
  }
  return `03 Run: enter the money only you know, or leave it blank, then Run the rules.${back}`;
}

export function backToMemo() {
  if (!state.run) return;
  guide.over = false;
  renderMemo(state.run);
  renderRoute();
  syncRunButton();
  const head = $("#memo .memo-head h1");
  if (head) { head.tabIndex = -1; head.focus({ preventScroll: true }); }
  (matchMedia("(max-width: 1100px)").matches ? $("#memo") : $("#step-run")).scrollIntoView({ behavior: scrollBehavior(), block: "start" });
}

/* The new card's question takes the focus, and the stage comes into view under the bars. */
export function focusStage() {
  const q = $("#stage-q");
  if (!q) return;
  q.focus({ preventScroll: true });
  const card = $("#stage-card");
  const top = card.getBoundingClientRect().top;
  const bars = parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--bars-h")) || 88;
  if (top < bars || top > innerHeight * 0.6) $("#step-run").scrollIntoView({ behavior: scrollBehavior(), block: "start" });
}

/* Entering 02: the site is read against layers A to C and an option derived, without a button for either. */
export function enterOption() {
  if (!state.site) return;
  guide.optionSeen = true;
  if ((!guide.reading || guide.readStale) && !guide.busy.read) guideReadSite();
  if (((!guide.suggestion && !state.optionId && !guide.suggestionUsed) || guide.suggestStale) && !guide.busy.suggest) guideSuggest();
}

// ---- the stage

let stageSig = "";   // kept for older callers; the map is kept across renders by its own signature

let stageDrawn = 0;  // the stop last drawn, so the card fades in only when the stop changes

export function renderStage() {
  if (!stageShown()) return;
  const memo = $("#memo");
  if (!memo) return;
  if (state.mode === "architect") { guide.pickingSite = true; guide.step = 1; renderArchitect(); return; }      // the architect's stage is the drawing and its sheet (architect.js)
  const keep = $("#stage-map", memo);
  const keepPick = $("#stage-pick", memo);
  const keepCd1 = $("#stage-cd1-slot", memo);
  const focusKey = focusKeyOf(document.activeElement, memo);
  placeRunTools(false);
  const pane = $(".memo-pane");
  pane.classList.add("staging");
  pane.classList.remove("has-memo");
  memo.innerHTML = stageHtml();
  memo.className = "memo stage-on" + (stageDrawn !== guide.step ? " landed" : "");
  stageDrawn = guide.step;
  memo.dataset.stage = String(guide.step);
  memo.dataset.issuedManager = "";
  wireStage(memo);
  const slot = $("#stage-map", memo);
  if (slot) {
    if (keep && keep._map && keep.dataset.sig === slot.dataset.sig) {
      // the parcel the lookup found, now used as the site, keeps its map and gains the lots beside it
      const gain = slot.dataset.near === "1" && keep.dataset.near !== "1";
      if (slot.dataset.near === "1") keep.dataset.near = "1";
      else { delete keep.dataset.near; if (keep._nearGroup) { keep._map.removeLayer(keep._nearGroup); keep._nearGroup = null; keep._near = null; } }
      keep.setAttribute("aria-label", slot.getAttribute("aria-label") || "");
      slot.replaceWith(keep); setTimeout(() => keep._map.invalidateSize(), 0);
      if (gain && state.site) paintNeighbours(keep._map, state.site, keep);
    }
    else mountStageMap(state.site || (guide.lookup && guide.lookup.site), slot);
    const m = $("#stage-map", memo);
    if (m) m.classList.toggle("near-busy", !!guide.busy.adjoin);
  }
  placePick(memo, keepPick);       // stop 01's map way, kept across drawings of the card as the parcel's map is
  // the CD-1 form is kept across a re-render of the card (a chosen PDF would be lost with it), drawn when it is new
  const cd1 = $("#stage-cd1-slot", memo);
  if (cd1 && keepCd1 && keepCd1.innerHTML && keepCd1.dataset.sig === cd1.dataset.sig) cd1.replaceWith(keepCd1);
  else if (cd1) renderClaude();
  if (focusKey) { const again = $(focusKey, memo); if (again) again.focus({ preventScroll: true }); }
}

const stageCard = (n, q, body, foot) => `<section class="card stage-card" id="stage-card" data-stop="${n}" aria-labelledby="stage-q">
    <h2 id="stage-q" tabindex="-1"><span class="stage-n" aria-hidden="true">0${n}</span> ${h(q)}</h2>
    <div class="stage-body">${body}</div>
    ${foot ? `<div class="stage-foot">${foot}</div>` : ""}
  </section>`;

export const foot = (quiet, main) => `<div class="foot-quiet">${quiet || ""}</div><div class="foot-main">${main || ""}</div>`;

/* The draft the blank stage offered, read once when it was drawn: Resume takes this one, not whatever the storage
   holds at the click (20 Nov 2026: by then the blank page's own saveDraft had removed it, and Resume threw). */
let stageDraft = null;

/* A stored UTC time as the reader's clock reads it, in words: "24 Nov 2026, 14:03" (24 Nov 2026: the resume line
   printed UTC, hours off the reader's own time). */
function localWhen(iso) {
  const t = new Date(iso || "");
  if (isNaN(t)) return "";
  return dateWords(new Date(t.getTime() - t.getTimezoneOffset() * 60000).toISOString(), true);
}

function stageHtml() {
  const site = state.site;
  const n = guide.step || 1;
  const blank = !site && !guide.lookup;
  const draft = stageDraft = blank ? readDraft() : null;
  const head = `<header class="stage-head">
      <div class="stage-title">
        <h1>${site ? h(site.address || site.id) : "Start with the site"}</h1>
        ${state.run && guide.over ? `<button type="button" class="btn btn-quiet btn-small" id="stage-back">Back to ${h(rev(state.run.run_id))}</button>` : ""}
      </div>
      ${blank ? `<p class="quiet">${state.mode === "architect"
        ? "No site is chosen yet. Look up the lot by its address, check its parcel, then add any lots that adjoin it; or open a package someone issued to you. Its schedules open on the left once it is set."
        : "Three steps: the site, the option, then the run."}</p>` : ""}
      ${draft ? `<div class="form-actions resume"><button type="button" class="btn btn-small" id="stage-resume">Resume where you were</button><button type="button" class="btn btn-quiet btn-small" id="stage-discard">Start fresh</button><span class="help">${h((draft.site && (draft.site.address || draft.site.id)) || ((state.sites || []).find(s => s.id === draft.siteId) || {}).address || draft.siteId ||(draft.guide && draft.guide.lookup && draft.guide.lookup.site && draft.guide.lookup.site.address) || "a site")}, left in this tab ${h(localWhen(draft.saved_at))}.</span></div>` : ""}
    </header>`;
  const card = n === 1 ? cardSite() : n === 2 ? cardOption() : cardRun();
  return head + card + (blank && n === 1 && state.mode !== "architect" ? ghostHtml() : "");
}

/* What the memo will be, drawn as its title block in outline: labels only, no figures it has not made (20 Nov 2026: a
   grey bar for the title and "R1" under Revision read as a memo half loaded; it says it has not been run). */
function ghostHtml() {
  // the questions this person's memo answers (5 Dec 2026, the role pass): no funders' answer where none is sought, and
  // the money asked as the role reads it
  const r = roleProfile();
  const view = r && r.money ? (r.money === "tenure" ? "sale" : r.money) : null;
  const qs = ["Is it allowed?", ...(r && r.no_funders ? [] : ["Does it fit the funders?"]), "What is still unsure, and who resolves it?", MONEY_QUESTION[view] || MONEY_QUESTION.null];
  return `<figure class="ghost">
      <div class="ghost-sheet" aria-hidden="true">
        <p class="ghost-h">The memo · not run yet</p>
        <div class="memo-meta"><div><b>Option</b><span></span></div><div><b>${r && r.reading ? "For" : "Proponent"}</b><span></span></div><div><b>Rules as of</b><span></span></div><div><b>Revision</b><span></span></div></div>
        <ol class="ghost-answers">${qs.map((q, i) => `<li><b>0${i + 1}</b> ${h(q)}</li>`).join("")}</ol>
      </div>
      <figcaption>After the run, the memo opens here: ${qs.length === 3 ? "three" : "four"} answers and the drawings.</figcaption>
    </figure>`;
}

// ---- 01 the site

function cardSite() {
  const site = state.site;
  const chosen = progress().site && !guide.changing;
  if (chosen) {
    const runs = byRev((state.runs || []).filter(r => r.run_id.startsWith((state.siteId || site.id || "") + "/")));
    // each memo named by its revision and its option, never a bare "R1 R2 R3" (24 Nov 2026)
    const memos = runs.length ? `<p class="stage-memos"><span class="cont">This site has ${runs.length} memo${runs.length === 1 ? "" : "s"}:</span> ${runs.map(r => `<button type="button" class="linkish" data-open-run="${h(r.run_id)}">${h(runName(r))}</button>`).join("<span class=\"cont\"> · </span>")}</p>` : "";
    const body = `${siteFacts(site)}${cd1Slot(site)}${lotsAndZoning(site)}${memos}${askTable(1)}${saveSiteInline()}`;
    const quiet = `<button type="button" class="btn btn-quiet btn-small" id="guide-change-site">Change the site</button>${!state.siteId || state.siteDirty ? `<button type="button" class="btn btn-quiet btn-small" id="guide-keep-site" aria-expanded="${!!guide.saveOpen}" aria-controls="stage-save">Save site as…</button>` : ""}`;
    return stageCard(1, "What the open data could not tell", body, foot(quiet, `<button type="button" class="btn btn-primary" id="guide-next-1">${state.mode === "architect" ? "Use this site: open its schedules →" : "Continue to the option →"}</button>`));
  }
  const lk = guide.lookup;
  if (lk && lk.site) {
    const info = lk.site.lookup || {};
    const picked = String(info.geocoded_as || "").includes("chosen on the map");
    const quiet = `<button type="button" class="btn btn-quiet btn-small" id="guide-lookup-again">${picked ? (lk.site.assembly ? "Change the lots" : "Choose another lot") : "Look up another"}</button>`;
    // a "nearest" parcel that is plainly another lot is not offered (25 Nov 2026): look up the nearest number instead
    const main = info.refused
      ? (info.nearest_on_street ? `<button type="button" class="btn btn-primary" id="guide-lookup-nearest" data-address="${h(info.nearest_on_street)}">Look up ${h(String(info.nearest_on_street).split(",")[0])}</button>` : "")
      : `<button type="button" class="btn btn-primary" id="guide-use-site"${info.outside_vancouver ? " disabled" : ""}>${info.civic_mismatch ? `Yes, ${h(String(lk.site.address).split(",")[0])} is the site` : "Use this site"}</button>`;
    return stageCard(1, "Is this the parcel?", previewFacts(lk.site), foot(quiet, main));
  }
  const busy = !!guide.busy.lookup;
  const saved = state.sites.map(s => `<option value="${h(s.id)}">${h(s.address || s.id)} · ${h(s.zoning_district || "?")}</option>`).join("");
  // a failed lookup is said under the field as well as in the status line, which a phone has scrolled away (20 Nov
  // 2026); the field takes no autofill, since the browser's offer is the reader's own home address
  const err = !busy && guide.lookupError;
  // the address and the map on one card (5 Dec 2026, Kai: "make it so that the address search is on one screen with
  // the map. It can be right above"): the field first, the map under it to press a lot on; either gives the same
  // "Is this the parcel?" card. A lot being read from the map keeps the field's own words.
  const typed = busy && !guide.picking;
  const body = `
    <label class="addr-label" for="guide-address">The site's address</label>
    <div class="addr-row">
      <input type="text" id="guide-address" value="${h(guide.address)}" placeholder="e.g. 609 Heatley Ave" autocomplete="off" spellcheck="false"${err ? ' aria-invalid="true" aria-describedby="guide-address-err"' : ""}>
      <button class="btn btn-primary" type="button" id="guide-lookup"${busy ? " disabled" : ""}>${typed ? "Looking up…" : "Look up"}</button>
    </div>
    ${err ? `<p class="field-err" id="guide-address-err" role="alert">${h(err)}</p>` : ""}
    <p class="help">${typed ? "Reading the address, then its district and parcel. The surroundings take a few seconds more." : "A Vancouver address. The City's open data gives its district and parcel."}</p>
    <p class="addr-label pick-label" id="stage-pick-label">Or press the lot on the map; press several for one site</p>
    ${pickHtml()}
    <div class="addr-alt">
      ${saved ? `<label class="addr-saved"><span class="cont">or a saved site</span><select id="guide-saved-site"><option value="">choose…</option>${saved}</select></label>` : ""}
      <span class="cont">or</span> <button type="button" class="linkish" id="stage-demo" title="998 E 19th Ave, as approved by Council on 25 Jul 2024">the demo case</button>
      <span class="cont">or</span> <button type="button" class="linkish" data-open-package title="A memo, or a package">a file someone sent you</button>
    </div>`;
  return stageCard(1, "Where is the site?", body, "");
}

/* The parcel the lookup found, over the map, before it is used: the check that catches a wrong lot. */
function previewFacts(found) {
  const info = found.lookup || {};
  const p = found.parcel || {};
  // several lots chosen on the map at once (5 Dec 2026): how many, the lot line they share, and districts that differ
  const A = found.assembly && Array.isArray(found.assembly.lots) ? found.assembly : null;
  const shared = A ? (A.shared || []).reduce((t, x) => t + (Number(x.length_m) || 0), 0) : 0;
  const mixed = A && !found.zoning_district ? [...new Set((A.districts || []).map(d => d || "none found"))] : null;
  return `<div class="stage-site">
      <div class="stage-map" id="stage-map" data-sig="${h(mapSig(found))}" role="img" aria-label="${A ? `The ${A.lots.length} lots chosen, merged as one site, on a map` : "The parcel the lookup found, on a map"}"><p class="help">Map loading…</p></div>
      <dl class="found-site">
        <div><dt>Found</dt><dd><b>${h(found.address)}</b><span class="cont"> · ${String(info.geocoded_as || "").includes("chosen on the map") ? "chosen on the map, from the City's parcel data" : `from the ${info.geocoded_as && String(info.geocoded_as).includes("property address") ? "City's address list" : "address as geocoded"}`}</span></dd></div>
        ${A ? `<div><dt>Lots</dt><dd><b>${A.lots.length}</b> · merged along ${h(fmtNum(Math.round(shared * 10) / 10))} m of shared lot line <span class="cont">· separate parcels until they are consolidated</span></dd></div>` : ""}
        <div><dt>District</dt><dd>${found.zoning_district ? `<b>${h(districtOf(found))}</b>${districtWords(found)}` : mixed ? `<b>${h(mixed.join(", "))}</b> <span class="cont">· the lots are in different districts: choose the one to test once the site is used</span>` : "<i>not found</i>"}</dd></div>
        <div><dt>Lot</dt><dd>${found.site_area_m2 ? `<b>${h(fmtNum(found.site_area_m2))} m²</b> · ${h(found.frontage_m)} × ${h(found.depth_m)} m` : "<i>no parcel polygon at the point</i>"}${p.shape && p.shape.class !== "rectangle" ? ` <span class="cont">· ${h(shapeWords(p.shape))}</span>` : ""}</dd></div>
        ${info.refused ? `<div><dt>Not taken</dt><dd class="warn-text">You typed ${h(info.civic_typed)}; the City's list has no such number on this street, and this parcel is not the site: ${h(info.refused)}.${info.nearest_on_street ? ` The City's nearest number on that street is ${h(info.nearest_on_street)}.` : " Try the address as the City lists the lot."}</dd></div>`
          : info.civic_mismatch ? `<div><dt>Check</dt><dd class="warn-text">You typed ${h(info.civic_typed)}; the City's list has no such number on this street. This is the parcel found nearest the address: use it only if it is the site.${info.nearest_on_street ? ` The City's nearest number on that street is ${h(info.nearest_on_street)}: look that up instead if it is the lot.` : ""}</dd></div>` : ""}
        ${info.district_at_point ? `<div><dt>Note</dt><dd>The address's point fell in ${h(info.district_at_point)}; the parcel itself is in ${h(districtOf(found))}, which is used.</dd></div>` : ""}
        ${info.outside_vancouver ? `<div><dt>Check</dt><dd class="warn-text">${h(found.municipality)} is outside the City of Vancouver: the rules here cannot read its zoning.</dd></div>` : ""}
      </dl>
    </div>
    <p class="help">If the outline is wrong, ${String(info.geocoded_as || "").includes("chosen on the map") ? (A ? "change the lots on the map" : "choose another lot on the map") : "look up another address"}.</p>`;
}

/* A CD-1 lot whose by-law the rules do not hold: a place on the site card where the person can give a key and the
   by-law's PDF and have the tool read it (24 Nov 2026). claude.js draws the form into it and keeps it there; the
   signature lets a re-render of the card keep a chosen file. */
function cd1Slot(site) {
  const d = districtOf(site || {}).toUpperCase();
  if (!/^CD-1/.test(d)) return "";
  const known = scheduleFor(d, site.cd1_bylaw_number);
  if (known && !(guide.ruleProposal && String(guide.ruleProposal.district || "").toUpperCase() === d)) return "";
  return `<div id="stage-cd1-slot" data-sig="${h(d)}|${known ? 1 : 0}"></div>`;
}

/* What stands on the lot today, from the building footprints the lookup found on it (osm.build keeps their outlines
   since 30 Nov 2026): how many, the ground they cover and the share of the lot. Nothing where the data shows none. */
function standsToday(site) {
  const on = ((site.osm || {}).buildings_on_site_omitted || []).filter(b => b.footprint_m2);
  if (!on.length) return "";
  const ground = on.reduce((s, b) => s + b.footprint_m2, 0);
  const share = site.site_area_m2 ? Math.round(ground / site.site_area_m2 * 100) : null;
  const tall = on.map(b => b.levels || (b.height_m ? Math.max(1, Math.round(b.height_m / 3)) : null)).filter(Boolean);
  return `<div><dt>On the lot today</dt><dd>${on.length === 1 ? "One building" : `${on.length} buildings`}, about <b>${h(fmtNum(Math.round(ground)))} m²</b> on the ground${share != null ? ` <span class="cont">· ${share}% of the lot</span>` : ""}${tall.length ? ` <span class="cont">· about ${Math.max(...tall)} storey${Math.max(...tall) === 1 ? "" : "s"}</span>` : ""} <span class="cont">· from the building footprints on file, to confirm</span></dd></div>`;
}

/* The chosen site: the map beside its facts. */
function siteFacts(site) {
  const p = site.parcel || {};
  const m = p.metrics || {};
  const street = ((site.context || {}).street || {}).name || (site.osm && site.osm.frame && site.osm.frame.front_street) || "not known";
  return `<div class="stage-site">
      <div class="stage-map" id="stage-map" data-sig="${h(mapSig(site))}" data-near="1" role="img" aria-label="The parcel on a map, with the lots that share a lot line with it outlined; the same lots are buttons under the adjoining-lot field"><p class="help">Map loading…</p></div>
      <dl class="found-site">
        <div><dt>District</dt><dd>${site.zoning_district ? `<b>${h(districtOf(site))}</b>${districtWords(site)}` : "<i>not found: the architect enters it</i>"}</dd></div>
        <div><dt>Lot</dt><dd>${site.site_area_m2 ? `<b>${h(fmtNum(site.site_area_m2))} m²</b>${site.frontage_m ? ` · ${h(site.frontage_m)} × ${h(site.depth_m)} m` : ""}` : "<i>no parcel</i>"}${p.shape ? ` <span class="cont">· ${h(shapeWords(p.shape))}</span>` : (m.vertices ? ` <span class="cont">(${h(m.vertices)} corners${m.rectangular ? ", a rectangle" : ", not a rectangle: the massing follows the polygon"})</span>` : "")}${site.boundary_m ? ' <span class="cont">· boundary drawn by hand</span>' : ""}</dd></div>
        <div><dt>Street</dt><dd>${h(street)}${cornerStreets(site).length ? ` <span class="cont">· a corner lot</span>` : ""}</dd></div>
        <div><dt>Owner</dt><dd>${site.owner ? h(site.owner) : site.owner_type ? h(ansWord("owner_type", site.owner_type)) : "<i>not sure</i>"}</dd></div>
        ${areaPlanFact(site)}
        ${standsToday(site)}
      </dl>
    </div>`;
}

/* The area plan the lookup found the lot inside, said as a fact (9 Dec 2026, Kai: "Hide the question of inside the area
   plan? the tool should automatically detect"; lookup.dtes_plan_why). Nothing is said where none was found; the Site
   schedule's row changes it. */
function areaPlanFact(site) {
  if (site.area_plan !== "downtown_eastside") return "";
  const plan = (site.lookup || {}).area_plan;
  const why = plan && plan.plan === site.area_plan ? ` <span class="cont">· ${h(plan.why)}</span>` : "";
  return `<div><dt>Area plan</dt><dd><b>The Downtown Eastside Plan</b>${why} <span class="cont">· its family-unit target is read in place of the city-wide one</span></dd></div>`;
}

/* The districts whose schedules the rules hold, by name: the ones a rezoning can be tested against. A CD-1 is its own
   negotiated by-law and is never on the list (rules_loader.tested_district). */
export function testableDistricts() {
  const names = new Set();
  for (const r of state.rules) {
    if (r.check !== "district_outright_fsr" || (r.applies_to_cd1 || []).length) continue;
    for (const d of r.applies_to_districts || []) if (d !== "*" && d.includes("-")) names.add(d);
  }
  return [...names].sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
}

/* More than one lot, and which district the run reads (29 Nov 2026): the lots of an assembly by address, a field that
   adds an adjoining lot, and the choice between the zoning in force and a district tested in its place. */
function lotsAndZoning(site) {
  const asm = site.assembly && Array.isArray(site.assembly.lots) ? site.assembly : null;
  const zoned = asm && !asm.one_district ? null : (site.zoning_district ? districtOf(site) : null);
  const tested = site.tested_district || "";
  const districts = testableDistricts().filter(d => d.toUpperCase() !== String(zoned || "").toUpperCase());
  const lots = asm ? `<p class="lots-line"><b>An assembly of ${asm.lots.length} lots:</b> ${asm.lots.map(x => `${h(String(x.address || "a lot").replace(/,\s*Vancouver.*$/, ""))} <span class="cont">(${h(fmtNum(x.site_area_m2))} m²${x.zoning_district ? `, ${h(x.zoning_district)}` : ""})</span>`).join("; ")}. <span class="cont">Separate parcels until they are consolidated; the memo lists it as an open item.</span></p>` : "";
  const mixed = asm && !asm.one_district && !tested ? `<p class="warn-text lots-warn">The lots are in different districts, so no one schedule covers them. Choose a district to test, or run each lot by itself.</p>` : "";
  return `<div class="stage-lots" id="stage-lots" tabindex="-1">
      ${lots}${mixed}
      <div class="lots-row">
        <label class="field lots-add"><span class="label">${asm ? "Add another adjoining lot" : "More than one lot? Add an adjoining lot"}</span>
          <span class="lots-add-row"><input type="text" id="guide-adjoin" value="${h(guide.adjoin || "")}" placeholder="the next lot's address" autocomplete="off" aria-describedby="guide-adjoin-help"${guide.busy.adjoin ? " disabled" : ""}>
          <button type="button" class="btn btn-small" id="guide-adjoin-go"${guide.busy.adjoin ? " disabled" : ""}>${guide.busy.adjoin ? "Merging…" : "Add the lot"}</button></span>
          <span class="help${guide.adjoinError ? " warn-text" : ""}" id="guide-adjoin-help" role="${guide.adjoinError ? "alert" : "note"}">${guide.adjoinError ? h(guide.adjoinError) : "Only a lot that shares a lot line with the site is merged; one across a lane or a street is refused."}</span>
        </label>
        <label class="field lots-zoning"><span class="label">Zoning the run reads</span>
          <select id="guide-tested" aria-describedby="guide-tested-help">
            <option value=""${tested ? "" : " selected"}>${zoned ? `As zoned: ${h(zoned)}` : "As zoned"}</option>
            ${districts.map(d => `<option value="${h(d)}"${d === tested ? " selected" : ""}>Test a rezoning to ${h(d)}</option>`).join("")}
          </select>
          <span class="help" id="guide-tested-help">${tested ? `${h(tested)} is tested, not in force: every pass against it is a condition on Council rezoning the lot.` : "Or test another district's schedule in its place. Only districts in the rules are listed; a CD-1 is negotiated, not chosen."}</span>
        </label>
      </div>
      ${nearHtml(site)}
    </div>`;
}

const mapSig = s => JSON.stringify(s ? [s.address, s.site_area_m2, s.parcel && s.parcel.polygon_lonlat && s.parcel.polygon_lonlat.length, s.lookup && s.lookup.center] : null);

/* Save as… for the site, under the card: an id, Save, Cancel (no browser prompt). */
function saveSiteInline() {
  if (!guide.saveOpen) return "";
  const id = state.site && state.site.id ? state.site.id : String((state.site && state.site.address) || "site").split(",")[0].toLowerCase().replace(/[^a-z0-9._-]+/g, "-");
  return `<div class="save-inline" id="stage-save">
      <label class="field"><span class="label">Site id</span><input type="text" id="stage-save-id" value="${h(id)}" autocomplete="off"></label>
      <button class="btn btn-small" type="button" id="stage-save-go">Save</button>
      <button class="btn btn-quiet btn-small" type="button" id="stage-save-cancel">Cancel</button>
      <span class="help">Names sites/&lt;id&gt;.json, so the run can be repeated from the command line. An id that exists is not overwritten.</span>
    </div>`;
}

// ---- what the rules leave to a person: one schedule per stop

/* A coded answer in the words its question offered ("municipality" → "The City"); free text as typed. */
const ansWord = (key, v) => {
  const a = ANSWERS[key];
  const o = a && a.options && a.options.find(([x]) => String(x) === String(v));
  return o ? o[1] : String(v);
};

/* The current answer to a question: the site's own, or the option's (the suggestion's until it is used). */
function answerValue(key) {
  const a = ANSWERS[key];
  if (!a) return null;
  if (a.on === "site") return getPath(state.site || {}, key);
  if (guide.suggestion && !guide.suggestionUsed) return key in (guide.answers || {}) ? guide.answers[key] : getPath(guide.suggestion.option || {}, key);
  return getPath(state.option || {}, key);
}

/* Whether public funding may be sought here (5 Dec 2026, the role pass): false for a role that seeks none (a homeowner,
   a cohousing group) and for an option or a site that says no; true or null otherwise. */
export function fundingSought() {
  const r = roleProfile();
  if (r && r.no_funders) return false;
  const said = answerValue("public_funding");
  if (said === true || said === false) return said;
  const ras = (state.site || {}).reading_as;
  return ras && ras.public_funding === false ? false : null;
}

/* A question is asked here when its own `when` holds and, for a funder's question, public funding may be sought: a
   homeowner is not asked about site control or an operator, nor a market developer until they say they seek funding.
   A role can be spared a question outright (roles.js `skips`: the architect is not asked who owns the land). */
function askedHere(k) {
  const a = ANSWERS[k];
  if (roleSkips(k)) return false;
  if (a.when && !a.when(state.site || {}, answerValue)) return false;
  return !(a.funders && fundingSought() === false);
}

function askControl(key, labelId) {
  const a = ANSWERS[key];
  const cur = answerValue(key);
  if (a.kind === "tri") {
    const v = cur === true ? "yes" : cur === false ? "no" : "";
    return `<span class="tri" role="radiogroup" aria-labelledby="${labelId}">${[["yes", "Yes"], ["no", "No"], ["", "Not sure"]].map(([val, lab]) => `<button type="button" role="radio" class="${val === "" ? "unsure" : ""}" data-answer="${h(key)}" data-value="${val}" aria-checked="${v === val}" tabindex="${v === val ? 0 : -1}">${lab}</button>`).join("")}</span>`;
  }
  // the house on each lot of an assembly (lots.js, 9 Dec 2026)
  if (a.kind === "lots") return lotPlansControl(state.site || {}, labelId, `ask-${key}`);
  if (a.kind === "select") {
    let options = key === "front_street" ? [["", "Not sure"], ...cornerStreets(state.site).map(s => [s, s])] : a.optionsFor ? a.optionsFor(state.site || {}) : a.options;
    if (cur != null && cur !== "" && !options.some(([v]) => String(v) === String(cur))) options = [...options, [String(cur), String(cur)]];
    return `<select data-answer="${h(key)}" aria-labelledby="${labelId}">${options.map(([val, lab]) => `<option value="${h(val)}"${String(cur ?? "") === String(val) ? " selected" : ""}>${h(lab)}</option>`).join("")}</select>`;
  }
  // a figure (5 Dec 2026: the kept building's floor area): a number box, kept as a number
  if (a.kind === "number") return `<input type="number" min="0" step="1" inputmode="decimal" data-answer="${h(key)}" aria-labelledby="${labelId}" value="${h(cur ?? "")}" placeholder="${h(a.placeholder || "m²")}">`;
  // a question that takes a phrase offers examples to pick from, and any words of the manager's own (20 Nov 2026)
  const list = a.examples ? `ask-ex-${key.replace(/\W/g, "-")}` : "";
  return `<input type="text" data-answer="${h(key)}" aria-labelledby="${labelId}" value="${h(cur || "")}" placeholder="${h(a.placeholder || "")}"${list ? ` list="${list}"` : ""} autocomplete="off">${list ? `<datalist id="${list}">${a.examples.map(x => `<option value="${h(x)}"></option>`).join("")}</datalist>` : ""}`;
}

/* The questions a stop asks, as a schedule: the question, the answer, who answers it. Under each question, what the
   answer changes and where to find it (20 Nov 2026: the manager was asked "Inside a former Community Vision area?"
   with no word on why it mattered or where to look); over the table, that Not sure is a fine answer. */
/* The building type the derivation suggests (25 Nov 2026), offered under the question, never applied unasked. */
function typeOffer() {
  const off = guide.suggestion && guide.suggestion.building_type_suggested;
  const cur = answerValue("building_type");
  // nothing to offer where it is already the answer, or where it is an apartment building and none is chosen (the default)
  if (!off || !off.value || cur === off.value || (off.value === "apartment" && !cur)) return "";
  const why = String(off.why || "").split(": ").slice(1).join(": ") || off.why;
  return `<p class="help type-offer">Suggested: <b>${h(ansWord("building_type", off.value).split(":")[0])}</b>, as ${h(why)}. <button type="button" class="btn btn-small" data-use-type="${h(off.value)}">Use it</button></p>`;
}

/* What the lookup's records suggest for a site question (25 Nov 2026: the transit tier from the nearest SkyTrain station,
   a lane behind from the City's lanes), offered under it with the reason, never applied unasked (site.suggested, set by
   lookup.assemble). The transit question names the nearest station where nothing is suggested. */
function siteOffer(k) {
  const a = ANSWERS[k];
  if (!a || a.on !== "site" || !state.site) return "";
  // a corner's front the lookup set says so, and why, with the other street one press away, until the person chooses
  // (26 Nov 2026, a manager's session: Windsor St stood preset for 998 E 19th Ave with no word, and the front moves the
  // homes the lot takes by about a third). Since 8 Dec 2026 the lookup sets the long side the address is on (Kai: "make
  // it default but keep it as a choice"); a site saved before then may carry the shorter street side it set from 20 Nov
  if (k === "front_street") {
    const site = state.site, set = site.front_street, streets = cornerStreets(site);
    const turned = site.front_face && site.front_face.street;
    if (set && streets.length > 1 && /A corner lot:/.test(String(site.notes || ""))) {
      const other = streets.find(s => s && s !== set);
      const why = turned === set
        ? `the shorter street side, as a corner site's yards were read before 8 December 2026${other ? `, although the address is on ${h(other)}` : ""}`
        : `the long side the address is on. The back, by the neighbours, is read as a side yard where the zoning reads it so (R1-1)${other ? `, and ${h(other)} is the shorter street side` : ""}`;
      return `<p class="help type-offer">Set by the lookup: <b>${h(set)}</b>, ${why}. The front sets the yards, the envelope and so the homes the lot takes: confirm it with the City.${other ? ` <button type="button" class="btn btn-small" data-use-answer="front_street" data-value="${h(other)}">Use ${h(other)}</button>` : ""}</p>`;
    }
  }
  const s = (state.site.suggested || {})[k];
  if (!s) {
    const st = k === "in_transit_oriented_area" && (state.site.lookup || {}).nearest_station;
    return st ? `<p class="help type-offer">The nearest SkyTrain station is ${h(st.station)}, about ${h(fmtNum(st.distance_m))} m away (the City's station data, which holds no bus exchanges: tiers 4 and 5 are on the map only).</p>` : "";
  }
  const cur = answerValue(k);
  const raw = a.kind === "tri" ? (s.value === true ? "yes" : s.value === false ? "no" : "") : String(s.value);
  if (a.kind === "tri" ? cur === s.value : String(cur ?? "") === raw) return "";
  const word = a.kind === "tri" ? (s.value ? "Yes" : "No") : ansWord(k, s.value);
  return `<p class="help type-offer">From ${h(s.source || "the City's data")}: <b>${h(word)}</b>, as ${h(s.why)}. <button type="button" class="btn btn-small" data-use-answer="${h(k)}" data-value="${h(raw)}">Use it</button></p>`;
}

export function askTable(stop, skip = []) {
  // `skip`: questions the caller answers elsewhere (the architect's sheet: the tenure picks, what the site itself told)
  const keys = Object.keys(ANSWERS).filter(k => ANSWERS[k].stop === stop && askedHere(k) && !skip.includes(k));
  if (!keys.length) return "";
  const whyOf = a => {
    if (!a.why && !a.where) return "";
    const [text, url] = a.where || [];
    const where = text ? ` <span class="ask-where">Find it in ${url ? `<a href="${h(url)}" target="_blank" rel="noopener">${h(text)}</a>` : h(text)}.</span>` : "";
    return `<span class="ask-why">${h(a.why || "")}${where}</span>`;
  };
  const rows = keys.map(k => `<tr><th scope="row"><span id="ask-${h(k)}">${h(ANSWERS[k].label)}</span>${whyOf(ANSWERS[k])}</th><td>${askControl(k, `ask-${k}`)}${k === "building_type" ? typeOffer() : siteOffer(k)}</td><td class="ask-who">${staffCell(k)}</td></tr>${guide.staffOpen === k ? staffForm(k) : ""}`).join("");
  const own = answersOwn();
  const lead = stop === 1 ? `<p class="ask-lead">Not sure is a fine answer: the memo carries it as an open item${own ? "" : ", with the person on the right named to settle it"}.</p>` : "";
  return `${lead}<table class="ask-table"><thead><tr><th scope="col">Question</th><th scope="col">Answer</th><th scope="col">${own ? "City staff" : "Who answers"}</th></tr></thead><tbody>${rows}</tbody></table>`;
}

/* The architect answers the questions on their own sheet: "you, or the architect" under each read as nonsense there
   (8 Dec 2026, Kai: "delete you or the architect"), so an architect's page drops who answers. A developer, a homeowner
   or a group in the same layout keeps it: for them "you, or the architect" names two people. */
const answersOwn = () => state.mode === "architect" && !archClient();

/* What City staff said, recorded against a site answer (5 Dec 2026, the wish list's piece 6; Kai: "the answer sets the
   field and the next run reads it; the memo shows 'City staff said …, 4 Dec 2026' as its source. Staff are recorded by
   role, not name"). `site.staff_said` {key: {value, said, role, on, words}}; engine.staff_said reads it, and only while
   the field still holds the value staff gave. A question City staff can answer (`staff` in fields.js) shows the record
   in its Who answers cell, or, once answered, a button that opens the form under its row. */
const staffRecord = k => { const r = ((state.site || {}).staff_said || {})[k]; return r && r.value != null ? r : null; };
const staffRole = r => (STAFF_ROLES.find(([k]) => k === r) || STAFF_ROLES[STAFF_ROLES.length - 1])[1];
const isSet = v => v !== null && v !== undefined && v !== "";

function staffCell(k) {
  const a = ANSWERS[k], who = answersOwn() ? "" : h(a.who || "");
  if (!a.staff || a.on !== "site") return who;
  const rec = staffRecord(k);
  if (rec) {
    return `<span class="staff-rec"><span class="staff-rec-h">City staff said so</span> ${h(dateWords(rec.on || ""))} · ${h(staffRole(rec.role))}${rec.words ? `<q>${h(rec.words)}</q>` : ""}
      <button type="button" class="btn btn-quiet btn-small staff-drop" data-staff-drop="${h(k)}" aria-label="Remove what City staff said about: ${h(a.label)}">Remove</button></span>`;
  }
  const open = guide.staffOpen === k;
  return `${who}${isSet(answerValue(k)) ? `${who ? "<br>" : ""}<button type="button" class="btn btn-small staff-open" data-staff-open="${h(k)}" aria-expanded="${open}" aria-controls="staff-form-${h(k.replace(/\W/g, "-"))}">City staff said this…</button>` : ""}`;
}

function staffForm(k) {
  const a = ANSWERS[k], v = answerValue(k), id = k.replace(/\W/g, "-");
  const word = a.kind === "tri" ? (v ? "Yes" : "No") : ansWord(k, v);
  return `<tr class="staff-row"><td colspan="3"><div class="staff-form" id="staff-form-${h(id)}" role="group" aria-labelledby="staff-h-${h(id)}">
    <p class="staff-form-h" id="staff-h-${h(id)}">Record <b>${h(word)}</b> as City staff's answer to “${h(a.label)}”</p>
    <label>Who said it, by role <select id="staff-role">${STAFF_ROLES.map(([r, w]) => `<option value="${h(r)}">${h(w)}</option>`).join("")}</select></label>
    <label>On <input type="date" id="staff-on" value="${h(todayISO())}" max="${h(todayISO())}"></label>
    <label class="staff-words">In their words, if you kept them <input type="text" id="staff-words" maxlength="300" autocomplete="off" placeholder="What they said; no names"></label>
    <p class="help">Staff are recorded by role, never by name. The memo cites this as the answer's source until the answer changes.</p>
    <div class="staff-acts"><button type="button" class="btn btn-small btn-primary" id="staff-record" data-key="${h(k)}">Record</button> <button type="button" class="btn btn-small" id="staff-cancel">Cancel</button></div>
  </div></td></tr>`;
}

function recordStaff(k) {
  const a = ANSWERS[k], v = answerValue(k);
  if (!state.site || !a || !isSet(v)) return;
  const word = a.kind === "tri" ? (v ? "yes" : "no") : ansWord(k, v);
  const role = ($("#staff-role") || {}).value || "other";
  const on = ($("#staff-on") || {}).value || todayISO();
  const words = (($("#staff-words") || {}).value || "").trim().slice(0, 300);
  const rec = { value: v, said: `${a.label.replace(/\?$/, "")}: ${word.charAt(0).toLowerCase()}${word.slice(1)}`, role, on };
  if (words) rec.words = words;
  state.site.staff_said = { ...(state.site.staff_said || {}), [k]: rec };
  guide.staffOpen = null;
  const fresh = !!(state.run && !state.runStale);
  onSiteChange("staff_said");
  setStatus(`Recorded: City staff said ${rec.said.charAt(0).toLowerCase()}${rec.said.slice(1)}, ${dateWords(on)} (${staffRole(role).toLowerCase()}).${fresh && state.runStale ? ` ${rev(state.run.run_id)}'s memo is out of date now: Run again reads it.` : " The next run cites it."}`, fresh ? "busy" : "info");
  renderForm($("#site-form"), SITE_FIELDS, state.site, onSiteChange);
}

function dropStaff(k) {
  if (!staffRecord(k)) return;
  delete state.site.staff_said[k];
  if (!Object.keys(state.site.staff_said).length) delete state.site.staff_said;
  onSiteChange("staff_said");
  setStatus(`What City staff said about “${ANSWERS[k].label}” is removed; the answer stays, as yours.`, "info");
}

function takeAnswer(key, raw) {
  const a = ANSWERS[key];
  if (!a) return;
  // an answer changed from the one City staff gave is no longer theirs: the record goes with it (piece 6)
  const rec = a.on === "site" && staffRecord(key);
  const dropRec = () => {
    if (!rec || String(getPath(state.site, key) ?? "") === String(rec.value)) return false;
    delete state.site.staff_said[key];
    if (!Object.keys(state.site.staff_said).length) delete state.site.staff_said;
    return true;
  };
  const v = a.kind === "tri" ? (raw === "yes" ? true : raw === "no" ? false : null)
    : a.kind === "number" ? (raw === "" || !Number.isFinite(Number(raw)) || Number(raw) < 0 ? null : Number(raw))
    : (raw === "" ? null : raw);
  const word = a.kind === "lots" ? lotPlansWords(state.site, v) : v || v === 0 ? ansWord(key, v) : "";
  const said = a.kind === "lots" ? `${word.charAt(0).toUpperCase()}${word.slice(1)}` : `${a.label.replace(/\?$/, "")}: ${v === true ? "yes" : v === false ? "no" : word ? word.charAt(0).toLowerCase() + word.slice(1) : "not sure"}`;
  // an answer after a run leaves the memo on screen out of date: the status line says so with the answer (20 Nov 2026)
  const fresh = !!(state.run && !state.runStale);
  const stale = () => (fresh && state.runStale ? ` ${rev(state.run.run_id)}'s memo is out of date now: Run again, in the top bar, reads the rules with this answer.` : "");
  if (a.on === "site") {
    if (!state.site) return;
    if (key === "front_street") {
      // the front decides which side the frontage is. The lookup took the named street (streets[0]); the other one becomes
      // site.front_face {street}, which the engine turns the lot to (boundary.oriented_ring) and the figures follow
      // through lot.orientation. Before 17 Nov 2026 this swapped frontage_m and depth_m, which left a parcel polygon
      // placed in the old frame, 11 m off the envelope drawn for the new front (609 Heatley Ave); a site saved that
      // way is swapped back first.
      const site = state.site, streets = cornerStreets(site);
      const named = (site.context && site.context.street && site.context.street.name) || streets[0];
      if (streets[0] && named && named !== streets[0] && streets.includes(named)) {
        [site.frontage_m, site.depth_m] = [site.depth_m, site.frontage_m];
        site.context.street.name = streets[0];
        if (site.osm && site.osm.frame) site.osm.frame.front_street = streets[0];
        if (site.parcel && site.parcel.metrics) site.parcel.metrics.frontage_from = "the side parallel to the street";
      }
      site.front_street = v;
      if (v && streets.includes(v) && v !== streets[0]) site.front_face = { street: v };
      else if (site.front_face && site.front_face.street) delete site.front_face;
      // the lookup's sentence about which street the yards are read from is replaced by the person's choice (25 Nov 2026:
      // the memo's notes still said "read from Burnaby St" after the front was set to Burrard St)
      if (typeof site.notes === "string") {
        site.notes = site.notes.replace(/\s*A corner lot:[^]*?(?:the envelope and the massing\.|the massing\.)/g, "").trim();
        if (v) site.notes = `${site.notes} The front is ${v}, chosen at 01; the yards are read from it.`.trim();
      }
    } else {
      setPath(state.site, key, key === "toa_tier" && v != null ? Number(v) : v);
      // who the lot is read for (30 Nov 2026): a tenure other than social housing is a private owner seeking no
      // public funding unless they say otherwise; no answer goes back to the reading First Read always made
      if (key === "reading_as.tenure") {
        if (v) Object.assign(state.site.reading_as, { proponent_type: "private", public_funding: false });
        else delete state.site.reading_as;
        guide.reading = null; guide.suggestion = null; guide.suggestionUsed = false;
        // the option already made follows the answer (5 Dec 2026, a developer's walk: "rented" at 01 after a run left the
        // option owned, and these roles are not asked the tenure again at 02), so the money is read for it at the next run
        const r = roleProfile();
        if (state.option && r && r.reading) {
          const o = state.option;
          o.tenure = v || "social_housing";
          if (v) Object.assign(o, { proponent_type: "private", public_funding: false, owner_type_at_completion: null, target_programs: [] });
          else delete o.public_funding;
          onOptionChange("tenure");
          renderForm($("#option-form"), OPTION_FIELDS, state.option, onOptionChange);
        }
      }
      // what the owner means to do with the house: keeping it is "the buildings on the lot stay"; on lots put together,
      // the house on each lot, and the group's common house, move with it (lots.js, 9 Dec 2026)
      if (["intent", "lot_plans", "common_house", "kept_as"].includes(key)) syncHouses(state.site, key);
    }
    const dropped = dropRec();
    if (guide.staffOpen === key && !isSet(v)) guide.staffOpen = null;
    onSiteChange(key);
    // the group's shared spaces move with the answer: into the kept house as the common house, or back into the new
    // building (5 Dec 2026, wish list piece 2)
    if (["kept_as", "keep_existing_buildings", "intent", "lot_plans", "common_house"].includes(key) && state.option) {
      const before = JSON.stringify([state.option.common_house, (state.option.layout || {}).extra_programs]);
      placeShared(state.option);
      if (JSON.stringify([state.option.common_house, (state.option.layout || {}).extra_programs]) !== before) onOptionChange("common_house");
    }
    if (key === "front_street") setStatus((v ? `The front is ${v}${state.site.front_face ? ": the lot is turned to it" : ""}. The yards, the envelope and the massing follow it.` : "Which street is the front stays not sure: the memo keeps the named street and asks the architect to confirm.") + stale(), fresh ? "busy" : "info");
    else setStatus(`${said}.${dropped ? " It is not the answer City staff gave, so their record is removed." : ""}${stale()}`, fresh ? "busy" : "info");
    renderForm($("#site-form"), SITE_FIELDS, state.site, onSiteChange);
    // what the site allows, and so the suggestion, may move with the answer: both are read again at 02
    guide.readStale = true;
    if (guide.suggestion) guide.suggestStale = true;
    return;
  }
  // a developer who will seek public funding takes the programs into view, and one who will not leaves them (5 Dec 2026)
  if (key === "public_funding") {
    guide.programs = v === false ? [] : (guide.programs && guide.programs.length ? guide.programs : defaultPrograms());
    if (state.option && (state.optionId || guide.suggestionUsed)) state.option.target_programs = guide.programs.slice();
    // the site's reading says it too, so the suggester names the candidates for it (suggest.py UNFUNDED_FULLEST)
    if (state.site && state.site.reading_as) {
      if (v === false) state.site.reading_as.public_funding = false; else delete state.site.reading_as.public_funding;
    }
  }
  if (guide.suggestion && !guide.suggestionUsed) {
    guide.answers = guide.answers || {};
    guide.answers[key] = v;
    // what the building is shapes the derivation (24 Nov 2026): the homes are derived again for it
    if (["housing_type", "building_type", "podium_storeys", "beds", "public_funding", "construction_type"].includes(key)) { guideSuggest({ said: `${said}; the option is derived again for it.` }); return; }
    setStatus(`${said}; it travels with the option.`, "info");
  } else if (state.option) {
    setPath(state.option, key, v);
    // kept with the guide too, so an option derived next (Start from) carries it (26 Nov 2026, a manager's session: two
    // answers given on a saved option read Not sure again once Funder-ready was chosen)
    guide.answers = guide.answers || {};
    guide.answers[key] = v;
    onOptionChange(key);
    renderForm($("#option-form"), OPTION_FIELDS, state.option, onOptionChange);
    setStatus(`${said}.${stale()}`, fresh ? "busy" : "info");
    // a question that depends on this answer (a tower's podium) and the brief for the kind of housing show at once
    if (["building_type", "housing_type", "beds", "public_funding"].includes(key)) renderStage();
  }
}

/* What the words in the "left to a person" list mean to the manager. */
const KEY_LABEL = { gfa_m2: "Storeys, height and floor area", rent_tiers_units: "Rent tiers", unit_count_for_the_mix: "Homes for the fund's mix",
  existing_trees_on_site: "Trees on the site", in_former_community_vision_area: "Former Community Vision area", in_transit_oriented_area: "Transit-oriented area",
  frequent_bus_stop_within_400m: "Frequent bus stop within 400 m", land_tenure_plan: "Land tenure", developer_partner: "Developer partner", site_control: "Site control" };

const keyLabel = k => KEY_LABEL[k] || (ANSWERS[k] && ANSWERS[k].label.replace(/\?$/, "")) || cap(k.replace(/_/g, " "));

// ---- 02 the option

/* The option as it stands on the stage: the suggestion with the manager's own figures over it until it is used, then
   the option itself. */
function stageOptionNow() {
  const S = guide.suggestion;
  if (S && !guide.suggestionUsed) {
    const o = JSON.parse(JSON.stringify(S.option));
    for (const [k, , kind] of GUIDE_FIELDS) {
      if (guide.mine[k] === undefined) continue;
      const raw = String(guide.mine[k]).trim();
      if (raw === "") { setPath(o, k, null); continue; }
      const v = kind === "text" ? raw : shareFromScreen(k, Number(raw));
      if (kind === "text" || Number.isFinite(v)) setPath(o, k, v);
    }
    // what was said of the building at 02 (the kind of housing, the building type, the brief) shows on the card at once
    for (const [k, v] of Object.entries(guide.answers || {})) if (["housing_type", "building_type", "podium_storeys", "beds", "program_brief", "construction_type"].includes(k)) setPath(o, k, v);
    applyCohousing(o);     // a cohousing group's shared spaces and mix show on the card at once
    return o;
  }
  return state.option || (S && S.option) || null;
}

/* Stop 02, laid out by a UX designer's brief (26 Nov 2026: the card ran 2,125 px with 79 controls, the building ~600 px
   down under reference material and Continue at its foot). The card shows the decision and states every default in
   words; what only refines it opens on request; nothing needed to go on sits below the fold (the foot sticks). What
   the lot and the rules allow before any option is reference: beside the card on a wide screen, folded under it
   otherwise. The candidates keep one order. */
const CAND_ORDER = ["funder-ready", "outright", "benchmark"];
const FOR_KEYS = ["public_funding", "housing_type", "beds", "indigenous_led", "women_leaving_violence"];
// the reading's tenure in a few words, for the For line of a role that seeks no funding
const TENURE_WORD = { secured_market_rental: "rented homes, secured market rental", other: "homes to own or sell", social_housing: "social housing" };
const BUILDING_KEYS = ["building_type", "podium_storeys", "construction_type"];
const WIDE_STAGE = typeof matchMedia === "function" ? matchMedia("(min-width: 1600px)") : null;

/* A list in words: "A", "A and B", "A, B and C". */
const andList = xs => (xs.length < 2 ? xs.join("") : `${xs.slice(0, -1).join(", ")} and ${xs[xs.length - 1]}`);

/* The questions a stop asks, among those whose `when` holds, by a filter on their keys. */
const stopKeys = (stop, keep) => Object.keys(ANSWERS).filter(k => ANSWERS[k].stop === stop && askedHere(k) && keep(k));

/* Questions as two columns, the question and its answer; who answers it, where that is not the manager, said after the
   question in a muted aside ("(or the architect)", "(with the land owner)"). */
function askRows(keys) {
  if (!keys.length) return "";
  const rows = keys.map(k => {
    const a = ANSWERS[k];
    const who = String(a.who || "you").replace(/^you,?\s*/, "").trim();
    const [text, url] = a.where || [];
    const where = text ? ` <span class="ask-where">Find it in ${url ? `<a href="${h(url)}" target="_blank" rel="noopener">${h(text)}</a>` : h(text)}.</span>` : "";
    const why = a.why || where ? `<span class="ask-why">${h(a.why || "")}${where}</span>` : "";
    return `<tr><th scope="row"><span id="ask-${h(k)}">${h(a.label)}</span>${who ? ` <span class="ask-who-note">(${h(who)})</span>` : ""}${why}</th><td>${askControl(k, `ask-${k}`)}${k === "building_type" ? typeOffer() : ""}</td></tr>`;
  }).join("");
  return `<table class="ask-table ask-two"><tbody>${rows}</tbody></table>`;
}

/* A reader in plain words (roles.js sets data-plain for a homeowner): the cards ask and say less. */
const plainRole = () => document.documentElement.dataset.plain === "1";

/* What the lot takes, in one line under the candidates: the plate and the outright building. */
function lotLine(lot) {
  if (!lot) return "";
  const p = lot.plate || {}, y = lot.yield || {};
  const plate = p.area_m2 ? `The lot takes a ${fmtNum(p.width_m)} × ${fmtNum(p.depth_m)} m plate${p.clear_of_kept_m ? `, ${fmtNum(p.clear_of_kept_m)} m clear of the building kept` : ""}`
    : p.clear_of_kept_m ? `The building kept, with ${fmtNum(p.clear_of_kept_m)} m round it, leaves no plate inside the yards` : "The yards leave no plate on this lot as fronted";
  const build = y.storeys ? ` · ${y.outright ? "outright" : "roughly"} ${y.storeys} storeys, ${fmtNum(y.gfa_m2)} m²${y.homes != null ? `, about ${y.homes} homes` : ""}` : "";
  return `<p class="help lot-line">${h(plate + build)}.</p>`;
}

function cardOption() {
  const site = state.site || {};
  const S = guide.suggestion;
  // the programs whose criteria the rules test; the ones only listed (program_match) are named in answer 2, not chosen here
  const progs = state.rules.filter(r => r.layer === "E" && r.check !== "program_match");
  const chosen = new Set(guide.programs || (state.option && state.option.target_programs) || defaultPrograms());
  const R = guide.reading;
  const o = stageOptionNow();
  const savedOpts = (state.options || []).filter(x => x.for_site);
  const base = S ? S.candidates : [{ id: "funder-ready", title: "Funder-ready", what: "the envelope the site gets, with the funder questions answered" }, { id: "outright", title: "Outright", what: "what the district allows as of right" }, { id: "benchmark", title: "Benchmark", what: "the staff benchmark under the rezoning policy" }];
  // one order, always (26 Nov 2026: it turned to Outright · Benchmark · Funder-ready once an option was derived). With no
  // public funding sought (5 Dec 2026), the staff benchmark, which is for 100% social housing, is not offered, and
  // funder-ready, which then answers no funder, is named for what it gives: the most the site gets
  const unfunded = fundingSought() === false && (answerValue("tenure") || ((site.reading_as || {}).tenure)) !== "social_housing";
  const cands = base.slice().filter(c => !(unfunded && c.id === "benchmark"))
    .map(c => unfunded && c.id === "funder-ready" ? { ...c, title: "Fullest", what: UNFUNDED_FULLEST } : c)
    .sort((a, b) => (CAND_ORDER.indexOf(a.id) + 99) % 99 - (CAND_ORDER.indexOf(b.id) + 99) % 99);
  const fromSaved = !!(state.optionId && !(S && !guide.suggestionUsed));
  const candWhy = cands.filter(c => c.available === false).map(c => `<li><b>${h(c.title)}</b>: ${h(c.why)}.</li>`).join("");

  // For: one sentence, the values already in it; opened, the kind of housing, the programs and their terms
  const kindV = answerValue("housing_type");
  const kindW = kindV ? ansWord("housing_type", kindV).split(":")[0].trim() : "";
  const also = [answerValue("indigenous_led") === true ? "Indigenous-led" : "", answerValue("women_leaving_violence") === true ? "for women and children leaving violence" : ""].filter(Boolean);
  const progNames = progs.filter(r => chosen.has(r.id)).map(r => String(r.title).split(":")[0].trim());
  // no public funding sought (5 Dec 2026, the role pass): the line says what the homes are and that no program is in
  // view; a developer can change it in the fold, a homeowner or a group has nothing to change there
  const noFunding = fundingSought() === false;
  const tenureNow = answerValue("tenure") || ((site.reading_as || {}).tenure);
  const forLine = noFunding
    ? `${h(cap(TENURE_WORD[tenureNow] || "homes"))} · <span class="cont">no public funding sought</span>`
    : `${kindW ? h(kindW) : `<span class="cont">(not said)</span>`}${also.length ? ` · ${h(also.join(" · "))}` : ""} · ${progNames.length ? `tested against ${h(andList(progNames))}` : `<span class="cont">no program chosen</span>`}`;
  const forRows = askRows(stopKeys(2, k => FOR_KEYS.includes(k)));
  const forFold = noFunding && !forRows ? `<p class="dd-line for-line">${forLine}</p>`
    : `<details class="fold for-fold" id="stage-for"${guide.forOpen ? " open" : ""}><summary><span class="for-line">${forLine}</span> <span class="fold-act">Change</span></summary>
      ${forRows}
      ${noFunding ? "" : `<div class="chips" role="group" aria-label="The programs in view">${progs.map(r => `<label class="chip"><input type="checkbox" class="guide-program" value="${h(r.id)}"${chosen.has(r.id) ? " checked" : ""}> <span>${h(r.title)}</span></label>`).join("")}</div>
      <details class="fold"><summary>Their published terms</summary>${stagePrograms([...chosen])}</details>`}
    </details>`;

  // the questions the memo carries, behind their count (the building's own questions lead The building instead)
  const qKeys = stopKeys(2, k => !FOR_KEYS.includes(k) && !BUILDING_KEYS.includes(k));
  const said = v => !(v === null || v === undefined || v === "");
  const answered = qKeys.filter(k => said(answerValue(k))).length;
  const left = leftToPerson(S, fromSaved);
  const questions = qKeys.length || left ? `<details class="fold ask-fold" id="stage-questions"${guide.questionsOpen ? " open" : ""}><summary>Questions the memo carries <span class="cont">· ${answered} answered, ${qKeys.length - answered} not sure</span></summary>
      <p class="ask-lead">Not sure is a fine answer: the memo carries it as an open item, with the person named to settle it.</p>
      ${askRows(qKeys)}${left}
    </details>` : "";

  const typeRows = askRows(stopKeys(2, k => BUILDING_KEYS.includes(k)));
  // a reader in plain words (a homeowner): no programs, no candidates and no operating brief; what the lot takes as of
  // right, in a sentence, then the four figures to change (30 Nov 2026)
  if (plainRole()) {
    const y = (R && R.lot && R.lot.yield) || null, s = (R && R.lot && R.lot.ssmuh) || null;
    const takes = guide.busy.read ? `<p class="help">Reading the rules for your lot…</p>`
      : y && y.storeys ? `<p class="dd-line">Read for homes that are ${site.reading_as && site.reading_as.tenure === "secured_market_rental" ? "rented" : "owned"}: the zoning ${y.outright ? "allows, with no rezoning," : "roughly allows"} a building of up to <b>${h(y.storeys)} storeys</b> and <b>${h(fmtNum(y.gfa_m2))} m²</b> of floor${y.homes != null ? `, about <b>${h(y.homes)} homes</b> at the sizes this tool starts from` : ""}.</p>${s && s.applies === true ? `<p class="dd-line cont">${h(cap(s.why.split(";")[0]))}, by the Province's small-scale housing rule.</p>` : ""}<p class="help">A starting point from the written rules, not a permission.</p>`
        : `<p class="dd-line warn-text">The rules here hold no schedule for this lot's zoning, so what it takes is not assessed. The memo will say who to ask.</p>`;
    const dlPlain = `<dl class="stage-dl">
        <div><dt>What your lot takes</dt><dd>${takes}</dd></div>
        <div><dt>The building to test</dt><dd>${typeRows}${guide.busy.suggest ? `<p class="help">Working out the building the zoning allows…</p>` : (o ? figureBlock(o, fromSaved ? null : S) : `<p class="help">One moment: the building the zoning allows is being worked out.</p>`)}</dd></div>
        ${questions ? `<div><dt>Questions</dt><dd>${questions}</dd></div>` : ""}
      </dl>`;
    const probsP = o && !guide.busy.suggest ? figureProblems(o, S) : [];
    const readyP = !!(o && !guide.busy.suggest) && !probsP.length;
    const blockedP = probsP.length ? `<p class="help warn-text stage-block" id="stage-block">Continue waits for ${probsP.length === 1 ? "one figure" : `${probsP.length} figures`}: ${h(probsP.join("; "))}.</p>` : "";
    return stageCard(2, "What could go on your lot?", dlPlain, foot(`<button type="button" class="btn btn-quiet btn-small" id="guide-back-1">Back to your lot</button>`,
      `${blockedP}<button type="button" class="btn btn-primary" id="guide-next-2"${readyP ? "" : " disabled"}>Continue →</button>`)) + stageAside(R);
  }
  const dl = `<dl class="stage-dl">
      <div><dt>For</dt><dd>${forFold}</dd></div>
      <div><dt>Start from</dt><dd>
        <div class="start-row">
          <div class="seg cands" role="group" aria-label="Start from">${cands.map(c => `<button class="segbtn" type="button" data-cand="${h(c.id)}" aria-pressed="${!fromSaved && guide.candidate === c.id}"${c.available === false ? ` disabled title="${h(c.why)}"` : ` title="${h(c.what)}"`}>${h(c.title)}</button>`).join("")}</div>
          ${savedOpts.length ? `<label class="addr-saved"><span class="cont">or a saved option</span><select id="guide-saved-option"><option value="">choose…</option>${savedOpts.map(x => `<option value="${h(x.id)}"${fromSaved && state.optionId === x.id ? " selected" : ""}>${h(x.name || x.id)}</option>`).join("")}</select></label>` : ""}
        </div>
        ${R && R.lot ? lotLine(R.lot) : ""}
        ${candWhy ? `<ul class="help cand-why">${candWhy}</ul>` : ""}${S && S.candidate_note && !fromSaved ? `<p class="help warn-text">${h(S.candidate_note)}</p>` : ""}${S && S.same_building_note && !fromSaved ? `<p class="help">${h(S.same_building_note)}.</p>` : ""}
      </dd></div>
      <div><dt>The building</dt><dd>${typeRows}${guide.busy.suggest ? `<p class="help">Deriving the ${h(guide.candidate)} option from the rules…</p>` : (o ? figureBlock(o, fromSaved ? null : S) : `<p class="help">Choose where to start.</p>`)}</dd></div>
      ${cohousingBlock(o, renderGuide)}
      ${questions ? `<div><dt>Questions</dt><dd>${questions}</dd></div>` : ""}
      <div><dt>What it runs on</dt><dd>${briefEditor(o)}</dd></div>
    </dl>`;
  // a building the figures cannot make waits here: Continue stays off and says which figure to change (17 Nov 2026:
  // 19 storeys in 19.8 m and a floor larger than the lot both went on to the run)
  const probs = o && !guide.busy.suggest ? figureProblems(o, S) : [];
  const ready = !!(o && !guide.busy.suggest) && !probs.length;
  const quiet = `<button type="button" class="btn btn-quiet btn-small" id="guide-back-1">Back to the site</button>`;
  const blocked = probs.length ? `<p class="help warn-text stage-block" id="stage-block">Continue waits for ${probs.length === 1 ? "one figure" : `${probs.length} figures`}: ${h(probs.join("; "))}.</p>` : "";
  const main = `${blocked}<button type="button" class="btn btn-primary" id="guide-next-2"${ready ? "" : " disabled"}${probs.length ? ' aria-describedby="stage-block"' : ""}>${guide.confirmUse ? "Replace its figures, keep the answers →" : "Continue to the run →"}</button>`;
  const lot = [site.zoning_district, site.site_area_m2 ? `${fmtNum(site.site_area_m2)} m²` : "", site.frontage_m != null ? `${fmtNum(site.frontage_m)} × ${fmtNum(site.depth_m)} m` : ""].filter(Boolean).join(" · ");
  const context = `<p class="stage-context">${h(lot)}${districtWords(site)}</p>`;
  return stageCard(2, "What goes on it?", context + dl, foot(quiet, main)) + stageAside(R);
}

/* What the lot and the rules allow before any option: reference, beside the card on a wide screen (open), under it
   otherwise (folded). The rules that apply are listed without verdicts (24 Nov 2026, critique: the probe's "Pass" and
   "Uncertain" stood where the memo then said Fail and Conditional); the verdicts come with the run. */
function stageAside(R) {
  const needs = R ? R.results.filter(r => r.status === "uncertain").length : 0;
  const applies = R ? R.results.filter(r => r.status !== "not_applicable").length : 0;
  const reading = guide.busy.read ? `<p class="help">Reading the rules that apply to this site…</p>`
    : R ? `<details class="fold reading-fold"><summary>${applies} rule${applies === 1 ? "" : "s"} apply here${needs ? ` <span class="cont">· ${needs} need${needs === 1 ? "s" : ""} the option's figures</span>` : ""}</summary><ul class="reading-list">${R.results.map(r => `<li>${readingMark(r.status)} <span>${h(r.title)}</span></li>`).join("")}</ul><p class="help">Their verdicts come with the run, on the option's figures.</p></details>` : `<p class="help">Not read yet.</p>`;
  const open = guide.asideOpen != null ? guide.asideOpen : !!(WIDE_STAGE && WIDE_STAGE.matches);
  return `<details class="card stage-aside" id="stage-aside"${open ? " open" : ""}><summary>What the lot and the rules allow <span class="cont">· before any option</span></summary>
      <div class="aside-body">
        ${R && R.lot ? `<h3 class="aside-h">What the lot takes</h3>${lotTakes(R.lot)}` : ""}
        <h3 class="aside-h">What the rules ask here</h3>${reading}
      </div>
    </details>`;
}

// the aside follows the window across 1600 px, unless the manager opened or closed it by hand
if (WIDE_STAGE && WIDE_STAGE.addEventListener) WIDE_STAGE.addEventListener("change", () => {
  guide.asideOpen = null;
  const a = document.getElementById("stage-aside");
  if (a) a.open = WIDE_STAGE.matches;
});

/* What the lot takes before any option (25 Nov 2026, both panels): the plate the yards leave, the building the schedule
   allows outright with the homes it holds, the provincial small-scale minimum beside it, and what the use table says of
   an apartment building, ground-oriented homes, a shelter and a clinic (suggest.lot_reading). */
// each use with its status's mark, in a column of its own (26 Nov 2026: outline tags of four widths left the kinds ragged,
// and "conditional approval" wore the same tag as "a question for the City")
const USE_WORD = { pass: "Outright", conditional: "Conditional approval", uncertain: "A question for the City", fail: "Not listed" };
function lotTakes(lot) {
  const y = lot.yield || {}, p = lot.plate || {}, s = lot.ssmuh || {}, u = lot.uses;
  const sb = p.setbacks_m || {};
  const ph = p.placeholder_yards || (p.yards_from === "placeholder" ? ["front", "rear", "side"] : []);
  const yardsWord = !ph.length ? "the schedule's" : ph.length === 3 ? "placeholders: the rules hold no yards for this district" : `the schedule's, the ${ph.join(" and ")} a placeholder`;
  const plate = p.area_m2 ? `<p class="dd-line">The plate the yards leave${p.clear_of_kept_m ? `, ${h(fmtNum(p.clear_of_kept_m))} m clear of the building kept` : ""}: <b>${h(fmtNum(p.width_m))} × ${h(fmtNum(p.depth_m))} m</b>, ${h(fmtNum(Math.round(p.area_m2)))} m² <span class="cont">· yards front ${h(sb.front)}, rear ${h(sb.rear)}, sides ${h(sb.side)} m, ${h(yardsWord)}</span></p>`
    : p.clear_of_kept_m ? `<p class="dd-line warn-text">The building kept on the lot, with ${h(fmtNum(p.clear_of_kept_m))} m round it (a placeholder until the City says the separation), leaves no plate inside the yards. Check its outline and floor with the architect: the City's footprints on file can take in more than the house.</p>`
    : `<p class="dd-line warn-text">The yards leave no plate on this lot as fronted.</p>`;
  const build = y.storeys ? `<p class="dd-line">${y.outright ? "Outright" : "Roughly"}: <b>${h(y.storeys)} storeys, ${h(fmtNum(y.gfa_m2))} m²</b>${y.fsr != null ? ` (FSR ${h(y.fsr)})` : ""}, about <b>${h(y.homes ?? "no")} homes</b> <span class="cont">· from ${h(y.from)}; the homes at ${h(y.mix_note)}</span></p>` : "";
  const director = y.discretionary_fsr ? `<p class="dd-line">By the Director of Planning's discretion: <b>up to FSR ${h(y.discretionary_fsr)}</b> <span class="cont">· ${h(y.discretionary_clause || "the schedule")}; a discretionary approval with the permit, never assumed</span></p>` : "";
  const small = s.applies === true ? `<p class="dd-line">The provincial small-scale minimum: <b>${h(s.why.split(";")[0])}</b>${s.why.includes(";") ? ` <span class="cont">· ${h(s.why.split(";").slice(1).join(";").trim())}</span>` : ""}</p>`
    : s.applies === false ? `<p class="dd-line cont">The provincial small-scale minimum does not apply: ${h(s.why)}.</p>` : "";
  const uses = u ? `<ul class="lot-uses">${u.kinds.map(k => `<li><span class="lot-use-st">${marked(k.status, USE_WORD[k.status] || cap(k.status || ""))}</span> <span><b>${h(k.kind)}</b>: ${h(k.finding)}</span></li>`).join("")}</ul><p class="help">From the district's use table (${h(u.rule_id)}). Which use a building is, the City says from the by-law's definitions.</p>`
    : `<p class="help">The rules hold no use table for this district, so whether housing, a shelter or a clinic is a permitted use is not read here.</p>`;
  return `${plate}${build}${director}${small}${uses}<p class="help">Rough figures from the rules, before any option: a starting point, not a permission.</p>`;
}

export const defaultPrograms = () => state.rules.filter(r => r.layer === "E" && /chf|bcbuilds/.test(r.id)).map(r => r.id);

/* The status line's last words after a figure changes: on to the run, or what Continue waits for (17 Nov 2026: it
   said "Continue to the run" while Continue was disabled). */
export function continueWords() {
  const o = stageOptionNow();
  const probs = o ? figureProblems(o, guide.suggestion) : [];
  return probs.length ? `Continue waits for ${probs.length === 1 ? "one figure" : `${probs.length} figures`}: ${probs.map(p => p.split(" (")[0]).join(" and ")}.` : "Continue to the run when it reads right.";
}

/* What the four figures cannot make, in a few words each: storeys taller than the height, a floor larger than the
   plate the setbacks leave. Empty when the building can stand. Pure. */
/* The most and the least a floor can take, floor to floor: under 2.8 m no storey fits, over 6 m it is no storey of
   housing (a lobby or a hall runs to about 6 m). */
const MIN_F2F = 2.8, MAX_F2F = 6;

function figureProblems(o, S) {
  const out = [];
  // storeys are whole and at least one (20 Nov 2026: 0 storeys skipped the floor-to-floor test and went on to the run)
  const st = o.storeys == null || o.storeys === "" ? null : Number(o.storeys);
  if (st != null && !(Number.isInteger(st) && st >= 1))
    out.push(`the storeys (${fmtNum(st)} is not a whole number of floors, 1 or more)`);
  // impossible, not merely tight: no floor to floor of 2.8 m or more makes the storeys in the height (a height a
  // little under storeys × 3.3 m is a lower floor to floor, which the note above the block offers)
  if (st >= 1 && o.height_m != null && Number(o.height_m) / st < MIN_F2F)
    out.push(`the height or the storeys (${fmtNum(st)} storeys in ${fmtNum(o.height_m)} m is ${fmtNum(Math.round(Number(o.height_m) / st * 100) / 100)} m a floor, under the ${MIN_F2F} m any floor needs)`);
  // and not absurdly tall: more than 6 m a floor is not storeys of homes (20 Nov 2026: 300 m on 6 storeys went through)
  if (st >= 1 && o.height_m != null && Number(o.height_m) / st > MAX_F2F)
    out.push(`the height or the storeys (${fmtNum(st)} storeys in ${fmtNum(o.height_m)} m is ${fmtNum(Math.round(Number(o.height_m) / st * 10) / 10)} m a floor, over the ${MAX_F2F} m a floor of homes takes)`);
  const E0 = S && S.envelope;
  const lot = Number((state.site || {}).site_area_m2) || 0;
  const box = E0 && E0.plate_w_m && E0.plate_d_m ? E0.plate_w_m * E0.plate_d_m : (lot || null);
  if (o.gfa_m2 && st >= 1 && box && o.gfa_m2 / st > box * 1.01)
    out.push(`the floor area or the storeys (${fmtNum(Math.round(o.gfa_m2 / st))} m² a floor, more than the ${fmtNum(Math.round(box))} m² the setbacks leave)`);
  return out;
}

/* A figure typed at 02 that no building can have, in the words said beside it; null when it can stand on its own
   (whether it fits the other figures is figureProblems'). `bad`: the field held something that is not a number
   ("-5e"), which an <input type=number> reports as blank. Pure. */
export function figureError(key, raw, bad = false) {
  const what = { storeys: "Storeys", height_m: "Height", gfa_m2: "Floor area", fsr: "FSR", homes: "Homes" }[key] || "This figure";
  const eg = { storeys: "6", height_m: "19.8", gfa_m2: "5,400", fsr: "2.5", homes: "60" }[key] || "a number";
  if (bad) return `${what}: not a number. Enter one such as ${eg}, or leave it blank.`;
  const s = String(raw ?? "").trim().replace(/,/g, "");
  if (s === "") return null;
  const v = Number(s);
  if (!Number.isFinite(v)) return `${what}: not a number. Enter one such as ${eg}, or leave it blank.`;
  if (key === "storeys" && !(Number.isInteger(v) && v >= 1)) return "Storeys: a whole number of floors, 1 or more.";
  if (key === "storeys" && v > 80) return "Storeys: more than 80 is no building this tool can read.";
  if (key === "homes" && !(Number.isInteger(v) && v >= 1)) return "Homes: a whole number, 1 or more.";
  if (key === "homes" && v > 2000) return "Homes: more than 2,000 on one site is no building this tool can read.";
  if (key === "height_m" && !(v > 0)) return "Height: more than 0 m.";
  if (key === "height_m" && v > 6 * 80) return `Height: ${fmtNum(v)} m is taller than any building here; enter metres, such as ${eg}.`;
  if (key === "gfa_m2" && !(v > 0)) return "Floor area: more than 0 m².";
  if (key === "fsr" && !(v > 0)) return "Not a floor space ratio: enter a number such as 2.5.";
  return null;
}

/* The building in four figures, each changed in place; the rest of the suggestion behind one fold. */
function figureBlock(o, S) {
  const site = state.site || {};
  const f = k => (S && S.fields && S.fields[k]) || null;
  const tag = k => {
    if (S && guide.mine[k] !== undefined && String(guide.mine[k]).trim() !== "") return `<span class="fig4-tag yours">yours</span>`;
    const x = f(k);
    if (!x) return "";
    if (x.basis === "envelope") return `<span class="fig4-tag rough" title="the plate the setbacks leave × the storeys the code allows; not a permitted figure">rough</span>`;
    if (!x.rule_id) return `<span class="fig4-tag ph">placeholder</span>`;
    return `<span class="fig4-tag" title="${h(ruleTitle(x.rule_id))}">${h(refNow(x.rule_id) || "rule")}</span>`;
  };
  const homes = Object.values(o.units || {}).reduce((t, v) => t + (Number(v) || 0), 0);
  const lot = Number(site.site_area_m2) || 0;
  const fsr = o.gfa_m2 && lot ? (o.gfa_m2 / lot).toFixed(2) : null;
  // a figure refused is said beside it, and its button points at the words (20 Nov 2026: "-5e" reverted in silence)
  const err = guide.figError || null;
  const cell = (key, k, shown, sub, editable = true, extra = "") => {
    const editing = guide.editFig === key;
    const bad = err && err.key === key;
    // the FSR cell takes an FSR and writes the floor area from it (17 Nov 2026: it opened a floor-area field under
    // the word FSR, so 6.01 typed there became 6.01 m²)
    const raw = key === "fsr" ? fsr : key === "homes" ? (homes || "") : getPath(o, key);
    const whole = key === "storeys" || key === "homes";
    const val = editing
      ? `<input type="number" class="fig4-input" data-fig-input="${h(key)}" value="${h(raw ?? "")}" step="${whole ? 1 : "any"}" min="${whole ? 1 : 0}" inputmode="${whole ? "numeric" : "decimal"}" aria-label="${h(k)}, my figure"${bad ? ` aria-invalid="true" aria-describedby="fig-err-${h(key)}"` : ""}>`
      : (editable ? `<button type="button" class="fig4-v" data-fig="${h(key)}" aria-label="${h(k)}: ${h(shown)}. Change it"${bad ? ` aria-describedby="fig-err-${h(key)}"` : ""}>${h(shown)}</button>` : `<span class="fig4-v">${h(shown)}</span>`);
    return `<div class="fig4-cell${bad ? " has-err" : ""}"><span class="fig4-k">${h(k)}</span>${val}<span class="fig4-sub">${sub || ""}${tag(key === "fsr" ? "gfa_m2" : key === "homes" ? "units.one_bed" : key)}${extra}</span>${bad ? `<span class="fig4-err" id="fig-err-${h(key)}" role="alert">${h(err.msg)}</span>` : ""}</div>`;
  };
  // the storeys at the option's floor-to-floor need a height; a stated height below that is said here, before the run
  // (17 Nov 2026: 4 storeys at 9.9 m made a memo "within 10.7 m" while the elevations drew 13.2 m)
  const f2f = Number(o.floor_to_floor_m) || 3.0;
  const needs = o.storeys != null ? Math.round(o.storeys * f2f * 10) / 10 : null;
  const short = needs != null && o.height_m != null && Number(o.height_m) < needs - 0.5;
  const perStorey = o.storeys >= 1 && o.height_m != null ? Number(o.height_m) / o.storeys : null;
  const heightSub = short ? `<span class="warn-text">needs about ${h(fmtNum(needs))}&nbsp;m</span> `
    : (perStorey > MAX_F2F ? `<span class="warn-text">${h(fmtNum(Math.round(perStorey * 10) / 10))}&nbsp;m a floor</span> ` : "");
  // what the drawings will do about it, and the one figure that changes it, in a line under the four
  // the fix offered is one a building can take: a floor to floor of 2.8 m or more, else a taller height or fewer
  // storeys (17 Nov 2026: 19 storeys in 19.8 m advised a 1.04 m floor to floor)
  const fitF2f = short && o.storeys ? Math.floor(Number(o.height_m) / o.storeys * 100) / 100 : null;
  const fitStoreys = short ? Math.floor(Number(o.height_m) / f2f) : null;
  const heightFix = fitF2f >= 2.8 ? `To draw ${h(fmtNum(o.height_m))}&nbsp;m, set Floor to floor to ${h(fmtNum(fitF2f))}&nbsp;m under All figures.`
    : `Raise the height to about ${h(fmtNum(needs))}&nbsp;m, or plan ${h(fitStoreys)} storeys: that is what ${h(fmtNum(o.height_m))}&nbsp;m holds at ${h(fmtNum(f2f))}&nbsp;m a floor.`;
  // an impossible height is said once, in the note that holds Continue back; a tight one here, with its fix
  const impossible = o.storeys && o.height_m != null && Number(o.height_m) / o.storeys < 2.8;
  const heightLine = short && !impossible ? `<p class="help warn-text fig4-note">The drawings use ${h(fmtNum(needs))}&nbsp;m: ${h(o.storeys)} storeys × ${h(fmtNum(f2f))}&nbsp;m floor to floor. ${heightFix}</p>` : "";
  // a floor area the storeys cannot hold: each floor larger than the plate the setbacks leave (17 Nov 2026: FSR 6.01
  // on 6 storeys asked for 2,178 m² a floor on a 2,174.9 m² lot and passed without a word)
  const E0 = S && S.envelope;
  const boxArea = E0 && E0.plate_w_m && E0.plate_d_m ? E0.plate_w_m * E0.plate_d_m : (lot || null);
  const perFloor = o.gfa_m2 && o.storeys ? o.gfa_m2 / o.storeys : null;
  const floorLine = perFloor && boxArea && perFloor > boxArea * 1.01
    ? `<p class="help warn-text fig4-note">${h(fmtNum(o.gfa_m2))}&nbsp;m² on ${h(o.storeys)} floors is ${h(fmtNum(Math.round(perFloor)))}&nbsp;m² a floor, more than the ${h(fmtNum(Math.round(boxArea)))}&nbsp;m² ${E0 && E0.plate_w_m ? `the setbacks leave (${h(E0.plate_w_m)} × ${h(E0.plate_d_m)}&nbsp;m)` : "of the lot"}: plan ${h(Math.ceil(o.gfa_m2 / boxArea))} storeys or more, or less floor area.</p>` : "";
  const floorCell = lot ? cell("fsr", "FSR", fsr || "—", o.gfa_m2 != null ? `${h(fmtNum(o.gfa_m2))}&nbsp;m² ` : "")
    : cell("gfa_m2", "Floor area", o.gfa_m2 != null ? `${fmtNum(o.gfa_m2)} m²` : "—", "");
  // Homes first (20 Nov 2026: a manager often starts from a number of homes). With a suggestion it is a figure like
  // the others: a count typed here is split by the mix and derived again (fixed units); the mix opens under it
  const tiers = o.rent_tiers_units ? `${h(o.rent_tiers_units.market || 0)} / ${h(o.rent_tiers_units.rgi || 0)} / ${h(o.rent_tiers_units.deep_subsidy || 0)} tiers ` : "";
  const mixBtn = S && S.mix ? ` <button type="button" class="linkish fig4-mix" id="guide-homes" aria-expanded="${!!guide.mixOpen}" aria-controls="guide-mix">the mix</button>` : "";
  const homesCell = cell("homes", "Homes", homes ? String(homes) : "—", tiers, !!(S && S.mix), mixBtn);
  const block = `<div class="fig4">
      ${homesCell}
      ${cell("storeys", "Storeys", o.storeys != null ? String(o.storeys) : "—", "")}
      ${cell("height_m", "Height", o.height_m != null ? `${fmtNum(o.height_m)} m` : "—", heightSub)}
      ${floorCell}
    </div>`;
  // the homes the manager typed, against the floor area that carries them: said in figures, so a building that does
  // not follow the count is seen at once
  const ownHomes = S && UNIT_KEYS.some(u => guide.mine[`units.${u}`] !== undefined && String(guide.mine[`units.${u}`]).trim() !== "");
  const homesLine = ownHomes && homes && o.gfa_m2 ? `<p class="help fig4-note">Your ${h(homes)} homes in ${h(fmtNum(o.gfa_m2))}&nbsp;m² of floor area: about ${h(fmtNum(Math.round(o.gfa_m2 / homes)))}&nbsp;m² a home, corridors and cores included. Change FSR or the storeys to size the building to them.</p>` : "";
  const sketch = sectionSketch(o, S);
  const wrap = inner => `<div class="fig4-wrap"><div class="fig4-main">${inner}</div>${sketch}</div>`;
  if (!S) return wrap(block + heightLine + floorLine) + `<p class="help">${h(o.name || o.id || "The saved option")}: its figures are its file's; change any of them here.</p>${savedFigures(o)}`;
  // what the suggestion is, in the engine's words where it gives them, and what it falls short of (20 Nov 2026: a
  // 4-home outright-sized option read "Suggested, funder-ready")
  const short2 = fallsShort(S);
  const what = `<p class="fig4-what"><span class="fig4-k">Suggested</span> <b>${h(suggestionName(S))}</b>${short2.length ? `<span class="fig4-short"><span class="cont">It falls short:</span> ${h(short2.join("; "))}.</span>` : ""}</p>`;
  // the rough envelope from the lot and the code, offered as the manager's own three figures
  const E = S.envelope;
  const envDiffers = E && E.storeys != null && ["storeys", "height_m", "gfa_m2"].some(k => guide.mine[k] !== undefined || (S.fields[k] || {}).value !== E[k]);
  const envLine = E && E.storeys != null ? `<p class="help env-line"><span class="cont">Rough allowed, from the lot and the code:</span> <b>${h(E.storeys)} storeys · ${h(E.height_m)} m · ${h(fmtNum(E.gfa_m2))} m²</b><span class="cont">${E.plate_w_m != null ? ` (${h(E.storeys)} floors inside a ${h(E.plate_w_m)} × ${h(E.plate_d_m)} m plate box)` : ""}. Not a permission.</span>${envDiffers ? ` <button class="btn btn-quiet btn-small" type="button" id="guide-use-envelope">Use the rough envelope</button>` : ""}</p>` : "";
  return what + wrap(block + heightLine + floorLine + homesLine) + envLine + (guide.mixOpen ? mixPanel(S) : "") + allFigures(S);
}

const UNIT_KEYS = ["studio", "one_bed", "two_bed", "three_bed_plus"];

/* A small section through the lot beside the four figures (20 Nov 2026, Kai: drawings where they help): the ground,
   the lot's front and rear, the allowed mass as a heavy dashed outline and the proposed one filled, each at its own
   height, the proposed one with its floors. Drawn at true proportion and fitted to the box, so an impossible figure
   looks it (0 storeys draws no floors; 300 m on 6 storeys a tower of 50 m floors over a lot gone narrow). Drawn on
   white paper in the drawing tokens (app.css, .sec4); labels at 11.5 px. Pure. */
function sectionSketch(o, S) {
  const site = state.site || {};
  const E = (S && S.envelope) || null;
  const sb = o.setbacks_m || (S && S.option && S.option.setbacks_m) || {};
  const front = Math.max(0, Number(sb.front) || 0), rear = Math.max(0, Number(sb.rear) || 0);
  const turned = !!(site.front_face && site.front_face.street);
  const siteD = Number(turned ? site.frontage_m : site.depth_m) || 0, siteW = Number(turned ? site.depth_m : site.frontage_m) || 0;
  const st = o.storeys == null || o.storeys === "" ? null : Number(o.storeys);
  // the plate's depth: the plate box the setbacks leave; where they leave none (RT-3's rear yard on a shallow lot), the
  // floor the figures ask for laid across the frontage, from the front yard, overhanging the rear line as it does
  let plateD = E && E.plate_d_m ? Number(E.plate_d_m) : (siteD > front + rear ? siteD - front - rear : 0);
  if (!(plateD > 0) && o.gfa_m2 && st >= 1 && siteW) plateD = o.gfa_m2 / st / siteW;
  const D = siteD > 0 ? siteD : front + plateD + rear;
  if (!(D > 0) || !(plateD > 0)) return "";
  const f2f = Number(o.floor_to_floor_m) || 3;
  const Hp = o.height_m != null && o.height_m !== "" ? Number(o.height_m) : (st >= 1 ? st * f2f : null);
  const Ha = E && E.height_m != null ? Number(E.height_m) : null;
  if (!(Hp > 0) && !(Ha > 0)) return "";
  // the proposed plate's depth follows its floor against the plate box (a floor larger than the box overhangs it)
  const plateA = E && E.plate_w_m && E.plate_d_m ? E.plate_w_m * E.plate_d_m : null;
  const perFloor = o.gfa_m2 && st >= 1 ? o.gfa_m2 / st : null;
  const dP = plateD * (plateA && perFloor ? Math.min(3, Math.max(0.2, Math.sqrt(perFloor / plateA))) : 1);
  const W = 248, Hh = 184, padL = 22, padR = 104, top = 16, bottom = 24;
  const zmax = Math.max(Hp || 0, Ha || 0, 9) * 1.04;
  const s = Math.min((W - padL - padR) / Math.max(D, front + dP), (Hh - top - bottom) / zmax);
  const g = Hh - bottom, X = x => padL + x * s, Z = z => g - z * s, f = n => n.toFixed(1);
  let svg = `<line class="sec4-ground" x1="4" y1="${f(g)}" x2="${f(X(D) + 12)}" y2="${f(g)}"/>`;
  svg += `<line class="sec4-lot" x1="${f(X(0))}" y1="${f(g - 5)}" x2="${f(X(0))}" y2="${f(g + 5)}"/><line class="sec4-lot" x1="${f(X(D))}" y1="${f(g - 5)}" x2="${f(X(D))}" y2="${f(g + 5)}"/>`;
  if (Hp > 0) {
    svg += `<rect class="sec4-prop" x="${f(X(front))}" y="${f(Z(Hp))}" width="${f(dP * s)}" height="${f(Hp * s)}"/>`;
    if (st >= 1 && Number.isInteger(st) && st <= 80) for (let k = 1; k < st; k++) svg += `<line class="sec4-floor" x1="${f(X(front))}" y1="${f(Z(k * Hp / st))}" x2="${f(X(front) + dP * s)}" y2="${f(Z(k * Hp / st))}"/>`;
  }
  if (Ha > 0) svg += `<rect class="sec4-allow" x="${f(X(front))}" y="${f(Z(Ha))}" width="${f(plateD * s)}" height="${f(Ha * s)}"/>`;
  // the two heights beside the lot, pushed apart where they would overprint
  const lx = W - padR + 8;
  const allowWord = !E ? "" : E.basis === "schedule" ? "outright" : E.basis === "toa" ? "TOA minimum" : E.basis === "benchmark" ? "benchmark" : "rough";
  const tags = [];
  if (Hp > 0) tags.push({ y: Z(Hp) + 4, cls: "sec4-t-prop", text: `${fmtNum(Math.round(Hp * 10) / 10)} m`, sub: st != null ? `${fmtNum(st)} storey${st === 1 ? "" : "s"}` : "storeys not given" });
  if (Ha > 0) tags.push({ y: Z(Ha) + 4, cls: "sec4-t-allow", text: `${fmtNum(Ha)} m`, sub: allowWord });
  tags.sort((a, b) => a.y - b.y);
  for (let k = 1; k < tags.length; k++) tags[k].y = Math.max(tags[k].y, tags[k - 1].y + 30);
  for (const t of tags) { t.y = Math.min(t.y, g - 16); }
  for (let k = tags.length - 2; k >= 0; k--) tags[k].y = Math.min(tags[k].y, tags[k + 1].y - 30);
  for (const t of tags) svg += `<text class="${t.cls}" x="${lx}" y="${f(Math.max(12, t.y))}">${h(t.text)}<tspan class="sec4-t-sub" x="${lx}" dy="14">${h(t.sub)}</tspan></text>`;
  // the street under its end of the ground; the rear under the lot's far line, or past it where the lot is drawn narrow
  const wideLot = X(D) - 4 >= 80;
  svg += `<text class="sec4-t-sub" x="4" y="${f(g + 17)}">street</text><text class="sec4-t-sub" x="${f(wideLot ? X(D) : X(D) + 6)}" y="${f(g + 17)}"${wideLot ? ' text-anchor="end"' : ""}>rear</text>`;
  const label = `Section through the lot: proposed ${Hp > 0 ? `${fmtNum(Math.round(Hp * 10) / 10)} metres` : "no height"}${st != null ? `, ${fmtNum(st)} storeys` : ""}${Ha > 0 ? `; allowed (${allowWord}) ${fmtNum(Ha)} metres` : ""}`;
  return `<figure class="fig4-sketch"><svg class="sec4" viewBox="0 0 ${W} ${Hh}" width="${W}" height="${Hh}" role="img" aria-label="${h(label)}">${svg}</svg><figcaption>Section, schematic: proposed filled${Ha > 0 ? `, ${allowWord} dashed` : ""}</figcaption></figure>`;
}

function mixPanel(S) {
  const M = S.mix;
  if (!M) return "";
  const shares = guide.mixShares || M.shares || { studio: 0.2, one_bed: 0.4, two_bed: 0.32, three_bed_plus: 0.08 };
  return `<div class="sg-mix" id="guide-mix">
      <div class="mix-row">
        <label class="field"><span class="label">The mix</span><select id="guide-mix-preset"><option value="">${M.source === "yours" ? "your shares" : "the starting mix"}</option>${Object.entries(M.presets || {}).map(([k, p]) => `<option value="${h(k)}" title="${h(p.note || "")}">${h(cap(k.replace(/_/g, " ")))} · ${["studio", "one_bed", "two_bed", "three_bed_plus"].map(u => Math.round((p.shares[u] || 0) * 100)).join(" / ")}%</option>`).join("")}</select></label>
        ${[["studio", "Studio"], ["one_bed", "1-bed"], ["two_bed", "2-bed"], ["three_bed_plus", "3-bed+"]].map(([u, l]) => `<label class="field"><span class="label">${l} %</span><input type="number" class="mix-share" data-unit="${u}" min="0" max="100" step="1" value="${h(Math.round((shares[u] || 0) * 100))}" aria-label="${l}, share of homes"></label>`).join("")}
      </div>
      <div class="form-actions"><button class="btn btn-small" type="button" id="guide-mix-apply">Derive with this mix</button><span class="help">Homes sized at the BC Housing minimum net areas (${["studio", "one_bed", "two_bed", "three_bed_plus"].map(u => (M.unit_areas_m2 || {})[u]).join(" / ")} m² + ${Math.round(((M.allowance || 1.1) - 1) * 100)}%); the family-unit minimums still apply.</span></div>
    </div>`;
}

/* A figure as the stage shows it and takes it: a share as a percentage. */
const shareShown = (k, v) => (typeof v === "number" ? shareToScreen(k, v) : v);

/* A row's label in a status sentence. */
const rowLabel = k => { const r = GUIDE_FIELDS.find(([x]) => x === k); return r ? r[1] : (fieldOf("option", k) || {}).label || k; };

// suggest.UNFUNDED_FULLEST: funder-ready's words where no public funding is sought
const UNFUNDED_FULLEST = "the most the site gets: the schedule's limits, or the transit-oriented minimum for its tier";

/* What a figures fold holds, in words, from the keys it shows (5 Dec 2026, the role pass: a homeowner's fold said "rent
   tiers" and "the funders' terms" and held neither). */
function figuresHold(keys) {
  const has = t => keys.some(t);
  return [[k => k.startsWith("units."), "the mix"], [k => k.startsWith("rent_tiers_units."), "rent tiers"],
    [k => k === "accessible_units", "accessible homes"],
    [k => ["share_below_hils", "housing_agreement_years", "below_market_unit_share", "below_market_discount"].includes(k), "the funders' terms"],
    [k => k.startsWith("setbacks_m."), "setbacks"], [k => k === "floor_to_floor_m", "floor to floor"]]
    .filter(([t]) => has(t)).map(([, w]) => w).join(", ");
}

/* A saved option's every figure, typed over in place, behind one fold (26 Nov 2026, the 24 Nov critique: a manager
   who wanted to change a fifth figure was sent to the Architect layout). Grouped as All figures groups a suggestion's;
   an edit writes the option, as the money at 03 does. */
function savedFigures(o) {
  // the storeys, the height and the floor area are the four figures' above, typed over there (26 Nov 2026, the
  // critique: two edit surfaces for one value)
  const GROUPS = [
    ["The approval route", k => k === "rezoning_path"],
    ["The homes", k => k.startsWith("units.") || k.startsWith("rent_tiers_units.") || k === "accessible_units"],
    ["The funders' terms", k => ["share_below_hils", "housing_agreement_years", "below_market_unit_share", "below_market_discount"].includes(k)],
    ["Drawing assumptions", k => ["replacement_trees_proposed", "floor_to_floor_m"].includes(k) || k.startsWith("setbacks_m.")],
  ];
  const row = ([k, label, kind]) => {
    const v = getPath(o, k), text = kind === "text", share = isShare(k);
    return `<label class="field sf-row"><span class="label">${h(label)}${share ? " (%)" : ""}</span><input type="${text ? "text" : "number"}" class="fin-input" data-key="${h(k)}" data-what="the option"${text ? ' data-text="1"' : ` step="${kind === "int" ? 1 : "any"}" inputmode="decimal"`}${share ? ' data-share="1"' : ""} value="${h(v == null ? "" : shareShown(k, v))}" placeholder="blank"></label>`;
  };
  const groups = GROUPS.map(([title, test]) => { const fs = GUIDE_FIELDS.filter(([k]) => test(k)); return fs.length ? `<div class="sg-group"><h4 class="sg-head">${h(title)}</h4><div class="fin-rows">${fs.map(row).join("")}</div></div>` : ""; }).join("");
  const keys = GUIDE_FIELDS.filter(([k]) => GROUPS.some(([, t]) => t(k))).map(([k]) => k);
  return `<details class="fold all-figures saved-figures"><summary>The option's other ${keys.length} figures <span class="cont">· ${h(figuresHold(keys))}</span></summary><div class="sg-rows">${groups}</div></details>`;
}

/* The suggestion's every figure, each Suggested | Mine with what it rests on: behind one fold. */
function allFigures(S) {
  const CORE = new Set(["storeys", "height_m", "gfa_m2"]);
  const rowOf = ([k, label, kind]) => {
    const f = S.fields[k] || { value: null, rule_id: null, note: `no rule in the stack derives this for ${state.site && state.site.zoning_district ? state.site.zoning_district : "this district"}: enter it, or leave it blank and the memo says the envelope was not assessed` };
    if (guide.mine[k] === undefined && (f.value === null || f.value === undefined) && CORE.has(k)) guide.mine[k] = "";
    const mine = guide.mine[k];
    const isMine = mine !== undefined;
    if (isShare(k)) label = `${label} (%)`;
    // a figure no rule derives says so in words, not a dash (17 Nov 2026: "Rezoning path —")
    const sv = f.value === null || f.value === undefined ? (kind === "text" ? "not derived" : "—")
      : (typeof f.value === "number" ? fmtNum(shareShown(k, f.value)) : String(f.value));
    const rests = f.rule_id ? `<span class="sg-ref" title="${h(ruleTitle(f.rule_id))}">${h(refNow(f.rule_id) || ruleTitle(f.rule_id))}</span>` : (f.basis === "envelope" ? `<span class="sg-ref ph">rough</span>` : `<span class="sg-ref ph">placeholder</span>`);
    return `<div class="sg-row" data-key="${h(k)}">
      <div class="sg-label">${h(label)}${rests}</div>
      <div class="sg-pick seg" role="group" aria-label="${h(label)}: suggested or mine">
        <button class="segbtn" type="button" data-pick="suggested" aria-pressed="${!isMine}">Suggested</button>
        <button class="segbtn" type="button" data-pick="mine" aria-pressed="${isMine}">Mine</button>
      </div>
      <div class="sg-value">${isMine ? `<input type="${kind === "text" ? "text" : "number"}" class="sg-input" value="${h(mine)}"${kind === "int" ? ' step="1"' : (kind === "number" ? ' step="any"' : "")} aria-label="${h(label)}, my figure"${CORE.has(k) && mine === "" ? ' placeholder="yours to enter"' : ""}>` : `<b>${h(sv)}</b>`}</div>
    </div>`;
  };
  const GROUPS = [
    ["The envelope", k => ["rezoning_path", "storeys", "height_m", "gfa_m2"].includes(k)],
    ["The homes", k => k.startsWith("units.") || k.startsWith("rent_tiers_units.") || k === "accessible_units"],
    ["The funders' terms", k => ["share_below_hils", "housing_agreement_years", "below_market_unit_share", "below_market_discount"].includes(k)],
    ["Drawing assumptions", k => ["replacement_trees_proposed", "floor_to_floor_m"].includes(k) || k.startsWith("setbacks_m.")],
  ];
  const shown = GUIDE_FIELDS.filter(([k]) => S.fields[k] || CORE.has(k)).map(([k]) => k), n = shown.length;
  const rows = GROUPS.map(([title, test]) => {
    const fields = GUIDE_FIELDS.filter(([k]) => test(k) && (S.fields[k] || CORE.has(k)));
    return fields.length ? `<div class="sg-group"><h4 class="sg-head">${h(title)}</h4>${fields.map(rowOf).join("")}</div>` : "";
  }).join("");
  return `<details class="fold all-figures" id="all-figures"${guide.allOpen ? " open" : ""}><summary>All ${n} figures <span class="cont">· ${h(figuresHold(shown))}, each with what it rests on</span></summary><div class="sg-rows">${rows}</div></details>`;
}

/* What the suggestion leaves to a person that no question above settles: one quiet line each. */
function leftToPerson(S, fromSaved) {
  if (!S || fromSaved || !S.unsure || !S.unsure.length) return "";
  const rest = S.unsure.filter(u => !ANSWERS[u.key]);
  if (!rest.length) return "";
  return `<ul class="left-list">${rest.map(u => `<li><b>${h(keyLabel(u.key))}</b>: ${h(u.why)}. <span class="cont">${h(u.who)}.</span></li>`).join("")}</ul>`;
}

// ---- 03 run

/* Capital sources named with their status (25 Nov 2026): option.finance.sources [{name, kind, amount_cad, status}], read
   by proforma.named_sources. One row each; a row with no amount is kept here and not counted. */
const SOURCE_KINDS = [["grant", "Grant"], ["equity", "Equity"], ["loan", "Loan"], ["land", "Land or in kind"], ["other", "Other"]];
const SOURCE_STATUSES = [["committed", "Committed"], ["applied", "Applied for"], ["assumed", "Assumed"]];
function sourcesEditor(fin) {
  const rows = Array.isArray(fin.sources) ? fin.sources : [];
  const sel = (name, opts, v, i, label) => `<select data-src="${i}" data-f="${name}" aria-label="${h(label)}">${opts.map(([k, w]) => `<option value="${k}"${(v || (name === "status" ? "assumed" : "grant")) === k ? " selected" : ""}>${h(w)}</option>`).join("")}</select>`;
  // data-label: on a phone the table's head is hidden and each cell shows its own key (26 Nov 2026: four fields with only
  // their placeholders to say what they were)
  const row = (s, i) => `<tr><td data-label="Source"><input type="text" data-src="${i}" data-f="name" value="${h(s.name || "")}" placeholder="who gives it" aria-label="Source ${i + 1}: name"></td>
      <td data-label="Kind">${sel("kind", SOURCE_KINDS, s.kind, i, `Source ${i + 1}: kind`)}</td>
      <td data-label="Amount ($)"><input type="number" min="0" step="any" inputmode="decimal" data-src="${i}" data-f="amount_cad" value="${h(s.amount_cad ?? "")}" placeholder="$" aria-label="Source ${i + 1}: amount in dollars"></td>
      <td data-label="Status">${sel("status", SOURCE_STATUSES, s.status, i, `Source ${i + 1}: status`)}</td>
      <td><button type="button" class="btn btn-quiet btn-small" data-src-remove="${i}" aria-label="Remove source ${i + 1}">Remove</button></td></tr>${s.kind === "loan" ? `
      <tr class="src-loan"><td colspan="5"><span class="cont">Repaid at</span> <input type="number" min="0" step="any" inputmode="decimal" data-src="${i}" data-f="rate_pct" value="${h(s.rate_pct ?? "")}" placeholder="%" aria-label="Source ${i + 1}: interest rate, percent"> <span class="cont">% over</span> <input type="number" min="1" step="1" inputmode="numeric" data-src="${i}" data-f="amortization_years" value="${h(s.amortization_years ?? "")}" placeholder="years" aria-label="Source ${i + 1}: amortization in years"> <span class="cont">years · blank: this screen's mortgage terms. Its payment comes off what the net income can carry.</span></td></tr>` : ""}`;
  return `<div class="src-editor"><p class="label">Capital sources, each with its status</p>
      ${rows.length ? `<table class="plain src-edit"><thead><tr><th scope="col">Source</th><th scope="col">Kind</th><th scope="col">Amount ($)</th><th scope="col">Status</th><th><span class="sr-only">Remove</span></th></tr></thead><tbody>${rows.map(row).join("")}</tbody></table>` : ""}
      <button type="button" class="btn btn-small" id="src-add">Add a source</button>
      <p class="help">A City grant, a foundation, a partner's loan, your own reserves. Each is counted in the funding and listed with its status; a stack that closes only with sources not yet committed reads Unsure.</p></div>`;
}

function cardRun() {
  const site = state.site || {};
  const o = state.option || {};
  const fin = o.finance || {};
  const ownerType = String(site.owner_type || "").toLowerCase();
  const nominal = /church|society|non.?profit|co-?op|first.?nation|municipal|city|province|government/.test(ownerType);
  const busy = !!state.running;
  // the owner in the words the question offered ("the City", not "a municipality"; 17 Nov 2026)
  const owner = site.owner_type ? ansWord("owner_type", site.owner_type) : "";
  const ownerIs = /^(the|a|an) /i.test(owner) ? owner.charAt(0).toLowerCase() + owner.slice(1) : `${/^[aeiou]/i.test(owner) ? "an" : "a"} ${owner.toLowerCase()}`;
  // how this person's money is read (5 Dec 2026, the role pass; roles.js moneyViewFor, proforma.MONEY_VIEWS): the
  // figures asked are the ones that view reads, and nothing on grants, rents or loans where it reads none
  const role = roleProfile();
  const view = moneyViewFor(role, { ...o, public_funding: fundingSought() === false ? false : o.public_funding });
  const VIEW_KEYS = {
    rental: ["finance.land_cost_cad", "finance.land_value_cad", "finance.hard_cost_per_m2_cad", "finance.non_residential_cost_per_m2_cad", "finance.non_residential_income_cad_year", "finance.equity_cad"],
    sale: ["finance.land_cost_cad", "finance.hard_cost_per_m2_cad", "finance.sale_price_per_m2_cad", "finance.non_residential_cost_per_m2_cad"],
    cost: ["finance.hard_cost_per_m2_cad"],
    household: ["finance.land_cost_cad", "finance.hard_cost_per_m2_cad"],
  };
  const shownKeys = view ? VIEW_KEYS[view] : FINANCE_FIELDS.map(([k]) => k).filter(k => k !== "finance.sale_price_per_m2_cad");
  // each figure says what a blank means and what the tool counts itself (20 Nov 2026: three bare dollar fields)
  const finHelp = { "finance.land_cost_cad": view === "household" ? "What the land costs the group, if it is bought. Blank: the building alone, with no land in it."
      : view ? "The price agreed, or the assessed value. Blank leaves the money answer unsure." : "Leave it blank if the church or society is giving the land: it counts at a nominal value.",
    "finance.equity_cad": "Cash you bring. Blank means none.",
    "finance.sale_price_per_m2_cad": "What homes like these sell for nearby, a m² of their own floor (an appraiser's or a realtor's figure). Blank: no sale is assumed.",
    "finance.hard_cost_per_m2_cad": view === "cost" || view === "household" ? "A builder's or a quantity surveyor's rate. Blank: the tool's catalogue figure for small wood-frame buildings, a placeholder."
      : "A cost consultant's figure. Blank: the tool's wood-frame base.",
    "finance.non_residential_cost_per_m2_cad": "Community space or shops. Blank: priced like the homes.",
    "finance.non_residential_income_cad_year": "Rent or a contribution. Blank: none.",
    "finance.non_residential_funding_cad": "A capital campaign or a partner. Blank: none.",
    "finance.other_grants_cad": "Beyond the Community Housing Fund's grant, which the tool counts itself when the fund is targeted. Better: name each below with its status.",
    "finance.land_value_cad": "An assessed or appraised value. Over the land figure, the difference is the owner's contribution, in kind." };
  const fields = FINANCE_FIELDS.filter(([k]) => shownKeys.includes(k)).map(([k, label]) => { const hid = `fin-help-${k.split(".")[1]}`; return `<label class="field"><span class="label">${h(label)}</span><input type="number" step="any" inputmode="decimal" class="fin-input" data-key="${h(k)}" value="${h(getPath(fin, k.split(".")[1]) ?? "")}" placeholder="${k.endsWith("land_cost_cad") ? (view === "household" ? "blank: none" : nominal && !view ? "blank: nominal" : "blank: unsure") : /\bblank:/i.test(finHelp[k] || "") ? "blank" : "blank: none"}" aria-describedby="${hid}"><span class="help" id="${hid}">${h(finHelp[k] || "")}</span></label>`; }).join("");
  const FOLD_TITLE = { rental: "Land, building cost and equity", sale: "Land, building cost and the sale price", household: "Land and the building's cost", cost: "The building's cost" };
  const foldNote = !view && nominal ? `· the land counts at a nominal value: the owner is ${h(ownerIs)}` : "· only you know these";
  const foldHelp = view === "household" ? "The memo shares the cost equally over the households: the building at a catalogue rate, a placeholder, with any land price entered."
    : view === "sale" ? "The margin is the homes' sales less the capital cost; with no sale price, nothing is assumed."
    : view === "rental" ? "Every home at the CMHC survey's market rent; no program's grant is counted. A blank land price leaves the money answer unsure."
    : nominal ? "A blank land figure carries the land at a nominal value on a long lease." : (site.owner_type ? "Enter the assessed value or the agreed price; a blank leaves the money answer unsure." : "Name the owner at 01, or enter a land price here.");
  const money = `<details class="fold money-fold"${!view && nominal && !Object.values(fin).some(v => v != null) ? "" : " open"}><summary>${h(FOLD_TITLE[view] || "Land, equity and other grants")} <span class="cont">${foldNote}</span></summary>
      <div class="fin-rows">${fields}</div>
      <p class="help">${h(foldHelp)}</p>
      ${!view || view === "rental" ? sourcesEditor(fin) : ""}
    </details>`;
  // the option's name, the manager's to give (26 Nov 2026: the third panel could not tell their runs apart)
  const nameField = `<label class="field ask-name"><span class="label">The option's name</span><input type="text" class="fin-input" data-key="name" data-text="1" data-what="the option's name" value="${h(o.name || "")}" placeholder="e.g. Five storeys, family homes over the hall" maxlength="90" aria-describedby="ask-name-help"><span class="help" id="ask-name-help">How the memo, the run lists and the comparison name this option.</span></label>`;
  // what the memo asks of its reader (25 Nov 2026): the front sheet's last line
  // the example is the role's own (5 Dec 2026, the role pass: "the board's approval" was asked of a developer)
  const askEg = role && role.cohousing ? "the group's agreement to hire an architect" : role && role.money === "tenure" ? "a go-ahead to buy the lot and commission the design" : "approval to spend on pre-development design";
  const decision = `<label class="field ask-decision"><span class="label">What are you asking for?</span><input type="text" class="fin-input" data-key="decision_sought" data-text="1" data-what="the decision wanted" value="${h(o.decision_sought || "")}" placeholder="e.g. ${h(askEg)}" aria-describedby="ask-decision-help"><span class="help" id="ask-decision-help">The memo's front sheet prints it as the decision wanted. Blank: not stated.</span></label>`;
  // what it takes to run: the operator's own figures, each over a placeholder; staffing and a subsidy are never assumed
  // (23 Nov 2026). The same inputs as the money above: a blank is a normal answer and says what the tool uses instead.
  const opsIn = o.operations || {};
  const supported = ["supportive", "transitional", "shelter"].includes(String(o.housing_type || ""));
  const opsHelp = { "operations.rent_market_monthly_cad": "Blank: the CMHC survey's average.",
    "operations.rent_rgi_monthly_cad": "Blank: BC Housing's estimate, 30% of 70% of the Housing Income Limit.",
    "operations.rent_deep_monthly_cad": "Blank: the shelter allowance by bedrooms ($500, $695, $769). 0 for a shelter.",
    "operations.subsidy_term_years": "Blank: no term, so no loan is sized on the subsidy.",
    "operations.replacement_reserve_per_unit_year_cad": "Blank: the $600 placeholder.",
    "operations.vacancy_rate": "A percent (2) or a share (0.02). Blank: the CMHC market rate, 3.7%.",
    "operations.operating_cost_per_bed_year_cad": "Shelter beds beside homes. Blank: each bed costed as a home.",
    "operations.subsidy_source": "The funder and the agreement, in a few words.",
    "operations.operating_cost_per_unit_year_cad": "Blank: the placeholder in the assumptions.",
    "operations.support_staffing_cad_year": supported ? "Never assumed. Blank leaves the money answer unsure." : "Blank: none.",
    "operations.operating_subsidy_cad_year": "What the operator has or is seeking. Blank: none." };
  // the figures of a part of a mixed building show only where the option has that part (26 Nov 2026), read by their path;
  // a market rental is asked only what it reads (5 Dec 2026): the market rent and the running costs
  const RENTAL_OPS = ["operations.rent_market_monthly_cad", "operations.operating_cost_per_unit_year_cad", "operations.replacement_reserve_per_unit_year_cad", "operations.vacancy_rate"];
  const opsFields = OPERATING_FIELDS.filter(([k, , , part]) => (!part || hasPart(o, part)) && (view !== "rental" || RENTAL_OPS.includes(k))).map(([k, label, type]) => { const hid = `ops-help-${k.replace(/\W/g, "-")}`, text = type === "text"; return `<label class="field"><span class="label">${h(label)}</span><input type="${text ? "text" : "number"}"${text ? "" : ' step="any" min="0" inputmode="decimal"'} class="fin-input" data-key="${h(k)}"${text ? ' data-text="1"' : ""} value="${h(getPath(o, k) ?? "")}" placeholder="blank" aria-describedby="${hid}"><span class="help" id="${hid}">${h(opsHelp[k] || "")}</span></label>`; }).join("");
  const partConfirm = ["supportive", "shelter"].filter(p => hasPart(o, p)).map(p => `<p class="field ops-confirm"><label><input type="checkbox" class="ops-part-confirmed" data-key="operations.parts.${p}.subsidy_confirmed"${getPath(o, `operations.parts.${p}.subsidy_confirmed`) === true ? " checked" : ""}> The ${p === "shelter" ? "shelter's" : "supportive homes'"} own subsidy is confirmed</label></p>`).join("");
  const opsFold = view === "rental" ? `<details class="fold money-fold"${Object.values(opsIn).some(v => v != null && v !== "") ? " open" : ""}><summary>What it takes to run <span class="cont">· your rents and running costs, if you have them</span></summary>
      <div class="fin-rows">${opsFields}</div>
      <p class="help">The memo prints an operating table from these, and the debt the rent carries.</p>
    </details>`
    : view ? ""
    : `<details class="fold money-fold"${supported || Object.values(opsIn).some(v => v != null && v !== "") ? " open" : ""}><summary>What it takes to run <span class="cont">· ${supported ? "support staffing and who pays for it decide this kind of housing" : "the operator's rents and running costs, if you have them"}</span></summary>
      <div class="fin-rows">${opsFields}</div>
      <p class="field ops-confirm"><label><input type="checkbox" id="ops-confirmed"${opsIn.subsidy_confirmed === true ? " checked" : ""}> The operating subsidy is confirmed, with an agreement in hand</label></p>${partConfirm}
      <p class="help">The memo prints an operating table from these and the subsidy needed a home a month. A subsidy not yet confirmed is shown as sought.</p>
    </details>`;
  // what the suggestion falls short of travels with it to the run (20 Nov 2026)
  const short3 = guide.suggestion && guide.suggestionUsed && !state.optionId ? fallsShort(guide.suggestion) : [];
  // a reader in plain words (a homeowner) is asked for no board decision and no funding stack: the money is the
  // building's cost alone (5 Dec 2026, Kai: "building cost only"), a catalogue rate unless a builder's rate is typed
  const dl = plainRole() ? `<dl class="stage-dl">
      <div><dt>The building</dt><dd>${nameField}<p class="dd-line">${optionSummary(o, state.site)}</p></dd></div>
      <div><dt>The cost</dt><dd><p class="dd-line cont">The memo gives a rough building cost: the floor area at a catalogue rate for small wood-frame buildings, with soft costs (fees and permits) and a contingency. It is a placeholder, not a quote, and leaves out the land. A builder or a quantity surveyor prices the real thing.</p><div class="fin-rows">${fields}</div></dd></div>
      <div><dt>Rules as of</dt><dd><p class="dd-line">${h(dateWords($("#as-of").value || todayISO()))} <span class="cont">· the zoning and the other rules in force that day are read</span></p></dd></div>
    </dl>` : `<dl class="stage-dl">
      <div><dt>The option</dt><dd>${nameField}<p class="dd-line">${optionSummary(o, state.site)}</p>${short3.length ? `<p class="dd-line fig4-short"><span class="cont">It falls short:</span> ${h(short3.join("; "))}.</p>` : ""}</dd></div>
      <div><dt>The ask</dt><dd>${decision}</dd></div>
      <div><dt>Money in</dt><dd>${money}${opsFold}<details class="fold"><summary>The assumptions the money counts with</summary>${stageMoney()}</details></dd></div>
      <div><dt>Rules as of</dt><dd><p class="dd-line">${h(dateWords($("#as-of").value || todayISO()))} <span class="cont">· the date in the top bar; the rules in force that day are read</span></p></dd></div>
    </dl>`;
  const quiet = `<button type="button" class="btn btn-quiet btn-small" id="guide-back-2">Back to the option</button>`;
  // the shortcut is labelled as one (20 Nov 2026: a bare "Ctrl+Enter" beside the button read as stray text); over a
  // memo nothing has changed since, the run waits and says why (runs.js refuses it too)
  const moved = dateMovedFrom(state.run);
  const fresh = !!(state.run && !state.runStale && !moved);
  const main = fresh
    ? `<span class="kbd-help" id="run-kbd">Nothing has changed since ${h(rev(state.run.run_id))}</span><button type="button" class="btn btn-primary" id="guide-run" aria-disabled="true" aria-describedby="run-kbd">Run again</button>`
    : `<span class="kbd-help" id="run-kbd">Shortcut <kbd>Ctrl</kbd>+<kbd>Enter</kbd></span><button type="button" class="btn btn-primary" id="guide-run" aria-keyshortcuts="Control+Enter" aria-describedby="run-kbd"${busy ? " disabled" : ""}>${busy ? "Running…" : state.run ? (moved ? `Run again as of ${h(dateWords($("#as-of").value || todayISO()))}` : "Run again") : "Run the rules"}</button>`;
  return stageCard(3, plainRole() ? "Check it, then run the rules" : "Money in, then run", dl, foot(quiet, main));
}

// ---- wiring the card

function wireStage(el) {
  const on = (sel, fn) => { const b = $(sel, el); if (b) b.addEventListener("click", fn); };
  if (guide.step === 2) wireBriefEditor(el, stageOptionNow(), renderStage);
  wireAsk(el);
  on("#stage-back", backToMemo);
  on("#stage-resume", () => resumeDraft(stageDraft || readDraft()).catch(e => toast(e.message, true)));
  on("#stage-discard", () => { discardDraft(); renderStage(); });
  on("#stage-demo", () => loadDemo().catch(e => toast(e.message, true)));
  $$("[data-open-run]", el).forEach(b => b.addEventListener("click", () => openRun(b.dataset.openRun).catch(e => toast(e.message, true))));
  // 01
  const addr = $("#guide-address", el);
  if (addr) {
    addr.addEventListener("input", () => { guide.address = addr.value; });
    addr.addEventListener("keydown", e => { if (e.key === "Enter") { e.preventDefault(); guideLookup(); } });
  }
  on("#guide-lookup", guideLookup);
  wirePick($("#stage-pick-under", el));
  // back to the blank card, on the way the parcel was found: the map's chosen lot, or the address field
  const wayIn = onMap => { const p = onMap && ($("#stage-pick-read") || $("#stage-pick")); if (p) { p.focus({ preventScroll: true }); return; } const a = $("#guide-address"); if (a) { a.focus(); a.select(); } };
  on("#guide-lookup-again", () => { const onMap = String((((guide.lookup || {}).site || {}).lookup || {}).geocoded_as || "").includes("chosen on the map"); guide.lookup = null; renderGuide(); wayIn(onMap); });
  const nearBtn = $("#guide-lookup-nearest", el);
  if (nearBtn) nearBtn.addEventListener("click", () => { guide.address = nearBtn.dataset.address.split(",")[0]; guide.lookup = null; guideLookup(); });
  on("#guide-use-site", guideUseSite);
  const saved = $("#guide-saved-site", el);
  if (saved) saved.addEventListener("change", () => useSavedSite(saved.value));
  wireCohousing(el, renderGuide);
  // more than one lot, and the district the run reads
  const adj = $("#guide-adjoin", el);
  if (adj) {
    adj.addEventListener("input", () => { guide.adjoin = adj.value; });
    adj.addEventListener("keydown", e => { if (e.key === "Enter") { e.preventDefault(); guideAdjoin(); } });
  }
  on("#guide-adjoin-go", guideAdjoin);
  wireNear($("#stage-near", el));
  const tested = $("#guide-tested", el);
  if (tested) tested.addEventListener("change", () => guideTestDistrict(tested.value));
  on("#guide-change-site", () => { guide.changing = true; guide.lookup = null; renderGuide(); wayIn(false); });
  on("#guide-keep-site", () => { guide.saveOpen = !guide.saveOpen; renderGuide(); const i = $("#stage-save-id"); if (i) i.focus(); });
  on("#stage-save-cancel", () => { guide.saveOpen = false; renderGuide(); });
  on("#stage-save-go", async () => { const ok = await saveNow("site", { id: ($("#stage-save-id") || {}).value }); if (ok) { guide.saveOpen = false; renderGuide(); } });
  const sid = $("#stage-save-id", el);
  if (sid) sid.addEventListener("keydown", e => { if (e.key === "Enter") { e.preventDefault(); $("#stage-save-go").click(); } if (e.key === "Escape") { guide.saveOpen = false; renderGuide(); } });
  on("#guide-next-1", () => goStop(2));
  // 02
  on("#guide-back-1", () => goStop(1));
  wireStageRest(el, on);
}

/* The questions of a schedule (askTable), wired wherever it is drawn: the stage's card, and the architect's sheet and
   Inputs column (architect.js, 7 Dec 2026). Every answer is taken by takeAnswer and the guide drawn again. */
export function wireAsk(el) {
  const on = (sel, fn) => { const b = $(sel, el); if (b) b.addEventListener("click", fn); };
  $$("[data-use-type]", el).forEach(b => b.addEventListener("click", () => { takeAnswer("building_type", b.dataset.useType); renderGuide(); }));
  // a suggested site answer taken: the answer, and what came with it (a lane's distance to its centre line)
  $$("[data-use-answer]", el).forEach(b => b.addEventListener("click", () => {
    const k = b.dataset.useAnswer, s = ((state.site || {}).suggested || {})[k] || {};
    for (const [p, v] of Object.entries(s.also || {})) setPath(state.site, p, v);
    takeAnswer(k, b.dataset.value);
    renderGuide();
  }));
  // the questions: a radio group answers on a click and moves with the arrow keys; a select or a text box on change
  $$("[data-answer]", el).forEach(c => {
    if (c.tagName === "BUTTON") {
      c.addEventListener("click", () => { takeAnswer(c.dataset.answer, c.dataset.value); renderGuide(); });
      c.addEventListener("keydown", e => {
        const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
        if (!step) return;
        e.preventDefault();
        const group = $$("button", c.parentElement), i = group.indexOf(c), next = group[(i + step + group.length) % group.length];
        takeAnswer(next.dataset.answer, next.dataset.value); renderGuide();
        const again = $(`[data-answer="${next.dataset.answer}"][data-value="${next.dataset.value}"]`); if (again) again.focus();
      });
    } else c.addEventListener("change", () => { takeAnswer(c.dataset.answer, c.value); renderGuide(); });
  });
  // the house on each lot of an assembly (lots.js, 9 Dec 2026): the lot whose house stays, or one lot's plan
  $$("[data-lot-one]", el).forEach(s => s.addEventListener("change", () => { takeAnswer("lot_plans", plansKeepingOne(state.site, s.value)); renderGuide(); }));
  $$("[data-lot-plan]", el).forEach(s => s.addEventListener("change", () => {
    takeAnswer("lot_plans", plansWith(state.site, s.dataset.lotPlan, s.value)); renderGuide();
    const again = $(`[data-lot-plan="${s.dataset.lotPlan}"]`); if (again) again.focus();
  }));
  // what City staff said (piece 6): open the form under the question, record it, remove it
  $$("[data-staff-open]", el).forEach(b => b.addEventListener("click", () => {
    guide.staffOpen = guide.staffOpen === b.dataset.staffOpen ? null : b.dataset.staffOpen;
    renderGuide();
    const r = $("#staff-role"); if (r) r.focus(); else { const again = $(`[data-staff-open="${b.dataset.staffOpen}"]`); if (again) again.focus(); }
  }));
  $$("[data-staff-drop]", el).forEach(b => b.addEventListener("click", () => {
    const k = b.dataset.staffDrop;
    dropStaff(k); renderGuide();
    const again = $(`[data-staff-open="${k}"]`); if (again) again.focus();
  }));
  on("#staff-record", () => {
    const k = $("#staff-record").dataset.key;
    recordStaff(k); renderGuide();
    const again = $(`[data-staff-drop="${k}"]`); if (again) again.focus();
  });
  on("#staff-cancel", () => {
    const k = guide.staffOpen; guide.staffOpen = null; renderGuide();
    const again = $(`[data-staff-open="${k}"]`); if (again) again.focus();
  });
  const sw = $("#staff-words", el);
  if (sw) sw.addEventListener("keydown", e => { if (e.key === "Enter") { e.preventDefault(); $("#staff-record").click(); } if (e.key === "Escape") $("#staff-cancel").click(); });
}

function wireStageRest(el, on) {
  $$(".guide-program", el).forEach(c => c.addEventListener("change", () => {
    guide.programs = $$(".guide-program:checked", el).map(x => x.value);
    if (state.option && (state.optionId || guide.suggestionUsed)) { state.option.target_programs = guide.programs.slice(); onOptionChange("target_programs"); renderForm($("#option-form"), OPTION_FIELDS, state.option, onOptionChange); }
    setStatus(`The programs in view: ${guide.programs.map(ruleTitle).join("; ") || "none"}.`, "info");
    if (guide.suggestion && !state.optionId) guideSuggest(); else renderGuide();
  }));
  $$(".cands .segbtn", el).forEach(b => b.addEventListener("click", () => { guide.candidate = b.dataset.cand; guide.mine = {}; guideSuggest(); }));
  const savedOpt = $("#guide-saved-option", el);
  if (savedOpt) savedOpt.addEventListener("change", () => useSavedOption(savedOpt.value));
  $$("[data-fig]", el).forEach(b => b.addEventListener("click", () => { guide.editFig = b.dataset.fig; renderGuide(); const i = $(".fig4-input"); if (i) { i.focus(); i.select(); } }));
  const fi = $(".fig4-input", el);
  if (fi) {
    let done = false;
    const commit = keep => {
      if (done) return; done = true;
      const key = fi.dataset.figInput, raw = fi.value.trim();
      // an entry no building can have is refused and said beside the figure (20 Nov 2026: 0 storeys and 300 m went
      // through, and "-5e", which the field reports as blank, reverted in silence)
      const msg = keep ? figureError(key, raw, !!(fi.validity && fi.validity.badInput)) : null;
      guide.editFig = null;
      guide.figError = msg ? { key, msg } : null;
      if (msg) setStatus(`${msg} The figure stays as it was.`, "error");
      else if (keep) setFigure(key, raw);
      renderGuide();
      const b = $(`[data-fig="${key}"]`); if (b) b.focus();
    };
    fi.addEventListener("keydown", e => { if (e.key === "Enter") { e.preventDefault(); commit(true); } if (e.key === "Escape") { e.preventDefault(); commit(false); } });
    fi.addEventListener("blur", () => commit(true));
  }
  on("#guide-homes", () => { guide.mixOpen = !guide.mixOpen; renderGuide(); });
  on("#guide-use-envelope", () => {
    const E = guide.suggestion && guide.suggestion.envelope; if (!E) return;
    guide.mine.storeys = String(E.storeys); guide.mine.height_m = String(E.height_m); guide.mine.gfa_m2 = String(E.gfa_m2);
    guide.suggestionUsed = false;
    guideSuggest({ said: `Storeys ${E.storeys}, height ${E.height_m} m and floor area ${fmtNum(E.gfa_m2)} m² are now yours, from the rough envelope: ${E.storeys_from}.` });
  });
  on("#guide-mix-apply", () => {
    const shares = {};
    let total = 0;
    for (const inp of $$(".mix-share", el)) { const v = Math.max(0, Number(inp.value) || 0); shares[inp.dataset.unit] = v / 100; total += v; }
    if (Math.abs(total - 100) > 1) { toast(`The shares add up to ${total}%, not 100%.`, true); return; }
    guide.mixShares = shares; guide.mine = Object.fromEntries(Object.entries(guide.mine).filter(([k]) => !k.startsWith("units.") && !k.startsWith("rent_tiers")));
    guideSuggest();
  });
  const preset = $("#guide-mix-preset", el);
  if (preset) preset.addEventListener("change", () => {
    const p = guide.suggestion && guide.suggestion.mix && guide.suggestion.mix.presets && guide.suggestion.mix.presets[preset.value];
    if (!p) return;
    for (const inp of $$(".mix-share", el)) inp.value = Math.round((p.shares[inp.dataset.unit] || 0) * 100);
  });
  $$(".mix-share", el).forEach(inp => inp.addEventListener("input", () => { const p = $("#guide-mix-preset", el); if (p) p.value = ""; }));
  const all = $("#all-figures", el);
  if (all) all.addEventListener("toggle", () => { guide.allOpen = all.open; });
  // the card's folds keep their state across its re-renders (a chip, an answer, a figure redraws the card)
  for (const [id, key] of [["#stage-for", "forOpen"], ["#stage-questions", "questionsOpen"], ["#stage-aside", "asideOpen"]]) {
    const d = $(id, el);
    if (d) d.addEventListener("toggle", () => { guide[key] = d.open; });
  }
  $$(".sg-row", el).forEach(row => {
    const key = row.dataset.key;
    $$(".sg-pick .segbtn", row).forEach(b => b.addEventListener("click", () => {
      if (b.dataset.pick === "mine") { if (guide.mine[key] === undefined) guide.mine[key] = shareShown(key, guide.suggestion.fields[key].value) ?? ""; }
      else delete guide.mine[key];
      guide.suggestionUsed = false;
      // back to the suggested figure: a change too, and the figures that follow it are derived again
      if (b.dataset.pick === "suggested") {
        if (DERIVES(key)) { guideSuggest({ said: `${rowLabel(key)}: the suggested figure again.` }); return; }
        applyAfterRun();
      }
      renderGuide();
      const inp = $(`.sg-row[data-key="${CSS.escape(key)}"] .sg-input`);
      if (inp) inp.focus();
    }));
    const inp = $(".sg-input", row);
    if (inp) {
      inp.addEventListener("input", () => { guide.mine[key] = inp.value; guide.suggestionUsed = false; });
      inp.addEventListener("change", () => {
        // the three figures the building stands on are checked here as at the four-figure block (20 Nov 2026)
        const msg = ["storeys", "height_m", "gfa_m2"].includes(key) ? figureError(key, inp.value, !!(inp.validity && inp.validity.badInput)) : null;
        let note = $(".sg-err", row);
        if (msg) {
          if (!note) { note = document.createElement("span"); note.className = "sg-note sg-err"; note.id = `sg-err-${key.replace(/\W/g, "-")}`; note.setAttribute("role", "alert"); row.appendChild(note); }
          note.textContent = msg;
          inp.setAttribute("aria-invalid", "true"); inp.setAttribute("aria-describedby", note.id);
          setStatus(`${msg} Continue waits until it is a figure a building can have.`, "error");
          return;
        }
        if (note) note.remove();
        inp.removeAttribute("aria-invalid"); inp.removeAttribute("aria-describedby");
        if (DERIVES(key)) { guideSuggest({ said: `${rowLabel(key)}: ${inp.value.trim() === "" ? "blank" : inp.value.trim()}, yours.` }); return; }
        applyAfterRun(); renderGuide();
      });
    }
  });
  on("#guide-next-2", continueToRun);
  // 03
  on("#guide-back-2", () => goStop(2));
  $$(".fin-input", el).forEach(inp => inp.addEventListener("input", () => {
    if (!state.option) return;
    const raw = inp.value.trim();
    state.option.finance = state.option.finance || {};
    if (raw !== "" && !inp.dataset.text && !Number.isFinite(Number(raw))) return;   // a half-typed number waits
    setPath(state.option, inp.dataset.key, raw === "" ? null : inp.dataset.text ? raw : inp.dataset.share ? shareFromScreen(inp.dataset.key, Number(raw)) : Number(raw));
    state.optionDirty = true;
    $("#option-dirty").hidden = false;
    renderForm($("#option-form"), OPTION_FIELDS, state.option, onOptionChange);
    markStale(inp.dataset.what || "the money in");
    if (inp.dataset.key === "name" || inp.dataset.what === "the option") renderRoute();   // the route's 02 row names and sums the option
    saveDraft();
  }));
  // the capital sources: a field edits its row in place; add and remove redraw the card
  const srcChanged = redraw => {
    state.optionDirty = true;
    $("#option-dirty").hidden = false;
    renderForm($("#option-form"), OPTION_FIELDS, state.option, onOptionChange);
    markStale("the money in");
    saveDraft();
    if (redraw) { renderStage(); const b = $("#src-add"); if (b && redraw === "add") b.focus(); }
  };
  const srcList = () => { state.option.finance = state.option.finance || {}; if (!Array.isArray(state.option.finance.sources)) state.option.finance.sources = []; return state.option.finance.sources; };
  $$("[data-src]", el).forEach(c => c.addEventListener(c.tagName === "SELECT" ? "change" : "input", () => {
    if (!state.option) return;
    const list = srcList(), i = Number(c.dataset.src), f = c.dataset.f;
    list[i] = list[i] || {};
    list[i][f] = ["amount_cad", "rate_pct", "amortization_years"].includes(f) ? (c.value.trim() === "" ? null : Number(c.value)) : c.value;
    srcChanged(f === "kind");      // a loan shows its rate and term
    if (f === "kind") { const k = $(`[data-src="${i}"][data-f="kind"]`); if (k) k.focus(); }
  }));
  on("#src-add", () => { if (!state.option) return; srcList().push({ name: "", kind: "grant", amount_cad: null, status: "assumed" }); srcChanged("add"); });
  $$("[data-src-remove]", el).forEach(b => b.addEventListener("click", () => {
    if (!state.option) return;
    srcList().splice(Number(b.dataset.srcRemove), 1);
    srcChanged("add");
  }));
  $$(".ops-part-confirmed", el).forEach(cb => cb.addEventListener("change", () => {
    if (!state.option) return;
    setPath(state.option, cb.dataset.key, cb.checked ? true : null);
    state.optionDirty = true;
    $("#option-dirty").hidden = false;
    renderForm($("#option-form"), OPTION_FIELDS, state.option, onOptionChange);
    markStale("the money in");
    saveDraft();
  }));
  const conf = $("#ops-confirmed", el);
  if (conf) conf.addEventListener("change", () => {
    if (!state.option) return;
    state.option.operations = state.option.operations || {};
    state.option.operations.subsidy_confirmed = conf.checked ? true : null;
    state.optionDirty = true;
    $("#option-dirty").hidden = false;
    renderForm($("#option-form"), OPTION_FIELDS, state.option, onOptionChange);
    markStale("the money in");
    saveDraft();
  });
  on("#guide-run", () => runRules());
}

/* After a run, a change at 02 is a change to the option the memo was made from: it is applied at once, so the memo
   is marked out of date, Run again goes live and the route shows the new figures (17 Nov 2026: the change waited for
   Continue, and Back to R1 showed a memo that still read as current). Before a run, Continue applies it. */
function applyAfterRun() {
  if (state.run && guide.suggestion && !state.optionId) useSuggestion({ live: true });
}

/* A figure typed into the four-figure block: the manager's own over the suggestion, or straight into a saved option. */
function setFigure(key, raw) {
  const asked = key;
  let said = null;
  if (key === "homes") {
    // a count of homes: split in the proportions the suggestion's own homes have (which already clear the family-unit
    // minimums), else by the mix, and derived again with those counts fixed (suggest's `fixed.units`)
    const S = guide.suggestion;
    if (!S || state.optionId) return;
    if (raw === "") {
      UNIT_KEYS.forEach(u => delete guide.mine[`units.${u}`]);
      guide.suggestionUsed = false;
      guideSuggest({ said: "Homes: the derived count again.", focus: '[data-fig="homes"]' });
      return;
    }
    const n = Math.round(Number(raw));
    const now = (S.option && S.option.units) || {}, total = UNIT_KEYS.reduce((t, u) => t + (Number(now[u]) || 0), 0);
    const shares = total ? Object.fromEntries(UNIT_KEYS.map(u => [u, (Number(now[u]) || 0) / total])) : (guide.mixShares || (S.mix && S.mix.shares) || { studio: 0.2, one_bed: 0.4, two_bed: 0.32, three_bed_plus: 0.08 });
    const split = splitByShares(n, shares);
    UNIT_KEYS.forEach(u => { guide.mine[`units.${u}`] = String(split[u]); });
    guide.suggestionUsed = false;
    guideSuggest({ said: `Homes: ${fmtNum(n)}, yours (${split.studio} studios, ${split.one_bed} one-bed, ${split.two_bed} two-bed, ${split.three_bed_plus} three-bed+).`, focus: '[data-fig="homes"]', ownHomes: true });
    return;
  }
  if (key === "fsr") {
    const lot = Number((state.site || {}).site_area_m2) || 0;
    const f = raw === "" ? null : Number(raw);
    if (raw !== "" && !(Number.isFinite(f) && f > 0)) { toast("Not a floor space ratio: enter a number such as 2.5.", true); return; }
    key = "gfa_m2";
    raw = f == null ? "" : String(Math.round(f * lot));
    if (f != null) said = `FSR ${fmtNum(f)}, yours: ${fmtNum(Math.round(f * lot))} m² on the ${fmtNum(lot)} m² lot.`;
  }
  if (guide.suggestion && !state.optionId) {
    if (raw === "" && guide.mine[key] === undefined) return;
    guide.mine[key] = raw;
    guide.suggestionUsed = false;
    // the unit after the figure, as the four figures show it ("Height: 61.6 m", not "Height (m): 61.6")
    const label = fieldOf("option", key).label.replace(/ \((m|m²)\)$/, "");
    const unit = key === "height_m" ? " m" : key === "gfa_m2" ? " m²" : "";
    const msg = raw === "" ? `${label}: blank, so not assessed.` : (said || `${label}: ${Number.isFinite(Number(raw)) ? fmtNum(Number(raw)) : raw}${unit}, yours.`);
    // storeys, height and floor area carry the homes, the tiers and the accessible units: derive them again
    if (DERIVES(key)) { guideSuggest({ said: msg, focus: `[data-fig="${asked}"]` }); return; }
    setStatus(`${msg} ${continueWords()}`, "info");
    applyAfterRun();
    return;
  }
  if (!state.option) return;
  const v = raw === "" ? null : Number(raw);
  if (raw !== "" && !Number.isFinite(v)) { toast("Not a number.", true); return; }
  setPath(state.option, key, v);
  onOptionChange(key);
  renderForm($("#option-form"), OPTION_FIELDS, state.option, onOptionChange);
}

/* A whole count split by shares, the largest remainders taking the leftover homes (the engine's own way of splitting a
   mix, suggest._largest_remainder). Pure. */
function splitByShares(n, shares) {
  const raw = UNIT_KEYS.map(u => [u, n * (Number(shares[u]) || 0)]);
  const out = Object.fromEntries(raw.map(([u, v]) => [u, Math.floor(v)]));
  let left = n - Object.values(out).reduce((t, v) => t + v, 0);
  for (const [u] of raw.slice().sort((a, b) => (b[1] - Math.floor(b[1])) - (a[1] - Math.floor(a[1])))) { if (left <= 0) break; out[u] += 1; left -= 1; }
  return out;
}

/* A switch that would drop unsaved edits is asked on the page, as Continue asks: the first choice says what is lost and
   leaves things as they are, the same choice again goes ahead (26 Nov 2026, a manager's session: a native confirm(),
   which some browsers dismiss unseen, made choosing a saved option do nothing). */
function confirmSwitch(kind, id, words) {
  if (guide.switchAsked === `${kind}:${id}`) { guide.switchAsked = null; return true; }
  guide.switchAsked = `${kind}:${id}`;
  renderGuide();
  setStatus(`${words} Choose it again to switch.`, "busy");
  return false;
}

export async function useSavedSite(id) {
  if (!id) return;
  if ((state.siteDirty || state.optionDirty) && state.site && (state.siteDirty || !onlyCarriedEdits())
    && !confirmSwitch("site", id, "Switching the site drops the changes to the site and the option on screen that are not saved.")) return;
  try {
    $("#site-select").value = id;
    await selectSite(id);
    guide.changing = false; guide.lookup = null; guide.step = 1;
    renderGuide();
    focusStage();
    setStatus(`${state.site.address || id} is the site. Check what the open data could not tell, then continue to the option.`, "ok");
  } catch (e) { toast(e.message, true); }
}

async function useSavedOption(id) {
  const target = id || "__new__";
  if (state.optionDirty && state.option && target !== "__new__" && state.optionId !== target && !onlyCarriedEdits()
    && !confirmSwitch("option", target, `Switching the option drops the changes to “${state.option.name || "the option on screen"}” that are not saved; your answers to the questions are kept.`)) return;
  try {
    $("#option-select").value = target;
    await selectOption(target);
    if (target === "__new__") { guideSuggest(); return; }
    guide.mine = {}; guide.suggestionUsed = false; guide.editFig = null;
    guide.programs = (state.option.target_programs || []).slice();
    renderGuide();
    setStatus(`${state.option.name || id} is the option. Continue to the run when it reads right.`, "ok");
  } catch (e) { toast(e.message, true); }
}

function continueToRun() {
  let used = false;
  if (guide.suggestion && !state.optionId && !guide.suggestionUsed) { if (!useSuggestion()) return; used = true; }
  if (!progress().option) { toast("Choose where to start first: a candidate or a saved option.", true); return; }
  goStop(3, !used);   // the suggestion just used has said what it set, and what is blank
}
