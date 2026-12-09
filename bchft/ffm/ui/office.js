/* The office and the project as the architect's pre-application package prints them (8 Dec 2026, Kai: "there should
   be somewhere to input office name etc.. this can also be inputted earlier in the process"). Kept in this browser
   only, never in a site, an option, a run or the repository: an office's address, its people and its client are not
   the tool's to publish. The office is one per browser (the me-panel in the top bar asks its name and address, the
   generation flow the rest); what belongs to a project is kept by site, and what belongs to an option (the reasons
   for each variance, the questions for staff, the letter's own words) by site and option.

   BCHFT's copy (8 Dec 2026, Kai: the funding check's architect mode gets the package too): First Read's module with
   its own storage keys, so the two tools never read each other's office or projects. BCHFT has no me-panel office:
   the generation flow asks for it all. */

const OFFICE_KEY = "bchft.office";
const PROJECT_KEY = "bchft.preapp.";

const read = key => { try { const v = JSON.parse(localStorage.getItem(key) || "null"); return v && typeof v === "object" ? v : {}; } catch (e) { return {}; } };
function write(key, value) {
  try { localStorage.setItem(key, JSON.stringify(value)); return true; } catch (e) { return false; }   // full (a large logo) or blocked: the caller says so
}

/* {name, address, phone, email, web, architect, registration, about, accent, logo} */
export const officeInfo = () => read(OFFICE_KEY);
export const setOffice = office => write(OFFICE_KEY, office || {});

/* {name, address, legal, kind, issue, date, policy, contact, contact_email, contact_phone, owner, owner_contact,
   operator, cd1 {bylaw, enacted, fsr, height_m, storeys, homes}, team [{role, firm, name, contact}],
   existing {use, buildings, homes, rental, floor_area_m2}} */
export const projectInfo = siteId => read(PROJECT_KEY + (siteId || "site"));
export const setProjectInfo = (siteId, info) => write(PROJECT_KEY + (siteId || "site"), info || {});

/* {why, rationale {variance key: text}, questions [{key, text, on}]} */
export const optionInfo = (siteId, optionId) => read(`${PROJECT_KEY}${siteId || "site"}.${optionId || "option"}`);
export const setOptionInfo = (siteId, optionId, info) => write(`${PROJECT_KEY}${siteId || "site"}.${optionId || "option"}`, info || {});
