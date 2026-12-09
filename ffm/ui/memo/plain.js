/* The memo's front for a reader in plain words (30 Nov 2026, the homeowner's flow): where the manager's memo opens on
   "the ask" and a board's decision, this one opens on a few sentences an owner can read to a neighbour: the lot, what
   was tested, what the rules read here say of it, what nobody has checked, and who to ask. Every figure is the
   ledger's or the massing's; the sentences only choose the words. It never says "approved": nothing here is one.
   The same sentences make the summary an owner downloads, one page that prints, with the plan and the list of who to
   ask. */

import { floorOf, fmtNum, h, PLAIN_STATUS_WORD, pill, setStatus, toast } from "../core/util.js";
import { state } from "../core/state.js";
import { rev } from "../runs.js";
import { dateWords } from "./memo.js";
import { downloadPackage } from "../handoff.js";
import { loadPaper } from "../core/lazy.js";
import { todoOf, whoOf } from "./lanes.js";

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

/* What the rules read here say of the building, in one sentence, from answer 1's outright verdict. */
function verdictSentence(L) {
  const a = L.summary.answers.allowed, o = a.outright || {};
  const tested = (L.run.zoning || {}).basis === "tested";
  if (tested) return `This reads ${L.run.zoning.district}, a zoning the lot does not have: it holds only if Council rezones the lot, and whether the City would support that is not something this page can tell.`;
  switch (o.verdict) {
    case "yes": return "This is within the zoning limits read here, with no rezoning. A permit is still needed, and only the City approves one.";
    case "yes, with conditions": return "This is within the zoning limits read here if the conditions listed below are met. A permit is still needed, and only the City approves one.";
    case "no": return "As drawn, this is more than the zoning read here allows on the lot. The list below says which limit, and by how much.";
    case "not yet confirmed": return "The rules could not settle this yet: a figure is missing, or the call belongs to a person. The list below says which.";
    default: return `The zoning for this lot was not assessed${o.why ? `: ${o.why}` : ""}. The list below says who to ask.`;
  }
}

/* The sentences, as plain strings (the page and the downloaded summary both print them). */
export function plainSentences(run) {
  const L = run.ledger, site = L.inputs.site, opt = L.inputs.option;
  const m = run.massing || {}, env = m.envelope || {}, lot = m.lot || {};
  const homes = homesOf(opt);
  // the floor area as drawn and its FSR as the engine counts it, a building kept included (core/util.js floorOf)
  const F = floorOf(L, run.massing);
  const fsr = F.fsr != null ? Math.round(F.fsr * 100) / 100 : null;
  const out = [];
  out.push(`${String(site.address || site.id).split(",")[0]} is a lot of ${site.site_area_m2 ? `${fmtNum(site.site_area_m2)} m²` : "a size not recorded"}${site.frontage_m ? `, about ${fmtNum(site.frontage_m)} m wide and ${fmtNum(site.depth_m)} m deep` : ""}, zoned ${site.zoning_district || "a district not found"}.`);
  if (site.intent && INTENT_WORDS[site.intent]) out.push(`You said you want to ${INTENT_WORDS[site.intent]}.`);
  // a laneway house behind the house kept (ffm/laneway.py): the building tested is it, and its rooms are the owner's
  const lane = !!(opt.rear_building && opt.rear_building.kind === "laneway_house");
  const what = lane ? "a laneway house behind the house you keep" : homes ? `${homes} home${homes === 1 ? "" : "s"}` : "a building";
  out.push(`What was tested: ${what} on ${opt.storeys || "an unstated number of"} storey${opt.storeys === 1 ? "" : "s"}${opt.height_m ? `, ${fmtNum(opt.height_m)} m tall` : ""}${F.gfa ? `, with ${fmtNum(F.gfa)} m² of floor${fsr != null ? ` (${fsr.toFixed(2)} times the lot's area${F.kept ? `, counting the ${fmtNum(Math.round(F.kept))} m² of the building you keep` : ""})` : ""}` : ""}.`);
  const sp = opt.laneway_spaces;
  if (lane && sp && typeof sp === "object") out.push(`In it: ${laneRooms(sp)}.`);
  if (env.width_m && env.depth_m) out.push(`The yards the zoning asks for leave a building area of about ${fmtNum(env.width_m)} by ${fmtNum(env.depth_m)} m${lot.area_m2 && env.area_m2 ? `, ${Math.round(env.area_m2 / lot.area_m2 * 100)}% of the lot` : ""}.`);
  // the first plans place fewer homes than were asked for: said here, because the count above is the one tested
  const lay = run.layout;
  if (lay && lay.units_total && lay.units_placed < lay.units_total) out.push(`The first rough floor plans fit ${lay.units_placed} of the ${lay.units_total} homes in that building area. The count is what the zoning was tested on; fitting them is an architect's work.`);
  out.push(verdictSentence(L));
  // the building's cost, roughly (5 Dec 2026, Kai: "building cost only"): the pro-forma's cost view, said as a
  // placeholder, with nothing on rents or loans
  const pf = run.proforma;
  if (pf && pf.available && pf.view === "cost" && (pf.capital || {}).total != null) {
    const c = pf.capital, rate = ((pf.lines || []).find(l => l.key === "hard_rate") || {});
    out.push(`A rough building cost: about $${Math.round(c.total / 1000).toLocaleString("en-CA")},000 for ${fmtNum(pf.inputs.gfa_m2)} m² of floor, at ${rate.placeholder ? "a catalogue rate for small wood-frame buildings" : "the rate you entered"} with fees, permits and a contingency${c.land ? ", and the land" : ", not counting the land"}. It is a placeholder, not a quote: a builder or a quantity surveyor prices the real thing.`);
  }
  const open = L.summary.answers.unsure || [];
  out.push(open.length ? `${open.length} thing${open.length === 1 ? " is" : "s are"} still open. Each is listed below with who can settle it.` : "Nothing was left open by the rules read here.");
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

export function plainFrontHtml(run) {
  const L = run.ledger;
  const items = openItems(run);
  const list = items.length ? `<ol class="plain-open">${items.map(i => `<li>${pill(i.status)} <b>${h(i.title)}.</b> <span class="plain-who">Ask: ${h(i.who || "an architect")}.</span></li>`).join("")}</ol>` : "";
  return `<section class="card plain-front" id="plain-front" aria-labelledby="plain-front-h">
      <p class="eyebrow">In plain words</p>
      <h2 id="plain-front-h">What the rules read here say about your lot</h2>
      ${plainSentences(run).map(s => `<p class="plain-line">${h(s)}</p>`).join("")}
      ${list}
      <div class="form-actions plain-actions">
        <button type="button" class="btn btn-primary" id="plain-download">Download the summary</button>
        <button type="button" class="btn" id="plain-package">Get the file for an architect</button>
      </div>
      <p class="quiet plain-note">${h(NOT_AN_APPROVAL)} Rules as of ${h(dateWords(L.run.as_of))}; this memo is ${h(rev(run.run_id))}.</p>
    </section>`;
}

/* The summary an owner keeps (9 Dec 2026, Kai: "Export for homeowner should be simpler. A summary, a checklist of open
   items and who to consult"): the plain sentences, the open items as a checklist (a box to tick, what to do, who does
   it), and who to consult with the items each settles. One or two pages that print; the homeowner's Download PDF and
   Print give it (paper.js), and the HTML opens anywhere. The rules, the drawings and every number stay in the memo and
   in the file for an architect. */
export function plainDocument(run) {
  const L = run.ledger, site = L.inputs.site;
  const items = openItems(run), consult = consultList(items);
  const esc = h, cap = s => String(s).charAt(0).toUpperCase() + String(s).slice(1);
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>First Read summary: ${esc(String(site.address || site.id).split(",")[0])}</title>
<style>
  body { font: 15px/1.55 Georgia, "Times New Roman", serif; color: #1c2430; max-width: 720px; margin: 32px auto; padding: 0 20px; }
  h1 { font-size: 26px; line-height: 1.2; margin: 0 0 4px; } h2 { font: 600 14px/1.3 system-ui, sans-serif; letter-spacing: .04em; text-transform: uppercase; margin: 26px 0 8px; }
  .meta, .note { font: 13px/1.5 system-ui, sans-serif; color: #5b6470; } p { margin: 0 0 10px; }
  ol.check { list-style: none; padding: 0; counter-reset: c; } ol.check li { counter-increment: c; display: grid; grid-template-columns: 22px 1fr; gap: 0 8px; margin-bottom: 12px; break-inside: avoid; }
  .box { width: 13px; height: 13px; border: 1.5px solid #1c2430; border-radius: 2px; margin-top: 5px; }
  .n::before { content: counter(c) ". "; font: 600 13px/1 system-ui, sans-serif; }
  .st { font: 600 11px/1 system-ui, sans-serif; border: 1px solid #1c2430; border-radius: 3px; padding: 2px 5px; margin-left: 6px; white-space: nowrap; vertical-align: 1px; }
  .do { display: block; } .who { display: block; font: 13px/1.5 system-ui, sans-serif; color: #5b6470; }
  ul.consult { padding-left: 18px; } ul.consult li { margin-bottom: 6px; }
  @media print { body { margin: 0 auto; } a { color: inherit; } }
</style></head><body>
<p class="meta">First Read · the first read on what can be designed here</p>
<h1>${esc(String(site.address || site.id))}</h1>
<p class="meta">Rules as of ${esc(dateWords(L.run.as_of))} · ${esc(rev(run.run_id))}</p>
<h2>Summary</h2>
${plainSentences(run).map(s => `<p>${esc(s)}</p>`).join("\n")}
<h2>Checklist: what is still open</h2>
${items.length ? `<ol class="check">${items.map(i => `<li><span class="box" aria-hidden="true"></span><div><span class="n"></span><b>${esc(i.title)}</b><span class="st">${esc(i.word)}</span>
  <span class="do">${esc(i.todo || i.finding || "")}</span><span class="who">Who: ${esc(cap(i.person))}${i.contact ? ` · ask ${esc(i.contact)}` : ""}</span></div></li>`).join("\n")}</ol>` : "<p>Nothing was left open by the rules read here.</p>"}
${consult.length ? `<h2>Who to consult</h2><ul class="consult">${consult.map(c => `<li><b>${esc(cap(c.who))}</b>: ${c.ns.length === 1 ? "item" : "items"} ${c.ns.join(", ")}.</li>`).join("\n")}</ul>` : ""}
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
