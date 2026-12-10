/* The memo's figure cards: FIG 01 (plan | 3D, the mass placement, the boundary editor's button), FIG 02, the
   architect's sheets (plans by program, stacking, elevations, code site plan) and the Revit sheet, in the memo's
   Drawings tab. The block editor and the boundary editor load on first use (core/lazy.js). */

import { $, $$, fmtNum, h, pill, setStatus, toast, todayISO } from "../core/util.js";
import { archBoard, bnd, editor, state } from "../core/state.js";
import { postJSON } from "../core/api.js";
import { refreshSummary } from "../schedule.js";
import { markStale } from "../files.js";
import { refOf } from "../memo/memo.js";
import { egressLine } from "../memo/answers.js";
import { BLOCK_TONE, BLOCK_WORD, fitLabels, northArrow, outrightLimit, programLayouts, projectTurn, siteContext, turnFrame, upright } from "./common.js";
import { bedBath, homeColour, HOME_COLOURS, layoutHomes } from "./homes.js";
import { boundaryTools, figPlan } from "./plan.js";
import { figSection } from "./section.js";
import { bubblePlansHtml } from "./bubbles.js";
import { fig3d, VIEW3D } from "./fig3d.js";
import { isLaneway, laneAxon } from "./lane-plans.js";
import { applyModeToMemo } from "../modes.js";
import { loadBlocks, loadBoundary, loaded } from "../core/lazy.js";
import { selectTab } from "../memo/tabs.js";

/* The figures and the sheets, redrawn from a run whose massing changed under them (the boundary editor). */
export function rerenderFigures(run) {
  const old = $(".figures");
  if (!old) return;
  const holder = document.createElement("div");
  holder.innerHTML = renderFigures(run);
  old.replaceWith(holder.firstElementChild);
  wireFigures(run);
  applyModeToMemo();
}

function figOne(m, ctx, fs = null) {
  const three = VIEW3D.mode === "3d";
  return `<div class="fig-head">
      <div class="eyebrow">FIG 01 · ${three ? "Axonometric" : "Plan"}${m.lot.source === "drawn" ? ' <span class="cont">· boundary drawn by hand</span>' : ""}${m.lot.front_face ? ` <span class="cont">· front on ${h(frontFaceWords(m.lot.front_face))}</span>` : ""}</div>
      <div class="seg" role="group" aria-label="View of figure 1">
        <button type="button" class="segbtn" data-view="plan" aria-pressed="${!three}">Plan</button>
        <button type="button" class="segbtn" data-view="3d" aria-pressed="${three}">3D</button>
      </div>
      ${ctx.osm && ctx.osm.bearing != null ? `<button type="button" class="btn btn-small btn-quiet fig-toggle" id="fig-shadows" aria-pressed="${!!VIEW3D.shadows}" title="The mass's shadow at the equinox, 10 am, noon and 2 pm daylight time, on flat ground: a first reading, not a shadow study">Shadows</button>` : ""}
      ${state.run && state.run.layout ? `<button type="button" class="btn btn-small btn-quiet fig-toggle" id="fig-program" aria-pressed="${!!VIEW3D.program}" title="Draw the mass as its program: every floor's blocks in their tones in 3D, the ground floor's in plan">Program</button>` : ""}
      ${boundaryTools(m)}
    </div>
    ${massTools(m)}
    <div class="fig-body${three ? " fig3d" : ""}">${three ? fig3d(m, ctx, VIEW3D.az, VIEW3D.el, fs) : figPlan(m, ctx, fs)}</div>
    ${VIEW3D.program && state.run && state.run.layout ? programKey(m, three) : ""}
    ${VIEW3D.shadows && ctx.osm && ctx.osm.bearing != null ? `<p class="fig-hint">Shadows at the equinox at 10 am, noon and 2 pm daylight time, from the mass on flat ground: a first reading, not the shadow study the City asks for.</p>` : ""}
    ${three ? `<p class="fig-hint">Drag sideways to turn it; the arrow keys turn and tilt it. A straight axonometric of the same massing numbers, with storey lines every ${h(m.masses[0]?.floor_to_floor_m)} m.</p>` : ""}`;
}

/* The group's own 3D (10 Dec 2026, Kai: "yes fix the section and 3d"): for the everyday people of the homes board
   (core/state.js archBoard), "In 3D" in Homes and drawings is the program in three dimensions, each home in its colour
   with its number on its walls, turned by a drag or the arrow keys, in place of the plans sheet's oblique stack, which
   drew every home in one blue. A laneway house keeps its own axonometric (figures/lane-plans.js). */
const homesView = run => archBoard() && !!(run && run.layout && run.massing) && !isLaneway(run);
const HOMES3D = { az: 35, el: 28, fs: null };
function homes3dSvg(m, ctx, fs = null) {
  const was = { program: VIEW3D.program, shadows: VIEW3D.shadows };
  Object.assign(VIEW3D, { program: true, shadows: false });
  try { return fig3d(m, ctx, HOMES3D.az, HOMES3D.el, fs); } finally { Object.assign(VIEW3D, was); }
}

/* FIG 01's key with Program on (10 Dec 2026, Kai: "yes fix the section and 3d"): each home the view draws by its number
   in its colour, as the homes board keys them ("U1 · 2 bed / 1 bath · 87 m²"; the plan's from the ground floor), more
   homes than the key holds in one line; then the other blocks' tones. */
const KEY_HOMES = 12;
function programKey(m, three) {
  const L = state.run.layout, p = m.masses.find(x => x.name === "proposed");
  const { of, homes } = layoutHomes(L), nos = new Set(), kinds = new Set();
  for (const { L: Lp } of p ? programLayouts(L, p) : []) for (const fl of three ? Lp.floors : Lp.floors.slice(0, 1)) for (const z of fl.zones) {
    const no = of.get(z);
    if (no) nos.add(no); else if (BLOCK_TONE[z.block]) kinds.add(z.block);
  }
  const list = [...nos].sort((a, b) => a - b), sw = c => `<i style="background:${c}"></i>`;
  const homeItems = list.length <= KEY_HOMES ? list.map(no => { const x = homes.get(no); return `<span>${sw(homeColour(no))}U${no} · ${h(bedBath(x.block))} · ${Math.round(x.m2)} m²${x.accessible ? " · accessible" : ""}</span>`; })
    : [`<span><i style="background:linear-gradient(90deg, ${HOME_COLOURS.join(", ")})"></i>${list.length} homes, U${list[0]} to U${list[list.length - 1]}, each in its colour</span>`];
  const items = homeItems.concat([...kinds].map(k => `<span>${sw(BLOCK_TONE[k])}${h(BLOCK_WORD[k] || k)}</span>`));
  return items.length ? `<p class="fig-legend">${items.join("")}${three ? "" : `<span class="cont">the ground floor; the 3D view stacks every floor</span>`}</p>` : "";
}

const frontFaceWords = ff => ff.street ? ff.street : (ff.side ? `the ${ff.side} side` : (ff.edge != null ? `lot edge ${ff.edge}` : "the chosen face"));

const ANCHOR_NAMES = [["front-left", "Front, left"], ["front", "Front, centred"], ["front-right", "Front, right"], ["left", "Left, middle"], ["centre", "Centred"], ["right", "Right, middle"], ["rear-left", "Rear, left"], ["rear", "Rear, centred"], ["rear-right", "Rear, right"]];

const mass = { open: false, busy: false };

/* The architect's placement of the mass and the choice of front face (16 Nov 2026): a fold under FIG 01's head.
   The mass goes against a side or corner of the plate box (the envelope's largest rectangle), shifted and turned a
   quarter; the front face is one of the streets that adjoin the lot, or a side of it. The engine rebuilds the
   massing and the sheets from the choice; the option (massing) and the site (front_face) carry it. */
function massTools(m) {
  if (state.mode !== "architect" || !state.option || !state.site) return "";
  const pm = m.masses.find(x => x.name === "proposed") || {};
  const pl = pm.placement || {};
  const cur = Object.assign({ anchor: pl.anchor || (pm.at_street_corner === "right" ? "front-right" : "front-left"), dx_m: pl.dx_m || 0, dy_m: pl.dy_m || 0, rotate: !!pl.rotate }, state.option.massing || {});
  const roads = [...new Set(((state.site.osm || {}).roads || []).map(r => r.name).filter(Boolean))].sort();
  const ff = state.site.front_face || null;
  const ffVal = ff ? (ff.street ? `street:${ff.street}` : ff.side ? `side:${ff.side}` : ff.edge != null ? `edge:${ff.edge}` : "") : "";
  const corners = m.lot.corners || null;
  const box = m.envelope.box || {};
  return `<details class="mass-tools"${mass.open ? " open" : ""}><summary>Place the mass and choose the front <span class="cont">· ${h(ANCHOR_NAMES.find(([k]) => k === cur.anchor)?.[1] || cur.anchor)}${cur.dx_m || cur.dy_m ? `, shifted ${h(cur.dx_m)} / ${h(cur.dy_m)} m` : ""}${cur.rotate ? ", turned a quarter" : ""}${cur.angle_deg ? `, turned ${h(cur.angle_deg)}°` : ""}${pl.clamped ? " · held inside the envelope" : ""}</span></summary>
    <div class="mass-row">
      <div class="mass-anchor" role="group" aria-label="Where the mass stands in the plate box">${ANCHOR_NAMES.map(([k, l]) => `<button type="button" class="segbtn" data-anchor="${k}" aria-pressed="${cur.anchor === k}" title="${h(l)}"><span class="sr-only">${h(l)}</span></button>`).join("")}</div>
      <!-- each control is named by its visible label, the longer sense said as its description (24 Nov 2026: the
           aria-labels replaced "Across (m)" with words a voice user could not see to say) -->
      <span class="sr-only" id="mass-dx-d">shifts the mass along the frontage</span><span class="sr-only" id="mass-dy-d">shifts the mass into the lot</span>
      <span class="sr-only" id="mass-angle-d">turns the mass on the lot, counter-clockwise; a corner past the setback envelope is said, not moved back</span><span class="sr-only" id="mass-front-d">which face of the lot is the street side</span>
      <label class="field inline"><span class="label">Across (m)</span><input type="number" step="0.5" id="mass-dx" value="${h(cur.dx_m)}" aria-describedby="mass-dx-d"></label>
      <label class="field inline"><span class="label">Back (m)</span><input type="number" step="0.5" id="mass-dy" value="${h(cur.dy_m)}" aria-describedby="mass-dy-d"></label>
      <label class="ed-acc"><input type="checkbox" id="mass-rotate"${cur.rotate ? " checked" : ""}> turn a quarter</label>
      <label class="field inline"><span class="label">Turn (°)</span><input type="number" step="1" min="-180" max="180" id="mass-angle" value="${h(cur.angle_deg || 0)}" aria-describedby="mass-angle-d" title="Turn the mass on the lot by any angle, counter-clockwise; a corner past the setback envelope is said, not moved back"></label>
      <label class="field inline"><span class="label">Front</span><select id="mass-front" aria-describedby="mass-front-d">
        <option value=""${ffVal === "" ? " selected" : ""}>as found (${h((state.site.context && state.site.context.street && state.site.context.street.name) || "the lookup's street")})</option>
        ${roads.map(r => `<option value="street:${h(r)}"${ffVal === `street:${r}` ? " selected" : ""}>${h(r)}</option>`).join("")}
        ${["front", "rear", "left", "right"].map(s => `<option value="side:${s}"${ffVal === `side:${s}` ? " selected" : ""}>the ${s} side as drawn</option>`).join("")}
        ${corners ? corners.map((c, i) => `<option value="edge:${i}"${ffVal === `edge:${i}` ? " selected" : ""}>lot edge ${i} (${h(Math.round(Math.hypot(corners[(i + 1) % corners.length][0] - c[0], corners[(i + 1) % corners.length][1] - c[1]) * 10) / 10)} m)</option>`).join("") : ""}
      </select></label>
      <button type="button" class="btn btn-small btn-primary" id="mass-apply"${mass.busy ? " disabled" : ""}>${mass.busy ? "Rebuilding…" : "Place it"}</button>
      <span class="help">${(box.w ?? m.envelope.width_m) > 0 && (box.d ?? m.envelope.depth_m) > 0 ? `Inside the plate box, ${h(box.w ?? m.envelope.width_m)} × ${h(box.d ?? m.envelope.depth_m)} m; a shift past it is held back and said so.` : "No plate fits on the lot as fronted: the yards leave nothing to place the mass in."} The front sets the yards and turns the lot; the sheets follow. Run the rules to make the memo from it.</span>
    </div>
  </details>`;
}

function wireMassTools(fig, run, redraw) {
  const box = $(".mass-tools", fig);
  if (!box) return;
  box.addEventListener("toggle", () => { mass.open = box.open; });
  $$("[data-anchor]", box).forEach(b => b.addEventListener("click", () => { $$("[data-anchor]", box).forEach(x => x.setAttribute("aria-pressed", String(x === b))); }));
  $("#mass-apply", box).addEventListener("click", async () => {
    if (mass.busy || !state.option || !state.site) return;
    const anchor = ($('[data-anchor][aria-pressed="true"]', box) || {}).dataset?.anchor || "front-left";
    const spec = { anchor, dx_m: Number($("#mass-dx", box).value) || 0, dy_m: Number($("#mass-dy", box).value) || 0, rotate: $("#mass-rotate", box).checked };
    const fv = $("#mass-front", box).value;
    const before = JSON.stringify(state.site.front_face || null);
    if (!fv) delete state.site.front_face;
    else if (fv.startsWith("street:")) state.site.front_face = { street: fv.slice(7) };
    else if (fv.startsWith("side:")) state.site.front_face = { side: fv.slice(5) };
    else if (fv.startsWith("edge:")) state.site.front_face = { edge: Number(fv.slice(5)) };
    const frontChanged = JSON.stringify(state.site.front_face || null) !== before;
    // the plate's own dimensions (set in the block editor) stay; the angle is this control's as well
    const was = state.option.massing || {}, angle = Number($("#mass-angle", box).value) || 0;
    if (was.width_m > 0 && was.depth_m > 0) Object.assign(spec, { width_m: was.width_m, depth_m: was.depth_m });
    if (angle) spec.angle_deg = Math.max(-180, Math.min(180, angle));
    state.option.massing = spec;
    state.optionDirty = true; $("#option-dirty").hidden = false;
    if (frontChanged) { state.siteDirty = true; $("#site-dirty").hidden = false; }
    mass.busy = true; mass.open = true; redraw();
    try {
      const res = await postJSON("/api/layout", { site: state.site, option: state.option, as_of: $("#as-of").value || todayISO() });
      run.massing = res.massing; run.layout = res.layout; run.sheets = res.sheets;
      if (run.ledger && run.ledger.inputs) { run.ledger.inputs.site = JSON.parse(JSON.stringify(state.site)); run.ledger.inputs.option = JSON.parse(JSON.stringify(state.option)); }
      mass.busy = false;
      refreshSummary("option"); if (frontChanged) refreshSummary("site");
      markStale("the massing placement");
      rerenderFigures(run);
      const pm = run.massing.masses.find(x => x.name === "proposed") || {};
      const warn = (run.massing.warnings || []).filter(w => /moved|turned plate|front|past the setback/i.test(w));
      setStatus(`The mass stands ${ANCHOR_NAMES.find(([k]) => k === anchor)?.[1].toLowerCase() || anchor}${spec.rotate ? ", turned a quarter" : ""}${spec.angle_deg ? `, turned ${spec.angle_deg}°` : ""}: plate ${pm.plate_width_m} × ${pm.plate_depth_m} m${frontChanged ? `; the front is ${state.site.front_face ? frontFaceWords(state.site.front_face) : "as found"} and the lot is turned to it` : ""}.${warn.length ? ` ${warn[0]}` : ""} The sheets follow; Run the rules makes the memo from it.`, warn.length ? "info" : "ok");
    } catch (e) {
      mass.busy = false; redraw();
      toast(`Could not place the mass: ${e.message}`, true);
    }
  });
}

let figWatch = null;   // the ResizeObserver that refits the drawings' labels when their cards change width
let refit = null;      // the memo on screen's fit, for refitFigures

/* Brings an element's top just under the bars and the memo's tab strip, where every jump lands (26 Nov 2026: a fixed
   120 px left the plans' head under the strip). */
export function scrollUnderBars(el) {
  if (!el || !el.getClientRects().length) return;
  const css = getComputedStyle(document.documentElement), px = k => parseFloat(css.getPropertyValue(k)) || 0;
  const y = el.getBoundingClientRect().top + scrollY - (px("--bars-h") + px("--tabs-h") + 8);
  scrollTo({ top: Math.max(0, y), behavior: "auto" });
}

/* The drawings measure their labels against their card's width, which is 0 while the Drawings tab is hidden (26 Nov
   2026, memo/tabs.js): the tab calls this when it is shown. */
export function refitFigures() { if (refit && $("#fig-01")) refit(); }

export function wireFigures(run) {
  wireSheets();
  const fig = $("#fig-01");
  refit = null;
  if (!fig || !run.massing) return;
  const m = run.massing;
  const ctx = siteContext(run.ledger && run.ledger.inputs && run.ledger.inputs.site, m);
  const fit = () => {
    const body = $(".fig-body", fig);
    if (body) VIEW3D.fs = fitLabels(body, fs => (VIEW3D.mode === "3d" ? fig3d(m, ctx, VIEW3D.az, VIEW3D.el, fs) : figPlan(m, ctx, fs)));
    // FIG 02 cuts the program where FIG 01's Program switch asks for it, and always for the homes board's people (their
    // Section sits beside their homes), and its key says so
    const sec = $("#fig-02"), program = (VIEW3D.program || homesView(run)) && run.layout ? run.layout : null;
    if (sec) fitLabels(sec, fs => figSection(m, fs, ctx, program));
    const pk = $("#fig-02-program");
    if (pk) pk.hidden = !program;
    wireOrbit($(".fig3d svg", fig), VIEW3D, (az, el) => fig3d(m, ctx, az, el, VIEW3D.fs));
    // the group's own 3D in Homes and drawings
    const h3 = $("#fig-homes3d");
    if (h3) {
      HOMES3D.fs = fitLabels(h3, fs => homes3dSvg(m, ctx, fs));
      wireOrbit($("svg", h3), HOMES3D, (az, el) => homes3dSvg(m, ctx, HOMES3D.fs));
    }
    if (bnd.open) loaded.boundary.wireBoundaryCanvas(fig, redraw);   // open means its module is in
  };
  const redraw = () => { fig.innerHTML = figOne(m, ctx); wireFigures(run); };
  wireBoundary(fig, run, redraw);
  wireMassTools(fig, run, redraw);
  for (const [id, key] of [["#fig-shadows", "shadows"], ["#fig-program", "program"]]) {
    const t = $(id, fig);
    if (t) t.addEventListener("click", () => { VIEW3D[key] = !VIEW3D[key]; redraw(); const again = $(id, $("#fig-01")); if (again) again.focus(); });
  }
  $$(".segbtn", fig).forEach(b => b.addEventListener("click", () => {
    if (VIEW3D.mode === b.dataset.view) return;
    VIEW3D.mode = b.dataset.view;
    if (bnd.open) { bnd.open = false; bnd.ring = null; bnd.sel = null; }   // the editor is a plan tool
    redraw();
    const now = $(`.segbtn[data-view="${VIEW3D.mode}"]`, fig);
    if (now) now.focus();
  }));

  // an axonometric turns under a drag (one redraw per frame) or the arrow keys. Its box keeps the size it was first
  // drawn at: a turn or a tilt changes only the viewBox, which the box fits by scaling (meet), so the figure and the
  // page below it never move. A change of the card's width redraws it and measures the box again. `view` holds its
  // azimuth and tilt (FIG 01's VIEW3D, the group's HOMES3D); `draw(az, el)` makes it again.
  function wireOrbit(svg, view, draw) {
    if (!svg) return;
    const boxH = Math.round(svg.getBoundingClientRect().height);
    if (boxH > 0) { svg.style.width = "100%"; svg.style.height = `${boxH}px`; }
    const turn = (daz, del) => {
      view.az = (view.az + daz) % 360;
      view.el = Math.max(8, Math.min(80, view.el + del));
      const fresh = document.createElement("div"); fresh.innerHTML = draw(view.az, view.el);
      svg.innerHTML = fresh.firstElementChild.innerHTML;
      svg.setAttribute("viewBox", fresh.firstElementChild.getAttribute("viewBox"));
    };
    let drag = null, pending = [0, 0], raf = 0;
    const flush = () => { raf = 0; if (pending[0] || pending[1]) { turn(pending[0], pending[1]); pending = [0, 0]; } };
    const stop = () => { drag = null; };
    svg.addEventListener("pointerdown", e => {
      if (e.button > 0) return;
      drag = { x: e.clientX, y: e.clientY };
      svg.setPointerCapture(e.pointerId);
      svg.focus({ preventScroll: true });
      e.preventDefault();
    });
    svg.addEventListener("pointermove", e => {
      if (!drag) return;
      pending[0] += (e.clientX - drag.x) * 0.5;
      pending[1] += (e.clientY - drag.y) * 0.4;
      drag = { x: e.clientX, y: e.clientY };
      if (!raf) raf = requestAnimationFrame(flush);
    });
    for (const ev of ["pointerup", "pointercancel", "lostpointercapture"]) svg.addEventListener(ev, stop);
    window.addEventListener("blur", stop, { once: true });
    svg.addEventListener("keydown", e => {
      const k = { ArrowLeft: [-6, 0], ArrowRight: [6, 0], ArrowUp: [0, 4], ArrowDown: [0, -4] }[e.key];
      if (k) { e.preventDefault(); turn(k[0], k[1]); }
    });
  }

  refit = fit;
  fit();
  // refit when the cards change width: a window resize, the inputs hidden or shown, the wide two-column layout, the
  // Drawings tab shown
  if (figWatch) figWatch.disconnect();
  const figures = $(".figures");
  if (figures && "ResizeObserver" in window) {
    let w = Math.round(figures.getBoundingClientRect().width), raf = 0;
    figWatch = new ResizeObserver(entries => {
      const nw = Math.round(entries[0].contentRect.width);
      if (Math.abs(nw - w) < 4) return;
      w = nw;
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(fit);
    });
    figWatch.observe(figures);
  }
}

/* How a mass's floor area is made, in words: one plate times its storeys, or a tower's podium and tower plates each
   times theirs (25 Nov 2026: "plate 1,750 m² × 18 = 15,000 m²" on a tower whose upper 15 floors are 650 m²). */
export function plateWords(x) {
  if (x.tower && x.podium_storeys) {
    const P = Number(x.podium_storeys), S = Number(x.storeys);
    return `podium ${fmtNum(x.plate_area_m2)} m² × ${P} + tower ${fmtNum(x.tower.area_m2)} m² × ${S - P}`;
  }
  if (x.tower) return `tower plate ${fmtNum(x.tower.area_m2)} m² × ${x.storeys}`;
  // more than one building, or a stepped mass (8 Dec 2026, an architects' panel: the caption read the first building's
  // plate, or the base plate times every storey, beside a total that was neither): each building, or each tier
  if (Array.isArray(x.buildings) && x.buildings.length > 1) {
    const names = x.buildings.map(b => String(b.name || "").toLowerCase());
    return x.gfa_from ? `${h(names.join(" and "))}, the design's stated gross area`
      : x.buildings.map((b, i) => `${h(names[i])} ${fmtNum(b.plate_area_m2)} m² × ${h(b.storeys)}`).join(" + ");
  }
  if (Array.isArray(x.tiers) && x.tiers.length > 1 && x.plates_m2 != null)
    return x.tiers.map(t => `${fmtNum(Math.round(t.width_m * t.depth_m * 10) / 10)} m² × ${h(t.storeys)}`).join(" + ");
  return `plate ${fmtNum(x.plate_area_m2)} m² × ${x.storeys}`;
}

/* One mass in words. Where no plate fits it says so instead of "plate 0 m² × 3 = 0 m² (FSR 0.00)" (20 Nov 2026). */
export function massLine(x) {
  if (!(x.plate_area_m2 > 0)) return `<b>${h(x.label)}</b>: no plate fits on the lot as fronted.`;
  return `<b>${h(x.label)}</b>: ${plateWords(x)} = ${fmtNum(x.gfa_m2)} m² (${x.fsr == null && x.fsr_excluded ? `allowable in zoned FSR, ${h(x.fsr_excluded)}` : `FSR ${Number(x.fsr).toFixed(2)}`}), ${h(x.height_m)} m high.`;
}

/* FIG 01's caption and FIG 02's, two or three short lines each with the figures that matter in ink (20 Nov 2026: four
   to six grey lines with the numbers buried, and two near-identical notes about the lot's area on 375 Glen Drive). */
const yd = v => (Number(v) || 0).toFixed(1);
/* The yards in a few words; where the architect set the lot's edges (site.lot_edges), each street, the lane and the
   sides left over, with the yard each takes (massing's envelope.yards_m). */
export function yardWords(env) {
  const sb = env.setbacks_m || {}, ym = env.yards_m, sides = env.sides || {};
  if (!ym) return sb.front === sb.rear && sb.rear === sb.side ? `yards of ${yd(sb.front)} m all round` : `yards front ${yd(sb.front)}, rear ${yd(sb.rear)}, sides ${yd(sb.side)} m`;
  const streets = ["front", "left", "right", "rear"].filter(s => s === "front" || sides[s] === "street");
  const lane = ["rear", "left", "right"].find(s => sides[s] === "lane");
  const rest = ["left", "right", "rear"].filter(s => !streets.includes(s) && s !== lane);
  const and = xs => (xs.length > 1 ? `${xs.slice(0, -1).join(", ")} and ${xs[xs.length - 1]}` : xs[0]);
  const parts = [streets.length > 1 ? `streets on the ${and(streets)} ${yd(ym.front)}` : `front ${yd(ym.front)}`];
  if (lane) parts.push(`the lane ${lane === "rear" ? "behind" : `on the ${lane}`} ${yd(ym[lane])}`);
  for (const s of rest) parts.push(`${s === "rear" ? "rear" : `${s} side`} ${yd(ym[s])}`);
  return `yards ${parts.join(", ")} m`;
}

function planCaption(m, ctx) {
  const lot = m.lot;
  const plate = m.envelope.width_m > 0 && m.envelope.depth_m > 0;
  // a building kept on the lot (5 Dec 2026): the plate box keeps its distance from it, and the caption says so
  const gap = m.envelope.clear_of_kept_m, kb = m.envelope.box;
  const room = gap ? (kb && kb.w > 0 && kb.d > 0 ? `<b>${h(fmtNum(Math.round(kb.w * 10) / 10))} × ${h(fmtNum(Math.round(kb.d * 10) / 10))} m</b> of plate box ${h(gap)} m clear of the building kept, dotted` : `<b>no plate ${h(gap)} m clear of the building kept</b>`)
    : plate ? `<b>${h(m.envelope.width_m)} × ${h(m.envelope.depth_m)} m</b> ${lot.bbox ? "of plate box, dotted" : "to build on, dashed red"}` : "<b>no plate on the lot as fronted</b>";
  const first = lot.bbox
    ? `<b>Lot ${fmtNum(Math.round(lot.polygon_area_m2 || lot.area_m2))} m²</b>, ${lot.source === "drawn" ? "drawn in the tool" : "the City's parcel"} (${h(String((lot.shape || {}).class || "polygon").replace(/_/g, " "))}, ${h(cornerCount(lot))} corners; equivalent rectangle ${h(lot.frontage_m)} × ${h(lot.depth_m)} m); ${yardWords(m.envelope)} leave ${room}.`
    : `<b>Lot ${h(lot.frontage_m)} × ${h(lot.depth_m)} m, ${fmtNum(lot.area_m2)} m²</b>; ${yardWords(m.envelope)} leave ${room}.`;
  const up = ctx.osm && ctx.osm.bearing != null ? "North up" : "The street at the bottom";
  let context;
  if (ctx.osm) {
    const om = ctx.osm.omitted || [];
    const keptN = (lot.existing || []).length, goneN = om.length - keptN;
    // a laneway house keeps the house and takes the garage or shed down (boundary._laneway_split): said, not "kept"
    const nowWords = !om.length ? ""
      : keptN && goneN > 0 ? `; of the ${om.length} buildings now on the lot, ${keptN === 1 ? "one is" : `${keptN} are`} kept, drawn dashed, and ${goneN === 1 ? "one is" : `${goneN} are`} taken down`
      : `; ${om.length === 1 ? "the building now on the lot" : `the ${om.length} buildings now on the lot`} ${keptN ? "kept, drawn dashed" : "left out"}`;
    context = `Context: ${h(ctx.osm.attribution)}, fetched ${h(ctx.osm.fetched)}${nowWords}.`;
  } else {
    const around = [ctx.street.name + " in front"];
    if (ctx.lane) around.push("a lane behind");
    for (const x of ctx.cross) around.push(`${x.name} to the ${x.side}`);
    context = `Context schematic: ${h(around.join(", "))}.${state.mode === "architect" ? ` <code>python -m ffm context --site sites/${h(m.site_id)}.json</code> draws it from OpenStreetMap.` : ""}`;
  }
  const kept = ctx.trees.filter(t => t.retained).length, gone = ctx.trees.length - kept, tr = m.trees;
  const trees = ctx.trees.length || tr
    ? ` Trees: ${ctx.trees.length ? `${kept} kept, ${gone} to remove (×)${ctx.schematic ? ", placed schematically" : ""}` : ""}${tr ? `${ctx.trees.length ? "; " : ""}Schedule C asks <b>${h(tr.required)}</b>, the plan leaves <b>${h(tr.after)}</b>` : ""}.`
    : "";
  return `${first} ${up}; A–A is the section, FIG 02. ${context}${trees}`;
}

/* The lot's area against the recorded site area, said once, under the plan (it was a warning under the section as
   well, twice over on 375 Glen Drive). */
const LOT_AREA_WARNING = /not a clean rectangle|lot polygon measures/i;
function lotAreaNote(m) {
  const lot = m.lot, rec = Number(lot.area_m2), poly = Number(lot.polygon_area_m2);
  if (lot.bbox && poly && rec && Math.abs(poly - rec) / rec > 0.05) {
    const noun = lot.source === "drawn" ? "lot as drawn" : "City's parcel";
    return `The ${noun} measures ${fmtNum(Math.round(poly))} m² against the ${fmtNum(rec)} m² recorded: the plan draws the ${lot.source === "drawn" ? "drawn lot" : "parcel"}, the FSR reads the recorded area. Which is the development site is a question for a person.`;
  }
  const w = (m.warnings || []).find(x => LOT_AREA_WARNING.test(x));
  return w ? String(w).replace(/(\d) x (\d)/g, "$1 × $2") : "";
}

function sectionCaption(m) {
  const pm = m.masses.find(x => x.name === "proposed"), om = m.masses.find(x => x.name === "outright");
  const lim = outrightLimit(m), b = m.policy_benchmark;
  const hm = v => { const r = Math.round(Number(v) * 100) / 100; return Math.abs(r * 10 - Math.round(r * 10)) < 1e-6 ? r.toFixed(1) : r.toFixed(2); };
  const parts = [];
  // the FSR counts a building kept on the lot with the new floor (5 Dec 2026): said, so 160 m² does not read as FSR 0.60
  const kept = om && om.kept_floor_m2 ? ` with the ${fmtNum(Math.round(om.kept_floor_m2))} m² kept` : "";
  // two buildings or more: the storeys of each and the tallest's height, not the first building's alone
  const blds = pm && Array.isArray(pm.buildings) && pm.buildings.length > 1 ? pm.buildings : null;
  const head = !pm ? "" : blds
    ? `${blds.length} buildings, ${h([...new Set(blds.map(b => b.storeys))].join(" and "))} storeys, up to ${hm(Math.max(...blds.map(b => Number(b.height_m) || 0)))} m`
    : `${h(pm.storeys)} storeys, ${hm(pm.height_m)} m`;
  if (pm) parts.push(pm.plate_area_m2 > 0
    ? `<b>Proposed: ${head}</b>, ${plateWords(pm)} = ${fmtNum(pm.gfa_m2)} m², ${pm.fsr == null && pm.fsr_excluded ? `allowable in zoned FSR (${h(pm.fsr_excluded)})` : `FSR ${Number(pm.fsr).toFixed(2)}${kept}`}.`
    : `<b>Proposed: ${h(pm.storeys)} storeys, ${hm(pm.height_m)} m</b>; ${m.envelope && m.envelope.clear_of_kept_m ? "no plate fits clear of the building kept" : "no plate fits on the lot as fronted"}.`);
  // levels below grade (9 Dec 2026, ffm/basement.py): said here, as the section's text is too large to name a 3 m level
  const bs = pm && pm.basement && pm.basement.levels > 0 ? pm.basement : null;
  if (bs) parts.push(`${h(bs.levels)} ${bs.levels === 1 ? "level" : "levels"} below grade, ${hm(bs.depth_m)} m deep, not counted in the FSR.`);
  // the outright mass is no longer drawn in the section (9 Dec 2026, Kai: "too busy... hide the outright envelope"):
  // the caption names the limit's line instead (answer 1 still sets the outright figures beside the proposed)
  if (lim) parts.push(`Outright height limit ${hm(lim)} m.`);
  if (b && b.height_m) parts.push(`Staff benchmark ${hm(b.height_m[0])} to ${hm(b.height_m[1])} m, about FSR ${h(b.fsr)} (<code>${h(b.rule_id)}</code>).`);
  return parts.join(" ");
}

export function renderFigures(run) {
  const m = run.massing;
  const out = [];
  if (m) {
    const ctx = siteContext(run.ledger && run.ledger.inputs && run.ledger.inputs.site, m);
    const lotNote = lotAreaNote(m);
    out.push(`<figure class="card figure" data-fig="plan">
      <div id="fig-01">${figOne(m, ctx)}</div>
      <div class="legend"><span><i class="fig-proposed"></i>proposed</span><span class="leg-outright"><i class="fig-outright"></i>outright, dashed over it</span><span><i class="fig-lot"></i>property line</span><span><i class="fig-env"></i>setback line</span><span><i class="fig-tree"></i>tree</span><span><i class="fig-building"></i>building</span><span><i class="fig-context"></i>road</span></div>
      <figcaption>${planCaption(m, ctx)}</figcaption>
      ${lotNote ? `<p class="note">${h(lotNote)}</p>` : ""}
    </figure>`);
    const bench = m.policy_benchmark;
    // the engine's notes the section bears on; the lot's area is said under the plan, and a height that adds nothing
    // over its storeys ("the extra 0.0 m") is no note
    const notes = (m.warnings || []).filter(w => !LOT_AREA_WARNING.test(w) && !/extra 0\.0 m/.test(w));
    out.push(`<figure class="card figure" data-fig="section">
      <div class="eyebrow">FIG 02 · Section A–A through the lot</div>
      <div class="fig-section" id="fig-02">${figSection(m, null, ctx, (VIEW3D.program || homesView(run)) && run.layout ? run.layout : null)}</div>
      <div class="legend"><span><i class="fig-proposed"></i>proposed</span><span id="fig-02-program"${(VIEW3D.program || homesView(run)) && run.layout ? "" : " hidden"}><i style="background:linear-gradient(90deg, ${HOME_COLOURS.join(", ")})"></i>each home cut, in its colour and number</span>${outrightLimit(m) ? `<span><i class="fig-limit"></i>outright limit</span>` : ""}${bench && bench.height_m ? `<span><i class="fig-bench"></i>staff benchmark</span>` : ""}<span><i class="fig-env"></i>setback line</span></div>
      <figcaption>${sectionCaption(m)}</figcaption>
      ${notes.map(w => `<p class="note">${h(String(w).replace(/(\d) x (\d)/g, "$1 × $2"))}</p>`).join("")}
    </figure>`);
    if (homesView(run)) out.push(`<figure class="card figure" data-fig="homes3d">
      <div class="eyebrow">The homes in 3D</div>
      <div class="fig-body fig3d" id="fig-homes3d">${homes3dSvg(m, ctx)}</div>
      ${programKey(m, true)}
      <p class="fig-hint">Each home in its colour, its number on its walls, as the homes board numbers it. Drag sideways to turn it; the arrow keys turn and tilt it.</p>
    </figure>`);
  } else if (run.massing_note) {
    out.push(`<div class="card figure"><div class="eyebrow">Massing</div><p class="note">${h(run.massing_note)}</p></div>`);
  }
  let n = m ? 3 : 1;
  if (run.layout && run.sheets) { out.push(...renderSheets(run, n)); n += 4; }
  const r = run.revit;
  if (r && r.sheet_png) out.push(figSheet(run, n));
  return `<aside class="figures">${out.join("")}</aside>`;
}

/* The architect's sheets, drawn by the engine from the option: the plans by program with an axon of the same
   floors on a tab, the stacking, the elevations and the code site plan. Every one carries the stamp. */
function renderSheets(run, n0) {
  const L = run.layout, S = run.sheets;
  // a re-rendered memo redraws this figure, so an open editor is put away; in architect mode it comes back on the
  // floor it was on (23 Nov 2026: after Apply and Run the rules the architect had to reopen it and find the floor again)
  editor.resume = editor.open && state.mode === "architect" ? { level: editor.level, building: editor.building } : null;
  editor.open = false;
  editor.result = null;  // and the floor picker reads this run's layout until the editor has checked a placement
  if (planBuilding != null && !everyBuilding(L).some(o => buildingKey(o) === planBuilding)) planBuilding = null;
  if (planFloor != null && !everyBuilding(L).some(o => o.floors[planFloor])) planFloor = null;
  const fig = k => `FIG ${String(k).padStart(2, "0")}`;
  const proposed = ((run.massing || {}).masses || []).find(m => m.name === "proposed") || {};
  const nBuildings = (proposed.buildings || []).length;
  const rules = (L.adjacencies || []).filter(c => c.status !== "info");
  const prog = (L.program || []).map(b => `${b.count > 1 ? `${b.count} ` : ""}${b.label.toLowerCase()} ${fmtNum(Math.round(b.area_m2))} m²`).join(", ");
  const short = (L.shortfall || []).length ? ` Did not fit: ${L.shortfall.map(s => `${s.units ? `${s.units} ` : ""}${s.label.toLowerCase()} (${fmtNum(Math.round(s.area_m2))} m²)`).join("; ")}; more storeys, a larger plate or a smaller program.` : "";
  const out = [];
  const broken = (L.geometry || []).map(g => `<li>${pill("fail")}<span><span class="title">broken:</span> <span class="cont">${h(g.note)}.</span></span></li>`).join("");
  // the plans and the stacking are the architect's working drawings. Every layout shows them, stamped as a first layout
  // until the architect marks the memo issued back to the manager (24 Nov 2026: they were hidden from the manager and
  // the reader until then, while answer 3 cited "70 of 105 homes fit the plate" and the PDF printed them; Kai's rule of
  // 15 Nov 2026, that the plans are the architect's to check, is kept by the stamp)
  // (8 Dec 2026, Kai: "user would be architect") the architect reading it is the one who checks it: theirs says so, and
  // a plan they placed by hand carries no stamp; the other roles keep the line (CSS picks by data-mode, so a mode
  // switch needs no redraw)
  const stamp = `<span class="layout-stamp" data-for="others">First layout from the rules · not yet checked by the architect</span>${L.edited ? "" : `<span class="layout-stamp" data-for="architect">First layout from the rules · yours to check and edit</span>`}`;
  out.push(`<figure class="card figure sheet layout-sheet" data-sheet="plans">
    <div class="fig-head"><div class="eyebrow">${fig(n0)} · Plans by program${L.edited ? ' <span class="cont">· placed by hand</span>' : ""}</div>${stamp}
      <div class="fig-tools"><div class="seg" role="group" aria-label="Plans or axonometric"><button type="button" class="segbtn" data-sheet-view="plans" aria-pressed="true">Plan</button><button type="button" class="segbtn" data-sheet-view="axon" aria-pressed="false">Axon</button></div></div></div>
    <div class="sheet-body" data-view="plans">
      <div class="seg plans-floors" role="group" aria-label="Which floor plan to show">${planFloorButtons(L)}</div>
      <div class="plans-overview"${planFloor == null ? "" : " hidden"}>${S.plans || ""}</div>
      <div class="plans-floor"${planFloor == null ? " hidden" : ""}>${planFloor == null ? "" : floorPlanHtml(pickedLayout(L), planFloor, everyBuilding(L))}</div>
    </div>
    <div class="sheet-body" data-view="axon" hidden>${laneAxon(run) || S.axon || ""}</div>
    <div class="sheet-editor" id="sheet-editor" hidden></div>
    <figcaption><b>${h(L.units_placed)} of ${h(L.units_total)} units</b> on ${h(L.floors.length)} floors of ${h(L.plate.width_m)} × ${h(L.plate.depth_m)} m; ${L.plate.arrangement === "point" ? `a point tower, the homes round a corridor ringing the core, ${h(L.plate.unit_depth_m)} m deep in front and behind and ${h(L.plate.side_depth_m)} m beside` : L.plate.arrangement === "walkup" ? `a walk-up: one stair on the street side and no elevator, every home the plate's full depth (one exit taken for a small floor, a placeholder until the code's own clauses are in the rules)` : L.plate.arrangement === "ground_oriented" ? `homes with their own doors, no corridor, core or lift${L.buildings && L.buildings.length > 1 ? `; ${L.buildings.map(b => `${b.name.toLowerCase()} ${b.units_placed} of ${b.units_total}`).join(", ")}` : ""}` : L.plate.arrangement === "ends" ? `the homes across the plate at its street end and its lane end, ${h(L.plate.unit_depth_m)} m deep, two exit stairs and the elevator between them` :`${L.plate.double_loaded ? "a double-loaded corridor" : "single-loaded, the depth is the limit"}, units ${h(L.plate.unit_depth_m)} m deep`}. Program: ${h(prog)}.${h(short)}${L.edited ? " Placed by hand in the block editor and re-checked by the engine; the option carries the placement, so a run reproduces it." : ""}</figcaption>
    <ul class="finding-list sheet-rules">${broken}${rules.map(c => `<li>${pill(c.status)}<span><span class="title">${h(c.block.replace(/_/g, " "))}:</span> <span class="cont">${h(c.rule)}. ${h(c.note ? c.note[0].toUpperCase() + c.note.slice(1) : "")}</span></span></li>`).join("")}</ul>
    ${egressHtml(L.egress)}
  </figure>`);
  // the bubble plans (9 Dec 2026, Kai: "show approximate bubble program floor plans in the drawings tab"): the architect's
  // Drawings switch shows them (CSS hides them elsewhere), unnumbered so the figures after keep their numbers
  const bm = run.massing, bctx = bm && bm.lot ? siteContext(run.ledger && run.ledger.inputs && run.ledger.inputs.site, bm) : null;
  const bBearing = bctx && bctx.osm && bctx.osm.bearing != null ? bctx.osm.bearing - ((L.plate || {}).angle_deg || 0) : null;
  out.push(`<figure class="card figure sheet" data-sheet="bubbles"><div class="fig-head"><div class="eyebrow">Bubble plans · approximate</div></div>
    <div class="sheet-body">${bubblePlansHtml(everyBuilding(L), { bearing: bBearing })}</div>
    <figcaption>Each floor where the first plans place it, every home drawn with its rooms as bubbles: the living room and every bedroom on a window, drawn in the outside wall (a corner home's bedrooms on either of its outside walls), the kitchen behind the living room, the bath, storage and the entry hall behind the bedrooms with the entry on the corridor, and in a deep home a den inside; the home's kind and area in its living room. Shared rooms are drawn the same way; the corridor, cores and services are one bubble each. A dot and a stroke where a home or a space opens off the corridor or the core. Floors laid out alike are drawn once. The places and areas are the plans'; the rooms are a diagram, not a design.</figcaption></figure>`);
  out.push(`<figure class="card figure sheet layout-sheet" data-sheet="stacking"><div class="fig-head"><div class="eyebrow">${fig(n0 + 1)} · Stacking</div>${stamp}</div><div class="sheet-body">${S.stacking || ""}</div>
    <figcaption>One bar per floor, top first; each segment the share of the plate a block takes. Core and corridor are the same on every floor; what is left after the units is spare, dashed.</figcaption></figure>`);
  out.push(`<figure class="card figure sheet" data-sheet="elevations"><div class="eyebrow">${fig(n0 + 2)} · Preliminary elevations</div><div class="sheet-body">${S.elevations || ""}</div>
    <figcaption>Storeys × floor to floor; one window per unit on its side as the rhythm, the ground floor glazed where the non-residential space is; the outright height dashed grey${run.massing && run.massing.policy_benchmark && run.massing.policy_benchmark.height_m ? ", the staff benchmark amber" : ""}. A placeholder for the elevation study, not a design.</figcaption></figure>`);
  out.push(`<figure class="card figure sheet" data-sheet="site"><div class="eyebrow">${fig(n0 + 3)} · Code site plan</div><div class="sheet-body">${S["site-plan"] || ""}</div>
    <figcaption>The lot within its property line, the setback line dashed red over the buildings, the yards dimensioned along the foot and the right, ${nBuildings > 1 ? "every building's footprint blue under its name" : "the footprint blue"}, tree protection barriers where the survey gives positions; the table reads FSR, height, coverage and yards against the schedule where the stack has one.</figcaption></figure>`);
  return out;
}

/* The floor picker on Plans by program (17 Nov 2026): the engine's sheet draws the ground, a typical and the top
   floor; the architect picks any floor and its plan is drawn here from the same layout record (`layout.floors`),
   to the same conventions: metres, the street at the bottom, the blocks in their tones, the exits read beside the
   title. The block editor's checks redraw it (`refreshPlanFloor`). */
let planFloor = null;   // null: the sheet's overview; else the level shown
let planBuilding = null;   // the building whose floor is shown (its key), where the form has more than one

const PLAN_TONE = { studio: "#dbe9f8", one_bed: "#b9d4f0", two_bed: "#8fb8e3", three_bed_plus: "#6b9fd4", four_bed: "#4f87c2", corridor: "#f4f4f2", core: "#c9c9c5", services: "#e2e2df", amenity: "#f6e7c1", non_residential: "#f0cf9a", other: "#e6dfd0", spare: "#ffffff", design_space: "#d9e6d2", commercial: "#f3c9b5", void: "#ffffff" };
const PLAN_SHORT = { studio: "st", one_bed: "1b", two_bed: "2b", three_bed_plus: "3b", four_bed: "4b", corridor: "corridor", core: "core", services: "services", amenity: "amenity", non_residential: "non-res", spare: "", design_space: "design space", commercial: "commercial", void: "open" };
const PLAN_UNITS = [["four_bed", "four-bedroom"], ["three_bed_plus", "three-bedroom"], ["two_bed", "two-bedroom"], ["one_bed", "one-bedroom"], ["studio", "studio"]];
const planLayout = run => editor.result || run.layout;
const floorShort = lv => lv === 0 ? "Ground" : `L${lv + 1}`;

/* Every building's layout, front first (8 Dec 2026: an R1-1 courtyard or side-by-side form has a layout a building;
   the one in hand carries the others). One building: the layout alone. */
const everyBuilding = L => {
  const others = (L.others || []).filter(o => o && o.plate && o.floors);
  if (!others.length) return [L];
  return [L, ...others].sort((a, b) => ((a.building || {}).index || 0) - ((b.building || {}).index || 0));
};
const buildingKey = L => (L.building && L.building.key != null) ? String(L.building.key) : "";
const buildingShort = name => String(name || "").replace(/ building$/i, "").replace(/\s*\(.*\)$/, "");
function pickedLayout(L) {
  const all = everyBuilding(L);
  return (planBuilding != null && all.find(o => buildingKey(o) === planBuilding)) || all[0];
}

/* The floor buttons. A form of several buildings (an R1-1 courtyard or two side by side) has one button a level, and
   that floor of every building is drawn on one plan (8 Dec 2026, Kai: "show the front and rear units together in one
   plan together when using courtyard configurations"). */
function planFloorButtons(L) {
  const all = everyBuilding(L), many = all.length > 1;
  const levels = Math.max(...all.map(B => B.floors.length));
  const name = lv => (all.find(B => B.floors[lv]) || all[0]).floors[lv].name;
  return `<button type="button" class="segbtn" data-plan-floor="" aria-pressed="${planFloor == null}" title="The sheet: the ground, a typical and the top floor${many ? " of every building" : ""}">Overview</button>`
    + Array.from({ length: levels }, (_, lv) => `<button type="button" class="segbtn" data-plan-floor="${lv}" aria-pressed="${planFloor === lv}" title="${h(many ? `${name(lv)} of every building` : name(lv))}">${h(floorShort(lv))}</button>`).join("");
}

/* A point of a w × h drawing in the page's frame once turned by `a` (turnFrame's translate and rotate). */
function turnedPt(x, y, w, h, a, frame) {
  const t = a * Math.PI / 180, cx = w / 2, cy = h / 2, c = Math.cos(t), s = Math.sin(t);
  return [(frame.W - w) / 2 + cx + (x - cx) * c - (y - cy) * s, (frame.H - h) / 2 + cy + (x - cx) * s + (y - cy) * c];
}

/* Dimension chains on the page's right and bottom (8 Dec 2026, Kai: "always pull dimension lines to right and bottom,
   dimension lines should be thinner"): each building's faces and the gaps between them, a fine line with a slash at
   every face, each length in metres; with more than one length, the overall dimension outside it. `rects` are page
   pixels {x0, y0, x1, y1}; `px` pixels to the metre. */
export function dimChains(rects, px, right, bottom, fs = 10.5) {
  const f = v => v.toFixed(1), ink = "#5f6672";
  const edges = iv => [...new Set(iv.flat().map(v => Math.round(v * 10) / 10))].sort((a, b) => a - b);
  const m = v => `${fmtNum(Math.round(v / px * 10) / 10)} m`;
  const tick = (x, y) => `M${f(x - 3)} ${f(y + 3)}L${f(x + 3)} ${f(y - 3)}`;
  let s = "";
  const run = (es, at, across) => {
    for (let i = 0; i + 1 < es.length; i++) {
      const a = es[i], b = es[i + 1];
      s += across
        ? `<path d="M${f(a)} ${f(at)}H${f(b)}${tick(a, at)}${tick(b, at)}" stroke="${ink}" stroke-width="0.5" fill="none"/>`
          + (b - a > fs * 3.2 ? `<text x="${f((a + b) / 2)}" y="${f(at - 4)}" font-size="${fs}" text-anchor="middle" fill="${ink}">${m(b - a)}</text>` : "")
        : `<path d="M${f(at)} ${f(a)}V${f(b)}${tick(at, a)}${tick(at, b)}" stroke="${ink}" stroke-width="0.5" fill="none"/>`
          + (b - a > fs * 1.6 ? `<text x="${f(at + 7)}" y="${f((a + b) / 2 + fs * 0.35)}" font-size="${fs}" fill="${ink}">${m(b - a)}</text>` : "");
    }
  };
  const xs = edges(rects.map(r => [r.x0, r.x1])), ys = edges(rects.map(r => [r.y0, r.y1]));
  run(xs, bottom, true);
  if (xs.length > 2) run([xs[0], xs[xs.length - 1]], bottom + fs * 2.2, true);
  run(ys, right, false);
  if (ys.length > 2) run([ys[0], ys[ys.length - 1]], right + fs * 5.2, false);
  return s;
}

function floorPlanHtml(L, lv, all = [L]) {
  // every building that has this floor, at its place on the lot; one standing lower is drawn as its roof, dashed
  const many = all.length > 1, B = many ? all : [L];
  const here = B.filter(o => o.floors && o.floors[lv]);
  if (!here.length) return "";
  const P = o => o.plate || {};
  const X0 = Math.min(...B.map(o => P(o).x)), X1 = Math.max(...B.map(o => P(o).x + P(o).width_m));
  const Y0 = Math.min(...B.map(o => P(o).y)), Y1 = Math.max(...B.map(o => P(o).y + P(o).depth_m));
  const Wm = Math.max(X1 - X0, 1), Dm = Math.max(Y1 - Y0, 1);
  // fitted to 760 px across, but no taller than 600: a courtyard pair, 13 m wide and 36 m deep, drew 1,770 px tall
  const M = 34, scale = Math.min((760 - 2 * M) / Wm, (600 - 2 * M - 18) / Dm), W = Wm * scale + 2 * M, H = Dm * scale + 2 * M + 18;
  const f = v => v.toFixed(1);
  const X = x => M + (x - X0) * scale, Y = y => M + (Y1 - y) * scale;
  const zonesOf = fl => fl.zones.map(z => {
    const x = X(z.x), y = Y(z.y + z.d), w = Math.max(1, z.w * scale), d = Math.max(1, z.d * scale);
    const name = z.name ? String(z.name) : z.block === "other" ? String(z.label || "other").toLowerCase() : (PLAN_SHORT[z.block] ?? z.block);
    const two = w > 44 && d > 34 && z.block !== "corridor" && z.block !== "spare";
    return `<rect x="${f(x)}" y="${f(y)}" width="${f(w)}" height="${f(d)}" fill="${PLAN_TONE[z.block] || "#eee"}" stroke="#5f6672" stroke-width="0.8"${z.block === "spare" || z.block === "void" ? ` stroke-dasharray="4 3"` : ""}/>
      ${z.accessible ? `<circle cx="${f(x + 8)}" cy="${f(y + 8)}" r="3.6" fill="#245f9c"/>` : ""}
      ${name && w > 24 && d > 12 ? `<text x="${f(x + w / 2)}" y="${f(y + d / 2 + (two ? -2 : 4))}" font-size="11" text-anchor="middle" fill="#1f2933">${h(name)}</text>` : ""}
      ${two ? `<text x="${f(x + w / 2)}" y="${f(y + d / 2 + 12)}" font-size="9.5" text-anchor="middle" fill="#5f6672">${h(fmtNum(Math.round(z.area_m2 ?? z.w * z.d)))} m²</text>` : ""}`;
  }).join("");
  const box = o => { const p = P(o); return { x: X(p.x), y: Y(p.y + p.depth_m), w: p.width_m * scale, d: p.depth_m * scale }; };
  let body = "";
  for (const o of B) {
    const b = box(o), fl = o.floors && o.floors[lv];
    if (fl) {
      body += `<rect x="${f(b.x)}" y="${f(b.y)}" width="${f(b.w)}" height="${f(b.d)}" fill="#ffffff" stroke="#1f2933" stroke-width="1.2"/>${zonesOf(fl)}<rect x="${f(b.x)}" y="${f(b.y)}" width="${f(b.w)}" height="${f(b.d)}" fill="none" stroke="#1f2933" stroke-width="1.2"/>`;
    } else {
      body += `<rect x="${f(b.x)}" y="${f(b.y)}" width="${f(b.w)}" height="${f(b.d)}" fill="none" stroke="#5f6672" stroke-width="0.8" stroke-dasharray="4 3"/>
        <text x="${f(b.x + b.w / 2)}" y="${f(b.y + b.d / 2 + 4)}" font-size="11" text-anchor="middle" fill="#5f6672">${h(buildingShort((o.building || {}).name) || "building")}: roof, ${h(o.floors.length)} storey${o.floors.length === 1 ? "" : "s"}</text>`;
    }
    if (many) body += `<text x="${f(b.x + 4)}" y="${f(b.y - 5)}" font-size="10.5" font-weight="600" fill="#1f2933">${h((o.building || {}).name || "")}</text>`;
  }
  // the open ground between two buildings one behind the other: the courtyard, named in it
  const rows = [...B].sort((a, b) => P(a).y - P(b).y);
  for (let i = 0; i + 1 < rows.length; i++) {
    const a = P(rows[i]), b = P(rows[i + 1]), gap = b.y - (a.y + a.depth_m);
    if (gap > 0.5 && Math.abs(a.x - b.x) < Math.max(a.width_m, b.width_m)) {
      const x0 = Math.max(a.x, b.x), x1 = Math.min(a.x + a.width_m, b.x + b.width_m);
      body += `<text x="${f(X((x0 + x1) / 2))}" y="${f(Y(a.y + a.depth_m + gap / 2) + 4)}" font-size="11" text-anchor="middle" fill="#5f6672" letter-spacing="0.5">COURTYARD</text>`;
    }
  }
  const front = rows[0], fp = P(front);
  body += `<text x="${f(X(fp.x + fp.width_m / 2))}" y="${f(H - 12)}" font-size="11" text-anchor="middle" fill="#5f6672">street side</text>`;
  const counts = PLAN_UNITS.map(([k, word]) => [here.reduce((n, o) => n + o.floors[lv].zones.filter(z => z.unit === k || (z.unit == null && z.block === k)).length, 0), word]).filter(([c]) => c).map(([c, word]) => `${c} ${word}`).join(", ");
  const spare = here.reduce((n, o) => n + (o.floors[lv].spare_m2 || 0), 0);
  const egs = here.map(o => [o, o.egress && (o.egress.floors || []).find(e => e.level === lv)]).filter(([, e]) => e);
  // project north: the plates square to the page, turned by the quarter turn nearest true north; the arrow is true north
  const ms = (editor.open && editor.massing) || (state.run && state.run.massing);
  const site = ms && ms.lot ? siteContext(state.site, ms) : null, bearing = site && site.osm ? site.osm.bearing : null;
  const plateBearing = bearing == null ? null : bearing - (fp.angle_deg || 0);
  const turn = plateBearing == null ? 0 : projectTurn(plateBearing), frame = turnFrame(W, H, turn);
  // the dimensions on the page's right and bottom, wherever the turn puts the street
  const rects = B.map(o => { const b = box(o), a = turnedPt(b.x, b.y, W, H, turn, frame), c = turnedPt(b.x + b.w, b.y + b.d, W, H, turn, frame);
    return { x0: Math.min(a[0], c[0]), y0: Math.min(a[1], c[1]), x1: Math.max(a[0], c[0]), y1: Math.max(a[1], c[1]) }; });
  const R = Math.max(...rects.map(r => r.x1)), Bt = Math.max(...rects.map(r => r.y1));
  const dimsW = rects.length > 1 ? 118 : 64, dimsH = 54;
  const VW = Math.max(frame.W, R + dimsW), VH = Math.max(frame.H, Bt + dimsH);
  const head = many ? `${h(here.length === B.length ? "Every building" : here.map(o => buildingShort((o.building || {}).name)).join(" and "))} · ${h(here[0].floors[lv].name)}` : h(here[0].floors[lv].name);
  return `<div class="plans-floor-head"><b>${head}</b><span class="cont">${counts ? ` · ${h(counts)}` : " · no units"}${Math.round(spare) >= 1 ? ` · ${h(fmtNum(Math.round(spare)))} m² spare` : ""}</span></div>
    ${egs.map(([o, eg]) => `<div class="help">${pill(eg.status)} ${many ? `${h(buildingShort((o.building || {}).name))}: ` : ""}Exits: ${h(egressLine(eg))}${eg.notes && eg.notes.length ? ` <span class="cont">· ${h(eg.notes[0])}</span>` : ""}</div>`).join("")}
    <svg viewBox="0 0 ${f(VW)} ${f(VH)}" width="${f(VW)}" height="${f(VH)}" style="max-width:${f(VW)}px" role="img" aria-label="Plan of ${many ? "every building, " : ""}${h(here[0].floors[lv].name)}, project north up" font-family="IBM Plex Sans, Helvetica, Arial, sans-serif">
      ${frame.open}${upright(body, turn)}</g>
      ${dimChains(rects, scale, R + 14, Bt + 22)}
      ${plateBearing != null ? northArrow(VW - 22, VH - 24, plateBearing - turn, 11) : ""}
    </svg>`;
}

/* Show the picked floor (or the overview) in the plans figure; called by the picker and after an editor check. */
export function refreshPlanFloor(run = state.run) {
  const fig = $('.figure.sheet[data-sheet="plans"]');
  if (!fig || !run || !run.layout) return;
  const L = planLayout(run);
  if (planBuilding != null && !everyBuilding(L).some(o => buildingKey(o) === planBuilding)) planBuilding = null;
  const B = pickedLayout(L);
  if (planFloor != null && !everyBuilding(L).some(o => o.floors[planFloor])) planFloor = null;
  const bar = $(".plans-floors", fig), over = $(".plans-overview", fig), one = $(".plans-floor", fig);
  if (!bar || !over || !one) return;
  bar.innerHTML = planFloorButtons(L);
  $$("[data-plan-floor]", bar).forEach(b => b.addEventListener("click", () => {
    planFloor = b.dataset.planFloor === "" ? null : Number(b.dataset.planFloor);
    // one plan a level shows every building: the block editor opens on the first that has the floor
    if (planFloor != null) planBuilding = everyBuilding(L).length > 1 ? (buildingKey(everyBuilding(L).find(o => o.floors[planFloor]) || {}) || null) : null;
    refreshPlanFloor(run);
  }));
  over.hidden = planFloor != null; one.hidden = planFloor == null;
  one.innerHTML = planFloor == null ? "" : floorPlanHtml(B, planFloor, everyBuilding(L));
}

/* The exits on every floor, from the building code: under the plans, each floor a line with its status; the
   limits and the assumptions behind them named once. */
function egressHtml(eg) {
  if (!eg) return "";
  const floors = eg.floors || [];
  const lim = eg.limits || {};
  return `<details class="egress"${eg.status === "pass" ? "" : " open"}>
    <summary>${pill(eg.status)} <b>Exits</b> <span class="cont">· ${refOf(eg.rule_id) ? `<b class="ref">${h(refOf(eg.rule_id))}</b> ` : ""}BC Building Code 2024, Part 3 · ${h(eg.summary || "")}</span></summary>
    <ul class="finding-list">${floors.map(f => `<li>${pill(f.status)}<span><span class="title">${h(f.name)}:</span> <span class="cont">${h(egressLine(f))}${f.notes && f.notes.length ? `. ${h(f.notes.join(" "))}` : ""}</span></span></li>`).join("")}</ul>
    <p class="help">Two exits over ${h(lim.two_exits_over_floor_area_m2)} m² or ${h(lim.two_exits_over_occupant_load)} persons; travel at most ${h(lim.travel_limit_m)} m (${eg.sprinklered ? "sprinklered" : "not sprinklered"}${eg.sprinklered_is_placeholder ? ", assumed" : ""}); stairs at least the lesser of ${h(lim.separation_min_m)} m and half the diagonal apart; a dead end at most ${h(lim.dead_end_max_m)} m. A core ${h(lim.core_bay_m)} m wide holds two stairs of ${h(lim.stair_width_m)} m. The clause figures are entered from recollection and unverified against the code text.</p>
  </details>`;
}

function wireSheets() {
  $$(".figure.sheet [data-sheet-view]").forEach(b => b.addEventListener("click", () => {
    const fig = b.closest(".figure");
    $$("[data-sheet-view]", fig).forEach(x => x.setAttribute("aria-pressed", String(x === b)));
    if (editor.open) loaded.blocks.closeEditor();   // open means its module is in
    $$(".sheet-body", fig).forEach(x => { x.hidden = x.dataset.view !== b.dataset.sheetView; });
  }));
  // (8 Dec 2026: the title block's "Massing and plans" is gone; Edit blocks in the drawing bar is the one way in)
  refreshPlanFloor();
  if (editor.resume) {
    const back = editor.resume; editor.resume = null;
    selectTab("drawings", { scroll: false });
    loadBlocks().then(b => { if (!editor.open && $("#sheet-editor")) b.openEditor(back); }).catch(() => {});
  }
  const eb = $("#edit-blocks");
  if (eb) eb.addEventListener("click", () => {
    if (!editor.open) { openBlocks(); return; }
    loadBlocks().then(b => b.closeEditor()).catch(e => toast(`Could not load the block editor: ${e.message}`, true));
  });
  if (!editLinksWired) {
    // an open item's "Edit blocks" (memo/answers.js) opens the editor on the floor the item names
    editLinksWired = true;
    document.addEventListener("click", e => {
      const a = e.target.closest && e.target.closest("a.edit-blocks-link");
      if (!a) return;
      e.preventDefault();
      openBlocks({ level: Number(a.dataset.level) || 0, building: a.dataset.building || null }, true);
    });
  }
}
let editLinksWired = false;

/* The block editor's ways in (8 Dec 2026): Edit blocks in the drawing bar, and an open item's "Edit blocks". The
   Drawings show the plans, and the editor opens on the floor the picker shows (Overview: the ground floor), or on the
   floor asked for; with the editor already open, it goes to that floor. One floor control: the picker hands its floor
   to the editor, and the editor hands its floor back on closing (`showPlanFloor`). */
export function openBlocks(at = null, scroll = false) {
  const fig = $('.figure.sheet[data-sheet="plans"]');
  if (!fig) { toast("Run the rules first: the plans are drawn from a run.", true); return; }
  selectTab("drawings", { scroll: false });
  document.dispatchEvent(new CustomEvent("ffm:layout-tool"));   // the architect's Drawings shows one drawing at a time: the plans
  const where = at || { level: planFloor == null ? 0 : planFloor, building: planFloor == null ? null : planBuilding, overview: planFloor == null };
  loadBlocks().then(b => {
    if (editor.open) b.editorAt(where); else b.openEditor(null, where);
    if (scroll) requestAnimationFrame(() => scrollUnderBars($("#sheet-editor")));
  }).catch(e => toast(`Could not load the block editor: ${e.message}`, true));
}

/* The picker shows the floor the editor was on when it closes (an editor opened from the Overview that never left the
   ground floor of the first building gives the Overview back). */
export function showPlanFloor(level, building, overview = false) {
  if (overview) { planFloor = null; planBuilding = null; }
  else { planFloor = level == null ? null : Number(level); planBuilding = building == null || building === "" ? null : String(building); }
  refreshPlanFloor();
}

/* FIG 01's boundary editor: once its module is in, it wires the head itself; until then the two buttons a closed
   editor shows (Edit boundary, Set the site area) fetch it on a click and hand the click on. Either action redraws
   the figure, and the redraw wires it in full. */
function wireBoundary(fig, run, redraw) {
  if (loaded.boundary) { loaded.boundary.wireBoundary(fig, run, redraw); return; }
  const on = (sel, act) => {
    const b = $(sel, fig);
    if (b) b.addEventListener("click", () => loadBoundary()
      .then(mod => mod[act](run, redraw))
      .catch(e => toast(`Could not load the boundary editor: ${e.message}`, true)));
  };
  on("#edit-boundary", "toggleBoundary");
  on("#bnd-area", "setAreaToDrawn");
}

function figSheet(run, n = 3) {
  const r = run.revit, c = r.counts || {};
  const base = `/api/runs/${run.run_id}`;
  const stages = Object.entries(r.stages || {}).map(([k, v]) => `${k} ${v}`).join(", ");
  return `<figure class="card figure">
    <div class="eyebrow">FIG ${String(n).padStart(2, "0")} · Revit sheet ${h(r.sheet_number || "")}</div>
    <a href="${base}/ffm_sheet.png" target="_blank" rel="noopener"><img src="${base}/ffm_sheet.png" alt="The Revit sheet exported by the massing script"></a>
    <figcaption><b>${c.masses ?? "?"} masses</b>, ${c.floor_plates ?? "?"} floor plates, ${c.model_lines ?? "?"} model lines, ${c.views ?? "?"} views, ${c.dimensions ?? 0} dimensions and ${c.notes ?? 0} notes on sheet ${h(r.sheet_number || "")}; the rules fingerprint in every element's Comments. Stages: ${h(stages)}.${r.sheet_pdf ? ` <a href="${base}/ffm_sheet.pdf" target="_blank" rel="noopener">PDF</a>.` : ""}${r.errors ? ` ${r.errors} stage error(s) recorded in the result file.` : ""}</figcaption>
  </figure>`;
}

/* The 3D preview page (Summary | Detailed | 3D preview) was retired on 26 Nov 2026 with the memo's tabs: FIG 01's own
   Plan | 3D switch, at full width in the Drawings tab, is the 3D view. */

/* A lot's corners as a hand counts them: the simplified corners where the massing records them, else the ring less the
   point that closes it (17 Nov 2026: a rectangle was captioned with 5 corners). Pure. */
function cornerCount(lot) {
  if (Array.isArray(lot.corners) && lot.corners.length) return lot.corners.length;
  const r = lot.polygon || [];
  const closed = r.length > 1 && r[0][0] === r[r.length - 1][0] && r[0][1] === r[r.length - 1][1];
  return closed ? r.length - 1 : r.length;
}
