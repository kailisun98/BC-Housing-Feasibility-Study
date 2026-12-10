/* A home's rooms as bubbles in its block (9 Dec 2026). Kai: "add bubble diagrams showing diagrammatic programs in units
   like the homeowners plan views" (the laneway house's room plans, figures/lane-plans.js, whose tones these are).

   The homes board (homes-board.js) draws each home as a block of its area; with its rooms shown, the block holds them in
   two sides along the face its windows look out of: the day side (the living room at the window, the kitchen and the
   door behind it, where the home's name and area are written) and the night side (the bedrooms at the window, the
   bathroom behind them). A home over several floors (a rowhouse) has the living room, the kitchen, the door and its stair
   on the floor it is entered from, and the bedrooms with a bathroom and the stair on the floors above. Each room's share
   is its usual size against the others', so the rooms fill the block and move with it; a side too narrow for its rooms
   in a row at the window is cut both ways, as the laneway plans pack theirs. A shared space is drawn the same way, its
   rooms by what it is called (`sharedRooms`). One room of each carries its tag: a home's number, kind and area, a shared
   space's name and area. Schematic: no walls, doors, windows or furniture, and no minimum is read here (the run reads
   the home's area). Pure.

   Every bedroom on a window (10 Dec 2026, Kai: "bedrooms all need windows"): a home on one floor has its living room
   and all its bedrooms side by side along its window wall (`flatRooms`), the living room's kitchen behind it and the
   bath and the entry behind the bedrooms, so no bedroom stands behind another. A bedroom keeps BED_MIN of window wall
   where the home has it and gives way down to BED_HARD before the living room goes under LIVE_MIN; a corner home short
   of window wall (`sideFace`, its other outside wall) puts the bedrooms that do not fit along that wall instead. The
   bedrooms are about as deep as they are wide, the living room runs deep with the kitchen at its back, and what the
   home's depth leaves behind the bedrooms is the bath and the entry hall. A rowhouse's floors and a shared space keep
   their two sides, their rooms at the window always in one row along it. */

export const ROOM_TONE = { living: "#dbe9f8", bed: "#b9d4f0", wet: "#d9e6d2", door: "#f4f4f2", stair: "#c9c9c5", den: "#f6e7c1", shared: "#fbf1d8", store: "#e6dfd0" };
// each room: its name, a short name where the long one does not fit, its usual area (a share of its side), its tone
const ROOM = {
  studio: { name: "Living, sleeping", short: "Living", want: 20, tone: "living" },
  living: { name: "Living", short: "Liv", want: 18, tone: "living" },
  kitchen: { name: "Kitchen", short: "Kit", want: 7, tone: "living" },
  primary: { name: "Bedroom", short: "Bed", want: 12, tone: "bed" },
  bed: { name: "Bedroom", short: "Bed", want: 10, tone: "bed" },
  bath: { name: "Bath", short: "Ba", want: 4.5, tone: "wet" },
  // a home's own stair keeps its width, at the back of the far end on every floor, so it stands over itself
  stair: { name: "Stair", short: "St", want: 4.5, tone: "stair", fixed: 1.2 },
  den: { name: "Den", short: "Den", want: 7, tone: "den" },
  door: { name: "", short: "", want: 5, tone: "door" },
  // a shared space's rooms (9 Dec 2026, Kai: "also show common spaces in the same way, overall space and then bubble
  // diagram"): the common room's, and `space`, a space's own room, which carries its name and area
  dining: { name: "Dining", short: "Din", want: 22, tone: "shared" },
  lounge: { name: "Lounge", short: "Lng", want: 12, tone: "shared" },
  ckitchen: { name: "Kitchen", short: "Kit", want: 9, tone: "shared" },
  wc: { name: "WC", short: "WC", want: 3, tone: "wet" },
  entry: { name: "", short: "", want: 5, tone: "door" },
  space: { name: "", short: "", want: 12, tone: "shared" },
  store: { name: "Storage", short: "Store", want: 7, tone: "store" },
};
/* A shared space's rooms by what it is called (the group's list, cohousing.SHARED_SPACES, or a room the plans name):
   {day: [at the window, behind]}; `tag` is the room that carries the space's name and area. */
const SHARED = [
  // the common room's name and area in its dining room, the largest (its entry is too narrow for "Common room and kitchen")
  [/common|dining|commons|gathering/i, { rooms: [["dining", "lounge"], ["ckitchen", "entry", "wc"]], tag: "dining" }],
  [/guest/i, { rooms: [["space"], ["bath"]], tag: "space" }],
  [/workshop|tool|storage/i, { rooms: [["space"], ["store"]], tag: "space" }],
];
export const ROOM_KEY = [["Living, kitchen", ROOM_TONE.living], ["Bedroom", ROOM_TONE.bed], ["Bath", ROOM_TONE.wet], ["Stair in a home", ROOM_TONE.stair]];
const BEDS = { studio: 0, one_bed: 1, two_bed: 2, three_bed_plus: 3, four_bed: 4 };
// the share of the home's depth, from its window face, the rooms at the window take; under MIN_TWO_BANDS deep, or where
// a side's rooms at the window would each be narrower than ROW_MIN, the side is packed both ways instead
const WINDOW_SHARE = 0.6, MIN_TWO_BANDS = 4.6, ROW_MIN = 2.6;
// the rooms that look out of a window: the living room, a studio's one room, every bedroom, and a shared space's rooms at
// the window; the kitchen, the bath, the entry, a den and a home's stair are inside rooms
export const WINDOW_ROOMS = new Set(["living", "studio", "primary", "bed", "dining", "lounge", "space"]);
// a bedroom's window wall: BED_MIN where the home has it, never under BED_HARD (layout.ROOM_MIN_WIDTH_M), at most BED_MAX
// (the rest goes to the living room, which keeps LIVE_MIN where it can); a home under FLAT_SHALLOW deep has its rooms
// side by side, each from the window to the back
const BED_MIN = 2.6, BED_HARD = 2.4, BED_MAX = 4.2, LIVE_MIN = 3.0, FLAT_SHALLOW = 5.4;

const r2 = v => Math.round(v * 100) / 100;
const want = keys => keys.reduce((t, k) => t + ROOM[k].want, 0);
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

/* The face the home's windows look out of: the side away from an open walkway that runs along it (`walks`, the run's
   exterior or courtyard walkways: a home off a gallery has its door, kitchen and bath on the gallery and its living
   room and bedrooms on the other face); else the side of the block on its building's edge (the plate `P`), the front
   one where it runs through from front to back; "y0" (the street side) where it touches none. */
export function windowFace(z, P, walks = []) {
  const near = (a, b) => Math.abs(a - b) < 0.3;
  const ox = w => Math.min(z.x + z.w, w.x + w.w) - Math.max(z.x, w.x) > 0.5, oy = w => Math.min(z.y + z.d, w.y + w.d) - Math.max(z.y, w.y) > 0.5;
  for (const w of walks) {
    if (ox(w) && near(w.y + w.d, z.y)) return "y1";
    if (ox(w) && near(w.y, z.y + z.d)) return "y0";
    if (oy(w) && near(w.x + w.w, z.x)) return "x1";
    if (oy(w) && near(w.x, z.x + z.w)) return "x0";
  }
  const e = 0.06;
  const f = Math.abs(z.y - P.y) < e, r = Math.abs(z.y + z.d - (P.y + P.d)) < e;
  const l = Math.abs(z.x - P.x) < e, rt = Math.abs(z.x + z.w - (P.x + P.w)) < e;
  return f ? "y0" : r ? "y1" : l ? "x0" : rt ? "x1" : "y0";
}

/* A corner home's other outside wall, square to its window face `face`: the plate's edge at one end of the home, where
   no walkway runs; null for a home with one outside wall. */
export function sideFace(z, P, face, walks = []) {
  const e = 0.06, across = face === "y0" || face === "y1";
  const ox = w => Math.min(z.x + z.w, w.x + w.w) - Math.max(z.x, w.x) > 0.5, oy = w => Math.min(z.y + z.d, w.y + w.d) - Math.max(z.y, w.y) > 0.5;
  const walked = f => walks.some(w => f === "x0" ? oy(w) && Math.abs(w.x + w.w - z.x) < 0.3 : f === "x1" ? oy(w) && Math.abs(w.x - z.x - z.w) < 0.3
    : f === "y0" ? ox(w) && Math.abs(w.y + w.d - z.y) < 0.3 : ox(w) && Math.abs(w.y - z.y - z.d) < 0.3);
  const ends = across ? [["x0", Math.abs(z.x - P.x) < e], ["x1", Math.abs(z.x + z.w - (P.x + P.w)) < e]]
    : [["y0", Math.abs(z.y - P.y) < e], ["y1", Math.abs(z.y + z.d - (P.y + P.d)) < e]];
  const hit = ends.find(([f, on]) => on && !walked(f));
  return hit ? hit[0] : null;
}

/* Which rooms on which floor of a home: `kind` its block (studio … four_bed), `span` the floors it covers, `at` which of
   them this is (0 the floor it is entered from). {day: [at the window, behind], night: [at the window, behind]}. */
export function roomsOf(kind, span = 1, at = 0) {
  const beds = BEDS[kind] != null ? BEDS[kind] : 1;
  const baths = beds >= 3 ? 2 : 1;
  const bedrooms = n => (n ? ["primary", ...Array(n - 1).fill("bed")] : []);
  if (span <= 1) {
    return beds ? { day: [["living"], ["kitchen", "door"]], night: [bedrooms(beds), Array(baths).fill("bath")] }
      : { day: [["studio"], ["kitchen", "door", "bath"]], night: [[], []] };
  }
  if (at === 0) return { day: [["living"], ["kitchen", "door", "stair"]], night: [[], []] };
  // the bedrooms shared out over the floors above, the first floors taking any odd one
  const up = span - 1, per = Math.ceil(beds / up), here = Math.max(0, Math.min(per, beds - per * (at - 1)));
  const front = here ? bedrooms(here) : ["den"];
  if (at > 1 && here) front[0] = "bed";
  return { day: [[], []], night: [front, [at === 1 || baths > 1 ? "bath" : "den", "stair"]] };
}

/* Rooms in a row along `along` ("x" or "y"), each its share of the rectangle in its order; a room of a fixed width (the
   stair) keeps it, where the row is long enough. */
function row(keys, r, along) {
  const len = along === "x" ? r.w : r.d;
  const fixed = keys.reduce((t, k) => t + (ROOM[k].fixed || 0), 0), free = keys.filter(k => !ROOM[k].fixed);
  const hold = fixed > 0 && free.length && len - fixed >= 1.5 * free.length;
  const total = hold ? want(free) : want(keys);
  let at = 0;
  return keys.map(k => {
    const l = hold ? (ROOM[k].fixed || (len - fixed) * ROOM[k].want / total) : len * ROOM[k].want / total;
    const c = along === "x" ? { x: r.x + at, y: r.y, w: l, d: r.d } : { x: r.x, y: r.y + at, w: r.w, d: l };
    at += l;
    return { key: k, ...c };
  });
}

/* Rooms in a rectangle in their order, each cut across the longer side at the split that halves the area nearest (the
   laneway plans' `pack`). */
function pack(keys, r) {
  if (!keys.length) return [];
  if (keys.length === 1) return [{ key: keys[0], ...r }];
  const total = want(keys);
  let acc = 0, k = 1, best = Infinity;
  for (let i = 1; i < keys.length; i++) {
    acc += ROOM[keys[i - 1]].want;
    if (Math.abs(acc - total / 2) < best) { best = Math.abs(acc - total / 2); k = i; }
  }
  const a = keys.slice(0, k), b = keys.slice(k), f = want(a) / total;
  if (r.w >= r.d) { const wa = r.w * f; return [...pack(a, { x: r.x, y: r.y, w: wa, d: r.d }), ...pack(b, { x: r.x + wa, y: r.y, w: r.w - wa, d: r.d })]; }
  const da = r.d * f;
  return [...pack(a, { x: r.x, y: r.y, w: r.w, d: da }), ...pack(b, { x: r.x, y: r.y + da, w: r.w, d: r.d - da })];
}

/* One side of the home, `r`, its rooms at the window `front` and behind them `back`: two rows, the rooms at the window
   always in one row along it (10 Dec 2026: none behind another, however narrow); a side under MIN_TWO_BANDS deep, or
   with nothing behind, one row of all its rooms, each from the window to the back; a side with nothing at the window
   packed both ways. */
function side(front, back, r, face) {
  const across = face === "y0" || face === "y1";
  const depth = across ? r.d : r.w, along = across ? "x" : "y";
  if (!front.length) return pack(back, r);
  if (!back.length || depth < MIN_TWO_BANDS) return row([...front, ...back], r, along);
  const wd = Math.min(depth - 1.8, Math.max(2.6, depth * WINDOW_SHARE)), bd = depth - wd;
  const win = face === "y0" ? { x: r.x, y: r.y, w: r.w, d: wd } : face === "y1" ? { x: r.x, y: r.y + bd, w: r.w, d: wd }
    : face === "x0" ? { x: r.x, y: r.y, w: wd, d: r.d } : { x: r.x + bd, y: r.y, w: wd, d: r.d };
  const bk = face === "y0" ? { x: r.x, y: r.y + wd, w: r.w, d: bd } : face === "y1" ? { x: r.x, y: r.y, w: r.w, d: bd }
    : face === "x0" ? { x: r.x + wd, y: r.y, w: bd, d: r.d } : { x: r.x, y: r.y, w: bd, d: r.d };
  return [...row(front, win, along), ...row(back, bk, along)];
}

/* The home's own frame: `L` along its window face, `D` from the window in, and `at(u, v, du, dv)` the rectangle `du`
   along the face from `u` and `dv` in from `v`, in the plate's frame. */
function frameOf(z, face) {
  const across = face === "y0" || face === "y1";
  const at = (u, v, du, dv) => face === "y0" ? { x: z.x + u, y: z.y + v, w: du, d: dv }
    : face === "y1" ? { x: z.x + u, y: z.y + z.d - v - dv, w: du, d: dv }
    : face === "x0" ? { x: z.x + v, y: z.y + u, w: dv, d: du }
    : { x: z.x + z.w - v - dv, y: z.y + u, w: dv, d: du };
  return { L: across ? z.w : z.d, D: across ? z.d : z.w, at };
}

/* The window wall shared out between the living room and the bedrooms `beds` along it, each by its usual size: a
   bedroom between BED_MIN and BED_MAX, the bedrooms giving way to BED_HARD before the living room goes under LIVE_MIN,
   and the living room giving way after that (a three-bedroom 9.5 m along one window wall keeps 2.3 m of living room);
   where the living room would be under 1.8 m, each its share. {lw, bw}. */
function windowWidths(L, live, beds) {
  const tot = ROOM[live].want + want(beds);
  let bw = beds.map(k => clamp(L * ROOM[k].want / tot, BED_MIN, BED_MAX));
  let lw = L - bw.reduce((t, w) => t + w, 0);
  if (beds.length && lw < LIVE_MIN) {
    const each = Math.max(BED_HARD, (L - LIVE_MIN) / beds.length);
    bw = beds.map(() => each);
    lw = L - each * beds.length;
  }
  if (lw < 1.8) { bw = beds.map(k => L * ROOM[k].want / tot); lw = L * ROOM[live].want / tot; }
  return { lw, bw };
}

/* The inside rooms behind the bedrooms, in a block `W` along the window by `H` in from (u0, v0), in the home's own
   frame: the `nb` baths against the bedrooms, with a store room (cupboards, laundry) beside them where the block is
   wide; the entry at the back, where the home is entered, at the end `doorAt` ("start" or "end" of u, the living room's
   side); what a deep home leaves past that a den beside the entry, or over it. A block too shallow for two rows has
   its baths and entry side by side, each to the back. */
function innerRooms(nb, u0, v0, W, H, doorAt, put) {
  if (W < 0.3 || H < 0.3) return;
  const keys = [...Array(nb).fill("bath"), "door"], rowIn = (ks, u, v, w, d) => { for (const p of row(ks, { x: u, y: v, w, d }, "x")) put(p.key, p.x, p.y, p.w, p.d); };
  if (W < 2.0 || (nb && H < 4.4)) {
    // side by side where each has 1.8 m, else packed both ways, the entry last (at the back)
    if (W / keys.length >= 1.8) rowIn(doorAt === "start" ? keys.slice().reverse() : keys, u0, v0, W, H);
    else for (const p of pack(keys, { x: u0, y: v0, w: W, d: H })) put(p.key, p.x, p.y, p.w, p.d);
    return;
  }
  let v = v0, h = H;
  if (nb) {
    const dw = clamp(H * 0.4, 2.4, 3.0), bw = Math.min(W / nb, 2.8), sw = W - bw * nb;
    const wet = sw >= 2.0 ? [["store", sw], ...Array(nb).fill(["bath", bw])] : Array(nb).fill(["bath", W / nb]);
    let u = u0;
    for (const [k, w] of doorAt === "start" ? wet : wet.slice().reverse()) { put(k, u, v0, w, dw); u += w; }
    v += dw; h -= dw;
  }
  if (W * h > 16 && W >= 5.0) {
    const dn = clamp(W * 0.45, 2.4, W - 2.4);
    put("door", doorAt === "start" ? u0 : u0 + dn, v, W - dn, h);
    put("den", doorAt === "start" ? u0 + W - dn : u0, v, dn, h);
  } else if (W * h > 16 && h > 6.0) {
    const de = clamp(h * 0.5, 2.4, 3.6);
    put("den", u0, v, W, h - de);
    put("door", u0, v + h - de, W, de);
  } else put("door", u0, v, W, h);
}

/* A home on one floor, in its own frame (u along the window face, v in from it): [{key, u, v, du, dv}]. The living room
   (a studio's one room) and every bedroom along the window; the bedrooms that do not fit along it, in a corner home
   (`sideAt` "start" or "end", the end of u its other outside wall is at), down that wall under the bedroom at that end.
   The kitchen behind the living room; the inside rooms behind the bedrooms (`innerRooms`), the entry at the back, where
   the home is entered. */
function flatRooms(kind, L, D, sideAt) {
  const beds = BEDS[kind] != null ? BEDS[kind] : 1, baths = beds >= 3 ? 2 : 1;
  const live = beds ? "living" : "studio";
  const bedKeys = beds ? ["primary", ...Array(beds - 1).fill("bed")] : [];
  const inner = [...Array(baths).fill("bath"), "door"];
  const out = [], put = (key, u, v, du, dv) => out.push({ key, u, v, du, dv });
  const packIn = (keys, u, v, du, dv) => { for (const p of pack(keys, { x: u, y: v, w: du, d: dv })) put(p.key, p.x, p.y, p.w, p.d); };
  if (L < 1.6 || D < 2.0) { packIn([live, ...bedKeys, "kitchen", ...inner], 0, 0, L, D); return out; }

  if (D < FLAT_SHALLOW) {
    // shallow: the living room, the kitchen, bath and entry packed in a column beside it, and the bedrooms, each from the
    // window to the back
    const keys = ["kitchen", ...inner], wi = clamp(L * want(keys) / (want(keys) + ROOM[live].want + want(bedKeys)), 2.2, 3.6);
    const { lw, bw } = windowWidths(L - wi, live, bedKeys);
    put(live, 0, 0, lw, D);
    packIn(keys, lw, 0, wi, D);
    let u = lw + wi;
    bedKeys.forEach((k, i) => { put(k, u, 0, bw[i], D); u += bw[i]; });
    return out;
  }

  if (!beds) {
    // a studio: its room at the window, the kitchen across the home behind it, the bath and the entry at the back
    const kd = Math.min(D - 2.6, Math.max(3.6, D * 0.4)), kk = clamp(kd * 0.42, 1.6, 2.4), bd = kd - kk;
    put("studio", 0, 0, L, D - kd);
    if (L < 4.4 || kd < 3.4) { packIn(["kitchen", ...inner], 0, D - kd, L, kd); return out; }
    put("kitchen", 0, D - kd, L, kk);
    const bw = L * ROOM.bath.want / want(inner);
    put("bath", 0, D - bd, bw, bd);
    put("door", bw, D - bd, L - bw, bd);
    return out;
  }

  // the bedrooms along the window, those that do not fit (a corner home) down its other outside wall
  let front = bedKeys.slice(), down = [];
  if (sideAt) while (front.length > 1 && LIVE_MIN + BED_MIN * front.length > L + 1e-9) down.unshift(front.pop());
  // the bedrooms 3 m deep, deeper (a cupboard, a dressing room) up to 1.6 times their width in a deep home, so the
  // inside rooms behind them keep about 5.4 m
  const plan = f => { const { lw, bw } = windowWidths(L, live, f), mean = bw.reduce((t, w) => t + w, 0) / bw.length;
    return { lw, bw, db: Math.min(D - 2.2, clamp(D - 5.4, 3.0, clamp(1.6 * mean, 3.0, 4.8))) }; };
  let { lw, bw, db } = plan(front);
  // a bedroom down the side wall needs the bath and the entry room under it where it is the only column behind the
  // window: without that, all the bedrooms stay along the window
  if (down.length && front.length === 1 && D - db - BED_HARD * down.length < 2.0) { front = bedKeys.slice(); down = []; ({ lw, bw, db } = plan(front)); }
  // bedrooms down the side wall are square-ish, so the bath under them is a room, not a slot
  if (down.length) db = Math.min(db, Math.max(3.0, 1.25 * Math.max(...bw)));
  // the living room runs deep, the kitchen at its back
  const kd = clamp(D * 0.3, 2.4, 3.6), dl = D - kd;
  // columns from the living room out towards the end with the other outside wall (if any)
  const widths = [lw, ...bw], keys = [live, ...front];
  const order = sideAt === "start" ? widths.map((_, i) => widths.length - 1 - i) : widths.map((_, i) => i);
  const at = []; let u = 0;
  for (const i of order) { at[i] = u; u += widths[i]; }
  put(live, at[0], 0, lw, dl);
  put("kitchen", at[0], dl, lw, kd);
  front.forEach((k, i) => put(k, at[i + 1], 0, bw[i], db));
  // the night block behind the bedrooms: the column at the side wall (the last bedroom's) takes the bedrooms down it
  const n0 = Math.min(...front.map((_, i) => at[i + 1])), nw = bw.reduce((t, w) => t + w, 0);
  const sc = front.length, cu = at[sc], cw = bw[sc - 1];
  let ds = down.length ? clamp(db, BED_MIN, BED_MAX) : 0, rest = D - db - ds * down.length;
  if (down.length && rest < 2.0 && front.length === 1) ds = Math.max(BED_HARD, (D - db - 2.0) / down.length), rest = D - db - ds * down.length;
  if (down.length && rest < 1.6) ds = (D - db) / down.length, rest = 0;
  down.forEach((k, i) => put(k, cu, db + i * ds, cw, ds));
  // the entry on the living room's side of the night block
  const doorAt = sideAt === "start" ? "end" : "start";
  if (!down.length) { innerRooms(baths, n0, db, nw, D - db, doorAt, put); return out; }
  // the rest of the night block (the columns beside the side one) holds the entry and any second bath, and a bath goes
  // under the bedrooms down the side wall (with storage where that leaves much)
  const aw = nw - cw, au = sideAt === "start" ? n0 + cw : n0;
  if (aw > 0.5 && rest > 0) {
    packIn(cw * rest > 13 ? ["bath", "store"] : ["bath"], cu, D - rest, cw, rest);
    innerRooms(baths - 1, au, db, aw, D - db, doorAt, put);
  } else if (aw > 0.5) innerRooms(baths, au, db, aw, D - db, doorAt, put);
  else innerRooms(baths, cu, D - rest, cw, rest, doorAt, put);
  return out;
}

/* The rooms of the home `z` ({x, y, w, d} in its plate's frame, as the board holds it), its windows on `face` (and, in a
   corner home, on `side` too): each {key, name, short, tone, x, y, w, d}, in the same frame. A home on one floor as
   `flatRooms` lays it out; a rowhouse's floor in its two sides, the day side first along the face, the night side
   after. */
export function homeRooms(z, face, kind, span = 1, at = 0, sideWall = null) {
  if (span <= 1) {
    const F = frameOf(z, face), across = face === "y0" || face === "y1";
    const sideAt = !sideWall ? null : (across ? sideWall === "x0" : sideWall === "y0") ? "start" : "end";
    // each room's edges rounded to the centimetre, so rooms that meet still meet
    const rooms = flatRooms(kind, F.L, F.D, sideAt).map(r => {
      const b = F.at(r.u, r.v, r.du, r.dv), x0 = r2(b.x), y0 = r2(b.y);
      return { key: r.key, x: x0, y: y0, w: r2(b.x + b.w) - x0, d: r2(b.y + b.d) - y0 };
    });
    const tag = rooms.find(r => r.key === "door") || rooms[rooms.length - 1];
    return rooms.map(r => asRoom(r, r === tag));
  }
  const { day, night } = roomsOf(kind, span, at);
  const dw = want([...day[0], ...day[1]]), nw = want([...night[0], ...night[1]]);
  const across = face === "y0" || face === "y1", length = across ? z.w : z.d;
  // the sides by their rooms' usual sizes, the night side given ROW_MIN a bedroom at the window (and the day side ROW_MIN)
  // where the home is wide enough, so a one-bedroom's bedroom is not drawn 2 m wide
  let f = dw / ((dw + nw) || 1);
  if (dw && nw) {
    const nMin = Math.min(ROW_MIN * Math.max(1, night[0].length), length * 0.5), dMin = Math.min(ROW_MIN, length * 0.5);
    f = Math.max(dMin / length, Math.min(f, 1 - nMin / length));
  }
  const a = across ? { x: z.x, y: z.y, w: z.w * f, d: z.d } : { x: z.x, y: z.y, w: z.w, d: z.d * f };
  const b = across ? { x: z.x + z.w * f, y: z.y, w: z.w * (1 - f), d: z.d } : { x: z.x, y: z.y + z.d * f, w: z.w, d: z.d * (1 - f) };
  const rooms = [...(dw ? side(day[0], day[1], a, face) : []), ...(nw ? side(night[0], night[1], b, face) : [])];
  // the home's tag (its number, kind and area) in the door's room, or, on a floor above its door, in its stair
  const tag = rooms.find(r => r.key === "door") || rooms.find(r => r.key === "stair") || rooms[rooms.length - 1];
  return rooms.map(r => asRoom(r, r === tag));
}

const asRoom = (r, tag) => ({ ...r, x: r2(r.x), y: r2(r.y), w: r2(r.w), d: r2(r.d), name: ROOM[r.key].name, short: ROOM[r.key].short,
  tone: ROOM_TONE[ROOM[r.key].tone], tag });

/* The rooms of a shared space `z` called `label`, its windows on `face`, as homeRooms gives a home's: a common room's
   dining room and lounge at the window with its kitchen, entry and WC behind; a guest room with its bath; a workshop with
   its storage; any other space one room. The `tag` room carries the space's name and area. */
export function sharedRooms(z, face, label = "") {
  const spec = (SHARED.find(([re]) => re.test(String(label))) || [null, { rooms: [["space"], []], tag: "space" }])[1];
  const [front, back] = spec.rooms;
  const rooms = back.length ? side(front, back, { x: z.x, y: z.y, w: z.w, d: z.d }, face) : [{ key: front[0], x: z.x, y: z.y, w: z.w, d: z.d }];
  return rooms.map(r => asRoom(r, r.key === spec.tag));
}
