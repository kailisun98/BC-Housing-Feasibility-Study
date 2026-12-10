/* The guided sheet's explanations folded (9 Dec 2026, Kai: "there is tooooooo much text in the sidebar. collapse or hide
   text where applicable. follow best ux ui practices"). Progressive disclosure, run on the sheet and the inputs rail
   each time they are drawn, so every step's renderer (architect.js, r11.js, coop-sheet.js, route-stage.js askTable)
   keeps writing its words where they belong and this decides what shows:

   - a field's explanation (a long `.arch-note` or `p.help` under its control, a question's "why" in the ask table, a
     long reason beside a site fact or a building's figure) folds behind an (i) beside its label: a disclosure button
     (aria-expanded, aria-controls) that opens the words in place under the label. The words stay in the DOM where they
     were, so an input's aria-describedby still reads them;
   - a long paragraph with no label to hang an (i) on shows two lines, with "More";
   - "Left to confirm" folds to one line that counts its questions and how many are answered;
   - never folded: a warning, an error, a live status line, and words that hold a button or a field.

   What a person opened stays open when the sheet is drawn again (an answer redraws the whole sheet). */

const LONG = 60;          // characters: an explanation longer than this folds behind its (i)
const CLAMP = 120;        // a paragraph with no label longer than this shows two lines and "More"
const opened = new Set(); // what a person opened, by its label's words
let seq = 0;
let wired = false;

const words = el => (el ? el.textContent.replace(/\s+/g, " ").trim() : "");
const holdsControl = el => !!el.querySelector("button, input, select, textarea");
const isWarning = el => el.matches(".warn-text, .pl-warn, .field-err, [role=status], [role=alert], [aria-live]") || !!el.querySelector(".warn-text");
const foldable = (el, min = LONG) => !!el && !el.classList.contains("fold-note") && !isWarning(el) && !holdsControl(el) && words(el).length > min;

function wire() {
  if (wired || typeof document === "undefined") return;
  wired = true;
  document.addEventListener("click", e => {
    const b = e.target.closest ? e.target.closest(".fold-tip, .fold-more") : null;
    if (!b) return;
    const note = document.getElementById(b.getAttribute("aria-controls"));
    if (!note) return;
    const open = b.getAttribute("aria-expanded") !== "true";
    b.setAttribute("aria-expanded", String(open));
    note.classList.toggle("is-open", open);
    if (b.classList.contains("fold-more")) b.textContent = open ? "Less" : "More";
    const key = b.dataset.foldKey;
    if (key) { if (open) opened.add(key); else opened.delete(key); }
  });
}

const idOf = el => el.id || (el.id = `fold-n-${++seq}`);

/* The (i) for `notes` beside `label`: the notes are hidden until it is pressed. `inside` puts the button inside the label
   element (a legend, a heading, a table's row head), else the label and the button share a row. */
function tipFor(label, notes, about, inside) {
  if (!label || !notes.length) return;
  const key = `tip|${about}`;
  const isOpen = opened.has(key);
  notes.forEach(n => { n.classList.add("fold-note"); n.classList.toggle("is-open", isOpen); idOf(n); });
  const b = document.createElement("button");
  b.type = "button";
  b.className = "fold-tip";
  b.textContent = "i";
  b.dataset.foldKey = key;
  b.setAttribute("aria-expanded", String(isOpen));
  b.setAttribute("aria-controls", notes.map(idOf).join(" "));
  b.setAttribute("aria-label", inside ? "Explain" : `More about: ${about}`);
  b.title = "What this means";
  if (inside) { label.append(" ", b); return; }
  const row = document.createElement("span");
  row.className = "arch-label-row fold-row";
  label.replaceWith(row);
  row.append(label, b);
}

/* A <label> that wraps its whole field (the money's rows) cannot hold a button: its words become a label of their own. */
function unwrapLabel(field) {
  if (field.tagName !== "LABEL") return field;
  const box = document.createElement("div");
  box.className = field.className;
  const word = field.querySelector(":scope > .arch-label");
  if (word) {
    const lab = document.createElement("label");
    lab.className = "arch-label";
    lab.htmlFor = field.htmlFor;
    lab.textContent = word.textContent;
    word.replaceWith(lab);
  }
  while (field.firstChild) box.appendChild(field.firstChild);
  field.replaceWith(box);
  return box;
}

function foldFields(root) {
  root.querySelectorAll(".arch-field, .coop-q").forEach(f0 => {
    if (f0.closest(".arch-yard, .arch-mix")) return;
    const notes = [...f0.querySelectorAll(":scope > .arch-note, :scope > p.help")].filter(n => foldable(n));
    if (!notes.length) return;
    const f = unwrapLabel(f0);
    const existing = f.querySelector(":scope > .arch-label-row");
    const label = f.querySelector(":scope > .arch-label-row > label, :scope > .arch-label-row > .arch-label, :scope > label, :scope > .arch-label, :scope > legend");
    if (!label) return;
    const pop = existing && existing.querySelector(".info-pop");
    if (pop) {
      // a label that already has an (i) (the group's legal forms): the explanation opens its card, one (i) to a label
      notes.forEach(n => n.classList.add("in-pop"));
      pop.prepend(...notes);
      return;
    }
    tipFor(label, notes, words(label), label.tagName === "LEGEND");
  });
  // a checkbox's description inside its label (the co-op programs): moved after the label, behind an (i)
  root.querySelectorAll("label.coop-pick").forEach(l => {
    const n = l.querySelector(".arch-note");
    if (!foldable(n, 20)) return;
    const row = document.createElement("div");
    row.className = "fold-pick";
    l.replaceWith(row);
    row.append(l);
    const b = l.querySelector("b");
    row.append(n);
    const anchor = document.createElement("span");
    l.after(anchor);
    tipFor(anchor, [n], words(b) || words(l), true);
    anchor.replaceWith(...anchor.childNodes);
  });
}

/* The ask table's questions: the "why" and "find it in" behind an (i) beside the question; who answers joins it where the
   cell holds no control (an architect's sheet has no such cell). */
function foldQuestions(root) {
  root.querySelectorAll(".ask-table tbody tr").forEach(tr => {
    const th = tr.querySelector("th[scope=row]");
    if (!th) return;
    const label = th.querySelector("span[id^='ask-']");
    const why = th.querySelector(".ask-why");
    const who = tr.querySelector("td.ask-who");
    if (who && !holdsControl(who) && words(who) && why) {
      why.append(" ", Object.assign(document.createElement("span"), { className: "ask-who-said", textContent: `Who answers: ${words(who)}.` }));
      who.classList.add("folded-who");
    }
    if (label && why && foldable(why, 0)) tipFor(label, [why], words(label), false);
  });
  root.querySelectorAll(".arch-qs").forEach(box => {
    if (box.closest("details.qs-fold")) return;
    const head = box.querySelector(":scope > .pl-sub");
    const rows = [...box.querySelectorAll(".ask-table tbody tr")].filter(tr => tr.querySelector("th[scope=row]"));
    if (!head || !rows.length) return;
    const answered = rows.filter(tr => tr.querySelector("[role=radio][aria-checked=true]:not(.unsure)")
      || [...tr.querySelectorAll("select, input")].some(c => c.value !== "" && c.value != null)).length;
    box.querySelectorAll(".ask-lead").forEach(p => p.remove());
    const d = document.createElement("details");
    d.className = "qs-fold";
    const key = `qs|${words(head)}`;
    d.open = opened.has(key);
    d.addEventListener("toggle", () => { if (d.open) opened.add(key); else opened.delete(key); });
    const s = document.createElement("summary");
    s.innerHTML = `<span class="qs-t"></span><span class="qs-n"></span>`;
    s.firstChild.textContent = words(head);
    s.lastChild.textContent = `${rows.length} question${rows.length === 1 ? "" : "s"} · ${answered} answered · Not sure is fine`;
    head.remove();
    d.append(s, ...box.childNodes);
    box.append(d);
  });
}

/* A site fact or a building's figure: the value stays, its long reason folds behind an (i) after it. */
function foldFacts(root) {
  root.querySelectorAll(".arch-facts dd, .arch-derived dd").forEach(dd => {
    const dt = dd.parentElement && dd.parentElement.querySelector(":scope > dt");
    const notes = [...dd.querySelectorAll(":scope > .cont, :scope > .arch-why")].filter(n => foldable(n));
    if (notes.length) {
      const anchor = document.createElement("span");
      const lead = dd.querySelector(":scope > b");
      if (lead) lead.after(anchor); else dd.prepend(anchor);
      tipFor(anchor, notes, `${words(dt)} ${words(lead)}`.trim(), true);
      anchor.replaceWith(...anchor.childNodes);
    }
    // a paragraph under a figure (the shared spaces' starting list, what a mix is worked out on): behind an (i) on its term
    const paras = [...dd.querySelectorAll(":scope > p.help, :scope > p.arch-note")].filter(n => foldable(n));
    if (paras.length && dt) tipFor(dt, paras, words(dt), true);
  });
}

/* A paragraph under a section's heading explains the section: it folds behind an (i) in the heading. Any other long
   paragraph shows two lines and "More". */
function foldParagraphs(root) {
  root.querySelectorAll(".pl-sub").forEach(hd => {
    const notes = [];
    for (let n = hd.nextElementSibling; n && n.matches("p.help, p.arch-note"); n = n.nextElementSibling) if (foldable(n)) notes.push(n);
    if (notes.length) tipFor(hd, notes, words(hd), true);
  });
  root.querySelectorAll(":is(.arch-step-body, .arch-group-body) > :is(p.help, p.arch-note, p.pl-fine)").forEach(p => {
    if (!foldable(p, CLAMP) || p.classList.contains("fold-clamp")) return;
    const key = `more|${words(p).slice(0, 40)}`;
    const isOpen = opened.has(key);
    p.classList.add("fold-clamp");
    p.classList.toggle("is-open", isOpen);
    const b = document.createElement("button");
    b.type = "button";
    b.className = "linkish fold-more";
    b.textContent = isOpen ? "Less" : "More";
    b.dataset.foldKey = key;
    b.setAttribute("aria-expanded", String(isOpen));
    b.setAttribute("aria-controls", idOf(p));
    p.after(b);
  });
}

export function foldHelp(root) {
  if (!root) return;
  wire();
  foldFields(root);
  foldQuestions(root);
  foldFacts(root);
  foldParagraphs(root);
}
