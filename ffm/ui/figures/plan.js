/* FIG 01 in plan: the lot, the envelope, the footprints and the context. The boundary editor's handles and toolbar
   are drawn here too, so the plan renders in one pass; the editor's interaction is editors/boundary.js. */

import { fmtNum, h } from "../core/util.js";
import { bnd, state } from "../core/state.js";
import { BLOCK_TONE, crossingsAtX, drawnSidewalks, FIG, HALF, halo, massParts, northArrow, NS, polyEl, programLayouts, projectTurn, scaleBar, sectionCut, SIDEWALK_FILL, sunShadows, SVG_OPEN, upright } from "./common.js";
import { VIEW3D } from "./fig3d.js";
import { homeInk, homeWash, layoutHomes, PROGRAM_WASH } from "./homes.js";

/* The plan frames the lot and about this much around it (20 Nov 2026: it framed the whole 240 m of context, so the lot
   was 150 px of a 440 px drawing and the context as loud as the subject). */
const MARGIN = 25;
const r1 = v => (Math.round(v * 10) / 10).toFixed(1);
const f2 = v => v.toFixed(2);
const SKIP_NAMES = /^(footway|cycleway|path|steps|pedestrian|track|bridleway)$/;
let clipSeq = 0;

/* The sidewalks the context recorded (common.js `sidewalkBands`) are drawn in every plan; `opts` are the
   pre-application package's site plan's (FIG 01 passes none):
   - aspect: the box's width over its height; the frame grows to it, so the drawing fills its box and its north arrow
     and scale bar stand in the box's corners, and the context is clipped at the frame (it ran past it on the white
     page, a second tone: Kai, "why are there two tones?");
   - paper: the ground white round the lot, one tone with the lot's own paper;
   - sidewalks: where the context predates the sidewalks' record, the assumed ones drawn (the package's key says so). */
export function figPlan(m, ctx, fsIn = null, opts = {}) {
  const W = m.lot.frontage_m, D = m.lot.depth_m;
  // a polygon lot is dimensioned on its own extent; the boundary editor's ring stands in for the lot while open
  const lotRing = bnd.open && bnd.ring ? bnd.ring : m.lot.polygon;
  const polyLot = !!(m.lot.bbox || bnd.open);
  const bb = polyLot ? ringBox(lotRing) : [0, 0, W, D];
  const [bx0, by0, bx1, by1] = bb;
  const bW = bx1 - bx0, bD = by1 - by0;
  const fs = fsIn || Math.max(2.2, (Math.max(bW, bD) + 2 * MARGIN) / 38);
  const masses = Object.fromEntries(m.masses.map(x => [x.name, x]));
  const turn = projectTurn(ctx.osm && ctx.osm.bearing);   // project north: the quarter turn nearest true north
  // with the boundary editor open the plan zooms to the lot, so the handles are a hand's width apart
  const margin = bnd.open ? Math.max(5, fs * 2.8) : MARGIN;
  // the drawing's own coordinates: x along the frontage, y down the page with the street at the bottom (the boundary
  // editor reads a pointer back through data-x0 and data-y1); north up turns the whole drawing about the lot's middle
  const x0 = bx0 - MARGIN, y1 = by1 + MARGIN;
  const X = x => x - x0, Y = y => y1 - y;
  const P = pts => pts.map(([x, y]) => [X(x), Y(y)]);
  const cx = X((bx0 + bx1) / 2), cy = Y((by0 + by1) / 2), t = turn * Math.PI / 180, ct = Math.cos(t), st = Math.sin(t);
  const rot = ([x, y]) => [cx + (x - cx) * ct - (y - cy) * st, cy + (x - cx) * st + (y - cy) * ct];
  // the section line's ends: past the lot and past the frontage's dimension text in front, past the lot behind
  const xc = sectionCut(m), cr = crossingsAtX(lotRing, xc);
  // an end that the turn puts on the page's right or bottom goes past the dimension chains there (the front is down
  // the drawing before the turn: rotated, (−sin, cos) of the turn is where it faces on the page)
  const past = fs * (1.4 + CHAIN_GAP + 1.8), fd = [-Math.sin(turn * Math.PI / 180), Math.cos(turn * Math.PI / 180)];
  const outFront = fd[0] > 0.5 || fd[1] > 0.5, outRear = fd[0] < -0.5 || fd[1] < -0.5;
  const ya = Math.min(cr.length ? cr[0] : by0, by0) - (outFront ? past : fs * 2.2), yb = Math.max(cr.length ? cr[cr.length - 1] : by1, by1) + (outRear ? past : fs * 2.2);
  // the frame: the turned lot and the margin round it, and room for the dimension strings and the section marks
  // (a lot much smaller than its extent, 1010 Expo Blvd, has its strings well outside it); a schematic context (no
  // bearing, so no turn) stops at its own edges, keeping room for the dimension strings
  const turned = P(lotRing).map(rot);
  const marks = P(bnd.open ? [] : [[xc, ya - fs], [xc, yb + fs]]).map(rot);
  const tX = turned.map(p => p[0]), tY = turned.map(p => p[1]);
  const lotR = Math.max(...tX), lotB = Math.max(...tY);
  // the dimension chains stand below and right of the lot as it is on the page (8 Dec 2026, Kai: "always pull dimension
  // lines to right and bottom"), so the frame keeps room for them there, and for the north arrow in the corner they leave
  const roomR = lotR + fs * 6.5, roomB = lotB + fs * 6.5;
  let fx0 = Math.min(Math.min(...tX) - margin, ...marks.map(p => p[0] - fs * 1.5)), fx1 = Math.max(lotR + margin, roomR, ...marks.map(p => p[0] + fs * 1.5));
  let fy0 = Math.min(Math.min(...tY) - margin, ...marks.map(p => p[1] - fs * 1.5)), fy1 = Math.max(lotB + margin, roomB, ...marks.map(p => p[1] + fs * 1.5));
  if (!ctx.osm && !bnd.open) {
    fx0 = Math.min(Math.max(fx0, X(ctx.xmin) - 1), Math.min(...tX) - fs * 1.5); fx1 = Math.max(Math.min(fx1, X(ctx.xmax) + 1), roomR);
    fy0 = Math.min(Math.max(fy0, Y(ctx.ymax) - 1), Math.min(...tY) - fs * 1.5); fy1 = Math.max(Math.min(fy1, Y(ctx.ymin) + 1), roomB);
  }
  // the frame grown to its box's proportions, about its middle, where the context runs past it
  if (opts.aspect > 0 && ctx.osm && !bnd.open) {
    const w0 = fx1 - fx0, h0 = fy1 - fy0;
    if (w0 / h0 < opts.aspect) { const add = (h0 * opts.aspect - w0) / 2; fx0 -= add; fx1 += add; }
    else { const add = (w0 / opts.aspect - h0) / 2; fy0 -= add; fy1 += add; }
  }
  const FW = fx1 - fx0, FH = fy1 - fy0;
  const toPage = p => { const [u, v] = rot(p); return [u - fx0, v - fy0]; };
  const clipId = opts.aspect > 0 ? `plan-clip-${++clipSeq}` : "";
  const walks = drawnSidewalks(ctx, m, !!opts.sidewalks);
  const walkWords = { mapped: ", sidewalks as mapped", recorded: ", sidewalks where the City records one, placed at the property line", "mapped or recorded": ", sidewalks as mapped or as the City records them", assumed: ", sidewalks assumed at the property line" }[walks.kind] || "";
  const head = `<svg ${SVG_OPEN} viewBox="0 0 ${f2(FW)} ${f2(FH)}" data-x0="${x0.toFixed(3)}" data-y1="${y1.toFixed(3)}" aria-label="Plan${turn ? ", north up" : ", the street at the bottom"}: the lot and about ${MARGIN} m round it, its streets${walkWords}, buildings and trees in half tone, the yards and the setback envelope, the massing footprint${(m.masses || []).length > 1 ? "s" : ""} and the section line A–A">`
    + (clipId ? `<defs><clipPath id="${clipId}"><rect x="0" y="0" width="${f2(FW)}" height="${f2(FH)}"/></clipPath></defs>` : "")
    // the ground's grey runs past the frame as far as the context does (9 Dec 2026, Kai: "the two shades here in the
    // background look bad"): a box wider than the frame shows the streets and buildings beyond the viewBox, and the grey
    // stopped at its edge, leaving white beside it; the svg's own box clips the rest
    + (ctx.osm && !opts.paper
      ? (() => { const pad = 3 * Math.max(FW, FH); return `<rect x="${f2(-pad)}" y="${f2(-pad)}" width="${f2(FW + 2 * pad)}" height="${f2(FH + 2 * pad)}" fill="${HALF.parcel}"/>`; })()
      : `<rect x="0" y="0" width="${f2(FW)}" height="${f2(FH)}" fill="${FIG.paper}"/>`);
  const open = `${clipId ? `<g clip-path="url(#${clipId})">` : ""}<g class="plan-turn" transform="translate(${f2(-fx0)} ${f2(-fy0)}) rotate(${turn.toFixed(2)} ${f2(cx)} ${f2(cy)})">`;

  // the context a step quieter than the lot: the roads at their tone, the buildings and trees faded behind them
  let s = "";
  // the sidewalks: every edge first, then every band, so a crossing of two bands shows no edge (the strokes are in
  // metres, the plan's unit). Assumed ones run along whole streets, so they go under the paving, which covers them
  // where they would cross another street; recorded ones stand where they were placed, so over the paving, whose width
  // is only reckoned from the street's class
  const walkSvg = !walks.bands.length ? "" : (() => {
    const lines = walks.bands.map(b => ({ pts: P(b.points).map(([x, y]) => `${f2(x)},${f2(y)}`).join(" "), w: b.width }));
    const pl = (pts, stroke, w) => `<polyline points="${pts}" fill="none" stroke="${stroke}" stroke-width="${w}" stroke-linejoin="round" stroke-linecap="butt"/>`;
    return `<g class="plan-sidewalks">${lines.map(l => pl(l.pts, HALF.line, f2(l.w + 0.35))).join("")}${lines.map(l => pl(l.pts, SIDEWALK_FILL, f2(l.w))).join("")}</g>`;
  })();
  if (walks.kind === "assumed") s += walkSvg;
  for (const g of ctx.ground) if (!g.walk) s += polyEl(P(g.ring), g.seam ? `fill="${g.fill}" stroke="${g.fill}" stroke-width="0.6" stroke-linejoin="round"` : `fill="${g.fill}" stroke="${HALF.line}" stroke-width="0.8"${g.dash ? ` stroke-dasharray="3 2"` : ""}`);
  if (walks.kind !== "assumed") s += walkSvg;
  let soft = "";
  for (const b of ctx.buildings) soft += polyEl(P(b.polygon), `fill="${HALF.building}" stroke="${HALF.line}" stroke-width="0.6"`);
  for (const tr of ctx.streetTrees.concat(ctx.osmTrees)) soft += `<circle cx="${f2(X(tr.x))}" cy="${f2(Y(tr.y))}" r="${tr.crown}" fill="${HALF.tree}" fill-opacity="0.35" stroke="${HALF.treeLine}" stroke-width="0.6" ${NS}/>`;
  s += `<g class="plan-context" opacity="0.5">${soft}</g>`;

  // the lot's paper; its line is the property line, drawn over the buildings below (the boundary editor moves this
  // outline as a corner is dragged, so while it is open the line stays on it)
  s += polyEl(P(lotRing), `id="lot-poly" fill="${FIG.paper}" stroke="${bnd.open ? FIG.lot : "none"}" stroke-width="1.2"`);
  // a building that stays (massing: lot.existing): its outline as found, hatched light, under what is proposed
  // and named, so it is not read as a footprint proposed (5 Dec 2026, wish list piece 2: a group's common house says so)
  // a group's common house is the largest kept outline kept as one (on an assembly, of the lot kept for it: `as` and `lot`,
  // massing.kept_on_lot, 9 Dec 2026); any other is a building kept
  const kept = m.lot.existing || [];
  const isCommon = ex => (ex.as ? ex.as === "common_house" : m.lot.existing_as === "common_house");
  const commonAt = kept.reduce((b, ex, i) => (isCommon(ex) && (b < 0 || (Number(ex.footprint_m2) || 0) > (Number(kept[b].footprint_m2) || 0)) ? i : b), -1);
  kept.forEach((ex, i) => {
    s += polyEl(P(ex.ring), `class="lot-existing" fill="${FIG.lot}" fill-opacity="0.12" stroke="${FIG.lot}" stroke-width="0.9" stroke-dasharray="2 2"`);
    const c = ex.ring.reduce((a, p) => [a[0] + p[0] / ex.ring.length, a[1] + p[1] / ex.ring.length], [0, 0]);
    s += `<text class="lot-existing-name" x="${f2(X(c[0]))}" y="${f2(Y(c[1]) + fs * 0.35)}" font-size="${f2(fs * 0.85)}" text-anchor="middle" fill="${FIG.grey}" ${halo(fs)}>${i === commonAt ? "Common house" : "Kept building"}</text>`;
  });
  // an assembly's own lot lines are not drawn (8 Dec 2026, Kai: "hide the old property lines"; from 30 Nov each lot had
  // its outline in a long dash, and on a three-lot site they read as setback or section lines)
  if (bnd.open) s += polyEl(P(m.envelope.polygon), `fill="none" stroke="${FIG.env}" stroke-width="1" stroke-dasharray="4 3"`);
  // the plate box, dotted: where it stands turned to the lot's longest side (massing: envelope.box.ring) it is drawn turned
  if (m.envelope.box && m.lot.bbox) { const b = m.envelope.box; s += polyEl(P(b.ring || [[b.x, b.y], [b.x + b.w, b.y], [b.x + b.w, b.y + b.d], [b.x, b.y + b.d]]), `fill="none" stroke="${FIG.env}" stroke-width="0.6" stroke-dasharray="1.5 1.5"`); }
  // the proposed footprint, then the outright one drawn over it as a heavy dashed outline, so both read in plan
  // the shadows at the equinox, where they are asked for and the context gives north: a first reading (common.js)
  if (VIEW3D.shadows && masses.proposed && ctx.osm && ctx.osm.bearing != null) {
    for (const sh of sunShadows(massParts(masses.proposed), ctx.osm.bearing, ctx.osm.lat).sort((a, b) => b.len - a.len)) {
      s += `<g opacity="0.16">${sh.rings.map(r => polyEl(P(r), `fill="#1f2933" stroke="none"`)).join("")}</g>`;
      s += `<text x="${X(sh.tip[0]).toFixed(2)}" y="${Y(sh.tip[1]).toFixed(2)}" font-size="${(fs * 0.8).toFixed(2)}" text-anchor="middle" fill="${FIG.grey}" ${halo(fs)}>${sh.label}</text>`;
    }
  }
  // more than one building (massing's `buildings`, an R1-1 courtyard or side-by-side form): each its own outline
  if (masses.proposed) for (const b of (masses.proposed.buildings && masses.proposed.buildings.length ? masses.proposed.buildings : [masses.proposed])) s += polyEl(P(b.footprint), `fill="${FIG.proposedFill}" stroke="${FIG.proposedStroke}" stroke-width="1.2" fill-opacity="0.5"`);
  // the program on the ground floor, in its tones, where it is asked for: the layout's blocks, turned with the mass
  // (every building of a form, each from its own layout)
  // each home in its own colour with its number, level on the page, as the homes board draws it (10 Dec 2026, Kai: "yes
  // fix the section and 3d"; figures/homes.js), where the home holds the number
  const nos = VIEW3D.program && state.run ? layoutHomes(state.run.layout).of : new Map();
  for (const { L: Lp } of VIEW3D.program && masses.proposed && state.run ? programLayouts(state.run.layout, masses.proposed) : []) {
    if (!Lp.floors[0]) continue;
    const pl = Lp.plate, a = (pl.angle_deg || 0) * Math.PI / 180, ca = Math.cos(a), sa = Math.sin(a), mx = pl.x + pl.width_m / 2, my = pl.y + pl.depth_m / 2;
    for (const z of Lp.floors[0].zones) {
      if (z.block === "spare" || z.block === "void") continue;
      const ring = [[z.x, z.y], [z.x + z.w, z.y], [z.x + z.w, z.y + z.d], [z.x, z.y + z.d]].map(([x, y]) => [mx + (x - mx) * ca - (y - my) * sa, my + (x - mx) * sa + (y - my) * ca]);
      const no = nos.get(z);
      s += polyEl(P(ring), `fill="${no ? homeWash(no, PROGRAM_WASH) : BLOCK_TONE[z.block] || "#eeeeee"}" stroke="#5f6672" stroke-width="0.5"`);
      const nf = fs * 0.8;
      if (no && Math.min(z.w, z.d) >= nf * 1.8) {
        const [tx, ty] = P([[mx + (z.x + z.w / 2 - mx) * ca - (z.y + z.d / 2 - my) * sa, my + (z.x + z.w / 2 - mx) * sa + (z.y + z.d / 2 - my) * ca]])[0];
        s += `<text x="${tx.toFixed(2)}" y="${ty.toFixed(2)}" font-size="${nf.toFixed(2)}" font-weight="700" text-anchor="middle" dominant-baseline="central" fill="${homeInk(no)}" transform="rotate(${-turn} ${tx.toFixed(2)} ${ty.toFixed(2)})">U${no}</text>`;
      }
    }
  }
  if (masses.outright) s += polyEl(P(masses.outright.footprint), `fill="${FIG.outrightFill}" fill-opacity="${masses.proposed ? 0.35 : 0.9}" stroke="${FIG.outrightStroke}" stroke-width="2" stroke-dasharray="6 3"`);
  // the setback line and the property line over the buildings (8 Dec 2026, Kai: "the massing currently placed goes over
  // the setbacks. Show property line and setback line."): drawn under the footprints, the setback line went out of sight
  // wherever a building stood on it, and a building at its yard read as one past it. The property line is a phantom
  // line (long, short, short), apart from the section line's long and short; the setback line as heavy as the section's
  // (9 Dec 2026, Kai: "Setback lines are also barely visible")
  if (!bnd.open) {
    s += polyEl(P(m.envelope.polygon), `class="setback-line" fill="none" stroke="${FIG.env}" stroke-width="1.6" stroke-dasharray="8 4" pointer-events="none"`);
    s += polyEl(P(lotRing), `class="property-line" fill="none" stroke="${FIG.lot}" stroke-width="1.4" stroke-dasharray="10 2.5 2 2.5 2 2.5" pointer-events="none"`);
  }
  // tree ids only where there is room for them: at the label size, schematic trees along the rear would overprint
  const gap = ctx.trees.reduce((g, tr, i) => Math.min(g, ...ctx.trees.slice(i + 1).map(u => Math.hypot(u.x - tr.x, u.y - tr.y))), Infinity);
  const ids = gap > fs * 2.4;
  for (const tr of ctx.trees) {
    const tx = f2(X(tr.x)), ty = f2(Y(tr.y));
    if (tr.retained) s += `<circle cx="${tx}" cy="${ty}" r="${tr.crown}" fill="${HALF.tree}" fill-opacity="0.45" stroke="${HALF.treeLine}" stroke-width="0.8" ${NS}/>`;
    else s += `<circle cx="${tx}" cy="${ty}" r="${tr.crown}" fill="none" stroke="${HALF.gone}" stroke-width="0.6" stroke-dasharray="1.5 1.5" ${NS}/>${tr.crown > fs * 0.5 ? `<text x="${tx}" y="${f2(Y(tr.y) + fs * 0.35)}" font-size="${f2(fs * 0.9)}" text-anchor="middle" fill="${HALF.gone}">×</text>` : ""}`;
    // the ids are text: the street-name grey, readable at their size (24 Nov 2026: T2 to T9 read at 1.9:1)
    if (ids) s += `<text x="${f2(X(tr.x) + tr.crown + 0.5)}" y="${f2(Y(tr.y) - tr.crown * 0.6)}" font-size="${f2(fs * 0.85)}" fill="${HALF.text}" ${halo(fs)}>${h(tr.id)}</text>`;
  }

  // what the street names must keep clear of, as circles in the drawing's coordinates
  const keep = [];
  const along = (x, y, deg, half, r) => { const a = deg * Math.PI / 180, out = []; for (let d = -half; d <= half + 1e-6; d += r * 1.2) out.push({ x: x + d * Math.cos(a), y: y + d * Math.sin(a), r }); if (!out.length) out.push({ x, y, r }); return out; };
  const textHalf = (text, size) => String(text).length * size * 0.28;

  // the dimension chains, in the page's own frame below and right of the lot (8 Dec 2026, Kai: "always pull dimension
  // lines to right and bottom, dimension lines should be thinner"): the lot's extent, and on a lot that is a rectangle,
  // or near one, the yards and the envelope between them on the same line; an irregular lot keeps its yards measured
  // square to its lines inside (yardDims), as a chain of extents would not be the yards
  const shape = m.lot.shape && (m.lot.shape.class || m.lot.shape);
  const envRing = m.envelope && m.envelope.polygon && m.envelope.polygon.length > 2 ? m.envelope.polygon : null;
  const chainYards = !bnd.open && !!envRing && (!polyLot || shape === "rectangle" || shape === "near_rectangle");
  const pg = p => [p[0] - fx0, p[1] - fy0];
  const lotPg = turned.map(pg), envPg = chainYards ? P(envRing).map(rot).map(pg) : [];
  const edgesOf = (pts, k) => pts.length ? [Math.min(...pts.map(p => p[k])), Math.max(...pts.map(p => p[k]))] : [];
  const uniq = vs => vs.sort((a, b) => a - b).filter((v, i, a) => !i || v - a[i - 1] > 0.05);
  const chX = uniq([...edgesOf(lotPg, 0), ...edgesOf(envPg, 0)]), chY = uniq([...edgesOf(lotPg, 1), ...edgesOf(envPg, 1)]);
  const chainB = lotB - fy0 + fs * 1.4, chainR = lotR - fx0 + fs * 1.4;
  const chains = pageChains(chX, chY, chainB, chainR, fs, chainYards && polyLot ? yardWordsOnPage(m, turn, chX, chY, lotRing) : null);

  if (!bnd.open) {
    if (!chainYards) s += yardDims(m, lotRing, X, Y, fs);
    // the plate's size gives way to the homes' numbers where Program draws them: at its middle it lay over U1 and U2
    if (!nos.size) s += plateLabel(masses.proposed, X, Y, fs, xc);
    // section A–A, where FIG 02 cuts: across the lot from the street to the rear, looking towards the lot's left
    // (the street on the section's left), lettered at both ends. The line is drawn only outside the lot, broken where
    // it crosses the property (8 Dec 2026, Kai: "split the section cutline so that the dash isn't seen on the actual
    // property")
    const inFront = cr.length ? cr[0] : by0, behind = cr.length ? cr[cr.length - 1] : by1;
    for (const [a, b] of [[ya, inFront], [behind, yb]]) s += `<line class="cut-line" x1="${f2(X(xc))}" y1="${f2(Y(a))}" x2="${f2(X(xc))}" y2="${f2(Y(b))}" stroke="${FIG.lot}" stroke-width="0.9" stroke-dasharray="7 2 1.5 2" ${NS}/>`;
    for (const yy of [ya, yb]) {
      const mx = X(xc), my = Y(yy), r = fs * 0.78;
      s += `<g class="cut-mark"><polygon points="${f2(mx - r * 0.1)},${f2(my - r)} ${f2(mx - r * 0.1)},${f2(my + r)} ${f2(mx - r - fs * 0.8)},${f2(my)}" fill="${FIG.lot}"/>`
        + `<circle cx="${f2(mx)}" cy="${f2(my)}" r="${f2(r)}" fill="${FIG.paper}" stroke="${FIG.lot}" stroke-width="1" ${NS}/>`
        + `<text x="${f2(mx)}" y="${f2(my + fs * 0.33)}" font-size="${f2(fs * 0.9)}" font-weight="600" text-anchor="middle" fill="${FIG.lot}">A</text></g>`;
      keep.push({ x: mx - fs * 0.4, y: my, r: r + fs * 0.6 });
    }
  }

  // the street names last, over everything round the lot, each at the place on its road nearest the lot where it
  // keeps clear of the lot, the dimension strings, the section marks, the scale bar, the north arrow and the other
  // names, inside the frame (20 Nov 2026: on 375 Glen Drive "extent 60.3 m · equivalent frontage 60.25 m" ran over
  // E Hastings St, and on 1010 Expo Blvd the names ran over the trees and the dimension text)
  const lotP = P(lotRing);
  // the scale bar takes the first corner the lot, its strings and the section marks leave clear: bottom left, top left,
  // top right (the north arrow has the bottom right, 8 Dec 2026, Kai: "put north arrow in bottom right corner")
  const sbL = [10, 20, 30, 50, 100, 200].find(v => v >= FW / 4) || 200, sbW = sbL + fs * 3.6;
  const busy = [];
  const sample = (pts, closed) => { for (let i = 0; i + (closed ? 0 : 1) < pts.length; i++) { const a = pts[i], b = pts[(i + 1) % pts.length], n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / fs)); for (let j = 0; j <= n; j++) busy.push(toPage([a[0] + (b[0] - a[0]) * j / n, a[1] + (b[1] - a[1]) * j / n])); } };
  sample(lotP, true);
  if (!bnd.open) sample(P([[xc, ya], [xc, yb]]), false);
  // the chains are in the page's frame already
  const chainBoxes = [[chX[0], chainB - fs * 1.2, chX[chX.length - 1], chainB + fs * (CHAIN_GAP + 0.4)], [chainR - fs * 1.2, chY[0], chainR + fs * (CHAIN_GAP + 0.4), chY[chY.length - 1]]];
  const sbAt = [[fs * 1.4, FH - fs * 0.9], [fs * 1.4, fs * 2.2], [FW - fs * 2.6 - sbL, fs * 2.2]].find(([x, y]) =>
    !busy.some(([u, v]) => u > x - fs * 1.2 && u < x + sbW && v > y - fs * 2.3 && v < y + fs * 0.9)
    && !chainBoxes.some(([a, b, c, d]) => x + sbW > a && x - fs * 1.2 < c && y + fs * 0.9 > b && y - fs * 2.3 < d)) || [fs * 1.4, fs * 2.2];
  const pageBoxes = [[sbAt[0] - fs * 0.4, sbAt[1] - fs * 1.7, sbAt[0] + sbW, sbAt[1] + fs * 0.8], ...chainBoxes];
  if (ctx.osm && ctx.osm.bearing != null) pageBoxes.push([FW - fs * 4.4, FH - fs * 5.2, FW, FH]);
  const fits = circles => circles.every(c => {
    const [u, v] = toPage([c.x, c.y]);
    if (u < c.r || v < c.r || u > FW - c.r || v > FH - c.r) return false;
    if (pageBoxes.some(([a, b, cc, d]) => u > a - c.r && u < cc + c.r && v > b - c.r && v < d + c.r)) return false;
    if (inRing(lotP, c.x, c.y)) return false;
    return !keep.some(k => Math.hypot(k.x - c.x, k.y - c.y) < k.r + c.r);
  });
  const lfs = fs * 0.9;
  const nameAt = (text, x, y, deg, strong) => {
    keep.push(...along(x, y, deg, textHalf(text, lfs), lfs * 0.62));
    return `<text x="${f2(x)}" y="${f2(y + lfs * 0.35)}" font-size="${f2(lfs)}" text-anchor="middle" fill="${strong ? FIG.grey : HALF.text}"${strong ? ` font-weight="600"` : ""} ${halo(fs)}${deg ? ` transform="rotate(${deg.toFixed(1)} ${f2(x)} ${f2(y)})"` : ""}>${h(text)}</text>`;
  };
  const lcx = (bx0 + bx1) / 2, lcy = (by0 + by1) / 2;
  if (ctx.osm && ctx.roads && ctx.roads.length) {
    // one label a name, the address street first, then the nearer roads
    const names = new Map();
    for (const rd of ctx.roads) if (rd.name && !SKIP_NAMES.test(rd.kind)) { const e = names.get(rd.name) || { front: false, lines: [] }; e.front = e.front || rd.front; e.lines.push(rd.points); names.set(rd.name, e); }
    const near = pts => Math.min(...pts.map(([x, y]) => Math.hypot(x - lcx, y - lcy)));
    const order = [...names.entries()].sort((a, b) => (b[1].front - a[1].front) || (Math.min(...a[1].lines.map(near)) - Math.min(...b[1].lines.map(near))));
    for (const [name, e] of order) {
      let best = null;
      const half = textHalf(name, lfs), step = Math.max(1, fs * 0.8);
      for (const pts of e.lines) for (let i = 0; i + 1 < pts.length; i++) {
        const [xa, ya2] = pts[i], [xb, yb2] = pts[i + 1], L = Math.hypot(xb - xa, yb2 - ya2);
        if (!L) continue;
        // the angle in the drawing's coordinates (y down), kept within a half turn so the name reads left to right
        let deg = -Math.atan2(yb2 - ya2, xb - xa) * 180 / Math.PI; if (deg > 90) deg -= 180; if (deg <= -90) deg += 180;
        // on the road's line, else a little to either side of it (a narrow phone frame leaves the address street
        // no room on its own line past the frontage's dimension text, 1010 Expo Blvd)
        const nx = -(yb2 - ya2) / L, ny = (xb - xa) / L;
        for (let d = 0; d <= L; d += step) for (const off of [0, 1.2, -1.2, 2.4, -2.4]) {
          const lx = xa + (xb - xa) * d / L + nx * off * lfs, ly = ya2 + (yb2 - ya2) * d / L + ny * off * lfs;
          const score = Math.hypot(lx - lcx, ly - lcy) + Math.abs(off) * lfs * 2;
          if (best && score >= best.score) continue;
          if (fits(along(X(lx), Y(ly), deg, half, lfs * 0.62))) best = { score, x: X(lx), y: Y(ly), deg };
        }
      }
      if (best) s += nameAt(name, best.x, best.y, best.deg, e.front);
    }
  } else {
    // the schematic context: each name at its place, slid along its street until it is clear
    for (const l of ctx.labels) {
      const deg = l.angle ? -l.angle : 0, a = deg * Math.PI / 180, half = textHalf(l.text, lfs);
      let at = null;
      for (let k = 0; k <= 24 && !at; k++) for (const sgn of k ? [1, -1] : [1]) {
        const d = sgn * k * fs, x = X(l.at[0]) + d * Math.cos(a), y = Y(l.at[1]) + d * Math.sin(a);
        if (fits(along(x, y, deg, half, lfs * 0.62))) { at = [x, y]; break; }
      }
      if (at) s += nameAt(l.text, at[0], at[1], deg, l.strong);
    }
  }
  if (bnd.open && bnd.ring) s += boundaryHandles(bnd.ring, X, Y, fs);
  let out = head + open + upright(s, turn) + `</g>${clipId ? "</g>" : ""}` + chains;
  out += scaleBar(sbAt[0], sbAt[1], FW, fs);
  // true north, as it stands on a plan drawn to project north, in the bottom right corner
  if (ctx.osm && ctx.osm.bearing != null) out += northArrow(FW - fs * 2.2, FH - fs * 2.2, ctx.osm.bearing - turn, fs);
  return out + `</svg>`;
}

/* The words a polygon lot's chains carry, where each has a yard either side of the envelope (four edges a line): each
   yard its own setback, the envelope what the lot's recorded width or depth leaves between them, and that width or
   depth overall (8 Dec 2026, Kai: "this initial setback is definitely drawn incorrectly". A three-lot RT-3 assembly
   read 1.6 m for its 1.5 m side yard and 23.1 × 37.0 m for a 22.9 × 37.3 m lot: the chains measured the outer extents
   of a lot a quarter of a degree out of square, its sides slanting, so the lot read 0.2 m wider than it is). The width
   and depth are measured across the middle of the lot as drawn, not its outer extents. Null where the edges are not
   four. Which side of the lot each end of a chain is depends on the plan's quarter turn to project north. */
function midSpans(ring) {
  const [x0, y0, x1, y1] = ringBox(ring);
  const along = (pts, c) => { const cr = crossingsAtX(pts, c); return cr.length >= 2 ? cr[cr.length - 1] - cr[0] : null; };
  return { w: along(ring.map(([x, y]) => [y, x]), (y0 + y1) / 2), d: along(ring, (x0 + x1) / 2) };
}

function yardWordsOnPage(m, turn, chX, chY, ring) {
  if (chX.length !== 4 || chY.length !== 4) return null;
  const env = m.envelope || {}, sb = env.setbacks_m || {}, ym = env.yards_m || null;
  const yard = k => Number(ym ? ym[k] : sb[k === "left" || k === "right" ? "side" : k]);
  // the drawing has the front at the bottom and the lot's left (its least x) on the left before the turn
  const q = ((Math.round(turn / 90) * 90) % 360 + 360) % 360;
  const [xa, xb, ya, yb] = { 0: ["left", "right", "rear", "front"], 90: ["front", "rear", "left", "right"],
    180: ["right", "left", "front", "rear"], 270: ["rear", "front", "right", "left"] }[q];
  const span = ring ? midSpans(ring) : {};
  const across = a => (a === "left" || a === "right" ? Number(span.w || m.lot.frontage_m) : Number(span.d || m.lot.depth_m));
  const line = (a, b) => {
    const lo = yard(a), hi = yard(b), all = across(a, b);
    return [lo, hi, all].every(v => Number.isFinite(v) && v >= 0) && all > lo + hi ? [lo, all - lo - hi, hi, all] : null;
  };
  const x = line(xa, xb), y = line(ya, yb);
  return x && y ? { x, y } : null;
}

/* Dimension chains in the page's frame: `xs` along a line under the drawing at `bottom`, `ys` along a line right of it at
   `right`, each length in metres (the plan's unit), a fine line with a slash at every edge; with more than two edges the
   overall dimension outside it. The vertical chain's words read along it; `words` {x, y}, where given, are the figures
   each line says (its segments, then the overall) in place of the lengths measured. */
function pageChains(xs, ys, bottom, right, fs, words = null) {
  const tick = fs * 0.3, tfs = fs * 0.85;
  const slash = (x, y) => `M${f2(x - tick)} ${f2(y + tick)}L${f2(x + tick)} ${f2(y - tick)}`;
  const word = v => `${r1(v)} m`;
  let s = "";
  const run = (es, at, across, said) => {
    for (let i = 0; i + 1 < es.length; i++) {
      const a = es[i], b = es[i + 1], mid = (a + b) / 2, w = word(said ? said[i] : b - a);
      // the figure on the drawing's side of the line where it fits between the slashes, else on the far side (a yard
      // of 1.2 m is narrower than its own figure)
      const fits = b - a > w.length * tfs * 0.55 + fs * 0.4, off = fits ? -fs * 0.35 : fs * 0.35 + tfs * 0.75;
      // vector-effect is not inherited, so each line carries it: the plan's unit is the metre, and 0.5 of one is no fine line
      s += across
        ? `<path d="M${f2(a)} ${f2(at)}H${f2(b)}${slash(a, at)}${slash(b, at)}" ${NS}/><text x="${f2(mid)}" y="${f2(at + off)}" text-anchor="middle">${w}</text>`
        : `<path d="M${f2(at)} ${f2(a)}V${f2(b)}${slash(at, a)}${slash(at, b)}" ${NS}/><text x="${f2(at + off)}" y="${f2(mid)}" text-anchor="middle" transform="rotate(-90 ${f2(at + off)} ${f2(mid)})">${w}</text>`;
    }
  };
  const wx = words && words.x, wy = words && words.y;
  if (xs.length > 1) { run(xs, bottom, true, wx); if (xs.length > 2) run([xs[0], xs[xs.length - 1]], bottom + CHAIN_GAP * fs, true, wx && [wx[3]]); }
  if (ys.length > 1) { run(ys, right, false, wy); if (ys.length > 2) run([ys[0], ys[ys.length - 1]], right + CHAIN_GAP * fs, false, wy && [wy[3]]); }
  return `<g class="dim-chain" stroke="${FIG.grey}" stroke-width="0.5" fill="none">${s.replace(/<text[^>]*>[^<]*<\/text>/g, "")}</g>`
    + `<g class="dim-words" font-size="${f2(tfs)}" fill="${FIG.grey}" stroke="none">${(s.match(/<text[^>]*>[^<]*<\/text>/g) || []).join("")}</g>`;
}

/* The overall dimension's line stands this many label sizes outside the chain, room for a short figure set on the far
   side of the chain and the overall's own above its line. */
const CHAIN_GAP = 2.4;

/* A dimension line with a tick at each end, at 45° to it. Each line carries vector-effect itself (it is not inherited
   from the group, so the plan's lines were drawn half a metre wide). */
function dimLine(xa, ya, xb, yb, tick) {
  const L = Math.hypot(xb - xa, yb - ya) || 1, ux = (xb - xa) / L, uy = (yb - ya) / L;
  const tx = (ux - uy) * tick * 0.71, ty = (uy + ux) * tick * 0.71;
  return `<line x1="${f2(xa)}" y1="${f2(ya)}" x2="${f2(xb)}" y2="${f2(yb)}" ${NS}/>`
    + `<line x1="${f2(xa - tx)}" y1="${f2(ya - ty)}" x2="${f2(xa + tx)}" y2="${f2(ya + ty)}" ${NS}/>`
    + `<line x1="${f2(xb - tx)}" y1="${f2(yb - ty)}" x2="${f2(xb + tx)}" y2="${f2(yb + ty)}" ${NS}/>`;
}

/* The yards dimensioned on the lot: from the plate box a line is sent to the front, the rear and one side; where it
   meets the lot line, the yard is measured square to that line, its depth the setback for the way the line faces
   (front towards the street, rear away from it, side otherwise, as boundary.inset reads them). */
function yardDims(m, ring, X, Y, fs) {
  const sb = m.envelope.setbacks_m || {};
  const box = m.envelope.box || (() => { const b = ringBox(m.envelope.polygon || []); return { x: b[0], y: b[1], w: b[2] - b[0], d: b[3] - b[1] }; })();
  if (!(box.w > 0 && box.d > 0) || !ring || ring.length < 3) return "";
  // the front and rear a quarter along, the side halfway back, so no two of their words meet at a corner
  const rays = [[[box.x + box.w * 0.25, box.y + box.d * 0.02], [0, -1]], [[box.x + box.w * 0.25, box.y + box.d * 0.98], [0, 1]], [[box.x + box.w * 0.02, box.y + box.d * 0.5], [-1, 0]]];
  const tfs = fs * 0.85;
  let s = "";
  for (const [o, d] of rays) {
    let hit = null;
    for (let i = 0; i < ring.length; i++) {
      const [ax, ay] = ring[i], [bx, by] = ring[(i + 1) % ring.length], ex = bx - ax, ey = by - ay;
      const den = d[0] * ey - d[1] * ex;
      if (Math.abs(den) < 1e-9) continue;
      const tt = ((ax - o[0]) * ey - (ay - o[1]) * ex) / den, u = ((ax - o[0]) * d[1] - (ay - o[1]) * d[0]) / den;
      if (tt > 0 && u >= 0 && u <= 1 && (!hit || tt < hit.t)) hit = { t: tt, p: [o[0] + d[0] * tt, o[1] + d[1] * tt], e: [ex, ey] };
    }
    if (!hit) continue;
    const L = Math.hypot(...hit.e);
    let n = [-hit.e[1] / L, hit.e[0] / L];
    if (n[0] * d[0] + n[1] * d[1] > 0) n = [-n[0], -n[1]];   // inward, back towards the plate
    const kind = n[1] > 0.707 ? "front" : n[1] < -0.707 ? "rear" : "side";   // the line faces the way -n points
    // where the architect set the lot's edges (site.lot_edges), the side's own yard and what runs along it: a street
    // takes the front setback, the lane the lane's (massing's envelope.yards_m and envelope.sides)
    const side = kind === "side" ? (n[0] > 0 ? "left" : "right") : kind;
    const role = side === "front" ? null : (m.envelope.sides || {})[side];
    const v = m.envelope.yards_m ? Number(m.envelope.yards_m[side]) : Number(sb[kind]);
    if (!(v > 0)) continue;
    const q = [hit.p[0] + n[0] * v, hit.p[1] + n[1] * v];
    s += `<g stroke="${FIG.grey}" stroke-width="0.5" ${NS}>${dimLine(X(hit.p[0]), Y(hit.p[1]), X(q[0]), Y(q[1]), fs * 0.28)}</g>`;
    const mx = X((hit.p[0] + q[0]) / 2), my = Y((hit.p[1] + q[1]) / 2), words = `${role === "street" || role === "lane" ? role : kind} ${v.toFixed(1)}`;
    // a front or rear yard is labelled beside its line, along the yard; a side yard along its strip
    s += kind === "side"
      ? `<text x="${f2(mx + tfs * 0.35)}" y="${f2(my - fs * 0.6)}" font-size="${f2(tfs)}" fill="${FIG.grey}" ${halo(fs)} transform="rotate(-90 ${f2(mx + tfs * 0.35)} ${f2(my - fs * 0.6)})">${h(words)}</text>`
      : `<text x="${f2(mx + fs * 0.5)}" y="${f2(my + tfs * 0.35)}" font-size="${f2(tfs)}" fill="${FIG.grey}" ${halo(fs)}>${h(words)}</text>`;
  }
  return s;
}

/* The plate's dimensions on the proposed footprint, along its first edge, left of the section line where there is
   room; nothing where no plate fits (20 Nov 2026: the figures printed "plate 0 m²"). */
function plateLabel(p, X, Y, fs, xc) {
  if (!p || !(p.plate_area_m2 > 0) || !(p.footprint || []).length) return "";
  const fp = p.footprint, [ax, ay] = fp[0], [bx, by] = fp[1 % fp.length];
  const along = Math.hypot(bx - ax, by - ay), tfs = fs * 0.9;
  // the longest of three wordings that fits along the plate's first edge
  // the plate's own figures, to the second decimal where they have one (69.6 × 19.87, as the memo's head prints it)
  const dm = v => { const r = Math.round(Number(v) * 100) / 100; return Math.abs(r * 10 - Math.round(r * 10)) < 1e-6 ? r.toFixed(1) : r.toFixed(2); };
  const dims = `${dm(p.plate_width_m)} × ${dm(p.plate_depth_m)}`;
  // a plate in two parts (massing: the plate box and a wing) is named by its floor area: the rectangle round it is not its size
  const area = `${Math.round(p.plate_area_m2).toLocaleString("en-CA")} m²`;
  const text = (p.parts ? [`plate in two parts, ${area}`, `two parts, ${area}`, area] : [`plate ${dims} m`, `${dims} m`, dims]).find(t => t.length * tfs * 0.55 <= along - fs * 0.6);
  if (!text) return "";
  const len = text.length * tfs * 0.55;
  const xs = fp.map(q => q[0]), ys = fp.map(q => q[1]);
  let x = xs.reduce((a, b) => a + b, 0) / xs.length;
  const y = ys.reduce((a, b) => a + b, 0) / ys.length;
  const deg = -Math.atan2(by - ay, bx - ax) * 180 / Math.PI;
  if (Math.abs(deg) < 1 && Math.abs(x - xc) < len / 2 + fs * 0.4) {
    const left = (Math.min(...xs) + xc) / 2;
    if (xc - Math.min(...xs) > len + fs * 0.8) x = left;
  }
  return `<text x="${f2(X(x))}" y="${f2(Y(y) + tfs * 0.35)}" font-size="${f2(tfs)}" text-anchor="middle" fill="${FIG.lot}" ${halo(fs)}${Math.abs(deg) > 0.5 ? ` transform="rotate(${deg.toFixed(1)} ${f2(X(x))} ${f2(Y(y))})"` : ""}>${h(text)}</text>`;
}

function inRing(ring, x, y) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i], [xj, yj] = ring[j];
    if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

function ringBox(ring) {
  const xs = ring.map(p => p[0]), ys = ring.map(p => p[1]);
  return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
}

function ringArea(ring) {
  let s = 0;
  for (let i = 0; i < ring.length; i++) { const [x1, y1] = ring[i], [x2, y2] = ring[(i + 1) % ring.length]; s += x1 * y2 - x2 * y1; }
  return Math.abs(s) / 2;
}

export function boundaryHandles(ring, X, Y, fs) {
  const r = Math.max(1.4, fs * 0.9);    // about a finger's width at the label size, so a corner can be taken hold of
  let s = `<g class="bnd">`;
  s += polyEl(ring.map(([x, y]) => [X(x), Y(y)]), `class="bnd-line" fill="none" stroke="#2a6fb8" stroke-width="1" stroke-dasharray="2.5 1.5" ${NS}`);
  ring.forEach(([x, y], i) => {
    const [nx, ny] = ring[(i + 1) % ring.length];
    const mx = X((x + nx) / 2), my = Y((y + ny) / 2);
    s += `<rect class="bnd-mid" data-i="${i}" x="${(mx - r * 0.55).toFixed(2)}" y="${(my - r * 0.55).toFixed(2)}" width="${(r * 1.1).toFixed(2)}" height="${(r * 1.1).toFixed(2)}" fill="#ffffff" stroke="#2a6fb8" stroke-width="0.6" ${NS}><title>Add a corner here</title></rect>`;
  });
  ring.forEach(([x, y], i) => {
    s += `<circle class="bnd-v${bnd.sel === i ? " sel" : ""}" data-i="${i}" cx="${X(x).toFixed(2)}" cy="${Y(y).toFixed(2)}" r="${r.toFixed(2)}" fill="${bnd.sel === i ? "#2a6fb8" : "#ffffff"}" stroke="#2a6fb8" stroke-width="1" ${NS}><title>${h(x)}, ${h(y)} m</title></circle>`;
  });
  return s + `</g>`;
}

export function boundaryTools(m) {
  const site = state.site || {};
  const drawn = !!(site.boundary_m && site.boundary_m.length >= 3);
  const ring = bnd.open && bnd.ring ? bnd.ring : m.lot.polygon;
  const note = bnd.open ? `${ring.length} corners · ${fmtNum(Math.round(ringArea(ring)))} m²${m.lot.polygon_area_m2 || m.lot.area_m2 ? ` (recorded ${fmtNum(Math.round(m.lot.area_m2))} m²)` : ""}` : "";
  // after a drawn boundary is in use, the recorded site area can be set to it with one click (never silently)
  const drawnArea = drawn && m.lot.source === "drawn" ? Math.round((m.lot.polygon_area_m2 || m.lot.area_m2) * 10) / 10 : null;
  const areaOff = drawnArea != null && site.site_area_m2 != null && Math.abs(drawnArea - site.site_area_m2) > 0.5;
  const edges = bnd.open && bnd.ring ? `<details class="bnd-edges"><summary>Edges: lengths and bearings (type a length to set it)</summary><table class="plain"><thead><tr><th>Edge</th><th>Length (m)</th><th>Bearing</th></tr></thead><tbody>${ringEdges(bnd.ring).map(e => `<tr><td>${e.i + 1}</td><td><input type="number" step="0.01" min="0.1" class="bnd-edge" data-i="${e.i}" value="${e.length}" aria-label="Length of edge ${e.i + 1} in metres"></td><td class="cont">${e.bearing}°</td></tr>`).join("")}</tbody></table></details>` : "";
  return `<div class="fig-tools bnd-tools">
      ${bnd.open ? `<span class="help bnd-note">${h(note)}</span>
      <button type="button" class="btn btn-small btn-primary" id="bnd-apply"${bnd.busy ? " disabled" : ""}>${bnd.busy ? "Rebuilding…" : "Use this boundary"}</button>
      ${drawn ? `<button type="button" class="btn btn-small btn-quiet" id="bnd-parcel"${bnd.busy ? " disabled" : ""}>Back to the parcel</button>` : ""}` : ""}
      ${!bnd.open && areaOff ? `<button type="button" class="btn btn-small btn-quiet" id="bnd-area" title="The recorded site area, ${h(fmtNum(site.site_area_m2))} m², is what the FSR and the plate cap read">Set the site area to the drawn lot, ${h(fmtNum(drawnArea))} m²</button>` : ""}
      <button type="button" class="btn btn-small" id="edit-boundary" aria-expanded="${bnd.open}" title="Drag the corners of the lot line, click a midpoint to add one, Delete removes the selected corner">${bnd.open ? "Close" : "Edit boundary"}</button>
    </div>${edges}`;
}

/* Each edge of the ring: its length and its bearing (degrees from east, anticlockwise, in the lot frame). Pure. */
function ringEdges(ring) {
  return ring.map(([x, y], i) => {
    const [nx, ny] = ring[(i + 1) % ring.length];
    return { i, length: Math.round(Math.hypot(nx - x, ny - y) * 100) / 100, bearing: Math.round(((Math.atan2(ny - y, nx - x) * 180 / Math.PI) + 360) % 360 * 10) / 10 };
  });
}
