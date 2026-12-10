/* Cohousing on the page (30 Nov 2026, the generalist plan's WP7): at stop 02, the spaces the group shares and the
   bedroom mixes the floor takes once they are out; in the memo, the group's table: households, shared spaces and their
   share of the floor, what each kind of home carries in floor and in cost. The arithmetic is the engine's
   (ffm/cohousing.py); this asks, shows and puts the answers on the option. The shared spaces are the option's own
   programs (option.layout.extra_programs), so the plans, the package and the Revit schedule already carry them. */

import { $, $$, fmtNum, h, marked, setStatus, toast, todayISO } from "./core/util.js";
import { guide, state } from "./core/state.js";
import { postJSON } from "./core/api.js";
import { OPTION_FIELDS } from "./fields.js";
import { renderForm } from "./schedule.js";
import { onOptionChange } from "./files.js";

const isCohousing = () => (document.documentElement.dataset.role || "") === "cohousing" || !!(state.option && state.option.cohousing === true);
const UNIT_LABEL = { studio: "studio", one_bed: "1-bed", two_bed: "2-bed", three_bed_plus: "3-bed+", four_bed: "4-bed" };
const mixWords = units => Object.entries(units).filter(([, n]) => n).map(([k, n]) => `${n} ${UNIT_LABEL[k] || k}`).join(", ");
const money = n => (n == null ? "not worked out" : `$${fmtNum(Math.round(n / 1000) * 1000)}`);     // to the thousand: a catalogue figure is no finer
const perMonth = n => (n == null ? "" : `$${fmtNum(Math.round(n / 10) * 10)}`);     // a month to the ten dollars: to the thousand it said $4,000 for $4,231

/* What a month rests on, in a sentence (the month back, 9 Dec 2026): the down payment, the rate (the banks' posted five-year
   rate unless the group gave its own: a lender usually offers less) and the years (40 unless given: a building's loan can run
   that long, a household's own mortgage usually 25 to 30). Used by the card, answer 4 and the group's summary. */
export function monthTerms(t) {
  if (!t || t.rate_pct == null) return "";
  return `A month is the share less a ${fmtNum(t.down_pct)}% down payment${t.down_own ? " (the group's)" : ""}, repaid at ${t.rate_pct}%`
    + (t.rate_own ? " (the group's)" : ", the banks' posted five-year rate (a lender usually offers less),")
    + ` over ${t.years} years${t.years_own ? " (the group's)" : " (a household's own mortgage usually runs 25 to 30)"}; property tax, insurance and running costs are not in it.`;
}

let stageOption = null;       // the option the card last drew: the suggestion with the group's choices, or the page's own
// the house kept on the lot as the group's common house (5 Dec 2026, wish list piece 2): the shared spaces go in it
// (option.common_house.shared), not in the new building, so the plans do not place them (cohousing.common_house)
const inHouse = () => !!(state.site && state.site.keep_existing_buildings === true && state.site.kept_as === "common_house");
const spaces = list => (Array.isArray(list) ? list : []).filter(x => x && x.label && Number(x.area_m2) > 0);
const sharedOf = o => spaces(inHouse() ? o && o.common_house && o.common_house.shared : o && o.layout && o.layout.extra_programs);

/* The group's list where the site says it stands: in the kept house, or in the new building. Called whenever the
   option is staged or taken, and when the answer at 01 changes, so a list moves with the answer. */
export function placeShared(o) {
  if (!o || !(o.cohousing === true || isCohousing())) return o;
  const lay = o.layout && typeof o.layout === "object" ? o.layout : null;
  const inNew = spaces(lay && lay.extra_programs), inOld = spaces(o.common_house && o.common_house.shared);
  if (inHouse() && inNew.length && !inOld.length) { o.common_house = { shared: inNew.map(x => ({ ...x })) }; lay.extra_programs = []; }
  else if (!inHouse() && inOld.length) { o.layout = lay || {}; o.layout.extra_programs = inNew.concat(inOld.map(x => ({ ...x }))); delete o.common_house; }
  return o;
}

/* While the option on the stage is still a suggestion (not yet taken at Continue), the group's choices are kept in
   `guide.coh` {shared, units} and laid over it: on the card (route-stage.js stageOptionNow) and when it is taken
   (guide.js useSuggestionNow). Once there is an option of the page's own, they are written to it as well. */
const suggesting = () => !!(guide.suggestion && !guide.suggestionUsed);

export function applyCohousing(o) {
  const c = guide.coh;
  if (!o || !c) return placeShared(o);
  if (Array.isArray(c.shared)) {
    const list = c.shared.map(x => ({ ...x }));
    o.layout = o.layout && typeof o.layout === "object" ? o.layout : {};
    if (inHouse()) { o.common_house = { shared: list }; o.layout.extra_programs = []; }
    else { o.layout.extra_programs = list; delete o.common_house; }
  }
  if (c.units) o.units = { ...c.units };
  o.cohousing = true;
  return o;
}

function keep(change) {
  guide.coh = { ...(guide.coh || {}), ...change };
  if (!suggesting() && state.option) { applyCohousing(state.option); onOptionChange(change.units ? "units" : inHouse() ? "common_house" : "layout.extra_programs"); }
  guide.cohousing = null;      // the mixes are read again with the new shared area
}

/* The line over the table where the group keeps the house as its common house: its floor, and whether the list fits. */
function houseLine(C) {
  const ch = C && C.common_house;
  if (!inHouse()) return "";
  if (!ch) return `<p class="dd-line">The shared spaces below go in the house you keep, the common house. The plans do not place them in the new building.</p>`;
  const tight = ch.fits === false;
  return `<p class="dd-line${tight ? " warn-text" : ""}">In the house you keep, the common house: ${ch.floor_m2 ? `about <b>${h(fmtNum(Math.round(ch.floor_m2)))} m²</b> of floor` : "its floor is not known (enter it at 01)"}.`
    + (ch.holds_m2 ? ` The shared spaces take ${h(fmtNum(Math.round(ch.holds_m2)))} m²${ch.fits === true ? ", which it holds" : tight ? `, more than it has: make some smaller` : ""}.` : "")
    + ` The new building gives none of its floor to them.</p>`;
}

function setShared(list) {
  keep({ shared: list.map(x => ({ label: String(x.label).trim(), area_m2: Math.round(Number(x.area_m2) * 10) / 10 })) });
}

/* What the engine says before a run: the usual shared spaces for the households on the option, and the mixes. */
async function load(option, renderAgain) {
  if (!state.site || !option || guide.cohousingBusy) return;
  guide.cohousingBusy = true;
  try {
    guide.cohousing = await postJSON("/api/cohousing", { site: state.site, option, as_of: ($("#as-of") || {}).value || todayISO() });
  } catch (e) {
    guide.cohousing = { error: e.message };
  } finally {
    guide.cohousingBusy = false;
    if (renderAgain) renderAgain();
  }
}

/* How many households the zoning allows before any mix is chosen (5 Dec 2026, the cohousing walk-through: mixes of 7
   to 10 were offered, then the run said "7 homes exceed the schedule's 6"). */
function capLine(cap) {
  if (!cap) return "";
  const d = (state.site && (state.site.tested_district || state.site.zoning_district)) || "The zoning";
  return `<p class="dd-line coh-cap">${h(d)} allows up to <b>${h(cap.homes)} homes</b> on a lot outright${h(cap.words)} <span class="cont">(${h(cap.clause)})</span>. A mix with more households needs a rezoning, which only City Council can grant.</p>`;
}

/* Where the option is an R1-1 form (8 Dec 2026, the cohousing walk-through): the room each shared space has, from the
   engine's first fit into the form's shared rooms (cohousing.place, the same the plans draw), or that it has none. */
function roomOf(C, s) {
  const list = (C && C.rooms && C.shared) || [];
  const hit = list.find(x => x.in !== "common_house" && x.label === s.label && Number(x.area_m2) === Number(s.area_m2));
  if (!hit) return "";
  return hit.room ? `<span class="cont">${h(hit.room)}</span>` : marked("uncertain", "No room");
}

/* The line under the list on an R1-1 form: how its shared rooms hold the list, and, at the architect's step 03 where the
   form's controls are (`withControls`), a button that gives what has no room a place: the ground floor's collective
   space, or one more shared room (a common house with rowhouses). r11.js wires [data-r11-set]. */
function roomsLine(C, withControls) {
  const R = C && C.rooms;
  if (!R) return "";
  const m2 = x => `${fmtNum(Math.round(x))} m²`;
  const word = R.rows ? "common house" : "shared room";
  const btn = (ask, label) => withControls ? ` <button type="button" class="btn btn-small" data-r11-set="${h(JSON.stringify(ask))}">${h(label)}</button>` : "";
  if (!R.rooms.length) {
    return `<p class="dd-line warn-text coh-rooms">This form's ground floor is homes, so the shared spaces have no room in it.${btn({ ground: "collective" }, R.rows ? "Make a row a common house" : "Give them the ground floor")}`
      + `${withControls ? "" : " The architect gives them one at step 03."}</p>`;
  }
  const n = R.common || 1;
  const free = R.rooms.reduce((t, r) => t + Number(r.free_m2 || 0), 0), most = Math.max(...R.rooms.map(r => Number(r.free_m2 || 0)));
  const whole = Math.max(...R.rooms.map(r => Number(r.area_m2 || 0)));
  const where = `${n} ${word}${n === 1 ? "" : "s"}${R.rows ? "" : " on the ground floor"}, ${m2(R.rooms_m2)}`;
  const listed = xs => h(xs.map(s => `${s.label} ${m2(s.area_m2)}`).join(", "));
  // larger than a whole room (with rowhouses, one floor of a common house): another room of the same size does not help
  const big = R.left.filter(s => Number(s.area_m2) > whole + 1), rest = R.left.filter(s => !big.includes(s));
  if (R.left.length) {
    return `<p class="dd-line warn-text coh-rooms">In ${h(where)}: `
      + (big.length ? `${listed(big)} ${big.length === 1 ? "is" : "are"} larger than a whole room (${h(m2(whole))}${R.rows ? ", one floor of a common house" : ""}): make ${big.length === 1 ? "it" : "them"} smaller, or split ${big.length === 1 ? "it" : "them"} in two. ` : "")
      + (rest.length ? `No room for ${listed(rest)}; the largest room left has ${h(m2(most))}. Make ${rest.length === 1 ? "it" : "them"} smaller, or give ${rest.length === 1 ? "it" : "them"} a room.` : "")
      + `${rest.length && n < 3 ? btn({ ground: "collective", common: n + 1 }, `Make it ${n + 1} ${word}s`) : ""}</p>`;
  }
  return `<p class="dd-line coh-rooms">Every space has a room, in ${h(where)}${free >= 1 ? `; ${h(m2(free))} not yet given a use` : ""}. The plans draw each one where it is listed.</p>`;
}

/* Stop 02's row: "Shared spaces and the mixes that may work". Empty unless the reader is a cohousing planner.
   `withControls`: drawn at the architect's step 03, beside the R1-1 form's own controls. */
export function cohousingBlock(o, renderAgain, withControls = false) {
  if (!isCohousing() || !o) return "";
  const C = guide.cohousing;
  // read again whenever the floor, the homes, the shared area or the R1-1 form's ground floor changed since the last reading
  const r11 = o.r11 || {};
  const key = [o.gfa_m2, Object.values(o.units || {}).join("-"), sharedOf(o).map(s => s.area_m2).join("-"), [r11.scheme, r11.ground, r11.common, r11.homes_as].join(",")].join("|");
  if ((!C || guide.cohousingKey !== key) && !guide.cohousingBusy) { guide.cohousingKey = key; setTimeout(() => load(o, renderAgain), 0); }
  stageOption = o;
  const shared = sharedOf(o);
  const rooms = !!(C && C.rooms) && !inHouse();
  // the room a space has sits under its name: a column of its own pushed Remove out of the sheet's narrow column
  const rows = shared.map((s, i) => `<tr><th scope="row">${h(s.label)}${rooms ? `<span class="coh-room">${roomOf(C, s)}</span>` : ""}</th><td class="num"><input type="number" class="coh-area" data-i="${i}" min="1" step="1" value="${h(s.area_m2)}" aria-label="${h(s.label)}, area in square metres"> m²</td><td><button type="button" class="btn btn-quiet btn-small coh-remove" data-i="${i}" aria-label="Remove ${h(s.label)}">Remove</button></td></tr>`).join("");
  const total = shared.reduce((t, s) => t + Number(s.area_m2), 0);
  const usual = C && C.usual ? C.usual : [];
  const share = inHouse() ? ` <span class="cont">· in the common house</span>` : o.gfa_m2 ? ` <span class="cont">· ${Math.round(total / o.gfa_m2 * 100)}% of the floor</span>` : "";
  const table = houseLine(C) + (shared.length ? `<table class="plain coh-shared"><tbody>${rows}</tbody><tfoot><tr><th scope="row">Shared, in all</th><td class="num"><b>${h(fmtNum(Math.round(total)))} m²</b>${share}</td><td></td></tr></tfoot></table>${rooms ? roomsLine(C, withControls) : ""}`
    : `<p class="help">No shared spaces yet. A group usually shares a common room with a kitchen, a guest room, a workshop and a laundry.</p>`);
  const add = `<div class="form-actions coh-add">
      ${!shared.length && usual.length ? `<button type="button" class="btn btn-small" id="coh-usual">Add the usual shared spaces${C && C.households ? ` for ${C.households} households` : ""}</button>` : ""}
      <label class="field coh-new"><span class="label">Add a space</span><span class="lots-add-row"><input type="text" id="coh-label" placeholder="e.g. Children's room" autocomplete="off"><input type="number" id="coh-m2" min="1" step="1" placeholder="m²" aria-label="Its area in square metres"><button type="button" class="btn btn-small" id="coh-add">Add</button></span></label>
    </div>${!shared.length && usual.length ? `<p class="help">The usual list is this tool's starting sizes, placeholders the group's own brief replaces: ${h(usual.map(u => `${u.label} ${fmtNum(u.area_m2)} m²`).join("; "))}.</p>` : ""}`;
  const mixes = guide.cohousingBusy && !C ? `<p class="help">Working out the mixes the floor takes…</p>`
    : C && C.error ? `<p class="help warn-text">The mixes were not worked out: ${h(C.error)}</p>`
    : C && (C.mixes || []).length ? `${capLine(C.mixes[0].cap)}<table class="plain coh-mixes"><thead><tr><th scope="col">Mix</th><th scope="col">Households</th><th scope="col">Homes</th><th><span class="sr-only">Use</span></th></tr></thead><tbody>${C.mixes.map((m, i) => `<tr${m.over_cap ? ` class="coh-over"` : ""}><th scope="row">${h((m.id.charAt(0).toUpperCase() + m.id.slice(1)).replace(/_/g, " "))} <span class="cont">· ${h(m.note)}</span></th><td class="num"><b>${h(m.households)}</b>${m.over_cap ? `<span class="coh-over-note">over ${h(m.cap.homes)}: a rezoning</span>` : ""}</td><td>${h(mixWords(m.units))}</td><td><button type="button" class="btn btn-small coh-use" data-i="${i}">Use this mix</button></td></tr>`).join("")}</tbody></table>
        <p class="help">What ${h(fmtNum(Math.round(C.mixes[0].net_for_homes_m2)))} m² of home floor holds ${inHouse() ? "with the shared spaces in the common house" : "once the shared spaces are out"}, at the smallest home sizes the rules name plus a tenth. A starting point: the run tests the mix you keep.</p>`
    : C ? `<p class="help">No mix could be worked out: the option has no floor area yet, or the rules hold no home sizes.</p>` : "";
  // an R1-1 form lays out its own homes and their mix (the homes by type under "The homes and the buildings")
  return `<div><dt>Shared spaces</dt><dd><div class="coh-block" id="coh-block">${table}${add}</div></dd></div>
      ${C && C.rooms ? "" : `<div><dt>Mixes that may work</dt><dd><div class="coh-block">${mixes}</div></dd></div>`}`;
}

export function wireCohousing(el, renderAgain) {
  const block = $("#coh-block", el);
  if (!block && !$(".coh-mixes", el)) return;
  const again = () => { if (state.option) renderForm($("#option-form"), OPTION_FIELDS, state.option, onOptionChange); renderAgain(); };
  const usual = $("#coh-usual", el);
  if (usual) usual.addEventListener("click", () => {
    const list = (guide.cohousing && guide.cohousing.usual) || [];
    setShared(list);
    again();
    setStatus(`${list.length} shared spaces added ${inHouse() ? "to the common house" : "to the option"}, ${fmtNum(Math.round(list.reduce((t, s) => t + s.area_m2, 0)))} m² in all: starting sizes, yours to change. `
      + (inHouse() ? "They take none of the new building's floor." : "The plans place them with the homes."), "ok");
  });
  const add = $("#coh-add", el);
  if (add) add.addEventListener("click", () => {
    const label = ($("#coh-label", el).value || "").trim(), area = Number($("#coh-m2", el).value);
    if (!label || !(area > 0)) { toast("Name the space and give its area in square metres.", true); return; }
    setShared(sharedOf(stageOption).concat([{ label, area_m2: area }]));
    again();
  });
  $$(".coh-remove", el).forEach(b => b.addEventListener("click", () => { const list = sharedOf(stageOption).slice(); list.splice(Number(b.dataset.i), 1); setShared(list); again(); }));
  $$(".coh-area", el).forEach(inp => inp.addEventListener("change", () => {
    const list = sharedOf(stageOption).map(x => ({ ...x })), v = Number(inp.value);
    if (!(v > 0)) { inp.value = list[Number(inp.dataset.i)].area_m2; return; }
    list[Number(inp.dataset.i)].area_m2 = v;
    setShared(list);
    again();
  }));
  $$(".coh-use", el).forEach(b => b.addEventListener("click", () => {
    const m = guide.cohousing && guide.cohousing.mixes && guide.cohousing.mixes[Number(b.dataset.i)];
    if (!m) return;
    keep({ units: { ...m.units } });
    again();
    setStatus(`${m.households} households: ${mixWords(m.units)}. The run tests this mix; the plans say how many of the homes fit the building area.`, "ok");
  }));
}

/* The memo's card: the group's table for the run (run.cohousing). */
export function cohousingCardHtml(run) {
  const c = run && run.cohousing;
  if (!c) return "";
  const cost = c.cost;
  const listed = xs => h(xs.map(s => `${s.label} ${fmtNum(s.area_m2)} m²`).join("; "));
  const inOld = (c.shared || []).filter(s => s.in === "common_house"), inNew = (c.shared || []).filter(s => s.in !== "common_house");
  const ch = c.common_house;
  // the house kept as the common house (wish list piece 2): what it holds, and that the new floor and cost carry none of it
  const house = ch ? `<p class="dd-line${ch.fits === false ? " warn-text" : ""}">The common house is the house kept on the lot${ch.floor_m2 ? `, about ${h(fmtNum(Math.round(ch.floor_m2)))} m²` : ""}. `
      + (inOld.length ? `In it: ${listed(inOld)}, <b>${h(fmtNum(Math.round(ch.holds_m2)))} m²</b>${ch.fits === false ? `, more than it has` : ""}. They take none of the new building's floor or cost.` : "No shared spaces are put in it.") + `</p>` : "";
  const shared = house + (inNew.length
    ? `<p class="dd-line">Shared${ch ? " in the new building" : ""}: ${listed(inNew)}. <b>${h(fmtNum(Math.round(c.new_shared_m2 != null ? c.new_shared_m2 : c.shared_m2)))} m²</b> in all${c.shared_share != null ? `, ${Math.round(c.shared_share * 100)}% of the floor` : ""}${cost && cost.shared_cad ? `, about ${h(money(cost.shared_cad))} of the cost` : ""}.</p>`
    : inOld.length ? "" : `<p class="dd-line warn-text">No shared spaces are on the option, so this reads as homes alone. Add them at stop 02.</p>`);
  // a month for each kind of home (8 Dec 2026, the cohousing walk-through: one figure "if split evenly", no month); hidden
  // on 9 Dec 2026 and back the same day over 40 years (Kai: "add it back in"), the rate said to be the banks' posted one
  const month = (c.homes || []).some(x => x.monthly_cad != null), t = c.month || {};
  const rows = (c.homes || []).map(x => `<tr><th scope="row">${h(x.label)}</th><td class="num">${h(x.count)}</td><td class="num">${x.home_m2 != null ? `${h(fmtNum(x.home_m2))} m²` : "<i class=\"muted\">no plans</i>"}</td><td class="num">${x.carries_m2 != null ? `${h(fmtNum(x.carries_m2))} m²` : ""}</td><td class="num">${x.cost_cad != null ? `<b>${h(money(x.cost_cad))}</b>` : `<i class="muted">not worked out</i>`}</td>${month ? `<td class="num">${x.monthly_cad != null ? `<b>${h(perMonth(x.monthly_cad))}</b>` : ""}</td>` : ""}</tr>`).join("");
  const costs = (c.homes || []).map(x => x.cost_cad).filter(x => x != null);
  const range = costs.length ? (Math.min(...costs) === Math.max(...costs) ? money(costs[0]) : `${money(Math.min(...costs))} to ${money(Math.max(...costs))}`) : "";
  return `<section class="card cohousing-card" id="cohousing" aria-labelledby="cohousing-h">
      <h3 id="cohousing-h">For the group: ${h(c.households)} households</h3>
      <p class="dd-line">${c.floor_m2 ? `${h(fmtNum(c.floor_m2))} m² of floor, <b>${h(fmtNum(c.floor_per_household_m2))} m² a household</b> with everything shared counted in.` : "No floor area is on the option."}${cost ? ` The building alone${cost.land_cad ? " and the land" : ""}: about <b>${h(money(cost.total_cad))}</b>${range ? `, <b>${h(range)} a household</b> by the floor each carries` : `, <b>${h(money(cost.per_household_cad))} a household</b> if split evenly`}.` : " The cost is not worked out for this run."}</p>
      ${shared}
      ${rows ? `<div class="table-scroll"><table class="gl-table"><thead><tr><th scope="col">Home</th><th scope="col" class="num">Households</th><th scope="col" class="num">The home</th><th scope="col" class="num">It carries</th><th scope="col" class="num">Its share of the cost</th>${month ? `<th scope="col" class="num">A month</th>` : ""}</tr></thead><tbody>${rows}</tbody></table></div>
      <p class="quiet">"It carries" is the home's own floor${c.split_basis === "drawn" ? " as the plans draw it" : ""} and an equal share of the shared spaces, the corridors and the core; the cost is spread over the floor the same way, so the shares add up to the total.${month ? ` ${h(monthTerms(t))}` : ""}</p>` : ""}
      <p class="quiet">Not counted: ${h((c.not_counted || []).join("; "))}. Placeholders: ${h((c.placeholders || []).join("; "))}.</p>
    </section>`;
}
