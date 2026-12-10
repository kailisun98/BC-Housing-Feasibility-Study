/* FIG 01 in 3D: a dependency-free orbitable axonometric drawn from massing.json. VIEW3D holds the view. */

import { h } from "../core/util.js";
import { BLOCK_TONE, BLOCK_WORD, FIG, HALF, halo, massParts, NS, programLayouts, sunShadows, SVG_OPEN } from "./common.js";
import { storeyZs } from "./section.js";   // the floor levels, as the section draws them (was used here unimported)
import { homeInk, homeWash, layoutHomes, PROGRAM_WASH } from "./homes.js";
import { state } from "../core/state.js";

/* FIG 01 in three dimensions: an orbitable axonometric of the lot, the setback envelope and the proposed mass (the
   outright mass is the plan's and the section's since 9 Dec 2026), drawn from the same massing.json. The camera turns about the lot's centre; azimuth and elevation live in VIEW3D so the
   view survives a re-render. No library: the boxes are projected and painted far to near. */
/* `shadows` and `program` are FIG 01's two switches, read by the plan as well: the equinox shadows on the ground, and
   the mass drawn as its program (every floor's blocks in their tones) in place of the plain box. */
export const VIEW3D = { mode: "plan", az: 35, el: 28, shadows: false, program: false };

/* What a block's walls say in the 3D program view, as Lotwise writes a unit on its faces ("U3 · 2 BED"): a home by its
   number, the homes board's (figures/homes.js), and its bedrooms; a shared room by its name, the stairs; halls and
   walkways say nothing. */
const BEDS = { studio: "STUDIO", one_bed: "1 BED", two_bed: "2 BED", three_bed_plus: "3 BED", four_bed: "4 BED" };
const wallWords = (z, no) => (BEDS[z.block] ? `${no ? `U${no} · ` : ""}${BEDS[z.block]}`
  : z.block === "corridor" ? "" : z.block === "core" ? (z.stairs === "exterior" ? "EXIT STAIR" : "STAIR")
  : String(z.name || z.label || BLOCK_WORD[z.block] || z.block).toUpperCase());
/* a block's tone darkened for its words, as Lotwise's are (its colour at 42%) */
const inkOf = hex => { const n = parseInt(String(hex).slice(1), 16); return Number.isFinite(n) ? `rgb(${Math.round(((n >> 16) & 255) * 0.42)},${Math.round(((n >> 8) & 255) * 0.42)},${Math.round((n & 255) * 0.42)})` : "#333"; };

/* a height as the section and the captions print it: one decimal, or two where the massing has them (88.45) */
const heightWords = v => { const r = Math.round(Number(v) * 100) / 100; return Math.abs(r * 10 - Math.round(r * 10)) < 1e-6 ? r.toFixed(1) : r.toFixed(2); };

/* `reach`: how far round the lot the frame reaches, in metres (a laneway house's own views take less, so the house reads
   at a size, figures/lane-plans.js). */
export function fig3d(m, ctx, az = VIEW3D.az, el = VIEW3D.el, fsIn = null, reach = 30) {
  const W = m.lot.frontage_m, D = m.lot.depth_m;
  const masses = Object.fromEntries(m.masses.map(x => [x.name, x]));
  const a = az * Math.PI / 180, e = el * Math.PI / 180;
  const ca = Math.cos(a), sa = Math.sin(a), ce = Math.cos(e), se = Math.sin(e);
  const cx = W / 2, cy = D / 2;
  const fs = fsIn || Math.max(2.2, Math.max(W, D) / 34);
  // metres to the picture plane; y runs away from the street, z up; the viewer starts on the street side
  const proj = ([x, y, z = 0]) => {
    const rx = (x - cx) * ca - (y - cy) * sa, ry = (x - cx) * sa + (y - cy) * ca;
    return { x: rx, y: -(z * ce + ry * se), d: ry * ce - z * se };
  };
  const poly = (ring, attrs) => {
    const P = ring.map(proj);
    return `<polygon points="${P.map(p => `${p.x.toFixed(2)},${p.y.toFixed(2)}`).join(" ")}" ${attrs} ${NS}/>`;
  };
  const line = (p, q, attrs) => {
    const A = proj(p), B = proj(q);
    return `<line x1="${A.x.toFixed(2)}" y1="${A.y.toFixed(2)}" x2="${B.x.toFixed(2)}" y2="${B.y.toFixed(2)}" ${attrs} ${NS}/>`;
  };
  // a tree as a lollipop: a stem and a crown, in the half tone
  const tree = (t, opacity) => {
    const top = (t.crown * 1.4) + 2.5, c = proj([t.x, t.y, top]);
    return line([t.x, t.y, 0], [t.x, t.y, top], `stroke="${HALF.treeLine}" stroke-width="0.8"`) +
      `<circle cx="${c.x.toFixed(2)}" cy="${c.y.toFixed(2)}" r="${t.crown}" fill="${HALF.tree}" fill-opacity="${opacity}" stroke="${HALF.treeLine}" stroke-width="0.6" ${NS}/>`;
  };
  // words on a wall, as Kai's R1-1 tool (Lotwise) paints a home's name on its faces (9 Dec 2026, Kai: "with program
  // selected, show the units in text on the surfaces like the R1-1 tool"): laid in the wall's own plane by an affine
  // map of the picture (the projection is parallel), reading left to right on the page, sized to the wall; left off a
  // wall seen nearly edge on, or one too small for words that read
  const faceText = (p, q, z0, z1, words, ink) => {
    let a0 = p, b0 = q;
    if (proj([q[0], q[1], z0]).x < proj([p[0], p[1], z0]).x) [a0, b0] = [q, p];
    const len = Math.hypot(b0[0] - a0[0], b0[1] - a0[1]), tall = z1 - z0;
    if (len < 0.8 || !words) return "";
    const o = proj([a0[0], a0[1], z0]), b = proj([b0[0], b0[1], z0]), u = proj([a0[0], a0[1], z0 + 1]);
    const ex = [(b.x - o.x) / len, (b.y - o.y) / len], ey = [u.x - o.x, u.y - o.y];
    if (Math.abs(ex[0] * ey[1] - ex[1] * ey[0]) < 0.3) return "";
    const size = Math.min(tall * 0.34, (len - 0.4) / Math.max(1, words.length * 0.64));
    if (size < 0.75) return "";
    return `<text transform="matrix(${ex[0].toFixed(4)} ${ex[1].toFixed(4)} ${(-ey[0]).toFixed(4)} ${(-ey[1]).toFixed(4)} ${o.x.toFixed(2)} ${o.y.toFixed(2)})" x="${(len / 2).toFixed(2)}" y="${(-tall / 2).toFixed(2)}" font-size="${size.toFixed(2)}" font-weight="700" letter-spacing="0.04" fill="${ink}" text-anchor="middle" dominant-baseline="central">${h(words)}</text>`;
  };
  // a box from a footprint ring: the top and the four sides, painted far to near; `label` {words, ink} on the sides
  // that face the viewer
  const box = (ring, z0, z1, fill, stroke, opacity, floors, label = null) => {
    const faces = [];
    const n = ring.length;
    // the ring's turn, so each side's outward normal is known
    const ccw = ring.reduce((s, p, i) => { const q = ring[(i + 1) % n]; return s + p[0] * q[1] - q[0] * p[1]; }, 0) > 0;
    for (let i = 0; i < n; i++) {
      const p = ring[i], q = ring[(i + 1) % n];
      faces.push({ ring: [[p[0], p[1], z0], [q[0], q[1], z0], [q[0], q[1], z1], [p[0], p[1], z1]], side: [p, q] });
    }
    faces.push({ ring: ring.map(([x, y]) => [x, y, z1]), top: true });
    for (const f of faces) f.depth = f.ring.reduce((s, p) => s + proj(p).d, 0) / f.ring.length;
    faces.sort((u, v) => v.depth - u.depth);
    let s = "";
    for (const f of faces) {
      s += poly(f.ring, `fill="${fill}" fill-opacity="${f.top ? Math.min(1, opacity + 0.15) : opacity}" stroke="${stroke}" stroke-width="1" stroke-linejoin="round"`);
      if (label && f.side) {
        const [p, q] = f.side, dx = q[0] - p[0], dy = q[1] - p[1], nx = ccw ? dy : -dy, ny = ccw ? -dx : dx;
        // facing the viewer: its outward normal against the direction the depth grows in
        if (nx * sa + ny * ca < -1e-9) s += faceText(p, q, z0, z1, label.words, label.ink);
      }
      if (floors && f.side) {
        // the floors' own levels where the mass carries them (a taller ground floor, a storey's own height, 5 Dec 2026)
        const zs = floors.zs ? floors.zs.filter(z => z > z0 + 0.05 && z < z1 - 0.05) : Array.from({ length: Math.max(0, floors.storeys - 1) }, (_, k) => z0 + (k + 1) * floors.f2f).filter(z => z < z1);
        for (const z of zs) s += line([f.side[0][0], f.side[0][1], z], [f.side[1][0], f.side[1][1], z], `stroke="${stroke}" stroke-width="0.6" stroke-opacity="0.5"`);
      }
    }
    return s;
  };
  let body = "";
  // the context on the ground first, in half tone, then the lot, the envelope, the masses and the trees
  if (ctx.osm) body += poly([[ctx.xmin, ctx.ymin], [ctx.xmax, ctx.ymin], [ctx.xmax, ctx.ymax], [ctx.xmin, ctx.ymax]], `fill="${HALF.parcel}" stroke="none"`);
  for (const g of ctx.ground) body += poly(g.ring, g.seam ? `fill="${g.fill}" stroke="${g.fill}" stroke-width="0.6" stroke-linejoin="round"` : `fill="${g.fill}" stroke="${HALF.line}" stroke-width="0.8"${g.dash ? ` stroke-dasharray="3 2"` : ""}`);
  body += poly(m.lot.polygon, `fill="#ffffff" stroke="${FIG.lot}" stroke-width="1.2"`);
  body += poly(m.envelope.polygon, `fill="none" stroke="${FIG.env}" stroke-width="1" stroke-dasharray="4 3"`);
  if (VIEW3D.shadows && masses.proposed && ctx.osm && ctx.osm.bearing != null) {
    for (const sh of sunShadows(massParts(masses.proposed), ctx.osm.bearing, ctx.osm.lat).sort((u, v) => v.len - u.len)) {
      body += `<g opacity="0.16">${sh.rings.map(r => poly(r.map(([x, y]) => [x, y, 0]), `fill="#1f2933" stroke="none"`)).join("")}</g>`;
      const t = proj([sh.tip[0], sh.tip[1], 0]);
      body += `<text x="${t.x.toFixed(2)}" y="${t.y.toFixed(2)}" font-size="${(fs * 0.8).toFixed(2)}" text-anchor="middle" fill="${FIG.grey}" ${halo(fs)}>${sh.label}</text>`;
    }
  }
  // the buildings around, the trees and the masses are painted far to near so a tree behind a mass stays behind it
  const items = [];
  for (const b of ctx.buildings) {
    const depth = b.polygon.reduce((s, [x, y]) => s + proj([x, y, 0]).d, 0) / b.polygon.length;
    items.push({ d: depth, s: box(b.polygon, 0, b.height, HALF.building, HALF.line, 0.95, null) });
  }
  // a building that stays on the lot (massing's lot.existing: the house an owner keeps, a common house), a box of its
  // height a shade darker than the neighbours' (9 Dec 2026: a laneway house stood alone on its lot in 3D, the house it
  // is built behind missing); 3 m a storey where only the storeys are known, else 7.5 m
  for (const ex of m.lot.existing || []) {
    if (!ex.ring || ex.ring.length < 3) continue;
    const ht = Number(ex.height_m) || (Number(ex.levels) ? Number(ex.levels) * 3 : 7.5);
    items.push({ d: ex.ring.reduce((s, [x, y]) => s + proj([x, y, 0]).d, 0) / ex.ring.length, s: box(ex.ring, 0, ht, "#d3d0c8", FIG.grey, 0.95, null) });
  }
  for (const t of ctx.streetTrees.concat(ctx.osmTrees)) items.push({ d: proj([t.x, t.y, 0]).d, s: tree(t, 0.35) });
  for (const t of ctx.trees) if (t.retained) items.push({ d: proj([t.x, t.y, 0]).d, s: tree(t, 0.45) });
  // the outright mass is not drawn in 3D (9 Dec 2026, Kai: "in 3d, hide the outright as well"; it hid the program's
  // colours before): the plan's dashed outline and the section's outline say it
  if (masses.proposed) {
    const p = masses.proposed;
    const depth = p.footprint.reduce((s, [x, y]) => s + proj([x, y, 0]).d, 0) / p.footprint.length;
    // a stepped mass is its tiers stacked, each with its own outline (massing's `tiers`); the upper ones painted last
    // the program in place of the plain box, where it is asked for: every floor's blocks as boxes in their tones,
    // floor on floor from the ground up, each floor's far blocks first; turned with the mass
    const drawn = VIEW3D.program && state.run ? programLayouts(state.run.layout, p) : [];
    const ringDepth = ring => ring.reduce((s, [x, y]) => s + proj([x, y, 0]).d, 0) / ring.length;
    const plainBuilding = b => box(b.footprint, 0, b.height_m, FIG.proposedFill, FIG.proposedStroke, 0.45, { storeys: b.storeys, f2f: b.height_m / b.storeys, zs: Array.from({ length: b.storeys }, (_, k) => k * b.height_m / b.storeys) });
    if (drawn.length) {
      // every building of a form from its own layout; one with no layout that matches it is drawn plain. Each home in
      // its own colour with its number on its walls, as the homes board draws it (10 Dec 2026, Kai: "yes fix the section
      // and 3d"); the other blocks in their tones
      const nos = layoutHomes(state.run.layout).of;
      for (const { L: Lp, mass } of drawn) {
        const pl = Lp.plate, t = (pl.angle_deg || 0) * Math.PI / 180, ct = Math.cos(t), st = Math.sin(t), mx = pl.x + pl.width_m / 2, my = pl.y + pl.depth_m / 2, f2f = pl.floor_to_floor_m || mass.floor_to_floor_m || (mass.height_m && mass.storeys ? mass.height_m / mass.storeys : 3);
        let s = "";
        for (const fl of Lp.floors) {
          const blocks = fl.zones.filter(z => z.block !== "spare" && z.block !== "void").map(z => {
            const ring = [[z.x, z.y], [z.x + z.w, z.y], [z.x + z.w, z.y + z.d], [z.x, z.y + z.d]].map(([x, y]) => [mx + (x - mx) * ct - (y - my) * st, my + (x - mx) * st + (y - my) * ct]);
            const no = nos.get(z);
            return { ring, no, tone: no ? homeWash(no, PROGRAM_WASH) : BLOCK_TONE[z.block] || "#eeeeee", words: wallWords(z, no), d: ring.reduce((a, q) => a + proj([q[0], q[1], fl.z]).d, 0) / 4 };
          }).sort((u, v) => v.d - u.d);
          for (const b of blocks) s += box(b.ring, fl.z, fl.z + f2f, b.tone, "#5f6672", 0.97, null, b.words ? { words: b.words, ink: b.no ? homeInk(b.no) : inkOf(b.tone) } : null);
        }
        items.push({ d: ringDepth(mass.footprint), s });
      }
      // the exit stairs outside and the open walkways to them (stair_between: one stair between a courtyard form's
      // buildings, or each building's own beyond the face its upper homes open onto), as Lotwise draws them: a grey box
      // to the top landing and a guard over it, named, and a slab at each floor a walkway serves
      for (const rec of [state.run.layout.between, state.run.layout.exterior]) {
        if (!rec || !rec.drawn || drawn.some(x => Number(x.L.plate.angle_deg) || 0)) continue;
        const zAt = lv => Math.max(0, ...drawn.map(x => { const f = x.L.floors.find(g => Number(g.level) === Number(lv)); return f ? Number(f.z) || 0 : 0; }));
        const ringOf = r => [[r.x, r.y], [r.x + r.w, r.y], [r.x + r.w, r.y + r.d], [r.x, r.y + r.d]];
        for (const w of [...(rec.walks || []), ...(rec.bridges || [])]) for (const lv of w.levels || []) {
          const z = zAt(lv);
          items.push({ d: ringDepth(ringOf(w)) - 1e-3, s: box(ringOf(w), z - 0.25, z, "#b8bec6", "#5f6672", 0.97, null) });
        }
        for (const st of rec.stairs || (rec.stair ? [rec.stair] : [])) {
          const top = zAt((st.levels || [0, 0])[1]) + 1.07;
          items.push({ d: ringDepth(ringOf(st)), s: box(ringOf(st), 0, top, "#b8bec6", "#5f6672", 0.97, null, { words: "EXIT STAIR", ink: inkOf("#b8bec6") }) });
        }
      }
      for (const b of (p.buildings && p.buildings.length > 1 ? p.buildings : [])) if (!drawn.some(x => x.mass === b)) items.push({ d: ringDepth(b.footprint), s: plainBuilding(b) });
    } else if (p.buildings && p.buildings.length > 1) p.buildings.forEach(b => items.push({ d: ringDepth(b.footprint), s: plainBuilding(b) }));
    else if (p.tiers && p.tiers.length > 1) p.tiers.forEach((t, k) => items.push({ d: depth - k * 1e-4, s: box(t.footprint, t.base_z, t.base_z + t.height_m, FIG.proposedFill, FIG.proposedStroke, 0.45, { storeys: t.storeys, f2f: p.floor_to_floor_m, zs: storeyZs(p) }) }));
    else items.push({ d: depth, s: box(p.footprint, p.base_z || 0, (p.base_z || 0) + p.height_m, FIG.proposedFill, FIG.proposedStroke, 0.45, { storeys: p.storeys, f2f: p.floor_to_floor_m, zs: storeyZs(p) }) });
  }
  // the outright mass sits inside the proposed one: paint it right before the proposed box
  const prop = items.find(i => i.d !== -1e9 && i.s.includes(FIG.proposedFill));
  for (const i of items) if (i.d === -1e9) i.d = prop ? prop.d + 1e-6 : 0;
  items.sort((u, v) => v.d - u.d);
  body += items.map(i => i.s).join("");
  // the street names, each at the point of its road nearest the lot (outside it), so they stay in the frame as the
  // view turns; drawn last, over the buildings around, with a paper halo, so none is hidden behind a block
  const bbN = m.lot.bbox || [0, 0, W, D];
  let names = (ctx.labels || []).map(l => ({ at: l.at, text: l.text, strong: l.strong }));
  if (ctx.roads && ctx.roads.length) {
    const best = new Map();
    for (const rd of ctx.roads) {
      if (!rd.name || /^(footway|cycleway|path|steps|pedestrian|track|bridleway)$/.test(rd.kind)) continue;
      const pts = rd.points;
      for (let i = 0; i + 1 < pts.length; i++) {
        const [xa, ya] = pts[i], [xb, yb] = pts[i + 1], L = Math.hypot(xb - xa, yb - ya), n = Math.max(1, Math.ceil(L / 2));
        for (let j = 0; j <= n; j++) {
          const x = xa + (xb - xa) * j / n, y = ya + (yb - ya) * j / n;
          if (x > bbN[0] - 4 && x < bbN[2] + 4 && y > bbN[1] - 4 && y < bbN[3] + 4) continue;
          const d = Math.hypot(x - cx, y - cy), was = best.get(rd.name);
          if (!was || d < was.d) best.set(rd.name, { d, at: [x, y], text: rd.name, strong: rd.front });
        }
      }
    }
    names = [...best.values()];
  }
  const b = m.policy_benchmark;
  if (b && b.height_m && masses.proposed) {
    for (const z of b.height_m) body += poly(masses.proposed.footprint.map(([x, y]) => [x, y, z]), `fill="none" stroke="${FIG.bench}" stroke-width="1" stroke-dasharray="4 3"`);
  }
  // a steady frame: the largest extent the drawing can reach at any azimuth and any tilt the orbit allows (8° to
  // 80°), so neither turning nor tilting ever rescales it; a drag reads as one object turning in a fixed window
  // the frame reaches the lot and about 30 m round it, as the plan frames it (20 Nov 2026: the whole 120 m of mapped
  // context, so the lot was a thumbnail in it); the context past it runs to the card's edge
  const corners = [[ctx.xmin, ctx.ymin], [ctx.xmax, ctx.ymin], [ctx.xmax, ctx.ymax], [ctx.xmin, ctx.ymax]];
  const bbL = m.lot.bbox || [0, 0, W, D];
  const lotR = Math.max(...[[bbL[0], bbL[1]], [bbL[2], bbL[1]], [bbL[2], bbL[3]], [bbL[0], bbL[3]]].map(([x, y]) => Math.hypot(x - cx, y - cy))) + reach;
  const R = Math.min(ctx.frameRadius || Math.max(...corners.map(([x, y]) => Math.hypot(x - cx, y - cy))), lotR);
  const zmax = Math.max(...m.masses.map(x => (x.base_z || 0) + x.height_m), 1);
  const tilts = [8, 20, 35, 50, 65, 80].map(t => t * Math.PI / 180);
  const top = Math.max(...tilts.map(t => zmax * Math.cos(t) + R * Math.sin(t))), bottom = R * Math.sin(tilts[tilts.length - 1]);
  const pad = fs * 1.5;
  const x0 = -R - pad - fs * 3, x1 = R + pad + fs * 3, y0 = -top - pad - fs, y1 = bottom + pad;
  // labels: the heights, led off the near top corner of each mass so they sit beside the building, not on its faces,
  // on the side the corner is on unless the frame leaves the words no room there (a phone, 20 Nov 2026)
  const labels = [];
  const nearest = ring => ring.map(([x, y]) => [x, y]).sort((u, v) => proj(u).d - proj(v).d)[0];
  // every corner of every mass on the picture plane, so the labels can stand clear of all of them
  const pts = [];
  for (const x of m.masses) for (const [px, py] of x.footprint) for (const z of [x.base_z || 0, (x.base_z || 0) + x.height_m]) pts.push(proj([px, py, z]));
  const minX = Math.min(...pts.map(p => p.x)), maxX = Math.max(...pts.map(p => p.x));
  let lastY = null;
  for (const [name, colour, weight] of [["proposed", FIG.proposedStroke, 600]]) {
    const x = masses[name]; if (!x) continue;
    const c = nearest(x.footprint); const t = proj([c[0], c[1], (x.base_z || 0) + x.height_m]);
    const room = { "-1": minX - fs * 0.9 - x0, "1": x1 - (maxX + fs * 0.9) };
    // the full words where a side has room for them, else the height and the name only
    const long = `${name} ${x.storeys} storeys, ${heightWords(x.height_m)} m`;
    const words = Math.max(room[-1], room[1]) >= long.length * fs * 0.56 ? long : `${heightWords(x.height_m)} m ${name}`, len = words.length * fs * 0.56;
    let side = t.x < 0 ? -1 : 1;                         // out on the side the near corner is on
    if (room[side] < len && room[-side] >= len) side = -side;
    let lx = side < 0 ? minX - fs * 0.9 : maxX + fs * 0.9;
    if (room[side] < len) lx = side < 0 ? x0 + len : x1 - len;   // neither side has room: held inside the frame
    let ly = t.y + fs * 0.35;
    if (lastY != null && Math.abs(ly - lastY) < fs * 1.4) ly = lastY + fs * 1.4;
    lastY = ly;
    labels.push(`<line x1="${t.x.toFixed(2)}" y1="${t.y.toFixed(2)}" x2="${(lx - side * fs * 0.3).toFixed(2)}" y2="${(ly - fs * 0.35).toFixed(2)}" stroke="${colour}" stroke-width="0.8" ${NS}/>`
      + `<circle cx="${t.x.toFixed(2)}" cy="${t.y.toFixed(2)}" r="${(fs * 0.18).toFixed(2)}" fill="${colour}"/>`
      + `<text x="${lx.toFixed(2)}" y="${ly.toFixed(2)}" font-size="${fs.toFixed(2)}" font-weight="${weight}" fill="${colour}" text-anchor="${side < 0 ? "end" : "start"}" ${halo(fs)}>${h(words)}</text>`);
  }
  let streets = "";
  for (const l of names) {
    const c = proj(l.at), half = String(l.text).length * fs * 0.25;
    if (c.x - half < x0 || c.x + half > x1 || c.y < y0 + fs || c.y > y1 - fs * 0.5) continue;   // only the names the frame holds whole
    streets += `<text x="${c.x.toFixed(2)}" y="${(c.y + fs * 0.35).toFixed(2)}" font-size="${(fs * 0.9).toFixed(2)}" text-anchor="middle" fill="${l.strong ? FIG.grey : HALF.text}"${l.strong ? ` font-weight="600"` : ""} ${halo(fs)}>${h(l.text)}</text>`;
  }
  return `<svg ${SVG_OPEN} class="fig-axon" viewBox="${x0.toFixed(2)} ${y0.toFixed(2)} ${(x1 - x0).toFixed(2)} ${(y1 - y0).toFixed(2)}" tabindex="0" aria-label="Axonometric of the lot, its surroundings in half tone, the setback envelope and the proposed mass; drag or use the arrow keys to turn it">${body}${streets}${labels.join("")}</svg>`;
}
