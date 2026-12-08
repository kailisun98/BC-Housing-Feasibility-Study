/* An R1-1 lot at the architect's third step, and in the read: the by-law forms (a single building, a courtyard pair,
   two side by side), the homes laid into them, the ground floor's use, how the upper homes are reached and the mix,
   as Lotwise, Kai's R1-1 tool, offers them (8 Dec 2026: "implement the same options and functionality").

   Nothing here works a figure out. The engine's ffm/r11.py is Lotwise's rules ported; /api/read-design answers with
   `design.r11` {ev, form, option, stats, choices, rules} for whatever was asked, and this draws the choices it offers
   and the result it gives. What is asked is kept by architect.js (`A.d.r11`) and sent back as `design.r11`. */

import { h, fmtNum, marked } from "./core/util.js";

const TYPE_WORD = { b3: "three-bedroom", b2: "two-bedroom", b1: "one-bedroom", b0: "studio" };
const one = s => String(s || "").split(":")[0];
const m2 = x => `${fmtNum(Math.round(Number(x) || 0))} m²`;
const sq = s => String(s ?? "").replace(/m2/g, "m²").replace(/(\d) x (\d)/g, "$1 × $2");
const cl = c => String(c || "").split(" (")[0].replace(/, site.*$/, "");
const dims = b => `${fmtNum(Number(b.width_m).toFixed(1))} × ${fmtNum(Number(b.depth_m).toFixed(1))} m`;

export const isR11 = D => !!(D && D.r11);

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

/* The buildings as configured: each one's size, storeys and what is laid into it, floor by floor. */
export function r11BuildingsHtml(R) {
  const O = (R || {}).option || {};
  return (O.blocks || []).map(b => {
    const floors = (b.floors || []).map(f => `<li><span class="cont">${h(f.name)}</span> ${h(f.units.join(" · "))}${f.core ? " · stair core" : ""}</li>`).join("");
    const homes = (b.unit_list || []).map(u => u.kind ? `${u.key} ${String(u.name).toLowerCase()}` : `${u.key} ${u.beds ? `${u.beds}-bed` : "studio"} ${m2(u.area_est_m2)}`).join(", ");
    return `<div><dt>${h(b.name)}</dt><dd><b>${h(dims(b))}</b> <span class="cont">${h(b.storeys)} storeys, ${h(fmtNum(b.height_m))} m${b.trimmed_from_m ? ` · depth cut from ${h(fmtNum(Number(b.trimmed_from_m).toFixed(1)))} m to keep FSR 1.00` : ""}</span>
        <span class="arch-why">${h(String((b.design || {}).layout || "").replace(/ x /g, " × "))}</span>
        <ul class="r11-floors">${floors}</ul><span class="arch-why">${h(homes)}</span></dd></div>`;
  }).join("");
}

/* The third step's body on an R1-1 lot. `ask` is what the architect has chosen so far ({} = the tool's own start). */
export function r11Body(D, ask, busy, err) {
  const R = D.r11 || {}, C = R.choices || {}, O = R.option || {}, F = R.form || {}, ev = R.ev || {};
  const lane = (D.r11_notes || []).map(n => `<p class="pl-warn">${h(n)}</p>`).join("");
  if (!(C.schemes || []).length) {
    // the lot is below what the schedule asks for a multiplex: said, with the way on
    return `<p class="pl-warn">No multiplex here under R1-1: ${h(String(D.words || "the lot is below the schedule's smallest site").replace(/m2/g, "m²"))}</p>
      <p class="help">A duplex or a single detached house falls under section 3.2 of the schedule, which this step does not lay out. <button type="button" class="btn btn-small" data-go="2">Back to zoning and setbacks</button></p>`;
  }
  const scheme = F.scheme || ask.scheme || "single";
  const chips = C.schemes.map(s => `<button type="button" class="arch-chip" id="r11-scheme-${h(s.key)}" data-r11-scheme="${h(s.key)}" aria-pressed="${scheme === s.key}" title="${h(s.desc || "")}">${h(one(s.name))}</button>`).join("");
  const now = C.schemes.find(s => s.key === scheme) || {};
  const form = `<div class="arch-field"><span class="arch-label" id="r11-form-l">Form</span>
      <div class="arch-chips" role="group" aria-labelledby="r11-form-l">${chips}</div>
      <span class="arch-note">${h(now.desc || "")}</span></div>`;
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
  const picks = `<div class="arch-pair">
      ${select("r11-units", "Number of homes", (C.dwellings || []).map(n => [n, String(n)]), O.units, ten.max_units ? `Up to ${ten.max_units} here: ${one(ten.name).toLowerCase()} (s.${cl(ten.clause)}). The tenure is set at zoning and setbacks.` : "")}
      ${select("r11-ground", "Ground floor", (C.ground_uses || []).map(g => [g.key, g.name]), O.ground_use)}
    </div>
    ${select("r11-access", "Upper homes reached by", acc.map(a => [a.key, a.name + (a.offered === false ? " (does not fit)" : ""), a.offered === false]), O.access, (acc.find(a => a.offered === false) || {}).why || "")}`;
  const mix = O.mix || {}, lim = mix.limits || C.mix_limits || {};
  const hand = !!mix.custom;
  const mins = (mix.limits || {}).min_m2 || {};
  const step = (k, word, max) => `<label class="arch-yard" for="r11-mix-${k}"><span>${word}</span>
      <input type="number" id="r11-mix-${k}" data-r11-mix="${k}" min="0" max="${h(max ?? 0)}" step="1" inputmode="numeric" value="${h(mix[k] ?? 0)}" aria-describedby="r11-mix-n-${k}">
      <span class="arch-note" id="r11-mix-n-${k}">of ${h(max ?? 0)} that fit</span></label>`;
  const mixCtl = hand
    ? `<div class="arch-mix">${step("b3", "Three-bed", lim.max3)}${step("b2", "Two-bed", lim.max2)}${step("b0", "Studio", lim.max0)}</div>
       <p class="arch-note">The rest are one-bedrooms. <button type="button" class="linkish" id="r11-mix-auto">Back to the mix by floor area</button></p>`
    : `<p class="arch-note">By floor area${mins[3] ? `: a three-bedroom from ${h(mins[3])} m², a two-bedroom from ${h(mins[2])}, a one-bedroom from ${h(mins[1])}` : ""}. <button type="button" class="linkish" id="r11-mix-hand" data-b3="${h(mix.b3 || 0)}" data-b2="${h(mix.b2 || 0)}" data-b0="${h(mix.b0 || 0)}">Set the mix by hand</button></p>`;
  const n = Number(O.units) || 0;
  const notes = (O.notes || []).concat(F.notes || []);
  return `${form}${court}${picks}
    <h3 class="pl-sub" id="r11-homes-h">The homes and the buildings</h3>
    <div class="arch-live${busy ? " busy" : ""}" aria-live="polite">
      <p class="arch-homes"><b>${n} ${n === 1 ? "home" : "homes"}</b>${r11MixWords(mix) ? `: ${h(r11MixWords(mix))}` : ""}.</p>
    </div>
    ${mixCtl}
    <dl class="arch-derived r11-derived${busy ? " busy" : ""}">
      ${r11BuildingsHtml(R)}
      <div><dt>Floor area</dt><dd><b>${h(fmtNum(D.gfa_m2))} m²</b>${D.fsr != null ? ` <span class="cont">FSR ${h(Number(D.fsr).toFixed(2))} · every storey full</span>` : ""}</dd></div>
      <div><dt>Lot</dt><dd>${h(fmtNum(Number(ev.frontage).toFixed(1)))} × ${h(fmtNum(Number(ev.site_depth).toFixed(1)))} m, ${h(m2(ev.area))} <span class="cont">· ${h(String((ev.band || {}).clause || "").split(" ")[0] ? `the ${(ev.band || {}).max_units}-home site band, s.${String((ev.band || {}).clause).split(" ")[0]}` : "")}</span></dd></div>
    </dl>
    ${r11ChecksHtml(R, false)}
    ${lane}
    ${notes.length ? `<details class="r11-notes"><summary>${notes.length} note${notes.length === 1 ? "" : "s"} on this form</summary><ul>${notes.map(t => `<li>${h(String(t).replace(/m2/g, "m²"))}</li>`).join("")}</ul></details>` : ""}
    ${err ? `<p class="field-err" role="alert">${h(err)}</p>` : ""}`;
}

/* Wires the step's R1-1 controls: `set(fn)` applies a change to what is asked and reads again. */
export function wireR11(el, ask, set) {
  const $ = s => el.querySelector(s), $$ = s => Array.from(el.querySelectorAll(s));
  const numOr = v => (v === "" || v == null || !Number.isFinite(Number(v)) ? null : Number(v));
  // a change of form, tenure's cap, ground use or access changes which counts fit: the count and the mix start over
  const fresh = a => { delete a.units; delete a.mix; };
  $$("[data-r11-scheme]").forEach(b => b.addEventListener("click", () => set(a => { a.scheme = b.dataset.r11Scheme; fresh(a); })));
  const pick = (id, key, num, restart) => { const s = $(id); if (s) s.addEventListener("change", () => set(a => { a[key] = num ? numOr(s.value) : s.value; if (restart) fresh(a); })); };
  pick("#r11-courtyard", "courtyard_m", true, true);
  pick("#r11-rear", "rear_depth_m", true, true);
  pick("#r11-ground", "ground", false, true);
  pick("#r11-access", "access", false, true);
  const u = $("#r11-units");
  if (u) u.addEventListener("change", () => set(a => { a.units = numOr(u.value); delete a.mix; }));
  const hand = $("#r11-mix-hand");
  if (hand) hand.addEventListener("click", () => set(a => { a.mix = { b3: Number(hand.dataset.b3) || 0, b2: Number(hand.dataset.b2) || 0, b0: Number(hand.dataset.b0) || 0 }; }));
  const auto = $("#r11-mix-auto");
  if (auto) auto.addEventListener("click", () => set(a => { delete a.mix; }));
  $$("[data-r11-mix]").forEach(i => i.addEventListener("change", () => set(a => {
    const mix = { b3: 0, b2: 0, b0: 0 };
    for (const x of $$("[data-r11-mix]")) mix[x.dataset.r11Mix] = Math.max(0, Math.round(numOr(x.value) || 0));
    a.mix = mix;
  })));
}
