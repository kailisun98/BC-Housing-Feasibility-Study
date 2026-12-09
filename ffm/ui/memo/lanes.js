/* Who resolves what, drawn (20 Nov 2026): the open items as lanes, one per person who acts, read from the start of
   each item's action ("Architect: …", "Manager and architect: …"), each item a node with its reference and a few
   words, left to right in the order the work runs: the site's facts first, then the design, then the funders. The
   table of open items stays under it with the whole sentence. HTML, so it reflows on a phone (the lanes then stack,
   each node naming its stage). Pure: no DOM; the paper memo prints the same markup. */

import { cap, h } from "../core/util.js";

/* The person an action names, the longest name first so "Manager and owner" is not read as "Manager"; an action
   with no name is the manager's, who carries the memo. */
// "Group" (8 Dec 2026): a cohousing group's items, engine.for_the_group; "Group and architect" sits in the group's lane
export const WHO = /^(Manager and owner|Manager and architect|Manager or architect|Manager|Group and architect|Group or architect|Group|Architect|Operator|Owner|Planner|City|Funder|Developer|Both)\b(?: \([^)]*\))?:?\s*/i;
/* A homeowner has no development manager (9 Dec 2026, Kai: "as a homeowner without a development manager, put open tasks
   for development manager under architect"): for a role in NO_MANAGER, what the engine gives the manager is the
   architect's they hire, "Manager and owner" is the architect's with the owner, and "the manager" in the words is the
   architect. The role is the page's (roles.js sets it on <html>), or the one passed. */
const NO_MANAGER = new Set(["homeowner"]);
const roleNow = () => (typeof document !== "undefined" && document.documentElement && document.documentElement.dataset.role) || "";
const MANAGER_WORDS = /\b([Tt])he (?:development manager|manager)\b/g;
export const whoOf = (u, role = roleNow()) => {
  const m = WHO.exec((u && u.action) || "");
  const who = m ? cap(m[1].toLowerCase()) : "Manager";
  if (!NO_MANAGER.has(role)) return who;
  return /^(manager( (and|or) architect)?|both)$/i.test(who) ? "Architect" : who.replace(/^Manager\b/i, "Architect");
};
export const todoOf = (u, role = roleNow()) => {
  const t = cap(((u && u.action) || "").replace(WHO, "")) || "";
  return NO_MANAGER.has(role) ? t.replace(MANAGER_WORDS, (x, T) => `${T}he architect`) : t;
};
/* The action as a person reads it: the engine's own, unless the role re-addresses it (a homeowner's). */
export const actionOf = (u, role = roleNow()) => (NO_MANAGER.has(role) && (u && u.action) ? `${whoOf(u, role)}: ${todoOf(u, role)}` : (u && u.action) || "");

/* The lanes, in the order a reader meets the people: the one who carries the memo, the one who draws, then the
   others. A joint action sits in the first person's lane and names the second. */
const LANES = [["Manager", "Development manager"], ["Group", "The group"], ["Architect", "Architect"], ["Operator", "The operator"], ["Owner", "Owner"], ["City", "The City"], ["Funder", "The funder"], ["Developer", "Developer"]];
const laneOf = who => {
  const w = String(who).toLowerCase();
  if (w.startsWith("manager")) return "Manager";
  if (w === "planner" || w === "city") return "City";
  if (w === "both") return "Manager";
  return cap(w.split(" ")[0]);
};
/* Each person in their own colour (8 Dec 2026, Kai: "for action items, colour code who"): the lane's key, which
   app.css's --who-* tokens colour (hues kept off the six statuses' green, amber, red, orange, blue and grey), and a chip
   for the table's Who cell, the name always beside its colour. */
export const whoKey = who => String(laneOf(who)).toLowerCase().replace(/[^a-z]/g, "");
export const whoChip = who => `<span class="who-chip" data-who="${h(whoKey(who))}"><i aria-hidden="true"></i>${h(who)}</span>`;
const withOf = who => { const m = /^(?:manager|group) (and|or) (\w+)/i.exec(who); return m ? `${m[1] === "or" ? "or" : "with"} the ${m[2].toLowerCase()}` : (/^both$/i.test(who) ? "with the architect" : ""); };

/* The stage an item belongs to: a fact about the site (what the rules could not read: yards, heritage, what stays,
   a schedule), the design (the rules the building answers, the drawings), or the funders (layer E and the money). */
export const STAGES = [["site", "Site facts"], ["design", "Design"], ["funders", "Funders"]];
export function stageOf(u, refOf = () => "") {
  const id = String(u.rule_id || "");
  if (id.startsWith("coverage.")) return "site";
  const layer = (refOf(id) || "").charAt(0);
  if (layer === "E" || layer === "F" || /^(bch|bc\.bcbuilds|cmhc)\./.test(id)) return "funders";
  return "design";
}

/* A title in a few words: up to its first colon or dash, without a closing bracket ("CD-1 (819) maximum floor space ratio
   (1015 E Hastings St)" keeps its CD-1 number), at most seven words. */
export function fewWords(title) {
  const t = String(title || "").split(/:|\s[–—]\s/)[0].replace(/\s*\([^()]*\)\s*$/, "").trim();
  const w = t.split(/\s+/);
  return w.length > 7 ? `${w.slice(0, 6).join(" ")}…` : t;
}

/* The open items by who must be hired (5 Dec 2026, the wish list's piece 6): the engine's groups (summary.answers.by_hire:
   each trade in the order it first comes, then what City staff, a funder or the project settles), with the drawings'
   own items (`extra`, the architect's) in the architect's group. A ledger from before the groups has none: []. Pure. */
const ARCHITECT = "an architect";
export function hireGroups(L, extra = []) {
  const by = (((L || {}).summary || {}).answers || {}).by_hire;
  if (!Array.isArray(by)) return [];
  const groups = by.map(g => ({ ...g, items: [...(g.items || [])] }));
  for (const u of extra || []) {
    const arch = whoOf(u) === "Architect";
    let g = groups.find(x => arch ? (x.kind === "hire" && x.who === ARCHITECT) : x.kind === "own");
    if (!g) {
      g = arch ? { kind: "hire", who: ARCHITECT, items: [] } : { kind: "own", who: "No one to hire: yours to settle", items: [] };
      if (arch) groups.splice(groups.filter(x => x.kind === "hire").length, 0, g); else groups.push(g);
    }
    g.items.push({ rule_id: u.rule_id, title: u.title });
  }
  return groups.filter(g => g.items.length);
}

/* A line ended as a sentence: a full stop, unless it already ends in one or a closing quote (engine.sentence's twin). */
export const sentence = line => { const s = String(line || "").trimEnd(); return /[.”?!]$/.test(s) ? s : `${s}.`; };

/* The groups as a list under answer 3: the trade, how many, the items by reference and a few words. An architect
   reading sees the architect's group as theirs. `enquiry`: how many items City staff answer, for the sheet's button. */
export function hireHtml(groups, refOf = () => "", { role = "", enquiry = 0 } = {}) {
  if (!groups || !groups.length) return "";
  const who = g => g.kind === "hire" && g.who === ARCHITECT && role === "architect" ? "You, the architect" : cap(g.who);
  return `<div class="hire" role="group" aria-labelledby="hire-h">
    <h3 class="hire-h" id="hire-h">By who must be hired</h3>
    <dl class="hire-list">${groups.map(g => `<div class="hire-g" data-kind="${h(g.kind)}"><dt>${h(who(g))} <span class="cont">· ${g.items.length}</span></dt>
      <dd>${g.items.map(i => `<span class="hire-i" title="${h(i.title)}">${refOf(i.rule_id) ? `<b class="ref">${h(refOf(i.rule_id))}</b> ` : ""}${h(fewWords(i.title))}</span>`).join("")}</dd></div>`).join("")}
    </dl>
    ${enquiry ? `<p class="hire-enq"><button type="button" class="btn btn-small" data-enquiry>Enquiry sheet for the City</button> <span class="cont">${enquiry === 1 ? "One item asks" : `${enquiry} items ask`} City staff: the sheet lists ${enquiry === 1 ? "it" : "them"} with what the memo reads meanwhile, and room for staff's answers.</span></p>` : ""}
  </div>`;
}

/* The diagram. items: the open items ({rule_id, title, status, action}); refOf: a rule's A1 reference. */
export function lanesHtml(items, refOf = () => "") {
  if (!items || !items.length) return "";
  const rows = new Map();
  for (const u of items) {
    const who = whoOf(u), lane = laneOf(who);
    if (!rows.has(lane)) rows.set(lane, { site: [], design: [], funders: [] });
    rows.get(lane)[stageOf(u, refOf)].push({ u, also: withOf(who) });
  }
  const order = [...LANES.map(([k]) => k).filter(k => rows.has(k)), ...[...rows.keys()].filter(k => !LANES.some(([x]) => x === k))];
  const name = k => (LANES.find(([x]) => x === k) || [k, k])[1];
  const used = STAGES.filter(([s]) => order.some(k => rows.get(k)[s].length));
  const node = ({ u, also }, stage) => {
    const ref = refOf(u.rule_id);
    return `<li class="lane-node" title="${h(u.title)}"><span class="node-stage">${h((STAGES.find(([s]) => s === stage) || [])[1] || "")}</span>${ref ? `<b class="ref">${h(ref)}</b>` : ""}<span class="node-words">${h(fewWords(u.title))}</span>${also ? `<span class="node-also">${h(also)}</span>` : ""}</li>`;
  };
  return `<div class="lanes" role="group" aria-label="Who resolves what: the open items by person, in the order the work runs" style="--stages:${used.length}">
    <div class="lanes-head" aria-hidden="true"><span></span>${used.map(([, w], i) => `<span class="lanes-stage">${i + 1} · ${h(w)}</span>`).join("")}</div>
    ${order.map(k => `<div class="lane" data-who="${h(whoKey(k))}">
      <span class="lane-who"><i aria-hidden="true"></i>${h(name(k))}</span>
      ${used.map(([s]) => `<ul class="lane-cell" data-stage="${s}">${rows.get(k)[s].map(x => node(x, s)).join("")}</ul>`).join("")}
    </div>`).join("")}
  </div>`;
}
