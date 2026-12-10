/* Small helpers every part of the page uses: DOM lookups, escaping, number formats, the status strip, paths
   into a JSON object, and a few file and clipboard chores. Nothing here knows about sites, options or runs. */

export const $ = (sel, root = document) => root.querySelector(sel);

export const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

export function h(s) {
  return String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

/* The exports' one typeface (10 Dec 2026, Kai: "for all the exports, change the fonts to Helvetica Neue LT family"):
   every PDF, print and file the tool writes is set in it, footers, references and the drawings' labels included. The LT
   family by its Pro and Std names first, then "Helvetica Neue" as this machine's copy and a Mac name it, then Helvetica
   and Arial where it is not installed. Named, never embedded: the LT fonts are licensed, so a reader without them gets
   the nearest. `PRINT_SVG` sets it on the drawings too, whose own font-family attribute a stylesheet outranks. app.css's
   print block and memo.py's memo.html repeat the stack; a test keeps the three equal. */
export const PRINT_FONT = `"Helvetica Neue LT Pro", "Helvetica Neue LT Std", "HelveticaNeueLT Pro", "HelveticaNeueLT Std", "Helvetica Neue", Helvetica, Arial, sans-serif`;
export const PRINT_SVG = `svg, svg text, svg tspan { font-family: ${PRINT_FONT}; }`;

export const STATUS_WORD = { pass: "Pass", conditional: "Conditional", fail: "Fail", uncertain: "Uncertain", not_applicable: "Not applicable", info: "Info" };

export const VERDICT_OUTRIGHT = { no: "Not outright.", yes: "Allowed outright.", "yes, with conditions": "Outright, with conditions.", "not yet confirmed": "Outright: not yet confirmed.", "not assessed": "Outright: not assessed." };

/* The six statuses in plain words, for a reader who has not met them (a homeowner; roles.js sets data-plain on <html>).
   The mark and the colour are the status's own either way; the status's word stays in the title. */
export const PLAIN_STATUS_WORD = { pass: "Within the rules", conditional: "Needs an approval", fail: "Not as drawn",
  uncertain: "Ask someone", not_applicable: "Does not apply", info: "For your information" };
const plainWords = () => typeof document !== "undefined" && document.documentElement.dataset.plain === "1";

export function pill(status) {
  const word = STATUS_WORD[status] || status;
  if (plainWords() && PLAIN_STATUS_WORD[status]) return `<span class="pill pill-${h(status)}" title="${h(word)}">${h(PLAIN_STATUS_WORD[status])}</span>`;
  return `<span class="pill pill-${h(status)}">${h(word)}</span>`;
}

/* A verdict in its own words with the status's mark before it (the Marked Word Rule, 26 Nov 2026: the ask's answers,
   answer 1's routes, a source's status and an operator's check printed coloured words with no mark). `status` is one
   of the six; an empty one is the not-applicable mark. */
export function marked(status, words) {
  const s = ["pass", "conditional", "fail", "uncertain", "info"].includes(status) ? status : "na";
  return `<span class="mw mw-${s}">${h(words)}</span>`;
}

/* A small (i) beside a question that says more on hover, on focus, or on a press for touch (9 Dec 2026, Kai: the
   group's legal forms "have a little icon they can hover over/ learn more about"). `body` is HTML the caller has
   escaped. One handler on the document, wired on the first tip drawn, opens and closes every tip: a press toggles it,
   a press elsewhere or Esc puts it away (Esc also quiets the hover until the pointer or the focus leaves). */
export function infoTip(id, label, body) {
  wireInfoTips();
  return `<span class="info-wrap"><button type="button" class="info-tip" aria-expanded="false" aria-controls="${h(id)}" aria-label="${h(label)}">i</button><span class="info-pop" id="${h(id)}" role="note">${body}</span></span>`;
}

let tipsWired = false;
function wireInfoTips() {
  if (tipsWired || typeof document === "undefined") return;
  tipsWired = true;
  const open = () => document.querySelectorAll('.info-tip[aria-expanded="true"]');
  document.addEventListener("click", e => {
    const b = e.target.closest ? e.target.closest(".info-tip") : null;
    if (e.target.closest && e.target.closest(".info-pop")) return;
    open().forEach(x => { if (x !== b) x.setAttribute("aria-expanded", "false"); });
    if (b) { b.parentElement.removeAttribute("data-quiet"); b.setAttribute("aria-expanded", String(b.getAttribute("aria-expanded") !== "true")); }
  });
  document.addEventListener("keydown", e => {
    if (e.key !== "Escape") return;
    open().forEach(x => x.setAttribute("aria-expanded", "false"));
    const w = document.activeElement && document.activeElement.closest ? document.activeElement.closest(".info-wrap") : null;
    document.querySelectorAll(".info-wrap:hover").forEach(x => x.setAttribute("data-quiet", ""));
    if (w) w.setAttribute("data-quiet", "");
  });
  for (const ev of ["mouseleave", "focusout"]) document.addEventListener(ev, e => {
    const w = e.target && e.target.closest ? e.target.closest(".info-wrap") : null;
    if (w && (ev === "focusout" || e.target === w)) w.removeAttribute("data-quiet");
  }, true);
}

/* A revision mark, the drafting way: a delta with its letter, beside whatever a comparison changed. */
export const REV = `<svg class="rev" viewBox="0 0 16 14" aria-hidden="true"><path d="M8 1.2 15 12.8H1Z"/><text x="8" y="11.2" text-anchor="middle">A</text></svg><span class="sr-only">(revised)</span>`;

/* Scrolls follow the reader's motion setting. */
export function scrollBehavior() { return reducedMotion() ? "auto" : "smooth"; }

export function cap(s) { s = String(s || ""); return s.charAt(0).toUpperCase() + s.slice(1); }

/* The status a verdict word stands for, so a card can wear its colour. */
const VERDICT_STATUS = { no: "fail", yes: "pass", "yes, with conditions": "conditional", "not yet confirmed": "uncertain", "not assessed": "uncertain", approved: "pass" };

export function verdictStatus(word) { return VERDICT_STATUS[word] || ""; }

/* The floor area and FSR every screen prints (8 Dec 2026, an architects' panel: the title block, the plain summary, Side
   by side and the enquiry each divided the option's floor area by the lot, while the ledger counted a building kept
   and the drawings drew another floor area). The proposed mass's figures as the engine draws them (its FSR counts a
   building kept, as the FSR check does), else the FSR the ledger checked, else the option's floor area with no FSR:
   {gfa, fsr, kept, asked}, `asked` the option's figure where the mass draws another. Nothing is worked out here. */
export function floorOf(ledger, massing) {
  const opt = (ledger && ledger.inputs && ledger.inputs.option) || {};
  const pm = massing && (massing.masses || []).find(x => x.name === "proposed");
  if (pm && Number(pm.gfa_m2) > 0) {
    return { gfa: Number(pm.gfa_m2), fsr: pm.fsr != null ? Number(pm.fsr) : null, kept: Number(pm.kept_floor_m2) || 0, asked: pm.gfa_asked_m2 != null ? Number(pm.gfa_asked_m2) : null };
  }
  const row = ((ledger && ledger.results) || []).find(r => r.check === "district_outright_fsr" && r.status !== "not_applicable" && r.values && r.values.fsr != null);
  return { gfa: opt.gfa_m2 != null ? Number(opt.gfa_m2) : null, fsr: row ? Number(row.values.fsr) : null, kept: 0, asked: null };
}

export function fmtNum(x) {
  if (typeof x === "number") {
    if (Number.isInteger(x)) return x.toLocaleString("en-CA");
    return x.toLocaleString("en-CA", { maximumFractionDigits: 3 });
  }
  return String(x);
}

export function fmtValues(v) {
  const bits = [];
  for (const [k, x] of Object.entries(v || {})) {
    if (x === null || x === undefined || typeof x === "object") continue;
    bits.push(paramWords(k, x));
  }
  return bits.join("; ");
}

/* A rule parameter in words: the key without the file's unit suffix, the figure with its unit, an id as written
   (17 Nov 2026: "rate pct 6.19", "max loan cad: 250,000", "floor area m2: 150", "product id 18,100,289"). Pure. */
export function paramWords(k, x) {
  let key = String(k);
  if (typeof x === "boolean") return `${keyWords(key)}: ${x ? "yes" : "no"}`;
  if (typeof x !== "number") return `${keyWords(key)}: ${String(x)}`;
  // an identifier is a label, never a quantity
  if (/(^|_)(id|vector|table|series|coordinate|code)$/.test(key)) return `${keyWords(key)}: ${String(x)}`;
  let shown;
  if (/_cad(_\d{4}(_\d{2})?)?$/.test(key)) { key = key.replace(/_cad(_\d{4}(_\d{2})?)?$/, ""); shown = `$${fmtNum(Math.round(x * 100) / 100)}`; }
  else if (/_pct$/.test(key)) { key = key.replace(/_pct$/, ""); shown = `${fmtNum(x)}%`; }
  // the unit token moves to the figure wherever it sits in the key (17 Nov 2026: "maximum height m outright: 10.7")
  else if (/_m2(_|$)/.test(key)) { key = key.replace(/_m2(?=_|$)/, ""); shown = `${fmtNum(x)} m²`; }
  else if (/_m(_|$)/.test(key)) { key = key.replace(/_m(?=_|$)/, ""); shown = `${fmtNum(x)} m`; }
  else if (/(share|rate)(_of_\w+)?$/.test(key) && x > 0 && x < 1) shown = `${fmtNum(Math.round(x * 1000) / 10)}%`;
  else shown = fmtNum(x);
  return `${keyWords(key)}: ${shown}`;
}

/* A parameter key in words: max and min in full, m2 as m², a bare unit token in brackets ("height (m) outright"). */
export function keyWords(k) {
  return String(k).replace(/_m_/g, " (m) ").replace(/_m$/, " (m)").replace(/_/g, " ").replace(/\bmax\b/g, "maximum").replace(/\bmin\b/g, "minimum").replace(/\bm2\b/g, "m²").replace(/\bpct\b/g, "%").replace(/\brgi\b/g, "RGI").replace(/\bchf\b/g, "CHF");
}

/* Lead sentence in ink, the rest in grey. */
export function leadCont(text) {
  const t = String(text || "");
  const m = t.match(/^(.+?[.;:])\s+(.+)$/s);
  if (!m) return `<span class="lead">${h(t)}</span>`;
  return `<span class="lead">${h(m[1])}</span> <span class="cont">${h(m[2])}</span>`;
}

/* A finding that opens with the program's name already printed in its title ("BC Builds: fit cannot…" under
   "BC Builds: eligibility…") drops the repeat. */
export function withoutRepeat(title, finding) {
  const m = String(finding || "").match(/^([^:;.]{3,60}):\s+(.+)$/s);
  if (!m || !String(title || "").toLowerCase().includes(m[1].toLowerCase())) return finding;
  return cap(m[2]);
}

export function sourceLink(src) {
  if (!src || (!src.title && !src.url)) return "";
  const label = (src.title || src.url) + (src.section ? `, ${src.section}` : "");
  if (src.url) return `<a href="${h(src.url)}" target="_blank" rel="noopener">${h(label)}</a>${unverifiedTag(src)}`;
  return h(label) + unverifiedTag(src);
}

/* A rule whose figures were entered from recollection and not read from the document says so wherever it is cited
   (16 Nov 2026: the district schedules seeded that day, the building code's exit clauses). */
export function unverifiedTag(src) {
  return src && src.verified === false ? ` <span class="unverified" title="${h(src.verify || "Entered from memory, not read from the document; confirm before relying on it")}">unverified</span>` : "";
}

/* One line of feedback for every action, in the status strip under the steps: info, ok, error or busy. */
export function setStatus(msg, kind = "info") {
  const s = $("#status");
  $("#status-text", s).textContent = msg;
  s.className = "strip " + (kind === "info" ? "" : kind);
}

export function toast(msg, isError = false) { setStatus(msg, isError ? "error" : "ok"); }

export function getPath(obj, path) {
  return path.split(".").reduce((o, k) => (o == null ? undefined : o[k]), obj);
}

export function setPath(obj, path, value) {
  const keys = path.split(".");
  let o = obj;
  for (let i = 0; i < keys.length - 1; i++) {
    if (o[keys[i]] == null || typeof o[keys[i]] !== "object") o[keys[i]] = {};
    o = o[keys[i]];
  }
  o[keys[keys.length - 1]] = value;
}

export function todayISO() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export async function fetchJSON(rel, optional = false) {
  const r = await fetch(rel, { cache: "no-cache" });
  if (!r.ok) { if (optional && r.status === 404) return null; throw new Error(`${r.status} for ${rel}`); }
  return r.json();
}

export async function fetchText(rel, optional = false) {
  const r = await fetch(rel, { cache: "no-cache" });
  if (!r.ok) { if (optional && r.status === 404) return null; throw new Error(`${r.status} for ${rel}`); }
  return r.text();
}

export function blobUrl(text, type) {
  return URL.createObjectURL(new Blob([text], { type }));
}

export function downloadJSON(obj, name) {
  const a = document.createElement("a");
  a.href = blobUrl(JSON.stringify(obj, null, 2) + "\n", "application/json");
  a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
}

export function reducedMotion() {
  return window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

export async function copyText(text) {
  try { await navigator.clipboard.writeText(text); toast("Copied."); }
  catch (e) {
    const ta = document.createElement("textarea"); ta.value = text; document.body.appendChild(ta); ta.select();
    try { document.execCommand("copy"); toast("Copied."); } catch (e2) { toast("Could not copy; select it by hand.", true); }
    ta.remove();
  }
}
