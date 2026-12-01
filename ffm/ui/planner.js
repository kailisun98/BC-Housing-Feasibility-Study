/* The city planner's view (1 Dec 2026, the generalist plan's WP8): an area around an address, lot by lot. The lots
   by district on a plan; the largest envelope each schedule allows, drawn over what stands today, in plan and in a
   simple axonometric; a district to test on every lot or on the lots picked; and what the difference adds up to in
   homes, people, floor and density. The engine reads every lot (ffm/area.py); this fetches, asks, draws and prints
   its figures. Capacity under the written rules, never a forecast: the page says so beside the totals.

   It takes the memo pane while the role is the city planner and no memo is open (roles.js calls openPlanner). */

import { $, $$, fmtNum, h, setStatus, toast, todayISO } from "./core/util.js";
import { state } from "./core/state.js";
import { api, postJSON } from "./core/api.js";
import { testableDistricts } from "./route-stage.js";

const P = { address: "", radius: 90, tested: "", tenure: "other", view: "plan", data: null, read: null, picked: null, busy: false, error: null };

const DISTRICT_FILLS = ["#dfe7f1", "#e9e2d0", "#dcebdd", "#f0dcdc", "#e6def0", "#dbecec", "#eee6d8"];
const TENURES = [["other", "Homes to own or sell"], ["secured_market_rental", "Secured market rental"], ["social_housing", "Social housing by a non-profit"]];

const isPlanner = () => (document.documentElement.dataset.role || "") === "planner";
const signed = (n, digits = 0) => (n == null ? "" : `${n > 0 ? "+" : n < 0 ? "−" : ""}${fmtNum(Math.abs(digits ? Math.round(n * 10 ** digits) / 10 ** digits : Math.round(n)))}`);

async function readArea() {
  if (!P.data) return;
  P.read = await postJSON("/api/area/read", { data: P.data, as_of: ($("#as-of") || {}).value || todayISO(), tested: P.tested || null,
    selected: P.picked ? [...P.picked] : null, tenure: P.tenure });
}

async function fetchArea() {
  const q = P.address.trim();
  if (q.length < 4) { P.error = "Type an address first: a number and a street."; draw(); return; }
  P.busy = true; P.error = null; draw();
  setStatus(`Reading the lots within ${P.radius} m of ${q}: the parcels, their zoning and the buildings that stand there…`, "busy");
  try {
    P.data = await api(`/api/area?q=${encodeURIComponent(q)}&radius=${P.radius}`);
    P.picked = null;
    await readArea();
    const t = P.read.totals;
    setStatus(`${t.lots} lots around ${String(P.data.address || q).split(",")[0]}: as zoned, the rules read here allow ${fmtNum(t.as_zoned.homes)} homes on the ${t.as_zoned.lots_assessed} lots they could assess. Choose a district to test.`, "ok");
  } catch (e) {
    P.error = `The area was not read: ${String(e.message || "no answer").replace(/[.\s]*$/, ".")}`;
    toast(P.error, true);
  } finally { P.busy = false; draw(); }
}

async function reread(say) {
  if (!P.data) return;
  P.busy = true; draw();
  try {
    await readArea();
    if (say) setStatus(say(P.read), "ok");
  } catch (e) { P.error = `Not read: ${e.message}`; toast(P.error, true); }
  finally { P.busy = false; draw(); }
}

// ---- the drawings: every figure is the engine's; this only places it on the sheet

function frame(R, w, hgt, pad = 14) {
  const xs = [], ys = [];
  for (const l of R.lots) for (const [x, y] of l.ring_m) { xs.push(x); ys.push(y); }
  const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
  const k = Math.min((w - 2 * pad) / (x1 - x0 || 1), (hgt - 2 * pad) / (y1 - y0 || 1));
  return { X: x => pad + (x - x0) * k, Y: y => hgt - pad - (y - y0) * k, k, x0, x1, y0, y1 };
}
const pts = (ring, F) => ring.map(([x, y]) => `${F.X(x).toFixed(1)},${F.Y(y).toFixed(1)}`).join(" ");

function planSvg(R) {
  const W = 760, H = 520, F = frame(R, W, H);
  const districts = R.by_district.map(d => d.district);
  let s = "";
  for (const l of R.lots) {
    const fill = DISTRICT_FILLS[Math.max(0, districts.indexOf(l.district || "not found")) % DISTRICT_FILLS.length];
    const y = l.scenario, zoned = l.as_zoned;
    const title = `${l.address || "A lot"} · ${l.district || "district not found"} · ${fmtNum(l.area_m2)} m² · ${zoned.assessed ? `as zoned ${zoned.homes} homes, ${zoned.storeys} storeys` : "not assessed"}${l.tested ? ` · tested ${l.tested.assessed ? `${l.tested.homes} homes, ${l.tested.storeys} storeys` : "not assessed"}` : ""}`;
    s += `<polygon class="pl-lot${l.selected ? " picked" : ""}${zoned.assessed ? "" : " unread"}" data-lot="${h(l.id)}" points="${pts(l.ring_m, F)}" fill="${fill}" tabindex="0" role="button" aria-pressed="${l.selected ? "true" : "false"}" aria-label="${h(title)}"><title>${h(title)}</title></polygon>`;
    for (const b of l.buildings_m || []) s += `<polygon class="pl-building" points="${pts(b.ring, F)}"/>`;
    const env = l.envelope_scenario || l.envelope_as_zoned;
    if (env) s += `<polygon class="pl-env${l.tested && l.tested.assessed ? " tested" : ""}" points="${pts(env.ring, F)}"/>`;
    if (y.assessed && F.k * Math.min(l.frontage_m, l.depth_m) > 16) {
      const cx = l.ring_m.reduce((t, p) => t + p[0], 0) / l.ring_m.length, cy = l.ring_m.reduce((t, p) => t + p[1], 0) / l.ring_m.length;
      s += `<text class="pl-n" x="${F.X(cx).toFixed(1)}" y="${(F.Y(cy) + 3).toFixed(1)}" text-anchor="middle">${h(y.homes)}</text>`;
    }
  }
  const legend = R.by_district.map((d, i) => `<span class="pl-key"><i style="background:${DISTRICT_FILLS[i % DISTRICT_FILLS.length]}"></i>${h(d.district)} <span class="cont">· ${d.lots} lot${d.lots === 1 ? "" : "s"}${d.assessed < d.lots ? `, ${d.lots - d.assessed} not assessed` : ""}</span></span>`).join("");
  return `<svg class="pl-svg" viewBox="0 0 ${W} ${H}" role="group" aria-label="The lots around the address, coloured by zoning district; press a lot to test the district on it alone"><rect width="${W}" height="${H}" fill="#ffffff"/>${s}</svg>
    <p class="pl-legend">${legend}<span class="pl-key"><i class="k-building"></i>stands today (2009)</span><span class="pl-key"><i class="k-env"></i>the envelope the schedule allows, schematic</span><span class="pl-key cont">the number on a lot is its homes${R.tested ? " in the scenario" : " as zoned"} · north is up</span></p>`;
}

/* A simple axonometric: what stands today as solid blocks, the envelope each schedule allows as a clear one over it. */
function axoSvg(R) {
  const W = 760, H = 520, c = Math.cos(Math.PI / 6), sn = Math.sin(Math.PI / 6);
  const raw = [];
  for (const l of R.lots) for (const [x, y] of l.ring_m) raw.push([(x - y) * c, -(x + y) * sn]);
  const zmax = Math.max(12, ...R.lots.map(l => Math.max((l.envelope_scenario || {}).height_m || 0, (l.envelope_as_zoned || {}).height_m || 0, (l.existing || {}).height_m || 0)));
  const xs = raw.map(p => p[0]), ys = raw.map(p => p[1]);
  const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys) - zmax, y1 = Math.max(...ys);
  const k = Math.min((W - 28) / (x1 - x0 || 1), (H - 28) / (y1 - y0 || 1));
  const pr = (x, y, z) => [14 + ((x - y) * c - x0) * k, 14 + (-(x + y) * sn - z - y0) * k];
  const poly = (ps, cls) => `<polygon class="${cls}" points="${ps.map(p => `${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(" ")}"/>`;
  const prism = (ring, z, cls) => {
    let o = "";
    const n = ring.length;
    for (let i = 0; i < n; i++) { const a = ring[i], b = ring[(i + 1) % n]; o += poly([pr(a[0], a[1], 0), pr(b[0], b[1], 0), pr(b[0], b[1], z), pr(a[0], a[1], z)], `${cls} side`); }
    return o + poly(ring.map(p => pr(p[0], p[1], z)), `${cls} top`);
  };
  // far lots first: with this view the nearer ones have the smaller x + y
  const order = R.lots.slice().sort((a, b) => (b.ring_m[0][0] + b.ring_m[0][1]) - (a.ring_m[0][0] + a.ring_m[0][1]));
  let s = "";
  for (const l of order) s += poly(l.ring_m.map(p => pr(p[0], p[1], 0)), `ax-lot${l.selected ? " picked" : ""}`);
  for (const l of order) {
    for (const b of l.buildings_m || []) s += prism(b.ring, b.height_m || 3, "ax-building");
    const env = l.envelope_scenario || l.envelope_as_zoned;
    if (env) s += prism(env.ring, env.height_m, `ax-env${l.tested && l.tested.assessed ? " tested" : ""}`);
  }
  return `<svg class="pl-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="The same lots from above and to one side: what stands today as solid blocks, and over each lot the envelope its schedule allows"><rect width="${W}" height="${H}" fill="#ffffff"/>${s}</svg>
    <p class="pl-legend"><span class="pl-key"><i class="k-building"></i>stands today (2009 footprints at their recorded height)</span><span class="pl-key"><i class="k-env"></i>the envelope the schedule allows${R.tested ? `, ${h(R.tested)} on the lots tested` : ""}: schematic, each lot's outline shrunk to its plate</span></p>`;
}

function totalsHtml(R) {
  const t = R.totals, z = t.as_zoned, sc = t.scenario, ch = t.change;
  const row = (label, a, b, d, unit = "") => `<tr><th scope="row">${label}</th><td class="num">${a}${unit}</td>${sc ? `<td class="num"><b>${b}</b>${unit}</td><td class="num pl-change">${d}</td>` : ""}</tr>`;
  return `<div class="table-scroll"><table class="gl-table pl-totals">
      <thead><tr><th scope="col">Across ${t.lots} lots, ${fmtNum(Math.round(t.lot_area_m2))} m² of lot</th><th scope="col" class="num">As zoned</th>${sc ? `<th scope="col" class="num">With ${h(R.tested)} on ${R.selected} lot${R.selected === 1 ? "" : "s"}</th><th scope="col" class="num">Change</th>` : ""}</tr></thead>
      <tbody>
        ${row("Homes the rules allow", fmtNum(z.homes), sc && fmtNum(sc.homes), ch && signed(ch.homes))}
        ${row("People, at the placeholder", fmtNum(z.people), sc && fmtNum(sc.people), ch && signed(ch.people))}
        ${row("Floor area", fmtNum(z.floor_m2), sc && fmtNum(sc.floor_m2), ch && signed(ch.floor_m2), " m²")}
        ${row("Floor space ratio, over the lots", z.fsr ?? "", sc && (sc.fsr ?? ""), ch && signed(ch.fsr, 2))}
        ${row("Homes a hectare of lot", z.homes_per_ha ?? "", sc && (sc.homes_per_ha ?? ""), ch && signed(ch.homes_per_ha, 1))}
        ${row("Lots the rules could assess", `${z.lots_assessed} of ${t.lots}`, sc && `${sc.lots_assessed} of ${t.lots}`, "")}
      </tbody>
    </table></div>
    <p class="quiet">Standing today, roughly: ${fmtNum(t.existing.buildings)} buildings, about ${fmtNum(t.existing.floor_m2_rough)} m² of floor, a floor space ratio near ${h(t.existing.fsr_rough ?? "not known")}. Rules as of ${h(R.as_of)}, stamp ${h(R.stamp)}.</p>`;
}

function lotsTable(R) {
  const rows = R.lots.slice().sort((a, b) => String(a.address || "").localeCompare(String(b.address || ""), undefined, { numeric: true })).map(l => {
    const y = v => (v && v.assessed ? `${v.homes} homes · ${v.storeys} st · FSR ${v.fsr}` : `<i class="muted">not assessed</i>`);
    return `<tr><th scope="row">${h(l.address || l.id)}</th><td>${h(l.district || "not found")}</td><td class="num">${h(fmtNum(l.area_m2))} m²</td><td>${y(l.as_zoned)}</td>${R.tested ? `<td>${l.tested ? y(l.tested) : `<span class="cont">as zoned</span>`}</td>` : ""}<td class="num">${l.existing.buildings ? `${h(fmtNum(l.existing.floor_m2_rough))} m²` : ""}</td></tr>`;
  }).join("");
  return `<details class="fold"><summary>Every lot <span class="cont">· ${R.lots.length} rows</span></summary><div class="table-scroll"><table class="gl-table"><thead><tr><th scope="col">Lot</th><th scope="col">District</th><th scope="col" class="num">Area</th><th scope="col">As zoned</th>${R.tested ? `<th scope="col">With ${h(R.tested)}</th>` : ""}<th scope="col" class="num">Floor today, rough</th></tr></thead><tbody>${rows}</tbody></table></div></details>`;
}

function html() {
  const R = P.read;
  const districts = testableDistricts();
  const head = `<div class="card pl-head">
      <p class="eyebrow">For a city planner</p>
      <h1>${R ? h(String((P.data && P.data.address) || P.address).split(",")[0]) + `, and the lots within ${h(P.radius)} m` : "An area, lot by lot"}</h1>
      <p class="quiet">What the zoning in force lets each lot take, what another district would, and what the difference adds up to. Capacity under the written rules, not a forecast.</p>
      <div class="pl-controls">
        <label class="field"><span class="label">An address in the area</span><input type="text" id="pl-address" value="${h(P.address)}" placeholder="e.g. 3536 W 13th Ave" autocomplete="off"></label>
        <label class="field"><span class="label">Within</span><select id="pl-radius">${[60, 90, 120, 160, 200].map(r => `<option value="${r}"${r === P.radius ? " selected" : ""}>${r} m</option>`).join("")}</select></label>
        <button type="button" class="btn btn-primary" id="pl-fetch"${P.busy ? " disabled" : ""}>${P.busy && !R ? "Reading…" : R ? "Read another area" : "Read the area"}</button>
      </div>
      ${P.error ? `<p class="help warn-text" role="alert">${h(P.error)}</p>` : ""}
    </div>`;
  if (!R) return head + `<div class="card"><p class="quiet">Give an address: the page fetches the City's parcels, zoning districts and building footprints around it (open data), and the engine reads each lot under the rules as of the date in the top bar.</p></div>`;
  const scenario = `<div class="card pl-scenario">
      <div class="pl-controls">
        <label class="field"><span class="label">Test a rezoning to</span><select id="pl-tested"><option value="">None: as zoned</option>${districts.map(d => `<option value="${h(d)}"${d === P.tested ? " selected" : ""}>${h(d)}</option>`).join("")}</select></label>
        <label class="field"><span class="label">Read the lots for</span><select id="pl-tenure">${TENURES.map(([v, w]) => `<option value="${v}"${v === P.tenure ? " selected" : ""}>${h(w)}</option>`).join("")}</select></label>
        <div class="field"><span class="label">On</span><span class="pl-on">${P.picked ? `${P.picked.size} lot${P.picked.size === 1 ? "" : "s"} picked on the plan <button type="button" class="linkish" id="pl-all">all lots instead</button>` : `every lot <span class="cont">· press lots on the plan to test it on those alone</span>`}</span></div>
      </div>
      ${R.tested ? `<p class="help">${h(R.tested)} is tested, not in force. Only districts whose schedules are in the rules can be tested; a CD-1 is negotiated, not chosen.</p>` : ""}
      ${totalsHtml(R)}
    </div>`;
  const drawing = `<div class="card pl-drawing">
      <div class="seg pl-view" role="group" aria-label="The drawing"><button type="button" class="segbtn" data-view="plan" aria-pressed="${P.view === "plan"}">Plan</button><button type="button" class="segbtn" data-view="axo" aria-pressed="${P.view === "axo"}">Envelopes in 3D</button></div>
      ${P.view === "axo" ? axoSvg(R) : planSvg(R)}
    </div>`;
  const notes = `<div class="card"><h3 class="pl-h">What these figures are, and are not</h3><ul class="pl-notes">${R.assumptions.map(a => `<li>${h(a)}</li>`).join("")}</ul><p class="quiet">${h(R.sources.join("; "))}.</p>${lotsTable(R)}</div>`;
  return head + scenario + drawing + notes;
}

function draw() {
  const memo = $("#memo");
  if (!memo || !isPlanner() || state.run) return;
  memo.className = "memo planner-view";
  memo.innerHTML = html();
  const pane = $(".memo-pane");
  if (pane) pane.classList.remove("staging", "no-run");
  wire(memo);
}

function wire(el) {
  const addr = $("#pl-address", el);
  if (addr) {
    addr.addEventListener("input", () => { P.address = addr.value; });
    addr.addEventListener("keydown", e => { if (e.key === "Enter") { e.preventDefault(); fetchArea(); } });
  }
  const rad = $("#pl-radius", el); if (rad) rad.addEventListener("change", () => { P.radius = Number(rad.value); });
  const go = $("#pl-fetch", el); if (go) go.addEventListener("click", fetchArea);
  const tested = $("#pl-tested", el);
  if (tested) tested.addEventListener("change", () => { P.tested = tested.value; reread(R => (R.tested ? `With ${R.tested} on ${R.selected} lots: ${signed(R.totals.change.homes)} homes and ${signed(R.totals.change.people)} people of capacity. Tested, not in force.` : "As zoned.")); });
  const ten = $("#pl-tenure", el); if (ten) ten.addEventListener("change", () => { P.tenure = ten.value; reread(() => "The lots are read again for that tenure: many schedules allow more for rental or social housing."); });
  const all = $("#pl-all", el); if (all) all.addEventListener("click", () => { P.picked = null; reread(() => "The tested district is on every lot again."); });
  $$(".pl-view .segbtn", el).forEach(b => b.addEventListener("click", () => { P.view = b.dataset.view; draw(); }));
  const pick = id => {
    if (!P.tested) { setStatus("Choose a district to test first; then press lots to test it on those alone.", "info"); return; }
    P.picked = P.picked || new Set();
    if (P.picked.has(id)) P.picked.delete(id); else P.picked.add(id);
    if (!P.picked.size) P.picked = null;
    reread(R => `${R.tested} on ${R.selected} lot${R.selected === 1 ? "" : "s"}: ${signed(R.totals.change.homes)} homes of capacity.`);
  };
  $$(".pl-lot", el).forEach(g => {
    g.addEventListener("click", () => pick(g.dataset.lot));
    g.addEventListener("keydown", e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); pick(g.dataset.lot); } });
  });
}

/* Takes the memo pane for the planner; called when the role is taken and when the page has finished opening. */
export function openPlanner() {
  if (!isPlanner() || state.run) return false;
  draw();
  return true;
}
