/* Each home's number and colour, the same in every drawing that shows the homes (10 Dec 2026, Kai: "yes fix the section
   and 3d", after the homes board had coloured each home as the R1-1 tool tags its units): the homes board, FIG 01's plan
   and 3D view with Program on, FIG 02's section, and the group's summary. Pure. */

import { roomsOf } from "./home-rooms.js";

export const HOME_KINDS = ["studio", "one_bed", "two_bed", "three_bed_plus", "four_bed"];
export const isHome = z => !!z && HOME_KINDS.includes(z.block);

/* The R1-1 tool's eight (Lotwise's UNIT_COLORS) by the home's number, teal and rose a shade off theirs so the chip's
   figure reads at 4.5:1 or more. The chip is in the colour; the home's floor and rooms are washed in it (`homeWash`, `t`
   of the way from white to the colour), whatever the page's theme, as the drawing's other tones are. */
export const HOME_COLOURS = ["#33a395", "#e76f51", "#e9c46a", "#457b9d", "#8ab17d", "#f4a261", "#6d597a", "#a95c6d"];
export const homeColour = no => HOME_COLOURS[(Math.max(1, Math.round(Number(no)) || 1) - 1) % HOME_COLOURS.length];
const rgb = hex => { const n = parseInt(String(hex).slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255]; };
const hexOf = v => `#${v.map(c => Math.round(c).toString(16).padStart(2, "0")).join("")}`;
export const homeWash = (no, t) => hexOf(rgb(homeColour(no)).map(v => 255 - (255 - v) * t));
// a home's words on its own wash (the 3D walls, the section): its colour at 42%, as Lotwise darkens a unit's words
export const homeInk = no => hexOf(rgb(homeColour(no)).map(v => v * 0.42));
// the wash a home takes where it is drawn whole, a block or a box (FIG 01's Program, FIG 02's cut, the board's frame)
export const PROGRAM_WASH = 0.5;
// the chip's figure in white or ink, whichever reads better on its colour
const CHIP_INK = "#1f2933";
export const lumOf = hex => rgb(hex).reduce((t, v, i) => { const c = v / 255; return t + [0.2126, 0.7152, 0.0722][i] * (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4); }, 0);
export const chipInk = hex => (1.05 / (lumOf(hex) + 0.05) >= (lumOf(hex) + 0.05) / (lumOf(CHIP_INK) + 0.05) ? "#ffffff" : CHIP_INK);

/* Each home's number (9 Dec 2026, Kai: "label by unit.. it is currently unclear which unit belongs to which"): the
   buildings in their order, each from its lowest floor up, a floor's homes from the street side back and left to right
   as seen from the street; a home over several floors (`home`) keeps one number on each. `buildings` is [{floors:
   [{level, zones}]}] in their order. Returns the zones' numbers and the last number given. */
export function homeNumbers(buildings) {
  const of = new Map();
  let no = 0;
  for (const s of buildings) {
    const seen = new Map();
    for (const fl of (s.floors || []).slice().sort((a, b) => a.level - b.level)) {
      for (const z of (fl.zones || []).filter(isHome).sort((a, b) => Math.round(a.y * 2) - Math.round(b.y * 2) || a.x - b.x)) {
        if (z.home == null) of.set(z, ++no);
        else { if (!seen.has(z.home)) seen.set(z.home, ++no); of.set(z, seen.get(z.home)); }
      }
    }
  }
  return { of, last: no };
}

/* The run's own plans numbered as the homes board numbers them (the main layout and the other buildings', `others`, by
   their index), so a home is U3 in every drawing: {of: zone → number, homes: number → {block, m2, accessible}}. Kept per
   layout. */
const NUMBERED = new WeakMap();
export function layoutHomes(L) {
  if (!L || typeof L !== "object") return { of: new Map(), homes: new Map() };
  if (NUMBERED.has(L)) return NUMBERED.get(L);
  const blds = [L, ...(L.others || [])].filter(o => o && Array.isArray(o.floors))
    .map(o => ({ index: Number((o.building || {}).index) || 0, floors: o.floors })).sort((a, b) => a.index - b.index);
  const { of } = homeNumbers(blds), homes = new Map();
  for (const [z, no] of of) {
    const was = homes.get(no);
    if (was) { was.m2 += z.w * z.d; was.accessible = was.accessible || !!z.accessible; }
    else homes.set(no, { block: z.block, m2: z.w * z.d, accessible: !!z.accessible });
  }
  const out = { of, homes };
  NUMBERED.set(L, out);
  return out;
}

/* A home's bedrooms and baths, as its rooms draw them: "2 bed / 1 bath", "Studio". */
export function bedBath(block) {
  const r = roomsOf(block), beds = [...r.night[0]].filter(k => k === "primary" || k === "bed").length;
  const baths = [...r.day[1], ...r.night[1]].filter(k => k === "bath").length || 1;
  return beds ? `${beds} bed / ${baths} bath` : "Studio";
}
