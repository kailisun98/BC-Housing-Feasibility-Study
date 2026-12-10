/* The cohousing group's output (9 Dec 2026, Kai: "for an output, show a summary, followed by a checklist of what they need
   to answer, and schematic plans they can handoff to the architect"). The memo's Summary part opens on it, in that order:
   1. the summary: the build as a strip of figures, what the zoning read here says, the funding, what a household carries;
   2. the checklist: the open items the group answers, each with a box (ticked in this browser, by run), who to ask and
      what to do; then those the architect, the City or a funder answer, folded under their count;
   3. the schematic plans: every floor of the run's own plans as the homes board draws them (homes-board.js boardPlans),
      and the two hand-offs, the summary and plans as a PDF and the file for an architect (handoff.js).
   The same three make the PDF the group's Download PDF gives (paper.js, `coopDocument`). The build against the zoning,
   the routes and every open item in full stay under it in the memo, folded (memo.js). Every figure is the run's; the
   sentences only choose the words. */

import { cap, floorOf, fmtNum, h, marked, pill, PLAIN_STATUS_WORD, toast } from "../core/util.js";
import { state } from "../core/state.js";
import { rev } from "../runs.js";
import { dateWords } from "./memo.js";
import { cad, frontOf } from "./front.js";
import { layoutOpenItems } from "./answers.js";
import { todoOf, whoChip, whoOf } from "./lanes.js";
import { downloadPackage } from "../handoff.js";
import { loadPaper } from "../core/lazy.js";
import { axonOf } from "../figures/lane-plans.js";
import { boardPlans } from "../homes-board.js";

const DONE_KEY = "ffm.coop.done";
const NOT_AN_APPROVAL = "A first read by an independent student tool, not the City's and not advice. It reads the written rules as of the date shown; only the City approves a building, and an architect draws it.";

const shortAddress = site => String(site.address || site.id || "the site").split(",")[0];
const perMonth = x => `$${Math.round(x).toLocaleString("en-CA")} a month`;
const range = (a, b, f) => (Math.round(a) === Math.round(b) ? f(a) : `${f(a)} to ${f(b)}`);

/* Who answers, as the group reads it. */
const WHO_WORDS = { group: "The group", architect: "The architect", city: "The City", planner: "The City", funder: "A funder", owner: "The land owner",
  operator: "The operator", developer: "A developer", manager: "The group" };
const whoWords = who => {
  const w = String(who), k = w.split(" ")[0].toLowerCase(), rest = w.split(" ").slice(1).join(" ").toLowerCase();
  return `${WHO_WORDS[k] || cap(w)}${rest ? ` ${rest.replace(/\b(architect|city|funder)\b/, m => `the ${m === "city" ? "City" : m}`)}` : ""}`;
};

/* The open items, the group's first: each {key, status, title, todo, who, contact, group}. The drawings' own items (the
   plans' shortfalls, answers.js layoutOpenItems) are the architect's. */
export function checklistOf(run) {
  const L = run.ledger, ans = L.summary.answers;
  return [...(ans.unsure || []), ...layoutOpenItems(run)].map((u, i) => {
    const who = whoOf(u);
    return { key: String(u.rule_id || u.title || i), status: u.status, title: u.title, finding: u.finding || "",
      // the engine's "Developer or architect: …" heads an action written for another reader; the list already says who
      todo: cap(todoOf(u).replace(/\s*Ask:[\s\S]*$/, "").replace(/^(?:(?:the )?(?:developer|architect|development manager|manager|operator|group|owner)(?:,? or (?:the )?(?:developer|architect|manager|operator|group|owner))?):\s*/i, "")),
      who, contact: u.contact || "", group: /^(group|manager|both)\b/i.test(who) };
  });
}

/* The ticks, kept in this browser by run. */
function doneOf(runId) {
  try { return new Set((JSON.parse(localStorage.getItem(DONE_KEY) || "{}")[runId]) || []); } catch (e) { return new Set(); }
}
function keepDone(runId, set) {
  try {
    const all = JSON.parse(localStorage.getItem(DONE_KEY) || "{}");
    all[runId] = [...set];
    localStorage.setItem(DONE_KEY, JSON.stringify(all));
  } catch (e) { /* private browsing: the ticks last the page */ }
}

/* The build in figures: what the strip and the PDF's table show. */
function factsOf(run) {
  const L = run.ledger, o = L.inputs.option || {}, c = run.cohousing || {}, lay = run.layout || {};
  const F = floorOf(L, run.massing);
  const homes = lay.units_total || Object.values(o.units || {}).reduce((t, n) => t + (Number(n) || 0), 0);
  const bs = (lay.buildings || []).length;
  return {
    homes, households: c.households || homes, buildings: bs > 1 ? bs : 1, storeys: Number(o.storeys) || null, height: Number(o.height_m) || null,
    gfa: F.gfa ? Math.round(F.gfa) : null, fsr: F.fsr != null ? (Math.round(F.fsr * 100) / 100).toFixed(2) : null,
    shared: c.shared_m2 ? Math.round(c.shared_m2) : null, perHousehold: c.floor_per_household_m2 || null,
    placed: lay.units_total && lay.units_placed != null && lay.units_placed < lay.units_total ? lay.units_placed : null,
  };
}

/* The money in one sentence: the building, each household's share by the floor it carries, and its month. */
function moneyLine(run) {
  const c = run.cohousing || {}, cost = c.cost;
  if (!cost) return "The cost is not worked out for this run.";
  const costs = (c.homes || []).map(x => x.cost_cad).filter(x => x != null), months = (c.homes || []).map(x => x.monthly_cad).filter(x => x != null);
  const share = costs.length ? `${range(Math.min(...costs), Math.max(...costs), cad)} a household by the floor each carries` : `${cad(cost.per_household_cad)} a household if split evenly`;
  return `About ${cad(cost.total_cad)} for the building${cost.land_cad ? " and the land" : ", not counting the land"}: ${share}${months.length ? `, about ${range(Math.min(...months), Math.max(...months), perMonth)} after the down payment` : ""}. Property tax, insurance and upkeep are not in it.`;
}

/* What the zoning read here says, the funding, the money: frontOf's verdicts, each with its mark. */
// (the money is its own sentence, below them)
const readsOf = run => frontOf(run).verdicts.filter(v => v.label !== "The money")
  .map(v => ({ label: v.label === "The funders' criteria" ? "Funding" : v.label, words: cap(String(v.verdict || "")), status: v.status }));

const factStrip = f => [
  f.homes ? [`${f.homes}`, f.homes === 1 ? "home" : "homes"] : null,
  f.buildings > 1 ? [`${f.buildings}`, "buildings"] : null,
  f.storeys ? [`${f.storeys}`, f.storeys === 1 ? "storey" : "storeys"] : null,
  f.gfa ? [`${fmtNum(f.gfa)} m²`, "floor area"] : null,
  f.fsr ? [f.fsr, "FSR"] : null,
  f.shared ? [`${fmtNum(f.shared)} m²`, "shared"] : null,
].filter(Boolean);

// ---- on screen

export function coopFrontHtml(run) {
  if (!run || !run.ledger) return "";
  const L = run.ledger, site = L.inputs.site;
  const f = factsOf(run), items = checklistOf(run), done = doneOf(run.run_id);
  const mine = items.filter(i => i.group), others = items.filter(i => !i.group);
  const ticked = mine.filter(i => done.has(i.key)).length;
  const row = i => `<li class="cf-item${done.has(i.key) ? " is-done" : ""}">
      <input type="checkbox" id="cf-${h(i.key)}" data-cf="${h(i.key)}"${done.has(i.key) ? " checked" : ""}>
      <div class="cf-body"><label for="cf-${h(i.key)}"><b>${h(i.title)}</b></label> ${pill(i.status)}
        <span class="cf-ask">${i.group ? "" : `${whoChip(whoWords(i.who))} `}${i.contact ? `Ask ${h(i.contact.replace(/\.$/, ""))}.` : ""}</span>
        ${i.todo ? `<details class="cf-do"><summary>What to do</summary><p>${h(i.todo)}</p></details>` : ""}</div>
    </li>`;
  const P = boardPlans(run);
  const plans = P && P.floors.length
    ? `<div class="cf-plans">${P.floors.map(p => `<figure class="cf-plan">${p.svg}<figcaption><b>${h(p.name)}</b>${p.homes ? ` · ${p.homes} ${p.homes === 1 ? "home" : "homes"}` : ""}</figcaption></figure>`).join("")}</div>
       <ul class="hb-key">${P.key.map(([k, tone]) => `<li><i style="background:${tone}"></i>${h(k)}</li>`).join("")}</ul>`
    : `<p class="quiet">This run has no plans to draw.</p>`;
  return `<section class="card coop-front" id="coop-front" aria-labelledby="cf-h">
      <p class="eyebrow">For the group · ${h(f.households)} ${f.households === 1 ? "household" : "households"}</p>
      <h2 id="cf-h">${h(shortAddress(site))}: the summary, what to answer, the plans</h2>
      <section class="cf-part" aria-labelledby="cf-sum-h">
        <h3 class="cf-h" id="cf-sum-h"><span class="badge">1</span> Summary</h3>
        <dl class="ar-facts cf-facts">${factStrip(f).map(([v, w]) => `<div><dt>${h(w)}</dt><dd>${h(v)}</dd></div>`).join("")}</dl>
        <ul class="cf-reads">${readsOf(run).map(r => `<li><span class="ask-k">${h(r.label)}</span> ${marked(r.status, r.words)}</li>`).join("")}</ul>
        <p class="cf-line">${h(moneyLine(run))}</p>
        ${f.placed != null ? `<p class="cf-line warn-text">The first plans place ${h(f.placed)} of the ${h(f.homes)} homes: the checklist says what to change.</p>` : ""}
      </section>
      <section class="cf-part" aria-labelledby="cf-check-h">
        <h3 class="cf-h" id="cf-check-h"><span class="badge">2</span> What the group answers <span class="cont" id="cf-count">· ${ticked} of ${mine.length} done</span></h3>
        ${mine.length ? `<ul class="cf-check">${mine.map(row).join("")}</ul>` : `<p class="quiet">Nothing is left for the group to answer.</p>`}
        ${others.length ? `<details class="cf-others"><summary>${others.length} more the architect, the City or a funder answer</summary><ul class="cf-check">${others.map(row).join("")}</ul></details>` : ""}
      </section>
      <section class="cf-part" aria-labelledby="cf-plans-h">
        <h3 class="cf-h" id="cf-plans-h"><span class="badge">3</span> Schematic plans</h3>
        <p class="cf-lead">Each home and shared room is a block at its own area, floor by floor, each home with its rooms sketched in it: what the group hands an architect to start from, not a design.</p>
        ${plans}
        <div class="form-actions cf-actions">
          <button type="button" class="btn btn-primary" id="cf-pdf">Download the summary and plans</button>
          <button type="button" class="btn" id="cf-package">Get the file for an architect</button>
          <button type="button" class="btn btn-quiet" id="cf-board">Move the homes</button>
        </div>
      </section>
      <p class="quiet cf-note">${h(NOT_AN_APPROVAL)} Rules as of ${h(dateWords(L.run.as_of))}; this memo is ${h(rev(run.run_id))}.</p>
    </section>`;
}

export function wireCoopFront(run, selectTab) {
  const box = document.getElementById("coop-front");
  if (!box || !run) return;
  box.addEventListener("change", e => {
    const t = e.target.closest("[data-cf]");
    if (!t) return;
    const done = doneOf(run.run_id);
    if (t.checked) done.add(t.dataset.cf); else done.delete(t.dataset.cf);
    keepDone(run.run_id, done);
    t.closest(".cf-item").classList.toggle("is-done", t.checked);
    const mine = checklistOf(run).filter(i => i.group);
    const c = document.getElementById("cf-count");
    if (c) c.textContent = `· ${mine.filter(i => done.has(i.key)).length} of ${mine.length} done`;
  });
  const on = (id, fn) => { const b = document.getElementById(id); if (b) b.addEventListener("click", fn); };
  on("cf-pdf", () => loadPaper().then(p => p.exportPdf()).catch(e => toast(`The summary was not written: ${e.message}`, true)));
  on("cf-package", () => { if (state.run) downloadPackage(); });
  on("cf-board", () => { if (selectTab) selectTab("drawings"); const b = document.getElementById("homes-board"); if (b) b.scrollIntoView({ block: "start" }); });
}

// ---- the PDF

/* The plans' drawing as the page draws it (app.css .hb-*), for a document with no app.css. */
const PLAN_CSS = `
  .hb-svg { display: block; width: 100%; height: auto; max-height: 420px; }
  .hb-svg text { fill: #1f2933; font-family: system-ui, sans-serif; }
  .hb-svg .hb-m2, .hb-svg .hb-dim-t, .hb-svg .hb-street-t, .hb-svg .hb-kept-t, .hb-svg .hb-ctx-t, .hb-svg .hb-roof-t, .hb-svg .hb-bname { fill: #5f6672; }
  .hb-plate { fill: none; stroke: #1f2933; stroke-width: 2px; }
  .hb-b rect { stroke: rgba(31,41,51,.55); stroke-width: 1px; } .hb-b.fixed rect { stroke-dasharray: 3 2; } .hb-b.court rect { stroke-dasharray: 1 3; }
  .hb-b.out rect, .hb-b.hb-xstair rect { stroke: #1f2933; stroke-width: 2px; stroke-dasharray: none; }
  .hb-flight { stroke: #1f2933; stroke-width: 1px; } .hb-roof { fill: none; stroke: #1f2933; stroke-dasharray: 6 4; stroke-width: 1px; }
  .hb-dim { stroke: #5f6672; stroke-width: .6px; } .hb-street { stroke: #5f6672; stroke-width: 1px; stroke-dasharray: 6 4; }
  .hb-lot { fill: #fff; stroke: #1f2933; stroke-width: 1.2px; } .hb-lotline { fill: none; stroke: #5f6672; stroke-width: .8px; }
  .hb-kept { fill: #5f6672; fill-opacity: .12; stroke: #5f6672; stroke-width: .9px; }
  ul.key { list-style: none; padding: 0; display: flex; flex-wrap: wrap; gap: 4px 14px; font: 12px/1.4 system-ui, sans-serif; color: #5b6470; }
  ul.key i { display: inline-block; width: 11px; height: 11px; border: 1px solid rgba(31,41,51,.4); margin-right: 5px; vertical-align: -1px; }`;

/* The group's summary, checklist and plans as one document: Download PDF and Print give it to a cohousing group
   (paper.js), and the HTML opens anywhere. */
export function coopDocument(run) {
  const L = run.ledger, site = L.inputs.site, c = run.cohousing || {};
  const f = factsOf(run), items = checklistOf(run);
  const mine = items.filter(i => i.group), others = items.filter(i => !i.group);
  const esc = h;
  const axon = (axonOf(run) || "").replace(/\stabindex="0"/, "").replace(/aria-label="[^"]*"/, `aria-label="${esc("The building in 3D on its lot, with what is round it in grey")}"`);
  const P = boardPlans(run);
  let n = 0;
  const table = (list, head) => `<table class="check"><thead><tr><th class="cb" scope="col"><span class="sr">Done</span></th><th scope="col">${head}</th><th scope="col">Who to ask</th></tr></thead><tbody>${list.map(i => `<tr>
  <td class="cb"><span class="box" aria-hidden="true"></span></td>
  <td><span class="n">${++n}.</span> <b>${esc(i.title)}</b> <span class="st">${esc(PLAIN_STATUS_WORD[i.status] || i.status)}</span><span class="do">${esc(i.todo || i.finding)}</span></td>
  <td class="who">${esc(whoWords(i.who))}${i.contact ? `<span class="contact">${esc(i.contact.replace(/\.$/, ""))}</span>` : ""}</td></tr>`).join("\n")}</tbody></table>`;
  const facts = [
    ["What", `${f.homes} ${f.homes === 1 ? "home" : "homes"} for ${f.households} ${f.households === 1 ? "household" : "households"}${f.buildings > 1 ? `, in ${f.buildings} buildings` : ""}`],
    f.storeys ? ["Floors", `${f.storeys} ${f.storeys === 1 ? "storey" : "storeys"}${f.height ? `, ${fmtNum(f.height)} m tall` : ""}`] : null,
    f.gfa ? ["Floor area", `${fmtNum(f.gfa)} m²${f.fsr ? `, FSR ${f.fsr}` : ""}`] : null,
    f.shared ? ["Shared", `${fmtNum(f.shared)} m²${f.perHousehold ? `; ${fmtNum(f.perHousehold)} m² a household with the shared spaces counted in` : ""}`] : null,
    ...readsOf(run).map(r => [r.label, r.words]),
  ].filter(Boolean);
  const homes = (c.homes || []).filter(x => x.count);
  const month = homes.some(x => x.monthly_cad != null);
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>First Read for the group: ${esc(shortAddress(site))}</title>
<style>
  body { font: 14.5px/1.55 Georgia, "Times New Roman", serif; color: #1c2430; max-width: 820px; margin: 32px auto; padding: 0 20px; }
  h1 { font-size: 26px; line-height: 1.2; margin: 0 0 4px; } h2 { font: 600 13.5px/1.3 system-ui, sans-serif; letter-spacing: .05em; text-transform: uppercase; margin: 28px 0 10px; padding-top: 8px; border-top: 1px solid #c9ced5; }
  h3 { font: 600 14px/1.3 system-ui, sans-serif; margin: 16px 0 6px; } h3 span { font-weight: 400; color: #5b6470; }
  .meta, .note { font: 13px/1.5 system-ui, sans-serif; color: #5b6470; } p { margin: 0 0 9px; }
  .build { display: grid; grid-template-columns: minmax(0, 1.1fr) minmax(0, 1fr); gap: 18px; align-items: start; margin-bottom: 16px; }
  .axon { margin: 0; } .axon svg { display: block; width: 100%; height: auto; max-height: 360px; background: #fff; border: 1px solid #dde1e6; border-radius: 4px; }
  figcaption { font: 12px/1.45 system-ui, sans-serif; color: #5b6470; margin-top: 5px; }
  table { width: 100%; border-collapse: collapse; font: 13px/1.45 system-ui, sans-serif; }
  .facts th { text-align: left; font-weight: 600; color: #5b6470; width: 32%; padding: 5px 8px 5px 0; vertical-align: top; border-bottom: 1px solid #eceef1; } .facts td { padding: 5px 0; vertical-align: top; border-bottom: 1px solid #eceef1; }
  .homes th, .homes td { text-align: left; padding: 5px 8px 5px 0; border-bottom: 1px solid #eceef1; } .homes thead th { color: #5b6470; font-weight: 600; } .homes .num { text-align: right; }
  table.check { margin-bottom: 6px; } table.check thead th { text-align: left; font-weight: 600; color: #5b6470; padding: 4px 8px 4px 0; border-bottom: 1.5px solid #1c2430; }
  table.check td { vertical-align: top; padding: 8px 10px 8px 0; border-bottom: 1px solid #e3e6ea; } table.check tr { break-inside: avoid; }
  table.check .cb { width: 22px; } table.check td.who { width: 30%; } .contact { display: block; color: #5b6470; margin-top: 2px; }
  .box { display: inline-block; width: 13px; height: 13px; border: 1.5px solid #1c2430; border-radius: 2px; margin-top: 2px; }
  .n { font-weight: 600; } .do { display: block; margin-top: 3px; font-family: Georgia, "Times New Roman", serif; font-size: 14px; }
  .st { font: 600 10.5px/1 system-ui, sans-serif; border: 1px solid #1c2430; border-radius: 3px; padding: 2px 5px; margin-left: 4px; white-space: nowrap; vertical-align: 1px; }
  .sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); }
  .plans { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 16px 20px; } .plans figure { margin: 0; break-inside: avoid; }
  .plans.one { grid-template-columns: minmax(0, 1fr); }
  ${PLAN_CSS}
  figure, .build { break-inside: avoid; }
  @media (max-width: 640px) { .build, .plans { grid-template-columns: 1fr; } }
  @media print { body { margin: 0 auto; } a { color: inherit; } h2 { break-after: avoid; } .plans-part { break-before: page; } }
</style></head><body>
<p class="meta">First Read · for the group, ${esc(f.households)} ${f.households === 1 ? "household" : "households"}</p>
<h1>${esc(String(site.address || site.id))}</h1>
<p class="meta">Rules as of ${esc(dateWords(L.run.as_of))} · ${esc(rev(run.run_id))}</p>
<h2>1 Summary</h2>
<div class="build">
  ${axon ? `<figure class="axon">${axon}<figcaption>In 3D on the lot: the building in blue, the neighbours in grey, the yards dashed. Drawn from the figures tested, not a design.</figcaption></figure>` : ""}
  <table class="facts"><tbody>${facts.map(([k, v]) => `<tr><th scope="row">${esc(k)}</th><td>${esc(v)}</td></tr>`).join("")}</tbody></table>
</div>
<p>${esc(moneyLine(run))}</p>
${f.placed != null ? `<p>The first plans place ${esc(f.placed)} of the ${esc(f.homes)} homes; the checklist says what to change.</p>` : ""}
${homes.length ? `<table class="homes"><thead><tr><th scope="col">Home</th><th scope="col" class="num">Households</th><th scope="col" class="num">The home</th><th scope="col" class="num">It carries</th><th scope="col" class="num">Its share of the cost</th>${month ? `<th scope="col" class="num">A month</th>` : ""}</tr></thead><tbody>${homes.map(x => `<tr><td>${esc(x.label)}</td><td class="num">${esc(x.count)}</td><td class="num">${x.home_m2 != null ? `${esc(fmtNum(x.home_m2))} m²` : ""}</td><td class="num">${x.carries_m2 != null ? `${esc(fmtNum(x.carries_m2))} m²` : ""}</td><td class="num">${x.cost_cad != null ? esc(cad(x.cost_cad)) : ""}</td>${month ? `<td class="num">${x.monthly_cad != null ? esc(perMonth(x.monthly_cad)) : ""}</td>` : ""}</tr>`).join("")}</tbody></table>
<p class="note">"It carries" is the home's own floor and an equal share of the shared spaces, the halls and the stairs; the cost is spread the same way, so the shares add up to the total.</p>` : ""}
<h2>2 Checklist</h2>
${mine.length ? `<h3>What the group answers <span>· ${mine.length}</span></h3>${table(mine, "To answer")}` : "<p>Nothing is left for the group to answer.</p>"}
${others.length ? `<h3>What others answer <span>· the architect, the City, a funder</span></h3>${table(others, "To settle")}` : ""}
<div class="plans-part">
<h2>3 Schematic plans</h2>
${P && P.floors.length ? `<p class="note">Each home and shared room is a block at its own area, floor by floor, on the lot with its neighbours and the street; in each home its rooms as bubbles at their usual sizes. For the architect to start from: not a design, and not drawn to the Building Code.</p>
<div class="plans${P.floors.length === 1 ? " one" : ""}">${P.floors.map(p => `<figure>${p.svg}<figcaption><b>${esc(p.name)}</b>${p.homes ? ` · ${p.homes} ${p.homes === 1 ? "home" : "homes"}` : ""}</figcaption></figure>`).join("")}</div>
<ul class="key">${P.key.map(([k, tone]) => `<li><i style="background:${tone}"></i>${esc(k)}</li>`).join("")}</ul>` : "<p>This run has no plans to draw.</p>"}
<p class="note">The file for an architect (First Read's package) carries the same plans as blocks with their program rows, to open in First Read or in Revit.</p>
</div>
<h2>What this is</h2>
<p class="note">${esc(NOT_AN_APPROVAL)} The full memo holds every rule and number behind this page.</p>
</body></html>`;
}
