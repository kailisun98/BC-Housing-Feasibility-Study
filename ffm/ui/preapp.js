/* The architect's PDF: the run laid out as a pre-application package for the City (8 Dec 2026, Kai: "For the
   architect view, the PDF generated should be laid out with the information showing like a preapplication to the
   city", after a practice's Preliminary Project Inquiry to the City of Vancouver).

   Redesigned the same day (Kai: "lay it out like two 11x17 pages side by side like the precedent", the office's name
   on it, "project overview should show current existing stats vs proposed stats", with an architect who would submit
   it and a City planner who would review it; their reviews were AI role-plays, never quoted or credited). Every page
   is a full 11 x 17 landscape page; after a single cover they are bound two to a PDF page, 34 x 11, each numbered and
   footed as the precedent's are: the number and the office on a left page, the project and the number on a right.

   The order (spreads after the cover):
     Project Team | Letter of Intent
     Letter of Intent, continued | Table of Contents
     1 Introduction            Site Overview | Project Overview (existing, permitted, proposed)
     2 Site Context            Policy Context | Site and Context; Existing Site and Trees | Code Site Plan
     3 Preliminary Proposal    Massing | Section and Height; Unit Composition | Homes, Program and Stacking; Shadows | Elevations;
                               Variances Sought | Questions for City Staff
     4 Appendices              Floor Plans, Area Schedule, Zoning and Code Clauses, Sources, About this Package

   What the package says is the applicant's: written as "we", the figures against the zoning in the words a planner
   uses (Meets; Exceeds, variance sought; Staff to advise…), one count of homes (the plans' own), no money, no note
   the tool writes for its own users, no fingerprint. The office, the team, the lot today, the reasons for each
   variance and the questions come from the generation flow (preapp-flow.js), kept in the browser only; without it the
   package is drafted from the run. Loaded only through paper.js, which is itself loaded on first use; this module
   never imports paper.js. */

import { cap, fmtNum, h, todayISO } from "./core/util.js";
import { state } from "./core/state.js";
import { districtOf, optWord } from "./fields.js";
import { myName } from "./issue.js";
import { dateWords, memoRefs, takesRef } from "./memo/memo.js";
import { frontOf } from "./memo/front.js";
import { layoutOpenItems } from "./memo/answers.js";
import { splitValues, withPlans } from "./memo/clauses.js";
import { BLOCK_TONE, BLOCK_WORD, drawnSidewalks, FIG, HALF, northArrow, paperFit, projectTurn, SIDEWALK_FILL, SIDEWALK_M, siteContext } from "./figures/common.js";
import { figPlan } from "./figures/plan.js";
import { figSection } from "./figures/section.js";
import { fig3d, VIEW3D } from "./figures/fig3d.js";
import { yardWords } from "./figures/cards.js";

export const PREAPP_TITLE = "Preliminary Project Inquiry";

const IN = 72;                         // points to the inch: the pages are measured in inches, drawings in points
const UNITS = [["studio", "Studio"], ["one_bed", "One bedroom"], ["two_bed", "Two bedroom"], ["three_bed_plus", "Three bedroom"], ["four_bed", "Four bedroom"]];
const UNIT_WORD = Object.fromEntries(UNITS);
const BUILDING_WORDS = { apartment: "an apartment building", ground_oriented: "ground-oriented homes", tower: "a tower" };
const ZONE_SHORT = { studio: "Studio", one_bed: "1 bed", two_bed: "2 bed", three_bed_plus: "3 bed", four_bed: "4 bed", corridor: "Corridor", core: "Core",
  services: "Services", amenity: "Amenity", non_residential: "Non-res.", design_space: "Lobby", commercial: "Commercial", void: "Open to below", spare: "" };
const ZONE_KEY = [["four_bed", "4 bed"], ["three_bed_plus", "3 bed"], ["two_bed", "2 bed"], ["one_bed", "1 bed"], ["studio", "Studio"], ["amenity", "Amenity"],
  ["non_residential", "Non-residential"], ["commercial", "Commercial"], ["design_space", "Lobby"], ["services", "Services"], ["core", "Core"], ["corridor", "Corridor"], ["other", "Other"]];
// the open items the City answers (engine._CITY_WORDS), for a ledger from before `answered_by`
const CITY_WORDS = /City of Vancouver|municipality's planning|City staff/;
const FUNDER_WORDS = /BC Housing|BC Builds|CMHC|Build Canada Homes/;
// the enquiry, in the words the City's own forms use
export const ENQUIRY_KINDS = {
  rezoning: "Rezoning enquiry",
  dp_cd1: "Development permit enquiry under a CD-1",
  dp_relax: "Development permit enquiry, with relaxations",
  dp: "Development permit enquiry",
};

const num = (v, dp = null) => {
  if (v == null || v === "" || !isFinite(Number(v))) return "";
  const x = Number(v);
  return dp != null ? x.toFixed(dp) : Number.isInteger(x) ? fmtNum(x) : fmtNum(Math.round(x * 100) / 100);
};
const m2 = v => (v == null || v === "" || !isFinite(Number(v)) ? "" : `${fmtNum(Math.round(Number(v)))} m²`);
const ft2 = v => (v == null || v === "" || !isFinite(Number(v)) ? "" : `${fmtNum(Math.round(Number(v) * 10.7639))} ft²`);
const pct = v => (v == null || !isFinite(Number(v)) ? "" : `${Math.round(Number(v) * 100)}%`);
const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
// a count that may open a sentence, in words up to nine
const countWord = n => (["no", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine"][n] || String(n));
const and = xs => (xs.length > 1 ? `${xs.slice(0, -1).join(", ")} and ${xs[xs.length - 1]}` : xs[0] || "");
const firstSentence = s => { const t = String(s || "").trim(); const m = /^(.+?[.;])(\s|$)/.exec(t); return m ? m[1].replace(/;$/, ".") : t; };
const clauseHead = s => String(s || "").split(/\.\s+(?=[A-Z])/)[0];   // a clause's citation, before its explanation
/* The one clause of a list that sets a figure: a schedule's yards come as "s.3.1.2.4 (front yard 3.7 m), s.3.1.2.5 and
   3.1.2.13 (side yard 1.2 m, …), …", and a question about the front yard cites s.3.1.2.4 alone (8 Dec 2026, on Keefer). */
function clauseFor(clause, figure) {
  const head = clauseHead(clause);
  const parts = head.split(/\),\s*/).map(p => p.trim()).filter(Boolean);
  if (parts.length < 2) return head;
  const word = String(figure || "").toLowerCase().replace(/\s*\(.*$/, "");
  const hit = word && parts.find(p => p.toLowerCase().includes(`(${word}`));
  return hit ? hit.replace(/\s*\(.*$/, "") : head;
}
/* Another site's words kept out (8 Dec 2026, the finish review: a referral report for 998 E 19th Ave was printed as the
   policy basis on Keefer St and Expo Blvd, and its count of homes beside this package's own). `own` is this site's
   address, lower case, padded with spaces; a clause or sentence naming another civic address is dropped. */
const CIVIC = /(?<![-–\w])(\d+[A-Za-z]?)\s+(?:[NSEW]\.?\s+)?(?:\d+(?:st|nd|rd|th)\s+|[A-Z][a-z]+\s+){1,3}(?:St|Ave|Blvd|Dr|Drive|Street|Avenue|Rd|Road|Way|Pl|Cres)\b/g;
const foreign = (text, own) => [...String(text || "").matchAll(CIVIC)].some(mm => !own.includes(` ${mm[1].toLowerCase()} `));
// a part naming another site is dropped, or kept after its colon where only its lead-in names it ("998 E 19th Ave
// referral report: social housing as defined in…")
const ownOnly = (text, own) => String(text || "").split(/(?<=;)\s+/).map(p => {
  if (!foreign(p, own)) return p;
  const i = p.indexOf(": ");
  return i >= 0 && !foreign(p.slice(i + 2), own) ? p.slice(i + 2) : "";
}).filter(Boolean).join(" ").replace(/[;,]\s*$/, "").trim();
// a source's section, its citation only: another site's words and its counts of homes ("family units 38 of 105") left out
const sectionOnly = (text, own) => ownOnly(text, own).split(/(?<=;)\s+/).filter(p => !/\b\d+ of \d+\b/.test(p)).join(" ").replace(/[;,]\s*$/, "").trim();

/* The uses a schedule would read this building under, the engine's twin (checks.uses_for): an apartment building
   is a Multiple Dwelling or an Apartment (a Mixed-Use Residential Building with floors that are not homes),
   ground-oriented homes a Townhouse, Rowhouse or Multiplex, a shelter a Group Residence or the like. */
function usesWanted(opt) {
  const o = opt || {}, nonres = Number(o.non_residential_gfa_m2) > 0;
  const n = UNITS.reduce((t, [k]) => t + (Number((o.units || {})[k]) || 0), 0);
  if (o.housing_type === "shelter") return ["a shelter", ["Group Residence", "Social Service Centre", "Community Care or Assisted Living Facility - Class B"]];
  if (o.r11 && typeof o.r11 === "object") return ["a multiplex", ["Multiple Dwelling", "Multiplex", ...(nonres ? ["Mixed-Use Residential Building"] : [])]];
  if (String(o.building_type || "") === "ground_oriented")
    return ["ground-oriented homes", ["Townhouse", "Freehold Rowhouse", "Rowhouse", "Multiplex", "Multiple Dwelling", "Apartment", ...(n > 0 && n <= 3 ? ["Triplex"] : []), ...(n > 0 && n <= 2 ? ["Duplex"] : []), ...(nonres ? ["Mixed-Use Residential Building"] : [])]];
  return ["an apartment building", ["Multiple Dwelling", "Apartment", ...(nonres ? ["Mixed-Use Residential Building"] : [])]];
}
/* How a schedule's use table takes this building: the uses it lists for it, with their approval, or none. */
function useIn(uses, opt) {
  if (!uses || typeof uses !== "object") return null;
  const [what, want] = usesWanted(opt);
  const found = want.filter(u => uses[u] && uses[u].approval).map(u => [u, uses[u].approval]);
  return { what, want, found, outright: found.some(([, a]) => a === "outright"),
    words: found.length ? found.map(([u, a]) => `${u}, ${a}`).join("; ") : `No ${want.slice(0, 2).join(" or ")} listed` };
}
// a use's standing in a schedule, in the package's words
const useStanding = (u, sought) => (!u ? null : u.outright ? ["pass", "Listed outright"] : u.found.length ? ["info", "Conditional use: the Director's approval"]
  : ["conditional", sought ? "Not listed: question for staff" : "Not listed: staff to advise"]);

/* The City's name in a sentence: "the City of Vancouver", never "City of Vancouver" bare. */
const cityWords = m => { const s = String(m || "").trim(); return !s || /^vancouver$/i.test(s) ? "the City of Vancouver" : /^(city|town|district|village)\b/i.test(s) ? `the ${s}` : s; };
const lc = s => String(s || "").replace(/^[A-Z](?=[a-z])/, c => c.toLowerCase());
// what a cell says where it has no figure: never a dash, a blank or a 0 (8 Dec 2026, the planner's review)
const unk = w => `<span class="unk">${h(w)}</span>`;
/* No money in a submission to the City: a sentence that names a sum is left out, a sum in a short cell is named, not
   printed (8 Dec 2026, both reviews: the tool's cash in lieu and its DCL estimate had reached the package). */
const MONEY = /\$\s?\d[\d,.]*(\s?(million|M|K|k))?/;
function noMoney(s) {
  const t = String(s || "").replace(/\s*\([^()]*\$\s?\d[^()]*\)/g, "");
  if (!MONEY.test(t)) return t;
  const kept = t.split(/(?<=[.;])\s+/).filter(x => !MONEY.test(x));
  return kept.length ? kept.join(" ") : t.replace(new RegExp(MONEY.source, "g"), "an amount the City sets");
}

/* The address as a planner writes it: lots on one street joined ("636 & 648 Keefer St"), the city kept apart. */
export function addressWords(address) {
  const [first, ...rest] = String(address || "").split(/,\s*/);
  const parts = first.split(/\s+(?:and|&)\s+/).map(p => /^(\d+[A-Za-z]?)\s+(.+)$/.exec(p.trim()));
  const street = parts.length > 1 && parts.every(Boolean) && parts.every(p => p[2] === parts[0][2]) ? parts[0][2] : null;
  return { lots: street ? `${parts.map(p => p[1]).join(" & ")} ${street}` : first.trim(), rest: rest.join(", ") };
}

/* The run's homes by type, as drawn: the plans' placed homes where there are plans (8 Dec 2026, both reviews: 105
   promised and 70 drawn), else the option's. */
function homesOf(opt, lay) {
  const placed = lay && lay.area_schedule && lay.area_schedule.totals && lay.area_schedule.totals.homes;
  if (placed && Object.keys(placed).length) return UNITS.map(([k, w]) => [k, w, Number(placed[k]) || 0]).filter(r => r[2]);
  const u = opt.units || {};
  const rows = UNITS.map(([k, w]) => [k, w, Number(u[k]) || 0]).filter(r => r[2]);
  if (rows.length) return rows;
  return ((lay && lay.program) || []).filter(b => b.net_m2_each != null && b.count).map(b => [b.key, UNIT_WORD[b.key] || b.label, b.count]);
}

/* The building in a few words: the R1-1 form's buildings, else the layout's type. */
function buildingWords(run, pm) {
  const opt = run.ledger.inputs.option || {}, lay = run.layout || {};
  const parts = ((pm && pm.buildings) || []).filter(b => b && b.name);
  if (parts.length > 1) return `${(opt.massing || {}).form ? `a ${String(opt.massing.form).replace(/_/g, " ")} form of ` : ""}${parts.length} buildings (${and(parts.map(b => String(b.name).toLowerCase()))})`;
  const type = (lay.plate || {}).building_type || opt.building_type;
  return BUILDING_WORDS[type] || "a building";
}

/* The open items the City answers (enquiry.js reads the same); the funders' and the operator's are not the City's. */
function questionsOf(run) {
  const L = run.ledger, ans = L.summary.answers || {};
  const items = [...(ans.unsure || []), ...layoutOpenItems(run)];
  const by = u => u.answered_by || (CITY_WORDS.test(u.contact || "") ? "city" : FUNDER_WORDS.test(u.contact || "") ? "funder" : null);
  return {
    city: items.filter(u => by(u) === "city"),
    said: (ans.staff_said || []).filter(s => s.current),
    hires: items,
  };
}

/* Cut rows into pages by an estimate of the lines each takes. */
function chunk(rows, weightOf, budget) {
  const out = [[]];
  let w = 0;
  for (const r of rows) {
    const k = weightOf(r);
    if (w + k > budget && out[out.length - 1].length) { out.push([]); w = 0; }
    out[out.length - 1].push(r);
    w += k;
  }
  return out.filter(x => x.length);
}
const lines = (s, per) => Math.max(1, Math.ceil(String(s || "").length / per));

/* An engine sheet (layout.py draws them for the screen, in pixels) at a printed size: a pixel to `per` points (0.75,
   the screen's own size), smaller where the room given (points) is smaller, never blown up to fill it. */
function sheetScale(svg, boxW, boxH, per = 0.75) {
  const vb = (String(svg || "").match(/viewBox="([^"]+)"/) || [])[1];
  if (!vb) return null;
  const [, , w, hh] = vb.trim().split(/[\s,]+/).map(Number);
  return w > 0 && hh > 0 ? { k: Math.min(per, boxW / w, boxH / hh), w, hh } : null;
}
function sheetAt(svg, boxW, boxH, per = 0.75) {
  const at = sheetScale(svg, boxW, boxH, per);
  if (!at) return svg;
  const { k, w, hh } = at;
  return svg.replace(/<svg\b([^>]*)>/, (all, attrs) => `<svg${attrs.replace(/\s(width|height|style)="[^"]*"/g, "")} style="width:${(w * k).toFixed(1)}pt;height:${(hh * k).toFixed(1)}pt">`);
}

/* An engine sheet without the notes under its drawing (8 Dec 2026, both reviews: the code site plan's own table said
   "fail" against the zoning before the CD-1, the stacking sheet "did not fit: studio × 29", every sheet "not a design"):
   the package says those things in its own words on its own pages, so the sheet's view box stops above its first note. */
/* The sheet's own title line goes too (9 Dec 2026, a designer's pass: "Code site plan · metres, project north up" in
   16 pt bold under the page's own title and over its caption), and the code site plan's caption inside the drawing
   ("Lot 75.6 × 37.2 m; inside the setback line …"), which the page's caption says in the package's words. */
const NOTES_FROM = /^(What the plan checker reads|\d+ of \d+ (units|homes) placed|[\d.]+ m high, as the section|Allowed outright|Rules as of|Lot [\d.]+ × [\d.]+ m; inside the setback line|The plate box inside the setback line)/i;
function drawingOnly(svg) {
  const s = String(svg || ""), re = /<text\b([^>]*)>([^<]*)/g;
  let m, cut = null, top = null, first = true;
  while ((m = re.exec(s))) {
    const y = /\sy="([\d.]+)"/.exec(m[1]), fs = /\sfont-size="([\d.]+)"/.exec(m[1]);
    // the title: the sheet's first text, at its head, naming the sheet (a sheet of several buildings opens on the first
    // building's name instead, which stays)
    if (first && y && Number(y[1]) < 60 && /^(Code site plan|Elevations|Stacking|Plans by program|Axonometric)\b/.test(m[2].trim())) top = Number(y[1]) + 8;
    first = false;
    if (!NOTES_FROM.test(m[2].trim())) continue;
    if (y) { cut = Number(y[1]) - (fs ? Number(fs[1]) : 12) - 6; break; }
  }
  if (cut == null && top == null) return s;
  return s.replace(/viewBox="([^"]+)"/, (all, vb) => {
    const [x, y0, w, hh] = vb.trim().split(/[\s,]+/).map(Number);
    const bottom = cut != null && cut > y0 + 40 && cut < y0 + hh ? cut : y0 + hh;
    const from = top != null && top > y0 && top < bottom - 40 ? top : y0;
    return from === y0 && bottom === y0 + hh ? all : `viewBox="${x} ${from.toFixed(1)} ${w} ${(bottom - from).toFixed(1)}"`;
  });
}

/* A block's name in the width it has (points, at a font size): the name, else what follows its "Shelter: " prefix, else
   cut to what fits with an ellipsis; nothing where not three letters fit. Plex Sans averages about half an em a letter. */
function fitWords(name, room, fs) {
  const fits = s => s.length * fs * 0.53 <= room;
  const s = String(name || "");
  if (fits(s)) return s;
  const tail = s.includes(": ") ? s.slice(s.indexOf(": ") + 2) : s;
  if (fits(tail)) return cap(tail);
  const n = Math.floor(room / (fs * 0.53)) - 1;
  return n >= 3 ? `${cap(tail).slice(0, n).trimEnd()}…` : "";
}

/* The stacking drawn for print (9 Dec 2026, a designer's pass: the engine's sheet, drawn for the screen at 34 px a
   floor, printed a 29-storey tower's labels at 4.5 pt): every floor a row in the room the page has, the floors laid out
   alike drawn as one block, bracketed and named once, its segments labelled once; the labels at 8 pt, the level marks
   at 7.2 pt and thinned where two would touch. Each segment is the share of the plate a block takes, as the engine's
   sheet has it, so the two read alike. Points throughout; `boxW` and `boxH` the room. */
const STACK_ORDER = ["non_residential", "commercial", "amenity", "design_space", "services", "core", "corridor", "four_bed", "three_bed_plus", "two_bed", "one_bed", "studio", "other", "spare", "void"];
const STACK_SHORT = { non_residential: "NR", commercial: "CM", amenity: "AM", design_space: "LB", services: "SV", core: "C", corridor: "CR", four_bed: "4B", three_bed_plus: "3B", two_bed: "2B", one_bed: "1B", studio: "ST", other: "OT", spare: "SP", void: "OP" };
const STACK_WORD = { ...Object.fromEntries(ZONE_KEY), spare: "Spare", void: "Open to below" };
function stackingFor(lay, boxW, boxH) {
  const floors = (lay && lay.floors) || [];
  if (!floors.length) return "";
  const INK = "#14181d", MUTED = "#5f6672", RULE = "#9aa3ad", FS = 8, FSS = 7.2;
  const wide = (s, fs) => String(s).length * fs * 0.53;
  const f2f = Number((lay.plate || {}).floor_to_floor_m) || 0;
  const rank = k => (STACK_ORDER.includes(k) ? STACK_ORDER.indexOf(k) : 99);
  const barOf = fl => {
    const agg = {}, cnt = {};
    for (const z of fl.zones || []) {
      agg[z.block] = (agg[z.block] || 0) + (Number(z.area_m2) || 0);
      if (z.unit) cnt[z.block] = (cnt[z.block] || 0) + 1;
    }
    const total = Object.values(agg).reduce((t, a) => t + a, 0) || 1;
    return Object.keys(agg).sort((a, b) => rank(a) - rank(b)).map(k => ({ k, share: agg[k] / total, n: cnt[k] || 0 }));
  };
  // floors alike: the same bar (blocks, shares and homes), one after another
  const groups = [];
  for (const fl of floors) {
    const bar = barOf(fl), sig = bar.map(s => `${s.k}:${s.share.toFixed(3)}:${s.n}`).join("|"), g = groups[groups.length - 1];
    if (g && g.sig === sig) g.floors.push(fl);
    else groups.push({ sig, bar, floors: [fl] });
  }
  const zOf = fl => Number(fl.z != null ? fl.z : (fl.level || 0) * f2f) || 0;
  const mark = z => `${z ? "+" : "±"}${z ? String(Math.round(z * 100) / 100) : "0.0"} m`;
  const nameOf = g => {
    const a = g.floors[0], b = g.floors[g.floors.length - 1];
    if (a === b) return a.name || "";
    const ma = /^Level (\d+)$/.exec(a.name || ""), mb = /^Level (\d+)$/.exec(b.name || "");
    return ma && mb ? `Levels ${ma[1]} to ${mb[1]}` : `${a.name} to ${b.name}`;
  };
  // the key, in rows across the room, of the blocks drawn
  const keys = [...new Set(groups.flatMap(g => g.bar.map(s => s.k)))].sort((a, b) => rank(a) - rank(b));
  const legend = [];
  let lx = 0, ly = 0;
  for (const k of keys) {
    const t = `${STACK_WORD[k] || BLOCK_WORD[k] || k} · ${STACK_SHORT[k] || k}`, iw = 13 + wide(t, FSS) + 14;
    if (lx && lx + iw > boxW) { lx = 0; ly += 12; }
    legend.push({ k, t, x: lx, y: ly });
    lx += iw;
  }
  const legH = keys.length ? ly + 12 : 0;
  const nameW = Math.min(110, Math.max(...groups.map(g => Math.max(wide(nameOf(g), FS), g.floors.length > 1 ? wide(`${g.floors.length} floors alike`, FSS) : 0))) + 16);
  const markW = 52, x0 = nameW, barW = boxW - nameW - markW - 6, head = 14;
  const avail = boxH - head - 12 - legH;
  const p = Math.min(24, avail / floors.length), gap = Math.min(3, p * 0.2);
  const tone = k => (k === "spare" || k === "void" ? "#ffffff" : BLOCK_TONE[k] || "#eeeeec");
  const out = [];
  let y = head, lastMark = -Infinity, lastName = -Infinity;
  out.push(`<text x="${x0 + barW + 6}" y="8" font-size="${FSS}" font-weight="600" letter-spacing="0.5" fill="${MUTED}">LEVEL</text>`);
  for (const g of [...groups].reverse()) {
    const n = g.floors.length, gh = n * p - gap, mid = y + gh / 2;
    // the block: each segment the group's height, a hairline between its floors, the plate outlined
    let x = x0;
    for (const s of g.bar) {
      const w = barW * s.share;
      out.push(`<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${w.toFixed(1)}" height="${gh.toFixed(1)}" fill="${tone(s.k)}" stroke="#ffffff" stroke-width="0.75"/>`);
      s.x = x; s.w = w;
      x += w;
    }
    for (let i = 1; i < n; i++) out.push(`<line x1="${x0}" y1="${(y + i * p - gap / 2).toFixed(1)}" x2="${(x0 + barW).toFixed(1)}" y2="${(y + i * p - gap / 2).toFixed(1)}" stroke="#ffffff" stroke-width="${Math.max(0.5, gap).toFixed(2)}"/>`);
    out.push(`<rect x="${x0}" y="${y.toFixed(1)}" width="${barW.toFixed(1)}" height="${gh.toFixed(1)}" fill="none" stroke="${RULE}" stroke-width="0.5"/>`);
    // the segments' words, once a group, where the block is tall enough to hold them
    if (gh >= FS + 1) for (const s of g.bar) {
      const tail = s.n ? ` × ${s.n}` : "", room = s.w - 6;
      const lab = [`${STACK_WORD[s.k] || BLOCK_WORD[s.k] || s.k}${tail}`, `${STACK_SHORT[s.k] || ""}${tail}`, STACK_SHORT[s.k] || ""].find(t => t && wide(t, FS) <= room);
      if (lab) out.push(`<text x="${(s.x + 3).toFixed(1)}" y="${(mid + FS * 0.35).toFixed(1)}" font-size="${FS}" fill="${INK}">${h(lab)}</text>`);
    }
    // the floors' name, a bracket where several are alike
    if (n > 1) out.push(`<path d="M${x0 - 4} ${(y + 0.5).toFixed(1)} h-3 V${(y + gh - 0.5).toFixed(1)} h3" fill="none" stroke="${MUTED}" stroke-width="0.6"/>`);
    const two = n > 1 && gh >= 2 * FS + 4;
    if (mid - (two ? FS : FS / 2) >= lastName + 1 && gh >= FS - 1) {
      out.push(`<text x="0" y="${(two ? mid - 1.5 : mid + FS * 0.35).toFixed(1)}" font-size="${FS}" fill="${INK}">${h(nameOf(g))}</text>`);
      if (two) out.push(`<text x="0" y="${(mid + FSS + 0.5).toFixed(1)}" font-size="${FSS}" fill="${MUTED}">${h(`${n} floors alike`)}</text>`);
      lastName = mid + (two ? FSS + 2 : FS / 2);
    }
    // each floor's level at the foot of its row: a tick every floor, the figure where it does not touch the last
    for (let i = n - 1; i >= 0; i--) {
      const fy = y + (n - i) * p - gap, fl = g.floors[i];
      out.push(`<line x1="${(x0 + barW + 1).toFixed(1)}" y1="${fy.toFixed(1)}" x2="${(x0 + barW + 4).toFixed(1)}" y2="${fy.toFixed(1)}" stroke="${MUTED}" stroke-width="0.5"/>`);
      const named = i === 0 || i === n - 1;
      if (named && fy - lastMark >= FSS + 2) {
        out.push(`<text x="${(x0 + barW + 6).toFixed(1)}" y="${(fy + FSS * 0.35).toFixed(1)}" font-size="${FSS}" fill="${MUTED}">${mark(zOf(fl))}</text>`);
        lastMark = fy;
      }
    }
    y += n * p;
  }
  const ky = y + 10;
  for (const e of legend) out.push(`<rect x="${e.x}" y="${(ky + e.y).toFixed(1)}" width="9" height="7" fill="${tone(e.k)}" stroke="${MUTED}" stroke-width="0.4"/><text x="${e.x + 13}" y="${(ky + e.y + 6.4).toFixed(1)}" font-size="${FSS}" fill="${MUTED}">${h(e.t)}</text>`);
  const H = ky + legH;
  const said = groups.map(g => `${nameOf(g)}: ${g.bar.filter(s => s.k !== "spare").map(s => `${STACK_WORD[s.k] || s.k}${s.n ? ` × ${s.n}` : ""}`).join(", ")}`).reverse().join("; ");
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${boxW.toFixed(1)} ${H.toFixed(1)}" style="width:${boxW.toFixed(1)}pt;height:${H.toFixed(1)}pt" role="img" aria-label="${h(`Stacking, top floor first. ${said}`)}" font-family="'IBM Plex Sans', 'Helvetica Neue', Arial, sans-serif">${out.join("")}</svg>`;
}

/* The floor plans' room on a page (points) and the scales they are drawn at: every plan in the package at one
   standard scale, as a set of drawings is. */
const PLANS = { w: 15.8 * IN, h: 8.3 * IN, gapX: 25, gapY: 14, head: 17, padL: 22, padT: 16, padR: 48, padB: 44 };
const SCALES = [50, 75, 100, 125, 150, 200, 250, 300, 400, 500, 750, 1000, 1250, 1500, 2000, 2500, 5000];
const ptPerM = d => 2834.6 / d;                                  // 1 m at 1:d, in points (1 mm = 2.8346 pt)

/* A plate's turn on the page: the quarter turn nearest north (project north), as the floor picker's plans are. */
function plateTurn(Lay, bearing) {
  const p = Lay.plate || {}, Wm = Number(p.width_m) || 1, Dm = Number(p.depth_m) || 1;
  const plateBearing = bearing == null ? null : bearing - (Number(p.angle_deg) || 0);
  const turn = plateBearing == null ? 0 : projectTurn(plateBearing);
  const quarter = Math.abs(turn) === 90;
  return { p, Wm, Dm, plateBearing, turn, quarter, fw: quarter ? Dm : Wm, fd: quarter ? Wm : Dm };
}

/* How the plans sit on the pages: the columns and rows of plans a page takes and the one scale they share. The fewest
   pages at a scale no more than two steps smaller than one plan to a page would take, then the largest scale. */
function plansLayout(exts, count) {
  const fw = Math.max(...exts.map(e => e.fw)), fd = Math.max(...exts.map(e => e.fd));
  const fit = (c, r) => {
    const cw = (PLANS.w - (c - 1) * PLANS.gapX) / c, ch = (PLANS.h - (r - 1) * PLANS.gapY) / r - PLANS.head;
    const sm = Math.min((cw - PLANS.padL - PLANS.padR) / fw, (ch - PLANS.padT - PLANS.padB) / fd);
    return { c, r, cw, sm, d: SCALES.find(x => ptPerM(x) <= sm) || null };
  };
  const one = fit(1, 1);
  if (!one.d) return { ...one, s: one.sm, sheets: count };
  const limit = SCALES[Math.min(SCALES.indexOf(one.d) + 2, SCALES.length - 1)];
  let best = null;
  for (let c = 1; c <= 3; c++) for (let r = 1; r <= 3; r++) {
    const o = fit(c, r);
    if (!o.d || o.d > limit) continue;
    o.sheets = Math.ceil(count / (c * r));
    if (!best || o.sheets < best.sheets || (o.sheets === best.sheets && (o.d < best.d || (o.d === best.d && c * r < best.c * best.r)))) best = o;
  }
  best = best || { ...one, sheets: count };
  return { ...best, s: ptPerM(best.d) };
}

/* One floor of the plans, drawn for this paper at the package's scale `s` (points to the metre) in a cell `cellW` wide:
   the blocks in the plans' tones, named and measured, the plate's two overall dimensions pulled to its right and its
   foot on thin lines, the street named on its side, a scale bar at the foot left and the north arrow in the bottom
   right corner (Kai's drawing conventions, 8 Dec 2026). The plate is turned to project north; the arrow shows true
   north. The drawing is as tall as the plate needs, so the bar and the arrow sit under it. */
function floorSvg(Lay, fl, cellW, s, { bearing = null, street = "" } = {}) {
  const { p, Wm, Dm, plateBearing, turn, quarter, fw, fd } = plateTurn(Lay, bearing);
  const { padL, padT, padR, padB } = PLANS;
  const boxW = cellW, boxH = padT + fd * s + padB;
  const x0 = padL + ((boxW - padL - padR) - fw * s) / 2, y0 = padT;
  // a point in the plate's own frame (street at the foot, x along the width) to the page, turned by `turn` clockwise
  const P = (u, v) => {
    const [a, b] = turn === 90 ? [Dm - v, u] : turn === -90 ? [v, Wm - u] : turn === 180 || turn === -180 ? [Wm - u, Dm - v] : [u, v];
    return [x0 + a * s, y0 + b * s];
  };
  const rect = (u, v, w, d) => { const A = P(u, v), B = P(u + w, v + d); return { x: Math.min(A[0], B[0]), y: Math.min(A[1], B[1]), w: Math.abs(B[0] - A[0]), d: Math.abs(B[1] - A[1]) }; };
  const f = v => v.toFixed(1);
  const zones = (fl.zones || []).map(z => {
    const v = Dm - ((z.y - (p.y || 0)) + z.d);                 // the plate's frame from its far edge, so the street is at the foot
    const R = rect(z.x - (p.x || 0), v, z.w, z.d);
    const key = BLOCK_TONE[z.block] ? z.block : (z.unit && BLOCK_TONE[z.unit] ? z.unit : z.block);
    const tone = key === "spare" || key === "void" ? "#ffffff" : BLOCK_TONE[key] || "#eeeeec";
    const full = z.name ? String(z.name) : z.block === "other" ? String(z.label || "Other") : (ZONE_SHORT[z.block] ?? ZONE_SHORT[z.unit] ?? String(z.block || "").replace(/_/g, " "));
    const fsz = R.w > 30 ? 6.6 : 5.6;
    const name = fitWords(full, R.w - 4, fsz);
    const big = R.w > 34 && R.d > 24 && z.block !== "corridor" && z.block !== "spare";
    const area = z.area_m2 ?? z.w * z.d;
    return `<rect x="${f(R.x)}" y="${f(R.y)}" width="${f(Math.max(0.5, R.w))}" height="${f(Math.max(0.5, R.d))}" fill="${tone}" stroke="#5f6672" stroke-width="0.45"${key === "spare" || key === "void" ? ' stroke-dasharray="3 2"' : ""}/>`
      + (z.accessible ? `<circle cx="${f(R.x + 5)}" cy="${f(R.y + 5)}" r="2.2" fill="#245f9c"/>` : "")
      + (name && R.w > 14 && R.d > 11 ? `<text x="${f(R.x + R.w / 2)}" y="${f(R.y + R.d / 2 + (big ? -1.5 : 2.4))}" font-size="${fsz}" text-anchor="middle" fill="#1f2933"><title>${h(full)}</title>${h(name)}</text>` : "")
      + (big ? `<text x="${f(R.x + R.w / 2)}" y="${f(R.y + R.d / 2 + 7)}" font-size="5.4" text-anchor="middle" fill="#5f6672">${h(fmtNum(Math.round(area)))} m²</text>` : "");
  }).join("");
  const plate = rect(0, 0, Wm, Dm);
  const right = plate.x + plate.w, foot = plate.y + plate.d;
  // the dimensions: to the right and at the foot, thin, with slash ticks and extension lines
  const dimH = foot + 14, dimV = right + 14, tick = (x, y) => `<line x1="${f(x - 2.6)}" y1="${f(y + 2.6)}" x2="${f(x + 2.6)}" y2="${f(y - 2.6)}" stroke="#1f2933" stroke-width="0.5"/>`;
  const dims = `<g class="dims" stroke="#1f2933" stroke-width="0.3" fill="none">
      <line x1="${f(plate.x)}" y1="${f(foot + 3)}" x2="${f(plate.x)}" y2="${f(dimH + 3)}"/><line x1="${f(right)}" y1="${f(foot + 3)}" x2="${f(right)}" y2="${f(dimH + 3)}"/>
      <line x1="${f(plate.x - 3)}" y1="${f(dimH)}" x2="${f(right + 3)}" y2="${f(dimH)}"/>
      <line x1="${f(right + 3)}" y1="${f(plate.y)}" x2="${f(dimV + 3)}" y2="${f(plate.y)}"/><line x1="${f(right + 3)}" y1="${f(foot)}" x2="${f(dimV + 3)}" y2="${f(foot)}"/>
      <line x1="${f(dimV)}" y1="${f(plate.y - 3)}" x2="${f(dimV)}" y2="${f(foot + 3)}"/></g>
    ${tick(plate.x, dimH)}${tick(right, dimH)}${tick(dimV, plate.y)}${tick(dimV, foot)}
    <text x="${f(plate.x + plate.w / 2)}" y="${f(dimH - 2.5)}" font-size="6.4" text-anchor="middle" fill="#1f2933">${h(num(quarter ? Dm : Wm, 2))} m</text>
    <text x="${f(dimV - 2.5)}" y="${f(plate.y + plate.d / 2)}" font-size="6.4" text-anchor="middle" fill="#1f2933" transform="rotate(-90 ${f(dimV - 2.5)} ${f(plate.y + plate.d / 2)})">${h(num(quarter ? Wm : Dm, 2))} m</text>`;
  // the street on its side of the plate; at the foot or the right it stands past the dimension line
  const side = turn === 90 ? "left" : turn === -90 ? "right" : turn === 180 || turn === -180 ? "top" : "foot";
  const st = street ? String(street) : "street";
  const streetText = side === "foot" ? `<text x="${f(plate.x + plate.w / 2)}" y="${f(dimH + 11)}" font-size="6.2" letter-spacing="0.6" text-anchor="middle" fill="#5f6672">${h(st.toUpperCase())}</text>`
    : side === "top" ? `<text x="${f(plate.x + plate.w / 2)}" y="${f(plate.y - 6)}" font-size="6.2" letter-spacing="0.6" text-anchor="middle" fill="#5f6672">${h(st.toUpperCase())}</text>`
    : side === "left" ? `<text x="${f(plate.x - 8)}" y="${f(plate.y + plate.d / 2)}" font-size="6.2" letter-spacing="0.6" text-anchor="middle" fill="#5f6672" transform="rotate(-90 ${f(plate.x - 8)} ${f(plate.y + plate.d / 2)})">${h(st.toUpperCase())}</text>`
    : `<text x="${f(dimV + 11)}" y="${f(plate.y + plate.d / 2)}" font-size="6.2" letter-spacing="0.6" text-anchor="middle" fill="#5f6672" transform="rotate(-90 ${f(dimV + 11)} ${f(plate.y + plate.d / 2)})">${h(st.toUpperCase())}</text>`;
  // a scale bar under the plan at its left, its figures under it: a round length near a fifth of the plate
  const len = [2, 5, 10, 20, 25, 50, 100].find(v => v >= fw / 5) || 100, bx = plate.x, by = foot + 32;
  const bar = `<g class="scalebar"><rect x="${f(bx)}" y="${f(by - 3)}" width="${f(len * s / 2)}" height="3" fill="#1f2933"/><rect x="${f(bx + len * s / 2)}" y="${f(by - 3)}" width="${f(len * s / 2)}" height="3" fill="#ffffff" stroke="#1f2933" stroke-width="0.4"/>
    <text x="${f(bx)}" y="${f(by + 7.5)}" font-size="5.6" text-anchor="middle" fill="#1f2933">0</text><text x="${f(bx + len * s / 2)}" y="${f(by + 7.5)}" font-size="5.6" text-anchor="middle" fill="#1f2933">${len / 2}</text><text x="${f(bx + len * s)}" y="${f(by + 7.5)}" font-size="5.6" text-anchor="middle" fill="#1f2933">${len} m</text></g>`;
  const arrow = plateBearing != null ? northArrow(Math.min(boxW - 12, dimV + 30), foot + 30, plateBearing - turn, 6.4) : "";
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${f(boxW)} ${f(boxH)}" style="width:${f(boxW)}pt;height:${f(boxH)}pt" font-family="IBM Plex Sans, Helvetica, Arial, sans-serif" role="img" aria-label="${h(fl.name || "Floor plan")}, project north up">
      <rect x="${f(plate.x)}" y="${f(plate.y)}" width="${f(plate.w)}" height="${f(plate.d)}" fill="#ffffff"/>${zones}
      <rect x="${f(plate.x)}" y="${f(plate.y)}" width="${f(plate.w)}" height="${f(plate.d)}" fill="none" stroke="#1f2933" stroke-width="1.1"/>
      ${dims}${streetText}${bar}${arrow}</svg>`;
}

/* The floors of every building, identical floors in a row drawn once ("Levels 2 to 5"). */
function floorGroups(lay) {
  const others = (lay.others || []).filter(o => o && o.plate && o.floors);
  const all = others.length ? [lay, ...others].sort((a, b) => ((a.building || {}).index || 0) - ((b.building || {}).index || 0)) : [lay];
  const many = all.length > 1, out = [];
  const sig = fl => JSON.stringify((fl.zones || []).map(z => [z.block, z.unit || "", Math.round(z.x * 100), Math.round(z.y * 100), Math.round(z.w * 100), Math.round(z.d * 100)]));
  for (const B of all) {
    let run = null;
    for (const fl of B.floors || []) {
      const k = sig(fl);
      if (run && run.sig === k) { run.last = fl; continue; }
      run = { B, first: fl, last: fl, sig: k, building: many ? String((B.building || {}).name || "") : "" };
      out.push(run);
    }
  }
  return out.map(g => {
    const a = /^Level (\d+)$/.exec(g.first.name || ""), b = /^Level (\d+)$/.exec(g.last.name || "");
    const name = g.first === g.last ? g.first.name : a && b ? `Levels ${a[1]} to ${b[1]}` : `${g.first.name} to ${g.last.name}`;
    const n = g.first === g.last ? 1 : (g.last.level - g.first.level + 1);
    return { ...g, name, n };
  });
}

/* A district's schedule as the rule stack holds it (the rules loaded on the page, state.rules): for the zoning in force
   when the run reads a tested district, whose own limits the ledger does not carry. Numbers only; null where the
   schedule, as entered, does not set the figure. */
function scheduleIn(d) {
  if (!d) return null;
  const rules = state.rules || [];
  const of = check => rules.find(r => r.check === check && !(r.applies_to_cd1 || []).length
    && (r.applies_to_districts || []).some(x => x !== "*" && String(x).toUpperCase() === String(d).toUpperCase())) || null;
  const n = (r, k) => { const v = r && r.params ? r.params[k] : null; return typeof v === "number" ? v : null; };
  const fsr = of("district_outright_fsr"), ht = of("district_outright_height"), sb = of("district_setbacks"), use = of("district_outright_use");
  if (!fsr && !ht && !sb && !use) return null;
  const sp = (sb && sb.params) || {}, ext = sp.exterior_side_yard || {};
  const sa = sp.site_area_min && typeof sp.site_area_min.m2 === "number" ? sp.site_area_min : null;
  const sf = sp.site_frontage_max || sp.site_frontage_none || null;
  return {
    fsr: n(fsr, "max_fsr") ?? n(fsr, "max_fsr_outright"), homes: n(fsr, "max_dwelling_units"), height: n(ht, "max_height_m") ?? n(ht, "max_height_m_outright"),
    storeys: n(ht, "max_storeys"), front: n(sb, "min_front_yard_m"), side: n(sb, "min_side_yard_m"), rear: n(sb, "min_rear_yard_m"),
    ext: typeof ext.min_m === "number" && ext.min_m > 0 ? ext.min_m : n(sb, "min_exterior_side_yard_m"),
    // the site the schedule asks for (a least area; a frontage at most, or none set), where the rule records it
    siteArea: sa ? { m2: sa.m2, use: sa.use || "", clause: sa.clause || "" } : null,
    frontage: sf ? { max: typeof sf.m === "number" ? sf.m : null, none: !!sp.site_frontage_none, use: sf.use || "", clause: sf.clause || "" } : null,
    coverage: n(sb, "max_site_coverage"), uses: use && use.params ? use.params.uses || null : null,
    fsrClause: fsr && fsr.source ? (/s\.\d+(?:\.\d+)*/.exec(String(fsr.source.section || "")) || [""])[0] : "",   // the first clause it names
  };
}

/* The housing uses a schedule lists, as a planner reads them: those allowed outright first, then those the Director
   may allow, and a count of the rest (a hospital or a social service centre is not this proposal's question; RT-3's
   nine uses had filled a cell of the overview). */
const HOUSING_USE = /dwelling|residential|apartment|multiplex|townhouse|rowhouse|duplex|triplex|infill|housing|residence/i;
function usesWords(uses) {
  if (!uses || typeof uses !== "object") return "";
  const all = Object.entries(uses).filter(([, x]) => x && x.approval);
  const homesUse = all.filter(([k]) => HOUSING_USE.test(k));
  const of = a => homesUse.filter(([, x]) => x.approval === a).map(([k]) => k);
  const o = of("outright"), c = of("conditional"), rest = all.length - homesUse.length;
  return [o.length ? `Outright: ${o.join(", ")}` : "", c.length ? `Conditional: ${c.join(", ")}` : "", rest ? `${rest} other ${rest === 1 ? "use" : "uses"} listed` : ""].filter(Boolean).join(". ");
}

/* What the package says of a figure against its limit (8 Dec 2026, the planner's review: "Pass", "Fail" and
   "Conditional" are the tool's states, not an applicant's position). The figures decide where both are known.
   Returns [status class, words]. */
function standing(r, route, sought = false) {
  if (!r) return ["na", "Not checked"];
  // against a district sought, past its limits is a question for staff (a relaxation under it, or a CD-1), never
  // "rezoning sought": the rezoning to that district does not set its limits. On a CD-1 lot, the same: a figure past
  // the CD-1's is a departure staff advise on, or an amendment to the CD-1.
  sought = sought || route === "cd1";
  if (r.limit_kind === "listed") {
    if (r.status === "pass") return ["pass", "Listed outright"];
    // a conditional use is the schedule's own route, not a departure from it
    if (r.status === "conditional") return ["info", "Conditional use: the Director's approval"];
    if (r.status === "fail") return ["conditional", sought ? "Not listed: question for staff" : route === "rezoning" ? "Not listed: rezoning sought" : "Not listed: staff to advise"];
    return ["uncertain", "Staff to advise"];
  }
  if (r.limit != null && r.proposed != null && isFinite(Number(r.limit)) && isFinite(Number(r.proposed))) {
    const over = r.limit_kind === "maximum" ? Number(r.proposed) > Number(r.limit) + 1e-9 : r.limit_kind === "minimum" ? Number(r.proposed) < Number(r.limit) - 1e-9 : false;
    if (over && route === "approved") return ["info", "Set by the rezoning"];
    if (over && r.limit_kind === "minimum") return ["conditional", sought ? "Below minimum: question for staff" : route === "rezoning" ? "Below minimum: rezoning sought" : "Below minimum: relaxation sought"];
    if (over) return ["conditional", sought ? "Exceeds: question for staff" : route === "rezoning" ? "Exceeds: rezoning sought" : "Exceeds: variance sought"];
    return r.status === "uncertain" ? ["uncertain", "Staff to advise"] : ["pass", "Meets"];
  }
  if (r.status === "pass") return ["pass", "Meets"];
  if (r.status === "info") return ["info", "For information"];
  if (r.status === "not_applicable") return ["na", "Not applicable"];
  return ["uncertain", "Staff to advise"];
}
const said = ([cls, words]) => `<span class="st st-${h(cls)}">${h(words)}</span>`;
// a rule's own status in the package's words, for the policy and clause tables
const RULE_WORDS = { pass: ["pass", "Meets as proposed"], conditional: ["uncertain", "Staff to advise"], uncertain: ["uncertain", "Staff to advise"],
  fail: ["conditional", "Does not meet: see the variances"], info: ["info", "For information"], not_applicable: ["na", "Not applicable"] };
const ruleSaid = s => said(RULE_WORDS[s] || ["na", "Not checked"]);
/* A clause as read, on the approval route: a district's outright limit the proposal passes is the rezoning's to set, or
   the rezoning or the variance sought; never "does not meet" under a CD-1 Council approved (the planner's review). */
function clauseState(r, route) {
  const check = String(r.check || "");
  if (/^district_/.test(check)) {
    if (route === "approved" && ["fail", "conditional"].includes(r.status)) return ["info", "Set by the rezoning"];
    if (route === "rezoning" && r.status === "fail") return ["conditional", "Exceeds: rezoning sought"];
    if (route === "relax" && r.status === "fail") return ["conditional", "Exceeds: variance sought"];
    if (route === "cd1" && r.status === "fail") return ["conditional", "Exceeds: question for staff"];
  }
  // under a rezoning Council approved, the policy it was approved under is not reopened (the finish review: A1 read
  // "Staff to advise" on 998 E 19th Ave, asking staff to advise again on an approved rezoning)
  if (route === "approved" && /^rezoning_policy/.test(check) && r.status !== "not_applicable") return ["info", "Settled at the rezoning"];
  return RULE_WORDS[r.status] || ["na", "Not checked"];
}
const clauseSaid = (r, route) => said(clauseState(r, route));

/* The family-unit policy read on the homes as drawn (the ledger reads the option's count: "48 of 120 units" beside a
   package that draws 98). Returns [what it asks, [status, words]], or null where the run holds no minimum. */
function familyOnDrawn(fam, homes) {
  const v = (fam && fam.values) || {}, min2 = v.min_two_plus_bed_share, min3 = v.min_three_plus_bed_share;
  const total = homes.reduce((t, r) => t + r[2], 0);
  if (min2 == null || !total) return null;
  const two = homes.filter(([k]) => ["two_bed", "three_bed_plus", "four_bed"].includes(k)).reduce((t, r) => t + r[2], 0);
  const three = homes.filter(([k]) => ["three_bed_plus", "four_bed"].includes(k)).reduce((t, r) => t + r[2], 0);
  const ok = two / total >= min2 - 1e-9 && (min3 == null || three / total >= min3 - 1e-9);
  const words = `${two} of the ${total} homes as drawn (${pct(two / total)}) have two bedrooms or more${min3 != null ? `, ${three} (${pct(three / total)}) three or more` : ""}, against the policy's ${pct(min2)}${min3 != null ? ` and ${pct(min3)}` : ""}.`;
  return [words, ok ? ["pass", "Meets as drawn"] : ["conditional", "Below the policy's minimum: staff to advise"]];
}

/* The facts the package and its generation flow share (preapp-flow.js asks for what these leave open): the approval
   route, the zoning in force and the district read, the variances, the questions drafted for staff, the homes as drawn,
   the lot today from the open data, and what would stop the package going out. `info` is the flow's (all optional). */
export function preappFacts(run, info = {}) {
  const L = run.ledger, site = L.inputs.site || {}, opt = L.inputs.option || {}, ans = L.summary.answers || {};
  const g = run.guidelines || null, lay = run.layout || null, m = run.massing || null;
  const P = info.project || {};
  const pm = m ? (m.masses || []).find(x => x.name === "proposed") || null : null;
  const tested = !!(g && g.basis === "tested");
  const inForce = (g && g.in_force) || districtOf(site) || null;
  const district = (g && g.district) || inForce;
  const approved = !!(ans.allowed && ans.allowed.by_rezoning && ans.allowed.by_rezoning.verdict === "approved");
  const rts = ans.allowed && ans.allowed.routes;
  const outrightYes = rts ? /^yes/.test(rts.outright.verdict || "") : /^yes/.test((ans.allowed && ans.allowed.outright && ans.allowed.outright.verdict) || "");
  // a lot already zoned CD-1, with no rezoning sought: a development permit under that CD-1, never "outright" (the
  // finish review, 8 Dec 2026, on 1010 Expo Blvd: "Outright: the proposal meets the schedule's figures")
  const cd1Lot = !approved && !tested && /^CD-1/i.test(String(inForce || ""));
  const route = approved ? "approved" : tested ? "rezoning" : cd1Lot ? "cd1"
    : outrightYes ? "outright"
    : rts && rts.discretion && rts.discretion.verdict === "possible" ? "relax"
    : rts && ["needed", "yes", "not yet confirmed"].includes(rts.rezoning.verdict) ? "rezoning" : "relax";
  // the scheme's figures: the floor area tested against the zoning, the plans' homes
  const storeys = (pm && pm.storeys) || opt.storeys || null, height = (pm && pm.height_m) || opt.height_m || null;
  const gfa = (pm && pm.gfa_m2) || opt.gfa_m2 || null;
  const area = Number(site.site_area_m2) || null;
  const fsr = pm && pm.fsr != null ? pm.fsr : gfa && area ? gfa / area : null;
  const homes = homesOf(opt, lay);
  const asked = lay && lay.units_total != null ? lay.units_total : UNITS.reduce((t, [k]) => t + (Number((opt.units || {})[k]) || 0), 0);
  const drawn = lay && lay.units_placed != null ? lay.units_placed : homes.reduce((t, r) => t + r[2], 0);
  // the figures the zoning table compares, the package's own numbers standing in where the ledger left none
  const own = { "Floor space ratio": fsr, "Building height": height };
  // a figure drawn other than the option's (the engine's `drawn`, package.guidelines): the row stands on the drawn
  // figure and its standing, so the Meets column and the departures read what the drawings show (8 Dec 2026, an
  // architects' panel: "7.29 … Meets" where the ledger had tested 2.40)
  const rows = ((g && g.rows) || []).filter(r => r.figure).map(r => (r.drawn != null ? { ...r, asked: r.proposed, proposed: r.drawn, status: r.drawn_status || r.status }
    : r.proposed == null && own[r.figure] != null ? { ...r, proposed: Math.round(own[r.figure] * 100) / 100 } : r));
  const cd1 = P.cd1 || {};
  // the by-law's number is the architect's, from the flow: the site's `cd1_bylaw_number` is the CD-1's own number
  // (324 in "CD-1 (324)"), not its by-law's (7248), and had printed as "By-law No. 324"
  const bylaw = String(cd1.bylaw || "").trim();
  /* The zoning in words. Council's approval of a rezoning is not the CD-1 by-law's enactment (the finish review): with
     a by-law number or an enactment date the lot is zoned CD-1; without them it is still zoned as it was, with the
     rezoning approved and its enactment to be confirmed. */
  const approvedOn = opt.rezoning_approved_on ? dateWords(opt.rezoning_approved_on) : "";
  const enactedOn = String(cd1.enacted || "").trim();
  const enacted = approved && !!(bylaw || enactedOn);
  const cd1Name = cd1Lot ? `${inForce}${bylaw ? ` (By-law No. ${bylaw})` : ""}` : `CD-1${bylaw ? ` (By-law No. ${bylaw})` : ""}`;
  const zoning = approved
    ? (enacted ? { short: cd1Name, long: `${cd1Name}${enactedOn ? `, enacted ${dateWords(enactedOn)}` : ""}, rezoned from ${inForce || "the district before it"}` }
      : { short: `${inForce || "As found"}; CD-1 approved`, long: `${inForce || "The district as found"}, with a rezoning to CD-1 Council approved${approvedOn ? ` on ${approvedOn}` : ""}; the CD-1 by-law's enactment to be confirmed` })
    : cd1Lot ? { short: cd1Name, long: cd1Name }
    : tested ? { short: `${inForce || "As found"}; ${district} sought`, long: `${inForce || "As found"}, with a rezoning to ${district} sought` }
    : { short: inForce || "", long: inForce || "Not found" };
  // what goes past a limit, each with what it is set against
  const variances = [];
  const push = v => { if (!variances.some(x => x.key === v.key)) variances.push(v); };
  if (approved) {
    const lim = [["fsr", "Floor space ratio", fsr, Number(cd1.fsr), ""], ["height", "Building height", height, Number(cd1.height_m), "m"], ["storeys", "Storeys", storeys, Number(cd1.storeys), ""]];
    for (const [key, figure, proposed, limit, unit] of lim) {
      if (proposed != null && limit > 0 && Number(proposed) > limit + 1e-9) push({ key, figure, proposed, limit, unit, kind: "maximum", against: `the CD-1${bylaw ? ` (By-law ${bylaw})` : ""}`, clause: "" });
    }
  } else {
    for (const r of rows) {
      const [cls, words] = standing(r, route);
      if (cls !== "conditional") continue;
      if (r.limit_kind === "listed") {
        if (r.status !== "fail") continue;
        push({ key: "use", figure: "Use", proposed: r.proposed || r.building, limit: null, unit: "", kind: "listed", against: district, clause: clauseHead(r.clause), words });
        continue;
      }
      push({ key: r.figure, figure: r.figure, proposed: r.proposed, limit: r.limit, unit: r.unit || "", kind: r.limit_kind, against: district, clause: clauseFor(r.clause, r.figure), words });
    }
    // site coverage, where the schedule sets a maximum and the footprint is known; its clause from the yard rule's list
    const sch = scheduleIn(district);
    const cov = coverageOf(pm, lay, area);
    const covRow = rows.find(r => /\(site coverage/i.test(String(r.clause || "")));
    if (sch && sch.coverage != null && cov != null && cov > sch.coverage + 1e-9)
      push({ key: "coverage", figure: "Site coverage", proposed: cov, limit: sch.coverage, unit: "%", kind: "maximum", against: district, clause: covRow ? clauseFor(covRow.clause, "site coverage") : "" });
    // the density, where the ledger holds no row for it but the schedule sets one (a tested district's FSR)
    if (!rows.some(r => r.figure === "Floor space ratio") && sch && sch.fsr != null && fsr != null && fsr > sch.fsr + 0.005)
      push({ key: "Floor space ratio", figure: "Floor space ratio", proposed: Math.round(fsr * 100) / 100, limit: sch.fsr, unit: "", kind: "maximum", against: district, clause: sch.fsrClause || "" });
    // the district sought must list the building at all (the finish review: RM-8 lists no Multiple Dwelling, and the
    // package said "Staff to advise" of an apartment building there)
    const u = tested && sch ? useIn(sch.uses, opt) : null;
    const useRow = rows.find(r => r.limit_kind === "listed");
    if (u && !u.found.length) push({ key: "use", figure: "Use", proposed: u.what, limit: null, unit: "", kind: "listed", against: district, clause: useRow ? clauseHead(useRow.clause) : "" });
  }
  // a rezoning policy's benchmark (the Interim Rezoning Policy's height and density): what staff first read a rezoning
  // against. Under an approved CD-1 whose own limit is given, the CD-1 governs and the benchmark is history.
  const cd1Sets = { benchmark_height: approved && Number(cd1.height_m) > 0, benchmark_fsr: approved && Number(cd1.fsr) > 0 };
  for (const r of L.results || []) {
    if (!/^rezoning_policy/.test(String(r.check || "")) || r.status === "not_applicable") continue;
    const v = r.values || {}, src = { ...(r.source || {}), section: String((r.source || {}).section || "").split(";")[0].trim() };
    const policy = src.title ? String(src.title).split(/[,:(]/)[0].trim() : r.title;
    const bh = Array.isArray(v.benchmark_height_m) ? v.benchmark_height_m : v.benchmark_height_m != null ? [v.benchmark_height_m] : null;
    if (bh && v.height_m != null && Number(v.height_m) > Math.max(...bh) + 1e-9 && !cd1Sets.benchmark_height)
      push({ key: "benchmark_height", figure: "Height above the policy's benchmark", proposed: v.height_m, limit: bh, unit: "m", kind: "maximum", against: policy, clause: src.section || "" });
    if (v.benchmark_fsr != null && v.fsr != null && Number(v.fsr) > Number(v.benchmark_fsr) + 0.005 && !cd1Sets.benchmark_fsr)
      push({ key: "benchmark_fsr", figure: "Density above the policy's benchmark", proposed: v.fsr, limit: v.benchmark_fsr, unit: "", kind: "maximum", against: policy, clause: src.section || "" });
  }
  const ORDER = ["benchmark_height", "use", "Floor space ratio", "fsr", "benchmark_fsr", "Building height", "height", "storeys", "coverage", "Site frontage", "Front yard", "Side yard", "Exterior side yard (corner)", "Rear yard", "Lane yard"];
  variances.sort((a, b) => (ORDER.indexOf(a.key) + 1 || 99) - (ORDER.indexOf(b.key) + 1 || 99));
  if (tested) for (const v of variances) if (v.against === district && v.kind !== "listed") v.sought = true;
  const policy = String(P.policy || "").trim() || (["rezoning", "approved"].includes(route) ? policyOf(L, opt) : "");
  const kind = ENQUIRY_KINDS[P.kind] ? P.kind : ["approved", "cd1"].includes(route) ? "dp_cd1" : route === "rezoning" ? "rezoning" : route === "relax" && variances.length ? "dp_relax" : "dp";
  const kindWords = kind === "dp_cd1" ? `Development permit enquiry under ${cd1Lot || enacted ? cd1Name : "the CD-1"}` : ENQUIRY_KINDS[kind];
  // the questions drafted for staff: one per variance (the yards together, as a planner reads them), then what only a
  // rezoning planner can say, then the open items that are staff's to answer. The rest of the run's open items are
  // the applicant's own work (a yard clause to read, a survey to commission) and stay out (8 Dec 2026: "Yards not
  // checked: no RM-1 yard rule in the rules?" had reached the letter as a question).
  const YARDS = ["Front yard", "Side yard", "Exterior side yard (corner)", "Rear yard", "Lane yard"];
  const yv = variances.filter(v => YARDS.includes(v.key) && v.unit === "m");
  const drafts = [];
  for (const v of variances) {
    if (yv.length > 1 && yv.includes(v)) {
      if (v !== yv[0]) continue;
      for (const y of yv) y.ask = "yards";
      drafts.push({ key: "yards", text: yardsQuestion(yv, route), on: true });
      continue;
    }
    drafts.push({ key: v.key, text: questionFor(v, route), on: true });
  }
  if (route === "rezoning" && !policy) drafts.push({ key: "policy", text: "We have identified no enabling policy for this rezoning; does one apply, and would staff support a rezoning under it?", on: true });
  // homes rented today, and the buildings not kept: the City's Tenant Relocation and Protection Policy is a planner's
  // first question at intake (the finish review, on Keefer St: "Homes today 3, 2 rented")
  const existing = existingOf(site, info.existing || {});
  if (existing.rental > 0 && existing.keep !== true)
    drafts.push({ key: "tenants", text: `${cap(countWord(existing.rental))} ${existing.rental === 1 ? "home" : "homes"} on the lot ${existing.rental === 1 ? "is" : "are"} rented today${existing.keep === false ? ", and the buildings are to be removed" : ""}; how does the City's Tenant Relocation and Protection Policy apply, and what would staff expect with the application?`, on: true });
  const tr = (L.results || []).find(r => r.check === "tree_replacement" && !["not_applicable", "pass", "info"].includes(r.status));
  const tv = tr ? tr.values || {} : {};
  if (tr && Number(tv.shortfall) > 0 && tv.schedule_c_required != null)
    drafts.push({ key: "trees", text: `We propose ${tv.replacements_proposed ?? 0} replacement trees against the ${tv.schedule_c_required} the Protection of Trees By-law asks; would staff accept the difference, or advise where they would expect the rest?`, on: true });
  const open = [...(ans.unsure || [])];
  if (open.some(u => u.rule_id === "coverage.heritage")) drafts.push({ key: "heritage", text: "Is the site, or a building on it, on the Vancouver Heritage Register, or designated?", on: false });
  if (open.some(u => /area plan/i.test(String(u.title || "")))) drafts.push({ key: "area_plan", text: "Does an area plan or policy apply to this site beyond those named in this package?", on: false });
  // six at most go in the letter: past the sixth a draft is offered unticked
  let onCount = 0;
  for (const d of drafts) if (d.on && ++onCount > 6) d.on = false;
  const problems = [];
  if (!drawn && !asked) problems.push({ block: true, words: "The option has no homes: enter its unit mix and run the rules again before making the package." });
  else if (lay && drawn < asked) problems.push({ block: false, words: `The first plans place ${drawn} of the ${asked} homes asked: the package describes the ${drawn} drawn. Fit the rest in the block editor, or lower the count, and run again.` });
  return { route, tested, approved, cd1Lot, enacted, inForce, district, bylaw, zoning, cd1Name, policy, kind, kindWords, variances, drafts, problems, rows, homes, drawn, asked,
    storeys, height, gfa, fsr, area, existing, address: addressWords(site.address || site.id || "the site") };
}

/* Two or more yards past the schedule's minimums as one question, the way a planner reads a setback envelope. */
function yardsQuestion(yv, route) {
  const named = yv[0].against ? (/^(the\s|[A-Z]{1,4}-\d)/i.test(String(yv[0].against)) ? yv[0].against : `the ${yv[0].against}`) : "the schedule";
  const which = y => (y.key === "Side yard" ? "sides" : lc(y.figure).replace(/ yard.*$/, ""));
  const props = and(yv.map(y => `${num(y.proposed)} m at the ${which(y)}`));
  const lims = and(yv.map(y => `${num(y.limit)} m`));
  const clauses = [...new Set(yv.map(y => y.clause).filter(Boolean))];
  const what = `We propose yards of ${props}, against ${named}'s minimums of ${lims}${clauses.length ? ` (${clauses.join("; ")})` : ""}`;
  if (yv[0].sought || route === "cd1") return `${what}; could staff support them under ${yv[0].against}, or would ${route === "cd1" ? "they call for an amendment to the CD-1" : "they call for a CD-1 instead"}?`;
  const how = route === "rezoning" ? "through the rezoning" : route === "approved" ? "as departures from the CD-1" : "as relaxations by the Director of Planning";
  return `${what}; would staff support them ${how}, or advise what they would?`;
}

/* The policy a rezoning is sought under: the option's own words, else the source of the rezoning policy the ledger read.
   The option says the route as well ("CD-1 under the Interim Rezoning Policy…"): the package says the route itself, so
   only the policy is kept. */
function policyOf(L, opt) {
  if (opt.rezoning_path && !/^none/i.test(opt.rezoning_path)) { const p = String(opt.rezoning_path); const i = p.search(/\bunder\s/i); return i >= 0 ? p.slice(i + 6).trim() : p; }
  const r = (L.results || []).find(x => /^rezoning_policy/.test(String(x.check || "")) && x.status !== "not_applicable");
  return r && r.source && r.source.title ? String(r.source.title).split(/[:(]/)[0].trim() : "";
}

const propWords = v => (v.unit === "%" ? pct(v.proposed) : v.kind === "listed" ? String(v.proposed || "") : `${num(v.proposed)}${v.unit ? ` ${v.unit}` : ""}`);
const limitWords = v => (v.kind === "listed" ? `Not listed in ${v.against}` : Array.isArray(v.limit) ? `the ${v.limit.map(x => num(x)).join("–")} ${v.unit} benchmark` : v.unit === "%" ? `at most ${pct(v.limit)}` : `${v.kind === "minimum" ? "at least" : "at most"} ${num(v.limit)}${v.unit ? ` ${v.unit}` : ""}`);
const valueWords = v => (v.kind === "listed" ? `not listed in ${v.against}` : `${propWords(v)} against ${lc(limitWords(v))}`);

/* A variance as one question for staff: our position, against what and where, ending in what we ask. */
function questionFor(v, route) {
  const named = /^(the\s|[A-Z]{1,4}-\d)/i.test(String(v.against || "")) ? v.against : `the ${v.against}`;   // RM-1, the CD-1, the Interim…
  const of = `${v.against ? ` of ${named}` : ""}${v.clause ? `, ${v.clause}` : ""}`;
  const lim = Array.isArray(v.limit) ? `the ${v.limit.map(x => num(x)).join("–")} ${v.unit} benchmark` : v.unit === "%" ? `the ${pct(v.limit)} maximum`
    : `the ${num(v.limit)}${v.unit ? ` ${v.unit}` : ""} ${v.kind === "minimum" ? "minimum" : "maximum"}`;
  if (v.key === "use") return `${v.against} lists no use for ${v.proposed ? lc(v.proposed) : "this building"} as proposed; which district, or a CD-1, would staff consider?`;
  if (v.key === "benchmark_height") return `We propose a height of ${propWords(v)}, above ${lim}${of}; would staff support the additional height, or advise what they would?`;
  const what = `We propose a ${lc(v.figure).replace(/^building /, "")} of ${propWords(v)} against ${lim}${of}`;
  if (v.sought) return `${what}; could staff support it under ${v.against}, or would it call for a CD-1 instead?`;
  if (route === "cd1") return `${what}; could staff support it under ${v.against}, or would it call for an amendment to the CD-1?`;
  const how = route === "rezoning" ? "through the rezoning" : route === "approved" ? "as a departure from the CD-1" : "as a relaxation by the Director of Planning";
  return `${what}; would staff support it ${how}, or advise what they would?`;
}

/* The footprint's share of the lot: the ground the engine says the new building covers (`coverage_m2`: every
   building of a form of several), else the proposed mass's outline (shoelace), else its plate. */
function coverageOf(pm, lay, area) {
  if (!area) return null;
  if (pm && Number(pm.coverage_m2) > 0) return Number(pm.coverage_m2) / area;
  const ring = pm && Array.isArray(pm.footprint) && pm.footprint.length > 2 ? pm.footprint : null;
  let a = 0;
  if (ring) { for (let i = 0; i < ring.length; i++) { const [x1, y1] = ring[i], [x2, y2] = ring[(i + 1) % ring.length]; a += x1 * y2 - x2 * y1; } a = Math.abs(a) / 2; }
  else if (lay && lay.plate && lay.plate.width_m) a = lay.plate.width_m * lay.plate.depth_m;
  return a > 0 ? a / area : null;
}

/* The lot today: the building footprints the lookup found on it (the City's 2009 footprints, with their heights), and
   what the architect gave in the flow (the use, the homes and the rental homes, for tenant protection). */
function existingOf(site, E) {
  const on = ((site.osm || {}).buildings_on_site_omitted || []);
  const fp = on.filter(b => Number(b.footprint_m2) > 0);
  const storeysOf = b => b.levels || (b.height_m ? Math.max(1, Math.round(b.height_m / 3)) : null);
  const footprint = fp.length ? fp.reduce((t, b) => t + Number(b.footprint_m2), 0) : null;
  const heights = on.map(b => Number(b.height_m)).filter(x => x > 0);
  const st = on.map(storeysOf).filter(Boolean);
  const entered = Number(E.floor_area_m2) || Number(site.kept_floor_area_m2) || null;
  const est = fp.length && fp.every(storeysOf) ? fp.reduce((t, b) => t + Number(b.footprint_m2) * storeysOf(b), 0) : null;
  const tags = [...new Set(on.map(b => b.building).filter(x => x && x !== "yes"))].map(x => cap(String(x).replace(/_/g, " ")));
  return {
    count: Number(E.buildings) || on.length || null, footprint, height: heights.length ? Math.max(...heights) : null, storeys: st.length ? Math.max(...st) : null,
    floor: entered || est, floorBasis: entered ? "entered" : est ? "estimated from the footprints and storeys" : null,
    use: String(E.use || "").trim() || tags.join(", "), homes: E.homes != null && E.homes !== "" ? Number(E.homes) : null,
    rental: E.rental != null && E.rental !== "" ? Number(E.rental) : null, names: on.map(b => b.name).filter(Boolean),
    trees: Array.isArray(site.existing_trees_on_site) ? site.existing_trees_on_site.length : null, keep: site.keep_existing_buildings,
    // the footprints' credit only: the context's line also credits OpenStreetMap for its mapped sidewalks (lookup.py)
    attribution: String((site.osm || {}).attribution || "").split(". Sidewalks where mapped")[0],
  };
}

/* The package. `info` is the generation flow's: {office, project, team, existing, why, rationale, questions}. */
export function preappDocument(run, info = {}) {
  const L = run.ledger, site = L.inputs.site || {}, opt = L.inputs.option || {}, ans = L.summary.answers || {};
  const res = withPlans(L.results, run), lay = run.layout || null, S = run.sheets || {}, m = run.massing || null;
  const pm = m ? (m.masses || []).find(x => x.name === "proposed") || null : null;
  const F = preappFacts(run, info);
  const O = info.office || {}, P = info.project || {}, team = (info.team || []).filter(t => t && (t.name || t.firm));
  const { route, tested, approved, inForce, district, variances, homes, drawn, storeys, height, gfa, fsr, area } = F;
  const fullAddress = String(site.address || site.id || "the site");
  const lotsWords = String(P.address || "").trim() || F.address.lots;
  const project = String(P.name || "").trim() || lotsWords.replace(/\s*\([^)]*\)/g, "").trim() || fullAddress;
  const asOf = dateWords(L.run.as_of);
  const issued = `Issue ${String(P.issue || "1").replace(/^issue\s*/i, "")}, ${dateWords(P.date || todayISO())}`;
  const office = String(O.name || "").trim();
  const person = String(P.contact || O.architect || myName() || "").trim();
  const we = office || "the applicant";
  const city = cityWords(site.municipality);
  const own = ` ${fullAddress.toLowerCase().replace(/[,&]/g, " ")} `;
  const refOf = memoRefs(res);
  const homesTotal = drawn || homes.reduce((t, r) => t + r[2], 0);
  const tenure = opt.tenure ? optWord("option", "tenure", opt.tenure) : "";
  const housing = opt.housing_type && opt.housing_type !== "independent" ? optWord("option", "housing_type", opt.housing_type) : "";
  const front = frontOf(run);
  const operator = String(P.operator || "").trim() || (front.operator && !/^Not named/.test(front.operator) ? front.operator.split(";")[0] : "");
  const ctx = m ? siteContext(site, m) : null;
  const bearing = ctx && ctx.osm ? ctx.osm.bearing : null;
  const streetName = ((site.context || {}).street || {}).name || site.front_street || "";
  // a corner's other street, read where the engine reads it (checks.corner_streets: the parcel's street, else the
  // context frame's), so the package never calls a lot interior beside a ledger that read its exterior side yard (9 Dec
  // 2026, 602 Keefer St: "Cross street: None: an interior lot" over a corner yard's question)
  const cornerNames = (() => {
    const st = (site.parcel || {}).street || {};
    let ns = [st.name, (st.cross_street || {}).name];
    if (!ns.every(Boolean)) { const fr = (site.osm || {}).frame || {}; ns = [fr.front_street, (((fr.snapped_m || {}).cross_street) || {}).name]; }
    return ns.every(Boolean) && !sameStreet(ns[0], ns[1]) ? ns.map(String) : [];
  })();
  // the front is the first name (the parcel's street, the frame's front street) unless the site's street is the second;
  // names compared with their abbreviations folded ("Expo Blvd" is "Expo Boulevard", not its cross street)
  const crossOf = () => (!cornerNames.length ? "" : sameStreet(cornerNames[1], streetName) ? cornerNames[0] : cornerNames[1]);
  const cross = ((site.context || {}).cross_street || {}).name || crossOf();
  const corner = !!(cross || site.corner_lot || (site.context || {}).corner_lot);
  const buildW = buildingWords(run, pm);
  const env = m && m.envelope;
  const Q = questionsOf(run);
  const rationale = info.rationale || {};
  const accent = /^#[0-9a-f]{6}$/i.test(String(O.accent || "")) ? O.accent : "#2a6fb8";
  const fieldInk = luminance(accent) > 0.42 ? "#14181d" : "#ffffff";
  const logo = /^data:image\/(png|jpeg|webp|svg\+xml);base64,[A-Za-z0-9+/=]+$/.test(String(O.logo || "")) ? O.logo : "";
  // the questions: the flow's choice where it made one, else the drafts it would offer; at most six (the planner's)
  const qList = (Array.isArray(info.questions) ? info.questions : F.drafts).filter(q => q && q.on !== false && String(q.text || "").trim()).slice(0, 6);
  const chosen = qList.map(q => String(q.text).trim());
  // a variance's question: its own, or the one it is asked in with others (the yards together)
  const qOf = key => { const v = variances.find(x => x.key === key); const k = (v && v.ask) || key; const i = qList.findIndex(q => q.key === k); return i >= 0 ? i + 1 : null; };
  // the drawings under a CD-1: no "outright" mass of the zoning the CD-1 replaced, or of a CD-1 that has none (the
  // finish review: a grey 29-storey "outright" tower on Expo's cover, RM-1's 3 storeys on 998's); the line drawn is the
  // CD-1's own height where it is given
  const noOutright = approved || route === "cd1";
  const cd1Height = Number((P.cd1 || {}).height_m) || null;
  const mView = m && noOutright ? { ...m, masses: (m.masses || []).filter(x => x.name !== "outright"), ...(approved ? { outright_height_limit_m: cd1Height } : {}) } : m;
  // the line drawn is the schedule the run read: a tested district's limit, not the zoning in force's (9 Dec 2026, Keefer:
  // "RT-3's outright height" captioned R3-1's 27.5 m line)
  const limitName = approved ? (cd1Height ? "the CD-1's height limit" : "") : route === "cd1" ? `${inForce}'s height limit` : tested ? `${district}'s height limit` : `${inForce || "the zoning"}'s outright height`;

  /* ---------------------------------------------------------------- the pages, in order */
  // pages[0] is the cover; a page's number is its index + 1, so an even number is a left page
  const pages = [];
  const add = (sec, title, body, { toc = true, kind = "page" } = {}) => pages.push({ sec, title, body, toc, kind });
  const divider = (sec, title) => {
    if ((pages.length + 1) % 2 === 1) pages.push({ sec: sec - 1, kind: "blank", toc: false, title: "" });   // a divider opens on a left page
    pages.push({ sec, kind: "field", toc: false, title }); pages.push({ sec, kind: "divider", toc: false, title });
  };
  const SECTIONS = { 1: "Introduction", 2: "Site Context & Analysis", 3: "Preliminary Proposal", 4: "Appendices" };

  // the cover: the type on the office's field, alone; no statistics (the finish review: the screen's glance line is
  // neither the precedent's nor a cover's) and no drawing (9 Dec 2026, Kai's markup: "first spread should be single
  // page, just this page"). On the screen it stands on the right of the first spread with the left page white, as a
  // book opens on its first page; printed, it is the first 17 x 11 sheet, alone (the CSS below)
  // the address under the name only where the project has a name of its own; else the name is the address, and the line
  // under it carries the city alone (9 Dec 2026, a designer's pass: the address printed twice on the cover)
  const named = !!String(P.name || "").trim();
  const coverAddr = named ? `${lotsWords}${F.address.rest ? `, ${F.address.rest}` : ""}` : F.address.rest || "";
  pages.push({ kind: "cover", body: `
    <div class="cv-field full">
      <div class="cv-top"><h1 class="cv-name">${h(project)}</h1>${coverAddr ? `<p class="cv-addr">${h(coverAddr)}</p>` : ""}
        ${P.legal ? `<p class="cv-legal">${h(P.legal)}</p>` : ""}</div>
      <div class="cv-mid"><span class="cv-rule"></span><p class="cv-kind">${PREAPP_TITLE}</p>
        <p class="cv-sub">${h(F.kindWords)}</p>
        <p class="cv-date">${h(issued)}</p></div>
      <div class="cv-foot">${logo ? `<span class="cv-logo"><img src="${logo}" alt="${h(office || "The office")}"></span>` : ""}
        ${office ? `<p class="cv-who">${h(office)}</p>` : ""}
        ${O.address ? `<p class="cv-sub">${h(String(O.address).replace(/\s*\n\s*/g, ", "))}</p>` : ""}
        ${[O.phone, O.email, O.web].filter(Boolean).length ? `<p class="cv-sub">${h([O.phone, O.email, O.web].filter(Boolean).join(" · "))}</p>` : ""}
        <p class="cv-credit">Prepared with First Read, a feasibility screen; not affiliated with ${h(city)}.</p></div>
    </div>` });

  // ---- Project Team | Letter of Intent
  const hires = [...new Set(Q.hires.map(u => u.hire).filter(t => t && !/architect/i.test(t)))].map(t => cap(String(t).replace(/^(an?|the)\s+/i, "")));
  const ownerWords = String(P.owner || "").trim() || site.owner || "";
  const ownerType = site.owner_type ? cap(optWord("site", "owner_type", site.owner_type)) : "";
  const signer = O.architect || person;
  const people = [...new Set([O.architect, person].filter(Boolean))];
  const officeBlock = `<div class="tm tm-office"><p class="tm-k">Architect</p>
      ${office ? `<p class="tm-v">${h(office)}</p>` : `<p class="tm-v">${unk("Office not given")}</p>`}
      ${people.map(x => `<p class="tm-s">${h(x)}${O.registration && x === signer ? `, ${h(O.registration)}` : ""}</p>`).join("")}
      ${O.address ? `<p class="tm-s">${h(O.address).replace(/\n/g, "<br>")}</p>` : ""}
      ${[O.phone, O.email, O.web].filter(Boolean).map(x => `<p class="tm-s">${h(x)}</p>`).join("")}
      ${O.about ? `<p class="tm-about">${h(O.about)}</p>` : ""}
      ${logo ? `<p class="tm-logo"><img src="${logo}" alt="${h(office || "The office")}"></p>` : ""}</div>`;
  const parties = [
    ownerWords || ownerType ? ["Owner", ownerWords || ownerType, [ownerWords && ownerType ? ownerType : "", P.owner_contact || ""].filter(Boolean)] : null,
    opt.proponent && opt.proponent !== ownerWords ? ["Proponent", opt.proponent, opt.proponent_type ? [cap(optWord("option", "proponent_type", opt.proponent_type))] : []] : null,
    operator ? ["Operator", operator, []] : null,
  ].filter(Boolean);
  const teamHtml = `<div class="team">${officeBlock}${parties.map(([k, v, rest]) => `<div class="tm"><p class="tm-k">${h(k)}</p><p class="tm-v">${h(v)}</p>${rest.map(x => `<p class="tm-s">${h(x)}</p>`).join("")}</div>`).join("")}</div>
    ${team.length ? `<div class="rule-block"><p class="tm-k">Consultants</p><div class="team four">${team.map(t => `<div class="tm"><p class="tm-r">${h(t.role || "Consultant")}</p><p class="tm-v sm">${h(t.firm || t.name)}</p>${t.firm && t.name ? `<p class="tm-s">${h(t.name)}</p>` : ""}${t.contact ? `<p class="tm-s">${h(t.contact).replace(/\n/g, "<br>")}</p>` : ""}</div>`).join("")}</div></div>` : ""}
    ${hires.length ? `<div class="rule-block"><p class="tm-k">To be engaged</p><p class="tm-line">${h(hires.join(" · "))}</p></div>` : ""}`;
  add(0, "Project Team", `<h2 class="pt">Project Team</h2><div class="body">${teamHtml}</div>`, { toc: false });

  const mix = homes.map(([, w, n]) => `${n} ${w.toLowerCase()}`);
  const lotZoned = approved ? (F.enacted ? `zoned ${F.cd1Name}, rezoned from ${inForce || "its earlier district"}` : `zoned ${inForce || "as found"}, with a rezoning to CD-1 approved`) : `zoned ${inForce || "as found"}`;
  const intro = `This preliminary project inquiry sets out our proposal for ${fullAddress}, a ${m2(area)} lot (${ft2(area)}) ${lotZoned}${streetName ? `, on ${streetName}${cross ? ` at ${cross}` : ""}` : ""}.`;
  const what = `${ownerWords ? `On behalf of ${/^City of\b/.test(ownerWords) ? `the ${ownerWords}` : ownerWords}, ${office || "we"} propose${office ? "s" : ""}` : `${office ? `${office} proposes` : "We propose"}`} ${buildW}${storeys ? ` of ${plural(Number(storeys), "storey")}` : ""}${height ? `, ${num(height, 1)} m high` : ""}, with ${homesTotal ? plural(homesTotal, "home") : "its homes to be set"}${mix.length ? ` (${and(mix)})` : ""}${gfa ? ` in ${m2(gfa)} of floor area${fsr != null ? `, an FSR of ${num(fsr, 2)}` : ""}` : ""}${housing || tenure ? `, as ${lc(housing || tenure)}` : ""}.`;
  const why = String(info.why || "").trim();
  // what the rezoning changes, figure by figure, with the proposal beside it (9 Dec 2026, Kai's markup on the summary:
  // "should summarize the rezoning changes"): the zoning in force against the district sought, where both set the
  // figure and they differ
  const Z = tested ? zoningSides(F, { opt, info }) : null;
  const yd = k => { const r = Z && Z.G(`${cap(k)} yard`); return r && r.proposed != null ? `${num(r.proposed)} m` : (opt.setbacks_m || {})[k] != null ? `${num(opt.setbacks_m[k])} m` : ""; };
  const changes = Z && Z.sought ? [
    ["Use", Z.permitted.use, Z.sought.use, cap(buildW)],
    ["Floor space ratio", Z.permitted.fsr, Z.sought.fsr, fsr != null ? num(fsr, 2) : ""],
    ["Floor area", Z.permitted.floor, Z.sought.floor, gfa ? m2(gfa) : ""],
    ["Height", Z.permitted.height, Z.sought.height, [height ? `${num(height, 1)} m` : "", storeys ? plural(Number(storeys), "storey") : ""].filter(Boolean).join(", ")],
    ["Site coverage", Z.permitted.coverage, Z.sought.coverage, (c => (c != null ? pct(c) : ""))(coverageOf(pm, lay, area))],
    ["Front yard", Z.permitted.front, Z.sought.front, yd("front")],
    ["Side yards", Z.permitted.side, Z.sought.side, yd("side")],
    ["Exterior side yard", Z.permitted.ext, Z.sought.ext, (r => (r && r.proposed != null ? `${num(r.proposed)} m` : ""))(Z.G("Exterior side yard (corner)"))],
    ["Rear yard", Z.permitted.rear, Z.sought.rear, yd("rear")],
  ].filter(([, a, b]) => a && b && a !== b) : [];
  const changesHtml = changes.length ? `<h4>What the Rezoning Changes</h4><table class="list chg"><colgroup><col style="width:24%"><col style="width:26%"><col style="width:26%"><col></colgroup>
      <thead><tr><th></th><th>${h(inForce || "In force")} today</th><th>${h(district)} sought</th><th>Proposed</th></tr></thead>
      <tbody>${changes.map(([k, a, b, p]) => `<tr><td><b>${h(k)}</b></td><td>${h(a)}</td><td>${h(b)}</td><td>${p ? h(p) : unk("Not set")}</td></tr>`).join("")}</tbody></table>` : "";

  // the policies the package reads, and how each stands: the letter says nothing is open only when nothing is (the
  // finish review: "No question waits on staff" beside trees, A1 and C6 marked "Staff to advise")
  // and only those that ask something of it (9 Dec 2026, Kai's markup on 602 Keefer's policy table: "this does not apply
  // in this specific rezoning?"): the provincial small-scale housing law sets what the zoning in force must allow, and
  // asks nothing of a rezoning; the below-market rental policy sets the terms where a rezoning's floor area calls for
  // below-market homes (the district's table row says so, as R3-1's 3.0 does), and a development permit is no rezoning
  const fsrRow = F.rows.find(r => r.figure === "Floor space ratio");
  const asksBmr = route === "approved" || (route === "rezoning" && (!tested || !fsrRow || /below-market/i.test(String(fsrRow.finding || ""))));
  const asksOf = r => !(r.check === "ssmuh_minimum_units" && ["rezoning", "approved"].includes(route)) && !(r.check === "below_market_rental_policy" && !asksBmr);
  const policies = res.filter(r => takesRef(r) && r.status !== "not_applicable" && (["B", "C"].includes(r.layer) || /^rezoning_policy/.test(String(r.check || ""))) && r.check !== "dcl_cac" && asksOf(r));
  // what the lot is allowed without the rezoning, said once beside the policies (the law that sets it is not one of them)
  const ssmuh = ["rezoning", "approved"].includes(route) ? res.find(r => r.check === "ssmuh_minimum_units" && r.status !== "not_applicable" && r.finding) : null;
  const ssmuhN = ssmuh && ssmuh.values ? ssmuh.values.minimum_units ?? ssmuh.values.base_units : null;
  const withoutWords = ssmuhN ? `Without the rezoning, the Province's small-scale multi-unit housing law has ${inForce || "the zoning in force"} allow at least ${ssmuhN} homes on this lot${ssmuh.status === "uncertain" ? ", more if a frequent bus stop is near" : ""}; it asks nothing of the rezoning itself.` : "";
  const famDrawn = familyOnDrawn(res.find(r => r.check === "family_unit_share" && r.status !== "not_applicable"), homes);
  const polState = r => (r.check === "family_unit_share" && famDrawn ? famDrawn[1] : clauseState(r, route));
  const tenants = F.existing.rental > 0 && F.existing.keep !== true;
  const staffOpen = policies.some(r => ["uncertain", "conditional"].includes(polState(r)[0])) || tenants;
  const noneOpen = staffOpen ? "We ask staff to advise on the items marked “Staff to advise” in the Project Overview and the Policy Context."
    : "No question waits on staff: every figure the zoning sets is met as read here.";

  const rat = [
    env ? `Setbacks: ${yardWords(env)}.` : "",
    storeys && height ? `Height: ${plural(Number(storeys), "storey")}${opt.floor_to_floor_m ? ` at ${num(opt.floor_to_floor_m, 1)} m floor to floor` : ""}, ${num(height, 1)} m.` : "",
    opt.construction_type ? `Built in ${optWord("option", "construction_type", opt.construction_type).toLowerCase()}.` : "",
    // a form of several buildings: each building's own plate, not the first's as the whole (8 Dec 2026)
    lay && lay.plate && lay.plate.width_m && !(pm && pm.buildings && pm.buildings.length > 1) ? `Laid out as ${buildW} on a ${num(lay.plate.width_m, 1)} × ${num(lay.plate.depth_m, 1)} m plate.` : "",
    mix.length ? `Homes: ${and(mix)}.` : "",
    pm && pm.buildings && pm.buildings.length > 1 ? `Buildings: ${and(pm.buildings.map(b => `${b.name}${b.storeys ? `, ${plural(Number(b.storeys), "storey")}` : ""}${b.width_m ? ` on ${num(b.width_m, 1)} × ${num(b.depth_m, 1)} m` : ""}`))}.` : "",
  ].filter(Boolean);
  // the letter's blocks; one page where they fit (the finish review: the letter ran to "continued" with two thirds of
  // both pages white), else two, as the precedent's letter runs over
  const anyReason = variances.some(v => String(rationale[v.key] || "").trim());
  const noDeparture = route === "outright" ? "None: the proposal meets the zoning's figures as read here."
    : route === "cd1" ? `None: the proposal meets ${inForce}'s figures as read here.` : "None of the zoning's figures is exceeded as read here.";
  const policyWords = F.policy ? (route === "approved" ? `Council approved the rezoning${opt.rezoning_approved_on ? ` on ${dateWords(opt.rezoning_approved_on)}` : ""} under ${F.policy}.` : route === "rezoning" ? `We seek the rezoning under ${F.policy}.` : F.policy) : "";
  // the signature, as the letter closes and as the questions page gives the contact: the registration once, where the
  // signer's own line does not already carry it (a designer's pass: "Architect AIBC" over "AIBC")
  const reg = String(O.registration || "").trim();
  const regShown = reg && !String(signer || "").toLowerCase().includes(reg.toLowerCase()) ? reg : "";
  const contactLines = [P.contact_email || O.email, P.contact_phone || O.phone].filter(Boolean);
  const sigBlock = `<div class="sig">${signer ? `<p class="sig-name">${h(signer)}</p>` : ""}${regShown ? `<p class="tm-s">${h(regShown)}</p>` : ""}${office ? `<p class="tm-s">${h(office)}</p>` : ""}
          ${contactLines.map(x => `<p class="tm-s">${h(x)}</p>`).join("")}<p class="tm-s">${h(issued)}</p></div>`;
  // the letter's head, as a letter opens: the date, to whom, and what it is about (a designer's pass: the 20 pt
  // "Project Summary" was a third title level that said nothing the page title did not)
  const letterHead = `<div class="lt-head"><p class="lt-re">Re: ${h(fullAddress)} · ${PREAPP_TITLE}</p>
      <p class="lt-date">${h(dateWords(P.date || todayISO()))}</p><p class="lt-to">To planning staff, ${h(city)}</p></div>`;
  const B = {
    summary: `<h4>${F.kind === "rezoning" ? "Rezoning Enquiry Summary" : "Development Permit Enquiry Summary"}</h4>
        <p>${h(intro)}</p><p>${h(what)}</p>${changesHtml}${why ? why.split(/\n{2,}/).map(p => `<p>${h(p.trim())}</p>`).join("") : ""}`,
    asks: `<h4>We Ask Staff to Advise On</h4>${chosen.length ? `<ol class="asks">${chosen.map(q => `<li>${h(q)}</li>`).join("")}</ol>` : `<p>${h(noneOpen)}</p>`}`,
    route: `<div class="route-box"><h4>Approval Route</h4>${routeLines(F, opt)}</div>`,
    rationale: `<h4>Design Rationale</h4><ul class="dots">${rat.map(a => `<li>${h(a)}</li>`).join("") || "<li>No massing in this run.</li>"}</ul>${policyWords ? `<h4>Policy</h4><p>${h(policyWords)}</p>` : ""}`,
    // a reason not yet written prints once under the list, never "to follow" against each (the finish review)
    departures: `<h4>Departures, and Why</h4>${variances.length ? `<dl class="why">${variances.map(v => `<div><dt><b>${h(v.figure)}</b>: ${h(valueWords(v))}</dt>${anyReason ? `<dd>${rationale[v.key] ? h(rationale[v.key]) : unk("To be presented at the meeting")}</dd>` : ""}</div>`).join("")}</dl>
        ${anyReason ? "" : `<p class="note">Our reasons for each will be presented at the meeting we request below.</p>`}` : `<p>${h(noDeparture)}</p>`}`,
    next: `<h4>Next Step</h4><p>We would welcome staff's advice on the questions in this letter, and a meeting to discuss the proposal before a formal application.</p>
        ${sigBlock}`,
  };
  // the columns' length in lines of a 4.9 in column at 9.6 pt (about 71 characters), headings two lines each; a
  // column holds about 35 such lines
  const L78 = s => lines(s, 71), L74 = s => lines(s, 67);
  // the changes' table: its head two lines, a row a line and a half (a limit with its storeys wraps)
  const colA = 2 + L78(intro) + L78(what) + (changes.length ? 3.4 + changes.length * 1.5 : 0) + (why ? why.split(/\n{2,}/).reduce((t, p) => t + L78(p) + 0.6, 0) : 0) + 1 + 2 + rat.reduce((t, a) => t + L74(a), 0) + (policyWords ? 2 + L78(policyWords) : 0);
  const colB = 2 + (chosen.length ? chosen.reduce((t, q) => t + L74(q) + 0.55, 0) : 2) + 2 + (variances.length ? variances.reduce((t, v) => t + L74(`${v.figure}: ${valueWords(v)}`) + (anyReason ? L74(rationale[v.key] || "To be presented") : 0) + 0.7, 0) + (anyReason ? 0 : 2) : 1);
  const colC = 22 + (tested ? 2 : 0) + 9;
  if (Math.max(colA, colB, colC) <= 35) {
    add(0, "Letter of Intent", `<h2 class="pt">Letter of Intent</h2><div class="body">${letterHead}
      <div class="cols3 letter"><div>${B.summary}${B.rationale}</div><div>${B.asks}${B.departures}</div><div>${B.route}${B.next}</div></div></div>`);
  } else {
    add(0, "Letter of Intent", `<h2 class="pt">Letter of Intent</h2><div class="body">${letterHead}
      <div class="cols3 letter"><div>${B.summary}</div><div>${B.asks}</div><div>${B.route}</div></div></div>`);
    add(0, "Letter of Intent, continued", `<h2 class="pt">Letter of Intent, continued</h2><div class="body">
      <div class="cols3 letter"><div>${B.rationale}</div><div>${B.departures}</div><div>${B.next}</div></div></div>`, { toc: false });
  }

  // the contents on a right page, the left page before it white, as the precedent sets it (9 Dec 2026, Kai's markup on
  // the contents: "move to right spread"); the first section's divider then opens on the left page after it
  if ((pages.length + 1) % 2 === 0) pages.push({ sec: 0, kind: "blank", toc: false, title: "" });
  const contentsAt = pages.length;
  add(0, "Table of Contents", "", { toc: false });

  // ---- 1 Introduction: Site Overview | Project Overview
  divider(1, SECTIONS[1]);
  const E = F.existing;
  const tran = site.in_transit_oriented_area === true ? `Within a transit-oriented area${site.toa_tier ? `, tier ${site.toa_tier}` : ""}` : site.in_transit_oriented_area === false ? "Outside a transit-oriented area" : "";
  const station = ((site.lookup || {}).nearest_station) || null;
  const transit = tran + (station && station.station ? `${tran ? "; " : ""}${station.station} station, ${fmtNum(Math.round(station.distance_m))} m` : "");
  const laneB = (site.context || {}).lane_behind;
  const shape = (((site.parcel || {}).shape) || {}).class;
  // what a planner looks up first: the PID and legal description, the zoning, heritage (the finish review: a blank
  // legal description was left off the page, and heritage was not named)
  const heritageOpen = (ans.unsure || []).some(u => u.rule_id === "coverage.heritage");
  // the legal description as the flow found it in the City's tax roll, said so until the architect edits it
  const legal = String(P.legal || "").trim(), legalFrom = P.legal_from || {};
  const siteData = [
    ["Civic address", fullAddress], ["PID and legal description", legal && legalFrom.source === "city" && legalFrom.text === legal ? `${legal} (the City's property tax report, ${legalFrom.year})` : legal],
    ["Zoning", F.zoning.long],
    ["Heritage", String(P.heritage || "").trim() || (heritageOpen ? "To be checked against the Vancouver Heritage Register" : "")],
    ["Site area", area ? `${m2(area)} (${ft2(area)})` : ""],
    ["Frontage × depth", site.frontage_m ? `${num(site.frontage_m, 1)} × ${num(site.depth_m, 1)} m` : ""],
    ["Street", [streetName, cross ? `${cross} at the corner` : ""].filter(Boolean).join("; ")],
    ["Lane", laneB === true ? "A lane behind" : laneB === false ? "No lane" : ""],
    ["Lot shape", shape ? cap(String(shape).replace(/_/g, " ")) : ""],
    ["Transit", transit],
  ];
  const lotToday = [
    ["Buildings", E.count ? `${plural(E.count, "building")}${E.names.length ? ` (${E.names.join(", ")})` : ""}` : ""],
    ["Use today", E.use],
    ["Ground covered", E.footprint ? `${m2(E.footprint)}${area ? `, ${pct(E.footprint / area)} of the lot` : ""}` : ""],
    ["Tallest", E.height ? `${num(E.height, 1)} m${E.storeys ? `, ${plural(E.storeys, "storey")}` : ""}` : E.storeys ? plural(E.storeys, "storey") : ""],
    ["Homes today", E.homes != null ? `${E.homes}${E.rental != null ? `, ${E.rental} rented` : ""}` : ""],
    ["Trees on the lot", E.trees != null ? String(E.trees) : ""],
    ["Kept", E.keep === true ? "The existing buildings are kept" : E.keep === false ? "The existing buildings are removed" : ""],
  ];
  // facts: a ruled table, each label beside its value; where three or more have none, they are gathered on one line under
  // the reason they are empty, so the gaps read quieter than what is known (a designer's pass: sixteen italic cells)
  const facts = (rows, miss = "Not provided", missOf = {}) => {
    const gaps = rows.filter(([, v]) => !v), gather = gaps.length >= 3;
    const why = {};
    if (gather) for (const [k] of gaps) (why[missOf[k] || miss] = why[missOf[k] || miss] || []).push(k);
    return `<dl class="facts">${(gather ? rows.filter(([, v]) => v) : rows).map(([k, v]) => `<div><dt>${h(k)}</dt><dd>${v ? h(v) : unk(missOf[k] || miss)}</dd></div>`).join("")}${Object.entries(why).map(([w, ks]) => `<div class="gaps"><dt>${h(ks.join(", "))}</dt><dd>${unk(w)}</dd></div>`).join("")}</dl>`;
  };
  // the key figures, first on the page and largest after its title (a designer's pass: the overview had no figure that
  // read before the others, and its build summary said again what the Project Overview says): the site, the zoning and
  // its route, the density and height against the limit read, the homes, and what goes past a limit with its question
  const ZK = Z || zoningSides(F, { opt, info });
  const routeWord = { approved: "Rezoning approved", rezoning: tested ? `Rezoning to ${district} sought` : "Rezoning sought", cd1: "Development permit under the CD-1",
    outright: "Development permit, outright", relax: variances.length ? "Development permit, with relaxations" : "Development permit" }[route] || "";
  const fsrLim = (ZK.sought && ZK.sought.fsr) || ZK.permitted.fsr || "";
  const famShare = homesTotal ? homes.filter(([k]) => ["two_bed", "three_bed_plus", "four_bed"].includes(k)).reduce((t, r) => t + r[2], 0) / homesTotal : null;
  const qNos = [...new Set(variances.map(v => qOf(v.key)).filter(Boolean))].map(n => `Q${n}`);
  const kf = [
    ["Site area", area ? m2(area) : "", area ? ft2(area) : ""],
    ["Zoning", tested ? `${inForce || "As found"} → ${district}` : approved ? (F.enacted ? F.cd1Name : `${inForce || "As found"} → CD-1`) : inForce || "", routeWord],
    ["Floor space ratio", fsr != null ? num(fsr, 2) : "", fsrLim ? `${fsrLim} ${tested ? `in ${district}` : approved ? "in the CD-1" : `in ${district || "the zoning"}`}` : gfa ? m2(gfa) : ""],
    ["Height", height ? `${num(height, 1)} m` : "", storeys ? plural(Number(storeys), "storey") : ""],
    ["Homes", homesTotal ? String(homesTotal) : "", famShare != null ? `${pct(famShare)} with two bedrooms or more` : ""],
    ["Over a limit", variances.length ? String(variances.length) : "None", variances.length ? (qNos.length ? `asked as ${and(qNos)}` : "for staff to advise") : ""],
  ];
  const kfHtml = `<div class="kf">${kf.map(([k, v, s]) => `<div><p class="kf-k">${h(k)}</p><p class="kf-v">${v ? h(v) : unk("Not set")}</p>${s ? `<p class="kf-s">${h(s)}</p>` : ""}</div>`).join("")}</div>`;
  add(1, "Site Overview", `<h2 class="pt">Site Overview</h2><div class="body">${kfHtml}<div class="cols2">
      <div><h3>Site Data</h3>${facts(siteData, "Not recorded", { "PID and legal description": "To be given", Heritage: "Not checked" })}</div>
      <div><h3>The Lot Today</h3>${facts(lotToday)}${E.footprint ? `<p class="note">${h(creditOf(E.attribution || "the City's building footprints", "Footprints and heights"))}. The floor area today ${E.floor ? `is about ${m2(E.floor)}, ${h(E.floorBasis)}` : "is not known"}.</p>` : ""}</div></div></div>`);
  add(1, "Project Overview", `<h2 class="pt">Project Overview</h2><div class="body">${overviewTable(F, { site, opt, run, lay, pm, info, qOf })}</div>`);

  // ---- 2 Site context and analysis
  divider(2, SECTIONS[2]);
  const enabling = route === "approved" ? `Council approved the rezoning${opt.rezoning_approved_on ? ` on ${dateWords(opt.rezoning_approved_on)}` : ""}${F.policy ? ` under ${F.policy}` : ""}.${F.enacted ? "" : " The CD-1 by-law's enactment is to be confirmed."}`
    : route === "rezoning" ? (F.policy ? `We seek a rezoning${tested ? ` to ${district}` : ""} under ${F.policy}.` : "We have identified no enabling policy for this rezoning, and ask staff whether one applies.")
    : route === "cd1" ? `The proposal is read against ${inForce}'s by-law; no rezoning is sought.`
    : `The proposal is read against ${district || "the district"}'s schedule; no rezoning is sought.`;
  // a policy's citation is this site's: another site's report and its counts of homes stay out (the finish review); the
  // family-unit policy is read on the homes as drawn
  const citeOf = s => noMoney([ownOnly((s || {}).title, own), sectionOnly((s || {}).section, own)].filter(Boolean).join(", "));
  const askOf = r => (r.check === "family_unit_share" && famDrawn ? famDrawn[0] : ownOnly(noMoney(firstSentence(r.finding)), own) || noMoney(firstSentence(r.finding)));
  const polRows = policies.map(r => `<tr><td><b>${h(r.title)}</b><span class="cl">${h(citeOf(r.source))}</span></td><td>${h(askOf(r))}</td><td>${said(polState(r))}</td><td class="ref">${h(refOf[r.rule_id] || "")}</td></tr>`).join("")
    // the City's Tenant Relocation and Protection Policy, not in the rules: named where homes rented today would go
    + (tenants ? `<tr><td><b>Tenant Relocation and Protection Policy</b><span class="cl">City of Vancouver; not read by this package</span></td><td>${h(`${cap(countWord(F.existing.rental))} ${F.existing.rental === 1 ? "home" : "homes"} on the lot ${F.existing.rental === 1 ? "is" : "are"} rented today${F.existing.keep === false ? " and the buildings are to be removed" : ""}; how the policy applies is a question for staff.`)}</td><td>${said(["uncertain", "Staff to advise"])}</td><td class="ref">${qOf("tenants") ? `Q${qOf("tenants")}` : ""}</td></tr>` : "");
  add(2, "Policy Context", `<h2 class="pt">Policy Context</h2><div class="body split">
      <div><p class="lead">${h(enabling)}</p><p>${h(`The policies below apply to ${fullAddress} as the rules stood on ${asOf}. Each is read against the proposal as drawn; the clauses, with their sources, are in the appendices.`)}</p>${withoutWords ? `<p>${h(withoutWords)}</p>` : ""}</div>
      <div>${policies.length || tenants ? `<table class="list pol"><colgroup><col style="width:30%"><col><col style="width:17%"><col style="width:6%"></colgroup><thead><tr><th>Policy</th><th>What it asks of this proposal</th><th>As read</th><th>Ref</th></tr></thead><tbody>${polRows}</tbody></table>` : `<p>No City policy beyond the zoning applies.</p>`}</div></div>`);
  // the site plan in context: the proposed mass alone (9 Dec 2026, Kai's markup on the grey mass over the footprint:
  // "existing footprint can be removed"), on one white ground with the sidewalks, filling its box (PLAN_BOX)
  let planFig = "";
  const mPlan = m ? { ...mView, masses: (mView.masses || []).filter(x => x.name !== "outright") } : null;
  const planOpts = { aspect: PLAN_BOX[0] / PLAN_BOX[1], paper: true, sidewalks: true };
  const unHalo = s => s.replace(/ paint-order="stroke" stroke="#ffffff" stroke-linejoin="round" stroke-width="[\d.]+"/g, "");
  if (m) {
    try { planFig = unHalo(paperFit(fsx => figPlan(mPlan, ctx, fsx, planOpts), PLAN_BOX[0], PLAN_BOX[1], 2.5)); } catch (e) { planFig = ""; }
  }
  // the sidewalks as the plan draws them (common.js drawnSidewalks): OpenStreetMap's where mapped, else the City's
  // inventory placed at the property line, else (a context from before 9 Dec 2026) assumed; the key and caption say which
  const walkKind = m && ctx ? drawnSidewalks(ctx, mPlan, true).kind : "";
  const atLine = `${num(SIDEWALK_M, 1)} m at the property line (assumed)`;
  const walkKey = { mapped: "Sidewalk, as mapped", recorded: `Sidewalk the City records, ${atLine}`, "mapped or recorded": `Sidewalk, as mapped; else as the City records it, ${atLine}`, assumed: `Sidewalk, ${atLine}` }[walkKind];
  const walkNote = { mapped: "; the sidewalks are OpenStreetMap's, where its mappers traced them",
    recorded: "; the sidewalks stand on the sides of the blocks where the City's 2021 inventory records one, against the property line until a survey places them",
    "mapped or recorded": "; the sidewalks are OpenStreetMap's where its mappers traced them, else on the sides of the blocks where the City's 2021 inventory records one, against the property line until a survey places them",
    assumed: "; the sidewalks are drawn where a street's right-of-way usually puts them, until a survey places them" }[walkKind] || "";
  const planKey = [["property", "Property line"], ["setback", "Setback line"], ["proposed", "Proposed mass"], ["street", "Street"],
    ...(walkKey ? [["sidewalk", walkKey]] : []), ["building", "Neighbouring buildings"], ["tree", "Trees"], ["cut", "Section A–A"]];
  const ctxFacts = [["Street", streetName], ["Cross street", cross || (corner ? "A corner lot; the cross street is not named in the site record" : laneB === undefined ? "" : "None: an interior lot")], ["Lane behind", laneB === true ? "Yes" : laneB === false ? "No" : ""], ["Transit", transit]];
  add(2, "Site and Context", `<h2 class="pt">Site and Context</h2><div class="body split">
      <div><p class="lead">${h(cap(`a ${area ? `${m2(area)} ` : ""}lot ${lotZoned}${corner ? ", on a corner" : ""}${laneB === true ? ", with a lane behind" : ""}, drawn in its block.`))}</p>${facts(ctxFacts.filter(([, v]) => v))}
        ${m ? `<p class="note">Drawn to project north. The setback envelope ${h(num(env.width_m, 1))} × ${h(num(env.depth_m, 1))} m (${h(yardWords(env))}). ${ctx && ctx.osm ? `${h(creditOf(ctx.osm.attribution || "OpenStreetMap", "Context"))}.` : "Context schematic."}</p>` : ""}</div>
      ${planFig ? `<figure class="dwg"><div class="sv">${planFig}</div><figcaption>${keyOf(planKey)}<b>Site plan in context.</b> Drawn to project north${walkNote}.</figcaption></figure>` : `<p class="note">No massing in this run, so no site plan is drawn.</p>`}</div>`);

  const trees = Array.isArray(site.existing_trees_on_site) ? site.existing_trees_on_site : [];
  const tbc = trees.some(t => !t.species || /unknown/i.test(t.species) || t.dbh_cm == null);
  const treeRes = res.find(r => r.check === "tree_replacement" && r.status !== "not_applicable");
  const tv = treeRes ? treeRes.values || {} : {};
  // trees with neither species nor DBH, in a row with one fate, as one line ("T2–T9 (8)"), not a line each of the
  // same two gaps (a designer's pass: sixteen italic cells on this page)
  const unknownTree = t => (!t.species || /unknown/i.test(t.species)) && t.dbh_cm == null;
  const treeRows = [];
  for (const t of trees) {
    const last = treeRows[treeRows.length - 1], fate = String(t.status || "");
    if (last && last.ids && unknownTree(t) && last.fate === fate) { last.ids.push(t.id || ""); continue; }
    treeRows.push(unknownTree(t) ? { ids: [t.id || ""], fate } : { t });
  }
  const fateWords = s => h(cap(String(s || "").replace(/_/g, " ")));
  const treeRow = r => (r.t ? `<tr><td>${h(r.t.id || "")}</td><td>${r.t.species && !/unknown/i.test(r.t.species) ? h(cap(r.t.species)) : unk("To be confirmed")}</td><td>${r.t.dbh_cm != null ? `${h(r.t.dbh_cm)} cm` : unk("To be confirmed")}</td><td>${fateWords(r.t.status)}</td></tr>`
    : `<tr><td>${h(r.ids.length > 1 ? `${r.ids[0]}–${r.ids[r.ids.length - 1]} (${r.ids.length})` : r.ids[0])}</td><td colspan="2">${unk("Species and DBH by the arborist")}</td><td>${fateWords(r.fate)}</td></tr>`);
  const treeTable = trees.length ? `<table class="list"><colgroup><col style="width:16%"><col><col style="width:22%"><col style="width:18%"></colgroup><thead><tr><th>Tree</th><th>Species</th><th>DBH</th><th>Proposed</th></tr></thead><tbody>${treeRows.slice(0, 18).map(treeRow).join("")}</tbody></table>${treeRows.length > 18 ? `<p class="note">And ${treeRows.length - 18} more rows in the site record.</p>` : ""}`
    : `<p>No tree on the lot is in the site record.</p>`;
  // what stands on the lot is the Site Overview's table; here it is one sentence over the trees (a designer's pass: the
  // same seven rows were on both pages)
  const lotNow = [E.count ? `${plural(E.count, "building")}${E.use ? ` (${lc(E.use)})` : ""}` : "", trees.length ? `${plural(trees.length, "tree")}` : ""].filter(Boolean);
  const fateNow = !E.count || E.keep == null ? "" : ` ${E.count === 1 ? "The building is" : "The buildings are"} ${E.keep ? "kept" : "to be removed"}.`;
  const treeSay = treeRes && tv.schedule_c_required != null ? `${plural(Number(tv.existing || trees.length), "tree")} on the lot today${tv.retained != null ? `: ${tv.retained} retained, ${tv.removed} removed` : ""}; ${tv.replacements_proposed != null ? `${tv.replacements_proposed} replacement trees proposed` : "replacement trees to be set"} against ${tv.schedule_c_required} required${tv.shortfall ? `, ${tv.shortfall} short, for staff to advise` : ""}.` : "";
  add(2, "Existing Site and Trees", `<h2 class="pt">Existing Site and Trees</h2><div class="body split">
      <div>${lotNow.length ? `<p class="lead">${h(`On the lot today: ${and(lotNow)}.${fateNow}`)}</p>` : ""}${treeSay ? `<p>${h(treeSay)}</p>` : ""}
        ${tbc ? `<p class="note">Species and DBH to be confirmed by an arborist's survey.</p>` : ""}
        <p class="note">The buildings on the lot today, with their footprint and height, are on the Site Overview.</p></div>
      <div><h3>Trees</h3>${treeTable}</div></div>`);
  add(2, "Code Site Plan", `<h2 class="pt">Code Site Plan</h2><div class="body">${S["site-plan"] ? `<figure class="dwg"><div class="sv at">${sheetAt(drawingOnly(S["site-plan"]), 15.6 * IN, 7.7 * IN, 1)}</div><figcaption><b>Code site plan.</b> The yards dimensioned, the setback envelope, the footprint, and the tree barriers where surveyed; the figures against the zoning are in the Project Overview.</figcaption></figure>` : `<p class="note">No code site plan in this run.</p>`}</div>`);

  // ---- 3 Preliminary proposal
  divider(3, SECTIONS[3]);
  let axon = "", section = "", progAxon = "", shadowPlan = "";
  // the grey mass under a tested district is that district's, never "outright" (the lot is zoned otherwise): the drawings'
  // own labels say so here, the tool's figures keep their word (9 Dec 2026, Keefer: "outright 8 storeys" was R3-1's)
  const greyLabel = s => (!tested || !s ? s : s.replace(/>outright /g, `>${h(district)} `).replace(/ m outright</g, ` m ${h(district)}<`).replace(/the outright (mass|height limit)/g, `the ${h(district)} $1`));
  if (m) {
    axon = greyLabel(drawn3d(() => paperFit(fsx => fig3d(mView, ctx, 35, 28, fsx), 282, 212, 2.4), { program: false, shadows: false }));
    try { section = greyLabel(paperFit(fsx => figSection(mView, fsx, ctx), 282, 150, 2.4)); } catch (e) { section = ""; }
    // the program by floor reads the layout the page holds (fig3d reads state.run), so only for the run on screen
    if (lay && state.run === run) progAxon = greyLabel(drawn3d(() => paperFit(fsx => fig3d(mView, ctx, 35, 28, fsx), 240, 212, 2.4), { program: true, shadows: false }));
    if (bearing != null) shadowPlan = drawn3d(() => unHalo(paperFit(fsx => figPlan(mPlan, ctx, fsx, planOpts), PLAN_BOX[0], PLAN_BOX[1], 2.5)), { program: false, shadows: true });
  }
  const cov = coverageOf(pm, lay, area);
  const form = [
    ["Form", cap(buildW)],
    ["Plate", pm && pm.buildings && pm.buildings.length > 1 ? pm.buildings.map(b => `${cap(String(b.name || "").toLowerCase())} ${num(b.width_m, 1)} × ${num(b.depth_m, 1)} m`).join("; ")
      : lay && lay.plate && lay.plate.width_m ? `${num(lay.plate.width_m, 1)} × ${num(lay.plate.depth_m, 1)} m` : ""],
  ].filter(([, v]) => v);
  // the form against what the route allows, figure by figure (9 Dec 2026, Kai's markup on The Form: "show vs the
  // rezoning path allowances"): the district sought and the zoning in force under a rezoning, the CD-1 under an
  // approved one, else the zoning read; a figure past the first column's allowance is marked as the overview marks it
  const ZF = ZK;
  const allow = approved ? [["CD-1", ZF.permitted]] : tested && ZF.sought ? [[`${district}, sought`, ZF.sought], [`${inForce || "In force"}, today`, ZF.permitted]] : [[`${district || "The zoning"}, permitted`, ZF.permitted]];
  const yardP = k => { const r = ZF.G(k === "ext" ? "Exterior side yard (corner)" : `${cap(k)} yard`); return r && r.proposed != null ? `${num(r.proposed)} m` : (opt.setbacks_m || {})[k === "ext" ? "exterior_side" : k] != null ? `${num(opt.setbacks_m[k === "ext" ? "exterior_side" : k])} m` : ""; };
  const floorAllow = s => [s.floor, s.fsr ? `FSR ${String(s.fsr).replace(/^at most /, "")}` : ""].filter(Boolean).join(", ");
  const overKey = keys => F.variances.some(v => keys.includes(v.key));
  const formCmp = [
    ["Floor area", gfa ? `${m2(gfa)}, FSR ${num(fsr, 2)}` : "", floorAllow, ["Floor space ratio", "fsr"]],
    ["Height", [height ? `${num(height, 1)} m` : "", storeys ? plural(Number(storeys), "storey") : ""].filter(Boolean).join(", "), s => s.height, ["Building height", "height", "storeys"]],
    ["Site coverage", cov != null ? pct(cov) : "", s => s.coverage, ["coverage"]],
    ["Front yard", yardP("front"), s => s.front, ["Front yard"]],
    ["Side yards", yardP("side"), s => s.side, ["Side yard"]],
    ["Exterior side yard", yardP("ext"), s => s.ext, ["Exterior side yard (corner)"]],
    ["Rear yard", yardP("rear"), s => s.rear, ["Rear yard"]],
  ].filter(([, p, of]) => p || allow.some(([, s]) => of(s)));
  // with no allowance read for any row, one line points to where the figures are read instead of a table of "Not
  // checked" (a designer's pass, on an approved CD-1 whose limits the package was not given)
  const anyAllow = formCmp.some(([, , of]) => allow.some(([, s]) => of(s)));
  const formTable = !anyAllow ? `<p class="note">${h(`${approved ? "The CD-1's own limits are not given in this package" : "The zoning's limits for these figures are not read here"}; each figure against the rules read is in the Project Overview.`)}</p>`
    : `<table class="list form-cmp"><colgroup><col style="width:${allow.length > 1 ? 22 : 30}%"><col style="width:${allow.length > 1 ? 26 : 35}%">${allow.map(() => "<col>").join("")}</colgroup>
      <thead><tr><th></th><th>Proposed</th>${allow.map(([k]) => `<th>${h(k)}</th>`).join("")}</tr></thead>
      <tbody>${formCmp.map(([k, p, of, keys]) => `<tr${overKey(keys) ? ' class="past"' : ""}><td><b>${h(k)}</b></td><td>${p ? h(p) : unk("Not set")}</td>${allow.map(([, s]) => `<td>${of(s) ? h(of(s)) : unk("Not checked")}</td>`).join("")}</tr>`).join("")}</tbody></table>
      <p class="note">${h([
        tested ? `${district} applies only if Council rezones the lot; ${inForce || "the zoning in force"} is what the lot may be built to today.` : "",
        "A row ruled at its ends is past the allowance; its question for staff is in the Project Overview.",
      ].filter(Boolean).join(" "))}</p>`;
  // the grey mass is the schedule the engine drew it from: the district tested where there is one, not the zoning in
  // force (9 Dec 2026, Keefer: "the mass RT-3 allows outright" over R3-1's six storeys)
  const greyName = tested ? `${district} would allow` : `${inForce || "the zoning"} allows outright`;
  add(3, "Massing in Context", `<h2 class="pt">Massing in Context</h2><div class="body split wide">
      <div><h3>The Form</h3>${facts(form)}<h3 class="gap">Against ${tested ? "the Rezoning" : approved ? "the CD-1" : "the Zoning"}</h3>${formTable}</div>
      ${axon ? `<figure class="dwg"><div class="sv">${axon}</div><figcaption>${keyOf([["proposed", "Proposed mass"], ...(noOutright ? [] : [["grey", cap(`The mass ${greyName}`)]]), ["building", "Neighbouring buildings, at their recorded heights"]])}<b>Axonometric.</b> The proposed mass in its block, the neighbours at their recorded heights${noOutright ? "" : `; inside it, grey, the mass ${h(greyName)}`}.</figcaption></figure>` : `<p class="note">No massing in this run.</p>`}</div>`);
  const bench = (L.results || []).find(r => /^rezoning_policy/.test(String(r.check || "")) && r.status !== "not_applicable" && (r.values || {}).benchmark_height_m != null);
  const bh = bench ? [].concat(bench.values.benchmark_height_m).map(Number) : null;
  const heightWords = [
    height ? `${num(height, 1)} m to the roof over ${storeys ? plural(Number(storeys), "storey") : "the storeys set"}${opt.floor_to_floor_m ? `, ${num(opt.floor_to_floor_m, 1)} m floor to floor` : ""}${opt.ground_floor_height_m ? `, the ground floor ${num(opt.ground_floor_height_m, 1)} m` : ""}.` : "",
    bh && height ? `The policy's benchmark is ${bh.map(x => num(x, 1)).join("–")} m; the proposal is ${height > Math.max(...bh) ? `${num(height - Math.max(...bh), 1)} m above it` : "within it"}.` : "",
    rationale.benchmark_height || rationale["Building height"] || rationale.height || "",
  ].filter(Boolean);
  add(3, "Section and Height", `<h2 class="pt">Section and Height</h2><div class="body split">
      <div><h3>Height</h3>${heightWords.map(x => `<p>${h(x)}</p>`).join("") || "<p>No height set.</p>"}
        ${env ? `<h3 class="gap">Setbacks</h3><p>${h(cap(yardWords(env)))}.</p>` : ""}</div>
      ${section ? `<figure class="dwg"><div class="sv">${section}</div><figcaption><b>Section A–A.</b> Across the frontage${limitName || bh ? `; ${h(and([limitName, bh ? "the policy's benchmark" : ""].filter(Boolean)))} drawn as ${limitName && bh ? "lines" : "a line"}` : ""}${!noOutright ? `, and the mass ${h(greyName)} dashed` : ""}.</figcaption></figure>` : `<p class="note">No section in this run.</p>`}</div>`);
  if (lay && (lay.program || []).length) {
    const fam = res.find(r => r.check === "family_unit_share" && r.status !== "not_applicable");
    const fv = fam ? fam.values || {} : {};
    const two = homes.filter(([k]) => ["two_bed", "three_bed_plus", "four_bed"].includes(k)).reduce((t, r) => t + r[2], 0);
    const three = homes.filter(([k]) => ["three_bed_plus", "four_bed"].includes(k)).reduce((t, r) => t + r[2], 0);
    // the mix as one bar of shares, the family homes' sentence over it; the table of the types is the next page's, once
    // (a designer's pass: two tables of the same homes on facing pages)
    const famLead = !homesTotal ? "No homes are entered in this option yet, so there is no mix to read; the plans show the floors the homes would take." : `${homesTotal} homes: ${pct(homesTotal ? two / homesTotal : null)} with two bedrooms or more, ${pct(homesTotal ? three / homesTotal : null)} with three or more${fv.min_two_plus_bed_share != null ? `, against the City's ${pct(fv.min_two_plus_bed_share)} minimum of two bedrooms or more` : ""}${fv.min_three_plus_bed_share != null ? ` and ${pct(fv.min_three_plus_bed_share)} of three` : ""}.`;
    const mixBar = homesTotal ? `<div class="mixbar" role="img" aria-label="${h(homes.map(([, w, n]) => `${w} ${n}`).join(", "))}">${homes.map(([k, , n]) => `<i style="flex:${n} 1 0;background:${BLOCK_TONE[k] || "#e3e6ea"}"></i>`).join("")}</div>
        <dl class="mixkey">${homes.map(([k, w, n]) => `<div><dt><i style="background:${BLOCK_TONE[k] || "#e3e6ea"}"></i>${h(w)}</dt><dd><b>${n}</b> ${pct(n / homesTotal)}</dd></div>`).join("")}</dl>` : "";
    const keyBlocks = [...new Set((lay.floors || []).flatMap(fl => (fl.zones || []).map(z => z.block)))].filter(k => BLOCK_TONE[k]);
    add(3, "Unit Composition", `<h2 class="pt">Unit Composition</h2><div class="body split">
        <div><p class="lead">${h(famLead)}</p>${mixBar}${homesTotal ? `<p class="note">Each type's areas, net and gross, are on Homes, Program and Stacking.</p>` : ""}</div>
        ${progAxon ? `<figure class="dwg"><div class="sv">${progAxon}</div><figcaption><b>The program by floor.</b> ${keyBlocks.map(k => `<span class="kk"><i style="background:${BLOCK_TONE[k]}"></i>${h(BLOCK_WORD[k] || k)}</span>`).join("")}</figcaption></figure>` : `<div></div>`}</div>`);
    // the home types the plans place, each with its count (not every type the option asked for)
    const units = placedProgram(lay), rest = lay.program.filter(b => b.net_m2_each == null);
    const n1 = v => (v == null ? "" : fmtNum(Math.round(v * 10) / 10));
    const placedAll = units.reduce((t, b) => t + (Number(b.placed) || 0), 0);
    const progTable = `<table class="list num-r"><colgroup><col style="width:27%"><col><col><col><col><col></colgroup><thead><tr><th>Type</th><th>Homes</th><th>Share</th><th>Net m² each</th><th>Gross m² each</th><th>Area m²</th></tr></thead><tbody>
      ${units.map(b => `<tr><td>${h(UNIT_WORD[b.key] || b.label)}</td><td>${h(b.placed)}</td><td>${placedAll ? pct(b.placed / placedAll) : ""}</td><td>${n1(b.net_m2_each)}</td><td>${n1(b.gross_m2_each)}</td><td>${n1(b.gross_m2_each != null ? b.gross_m2_each * b.placed : b.area_m2)}</td></tr>`).join("")}
      ${rest.map(b => `<tr><td>${h(b.label)}</td><td></td><td></td><td></td><td></td><td>${n1(b.area_m2)}</td></tr>`).join("")}</tbody></table>`;
    // the stacking in words beside the drawing, top floor first as it is drawn, identical floors once (9 Dec 2026, Kai's
    // markup on this page: "align and allow space for text"); the drawing stands at the top of its column, level with
    // the table, not centred in the page
    const floorWords = fl => {
      const homesOn = {}, rooms = [];
      for (const z of fl.zones || []) {
        if (z.unit) homesOn[z.unit] = (homesOn[z.unit] || 0) + 1;
        else if (["amenity", "services", "non_residential", "commercial", "design_space", "other"].includes(z.block) && !rooms.includes(BLOCK_WORD[z.block])) rooms.push(BLOCK_WORD[z.block]);
      }
      const hs = UNITS.filter(([k]) => homesOn[k]).map(([k, w]) => `${homesOn[k]} ${lc(w)}`);
      return [hs.length ? and(hs) : "", rooms.length ? and(rooms) : ""].filter(Boolean).join("; ");
    };
    const groups = floorGroups(lay).filter(g => floorWords(g.first)).reverse();
    const stackList = groups.length ? `<h3 class="gap">Floor by Floor</h3><dl class="facts compact">${groups.slice(0, 14).map(g => `<div><dt>${h(`${g.building ? `${g.building}, ` : ""}${g.name}`)}</dt><dd>${h(cap(floorWords(g.first)))}${g.n > 1 ? h(", on each") : ""}</dd></div>`).join("")}</dl>${groups.length > 14 ? `<p class="note">And ${groups.length - 14} more groups of floors, in the floor plans.</p>` : ""}` : "";
    // the engine's sheet where its 10 px labels print at the package's smallest size or more; a taller building's
    // stacking drawn here for print instead, floors laid out alike as one block (9 Dec 2026, a designer's pass: 1010 Expo
    // Blvd's 29 storeys printed at 4.5 pt)
    const stackSheet = S.stacking ? drawingOnly(S.stacking) : "";
    const stackK = stackSheet ? (sheetScale(stackSheet, 9.6 * IN, 7.6 * IN, 1) || {}).k : null;
    const stackOwn = !!stackSheet && stackK != null && stackK * 10 < 7.2 && (lay.floors || []).length > 0;
    const stackFig = stackOwn ? stackingFor(lay, 9.6 * IN, 7.6 * IN) : stackSheet ? sheetAt(stackSheet, 9.6 * IN, 7.6 * IN, 1) : "";
    add(3, "Homes, Program and Stacking", `<h2 class="pt">Homes, Program and Stacking</h2><div class="body split wide">
        <div><h3>Program</h3>${progTable}<p class="note">Each home at BC Housing's design guidelines' minimum net area with the design allowance, gross with its partitions; the zoning sets no home size read here.</p>${stackList}</div>
        ${stackFig ? `<figure class="dwg"><div class="sv at top">${stackFig}</div><figcaption><b>Stacking.</b> ${stackOwn ? "Each floor a row, top first; floors laid out alike drawn as one block and named once; each segment the share of the plate a block takes." : "One bar per floor, top first; each segment the share of the plate a block takes."}</figcaption></figure>` : `<div></div>`}</div>`);
  }
  if (shadowPlan) {
    add(3, "Shadows", `<h2 class="pt">Shadows</h2><div class="body split">
        <div><p class="lead">The proposed mass's shadow at the spring and autumn equinox, at 10 am, noon and 2 pm daylight time, on flat ground.</p>
          <p>A first reading of where the shadow falls on the street and the neighbours; the shadow study the City asks for with an application follows the City's own times and terrain.</p></div>
        <figure class="dwg"><div class="sv">${shadowPlan}</div><figcaption>${keyOf([["shadow", "Shadow, at the hour marked"], ["proposed", "Proposed mass"], ["property", "Property line"], ["setback", "Setback line"], ["street", "Street"], ...(walkKind ? [["sidewalk", walkKind === "assumed" ? "Sidewalk (assumed)" : walkKind === "mapped" ? "Sidewalk" : "Sidewalk, placed as on the site plan"]] : []), ["building", "Neighbouring buildings"], ["tree", "Trees"]])}<b>Shadows at the equinox.</b> 10 am, noon and 2 pm, drawn to project north.</figcaption></figure></div>`);
  }
  if (S.elevations) {
    add(3, "Preliminary Elevations", `<h2 class="pt">Preliminary Elevations</h2><div class="body">
      <figure class="dwg"><div class="sv at">${greyLabel(sheetAt(drawingOnly(S.elevations), 15.6 * IN, 7.6 * IN, 1.25))}</div><figcaption><b>Massing elevations.</b> Storeys at their floor-to-floor heights, a window a home as a placeholder rhythm, ${h(approved ? `${inForce || "the district"}'s outright height before the rezoning` : limitName)} dashed grey${bh ? ", the policy's benchmark amber" : ""}.</figcaption></figure></div>`);
  }
  // the variances and the questions for staff: the heart of an inquiry
  const discretion = route === "relax" && ans.allowed.routes && (ans.allowed.routes.discretion.rules || []).length ? ans.allowed.routes.discretion.rules : [];
  const titleOf = Object.fromEntries(res.map(r => [r.rule_id, r.title]));
  // the reason column only where a reason is written; else one line under the table (the finish review: "To follow"
  // five times in the signed package)
  const vTable = variances.length || discretion.length ? `<table class="list"><colgroup><col style="width:${anyReason ? 22 : 30}%"><col style="width:${anyReason ? 12 : 18}%"><col style="width:${anyReason ? 18 : 30}%"><col style="width:8%">${anyReason ? "<col>" : ""}</colgroup><thead><tr><th>Figure</th><th>Proposed</th><th>Permitted</th><th>Question</th>${anyReason ? "<th>Our reason</th>" : ""}</tr></thead><tbody>
      ${variances.map(v => `<tr><td><b>${h(v.figure)}</b><span class="cl">${h([v.against, v.clause].filter(Boolean).join(", "))}</span></td><td>${h(propWords(v))}</td><td>${h(cap(limitWords(v)))}</td><td>${qOf(v.key) ? `Q${qOf(v.key)}` : ""}</td>${anyReason ? `<td>${rationale[v.key] ? h(rationale[v.key]) : unk("To be presented at the meeting")}</td>` : ""}</tr>`).join("")}
      ${discretion.map(id => `<tr><td><b>${h(titleOf[id] || id)}</b></td><td colspan="2">A discretionary approval, for the Director of Planning</td><td></td>${anyReason ? "<td></td>" : ""}</tr>`).join("")}</tbody></table>
      ${anyReason ? "" : `<p class="note">Our reasons for each will be presented at the meeting this inquiry requests.</p>`}` : "";
  // a district sought is a standard schedule: a figure past its limits is not the rezoning's to set, but a relaxation
  // under it or a CD-1 in its place (the planner's reading, 8 Dec 2026, on Keefer RT-3 to RM-8)
  const vHead = route === "rezoning" ? (tested ? `Beyond ${district}, the District Sought` : "Beyond the Zoning in Force") : ["approved", "cd1"].includes(route) ? "Departures from the CD-1" : "Variances Sought";
  const vLead = [
    route === "rezoning" ? (tested ? `Read against ${district}, the district sought. A figure past ${district}'s limits would need the Director of Planning's relaxation under ${district}, or a CD-1 in its place; each is a question for staff.` : `Each figure past ${district}'s limits is for the rezoning to set.`) : "",
    route === "cd1" ? `Read against ${inForce}'s by-law. A figure past its limits is a question for staff: a departure the by-law allows, or an amendment to the CD-1.` : "",
    route === "approved" && !Number((P.cd1 || {}).fsr) && !Number((P.cd1 || {}).height_m) ? "The CD-1's own limits are not given in this package, so the figures are not read against it; the policy's benchmark is." : "",
  ].filter(Boolean);
  // three departures or fewer stand on the questions page, beside the questions they are asked in; more keep a page of
  // their own (a designer's pass: a whole sheet held one row that said again what Q1 asks). With none, the questions
  // page says so (the finish review: a spread of one sentence a page)
  const vFold = !!vTable && variances.length + discretion.length <= 3;
  if (vTable && !vFold) add(3, vHead, `<h2 class="pt">${h(vHead)}</h2><div class="body">
      ${vLead.map(x => `<p class="lead">${h(x)}</p>`).join("")}
      ${vTable}</div>`);
  // what is open with staff besides the questions: the rows the overview and the policy table mark "Staff to advise"
  const openRows = policies.filter(r => ["uncertain", "conditional"].includes(polState(r)[0])).map(r => [r.title, askOf(r)]);
  const openList = openRows.length ? `<h3 class="gap">${chosen.length ? "Also for Staff's Advice" : "For Staff's Advice"}</h3><ul class="dots">${openRows.map(([t, a]) => `<li><b>${h(t)}.</b> ${h(a)}</li>`).join("")}</ul>` : "";
  // each question numbered as the overview keys it, the figures it rests on under it in a line of their own: what we
  // propose, the limit, where the limit is set
  const factOf = q => (q.key === "trees" && tv.schedule_c_required != null ? `${tv.replacements_proposed ?? 0} replacement trees proposed · ${tv.schedule_c_required} required · the Protection of Trees By-law`
    : variances.filter(v => (v.ask || v.key) === q.key).map(v => [`${propWords(v)} proposed`, v.kind === "listed" ? "" : limitWords(v), [v.against, v.clause].filter(Boolean).join(", ")].filter(Boolean).join(" · ")).join("; "));
  const qRows = qList.map((q, i) => { const f = factOf(q); return `<li class="q"><span class="q-n">Q${i + 1}</span><div><p class="q-t">${h(String(q.text).trim())}</p>${f ? `<p class="q-f">${h(f)}</p>` : ""}</div></li>`; }).join("");
  const departuresHere = vFold ? `<h3>${h(vHead)}</h3>${vLead.map(x => `<p class="note">${h(x)}</p>`).join("")}${vTable}`
    : vTable ? "" : `<h3>Departures</h3><p>${h(`None: ${route === "cd1" ? `the proposal meets ${inForce}'s figures` : "the proposal meets the zoning's figures"}.`)}</p>`;
  add(3, "Questions for City Staff", `<h2 class="pt">Questions for City Staff</h2><div class="body cols2 qpage">
      <div class="q-col">${chosen.length ? `<ol class="qs">${qRows}</ol>` : openList ? "" : `<p class="lead">${h(noneOpen)}</p>`}${openList}
        <div class="q-contact"><p class="tm-k">Contact for This Inquiry</p>${signer || office ? sigBlock : `<p>The applicant</p>`}</div></div>
      <div>${departuresHere}${Q.said.length ? `<h3${departuresHere ? ' class="gap"' : ""}>Already Said by City Staff</h3><ul class="dots">${Q.said.map(s => `<li>${h(String(s.line || ""))}</li>`).join("")}</ul>` : ""}</div></div>`);

  // ---- 4 Appendices
  divider(4, SECTIONS[4]);
  if (lay && (lay.floors || []).length) {
    const groups = floorGroups(lay);
    const PL = plansLayout(groups.map(gr => plateTurn(gr.B, bearing)), groups.length), per = PL.c * PL.r;
    const scaleWords = PL.d ? `Program blocking · scale 1:${fmtNum(PL.d)} on an 11 × 17 page · project north up` : "Program blocking · not to a standard scale · project north up";
    const keyOf = gs => { const seen = new Set(); for (const gr of gs) for (const z of gr.first.zones || []) seen.add(BLOCK_TONE[z.block] ? z.block : z.unit || z.block); return ZONE_KEY.filter(([k]) => seen.has(k)); };
    const anyAcc = groups.some(gr => (gr.first.zones || []).some(z => z.accessible));
    for (let i = 0; i < groups.length; i += per) {
      const some = groups.slice(i, i + per);
      const key = keyOf(some);
      const one = gr => {
        const counts = UNITS.map(([k, w]) => [(gr.first.zones || []).filter(z => z.unit === k || (z.unit == null && z.block === k)).length, w.toLowerCase()]).filter(([c]) => c).map(([c, w]) => `${c} ${w}`).join(", ");
        return `<div class="pl"><h3 class="fl-h">${gr.building ? `${h(gr.building)} · ` : ""}${h(gr.name)}<span class="muted">${counts ? ` · ${h(counts)}` : ""}${gr.n > 1 ? ` · each of ${gr.n} floors` : ""}</span></h3>
          ${floorSvg(gr.B, gr.first, PL.cw, PL.s, { bearing, street: streetName })}</div>`;
      };
      add(4, i === 0 ? "Floor Plans" : "Floor Plans, continued", `<h2 class="pt">Floor Plans</h2><p class="scale-note">${h(scaleWords)}</p>
        <div class="plans" style="grid-template-columns: repeat(${PL.c}, 1fr)">${some.map(one).join("")}</div>
        <div class="key">${key.map(([k, w]) => `<span><i style="background:${BLOCK_TONE[k] || "#fff"}"></i>${h(w)}</span>`).join("")}${anyAcc ? `<span><i class="acc"></i>accessible home</span>` : ""}</div>`, { toc: i === 0 });
    }
  }
  const sch = lay && lay.area_schedule;
  if (sch && (sch.floors || []).length) {
    const used = (sch.groups || []).map(x => x.key).filter(k => (sch.totals.m2 || {})[k]);
    const AREA_SHORT = { homes: "Homes", circulation: "Circulation", core: "Cores", program: "Program", amenity: "Amenity", services: "Services", non_residential: "Non-res.", spare: "Spare" };
    const n0 = x => fmtNum(Math.round(Number(x) || 0));
    // a zero is set back in grey, so the areas a floor does hold read first (a designer's pass)
    const z0 = x => (Math.round(Number(x) || 0) ? n0(x) : `<span class="zero">0</span>`);
    const abbr = { four_bed: "4 bed", three_bed_plus: "3 bed", two_bed: "2 bed", one_bed: "1 bed", studio: "studio" };
    const byType = r => Object.entries(r.homes || {}).filter(([, c]) => c).map(([k, c]) => `${c} × ${abbr[k] || k}`).join(", ");
    const row = (r, tot) => `<tr${tot ? ' class="total"' : ""}><td>${h(r.name)}</td><td>${h(r.homes_total)}</td><td class="l">${h(byType(r))}</td>${used.map((k, i) => `<td${i ? "" : ' class="m0"'}>${z0((r.m2 || {})[k])}</td>`).join("")}<td>${n0(r.gross_m2)}</td><td>${pct(r.efficiency)}</td></tr>`;
    // the floor, its homes and their types given their own widths, the areas sharing the rest (a designer's pass: with
    // a fixed layout "By type" had an eleventh of the width and every row wrapped to three lines)
    const areaCols = `<colgroup><col style="width:1.2in"><col style="width:0.6in"><col style="width:3.4in">${used.map(() => "<col>").join("")}<col><col></colgroup>`;
    const floorsPer = chunk(sch.floors, () => 1, 21);
    floorsPer.forEach((fls, i) => {
      const last = i === floorsPer.length - 1;
      const gap = gfa && Math.abs(sch.totals.gross_m2 - gfa) > 1;
      add(4, i === 0 ? "Area Schedule" : "Area Schedule, continued", `<h2 class="pt">Area Schedule</h2><div class="body"><table class="list num-r areas">${areaCols}<thead><tr><th>Floor</th><th>Homes</th><th class="l">By type</th>${used.map((k, i) => `<th${i ? "" : ' class="m0"'}>${h(AREA_SHORT[k] || k)} m²</th>`).join("")}<th>Gross m²</th><th>Net to gross</th></tr></thead>
          <tbody>${fls.map(r => row(r, false)).join("")}${last ? row({ name: "Total", homes_total: sch.totals.homes_total, homes: sch.totals.homes, m2: sch.totals.m2, gross_m2: sch.totals.gross_m2, efficiency: sch.totals.efficiency }, true) : ""}</tbody></table>
          ${last ? `<p class="note">${h(`${sch.totals.homes_total} homes in ${n0(sch.totals.gross_m2)} m² gross as drawn, ${pct(sch.totals.efficiency)} of it homes.${gap ? ` The floor area read against the zoning is ${n0(gfa)} m² (FSR ${num(fsr, 2)}); the plans as drawn come to ${n0(sch.totals.gross_m2)} m², ${sch.totals.gross_m2 > gfa ? "over" : "under"} it by ${n0(Math.abs(sch.totals.gross_m2 - gfa))} m².` : ""}`)}</p>` : ""}</div>`, { toc: i === 0 });
    });
  }
  // the zoning and code clauses that apply, in reference order (the funders' layer and the money's are the memo's)
  const applied = res.filter(r => takesRef(r) && r.status !== "not_applicable" && !["E", "F"].includes(r.layer));
  const clauseRows = applied.map(r => ({ r, s: splitValues(r, L) }));
  // a clause's citation is one line under its title, cut with an ellipsis, and counted (a designer's pass: a nine-line
  // citation pushed the next clause onto a sheet of its own; the Sources page gives each in full)
  const cw = ({ r, s }) => Math.max(lines(r.title, 37) + (sectionOnly((r.source || {}).section, own) ? 0.9 : 0), s.info !== undefined ? lines(noMoney(s.info), 120) : Math.max(lines(s.proposed, 42), lines(s.permitted, 42))) + 0.7;
  const clausePages = chunk(clauseRows, cw, 31);   // 31 lines at 8.6 pt (33 at the 8.2 pt before 9 Dec 2026)
  // another site's report is not this one's source (8 Dec 2026, both reviews: a referral report for 998 E 19th Ave was
  // cited on another lot): a source whose title starts with a civic number this address does not carry is left out
  const elsewhere = s => { const mm = /^(\d+[A-Za-z]?)\s+\S.*?\b(St|Ave|Blvd|Dr|Drive|Street|Avenue|Rd|Road|Way|Pl|Cres)\b/.exec(String(s.title || "")); return !!mm && !own.includes(` ${mm[1].toLowerCase()} `); };
  const srcNo = new Map(), sources = [];
  for (const r of applied) {
    const s = r.source || {};
    if ((!s.title && !s.url) || elsewhere(s)) continue;
    const k = `${s.title || ""}|${s.url || ""}`;
    if (!srcNo.has(k)) { srcNo.set(k, sources.length + 1); sources.push({ ...s, cites: [] }); }
    sources[srcNo.get(k) - 1].cites.push(refOf[r.rule_id] || r.rule_id);
  }
  clausePages.forEach((rows, i) => {
    add(4, i === 0 ? "Zoning and Code Clauses" : "Zoning and Code Clauses, continued", `<h2 class="pt">Zoning and Code Clauses</h2><div class="body">
      ${i === 0 ? `<p class="note top">${h(`${applied.length} clauses apply to this proposal as the rules stood on ${asOf}. Proposed is the scheme as read by the clause; permitted or required is the clause's own limit; each source is numbered on the Sources page.${F.asked > drawn && drawn ? ` The clauses read the option as entered, ${F.asked} homes; the plans as drawn place ${drawn}, the figure this package gives elsewhere.` : ""}`)}</p>` : ""}
      <table class="list clauses"><colgroup><col style="width:5%"><col style="width:24%"><col style="width:13%"><col style="width:24%"><col><col style="width:5%"></colgroup>
        <thead><tr><th>Ref</th><th>Clause</th><th>As read</th><th>Proposed</th><th>Permitted or required</th><th>Source</th></tr></thead>
        <tbody>${rows.map(({ r, s }) => { const k = srcNo.get(`${(r.source || {}).title || ""}|${(r.source || {}).url || ""}`); return `<tr><td class="ref">${h(refOf[r.rule_id] || "")}</td><td><b>${h(r.title)}</b>${sectionOnly((r.source || {}).section, own) ? `<span class="cl">${h(sectionOnly(r.source.section, own))}</span>` : ""}</td><td>${said(polState(r))}</td>${s.info !== undefined ? `<td colspan="2">${h(noMoney(s.info || "No figures"))}</td>` : `<td>${s.proposed ? h(noMoney(s.proposed)) : unk("Not set")}</td><td>${s.permitted ? h(noMoney(s.permitted)) : unk("Not set")}</td>`}<td class="ref">${k ? `S${k}` : ""}</td></tr>`; }).join("")}</tbody></table></div>`, { toc: i === 0 });
  });
  const srcPages = sources.length ? chunk(sources, s => lines(`${s.title || s.url || ""}${s.section ? `, ${s.section}` : ""}`, 100) + (s.url ? 1 : 0) + 0.7, 58) : [];
  let srcN = 0;
  srcPages.forEach((list, i) => {
    const start = srcN; srcN += list.length;
    add(4, i === 0 ? "Sources" : "Sources, continued", `<h2 class="pt">Sources</h2><div class="body"><ol class="sources">${list.map((s, j) => `<li><span class="ref">S${start + j + 1}</span><span>${h(noMoney(ownOnly(s.title, own) || s.url))}${sectionOnly(s.section, own) ? `<span class="muted">, ${h(sectionOnly(s.section, own))}</span>` : ""}<span class="muted"> · for ${h(s.cites.join(", "))}</span>${s.url ? `<br><span class="url">${h(s.url)}</span>` : ""}</span></li>`).join("")}</ol></div>`, { toc: i === 0 });
  });
  add(4, "About this Package", `<h2 class="pt">About this Package</h2><div class="body cols3">
      <div><dl class="facts">
          <div><dt>Issue</dt><dd>${h(issued)}</dd></div>
          <div><dt>Prepared by</dt><dd>${h([signer, office].filter(Boolean).join(", ") || "The applicant")}</dd></div>
          <div><dt>Rules as of</dt><dd>${h(asOf)}</dd></div>
          <div><dt>Printed</dt><dd>${h(dateWords(todayISO()))}</dd></div></dl></div>
      <div><p class="disclaimer">Prepared with First Read, a feasibility screen. It is not legal or planning advice, and it is not affiliated with, reviewed by or a position of ${h(city)}. Every figure is read from public data and the rules as they stood on ${h(asOf)}; the City's own review decides.</p>
        <p>The drawings are indicative: program blocking and massing from the zoning's figures, to be developed by ${h(we)} with the City's advice.</p></div></div>`);

  /* ---------------------------------------------------------------- contents and the pages' frames */
  if ((pages.length - 1) % 2 === 1) pages.push({ sec: 4, kind: "blank", toc: false, title: "" });
  const no = i => i + 1;
  // the contents in two columns, the first two sections and the last two, each section's number large over its pages
  // (a designer's pass: one 6.6 in column left three fifths of the page white)
  const tocRows = [[], []];
  pages.forEach((p, i) => {
    const col = p.sec >= 3 ? 1 : 0;
    if (p.kind === "divider") tocRows[col].push(`<li class="toc-sec"><span><i>${p.sec}</i>${h(p.title)}</span><b>${no(i)}</b></li>`);
    else if (p.toc && p.kind === "page") tocRows[col].push(`<li class="${p.sec ? "toc-p" : "toc-top"}"><span>${h(p.title)}</span><b>${no(i)}</b></li>`);
  });
  pages[contentsAt].body = `<h2 class="pt">Table of Contents</h2><div class="body">
      <div class="toc2">${tocRows.map(rows => `<ol class="toc">${rows.join("")}</ol>`).join("")}</div>
      <p class="credit">Prepared with First Read, a feasibility screen; not legal or planning advice, and not affiliated with or reviewed by ${h(city)}.</p></div>`;

  const footL = n => `<p class="rf l"><span class="pn">${n}</span>${office ? `<b>${h(office)}</b>` : person ? h(person) : ""}</p>`;
  const footR = n => `<p class="rf r"><b>${h(project)}</b> ${PREAPP_TITLE}<span class="pn">${n}</span></p>`;
  const frame = (p, i) => {
    const n = no(i), s = n % 2 === 0 ? "l" : "r";
    if (p.kind === "blank") return `<div class="pg ${s} blank"></div>`;
    if (p.kind === "field") return `<div class="pg ${s} field"></div>`;
    // a divider is its section's title alone: the pages it holds are in the contents (9 Dec 2026, Kai's markup on the
    // list under "3. Preliminary Proposal": "delete, not necessary")
    if (p.kind === "divider") return `<div class="pg ${s} divider"><div class="dv-title"><p class="dv-name">${p.sec}. ${h(p.title)}</p></div>${s === "l" ? footL(n) : footR(n)}</div>`;
    const head = p.sec ? `<p class="rh ${s}">Section ${p.sec}: ${h(SECTIONS[p.sec])}</p>` : "";
    return `<div class="pg ${s}">${head}${p.body}${s === "l" ? footL(n) : footR(n)}</div>`;
  };
  const spreads = [];
  for (let i = 1; i < pages.length; i += 2) spreads.push(`<div class="spread">${frame(pages[i], i)}${pages[i + 1] ? frame(pages[i + 1], i + 1) : ""}</div>`);

  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>${h(`${project} · ${PREAPP_TITLE} · ${issued}`)}</title>
    <link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
    <link href="https://fonts.googleapis.com/css2?family=IBM+Plex+Sans:wght@300;400;500;600&family=IBM+Plex+Mono:wght@400;600&display=swap" rel="stylesheet">
    <style>:root { --field: ${accent}; --field-ink: ${fieldInk}; }${CSS}</style></head><body>
    <div class="spread cover"><div class="pg l cv-left"></div><div class="pg r cv-front">${pages[0].body}</div></div>
    ${spreads.join("\n")}</body></html>`;
}

/* A 3D figure drawn with the view's switches set for it, and the screen's put back after. */
/* The site plan's box in millimetres, the split page's drawing column less its caption and legend: the plan's frame is
   grown to its proportions (figPlan's aspect), so the drawing fills it. */
const PLAN_BOX = [278, 188];

/* A drawing's legend, a swatch for each thing drawn, in the drawing's own colours and line types (9 Dec 2026, Kai's
   markup under the site plan: "always show a legend"). */
const KEY_SWATCH = {
  property: () => `<line x1="0" y1="5" x2="24" y2="5" stroke="${FIG.lot}" stroke-width="1.1" stroke-dasharray="7 1.6 1.4 1.6 1.4 1.6"/>`,
  setback: () => `<line x1="0" y1="5" x2="24" y2="5" stroke="${FIG.env}" stroke-width="1.1" stroke-dasharray="3 2"/>`,
  proposed: () => `<rect x="1" y="1" width="22" height="8" fill="${FIG.proposedFill}" fill-opacity="0.5" stroke="${FIG.proposedStroke}" stroke-width="0.9"/>`,
  grey: () => `<rect x="1" y="1" width="22" height="8" fill="${FIG.outrightFill}" fill-opacity="0.9" stroke="${FIG.outrightStroke}" stroke-width="0.9" stroke-dasharray="3 1.6"/>`,
  street: () => `<rect x="0" y="1" width="24" height="8" fill="${HALF.street}"/>`,
  sidewalk: () => `<rect x="0" y="2.6" width="24" height="4.8" fill="${SIDEWALK_FILL}" stroke="${HALF.line}" stroke-width="0.5"/>`,
  building: () => `<rect x="1" y="1" width="22" height="8" fill="${HALF.building}" stroke="${HALF.line}" stroke-width="0.6" opacity="0.7"/>`,
  tree: () => `<circle cx="12" cy="5" r="4.3" fill="${HALF.tree}" fill-opacity="0.35" stroke="${HALF.treeLine}" stroke-width="0.6"/>`,
  cut: () => `<line x1="0" y1="5" x2="15" y2="5" stroke="${FIG.lot}" stroke-width="0.8" stroke-dasharray="5 1.5 1.2 1.5"/><circle cx="19" cy="5" r="3.8" fill="#ffffff" stroke="${FIG.lot}" stroke-width="0.8"/><text x="19" y="6.9" font-size="5.2" font-weight="600" text-anchor="middle" fill="${FIG.lot}">A</text>`,
  shadow: () => `<rect x="1" y="1" width="22" height="8" fill="#1f2933" fill-opacity="0.16"/>`,
};
// two spellings of one street: case, points and the usual abbreviations folded
const STREET_FOLD = { street: "st", avenue: "ave", av: "ave", boulevard: "blvd", drive: "dr", road: "rd", place: "pl", crescent: "cres", east: "e", west: "w", north: "n", south: "s" };
const streetKey = s => String(s || "").toLowerCase().replace(/[.,]/g, " ").split(/\s+/).filter(Boolean).map(w => STREET_FOLD[w] || w).join(" ");
const sameStreet = (a, b) => !!streetKey(a) && streetKey(a) === streetKey(b);
// a source's credit in a sentence: the City's licence line is a sentence of its own ("Context from Contains information
// licensed under…" read on the Keefer package, 9 Dec 2026)
const creditOf = (a, what) => (/^contains information/i.test(String(a)) ? `${what} from the City of Vancouver's open data. ${a}` : `${what} from ${a}`);
const keyOf = items => `<span class="lgd">${items.filter(([k]) => KEY_SWATCH[k]).map(([k, w]) => `<span class="ki"><svg viewBox="0 0 24 10" aria-hidden="true">${KEY_SWATCH[k]()}</svg>${h(w)}</span>`).join("")}</span>`;

function drawn3d(draw, set) {
  const keep = { program: VIEW3D.program, shadows: VIEW3D.shadows };
  Object.assign(VIEW3D, set);
  try { return draw().replace(/ tabindex="0"/, ""); } catch (e) { return ""; } finally { Object.assign(VIEW3D, keep); }
}

/* A colour's relative luminance, to set the field's type in white or ink (an office's own colour may be light). */
function luminance(hex) {
  const c = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255).map(v => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
}

/* The approval route in the words a planner uses (8 Dec 2026, the planner's review): the zoning in force, then each
   of the three routes, and what the package asks. */
function routeLines(F, opt) {
  const { route, tested, inForce, district } = F;
  const row = (k, v) => `<div><dt>${h(k)}</dt><dd>${h(v)}</dd></div>`;
  const first = F.variances.find(v => v.kind !== "listed" && !/^benchmark/.test(v.key));
  if (route === "approved") {
    // Council's approval is not the by-law's enactment (the finish review): the zoning in force says which it is
    return `<dl class="route">${row("Zoning in force", `${cap(F.zoning.long)}.`)}
      ${row("Outright", F.enacted ? "Not applicable: the CD-1 governs." : `Not applicable: the proposal follows the rezoning, not ${inForce || "the district as found"}.`)}
      ${row("Route", `A development permit under the CD-1${F.enacted ? "" : ", once its by-law is enacted"}. Departures from the by-law or the approved form of development are listed as asks.`)}</dl>`;
  }
  if (route === "cd1") {
    return `<dl class="route">${row("Zoning in force", `${F.cd1Name}.`)}
      ${row("Outright", "Not applicable: the CD-1 governs.")}
      ${row("Route", `A development permit under ${F.cd1Name}. ${F.variances.length ? "Departures from its by-law are listed as asks." : "No departure from its by-law is sought as read here."}`)}</dl>`;
  }
  if (route === "rezoning") {
    return `<dl class="route">${row("Zoning in force", inForce || "Not found")}
      ${row("Outright", `Not allowed: this proposal needs a rezoning${tested ? `; it is designed to ${district}'s schedule, which only a rezoning gives the lot` : ""}.`)}
      ${row("Director of Planning's discretion", `Not sufficient: the proposal exceeds what may be approved under ${inForce || "the zoning in force"}.`)}
      ${row("Rezoning", `Sought${inForce ? ` from ${inForce}` : ""}${tested ? ` to ${district}` : ""}${F.policy ? ` under ${F.policy}` : ""}; whether staff would support it is the question of this inquiry.`)}</dl>
      ${tested ? `<p class="note">Figures marked "sought" apply only if Council approves the rezoning.</p>` : ""}`;
  }
  if (route === "relax") {
    return `<dl class="route">${row("Zoning in force", inForce || "Not found")}
      ${row("Outright", first ? `Not allowed: ${lc(first.figure)} proposed at ${propWords(first)} against ${lc(limitWords(first))}.` : "Not allowed as read here.")}
      ${row("Director of Planning's discretion", `Requested under ${inForce || "the schedule"}${first && first.clause ? `, ${first.clause}` : ""}.`)}
      ${row("Rezoning", "Not required.")}</dl>
      <p class="note">The decision rests with the Director of Planning; this package states the request, not the outcome.</p>`;
  }
  return `<dl class="route">${row("Zoning in force", inForce || "Not found")}
    ${row("Outright", "The proposal meets the schedule's figures as read here.")}
    ${row("Route", "A development permit; no relaxation or rezoning is sought.")}</dl>`;
}

/* The Project Overview: the lot today, what the zoning permits, what is proposed, each figure's standing, and the
   question each variance is asked in (8 Dec 2026, Kai: "project overview should show current existing stats vs
   proposed stats"; the rows are the planner's). A tested district adds a column for the district sought. */
/* The zoning's figures in two columns: the district in force (or the CD-1 Council approved), and the district sought
   where one is tested. The overview's columns and the letter's table of what a rezoning changes read the same. */
function zoningSides(F, { opt, info }) {
  const { tested, approved, inForce, district, rows, area } = F;
  const cd1 = (info.project || {}).cd1 || {};
  const G = fig => rows.find(r => r.figure === fig) || null;
  const sch = scheduleIn(inForce);                          // the zoning in force, from the rule stack
  const schD = tested ? scheduleIn(district) : sch;
  const limitOf = (r, unit = "") => (r && r.limit != null && r.limit_kind !== "listed" ? `${r.limit_kind === "minimum" ? "at least " : r.limit_kind === "maximum" ? "at most " : ""}${num(r.limit)}${unit ? ` ${unit}` : r.unit ? ` ${r.unit}` : ""}` : "");
  const atMost = (v, unit = "") => (v != null ? `at most ${num(v)}${unit}` : "");
  const atLeast = v => (v != null ? `at least ${num(v)} m` : "");
  const useLimit = r => (r && r.limit ? String(r.limit).replace(/;\s*/g, "; ") : "");
  // the proposed use's own standing in each schedule, not the schedule's list of uses (the finish review: RM-8's list
  // left a planner to see for themselves that it names no Multiple Dwelling)
  const uIn = useIn(sch && sch.uses, opt), uSought = tested ? useIn(schD && schD.uses, opt) : null;
  // the permitted column: under an approved rezoning the CD-1's (from the flow), for a tested district the zoning in
  // force (the rule stack's), else the district the ledger read
  const permitted = approved ? {
    zoning: `CD-1${F.bylaw ? ` (By-law ${F.bylaw})` : ""}`, fsr: Number(cd1.fsr) ? `at most ${num(cd1.fsr, 2)}` : "",
    height: [Number(cd1.height_m) ? `at most ${num(cd1.height_m, 1)} m` : "", Number(cd1.storeys) ? `${cd1.storeys} storeys` : ""].filter(Boolean).join(", "),
    use: "", coverage: "", front: "", side: "", rear: "", homes: Number(cd1.homes) ? String(cd1.homes) : "",
  } : tested ? {
    zoning: inForce, fsr: atMost(sch && sch.fsr), height: sch && sch.height != null ? `at most ${num(sch.height, 1)} m${sch.storeys ? `, ${sch.storeys} storeys` : ""}` : "",
    use: uIn ? uIn.words : usesWords(sch && sch.uses), coverage: sch && sch.coverage != null ? `at most ${pct(sch.coverage)}` : "",
    front: atLeast(sch && sch.front), side: atLeast(sch && sch.side), rear: atLeast(sch && sch.rear), homes: sch && sch.homes != null ? `at most ${sch.homes}` : "",
  } : {
    zoning: district, fsr: limitOf(G("Floor space ratio")), height: limitOf(G("Building height")), use: uIn ? uIn.words : useLimit(G("Use")),
    coverage: schD && schD.coverage != null ? `at most ${pct(schD.coverage)}` : "",
    front: limitOf(G("Front yard")), side: limitOf(G("Side yard")), rear: limitOf(G("Rear yard")), homes: "",
  };
  // the district sought: the ledger's rows where it has them, else the rule stack's schedule (Keefer, RM-8: the ledger
  // held no FSR row, and the column read "Not checked" against a schedule that sets 1.2)
  const htOf = s => (s && s.height != null ? `at most ${num(s.height, 1)} m${s.storeys ? `, ${s.storeys} storeys` : ""}` : "");
  const sought = tested ? { zoning: `${district} (sought)`, fsr: limitOf(G("Floor space ratio")) || atMost(schD && schD.fsr), height: limitOf(G("Building height")) || htOf(schD),
    use: uSought ? uSought.words : useLimit(G("Use")) || usesWords(schD && schD.uses),
    coverage: schD && schD.coverage != null ? `at most ${pct(schD.coverage)}` : "", front: limitOf(G("Front yard")) || atLeast(schD && schD.front),
    side: limitOf(G("Side yard")) || atLeast(schD && schD.side), rear: limitOf(G("Rear yard")) || atLeast(schD && schD.rear), homes: schD && schD.homes != null ? `at most ${schD.homes}` : "" } : null;
  // the floor area each FSR gives on this lot
  const fsrNum = s => { const m = /at most ([\d.,]+)/.exec(String(s || "")); return m ? Number(m[1].replace(/,/g, "")) : null; };
  const floorAt = s => { const f = fsrNum(s); return f != null && area ? `at most ${m2(f * area)}` : ""; };
  permitted.floor = floorAt(permitted.fsr);
  if (sought) sought.floor = floorAt(sought.fsr);
  // a corner's exterior side yard, where the schedule sets one (the ledger's row is the district it read)
  const EXT = "Exterior side yard (corner)";
  permitted.ext = approved ? "" : tested ? atLeast(sch && sch.ext) : limitOf(G(EXT));
  if (sought) sought.ext = limitOf(G(EXT)) || atLeast(schD && schD.ext);
  // the site the schedule asks for: its least area and its frontage (9 Dec 2026, Kai's markup on the overview: "should
  // be checked and added", where both columns had said "Not checked")
  const areaMin = s => (s && s.siteArea ? `at least ${fmtNum(s.siteArea.m2)} m²${s.siteArea.use ? ` for ${s.siteArea.use}` : ""}, ${s.siteArea.clause}` : "");
  const frontLim = s => (!s || !s.frontage ? "" : s.frontage.none ? `No minimum, ${s.frontage.clause}`
    : s.frontage.max != null ? `at most ${num(s.frontage.max)} m${s.frontage.use ? ` for ${s.frontage.use}` : ""}, ${s.frontage.clause}` : "");
  permitted.siteMin = approved ? "" : areaMin(sch);
  permitted.frontage = approved ? "" : (!tested && limitOf(G("Site frontage"))) || frontLim(sch);
  if (sought) { sought.siteMin = areaMin(schD); sought.frontage = limitOf(G("Site frontage")) || frontLim(schD); }
  // the least site area that governs the proposal: the district sought's under a rezoning, else the zoning's own
  const governs = sought ? schD : approved ? null : sch;
  return { G, sch, schD, permitted, sought, uIn, uSought, limitOf, useLimit, siteMinM2: governs && governs.siteArea ? governs.siteArea.m2 : null };
}

function overviewTable(F, { site, opt, run, lay, pm, info, qOf }) {
  const { route, tested, approved, inForce, district, homes, storeys, height, gfa, fsr, area } = F;
  const cd1 = (info.project || {}).cd1 || {};
  const res = run.ledger.results || [];
  const { G, permitted, sought, uIn, uSought, limitOf, siteMinM2 } = zoningSides(F, { opt, info });
  const nc = "Not checked";
  const homesTotal = F.drawn || homes.reduce((t, r) => t + r[2], 0);
  const cov = coverageOf(pm, lay, area);
  const fam = res.find(r => r.check === "family_unit_share" && r.status !== "not_applicable");
  const fv = fam ? fam.values || {} : {};
  const shd = res.find(r => r.check === "social_housing_definition" && r.status !== "not_applicable");
  const sh = shd ? shd.values || {} : {};
  const tr = res.find(r => r.check === "tree_replacement" && r.status !== "not_applicable");
  const tv = tr ? tr.values || {} : {};
  const two = homes.filter(([k]) => ["two_bed", "three_bed_plus", "four_bed"].includes(k)).reduce((t, r) => t + r[2], 0);
  const three = homes.filter(([k]) => ["three_bed_plus", "four_bed"].includes(k)).reduce((t, r) => t + r[2], 0);
  // the net sizes of the homes the plans place, not of every type the option asked for (9 Dec 2026, Keefer: "39.6 to
  // 103.2 m²" beside plans that drew only one- and two-bedroom homes)
  const nets = placedProgram(lay).filter(b => b.net_m2_each != null).map(b => Number(b.net_m2_each));
  const amen = ((lay && lay.program) || []).filter(b => b.key === "amenity").reduce((t, b) => t + (Number(b.area_m2) || 0), 0);
  const drawnParking = !!lay && (lay.floors || []).some(fl => (fl.zones || []).some(z => /park/.test(String(z.block))));
  const parking = parkingRule();
  const permittedMiss = approved ? "Not given" : nc;
  const sb = opt.setbacks_m || {};
  const yard = k => { const r = G(`${cap(k)} yard`); return r && r.proposed != null ? `${num(r.proposed)} m` : sb[k] != null ? `${num(sb[k])} m` : ""; };
  const vOf = key => F.variances.find(v => v.key === key);
  const past = tested || route === "cd1" ? "Exceeds: question for staff" : route === "rezoning" ? "Exceeds: rezoning sought" : "Exceeds: variance sought";
  // a row's standing: against the CD-1's figures under an approved rezoning, else the district read's row
  const st = (fig, key) => {
    if (approved) return vOf(key) ? ["conditional", "Exceeds: departure sought"] : Number(cd1[key === "height" ? "height_m" : key]) ? ["pass", "Meets"] : null;
    return G(fig) ? standing(G(fig), route, tested) : vOf(fig) ? ["conditional", past] : null;
  };
  const useSt = tested && uSought ? useStanding(uSought, true) : G("Use") ? standing(G("Use"), route, tested) : approved ? null : useStanding(uIn, false);
  const famDrawn = familyOnDrawn(fam, homes);
  const hKey = vOf("benchmark_height") ? "benchmark_height" : approved ? "height" : "Building height";
  const hSt = vOf("benchmark_height") ? ["conditional", "Above the policy's benchmark"] : st("Building height", "height");
  // one column for the lot and the zoning it stands under (9 Dec 2026, Kai's markup: "omit this column [Existing], fill
  // in site information as Existing and permitted"): the lot's own figures stand in it beside what the zoning asks of
  // them; what the lot holds today is on the Site Overview
  const both = (lot, ask) => ({ html: `${h(lot)}${ask ? `<span class="cl">${h(ask)}</span>` : ""}` });
  const EXT = "Exterior side yard (corner)";
  const areaSt = siteMinM2 != null && area ? (area + 1e-9 >= siteMinM2 ? ["pass", "Meets"] : ["conditional", "Below the minimum: question for staff"]) : null;
  const parkWords = parking ? (parking.min === 0 ? `No minimum: ${parking.cite}` : `at least ${num(parking.min)} a home: ${parking.cite}`) : "";
  const bikeWords = "Set by the Parking By-law; not read here";
  // the rows in five bands, as a planner reads a proposal: the site, its density and height, how it sits on the lot,
  // the homes, then servicing and landscape (a designer's pass: twenty rows ran as one undifferentiated list)
  const R = [
    // [figure, the lot and the zoning in force, sought, proposed, standing, question key]
    { band: "Site" },
    ["Zoning", permitted.zoning, sought && sought.zoning, h(tested ? `${district} (sought)` : route === "rezoning" ? "Rezoning sought" : approved && !F.enacted ? "CD-1, approved; enactment to be confirmed" : "No change"), null, ""],
    // null: no limit is set on this figure at all, so the cell stays empty; "": a limit we did not find
    ["Site area", area ? both(m2(area), permitted.siteMin) : "", sought ? sought.siteMin : null, h("No change"), areaSt, ""],
    ["Frontage × depth", site.frontage_m ? both(`${num(site.frontage_m, 1)} × ${num(site.depth_m, 1)} m`, permitted.frontage) : "", sought ? sought.frontage : null, h("No change"), G("Site frontage") ? standing(G("Site frontage"), route, tested) : null, "Site frontage"],
    ["Use", permitted.use, sought && sought.use, h(cap(((G("Use") || {}).proposed) || buildingWords(run, pm))), useSt, "use"],
    { band: "Density and height" },
    ["Floor area", permitted.floor, sought && sought.floor, h(gfa ? `${m2(gfa)} (${ft2(gfa)})` : ""), null, ""],
    // the figure beside its standing is the row's, so the two are one reading (the row's site area can be a CD-1's own)
    ["Floor space ratio", permitted.fsr, sought && sought.fsr,
      h((G("Floor space ratio") || {}).proposed != null && !approved ? num(G("Floor space ratio").proposed, 2) : fsr != null ? num(fsr, 2) : ""), st("Floor space ratio", "fsr"), approved ? "fsr" : "Floor space ratio"],
    ["Height", permitted.height, sought && sought.height,
      h([height ? `${num(height, 1)} m` : "", storeys ? plural(Number(storeys), "storey") : ""].filter(Boolean).join(", ")), hSt, hKey],
    { band: "Siting" },
    ["Site coverage", permitted.coverage, sought && sought.coverage, h(cov != null ? pct(cov) : ""), vOf("coverage") ? ["conditional", past] : null, "coverage"],
    ["Front yard", permitted.front, sought && sought.front, h(yard("front")), approved ? null : (G("Front yard") ? standing(G("Front yard"), route, tested) : null), "Front yard"],
    ["Side yards", permitted.side, sought && sought.side, h(yard("side")), approved ? null : (G("Side yard") ? standing(G("Side yard"), route, tested) : null), "Side yard"],
    // a corner's street side, where the ledger read one (the letter asked of it while the overview said "Meets")
    ...(G(EXT) || vOf(EXT) ? [["Exterior side yard", permitted.ext, sought && sought.ext,
      h((G(EXT) || {}).proposed != null ? `${num(G(EXT).proposed)} m` : sb.exterior_side != null ? `${num(sb.exterior_side)} m` : ""), approved ? null : (G(EXT) ? standing(G(EXT), route, tested) : ["conditional", past]), EXT]] : []),
    ["Rear yard", permitted.rear, sought && sought.rear, h(yard("rear")), approved ? null : (G("Rear yard") ? standing(G("Rear yard"), route, tested) : null), "Rear yard"],
    { band: "Homes" },
    ["Homes", permitted.homes, sought && sought.homes, h(homesTotal ? String(homesTotal) : ""), null, ""],
    ["Homes by type", null, null, h(homes.map(([, w, n]) => `${n} ${w.toLowerCase()} (${pct(homesTotal ? n / homesTotal : null)})`).join(", ")), null, ""],
    ["Family homes", fv.min_two_plus_bed_share != null ? `at least ${pct(fv.min_two_plus_bed_share)} with two bedrooms or more${fv.min_three_plus_bed_share != null ? `, ${pct(fv.min_three_plus_bed_share)} three` : ""} (the City's policy)` : "", "",
      h(homesTotal ? `${pct(two / homesTotal)} two bedrooms or more, ${pct(three / homesTotal)} three or more` : ""), famDrawn ? famDrawn[1] : fam ? (RULE_WORDS[fam.status] || null) : null, ""],
    // the zoning's least home size is not in the rules: "Not checked", never a funder's guideline as the zoning's (9 Dec
    // 2026, Kai's markup on "BC Housing's minimum areas" under RT-3: "this is inaccurate")
    ["Home sizes, net", "", sought ? "" : null, h(nets.length ? `${num(Math.min(...nets), 1)} to ${num(Math.max(...nets), 1)} m²` : ""), null, ""],
    ["Tenure", shd ? "The social housing definition" : "", "",
      h([opt.tenure ? optWord("option", "tenure", opt.tenure) : "", sh.share_below_hils != null ? `${pct(sh.share_below_hils)} below the Housing Income Limits` : "", sh.housing_agreement_years ? `a ${sh.housing_agreement_years}-year housing agreement` : ""].filter(Boolean).join("; ")), shd ? (RULE_WORDS[shd.status] || null) : null, ""],
    ["Amenity", "", "", h(amen ? m2(amen) : ""), null, ""],
    { band: "Servicing and landscape" },
    // the by-law sets them, not the district schedule (9 Dec 2026, Kai's markup: "refer to district bylaws for parking
    // and bike parking", where the proposal said "Not set")
    ["Parking", parkWords, sought ? parkWords : null, h(opt.parking_spaces != null ? `${opt.parking_spaces} spaces${drawnParking ? "" : ", not yet drawn"}` : parking && parking.min === 0 ? "To the Parking By-law: none required" : "To the Parking By-law"), null, ""],
    ["Bicycles", bikeWords, sought ? bikeWords : null, h(opt.bicycle_spaces != null ? `${opt.bicycle_spaces} spaces, not yet drawn` : "To the Parking By-law's minimum"), null, ""],
    ["Trees", tv.schedule_c_required != null ? `${tv.schedule_c_required} after building` : "", "",
      h(tv.retained != null ? `${tv.retained} retained, ${tv.replacements_proposed ?? 0} planted` : ""), tr ? (RULE_WORDS[tr.status] || null) : null, ""],
  ];
  const cell = (v, miss) => (v === null ? "" : v && typeof v === "object" ? v.html : v ? h(v) : unk(miss));
  const pastRow = r => r[4] && r[4][0] === "conditional";
  const here = approved ? "Permitted, CD-1" : `Existing and permitted, ${h(tested ? `${inForce || "zoning"} (in force)` : district || "zoning")}`;
  const band = r => `<tr class="band"><th colspan="${sought ? 5 : 4}" scope="colgroup">${h(r.band)}</th></tr>`;
  return `<table class="ovw${sought ? " five" : ""}"><colgroup><col style="width:${sought ? 13 : 16}%"><col style="width:${sought ? 23 : 30}%">${sought ? `<col style="width:20%">` : ""}<col><col style="width:${sought ? 17 : 22}%"></colgroup>
    <thead><tr><th>Figure</th><th>${here}</th>${sought ? `<th>Sought, ${h(district)}</th>` : ""}<th>Proposed</th><th>As read</th></tr></thead>
    <tbody>${R.map(r => r.band ? band(r) : `<tr${pastRow(r) ? ' class="past"' : ""}><th scope="row">${h(r[0])}</th><td>${cell(r[1], approved ? permittedMiss : nc)}</td>${sought ? `<td>${cell(r[2], nc)}</td>` : ""}<td>${r[3] ? r[3] : unk("Not set")}</td><td>${r[4] ? said(r[4]) : ""}${pastRow(r) && r[5] && qOf(r[5]) ? ` <span class="qt">Q${qOf(r[5])}</span>` : ""}</td></tr>`).join("")}</tbody></table>
    <p class="note">${h([
      approved ? "Permitted is the CD-1 as the applicant gives it, from its by-law." : `Existing and permitted is the lot as the City records it and ${tested ? `${inForce}, the zoning in force,` : district || "the zoning"} as the rule stack holds it.`,
      tested ? `Sought is ${district}, which applies only if Council rezones the lot.` : "",
      "Proposed is the scheme as drawn; the lot as it stands today is on the Site Overview.",
      approved ? `${inForce || "The district"} before the rezoning set ${[limitOf(G("Floor space ratio")) && `a floor space ratio ${limitOf(G("Floor space ratio"))}`, limitOf(G("Building height")) && `a height ${limitOf(G("Building height"))}`].filter(Boolean).join(" and ") || "its own limits"}.` : "",
      "A row ruled at its ends is past the zoning; its question for staff is numbered.",
    ].filter(Boolean).join(" "))}</p>`;
}

/* The program's home types the plans place: every type the option asked for where the layout keeps no count of what it
   placed, else only those it placed, each with its count (9 Dec 2026, Keefer: the program listed two three-bedroom homes
   and a studio the plans never drew, as "8 homes" beside a mix of 5). */
function placedProgram(lay) {
  const prog = ((lay && lay.program) || []).filter(b => b.net_m2_each != null);
  const t = lay && lay.area_schedule && lay.area_schedule.totals && lay.area_schedule.totals.homes;
  if (!t || typeof t !== "object") return prog.map(b => ({ ...b, placed: b.count }));
  return prog.map(b => ({ ...b, placed: Number(t[b.key]) || 0 })).filter(b => b.placed > 0);
}

/* The City's parking minimum, from the rule stack: {min a home, cite}, or null where the rules hold none. */
function parkingRule() {
  const r = (state.rules || []).find(x => x.check === "parking_minimums");
  if (!r || !r.params || typeof r.params.minimum_spaces_per_unit !== "number") return null;
  const when = /(january|february|march|april|may|june|july|august|september|october|november|december)\s+\d{4}/i.exec(String((r.source || {}).section || (r.source || {}).title || ""));
  return { min: r.params.minimum_spaces_per_unit, cite: `the Parking By-law${when ? `, since ${when[0]}` : ""}` };
}

/* The pages: 11 x 17 landscape, no printer margin, each `.pg` laying itself out. On the screen they stand two to a
   spread, as the precedent's; printed, and so in the PDF, every page is its own 17 x 11 sheet, to print on 11 x 17
   paper (9 Dec 2026, Kai: "when i print as PDF. it should publish as 11x17 sheets i can print out on paper"). One
   sheet size throughout, the cover too: a browser's print dialog gives every sheet the first one's size. The cover's
   white left page is not printed, and a blank page that only filled the last spread is left off; the blank and the
   coloured pages before a divider stay, so the pages printed double-sided face each other as the spreads do. The type
   is sized to read on the screen a PDF is mostly read on, a whole page in view, in seven sizes (9 Dec 2026, a designer's
   pass: nineteen sizes, two heading levels a point apart): the title 34 pt light; a lead 13; h3 12; the key figures 14;
   h4, body and tables 9.6; dense tables 8.6; captions, labels and notes 8; caps over tables and figures 7.2. */
const CSS = `
  @page { size: 17in 11in; margin: 0; }
  * { box-sizing: border-box; }
  html { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  body { margin: 0; font: 400 9.6pt/1.5 "IBM Plex Sans", "Helvetica Neue", Arial, sans-serif; color: #1f2933; font-variant-numeric: tabular-nums; }
  ::selection { background: #eaf0f8; color: #14181d; }
  @media screen { body { background: #d9dde2; padding: 0.2in 0; } .spread { margin: 0 auto 0.3in; box-shadow: 0 1px 6px rgba(20, 24, 29, .25); } }
  .spread { display: flex; width: 34in; height: 11in; overflow: hidden; }
  .pg { position: relative; flex: 0 0 17in; width: 17in; height: 11in; overflow: hidden; background: #ffffff; }
  @media screen { .spread .pg.l { box-shadow: inset -1px 0 0 #e3e6ea; } }
  @media print {
    .spread { display: block; width: 17in; height: auto; overflow: visible; }
    .pg { break-after: page; page-break-after: always; }
    .cover .cv-left, .spread:last-child .pg.blank:last-child { display: none; }
    .spread:last-child .pg:last-child, .spread:last-child .pg:has(+ .pg.blank:last-child) { break-after: auto; page-break-after: auto; }
  }
  p { margin: 0 0 6pt; }
  .muted { color: #5f6672; }
  /* a gap says why it is empty, quieter than what is known */
  .unk { color: #5f6672; font-style: italic; font-size: 0.88em; }
  .note { font-size: 8pt; color: #3d4752; line-height: 1.45; max-width: 7.6in; }
  .note.top { margin-bottom: 8pt; }
  .lead { font-size: 13pt; line-height: 1.45; margin-bottom: 12pt; color: #14181d; }
  .disclaimer { font-weight: 500; color: #1f2933; }
  .credit { position: absolute; left: 0; bottom: 0; margin: 0; font-size: 8pt; color: #5f6672; max-width: 7.6in; }

  /* the running head (the section over a rule, on the outer edge) and the running foot (the number and the office on a
     left page, the project and the number on a right) */
  .rh { position: absolute; top: 0.42in; width: 7.6in; margin: 0; padding-bottom: 5pt; border-bottom: 0.6pt solid #1f2933;
        font: 500 7.2pt/1 "IBM Plex Sans", Arial, sans-serif; letter-spacing: .09em; text-transform: uppercase; }
  .rh.l { left: 0.6in; } .rh.r { right: 0.6in; text-align: right; }
  .rf { position: absolute; bottom: 0.38in; margin: 0; font-size: 8pt; color: #5f6672; }
  .rf.l { left: 0.6in; } .rf.r { right: 0.6in; text-align: right; }
  .rf b { color: #1f2933; font-weight: 600; margin-right: 4pt; }
  .rf.l .pn { color: #1f2933; margin-right: 10pt; }
  .rf.r .pn { color: #1f2933; margin-left: 10pt; }

  /* titles: light and large, as a presentation set's; the body below them on the page's margins */
  .pt { position: absolute; left: 0.6in; top: 0.86in; margin: 0; font: 300 34pt/1.1 "IBM Plex Sans", "Helvetica Neue", Arial, sans-serif; letter-spacing: -0.012em; color: #14181d; }
  h3 { font-size: 12pt; font-weight: 600; margin: 0 0 8pt; color: #14181d; }
  h3.gap { margin-top: 20pt; }
  h4 { font-size: 9.6pt; font-weight: 600; margin: 12pt 0 4pt; color: #14181d; }
  h4:first-child { margin-top: 0; }
  /* the letter's head: what it is about, then its date and to whom; its three columns each under the same rule */
  .lt-head { margin: 0 0 14pt; }
  .body .lt-re { margin: 0 0 2pt; font-size: 12pt; font-weight: 600; color: #14181d; max-width: none; }
  .lt-date, .lt-to { display: inline; margin: 0; font-size: 9.6pt; color: #3d4752; }
  .lt-date::after { content: " · "; }
  .cols3.letter > div { border-top: 0.9pt solid #1f2933; padding-top: 8pt; }
  /* the key figures: the strip a planner reads before anything else on the page */
  .kf { display: grid; grid-template-columns: repeat(6, minmax(0, 1fr)); border-top: 1.5pt solid #14181d; margin: 0 0 24pt; }
  .kf > div { padding: 7pt 10pt 0 0; min-width: 0; }
  .kf > div + div { border-left: 0.4pt solid #d5dae0; padding-left: 10pt; }
  .kf p { margin: 0; }
  .kf-k { font-size: 7.2pt; font-weight: 600; letter-spacing: .08em; text-transform: uppercase; color: #5f6672; margin-bottom: 5pt !important; }
  .kf-v { font-size: 14pt; line-height: 1.2; color: #14181d; }
  .kf-s { font-size: 8pt; color: #5f6672; margin-top: 3pt !important; }
  .body { position: absolute; left: 0.6in; right: 0.6in; top: 1.85in; bottom: 0.9in; }
  .body.split { display: grid; grid-template-columns: 4.3in minmax(0, 1fr); column-gap: 0.55in; }
  .body.split.wide { grid-template-columns: 5.6in minmax(0, 1fr); }
  .body.cols2, .cols2 { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); column-gap: 0.6in; align-content: start; }
  .body.cols3, .cols3 { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); column-gap: 0.55in; align-content: start; }
  .body p, .body li { max-width: 5.2in; }

  /* a drawing fitted to the room it is given, its caption under it */
  .dwg { margin: 0; min-height: 0; display: flex; flex-direction: column; height: 100%; }
  .dwg .sv { position: relative; flex: 1 1 auto; min-height: 0; }
  .dwg .sv > svg { position: absolute; inset: 0; width: 100%; height: 100%; }
  .dwg .sv.at { display: flex; align-items: center; justify-content: center; }
  .dwg .sv.at > svg { position: static; }
  .dwg .sv.at.top { align-items: flex-start; justify-content: flex-start; }
  .dwg figcaption { flex: 0 0 auto; font-size: 8pt; color: #3d4752; padding-top: 4pt; margin-top: 4pt; border-top: 0.4pt solid #d5dae0; }
  .dwg figcaption b { color: #1f2933; }
  /* a drawing's legend, in its caption (.key is the floor plans' own, at the page's foot) */
  .lgd { display: flex; flex-wrap: wrap; gap: 2pt 12pt; margin: 0 0 4pt; color: #3d4752; }
  .lgd .ki { display: inline-flex; align-items: center; gap: 4pt; white-space: nowrap; }
  .lgd .ki svg { width: 22pt; height: 9pt; flex: 0 0 auto; overflow: visible; }
  .kk { display: inline-flex; align-items: center; gap: 3pt; margin-left: 9pt; }
  .kk i, .key i { display: inline-block; width: 9pt; height: 6pt; border: 0.4pt solid #5f6672; }
  .fl-h { font-size: 9.6pt; margin: 0 0 4pt; }
  .fl-h .muted { font-weight: 400; }
  .plans { position: absolute; left: 0.6in; right: 0.6in; top: 1.85in; bottom: 0.95in; display: grid; column-gap: 25pt; row-gap: 14pt; align-content: start; }
  .pl svg { display: block; }
  .scale-note { position: absolute; right: 0.6in; top: 1.3in; margin: 0; font-size: 8pt; color: #5f6672; }
  .key { position: absolute; left: 0.6in; right: 0.6in; bottom: 0.66in; display: flex; flex-wrap: wrap; gap: 3pt 12pt; font-size: 8pt; color: #3d4752; }
  .key i { margin-right: 3pt; vertical-align: -0.5pt; }
  .key i.acc { width: 5pt; height: 5pt; border-radius: 50%; background: #245f9c; border: 0; }

  /* facts: a ruled table, each label beside its value, as a data sheet */
  .facts { margin: 0 0 8pt; border-top: 0.6pt solid #9aa3ad; }
  .facts > div { display: grid; grid-template-columns: 1.6in minmax(0, 1fr); column-gap: 10pt; padding: 4pt 0; border-bottom: 0.4pt solid #d5dae0; break-inside: avoid; }
  .facts dt { font-size: 8pt; color: #5f6672; padding-top: 1.4pt; }
  .facts dd { margin: 0; font-size: 9.6pt; }
  .facts.compact > div { padding: 2.6pt 0; }
  .facts.compact dd { font-size: 8.6pt; }
  /* the mix: one bar of shares, its key two to a row */
  .mixbar { display: flex; gap: 1.5pt; height: 16pt; margin: 2pt 0 8pt; }
  .mixbar i { display: block; min-width: 2pt; border: 0.4pt solid #5f6672; }
  .mixkey { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); column-gap: 18pt; margin: 0 0 12pt; }
  .mixkey > div { display: flex; justify-content: space-between; gap: 8pt; padding: 4pt 0; border-bottom: 0.4pt solid #d5dae0; }
  .mixkey dt i { display: inline-block; width: 9pt; height: 6pt; margin-right: 5pt; border: 0.4pt solid #5f6672; vertical-align: 0; }
  .mixkey dd { margin: 0; color: #3d4752; }
  .mixkey dd b { color: #14181d; margin-right: 6pt; }

  /* tables: ruled rows on white */
  table { width: 100%; border-collapse: collapse; table-layout: fixed; font-size: 9.6pt; line-height: 1.4; margin: 0 0 8pt; }
  th, td { text-align: left; vertical-align: top; padding: 4pt 8pt 4pt 0; border-bottom: 0.4pt solid #d5dae0; overflow-wrap: anywhere; }
  thead th { font-size: 7.2pt; font-weight: 600; letter-spacing: .08em; text-transform: uppercase; color: #5f6672; border-bottom: 0.9pt solid #1f2933; padding-top: 0; }
  tbody th { font-weight: 600; }
  .cl { display: block; font-size: 8pt; font-weight: 400; color: #5f6672; margin-top: 1pt; }
  /* a citation is a line under its clause, two under a policy; the Sources page gives each whole */
  .clauses .cl { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .pol .cl { display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
  .num-r td, .num-r th { text-align: right; }
  .num-r td:first-child, .num-r th:first-child, .num-r .l { text-align: left; }
  tr.total td { font-weight: 600; border-top: 0.9pt solid #1f2933; }
  .areas td.l, .areas th.l { padding-left: 14pt; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .areas td.m0, .areas th.m0 { border-left: 0.6pt solid #9aa3ad; }
  .areas .zero { color: #9aa3ad; }
  .clauses td, .clauses tbody th { font-size: 8.6pt; }
  .ref { font-family: "IBM Plex Mono", Consolas, monospace; font-weight: 600; font-size: 7.2pt; color: #1f2933; }
  /* the overview: one row a figure in five bands, a row past the zoning ruled at its two ends and keyed to its question */
  .ovw td, .ovw tbody th { font-size: 9.6pt; padding-top: 3pt; padding-bottom: 3pt; }
  .ovw tr.band th { padding: 10pt 0 2.5pt; font-size: 7.2pt; font-weight: 600; letter-spacing: .08em; text-transform: uppercase; color: #5f6672; border-bottom: 0.6pt solid #9aa3ad; }
  .ovw tbody tr.band:first-child th { padding-top: 5pt; }
  .ovw tr.past > :first-child, .form-cmp tr.past > :first-child { box-shadow: inset 1.6pt 0 0 #b8860b; }
  .ovw tr.past > :last-child, .form-cmp tr.past > :last-child { box-shadow: inset -1.6pt 0 0 #b8860b; }
  .ovw tbody th { padding-left: 4pt; }
  .form-cmp td:first-child { padding-left: 4pt; }
  .chg td, .form-cmp td { font-size: 8.6pt; }
  .qt { display: inline-block; margin-left: 4pt; padding: 0 3pt; border: 0.6pt solid #7a5a00; border-radius: 2pt; font-size: 7.2pt; font-weight: 600; color: #7a5a00; }

  /* lists */
  ul.dots { margin: 0 0 6pt; padding-left: 11pt; }
  ul.dots li { margin: 0 0 4pt; }
  ol.asks { margin: 0; padding-left: 16pt; }
  ol.asks li { margin: 0 0 7pt; padding-left: 2pt; }
  ol.asks li::marker { font-weight: 600; }
  /* the questions, the destination of the package: each numbered large, the figures it rests on under it */
  ol.qs { list-style: none; margin: 0; padding: 0; }
  ol.qs li.q { display: grid; grid-template-columns: 36pt minmax(0, 1fr); column-gap: 6pt; margin: 0 0 12pt; padding: 0 0 12pt; border-bottom: 0.4pt solid #d5dae0; max-width: none; }
  .q-n { font: 300 20pt/1 "IBM Plex Sans", "Helvetica Neue", Arial, sans-serif; color: #14181d; }
  .q-t { margin: 0 0 4pt; font-size: 12pt; line-height: 1.45; max-width: 6.4in; color: #14181d; }
  .q-f { margin: 0; font-size: 8pt; color: #5f6672; max-width: 6.4in; }
  .body.qpage { grid-template-rows: minmax(0, 1fr); align-content: stretch; }
  .q-col { display: flex; flex-direction: column; min-height: 0; }
  .q-contact { margin-top: auto; padding-top: 16pt; }
  .q-contact .sig { margin-top: 4pt; }
  .sources { list-style: none; margin: 0; padding: 0; font-size: 8.6pt; columns: 2; column-gap: 0.6in; }
  .sources li { display: grid; grid-template-columns: 26pt 1fr; padding: 3.5pt 0; border-bottom: 0.4pt solid #d5dae0; break-inside: avoid; max-width: none; }
  .url { font-family: "IBM Plex Mono", Consolas, monospace; font-size: 7.2pt; color: #245f9c; overflow-wrap: anywhere; }
  dl.why { margin: 0; }
  dl.why > div { margin: 0 0 9pt; }
  dl.why dt { font-weight: 400; }
  dl.why dt b { font-weight: 600; }
  dl.why dd { margin: 2pt 0 0; }
  dl.route { margin: 0 0 6pt; }
  dl.route > div { padding: 5pt 0; border-bottom: 0.4pt solid #d5dae0; }
  dl.route dt { font-size: 8pt; color: #5f6672; }
  dl.route dd { margin: 1pt 0 0; }
  .route-box { margin: 0; }
  .sig { margin-top: 18pt; padding-top: 8pt; border-top: 0.6pt solid #9aa3ad; }
  .sig-name { font-size: 12pt; font-weight: 500; margin: 0 0 3pt; }

  /* the project team */
  .team { display: grid; grid-template-columns: 1.4fr 1fr 1fr 1fr; gap: 16pt 0.5in; align-items: start; }
  .team.four { grid-template-columns: repeat(4, minmax(0, 1fr)); margin-top: 6pt; }
  .tm-k { margin: 0 0 6pt; font-size: 7.2pt; font-weight: 600; letter-spacing: .08em; text-transform: uppercase; color: #5f6672; }
  .tm-r { margin: 0 0 3pt; font-size: 8pt; color: #5f6672; }
  .tm-v { font-size: 12pt; font-weight: 500; margin: 0 0 3pt; }
  .tm-v.sm { font-size: 9.6pt; font-weight: 600; }
  .tm-s { font-size: 8.6pt; color: #3d4752; margin: 0 0 2pt; }
  .tm-about { font-size: 8.6pt; color: #3d4752; margin: 10pt 0 0; max-width: 4.6in; }
  .tm-logo { margin: 14pt 0 0; }
  .tm-logo img { max-width: 2.2in; max-height: 0.8in; }
  .tm-line { font-size: 9.6pt; }
  .rule-block { margin-top: 24pt; padding-top: 12pt; border-top: 0.6pt solid #9aa3ad; }

  /* the contents */
  .toc2 { display: grid; grid-template-columns: repeat(2, 6.6in); column-gap: 0.8in; align-items: start; }
  ol.toc { list-style: none; margin: 0; padding: 0; }
  ol.toc li { display: flex; justify-content: space-between; gap: 12pt; font-size: 9.6pt; padding: 2pt 0; max-width: none; }
  ol.toc li b { font-weight: 400; }
  ol.toc .toc-sec { align-items: baseline; font-size: 12pt; font-weight: 600; margin-top: 18pt; padding: 0 0 4pt; border-bottom: 0.6pt solid #9aa3ad; margin-bottom: 3pt; }
  ol.toc .toc-sec:first-child { margin-top: 0; }
  ol.toc .toc-sec i { font: 300 20pt/1 "IBM Plex Sans", "Helvetica Neue", Arial, sans-serif; font-style: normal; margin-right: 10pt; }
  ol.toc .toc-sec b { font-weight: 600; font-size: 12pt; }
  ol.toc .toc-p { padding-left: 12pt; color: #3d4752; }
  ol.toc .toc-top { color: #3d4752; }

  /* the cover and the dividers: the office's field (the signal blue where none is given), its type in white or ink */
  /* the cover spread: the building alone on the left page, the field with the title on the right (the front) */
  .cv-field { position: absolute; top: 0; bottom: 0; right: 0; left: 0; background: var(--field); color: var(--field-ink); text-align: right; }
  .cv-top { position: absolute; top: 1.2in; right: 0.9in; left: 3.6in; }
  .cv-name { font: 300 58pt/1.05 "IBM Plex Sans", Arial, sans-serif; margin: 0 0 12pt; letter-spacing: -0.015em; }
  .cv-addr { font-size: 14pt; font-weight: 500; margin: 0; }
  .cv-legal { font-size: 9.6pt; margin: 6pt 0 0; opacity: .9; }
  .cv-mid { position: absolute; top: 5in; right: 0.9in; left: 3.6in; }
  .cv-rule { display: block; width: 4.6in; margin: 0 0 22pt auto; border-top: 0.9pt solid currentColor; opacity: .9; }
  .cv-kind { font-size: 26pt; font-weight: 400; margin: 0 0 5pt; }
  .cv-sub { font-size: 12pt; margin: 0 0 3pt; }
  .cv-date { font-size: 12pt; margin: 12pt 0 8pt; }
  .cv-foot { position: absolute; bottom: 0.65in; right: 0.9in; left: 3.6in; }
  .cv-logo { display: inline-block; margin: 0 0 10pt; padding: 8pt 10pt; background: #ffffff; border-radius: 2pt; }
  .cv-logo img { display: block; max-width: 2.6in; max-height: 0.85in; }
  .cv-who { font-size: 18pt; font-weight: 600; margin: 0 0 4pt; }
  .cv-credit { font-size: 8pt; margin: 14pt 0 0; opacity: .85; }
  .field { background: var(--field); }
  .divider .dv-title { position: absolute; right: 0.6in; left: 3in; top: 4.6in; text-align: right; }
  .dv-name { font: 300 40pt/1.1 "IBM Plex Sans", Arial, sans-serif; margin: 0 0 16pt; color: #14181d; }

  /* a standing: its mark and its words, readable in grey on paper */
  /* a figure's standing is words set in weight, never a glyph in a coloured disc: a City submission, not the screen's
     status board (the finish review). What meets reads plain; what goes past a limit, or waits on staff, is heavier */
  .st { font-size: inherit; font-weight: 500; color: #1f2933; }
  .st-pass { font-weight: 400; }
  .st-conditional { font-weight: 600; color: #6b4a00; }
  .st-uncertain { font-weight: 600; }
  .st-info { color: #3e4752; }
  .st-na { color: #5f6672; font-weight: 400; }`;
