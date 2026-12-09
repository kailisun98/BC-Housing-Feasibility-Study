/* The district's limits as the pre-application package reads them (8 Dec 2026): one row per figure the district's
   schedule sets, with the limit, what the option proposes, the status the engine gave and the clause. First Read's
   engine writes this table with every run (ffm/package.py `guidelines`, sent as run.guidelines); BCHFT's engine does
   not, so this is its twin in the page, read from the ledger alone. Only what preapp.js reads is kept: no fire
   distances, no tested district (BCHFT reads the zoning in force only). Loaded with preapp.js, through paper.js. */

import { takesRef } from "./memo/memo.js";
import { districtOf } from "./fields.js";

// what each of the district's checks tests, the figure it limits and where its values sit in the ledger
const FIGURES = {
  district_outright_fsr: [["Floor space ratio", "fsr", ["max_fsr_outright"], ""]],
  district_outright_height: [["Building height", "height_m", ["max_height_m_outright"], "m"]],
  district_setbacks: [["Site frontage", "site_frontage_m", ["max_site_frontage_m"], "m", "maximum"],
    ["Front yard", "setback_front_m", ["min_front_yard_m"], "m"],
    ["Side yard", "setback_side_m", ["min_side_yard_m"], "m"],
    ["Exterior side yard (corner)", "setback_exterior_side_m", ["min_exterior_side_yard_m"], "m"],
    ["Rear yard", "setback_rear_m", ["min_rear_yard_m"], "m"],
    ["Lane yard", "setback_lane_m", ["min_lane_yard_m"], "m"]],
};
const LIMIT_KIND = { district_outright_fsr: "maximum", district_outright_height: "maximum", district_setbacks: "minimum" };
const ORDER = ["Use", "Site frontage", "Floor space ratio", "Building height", "Front yard", "Side yard", "Exterior side yard (corner)", "Rear yard", "Lane yard", "Yards"];

/* {district, basis: "in force", in_force, rows: [{figure, limit, limit_kind, proposed, unit, status, finding, clause,
   document, url, rule_id, building?}]}, as package.guidelines returns it. */
export function limitsTable(run) {
  const L = (run && run.ledger) || {};
  const site = (L.inputs || {}).site || {}, option = (L.inputs || {}).option || {};
  const rows = [];
  for (const r of L.results || []) {
    const check = String(r.check || "");
    if (r.layer !== "A" || !check.startsWith("district_") || !takesRef(r) || r.status === "not_applicable") continue;
    const v = r.values || {}, src = r.source || {};
    const base = { rule_id: r.rule_id, status: r.status, finding: r.finding, clause: src.section || null, document: src.title || null, url: src.url || null };
    if (FIGURES[check]) {
      for (const [label, proposedKey, limitKeys, unit, kind] of FIGURES[check]) {
        const k = limitKeys.find(x => v[x] != null);
        const limit = k ? v[k] : null, proposed = v[proposedKey] ?? null;
        // a limit only some schedules set (a maximum frontage, a corner's exterior side yard) has no row without it
        if (limit == null && (proposed == null || kind || label.startsWith("Exterior"))) continue;
        rows.push({ ...base, figure: label, limit, limit_kind: kind || LIMIT_KIND[check], proposed, unit,
          status: (v.row_status || {})[proposedKey] || base.status });
      }
    } else if (check === "district_outright_use") {
      const listed = v.uses_listed || {};
      const tried = (v.uses_tried || []).filter(u => u in listed);
      const use = tried.find(u => listed[u] === "outright") || tried[0] || null;
      rows.push({ ...base, figure: "Use", limit: Object.entries(listed).map(([k, w]) => `${k}: ${w}`).join("; ") || null, limit_kind: "listed",
        proposed: use || v.building || null, building: v.building || null, unit: "" });
    } else {
      rows.push({ ...base, figure: r.title, limit: null, limit_kind: null, proposed: null, unit: "" });
    }
  }
  // a district whose yards the rules do not hold: said as a row, where the eye looks for them
  if (rows.length && !rows.some(r => String(r.figure).endsWith("yard"))) {
    const sb = option.setbacks_m || {};
    const drawn = ["front", "side", "rear", "lane"].filter(k => sb[k] != null).map(k => `${k} ${sb[k]} m`).join(", ");
    rows.push({ rule_id: "coverage.yards", status: "uncertain", figure: "Yards", limit: null, limit_kind: null, proposed: drawn || null, unit: "",
      clause: null, document: null, url: null,
      finding: "The rules hold no yard clause for this district, so the setbacks drawn are the option's own figures and nothing tested them." });
  }
  const at = f => (ORDER.includes(f) ? ORDER.indexOf(f) : ORDER.length);
  rows.sort((a, b) => at(a.figure) - at(b.figure));
  const district = districtOf(site) || null;
  return { district, basis: "in force", in_force: district, rows };
}
