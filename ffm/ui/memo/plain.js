/* The memo's front for a reader in plain words (30 Nov 2026, the homeowner's flow): where the manager's memo opens on
   "the ask" and a board's decision, this one opens on a few sentences an owner can read to a neighbour: what they asked
   for on which lot, what the rules read here say of it, and how many things are open (since 9 Dec 2026 a short lead:
   the figures and the open items are in the views under it). Every figure is the ledger's or the massing's; the
   sentences only choose the words. It never says "approved": nothing here is one.
   The same sentences make the summary an owner downloads, one page that prints, with the plan and the list of who to
   ask. */

import { floorOf, fmtNum, h, PLAIN_STATUS_WORD, setStatus, toast } from "../core/util.js";
import { state } from "../core/state.js";
import { rev } from "../runs.js";
import { dateWords } from "./memo.js";
import { downloadPackage } from "../handoff.js";
import { loadPaper } from "../core/lazy.js";
import { todoOf, whoOf } from "./lanes.js";
import { axonOf, isLaneway, lanePlans, laneSchedule, laneScheduleNote, laneScheduleTables } from "../figures/lane-plans.js";

const INTENT_WORDS = { convert: "keep the house and divide it into homes", laneway: "keep the house and add a laneway house",
  both: "divide the house and add a laneway house", rebuild: "take the house down and build new" };

const homesOf = opt => Object.values(opt.units || {}).reduce((s, n) => s + (Number(n) || 0), 0);

/* A laneway house's rooms and parking (option.laneway_spaces, architect.js `writeLane`) in words. */
const BEDS = { studio: "a studio", one_bed: "1 bedroom", two_bed: "2 bedrooms", three_bed_plus: "3 bedrooms" };
const PARK = { pad: "a parking pad by the lane", garage: "a garage in it", none: "no parking" };
function laneRooms(sp) {
  const n = Number(sp.bathrooms) || 1;
  const rooms = [BEDS[sp.bedrooms] || "one home", `${n} bathroom${n === 1 ? "" : "s"}`, sp.den ? "a den or office" : "", sp.laundry ? "laundry" : "", sp.storage ? "storage" : ""].filter(Boolean);
  return `${rooms.join(", ")}; ${PARK[sp.parking] || "parking not said"}`;
}

const sec11Of = opt => ((opt || {}).rear_building || {}).regulated === "section_11";

/* What the rules read here say of the building, in one sentence, from answer 1's outright verdict. */
function verdictSentence(L) {
  const a = L.summary.answers.allowed, o = a.outright || {};
  const tested = (L.run.zoning || {}).basis === "tested";
  if (tested) return `This reads ${L.run.zoning.district}, a zoning the lot does not have: it holds only if Council rezones the lot, and this page cannot say whether the City would support that.`;
  // a rezoning Council has already decided (option.rezoning_approved_on, 9 Dec 2026): the limits it is over are not open
  // items, so "the list below says which limit" pointed at nothing; said as a fact, without the word "approved"
  const opt = L.inputs.option || {}, decided = ((a.by_rezoning || {}).verdict === "approved") && opt.rezoning_approved_on;
  if (o.verdict === "no" && decided) return `As drawn, this is more than the lot's ${L.inputs.site.zoning_district || "own"} zoning allows, and Council rezoned the lot for it on ${dateWords(opt.rezoning_approved_on)}. You still need a permit.`;
  switch (o.verdict) {
    case "yes": return "This is within the zoning limits, with no rezoning. You still need a permit.";
    case "yes, with conditions": return "This is within the zoning limits if the conditions listed below are met. You still need a permit.";
    case "no": return "As drawn, this is more than the zoning allows on the lot. The list below says which limit, and by how much.";
    case "not yet confirmed": return "The rules could not settle this yet: a figure is missing, or someone has to decide. The list below says which.";
    default: return `The zoning for this lot was not assessed${o.why ? `: ${o.why}` : ""}. The list below says who to ask.`;
  }
}

/* The sentences, as plain strings (the page and the downloaded summary both print them): a short lead (9 Dec 2026, Kai,
   of "In plain words": "is it necessary? it feels redundant with the views below", then "trim it"). Only what nothing
   else on the page says: what the owner asked for on which lot, a garage taken down for a laneway house, homes the
   first plans could not fit, and the verdict, then how many things are open. The figures (floors, height, floor area,
   the footprint, the rooms, the cost) are the title block's, the build table's, the Cost tab's and the drawings', and
   the open items are the checklist's, so they are not repeated here. `where` names the list the open count points to. */
export function plainSentences(run, where = "the list below") {
  const L = run.ledger, site = L.inputs.site, opt = L.inputs.option;
  const homes = homesOf(opt);
  const out = [];
  const place = String(site.address || site.id).split(",")[0];
  const lotWords = `${site.site_area_m2 ? `${fmtNum(Math.round(site.site_area_m2))} m² ` : ""}${site.zoning_district ? `${site.zoning_district} ` : ""}lot`;
  // a laneway house behind the house kept (ffm/laneway.py): the building tested is it
  const lane = !!(opt.rear_building && opt.rear_building.kind === "laneway_house");
  const what = lane ? "a laneway house behind the house you keep" : homes ? `${homes} home${homes === 1 ? "" : "s"}` : "a building";
  // the intent already says what a laneway house is; for the others the count tested follows it
  out.push(site.intent && INTENT_WORDS[site.intent]
    ? `You want to ${INTENT_WORDS[site.intent]} on ${place}, a ${lotWords}${lane ? "" : `; this tested ${what}`}.`
    : `This tested ${what} on ${place}, a ${lotWords}.`);
  // under Section 11 (R1-1) a garage or shed by the lane makes way for the laneway house (boundary._laneway_split)
  const gone = lane && sec11Of(opt) ? (opt.rear_building.replaces_m2 || []) : [];
  if (gone.length) out.push(`The ${gone.map(x => `${fmtNum(Math.round(x))} m²`).join(" and ")} garage or shed by the lane comes down for it.`);
  // the first plans place fewer homes than were asked for: said here, because the count above is the one tested
  const lay = run.layout;
  if (!lane && lay && lay.units_total && lay.units_placed < lay.units_total) out.push(`The first rough floor plans fit ${lay.units_placed} of the ${lay.units_total} homes. The count is what the zoning was tested on; fitting them is an architect's work.`);
  out.push(verdictSentence(L));
  const open = L.summary.answers.unsure || [];
  out.push(open.length ? `${open.length} thing${open.length === 1 ? " is" : "s are"} still open: ${where} says what each is and who can settle it.` : "The rules leave nothing open.");
  return out;
}

/* The open items in an owner's words: the plain status, what it is, what to do, who does it and who to ask. A homeowner has
   no development manager, so the manager's items are the architect's they hire (lanes.js whoOf). */
const PERSON = { Architect: "an architect", Owner: "you", City: "the City", Planner: "the City", Funder: "a funder", Operator: "an operator",
  Developer: "a developer", Manager: "the development manager", Group: "the group" };
const personOf = u => { const w = whoOf(u), k = w.split(" ")[0]; return PERSON[k] ? `${PERSON[k]}${/ (and|or) /i.test(w) ? ` ${w.split(" ").slice(1).join(" ").toLowerCase()}` : ""}` : w.toLowerCase(); };
function openItems(run) {
  return (run.ledger.summary.answers.unsure || []).map(u => ({
    status: u.status, word: PLAIN_STATUS_WORD[u.status] || u.status, title: u.title, finding: u.finding,
    // the engine ends an action with "Ask: <contact>." (engine.summarise); the checklist says who on its own line
    todo: todoOf(u).replace(/\s*Ask:[\s\S]*$/, ""), person: personOf(u), contact: u.contact || "",
    who: u.contact || personOf(u),
  }));
}

/* Who to consult, once each, with the items they settle (by number in the checklist): the person who acts, and any
   office to ask, in the order they first come. One office named with a note ("…, an enquiry officer (which use the
   building is)") is the same office: it is listed once, by its name. */
const officeOf = c => String(c).replace(/\s*\([^)]*\)\s*$/, "").replace(/,\s*an enquiry officer$/i, "").trim();
function consultList(items) {
  const by = new Map();
  items.forEach((i, n) => {
    for (const w of [i.person, i.contact && officeOf(i.contact)].filter(x => x && x !== "you")) {
      if (!by.has(w)) by.set(w, []);
      if (!by.get(w).includes(n + 1)) by.get(w).push(n + 1);
    }
  });
  return [...by.entries()].map(([who, ns]) => ({ who, ns }));
}

export const NOT_AN_APPROVAL = "A first read by an independent student tool, not the City's and not advice. It reads the written rules as of the date shown; only the City approves a building.";

/* The lead on screen, the open items left to "What should be resolved?" under it (architect-read.js, section 3), which
   lists each with who resolves it (the list that was here repeated it, 9 Dec 2026). */
export function plainFrontHtml(run) {
  const L = run.ledger;
  return `<section class="card plain-front" id="plain-front" aria-labelledby="plain-front-h">
      <p class="eyebrow">In plain words</p>
      <h2 id="plain-front-h">What the rules say about your lot</h2>
      ${plainSentences(run, "section 3 below, “What should be resolved?”,").map(s => `<p class="plain-line">${h(s)}</p>`).join("")}
      <div class="form-actions plain-actions">
        <button type="button" class="btn btn-primary" id="plain-download">Download the summary</button>
        <button type="button" class="btn" id="plain-package">Get the file for an architect</button>
      </div>
      <p class="quiet plain-note">${h(NOT_AN_APPROVAL)} Rules as of ${h(dateWords(L.run.as_of))}; this memo is ${h(rev(run.run_id))}.</p>
    </section>`;
}

/* The build in figures, for the summary's table: what it is, its floors, height, floor area, footprint, rooms, what the
   zoning read here says and a rough cost. Every figure is the run's. */
const OUTRIGHT_PLAIN = { yes: "Within the zoning limits", "yes, with conditions": "Within the limits, with conditions", no: "Over a zoning limit",
  "not yet confirmed": "Not settled yet", "not assessed": "Not assessed" };
function buildFacts(run) {
  const L = run.ledger, opt = L.inputs.option, m = run.massing || {};
  const p = (m.masses || []).find(x => x.name === "proposed") || {};
  const F = floorOf(L, run.massing), lane = !!(opt.rear_building && opt.rear_building.kind === "laneway_house");
  const homes = homesOf(opt), sp = opt.laneway_spaces, rows = [];
  rows.push(["What", lane ? "A laneway house behind the house you keep" : homes ? `${homes} home${homes === 1 ? "" : "s"}` : "A building"]);
  const st = Number(p.storeys || opt.storeys) || null;
  if (st) {
    const t = lane && p.tiers && p.tiers.length === 2 ? p.tiers : null;
    rows.push(["Floors", t ? `${st}: ${t.map((x, k) => `${k ? "an upper floor" : "a ground floor"} of about ${fmtNum(Math.round(x.width_m * x.depth_m))} m²`).join(" and ")}, the upper one stepped back` : `${st} storey${st === 1 ? "" : "s"}`]);
  }
  if (opt.height_m) rows.push(["Height tested", `${fmtNum(opt.height_m)} m`]);
  if (F.gfa) rows.push(["Floor area", `${fmtNum(Math.round(F.gfa))} m²${lane && sec11Of(opt) ? ", counted within the floor area your zoning allows (Section 11)" : F.fsr != null ? `, ${(Math.round(F.fsr * 100) / 100).toFixed(2)} times the lot's area${F.kept ? `, counting the ${fmtNum(Math.round(F.kept))} m² of the house kept` : ""}` : ""}`]);
  if (p.plate_width_m && p.plate_depth_m) rows.push(["Footprint", `about ${fmtNum(p.plate_width_m)} by ${fmtNum(p.plate_depth_m)} m`]);
  if (lane && sp && typeof sp === "object") rows.push(["Rooms", laneRooms(sp)]);
  const o = (L.summary.answers.allowed || {}).outright || {};
  if (o.verdict) rows.push(["Zoning", OUTRIGHT_PLAIN[o.verdict] || o.verdict]);
  const pf = run.proforma;
  if (pf && pf.available && (pf.capital || {}).total != null) rows.push(["Rough cost", `about $${Math.round(pf.capital.total / 1000).toLocaleString("en-CA")},000, a placeholder, not a quote`]);
  return rows;
}

/* The district's figures against the build's (run.guidelines, package.guidelines): only the rows with both numbers. On a
   laneway house the yards are the house's (the option's setbacks; the laneway house has its own, ffm/laneway.py), so
   they say so. */
function limitRows(run) {
  const o = run.ledger.inputs.option || {}, lane = !!(o.rear_building && o.rear_building.kind === "laneway_house");
  return (((run.guidelines || {}).rows) || []).filter(r => typeof r.limit === "number" && typeof r.proposed === "number")
    // the yards of a laneway house read under Section 11 are its own (cov.r1_1.laneway_house), not the house's
    .map(r => ({ figure: lane && /yard/i.test(r.figure) && !/laneway_house/.test(r.rule_id || "") ? `${r.figure}, the house kept` : r.figure, yours:`${fmtNum(Math.round(r.proposed * 100) / 100)}${r.unit ? ` ${r.unit}` : ""}`, limit: `${fmtNum(r.limit)}${r.unit ? ` ${r.unit}` : ""}`, word: PLAIN_STATUS_WORD[r.status] || r.status }));
}

/* The area schedule for the summary (9 Dec 2026, Kai: "add an area schedule to the summary sheet as well"): a laneway
   house's rooms and their areas by use (lane-plans.js); any other building the first plans' schedule, a row a floor with
   its homes and gross area (layout.area_schedule). Empty where the run has neither. */
const TYPE_WORD = { studio: "studio", one_bed: "1-bed", two_bed: "2-bed", three_bed_plus: "3-bed+", four_bed: "4-bed" };
function areasSection(run, esc) {
  const S = laneSchedule(run);
  if (S) {
    const T = laneScheduleTables(S);
    return `<section class="areas"><h2>Area schedule</h2>
<p class="meta">The laneway house room by room, about ${fmtNum(Math.round(S.total * 10) / 10)} m² on ${S.floors.length === 1 ? "one floor" : `${S.floors.length} floors`}, as the sketch shares out its floors.</p>
${T.rooms}<h3>By use</h3>${T.uses}<p class="note">${esc(laneScheduleNote(S))}</p></section>`;
  }
  const s = (run.layout || {}).area_schedule;
  if (!s || !(s.floors || []).length) return "";
  const m2 = v => Math.round(Number(v) || 0).toLocaleString("en-CA");
  const types = r => Object.entries(r.homes || {}).filter(([, n]) => n).map(([k, n]) => `${n} ${TYPE_WORD[k] || k}`).join(", ");
  const row = (r, cls = "") => `<tr${cls ? ` class="${cls}"` : ""}><th scope="row">${esc(r.name)}</th><td class="num">${esc(r.homes_total)}</td><td>${esc(types(r))}</td><td class="num">${m2(r.gross_m2)}</td></tr>`;
  return `<section class="areas"><h2>Area schedule</h2>
<table class="area-table"><thead><tr><th scope="col">Floor</th><th scope="col" class="num">Homes</th><th scope="col">By type</th><th scope="col" class="num">Gross m²</th></tr></thead>
<tbody>${s.floors.map(r => row(r)).join("")}${row({ name: "In all", homes_total: s.totals.homes_total, homes: s.totals.homes, gross_m2: s.totals.gross_m2 }, "total")}</tbody></table>
<p class="note">From the first rough floor plans, each floor's area with its walls. A home on more than one floor is counted on the floor you enter it.</p></section>`;
}

/* The summary an owner keeps (9 Dec 2026, Kai: "Export for homeowner should be simpler. A summary, a checklist of open
   items and who to consult"; then, the same day, "it should be a summary of the build with a screen cap of the axon. and
   checklist of things to verify and do with whom can solve it"): the build in figures beside its axonometric (FIG 01's
   3D view at the angle last turned to, figures/lane-plans.js axonOf), the plain sentences, a laneway house's rooms, the
   zoning's figures against the build's, and the open items as a checklist in two parts: what to verify (what nobody has
   checked: the uncertain items) and what to do (a condition to meet, a limit to fix: the conditional and failing ones),
   each with a box to tick and who can settle it; then who to consult, once each. The homeowner's Download PDF and Print
   give it (paper.js), and the HTML opens anywhere. The rules and every clause stay in the memo and the architect's file. */
export function plainDocument(run) {
  const L = run.ledger, site = L.inputs.site;
  const all = openItems(run);
  const verify = all.filter(i => i.status !== "fail" && i.status !== "conditional"), todo = all.filter(i => i.status === "fail" || i.status === "conditional");
  const items = [...verify, ...todo], consult = consultList(items);
  const esc = h, cap = s => String(s).charAt(0).toUpperCase() + String(s).slice(1);
  // the axonometric as drawn on screen, made still: no keyboard focus, no "drag to turn" in its name
  const axon = (axonOf(run) || "").replace(/\stabindex="0"/, "").replace(/aria-label="[^"]*"/, `aria-label="${esc("The building in 3D on its lot, with what is round it in grey")}"`);
  const plans = lanePlans(run, 22);
  const limits = limitRows(run);
  const facts = buildFacts(run);
  let n = 0;
  const table = (list, head) => `<table class="check"><thead><tr><th class="cb" scope="col"><span class="sr">Done</span></th><th scope="col">${head}</th><th scope="col">Who can settle it</th></tr></thead><tbody>${list.map(i => `<tr>
  <td class="cb"><span class="box" aria-hidden="true"></span></td>
  <td><span class="n">${++n}.</span> <b>${esc(i.title)}</b> <span class="st">${esc(i.word)}</span><span class="do">${esc(i.todo || i.finding || "")}</span></td>
  <td class="who">${esc(cap(i.person))}${i.contact && officeOf(i.contact).toLowerCase() !== String(i.person).toLowerCase() ? `<span class="contact">ask ${esc(i.contact)}</span>` : ""}</td></tr>`).join("\n")}</tbody></table>`;
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>First Read summary: ${esc(String(site.address || site.id).split(",")[0])}</title>
<style>
  body { font: 14.5px/1.55 Georgia, "Times New Roman", serif; color: #1c2430; max-width: 760px; margin: 32px auto; padding: 0 20px; }
  h1 { font-size: 26px; line-height: 1.2; margin: 0 0 4px; } h2 { font: 600 13.5px/1.3 system-ui, sans-serif; letter-spacing: .05em; text-transform: uppercase; margin: 26px 0 10px; padding-top: 8px; border-top: 1px solid #c9ced5; }
  h3 { font: 600 14px/1.3 system-ui, sans-serif; margin: 16px 0 6px; } h3 span { font-weight: 400; color: #5b6470; }
  .meta, .note { font: 13px/1.5 system-ui, sans-serif; color: #5b6470; } p { margin: 0 0 9px; }
  .build { display: grid; grid-template-columns: minmax(0, 1.15fr) minmax(0, 1fr); gap: 18px; align-items: start; }
  .axon { margin: 0; } .axon svg { display: block; width: 100%; height: auto; max-height: 380px; background: #fff; border: 1px solid #dde1e6; border-radius: 4px; }
  .axon figcaption, .plans figcaption { font: 12px/1.45 system-ui, sans-serif; color: #5b6470; margin-top: 5px; }
  table { width: 100%; border-collapse: collapse; font: 13px/1.45 system-ui, sans-serif; }
  .facts th { text-align: left; font-weight: 600; color: #5b6470; width: 34%; padding: 5px 8px 5px 0; vertical-align: top; } .facts td { padding: 5px 0; vertical-align: top; border-bottom: 1px solid #eceef1; } .facts th { border-bottom: 1px solid #eceef1; }
  .plans { display: flex; flex-wrap: wrap; gap: 14px 22px; align-items: flex-end; } .plans figure { margin: 0; } .plans svg { display: block; max-width: 100%; height: auto; }
  ul.notes { font: 12.5px/1.5 system-ui, sans-serif; color: #5b6470; padding-left: 18px; margin: 8px 0 0; }
  .limits th, .limits td { text-align: left; padding: 5px 8px 5px 0; border-bottom: 1px solid #eceef1; } .limits thead th { color: #5b6470; font-weight: 600; }
  /* the area schedule: a laneway house's rooms by floor, each floor's sum, then by use; else a row a floor */
  .area-table { margin-bottom: 8px; } .area-table th, .area-table td { text-align: left; padding: 4px 10px 4px 0; border-bottom: 1px solid #eceef1; }
  .area-table thead th { color: #5b6470; font-weight: 600; } .area-table tbody th { font-weight: 400; } .area-table .num { text-align: right; font-variant-numeric: tabular-nums; }
  .area-table tr.floor-head th { padding-top: 10px; font-size: 11.5px; letter-spacing: .04em; text-transform: uppercase; color: #5b6470; border-bottom: 1px solid #c9ced5; }
  .area-table tr.sub th, .area-table tr.sub td { font-weight: 600; } .area-table tr.total th, .area-table tr.total td { font-weight: 700; border-top: 1.5px solid #1c2430; }
  .area-table tr { break-inside: avoid; } .areas .note { margin-top: 6px; }
  table.check { margin-bottom: 6px; } table.check thead th { text-align: left; font-weight: 600; color: #5b6470; padding: 4px 8px 4px 0; border-bottom: 1.5px solid #1c2430; }
  table.check td { vertical-align: top; padding: 8px 10px 8px 0; border-bottom: 1px solid #e3e6ea; } table.check tr { break-inside: avoid; }
  table.check .cb { width: 22px; } table.check td.who { width: 30%; } .contact { display: block; color: #5b6470; margin-top: 2px; }
  .box { display: inline-block; width: 13px; height: 13px; border: 1.5px solid #1c2430; border-radius: 2px; margin-top: 2px; }
  .n { font-weight: 600; } .do { display: block; margin-top: 3px; font-family: Georgia, "Times New Roman", serif; font-size: 14px; }
  .st { font: 600 10.5px/1 system-ui, sans-serif; border: 1px solid #1c2430; border-radius: 3px; padding: 2px 5px; margin-left: 4px; white-space: nowrap; vertical-align: 1px; }
  .sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); }
  ul.consult { padding-left: 18px; font: 13px/1.5 system-ui, sans-serif; } ul.consult li { margin-bottom: 5px; }
  figure, .build, .plans { break-inside: avoid; }
  @media (max-width: 640px) { .build { grid-template-columns: 1fr; } }
  /* the checklist on a page of its own, with who to consult (9 Dec 2026, Kai: "split the checklist to a separate page") */
  .checklist { break-before: page; }
  @media screen { .checklist { margin-top: 44px; padding-top: 14px; border-top: 3px double #c9ced5; } .checklist > h2:first-child { border-top: 0; padding-top: 0; } }
  @media print { body { margin: 0 auto; } a { color: inherit; } h2 { break-after: avoid; } .checklist > h2:first-child { margin-top: 0; } }
</style></head><body>
<p class="meta">First Read · the first read on what can be designed here</p>
<h1>${esc(String(site.address || site.id))}</h1>
<p class="meta">Rules as of ${esc(dateWords(L.run.as_of))} · ${esc(rev(run.run_id))}</p>
<h2>The build</h2>
<div class="build">
  ${axon ? `<figure class="axon">${axon}<figcaption>In 3D on the lot${isLaneway(run) ? ", seen from the lane" : ""}: the building in blue, ${(((run.massing || {}).lot || {}).existing || []).length ? "the house kept and the neighbours" : "the neighbours"} in grey, the yards dashed. Drawn from the figures tested, not a design.</figcaption></figure>` : ""}
  <table class="facts"><tbody>${facts.map(([k, v]) => `<tr><th scope="row">${esc(k)}</th><td>${esc(v)}</td></tr>`).join("")}</tbody></table>
</div>
<h3>In plain words</h3>
${plainSentences(run, "the checklist on the last page").map(s => `<p>${esc(s)}</p>`).join("\n")}
${plans ? `<h2>The rooms, roughly</h2>
<div class="plans">${plans.plans.map(p => `<figure>${p.svg}<figcaption><b>${esc(p.name)}</b> · about ${fmtNum(p.area)} m²</figcaption></figure>`).join("")}</div>
<ul class="notes"><li>Each room is drawn at about the size it could be, to show how the floors could be shared out. It is not a design: an architect draws the real plans.</li>${plans.L.notes.map(t => `<li>${esc(t)}</li>`).join("")}</ul>` : ""}
${areasSection(run, esc)}
${limits.length ? `<h2>The zoning's figures</h2>
<table class="limits"><thead><tr><th scope="col">Figure</th><th scope="col">This build</th><th scope="col">The limit</th><th scope="col">Reads</th></tr></thead><tbody>${limits.map(r => `<tr><td>${esc(r.figure)}</td><td>${esc(r.yours)}</td><td>${esc(r.limit)}</td><td>${esc(r.word)}</td></tr>`).join("")}</tbody></table>` : ""}
<section class="checklist">
<h2>Checklist</h2>
<p class="meta">${esc(String(site.address || site.id).split(",")[0])} · rules as of ${esc(dateWords(L.run.as_of))}</p>
${items.length ? `${verify.length ? `<h3>To verify <span>· what nobody has checked yet</span></h3>${table(verify, "What to verify")}` : ""}
${todo.length ? `<h3>To do <span>· a condition to meet or a limit to fix</span></h3>${table(todo, "What to do")}` : ""}` : "<p>The rules leave nothing open.</p>"}
${consult.length ? `<h2>Who to consult</h2><ul class="consult">${consult.map(c => `<li><b>${esc(cap(c.who))}</b>: ${c.ns.length === 1 ? "item" : "items"} ${c.ns.join(", ")}.</li>`).join("\n")}</ul>` : ""}
</section>
<h2>What this is</h2>
<p class="note">${esc(NOT_AN_APPROVAL)} The full memo, the drawings and the file for an architect hold every rule and number behind this page.</p>
</body></html>`;
}

export function wirePlainFront(run) {
  // the summary as a PDF, as the Export bar's Download PDF gives it to a homeowner (paper.js); the print dialog on the web
  const dl = document.getElementById("plain-download");
  if (dl) dl.addEventListener("click", () => loadPaper().then(p => p.exportPdf()).catch(e => toast(`The summary was not written: ${e.message}`, true)));
  const pk = document.getElementById("plain-package");
  if (pk) pk.addEventListener("click", () => { if (state.run) downloadPackage(); });
}
