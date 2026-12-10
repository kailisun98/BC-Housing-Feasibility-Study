/* Bubble plans (9 Dec 2026, Kai: "show approximate bubble program floor plans in the drawings tab"; then "I meant have
   bubble plans be drawn for the interiors themselves in each unit like in the other tools"): each floor of the first
   plans as a program diagram, read from the layout the plans are drawn from (`layout.floors`). Each home is drawn where
   the plans place it, outlined, with its rooms as bubbles inside it, as the homes board and the laneway plans draw
   theirs (figures/home-rooms.js: the living room and kitchen on the day side, the bedrooms and bath on the night side,
   the windows on the plate's edge, the door towards the corridor); its kind and area are written in its living room.
   The rooms the residents share (amenity, a common room, a guest room) are drawn the same way. The corridor, the cores,
   the lobby, the services and the shops stay one bubble a use: zones of one use that touch are gathered where together
   they still fill most of their box (`FILL_MIN`), so a corridor ringing a point tower's core stays four bands. A short
   link marks where a home or a space opens off the corridor or the core (a home's at its door); the ground floor shows
   its entry from the street. Floors laid out alike are drawn once. Approximate by design: the places and the sizes are
   the plans', the rooms are a diagram. Drawn to Kai's conventions: project north (the quarter turn nearest true north,
   labels kept level), the north arrow bottom right, and no dimension lines (it is a diagram, 9 Dec 2026: "remove the
   dimensions" on the blocks). Pure: the caller passes the layouts and the plate's bearing.

   Every bedroom on a window (10 Dec 2026, Kai: "bedrooms all need windows ... refine and polish how these unit bubbles
   look"): the rooms come from home-rooms.js, which keeps the living room and every bedroom on the home's window wall
   (a corner home's other outside wall too, `sideFace`); each of those rooms has a window drawn in the wall where it
   meets the outside, a plan's window: a gap in the wall between two thin lines with the glass between. The room names
   sit a step quieter than the home's tag, and the entry is named where it fits. */

import { fmtNum, h } from "../core/util.js";
import { BLOCK_TONE, northArrow, projectTurn } from "./common.js";
import { homeRooms, ROOM_TONE, sharedRooms, sideFace, windowFace, WINDOW_ROOMS } from "./home-rooms.js";

const UNITS = { four_bed: "4b", three_bed_plus: "3b", two_bed: "2b", one_bed: "1b", studio: "studio" };
const KIND_NAME = { four_bed: "Four-bedroom", three_bed_plus: "Three-bedroom", two_bed: "Two-bedroom", one_bed: "One-bedroom", studio: "Studio" };
const INK = "#1f2933", SOFT = "#3d4652", LINE = "#5f6672", ROOM_LINE = "#7d8590";
// the uses a bubble can be, in the sheets' tones (common.js BLOCK_TONE); the corridor is drawn open and dashed, as
// circulation; homes and shared rooms are drawn with their rooms (ROOMED), so their tones are the key's fallback only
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
// drawn as a box with its rooms in it, one zone each: a home, and a room the residents share
export const ROOMED = new Set(["homes", "amenity", "other"]);
// a merged bubble must still fill this share of its box, or the two stay apart
const FILL_MIN = 0.85;
// the rooms' tones in the key, in reading order (home-rooms.js ROOM_TONE)
const ROOM_WORD = [["living", "Living, kitchen"], ["bed", "Bedroom"], ["wet", "Bath"], ["store", "Storage, laundry"], ["den", "Den"],
  ["stair", "Stair in a home"], ["door", "Entry, hall"], ["shared", "Shared room"]];
// a room's name on the plan where home-rooms.js leaves it blank (it writes the home's tag in the entry on the homes board)
const ROOM_NAME = { door: ["Entry", ""], entry: ["Entry", ""] };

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
const unitOf = z => (UNITS[z.block] ? z.block : z.unit);

const boxOf = z => ({ x0: z.x, y0: z.y, x1: z.x + z.w, y1: z.y + z.d });
const areaOf = b => Math.max(1e-6, (b.x1 - b.x0) * (b.y1 - b.y0));
const join = (a, b) => ({ x0: Math.min(a.x0, b.x0), y0: Math.min(a.y0, b.y0), x1: Math.max(a.x1, b.x1), y1: Math.max(a.y1, b.y1) });
/* Two boxes share a wall: within `tol` across it and overlapping more than half a metre along it. */
function touch(a, b, tol = 0.3) {
  const gx = Math.max(a.x0, b.x0) - Math.min(a.x1, b.x1), gy = Math.max(a.y0, b.y0) - Math.min(a.y1, b.y1);
  return (gx <= tol && gy < -0.5) || (gy <= tol && gx < -0.5);
}

/* A floor's bubbles: [{kind, box, zones}], zones of one use that touch gathered while their box stays filled; a home and a
   shared room are never gathered (each is drawn with its own rooms). */
export function bubblesOf(zones) {
  const cs = (zones || []).map(z => ({ kind: kindOf(z), box: boxOf(z), filled: z.w * z.d, zones: [z] })).filter(c => c.kind && c.filled > 0);
  for (let merged = true; merged;) {
    merged = false;
    for (let i = 0; i < cs.length && !merged; i++) for (let j = i + 1; j < cs.length && !merged; j++) {
      const a = cs[i], b = cs[j];
      if (a.kind !== b.kind || ROOMED.has(baseKind(a.kind)) || !touch(a.box, b.box)) continue;
      const u = join(a.box, b.box);
      if ((a.filled + b.filled) / areaOf(u) < FILL_MIN) continue;
      cs[i] = { kind: a.kind, box: u, filled: a.filled + b.filled, zones: a.zones.concat(b.zones) };
      cs.splice(j, 1);
      merged = true;
    }
  }
  return cs;
}

/* What a bubble of one use says: its name, and its area. */
function wordsOf(c) {
  const k = baseKind(c.kind), m2 = `${fmtNum(Math.round(c.zones.reduce((n, z) => n + (Number(z.area_m2) || z.w * z.d), 0)))} m²`;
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
const textW = (t, fs, wt = 400) => String(t).length * fs * (wt === 600 ? 0.61 : 0.56);
const lineH = fs => fs * 1.22;
/* Lines of text, each [text, size, weight], stacked in a box `w` × `h` on the page. */
const stackFits = (rows, w, h) => rows.every(([t, fs, wt]) => textW(t, fs, wt) <= w - 4) && rows.reduce((n, [, fs]) => n + lineH(fs), 0) <= h - 2;
function stackSvg(rows, cx, cy, up = false, ink = false) {
  const total = rows.reduce((n, [, fs]) => n + lineH(fs), 0);
  let y = -total / 2;
  const body = rows.map(([t, fs, wt]) => { y += lineH(fs); return `<text x="0" y="${f1(y - fs * 0.28)}" font-size="${fs}"${wt === 600 ? ' font-weight="600"' : ""} text-anchor="middle" fill="${wt === 600 || ink ? INK : SOFT}">${h(t)}</text>`; }).join("");
  return `<g transform="translate(${f1(cx)} ${f1(cy)})${up ? " rotate(-90)" : ""}">${body}</g>`;
}

/* A bubble's words inside it: as many lines as fit, along its length, turned upright where it stands tall. */
function labelOf(c, r) {
  const wd = wordsOf(c), tall = r.h > r.w * 1.6;
  const along = tall ? r.h - r.w * 0.45 : r.w - Math.min(r.w, r.h) * 0.45, across = (tall ? r.w : r.h) * 0.86;
  const NAME = 10.5, SUB = 9.5;
  const fit = rows => rows.every(([t, fs]) => textW(t, fs) <= along) && rows.reduce((n, [, fs]) => n + fs * 1.3, 0) <= across;
  let rows = [[wd.name, NAME, 600], ...wd.lines.filter(Boolean).map(t => [t, SUB, 400])];
  while (rows.length > 1 && !fit(rows)) rows = rows.slice(0, -1);
  if (!fit(rows)) rows = wd.short && fit([[wd.short, NAME, 600]]) ? [[wd.short, NAME, 600]] : [];
  if (!rows.length) return "";
  return stackSvg(rows, r.x + r.w / 2, r.y + r.h / 2, tall);
}

/* A room's name in its bubble, in the quieter ink under the home's tag: across where it fits, else its short form, else
   up the bubble. */
function roomName(room, r) {
  const [name, short] = ROOM_NAME[room.key] || [room.name, room.short];
  for (const up of [false, true]) for (const t of [name, short]) for (const fs of [9, 8]) {
    if (t && stackFits([[t, fs, 400]], up ? r.h : r.w, up ? r.w : r.h)) return stackSvg([[t, fs, 400]], r.x + r.w / 2, r.y + r.h / 2, up);
  }
  return "";
}

/* A window in the home's wall where the room `room` (a lot box) meets its outside face `f` of the home `z`: the middle of
   that stretch, at least 0.6 m and kept 0.35 m from its ends, drawn as a plan draws one (a gap in the wall between two
   thin lines, the glass a hairline between them). "" where the room does not meet that face. */
function windowSvg(room, z, f, R, s) {
  const e = 0.03, y = f === "y0" ? z.y : f === "y1" ? z.y + z.d : null, x = f === "x0" ? z.x : f === "x1" ? z.x + z.w : null;
  const meets = y != null ? Math.abs((f === "y0" ? room.y : room.y + room.d) - y) < e : Math.abs((f === "x0" ? room.x : room.x + room.w) - x) < e;
  if (!meets) return "";
  const a0 = y != null ? room.x : room.y, a1 = y != null ? room.x + room.w : room.y + room.d, len = a1 - a0;
  const inset = Math.max(0.35, len * 0.18);
  if (len - 2 * inset < 0.6) return "";
  const b0 = a0 + inset, b1 = a1 - inset;
  const p = R(y != null ? { x0: b0, y0: y, x1: b1, y1: y } : { x0: x, y0: b0, x1: x, y1: b1 });
  const t = Math.max(2.6, Math.min(4, 0.2 * s)), flat = p.h < p.w;
  const r = flat ? { x: p.x, y: p.y - t / 2, w: p.w, h: t } : { x: p.x - t / 2, y: p.y, w: t, h: p.h };
  const glass = flat ? `x1="${f1(r.x)}" y1="${f1(p.y)}" x2="${f1(r.x + r.w)}" y2="${f1(p.y)}"` : `x1="${f1(p.x)}" y1="${f1(r.y)}" x2="${f1(p.x)}" y2="${f1(r.y + r.h)}"`;
  return `<g class="bubble-window"><rect x="${f1(r.x)}" y="${f1(r.y)}" width="${f1(r.w)}" height="${f1(r.h)}" fill="#ffffff" stroke="${INK}" stroke-width="0.7"/><line ${glass} stroke="${INK}" stroke-width="0.5"/></g>`;
}

/* A home's or a shared room's tag in a room `r` on the page: its name (the longest that fits) over its area, then what
   more there is to say (that a home is accessible, or an extra). Null where even the shortest name over the area does
   not fit. */
function tagRows(names, m2, more, r) {
  for (const fs of [10, 9, 8]) for (const n of names) {
    const rows = [[n, fs, 600], [m2, fs - 0.5, 400], ...more.map(t => [t, fs - 1, 400])];
    while (rows.length > 2 && !stackFits(rows, r.w, r.h)) rows.pop();
    if (stackFits(rows, r.w, r.h)) return rows;
  }
  return null;
}

/* One home or shared room `z` with its rooms, on the page: its outline, each room a bubble inset from it, each named
   where the name fits, and the tag (kind and area) in its living room, else at its door, else in its largest room.
   `fl` its floor, `o` its building, `lv` the level; returns {shapes, labels, door (the lot box of the room it is
   entered by), tones (the room tones drawn)}. */
function roomedSvg(z, kind, o, lv, fl, R, s) {
  const P = o.plate, plate = { x: P.x, y: P.y, w: P.width_m, d: P.depth_m };
  const walks = fl.zones.filter(x => x.block === "corridor" && x.open);
  const face = windowFace(z, plate, walks);
  const unit = kind === "homes", u = unitOf(z);
  const lv0 = Array.isArray(z.levels) && z.levels.length ? Number(z.levels[0]) : lv;
  const last = Array.isArray(z.levels) && z.levels.length ? Number(z.levels[z.levels.length - 1]) : lv;
  const span = Math.max(1, last - lv0 + 1);
  const label = String(z.name || z.label || (z.block === "amenity" ? "Amenity" : "Shared"));
  // a corner home's other outside wall takes the bedrooms its window wall is too short for
  const side = unit ? sideFace(z, plate, face, walks) : null;
  const rooms = unit ? homeRooms(z, face, u, span, Math.max(0, lv - lv0), side) : sharedRooms(z, face, label);
  const hr = R(boxOf(z)), ip = Math.max(1.2, Math.min(3, 0.16 * s));
  let shapes = `<rect x="${f1(hr.x)}" y="${f1(hr.y)}" width="${f1(hr.w)}" height="${f1(hr.h)}" rx="1.5" fill="#ffffff" stroke="${INK}" stroke-width="1"/>`;
  const tones = new Set(), drawn = [];
  for (const room of rooms) {
    const pr = R({ x0: room.x, y0: room.y, x1: room.x + room.w, y1: room.y + room.d });
    const r = { x: pr.x + ip, y: pr.y + ip, w: pr.w - 2 * ip, h: pr.h - 2 * ip };
    if (r.w < 2 || r.h < 2) continue;
    const rx = Math.min(0.45 * s, Math.min(r.w, r.h) / 3);
    shapes += `<rect x="${f1(r.x)}" y="${f1(r.y)}" width="${f1(r.w)}" height="${f1(r.h)}" rx="${f1(rx)}" fill="${room.tone}" stroke="${ROOM_LINE}" stroke-width="0.7"/>`;
    const tone = Object.keys(ROOM_TONE).find(k => ROOM_TONE[k] === room.tone);
    if (tone) tones.add(tone);
    drawn.push({ room, r });
  }
  // a window in the wall of each room that looks out: on the window face, and on a corner home's other outside wall
  for (const room of rooms) if (WINDOW_ROOMS.has(room.key)) for (const f of [face, side]) if (f) {
    const w = windowSvg(room, z, f, R, s);
    if (w) { shapes += w; tones.add("window"); }
  }
  // the tag: a home's kind over its whole area (a home over several floors reads all of it), a shared room's name
  // `sets` are the names to try, the ones that say what it is first and the clipped ones ("Harm" for "Harm reduction")
  // only where none of those fits, across a room or up it
  let sets, m2;
  const more = [];
  if (unit) {
    const all = z.home != null ? (o.floors || []).flatMap(f => (f.zones || []).filter(x => x.home === z.home && unitOf(x) === u)) : [z];
    const area = all.reduce((n, x) => n + (Number(x.area_m2) || x.w * x.d), 0);
    sets = [[KIND_NAME[u] || String(u), UNITS[u] || String(u)]];
    m2 = `${fmtNum(Math.round(area))} m²`;
    if (z.accessible) more.push("accessible");
    if (z.extra) more.push("extra");
    if (span > 1) more.push(lv === lv0 ? `${span} floors` : "upper floor");
  } else {
    // a brief item named for its part of the building ("Shelter: Staff") shortens to the room ("Staff")
    const tail = label.includes(":") ? label.slice(label.lastIndexOf(":") + 1).trim() || label : label, words = tail.split(/\s+/);
    const whole = [...new Set([label, tail, tail.split(/ and |,/)[0]])].filter(Boolean);
    sets = [whole, [...new Set([words.slice(0, 2).join(" "), words[0]])].filter(n => n && !whole.includes(n))];
    m2 = `${fmtNum(Math.round(Number(z.area_m2) || z.w * z.d))} m²`;
  }
  const byArea = drawn.slice().sort((a, b) => b.r.w * b.r.h - a.r.w * a.r.h);
  const tagRoom = drawn.find(d => d.room.tag);
  const order = [...drawn.filter(d => ["living", "studio"].includes(d.room.key)), ...(tagRoom ? [tagRoom] : []), ...byArea];
  let labels = "", host = null;
  // across a room first, in the order above; then up one that stands tall and narrow
  for (const names of sets) {
    for (const up of [false, true]) {
      for (const d of order) {
        const rows = names.length ? tagRows(names, m2, more, up ? { w: d.r.h, h: d.r.w } : d.r) : null;
        if (rows) { host = d; labels += stackSvg(rows, d.r.x + d.r.w / 2, d.r.y + d.r.h / 2, up); break; }
      }
      if (host) break;
    }
    if (host) break;
  }
  if (!host && byArea.length) {
    // no room holds a name over the area: the shortest name alone, in the largest room
    const d = byArea[0], flat = sets.flat(), n = flat[flat.length - 1];
    if (n && stackFits([[n, 8, 600]], d.r.w, d.r.h)) { host = d; labels += stackSvg([[n, 8, 600]], d.r.x + d.r.w / 2, d.r.y + d.r.h / 2); }
  }
  for (const d of drawn) if (d !== host && (d.room.name || ROOM_NAME[d.room.key])) labels += roomName(d.room, d.r);
  const doorRoom = rooms.find(r => r.key === "door" || r.key === "entry");
  const door = doorRoom ? { x0: doorRoom.x, y0: doorRoom.y, x1: doorRoom.x + doorRoom.w, y1: doorRoom.y + doorRoom.d } : null;
  return { shapes, labels, door, tones };
}

/* Where `A` opens off `Bx` (lot boxes): a short link across the wall they share, at the middle of where `along` (the
   stretch it opens on: a home's door, else all of A) meets B, from `aIn` page units inside A to `bIn` inside B. */
function linkSvg(A, Bx, along, aIn, bIn, at, s) {
  const gx = Math.max(A.x0, Bx.x0) - Math.min(A.x1, Bx.x1), gy = Math.max(A.y0, Bx.y0) - Math.min(A.y1, Bx.y1);
  let p, q;
  if (gx > gy) {        // apart across x: the wall they share runs up the plan
    const aLeft = Math.abs(A.x1 - Bx.x0) < Math.abs(A.x0 - Bx.x1), x = aLeft ? (A.x1 + Bx.x0) / 2 : (A.x0 + Bx.x1) / 2;
    const ym = (Math.max(along.y0, Bx.y0) + Math.min(along.y1, Bx.y1)) / 2, sg = aLeft ? 1 : -1;
    p = at(x - sg * aIn / s, ym); q = at(x + sg * bIn / s, ym);
  } else {
    const aLow = Math.abs(A.y1 - Bx.y0) < Math.abs(A.y0 - Bx.y1), y = aLow ? (A.y1 + Bx.y0) / 2 : (A.y0 + Bx.y1) / 2;
    const xm = (Math.max(along.x0, Bx.x0) + Math.min(along.x1, Bx.x1)) / 2, sg = aLow ? 1 : -1;
    p = at(xm, y - sg * aIn / s); q = at(xm, y + sg * bIn / s);
  }
  return `<line x1="${f1(p[0])}" y1="${f1(p[1])}" x2="${f1(q[0])}" y2="${f1(q[1])}" stroke="${LINE}" stroke-width="1.1"/><circle cx="${f1(p[0])}" cy="${f1(p[1])}" r="1.7" fill="${LINE}"/><circle cx="${f1(q[0])}" cy="${f1(q[1])}" r="1.7" fill="${LINE}"/>`;
}

/* One floor (or a run of floors alike) drawn over the plates; `B` every building's layout, `lv` the level; the room
   tones drawn are added to `tones`, for the key. */
function floorSvg(B, lv, frame, ext, opts, tones) {
  const { pt, rect, W, H } = frame, M = 30, MB = 46, s = opts.s;
  const VW = W + 2 * M, VH = H + M + MB, at = (x, y) => { const p = pt(x, y); return [p[0] + M, p[1] + M]; };
  const R = b => { const r = rect(b); return { x: r.x + M, y: r.y + M, w: r.w, h: r.h }; };
  let base = "", rooms = "", links = "", labels = "", door = null;
  for (const o of B) {
    const P = o.plate || {}, pb = { x0: P.x, y0: P.y, x1: P.x + P.width_m, y1: P.y + P.depth_m }, pr = R(pb);
    const fl = o.floors && o.floors[lv];
    base += `<rect x="${f1(pr.x)}" y="${f1(pr.y)}" width="${f1(pr.w)}" height="${f1(pr.h)}" fill="#fbfbfa" stroke="${LINE}" stroke-width="0.9"${fl ? "" : ' stroke-dasharray="4 3"'}/>`;
    if (!fl) { base += `<text x="${f1(pr.x + pr.w / 2)}" y="${f1(pr.y + pr.h / 2 + 4)}" font-size="10" text-anchor="middle" fill="${SOFT}">roof</text>`; continue; }
    const cs = bubblesOf(fl.zones);
    for (const c of cs) {
      const bk = baseKind(c.kind);
      if (ROOMED.has(bk)) {
        const one = roomedSvg(c.zones[0], bk, o, lv, fl, R, s);
        rooms += one.shapes; labels += one.labels; c.door = one.door; c.pad = 0;
        for (const t of one.tones) tones.add(t);
        continue;
      }
      const k = BUBBLE_KIND[bk] || BUBBLE_KIND.other, r0 = R(c.box);
      const pad = Math.min(4, Math.min(r0.w, r0.h) * 0.14), r = { x: r0.x + pad, y: r0.y + pad, w: Math.max(1, r0.w - 2 * pad), h: Math.max(1, r0.h - 2 * pad) };
      const rr = Math.min(r.w, r.h) / 2;
      c.pad = pad;
      base += `<rect x="${f1(r.x)}" y="${f1(r.y)}" width="${f1(r.w)}" height="${f1(r.h)}" rx="${f1(rr)}" ry="${f1(rr)}" fill="${k.fill}" stroke="${k.stroke}" stroke-width="1.1"${k.dash ? ` stroke-dasharray="${k.dash}"` : ""}/>`;
      labels += labelOf(c, r);
    }
    // where a home or a space opens off the corridor, the core or the lobby: a short link across the wall they share. A
    // home or a shared room opens once, at its door where its door is on that wall; any other use at the middle of every
    // wall it shares with them
    for (let i = 0; i < cs.length; i++) {
      const a = cs[i], ka = baseKind(a.kind);
      const opens = cs.filter((b, j) => CIRCULATION.has(baseKind(b.kind)) && baseKind(b.kind) !== ka && !(CIRCULATION.has(ka) && i > j) && touch(a.box, b.box));
      if (!opens.length) continue;
      if (ROOMED.has(ka)) {
        const viaDoor = a.door ? opens.find(b => touch(a.door, b.box)) : null, b = viaDoor || opens[0];
        links += linkSvg(a.box, b.box, viaDoor ? a.door : a.box, 3, b.pad + 3, at, s);
      } else for (const b of opens) links += linkSvg(a.box, b.box, a.box, a.pad + 3, b.pad + 3, at, s);
    }
    // the entry from the street on the ground floor: an arrow into the circulation that meets the plate's street face,
    // "entry" beside its tail
    if (lv === 0 && !door) {
      const c = cs.find(x => CIRCULATION.has(baseKind(x.kind)) && x.box.y0 <= P.y + 0.3);
      if (c) {
        const xm = (c.box.x0 + c.box.x1) / 2, p = at(xm, P.y - 20 / s), q = at(xm, P.y - 2 / s);
        const dx = q[0] - p[0], dy = q[1] - p[1], n = Math.hypot(dx, dy) || 1, ux = dx / n, uy = dy / n;
        base += `<line x1="${f1(p[0])}" y1="${f1(p[1])}" x2="${f1(q[0] - ux * 5)}" y2="${f1(q[1] - uy * 5)}" stroke="${INK}" stroke-width="1.3"/>`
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
  return { svg: `<svg viewBox="0 0 ${f1(VW)} ${f1(VH)}" width="${f1(VW)}" height="${f1(VH)}" role="img" font-family="IBM Plex Sans, Helvetica, Arial, sans-serif"`, body: `<rect x="0" y="0" width="${f1(VW)}" height="${f1(VH)}" fill="#ffffff"/>${base}${rooms}${links}${labels}${arrow}</svg>` };
}

/* The floor runs drawn alike: [[from, to]] by the zones every building has on them (a home over several floors by which
   of its floors this is, since its rooms differ floor to floor). */
function floorRuns(B) {
  const levels = Math.max(...B.map(o => (o.floors || []).length));
  const sig = lv => B.map(o => { const fl = o.floors && o.floors[lv]; return fl ? fl.zones.map(z => [z.block, z.unit || "", z.label || "", f1(z.x), f1(z.y), f1(z.w), f1(z.d), Array.isArray(z.levels) && z.levels.length ? lv - z.levels[0] : ""].join(",")).sort().join(";") : "-"; }).join("|");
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

/* The homes entered on a floor (a home over several floors counts on its first) and their mix: "8 × 1b, 2 × studio". */
function homesOn(here, lv) {
  const first = z => !(Array.isArray(z.levels) && z.levels.length && Number(z.levels[0]) !== lv);
  const zs = here.flatMap(o => o.floors[lv].zones.filter(z => (UNITS[z.block] || UNITS[z.unit]) && first(z)));
  const mix = Object.keys(UNITS).map(u => [u, zs.filter(z => unitOf(z) === u).length]).filter(([, x]) => x).map(([u, x]) => `${x} × ${UNITS[u]}`).join(", ");
  const extra = zs.filter(z => z.extra).length;
  return { n: zs.length, mix: mix + (extra ? `, ${extra} extra` : "") };
}

/* The figure's body: every run of floors alike as a bubble plan, side by side, and the key. `B` is every building's
   layout (one for most forms); `bearing` the plate's bearing (the site's frame less the mass's own turn), or null. */
export function bubblePlansHtml(B, { bearing = null } = {}) {
  B = (B || []).filter(o => o && o.plate && o.floors && o.floors.length);
  if (!B.length) return "";
  const P = o => o.plate;
  const ext = { X0: Math.min(...B.map(o => P(o).x)), X1: Math.max(...B.map(o => P(o).x + P(o).width_m)), Y0: Math.min(...B.map(o => P(o).y)), Y1: Math.max(...B.map(o => P(o).y + P(o).depth_m)) };
  const Wm = Math.max(1, ext.X1 - ext.X0), Dm = Math.max(1, ext.Y1 - ext.Y0);
  // drawn large enough for each home's rooms to carry their names: 640 units on the longer side, at most 30 a metre; a
  // long plate (a slab over twice as long as deep) lying across the page takes the figure's whole width at 1,100, one
  // standing up it 900 tall
  const turn = bearing == null ? 0 : projectTurn(bearing), quarter = (((Math.round(turn / 90) % 4) + 4) % 4) % 2 === 1;
  const long = Math.max(Wm, Dm) / Math.min(Wm, Dm) > 2.2, across = (quarter ? Dm : Wm) >= (quarter ? Wm : Dm);
  const wide = long && across, s = Math.min(30, (wide ? 1100 : long ? 900 : 640) / Math.max(Wm, Dm));
  const frame = framer(ext.X0, ext.Y0, Wm, Dm, turn, s);
  const used = new Set(), tones = new Set();
  const cells = floorRuns(B).map(run => {
    const here = B.filter(o => o.floors[run.from]);
    for (const o of here) for (const c of bubblesOf(o.floors[run.from].zones)) used.add(baseKind(c.kind));
    const { n, mix } = homesOn(here, run.from);
    const alike = run.to - run.from + 1, name = runName(B, run);
    const { svg, body } = floorSvg(B, run.from, frame, ext, { s, turn, bearing }, tones);
    const head = `${n ? `${n} ${n === 1 ? "home" : "homes"}${alike > 1 ? " a floor" : ""}${mix ? ` (${mix})` : ""}` : "no homes entered here"}${alike > 1 ? ` · ${alike} floors alike` : ""}`;
    return `<div class="bubble-floor${wide ? " wide" : ""}"><div class="bubble-head"><b>${h(name)}</b> <span class="cont">· ${h(head)}</span></div>
      ${svg} aria-label="${h(`Bubble plan of ${name}, project north up: ${head}, each home with its rooms`)}">${body}</div>`;
  }).join("");
  const home = (used.has("homes") ? `<span class="bubble-key"><i class="bubble-home"></i>A home: its kind and area in its living room</span>` : "")
    + (tones.has("window") ? `<span class="bubble-key"><i class="bubble-window"></i>Window: the living room and every bedroom</span>` : "");
  const roomKeys = ROOM_WORD.filter(([t]) => tones.has(t)).map(([t, word]) =>
    `<span class="bubble-key"><i class="bubble-room" style="background:${ROOM_TONE[t]}"></i>${h(word)}</span>`).join("");
  const keys = Object.keys(BUBBLE_KIND).filter(k => used.has(k) && !ROOMED.has(k)).map(k => { const K = BUBBLE_KIND[k];
    return `<span class="bubble-key"><i style="background:${K.fill};border-color:${K.stroke}${K.dash ? ";border-style:dashed" : ""}"></i>${h(k === "design_space" ? "Lobby, design space" : k === "storage" ? "Storage lockers" : K.name)}</span>`; }).join("");
  return `<div class="bubble-floors">${cells}</div>
    <div class="bubble-keys">${home}${roomKeys}${keys}<span class="bubble-key"><i class="bubble-link"></i>opens off the corridor or core</span></div>`;
}
