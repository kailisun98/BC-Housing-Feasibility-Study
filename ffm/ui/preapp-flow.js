/* The pre-application package's generation flow (8 Dec 2026, Kai: "the preapplication pdf page should have a
   generation flow. there should be somewhere to input office name etc."). Before the architect's PDF or Print, a dialog
   asks what only the applicant knows, in the order a submission is put together: the office, the submission (its name,
   the legal description, the enquiry, the issue, the enabling policy, a CD-1's limits), the team, the lot today, the
   letter's own words with a reason for each variance, the questions for staff (drafted from the variances, six at most),
   then a check of what would weaken the package. Everything is prefilled from what was kept last time and saved as it is
   typed, in this browser only (office.js). The package is made from the run whatever is left blank: a blank prints what
   the run says, or says what is not provided. Loaded with paper.js, on first use. */

import { $, $$, h, setStatus, todayISO } from "./core/util.js";
import { cityLegal } from "./core/api.js";
import { myName } from "./issue.js";
import { rulesChangedBy } from "./runs.js";
import { frontOf } from "./memo/front.js";
import { dateWords } from "./memo/memo.js";
import { officeInfo, optionInfo, projectInfo, setOffice, setOptionInfo, setProjectInfo } from "./office.js";
import { ENQUIRY_KINDS, preappFacts } from "./preapp.js";

const MAX_QUESTIONS = 6;
const ROLES = ["Landscape architect", "Arborist", "Structural engineer", "Mechanical engineer", "Electrical engineer", "Civil engineer",
  "Building code consultant", "Transportation engineer", "Surveyor", "Energy modeller"];
const STEPS = [
  ["office", "The office"], ["submission", "The submission"], ["team", "The team"], ["lot", "The lot today"],
  ["letter", "The letter"], ["questions", "Questions for staff"], ["check", "Check and make"],
];
const ACTION = { pdf: "Make the PDF", print: "Print the package" };

/* Opens the flow for a run; resolves with what the package takes ({office, project, team, existing, why, rationale,
   questions}) when the architect makes it, or null when they close it. `action` is "pdf" or "print". */
export function preappFlow(run, { action = "pdf" } = {}) {
  return new Promise(resolve => {
    const L = run.ledger, site = L.inputs.site || {}, opt = L.inputs.option || {};
    const siteId = site.id || String(run.run_id).split("/")[0], optionId = opt.id || run.run_id;
    const D = { office: officeInfo(), project: projectInfo(siteId), opt: optionInfo(siteId, optionId) };
    D.project.team = Array.isArray(D.project.team) ? D.project.team : [];
    D.project.existing = D.project.existing || {};
    D.opt.rationale = D.opt.rationale || {};
    const info = () => ({ office: D.office, project: D.project, team: D.project.team, existing: D.project.existing, why: D.opt.why || "",
      rationale: D.opt.rationale, questions: D.opt.questions });
    let F = preappFacts(run, info());
    D.opt.questions = mergeQuestions(D.opt.questions, F.drafts);
    let step = D.office.name ? "submission" : "office";
    let warnedFull = false;
    const save = () => {
      const ok = setOffice(D.office) && setProjectInfo(siteId, D.project) && setOptionInfo(siteId, optionId, D.opt);
      if (!ok && !warnedFull) { warnedFull = true; setStatus("This browser would not keep the package's details (its storage is full or blocked): they hold for this package only. A smaller logo may help.", "error"); }
    };

    const dlg = document.createElement("dialog");
    dlg.className = "pf-dialog";
    dlg.setAttribute("aria-labelledby", "pf-title");
    dlg.innerHTML = `<div class="role-head pf-head"><div><h2 id="pf-title" tabindex="-1">The pre-application package</h2>
        <p>${h(F.address.lots)} · ${h(ENQUIRY_KINDS[F.kind])}. Kept in this browser only, as you type.</p></div>
        <button type="button" class="btn btn-quiet btn-small" data-pf-close>Close</button></div>
      <div class="pf-body"><ol class="pf-steps" aria-label="Parts of the package"></ol><form class="pf-panel" novalidate></form></div>
      <div class="pf-foot"><p class="pf-say" aria-live="polite"></p>
        <button type="button" class="btn btn-quiet btn-small" data-pf-back>Back</button>
        <button type="button" class="btn btn-small" data-pf-next>Next</button>
        <button type="button" class="btn btn-primary" data-pf-make>${h(ACTION[action] || ACTION.pdf)}</button></div>`;
    document.body.appendChild(dlg);
    const list = $(".pf-steps", dlg), panel = $(".pf-panel", dlg), say = $(".pf-say", dlg);
    let done = false;
    const finish = value => { if (done) return; done = true; save(); dlg.close(); dlg.remove(); resolve(value); };

    const checks = () => {
      F = preappFacts(run, info());
      const out = [];
      if (!String(D.office.name || "").trim()) out.push({ block: true, step: "office", words: "The office's name: it goes on the cover, the team page and every left page's foot." });
      for (const p of F.problems) out.push({ block: p.block, step: "check", words: p.words });
      const blank = F.variances.filter(v => !String(D.opt.rationale[v.key] || "").trim());
      if (blank.length) out.push({ step: "letter", words: `${blank.length === 1 ? "One variance has" : `${blank.length} variances have`} no reason given (${blank.map(v => lc(v.figure)).join(", ")}): the package says once, under the list, that the reasons will be presented at the meeting.` });
      if (F.route === "rezoning" && !F.policy) out.push({ step: "submission", words: "No enabling policy is named for the rezoning: the package asks staff whether one applies." });
      if (!String(D.project.legal || "").trim()) out.push({ step: "submission", words: legalLook === "busy" ? "The PID and legal description are being looked up in the City's records." : "No PID or legal description: the City's records gave none here, so the Site Data says \"To be given\", and a planner looks for it first." });
      if (F.approved && !F.enacted) out.push({ step: "submission", words: "No CD-1 by-law number or enactment date: the package says the rezoning was approved and its enactment is to be confirmed." });
      if (F.approved && !Number((D.project.cd1 || {}).fsr) && !Number((D.project.cd1 || {}).height_m)) out.push({ step: "submission", words: "The CD-1's limits are not given: the overview cannot read the proposal against them, only against the policy's benchmark." });
      const on = (D.opt.questions || []).filter(q => q.on && String(q.text || "").trim()).length;
      if (!on && F.variances.length) out.push({ step: "questions", words: "No question for staff is chosen, though figures go past the zoning." });
      if (!String(D.project.existing.use || "").trim() && D.project.existing.homes == null) out.push({ step: "lot", words: "Nothing is said of the homes on the lot today: staff read tenant protection from them. The overview says \"Not provided\"." });
      const moved = rulesChangedBy(run, todayISO());
      if (moved.length) out.push({ step: "check", words: `${moved.length === 1 ? "One rule this memo reads has" : `${moved.length} rules this memo reads have`} changed since ${dateWords(run.as_of)}: run the rules again as of today before the package goes to the City.` });
      return out;
    };
    const stepState = (id, list) => {
      if (id === "check") return list.some(c => c.block) ? "needs" : "done";
      if (list.some(c => c.step === id && c.block)) return "needs";
      if (list.some(c => c.step === id)) return "needs";
      if (id === "team") return D.project.team.length || D.project.owner ? "done" : "blank";
      if (id === "lot") return D.project.existing.use || D.project.existing.homes != null ? "done" : "blank";
      return "done";
    };

    const drawSteps = () => {
      const c = checks();
      const MARK_WORD = { done: "", needs: ", something to look at", blank: ", optional and blank" };
      list.innerHTML = STEPS.map(([id, w]) => { const st = stepState(id, c); return `<li><button type="button" class="pf-step" data-pf-step="${id}"${id === step ? ' aria-current="step"' : ""}>
          <span>${h(w)}<span class="sr-only">${MARK_WORD[st]}</span></span><span class="pf-mark ${st}" aria-hidden="true"></span></button></li>`; }).join("");
      $$("[data-pf-step]", list).forEach(b => b.addEventListener("click", () => go(b.dataset.pfStep)));
      const blocks = c.filter(x => x.block), rest = c.filter(x => !x.block);
      say.textContent = blocks.length ? `${blocks.length === 1 ? "One thing stops" : `${blocks.length} things stop`} the package: ${blocks[0].words}` : rest.length ? `${rest.length} ${rest.length === 1 ? "thing" : "things"} to look at; nothing stops the package.` : "Ready: nothing is left to look at.";
      const make = $("[data-pf-make]", dlg);
      make.setAttribute("aria-disabled", blocks.length ? "true" : "false");
      make.title = blocks.length ? blocks[0].words : "";
      $("[data-pf-back]", dlg).hidden = step === STEPS[0][0];
      $("[data-pf-next]", dlg).hidden = step === STEPS[STEPS.length - 1][0];
    };

    const go = id => { step = id; drawPanel(); drawSteps(); const first = $("input, textarea, select, button", panel); if (first) first.focus({ preventScroll: true }); panel.scrollTop = 0; };

    const field = (path, label, { type = "text", ph = "", wide = false, rows = 0, value, hint = "", attrs = "" } = {}) => {
      const v = value !== undefined ? value : get(D, path);
      const id = `pf-${path.replace(/[^\w]/g, "-")}`;
      const ctl = rows ? `<textarea id="${id}" data-k="${h(path)}" rows="${rows}" placeholder="${h(ph)}"${attrs}>${h(v ?? "")}</textarea>`
        : `<input id="${id}" type="${type}" data-k="${h(path)}" value="${h(v ?? "")}" placeholder="${h(ph)}"${attrs}>`;
      return `<label class="pf-field${wide ? " wide" : ""}" for="${id}"><span>${h(label)}</span>${ctl}${hint ? `<small>${h(hint)}</small>` : ""}</label>`;
    };

    const drawPanel = () => {
      const P = D.project, O = D.office, E = F.existing, ex = P.existing;
      let html = "";
      if (step === "office") {
        html = `<h3>The office</h3><p class="pf-lead">On the cover, the team page and the foot of every left page. One office per browser: what you give here is used for every package you make in it.</p>
          <div class="pf-grid">
            ${field("office.name", "Office name", { ph: "as it appears on your drawings", attrs: ' autocomplete="organization" required' })}
            ${field("office.web", "Web", { ph: "example.ca", type: "url" })}
            ${field("office.address", "Address", { rows: 3, wide: true, ph: "Street, city, postal code" })}
            ${field("office.phone", "Phone", { type: "tel" })}${field("office.email", "Email", { type: "email" })}
            ${field("office.architect", "Architect of record", { ph: myName() || "Name" })}${field("office.registration", "Registration", { ph: "Architect AIBC" })}
            ${field("office.about", "About the office", { rows: 2, wide: true, ph: "A sentence or two for the team page" })}
            <label class="pf-field" for="pf-office-accent"><span>Colour of the cover and dividers</span><span class="pf-colour"><input id="pf-office-accent" type="color" data-k="office.accent" value="${h(/^#[0-9a-f]{6}$/i.test(O.accent || "") ? O.accent : "#2a6fb8")}"><button type="button" class="btn btn-quiet btn-small" data-pf-accent-reset>First Read's blue</button></span></label>
            <div class="pf-field"><span>Logo</span><div class="pf-logo">${O.logo ? `<img src="${h(O.logo)}" alt="The office's logo">` : `<span class="quiet">None: the office's name stands alone.</span>`}
              <label class="btn btn-quiet btn-small pf-file">Choose a file<input type="file" accept="image/png,image/jpeg,image/webp,image/svg+xml" data-pf-logo></label>
              ${O.logo ? `<button type="button" class="btn btn-quiet btn-small" data-pf-logo-clear>Remove</button>` : ""}</div><small>PNG, JPEG, WebP or SVG, kept small in this browser.</small></div>
          </div>`;
      } else if (step === "submission") {
        const kinds = Object.entries(ENQUIRY_KINDS).map(([k, w]) => `<option value="${k}"${k === F.kind ? " selected" : ""}>${h(w)}</option>`).join("");
        html = `<h3>The submission</h3><p class="pf-lead">What the cover, the letter and the route say. A blank prints what the run says (shown faint in each box).</p>
          <div class="pf-grid">
            ${field("project.name", "Project name", { ph: F.address.lots })}
            ${field("project.address", "Address as printed", { ph: F.address.lots })}
            ${field("project.legal", "PID and legal description", { rows: 2, wide: true, ph: legalLook === "busy" ? "Looking it up…" : "PID 000-000-000: Lot 1, Block 2, District Lot 196, Plan 1234" })}
            <div class="pf-field wide pf-legal"><small data-legal-hint aria-live="polite">${h(legalHint())}</small>
              <button type="button" class="btn btn-quiet btn-small" data-legal-look${legalLook === "busy" || String(P.legal || "").trim() ? " hidden" : ""}>Find it in the City's records</button></div>
            ${field("project.heritage", "Heritage status", { wide: true, ph: "e.g. not on the Vancouver Heritage Register, no designation" })}
            <label class="pf-field" for="pf-kind"><span>The enquiry</span><select id="pf-kind" data-k="project.kind">${kinds}</select></label>
            ${field("project.policy", F.route === "rezoning" ? "Enabling policy for the rezoning" : "Policy", { ph: F.policy || (F.route === "rezoning" ? "e.g. the Secured Rental Policy, s.3.2" : "None needed") })}
            ${field("project.issue", "Issue", { type: "number", ph: "1", attrs: ' min="1" step="1"' })}${field("project.date", "Date of issue", { type: "date", ph: todayISO(), value: P.date || "" })}
          </div>
          ${F.approved || F.cd1Lot ? `<h4 class="pf-group">The CD-1</h4><p class="pf-lead">From the CD-1 by-law: the overview reads the proposal against these, not against ${h(F.inForce || "the district before the rezoning")}.</p>
          <div class="pf-grid">
            ${field("project.cd1.bylaw", "By-law number", { ph: "e.g. 13921" })}${field("project.cd1.enacted", "Enacted on", { type: "date" })}
            ${field("project.cd1.fsr", "Floor space ratio, at most", { type: "number", attrs: ' step="0.01" min="0"' })}${field("project.cd1.height_m", "Height, at most (m)", { type: "number", attrs: ' step="0.1" min="0"' })}
            ${field("project.cd1.storeys", "Storeys, at most", { type: "number", attrs: ' step="1" min="0"' })}${field("project.cd1.homes", "Homes", { type: "number", attrs: ' step="1" min="0"' })}
          </div>` : ""}
          <h4 class="pf-group">Contact for this inquiry</h4>
          <div class="pf-grid">${field("project.contact", "Name", { ph: O.architect || myName() || "" })}${field("project.contact_email", "Email", { type: "email", ph: O.email || "" })}${field("project.contact_phone", "Phone", { type: "tel", ph: O.phone || "" })}</div>`;
      } else if (step === "team") {
        const fs = frontOf(run);
        const op = fs.operator && !/^Not named/.test(fs.operator) ? fs.operator.split(";")[0] : "";
        html = `<h3>The team</h3><p class="pf-lead">The Project Team page. The office is there already; add the owner and whoever else is engaged.</p>
          <div class="pf-grid">${field("project.owner", "Owner", { ph: site.owner || "" })}${field("project.owner_contact", "Owner's contact", { ph: "Name, email" })}
            ${field("project.operator", "Operator", { ph: op || "None" })}</div>
          <h4 class="pf-group">Consultants</h4>
          ${P.team.length ? `<table class="pf-team"><thead><tr><th scope="col">Role</th><th scope="col">Firm</th><th scope="col">Name</th><th scope="col">Contact</th><th><span class="sr-only">Remove</span></th></tr></thead><tbody>
            ${P.team.map((t, i) => `<tr><td><input aria-label="Role" data-team="${i}" data-f="role" value="${h(t.role || "")}"></td><td><input aria-label="Firm" data-team="${i}" data-f="firm" value="${h(t.firm || "")}"></td>
              <td><input aria-label="Name" data-team="${i}" data-f="name" value="${h(t.name || "")}"></td><td><input aria-label="Contact" data-team="${i}" data-f="contact" value="${h(t.contact || "")}"></td>
              <td><button type="button" class="btn btn-quiet btn-small" data-team-drop="${i}" aria-label="Remove ${h(t.role || "this row")}">Remove</button></td></tr>`).join("")}</tbody></table>` : `<p class="quiet">None yet. A consultant without a firm or a name is left off the page.</p>`}
          <div class="pf-chips" role="group" aria-label="Add a consultant">${ROLES.filter(r => !P.team.some(t => t.role === r)).map(r => `<button type="button" class="btn btn-quiet btn-small" data-team-add="${h(r)}">+ ${h(r)}</button>`).join("")}
            <button type="button" class="btn btn-quiet btn-small" data-team-add="">+ Another</button></div>`;
      } else if (step === "lot") {
        const seen = [E.count ? `${E.count} building${E.count === 1 ? "" : "s"} on the lot` : "", E.footprint ? `${Math.round(E.footprint)} m² of ground covered` : "", E.height ? `the tallest ${E.height.toFixed(1)} m` : ""].filter(Boolean);
        html = `<h3>The lot today</h3><p class="pf-lead">The Lot Today on the Site Overview. ${seen.length ? `The City's open data shows ${h(seen.join(", "))}; what it cannot say is what the buildings hold.` : "The open data shows no building on the lot."} Staff read tenant protection from the homes and those rented.</p>
          <div class="pf-grid">
            ${field("project.existing.use", "Use today", { ph: E.use || "e.g. two single-family houses", wide: true })}
            ${field("project.existing.buildings", "Buildings", { type: "number", ph: E.count ? String(E.count) : "", attrs: ' min="0" step="1"' })}
            ${field("project.existing.floor_area_m2", "Floor area today (m²)", { type: "number", ph: E.floor ? String(Math.round(E.floor)) : "", attrs: ' min="0"' })}
            ${field("project.existing.homes", "Homes today", { type: "number", attrs: ' min="0" step="1"' })}
            ${field("project.existing.rental", "Of which rented", { type: "number", attrs: ' min="0" step="1"' })}
          </div>`;
      } else if (step === "letter") {
        html = `<h3>The letter</h3><p class="pf-lead">The letter of intent is drafted from the run. Add what only you can say: why this project, here, and the reason for each figure past the zoning.</p>
          ${field("opt.why", "In our words", { rows: 5, wide: true, ph: "The project's purpose, the people it houses, how it fits its street. A blank line starts a new paragraph." })}
          <h4 class="pf-group">${F.variances.length ? "The reason for each variance" : "Variances"}</h4>
          ${F.variances.length ? F.variances.map(v => `<label class="pf-field wide" for="pf-r-${h(v.key).replace(/\W/g, "-")}"><span><b>${h(v.figure)}</b>: ${h(variancePhrase(v))}</span>
              <textarea id="pf-r-${h(v.key).replace(/\W/g, "-")}" rows="2" data-rk="${h(v.key)}" placeholder="Why the proposal needs it, and what it gives the street or the homes">${h(D.opt.rationale[v.key] || "")}</textarea></label>`).join("")
            : `<p class="quiet">No figure goes past a limit as read, so there is nothing to explain.</p>`}`;
      } else if (step === "questions") {
        const qs = D.opt.questions, on = qs.filter(q => q.on).length;
        html = `<h3>Questions for staff</h3><p class="pf-lead">The letter's numbered asks, at most ${MAX_QUESTIONS}. One sentence each, our position and what we ask. Drafted from the variances; the City's open items from the run are offered unticked.</p>
          <p class="pf-count" aria-live="polite">${on} chosen, at most ${MAX_QUESTIONS}</p>
          <ol class="pf-qs">${qs.map((q, i) => `<li class="${q.on ? "on" : ""}"><label class="pf-q-on"><input type="checkbox" data-q-on="${i}"${q.on ? " checked" : ""}><span class="sr-only">Include question ${i + 1}</span></label>
              <textarea rows="2" data-q="${i}" aria-label="Question ${i + 1}">${h(q.text)}</textarea>${q.own ? `<button type="button" class="btn btn-quiet btn-small" data-q-drop="${i}">Remove</button>` : ""}</li>`).join("")}</ol>
          <button type="button" class="btn btn-quiet btn-small" data-q-add>+ A question of our own</button>`;
      } else {
        const c = checks();
        html = `<h3>Check and make</h3><p class="pf-lead">What would weaken the package before it goes to the City. Only a missing office name or an option with no homes stops it; the rest prints as it stands.</p>
          ${c.length ? `<ul class="pf-checks">${c.map(x => `<li class="${x.block ? "block" : "look"}"><span class="pf-mark ${x.block ? "stop" : "needs"}" aria-hidden="true"></span><span>${h(x.words)}</span>${x.step !== "check" ? `<button type="button" class="btn btn-quiet btn-small" data-pf-step-go="${x.step}">Go to ${h(lc(STEPS.find(s => s[0] === x.step)[1]))}</button>` : ""}</li>`).join("")}</ul>`
            : `<p>Nothing is left to look at.</p>`}
          <p class="pf-lead">The package is ${h(sheetsWords(F, run))}, every page an 11 × 17 sheet to print on paper of that size. Read every page before it goes out: the figures are a first read, and the City's own review decides.</p>`;
      }
      panel.innerHTML = html;
      wirePanel();
    };

    const wirePanel = () => {
      $$("[data-k]", panel).forEach(el => el.addEventListener(el.tagName === "SELECT" || el.type === "color" || el.type === "date" ? "change" : "input", () => {
        set(D, el.dataset.k, el.value.trim() === "" ? (el.type === "number" ? null : "") : el.value);
        save(); drawSteps();
      }));
      $$("[data-rk]", panel).forEach(el => el.addEventListener("input", () => { D.opt.rationale[el.dataset.rk] = el.value; save(); drawSteps(); }));
      const reset = $("[data-pf-accent-reset]", panel);
      if (reset) reset.addEventListener("click", () => { D.office.accent = ""; save(); drawPanel(); });
      const logo = $("[data-pf-logo]", panel);
      if (logo) logo.addEventListener("change", async () => {
        const f = logo.files && logo.files[0];
        if (!f) return;
        try { D.office.logo = await logoFrom(f); save(); drawPanel(); setStatus(`The logo is kept in this browser (${f.name}).`, "ok"); }
        catch (e) { setStatus(e.message, "error"); }
      });
      const clr = $("[data-pf-logo-clear]", panel);
      if (clr) clr.addEventListener("click", () => { D.office.logo = ""; save(); drawPanel(); });
      $$("[data-team]", panel).forEach(el => el.addEventListener("input", () => { D.project.team[+el.dataset.team][el.dataset.f] = el.value; save(); drawSteps(); }));
      $$("[data-team-drop]", panel).forEach(b => b.addEventListener("click", () => { D.project.team.splice(+b.dataset.teamDrop, 1); save(); drawPanel(); drawSteps(); }));
      $$("[data-team-add]", panel).forEach(b => b.addEventListener("click", () => {
        D.project.team.push({ role: b.dataset.teamAdd, firm: "", name: "", contact: "" }); save(); drawPanel(); drawSteps();
        const rows = $$(`[data-team="${D.project.team.length - 1}"]`, panel); const to = rows[b.dataset.teamAdd ? 1 : 0]; if (to) to.focus();
      }));
      $$("[data-q]", panel).forEach(el => el.addEventListener("input", () => { D.opt.questions[+el.dataset.q].text = el.value; save(); drawSteps(); }));
      $$("[data-q-on]", panel).forEach(el => el.addEventListener("change", () => {
        const q = D.opt.questions[+el.dataset.qOn];
        if (el.checked && D.opt.questions.filter(x => x.on).length >= MAX_QUESTIONS) { el.checked = false; setStatus(`At most ${MAX_QUESTIONS} questions go in the package: untick one first.`, "info"); return; }
        q.on = el.checked; save(); el.closest("li").classList.toggle("on", q.on);
        $(".pf-count", panel).textContent = `${D.opt.questions.filter(x => x.on).length} chosen, at most ${MAX_QUESTIONS}`; drawSteps();
      }));
      $$("[data-q-drop]", panel).forEach(b => b.addEventListener("click", () => { D.opt.questions.splice(+b.dataset.qDrop, 1); save(); drawPanel(); drawSteps(); }));
      const add = $("[data-q-add]", panel);
      if (add) add.addEventListener("click", () => {
        const full = D.opt.questions.filter(x => x.on).length >= MAX_QUESTIONS;
        D.opt.questions.push({ key: `own-${Date.now()}`, text: "", on: !full, own: true }); save(); drawPanel(); drawSteps();
        const all = $$("[data-q]", panel); all[all.length - 1].focus();
      });
      $$("[data-pf-step-go]", panel).forEach(b => b.addEventListener("click", () => go(b.dataset.pfStepGo)));
      const look = $("[data-legal-look]", panel);
      if (look) look.addEventListener("click", lookLegal);
      const legal = $('[data-k="project.legal"]', panel);
      if (legal) legal.addEventListener("input", refreshLegal);
    };

    // the PID and legal description, found in the City's records when the package has none (the architect checks it
    // against the title; a description typed or edited is theirs and is never replaced)
    let legalLook = "idle";
    function legalHint() {
      const P = D.project, lf = P.legal_from;
      if (legalLook === "busy") return "Looking it up in the City's property tax report…";
      if (lf && lf.source === "city" && String(P.legal || "").trim() === lf.text) return `From the City's property tax report, ${lf.year}; check it against the title before the package goes out.`;
      if (String(P.legal || "").trim()) return "";
      if (legalLook === "none") return "The City's records give no PID for this lot: type it from the title.";
      if (legalLook === "error") return "The City's records could not be reached: type it from the title, or try again.";
      return "";
    }
    function refreshLegal() {
      const ta = $('[data-k="project.legal"]', panel);
      if (ta && document.activeElement !== ta) ta.value = D.project.legal || "";
      const hint = $("[data-legal-hint]", panel);
      if (hint) hint.textContent = legalHint();
      const again = $("[data-legal-look]", panel);
      if (again) again.hidden = legalLook === "busy" || !!String(D.project.legal || "").trim();
    }
    async function lookLegal() {
      legalLook = "busy"; refreshLegal();
      try {
        const got = await cityLegal(site);
        if (got && !String(D.project.legal || "").trim()) {
          D.project.legal = got.text;
          D.project.legal_from = { source: "city", year: got.year, text: got.text, on: todayISO() };
          save();
        }
        legalLook = got ? "done" : "none";
      } catch (e) { legalLook = "error"; }
      if (done) return;
      refreshLegal(); drawSteps();
    }

    $("[data-pf-close]", dlg).addEventListener("click", () => finish(null));
    dlg.addEventListener("cancel", e => { e.preventDefault(); finish(null); });
    $("[data-pf-back]", dlg).addEventListener("click", () => { const i = STEPS.findIndex(s => s[0] === step); if (i > 0) go(STEPS[i - 1][0]); });
    $("[data-pf-next]", dlg).addEventListener("click", () => { const i = STEPS.findIndex(s => s[0] === step); if (i < STEPS.length - 1) go(STEPS[i + 1][0]); });
    $("[data-pf-make]", dlg).addEventListener("click", () => {
      const stop = checks().find(c => c.block);
      if (stop) { say.textContent = stop.words; if (stop.step !== "check") go(stop.step); return; }
      finish(info());
    });
    panel.addEventListener("submit", e => e.preventDefault());
    drawPanel(); drawSteps();
    dlg.showModal();
    $("#pf-title", dlg).focus();
    if (!String(D.project.legal || "").trim()) lookLegal();
  });
}

const lc = s => String(s || "").replace(/^[A-Z](?=[a-z])/, c => c.toLowerCase());
const get = (o, path) => path.split(".").reduce((x, k) => (x == null ? undefined : x[k]), o);
function set(o, path, value) {
  const ks = path.split(".");
  let x = o;
  for (const k of ks.slice(0, -1)) { if (x[k] == null || typeof x[k] !== "object") x[k] = {}; x = x[k]; }
  x[ks[ks.length - 1]] = value;
}

/* A variance in a phrase: what is proposed against what. */
function variancePhrase(v) {
  if (v.kind === "listed") return `not listed in ${v.against}`;
  const n = x => (Number.isInteger(Number(x)) ? String(Number(x)) : String(Math.round(Number(x) * 100) / 100));
  const prop = v.unit === "%" ? `${Math.round(v.proposed * 100)}%` : `${n(v.proposed)}${v.unit ? ` ${v.unit}` : ""}`;
  const lim = Array.isArray(v.limit) ? `the ${v.limit.map(n).join("–")} ${v.unit} benchmark` : v.unit === "%" ? `at most ${Math.round(v.limit * 100)}%`
    : `${v.kind === "minimum" ? "at least" : "at most"} ${n(v.limit)}${v.unit ? ` ${v.unit}` : ""}`;
  return `${prop} proposed against ${lim}${v.against ? ` (${v.against}${v.clause ? `, ${v.clause}` : ""})` : ""}`;
}

/* The questions kept last time against the drafts of this run: a draft's text follows the run unless it was edited,
   a kept draft whose variance has gone is dropped, the architect's own stay, and new drafts join at the end. */
function mergeQuestions(kept, drafts) {
  const byKey = new Map(drafts.map(d => [d.key, d]));
  const out = [];
  for (const q of Array.isArray(kept) ? kept : []) {
    if (q.own) { out.push(q); continue; }
    const d = byKey.get(q.key);
    if (!d) continue;
    out.push({ key: q.key, draft: d.text, text: q.text && q.text !== q.draft ? q.text : d.text, on: !!q.on });
    byKey.delete(q.key);
  }
  for (const d of byKey.values()) out.push({ key: d.key, draft: d.text, text: d.text, on: d.on && out.filter(x => x.on).length < MAX_QUESTIONS });
  return out;
}

/* How long the package runs, in words, for the last step. */
function sheetsWords(F, run) {
  const plans = run.layout && (run.layout.floors || []).length ? " with its floor plans" : "";
  return `a cover and four sections${plans}`;
}

/* A logo kept small: an SVG as it is (up to 300 KB), any other image redrawn at most 900 × 360 px as a PNG. */
async function logoFrom(file) {
  if (file.size > 4e6) throw new Error(`${file.name} is larger than 4 MB: choose a smaller logo.`);
  const url = await new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(String(r.result)); r.onerror = () => no(new Error(`${file.name} could not be read.`)); r.readAsDataURL(file); });
  if (/^data:image\/svg\+xml;base64,/.test(url)) {
    if (url.length > 300000) throw new Error(`${file.name} is a large SVG: save it smaller, or as a PNG.`);
    return url;
  }
  const img = await new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(new Error(`${file.name} is not an image this browser can read.`)); i.src = url; });
  const k = Math.min(1, 900 / img.naturalWidth, 360 / img.naturalHeight);
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.round(img.naturalWidth * k)); c.height = Math.max(1, Math.round(img.naturalHeight * k));
  c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
  return c.toDataURL("image/png");
}
