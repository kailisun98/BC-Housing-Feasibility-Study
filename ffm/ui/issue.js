/* Sending a run to the architect, the operator, a board member or the development manager (1 Dec 2026: Send replaced
   Issue, which recorded a note on this machine and reached no one else; send.js makes the link and the file), and
   the chip in the top bar for an issue addressed to the reader (polled from the local server while the tab is
   visible). On the local server a send is still recorded as an issue, so a draft takes its revision number as it
   goes. */

import { $, h, setStatus, toast, todayISO } from "./core/util.js";
import { archClient, guide, state, STATIC } from "./core/state.js";
import { api, postJSON } from "./core/api.js";
import { afterIssue, isDraft, nextRev, openRun, rev } from "./runs.js";
import { renderGuide } from "./route-stage.js";
import { dateWords } from "./memo/memo.js";
import { officeInfo, setOffice } from "./office.js";
import {
  copyWithFeedback, emailLine, fileNameOf, fileOf, gated, localNow, makeLink, replyRevision, replying, saveFile, TO_CHOICE, TO_WORD
} from "./send.js";

const ISSUES_SEEN_KEY = "ffm.issues.seen";

const ISSUE_NAME_KEY = "ffm.issue.name";

/* who a run goes to: the manager hands it to the architect, the architect hands it back to the manager to review
   (16 Nov 2026; before, the architect could only issue to the board). The board is not offered (24 Nov 2026): it has
   no layout on this machine to see it in, and reads the PDF. */
const ISSUE_TO = { manager: "architect", architect: "manager", reader: null, operator: "manager" };

/* A developer works in the architect's layout (8 Dec 2026, core/state.js archMoney) and hands the memo to the architect,
   as before; what they send is recorded as the development manager's, as it was from the manager's layout. */
// so does a cohousing group (archClient)
const issueTo = () => (archClient() ? "architect" : ISSUE_TO[state.mode]);
const sentAs = () => (archClient() ? "manager" : state.mode);

const ISSUE_WORD = { architect: "the architect", manager: "the development manager", reader: "the board, planner and funder", operator: "the operator", planner: "the city planner" };

let issueTimer = 0;

function seenIssues() { try { return new Set(JSON.parse(localStorage.getItem(ISSUES_SEEN_KEY) || "[]")); } catch (e) { return new Set(); } }

function markIssueSeen(id) { const s = seenIssues(); s.add(id); try { localStorage.setItem(ISSUES_SEEN_KEY, JSON.stringify([...s].slice(-200))); } catch (e) { /* fine */ } }

/* The person at this browser, by the name they gave (26 Nov 2026, Kai: "a name per browser"): kept in this browser
   only, never a login. An issue is sent from it and may be addressed to another person's; the top-bar chip shows
   what was addressed to it, and a run made here records it as its maker. The key is the issue form's, so a name given
   there before carries over. */
function issueName() { try { return localStorage.getItem(ISSUE_NAME_KEY) || ""; } catch (e) { return guide.issueName || ""; } }

export function setIssueName(n) { try { if (n) localStorage.setItem(ISSUE_NAME_KEY, n); else localStorage.removeItem(ISSUE_NAME_KEY); } catch (e) { guide.issueName = n; } syncMe(); }

export const myName = () => issueName().trim();

const sameName = (a, b) => !!a && !!b && String(a).trim().toLowerCase() === String(b).trim().toLowerCase();

/* The top bar's name button and its small form. */
export function syncMe() {
  const b = $("#me-btn");
  if (!b) return;
  const n = myName();
  b.textContent = n || "Your name";
  b.classList.toggle("unset", !n);
  b.title = n ? `You are ${n} in this browser: issues addressed to ${n} show here. Click to change.` : "Give your name: issues are sent from it, and those addressed to it show here. Kept in this browser only.";
}

export function wireMe() {
  const b = $("#me-btn"), panel = $("#me-panel");
  if (!b || !panel) return;
  syncMe();
  const close = (focusBack = false) => { panel.hidden = true; b.setAttribute("aria-expanded", "false"); if (focusBack) b.focus(); };
  b.addEventListener("click", () => {
    if (!panel.hidden) { close(); return; }
    // the office (8 Dec 2026, Kai: the office's name "can also be inputted earlier in the process"): the pre-application
    // package's cover and feet carry it; the rest of the office is asked when the package is made (preapp-flow.js)
    const O = officeInfo();
    panel.innerHTML = `<form class="me-form">
        <label class="field"><span class="label">Your name</span><input type="text" name="me" value="${h(myName())}" autocomplete="name" maxlength="80" placeholder="as your colleagues know you"></label>
        <label class="field me-office"><span class="label">Your office</span><input type="text" name="office" value="${h(O.name || "")}" autocomplete="organization" maxlength="120" placeholder="optional"></label>
        <label class="field"><span class="label">Office address</span><textarea name="office_address" rows="2" maxlength="240" placeholder="optional">${h(O.address || "")}</textarea></label>
        <div class="form-actions"><button type="submit" class="btn btn-primary btn-small">Keep it</button>${myName() || O.name ? `<button type="button" class="btn btn-quiet btn-small" data-me-clear>Forget it</button>` : ""}</div>
        <p class="help">Kept in this browser only; it is not a login. Issues you send carry your name, issues addressed to it show in this bar, and runs you make are marked with it. The office goes on the architect's pre-application package.</p>
      </form>`;
    panel.hidden = false;
    b.setAttribute("aria-expanded", "true");
    const form = $("form", panel), inp = $("input", form);
    inp.focus(); inp.select();
    form.addEventListener("submit", e => {
      e.preventDefault();
      setIssueName(inp.value.trim());
      setOffice({ ...officeInfo(), name: form.office.value.trim(), address: form.office_address.value.trim() });
      close(true);
      setStatus(myName() ? `You are ${myName()}${form.office.value.trim() ? ` of ${form.office.value.trim()}` : ""} in this browser.` : "No name is kept in this browser.", "ok"); showMine();
    });
    const clr = $("[data-me-clear]", form);
    if (clr) clr.addEventListener("click", () => { setIssueName(""); setOffice({}); close(true); setStatus("No name or office is kept in this browser.", "info"); showMine(); });
    form.addEventListener("keydown", e => { if (e.key === "Escape") { e.preventDefault(); close(true); } });
  });
}

/* The revision a send carries: a reply's letter (R1a), the number a draft takes as it is recorded here (R4), or the
   memo's own. On the web nothing is recorded, so a draft goes as the draft it is. */
function sendLabel() {
  if (replying()) return replyRevision();
  if (!STATIC && isDraft(state.run.run_id)) return nextRev();
  return rev(state.run.run_id);
}

/* Who it can go to from this layout: anyone but the sender's own layout, the usual one first. */
function sendChoices(def) {
  const all = ["architect", "operator", "reader", "manager"].filter(t => t !== state.mode || t === def);
  return [def, ...all.filter(t => t !== def)];
}

/* The send form: who it is for, their name, the sender's (kept for next time), a note. It says first what it does:
   it makes a link and a file the sender emails (26 Nov 2026: "Will that send it right now?"; the A/B test: say who can
   read it, and say "unlisted", never "private"). */
function sendFormHtml() {
  if (!state.run) return "";
  const reply = replying();
  const back = reply ? state.sent.made : null;
  const def = reply ? (back.by_role || "manager") : (issueTo() || "architect");
  const label = sendLabel();
  const draft = !reply && !STATIC && isDraft(state.run.run_id);
  const keepLine = reply ? `${h(label)} answers ${h(state.sent.label)}, which stays as ${h(back.by || "it was")} sent it. ` : draft ? `Sending makes it ${h(label)} on this machine. ` : "";
  const gate = gated() ? " The published site asks for a passcode while it is closed for the test: give it to them separately." : "";
  return `<form class="issue-panel send-panel" aria-label="Send ${h(label)}">
    <p class="issue-lead">First Read makes an unlisted link and a file of ${h(label)}. Paste the link, or attach the file, in your own email: whoever opens it sees ${h(label)} as you send it, laid out for them.</p>
    <div class="issue-row">
      <label class="field"><span class="label">Who is it for?</span><select name="to">${sendChoices(def).map(t => `<option value="${h(t)}"${t === def ? " selected" : ""}>${h(TO_CHOICE[t])}</option>`).join("")}</select></label>
      <label class="field"><span class="label">Their name</span><input type="text" name="to_name" list="issue-names" value="${h(back ? back.by || "" : "")}" placeholder="who should open it" autocomplete="off" maxlength="80"></label>
      <label class="field"><span class="label">From</span><input type="text" name="name" value="${h(myName())}" placeholder="your name" autocomplete="name" maxlength="80"></label>
      <datalist id="issue-names">${knownNames().map(n => `<option value="${h(n)}">`).join("")}</datalist>
    </div>
    <label class="field"><span class="label">A note</span><textarea name="note" rows="2" maxlength="600" placeholder="What changed, and what you want checked"></textarea></label>
    <div class="form-actions"><button class="btn btn-primary btn-small" type="submit">Make the link and the file</button><button class="btn btn-quiet btn-small" type="button" data-issue-cancel>Not now</button></div>
    <p class="help">${keepLine}Anyone who has the link can read ${h(label)}. Nothing is stored online: the memo travels inside the link.${gate}</p>
  </form>`;
}

/* The names seen on issues, senders and receivers, for the Their name list; this browser's own left out. */
function knownNames() {
  const me = myName();
  const seen = new Map();
  for (const i of state.issues || []) for (const n of [i.name, i.to_name]) { const t = String(n || "").trim(); if (t && !sameName(t, me)) seen.set(t.toLowerCase(), t); }
  return [...seen.values()].sort();
}

function wireIssueForm(form, onClose) {
  form.addEventListener("submit", e => { e.preventDefault(); sendNow(form); });
  const c = $("[data-issue-cancel]", form); if (c) c.addEventListener("click", () => onClose && onClose(true));
  // Esc closes it, as Not now does, and the keyboard goes back to the button that opened it (20 Nov 2026)
  form.addEventListener("keydown", e => { if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); if (onClose) onClose(true); } });
  const toName = $("input[name=to_name]", form);
  const first = toName && !toName.value ? toName : $("textarea", form);
  if (first) first.focus({ preventScroll: true });
}

/* Issue, in the top bar beside the Revision it numbers (26 Nov 2026, a UX designer's brief: it sat fourth in the
   title block's action row, out of reach once the memo scrolled, and disabled with its reason in a title no keyboard or
   touch reached). Its form drops under it as the name form does: the keyboard goes to the first empty field, Esc and
   Not now close it and give the keyboard back, a click outside closes it. Where it cannot issue it says why, in the
   same place: the button stays reachable (aria-disabled), and a press opens the reason. */
const BTN_WORD = { architect: "the architect", manager: "the manager", operator: "the operator" };

/* What the button can do now: null where it is hidden, else {ok, why, note}. */
function issueState() {
  if (!state.run) return null;
  const reply = replying();
  const to = issueTo();
  if (!to && !reply) return null;
  const r = rev(state.run.run_id);
  if (state.running) return { ok: false, why: "Running the rules…" };
  if (state.runStale) return { ok: false, why: `Run again first: ${state.runStale} changed after ${r}.`, stale: true };
  if (reply) return { ok: true, reply: true, note: `Makes ${replyRevision()}, an answer to ${state.sent.label}.` };
  if (STATIC) return { ok: true, note: `A link and a file of ${r}.` };
  if (isDraft(state.run.run_id)) return { ok: true, draft: true, note: `Sending makes it ${nextRev()}.` };
  const mine = (state.run.issues || []).filter(i => i.by === sentAs()).sort((a, b) => String(a.issued_at).localeCompare(String(b.issued_at))).slice(-1)[0];
  if (mine) return { ok: true, note: `Last sent to ${mine.to_name ? `${mine.to_name} (${ISSUE_WORD[mine.to] || mine.to})` : ISSUE_WORD[mine.to] || mine.to}, ${dateWords(mine.issued_at, true)}.` };
  return { ok: true, note: `${r}, not yet sent from this layout.` };
}

/* The one place the button's state is set: called by renderMemo, syncRunButton (so a run starting and ending, and the
   memo going stale, reach it), setMode and an issue. */
export function syncIssueButton() {
  const wrap = $("#issue-top"), btn = $("#issue-btn");
  if (!wrap || !btn) return;
  const s = issueState();
  wrap.hidden = !s;
  if (!s) { closeIssuePanel(); return; }
  // "Send R1…" names what goes; a reply names whom it answers (1 Dec 2026). A form follows, which says what Send makes
  btn.textContent = s.reply ? `Send back to ${state.sent.made.by || BTN_WORD[state.sent.made.by_role] || "them"}…` : `Send ${sendLabel()}…`;
  btn.setAttribute("aria-disabled", String(!s.ok));
  btn.classList.toggle("draft", !!s.draft);
  const why = s.ok ? s.note : s.why;
  $("#issue-why").textContent = why || "";
  btn.title = why || "";
  // a reason on screen goes stale with the state: an open reason is redrawn, an open form that can no longer send closes
  const pop = $("#issue-pop");
  if (!pop.hidden && pop.dataset.kind === "why") showWhy(s);
  else if (!pop.hidden && !s.ok) closeIssuePanel();
}

/* Kept for the callers that named it before the button moved (modes.js, main.js). */
export const issueButtonLabel = syncIssueButton;

function showWhy(s) {
  const pop = $("#issue-pop");
  pop.dataset.kind = "why";
  pop.setAttribute("aria-label", "Why it cannot be sent now");
  pop.innerHTML = `<p class="issue-why-line">${h(s.why)}</p>${s.stale ? `<div class="form-actions"><button type="button" class="btn btn-primary btn-small" data-issue-run>Run the rules again</button><button type="button" class="btn btn-quiet btn-small" data-issue-cancel>Not now</button></div>` : `<div class="form-actions"><button type="button" class="btn btn-quiet btn-small" data-issue-cancel>Close</button></div>`}`;
  const run = $("[data-issue-run]", pop);
  if (run) run.addEventListener("click", () => { closeIssuePanel(); const b = $("#run-btn"); if (b) b.click(); });
  $("[data-issue-cancel]", pop).addEventListener("click", () => closeIssuePanel(true));
  ($("button", pop) || pop).focus({ preventScroll: true });
}

/* A click outside, or the keyboard leaving it, puts the popover away and keeps what was typed (a review the same
   evening: a note typed, a click elsewhere, and the note was gone); Not now, Esc and a sent issue clear it. */
function outsideClose(e) {
  const wrap = $("#issue-top");
  if (wrap && !wrap.contains(e.target)) hideIssuePanel();
}

function hideIssuePanel() {
  const pop = $("#issue-pop"), btn = $("#issue-btn");
  if (!pop || pop.hidden) return;
  pop.hidden = true;
  btn.setAttribute("aria-expanded", "false");
  document.removeEventListener("pointerdown", outsideClose, true);
}

/* The popover's own keys and focus, wired once: Esc closes whichever it holds (the form's own handler closes the form
   first), and Tab past its last control puts it away. */
function wirePop(pop) {
  if (pop.dataset.wired) return;
  pop.dataset.wired = "1";
  pop.addEventListener("keydown", e => { if (e.key === "Escape") { e.preventDefault(); closeIssuePanel(true); } });
  $("#issue-top").addEventListener("focusout", e => { if (e.relatedTarget && !$("#issue-top").contains(e.relatedTarget)) hideIssuePanel(); });
}

export function openIssuePanel() {
  const pop = $("#issue-pop"), btn = $("#issue-btn");
  const s = issueState();
  if (!s) return;
  wirePop(pop);
  pop.setAttribute("role", "dialog");
  pop.hidden = false;
  btn.setAttribute("aria-expanded", "true");
  if (!s.ok) showWhy(s);
  else if (pop.dataset.kind === "form" && pop.dataset.run === state.run.run_id && $("form", pop)) {
    // the form put away by a click outside comes back as it was left
    const first = $("textarea", pop) || $("input", pop);
    if (first) first.focus({ preventScroll: true });
  } else {
    pop.dataset.kind = "form";
    pop.dataset.run = state.run.run_id;
    pop.innerHTML = sendFormHtml();
    const form = $("form", pop);
    pop.setAttribute("aria-label", form ? form.getAttribute("aria-label") : "Issue");
    wireIssueForm(form, closeIssuePanel);
  }
  document.addEventListener("pointerdown", outsideClose, true);
}

export function closeIssuePanel(focusBack = false) {
  const pop = $("#issue-pop"), btn = $("#issue-btn");
  if (!pop || !btn) return;
  const had = !pop.hidden;
  pop.hidden = true; pop.innerHTML = ""; delete pop.dataset.kind; delete pop.dataset.run;
  btn.setAttribute("aria-expanded", "false");
  document.removeEventListener("pointerdown", outsideClose, true);
  if (focusBack === true && had) btn.focus();
}

/* Sends: on the local server it first records the issue on the run (a draft takes its number), then makes the link
   and the file and shows them in the popover. A reply, and anything on the web, is recorded nowhere: its revision is
   the letter it answers with, or the memo's own. The page does not scroll: the sender stays where they pressed. */
async function sendNow(form) {
  const run = state.run;
  if (!run) return false;
  const fd = new FormData(form);
  const reply = replying();
  const to = String(fd.get("to") || issueTo() || "architect");
  const name = String(fd.get("name") || "").trim();
  const toName = String(fd.get("to_name") || "").trim();
  const note = String(fd.get("note") || "").trim();
  const btn = $("button[type=submit]", form); if (btn) { btn.disabled = true; btn.textContent = "Making the link…"; }
  if (name && !sameName(name, myName())) setIssueName(name);
  let recorded = null;
  if (!reply && !STATIC && !run.sent) {
    const [site, folder] = run.run_id.split("/");
    try {
      const it = await postJSON(`/api/runs/${encodeURIComponent(site)}/${encodeURIComponent(folder)}/issue`, { by: sentAs(), to, note, name, to_name: toName });
      run.issued = it;
      run.issues = [...(run.issues || []), it];
      const memoEl = $("#memo"); if (memoEl) memoEl.dataset.issuedManager = run.issues.some(i => i.to === "manager") ? "1" : "";
      markIssueSeen(it.id);
      guide.issueOpen = false;
      await afterIssue(run);   // a draft takes its number now, and the title block, the top bar and the pickers say it
      renderGuide();
      recorded = it;
    } catch (e) {
      toast(`Could not record the send: ${e.message}. Nothing was made; try again.`, true);
      if (btn) { btn.disabled = false; btn.textContent = "Make the link and the file"; }
      return false;
    }
  }
  const label = reply ? replyRevision() : rev(run.run_id);
  const address = (state.site && state.site.address) || (((run.ledger || {}).inputs || {}).site || {}).address || run.run_id.split("/")[0];
  const made = { by: name || null, by_role: sentAs(), to_role: to, to_name: toName || null, note: note || null, on: todayISO(), at: localNow(),
    revision: label, answers: reply ? state.sent.label : null, address };
  let link = null;
  try { link = await makeLink(run, made); } catch (e) { link = null; }
  const file = fileOf(run, made);
  const fileName = fileNameOf(run, made);
  showSent({ label, made, link, file, fileName, recorded, address });
  const whom = toName ? `${toName} (${TO_WORD[to]})` : TO_WORD[to];
  setStatus(`${label} is ready for ${whom}${recorded ? `, recorded as sent on this machine` : ""}: ${link ? "paste the link in your email and attach the file as the record" : "attach the file to your email"}.`, "ok");
  syncIssueButton();
  return true;
}

/* What Send made, in the popover: the link to copy, the file to save, a line for the email. */
function showSent({ label, made, link, file, fileName, recorded, address }) {
  const pop = $("#issue-pop");
  const whom = made.to_name ? `${made.to_name} (${TO_WORD[made.to_role]})` : TO_WORD[made.to_role];
  const kb = Math.max(1, Math.round(JSON.stringify(file).length / 1024));
  const gate = gated() ? " The published site asks for a passcode while it is closed for the test: give it to them separately." : "";
  pop.dataset.kind = "sent";
  pop.setAttribute("aria-label", `${label} is ready to send`);
  pop.innerHTML = `<div class="issue-panel send-done">
      <p class="send-head"><b>${h(label)} is ready for ${h(whom)}.</b>${recorded ? ` Recorded as sent on this machine, ${h(dateWords(recorded.issued_at, true))}.` : ""}</p>
      ${link ? `<div class="send-link"><input type="text" readonly value="${h(link.url)}" aria-label="The link to ${h(label)}"><button type="button" class="btn btn-primary btn-small" data-copy-link>Copy the link</button></div>
        ${link.trimmed ? `<p class="help">To stay short, the link leaves out the buildings, streets and trees around the lot; the drawings show them plainly, and the file carries them.</p>` : ""}`
        : `<p class="send-long">${h(label)} is too long for a link that survives an email. Send the file.</p>`}
      <div class="form-actions"><button type="button" class="btn ${link ? "btn-secondary" : "btn-primary"} btn-small" data-save-file>Save the file</button><button type="button" class="btn btn-quiet btn-small" data-copy-line>Copy a line for the email</button><button type="button" class="btn btn-quiet btn-small" data-issue-cancel>Done</button></div>
      <p class="help">${h(fileName)}, about ${kb} KB: the record of ${h(label)} as sent, which opens exactly so whatever the rules say later. Anyone who has the link can read ${h(label)}; nothing is stored online.${gate}</p>
    </div>`;
  const cl = $("[data-copy-link]", pop);
  if (cl) cl.addEventListener("click", () => copyWithFeedback(cl, link.url, `Copied the link to ${label}: paste it in your email to ${made.to_name || "them"}.`));
  const input = $(".send-link input", pop);
  if (input) input.addEventListener("focus", () => input.select());
  $("[data-save-file]", pop).addEventListener("click", () => { saveFile(file, fileName); setStatus(`Saved ${fileName}: attach it to your email as the record of ${label}.`, "ok"); });
  const line = $("[data-copy-line]", pop);
  line.addEventListener("click", () => copyWithFeedback(line, emailLine({ label, address, url: link && link.url, fileName }), "Copied a line for the email, with the link and where the file opens."));
  $("[data-issue-cancel]", pop).addEventListener("click", () => closeIssuePanel(true));
  (cl || $("[data-save-file]", pop)).focus({ preventScroll: true });
}

/* Every 15 s the page asks the local server for the site's issue notes; a new one addressed to this reader becomes a
   chip in the top bar, and a click opens that run. Nothing polls on the web build. */
/* One request at a time, and none within 3 s of the last: the chip is redrawn from the notes already in hand
   (24 Nov 2026: a page load asked /api/issues two to five times, from the site, the mode and the poller at once). */
let issuesAt = 0, issuesAsk = null;

export async function pollIssues() {
  if (STATIC) return;
  if (issuesAsk) return issuesAsk;
  if (Date.now() - issuesAt < 3000) { showMine(); return; }
  issuesAsk = (async () => {
    try {
      // every site's issues: a run handed over on a site that is not on this screen, or never saved, still arrives
      state.issues = await api("/api/issues");
      issuesAt = Date.now();
      showMine();
    } catch (e) { /* the server is away: the chip simply stays as it was */ }
    finally { issuesAsk = null; }
  })();
  return issuesAsk;
}

/* What the chip offers this browser: an issue addressed to its name; one addressed to no name, to the layout on
   screen, said as such ("issued to the architect", never "to you"); never one this browser's name sent (26 Nov 2026,
   the third panel: "issued to you" reached whoever opened the page). */
function showMine() {
  const seen = seenIssues(), me = myName();
  // a scheme an architect sent to the city planner is for the planner's role, whatever layout it reads in (8 Dec 2026)
  const forMe = i => (i.to === "planner" ? state.role === "planner" && !!i.scheme && (!i.to_name || sameName(i.to_name, me))
    : i.to_name ? sameName(i.to_name, me) : i.to === state.mode);
  const fromMe = i => (me ? sameName(i.name, me) : i.by === sentAs());
  const mine = (state.issues || []).filter(i => forMe(i) && !fromMe(i) && !seen.has(i.id));
  showIssueChip(mine[0] || null, mine.length);
}

/* Who sent an issue, in words: their name and role, or the role alone. */
const senderWords = i => (i.name ? `${i.name} (the ${i.by})` : `the ${i.by}`);

function showIssueChip(issue, count) {
  const chip = $("#issue-chip");
  if (!issue) { chip.hidden = true; return; }
  const ago = (() => { const s = Math.max(0, (Date.now() - new Date(issue.issued_at).getTime()) / 1000); return s < 90 ? "just now" : s < 3600 ? `${Math.round(s / 60)} min ago` : s < 86400 ? `${Math.round(s / 3600)} h ago` : `${Math.round(s / 86400)} d ago`; })();
  chip.hidden = false;
  const siteName = (state.sites.find(s => s.id === issue.site) || {}).address || issue.site || "";
  const toWhom = issue.to_name ? "you" : (ISSUE_WORD[issue.to] || `the ${issue.to}`);
  const what = issue.scheme ? "A scheme sent" : `${state.revisions.get(issue.run_id) || "a run"} issued`;
  const words = `${siteName ? String(siteName).split(",")[0] + " · " : ""}${what} to ${toWhom} by ${senderWords(issue)} · ${ago}${count > 1 ? ` · +${count - 1}` : ""}`;
  // the text is cut to the chip's width under 1500 px (app.css), so the whole of it is the chip's name and title
  chip.innerHTML = `<span class="dot"></span><span class="chip-text">${h(words)}</span>`;
  chip.setAttribute("aria-label", `${words}. Open it`);
  chip.title = `${words}${issue.note ? ` · "${issue.note}"` : ""} · click to open`;
  chip.onclick = async () => {
    markIssueSeen(issue.id);
    chip.hidden = true;
    // a scheme opens on the planner's map (planner.js listens), not as a memo
    if (issue.scheme) { document.dispatchEvent(new CustomEvent("ffm:open-scheme", { detail: issue })); pollIssues(); return; }
    try { await openRun(issue.run_id); setStatus(`Opened ${rev(issue.run_id)}, issued by ${senderWords(issue)}${issue.note ? `: "${issue.note}"` : ""}.`, "ok"); }
    catch (e) { toast(e.message, true); }
    pollIssues();
  };
}

/* The page asks only while it is looked at (16 Nov 2026: a tab left open in the background asked every 15 s all
   day); coming back to the tab asks at once. */
export function startIssuePolling() {
  clearInterval(issueTimer);
  if (STATIC) return;
  pollIssues();
  issueTimer = setInterval(() => { if (!document.hidden) pollIssues(); }, 15000);
  if (!startIssuePolling.wired) {
    startIssuePolling.wired = true;
    document.addEventListener("visibilitychange", () => { if (!document.hidden) pollIssues(); });
  }
}
