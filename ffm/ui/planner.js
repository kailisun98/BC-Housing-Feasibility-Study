/* The city planner's home (1 Dec 2026, redesigned the same day after Kai's flow: "home page should be plan view or
   axon view with current buildings and their current massings... search for site/sites or select a site from the map
   and test rezonings for a different district. A results panel should pop up").

   The drawing is the page. A map of Vancouver that drags and zooms fills everything under the bars: zoomed out it
   shows the zoning districts, zoomed in the lots and the buildings standing on them. The same lots turn into an
   axonometric on white paper, the buildings as massing. A lot is chosen by pressing it or by finding its address; each
   find adds a lot. The first lot chosen brings a sheet in over the drawing's right edge: the lots chosen, the district
   to test on them, and what changes in homes, people, floor and density. The drawing stays live beside it.

   The engine reads every lot (ffm/area.py): this page fetches, draws, asks and prints. Nothing here is a forecast. */

import { $, $$, fmtNum, h, setStatus, toast, todayISO } from "./core/util.js";
import { state } from "./core/state.js";
import { api, postJSON } from "./core/api.js";
import { loadLeaflet, testableDistricts } from "./route-stage.js";
import { tok } from "./figures/common.js";

const VIEW_KEY = "ffm.planner.view";
const HOME = { lat: 49.2536, lon: -123.0837, zoom: 18 };     // the demo case's block, 998 E 19th Ave
const LOTS_ZOOM = 17, DISTRICTS_ZOOM = 14;
const TENURES = [["other", "homes to own or sell"], ["secured_market_rental", "secured market rental"], ["social_housing", "social housing by a non-profit"]];
/* The district washes are the stylesheet's (--c-district-1 to 7 on .planner): the drawing's colours are never written here. */
const districtTone = i => { const el = document.getElementById("planner"); return (el && getComputedStyle(el).getPropertyValue(`--c-district-${(i % 7) + 1}`).trim()) || tok("--c-half-building", "#e2e2df"); };

/* What is on screen: the map, the records fetched for the view, the engine's reading of them, and what is chosen. */
const V = {
  map: null, layers: null, mode: "plan", busy: false, hint: "", seq: 0, timer: 0,
  data: null, read: null, districts: null,
  chosen: new Map(),            // lot id -> {parcel, address, district, area_m2, centre}
  zoning: new Map(), buildings: new Map(),     // every record seen, so chosen lots off screen are still read
  tested: "", tenure: "other", result: null, sheetOpen: false, notesOpen: false, find: "", findError: "",
};

const withTimeout = (p, ms) => Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error("the City's open data did not answer in time; drag the map a little to try again")), ms))]);
const isPlanner = () => (document.documentElement.dataset.role || "") === "planner";
const signed = (n, digits = 0) => (n == null ? "" : `${n > 0 ? "+" : n < 0 ? "−" : ""}${fmtNum(Math.abs(digits ? Math.round(n * 10 ** digits) / 10 ** digits : Math.round(n)))}`);
const keyOf = rec => { const g = (rec.geom && rec.geom.geometry) || {}; const c = g.type === "MultiPolygon" ? g.coordinates[0][0][0] : (g.coordinates || [[[]]])[0][0]; return `${rec.site_id || rec.bldgid || rec.zoning_district || ""}|${(c || []).join(",")}`; };
const districtFill = d => { const names = [...new Set((V.read ? V.read.lots : []).map(l => l.district || "not found"))].sort(); return districtTone(Math.max(0, names.indexOf(d || "not found"))); };
const inRing = (pt, ring) => { let inside = false; for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) { const [xi, yi] = ring[i], [xj, yj] = ring[j]; if ((yi > pt[1]) !== (yj > pt[1]) && pt[0] < (xj - xi) * (pt[1] - yi) / (yj - yi) + xi) inside = !inside; } return inside; };

// ---- what the engine is asked

async function readSelection() {
  if (!V.chosen.size) { V.result = null; return; }
  const parcels = [...V.chosen.values()].map(c => c.parcel);
  const first = [...V.chosen.values()][0];
  V.result = await postJSON("/api/area/read", { data: { center: { lat: first.centre[1], lon: first.centre[0] }, radius_m: null, parcels, zoning: [...V.zoning.values()], buildings: [...V.buildings.values()] },
    as_of: ($("#as-of") || {}).value || todayISO(), tested: V.tested || null, tenure: V.tenure });
}

async function loadView() {
  const map = V.map;
  if (!map) return;
  const z = map.getZoom(), c = map.getCenter(), b = map.getBounds();
  try { localStorage.setItem(VIEW_KEY, JSON.stringify({ lat: c.lat, lon: c.lng, zoom: z })); } catch (e) { /* the view lasts this visit */ }
  const seq = ++V.seq;
  if (z < DISTRICTS_ZOOM) { V.hint = "Zoom in to see the zoning districts, and further for the lots and buildings."; V.read = null; V.districts = null; paint(); return; }
  V.busy = true; chrome();
  try {
    if (z < LOTS_ZOOM) {
      const r = Math.min(3000, c.distanceTo(b.getNorthEast()));
      const res = await api(`/api/area/zoning?lat=${c.lat}&lon=${c.lng}&radius=${Math.round(r)}`);
      if (seq !== V.seq) return;
      V.districts = res.districts; V.read = null;
      V.hint = `${res.districts.length} zoning district outlines around the centre of the view. Zoom in for the lots and the buildings on them.`;
    } else {
      // the lots within reach of the centre: a screenful at this zoom, held to 200 m so a slow day at the City's
      // service is seconds, not a minute; the caption says when the edges of the view are left out
      const r = Math.min(200, c.distanceTo(b.getNorthEast()));
      const data = await withTimeout(api(`/api/area?lat=${c.lat}&lon=${c.lng}&radius=${Math.round(r)}`), 40000);
      if (seq !== V.seq) return;
      for (const zr of data.zoning || []) V.zoning.set(keyOf(zr), zr);
      for (const br of data.buildings || []) V.buildings.set(keyOf(br), br);
      V.data = data; V.districts = null;
      V.read = (data.parcels || []).length ? await postJSON("/api/area/read", { data, as_of: ($("#as-of") || {}).value || todayISO(), tenure: V.tenure }) : null;
      if (seq !== V.seq) return;
      const t = V.read && V.read.totals;
      V.hint = t ? `${t.lots} lots and ${t.existing.buildings} buildings in view${r >= 200 ? " (within 200 m of the centre; drag to read further out)" : ""}. Press a lot to choose it.` : "No lots were found here.";
    }
  } catch (e) {
    if (seq !== V.seq) return;
    V.hint = `The area could not be read: ${String(e.message || "no answer").replace(/[.\s]*$/, ".")}`;
  } finally {
    if (seq === V.seq) { V.busy = false; paint(); }
  }
}

async function retest(say) {
  V.busy = true; chrome();
  try { await readSelection(); if (say && V.result) setStatus(say(V.result), "ok"); }
  catch (e) { toast(`The test was not read: ${e.message}`, true); }
  finally { V.busy = false; paint(); }
}

function toggleLot(lot) {
  if (V.chosen.has(lot.id)) V.chosen.delete(lot.id);
  else {
    const parcel = ((V.data && V.data.parcels) || [])[lot.index];
    if (!parcel) { toast("That lot's record is not in hand; move the map a little and press it again.", true); return; }
    V.chosen.set(lot.id, { parcel, address: lot.address, district: lot.district, area_m2: lot.area_m2, centre: lot.centre_lonlat });
    V.sheetOpen = true;
  }
  if (!V.chosen.size) V.sheetOpen = false;
  retest(R => (V.tested && R.totals.change ? `${V.tested} on ${R.totals.lots} lot${R.totals.lots === 1 ? "" : "s"}: ${signed(R.totals.change.homes)} homes of capacity. Tested, not in force.` : `${R.totals.lots} lot${R.totals.lots === 1 ? "" : "s"} chosen. Choose a district to test on ${R.totals.lots === 1 ? "it" : "them"}.`));
}

async function findAddress() {
  const q = V.find.trim();
  if (q.length < 4) { V.findError = "Type a number and a street."; chrome(); return; }
  V.findError = ""; V.busy = true; chrome();
  try {
    const g = await api(`/api/geocode?q=${encodeURIComponent(q)}`);
    V.pending = [g.lon, g.lat];          // once the lots there are in, the one under this point is chosen
    V.map.setView([g.lat, g.lon], Math.max(18, V.map.getZoom()));
    V.find = "";
    setStatus(`Found ${String(g.display || q).split(",")[0]}. Its lot is chosen once the lots there are drawn; find another to add it.`, "ok");
  } catch (e) {
    V.findError = `Not found: ${String(e.message || "no answer").replace(/[.\s]*$/, ".")}`;
  } finally { V.busy = false; chrome(); }
}

// ---- the drawing

function paintMap() {
  const L = window.L, map = V.map;
  if (!L || !map) return;
  V.layers.clearLayers();
  const ink = tok("--c-drawink", "#1f2933"), blue = tok("--c-envelope-line", "#2a6fb8"), wash = tok("--c-envelope", "#3c8cdc");
  if (V.districts) {
    const names = [...new Set(V.districts.map(d => d.district || "not found"))].sort();
    for (const d of V.districts) {
      const fill = districtTone(Math.max(0, names.indexOf(d.district || "not found")));
      L.polygon(d.rings.map(r => r.map(p => [p[1], p[0]])), { color: ink, weight: 0.8, fillColor: fill, fillOpacity: 0.5, className: "pl-district" })
        .bindTooltip(`${d.district || "district not found"}${d.cd1 ? ` (${d.cd1})` : ""}`, { sticky: true }).addTo(V.layers);
    }
  }
  if (V.read) {
    for (const l of V.read.lots) {
      const on = V.chosen.has(l.id);
      const z = l.as_zoned;
      const poly = L.polygon(l.ring_lonlat.map(p => [p[1], p[0]]), { color: on ? blue : ink, weight: on ? 2.4 : 0.7, fillColor: on ? wash : districtFill(l.district), fillOpacity: on ? 0.32 : 0.42, className: `pl-lot${on ? " chosen" : ""}` });
      poly.bindTooltip(`${l.address || "A lot"} · ${l.district || "district not found"} · ${fmtNum(l.area_m2)} m²<br>${z.assessed ? `as zoned: ${z.homes} homes, ${z.storeys} storeys, FSR ${z.fsr}` : "as zoned: not assessed (the rules hold no schedule for it)"}${l.existing.buildings ? `<br>stands today: about ${fmtNum(l.existing.floor_m2_rough)} m² of floor` : ""}`, { sticky: true });
      poly.on("click", () => toggleLot(l));
      poly.addTo(V.layers);
      for (const b of l.buildings_m || []) {
        const tall = b.height_m || 0;
        L.polygon(b.ring_lonlat.map(p => [p[1], p[0]]), { stroke: false, fillColor: ink, fillOpacity: tall >= 12 ? 0.62 : tall >= 6 ? 0.46 : 0.32, interactive: false, className: "pl-building" }).addTo(V.layers);
      }
    }
    if (V.pending) {
      const hit = V.read.lots.find(l => inRing(V.pending, l.ring_lonlat));
      V.pending = null;
      if (hit && !V.chosen.has(hit.id)) setTimeout(() => toggleLot(hit), 0);
    }
  }
}

/* The lots in view as an axonometric on white paper: what stands today as solid massing; over a chosen lot, the
   envelope its own schedule allows (a fine dash) and, where a district is tested, the tested one (blue). */
function axoSvg() {
  const R = V.read;
  if (!R || !R.lots.length) return `<p class="pl-empty">Zoom in on the map until the lots are drawn, then switch to the axonometric.</p>`;
  const tested = new Map(((V.result && V.result.lots) || []).map(l => [l.id, l]));
  const W = 1200, H = 760, c = Math.cos(Math.PI / 6), sn = Math.sin(Math.PI / 6);
  const hts = R.lots.map(l => Math.max(...(l.buildings_m || []).map(b => b.height_m || 3), (l.envelope_as_zoned || {}).height_m || 0, ((tested.get(l.id) || {}).envelope_scenario || {}).height_m || 0, 0));
  const zmax = Math.max(12, ...hts);
  const flat = [];
  for (const l of R.lots) for (const [x, y] of l.ring_m) flat.push([(x - y) * c, -(x + y) * sn]);
  const x0 = Math.min(...flat.map(p => p[0])), x1 = Math.max(...flat.map(p => p[0])), y0 = Math.min(...flat.map(p => p[1])) - zmax, y1 = Math.max(...flat.map(p => p[1]));
  const k = Math.min((W - 40) / (x1 - x0 || 1), (H - 40) / (y1 - y0 || 1));
  const pr = (x, y, z) => [20 + ((x - y) * c - x0) * k, 20 + (-(x + y) * sn - z - y0) * k];
  const poly = (ps, cls, extra = "") => `<polygon class="${cls}" points="${ps.map(p => `${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(" ")}"${extra}/>`;
  const prism = (ring, z, cls) => {
    let o = "";
    for (let i = 0; i < ring.length; i++) { const a = ring[i], b = ring[(i + 1) % ring.length]; o += poly([pr(a[0], a[1], 0), pr(b[0], b[1], 0), pr(b[0], b[1], z), pr(a[0], a[1], z)], `${cls} side`); }
    return o + poly(ring.map(p => pr(p[0], p[1], z)), `${cls} top`);
  };
  // the far lots first: seen from the south-west and above, a lot is nearer the smaller its x + y
  const far = l => l.ring_m.reduce((t, p) => t + p[0] + p[1], 0) / l.ring_m.length;
  const order = R.lots.slice().sort((a, b) => far(b) - far(a));
  let s = "";
  for (const l of order) {
    const on = V.chosen.has(l.id);
    s += poly(l.ring_m.map(p => pr(p[0], p[1], 0)), `ax-lot${on ? " chosen" : ""}`, ` data-lot="${h(l.id)}" tabindex="0" role="button" aria-pressed="${on}" aria-label="${h(`${l.address || "A lot"}, ${l.district || "district not found"}`)}"`);
  }
  for (const l of order) {
    for (const b of l.buildings_m || []) s += prism(b.ring, b.height_m || 3, "ax-building");
    if (V.chosen.has(l.id)) {
      if (l.envelope_as_zoned) s += prism(l.envelope_as_zoned.ring, l.envelope_as_zoned.height_m, "ax-env");
      const t = tested.get(l.id);
      if (V.tested && t && t.tested && t.tested.assessed && t.envelope_scenario) s += prism(t.envelope_scenario.ring, t.envelope_scenario.height_m, "ax-env tested");
    }
  }
  return `<svg class="pl-axo" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid meet" role="group" aria-label="The lots in view from the south-west and above: the buildings standing today as massing, and over each chosen lot the envelope its schedule allows">${s}</svg>`;
}

// ---- the page around the drawing

function sheetHtml() {
  const n = V.chosen.size, R = V.result;
  if (!n || !V.sheetOpen) { V.sheetShown = false; return ""; }
  const districts = testableDistricts();
  const lots = [...V.chosen.entries()].map(([id, c]) => `<li><span class="pl-lot-name">${h(c.address || "A lot")}</span><span class="cont">${h(c.district || "district not found")} · ${h(fmtNum(c.area_m2))} m²</span><button type="button" class="pl-drop" data-drop="${h(id)}" aria-label="Take ${h(c.address || "this lot")} off the list">Remove</button></li>`).join("");
  const t = R && R.totals, z = t && t.as_zoned, sc = t && t.scenario, ch = t && t.change;
  const row = (label, a, b, d) => `<tr><th scope="row">${label}</th><td class="num">${a}</td><td class="num"><b>${b}</b></td><td class="num pl-delta">${d}</td></tr>`;
  const table = !V.tested ? `<p class="pl-prompt">Choose a district above. The engine reads ${n === 1 ? "this lot" : `these ${n} lots`} under its schedule and under the zoning in force, and prints the difference here.</p>`
    : !sc ? `<p class="pl-prompt">${V.busy ? "Reading the lots under both schedules…" : "The test was not read."}</p>`
    : `<table class="pl-results">
        <caption>${h(V.tested)} on ${n} lot${n === 1 ? "" : "s"}, ${h(fmtNum(Math.round(t.lot_area_m2)))} m² of lot, read for ${h((TENURES.find(x => x[0] === V.tenure) || [0, ""])[1])}</caption>
        <thead><tr><td></td><th scope="col" class="num">As zoned</th><th scope="col" class="num">${h(V.tested)}</th><th scope="col" class="num">Change</th></tr></thead>
        <tbody>
          ${row("Homes", fmtNum(z.homes), fmtNum(sc.homes), signed(ch.homes))}
          ${row("People", fmtNum(z.people), fmtNum(sc.people), signed(ch.people))}
          ${row("Floor area, m²", fmtNum(z.floor_m2), fmtNum(sc.floor_m2), signed(ch.floor_m2))}
          ${row("Floor space ratio", z.fsr != null ? z.fsr.toFixed(2) : "", sc.fsr != null ? sc.fsr.toFixed(2) : "", signed(ch.fsr, 2))}
          ${row("Homes a hectare", z.homes_per_ha ?? "", sc.homes_per_ha ?? "", signed(ch.homes_per_ha, 1))}
        </tbody>
      </table>
      ${sc.lots_not_assessed || z.lots_not_assessed ? `<p class="pl-warn">${z.lots_not_assessed ? `${z.lots_not_assessed} of the lots ${z.lots_not_assessed === 1 ? "is" : "are"} not assessed as zoned: the rules hold no schedule for ${z.lots_not_assessed === 1 ? "its" : "their"} district, so ${z.lots_not_assessed === 1 ? "it is" : "they are"} left out of that column, never counted as zero.` : ""}</p>` : ""}
      <p class="pl-fine">Standing on ${n === 1 ? "it" : "them"} today, roughly ${h(fmtNum(t.existing.floor_m2_rough))} m² of floor in ${t.existing.buildings} building${t.existing.buildings === 1 ? "" : "s"}. Capacity under the written rules, not a forecast; ${h(V.tested)} is tested, not in force. Rules as of ${h(R.as_of)}.</p>`;
  // the sheet slides in once, when it opens; a redraw of what it holds does not play the entrance again
  const fresh = !V.sheetShown;
  V.sheetShown = true;
  return `<aside class="pl-sheet${fresh ? " fresh" : ""}" id="pl-sheet" aria-labelledby="pl-sheet-h">
      <header class="pl-sheet-head"><h2 id="pl-sheet-h">Test a rezoning</h2><button type="button" class="btn btn-quiet btn-small" id="pl-sheet-close">Close</button></header>
      <div class="pl-sheet-body">
        <div class="pl-fields">
          <label class="field"><span class="label">To the district</span><select id="pl-tested"><option value="">Choose a district</option>${districts.map(d => `<option value="${h(d)}"${d === V.tested ? " selected" : ""}>${h(d)}</option>`).join("")}</select></label>
          <label class="field"><span class="label">Read for</span><select id="pl-tenure">${TENURES.map(([v, w]) => `<option value="${v}"${v === V.tenure ? " selected" : ""}>${h(w.charAt(0).toUpperCase() + w.slice(1))}</option>`).join("")}</select></label>
        </div>
        ${table}
        <h3 class="pl-sub">${n === 1 ? "The lot" : `The ${n} lots`}</h3>
        <ul class="pl-lots">${lots}</ul>
        <details class="pl-notes"${V.notesOpen ? " open" : ""}><summary>What these figures are, and are not</summary><ul>${((R && R.assumptions) || []).map(a => `<li>${h(a)}</li>`).join("")}</ul></details>
      </div>
    </aside>`;
}

function chromeHtml() {
  const n = V.chosen.size;
  return `<div class="pl-bar">
      <form class="pl-find" id="pl-find-form" role="search" aria-label="Find a lot by its address">
        <label class="sr-only" for="pl-find">An address</label>
        <input type="search" id="pl-find" value="${h(V.find)}" placeholder="Find an address, e.g. 3536 W 13th Ave" autocomplete="off" aria-describedby="pl-find-help">
        <button type="submit" class="btn btn-primary btn-small"${V.busy ? " disabled" : ""}>Find</button>
      </form>
      <div class="seg pl-mode" role="group" aria-label="The drawing"><button type="button" class="segbtn" data-mode="plan" aria-pressed="${V.mode === "plan"}">Plan</button><button type="button" class="segbtn" data-mode="axo" aria-pressed="${V.mode === "axo"}">Axonometric</button></div>
      ${n && !V.sheetOpen ? `<button type="button" class="btn btn-small" id="pl-sheet-open">${n} lot${n === 1 ? "" : "s"} chosen: test a rezoning</button>` : ""}
      <p class="pl-find-help${V.findError ? " warn-text" : ""}" id="pl-find-help" role="${V.findError ? "alert" : "note"}">${V.findError ? h(V.findError) : "Each address found adds its lot. Or press lots on the drawing."}</p>
    </div>
    <p class="pl-caption" role="status">${V.busy ? "Reading…" : h(V.hint)}<span class="pl-keys"><span class="pl-key"><i class="k-building"></i>stands today (2009 footprints)</span><span class="pl-key"><i class="k-chosen"></i>chosen</span>${V.mode === "axo" ? `<span class="pl-key"><i class="k-env"></i>envelope as zoned</span><span class="pl-key"><i class="k-tested"></i>envelope tested</span>` : ""}</span></p>`;
}

/* The bar, the caption and the sheet are drawn again; the map itself is kept. */
function chrome() {
  const root = $("#planner");
  if (!root) return;
  const keepFocus = document.activeElement && document.activeElement.id;
  const caret = keepFocus === "pl-find" ? document.activeElement.selectionStart : null;
  $("#pl-chrome", root).innerHTML = chromeHtml();
  $("#pl-sheet-slot", root).innerHTML = sheetHtml();
  root.classList.toggle("has-sheet", !!(V.chosen.size && V.sheetOpen));
  root.dataset.mode = V.mode;
  wire(root);
  if (keepFocus) { const el = document.getElementById(keepFocus); if (el) { el.focus({ preventScroll: true }); if (caret != null) try { el.setSelectionRange(caret, caret); } catch (e) { /* not a text field */ } } }
}

function paint() {
  const root = $("#planner");
  if (!root) return;
  chrome();
  if (V.mode === "axo") { const box = $("#pl-axo-box", root); box.innerHTML = axoSvg(); wireAxo(box); }
  else { paintMap(); if (V.map) setTimeout(() => V.map.invalidateSize(), 0); }
}

function wireAxo(box) {
  $$(".ax-lot", box).forEach(g => {
    const pick = () => { const l = V.read && V.read.lots.find(x => x.id === g.dataset.lot); if (l) toggleLot(l); };
    g.addEventListener("click", pick);
    g.addEventListener("keydown", e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); pick(); } });
  });
}

function wire(root) {
  const form = $("#pl-find-form", root), find = $("#pl-find", root);
  if (find) find.addEventListener("input", () => { V.find = find.value; });
  if (form) form.addEventListener("submit", e => { e.preventDefault(); findAddress(); });
  $$(".pl-mode .segbtn", root).forEach(b => b.addEventListener("click", () => { V.mode = b.dataset.mode; paint(); }));
  const open = $("#pl-sheet-open", root); if (open) open.addEventListener("click", () => { V.sheetOpen = true; paint(); const s = $("#pl-tested"); if (s) s.focus(); });
  const close = $("#pl-sheet-close", root); if (close) close.addEventListener("click", () => { V.sheetOpen = false; paint(); });
  const tested = $("#pl-tested", root);
  if (tested) tested.addEventListener("change", () => { V.tested = tested.value; retest(R => (V.tested && R.totals.change ? `${V.tested} on ${R.totals.lots} lot${R.totals.lots === 1 ? "" : "s"}: ${signed(R.totals.change.homes)} homes and ${signed(R.totals.change.people)} people of capacity. Tested, not in force.` : "No district is tested.")); });
  const ten = $("#pl-tenure", root); if (ten) ten.addEventListener("change", () => { V.tenure = ten.value; retest(() => "Read again for that tenure: many schedules allow more for rental or social housing."); });
  $$(".pl-drop", root).forEach(b => b.addEventListener("click", () => { V.chosen.delete(b.dataset.drop); if (!V.chosen.size) V.sheetOpen = false; retest(); }));
  const notes = $(".pl-notes", root); if (notes) notes.addEventListener("toggle", () => { V.notesOpen = notes.open; });
}

async function mount() {
  const memo = $("#memo");
  if (!memo) return;
  let root = $("#planner");
  if (!root) {
    memo.className = "memo planner-host";
    memo.innerHTML = `<section class="planner" id="planner" aria-label="The city planner's drawing: lots, buildings and a rezoning to test">
        <h1 class="sr-only">An area of Vancouver, lot by lot</h1>
        <div class="pl-map" id="pl-map"></div>
        <div class="pl-axo-box" id="pl-axo-box"></div>
        <div id="pl-chrome" class="pl-chrome"></div>
        <div id="pl-sheet-slot"></div>
      </section>`;
    root = $("#planner");
    const pane = $(".memo-pane"); if (pane) pane.classList.remove("staging", "no-run");
    V.map = null;
  }
  chrome();
  if (!V.map) {
    try { await loadLeaflet(); } catch (e) { V.hint = `The map could not load (${e.message}). Check the connection and reload.`; chrome(); return; }
    const box = $("#pl-map");
    if (!box || !box.isConnected) return;
    let start = HOME;
    try { const kept = JSON.parse(localStorage.getItem(VIEW_KEY) || "null"); if (kept && Number.isFinite(kept.lat) && Number.isFinite(kept.lon)) start = kept; } catch (e) { /* the demo block */ }
    const L = window.L;
    V.map = L.map(box, { zoomControl: true, attributionControl: true, minZoom: 11, maxZoom: 19, zoomSnap: 0.5 }).setView([start.lat, start.lon], start.zoom || HOME.zoom);
    V.map.zoomControl.setPosition("bottomright");
    L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", { maxZoom: 19, attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors · lots, zoning and buildings: City of Vancouver Open Data' }).addTo(V.map);
    V.layers = L.layerGroup().addTo(V.map);
    V.map.on("moveend", () => { clearTimeout(V.timer); V.timer = setTimeout(loadView, 350); });
    setTimeout(() => { V.map.invalidateSize(); loadView(); }, 60);
    setStatus("Drag and zoom the map. Press a lot, or find an address, to choose it; then test a rezoning on what you chose.", "info");
  } else paint();
}

/* Takes the memo pane for the planner; called when the role is taken and when the page has finished opening. */
export function openPlanner() {
  if (!isPlanner() || state.run) return false;
  mount();
  return true;
}
