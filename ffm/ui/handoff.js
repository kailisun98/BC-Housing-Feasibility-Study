/* Handing a run on (30 Nov 2026, the generalist plan's WP1 and the review loop of WP9): the package, one file that
   carries the site, the option, the program as schedule rows and the blocks from the person who made the run to the
   person who works on it next. Download writes it for the memo on screen (the engine builds it, ffm/package.py);
   Open takes one someone handed over and sets its site and option as the page's own, unsaved, with who sent it said in
   the status line and kept on the site card. Nothing is run by opening: the next run reads today's rules, and the
   package's own stamp is shown beside it so a rule change since is visible. */

import { $, h, setStatus, toast, todayISO } from "./core/util.js";
import { guide, state } from "./core/state.js";
import { postJSON } from "./core/api.js";
import { OPTION_FIELDS, SITE_FIELDS } from "./fields.js";
import { refreshSummary, renderForm, setRailTab } from "./schedule.js";
import { blankOption, blankSite, markStale, onOptionChange, onSiteChange } from "./files.js";
import { fillRunSelects, loadRuns, rev } from "./runs.js";
import { dateWords } from "./memo/memo.js";
import { renderGuide } from "./route-stage.js";
import { myName } from "./issue.js";
import { currentRole, ROLES } from "./roles.js";
import { openSent, sentFromFile } from "./send.js";

const SCHEMA = "first-read.package/1";

/* Who a package came from, in a sentence: "From Sam (developer), R1, 29 Nov 2026". Empty for none. */
export function packageFromWords(made, run) {
  if (!made && !run) return "";
  const m = made || {}, role = m.role && ROLES[m.role] ? ROLES[m.role].label.toLowerCase() : (m.role || "");
  const who = m.by ? `${m.by}${role ? ` (${role})` : ""}` : role ? `a ${role}` : "someone who did not give a name";
  const bits = [m.revision, m.on ? dateWords(m.on) : null].filter(Boolean).join(", ");
  return `From ${who}${bits ? `, ${bits}` : ""}${run && run.as_of ? `; its run read the rules as of ${dateWords(run.as_of)}` : ""}`;
}

/* The package for the memo on screen, as a file. */
export async function downloadPackage() {
  const run = state.run;
  if (!run || !run.ledger) { toast("Run the rules first: a package carries a run.", true); return; }
  const role = currentRole();
  const made = { by: myName() || null, role: role || state.mode, to: null, on: todayISO(), revision: rev(run.run_id), note: null };
  try {
    const pkg = await postJSON("/api/package", { ledger: run.ledger, massing: run.massing || null, layout: run.layout || null, proforma: run.proforma || null, made });
    const a = document.createElement("a");
    const url = URL.createObjectURL(new Blob([JSON.stringify(pkg, null, 2)], { type: "application/json" }));
    a.href = url;
    a.download = `${run.run_id.replace("/", "_")}_package.json`;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
    setStatus(`The package for ${rev(run.run_id)} is downloaded: ${pkg.schedule.length} schedule rows and ${pkg.blocks.length} blocks, each block naming its row. An architect opens it here with Open a package, or in Revit with revit/first_read_package_pyrevit.py.`, "ok");
  } catch (e) {
    toast(`The package was not written: ${e.message}`, true);
  }
}

/* What stops a file from being opened as a package, in words; "" for one that can be (as package.check). */
export function packageProblem(pkg) {
  if (!pkg || typeof pkg !== "object" || Array.isArray(pkg)) return "The file is not a First Read package.";
  if (pkg.schema !== SCHEMA) return `The file says it is ${pkg.schema ? `"${pkg.schema}"` : "of no kind"}; this page opens "${SCHEMA}".`;
  if (!pkg.site || typeof pkg.site !== "object" || !Object.keys(pkg.site).length) return "The package carries no site.";
  if (!pkg.option || typeof pkg.option !== "object") return "The package carries no option.";
  return "";
}

/* Opens a package someone handed over: its site and option become the page's, unsaved. */
export async function openPackage(pkg) {
  const problem = packageProblem(pkg);
  if (problem) { toast(problem, true); setStatus(problem, "error"); return false; }
  if ((state.siteDirty || state.optionDirty) && state.site && !confirm("Open the package? The unsaved edits to the site and option on screen will be lost.")) return false;
  state.siteId = null; state.optionId = null;
  state.site = Object.assign(blankSite(), pkg.site);
  state.option = Object.assign(blankOption(state.site.id), pkg.option);
  state.siteDirty = true; state.optionDirty = true;
  state.run = null;
  guide.package = { made: pkg.made || null, run: pkg.run || null, open_items: (pkg.open_items || []).length, schedule: (pkg.schedule || []).length, blocks: (pkg.blocks || []).length };
  guide.lookup = null; guide.changing = false; guide.reading = null; guide.suggestion = null; guide.suggestionUsed = true;
  guide.programs = Array.isArray(state.option.target_programs) ? state.option.target_programs.slice() : null;
  guide.step = 3;
  $("#site-select").value = "__new__";
  renderForm($("#site-form"), SITE_FIELDS, state.site, onSiteChange);
  renderForm($("#option-form"), OPTION_FIELDS, state.option, onOptionChange);
  $("#site-dirty").hidden = false;
  refreshSummary("site"); refreshSummary("option");
  await loadRuns().catch(() => { /* a site with no runs here yet */ });
  fillRunSelects();
  markStale();
  if (state.mode === "architect") setRailTab("option");
  renderGuide();
  const from = packageFromWords(pkg.made, pkg.run);
  setStatus(`Opened the package for ${state.site.address || state.site.id}. ${from}. Nothing was retyped; Run the rules reads it under the rules as of the date in the top bar${pkg.run && pkg.run.stamp ? ` (its own run was stamped ${pkg.run.stamp})` : ""}.`, "ok");
  return true;
}

/* A line for the site card and the Site schedule while a package is the source of what is on screen. */
export function packageNote() {
  const p = guide.package;
  if (!p) return "";
  return `<p class="package-note"><b>Opened from a package.</b> ${h(packageFromWords(p.made, p.run))}. It carried ${p.schedule} schedule row${p.schedule === 1 ? "" : "s"}, ${p.blocks} block${p.blocks === 1 ? "" : "s"} and ${p.open_items} open item${p.open_items === 1 ? "" : "s"}.</p>`;
}

export function wireHandoff() {
  const input = $("#package-file");
  const pick = () => { if (input) { input.value = ""; input.click(); } };
  const open = $("#open-package");
  if (open) open.addEventListener("click", pick);
  document.addEventListener("click", e => { if (e.target.closest && e.target.closest("[data-open-package]")) pick(); });
  if (input) input.addEventListener("change", async () => {
    const f = input.files && input.files[0];
    if (!f) return;
    const text = await f.text();
    // a memo someone sent (a .firstread file, send.js) opens as they sent it; anything else is read as a package
    const sent = await sentFromFile(text);
    if (sent) { await openSent(sent, { source: "file" }); return; }
    let pkg = null;
    try { pkg = JSON.parse(text); } catch (e) { toast(`${f.name} is neither a memo someone sent from First Read nor a package.`, true); return; }
    await openPackage(pkg);
    const note = $("#package-open-note");
    if (note) note.innerHTML = packageNote();
  });
  const dl = $("#dl-package");
  if (dl) dl.addEventListener("click", downloadPackage);
}
