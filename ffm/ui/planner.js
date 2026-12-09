/* The city planner's home (1 Dec 2026, redesigned the same day after Kai's flow: "home page should be plan view or
   axon view with current buildings and their current massings... search for site/sites or select a site from the map
   and test rezonings for a different district. A results panel should pop up").

   The drawing is the page. A map of Vancouver that drags and zooms fills everything under the bars: zoomed out it
   shows the zoning districts, zoomed in the lots and the buildings standing on them. The same lots turn into an
   axonometric on white paper, the buildings as massing. A lot is chosen by pressing it or by finding its address; each
   find adds a lot. The first lot chosen brings a sheet in over the drawing's right edge: the lots chosen, the district
   to test on them, and what changes in homes, people, floor and density. The drawing stays live beside it.

   The engine reads every lot (ffm/area.py): this page fetches, draws, asks and prints. Nothing here is a forecast. */

import { $, $$, fmtNum, h, marked, setStatus, toast, todayISO } from "./core/util.js";
import { state, STATIC } from "./core/state.js";
import { api, postJSON } from "./core/api.js";
import { loadLeaflet, testableDistricts } from "./route-stage.js";
import { tok } from "./figures/common.js";
import { KEPT_MAX, defaultName, downloadReport, drop, keep, kept, keptHtml, ownWords, r11Clean, r11Words, readLink, scenarioLink, signed, snapshot } from "./planner-scenarios.js";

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
  tested: "", tenure: "other", own: null, ownOpen: false, result: null,
  limits: "outright",           // a tested district read at its outright figures, or "most", the most its clauses allow (area._most_yield)
  r11: {},                      // the R1-1 form the lots are read in when R1-1 is tested (area.r11_opts): scheme, courtyard_m, rear_depth_m, units, ground, access
  sheetOpen: true, notesOpen: false, find: "", findError: "",     // the sheet stands open from the start, as the architect's steps do
  keepName: "", openId: "", reopen: false,      // the kept scenarios (planner-scenarios.js): the name typed, the one put back on the drawing
  goto: "",                     // an address a link brought, waiting for the map (plannerGoTo)
  link: null, linkShown: "",    // a scenario a link brought, waiting for its lots to be read (plannerOpenLink); the last link copied
  stations: null, stationRecords: null,       // the City's SkyTrain stations: rings on the map, and the records the engine reads tiers from
  scheme: null, schemeWant: false,            // an architect's scheme stood on the map (schemeOf), and whether its lots wait to be chosen
};

/* ---- an architect's scheme on the map (8 Dec 2026, Kai: "allow architects to send files for testing to the city
   planner"; Kai's choices, "stand it on the map" and "a file, and an inbox"). The architect's package (handoff.js
   sendToPlanner) carries the lot and the masses placed on the map (package.geo); the planner opens the file, or a
   scheme from the inbox on this machine. The map goes to it, the lots it stands on are chosen, the masses stand in the
   axonometric among the neighbours, and the engine reads it against the zoning in force and any district tested
   (area._scheme_read). */
const PACKAGE_SCHEMA = "first-read.package/1";

/* The scheme the engine is asked to read, from a package; a sentence where the file cannot be stood on the map. */
function schemeOf(pkg) {
  if (!pkg || typeof pkg !== "object" || pkg.schema !== PACKAGE_SCHEMA) return { problem: `That file is not a scheme from First Read: a scheme an architect sends says "${PACKAGE_SCHEMA}".` };
  const g = pkg.geo;
  if (!g || !(g.masses || []).length) return { problem: "That package carries nothing that places it on the map: the architect's site has neither the City's parcel nor a context frame. Ask them to find the site by its address, run it again and send it again." };
  const made = pkg.made || {}, site = pkg.site || {}, lot = pkg.lot || {}, units = (pkg.option || {}).units || {};
  const homes = Object.values(units).reduce((s, v) => s + (typeof v === "number" ? v : 0), 0);
  return {
    scheme: {
      label: `${made.revision || "A scheme"} · ${String(site.address || site.id || "the site").split(",")[0]}`,
      lot_lonlat: g.lot_lonlat || null, site_area_m2: lot.area_m2 || null, frontage_m: lot.frontage_m || null, depth_m: lot.depth_m || null,
      homes: homes || null, tenure: (pkg.option || {}).tenure || null, frame: g.frame || null,
      masses: g.masses.map(m => ({ footprint_lonlat: m.footprint_lonlat, base_z: m.base_z || 0, height_m: m.height_m, storeys: m.storeys, gfa_m2: m.gfa_m2, tiers: m.tiers || undefined })),
      // what the sheet says of it, not sent to the engine
      from: { by: made.by || null, role: made.role || "architect", on: made.on || null, revision: made.revision || null, note: made.note || null },
      address: site.address || null, zoning: pkg.zoning || null, option_name: (pkg.option || {}).name || null,
    },
  };
}
const schemeAsked = () => {
  if (!V.scheme) return null;
  const { from, address, zoning, option_name, ...asked } = V.scheme;
  return asked;
};
const schemeMid = S => {
  const ring = (S.lot_lonlat && S.lot_lonlat.length >= 3) ? S.lot_lonlat : S.masses[0].footprint_lonlat;
  return [ring.reduce((s, p) => s + p[0], 0) / ring.length, ring.reduce((s, p) => s + p[1], 0) / ring.length];
};

/* Stands a scheme on the map: the map goes to it and, once the lots there are read, those under it are chosen. */
function openScheme(pkg, how = "file") {
  const got = schemeOf(pkg);
  if (got.problem) { setStatus(got.problem, "error"); toast(got.problem, true); return false; }
  V.scheme = got.scheme; V.schemeWant = true; V.sheetOpen = true; V.openId = "";
  const [lon, lat] = schemeMid(V.scheme);
  const f = V.scheme.from, who = f.by ? `${f.by} (the ${f.role})` : `the ${f.role}`;
  setStatus(`Standing ${V.scheme.label}, sent by ${who}${how === "inbox" ? " to your inbox" : ""}, on the map: reading the lots there…`, "info");
  if (!V.map) { V.schemeStart = { lat, lon }; if (isPlanner()) mount(); return true; }
  V.busy = true; chrome();
  const moved = V.map.getZoom() < LOTS_ZOOM || V.map.getCenter().distanceTo([lat, lon]) > 5;
  if (moved) V.map.setView([lat, lon], Math.max(18, V.map.getZoom()));
  else loadView();
  return true;
}

/* A scheme from the inbox on this machine (server.send_scheme), by its run. */
async function openFromInbox(issue) {
  try { openScheme(await api(`/api/runs/${issue.run_id}/scheme`), "inbox"); }
  catch (e) { toast(`The scheme could not be opened: ${e.message}`, true); }
}
document.addEventListener("ffm:open-scheme", e => { if (e.detail) openFromInbox(e.detail); });

/* The schemes sent to the planner on this machine, newest first (the issue notes the page already polls). */
const inbox = () => (state.issues || []).filter(i => i.to === "planner" && i.scheme);

/* The transit-oriented rings (5 Dec 2026): the radii the engine reads a lot's tier by (lookup.TOA_SKYTRAIN_BANDS). */
const TOA_RINGS = [[200, "1"], [400, "2"], [800, "3"]];
function setStations(records) {
  if (!Array.isArray(records) || !records.length) return;
  V.stationRecords = records;
  V.stations = records.map(s => ({ name: String(s.station || "a station").trim(), lat: Number((s.geo_point_2d || {}).lat), lon: Number((s.geo_point_2d || {}).lon) }))
    .filter(s => Number.isFinite(s.lat) && Number.isFinite(s.lon));
}
const tenureWords = () => (TENURES.find(x => x[0] === V.tenure) || [0, ""])[1];

const withTimeout = (p, ms) => Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error("the City's open data did not answer in time; drag the map a little to try again")), ms))]);
const isPlanner = () => (document.documentElement.dataset.role || "") === "planner";
const keyOf = rec => { const g = (rec.geom && rec.geom.geometry) || {}; const c = g.type === "MultiPolygon" ? g.coordinates[0][0][0] : (g.coordinates || [[[]]])[0][0]; return `${rec.site_id || rec.bldgid || rec.zoning_district || ""}|${(c || []).join(",")}`; };
const districtFill = d => { const names = [...new Set((V.read ? V.read.lots : []).map(l => l.district || "not found"))].sort(); return districtTone(Math.max(0, names.indexOf(d || "not found"))); };
const inRing = (pt, ring) => { let inside = false; for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) { const [xi, yi] = ring[i], [xj, yj] = ring[j]; if ((yi > pt[1]) !== (yj > pt[1]) && pt[0] < (xj - xi) * (pt[1] - yi) / (yj - yi) + xi) inside = !inside; } return inside; };

/* The planner's own envelope, where it is whole: a total height, or storeys (8 Dec 2026, Kai: "allow for the planner to
   input total height or floor to floor and stories"), each with a floor-to-floor height where one is typed, and a
   footprint. V.own is the sheet's {by: "height" | "storeys", height_m, storeys, f2f, cover_pct}; the engine is asked
   {height_m | storeys, floor_to_floor_m?, coverage} with the footprint as a share (area._own_figures). */
const F2F_DEFAULT = 3.3;
const ownGiven = () => {
  const o = V.own;
  if (!o || !(o.cover_pct > 0)) return null;
  const cov = { coverage: Math.min(100, o.cover_pct) / 100 }, f2f = o.f2f > 0 ? { floor_to_floor_m: o.f2f } : {};
  if (o.by === "storeys") return o.storeys > 0 ? { storeys: Math.round(o.storeys), ...f2f, ...cov } : null;
  return o.height_m > 0 ? { height_m: o.height_m, ...f2f, ...cov } : null;
};
/* A kept scenario's own envelope (as the engine was asked) back in the sheet's shape. */
const ownOfGiven = g => (g ? { by: g.storeys ? "storeys" : "height", height_m: g.height_m || null, storeys: g.storeys || null, f2f: g.floor_to_floor_m || null, cover_pct: Math.round(g.coverage * 100) } : null);

// ---- what the engine is asked

async function readSelection() {
  if (!V.chosen.size) { V.result = null; return; }
  const parcels = [...V.chosen.values()].map(c => c.parcel);
  const first = [...V.chosen.values()][0];
  // the metres are measured from the area's own centre, as V.read's are (the first lot's centre as the origin had
  // moved every tested envelope in the axonometric off its lot; axoSvg also re-places them after a pan)
  const center = (V.data && V.data.center) || { lat: first.centre[1], lon: first.centre[0] };
  V.result = await postJSON("/api/area/read", { data: { center, radius_m: null, parcels, zoning: [...V.zoning.values()], buildings: [...V.buildings.values()], stations: V.stationRecords },
    as_of: ($("#as-of") || {}).value || todayISO(), tested: V.tested || null, tenure: V.tenure, own: ownGiven(), limits: V.limits,
    assemble: true,       // chosen lots that adjoin are one property for the new development (area._assemblies)
    r11: r11Asked(),       // R1-1 tested: the form the architect's tool would draw, as chosen in the sheet
    scheme: schemeAsked() });     // an architect's scheme stood on these lots, read against the zoning
}

/* The lots a scheme stands on, chosen from those just read: each whose centre falls inside the scheme's lot, else the
   one under the middle of its first mass. */
function chooseSchemeLots(data) {
  const S = V.scheme, R = V.read;
  if (!S || !R) return 0;
  const ring = S.lot_lonlat && S.lot_lonlat.length >= 3 ? S.lot_lonlat : null;
  let lots = ring ? R.lots.filter(l => inRing(l.centre_lonlat, ring)) : [];
  if (!lots.length) { const mid = schemeMid({ masses: S.masses }); lots = R.lots.filter(l => inRing(mid, l.ring_lonlat)); }
  V.chosen = new Map(lots.map(l => [l.id, { parcel: data.parcels[l.index], address: l.address, district: l.district, area_m2: l.area_m2, centre: l.centre_lonlat }]));
  return lots.length;
}

/* The R1-1 form asked, when R1-1 is the district tested (8 Dec 2026, Kai: "If selecting R1-1 massing, like in the
   architects tool, allow the planner to do the same in testing configurations"). */
const R11 = "R1-1";
const r11Asked = () => (V.tested === R11 && !ownGiven() ? (r11Clean(V.r11) || {}) : null);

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
      setStations(res.stations);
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
      setStations(data.stations);
      V.data = data; V.districts = null; V.axoView = null; V.axoUser = false;
      V.read = (data.parcels || []).length ? await postJSON("/api/area/read", { data, as_of: ($("#as-of") || {}).value || todayISO(), tenure: V.tenure }) : null;
      if (seq !== V.seq) return;
      // a kept scenario put back on the drawing: its lots are read again now that the zoning and buildings there are in hand
      if (V.reopen) { V.reopen = false; await readSelection(); if (seq !== V.seq) return; }
      // a scheme an architect sent: the lots it stands on are chosen and read with it
      if (V.schemeWant && V.read) {
        V.schemeWant = false;
        const n = chooseSchemeLots(data);
        if (n) { await readSelection(); if (seq !== V.seq) return; }
        const S = V.result && V.result.scheme;
        if (!n) setStatus(`${V.scheme.label} is on the map, but no lot read here lies under it: the City's parcels may have changed since it was drawn.`, "error");
        else if (S) setStatus(`${V.scheme.label} stands on ${n === 1 ? "its lot" : `its ${n} lots`}: ${schemeVerdictWords(S)}. The sheet has each figure.`, "ok");
      }
      // a scenario a link brought: the lots it names are chosen from those just read, and its test read on them
      let linked = "";
      if (V.link && V.read) {
        const want = V.link;
        V.link = null;
        const lots = want.ids.map(id => V.read.lots.find(l => l.id === id)).filter(Boolean);
        V.chosen = new Map(lots.map(l => [l.id, { parcel: data.parcels[l.index], address: l.address, district: l.district, area_m2: l.area_m2, centre: l.centre_lonlat }]));
        V.sheetOpen = true;
        if (V.chosen.size) { await readSelection(); if (seq !== V.seq) return; }
        const missing = want.ids.length - lots.length;
        linked = !lots.length ? `None of the ${want.ids.length} lots the link names was found here: the City's parcels may have changed since it was made.`
          : `${want.name ? `"${want.name}"` : "The scenario the link names"} is on the drawing, read again under the rules as of ${($("#as-of") || {}).value || todayISO()}.${missing ? ` ${missing} of its ${want.ids.length} lots ${missing === 1 ? "was" : "were"} not found within 200 m of here, so ${missing === 1 ? "it is" : "they are"} left out.` : ""} Keep it to set it beside yours.`;
      }
      const t = V.read && V.read.totals;
      V.hint = t ? `${t.lots} lots and ${t.existing.buildings} buildings in view${r >= 200 ? " (within 200 m of the centre; drag to read further out)" : ""}. Press a lot to choose it.` : "No lots were found here.";
      if (linked) setStatus(linked, V.chosen.size ? "ok" : "error");
    }
  } catch (e) {
    if (seq !== V.seq) return;
    V.axoKeep = null;
    V.hint = `The area could not be read:${String(e.message || "no answer").replace(/[.\s]*$/, ".")}`;
  } finally {
    if (seq === V.seq) { V.busy = false; paint(); }
  }
}

async function retest(say) {
  V.openId = "";        // what is on the drawing has changed: it is no longer the kept scenario that was opened
  V.busy = true; chrome();
  try { await readSelection(); if (say && V.result) setStatus(say(V.result), "ok"); }
  catch (e) { toast(`The test was not read: ${e.message}`, true); }
  finally { V.busy = false; paint(); }
}

/* Keep what is tested now, under the name typed (or the one offered). */
function keepScenario() {
  const R = V.result;
  if (!R || !R.totals || !R.totals.scenario || V.busy) return;
  const chosen = [...V.chosen.entries()].map(([id, c]) => ({ id, ...c }));
  const s = snapshot({ name: V.keepName, chosen, tested: V.tested, tenure: V.tenure, tenureWords: (TENURES.find(x => x[0] === V.tenure) || [0, ""])[1], own: ownGiven(), r11: V.r11, limits: V.limits, R, today: todayISO() });
  const res = keep(s);
  if (!res.ok) { toast("The scenario was not kept: this browser would not store it.", true); return; }
  V.keepName = ""; V.openId = s.id;
  setStatus(`Kept "${s.name}".${res.dropped ? ` The oldest, "${res.dropped.name}", was let go: ${KEPT_MAX} are kept at most.` : ""} Test another to set beside it.`, "ok");
  chrome();
}

/* A kept scenario back on the drawing: its lots chosen, its test set, the map taken there, and the engine asked again. */
function openScenario(id) {
  const s = kept().find(x => x.id === id);
  if (!s || !V.map) return;
  V.chosen = new Map(s.lots.map(l => [l.id, { parcel: l.parcel, address: l.address, district: l.district, area_m2: l.area_m2, centre: l.centre }]));
  V.tested = s.tested || ""; V.tenure = s.tenure || "other"; V.r11 = { ...(s.r11 || {}) }; V.limits = s.limits === "most" ? "most" : "outright";
  V.own = ownOfGiven(s.own); V.ownOpen = !!s.own;
  V.openId = s.id; V.sheetOpen = true; V.result = null; V.reopen = true; V.busy = true;
  const c = s.lots[0].centre, here = V.map.getCenter();
  const moved = V.map.getZoom() < LOTS_ZOOM || here.distanceTo([c[1], c[0]]) > 5;
  chrome();
  if (moved) V.map.setView([c[1], c[0]], Math.max(18, V.map.getZoom()));
  else loadView();
  setStatus(`"${s.name}" is back on the drawing, read again under the rules as of ${($("#as-of") || {}).value || todayISO()}.`, "ok");
}

function toggleLot(lot) {
  V.openId = "";
  if (V.chosen.has(lot.id)) V.chosen.delete(lot.id);
  else {
    const parcel = ((V.data && V.data.parcels) || [])[lot.index];
    if (!parcel) { toast("That lot's record is not in hand; move the map a little and press it again.", true); return; }
    V.chosen.set(lot.id, { parcel, address: lot.address, district: lot.district, area_m2: lot.area_m2, centre: lot.centre_lonlat });
    V.sheetOpen = true;
  }
  retest(R => (inForceTest() ? todaySay(R) : V.tested && R.totals.change ? `${V.tested} on ${R.totals.lots} lot${R.totals.lots === 1 ? "" : "s"}: ${signed(R.totals.change.homes)} homes of capacity. Tested, not in force.` : `${R.totals.lots} lot${R.totals.lots === 1 ? "" : "s"} chosen. Choose a district to test on ${R.totals.lots === 1 ? "it" : "them"}.`));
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

/* An address a link brought (the home page's field, ?address=; 5 Dec 2026, the planner's walk-through): the map is
   taken there once it stands, and no lot is chosen, since the planner may mean the block round it. */
export function plannerGoTo(addr) {
  V.goto = String(addr || "").trim();
  if (V.map) goTo();
}

async function goTo() {
  const q = V.goto;
  V.goto = "";
  if (!q || !V.map) return;
  V.busy = true; chrome();
  try {
    const g = await api(`/api/geocode?q=${encodeURIComponent(q)}`);
    V.map.setView([g.lat, g.lon], Math.max(18, V.map.getZoom()));
    setStatus(`The map is on ${String(g.display || q).split(",")[0]}. Press its lot, or lots round it, to choose them; nothing is chosen yet.`, "ok");
  } catch (e) {
    V.find = q;
    V.findError = `Not found: ${String(e.message || "no answer").replace(/[.\s]*$/, ".")}`;
  } finally { V.busy = false; chrome(); }
}

/* A scenario a link brought (?lots=…&at=…, planner-scenarios.js scenarioLink; 5 Dec 2026, the wish list's piece 4): its
   test is set, the map is taken to its lots, and once the lots there are read (loadView) the ones it names are chosen
   and read again under today's rules. Returns whether the link named a scenario. */
export function plannerOpenLink(q) {
  const want = readLink(q);
  if (!want) return false;
  V.link = want;
  V.tested = want.tested; V.tenure = want.tenure; V.own = want.own; V.ownOpen = !!want.own; V.keepName = want.name; V.r11 = { ...(want.r11 || {}) }; V.limits = want.limits || "outright";
  V.chosen = new Map(); V.result = null; V.openId = "";
  if (q.get("view") === "axo") V.mode = "axo";       // a link may open on the axonometric
  if (V.map) followLink();
  return true;
}

function followLink() {
  const want = V.link;
  if (!want || !V.map) return;
  V.busy = true; chrome();
  const moved = V.map.getZoom() < LOTS_ZOOM || V.map.getCenter().distanceTo([want.lat, want.lon]) > 5;
  if (moved) V.map.setView([want.lat, want.lon], Math.max(18, V.map.getZoom()));
  else loadView();
}

/* Copies a link (the clipboard where the browser allows it) and shows it in the sheet either way, to select by hand. */
function shareLink(url, what) {
  if (!url) { toast("No link could be made: the lots have no centre on record.", true); return; }
  V.linkShown = url;
  const said = ok => setStatus(`${ok ? "Link copied" : "The link is in the sheet, to copy"}: it opens ${what} in another browser, read again under that day's rules. Nothing is stored anywhere but in the link.`, ok ? "ok" : "info");
  const cb = navigator.clipboard && navigator.clipboard.writeText ? navigator.clipboard.writeText(url) : Promise.reject(new Error("no clipboard"));
  cb.then(() => said(true), () => said(false)).finally(() => { chrome(); const f = document.getElementById("pl-link-out"); if (f) f.select(); });
}

// ---- the drawing

/* The yards to draw on the chosen lots, each with the lot of V.read it stands on (`lot`) and its reading in V.result
   (`res`, for shiftOf): a lot's tested yards where it was read alone, an assembly's once, and before any test is read
   the zoning in force's yards from the area's own reading. */
function chosenYards() {
  const R = V.read;
  if (!R) return [];
  const res = new Map(((V.result || {}).lots || []).map(l => [l.id, l]));
  const groups = new Map(((V.result || {}).assemblies || []).map(a => [a.id, a]));
  const out = [], seen = new Set();
  // a scheme's lots carry the yards its reading set off its own front (the tested schedule's where one is), once
  const SR = V.scheme && V.result && V.result.scheme;
  if (SR) {
    const rd = SR.readings[SR.readings.length - 1], anchor = R.lots.find(l => SR.lots.includes(l.id));
    if (rd && rd.yards && anchor) out.push({ ...rd.yards, lot: anchor, res: res.get(anchor.id) || anchor });
    for (const id of SR.lots) seen.add(`lot:${id}`);
  }
  for (const l of R.lots) {
    if (!V.chosen.has(l.id) || seen.has(`lot:${l.id}`)) continue;
    const r = res.get(l.id);
    if (r && r.assembly) {
      const a = groups.get(r.assembly);
      if (!a || seen.has(a.id) || !a.yards) continue;
      seen.add(a.id);
      out.push({ ...a.yards, lot: l, res: r });
      continue;
    }
    const y = (r && (r.yards || r.yards_as_zoned)) || l.yards_as_zoned;
    if (y) out.push({ ...y, lot: l, res: r && (r.yards || r.yards_as_zoned) ? r : l });
  }
  return out;
}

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
      poly.bindTooltip(`${h(l.address || "A lot")} · ${h(l.district || "district not found")} · ${fmtNum(l.area_m2)} m²<br>${z.assessed ? `as zoned: ${z.homes} homes, ${z.storeys} storeys, FSR ${z.fsr}` : "as zoned: not assessed (the rules hold no schedule for it)"}${l.toa ? `<br>transit-oriented tier ${h(l.toa.tier)}: ${fmtNum(l.toa.distance_m)} m from ${h(l.toa.station)}${l.toa_min && l.toa_min.toa ? `; ${l.toa_min.homes} homes at the tier's minimum` : ""}` : ""}${l.existing.buildings ? `<br>stands today: about ${fmtNum(l.existing.floor_m2_rough)} m² of floor` : ""}`, { sticky: true });
      poly.on("click", () => toggleLot(l));
      poly.addTo(V.layers);
      for (const b of l.buildings_m || []) {
        const tall = b.height_m || 0;
        L.polygon(b.ring_lonlat.map(p => [p[1], p[0]]), { stroke: false, fillColor: ink, fillOpacity: tall >= 12 ? 0.62 : tall >= 6 ? 0.46 : 0.32, interactive: false, className: "pl-building" }).addTo(V.layers);
      }
    }
    // the ground on the plan: the 1 m contours, every fifth a little heavier, each naming its height on hover
    for (const cn of V.read.contours || []) {
      const five = Math.round(cn.elevation_m) % 5 === 0;
      L.polyline(cn.points.map(p => [p[1], p[0]]), { color: tok("--c-bench", "#c77d14"), weight: five ? 1.1 : 0.6, opacity: five ? 0.75 : 0.5, className: "pl-contour" })
        .bindTooltip(`${Math.round(cn.elevation_m)} m above sea level`, { sticky: true }).addTo(V.layers);
    }
    // the sidewalks (8 Dec 2026, Kai: "also sidewalks"): the City's line for each side of a block, drawn at the
    // placeholder width in metres at this zoom, with the block and its condition rating on hover
    const perPx = 156543.03 * Math.cos(map.getCenter().lat * Math.PI / 180) / Math.pow(2, map.getZoom());
    const walkW = Math.max(1.5, (V.read.sidewalk_width_m || 1.8) / perPx), walk = tok("--c-half-line", "#c9c9c5");
    for (const s of V.read.sidewalks || []) {
      L.polyline(s.points.map(p => [p[1], p[0]]), { color: walk, weight: walkW, opacity: 0.95, lineCap: "butt", className: "pl-sidewalk" })
        .bindTooltip(`Sidewalk${s.block ? `, ${h(s.block)}` : ""}${s.rating ? ` · condition ${h(String(s.rating).toLowerCase())}` : ""}`, { sticky: true }).addTo(V.layers);
    }
    // the street trees, each at its crown's width (the City's inventory records the height; the crown is a placeholder)
    const leaf = tok("--c-tree", "#9fb07f"), leafLine = tok("--c-tree-line", "#7f9664");
    for (const tr of V.read.trees || []) {
      L.circle([tr.point[1], tr.point[0]], { radius: Math.max(1, (tr.crown_m || 3) / 2), color: leafLine, weight: 0.8, fillColor: leaf, fillOpacity: 0.6, className: "pl-tree" })
        .bindTooltip(`${h(tr.name || "A street tree")}${tr.height_given ? `, about ${fmtNum(tr.height_m)} m tall` : ", height not recorded"}`, { sticky: true }).addTo(V.layers);
    }
    // the setbacks on the chosen lots (8 Dec 2026): the line the yards leave, red and dashed as the architect's setback
    // envelope is drawn, under the district tested where one is, else the zoning in force; an assembly's once
    const red = tok("--c-env", "#c0392b");
    for (const y of chosenYards()) {
      L.polygon(y.ring_lonlat.map(p => [p[1], p[0]]), { color: red, weight: 1.4, dashArray: "5 4", fill: false, interactive: false, className: "pl-yards" }).addTo(V.layers);
    }
  }
  // an architect's scheme: its masses' footprints (a stepped one's ground tier) over the lots, in the scheme's own tone
  if (V.scheme) {
    const tone = tok("--c-scheme", "#7a4fa3"), S = V.scheme;
    for (const m of S.masses) {
      const ring = (m.tiers && m.tiers.length ? m.tiers[0].footprint_lonlat : m.footprint_lonlat) || [];
      if (ring.length < 3) continue;
      L.polygon(ring.map(p => [p[1], p[0]]), { color: tone, weight: 2, fillColor: tone, fillOpacity: 0.42, className: "pl-scheme-mass" })
        .bindTooltip(`${h(S.label)}: ${m.storeys ? `${h(m.storeys)} storeys, ` : ""}${h(fmtNum(m.height_m))} m${m.gfa_m2 ? `, ${h(fmtNum(Math.round(m.gfa_m2)))} m² of floor` : ""}`, { sticky: true }).addTo(V.layers);
    }
  }
  // the transit-oriented tiers (5 Dec 2026, the wish list's piece 4): 200, 400 and 800 m round each SkyTrain station's
  // point, the distances the engine reads a lot's tier by. Drawn over the lots, stroke only, and never in the way of a
  // press; the City's TOA map, not these rings, is the record
  if (V.stations && (V.read || V.districts)) {
    const c = map.getCenter(), reach = c.distanceTo(map.getBounds().getNorthEast()) + 800;
    for (const s of V.stations) {
      if (c.distanceTo([s.lat, s.lon]) > reach) continue;
      for (const [r, tier] of TOA_RINGS) {
        L.circle([s.lat, s.lon], { radius: r, interactive: false, fill: false, weight: tier === "1" ? 1.8 : 1.2, dashArray: tier === "1" ? null : tier === "2" ? "6 4" : "2 5", className: `pl-toa-ring t${tier}` }).addTo(V.layers);
        // the tier named where its ring crosses north of the station
        L.circleMarker([s.lat + r / 111132.954, s.lon], { radius: 0, stroke: false, fill: false, interactive: false })
          .bindTooltip(`Tier ${tier} · ${r} m`, { permanent: true, direction: "center", className: "pl-toa-n" }).addTo(V.layers);
      }
      L.circleMarker([s.lat, s.lon], { radius: 5, weight: 2, interactive: false, className: "pl-station" })
        .bindTooltip(h(s.name), { permanent: true, direction: "right", offset: [8, 0], className: "pl-station-n" }).addTo(V.layers);
    }
  }
  if (V.read) {
    if (V.pending) {
      const hit = V.read.lots.find(l => inRing(V.pending, l.ring_lonlat));
      V.pending = null;
      if (hit && !V.chosen.has(hit.id)) setTimeout(() => toggleLot(hit), 0);
    }
  }
}

const AXO_W = 1200, AXO_H = 760;
const COMPASS = ["north", "north-east", "east", "south-east", "south", "south-west", "west", "north-west"];

/* Where the viewer stands, in words: at angle 0 the drawing is seen from the south-west, and the turn moves them round. */
function axoFrom(angle) {
  const t = angle * Math.PI / 180, x = -Math.cos(t) - Math.sin(t), y = Math.sin(t) - Math.cos(t);     // (-1, -1) turned back
  const bearing = (Math.atan2(x, y) * 180 / Math.PI + 360) % 360;
  return COMPASS[Math.round(bearing / 45) % 8];
}

/* The drawing's frame: the area's widest reach from its centre fixes the scale, so a turn of the drawing never
   changes its size and the view box (V.axoView) stays where the planner put it. */
/* The tilt (8 Dec 2026, Kai: "it still does not let me adjust the rotation angle in axon"): how far above the ground the
   viewer looks down, in degrees. The isometric's 35.26° is where the drawing opens; at any tilt the plan's diagonals keep
   the isometric's width (c), the ground's depth goes with the sine and the heights with the cosine. The scale is fixed
   at the isometric's, so tilting never changes the drawing's size. */
const AXO_ISO_TILT = Math.atan(1 / Math.SQRT2) * 180 / Math.PI, AXO_TILT = [10, 85];
const axoTiltOf = () => Math.max(AXO_TILT[0], Math.min(AXO_TILT[1], V.axoTilt == null ? AXO_ISO_TILT : V.axoTilt));
function axoGeom(R, zTop) {
  const K = Math.sqrt(1.5), e = axoTiltOf() * Math.PI / 180;
  const c = K / Math.SQRT2, sn = K * Math.sin(e) / Math.SQRT2, zf = K * Math.cos(e);
  let reach = 1;
  for (const l of R.lots) for (const [x, y] of l.ring_m) reach = Math.max(reach, Math.hypot(x, y));
  for (const k of R.contours || []) for (const [x, y] of k.points_m) reach = Math.max(reach, Math.hypot(x, y));
  // the drawing keeps clear of the find bar above and the caption below
  const padT = 150, padB = 70, padX = 30;
  const frame = (s, z) => [-reach * Math.SQRT2 * c, reach * Math.SQRT2 * c, -reach * Math.SQRT2 * s - zTop * z, reach * Math.SQRT2 * s];
  const iso = frame(0.5, 1), [x0, x1, y0, y1] = frame(sn, zf);
  const k = Math.min((AXO_W - 2 * padX) / (iso[1] - iso[0]), (AXO_H - padT - padB) / (iso[3] - iso[2]));
  // up: the viewer's height over the ground for a step of one along each plan diagonal (1 at the isometric)
  return { c, sn, zf, up: 2 * sn / zf, k, x0, y0, ox: padX + ((AXO_W - 2 * padX) - (x1 - x0) * k) / 2, oy: padT + ((AXO_H - padT - padB) - (y1 - y0) * k) / 2 };
}

/* The chosen lots' read is measured from the centre of the area it was asked with (a pan reads the area again while
   the selection stays): the gap between two reads' outlines of the same lot moves its envelope onto V.read's lot. */
const ringMid = r => [r.reduce((s, p) => s + p[0], 0) / r.length, r.reduce((s, p) => s + p[1], 0) / r.length];
function shiftOf(lotRead, lotResult) {
  if (!lotRead || !lotResult || !(lotResult.ring_m || []).length) return [0, 0];
  const [ax, ay] = ringMid(lotRead.ring_m), [bx, by] = ringMid(lotResult.ring_m);
  return [ax - bx, ay - by];
}

/* The lots in view as an axonometric on white paper (1 Dec 2026, redrawn the same day after Kai: "pan and zoom in
   axon... show the proposed rezoning envelopes... annotations for streets and topography"; turned and planted the same
   evening: "add ability to rotate the axon view. add street trees as well"). From the ground up: the 1 m contours at
   their own heights, each lot at the level of the contour nearest its centre, the streets by name, what stands today
   as massing and the City's street trees, sorted far to near, and over every chosen lot the envelope its own schedule
   allows (a fine dash) and the tested district's (blue, drawn last so nothing hides it, with its name and height).
   Chosen lots that adjoin carry one tested envelope over their merged outline: they are one property in the test.
   The sheet drags, zooms and turns: its view is kept in V.axoView and V.axoAngle until another area is read. */
function axoInner() {
  const R = V.read;
  const res = V.result || {};
  const tested = new Map((res.lots || []).map(l => [l.id, l]));
  const groups = new Map((res.assemblies || []).map(a => [a.id, a]));
  const byId = new Map(R.lots.map(l => [l.id, l]));
  const gz = l => l.ground_m || 0;
  const tallest = l => Math.max(...(l.buildings_m || []).map(b => b.height_m || 3), (l.envelope_as_zoned || {}).height_m || 0, ((tested.get(l.id) || {}).envelope_scenario || {}).height_m || 0, 0);
  // an architect's scheme stood here (schemeOf): its masses in the read's metres, on the lots it stands on
  const SR = V.scheme && res.scheme ? res.scheme : null;
  const schemeLots = new Set(SR ? SR.lots : []);
  const schemeTop = m => Math.max((m.base_z || 0) + (m.height_m || 0), ...(m.tiers || []).map(t => (t.base_z || 0) + (t.height_m || 0)));
  const zmax = Math.max(12, ...R.lots.map(l => gz(l) + tallest(l)), ...[...groups.values()].map(a => ((a.envelope_scenario || {}).height_m || 0) + 2),
    ...(SR ? SR.masses.map(m => (SR.ground_m || 0) + schemeTop(m) + 2) : []));
  const low = (R.ground && R.ground.lowest_m) || 0;
  const zTop = Math.max(zmax, ...(R.contours || []).map(k => k.elevation_m - low));
  const G = axoGeom(R, zTop);
  V.axoGeom = G;
  const t = (V.axoAngle || 0) * Math.PI / 180, ct = Math.cos(t), st = Math.sin(t);
  const rot = (x, y) => [x * ct - y * st, x * st + y * ct];
  const depth = (x, y) => { const [a, b] = rot(x, y); return a + b; };       // larger is further from the viewer
  const pr = (x, y, z) => { const [a, b] = rot(x, y); return [G.ox + ((a - b) * G.c - G.x0) * G.k, G.oy + (-(a + b) * G.sn - z * G.zf - G.y0) * G.k]; };
  const at = ps => ps.map(p => `${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(" ");
  const poly = (ps, cls, extra = "") => `<polygon class="${cls}" points="${at(ps)}"${extra}/>`;
  // a prism as a solid (the UX review of 8 Dec 2026): only the walls that face the viewer, far to near, each shaded by
  // which way it faces on the sheet (`l` toward the left, `r` toward the right, the light from the upper left), then
  // its top. The outward normal of each wall is read in the turned frame from the ring's winding.
  const prism = (ring, base, z, cls) => {
    const rr = ring.map(p => rot(p[0], p[1]));
    let A = 0;
    for (let i = 0; i < rr.length; i++) { const p = rr[i], q = rr[(i + 1) % rr.length]; A += p[0] * q[1] - q[0] * p[1]; }
    const walls = [];
    for (let i = 0; i < ring.length; i++) {
      const j = (i + 1) % ring.length, e0 = rr[j][0] - rr[i][0], e1 = rr[j][1] - rr[i][1];
      const n0 = A > 0 ? e1 : -e1, n1 = A > 0 ? -e0 : e0;
      if (n0 + n1 > 0) continue;                 // it faces away: the solid in front of it hides it
      const a = ring[i], b = ring[j];
      walls.push({ a, b, d: depth((a[0] + b[0]) / 2, (a[1] + b[1]) / 2), s: n0 - n1 < 0 ? "l" : "r" });
    }
    walls.sort((p, q) => q.d - p.d);
    return walls.map(({ a, b, s }) => poly([pr(a[0], a[1], base), pr(b[0], b[1], base), pr(b[0], b[1], base + z), pr(a[0], a[1], base + z)], `${cls} side ${s}`)).join("")
      + poly(ring.map(p => pr(p[0], p[1], base + z)), `${cls} top`);
  };
  // a pitched roof (8 Dec 2026, Kai: "show the roofs on the houses"; area._roof_of): the walls to the eaves, then over
  // each wall a face up to the ridge, which runs along the longest side at the middle of the width. The ridge is the
  // record's height, the eaves the ridge less the rise the pitch gives over half the width (a gable over a rectangle,
  // a tent over anything else). Each face is drawn where it faces the viewer, far to near; a roof is shaded by the way
  // it faces as the walls are.
  // A hipped roof (`hip`, for a house the City records as complex or flat but sloping) stops the ridge half the width
  // short of each end, so the ends slope too; a house as wide as it is long comes to a point.
  const pitched = (ring0, base, ridgeH, pitch, cls, hip = false) => {
    const shut = ring0.length > 3 && ring0[0][0] === ring0[ring0.length - 1][0] && ring0[0][1] === ring0[ring0.length - 1][1];
    const ring = shut ? ring0.slice(0, -1) : ring0, n = ring.length;
    let best = 0, ux = 1, uy = 0;
    for (let i = 0; i < n; i++) { const p = ring[i], q = ring[(i + 1) % n], L = Math.hypot(q[0] - p[0], q[1] - p[1]); if (L > best) { best = L; ux = (q[0] - p[0]) / L; uy = (q[1] - p[1]) / L; } }
    const vx = -uy, vy = ux, us = ring.map(p => p[0] * ux + p[1] * uy), vs = ring.map(p => p[0] * vx + p[1] * vy);
    const vmid = (Math.min(...vs) + Math.max(...vs)) / 2, half = (Math.max(...vs) - Math.min(...vs)) / 2;
    const eave = Math.max(2.2, ridgeH - Math.min(half * Math.tan(pitch * Math.PI / 180), ridgeH * 0.55));
    if (n < 3 || half < 1 || ridgeH - eave < 0.4) return prism(ring0, base, ridgeH, cls);
    const cx = ring.reduce((s, p) => s + p[0], 0) / n, cy = ring.reduce((s, p) => s + p[1], 0) / n;
    const u0 = Math.min(...us), u1 = Math.max(...us), umid = (u0 + u1) / 2;
    const along = u => (!hip ? u : u1 - u0 <= 2 * half ? umid : Math.max(u0 + half, Math.min(u1 - half, u)));
    const top = i => [along(us[i]) * ux + vmid * vx, along(us[i]) * uy + vmid * vy];
    const faces = [];
    const face = (pts, kind) => {
      // the face's normal (Newell's), turned outward: up, or away from the middle for an upright face
      let nx = 0, ny = 0, nz = 0;
      for (let i = 0; i < pts.length; i++) { const p = pts[i], q = pts[(i + 1) % pts.length]; nx += (p[1] - q[1]) * (p[2] + q[2]); ny += (p[2] - q[2]) * (p[0] + q[0]); nz += (p[0] - q[0]) * (p[1] + q[1]); }
      const mx = pts.reduce((s, p) => s + p[0], 0) / pts.length, my = pts.reduce((s, p) => s + p[1], 0) / pts.length;
      if (nz < -1e-6 || (Math.abs(nz) <= 1e-6 && nx * (mx - cx) + ny * (my - cy) < 0)) { nx = -nx; ny = -ny; nz = -nz; }
      const L = Math.hypot(nx, ny, nz) || 1, [r0, r1] = rot(nx / L, ny / L);
      if (nz / L * G.up <= r0 + r1 + 1e-6) return;   // it faces away (the view looks along (1, 1, -up) in the turned frame)
      const upright = Math.abs(nz / L) < 0.05;
      faces.push({ d: depth(mx, my), svg: poly(pts.map(p => pr(p[0], p[1], p[2])), `${cls} ${upright || kind === "wall" ? "side" : "roof"} ${r0 - r1 < 0 ? "l" : "r"}`) });
    };
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n, a = ring[i], b = ring[j], ta = top(i), tb = top(j);
      face([[a[0], a[1], base], [b[0], b[1], base], [b[0], b[1], base + eave], [a[0], a[1], base + eave]], "wall");
      const up = Math.hypot(ta[0] - tb[0], ta[1] - tb[1]) < 0.05
        ? [[a[0], a[1], base + eave], [b[0], b[1], base + eave], [ta[0], ta[1], base + ridgeH]]
        : [[a[0], a[1], base + eave], [b[0], b[1], base + eave], [tb[0], tb[1], base + ridgeH], [ta[0], ta[1], base + ridgeH]];
      face(up, "roof");
    }
    return faces.sort((p, q) => q.d - p.d).map(f => f.svg).join("");
  };
  // the as-zoned envelope as a cage (P2): its top and an edge at each corner, no base (the setback line is its foot)
  const cage = (ring, base, z, cls) => `<g class="${cls}">${poly(ring.map(p => pr(p[0], p[1], base + z)), "cage-top")}${ring.map(p => { const a = pr(p[0], p[1], base), b = pr(p[0], p[1], base + z); return `<line x1="${a[0].toFixed(1)}" y1="${a[1].toFixed(1)}" x2="${b[0].toFixed(1)}" y2="${b[1].toFixed(1)}"/>`; }).join("")}</g>`;
  const far = l => l.ring_m.reduce((s, p) => s + depth(p[0], p[1]), 0) / l.ring_m.length;
  const order = R.lots.slice().sort((a, b) => far(b) - far(a));

  // the ground: every contour as a line at its height above the lowest in view; each elevation named once
  let ground = "";
  const named = new Set();
  const runs = (R.contours || []).slice().sort((a, b) => b.points_m.length - a.points_m.length);
  for (const cn of runs) {
    const z = cn.elevation_m - low, five = Math.round(cn.elevation_m) % 5 === 0;
    ground += `<polyline class="ax-contour${five ? " five" : ""}" points="${at(cn.points_m.map(p => pr(p[0], p[1], z)))}"/>`;
    if (five && !named.has(cn.elevation_m) && cn.points_m.length > 6) {      // only the fifth metres are named
      named.add(cn.elevation_m);
      const p = pr(...cn.points_m[Math.floor(cn.points_m.length / 2)], z);
      ground += `<text class="ax-contour-n" x="${p[0].toFixed(1)}" y="${(p[1] - 2).toFixed(1)}">${h(Math.round(cn.elevation_m))} m</text>`;
    }
  }

  let lots = "";
  for (const l of order) {
    const on = V.chosen.has(l.id);
    lots += poly(l.ring_m.map(p => pr(p[0], p[1], gz(l))), `ax-lot${on ? " chosen" : ""}`, ` data-lot="${h(l.id)}" tabindex="0" role="button" aria-pressed="${on}" aria-label="${h(`${l.address || "A lot"}, ${l.district || "district not found"}`)}"`);
  }

  // the streets: the centre line, and each name once, along the longest block that carries it
  // the white bands under the buildings, the names over them (P1's draw order)
  let streets = "", streetNames = "";
  // the sidewalks first, on the ground under the street lines: bands of the placeholder width, at the drawing's scale
  // (a width across the ground is foreshortened between the two axes, so about three quarters of it on the sheet)
  const walkW = ((R.sidewalk_width_m || 1.8) * G.k * 0.75).toFixed(2);
  for (const s of R.sidewalks || []) {
    const z = s.ground_m || 0;
    streets += `<polyline class="ax-sidewalk" stroke-width="${walkW}" points="${at(s.points_m.map(p => pr(p[0], p[1], z)))}"><title>Sidewalk${s.block ? `, ${h(s.block)}` : ""}${s.rating ? ` · condition ${h(String(s.rating).toLowerCase())}` : ""}</title></polyline>`;
  }
  const longest = new Map();
  for (const s of R.streets || []) {
    const z = s.ground_m || 0;
    const ps = s.points_m.map(p => pr(p[0], p[1], z));
    streets += `<polyline class="ax-street${s.name ? "" : " lane"}" points="${at(ps)}"/>`;
    if (!s.name) continue;
    const a = ps[0], b = ps[ps.length - 1], len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (!longest.has(s.name) || longest.get(s.name).len < len) longest.set(s.name, { a, b, len });
  }
  for (const [name, { a, b, len }] of longest) {
    if (len < 40) continue;
    let ang = Math.atan2(b[1] - a[1], b[0] - a[0]) * 180 / Math.PI;
    if (ang > 90) ang -= 180; else if (ang < -90) ang += 180;       // never upside down
    streetNames += `<text class="ax-street-n" transform="translate(${((a[0] + b[0]) / 2).toFixed(1)},${((a[1] + b[1]) / 2).toFixed(1)}) rotate(${ang.toFixed(1)})" text-anchor="middle" dy="-3">${h(name)}</text>`;
  }

  // what stands today and the street trees, one list sorted far to near
  const things = [];
  const showsTest = l => {
    const r = tested.get(l.id);
    if (!V.chosen.has(l.id) || !r || !(V.tested || ownGiven())) return false;
    if (r.assembly) return !!(groups.get(r.assembly) || {}).envelope_scenario;
    const y = r.own || r.tested;
    return !!(y && y.assessed && r.envelope_scenario);
  };
  // with lots chosen, the context fades with its distance from the nearest of them (P2): a group's opacity, so its own
  // walls never show through each other
  const centres = R.lots.filter(l => V.chosen.has(l.id)).map(l => ringMid(l.ring_m));
  const fade = (x, y) => {
    if (!centres.length) return "";
    const d = Math.min(...centres.map(c => Math.hypot(c[0] - x, c[1] - y)));
    return d > 140 ? ` opacity=".4"` : d > 80 ? ` opacity=".6"` : "";
  };
  for (const l of R.lots) {
    const ghost = showsTest(l) || schemeLots.has(l.id);
    for (const b of l.buildings_m || []) {
      const [mx, my] = ringMid(b.ring);
      // a building on a lot with a tested envelope is ghosted, so the envelope reads through it
      const cls = `ax-building${ghost ? " ghost" : ""}`;
      things.push({ d: depth(mx, my), svg: `<g${fade(mx, my)}>${b.roof && b.height_m ? pitched(b.ring, gz(l), b.height_m, b.roof.pitch_deg, cls, b.roof.form === "hip") : prism(b.ring, gz(l), b.height_m || 3, cls)}</g>` });
    }
  }
  for (const tr of R.trees || []) {
    const g = tr.ground_m || 0, rad = (tr.crown_m || 3) / 2, top = g + (tr.height_m || 6);
    const foot = pr(tr.x, tr.y, g), mid = pr(tr.x, tr.y, top - rad);
    things.push({ d: depth(tr.x, tr.y), svg: `<g class="ax-tree"${fade(tr.x, tr.y)}><title>${h(tr.name || "A street tree")}${tr.height_given ? `, about ${h(fmtNum(tr.height_m))} m tall` : ", height not recorded"}</title><line x1="${foot[0].toFixed(1)}" y1="${foot[1].toFixed(1)}" x2="${mid[0].toFixed(1)}" y2="${mid[1].toFixed(1)}"/><circle cx="${mid[0].toFixed(1)}" cy="${mid[1].toFixed(1)}" r="${Math.max(1.5, rad * G.k).toFixed(1)}"/></g>` });
  }
  const mass = things.sort((a, b) => b.d - a.d).map(x => x.svg).join("");

  let zoned = "", test = "";
  // the envelopes' labels are gathered and placed together at the end, so two near each other never print on top of each other
  const labels = [];
  const label = (ring, base, e, words, chars) => {
    const [cx, cy] = ringMid(ring);
    const p = pr(cx, cy, base + e.height_m);
    labels.push({ x: p[0], y: p[1], words, w: chars * LABEL_CHAR_W + 6 });
    return "";
  };
  // an envelope, or, where R1-1 is tested in a form, the form's own buildings (area._r11_on), each to its own height,
  // far ones first
  const envelope = (e, base, dx, dy) => (e.buildings && e.buildings.length
    ? e.buildings.map(b => ({ ring: b.ring.map(p => [p[0] + dx, p[1] + dy]), hgt: b.height_m }))
      .sort((a, b) => depth(...ringMid(b.ring)) - depth(...ringMid(a.ring)))
      .map(b => prism(b.ring, base, b.hgt, "ax-env tested r11")).join("")
    : prism(e.ring.map(p => [p[0] + dx, p[1] + dy]), base, e.height_m, "ax-env tested"));
  const formWord = y => ((y && y.r11 && y.r11.scheme) ? ` · ${R11_SCHEME_WORD[y.r11.scheme] || y.r11.scheme}` : "");
  const drawn = new Set();
  // the frame the view opens on once a test is read (P1): every chosen lot at the ground and at its tallest envelope
  const fx = [], fy = [];
  const reach = (ring, base, top) => { for (const p of ring) for (const z of [base, top]) { const q = pr(p[0], p[1], z); fx.push(q[0]); fy.push(q[1]); } };
  for (const l of order) {
    const on = V.chosen.has(l.id), r = tested.get(l.id);
    if (on) reach(l.ring_m, gz(l), gz(l) + Math.max(6, (l.envelope_as_zoned || {}).height_m || 0, ((r || {}).envelope_scenario || {}).height_m || 0));
    if (on && l.envelope_as_zoned) zoned += cage(l.envelope_as_zoned.ring, gz(l), l.envelope_as_zoned.height_m, "ax-env zoned");
    if (!showsTest(l)) continue;
    if (r.assembly) {
      // adjoining lots chosen together: one envelope over their merged outline, drawn once
      if (drawn.has(r.assembly)) continue;
      drawn.add(r.assembly);
      const a = groups.get(r.assembly), [dx, dy] = shiftOf(l, r);
      const ring = a.envelope_scenario.ring.map(p => [p[0] + dx, p[1] + dy]);
      const base = a.lots.reduce((s, id) => s + gz(byId.get(id) || {}), 0) / a.lots.length;
      const y = a.scenario;
      test += envelope(a.envelope_scenario, base, dx, dy);
      const said = `${a.own ? "Your envelope" : `${V.tested}${y.most ? " at most" : ""}`}${formWord(y)} · ${fmtNum(a.envelope_scenario.height_m)} m · ${y.homes} homes · ${a.lots.length} lots as one`;
      label(ring, base, a.envelope_scenario, h(said), said.length);
      continue;
    }
    const [dx, dy] = shiftOf(l, r);
    const e = { ...r.envelope_scenario, ring: r.envelope_scenario.ring.map(p => [p[0] + dx, p[1] + dy]) };
    const y = r.own || r.tested;
    test += envelope(r.envelope_scenario, gz(l), dx, dy);
    const said = `${r.own ? "Your envelope" : `${V.tested}${y.most ? " at most" : ""}`}${formWord(y)} · ${fmtNum(e.height_m)} m · ${y.homes} homes`;
    label(e.ring, gz(l), e, h(said), said.length);
  }
  // the scheme, solid in its own tone: each mass (a stepped one tier by tier, lowest first), on the ground of the lot it
  // stands on, moved as that lot's envelope is when the area was read again round another centre
  let scheme = "";
  if (SR) {
    const anchor = SR.lots.map(id => byId.get(id)).find(Boolean);
    const [dx, dy] = anchor ? shiftOf(anchor, tested.get(anchor.id)) : [0, 0];
    const base0 = anchor ? gz(anchor) : (SR.ground_m || 0);
    const parts = [];
    for (const m of SR.masses) for (const t of (m.tiers && m.tiers.length ? m.tiers : [m])) parts.push({ ring: t.ring.map(p => [p[0] + dx, p[1] + dy]), base: base0 + (t.base_z || 0), hgt: t.height_m || 0 });
    parts.sort((a, b) => (depth(...ringMid(b.ring)) - depth(...ringMid(a.ring))) || (a.base - b.base));
    scheme = parts.map(p => prism(p.ring, p.base, p.hgt, "ax-scheme")).join("");
    for (const p of parts) reach(p.ring, p.base, p.base + p.hgt);
    const topPart = parts.reduce((a, b) => (b.base + b.hgt > a.base + a.hgt ? b : a), parts[0]);
    if (topPart) {
      const g = SR.figures, said = `${V.scheme.label} · ${fmtNum(g.height_m)} m${g.storeys ? ` · ${g.storeys} storeys` : ""}`;
      label(topPart.ring, topPart.base, { height_m: topPart.hgt }, h(said), said.length);
    }
  }
  V.axoLabels = labels;
  V.axoFocus = fx.length ? [Math.min(...fx), Math.min(...fy), Math.max(...fx), Math.max(...fy)] : null;
  // the chosen lots' lines and their setbacks, over the buildings and under the envelopes (P1): the lot as a blue line,
  // the setback as the architect's red dash a little over the ground, each yard's depth at its middle
  // the yards' depths are written over everything but the labels, so a tested envelope never hides them
  let chosen = "", yardNums = "";
  for (const l of order) if (V.chosen.has(l.id)) chosen += poly(l.ring_m.map(p => pr(p[0], p[1], gz(l))), "ax-lot-line");
  for (const y of chosenYards()) {
    const [dx, dy] = shiftOf(y.lot, y.res), base = gz(y.lot) + 0.05;
    chosen += poly(y.ring.map(p => pr(p[0] + dx, p[1] + dy, base)), "ax-setback");
    for (const k of ["front", "side", "rear"]) {
      const m = (y.marks || {})[k], v = y[`${k}_m`];
      if (!m || !(v > 0)) continue;
      const p = pr(m[0] + dx, m[1] + dy, base);
      yardNums += `<text class="ax-yard-n" x="${p[0].toFixed(1)}" y="${p[1].toFixed(1)}" dy=".35em" text-anchor="middle"><title>${k} yard</title>${h(fmtNum(v))} m</text>`;
    }
  }
  const labelsG = `<g class="ax-labels">${placeLabels(labels, labelScale())}</g>`;
  // which way north points on screen, for the compass beside the drawing (it stays put while the drawing pans)
  const n0 = pr(0, 0, 0), n1 = pr(0, 12, 0);
  V.axoNorthDeg = Math.atan2(n1[1] - n0[1], n1[0] - n0[0]) * 180 / Math.PI;
  // from the ground up, and what matters last (the UX review of 8 Dec 2026): the street names over the buildings, the
  // chosen lots over those, the tested envelopes, the as-zoned cage over them so the difference always shows, the labels
  return `${ground}${lots}${streets}${mass}${streetNames}<g class="ax-chosen">${chosen}</g>${test}${scheme}${zoned}<g class="ax-yards">${yardNums}</g>${labelsG}`;
}

/* The compass beside the drawing: an arrow to north, turned with the drawing, with N at its tip, and where the viewer stands. */
function compassHtml(from) {
  const d = V.axoNorthDeg || 0, r = d * Math.PI / 180;
  return `<svg viewBox="-22 -22 44 44" aria-hidden="true"><circle r="20"/><g transform="rotate(${d.toFixed(1)})"><line x1="-12" y1="0" x2="4" y2="0"/><path d="M8 0 L2 -3.5 L2 3.5 Z"/></g><text x="${(Math.cos(r) * 14).toFixed(1)}" y="${(Math.sin(r) * 14 + 3).toFixed(1)}" text-anchor="middle">N</text></svg><span>Seen from the ${h(from)}</span>`;
}

/* The envelopes' labels, placed clear of each other: the nearest envelope's (lowest on the sheet) sits just over its
   top, and a label that would overlap one already placed climbs until it is clear, with a leader line back down to
   its envelope. The labels keep one size on screen whatever the zoom (`s` is the view box's width over the sheet's), so
   they are placed again each time the view box changes (`relabel` in wireAxo). */
const LABEL_CHAR_W = 5.9, LABEL_H = 13, LABEL_GAP = 3;     // .ax-env-n is 600 11px: about 6 units a character, with room
function placeLabels(labels, s = 1) {
  const placed = [];
  let out = "";
  const H = LABEL_H * s, gap = LABEL_GAP * s, lift = 6 * s;
  const hits = (x, y, w) => placed.find(b => Math.abs(b.x - x) < (b.w + w) / 2 && y > b.y - H - gap && y - H - gap < b.y);
  for (const L of labels.slice().sort((a, b) => b.y - a.y)) {
    const w = L.w * s;
    let y = L.y - lift, guard = 0, hit;
    while ((hit = hits(L.x, y, w)) && guard++ < 40) y = hit.y - H - gap;
    placed.push({ x: L.x, y, w });
    if (L.y - lift - y > 1) out += `<line class="ax-env-lead" x1="${L.x.toFixed(1)}" y1="${(L.y - 2 * s).toFixed(1)}" x2="${L.x.toFixed(1)}" y2="${(y + 3 * s).toFixed(1)}"/>`;
    // a dot on the roof the label names, so each label points at its own envelope
    out += `<circle class="ax-env-dot" cx="${L.x.toFixed(1)}" cy="${L.y.toFixed(1)}" r="${(2 * s).toFixed(2)}"/>`;
    out += `<text class="ax-env-n" x="${L.x.toFixed(1)}" y="${y.toFixed(1)}" text-anchor="middle" style="font-size:${(11 * s).toFixed(2)}px;stroke-width:${(3.5 * s).toFixed(2)}px">${L.words}</text>`;
  }
  return out;
}
const labelScale = () => (V.axoView ? V.axoView[2] : AXO_W) / AXO_W;
/* How near the view is (P2): far hides the trees' trunks, the 1 m contours between the fifth ones and their heights. */
const zoomWord = () => { const s = labelScale(); return s > 0.55 ? "far" : s > 0.25 ? "mid" : "near"; };

/* The view the axonometric opens on (the UX review of 8 Dec 2026, P1): the chosen lots, three times their width with the
   block round them, in the middle of what the sheet leaves of the drawing. Until the planner moves the view themself
   (V.axoUser), it follows the lots chosen; with none chosen it is the whole area. */
function frameOn(f) {
  const W = AXO_W, H = AXO_H, fw = f[2] - f[0], fh = f[3] - f[1];
  const w = Math.min(W * 1.6, Math.max(W / 3.2, 3 * fw, 3 * fh * W / H)), hgt = w * H / W;
  let cx = (f[0] + f[2]) / 2, cy = (f[1] + f[3]) / 2;
  // the lots stand in the middle of the paper the bar and the sheet leave: beside the sheet on a wide screen, above it
  // on a phone (the view box is centred in the box, so the gap between the two middles is moved, at the view's scale)
  const box = $("#pl-axo-box"), sheet = $("#pl-sheet"), bar = $("#planner .pl-bar");
  if (box && box.clientWidth && box.clientHeight) {
    const B = box.getBoundingClientRect(), S = sheet && sheet.getBoundingClientRect(), T = bar ? bar.getBoundingClientRect().bottom - B.top : 0;
    const upp = Math.max(w / B.width, hgt / B.height);
    let x0 = 0, x1 = B.width, y0 = Math.max(0, T), y1 = B.height;
    if (S && B.width > 760) x0 = S.right - B.left;      // the sheet is docked on the left (8 Dec 2026), as the tool's inputs are
    else if (S) y1 = S.top - B.top;
    cx -= ((x0 + x1) / 2 - B.width / 2) * upp;
    cy -= ((y0 + y1) / 2 - B.height / 2) * upp;
  }
  return [cx - w / 2, cy - hgt / 2, w, hgt];
}

/* The ground point (metres from the area's centre, at the lowest contour's level) under a point of the sheet, and the
   sheet point over a ground point, for the drawing's frame G at its turn. */
function axoGround(G, angle, sx, sy) {
  const u = ((sx - G.ox) / G.k + G.x0) / G.c, w = -(((sy - G.oy) / G.k) + G.y0) / G.sn;
  const a = (u + w) / 2, b = (w - u) / 2, t = angle * Math.PI / 180;
  return [a * Math.cos(t) + b * Math.sin(t), -a * Math.sin(t) + b * Math.cos(t)];
}
function axoSheet(G, angle, x, y) {
  const t = angle * Math.PI / 180, a = x * Math.cos(t) - y * Math.sin(t), b = x * Math.sin(t) + y * Math.cos(t);
  return [G.ox + ((a - b) * G.c - G.x0) * G.k, G.oy + (-(a + b) * G.sn - G.y0) * G.k];
}

/* More context as the axonometric is moved (8 Dec 2026, Kai: "the axon should allow for panning up and down for more
   context"): once the middle of the view is more than about half the area's reach from the centre it was read round,
   the area is read again round that point (the map is moved under it, so the plan agrees), and the view is put back
   on the same ground at the same scale when it is drawn again (V.axoKeep). */
const AXO_REREAD_SHARE = 0.45;
function axoReachOut() {
  const R = V.read, G = V.axoGeom, v = V.axoView;
  if (V.mode !== "axo" || V.busy || !R || !G || !v || !V.map || !V.data || !V.data.center) return;
  const [x, y] = axoGround(G, V.axoAngle || 0, v[0] + v[2] / 2, v[1] + v[3] / 2);
  const reach = Number(R.radius_m || V.data.radius_m) || 150;
  if (Math.hypot(x, y) < reach * AXO_REREAD_SHARE) return;
  const c = V.data.center, lat = c.lat + y / 111320, lon = c.lon + x / (111320 * Math.cos(c.lat * Math.PI / 180));
  V.axoKeep = { lat, lon, metres: v[2] / G.k };
  V.map.setView([lat, lon], V.map.getZoom(), { animate: false });      // moveend reads the area there (loadView)
}

function axoSvg() {
  const R = V.read;
  if (!R || !R.lots.length) return `<p class="pl-empty">Zoom in on the map until the lots are drawn, then switch to the axonometric.</p>`;
  const from = axoFrom(V.axoAngle || 0);
  let inner = axoInner();      // first: it sets the north the compass shows, and the frame round the chosen lots
  if (V.axoKeep && V.data && V.data.center && V.axoGeom) {
    // read again round where the planner moved to: the same ground in the middle of the view, at the same scale
    const K = V.axoKeep, c = V.data.center, G = V.axoGeom;
    V.axoKeep = null;
    const x = (K.lon - c.lon) * 111320 * Math.cos(c.lat * Math.PI / 180), y = (K.lat - c.lat) * 111320;
    const [sx, sy] = axoSheet(G, V.axoAngle || 0, x, y);
    const w = Math.max(AXO_W / 14, Math.min(AXO_W * 1.6, K.metres * G.k)), hgt = w * AXO_H / AXO_W;
    V.axoView = [sx - w / 2, sy - hgt / 2, w, hgt];
    V.axoUser = true;
    inner = axoInner();
  } else if (!V.axoUser) {
    const was = V.axoView;
    V.axoView = V.axoFocus ? frameOn(V.axoFocus) : null;
    if (String(was) !== String(V.axoView)) inner = axoInner();      // the labels are placed for the new scale
  }
  const view = (V.axoView || [0, 0, AXO_W, AXO_H]).map(v => +v.toFixed(1)).join(" ");
  return `<svg class="pl-axo" viewBox="${view}" data-zoom="${zoomWord()}" style="--s:${labelScale().toFixed(4)}" preserveAspectRatio="xMidYMid meet" tabindex="0" role="group" aria-label="The lots in view from the ${from} and above, on the ground's contours: the buildings standing today as massing, the street trees, the streets by name, and over each chosen lot its setback line, the envelope its schedule allows and the tested one. Drag to move, scroll or press plus and minus to zoom, 0 to see it all; drag with the right button (or Shift and drag) to turn and tilt it, or use the Turn and Tilt dials, the turn buttons or the square brackets.">${inner}</svg>
    <div class="pl-axo-tools" role="group" aria-label="Zoom, turn and tilt the axonometric"><button type="button" data-axo="in" aria-label="Zoom in">+</button><button type="button" data-axo="out" aria-label="Zoom out">−</button><button type="button" data-axo="left" aria-label="Turn the drawing left 15 degrees">⟲</button><button type="button" data-axo="right" aria-label="Turn the drawing right 15 degrees">⟳</button><button type="button" data-axo="all" aria-label="See it all, from the south-west, at the isometric's tilt">All</button>
      <div class="pl-axo-dials" title="Or drag with the right button: across to turn, up and down to tilt">
        <label>Turn <input type="range" data-dial="turn" min="0" max="359" step="1" value="${V.axoAngle || 0}"><output data-out="turn">${V.axoAngle || 0}°</output></label>
        <label>Tilt <input type="range" data-dial="tilt" min="${AXO_TILT[0]}" max="${AXO_TILT[1]}" step="1" value="${Math.round(axoTiltOf())}"><output data-out="tilt">${Math.round(axoTiltOf())}°</output></label>
      </div></div>`;
}

/* The axonometric drags, zooms and turns: the view box moves, so the lines stay sharp at any size, and a turn is about
   the middle of what is on screen, so the part being looked at stays put. */
function wireAxo(box) {
  const svg = $(".pl-axo", box);
  if (!svg) return;
  const W = AXO_W, H = AXO_H;
  const get = () => (V.axoView || [0, 0, W, H]).slice();
  // the envelopes' labels keep their size on screen: placed again at the new scale whenever the view box changes size
  let scaleShown = labelScale();
  const relabel = () => {
    const s = labelScale(), g = $(".ax-labels", svg);
    if (g && Math.abs(s - scaleShown) > 1e-6) { g.innerHTML = placeLabels(V.axoLabels || [], s); scaleShown = s; }
    svg.dataset.zoom = zoomWord();
    svg.style.setProperty("--s", s.toFixed(4));      // the street names, heights and yards keep their size on screen (app.css)
  };
  // any move of the planner's own holds the view where they put it: the frame no longer follows the lots chosen
  const set = v => {
    V.axoUser = true;
    const w = Math.max(W / 14, Math.min(W * 1.6, v[2])), hgt = w * H / W;
    // held within a sheet's width and height past the drawing, so a pan can reach its edges, where the area is read again
    V.axoView = [Math.max(-W * 1.5, Math.min(W * 2, v[0])), Math.max(-H * 1.5, Math.min(H * 2, v[1])), w, hgt];
    svg.setAttribute("viewBox", V.axoView.join(" "));
    relabel();
    clearTimeout(V.axoReachTimer);
    V.axoReachTimer = setTimeout(() => { if (!drag) axoReachOut(); }, 700);
  };
  const all = () => { V.axoUser = true; V.axoView = null; svg.setAttribute("viewBox", `0 0 ${W} ${H}`); relabel(); };
  const at = (cx, cy) => { const m = svg.getScreenCTM(); if (!m) return [W / 2, H / 2]; const p = new DOMPoint(cx, cy).matrixTransform(m.inverse()); return [p.x, p.y]; };
  const zoom = (factor, cx, cy) => {
    const v = get(), [px, py] = cx == null ? [v[0] + v[2] / 2, v[1] + v[3] / 2] : at(cx, cy);
    const w = Math.max(W / 14, Math.min(W * 1.6, v[2] * factor)), f = w / v[2];
    set([px - (px - v[0]) * f, py - (py - v[1]) * f, w, w * H / W]);
  };
  const fromLine = $("#planner .pl-axo-from");      // the compass leads the caption
  // the ground point under the middle of the view, found in the plan before the turn and put back there after it
  // a turn or a tilt: the ground point under the middle of the view is put back there after it
  const turnTo = (deg, tilt) => {
    const G = V.axoGeom, v = get();
    const sx = v[0] + v[2] / 2, sy = v[1] + v[3] / 2;
    const [x, y] = G ? axoGround(G, V.axoAngle || 0, sx, sy) : [0, 0];
    V.axoAngle = ((Math.round(deg) % 360) + 360) % 360;
    if (tilt != null) V.axoTilt = Math.max(AXO_TILT[0], Math.min(AXO_TILT[1], Math.round(tilt)));
    svg.innerHTML = axoInner();
    if (G) {
      const [nx, ny] = axoSheet(V.axoGeom, V.axoAngle, x, y);
      if (V.axoView) set([v[0] + nx - sx, v[1] + ny - sy, v[2], v[3]]);
    }
    syncDials();
    const from = axoFrom(V.axoAngle);
    const fl = document.querySelector("#planner .pl-axo-from") || fromLine;      // the caption may have been drawn again
    if (fl) fl.innerHTML = compassHtml(from);
    svg.setAttribute("aria-label", svg.getAttribute("aria-label").replace(/from the [a-z-]+ and above/, `from the ${from} and above`));
  };
  svg.addEventListener("wheel", e => { e.preventDefault(); zoom(e.deltaY < 0 ? 0.84 : 1 / 0.84, e.clientX, e.clientY); }, { passive: false });
  let drag = null;
  // the left button drags the sheet; the right button (or Shift with the left) orbits: across turns, up and down tilts
  svg.addEventListener("contextmenu", e => e.preventDefault());
  svg.addEventListener("pointerdown", e => {
    if (e.button !== 0 && e.button !== 2) return;
    drag = { x: e.clientX, y: e.clientY, v: get(), turn: e.button === 2 || e.shiftKey, angle: V.axoAngle || 0, tilt: axoTiltOf(), moved: false, frame: 0 };
  });
  svg.addEventListener("pointermove", e => {
    if (!drag) return;
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    if (!drag.moved && Math.hypot(dx, dy) < 5) return;
    if (!drag.moved) { drag.moved = true; svg.classList.add(drag.turn ? "turning" : "dragging"); try { svg.setPointerCapture(e.pointerId); } catch (err) { /* a pointer that cannot be held */ } }
    if (drag.turn) {
      // a third of a degree a pixel, drawn once a frame; dragging down looks more from above
      drag.want = [drag.angle + dx / 3, drag.tilt + dy / 3];      // the latest, read when the frame is drawn
      if (!drag.frame) drag.frame = requestAnimationFrame(() => { if (drag) { drag.frame = 0; turnTo(...drag.want); } });
      return;
    }
    const m = svg.getScreenCTM(), s = m ? 1 / m.a : 1;
    set([drag.v[0] - dx * s, drag.v[1] - dy * s, drag.v[2], drag.v[3]]);
  });
  const end = () => {
    const moved = drag && drag.moved && !drag.turn;
    if (drag && drag.moved) V.axoDragged = Date.now(); if (drag && drag.frame) { cancelAnimationFrame(drag.frame); if (drag.want) turnTo(...drag.want); } drag = null; svg.classList.remove("dragging", "turning");
    if (moved) { clearTimeout(V.axoReachTimer); V.axoReachTimer = setTimeout(axoReachOut, 400); }
  };
  svg.addEventListener("pointerup", end);
  svg.addEventListener("pointercancel", end);
  svg.addEventListener("keydown", e => {
    const lot = e.target.closest && e.target.closest(".ax-lot");
    if (lot && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); pick(lot); return; }
    if (e.target !== svg) return;
    const v = get(), step = v[2] / 8;
    const move = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[e.key];
    if (move) { e.preventDefault(); set([v[0] + move[0], v[1] + move[1], v[2], v[3]]); }
    else if (e.key === "+" || e.key === "=") { e.preventDefault(); zoom(0.8); }
    else if (e.key === "-" || e.key === "_") { e.preventDefault(); zoom(1.25); }
    else if (e.key === "[") { e.preventDefault(); turnTo((V.axoAngle || 0) - 15); }
    else if (e.key === "]") { e.preventDefault(); turnTo((V.axoAngle || 0) + 15); }
    else if (e.key === "0") { e.preventDefault(); all(); }
  });
  $$(".pl-axo-tools button", box).forEach(b => b.addEventListener("click", () => {
    const k = b.dataset.axo;
    if (k === "in") zoom(0.75); else if (k === "out") zoom(1 / 0.75);
    else if (k === "left") turnTo((V.axoAngle || 0) - 15); else if (k === "right") turnTo((V.axoAngle || 0) + 15);
    else { all(); if (V.axoAngle || V.axoTilt != null) turnTo(0, AXO_ISO_TILT); V.axoTilt = null; syncDials(); }
  }));
  // the two dials: the turn (the bearing the viewer stands at) and the tilt, each to the degree
  $$(".pl-axo-dials input", box).forEach(inp => inp.addEventListener("input", () => {
    if (inp.dataset.dial === "turn") turnTo(Number(inp.value)); else turnTo(V.axoAngle || 0, Number(inp.value));
  }));
  function syncDials() {
    const T = $(".pl-axo-dials [data-dial='turn']", box), L = $(".pl-axo-dials [data-dial='tilt']", box);
    if (T && document.activeElement !== T) T.value = V.axoAngle || 0;
    if (L && document.activeElement !== L) L.value = Math.round(axoTiltOf());
    const tO = $(".pl-axo-dials [data-out='turn']", box), lO = $(".pl-axo-dials [data-out='tilt']", box);
    if (tO) tO.textContent = `${V.axoAngle || 0}°`;
    if (lO) lO.textContent = `${Math.round(axoTiltOf())}°`;
  }
  // a lot is chosen by pressing it; the lots are found by delegation, since a turn draws them again.
  // A drag that ends on a lot is a drag, not a choice.
  function pick(g) { if (V.axoDragged && Date.now() - V.axoDragged < 250) return; const l = V.read && V.read.lots.find(x => x.id === g.dataset.lot); if (l) toggleLot(l); }
  svg.addEventListener("click", e => { const g = e.target.closest && e.target.closest(".ax-lot"); if (g) pick(g); });
}

// ---- the page around the drawing

/* The reading's totals as a table: the zoning in force, the Province's transit-oriented minimum where any lot is in a
   tier (a column of its own, Kai, 5 Dec 2026), and the district tested or the planner's own envelope. The change is the
   last column's from the zoning in force, as the engine gives it. The sheet and the printed page both draw it. */
const FIG_ROWS = [
  ["Homes", "homes", v => fmtNum(v), d => signed(d)],
  ["People", "people", v => fmtNum(v), d => signed(d)],
  ["Floor area, m²", "floor_m2", v => fmtNum(v), d => signed(d)],
  ["Floor space ratio", "fsr", v => (v != null ? Number(v).toFixed(2) : ""), d => signed(d, 2)],
  ["Homes a hectare", "homes_per_ha", v => v ?? "", d => signed(d, 1)],
];
function resultsTable(R, { busy = false } = {}) {
  const t = R && R.totals;
  if (!t) return "";
  const own = ownGiven();
  const cols = [{ head: "As zoned", T: t.as_zoned }];
  if (t.toa) cols.push({ head: `<abbr title="Transit-oriented area">TOA</abbr> minimum`, T: t.toa, cls: " pl-toa-col" });
  if (t.scenario) cols.push({ head: h(own ? "Your envelope" : V.tested), T: t.scenario });
  if (cols.length < 2) return "";
  const ch = t.scenario ? t.change : t.toa.change;
  const last = cols[cols.length - 1];
  const n = t.lots;
  const what = t.scenario ? (own ? `Your envelope${V.tested ? `, against ${h(V.tested)}` : ""}` : h(V.tested)) : "The zoning in force and the Province's transit-oriented minimum";
  const label = (lbl, k) => (k === "people" && R.persons_per_home ? `People, at ${h(R.persons_per_home)} a home` : lbl);
  return `<table class="pl-results${busy ? " busy" : ""}" aria-busy="${busy}">
      <caption>${what} on ${n} lot${n === 1 ? "" : "s"}, ${h(fmtNum(Math.round(t.lot_area_m2)))} m² of lot, read for ${h(tenureWords())}${cols.length > 2 ? `; the change is ${last.head}'s from the zoning in force` : ""}</caption>
      <thead><tr><td></td>${cols.map(c => `<th scope="col" class="num${c.cls || ""}">${c.head}</th>`).join("")}<th scope="col" class="num">Change</th></tr></thead>
      <tbody>${FIG_ROWS.map(([lbl, k, f, fd]) => `<tr><th scope="row">${label(lbl, k)}</th>${cols.map(c => `<td class="num${c.cls || ""}">${c === last ? `<b>${f(c.T[k])}</b>` : f(c.T[k])}</td>`).join("")}<td class="num pl-delta">${ch ? fd(ch[k]) : ""}</td></tr>`).join("")}</tbody>
    </table>`;
}

/* Which of the lots are in a transit-oriented tier, by which station, and what the column gives them; or that none is,
   or that the tiers were not read. */
const stationWords = s => (/station$/i.test(String(s)) ? h(s) : `${h(s)} station`);
function toaNote(R) {
  const T = R && R.toa;
  if (!T) return "";
  if (!T.read) return `<p class="pl-fine">The transit-oriented tiers were not read: the City's station data did not come with these lots.</p>`;
  const all = R.lots || [], lots = all.filter(l => l.toa);
  if (!lots.length) return `<p class="pl-fine pl-toa-note">${all.length === 1 ? "This lot is not" : "None of these lots is"} within 800 m of a SkyTrain station, so no transit-oriented minimum applies. Bus exchanges (tiers 4 and 5) are not read.</p>`;
  const by = new Map();
  for (const l of lots) {
    if (!by.has(l.toa.station)) by.set(l.toa.station, new Map());
    const m = by.get(l.toa.station);
    m.set(l.toa.tier, (m.get(l.toa.tier) || 0) + 1);
  }
  const where = [...by].map(([st, m]) => `${[...m].sort().map(([tier, k], i) => `${k}${i ? "" : ` lot${k === 1 ? "" : "s"}`} in tier ${h(tier)}`).join(" and ")} by ${stationWords(st)}`).join("; ");
  const tiers = [...new Map(lots.map(l => [l.toa.tier, l.toa])).values()].sort((a, b) => String(a.tier).localeCompare(String(b.tier)));
  const figs = tiers.map(x => `tier ${h(x.tier)}: ${x.fsr ? `FSR ${Number(x.fsr).toFixed(1)}, ` : ""}up to ${h(x.storeys)} storeys`).join("; ");
  const others = all.length - lots.length;
  return `<p class="pl-fine pl-toa-note"><i class="pl-toa-dot" aria-hidden="true"></i>${where}${others ? `; the other ${others} keep${others === 1 ? "s" : ""} ${others === 1 ? "its" : "their"} zoning` : ""}. The TOA column gives each lot in a tier the Province's minimum (${figs}), a floor the City may not refuse, not a rezoning. The tier is read from the distance to the station's point: confirm it on the City's TOA map.</p>`;
}

const linkField = () => (V.linkShown ? `<label class="pl-link-field"><span class="sr-only">The link</span><input type="text" id="pl-link-out" readonly value="${h(V.linkShown)}"></label>` : "");

/* The sheet (8 Dec 2026, Kai: "make the UI consistent with the tool… institute greater hierarchy on the sidebar"): the
   architect's numbered steps (architect.js stepHtml, the .arch-step classes), on the drawing's right edge. 1 The lots:
   find an address, or press lots; 2 The test: a district, or an envelope of the planner's own; 3 What changes: the
   change in homes first, then the table, then the notes. The steps open and fold one by one, and more than one may
   stand open: the planner changes the test and reads the change beside it. A step's figure is said in its head while
   it is folded. The kept scenarios and the notes follow the steps. */
const CHECK = `<svg class="route-check" viewBox="0 0 16 16" aria-hidden="true"><path d="M3.5 8.4 6.6 11.3 12.5 4.9"/></svg>`;
const STEP_TITLES = ["The lots", "The test", "What changes"];
const stepOpen = (n, dflt) => (n in (V.steps || {}) ? V.steps[n] : dflt);

function stepHtml(n, { done, now, enabled, sum, body, dflt }) {
  const open = enabled && stepOpen(n, dflt);
  return `<li class="arch-step${open ? " expanded" : ""}${done ? " done" : ""}${now ? " now" : ""}">
      <h3><button type="button" class="arch-step-h pl-step-h" id="pl-step-${n}" data-step="${n}" aria-expanded="${open}"${open ? ` aria-controls="pl-body-${n}"` : ""}${enabled ? "" : " disabled"}>
        <span class="arch-n">${done ? `${CHECK}<span class="sr-only">done:</span>` : `${n}${now ? `<span class="sr-only">, the step to do:</span>` : ""}`}</span>
        <span class="arch-t">${h(STEP_TITLES[n - 1])}</span>
        <span class="arch-s">${sum}</span>
      </button></h3>
      ${open ? `<div class="arch-step-body" id="pl-body-${n}">${body}</div>` : ""}
    </li>`;
}

function sheetHtml() {
  const n = V.chosen.size, R = V.result;
  const list = kept();
  if (!V.sheetOpen) { V.sheetShown = false; return ""; }
  const t = R && R.totals, z = t && t.as_zoned, sc = t && t.scenario;
  const own = ownGiven();
  const tests = !!(V.tested || own);
  const area = [...V.chosen.values()].reduce((s, c) => s + (Number(c.area_m2) || 0), 0);
  const inForce = [...new Set([...V.chosen.values()].map(c => c.district || "district not found"))];

  // 1 The lots
  const inTier = new Map(((R && R.lots) || []).filter(l => l.toa).map(l => [l.id, l.toa]));
  const lots = [...V.chosen.entries()].map(([id, c]) => `<li><span class="pl-lot-name">${h(c.address || "A lot")}</span><span class="cont">${h(c.district || "district not found")} · ${h(fmtNum(c.area_m2))} m²${inTier.has(id) ? ` · <span class="pl-toa-tag">TOA tier ${h(inTier.get(id).tier)}</span>` : ""}</span><button type="button" class="pl-drop" data-drop="${h(id)}" aria-label="Take ${h(c.address || "this lot")} off the list">Remove</button></li>`).join("");
  const body1 = `<form class="pl-find" id="pl-find-form" role="search" aria-label="Find a lot by its address">
        <label class="sr-only" for="pl-find">An address</label>
        <input type="search" id="pl-find" value="${h(V.find)}" placeholder="An address, e.g. 609 Heatley Ave" autocomplete="off" aria-describedby="pl-find-help">
        <button type="submit" class="btn btn-small${n ? "" : " btn-primary"}"${V.busy ? " disabled" : ""}>Find</button>
      </form>
      <p class="pl-find-help${V.findError ? " warn-text" : ""}" id="pl-find-help" role="${V.findError ? "alert" : "note"}">${V.findError ? h(V.findError) : n ? "Each address found adds its lot; press a lot on the drawing to add or take it off." : "Each address found adds its lot. Or press lots on the drawing."}</p>
      ${n ? `<ul class="pl-lots">${lots}</ul>` : ""}`;
  const sum1 = n ? `${n} lot${n === 1 ? "" : "s"} · ${h(fmtNum(Math.round(area)))} m² · zoned ${h(inForce.join(", "))}` : "Find an address, or press lots on the drawing";

  // 2 The test
  const districts = testableDistricts();
  const body2 = `<div class="pl-fields">
        <label class="field"><span class="label">To the district</span><select id="pl-tested"><option value="">Choose a district</option>${districts.map(d => `<option value="${h(d)}"${d === V.tested ? " selected" : ""}>${h(d)}</option>`).join("")}</select></label>
        <label class="field"><span class="label">Read for</span><select id="pl-tenure">${TENURES.map(([v, w]) => `<option value="${v}"${v === V.tenure ? " selected" : ""}>${h(w.charAt(0).toUpperCase() + w.slice(1))}</option>`).join("")}</select></label>
      </div>
      ${limitsHtml(R, own)}
      ${r11Html(R)}
      ${ownHtml(own)}
      ${yardsHtml(R)}`;
  const sum2 = own ? `Your envelope: ${h(ownWords(own))}${V.tested ? `, against ${h(V.tested)}` : ""}`
    : V.tested ? `${h(V.tested)}${V.tested === R11 && r11Clean(V.r11) ? ` as ${h(r11Words(V.r11))}` : ""}${mostOn() ? " at the most it allows" : ""} · for ${h(tenureWords())}`
    : "Choose a district, or shape an envelope of your own";

  // 3 What changes
  const toaFirst = !tests && t && t.toa;        // lots in a tier, nothing tested yet: the minimum beside the zoning in force
  const body3 = !tests ? (toaFirst ? `${resultsTable(R, { busy: V.busy })}${toaNote(R)}` : `<p class="pl-prompt">Choose a district in step 2, or shape an envelope of your own. The engine reads ${n === 1 ? "this lot" : `these ${n} lots`} under it and under the zoning in force, and the change is put here.</p>${R ? toaNote(R) : ""}`)
    : !sc ? `<p class="pl-prompt">${V.busy ? "Reading the lots under both schedules…" : "The test was not read."}</p>`
    : `${headlineHtml(R)}
      ${resultsTable(R, { busy: V.busy })}
      ${sc.lots_not_assessed || z.lots_not_assessed ? `<p class="pl-warn">${z.lots_not_assessed ? `${z.lots_not_assessed} of the lots ${z.lots_not_assessed === 1 ? "is" : "are"} not assessed as zoned: the rules hold no schedule for ${z.lots_not_assessed === 1 ? "its" : "their"} district, so ${z.lots_not_assessed === 1 ? "it is" : "they are"} left out of that column, never counted as zero.` : ""}</p>` : ""}
      ${overHtml(R)}${assemblyHtml(R)}
      ${toaNote(R)}
      <p class="pl-fine">Standing on ${n === 1 ? "it" : "them"} today, roughly ${h(fmtNum(t.existing.floor_m2_rough))} m² of floor in ${t.existing.buildings} building${t.existing.buildings === 1 ? "" : "s"}${t.existing.how ? ` (${h(t.existing.how)}; press a lot to see its own)` : ""}. ${own ? `Your envelope is your own figures, not anything a schedule allows.` : inForceTest() ? `What the written rules allow, not a forecast; ${h(testTail())}` : `Capacity under the written rules, not a forecast; ${h(V.tested)} is tested, not in force.`} Rules as of ${h(R.as_of)}.</p>
      <form class="pl-keep" id="pl-keep-form">
        <label class="field"><span class="label">Keep it as</span><input type="text" id="pl-keep-name" maxlength="80" value="${h(V.keepName)}" placeholder="${h(defaultName({ tested: V.tested, own, lots: [...V.chosen.values()], limits: V.limits }))}" autocomplete="off"></label>
        <button type="submit" class="btn btn-primary btn-small"${V.busy ? " disabled" : ""}>Keep this scenario</button>
      </form>`;
  const ch = t && (sc ? t.change : t.toa && t.toa.change);
  const sum3 = V.busy && n ? "Reading…" : sc && inForceTest() ? `${fmtNum(t.as_zoned.homes)} homes allowed today` : ch ? `${signed(ch.homes)} homes · ${signed(ch.people)} people${sc ? "" : " at the TOA minimum"}` : "Read once a test is chosen";

  const steps = [
    // the lots fold away by themselves once something is tested, so the change stands in view; a press brings them back
    stepHtml(1, { done: n > 0, now: !n, enabled: true, sum: sum1, body: body1, dflt: !(n && tests) }),
    stepHtml(2, { done: tests, now: n > 0 && !tests, enabled: n > 0, sum: sum2, body: body2, dflt: true }),
    stepHtml(3, { done: false, now: n > 0 && tests, enabled: n > 0, sum: sum3, body: body3, dflt: true }),
  ].join("");
  // print the view, or copy a link to what is chosen and tested (5 Dec 2026, the wish list's piece 4)
  const foot = n && t ? `<footer class="arch-foot pl-foot">
        <button type="button" class="btn btn-small btn-quiet" id="pl-link-btn"${V.busy ? " disabled" : ""}>Copy a link</button>
        <button type="button" class="btn btn-small" id="pl-print-btn"${V.busy ? " disabled" : ""}>Print this view</button>
      </footer>` : "";
  // the sheet slides in once, when it opens; a redraw of what it holds does not play the entrance again
  const fresh = !V.sheetShown;
  V.sheetShown = true;
  return `<aside class="pl-sheet arch-sheet${fresh ? " fresh" : ""}" id="pl-sheet" aria-labelledby="pl-sheet-h">
      <header class="pl-sheet-head"><h2 id="pl-sheet-h">Test a rezoning</h2><button type="button" class="btn btn-quiet btn-small" id="pl-sheet-close">Hide</button></header>
      <div class="pl-sheet-body">
        ${V.scheme ? schemeHtml(R) : ""}
        <ol class="arch-steps pl-steps">${steps}</ol>
        ${V.scheme ? "" : schemeHtml(R)}
        ${linkField() ? `<div class="pl-after">${linkField()}</div>` : ""}
        ${list.length ? `<div class="pl-after">${keptHtml(list, V.openId)}</div>` : ""}
        ${n ? `<details class="pl-notes pl-after"${V.notesOpen ? " open" : ""}><summary>What these figures are, and are not</summary>
          ${schedulesHtml(R)}
          ${lotsCompareHtml(R)}
          <h4 class="pl-cmp-h">What they rest on</h4>
          <ul>${((R && R.assumptions) || []).map(a => `<li>${h(a)}</li>`).join("")}</ul></details>` : ""}
      </div>
      ${foot}
    </aside>`;
}

/* How a scheme reads under each schedule, in a few words (the status line). */
const SCHEME_READ_WORD = { pass: "within its limits", conditional: "past its outright limits, within what the Director of Planning may allow", fail: "past its limits", uncertain: "not fully read" };
function schemeVerdictWords(S) {
  return (S.readings || []).map(r => `${r.basis === "tested" ? `under ${r.district}, ${SCHEME_READ_WORD[r.status] || r.status}` : `${r.district ? `under ${r.district}` : "as zoned"}, ${SCHEME_READ_WORD[r.status] || r.status}`}`).join("; ");
}

/* The scheme in the sheet: with none open, the inbox and a way to open a file; with one, who sent it, its figures, and
   a table for each schedule it is read under. */
const schemeSite = i => { const s = (state.sites || []).find(x => x.id === i.site); return String((s && s.address) || String(i.site || "a site").replace(/-/g, " ")).split(",")[0]; };
function schemeHtml(R) {
  const S = V.scheme;
  const file = `<button type="button" class="btn btn-small btn-quiet" id="pl-scheme-open">Open a scheme file…</button><input type="file" id="pl-scheme-file" accept=".json,application/json" hidden>`;
  if (!S) {
    const list = inbox();
    const rows = list.slice(0, 6).map(i => `<li><span class="pl-lot-name">${h(schemeSite(i))}</span><span class="cont">from ${h(i.name || "the architect")} · ${h(String(i.issued_at || "").slice(0, 10))}${i.note ? ` · "${h(i.note)}"` : ""}</span><button type="button" class="btn btn-small" data-scheme-run="${h(i.run_id)}">Stand it on the map</button></li>`).join("");
    const open = V.schemeBox == null ? list.length > 0 : V.schemeBox;
    return `<details class="pl-scheme pl-after" id="pl-scheme"${open ? " open" : ""}><summary>Schemes from architects${list.length ? ` · ${list.length} sent here` : ""}</summary>
        ${list.length ? `<ul class="pl-lots pl-inbox">${rows}</ul>${list.length > 6 ? `<p class="pl-fine">and ${list.length - 6} older.</p>` : ""}` : `<p class="pl-fine">${STATIC ? "An architect sends a scheme as a file, from Send to the city planner in their memo." : "None sent to this machine yet. An architect sends a scheme from Send to the city planner in their memo; a file they email opens here too."}</p>`}
        <p class="pl-scheme-actions">${file}</p></details>`;
  }
  const f = S.from, SR = R && R.scheme;
  const head = `<p class="pl-scheme-from"><b>${h(S.label)}</b> <span class="cont">from ${h(f.by ? `${f.by}, the ${f.role}` : `the ${f.role}`)}${f.on ? `, ${h(f.on)}` : ""}${S.option_name ? ` · ${h(S.option_name)}` : ""}</span></p>${f.note ? `<p class="pl-fine">"${h(f.note)}"</p>` : ""}`;
  let body;
  if (!SR) body = `<p class="pl-prompt">${V.busy || V.schemeWant ? "Reading it against the zoning…" : "It is read once the lots under it are chosen."}</p>`;
  else {
    const g = SR.figures;
    const val = (k, v) => (v == null ? "—" : k === "Height" ? `${fmtNum(v)} m` : fmtNum(v));
    const tables = SR.readings.map(r => `<table class="pl-scheme-t"><caption>${r.basis === "tested" ? `Against ${h(r.district)}, tested here, not in force` : `Against ${h(r.district || "the zoning in force")}, in force`}</caption>
        <thead><tr><th scope="col">Figure</th><th scope="col">Scheme</th><th scope="col">Limit</th><th scope="col">Reads</th></tr></thead>
        <tbody>${r.rows.map(x => `<tr><th scope="row">${h(x.figure)}</th><td>${h(val(x.figure, x.scheme))}</td><td>${h(val(x.figure, x.limit))}</td><td>${x.status === "info" ? h(x.words) : marked(x.status, x.words)}</td></tr>`).join("")}</tbody></table>`).join("");
    body = `<p class="pl-scheme-figs">${g.storeys ? `${fmtNum(g.storeys)} storeys · ` : ""}${fmtNum(g.height_m)} m · FSR ${g.fsr == null ? "not given" : fmtNum(g.fsr)}${g.homes ? ` · ${fmtNum(g.homes)} homes` : ""} · ${fmtNum(Math.round(g.footprint_m2))} m² on the ground of a ${fmtNum(Math.round(g.site_area_m2))} m² lot</p>
      <p class="pl-fine">${SR.addresses && SR.addresses.length ? `On ${h(SR.addresses.map(a => String(a).split(",")[0]).join(", "))}. ` : ""}Read for ${h((TENURES.find(x => x[0] === SR.tenure) || [0, "the tenure in step 2"])[1])}${S.tenure && SR.tenure === S.tenure ? ", the scheme's own tenure" : ""}.</p>
      ${tables}
      ${V.tested ? "" : `<p class="pl-fine">Choose a district in step 2 to read it against a rezoning too.</p>`}
      <p class="pl-fine">The schedule's limits and the yards the tool reads, as for any lot here; the architect's own checks are in their memo. Rules as of ${h(R.as_of)}.</p>`;
  }
  return `<section class="pl-scheme pl-after is-open" id="pl-scheme" aria-labelledby="pl-scheme-h"><h3 class="pl-scheme-h" id="pl-scheme-h">A scheme from an architect</h3>
      ${head}${body}
      <p class="pl-scheme-actions"><button type="button" class="btn btn-small btn-quiet" id="pl-scheme-drop">Take it off the map</button>${file}</p></section>`;
}

/* The district chosen is the zoning in force on every lot chosen, read at its outright figures (the planner's test,
   8 Dec 2026: "RT-3 on an RT-3 lot read 'tested, not in force, 0 homes'"): the reading is what the lots allow today, and
   it says so. The most its clauses allow, the planner's own envelope and R1-1's forms are still changes. */
const inForceTest = () => !!(V.tested && V.tested !== R11 && !ownGiven() && !mostOn() && V.chosen.size
  && [...V.chosen.values()].every(c => c.district === V.tested));
const testTail = () => (inForceTest() ? `${V.tested} is the zoning in force here.` : "Tested, not in force.");
function todaySay(R) {
  const z = (R && R.totals && R.totals.as_zoned) || {}, n = R ? R.totals.lots : V.chosen.size;
  return `${V.tested} is the zoning in force on ${n === 1 ? "this lot" : `these ${n} lots`}: ${fmtNum(z.homes)} homes at FSR ${fmtNum(z.fsr)} allowed today. Choose another district to test a change.`;
}

/* The change in homes, read first (the sheet's hierarchy): the figure large, the people, floor and density under it.
   With the zoning in force chosen, what the lots allow today instead. */
function headlineHtml(R) {
  const t = R.totals, c = t.change, sc = t.scenario;
  if (!c || !sc) return "";
  if (inForceTest()) {
    const z = t.as_zoned;
    return `<div class="pl-headline" aria-label="What the zoning in force allows">
      <p class="pl-head-fig"><b>${fmtNum(z.homes)}</b> homes</p>
      <p class="pl-head-sub">${h(V.tested)} is the zoning in force on ${t.lots === 1 ? "this lot" : `these ${t.lots} lots`}: what ${t.lots === 1 ? "it allows" : "they allow"} today, not a change</p>
      <dl class="pl-head-row">
        <div><dt>People</dt><dd>${fmtNum(z.people)}</dd></div>
        <div><dt>Floor, m²</dt><dd>${fmtNum(z.floor_m2)}</dd></div>
        <div><dt>FSR</dt><dd>${z.fsr == null ? "—" : fmtNum(z.fsr)}</dd></div>
      </dl>
    </div>`;
  }
  const what = ownGiven() ? "Your envelope" : `${h(V.tested)}${mostOn() ? " at the most it allows" : ""}`;
  return `<div class="pl-headline" aria-label="The change from the zoning in force">
      <p class="pl-head-fig"><b>${signed(c.homes)}</b> homes</p>
      <p class="pl-head-sub">${what} against the zoning in force, on ${t.lots} lot${t.lots === 1 ? "" : "s"}: ${fmtNum(sc.homes)} homes where ${fmtNum(t.as_zoned.homes)} are allowed today</p>
      <dl class="pl-head-row">
        <div><dt>People</dt><dd>${signed(c.people)}</dd></div>
        <div><dt>Floor, m²</dt><dd>${signed(c.floor_m2)}</dd></div>
        <div><dt>FSR</dt><dd>${signed(c.fsr, 2)}</dd></div>
      </dl>
    </div>`;
}

/* How the district tested is read (8 Dec 2026, Kai: "if testing rezoning to midrise or highrise, introduce option for
   planner to select max density/height or input their own numbers"): its outright figures, the most its clauses allow
   for the tenure (the Director of Planning's discretionary FSR and height, the rental and social housing figures where
   the tenure takes them; area._most_yield), or the planner's own envelope. R1-1 has its forms instead. */
const mostOn = () => !!(V.tested && V.tested !== R11 && !ownGiven() && V.limits === "most");
function limitsHtml(R, own) {
  if (!V.tested || V.tested === R11) return "";
  const L = R && R.limits, now = own || V.ownPick ? "own" : V.limits === "most" ? "most" : "outright";
  const none = L && !L.higher;
  // each figure with its clause, the density first: "FSR 2.5 (s.3.1.1.1) and 64 m (s.3.1.2.8(a))"
  const fig = L && L.higher ? L.clauses.map(c => c.replace(/, the Director of Planning's to allow$/, "").split(/: (.+)/))
    .sort((a, b) => (b[0].startsWith("FSR") ? 1 : 0) - (a[0].startsWith("FSR") ? 1 : 0))
    .map(([what, where]) => `${h(what)} (${h(where || "the schedule")})`).join(" and ")
    || [L.fsr != null ? `FSR ${fmtNum(L.fsr)}` : "", L.height_m != null ? `${fmtNum(L.height_m)} m` : ""].filter(Boolean).join(" and ") : "";
  const clauses = "";
  const said = !L ? (V.busy ? "Reading what the schedule's clauses allow…" : "")
    : own ? `Your own figures stand in for ${h(V.tested)}'s; they are measured against its ${V.limits === "most" ? "most" : "outright figures"}.`
    : none ? `Nothing in ${h(V.tested)}'s clauses goes past its outright figures on ${V.chosen.size === 1 ? "this lot" : "these lots"} for ${h(tenureWords())}.`
    : now === "most" ? `Read at up to ${fig}${clauses}: each the Director of Planning's to allow, not a right. ${L.higher} ${L.higher === 1 ? "property reads" : "properties read"} higher than outright.`
    : `${h(V.tested)}'s clauses allow up to ${fig}${clauses} at the Director of Planning's discretion.`;
  const btn = (k, words, extra = "") => `<button type="button" class="segbtn" data-limits="${k}" aria-pressed="${now === k}"${extra}>${words}</button>`;
  return `<div class="pl-limits">
      <p class="pl-sub" id="pl-limits-h">Read ${h(V.tested)} at</p>
      <div class="seg pl-limits-seg" role="group" aria-labelledby="pl-limits-h">${btn("outright", "Outright")}${btn("most", "The most it allows", none && now !== "most" ? ` aria-disabled="true" title="Nothing in the schedule goes past its outright figures here"` : "")}${btn("own", "Your own")}</div>
      ${said ? `<p class="pl-fine" id="pl-limits-said">${said}</p>` : ""}
    </div>`;
}

/* The planner's own envelope: by a total height, or by storeys at a floor-to-floor height, on a footprint (8 Dec 2026).
   What the other gives is said under the fields: the storeys a height holds, or the height the storeys make. */
function ownHtml(own) {
  const o = V.own || {}, by = o.by === "storeys" ? "storeys" : "height";
  const f2f = o.f2f > 0 ? o.f2f : F2F_DEFAULT;
  const num = (id, label, v, attrs, ph) => `<label class="field"><span class="label">${label}</span><input type="number" id="${id}" ${attrs} inputmode="decimal" value="${h(v || "")}" placeholder="${h(ph)}"></label>`;
  const tall = by === "height"
    ? num("pl-own-h", "Total height, m", o.height_m, `min="3" max="200" step="0.5"`, "e.g. 18")
    : num("pl-own-n", "Storeys", o.storeys, `min="1" max="60" step="1"`, "e.g. 6");
  const gives = by === "height" ? (o.height_m > 0 ? `${Math.max(1, Math.floor(o.height_m / f2f + 1e-9))} storeys at ${fmtNum(f2f)} m a floor` : "")
    : (o.storeys > 0 ? `${fmtNum(Math.round(o.storeys * f2f * 10) / 10)} m tall at ${fmtNum(f2f)} m a floor` : "");
  return `<details class="pl-own" id="pl-own"${V.ownOpen || own ? " open" : ""}>
      <summary>Or shape the envelope yourself</summary>
      <div class="seg pl-own-by" role="group" aria-label="Set the envelope's height by"><button type="button" class="segbtn" data-own-by="height" aria-pressed="${by === "height"}">Total height</button><button type="button" class="segbtn" data-own-by="storeys" aria-pressed="${by === "storeys"}">Storeys</button></div>
      <div class="pl-fields pl-fields-3">
        ${tall}
        ${num("pl-own-f", "Floor to floor, m", o.f2f, `min="2.4" max="8" step="0.1"`, String(F2F_DEFAULT))}
        ${num("pl-own-c", "Footprint, %", o.cover_pct, `min="5" max="100" step="5"`, "e.g. 50")}
      </div>
      <p class="pl-fine">${gives ? `${h(gives)}. ` : ""}${by === "height" ? "A height and a footprint are needed" : "Storeys and a footprint are needed"}; floor to floor is ${fmtNum(F2F_DEFAULT)} m unless typed. They stand in for the schedule's on the lots chosen; the footprint is drawn inside the setbacks where it fits.${own ? ` <button type="button" class="linkish" id="pl-own-clear">Back to the schedule's</button>` : ""}</p>
    </details>`;
}

/* The setbacks drawn on the chosen lots, said once: the yards of the district tested (or of the zoning in force where
   nothing is tested), each figure with where it comes from (area._yards_on). Lots that differ are counted. */
function yardsHtml(R) {
  const on = ((R && R.lots) || []).filter(l => V.chosen.has(l.id));
  const ys = [...on.map(l => l.yards || l.yards_as_zoned), ...((R && R.assemblies) || []).map(a => a.yards)].filter(Boolean);
  if (!ys.length) return "";
  const key = y => `${y.front_m}|${y.side_m}|${y.rear_m}|${y.district || ""}`;
  const groups = new Map();
  for (const y of ys) groups.set(key(y), [...(groups.get(key(y)) || []), y]);
  const one = y => `front ${fmtNum(y.front_m)} m, side ${fmtNum(y.side_m)} m, rear ${fmtNum(y.rear_m)} m${y.district ? ` (${h(y.district)})` : ""}`;
  const lines = [...groups.values()].map(g => `${one(g[0])}${groups.size > 1 ? ` on ${g.length}` : ""}`).join("; ");
  const ph = [...new Set(ys.flatMap(y => ((y.placeholder || []).length ? y.placeholder : y.from === "placeholder" ? ["front", "rear", "side"] : [])))];
  const phWords = ph.length === 3 ? "All three yards are the tool's placeholders: the schedule, as the rules hold it, sets none."
    : ph.length ? `The ${ph.join(" and ")} yard${ph.length === 1 ? " is" : "s are"} the tool's placeholder${ph.length === 1 ? "" : "s"}: the schedule, as the rules hold it, sets none.` : "";
  return `<p class="pl-fine pl-yards-line"><i class="pl-yards-key" aria-hidden="true"></i>Setbacks drawn on the lot${ys.length === 1 ? "" : "s"}: ${lines}.${phWords ? ` ${phWords}` : ""}</p>`;
}

/* R1-1's forms, as the architect's tool offers them (8 Dec 2026): the form, a courtyard's width and its rear building's
   depth, the homes a lot, the ground floor and the stair. Each choice reads every chosen lot again (area._r11_yield);
   what the engine read is said under them: on how many properties the form fits, where it fell back to one building,
   and which of the schedule's checks fail. Offered only with R1-1 tested and no envelope of the planner's own. */
const R11_SCHEME_WORD = { single: "one building", courtyard: "courtyard", side_by_side: "side by side" };
function r11Html(R) {
  if (V.tested !== R11 || ownGiven()) return "";
  const S = R && R.r11, C = S && S.choices;
  if (!C) return `<section class="pl-r11" aria-labelledby="pl-r11-h"><h3 class="pl-sub" id="pl-r11-h">R1-1's forms</h3><p class="pl-fine">${V.busy ? "Reading the lots in R1-1's forms…" : "The lots chosen are read in R1-1's forms once the test is read."}</p></section>`;
  const a = V.r11 || {}, scheme = a.scheme || "single", n = S.properties;
  const chips = C.schemes.map(s => {
    const fits = (S.fits || {})[s.key] ?? 0;
    return `<button type="button" class="arch-chip" data-r11-scheme="${h(s.key)}" aria-pressed="${scheme === s.key}" title="${h(s.desc || "")}">${h(R11_SCHEME_WORD[s.key] || s.name)} <span>${fits} of ${n}</span></button>`;
  }).join("");
  const opt = (v, words, now) => `<option value="${h(v)}"${String(now ?? "") === String(v) ? " selected" : ""}>${h(words)}</option>`;
  // a select shows what the engine reads: the choice made, else the form's own default
  const sel = (key, label, rows, first, dflt) => `<label class="field"><span class="label">${h(label)}</span><select data-r11="${key}">${first ? opt("", first, a[key] ?? "") : ""}${rows.map(([v, w]) => opt(v, w, a[key] ?? dflt)).join("")}</select></label>`;
  const court = scheme === "courtyard" ? `<div class="pl-fields">
      ${sel("courtyard_m", "Courtyard, m", C.courtyards_m.map(v => [v, `${fmtNum(v)} m`]), "", C.courtyard_default_m)}
      ${sel("rear_depth_m", "Rear building depth, m", C.rear_depths_m.map(v => [v, `${fmtNum(v)} m`]), "", C.rear_depth_default_m)}
    </div>` : "";
  const most = S.homes_most || 0;
  const homes = Array.from({ length: most }, (_, i) => [i + 1, `${i + 1} at most`]);
  const said = [];
  said.push(`Read in this form on ${S.read} of ${n} ${n === 1 ? "property" : "properties"}.`);
  if (S.fell_back) said.push(`${S.fell_back} ${S.fell_back === 1 ? "is" : "are"} too narrow or short for ${R11_SCHEME_WORD[scheme] || scheme}, so one building is read there instead.`);
  if (S.none) said.push(`${S.none} ${S.none === 1 ? "is" : "are"} too small for any multiplex form and keep${S.none === 1 ? "s" : ""} the schedule's own reading.`);
  if (a.access === "core" && S.core_offered < S.read) said.push(`A shared stair inside fits on ${S.core_offered} of them; the others are reached by an exterior stair.`);
  if (S.failing) said.push(`On ${S.failing}, the schedule's checks do not all pass (${S.checks_failed.join(", ")}): the architect's tool says which and why.`);
  return `<section class="pl-r11" id="pl-r11" aria-labelledby="pl-r11-h">
      <h3 class="pl-sub" id="pl-r11-h">R1-1's forms, as the architect's tool draws them</h3>
      <div class="arch-chips" role="group" aria-labelledby="pl-r11-h">${chips}</div>
      ${court}
      <div class="pl-fields">
        ${sel("units", "Homes a lot", homes, "The most that fit")}
        ${sel("ground", "Ground floor", C.ground_uses.map(g => [g.key, g.name]))}
        ${sel("access", "Upper homes reached by", C.access.map(x => [x.key, x.name]))}
      </div>
      <p class="pl-fine">${h(said.join(" "))} The figures beside each form count the properties it fits.</p>
    </section>`;
}

/* The district schedules side by side (1 Dec 2026, Kai: "include full comparisons for the zoning changes in the 'what
   these figures are' expand. Populate fields from actual district schedules"). Every figure is the rule stack's own,
   read from the version in force (state.rules carries each version's params and source); a row is printed where any
   of the districts compared has the figure, and a blank means that schedule, as entered, does not set it. */
const SCHEDULE_ROWS = [
  ["Density", "district_outright_fsr", "max_fsr", "Floor space ratio, outright", "fsr"],
  ["Density", "district_outright_fsr", "max_fsr_conditional", "Floor space ratio, conditional", "fsr"],
  ["Density", "district_outright_fsr", "max_fsr_discretionary", "Floor space ratio, at the Director's discretion", "fsr"],
  ["Density", "district_outright_fsr", "max_fsr_rental", "Floor space ratio, rental tenure", "fsr"],
  ["Density", "district_outright_fsr", "max_fsr_social_housing", "Floor space ratio, 100% social housing", "fsr"],
  ["Density", "district_outright_fsr", "max_dwelling_units", "Homes on a lot, at most", "int"],
  ["Density", "district_outright_fsr", "max_dwelling_units_rental", "Homes on a lot, rental, at most", "int"],
  ["Density", "district_outright_fsr", "units_per_hectare_max", "Homes a hectare, at most", "int"],
  ["Height", "district_outright_height", "max_height_m", "Height, m", "m"],
  ["Height", "district_outright_height", "max_storeys", "Storeys", "int"],
  ["Height", "district_outright_height", "max_height_m_discretionary", "Height at the Director's discretion, m", "m"],
  ["Height", "district_outright_height", "max_height_m_rental", "Height, rental tenure, m", "m"],
  ["Height", "district_outright_height", "max_storeys_rental", "Storeys, rental tenure", "int"],
  ["Height", "district_outright_height", "max_height_m_social_housing", "Height, social housing, m", "m"],
  ["Height", "district_outright_height", "max_height_m_social_housing_variance", "Height the Director may allow for social housing, m", "m"],
  ["Height", "district_outright_height", "max_height_m_toa", "Height in a transit-oriented area, m", "m"],
  ["Siting", "district_setbacks", "min_front_yard_m", "Front yard, m", "m"],
  ["Siting", "district_setbacks", "min_side_yard_m", "Side yard, m", "m"],
  ["Siting", "district_setbacks", "min_rear_yard_m", "Rear yard, m", "m"],
  ["Siting", "district_setbacks", "max_site_coverage", "Site coverage, at most", "share"],
  ["Siting", "district_setbacks", "max_site_frontage_m", "Site frontage, at most, m", "m"],
];
const SCHEDULE_USES = ["Multiple Dwelling", "Apartment", "Townhouse", "Mixed-Use Residential Building", "Triplex", "Duplex"];

/* A district's schedule as the rule stack holds it: {fsr, height, setbacks, uses} rules in force, or null for each. */
function scheduleOf(d) {
  const of = check => (state.rules || []).find(r => r.check === check && !(r.applies_to_cd1 || []).length && (r.applies_to_districts || []).some(x => x !== "*" && x.toUpperCase() === String(d).toUpperCase())) || null;
  return { district_outright_fsr: of("district_outright_fsr"), district_outright_height: of("district_outright_height"), district_setbacks: of("district_setbacks"), district_outright_use: of("district_outright_use") };
}

function scheduleCell(v, kind) {
  if (v == null || typeof v === "object") return "";
  if (kind === "fsr") return Number(v).toFixed(2);
  if (kind === "share") return `${Math.round(Number(v) * 100)}%`;
  if (kind === "m") return fmtNum(v);
  return h(String(v));
}

function schedulesHtml(R) {
  const inForce = [...new Set([...V.chosen.values()].map(c => c.district).filter(Boolean))];
  const cols = inForce.map(d => ({ d, role: "in force" }));
  if (V.tested && !inForce.some(d => d.toUpperCase() === V.tested.toUpperCase())) cols.push({ d: V.tested, role: "tested" });
  if (!cols.length) return "";
  for (const c of cols) c.s = scheduleOf(c.d);
  const base = cols[0], test = cols.find(c => c.role === "tested");
  const body = [];
  let group = "";
  for (const [g, check, key, label, kind] of SCHEDULE_ROWS) {
    const vals = cols.map(c => (c.s[check] && c.s[check].params ? c.s[check].params[key] : null));
    if (vals.every(v => v == null || typeof v === "object")) continue;
    if (g !== group) { group = g; body.push(`<tr class="pl-cmp-group"><th scope="rowgroup" colspan="${cols.length + 1}">${g}</th></tr>`); }
    body.push(`<tr><th scope="row">${label}</th>${vals.map((v, i) => `<td class="num${test && cols[i] === test && String(v) !== String(vals[0]) ? " pl-diff" : ""}">${scheduleCell(v, kind)}</td>`).join("")}</tr>`);
  }
  // the uses a housing scheme is read under: outright, conditional, or not in the schedule's table
  const useWord = (c, u) => {
    const r = c.s.district_outright_use;
    if (!r) return "";
    const x = (r.params.uses || {})[u];
    return x ? x.approval : "not listed";
  };
  const useRows = SCHEDULE_USES.filter(u => cols.some(c => { const w = useWord(c, u); return w && w !== "not listed"; }));
  if (useRows.length) {
    body.push(`<tr class="pl-cmp-group"><th scope="rowgroup" colspan="${cols.length + 1}">Uses</th></tr>`);
    for (const u of useRows) {
      const ws = cols.map(c => useWord(c, u));
      body.push(`<tr><th scope="row">${h(u)}</th>${ws.map((w, i) => `<td class="num${test && cols[i] === test && w !== ws[0] ? " pl-diff" : ""}">${h(w)}</td>`).join("")}</tr>`);
    }
  }
  // where a figure moves with the site (a table by frontage, sub-areas), the single figure above is not the whole of it
  const varies = cols.filter(c => Object.values(c.s).some(r => r && r.params && (r.params.fsr_table || r.params.by_sub_area || r.params.height_table)));
  const srcOf = c => { const r = c.s.district_outright_fsr || c.s.district_outright_height || c.s.district_setbacks; return r && r.source ? r.source : null; };
  const sources = cols.map(c => {
    const s = srcOf(c);
    if (!s) return `<li><b>${h(c.d)}</b>: no schedule in the rules, so its column is blank and its lots are not assessed.</li>`;
    return `<li><b>${h(c.d)}</b>: ${s.url ? `<a href="${h(s.url)}" target="_blank" rel="noopener">${h(s.title || "the district schedule")}</a>` : h(s.title || "the district schedule")}${s.verified === false ? ` <span class="warn-text">(entered unverified)</span>` : ""}</li>`;
  }).join("");
  return `<h4 class="pl-cmp-h">The schedules, side by side</h4>
    <table class="pl-results pl-cmp">
      <thead><tr><td></td>${cols.map(c => `<th scope="col" class="num">${h(c.d)}<span class="pl-cmp-role">${c.role}</span></th>`).join("")}</tr></thead>
      <tbody>${body.join("")}</tbody>
    </table>
    ${test ? `<p class="pl-fine"><span class="pl-diff-key"></span> where ${h(test.d)} differs from ${h(base.d)}. A blank: that schedule, as the rules hold it, sets no such figure.</p>` : ""}
    ${varies.length ? `<p class="pl-fine">${varies.map(c => h(c.d)).join(" and ")} ${varies.length === 1 ? "sets" : "set"} some figures by frontage, site or sub-area; the schedule has the table.</p>` : ""}
    <ul class="pl-cmp-src">${sources}</ul>`;
}

/* Lot by lot (and an assembly as the one property it is in the test): what the zoning in force gives, what the tested
   district or the planner's envelope gives, and the difference in homes. */
function lotsCompareHtml(R) {
  const tests = !!(V.tested || ownGiven()), toa = !!(R && R.totals && R.totals.toa);
  if (!R || !(R.lots || []).length || !(tests || toa)) return "";
  const words = y => (y && y.assessed ? `${y.storeys ?? "–"} storeys · FSR ${y.fsr != null ? Number(y.fsr).toFixed(2) : "–"}` : "not assessed");
  const homes = y => (y && y.assessed ? y.homes : null);
  // the transit-oriented column: a lot in a tier at its minimum (the engine's toa_min), else the zoning in force
  const toaCell = (y, inTier) => `<td class="num pl-toa-col">${inTier ? (homes(y) ?? "–") : "·"}<span class="pl-cmp-sub">${inTier ? words(y) : "no tier"}</span></td>`;
  const rows = [];
  const groups = new Map((R.assemblies || []).map(a => [a.id, a]));
  const done = new Set();
  for (const l of R.lots) {
    if (l.assembly && tests) {
      if (done.has(l.assembly)) continue;
      done.add(l.assembly);
      const a = groups.get(l.assembly), members = R.lots.filter(x => x.assembly === a.id);
      const zh = members.every(x => x.as_zoned && x.as_zoned.assessed) ? members.reduce((s, x) => s + x.as_zoned.homes, 0) : null;
      const th = members.every(x => homes(x.toa_min) != null) ? members.reduce((s, x) => s + x.toa_min.homes, 0) : null;
      const anyTier = members.some(x => x.toa);
      const sh = homes(a.scenario);
      rows.push(`<tr><th scope="row">${members.map(x => h(x.address || "a lot")).join(" + ")}<span class="pl-cmp-sub">as one site, ${h(fmtNum(Math.round(a.area_m2)))} m², ${h(fmtNum(a.frontage_m))} m across</span></th>
        <td class="num">${zh ?? "–"}<span class="pl-cmp-sub">${members.length} parcels as zoned</span></td>${toa ? `<td class="num pl-toa-col">${anyTier ? (th ?? "–") : "·"}<span class="pl-cmp-sub">${anyTier ? `${members.length} parcels, each at its tier` : "no tier"}</span></td>` : ""}<td class="num"><b>${sh ?? "–"}</b><span class="pl-cmp-sub">${words(a.scenario)}</span></td><td class="num pl-delta">${zh != null && sh != null ? signed(sh - zh) : ""}</td></tr>`);
      continue;
    }
    const z = l.as_zoned, zh = homes(z);
    const last = tests ? l.scenario : l.toa_min, lh = homes(last);
    rows.push(`<tr><th scope="row">${h(l.address || "A lot")}<span class="pl-cmp-sub">${h(l.district || "district not found")} · ${h(fmtNum(Math.round(l.area_m2)))} m²${l.toa ? ` · tier ${h(l.toa.tier)}, ${h(fmtNum(l.toa.distance_m))} m` : ""}</span></th>
      <td class="num">${zh ?? "–"}<span class="pl-cmp-sub">${words(z)}</span></td>${toa && tests ? toaCell(l.toa_min, !!l.toa) : ""}<td class="num${tests ? "" : " pl-toa-col"}"><b>${tests || l.toa ? (lh ?? "–") : "·"}</b><span class="pl-cmp-sub">${tests || l.toa ? words(last) : "no tier"}</span></td><td class="num pl-delta">${zh != null && lh != null && (tests || l.toa) ? signed(lh - zh) : ""}</td></tr>`);
  }
  const heads = [`<th scope="col" class="num">As zoned</th>`];
  if (toa) heads.push(`<th scope="col" class="num pl-toa-col"><abbr title="Transit-oriented area">TOA</abbr> minimum</th>`);
  if (tests) heads.push(`<th scope="col" class="num">${h(ownGiven() ? "Your envelope" : `${V.tested}${mostOn() ? ", most" : ""}`)}</th>`);
  return `<h4 class="pl-cmp-h">Lot by lot, in homes</h4>
    <table class="pl-results pl-cmp pl-cmp-lots">
      <thead><tr><td></td>${heads.join("")}<th scope="col" class="num">Change</th></tr></thead>
      <tbody>${rows.join("")}</tbody>
    </table>`;
}

/* Which chosen lots are one property in the test (they share a lot line), and which stand alone. */
function assemblyHtml(R) {
  const groups = (R && R.assemblies) || [];
  if (!groups.length) return "";
  const alone = (R.lots || []).filter(l => !l.assembly);
  const one = groups.map(a => `${a.addresses.map(x => h(x || "a lot")).join(" + ")} (${h(fmtNum(Math.round(a.area_m2)))} m², sharing ${h(fmtNum(a.shared_m))} m of lot line${a.one_district ? "" : `; zoned ${h([...new Set(a.districts.map(d => d || "not found"))].join(" and "))} today`})`);
  return `<p class="pl-assembly">Read as one site for the new building: ${one.join("; ")}.${alone.length ? ` ${alone.map(l => h(l.address || "A lot")).join(", ")} ${alone.length === 1 ? "touches" : "touch"} none of the others and ${alone.length === 1 ? "is" : "are"} read alone.` : ""} As zoned, each stays a parcel of its own; a consolidation is the City's to approve.</p>`;
}

/* Where the planner's own envelope goes past the schedule it is read against, said in a line: how many lots, and by
   how much at the most. Never a status: it is their figure against a limit, not a finding. */
function overHtml(R) {
  // the lots read alone, and each assembly once (its members' own readings give way to it)
  const reads = [...((R && R.lots) || []).filter(l => !l.assembly), ...((R && R.assemblies) || [])].map(x => x.own).filter(o => o && o.over);
  const lots = reads.filter(o => o.over.height_m || o.over.fsr || o.over.footprint);
  if (!lots.length) return "";
  const hh = lots.filter(o => o.over.height_m), ff = lots.filter(o => o.over.fsr), pp = lots.filter(o => o.over.footprint);
  const on = k => `${k} ${k === 1 ? "property" : "properties"}`;
  const bits = [];
  if (hh.length) bits.push(`taller than ${V.tested ? h(V.tested) : "the zoning in force"} allows on ${on(hh.length)} (${h(hh[0].over.height_m.own)} m against ${h(hh[0].over.height_m.schedule)} m)`);
  if (ff.length) bits.push(`more floor than it allows on ${on(ff.length)} (a floor space ratio of ${h(ff[0].over.fsr.own)} against ${h(ff[0].over.fsr.schedule)})`);
  if (pp.length) bits.push(`a footprint larger than the setbacks leave on ${on(pp.length)} (${h(fmtNum(Math.round(pp[0].over.footprint.own_m2)))} m² against ${h(fmtNum(Math.round(pp[0].over.footprint.yards_m2)))} m², so it is drawn over the yards)`);
  return `<p class="pl-warn">Your envelope is ${bits.join(", and ")}. It shows what that would look like; it is not something the schedule permits.</p>`;
}

/* The bar over the drawing, as the architect's (architect.js chromeHtml): the drawing's switch, and the steps brought
   back when hidden; the address is found in step 1 of the sheet. The caption names what is drawn in the order it
   matters (the UX review of 8 Dec 2026): what is tested first, the context last; the axonometric's compass leads it. */
function chromeHtml() {
  const n = V.chosen.size, axo = V.mode === "axo";
  const key = (cls, words) => `<span class="pl-key"><i class="${cls}"></i>${words}</span>`;
  const keys = [
    V.scheme ? key("k-scheme", "the architect's scheme") : "",
    axo && n ? key("k-env", "envelope as zoned") : "",
    axo && n ? key("k-tested", "envelope tested") : "",
    key("k-chosen", "chosen"),
    n ? key("k-limit", "setback line") : "",
    key("k-building", "stands today (2009 footprints)"),
    key("k-tree", "street trees"),
    V.read && (V.read.sidewalks || []).length ? key("k-sidewalk", "sidewalks") : "",
    key("k-contour", "1 m contours"),
    !axo && V.stations ? key("k-toa", "transit-oriented tiers, 200, 400 and 800 m from a SkyTrain station") : "",
  ].join("");
  const compass = axo && V.read && (V.read.lots || []).length ? `<span class="pl-axo-from">${compassHtml(axoFrom(V.axoAngle || 0))}</span>` : "";
  return `<div class="pl-bar arch-bar">
      ${!V.sheetOpen ? `<button type="button" class="btn btn-small" id="pl-sheet-open">${n ? `Show the steps · ${n} lot${n === 1 ? "" : "s"}` : "Show the steps"}</button>` : ""}
      <div class="seg pl-mode" role="group" aria-label="The drawing"><button type="button" class="segbtn" data-mode="plan" aria-pressed="${V.mode === "plan"}">Plan</button><button type="button" class="segbtn" data-mode="axo" aria-pressed="${axo}">Axonometric</button></div>
    </div>
    <p class="pl-caption" role="status">${compass}<span class="pl-hint">${V.busy ? "Reading…" : h(V.hint)}</span><span class="pl-keys">${keys}</span></p>`;
}

/* The bar, the caption and the sheet are drawn again; the map itself is kept. */
function chrome() {
  const root = $("#planner");
  if (!root) return;
  const keepFocus = document.activeElement && document.activeElement.id;
  const caret = keepFocus === "pl-find" ? document.activeElement.selectionStart : null;
  $("#pl-chrome", root).innerHTML = chromeHtml();
  $("#pl-sheet-slot", root).innerHTML = sheetHtml();
  root.classList.toggle("has-sheet", !!$("#pl-sheet", root));
  root.dataset.mode = V.mode;
  wire(root);
  if (keepFocus) { const el = document.getElementById(keepFocus); if (el) { el.focus({ preventScroll: true }); if (caret != null) try { el.setSelectionRange(caret, caret); } catch (e) { /* not a text field */ } } }
}

function paint() {
  const root = $("#planner");
  if (!root) return;
  // the sheet first (the view is framed on the paper it leaves), then the drawing, then the caption with its compass
  if (V.mode === "axo") { chrome(); const box = $("#pl-axo-box", root); box.innerHTML = axoSvg(); chrome(); wireAxo(box); }
  else { chrome(); paintMap(); if (V.map) setTimeout(() => V.map.invalidateSize(), 0); }
}

function wire(root) {
  const form = $("#pl-find-form", root), find = $("#pl-find", root);
  if (find) find.addEventListener("input", () => { V.find = find.value; });
  if (form) form.addEventListener("submit", e => { e.preventDefault(); findAddress(); });
  $$(".pl-mode .segbtn", root).forEach(b => b.addEventListener("click", () => { V.mode = b.dataset.mode; paint(); }));
  const open = $("#pl-sheet-open", root); if (open) open.addEventListener("click", () => { V.sheetOpen = true; paint(); const s = $("#pl-sheet-close"); if (s) s.focus(); });
  const close = $("#pl-sheet-close", root); if (close) close.addEventListener("click", () => { V.sheetOpen = false; paint(); const s = $("#pl-sheet-open"); if (s) s.focus(); });
  // a step's head opens or folds it; the others stay as they are
  $$(".pl-step-h", root).forEach(b => b.addEventListener("click", () => {
    const n = Number(b.dataset.step);
    V.steps = { ...(V.steps || {}), [n]: b.getAttribute("aria-expanded") !== "true" };
    chrome();
    const again = document.getElementById(`pl-step-${n}`); if (again) again.focus({ preventScroll: true });
  }));
  const tested = $("#pl-tested", root);
  if (tested) tested.addEventListener("change", () => { V.tested = tested.value; retest(R => (inForceTest() ? todaySay(R) : V.tested && R.totals.change ? `${V.tested} on ${R.totals.lots} lot${R.totals.lots === 1 ? "" : "s"}: ${signed(R.totals.change.homes)} homes and ${signed(R.totals.change.people)} people of capacity. Tested, not in force.` : "No district is tested.")); });
  const ten = $("#pl-tenure", root); if (ten) ten.addEventListener("change", () => { V.tenure = ten.value; retest(() => "Read again for that tenure: many schedules allow more for rental or social housing."); });
  // R1-1's forms: each choice reads the chosen lots again in it
  const r11Say = R => {
    const S = R.r11 || {};
    return `R1-1 as ${r11Words(V.r11) || "one building"}: ${fmtNum(R.totals.scenario ? R.totals.scenario.homes : 0)} homes on ${R.totals.lots} lot${R.totals.lots === 1 ? "" : "s"}${R.totals.change ? ` (${signed(R.totals.change.homes)} on the zoning in force)` : ""}${S.fell_back ? `; one building where the form does not fit (${S.fell_back})` : ""}. Tested, not in force.`;
  };
  $$("[data-r11-scheme]", root).forEach(b => b.addEventListener("click", () => {
    if (b.getAttribute("aria-pressed") === "true") return;
    V.r11 = { ...V.r11, scheme: b.dataset.r11Scheme };
    if (V.r11.scheme !== "courtyard") { delete V.r11.courtyard_m; delete V.r11.rear_depth_m; }
    retest(r11Say);
  }));
  $$("[data-r11]", root).forEach(s => s.addEventListener("change", () => {
    const k = s.dataset.r11, v = s.value;
    V.r11 = { ...V.r11 };
    if (v === "") delete V.r11[k]; else V.r11[k] = /^\d+(\.\d+)?$/.test(v) ? Number(v) : v;
    retest(r11Say);
  }));
  $$(".pl-drop", root).forEach(b => b.addEventListener("click", () => { V.chosen.delete(b.dataset.drop); retest(); }));
  // the district at its outright figures, at the most its clauses allow, or the planner's own envelope
  $$("[data-limits]", root).forEach(b => b.addEventListener("click", () => {
    if (b.getAttribute("aria-pressed") === "true" || b.getAttribute("aria-disabled") === "true") return;
    const k = b.dataset.limits;
    if (k === "own") {
      V.ownOpen = true; V.ownPick = true; chrome();
      const f = document.getElementById((V.own && V.own.by) === "storeys" ? "pl-own-n" : "pl-own-h"); if (f) f.focus();
      return;
    }
    V.limits = k; V.own = null; V.ownPick = false;
    retest(R => {
      const c = R.totals.change;
      return k === "most" ? `${V.tested} at the most its clauses allow${c ? `: ${signed(c.homes)} homes of capacity` : ""}. The Director of Planning's to allow, not a right; tested, not in force.`
        : inForceTest() ? todaySay(R) : `${V.tested} at its outright figures${c ? `: ${signed(c.homes)} homes of capacity` : ""}. Tested, not in force.`;
    });
  }));
  const ownBox = $("#pl-own", root); if (ownBox) ownBox.addEventListener("toggle", () => { V.ownOpen = ownBox.open; });
  // the own envelope: whole, it is read; emptied, the schedule's is read again; half typed, nothing is asked yet
  const ownSay = R => (ownGiven() && R.totals.change ? `Your envelope, ${ownWords(ownGiven())}: ${signed(R.totals.change.homes)} homes of capacity on ${R.totals.lots} lot${R.totals.lots === 1 ? "" : "s"}. Your own figures, not a schedule's.` : "Back to the schedule's envelope.");
  const ownAsked = () => JSON.stringify(ownGiven());
  const setOwn = () => {
    const val = id => { const v = Number(($(id, root) || {}).value); return v > 0 ? v : null; };
    const was = ownAsked();
    const by = (V.own && V.own.by) || "height";
    V.own = { ...(V.own || {}), by, f2f: val("#pl-own-f"), cover_pct: val("#pl-own-c") };
    if (by === "height") V.own.height_m = val("#pl-own-h"); else V.own.storeys = val("#pl-own-n") && Math.round(val("#pl-own-n"));
    if (ownAsked() !== was) retest(ownSay); else chrome();
  };
  for (const id of ["#pl-own-h", "#pl-own-n", "#pl-own-f", "#pl-own-c"]) { const el = $(id, root); if (el) el.addEventListener("change", setOwn); }
  $$("[data-own-by]", root).forEach(b => b.addEventListener("click", () => {
    if (b.getAttribute("aria-pressed") === "true") return;
    const was = ownAsked();
    V.own = { ...(V.own || {}), by: b.dataset.ownBy };
    // the figure the planner had is carried over: a height becomes the storeys it holds, storeys the height they make
    const f2f = V.own.f2f > 0 ? V.own.f2f : F2F_DEFAULT;
    if (V.own.by === "storeys" && V.own.height_m && !V.own.storeys) V.own.storeys = Math.max(1, Math.floor(V.own.height_m / f2f + 1e-9));
    if (V.own.by === "height" && V.own.storeys && !V.own.height_m) V.own.height_m = Math.round(V.own.storeys * f2f * 10) / 10;
    if (ownAsked() !== was) retest(ownSay); else chrome();
    const f = document.getElementById(V.own.by === "height" ? "pl-own-h" : "pl-own-n"); if (f) f.focus();
  }));
  const ownClear = $("#pl-own-clear", root); if (ownClear) ownClear.addEventListener("click", () => { V.own = null; V.ownPick = false; retest(() => "Back to the schedule's envelope."); });
  const notes = $(".pl-notes", root); if (notes) notes.addEventListener("toggle", () => { V.notesOpen = notes.open; });
  // the kept scenarios: keep what is tested, put one back on the drawing, let one go, write the comparison out
  const keepForm = $("#pl-keep-form", root), keepName = $("#pl-keep-name", root);
  if (keepName) keepName.addEventListener("input", () => { V.keepName = keepName.value; });
  if (keepForm) keepForm.addEventListener("submit", e => { e.preventDefault(); keepScenario(); });
  $$(".pl-kept-open", root).forEach(b => b.addEventListener("click", () => openScenario(b.dataset.open)));
  $$(".pl-kept-drop", root).forEach(b => b.addEventListener("click", () => {
    const left = drop(b.dataset.unkeep);
    if (V.openId === b.dataset.unkeep) V.openId = "";
    setStatus("That scenario is no longer kept.", "info");
    paint();
  }));
  const report = $("#pl-report", root);
  if (report) report.addEventListener("click", () => { const list = kept(); downloadReport(list, todayISO()); setStatus(`The comparison of ${list.length} kept scenario${list.length === 1 ? "" : "s"} was written to your downloads, as a Markdown file.`, "ok"); });
  // a link: to a kept scenario, or to what is chosen and tested now; and the view on one printed page
  $$(".pl-kept-link", root).forEach(b => b.addEventListener("click", () => {
    const s = kept().find(x => x.id === b.dataset.link);
    if (s) shareLink(scenarioLink(s), `"${s.name}"`);
  }));
  const linkBtn = $("#pl-link-btn", root);
  if (linkBtn) linkBtn.addEventListener("click", () => {
    const lots = [...V.chosen.entries()].map(([id, c]) => ({ id, centre: c.centre }));
    shareLink(scenarioLink({ lots, tested: V.tested, tenure: V.tenure, own: ownGiven(), r11: V.r11, limits: V.limits, name: V.keepName.trim() }), `these ${lots.length === 1 ? "lot" : `${lots.length} lots`}${V.tested || ownGiven() ? " and this test" : ""}`);
  });
  const linkOut = $("#pl-link-out", root); if (linkOut) linkOut.addEventListener("focus", () => linkOut.select());
  const printBtn = $("#pl-print-btn", root); if (printBtn) printBtn.addEventListener("click", printView);
  // a scheme from an architect: a file, one from the inbox, or taken off the map
  const sBox = $("details#pl-scheme", root); if (sBox) sBox.addEventListener("toggle", () => { V.schemeBox = sBox.open; });
  const sFile = $("#pl-scheme-file", root), sOpen = $("#pl-scheme-open", root);
  if (sOpen && sFile) sOpen.addEventListener("click", () => { sFile.value = ""; sFile.click(); });
  if (sFile) sFile.addEventListener("change", async () => {
    const f = sFile.files && sFile.files[0];
    if (!f) return;
    let pkg = null;
    try { pkg = JSON.parse(await f.text()); } catch (e) { toast(`${f.name} is not a scheme from First Read.`, true); return; }
    openScheme(pkg, "file");
  });
  $$("[data-scheme-run]", root).forEach(b => b.addEventListener("click", () => openFromInbox({ run_id: b.dataset.schemeRun })));
  const sDrop = $("#pl-scheme-drop", root);
  if (sDrop) sDrop.addEventListener("click", () => {
    const was = V.scheme && V.scheme.label;
    V.scheme = null; V.schemeWant = false;
    retest(() => `${was || "The scheme"} is off the map; the lots it stood on stay chosen.`);
  });

}
// ---- the view on one printed page (5 Dec 2026, the wish list's piece 4: "a one-page printable sheet"; the planner's
// walk-through, F3: "nothing can be shown at a meeting"). The axonometric as it stands, the table, the lots and three
// lines on what the figures are, laid on a landscape page; the browser's own print, so "Save as PDF" makes the file.

function printHtml() {
  const R = V.result, A = V.read;
  const n = V.chosen.size, own = ownGiven();
  const first = String(([...V.chosen.values()][0] || {}).address || "a lot").split(",")[0];
  const where = n > 1 ? `${first} and ${n - 1} more lot${n === 2 ? "" : "s"}` : first;
  const title = !n ? "The lots in view, as zoned" : own ? `Your envelope on ${where}` : V.tested ? `${V.tested}${mostOn() ? " at the most it allows," : ""} tested on ${where}` : R && R.totals && R.totals.toa ? `${where}: as zoned and at the transit-oriented minimum` : `${where}, as zoned`;
  const asOf = (R || A || {}).as_of || todayISO();
  // the drawing as it is on screen where the planner has zoomed or moved it; else framed on the lots chosen and their
  // street, or all of it, cut to the part the lots fill
  let fig = "";
  if (A && (A.lots || []).length) {
    axoInner();       // sets the drawing's frame (V.axoGeom), which the chosen lots are found in
    const frame = V.axoView || printFrame() || [0, 130, AXO_W, AXO_H - 170];
    // the words on the drawing are sized for the page: a printed figure is about half the screen's width, so they are
    // drawn twice the size the frame would give them on screen (the envelopes' labels through the view's scale)
    const s = frame[2] / AXO_W, ts = s * PRINT_TEXT;
    const kept = V.axoView;
    V.axoView = [frame[0], frame[1], frame[2] * PRINT_TEXT, frame[3] * PRINT_TEXT];
    const inner = axoInner();
    V.axoView = kept;
    const view = frame.map(v => v.toFixed(1)).join(" ");
    const sized = `<style>#pl-print .ax-street-n{font-size:${(9 * ts).toFixed(2)}px;stroke-width:${(2.5 * ts).toFixed(2)}px}#pl-print .ax-contour-n{font-size:${(8 * ts).toFixed(2)}px}#pl-print .ax-yard-n{font-size:${(8 * ts).toFixed(2)}px;stroke-width:${(2.5 * ts).toFixed(2)}px}#pl-print .ax-street{stroke-width:${(5 * s).toFixed(2)}px}#pl-print .ax-street.lane{stroke-width:${(2.5 * s).toFixed(2)}px}</style>`;
    const key = (cls, words) => `<span class="pp-key"><span class="pp-k ${cls}"></span>${words}</span>`;
    fig = `<figure class="pp-fig">${sized}<svg viewBox="${view}" preserveAspectRatio="xMidYMid meet" role="img" aria-label="The lots from the ${h(axoFrom(V.axoAngle || 0))} and above">${inner}</svg>
      <figcaption>Seen from the ${h(axoFrom(V.axoAngle || 0))} and above, on the City's 1 m contours. ${key("pp-k-b", "standing today (2009 footprints)")} ${key("pp-k-z", "envelope as zoned")}${n && (V.tested || own) ? ` ${key("pp-k-t", "envelope tested")}` : ""}. Schematic: each lot's outline shrunk to its plate, at the height allowed.</figcaption></figure>`;
  } else fig = `<p class="pp-none">The drawing is not in hand: zoom the map in until the lots are drawn, then print again.</p>`;
  const lotsRows = n ? [...V.chosen.entries()].slice(0, 14).map(([id, c]) => { const rl = ((R && R.lots) || []).find(l => l.id === id); return `<li>${h(c.address || "A lot")} <span>${h(c.district || "district not found")} · ${h(fmtNum(Math.round(c.area_m2)))} m²${rl && rl.toa ? ` · TOA tier ${h(rl.toa.tier)}` : ""}</span></li>`; }).join("") + (n > 14 ? `<li><span>and ${n - 14} more</span></li>` : "") : "";
  const table = R ? resultsTable(R) : "";
  const zoned = !table && A && A.totals ? `<p class="pp-line">In view: ${h(fmtNum(A.totals.lots))} lots, ${h(fmtNum(A.totals.as_zoned.homes))} homes of capacity as zoned, a floor space ratio of ${A.totals.as_zoned.fsr != null ? Number(A.totals.as_zoned.fsr).toFixed(2) : "–"} over the lots.</p>` : "";
  const per = (R || A || {}).persons_per_home;
  const toaLine = R && R.toa && R.toa.read && R.totals.toa
    ? "Transit-oriented tiers are read from each lot's distance to the nearest SkyTrain station, to confirm on the City's TOA map; the minimum is a floor the City may not refuse, not a rezoning. Bus exchanges are not read."
    : "Transit-oriented minimums: none of these lots is within 800 m of a SkyTrain station, or the stations were not read; bus exchanges are not read.";
  const link = n ? scenarioLink({ lots: [...V.chosen.entries()].map(([id, c]) => ({ id, centre: c.centre })), tested: V.tested, tenure: V.tenure, own, r11: V.r11, limits: V.limits, name: V.keepName.trim() }) : "";
  return `<article class="pp" aria-label="The planner's view, for printing">
      <header class="pp-head"><p class="pp-kicker">First Read · for a city planner · ${h(todayISO())}</p><h1>${h(title)}</h1>
        <p class="pp-sub">Read for ${h(tenureWords())} · rules as of ${h(asOf)}${n && V.tested && !own ? ` · ${h(inForceTest() ? `${V.tested} is the zoning in force here` : `${V.tested} is tested, not in force`)}` : ""}</p></header>
      <div class="pp-body">${fig}
        <div class="pp-side">${table || zoned}${R ? toaNote(R) : ""}${lotsRows ? `<h2>The lot${n === 1 ? "" : "s"}</h2><ul class="pp-lots">${lotsRows}</ul>` : ""}</div>
      </div>
      <footer class="pp-foot">
        <ol>
          <li>Rules as of ${h(asOf)}. Capacity under the written rules, not a forecast: no lot is assumed to redevelop${V.tested ? `, and ${h(V.tested)} is not a rezoning anyone has supported` : ""}.</li>
          <li>People are homes times ${h(per || 2.1)}, the City's average household size as recalled from the 2021 Census, to confirm.</li>
          <li>${h(toaLine)}</li>
        </ol>
        <p>Lots, zoning, 2009 building footprints, streets, 1 m contours, public trees and SkyTrain stations: City of Vancouver Open Data.${link ? ` To open these lots and this test again, read under that day's rules: <span class="pp-link">${h(link)}</span>` : ""}</p>
      </footer>
    </article>`;
}

/* The print's view box round the chosen lots: their outlines at the ground and at the tallest envelope over them, with
   room for the block about them, widened to the figure's shape. Null with no lot chosen in the area drawn. */
const PRINT_FIG = [AXO_W, AXO_H - 170], PRINT_TEXT = 2;
function printFrame() {
  const G = V.axoGeom, R = V.read;
  if (!G || !R) return null;
  const res = new Map(((V.result || {}).lots || []).map(l => [l.id, l]));
  const lots = R.lots.filter(l => V.chosen.has(l.id));
  if (!lots.length) return null;
  const t = (V.axoAngle || 0) * Math.PI / 180, ct = Math.cos(t), st = Math.sin(t);
  const pr = (x, y, z) => { const a = x * ct - y * st, b = x * st + y * ct; return [G.ox + ((a - b) * G.c - G.x0) * G.k, G.oy + (-(a + b) * G.sn - z * G.zf - G.y0) * G.k]; };
  const xs = [], ys = [];
  for (const l of lots) {
    const r = res.get(l.id) || {};
    const top = (l.ground_m || 0) + Math.max(12, (l.envelope_as_zoned || {}).height_m || 0, (r.envelope_scenario || {}).height_m || 0, ...(l.buildings_m || []).map(b => b.height_m || 0));
    for (const [x, y] of l.ring_m) for (const z of [l.ground_m || 0, top]) { const p = pr(x, y, z); xs.push(p[0]); ys.push(p[1]); }
  }
  let x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
  const pad = Math.max(70 * G.k, 0.45 * Math.max(x1 - x0, y1 - y0));
  x0 -= pad; x1 += pad; y0 -= pad; y1 += pad;
  // the figure's own shape: the narrower side is widened about the middle
  const want = PRINT_FIG[0] / PRINT_FIG[1];
  let w = x1 - x0, hgt = y1 - y0;
  if (w / hgt < want) { const nw = hgt * want; x0 -= (nw - w) / 2; w = nw; } else { const nh = w / want; y0 -= (nh - hgt) / 2; hgt = nh; }
  return [x0, y0, w, hgt];
}

function buildPrint() {
  let el = document.getElementById("pl-print");
  if (!el) { el = document.createElement("div"); el.id = "pl-print"; el.className = "pl-print"; document.body.appendChild(el); }
  el.innerHTML = printHtml();
  document.body.classList.add("pl-printing");
}
function clearPrint() {
  const el = document.getElementById("pl-print");
  if (el) el.remove();
  document.body.classList.remove("pl-printing");
}
function printView() {
  buildPrint();
  setStatus("The print dialog shows the view on one landscape page; choose Save as PDF there to keep it as a file.", "info");
  window.print();
}
// Ctrl+P on the planner's drawing prints the same page, not the app around it
window.addEventListener("beforeprint", () => { if (isPlanner() && $("#planner") && (V.read || V.result) && !document.getElementById("pl-print")) buildPrint(); });
window.addEventListener("afterprint", clearPrint);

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
    // a scenario a link brought opens on its lots: the first read there chooses them (loadView)
    if (V.link) { start = { lat: V.link.lat, lon: V.link.lon, zoom: 18 }; V.busy = true; }
    else if (V.schemeStart) { start = { ...V.schemeStart, zoom: 18 }; V.schemeStart = null; V.busy = true; }      // a scheme opened before the map stood
    V.map = L.map(box, { zoomControl: true, attributionControl: true, minZoom: 11, maxZoom: 19, zoomSnap: 0.5 }).setView([start.lat, start.lon], start.zoom || HOME.zoom);
    const L = window.L;
    V.map.zoomControl.setPosition("bottomright");
    L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", { maxZoom: 19, attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors · lots, zoning and buildings: City of Vancouver Open Data' }).addTo(V.map);
    V.layers = L.layerGroup().addTo(V.map);
    V.map.on("moveend", () => { clearTimeout(V.timer); V.timer = setTimeout(loadView, 350); });
    setTimeout(() => { V.map.invalidateSize(); loadView(); }, 60);
    if (!V.scheme) setStatus(V.link ? "Opening the scenario the link names: reading its lots…" : "Drag and zoom the map. Press a lot, or find an address, to choose it; then test a rezoning on what you chose.", "info");
    if (V.goto && !V.link && !V.scheme) goTo();
    // the schemes architects sent to this machine, for the sheet's inbox (the issue chip polls the same list)
    if (!STATIC) api("/api/issues").then(list => { state.issues = list; chrome(); }).catch(() => { /* no inbox without the local server */ });
  } else paint();
}

/* The addresses of the lots chosen on the map, in the order chosen: what another role takes over as its site (roles.js). */
export const chosenAddresses = () => [...V.chosen.values()].map(c => c.address).filter(Boolean);

/* Takes the memo pane for the planner; called when the role is taken and when the page has finished opening. */
export function openPlanner() {
  if (!isPlanner() || state.run) return false;
  mount();
  return true;
}
