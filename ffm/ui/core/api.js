/* Two backends, one call. `api` and `postJSON` talk to the local Python server (python -m ffm ui), or, on a static
   host such as GitHub Pages where `python -m ffm pages` set window.FFM_STATIC, to `staticApi`: the data files
   under data/ plus the engine itself running in the browser through Pyodide (core/engine.js). */

import { blobUrl, downloadJSON, fetchJSON, fetchText, todayISO } from "./util.js";
import { STATIC } from "./state.js";
import { engine, loadEngine } from "./engine.js";

export async function api(path, opts = {}) {
  if (STATIC) return staticApi(path, opts);
  const r = await fetch(path.replace(/^\//, ""), opts);
  let body = null;
  try { body = await r.json(); } catch (e) { body = null; }
  if (!r.ok) throw new Error((body && body.error) || `${r.status} ${r.statusText}`);
  return body;
}

export async function postJSON(path, obj) {
  return api(path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(obj) });
}

const browserRuns = new Map();   // runs made in this tab: run_id -> {payload, summary}

async function ledgerOf(runId) {
  if (browserRuns.has(runId)) return browserRuns.get(runId).payload.ledger;
  return fetchJSON(`data/runs/${runId}/ledger.json`);
}

/* The committed runs' listing (data/runs.json, written by pages.py from server.list_runs), fetched once for
   loadStaticRun: a static host's data does not change under an open page. */
let listing = null;
const runListing = () => listing || (listing = fetchJSON("data/runs.json").catch(e => { listing = null; throw e; }));

async function loadStaticRun(runId) {
  if (browserRuns.has(runId)) return browserRuns.get(runId).payload;
  // a base run has no diff.json: ask for it only when the listing says the run has one, so the console shows no 404
  // (16 Nov 2026); a run the listing does not name is asked for as before
  const listed = (await runListing().catch(() => [])).find(r => r.run_id === runId);
  const wantDiff = !listed || !!listed.has_diff;
  const [ledger, massing, svg, diff, proforma, layout] = await Promise.all([
    fetchJSON(`data/runs/${runId}/ledger.json`), fetchJSON(`data/runs/${runId}/massing.json`, true),
    fetchText(`data/runs/${runId}/massing.svg`, true), wantDiff ? fetchJSON(`data/runs/${runId}/diff.json`, true) : null,
    fetchJSON(`data/runs/${runId}/proforma.json`, true), fetchJSON(`data/runs/${runId}/layout.json`, true),
  ]);
  let sheets = null;
  if (layout) {
    const names = ["stacking", "plans", "elevations", "axon", "site-plan"];
    const texts = await Promise.all(names.map(n => fetchText(`data/runs/${runId}/${n}.svg`, true)));
    sheets = Object.fromEntries(names.map((n, i) => [n, texts[i]]).filter(([, t]) => t));
  }
  const base = `data/runs/${runId}`;
  const guidelines = await fetchJSON(`${base}/guidelines.json`, true);
  return { run_id: runId, folder: runId.split("/")[1], folder_abs: null, as_of: ledger.run.as_of, stamp: ledger.run.stamp.stamp,
           ledger, massing, svg, diff, proforma, layout, sheets, guidelines, massing_note: null, revit: null, files: {},
           downloads: { html: `${base}/memo.html`, md: `${base}/memo.md`, massing: massing ? `${base}/massing.json` : null } };
}

/* OpenStreetMap's sidewalks in a lookup (the twins of lookup.py SIDEWALK_WAIT_S, SIDEWALK_SKIP_S): waited for this long
   past the City's records, and after a failure or a wait run out not asked again in this browser for a day. */
const WALKS_WAIT_MS = 4000, WALKS_SKIP_MS = 24 * 3600 * 1000, WALKS_FAILED_KEY = "ffm.osm.walks.failed";
function walksFailedLately() {
  try { return Date.now() - Number(localStorage.getItem(WALKS_FAILED_KEY) || 0) < WALKS_SKIP_MS; } catch (e) { return false; }
}
function walksFailed() {
  try { localStorage.setItem(WALKS_FAILED_KEY, String(Date.now())); } catch (e) { /* storage off: asked again next time */ }
}

/* On the web the browser fetches the point and the City's records itself (both sources allow it) and the engine
   assembles the site from them, as lookup.py does on the local server. */
async function staticLookup(q, siteId = null) {
  const byId = siteId != null && String(siteId).trim() !== "";
  if (!byId && (!q || q.trim().length < 4)) throw new Error("Give an address to look up.");
  await loadEngine();
  const cov = (ds, params) => fetch(`https://opendata.vancouver.ca/api/explore/v2.1/catalog/datasets/${ds}/records?${new URLSearchParams(params)}`).then(r => r.ok ? r.json() : { results: [] }).then(j => j.results || []);
  // the point: the City's own address list first (exact, and it names the parcel), Nominatim within Metro Vancouver
  // otherwise, preferring a building over a street
  let lat, lon, display, parcels;
  const parsed = byId ? {} : JSON.parse(engine.parseAddress(q.trim()));
  let found = null;
  if (byId) {
    // a neighbour pressed on the map (5 Dec 2026, as lookup.lookup's site_id): the City's parcel of that id, its centre
    // the point and its own civic number the address
    const id = String(siteId).trim();
    if (!/^[A-Za-z0-9._-]{1,40}$/.test(id)) throw new Error("That is not a parcel id the City's data uses.");
    parcels = await cov("property-parcel-polygons", { where: `site_id="${id}"`, limit: "3" });
    const at = parcels.length ? JSON.parse(engine.parcelCenter(JSON.stringify(parcels), "")) : null;
    if (!at) throw new Error(`The City's parcel data has no lot ${id} with an outline.`);
    [lat, lon] = at;
    q = JSON.parse(engine.civicAddress(String(parcels[0].civic_number || ""), String(parcels[0].streetname || ""))) || `lot ${id}`;
    display = `${q}, Vancouver, BC (City of Vancouver property parcel ${id}, chosen on the map)`;
  } else if (parsed.civic_number && parsed.like) {
    const rows = await cov("property-addresses", { where: `civic_number=${parsed.civic_number} AND std_street like "${parsed.like.replace(/"/g, "")}%"`, limit: "10" });
    const exact = parsed.suffix ? rows.filter(r => String(r.std_street || "").toUpperCase() === parsed.street) : [];
    found = (exact.length ? exact : rows)[0] || null;
  }
  if (byId) {
    /* the point and the parcel are found above */
  } else if (found && found.geo_point_2d && found.geo_point_2d.lat != null) {
    lat = Number(found.geo_point_2d.lat); lon = Number(found.geo_point_2d.lon);
    display = `${JSON.parse(engine.civicAddress(String(found.civic_number), String(found.std_street)))}, Vancouver, BC (City of Vancouver property address${found.geo_local_area ? `, ${found.geo_local_area}` : ""})`;
    parcels = found.site_id ? await cov("property-parcel-polygons", { where: `site_id="${found.site_id}"`, limit: "3" }) : [];
    if (!parcels.length) parcels = await cov("property-parcel-polygons", { where: `within_distance(geom, geom'POINT(${lon} ${lat})', 15m)`, limit: "5" });
  } else {
    const tries = /vancouver/i.test(q) ? [q.trim()] : [q.trim(), q.trim().replace(/[ ,]+$/, "") + ", Vancouver, BC"];
    let geo = [];
    for (const t of tries) {
      geo = await (await fetch(`https://nominatim.openstreetmap.org/search?${new URLSearchParams({ q: t, format: "jsonv2", limit: "5", countrycodes: "ca", viewbox: "-123.45,49.00,-122.40,49.45", bounded: "1" })}`, { headers: { Accept: "application/json" } })).json();
      if (geo.length) break;
    }
    if (!geo.length) throw new Error(`Nothing in Metro Vancouver matched "${q}"; try the civic number, the street and its suffix (998 E 19th Ave).`);
    const best = (parsed.civic_number && geo.find(r => String(r.display_name || "").startsWith(`${parsed.civic_number},`))) || geo[0];
    lat = Number(best.lat); lon = Number(best.lon); display = best.display_name || "";
    parcels = await cov("property-parcel-polygons", { where: `within_distance(geom, geom'POINT(${lon} ${lat})', 15m)`, limit: "5" });
  }
  // once the parcel is known, the City's records are asked together, not one after another (9 Dec 2026: six requests in
  // a row before the surroundings were asked); each is awaited where it is used, below
  const zoningP = cov("zoning-districts-and-labels", { where: `within_distance(geom, geom'POINT(${lon} ${lat})', 3m)`, limit: "3" });
  zoningP.catch(() => { /* thrown where it is awaited, below */ });
  // the surroundings around the parcel's centre: the City's streets, lanes, 2009 building footprints and public trees
  // (quick requests, paged by a hundred), else the Overpass API as python -m ffm context queries it; if
  // neither answers, the site still comes back, without its context
  const radius = 120;
  const pc = JSON.parse(engine.parcelCenter(JSON.stringify(parcels), q.trim()));
  const c = pc || [lat, lon];
  // as lookup.py (25 Nov 2026): the district at the parcel's centre, the SkyTrain stations for a transit tier, and the
  // City's numbers near one its list lacks, so the nearest on the street is named and a far "nearest" parcel refused;
  // one that fails leaves the site without it
  let nw = null;
  try { nw = JSON.parse(engine.nearestWhere(q.trim())); } catch (e) { /* no numbers near it are asked */ }
  const asked = [
    pc ? ["zoning_centre", cov("zoning-districts-and-labels", { where: `within_distance(geom, geom'POINT(${pc[1]} ${pc[0]})', 3m)`, limit: "3" })] : null,
    // the City's local area there, for the Downtown Eastside Plan (9 Dec 2026; lookup.dtes_plan_why)
    ["local_area", cov("local-area-boundary", { where: `within_distance(geom, geom'POINT(${c[1]} ${c[0]})', 1m)`, limit: "2" })],
    ["stations", cov("rapid-transit-stations", { limit: "100" })],
    !found && !byId && nw ? ["nearest_rows", cov("property-addresses", { where: nw, limit: "100" })] : null,
  ].filter(Boolean);
  const extrasP = Promise.allSettled(asked.map(([, p]) => p));
  const within = async ds => {
    const out = [];
    for (let page = 0; page < 4; page++) {
      const r = await fetch(`https://opendata.vancouver.ca/api/explore/v2.1/catalog/datasets/${ds}/records?${new URLSearchParams({ where: `within_distance(geom, geom'POINT(${c[1]} ${c[0]})', ${radius}m)`, limit: "100", offset: String(page * 100) })}`);
      if (!r.ok) break;
      const j = await r.json();
      out.push(...(j.results || []));
      if ((j.results || []).length < 100 || out.length >= (j.total_count || 0)) break;
    }
    return out;
  };
  let elements = null, source = "osm", query = "";
  // OpenStreetMap's mapped sidewalks beside the City's (9 Dec 2026, as lookup.py): asked at once, and a failure leaves
  // the City's sidewalk inventory alone. Waited for WALKS_WAIT_MS past the City's records, no longer; a failure or a
  // wait run out is kept in this browser, and for WALKS_SKIP_MS they are not asked (9 Dec 2026, Kai: "still very slow
  // at reading the site": every lookup waited the full 25 s for a server that refused this network)
  const skipWalks = walksFailedLately();
  const walksCtl = new AbortController();
  const mappedWalks = skipWalks ? Promise.resolve(null) : (async () => {
    const timer = setTimeout(() => walksCtl.abort(), 25000);
    try {
      const ov = `[out:json][timeout:20];way(around:${radius},${c[0].toFixed(6)},${c[1].toFixed(6)})["footway"="sidewalk"];out tags geom;`;
      const r = await fetch("https://overpass-api.de/api/interpreter", { method: "POST", body: "data=" + encodeURIComponent(ov), headers: { "Content-Type": "application/x-www-form-urlencoded" }, signal: walksCtl.signal });
      if (!r.ok) { walksFailed(); return null; }
      return ((await r.json()).elements || []).filter(e => e.type === "way" && (e.tags || {}).footway === "sidewalk");
    } catch (e) { walksFailed(); return null; } finally { clearTimeout(timer); }
  })();
  try {
    const [streets, buildings, trees, lanes, walks] = await Promise.all([within("public-streets"), within("building-footprints-2009"), within("public-trees"), within("lanes"), within("sidewalk-condition-rating").catch(() => [])]);
    if (streets.length) {
      elements = JSON.parse(engine.cityElements(JSON.stringify(streets), JSON.stringify(buildings), JSON.stringify(trees), JSON.stringify(lanes), JSON.stringify(walks)));
      source = "city";
      query = `City of Vancouver Open Data within ${radius} m: ${streets.length} streets, ${buildings.length} buildings, ${trees.length} trees, ${walks.length} sidewalks`;
      const mapped = await Promise.race([mappedWalks, new Promise(res => setTimeout(() => res(undefined), WALKS_WAIT_MS))]);
      if (mapped === undefined) walksCtl.abort();      // too slow: given up, and kept as a failure
      if (mapped) { elements = elements.concat(mapped); query += `; OpenStreetMap: ${mapped.length} mapped sidewalks`; }
      else query += skipWalks ? "; OpenStreetMap's sidewalks not asked (a request failed in the last day)" : "; OpenStreetMap's sidewalks not fetched";
    }
  } catch (e) { elements = null; }
  if (!elements) {
    const ov = `[out:json][timeout:60];(way(around:${radius},${c[0].toFixed(6)},${c[1].toFixed(6)})["highway"];way(around:${radius},${c[0].toFixed(6)},${c[1].toFixed(6)})["building"];node(around:${radius},${c[0].toFixed(6)},${c[1].toFixed(6)})["natural"="tree"];);out tags geom;`;
    try {
      const r = await fetch("https://overpass-api.de/api/interpreter", { method: "POST", body: "data=" + encodeURIComponent(ov), headers: { "Content-Type": "application/x-www-form-urlencoded" } });
      if (r.ok) { elements = (await r.json()).elements || []; query = ov; }
    } catch (e) { elements = null; }
  }
  const extra = {};
  (await extrasP).forEach((r, i) => { if (r.status === "fulfilled") extra[asked[i][0]] = r.value; });
  const zoning = await zoningP;
  const res = JSON.parse(engine.lookupAssembleFrom(q.trim(), lat, lon, display, JSON.stringify(zoning), JSON.stringify(parcels), elements ? JSON.stringify(elements) : "", radius, query, source, JSON.stringify(extra)));
  if (!elements) res.site.notes += " The context could not be fetched in the browser; the plan draws a schematic context.";
  return res;
}

/* An area on the web (1 Dec 2026, the planner's flow): the browser finds the point and fetches the City's parcels,
   zoning and building footprints around it itself, as ffm.area.fetch does on the local server. */
const COV = ds => `https://opendata.vancouver.ca/api/explore/v2.1/catalog/datasets/${ds}/records`;

/* The lot's PID and legal description from the City's open data, for the pre-application package (9 Dec 2026, Kai:
   "you should locate and find the PID/legal description"): each parcel of the site (an assembly's every lot) by its
   parcel id to its tax coordinate in `property-parcel-polygons`, then the latest year's land titles at that coordinate
   in `property-tax-report`. Only the parcel ids and coordinates are sent, and only the title fields are asked for: the
   report also holds assessed values, which the package never prints. Resolves with {text, year, lots}, or null where the
   records give none; throws where the City could not be reached. */
const LEGAL_FIELDS = "pid,legal_type,land_coordinate,lot,block,plan,district_lot,narrative_legal_line1,narrative_legal_line2,narrative_legal_line3,narrative_legal_line4,narrative_legal_line5,report_year";
export async function cityLegal(site) {
  const ids = [...new Set([((site.parcel || {}).site_id), ...(((site.assembly || {}).lots) || []).map(l => l && (l.site_id || (l.parcel || {}).site_id))]
    .filter(Boolean).map(String).filter(x => /^[\w-]{1,24}$/.test(x)))];
  if (!ids.length) return null;
  const ask = async (ds, where, select, extra = {}) => {
    const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 15000);
    try {
      const r = await fetch(`${COV(ds)}?${new URLSearchParams({ where, select, limit: "100", ...extra })}`, { signal: ctl.signal });
      if (!r.ok) throw new Error(`the City's ${ds} answered ${r.status}`);
      return (await r.json()).results || [];
    } finally { clearTimeout(t); }
  };
  const quoted = xs => xs.map(x => `"${x}"`).join(",");
  const parcels = await ask("property-parcel-polygons", `site_id in (${quoted(ids)})`, "site_id,tax_coord");
  const coords = [...new Set(parcels.map(p => String(p.tax_coord || "")).filter(x => /^\w{1,16}$/.test(x)))];
  if (!coords.length) return null;
  const rows = await ask("property-tax-report", `land_coordinate in (${quoted(coords)})`, LEGAL_FIELDS, { order_by: "report_year desc" });
  const lots = [];
  let year = "";
  for (const c of coords) {
    const here = rows.filter(r => String(r.land_coordinate) === c);
    if (!here.length) continue;
    const latest = here.reduce((y, r) => (String(r.report_year) > y ? String(r.report_year) : y), "");
    const now = here.filter(r => String(r.report_year) === latest);
    year = latest > year ? latest : year;
    const land = now.filter(r => r.legal_type === "LAND" && r.pid);
    const seen = new Set();
    for (const r of land) { if (seen.has(r.pid)) continue; seen.add(r.pid); lots.push(`PID ${r.pid}: ${legalWords(r)}`); }
    // a strata building: one title a home, so the strata plan names the lot
    const strata = now.filter(r => r.legal_type === "STRATA");
    if (!land.length && strata.length) {
      const plans = [...new Set(strata.map(r => r.plan).filter(Boolean))];
      lots.push(`${plans.length ? `Strata Plan ${plans.join(", ")}` : "A strata plan"} (${strata.length} strata lots, each with its own PID)`);
    }
  }
  return lots.length ? { text: lots.join("; "), year, lots: lots.length } : null;
}

/* A land title's legal description in the usual order (Lot, Block, District Lot, Group, District, Plan), from the
   report's own fields; its narrative lines (fixed-width pieces of one sentence) only where the fields are empty. */
export function legalWords(r) {
  const nar = [1, 2, 3, 4, 5].map(i => r[`narrative_legal_line${i}`] || "").join("");
  const grp = /GROUP\s*(\d+)/i.exec(nar);
  const parts = [r.lot && `Lot ${r.lot}`, r.block && `Block ${r.block}`, r.district_lot && `District Lot ${r.district_lot}`,
    grp && `Group ${grp[1]}`, /NWD/.test(nar) && "New Westminster District", r.plan && `Plan ${r.plan}`].filter(Boolean);
  return parts.length ? parts.join(", ") : nar.replace(/\s+/g, " ").trim();
}

/* Where an address is: the City's address list first, Nominatim within Metro Vancouver otherwise. */
async function staticGeocode(q) {
  if (!q || q.trim().length < 4) throw new Error("Give an address: a number and a street.");
  await loadEngine();
  const parsed = JSON.parse(engine.parseAddress(q.trim()));
  if (parsed.civic_number && parsed.like) {
    const j = await fetch(`${COV("property-addresses")}?${new URLSearchParams({ where: `civic_number=${parsed.civic_number} AND std_street like "${parsed.like.replace(/"/g, "")}%"`, limit: "10" })}`).then(r => r.ok ? r.json() : { results: [] });
    const f = (j.results || [])[0];
    if (f && f.geo_point_2d) return { lat: Number(f.geo_point_2d.lat), lon: Number(f.geo_point_2d.lon), display: `${JSON.parse(engine.civicAddress(String(f.civic_number), String(f.std_street)))}, Vancouver, BC` };
  }
  const geo = await (await fetch(`https://nominatim.openstreetmap.org/search?${new URLSearchParams({ q: /vancouver/i.test(q) ? q.trim() : `${q.trim()}, Vancouver, BC`, format: "jsonv2", limit: "3", countrycodes: "ca", viewbox: "-123.45,49.00,-122.40,49.45", bounded: "1" })}`, { headers: { Accept: "application/json" } })).json();
  if (!geo.length) throw new Error(`Nothing in Vancouver matched "${q}"; try the civic number, the street and its suffix.`);
  return { lat: Number(geo[0].lat), lon: Number(geo[0].lon), display: geo[0].display_name || q.trim() };
}

/* The zoning districts around a point, as outlines for a map (as ffm.area.zoning_around). */
async function staticZoning(lat, lon, radius) {
  const r = Math.max(100, Math.min(Number(radius) || 800, 3000));
  const j = await fetch(`${COV("zoning-districts-and-labels")}?${new URLSearchParams({ where: `within_distance(geom, geom'POINT(${lon} ${lat})', ${Math.round(r)}m)`, limit: "100" })}`).then(x => x.ok ? x.json() : { results: [] });
  const districts = [];
  for (const z of j.results || []) {
    const g = (z.geom && z.geom.geometry) || {};
    const rings = g.type === "MultiPolygon" ? (g.coordinates || []).map(p => p[0]) : (g.coordinates || []).slice(0, 1);
    if (rings.length) districts.push({ district: z.zoning_district || null, cd1: z.cd_1_number || null, rings });
  }
  return { districts, stations: await staticStations() };
}

async function staticAreaFetch(q, radius, atLat = null, atLon = null) {
  const base = COV;
  let lat = atLat, lon = atLon, display = "";
  if (lat == null || lon == null) ({ lat, lon, display } = await staticGeocode(q));
  const r = Math.max(30, Math.min(Number(radius) || 100, 250));
  const within = async (ds, rr, pages) => {
    const out = [];
    for (let page = 0; page < pages; page++) {
      const res = await fetch(`${base(ds)}?${new URLSearchParams({ where: `within_distance(geom, geom'POINT(${lon} ${lat})', ${Math.round(rr)}m)`, limit: "100", offset: String(page * 100) })}`);
      if (!res.ok) break;
      const j = await res.json();
      out.push(...(j.results || []));
      if ((j.results || []).length < 100 || out.length >= (j.total_count || 0)) break;
    }
    return out;
  };
  const [parcels, zoning, buildings, streetRows, contourRows, treeRows, walkRows] = await Promise.all([within("property-parcel-polygons", r, 3), within("zoning-districts-and-labels", r + 60, 1), within("building-footprints-2009", r, 4),
    within("public-streets", r + 40, 1).catch(() => []), within("elevation-contour-lines-1-metre-contours", r + 40, 1).catch(() => []), within("public-trees", r + 20, 5).catch(() => []),
    within("sidewalk-condition-rating", r + 20, 3).catch(() => [])]);
  // as ffm.area.sidewalks_from: a line for each side of a block, a part a line where a record has several
  const sidewalks = [];
  for (const s of walkRows) {
    const g = (s.geom && s.geom.geometry) || {};
    for (const part of g.type === "MultiLineString" ? (g.coordinates || []) : [g.coordinates || []]) {
      if ((part || []).length >= 2) sidewalks.push({ block: String(s.hundred_block || "").trim() || null, rating: s.sidewalk_condition_index_rating || null, points: part });
    }
  }
  // as ffm.area.trees_from: the City's street and park trees as points
  const trees = [];
  for (const t of treeRows) {
    const c = (t.geom && t.geom.geometry && t.geom.geometry.coordinates) || [];
    if (c.length < 2) continue;
    const name = String(t.common_name || "").split(/\s+/).filter(Boolean).map(w => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase()).join(" ");
    trees.push({ point: [c[0], c[1]], height_m: typeof t.height_m === "number" && t.height_m > 0 ? t.height_m : null,
      diameter_cm: typeof t.diameter_cm === "number" ? t.diameter_cm : null, name: !name || name.toLowerCase() === "none" ? null : name });
  }
  // as ffm.area.streets_from and clip_contours: named street lines, and only the runs of each city-long contour that
  // fall inside the radius
  const lineOf = rec => { const g = (rec.geom && rec.geom.geometry) || {}; return g.type === "MultiLineString" ? (g.coordinates || []).flat() : (g.coordinates || []); };
  const streets = [];
  for (const s of streetRows) {
    const pts = lineOf(s);
    if (pts.length < 2) continue;
    const use = String(s.streetuse || "").trim().toLowerCase();
    const words = String(s.hblock || "").split(/\s+/).filter(Boolean);
    while (words.length && /^[\d-]+$/.test(words[0])) words.shift();
    const civic = words.length ? JSON.parse(engine ? engine.civicAddress("0", words.join(" ")) : JSON.stringify("")) : "";
    streets.push({ name: use === "lane" ? "" : String(civic).replace(/^0 /, ""), use: use || null, points: pts });
  }
  const mLat = 111132.954, mLon = 111412.84 * Math.cos(lat * Math.PI / 180), rr = (r + 40) * (r + 40);
  const contours = [];
  for (const c of contourRows) {
    if (typeof c.elevation !== "number") continue;
    let run = [];
    const flush = () => { if (run.length >= 2) contours.push({ elevation_m: c.elevation, points: run }); run = []; };
    for (const p of lineOf(c)) {
      const x = (p[0] - lon) * mLon, y = (p[1] - lat) * mLat;
      if (x * x + y * y <= rr) run.push(p); else flush();
    }
    flush();
  }
  return { center: { lat, lon }, radius_m: r, parcels, zoning, buildings, streets, contours, trees, sidewalks, stations: await staticStations(), address: display };
}

/* The parcels that share a lot line with a site (5 Dec 2026, as server.do_neighbours): the browser asks the City for
   the parcels and districts round it, and the engine keeps the ones that adjoin. */
async function staticNeighbours(site) {
  await loadEngine();
  const reach = JSON.parse(engine.neighboursReach(JSON.stringify(site || {})));
  if (!reach) return { neighbours: [], reach_m: null };
  const [lat, lon, r] = reach;
  const [parcels, zoning] = await Promise.all([cityWithin("property-parcel-polygons", lat, lon, r, 3), cityWithin("zoning-districts-and-labels", lat, lon, r + 40, 1).catch(() => null)]);
  return { neighbours: JSON.parse(engine.neighbours(JSON.stringify(site), JSON.stringify(parcels), zoning ? JSON.stringify(zoning) : "")), reach_m: r };
}

/* A dataset's records within a radius of a point, a hundred a page; a refused first page is an error. */
async function cityWithin(ds, lat, lon, rr, pages) {
  const out = [];
  for (let page = 0; page < pages; page++) {
    const res = await fetch(`${COV(ds)}?${new URLSearchParams({ where: `within_distance(geom, geom'POINT(${lon} ${lat})', ${Math.round(rr)}m)`, limit: "100", offset: String(page * 100) })}`);
    if (!res.ok) { if (page === 0) throw new Error(`the City's parcel data answered ${res.status}`); break; }
    const j = await res.json();
    out.push(...(j.results || []));
    if ((j.results || []).length < 100 || out.length >= (j.total_count || 0)) break;
  }
  return out;
}

/* The parcels round a point on stop 01's map (5 Dec 2026, as server.do_lots): the browser asks the City for the
   parcels and districts there, and the engine shapes them into lots to press. */
async function staticLots(lat, lon, radius) {
  if (!(lat > 48.9 && lat < 49.6 && lon > -123.6 && lon < -122.4)) throw new Error("That point is not in Metro Vancouver; the City's parcels are read only there.");
  const r = Math.max(30, Math.min(Number(radius) || 150, 200));
  await loadEngine();
  const [parcels, zoning] = await Promise.all([cityWithin("property-parcel-polygons", lat, lon, r, 4), cityWithin("zoning-districts-and-labels", lat, lon, r + 40, 1).catch(() => null)]);
  return { lots: JSON.parse(engine.lotsNear(lat, lon, JSON.stringify(parcels), zoning ? JSON.stringify(zoning) : "")), center: { lat, lon }, radius_m: r };
}

/* The City's SkyTrain stations, once a visit (as ffm.area.stations_fetch): each lot's transit-oriented tier is read
   from them, and the map draws their rings. null when the City's data does not answer: the tiers then go unread, and
   the engine's notes say so. */
let stationsKept = null;
async function staticStations() {
  if (stationsKept) return stationsKept;
  try {
    const j = await fetch(`${COV("rapid-transit-stations")}?${new URLSearchParams({ limit: "100" })}`).then(x => (x.ok ? x.json() : null));
    stationsKept = j && (j.results || []).length ? j.results : null;
  } catch (e) { stationsKept = null; }
  return stationsKept;
}

async function staticRun(body, keep = true) {
  await loadEngine();
  let site = body.site, option = body.option;
  if (typeof site === "string") site = await fetchJSON(`data/sites/${site}.json`);
  if (typeof option === "string") option = await fetchJSON(`data/options/${option}.json`);
  const prev = body.previous_run ? await ledgerOf(body.previous_run) : null;
  const out = JSON.parse(engine.run(JSON.stringify(site), JSON.stringify(option), body.as_of || todayISO(), prev ? JSON.stringify(prev) : ""));
  const now = new Date();
  const folder = `browser-${now.toTimeString().slice(0, 8).replace(/:/g, "-")}`;
  const siteId = site.id || "site";
  const runId = `${siteId}/${folder}`;
  const L = out.ledger, ans = L.summary.answers;
  const payload = { run_id: runId, folder, folder_abs: null, as_of: L.run.as_of, stamp: L.run.stamp.stamp,
    ledger: L, massing: out.massing, svg: out.svg, diff: out.diff, proforma: out.proforma, layout: out.layout, sheets: out.sheets, guidelines: out.guidelines || null, cohousing: out.cohousing || null, massing_note: out.massing_note, revit: null, files: {}, in_browser: true,
    downloads: { html: blobUrl(out.memo_html, "text/html"), md: blobUrl(out.memo_md, "text/markdown"),
                 massing: out.massing ? blobUrl(JSON.stringify(out.massing, null, 2), "application/json") : null } };
  const summary = { run_id: runId, folder, folder_abs: null, as_of: L.run.as_of, stamp: L.run.stamp.stamp, option_id: L.run.option_id,
    // local time, as the server writes it and the folder names it (24 Nov 2026: this one was UTC)
    option_name: (L.inputs.option || {}).name, written: new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().slice(0, 19),
    verdicts: { outright: ans.allowed.outright.verdict, by_rezoning: ans.allowed.by_rezoning.verdict, funded: ans.funded.verdict },
    has_diff: !!out.diff, has_massing: !!out.massing, revit: null };
  // whose draft it is, as a run made through the server says (26 Nov 2026: the web build's drafts stayed unnamed)
  const madeBy = String((body && body.made_by) || "").trim().slice(0, 80);
  if (madeBy) { payload.made_by = madeBy; summary.made_by = madeBy; }
  // a memo sent as a link is read, not kept: it joins no run list and takes no draft name (send.js)
  if (keep) browserRuns.set(runId, { payload, summary });
  return payload;
}

async function staticApi(path, opts) {
  const u = new URL(path, "http://static.local/");
  const p = u.pathname, q = u.searchParams;
  const method = (opts.method || "GET").toUpperCase();
  const body = opts.body ? JSON.parse(opts.body) : null;
  let m;
  if (method === "GET") {
    if (p === "/api/rules") return fetchJSON("data/rules.json");
    // no server holds a key on the web; a person's own key, kept in this browser, calls the API from the page
    if (p === "/api/capabilities") return { claude: false, model: CLAUDE_MODEL, static: true, accepts_key: true, writes_rules: false };
    if (p === "/api/sites") return fetchJSON("data/sites.json");
    if ((m = p.match(/^\/api\/sites\/([^/]+)$/))) return fetchJSON(`data/sites/${decodeURIComponent(m[1])}.json`);
    if (p === "/api/options") {
      // only the asked site's options, as the local server answers (17 Nov 2026); pages.py writes each option's site
      const site = q.get("site") || "";
      const all = await fetchJSON("data/options.json");
      const ownerOf = o => o.site !== undefined ? o.site : (o.id === site || o.id.startsWith(site + "-") ? site : null);
      return all.filter(o => site && ownerOf(o) === site).map(o => ({ ...o, for_site: true })).sort((a, b) => a.id.localeCompare(b.id));
    }
    if ((m = p.match(/^\/api\/options\/([^/]+)$/))) return fetchJSON(`data/options/${decodeURIComponent(m[1])}.json`);
    if (p === "/api/runs") {
      const site = q.get("site");
      const mine = [...browserRuns.values()].map(r => r.summary).reverse();
      const all = await fetchJSON("data/runs.json");
      return mine.concat(all).filter(r => !site || r.run_id.startsWith(site + "/"));
    }
    if (p === "/api/diff") {
      const [a, b] = await Promise.all([ledgerOf(q.get("from")), ledgerOf(q.get("to"))]);
      await loadEngine();
      return { ...JSON.parse(engine.diff(JSON.stringify(a), JSON.stringify(b))), from_run: q.get("from"), to_run: q.get("to") };
    }
    if ((m = p.match(/^\/api\/runs\/([^/]+)\/([^/]+)$/))) return loadStaticRun(`${decodeURIComponent(m[1])}/${decodeURIComponent(m[2])}`);
    if ((m = p.match(/^\/api\/runs\/([^/]+)\/([^/]+)\/([^/]+)$/))) {
      const id = `${m[1]}/${m[2]}`;
      if (browserRuns.has(id)) throw new Error("A browser run keeps no files on disk.");
      return fetchJSON(`data/runs/${id}/${m[3]}`);
    }
    if (p === "/api/issues") return [];   // issues live beside the runs on the local server
    if (p === "/api/lookup") return staticLookup(q.get("q") || "", q.get("site_id"));
    if (p === "/api/lots") return staticLots(Number(q.get("lat")), Number(q.get("lon")), q.get("radius"));
    if (p === "/api/area") return staticAreaFetch(q.get("q") || "", q.get("radius"), q.get("lat") ? Number(q.get("lat")) : null, q.get("lon") ? Number(q.get("lon")) : null);
    if (p === "/api/geocode") return staticGeocode(q.get("q") || "");
    if (p === "/api/area/zoning") return staticZoning(Number(q.get("lat")), Number(q.get("lon")), q.get("radius"));
    throw new Error(`The web version has no route for ${p}.`);
  }
  if (p === "/api/run") return staticRun(body);
  if (p === "/api/read") return staticRun(body, false);
  if (p === "/api/suggest") { await loadEngine(); return JSON.parse(engine.suggest(JSON.stringify(body.site), JSON.stringify(body.programs || []), body.as_of || todayISO(), body.candidate || "funder-ready", body.mix_shares ? JSON.stringify(body.mix_shares) : "", body.fixed ? JSON.stringify(body.fixed) : "")); }
  if (p === "/api/layout") { await loadEngine(); return JSON.parse(engine.layout(JSON.stringify(body.site), JSON.stringify(body.option), body.as_of || todayISO())); }
  if (p === "/api/read-design") { await loadEngine(); return JSON.parse(engine.readDesign(JSON.stringify(body.site), body.as_of || todayISO(), body.design ? JSON.stringify(body.design) : "")); }
  if (p === "/api/read-site") { await loadEngine(); return JSON.parse(engine.readSite(JSON.stringify(body.site), body.as_of || todayISO())); }
  if (p === "/api/assemble") {
    await loadEngine();
    const res = JSON.parse(engine.assemble(JSON.stringify(body.sites || [])));
    if (res.error) throw new Error(res.error);
    return res;
  }
  if (p === "/api/neighbours") return staticNeighbours(body && body.site);
  if (p === "/api/area/read") {
    await loadEngine();
    const res = JSON.parse(engine.areaRead(JSON.stringify({ ...body, as_of: body.as_of || todayISO() })));
    if (res.error) throw new Error(res.error);
    return res;
  }
  if (p === "/api/cohousing") { await loadEngine(); return JSON.parse(engine.cohousing(JSON.stringify(body.site), JSON.stringify(body.option || {}), body.as_of || todayISO())); }
  if (p === "/api/package") { await loadEngine(); return JSON.parse(engine.pack(JSON.stringify(body))); }
  if (/^\/api\/runs\/[^/]+\/[^/]+\/issue$/.test(p)) throw new Error("Issuing a run to another reader needs the local server (python -m ffm ui).");
  if (p === "/api/options" || p === "/api/sites") { downloadJSON(body, `${body.id}.json`); return { id: body.id, file: `${body.id}.json`, downloaded: true }; }
  if (/^\/api\/runs\/[^/]+\/[^/]+\/memo$/.test(p)) return { revit: null };
  throw new Error(`The web version has no route for ${method} ${p}.`);
}

/* The model the page asks for when it calls Claude itself (claude.js, on the web); the web version's capabilities
   answer names it too. */
export const CLAUDE_MODEL = "claude-sonnet-5-5";
