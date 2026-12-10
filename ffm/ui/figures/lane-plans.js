/* The laneway house's rooms (9 Dec 2026). Kai: "for the homeowner...instead of having him drop the plans, for a laneway
   home, draw schematic plans with approximate area bubbles similar to the R1-1 tool".

   A laneway house is one home, so the homes board (homes-board.js, whole homes moved about the floors) had nothing to
   offer its owner. In its place the homeowner's Homes and drawings shows the house's rooms: each floor of the mass the
   run drew (massing: the ground floor's plate and, where the top steps back, its `upper`) cut into the rooms the owner
   chose at step 3 (option.laneway_spaces), each a rounded block at about its size with its name and area, as Lotwise's
   room plans name theirs (kailisun98/r1-1-massing, rooms.js and plans.js), but schematic: no walls inside, doors,
   windows or furniture.

   The arrangement: the living room, dining and kitchen face the garden and the house (the plate's front); the stair runs
   across the plate at the upper floor's back edge, with the entry beside its foot; behind it, toward the lane, the
   garage, a second bathroom, laundry, storage and the den; upstairs the bedrooms at the front and the bathroom by the
   landing. A floor too small for every bedroom sends the last down. Minimum widths are Lotwise's (rooms.js MIN), the
   stair's rise and run too (at most 200 mm and 260 mm, a 0.9 m landing); the areas wanted are shares, so the rooms
   fill the floor and move with it. Among the orders of a band's rooms the one kept breaks the fewest minimum widths,
   then is the least slender, then has the garden rooms nearest the garden. Pure but for `lanePlansHtml`, which reads
   the page's site for north. */

import { fmtNum, h } from "../core/util.js";
import { state } from "../core/state.js";
import { NS, SVG_OPEN, northArrow, projectTurn, siteContext, turnFrame, upright } from "./common.js";
import { fig3d, VIEW3D } from "./fig3d.js";

const STAIR_W = 1.0, RISE = 0.2, TREAD = 0.26, LANDING = 0.9, F2F_STAIR_MAX = 3.1;
const GARAGE_M2 = 18, GARAGE_W = 3.0, GARAGE_D = 6.0, STALL_D = 5.5;
const INK = "#1f2933", GREY = "#5f6672";
// each room: its name, the area it asks for (a share of the band it lands in), its least width, where in the band it
// wants to be ("front": the garden; "back": the stair and the landing), its tone
const ROOM = {
  living: { name: "Living", want: 14, min: 3.2, at: "front", tone: "#dbe9f8" },
  dining: { name: "Dining", want: 7, min: 2.4, at: "front", tone: "#dbe9f8" },
  kitchen: { name: "Kitchen", want: 7, min: 1.8, tone: "#dbe9f8" },
  primary: { name: "Bedroom", want: 12, min: 2.7, at: "front", tone: "#b9d4f0" },
  bedroom: { name: "Bedroom", want: 9.5, min: 2.5, at: "front", tone: "#b9d4f0" },
  loft: { name: "Sleeping loft", want: 14, min: 2.5, at: "front", tone: "#b9d4f0" },
  bath: { name: "Bathroom", want: 5, min: 1.5, at: "back", tone: "#d9e6d2" },
  laundry: { name: "Laundry", want: 2.2, min: 0.9, at: "back", tone: "#d9e6d2" },
  storage: { name: "Storage", want: 3, min: 0.9, at: "back", tone: "#e2e2df" },
  den: { name: "Den", want: 6.5, min: 2.1, tone: "#f6e7c1" },
  flex: { name: "Flex room", want: 8, min: 2.1, tone: "#f6e7c1" },
  entry: { name: "Entry", tone: "#f4f4f2" },
  hall: { name: "Hall", tone: "#f4f4f2" },
  stair: { name: "Stair", tone: "#c9c9c5" },
  garage: { name: "Garage", tone: "#e6dfd0" },
};
// the least a room can be and still be that room (Lotwise's bed_area 7.5; a primary bedroom with its closet; a bathroom)
const MIN_AREA = { primary: 9.5, bedroom: 7.5, loft: 7.5, bath: 3.5 };
const BEDS = { studio: 0, one_bed: 1, two_bed: 2, three_bed_plus: 3 };

const r2 = v => Math.round(v * 100) / 100;
const sum = (xs, f) => xs.reduce((s, x) => s + f(x), 0);

/* Whether a run tested a laneway house behind a house kept (architect.js writeLane, ffm/laneway.py). */
export function isLaneway(run) {
  const o = (((run || {}).ledger || {}).inputs || {}).option || {};
  return !!(o.rear_building && o.rear_building.kind === "laneway_house");
}

/* Rooms laid in a rectangle in their order, each cut across the longer side at the split that halves the area nearest. */
function pack(rooms, r) {
  if (!rooms.length) return [];
  if (rooms.length === 1) return [{ ...rooms[0], x: r.x, y: r.y, w: r.w, d: r.d }];
  const total = sum(rooms, x => x.want);
  let acc = 0, k = 1, best = Infinity;
  for (let i = 1; i < rooms.length; i++) {
    acc += rooms[i - 1].want;
    if (Math.abs(acc - total / 2) < best) { best = Math.abs(acc - total / 2); k = i; }
  }
  const a = rooms.slice(0, k), b = rooms.slice(k), f = sum(a, x => x.want) / total;
  if (r.w >= r.d) { const wa = r.w * f; return [...pack(a, { x: r.x, y: r.y, w: wa, d: r.d }), ...pack(b, { x: r.x + wa, y: r.y, w: r.w - wa, d: r.d })]; }
  const da = r.d * f;
  return [...pack(a, { x: r.x, y: r.y, w: r.w, d: da }), ...pack(b, { x: r.x, y: r.y + da, w: r.w, d: r.d - da })];
}

/* How badly a band's rooms sit: a minimum width broken, a slender room, a garden room away from the garden, a back room
   away from the stair. */
function badness(placed, y0, y1) {
  let s = 0;
  for (const p of placed) {
    const R = ROOM[p.key], lo = Math.min(p.w, p.d), hi = Math.max(p.w, p.d);
    s += Math.max(0, (R.min || 0) - lo) * 100;
    s += Math.max(0, hi / Math.max(lo, 0.1) - 2.2) * 4;
    if (R.at === "front") s += (p.y - y0) * 2;
    if (R.at === "back") s += (y1 - (p.y + p.d)) * 2;
  }
  return s;
}

function orders(xs) {
  if (xs.length <= 1 || xs.length > 7) return [xs];
  const out = [];
  xs.forEach((x, i) => { for (const rest of orders(xs.filter((_, j) => j !== i))) out.push([x, ...rest]); });
  return out;
}

/* The rooms of a band in its one or two rectangles (a garage leaves two): every order, and every split of an order
   between the rectangles, the best kept. */
function fill(keys, rects, y0, y1) {
  const rooms = keys.map(k => (typeof k === "string" ? { key: k, want: ROOM[k].want } : k));
  const R = rects.filter(r => r && r.w > 0.5 && r.d > 0.5);
  if (!rooms.length || !R.length) return [];
  let best = null, bestS = Infinity;
  for (const o of orders(rooms)) {
    const cuts = R.length === 1 ? [o.length] : Array.from({ length: o.length + 1 }, (_, i) => i);
    for (const c of cuts) {
      const placed = R.length === 1 ? pack(o, R[0]) : [...pack(o.slice(0, c), R[0]), ...pack(o.slice(c), R[1])];
      // a rectangle left empty is a waste of floor: as bad as a room too narrow
      const empty = R.length > 1 && (c === 0 || c === o.length) ? 50 : 0;
      const s = badness(placed, y0, y1) + empty;
      if (s < bestS - 1e-9) { bestS = s; best = placed; }
    }
  }
  return best;
}

const room = (key, x, y, w, d, extra = {}) => ({ key, x, y, w, d, ...extra });

/* Floor the rooms chosen leave over: where they ask for less than 80% of a band's area, the rest is one flex room (two
   past 16 m²), so no bathroom or laundry is drawn at 30 m², and the note says how much is spare. */
function withSpare(keys, area, where, notes) {
  const want = sum(keys, k => (typeof k === "string" ? ROOM[k].want : k.want)), short = 0.8 * area - want;
  if (short < 5) return keys;
  const n = short > 16 ? 2 : 1;
  notes.push(`About ${Math.round(short / 0.8)} m² ${where} is more than the rooms you chose need: it is drawn as ${n === 1 ? "a flex room" : "two flex rooms"}, for a den, an office or a guest room.`);
  return [...keys, ...Array(n).fill({ key: "flex", want: short / n })];
}

/* The laneway house's rooms, floor by floor, in the plate's own frame: x across the plate from its left (as seen from
   the street), y from its front (the garden and the house) toward the lane. `g`: W, D the ground floor's plate; `du` the
   upper floor's depth from the front (0 for one storey), `ux`, `uw` its place across; `f2f` the floor to floor; `sp`
   option.laneway_spaces. Pure. */
export function laneLayout(g) {
  const W = g.W, D = g.D, sp = g.sp || {};
  const two = (g.du || 0) > 0.5, du = two ? Math.min(g.du, D) : 0;
  const ux = two ? Math.max(0, g.ux || 0) : 0, uw = two ? Math.min(W - ux, g.uw || W) : 0;
  const notes = [];
  // the stair: a straight run across the plate where it fits beside a hall 0.9 m wide, else turning at a landing
  let st = null;
  if (two) {
    const risers = Math.ceil(Math.min(g.f2f || 3, F2F_STAIR_MAX) / RISE), run = (risers - 1) * TREAD;
    st = run + LANDING <= uw - 0.9 ? { kind: "straight", l: r2(run + LANDING), d: STAIR_W, treads: risers - 1 }
      : { kind: "turn", l: r2(Math.ceil((risers - 1) / 2) * TREAD + LANDING), d: 2 * STAIR_W, treads: risers - 1 };
  }
  const sd = st ? st.d : 1.0;
  // the band's back edge: the upper floor's (the stair stands under it); with one storey, past a living band of ~30 m²
  let sb = two ? du : Math.min(D - 2, Math.max(3.4, 30 / W) + sd);
  const garage = sp.parking === "garage";
  let gd = 0;
  if (garage) {
    gd = Math.min(GARAGE_D, D - sb);
    if (gd < STALL_D && D - STALL_D - sd >= 2.6) { sb = D - STALL_D; gd = STALL_D; }
    if (gd < STALL_D) notes.push(`The garage is only ${fmtNum(r2(gd))} m deep, short of the ${STALL_D} m a parking space needs: a pad by the lane may suit better.`);
  }
  sb = r2(sb);
  const A = { x: 0, y: 0, w: W, d: r2(sb - sd) }, S = { y: r2(sb - sd), d: sd };
  const B = { x: 0, y: sb, w: W, d: r2(D - sb) };
  // who sleeps where: the bedrooms upstairs with a bathroom, as many as the upper floor holds; the rest down
  const beds = BEDS[sp.bedrooms] != null ? BEDS[sp.bedrooms] : 1, baths = Math.max(1, Number(sp.bathrooms) || 1);
  let up = [], down = [];
  if (two) {
    up = beds ? ["primary", ...Array(beds - 1).fill("bedroom"), "bath"] : ["loft"];
    const room_up = uw * du - (st ? st.l * st.d : 0) - 1.0;
    let moved = 0;
    while (sum(up, k => MIN_AREA[k] || 0) > room_up && up.filter(k => k === "bedroom" || k === "primary").length > 1) {
      up.splice(up.lastIndexOf(up.includes("bedroom") ? "bedroom" : "primary"), 1); moved++;
    }
    down = Array(moved).fill("bedroom");
    if (moved) notes.push(`The upper floor holds ${beds - moved} of the ${beds} bedrooms at a usable size; the other ${moved === 1 ? "is" : "are"} drawn downstairs.`);
    const upBaths = up.includes("bath") ? 1 : 0;
    for (let i = 0; i < baths - upBaths; i++) down.push("bath");
  } else {
    down = [...(beds ? ["primary", ...Array(beds - 1).fill("bedroom")] : []), ...Array(baths).fill("bath")];
  }
  if (sp.den) down.push("den");
  if (sp.laundry) down.push("laundry");
  if (sp.storage) down.push("storage");
  // ground floor
  const g0 = [];
  let living = ["living", "dining", "kitchen"];
  const bRects = [];
  if (garage && B.d > 0.5) {
    const gw = W - Math.max(GARAGE_W, GARAGE_M2 / gd) < 1.2 ? W : r2(Math.max(GARAGE_W, GARAGE_M2 / gd));
    g0.push(room("garage", 0, r2(D - gd), gw, r2(gd)));
    if (W - gw >= 0.9) bRects.push({ x: gw, y: sb, w: r2(W - gw), d: B.d });
    if (D - gd - sb >= 0.9) bRects.push({ x: 0, y: sb, w: gw, d: r2(D - gd - sb) });
  } else if (B.d > 0.5) bRects.push(B);
  // nothing chosen for the back: the kitchen and dining go there and the living room has the garden end
  if (!down.length && bRects.length) { down = ["kitchen", "dining"]; living = ["living"]; }
  if (!bRects.length) { living = [...living, ...down]; down = []; }
  else down = withSpare(down, sum(bRects.slice(0, 2), r => r.w * r.d), two ? "behind the stair" : "at the lane end", notes);
  g0.push(...fill(living, [A], A.y, A.y + A.d), ...fill(down, bRects.slice(0, 2), sb, D));
  // the stair band: the stair at the left of the upper floor's place, its foot at its right end, the entry beside it
  const f1 = [];
  if (st) {
    const sx = ux;
    g0.push(room("stair", sx, S.y, st.l, st.d, { stair: st, dir: "up" }));
    f1.push(room("stair", sx, S.y, st.l, st.d, { stair: st, dir: "down" }));
    if (sx > 0.3) g0.push(room("entry", 0, S.y, r2(sx), S.d));
    if (W - (sx + st.l) > 0.3) g0.push(room("entry", r2(sx + st.l), S.y, r2(W - sx - st.l), S.d));
    if (ux + uw - (sx + st.l) > 0.3) f1.push(room("hall", r2(sx + st.l), S.y, r2(ux + uw - sx - st.l), S.d));
  } else g0.push(room("entry", 0, S.y, W, S.d, { name: "Entry and hall" }));
  // upper floor: the bedrooms in front of the stair, and behind it where the floor runs past
  if (two) {
    const A1 = { x: ux, y: 0, w: uw, d: r2(sb - sd) }, B1 = du - sb >= 1.2 ? { x: ux, y: sb, w: uw, d: r2(du - sb) } : null;
    up = withSpare(up, A1.w * A1.d + (B1 ? B1.w * B1.d : 0), "upstairs", notes);
    f1.push(...fill(up, B1 ? [A1, B1] : [A1], 0, A1.d));
  }
  const fin = rs => rs.map(p => ({ ...p, x: r2(p.x), y: r2(p.y), w: r2(p.w), d: r2(p.d), name: p.name || ROOM[p.key].name, area: r2(p.w * p.d), tone: ROOM[p.key].tone }));
  const floors = [{ level: 0, name: "Ground floor", outline: { x: 0, y: 0, w: W, d: D }, rooms: fin(g0) }];
  if (two) floors.push({ level: 1, name: "Upper floor", outline: { x: ux, y: 0, w: uw, d: du }, below: { x: 0, y: 0, w: W, d: D }, rooms: fin(f1) });
  if (sp.parking === "pad") notes.push("Parking: a pad by the lane, beside the house (not drawn).");
  return { W, D, floors, notes };
}

/* The run's laneway house as `laneLayout` reads it: the proposed mass's plate and upper floor, the option's rooms. */
export function laneGeometry(run) {
  if (!isLaneway(run)) return null;
  const m = run.massing || {}, p = (m.masses || []).find(x => x.name === "proposed");
  if (!p || !p.footprint) return null;
  const xs = p.footprint.map(q => q[0]), ys = p.footprint.map(q => q[1]);
  const px = Math.min(...xs), py = Math.min(...ys);
  const W = Number(p.plate_width_m) || Math.max(...xs) - px, D = Number(p.plate_depth_m) || Math.max(...ys) - py;
  const storeys = Number(p.storeys) || 1, u = p.upper;
  const opt = run.ledger.inputs.option || {};
  const g = { W, D, f2f: Number(p.floor_to_floor_m) || 3, sp: opt.laneway_spaces || {},
    du: storeys < 2 ? 0 : u ? Number(u.d) + (Number(u.y) - py) : D, ux: u ? Number(u.x) - px : 0, uw: u ? Number(u.w) : W };
  return { g, mass: p };
}

/* One floor drawn: the rooms as rounded blocks named with their areas, the outline as the wall, the stair with its
   treads, a car in the garage, the lane and the garden named; turned by `T` (projectTurn) so north is up, the
   dimensions on the page's right and bottom and the north arrow at its bottom right (Kai's conventions). `ppm` sets the
   drawing's size in pixels a metre, the same for every floor so they read at one scale. */
export function lanePlanSvg(fl, L, bearing, T = 0, ppm = 30) {
  const M = 3.0, W = L.W, D = L.D, Wp = W + 2 * M, Hp = D + 2 * M;
  const X = u => r2(u + M), Y = v => r2(D - v + M);      // the garden at the bottom, the lane at the top, unturned
  const box = (r, attrs) => `<rect x="${X(r.x)}" y="${Y(r.y + r.d)}" width="${r2(r.w)}" height="${r2(r.d)}" ${attrs}/>`;
  let s = "";
  if (fl.below) {
    s += box(fl.below, `fill="none" stroke="${GREY}" stroke-width="1" stroke-dasharray="4 3" ${NS}`);
    const rest = fl.below.d - fl.outline.d;
    if (rest > 1.6) s += `<text x="${X(W / 2)}" y="${Y(fl.outline.d + rest / 2)}" font-size="0.36" text-anchor="middle" dominant-baseline="central" fill="${GREY}">Roof below</text>`;
  }
  for (const r of fl.rooms) {
    const inset = 0.09, w = r.w - 2 * inset, d = r.d - 2 * inset, rx = r2(Math.min(0.42, Math.min(w, d) / 3));
    if (w <= 0 || d <= 0) continue;
    s += `<rect x="${X(r.x + inset)}" y="${Y(r.y + r.d - inset)}" width="${r2(w)}" height="${r2(d)}" rx="${rx}" fill="${r.tone}" stroke="${GREY}" stroke-width="0.8" ${NS}/>`;
    if (r.stair) s += stairMarks(r, X, Y);
    if (r.key === "garage" && r.w >= 2.2 && r.d >= 5) {
      const cw = 1.85, cl = 4.7, cx = r.x + r.w / 2, cy = r.y + r.d / 2;
      s += `<rect x="${X(cx - cw / 2)}" y="${Y(cy + cl / 2)}" width="${cw}" height="${cl}" rx="0.45" fill="none" stroke="${GREY}" stroke-width="0.8" stroke-dasharray="3 2" ${NS}/>`;
    }
  }
  s += box(fl.outline, `fill="none" stroke="${INK}" stroke-width="0.2" stroke-linejoin="miter"`);
  // the lane and the garden, past the floor's ends and past the dimensions
  s += `<text x="${X(W / 2)}" y="${Y(D + 2.3)}" font-size="0.42" font-weight="600" letter-spacing="0.06" text-anchor="middle" dominant-baseline="central" fill="${GREY}">LANE</text>`;
  s += `<text x="${X(W / 2)}" y="${Y(-2.3)}" font-size="0.42" font-weight="600" letter-spacing="0.06" text-anchor="middle" dominant-baseline="central" fill="${GREY}">GARDEN AND HOUSE</text>`;
  // the dimensions, thin, on the side that ends up at the page's right and bottom (homes-board.js's rule); the width
  // past the whole plate, so on the upper floor it clears the roof below
  const vRight = T === 0 || T === 90, hBottom = T === 0 || T === -90, o = fl.outline;
  const dx = vRight ? o.x + o.w + 1.0 : o.x - 1.0, dy = hBottom ? -1.0 : D + 1.0;
  const dim = (x1, y1, x2, y2) => `<line x1="${X(x1)}" y1="${Y(y1)}" x2="${X(x2)}" y2="${Y(y2)}" stroke="${INK}" stroke-width="0.6" ${NS}/>`;
  const tick = (x, y) => `<line x1="${r2(X(x) - 0.18)}" y1="${r2(Y(y) + 0.18)}" x2="${r2(X(x) + 0.18)}" y2="${r2(Y(y) - 0.18)}" stroke="${INK}" stroke-width="0.8" ${NS}/>`;
  let d = dim(dx, o.y, dx, o.y + o.d) + tick(dx, o.y) + tick(dx, o.y + o.d);
  d += dim(vRight ? o.x + o.w + 0.2 : o.x - 0.2, o.y, dx + (vRight ? 0.25 : -0.25), o.y) + dim(vRight ? o.x + o.w + 0.2 : o.x - 0.2, o.y + o.d, dx + (vRight ? 0.25 : -0.25), o.y + o.d);
  const tx = r2(X(dx + (vRight ? 0.45 : -0.45))), ty = Y(o.y + o.d / 2);
  d += `<text x="${tx}" y="${ty}" font-size="0.36" text-anchor="middle" dominant-baseline="central" fill="${INK}" transform="rotate(-90 ${tx} ${ty})">${fmtNum(r2(o.d))} m</text>`;
  d += dim(o.x, dy, o.x + o.w, dy) + tick(o.x, dy) + tick(o.x + o.w, dy);
  d += dim(o.x, hBottom ? -0.2 : D + 0.2, o.x, dy + (hBottom ? -0.25 : 0.25)) + dim(o.x + o.w, hBottom ? -0.2 : D + 0.2, o.x + o.w, dy + (hBottom ? -0.25 : 0.25));
  d += `<text x="${X(o.x + o.w / 2)}" y="${r2(Y(dy + (hBottom ? -0.45 : 0.45)))}" font-size="0.36" text-anchor="middle" dominant-baseline="central" fill="${INK}">${fmtNum(r2(o.w))} m</text>`;
  s += `<g aria-hidden="true">${d}</g>`;
  const TF = turnFrame(Wp, Hp, T);
  // the rooms' names and areas, level, at each room's centre once turned (a label turned with the plan and flipped
  // upright on its own would put the area over the name on a half turn)
  const a = T * Math.PI / 180, ca = Math.cos(a), sa = Math.sin(a);
  const turnPt = (x, y) => [r2((TF.W - Wp) / 2 + Wp / 2 + (x - Wp / 2) * ca - (y - Hp / 2) * sa), r2((TF.H - Hp) / 2 + Hp / 2 + (x - Wp / 2) * sa + (y - Hp / 2) * ca)];
  const across = Math.abs(T) === 90;
  let labels = "";
  for (const r of fl.rooms) {
    if (r.key === "stair") {
      const t = r.dir === "up" ? "Stair up" : "Stair down", fs = Math.min(0.28, (r.w - LANDING) / (t.length * 0.6));
      const [px, py] = turnPt(X(r.x + LANDING + (r.w - LANDING) / 2), Y(r.y + r.d * (r.stair.kind === "straight" ? 0.76 : 0.5)));
      if (fs >= 0.15) labels += `<text x="${px}" y="${py}" font-size="${r2(fs)}" text-anchor="middle" dominant-baseline="central" fill="${INK}" ${HALO}${across ? ` transform="rotate(-90 ${px} ${py})"` : ""}>${t}</text>`;
      continue;
    }
    const [px, py] = turnPt(X(r.x + r.w / 2), Y(r.y + r.d / 2));
    labels += roomLabel(r, px, py, across ? r.d : r.w, across ? r.w : r.d);
  }
  // under the plan, level: a scale bar at the left (0, 1, 2 and 5 m) and the north arrow at the right
  const strip = 1.3, fsA = 0.42;
  const north = bearing != null ? northArrow(r2(TF.W - 0.9), r2(TF.H + 0.55), bearing - T, fsA) : "";
  const sbx = 0.6, sby = r2(TF.H + 0.85);
  let bar = `<g aria-hidden="true"><line x1="${sbx}" y1="${sby}" x2="${sbx + 5}" y2="${sby}" stroke="${INK}" stroke-width="1" ${NS}/>`;
  for (const k of [0, 1, 2, 5]) bar += `<line x1="${sbx + k}" y1="${r2(sby - 0.16)}" x2="${sbx + k}" y2="${r2(sby + 0.04)}" stroke="${INK}" stroke-width="1" ${NS}/><text x="${sbx + k}" y="${r2(sby - 0.3)}" font-size="0.3" text-anchor="middle" fill="${INK}">${k}${k === 5 ? " m" : ""}</text>`;
  bar += "</g>";
  const total = Math.round(sum(fl.rooms, r => r.area));
  const label = `${fl.name} of the laneway house, about ${total} square metres: ${fl.rooms.filter(r => r.key !== "stair").map(r => `${r.name.toLowerCase()} about ${Math.round(r.area)}`).join(", ")}; north up`;
  const H2 = r2(TF.H + strip);
  return `<svg ${SVG_OPEN} class="lp-svg" viewBox="0 0 ${r2(TF.W)} ${H2}" width="${Math.round(TF.W * ppm)}" height="${Math.round(H2 * ppm)}" aria-label="${h(label)}">${TF.open}${upright(s, T)}</g>${labels}${north}${bar}</svg>`;
}

const HALO = `paint-order="stroke" stroke="#ffffff" stroke-width="0.08" stroke-linejoin="round"`;

function stairMarks(r, X, Y) {
  const st = r.stair;
  let s = "";
  const line = (x1, y1, x2, y2, extra = "") => `<line x1="${X(x1)}" y1="${Y(y1)}" x2="${X(x2)}" y2="${Y(y2)}" stroke="${GREY}" stroke-width="0.7" ${extra} ${NS}/>`;
  // flights run along x; the landing is at the left end (x .. x + LANDING), the foot at the right
  const flights = st.kind === "straight" ? [{ y0: r.y, y1: r.y + r.d }] : [{ y0: r.y, y1: r.y + r.d / 2 }, { y0: r.y + r.d / 2, y1: r.y + r.d }];
  const per = st.kind === "straight" ? st.treads : Math.ceil(st.treads / 2);
  for (const f of flights) for (let i = 0; i <= per; i++) { const x = r.x + LANDING + i * TREAD; if (x <= r.x + r.w + 1e-6) s += line(x, f.y0 + 0.08, x, f.y1 - 0.08); }
  if (st.kind === "turn") s += line(r.x + LANDING, r.y + r.d / 2, r.x + r.w, r.y + r.d / 2, `stroke-width="1.2"`);
  // the walking line, from the foot up to the landing, with its arrowhead
  const my = st.kind === "straight" ? r.y + r.d / 2 : r.y + r.d * 0.25;
  const x1 = r.x + r.w - 0.2, x2 = r.x + 0.35;
  s += line(x1, my, x2, my, `stroke="${INK}"`);
  s += `<polygon points="${X(x2)},${Y(my)} ${X(x2 + 0.3)},${r2(Y(my) - 0.13)} ${X(x2 + 0.3)},${r2(Y(my) + 0.13)}" fill="${INK}"/>`;
  return s;
}

/* A room's name and area, level on the page at (cx, cy), the room `w` wide and `d` tall as the page shows it: across
   the room where they fit, up it where the room is tall and narrow, the name alone where both lines do not fit. */
function roomLabel(r, cx, cy, w, d) {
  const name = r.name, area = `≈ ${Math.round(r.area)} m²`;
  const fitAt = (a, b) => Math.min(0.36, (a - 0.25) / (Math.max(name.length, area.length) * 0.56), (b - 0.2) / 2.5);
  const flat = fitAt(w, d), tall = fitAt(d, w);
  const turn = tall > flat * 1.25 && flat < 0.24;
  const fs = turn ? tall : flat;
  const showArea = r.area >= 1.5 && r.key !== "entry" && r.key !== "hall";
  const rotIf = on => (on ? ` transform="rotate(-90 ${cx} ${cy})"` : "");
  if (fs < 0.14 || !showArea) {
    // the name alone (too small for both lines, or a passage)
    const f2 = Math.min(fs >= 0.14 ? fs : 0.26, (Math.max(w, d) - 0.2) / (name.length * 0.56));
    if (f2 < 0.12) return "";
    return `<text x="${cx}" y="${cy}" font-size="${r2(f2)}" text-anchor="middle" dominant-baseline="central" fill="${INK}"${rotIf(fs >= 0.14 ? turn : d > w)}>${h(name)}</text>`;
  }
  // two lines about the centre; turned up the room, the name's line sits left of the area's
  const n = turn ? [r2(cx - fs * 0.45), cy] : [cx, r2(cy - fs * 0.15)], m = turn ? [r2(cx + fs * 0.75), cy] : [cx, r2(cy + fs * 1.05)];
  return `<text x="${n[0]}" y="${n[1]}" font-size="${r2(fs)}" font-weight="600" text-anchor="middle" fill="${INK}"${turn ? ` transform="rotate(-90 ${n[0]} ${n[1]})"` : ""}>${h(name)}</text>`
    + `<text x="${m[0]}" y="${m[1]}" font-size="${r2(fs * 0.9)}" text-anchor="middle" fill="${GREY}"${turn ? ` transform="rotate(-90 ${m[0]} ${m[1]})"` : ""}>${area}</text>`;
}

/* North for the run: the site's bearing (siteContext) and the quarter turn nearest it, as the homes board turns. */
function northOf(run) {
  const m = run.massing, site = state.site || ((run.ledger || {}).inputs || {}).site;
  let ctx = null;
  try { ctx = m && m.lot ? siteContext(site, m) : null; } catch (e) { ctx = null; }
  const bearing = ctx && ctx.osm && ctx.osm.bearing != null ? ctx.osm.bearing : null;
  return { ctx, bearing, T: bearing != null ? projectTurn(bearing) : 0 };
}

/* The floors' plans as SVG strings with their titles and the notes, for the page and the summary. */
export function lanePlans(run, ppm = 30) {
  const G = laneGeometry(run);
  if (!G) return null;
  const L = laneLayout(G.g), N = northOf(run);
  return { L, plans: L.floors.map(fl => ({ name: fl.name, area: Math.round(sum(fl.rooms, r => r.area)), svg: lanePlanSvg(fl, L, N.bearing, N.T, ppm) })) };
}

/* The card in the Homes and drawings part, in place of the homes board (memo.js). */
export function lanePlansHtml(run) {
  const P = lanePlans(run);
  if (!P) return "";
  return `<section class="card homes-board lane-plans" id="lane-plans" aria-labelledby="lp-h">
      <h2 id="lp-h">Your laneway house, room by room</h2>
      <p class="hb-lead">A first sketch of how the rooms you chose could share the floors, each drawn at about its size. It is not a design: an architect draws the real plans, with the walls, doors, windows and a stair to the Building Code.</p>
      <div class="lp-plans">${P.plans.map(p => `<figure class="lp-plan">${p.svg}<figcaption><b>${h(p.name)}</b> · about ${fmtNum(p.area)} m²</figcaption></figure>`).join("")}</div>
      ${P.L.notes.length ? `<ul class="lp-notes">${P.L.notes.map(n => `<li>${h(n)}</li>`).join("")}</ul>` : ""}
    </section>`;
}

/* The laneway house's area schedule, room by room (9 Dec 2026, Kai: "change the area schedule in this case by listing
   rooms and breakdowns. add an area schedule to the summary sheet as well"): the engine's schedule counts homes, cores
   and circulation floor by floor, which says nothing of one house. This one lists the rooms the sketch draws (laneLayout),
   floor by floor, with their sizes and areas and each floor's sum, then the same areas by use on each floor. The entry's
   two pieces either side of the stair are one entry; a name that repeats in the house is numbered (Bedroom 1, 2); the
   stair is listed on each floor it stands on. Areas are the plate cut into rooms, to its outline, with no walls taken
   off. Pure. */
const USE = { living: "live", dining: "live", kitchen: "live", primary: "sleep", bedroom: "sleep", loft: "sleep", bath: "wet", laundry: "wet",
  storage: "store", den: "flex", flex: "flex", entry: "move", hall: "move", stair: "move", garage: "car" };
const USES = [["live", "Living, dining and kitchen"], ["sleep", "Bedrooms"], ["wet", "Bathrooms and laundry"], ["store", "Storage"],
  ["flex", "Den and flex rooms"], ["move", "Entry, hall and stair"], ["car", "Garage"]];
const ORDER = Object.fromEntries(USES.map(([k], i) => [k, i]));
const r1 = v => Math.round(v * 10) / 10;

export function laneSchedule(run) {
  const G = laneGeometry(run);
  if (!G) return null;
  const L = laneLayout(G.g);
  const floors = L.floors.map(fl => {
    const rows = [];
    for (const r of fl.rooms) {
      const one = r.key === "entry" && rows.find(x => x.key === "entry");
      if (one) { one.area += r.area; one.size = ""; continue; }
      rows.push({ key: r.key, use: USE[r.key] || "flex", name: r.name, size: `${r1(r.w).toFixed(1)} × ${r1(r.d).toFixed(1)}`, area: r.area });
    }
    rows.sort((a, b) => ORDER[a.use] - ORDER[b.use] || b.area - a.area);
    return { name: fl.name, short: fl.level ? "Upper" : "Ground", rows, area: sum(rows, x => x.area) };
  });
  const all = floors.flatMap(f => f.rows), count = {}, seen = {};
  all.forEach(r => { count[r.name] = (count[r.name] || 0) + 1; });
  all.forEach(r => { if (r.key !== "stair" && count[r.name] > 1) r.name = `${r.name} ${(seen[r.name] = (seen[r.name] || 0) + 1)}`; });
  const total = sum(floors, f => f.area);
  const uses = USES.map(([key, label]) => ({ key, label, by: floors.map(f => sum(f.rows.filter(r => r.use === key), r => r.area)) }))
    .map(u => ({ ...u, total: sum(u.by, x => x) })).filter(u => u.total > 0.05);
  // the floor area the run tested (massing, as the title block and the summary say it)
  const p = G.mass, tested = Number(p.gfa_m2) || null;
  return { floors, uses, total, tested, notes: L.notes };
}

const m2 = v => r1(v).toFixed(1);
const share = (v, t) => (t > 0 ? `${Math.round(v / t * 100)}%` : "");

/* The schedule's two tables as HTML, for the page's card and the summary (each styles them its own way): the rooms by
   floor, each floor's sum under its rooms; then the areas by use, a column a floor. Each floor is a row group of its own
   (10 Dec 2026), so a printed page keeps a floor's rooms and its sum together. */
export function laneScheduleTables(S) {
  const two = S.floors.length > 1;
  const rooms = `<table class="plain area-table lane-rooms"><thead><tr><th scope="col">Room</th><th scope="col" class="num">About, m</th><th scope="col" class="num">Area m²</th><th scope="col" class="num">Share</th></tr></thead>
    ${S.floors.map(f => `<tbody class="floor"><tr class="floor-head"><th scope="colgroup" colspan="4">${h(f.name)}</th></tr>`
      + f.rows.map(r => `<tr><th scope="row">${h(r.name)}</th><td class="num">${h(r.size)}</td><td class="num">${m2(r.area)}</td><td class="num">${share(r.area, S.total)}</td></tr>`).join("")
      + `<tr class="sub"><th scope="row">${h(f.name)}, in all</th><td></td><td class="num">${m2(f.area)}</td><td class="num">${share(f.area, S.total)}</td></tr></tbody>`).join("")}
    <tbody><tr class="total"><th scope="row">The house</th><td></td><td class="num">${m2(S.total)}</td><td class="num">100%</td></tr></tbody></table>`;
  const head = `<th scope="col">Use</th>${two ? S.floors.map(f => `<th scope="col" class="num">${h(f.short)} m²</th>`).join("") : ""}<th scope="col" class="num">${two ? "Both floors" : "Area"} m²</th><th scope="col" class="num">Share</th>`;
  const uses = `<table class="plain area-table lane-uses"><thead><tr>${head}</tr></thead>
    <tbody>${S.uses.map(u => `<tr><th scope="row">${h(u.label)}</th>${two ? u.by.map(v => `<td class="num">${v > 0.05 ? m2(v) : "–"}</td>`).join("") : ""}<td class="num">${m2(u.total)}</td><td class="num">${share(u.total, S.total)}</td></tr>`).join("")}
      <tr class="total"><th scope="row">The house</th>${two ? S.floors.map(f => `<td class="num">${m2(f.area)}</td>`).join("") : ""}<td class="num">${m2(S.total)}</td><td class="num">100%</td></tr></tbody></table>`;
  // the same schedule as narrow tables, for a sheet that sets them side by side (the summary, 10 Dec 2026): a table a
  // floor, its rooms and their sum, and the areas by use with the house's total and each use's share of it
  const floors = S.floors.map(f => `<table class="plain area-table lane-floor"><caption>${h(f.name)}</caption><thead><tr><th scope="col">Room</th><th scope="col" class="num">About, m</th><th scope="col" class="num">m²</th></tr></thead>
    <tbody>${f.rows.map(r => `<tr><th scope="row">${h(r.name)}</th><td class="num">${h(r.size)}</td><td class="num">${m2(r.area)}</td></tr>`).join("")}</tbody>
    <tbody><tr class="sub"><th scope="row">In all</th><td></td><td class="num">${m2(f.area)}</td></tr></tbody></table>`);
  const usesBrief = `<table class="plain area-table lane-uses-brief"><caption>By use</caption><thead><tr><th scope="col">Use</th><th scope="col" class="num">m²</th><th scope="col" class="num">Share</th></tr></thead>
    <tbody>${S.uses.map(u => `<tr><th scope="row">${h(u.label)}</th><td class="num">${m2(u.total)}</td><td class="num">${share(u.total, S.total)}</td></tr>`).join("")}</tbody>
    <tbody><tr class="total"><th scope="row">The house</th><td class="num">${m2(S.total)}</td><td class="num">100%</td></tr></tbody></table>`;
  return { rooms, uses, floors, usesBrief };
}

/* What the schedule's areas are, in a sentence. */
export function laneScheduleNote(S) {
  const off = S.tested && Math.abs(S.tested - S.total) > 1;
  return `Each room's area is the sketch's: the floor plate shared out to its outline, with no walls taken off, so on an architect's plans each room is a little smaller. ${off ? `The rooms add up to ${m2(S.total)} m²; the floor area tested is ${m2(S.tested)} m².` : `The rooms add up to the floor area tested, about ${m2(S.total)} m².`} The stair is counted on each floor it stands on.`;
}

/* The card in the Area schedule part, in place of the engine's (memo.js). */
export function laneScheduleHtml(run) {
  const S = laneSchedule(run);
  if (!S) return "";
  const T = laneScheduleTables(S);
  return `<section class="card area-schedule lane-schedule" id="area-schedule" aria-labelledby="area-h">
    <h2 id="area-h">Area schedule <span class="cont">· the laneway house room by room, about ${m2(S.total)} m² on ${S.floors.length === 1 ? "one floor" : `${S.floors.length} floors`}</span></h2>
    <div class="table-scroll" tabindex="0" role="region" aria-label="The rooms, floor by floor">${T.rooms}</div>
    <h3 class="ls-h">By use</h3>
    <div class="table-scroll" tabindex="0" role="region" aria-label="The areas by use">${T.uses}</div>
    <p class="cont">${h(laneScheduleNote(S))}</p>
    <div class="form-actions"><button type="button" class="btn btn-small" id="area-csv">Download the area schedule (CSV)</button></div>
  </section>`;
}

/* The same schedule as CSV: a row a room with its floor and use, each floor's sum, the house's. */
export function laneScheduleCsv(S) {
  const label = Object.fromEntries(USES);
  const q = s => `"${String(s).replace(/"/g, '""')}"`;
  const lines = [["Floor", "Room", "Use", "Width x depth (m)", "Area (m2)"].map(q).join(",")];
  for (const f of S.floors) {
    for (const r of f.rows) lines.push([q(f.name), q(r.name), q(label[r.use]), q(r.size.replace("×", "x")), r1(r.area).toFixed(1)].join(","));
    lines.push([q(f.name), q("In all"), q(""), q(""), r1(f.area).toFixed(1)].join(","));
  }
  lines.push([q("The house"), q("In all"), q(""), q(""), r1(S.total).toFixed(1)].join(","));
  return lines.join("\n") + "\n";
}

/* The laneway house in 3D, with the lot, the house kept and what is round it: FIG 01's axonometric at the angle last
   turned to (fig3d, VIEW3D). The engine's own axon sheet stacks the first plans' floors, which fill the plate on both
   floors; this one draws the mass as the run tested it, the upper floor stepped back. Null for any other run. */
export const laneAxon = run => (isLaneway(run) ? axonOf(run) : null);

/* The axonometric for any run, for the summary an owner downloads; null where the massing is missing. A laneway house is
   seen from the lane (the house kept stood in front of it from the street) and framed closer (12 m round the lot where
   FIG 01 takes 30), so it reads at a size. */
export function axonOf(run) {
  if (!run.massing || !run.massing.lot) return null;
  const N = northOf(run);
  if (!N.ctx) return null;
  const lane = isLaneway(run);
  try { return fig3d(run.massing, N.ctx, lane ? (VIEW3D.az + 180) % 360 : VIEW3D.az, VIEW3D.el, null, lane ? 12 : 30); } catch (e) { return null; }
}
