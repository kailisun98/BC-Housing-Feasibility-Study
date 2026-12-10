/* The homes board (8 Dec 2026). Kai: "Change the plans by program to make it simpler. It should be simple blocks sized
   by unit that can be played with by everyday people, not specialized like architects."

   The cohousing group's plans (memo.js draws it in the Drawings part, in place of the architect's block editor; core/
   state.js archCoop): each home and each room the group shares is a block of its own area, on the building's floor, one
   floor at a time. A block is moved by dragging it, or picked and moved with the arrow keys; turned a quarter (its area
   stays); put aside on the tray, and placed back where there is room. The stairs, the lift and the hall stay where they
   are, in grey. Nothing here changes a home's size: the blocks are the sizes the first plans gave them, so no home is
   drawn under the rules' minimum. A home over two floors moves, turns and is put aside on both.

   What it finds is said in plain words: a block over another, a block past the building's edge, the homes not on a
   floor. "Use these plans" writes them into the option (option.layout.zones, as the block editor does; ffm/layout.py
   place_zones reads them back) and runs the rules again, so the memo, the 3D drawing and each household's cost follow.
   "Start again" goes back to the memo's own plans. No rule is read here: the run does that.

   The homeowner's plans too, since the homeowner works on the architect's sheet (8 Dec 2026; core/state.js archBoard).

   The stair outside, between two buildings (8 Dec 2026, Kai: "for cohousing, look at the precedent floorplan i put in
   allow the single exit stair be placed in between the buildings"; the precedent is Capitol Hill Urban Cohousing,
   Seattle). For the cohousing group, "The stair" switches the plans to one stair outside: a courtyard GAP_M wide across
   the building, from the street to the back, so every floor is two buildings; the stair (and its lifts) across the
   courtyard at the back, an open walkway along each building's face, the halls inside cut where the courtyard crosses
   them, and what stood in the courtyard on the tray. The stair is dragged along the courtyard (the walkways and the
   courtyard follow it). ffm/stair_between.py is the engine's twin (`arrange`, the same figures) and reads the exits. */

import { $, $$, fmtNum, h, setStatus } from "./core/util.js";
import { archCoop, state } from "./core/state.js";
import { markStale } from "./files.js";
import { runRules } from "./runs.js";
import { refreshSummary } from "./schedule.js";
import { BLOCK_TONE, HALF, northArrow, projectTurn, siteContext, turnFrame, upright } from "./figures/common.js";
import { homeRooms, ROOM_KEY, roomsOf, sharedRooms, sideFace, windowFace } from "./figures/home-rooms.js";

// each home's rooms drawn in its block (9 Dec 2026, Kai: "add bubble diagrams showing diagrammatic programs in units like
// the homeowners plan views"; figures/home-rooms.js): on unless put away, kept per browser; always on in the plans the
// group's summary hands an architect (`boardPlans`)
const ROOMS_KEY = "ffm.hb.rooms";
let roomsOn = (() => { try { return localStorage.getItem(ROOMS_KEY) !== "0"; } catch (e) { return true; } })();

const UNITS = ["studio", "one_bed", "two_bed", "three_bed_plus", "four_bed"];
const FIXED = new Set(["core", "corridor", "void"]);
const SHORT = { studio: "Studio", one_bed: "1 bed", two_bed: "2 bed", three_bed_plus: "3 bed", four_bed: "4 bed", amenity: "Shared", services: "Bins, bikes",
  non_residential: "Non-residential", commercial: "Shop", design_space: "Lobby", core: "Stairs, lift", corridor: "Hall", void: "Open" };
const LONG = { studio: "a studio home", one_bed: "a one-bedroom home", two_bed: "a two-bedroom home", three_bed_plus: "a three-bedroom home",
  four_bed: "a four-bedroom home", amenity: "a shared room", services: "the bins, bikes and services", non_residential: "non-residential space",
  commercial: "a shop", design_space: "the lobby", core: "the stairs and lift", corridor: "the hall", void: "an open space" };
// the keys the engine reads on a placed zone (layout.zones_of); `_id` is the board's own
const KEEP = ["block", "label", "x", "y", "w", "d", "accessible", "stairs", "bay", "entry", "name", "step", "home", "levels", "lift", "open"];
const SNAP = 0.5, EPS = 0.025;

// the stair outside, between two buildings: ffm/stair_between.py's figures (tests/test_stair_between.py keeps them equal)
const GAP_M = 5.0, WALKWAY_M = 1.5, STAIR_D_M = 5.5, END_SNAP_M = 2.0, MAX_STOREYS = 6, HOME_MIN_M = 4.0, BAY_M = 7.0, SHAFT_M = 2.6;
const COURTYARD = "Courtyard";
const COURT_TONE = "#e2ecd9";
// the one exit stair between a courtyard form's two buildings, as a block on the board (`placeStair`)
const STAIR_ID = -1;
// each building's own exterior stair (an R1-1 form's "Exterior stair and open walkway", `placeExterior`): the i-th is
// EXT_ID - i on the board
const EXT_ID = -10;
const extIdOf = i => EXT_ID - i;
const extIndex = id => (Number.isFinite(id) && id <= EXT_ID ? EXT_ID - id : -1);

const B = { runId: null, plate: null, floors: [], level: 0, sel: null, tray: [], drag: null, dirty: false, total: 0, n: 0,
  out: null, inside: null, lifts: 0, storeys: 0, many: false, ground: false, list: [], bi: -1, key: "", name: "", index: 0, own: 0,
  between: null, ext: null, why: "", bearing: null, turn: 0, site: null };
/* A form of several buildings (an R1-1 courtyard or side-by-side form, 8 Dec 2026, the cohousing walk-through: the board
   drew one building's plate beside a memo of two, "3 of 6 homes on the floors"): each building keeps its own plate,
   floors, tray and edits in B.list, and the one in hand is swapped into B. Since 9 Dec 2026 the canvas draws them all
   at once, with the courtyard and the stair between them (`canvasHtml`); a block picked in another building puts that
   building in hand (`pick`), and the floor on show is the same in every building (`setLevel`). */
const PER = ["key", "name", "index", "own", "plate", "floors", "tray", "storeys", "lifts", "ground", "out", "inside", "level", "sel", "dirty"];

const snap = v => Math.round(v / SNAP) * SNAP;
const r2 = v => Math.round(v * 100) / 100;
const isUnit = z => UNITS.includes(z.block);
const isOut = z => z.block === "core" && z.stairs === "exterior";
const isWalk = z => z.block === "corridor" && !!z.open;
const isCourt = z => z.block === "void" && z.name === COURTYARD;
const liftsOf = z => (!z.lift ? 0 : z.lift === true ? 1 : Number(z.lift) || 0);
const stairD = n => (n <= 1 ? STAIR_D_M : r2(BAY_M + SHAFT_M * (n - 1)));
const isFixed = z => (FIXED.has(z.block) || !!z.step) && !isOut(z);
const nameOf = z => (isOut(z) ? (liftsOf(z) > 1 ? `Stair, ${liftsOf(z)} lifts` : liftsOf(z) ? "Stair and lift" : "Stair")
  : isWalk(z) ? "Walkway"
  : z.block === "other" || z.block === "amenity" ? String(z.name || z.label || SHORT[z.block] || "Shared") : z.name || SHORT[z.block] || z.block);
const longOf = z => (isOut(z) ? `the stair${liftsOf(z) ? ` and ${liftsOf(z) > 1 ? `${liftsOf(z)} lifts` : "lift"}` : ""}, outside between the two buildings`
  : isWalk(z) ? "an open walkway" : isCourt(z) ? "the open courtyard" : LONG[z.block] || nameOf(z));
const toneOf = z => (isCourt(z) ? COURT_TONE : BLOCK_TONE[z.block] || BLOCK_TONE.other);
const floorWord = fl => (fl.level === 0 ? "Ground" : `Floor ${fl.level + 1}`);
// a floor in a sentence: "the ground floor", "floor 3" (10 Dec 2026: the board said "No room on the floor 3 floor")
const floorName = fl => (fl.level === 0 ? "ground floor" : `floor ${fl.level + 1}`);
const onFloor = fl => (fl.level === 0 ? "the ground floor" : floorName(fl));
// how many floors a home spans: `levels` is [first, last] (layout.py), so a three-floor rowhouse is [0, 2], not three
// entries (8 Dec 2026: the board said "2 floors" over the group's three-floor rows)
const spanOf = z => (Array.isArray(z.levels) && z.levels.length >= 2 ? Math.max(1, Number(z.levels[z.levels.length - 1]) - Number(z.levels[0]) + 1) : 1);

/* One building's board from its layout: its plate, its floors' blocks, its tray. `own` is its own homes. */
function oneBuilding(Lx, own) {
  const p = Lx.plate || {}, bd = Lx.building || {};
  const plate = { x: Number(p.x) || 0, y: Number(p.y) || 0, w: Number(p.width_m) || 0, d: Number(p.depth_m) || 0, unitD: Number(p.unit_depth_m) || null };
  const floors = (Lx.floors || []).map(fl => ({ level: fl.level, zones: (fl.zones || []).filter(z => z.block !== "spare").map(z => {
    const o = { _id: ++B.n };
    for (const k of KEEP) if (z[k] != null) o[k] = Array.isArray(z[k]) ? z[k].slice() : z[k];
    return o;
  }) }));
  return { key: bd.key != null ? String(bd.key) : "", name: bd.name || "", index: Number(bd.index) || 0, own, plate, floors, tray: trayOf(Lx, plate),
    storeys: floors.length, lifts: Number((Lx.operability || {}).lifts) || 0, ground: p.arrangement === "ground_oriented",
    out: stripIn(floors), inside: null, level: 0, sel: null, dirty: false };
}

/* The building on show back into B.list, then another into B. */
function keep() { const s = B.list[B.bi]; if (s) for (const k of PER) s[k] = B[k]; }
function show(i) { keep(); B.bi = i; for (const k of PER) B[k] = B.list[i][k]; }

function load(run) {
  const L = run.layout;
  B.runId = run.run_id;
  B.n = 0; B.drag = null;
  const listed = L.buildings || [];
  const own = Lx => { const k = String((Lx.building || {}).key ?? ""); const r = listed.find(b => String(b.key) === k); return r ? Number(r.units_total) || 0 : Number(Lx.units_total) || 0; };
  B.list = [L, ...(L.others || [])].map(Lx => oneBuilding(Lx, own(Lx))).sort((a, b) => a.index - b.index);
  numberHomes();
  B.many = B.list.length > 1;
  B.total = B.many ? B.list.reduce((t, s) => t + s.own, 0) : Number(L.units_total) || 0;
  // the one exit stair between an R1-1 courtyard form's two buildings, as the run drew it (stair_between.courtyard_plan);
  // a copy, since the board moves and turns it (`placeStair`)
  B.between = B.many && L.between && L.between.drawn ? JSON.parse(JSON.stringify(L.between)) : null;
  // each building's own exterior stair and open walkway (stair_between.exterior, 9 Dec 2026, Kai: "it should show the
  // stair location if selecting exterior stair and open walkway"), a copy the board moves and turns (`placeExterior`)
  B.ext = L.exterior && L.exterior.drawn ? JSON.parse(JSON.stringify(L.exterior)) : null;
  B.stairDirty = false;
  // north, where the site's frame gives it (figures/common.js siteContext), less any turn of the plate
  const ms = run.massing, site = state.site || ((run.ledger || {}).inputs || {}).site;
  let ctx = null;
  try { ctx = ms && ms.lot ? siteContext(site, ms) : null; } catch (e) { ctx = null; }
  B.bearing = ctx && ctx.osm && ctx.osm.bearing != null ? ctx.osm.bearing - (Number((L.plate || {}).angle_deg) || 0) : null;
  // project north (9 Dec 2026, Kai: "homes and drawings should be oriented up as north like the site plan"): the board is
  // turned by the quarter turn nearest north, as FIG 01's plan is (figures/common.js projectTurn); 0 with no bearing
  B.turn = B.bearing != null ? projectTurn(B.bearing) : 0;
  // the lot and what is round it, drawn under the plates (9 Dec 2026): only where the plates stand in the lot's own frame
  // (a turned mass's plate is in its own)
  B.site = ctx && ms && ms.lot && !(Number((L.plate || {}).angle_deg) || 0) ? { ctx, lot: ms.lot, site } : null;
  B.bi = -1;
  show(0);
}

/* The homes the first plans could not place, as blocks on the tray, each at its own area on the plan's strip depth. A
   record that names another building's shortfall (`building`) leaves it to that building's own tray. */
function trayOf(L, plate) {
  const out = [];
  const depth = Math.min(plate.unitD || 8, plate.d || 8);
  for (const s of L.shortfall || []) {
    if (s.building) continue;
    const prog = (L.program || []).find(b => b.key === s.block) || {};
    const each = Number(prog.gross_m2_each) || (s.units ? Number(s.area_m2) / s.units : Number(s.area_m2)) || 0;
    if (!(each > 0)) continue;
    const n = s.units ? Number(s.units) : 1;
    const w = Math.max(Number(prog.min_width_m) || 0, Math.ceil(each / depth * 10) / 10);
    for (let i = 0; i < n; i++) out.push({ _id: ++B.n, block: s.block, label: s.label || prog.label, w, d: r2(each / w) });
  }
  return out;
}

const floorAt = lv => B.floors.find(f => f.level === lv);
const here = () => floorAt(B.level) || B.floors[0];
const zoneById = id => { for (const fl of B.floors) { const z = fl.zones.find(x => x._id === id); if (z) return { fl, z }; } return null; };
// a home over more than one floor: its blocks on the other floors, which move with it (`floors`: another building's)
const linked = (z, floors = B.floors) => (z.home != null ? floors.flatMap(fl => fl.zones.filter(x => x !== z && x.home === z.home && x.block === z.block).map(x => ({ fl, z: x }))) : []);
/* A block of any building, by its id: the building it stands in is put on show first (a form of several buildings,
   drawn together on one canvas, 9 Dec 2026). */
function pick(id) {
  const s = zoneById(id);
  if (s || !B.many) return s;
  keep();
  const i = B.list.findIndex(b => b.floors.some(f => f.zones.some(z => z._id === id)));
  if (i < 0) return null;
  B.sel = null;
  show(i);
  return zoneById(id);
}
/* The floor on show, the same in every building; a building that stops lower gives the canvas to one that has it. */
function setLevel(lv) {
  B.sel = null;
  B.level = lv;
  if (!B.many) return;
  keep();
  for (const s of B.list) { s.level = lv; s.sel = null; }
  if (!floorAt(lv)) { const i = B.list.findIndex(s => s.floors.some(f => f.level === lv)); if (i >= 0) show(i); }
}

const overlaps = (a, b) => a.x < b.x + b.w - EPS && b.x < a.x + a.w - EPS && a.y < b.y + b.d - EPS && b.y < a.y + a.d - EPS;
const together = (a, b) => [a.block, b.block].sort().join() === "core,corridor";
const inside = (z, P = B.plate) => z.x >= P.x - EPS && z.y >= P.y - EPS && z.x + z.w <= P.x + P.w + EPS && z.y + z.d <= P.y + P.d + EPS;

/* What is wrong on a floor (of the building on show, or of building `P`'s plate): id → "over" or "out". */
function problems(fl, P = B.plate) {
  const out = new Map();
  const zs = fl.zones;
  for (let i = 0; i < zs.length; i++) {
    if (!inside(zs[i], P) && !isFixed(zs[i])) out.set(zs[i]._id, "out");
    for (let j = i + 1; j < zs.length; j++) {
      if (together(zs[i], zs[j]) || (isFixed(zs[i]) && isFixed(zs[j]))) continue;
      if (overlaps(zs[i], zs[j])) { out.set(zs[i]._id, "over"); out.set(zs[j]._id, "over"); }
    }
  }
  return out;
}

/* The nearest room on a floor for a block w × d, either way round: a free place inside the building, on the half metre. */
function freeSpot(fl, w, d) {
  const P = B.plate;
  for (const [ww, dd] of [[w, d], [d, w]]) {
    if (ww > P.w + EPS || dd > P.d + EPS) continue;
    for (let y = P.y; y + dd <= P.y + P.d + EPS; y += SNAP) {
      for (let x = P.x; x + ww <= P.x + P.w + EPS; x += SNAP) {
        const c = { x: r2(x), y: r2(y), w: ww, d: dd };
        if (!fl.zones.some(z => overlaps(c, z))) return c;
      }
    }
  }
  return null;
}

function clampInside(z) {
  const P = B.plate;
  z.x = r2(Math.min(Math.max(z.x, P.x), P.x + P.w - z.w));
  z.y = r2(Math.min(Math.max(z.y, P.y), P.y + P.d - z.d));
}

function homesIn(floors) {
  const seen = new Set();
  let n = 0;
  for (const fl of floors) for (const z of fl.zones) {
    if (!isUnit(z)) continue;
    if (z.home != null) { if (seen.has(z.home)) continue; seen.add(z.home); }
    n++;
  }
  return n;
}
/* The homes on the floors of every building. */
function homesOnFloors() { keep(); return B.list.length ? B.list.reduce((t, s) => t + homesIn(s.floors), 0) : homesIn(B.floors); }
/* A home's whole floor, on every floor it spans (a rowhouse over three levels is one home, not three blocks). */
const homeM2 = (z, floors = B.floors) => Math.round([z, ...linked(z, floors).map(o => o.z)].reduce((t, x) => t + x.w * x.d, 0));
/* What the board holds fixed, in words: only what is drawn (8 Dec 2026: "the stairs, the lift and the hall" were said over
   rowhouses that have none). */
function fixedWords() {
  const zs = B.floors.flatMap(f => f.zones);
  const parts = [zs.some(z => z.block === "core" && !isOut(z)) ? "the stairs" : "", B.lifts || zs.some(z => z.block === "core" && liftsOf(z)) ? "the lift" : "",
    zs.some(z => z.block === "corridor" && !z.open) ? "the hall" : ""].filter(Boolean);
  if (!parts.length) return "";
  const w = parts.length > 1 ? `${parts.slice(0, -1).join(", ")} and ${parts[parts.length - 1]}` : parts[0];
  return ` ${w[0].toUpperCase()}${w.slice(1)} stay${parts.length > 1 || parts[0] === "the stairs" ? "" : "s"} where ${parts.length > 1 || parts[0] === "the stairs" ? "they are" : "it is"}.`;
}
const LEAD = "Each block is a home, or a room you share, drawn at its own size; each home has its number, the same on every floor it covers. Drag one to move it, or pick it and use the arrow keys.";
const homesOn = fl => { const seen = new Set(); return fl.zones.filter(z => isUnit(z) && (z.home == null || (!seen.has(z.home) && seen.add(z.home)))).length; };
// the key's word for a block; a home is keyed on its own (homeKeys)
const keyOf = z => (isUnit(z) && z.no ? null : isOut(z) ? "Stair outside" : isWalk(z) ? "Walkway" : isCourt(z) ? "Courtyard" : z.block === "amenity" ? "Shared rooms" : SHORT[z.block]);
/* The key's homes, as the R1-1 tool's legend has its units: each home on `pairs` ([building, floor]) once, by its
   number, in its colour, with its note ("U1 · 2 bed / 1 bath · 87 m²"). */
function homeKeys(pairs) {
  const seen = new Map();
  for (const [s, f] of pairs) for (const z of f.zones) if (isUnit(z) && z.no && !seen.has(z.no)) seen.set(z.no, `U${z.no} · ${homeNotes(z, s.floors)[0]}`);
  return [...seen].sort((a, b) => a[0] - b[0]).map(([no, words]) => [words, homeColour(no)]);
}
// with the rooms shown a home's rooms are in its colour: the key keeps only the stair in a home from the rooms' tones
const STAIR_KEY = ROOM_KEY.filter(([w]) => w === "Stair in a home");

/* Every floor of the run's own plans, drawn as the board draws them and made still, for the group's summary and the
   file it hands an architect (9 Dec 2026, Kai: "show a summary, followed by a checklist of what they need to answer, and
   schematic plans they can handoff to the architect"; memo/coop-front.js). The plans are the run's, as tested, not the
   board's unsaved moves: the board in hand is put back as it was. {floors: [{level, name, homes, svg}], key: [[word,
   tone]]}, or null where the run has no plans the board draws. */
export function boardPlans(run) {
  const L = run && run.layout;
  if (!L || !(L.floors || []).length || !L.plate || L.plate.tower) return null;
  const was = { ...B }, wasRooms = roomsOn;
  try {
    load(run);
    B.sel = null;
    roomsOn = true;
    const levels = [...new Set(B.list.flatMap(s => s.floors.map(f => f.level)))].sort((a, b) => a - b);
    const keys = new Map();
    const floors = levels.map(lv => {
      B.level = lv;
      for (const s of B.list) s.level = lv;
      const k = new Map();
      // still: no ids, no focus, no buttons; each floor's clip its own
      // a drawing to read, not to work on: no ids, buttons or the building in hand in ink
      const svg = canvasHtml(k).replace(/\sid="hb-svg"/, "").replace(/\stabindex="0"|\srole="button"|\saria-pressed="(true|false)"|\sdata-id="-?\d+"/g, "")
        .replace(/hb-bname on/g, "hb-bname").replace(/hb-clip/g, `hb-clip-${lv}`);
      for (const s of B.list) for (const f of s.floors) if (f.level === lv) for (const z of f.zones) { const w = keyOf(z); if (w && !k.has(w)) k.set(w, toneOf(z)); }
      if (anyHomeStair(lv)) for (const [w, t] of STAIR_KEY) k.set(w, t);
      for (const [w, t] of k) if (!keys.has(w)) keys.set(w, t);
      const homes = B.list.reduce((t, s) => { const f = s.floors.find(x => x.level === lv); return t + (f ? homesOn(f) : 0); }, 0);
      return { level: lv, name: lv === 0 ? "Ground floor" : `Floor ${lv + 1}`, homes, svg };
    });
    // each home by its number and each shared room, as the plans draw them: the summary's area schedule reads the same
    // numbers (coop-front.js). A home over several floors is one row, on its entry floor, with its whole floor.
    const homes = [], shared = [], at = (s, lv) => `${s.name && B.list.length > 1 ? `${s.name}, ` : ""}${lv === 0 ? "ground floor" : `floor ${lv + 1}`}`;
    for (const s of B.list) for (const f of s.floors.slice().sort((a, b) => a.level - b.level)) for (const z of f.zones) {
      if (isUnit(z) && z.no && !homes.some(x => x.no === z.no)) homes.push({ no: z.no, block: z.block, kind: nameOf(z), accessible: !!z.accessible,
        m2: Math.round([z, ...linked(z, s.floors).map(o => o.z)].reduce((t, x) => t + x.w * x.d, 0) * 10) / 10, at: at(s, f.level) });
      else if (isShared(z) && !z.step) shared.push({ name: nameOf(z), m2: Math.round(z.w * z.d * 10) / 10, at: at(s, f.level) });
    }
    // the key: every home in its colour first, then the rest the floors show
    const homeKey = homeKeys(B.list.flatMap(s => s.floors.map(f => [s, f])));
    return { floors, key: [...homeKey, ...keys], homes: homes.sort((a, b) => a.no - b.no), shared };
  } catch (e) {
    return null;
  } finally {
    Object.assign(B, was);
    roomsOn = wasRooms;
  }
}

/* Whether a home on floor `lv` runs over more than one floor, so its stair is drawn in it. */
const anyHomeStair = lv => B.list.some(s => s.floors.some(f => f.level === lv && f.zones.some(z => isUnit(z) && spanOf(z) > 1)));

/* Each home's number (9 Dec 2026, Kai: "label by unit.. it is currently unclear which unit belongs to which"): the
   buildings in their order, each from its lowest floor up, a floor's homes from the street side back and left to right
   as seen from the street; a home over several floors keeps one number on each; the homes not yet on a floor after
   them. The number is the page's (never written into the option) and stays with the home when it is moved, put aside
   or placed again, so a household's home keeps its number while the group tries the plans. */
function numberHomes() {
  let no = 0;
  for (const s of B.list) {
    const seen = new Map();
    for (const fl of s.floors.slice().sort((a, b) => a.level - b.level)) {
      for (const z of fl.zones.filter(isUnit).sort((a, b) => Math.round(a.y * 2) - Math.round(b.y * 2) || a.x - b.x)) {
        if (z.home == null) z.no = ++no;
        else { if (!seen.has(z.home)) seen.set(z.home, ++no); z.no = seen.get(z.home); }
      }
    }
  }
  for (const s of B.list) for (const t of s.tray) if (isUnit(t)) t.no = ++no;
}
// a home is U1, U2… on the board, the summary and its file, as the R1-1 tool names its units (10 Dec 2026)
const homeWord = z => (isUnit(z) && z.no ? `U${z.no}` : "");
// a room the residents share (a common room, a guest room, a workshop: amenity and the group's own spaces)
const isShared = z => z.block === "amenity" || z.block === "other";

/* Each home in its own colour (10 Dec 2026, Kai: "show units by colour code and a small annotation like the R1-1 tool"):
   the R1-1 tool's eight (Lotwise's UNIT_COLORS) by the home's number, teal and rose a shade off theirs so the chip's
   figure reads at 4.5:1 or more. The chip is in the colour; the home's floor and rooms are washed in it (`homeWash`, `t`
   of the way from white to the colour), whatever the page's theme, as the drawing's other tones are. */
export const HOME_COLOURS = ["#33a395", "#e76f51", "#e9c46a", "#457b9d", "#8ab17d", "#f4a261", "#6d597a", "#a95c6d"];
export const homeColour = no => HOME_COLOURS[(Math.max(1, Math.round(Number(no)) || 1) - 1) % HOME_COLOURS.length];
export function homeWash(no, t) {
  const n = parseInt(homeColour(no).slice(1), 16);
  return `#${[n >> 16, (n >> 8) & 255, n & 255].map(v => Math.round(255 - (255 - v) * t).toString(16).padStart(2, "0")).join("")}`;
}
// the chip's figure in white or ink, whichever reads better on its colour
const CHIP_INK = "#1f2933";
const lumOf = hex => { const n = parseInt(hex.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255].reduce((t, v, i) => { const c = v / 255; return t + [0.2126, 0.7152, 0.0722][i] * (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4); }, 0); };
export const chipInk = hex => (1.05 / (lumOf(hex) + 0.05) >= (lumOf(hex) + 0.05) / (lumOf(CHIP_INK) + 0.05) ? "#ffffff" : CHIP_INK);

/* A home's note beside its chip, the longest that fits first: "2 bed / 1 bath · 87 m²" (the baths its rooms draw, its
   whole floor where it covers several), then shorter. */
function homeNotes(z, floors) {
  const r = roomsOf(z.block), beds = [...r.night[0]].filter(k => k === "primary" || k === "bed").length;
  const baths = [...r.day[1], ...r.night[1]].filter(k => k === "bath").length || 1;
  const m2 = `${spanOf(z) > 1 ? homeM2(z, floors) : Math.round(z.w * z.d)} m²`, bb = beds ? `${beds} bed / ${baths} bath` : "Studio";
  return [`${bb} · ${m2}${z.accessible ? " · accessible" : ""}`, `${bb} · ${m2}`, `${nameOf(z)} · ${m2}`, nameOf(z)];
}

/* The board turned to project north (B.turn): the page's right and down as lot-drawing vectors, and which corner of a
   block is its top left on the page (in shares of its width and depth, the drawing's y running down). */
const RIGHT = { 0: [1, 0], 180: [-1, 0], 90: [0, -1], [-90]: [0, 1] }, DOWN = { 0: [0, 1], 180: [0, -1], 90: [1, 0], [-90]: [-1, 0] };
const CORNER = { 0: [0, 0], 180: [1, 1], 90: [0, 1], [-90]: [1, 0] };

/* A home's chip (10 Dec 2026, as the R1-1 tool tags its units): "U1" in the home's colour at its top left as the page
   shows it and, beside it, the longest of `notes` that fits, haloed in the home's wash so it reads over the rooms. Each
   piece is turned back level about that corner on its own (a turned group would be turned once more by figures/
   common.js upright, which reads each word's own turn: the tags stood upside down on a board turned to the north).
   {svg, band, wide, ox, oy}: the corner, and how far down and across the page the chip reaches from it. */
function chipHtml(z, py, notes, T, cap = 0.6) {
  const q = Math.abs(T) === 90, pw = q ? z.d : z.w, ph = q ? z.w : z.d;
  const [fx, fy] = CORNER[T] || CORNER[0];
  const ox = r2(z.x + fx * z.w), oy = r2(py(z.y + z.d) + fy * z.d);
  const lvl = T ? ` transform="rotate(${-T} ${ox} ${oy})"` : "";
  const word = `U${z.no}`, fc = r2(Math.max(0.36, Math.min(cap, pw / 6.5, ph / 3)));
  const pad = 0.26, cw = r2(word.length * 0.62 * fc + fc * 0.8), ch = r2(fc * 1.5), col = homeColour(z.no);
  let s = `<rect class="hb-chip" x="${r2(ox + pad)}" y="${r2(oy + pad)}" width="${cw}" height="${ch}" rx="${r2(fc * 0.22)}" fill="${col}"${lvl}/>`
    + `<text class="hb-chip-t" x="${r2(ox + pad + cw / 2)}" y="${r2(oy + pad + ch / 2)}" font-size="${fc}" text-anchor="middle" dominant-baseline="central" style="fill:${chipInk(col)}"${lvl}>${word}</text>`;
  const fa = r2(fc * 0.88), room = pw - 2 * pad - cw - fc * 0.4;
  const note = notes.find(n => n.length * 0.55 * fa <= room);
  let wide = pad + cw;
  if (note) {
    s += `<text class="hb-ann" x="${r2(ox + pad + cw + fc * 0.4)}" y="${r2(oy + pad + ch / 2)}" font-size="${fa}" dominant-baseline="central" stroke="${homeWash(z.no, ROOM_WASH)}" stroke-width="${r2(fa * 0.32)}" stroke-linejoin="round" paint-order="stroke"${lvl}>${h(note)}</text>`;
    wide += fc * 0.4 + note.length * 0.55 * fa;
  }
  return { svg: s, band: r2(pad + ch + 0.12), wide: r2(wide + 0.1), ox, oy };
}
// a home's rooms, and its floor round them, washed in its colour
const ROOM_WASH = 0.2, FRAME_WASH = 0.5, BLOCK_WASH = 0.32;

/* A shared space's name over its area, level on the page in the middle of a box `pw` × `ph` on the page at (cx, cy);
   the area goes first where both do not fit. `names` the words, longest first. Each line is turned back level about
   (cx, cy) on its own (chipHtml says why). */
function tagHtml(cx, cy, pw, ph, names, m2, cap, T) {
  // (the name is set bold, a tenth wider than `fit` measures: a margin each side so it does not touch the bubble)
  const MIN = 0.34, room = (pw - 0.5) / 1.1, gap = 0.12, lvl = T ? ` transform="rotate(${-T} ${cx} ${cy})"` : "";
  let nm = null, fs = 0;
  for (const n of names) { const f = Math.min(fit(n, cap, room), fit(m2, cap, room) / 0.85); if (f >= MIN) { nm = n; fs = f; break; } }
  if (!nm) return "";
  const lines = [["name", fs * 1.1], ["m2", fs * 0.95]];
  const total = () => lines.reduce((t, l) => t + l[1], 0) + gap * (lines.length - 1);
  if (total() > ph - 0.1) lines.pop();
  if (total() > ph) return "";
  let y = cy - total() / 2, s = "";
  for (const [k, hh] of lines) {
    const my = r2(y + hh / 2);
    s += k === "name" ? `<text class="hb-room-tag" x="${cx}" y="${my}" font-size="${r2(fs)}" text-anchor="middle" dominant-baseline="central"${lvl}>${h(nm)}</text>`
      : `<text class="hb-m2" x="${cx}" y="${my}" font-size="${r2(fs * 0.85)}" text-anchor="middle" dominant-baseline="central"${lvl}>${h(m2)}</text>`;
    y += hh + gap;
  }
  return s;
}

/* A home's rooms in its block, or a shared space's (figures/home-rooms.js): bubbles inset from the block, so the block's
   tone frames them and its outline reads round them as one home, each named level on the page (up the bubble where it
   is taller than wide and the name does not fit across). A home's rooms are washed in its colour (its stair stays grey)
   and its chip stands at its top left (chipHtml), the names of the rooms under the chip moved down clear of it; a shared
   space's name and area are in its own room, so the block's own words give way. The door's room is the entry.
   `P` the building's plate and the walkways, for the face its windows look out of. */
function roomsHtml(z, P, py, floors) {
  const unit = isUnit(z), span = unit ? spanOf(z) : 1, lv0 = Array.isArray(z.levels) && z.levels.length ? Number(z.levels[0]) : B.level;
  // the open walkways along the buildings' faces, on any floor: a home at grade below one is entered from that face too
  const walks = [...((B.ext && B.ext.walks) || []), ...((B.between && B.between.walks) || [])];
  const face = windowFace(z, P, walks);
  // a corner home's other outside wall, so the bedrooms its window wall is too short for go down that wall, each on a
  // window (10 Dec 2026, Kai: "bedrooms all need windows", then "do the homes board corner layout too")
  const side = unit ? sideFace(z, P, face, walks) : null;
  const rooms = unit ? homeRooms(z, face, z.block, span, Math.max(0, B.level - lv0), side) : sharedRooms(z, face, nameOf(z));
  const T = B.turn || 0, q = Math.abs(T) === 90, inset = 0.18, MIN = 0.34;
  const chip = unit && z.no ? chipHtml(z, py, homeNotes(z, floors), T) : null;
  const [rx, ry] = RIGHT[T] || RIGHT[0], [dx, dy] = DOWN[T] || DOWN[0];
  let s = "", t = "";
  for (const r of rooms) {
    const w = r.w - 2 * inset, d = r.d - 2 * inset;
    if (w < 0.3 || d < 0.3) continue;
    const X = r2(r.x + inset), Y = r2(py(r.y + r.d) + inset);
    const fill = unit && r.key !== "stair" ? homeWash(z.no, ROOM_WASH) : r.tone;
    s += `<rect class="hb-room" x="${X}" y="${Y}" width="${r2(w)}" height="${r2(d)}" rx="${r2(Math.min(0.45, Math.min(w, d) / 3))}" fill="${fill}" vector-effect="non-scaling-stroke"/>`;
    let pw = q ? d : w, ph = q ? w : d, cx = r2(r.x + r.w / 2), cy = r2(py(r.y + r.d) + r.d / 2);
    if (r.tag && !unit) {
      // a shared space's name, shortened where it must be ("Common room and kitchen", "Common room", "Common")
      const full = nameOf(z), words = full.split(/\s+/);
      const names = [full, ...[...new Set([full.split(/ and |,/)[0], words.slice(0, 2).join(" "), words[0]])].filter(n => n && n !== full)];
      t += tagHtml(cx, cy, pw, ph, names, `${Math.round(z.w * z.d)} m²`, Math.min(0.75, ph / 2.6), T);
      continue;
    }
    const name = r.name || (r.key === "door" || r.key === "entry" ? "Entry" : ""), short = r.short || name;
    if (!name) continue;
    // under the chip: the bubble's page box from the chip's corner, its name in what the chip leaves below it, or left off
    // where that is too little for a name that reads (10 Dec 2026: "Den" and "Entry" came out at a third of a metre)
    let least = MIN;
    if (chip) {
      const as = [X, X + w].flatMap(x => [Y, Y + d].map(y => (x - chip.ox) * rx + (y - chip.oy) * ry));
      const bs = [X, X + w].flatMap(x => [Y, Y + d].map(y => (x - chip.ox) * dx + (y - chip.oy) * dy));
      const a0 = Math.min(...as), b0 = Math.min(...bs), b1 = Math.max(...bs);
      if (b0 < chip.band && a0 < chip.wide) {
        const top = Math.min(chip.band, b1), move = (top - b0) / 2;
        ph = r2(b1 - top); least = 0.44;
        cx = r2(cx + move * dx); cy = r2(cy + move * dy);
      }
    }
    const rot = a => (a ? ` transform="rotate(${a} ${cx} ${cy})"` : "");
    // across the bubble, the name or its short form; else up it. The name only where it reads near the short form's size
    // (10 Dec 2026: a home's three bedrooms read "Bed", "Bed" and a smaller "Bedroom" side by side)
    const across = Math.min(0.6, ph / 1.8), up = Math.min(0.6, pw / 1.8);
    const fa = fit(name, across, pw - 0.2), fu = fit(name, up, ph - 0.2), fsh = fit(short, across, pw - 0.2);
    const whole = fa >= least && fa >= 0.9 * fsh;
    const [word, fs, a] = whole ? [name, fa, -T] : fu >= least && fu >= fsh ? [name, fu, -T - 90] : fsh >= least ? [short, fsh, -T] : fa >= least ? [name, fa, -T] : [null, 0, 0];
    if (word) t += `<text class="hb-room-t" x="${cx}" y="${cy}" font-size="${r2(fs)}" text-anchor="middle" dominant-baseline="central"${rot(a)}>${h(word)}</text>`;
  }
  return `<g class="hb-rooms">${s}${t}${chip ? chip.svg : ""}</g>`;
}

// ---- drawing

export function homesBoardHtml(run) {
  const L = run && run.layout;
  if (!L || !(L.floors || []).length || !L.plate || L.plate.tower) return "";
  return `<section class="card homes-board" id="homes-board" aria-labelledby="hb-h">
      <h2 id="hb-h">The homes, floor by floor</h2>
      <p class="hb-lead">${LEAD}</p>
      <div class="hb-body" id="hb-body"></div>
    </section>`;
}

// a label is sized to its block: on 4.8 m rows the names and areas ran into their neighbours (8 Dec 2026)
const fit = (text, size, room) => Math.min(size, room / Math.max(1, text.length * 0.55));
const metres = v => `${+Number(v).toFixed(2)} m`;

/* The open space between two buildings' plates, in the lot's metres: across the width they face each other over (a
   courtyard form's front and rear buildings), or along the depth they share (side by side). Null where they do not
   face each other. */
function openBetween(a, b) {
  const ox0 = Math.max(a.x, b.x), ox1 = Math.min(a.x + a.w, b.x + b.w);
  const oy0 = Math.max(a.y, b.y), oy1 = Math.min(a.y + a.d, b.y + b.d);
  if (ox1 - ox0 > 1) {
    const [f, r] = a.y <= b.y ? [a, b] : [b, a];
    if (r.y - (f.y + f.d) > 0.5) return { x: r2(ox0), y: r2(f.y + f.d), w: r2(ox1 - ox0), d: r2(r.y - f.y - f.d), along: "y" };
  }
  if (oy1 - oy0 > 1) {
    const [l, r] = a.x <= b.x ? [a, b] : [b, a];
    if (r.x - (l.x + l.w) > 0.5) return { x: r2(l.x + l.w), y: r2(oy0), w: r2(r.x - l.x - l.w), d: r2(oy1 - oy0), along: "x" };
  }
  return null;
}

/* The courtyard, open to the sky on every floor, named in the widest part the stair and the walkways leave free. */
function courtHtml(c, xs, py) {
  let label = { y: c.y, d: c.d };
  if (c.along === "y") {
    const cover = xs.map(x => x.r).filter(r => r.x < c.x + c.w && c.x < r.x + r.w).map(r => [Math.max(r.y, c.y), Math.min(r.y + r.d, c.y + c.d)]).sort((a, b) => a[0] - b[0]);
    let at = c.y, best = { y: c.y, d: 0 };
    for (const [a, b] of cover) { if (a - at > best.d) best = { y: at, d: a - at }; at = Math.max(at, b); }
    if (c.y + c.d - at > best.d) best = { y: at, d: c.y + c.d - at };
    if (best.d > 0) label = best;
  }
  // the word level on the page, sized to the courtyard as the page shows it (blockHtml)
  const T = B.turn || 0, q = Math.abs(T) === 90, pw = q ? label.d : c.w, ph = q ? c.w : label.d;
  const f = fit("Courtyard", Math.min(0.85, ph / 2.2), pw - 0.6);
  const tx = r2(c.x + c.w / 2), ty = r2(py(label.y + label.d) + label.d / 2);
  return `<g class="hb-b fixed court hb-x" aria-label="the courtyard between the buildings, ${metres(c.along === "y" ? c.d : c.w)} across, open to the sky">
      <rect x="${c.x}" y="${py(c.y + c.d)}" width="${c.w}" height="${c.d}" fill="${COURT_TONE}" vector-effect="non-scaling-stroke"/>
      ${f >= 0.36 ? `<text x="${tx}" y="${ty}" font-size="${r2(f)}" text-anchor="middle" dominant-baseline="central"${T ? ` transform="rotate(${-T} ${tx} ${ty})"` : ""}>Courtyard</text>` : ""}
    </g>`;
}

/* The one exit stair between the buildings, a walkway, a bridge: the form's, fixed on the board. The stair's two flights
   run side by side across the courtyard's depth, a line between them. */
function extraHtml(x, py) {
  const r = x.r, stair = x.kind === "stair";
  const name = stair ? "Exit stair" : x.kind === "bridge" ? "Bridge" : "Walkway";
  const id = x.id != null ? x.id : STAIR_ID;
  const sel = stair && B.sel === id;
  // the stair moves and turns (9 Dec 2026, Kai: "allow users to change and rotate location of exit stair"): a button,
  // as a block is; the walkways and a bridge follow it
  const what = x.ext
    ? (stair ? `the exit stair of the ${bnameOf(r.building)}, outside beyond the open walkway on its ${faceWord(r.building, r.face)}, its flights ${r.turned ? "running out from the face" : "running along it"}; it moves along the face${(((B.ext.faces || {})[r.building]) || []).length > 1 ? " and to the building's other face" : ""}, and turns`
      : `an open walkway along the ${bnameOf(r.building)}'s ${faceWord(r.building, r.face)}, to its exit stair`)
    : stair ? `the one exit stair, outside in the courtyard between the two buildings, ${r.d > r.w ? "its flights running across the courtyard" : "its flights running along the buildings"}; it moves along the courtyard and across it to either building's walkway, and turns`
    : x.kind === "bridge" ? "a bridge from the stair's landing to the walkway; it follows the stair" : "an open walkway along the building's courtyard face, to the stair";
  const y = py(r.y + r.d), land = Number(r.landing_m) || 1.2;
  // the flights side by side, a line between them: along the stair's longer side
  const along = r.d > r.w;
  // the words in one flight's half, level on the page
  const T = B.turn || 0, q = Math.abs(T) === 90;
  const hw = stair ? (along ? r.w / 2 : r.w) : r.w, hd = stair ? (along ? r.d : r.d / 2) : r.d;
  const pw = q ? hd : hw, ph = q ? hw : hd;
  // a flight's half holds a line of words two-thirds its depth (it held under half, and read at 4 px)
  const fs = Math.max(0.4, Math.min(0.9, pw / 3.4, ph / (stair ? 1.5 : 2.2)));
  const f = fit(name, fs, pw - 0.3);
  const tx = stair && along && r.w > 1.2 ? r2(r.x + r.w * 0.27) : r2(r.x + r.w / 2);
  const ty = stair && !along && r.d > 1.2 ? r2(y + r.d * 0.25) : r2(y + r.d / 2);
  let flight = !stair ? "" : along
    ? (r.d > 2 * land + 0.5 ? `<line class="hb-flight" x1="${r2(r.x + r.w / 2)}" x2="${r2(r.x + r.w / 2)}" y1="${r2(y + land)}" y2="${r2(y + r.d - land)}" vector-effect="non-scaling-stroke"/>` : "")
    : (r.w > 2 * land + 0.5 ? `<line class="hb-flight" x1="${r2(r.x + land)}" x2="${r2(r.x + r.w - land)}" y1="${r2(y + r.d / 2)}" y2="${r2(y + r.d / 2)}" vector-effect="non-scaling-stroke"/>` : "");
  // the treads across both flights between the landings, as a stair is drawn (10 Dec 2026): one a going, or fewer, at
  // most eight a flight, so a small plan reads them as a stair and not as a grey patch
  if (flight) {
    const run = (along ? r.d : r.w) - 2 * land, n = Math.min(8, Math.floor(run / 0.28));
    for (let k = 1; k < n; k++) {
      const t = r2(land + k * run / n);
      flight += along ? `<line class="hb-tread" x1="${r2(r.x)}" x2="${r2(r.x + r.w)}" y1="${r2(y + t)}" y2="${r2(y + t)}" vector-effect="non-scaling-stroke"/>`
        : `<line class="hb-tread" x1="${r2(r.x + t)}" x2="${r2(r.x + t)}" y1="${r2(y)}" y2="${r2(y + r.d)}" vector-effect="non-scaling-stroke"/>`;
    }
  }
  // the stair's name beside it, at a size that reads (9 Dec 2026: "the fonts and text is quite squished"), level on the
  // page, on the side along the faces with more room; in it, over the treads and haloed in the stair's grey, only where
  // there is no room beside it
  let word = f >= 0.36 ? `<text x="${tx}" y="${ty}" font-size="${r2(f)}" text-anchor="middle" dominant-baseline="central"${stair ? ` stroke="${BLOCK_TONE.core}" stroke-width="${r2(f * 0.35)}" stroke-linejoin="round" paint-order="stroke"` : ""}${T ? ` transform="rotate(${-T} ${tx} ${ty})"` : ""}>${name}</text>` : "";
  // (an exterior stair's along its own building's face; the courtyard stair's along the width the buildings share)
  const own = x.ext ? (bldOf(r.building) || {}).plate : null;
  if (stair && (own || B.list.length > 1)) {
    // (at the rooms' size, not over it: 0.8 m stood larger than the homes' own words)
    const ps = own ? [own] : B.list.map(s => s.plate), lf = 0.62, tw = name.length * 0.55 * lf;
    const cx0 = Math.max(...ps.map(p => p.x)), cx1 = Math.min(...ps.map(p => p.x + p.w));
    const roomR = cx1 - (r.x + r.w), roomL = r.x - cx0, need = q ? lf * 1.4 : tw + 0.6, off = q ? lf * 0.9 : tw / 2 + 0.35;
    if (Math.max(roomR, roomL) >= need) {
      const lx = r2(roomR >= roomL ? r.x + r.w + off : r.x - off), ly = r2(y + r.d / 2);
      word = `<text x="${lx}" y="${ly}" font-size="${lf}" text-anchor="middle" dominant-baseline="central"${T ? ` transform="rotate(${-T} ${lx} ${ly})"` : ""}>${name}</text>`;
    }
  }
  return `<g class="hb-b${stair ? " hb-xstair" : " fixed"} hb-x${sel ? " sel" : ""}"${stair ? ` data-id="${id}" tabindex="0" role="button" aria-pressed="${sel}"` : ""} aria-label="${h(what)}">
      <rect x="${r2(r.x)}" y="${y}" width="${r2(r.w)}" height="${r2(r.d)}" fill="${stair ? BLOCK_TONE.core : BLOCK_TONE.corridor}" vector-effect="non-scaling-stroke"/>
      ${flight}
      ${word}
    </g>`;
}

/* The canvas: every building at its place on the lot, on the floor on show (a form of several buildings, 9 Dec 2026,
   Kai: "Show both buildings along with the common courtyard and exit stairs between building for single exit stair
   configurations"; the board had drawn one building at a time, picked from a switch), the courtyard between two of
   them, and the one exit stair in it with its walkways and any bridge where the form has one (layout `between`,
   stair_between.courtyard_plan), on the floors they serve. A block of any building moves; a building that stops lower
   is drawn as its roof, dashed. Kai's drawing conventions (8 Dec 2026): thin dimension lines to the right and the
   bottom, the north arrow at the bottom right where the site's frame gives north. `keys` gathers the key's tones. */
function canvasHtml(keys = null) {
  keep();
  const lv = B.level;
  const parts = B.list.map((s, i) => { const fl = s.floors.find(f => f.level === lv) || null; return { i, s, fl, bad: fl ? problems(fl, s.plate) : new Map() }; });
  const Ps = parts.map(p => p.s.plate);
  // the exterior stairs and walkways stand outside the plates: the drawing holds them too
  const exR = B.ext ? [...B.ext.stairs, ...B.ext.walks] : [];
  const minX = Math.min(...Ps.map(p => p.x), ...exR.map(r => r.x)), maxX = Math.max(...Ps.map(p => p.x + p.w), ...exR.map(r => r.x + r.w));
  const minY = Math.min(...Ps.map(p => p.y), ...exR.map(r => r.y)), maxY = Math.max(...Ps.map(p => p.y + p.d), ...exR.map(r => r.y + r.d));
  // the whole lot with what is round it, where the run gives the lot (9 Dec 2026, Kai: "it should not need a click to
  // look at the whole site. Also show some context with neighbours, street, property line"); else the plates alone
  const lot = B.site && B.site.lot, bb = lot ? (lot.bbox || [0, 0, Number(lot.frontage_m) || 0, Number(lot.depth_m) || 0]) : null;
  let x0, W, H, py, yb, fd = 0.6, frame = null;
  // turned to project north, each string of dimensions goes on the side of the lot that ends up at the page's right or
  // bottom (Kai's conventions): a half turn puts the depths on the lot's left and the widths along its rear, a quarter
  // turn swaps them
  const T = B.turn || 0, vRight = T === 0 || T === 90, hBottom = T === 0 || T === -90;
  // two strings, as a drawing has them (9 Dec 2026, Kai: "afix spacing of dimension lines"): the parts (the yards, the
  // buildings, the courtyard between them) nearest the lot, the whole further out, a set step apart; the margins hold
  // both, and the street's, the lane's and the neighbours' names stand clear of them
  const off = bb ? 1.2 : 1.0, band = f => off + f * 4.6;
  if (bb) {
    const lx0 = Math.min(bb[0], minX), lx1 = Math.max(bb[2], maxX), ly0 = Math.min(bb[1], minY), ly1 = Math.max(bb[3], maxY);
    let rear = laneBehind(B.site.site) ? 7 : 4, front = 7.5;
    fd = r2(Math.max(0.6, Math.min(1.0, r2(ly1 + rear - (ly0 - front)) / 55)));
    // the street's name past the strings where they run along the front; the strings in the lane where they run along
    // the rear, the lane's name then beside them
    if (hBottom) front = Math.max(front, r2(band(fd) + fd * 2.2));
    else rear = Math.max(rear, r2(band(fd) + 0.8));
    H = r2(ly1 + rear - (ly0 - front));
    // a tall drawing is held by the screen's height, so the sides show the neighbours for nothing; a wide one keeps
    // them narrow; never narrower than the strings
    const side = Math.max(4.5, r2(band(fd) + 0.8), Math.min(14, (H * 0.95 - (lx1 - lx0)) / 2));
    x0 = r2(lx0 - side); W = r2(lx1 + side - x0);
    py = y => r2(ly1 + rear - y);
    yb = py(ly0);
    frame = { lx0, lx1, ly0, ly1, side, rear, front, dims: { front: hBottom, right: vRight, band: r2(band(fd)) } };
  } else {
    // turned, the dimensions may fall on any side of the plates: room for them all round
    const DB = r2(band(fd) + 0.6);
    // the street's line and name past the strings (canvasHtml's foot)
    const ML = B.turn ? DB : B.many ? 1.8 : 0.8, MT = B.turn ? DB + 1 : 1.0, MR = DB, MB = DB + 2.2;
    x0 = r2(minX - ML); W = r2(maxX - minX + ML + MR);
    py = y => r2(MT + maxY - y);            // the lot's y runs up the page, away from the street
    yb = py(minY); H = r2(yb + MB);
  }
  const court = B.many && Ps.length >= 2 ? openBetween(Ps[0], Ps[1]) : null;
  const xs = [], bw = B.between;
  if (bw) {
    for (const w of bw.walks || []) if ((w.levels || []).includes(lv)) xs.push({ r: w, kind: "walk" });
    for (const b of bw.bridges || []) if ((b.levels || []).includes(lv)) xs.push({ r: b, kind: "bridge" });
    const st = bw.stair, ls = (st && st.levels) || [0, 0];
    if (st && lv >= ls[0] && lv <= ls[ls.length - 1]) xs.push({ r: st, kind: "stair" });
  }
  if (B.ext) {
    for (const w of B.ext.walks) if ((w.levels || []).includes(lv)) xs.push({ r: w, kind: "walk", ext: true });
    B.ext.stairs.forEach((st, i) => { const ls = st.levels || [0, 0]; if (lv >= ls[0] && lv <= ls[ls.length - 1]) xs.push({ r: st, kind: "stair", id: extIdOf(i), ext: true }); });
  }
  let s = frame ? siteHtml(frame, x0, W, H, py, fd) : "";
  s += court ? courtHtml(court, xs, py) : "";
  s += xs.map(x => extraHtml(x, py)).join("");
  for (const p of parts) {
    const P = p.s.plate;
    if (!p.fl) {
      // a building with no floor this high: its roof
      if (p.s.floors.some(f => f.level < lv)) {
        s += `<rect class="hb-plate hb-roof" x="${r2(P.x)}" y="${py(P.y + P.d)}" width="${r2(P.w)}" height="${r2(P.d)}" vector-effect="non-scaling-stroke"/>`;
        const t = `Roof of the ${String(p.s.name || "building").toLowerCase()}`, f = fit(t, 0.8, P.w - 0.6);
        if (f >= 0.36) s += `<text class="hb-roof-t" x="${r2(P.x + P.w / 2)}" y="${r2(py(P.y + P.d / 2))}" font-size="${r2(f)}" text-anchor="middle" dominant-baseline="central">${h(t)}</text>`;
      }
      continue;
    }
    s += `<rect class="hb-plate" x="${r2(P.x)}" y="${py(P.y + P.d)}" width="${r2(P.w)}" height="${r2(P.d)}" vector-effect="non-scaling-stroke"/>`;
    s += p.fl.zones.slice().sort((a, b) => isFixed(b) - isFixed(a)).map(z => blockHtml(z, p.bad, py, p.s.floors, P)).join("");
  }
  // the buildings' names, beside each, the one in hand in ink, on the side away from the depths' strings
  // (with the lot drawn, outside its line, clear of the property line in a narrow side yard)
  if (B.many) s += parts.map(p => { const P = p.s.plate, cx = vRight ? r2((frame ? Math.min(frame.lx0, minX) : minX) - 0.8) : r2((frame ? Math.max(frame.lx1, maxX) : maxX) + 0.8), cy = r2(py(P.y + P.d / 2)), t = p.s.name || `Building ${p.i + 1}`;
    return `<text class="hb-bname${p.i === B.bi ? " on" : ""}" x="${cx}" y="${cy}" font-size="${r2(fit(t, 0.72, P.d - 0.4))}" text-anchor="middle" dominant-baseline="central" transform="rotate(-90 ${cx} ${cy})">${h(t)}</text>`; }).join("");
  // the dimensions, thin: the depths up the right, the widths along the bottom; with the lot drawn, each string runs
  // from lot line to lot line, so the yards are measured too. The parts' string `off` from the lot, the whole's a step
  // further; each figure beside its own line, outward, the same distance off it on every string; a part too short for
  // its figure has it stepped half-way to the next string, so two short parts side by side do not read as one
  const edges = vs => vs.sort((a, b) => a - b).filter((v, i, a) => i === 0 || v - a[i - 1] > 0.05);
  // the figures a step smaller than the street's and the strings' spacing (10 Dec 2026: at 1 m they stood larger than the
  // rooms' names and the homes' notes)
  const sv = vRight ? 1 : -1, sh = hBottom ? 1 : -1, step = r2(fd * 3.2), gap = r2(fd * 0.9), ft = r2(fd * 0.8);
  const dx = r2(vRight ? (frame ? frame.lx1 : maxX) + off : (frame ? frame.lx0 : minX) - off);
  const dy = r2(hBottom ? yb + off : py(frame ? frame.ly1 : maxY) - off);
  const tick = (x, y) => `<line class="hb-dim" x1="${r2(x - 0.22)}" y1="${r2(y + 0.22)}" x2="${r2(x + 0.22)}" y2="${r2(y - 0.22)}" vector-effect="non-scaling-stroke"/>`;
  const wordW = len => metres(len).length * 0.55 * ft;
  const ys = edges([...Ps.flatMap(p => [r2(p.y), r2(p.y + p.d)]), ...(bb ? [r2(bb[1]), r2(bb[3])] : [])]);
  const vText = (x, y, len) => `<text class="hb-dim-t" x="${x}" y="${y}" font-size="${ft}" text-anchor="middle" dominant-baseline="central" transform="rotate(-90 ${x} ${y})">${metres(len)}</text>`;
  const hText = (x, y, len) => `<text class="hb-dim-t" x="${x}" y="${y}" font-size="${ft}" text-anchor="middle" dominant-baseline="central">${metres(len)}</text>`;
  let d = `<line class="hb-dim" x1="${dx}" x2="${dx}" y1="${py(ys[ys.length - 1])}" y2="${py(ys[0])}" vector-effect="non-scaling-stroke"/>`;
  const vWhole = ys.length > 2, dx2 = r2(dx + sv * step);
  for (const y of ys) {
    const on = Ps.filter(p => Math.abs(p.y - y) < 0.06 || Math.abs(p.y + p.d - y) < 0.06);
    const from = vRight ? (on.length ? Math.max(...on.map(p => p.x + p.w)) : bb[2]) : (on.length ? Math.min(...on.map(p => p.x)) : bb[0]);
    // the lot's own lines run on to the whole's string
    const end = vWhole && (y === ys[0] || y === ys[ys.length - 1]) ? dx2 : dx;
    d += `<line class="hb-dim" x1="${r2(from + 0.25 * sv)}" x2="${r2(end + 0.3 * sv)}" y1="${py(y)}" y2="${py(y)}" vector-effect="non-scaling-stroke"/>${tick(dx, py(y))}`;
  }
  // a part too short for its figure has it half-way to the whole's string; at an end of the string, past the whole's
  // string, clear of the lot's line that runs on to it (10 Dec 2026: a 0.92 m rear yard's figure stood across that line
  // and its tick)
  for (let i = 1; i < ys.length; i++) {
    const len = ys[i] - ys[i - 1], cy = r2(py((ys[i] + ys[i - 1]) / 2)), end = i === 1 || i === ys.length - 1;
    const tx = r2(len >= wordW(len) + 0.4 ? dx + sv * gap : end && vWhole ? dx2 + sv * (gap + 0.1) : dx + sv * (gap + step / 2));
    if (len >= 0.3) d += vText(tx, cy, len);
  }
  if (vWhole) {
    const a = ys[0], b = ys[ys.length - 1], tx = r2(dx2 + sv * gap);
    d += `<line class="hb-dim" x1="${dx2}" x2="${dx2}" y1="${py(b)}" y2="${py(a)}" vector-effect="non-scaling-stroke"/>${tick(dx2, py(a))}${tick(dx2, py(b))}${vText(tx, r2(py((a + b) / 2)), b - a)}`;
  }
  const xe = edges([...Ps.flatMap(p => [r2(p.x), r2(p.x + p.w)]), ...(bb ? [r2(bb[0]), r2(bb[2])] : [])]);
  const hWhole = xe.length > 2, dy2 = r2(dy + sh * step);
  d += `<line class="hb-dim" x1="${xe[0]}" x2="${xe[xe.length - 1]}" y1="${dy}" y2="${dy}" vector-effect="non-scaling-stroke"/>`;
  for (const x of xe) {
    const on = Ps.filter(p => Math.abs(p.x - x) < 0.06 || Math.abs(p.x + p.w - x) < 0.06);
    const from = hBottom ? (on.length ? py(Math.min(...on.map(p => p.y))) : py(bb[1])) : (on.length ? py(Math.max(...on.map(p => p.y + p.d))) : py(bb[3]));
    const end = hWhole && (x === xe[0] || x === xe[xe.length - 1]) ? dy2 : dy;
    d += `<line class="hb-dim" x1="${x}" x2="${x}" y1="${r2(from + 0.25 * sh)}" y2="${r2(end + 0.3 * sh)}" vector-effect="non-scaling-stroke"/>${tick(x, dy)}`;
  }
  // a part too short for its figure at an end of the string (a side yard, as a rule) has it past that end, beside the
  // string, clear of the lot's lines (9 Dec 2026: "1.22 m" stood across the lot line and the whole's string)
  // (a board turned so its words are turned back, figures/common.js upright, runs a word the other way from its anchor)
  const tt = (((T % 360) + 540) % 360) - 180, flipped = !(tt <= 90 && tt > -90);
  for (let i = 1; i < xe.length; i++) {
    const len = xe[i] - xe[i - 1];
    if (len < 0.3) continue;
    if (len >= wordW(len) + 0.4) { d += hText(r2((xe[i] + xe[i - 1]) / 2), r2(dy + sh * gap), len); continue; }
    const first = i === 1, last = i === xe.length - 1, ty = r2(dy + sh * gap);
    const anchor = first !== flipped ? "end" : "start";
    if (first || last) d += `<text class="hb-dim-t" x="${r2(first ? xe[0] - 0.3 : xe[xe.length - 1] + 0.3)}" y="${ty}" font-size="${ft}" text-anchor="${anchor}" dominant-baseline="central">${metres(len)}</text>`;
    else d += hText(r2((xe[i] + xe[i - 1]) / 2), r2(dy + sh * (gap + step / 2)), len);
  }
  if (hWhole) {
    const a = xe[0], b = xe[xe.length - 1];
    d += `<line class="hb-dim" x1="${a}" x2="${b}" y1="${dy2}" y2="${dy2}" vector-effect="non-scaling-stroke"/>${tick(a, dy2)}${tick(b, dy2)}${hText(r2((a + b) / 2), r2(dy2 + sh * gap), b - a)}`;
  }
  s += `<g class="hb-dims" aria-hidden="true">${d}</g>`;
  // the north arrow at the bottom right (Kai's conventions): in the lot's frame unturned; turned, at the page's own
  // bottom right, level, pointing to true north (what the quarter turn leaves)
  let arrow = "";
  if (frame) {
    // the street named in it
    const st = B.site.ctx, name = (st.osm && st.osm.frontStreet) || (st.street && st.street.name !== "street" ? st.street.name : "") || "The street";
    // past the strings where they run along the front
    s += `<text class="hb-street-t" x="${r2((frame.lx0 + frame.lx1) / 2)}" y="${r2(yb + (frame.dims.front ? frame.dims.band + fd * 1.2 : frame.front * 0.66))}" font-size="${r2(fd * 1.35)}" text-anchor="middle" dominant-baseline="central">${h(name)}</text>`;
    if (B.bearing != null && !T) arrow = northArrow(frame.lx1 + Math.min(frame.side, 6) * 0.55, yb + frame.front * 0.62, B.bearing, fd * 0.95);
  } else {
    // the street past the strings of dimensions along the front
    const MR = r2(band(fd) + 0.6), sy = r2(yb + band(fd) + 0.5);
    s += `<line class="hb-street" x1="${x0}" x2="${r2(maxX + 0.6)}" y1="${sy}" y2="${sy}" vector-effect="non-scaling-stroke"/>
      <text class="hb-street-t" x="${r2((minX + maxX) / 2)}" y="${r2(sy + 0.9)}" font-size="0.9" text-anchor="middle" dominant-baseline="central">The street</text>`;
    if (B.bearing != null && !T) arrow = northArrow(maxX + MR - 1.55, r2(sy + 0.4), B.bearing, 0.8);
  }
  if (keys) {
    if (court) keys.set("Courtyard", COURT_TONE);
    for (const x of xs) keys.set(x.kind === "stair" ? "Exit stair, outside" : x.kind === "bridge" ? "Bridge" : "Walkway", x.kind === "stair" ? BLOCK_TONE.core : BLOCK_TONE.corridor);
  }
  const names = B.list.map(b => String(b.name || "the building").toLowerCase());
  const round = frame ? ", inside the lot line with the neighbours and the street round it" : "";
  const street = { 0: "the street at the bottom", 180: "north up, the street at the top", 90: "north up, the street on the left", [-90]: "north up, the street on the right" }[T];
  const what = B.many
    ? `${floorWord({ level: lv })} floor of the ${names.join(" and the ")}, at their places on the lot${court ? ", the courtyard between them" : ""}${xs.some(x => x.kind === "stair") ? ", the exit stair in it" : ""}${round}, ${street}`
    : `${floorWord({ level: lv })} floor of the building, ${fmtNum(Ps[0].w)} by ${fmtNum(Ps[0].d)} metres${round}, ${street}`;
  const open = `<svg class="hb-svg${frame ? " has-site" : ""}" id="hb-svg"`, rest = `preserveAspectRatio="xMidYMid meet" role="group" aria-label="${h(what)}">`;
  if (!T) return `${open} viewBox="${x0} 0 ${W} ${H}" ${rest}${s}${arrow}</svg>`;
  // turned: the drawing in its own frame (`hb-turn-in`, where the pointer is read), in the group that turns it, every
  // label kept readable; the arrow level, at the page's bottom right
  const TF = turnFrame(W, H, T), fs = Math.max(0.8, fd * 0.95);
  const north = B.bearing != null ? northArrow(TF.W - fs * 3.2, TF.H - fs * 3.2, B.bearing - T, fs) : "";
  return `${open} viewBox="0 0 ${r2(TF.W)} ${r2(TF.H)}" ${rest}${TF.open}${upright(`<g class="hb-turn-in" transform="translate(${r2(-x0)} 0)">${s}</g>`, T)}</g>${north}</svg>`;
}

/* Whether a lane runs behind the lot: the architect's lot edges, else the lookup's (checks.lane_behind_of's twin). */
function laneBehind(site) {
  const e = (site && site.lot_edges) || {};
  if (e.rear) return e.rear === "lane";
  return !!(site && site.context && site.context.lane_behind);
}

/* The lot and what is round it, under the plates (9 Dec 2026, Kai: "show the front and rear building together … Also
   show some context with neighbours, street, property line etc."): the streets, the lane and the neighbouring buildings
   in half tone from the context FIG 01 draws (figures/common.js siteContext), the property line long dash and two dots,
   the lot lines of an assembly in a long dash, and a house that stays where it stands, named. Clipped to the frame. */
function siteHtml(fr, x0, W, H, py, fd) {
  const { ctx, lot, site } = B.site;
  const P = ring => ring.map(([x, y]) => `${r2(x)},${py(y)}`).join(" ");
  const ns = `vector-effect="non-scaling-stroke"`;
  let g = ctx.osm ? `<rect x="${x0}" y="0" width="${W}" height="${H}" fill="${HALF.parcel}"/>` : "";
  for (const q of ctx.ground) g += `<polygon points="${P(q.ring)}" fill="${q.fill}" stroke="${q.seam ? q.fill : HALF.line}" stroke-width="0.6"${q.dash ? ` stroke-dasharray="3 2"` : ""} ${ns}/>`;
  for (const b of ctx.buildings) if ((b.polygon || []).length > 2) g += `<polygon points="${P(b.polygon)}" fill="${HALF.building}" stroke="${HALF.line}" stroke-width="0.6" ${ns}/>`;
  const trees = ctx.streetTrees.concat(ctx.osmTrees, ctx.schematic ? [] : ctx.trees);
  for (const t of trees) g += `<circle cx="${r2(t.x)}" cy="${py(t.y)}" r="${r2(Math.max(0.6, t.crown))}" fill="${HALF.tree}" fill-opacity="0.3" stroke="${HALF.treeLine}" stroke-width="0.6" ${ns}/>`;
  const ring = lot.polygon && lot.polygon.length > 2 ? lot.polygon : [[0, 0], [lot.frontage_m, 0], [lot.frontage_m, lot.depth_m], [0, lot.depth_m]];
  g += `<polygon class="hb-lot" points="${P(ring)}" stroke-dasharray="12 3 2 3 2 3" ${ns}/>`;
  for (const l of lot.lots || []) if ((l.ring || []).length > 2) g += `<polygon class="hb-lotline" points="${P(l.ring)}" stroke-dasharray="9 5" ${ns}/>`;
  // the houses that stay (massing.kept_on_lot: each with `as` and its `lot` on an assembly)
  const kept = lot.existing || [];
  const isCommon = ex => (ex.as ? ex.as === "common_house" : lot.existing_as === "common_house");
  for (const ex of kept) {
    if (!(ex.ring || []).length) continue;
    g += `<polygon class="hb-kept" points="${P(ex.ring)}" stroke-dasharray="3 2" ${ns}/>`;
    const c = ex.ring.reduce((a, p) => [a[0] + p[0] / ex.ring.length, a[1] + p[1] / ex.ring.length], [0, 0]);
    const t = isCommon(ex) ? "Common house" : "Kept house", xs = ex.ring.map(p => p[0]), f = fit(t, fd, Math.max(...xs) - Math.min(...xs) - 0.4);
    if (f >= 0.36) g += `<text class="hb-kept-t" x="${r2(c[0])}" y="${py(c[1])}" font-size="${r2(f)}" text-anchor="middle" dominant-baseline="central">${t}</text>`;
  }
  // the names: the lane behind, the neighbours either side where there is room, other streets the context names
  const front = (ctx.osm && ctx.osm.frontStreet) || (ctx.street && ctx.street.name);
  const label = (t, x, y, a = 0, cls = "hb-ctx-t") => `<text class="${cls}" x="${r2(x)}" y="${r2(y)}" font-size="${fd}" text-anchor="middle" dominant-baseline="central"${a ? ` transform="rotate(${a} ${r2(x)} ${r2(y)})"` : ""}>${h(t)}</text>`;
  // the lane's name in the lane; where the strings of dimensions run along it, beside the lot, away from the depths'
  // string (9 Dec 2026: "14.7 m" sat on "Lane")
  const dm = fr.dims || { front: true, right: true, band: 0 };
  if (laneBehind(site)) g += dm.front ? label("Lane", (fr.lx0 + fr.lx1) / 2, py(fr.ly1 + fr.rear * 0.5))
    : label("Lane", dm.right ? fr.lx0 - fr.side * 0.62 : fr.lx1 + fr.side * 0.62, py(fr.ly1 + Math.min(fr.rear * 0.5, 3.6)));
  const streetOn = k => (site && site.lot_edges && site.lot_edges[k] === "street") || ctx.cross.some(c => c.side === k);
  // a neighbour's name past the depths' strings on their side
  const out = k => (dm.right === (k === "right") ? Math.max(fr.side * 0.6, dm.band + fd * 1.1) : fr.side * 0.55);
  if (fr.side >= 7) {
    if (!streetOn("left") && out("left") + fd * 0.6 < fr.side) g += label("Neighbour", fr.lx0 - out("left"), py((fr.ly0 + fr.ly1) / 2), -90);
    if (!streetOn("right") && out("right") + fd * 0.6 < fr.side) g += label("Neighbour", fr.lx1 + out("right"), py((fr.ly0 + fr.ly1) / 2), 90);
  }
  for (const l of ctx.labels || []) {
    if (!l.text || l.text === front || ["lane", "neighbour", "street"].includes(l.text)) continue;
    const x = l.at[0], y = py(l.at[1]);
    if (x < x0 + 1.5 || x > x0 + W - 1.5 || y < 1 || y > H - 1) continue;
    g += label(l.text, x, y, l.angle ? -l.angle : 0);
  }
  return `<defs><clipPath id="hb-clip"><rect x="${x0}" y="0" width="${W}" height="${H}"/></clipPath></defs>
    <g class="hb-site" clip-path="url(#hb-clip)" pointer-events="none" aria-hidden="true">${g}</g>`;
}

/* One block at its place; `floors` are its building's (a home over several floors reads its whole area). */
function blockHtml(z, bad, py, floors, P = B.plate) {
    const fixed = isFixed(z), on = B.sel === z._id, prob = bad.get(z._id);
    // a home's or a shared room's rooms in place of its words, where they are shown (roomsHtml)
    const rooms = roomsOn && (isUnit(z) || isShared(z)) && !fixed ? roomsHtml(z, P, py, floors) : "";
    // the block as the page shows it, its words turned back to read level (9 Dec 2026, Kai: "the fonts and text is quite
    // squished in some of the drawings": on a board turned to north the area read above the name, and on a quarter turn
    // the words ran up the block, sized to its other side); `T` the board's turn, `pw` × `ph` the block on the page
    const T = B.turn || 0, q = Math.abs(T) === 90, pw = q ? z.d : z.w, ph = q ? z.w : z.d;
    const fs = Math.max(0.42, Math.min(1.05, pw / 3.4, ph / 2.6));
    const cx = r2(z.x + z.w / 2), cy = r2(py(z.y + z.d) + z.d / 2);
    const level = T ? ` transform="rotate(${-T} ${cx} ${cy})"` : "";
    const span = spanOf(z), many = span > 1;
    // a home over several floors: its whole area, which is what the memo and the households read
    const area = isUnit(z) && many ? homeM2(z, floors) : Math.round(z.w * z.d);
    const words = `${nameOf(z)}${z.accessible ? ", accessible" : ""}`;
    const room = pw - 0.4;
    const name = fit(words, fs, room) >= 0.5 ? words : nameOf(z).split(/[ ,]/)[0];
    const nfs = fit(name, fs, room);
    const m2w = `${area} m²${many ? ` · ${span} floors` : ""}`;
    const m2t = fit(m2w, fs * 0.8, room) >= 0.42 ? m2w : `${area} m²`;
    const mfs = fit(m2t, fs * 0.8, room);
    // a word smaller than this is not read but guessed at: left off, the block's name and area are in its label
    const MIN_FS = 0.4;
    const label = fixed ? `${longOf(z)}, fixed`
      : isOut(z) ? `${longOf(z)}; it moves along the courtyard with the up and down arrows`
      : `${homeWord(z) ? `${homeWord(z)}, ` : ""}${longOf(z)}${z.accessible ? ", accessible" : ""}, ${area} square metres${many ? `, over ${span} floors` : ""}${prob === "over" ? ", over another block" : prob === "out" ? ", past the building's edge" : ""}`;
    // the rooms off: the home in its colour, its chip at its top left and its kind and area in the middle, below the chip
    const home = !rooms && isUnit(z) && z.no;
    // (the chip a size up: with no rooms it is the block's one mark beside its middle words)
    const chip = home ? chipHtml(z, py, [], T, 0.8) : null;
    // (the words' middle moved down the page by half the chip's depth where the block is deep enough; each word stands off
    // that middle in the drawing's y and is turned level about it, as `level` turns them about the block's middle)
    const down = chip && ph - chip.band >= fs * 2.2 ? chip.band / 2 : 0, [ddx, ddy] = DOWN[T] || DOWN[0];
    const mx = r2(cx + down * ddx), my = r2(cy + down * ddy), lv = T ? ` transform="rotate(${-T} ${mx} ${my})"` : "";
    const fill = home ? homeWash(z.no, BLOCK_WASH) : isUnit(z) && z.no ? homeWash(z.no, FRAME_WASH) : toneOf(z);
    return `<g class="hb-b${fixed ? " fixed" : ""}${isOut(z) ? " out" : ""}${isCourt(z) ? " court" : ""}${rooms ? " rooms" : ""}${on ? " sel" : ""}${prob ? " prob" : ""}" data-id="${z._id}"${fixed ? "" : ` tabindex="0" role="button" aria-pressed="${on}"`} aria-label="${h(label)}">
        <rect x="${r2(z.x)}" y="${py(z.y + z.d)}" width="${r2(z.w)}" height="${r2(z.d)}" fill="${fill}" vector-effect="non-scaling-stroke"/>
        ${rooms || `${nfs >= MIN_FS && (!fixed || nfs >= 0.42) ? `<text x="${mx}" y="${r2(my - (fixed || (isOut(z) && !liftsOf(z)) || fs < 0.5 || mfs < MIN_FS ? 0 : fs * 0.55))}" font-size="${r2(nfs)}" text-anchor="middle" dominant-baseline="central"${lv}>${h(name)}</text>` : ""}
        ${!fixed && !isOut(z) && fs >= 0.5 && mfs >= MIN_FS ? `<text class="hb-m2" x="${mx}" y="${r2(my + fs * 0.65)}" font-size="${r2(mfs)}" text-anchor="middle" dominant-baseline="central"${lv}>${m2t}</text>` : ""}
        ${isOut(z) && liftsOf(z) && fs >= 0.5 ? `<text class="hb-m2" x="${cx}" y="${r2(cy + fs * 0.65)}" font-size="${r2(fs * 0.8)}" text-anchor="middle" dominant-baseline="central"${level}>${liftsOf(z) > 1 ? `${liftsOf(z)} lifts` : "and lift"}</text>` : ""}${chip ? chip.svg : ""}`}
      </g>`;
}

function badWords(fl, bad) {
  const over = [...bad.values()].filter(v => v === "over").length, out = [...bad.values()].filter(v => v === "out").length;
  const w = [];
  if (over) w.push(`${over} blocks sit over each other: move one of each pair`);
  if (out) w.push(`${out === 1 ? "a block runs" : `${out} blocks run`} past the building's edge`);
  return w;
}

function render(focusId = null) {
  const body = $("#hb-body");
  if (!body) return;
  const fl = here();
  if (!fl) { body.innerHTML = `<p class="quiet">This memo's plans have no floors to show.</p>`; return; }
  keep();
  // every building's floors on the level on show (one building: its own), with what is wrong on each
  const at = lv => B.list.map(s => [s, s.floors.find(f => f.level === lv) || null]).filter(([, f]) => f);
  const levels = [...new Set(B.list.flatMap(s => s.floors.map(f => f.level)))].sort((a, b) => a - b);
  const badAt = lv => at(lv).reduce((m, [s, f]) => new Map([...m, ...problems(f, s.plate)]), new Map());
  const bad = badAt(B.level);
  const elsewhere = levels.filter(lv => lv !== B.level && badAt(lv).size).map(lv => floorWord({ level: lv }).toLowerCase());
  const sel = B.sel != null ? zoneById(B.sel) : null;
  const placed = homesOnFloors();
  const trays = B.list.flatMap((s, i) => s.tray.map(t => ({ t, i, s })));
  const trayHomes = trays.filter(x => UNITS.includes(x.t.block)).length;
  const floors = `<div class="seg hb-floors" role="group" aria-label="Which floor">${levels.map(lv => {
    const p = badAt(lv).size, n = at(lv).reduce((t, [, f]) => t + homesOn(f), 0);
    return `<button type="button" class="segbtn" data-hb-floor="${lv}" aria-pressed="${lv === B.level}">${floorWord({ level: lv })} <span class="cont">· ${n}</span>${p ? `<span class="hb-dot" aria-label="something to fix"></span>` : ""}</button>`;
  }).join("")}</div>`;
  const inB = B.many && B.name ? ` in the ${h(B.name.toLowerCase())},` : "";
  const tools = B.sel === STAIR_ID && B.between
    ? `<p class="hb-sel"><b>Exit stair</b> <span class="cont">· outside, ${stairWords()}. Drag it along the courtyard or across it to the other building's walkway, or use the arrow keys; it stands on every floor.</span></p>
       <button type="button" class="btn btn-small" id="hb-turn">Turn it</button>`
    : extIndex(B.sel) >= 0 && B.ext && B.ext.stairs[extIndex(B.sel)]
    ? `<p class="hb-sel"><b>Exit stair</b> <span class="cont">· outside, ${extWords(extIndex(B.sel))}. Drag it along the face${((B.ext.faces || {})[B.ext.stairs[extIndex(B.sel)].building] || []).length > 1 ? " or to the building's other face" : ""}, or use the arrow keys; it stands on every floor.</span></p>
       <button type="button" class="btn btn-small" id="hb-turn">Turn it</button>`
    : sel && sel.fl === fl && isOut(sel.z)
    ? `<p class="hb-sel"><b>${h(nameOf(sel.z))}</b> <span class="cont">· outside, ${fmtNum(r2(sel.z.w))} × ${fmtNum(r2(sel.z.d))} m. Drag it along the courtyard, or use the up and down arrows: it moves on every floor.</span></p>`
    : sel && sel.fl === fl
    ? `<p class="hb-sel"><b>${homeWord(sel.z) ? `${homeWord(sel.z)} · ` : ""}${h(nameOf(sel.z))}</b> <span class="cont">·${inB} ${isUnit(sel.z) && spanOf(sel.z) > 1 ? `${homeM2(sel.z)} m² over ${spanOf(sel.z)} floors, ${Math.round(sel.z.w * sel.z.d)} m² on this one` : `${Math.round(sel.z.w * sel.z.d)} m²`}, ${fmtNum(r2(sel.z.w))} × ${fmtNum(r2(sel.z.d))} m</span></p>
       <button type="button" class="btn btn-small" id="hb-turn">Turn it</button><button type="button" class="btn btn-small" id="hb-aside">Put it aside</button>`
    : `<p class="hb-sel quiet">Pick a block to move it, turn it, or put it aside.</p>`;
  // the stair: inside with the hall, or outside between two buildings (the cohousing group's choice; not for homes
  // that each have their own door at grade)
  const why = B.out ? null : outWhy();
  // several buildings: the form at 03 says how the upper homes are reached ("Upper homes reached by"), not the board
  const stair = archCoop() && !B.ground && !B.many
    ? `<div class="hb-stair" role="group" aria-labelledby="hb-stair-h"><span class="hb-stair-h" id="hb-stair-h">The stair</span>
        <div class="seg"><button type="button" class="segbtn" data-hb-stair="inside" aria-pressed="${!B.out}">Inside, with the hall</button><button type="button" class="segbtn" data-hb-stair="between" aria-pressed="${!!B.out}"${why ? ` aria-disabled="true" title="${h(why)}"` : ""}>Outside, between two buildings</button></div>
        <p class="hb-out">${B.out
          ? "As at Capitol Hill Urban Cohousing in Seattle: two buildings either side of an open courtyard, one stair in it, and an open walkway along each building to its homes. Drag the stair along the courtyard. In Vancouver one stair outside like this is allowed up to six storeys (Council approved it in December 2025); a code consultant confirms its conditions."
          : why ? h(why) : "Or one stair outside, in a courtyard between two buildings, as at Capitol Hill Urban Cohousing in Seattle."}</p></div>`
    : "";
  // what is not on a floor yet, of every building; a block goes back into its own building
  const tray = trays.length
    ? `<div class="hb-tray" aria-labelledby="hb-tray-h"><h3 id="hb-tray-h">Not on a floor yet <span class="cont">· ${trays.length}</span></h3>
        <ul>${trays.map(({ t, s }) => { const where = B.many && s.name ? ` of the ${s.name.toLowerCase()}` : "";
          return `<li><button type="button" class="btn btn-small hb-place" data-hb-place="${t._id}" title="Place it on ${h(onFloor({ level: B.level }))}${h(where)}, where there is room"><i style="background:${isUnit(t) && t.no ? homeColour(t.no) : BLOCK_TONE[t.block] || BLOCK_TONE.other}"></i>${homeWord(t) ? `${homeWord(t)} · ` : ""}${h(nameOf(t))} · ${Math.round(t.w * t.d)} m²<span class="cont">${B.many && s.name ? ` · ${h(s.name.replace(/ building$/i, "").toLowerCase())}` : ""} · place it here</span></button></li>`; }).join("")}</ul></div>`
    : "";
  // the key: this floor's homes, each in its colour, then the rest it shows
  const kinds = new Map(homeKeys(at(B.level)));
  const canvas = canvasHtml(kinds);
  for (const [, f] of at(B.level)) for (const z of f.zones) { const k = keyOf(z); if (k && !kinds.has(k)) kinds.set(k, toneOf(z)); }
  const homesHere = at(B.level).some(([, f]) => f.zones.some(isUnit));
  if (roomsOn && anyHomeStair(B.level)) for (const [w, t] of STAIR_KEY) kinds.set(w, t);
  const roomsBtn = homesHere || roomsOn ? `<button type="button" class="btn btn-small hb-rooms-btn" id="hb-rooms" aria-pressed="${roomsOn}" title="${roomsOn ? "Draw each home and shared room as one block with its name and area" : "Draw the rooms in each home (living, kitchen, bedrooms, bath) and in each shared room"}">${roomsOn ? "Rooms shown" : "Show rooms"}</button>` : "";
  const key = `<ul class="hb-key">${[...kinds].map(([k, tone]) => `<li><i style="background:${tone}"></i>${h(k)}</li>`).join("")}</ul>`;
  const wrong = badWords(fl, bad);
  const anyBad = B.list.some(s => s.floors.some(f => problems(f, s.plate).size));
  const dirty = B.list.some(s => s.dirty) || !!B.stairDirty;
  const off = B.out ? offRoute(fl) : 0;
  // several buildings: each one's homes on its floors, after the whole count
  const each = B.many ? ` (${B.list.map(s => `${String(s.name || "a building").toLowerCase()} ${homesIn(s.floors)} of ${s.own}`).join(", ")})` : "";
  const say = [
    `<b>${placed} of ${B.total} homes</b> on the floors${h(each)}${trayHomes ? `; ${trayHomes} not yet` : ""}.`,
    wrong.length ? `On this floor, ${wrong.join("; ")}.` : "",
    off ? `${off === 1 ? "A home" : `${off} homes`} on this floor ${off === 1 ? "does" : "do"} not reach a walkway or a hall to the stair.` : "",
    elsewhere.length ? `Something to fix on the ${elsewhere.join(", ")} floor${elsewhere.length > 1 ? "s" : ""}.` : "",
    trayHomes ? "Homes not on a floor are not counted in the memo." : "",
  ].filter(Boolean).join(" ");
  const lead = $("#homes-board .hb-lead");
  if (lead) lead.textContent = LEAD + (B.out && !B.many
    ? " The stair stands outside, between the two buildings: drag it along the courtyard."
    : fixedWords()) + (!B.many ? ""
    : ` The ${B.list.length === 2 ? "two" : B.list.length} buildings are drawn where they stand on the lot${B.list.length === 2 ? ", the courtyard between them" : ""}; a block in either moves.`
      + (B.between ? " The one exit stair stands outside in the courtyard and the upper homes reach it along the open walkways: drag it along the courtyard or across it, or pick it and turn it." : ""))
    + (B.ext ? ` ${B.ext.stairs.length === 1 ? "The exit stair stands" : "Each exit stair stands"} outside, beyond an open walkway on the face the upper homes open onto: drag it along the face, or pick it and turn it.` : "");
  body.innerHTML = `${stair}<div class="hb-head">${floors}${roomsBtn}</div>
    <div class="hb-tools">${tools}</div>
    <div class="hb-canvas">${canvas}</div>
    ${key}
    ${tray}
    <p class="hb-say${wrong.length ? " warn-text" : ""}" role="status" aria-live="polite">${say}</p>
    <div class="form-actions hb-actions">
      <button type="button" class="btn btn-primary" id="hb-use"${!dirty || anyBad || state.running ? ` aria-disabled="true"` : ""} title="${h(anyBad ? "Move the blocks that sit over another, or past the edge, first." : !dirty ? "Move a block first." : "Write these plans into the option and run the rules again.")}">Use these plans and run the rules</button>
      <button type="button" class="btn btn-quiet" id="hb-reset"${dirty ? "" : " disabled"}>Start again from the memo's plans</button>
    </div>`;
  wire(body);
  const f = focusId != null ? $(`.hb-b[data-id="${focusId}"]`, body) : null;
  if (f) f.focus({ preventScroll: true });
}

/* The blocks only, during a drag: the rest of the board stays as it is (and the pointer's capture with it). */
function redrawCanvas() {
  const fl = here(), box = $(".hb-canvas");
  if (!fl || !box) return;
  const svg = $("#hb-svg", box);
  const fresh = document.createElement("div");
  fresh.innerHTML = canvasHtml();
  svg.innerHTML = $("svg", fresh).innerHTML;
}

// ---- changes

function moveBy(z, dx, dy) {
  const was = { x: z.x, y: z.y };
  z.x = r2(snap(z.x + dx)); z.y = r2(snap(z.y + dy));
  clampInside(z);
  const ddx = z.x - was.x, ddy = z.y - was.y;
  for (const o of linked(z)) { o.z.x = r2(o.z.x + ddx); o.z.y = r2(o.z.y + ddy); }
  if (ddx || ddy) B.dirty = true;
}

function turn(z) {
  const P = B.plate;
  if (z.d > P.w + EPS || z.w > P.d + EPS) { setStatus(`${nameOf(z)} does not fit the building turned: it is ${fmtNum(r2(z.w))} m one way and the building ${fmtNum(P.d)} m.`, "info"); return false; }
  for (const o of [{ z }, ...linked(z)]) {
    const t = o.z, cx = t.x + t.w / 2, cy = t.y + t.d / 2;
    [t.w, t.d] = [t.d, t.w];
    t.x = r2(snap(cx - t.w / 2)); t.y = r2(snap(cy - t.d / 2));
    clampInside(t);
  }
  B.dirty = true;
  return true;
}

function putAside(z) {
  const all = [{ fl: zoneById(z._id).fl, z }, ...linked(z)];
  for (const o of all) o.fl.zones = o.fl.zones.filter(x => x !== o.z);
  B.tray.push({ _id: ++B.n, block: z.block, label: z.label, name: z.name, ...(z.no ? { no: z.no } : {}), w: z.w, d: z.d, zones: all.length > 1 ? all.map(o => ({ level: o.fl.level, z: o.z })) : null, keep: all.length > 1 ? null : z });
  B.sel = null; B.dirty = true;
}

function place(t) {
  const fl = here();
  const spot = freeSpot(fl, t.w, t.d);
  if (!spot) { setStatus(`No room on ${onFloor(fl)} for ${nameOf(t)} (${Math.round(t.w * t.d)} m²): put another block aside, or try another floor.`, "info"); return null; }
  let first = null;
  if (t.zones) {
    // a home over more than one floor comes back on each of its floors, at the place found on this one
    const base = (t.zones.find(o => o.level === fl.level) || t.zones[0]).z;
    const dx = spot.x - base.x, dy = spot.y - base.y, turned = Math.abs(spot.w - base.w) > EPS;
    for (const o of t.zones) {
      const f = floorAt(o.level); if (!f) continue;
      const z = o.z;
      if (turned) [z.w, z.d] = [z.d, z.w];
      z.x = r2(z.x + dx); z.y = r2(z.y + dy); clampInside(z);
      f.zones.push(z);
      if (f === fl) first = z;
    }
  } else {
    const z = t.keep ? Object.assign(t.keep, spot) : { _id: ++B.n, block: t.block, ...(t.label ? { label: t.label } : {}), ...(t.name ? { name: t.name } : {}), ...(t.no ? { no: t.no } : {}), ...spot };
    fl.zones.push(z);
    first = z;
  }
  B.tray = B.tray.filter(x => x !== t);
  B.dirty = true;
  return first;
}

// ---- the stair outside, between two buildings (ffm/stair_between.py is the engine's twin)

function stripIn(floors) {
  for (const fl of floors) { const z = fl.zones.find(isOut); if (z) return { x: z.x, w: z.w, y: z.y, d: z.d, lifts: liftsOf(z) }; }
  return null;
}

/* Why the stair cannot go outside on these plans, or null. */
function outWhy() {
  const P = B.plate;
  if (B.many) return "The lot holds several buildings: how their upper homes are reached is chosen with the form, at 03 (\"Upper homes reached by\").";
  if (B.storeys > MAX_STOREYS) return `One stair outside serves a building of at most ${MAX_STOREYS} storeys; this one has ${B.storeys}.`;
  if (P.w < GAP_M + 2 * HOME_MIN_M) return `The building is ${fmtNum(P.w)} m wide: a ${fmtNum(GAP_M)} m courtyard would leave no room for a home either side.`;
  if (P.d < stairD(B.lifts) + END_SNAP_M) return `The building is ${fmtNum(P.d)} m deep: too shallow for the stair and a walkway beside it.`;
  return null;
}

/* Where the stair stands along the courtyard: on the building, on the half metre, at an end when it comes near one. */
function stairYAt(y, d) {
  const P = B.plate, hi = P.y + P.d - d;
  let v = Math.round(Math.min(Math.max(y, P.y), hi) * 2) / 2;
  if (v - P.y < END_SNAP_M) v = P.y; else if (hi - v < END_SNAP_M) v = hi;
  return r2(v);
}

/* One floor's courtyard: the stair at sy, a walkway along each building's face and the courtyard between them. */
function stripZones(gx, sy, lifts) {
  const P = B.plate, sd = stairD(lifts);
  const out = [{ _id: ++B.n, block: "core", x: r2(gx), y: r2(sy), w: GAP_M, d: sd, stairs: "exterior", ...(lifts ? { lift: lifts === 1 ? true : lifts } : {}) }];
  for (const [a, b] of [[P.y, sy], [sy + sd, P.y + P.d]]) {
    if (b - a <= 0.05) continue;
    const d = r2(b - a);
    out.push({ _id: ++B.n, block: "corridor", x: r2(gx), y: r2(a), w: WALKWAY_M, d, open: true },
      { _id: ++B.n, block: "void", x: r2(gx + WALKWAY_M), y: r2(a), w: r2(GAP_M - 2 * WALKWAY_M), d, name: COURTYARD },
      { _id: ++B.n, block: "corridor", x: r2(gx + GAP_M - WALKWAY_M), y: r2(a), w: WALKWAY_M, d, open: true });
  }
  return out;
}

/* A hall inside, cut where the courtyard crosses it: each building keeps its part, which leads to its walkway. */
function cutHall(z, gx) {
  const out = [];
  for (let [a, b] of [[z.x, gx], [gx + GAP_M, z.x + z.w]]) {
    a = Math.max(a, z.x); b = Math.min(b, z.x + z.w);
    if (b - a > 0.05) out.push({ ...z, _id: ++B.n, x: r2(a), w: r2(b - a) });
  }
  return out;
}

const copy = v => JSON.parse(JSON.stringify(v));

/* The stair outside: the courtyard across the middle of the building, the stairs and lifts inside gone, the halls cut,
   and what stood in the courtyard on the tray. The plans as they were are kept, for "Inside, with the hall". */
function toBetween() {
  const why = outWhy();
  if (why) { setStatus(why, "info"); return null; }
  B.inside = { floors: copy(B.floors), tray: copy(B.tray), dirty: B.dirty };
  const P = B.plate, d = stairD(B.lifts);
  const gx = r2(Math.min(Math.max(Math.round((P.x + (P.w - GAP_M) / 2) * 2) / 2, P.x), P.x + P.w - GAP_M));
  const sy = stairYAt(P.y + P.d - d, d);
  const over = z => !(z.x + z.w <= gx + EPS || gx + GAP_M <= z.x + EPS);
  for (const fl of B.floors) {
    const next = [];
    for (const z of fl.zones) {
      if (z.block === "core") continue;
      if (z.block === "corridor") { next.push(...(over(z) ? cutHall(z, gx) : [z])); continue; }
      if (z.block === "void" && !z.step && over(z)) continue;
      next.push(z);
    }
    fl.zones = next;
  }
  let aside = 0;
  for (const fl of B.floors) for (const z of fl.zones.slice()) {
    if (isFixed(z) || !over(z) || !fl.zones.includes(z)) continue;
    putAside(z);
    if (z.home == null || (z.levels || [fl.level])[0] === fl.level) aside++;
  }
  for (const fl of B.floors) fl.zones.push(...stripZones(gx, sy, B.lifts));
  B.out = { x: gx, w: GAP_M, y: sy, d, lifts: B.lifts };
  B.sel = null; B.dirty = true;
  return aside;
}

/* Back to the stairs inside: the plans as they were before the courtyard, where the board still has them; else the
   first plans from the rules (option.layout.zones cleared), run again. */
function toInside() {
  if (B.inside) {
    Object.assign(B, { floors: B.inside.floors, tray: B.inside.tray, dirty: B.inside.dirty, out: null, inside: null, sel: null });
    return true;
  }
  if (!state.option) return false;
  const lay = Object.assign({}, state.option.layout || {});
  delete lay.zones;
  state.option.layout = lay;
  state.optionDirty = true;
  const d = $("#option-dirty"); if (d) d.hidden = false;
  refreshSummary("option");
  markStale("the stair, back inside");
  setStatus("Back to the first plans from the rules, the stairs inside. Running the rules…", "busy");
  runRules({ sheet: true });
  return false;
}

/* The stair along the courtyard, on every floor; the walkways and the courtyard follow it. */
function moveStair(y) {
  const o = B.out;
  if (!o) return false;
  const ny = stairYAt(y, o.d);
  if (Math.abs(ny - o.y) < EPS) return false;
  o.y = ny;
  const inStrip = z => z.x >= o.x - EPS && z.x + z.w <= o.x + o.w + EPS;
  for (const fl of B.floors) {
    const st = fl.zones.find(isOut);
    fl.zones = fl.zones.filter(z => !((isWalk(z) || isCourt(z)) && inStrip(z)));
    const fresh = stripZones(o.x, ny, o.lifts);
    if (st) { st.y = ny; fl.zones.push(...fresh.slice(1)); } else fl.zones.push(...fresh);
  }
  B.dirty = true;
  return true;
}

/* The one exit stair between a courtyard form's two buildings (B.between; 9 Dec 2026, Kai: "allow users to change and
   rotate location of exit stair"): it moves along the courtyard, goes across it to the other building's walkway, and
   turns, its two flights running along the buildings or across the courtyard; a bridge to the far walkway follows it.
   ffm/stair_between.py courtyard_plan places it from option.massing.between's `x_m`, `against` and `turned` once the plans
   are used; this is its twin, so the board shows it at once. `want` {x, against, turned}: {against, stair, bridges}, or
   {why} where it does not fit. */
function placeStair(bw, want) {
  const plates = B.list.map(s => s.plate).slice().sort((a, b) => a.y - b.y), F = plates[0], R = plates[plates.length - 1];
  const sp = bw.spec || {}, walk = Number(sp.walk_m) || 1.2, land = Number(sp.landing_m) || 1.2;
  const sl = Number(sp.stair_l_m) || STAIR_D_M, sd = Number(sp.stair_d_m) || 2.4;
  const lvOf = k => ((bw.walks || []).find(w => w.building === k) || {}).levels || [];
  const atF = lvOf("front"), atR = lvOf("rear");
  const turned = !!want.turned, w = turned ? sd : sl, d = turned ? sl : sd;
  const faceF = F.y + F.d, faceR = R.y, gap = faceR - faceF;
  const x0 = Math.max(F.x, R.x), x1 = Math.min(F.x + F.w, R.x + R.w);
  if (x1 - x0 < w - EPS) return { why: `The two buildings face each other across ${fmtNum(r2(x1 - x0))} m, under the ${fmtNum(w)} m the stair runs along them.` };
  const need = d + (atF.length ? walk : 0) + (atR.length ? walk : 0);
  if (gap < need - EPS) return { why: turned
    ? `Turned, the stair runs ${fmtNum(sl)} m across the courtyard, which is ${fmtNum(r2(gap))} m deep with ${fmtNum(r2(need - d))} m of walkways: a deeper courtyard, chosen with the form at 03, makes room.`
    : `The courtyard is ${fmtNum(r2(gap))} m deep, under the ${fmtNum(r2(need))} m the walkways and the stair take.` };
  const against = want.against === "rear" || want.against === "front" ? want.against : bw.against || "front";
  const x = r2(Math.min(Math.max(snap(want.x != null ? want.x : x0 + (x1 - x0 - w) / 2), x0), x1 - w));
  const y = against === "front" ? r2(faceF + (atF.length ? walk : 0)) : r2(faceR - (atR.length ? walk : 0) - d);
  const far = against === "front" ? atR : atF;
  const [a, b] = against === "front" ? [y + d, faceR - walk] : [faceF + walk, y];
  const bridges = far.length && b - a > 0.05 ? [{ x, y: r2(a), w: r2(land), d: r2(b - a), levels: far.slice() }] : [];
  return { against, stair: { x, y, w: r2(w), d: r2(d), turned }, bridges };
}

/* The stair moved, sent across or turned: `change` over where it stands now. False, with the reason said, where it does
   not fit, or where nothing moved. */
function setStair(change) {
  const bw = B.between, st = bw && bw.stair;
  if (!st) return false;
  const now = { x: st.x, against: bw.against, turned: !!st.turned };
  const r = placeStair(bw, { ...now, ...change });
  if (r.why) { setStatus(r.why, "info"); return false; }
  if (Math.abs(r.stair.x - st.x) < EPS && r.against === now.against && r.stair.turned === now.turned) return false;
  Object.assign(st, r.stair);
  bw.bridges = r.bridges;
  bw.against = r.against;
  B.stairDirty = true;
  return true;
}
const stairWords = () => {
  const bw = B.between, st = bw.stair, near = bw.against === "rear" ? "rear" : "front";
  const name = k => { const s = B.list.slice().sort((a, b) => a.plate.y - b.plate.y)[k === "front" ? 0 : B.list.length - 1]; return String((s && s.name) || `${k} building`).toLowerCase(); };
  return `${fmtNum(r2(st.w))} × ${fmtNum(r2(st.d))} m, against the ${h(name(near))}'s walkway, its flights ${st.turned ? "across the courtyard" : "along the buildings"}`;
};

/* Each building's own exterior stair (B.ext; an R1-1 form's "Exterior stair and open walkway", 9 Dec 2026, Kai: "it
   should show the stair location if selecting exterior stair and open walkway"): beyond an open walkway on the face its
   upper homes open onto, as Kai's R1-1 tool (Lotwise's access.js) puts it. It moves along that face, goes to the
   building's other face where every upper home touches that one too (its walkway follows), and turns, its flights then
   running out from the face. ffm/stair_between.py exterior_plan places it from option.massing.exterior {<building key>:
   {face, x_m, turned}} once the plans are used; this is its twin. `want` {x, face, turned}: {face, stair}, or {why}. */
// the building a stair is of (a form of one building: the one on the board, whatever its key)
const bldOf = key => B.list.find(s => s.key === key) || (B.list.length === 1 ? B.list[0] : null);
const bnameOf = key => String((bldOf(key) || {}).name || "building").toLowerCase();
const faceWord = (key, face) => (face === "front" ? (key === "rear" ? "courtyard face" : "street face")
  : B.list.some(s => s.key === "rear") && key !== "rear" ? "courtyard face" : "rear face");
function placeExterior(i, want) {
  const E = B.ext, st = E.stairs[i], s = bldOf(st.building);
  if (!s) return { why: "That stair's building is not on the board." };
  const P = s.plate, sp = E.spec || {}, walk = Number(sp.walk_m) || 1.2, flight = Number(sp.flight_m) || 1.2;
  const len = Number(st.length_m) || Math.max(st.w, st.d);
  const face = want.face === "front" || want.face === "rear" ? want.face : st.face, turned = !!want.turned;
  if (face !== st.face) {
    if (!((E.faces || {})[st.building] || []).includes(face)) return { why: st.building === "rear"
      ? `The ${bnameOf(st.building)}'s stair stays on its courtyard face: its rear yard is too shallow for a walkway.`
      : `The ${bnameOf(st.building)}'s stair stays on its ${faceWord(st.building, st.face)}: not every upper home there touches the ${faceWord(st.building, face)}.` };
    if (E.stairs.some((o, j) => j !== i && o.building === st.building && o.face === face)) return { why: `The ${bnameOf(st.building)} already has a stair on its ${faceWord(st.building, face)}.` };
  }
  const w = turned ? 2 * flight : len, d = turned ? len : 2 * flight;
  const x = r2(Math.min(Math.max(snap(want.x != null ? want.x : st.x), P.x), P.x + Math.max(0, P.w - w)));
  const y = face === "rear" ? r2(P.y + P.d + walk) : r2(P.y - walk - d);
  const r = { x, y, w: r2(w), d: r2(d) };
  const lot = B.site && B.site.lot, bb = lot ? (lot.bbox || [0, 0, Number(lot.frontage_m) || 0, Number(lot.depth_m) || 0]) : null;
  if (bb && bb[3] && (y < bb[1] - EPS || y + d > bb[3] + EPS)) return { why: turned
    ? `Turned, the stair runs ${fmtNum(r2(len))} m out from the ${faceWord(st.building, face)}, past the lot line.`
    : `On the ${faceWord(st.building, face)} the stair would stand past the lot line.` };
  const inOther = B.list.find(b => b !== s && overlaps(r, b.plate));
  if (inOther) return { why: `There the stair would stand in the ${String(inOther.name || "other building").toLowerCase()}.` };
  const onStair = E.stairs.find((o, j) => j !== i && overlaps(r, o));
  if (onStair) return { why: `There it would stand over the ${bnameOf(onStair.building)}'s exit stair.` };
  const onWalk = E.walks.find(k => k.building !== st.building && overlaps(r, k));
  if (onWalk) return { why: `There it would stand on the ${bnameOf(onWalk.building)}'s walkway.` };
  return { face, stair: { ...r, turned } };
}

/* An exterior stair moved, sent to the other face or turned: `change` over where it stands now. False where it does not
   fit (said, or kept in B.why when `quiet`), or where nothing moved. */
function setExt(i, change, quiet = false) {
  const E = B.ext, st = E && E.stairs[i];
  if (!st) return false;
  const now = { x: st.x, face: st.face, turned: !!st.turned };
  const r = placeExterior(i, { ...now, ...change });
  if (r.why) { B.why = r.why; if (!quiet) setStatus(r.why, "info"); return false; }
  if (Math.abs(r.stair.x - st.x) < EPS && r.face === now.face && r.stair.turned === now.turned) return false;
  if (r.face !== st.face) {
    const P = (bldOf(st.building) || {}).plate, walk = Number((E.spec || {}).walk_m) || 1.2;
    for (const k of E.walks) if (k.building === st.building && k.face === st.face) { k.face = r.face; k.y = r2(r.face === "rear" ? P.y + P.d : P.y - walk); }
  }
  Object.assign(st, r.stair, { face: r.face, id: `${st.building}|${r.face}`, moved: true });
  B.why = "";
  B.stairDirty = true;
  return true;
}
const extWords = i => {
  const st = B.ext.stairs[i];
  return `${fmtNum(r2(st.w))} × ${fmtNum(r2(st.d))} m, beyond the open walkway on the ${h(bnameOf(st.building))}'s ${faceWord(st.building, st.face)}, its flights ${st.turned ? "out from the face" : "along it"}`;
};

/* What leads to the stair outside on a floor: the stair, the walkways, and the halls that meet them. */
function route(fl) {
  const r = fl.zones.filter(z => isOut(z) || isWalk(z));
  const halls = fl.zones.filter(z => z.block === "corridor" && !z.open);
  for (let grew = true; grew;) {
    grew = false;
    for (const c of halls.slice()) if (r.some(x => touches(c, x))) { r.push(c); halls.splice(halls.indexOf(c), 1); grew = true; }
  }
  return r;
}
const touches = (a, b, t = 0.05) => !(a.x + a.w < b.x - t || b.x + b.w < a.x - t || a.y + a.d < b.y - t || b.y + b.d < a.y - t);
const offRoute = fl => { const r = route(fl); return fl.zones.filter(z => isUnit(z) && !r.some(x => touches(z, x))).length; };

/* The plans into the option, and the rules run on them. */
function useThem() {
  if (!state.option) { setStatus("There is no option on the page to write the plans into.", "error"); return; }
  keep();
  if (B.list.some(s => s.floors.some(f => problems(f, s.plate).size))) { setStatus("Move the blocks that sit over another, or past the building's edge, first.", "info"); return; }
  const zonesOf = floors => {
    const zones = {};
    for (const fl of floors) zones[String(fl.level)] = fl.zones.map(z => { const o = {}; for (const k of KEEP) if (z[k] != null) o[k] = Array.isArray(z[k]) ? z[k].slice() : z[k]; return o; });
    return zones;
  };
  const lay = Object.assign({}, state.option.layout || {});
  // the stair between the buildings where it was moved or turned (`placeStair`; stair_between.courtyard_plan reads it)
  if (B.stairDirty && B.between && B.between.stair) {
    const ms = Object.assign({}, state.option.massing || {}), st = B.between.stair;
    ms.between = Object.assign({}, ms.between || {}, { x_m: st.x, against: B.between.against, turned: !!st.turned });
    state.option.massing = ms;
  }
  // each building's own exterior stair where it was moved, sent to its other face or turned (`placeExterior`;
  // stair_between.exterior_plan reads it)
  if (B.stairDirty && B.ext) {
    const ms = Object.assign({}, state.option.massing || {}), ex = Object.assign({}, ms.exterior || {});
    for (const st of B.ext.stairs) if (st.moved) ex[st.building] = { face: st.face, x_m: st.x, turned: !!st.turned };
    ms.exterior = ex;
    state.option.massing = ms;
  }
  if (B.many) {
    // a form of several buildings, as the block editor writes it: the first building's plans as `layout.zones`, another's
    // under `layout.by_building[<key>]`; only the buildings changed here, so the others keep the form's own plans
    const by = Object.assign({}, lay.by_building || {});
    for (const s of B.list) {
      if (!s.dirty) continue;
      if (s.index === 0) lay.zones = zonesOf(s.floors); else by[s.key] = Object.assign({}, by[s.key] || {}, { zones: zonesOf(s.floors) });
    }
    if (Object.keys(by).length) lay.by_building = by;
  } else lay.zones = zonesOf(B.floors);
  state.option.layout = lay;
  state.optionDirty = true;
  const d = $("#option-dirty"); if (d) d.hidden = false;
  refreshSummary("option");
  markStale("the homes' places");
  const homes = homesOnFloors();
  setStatus(B.many
    ? `${homes} homes in ${B.list.length} buildings written into the option. Running the rules on them…`
    : `${homes} homes on ${B.floors.length} floor${B.floors.length === 1 ? "" : "s"} written into the option. Running the rules on them…`, "busy");
  runRules({ sheet: true });
}

function wire(body) {
  $$("[data-hb-floor]", body).forEach(b => b.addEventListener("click", () => { setLevel(Number(b.dataset.hbFloor)); render(); const again = $(`[data-hb-floor="${B.level}"]`); if (again) again.focus(); }));
  const on = (sel, fn) => { const b = $(sel, body); if (b) b.addEventListener("click", fn); };
  on("#hb-turn", () => {
    if (B.sel === STAIR_ID) { if (setStair({ turned: !B.between.stair.turned })) { render(STAIR_ID); setStatus(`The exit stair turned: its flights run ${B.between.stair.turned ? "across the courtyard" : "along the buildings"}.`, "ok"); } return; }
    const xi = extIndex(B.sel);
    if (xi >= 0 && B.ext) { if (setExt(xi, { turned: !B.ext.stairs[xi].turned })) { render(extIdOf(xi)); setStatus(`The exit stair turned: its flights run ${B.ext.stairs[xi].turned ? "out from the face" : "along the face"}.`, "ok"); } return; }
    const s = zoneById(B.sel); if (s && turn(s.z)) render(s.z._id);
  });
  on("#hb-aside", () => { const s = zoneById(B.sel); if (s) { putAside(s.z); render(); const t = $$(".hb-place").pop(); if (t) t.focus(); } });
  on("#hb-rooms", () => {
    roomsOn = !roomsOn;
    try { localStorage.setItem(ROOMS_KEY, roomsOn ? "1" : "0"); } catch (e) { /* kept for this page only */ }
    render(B.sel);
    const again = $("#hb-rooms"); if (again) again.focus();
    setStatus(roomsOn ? "Each home's rooms are drawn in it: a first sketch at their usual sizes, not a plan." : "Each home is one block again, with its name and area.", "info");
  });
  $$("[data-hb-place]", body).forEach(b => b.addEventListener("click", () => {
    const id = Number(b.dataset.hbPlace);
    // a block of another building goes back into its own, on the floor on show where it has one
    if (B.many && !B.tray.some(x => x._id === id)) {
      keep();
      const i = B.list.findIndex(s => s.tray.some(x => x._id === id));
      if (i < 0) return;
      if (!B.list[i].floors.some(f => f.level === B.level)) { setStatus(`The ${String(B.list[i].name || "building").toLowerCase()} has no ${floorName({ level: B.level })}: pick one it has.`, "info"); return; }
      B.sel = null; show(i);
    }
    const t = B.tray.find(x => x._id === id);
    const z = t && place(t);
    if (z) { B.sel = z._id; render(z._id); setStatus(`${nameOf(z)} placed on ${onFloor(here())}. Drag it where you want it.`, "ok"); }
  }));
  on("#hb-reset", () => { if (state.run) { load(state.run); render(); setStatus("Back to the memo's own plans.", "info"); } });
  $$("[data-hb-stair]", body).forEach(b => b.addEventListener("click", () => {
    const want = b.dataset.hbStair;
    if (b.getAttribute("aria-disabled") === "true") { setStatus(b.title, "info"); return; }
    if ((want === "between") === !!B.out) return;
    if (want === "between") {
      const n = toBetween();
      if (n == null) return;
      render();
      setStatus(`One stair outside, between two buildings, on every floor.${n ? ` ${n === 1 ? "One block" : `${n} blocks`} stood in the courtyard and ${n === 1 ? "is" : "are"} on the tray: place ${n === 1 ? "it" : "them"} where there is room.` : ""}`, "ok");
    } else if (toInside()) {
      render();
      setStatus("The stairs are back inside, with the hall, as the plans were.", "info");
    }
    const again = $(`[data-hb-stair="${want}"]`); if (again) again.focus();
  }));
  on("#hb-use", () => { if ($("#hb-use", body).getAttribute("aria-disabled") === "true") { setStatus($("#hb-use", body).title, "info"); return; } useThem(); });
  const svg = $("#hb-svg", body);
  if (!svg) return;
  // read in the drawing's own frame: the turned group's where the board is drawn north up
  const toSvg = e => { const p = svg.createSVGPoint(); p.x = e.clientX; p.y = e.clientY; return p.matrixTransform(($(".hb-turn-in", svg) || svg).getScreenCTM().inverse()); };
  // an arrow key moves a block the way it points on the page, whatever the board's turn: the page's step into the lot's
  // metres (x across the lot, y away from the street)
  const keyVec = (k, step) => {
    const v = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[k];
    if (!v) return null;
    const t = -(B.turn || 0) * Math.PI / 180;
    return [Math.round(v[0] * Math.cos(t) - v[1] * Math.sin(t)) * step, -Math.round(v[0] * Math.sin(t) + v[1] * Math.cos(t)) * step];
  };
  svg.addEventListener("pointerdown", e => {
    const g = e.target.closest(".hb-b");
    // the exit stair between the buildings: along the courtyard and across it (`placeStair`)
    if (g && Number(g.dataset.id) === STAIR_ID && B.between) {
      e.preventDefault();
      const pt = toSvg(e), st = B.between.stair;
      B.sel = STAIR_ID;
      B.drag = { between: true, sx: pt.x, sy: pt.y, x0: st.x, cy0: st.y + st.d / 2, moved: false };
      svg.setPointerCapture(e.pointerId);
      redrawCanvas();
      return;
    }
    // a building's own exterior stair: along its face, and to the other face where the homes allow (`placeExterior`)
    const xi = g ? extIndex(Number(g.dataset.id)) : -1;
    if (xi >= 0 && B.ext && B.ext.stairs[xi]) {
      e.preventDefault();
      const pt = toSvg(e), st = B.ext.stairs[xi];
      B.sel = extIdOf(xi);
      B.why = "";
      B.drag = { ext: xi, sx: pt.x, sy: pt.y, x0: st.x, cy0: st.y + st.d / 2, moved: false };
      svg.setPointerCapture(e.pointerId);
      redrawCanvas();
      return;
    }
    const s = g && g.dataset.id ? pick(Number(g.dataset.id)) : null;
    if (!s || isFixed(s.z)) { if (B.sel != null) { B.sel = null; render(); } return; }
    e.preventDefault();
    const pt = toSvg(e);
    B.sel = s.z._id;
    B.drag = { z: s.z, sx: pt.x, sy: pt.y, x0: s.z.x, y0: s.z.y, moved: false, stair: isOut(s.z) };
    svg.setPointerCapture(e.pointerId);
    redrawCanvas();
  });
  svg.addEventListener("pointermove", e => {
    const D = B.drag;
    if (!D) return;
    const pt = toSvg(e);
    if (D.between) {
      // along: the pointer's run along the faces; across: to the walkway of the building the stair's middle is nearer
      const plates = B.list.map(s => s.plate).slice().sort((a, b) => a.y - b.y);
      const mid = (plates[0].y + plates[0].d + plates[plates.length - 1].y) / 2, cy = D.cy0 - (pt.y - D.sy);
      if (setStair({ x: D.x0 + (pt.x - D.sx), against: cy > mid ? "rear" : "front" })) { D.moved = true; redrawCanvas(); }
      return;
    }
    if (D.ext != null) {
      // along: the pointer's run along the face; to the other face: the side of the building the stair's middle is on,
      // where every upper home touches that face too; a crossing refused still moves it along, the reason said at the end
      const st = B.ext.stairs[D.ext], P = (bldOf(st.building) || {}).plate;
      const cy = D.cy0 - (pt.y - D.sy), x = D.x0 + (pt.x - D.sx);
      const face = P && ((B.ext.faces || {})[st.building] || []).length > 1 ? (cy > P.y + P.d / 2 ? "rear" : "front") : st.face;
      let moved = face !== st.face && setExt(D.ext, { x, face }, true);
      if (!moved) moved = setExt(D.ext, { x }, face !== st.face);
      if (face !== st.face && !moved) D.why = B.why;
      if (moved) { D.moved = true; D.why = ""; redrawCanvas(); }
      return;
    }
    if (D.stair) {
      // the stair outside moves along the courtyard only, on every floor
      if (moveStair(D.y0 - (pt.y - D.sy))) { D.moved = true; redrawCanvas(); }
      return;
    }
    const nx = snap(D.x0 + (pt.x - D.sx)), ny = snap(D.y0 - (pt.y - D.sy));
    if (Math.abs(nx - D.z.x) < EPS && Math.abs(ny - D.z.y) < EPS) return;
    moveBy(D.z, nx - D.z.x, ny - D.z.y);
    D.moved = true;
    redrawCanvas();
  });
  const end = () => {
    const D = B.drag; if (!D) return; B.drag = null;
    render(D.between ? STAIR_ID : D.ext != null ? extIdOf(D.ext) : D.z._id);
    if (D.ext != null && D.why) setStatus(D.why, "info");
  };
  svg.addEventListener("pointerup", end);
  svg.addEventListener("pointercancel", end);
  svg.addEventListener("keydown", e => {
    const g = e.target.closest && e.target.closest(".hb-b");
    if (g && Number(g.dataset.id) === STAIR_ID && B.between) {
      // the exit stair between the buildings: along the courtyard by the arrows, across it to the other walkway, R turns it
      const kv = keyVec(e.key, e.shiftKey ? 2 : SNAP);
      let moved = null;
      if (kv && kv[0]) moved = setStair({ x: B.between.stair.x + kv[0] });
      else if (kv && kv[1]) moved = setStair({ against: kv[1] > 0 ? "rear" : "front" });
      else if (e.key === "r" || e.key === "R") moved = setStair({ turned: !B.between.stair.turned });
      else if (e.key === "Enter" || e.key === " ") { e.preventDefault(); B.sel = B.sel === STAIR_ID ? null : STAIR_ID; render(STAIR_ID); return; }
      else if (e.key === "Escape") { B.sel = null; render(); return; }
      else if (e.key === "Delete" || e.key === "Backspace") { e.preventDefault(); setStatus("The exit stair stays: the upper homes reach it. Move it or turn it.", "info"); return; }
      if (moved !== null) { e.preventDefault(); B.sel = STAIR_ID; if (moved) render(STAIR_ID); }
      return;
    }
    const xi = g ? extIndex(Number(g.dataset.id)) : -1;
    if (xi >= 0 && B.ext && B.ext.stairs[xi]) {
      // a building's own exterior stair: along its face by the arrows, to the other face, R turns it
      const st = B.ext.stairs[xi], kv = keyVec(e.key, e.shiftKey ? 2 : SNAP), me = extIdOf(xi);
      let moved = null;
      if (kv && kv[0]) moved = setExt(xi, { x: st.x + kv[0] });
      else if (kv && kv[1]) moved = setExt(xi, { face: kv[1] > 0 ? "rear" : "front" });
      else if (e.key === "r" || e.key === "R") moved = setExt(xi, { turned: !st.turned });
      else if (e.key === "Enter" || e.key === " ") { e.preventDefault(); B.sel = B.sel === me ? null : me; render(me); return; }
      else if (e.key === "Escape") { B.sel = null; render(); return; }
      else if (e.key === "Delete" || e.key === "Backspace") { e.preventDefault(); setStatus("The exit stair stays: the upper homes reach it. Move it or turn it.", "info"); return; }
      if (moved !== null) { e.preventDefault(); B.sel = me; if (moved) render(me); }
      return;
    }
    const s = g && g.dataset.id ? pick(Number(g.dataset.id)) : null;
    if (!s || isFixed(s.z)) return;
    const step = e.shiftKey ? 2 : SNAP;
    if (isOut(s.z)) {
      // the stair outside: up and down the courtyard; it is not turned or put aside
      const kv = keyVec(e.key, step), dy = kv && kv[1] ? kv[1] : null;
      // a step that would land within END_SNAP_M of the end it left snaps back: take it off the end in one step
      if (dy) { e.preventDefault(); B.sel = s.z._id; if (moveStair(B.out.y + dy) || moveStair(B.out.y + Math.sign(dy) * (END_SNAP_M + SNAP))) render(s.z._id); return; }
      if (["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "r", "R", "Delete", "Backspace"].includes(e.key)) { e.preventDefault(); setStatus(`The stair stays in the courtyard: it moves along it, with the ${Math.abs(B.turn || 0) === 90 ? "left and right" : "up and down"} arrows.`, "info"); return; }
    }
    const mv = keyVec(e.key, step);
    if (mv) { e.preventDefault(); B.sel = s.z._id; moveBy(s.z, mv[0], mv[1]); render(s.z._id); return; }
    if (e.key === "Enter" || e.key === " ") { e.preventDefault(); B.sel = B.sel === s.z._id ? null : s.z._id; render(s.z._id); return; }
    if (e.key === "r" || e.key === "R") { e.preventDefault(); if (turn(s.z)) render(s.z._id); return; }
    if (e.key === "Delete" || e.key === "Backspace") { e.preventDefault(); putAside(s.z); render(); return; }
    if (e.key === "Escape") { B.sel = null; render(); }
  });
}

/* Called by memo.js once the memo is in the page: the same run keeps the board as it was left. */
export function wireHomesBoard(run) {
  if (!$("#homes-board")) return;
  if (!run || !run.layout) return;
  if (B.runId !== run.run_id) load(run);
  render();
}
