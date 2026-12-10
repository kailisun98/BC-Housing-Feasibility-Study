/* Bubble plans (9 Dec 2026, Kai: "show approximate bubble program floor plans in the drawings tab"): each floor of the
   first plans as a program diagram, read from the layout the plans are drawn from (`layout.floors`). Zones of one use
   that touch are gathered into one bubble where together they still fill most of their box (`FILL_MIN`), so a strip of
   homes between the core and the end of the plate is one bubble and a corridor ringing a point tower's core stays four
   bands. Each bubble is a rounded shape in its use's tone, standing where its zones stand, named, with its area and,
   for homes, the count and the mix; a short link marks where a bubble opens off the corridor or the core; the ground
   floor shows its entry from the street. Floors laid out alike are drawn once. Approximate by design: the places and
   the sizes are the plans', the shapes are not. Drawn to Kai's conventions: project north (the quarter turn nearest
   true north, labels kept level), the north arrow bottom right, and no dimension lines (it is a diagram, 9 Dec 2026:
   "remove the dimensions" on the blocks). Pure: the caller passes the layouts and the plate's bearing. */

import { fmtNum, h } from "../core/util.js";
import { BLOCK_TONE, northArrow, projectTurn } from "./common.js";

const UNITS = { four_bed: "4b", three_bed_plus: "3b", two_bed: "2b", one_bed: "1b", studio: "studio" };
const INK = "#1f2933", SOFT = "#3d4652", LINE = "#5f6672";
// the uses a bubble can be, in the sheets' tones (common.js BLOCK_TONE); the homes take the one-bedroom's blue, the
// corridor is drawn open and dashed, as circulation
export const BUBBLE_KIND = {
  homes:           { name: "Homes",           fill: BLOCK_TONE.one_bed, stroke: "#4f87c2" },
  corridor:        { name: "Corridor",        fill: "#ffffff", stroke: "#8e8e8a", dash: "4 3" },
  core:            { name: "Core",            fill: BLOCK_TONE.core, stroke: "#6b6b66" },
  design_space:    { name: "Lobby",           fill: BLOCK_TONE.design_space, stroke: "#6f9a5e" },
  amenity:         { name: "Amenity",         fill: BLOCK_TONE.amenity, stroke: "#b8913a" },
  commercial:      { name: "Commercial",      fill: BLOCK_TONE.commercial, stroke: "#b8704c" },
  non_residential: { name: "Non-residential", fill: BLOCK_TONE.non_residential, stroke: "#b8893a" },
  services:        { name: "Services",        fill: BLOCK_TONE.services, stroke: "#8e8e8a" },
  storage:         { name: "Storage",         fill: BLOCK_TONE.services, stroke: "#8e8e8a" },
  other:           { name: "Other",           fill: BLOCK_TONE.other, stroke: "#9c8a64" },
};
const CIRCULATION = new Set(["corridor", "core", "design_space"]);
// a merged bubble must still fill this share of its box, or the two stay apart
const FILL_MIN = 0.85;

/* The use a zone counts as, with what keeps two zones of one use apart (a brief item by its label, a named space by
   its name); null for what is not program (a void, spare floor). */
function kindOf(z) {
  if (z.block === "void" || z.block === "spare") return null;
  if (UNITS[z.block] || UNITS[z.unit]) return "homes";
  if (z.block === "services") return z.storage ? "storage" : "services";
  if (z.block === "design_space") return `design_space:${z.name || ""}`;
  if (z.block === "other" || !BUBBLE_KIND[z.block]) return `other:${z.label || z.block || "other"}`;
  return z.block;
}
const baseKind = k => k.split(":")[0];

const boxOf = z => ({ x0: z.x, y0: z.y, x1: z.x + z.w, y1: z.y + z.d });
const areaOf = b => Math.max(1e-6, (b.x1 - b.x0) * (b.y1 - b.y0));
const join = (a, b) => ({ x0: Math.min(a.x0, b.x0), y0: Math.min(a.y0, b.y0), x1: Math.max(a.x1, b.x1), y1: Math.max(a.y1, b.y1) });
/* Two boxes share a wall: within `tol` across it and overlapping more than half a metre along it. */
function touch(a, b, tol = 0.3) {
  const gx = Math.max(a.x0, b.x0) - Math.min(a.x1, b.x1), gy = Math.max(a.y0, b.y0) - Math.min(a.y1, b.y1);
  return (gx <= tol && gy < -0.5) || (gy <= tol && gx < -0.5);
}

/* A floor's bubbles: [{kind, box, zones}], zones of one use that touch gathered while their box stays filled. */
export function bubblesOf(zones) {
  const cs = (zones || []).map(z => ({ kind: kindOf(z), box: boxOf(z), filled: z.w * z.d, zones: [z] })).filter(c => c.kind && c.filled > 0);
  for (let merged = true; merged;) {
    merged = false;
    for (let i = 0; i < cs.length && !merged; i++) for (let j = i + 1; j < cs.length && !merged; j++) {
      const a = cs[i], b = cs[j];
      if (a.kind !== b.kind || !touch(a.box, b.box)) continue;
      const u = join(a.box, b.box);
      if ((a.filled + b.filled) / areaOf(u) < FILL_MIN) continue;
      cs[i] = { kind: a.kind, box: u, filled: a.filled + b.filled, zones: a.zones.concat(b.zones) };
      cs.splice(j, 1);
      merged = true;
    }
  }
  return cs;
}

/* What a bubble says, longest first: its name, its area, and for homes the mix ("2 × 3b, 4 × 1b"). */
function wordsOf(c) {
  const k = baseKind(c.kind), m2 = `${fmtNum(Math.round(c.zones.reduce((n, z) => n + (Number(z.area_m2) || z.w * z.d), 0)))} m²`;
  if (k === "homes") {
    const n = c.zones.length, extra = c.zones.filter(z => z.extra).length;
    const by = Object.keys(UNITS).map(u => [u, c.zones.filter(z => (z.unit || z.block) === u).length]).filter(([, x]) => x);
    const mix = by.map(([u, x]) => `${x} × ${UNITS[u]}`).join(", ");
    return { name: `${n} ${n === 1 ? "home" : "homes"}`, short: String(n), lines: [m2, mix + (extra ? ` (${extra} extra)` : "")] };
  }
  const label = c.kind.includes(":") ? c.kind.slice(c.kind.indexOf(":") + 1) : "";
  const name = k === "design_space" ? (label || "Lobby") : k === "other" ? (label ? label[0].toUpperCase() + label.slice(1) : "Other") : k === "storage" ? "Storage lockers" : BUBBLE_KIND[k].name;
  return { name, short: k === "storage" ? "Storage" : "", lines: k === "corridor" ? [] : [m2] };
}

/* The quarter-turned page frame: lot metres to page units, the street at the bottom before the turn. */
function framer(X0, Y0, Wm, Dm, turn, s) {
  const t = ((Math.round(turn / 90) * 90) % 360 + 360) % 360, W = Wm * s, D = Dm * s;
  const pt = (x, y) => {
    const u = (x - X0) * s, v = (Y0 + Dm - y) * s;
    return t === 90 ? [D - v, u] : t === 180 ? [W - u, D - v] : t === 270 ? [v, W - u] : [u, v];
  };
  const rect = b => { const a = pt(b.x0, b.y0), c = pt(b.x1, b.y1); return { x: Math.min(a[0], c[0]), y: Math.min(a[1], c[1]), w: Math.abs(c[0] - a[0]), h: Math.abs(c[1] - a[1]) }; };
  return { pt, rect, W: t % 180 ? D : W, H: t % 180 ? W : D };
}

const f1 = v => v.toFixed(1);
const textW = (t, fs) => String(t).length * fs * 0.56;

/* A bubble's words inside it: as many lines as fit, along its length, turned upright where it stands tall. */
function labelOf(c, r) {
  const wd = wordsOf(c), tall = r.h > r.w * 1.6;
  const along = tall ? r.h - r.w * 0.45 : r.w - Math.min(r.w, r.h) * 0.45, across = (tall ? r.w : r.h) * 0.86;
  const NAME = 10.5, SUB = 9.5, lh = fs => fs * 1.3;
  const fit = rows => rows.every(([t, fs]) => textW(t, fs) <= along) && rows.reduce((n, [, fs]) => n + lh(fs), 0) <= across;
  let rows = [[wd.name, NAME, 600], ...wd.lines.filter(Boolean).map(t => [t, SUB, 400])];
  while (rows.length > 1 && !fit(rows)) rows = rows.slice(0, -1);
  if (!fit(rows)) rows = wd.short && fit([[wd.short, NAME, 600]]) ? [[wd.short, NAME, 600]] : [];
  if (!rows.length) return "";
  const cx = r.x + r.w / 2, cy = r.y + r.h / 2, total = rows.reduce((n, [, fs]) => n + lh(fs), 0);
  let y = -total / 2;
  const body = rows.map(([t, fs, wt]) => { y += lh(fs); return `<text x="0" y="${f1(y - fs * 0.3)}" font-size="${fs}"${wt === 600 ? ' font-weight="600"' : ""} text-anchor="middle" fill="${wt === 600 ? INK : SOFT}">${h(t)}</text>`; }).join("");
  return `<g transform="translate(${f1(cx)} ${f1(cy)})${tall ? " rotate(-90)" : ""}">${body}</g>`;
}

/* One floor (or a run of floors alike) drawn as bubbles over the plates; `B` every building's layout, `lv` the level. */
function floorSvg(B, lv, frame, ext, opts) {
  const { pt, rect, W, H } = frame, M = 30, MB = 46;
  const VW = W + 2 * M, VH = H + M + MB, at = (x, y) => { const p = pt(x, y); return [p[0] + M, p[1] + M]; };
  const R = b => { const r = rect(b); return { x: r.x + M, y: r.y + M, w: r.w, h: r.h }; };
  let s = "", links = "", labels = "", door = null;
  for (const o of B) {
    const P = o.plate || {}, pb = { x0: P.x, y0: P.y, x1: P.x + P.width_m, y1: P.y + P.depth_m }, pr = R(pb);
    const fl = o.floors && o.floors[lv];
    s += `<rect x="${f1(pr.x)}" y="${f1(pr.y)}" width="${f1(pr.w)}" height="${f1(pr.h)}" fill="#fbfbfa" stroke="${LINE}" stroke-width="0.9"${fl ? "" : ' stroke-dasharray="4 3"'}/>`;
    if (!fl) { s += `<text x="${f1(pr.x + pr.w / 2)}" y="${f1(pr.y + pr.h / 2 + 4)}" font-size="10" text-anchor="middle" fill="${SOFT}">roof</text>`; continue; }
    const cs = bubblesOf(fl.zones);
    for (const c of cs) {
      const k = BUBBLE_KIND[baseKind(c.kind)] || BUBBLE_KIND.other, r0 = R(c.box);
      const pad = Math.min(4, Math.min(r0.w, r0.h) * 0.14), r = { x: r0.x + pad, y: r0.y + pad, w: Math.max(1, r0.w - 2 * pad), h: Math.max(1, r0.h - 2 * pad) };
      const rr = Math.min(r.w, r.h) / 2;
      s += `<rect x="${f1(r.x)}" y="${f1(r.y)}" width="${f1(r.w)}" height="${f1(r.h)}" rx="${f1(rr)}" ry="${f1(rr)}" fill="${k.fill}" stroke="${k.stroke}" stroke-width="1.1"${k.dash ? ` stroke-dasharray="${k.dash}"` : ""}/>`;
      labels += labelOf(c, r);
    }
    // where a bubble opens off the corridor, the core or the lobby: a short link across the gap, at the middle of the
    // wall they share
    for (let i = 0; i < cs.length; i++) for (let j = 0; j < cs.length; j++) {
      const a = cs[i], b = cs[j], ka = baseKind(a.kind), kb = baseKind(b.kind);
      if (!CIRCULATION.has(kb) || ka === kb || (CIRCULATION.has(ka) && i > j) || !touch(a.box, b.box)) continue;
      const A = a.box, Bx = b.box, d = 6 / opts.s;
      const gx = Math.max(A.x0, Bx.x0) - Math.min(A.x1, Bx.x1), gy = Math.max(A.y0, Bx.y0) - Math.min(A.y1, Bx.y1);
      let p, q;
      if (gx > gy) {        // apart across x: the wall they share runs up the plan
        const x = Math.abs(A.x1 - Bx.x0) < Math.abs(A.x0 - Bx.x1) ? (A.x1 + Bx.x0) / 2 : (A.x0 + Bx.x1) / 2, ym = (Math.max(A.y0, Bx.y0) + Math.min(A.y1, Bx.y1)) / 2;
        p = at(x - d, ym); q = at(x + d, ym);
      } else {
        const y = Math.abs(A.y1 - Bx.y0) < Math.abs(A.y0 - Bx.y1) ? (A.y1 + Bx.y0) / 2 : (A.y0 + Bx.y1) / 2, xm = (Math.max(A.x0, Bx.x0) + Math.min(A.x1, Bx.x1)) / 2;
        p = at(xm, y - d); q = at(xm, y + d);
      }
      links += `<line x1="${f1(p[0])}" y1="${f1(p[1])}" x2="${f1(q[0])}" y2="${f1(q[1])}" stroke="${LINE}" stroke-width="1.1"/><circle cx="${f1(p[0])}" cy="${f1(p[1])}" r="1.7" fill="${LINE}"/><circle cx="${f1(q[0])}" cy="${f1(q[1])}" r="1.7" fill="${LINE}"/>`;
    }
    // the entry from the street on the ground floor: an arrow into the circulation that meets the plate's street face,
    // "entry" beside its tail
    if (lv === 0 && !door) {
      const c = cs.find(x => CIRCULATION.has(baseKind(x.kind)) && x.box.y0 <= P.y + 0.3);
      if (c) {
        const xm = (c.box.x0 + c.box.x1) / 2, p = at(xm, P.y - 20 / opts.s), q = at(xm, P.y - 2 / opts.s);
        const dx = q[0] - p[0], dy = q[1] - p[1], n = Math.hypot(dx, dy) || 1, ux = dx / n, uy = dy / n;
        s += `<line x1="${f1(p[0])}" y1="${f1(p[1])}" x2="${f1(q[0] - ux * 5)}" y2="${f1(q[1] - uy * 5)}" stroke="${INK}" stroke-width="1.3"/>`
          + `<polygon points="${f1(q[0])},${f1(q[1])} ${f1(q[0] - ux * 7 - uy * 4)},${f1(q[1] - uy * 7 + ux * 4)} ${f1(q[0] - ux * 7 + uy * 4)},${f1(q[1] - uy * 7 - ux * 4)}" fill="${INK}"/>`;
        labels += Math.abs(uy) > 0.5
          ? `<text x="${f1(p[0] + 5)}" y="${f1(p[1] + (uy < 0 ? 0 : 6))}" font-size="9.5" fill="${INK}">entry</text>`
          : `<text x="${f1(p[0])}" y="${f1(p[1] - 6)}" font-size="9.5" text-anchor="middle" fill="${INK}">entry</text>`;
        door = p;
      }
    }
  }
  // the street named outside the frame's street side, along it, clear of the entry's arrow
  const sm = at((ext.X0 + ext.X1) / 2, ext.Y0), c0 = at(ext.X0, ext.Y0), c1 = at(ext.X1, ext.Y1);
  const fx0 = Math.min(c0[0], c1[0]), fx1 = Math.max(c0[0], c1[0]), fy0 = Math.min(c0[1], c1[1]), fy1 = Math.max(c0[1], c1[1]);
  const side = Math.abs(sm[1] - fy1) < 1 ? "bottom" : Math.abs(sm[1] - fy0) < 1 ? "top" : Math.abs(sm[0] - fx0) < 1 ? "left" : "right";
  const flat = side === "bottom" || side === "top", mid = flat ? sm[0] : sm[1], doorAt = door ? (flat ? door[0] : door[1]) : null;
  const along = doorAt != null && Math.abs(doorAt - mid) < 34 ? mid + (doorAt <= mid ? 46 : -46) : mid;
  const st = side === "bottom" ? [along, fy1 + 36, 0] : side === "top" ? [along, fy0 - 16, 0] : side === "left" ? [fx0 - 16, along, -90] : [fx1 + 16, along, 90];
  labels += `<text x="${f1(st[0])}" y="${f1(st[1])}" font-size="9.5" text-anchor="middle" fill="${SOFT}" letter-spacing="0.6"${st[2] ? ` transform="rotate(${st[2]} ${f1(st[0])} ${f1(st[1])})"` : ""}>STREET</text>`;
  const arrow = opts.bearing != null ? northArrow(VW - 18, VH - 20, opts.bearing - opts.turn, 9) : "";
  return { svg: `<svg viewBox="0 0 ${f1(VW)} ${f1(VH)}" width="${f1(VW)}" height="${f1(VH)}" role="img" font-family="IBM Plex Sans, Helvetica, Arial, sans-serif"`, body: `<rect x="0" y="0" width="${f1(VW)}" height="${f1(VH)}" fill="#ffffff"/>${s}${links}${labels}${arrow}</svg>` };
}

/* The floor runs drawn alike: [[from, to]] by the zones every building has on them. */
function floorRuns(B) {
  const levels = Math.max(...B.map(o => (o.floors || []).length));
  const sig = lv => B.map(o => { const fl = o.floors && o.floors[lv]; return fl ? fl.zones.map(z => [z.block, z.unit || "", z.label || "", f1(z.x), f1(z.y), f1(z.w), f1(z.d)].join(",")).sort().join(";") : "-"; }).join("|");
  const runs = [];
  for (let lv = 0; lv < levels; lv++) {
    const last = runs[runs.length - 1];
    if (last && last.sig === sig(lv) && lv > 0 && last.from > 0) last.to = lv;
    else runs.push({ from: lv, to: lv, sig: sig(lv) });
  }
  return runs;
}

const levelNo = name => { const m = /^Level (\d+)$/i.exec(String(name || "")); return m ? m[1] : null; };
function runName(B, run) {
  const name = lv => ((B.find(o => o.floors && o.floors[lv]) || B[0]).floors[lv] || {}).name || (lv === 0 ? "Ground floor" : `Level ${lv + 1}`);
  if (run.from === run.to) return name(run.from);
  const a = levelNo(name(run.from)), b = levelNo(name(run.to));
  return a && b ? `Levels ${a} to ${b}` : `${name(run.from)} to ${name(run.to)}`;
}

/* The figure's body: every run of floors alike as a bubble plan, side by side, and the key. `B` is every building's
   layout (one for most forms); `bearing` the plate's bearing (the site's frame less the mass's own turn), or null. */
export function bubblePlansHtml(B, { bearing = null } = {}) {
  B = (B || []).filter(o => o && o.plate && o.floors && o.floors.length);
  if (!B.length) return "";
  const P = o => o.plate;
  const ext = { X0: Math.min(...B.map(o => P(o).x)), X1: Math.max(...B.map(o => P(o).x + P(o).width_m)), Y0: Math.min(...B.map(o => P(o).y)), Y1: Math.max(...B.map(o => P(o).y + P(o).depth_m)) };
  const Wm = Math.max(1, ext.X1 - ext.X0), Dm = Math.max(1, ext.Y1 - ext.Y0);
  const turn = bearing == null ? 0 : projectTurn(bearing), s = 460 / Math.max(Wm, Dm);
  const frame = framer(ext.X0, ext.Y0, Wm, Dm, turn, s);
  const used = new Set();
  const cells = floorRuns(B).map(run => {
    const here = B.filter(o => o.floors[run.from]);
    for (const o of here) for (const c of bubblesOf(o.floors[run.from].zones)) used.add(baseKind(c.kind));
    const homes = here.reduce((n, o) => n + o.floors[run.from].zones.filter(z => UNITS[z.block] || UNITS[z.unit]).length, 0);
    const alike = run.to - run.from + 1, name = runName(B, run);
    const { svg, body } = floorSvg(B, run.from, frame, ext, { s, turn, bearing });
    const head = `${homes ? `${homes} ${homes === 1 ? "home" : "homes"}${alike > 1 ? " a floor" : ""}` : "no homes"}${alike > 1 ? ` · ${alike} floors alike` : ""}`;
    return `<div class="bubble-floor"><div class="bubble-head"><b>${h(name)}</b> <span class="cont">· ${h(head)}</span></div>
      ${svg} aria-label="${h(`Bubble plan of ${name}, project north up: ${head}`)}">${body}</div>`;
  }).join("");
  const keys = Object.keys(BUBBLE_KIND).filter(k => used.has(k)).map(k => { const K = BUBBLE_KIND[k];
    return `<span class="bubble-key"><i style="background:${K.fill};border-color:${K.stroke}${K.dash ? ";border-style:dashed" : ""}"></i>${h(k === "design_space" ? "Lobby, design space" : K.name)}</span>`; }).join("");
  return `<div class="bubble-floors">${cells}</div>
    <div class="bubble-keys">${keys}<span class="bubble-key"><i class="bubble-link"></i>opens off the corridor or core</span></div>`;
}
