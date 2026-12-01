/* Send and Open (1 Dec 2026; the critique's P0 and its A/B test, Kai's choices): a memo reaches a second computer.
   Send makes two things of the memo on screen, an unlisted link and a .firstread file, which the sender pastes or
   attaches in their own email; First Read itself sends nothing and stores nothing online.
   - The link carries the run's inputs after the # (the site, without the context's roads, buildings and trees when
     the link would be too long, the option, the rules date, the rules fingerprint and who sent it to whom): a server
     never sees what follows a #, and the published page runs the same rules in the browser, then compares
     fingerprints, so a rule changed since is said, never hidden.
   - The file carries the memo as recorded (the ledger, the massing, the plans, the money): it opens exactly as sent,
     with no rerun, whatever the rules say later. It is the record.
   Opening either lands on an arrival: who sent which revision, for whom, the note; the layout follows the person it
   was sent to. The revision sent never changes: what the recipient changes is a draft of their own, and Send back
   makes a lettered revision of the one it answers (R1a, Kai's choice), which takes a number only when its sender's
   side issues it. */

import { $, copyText, h, setStatus, toast, todayISO } from "./core/util.js";
import { state, STATIC } from "./core/state.js";
import { postJSON } from "./core/api.js";
import { loadEngine } from "./core/engine.js";
import { presentRun, rev } from "./runs.js";
import { dateWords } from "./memo/memo.js";
import { setMode } from "./modes.js";
import { openRoleDialog, roleProfile, ROLES, setRole } from "./roles.js";
import { openIssuePanel } from "./issue.js";

export const SCHEMA = "first-read.send/1";

/* Where a link opens: the published page. The local server's own address reaches no one else, so a link made there
   names the published site; a link made on the published site names itself. */
export const PUBLISHED_URL = "https://kailisun98.github.io/BC-Housing-Feasibility-Study/app.html";

/* The longest link offered, in characters after the #: an email client keeps a link this long whole. A memo whose
   link would be longer, even without the context, is sent as the file alone. */
export const LINK_MAX = 8000;

/* Who a memo is for, as the sender picks and the arrival says. The keys are the layouts the recipient opens in. */
export const TO_WORD = { architect: "the architect", manager: "the development manager", operator: "the operator", reader: "a board member" };
export const TO_CHOICE = { architect: "The architect", operator: "The operator", reader: "A board member (reads only)", manager: "The development manager" };
const FOR_YOU = { architect: "for you as the architect", manager: "for you as the development manager", operator: "for you as the operator", reader: "for you to read" };
const ROLE_OF = { architect: "architect", manager: "developer" };   // the role a recipient reads as, where one fits

/* ------------------------------------------------------------------ the link's text, both ways */

function toB64(bytes) {
  let s = "";
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function fromB64(str) {
  const s = atob(str.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((str.length + 3) % 4));
  const out = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
  return out;
}

async function squeeze(text) {
  const stream = new Blob([text]).stream().pipeThrough(new CompressionStream("deflate-raw"));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

async function unsqueeze(bytes) {
  return new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream("deflate-raw"))).text();
}

/* The text after #send=: a version, a dot, then the payload's JSON, deflated, in base64url. */
export async function tokenOf(payload) { return "1." + toB64(await squeeze(JSON.stringify(payload))); }

export async function payloadOfToken(token) {
  if (!/^1\./.test(token || "")) throw new Error("This link was made by another version of First Read, or it was cut short in the email.");
  try { return JSON.parse(await unsqueeze(fromB64(token.slice(2)))); }
  catch (e) { throw new Error("This link is damaged: part of it may have been cut off in the email. Ask for the file instead."); }
}

/* ------------------------------------------------------------------ what is sent */

/* The run's own inputs, as the ledger recorded them, so the link reruns exactly what was run. */
function inputsOf(run) {
  const i = (run.ledger && run.ledger.inputs) || {};
  return { site: i.site || state.site, option: i.option || state.option };
}

/* The site, then lighter copies of it: the context's heaviest parts go first (the query, the trees, the
   neighbours, the streets). The lot's frame stays, as the massing places the lot by it. */
const CONTEXT_HEAVY = ["query", "trees", "buildings", "roads"];

export function lighterSites(site) {
  const out = [site];
  if (!site || !site.osm) return out;
  let osm = site.osm;
  for (const k of CONTEXT_HEAVY) {
    if (!(k in osm)) continue;
    osm = { ...osm };
    delete osm[k];
    out.push({ ...site, osm });
  }
  return out;
}

const linkBase = () => (STATIC ? location.origin + location.pathname : PUBLISHED_URL);

/* The link for a run, or null where even the lightest site makes it too long. */
export async function makeLink(run, made) {
  const { site, option } = inputsOf(run);
  for (const s of lighterSites(site)) {
    const payload = { schema: SCHEMA, made, as_of: run.as_of, stamp: run.stamp, site: s, option, context: s === site ? "full" : "trimmed" };
    const token = await tokenOf(payload);
    if (token.length <= LINK_MAX) return { url: `${linkBase()}#send=${token}`, trimmed: s !== site, length: token.length };
  }
  return null;
}

const RUN_PARTS = ["as_of", "stamp", "ledger", "massing", "svg", "proforma", "layout", "sheets", "guidelines", "cohousing", "massing_note"];

/* The file: the inputs as the link has them, and the memo as recorded. */
export function fileOf(run, made) {
  const { site, option } = inputsOf(run);
  const rec = {};
  for (const k of RUN_PARTS) if (run[k] !== undefined) rec[k] = run[k];
  return { schema: SCHEMA, kind: "file", made, as_of: run.as_of, stamp: run.stamp, site, option, context: "full", run: rec };
}

const slug = s => String(s || "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");

export const fileNameOf = (run, made) => `${slug(run.run_id.split("/")[0]) || "memo"}-${slug(made.revision) || "memo"}.firstread`;

export function saveFile(obj, name) {
  const a = document.createElement("a");
  const url = URL.createObjectURL(new Blob([JSON.stringify(obj)], { type: "application/json" }));
  a.href = url;
  a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

/* The time now as the server writes it: local, to the second, no zone. */
export function localNow() {
  const d = new Date();
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 19);
}

/* A line to paste in the email: what it is, the link, and where the file opens (the A/B test's architect: "how does
   Kai know where to go, or what a .firstread file is?"). */
export function emailLine({ label, address, url, fileName }) {
  const what = `${label} for ${address}, from First Read`;
  const opens = `It opens in First Read (${PUBLISHED_URL}) with "Open a file someone sent you".`;
  return url
    ? `${what}: ${url}\n\nThe attached file, ${fileName}, is the record of ${label} as sent. ${opens}`
    : `${what}, attached as ${fileName}. ${opens}`;
}

/* Whether the published page asks for the passcode (pages.py's gate), so the sender is told. */
export const gated = () => (STATIC ? !!STATIC.gated : !!(state.caps && state.caps.published_gated));

/* ------------------------------------------------------------------ opening one */

export function sentProblem(p) {
  if (!p || typeof p !== "object" || Array.isArray(p)) return "That is not a memo someone sent from First Read.";
  if (p.schema !== SCHEMA) return `That file says it is ${p.schema ? `"${p.schema}"` : "of no kind"}; a memo sent from First Read says "${SCHEMA}".`;
  if (!p.site || typeof p.site !== "object") return "The memo sent carries no site.";
  if (!p.option || typeof p.option !== "object") return "The memo sent carries no option.";
  if (!p.as_of && !(p.run && p.run.ledger)) return "The memo sent carries no rules date.";
  return "";
}

/* The layout and the words for the person it was sent to: an architect reads as the architect, a development manager
   as the developer; an operator and a board member keep whatever role this browser has, read in full words. */
function layoutFor(to) {
  const mode = { architect: "architect", operator: "operator", reader: "reader", manager: "manager" }[to] || "reader";
  const role = ROLE_OF[to];
  if (role && ROLES[role]) setRole(role, { remember: false, announce: false, layout: false });
  else document.documentElement.dataset.plain = "";
  setMode(mode, false, false);
}

/* What the title block and the note under it say for a memo sent: its sender, its recipient, when, and the note. */
function issuesOf(made) {
  return [{ id: `sent-${slug(made.revision)}-${slug(made.at || made.on)}`, by: made.by_role || "manager", to: made.to_role || "reader",
    name: made.by || "", to_name: made.to_name || "", note: made.note || "", issued_at: made.at || made.on || todayISO() }];
}

/* Opens a memo someone sent, from its link (source "link": the rules are run again, here) or its file ("file": the
   memo as recorded). Nothing is written on this machine and nothing takes a number here. */
export async function openSent(p, { source = "link" } = {}) {
  const problem = sentProblem(p);
  if (problem) { setStatus(problem, "error"); toast(problem, true); return false; }
  if ((state.siteDirty || state.optionDirty) && state.site && !confirm("Open the memo you were sent? The unsaved edits to the site and option on screen will be lost.")) return false;
  const made = p.made || {};
  const label = made.revision || "R1";
  const address = (p.site && p.site.address) || (p.site && p.site.id) || "the site";
  layoutFor(made.to_role);
  let run;
  try {
    if (p.run && p.run.ledger) {
      run = JSON.parse(JSON.stringify(p.run));
    } else {
      setStatus(STATIC ? `Opening ${label} · ${address}: reading the rules in your browser. The first time takes a little while, longer on a phone.` : `Opening ${label} · ${address}: reading the rules…`, "busy");
      if (STATIC) await loadEngine();
      run = await postJSON("/api/read", { site: p.site, option: p.option, as_of: p.as_of });
    }
  } catch (e) {
    const msg = `Could not open ${label}: ${e.message}`;
    setStatus(msg, "error"); toast(msg, true);
    return false;
  }
  const siteId = (p.site && p.site.id) || "site";
  const runId = `${siteId}/sent-${slug(label)}-${slug(made.by)}-${String(made.at || made.on || "").replace(/\D/g, "")}`;
  const L = run.ledger || {};
  Object.assign(run, {
    run_id: runId, folder: runId.split("/")[1], in_browser: true, sent: made,
    as_of: run.as_of || (L.run && L.run.as_of) || p.as_of,
    stamp: run.stamp || (L.run && L.run.stamp && L.run.stamp.stamp) || null,
    downloads: run.downloads || {}, issues: issuesOf(made), diff: null,
  });
  state.sentRevisions.set(runId, label);
  state.revisions.set(runId, label);
  state.compareRun = null;
  state.sent = { made, source, runId, label, address, stampSent: p.stamp || null, stampNow: run.stamp, context: source === "file" ? "full" : (p.context || "full") };
  // the cards take the memo's own site and option (runs.js syncInputsTo skips them while edits are pending)
  state.siteDirty = false; state.optionDirty = false;
  // a file opened over a link leaves no link behind in the address bar, or a reload would open the link's memo
  if (source !== "link" && /^#send=/.test(location.hash)) history.replaceState(history.state, "", location.pathname + location.search);
  await presentRun(run, { quiet: true });
  syncArrival();
  const differs = source === "link" && state.sent.stampSent && state.sent.stampNow && state.sent.stampSent !== state.sent.stampNow;
  const how = source === "file" ? "from the file, exactly as recorded"
    : differs ? "but the rules for its date have changed since it was sent: the line above the memo says how"
    : "read again here under the same rules it was sent with";
  setStatus(`Opened ${label} · ${address}${made.by ? `, sent by ${made.by}` : ""}, ${how}. Nothing was kept on this machine.`, differs ? "info" : "ok");
  return true;
}

/* A #send= link in the address bar, opened; false where there is none. */
export async function followSentLink() {
  const m = /^#send=(.+)$/.exec(location.hash || "");
  if (!m) return false;
  try { return await openSent(await payloadOfToken(m[1]), { source: "link" }); }
  catch (e) { setStatus(e.message, "error"); toast(e.message, true); return false; }
}

/* A file chosen from disk: a memo sent from First Read, or null where the file is something else (a package). */
export async function sentFromFile(text) {
  let p = null;
  try { p = JSON.parse(text); } catch (e) { return null; }
  return p && p.schema === SCHEMA ? p : null;
}

/* ------------------------------------------------------------------ replying */

/* Whether Send answers a memo someone sent: the recipient's layout, not a board member's, which only reads. */
export const replying = () => !!state.sent && state.mode !== "reader";

/* The revision a reply makes: a letter after the one it answers, R1 → R1a, R1a → R1b. */
export function replyRevision(of = state.sent && state.sent.label) {
  const base = String(of || "R1");
  const m = /^(.*\d)([a-y])$/.exec(base);
  return m ? `${m[1]}${String.fromCharCode(m[2].charCodeAt(0) + 1)}` : `${base}a`;
}

/* ------------------------------------------------------------------ the arrival line */

const SENDER_WORD = { manager: "the development manager", architect: "the architect", operator: "the operator", reader: "a reader" };

/* "Work on it": a memo read only opens in the layout of the reader's own role, or asks who they are (the A/B test,
   1 Dec 2026: "Read only" with a way to work on a copy was the line every tester trusted). */
function workOnHtml() {
  const r = roleProfile();
  return r && r.mode !== "reader" ? `<button type="button" class="btn btn-quiet btn-small" data-work-on>Work on it as ${h(r.who)}</button>`
    : `<button type="button" class="btn btn-quiet btn-small" data-work-on>Work on it…</button>`;
}

function wireWorkOn(el) {
  const b = $("[data-work-on]", el);
  if (!b) return;
  b.addEventListener("click", () => {
    const r = roleProfile();
    if (r && r.mode !== "reader") setMode(r.mode, false);
    else openRoleDialog();
  });
}

export function syncArrival() {
  const el = $("#arrival");
  if (!el) return;
  const s = state.sent;
  document.documentElement.dataset.sent = s ? "1" : "";
  // a memo read only from a link (?mode=reader, the site's case page): said, with a way to work on it (1 Dec 2026: with
  // the bar's layout switch gone, this is how a reader leaves the reading column)
  const r = roleProfile();
  const reading = !s && state.mode === "reader" && !!(state.run && state.run.ledger) && !(r && r.planner);
  if (!s && !reading) { el.hidden = true; el.innerHTML = ""; return; }
  if (reading) {
    const address = (state.site && state.site.address) || (((state.run.ledger || {}).inputs || {}).site || {}).address || state.run.run_id.split("/")[0];
    el.innerHTML = `<div class="arrival-line"><p class="arrival-who"><b>${h(rev(state.run.run_id))} · ${h(address)}</b>, laid out to read. <span class="arrival-keep">Read only.</span></p>
        <div class="arrival-actions">${workOnHtml()}<a class="btn btn-quiet btn-small" href="${h(location.pathname)}">Start your own</a></div></div>`;
    el.hidden = false;
    wireWorkOn(el);
    return;
  }
  const m = s.made, label = s.label;
  const own = !!(state.run && state.run.run_id !== s.runId);
  const sender = m.by ? `<b>${h(m.by)}</b> (${h(SENDER_WORD[m.by_role] || "someone")})` : h(SENDER_WORD[m.by_role] || "someone");
  const when = m.on ? ` on ${h(dateWords(m.on))}` : "";
  const head = own
    ? `Your draft, <b>${h(rev(state.run.run_id))}</b>, made from <b>${h(label)} · ${h(s.address)}</b>, which ${sender} sent you${when}.`
    : `<b>${h(label)} · ${h(s.address)}</b>, sent by ${sender}${when}, ${h(FOR_YOU[m.to_role] || "for you")}${m.to_name ? ` (${h(m.to_name)})` : ""}.`;
  const keep = m.to_role === "reader" && !own
    ? "Read only."
    : `${h(label)} stays as ${h(m.by || "it was sent")} sent it: what you change makes a draft of your own.`;
  const differs = s.source === "link" && s.stampSent && s.stampNow && s.stampSent !== s.stampNow;
  const lines = [];
  if (m.note) lines.push(`<p class="arrival-note"><span class="eyebrow">Note</span> ${h(m.note)}</p>`);
  if (differs) lines.push(`<p class="arrival-warn">The published rules for ${h(dateWords(state.run && state.run.as_of || m.on))} have changed since ${h(m.by || "it")} sent ${h(label)} (fingerprint <span class="mono">${h(s.stampSent)}</span> then, <span class="mono">${h(s.stampNow)}</span> now), so a finding may read differently. Ask for the file to see ${h(label)} exactly as sent.</p>`);
  else if (s.source === "file") lines.push(`<p class="arrival-quiet">Opened from the file: ${h(label)} exactly as recorded, whatever the rules say now.</p>`);
  if (s.context === "trimmed" && !own) lines.push(`<p class="arrival-quiet">The link leaves out the buildings, streets and trees around the lot, so the drawings show them plainly; the file carries them.</p>`);
  const back = replying() ? `<button type="button" class="btn btn-primary btn-small" data-send-back>Send back to ${h(m.by || "them")}…</button>` : "";
  const work = state.mode === "reader" ? workOnHtml() : "";
  el.innerHTML = `<div class="arrival-line"><p class="arrival-who">${head} <span class="arrival-keep">${keep}</span></p>
      <div class="arrival-actions">${back}${work}<a class="btn btn-quiet btn-small" href="${h(location.pathname)}">Start your own</a></div></div>${lines.join("")}`;
  el.hidden = false;
  const b = $("[data-send-back]", el);
  if (b) b.addEventListener("click", () => openIssuePanel());
  wireWorkOn(el);
}

/* Copies, and says so on the button for a moment as well as in the status strip (the A/B test: "Copy a line for the
   email gave no visible feedback"). */
export function copyWithFeedback(btn, text, said) {
  return copyText(text).then(() => {
    const was = btn.textContent;
    btn.textContent = "Copied";
    setTimeout(() => { btn.textContent = was; }, 1800);
    setStatus(said, "ok");
  }).catch(() => toast("Could not copy: select the text and copy it yourself.", true));
}
