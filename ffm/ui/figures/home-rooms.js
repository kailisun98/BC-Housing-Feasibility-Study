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
   the home's area). Pure. */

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

const r2 = v => Math.round(v * 100) / 100;
const want = keys => keys.reduce((t, k) => t + ROOM[k].want, 0);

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

/* One side of the home, `r`, its rooms at the window `front` and behind them `back`: two rows where the rooms at the
   window each have ROW_MIN along it, else packed both ways (the window rooms first, from the window face). */
function side(front, back, r, face) {
  const across = face === "y0" || face === "y1";
  const depth = across ? r.d : r.w, length = across ? r.w : r.d, along = across ? "x" : "y";
  // a floor with the home's stair keeps its rows, so the stair stands at the same place on every floor
  const rows = back.includes("stair") || length / Math.max(1, front.length) >= ROW_MIN;
  if (!front.length || !back.length || depth < MIN_TWO_BANDS || !rows) {
    // packed from the window face: the rectangle's own frame starts at the window on y0 and x0; on y1 and x1 the order is
    // turned round so the window rooms still land against it
    const keys = face === "y1" || face === "x1" ? [...back, ...front] : [...front, ...back];
    return pack(keys, r);
  }
  const wd = Math.min(depth - 1.8, Math.max(2.6, depth * WINDOW_SHARE)), bd = depth - wd;
  const win = face === "y0" ? { x: r.x, y: r.y, w: r.w, d: wd } : face === "y1" ? { x: r.x, y: r.y + bd, w: r.w, d: wd }
    : face === "x0" ? { x: r.x, y: r.y, w: wd, d: r.d } : { x: r.x + bd, y: r.y, w: wd, d: r.d };
  const bk = face === "y0" ? { x: r.x, y: r.y + wd, w: r.w, d: bd } : face === "y1" ? { x: r.x, y: r.y, w: r.w, d: bd }
    : face === "x0" ? { x: r.x + wd, y: r.y, w: bd, d: r.d } : { x: r.x, y: r.y, w: bd, d: r.d };
  return [...row(front, win, along), ...row(back, bk, along)];
}

/* The rooms of the home `z` ({x, y, w, d} in its plate's frame, as the board holds it), its windows on `face`: each
   {key, name, short, tone, x, y, w, d}, in the same frame. The day side first along the face, the night side after. */
export function homeRooms(z, face, kind, span = 1, at = 0) {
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
