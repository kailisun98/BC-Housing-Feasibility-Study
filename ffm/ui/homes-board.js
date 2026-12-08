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

   The homeowner's plans too, since the homeowner works on the architect's sheet (8 Dec 2026; core/state.js archBoard). */

import { $, $$, fmtNum, h, setStatus } from "./core/util.js";
import { state } from "./core/state.js";
import { markStale } from "./files.js";
import { runRules } from "./runs.js";
import { refreshSummary } from "./schedule.js";
import { BLOCK_TONE } from "./figures/common.js";

const UNITS = ["studio", "one_bed", "two_bed", "three_bed_plus", "four_bed"];
const FIXED = new Set(["core", "corridor", "void"]);
const SHORT = { studio: "Studio", one_bed: "1 bed", two_bed: "2 bed", three_bed_plus: "3 bed", four_bed: "4 bed", amenity: "Shared", services: "Bins, bikes",
  non_residential: "Non-residential", commercial: "Shop", design_space: "Lobby", core: "Stairs, lift", corridor: "Hall", void: "Open" };
const LONG = { studio: "a studio home", one_bed: "a one-bedroom home", two_bed: "a two-bedroom home", three_bed_plus: "a three-bedroom home",
  four_bed: "a four-bedroom home", amenity: "a shared room", services: "the bins, bikes and services", non_residential: "non-residential space",
  commercial: "a shop", design_space: "the lobby", core: "the stairs and lift", corridor: "the hall", void: "an open space" };
// the keys the engine reads on a placed zone (layout.zones_of); `_id` is the board's own
const KEEP = ["block", "label", "x", "y", "w", "d", "accessible", "stairs", "bay", "entry", "name", "step", "home", "levels"];
const SNAP = 0.5, EPS = 0.025;

const B = { runId: null, plate: null, floors: [], level: 0, sel: null, tray: [], drag: null, dirty: false, total: 0, n: 0 };

const snap = v => Math.round(v / SNAP) * SNAP;
const r2 = v => Math.round(v * 100) / 100;
const isUnit = z => UNITS.includes(z.block);
const isFixed = z => FIXED.has(z.block) || !!z.step;
const nameOf = z => (z.block === "other" || z.block === "amenity" ? String(z.name || z.label || SHORT[z.block] || "Shared") : z.name || SHORT[z.block] || z.block);
const floorWord = fl => (fl.level === 0 ? "Ground" : `Floor ${fl.level + 1}`);

function load(run) {
  const L = run.layout;
  B.runId = run.run_id;
  B.n = 0;
  const p = L.plate || {};
  B.plate = { x: Number(p.x) || 0, y: Number(p.y) || 0, w: Number(p.width_m) || 0, d: Number(p.depth_m) || 0, unitD: Number(p.unit_depth_m) || null };
  B.floors = (L.floors || []).map(fl => ({ level: fl.level, zones: (fl.zones || []).filter(z => z.block !== "spare").map(z => {
    const o = { _id: ++B.n };
    for (const k of KEEP) if (z[k] != null) o[k] = Array.isArray(z[k]) ? z[k].slice() : z[k];
    return o;
  }) }));
  B.tray = trayOf(L);
  B.total = Number(L.units_total) || 0;
  B.level = 0; B.sel = null; B.drag = null; B.dirty = false;
}

/* The homes the first plans could not place, as blocks on the tray, each at its own area on the plan's strip depth. */
function trayOf(L) {
  const out = [];
  const depth = Math.min(B.plate.unitD || 8, B.plate.d || 8);
  for (const s of L.shortfall || []) {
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
// a home over more than one floor: its blocks on the other floors, which move with it
const linked = z => (z.home != null ? B.floors.flatMap(fl => fl.zones.filter(x => x !== z && x.home === z.home && x.block === z.block).map(x => ({ fl, z: x }))) : []);

const overlaps = (a, b) => a.x < b.x + b.w - EPS && b.x < a.x + a.w - EPS && a.y < b.y + b.d - EPS && b.y < a.y + a.d - EPS;
const together = (a, b) => [a.block, b.block].sort().join() === "core,corridor";
const inside = z => { const P = B.plate; return z.x >= P.x - EPS && z.y >= P.y - EPS && z.x + z.w <= P.x + P.w + EPS && z.y + z.d <= P.y + P.d + EPS; };

/* What is wrong on a floor: id → "over" or "out". */
function problems(fl) {
  const out = new Map();
  const zs = fl.zones;
  for (let i = 0; i < zs.length; i++) {
    if (!inside(zs[i]) && !isFixed(zs[i])) out.set(zs[i]._id, "out");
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

function homesOnFloors() {
  const seen = new Set();
  let n = 0;
  for (const fl of B.floors) for (const z of fl.zones) {
    if (!isUnit(z)) continue;
    if (z.home != null) { if (seen.has(z.home)) continue; seen.add(z.home); }
    n++;
  }
  return n;
}
const homesOn = fl => { const seen = new Set(); return fl.zones.filter(z => isUnit(z) && (z.home == null || (!seen.has(z.home) && seen.add(z.home)))).length; };

// ---- drawing

export function homesBoardHtml(run) {
  const L = run && run.layout;
  if (!L || !(L.floors || []).length || !L.plate || L.plate.tower) return "";
  return `<section class="card homes-board" id="homes-board" aria-labelledby="hb-h">
      <h2 id="hb-h">The homes, floor by floor</h2>
      <p class="hb-lead">Each block is a home, or a room you share, drawn at its own size. Drag one to move it, or pick it and use the arrow keys. The stairs, the lift and the hall stay where they are.</p>
      <div class="hb-body" id="hb-body"></div>
    </section>`;
}

function svgHtml(fl, bad) {
  const P = B.plate, m = 2.5, foot = 3;
  const Y0 = P.y + P.d + m;            // the lot's y runs up the page, away from the street
  const sy = (y, d) => r2(Y0 - y - d);
  const blocks = fl.zones.slice().sort((a, b) => isFixed(b) - isFixed(a)).map(z => {
    const fixed = isFixed(z), on = B.sel === z._id, prob = bad.get(z._id);
    const fs = Math.max(0.42, Math.min(1.05, z.w / 3.4, z.d / 2.6));
    const cx = r2(z.x + z.w / 2), cy = r2(sy(z.y, z.d) + z.d / 2);
    const area = Math.round(z.w * z.d);
    const words = `${nameOf(z)}${z.accessible ? ", accessible" : ""}`;
    const label = fixed ? `${LONG[z.block] || z.block}, fixed` : `${LONG[z.block] || nameOf(z)}${z.accessible ? ", accessible" : ""}, ${area} square metres${z.levels && z.levels.length > 1 ? `, over ${z.levels.length} floors` : ""}${prob === "over" ? ", over another block" : prob === "out" ? ", past the building's edge" : ""}`;
    return `<g class="hb-b${fixed ? " fixed" : ""}${on ? " sel" : ""}${prob ? " prob" : ""}" data-id="${z._id}"${fixed ? "" : ` tabindex="0" role="button" aria-pressed="${on}"`} aria-label="${h(label)}">
        <rect x="${r2(z.x)}" y="${sy(z.y, z.d)}" width="${r2(z.w)}" height="${r2(z.d)}" fill="${BLOCK_TONE[z.block] || BLOCK_TONE.other}" vector-effect="non-scaling-stroke"/>
        ${fs * words.length * 0.55 < z.w || !fixed ? `<text x="${cx}" y="${r2(cy - (fixed || fs < 0.5 ? 0 : fs * 0.55))}" font-size="${r2(fs)}" text-anchor="middle" dominant-baseline="central">${h(fs * words.length * 0.55 > z.w ? nameOf(z).split(/[ ,]/)[0] : words)}</text>` : ""}
        ${!fixed && fs >= 0.5 ? `<text class="hb-m2" x="${cx}" y="${r2(cy + fs * 0.65)}" font-size="${r2(fs * 0.8)}" text-anchor="middle" dominant-baseline="central">${area} m²${z.levels && z.levels.length > 1 ? ` · ${z.levels.length} floors` : ""}</text>` : ""}
      </g>`;
  }).join("");
  return `<svg class="hb-svg" id="hb-svg" viewBox="${r2(P.x - m)} 0 ${r2(P.w + 2 * m)} ${r2(P.d + 2 * m + foot)}" preserveAspectRatio="xMidYMid meet" role="group" aria-label="${h(floorWord(fl))} floor of the building, ${fmtNum(P.w)} by ${fmtNum(P.d)} metres, the street at the bottom">
      <rect class="hb-plate" x="${r2(P.x)}" y="${sy(P.y, P.d)}" width="${r2(P.w)}" height="${r2(P.d)}" vector-effect="non-scaling-stroke"/>
      ${blocks}
      <line class="hb-street" x1="${r2(P.x - m)}" x2="${r2(P.x + P.w + m)}" y1="${r2(Y0 + 1.2)}" y2="${r2(Y0 + 1.2)}" vector-effect="non-scaling-stroke"/>
      <text class="hb-street-t" x="${r2(P.x + P.w / 2)}" y="${r2(Y0 + 2.4)}" font-size="0.9" text-anchor="middle" dominant-baseline="central">The street</text>
    </svg>`;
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
  const bad = problems(fl);
  const all = B.floors.map(f => [f, problems(f)]);
  const elsewhere = all.filter(([f, p]) => f !== fl && p.size).map(([f]) => floorWord(f).toLowerCase());
  const sel = B.sel != null ? zoneById(B.sel) : null;
  const placed = homesOnFloors();
  const trayHomes = B.tray.filter(t => UNITS.includes(t.block)).length;
  const floors = `<div class="seg hb-floors" role="group" aria-label="Which floor">${B.floors.map(f => {
    const p = all.find(([x]) => x === f)[1].size;
    return `<button type="button" class="segbtn" data-hb-floor="${f.level}" aria-pressed="${f === fl}">${floorWord(f)} <span class="cont">· ${homesOn(f)}</span>${p ? `<span class="hb-dot" aria-label="something to fix"></span>` : ""}</button>`;
  }).join("")}</div>`;
  const tools = sel && sel.fl === fl
    ? `<p class="hb-sel"><b>${h(nameOf(sel.z))}</b> <span class="cont">· ${Math.round(sel.z.w * sel.z.d)} m², ${fmtNum(r2(sel.z.w))} × ${fmtNum(r2(sel.z.d))} m</span></p>
       <button type="button" class="btn btn-small" id="hb-turn">Turn it</button><button type="button" class="btn btn-small" id="hb-aside">Put it aside</button>`
    : `<p class="hb-sel quiet">Pick a block to move it, turn it, or put it aside.</p>`;
  const tray = B.tray.length
    ? `<div class="hb-tray" aria-labelledby="hb-tray-h"><h3 id="hb-tray-h">Not on a floor yet <span class="cont">· ${B.tray.length}</span></h3>
        <ul>${B.tray.map(t => `<li><button type="button" class="btn btn-small hb-place" data-hb-place="${t._id}" title="Place it on the ${h(floorWord(fl).toLowerCase())} floor, where there is room"><i style="background:${BLOCK_TONE[t.block] || BLOCK_TONE.other}"></i>${h(nameOf(t))} · ${Math.round(t.w * t.d)} m²<span class="cont"> · place it here</span></button></li>`).join("")}</ul></div>`
    : "";
  const kinds = [...new Set(fl.zones.map(z => z.block))].filter(k => SHORT[k]);
  const key = `<ul class="hb-key">${kinds.map(k => `<li><i style="background:${BLOCK_TONE[k] || BLOCK_TONE.other}"></i>${h(k === "amenity" ? "Shared rooms" : SHORT[k])}</li>`).join("")}</ul>`;
  const wrong = badWords(fl, bad);
  const anyBad = all.some(([, p]) => p.size);
  const say = [
    `<b>${placed} of ${B.total} homes</b> on the floors${trayHomes ? `; ${trayHomes} not yet` : ""}.`,
    wrong.length ? `On this floor, ${wrong.join("; ")}.` : "",
    elsewhere.length ? `Something to fix on the ${elsewhere.join(", ")} floor${elsewhere.length > 1 ? "s" : ""}.` : "",
    trayHomes ? "Homes not on a floor are not counted in the memo." : "",
  ].filter(Boolean).join(" ");
  body.innerHTML = `${floors}
    <div class="hb-tools">${tools}</div>
    <div class="hb-canvas">${svgHtml(fl, bad)}</div>
    ${key}
    ${tray}
    <p class="hb-say${wrong.length ? " warn-text" : ""}" role="status" aria-live="polite">${say}</p>
    <div class="form-actions hb-actions">
      <button type="button" class="btn btn-primary" id="hb-use"${!B.dirty || anyBad || state.running ? ` aria-disabled="true"` : ""} title="${h(anyBad ? "Move the blocks that sit over another, or past the edge, first." : !B.dirty ? "Move a block first." : "Write these plans into the option and run the rules again.")}">Use these plans and run the rules</button>
      <button type="button" class="btn btn-quiet" id="hb-reset"${B.dirty ? "" : " disabled"}>Start again from the memo's plans</button>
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
  fresh.innerHTML = svgHtml(fl, problems(fl));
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
  B.tray.push({ _id: ++B.n, block: z.block, label: z.label, name: z.name, w: z.w, d: z.d, zones: all.length > 1 ? all.map(o => ({ level: o.fl.level, z: o.z })) : null, keep: all.length > 1 ? null : z });
  B.sel = null; B.dirty = true;
}

function place(t) {
  const fl = here();
  const spot = freeSpot(fl, t.w, t.d);
  if (!spot) { setStatus(`No room on the ${floorWord(fl).toLowerCase()} floor for ${nameOf(t)} (${Math.round(t.w * t.d)} m²): put another block aside, or try another floor.`, "info"); return null; }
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
    const z = t.keep ? Object.assign(t.keep, spot) : { _id: ++B.n, block: t.block, ...(t.label ? { label: t.label } : {}), ...(t.name ? { name: t.name } : {}), ...spot };
    fl.zones.push(z);
    first = z;
  }
  B.tray = B.tray.filter(x => x !== t);
  B.dirty = true;
  return first;
}

/* The plans into the option, and the rules run on them. */
function useThem() {
  if (!state.option) { setStatus("There is no option on the page to write the plans into.", "error"); return; }
  if (B.floors.some(f => problems(f).size)) { setStatus("Move the blocks that sit over another, or past the building's edge, first.", "info"); return; }
  const zones = {};
  for (const fl of B.floors) zones[String(fl.level)] = fl.zones.map(z => { const o = {}; for (const k of KEEP) if (z[k] != null) o[k] = Array.isArray(z[k]) ? z[k].slice() : z[k]; return o; });
  state.option.layout = Object.assign({}, state.option.layout || {}, { zones });
  state.optionDirty = true;
  const d = $("#option-dirty"); if (d) d.hidden = false;
  refreshSummary("option");
  markStale("the homes' places");
  const homes = homesOnFloors();
  setStatus(`${homes} homes on ${B.floors.length} floor${B.floors.length === 1 ? "" : "s"} written into the option. Running the rules on them…`, "busy");
  runRules({ sheet: true });
}

function wire(body) {
  $$("[data-hb-floor]", body).forEach(b => b.addEventListener("click", () => { B.level = Number(b.dataset.hbFloor); B.sel = null; render(); const again = $(`[data-hb-floor="${B.level}"]`); if (again) again.focus(); }));
  const on = (sel, fn) => { const b = $(sel, body); if (b) b.addEventListener("click", fn); };
  on("#hb-turn", () => { const s = zoneById(B.sel); if (s && turn(s.z)) render(s.z._id); });
  on("#hb-aside", () => { const s = zoneById(B.sel); if (s) { putAside(s.z); render(); const t = $$(".hb-place").pop(); if (t) t.focus(); } });
  $$("[data-hb-place]", body).forEach(b => b.addEventListener("click", () => {
    const t = B.tray.find(x => x._id === Number(b.dataset.hbPlace));
    const z = t && place(t);
    if (z) { B.sel = z._id; render(z._id); setStatus(`${nameOf(z)} placed on the ${floorWord(here()).toLowerCase()} floor. Drag it where you want it.`, "ok"); }
  }));
  on("#hb-reset", () => { if (state.run) { load(state.run); render(); setStatus("Back to the memo's own plans.", "info"); } });
  on("#hb-use", () => { if ($("#hb-use", body).getAttribute("aria-disabled") === "true") { setStatus($("#hb-use", body).title, "info"); return; } useThem(); });
  const svg = $("#hb-svg", body);
  if (!svg) return;
  const toSvg = e => { const p = svg.createSVGPoint(); p.x = e.clientX; p.y = e.clientY; return p.matrixTransform(svg.getScreenCTM().inverse()); };
  svg.addEventListener("pointerdown", e => {
    const g = e.target.closest(".hb-b");
    const s = g && zoneById(Number(g.dataset.id));
    if (!s || isFixed(s.z)) { if (B.sel != null) { B.sel = null; render(); } return; }
    e.preventDefault();
    const pt = toSvg(e);
    B.sel = s.z._id;
    B.drag = { z: s.z, sx: pt.x, sy: pt.y, x0: s.z.x, y0: s.z.y, moved: false };
    svg.setPointerCapture(e.pointerId);
    redrawCanvas();
  });
  svg.addEventListener("pointermove", e => {
    const D = B.drag;
    if (!D) return;
    const pt = toSvg(e);
    const nx = snap(D.x0 + (pt.x - D.sx)), ny = snap(D.y0 - (pt.y - D.sy));
    if (Math.abs(nx - D.z.x) < EPS && Math.abs(ny - D.z.y) < EPS) return;
    moveBy(D.z, nx - D.z.x, ny - D.z.y);
    D.moved = true;
    redrawCanvas();
  });
  const end = () => { const D = B.drag; if (!D) return; B.drag = null; render(D.z._id); };
  svg.addEventListener("pointerup", end);
  svg.addEventListener("pointercancel", end);
  svg.addEventListener("keydown", e => {
    const g = e.target.closest && e.target.closest(".hb-b");
    const s = g && zoneById(Number(g.dataset.id));
    if (!s || isFixed(s.z)) return;
    const step = e.shiftKey ? 2 : SNAP;
    const mv = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, step], ArrowDown: [0, -step] }[e.key];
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
