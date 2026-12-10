/* The scheme's homes (9 Dec 2026, the planner's second walk, feature 6: "more of the scheme's figures: unit mix,
   parking, the below-market share"). What the architect's package says of its homes, read against the City's two
   policies the rules hold for them: the Below-Market Rental Housing policy for rezonings (secured market rental) and
   the parking minimums. The figures are the scheme's; a blank is said to be blank, never filled in. */
import { h, fmtNum, marked } from "./core/util.js";

const UNIT_ORDER = [["studio", "Studio"], ["one_bed", "One-bedroom"], ["two_bed", "Two-bedroom"], ["three_bed_plus", "Three-bedroom or more"]];
const FAMILY = new Set(["two_bed", "three_bed_plus"]);

/* The rules' own figures (twins of rules/c_city_policies.json cov.below_market_rental and rules/a_zoning_district.json
   cov.parking_minimums; tests/test_planner_third_pass.py keeps them equal). */
export const BELOW_MARKET = { rule_id: "cov.below_market_rental", floor_share: 0.2, discount: 0.2, family_share: 0.35, years: 60,
  title: "the City's Below-Market Rental Housing policy for rezonings" };
export const PARKING = { rule_id: "cov.parking_minimums", per_unit: 0, from: "26 June 2024", title: "the Parking By-law as amended in June 2024" };

/* From the package: the mix asked and drawn, and the figures the option carries. */
export function homesOf(pkg) {
  const o = (pkg && pkg.option) || {}, units = o.units || {};
  const sched = (pkg && pkg.schedule) || [], placed = (pkg && pkg.placed) || [];
  const drawnOf = key => {
    const row = sched.find(r => r.key === key);
    const p = row && placed.find(x => x.id === row.id);
    return p ? p.blocks : null;
  };
  const mix = UNIT_ORDER.map(([key, label]) => ({ key, label, asked: Number(units[key]) || 0, drawn: drawnOf(key) })).filter(r => r.asked || r.drawn);
  const num = v => (v == null || v === "" || Number.isNaN(Number(v)) ? null : Number(v));
  return {
    mix, tenure: o.tenure || null, route: o.rezoning_path || null,
    accessible: num(o.accessible_units), below_share: num(o.below_market_unit_share), below_discount: num(o.below_market_discount),
    years: num(o.housing_agreement_years), parking: num(o.parking_spaces), bicycles: num(o.bicycle_spaces),
    rent_tiers: o.rent_tiers_units && typeof o.rent_tiers_units === "object" ? o.rent_tiers_units : null,
    res_m2: num(o.residential_gfa_m2),
  };
}

const pct = x => `${fmtNum(Math.round(x * 100))}%`;
const share = x => (x == null ? null : x > 1 ? x / 100 : x);      // 20 or 0.2 both mean a fifth

/* What the policy asks of a secured market rental rezoning, line by line: [what, the scheme's, asked, status]. */
export function belowMarketRows(H) {
  if (H.tenure !== "secured_market_rental" || !/rezon/i.test(String(H.route || ""))) return [];
  const homes = H.mix.reduce((s, r) => s + r.asked, 0);
  const fam = homes ? H.mix.filter(r => FAMILY.has(r.key)).reduce((s, r) => s + r.asked, 0) / homes : null;
  const bs = share(H.below_share), bd = share(H.below_discount);
  return [
    ["Homes with two bedrooms or more", fam == null ? "no homes given" : pct(fam), `at least ${pct(BELOW_MARKET.family_share)}`, fam == null ? "uncertain" : fam + 1e-9 >= BELOW_MARKET.family_share ? "pass" : "fail"],
    ["Below-market homes", bs == null ? "not given" : `${pct(bs)} of the homes`, `${pct(BELOW_MARKET.floor_share)} of the residential floor area`, bs == null ? "uncertain" : bs + 1e-9 >= BELOW_MARKET.floor_share ? "conditional" : "fail"],
    ["Discount to market", bd == null ? "not given" : `${pct(bd)} below market`, `at least ${pct(BELOW_MARKET.discount)} below CMHC's average rents`, bd == null ? "uncertain" : bd + 1e-9 >= BELOW_MARKET.discount ? "pass" : "fail"],
    ["Secured for", H.years == null ? "not given" : `${fmtNum(H.years)} years`, `at least ${BELOW_MARKET.years} years`, H.years == null ? "uncertain" : H.years >= BELOW_MARKET.years ? "pass" : "fail"],
  ];
}

export function homesHtml(H, open) {
  if (!H || (!H.mix.length && H.parking == null && H.bicycles == null)) return "";
  const asked = H.mix.reduce((s, r) => s + r.asked, 0), anyDrawn = H.mix.some(r => r.drawn != null);
  const drawn = H.mix.reduce((s, r) => s + (r.drawn || 0), 0);
  const mixRows = H.mix.map(r => `<tr><th scope="row">${h(r.label)}</th><td>${fmtNum(r.asked)}</td><td>${asked ? pct(r.asked / asked) : "—"}</td>${anyDrawn ? `<td>${r.drawn == null ? "—" : fmtNum(r.drawn)}</td>` : ""}</tr>`).join("");
  const fam = asked ? H.mix.filter(r => FAMILY.has(r.key)).reduce((s, r) => s + r.asked, 0) : 0;
  const bm = belowMarketRows(H);
  const bmTable = bm.length ? `<table class="pl-scheme-t pl-homes-bm"><caption>Against ${h(BELOW_MARKET.title)} (${h(BELOW_MARKET.rule_id)})</caption>
      <thead><tr><th scope="col">What</th><th scope="col">Scheme</th><th scope="col">The policy</th><th scope="col">Reads</th></tr></thead>
      <tbody>${bm.map(([k, v, a, st]) => `<tr><th scope="row">${h(k)}</th><td>${h(v)}</td><td>${h(a)}</td><td>${marked(st, st === "pass" ? "meets it" : st === "fail" ? "short of it" : st === "conditional" ? "the scheme gives a share of homes, the policy asks for a share of floor area: confirm" : "to ask the applicant")}</td></tr>`).join("")}</tbody></table>` : "";
  const tiers = H.rent_tiers ? Object.entries(H.rent_tiers).filter(([, n]) => Number(n)).map(([k, n]) => `${fmtNum(n)} ${k.replace(/_/g, " ")}`).join(", ") : "";
  const lines = [
    H.accessible != null ? `${fmtNum(H.accessible)} accessible home${H.accessible === 1 ? "" : "s"}.` : "Accessible homes: not given.",
    tiers ? `Rents by tier: ${h(tiers)}.` : "",
    `Parking: ${H.parking == null ? "not given" : `${fmtNum(H.parking)} space${H.parking === 1 ? "" : "s"}`}; the Parking By-law has required none since ${PARKING.from} (${h(PARKING.rule_id)}).`,
    `Bicycle spaces: ${H.bicycles == null ? "not given" : fmtNum(H.bicycles)}; the Parking By-law's bicycle minimums are not in the rules, so they are not read.`,
  ].filter(Boolean);
  return `<details class="pl-homes pl-fold"${open ? " open" : ""}><summary>The homes · ${fmtNum(asked)} asked${anyDrawn ? `, ${fmtNum(drawn)} drawn` : ""}${asked ? ` · ${pct(fam / asked)} with two bedrooms or more` : ""}</summary>
      ${H.mix.length ? `<table class="pl-scheme-t pl-homes-t"><thead><tr><th scope="col">Home</th><th scope="col">Asked</th><th scope="col">Share</th>${anyDrawn ? `<th scope="col">Drawn</th>` : ""}</tr></thead><tbody>${mixRows}</tbody></table>` : ""}
      ${anyDrawn && drawn < asked ? `<p class="pl-fine">The architect's first plans draw ${fmtNum(drawn)} of the ${fmtNum(asked)} homes proposed; the rest have no place on the plates yet.</p>` : ""}
      ${bmTable}
      <p class="pl-fine">${lines.join(" ")}</p>
    </details>`;
}

/* One line for the printed page: the mix asked (and drawn), the share with two bedrooms or more, the parking. */
export function homesPrint(H) {
  if (!H || !H.mix.length) return "";
  const asked = H.mix.reduce((s, r) => s + r.asked, 0), anyDrawn = H.mix.some(r => r.drawn != null);
  const fam = H.mix.filter(r => FAMILY.has(r.key)).reduce((s, r) => s + r.asked, 0);
  const mix = H.mix.map(r => `${fmtNum(r.asked)} ${r.label.toLowerCase()}`).join(", ");
  return `<p class="pp-homes">Homes proposed: ${h(mix)} (${fmtNum(asked)}${anyDrawn ? `, ${fmtNum(H.mix.reduce((s, r) => s + (r.drawn || 0), 0))} drawn` : ""}); ${asked ? pct(fam / asked) : "—"} with two bedrooms or more. Parking: ${H.parking == null ? "not given" : fmtNum(H.parking)}; none required since ${PARKING.from}.</p>`;
}
