/* The policies a planner weighs beside the district schedule (9 Dec 2026, the planner's second walk, feature 4:
   "Strathcona heritage and character, the Rental Housing Stock ODP and the Tenant Relocation and Protection Policy, the
   Secured Rental Policy's location tests; shadows on parks"). What the City's open data can show is read here, in the
   browser, from opendata.vancouver.ca: the Vancouver Heritage Register's entries on and beside the lots, the parks
   within reach and whether the scheme's shadow at the equinox falls on one, and the facts the Secured Rental Policy's
   location tests turn on (an arterial, a park, a station). None of these policies is in the rules: their tests and
   thresholds are not read, and the section says so; nothing here passes or fails. */
import { h, fmtNum } from "./core/util.js";
import { sunShadows } from "./figures/common.js";

const COV = ds => `https://opendata.vancouver.ca/api/explore/v2.1/catalog/datasets/${ds}/records`;

/* "666 E GEORGIA ST" → "666 E Georgia St" (the register writes its addresses in capitals; "AV" is the City's Ave). */
const titleAddress = s => String(s).trim().toLowerCase().replace(/\b([a-z])/g, c => c.toUpperCase()).replace(/\b(E|W|N|S|Sw|Se|Nw|Ne)\b/g, x => x.toUpperCase()).replace(/\bAv\b/g, "Ave");

async function near(ds, lat, lon, r) {
  const q = new URLSearchParams({ where: `within_distance(geom, geom'POINT(${lon} ${lat})', ${Math.round(r)}m)`, limit: "100" });
  const res = await fetch(`${COV(ds)}?${q}`);
  if (!res.ok) throw new Error(`the City's ${ds} answered ${res.status}`);
  return (await res.json()).results || [];
}

/* "703 Heatley Ave" → { n: "703", core: "HEATLEY", dir: "" }; "640 E Georgia St" → { n: "640", core: "GEORGIA", dir: "E" }
   (the tax report writes "GEORGIA ST E"). */
export function civicOf(address) {
  const m = /^\s*(\d+)[A-Z]?\s+([^,]+)/i.exec(String(address || ""));
  if (!m) return null;
  const words = m[2].trim().toUpperCase().split(/\s+/);
  let dir = "";
  if (/^(E|W|N|S|EAST|WEST|NORTH|SOUTH)$/.test(words[0]) && words.length > 1) dir = words.shift()[0];
  else if (/^(E|W|N|S)$/.test(words[words.length - 1]) && words.length > 1) dir = words.pop();
  const core = words[0].replace(/[^A-Z0-9]/g, "");
  return core ? { n: m[1], core, dir } : null;
}

/* Each lot's year built from the latest tax report that has it: [{address, year}] for those built before 1940. */
export const CHARACTER_BEFORE = 1940;
async function builtBefore(lots) {
  const found = [], seen = new Set();
  for (const l of lots) {
    for (const addr of String(l.address || "").split(/\s+and\s+/i)) {
      const c = civicOf(addr);
      if (!c || seen.has(`${c.n} ${c.core} ${c.dir}`)) continue;
      seen.add(`${c.n} ${c.core} ${c.dir}`);
      const q = new URLSearchParams({ where: `to_civic_number='${c.n}' and street_name like '${c.core}%'`, order_by: "report_year desc", limit: "10" });
      const res = await fetch(`${COV("property-tax-report")}?${q}`);
      if (!res.ok) throw new Error(`the City answered ${res.status}`);
      const dirOk = r => !c.dir || new RegExp(`(^${c.dir} | ${c.dir}$)`).test(String(r.street_name || ""));
      const r = ((await res.json()).results || []).filter(dirOk).find(x => x.year_built);
      if (r && Number(r.year_built) < CHARACTER_BEFORE) found.push({ address: titleAddress(`${c.n} ${r.street_name}`), year: Number(r.year_built) });
    }
  }
  return found.sort((a, b) => a.address.localeCompare(b.address, "en", { numeric: true }));
}

/* lon/lat to the area's metres (x east, y north), as lookup.project does round the area's centre (the same series). */
const mPer = lat => { const f = lat * Math.PI / 180; return [111412.84 * Math.cos(f) - 93.5 * Math.cos(3 * f) + 0.118 * Math.cos(5 * f), 111132.954 - 559.822 * Math.cos(2 * f) + 1.175 * Math.cos(4 * f)]; };
const toM = (c0, lon, lat) => { const [mx, my] = mPer(c0.lat); return [(lon - c0.lon) * mx, (lat - c0.lat) * my]; };
const inside = (p, ring) => { let o = false; for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) { const [xi, yi] = ring[i], [xj, yj] = ring[j]; if ((yi > p[1]) !== (yj > p[1]) && p[0] < (xj - xi) * (p[1] - yi) / (yj - yi) + xi) o = !o; } return o; };
const cross = (a, b, c, d) => {
  const o = (p, q, r) => Math.sign((q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]));
  return o(a, b, c) !== o(a, b, d) && o(c, d, a) !== o(c, d, b);
};
const overlaps = (A, B) => A.some(p => inside(p, B)) || B.some(p => inside(p, A))
  || A.some((p, i) => B.some((q, j) => cross(p, A[(i + 1) % A.length], q, B[(j + 1) % B.length])));
const segDist = (p, a, b) => { const dx = b[0] - a[0], dy = b[1] - a[1], L = dx * dx + dy * dy; const t = L ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / L)) : 0; return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy); };
const ringGap = (p, ring) => (inside(p, ring) ? 0 : Math.min(...ring.map((q, i) => segDist(p, q, ring[(i + 1) % ring.length]))));
const outer = g => (g && g.type === "MultiPolygon" ? g.coordinates.map(pl => pl[0]) : g && g.type === "Polygon" ? [g.coordinates[0]] : []);

/* What the policies turn on, for the scheme on its lots: {heritage, parks, srp, problems}. `c0` the area's centre,
   `lots` the chosen lots (ring_lonlat, address), `masses` the scheme's masses in the area's metres, `streets` the read's
   streets in metres (name, use), `stations` [{name, lat, lon}]. */
export async function policyRead({ c0, lots, masses, streets, stations }) {
  const out = { heritage: null, parks: null, srp: null, problems: [] };
  const rings = lots.map(l => l.ring_lonlat.map(([lon, lat]) => toM(c0, lon, lat)));
  const all = rings.flat();
  if (!all.length) return out;
  const mid = [all.reduce((s, p) => s + p[0], 0) / all.length, all.reduce((s, p) => s + p[1], 0) / all.length];
  const [mx, my] = mPer(c0.lat);
  const midLL = { lat: c0.lat + mid[1] / my, lon: c0.lon + mid[0] / mx };
  const gapToLots = p => Math.min(...rings.map(r => ringGap(p, r)));
  // the heritage register: entries on the lots, and those within 40 m of them
  try {
    const recs = await near("heritage-sites", midLL.lat, midLL.lon, 120);
    const items = recs.map(r => {
      const g = r.geom && r.geom.geometry, c = g && g.type === "Point" ? g.coordinates : r.geo_point_2d ? [r.geo_point_2d.lon, r.geo_point_2d.lat] : null;
      if (!c) return null;
      const p = toM(c0, Number(c[0]), Number(c[1]));
      return { address: titleAddress(`${r.streetnumber || ""} ${r.streetname || ""}`), name: r.buildingnamespecifics && r.buildingnamespecifics !== "None" ? r.buildingnamespecifics : "",
        group: r.evaluationgroup || "", designated: r.municipaldesignationm === "Yes", hca: r.heritageconservationareaca === "Yes", category: r.category || "", gap: gapToLots(p) };
    }).filter(Boolean).filter(x => x.gap <= 40).sort((a, b) => a.gap - b.gap);
    out.heritage = { on: items.filter(x => x.gap < 0.5), near: items.filter(x => x.gap >= 0.5) };
  } catch (e) { out.problems.push(`the heritage register could not be read (${e.message})`); }
  // the houses on the lots built before 1940, from the City's property tax report (its year built is BC Assessment's):
  // a pre-1940 house may be a character house, which the heritage register does not list
  try { out.character = await builtBefore(lots); } catch (e) { out.problems.push(`the property tax report could not be read (${e.message})`); }
  // the parks within 250 m, and the scheme's shadow at the equinox at 10 am, noon and 2 pm on them
  try {
    const recs = await near("parks-polygon-representation", midLL.lat, midLL.lon, 250);
    const parks = recs.map(r => ({ name: r.park_name || "a park", rings: outer(r.geom && r.geom.geometry).map(rr => rr.map(([lon, lat]) => toM(c0, lon, lat))) })).filter(p => p.rings.length);
    const parts = (masses || []).flatMap(m => (m.tiers && m.tiers.length ? m.tiers : [m]).map(t => ({ ring: t.ring, top: (t.base_z || 0) + (t.height_m || 0) }))).filter(p => p.ring && p.ring.length >= 3 && p.top > 0);
    const shadows = parts.length ? sunShadows(parts, 90, c0.lat) : [];
    out.parks = parks.map(p => ({
      name: p.name,
      gap: Math.min(...p.rings.map(r => Math.min(...all.map(q => ringGap(q, r))))),
      shaded: shadows.filter(s => s.rings.some(sr => p.rings.some(pr => overlaps(sr, pr)))).map(s => s.label),
    })).sort((a, b) => a.gap - b.gap);
    out.longest = shadows.length ? Math.max(...shadows.map(s => s.len)) : null;
  } catch (e) { out.problems.push(`the parks could not be read (${e.message})`); }
  // the facts the Secured Rental Policy's location tests turn on
  const arterials = (streets || []).filter(s => /arterial/i.test(s.use || "") && (s.points_m || []).length >= 2);
  const dist = s => Math.min(...all.map(p => Math.min(...s.points_m.slice(0, -1).map((q, i) => segDist(p, q, s.points_m[i + 1])))));
  const art = arterials.map(s => ({ name: s.name, use: s.use, gap: dist(s) })).sort((a, b) => a.gap - b.gap);
  const st = (stations || []).map(s => ({ name: s.name, gap: Math.hypot(...(([x, y]) => [x - mid[0], y - mid[1]])(toM(c0, s.lon, s.lat))) })).sort((a, b) => a.gap - b.gap)[0] || null;
  out.srp = { arterial: art[0] || null, fronts: !!(art[0] && art[0].gap <= 15), station: st, park: out.parks && out.parks[0] ? out.parks[0] : null };
  return out;
}

const m = x => `${fmtNum(Math.round(x))} m`;
const cap = s => s.charAt(0).toUpperCase() + s.slice(1);

/* The policies as one step of the scheme sheet (9 Dec 2026, the sheet's UX pass: the planner's sections are the
   architect's numbered steps, each its title and a line until opened): {key, title, sum, body}, or null before a read. */
export function policyParts(P, busy, items) {
  const step = (sum, body) => ({ key: "policy", title: "Policies to weigh", sum, body });
  if (busy) return step("reading…", `<p class="pl-fine">Reading the heritage register and the parks round the lots…</p>`);
  if (!P) return null;
  const her = P.heritage;
  const herLine = !her ? "" : her.on.length
    ? `On the Vancouver Heritage Register: ${her.on.map(x => `${h(x.address)}${x.name ? ` (${h(x.name)})` : ""}, group ${h(x.group || "not given")}${x.designated ? ", designated" : ""}`).join("; ")}. Heritage staff would weigh a rezoning that removes it.`
    : `No entry of the Vancouver Heritage Register stands on the lots${her.near.length ? `; beside them: ${her.near.slice(0, 4).map(x => `${h(x.address)} (group ${h(x.group || "–")}, ${m(x.gap)} away)`).join(", ")}` : ""}.`;
  // a pre-1940 house is not in the register but may be a character house: said, with the year the tax report records
  const ch = P.character;
  const charLine = !ch ? "Character (pre-1940) houses are not in the register, and the property tax report was not read."
    : ch.length ? `Built before 1940, by the property tax report: ${ch.map(x => `${h(x.address)} (${x.year})`).join(", ")}. A house that old may be a character house, which the register does not list; whether it has character merit, and what retaining it would allow, is for the City to say. The year is BC Assessment's record; no one has surveyed the house.`
    : "No house on the lots is recorded as built before 1940 in the property tax report."
  const parks = P.parks || [];
  const shaded = parks.filter(p => p.shaded.length);
  const parkLine = !P.parks ? "" : !parks.length ? "No park within 250 m of the lots."
    : shaded.length ? `The scheme's shadow at the equinox falls on ${shaded.map(p => `${h(p.name)} at ${h(p.shaded.join(", "))}`).join("; ")}.`
    : `The scheme's shadow at the equinox (10 am, noon and 2 pm${P.longest ? `, at most ${m(P.longest)} long` : ""}) reaches no park; the nearest is ${h(parks[0].name)}, ${m(parks[0].gap)} away.`;
  const S = P.srp || {};
  const srpFacts = [
    S.arterial ? (S.fronts ? `fronts ${h(S.arterial.name)}, a ${h(S.arterial.use)}` : `the nearest arterial is ${h(S.arterial.name)} (${h(S.arterial.use)}), ${m(S.arterial.gap)} away`) : "no arterial in the streets read round the lots",
    S.park ? `the nearest park, ${h(S.park.name)}, is ${m(S.park.gap)} away` : "",
    S.station ? `the nearest SkyTrain station, ${h(S.station.name)}, is about ${m(S.station.gap)} away` : "",
  ].filter(Boolean).join("; ");
  // folded to one line (9 Dec 2026, Kai: "collapse the text by default"): the line names what asks a look
  const flags = [her && her.on.length ? "on the heritage register" : "", ch && ch.length ? "built before 1940" : "", shaded.length ? "shadow on a park" : ""].filter(Boolean);
  // each policy folded to its name and a few words (9 Dec 2026, Kai: "the text is a little overwhelming … in the sidebar
  // for things to consider for the planner"); the whole reading opens under it
  const gists = {
    heritage: [!her ? "register not read" : her.on.length ? `${her.on.length} on the register` : "none on the register", ch && ch.length ? `${ch.length} built before 1940` : ""].filter(Boolean).join(", "),
    parks: !P.parks ? "parks not read" : !parks.length ? "no park within 250 m" : shaded.length ? `falls on ${shaded.map(p => p.name).join(", ")}` : "reaches no park",
    srp: S.arterial ? (S.fronts ? `fronts ${S.arterial.name}` : `arterial ${m(S.arterial.gap)} away`) : "no arterial read",
    tenants: "ask for the tenancies",
  };
  const flag = { heritage: !!((her && her.on.length) || (ch && ch.length)), parks: shaded.length > 0, srp: false, tenants: false };
  const pol = (k, title, body) => `<li><details class="pl-pol${flag[k] ? " is-flag" : ""}" data-pol="${k}"${(items || {})[k] ? " open" : ""}><summary><b>${h(title)}</b> <span class="cont">· ${h(gists[k])}</span></summary><p>${body}</p></details></li>`;
  return step(`4 policies${flags.length ? `; to look at: ${h(flags.join(", "))}` : ", nothing flagged"}`, `<ul class="pl-policy-l">
        ${pol("heritage", "Heritage and character", `${herLine || "The heritage register was not read."} ${charLine}`)}
        ${pol("parks", "Shadows on parks", `${parkLine || "The parks were not read."} Drawn from the scheme's masses on flat ground; a first reading, not the City's shadow study.`)}
        ${pol("srp", "Secured Rental Policy, location", `${cap(srpFacts)}. The policy's own tests (which streets, how near shops, transit and parks) are not in the rules: read these facts against it.`)}
        ${pol("tenants", "Rental housing stock and tenant relocation", "The Rental Housing Stock ODP and the Tenant Relocation and Protection Policy: whether they apply turns on the rental homes standing today and who lives in them, which the City's open data does not say. Ask the applicant for the tenancies. Not read here.")}
      </ul>
      ${P.problems.length ? `<p class="pl-fine warn-text">${h(P.problems.join("; "))}.</p>` : ""}
      <p class="pl-fine">From the City of Vancouver's open data (the heritage register, parks). None of these policies is in the rules: nothing here passes or fails.</p>`);
}
