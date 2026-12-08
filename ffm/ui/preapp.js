/* The architect's PDF: the run laid out as a pre-application package for the City (8 Dec 2026, Kai: "For the
   architect view, the PDF generated should be laid out with the information showing like a preapplication to the
   city", after a practice's Preliminary Project Inquiry to the City of Vancouver: an 11 x 17 landscape set with a
   cover, the project team and a letter of intent, contents, numbered sections each opened by a divider, the site
   and project overviews side by side, permitted against proposed, the site's context, the proposal and its
   rationale, and the floor plans as an appendix).

   The order:
     Cover                    the project, the address, the kind of document and its date, who prepared it
     Project team             who applies, owns, proposes and operates, who is still to be engaged, the City's contacts
     Letter of intent         the proposal, the approval route, what is asked, the design rationale
     Contents                 with the project at a glance beside it
     1 Introduction           Site overview (site data, build summary) | Project overview (permitted | proposed, routes)
     2 Site context           the site in its context (FIG 01), the existing site and the code site plan
     3 Preliminary proposal   massing and rationale, homes and stacking, elevations, relaxations and questions for staff
     4 Appendices             floor plans, the area schedule, the zoning and code clauses, sources, about this package

   Every page is a fixed 17 x 11 in sheet (`.pg`), so the contents can give page numbers; a table longer than a sheet
   is cut into sheets by an estimate of its rows' lines. Nothing here is worked out: every figure is the run's (the
   ledger, the massing, the layout and its sheets, the engine's guidelines table). The money is not printed: a
   pre-application goes to the City, and the developer's pro-forma stays in the memo (More formats, Memo PDF).
   Loaded only through paper.js, which is itself loaded on first use; this module never imports paper.js. */

import { cap, fmtNum, h, STATUS_WORD, todayISO } from "./core/util.js";
import { state } from "./core/state.js";
import { districtOf, optWord } from "./fields.js";
import { isDraft, rev } from "./runs.js";
import { myName } from "./issue.js";
import { roleProfile } from "./roles.js";
import { dateWords, memoRefs, takesRef } from "./memo/memo.js";
import { frontOf } from "./memo/front.js";
import { layoutOpenItems } from "./memo/answers.js";
import { splitValues, withPlans } from "./memo/clauses.js";
import { openSiteQuestions } from "./memo/enquiry.js";
import { BLOCK_TONE, northArrow, paperFit, projectTurn, siteContext } from "./figures/common.js";
import { figPlan } from "./figures/plan.js";
import { figSection } from "./figures/section.js";
import { fig3d, VIEW3D } from "./figures/fig3d.js";
import { massLine, yardWords } from "./figures/cards.js";

export const PREAPP_TITLE = "Preliminary Project Inquiry";

const IN = 72;                         // points to the inch: the sheets are measured in inches, drawings in points
const UNITS = [["studio", "Studio"], ["one_bed", "One bedroom"], ["two_bed", "Two bedroom"], ["three_bed_plus", "Three bedroom"], ["four_bed", "Four bedroom"]];
const UNIT_WORD = Object.fromEntries(UNITS);
const BUILDING_WORDS = { apartment: "an apartment building", ground_oriented: "ground-oriented homes", tower: "a tower" };
const ZONE_SHORT = { studio: "Studio", one_bed: "1 bed", two_bed: "2 bed", three_bed_plus: "3 bed", four_bed: "4 bed", corridor: "Corridor", core: "Core",
  services: "Services", amenity: "Amenity", non_residential: "Non-res.", design_space: "Lobby", commercial: "Commercial", void: "Open to below", spare: "" };
const ZONE_KEY = [["four_bed", "4 bed"], ["three_bed_plus", "3 bed"], ["two_bed", "2 bed"], ["one_bed", "1 bed"], ["studio", "Studio"], ["amenity", "Amenity"],
  ["non_residential", "Non-residential"], ["commercial", "Commercial"], ["design_space", "Lobby"], ["services", "Services"], ["core", "Core"], ["corridor", "Corridor"], ["other", "Other"]];
const KIND = { maximum: "at most", minimum: "at least" };
// the open items the City answers, as the engine tells them (engine._CITY_WORDS), for a ledger from before `answered_by`
const CITY_WORDS = /City of Vancouver|municipality's planning|City staff/;
const FUNDER_WORDS = /BC Housing|BC Builds|CMHC|Build Canada Homes/;

const num = (v, dp = null) => {
  if (v == null || v === "" || !isFinite(Number(v))) return "";
  const x = Number(v);
  return dp != null ? x.toFixed(dp) : Number.isInteger(x) ? fmtNum(x) : fmtNum(Math.round(x * 100) / 100);
};
const m2 = v => (v == null || !isFinite(Number(v)) ? "" : `${fmtNum(Math.round(Number(v)))} m²`);
const ft2 = v => (v == null || !isFinite(Number(v)) ? "" : `${fmtNum(Math.round(Number(v) * 10.7639))} ft²`);
const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const and = xs => (xs.length > 1 ? `${xs.slice(0, -1).join(", ")} and ${xs[xs.length - 1]}` : xs[0] || "");
const firstSentence = s => { const t = String(s || "").trim(); const m = /^(.+?[.;])(\s|$)/.exec(t); return m ? m[1].replace(/;$/, ".") : t; };
const clauseHead = s => String(s || "").split(/\.\s+(?=[A-Z])/)[0];   // a clause's citation, before its explanation
const clip = (s, n) =>{ const t = String(s || "").trim(); return t.length > n ? `${t.slice(0, n).replace(/[\s,;(]+[^\s,;(]*$/, "")}…` : t; };
const mark = s =>`<span class="st st-${h(s || "na")}">${h(STATUS_WORD[s] || cap(s) || "—")}</span>`;
const none = (w = "not recorded") => `<span class="muted">${h(w)}</span>`;

/* The run's homes by type: the option's units where entered, else the layout's program. */
function homesOf(opt, lay) {
  const u = opt.units || {};
  const rows = UNITS.map(([k, w]) => [k, w, Number(u[k]) || 0]).filter(r => r[2]);
  if (rows.length) return rows;
  return ((lay && lay.program) || []).filter(b => b.net_m2_each != null && b.count).map(b => [b.key, b.label, b.count]);
}

/* The building in a few words: the R1-1 form's buildings, else the layout's type. */
function buildingWords(run, pm) {
  const opt = run.ledger.inputs.option || {}, lay = run.layout || {};
  const parts = ((pm && pm.buildings) || []).filter(b => b && b.name);
  if (parts.length > 1) return `${(opt.massing || {}).form ? `a ${String(opt.massing.form).replace(/_/g, " ")} form of ` : ""}${parts.length} buildings (${and(parts.map(b => String(b.name).toLowerCase()))})`;
  const type = (lay.plate || {}).building_type || opt.building_type;
  return BUILDING_WORDS[type] || "a building";
}

/* What the zoning is, in the words a planner uses: the district in force, or the one this run tests by rezoning. */
function zoningWords(site, g) {
  const inForce = districtOf(site) || "a district not recorded";
  if (g && g.basis === "tested") return { short: `${g.district} (proposed)`, long: `zoned ${g.in_force || inForce}, read here against ${g.district} by rezoning` };
  return { short: inForce, long: `zoned ${inForce}` };
}

/* The approval route in one sentence, from the engine's three routes (allowed.routes). */
function routeSentence(L, g) {
  const ans = L.summary.answers, opt = L.inputs.option || {}, rts = ans.allowed.routes;
  const district = (g && g.district) || districtOf(L.inputs.site || {}) || "the district";
  if (ans.allowed.by_rezoning.verdict === "approved") return `Council approved the rezoning${opt.rezoning_approved_on ? ` on ${dateWords(opt.rezoning_approved_on)}` : ""}; the proposal is read against the limits it set.`;
  if (g && g.basis === "tested") return `It would need a rezoning from ${g.in_force || "the zoning in force"} to ${g.district}; this package reads it against ${g.district}'s schedule as if Council had rezoned the lot, and asks whether that rezoning is supportable.`;
  if (!rts) return `The engine read it against ${district}: outright ${ans.allowed.outright.verdict}, by rezoning ${ans.allowed.by_rezoning.verdict}.`;
  const o = rts.outright.verdict, d = rts.discretion.verdict, r = rts.rezoning.verdict;
  if (o === "yes") return `It is read as permitted outright under ${district}: no relaxation of the schedule's figures and no rezoning is sought.`;
  if (o === "yes, with conditions") return `It is read as permitted outright under ${district}, with the conditions set out in this package.`;
  if (d === "possible") return `It goes beyond ${district}'s outright figures and stays within what the Director of Planning may allow: this inquiry asks whether that discretion would be supported.`;
  if (["needed", "yes", "not yet confirmed"].includes(r)) return `It goes beyond what ${district} allows outright, so it would need a rezoning${opt.rezoning_path ? ` (${opt.rezoning_path})` : ""}: this inquiry asks whether one would be supported.`;
  return `Outright: ${o}. By the Director's discretion: ${d}. By rezoning: ${r}.`;
}

/* The relaxations a planner reads first: each figure the schedule limits where the build goes past it. */
function relaxationsOf(g) {
  return ((g && g.rows) || []).filter(r => ["fail", "conditional"].includes(r.status) && r.limit != null && r.proposed != null && r.limit_kind !== "listed")
    .map(r => {
      const over = r.limit_kind === "maximum" ? Number(r.proposed) > Number(r.limit) : r.limit_kind === "minimum" ? Number(r.proposed) < Number(r.limit) : true;
      return over ? { ...r, words: `${r.figure}: ${num(r.proposed)}${r.unit ? ` ${r.unit}` : ""} proposed, against ${KIND[r.limit_kind] || ""} ${num(r.limit)}${r.unit ? ` ${r.unit}` : ""}` } : null;
    }).filter(Boolean);
}

/* The open items the City answers (enquiry.js reads the same), and the rest a person settles: the funders' are not the
   City's business and stay in the memo. */
function questionsOf(run) {
  const L = run.ledger, ans = L.summary.answers || {};
  const items = [...(ans.unsure || []), ...layoutOpenItems(run)];
  const by = u => u.answered_by || (CITY_WORDS.test(u.contact || "") ? "city" : FUNDER_WORDS.test(u.contact || "") ? "funder" : null);
  const layerOf = Object.fromEntries((L.results || []).map(r => [r.rule_id, r.layer]));
  return {
    city: items.filter(u => by(u) === "city"),
    // the operator's and the funders' own items (who runs the homes, the staffing, the parts the funders do not test)
    // are not the City's either
    rest: items.filter(u => by(u) !== "city" && by(u) !== "funder" && by(u) !== "operator" && !["E", "F"].includes(layerOf[u.rule_id])
      && !/^(operator\.|coverage\.funders)/.test(String(u.rule_id || ""))),
    site: openSiteQuestions(L.inputs.site || {}),
    said: (ans.staff_said || []).filter(s => s.current),
  };
}

/* Cut rows into sheets by an estimate of the lines each takes. */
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
function sheetAt(svg, boxW, boxH, per = 0.75) {
  const vb = (String(svg || "").match(/viewBox="([^"]+)"/) || [])[1];
  if (!vb) return svg;
  const [, , w, hh] = vb.trim().split(/[\s,]+/).map(Number);
  if (!(w > 0 && hh > 0)) return svg;
  const k = Math.min(per, boxW / w, boxH / hh);
  return svg.replace(/<svg\b([^>]*)>/, (all, attrs) => `<svg${attrs.replace(/\s(width|height|style)="[^"]*"/g, "")} style="width:${(w * k).toFixed(1)}pt;height:${(hh * k).toFixed(1)}pt">`);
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

/* The floor plans' room on a sheet (points) and the scales they are drawn at: every plan in the package at one
   standard scale, as a set of drawings is. */
const PLANS = { w: 15.8 * IN, h: 8.4 * IN, gapX: 25, gapY: 14, head: 17, padL: 22, padT: 16, padR: 48, padB: 44 };
const SCALES = [50, 75, 100, 125, 150, 200, 250, 300, 400, 500, 750, 1000, 1250, 1500, 2000, 2500, 5000];
const ptPerM = d => 2834.6 / d;                                  // 1 m at 1:d, in points (1 mm = 2.8346 pt)

/* A plate's turn on the sheet: the quarter turn nearest north (project north), as the floor picker's plans are. */
function plateTurn(Lay, bearing) {
  const p = Lay.plate || {}, Wm = Number(p.width_m) || 1, Dm = Number(p.depth_m) || 1;
  const plateBearing = bearing == null ? null : bearing - (Number(p.angle_deg) || 0);
  const turn = plateBearing == null ? 0 : projectTurn(plateBearing);
  const quarter = Math.abs(turn) === 90;
  return { p, Wm, Dm, plateBearing, turn, quarter, fw: quarter ? Dm : Wm, fd: quarter ? Wm : Dm };
}

/* How the plans sit on the sheets: the columns and rows of plans a sheet takes and the one scale they share. The fewest
   sheets at a scale no more than two steps smaller than one plan to a sheet would take, then the largest scale. */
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
  // a point in the plate's own frame (street at the foot, x along the width) to the sheet, turned by `turn` clockwise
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

/* The package. */
export function preappDocument(run) {
  const L = run.ledger, site = L.inputs.site || {}, opt = L.inputs.option || {}, ans = L.summary.answers || {};
  const res = withPlans(L.results, run), g = run.guidelines || null, lay = run.layout || null, S = run.sheets || {}, m = run.massing || null;
  const pm = m ? (m.masses || []).find(x => x.name === "proposed") || null : null;
  const address = String(site.address || site.id || "the site");
  const project = address.split(",")[0].replace(/\s*\([^)]*\)/g, "").trim() || address;   // "1010 Expo Blvd (formerly …)" → "1010 Expo Blvd"
  const asOf = dateWords(L.run.as_of), printed = dateWords(todayISO());
  const revA = rev(run.run_id), draft = isDraft(run.run_id);
  const who = myName(), role = (roleProfile() || {}).label || "Architect";
  const city = site.municipality || "the City of Vancouver";
  const Z = zoningWords(site, g);
  const refOf = memoRefs(res);
  const homes = homesOf(opt, lay), homesTotal = lay && lay.units_total ? lay.units_total : homes.reduce((t, r) => t + r[2], 0);
  const storeys = (pm && pm.storeys) || opt.storeys, height = (pm && pm.height_m) || opt.height_m;
  const gfa = (pm && pm.gfa_m2) || opt.gfa_m2, fsr = pm && pm.fsr != null ? pm.fsr : gfa && site.site_area_m2 ? gfa / site.site_area_m2 : null;
  const relax = relaxationsOf(g);
  const rts = ans.allowed && ans.allowed.routes;
  /* What a figure past the schedule is on this route: a relaxation for the Director's discretion; what a rezoning would
     set; or, under a rezoning Council approved, a figure the rezoning already set (the guidelines table is then the
     zoning before it: the rules hold no CD-1 by-law). */
  const routeKind = ans.allowed && ans.allowed.by_rezoning && ans.allowed.by_rezoning.verdict === "approved" ? "approved"
    : g && g.basis === "tested" ? "rezoning"
    : rts && rts.discretion && rts.discretion.verdict === "possible" ? "relax"
    : rts && !/^yes/.test(rts.outright.verdict || "") && ["needed", "yes", "not yet confirmed"].includes(rts.rezoning.verdict) ? "rezoning" : "relax";
  const dName = (g && g.district) || districtOf(site) || "the schedule";
  const PAST = {
    relax: { head: "Relaxations Sought", short: "Past the schedule", ask: `past ${dName}'s figures, for the Director of Planning's discretion`, glance: "past the schedule", none: "No relaxation is sought: every figure the schedule sets is met." },
    rezoning: { head: "Beyond the Schedule", short: "Beyond the schedule, for the rezoning to set", ask: `beyond what ${dName} allows outright, for the rezoning to set`, glance: "for the rezoning to set", none: "Every figure the schedule sets is met." },
    approved: { head: "Set by the Rezoning", short: `Beyond ${dName}, set by the rezoning`, ask: `beyond ${dName}'s outright limits, set by the rezoning Council approved${opt.rezoning_approved_on ? ` on ${dateWords(opt.rezoning_approved_on)}` : ""}; no relaxation is sought on them`, glance: "set by the approved rezoning", none: "Every figure the schedule sets is met." },
  }[routeKind];
  const stCell = r => routeKind === "approved" && r.status === "fail" ? `<span class="st st-na">Rezoned</span>` : mark(r.status);
  const Q = questionsOf(run);
  const fs = frontOf(run);
  const tenure = opt.tenure ? optWord("option", "tenure", opt.tenure) : "";
  const housing = opt.housing_type && opt.housing_type !== "independent" ? optWord("option", "housing_type", opt.housing_type) : "";
  const ctx = m ? siteContext(site, m) : null;
  const bearing = ctx && ctx.osm ? ctx.osm.bearing : null;
  const streetName = ((site.context || {}).street || {}).name || site.front_street || "";
  const cross = ((site.context || {}).cross_street || {}).name || "";

  /* ---------------------------------------------------------------- the sheets, in order */
  const pages = [];
  const add = (sec, title, body, { toc = true, kind = "page" } = {}) => pages.push({ sec, title, body, toc, kind });
  const SECTIONS = { 1: "Introduction", 2: "Site Context & Analysis", 3: "Preliminary Proposal", 4: "Appendices" };

  // the cover: the building in its context on the left, the type on the signal field on the right
  let coverArt = "";
  if (m) {
    const keep = { program: VIEW3D.program, shadows: VIEW3D.shadows };
    VIEW3D.program = false; VIEW3D.shadows = false;
    try { coverArt = paperFit(fs => fig3d(m, ctx, 35, 28, fs), 215, 200, 2.4).replace(/ tabindex="0"/, ""); } catch (e) { coverArt = ""; }
    Object.assign(VIEW3D, keep);
  }
  add(0, "Cover", `
    ${coverArt ? `<div class="cv-art"><div class="sv">${coverArt}</div><p class="cv-cap">${h(project)} · ${h(cap(buildingWords(run, pm)))}${storeys ? `, ${h(plural(Number(storeys), "storey"))}` : ""} · the setback envelope and the outright mass, in the block's context</p></div>` : ""}
    <div class="cv-field${coverArt ? "" : " full"}">
      <div class="cv-top"><h1 class="cv-name">${h(project)}</h1><p class="cv-addr">${h(address)}</p></div>
      <div class="cv-mid"><span class="cv-rule"></span><p class="cv-kind">${PREAPP_TITLE}</p><p class="cv-date">${h(printed)}</p>
        <p class="cv-meta">${h(Z.short)} · ${h(revA)}${draft && !/^draft/i.test(revA) ? " (a draft)" : ""} · rules as of ${h(asOf)}</p></div>
      <div class="cv-foot"><p class="cv-k">Prepared by</p><p class="cv-who">${who ? h(who) : "The applicant"}</p><p class="cv-sub">${h(role)} · with First Read</p></div>
    </div>`, { toc: false, kind: "cover" });

  // the project team and the letter of intent
  const hires = new Map();
  for (const u of [...(ans.unsure || []), ...layoutOpenItems(run)]) {
    const trade = u.hire;
    if (!trade || (trade === "an architect" && role === "Architect")) continue;
    if (!hires.has(trade)) hires.set(trade, []);
    hires.get(trade).push(u.title);
  }
  const contacts = [...new Set(Q.city.map(u => String(u.contact || "").split(/;|\(/)[0].trim()).filter(Boolean))];
  const ownerWords = site.owner || (site.owner_type ? cap(optWord("site", "owner_type", site.owner_type)) : "");
  const team = [
    ["Applicant", who || "Not named", [role, "Prepared with First Read, a feasibility screen"]],
    ["Owner", ownerWords || "Not recorded", site.land_tenure_plan ? [`Land: ${site.land_tenure_plan}`] : []],
    opt.proponent && opt.proponent !== site.owner ? ["Proponent", opt.proponent, opt.proponent_type ? [cap(optWord("option", "proponent_type", opt.proponent_type))] : []] : null,
    fs.operator && !/^Not named/.test(fs.operator) ? ["Operator", fs.operator.split(";")[0], []] : null,
  ].filter(Boolean);
  const teamHtml = `<div class="team">${team.map(([k, v, rest]) => `<div class="tm"><p class="tm-k">${h(k)}</p><p class="tm-v">${h(v)}</p>${rest.map(x => `<p class="tm-s">${h(x)}</p>`).join("")}</div>`).join("")}</div>
    ${hires.size ? `<div class="rule-block"><p class="tm-k">To be engaged</p><div class="team three">${[...hires].map(([t, items]) => `<div class="tm"><p class="tm-v">${h(cap(t))}</p>${items.slice(0, 3).map(x => `<p class="tm-s">${h(x)}</p>`).join("")}</div>`).join("")}</div></div>` : ""}
    ${contacts.length ? `<div class="rule-block"><p class="tm-k">City contacts named by the open items</p><ul class="plain-list">${contacts.map(c => `<li>${h(cap(c))}</li>`).join("")}</ul></div>` : ""}`;
  const mix = homes.map(([, w, n]) => `${n} ${w.toLowerCase()}`);
  const buildW = buildingWords(run, pm);
  const intro = `This preliminary project inquiry sets out a proposal for ${address}, a ${m2(site.site_area_m2)} lot (${ft2(site.site_area_m2)}) ${Z.long}${streetName ? `, on ${streetName}${cross ? ` at ${cross}` : ""}` : ""}.`;
  const what = `${who ? `${who} proposes` : "The applicant proposes"} ${buildW}${storeys ? ` of ${plural(Number(storeys), "storey")}` : ""}${height ? `, ${num(height, 1)} m high` : ""}, with ${homesTotal ? plural(homesTotal, "home") : "the homes still to be set"}${tenure ? ` (${tenure.toLowerCase()}${housing ? `, ${housing.toLowerCase()}` : ""})` : ""}${gfa ? ` in ${m2(gfa)} of floor area${fsr != null ? ` (FSR ${num(fsr, 2)})` : ""}` : ""}.`;
  const asks = [
    relax.length ? `${plural(relax.length, "figure")} ${PAST.ask}: ${and(relax.map(r => r.figure.toLowerCase()))}.` : PAST.none,
    Q.city.length || Q.site.length ? `${plural(Q.city.length + Q.site.length, "question")} for City staff, each with what this package assumes until it is answered.` : "No open question waits on City staff.",
  ];
  const env = m && m.envelope;
  const rationale = [
    env ? `Setbacks: ${yardWords(env)}${relax.some(r => /yard/i.test(r.figure)) ? "; a yard under the schedule's minimum is a relaxation for the City to confirm" : ""}.` : "",
    storeys && height ? `Height: ${plural(Number(storeys), "storey")}${opt.floor_to_floor_m ? ` at ${num(opt.floor_to_floor_m, 1)} m floor to floor` : ""}, ${num(height, 1)} m.` : "",
    opt.construction_type ? `Built in ${optWord("option", "construction_type", opt.construction_type).toLowerCase()}.` : "",
    lay && lay.plate && lay.plate.width_m ? `Laid out as ${buildW} on a ${num(lay.plate.width_m, 1)} × ${num(lay.plate.depth_m, 1)} m plate; the first plans place ${lay.units_placed} of the ${lay.units_total} homes.` : "",
    mix.length ? `Homes: ${and(mix)}.` : "",
    pm && pm.buildings && pm.buildings.length > 1 ? `Buildings: ${and(pm.buildings.map(b => `${b.name}${b.storeys ? `, ${plural(Number(b.storeys), "storey")}` : ""}`))}.` : "",
  ].filter(Boolean);
  add(0, "Project Team · Letter of Intent", `
    <section class="half l"><h2 class="pt">Project Team</h2><div class="hbody">${teamHtml}</div></section>
    <section class="half r"><h2 class="pt">Letter of Intent</h2><div class="hbody">
      <h3 class="sub-title">Project Summary</h3>
      <div class="two-col">
        <div><h4>The proposal</h4><p>${h(intro)}</p><p>${h(what)}</p><p>${h(routeSentence(L, g))}</p>
          <h4>What this inquiry asks</h4><ul class="dots">${asks.map(a => `<li>${h(a)}</li>`).join("")}</ul></div>
        <div><h4>Design rationale</h4><ul class="dots">${rationale.map(a => `<li>${h(a)}</li>`).join("") || "<li>No massing in this run.</li>"}</ul>
          <h4>How it was read</h4><p>Every figure here is read from the City's open data and ${h(Z.short)}'s schedule, as the rules stood on ${h(asOf)}. The clauses, with their sources, are listed in the appendices.</p></div>
      </div></div></section>`, { toc: true });

  // contents, with the project at a glance beside it (filled in once the sheets are counted, below)
  const contentsAt = pages.length;
  add(0, "Contents", "", { toc: false });

  // 1 Introduction
  add(1, SECTIONS[1], "", { kind: "divider" });
  const siteData = [
    ["Civic address", address],
    ["Zoning", Z.short + (g && g.basis === "tested" ? ` · in force: ${g.in_force || districtOf(site)}` : "")],
    ["Site area", site.site_area_m2 ? `${m2(site.site_area_m2)} (${ft2(site.site_area_m2)})` : ""],
    ["Frontage × depth", site.frontage_m ? `${num(site.frontage_m, 1)} × ${num(site.depth_m, 1)} m` : ""],
    ["Proposed use", cap(`${buildW}${tenure ? `, ${tenure.toLowerCase()}` : ""}`)],
    ["Homes", homesTotal ? String(homesTotal) : ""],
  ];
  const build = [
    ["Floor area", gfa ? `${m2(gfa)} (${ft2(gfa)})` : ""],
    ["Floor space ratio", fsr != null ? num(fsr, 2) : ""],
    ["Storeys", storeys ? String(storeys) : ""],
    ["Height", height ? `${num(height, 1)} m` : ""],
    ...homes.map(([, w, n]) => [w, String(n)]),
    opt.parking_spaces != null ? ["Parking spaces", String(opt.parking_spaces)] : null,
    opt.bicycle_spaces != null ? ["Bicycle spaces", String(opt.bicycle_spaces)] : null,
  ].filter(Boolean);
  const facts = rows => `<dl class="facts">${rows.map(([k, v]) => `<div><dt>${h(k)}</dt><dd>${v ? h(v) : none()}</dd></div>`).join("")}</dl>`;
  const gRows = ((g && g.rows) || []).filter(r => r.figure);
  const limitCell = r => r.limit == null ? none("not set") : r.limit_kind === "listed" ? `<span class="small">${h(r.limit)}</span>` : `${KIND[r.limit_kind] ? `<span class="muted">${KIND[r.limit_kind]}</span> ` : ""}${h(num(r.limit))}${r.unit ? ` ${h(r.unit)}` : ""}`;
  const propCell = r => r.proposed == null ? none("not set") : `<b>${h(typeof r.proposed === "number" ? num(r.proposed) : String(r.proposed))}${typeof r.proposed === "number" && r.unit ? ` ${h(r.unit)}` : ""}</b>`;
  const cmp = gRows.length ? `<table class="cmp"><colgroup><col style="width:30%"><col style="width:27%"><col style="width:22%"><col></colgroup>
      <thead><tr><th>Figure</th><th>Permitted by ${h(g.district || Z.short)}</th><th>Proposed</th><th>Status</th></tr></thead>
      <tbody>${gRows.map(r => `<tr><th scope="row">${h(r.figure)}${r.clause ? `<span class="cl" title="${h(r.clause)}">${h(clip(clauseHead(r.clause), 96))}</span>` : ""}</th><td>${limitCell(r)}</td><td>${propCell(r)}</td><td>${stCell(r)}</td></tr>`).join("")}</tbody></table>
      ${g.note ? `<p class="note">${h(g.note)}</p>` : ""}`
    : `<p class="note">${h((g && g.note) || "The rules hold no schedule for this zoning, so the build cannot be set against its limits.")}</p>`;
  const routeRows = rts ? Object.values(rts) : [{ label: "Outright", verdict: ans.allowed.outright.verdict, why: "" }, { label: "By rezoning", verdict: ans.allowed.by_rezoning.verdict, why: "" }];
  const RSTAT = { yes: "pass", "yes, with conditions": "conditional", no: "fail", "not yet confirmed": "uncertain", "not assessed": "uncertain", possible: "conditional", "not needed": "na", "none in the schedule": "na", needed: "conditional", approved: "pass" };
  const routesHtml = `<table class="routes"><colgroup><col style="width:30%"><col style="width:22%"><col></colgroup><tbody>${routeRows.map(r => `<tr><th scope="row">${h(r.label)}</th><td><span class="st st-${h(RSTAT[r.verdict] || "na")}">${h(cap(r.verdict || "—"))}</span></td><td class="small">${h(cap(r.why || ""))}</td></tr>`).join("")}</tbody></table>`;
  add(1, "Site Overview · Project Overview", `
    <section class="half l"><h2 class="pt">Site Overview</h2><div class="hbody two-col">
      <div><h3>Site Data</h3>${facts(siteData)}</div>
      <div><h3>Build Summary</h3>${facts(build)}</div></div></section>
    <section class="half r"><h2 class="pt">Project Overview</h2><div class="hbody">
      <h3>Permitted by Zoning, and Proposed</h3>${cmp}
      <h3 class="gap">Approval Route</h3>${routesHtml}</div></section>`);

  // 2 Site context and analysis
  add(2, SECTIONS[2], "", { kind: "divider" });
  const tran = site.in_transit_oriented_area === true ? `Within a transit-oriented area${site.toa_tier ? `, tier ${site.toa_tier}` : ""}` : site.in_transit_oriented_area === false ? "Outside a transit-oriented area" : "";
  const station = ((site.lookup || {}).nearest_station) || null;
  const laneB = (site.context || {}).lane_behind;
  const shape = (((site.parcel || {}).shape) || {}).class;
  const ctxFacts = [
    ["Street", streetName], ["Cross street", cross || (laneB === undefined ? "" : "none: an interior lot")],
    ["Lane behind", laneB === true ? "Yes" : laneB === false ? "No" : ""],
    ["Lot shape", shape ? cap(String(shape).replace(/_/g, " ")) : ""],
    ["Transit", tran + (station && station.station ? `${tran ? "; " : ""}nearest SkyTrain: ${station.station}, ${fmtNum(Math.round(station.distance_m))} m` : "")],
    ["Water and sewer", site.has_water_and_sewer === true ? "Serviced" : site.has_water_and_sewer === false ? "Not serviced" : ""],
  ];
  let planFig = "";
  if (m) {
    try { planFig = paperFit(fs => figPlan(m, ctx, fs), 285, 222, 2.5).replace(/ paint-order="stroke" stroke="#ffffff" stroke-linejoin="round" stroke-width="[\d.]+"/g, ""); } catch (e) { planFig = ""; }
  }
  const sb = env ? env.setbacks_m || {} : {};
  add(2, "Site and Context", `
    <h2 class="pt">Site and Context</h2>
    <section class="side"><p class="lead">${h(intro)}</p>
      ${facts(ctxFacts.filter(([, v]) => v))}
      ${m ? `<p class="note">The plan is drawn to project north. The lot ${h(num(m.lot.frontage_m, 1))} × ${h(num(m.lot.depth_m, 1))} m, ${h(m2(m.lot.area_m2))}; the setback envelope ${h(num(env.width_m, 1))} × ${h(num(env.depth_m, 1))} m (${h(env.yards_m ? yardWords(env) : `front ${sb.front}, rear ${sb.rear}, sides ${sb.side} m`)}). ${ctx && ctx.osm ? `Context in half tone from ${h(ctx.osm.attribution || "OpenStreetMap")}.` : "Context in half tone, schematic."}</p>` : ""}</section>
    <section class="main">${planFig ? `<figure class="dwg"><div class="sv">${planFig}</div><figcaption><b>Site plan in context.</b> The property line dash-dot, the setback line dashed red, the proposed mass in blue and the outright mass dashed over it.</figcaption></figure>` : `<p class="note">No massing in this run, so no site plan is drawn.</p>`}</section>`);
  const trees = Array.isArray(site.existing_trees_on_site) ? site.existing_trees_on_site : [];
  const treeTable = trees.length ? `<table class="list"><thead><tr><th>Tree</th><th>Species</th><th>DBH</th><th>Status</th></tr></thead><tbody>${trees.slice(0, 14).map(t => `<tr><td>${h(t.id || "")}</td><td>${h(t.species || "")}</td><td>${t.dbh_cm != null ? `${h(t.dbh_cm)} cm` : ""}</td><td>${h(String(t.status || "").replace(/_/g, " "))}</td></tr>`).join("")}</tbody></table>${trees.length > 14 ? `<p class="note">and ${trees.length - 14} more in the site record.</p>` : ""}`
    : `<p>No tree on the lot is in the site record.${opt.replacement_trees_proposed != null ? ` ${plural(Number(opt.replacement_trees_proposed), "replacement tree")} proposed.` : ""}</p>`;
  add(2, "Existing Site and Code Site Plan", `
    <h2 class="pt">Existing Site</h2>
    <section class="side">
      <h3>Buildings on the lot</h3><p>${site.keep_existing_buildings === true ? "The existing buildings are kept." : site.keep_existing_buildings === false ? "The existing buildings are not kept." : "Not recorded whether the existing buildings stay."}</p>
      <h3>Existing trees</h3>${treeTable}
      ${site.notes ? `<h3>From the site record</h3><p class="small">${h(String(site.notes).slice(0, 900))}${String(site.notes).length > 900 ? "…" : ""}</p>` : ""}</section>
    <section class="main">${S["site-plan"] ? `<figure class="dwg"><div class="sv at">${sheetAt(S["site-plan"], 813, 640, 0.9)}</div><figcaption><b>Code site plan.</b> The yards dimensioned, the setback envelope, the footprint, the tree barriers where surveyed, and the table a plan checker reads.</figcaption></figure>` : `<p class="note">No code site plan in this run.</p>`}</section>`);

  // 3 Preliminary proposal
  add(3, SECTIONS[3], "", { kind: "divider" });
  let axon = "", section = "";
  if (m) {
    const keep = { program: VIEW3D.program, shadows: VIEW3D.shadows };
    VIEW3D.program = false; VIEW3D.shadows = false;
    try { axon = paperFit(fs => fig3d(m, ctx, 35, 28, fs), 285, 128, 2.4).replace(/ tabindex="0"/, ""); } catch (e) { axon = ""; }
    Object.assign(VIEW3D, keep);
    try { section = paperFit(fs => figSection(m, fs, ctx), 285, 78, 2.4); } catch (e) { section = ""; }
  }
  add(3, "Massing and Design Rationale", `
    <h2 class="pt">Massing</h2>
    <section class="side"><h3>Design rationale</h3><ul class="dots">${rationale.map(a => `<li>${h(a)}</li>`).join("") || "<li>No massing in this run.</li>"}</ul>
      ${m ? `<h3>The masses</h3><p class="small">${(m.masses || []).map(massLine).join("<br>")}</p>` : ""}
      <h3>${h(PAST.short)}</h3>${relax.length ? `<ul class="dots">${relax.map(r => `<li>${h(r.words)}${r.clause ? ` <span class="muted">(${h(clip(clauseHead(r.clause), 80))})</span>` : ""}</li>`).join("")}</ul>` : `<p>Nothing: every figure the schedule sets is met.</p>`}
      ${(m && m.warnings || []).slice(0, 3).map(w => `<p class="note">${h(String(w))}</p>`).join("")}</section>
    <section class="main stack">${axon ? `<figure class="dwg grow"><div class="sv">${axon}</div><figcaption><b>Axonometric.</b> The proposed mass in its context, the outright mass dashed.</figcaption></figure>` : ""}
      ${section ? `<figure class="dwg sec"><div class="sv">${section}</div><figcaption><b>Section A–A.</b> Across the frontage; the outright height and any staff benchmark drawn as lines.</figcaption></figure>` : ""}
      ${!axon && !section ? `<p class="note">No massing in this run.</p>` : ""}</section>`);
  if (lay && (lay.program || []).length) {
    const placed = ((lay.area_schedule || {}).totals || {}).homes || {};
    const units = lay.program.filter(b => b.net_m2_each != null), rest = lay.program.filter(b => b.net_m2_each == null);
    const n1 = v => (v == null ? "" : fmtNum(Math.round(v * 10) / 10));
    const progTable = `<table class="list num-r"><thead><tr><th>Type</th><th>Asked</th><th>Placed</th><th>Net m² each</th><th>Gross m² each</th><th>Area m²</th></tr></thead><tbody>
      ${units.map(b => `<tr><td>${h(b.label)}</td><td>${h(b.count)}</td><td>${h(placed[b.key] ?? 0)}</td><td>${n1(b.net_m2_each)}</td><td>${n1(b.gross_m2_each)}</td><td>${n1(b.area_m2)}</td></tr>`).join("")}
      ${units.length ? `<tr class="total"><td>Homes</td><td>${h(lay.units_total)}</td><td>${h(lay.units_placed)}</td><td></td><td></td><td>${n1(units.reduce((t, b) => t + (Number(b.area_m2) || 0), 0))}</td></tr>` : ""}
      ${rest.map(b => `<tr><td>${h(b.label)}</td><td>${b.count > 1 ? h(b.count) : ""}</td><td></td><td></td><td></td><td>${n1(b.area_m2)}</td></tr>`).join("")}</tbody></table>`;
    const adj = (lay.adjacencies || []).filter(c => c.status !== "info").slice(0, 8);
    add(3, "Homes, Program and Stacking", `
      <section class="half l"><h2 class="pt">Homes and Program</h2><div class="hbody">${progTable}
        <p class="note">Each home at BC Housing's minimum net area and the allowance the option carries, gross with its partitions.${(lay.shortfall || []).length ? ` Not placed by the first plans: ${h(lay.shortfall.map(s => `${s.units ? `${s.units} ` : ""}${String(s.label).toLowerCase()}`).join("; "))}.` : ""}</p>
        ${adj.length ? `<h3 class="gap">How the program sits on the floors</h3><ul class="dots small">${adj.map(c => `<li>${h(cap(String(c.block).replace(/_/g, " ")))}: ${h(c.rule)} ${mark(c.status)}</li>`).join("")}</ul>` : ""}</div></section>
      <section class="half r"><h2 class="pt">Stacking</h2><div class="hbody">${S.stacking ? `<figure class="dwg"><div class="sv at">${sheetAt(S.stacking, 540, 580)}</div><figcaption><b>Stacking.</b> One bar per floor, top first; each segment the share of the plate a block takes.</figcaption></figure>` : `<p class="note">No stacking sheet in this run.</p>`}</div></section>`);
  }
  if (S.elevations) {
    add(3, "Preliminary Elevations", `<h2 class="pt">Preliminary Elevations</h2>
      <section class="full"><figure class="dwg"><div class="sv at">${sheetAt(S.elevations, 1137, 580, 1)}</div><figcaption><b>Preliminary elevations.</b> Storeys at their floor-to-floor heights, one window per home as the rhythm, the outright height dashed. A placeholder for the elevation study, not a design.</figcaption></figure></section>`);
  }
  // relaxations and questions for City staff: the heart of a pre-application inquiry
  const discretion = rts && rts.discretion && (rts.discretion.rules || []).length ? rts.discretion.rules : [];
  const titleOf = Object.fromEntries(res.map(r => [r.rule_id, r.title]));
  const relaxTable = relax.length || discretion.length ? `<table class="list"><colgroup><col style="width:30%"><col style="width:46%"><col></colgroup><thead><tr><th>Figure</th><th>Proposed, against the schedule</th><th>Clause</th></tr></thead><tbody>
      ${relax.map(r => `<tr><td><b>${h(r.figure)}</b> ${stCell(r)}</td><td>${h(r.words.split(": ").slice(1).join(": "))}</td><td class="small">${h(clip(clauseHead(r.clause), 110))}${r.ref ? ` <span class="muted">(${h(r.ref)})</span>` : ""}</td></tr>`).join("")}
      ${discretion.map(id => `<tr><td><b>${h(titleOf[id] || id)}</b></td><td>A discretionary approval, never assumed</td><td class="small">${h(refOf[id] || "")}</td></tr>`).join("")}</tbody></table>
      ${routeKind === "approved" && relax.length ? `<p class="note">Read against ${h(dName)}, the zoning before the rezoning: the limits Council set are not in the rules, so these figures are listed for the record, not asked for.</p>` : ""}`
    : `<p>${h(PAST.none)}</p>`;
  const qItems = [
    ...Q.city.map(u => ({ title: u.title, ref: refOf[u.rule_id] || "", meanwhile: firstSentence(u.finding), who: u.contact || "" })),
    ...Q.site.map(a => ({ title: a.q, ref: "", meanwhile: "Not yet known: the site record leaves it open.", who: "" })),
  ];
  const qBudget = 30;
  const qWeight = q => lines(q.title, 70) + lines(q.meanwhile, 82) + (q.who ? lines(q.who, 82) : 0) + 0.8;
  const qPages = qItems.length ? chunk(qItems, qWeight, qBudget) : [[]];
  const restItems = Q.rest.slice(0, 7);
  let qn = 0;
  qPages.forEach((items, i) => {
    const list = items.length ? `<ol class="qs" start="${qn + 1}">${items.map(q => `<li><p class="q-t">${q.ref ? `<span class="ref">${h(q.ref)}</span> ` : ""}${h(q.title)}</p>
        ${q.meanwhile ? `<p class="q-m"><span class="k">Until it is answered, this package reads</span> ${h(q.meanwhile)}</p>` : ""}${q.who ? `<p class="q-m"><span class="k">Asked of</span> ${h(cap(q.who))}</p>` : ""}</li>`).join("")}</ol>`
      : `<p>No open item in this package waits on City staff.</p>`;
    qn += items.length;
    const said = i === 0 && Q.said.length ? `<h3 class="gap">Already said by City staff</h3><ul class="dots small">${Q.said.map(s => `<li>${h(String(s.line || ""))}</li>`).join("")}</ul>` : "";
    add(3, i === 0 ? (routeKind === "relax" ? "Relaxations and Questions for City Staff" : "Questions for City Staff") : "Questions for City Staff (continued)", i === 0 ? `
      <section class="half l"><h2 class="pt">${h(PAST.head)}</h2><div class="hbody">${relaxTable}
        ${restItems.length ? `<h3 class="gap">Other open items, and who resolves them</h3><table class="list"><colgroup><col style="width:40%"><col></colgroup><tbody>${restItems.map(u => `<tr><td><b>${h(u.title)}</b> ${mark(u.status)}</td><td class="small">${h(cap(u.hire ? u.hire : String(u.action || "").replace(/^[A-Z][a-z]+( or [a-z]+)?:\s*/, "")))}</td></tr>`).join("")}</tbody></table>${Q.rest.length > restItems.length ? `<p class="note">and ${Q.rest.length - restItems.length} more in the memo.</p>` : ""}` : ""}</div></section>
      <section class="half r"><h2 class="pt">Questions for City Staff</h2><div class="hbody">${list}${said}</div></section>`
      : `<section class="half l"><h2 class="pt">Questions for City Staff</h2><div class="hbody">${list}</div></section>`, { toc: i === 0 });
  });

  // 4 Appendices
  add(4, SECTIONS[4], "", { kind: "divider" });
  if (lay && (lay.floors || []).length) {
    const groups = floorGroups(lay);
    const street = streetName;
    const P = plansLayout(groups.map(gr => plateTurn(gr.B, bearing)), groups.length), per = P.c * P.r;
    const scaleWords = P.d ? `Scale 1:${fmtNum(P.d)} on an 11 × 17 sheet · project north up` : "Not to a standard scale · project north up";
    const keyOf = gs => { const seen = new Set(); for (const gr of gs) for (const z of gr.first.zones || []) seen.add(BLOCK_TONE[z.block] ? z.block : z.unit || z.block); return ZONE_KEY.filter(([k]) => seen.has(k)); };
    for (let i = 0; i < groups.length; i += per) {
      const some = groups.slice(i, i + per);
      const key = keyOf(some);
      const one = gr => {
        const counts = UNITS.map(([k, w]) => [(gr.first.zones || []).filter(z => z.unit === k || (z.unit == null && z.block === k)).length, w.toLowerCase()]).filter(([c]) => c).map(([c, w]) => `${c} ${w}`).join(", ");
        return `<div class="pl"><h3 class="fl-h">${gr.building ? `${h(gr.building)} · ` : ""}${h(gr.name)}<span class="muted">${counts ? ` · ${h(counts)}` : ""}${gr.n > 1 ? ` · each of ${gr.n} floors` : ""}</span></h3>
          ${floorSvg(gr.B, gr.first, P.cw, P.s, { bearing, street })}</div>`;
      };
      add(4, i === 0 ? "Floor Plans" : "Floor Plans (continued)", `<h2 class="pt">Floor Plans</h2><p class="scale-note">${h(scaleWords)}</p>
        <div class="plans" style="grid-template-columns: repeat(${P.c}, 1fr)">${some.map(one).join("")}</div>
        <div class="key">${key.map(([k, w]) => `<span><i style="background:${BLOCK_TONE[k] || "#fff"}"></i>${h(w)}</span>`).join("")}<span><i class="acc"></i>accessible home</span><span class="muted">First plans from the rules, at the program's areas; not a design.</span></div>`, { toc: i === 0 });
    }
  }
  const sch = lay && lay.area_schedule;
  if (sch && (sch.floors || []).length) {
    const used = (sch.groups || []).map(x => x.key).filter(k => (sch.totals.m2 || {})[k]);
    const AREA_SHORT = { homes: "Homes", circulation: "Circulation", core: "Cores", program: "Program", amenity: "Amenity", services: "Services", non_residential: "Non-res.", spare: "Spare" };
    const n0 = x => fmtNum(Math.round(Number(x) || 0));
    const pct = x => (x == null ? "" : `${Math.round(x * 100)}%`);
    const abbr = { four_bed: "4B", three_bed_plus: "3B", two_bed: "2B", one_bed: "1B", studio: "ST" };
    const byType = r => Object.entries(r.homes || {}).map(([k, c]) => `${c} ${abbr[k] || k}`).join(", ");
    const row = (r, tot) => `<tr${tot ? ' class="total"' : ""}><td>${h(r.name)}</td><td>${h(r.homes_total)}</td><td class="l">${h(byType(r))}</td>${used.map(k => `<td>${n0((r.m2 || {})[k])}</td>`).join("")}<td>${n0(r.gross_m2)}</td><td>${pct(r.efficiency)}</td></tr>`;
    const floorsPer = chunk(sch.floors, () => 1, 26);
    floorsPer.forEach((fls, i) => {
      add(4, i === 0 ? "Area Schedule" : "Area Schedule (continued)", `<h2 class="pt">Area Schedule</h2>
        <section class="full"><table class="list num-r areas"><thead><tr><th>Floor</th><th>Homes</th><th class="l">By type</th>${used.map(k => `<th>${h(AREA_SHORT[k] || k)} m²</th>`).join("")}<th>Gross m²</th><th>Net to gross</th></tr></thead>
          <tbody>${fls.map(r => row(r, false)).join("")}${i === floorsPer.length - 1 ? row({ name: "Total", homes_total: sch.totals.homes_total, homes: sch.totals.homes, m2: sch.totals.m2, gross_m2: sch.totals.gross_m2, efficiency: sch.totals.efficiency }, true) : ""}</tbody></table>
          ${i === floorsPer.length - 1 ? `<p class="note">${h(sch.note || "")} ${sch.totals.homes_total} homes in ${n0(sch.totals.gross_m2)} m² gross, ${pct(sch.totals.efficiency)} of it homes. The same table is area-schedule.csv beside the run.</p>` : ""}</section>`, { toc: i === 0 });
    });
  }
  // the zoning and code clauses that apply, in reference order (the funders' layer and the money's are the memo's)
  const applied = res.filter(r => takesRef(r) && r.status !== "not_applicable" && !["E", "F"].includes(r.layer));
  const clauseRows = applied.map(r => ({ r, s: splitValues(r, L) }));
  const cw = ({ r, s }) => Math.max(lines(r.title, 34), s.info !== undefined ? lines(s.info, 120) : Math.max(lines(s.proposed, 34), lines(s.permitted, 34), lines(s.ask, 62))) + 0.7;
  const clausePages = chunk(clauseRows, cw, 40);
  const srcNo = new Map(), sources = [];
  for (const r of applied) {
    const s = r.source || {};
    if (!s.title && !s.url) continue;
    const k = `${s.title || ""}|${s.url || ""}`;
    if (!srcNo.has(k)) { srcNo.set(k, sources.length + 1); sources.push({ ...s, cites: [] }); }
    sources[srcNo.get(k) - 1].cites.push(refOf[r.rule_id] || r.rule_id);
  }
  clausePages.forEach((rows, i) => {
    add(4, i === 0 ? "Zoning and Code Clauses" : "Zoning and Code Clauses (continued)", `<h2 class="pt">Zoning and Code Clauses</h2>
      <section class="full">${i === 0 ? `<p class="note top">${applied.length} clauses apply to this proposal. Proposed is what it puts forward; permitted or required is the clause's own limit; the ask is what stands between them. Each source is numbered on the last sheet.</p>` : ""}
      <table class="list clauses"><colgroup><col style="width:4.5%"><col style="width:21%"><col style="width:9%"><col style="width:18%"><col style="width:18%"><col><col style="width:5%"></colgroup>
        <thead><tr><th>Ref</th><th>Clause</th><th>Status</th><th>Proposed</th><th>Permitted or required</th><th>The ask</th><th>Source</th></tr></thead>
        <tbody>${rows.map(({ r, s }) => { const k = srcNo.get(`${(r.source || {}).title || ""}|${(r.source || {}).url || ""}`); return `<tr><td class="ref">${h(refOf[r.rule_id] || "")}</td><td><b>${h(r.title)}</b>${(r.source || {}).section ? `<span class="cl">${h(r.source.section)}</span>` : ""}</td><td>${mark(r.status)}</td>${s.info !== undefined ? `<td colspan="3">${h(s.info || "no figures")}</td>` : `<td>${h(s.proposed || "—")}</td><td>${h(s.permitted || "—")}</td><td>${s.ask ? h(s.ask) : '<span class="muted">—</span>'}</td>`}<td class="ref">${k ? `S${k}` : ""}</td></tr>`; }).join("")}</tbody></table></section>`, { toc: i === 0 });
  });
  // sources and the colophon
  // the sources fill halves of sheets, left then right; the colophon takes the next free half
  const srcLine = s => `${s.title || s.url || ""}${s.section ? `, ${s.section}` : ""} · for ${s.cites.join(", ")}`;
  const halves = sources.length ? chunk(sources, s => lines(srcLine(s), 128) + (s.url ? 1 : 0) + 0.7, 52) : [];
  let srcN = 0;
  const blocks = halves.map((list, i) => {
    const start = srcN; srcN += list.length;
    return side => `<section class="half ${side}"><h2 class="pt">${i === 0 ? "Sources" : "Sources, continued"}</h2><div class="hbody"><ol class="sources">${list.map((s, j) => `<li><span class="ref">S${start + j + 1}</span><span>${h(s.title || s.url)}${s.section ? `<span class="muted">, ${h(s.section)}</span>` : ""}<span class="muted"> · for ${h(s.cites.join(", "))}</span>${s.url ? `<br><span class="url">${h(s.url)}</span>` : ""}</span></li>`).join("")}</ol></div></section>`;
  });
  blocks.push(side => `<section class="half ${side}"><h2 class="pt">About this Package</h2><div class="hbody">
        <dl class="facts">
          <div><dt>Revision</dt><dd>${h(revA)}${draft ? (/^draft/i.test(revA) ? ", not issued" : " (a draft, not issued)") : ""}</dd></div>
          <div><dt>Rules as of</dt><dd>${h(asOf)}</dd></div>
          <div><dt>Printed</dt><dd>${h(printed)}</dd></div>
          <div><dt>Fingerprint</dt><dd class="mono">${h(((L.run || {}).stamp || {}).stamp || "")}</dd></div>
          <div><dt>Option</dt><dd>${h(opt.name || opt.id || "")}</dd></div></dl>
        <p class="disclaimer">Prepared with First Read, a feasibility screen. It is not legal or planning advice, and it is not affiliated with, reviewed by or a position of ${h(city)}. Every figure is read from public data and the rules as they stood on ${h(asOf)}; the City's own review decides.</p>
        <p class="note">The memo this package is laid out from carries every rule the engine ran, with its numbers and source, and how to reproduce it: the same inputs under the same rules give the same fingerprint.</p></div></section>`);
  for (let i = 0; i < blocks.length; i += 2) {
    add(4, i === 0 ? (halves.length ? "Sources, and About this Package" : "About this Package") : "Sources (continued)", blocks.slice(i, i + 2).map((b, j) => b(j ? "r" : "l")).join(""), { toc: i === 0 });
  }

  /* ---------------------------------------------------------------- contents and the sheets' frames */
  const no = i => i + 1;
  const tocRows = [];
  pages.forEach((p, i) => {
    if (p.kind === "divider") tocRows.push(`<li class="toc-sec"><span>${p.sec}. ${h(p.title)}</span><b>${no(i)}</b></li>`);
    else if (p.toc && p.kind === "page") tocRows.push(`<li class="${p.sec ? "toc-p" : "toc-top"}"><span>${h(p.title)}</span><b>${no(i)}</b></li>`);
  });
  const glance = [
    [homesTotal ? String(homesTotal) : "—", homesTotal === 1 ? "home" : "homes"],
    [storeys ? String(storeys) : "—", Number(storeys) === 1 ? "storey" : "storeys"],
    [height ? `${num(height, 1)} m` : "—", "high"],
    [gfa ? fmtNum(Math.round(gfa)) : "—", "m² floor area"],
    [fsr != null ? num(fsr, 2) : "—", "floor space ratio"],
    [site.site_area_m2 ? fmtNum(Math.round(site.site_area_m2)) : "—", "m² site"],
  ];
  pages[contentsAt].body = `
    <section class="half l"><h2 class="pt">At a Glance</h2><div class="hbody">
      <div class="glance">${glance.map(([v, k]) => `<div><p class="gv">${h(v)}</p><p class="gk">${h(k)}</p></div>`).join("")}</div>
      <div class="rule-block"><p class="tm-k">${h(Z.short)} · the approval route</p>${routesHtml}</div>
      <p class="note">${h(plural(qItems.length, "question"))} for City staff; ${h(plural(relax.length, "figure"))} ${h(PAST.glance)}.</p></div></section>
    <section class="half r"><h2 class="pt">Contents</h2><div class="hbody"><ol class="toc">${tocRows.join("")}</ol>
      <p class="disclaimer small">Prepared with First Read, a feasibility screen; not legal or planning advice, and not affiliated with or reviewed by ${h(city)}.</p></div></section>`;

  const total = pages.length;
  const sheet = (p, i) => {
    if (p.kind === "cover") return `<div class="pg cover">${p.body}</div>`;
    if (p.kind === "divider") {
      const inSec = pages.filter(x => x.sec === p.sec && x.kind === "page" && x.toc).map(x => x.title);
      return `<div class="pg divider"><div class="dv-field"></div><div class="dv-title"><p class="dv-name">${p.sec}. ${h(p.title)}</p>${inSec.length ? `<ul class="dv-list">${inSec.map(t => `<li>${h(t)}</li>`).join("")}</ul>` : ""}</div>
        <p class="rf r"><b>${h(project)}</b> ${PREAPP_TITLE} <span class="pn">${no(i)}</span></p></div>`;
    }
    const secWords = p.sec ? `Section ${p.sec}: ${SECTIONS[p.sec]}` : p.title.split(" · ")[0];
    return `<div class="pg">
      <p class="rh l">${h(secWords)}</p><p class="rh r">${h(project)} · ${h(revA)} · rules as of ${h(asOf)}</p>
      ${p.body}
      <p class="rf l">${who ? `Prepared by <b>${h(who)}</b> · ` : ""}First Read</p>
      <p class="rf r"><b>${h(project)}</b> ${PREAPP_TITLE} <span class="pn">${no(i)} of ${total}</span></p></div>`;
  };

  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>${h(`${project} · ${PREAPP_TITLE} · ${revA}`)}</title>
    <link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
    <link href="https://fonts.googleapis.com/css2?family=IBM+Plex+Sans:wght@300;400;500;600&family=IBM+Plex+Mono:wght@400;600&display=swap" rel="stylesheet">
    <style>${CSS}</style></head><body>${pages.map(sheet).join("\n")}</body></html>`;
}

/* The sheets: 17 x 11 in, landscape, no printer margin; each `.pg` is one sheet and lays itself out. */
const CSS = `
  @page { size: 17in 11in; margin: 0; }
  * { box-sizing: border-box; }
  html { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  body { margin: 0; font: 400 8.6pt/1.45 "IBM Plex Sans", "Helvetica Neue", Arial, sans-serif; color: #1f2933; font-variant-numeric: tabular-nums; }
  @media screen { body { background: #d9dde2; padding: 0.2in 0; } .pg { margin: 0 auto 0.3in; box-shadow: 0 1px 6px rgba(20, 24, 29, .25); } }
  .pg { position: relative; width: 17in; height: 11in; overflow: hidden; background: #ffffff; break-after: page; page-break-after: always; }
  .pg:last-child { break-after: auto; page-break-after: auto; }
  p { margin: 0 0 6pt; }
  .muted { color: #5f6672; }
  .small { font-size: 7.6pt; line-height: 1.42; }
  .mono { font-family: "IBM Plex Mono", Consolas, monospace; }
  .note { font-size: 7.4pt; color: #3d4752; line-height: 1.42; }
  .note.top { margin-bottom: 8pt; }
  .lead { font-size: 10pt; line-height: 1.5; margin-bottom: 12pt; }
  .disclaimer { font-weight: 500; color: #1f2933; margin-top: 14pt; }

  /* the running head and foot: the section over a rule on the left, the project and revision on the right */
  .rh { position: absolute; top: 0.42in; width: 7.5in; margin: 0; padding-bottom: 5pt; border-bottom: 0.6pt solid #1f2933;
        font: 500 6.6pt/1 "IBM Plex Sans", Arial, sans-serif; letter-spacing: .09em; text-transform: uppercase; }
  .rh.l { left: 0.6in; } .rh.r { right: 0.6in; text-align: right; color: #5f6672; border-bottom-color: #9aa3ad; }
  .rf { position: absolute; bottom: 0.36in; margin: 0; font-size: 6.8pt; color: #5f6672; }
  .rf.l { left: 0.6in; } .rf.r { right: 0.6in; text-align: right; }
  .rf b { color: #1f2933; font-weight: 600; margin-right: 3pt; }
  .rf .pn { color: #1f2933; margin-left: 8pt; }

  /* titles: light and large, as a presentation set's */
  .pt { margin: 0; font: 300 26pt/1.1 "IBM Plex Sans", "Helvetica Neue", Arial, sans-serif; letter-spacing: -0.012em; color: #14181d; }
  .pg > .pt { position: absolute; left: 0.6in; top: 0.86in; }
  h3 { font-size: 9.6pt; font-weight: 600; margin: 0 0 7pt; color: #14181d; }
  h3.gap { margin-top: 16pt; }
  h4 { font-size: 8.6pt; font-weight: 600; margin: 10pt 0 4pt; }
  h4:first-child { margin-top: 0; }
  .sub-title { font: 300 17pt/1.2 "IBM Plex Sans", Arial, sans-serif; margin: 0 0 12pt; }

  /* the frames a sheet is laid out in: two halves, or a text column beside a drawing, or the whole width */
  .half { position: absolute; top: 0.86in; bottom: 0.82in; width: 7.5in; display: flex; flex-direction: column; }
  .half.l { left: 0.6in; } .half.r { right: 0.6in; }
  .half .hbody { position: relative; flex: 1 1 auto; min-height: 0; margin-top: 0.42in; overflow: hidden; display: flex; flex-direction: column; }
  .half .hbody.two-col { display: grid; }
  .side { position: absolute; left: 0.6in; top: 1.72in; bottom: 0.82in; width: 4.1in; overflow: hidden; }
  .main { position: absolute; left: 5.1in; right: 0.6in; top: 0.9in; bottom: 0.82in; display: flex; flex-direction: column; }
  .main.stack { gap: 0.18in; }
  .full { position: absolute; left: 0.6in; right: 0.6in; top: 1.72in; bottom: 0.82in; display: flex; flex-direction: column; overflow: hidden; }
  .two-col { display: grid; grid-template-columns: 1fr 1fr; column-gap: 0.4in; align-content: start; }

  /* a drawing fitted to the room it is given, its caption under it */
  .dwg { margin: 0; flex: 1 1 auto; min-height: 0; display: flex; flex-direction: column; }
  .dwg.sec { flex: 0 0 34%; } .dwg.grow { flex: 1 1 66%; }
  .dwg .sv { position: relative; flex: 1 1 auto; min-height: 0; }
  .dwg .sv > svg { position: absolute; inset: 0; width: 100%; height: 100%; }
  .dwg figcaption { flex: 0 0 auto; font-size: 7.2pt; color: #3d4752; padding-top: 4pt; margin-top: 4pt; border-top: 0.4pt solid #d5dae0; }
  .dwg figcaption b { color: #1f2933; }
  .fl-h { font-size: 9pt; margin: 0 0 4pt; }
  .fl-h .muted { font-weight: 400; }
  .plans { position: absolute; left: 0.6in; right: 0.6in; top: 1.72in; bottom: 0.85in; display: grid; column-gap: 25pt; row-gap: 14pt; align-content: start; }
  .pl svg { display: block; }
  .scale-note { position: absolute; right: 0.6in; top: 1.2in; margin: 0; font-size: 7.4pt; color: #5f6672; }
  /* an engine sheet at its printed size (sheetAt), centred in its room */
  .dwg .sv.at { display: flex; align-items: center; justify-content: center; }
  .dwg .sv.at > svg { position: static; }
  .key { position: absolute; left: 0.6in; right: 0.6in; bottom: 0.62in; display: flex; flex-wrap: wrap; gap: 3pt 12pt; font-size: 6.8pt; color: #3d4752; }
  .key i { display: inline-block; width: 9pt; height: 6pt; margin-right: 3pt; vertical-align: -0.5pt; border: 0.4pt solid #5f6672; }
  .key i.acc { width: 5pt; height: 5pt; border-radius: 50%; background: #245f9c; border: 0; }

  /* facts: a label over its value, as a data sheet */
  .facts { margin: 0; }
  .facts > div { margin: 0 0 7pt; break-inside: avoid; }
  .facts dt { font-size: 7.2pt; color: #5f6672; }
  .facts dd { margin: 0; font-size: 9pt; }

  /* tables: ruled rows on white */
  table { width: 100%; border-collapse: collapse; table-layout: fixed; font-size: 8pt; line-height: 1.38; margin: 0 0 6pt; }
  th, td { text-align: left; vertical-align: top; padding: 4pt 6pt 4pt 0; border-bottom: 0.4pt solid #d5dae0; overflow-wrap: anywhere; }
  thead th { font-size: 6.4pt; font-weight: 600; letter-spacing: .08em; text-transform: uppercase; color: #5f6672; border-bottom: 0.9pt solid #1f2933; padding-top: 0; }
  tbody th { font-weight: 600; }
  .cmp td, .cmp tbody th { font-size: 8.8pt; padding-top: 5pt; padding-bottom: 5pt; }
  .cl { display: block; font-size: 6.8pt; font-weight: 400; color: #5f6672; margin-top: 1pt; }
  .routes th { font-weight: 500; }
  .num-r td, .num-r th { text-align: right; }
  .num-r td:first-child, .num-r th:first-child, .num-r .l { text-align: left; }
  tr.total td { font-weight: 600; border-top: 0.9pt solid #1f2933; }
  .areas td, .areas th { font-size: 8.4pt; }
  .areas td.l, .areas th.l { padding-left: 14pt; }
  .clauses td, .clauses th { font-size: 7.4pt; }
  .ref { font-family: "IBM Plex Mono", Consolas, monospace; font-weight: 600; font-size: 7pt; color: #1f2933; }

  /* lists */
  ul.dots { margin: 0 0 6pt; padding-left: 11pt; }
  ul.dots li { margin: 0 0 4pt; }
  .plain-list { list-style: none; margin: 0; padding: 0; }
  .plain-list li { margin: 0 0 4pt; }
  ol.qs { margin: 0; padding-left: 16pt; }
  ol.qs li { margin: 0 0 10pt; padding-left: 2pt; break-inside: avoid; }
  ol.qs li::marker { font-weight: 600; }
  .q-t { font-weight: 600; font-size: 9pt; margin: 0 0 2pt; }
  .q-m { font-size: 7.8pt; color: #3d4752; margin: 0 0 1.5pt; }
  .q-m .k, .tm-k { font-size: 6.4pt; font-weight: 600; letter-spacing: .08em; text-transform: uppercase; color: #5f6672; }
  .q-m .k { margin-right: 3pt; }
  .sources { list-style: none; margin: 0; padding: 0; font-size: 7.6pt; }
  .sources li { display: grid; grid-template-columns: 22pt 1fr; padding: 3.5pt 0; border-bottom: 0.4pt solid #d5dae0; }
  .url { font-family: "IBM Plex Mono", Consolas, monospace; font-size: 6.6pt; color: #1f4f8a; overflow-wrap: anywhere; }

  /* the project team */
  .team { display: grid; grid-template-columns: 1fr 1fr; gap: 14pt 0.4in; }
  .team.three { grid-template-columns: 1fr 1fr 1fr; margin-top: 6pt; }
  .tm-k { margin: 0 0 5pt; }
  .tm-v { font-size: 10pt; font-weight: 500; margin: 0 0 3pt; }
  .tm-s { font-size: 7.8pt; color: #3d4752; margin: 0 0 2pt; }
  .rule-block { margin-top: 18pt; padding-top: 10pt; border-top: 0.6pt solid #9aa3ad; }

  /* at a glance, and the contents */
  .glance { display: grid; grid-template-columns: repeat(3, 1fr); gap: 16pt 0.3in; margin-bottom: 6pt; }
  .gv { font: 300 30pt/1 "IBM Plex Sans", Arial, sans-serif; margin: 0 0 3pt; letter-spacing: -0.01em; }
  .gk { font-size: 7.2pt; letter-spacing: .06em; text-transform: uppercase; color: #5f6672; margin: 0; }
  ol.toc { list-style: none; margin: 0; padding: 0; width: 5.6in; }
  ol.toc li { display: flex; justify-content: space-between; gap: 12pt; font-size: 8.2pt; padding: 1.5pt 0; }
  ol.toc li b { font-weight: 400; }
  ol.toc .toc-sec { font-weight: 600; text-transform: uppercase; letter-spacing: .04em; margin-top: 9pt; padding-top: 4pt; }
  ol.toc .toc-sec b { font-weight: 600; font-size: 9pt; }
  ol.toc .toc-p { padding-left: 12pt; color: #3d4752; }
  ol.toc .toc-top { color: #3d4752; }

  /* the cover and the dividers: the deep signal field, white type on it (5.0:1) */
  .cover .cv-art { position: absolute; left: 0; top: 0; bottom: 0; width: 9.4in; padding: 0.9in 0.6in 0.75in; display: flex; flex-direction: column; }
  .cover .cv-art .sv { position: relative; flex: 1 1 auto; }
  .cover .cv-art .sv > svg { position: absolute; inset: 0; width: 100%; height: 100%; }
  .cover .cv-cap { font-size: 7pt; color: #5f6672; margin: 8pt 0 0; }
  .cv-field { position: absolute; top: 0; bottom: 0; right: 0; left: 9.4in; background: #2a6fb8; color: #ffffff; padding: 1.25in 0.85in 0.8in 0.6in; text-align: right; }
  .cv-field.full { left: 0; }
  .cv-top { position: absolute; top: 1.25in; right: 0.85in; left: 0.6in; }
  .cv-name { font: 300 46pt/1.05 "IBM Plex Sans", Arial, sans-serif; margin: 0 0 10pt; letter-spacing: -0.015em; }
  .cv-addr { font-size: 12.5pt; font-weight: 500; margin: 0; }
  .cv-mid { position: absolute; top: 5.1in; right: 0.85in; left: 0.6in; }
  .cv-rule { display: block; width: 3.4in; margin: 0 0 20pt auto; border-top: 0.9pt solid rgba(255, 255, 255, .9); }
  .cv-kind { font-size: 20pt; font-weight: 400; margin: 0 0 12pt; }
  .cv-date { font-size: 10.5pt; margin: 0 0 6pt; }
  .cv-meta { font-size: 8pt; margin: 0; color: rgba(255, 255, 255, .88); }
  .cv-foot { position: absolute; bottom: 0.8in; right: 0.85in; left: 0.6in; }
  .cv-k { font-size: 6.8pt; letter-spacing: .1em; text-transform: uppercase; margin: 0 0 3pt; color: rgba(255, 255, 255, .88); }
  .cv-who { font-size: 15pt; font-weight: 600; margin: 0 0 2pt; }
  .cv-sub { font-size: 8pt; margin: 0; color: rgba(255, 255, 255, .88); }
  .divider .dv-field { position: absolute; left: 0; top: 0; bottom: 0; width: 8.5in; background: #2a6fb8; }
  .divider .dv-title { position: absolute; left: 9.1in; right: 0.6in; top: 4.1in; text-align: right; }
  .dv-name { font: 300 34pt/1.1 "IBM Plex Sans", Arial, sans-serif; margin: 0 0 14pt; color: #14181d; }
  .dv-list { list-style: none; margin: 0; padding: 0; font-size: 8.4pt; color: #5f6672; }
  .dv-list li { margin: 0 0 2pt; }

  /* a status: its mark and its word, readable in grey on paper */
  .st { display: inline-flex; align-items: center; gap: 3pt; font-weight: 600; font-size: 7.4pt; white-space: nowrap; }
  .st::before { content: "–"; display: inline-flex; align-items: center; justify-content: center; width: 9pt; height: 9pt; border-radius: 50%; font-size: 6.4pt; font-weight: 700; color: #fff; background: #8a93a0; }
  .st-pass { color: #246a3d; } .st-pass::before { content: "✓"; background: #2f7d4a; }
  .st-conditional { color: #7a5a00; } .st-conditional::before { content: "!"; background: #d9a520; color: #1f2933; }
  .st-uncertain { color: #8f5a0e; } .st-uncertain::before { content: "?"; background: #fff; color: #8f5a0e; border: 0.8pt dashed #c77d14; }
  .st-fail { color: #a81a1a; } .st-fail::before { content: "✗"; background: #c81e1e; }
  .st-info { color: #245f9c; } .st-info::before { content: "i"; background: #2a6fb8; }
  .st-na { color: #5f6672; }`;
