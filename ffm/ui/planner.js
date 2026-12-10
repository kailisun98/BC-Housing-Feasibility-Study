/* The city planner's home (1 Dec 2026, redesigned the same day after Kai's flow: "home page should be plan view or
   axon view with current buildings and their current massings... search for site/sites or select a site from the map
   and test rezonings for a different district. A results panel should pop up").

   The drawing is the page. A map of Vancouver that drags and zooms fills everything under the bars: zoomed out it
   shows the zoning districts, zoomed in the lots and the buildings standing on them. The same lots turn into an
   axonometric on white paper, the buildings as massing. A lot is chosen by pressing it or by finding its address; each
   find adds a lot. The first lot chosen brings a sheet in over the drawing's right edge: the lots chosen, the district
   to test on them, and what changes in homes, people, floor and density. The drawing stays live beside it.

   The engine reads every lot (ffm/area.py): this page fetches, draws, asks and prints. Nothing here is a forecast. */

import { $, $$, fmtNum, h, marked, PRINT_FONT, setStatus, toast, todayISO } from "./core/util.js";
import { state, STATIC } from "./core/state.js";
import { api, postJSON } from "./core/api.js";
import { loadLeaflet, testableDistricts } from "./route-stage.js";
import { syncRunButton } from "./runs.js";
import { sunShadows, tok } from "./figures/common.js";
import { policyParts, policyRead } from "./planner-policy.js";
import { homesHtml, homesOf, homesPrint } from "./planner-homes.js";
import { NOTE_MAX, OWN, isOwn, ownComments, OUTCOMES, answered, takeServerResponses, readBefore, readBeforeOf, keepScheme, keptScheme, letterText, outcomeWord, recordReading, responsesOf, responsesParam, revisionHtml, setResponse, takeResponsesParam } from "./planner-responses.js";
import { KEPT_MAX, defaultName, downloadComparison, downloadReport, downloadView, drop, keep, kept, keptHtml, ownWords, r11Clean, r11Words, readLink, sameScenario, scenarioLink, signed, snapshot } from "./planner-scenarios.js";

const VIEW_KEY = "ffm.planner.view";
const HOME = { lat: 49.2536, lon: -123.0837, zoom: 18 };     // the demo case's block, 998 E 19th Ave
const LOTS_ZOOM = 17, DISTRICTS_ZOOM = 14;
const TENURES = [["other", "homes to own or sell"], ["secured_market_rental", "secured market rental"], ["social_housing", "social housing by a non-profit"]];
/* The district washes are the stylesheet's (--c-district-1 to 7 on .planner): the drawing's colours are never written here. */
const districtTone = i => { const el = document.getElementById("planner"); return (el && getComputedStyle(el).getPropertyValue(`--c-district-${(i % 7) + 1}`).trim()) || tok("--c-half-building", "#e2e2df"); };

/* The district families, in the words of their schedules (8 Dec 2026, the planner's walk: "the district list is a flat
   list of 52 codes with no names or grouping"; "the map has no zoning on it"). A family names what its schedules are
   for, read from the schedules the rules hold (R3 to R5's tables say low-, mid- and high-rise apartment); a code no
   family knows stands as itself. */
const DISTRICT_FAMILIES = [
  [/^R1-/, "R1", "Residential Inclusive"],
  [/^R3-/, "R3", "low-rise apartment"],
  [/^R4-/, "R4", "mid-rise apartment"],
  [/^R5-/, "R5", "high-rise apartment"],
  [/^RR-/, "RR", "Rental Residential"],
  [/^RS-/, "RS", "One-Family Dwelling"],
  [/^RT-/, "RT", "Two-Family Dwelling"],
  [/^RM-/, "RM", "Multiple Dwelling"],
  [/^FM-/, "FM", "Multiple Dwelling"],
  [/^C-/, "C", "Commercial"],
  [/^(M|I|IC|MC)-/, "M", "Industrial"],
  [/^HA-/, "HA", "Historic Area"],
  [/^CD-1/, "CD-1", "Comprehensive Development"],
  [/^DEOD/, "DEOD", "Downtown-Eastside/Oppenheimer"],
];
const familyOf = d => { const f = DISTRICT_FAMILIES.find(([re]) => re.test(String(d || ""))); return f ? { key: f[1], words: f[2] } : { key: String(d || "not found"), words: "" }; };
const districtWords = d => { const f = familyOf(d); return f.words ? `${d} · ${f.words}` : String(d || "district not found"); };

/* What is on screen: the map, the records fetched for the view, the engine's reading of them, and what is chosen. */
const V = {
  map: null, layers: null, mode: "plan", busy: false, hint: "", seq: 0, timer: 0,
  shadows: (() => { try { return localStorage.getItem("ffm.planner.shadows") === "1"; } catch (e) { return false; } })(),
  axoWhole: false,              // the axonometric shows it all (the fit button offers the frame again)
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
  front: "",                    // the street the planner chose as a corner site's front (frontHtml); "" the scheme's or the tool's
  draw: null,                   // a block or a corridor being drawn on the map: {kind: "area" | "corridor", pts: [[lat, lon]], width_m}
  area: null,                   // the block or corridor the lots were chosen by (chooseArea), until a lot is added or taken off
  lotByLot: false,              // lots chosen by an area are read one by one, never merged into one site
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
      label: `${made.revision || "A scheme"} · ${shortAddress(site.address || site.id || "the site")}`,
      lot_lonlat: g.lot_lonlat || null, site_area_m2: lot.area_m2 || null, frontage_m: lot.frontage_m || null, depth_m: lot.depth_m || null,
      homes: homes || null, tenure: (pkg.option || {}).tenure || null, frame: g.frame || null,
      masses: g.masses.map(m => ({ footprint_lonlat: m.footprint_lonlat, base_z: m.base_z || 0, height_m: m.height_m, storeys: m.storeys, gfa_m2: m.gfa_m2, tiers: m.tiers || undefined })),
      // what the sheet says of it, not sent to the engine
      from: { by: made.by || null, role: made.role || "architect", on: made.on || null, revision: made.revision || null, note: made.note || null },
      address: site.address || null, zoning: pkg.zoning || null, option_name: (pkg.option || {}).name || null,
      route: (pkg.option || {}).rezoning_path || null,
      // the district the scheme asks for, read against whatever the planner tests (area._scheme_read `asked`)
      asked_district: pkg.zoning && pkg.zoning.basis === "tested" && pkg.zoning.district ? pkg.zoning.district : null,
      // the street the architect fronted the site on: the front every reading of these lots takes, unless the planner
      // chooses another (area._scheme_read, V.front)
      front_street: (site.front_face && site.front_face.street) || site.front_street || null,
      // what the architect's own run left open (package.open_items): the planner's to resolve where the City is asked
      // its homes as the package gives them (planner-homes.js): the mix asked and drawn, below-market, parking
      homes_brief: homesOf(pkg),
      open_items: (pkg.open_items || []).filter(i => i && i.rule_id).map(i => ({ rule_id: i.rule_id, title: i.title || i.rule_id, status: i.status || "uncertain", action: i.action || "", contact: i.contact || "" })),
    },
  };
}
const schemeAsked = () => {
  if (!V.scheme) return null;
  const { from, address, zoning, option_name, route, open_items, homes_brief, ...asked } = V.scheme;
  return asked;
};

/* "703 Heatley Ave and 709 Heatley Ave and 721 Heatley Ave" → "703–721 Heatley Ave": an assembly's addresses on one
   street as a range, else the first and how many more (9 Dec 2026, Kai: the title ran across the sheet). */
function shortAddress(text) {
  const parts = String(text || "").split(/\s+and\s+|,\s*(?=\d)/).map(s => s.split(",")[0].trim()).filter(Boolean);
  if (parts.length < 2) return parts[0] || "";
  const m = parts.map(p => /^(\d+)\s+(.+)$/.exec(p));
  if (m.every(x => x && x[2].toLowerCase() === m[0][2].toLowerCase())) {
    const ns = m.map(x => Number(x[1])).sort((a, b) => a - b);
    return `${ns[0]}–${ns[ns.length - 1]} ${m[0][2]}`;
  }
  return `${parts[0]} and ${parts.length - 1} more`;
}
const schemeMid = S => {
  const ring = (S.lot_lonlat && S.lot_lonlat.length >= 3) ? S.lot_lonlat : S.masses[0].footprint_lonlat;
  return [ring.reduce((s, p) => s + p[0], 0) / ring.length, ring.reduce((s, p) => s + p[1], 0) / ring.length];
};

/* Stands a scheme on the map: the map goes to it and, once the lots there are read, those under it are chosen. */
function openScheme(pkg, how = "file") {
  const got = schemeOf(pkg);
  if (got.problem) { setStatus(got.problem, "error"); toast(got.problem, true); return false; }
  V.front = "";
  return standScheme(got.scheme, how);
}
/* The scheme kept from the last visit (planner-responses.js keepScheme), stood again with the front chosen then. */
function restoreScheme() {
  const k = !V.scheme && !V.link ? keptScheme() : null;
  if (!k) return false;
  V.front = k.front || "";
  return standScheme(k.scheme, "kept");
}
function standScheme(scheme, how) {
  V.scheme = scheme; V.schemeWant = true; V.sheetOpen = true; V.openId = ""; V.stepsOpen = false; V.revPick = ""; V.schemeStep = undefined;
  keepScheme(V.scheme, V.front);
  // the district the architect tested is read beside the zoning in force from the start (9 Dec 2026, Kai: the sheet read
  // a rezoning scheme against RT-3 only, until a district was chosen in step 2). The scheme is always read against its
  // own district (area._scheme_read `asked`); the planner's test is set to it too, so the test's envelope is the same
  // district, and an earlier test on other lots (the planner's second walk: RM-4 on Union St) does not carry over
  const theirs = V.scheme.asked_district && testableDistricts().includes(V.scheme.asked_district) ? V.scheme.asked_district : "";
  if (theirs && !ownGiven()) V.tested = theirs;
  // and the test reads for the scheme's own tenure, as the scheme itself is read (area._scheme_read)
  if (V.scheme.tenure && TENURES.some(x => x[0] === V.scheme.tenure)) V.tenure = V.scheme.tenure;
  const [lon, lat] = schemeMid(V.scheme);
  const f = V.scheme.from, who = f.by ? `${f.by} (the ${f.role})` : `the ${f.role}`;
  setStatus(`Standing ${V.scheme.label}, sent by ${who}${how === "inbox" ? " to your inbox" : how === "kept" ? ", kept from your last visit" : ""}, on the map: reading the lots there${theirs ? ` under the zoning in force and under ${theirs}, the district the architect tested` : ""}…`, "info");
  if (!V.map) { V.schemeStart = { lat, lon }; if (isPlanner() && how !== "kept") mount(); return true; }
  V.busy = true; chrome();
  const moved = V.map.getZoom() < LOTS_ZOOM || V.map.getCenter().distanceTo([lat, lon]) > 5;
  if (moved) V.map.setView([lat, lon], Math.max(18, V.map.getZoom()));
  else loadView();
  return true;
}

/* What a link carries of the scheme on the map: its run in the inbox (a file has none), the front and the responses. */
const schemeLinkBits = () => (V.scheme ? { scheme: V.scheme.run_id || null, front: V.front || "", resp: V.scheme.run_id ? responsesParam(V.scheme) : "" } : { front: V.front || "" });

/* A response kept on this machine's server too, where the scheme came from its inbox (server.save_response); on the web
   build, or for a scheme opened from a file, the browser is the only record. A failure is said once, not retried. */
async function pushResponse(id) {
  const S = V.scheme;
  if (!S || !S.run_id || STATIC) return;
  const r = responsesOf(S)[id] || { outcome: "", note: "" };
  let by = ""; try { by = localStorage.getItem("ffm.issue.name") || ""; } catch (e) { by = ""; }
  try { await postJSON(`/api/runs/${S.run_id}/responses`, { id, outcome: r.outcome || "", note: r.note || "", by }); }
  catch (e) { if (!V.pushWarned) { V.pushWarned = true; toast(`Kept in this browser only: the server did not keep it (${e.message}).`, true); } }
}

/* A scheme from the inbox on this machine (server.send_scheme), by its run. */
async function openFromInbox(issue) {
  try {
    if (openScheme(await api(`/api/runs/${issue.run_id}/scheme`), "inbox") && V.scheme) {
      // the run it came from, so a link can open it again on this machine; and a link's responses, where it brought some
      V.scheme.run_id = issue.run_id;
      if (issue.resp) takeResponsesParam(V.scheme, issue.resp);
      // the responses kept with the scheme on this machine, by whoever answered them here
      try { const got = takeServerResponses(V.scheme, await api(`/api/runs/${issue.run_id}/responses`)); if (got) setStatus(`${got} response${got === 1 ? "" : "s"} to ${V.scheme.label} kept on this machine ${got === 1 ? "was" : "were"} put back.`, "ok"); } catch (e) { /* none kept, or an older server */ }
      if (issue.front) V.front = issue.front;
      keepScheme(V.scheme, V.front);
    }
  }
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
  // the streets go too (9 Dec 2026): without them every lot's front was the end of its box the engine met first, a
  // corner had no flanking street for its exterior side yard, and the planner had no fronts to choose from
  V.result = await postJSON("/api/area/read", { data: { center, radius_m: null, parcels, zoning: [...V.zoning.values()], buildings: [...V.buildings.values()], stations: V.stationRecords,
    streets: (V.data && V.data.streets) || [] },
    as_of: ($("#as-of") || {}).value || todayISO(), tested: V.tested || null, tenure: V.tenure, own: ownGiven(), limits: V.limits,
    // chosen lots that adjoin are one property for the new development (area._assemblies); a block or a corridor is
    // read lot by lot, the capacity of each parcel as it stands, never one site the size of the block
    assemble: !V.lotByLot,
    r11: r11Asked(),       // R1-1 tested: the form the architect's tool would draw, as chosen in the sheet
    scheme: schemeAsked(),     // an architect's scheme stood on these lots, read against the zoning
    front: frontNow() || null });     // the street a corner site's front is on, for every reading of these lots (frontHtml)
}

/* The policies a planner weighs beside the schedule, read once a scheme stands on its lots (planner-policy.js). */
const schemeKeyOf = S => `${S.label}|${S.from.on || ""}`;
async function readPolicy() {
  const S = V.scheme, SR = V.result && V.result.scheme, R = V.read;
  if (!S || !SR || !R || !V.data || !V.data.center) return;
  const key = schemeKeyOf(S);
  if (V.policy && V.policy.key === key && (V.policy.busy || V.policy.data)) return;
  V.policy = { key, busy: true, data: null }; chrome();
  let data = null;
  try {
    data = await policyRead({ c0: V.data.center, lots: R.lots.filter(l => SR.lots.includes(l.id)), masses: SR.masses, streets: (V.result && V.result.streets) || [], stations: V.stations || [] });
  } catch (e) { data = { heritage: null, parks: null, srp: null, problems: [String(e.message || e)] }; }
  if (!V.scheme || schemeKeyOf(V.scheme) !== key) return;
  V.policy = { key, busy: false, data }; chrome();
}

/* The chosen lots moved out from under the sheet (9 Dec 2026, the planner's second walk: "at 800 px the sheet covers the
   chosen lots"): beside the sheet where it is docked on the left, above it where it lies over the foot of the map; the
   map pans only where the lots' middles are covered. */
function revealChosen() {
  const box = $("#pl-map"), sheet = $("#pl-sheet");
  if (!V.map || !box || !sheet || V.mode === "axo" || !V.chosen.size) return;
  const M = box.getBoundingClientRect(), S = sheet.getBoundingClientRect();
  if (!S.width || !S.height) return;
  const pts = [...V.chosen.values()].map(c => c.centre).filter(c => Array.isArray(c)).map(c => V.map.latLngToContainerPoint([c[1], c[0]]));
  if (!pts.length) return;
  const xs = pts.map(p => p.x), ys = pts.map(p => p.y);
  const cx = (Math.min(...xs) + Math.max(...xs)) / 2, cy = (Math.min(...ys) + Math.max(...ys)) / 2;
  let x0 = 0, x1 = M.width, y0 = 0, y1 = M.height;
  if (M.width > 760) x0 = S.right - M.left + 12; else y1 = S.top - M.top - 12;
  if (x1 - x0 < 80 || y1 - y0 < 80) return;
  const inside = Math.min(...xs) >= x0 && Math.max(...xs) <= x1 && Math.min(...ys) >= y0 && Math.max(...ys) <= y1;
  if (!inside) V.map.panBy([cx - (x0 + x1) / 2, cy - (y0 + y1) / 2], { animate: false });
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
        if (n) { setTimeout(revealChosen, 60); readPolicy(); }
      }
      // a scenario a link brought: the lots it names are chosen from those just read, and its test read on them
      let linked = "";
      if (V.link && V.read && V.link.area) {
        // a block or a corridor the link draws: its lots are gathered and read once this read has finished
        const want = V.link;
        V.link = null;
        setTimeout(() => chooseArea(want.area, { said: want.name ? `"${want.name}"` : "The block or corridor the link draws" }), 0);
      } else if (V.link && V.read) {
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
  const s = snapshot({ name: V.keepName, chosen, tested: V.tested, tenure: V.tenure, tenureWords: (TENURES.find(x => x[0] === V.tenure) || [0, ""])[1], own: ownGiven(), r11: V.r11, limits: V.limits, R, today: todayISO(), area: V.area, lotByLot: V.lotByLot });
  // the same lots under the same test are kept once (the planner's walk: "the same scenario can be kept twice")
  const twin = kept().find(x => sameScenario(x, s));
  if (twin) {
    V.openId = twin.id;
    setStatus(`That is already kept, as "${twin.name}": the same lots under the same test. Change the test or the lots to keep another.`, "info");
    chrome();
    return;
  }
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
  V.tested = s.tested || ""; V.tenure = s.tenure || "other"; V.r11 = { ...(s.r11 || {}) }; V.limits = s.limits === "most" ? "most" : "outright";
  V.own = ownOfGiven(s.own); V.ownOpen = !!s.own;
  if (s.area) {
    // a block or a corridor: drawn again and its lots gathered again, as they stand in the City's records today
    V.openId = s.id; V.sheetOpen = true;
    chooseArea(s.area, { said: `"${s.name}"`, keepId: s.id });
    return;
  }
  V.area = null; V.lotByLot = !!s.lot_by_lot;
  V.chosen = new Map(s.lots.map(l => [l.id, { parcel: l.parcel, address: l.address, district: l.district, area_m2: l.area_m2, centre: l.centre }]));
  V.openId = s.id; V.sheetOpen = true; V.result = null; V.reopen = true; V.busy = true;
  const c = s.lots[0].centre, here = V.map.getCenter();
  const moved = V.map.getZoom() < LOTS_ZOOM || here.distanceTo([c[1], c[0]]) > 5;
  chrome();
  if (moved) V.map.setView([c[1], c[0]], Math.max(18, V.map.getZoom()));
  else loadView();
  setStatus(`"${s.name}" is back on the drawing, read again under the rules as of ${($("#as-of") || {}).value || todayISO()}.`, "ok");
}

function toggleLot(lot) {
  if (V.draw) return;           // a press while drawing a block or a corridor is a point of it (the map's click)
  V.openId = "";
  if (V.area) V.area = null;    // the lots are no longer exactly the area drawn: they stay chosen, still read one by one
  if (V.chosen.has(lot.id)) V.chosen.delete(lot.id);
  else {
    const parcel = ((V.data && V.data.parcels) || [])[lot.index];
    if (!parcel) { toast("That lot's record is not in hand; move the map a little and press it again.", true); return; }
    V.chosen.set(lot.id, { parcel, address: lot.address, district: lot.district, area_m2: lot.area_m2, centre: lot.centre_lonlat });
    V.sheetOpen = true;
  }
  if (!V.chosen.size) V.lotByLot = false;
  retest(R => (inForceTest() ? todaySay(R) : V.tested && R.totals.change ? `${V.tested} on ${R.totals.lots} lot${R.totals.lots === 1 ? "" : "s"}: ${signed(R.totals.change.homes)} homes of capacity. Tested, not in force.` : `${R.totals.lots} lot${R.totals.lots === 1 ? "" : "s"} chosen. Choose a district to test on ${R.totals.lots === 1 ? "it" : "them"}.`));
}

/* The geocoder answered with the street, not the number typed (9 Dec 2026, the planner's second walk: "620 Union St"
   chose no lot, the point having landed on the street): said, and no lot is chosen; the map still goes there. */
function streetOnly(q, g) {
  const num = (/^\s*(\d+)\b/.exec(q) || [])[1];
  const shown = String((g && g.display) || "");
  if (!num || new RegExp(`^\\s*${num}\\b`).test(shown) || /^\d/.test(shown.split(",")[0] || "") ) return "";
  return `No building numbered ${num} was found on that street: the map is on the street itself, so no lot was chosen. Press the lot on the map, or try the number on the City's records.`;
}

async function findAddress() {
  const q = V.find.trim();
  if (q.length < 4) { V.findError = "Type a number and a street."; chrome(); return; }
  V.findError = ""; V.busy = true; chrome();
  try {
    const g = await api(`/api/geocode?q=${encodeURIComponent(q)}`);
    V.map.setView([g.lat, g.lon], Math.max(18, V.map.getZoom()));
    const miss = streetOnly(q, g);
    if (miss) { V.findError = miss; return; }
    V.pending = [g.lon, g.lat];          // once the lots there are in, the one under this point is chosen
    V.find = "";
    setStatus(`Found ${String(g.display || q).split(",")[0]}. Its lot is chosen once the lots there are drawn; find another to add it.`, "ok");
  } catch (e) {
    V.findError = `Not found: ${String(e.message || "no answer").replace(/[.\s]*$/, ".")}`;
  } finally { V.busy = false; chrome(); }
}

/* An address a link brought (the home page's field, ?address=; 5 Dec 2026, the planner's walk-through): the map is
   taken there once it stands, and its lot is chosen once the lots there are drawn (8 Dec 2026, the planner's walk: "the
   planner must type the address a second time"); a press takes it off again. */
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
    V.pending = [g.lon, g.lat];          // chosen once the lots there are drawn (paintMap)
    V.sheetOpen = true;
    const moved = V.map.getZoom() < LOTS_ZOOM || V.map.getCenter().distanceTo([g.lat, g.lon]) > 5;
    if (moved) V.map.setView([g.lat, g.lon], Math.max(18, V.map.getZoom())); else loadView();
    setStatus(`The map is on ${String(g.display || q).split(",")[0]}: its lot is chosen once the lots there are drawn. Press lots round it to add them, or press it to take it off.`, "ok");
  } catch (e) {
    V.find = q;
    V.findError = `Not found: ${String(e.message || "no answer").replace(/[.\s]*$/, ".")}`;
  } finally { V.busy = false; chrome(); }
}

/* ---- a block or a corridor (8 Dec 2026, the planner's walk: "draw or pick a whole block or corridor and test a
   district or envelope across it: homes, people and floor area added, net of what stands. Today it is lot by lot within
   200 m of the centre"). The planner presses the map at a block's corners, or along a street with a width either side;
   the City's records are read in circles of 200 m that cover it (the reach one read of the area has), every parcel whose
   middle falls inside is chosen, and they are read lot by lot (V.lotByLot): each parcel's capacity as it stands, never
   one site the size of the block. The area travels with a kept scenario and a link, and is gathered again on opening. */
const AREA_STEP_M = 260;            // circles of 200 m on a 260 m grid cover their cells (half the diagonal is 184 m)
const AREA_READS_MAX = 16;          // about a kilometre square, or a corridor of two
const AREA_LOTS_MAX = 300;          // the engine reads at most 320 parcels at once (area.MAX_LOTS)
const CORRIDOR_WIDTH_M = 40;        // either side of the line: the lots fronting a street and the next ones back
const metresAt = lat0 => { const k = Math.cos(lat0 * Math.PI / 180) * 111320; return { x: lon => lon * k, y: lat => lat * 111320, lon: x => x / k, lat: y => y / 111320 }; };
const segDist = (p, a, b) => { const dx = b[0] - a[0], dy = b[1] - a[1], L = dx * dx + dy * dy; const t = L ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / L)) : 0; return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy); };

/* The area in metres round its own middle: the outline (a block) or the line and its half-width (a corridor), a test of
   whether a point [lon, lat] is in it, and the points the circles to read stand on. */
function areaShape(area) {
  const pts = area.pts || [];
  const lat0 = pts.reduce((s, p) => s + p[0], 0) / pts.length, lon0 = pts.reduce((s, p) => s + p[1], 0) / pts.length;
  const M = metresAt(lat0), to = (lat, lon) => [M.x(lon - lon0), M.y(lat - lat0)];
  const xy = pts.map(p => to(p[0], p[1]));
  const half = area.kind === "corridor" ? Math.max(5, Math.min(150, Number(area.width_m) || CORRIDOR_WIDTH_M)) : 0;
  const lineDist = q => Math.min(...xy.slice(1).map((b, i) => segDist(q, xy[i], b)));
  const inside = q => (area.kind === "corridor" ? lineDist(q) <= half : inRing(q, xy) || false);
  const has = ([lon, lat]) => inside(to(lat, lon));
  const xs = xy.map(p => p[0]), ys = xy.map(p => p[1]);
  const box = [Math.min(...xs) - half, Math.min(...ys) - half, Math.max(...xs) + half, Math.max(...ys) + half];
  const reach = AREA_STEP_M * Math.SQRT1_2 + 1;
  const near = q => (area.kind === "corridor" ? lineDist(q) <= half + reach : inRing(q, xy) || Math.min(...xy.map((b, i) => segDist(q, xy[(i + xy.length - 1) % xy.length], b))) <= reach);
  const centres = [];
  for (let x = box[0] + AREA_STEP_M / 2; x < box[2] + AREA_STEP_M / 2; x += AREA_STEP_M) {
    for (let y = box[1] + AREA_STEP_M / 2; y < box[3] + AREA_STEP_M / 2; y += AREA_STEP_M) {
      const q = [Math.min(x, box[2]), Math.min(y, box[3])];
      if (near(q)) centres.push({ lat: lat0 + M.lat(q[1]), lon: lon0 + M.lon(q[0]) });
    }
  }
  return { has, centres, centre: { lat: lat0, lon: lon0 }, half, across_m: Math.round(Math.max(box[2] - box[0], box[3] - box[1])) };
}
const parcelMid = p => { const g = (p.geom && p.geom.geometry) || {}; const ring = (g.type === "MultiPolygon" ? (g.coordinates[0] || [])[0] : (g.coordinates || [])[0]) || []; return ring.length ? [ring.reduce((s, q) => s + q[0], 0) / ring.length, ring.reduce((s, q) => s + q[1], 0) / ring.length] : null; };
const areaWords = a => (a.kind === "corridor" ? `a corridor ${fmtNum(Math.round(Number(a.width_m) || CORRIDOR_WIDTH_M))} m either side of the line drawn` : "the block drawn");

/* Gathers the lots of a block or a corridor and reads them under the test set (`said` names it in the status line;
   `keepId`, a kept scenario being put back). */
async function chooseArea(area, { said = "", keepId = "" } = {}) {
  if (!area || !(area.pts || []).length || (area.kind === "corridor" ? area.pts.length < 2 : area.pts.length < 3)) return;
  const S = areaShape(area);
  if (S.centres.length > AREA_READS_MAX) {
    setStatus(`That ${area.kind === "corridor" ? "corridor" : "area"} is about ${fmtNum(S.across_m)} m across: too large to read at once. Draw up to about a kilometre across, or test it in parts.`, "error");
    V.draw = null; chrome(); paintMap();
    return;
  }
  V.draw = null; V.busy = true; V.sheetOpen = true; V.openId = keepId;
  const seq = (V.areaSeq = (V.areaSeq || 0) + 1);
  setStatus(`Reading the City's records over ${areaWords(area)}: ${S.centres.length} read${S.centres.length === 1 ? "" : "s"} of 200 m…`, "busy");
  chrome(); paintMap();
  try {
    const parcels = new Map();
    let done = 0;
    const one = async c => {
      const data = await withTimeout(api(`/api/area?lat=${c.lat}&lon=${c.lon}&radius=200`), 60000);
      for (const zr of data.zoning || []) V.zoning.set(keyOf(zr), zr);
      for (const br of data.buildings || []) V.buildings.set(keyOf(br), br);
      if (!V.stationRecords) setStations(data.stations);
      for (const p of data.parcels || []) { const id = String(p.site_id || ""); if (id && !parcels.has(id)) parcels.set(id, p); }
      done += 1;
      if (seq === V.areaSeq) setStatus(`Reading the City's records over ${areaWords(area)}: ${done} of ${S.centres.length}…`, "busy");
    };
    for (let i = 0; i < S.centres.length; i += 3) await Promise.all(S.centres.slice(i, i + 3).map(one));
    if (seq !== V.areaSeq) return;
    const inside = [...parcels.values()].filter(p => { const m = parcelMid(p); return m && S.has(m); });
    if (!inside.length) { V.busy = false; setStatus(`No parcel has its middle inside ${areaWords(area)}. Draw it again round the lots.`, "error"); paint(); return; }
    const left = Math.max(0, inside.length - AREA_LOTS_MAX);
    V.chosen = new Map(inside.slice(0, AREA_LOTS_MAX).map(p => [String(p.site_id), { parcel: p, address: null, district: null, area_m2: null, centre: parcelMid(p) }]));
    V.area = { kind: area.kind, pts: area.pts.map(p => [+p[0].toFixed(6), +p[1].toFixed(6)]), ...(area.kind === "corridor" ? { width_m: S.half } : {}) };
    V.lotByLot = true;
    await readSelection();
    if (seq !== V.areaSeq) return;
    // what the engine read of each lot: its address, district, area and middle, for the list, the map and a kept record
    for (const l of (V.result && V.result.lots) || []) {
      const c = V.chosen.get(l.id);
      if (c) Object.assign(c, { address: l.address, district: l.district, area_m2: l.area_m2, centre: l.centre_lonlat });
    }
    const t = V.result && V.result.totals;
    setStatus(`${said ? `${said}: ` : ""}${fmtNum(V.chosen.size)} lots in ${areaWords(area)}, ${fmtNum(Math.round((t && t.lot_area_m2) || 0))} m², read lot by lot${left ? `; ${left} more past ${AREA_LOTS_MAX} were left out: draw a smaller area` : ""}.${V.tested || ownGiven() ? "" : " Choose a district in step 2 to test it across them."}`, left ? "info" : "ok");
  } catch (e) {
    if (seq === V.areaSeq) setStatus(`The ${area.kind === "corridor" ? "corridor" : "block"} could not be read: ${String(e.message || "no answer").replace(/[.\s]*$/, ".")}`, "error");
  } finally {
    if (seq === V.areaSeq) { V.busy = false; paint(); }
  }
}

/* Drawing on the map: the planner presses its corners, or points along a street; Finish reads it. */
function startDraw(kind) {
  if (!V.map) return;
  V.draw = { kind, pts: [], width_m: (V.draw && V.draw.width_m) || CORRIDOR_WIDTH_M };
  if (V.mode !== "plan") V.mode = "plan";
  setStatus(kind === "corridor" ? "Press the map along the street, point by point; then Finish. The lots within the width either side are chosen." : "Press the map at each corner of the block; then Finish. The lots whose middle falls inside are chosen.", "info");
  paint();
}
function finishDraw() {
  const d = V.draw;
  if (!d) return;
  if (d.pts.length < (d.kind === "corridor" ? 2 : 3)) { setStatus(d.kind === "corridor" ? "Press at least two points along the street." : "Press at least three corners.", "error"); return; }
  chooseArea({ kind: d.kind, pts: d.pts, width_m: d.width_m });
}

/* A scenario a link brought (?lots=…&at=…, planner-scenarios.js scenarioLink; 5 Dec 2026, the wish list's piece 4): its
   test is set, the map is taken to its lots, and once the lots there are read (loadView) the ones it names are chosen
   and read again under today's rules. Returns whether the link named a scenario. */
export function plannerOpenLink(q) {
  const want = readLink(q);
  if (!want) return false;
  V.link = want;
  V.tested = want.tested; V.tenure = want.tenure; V.own = want.own; V.ownOpen = !!want.own; V.keepName = want.name; V.r11 = { ...(want.r11 || {}) }; V.limits = want.limits || "outright";
  V.chosen = new Map(); V.result = null; V.openId = ""; V.area = null; V.lotByLot = !!want.lotByLot;
  if (want.front) V.front = want.front;
  // a link that names a scheme from the inbox on this machine opens it, with the responses the link carries
  if (want.scheme) openFromInbox({ run_id: want.scheme, resp: want.resp, front: want.front });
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
    const rd = SR.readings.find(r => r.asked) || SR.readings[SR.readings.length - 1], anchor = R.lots.find(l => SR.lots.includes(l.id));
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

/* A district's code written on the map at a point [lon, lat]: a label, never in the way of a press. */
const labelPoint = ring => (ring && ring.length ? [ring.reduce((s, p) => s + p[0], 0) / ring.length, ring.reduce((s, p) => s + p[1], 0) / ring.length] : null);
function zoneLabel(L, at, d) {
  L.marker([at[1], at[0]], { icon: L.divIcon({ className: "pl-zone-n", html: `<span>${h(d)}</span>`, iconSize: null }), interactive: false, keyboard: false }).addTo(V.layers);
}

/* The districts in view, each with its wash on the map, for the key in the caption. */
function zonesInView() {
  const names = V.read ? [...new Set(V.read.lots.map(l => l.district || "not found"))].sort()
    : V.districts ? [...new Set(V.districts.map(d => d.district || "not found"))].sort() : [];
  return names.filter(d => d !== "not found").map(d => ({ d, tone: districtTone(names.indexOf(d)) }));
}

function paintMap() {
  const L = window.L, map = V.map;
  if (!L || !map) return;
  V.layers.clearLayers();
  const ink = tok("--c-drawink", "#1f2933"), blue = tok("--c-envelope-line", "#2a6fb8"), wash = tok("--c-envelope", "#3c8cdc");
  const P = proposedOn();
  if (V.districts) {
    const names = [...new Set(V.districts.map(d => d.district || "not found"))].sort();
    for (const d of V.districts) {
      const fill = districtTone(Math.max(0, names.indexOf(d.district || "not found")));
      L.polygon(d.rings.map(r => r.map(p => [p[1], p[0]])), { color: ink, weight: 0.8, fillColor: fill, fillOpacity: 0.5, className: "pl-district" })
        .bindTooltip(`${h(districtWords(d.district))}${d.cd1 ? ` (${h(d.cd1)})` : ""}`, { sticky: true }).addTo(V.layers);
    }
    // each district named on the map where its outline is wide enough on screen to hold the name (the planner's walk:
    // "the map has no zoning on it"), the largest first, at most forty
    const named = V.districts.map(d => {
      const ps = d.rings.flat();
      const lats = ps.map(p => p[1]), lons = ps.map(p => p[0]);
      const a = map.latLngToContainerPoint([Math.min(...lats), Math.min(...lons)]), b = map.latLngToContainerPoint([Math.max(...lats), Math.max(...lons)]);
      return { d, w: Math.abs(b.x - a.x), hgt: Math.abs(b.y - a.y), mid: labelPoint(d.rings[0]) };
    }).filter(x => x.w > 64 && x.hgt > 22 && x.mid).sort((a, b) => b.w * b.hgt - a.w * a.hgt).slice(0, 40);
    for (const x of named) zoneLabel(L, x.mid, x.d.district);
  }
  if (V.read) {
    for (const l of V.read.lots) {
      const on = V.chosen.has(l.id);
      const z = l.as_zoned;
      const poly = L.polygon(l.ring_lonlat.map(p => [p[1], p[0]]), { color: on ? blue : ink, weight: on ? 2.4 : 0.7, fillColor: on ? wash : districtFill(l.district), fillOpacity: on ? 0.32 : 0.42, className: `pl-lot${on ? " chosen" : ""}` });
      poly.bindTooltip(`${h(l.address || "A lot")} · ${h(l.district || "district not found")} · ${fmtNum(l.area_m2)} m²<br>${z.assessed ? `as zoned: ${z.homes} homes, ${z.storeys} storeys, FSR ${z.fsr}` : "as zoned: not assessed (the rules hold no schedule for it)"}${l.toa ? `<br>transit-oriented tier ${h(l.toa.tier)}: ${fmtNum(l.toa.distance_m)} m from ${h(l.toa.station)}${l.toa_min && l.toa_min.toa ? `; ${l.toa_min.homes} homes at the tier's minimum` : ""}` : ""}${l.existing.buildings ? `<br>stands today: about ${fmtNum(l.existing.floor_m2_rough)} m² of floor` : ""}`, { sticky: true });
      poly.on("click", () => toggleLot(l));
      poly.addTo(V.layers);
      // what stands today on a lot with a building proposed is left out, so the proposal reads alone
      if (!P.lots.has(l.id)) for (const b of l.buildings_m || []) {
        const tall = b.height_m || 0;
        L.polygon(b.ring_lonlat.map(p => [p[1], p[0]]), { stroke: false, fillColor: ink, fillOpacity: tall >= 12 ? 0.62 : tall >= 6 ? 0.46 : 0.32, interactive: false, className: "pl-building" }).addTo(V.layers);
      }
    }
    // no contour lines on the plan (9 Dec 2026, Kai: "remove the grading lines for topo, i dont think it is adding
    // anything"); the contours still set the height each lot stands at in the axonometric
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
    // each yard's depth written in it (9 Dec 2026, Kai: the dimensions belong to a clean plan, not the axonometric), on a
    // few lots and close enough in to read; the marks are in the area's metres, placed from the ring's first corner
    const yardsSaid = V.chosen.size <= LABELS_EACH_MAX && map.getZoom() >= 17;
    for (const y of chosenYards()) {
      L.polygon(y.ring_lonlat.map(p => [p[1], p[0]]), { color: red, weight: 1.4, dashArray: "5 4", fill: false, interactive: false, className: "pl-yards" }).addTo(V.layers);
      const r0 = (y.ring || [])[0], g0 = (y.ring_lonlat || [])[0];
      if (!yardsSaid || !r0 || !g0) continue;
      const M = metresAt(g0[1]);
      for (const k of ["front", "side", "rear", "exterior_side"]) {
        const m = (y.marks || {})[k], v = y[`${k}_m`];
        if (!m || !(v > 0)) continue;
        const at = [g0[1] + M.lat(m[1] - r0[1]), g0[0] + M.lon(m[0] - r0[0])];
        const word = k === "exterior_side" ? "exterior side yard" : k === "front" && y.front_street ? `front yard, on ${y.front_street}` : `${k} yard`;
        L.marker(at, { icon: L.divIcon({ className: `pl-yard-n${k === "front" ? " is-front" : ""}`, html: `<span title="${h(word)}">${h(fmtNum(v))} m${k === "front" ? `<i> front</i>` : ""}</span>`, iconSize: null }), interactive: false, keyboard: false }).addTo(V.layers);
      }
    }
    // each district in view named once, on the lot nearest the middle of its lots there
    const by = new Map();
    for (const l of V.read.lots) { const k = l.district || "not found"; if (!by.has(k)) by.set(k, []); by.get(k).push(l); }
    for (const [d, ls] of by) {
      if (d === "not found") continue;
      const mx = ls.reduce((s, l) => s + l.centre_lonlat[0], 0) / ls.length, my = ls.reduce((s, l) => s + l.centre_lonlat[1], 0) / ls.length;
      // on a lot clear of the chosen ones where the district has one (not chosen, and its middle 25 m from any chosen
      // lot's), so the name never covers a chosen lot's yard depths (9 Dec 2026)
      const picked = ls.filter(l => V.chosen.has(l.id)).map(l => l.centre_lonlat), M = metresAt(my);
      const clear = l => picked.every(c => Math.hypot(M.x(l.centre_lonlat[0] - c[0]), M.y(l.centre_lonlat[1] - c[1])) > 25);
      const far = ls.filter(l => !V.chosen.has(l.id) && clear(l)), free = ls.filter(l => !V.chosen.has(l.id));
      const pool = far.length ? far : free.length ? free : ls;
      const at = pool.reduce((a, l) => (Math.hypot(l.centre_lonlat[0] - mx, l.centre_lonlat[1] - my) < Math.hypot(a.centre_lonlat[0] - mx, a.centre_lonlat[1] - my) ? l : a), pool[0]);
      zoneLabel(L, at.centre_lonlat, d);
    }
  }
  // the lots chosen beyond what the view has read (a block or a corridor, or lots chosen before the map moved): drawn
  // from the engine's own reading of them, pressed to take one off
  const shown = new Set(((V.read && V.read.lots) || []).map(l => l.id));
  for (const l of ((V.result && V.result.lots) || [])) {
    if (!V.chosen.has(l.id) || shown.has(l.id) || !l.ring_lonlat) continue;
    L.polygon(l.ring_lonlat.map(p => [p[1], p[0]]), { color: blue, weight: 1.6, fillColor: wash, fillOpacity: 0.32, className: "pl-lot chosen" })
      .bindTooltip(`${h(l.address || "A lot")} · ${h(districtWords(l.district))} · ${fmtNum(l.area_m2)} m²`, { sticky: true })
      .on("click", () => toggleLot(l)).addTo(V.layers);
  }
  // the block or corridor drawn, and the one being drawn
  for (const a of [V.area, V.draw].filter(Boolean)) {
    const ll = a.pts.map(p => [p[0], p[1]]);
    if (!ll.length) continue;
    const drawing = a === V.draw, cls = `pl-area${drawing ? " drawing" : ""}`;
    if (a.kind === "corridor") {
      if (ll.length > 1) L.polyline(ll, { color: blue, weight: 2, dashArray: drawing ? "6 5" : null, interactive: false, className: cls }).addTo(V.layers);
      // the width either side, as a band of rectangles along the line
      const M = metresAt(ll[0][0]), w = Number(a.width_m) || CORRIDOR_WIDTH_M;
      for (let i = 1; i < ll.length; i++) {
        const [y0, x0] = [M.y(ll[i - 1][0]), M.x(ll[i - 1][1])], [y1, x1] = [M.y(ll[i][0]), M.x(ll[i][1])];
        const len = Math.hypot(x1 - x0, y1 - y0) || 1, nx = -(y1 - y0) / len * w, ny = (x1 - x0) / len * w;
        const c = (x, y) => [M.lat(y), M.lon(x)];
        L.polygon([c(x0 + nx, y0 + ny), c(x1 + nx, y1 + ny), c(x1 - nx, y1 - ny), c(x0 - nx, y0 - ny)], { stroke: false, fillColor: blue, fillOpacity: 0.08, interactive: false, className: cls }).addTo(V.layers);
      }
    } else if (ll.length > 2) L.polygon(ll, { color: blue, weight: 2, dashArray: drawing ? "6 5" : "2 4", fillColor: blue, fillOpacity: drawing ? 0.06 : 0.02, interactive: false, className: cls }).addTo(V.layers);
    else if (ll.length === 2) L.polyline(ll, { color: blue, weight: 2, dashArray: "6 5", interactive: false, className: cls }).addTo(V.layers);
    if (drawing) for (const p of ll) L.circleMarker(p, { radius: 4, color: blue, weight: 2, fillColor: tok("--c-paper", "#fff"), fillOpacity: 1, interactive: false, className: "pl-area-pt" }).addTo(V.layers);
  }
  // the equinox shadows of what is proposed, under it (Kai: the shadows' toggle), each hour a wash of its own
  if (V.shadows && P.parts.length) {
    const res0 = P.parts[0].res;
    for (const s of proposedShadows(P)) for (const ring of s.rings) {
      L.polygon(llOf(res0, ring), { stroke: false, fillColor: ink, fillOpacity: 0.13, className: "pl-shadow" })
        .bindTooltip(`Shadow at ${h(s.label)} at the equinox, ${fmtNum(Math.round(s.len))} m long: a first reading on flat ground, not the City's shadow study`, { sticky: true }).addTo(V.layers);
    }
  }
  // a tested district's (or the planner's own) envelope on each chosen lot, where no scheme stands: the building the
  // rezoning would allow, in plan as in the axonometric
  if (P.kind === "test") {
    for (const p of P.parts) {
      L.polygon(llOf(p.res, p.ring), { color: blue, weight: 1.8, fillColor: wash, fillOpacity: 0.5, className: "pl-test-mass" })
        .bindTooltip(`${h(p.words || V.tested || "The test")} · ${h(fmtNum(p.height_m))} m`, { sticky: true }).addTo(V.layers);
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
      if (hit && !V.chosen.has(hit.id)) setTimeout(() => { toggleLot(hit); setTimeout(revealChosen, 60); }, 0);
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

/* What is proposed on the chosen lots (9 Dec 2026, Kai: "on a rezoning, we cannot see the proposed building in plan …
   you should also hide the existing building"): the scheme's masses where one stands, else each tested envelope (an
   assembly's once), in V.result's metres, each part with the result lot that places it (`res`); `lots` are the lots
   they stand on, whose buildings standing today are left out of both drawings. */
function proposedOn() {
  const res = V.result, none = { parts: [], lots: new Set(), kind: "" };
  if (!res || !V.read) return none;
  const byRes = new Map((res.lots || []).map(l => [l.id, l]));
  const SR = V.scheme && res.scheme;
  if (SR) {
    const anchor = SR.lots.map(id => byRes.get(id)).find(Boolean);
    if (!anchor) return none;
    const parts = [];
    for (const m of SR.masses) for (const tr of (m.tiers && m.tiers.length ? m.tiers : [m])) parts.push({ ring: tr.ring, base_z: tr.base_z || 0, height_m: tr.height_m || 0, res: anchor });
    return { parts, lots: new Set(SR.lots), kind: "scheme" };
  }
  if (!(V.tested || ownGiven())) return none;
  const groups = new Map((res.assemblies || []).map(a => [a.id, a]));
  const parts = [], lots = new Set(), seen = new Set();
  const add = (e, r, words) => { for (const b of (e.buildings && e.buildings.length ? e.buildings : [e])) parts.push({ ring: b.ring, base_z: 0, height_m: b.height_m || e.height_m || 0, res: r, words }); };
  for (const id of V.chosen.keys()) {
    const r = byRes.get(id);
    if (!r) continue;
    if (r.assembly) {
      const a = groups.get(r.assembly);
      if (!a || !a.envelope_scenario) continue;
      for (const x of a.lots || []) lots.add(x);
      if (seen.has(a.id)) continue;
      seen.add(a.id);
      add(a.envelope_scenario, r, `${a.own ? "Your envelope" : V.tested} on ${(a.lots || []).length} lots as one`);
      continue;
    }
    const y = r.own || r.tested;
    if (!(y && y.assessed && r.envelope_scenario)) continue;
    lots.add(id);
    add(r.envelope_scenario, r, `${r.own ? "Your envelope" : V.tested}${y.homes != null ? ` · ${y.homes} homes` : ""}`);
  }
  return { parts, lots, kind: parts.length ? "test" : "" };
}
/* A ring in V.result's metres as [lat, lon] for the map, placed from the result lot's first corner. */
const llOf = (res, ring) => {
  const r0 = res.ring_m[0], g0 = res.ring_lonlat[0], M = metresAt(g0[1]);
  return ring.map(([x, y]) => [g0[1] + M.lat(y - r0[1]), g0[0] + M.lon(x - r0[0])]);
};
/* The equinox shadows of what is proposed, at 10 am, noon and 2 pm (figures/common.js sunShadows, as the architect's
   FIG 01 draws them): on flat ground, a first reading, not the City's shadow study. */
function proposedShadows(P) {
  const parts = P.parts.map(p => ({ ring: p.ring, top: p.base_z + p.height_m })).filter(p => p.ring && p.ring.length >= 3 && p.top > 0);
  if (!parts.length) return [];
  const g0 = (P.parts[0].res.ring_lonlat || [])[0];
  return sunShadows(parts, 90, g0 ? g0[1] : 49.26);
}
const SHADOWS_KEY = "ffm.planner.shadows";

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

  // the ground: no contour lines (9 Dec 2026, Kai: "remove the grading lines for topo"); each lot still stands at the
  // height of the contour nearest its centre
  const ground = "";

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
    // what stands today on a lot with a building proposed is left out (9 Dec 2026, Kai: "hide the existing building")
    if (showsTest(l) || schemeLots.has(l.id)) continue;
    const ghost = false;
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
  // with a scheme on the map the envelope is the limit it is read against, drawn as an outline it stands inside, not a
  // second solid beside it (9 Dec 2026, Kai: "two purple boxes and a blue box … very confusing"); its words are the sheet's
  const limitOnly = !!SR;
  const envelope = (e, base, dx, dy) => limitOnly
    ? (e.buildings && e.buildings.length ? e.buildings.map(b => cage(b.ring.map(p => [p[0] + dx, p[1] + dy]), base, b.height_m, "ax-env limit")).join("")
      : cage(e.ring.map(p => [p[0] + dx, p[1] + dy]), base, e.height_m, "ax-env limit"))
    : (e.buildings && e.buildings.length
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
    // under a scheme read against a tested district, that district's outline is the one limit drawn (the zoning in
    // force is in the sheet); with none tested, the zoning in force is the limit
    if (on && l.envelope_as_zoned && !(limitOnly && (V.tested || ownGiven()))) zoned += cage(l.envelope_as_zoned.ring, gz(l), l.envelope_as_zoned.height_m, "ax-env zoned");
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
      if (!limitOnly) label(ring, base, a.envelope_scenario, h(said), said.length);
      continue;
    }
    const [dx, dy] = shiftOf(l, r);
    const e = { ...r.envelope_scenario, ring: r.envelope_scenario.ring.map(p => [p[0] + dx, p[1] + dy]) };
    const y = r.own || r.tested;
    test += envelope(r.envelope_scenario, gz(l), dx, dy);
    const said = `${r.own ? "Your envelope" : `${V.tested}${y.most ? " at most" : ""}`}${formWord(y)} · ${fmtNum(e.height_m)} m · ${y.homes} homes`;
    if (!limitOnly) label(e.ring, gz(l), e, h(said), said.length);
  }
  // a block or a corridor (8 Dec 2026): past a few envelopes, one label for each kind of envelope, on the one nearest the
  // viewer, counting the lots it stands for; a label on each of fifteen lots buried the drawing
  if (labels.length > LABELS_EACH_MAX) {
    const kinds = new Map();
    for (const L of labels) { const k = kinds.get(L.words); if (!k) kinds.set(L.words, { ...L, n: 1 }); else { k.n += 1; if (L.y > k.y) Object.assign(k, { x: L.x, y: L.y }); } }
    labels.length = 0;
    for (const k of kinds.values()) {
      const tail = k.n > 1 ? ` · on ${k.n} lots` : "";
      labels.push({ x: k.x, y: k.y, words: `${k.words}${tail}`, w: k.w + tail.length * LABEL_CHAR_W });
    }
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
    // no label on the scheme (9 Dec 2026, Kai: "you can hide this text above the massing"): the sheet beside the drawing
    // names it, its height and its storeys, and the key names its tone
  }
  V.axoLabels = labels;
  V.axoFocus = fx.length ? [Math.min(...fx), Math.min(...fy), Math.max(...fx), Math.max(...fy)] : null;
  // the chosen lots' lines and their setbacks, over the buildings and under the envelopes (P1): the lot as a blue line,
  // the setback as the architect's red dash a little over the ground, each yard's depth at its middle
  // the yards' depths are written over everything but the labels, so a tested envelope never hides them
  let chosen = "", yardNums = "";
  for (const l of order) if (V.chosen.has(l.id)) chosen += poly(l.ring_m.map(p => pr(p[0], p[1], gz(l))), "ax-lot-line");
  // the yards' depths are the plan's (9 Dec 2026, Kai: "dimensions can be hidden in this view and shown in a clean plan
  // view"; paintMap writes them there); the axonometric keeps the setback lines only
  for (const y of chosenYards()) {
    const [dx, dy] = shiftOf(y.lot, y.res), base = gz(y.lot) + 0.05;
    chosen += poly(y.ring.map(p => pr(p[0] + dx, p[1] + dy, base)), "ax-setback");
  }
  // the equinox shadows of what is proposed, on the ground of the lot it stands on
  let shade = "";
  if (V.shadows) {
    const P = proposedOn();
    if (P.parts.length) {
      const res0 = P.parts[0].res, lot0 = byId.get(res0.id);
      const [dx, dy] = lot0 ? shiftOf(lot0, res0) : [0, 0], base = (lot0 ? gz(lot0) : 0) + 0.03;
      for (const s of proposedShadows(P)) for (const ring of s.rings) shade += poly(ring.map(p => pr(p[0] + dx, p[1] + dy, base)), "ax-shadow");
    }
  }
  const labelsG = `<g class="ax-labels">${placeLabels(labels, labelScale())}</g>`;
  // which way north points on screen, for the compass beside the drawing (it stays put while the drawing pans)
  const n0 = pr(0, 0, 0), n1 = pr(0, 12, 0);
  V.axoNorthDeg = Math.atan2(n1[1] - n0[1], n1[0] - n0[0]) * 180 / Math.PI;
  // from the ground up, and what matters last (the UX review of 8 Dec 2026): the street names over the buildings, the
  // chosen lots over those, the tested envelopes, the as-zoned cage over them so the difference always shows, the labels
  return `${ground}${lots}${streets}${mass}${streetNames}<g class="ax-shadows">${shade}</g><g class="ax-chosen">${chosen}</g>${limitOnly ? "" : test}${scheme}${limitOnly ? test : ""}${zoned}<g class="ax-yards">${yardNums}</g>${labelsG}`;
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
const LABELS_EACH_MAX = 6;                                   // more envelopes than this are labelled by kind (axoInner)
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
  // three times the lots' width, but a tall building is framed with room over it, not three times its height (the
  // planner's walk: a 15-storey scheme opened "zoomed far out… small in the middle")
  const w = Math.min(W * 1.6, Math.max(W / 3.2, 3 * fw, 1.6 * fh * W / H)), hgt = w * H / W;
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

/* One button, two views (9 Dec 2026, Kai: "the text for frame and all can be replaced by one icon which does both"):
   framed on the chosen lots it offers the whole drawing, and seeing it all it offers the frame again. */
const FIT_ICON = {
  frame: `<svg viewBox="0 0 16 16" width="15" height="15" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><path d="M2 5.5V2h3.5M10.5 2H14v3.5M14 10.5V14h-3.5M5.5 14H2v-3.5"/><rect x="5.5" y="5.5" width="5" height="5" rx=".5"/></svg>`,
  all: `<svg viewBox="0 0 16 16" width="15" height="15" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M6 2H2v4M10 2h4v4M14 10v4h-4M2 10v4h4M2 2l4.5 4.5M14 2l-4.5 4.5M14 14l-4.5-4.5M2 14l4.5-4.5"/></svg>`,
};
const fitWant = () => (V.axoFocus && V.axoWhole ? "frame" : "all");
const fitWords = k => (k === "frame" ? `Frame the ${V.scheme ? "scheme" : "chosen lots"}` : "See it all, from the south-west, at the isometric's tilt");
const fitButton = () => { const k = fitWant(); return `<button type="button" data-axo="fit" class="pl-axo-fit" aria-label="${h(fitWords(k))}" title="${h(fitWords(k))}">${FIT_ICON[k]}</button>`; };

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
    <div class="pl-axo-tools" role="group" aria-label="Zoom, turn and tilt the axonometric"><button type="button" data-axo="in" aria-label="Zoom in">+</button><button type="button" data-axo="out" aria-label="Zoom out">−</button><button type="button" data-axo="left" aria-label="Turn the drawing left 15 degrees">⟲</button><button type="button" data-axo="right" aria-label="Turn the drawing right 15 degrees">⟳</button>${fitButton()}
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
  // the middle of the chosen lots in the sheet's own units, where it is in view: what the zoom buttons zoom about
  const focusPoint = v => {
    const f = V.axoFocus;
    if (!f) return [];
    const p = [(f[0] + f[2]) / 2, (f[1] + f[3]) / 2];
    return p[0] >= v[0] && p[0] <= v[0] + v[2] && p[1] >= v[1] && p[1] <= v[1] + v[3] ? [null, null, p] : [];
  };
  const zoom = (factor, cx, cy, sp) => {
    const v = get(), [px, py] = sp || (cx == null ? [v[0] + v[2] / 2, v[1] + v[3] / 2] : at(cx, cy));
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
    else if (e.key === "0") { e.preventDefault(); all(); V.axoWhole = true; const fb = $("[data-axo='fit']", box); if (fb) { fb.innerHTML = FIT_ICON.frame; fb.setAttribute("aria-label", fitWords("frame")); fb.title = fitWords("frame"); } }
  });
  $$(".pl-axo-tools button", box).forEach(b => b.addEventListener("click", () => {
    const k = b.dataset.axo;
    // the buttons zoom about the chosen lots (the scheme) where they are in view (the planner's second walk: "+ zooms
    // away from the scheme"), the view's middle otherwise; "Frame" brings the frame round them back
    const fp = focusPoint(get());
    if (k === "in") zoom(0.75, ...fp); else if (k === "out") zoom(1 / 0.75, ...fp);
    else if (k === "left") turnTo((V.axoAngle || 0) - 15); else if (k === "right") turnTo((V.axoAngle || 0) + 15);
    else if (k === "fit") {
      if (fitWant() === "frame") { V.axoWhole = false; V.axoUser = false; V.axoView = frameOn(V.axoFocus); svg.setAttribute("viewBox", V.axoView.join(" ")); relabel(); }
      else { all(); if (V.axoAngle || V.axoTilt != null) turnTo(0, AXO_ISO_TILT); V.axoTilt = null; syncDials(); V.axoWhole = true; }
      const w = fitWant(); b.innerHTML = FIT_ICON[w]; b.setAttribute("aria-label", fitWords(w)); b.title = fitWords(w);
    }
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
  // the tallest building and the most storeys any property is given, the lowest beside where the lots differ (8 Dec
  // 2026, the planner's walk: "not height or storeys, the first figures a planner reports")
  ["Height, m", "height_m", (v, T) => spanOf(v, T && T.height_low_m, x => fmtNum(x)), d => signed(d, 1)],
  ["Storeys", "storeys", (v, T) => spanOf(v, T && T.storeys_low, x => fmtNum(x)), d => signed(d)],
];
const spanOf = (hi, lo, f) => (hi == null ? "–" : lo != null && lo < hi - 0.05 ? `${f(lo)}–${f(hi)}` : f(hi));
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
      <tbody>${FIG_ROWS.map(([lbl, k, f, fd]) => `<tr><th scope="row">${label(lbl, k)}</th>${cols.map(c => `<td class="num${c.cls || ""}">${c === last ? `<b>${f(c.T[k], c.T)}</b>` : f(c.T[k], c.T)}</td>`).join("")}<td class="num pl-delta">${ch && ch[k] != null ? fd(ch[k]) : ""}</td></tr>`).join("")}</tbody>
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
  return `<p class="pl-fine pl-toa-note"><i class="pl-toa-dot" aria-hidden="true"></i>${where}${others ? `; the other ${others} keep${others === 1 ? "s" : ""} ${others === 1 ? "its" : "their"} zoning` : ""}. The TOA column gives each lot in a tier the Province's minimum (${figs}): the City may not refuse a rezoning to that density for its height and floor area, but the rezoning (or the City's own TOA zoning, where it has made one) is still needed; it is not the zoning in force. The tier is read from the distance to the station's point: confirm it on the City's TOA map.</p>`;
}

const linkField = () => (V.linkShown ? `<label class="pl-link-field"><span class="sr-only">The link</span><input type="text" id="pl-link-out" readonly value="${h(V.linkShown)}"></label>` : "");

/* The sheet (8 Dec 2026, Kai: "make the UI consistent with the tool… institute greater hierarchy on the sidebar"): the
   architect's numbered steps (architect.js stepHtml, the .arch-step classes), on the drawing's right edge. 1 The lots:
   find an address, or press lots; 2 The test: a district, or an envelope of the planner's own; 3 What changes: the
   change in homes first, then the table, then the notes. The steps open and fold one by one, and more than one may
   stand open: the planner changes the test and reads the change beside it. A step's figure is said in its head while
   it is folded. The kept scenarios and the notes follow the steps. */
const CHECK = `<svg class="route-check" viewBox="0 0 16 16" aria-hidden="true"><path d="M3.5 8.4 6.6 11.3 12.5 4.9"/></svg>`;
/* One front for a corner site (9 Dec 2026, the planner's second walk: "one front per corner site, shown on the plan and
   settable by the planner, with the exterior side yard applied"). Offered where the chosen lots run along two or more
   named streets (area._fronts_of); every reading of them, the scheme's included, takes the front chosen, and the other
   street's side the schedule's exterior side yard. Unchosen: the scheme's own front where one is open, else the tool's
   reading (the shorter side on a street). */
const frontNow = () => V.front || (V.scheme && V.scheme.front_street) || "";
function frontHtml(R) {
  const fronts = (R && R.fronts) || [];
  if (fronts.length < 2) return "";
  const now = frontNow(), theirs = V.scheme && V.scheme.front_street;
  const opt = (v, w) => `<option value="${h(v)}"${v === now ? " selected" : ""}>${h(w)}</option>`;
  return `<div class="pl-fields pl-front">
      <label class="field"><span class="label">The front of this corner site</span><select id="pl-front">
        ${theirs ? "" : opt("", "The shorter side on a street (the tool's reading)")}
        ${fronts.map(s => opt(s, s === theirs ? `${s} (the architect's front)` : s)).join("")}</select></label>
    </div>
    <p class="pl-fine">Every reading of these lots takes this front${theirs ? ", the scheme's included" : ""}; the other street's side takes the schedule's exterior side yard. The front is the Director of Planning's to confirm.</p>`;
}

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
  // a long list (a block or a corridor) shows its first lots and counts the rest; the per-lot table has every one
  const LOTS_LISTED = 12;
  const lots = [...V.chosen.entries()].slice(0, LOTS_LISTED).map(([id, c]) => `<li><span class="pl-lot-name">${h(c.address || "A lot")}</span><span class="cont">${h(c.district || "district not found")} · ${h(fmtNum(c.area_m2))} m²${inTier.has(id) ? ` · <span class="pl-toa-tag">TOA tier ${h(inTier.get(id).tier)}</span>` : ""}</span><button type="button" class="pl-drop" data-drop="${h(id)}" aria-label="Take ${h(c.address || "this lot")} off the list">Remove</button></li>`).join("")
    + (n > LOTS_LISTED ? `<li class="pl-lots-more"><span class="cont">and ${fmtNum(n - LOTS_LISTED)} more: every lot is in "What these figures are", lot by lot</span></li>` : "");
  const D = V.draw;
  const areaBox = `<div class="pl-area-box">
        <p class="pl-sub" id="pl-area-h">Or a whole block or corridor</p>
        <div class="seg pl-area-seg" role="group" aria-labelledby="pl-area-h"><button type="button" class="segbtn" data-draw="area" aria-pressed="${!!(D && D.kind === "area")}"${V.busy ? " disabled" : ""}>Draw round a block</button><button type="button" class="segbtn" data-draw="corridor" aria-pressed="${!!(D && D.kind === "corridor")}"${V.busy ? " disabled" : ""}>Draw along a street</button></div>
        <p class="pl-fine">${V.area ? `Chosen by ${h(areaWords(V.area))}: ${fmtNum(n)} lots, read one by one (each parcel's own capacity, none merged). <button type="button" class="linkish" id="pl-area-off">Take them all off</button>`
          : V.lotByLot && n ? "Chosen by a block or a corridor, then changed by hand: still read one by one."
          : "Press the map at a block's corners, or along a street; every lot whose middle falls inside is chosen, up to about a kilometre across, and read one by one."}</p>
      </div>`;
  const body1 = `<form class="pl-find" id="pl-find-form" role="search" aria-label="Find a lot by its address">
        <label class="sr-only" for="pl-find">An address</label>
        <input type="search" id="pl-find" value="${h(V.find)}" placeholder="An address, e.g. 609 Heatley Ave" autocomplete="off" aria-describedby="pl-find-help">
        <button type="submit" class="btn btn-small${n ? "" : " btn-primary"}"${V.busy ? " disabled" : ""}>Find</button>
      </form>
      <p class="pl-find-help${V.findError ? " warn-text" : ""}" id="pl-find-help" role="${V.findError ? "alert" : "note"}">${V.findError ? h(V.findError) : n ? "Each address found adds its lot; press a lot on the drawing to add or take it off." : "Each address found adds its lot. Or press lots on the drawing."}</p>
      ${n ? `<ul class="pl-lots">${lots}</ul>` : ""}
      ${frontHtml(R)}
      ${areaBox}`;
  const sum1 = n ? `${fmtNum(n)} lot${n === 1 ? "" : "s"}${V.area ? ` in ${V.area.kind === "corridor" ? "a corridor" : "a block"}` : ""} · ${h(fmtNum(Math.round(area)))} m² · zoned ${h(inForce.length > 4 ? `${inForce.slice(0, 4).join(", ")} and ${inForce.length - 4} more` : inForce.join(", "))}` : "Find an address, press lots, or draw a block";

  // 2 The test
  const districts = testableDistricts();
  // grouped by family, each group named (the planner's walk: "a flat list of 52 codes with no names or grouping")
  const fams = new Map();
  for (const d of districts) { const f = familyOf(d), k = `${f.key}|${f.words}`; if (!fams.has(k)) fams.set(k, { f, ds: [] }); fams.get(k).ds.push(d); }
  const groupsHtml = [...fams.values()].map(({ f, ds }) => `<optgroup label="${h(f.words ? `${f.key} · ${f.words}` : f.key)}">${ds.map(d => `<option value="${h(d)}"${d === V.tested ? " selected" : ""}>${h(d)}</option>`).join("")}</optgroup>`).join("");
  const body2 = `<div class="pl-fields">
        <label class="field"><span class="label">To the district</span><select id="pl-tested"><option value="">Choose a district</option>${groupsHtml}</select></label>
        <label class="field"><span class="label">Read for</span><select id="pl-tenure">${TENURES.map(([v, w]) => `<option value="${v}"${v === V.tenure ? " selected" : ""}>${h(w.charAt(0).toUpperCase() + w.slice(1))}</option>`).join("")}</select></label>
      </div>
      ${V.tested ? `<p class="pl-fine pl-family">${h(districtWords(V.tested))}.</p>` : ""}
      ${siteSizeHtml(R)}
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
      ${levyHtml(R)}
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
  // the exports a planner can file (the planner's walk: "a one-page PDF of the view, the table and the drawing… the
  // comparison as a spreadsheet"): the one-page PDF, the spreadsheet of this test lot by lot, print, and a link
  const off = V.busy ? " disabled" : "";
  const foot = n && t ? `<footer class="arch-foot pl-foot">
        <button type="button" class="btn btn-small" id="pl-pdf-btn"${off}>PDF, one page</button>
        <button type="button" class="btn btn-small" id="pl-xlsx-btn"${off}>Spreadsheet</button>
        <button type="button" class="btn btn-small btn-quiet" id="pl-print-btn"${off}>Print</button>
        <button type="button" class="btn btn-small btn-quiet" id="pl-link-btn"${off}>Copy a link</button>
      </footer>` : "";
  // the sheet slides in once, when it opens; a redraw of what it holds does not play the entrance again
  const fresh = !V.sheetShown;
  V.sheetShown = true;
  return `<aside class="pl-sheet arch-sheet${fresh ? " fresh" : ""}" id="pl-sheet" aria-labelledby="pl-sheet-h">
      <header class="pl-sheet-head"><h2 id="pl-sheet-h">${V.scheme ? "A scheme from an architect" : "Test a rezoning"}</h2>
        <span class="pl-sheet-acts"><button type="button" class="btn btn-quiet btn-small" id="pl-sheet-wide" aria-pressed="${sheetW() > SHEET_W}">${sheetW() > SHEET_W ? "Narrower" : "Wider"}</button><button type="button" class="btn btn-quiet btn-small" id="pl-sheet-close">Hide</button></span></header>
      <div class="pl-sheet-grip" id="pl-sheet-grip" role="separator" aria-orientation="vertical" tabindex="0" aria-label="The panel's width: drag, or use the arrow keys" aria-valuemin="${SHEET_W}" aria-valuemax="${sheetMax()}" aria-valuenow="${sheetW()}" title="Drag to widen the panel; double-click to go back"></div>
      <div class="pl-sheet-body">
        ${V.scheme ? schemeHtml(R) : ""}
        ${V.scheme
          // with a scheme open the steps are the planner's own test, folded under it until wanted (9 Dec 2026, Kai)
          ? `<details class="pl-steps-fold"${V.stepsOpen ? " open" : ""}><summary>Test it yourself <span class="cont">· ${h(V.tested ? `${V.tested}${own ? ", your envelope" : ""}` : own ? "your envelope" : "the lots, a district, what changes")}</span></summary><ol class="arch-steps pl-steps">${steps}</ol></details>`
          : `<ol class="arch-steps pl-steps">${steps}</ol>`}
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
const SCHEME_READ_WORD = { pass: "within its limits", conditional: "over its outright limits, within what the Director of Planning may allow", fail: "over its limits", uncertain: "not fully read" };
function schemeVerdictWords(S) {
  return (S.readings || []).map(r => `${r.basis === "tested" ? `under ${r.district}${r.asked ? ", the district it asks for" : r.planner ? ", your test" : ""}, ${SCHEME_READ_WORD[r.status] || r.status}` : `${r.district ? `under ${r.district}` : "as zoned"}, ${SCHEME_READ_WORD[r.status] || r.status}`}`).join("; ");
}

/* The scheme in the sheet: with none open, the inbox and a way to open a file; with one, who sent it, its figures, and
   a table for each schedule it is read under. */
const schemeSite = i => { const s = (state.sites || []).find(x => x.id === i.site); return String((s && s.address) || String(i.site || "a site").replace(/-/g, " ")).split(",")[0]; };
/* The lots' area as step 1 sums it, where the lots chosen are the scheme's and agree with its own figure to 2% (the
   planner's second walk: "566 m² against 567 m²", the parcels' sum beside the package's rounded lot); else the scheme's. */
function lotsArea(n, own) {
  const sum = [...V.chosen.values()].reduce((s, c) => s + (Number(c.area_m2) || 0), 0);
  return V.chosen.size === n && own && Math.abs(sum - own) <= own * 0.02 ? sum : own;
}

function schemeHtml(R) {
  const S = V.scheme;
  const file = `<button type="button" class="btn btn-small btn-quiet" id="pl-scheme-open">Open a scheme file…</button><input type="file" id="pl-scheme-file" accept=".json,application/json" hidden>`;
  if (!S) {
    const list = inbox();
    const rows = list.slice(0, 6).map(i => `<li><span class="pl-lot-name">${h(schemeSite(i))}</span><span class="cont">from ${h(i.name || "the architect")} · ${h(String(i.issued_at || "").slice(0, 10))}${i.note ? ` · "${h(i.note)}"` : ""}</span><button type="button" class="btn btn-small" data-scheme-run="${h(i.run_id)}">Stand it on the map</button></li>`).join("");
    // the schemes read here before, each to stand again with its responses (feature 5: "an inbox of schemes with revisions")
    const before = readBefore().slice(0, 6);
    const beforeRows = before.map(x => `<li><span class="pl-lot-name">${h(x.label)}</span><span class="cont">${x.by ? `from ${h(x.by)} · ` : ""}${h(x.on || "")} · read against ${h(x.district || "the zoning")}</span><button type="button" class="btn btn-small btn-quiet" data-scheme-kept="${h(x.key)}">Stand it again</button></li>`).join("");
    const open = V.schemeBox == null ? (list.length > 0 || before.length > 0) : V.schemeBox;
    return `<details class="pl-scheme pl-after" id="pl-scheme"${open ? " open" : ""}><summary>Schemes from architects${list.length ? ` · ${list.length} sent here` : ""}</summary>
        ${list.length ? `<ul class="pl-lots pl-inbox">${rows}</ul>${list.length > 6 ? `<p class="pl-fine">and ${list.length - 6} older.</p>` : ""}` : `<p class="pl-fine">${STATIC ? "An architect sends a scheme as a file, from Send to the city planner in their memo." : "None sent to this machine yet. An architect sends a scheme from Send to the city planner in their memo; a file they email opens here too."}</p>`}
        ${before.length ? `<p class="pl-sub">Read here before</p><ul class="pl-lots pl-inbox">${beforeRows}</ul>` : ""}
        <p class="pl-scheme-actions">${file}</p></details>`;
  }
  // one column (9 Dec 2026, Kai chose it from two wireframes): who sent it and what it is, three figures against the
  // district it asks for, what is left for the planner to resolve, then each figure schedule by schedule, folded
  const f = S.from, SR = R && R.scheme;
  const nLots = SR && SR.lots ? SR.lots.length : 0;
  // the scheme's name and who sent it sit on the panel, unboxed, as the architect's site does (the sheet's UX pass)
  const head = `<div class="pl-scheme-top"><p class="pl-scheme-name">${h(S.label)}</p>
      <p class="pl-scheme-who">From ${h(f.by ? `${f.by}, the ${f.role}` : `the ${f.role}`)}${f.on ? ` · ${h(dateWords(f.on))}` : ""}</p>${f.note ? `<p class="pl-fine">"${h(f.note)}"</p>` : ""}</div>`;
  let body;
  if (!SR) body = `<p class="pl-prompt pl-scheme-wait">${V.busy || V.schemeWant ? "Reading it against the zoning…" : "It is read once the lots under it are chosen."}</p>`;
  else {
    const g = SR.figures;
    // the reading the figures are set against: the district tested (the rezoning asked) where there is one
    const rd = SR.readings.find(r => r.asked) || SR.readings.find(r => r.basis === "tested" && !r.planner) || SR.readings.find(r => r.basis !== "tested") || SR.readings[0] || { rows: [] };
    const mine = SR.readings.find(r => r.planner);
    const row = k => rd.rows.find(x => x.figure === k) || {};
    const tile = (k, big, small, st) => `<div class="pl-tile${st ? ` is-${st}` : ""}"><span class="pl-tile-k">${h(k)}</span><span class="pl-tile-v">${h(big)}</span><span class="pl-tile-s">${h(small)}</span></div>`;
    const lim = (x, unit = "") => (x.limit == null ? "no limit read" : `limit ${fmtNum(x.limit)}${unit}`);
    const H = row("Height"), F = row("FSR"), N = row("Homes"), st = steps(SR, g);
    const tiles = `<div class="pl-tiles">
        ${tile("Height", `${fmtNum(g.height_m)} m`, `${st ? `${st.low}–${fmtNum(g.storeys)} storeys · ` : g.storeys ? `${fmtNum(g.storeys)} storeys · ` : ""}${lim(H, " m")}`, H.status)}
        ${tile("FSR", g.fsr == null ? "not given" : fmtNum(g.fsr), lim(F), F.status)}
        ${tile("Homes", g.homes ? fmtNum(g.homes) : "not given", N.limit == null ? "no cap in the schedule" : `no cap; ${rd.district || "the schedule"}'s own building holds about ${fmtNum(N.limit)}`, "")}
      </div>`;
    const tenure = (TENURES.find(x => x[0] === SR.tenure) || [0, ""])[1];
    const inForceWords = SR.readings.filter(r => r.basis !== "tested").map(r => r.district || "the zoning").join(", ");
    const against = rd.basis === "tested" ? `Against ${rd.district}, the district the scheme asks for · ${inForceWords} in force` : `Against ${rd.district || "the zoning"}, in force`;
    // the planner's own test of another district, said apart and never in the scheme's place
    const mineWords = mine ? `<p class="pl-fine pl-mine-test">Your test, ${h(mine.district)}: ${marked(mine.status, mine.status === "pass" ? "within its limits" : mine.status === "fail" ? "over its limits" : "to confirm")}. The figures above stay the scheme's against ${h(rd.district || "the zoning")}.</p>` : "";
    const facts = `<p class="pl-scheme-facts">${[S.route, tenure ? tenure.charAt(0).toUpperCase() + tenure.slice(1) : "", nLots ? `${nLots} lot${nLots === 1 ? "" : "s"}, ${fmtNum(Math.round(lotsArea(nLots, g.site_area_m2)))} m²` : ""].filter(Boolean).map(h).join(" · ")}</p>
      ${st ? `<p class="pl-scheme-facts">One building, stepped: ${st.low} storeys over its ${fmtNum(st.base_m2)} m² footprint, ${fmtNum(g.storeys)} on ${fmtNum(st.top_m2)} m² of it.</p>` : ""}
      <p class="pl-fine">${h(against)}.${V.tested ? ` In the axonometric, ${h(V.tested)}'s limit is the blue outline it stands inside.` : " Choose a district in the test below to read it against a rezoning too."}</p>${mineWords}
      ${frontHtml(R)}
      ${homesHtml(S.homes_brief, V.homesOpen)}`;
    const val = (k, v) => (v == null ? "—" : k === "Height" ? `${fmtNum(v)} m` : fmtNum(v));
    const tables = SR.readings.map(r => `<table class="pl-scheme-t"><caption>${r.basis === "tested" ? `Against ${h(r.district)}, ${r.asked ? "the district the scheme asks for" : r.planner ? "your test" : "tested here"}, not in force` : `Against ${h(r.district || "the zoning in force")}, in force`}</caption>
        <thead><tr><th scope="col">Figure</th><th scope="col">Scheme</th><th scope="col">Limit</th><th scope="col">Reads</th></tr></thead>
        <tbody>${r.rows.map(x => `<tr><th scope="row">${h(x.figure)}</th><td>${h(val(x.figure, x.scheme))}</td><td>${h(val(x.figure, x.limit))}</td><td>${x.status === "info" ? h(x.words) : marked(x.status, x.words)}</td></tr>`).join("")}</tbody></table>`).join("");
    recordReading(S, SR, rd);
    // the order the planner reads it in (9 Dec 2026, Kai: "first show what the rezoning changes, then the policies to
    // consider, and then the responses below"); the scheme's own figures follow, and lead where no rezoning is asked.
    // Each is a numbered step as in the architect's panel, its title and one line until opened, one open at a time
    // (9 Dec 2026, Kai: "too much clutter in the planner left tab … best practices similar to the other role tools")
    const rz = rezoningParts(SR);
    const pol = policyParts(V.policy && V.policy.key === schemeKeyOf(S) ? V.policy.data : null, V.policy && V.policy.busy, V.policyItems);
    const res = resolveParts(S, SR, rd);
    const gist = [g.height_m != null ? `${fmtNum(g.height_m)} m` : "", g.fsr != null ? `FSR ${fmtNum(g.fsr)}` : "", g.homes ? `${fmtNum(g.homes)} homes` : ""].filter(Boolean).join(" · ");
    const own = { key: "scheme", title: "The scheme's figures", sum: h(gist || `against ${rd.district || "the zoning"}`), body: `${tiles}${facts}
      ${revisionHtml(S, SR, rd, V.revPick, V.revOpen)}
      <details class="pl-scheme-more pl-fold"${V.schemeTablesOpen ? " open" : ""}><summary>Each figure, schedule by schedule</summary>
        <p class="pl-fine">${SR.addresses && SR.addresses.length ? `On ${h(SR.addresses.map(a => String(a).split(",")[0]).join(", "))}. ` : ""}Read for ${h(tenure || "the tenure in the test")}${S.tenure && SR.tenure === S.tenure ? ", the scheme's own tenure" : ""}. ${h(fmtNum(g.storeys || 0))} storeys, ${h(fmtNum(Math.round(g.footprint_m2)))} m² on the ground.</p>
        ${tables}
        <p class="pl-fine">The schedule's limits and the yards the tool reads, as for any lot here; the architect's own checks are in their memo. Rules as of ${h(R.as_of)}.</p>
      </details>` };
    const parts = (rz ? [rz, pol, res, own] : [own, pol, res]).filter(Boolean);
    body = `<ol class="arch-steps pl-steps pl-scheme-steps">${parts.map((p, i) => schemeStepHtml(p, i + 1, parts[0].key)).join("")}</ol>`;
  }
  return `<section class="pl-scheme is-open" id="pl-scheme" aria-labelledby="pl-sheet-h">
      ${head}${body}
      <p class="pl-scheme-actions"><button type="button" class="btn btn-small btn-quiet" id="pl-scheme-drop">Take it off the map</button>${file}</p></section>`;
}

/* A step of the scheme sheet, drawn as the planner's own steps are (.arch-step): its number, title and one line, its
   body only while open. One is open at a time; the first opens by itself on a scheme newly opened (V.schemeStep unset). */
function schemeStepHtml(p, n, first) {
  const open = V.schemeStep === undefined ? p.key === first : V.schemeStep === p.key;
  return `<li class="arch-step${open ? " expanded" : ""}${p.done ? " done" : ""}" id="pl-ss-${p.key}">
      <h3><button type="button" class="arch-step-h pl-sstep-h" data-sstep="${p.key}" aria-expanded="${open}"${open ? ` aria-controls="pl-ss-body-${p.key}"` : ""}>
        <span class="arch-n">${p.done ? `${CHECK}<span class="sr-only">done:</span>` : n}</span>
        <span class="arch-t">${h(p.title)}</span>
        <span class="arch-s">${p.sum}</span>
      </button></h3>
      ${open ? `<div class="arch-step-body" id="pl-ss-body-${p.key}">${p.body}</div>` : ""}
    </li>`;
}

/* What the rezoning the scheme asks for would change (9 Dec 2026, Kai: "a highlighted comparison of what has been
   proposed as changes with a rezoning"): each figure's limit under the zoning in force beside the district tested, the
   limits the rezoning moves marked, and the scheme's own figure read against the district asked. Only where the scheme
   is read against a tested district and the zoning in force both. */
function rezoningParts(SR) {
  const asked = (SR.readings || []).find(r => r.asked) || (SR.readings || []).find(r => r.basis === "tested" && !r.planner);
  const now = (SR.readings || []).find(r => r.basis !== "tested");
  if (!asked || !now) return null;
  const figs = [];
  for (const r of [asked, now]) for (const x of r.rows || []) if (!figs.includes(x.figure)) figs.push(x.figure);
  const of = (r, k) => (r.rows || []).find(x => x.figure === k) || {};
  const val = (k, v) => (v == null || v === "" ? "not set" : typeof v !== "number" ? String(v) : k === "Height" ? `${fmtNum(v)} m` : fmtNum(v));
  const moved = [];
  // the yards row carries its depths in its words ("… (front 3.7 m, rear 3.1 m, sides 1.8 m)", area._scheme_read)
  const yardsOf = x => { const m = /front ([\d.]+) m, rear ([\d.]+) m, sides ([\d.]+) m/.exec(x.words || ""); return m ? `front ${m[1]}, rear ${m[2]}, sides ${m[3]} m` : null; };
  const rows = figs.map(k => {
    const a0 = of(now, k), b0 = of(asked, k);
    const a = k === "Yards" ? { ...a0, limit: yardsOf(a0) } : a0, b = k === "Yards" ? { ...b0, limit: yardsOf(b0), scheme: b0.status === "pass" ? "inside" : b0.status === "fail" ? "into the yards" : null } : b0;
    // homes are no limit (no schedule here caps the count): the schedule's own building's homes, an estimate, unmarked
    // (9 Dec 2026, the planner's second walk: "Homes 4 → 11 ▲" read as an overage)
    const estimate = k === "Homes";
    const num = !estimate && typeof a.limit === "number" && typeof b.limit === "number";
    const change = !estimate && (num ? b.limit !== a.limit : (a.limit ?? null) !== (b.limit ?? null) && b.limit != null);
    const dir = num ? (b.limit > a.limit ? "up" : b.limit < a.limit ? "down" : "") : "";
    if (change && num) moved.push(`${k === "FSR" ? "the FSR" : `the ${k.toLowerCase()}`} from ${val(k, a.limit)} to ${val(k, b.limit)}`);
    else if (change && k === "Yards") moved.push(`the yards to ${b.limit}`);
    const scheme = b.scheme ?? a.scheme;
    const st = b.status && b.status !== "info" ? b.status : "";
    return `<tr${change ? ` class="is-change"` : ""}${estimate ? ` class="is-estimate"` : ""}><th scope="row">${estimate ? `Homes<span class="pl-rz-note">the schedule's own building, an estimate, not a cap</span>` : h(k)}</th>
        <td>${h(val(k, a.limit))}</td>
        <td class="pl-rz-asked">${h(val(k, b.limit))}${dir ? `<span class="pl-rz-dir" aria-label="${dir === "up" ? "raised" : "lowered"}">${dir === "up" ? "▲" : "▼"}</span>` : ""}</td>
        <td>${st ? marked(st, val(k, scheme)) : h(val(k, scheme))}</td></tr>`;
  }).join("");
  // the table says what moved, marked; the sentence that repeated it row by row is gone (the sheet's UX pass)
  return { key: "rz", title: "What the rezoning changes",
    sum: `${h(now.district || "in force")} to ${h(asked.district)} · ${moved.length ? `${moved.length} limit${moved.length === 1 ? "" : "s"} moved` : "no limit moved"}`,
    body: `<table class="pl-rz-t"><caption class="sr-only">${h(moved.length ? `Rezoning to ${asked.district} moves ${moved.join(", ")}.` : `Rezoning to ${asked.district} moves none of the limits read here.`)}</caption>
        <thead><tr><th scope="col">Limit</th><th scope="col">${h(now.district || "In force")} today</th><th scope="col">${h(asked.district)} asked</th><th scope="col">The scheme</th></tr></thead>
        <tbody>${rows}</tbody></table>
      <p class="pl-fine">Marked rows are the limits the rezoning moves; the scheme's figure is read against ${h(asked.district)}. A height is the most a building of the scheme's type may reach; Test it yourself draws the whole storeys that fit under it.</p>` };
}

/* A stepped scheme (a mass in tiers): the storeys of its lowest tier, and the ground the top tier covers against the
   whole footprint, from the tiers' own outlines in metres; null for a scheme that is one box. */
const ringArea = r => Math.abs((r || []).reduce((s, p, i) => { const q = r[(i + 1) % r.length]; return s + p[0] * q[1] - q[0] * p[1]; }, 0)) / 2;
function steps(SR, g) {
  const tiers = ((SR.masses || []).find(m => m.tiers && m.tiers.length > 1) || {}).tiers;
  if (!tiers || !g || !(g.storeys > 1) || !(g.height_m > 0)) return null;
  const f2f = g.height_m / g.storeys;
  const sorted = tiers.slice().sort((a, b) => (a.base_z || 0) - (b.base_z || 0));
  const low = Math.max(1, Math.round((sorted[0].height_m || 0) / f2f));
  if (low >= g.storeys) return null;
  const top = sorted[sorted.length - 1];
  return { low, top_m2: Math.round(ringArea(top.ring)), base_m2: Math.round(ringArea(sorted[0].ring)) };
}

/* "2026-12-09" → "9 Dec 2026"; anything else as it came. */
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const dateWords = iso => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || "")); return m ? `${Number(m[3])} ${MONTHS[Number(m[2]) - 1]} ${m[1]}` : String(iso || ""); };

/* What is left for the planner to resolve on a scheme: where it breaks the district it asks for (the engine's reading of
   it), and what the architect's own run left for the City to answer (their package's open items asking the City of
   Vancouver). The rest (an arborist, a surveyor alone) folds under them. Each can be ticked off as resolved, kept in this
   browser for this scheme. */
/* Each item takes an outcome and a note (9 Dec 2026, the planner's second walk, feature 1: "a response per item … kept
   with the scheme across reloads, in the link and the PDF, building into a draft pre-application letter"); kept by
   planner-responses.js, where the old ticks read as "Resolved". */
/* An open item's action in the planner's words: no "Developer:" before it, no "Ask: …" after it (the who is said apart). */
const itemWords = a => String(a || "").replace(/^[A-Z][A-Za-z ,]{0,40}:\s+/, "").replace(/\s*Ask:.*$/, "").trim();
const whoWords = c => String(c || "").replace(/^the City of Vancouver's\s+/i, "").replace(/\s*\(.*\)\s*$/, "");
const STATUS_ORDER = { fail: 0, conditional: 1, uncertain: 2 };
/* Whether an item is the planning department's to answer: the scheme read against a district's figures, the rezoning
   itself, a district schedule's clause, or an item that asks a rezoning planner or planning staff. Not the permit desk's
   facts (a bus stop's distance), a surveyor's consolidation, or an arborist. */
const PLANNING_WHO = /rezoning|planning staff|planner\b/i;
function planningOwns(it, S) {
  if (/^read:/.test(it.id) || it.id === "rule:coverage.tested_district" || it.id === "rule:rezoned-only") return true;
  const raw = ((S && S.open_items) || []).find(i => `rule:${i.rule_id}` === it.id);
  if (raw && /^cov\.[a-z0-9_]+\.(outright_|setbacks|uses|site_coverage)/.test(raw.rule_id)) return true;
  return PLANNING_WHO.test(it.who || "");
}
function resolveParts(S, SR, rd) {
  const resp = responsesOf(S);
  const mine = [], others = [];
  // the scheme against the district it asks for (the zoning in force where it asks for none): what breaks it; on a
  // rezoning these are planning's and urban design's to weigh, not the permit desk's (the planner's second walk)
  for (const x of rd.rows || []) {
    if (!["fail", "conditional"].includes(x.status)) continue;
    mine.push({ id: `read:${rd.district || "zoned"}:${x.figure}`, status: x.status, title: `${x.figure} against ${rd.district || "the zoning"}`, words: x.words,
      who: rd.basis === "tested" ? "you, with urban design" : "" });
  }
  // the architect's items, less those the list already says: a figure that holds "only if Council rezones" belongs to
  // the rezoning's own item, and the setbacks item to the yards read here (its who is kept)
  const yardsRead = mine.find(it => /^Yards /.test(it.title));
  const onlyIfRezoned = [];
  for (const i of S.open_items || []) {
    const it = { id: `rule:${i.rule_id}`, status: i.status, title: i.title, words: itemWords(i.action), who: whoWords(i.contact) };
    if (/holds only if Council rezones/i.test(i.action)) { onlyIfRezoned.push(i.title); continue; }
    if (yardsRead && /\.setbacks$/.test(i.rule_id)) { if (!yardsRead.who) yardsRead.who = it.who; continue; }
    (/City of Vancouver/i.test(i.contact) ? mine : others).push(it);
  }
  // the rezoning item in the planner's own voice: the applicant's "ask whether…" is the planner's to decide
  const rzItem = mine.find(it => it.id === "rule:coverage.tested_district");
  if (rzItem && rd.basis === "tested") {
    rzItem.words = `decide whether a rezoning to ${rd.district} is supportable on this lot, and under which policy, before these figures are relied on.`;
    rzItem.who = "you, with the rezoning centre";
    // the letter goes to the applicant, so the same item is said to them, not as the planner's own to-do
    rzItem.letter = `Staff have yet to decide whether a rezoning to ${rd.district} can be supported on this lot, and under which policy, so treat these figures as provisional until then.`;
  }
  if (onlyIfRezoned.length) {
    const rz = mine.find(it => it.id === "rule:coverage.tested_district");
    const said = `${onlyIfRezoned.join(" and ")} hold${onlyIfRezoned.length === 1 ? "s" : ""} only if it is rezoned.`;
    if (rz) { rz.words = `${rz.words} ${said}`; if (rz.letter) rz.letter = `${rz.letter} ${said}`; }
    else mine.push({ id: "rule:rezoned-only", status: "conditional", title: "Only if rezoned", words: said, who: "" });
  }
  // the planning department's own calls (9 Dec 2026, Kai: "highlight … specifically in the ballpark for planning"): the
  // scheme against the district's figures, the rezoning, and what a rezoning planner or the district's planning staff
  // are asked; first, and marked. The rest of the City's list (the permit desk, a surveyor's consolidation) follows.
  for (const it of mine) it.planning = planningOwns(it, S);
  mine.sort((a, b) => (b.planning - a.planning) || ((STATUS_ORDER[a.status] ?? 3) - (STATUS_ORDER[b.status] ?? 3)));
  const nPlan = mine.filter(it => it.planning).length;
  const own = ownComments(S);
  V.resItems = [...mine, ...others, ...own];      // what the letter is built from (letterDialog)
  // each item: its outcome (a select named for the item) and a note; who it asks behind a disclosure (the planner's
  // second walk: "each item carries three lines of 'Asks:'")
  const li = (it, i) => {
    const r = resp[it.id] || {}, done = answered(r), nid = `pl-res-n-${it.planning ? "p" : "o"}${i}`;
    return `<li class="pl-res${done ? " is-done" : ""}${it.planning ? " is-planning" : ""}" data-res-row="${h(it.id)}">
      <div class="pl-res-head"><span class="pl-res-dot is-${h(it.status)}" aria-hidden="true"></span>
      <span class="pl-res-t"><b>${h(it.title)}</b><span class="pl-res-w">${h(it.words.charAt(0).toUpperCase() + it.words.slice(1))}</span>
        ${it.who ? `<details class="pl-res-who"><summary>Who</summary>${h(it.who.charAt(0).toUpperCase() + it.who.slice(1))}</details>` : ""}</span></div>
      <div class="pl-res-answer">
        <select data-outcome="${h(it.id)}" aria-label="Your response to ${h(it.title)}">${OUTCOMES.map(([k, w]) => `<option value="${k}"${(r.outcome || "") === k ? " selected" : ""}>${h(w)}</option>`).join("")}</select>
        <label class="sr-only" for="${nid}">Your comment on ${h(it.title)}</label>
        <textarea id="${nid}" class="pl-res-note" data-note="${h(it.id)}" rows="1" maxlength="${NOTE_MAX}" placeholder="Add a comment…">${h(r.note || "")}</textarea>
      </div></li>`;
  };
  // the planner's own comments (9 Dec 2026, Kai: "allow the planner to add comments"): a point the list does not raise,
  // with an outcome like any item, into the letter
  const ownLi = (it, i) => {
    const r = resp[it.id] || {}, nid = `pl-res-n-own${i}`;
    return `<li class="pl-res is-own" data-res-row="${h(it.id)}">
      <div class="pl-res-answer">
        <select data-outcome="${h(it.id)}" aria-label="Your response to your comment ${i + 1}">${OUTCOMES.map(([k, w]) => `<option value="${k}"${(r.outcome || "") === k ? " selected" : ""}>${h(k ? w : "A comment")}</option>`).join("")}</select>
        <label class="sr-only" for="${nid}">Your comment ${i + 1}</label>
        <textarea id="${nid}" class="pl-res-note" data-note="${h(it.id)}" rows="1" maxlength="${NOTE_MAX}">${h(r.note || "")}</textarea>
        <button type="button" class="btn btn-small btn-quiet pl-res-drop" data-own-drop="${h(it.id)}" aria-label="Remove your comment ${i + 1}">Remove</button>
      </div></li>`;
  };
  const open = mine.filter(it => !answered(resp[it.id])).length;
  // planning's own items under one label, the rest of the City's under another (the sheet's UX pass: a "Planning" tag
  // and a tinted bar on each item had said the same thing three times over)
  const plan = mine.filter(it => it.planning), city = mine.filter(it => !it.planning);
  const group = (label, items, at) => (items.length ? `<p class="pl-sub">${label}</p><ul class="pl-res-list is-city">${items.map((it, i) => li(it, i + at)).join("")}</ul>` : "");
  const body = `<div class="pl-resolve" id="pl-resolve">
      ${mine.length ? `${group(`For planning · ${plan.length}`, plan, 0)}${group(`Elsewhere at the City · ${city.length}`, city, plan.length)}` : `<p class="pl-fine">Nothing in the scheme asks the City.</p>`}
      ${others.length ? `<details class="pl-res-others pl-fold"${V.othersOpen ? " open" : ""}><summary>${others.length} more for the architect or others</summary><ul class="pl-res-list">${others.map((it, i) => li(it, i + mine.length)).join("")}</ul></details>` : ""}
      <p class="pl-sub">Your comments${own.length ? ` · ${own.length}` : ""}</p>
      ${own.length ? `<ul class="pl-res-own">${own.map(ownLi).join("")}</ul>` : ""}
      <div class="pl-res-add">
        <label class="sr-only" for="pl-res-add-t">A comment of your own</label>
        <textarea id="pl-res-add-t" rows="2" maxlength="${NOTE_MAX}" placeholder="A point the list does not raise: it goes into the letter">${h(V.ownDraft || "")}</textarea>
        <button type="button" class="btn btn-small" id="pl-res-add">Add the comment</button>
      </div>
      <p class="pl-res-letter"><button type="button" class="btn btn-small" id="pl-letter-open">Draft the pre-application letter</button>
        <span class="pl-fine">From these items and your responses.</span></p>
    </div>`;
  return { key: "resolve", title: "For you to resolve", done: mine.length > 0 && open === 0,
    sum: `${resolveCount(open, mine.length, nPlan)}${own.length ? ` · ${own.length} comment${own.length === 1 ? "" : "s"} of yours` : ""}`, body };
}
const resolveCount = (open, all, nPlan) => (all ? `${open} of ${all} open${nPlan ? `, ${nPlan} for planning` : ""}` : "nothing asked of the City");

/* The letter in a dialog: the text to edit, copy or print; nothing is sent from here. */
function letterDialog() {
  const S = V.scheme, SR = V.result && V.result.scheme;
  if (!S) return;
  const rd = SR ? (SR.readings.find(r => r.asked) || SR.readings.find(r => r.basis === "tested" && !r.planner) || SR.readings[0]) : null;
  const inForce = SR ? SR.readings.filter(r => r.basis !== "tested").map(r => r.district).filter(Boolean).join(", ") : "";
  let name = ""; try { name = localStorage.getItem("ffm.issue.name") || ""; } catch (e) { name = ""; }
  const text = letterText({ S, SR, rd, items: V.resItems || [], responses: responsesOf(S), planner: name, inForce, today: todayISO(), site: shortAddress(S.address || "") });
  let dlg = document.getElementById("pl-letter");
  if (!dlg) { dlg = document.createElement("dialog"); dlg.id = "pl-letter"; dlg.className = "pl-letter"; dlg.setAttribute("aria-labelledby", "pl-letter-h"); document.body.appendChild(dlg); }
  dlg.innerHTML = `<h2 id="pl-letter-h">Draft pre-application letter</h2>
    <p class="pl-fine">A draft from the items and your responses: edit it here, then copy it into your own letter. First Read sends nothing.</p>
    <label class="sr-only" for="pl-letter-t">The letter</label><textarea id="pl-letter-t" rows="22">${h(text)}</textarea>
    <p class="pl-letter-actions"><button type="button" class="btn btn-small btn-primary" id="pl-letter-copy">Copy</button><button type="button" class="btn btn-small" id="pl-letter-print">Print</button><button type="button" class="btn btn-small btn-quiet" id="pl-letter-close">Close</button></p>`;
  dlg.querySelector("#pl-letter-close").addEventListener("click", () => dlg.close());
  dlg.querySelector("#pl-letter-copy").addEventListener("click", () => {
    const v = dlg.querySelector("#pl-letter-t").value;
    (navigator.clipboard && navigator.clipboard.writeText ? navigator.clipboard.writeText(v) : Promise.reject(new Error("no clipboard")))
      .then(() => toast("The letter is copied."), () => { dlg.querySelector("#pl-letter-t").select(); toast("Select the text and copy it by hand: the browser kept the clipboard closed.", true); });
  });
  dlg.querySelector("#pl-letter-print").addEventListener("click", () => {
    const w = window.open("", "_blank");
    if (!w) { toast("The browser blocked the print window.", true); return; }
    w.document.write(`<!doctype html><title>Draft letter</title><pre style="font:11pt/1.5 ${PRINT_FONT.replace(/"/g, "'")};white-space:pre-wrap;max-width:44em;margin:2.5cm auto">${h(dlg.querySelector("#pl-letter-t").value)}</pre>`);
    w.document.close(); w.focus(); w.print();
  });
  dlg.showModal();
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
        <div><dt>Height</dt><dd>${z.height_m == null ? "—" : `${spanOf(z.height_m, z.height_low_m, fmtNum)} m`}</dd></div>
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
        <div><dt>Height</dt><dd>${sc.height_m == null ? "—" : `${spanOf(sc.height_m, sc.height_low_m, fmtNum)} m`}<span class="pl-head-was">${sc.storeys ? `${spanOf(sc.storeys, sc.storeys_low, fmtNum)} storeys` : ""}${t.as_zoned.height_m != null ? ` · ${fmtNum(t.as_zoned.height_m)} m today` : ""}</span></dd></div>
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
  // each property's yards with where they come from: the district tested, or the zoning in force (where nothing is
  // tested, or where the tested schedule's yards leave no room on the lot), said apart (the planner's walk: "mixes
  // the tested and in-force schedules in one sentence")
  const testing = !!(V.tested || ownGiven());
  const asTested = testing && !inForceTest() ? "tested" : "force";     // the district in force chosen as the test is in force
  const items = [];
  for (const l of ((R && R.lots) || []).filter(x => V.chosen.has(x.id) && !x.assembly)) {
    if (l.yards && testing) items.push({ y: l.yards, role: asTested, lot: l });
    else if (l.yards_as_zoned) items.push({ y: l.yards_as_zoned, role: testing && l.tested && asTested === "tested" ? "fallback" : "force", lot: l });
  }
  for (const a of (R && R.assemblies) || []) if (a.yards) items.push({ y: a.yards, role: asTested, lot: { frontage_m: a.frontage_m } });
  if (!items.length) return "";
  const key = it => `${it.role}|${it.y.district || ""}|${it.y.front_m}|${it.y.side_m}|${it.y.rear_m}`;
  const groups = new Map();
  for (const it of items) groups.set(key(it), [...(groups.get(key(it)) || []), it]);
  const ROLE = { tested: "tested", force: "in force", fallback: "in force, where the tested schedule's yards leave no room on the lot" };
  // a side yard under the schedule's figure is its narrow-lot clause: said with the lot's width and the clause
  const sideWhy = it => {
    const p = ((scheduleOf(it.y.district || "").district_setbacks || {}).params) || {}, nar = p.side_yard_narrow;
    if (!nar || !(p.min_side_yard_m > it.y.side_m + 0.01) || !it.lot.frontage_m) return "";
    return ` (${Math.round(nar.share * 100)}% of a lot ${fmtNum(Math.round(it.lot.frontage_m * 10) / 10)} m wide, ${h(nar.clause || "the schedule")})`;
  };
  const lines = [...groups.values()].map(g => {
    const it = g[0], y = it.y;
    return `<li><b>${h(y.district || "The schedule")}</b>, ${h(ROLE[it.role])}: front ${fmtNum(y.front_m)} m, side ${fmtNum(y.side_m)} m${sideWhy(it)}, rear ${fmtNum(y.rear_m)} m${items.length > 1 ? ` <span class="cont">on ${g.length} ${g.length === 1 ? "property" : "properties"}</span>` : ""}</li>`;
  }).join("");
  // a yard the tool set for want of a figure: the schedule's own words where it ties the yard to something else
  const notes = [];
  for (const d of [...new Set(items.map(it => it.y.district).filter(Boolean))]) {
    const p = ((scheduleOf(d).district_setbacks || {}).params) || {};
    const ph = [...new Set(items.filter(it => it.y.district === d).flatMap(it => ((it.y.placeholder || []).length ? it.y.placeholder : it.y.from === "placeholder" ? ["front", "rear", "side"] : [])))];
    for (const yard of ph) {
      const k = String(yard).split(" ")[0].toLowerCase().replace(/s$/, "");
      const note = p[`${k}_yard_note`];
      notes.push(note ? `${h(d)}'s ${h(k)} yard: ${h(note.replace(/ No fixed minimum is entered, so the front is not tested\.?$/, ""))} The ${h(k)} yard drawn is the tool's figure.`
        : `${h(d)}'s ${h(k)} yard is the tool's figure: the schedule, as the rules hold it, sets none.`);
    }
  }
  return `<div class="pl-fine pl-yards-line"><p><i class="pl-yards-key" aria-hidden="true"></i>Setbacks drawn on the lot${items.length === 1 ? "" : "s"}:</p><ul class="pl-yards-list">${lines}</ul>${notes.length ? `<p>${notes.join(" ")}</p>` : ""}</div>`;
}

/* Whether the district tested ties its density to a lot's size (the planner's walk: "a single 567 m² lot reading FSR
   3.0… raises no question about frontage or site-size minimums"): where the schedule, as the rules hold it, sets its
   floor space ratio by site area, frontage or width, each lot is read by its own row; where it sets none, a small lot
   reads the same figure as a large one, and the sheet says so. */
function siteSizeHtml(R) {
  if (!V.tested || ownGiven()) return "";
  const s = scheduleOf(V.tested), p = ((s.district_outright_fsr || {}).params) || {}, sb = ((s.district_setbacks || {}).params) || {};
  const by = p.fsr_table ? "by the lot's area, frontage or depth (its table)" : p.narrow_site ? "by the lot's width (its narrow-site clause)" : "";
  const lots = ((R && R.lots) || []).filter(l => V.chosen.has(l.id));
  const small = lots.filter(l => l.area_m2 < 920 || (l.frontage_m || 99) < 15.2);
  const max = sb.max_site_frontage_m ? ` It caps a site's frontage at ${fmtNum(sb.max_site_frontage_m)} m.` : "";
  if (by) return `<p class="pl-fine pl-site-size">${h(V.tested)} sets its density ${by}: each lot is read by the row it meets.${max}</p>`;
  return `<p class="pl-fine pl-site-size">${h(V.tested)}, as the rules hold it, sets no minimum site area or frontage for its density, so a small lot reads the same floor space ratio as a large one${small.length ? ` (${small.length} of the lots chosen ${small.length === 1 ? "is" : "are"} under 920 m² or 15.2 m wide)` : ""}. Check the schedule's site-size clauses before quoting a small lot's figure.${max}</p>`;
}

/* The City's charges on the buildings the test gives, a first figure (ffm/levies.py): the floor area they are charged
   on and past what the zoning in force allows, the sum by charge, and what it rests on. */
const dollars = v => (v == null ? "–" : `$${fmtNum(Math.round(v))}`);
function levyHtml(R) {
  const Lv = R && R.levies;
  if (!Lv) return "";
  const rows = [`<tr><th scope="row">Floor area charged, m²</th><td class="num">${fmtNum(Lv.base_m2)}</td></tr>`];
  if (Lv.added_m2 != null) rows.push(`<tr><th scope="row">Past what the zoning in force allows, m²</th><td class="num">${fmtNum(Lv.added_m2)}</td></tr>`);
  rows.push(`<tr><th scope="row">Development cost levies (City-wide and Utilities)</th><td class="num">${Lv.exempt ? "exempt" : dollars(Lv.dcl_cad)}</td></tr>`);
  rows.push(`<tr><th scope="row">Amenity cost charge</th><td class="num">${Lv.acc_cad == null ? "not yet in force" : Lv.exempt ? "exempt" : dollars(Lv.acc_cad)}</td></tr>`);
  rows.push(`<tr class="pl-levy-sum"><th scope="row">${Lv.exempt ? "Would be, without the exemption" : "Together"}</th><td class="num"><b>${dollars(Lv.exempt ? Lv.would_be_cad : Lv.total_cad)}</b></td></tr>`);
  const bands = Object.entries(Lv.by_band_m2 || {}).map(([k, m2]) => `${fmtNum(m2)} m² ${h(((Lv.bands || []).find(b => b.key === k) || {}).words || k)}`).join("; ");
  return `<details class="pl-levies" id="pl-levies"${V.leviesOpen ? " open" : ""}><summary>Development cost levies and the amenity cost charge, a first figure · ${Lv.exempt ? "exempt" : dollars(Lv.total_cad)}</summary>
      <table class="pl-results pl-levy-t"><caption>On the ${fmtNum(Lv.properties)} ${Lv.properties === 1 ? "building" : "buildings"} the test gives, by floor space ratio band; rates of ${h(Lv.rates_from)}</caption><tbody>${rows.join("")}</tbody></table>
      <p class="pl-fine">${bands ? `By band: ${bands}. ` : ""}${(Lv.notes || []).map(h).join(" ")} Not counted: ${h((Lv.left_out || []).join(", "))}.</p>
      <p class="pl-fine">From ${(Lv.sources || []).map(s => `<a href="${h(s.url)}" target="_blank" rel="noopener">${h(s.title)}</a>`).join("; ")}.</p>
    </details>`;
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
  if (a.access === "between" && scheme === "courtyard" && (S.between_offered ?? S.read) < S.read) said.push(`One stair between the buildings fits on ${S.between_offered} of them; on the others each building has its own exterior stair.`);
  if (S.failing) said.push(`On ${S.failing}, the schedule's checks do not all pass (${S.checks_failed.join(", ")}): the architect's tool says which and why.`);
  return `<section class="pl-r11" id="pl-r11" aria-labelledby="pl-r11-h">
      <h3 class="pl-sub" id="pl-r11-h">R1-1's forms, as the architect's tool draws them</h3>
      <div class="arch-chips" role="group" aria-labelledby="pl-r11-h">${chips}</div>
      ${court}
      <div class="pl-fields">
        ${sel("units", "Homes a lot", homes, "The most that fit")}
        ${sel("ground", "Ground floor", C.ground_uses.map(g => [g.key, g.name]))}
        ${sel("access", "Upper homes reached by", C.access.filter(x => x.key !== "between" || scheme === "courtyard").map(x => [x.key, x.name]))}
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

/* The rows of the schedules' height tables (`height_table`: a height for a building type, a tenure or a transit-oriented
   area, on a site of at least an area), one row a kind of building, each column its schedule's figure for it. */
function heightTableRows(cols) {
  const words = e => String(e.label || "").replace(/\s*\([^)]*\)\s*$/, "");
  const kinds = [];
  for (const c of cols) for (const e of (((c.s.district_outright_height || {}).params || {}).height_table || [])) if (!kinds.includes(words(e))) kinds.push(words(e));
  return kinds.map(k => test => {
    const vals = cols.map(c => { const e = ((((c.s.district_outright_height || {}).params || {}).height_table) || []).find(x => words(x) === k); return e ? e.max_height_m : null; });
    return `<tr><th scope="row">Height, ${h(k)}, m</th>${vals.map((v, i) => `<td class="num${test && cols[i] === test && String(v) !== String(vals[0]) ? " pl-diff" : ""}">${scheduleCell(v, "m")}</td>`).join("")}</tr>`;
  });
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
    // a schedule whose height is set by building type (R3: 23 m an apartment, 11.5 m other uses) says so on the base row,
    // and each type's height follows as its own row (9 Dec 2026, the planner's second walk: "R3-1 has three heights")
    const tabled = key === "max_height_m" && cols.some(c => ((c.s[check] || {}).params || {}).height_table);
    body.push(`<tr><th scope="row">${tabled ? "Height, other uses, m" : label}</th>${vals.map((v, i) => `<td class="num${test && cols[i] === test && String(v) !== String(vals[0]) ? " pl-diff" : ""}">${scheduleCell(v, kind)}</td>`).join("")}</tr>`);
    if (tabled) for (const row of heightTableRows(cols)) body.push(row(test));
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
    // with a scheme the tested envelope is its limit, an outline (axoInner limitOnly), and the zoning in force steps aside
    axo && n && V.scheme && (V.tested || ownGiven()) ? key("k-limit-env", `${V.tested ? `${h(V.tested)}'s` : "your"} limit`) : axo && n ? key("k-tested", "envelope tested") : "",
    axo && n && !(V.scheme && (V.tested || ownGiven())) ? key("k-env", "envelope as zoned") : "",
    // in plan, the building the test allows (paintMap) and the shadows, where drawn
    !axo && proposedOn().kind === "test" ? key("k-tested", `${V.tested ? `the building ${h(V.tested)} allows` : "your envelope"}`) : "",
    V.shadows && proposedOn().parts.length ? key("k-shadow", "shadows at the equinox, 10 am, noon, 2 pm") : "",
    key("k-chosen", "chosen"),
    !axo && (V.area || V.draw) ? key("k-area", (V.area || V.draw).kind === "corridor" ? "the corridor drawn" : "the block drawn") : "",
    n ? key("k-limit", "setback line") : "",
    key("k-building", "stands today (2009 footprints)"),
    key("k-tree", "street trees"),
    V.read && (V.read.sidewalks || []).length ? key("k-sidewalk", "sidewalks") : "",
    !axo && V.stations ? key("k-toa", "transit-oriented tiers, 200, 400 and 800 m from a SkyTrain station") : "",
  ].join("");
  const compass = axo && V.read && (V.read.lots || []).length ? `<span class="pl-axo-from">${compassHtml(axoFrom(V.axoAngle || 0))}</span>` : "";
  // the zoning in view, each district's wash and its family (the planner's walk: "districts are not drawn or labelled")
  const zones = axo ? [] : zonesInView();
  // each district's wash and code; its family's words once, after the first of the family (CD-1 (144), CD-1 (197)…
  // share one), so the key stays a line or two over the map
  const ZONES_SHOWN = 10;
  const saidFam = new Set();
  const zkey = zones.length ? `<span class="pl-zkeys"><span class="pl-zkeys-h">Zoning</span>${zones.slice(0, ZONES_SHOWN).map(z => {
    const f = familyOf(z.d), first = f.words && !saidFam.has(f.key);
    saidFam.add(f.key);
    return `<span class="pl-key" title="${h(districtWords(z.d))}"><i class="k-zone" style="background:${h(z.tone)}"></i>${h(z.d)}${first ? ` <span class="pl-zkey-w">${h(f.words)}</span>` : ""}</span>`;
  }).join("")}${zones.length > ZONES_SHOWN ? `<span class="pl-key">and ${zones.length - ZONES_SHOWN} more, named on the map</span>` : ""}</span>` : "";
  // drawing a block or a corridor: what to do, and Finish
  const D = V.draw, enough = D && D.pts.length >= (D.kind === "corridor" ? 2 : 3);
  const drawBar = D ? `<div class="pl-drawbar" role="group" aria-label="${D.kind === "corridor" ? "Drawing a corridor" : "Drawing a block"}">
      <span class="pl-draw-say">${D.kind === "corridor" ? "Press the map along the street" : "Press the map at the block's corners"} · ${D.pts.length} point${D.pts.length === 1 ? "" : "s"}</span>
      ${D.kind === "corridor" ? `<label class="pl-draw-w">either side <input type="number" id="pl-draw-w" min="5" max="150" step="5" value="${h(D.width_m)}" inputmode="numeric"> m</label>` : ""}
      <button type="button" class="btn btn-small btn-primary" id="pl-draw-done"${enough ? "" : ` aria-disabled="true"`}>Finish</button>
      <button type="button" class="btn btn-small btn-quiet" id="pl-draw-undo"${D.pts.length ? "" : " disabled"}>Undo a point</button>
      <button type="button" class="btn btn-small btn-quiet" id="pl-draw-cancel">Cancel</button>
    </div>` : "";
  return `<div class="pl-bar arch-bar">
      ${!V.sheetOpen ? `<button type="button" class="btn btn-small" id="pl-sheet-open">${n ? `Show the steps · ${n} lot${n === 1 ? "" : "s"}` : "Show the steps"}</button>` : ""}
      <div class="seg pl-mode" role="group" aria-label="The drawing"><button type="button" class="segbtn" data-mode="plan" aria-pressed="${V.mode === "plan"}">Plan</button><button type="button" class="segbtn" data-mode="axo" aria-pressed="${axo}">Axonometric</button></div>
      ${shadowsButton()}
    </div>
    ${drawBar}
    <p class="pl-caption" role="status">${compass}<span class="pl-hint">${V.busy ? "Reading…" : h(V.hint)}</span><span class="pl-keys">${keys}</span>${zkey}</p>`;
}

/* The shadows' toggle (9 Dec 2026, Kai: "I also do not see the toggles for shadows"): the equinox shadows of what is
   proposed, in plan and in the axonometric; kept per browser. Live once a scheme stands or a test is read. */
function shadowsButton() {
  const live = proposedOn().parts.length > 0;
  const why = live ? "The shadows of what is proposed at the equinox, 10 am, noon and 2 pm" : "Shadows show once a building is proposed: a scheme from an architect, or a district tested on the lots chosen";
  return `<button type="button" class="btn btn-small pl-shadows-btn" id="pl-shadows" aria-pressed="${!!(V.shadows && live)}"${live ? "" : ` aria-disabled="true"`} title="${h(why)}">Shadows</button>`;
}

/* The side panel's width (9 Dec 2026, Kai: "the side panel is also annoying to type in comments … allow them to expand
   it, maybe by pulling sidebar out further"): a grip on its edge, the arrow keys on it, or Wider; kept per browser. */
const SHEET_W = 384, SHEET_WIDE = 640, SHEET_KEY = "ffm.planner.sheetw";
const sheetMax = () => Math.max(SHEET_W, Math.min(960, window.innerWidth - 320));
const sheetW = () => {
  if (V.sheetW == null) { let w = NaN; try { w = Number(localStorage.getItem(SHEET_KEY)); } catch (e) { w = NaN; } V.sheetW = Number.isFinite(w) && w >= SHEET_W ? w : SHEET_W; }
  return Math.round(Math.min(Math.max(V.sheetW, SHEET_W), sheetMax()));
};
function setSheetW(w, keep = true) {
  V.sheetW = Math.round(Math.min(Math.max(w, SHEET_W), sheetMax()));
  const root = $("#planner");
  if (root) root.style.setProperty("--pl-sheet-w", `${V.sheetW}px`);
  const g = $("#pl-sheet-grip"); if (g) g.setAttribute("aria-valuenow", String(V.sheetW));
  const b = $("#pl-sheet-wide"); if (b) { const wide = V.sheetW > SHEET_W; b.textContent = wide ? "Narrower" : "Wider"; b.setAttribute("aria-pressed", String(wide)); }
  if (keep) { try { localStorage.setItem(SHEET_KEY, String(V.sheetW)); } catch (e) { /* this visit only */ } }
}
function wireSheetWidth(root) {
  root.style.setProperty("--pl-sheet-w", `${sheetW()}px`);
  const grip = $("#pl-sheet-grip", root), wide = $("#pl-sheet-wide", root), sheet = $("#pl-sheet", root);
  if (wide) wide.addEventListener("click", () => setSheetW(sheetW() > SHEET_W ? SHEET_W : Math.max(SHEET_WIDE, sheetW())));
  if (!grip || !sheet) return;
  grip.addEventListener("pointerdown", e => {
    if (e.button !== 0) return;
    e.preventDefault();
    grip.setPointerCapture(e.pointerId);
    const left = sheet.getBoundingClientRect().left;
    root.classList.add("is-sizing");
    const move = ev => setSheetW(ev.clientX - left, false);
    const up = () => { grip.removeEventListener("pointermove", move); grip.removeEventListener("pointerup", up); grip.removeEventListener("pointercancel", up); root.classList.remove("is-sizing"); setSheetW(V.sheetW); };
    grip.addEventListener("pointermove", move);
    grip.addEventListener("pointerup", up);
    grip.addEventListener("pointercancel", up);
  });
  grip.addEventListener("dblclick", () => setSheetW(SHEET_W));
  grip.addEventListener("keydown", e => {
    const step = e.shiftKey ? 80 : 24;
    if (e.key === "ArrowRight") { e.preventDefault(); setSheetW(sheetW() + step); }
    else if (e.key === "ArrowLeft") { e.preventDefault(); setSheetW(sheetW() - step); }
    else if (e.key === "Home") { e.preventDefault(); setSheetW(SHEET_W); }
    else if (e.key === "End") { e.preventDefault(); setSheetW(sheetMax()); }
  });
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
  wireSheetWidth(root);
  root.dataset.mode = V.mode;
  root.classList.toggle("is-drawing", !!V.draw);     // the map takes a crosshair while a block or corridor is drawn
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
  const shadeBtn = $("#pl-shadows", root);
  if (shadeBtn) shadeBtn.addEventListener("click", () => {
    if (shadeBtn.getAttribute("aria-disabled") === "true") { setStatus(shadeBtn.title + ".", "info"); return; }
    V.shadows = !V.shadows;
    try { localStorage.setItem(SHADOWS_KEY, V.shadows ? "1" : "0"); } catch (e) { /* kept for this visit only */ }
    paint();
    const again = $("#pl-shadows"); if (again) again.focus();
  });
  const open = $("#pl-sheet-open", root); if (open) open.addEventListener("click", () => { V.sheetOpen = true; paint(); const s = $("#pl-sheet-close"); if (s) s.focus(); });
  const close = $("#pl-sheet-close", root); if (close) close.addEventListener("click", () => { V.sheetOpen = false; paint(); const s = $("#pl-sheet-open"); if (s) s.focus(); });
  // a step's head opens or folds it; the others stay as they are
  $$(".pl-step-h", root).forEach(b => b.addEventListener("click", () => {
    const n = Number(b.dataset.step);
    V.steps = { ...(V.steps || {}), [n]: b.getAttribute("aria-expanded") !== "true" };
    chrome();
    const again = document.getElementById(`pl-step-${n}`); if (again) again.focus({ preventScroll: true });
  }));
  // a scheme step's head opens it and folds the one that was open (the architect's panel opens one step at a time)
  $$(".pl-sstep-h", root).forEach(b => b.addEventListener("click", () => {
    const k = b.dataset.sstep;
    V.schemeStep = b.getAttribute("aria-expanded") === "true" ? "" : k;
    chrome();
    const again = document.querySelector(`.pl-sstep-h[data-sstep="${k}"]`);
    if (again) { again.focus({ preventScroll: true }); again.scrollIntoView({ block: "nearest" }); }
  }));
  const tested = $("#pl-tested", root);
  const frontSel = $("#pl-front", root);
  if (frontSel) frontSel.addEventListener("change", () => { V.front = frontSel.value; if (V.scheme) keepScheme(V.scheme, V.front); retest(() => `The front is ${frontSel.value || "the shorter side on a street"} for every reading of these lots; the other street's side takes the exterior side yard.`); });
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
  $$(".pl-drop[data-drop]", root).forEach(b => b.addEventListener("click", () => { V.chosen.delete(b.dataset.drop); V.area = null; if (!V.chosen.size) V.lotByLot = false; retest(); }));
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
  const levies = $("#pl-levies", root); if (levies) levies.addEventListener("toggle", () => { V.leviesOpen = levies.open; });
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
  if (report) report.addEventListener("click", () => { const list = kept(); downloadComparison(list, todayISO()); setStatus(`The comparison of ${list.length} kept scenario${list.length === 1 ? "" : "s"} was written to your downloads as a spreadsheet: a sheet of the scenarios, and one of every lot in them.`, "ok"); });
  const reportMd = $("#pl-report-md", root);
  if (reportMd) reportMd.addEventListener("click", () => { const list = kept(); downloadReport(list, todayISO()); setStatus(`The comparison of ${list.length} kept scenario${list.length === 1 ? "" : "s"} was written to your downloads as text (Markdown), to paste into a report.`, "ok"); });
  // a link: to a kept scenario, or to what is chosen and tested now; and the view on one printed page
  $$(".pl-kept-link", root).forEach(b => b.addEventListener("click", () => {
    const s = kept().find(x => x.id === b.dataset.link);
    if (s) shareLink(scenarioLink(s), `"${s.name}"`);
  }));
  const linkBtn = $("#pl-link-btn", root);
  if (linkBtn) linkBtn.addEventListener("click", () => {
    const lots = [...V.chosen.entries()].map(([id, c]) => ({ id, centre: c.centre }));
    shareLink(scenarioLink({ lots, tested: V.tested, tenure: V.tenure, own: ownGiven(), r11: V.r11, limits: V.limits, name: V.keepName.trim(), area: V.area, lot_by_lot: V.lotByLot, ...schemeLinkBits() }),
      V.area ? `${areaWords(V.area)}${V.tested || ownGiven() ? " and this test" : ""}` : `these ${lots.length === 1 ? "lot" : `${lots.length} lots`}${V.tested || ownGiven() ? " and this test" : ""}`);
  });
  const linkOut = $("#pl-link-out", root); if (linkOut) linkOut.addEventListener("focus", () => linkOut.select());
  const printBtn = $("#pl-print-btn", root); if (printBtn) printBtn.addEventListener("click", printView);
  const pdfBtn = $("#pl-pdf-btn", root); if (pdfBtn) pdfBtn.addEventListener("click", pdfView);
  const sheetBtn = $("#pl-xlsx-btn", root); if (sheetBtn) sheetBtn.addEventListener("click", spreadsheetView);
  // a block or a corridor: start drawing it, its width either side, finish, a point back, or leave it
  $$("[data-draw]", root).forEach(b => b.addEventListener("click", () => startDraw(b.dataset.draw)));
  const drawW = $("#pl-draw-w", root);
  if (drawW) drawW.addEventListener("change", () => { const w = Number(drawW.value); if (V.draw && w >= 5 && w <= 150) { V.draw.width_m = w; paintMap(); } });
  const drawDone = $("#pl-draw-done", root); if (drawDone) drawDone.addEventListener("click", finishDraw);
  const drawUndo = $("#pl-draw-undo", root); if (drawUndo) drawUndo.addEventListener("click", () => { if (V.draw) { V.draw.pts.pop(); chrome(); paintMap(); } });
  const drawCancel = $("#pl-draw-cancel", root); if (drawCancel) drawCancel.addEventListener("click", () => { V.draw = null; setStatus("Nothing was drawn.", "info"); chrome(); paintMap(); });
  const areaOff = $("#pl-area-off", root);
  if (areaOff) areaOff.addEventListener("click", () => { V.area = null; V.lotByLot = false; V.chosen = new Map(); V.result = null; V.openId = ""; setStatus("The block's lots are taken off.", "info"); paint(); });
  // a scheme from an architect: a file, one from the inbox, or taken off the map
  const sBox = $("details#pl-scheme", root); if (sBox) sBox.addEventListener("toggle", () => { V.schemeBox = sBox.open; });
  // with a scheme open: the test folded under it, the tables, the others' items, and a tick for each item resolved
  const folds = [["details.pl-steps-fold", "stepsOpen"], ["details.pl-scheme-more", "schemeTablesOpen"], ["details.pl-homes", "homesOpen"], ["details.pl-res-others", "othersOpen"],
    ["details#pl-revisions", "revOpen"]];
  for (const [sel, key] of folds) { const d = $(sel, root); if (d) d.addEventListener("toggle", () => { V[key] = d.open; }); }
  $$("details.pl-pol", root).forEach(d => d.addEventListener("toggle", () => { V.policyItems = { ...(V.policyItems || {}), [d.dataset.pol]: d.open }; }));
  $$("[data-outcome]", root).forEach(c => c.addEventListener("change", () => {
    if (!V.scheme) return;
    setResponse(V.scheme, c.dataset.outcome, { outcome: c.value });
    pushResponse(c.dataset.outcome);
    const row = c.closest(".pl-res"); if (row) row.classList.toggle("is-done", !!c.value);
    // the count in the heading follows without drawing the sheet again (focus stays on the select); the planning
    // count is kept (the planner's second walk: it dropped on the first tick)
    const list = $("#pl-resolve", root), sels = list ? $$(".pl-res-list.is-city [data-outcome]", list) : [];
    const cnt = $("#pl-ss-resolve .arch-s", root);
    if (cnt && sels.length) cnt.textContent = cnt.textContent.replace(/^[^·]*open(, \d+ for planning)?/, resolveCount(sels.filter(b => !b.value).length, sels.length, list.querySelectorAll(".pl-res-list.is-city .is-planning").length));
    setStatus(`${outcomeWord(c.value)}: kept with the scheme in this browser.`, "ok");
  }));
  $$("[data-note]", root).forEach(c => c.addEventListener("change", () => {
    if (!V.scheme) return;
    const id = c.dataset.note;
    setResponse(V.scheme, id, { note: c.value.slice(0, NOTE_MAX) });
    pushResponse(id);
    // a comment of your own emptied is taken off the list
    if (isOwn(id) && !c.value.trim()) { chrome(); setStatus("Your comment was taken off.", "ok"); }
    else setStatus("Comment kept with the scheme in this browser.", "ok");
  }));
  const addT = $("#pl-res-add-t", root), addB = $("#pl-res-add", root);
  if (addT) addT.addEventListener("input", () => { V.ownDraft = addT.value; });
  if (addT && addB) {
    const add = () => {
      const text = addT.value.trim();
      if (!V.scheme) return;
      if (!text) { setStatus("Type the comment first.", "info"); addT.focus(); return; }
      const id = `${OWN}${Date.now().toString(36)}`;
      setResponse(V.scheme, id, { outcome: "", note: text.slice(0, NOTE_MAX) });
      pushResponse(id);
      V.ownDraft = "";
      chrome();
      setStatus("Comment added: it goes into the letter.", "ok");
      const again = $("#pl-res-add-t"); if (again) again.focus();
    };
    addB.addEventListener("click", add);
    addT.addEventListener("keydown", e => { if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) { e.preventDefault(); add(); } });
  }
  $$("[data-own-drop]", root).forEach(b => b.addEventListener("click", () => {
    if (!V.scheme) return;
    setResponse(V.scheme, b.dataset.ownDrop, { outcome: "", note: "" });
    pushResponse(b.dataset.ownDrop);
    chrome();
    setStatus("Your comment was taken off.", "ok");
    const t = $("#pl-res-add-t"); if (t) t.focus();
  }));
  const letterBtn = $("#pl-letter-open", root); if (letterBtn) letterBtn.addEventListener("click", letterDialog);
  const revPick = $("#pl-rev-pick", root); if (revPick) revPick.addEventListener("change", () => { V.revPick = revPick.value; chrome(); });
  const sFile = $("#pl-scheme-file", root), sOpen = $("#pl-scheme-open", root);
  if (sOpen && sFile) sOpen.addEventListener("click", () => { sFile.value = ""; sFile.click(); });
  if (sFile) sFile.addEventListener("change", async () => {
    const f = sFile.files && sFile.files[0];
    if (!f) return;
    let pkg = null;
    try { pkg = JSON.parse(await f.text()); } catch (e) { toast(`${f.name} is not a scheme from First Read.`, true); return; }
    openScheme(pkg, "file");
  });
  $$("[data-scheme-kept]", root).forEach(b => b.addEventListener("click", () => { const x = readBeforeOf(b.dataset.schemeKept); if (x) { V.front = ""; standScheme(x.scheme, "kept"); } }));
  $$("[data-scheme-run]", root).forEach(b => b.addEventListener("click", () => openFromInbox({ run_id: b.dataset.schemeRun })));
  const sDrop = $("#pl-scheme-drop", root);
  if (sDrop) sDrop.addEventListener("click", () => {
    const was = V.scheme && V.scheme.label;
    V.scheme = null; V.schemeWant = false; V.front = ""; keepScheme(null);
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
  const where = V.area ? `${V.area.kind === "corridor" ? "a corridor" : "a block"} of ${n} lots by ${first}` : n > 1 ? `${first} and ${n - 1} more lot${n === 2 ? "" : "s"}` : first;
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
      <figcaption>Seen from the ${h(axoFrom(V.axoAngle || 0))} and above, each lot at the height of the City's 1 m contour nearest it. ${key("pp-k-b", "standing today (2009 footprints)")} ${key("pp-k-z", "envelope as zoned")}${n && (V.tested || own) ? ` ${key("pp-k-t", "envelope tested")}` : ""}. Schematic: each lot's outline shrunk to its plate, at the height allowed.</figcaption></figure>`;
  } else fig = `<p class="pp-none">The drawing is not in hand: zoom the map in until the lots are drawn, then print again.</p>`;
  // the lots by name, up to a page's worth beside the table (with the levies, eight fit); a block's long list is counted,
  // its every lot in the spreadsheet
  const LOTS_PRINTED = n > 10 ? 6 : 10;
  const lotsRows = n ? [...V.chosen.entries()].slice(0, LOTS_PRINTED).map(([id, c]) => { const rl = ((R && R.lots) || []).find(l => l.id === id); return `<li>${h(c.address || "A lot")} <span>${h(c.district || "district not found")} · ${h(fmtNum(Math.round(c.area_m2)))} m²${rl && rl.toa ? ` · TOA tier ${h(rl.toa.tier)}` : ""}</span></li>`; }).join("") + (n > LOTS_PRINTED ? `<li><span>and ${n - LOTS_PRINTED} more: every lot is in the spreadsheet</span></li>` : "") : "";
  const table = R ? resultsTable(R) : "";
  const zoned = !table && A && A.totals ? `<p class="pp-line">In view: ${h(fmtNum(A.totals.lots))} lots, ${h(fmtNum(A.totals.as_zoned.homes))} homes of capacity as zoned, a floor space ratio of ${A.totals.as_zoned.fsr != null ? Number(A.totals.as_zoned.fsr).toFixed(2) : "–"} over the lots.</p>` : "";
  const per = (R || A || {}).persons_per_home;
  const toaLine = R && R.toa && R.toa.read && R.totals.toa
    ? "Transit-oriented tiers are read from each lot's distance to the nearest SkyTrain station, to confirm on the City's TOA map; the minimum is what the City may not refuse in a rezoning, not the zoning in force; a rezoning is still needed. Bus exchanges are not read."
    : "Transit-oriented minimums: none of these lots is within 800 m of a SkyTrain station, or the stations were not read; bus exchanges are not read.";
  const link = n ? scenarioLink({ lots: [...V.chosen.entries()].map(([id, c]) => ({ id, centre: c.centre })), tested: V.tested, tenure: V.tenure, own, r11: V.r11, limits: V.limits, name: V.keepName.trim(), area: V.area, lot_by_lot: V.lotByLot, ...schemeLinkBits() }) : "";
  // the levies in a line: the sum, what it is charged on, and that its rates are to confirm
  const Lv = R && R.levies;
  const levyLine = Lv ? `<p class="pp-line pp-levy"><b>Levies and the amenity charge, a first figure:</b> ${Lv.exempt ? `exempt as social housing (would be ${dollars(Lv.would_be_cad)})` : dollars(Lv.total_cad)} on ${h(fmtNum(Lv.base_m2))} m² at the rates of ${h(Lv.rates_from)}${Lv.acc_cad == null ? ", the amenity cost charge not yet in force" : ""}. Rates read from summaries of the City's bulletins, to confirm with the City.</p>` : "";
  return `<article class="pp" aria-label="The planner's view, for printing">
      <header class="pp-head"><p class="pp-kicker">First Read · for a city planner · ${h(todayISO())}</p><h1>${h(title)}</h1>
        <p class="pp-sub">Read for ${h(tenureWords())} · rules as of ${h(asOf)}${n && V.tested && !own ? ` · ${h(inForceTest() ? `${V.tested} is the zoning in force here` : `${V.tested} is tested, not in force`)}` : ""}</p></header>
      <div class="pp-body">${fig}
        <div class="pp-side">${table || zoned}${R ? toaNote(R) : ""}${levyLine}${lotsRows ? `<h2>The lot${n === 1 ? "" : "s"}</h2><ul class="pp-lots">${lotsRows}</ul>` : ""}${schemePrint()}</div>
      </div>
      <footer class="pp-foot">
        <ol>
          <li>Rules as of ${h(asOf)}. Capacity under the written rules, not a forecast: no lot is assumed to redevelop${V.tested ? `, and ${h(V.tested)} is not a rezoning that staff or Council have supported` : ""}.</li>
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

/* The scheme on the map and the planner's responses, for the printed page (feature 1: "in the link and the PDF"). */
function schemePrint() {
  const S = V.scheme;
  if (!S || !(V.resItems || []).length) return "";
  const resp = responsesOf(S);
  const rows = V.resItems.filter(it => it.planning || it.own || answered(resp[it.id])).map(it => { const r = resp[it.id] || {};
    if (it.own) return `<li><b>${h(it.title)}</b>${r.outcome ? ` (${h(outcomeWord(r.outcome))})` : ""}: ${h(r.note || "")}</li>`;
    return `<li><b>${h(it.title)}</b>: ${h(outcomeWord(r.outcome || ""))}${r.note ? ` · ${h(r.note)}` : ""}</li>`; }).join("");
  return `<h2>${h(S.label)}, your responses</h2><ul class="pp-lots pp-resp">${rows}</ul>${homesPrint(S.homes_brief)}`;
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
/* The same page as a PDF file (8 Dec 2026, the planner's walk: "a one-page PDF of the view… attached to a staff report"):
   the local server prints it with a headless Edge or Chrome (POST api/pdf, as the memo's PDF), from a document that
   carries the page's own styles; where no server can print (the web build, or no browser found) the print dialog opens
   instead, and Save as PDF there makes the same page. */
function pageStyles() {
  let css = "";
  for (const sh of document.styleSheets) {
    let rules;
    try { rules = sh.cssRules; } catch { continue; }       // a sheet from another host (Leaflet's) is not readable
    for (const r of rules || []) css += `${r.cssText}\n`;
  }
  return css;
}
function pdfDocument() {
  const base = location.href.replace(/[?#].*$/, "");
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><base href="${h(base)}"><title>First Read, the planner's view</title>
    <style>${pageStyles()}
    @page { size: letter landscape; margin: 10mm; }</style></head>
    <body class="pl-printing"><div id="pl-print" class="pl-print">${printHtml()}</div></body></html>`;
}
async function pdfView() {
  if (STATIC) { printView(); return; }
  setStatus("Printing the view to a PDF…", "busy");
  try {
    const res = await fetch("api/pdf", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ html: pdfDocument() }) });
    if (!res.ok) throw new Error(res.status === 501 ? "no browser to print with" : `the server answered ${res.status}`);
    const url = URL.createObjectURL(await res.blob());
    const a = document.createElement("a");
    a.href = url; a.download = `first-read-${String(V.tested || "view").toLowerCase().replace(/[^a-z0-9]+/g, "-")}-${todayISO()}.pdf`;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
    setStatus("The view was written to your downloads as a one-page PDF.", "ok");
  } catch (e) {
    setStatus(`The PDF could not be made here (${e.message}); the print dialog opens instead: choose Save as PDF there.`, "info");
    printView();
  }
}

/* The view as a spreadsheet: the figures, each lot as read, the levies, and what the figures are (planner-scenarios.js
   viewSheets). */
function spreadsheetView() {
  const R = V.result;
  if (!R || !R.totals) return;
  downloadView(R, { tested: ownGiven() ? "" : V.tested, own: ownGiven(), testWords: ownGiven() ? `the planner's own envelope, ${ownWords(ownGiven())}` : V.tested ? `${V.tested}${mostOn() ? " at the most it allows" : ""}, tested, not in force` : "the zoning in force",
    tenureWords: tenureWords(), today: todayISO(), chosen: V.chosen, areaWords: V.area ? areaWords(V.area) : "" });
  setStatus("The view was written to your downloads as a spreadsheet: the figures, every lot, and what they are.", "ok");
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
    restoreScheme();      // the scheme on the map at the last visit, with its responses (planner-responses.js)
    let start = HOME;
    try { const kept = JSON.parse(localStorage.getItem(VIEW_KEY) || "null"); if (kept && Number.isFinite(kept.lat) && Number.isFinite(kept.lon)) start = kept; } catch (e) { /* the demo block */ }
    // a scenario a link brought opens on its lots: the first read there chooses them (loadView)
    if (V.link) { start = { lat: V.link.lat, lon: V.link.lon, zoom: 18 }; V.busy = true; }
    else if (V.schemeStart) { start = { ...V.schemeStart, zoom: 18 }; V.schemeStart = null; V.busy = true; }      // a scheme opened before the map stood
    const L = window.L;
    V.map = L.map(box, { zoomControl: true, attributionControl: true, minZoom: 11, maxZoom: 19, zoomSnap: 0.5 }).setView([start.lat, start.lon], start.zoom || HOME.zoom);
    V.map.zoomControl.setPosition("bottomright");
    L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", { maxZoom: 19, attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors · lots, zoning and buildings: City of Vancouver Open Data' }).addTo(V.map);
    V.layers = L.layerGroup().addTo(V.map);
    V.map.on("moveend", () => { clearTimeout(V.timer); V.timer = setTimeout(loadView, 350); });
    // a press while drawing a block or a corridor is one of its points (a lot pressed passes the press on to the map)
    V.map.on("click", e => { if (!V.draw) return; V.draw.pts.push([+e.latlng.lat.toFixed(6), +e.latlng.lng.toFixed(6)]); chrome(); paintMap(); });
    setTimeout(() => { V.map.invalidateSize(); loadView(); }, 60);
    if (!V.scheme) setStatus(V.link ? "Opening the scenario the link names: reading its lots…" : "Drag and zoom the map. Press a lot, or find an address, to choose it; then test a rezoning on what you chose.", "info");
    if (V.goto && !V.link && !V.scheme) goTo();
    // the schemes architects sent to this machine, for the sheet's inbox (the issue chip polls the same list)
    if (!STATIC) api("/api/issues").then(list => { state.issues = list; chrome(); }).catch(() => { /* no inbox without the local server */ });
  } else paint();
}

/* The addresses of the lots chosen on the map, in the order chosen: what another role takes over as its site (roles.js). */
export const chosenAddresses = () => [...V.chosen.values()].map(c => c.address).filter(Boolean);

/* Takes the memo pane for the planner; called when the role is taken and when the page has finished opening. A memo on
   the page keeps the pane (a planner who opens a memo's link reads the memo), unless the person has just chosen to be
   the city planner: then the memo is put away and the map opens (9 Dec 2026, Kai: after an architect's run, choosing
   City planner left the memo on screen, laid out for a reader, and the map never came). The memo stays a run on this
   machine; any other role opens it again from its pickers. */
export function openPlanner({ leaveMemo = false } = {}) {
  if (!isPlanner()) return false;
  if (state.run) {
    if (!leaveMemo) return false;
    state.run = null; state.runStale = null; state.compareRun = null;
    const stamp = $("#stamp-box"); if (stamp) stamp.hidden = true;
    try {
      const q = new URLSearchParams(location.search);
      for (const k of ["run", "compare", "tab"]) q.delete(k);
      history.replaceState(history.state, "", `${location.pathname}${q.toString() ? `?${q}` : ""}${location.hash}`);
    } catch (e) { /* a page without history */ }
    syncRunButton();      // and the Send button with it (issue.js syncIssueButton): no memo, nothing to send
  }
  mount();
  return true;
}
