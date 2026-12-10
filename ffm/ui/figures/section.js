/* FIG 02: section A–A through the lot, across its depth, where FIG 01 marks it (20 Nov 2026: it was an elevation of
   the frontage titled a section, with no ground, no street, no yards and no levels). The street is on the left and
   the lane or the rear neighbour on the right; the ground is hatched, the yards dimensioned under it; the proposed
   mass is cut with its levels and a height chain; the outright limit is a line of its own; the staff benchmark is a
   band; mapped neighbours stand at their heights. The outright mass is not drawn (9 Dec 2026, Kai: "this looks too
   busy... hide the outright envelope"). */

import { h } from "../core/util.js";
import { BLOCK_TONE, crossingsAtX, FIG, HALF, halo, NS, outrightLimit, programLayouts, sectionCut, SVG_OPEN } from "./common.js";
import { homeInk, homeWash, layoutHomes, PROGRAM_WASH } from "./homes.js";

const f2 = v => v.toFixed(2);
// a level or a height keeps its second decimal where it has one (3.05 m storeys: 6.1, 9.15, 12.2; 88.45 m), so the
// levels add up and no height is rounded away from the massing's own figure (88.45 read 88.5 here and 88.4 in the
// engine's words)
const lvl = v => { const r = Math.round(v * 100) / 100; return Math.abs(r * 10 - Math.round(r * 10)) < 1e-6 ? r.toFixed(1) : r.toFixed(2); };
const m1 = lvl;
const short = v => (Math.round(v * 10) / 10).toFixed(1);          // a yard measured at the cut: 3.7, 6.0, 27.5
const SKIP = /^(footway|cycleway|path|steps|pedestrian|track|bridleway)$/;
// how far past the lot the section looks, at most (25 m until 9 Dec 2026: the drawing ran six times as wide as it was
// tall and its words crowded the mass; "the fonts and text is quite squished in some of the drawings")
const REACH = 15;
// a label at the right on two lines past this many characters, so the column of labels is not wider than the lot
const TAG_CHARS = 28;
const tagLines = t => {
  if (t.lines) return t.lines;
  if (t.text.length <= TAG_CHARS) return [t.text];
  // at the comma nearest the middle, else the space nearest it
  const mid = t.text.length / 2, near = re => [...t.text.matchAll(re)].map(x => x.index).sort((a, b) => Math.abs(a - mid) - Math.abs(b - mid))[0];
  const at = near(/, /g);
  if (at != null) return [t.text.slice(0, at + 1), t.text.slice(at + 2)];
  const sp = near(/ /g);
  return sp != null ? [t.text.slice(0, sp), t.text.slice(sp + 1)] : [t.text];
};

/* Each floor's level and the top of the storeys, [z0 … zn]: the mass's level_z_m where it has one for every storey (a
   taller ground floor and each storey's own height counted, 5 Dec 2026), the last storey at its own height; else
   storeys × floor to floor. */
export function storeyZs(p) {
  const f = p.floor_to_floor_m || 3, n = p.storeys || 0, lz = p.level_z_m, sh = p.storey_heights_m;
  if (n && Array.isArray(lz) && lz.length === n) return [...lz.map(Number), Number(lz[n - 1]) + (Array.isArray(sh) && sh.length === n ? Number(sh[n - 1]) : f)];
  return Array.from({ length: n + 1 }, (_, k) => k * f);
}

/* The buildings on the lot now (9 Dec 2026, Kai: "when shifting to section view … it should show the original building
   as well"): those kept (massing's lot.existing) and the rest the lookup found standing on the lot (osm's
   buildings_on_site_omitted, in the lot's frame: common.js orientedOsm), each {ring, h, known, kept}. A building is the
   kept one where a kept outline's middle stands in its box (a kept outline may be cut to the lot, so it is smaller).
   The height is the City's where mapped, else its storeys at 3 m, else 7 m, as the 3D view stands it. Pure. */
export function lotBuildings(m, ctx) {
  const cen = r => r.reduce((a, p) => [a[0] + p[0] / r.length, a[1] + p[1] / r.length], [0, 0]);
  const inBox = (pt, r) => { const xs = r.map(p => p[0]), ys = r.map(p => p[1]); return pt[0] >= Math.min(...xs) && pt[0] <= Math.max(...xs) && pt[1] >= Math.min(...ys) && pt[1] <= Math.max(...ys); };
  const tall = b => { const hm = Number(b.height_m), lv = Number(b.levels); return hm > 0 ? [hm, true] : lv > 0 ? [lv * 3, true] : [7, false]; };
  const kept = ((m.lot && m.lot.existing) || []).filter(b => (b.ring || []).length >= 3).map(b => { const [hh, known] = tall(b); return { ring: b.ring, h: hh, known, kept: true }; });
  const now = ((ctx && ctx.osm && ctx.osm.omitted) || []).filter(b => (b.polygon || []).length >= 3 && !kept.some(k => inBox(cen(k.ring), b.polygon)))
    .map(b => { const [hh, known] = tall(b); return { ring: b.polygon, h: hh, known, kept: false }; });
  return kept.concat(now);
}

/* The program the section line cuts (10 Dec 2026, Kai: "yes fix the section and 3d", after the homes board coloured
   each home): on every floor of every building, each block the line crosses, from where it meets the line to where it
   leaves it; each home in its own colour (figures/homes.js, the homes board's numbers) and named once at its middle,
   over every floor it covers; the other blocks in their tones. `L` is the run's layout. */
function programCut(L, p, xc, X, Yz, fs) {
  const { of } = layoutHomes(L);
  const named = new Map();
  let s = "";
  for (const { L: Lp, mass } of programLayouts(L, p)) {
    const pl = Lp.plate, t = (pl.angle_deg || 0) * Math.PI / 180, ct = Math.cos(t), st = Math.sin(t), mx = pl.x + pl.width_m / 2, my = pl.y + pl.depth_m / 2;
    const turn = ([x, y]) => [mx + (x - mx) * ct - (y - my) * st, my + (x - mx) * st + (y - my) * ct];
    const f2f = pl.floor_to_floor_m || mass.floor_to_floor_m || (mass.height_m && mass.storeys ? mass.height_m / mass.storeys : 3);
    for (const fl of Lp.floors || []) {
      const lo = Number(fl.z) || 0, hi = lo + f2f;
      for (const z of fl.zones || []) {
        if (z.block === "spare" || z.block === "void") continue;
        const c = crossingsAtX([[z.x, z.y], [z.x + z.w, z.y], [z.x + z.w, z.y + z.d], [z.x, z.y + z.d]].map(turn), xc);
        if (c.length < 2 || c[c.length - 1] - c[0] < 0.05) continue;
        const a = c[0], b = c[c.length - 1], no = of.get(z);
        s += `<rect x="${f2(X(a))}" y="${f2(Yz(hi))}" width="${f2(b - a)}" height="${f2(f2f)}" fill="${no ? homeWash(no, PROGRAM_WASH) : BLOCK_TONE[z.block] || "#eeeeee"}" stroke="#5f6672" stroke-width="0.5" ${NS}/>`;
        if (!no) continue;
        // a home over several floors: where all its floors meet the line, from its lowest to its highest
        const was = named.get(no);
        named.set(no, was ? { a: Math.max(was.a, a), b: Math.min(was.b, b), lo: Math.min(was.lo, lo), hi: Math.max(was.hi, hi), first: was.first } : { a, b, lo, hi, first: { a, b, lo, hi } });
      }
    }
  }
  for (const [no, n0] of named) {
    const n = n0.b - n0.a > 0.5 ? n0 : n0.first, nf = Math.min(fs * 0.85, (n.hi - n.lo) * 0.42);
    if (n.b - n.a < nf * (String(no).length + 1) * 0.72 || nf < fs * 0.45) continue;
    s += `<text x="${f2(X((n.a + n.b) / 2))}" y="${f2(Yz((n.lo + n.hi) / 2))}" font-size="${f2(nf)}" font-weight="700" text-anchor="middle" dominant-baseline="central" fill="${homeInk(no)}">U${no}</text>`;
  }
  return s;
}

/* `program`: the run's layout, where FIG 01's Program switch asks for the program (cards.js), else none. */
export function figSection(m, fsIn = null, ctx = null, program = null) {
  const masses = Object.fromEntries(m.masses.map(x => [x.name, x]));
  const p = masses.proposed;
  const xc = sectionCut(m);
  const ring = m.lot.polygon || [[0, 0], [m.lot.frontage_m, 0], [m.lot.frontage_m, m.lot.depth_m], [0, m.lot.depth_m]];
  const span = (poly, fb) => { const c = crossingsAtX(poly || [], xc); return c.length >= 2 ? [c[0], c[c.length - 1]] : fb; };
  const [L0, L1] = span(ring, [0, m.lot.depth_m]);
  const env = m.envelope && m.envelope.width_m > 0 && m.envelope.depth_m > 0 ? span(m.envelope.polygon, null) : null;
  const massSpan = x => {
    if (!x || !(x.plate_area_m2 > 0) || !(x.footprint || []).length) return null;
    const c = crossingsAtX(x.footprint, xc);
    if (c.length >= 2) return [c[0], c[c.length - 1]];
    const ys = x.footprint.map(q => q[1]);
    return [Math.min(...ys), Math.max(...ys)];
  };
  const pS = massSpan(p);
  // more than one building cut by the line (a courtyard's front and rear buildings): the string under the ground measures
  // each building and the space between them, the yards at its ends, and the lot's whole depth in a second string under
  // it (9 Dec 2026, Kai: "this title of envelope is incorrect. should be measured for each individual building in this
  // case"); one building, the yards and the envelope as before
  const cutBlds = p && Array.isArray(p.buildings) && p.buildings.length > 1 ? p.buildings.map(bd => {
    const c = crossingsAtX(bd.footprint || [], xc);
    return c.length >= 2 ? { a: Math.max(L0, c[0]), z: Math.min(L1, c[c.length - 1]), name: String(bd.name || "building") } : null;
  }).filter(x => x && x.z - x.a > 0.3).sort((u, v) => u.a - v.a) : [];
  const byBld = cutBlds.length > 1;
  // the buildings on the lot now, where the line cuts them, else seen beyond it (their extent across the lot)
  const here = lotBuildings(m, ctx).map(b => {
    const c = crossingsAtX(b.ring, xc), ys = b.ring.map(q => q[1]);
    const [a, z] = c.length >= 2 ? [c[0], c[c.length - 1]] : [Math.min(...ys), Math.max(...ys)];
    return Object.assign({}, b, { a: Math.max(a, L0), z: Math.min(z, L1), cut: c.length >= 2 });
  }).filter(b => b.z - b.a > 0.3);

  // what the line crosses beyond the lot: streets and lanes, and the neighbours whose height is mapped
  const roads = [];
  if (ctx && ctx.osm && ctx.roads) {
    for (const rd of ctx.roads) {
      if (SKIP.test(rd.kind)) continue;
      const pts = rd.points;
      for (let i = 0; i + 1 < pts.length; i++) {
        const [x1, y1] = pts[i], [x2, y2] = pts[i + 1];
        if (!((x1 <= xc && x2 > xc) || (x2 <= xc && x1 > xc))) continue;
        const c = y1 + (xc - x1) / (x2 - x1) * (y2 - y1), sin = Math.abs(x2 - x1) / Math.hypot(x2 - x1, y2 - y1);
        if (c > L0 - REACH - 10 && c < L1 + REACH + 10 && (c < L0 || c > L1)) roads.push({ c, hw: (rd.width / 2) / Math.max(0.35, sin), name: rd.name || (rd.kind === "service" ? "lane" : null) });
      }
    }
  } else if (ctx) {
    roads.push({ c: L0 - ctx.street.width / 2, hw: ctx.street.width / 2, name: ctx.street.name });
    if (ctx.lane) roads.push({ c: L1 + ctx.lane.width / 2, hw: ctx.lane.width / 2, name: "lane" });
  } else {
    roads.push({ c: L0 - 10, hw: 10, name: (m.lot.front_face && m.lot.front_face.street) || "street" });
  }
  const nbs = [];
  for (const b of (ctx && ctx.osm ? ctx.buildings : [])) {
    if (!b.known) continue;
    const c = crossingsAtX(b.polygon, xc);
    for (let i = 0; i + 1 < c.length; i += 2) {
      const a = Math.max(c[i], L0 - REACH), z = Math.min(c[i + 1], L1 + REACH);
      if (z - a > 0.5 && (z <= L0 + 0.5 || a >= L1 - 0.5)) nbs.push({ a, z, h: b.height });
    }
  }
  // the window: the nearest street in front and the nearest lane behind, with a little beyond, and the neighbours
  const front = roads.filter(r => r.c < L0).sort((u, v) => v.c - u.c)[0], back = roads.filter(r => r.c > L1).sort((u, v) => u.c - v.c)[0];
  let s0 = front ? front.c - front.hw - 3 : L0 - 12, s1 = back ? back.c + back.hw + 3 : L1 + 10;
  for (const n of nbs) { if (n.z <= L0 + 0.5) s0 = Math.min(s0, n.a - 1); else s1 = Math.max(s1, n.z + 1); }
  s0 = Math.min(L0 - 8, Math.max(L0 - REACH - 2, s0)); s1 = Math.max(L1 + 6, Math.min(L1 + REACH + 2, s1));

  const lim = outrightLimit(m);
  const b = m.policy_benchmark && Array.isArray(m.policy_benchmark.height_m) && m.policy_benchmark.height_m.length === 2 ? m.policy_benchmark.height_m : null;
  const zTop = Math.max(3, p ? p.height_m : 0, lim || 0, b ? b[1] : 0, ...nbs.map(n => n.h), ...here.map(x => x.h));
  const fs = fsIn || Math.max(1.6, (s1 - s0) * 1.5 / 42);

  // the labels at the right, each at its height, pushed apart where two would overprint
  const tags = [];
  // the limits card draws the envelope filled, before anyone proposed anything (5 Dec 2026, wish list piece 3)
  if (p && pS) tags.push({ z: p.height_m, ax: pS[1], fill: FIG.proposedStroke, weight: 600, text: `${m.filled ? "filled" : "proposed"} ${p.storeys} storeys, ${m1(p.height_m)} m` });
  else if (p) tags.push({ z: 0, ax: L1, fill: FIG.proposedStroke, weight: 600, text: m.envelope && m.envelope.clear_of_kept_m ? "proposed: no plate fits clear of the building kept" : "proposed: no plate fits on the lot as fronted" });
  if (b) tags.push({ z: (b[0] + b[1]) / 2, ax: s1, fill: FIG.benchText, text: `staff benchmark ${m1(b[0])}–${m1(b[1])} m` });
  // the outright limit is named; the outright mass is no longer drawn (9 Dec 2026, Kai: "this looks too busy... hide the
  // outright envelope"): the limit's line says what the schedule allows, and the caption no longer repeats it
  if (lim) tags.push({ z: lim, ax: s1, fill: FIG.lot, text: `outright limit ${m1(lim)} m` });
  // the buildings now on the lot under the one asked are named in the column in one label a kind (kept, there now), at
  // the tallest, its words clear of the mass's levels (9 Dec 2026: five "there now" labels and leaders crowded the
  // column); one standing apart is named over its own roof
  const hereWords = x => `${x.kept ? "kept" : "there now"}${x.known ? `, ${m1(x.h)} m` : ""}`;
  for (const x of here) x.under = !!(pS && x.a < pS[1] && x.z > pS[0]);
  for (const kept of [true, false]) {
    const set = here.filter(x => x.under && x.kept === kept);
    if (!set.length) continue;
    const top = set.reduce((u, v) => (v.h > u.h ? v : u));
    if (set.length === 1) { tags.push({ z: top.h, ax: top.z, fill: FIG.grey, text: hereWords(top) }); continue; }
    const hs = set.filter(x => x.known).map(x => x.h), lo = Math.min(...hs), hi = Math.max(...hs);
    const range = !hs.length ? "" : hi - lo < 0.05 ? `, ${m1(hi)} m` : `, ${m1(lo)}–${m1(hi)} m`;
    tags.push({ z: top.h, ax: top.z, fill: FIG.grey, text: `${kept ? "kept" : "there now"}: ${set.length} buildings${range}` });
  }
  for (const t of tags) t.lines = tagLines(t);
  const labelW = Math.max(8, ...tags.flatMap(t => t.lines.map(l => l.length))) * fs * 0.56;

  // drawing coordinates: x = the depth coordinate from the window's front edge, z up from the ground
  const P0 = pS ? pS[0] : L0;
  const padL = Math.max(fs * 0.6, fs * 2.8 - (P0 - s0));
  const X = s => s - s0 + padL;
  const colX = X(s1) + fs * 0.8;
  const top = zTop + fs * 1.6;
  const Yz = z => top - z;
  // the levels below grade under the plate (9 Dec 2026, ffm/basement.py: massing's `basement`), and the yards' chain
  // under them
  const bsm = p && pS && p.basement && p.basement.depth_m > 0 ? p.basement : null;
  const hb = fs * 0.7, chainZ = -Math.max(hb, bsm ? bsm.depth_m + fs * 0.4 : 0) - fs * 1.35;
  const step = fs * 1.35;
  for (const t of tags) t.y = Yz(t.z) + fs * 0.35;
  tags.sort((u, v) => u.y - v.y);
  // a label of two lines takes two steps
  const tall = t => step * (t.lines.length - 1);
  for (let k = 1; k < tags.length; k++) tags[k].y = Math.max(tags[k].y, tags[k - 1].y + tall(tags[k - 1]) + step);
  const floor = Yz(0) - fs * 0.2;
  const last = tags[tags.length - 1];
  if (last && last.y + tall(last) > floor) {
    last.y = floor - tall(last);
    for (let k = tags.length - 2; k >= 0; k--) tags[k].y = Math.min(tags[k].y, tags[k + 1].y - tall(tags[k]) - step);
  }
  const yMin = Math.min(0, ...tags.map(t => t.y - fs * 1.1));
  // the second string, the lot's whole depth, a row under the buildings' string and the names under its figures
  const ROW2 = fs * 2.5;
  const vbW = colX + labelW + fs * 0.4, yMax = Yz(chainZ) + fs * 1.55 + (byBld ? ROW2 : 0);

  let s = `<svg ${SVG_OPEN} viewBox="0 ${f2(yMin)} ${f2(vbW)} ${f2(yMax - yMin)}" aria-label="Section A–A through the lot, across its depth: the street at the front, ${back ? h(back.name || "the road") : "the rear"} behind, the yards, the proposed mass cut with its levels${bsm ? `, ${bsm.levels} ${bsm.levels === 1 ? "level" : "levels"} below grade` : ""}${lim ? ", the outright height limit" : ""}${b ? ", the staff benchmark" : ""}${here.length ? `, the ${here.length === 1 ? "building" : "buildings"} on the lot now` : ""}">`;
  s += `<rect x="0" y="${f2(yMin)}" width="${f2(vbW)}" height="${f2(yMax - yMin)}" fill="${FIG.paper}"/>`;
  const line = (xa, ya, xb, yb, attrs) => `<line x1="${f2(xa)}" y1="${f2(ya)}" x2="${f2(xb)}" y2="${f2(yb)}" ${attrs} ${NS}/>`;

  // the staff benchmark band over the lot, out to the labels
  if (b) {
    s += `<rect x="${f2(X(L0))}" y="${f2(Yz(b[1]))}" width="${f2(X(s1) - X(L0))}" height="${f2(b[1] - b[0])}" fill="${FIG.bench}" fill-opacity="0.12"/>`;
    for (const z of b) s += line(X(L0), Yz(z), X(s1), Yz(z), `stroke="${FIG.bench}" stroke-width="1" stroke-dasharray="4 3"`);
  }
  // the neighbours the line cuts, at their mapped heights, a step quieter than the lot
  for (const n of nbs) {
    s += `<rect x="${f2(X(n.a))}" y="${f2(Yz(n.h))}" width="${f2(n.z - n.a)}" height="${f2(n.h)}" fill="${HALF.building}" stroke="${HALF.line}" stroke-width="0.8" ${NS}/>`;
    const cx = X((n.a + n.z) / 2);
    s += `<text x="${f2(cx)}" y="${f2(Yz(n.h) - fs * 0.3)}" font-size="${f2(fs * 0.85)}" text-anchor="middle" fill="${HALF.text}" ${halo(fs)}>${h(m1(n.h))} m</text>`;
  }
  // the proposed mass, cut: its floors
  if (p && pS) {
    const H = p.height_m, zs = storeyZs(p);
    // a stepped mass (massing's `tiers`) is cut tier by tier, each at its own depth; else the one box
    // more than one building (massing's `buildings`): each is cut where the line meets it, at its own height and floors
    const many = p.buildings && p.buildings.length > 1;
    const parts = (many ? p.buildings : p.tiers && p.tiers.length > 1 ? p.tiers : [{ footprint: p.footprint, base_z: 0, height_m: H }]).map(t => {
      const c = crossingsAtX(t.footprint, xc);
      return c.length >= 2 ? { a: c[0], z: c[c.length - 1], z0: t.base_z, z1: t.base_z + t.height_m, own: many ? Array.from({ length: t.storeys }, (_, k) => k * t.height_m / t.storeys) : null } : null;
    }).filter(Boolean);
    if (!parts.length) parts.push({ a: pS[0], z: pS[1], z0: 0, z1: H });
    for (const t of parts) {
      s += `<rect x="${f2(X(t.a))}" y="${f2(Yz(t.z1))}" width="${f2(t.z - t.a)}" height="${f2(t.z1 - t.z0)}" fill="${FIG.proposedFill}" fill-opacity="0.45" stroke="${FIG.proposedStroke}" stroke-width="1.4" ${NS}/>`;
      for (const zk of (t.own || zs).slice(1)) if (zk < H - 0.05 && zk > t.z0 + 0.05 && zk < t.z1 - 0.05) s += line(X(t.a), Yz(zk), X(t.z), Yz(zk), `stroke="${FIG.proposedStroke}" stroke-width="0.6" stroke-opacity="0.6"`);
    }
    // the program where FIG 01's Program switch asks for it, the buildings' outlines over it again
    const cut = program ? programCut(program, p, xc, X, Yz, fs) : "";
    if (cut) s += cut + parts.map(t => `<rect x="${f2(X(t.a))}" y="${f2(Yz(t.z1))}" width="${f2(t.z - t.a)}" height="${f2(t.z1 - t.z0)}" fill="none" stroke="${FIG.proposedStroke}" stroke-width="1.4" ${NS}/>`).join("");
  }
  // the buildings on the lot now: one kept in the plan's tone for it (a light fill, a short dash); one the proposal
  // takes the place of as a dashed outline only, so the building asked reads through it; each named over its roof
  for (const x of here) {
    s += `<rect x="${f2(X(x.a))}" y="${f2(Yz(x.h))}" width="${f2(x.z - x.a)}" height="${f2(x.h)}" fill="${x.kept ? FIG.lot : "none"}" fill-opacity="0.12" stroke="${x.kept ? FIG.lot : FIG.grey}" stroke-width="${x.kept ? 0.9 : 1.1}" stroke-dasharray="${x.kept ? "2 2" : "5 3"}"${x.cut ? "" : ` stroke-opacity="0.7"`} ${NS}/>`;
    if (!x.under) s += `<text x="${f2(X((x.a + x.z) / 2))}" y="${f2(Yz(x.h) - fs * 0.3)}" font-size="${f2(fs * 0.85)}" text-anchor="middle" fill="${FIG.grey}" ${halo(fs)}>${h(hereWords(x))}</text>`;
  }
  // the setback lines at the cut, red dashed from the ground to the top of the drawing, drawn over the masses and named
  // at their tops (9 Dec 2026, Kai: "Setback lines are also barely visible": they were 1 px, 4-3 dashed, under the mass's
  // fill); each name over its line's top, running away from the other, so the two never meet on a shallow envelope
  if (env) env.forEach((e, i) => {
    s += line(X(e), Yz(0), X(e), Yz(zTop + fs * 0.6), `stroke="${FIG.env}" stroke-width="1.6" stroke-dasharray="8 4"`);
    s += `<text x="${f2(X(e) + (i ? -1 : 1) * fs * 0.1)}" y="${f2(Yz(zTop + fs * 0.6) - fs * 0.2)}" font-size="${f2(fs * 0.72)}" text-anchor="${i ? "start" : "end"}" fill="${FIG.env}" font-weight="600" ${halo(fs)}>${i ? "rear setback" : "front setback"}</text>`;
  });
  // the outright limit: a line of its own over the lot, out to its label
  if (lim) s += line(X(L0), Yz(lim), X(s1), Yz(lim), `stroke="${FIG.lot}" stroke-width="1" stroke-dasharray="10 3 2 3"`);

  // the ground: roads at the cut in their tone, the rest hatched; the property lines; the road names under it
  const gy = Yz(0);
  const cutRoads = roads.filter(r => r.c + r.hw > s0 && r.c - r.hw < s1).map(r => Object.assign({}, r, { a: Math.max(s0, r.c - r.hw), z: Math.min(s1, r.c + r.hw) }));
  for (const r of cutRoads) s += `<rect x="${f2(X(r.a))}" y="${f2(gy)}" width="${f2(r.z - r.a)}" height="${f2(hb)}" fill="${HALF.street}" stroke="${HALF.line}" stroke-width="0.6" ${NS}/>`;
  let hatch = "";
  for (let x = s0; x < s1; x += fs * 0.45) {
    if (cutRoads.some(r => x + hb >= r.a && x <= r.z)) continue;
    if (bsm && x + hb >= pS[0] && x <= pS[1]) continue;      // the basement stands in the ground there
    hatch += `<line x1="${f2(X(x))}" y1="${f2(gy + hb)}" x2="${f2(X(x) + hb)}" y2="${f2(gy)}"/>`;
  }
  s += `<g stroke="${FIG.grey}" stroke-width="0.5" ${NS}>${hatch}</g>`;
  // below grade: the basement cut under the plate, a step lighter than the floors above, its levels drawn and named
  if (bsm) {
    const [a, z] = pS, d = bsm.depth_m, f = bsm.floor_to_floor_m || d / bsm.levels;
    s += `<rect x="${f2(X(a))}" y="${f2(gy)}" width="${f2(z - a)}" height="${f2(d)}" fill="${FIG.proposedFill}" fill-opacity="0.22" stroke="${FIG.proposedStroke}" stroke-width="1.4" ${NS}/>`;
    for (let k = 1; k < bsm.levels; k++) s += line(X(a), Yz(-k * f), X(z), Yz(-k * f), `stroke="${FIG.proposedStroke}" stroke-width="0.6" stroke-opacity="0.6"`);
  }
  s += line(X(s0), gy, X(s1), gy, `stroke="${FIG.lot}" stroke-width="1.4"`);
  for (const L of [L0, L1]) s += line(X(L), gy + hb, X(L), gy - fs * 1.2, `stroke="${FIG.grey}" stroke-width="0.8" stroke-dasharray="5 2 1.5 2"`);
  for (const r of cutRoads) {
    if (!r.name) continue;
    const half = r.name.length * fs * 0.85 * 0.28;
    const cx = Math.max(s0 + half, Math.min(s1 - half, (r.a + r.z) / 2));
    s += `<text x="${f2(X(cx))}" y="${f2(gy + hb + fs * 0.8)}" font-size="${f2(fs * 0.85)}" text-anchor="middle" fill="${HALF.text}" ${halo(fs)}>${h(r.name)}</text>`;
  }

  // the yards and the envelope at the cut, dimensioned under the ground
  const cy = Yz(chainZ), tk = fs * 0.28;
  const ticks = byBld ? [L0, ...cutBlds.flatMap(x => [x.a, x.z]), L1] : env ? [L0, env[0], env[1], L1] : [L0, L1];
  const chainLine = (y, at) => `<g stroke="${FIG.grey}" stroke-width="0.8" ${NS}>${line(X(L0), y, X(L1), y, "")}${at.map(t => line(X(t) - tk, y + tk, X(t) + tk, y - tk, "")).join("")}</g>`;
  s += chainLine(cy, ticks);
  const ty = cy + fs * 1.05, tfs = fs * 0.85;
  const chainText = (a, z, words, value, side, y = ty) => {
    const len = (w) => w.length * tfs * 0.55;
    let text = `${words} ${value}`;
    if (len(text) < z - a - fs * 0.3) return `<text x="${f2(X((a + z) / 2))}" y="${f2(y)}" font-size="${f2(tfs)}" text-anchor="middle" fill="${FIG.grey}">${h(text)}</text>`;
    if (side === "mid") { text = value; if (len(text) > z - a) return ""; return `<text x="${f2(X((a + z) / 2))}" y="${f2(y)}" font-size="${f2(tfs)}" text-anchor="middle" fill="${FIG.grey}">${h(text)}</text>`; }
    return `<text x="${f2(X(side === "front" ? z : a))}" y="${f2(y)}" font-size="${f2(tfs)}" text-anchor="${side === "front" ? "end" : "start"}" fill="${FIG.grey}">${h(text)}</text>`;
  };
  if (byBld) {
    // the yards, each building, the space between (a courtyard where there are two); then the lot. A building's or the
    // courtyard's figure sits on the string and its name under it, smaller, in the longest words its part holds
    // ("front building", "front bldg", "building", "bldg"), so "10.1 · 14.7 · 7.5" never reads without saying which is
    // which
    const first = cutBlds[0], last = cutBlds[cutBlds.length - 1], nfs = tfs * 0.8;
    const named = (a, z, words) => {
      const value = short(z - a), room = z - a - fs * 0.2;
      let out = value.length * tfs * 0.55 <= room ? `<text x="${f2(X((a + z) / 2))}" y="${f2(ty)}" font-size="${f2(tfs)}" text-anchor="middle" fill="${FIG.grey}">${value}</text>` : "";
      const word = words.find(w => w.length * nfs * 0.55 <= room);
      if (out && word) out += `<text x="${f2(X((a + z) / 2))}" y="${f2(ty + nfs * 1.15)}" font-size="${f2(nfs)}" text-anchor="middle" fill="${FIG.grey}">${h(word)}</text>`;
      return out;
    };
    if (first.a - L0 > 0.05) s += chainText(L0, first.a, "front", short(first.a - L0), "front");
    // the buildings named alike: the longest form every one of them holds
    const forms = x => { const nm = x.name.toLowerCase(); return [nm, nm.replace(/building$/, "bldg"), "building", "bldg"]; };
    const lvl = [0, 1, 2, 3].find(k => cutBlds.every(x => forms(x)[k].length * nfs * 0.55 <= x.z - x.a - fs * 0.2));
    cutBlds.forEach((x, i) => {
      s += named(x.a, x.z, lvl == null ? [] : [forms(x)[lvl]]);
      const nx = cutBlds[i + 1];
      if (nx && nx.a - x.z > 0.05) s += named(x.z, nx.a, cutBlds.length === 2 ? ["courtyard", "court"] : ["between"]);
    });
    if (L1 - last.z > 0.05) s += chainText(last.z, L1, "rear", short(L1 - last.z), "rear");
    s += chainLine(cy + ROW2, [L0, L1]) + chainText(L0, L1, "lot", `${short(L1 - L0)} m`, "mid", ty + ROW2);
  } else if (env) {
    if (env[0] - L0 > 0.05) s += chainText(L0, env[0], "front", short(env[0] - L0), "front");
    s += chainText(env[0], env[1], "envelope", short(env[1] - env[0]), "mid");
    if (L1 - env[1] > 0.05) s += chainText(env[1], L1, "rear", short(L1 - env[1]), "rear");
  } else {
    s += chainText(L0, L1, "lot", `${short(L1 - L0)} m`, "mid");
  }

  // the levels on the proposed mass's street face, every one ticked, labelled as often as they can be read; the
  // height chain on its rear face: the storeys, then what the stated height adds over them
  if (p && pS) {
    const [a, z] = pS, H = p.height_m, f = p.floor_to_floor_m || 3, n = p.storeys, zs = storeyZs(p);
    const own = Array.isArray(p.storey_heights_m) && p.storey_heights_m.length === n;
    const every = Math.max(1, Math.ceil(fs * 1.15 / f));
    const levels = [];
    // the basement's floors first, labelled inside the cut over each floor line (−3.0, −6.0), clear of the street's name
    // under the ground, where the drawing leaves room
    // (the drawing is in metres and its text about fs tall: on a street-wide section a 3 m level holds no label, and the
    // caption says the levels instead)
    const bf = bsm ? bsm.floor_to_floor_m || bsm.depth_m / bsm.levels : 0;
    if (bsm) for (let k = bsm.levels; k >= 1; k--) levels.push({ z: -k * bf, below: true, label: Math.abs(Yz(-bf) - Yz(0)) >= fs * 0.95 && Math.abs(X(z) - X(a)) > fs * 2.2 });
    for (let k = 0; k <= n && zs[k] <= H + 0.01; k++) levels.push({ z: zs[k], label: k % every === 0 });
    const extra = H - zs[n];
    if (extra > 0.05) levels.push({ z: H, label: true });
    else levels[levels.length - 1].label = true;
    // a labelled level too near the one above it gives way, the roof never (the basement's labels sit inside the cut,
    // one to a level, so they give way to nothing)
    for (let k = levels.length - 2; k >= 0; k--) {
      if (levels[k].below) continue;
      const next = levels.slice(k + 1).find(l => l.label);
      if (levels[k].label && next && next.z - levels[k].z < fs * 1.05 && k > 0) levels[k].label = false;
    }
    let lv = "";
    const tw = (w) => w.length * fs * 0.85 * 0.55;
    for (const l of levels) {
      lv += line(X(a) - fs * 0.4, Yz(l.z), X(a), Yz(l.z), "");
      if (l.below) {
        // inside the cut over its floor line; the first level below grade also says how many there are, after its level
        const t = l.label ? lvl(l.z).replace("-", "−") : "";
        if (t) s += `<text x="${f2(X(a) + fs * 0.3)}" y="${f2(Yz(l.z) - fs * 0.25)}" font-size="${f2(fs * 0.85)}" fill="${FIG.lot}" ${halo(fs)}>${t}</text>`;
        const first = Math.abs(l.z + bf) < 0.01;
        const words = `${bsm.levels} ${bsm.levels === 1 ? "level" : "levels"} below grade`, at = fs * 0.3 + (t ? tw(t) + fs * 0.6 : 0);
        if (first && l.label && at + tw(words) < Math.abs(X(z) - X(a)) - fs * 0.3)
          s += `<text x="${f2(X(a) + at)}" y="${f2(Yz(l.z) - fs * 0.25)}" font-size="${f2(fs * 0.85)}" fill="${FIG.lot}" ${halo(fs)}>${h(words)}</text>`;
      } else if (l.label) s += `<text x="${f2(X(a) - fs * 0.55)}" y="${f2(Yz(l.z) + fs * 0.3)}" font-size="${f2(fs * 0.85)}" text-anchor="end" fill="${FIG.lot}" ${halo(fs)}>${lvl(l.z)}</text>`;
    }
    s += `<g stroke="${FIG.lot}" stroke-width="0.8">${lv}</g>`;
    const hx = X(z) + fs * 0.6, body = zs[n];
    const cuts = extra > 0.05 ? [0, body, H] : [0, H];
    s += `<g stroke="${FIG.lot}" stroke-width="0.8" ${NS}>${line(hx, Yz(0), hx, Yz(H), "")}${cuts.map(c => line(hx - tk, Yz(c) + tk, hx + tk, Yz(c) - tk, "")).join("")}</g>`;
    const words = own ? `${n} storeys, own heights` : `${n} × ${lvl(f)} m`;
    if (words.length * fs * 0.85 * 0.55 < body - fs * 0.4) {
      const tx = hx + fs * 0.95, tyy = Yz(body / 2);
      s += `<text x="${f2(tx)}" y="${f2(tyy)}" font-size="${f2(fs * 0.85)}" text-anchor="middle" fill="${FIG.lot}" ${halo(fs)} transform="rotate(-90 ${f2(tx)} ${f2(tyy)})">${h(words)}</text>`;
    }
    // the height over the storeys, named as the roof's: a bare "+2.5" beside a benchmark band read as 2.5 m over the
    // benchmark (9 Dec 2026, a designer's pass on the pre-application package; the proposal was 1.0 m over it)
    if (extra > 0.05) s += `<text x="${f2(hx + fs * 0.4)}" y="${f2(Yz(body + extra / 2) + fs * 0.3 - (extra < fs ? fs * 0.6 : 0))}" font-size="${f2(fs * 0.85)}" fill="${FIG.lot}" ${halo(fs)}>roof ${lvl(extra)}</text>`;
  }

  // the labels, a thin leader joining any that moved to what it names
  for (const t of tags) {
    const at = Yz(t.z), moved = Math.abs(t.y - (at + fs * 0.35)) > fs * 0.4;
    if (moved || t.ax < s1) s += line(X(t.ax), at, colX - fs * 0.25, t.y - fs * 0.35, `stroke="${t.fill}" stroke-width="0.6"`);
    t.lines.forEach((l, i) => {
      s += `<text x="${f2(colX)}" y="${f2(t.y + i * step)}" font-size="${f2(fs)}" fill="${t.fill}"${t.weight ? ` font-weight="${t.weight}"` : ""} ${halo(fs)}>${h(l)}</text>`;
    });
  }
  return s + `</svg>`;
}
