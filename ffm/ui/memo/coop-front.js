/* The cohousing group's output (9 Dec 2026, Kai: "for an output, show a summary, followed by a checklist of what they need
   to answer, and schematic plans they can handoff to the architect"). The memo's Summary part opens on it, in that order:
   1. the summary: the build as a strip of figures, what the zoning read here says, the funding, the building's cost and
      each household's share; folded under it, the area schedule and the cost by what the floor holds;
   2. the checklist: the open items the group answers, each with a box (ticked in this browser, by run) and what to do;
      then those the architect, the City or a funder answer, folded and grouped by who answers them;
   3. the schematic plans: every floor of the run's own plans as the homes board draws them (homes-board.js boardPlans),
      and the two hand-offs, the summary and plans as a PDF and the file for an architect (handoff.js).
   The PDF the group's Download PDF gives (paper.js, `coopDocument`) is the same, a part a sheet: the summary, the areas
   and the cost, the checklist on its own sheet, the plans on theirs (9 Dec 2026, Kai: "spearate the checklist to a
   separate sheet. add the area schedule showing the shared spaces and include the shared areas' breakdown in cost of
   construction also the "ask someone" tags feel redundant"). The build against the zoning, the routes and every open item
   in full stay under it in the memo, folded (memo.js). Every figure is the run's; the sentences only choose the words.
   Each household's month: hidden on 9 Dec 2026 ("also hide the by month cost") and back the same day over 40 years ("add it
   back in"), the rate said to be the banks' posted one (cohousing.js monthTerms). */

import { cap, floorOf, fmtNum, h, marked, pill, PLAIN_STATUS_WORD, PRINT_FONT, PRINT_SVG, toast } from "../core/util.js";
import { state } from "../core/state.js";
import { rev } from "../runs.js";
import { dateWords } from "./memo.js";
import { cad, frontOf } from "./front.js";
import { layoutOpenItems } from "./answers.js";
import { todoOf, whoOf } from "./lanes.js";
import { downloadPackage } from "../handoff.js";
import { loadPaper } from "../core/lazy.js";
import { axonOf } from "../figures/lane-plans.js";
import { boardPlans } from "../homes-board.js";
import { chipInk, homeColour } from "../figures/homes.js";
import { monthTerms } from "../cohousing.js";

// a home's chip as the plans draw it: "U1" in the home's colour (10 Dec 2026, as the R1-1 tool names its units)
const chip = no => { const c = homeColour(no); return `<span class="no" style="background:${c};color:${chipInk(c)}">U${h(no)}</span>`; };

const DONE_KEY = "ffm.coop.done";
const NOT_AN_APPROVAL = "A first read by an independent student tool, not the City's and not advice. It reads the written rules as of the date shown; only the City approves a building, and an architect draws it.";

const shortAddress = site => String(site.address || site.id || "the site").split(",")[0];
const range = (a, b, f) => (Math.round(a) === Math.round(b) ? f(a) : `${f(a)} to ${f(b)}`);
const m2 = x => `${fmtNum(Math.round(x * 10) / 10)} m²`;
const dollars = x => `$${Math.round(x).toLocaleString("en-CA")}`;
const pct = (a, b) => (b ? `${Math.round((a / b) * 100)}%` : "");
const perMonth = x => `$${fmtNum(Math.round(x / 10) * 10)}`;     // a month to the ten dollars, as the cohousing card
/* An item's status, said only where it says more than that the item is open (9 Dec 2026, Kai: the "ask someone" tags
   feel redundant: every item on the checklist is one to settle, so "uncertain", "Ask someone" in plain words, is not
   printed; "Needs an approval" and "Not as drawn" are). */
const saysMore = i => i.status && i.status !== "uncertain";

/* Who answers, as the group reads it: the head a group of items stands under (no tag on each item). */
const WHO_WORDS = { group: "The group", architect: "The architect", city: "The City", planner: "The City", funder: "A funder", owner: "The land owner",
  operator: "The operator", developer: "A developer", manager: "The group" };
const WHO_ORDER = ["The architect", "The City", "A funder", "The land owner", "The operator", "A developer"];
const whoHead = who => { const k = String(who).split(" ")[0].toLowerCase(); return WHO_WORDS[k] || cap(String(who)); };

/* The open items, the group's first: each {key, status, title, todo, who, contact, group}. The drawings' own items (the
   plans' shortfalls, answers.js layoutOpenItems) are the architect's. */
export function checklistOf(run) {
  const L = run.ledger, ans = L.summary.answers;
  return [...(ans.unsure || []), ...layoutOpenItems(run)].map((u, i) => {
    const who = whoOf(u);
    return { key: String(u.rule_id || u.title || i), status: u.status, title: u.title, finding: u.finding || "",
      // the engine's "Developer or architect: …" heads an action written for another reader; the list already says who
      todo: cap(todoOf(u).replace(/\s*Ask:[\s\S]*$/, "").replace(/^(?:(?:the )?(?:developer|architect|development manager|manager|operator|group|owner)(?:,? or (?:the )?(?:developer|architect|manager|operator|group|owner))?):\s*/i, "")),
      who, contact: String(u.contact || "").replace(/\.$/, ""), group: /^(group|manager|both)\b/i.test(who) };
  });
}

/* The others' items under their heads, in the order an architect, then the City, then a funder would take them up. */
function byWho(items) {
  const at = new Map();
  for (const i of items) { const k = whoHead(i.who); if (!at.has(k)) at.set(k, []); at.get(k).push(i); }
  const rank = k => (WHO_ORDER.includes(k) ? WHO_ORDER.indexOf(k) : WHO_ORDER.length);
  return [...at].sort((a, b) => rank(a[0]) - rank(b[0]));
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

/* The money in one sentence: the building, the shared spaces' part of it, each household's share by the floor it carries,
   and its month. */
function moneyLine(run) {
  const c = run.cohousing || {}, cost = c.cost;
  if (!cost) return "The cost is not worked out for this run.";
  const costs = (c.homes || []).map(x => x.cost_cad).filter(x => x != null);
  const months = (c.homes || []).map(x => x.monthly_cad).filter(x => x != null), t = c.month || {};
  const month = months.length ? `, about ${range(Math.min(...months), Math.max(...months), perMonth)} a month over ${t.years} years at ${t.rate_pct}%` : "";
  const share = costs.length ? `Each household's share, by the floor it carries: ${range(Math.min(...costs), Math.max(...costs), cad)}${month}.` : `${cad(cost.per_household_cad)} a household if split evenly.`;
  return `About ${cad(cost.total_cad)} for the building${cost.land_cad ? " and the land" : ", not counting the land"}${cost.shared_cad ? `; ${cad(cost.shared_cad)} of it is the shared spaces` : ""}. ${share} Property tax, insurance and upkeep are not in it.`;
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

// ---- the areas and the cost (the screen's fold and the PDF's part 2 are the same tables)

/* Every home by the number it has on the plans, every room the group shares as the plans draw it, the shared spaces
   with no room yet, and what is left of the floor area (halls, stairs, walls). */
function areasOf(run, P) {
  const c = run.cohousing || {};
  const homes = (P && P.homes) || [], rooms = (P && P.shared) || [];
  const noRoom = (c.shared || []).filter(s => s.no_room), inHouse = (c.shared || []).filter(s => s.in === "common_house");
  const homesM2 = homes.reduce((t, x) => t + x.m2, 0), roomsM2 = rooms.reduce((t, x) => t + x.m2, 0);
  const gfa = Number(c.floor_m2) || null;
  const rest = gfa && homes.length ? gfa - homesM2 - roomsM2 : null;
  // each home named as the household table names its kind ("One-bedroom", where the board says "1 bed")
  const kinds = new Map((c.homes || []).map(x => [x.key, x.label]));
  return { homes: homes.map(x => ({ ...x, kind: kinds.get(x.block) || x.kind })), rooms, noRoom, inHouse, homesM2, roomsM2, rest: rest != null && rest > 0.5 ? rest : null, gfa, house: c.common_house || null };
}

function areaTable(A) {
  if (!A.homes.length) return "";
  const row = (name, where, area, cls = "") => `<tr${cls ? ` class="${cls}"` : ""}><th scope="row">${name}</th><td>${where}</td><td class="num">${area}</td></tr>`;
  const grp = (words, n) => `<tr class="grp"><th scope="rowgroup" colspan="3">${h(words)}${n != null ? ` <span>· ${h(n)}</span>` : ""}</th></tr>`;
  const sharedN = A.rooms.length + A.noRoom.length + A.inHouse.length;
  return `<table class="sched"><caption>Area schedule: each home by its number on the plans, and the rooms the group shares</caption>
    <thead><tr><th scope="col">Space</th><th scope="col">Where</th><th scope="col" class="num">Area</th></tr></thead>
    <tbody>${grp("Homes", A.homes.length)}${A.homes.map(x => row(`${chip(x.no)} ${h(x.kind)}${x.accessible ? " · accessible" : ""}`, h(cap(x.at)), m2(x.m2))).join("")}
      ${row("Homes in all", "", m2(A.homesM2), "sub")}</tbody>
    <tbody>${grp("Shared", sharedN)}${A.rooms.map(x => row(h(x.name), h(cap(x.at)), m2(x.m2))).join("")}
      ${A.noRoom.map(s => row(h(s.label), "No room on the plans yet", `<span class="muted">${m2(s.area_m2)} asked</span>`, "none")).join("")}
      ${A.inHouse.map(s => row(h(s.label), "In the house kept as the common house", m2(s.area_m2), "none")).join("")}
      ${A.rooms.length ? row("Shared rooms in all", "", m2(A.roomsM2), "sub") : ""}</tbody>
    <tbody>${A.rest ? row("Halls, stairs and walls", "The rest of the floor area", m2(A.rest)) : ""}
      ${A.gfa ? row("Floor area", "As tested", m2(A.gfa), "tot") : row("Drawn in all", "", m2(A.homesM2 + A.roomsM2), "tot")}</tbody></table>`;
}

/* The cost of construction by what the floor holds (cohousing.cost_by_area): the homes' own floor, each shared space,
   the rest, at one cost a square metre. */
function costTable(run) {
  const c = run.cohousing || {}, cost = c.cost;
  const rows = (cost && cost.by_area) || [];
  if (!rows.length) return "";
  const total = cost.total_cad, homes = rows.filter(r => r.kind === "homes"), shared = rows.filter(r => r.kind === "shared"), rest = rows.filter(r => r.kind === "rest");
  const placed = shared.filter(r => !r.no_room), sharedCad = placed.reduce((t, r) => t + r.cost_cad, 0), sharedM2 = placed.reduce((t, r) => t + r.m2, 0);
  const row = (r, cls = "") => `<tr${cls ? ` class="${cls}"` : ""}><th scope="row">${h(r.label)}</th><td class="num">${r.no_room ? `<span class="muted">no room yet</span>` : m2(r.m2)}</td><td class="num">${r.no_room ? `<span class="muted">none</span>` : dollars(r.cost_cad)}</td><td class="num">${r.no_room ? "" : pct(r.cost_cad, total)}</td></tr>`;
  const sum = (label, a, b, cls) => `<tr class="${cls}"><th scope="row">${h(label)}</th><td class="num">${m2(a)}</td><td class="num">${dollars(b)}</td><td class="num">${pct(b, total)}</td></tr>`;
  const parts = [["construction", cost.hard_cad], ["soft costs", cost.soft_cad], ["contingency", cost.contingency_cad]].filter(([, v]) => v);
  return `<table class="sched cost"><caption>The cost of construction, by what the floor holds</caption>
    <thead><tr><th scope="col">Part of the building</th><th scope="col" class="num">Area</th><th scope="col" class="num">Cost</th><th scope="col" class="num">Share</th></tr></thead>
    <tbody>${homes.map(r => row(r)).join("")}</tbody>
    ${shared.length ? `<tbody><tr class="grp"><th scope="rowgroup" colspan="4">Shared spaces</th></tr>${shared.map(r => row(r)).join("")}${placed.length > 1 ? sum("Shared spaces in all", sharedM2, sharedCad, "sub") : ""}</tbody>` : ""}
    <tbody>${rest.map(r => row(r)).join("")}${sum(cost.land_cad ? "The building and the land" : "The building", rows.reduce((t, r) => t + r.m2, 0), total, "tot")}</tbody></table>
  <p class="note">One cost a square metre, about ${dollars(cost.per_m2_cad || total / (c.floor_m2 || 1))}: ${parts.map(([w, v]) => `${w} ${cad(v)}`).join(", ")}${cost.land_cad ? `, land ${cad(cost.land_cad)}` : "; the land is not counted"}. The construction figure is a catalogue placeholder for small wood-frame buildings, not a quote.</p>`;
}

/* What each kind of home carries, with the numbers of its homes on the plans. */
function householdTable(run, A) {
  const c = run.cohousing || {}, homes = (c.homes || []).filter(x => x.count);
  if (!homes.length) return "";
  const nos = key => A.homes.filter(x => x.block === key).map(x => x.no);
  const month = homes.some(x => x.monthly_cad != null);
  return `<table class="sched homes"><caption>What each household carries: its home's own floor and an equal share of the rest</caption>
    <thead><tr><th scope="col">Home</th><th scope="col">On the plans</th><th scope="col" class="num">The home</th><th scope="col" class="num">It carries</th><th scope="col" class="num">Its share of the cost</th>${month ? `<th scope="col" class="num">A month</th>` : ""}</tr></thead>
    <tbody>${homes.map(x => { const n = nos(x.key); return `<tr><th scope="row">${h(x.label)} <span class="muted">× ${h(x.count)}</span></th><td>${n.length ? `<span class="nos">${n.map(chip).join("")}</span>` : ""}</td><td class="num">${x.home_m2 != null ? m2(x.home_m2) : ""}</td><td class="num">${x.carries_m2 != null ? m2(x.carries_m2) : ""}</td><td class="num">${x.cost_cad != null ? `<b>${dollars(x.cost_cad)}</b>` : ""}</td>${month ? `<td class="num">${x.monthly_cad != null ? `<b>${perMonth(x.monthly_cad)}</b>` : ""}</td>` : ""}</tr>`; }).join("")}</tbody></table>
  <p class="note">"It carries" is the home's own floor and an equal share of the shared spaces, the halls and the stairs; the cost is spread the same way, so the shares add up to the building's cost.${month ? ` ${h(monthTerms(c.month))}` : ""}</p>`;
}

// ---- on screen

export function coopFrontHtml(run) {
  if (!run || !run.ledger) return "";
  const L = run.ledger, site = L.inputs.site, c = run.cohousing || {};
  const f = factsOf(run), items = checklistOf(run), done = doneOf(run.run_id);
  const mine = items.filter(i => i.group), others = items.filter(i => !i.group);
  const ticked = mine.filter(i => done.has(i.key)).length;
  const row = i => `<li class="cf-item${done.has(i.key) ? " is-done" : ""}">
      <input type="checkbox" id="cf-${h(i.key)}" data-cf="${h(i.key)}"${done.has(i.key) ? " checked" : ""}>
      <div class="cf-body"><label for="cf-${h(i.key)}"><b>${h(i.title)}</b></label>${saysMore(i) ? ` ${pill(i.status)}` : ""}
        ${i.todo || i.contact ? `<details class="cf-do"><summary>What to do</summary>${i.todo ? `<p>${h(i.todo)}</p>` : ""}${i.contact ? `<p class="cf-who">Ask ${h(i.contact)}.</p>` : ""}</details>` : ""}</div>
    </li>`;
  const P = boardPlans(run), A = areasOf(run, P);
  const plans = P && P.floors.length
    ? `<div class="cf-plans">${P.floors.map(p => `<figure class="cf-plan">${p.svg}<figcaption><b>${h(p.name)}</b>${p.homes ? ` · ${p.homes} ${p.homes === 1 ? "home" : "homes"}` : ""}</figcaption></figure>`).join("")}</div>
       <ul class="hb-key">${P.key.map(([k, tone]) => `<li><i style="background:${tone}"></i>${h(k)}</li>`).join("")}</ul>`
    : `<p class="quiet">This run has no plans to draw.</p>`;
  const tables = areaTable(A) + costTable(run) + householdTable(run, A);
  const cost = c.cost;
  return `<section class="card coop-front" id="coop-front" aria-labelledby="cf-h">
      <p class="eyebrow">For the group · ${h(f.households)} ${f.households === 1 ? "household" : "households"}</p>
      <h2 id="cf-h">${h(shortAddress(site))}: the summary, what to answer, the plans</h2>
      <section class="cf-part" aria-labelledby="cf-sum-h">
        <h3 class="cf-h" id="cf-sum-h"><span class="badge">1</span> Summary</h3>
        <dl class="ar-facts cf-facts">${factStrip(f).map(([v, w]) => `<div><dt>${h(w)}</dt><dd>${h(v)}</dd></div>`).join("")}</dl>
        <ul class="cf-reads">${readsOf(run).map(r => `<li><span class="ask-k">${h(r.label)}</span> ${marked(r.status, r.words)}</li>`).join("")}</ul>
        <p class="cf-line">${h(moneyLine(run))}</p>
        ${f.placed != null ? `<p class="cf-line warn-text">The first plans place ${h(f.placed)} of the ${h(f.homes)} homes: the checklist says what to change.</p>` : ""}
        ${tables ? `<details class="cf-areas"><summary>Areas and cost${A.gfa ? ` <span class="cont">· ${h(m2(A.gfa))}${cost ? `, ${h(cad(cost.total_cad))}` : ""}</span>` : ""}</summary><div class="cf-tables">${tables}</div></details>` : ""}
      </section>
      <section class="cf-part" aria-labelledby="cf-check-h">
        <h3 class="cf-h" id="cf-check-h"><span class="badge">2</span> What the group answers <span class="cont" id="cf-count">· ${ticked} of ${mine.length} done</span></h3>
        ${mine.length ? `<ul class="cf-check">${mine.map(row).join("")}</ul>` : `<p class="quiet">Nothing is left for the group to answer.</p>`}
        ${others.length ? `<details class="cf-others"><summary>${others.length} more the architect, the City or a funder answer</summary>${byWho(others).map(([who, list]) => `<h4 class="cf-who-h">${h(who)} <span class="cont">· ${list.length}</span></h4><ul class="cf-check">${list.map(row).join("")}</ul>`).join("")}</details>` : ""}
      </section>
      <section class="cf-part" aria-labelledby="cf-plans-h">
        <h3 class="cf-h" id="cf-plans-h"><span class="badge">3</span> Schematic plans</h3>
        <p class="cf-lead">Each home and shared room is a block at its own area, floor by floor, each home numbered and with its rooms sketched in it: what the group hands an architect to start from, not a design.</p>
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
  .hb-svg { display: block; width: 100%; height: auto; max-height: 430px; }
  .hb-svg text { fill: #1f2933; font-family: ${PRINT_FONT}; }
  .hb-svg .hb-m2, .hb-svg .hb-dim-t, .hb-svg .hb-street-t, .hb-svg .hb-kept-t, .hb-svg .hb-ctx-t, .hb-svg .hb-roof-t, .hb-svg .hb-bname { fill: #5f6672; }
  .hb-plate { fill: none; stroke: #1f2933; stroke-width: 2px; }
  .hb-b rect { stroke: rgba(31,41,51,.55); stroke-width: 1px; } .hb-b.fixed rect { stroke-dasharray: 3 2; } .hb-b.court rect { stroke-dasharray: 1 3; }
  .hb-b.rooms > rect { stroke: #1f2933; stroke-width: 1.8px; }
  .hb-b.out rect, .hb-b.hb-xstair rect { stroke: #1f2933; stroke-width: 2px; stroke-dasharray: none; }
  .hb-rooms rect.hb-room { stroke: rgba(31,41,51,.35); stroke-width: .6px; } .hb-svg .hb-room-t { fill: #39414b; }
  .hb-svg .hb-room-tag { fill: #1f2933; font-weight: 600; } .hb-b rect.hb-chip { stroke: none; } .hb-svg .hb-chip-t { font-weight: 700; letter-spacing: .02em; } .hb-svg .hb-ann { font-weight: 500; }
  .hb-flight { stroke: #1f2933; stroke-width: 1px; } .hb-tread { stroke: #5f6672; stroke-width: .6px; } .hb-roof { fill: none; stroke: #1f2933; stroke-dasharray: 6 4; stroke-width: 1px; }
  .hb-dim { stroke: #5f6672; stroke-width: .6px; } .hb-street { stroke: #5f6672; stroke-width: 1px; stroke-dasharray: 6 4; }
  .hb-lot { fill: #fff; stroke: #1f2933; stroke-width: 1.2px; } .hb-lotline { fill: none; stroke: #5f6672; stroke-width: .8px; }
  .hb-kept { fill: #5f6672; fill-opacity: .12; stroke: #5f6672; stroke-width: .9px; }
  ul.key { list-style: none; padding: 0; margin: 10px 0 0; display: flex; flex-wrap: wrap; gap: 4px 14px; font: 11.5px/1.4 ${PRINT_FONT}; color: #5b6470; }
  ul.key i { display: inline-block; width: 11px; height: 11px; border: 1px solid rgba(31,41,51,.4); margin-right: 5px; vertical-align: -1px; }`;

/* The group's summary, areas and cost, checklist and plans as one document, a part a sheet: Download PDF and Print give
   it to a cohousing group (paper.js), and the HTML opens anywhere. */
export function coopDocument(run) {
  const L = run.ledger, site = L.inputs.site;
  const f = factsOf(run), items = checklistOf(run);
  const mine = items.filter(i => i.group), others = items.filter(i => !i.group);
  const esc = h;
  const axon = (axonOf(run) || "").replace(/\stabindex="0"/, "").replace(/aria-label="[^"]*"/, `aria-label="${esc("The building in 3D on its lot, with what is round it in grey")}"`);
  const P = boardPlans(run), A = areasOf(run, P);
  let n = 0;
  // one line an item: the box, its number, what it is (and its status where that says more than "open"), then what to
  // do; whom to ask, where the engine names someone, in small type under it (no "who to ask" column: the heads say who)
  const table = list => `<table class="check"><tbody>${list.map(i => `<tr>
  <td class="cb"><span class="box" aria-hidden="true"></span></td>
  <td class="n">${++n}</td>
  <td><b>${esc(i.title)}</b>${saysMore(i) ? ` <span class="st">${esc(PLAIN_STATUS_WORD[i.status] || i.status)}</span>` : ""}${i.todo || i.finding ? `<span class="do">${esc(i.todo || i.finding)}</span>` : ""}${i.contact ? `<span class="contact">Ask ${esc(i.contact)}.</span>` : ""}</td></tr>`).join("\n")}</tbody></table>`;
  const facts = [
    ["What", `${f.homes} ${f.homes === 1 ? "home" : "homes"} for ${f.households} ${f.households === 1 ? "household" : "households"}${f.buildings > 1 ? `, in ${f.buildings} buildings` : ""}`],
    f.storeys ? ["Floors", `${f.storeys} ${f.storeys === 1 ? "storey" : "storeys"}${f.height ? `, ${fmtNum(f.height)} m tall` : ""}`] : null,
    f.gfa ? ["Floor area", `${fmtNum(f.gfa)} m²${f.fsr ? `, FSR ${f.fsr}` : ""}`] : null,
    f.shared ? ["Shared", `${fmtNum(f.shared)} m²${f.perHousehold ? `; ${fmtNum(f.perHousehold)} m² a household with the shared spaces counted in` : ""}`] : null,
    ...readsOf(run).map(r => [r.label, r.words]),
  ].filter(Boolean);
  const areas = [areaTable(A), costTable(run)].filter(Boolean), shares = householdTable(run, A);
  const odd = P && P.floors.length > 1 && P.floors.length % 2 === 1;
  const key = P ? `<ul class="key">${P.key.map(([k, tone]) => `<li><i style="background:${tone}"></i>${esc(k)}</li>`).join("")}</ul>` : "";
  const head = (part, words) => `<header class="sheet-head"><span>First Read · for the group · ${esc(shortAddress(site))}</span><span>${esc(part)}</span></header>
<h2><span class="pn">${esc(part.split(" ")[0])}</span> ${esc(words)}</h2>`;
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>First Read for the group: ${esc(shortAddress(site))}</title>
<style>
  @page { size: letter; margin: 15mm 14mm 16mm; }
  * { box-sizing: border-box; }
  body { font: 14px/1.55 ${PRINT_FONT}; color: #1c2430; max-width: 820px; margin: 32px auto; padding: 0 20px; font-variant-numeric: tabular-nums; }
  /* one family (10 Dec 2026): the title in its Medium, where a serif set it apart before */
  h1 { font: 500 28px/1.15 ${PRINT_FONT}; letter-spacing: -.01em; margin: 2px 0 6px; }
  ${PRINT_SVG}
  h2 { font: 600 15px/1.3 ${PRINT_FONT}; margin: 0 0 12px; padding-bottom: 8px; border-bottom: 1.5px solid #1c2430; }
  h2 .pn { display: inline-block; min-width: 22px; height: 22px; line-height: 22px; text-align: center; border-radius: 50%; background: #1c2430; color: #fff; font-size: 12px; margin-right: 6px; vertical-align: 1px; }
  h3 { font: 600 13px/1.3 ${PRINT_FONT}; margin: 18px 0 6px; } h3 span { font-weight: 400; color: #5b6470; }
  .eyebrow, .meta, .note, .sheet-head { font: 12.5px/1.5 ${PRINT_FONT}; color: #5b6470; }
  .eyebrow { letter-spacing: .06em; text-transform: uppercase; font-size: 11px; font-weight: 600; margin: 0; }
  .meta { margin: 0 0 18px; } p { margin: 0 0 9px; } .note { margin: 6px 0 14px; max-width: 72ch; }
  .sheet-head { display: none; justify-content: space-between; gap: 12px; font-size: 10.5px; padding-bottom: 6px; margin-bottom: 14px; border-bottom: 1px solid #dde1e6; }
  section.sheet { margin: 0 0 30px; }
  section.sheet + section.sheet { padding-top: 14px; }
  .build { display: grid; grid-template-columns: minmax(0, 1.1fr) minmax(0, 1fr); gap: 18px; align-items: start; margin-bottom: 14px; }
  .axon { margin: 0; } .axon svg { display: block; width: 100%; height: auto; max-height: 340px; background: #fff; border: 1px solid #dde1e6; border-radius: 4px; }
  figcaption { font: 11.5px/1.45 ${PRINT_FONT}; color: #5b6470; margin-top: 5px; }
  table { width: 100%; border-collapse: collapse; font: 12.5px/1.45 ${PRINT_FONT}; }
  caption { text-align: left; font: 600 13px/1.3 ${PRINT_FONT}; color: #1c2430; padding: 0 0 6px; caption-side: top; }
  .facts th { text-align: left; font-weight: 600; color: #5b6470; width: 30%; padding: 5px 8px 5px 0; vertical-align: top; border-bottom: 1px solid #eceef1; } .facts td { padding: 5px 0; vertical-align: top; border-bottom: 1px solid #eceef1; }
  .money { font-size: 15px; line-height: 1.5; margin: 4px 0 12px; }
  table.sched { margin: 12px 0 4px; break-inside: avoid; font-size: 12px; }
  table.sched th, table.sched td { text-align: left; font-weight: 400; padding: 3px 10px 3px 0; border-bottom: 1px solid #eceef1; vertical-align: top; }
  table.sched thead th { font-weight: 600; color: #5b6470; border-bottom: 1.5px solid #1c2430; }
  table.sched .num { text-align: right; padding-right: 0; white-space: nowrap; }
  table.sched tr.grp th { font-weight: 600; padding-top: 10px; border-bottom: 1px solid #c9ced5; } table.sched tr.grp th span { font-weight: 400; color: #5b6470; }
  table.sched tr.sub th, table.sched tr.sub td { font-weight: 600; color: #39414b; }
  table.sched tr.tot th, table.sched tr.tot td { font-weight: 700; border-top: 1.5px solid #1c2430; border-bottom: none; padding-top: 6px; }
  table.sched tr.none th, .muted { color: #6b7380; }
  table .no { display: inline-block; min-width: 24px; height: 18px; line-height: 18px; padding: 0 4px; border-radius: 3px; font-size: 10.5px; font-weight: 700; letter-spacing: .02em; text-align: center; margin-right: 5px; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  table .nos { display: inline-flex; flex-wrap: wrap; gap: 3px; } table .nos .no { margin-right: 0; }
  table.check { margin: 4px 0 8px; }
  table.check td { vertical-align: top; padding: 9px 10px 9px 0; border-bottom: 1px solid #e3e6ea; } table.check tr { break-inside: avoid; }
  table.check .cb { width: 22px; padding-right: 6px; } table.check td.n { width: 24px; font-weight: 600; color: #5b6470; text-align: right; padding-right: 10px; }
  .box { display: inline-block; width: 14px; height: 14px; border: 1.5px solid #1c2430; border-radius: 2px; margin-top: 1px; }
  .do { display: block; margin-top: 3px; font: 13.5px/1.5 ${PRINT_FONT}; color: #1c2430; }
  .contact { display: block; margin-top: 3px; font-size: 11.5px; color: #5b6470; }
  .st { font: 600 10px/1 ${PRINT_FONT}; border: 1px solid #1c2430; border-radius: 3px; padding: 2px 5px; margin-left: 4px; white-space: nowrap; vertical-align: 1px; }
  .plans { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 16px 20px; } .plans figure { margin: 0; break-inside: avoid; }
  .plans figure svg { border: 1px solid #dde1e6; border-radius: 4px; }
  .plans.one { grid-template-columns: minmax(0, 1fr); }
  .plans-key { align-self: end; padding: 0 0 26px 8px; } .plans-key .key-h { font: 600 12px/1.3 ${PRINT_FONT}; margin: 0 0 4px; }
  .plans-key ul.key { flex-direction: column; gap: 6px; margin: 0; }
  ${PLAN_CSS}
  figure, .build { break-inside: avoid; }
  footer.what { margin-top: 22px; padding-top: 8px; border-top: 1px solid #c9ced5; }
  @media (max-width: 640px) { .build, .plans { grid-template-columns: 1fr; } }
  @media print {
    body { margin: 0 auto; padding: 0; max-width: none; } a { color: inherit; }
    .sheet-head { display: flex; }
    section.sheet { margin: 0; } section.sheet + section.sheet { padding-top: 0; }
    section.sheet.new { break-before: page; }
    h2, caption, h3 { break-after: avoid; }
    .plans .hb-svg { max-height: 330px; }
  }
</style></head><body>
<section class="sheet">
<p class="eyebrow">First Read · for the group, ${esc(f.households)} ${f.households === 1 ? "household" : "households"}</p>
<h1>${esc(String(site.address || site.id))}</h1>
<p class="meta">Rules as of ${esc(dateWords(L.run.as_of))} · ${esc(rev(run.run_id))}</p>
<h2><span class="pn">1</span> Summary</h2>
<div class="build">
  ${axon ? `<figure class="axon">${axon}<figcaption>In 3D on the lot: the building in blue, the neighbours in grey, the yards dashed. Drawn from the figures tested, not a design.</figcaption></figure>` : ""}
  <table class="facts"><tbody>${facts.map(([k, v]) => `<tr><th scope="row">${esc(k)}</th><td>${esc(v)}</td></tr>`).join("")}</tbody></table>
</div>
<p class="money">${esc(moneyLine(run))}</p>
${f.placed != null ? `<p>The first plans place ${esc(f.placed)} of the ${esc(f.homes)} homes; the checklist says what to change.</p>` : ""}
${shares}
<footer class="what"><p class="note">${esc(NOT_AN_APPROVAL)} The full memo holds every rule and number behind these pages.</p></footer>
</section>
${areas.length ? `<section class="sheet new">
${head("2 Areas and cost", "Areas and cost")}
${areas.join("\n")}
</section>` : ""}
<section class="sheet new">
${head("3 Checklist", "Checklist")}
${mine.length ? `<h3>What the group answers <span>· ${mine.length}</span></h3>${table(mine)}` : "<p>Nothing is left for the group to answer.</p>"}
${others.length ? byWho(others).map(([who, list]) => `<h3>${esc(who)} answers <span>· ${list.length}</span></h3>${table(list)}`).join("\n") : ""}
</section>
<section class="sheet new">
${head("4 Schematic plans", "Schematic plans")}
${P && P.floors.length ? `<p class="note">Each home and shared room is a block at its own area, floor by floor, on the lot with its neighbours and the street; each home has its number, the same as in the area schedule, and its rooms as bubbles at their usual sizes. For the architect to start from: not a design, and not drawn to the Building Code.</p>
<div class="plans${P.floors.length === 1 ? " one" : ""}">${P.floors.map(p => `<figure>${p.svg}<figcaption><b>${esc(p.name)}</b>${p.homes ? ` · ${p.homes} ${p.homes === 1 ? "home" : "homes"}` : ""}</figcaption></figure>`).join("")}${odd ? `<div class="plans-key"><p class="key-h">Key</p>${key}</div>` : ""}</div>
${odd ? "" : key}` : "<p>This run has no plans to draw.</p>"}
<p class="note">The file for an architect (First Read's package) carries the same plans as blocks with their program rows, to open in First Read or in Revit.</p>
</section>
</body></html>`;
}
