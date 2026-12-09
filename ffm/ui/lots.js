/* The house on each lot of an assembly, and the group's common house (9 Dec 2026, Kai: "if selecting multiple lots, there
   should be option to keep one house and transform the rest or allow the user to pick a mix"; "also allow residents to
   add a common house space for all the development options").

   `site.lot_plans` {lot key: "keep" | "common_house" | "rebuild"} says what becomes of each lot's house where the owner
   keeps one house (`site.intent` "keep_one") or chooses lot by lot ("mix"); boundary.buildings_staying is the engine's
   reading, LOT_PLANS here its twin (a test keeps the keys equal). `site.common_house` is where a cohousing group's common
   house goes, whatever is kept: "kept" (a house that stays, which is `site.kept_as` "common_house" for the engine), "new"
   (the new building: an R1-1 form's ground floor, or one of a catalogue design's homes; limits.r11_design reads it) or
   "none". `syncHouses` keeps the four answers in step after any one of them changes. */

import { h } from "./core/util.js";

export const LOT_PLANS = [["keep", "Keep the house as homes"], ["common_house", "Keep it as the group's common house"], ["rebuild", "Take it down for the new building"]];

/* The lots of an assembly ([] for a single lot), each with its key as boundary.lot_key gives it. */
export const assemblyLots = site => {
  const a = site && site.assembly;
  return a && Array.isArray(a.lots) && a.lots.length > 1 ? a.lots : [];
};
export const lotKey = (lot, i) => String((lot && (lot.site_id || lot.id)) || i);
export const lotName = (lot, i) => (lot && lot.address) || `Lot ${i + 1}`;
const byLot = site => (site && site.lot_plans && typeof site.lot_plans === "object" ? site.lot_plans : {});
const coop = () => typeof document !== "undefined" && document.documentElement.dataset.role === "cohousing";
const lotWise = site => ["keep_one", "mix"].includes((site || {}).intent) && assemblyLots(site).length > 0;

/* The lot whose house stays where one does (intent "keep_one"). */
export function keptLot(site) {
  const lots = assemblyLots(site), p = byLot(site);
  const i = lots.findIndex((l, j) => p[lotKey(l, j)] && p[lotKey(l, j)] !== "rebuild");
  return i >= 0 ? lotKey(lots[i], i) : (lots.length ? lotKey(lots[0], 0) : null);
}

/* The control at 01 and in the Site schedule: one select of the lots where one house stays, else a select a lot. The
   common house is offered to a cohousing group only, or where a lot already holds it. */
export function lotPlansControl(site, labelId, idBase = "lot-plan") {
  const lots = assemblyLots(site);
  if (!lots.length) return `<span class="cont">One lot: the house question above answers it.</span>`;
  const p = byLot(site);
  if (site.intent === "keep_one") {
    const kept = keptLot(site);
    return `<select data-lot-one aria-labelledby="${h(labelId)}">${lots.map((l, i) => `<option value="${h(lotKey(l, i))}"${lotKey(l, i) === kept ? " selected" : ""}>The house on ${h(lotName(l, i))}</option>`).join("")}</select>`;
  }
  const opts = LOT_PLANS.filter(([k]) => k !== "common_house" || coop() || Object.values(p).includes("common_house"));
  return `<div class="lot-plans" role="group" aria-labelledby="${h(labelId)}">${lots.map((l, i) => {
    const k = lotKey(l, i), id = `${idBase}-${k.replace(/\W/g, "-")}`;
    return `<label class="lot-plan" for="${h(id)}"><span>${h(lotName(l, i))}</span><select id="${h(id)}" data-lot-plan="${h(k)}">${opts.map(([v, w]) => `<option value="${v}"${(p[k] || "keep") === v ? " selected" : ""}>${h(w)}</option>`).join("")}</select></label>`;
  }).join("")}</div>`;
}

/* The plans after a person picked the lot whose house stays, or one lot's plan. */
export function plansKeepingOne(site, key) {
  const asCommon = site.common_house === "kept" || site.kept_as === "common_house";
  return Object.fromEntries(assemblyLots(site).map((l, i) => [lotKey(l, i), lotKey(l, i) === key ? (asCommon && coop() ? "common_house" : "keep") : "rebuild"]));
}
export function plansWith(site, key, plan) {
  const p = { ...Object.fromEntries(assemblyLots(site).map((l, i) => [lotKey(l, i), "keep"])), ...byLot(site), [key]: plan };
  // one common house: a second lot given it takes it from the first
  if (plan === "common_house") for (const k of Object.keys(p)) if (k !== key && p[k] === "common_house") p[k] = "keep";
  return p;
}

/* In words, for the status line: "the house on 1 of 3 lots stays". */
export function lotPlansWords(site, plans) {
  const lots = assemblyLots(site), p = plans || byLot(site);
  if (!lots.length) return "";
  const kept = lots.filter((l, i) => (p[lotKey(l, i)] || "keep") !== "rebuild").length;
  const common = lots.findIndex((l, i) => p[lotKey(l, i)] === "common_house");
  return `the house on ${kept} of ${lots.length} lots ${kept === 1 ? "stays" : "stay"}${common >= 0 ? `, the one on ${lotName(lots[common], common)} as the common house` : ""}`;
}

/* The answers kept in step after `key` changed: the lot plans follow the intent; "the buildings on the lot stay" follows
   the plans; the common house follows a lot given it, and the other way round; a common house in a kept house goes
   where nothing is kept. Mutates `site`. */
export function syncHouses(site, key) {
  if (!site) return;
  const lots = assemblyLots(site);
  if (key === "intent") {
    if (lotWise(site)) {
      const p = byLot(site);
      site.lot_plans = site.intent === "keep_one" ? plansKeepingOne(site, keptLot(site))
        : Object.fromEntries(lots.map((l, i) => [lotKey(l, i), p[lotKey(l, i)] || "keep"]));
    } else delete site.lot_plans;
  }
  if (lotWise(site) && site.lot_plans) site.keep_existing_buildings = Object.values(site.lot_plans).some(v => v !== "rebuild");
  else if (key === "intent") site.keep_existing_buildings = site.intent ? site.intent !== "rebuild" : null;
  const plans = lotWise(site) ? site.lot_plans : null;
  if (key === "common_house") {
    if (site.common_house === "kept") {
      site.kept_as = "common_house";
      if (plans && !Object.values(plans).includes("common_house")) {
        const k = Object.keys(plans).find(x => plans[x] === "keep");
        if (k) plans[k] = "common_house";
      }
    } else {
      if (site.kept_as === "common_house") site.kept_as = null;
      if (plans) for (const k of Object.keys(plans)) if (plans[k] === "common_house") plans[k] = "keep";
    }
  } else if (plans) {
    if (Object.values(plans).includes("common_house")) { site.kept_as = "common_house"; site.common_house = "kept"; }
    else if (site.common_house === "kept" || site.kept_as === "common_house") { site.kept_as = null; if (site.common_house === "kept") site.common_house = null; }
  } else if (key === "kept_as") {
    if (site.kept_as === "common_house") site.common_house = "kept";
    else if (site.common_house === "kept") site.common_house = null;
  }
  // nothing stays: no common house in a kept one
  if (site.keep_existing_buildings !== true && (site.common_house === "kept" || site.kept_as === "common_house")) {
    if (site.common_house === "kept") site.common_house = null;
    site.kept_as = null;
  }
}
