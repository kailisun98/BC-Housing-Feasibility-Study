/* Who are you? (29 Nov 2026, the generalist plan's WP0.) First Read began as one case, a non-profit's manager and
   their architect; this is the question that opens it to five kinds of person. The answer is a role, kept per browser
   like the name. A role is a profile over the same engine: it picks the layout the page opens in (modes.js), how much
   of each part is shown, the words a status is said in, and who a run is handed to next. Nothing a role does changes
   a number: the same run opened under two roles carries the same stamp.

   Each role's `depth` says how much of each function its flow shows: "plain" (one sentence and a drawing), "summary"
   (the figures and a short list), "full" (the arithmetic and the clauses), "off" (computed, one click away, not shown
   first). `built` is false for a flow that is drawn in docs/generalist-plan.md and not built yet: the page says so and
   opens the nearest layout that works. */

import { $, h, setStatus } from "./core/util.js";
import { guide, state } from "./core/state.js";
import { setMode, syncPdfLabel, syncTitle } from "./modes.js";
import { chosenAddresses, openPlanner } from "./planner.js";
import { clearPreloadedSite } from "./files.js";
import { guideLookup } from "./guide.js";
import { roleArt } from "./role-art.js";

const ROLE_KEY = "ffm.role";

export const ROLES = {
  // the non-profit's development manager, the user First Read was first built for (1 Dec 2026, Kai: "add non profit
  // and developer as separate options"): the manager's flow with the funders sought, a budget, and a board PDF
  nonprofit: {
    label: "Non-profit", who: "a non-profit", mode: "manager", built: true, hands_to: "architect",
    // the prompt's own words (8 Dec 2026, Kai: "the text is too long in all the descriptions"): one line and the flow in a few words
    ask: "Is your site allowed and fundable, before money goes to design?", flow: ["Site", "Funders' tests", "Board PDF"],
    line: "Whether your site is allowed and fundable before money goes to design: the funders' tests, a first budget, and a PDF your board can read. This opens the BC Housing funding check, a tool of its own.",
    steps: ["Enter the address", "Read the site and choose the programs", "Shape the option, or let the rules suggest one", "Run the rules", "Add the land, equity and other sources", "Mark it issued, and print the board's PDF"],
    depth: { site: "summary", zoning: "summary", envelope: "summary", program: "full", massing: "summary", checks: "full", money: "full", area: "off", handoff: "issue" },
    // the specialist tool (1 Dec 2026, Kai: "keep the role, point it at the specialist", then "it should redirect them
    // [to] the BCHFT"): BCHFT, in bchft/, is the funding check as it was before First Read had roles, published beside
    // this tool and run apart from it. Choosing this role, or following a link that names it, leaves for BCHFT
    // (specialistUrl, leaveForSpecialist); First Read lays no page out for it
    specialist: { href: "bchft/", app: "bchft/app.html", label: "Open the BC Housing funding check",
      line: "A non-profit's funding memo is a tool of its own, simpler than this one: a site, an option, the funders' tests, the memo and the board's PDF." },
  },
  // `reading`: who a site is read for until the person says otherwise at 01 (applyReading); `money`: how answer 4 reads
  // the money (moneyViewFor, proforma.MONEY_VIEWS); `route`: the route's lines, in the role's own words (5 Dec 2026, the
  // role pass, Kai: "each role's own questions, words and money; no non-profit default")
  // the architect's layout with the money (8 Dec 2026, Kai: "match the developer view UX UI with the architect's view but
  // with the financials included. Remove the 'Does it fit the funders' areas as this does not apply"): the map and the
  // stepped sheet, a fourth step for the money (architect.js), the architect's parts with a Money part (memo.js). No
  // public funding is sought (`no_funders`), so no funder is asked, answered or printed (core/state.js `archMoney`)
  developer: {
    label: "Developer", who: "a developer", mode: "architect", built: true, hands_to: "architect", no_funders: true,
    ask: "What one lot, or several side by side, can hold, with a first budget.", flow: ["Lots", "Zoning", "Homes", "Money"],
    reading: { tenure: "other", proponent_type: "private", public_funding: false }, money: "tenure",
    line: "See what one lot, or a few side by side, can hold as zoned or rezoned, with your own mix of homes and a first budget. Then hand it to your architect.",
    steps: ["Enter the address, or several lots to assemble", "Keep the zoning, or propose another", "Set the storeys, the homes and their sizes", "Enter the land, the cost, and a sale price or the rents", "Run the rules", "Send it to your architect"],
    depth: { site: "full", zoning: "full", envelope: "full", program: "full", massing: "full", checks: "full", money: "full", area: "summary", handoff: "issue" },
  },
  architect: {
    label: "Architect", who: "an architect", mode: "architect", built: true, hands_to: "manager",
    ask: "The site plan, the zoning limits and blocks you can move, ready for Revit or CAD.", flow: ["Site", "Limits", "Blocks", "Export"],
    line: "The site plan and section, the zoning limits in one table, and blocks you can move floor by floor. Compare options, then take it into Revit or CAD.",
    steps: ["Start a site, or open a package issued to you", "Site plan, section and the district guidelines", "Load the program", "Place the blocks", "Compare options", "Export, or issue back"],
    depth: { site: "full", zoning: "full", envelope: "full", program: "full", massing: "full", checks: "full", money: "off", area: "summary", handoff: "export" },
    // the site questions 01 does not ask an architect (5 Dec 2026, Kai: "For the architect flow. remove the question of
    // community vision areas, ownership of land questions. and area plan questions"): the client's and the City's to
    // settle. The fields stay in the Site schedule; left blank, the memo carries them as open items, as Not sure does
    skips: ["in_former_community_vision_area", "owner_type", "area_plan"],
  },
  // the architect's layout in plain words (8 Dec 2026, Kai: "Make the homeowner flow match the UX UI of the redesigned
  // flows we made"): the map and the stepped sheet, a fourth step for a rough building cost (architect.js; core/state.js
  // `archHome`, `archMoney`), the architect's parts with the plain-words summary first and the homes board in place of
  // the block editor (memo.js). No public funding is sought, so no funder is asked, answered or printed
  homeowner: {
    label: "Homeowner", who: "a homeowner", mode: "architect", built: true, plain: true, hands_to: "architect", no_funders: true,
    ask: "What your own lot can hold, in plain words.", flow: ["Your lot", "What fits", "Cost", "Who to ask"],
    reading: { tenure: "other", proponent_type: "private", public_funding: false }, money: "cost",
    line: "What your own lot can hold, in plain words, a rough building cost, and who to ask about the rest.",
    steps: ["Enter your address, or press your lot on the map", "See what your zoning allows, and say what you want to do", "Set the storeys and the homes, or pick a form", "Add a builder's rate, if you have one", "Run the rules", "Download the summary, and ask an architect"],
    depth: { site: "plain", zoning: "plain", envelope: "plain", program: "plain", massing: "plain", checks: "plain", money: "plain", area: "plain", handoff: "download" },
    note: "Read for homes you'd own, with no public funding. It tests the multiplex your zoning allows, or a laneway house behind your house where your zoning's rules hold one, and gives a rough building cost, not a quote; converting the house you have isn't covered yet, and the memo tells you who to ask.",
  },
  planner: {
    label: "City planner", who: "a city planner", mode: "reader", built: true, hands_to: null, planner: true,
    ask: "Choose lots on a map, test a rezoning, and see the change in homes and people.", flow: ["Map", "Lots", "Rezoning", "Change"],
    line: "A map of lots and the buildings on them, in plan or 3D. Choose lots, test a rezoning, and see what it would mean for homes and people.",
    steps: ["Open on the map: lots and buildings, in plan or 3D", "Choose lots by pressing them or finding their address", "Test a rezoning on the lots chosen", "Read the change in homes, people and density"],
    depth: { site: "summary", zoning: "full", envelope: "full", program: "summary", massing: "summary", checks: "summary", money: "off", area: "full", handoff: "report" },
    note: "The map reads the lots within 200 m of its centre at a time. It shows what the written rules allow, not a forecast; the people counts use a rough figure per home, and the buildings are simple blocks. Scenarios you keep stay in this browser and can be written out as one comparison; a link opens one in another browser, read again under that day's rules, and the view prints on one page. Transit-oriented tiers are read from the SkyTrain stations only; bus exchanges are not.",
  },
  // the architect's layout, read for a housing co-operative (8 Dec 2026, Kai: "match the cohousing view UX UI with the
  // architect's view. Change the funding fit search in this instance to focus on cooperatives like
  // https://www.bch-mc.ca/ Remove everything that does not apply. Change the plans by program to make it simpler"): the
  // map and the stepped sheet with a fourth step for the co-op's funding and cost (coop-sheet.js, core/state.js
  // `archCoop`), the architect's parts with a Co-op funding part (memo.js), and the plans as homes to move about
  // (homes-board.js) in place of the architect's block editor. Only the programs that fund a co-op are read (ffm/coop.py)
  cohousing: {
    label: "Cohousing planner", who: "a cohousing planner", mode: "architect", built: true, hands_to: "architect", cohousing: true, coop: true,
    ask: "Your households, the spaces you'll share, and the co-op funding that fits.", flow: ["Lots", "Households", "Co-op funding", "Homes"],
    reading: { tenure: "other", proponent_type: "housing_cooperative", public_funding: true }, money: "household",
    line: "One lot or several: your households, the spaces you'll share, which co-op funding fits (Build Canada Homes first), what each household would carry, and the homes to move about floor by floor.",
    steps: ["Pick the lots", "Keep the zoning, or propose another", "Households and shared spaces", "Co-op funding and cost", "Run the rules", "Move the homes about, then issue to the architect"],
    depth: { site: "summary", zoning: "summary", envelope: "summary", program: "full", massing: "summary", checks: "summary", money: "summary", area: "off", handoff: "issue" },
    note: "Read as a housing co-operative: only the programs that fund a co-op's homes are read, Build Canada Homes against the priorities it publishes, not its assessment or its amounts. Shared spaces start at rough sizes, and each household's cost is the building alone at a catalogue price, not a quote.",
  },
  // the operator who will run the building (1 Dec 2026, Kai: a role of its own once the bar's layout switch went; until
  // then an operator reached the desk only by switching the page to Operator). A memo sent "for the operator" opens here
  // too (send.js); without one, the page offers the memos to open
  operator: {
    label: "Operator", who: "an operator", mode: "operator", built: true, hands_to: "manager",
    ask: "The operating figures to enter and sign, and what to check on the plans.", flow: ["Memo", "Figures", "Plans", "Sign"],
    line: "The operating figures to enter and sign, and what an operator checks on the plans",
    steps: ["Open the memo you were sent, or a saved one", "Enter the rents, the running costs, the staffing and the subsidy", "Check the plans: lifts, the staffed desk, laundry, garbage, the accessible homes", "Sign the figures as yours", "Run again, then send it back to the development manager"],
    depth: { site: "summary", zoning: "off", envelope: "off", program: "summary", massing: "summary", checks: "summary", money: "full", area: "off", handoff: "issue" },
  },
};

/* A role with `plain` reads the six statuses in plain words (core/util.js PLAIN_STATUS_WORD, through `pill`): none
   says "approved", because nothing here is an approval. */

/* Where a role that is a tool of its own is opened: BCHFT's page, as its development manager, with what the link asked
   for (a run, a comparison, the walkthrough) carried over; the committed runs have the same names in both tools. */
const CARRIED = ["run", "compare", "tour", "demo", "tab", "site", "option"];
export function specialistUrl(id, search = "") {
  const r = ROLES[id];
  if (!r || !r.specialist) return null;
  const from = new URLSearchParams(search), to = new URLSearchParams();
  to.set("mode", from.get("mode") || r.mode);
  for (const k of CARRIED) if (from.has(k)) to.set(k, from.get(k));
  return `${r.specialist.app}?${to.toString().replace(/%2F/g, "/")}`;
}

function leaveForSpecialist(id, replace) {
  const url = specialistUrl(id, location.search);
  if (!url) return false;
  // a kept role must never send the next visit away again: the choice is not remembered
  try { if (localStorage.getItem(ROLE_KEY) === id) localStorage.removeItem(ROLE_KEY); } catch (e) { /* storage off */ }
  if (replace) location.replace(url); else location.assign(url);
  return true;
}

// a link that names such a role (the site's door, a situation page) leaves before the page is laid out
try { const q = new URLSearchParams(location.search).get("role"); if (q && ROLES[q] && ROLES[q].specialist) leaveForSpecialist(q, true); } catch (e) { /* no link to read */ }

export const currentRole = () => (state.role && ROLES[state.role] ? state.role : null);
export const roleProfile = () => ROLES[currentRole()] || null;

/* Whether this role is spared a question the route would ask (a role's `skips`). */
export const roleSkips = key => { const r = roleProfile(); return !!(r && r.skips && r.skips.includes(key)); };

export function initialRole() {
  try {
    const q = new URLSearchParams(location.search).get("role");
    if (q && ROLES[q] && !ROLES[q].specialist) return q;
    const kept = localStorage.getItem(ROLE_KEY);
    // a role kept before it became a tool of its own (the non-profit's) is asked again, not followed out of the page
    if (kept && ROLES[kept] && !ROLES[kept].specialist) return kept;
  } catch (e) { /* storage off: asked each visit */ }
  return null;
}

const sentMemo = () => { try { return /^#send=/.test(location.hash); } catch (e) { return false; } };

/* A link that opens a run, a tour or a layout knows what it wants on screen: a kept role does not lay the page out over it. */
export function linkDecides() {
  try {
    const q = new URLSearchParams(location.search);
    // a memo someone sent (#send=…) is laid out for the person it was sent to (send.js)
    return /^#send=/.test(location.hash) || ["run", "tour", "demo", "mode", "site", "option", "tab"].some(k => q.has(k));
  } catch (e) { return false; }
}

/* The reading a role gives a site that has none yet (`site.reading_as`, read by suggest.reading_as): a homeowner's or a
   cohousing group's lot is read for homes that are owned, by a private owner, with no public funding sought. A site
   that already says is left as it is. Called when the role is taken and when a site is set (guide.js). */
export function applyReading(site) {
  const r = roleProfile();
  if (!site || !r || !r.reading || (site.reading_as && site.reading_as.tenure)) return false;
  site.reading_as = { ...r.reading };
  return true;
}

/* How answer 4 reads the money for the role taken (proforma.MONEY_VIEWS), from the option about to run: a homeowner the
   building's cost, a cohousing group the cost per household, a developer by the tenure (a market rental, or homes
   sold) unless public funding is sought, when the funders' money is read as before. Null: the money as it always was.
   Pure. */
export function moneyViewFor(r, o) {
  if (!r || !r.money || !o) return null;
  if (r.money !== "tenure") return r.money;
  if (o.public_funding !== false) return null;
  return o.tenure === "secured_market_rental" ? "rental" : o.tenure === "other" ? "sale" : null;
}

function syncRoleButton() {
  const b = $("#role-btn");
  if (!b) return;
  const r = roleProfile();
  // the article is the role's own (5 Dec 2026, the architect's walk-through: the stylesheet's "I am a " read "I am a
  // Architect"); `who` begins with it
  b.innerHTML = r ? `<span class="role-pre">I am ${h(String(r.who).split(" ")[0])}</span> ${h(r.label)}` : "Who are you?";
  b.classList.toggle("unset", !r);
  b.title = r ? `You are reading as ${r.who}. Change it here.` : "Say who you are: the page lays itself out for you.";
}

/* Takes the role: the layout it opens in, the words, and what the page offers first. `layout: false` keeps the layout
   on screen (a link asked for one). */
/* The lots a planner chose on the map become the site a working role starts from (1 Dec 2026): the first is looked up
   and shown for the person to check, the others wait their turn in the adjoining lot's field (guide.js). Only where no
   site is chosen yet; a site already on the page is never replaced by a change of role. */
function offerLots(lots, who) {
  const chosen = !!(state.site && (state.siteId || state.site.zoning_district || state.site.address));
  if (!lots.length || chosen || state.run) return false;
  guide.address = lots[0];
  guide.fromPlanner = lots.slice(1);
  guideLookup().then(() => {
    if (guide.lookup) setStatus(`Laid out for ${who}. ${lots[0]}, the ${lots.length > 1 ? "first lot" : "lot"} you chose on the map, is looked up: check its parcel and use it`
      + (lots.length > 1 ? `; the other ${lots.length === 2 ? "lot can then be added as an adjoining lot" : `${lots.length - 1} lots can then be added as adjoining lots`}.` : "."), "ok");
  });
  return true;
}

/* `chosen`: the person took the role in the question (not a kept role or a link's): the link's own `role=` follows it, so
   a reload does not turn them back into the role the link named, and the planner's map takes the pane from an open memo. */
export function setRole(id, { remember = true, announce = true, layout = true, chosen = false } = {}) {
  if (!ROLES[id]) return;
  if (leaveForSpecialist(id, false)) return;
  const r = ROLES[id];
  // leaving the planner's map for a role that works on a site: the lots chosen there, and the demo case that stood
  // under the map, which is nobody's choice of site
  const works = r.mode === "manager" || r.mode === "architect";
  const lots = works && state.role === "planner" && id !== "planner" ? chosenAddresses() : [];
  const fresh = works && state.sitePreloaded && !state.run && !state.siteDirty && !state.optionDirty;
  if (fresh) { state.sitePreloaded = false; state.siteId = null; state.site = null; state.option = null; state.optionId = null; }
  state.role = id;
  document.documentElement.dataset.role = id;
  document.documentElement.dataset.plain = r.plain ? "1" : "";
  if (remember) { try { localStorage.setItem(ROLE_KEY, id); } catch (e) { /* the choice lasts this visit */ } }
  if (chosen) {
    try {
      const q = new URLSearchParams(location.search);
      if (q.has("role") && q.get("role") !== id) { q.set("role", id); history.replaceState(history.state, "", `${location.pathname}?${q}${location.hash}`); }
    } catch (e) { /* a page without history */ }
  }
  syncRoleButton();
  // a role that seeks no public funding starts from what the district allows outright, with no program in view; the
  // site, once there is one, is read for an owner, not for a non-profit, until the person says otherwise at 01
  if (r.no_funders) {
    guide.candidate = "outright";
    guide.programs = [];
    applyReading(state.site);
  } else if (r.reading) {
    // a developer starts as a market project: no program in view until they say they will seek public funding at 02
    if (r.reading.public_funding === false) guide.programs = [];
    applyReading(state.site);
  }
  if (layout) setMode(r.mode, true, false);
  else syncTitle();
  syncPdfLabel();     // what Download PDF gives follows the role too (a homeowner's summary)
  if (r.planner) openPlanner({ leaveMemo: chosen });      // the planner's view takes the memo pane (planner.js)
  if (fresh) clearPreloadedSite().then(() => offerLots(lots, r.who)).catch(() => { /* the stage says what it could not load */ });
  else offerLots(lots, r.who);
  if (announce && works && !state.site && !lots.length) {
    setStatus(`Laid out for ${r.who}. Start with the site: an address, or a lot on the map.`, "info");
  } else if (announce) {
    setStatus(r.built
      ? `Laid out for ${r.who}: ${r.line}`
      : `The ${r.label.toLowerCase()}'s flow is drawn, not built yet. ${r.note} The page is laid out as the nearest flow that works.`, r.built ? "info" : "busy");
  }
}

/* Said once the page has finished opening (main.js, after the link is followed), so the loading lines do not write
   over it: a role whose flow is drawn and not built says so, with what does work. */
export function announceUnbuilt() {
  const r = roleProfile();
  openPlanner();
  if (r && !r.built) setStatus(`The ${r.label.toLowerCase()}'s flow is drawn, not built yet. ${r.note} The page is laid out as the nearest flow that works.`, "busy");
}

/* The question as a list and a panel (7 Dec 2026, Kai chose it over a grid of cards): the roles down the left, each with
   its small drawing (role-art.js); the panel beside them shows the role in hand: the drawing larger, one line, the flow
   in a few words, and the one button. 8 Dec 2026 (Kai: "the text is too long in all the descriptions", "best UX UI
   design practices in this initial flow"): each role says one line (`ask`) and its flow in three or four words
   (`flow`); what a flow does not cover yet is one fold away, closed. The first visit can be skipped and says so, and
   says where to change the answer later. The panel follows the pointer down the list until a role is pressed, then
   holds it, so a hand moving across the list to the button does not change the answer on the way. */
function rowHtml(id, r, on) {
  return `<li><button type="button" class="role-row${on ? " on" : ""}" data-role="${h(id)}" aria-pressed="${on ? "true" : "false"}">
    ${roleArt(id, true)}<span class="role-name">${h(r.label)}</span>
  </button></li>`;
}

function detailHtml(id) {
  const r = ROLES[id];
  if (!r) return `<div class="role-none"><p>Choose who you are. It decides what the page shows first.</p>
    <p class="quiet">The rules and the arithmetic are the same for everyone.</p></div>`;
  const tag = r.specialist ? "A separate tool" : r.built ? "" : "Drawn, not built yet";
  const more = r.specialist ? `${r.specialist.line} What you have entered here stays in this page.` : r.note;
  return `<div class="role-paper">${roleArt(id)}</div>
    <h3>${h(r.label)}${tag ? ` <span class="role-built ${r.built ? "is-built" : "is-drawn"}">${h(tag)}</span>` : ""}</h3>
    <p class="role-line">${h(r.ask || r.line)}</p>
    <ol class="role-flow" aria-label="The flow">${(r.flow || []).map(s => `<li>${h(s)}</li>`).join("")}</ol>
    ${more ? `<details class="role-more"><summary>${r.specialist ? "About the separate tool" : "What it doesn't cover yet"}</summary><p>${h(more)}</p></details>` : ""}
    <div class="form-actions role-foot"><button type="button" class="btn btn-primary" id="role-go" data-role="${h(id)}">${r.specialist ? h(r.specialist.label) : r.built ? `Continue as ${h(r.who)}` : "Open the nearest flow that works"}</button>
      <span class="quiet">You can change this from the top bar.</span></div>`;
}

let pick = null;            // the role in hand while the question is open
let held = false;           // a role has been pressed: the panel no longer follows the pointer
let aim = 0;                // the pointer's short wait before the panel follows it
let keepLayout = false;     // the link that opened the page named a layout: the first answer keeps it (initRoles)

/* The role in hand changes: the rows are marked in place (redrawing them would drop the pointer's hover and the
   keyboard's focus), and the panel is drawn again. */
function show(dlg, id) {
  if (id === pick) return;
  pick = id;
  for (const b of dlg.querySelectorAll(".role-row")) {
    const on = b.dataset.role === id; b.classList.toggle("on", on); b.setAttribute("aria-pressed", on ? "true" : "false");
    if (on && b.scrollIntoView) b.scrollIntoView({ block: "nearest", inline: "nearest" });      // a phone's list runs sideways
  }
  const panel = $("#role-detail", dlg);
  panel.innerHTML = detailHtml(id);
  panel.scrollTop = 0;
  panel.classList.remove("turn"); void panel.offsetWidth; panel.classList.add("turn");
}

export function openRoleDialog() {
  const dlg = $("#role-dialog");
  if (!dlg) return;
  pick = currentRole();
  held = !!pick;
  $("#role-cards", dlg).innerHTML = Object.entries(ROLES).map(([id, r]) => rowHtml(id, r, id === pick)).join("");
  $("#role-detail", dlg).innerHTML = detailHtml(pick);
  // a first visit may skip the question, and the button says so; once a role is kept it only closes
  const close = $("#role-close", dlg);
  if (close) { close.textContent = pick ? "Close" : "Skip for now"; close.setAttribute("aria-label", pick ? "Close without changing who you are" : "Skip for now: the page opens without a role, and the top bar asks again"); }
  if (!dlg.dataset.wired) {
    dlg.dataset.wired = "1";
    const take = id => { dlg.close(); const layout = !keepLayout; keepLayout = false; setRole(id, { layout, chosen: true }); };
    dlg.addEventListener("click", e => {
      const row = e.target.closest(".role-row");
      if (row) { held = true; clearTimeout(aim); show(dlg, row.dataset.role); const go = $("#role-go", dlg); if (go) go.focus(); return; }
      const go = e.target.closest("#role-go");
      if (go) { take(go.dataset.role); return; }
      if (e.target.closest("#role-close")) dlg.close();
    });
    // pressing a role twice takes it: the list and the button are one gesture for someone who knows their answer
    dlg.addEventListener("dblclick", e => { const row = e.target.closest(".role-row"); if (row) take(row.dataset.role); });
    // the panel follows a mouse down the list (a finger presses instead) after a short wait, until a role is pressed
    dlg.addEventListener("pointerover", e => {
      const row = e.pointerType === "mouse" && !held && e.target.closest(".role-row");
      clearTimeout(aim);
      if (row) aim = setTimeout(() => show(dlg, row.dataset.role), 70);
    });
    // the keyboard's focus is an answer in hand, like a press
    dlg.addEventListener("focusin", e => { const row = e.target.closest(".role-row"); if (row) { held = true; show(dlg, row.dataset.role); } });
    dlg.addEventListener("keydown", e => {
      const row = e.target.closest && e.target.closest(".role-row");
      if (!row) return;
      const rows = [...dlg.querySelectorAll(".role-row")], i = rows.indexOf(row);
      const to = e.key === "ArrowDown" || e.key === "ArrowRight" ? rows[i + 1] : e.key === "ArrowUp" || e.key === "ArrowLeft" ? rows[i - 1] : e.key === "Home" ? rows[0] : e.key === "End" ? rows[rows.length - 1] : null;
      if (to) { e.preventDefault(); to.focus(); }
    });
    dlg.addEventListener("close", () => clearTimeout(aim));
  }
  if (typeof dlg.showModal === "function") { if (!dlg.open) dlg.showModal(); } else dlg.setAttribute("open", "");
  // the keyboard starts on the role already taken; on a first visit on the question itself, so Enter skips nothing
  const on = dlg.querySelector(".role-row.on"), head = $("#role-h", dlg);
  if (on) on.focus({ preventScroll: true });
  else if (head) { head.tabIndex = -1; head.focus({ preventScroll: true }); }
}

const ASKED_KEY = "ffm.role.asked";       // sessionStorage: this tab has been asked who is reading

/* Wires the bar's button and takes the kept role. The question opens by itself each time the tool is opened, once a
   tab; a link's layout is kept, and the role is read from it where none was chosen. */
export function initRoles() {
  const b = $("#role-btn");
  if (b) b.addEventListener("click", openRoleDialog);
  const kept = initialRole();
  // a link that names the role (the site's five doors) lays the page out for it, unless it also names a layout
  let named = false, layoutNamed = false;
  try { const q = new URLSearchParams(location.search); named = !!ROLES[q.get("role")]; layoutNamed = q.has("mode"); } catch (e) { /* no link to read */ }
  const steered = linkDecides() && !(named && !layoutNamed);
  // a flow that is drawn and not built says so whenever it is taken, a kept role or a door on the site included
  if (kept) setRole(kept, { remember: named, announce: !ROLES[kept].built, layout: !steered });
  // every first visit is asked, whatever the link (7 Dec 2026, Kai: "after users open the tool from the website for the
  // first time, there should be an automatic prompt asking for roles"; before, a link to a memo or the walkthrough
  // opened with no role and never asked). The link's memo opens underneath, and a layout it named is kept. A memo a
  // person sent is the exception: it is laid out for whoever it was sent to (send.js), who is asked only if it says not.
  // Since 9 Dec 2026 a kept role is asked too (Kai: "when opening the tool, it should ask what you are"). The page is
  // laid out for it first and the question opens on it, so Continue, Close or Esc keeps it. A kept role is asked once
  // a tab, so a reload or a link inside the tool does not ask again. A link that names the role (one of the site's
  // doors) has just been answered and is not asked; with no role kept, every opening still asks, as before.
  let asked = false;
  try { asked = sessionStorage.getItem(ASKED_KEY) === "1"; } catch (e) { /* storage off: asked each opening */ }
  if (!sentMemo() && !named && !(kept && asked)) {
    try { sessionStorage.setItem(ASKED_KEY, "1"); } catch (e) { /* storage off */ }
    keepLayout = layoutNamed;
    openRoleDialog();
  }
  syncRoleButton();
}
