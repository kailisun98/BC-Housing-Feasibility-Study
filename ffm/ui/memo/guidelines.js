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
    const limit = r.limit_kind === "listed" ? figure(r.limit, "") : `${KIND[r.limit_kind] ? `<span class="gl-kind">${KIND[r.limit_kind]}</span> ` : ""}${figure(r.limit, r.unit)}`;
    const doc = r.url ? `<a href="${h(r.url)}" target="_blank" rel="noopener">${h(r.ref || "source")}</a>` : h(r.ref || "");
    const clause = r.clause ? h(String(r.clause).split(/[:;]/)[0].trim()) : `<i class="muted">no clause recorded</i>`;
    return `<tr>
      <th scope="row">${h(r.figure || "")}</th>
      <td class="num">${limit}</td>
      <td class="num">${figure(r.proposed, r.unit)}</td>
      <td>${pill(r.status)}</td>
      <td class="gl-clause">${clause} <span class="gl-ref">${doc}</span>${r.verified === false ? ` <span class="gl-unverified">unverified</span>` : ""}</td>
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
  </section>`;
}
