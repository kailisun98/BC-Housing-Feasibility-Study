/* The map at stop 01 (5 Dec 2026). Kai asked whether a map-based start would be better, saw three wireframes and chose
   proposal A, a map beside the address; the same evening: "make it so that the address search is on one screen with
   the map. It can be right above". So the "Where is the site?" card has the address field, and right under it a map
   of Vancouver; zoomed in to a block, the City's parcels are drawn, each named on hover. A press chooses a lot and the
   sheet under the map names it; "Read this lot" reads it by the City's parcel id (guidePickLot), and the card that
   follows is the same "Is this the parcel?" an address gives. Nothing after stop 01 changes. The lots nearest the
   middle of the map are buttons too, for a keyboard and a screen reader. An address looked up moves the map to its
   block (pickFollow), so "Look up another" comes back to the lots round it.

   Several lots (5 Dec 2026, Kai: "Allow for the selection tool to select multiple sites in step one, this can save
   some time"): a press adds a lot to the ones chosen and a second press lets it go, so a site of two or more lots is
   chosen in one go instead of one lot, then "Add an adjoining lot" for each of the rest. "Read these lots" merges them
   as the adjoining lot's field does (guidePickLots, ffm/assembly.py assemble_sites); lots that share no lot line are
   refused in the engine's words under the map, and the lots chosen are kept to change.

   The engine shapes the lots (ffm/assembly.py lots_near, through /api/lots); this only fetches and draws. The map is
   kept across re-renders of the card (placePick), as the stage's parcel map is. */

import { $, $$, fmtNum, h, setStatus } from "./core/util.js";
import { guide, state } from "./core/state.js";
import { api } from "./core/api.js";
import { loadLeaflet, renderGuide } from "./route-stage.js";
import { guidePickLot, guidePickLots, setAsideLookup } from "./guide.js";

const VIEW_KEY = "ffm.stage.pick";
const CITY = { lat: 49.2490, lon: -123.1160, zoom: 12.5 };     // the City of Vancouver, Burrard Inlet to the Fraser
const LOTS_ZOOM = 17;            // a block: the lots are drawn from here in
const LABELS_ZOOM = 18;          // and their civic numbers written on them from here
const RADIUS_MAX_M = 200;        // as server.LOTS_RADIUS_MAX_M
const LIST_MAX = 10;
const PICK_MAX = 12;             // as assembly.MAX_LOTS

/* What the map holds: the lots read for the view, the ones chosen (in the order pressed: the first gives the street),
   and what the line under the map says. */
const P = { lots: [], picked: [], hint: "", busy: false, error: "", seq: 0, timer: 0, view: null };
const isPicked = l => P.picked.some(x => x.site_id === l.site_id);

const shortAddress = a => String(a || "").replace(/,\s*Vancouver.*$/i, "").trim();
const lotName = l => shortAddress(l && l.address) || "A lot with no civic number";
const lotWords = l => `${l.district ? h(l.district) : "district not found"} · ${h(fmtNum(l.area_m2))} m²`;

/* The map way's body: the map, then what is under it (drawn again by itself as the lots arrive). */
export function pickHtml() {
  return `<div class="stage-map stage-pick" id="stage-pick" role="region" aria-label="A map of Vancouver to find the site on: zoom in to a block, then press a lot, or each of the lots that make up the site. The lots nearest the middle of the map are also buttons under it."><p class="help">Map loading…</p></div>
    <div class="pick-under" id="stage-pick-under">${underHtml()}</div>`;
}

function underHtml() {
  const busy = !!guide.busy.lookup;
  const c = P.picked, n = c.length;
  const err = guide.pickError || P.error;
  const hint = P.busy ? "Reading the City's parcels in view…" : P.hint || "Drag to the block and zoom in to see its lots.";
  const area = c.reduce((t, l) => t + (Number(l.area_m2) || 0), 0);
  // one lot as before; several named each with a button to let it go, for a keyboard that cannot reach it on the map
  const sheet = n === 1 ? `<div class="pick-sheet" id="stage-pick-lot">
        <p class="pick-name"><b>${h(lotName(c[0]))}</b> <span class="cont">· ${lotWords(c[0])}</span></p>
        <button type="button" class="btn btn-primary" id="stage-pick-read"${busy ? " disabled" : ""}>${busy ? "Reading the lot…" : "Read this lot"}</button>
      </div>` : n > 1 ? `<div class="pick-sheet pick-many" id="stage-pick-lot">
        <p class="pick-name"><b>${n} lots</b> <span class="cont">· ${h(fmtNum(Math.round(area)))} m² together, read as one site where they share lot lines</span></p>
        <span class="pick-chips" role="group" aria-label="The lots chosen">${c.map((l, i) => `<button type="button" class="pick-chip" data-unpick="${i}" aria-label="Let go of ${h(lotName(l))}"${busy ? " disabled" : ""}>${h(lotName(l))}<span aria-hidden="true"> ×</span></button>`).join("")}</span>
        <button type="button" class="btn btn-primary" id="stage-pick-read"${busy ? " disabled" : ""}>${busy ? `Reading the ${n} lots…` : `Read these ${n} lots as one site`}</button>
      </div>` : "";
  const near = P.lots.slice(0, LIST_MAX);
  const list = near.length ? `<div class="lots-near">
        <span class="lots-near-h" id="stage-pick-h">Or pick from the nearest lots:</span>
        <span class="lots-near-list" role="group" aria-labelledby="stage-pick-h">${near.map((l, i) => `<button type="button" class="btn btn-quiet btn-small near-lot" data-pick-lot="${i}" aria-pressed="${isPicked(l)}">${h(lotName(l))}<span class="cont"> · ${lotWords(l)}</span></button>`).join("")}</span>
      </div>` : "";
  return `<p class="help pick-hint" role="status">${h(hint)}</p>
    ${err ? `<p class="field-err" role="alert">${h(err)}</p>` : ""}
    ${sheet}${list}`;
}

/* Called by renderStage after the card is drawn: the map kept from the last drawing, or a new one. */
export function placePick(root, keep, opts = {}) {
  const slot = $("#stage-pick", root);
  if (!slot) return;
  if (keep && keep._map) { slot.replaceWith(keep); setTimeout(() => keep._map.invalidateSize(), 0); return; }
  mountPick(slot, opts);
}

/* What is under the map drawn again from outside: the architect's sheet keeps that element across its own drawings
   (architect.js, 7 Dec 2026), so a lookup starting or ending is said on it through here. */
export function pickRefresh() { refresh(); }

function savedView() {
  if (P.view) return P.view;
  try {
    const v = JSON.parse(localStorage.getItem(VIEW_KEY) || "null");
    if (v && Number.isFinite(v.lat) && Number.isFinite(v.lon) && Number.isFinite(v.zoom)) return v;
  } catch (e) { /* a first visit, or a browser that keeps nothing */ }
  return CITY;
}

/* An address looked up above the map: the map is left at its block, the lots chosen before are let go, and the
   address's own lot is the first chosen (8 Dec 2026, the cohousing walk-through: neighbours pressed after an address
   were chosen without it, and it had to be found again), so a neighbour pressed next makes a site of two. */
export function pickFollow(center, site) {
  if (!center || !Number.isFinite(Number(center.lat)) || !Number.isFinite(Number(center.lon))) return;
  const own = lotOfSite(site);
  P.picked = own ? [own] : [];
  P.lots = [];
  keepView({ lat: Number(center.lat), lon: Number(center.lon), zoom: LABELS_ZOOM });
}

/* A site the lookup found, as the map's lot (assembly.lots_near's shape); none for an assembly or a site with no
   parcel. */
function lotOfSite(s) {
  const p = (s && s.parcel) || {}, ring = p.polygon_lonlat;
  if (!p.site_id || !Array.isArray(ring) || ring.length < 3 || s.assembly) return null;
  const pts = ring.slice(0, -1);
  const centre = { lat: pts.reduce((t, q) => t + q[1], 0) / pts.length, lon: pts.reduce((t, q) => t + q[0], 0) / pts.length };
  return { site_id: p.site_id, address: s.address || "", civic_number: p.civic_number ?? null, polygon_lonlat: ring,
    area_m2: s.site_area_m2 ?? null, district: s.zoning_district || "", centre };
}

/* The site is set (guideUseSite): the lots chosen for it are let go, so "Change the site" opens on a map with none. */
export function pickClear() {
  P.picked = [];
  P.error = "";
}

/* Where the map was left: for this visit in P.view, and for the next in the browser (where it keeps anything). */
function keepView(v) {
  P.view = v;
  try { localStorage.setItem(VIEW_KEY, JSON.stringify(v)); } catch (e) { /* the view lasts this visit */ }
}

/* `opts.page`: the map is the page itself (the architect's drawing, as the planner's): the wheel zooms at once, since
   nothing scrolls past it, and the zoom buttons sit bottom right, clear of the sheet. */
async function mountPick(box, opts = {}) {
  // a link that names a memo opens it over the stage: Leaflet and its tiles wait until the stage is what stays on
  // screen, as the parcel's map does (mountStageMap)
  if (new URLSearchParams(location.search).has("run") && !state.run && !state.runLinkFailed) return;
  try { await loadLeaflet(); } catch (e) { box.innerHTML = `<p class="help">The map could not load (${h(e.message)}); look the site up by its address instead.</p>`; return; }
  if (!box.isConnected || box._map) return;      // the card was drawn again while Leaflet loaded; the new one mounts
  box.innerHTML = "";
  const L = window.L;
  const map = L.map(box, { zoomControl: true, attributionControl: true, scrollWheelZoom: !!opts.page, minZoom: 11, maxZoom: 19, zoomSnap: 0.5 });
  box._map = map;
  if (opts.page) map.zoomControl.setPosition("bottomright");
  L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", { maxZoom: 19, attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors' }).addTo(map);
  box._layer = L.featureGroup().addTo(map);
  const v = savedView();
  map.setView([v.lat, v.lon], v.zoom);
  // the wheel zooms once the map is pressed or tabbed to, so the page still scrolls past it
  if (!opts.page) {
    map.on("focus", () => map.scrollWheelZoom.enable());
    map.on("blur", () => map.scrollWheelZoom.disable());
  }
  map.on("moveend", () => { clearTimeout(P.timer); P.timer = setTimeout(loadLots, 350); });
  setTimeout(() => { map.invalidateSize(); loadLots(); if (opts.ready) opts.ready(map); }, 50);
}

/* The lots round the middle of the view, once it has stopped moving; a later move wins over an earlier answer. */
async function loadLots() {
  const box = $("#stage-pick"), map = box && box._map;
  if (!map) return;
  const z = map.getZoom(), c = map.getCenter();
  keepView({ lat: c.lat, lon: c.lng, zoom: z });
  const seq = ++P.seq;
  if (z < LOTS_ZOOM) {
    P.lots = []; P.busy = false; P.error = "";
    P.hint = "Zoom in to a block to see its lots: the + button, a double-click, or the wheel once the map is pressed.";
    paint(box); refresh();
    return;
  }
  P.busy = true; refresh();
  const reach = c.distanceTo(map.getBounds().getNorthEast());
  const r = Math.min(RADIUS_MAX_M, reach);
  try {
    const res = await api(`/api/lots?lat=${c.lat.toFixed(6)}&lon=${c.lng.toFixed(6)}&radius=${Math.round(r)}`);
    if (seq !== P.seq) return;
    P.lots = res.lots || [];
    P.error = "";
    P.hint = P.lots.length
      ? `${P.lots.length} lots in view${reach > RADIUS_MAX_M ? ` (within ${RADIUS_MAX_M} m: drag to read further)` : ""}. Press one, or several for one site.`
      : "The City's data has no parcels here: drag the map to a block.";
  } catch (e) {
    if (seq !== P.seq) return;
    P.lots = [];
    P.error = `The lots could not be read: ${String(e.message || "no answer").replace(/[.\s]*$/, ".")} Drag the map a little to try again, or look the site up by its address.`;
    P.hint = "";
  } finally {
    if (seq === P.seq) { P.busy = false; paint(box); refresh(); }
  }
}

/* The lots on the map, the chosen ones in the signal blue (the stylesheet's .stage-pick-lot); a chosen lot the view has
   moved off is still drawn. */
function paint(box) {
  const map = box && box._map, L = window.L;
  if (!map || !L) return;
  box._layer.clearLayers();
  box._polys = new Map();
  const lots = [...P.lots, ...P.picked.filter(x => !P.lots.some(l => l.site_id === x.site_id))];
  const labels = map.getZoom() >= LABELS_ZOOM;
  for (const l of lots) {
    const on = isPicked(l);
    const poly = L.polygon(l.polygon_lonlat.map(p => [p[1], p[0]]), { className: `stage-pick-lot${on ? " chosen" : ""}`, bubblingMouseEvents: false });
    poly.bindTooltip(`<b>${h(lotName(l))}</b> · ${lotWords(l)}<br>${on ? "Chosen: press again to let it go" : P.picked.length ? "Press to add it to the site" : "Press to choose it"}`, { sticky: true });
    poly.on("click", () => choose(l));
    poly.addTo(box._layer);
    box._polys.set(l.site_id, poly);
    if (labels && l.civic_number) {
      const n = L.circleMarker([l.centre.lat, l.centre.lon], { radius: 0, stroke: false, fill: false, interactive: false })
        .bindTooltip(h(String(l.civic_number)), { permanent: true, direction: "center", className: "stage-near-n", interactive: false }).addTo(box._layer);
      // the numbers are for the eye: a screen reader has the lots as buttons under the map, by their whole address
      const t = n.getTooltip() && n.getTooltip().getElement();
      if (t) t.setAttribute("aria-hidden", "true");
    }
  }
}

/* What is under the map, drawn again without drawing the card (the map and the page's scroll stay put); the keyboard
   stays on the button it was on, which the lots arriving after a pan would otherwise take from under it. */
function refresh() {
  const el = $("#stage-pick-under");
  if (!el) return;
  const a = document.activeElement;
  const key = a && el.contains(a) ? (a.id ? `#${a.id}` : a.dataset.pickLot !== undefined ? `[data-pick-lot="${a.dataset.pickLot}"]` : a.dataset.unpick !== undefined ? `[data-unpick="${a.dataset.unpick}"]` : null) : null;
  el.innerHTML = underHtml();
  wirePick(el);
  if (key) { const again = $(key, el) || $("[data-unpick]", el) || $("#stage-pick-read", el) || $("[data-pick-lot]", el); if (again) again.focus({ preventScroll: true }); }
}

/* A press: the lot joins the ones chosen, or, chosen already, is let go. A pressed list button keeps the keyboard on
   itself, so the next lot is one Tab away and the sheet's button a few more. */
function choose(l) {
  if (!l) return;
  // a press while a lookup is under way sets it aside and counts (9 Dec 2026, guide.js setAsideLookup): it did nothing,
  // with no word why, for the 40 s a lookup can take. A press on a lot being read already lets the reading go on.
  if (guide.busy.lookup && guide.picking && isPicked(l)) { setStatus(`${lotName(l)} is being read: a moment.`, "busy"); return; }
  const setAside = setAsideLookup();
  guide.pickError = null; P.error = "";
  // a lot pressed while a found parcel is shown (the architect's map stays on the page beside it): the lot is added to
  // it, the found parcel set aside, and the sheet goes back to the lots chosen, "Read these 2 lots as one site" (8 Dec
  // 2026: the press changed nothing that could be seen). A press on the found lot itself leaves it as it is.
  const found = guide.lookup && guide.lookup.site;
  if (found) {
    if (isPicked(l)) return;
    if (!P.picked.length) { const own = lotOfSite(found); if (own) P.picked = [own]; }
    if (P.picked.length >= PICK_MAX) { P.error = `At most ${PICK_MAX} lots are read as one site. Let one go first.`; refresh(); return; }
    P.picked = [...P.picked, l];
    guide.lookup = null;
    paint($("#stage-pick"));
    renderGuide();
    setStatus(`${lotName(l)} added: ${P.picked.length} lots chosen. Read them as one site, or let one go.`, "info");
    const b = $("#stage-pick-read"); if (b) b.focus({ preventScroll: true });
    return;
  }
  if (isPicked(l)) P.picked = P.picked.filter(x => x.site_id !== l.site_id);
  else if (P.picked.length >= PICK_MAX) P.error = `At most ${PICK_MAX} lots are read as one site. Let one go first.`;
  else P.picked = [...P.picked, l];
  paint($("#stage-pick"));
  // the lookup set aside: the address card's "Looking up…" and the sheet's "Reading…" are drawn again as they stand now
  if (setAside) { renderGuide(); setStatus(`The lookup under way is set aside: ${P.picked.length === 1 ? `${lotName(P.picked[0])} is chosen` : `${P.picked.length} lots are chosen`}. Read ${P.picked.length === 1 ? "it" : "them"} when ready.`, "info"); }
  refresh();
}

/* The chosen lots read as the site: one by its parcel id, as before; several merged where they share lot lines. */
function readChosen() {
  if (P.picked.length === 1) guidePickLot(P.picked[0]);
  else if (P.picked.length > 1) guidePickLots(P.picked);
}

export function wirePick(root) {
  if (!root) return;
  const read = $("#stage-pick-read", root);
  if (read) read.addEventListener("click", readChosen);
  $$("[data-unpick]", root).forEach(b => {
    const l = P.picked[Number(b.dataset.unpick)];
    if (l) b.addEventListener("click", () => choose(l));
  });
  const lit = (l, on) => { const m = $("#stage-pick"), poly = m && m._polys && m._polys.get(l.site_id), el = poly && poly.getElement(); if (el) el.classList.toggle("on", on); };
  $$("[data-pick-lot]", root).forEach(b => {
    const l = P.lots[Number(b.dataset.pickLot)];
    if (!l) return;
    b.addEventListener("click", () => choose(l));
    b.addEventListener("mouseenter", () => lit(l, true));
    b.addEventListener("mouseleave", () => lit(l, false));
    b.addEventListener("focus", () => lit(l, true));
    b.addEventListener("blur", () => lit(l, false));
  });
}
