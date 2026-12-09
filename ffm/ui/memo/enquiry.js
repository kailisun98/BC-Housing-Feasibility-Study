/* The enquiry sheet for the City (5 Dec 2026, the wish list's piece 6: "a pre-application enquiry sheet for the City").
   One portrait page made from the memo on screen: the site and what is proposed; the open items City staff answer,
   each with what the memo reads meanwhile and room for staff's answer, their role and the date (never a name); the site
   questions the record leaves open that staff can settle; and what staff have already said. The browser's own print,
   so "Save as PDF" makes the file, as the planner's page does. Nothing is sent anywhere. Imports nothing from memo.js
   (memo.js wires the button). */

import { cap, floorOf, fmtNum, getPath, h, setStatus } from "../core/util.js";
import { ANSWERS, districtOf, optWord } from "../fields.js";
import { sentence } from "./lanes.js";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const dayWords = iso => {
  const m = /^(\d{4})-(\d\d)-(\d\d)/.exec(String(iso || ""));
  return m ? `${Number(m[3])} ${MONTHS[Number(m[2]) - 1]} ${m[1]}` : String(iso || "");
};
const unitsOf = opt => Object.values((opt && opt.units) || {}).reduce((a, b) => a + (Number(b) || 0), 0);
const blank = word => `<span class="enq-blank"><span class="enq-k">${h(word)}</span><span class="enq-line" aria-hidden="true"></span></span>`;

/* The questions the site record leaves open that City staff can settle: the asks marked `staff`, on the site, with no
   answer, where they are asked at all. */
export function openSiteQuestions(site) {
  const s = site || {};
  return Object.entries(ANSWERS).filter(([k, a]) => {
    if (!a.staff || a.on !== "site") return false;
    const v = getPath(s, k);
    if (v !== null && v !== undefined && v !== "") return false;
    try { return !a.when || a.when(s, key => getPath(s, key)); } catch { return false; }
  }).map(([k, a]) => ({ key: k, q: a.label }));
}

/* What is proposed, in a few lines a planner reads at the counter. */
function proposed(L, massing) {
  const site = L.inputs.site || {}, opt = L.inputs.option || {};
  // the floor area as drawn and its FSR as the engine counts it, a building kept included (core/util.js floorOf)
  const F = floorOf(L, massing);
  const homes = unitsOf(opt), area = Number(site.site_area_m2) || 0, gfa = Number(F.gfa) || 0;
  const rows = [
    ["Option", opt.name || opt.id || ""],
    ["Homes", homes ? fmtNum(homes) : ""],
    ["Housing", [opt.housing_type ? optWord("option", "housing_type", opt.housing_type) : "", opt.tenure ? optWord("option", "tenure", opt.tenure) : ""].filter(Boolean).join(", ")],
    ["Floor area", gfa ? `${fmtNum(Math.round(gfa))} m²${F.fsr != null ? ` · FSR ${F.fsr.toFixed(2)}${area ? ` on a ${fmtNum(Math.round(area))} m² lot` : ""}${F.kept ? `, with the ${fmtNum(Math.round(F.kept))} m² kept` : ""}` : ""}` : ""],
    ["Height", [opt.storeys ? `${opt.storeys} storeys` : "", opt.height_m ? `${Number(opt.height_m).toFixed(1)} m` : ""].filter(Boolean).join(", ")],
    ["Route", opt.rezoning_approved_on ? `rezoning approved ${dayWords(opt.rezoning_approved_on)}` : (opt.rezoning_path || (opt.approval_route ? optWord("option", "approval_route", opt.approval_route) : ""))],
  ].filter(([, v]) => v);
  return `<dl class="enq-facts">${rows.map(([k, v]) => `<div><dt>${h(k)}</dt><dd>${h(String(v))}</dd></div>`).join("")}</dl>`;
}

export function enquiryHtml(run, refOf = () => "") {
  const L = run.ledger, site = L.inputs.site || {};
  const ans = L.summary.answers || {};
  const toCity = (ans.unsure || []).filter(u => u.answered_by === "city");
  const asks = openSiteQuestions(site);
  const said = (ans.staff_said || []).filter(s => s.current);
  const address = (site.address || site.id || "the site").replace(/, Vancouver, BC$/i, "");
  const district = districtOf(site) || "district not recorded";
  const lot = site.site_area_m2 ? `${fmtNum(Math.round(site.site_area_m2))} m²${site.frontage_m ? `, ${Number(site.frontage_m).toFixed(1)} m frontage` : ""}` : "";
  let n = 0;
  const q = (title, body) => `<li class="enq-q"><p class="enq-qh"><b>${++n}.</b> ${title}</p>${body}
    <div class="enq-answer">${blank("Staff's answer")}${blank("Role (not a name)")}${blank("Date")}</div></li>`;
  return `<article class="enq" aria-label="Enquiry for the City of Vancouver">
    <header class="enq-head">
      <p class="enq-kicker">Enquiry for the City of Vancouver · pre-application</p>
      <h1>${h(address)}</h1>
      <p class="enq-sub">${h(district)}${lot ? ` · ${h(lot)}` : ""} · rules as of ${h(dayWords(run.as_of))}</p>
    </header>
    <section><h2>What is proposed</h2>${proposed(L, run.massing)}</section>
    ${toCity.length ? `<section><h2>Questions for City staff</h2>
      <p class="enq-note">Each is an open item in the memo. Under it, what the memo reads meanwhile.</p>
      <ol class="enq-list">${toCity.map(u => q(`${refOf(u.rule_id) ? `<span class="enq-ref">${h(refOf(u.rule_id))}</span> ` : ""}${h(u.title)}`,
        `${u.finding ? `<p class="enq-meanwhile"><span class="enq-k">The memo reads</span> ${h(u.finding)}</p>` : ""}${u.contact ? `<p class="enq-who"><span class="enq-k">Who answers</span> ${h(cap(u.contact))}</p>` : ""}`)).join("")}</ol></section>` : ""}
    ${asks.length ? `<section><h2>About the site</h2>
      <p class="enq-note">The site record leaves these open; the memo reads each as not yet known.</p>
      <ol class="enq-list" start="${n + 1}">${asks.map(a => q(h(a.q), "")).join("")}</ol></section>` : ""}
    ${said.length ? `<section><h2>Already said by City staff</h2><ul class="enq-said">${said.map(s => `<li>${h(sentence(s.line))}</li>`).join("")}</ul></section>` : ""}
    ${!toCity.length && !asks.length ? `<p class="enq-note">No open item in this memo waits on City staff.</p>` : ""}
    <footer class="enq-foot">Prepared with First Read from the memo of ${h(dayWords(run.as_of))}. Staff are recorded by role, never by name. An answer recorded at 01 replaces the assumption it answers, and the next run reads it.</footer>
  </article>`;
}

export function clearEnquiry() {
  const el = document.getElementById("enq-print");
  if (el) el.remove();
  document.body.classList.remove("enq-printing");
}

export function printEnquiry(run, refOf) {
  if (!run || !run.ledger) return;
  clearEnquiry();
  const el = document.createElement("div");
  el.id = "enq-print";
  el.className = "enq-print";
  el.innerHTML = enquiryHtml(run, refOf);
  document.body.appendChild(el);
  document.body.classList.add("enq-printing");
  setStatus("The print dialog shows the enquiry sheet; choose Save as PDF there to keep it as a file. Nothing is sent to the City.", "info");
  window.print();
}

window.addEventListener("afterprint", clearEnquiry);
