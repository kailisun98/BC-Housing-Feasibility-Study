/* The district's limits as one table (29 Nov 2026, the generalist plan's WP4; an architect: "a table summarizing the
   district guidelines"): each figure the schedule sets, the limit, what the option proposes, the status, and the clause
   it is read from. The rows are the engine's (ffm/package.py `guidelines`, sent with the run); nothing is worked out
   here. It heads the Clauses tab, and the page's own find reaches it like any other panel. */

import { fmtNum, h, pill } from "../core/util.js";

const KIND = { maximum: "at most", minimum: "at least", listed: "" };

function figure(v, unit) {
  if (v == null || v === "") return `<i class="muted">not recorded</i>`;
  if (typeof v !== "number") return h(String(v));
  return `${h(Number.isInteger(v) ? fmtNum(v) : String(Math.round(v * 100) / 100))}${unit ? ` ${h(unit)}` : ""}`;
}

/* Fire distances (30 Nov 2026, ffm/fire.py): each face of the proposed mass, the lot line it looks at, and the limiting
   distance as the code defines it. A fold the architect opens: it measures and stops, because the share of openings a
   distance allows is in tables the rules do not hold yet, and it says so as an open item, never a pass. */
function fireHtml(f) {
  if (!f || !(f.faces || []).length) return "";
  const rows = f.faces.map(x => `<tr>
      <th scope="row">${h(cap(x.face))} face <span class="gl-kind">${h(String(x.length_m))} m long</span></th>
      <td>${h(x.runs_along === "neighbour" ? "a neighbouring lot" : x.runs_along === "lane" ? "the lane" : "a street")}${x.said ? "" : ` <span class="gl-unverified">${x.basis === "on file" ? "from the streets on file" : "assumed"}</span>`}</td>
      <td class="num">${h(String(x.to_lot_line_m))} m</td>
      <td class="num"><b>${h(String(x.limiting_distance_m))} m</b> <span class="gl-kind">to ${h(x.measured_to)}</span></td>
    </tr>`).join("");
  const d = f.definition || {};
  return `<details class="gl-fire" id="fire-distances">
    <summary>Check fire distances <span class="gl-kind">· nearest face ${h(String(f.nearest.limiting_distance_m))} m, the ${h(f.nearest.face)}</span></summary>
    <div class="table-scroll"><table class="gl-table">
      <thead><tr><th scope="col">Face of the proposed mass</th><th scope="col">Looks at</th><th scope="col" class="num">To the lot line</th><th scope="col" class="num">Limiting distance</th></tr></thead>
      <tbody>${rows}</tbody>
    </table></div>
    <p class="gl-open">${pill(f.openings.status)} <b>${h(f.openings.title)}.</b> ${h(f.openings.finding)} <span class="gl-who">${h(f.openings.action)}</span></p>
    <p class="quiet">Limiting distance: ${h(d.words || "")}; ${h(d.measured || "")}. ${h(d.source || "")}${d.verified === false ? ` <span class="gl-unverified">typed from recollection, to confirm</span>` : ""}.${(f.placeholders || []).length ? ` Placeholders: ${h(f.placeholders.join("; "))}.` : ""}</p>
  </details>`;
}

const cap = s => String(s || "").charAt(0).toUpperCase() + String(s || "").slice(1);

export function guidelinesHtml(run) {
  const g = run && run.guidelines;
  if (!g) return "";
  const basis = g.basis === "tested"
    ? `<span class="gl-basis gl-tested">Tested, not in force · the lot is zoned ${h(g.in_force || "not found")}</span>`
    : `<span class="gl-basis">In force</span>`;
  if (!(g.rows || []).length) {
    return `<section class="card guidelines" id="guidelines" aria-labelledby="guidelines-h">
      <h3 id="guidelines-h">District guidelines${g.district ? `: ${h(g.district)}` : ""}</h3>
      <p class="quiet">${h(g.note || "The rules hold no schedule for this district, so its limits are not assessed.")}</p>
    </section>`;
  }
  const rows = g.rows.map(r => {
    // what the Director may vary the figure to, and for whom (1 Dec 2026: RM-4's 19.9 m for social housing was not in the table)
    const more = (r.by_discretion || []).map(d => `<br><span class="gl-kind">up to ${figure(d.max_m, r.unit)} by the Director's discretion for ${h(d.for)}${d.clause ? ` (${h(d.clause)})` : ""}${d.open ? "" : ", not this option"}</span>`).join("");
    const limit = (r.limit_kind === "listed" ? figure(r.limit, "") : `${KIND[r.limit_kind] ? `<span class="gl-kind">${KIND[r.limit_kind]}</span> ` : ""}${figure(r.limit, r.unit)}`) + more;
    const doc = r.url ? `<a href="${h(r.url)}" target="_blank" rel="noopener">${h(r.ref || "source")}</a>` : h(r.ref || "");
    // the whole clause (1 Dec 2026: cut at its first colon, a draft by-law's "draft" and a second clause's figure were lost)
    const clause = r.clause ? h(String(r.clause)) : r.rule_id === "coverage.yards" ? h(r.finding) : `<i class="muted">no clause recorded</i>`;
    return `<tr>
      <th scope="row">${h(r.figure || "")}</th>
      <td class="num">${limit}</td>
      <td class="num">${r.drawn != null ? `${figure(r.drawn, r.unit)}<br><span class="gl-kind">${figure(r.proposed, r.unit)} asked</span>` : figure(r.proposed, r.unit)}</td>
      <td>${pill(r.drawn_status || r.status)}</td>
      <td class="gl-clause">${clause} <span class="gl-ref">${doc}</span>${r.verified === false ? ` <span class="gl-unverified">unverified</span>` : r.to_confirm ? ` <span class="gl-unverified" title="${h(r.verify || "")}">cited at second hand, to confirm</span>` : ""}</td>
    </tr>`;
  }).join("");
  return `<section class="card guidelines" id="guidelines" aria-labelledby="guidelines-h">
    <h3 id="guidelines-h">District guidelines: ${h(g.district || "district not set")} ${basis}</h3>
    ${g.note ? `<p class="quiet gl-note">${h(g.note)}</p>` : ""}
    <div class="table-scroll"><table class="gl-table">
      <thead><tr><th scope="col">Figure</th><th scope="col" class="num">The schedule</th><th scope="col" class="num">This option</th><th scope="col">Status</th><th scope="col">Clause</th></tr></thead>
      <tbody>${rows}</tbody>
    </table></div>
    <p class="quiet">Each row is one of the clauses below; the yards and the envelope they leave are drawn on FIG 01 in Drawings and areas.</p>
    ${fireHtml(g.fire)}
  </section>`;
}
