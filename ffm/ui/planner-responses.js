/* The planner's responses to a scheme (9 Dec 2026, the planner's second walk, features 1 and 5): an outcome and a note per
   item, kept in this browser for the scheme and carried in its link and its printed page; the scheme itself kept across a
   reload; each scheme read kept by its site, so a resubmission is set beside the draft before it; and a draft
   pre-application letter built from the items and the responses. Nothing here is sent anywhere: the letter is text for
   the planner to copy, edit and send from their own mail. */
import { h, fmtNum } from "./core/util.js";

export const OUTCOMES = [
  ["", "Open"],
  ["resolved", "Resolved"],
  ["accepted", "No concerns at this stage"],
  ["variance", "A relaxation may be supportable"],
  ["revise", "Applicant to revise"],
  ["not_supportable", "Not supportable"],
];
export const outcomeWord = k => (OUTCOMES.find(o => o[0] === k) || ["", "Open"])[1];

const RESP_KEY = "ffm.planner.responses";
const OLD_KEY = "ffm.planner.resolved";      // the ticks before 9 Dec 2026: a tick reads as "Resolved"
const SCHEME_KEY = "ffm.planner.scheme";
const HISTORY_KEY = "ffm.planner.schemes";
const HISTORY_MAX = 40;

const read = (k, dflt) => { try { return JSON.parse(localStorage.getItem(k) || "null") ?? dflt; } catch (e) { return dflt; } };
const write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } };

/* A comment's length (9 Dec 2026, Kai: "allow the planner to add comments"; it was a 280-character note). */
export const NOTE_MAX = 1000;
/* The planner's own comments, beside the items the reading raised: kept as responses whose id starts "own:". */
export const OWN = "own:";
export const isOwn = id => String(id || "").startsWith(OWN);
export const ownComments = S => Object.entries(responsesOf(S)).filter(([id, r]) => isOwn(id) && r && String(r.note || "").trim())
  .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
  .map(([id]) => ({ id, own: true, status: "info", title: "Your comment", words: "", who: "" }));

export const schemeKey = S => `${S.from.by || ""}|${S.from.on || ""}|${S.label}`;

/* {itemId: {outcome, note, at}} for a scheme; an old tick comes back as "Resolved". */
export function responsesOf(S) {
  const key = schemeKey(S), all = read(RESP_KEY, {}) || {};
  const out = { ...(all[key] || {}) };
  for (const id of ((read(OLD_KEY, {}) || {})[key] || [])) if (!out[id]) out[id] = { outcome: "resolved", note: "", at: null };
  return out;
}
export function setResponse(S, id, patch) {
  const key = schemeKey(S), all = read(RESP_KEY, {}) || {};
  const mine = { ...responsesOf(S) };
  const was = mine[id] || { outcome: "", note: "" };
  const now = { ...was, ...patch, at: new Date().toISOString().slice(0, 10) };
  if (!now.outcome && !String(now.note || "").trim()) delete mine[id]; else mine[id] = now;
  all[key] = mine;
  write(RESP_KEY, all);
  // the old ticks are folded in once a response is written
  const old = read(OLD_KEY, {}) || {};
  if (old[key]) { delete old[key]; write(OLD_KEY, old); }
  return mine;
}
export const answered = r => !!(r && r.outcome);

/* The responses kept on this machine's server for a scheme sent here (server.save_response): another planner at this
   machine reads them too. Those the server holds that are as new as this browser's, or that this browser lacks, are
   taken; returns how many. The browser stays the record on the web build, where nothing is sent. */
export function takeServerResponses(S, items) {
  if (!S || !items || typeof items !== "object") return 0;
  const have = responsesOf(S);
  let n = 0;
  for (const [id, r] of Object.entries(items)) {
    if (!r || !OUTCOMES.some(o => o[0] === (r.outcome || ""))) continue;
    const mine = have[id];
    if (mine && mine.at && String(r.at || "").slice(0, 10) < mine.at) continue;
    if (mine && (mine.outcome || "") === (r.outcome || "") && (mine.note || "") === (r.note || "")) continue;
    setResponse(S, id, { outcome: r.outcome || "", note: String(r.note || "").slice(0, NOTE_MAX), by: r.by || "" });
    n += 1;
  }
  return n;
}

/* The responses in a link (`resp`): base64url of [[id, outcome, note]]. */
export function responsesParam(S) {
  const rows = Object.entries(responsesOf(S)).filter(([, r]) => r.outcome || r.note).map(([id, r]) => [id, r.outcome || "", String(r.note || "").slice(0, NOTE_MAX)]);
  if (!rows.length) return "";
  const bytes = new TextEncoder().encode(JSON.stringify(rows));
  let bin = ""; for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
/* A link's responses put back for the scheme, where this browser holds none of its own for that item. */
export function takeResponsesParam(S, v) {
  if (!S || !v) return 0;
  let rows;
  try {
    const bin = atob(String(v).replace(/-/g, "+").replace(/_/g, "/"));
    rows = JSON.parse(new TextDecoder().decode(Uint8Array.from(bin, c => c.charCodeAt(0))));
  } catch (e) { return 0; }
  if (!Array.isArray(rows)) return 0;
  const have = responsesOf(S);
  let n = 0;
  for (const row of rows) {
    if (!Array.isArray(row) || typeof row[0] !== "string") continue;
    const [id, outcome, note] = row;
    if (have[id] || !OUTCOMES.some(o => o[0] === outcome)) continue;
    setResponse(S, id, { outcome, note: String(note || "").slice(0, NOTE_MAX) });
    n += 1;
  }
  return n;
}

/* The scheme on the map, kept across a reload (with the front the planner chose). */
export const keepScheme = (S, front) => (S ? write(SCHEME_KEY, { scheme: S, front: front || "" }) : localStorage.removeItem(SCHEME_KEY));
export const keptScheme = () => { const k = read(SCHEME_KEY, null); return k && k.scheme && k.scheme.masses ? k : null; };

/* Each scheme read, by its site: what the revisions are compared on. */
const siteOf = S => String(S.address || S.label.split(" · ").slice(1).join(" · ") || "").toLowerCase().replace(/\s+/g, " ").trim();
export function recordReading(S, SR, rd) {
  if (!S || !SR || !rd) return;
  const list = (read(HISTORY_KEY, []) || []).filter(x => x.key !== schemeKey(S));
  list.unshift({ key: schemeKey(S), site: siteOf(S), label: S.label, revision: S.from.revision || S.label.split(" · ")[0], on: S.from.on || null, by: S.from.by || null,
    district: rd.district, figures: SR.figures, scheme: S, rows: (rd.rows || []).map(x => ({ figure: x.figure, scheme: x.scheme, status: x.status, words: x.words })), seen: new Date().toISOString() });
  write(HISTORY_KEY, list.slice(0, HISTORY_MAX));
}
/* Every scheme read in this browser, newest first: the inbox's "read here before", each to stand on the map again. */
export const readBefore = () => (read(HISTORY_KEY, []) || []).filter(x => x.scheme && x.scheme.masses);
export const readBeforeOf = key => readBefore().find(x => x.key === key) || null;

/* The other revisions of this scheme's site read in this browser, newest first. */
export const revisionsOf = S => (read(HISTORY_KEY, []) || []).filter(x => x.site && x.site === siteOf(S) && x.key !== schemeKey(S));

const FIGS = [["height_m", "Height", " m"], ["storeys", "Storeys", ""], ["fsr", "FSR", ""], ["gfa_m2", "Floor area", " m²"], ["homes", "Homes", ""], ["coverage", "Coverage", "%"], ["footprint_m2", "Footprint", " m²"]];
const STATUS_WORD = { pass: "within", fail: "past the limit", conditional: "conditional", uncertain: "to confirm", info: "for information" };

/* The scheme beside an earlier revision of it: each figure and each reading that moved. */
export function revisionHtml(S, SR, rd, pick, open) {
  const revs = revisionsOf(S);
  if (!revs.length || !SR) return "";
  const was = revs.find(x => x.key === pick) || revs[0];
  const fig = (k, u, v) => (v == null ? "—" : k === "coverage" ? `${Math.round(v * 100)}%` : `${fmtNum(v)}${u}`);
  const figRows = FIGS.map(([k, w, u]) => {
    const a = was.figures ? was.figures[k] : null, b = SR.figures[k];
    if (a == null && b == null) return "";
    const moved = a != null && b != null && Math.abs(a - b) > 1e-6;
    return `<tr${moved ? ' class="is-moved"' : ""}><th scope="row">${h(w)}</th><td>${h(fig(k, u, a))}</td><td>${h(fig(k, u, b))}</td><td>${moved ? (b > a ? "▲" : "▼") : ""}</td></tr>`;
  }).join("");
  const now = new Map((rd.rows || []).map(x => [x.figure, x]));
  const readRows = (was.rows || []).filter(x => now.has(x.figure) && now.get(x.figure).status !== x.status)
    .map(x => `<li><b>${h(x.figure)}</b>: ${h(STATUS_WORD[x.status] || x.status)} → ${h(STATUS_WORD[now.get(x.figure).status] || now.get(x.figure).status)}</li>`).join("");
  const opts = revs.map(x => `<option value="${h(x.key)}"${x.key === was.key ? " selected" : ""}>${h(x.revision || x.label)}${x.on ? ` · ${h(x.on)}` : ""}${x.by ? ` · ${h(x.by)}` : ""}</option>`).join("");
  return `<details class="pl-revisions pl-fold" id="pl-revisions"${open ? " open" : ""}><summary>Against an earlier revision <span class="cont">· ${revs.length} read here</span></summary>
      <label class="field pl-rev-pick"><span class="label">Set beside</span><select id="pl-rev-pick">${opts}</select></label>
      <table class="pl-rz-t pl-rev-t"><thead><tr><th scope="col">Figure</th><th scope="col">${h(was.revision || "Earlier")}</th><th scope="col">${h(S.from.revision || "This one")}</th><th scope="col"><span class="sr-only">Moved</span></th></tr></thead><tbody>${figRows}</tbody></table>
      ${readRows ? `<p class="pl-fine">Against ${h(rd.district || "the zoning")}, what changed:</p><ul class="pl-rev-moves">${readRows}</ul>` : `<p class="pl-fine">No reading against ${h(rd.district || "the zoning")} changed its status.</p>`}
      <p class="pl-fine">Kept in this browser each time a scheme for the site is read; ${was.district && was.district !== rd.district ? `the earlier one was read against ${h(was.district)}.` : "both read against the same district."}</p>
    </details>`;
}

/* The draft pre-application letter: the scheme, what it asks for, and each item with the planner's response and note.
   Plain text, to be edited before it is sent; it says it is a draft and what it was read from. */
export function letterText({ S, SR, rd, items, responses, planner, inForce, today, site: siteName }) {
  const site = siteName || (S.address ? String(S.address).split(",")[0] : S.label);
  const to = S.from.by ? `${S.from.by}` : `the ${S.from.role || "architect"}`;
  const g = SR ? SR.figures : {};
  const fig = [g.height_m != null ? `${fmtNum(g.height_m)} m` : "", g.storeys ? `${g.storeys} storeys` : "", g.fsr != null ? `FSR ${fmtNum(g.fsr)}` : "", g.homes ? `${g.homes} homes` : ""].filter(Boolean).join(", ");
  const lines = [];
  lines.push(`DRAFT · pre-application comments · ${today}`);
  lines.push("");
  lines.push(`To: ${to}`);
  lines.push(`Re: ${site}${S.from.revision ? `, ${S.from.revision}` : ""}${S.from.on ? ` (sent ${S.from.on})` : ""}`);
  lines.push("");
  if (S.from.by) { lines.push(`Dear ${S.from.by},`); lines.push(""); }
  lines.push(`Thank you for your proposal for ${site}${fig ? ` (${fig})` : ""}${rd && rd.basis === "tested" ? `, which would rezone the site ${inForce ? `from ${inForce} ` : ""}to ${rd.district}` : inForce ? `, under the ${inForce} zoning in force` : ""}. These comments come from a first reading of the proposal against the district schedule${rd && rd.district ? ` (${rd.district})` : ""}. They are not a decision on any application.`);
  lines.push("");
  const groups = [["not_supportable", "Not supportable as proposed"], ["revise", "Applicant to revise"], ["variance", "Where staff could support a relaxation"], ["accepted", "No concerns at this stage"], ["resolved", "Resolved"], ["", "Comments to follow"]];
  for (const [k, head] of groups) {
    const these = items.filter(it => ((responses[it.id] || {}).outcome || "") === k && !(it.own && !k));
    if (!these.length) continue;
    lines.push(`${head}:`);
    these.forEach((it, i) => {
      const r = responses[it.id] || {};
      if (it.own) { lines.push(`${i + 1}. ${String(r.note || "").trim()}`); return; }
      const said = it.letter || it.words;      // an item worded for the planner has its own words for the applicant
      lines.push(`${i + 1}. ${it.title}. ${said.charAt(0).toUpperCase() + said.slice(1)}${/[.!?]$/.test(said) ? "" : "."}`);
      if (r.note && r.note.trim()) lines.push(`   ${r.note.trim()}`);
    });
    lines.push("");
  }
  const further = items.filter(it => it.own && !(responses[it.id] || {}).outcome && String((responses[it.id] || {}).note || "").trim());
  if (further.length) {
    lines.push("Further comments:");
    further.forEach((it, i) => lines.push(`${i + 1}. ${String(responses[it.id].note).trim()}`));
    lines.push("");
  }
  lines.push("Figures come from your package and the City's open data, and from the rules in force on the date above. Please confirm any figure this letter relies on.");
  lines.push("");
  lines.push(planner ? `${planner}` : "[Your name]");
  lines.push("City of Vancouver, Planning");
  return lines.join("\n");
}
