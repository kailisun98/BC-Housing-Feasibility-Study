/* An R1-1 lot at the architect's third step, and in the read: the by-law forms (a single building, a courtyard pair,
   two side by side), the homes laid into them, the ground floor's use, how the upper homes are reached and the mix,
   as Lotwise, Kai's R1-1 tool, offers them (8 Dec 2026: "implement the same options and functionality").

   Nothing here works a figure out. The engine's ffm/r11.py is Lotwise's rules ported; /api/read-design answers with
   `design.r11` {ev, form, option, stats, choices, rules, catalogue} for whatever was asked, and this draws the choices
   it offers and the result it gives. What is asked is kept by architect.js (`A.d.r11`) and sent back as `design.r11`.

   The CMHC catalogue (ffm/cmhc_catalogue.py, Lotwise's cmhc.js): `design.r11.catalogue` lists CMHC's British Columbia
   designs as tested on the lot, fitting ones first; asked {scheme: "cmhc", catalogue: key}, the design read is that
   catalogue design, drawn through the same buildings, plans and checks as a by-law form. */

import { h, fmtNum, marked } from "./core/util.js";

const TYPE_WORD = { b3: "three-bedroom", b2: "two-bedroom", b1: "one-bedroom", b0: "studio" };
const CAT = "cmhc";
const one = s => String(s || "").split(":")[0];
const m2 = x => `${fmtNum(Math.round(Number(x) || 0))} m²`;
const sq = s => String(s ?? "").replace(/m2/g, "m²").replace(/(\d) x (\d)/g, "$1 × $2");
const cl = c => String(c || "").split(" (")[0].replace(/, site.*$/, "");
const cap = s => String(s || "").charAt(0).toUpperCase() + String(s || "").slice(1);
const dims = b => `${fmtNum(Number(b.width_m).toFixed(1))} × ${fmtNum(Number(b.depth_m).toFixed(1))} m`;
const isCat = R => ((R || {}).option || {}).source === CAT;

export const isR11 = D => !!(D && D.r11);

/* The catalogue's source and the pages of the designs drawn, with CMHC's own caveat. */
function catalogueCredit(R) {
  const O = (R || {}).option || {}, src = ((R || {}).catalogue || {}).source || {};
  const links = (O.links || []).map(l => `<a href="${h(l.url)}" target="_blank" rel="noopener">${h(l.name)}</a>`).join(", ");
  return `${h(src.name || "CMHC Housing Design Catalogue")}${src.accessed ? `, read ${h(src.accessed)}` : ""}${links ? `: ${links}` : ""}. The designs are illustrative and not for permit; CMHC's own drawings govern.`;
}

/* The sentence after the form's name in the memo's read: whose design it is, and whose rules check it. */
export function r11Lead(R) {
  return isCat(R)
    ? "The design and its homes are CMHC's, from its Housing Design Catalogue; the checks are the R1-1 schedule's multiplex rules (s.3.1), read on the lot's equivalent rectangle."
    : "The form, the homes in it and these checks follow the R1-1 schedule's multiplex rules (s.3.1), read on the lot's equivalent rectangle.";
}

/* The homes by type, in words: "2 two-bedroom, 4 one-bedroom". */
export function r11MixWords(mix) {
  return ["b3", "b2", "b1", "b0"].filter(k => Number((mix || {})[k]) > 0).map(k => `${mix[k]} ${TYPE_WORD[k]}`).join(", ");
}

/* One line for the step's head and the option's name: the form, the homes. */
export function r11Sum(D) {
  const R = D.r11 || {}, O = R.option || {}, F = R.form || {};
  if (!D.storeys) return "R1-1: no multiplex form fits as asked";
  const n = Number(O.units) || 0;
  return [one(F.name) || "R1-1 multiplex", `${n} ${n === 1 ? "home" : "homes"}`, `${fmtNum(D.gfa_m2)} m²`].join(" · ");
}

function select(id, label, options, value, note) {
  return `<div class="arch-field"><label for="${id}">${h(label)}</label>
      <select id="${id}">${options.map(([v, w, off]) => `<option value="${h(v)}"${String(v) === String(value) ? " selected" : ""}${off ? " disabled" : ""}>${h(w)}</option>`).join("")}</select>
      ${note ? `<span class="arch-note">${h(note)}</span>` : ""}</div>`;
}

/* The checks the schedule sets on the homes as configured, each with its clause; then the figures against their limits. */
export function r11ChecksHtml(R, all = true) {
  const O = (R || {}).option || {}, S = (R || {}).stats || {};
  const checks = (O.checks || []).map(c => `<li>${marked(c.ok ? "pass" : "fail", c.ok ? "Met" : "Not met")} <span><b>${h(c.name.charAt(0).toUpperCase() + c.name.slice(1))}:</b> ${h(sq(c.detail))}${c.clause ? ` <span class="cont" title="${h(c.clause)}">s.${h(cl(c.clause))}</span>` : ""}</span></li>`).join("");
  // the step shows the figures that have a limit; the read shows every figure
  const rows = (S.rows || []).filter(r => all || r.ok != null).map(r => `<tr><th scope="row">${h(r.figure)}</th><td>${h(sq(r.value))}</td><td>${h(sq(r.limit))}</td><td>${r.ok == null ? "" : marked(r.ok ? "pass" : "fail", r.ok ? "Within" : "Not met")}</td><td class="cont"${r.clause ? ` title="${h(r.clause)}"` : ""}>${r.clause ? `s.${h(cl(r.clause))}` : ""}</td></tr>`).join("");
  return `${checks ? `<ul class="r11-checks">${checks}</ul>` : ""}
    ${rows ? `<div class="r11-scroll" tabindex="0" role="region" aria-label="The R1-1 figures against their limits"><table class="r11-table"><thead><tr><th scope="col">Figure</th><th scope="col">This form</th><th scope="col">Limit</th><th scope="col">Standing</th><th scope="col">Clause</th></tr></thead><tbody>${rows}</tbody></table></div>` : ""}`;
}

/* What was cut from a building to keep every storey full within FSR 1.00: its depth, and its width once the depth was
   at its least (r11.effective, 8 Dec 2026). */
function cutWords(b) {
  const m = v => `${fmtNum(Number(v).toFixed(1))} m`;
  const cuts = [b.trimmed_from_m ? `depth cut from ${m(b.trimmed_from_m)}` : "", b.narrowed_from_m ? `width cut from ${m(b.narrowed_from_m)}` : ""].filter(Boolean);
  return cuts.length ? h(` · ${cuts.join(" and ")} to keep FSR 1.00`) : "";
}

/* A home's width along its building where its floor is split across, one home deep (r11.py's `shares`, or equal):
   the homes of a hand mix are sized by type, so the walls between them move (8 Dec 2026, the cohousing walk-through:
   "every row is 4.8 m" was read beside homes of 52 to 143 m²). Null on a floor two deep or round a core. */
function homeWidth(b, key) {
  for (const f of b.floors || []) {
    const j = (f.units || []).indexOf(key);
    if (j < 0) continue;
    if (f.core || f.split !== "across") return null;
    const n = f.units.length, sh = Array.isArray(f.shares) && f.shares.length === n ? f.shares[j] : 1 / n;
    return Number(b.width_m) * sh;
  }
  return null;
}

/* The buildings as configured: each one's size, storeys and what is laid into it, floor by floor. */
export function r11BuildingsHtml(R) {
  const O = (R || {}).option || {};
  const blocks = (O.blocks || []).map(b => {
    const floors = (b.floors || []).map(f => `<li><span class="cont">${h(f.name)}</span> ${h(f.units.join(" · "))}${f.core ? " · stair core" : ""}</li>`).join("");
    const wide = u => { const w = homeWidth(b, u.key); return w ? `, ${fmtNum(w.toFixed(1))} m wide` : ""; };
    const homes = (b.unit_list || []).map(u => u.kind ? `${u.key} ${String(u.name).toLowerCase()}${wide(u)}` : `${u.key} ${u.beds ? `${u.beds}-bed` : "studio"}${u.den ? " + den" : ""} ${m2(u.area_est_m2)}${wide(u)}`).join("; ");
    return `<div><dt>${h(b.name)}</dt><dd><b>${h(dims(b))}</b> <span class="cont">${h(b.storeys)} ${Number(b.storeys) === 1 ? "storey" : "storeys"}, ${h(fmtNum(b.height_m))} m${cutWords(b)}</span>
        <span class="arch-why">${h(String((b.design || {}).layout || "").replace(/ x /g, " × "))}</span>
        <ul class="r11-floors">${floors}</ul><span class="arch-why">${h(homes)}${isCat(R) ? " (each a share of the footprint)" : ""}</span></dd></div>`;
  }).join("");
  return blocks + (isCat(R) ? `<div><dt>Source</dt><dd><span class="arch-why">${catalogueCredit(R)}</span></dd></div>` : "");
}

/* The catalogue tested on the lot: the designs that fit, each with a pill that draws it, then the ones that do not,
   each with the rules it fails. */
function catalogueList(R) {
  const cat = R.catalogue || {}, all = cat.options || [];
  const fit = all.filter(o => o.ok), not = all.filter(o => !o.ok);
  const meta = o => [`${o.units} ${o.units === 1 ? "home" : "homes"}`, r11MixWords(o.homes), sq(o.size), `FSR ${Number(o.fsr).toFixed(2)}`].filter(Boolean).join(" · ");
  const rows = fit.map(o => {
    const on = o.key === cat.picked, word = on ? "Drawn" : "Draw it";
    return `<li><span class="r11-cat-what"><b>${h(o.name)}</b> <span class="cont">${h(o.how || "")}</span><span class="r11-cat-meta">${h(meta(o))}</span></span>
      <button type="button" class="arch-chip" data-r11-cat="${h(o.key)}" aria-pressed="${on}" aria-label="${h(`${word}: ${o.name}`)}">${word}</button></li>`;
  }).join("");
  const why = not.map(o => `<li><b>${h(o.name)}</b> <span class="cont">${h(meta(o))}</span>
      <ul class="r11-checks">${(o.failing || []).map(c => `<li>${marked("fail", "Not met")} <span><b>${h(cap(c.name))}:</b> ${h(sq(c.detail))}${c.clause ? ` <span class="cont" title="${h(c.clause)}">s.${h(cl(c.clause))}</span>` : ""}</span></li>`).join("")}</ul></li>`).join("");
  return `<p class="arch-note">${h(cat.words || "")}${fit.length ? " Each is CMHC's design as drawn, placed in the permitted envelope; draw one to read it as the building." : ""}</p>
    ${rows ? `<ul class="r11-cat" aria-label="Catalogue designs that fit this lot">${rows}</ul>` : ""}
    ${why ? `<details class="r11-notes r11-cat-not"${fit.length ? "" : " open"}><summary>${not.length} that do not fit, and why</summary><ul>${why}</ul></details>` : ""}`;
}

/* The third step's body on an R1-1 lot. `ask` is what the architect has chosen so far ({} = the tool's own start).
   `extraChip` is one more Form chip the caller wires itself (architect.js: "Laneway house", 9 Dec 2026). */
export function r11Body(D, ask, busy, err, extraChip = "") {
  const R = D.r11 || {}, C = R.choices || {}, O = R.option || {}, F = R.form || {}, ev = R.ev || {};
  const lane = (D.r11_notes || []).map(n => `<p class="pl-warn">${h(n)}</p>`).join("");
  if (!(C.schemes || []).length) {
    // the lot is below what the schedule asks for a multiplex: said, with the way on
    return `<p class="pl-warn">No multiplex here under R1-1: ${h(String(D.words || "the lot is below the schedule's smallest site").replace(/m2/g, "m²"))}</p>
      <p class="help">A duplex or a single detached house falls under section 3.2 of the schedule, which this step does not lay out. <button type="button" class="btn btn-small" data-go="2">Back to zoning and setbacks</button></p>
      ${extraChip ? `<div class="arch-chips" role="group" aria-label="Or">${extraChip}</div>` : ""}`;
  }
  const scheme = F.scheme || ask.scheme || "single";
  // the by-law forms, then CMHC's catalogue designs tested on the lot (Lotwise's "CMHC catalogue" source)
  const cat = R.catalogue ? { key: CAT, name: "CMHC catalogue", n: R.catalogue.fit,
    desc: "CMHC's British Columbia designs as drawn, tested on this lot: alone, the rowhouse in a longer row, the catalogue's courtyard pair, a design with an accessory unit behind it, and two side by side." } : null;
  const chips = C.schemes.map(s => `<button type="button" class="arch-chip" id="r11-scheme-${h(s.key)}" data-r11-scheme="${h(s.key)}" aria-pressed="${scheme === s.key}" title="${h(s.desc || "")}">${h(one(s.name))}</button>`).join("")
    + (cat ? `<button type="button" class="arch-chip" id="r11-scheme-${CAT}" data-r11-scheme="${CAT}" aria-pressed="${scheme === CAT}" title="${h(cat.desc)}">${h(cat.name)} <span>${h(cat.n)} fit</span></button>` : "")
    + extraChip;
  const now = scheme === CAT && cat ? cat : C.schemes.find(s => s.key === scheme) || {};
  const form = `<div class="arch-field"><span class="arch-label" id="r11-form-l">Form</span>
      <div class="arch-chips" role="group" aria-labelledby="r11-form-l">${chips}</div>
      <span class="arch-note">${h(now.desc || "")}</span></div>`;
  if (scheme === CAT && cat) return `${form}${catalogueList(R)}${D.storeys ? `${commonHome(R)}${drawnHtml(D, R, busy, err, lane)}` : `${lane}${err ? `<p class="field-err" role="alert">${h(err)}</p>` : ""}`}`;
  const court = scheme === "courtyard" ? `<div class="arch-pair">
      ${select("r11-courtyard", "Courtyard (m)", (C.courtyards_m || []).map(v => [v, `${fmtNum(v)} m`]), (F.params || {}).courtyard_m ?? ask.courtyard_m)}
      ${select("r11-rear", "Rear building depth (m)", (C.rear_depths_m || []).map(v => [v, `${fmtNum(v)} m`]), (F.params || {}).rear_depth_m ?? ask.rear_depth_m)}
    </div>` : "";
  if (!D.storeys) {
    // this form does not fit the lot: its reason, and the forms still to choose from
    return `${form}${court}<p class="pl-warn">${h(String(D.words || "This form does not fit the lot.").replace(/m2/g, "m²"))}</p>${lane}`;
  }
  const ten = (C.tenures || []).find(t => t.key === O.tenure) || {};
  const acc = C.access || [];
  const accNow = acc.find(a => a.key === O.access) || {};
  // rowhouses or the tool's pick (8 Dec 2026, Kai: "rowhouses should work?"), each with the most homes it lays out here
  const hs = C.homes_as || [], asNow = O.homes_as || "any", rows = asNow === "rows";
  const homesAs = hs.length ? `<div class="arch-field"><span class="arch-label" id="r11-homes-as-l">Homes laid out as</span>
      <div class="arch-chips" role="group" aria-labelledby="r11-homes-as-l">${hs.map(x => `<button type="button" class="arch-chip" id="r11-homes-as-${h(x.key)}" data-r11-homes-as="${h(x.key)}" aria-pressed="${asNow === x.key}"${x.offered ? "" : " disabled"} title="${h(x.offered ? x.note : x.why || "")}">${h(x.key === "any" ? "The tool's pick" : x.name)}${x.most ? ` <span>up to ${h(x.most)}</span>` : ""}</button>`).join("")}</div>
      <span class="arch-note">${h((hs.find(x => x.key === asNow) || {}).note || "")}</span></div>` : "";
  const units = select("r11-units", "Number of homes", (C.dwellings || []).map(n => [n, String(n)]), O.units, ten.max_units ? `Up to ${ten.max_units} here: ${one(ten.name).toLowerCase()} (s.${cl(ten.clause)}). The tenure is set at zoning and setbacks.` : "");
  // a row has homes on its ground floor and no upper home for a stair to reach: a shop, a day care or a shared stair is
  // not asked of it; the residents' shared space is, as a whole row, the common house (8 Dec 2026)
  const grounds = (C.ground_uses || []).filter(g => !rows || g.key === "residential" || g.key === "collective")
    .map(g => [g.key, rows ? (g.key === "collective" ? "A common house" : "Homes only") : g.name]);
  const ground = select("r11-ground", rows ? "Shared space" : "Ground floor", grounds, O.ground_use);
  const picks = rows ? `<div class="arch-pair">${units}${ground}</div>` : `<div class="arch-pair">
      ${units}
      ${ground}
    </div>
    ${select("r11-access", "Upper homes reached by", acc.map(a => [a.key, a.name + (a.offered === false ? " (does not fit)" : ""), a.offered === false]), O.access, (acc.find(a => a.offered === false) || {}).why || "")}`;
  const mixCtl = mixChooser(O.mix || {});
  return `${form}${court}${homesAs}${picks}${sharedRooms(C, O, rows)}${drawnHtml(D, R, busy, err, lane, mixCtl, ask)}`;
}

/* A catalogue design and the group's common house (9 Dec 2026, Kai: "allow residents to add a common house space for all
   the development options"): one of its homes given to it (limits.r11_common_home, the smallest home, of the smallest
   building where there are two), or every home kept. Offered to a cohousing group on a design of two homes or more. */
function commonHome(R) {
  const O = (R || {}).option || {}, ch = O.common_home;
  if (document.documentElement.dataset.role !== "cohousing" || (!ch && Number(O.units) < 2)) return "";
  const chip = (v, w) => `<button type="button" class="arch-chip" data-r11-common-home="${v}" aria-pressed="${!!ch === (v === "1")}">${h(w)}</button>`;
  const note = ch
    ? `Home ${ch.key}${ch.building ? ` of the ${String(ch.building).toLowerCase()}` : ""}, about ${fmtNum(Math.round(Number(ch.area_m2) || 0))} m², is the residents' shared space: ${O.units} ${Number(O.units) === 1 ? "home" : "homes"} are left.`
    : "Every home of the design is a home; the shared spaces go in a house kept on the lot, or nowhere yet.";
  return `<div class="arch-field"><span class="arch-label" id="r11-common-home-l">The group's common house</span>
      <div class="arch-chips" role="group" aria-labelledby="r11-common-home-l">${chip("1", "One home as the common house")}${chip("0", "Every home a home")}</div>
      <span class="arch-note">${h(note)}</span></div>`;
}

/* How many of the first building's ground-floor cells (with rowhouses, whole rows) are the residents' shared rooms
   (8 Dec 2026, the cohousing walk-through: the group's shared spaces go in them, cohousing.place). Each choice says the
   most homes it leaves that meet the family-unit minimum (r11.configure's own pick) and the floor of one room; more rooms
   can leave more homes (a whole shared ground floor under stacked flats), so no order is promised. Shown with the
   collective space only. */
function sharedRooms(C, O, rows) {
  const ch = C.common || [];
  if (!ch.length || O.ground_use !== "collective") return "";
  const now = Number(O.common) || 1;
  const chips = ch.map(c => `<button type="button" class="arch-chip" data-r11-common="${h(c.key)}" aria-pressed="${now === c.key}"${c.offered ? "" : " disabled"} title="${h(c.offered ? `${c.name}${c.room_m2 ? `, about ${fmtNum(c.room_m2)} m² each` : ""}, up to ${c.most} homes` : c.why || "")}">${h(c.name)} <span>${c.offered ? `${h(c.most)} ${c.most === 1 ? "home" : "homes"}` : "none fit"}</span></button>`).join("");
  const cur = ch.find(c => c.key === now) || {};
  return `<div class="arch-field"><span class="arch-label" id="r11-common-l">${rows ? "Common houses" : "Shared rooms"}</span>
      <div class="arch-chips" role="group" aria-labelledby="r11-common-l">${chips}</div>
      <span class="arch-note">${cur.room_m2 ? `About ${h(fmtNum(cur.room_m2))} m² ${rows ? "a floor in each house" : "each"}, in the ${rows ? "first row" : "first building's ground floor"}: ` : ""}the residents' own rooms, not homes, where the shared spaces go. Each choice gives the most homes it leaves that still meet the family-unit minimum.</span></div>`;
}

/* The homes by type (8 Dec 2026, Kai: "Allow architect to choose unit count ... look at total area available and show
   whats buildable"): a count of each type, each with the most of it the floor area still holds with the other counts as
   they are (the engine's `mix.limits.room`, r11.mix_room), and what the floor area holds as an example. A change sends
   all four counts; the homes are their sum. "By floor area" goes back to the tool's own mix. */
const MIX_STEPS = [["b3", "Three-bed", 3], ["b2", "Two-bed", 2], ["b1", "One-bed", 1], ["b0", "Studio", 0]];
const MIX_PLURAL = { b3: ["three-bedroom", "three-bedrooms"], b2: ["two-bedroom", "two-bedrooms"], b1: ["one-bedroom", "one-bedrooms"], b0: ["studio", "studios"] };

export function mixCountWords(m) {
  const parts = MIX_STEPS.filter(([k]) => Number((m || {})[k]) > 0).map(([k]) => `${m[k]} ${MIX_PLURAL[k][Number(m[k]) === 1 ? 0 : 1]}`);
  return parts.length > 1 ? `${parts.slice(0, -1).join(", ")} and ${parts[parts.length - 1]}` : parts[0] || "";
}

function mixChooser(mix) {
  const lim = mix.limits || {}, room = lim.room || {}, mins = room.min_m2 || lim.min_m2 || {};
  const hand = !!mix.custom;
  // before a count is set, the tool's own mix stands in the boxes as placeholders and each type's most is the most of
  // it alone (with the tool's mix counted, a lot whose cap it fills offered "of 0 that fit" for every other type)
  const alone = room.alone || room;
  const step = (k, word, t) => {
    const v = Number(mix[k]) || 0, max = hand ? Math.max(v, Number(room[`max${t}`]) || 0) : Number(alone[`max${t}`]) || 0;
    return `<label class="arch-yard" for="r11-mix-${k}"><span>${word}</span>
      <input type="number" id="r11-mix-${k}" data-r11-mix="${k}" min="0" max="${h(max)}" step="1" inputmode="numeric" ${hand ? `value="${h(v)}"` : `value="" placeholder="${h(v)}"`} aria-describedby="r11-mix-n-${k}">
      <span class="arch-note" id="r11-mix-n-${k}">${hand ? `of ${h(max)} that fit` : `up to ${h(max)}`}</span></label>`;
  };
  const ex = mixCountWords(room.example || {});
  return `<div class="arch-mix" role="group" aria-label="Homes by type">${MIX_STEPS.map(([k, w, t]) => step(k, w, t)).join("")}</div>
    <p class="arch-note">${room.home_m2 ? `${h(fmtNum(Math.round(room.home_m2)))} m² for homes${ex ? ` holds, for example, ${h(ex)}` : ""}` : "By floor area"}${mins[3] ? `: a three-bedroom from ${h(mins[3])} m², a two-bedroom from ${h(mins[2])}, a one-bedroom from ${h(mins[1])}, a studio from ${h(mins[0])}` : ""}${room.cap ? `; up to ${h(room.cap)} homes` : ""}.
      ${hand ? `<button type="button" class="linkish" id="r11-mix-auto">Back to the mix by floor area</button>` : "The greyed counts are the tool's own mix: type a count to set the mix by hand, and the others then hold what is left."}</p>`;
}

/* The building as read: its homes, the buildings with what is laid into each, the floor area and the lot, the
   checks, the notes. A by-law form's mix control sits under the homes; a catalogue design's homes are CMHC's. */
/* What was asked and not laid out, said where the homes are (8 Dec 2026, the cohousing walk-through: "Asked six, given
   five", the cut said only in the folded notes): a mix typed by hand, kept through a change of form, that the buildings
   cannot hold; or a count of homes above what they lay out. */
function cutLine(mix, ask, n) {
  if (mix.asked) {
    const want = Object.values(mix.asked).reduce((t, v) => t + (Number(v) || 0), 0);
    return `Your mix, ${mixCountWords(mix.asked)}, does not fit ${want > n ? `these buildings: they lay out ${n} ${n === 1 ? "home" : "homes"}` : "this floor area"}; laid out as ${mixCountWords(mix)}. The mix you typed is kept: change the form back, or type another.`;
  }
  const u = Number((ask || {}).units);
  return !mix.custom && u > n ? `${u} homes asked; these buildings lay out ${n}.` : "";
}

/* The step's checks against the schedule, folded to their tally (9 Dec 2026, Kai: "too much text in the sidebar"): all
   met reads as one line, opened for the list and the table; one not met keeps it open, so a failure is never hidden. */
function limitsFold(R) {
  const O = (R || {}).option || {}, S = (R || {}).stats || {};
  const tests = (O.checks || []).map(c => !!c.ok).concat((S.rows || []).filter(r => r.ok != null).map(r => !!r.ok));
  if (!tests.length) return "";
  const bad = tests.filter(ok => !ok).length;
  const word = bad ? marked("fail", `${bad} not met`) : marked("pass", `${tests.length} of ${tests.length} met`);
  return `<details class="r11-notes r11-limits"${bad ? " open" : ""}><summary>The schedule's limits: ${word}</summary>${r11ChecksHtml(R, false)}</details>`;
}

function drawnHtml(D, R, busy, err, lane, mixCtl = "", ask = {}) {
  const O = R.option || {}, F = R.form || {}, ev = R.ev || {}, mix = O.mix || {};
  const n = Number(O.units) || 0;
  const notes = (O.notes || []).concat(F.notes || []);
  const cut = cutLine(mix, ask, n);
  return `<h3 class="pl-sub" id="r11-homes-h">The homes and the buildings</h3>
    <div class="arch-live${busy ? " busy" : ""}" aria-live="polite">
      <p class="arch-homes"><b>${n} ${n === 1 ? "home" : "homes"}</b>${r11MixWords(mix) ? `: ${h(r11MixWords(mix))}` : ""}.</p>
      ${cut ? `<p class="arch-note warn-text">${h(cut)}</p>` : ""}
    </div>
    ${mixCtl}
    <dl class="arch-derived r11-derived${busy ? " busy" : ""}">
      ${r11BuildingsHtml(R)}
      <div><dt>Floor area</dt><dd><b>${h(fmtNum(D.gfa_m2))} m²</b>${D.fsr != null ? ` <span class="cont">FSR ${h(Number(D.fsr).toFixed(2))} · ${isCat(R) ? "the catalogue's gross building area" : "every storey full"}</span>` : ""}</dd></div>
      <div><dt>Lot</dt><dd>${h(fmtNum(Number(ev.frontage).toFixed(1)))} × ${h(fmtNum(Number(ev.site_depth).toFixed(1)))} m, ${h(m2(ev.area))} <span class="cont">· ${h(String((ev.band || {}).clause || "").split(" ")[0] ? `the ${(ev.band || {}).max_units}-home site band, s.${String((ev.band || {}).clause).split(" ")[0]}` : "")}</span></dd></div>
    </dl>
    ${limitsFold(R)}
    ${lane}
    ${notes.length ? `<details class="r11-notes"><summary>${notes.length} note${notes.length === 1 ? "" : "s"} on this ${isCat(R) ? "design" : "form"}</summary><ul>${notes.map(t => `<li>${h(String(t).replace(/m2/g, "m²"))}</li>`).join("")}</ul></details>` : ""}
    ${err ? `<p class="field-err" role="alert">${h(err)}</p>` : ""}`;
}

/* Wires the step's R1-1 controls: `set(fn)` applies a change to what is asked and reads again. */
export function wireR11(el, ask, set) {
  const $ = s => el.querySelector(s), $$ = s => Array.from(el.querySelectorAll(s));
  const numOr = v => (v === "" || v == null || !Number.isFinite(Number(v)) ? null : Number(v));
  // a change of form, tenure's cap, ground use or access changes which counts fit: the count starts over, a mix typed by
  // hand is kept and laid out again, and where the new form cannot hold it the homes line says what was cut (8 Dec 2026,
  // the cohousing walk-through: run B lost the group's two three-bedrooms without a word)
  const fresh = a => { delete a.units; if (!(a.mix && a.mix.b1 != null)) delete a.mix; };
  $$("[data-r11-scheme]").forEach(b => b.addEventListener("click", () => set(a => { a.scheme = b.dataset.r11Scheme; fresh(a); })));
  // a catalogue design that fits: drawn as the building (the engine falls back to the first that fits)
  $$("[data-r11-cat]").forEach(b => b.addEventListener("click", () => { if (b.getAttribute("aria-pressed") !== "true") set(a => { a.scheme = CAT; a.catalogue = b.dataset.r11Cat; }); }));
  // rowhouses or the tool's pick: the counts that fit change, so the count and the mix start over
  $$("[data-r11-homes-as]").forEach(b => b.addEventListener("click", () => { if (b.getAttribute("aria-pressed") !== "true") set(a => { a.homes_as = b.dataset.r11HomesAs; fresh(a); }); }));
  const pick = (id, key, num, restart) => { const s = $(id); if (s) s.addEventListener("change", () => set(a => { a[key] = num ? numOr(s.value) : s.value; if (restart) fresh(a); })); };
  pick("#r11-courtyard", "courtyard_m", true, true);
  pick("#r11-rear", "rear_depth_m", true, true);
  pick("#r11-ground", "ground", false, true);
  pick("#r11-access", "access", false, true);
  // how many shared rooms (or common houses): the homes that fit change, so the count and the mix start over
  $$("[data-r11-common]").forEach(b => b.addEventListener("click", () => { if (b.getAttribute("aria-pressed") !== "true") set(a => { a.common = Number(b.dataset.r11Common); fresh(a); }); }));
  // a catalogue design's home given to the common house, or kept a home (9 Dec 2026)
  $$("[data-r11-common-home]").forEach(b => b.addEventListener("click", () => { if (b.getAttribute("aria-pressed") !== "true") set(a => { a.common_home = b.dataset.r11CommonHome === "1"; }); }));
  // a change asked from elsewhere on the step (the households' "Give them the ground floor", cohousing.js roomsLine)
  $$("[data-r11-set]").forEach(b => b.addEventListener("click", () => {
    let ask = null;
    try { ask = JSON.parse(b.dataset.r11Set); } catch (e) { return; }
    if (ask && typeof ask === "object") set(a => { Object.assign(a, ask); fresh(a); });
  }));
  const u = $("#r11-units");
  if (u) u.addEventListener("change", () => set(a => { a.units = numOr(u.value); delete a.mix; }));
  const auto = $("#r11-mix-auto");
  if (auto) auto.addEventListener("click", () => set(a => { delete a.mix; }));
  // every count is sent, so the engine takes their sum as the homes (r11 `mix` with b1)
  $$("[data-r11-mix]").forEach(i => i.addEventListener("change", () => set(a => {
    const mix = { b3: 0, b2: 0, b1: 0, b0: 0 };
    for (const x of $$("[data-r11-mix]")) mix[x.dataset.r11Mix] = Math.max(0, Math.round(numOr(x.value) || 0));
    a.mix = mix;
    delete a.units;
  })));
}
