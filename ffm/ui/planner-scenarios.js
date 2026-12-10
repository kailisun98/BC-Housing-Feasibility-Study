/* The city planner's kept scenarios (1 Dec 2026, Kai: "Planner scenarios next"): a rezoning tested on some lots is
   kept under a name, the kept ones are set side by side in the sheet, and the comparison is written out as a file.

   A kept scenario is a record of what the engine read on the day it was kept: the lots, the district or the planner's
   own envelope, the tenure, the totals as zoned and as tested, and the engine's own notes. Nothing here works a figure
   out; opening one puts its lots and its test back on the drawing, where the engine reads it again. They are kept in
   this browser (localStorage), like the name and the map's view: no account, and nothing leaves the machine. */

import { blobUrl, fmtNum, h } from "./core/util.js";
import { downloadWorkbook } from "./xlsx.js";

const KEY = "ffm.planner.scenarios";
export const KEPT_MAX = 12;

export const signed = (n, digits = 0) => (n == null ? "" : `${n > 0 ? "+" : n < 0 ? "−" : ""}${fmtNum(Math.abs(digits ? Math.round(n * 10 ** digits) / 10 ** digits : Math.round(n)))}`);
const fsr = v => (v != null ? Number(v).toFixed(2) : "");
const plural = (n, one, many) => `${n} ${n === 1 ? one : many || one + "s"}`;

export function kept() {
  try {
    const list = JSON.parse(localStorage.getItem(KEY) || "[]");
    return Array.isArray(list) ? list.filter(s => s && s.id && s.totals && s.totals.scenario) : [];
  } catch (e) { return []; }
}

function save(list) {
  try { localStorage.setItem(KEY, JSON.stringify(list)); return true; } catch (e) { return false; }
}

/* The R1-1 configuration a planner tested (8 Dec 2026, the architect's R1-1 forms in the planner), in a few words, and
   in and out of a link. Only the keys the engine reads (area.R11_PLANNER_ASKS) travel. */
export const R11_KEYS = ["scheme", "courtyard_m", "rear_depth_m", "units", "ground", "access"];
const R11_FORM = { single: "one building", courtyard: "front and rear buildings round a courtyard", side_by_side: "two buildings side by side" };
const R11_GROUND = { collective: "a shared room at grade", grocery: "a grocery at grade", daycare: "a day care at grade" };
export function r11Clean(r) {
  const out = {};
  for (const k of R11_KEYS) if (r && r[k] != null && r[k] !== "") out[k] = r[k];
  return Object.keys(out).length ? out : null;
}
export function r11Words(r) {
  r = r11Clean(r);
  if (!r) return "";
  const bits = [R11_FORM[r.scheme] || R11_FORM.single];
  if (r.scheme === "courtyard" && r.courtyard_m) bits.push(`a ${r.courtyard_m} m courtyard`);
  if (r.scheme === "courtyard" && r.rear_depth_m) bits.push(`a ${r.rear_depth_m} m deep rear building`);
  if (r.units) bits.push(`${r.units} homes a lot`);
  if (R11_GROUND[r.ground]) bits.push(R11_GROUND[r.ground]);
  if (r.access === "core") bits.push("a shared stair inside");
  if (r.access === "between" && r.scheme === "courtyard") bits.push("one stair between the buildings");
  return bits.join(", ");
}

/* What a scenario tests, in a few words: the district, or the planner's own height and footprint. */
export function testWords(s) {
  const own = s.own ? `your envelope, ${ownWords(s.own)}` : "";
  const form = !own && s.tested === "R1-1" && r11Clean(s.r11) ? ` (${r11Words(s.r11)})` : "";
  const most = !own && s.tested && s.limits === "most" ? ", at the most it allows" : "";
  return own ? (s.tested ? `${own}, against ${s.tested}` : own) : `${s.tested}${form}${most}`;
}

/* The planner's own envelope as asked ({height_m} or {storeys}, floor_to_floor_m, coverage), in words (8 Dec 2026: by a
   total height, or by storeys and a floor-to-floor height). */
export function ownWords(o) {
  if (!o) return "";
  const f2f = o.floor_to_floor_m ? `${o.floor_to_floor_m} m` : "3.3 m";
  const tall = o.storeys ? `${o.storeys} storeys of ${f2f}` : `${o.height_m} m${o.floor_to_floor_m ? ` at ${f2f} a floor` : ""}`;
  return `${tall} on ${Math.round(o.coverage * 100)}% of each lot`;
}

/* The name a scenario is offered: what is tested and where. */
export function defaultName({ tested, own, lots, limits, area = null }) {
  const first = String((lots[0] || {}).address || "a lot").split(",")[0];
  const where = area ? `${area.kind === "corridor" ? "a corridor" : "a block"} of ${lots.length} lots by ${first}`
    : lots.length > 1 ? `${first} and ${lots.length - 1} more` : first;
  return `${own ? "Own envelope" : `${tested}${limits === "most" ? " at most" : ""}`} on ${where}`;
}

/* The record kept: the planner's choices and the engine's reading `R` of them, as printed. `limits` is how the district
   tested was read: "outright", or "most", the most its clauses allow (area._most_yield). */
export function snapshot({ name, chosen, tested, tenure, tenureWords, own, r11, limits, R, today, area = null, lotByLot = false }) {
  const t = R.totals;
  const over = (R.lots || []).filter(l => l.own && l.own.over && (l.own.over.height_m || l.own.over.fsr));
  const Lv = R.levies;
  return {
    id: `s${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`,
    name: String(name || "").trim().slice(0, 80) || defaultName({ tested, own, lots: chosen, limits, area }),
    kept_on: today, as_of: R.as_of, tested: tested || "", tenure, tenure_words: tenureWords, own: own || null,
    r11: tested === "R1-1" && !own ? r11Clean(r11) : null,
    limits: tested && !own && limits === "most" ? "most" : "outright",
    // a block or a corridor is kept as the area drawn, its lots gathered again on opening; the lots are listed without
    // their parcel records (a corridor's hundreds would fill this browser's store)
    area: area || null, lot_by_lot: !!area || (chosen.length > 1 && !!lotByLot),
    lots: chosen.map(c => ({ id: c.id, address: c.address, district: c.district, area_m2: c.area_m2, centre: c.centre, ...(area ? {} : { parcel: c.parcel }) })),
    totals: { lots: t.lots, lot_area_m2: t.lot_area_m2, as_zoned: t.as_zoned, scenario: t.scenario, change: t.change, existing: t.existing, toa: t.toa || null },
    levies: Lv ? { total_cad: Lv.total_cad, dcl_cad: Lv.dcl_cad, acc_cad: Lv.acc_cad, base_m2: Lv.base_m2, added_m2: Lv.added_m2, exempt: Lv.exempt, would_be_cad: Lv.would_be_cad, rates_from: Lv.rates_from } : null,
    over: { height: over.filter(l => l.own.over.height_m).length, fsr: over.filter(l => l.own.over.fsr).length },
    assumptions: R.assumptions || [],
  };
}

/* Whether two kept records are the same lots under the same test: the lots (or the area drawn), the district or the
   planner's own envelope, R1-1's form, how the district is read, and the tenure. */
export function sameScenario(a, b) {
  const lots = s => (s.area ? `area:${JSON.stringify(s.area)}` : (s.lots || []).map(l => l.id).sort().join("~"));
  const test = s => JSON.stringify([s.tested || "", s.tenure || "other", s.own || null, s.r11 || null, s.limits || "outright"]);
  return lots(a) === lots(b) && test(a) === test(b);
}

/* Keeps one more; the oldest goes once there are KEPT_MAX. Returns {ok, list, dropped}. */
export function keep(s) {
  const list = kept();
  const dropped = list.length >= KEPT_MAX ? list.shift() : null;
  list.push(s);
  return { ok: save(list), list, dropped };
}

/* A link that opens a scenario in another browser (5 Dec 2026, the wish list's piece 4, Kai: "a link that reopens a kept
   scenario"): the lots by the City's parcel id, the point the map is taken to, the district tested or the planner's own
   height and footprint, the tenure and the name. No figure travels: whoever opens it has the lots read again under the
   rules of their day, as a kept scenario put back on the drawing is. */
export const LINK_LOTS_MAX = 60;
/* A block or a corridor in a link: area=block~lat,lon~lat,lon… or area=corridor40~lat,lon~… (the width either side in
   metres after the word). The lots are gathered again from the area, so none is named. */
export const LINK_AREA_PTS_MAX = 40;
export function areaParam(a) {
  if (!a || !(a.pts || []).length) return "";
  const head = a.kind === "corridor" ? `corridor${Math.round(Number(a.width_m) || 40)}` : "block";
  return [head, ...a.pts.slice(0, LINK_AREA_PTS_MAX).map(p => `${Number(p[0]).toFixed(6)},${Number(p[1]).toFixed(6)}`)].join("~");
}
export function areaOfParam(v) {
  const [head, ...rest] = String(v || "").split("~");
  const m = /^(block|corridor)(\d{1,3})?$/.exec(head || "");
  if (!m) return null;
  const pts = rest.slice(0, LINK_AREA_PTS_MAX).map(s => s.split(",").map(Number)).filter(p => p.length === 2 && p.every(Number.isFinite) && Math.abs(p[0]) <= 90 && Math.abs(p[1]) <= 180);
  if (m[1] === "block") return pts.length >= 3 ? { kind: "area", pts } : null;
  const w = Number(m[2]);
  return pts.length >= 2 ? { kind: "corridor", pts, width_m: w >= 5 && w <= 150 ? w : 40 } : null;
}

export function scenarioLink({ lots, tested, tenure, own, r11, limits, name, area = null, lot_by_lot = false, scheme = null, front = "", resp = "" }, base = location.origin + location.pathname) {
  const cs = area ? area.pts.map(p => [p[1], p[0]]) : (lots || []).map(l => l.centre).filter(c => Array.isArray(c) && c.length === 2);
  if (!cs.length) return "";
  const lon = cs.reduce((s, c) => s + c[0], 0) / cs.length, lat = cs.reduce((s, c) => s + c[1], 0) / cs.length;
  const q = new URLSearchParams({ role: "planner", at: `${lat.toFixed(6)},${lon.toFixed(6)}` });
  if (area) q.set("area", areaParam(area));
  else {
    q.set("lots", lots.slice(0, LINK_LOTS_MAX).map(l => l.id).join("~"));
    if (lot_by_lot && lots.length > 1) q.set("each", "1");               // read one by one, never merged
  }
  if (tested) q.set("test", tested);
  if (tested && !own && limits === "most") q.set("limits", "most");      // the district at the most its clauses allow
  if (tenure && tenure !== "other") q.set("for", tenure);
  // own=18,40 (a height and a footprint), own=18,40,3.1 (with a floor-to-floor), own=6x3.1,40 (storeys of a floor-to-floor)
  if (own && own.coverage && (own.height_m || own.storeys)) {
    const cov = Math.round(own.coverage * 100), f2f = own.floor_to_floor_m || "";
    q.set("own", own.storeys ? `${own.storeys}x${f2f},${cov}` : `${own.height_m},${cov}${f2f ? `,${f2f}` : ""}`);
  }
  const form = tested === "R1-1" && !own ? r11Clean(r11) : null;
  if (form) q.set("form", R11_KEYS.filter(k => k in form).map(k => `${k}:${form[k]}`).join("~"));
  if (name) q.set("name", String(name).slice(0, 80));
  // an architect's scheme from the inbox on this machine, the corner's front and the planner's responses (9 Dec 2026,
  // the planner's second walk: "a response per item … in the link")
  if (scheme) q.set("scheme", String(scheme).slice(0, 120));
  if (front) q.set("front", String(front).slice(0, 60));
  if (scheme && resp) q.set("resp", resp);
  // the comma and the tilde are safe in a query: kept as they are, the link reads, and prints, shorter
  return `${base}?${String(q).replace(/%2C/gi, ",").replace(/%7E/gi, "~")}`;
}

/* The own envelope a link asks for, in the sheet's shape {by, height_m, storeys, f2f, cover_pct}, held to the sheet's
   bounds; null where it asks for none or for figures out of them. */
function ownFromLink(v) {
  const [tall, c, f] = String(v || "").split(",");
  const cov = Number(c), okF2f = x => (x >= 2.4 && x <= 8 ? x : null);
  if (!(cov >= 5 && cov <= 100) || !tall) return null;
  if (tall.includes("x")) {
    const [n, f2] = tall.split("x").map(Number);
    return Number.isInteger(n) && n >= 1 && n <= 60 ? { by: "storeys", storeys: n, f2f: okF2f(f2), height_m: null, cover_pct: cov } : null;
  }
  const hgt = Number(tall);
  return hgt >= 3 && hgt <= 200 ? { by: "height", height_m: hgt, f2f: okF2f(Number(f)), storeys: null, cover_pct: cov } : null;
}

/* What a link asks for, or null when it names no lots or no point: {ids, lat, lon, tested, tenure, own, name}. The
   tenure is one of the three the sheet offers, and the planner's own figures are held to the sheet's own bounds. */
export function readLink(q) {
  const ids = String(q.get("lots") || "").split("~").map(s => s.trim()).filter(Boolean).slice(0, LINK_LOTS_MAX);
  const at = String(q.get("at") || "").split(",").map(Number);
  const area = areaOfParam(q.get("area"));
  if ((!ids.length && !area) || at.length !== 2 || !at.every(Number.isFinite) || Math.abs(at[0]) > 90 || Math.abs(at[1]) > 180) return null;
  const tenure = ["other", "secured_market_rental", "social_housing"].includes(q.get("for")) ? q.get("for") : "other";
  const own = ownFromLink(q.get("own"));
  // the R1-1 form, each key the engine reads with a short word or a number (the engine checks them again)
  const r11 = {};
  for (const pair of String(q.get("form") || "").split("~")) {
    const [k, v] = pair.split(":");
    if (!R11_KEYS.includes(k) || !v || !/^[a-z_]{1,24}$|^\d{1,3}(\.\d{1,2})?$/.test(v)) continue;
    r11[k] = /^\d/.test(v) ? Number(v) : v;
  }
  return { ids, lat: at[0], lon: at[1], tested: String(q.get("test") || "").trim().slice(0, 24), tenure, own, r11: r11Clean(r11),
    limits: q.get("limits") === "most" ? "most" : "outright", name: String(q.get("name") || "").trim().slice(0, 80),
    area, lotByLot: !!area || q.get("each") === "1",
    scheme: /^[\w./-]{1,120}$/.test(q.get("scheme") || "") ? q.get("scheme") : "", front: String(q.get("front") || "").trim().slice(0, 60),
    resp: /^[\w-]{1,4000}$/.test(q.get("resp") || "") ? q.get("resp") : "" };
}

export function drop(id) {
  const list = kept().filter(s => s.id !== id);
  save(list);
  return list;
}

/* The tallest building and the most storeys, with the lowest where the lots differ (area._totals). */
const span = (hi, lo, f) => (hi == null ? "" : lo != null && lo < hi - 0.05 ? `${f(lo)}–${f(hi)}` : f(hi));
export const heightSpan = T => span(T.height_m, T.height_low_m, fmtNum);
export const storeySpan = T => span(T.storeys, T.storeys_low, fmtNum);

/* The kept scenarios side by side: a row each, the tested figure with its change from the zoning in force under it. */
export function keptHtml(list, openId) {
  if (!list.length) return "";
  const cell = (v, d) => `<td class="num"><b>${v}</b><span class="pl-kept-d">${d}</span></td>`;
  const rows = list.map(s => {
    const t = s.totals, sc = t.scenario, ch = t.change || {};
    return `<tr${s.id === openId ? ' class="open"' : ""}>
        <th scope="row"><button type="button" class="linkish pl-kept-open" data-open="${h(s.id)}"${s.id === openId ? ' aria-current="true"' : ""}>${h(s.name)}</button>
          <span class="pl-kept-d">${h(testWords(s))}, for ${h(s.tenure_words || s.tenure)} · ${plural(t.lots, "lot")}, ${h(fmtNum(Math.round(t.lot_area_m2)))} m²</span></th>
        ${cell(h(fmtNum(sc.homes)), h(signed(ch.homes)))}
        ${cell(h(fmtNum(sc.people)), h(signed(ch.people)))}
        ${cell(h(fsr(sc.fsr)), h(signed(ch.fsr, 2)))}
        ${cell(sc.height_m == null ? "–" : `${h(heightSpan(sc))} m`, sc.storeys ? `${h(storeySpan(sc))} st.${ch.height_m ? ` · ${h(signed(ch.height_m, 1))} m` : ""}` : "")}
        <td class="pl-kept-acts"><button type="button" class="pl-drop pl-kept-link" data-link="${h(s.id)}" aria-label="Copy a link that opens ${h(s.name)} in another browser">Link</button><button type="button" class="pl-drop pl-kept-drop" data-unkeep="${h(s.id)}" aria-label="Remove the kept scenario ${h(s.name)}">Remove</button></td>
      </tr>`;
  }).join("");
  return `<section class="pl-kept" aria-labelledby="pl-kept-h">
      <h3 class="pl-sub" id="pl-kept-h">Kept scenarios</h3>
      <div class="table-scroll"><table class="pl-results pl-kept-table">
        <caption>Each as the engine read it on the day it was kept, with its change from the zoning in force beneath. They are not on the same lots unless you chose the same lots.</caption>
        <thead><tr><th scope="col">Scenario</th><th scope="col" class="num">Homes</th><th scope="col" class="num">People</th><th scope="col" class="num">FSR</th><th scope="col" class="num">Height</th><td></td></tr></thead>
        <tbody>${rows}</tbody>
      </table></div>
      <p class="pl-keep-row"><button type="button" class="btn btn-small" id="pl-report">Download the comparison, a spreadsheet</button><button type="button" class="btn btn-small btn-quiet" id="pl-report-md">As text</button></p>
      <p class="pl-fine">Kept in this browser. Press a name to put its lots and its test back on the drawing and read it again under today's rules; Link copies an address that does the same in another browser.</p>
    </section>`;
}

/* The comparison as a file a planner can attach or paste: every figure is the engine's, as kept. Markdown. */
export function reportMarkdown(list, today) {
  const n0 = v => (v == null ? "" : fmtNum(v));
  const L = [];
  L.push("# Rezoning scenarios compared", "");
  L.push(`First Read, for a city planner. Written ${today}.`, "");
  L.push("Capacity under the written rules, not a forecast. A district tested here is not in force: these figures apply only if Council rezones the lots. A planner's own envelope is their own height and footprint, not anything a schedule allows.", "");
  L.push("| Scenario | Lots | Lot area, m² | Homes as zoned | Homes tested | Change | People, change | FSR as zoned | FSR tested | Height tested, m | Storeys tested | Levies, a first figure |", "|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|");
  for (const s of list) {
    const t = s.totals, z = t.as_zoned, sc = t.scenario, ch = t.change || {};
    L.push(`| ${s.name.replace(/\|/g, "/")} | ${t.lots} | ${n0(Math.round(t.lot_area_m2))} | ${n0(z.homes)} | ${n0(sc.homes)} | ${signed(ch.homes)} | ${signed(ch.people)} | ${fsr(z.fsr)} | ${fsr(sc.fsr)} | ${heightSpan(sc)} | ${storeySpan(sc)} | ${levyWords(s.levies)} |`);
  }
  L.push("");
  list.forEach((s, i) => {
    const t = s.totals, z = t.as_zoned, sc = t.scenario, ch = t.change || {};
    L.push(`## ${i + 1}. ${s.name}`, "");
    L.push(`- Tested: ${s.own ? `${testWords(s)} (the planner's own figures, not a schedule's)` : `${testWords(s)} (tested, not in force)`}`);
    L.push(`- Read for: ${s.tenure_words || s.tenure}`);
    L.push(`- Kept ${s.kept_on}; rules as of ${s.as_of}`);
    L.push(`- ${plural(t.lots, "lot")}, ${n0(Math.round(t.lot_area_m2))} m²:`);
    for (const l of s.lots) L.push(`  - ${l.address || "a lot"} (${l.district || "district not found"}, ${n0(l.area_m2)} m²)`);
    L.push("", `| | As zoned | ${s.own ? "Own envelope" : s.tested} | Change |`, "|---|---:|---:|---:|");
    L.push(`| Homes | ${n0(z.homes)} | ${n0(sc.homes)} | ${signed(ch.homes)} |`);
    L.push(`| People | ${n0(z.people)} | ${n0(sc.people)} | ${signed(ch.people)} |`);
    L.push(`| Floor area, m² | ${n0(z.floor_m2)} | ${n0(sc.floor_m2)} | ${signed(ch.floor_m2)} |`);
    L.push(`| Floor space ratio | ${fsr(z.fsr)} | ${fsr(sc.fsr)} | ${signed(ch.fsr, 2)} |`);
    L.push(`| Homes a hectare | ${z.homes_per_ha ?? ""} | ${sc.homes_per_ha ?? ""} | ${signed(ch.homes_per_ha, 1)} |`);
    L.push(`| Height, m | ${heightSpan(z)} | ${heightSpan(sc)} | ${ch.height_m == null ? "" : signed(ch.height_m, 1)} |`);
    L.push(`| Storeys | ${storeySpan(z)} | ${storeySpan(sc)} | ${ch.storeys == null ? "" : signed(ch.storeys)} |`, "");
    if (s.levies) L.push(`Development cost levies and the amenity cost charge, a first figure at the rates of ${s.levies.rates_from} (to confirm with the City): ${levyWords(s.levies)}, on ${n0(s.levies.base_m2)} m² of floor area.`, "");
    if (t.toa) L.push(`At the Province's transit-oriented minimum, for the lots in a tier and the others as zoned: ${n0(t.toa.homes)} homes, ${n0(t.toa.people)} people, a floor space ratio of ${fsr(t.toa.fsr)}. The City may not refuse a rezoning to this minimum, but it is not the zoning in force; the tier is read from the distance to the nearest SkyTrain station, to confirm on the City's map.`, "");
    const link = scenarioLink(s);
    if (link) L.push(`To open it again: ${link}`, "");
    if (t.existing) L.push(`Standing on ${t.lots === 1 ? "it" : "them"} today, roughly ${n0(t.existing.floor_m2_rough)} m² of floor in ${plural(t.existing.buildings, "building")} (2009 footprints).`, "");
    if (z.lots_not_assessed) L.push(`${plural(z.lots_not_assessed, "lot is", "lots are")} not assessed as zoned: the rules hold no schedule for the district, so the as-zoned column leaves ${z.lots_not_assessed === 1 ? "it" : "them"} out, never counted as zero.`, "");
    if (sc.lots_not_assessed) L.push(`${plural(sc.lots_not_assessed, "lot is", "lots are")} not assessed under the test.`, "");
    if (s.over && (s.over.height || s.over.fsr)) {
      const bits = [s.over.height ? `taller than the schedule allows on ${plural(s.over.height, "lot")}` : "", s.over.fsr ? `holds more floor than it allows on ${plural(s.over.fsr, "lot")}` : ""].filter(Boolean);
      L.push(`The planner's envelope is ${bits.join(" and ")}. It shows what that would look like; it is not something the schedule permits.`, "");
    }
  });
  const notes = [...new Set(list.flatMap(s => s.assumptions || []))];
  if (notes.length) { L.push("## What these figures are, and are not", ""); for (const a of notes) L.push(`- ${a}`); L.push(""); }
  return L.join("\n");
}

const levyWords = Lv => (!Lv ? "" : Lv.exempt ? `exempt (would be $${fmtNum(Math.round(Lv.would_be_cad || 0))})` : `$${fmtNum(Math.round(Lv.total_cad || 0))}`);
const num = v => (v == null || v === "" || !Number.isFinite(Number(v)) ? "" : Number(v));

/* The comparison as a workbook (the planner's walk: "planners work in Word and Excel"): a sheet of the scenarios, a
   figure a column, each as kept; a sheet of every lot in them; a sheet of what the figures are. */
export function comparisonSheets(list, today) {
  const head = ["Scenario", "Tested", "For", "Kept", "Rules as of", "Lots", "Lot area, m²",
    "Homes as zoned", "Homes tested", "Homes, change", "People as zoned", "People tested", "People, change",
    "Floor area as zoned, m²", "Floor area tested, m²", "Floor area, change", "FSR as zoned", "FSR tested", "FSR, change",
    "Homes a hectare, tested", "Height as zoned, m", "Height tested, m", "Lowest height tested, m", "Storeys tested", "Fewest storeys tested",
    "Levies and charges, $", "Levies, exempt", "Levy rates from", "Area drawn"];
  const rows = list.map(s => {
    const t = s.totals, z = t.as_zoned, sc = t.scenario, ch = t.change || {}, Lv = s.levies;
    return [s.name, testWords(s), s.tenure_words || s.tenure, s.kept_on, s.as_of, num(t.lots), num(Math.round(t.lot_area_m2)),
      num(z.homes), num(sc.homes), num(ch.homes), num(z.people), num(sc.people), num(ch.people),
      num(z.floor_m2), num(sc.floor_m2), num(ch.floor_m2), num(z.fsr), num(sc.fsr), num(ch.fsr),
      num(sc.homes_per_ha), num(z.height_m), num(sc.height_m), num(sc.height_low_m), num(sc.storeys), num(sc.storeys_low),
      Lv ? num(Math.round(Lv.exempt ? 0 : Lv.total_cad)) : "", Lv ? (Lv.exempt ? `yes, would be ${Math.round(Lv.would_be_cad || 0)}` : "no") : "", Lv ? Lv.rates_from : "",
      s.area ? (s.area.kind === "corridor" ? `a corridor ${s.area.width_m || 40} m either side` : "a block") : ""];
  });
  const lots = [["Scenario", "Address", "District in force", "Lot area, m²", "Parcel id"]];
  for (const s of list) for (const l of s.lots || []) lots.push([s.name, l.address || "", l.district || "", num(l.area_m2), l.id]);
  const notes = [{ head: true, cells: ["What these figures are"] }, [`First Read, for a city planner. Written ${today}.`],
    ["Capacity under the written rules, not a forecast. A district tested is not in force: these figures apply only if Council rezones the lots."],
    ["Levies and charges are a first figure at rates read from secondary summaries of the City's bulletins, to confirm with the City."],
    ...[...new Set(list.flatMap(s => s.assumptions || []))].map(a => [a])];
  return [
    { name: "Scenarios", rows: [{ head: true, cells: head }, ...rows], widths: [34, 22, 18, 11, 11, 6, 12, ...Array(head.length - 7).fill(13)] },
    { name: "Lots", rows: [{ head: true, cells: lots[0] }, ...lots.slice(1)], widths: [34, 34, 14, 12, 16] },
    { name: "Notes", rows: notes, widths: [120] },
  ];
}
export function downloadComparison(list, today) {
  downloadWorkbook(comparisonSheets(list, today), `first-read-scenarios-${today}.xlsx`);
}

/* The view on the screen as a workbook: the figures as zoned, tested and the change; each lot as the engine read it; the
   levies by band; what the figures are. `R` is the engine's reading, `meta` names the test. */
export function viewSheets(R, meta) {
  const T = R.totals, z = T.as_zoned, sc = T.scenario, ch = T.change || {};
  const tested = !!sc && (meta.tested || meta.own);
  const fig = [["Homes", "homes"], ["People", "people"], ["Floor area, m²", "floor_m2"], ["Floor space ratio", "fsr"], ["Homes a hectare", "homes_per_ha"], ["Height, m", "height_m"], ["Lowest height, m", "height_low_m"], ["Storeys", "storeys"], ["Fewest storeys", "storeys_low"]];
  const sum = [
    { head: true, cells: ["First Read, for a city planner"] },
    ["Test", meta.testWords || "the zoning in force"], ["Read for", meta.tenureWords || ""], ["Rules as of", R.as_of || ""], ["Written", meta.today],
    ["Lots", num(T.lots)], ["Lot area, m²", num(Math.round(T.lot_area_m2))], ...(meta.areaWords ? [["Chosen by", meta.areaWords]] : []),
    [],
    { head: true, cells: ["", "As zoned", ...(tested ? [meta.tested || "Own envelope", "Change"] : [])] },
    ...fig.map(([w, k]) => [w, num(z[k]), ...(tested ? [num(sc[k]), num(ch[k])] : [])]),
  ];
  if (T.existing) sum.push([], ["Standing today, m² of floor (rough, 2009 footprints)", num(T.existing.floor_m2_rough)], ["Buildings standing today", num(T.existing.buildings)]);
  const Lv = R.levies;
  if (Lv) {
    sum.push([], { head: true, cells: ["Levies and charges, a first figure", "", "Rates of", Lv.rates_from] },
      ["Floor area charged, m²", num(Lv.base_m2)], ["Past what the zoning in force allows, m²", num(Lv.added_m2)],
      ["Development cost levies, $", Lv.exempt ? "exempt" : num(Math.round(Lv.dcl_cad))],
      ["Amenity cost charge, $", Lv.acc_cad == null ? "not yet in force" : Lv.exempt ? "exempt" : num(Math.round(Lv.acc_cad))],
      [Lv.exempt ? "Would be, without the exemption, $" : "Together, $", num(Math.round(Lv.exempt ? Lv.would_be_cad : Lv.total_cad))],
      ...(Lv.notes || []).map(n => ["", n]), ...(Lv.sources || []).map(s => ["Source", s.title, s.url]));
  }
  const lotHead = ["Address", "District in force", "Lot area, m²", "Frontage, m", "Homes as zoned", "FSR as zoned", "Height as zoned, m",
    ...(tested ? ["Homes tested", "Floor area tested, m²", "FSR tested", "Height tested, m", "Storeys tested"] : []), "Read as", "Parcel id"];
  const ok = y => (y && y.assessed ? y : {});
  const lotRows = (R.lots || []).filter(l => meta.chosen.has(l.id)).map(l => {
    const a = ok(l.as_zoned), s = l.assembly ? {} : ok(l.scenario);
    return [l.address || "", l.district || "", num(l.area_m2), num(l.frontage_m), num(a.homes), num(a.fsr), num(a.height_m),
      ...(tested ? [num(s.homes), num(s.gfa_m2), num(s.fsr), num(s.height_m), num(s.storeys)] : []),
      l.assembly ? `part of ${l.assembly}, read as one site (below)` : "on its own", l.id];
  });
  // the lots merged into one site for the new development, a row each, under their own id
  for (const g of (tested ? R.assemblies || [] : [])) {
    const s = ok(g.scenario);
    lotRows.push([`${g.id}: ${(g.addresses || []).filter(Boolean).join("; ")}`, (g.districts || []).join(", "), num(g.area_m2), num(g.frontage_m), "", "", "",
      num(s.homes), num(s.gfa_m2), num(s.fsr), num(s.height_m), num(s.storeys), `one site of ${(g.lots || []).length} lots`, (g.lots || []).join(" ")]);
  }
  const notes = [{ head: true, cells: ["What these figures are"] }, ...((R.assumptions || []).map(a => [a]))];
  return [
    { name: "Summary", rows: sum, widths: [44, 16, 16, 16] },
    { name: "Lots", rows: [{ head: true, cells: lotHead }, ...lotRows], widths: [32, 14, ...Array(lotHead.length - 2).fill(12)] },
    { name: "Notes", rows: notes, widths: [120] },
  ];
}
export function downloadView(R, meta) {
  downloadWorkbook(viewSheets(R, meta), `first-read-${String(meta.tested || "view").toLowerCase().replace(/[^a-z0-9]+/g, "-")}-${meta.today}.xlsx`);
}

export function downloadReport(list, today) {
  const a = document.createElement("a");
  a.href = blobUrl(reportMarkdown(list, today), "text/markdown");
  a.download = `first-read-scenarios-${today}.md`;
  document.body.appendChild(a); a.click(); a.remove();
}
