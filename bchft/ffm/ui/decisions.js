/* A funder's answer and the board's decision, against a revision (5 Dec 2026, a funder's wish): recorded here, never
   invented by the tool — no guessed amount, no score, no award likelihood, no auto-filled answer. Stored with the run
   folder as decisions.json, issues.json's twin. Needs the local server to record (as issuing does, issue.js); the web
   build shows what is already recorded, read-only. */

import { $, $$, h, setStatus, toast } from "./core/util.js";
import { state, STATIC } from "./core/state.js";
import { postJSON } from "./core/api.js";
import { boardDecisionWords, funderAnswerWords, renderMemo } from "./memo/memo.js";

const FUNDER_ANSWERS = [["invited", "Invited to apply"], ["declined", "Declined"], ["more_info", "Asked for more information"], ["conditions", "Would consider it with conditions"]];
const BOARD_DECISIONS = [["approved", "Approved"], ["approved_conditions", "Approved with conditions"], ["declined", "Declined"], ["deferred", "Deferred"]];

const row = d => `<li><b>${d.kind === "funder" ? "Funder" : "Board"}</b> ${h(d.kind === "funder" ? funderAnswerWords(d) : boardDecisionWords(d))}</li>`;

function formHtml() {
  return `<form class="decision-form" data-kind="funder">
    <div class="decision-kind" role="radiogroup" aria-label="What to record">
      <button type="button" class="btn btn-small is-active" data-kind-btn="funder">Record a funder's answer</button>
      <button type="button" class="btn btn-small" data-kind-btn="board">Record the board's decision</button>
    </div>
    <div class="decision-fields" data-fields="funder">
      <label class="field"><span class="label">Program</span><input type="text" name="program" maxlength="160" placeholder="e.g. BC Builds"></label>
      <label class="field"><span class="label">Answer</span><select name="answer">${FUNDER_ANSWERS.map(([v, l]) => `<option value="${v}">${h(l)}</option>`).join("")}</select></label>
      <label class="field"><span class="label">Date</span><input type="date" name="date"></label>
      <label class="field"><span class="label">What the officer said</span><textarea name="officer_said" rows="2" maxlength="600" placeholder="in their own words"></textarea></label>
    </div>
    <div class="decision-fields" data-fields="board" hidden>
      <label class="field"><span class="label">Decision</span><select name="decision">${BOARD_DECISIONS.map(([v, l]) => `<option value="${v}">${h(l)}</option>`).join("")}</select></label>
      <label class="field"><span class="label">Date</span><input type="date" name="bdate"></label>
      <label class="field"><span class="label">Conditions</span><textarea name="conditions" rows="2" maxlength="600" placeholder="where approved with conditions"></textarea></label>
    </div>
    <label class="field"><span class="label">Recorded by</span><input type="text" name="by" maxlength="80" placeholder="your name"></label>
    <div class="form-actions"><button type="submit" class="btn btn-primary btn-small">Record it</button></div>
  </form>`;
}

export function decisionsSection(run) {
  const list = (run.decisions || []).slice().sort((a, b) => String(a.recorded_at).localeCompare(String(b.recorded_at)));
  const manager = state.mode === "manager";
  if (!list.length && !manager) return "";
  return `<section class="card decisions-card" id="decisions-card" aria-labelledby="decisions-h">
    <h2 id="decisions-h">Funder answers and the board's decision</h2>
    ${list.length ? `<ul class="decisions-list">${list.map(row).join("")}</ul>` : `<p class="cont">Nothing recorded yet.</p>`}
    ${manager ? (STATIC ? `<p class="cont">Recording a funder's answer or the board's decision needs the local server (python -m ffm ui); the web build shows what is already recorded.</p>` : formHtml()) : ""}
  </section>`;
}

async function submit(form, run) {
  const fd = new FormData(form);
  const kind = form.dataset.kind === "board" ? "board" : "funder";
  const body = { kind, by: String(fd.get("by") || "").trim() };
  if (kind === "funder") {
    const program = String(fd.get("program") || "").trim();
    if (!program) { toast("Name the program the funder answered on.", true); return; }
    body.program = program;
    body.answer = fd.get("answer");
    body.date = fd.get("date") || "";
    body.officer_said = String(fd.get("officer_said") || "").trim();
  } else {
    body.decision = fd.get("decision");
    body.date = fd.get("bdate") || "";
    body.conditions = String(fd.get("conditions") || "").trim();
  }
  const [site, folder] = run.run_id.split("/");
  const btn = $("button[type=submit]", form);
  if (btn) btn.disabled = true;
  try {
    const item = await postJSON(`/api/runs/${encodeURIComponent(site)}/${encodeURIComponent(folder)}/decision`, body);
    run.decisions = [...(run.decisions || []), item];
    renderMemo(run);
    setStatus(`Recorded: ${item.kind === "funder" ? funderAnswerWords(item) : boardDecisionWords(item)}.`, "ok");
  } catch (e) {
    toast(`Could not record it: ${e.message}. Nothing changed; try again.`, true);
    if (btn) btn.disabled = false;
  }
}

export function wireDecisions(run) {
  const sec = $("#decisions-card");
  const form = sec && $(".decision-form", sec);
  if (!form) return;
  const kindBtns = $$("[data-kind-btn]", form);
  const setKind = k => {
    form.dataset.kind = k;
    kindBtns.forEach(b => b.classList.toggle("is-active", b.dataset.kindBtn === k));
    $$(".decision-fields", form).forEach(f => { f.hidden = f.dataset.fields !== k; });
  };
  kindBtns.forEach(b => b.addEventListener("click", () => setKind(b.dataset.kindBtn)));
  form.addEventListener("submit", e => { e.preventDefault(); submit(form, run); });
}
