/* Every input once (FIELDS), and its views: the Site and Option schedules (SITE_FIELDS, OPTION_FIELDS), the
   marks and explanations (FIELD_META), the manager's questions (GUIDE_FIELDS), the money (FINANCE_FIELDS) and
   the answers asked of a person (ANSWERS). A new input is one entry in FIELDS. */

export const TRI = "tri";

/* The Option schedule's funder rows, in one group the schedule shows folded (5 Dec 2026, Kai: "remove funders' terms for
   unit mixes ... by standard show regular unit mix. and have the others hidden by default"): the rent tiers, the
   below-market and HILs terms, the programs, site control and the land's tenure. The bedroom mix stays open in Homes.
   Nothing is taken out of the file or the rules: a row folded is still read, and a blank still comes back uncertain. */
export const TERMS_GROUP = "The funders' terms";

/* Every input the tool asks for, once (16 Nov 2026; before, six lists described overlapping fields). Each entry says
   which file it belongs to (`on`), where the architect's schedule shows it (`group`, and `rowOf` for figures read
   together), who reads it (`need`: "run" the engine cannot build the memo without it, "rule" a rule reads it and a
   blank comes back uncertain, "figure" only the drawings, nothing a note for people; `reads`: the checks in
   ffm/checks.py that read it, so the schedule can cite their rules as A1, C2; `ref` a word where no rule does), why
   (`info`), where the manager is asked it (`ask`: the stop, the question, who answers), whether it is one of the
   suggested figures at stop 2 (`figure`: its group, its place, its kind) or one of the money figures (`money`).
   The Site and Option schedules, the manager's questions, the four-figure block, "All 21 figures", the money fields
   and every summary read this one list; SITE_FIELDS, OPTION_FIELDS, FIELD_META, GUIDE_FIELDS, FINANCE_FIELDS and
   ANSWERS below are views of it. */
const OWNER_TYPES = [["", "Not sure"], ["church", "A church"], ["society", "A non-profit society"], ["co-op", "A housing co-operative"],
  ["first_nation", "A First Nation"], ["municipality", "The City"], ["government", "The Province or Canada"], ["private", "Private"]];

const SITE_CONTROL = [["", "Not sure"], ["letter_of_intent", "Letter of intent"], ["purchase_agreement", "Purchase agreement"],
  ["council_resolution", "Council resolution"], ["finalized", "Finalized"], ["none", "None yet"]];

// "other" is homes to own or to sell (suggest's note), so its word says so (5 Dec 2026: a homeowner's run card read "other")
const TENURES = [["social_housing", "Social housing"], ["secured_market_rental", "Secured market rental"], ["other", "Owned, to live in or to sell"]];
// how a cohousing group holds the land and the homes (8 Dec 2026; cohousing.LEGAL_FORMS is the twin, a test keeps the keys
// equal): the schedule's count is the tenure's, a co-op being "any other tenure" unless the City reads it otherwise.
// The list gives the names only; what each one is sits behind an (i) beside the question (9 Dec 2026, Kai: "instead of
// listing in the options, have a little icon they can hover over/ learn more about"), from LEGAL_FORM_ABOUT
export const LEGAL_FORMS = [["", "Not decided yet"], ["co_op_non_equity", "Non-equity co-op"], ["co_op_equity", "Equity co-op"], ["strata", "Strata"]];
export const LEGAL_FORM_ABOUT = {
  co_op_non_equity: "The co-op owns the building. Households hold the right to live in their home, not shares, and leave with what they put in, not a share of any rise in value.",
  co_op_equity: "Households buy shares in the co-op that owns the building, and sell them on when they leave.",
  strata: "Each household owns its home and a share of the common property, the shared spaces among it." };
const LEGAL_FORM_SHORT = { co_op_non_equity: "a housing co-operative, non-equity", co_op_equity: "a housing co-operative, equity", strata: "a strata" };

/* What kind of housing the option is (23 Nov 2026; checks.HOUSING_TYPES, housing_kind): the funder and family-unit rules
   in the stack are written for independent rental, and say so for the other three instead of failing them. */
// layout.BUILDING_TYPES (24 Nov 2026): what kind of building the homes are laid out as
const BUILDING_TYPES = [["", "Not said (an apartment building)"], ["apartment", "An apartment building: homes off a corridor, a core with the lift"],
  ["ground_oriented", "Ground-oriented: townhouses, a multiplex, stacked townhouses, each home its own door"], ["tower", "A tower: a podium and a tower plate over it"]];
/* What the building is built in (5 Dec 2026, the wish list's building model): bc.code_basis's construction types in the
   version of that day, the twin a test keeps equal ([key, label, most storeys or null, floor to floor m]). The type sets
   the storeys allowed, the floor to floor and the core; each figure is a placeholder, and none is costed. */
export const CONSTRUCTION_TYPES = [["wood_frame", "Wood frame", 6, 3.0], ["mass_timber", "Mass timber", 18, 3.3], ["concrete", "Concrete", null, 2.9]];
const CONSTRUCTION_OPTIONS = [["", "Not said (the option's own floor to floor and the usual core)"],
  ...CONSTRUCTION_TYPES.map(([k, l, n, f]) => [k, `${l}: ${n ? `up to ${n} storeys` : "no storey limit from the type"}, ${f.toFixed(1)} m floor to floor`])];
// the stairs the plans may draw (layout.STAIR_CHOICES; 9 Dec 2026)
const STAIR_OPTIONS = [["", "Let the plans choose, among what the building allows"], ["scissor", "A scissor stair: two stairs in one shaft"],
  ["two", "Two exit stairs"], ["three", "Three stairs: one at each end and one beside the elevators"], ["single", "One exit stair, under the single-exit allowance"]];
const HOUSING_TYPES = [["", "Not said (read as independent rental)"], ["independent", "Independent rental: families, seniors, singles"],
  ["supportive", "Supportive housing"], ["transitional", "Transitional housing"], ["shelter", "A shelter"]];
const AREA_PLANS = [["", "None, or not sure"], ["downtown_eastside", "The Downtown Eastside Plan"]];
// what runs along a side of the lot (boundary.EDGE_ROLES)
const EDGE_OPTIONS = [["", "Not set"], ["street", "A street: a full frontage"], ["lane", "The lane"], ["neighbour", "A neighbouring lot"]];
const READ_TENURES = [["", "Social housing by a non-profit"], ["secured_market_rental", "Rented: secured market rental"], ["other", "Owned: to live in or to sell"]];
// the roles asked at 01 who the lot is read for (roles.js gives each a reading to start from)
const READ_ROLES = ["homeowner", "developer", "cohousing"];
const INTENTS = [["", "Not said"], ["convert", "Keep the house and divide it into homes"], ["laneway", "Keep the house and add a laneway house"],
  ["both", "Divide the house and add a laneway house"], ["rebuild", "Take the house down and build a multiplex"]];
// on an assembly of lots, one house kept or a choice lot by lot (9 Dec 2026, Kai; lots.js, site.lot_plans)
const INTENTS_ALL = [...INTENTS.slice(0, -1), ["keep_one", "Keep one house, build new on the other lots"], ["mix", "Choose for each lot"], INTENTS[INTENTS.length - 1]];
const manyLots = site => !!(site && site.assembly && Array.isArray(site.assembly.lots) && site.assembly.lots.length > 1);
// "What do you want to do with the house?" is asked of a homeowner and a cohousing group, or once answered; its answer
// sets whether the buildings stay (lots.js syncHouses), so "Do the buildings on the lot stay?" is not asked beside it
// (9 Dec 2026, Kai: the two "are redundant"). `val` is the stage's answerValue, which holds an answer not yet on the site.
const intentAsked = (site, val) => ["homeowner", "cohousing"].includes(document.documentElement.dataset.role || "")
  || !!(val ? val("intent") : (site || {}).intent);
// where a cohousing group's common house goes, whatever is built (9 Dec 2026, Kai: "allow residents to add a common house
// space for all the development options"; lots.js syncHouses, limits.r11_design)
const COMMON_HOUSE = [["", "Not decided yet"], ["kept", "In a house that stays"], ["new", "In the new building"], ["none", "None"]];
// what the building kept on the lot becomes (5 Dec 2026, wish list piece 2): a cohousing group's common house holds the
// shared rooms, so the new building gives none of its floor to them (cohousing.js, cohousing.py)
const KEPT_AS = [["", "Homes, or not said"], ["common_house", "The group's common house"]];
const ODP_SUB_AREAS =[["", "Not sure"], ["1", "1 Main/Hastings"], ["2", "2 Cordova Street"], ["3", "3 Powell Street/Japantown"], ["4", "4 Alexander/Powell"]];

const FIELDS = [
  // ---- the site
  { on: "site", key: "id", group: "Identity", label: "Site id", type: "slug", need: "run", ref: "file",
    help: "Letters, digits and hyphens; names the file and the outputs folder.",
    info: "Names the file (sites/<id>.json or options/<id>.json) and the outputs folder. Letters, digits and hyphens." },
  { on: "site", key: "address", group: "Identity", label: "Address", type: "text", need: "", ref: "title",
    info: "Printed as the memo's title; python -m ffm context geocodes it to draw the surroundings." },
  { on: "site", key: "municipality", group: "Identity", label: "Municipality", type: "text", need: "", ref: "note",
    info: "A note: the rule stack is written for the City of Vancouver." },
  { on: "site", key: "zoning_district", group: "Identity", label: "Zoning district", type: "text", need: "run",
    reads: ["district_outright_fsr", "district_outright_height", "district_setbacks", "ssmuh_minimum_units"],
    help: "As written in the by-law: RM-1, RS-1, RT-3, R1-1 …",
    info: "The district schedule that applies without a rezoning, as the by-law writes it. The rule stack holds the outright limits read from the schedules for RM-1/RM-1N, RM-3, RM-3A, RM-4, the RM-5 family, RT-3, R1-1 (multiplex), C-2, C-2A, C-2B, C-2C, C-2C1, RR-1, RR-2A, RR-2B and RR-3A/3B/3C (with their social housing, rental and site-size figures), and the rest of the RT family entered unverified (the memo says so), plus the SSMUH rule for R1-1, RS and RT. A CD-1 is its own by-law: its rules are matched on the CD-1 number (CD-1 (324) is in, read from its by-law; CD-1 (819) from its referral report, unverified). A district or CD-1 not in the stack reads 'not assessed', says so, and the rough envelope stands in." },
  { on: "site", key: "tested_district", group: "Identity", label: "District to test (a rezoning)", type: "text", need: "",
    reads: ["district_outright_fsr", "district_outright_height", "district_setbacks"],
    help: "Blank reads the lot as zoned. RM-4, C-2 …: a district in the rules, read as if Council had rezoned the lot to it.",
    info: "Tests another district's schedule in place of the zoning in force. Every pass against it becomes a condition (only Council rezones a lot), the outright answer is left to a run of the lot as zoned, and the memo lists the rezoning as an open item for a rezoning planner. A CD-1 is negotiated site by site and cannot be tested; a district the rules do not hold reads 'not assessed'." },
  // `only`: the schedule shows the row for a site it applies to, or one that already holds a value (24 Nov 2026: an
  // RM-1 site's schedule listed the CD-1 and Oppenheimer rows, cited A3 and A4, which read neither)
  { on: "site", key: "cd1_bylaw_number", group: "Identity", label: "CD-1 number", type: "text", need: "",
    only: site => /^CD-1/i.test(String(site.zoning_district || "")),
    reads: ["district_outright_fsr", "district_outright_height", "district_setbacks"],
    help: "For a CD-1 site only: 324 for CD-1 (324). The lookup fills it from the City's zoning data.",
    info: "Each CD-1 is its own by-law, so a CD-1 site is matched to its rules by this number and no other: CD-1 (324)'s rules never apply to CD-1 (819). Blank on a CD-1 site, no by-law can be matched and the outright answer reads 'not assessed'. Leave it blank for any other district." },
  { on: "site", key: "odp_sub_area", group: "Identity", label: "Sub-area of the Oppenheimer plan", type: "select", options: ODP_SUB_AREAS, need: "rule",
    only: site => /^DEOD/i.test(String(site.zoning_district || "")),
    reads: ["district_outright_fsr", "district_outright_height"],
    ask: { stop: 1, q: "Which sub-area of the Downtown-Eastside/Oppenheimer plan?", who: "you, from the plan's map", kind: "select", options: ODP_SUB_AREAS, staff: true,
      when: site => /^DEOD/i.test(String(site.zoning_district || "")),
      why: "The plan sets the floor space ratio and the height by sub-area: 30 m in Main/Hastings, 15 m in Cordova Street and Powell Street/Japantown." },
    info: "A DEOD lot is under the Downtown-Eastside/Oppenheimer Official Development Plan, which has four sub-areas with their own limits. Find the lot on the plan's sub-area map." },
  { on: "site", key: "cd1_sub_area", group: "Identity", label: "CD-1 sub-area", type: "text", need: "",
    only: site => /^CD-1/i.test(String(site.zoning_district || "")),
    reads: ["district_outright_fsr"],
    help: "Where the CD-1 by-law sets figures by sub-area: B for 1010 Expo Blvd in CD-1 (324).",
    info: "Some CD-1 by-laws fix the floor area per sub-area drawn on their Schedule A (CD-1 (324): sub-area A 19,300 m², B 23,600 m² of residential floor area). Read the site's sub-area off that map; blank, the floor area reads 'uncertain' and says so." },
  { on: "site", key: "site_area_m2", group: "Lot", rowOf: "lot", label: "Area (m²)", type: "number", need: "run",
    reads: ["district_outright_fsr", "ssmuh_minimum_units", "tree_replacement"],
    info: "Divides the option's floor area into an FSR, sets Schedule C's minimum tree count (2,551 to 2,900 m² needs 20 trees) and sizes the outright mass." },
  { on: "site", key: "frontage_m", group: "Lot", rowOf: "lot", label: "Frontage (m)", type: "number", need: "run", ref: "drawings",
    info: "With the depth, the rectangle the massing is drawn in. For an irregular lot use the rectangle with the same area and say so in the notes; the FSR still uses the recorded area." },
  { on: "site", key: "depth_m", group: "Lot", rowOf: "lot", label: "Depth (m)", type: "number", need: "run", ref: "drawings",
    info: "With the frontage, the rectangle the massing is drawn in; the street is along the frontage, the lane behind the depth." },
  { on: "site", key: "in_former_community_vision_area", group: "Policy areas", label: "In a former Community Vision area", type: TRI, need: "rule",
    reads: ["rezoning_policy_social_housing"],
    ask: { stop: 1, q: "Inside a former Community Vision area?", who: "you, from Map 1 of the Interim Rezoning Policy", funders: true, staff: true,
      why: "Decides whether the social housing rezoning policy, and its staff benchmark, applies.",
      where: ["Map 1 of the policy", "https://guidelines.vancouver.ca/policy-rezoning-former-community-visions-areas.pdf"] },
    info: "Map 1 of the Interim Rezoning Policy for Social Housing (1 Nov 2023, amended 31 Mar 2026). Inside the map, 100% social housing can rezone to CD-1 against a staff benchmark (here about 19.9 to 21.3 m and FSR 3.0). Outside it, the Affordable Housing Policies (1989) or an area plan apply and this rule reads 'not applicable'." },
  { on: "site", key: "in_transit_oriented_area", group: "Policy areas", label: "In a transit-oriented area", type: TRI, need: "rule",
    reads: ["toa_status", "ssmuh_minimum_units"],
    ask: { stop: 1, q: "Inside a transit-oriented area?", who: "you, from the City's TOA map", staff: true,
      why: "Inside one, the Province sets a minimum height and density by tier.",
      where: ["the City's June 2024 release on the areas", "https://vancouver.ca/news-calendar/city-passes-housing-transit-friendly-action-june-2024.aspx"] },
    info: "Bill 47 (2023): inside a provincially designated transit-oriented area the City may not refuse the minimum height and density for the tier. Vancouver designated 29 such areas in June 2024, around SkyTrain stations and bus exchanges. Check the City's TOA map; 'Not sure' comes back as uncertain." },
  { on: "site", key: "toa_tier", group: "Policy areas", label: "Transit-oriented area tier", type: "select", need: "rule", reads: ["toa_status"],
    // short enough for the architect's schedule (17 Nov 2026: "Tier 4 · bus exchange, within 200 m" was cut in it)
    options: [["", "Not sure"], ["1", "1 · SkyTrain, 200 m"], ["2", "2 · SkyTrain, 400 m"], ["3", "3 · SkyTrain, 800 m"],
      ["4", "4 · bus exchange, 200 m"], ["5", "5 · bus exchange, 400 m"]],
    ask: { stop: 1, q: "Which tier?", who: "you, from the same map", when: site => site.in_transit_oriented_area === true, staff: true,
      why: "Sets the minimum: 20, 12 or 8 storeys, by the distance to the station or exchange." },
    info: "Distance bands: around a SkyTrain station Tier 1 within 200 m, minimum allowable 20 storeys; Tier 2 200 to 400 m, 12 storeys; Tier 3 400 to 800 m, 8 storeys. Around a bus exchange (the Kootenay Loop, say) Tier 4 within 200 m, 12 storeys; Tier 5 200 to 400 m, 8 storeys. The tier comes from the City's TOA map, which the tool does not read." },
  { on: "site", key: "frequent_bus_stop_within_400m", group: "Policy areas", label: "Frequent bus stop within 400 m", type: TRI, need: "", ref: "note",
    info: "Recorded for the record: no rule in the stack reads it yet. It will matter when frequent-transit policies are coded." },
  { on: "site", key: "has_water_and_sewer", group: "Policy areas", label: "Water and sewer service", type: TRI, need: "rule", reads: ["ssmuh_minimum_units"],
    ask: { stop: 1, q: "Water and sewer service?", who: "you",
      why: "The small-scale multiplex minimums apply only on a serviced lot.", where: ["the site survey or the City's records"] },
    info: "The Small-Scale Multi-Unit Housing minimums (Bill 44) apply only where the lot has water and sewer service; 'No' switches that rule off." },
  { on: "site", key: "existing_trees_on_site", group: "Trees", label: "Existing trees on site", type: "trees", need: "rule", reads: ["tree_replacement"],
    info: "Protection of Trees By-law 9958. The survey must cover every tree of 20 cm DBH or more on the site, within 2 m of the boundary and on the adjoining street. Schedule A sets the protection barrier by trunk diameter (40 cm: 2.4 m, which the massing must leave clear); Schedule C sets how many trees the site must have after development, by area; each missing tree is $1,000 cash in lieu. No survey on file: the rule says so and returns uncertain." },
  { on: "site", key: "street_trees.count", group: "Trees", label: "Street trees (count)", type: "number", int: true, need: "figure", ref: "drawings",
    info: "Drawn along the frontage in the figures; no rule reads it." },
  { on: "site", key: "owner", group: "Owner", label: "Owner", type: "text", need: "", reads: ["dcl_cac"],
    info: "Printed in the memo's inputs." },
  // the architect's schedule offers the manager's choices (17 Nov 2026: it was free text showing "municipality")
  { on: "site", key: "owner_type", group: "Owner", label: "Owner type", type: "select", options: OWNER_TYPES, need: "", reads: ["dcl_cac"],
    ask: { stop: 1, q: "Who owns the land?", who: "you", kind: "select", options: OWNER_TYPES, funders: true,
      why: "A church, society or government owner lets the money count the land at a nominal value.",
      where: ["the land title, or BC Assessment", "https://www.bcassessment.ca/"] },
    info: "A note for the memo: church, society, municipality, private. The DCL exemption for church use is read from the referral report, not from this field. The pro-forma carries the land at a nominal value where the owner is a church, a society or a government on a long lease." },
  // not asked (9 Dec 2026, Kai: "Hide the question of inside the area plan? the tool should automatically detect"): the
  // lookup sets it from the City's local areas and districts (lookup.dtes_plan_why), the sheet says so under "Read from
  // the site", and this row of the full schedule is where it is changed
  { on: "site", key: "area_plan", group: "Policy areas", label: "Area plan", type: "select", options: AREA_PLANS, need: "rule", reads: ["family_unit_share"],
    info: "Set by the lookup from the City's local areas and zoning districts. The rules hold one area plan's housing target so far, the Downtown Eastside Plan's. Other area plans are not in the rules; the memo does not test them." },
  { on: "site", key: "builds_to_lot_lines", group: "Lot", label: "The street is built to its lot lines", type: TRI, need: "figure",
    ask: { stop: 1, q: "Do buildings on this street stand on their lot lines?", who: "you, or the architect", staff: true,
      why: "Where the rules have no yards for the district, the suggestion assumes front and side yards, which shrink the building. On a downtown or shopping street say yes and none are assumed." },
    info: "Used only where the rules hold no yard rule for the district: yes drops the placeholder front and side yards to zero (the rear one stays, for the lane). Where the district's yards are in the rules, they are read instead." },
  // who the lot is read for and what its owner means to do (30 Nov 2026, the generalist tool): asked of a homeowner, a
  // developer and a cohousing planner at 01 (roles.js sets the default); the suggester reads the limits under this
  // tenure (suggest.reading_as) and the engine lists what the rules do not hold for the intent
  { on: "site", key: "reading_as.tenure", group: "Owner", label: "The lot is read for", type: "select", options: READ_TENURES, need: "rule",
    reads: ["district_outright_fsr", "district_outright_height"],
    ask: { stop: 1, q: "Will the homes be rented, or owned?", who: "you", kind: "select", options: READ_TENURES,
      when: site => READ_ROLES.includes(document.documentElement.dataset.role || "") || !!(site.reading_as && site.reading_as.tenure),
      why: "Many districts allow more floor area or more homes for rental or for social housing than for homes that are owned, so the answer changes what the lot takes." },
    info: "The tenure the suggested option and 'what the lot takes' are read under. Blank reads every lot as social housing by a non-profit, as First Read did before it had roles. The option's own Tenure row is what a run tests." },
  { on: "site", key: "intent", group: "Owner", label: "What the owner means to do", type: "select", options: INTENTS_ALL, need: "",
    ask: { stop: 1, q: "What do you want to do with the house?", who: "you", kind: "select", options: INTENTS_ALL,
      // the two choices lot by lot only where there are lots to choose among
      optionsFor: site => (manyLots(site) ? INTENTS_ALL : INTENTS),
      when: (site, val) => intentAsked(site, val),
      why: "Keeping the house, adding a laneway house and building new are read under the same zoning limits. Where your zoning's rules hold a building behind the house (RT-3 does), the laneway house is sized behind yours; elsewhere, and for what converting a house takes, the memo says what is not read and names who to ask." },
    info: "Laneway or both: where the district's rules hold a rear building's clauses (RT-3 s.3.1.2.13), the laneway house is placed behind the house kept and sized under them, the house's floor counted toward the FSR; elsewhere an open item says the rules hold none. Convert or both add an open item for the building by-law's demands on a converted house. Rebuild reads the lot as a clear one." },
  { on: "site", key: "lot_plans", group: "Owner", label: "The house on each lot", type: "lots", need: "", only: manyLots,
    ask: { stop: 1, q: "Which house stays?", who: "you", kind: "lots",
      when: site => manyLots(site) && ["keep_one", "mix"].includes(site.intent),
      why: "Each house that stays is drawn where it stands, its floor counts toward the floor space ratio, and the new building stands clear of it; the lots whose house comes down are built on." },
    info: "On lots put together: what becomes of the house on each. A house kept stays as homes or, for a cohousing group, as its common house; the others come down for the new building. Read by the massing (what stays is drawn and kept clear of) and by the floor area counted." },
  { on: "site", key: "keep_existing_buildings", group: "Owner", label: "The buildings on the lot stay", type: TRI, need: "rule", ref: "open item",
    ask: { stop: 1, q: "Do the buildings on the lot stay?", who: "you, then the architect", when: (site, val) => !intentAsked(site, val),
      why: "The drawings assume a clear lot; a building that stays changes the massing." },
    info: "No means the lot is cleared; Not sure becomes an open item with the manager's name. Yes keeps the building the lookup found on the lot: the plan draws it, the new plate stands 3 m clear of it all round (a placeholder until the City says the separation), and its floor counts toward the floor space ratio with the new floor. The open item asks the City to confirm both." },
  // wish list piece 2 (5 Dec 2026): the kept building's floor, the person's figure first (checks.kept_floor), else the
  // lookup's footprint × its storeys
  { on: "site", key: "kept_floor_area_m2", group: "Owner", label: "Floor area of the building that stays (m²)", type: "number", need: "rule", reads: ["district_outright_fsr"],
    ask: { stop: 1, q: "How much floor does the building that stays have?", who: "you, or the architect from a survey", when: site => site.keep_existing_buildings === true,
      why: "Its floor counts toward the floor space ratio with the new building's, so the new one gets less. Left blank, the City's footprint and height on file give a rough figure.",
      where: ["BC Assessment's finished floor area, or the house's drawings", "https://www.bcassessment.ca/"] },
    info: "Counted toward the floor space ratio with the new floor, and taken off what the suggestion gives the new building. Left blank, the floor is the footprint the lookup found times its storeys (its levels on file, else its height over 3 m): rough, and said so. Whether a basement or a house kept under a heritage or multiplex clause counts this way is the City's to say; the open item asks." },
  { on: "site", key: "kept_as", group: "Owner", label: "The building that stays is", type: "select", options: KEPT_AS, need: "",
    // a cohousing group answers "Where will the group's common house be?" below instead (9 Dec 2026), which sets this
    ask: { stop: 1, q: "What will the house that stays be?", who: "the group", kind: "select", options: KEPT_AS,
      when: site => site.keep_existing_buildings === true && document.documentElement.dataset.role !== "cohousing" && !!site.kept_as,
      why: "As the common house it holds the shared rooms, so the new building gives none of its floor to them." },
    info: "A cohousing group can keep the house as its common house: the shared rooms the guide counts go in it, not in the new building, and the table of shared spaces says so. Renovating it is not costed." },
  { on: "site", key: "common_house", group: "Owner", label: "The group's common house", type: "select", options: COMMON_HOUSE, need: "",
    ask: { stop: 1, q: "Where will the group's common house be?", who: "the group", kind: "select", options: COMMON_HOUSE,
      optionsFor: site => COMMON_HOUSE.filter(([k]) => k !== "kept" || site.keep_existing_buildings === true || site.common_house === "kept"),
      when: site => document.documentElement.dataset.role === "cohousing" || !!site.common_house,
      why: "The shared rooms (the kitchen and dining room, guest rooms, a workshop) go in a house that stays or in the new building, where they take floor its homes would have had." },
    info: "In a house that stays: the shared spaces go in it, not in the new building. In the new building: an R1-1 form gives its ground floor to shared rooms (a row, on rowhouses) and a CMHC catalogue design gives one of its homes; the third step offers both and you can change it there. Renovating a kept house is not costed." },
  { on: "site", key: "land_tenure_plan", group: "Owner", label: "Land tenure plan", type: "text", need: "rule", reads: ["chf_fit"],
    // asked once, at 02, as the option's "How will the land under the homes be held?" (24 Nov 2026: it was asked here
    // as free text and again at 02 as a choice); the architect's schedule keeps this field
    help: "Write “to confirm” if it is not settled; the funders' checks read that honestly.",
    info: "Who will hold the land. The Community Housing Fund needs a lease of at least 60 years at nominal value, or ownership. Write 'to confirm' while it is unsettled: the check then returns uncertain instead of guessing. The option's own tenure plan overrides this one." },
  { on: "site", key: "notes", group: "Owner", label: "Notes", type: "textarea", need: "", ref: "note",
    info: "Placeholders, assumptions and what still needs checking. The memo prints them." },
  // the front of a corner lot: asked at stop 1 only where the lookup found two streets; not a schedule row
  { on: "site", key: "front_street", label: "Which street is the front", type: "select", need: "rule", ref: "drawings",
    ask: { stop: 1, q: "Which street is the front?", who: "you, or the architect confirms it", when: site => cornerStreets(site).length > 0, staff: true,
      why: "Sets which yards are front, side and rear, and so the envelope.", where: ["the survey, or the address the City lists"] },
    info: "The front street sets the yards, the envelope and the massing; choosing the other street turns the lot to it (the site's front_face)." },
  // a lane behind the lot as fronted: RT-3 takes the distance to the lane's centre line off the rear yard (s.3.1.2.17)
  { on: "site", key: "context.lane_behind", group: "Lot", label: "A lane behind the lot", type: TRI, need: "rule", reads: ["district_setbacks"],
    ask: { stop: 1, q: "A lane behind the lot, opposite the front?", who: "you, or the architect from the survey", staff: true,
      why: "A lane behind can shorten the rear yard (RT-3 takes off the distance to its centre line).", where: ["the map above, or the survey"] },
    info: "Where the rear of the lot (the side opposite the front) runs along a lane. RT-3 reduces the 20.0 m rear yard by the distance from the rear property line to the lane's ultimate centre line (s.3.1.2.17), taken as 3.05 m, half a standard 6.1 m lane, unless the site gives its own figure (context.lane_to_centre_line_m). The lookup suggests a lane from the City's lanes data, with its distance; a person takes it or not. Not sure leaves the full rear yard. Where the architect sets what runs along the rear (Along the rear, below), that answer is read instead." },
  // the streets and the lane along the lot (26 Nov 2026, Kai: "allow architects to set multiple primary full street
  // frontages and define lane location"; 183 E Georgia St fronts two streets with a lane behind, none needing a yard).
  // boundary.edge_roles reads site.lot_edges {left|right|rear: street|lane|neighbour}: a street is a full frontage and
  // takes the front setback, the lane the lane setback (else the rear one); blank leaves the side as before
  ...[["left", "Along the left side"], ["right", "Along the right side"], ["rear", "Along the rear"]].map(([side, label]) => ({
    on: "site", key: `lot_edges.${side}`, group: "Lot", label, type: "select", options: EDGE_OPTIONS, need: "", ref: "drawings", reads: ["district_setbacks"],
    info: `What runs along the ${side === "rear" ? "rear of the lot, opposite the front" : `${side} side of the lot, as seen from the front street looking in`}. `
      + "A street makes it a full frontage, as primary as the front: it takes the front setback and the front's minimum yard. The lane takes the option's lane setback, or the rear setback where that is blank. "
      + `A neighbouring lot, or not set, keeps the ${side === "rear" ? "rear" : "side"} setback. The setback envelope, the massing, the plans and the yards check follow it.`
      + (side === "rear" ? " The lane here is also the lane behind that RT-3's rear yard reduction reads, in place of the answer above." : "")
      + " The front itself is chosen in FIG 01 (Place the mass and choose the front); left, right and rear turn with it." })),

  // ---- the option
  { on: "option", key: "id", group: "Option", label: "Option id", type: "slug", need: "run", ref: "file",
    help: "Start it with the site id so it lists under the site.",
    info: "Names the file (sites/<id>.json or options/<id>.json) and the outputs folder. Letters, digits and hyphens." },
  { on: "option", key: "name", group: "Option", label: "Name", type: "text", need: "", ref: "title",
    info: "How the option is listed and printed; say when it is hypothetical." },
  { on: "option", key: "proponent", group: "Option", label: "Proponent", type: "text", need: "", ref: "title",
    info: "The society, co-operative or body that will own and run the housing; printed in the memo's title block." },
  { on: "option", key: "proponent_type", group: "Option", label: "Proponent type", type: "select", need: "rule", reads: ["chf_fit", "bc_builds_fit"],
    options: [["non_profit_society", "Non-profit society"], ["housing_cooperative", "Housing co-operative"], ["municipal_housing_provider", "Municipal housing provider"],
      ["first_nation", "First Nation"], ["private", "Private"], ["other", "Other"]],
    info: "The Community Housing Fund takes non-profit societies, housing co-operatives, municipal housing providers and First Nations; private or other proponents fail that check. BC Builds takes any proponent that meets its below-market terms." },
  { on: "option", key: "housing_type", group: "Option", label: "Kind of housing", type: "select", options: HOUSING_TYPES, need: "rule",
    reads: ["chf_fit", "bc_builds_fit", "family_unit_share"],
    ask: { stop: 2, q: "Who are the homes for?", who: "you", kind: "select", options: HOUSING_TYPES, funders: true,
      why: "The funders and the family-unit rule in the rules are written for independent rental. Supportive, transitional and shelter housing are not failed against them: the memo says no program in the rules fits and who to ask." },
    info: "Independent rental is what the Community Housing Fund, BC Builds and the family-unit requirement are written for. For supportive or transitional housing or a shelter those rules read not applicable or uncertain, with the question handed to BC Housing or the City's planner; the money then needs the project's own rents and running costs." },
  { on: "option", key: "building_type", group: "Building", label: "Building type", type: "select", options: BUILDING_TYPES, need: "figure",
    ask: { stop: 2, q: "What kind of building?", who: "you, or the architect", kind: "select", options: BUILDING_TYPES,
      why: "Sets how the homes are laid out: off a corridor and a lift, each with its own door at grade, or a tower on a podium. The plans, the area schedule and the elevators follow it." },
    info: "Ground-oriented homes run through their floors with their own door and stair (over three storeys they stack two storeys at a time); no corridor, core or lift. A tower takes a podium of the storeys you give on the plate the floor area allows, and a tower plate of 650 m² (a placeholder) over it." },
  { on: "option", key: "podium_storeys", group: "Building", label: "Podium storeys (a tower)", type: "number", int: true, need: "figure",
    ask: { stop: 2, q: "How many storeys of podium under the tower?", who: "you, or the architect", when: (site, val) => !!val && val("building_type") === "tower",
      why: "The podium takes the plate the floor area gives; the tower plate stands over it. 0 runs the tower plate from the ground." },
    info: "The storeys the podium has. The ground floor's uses go in it, the tower's homes over it." },
  { on: "option", key: "construction_type", group: "Building", label: "Construction type", type: "select", options: CONSTRUCTION_OPTIONS, need: "figure", reads: ["code_basis_flags"],
    ask: { stop: 2, q: "Built in what?", who: "you, or the architect", kind: "select", options: CONSTRUCTION_OPTIONS,
      why: "Sets the storeys the building may have, its floor to floor and its core: wood frame to six storeys, mass timber to 18 round a concrete core, concrete with no limit from the type. Each figure is a placeholder, and the type is not costed." },
    info: "Wood frame to six storeys, mass timber to 18 (encapsulated, under the VBBL) round a concrete core, concrete with no limit from the type. Choosing one sets the floor to floor to the type's placeholder and the core the plans draw; more storeys than the type allows is a condition in the memo. The hard cost does not change with the type: no cost source for the types has been found." },
  { on: "option", key: "layout.stairs", group: "Building", label: "Stairs", type: "select", options: STAIR_OPTIONS, need: "figure",
    info: "The exit stairs the plans draw. Along a corridor with a stair at each end, a building of four to six storeys also gets a stair beside the elevators, three a floor; Two exit stairs leaves the elevators on their own. Where a narrow plate has its homes at the street end and the lane end, blank tries each kind the building allows and keeps the plan that places the most homes with the best exits: a scissor stair above six storeys, or at six or fewer where the building is concrete or mass timber (not wood frame); one exit stair only where the building and each floor are small enough for the single-exit allowance, whose limits are placeholders, so its exits read conditional." },
  { on: "option", key: "tower_plate_m2", group: "Building", label: "Tower plate (m²)", type: "number", need: "figure",
    info: "A tower floor's area. Blank uses 650 m², a placeholder within the 550 to 750 m² one core with a scissor stair serves well." },
  { on: "option", key: "indigenous_led", group: "Option", label: "Indigenous-led or partnered", type: TRI, need: "rule", reads: ["program_match"],
    ask: { stop: 2, q: "Indigenous-led, or partnered with an Indigenous housing provider or Nation?", who: "you", funders: true,
      why: "The Indigenous Housing Fund is for housing built with Indigenous housing providers, First Nations and Indigenous organizations. Not sure leaves it listed as a program that would fit." },
    info: "Read by the list of programs in answer 2: yes names the Indigenous Housing Fund as written for the housing, no leaves it out, not sure lists it as depending on this answer. Its criteria are not tested." },
  { on: "option", key: "women_leaving_violence", group: "Option", label: "For women and children leaving violence", type: TRI, need: "rule", reads: ["program_match"],
    ask: { stop: 2, q: "For women, gender-diverse people and children leaving violence?", who: "you", funders: true,
      why: "The Women's Transition Housing Fund is for transition houses, safe homes, second-stage and long-term housing for them." },
    info: "Read by the list of programs in answer 2, as the question above it is." },
  { on: "option", key: "approval_route", group: "Rezoning path", label: "How it is approved", type: "select", need: "rule", reads: ["family_unit_share", "rezoning_policy_social_housing"],
    options: [["", "Not sure"], ["rezoning", "By rezoning"], ["development_permit", "By development permit (already zoned for it, or under an official development plan)"], ["outright", "Outright"]],
    ask: { stop: 2, q: "How will it be approved?", who: "you, or the architect", kind: "select",
      options: [["", "Not sure"], ["rezoning", "By rezoning"], ["development_permit", "By development permit (already zoned for it, or under an official development plan)"], ["outright", "Outright"]],
      why: "The family-unit requirement and the rezoning policy are read in rezonings only. A site already rezoned to its CD-1, or a building under an area's official development plan, goes by permit." },
    info: "By rezoning: the rezoning rules are read. By development permit or outright: they are not, and answer 1 says no rezoning is needed. Not sure leaves them read wherever a rezoning path is written." },
  // what is already decided on the site (26 Nov 2026): a permit issued settles the yards, the trees and what stays
  { on: "option", key: "permit_issued_on", group: "Rezoning path", label: "Development permit issued on", type: "text", need: "rule",
    help: "A date, 2025-02-05. Blank: not yet issued.",
    ask: { stop: 2, q: "Has the development permit been issued? The date, if so", who: "you", placeholder: "2025-02-05",
      when: (site, val) => !!val && val("approval_route") === "development_permit",
      why: "An issued permit settles the yards, the trees and what stays on the lot: they leave the open items, and the front sheet says it is decided." },
    info: "The date the City issued the development permit. The memo's front sheet lists it as already decided, and the items a permit settles (the yards, the trees, the buildings that stay, heritage) leave the open items." },
  { on: "option", key: "land_agreement_signed_on", group: TERMS_GROUP, label: "Land agreement signed on", type: "text", need: "rule",
    help: "A date. Blank: not yet signed.",
    ask: { stop: 2, q: "Is the land agreement signed? The date, if so", who: "you", placeholder: "2026-03-31", funders: true,
      when: (site, val) => !!val && !!val("land_tenure"),
      why: "A signed lease or transfer is decided, not assumed: the front sheet says so beside how the land is held." },
    info: "The date the lease, the transfer or the air-space parcel agreement was signed. The front sheet lists it as already decided." },
  // (25 Nov 2026, the funder-side reader: "As approved by Council, 25 Jul 2024" was told to take the rezoning)
  { on: "option", key: "rezoning_approved_on", group: "Rezoning path", label: "Rezoning approved by Council on", type: "text", need: "rule",
    reads: ["district_outright_fsr", "district_outright_height", "family_unit_share", "rezoning_policy_social_housing"],
    help: "A date, 2024-07-25. Blank: not yet approved.",
    ask: { stop: 2, q: "Has Council already approved the rezoning? The date, if so", who: "you", placeholder: "2024-07-25",
      when: (site, val) => !!val && val("approval_route") === "rezoning",
      why: "An approved rezoning is not asked for again: answer 1 reads it as approved, and the rules written for a rezoning application leave the open items." },
    info: "The date Council approved the rezoning the path names (after the public hearing). Answer 1 then reads By rezoning: approved, and the policy the rezoning was tested against is no longer an open item; what the permit still asks (trees, the yards) stays." },
  { on: "option", key: "developer_partner", group: "Option", label: "Teamed with a developer or builder", type: TRI, need: "rule", reads: ["bc_builds_fit"],
    ask: { stop: 2, q: "Teamed with a developer or builder?", who: "you", funders: true,
      why: "BC Builds asks a non-profit to team with a developer or builder; No fails that check." },
    info: "BC Builds asks a non-profit to team with a developer or builder; a 'No' here fails that check for a non-profit." },
  { on: "option", key: "storeys", group: "Building", rowOf: "b1", label: "Storeys", type: "number", int: true, need: "run",
    reads: ["district_outright_height", "code_basis_flags", "toa_status"], figure: { g: "envelope", n: 2, kind: "int" },
    info: "Tested against the transit-oriented minimum for the tier and the code basis (Part 9 up to three storeys and 600 m², Part 3 above). Storeys × floor to floor should land near the height; where the stated height is taller, the massing uses the stated height and says the extra is parapet or a taller ground floor." },
  { on: "option", key: "height_m", group: "Building", rowOf: "b1", label: "Height (m)", type: "number", need: "run",
    reads: ["district_outright_height", "rezoning_policy_social_housing"], figure: { g: "envelope", n: 3, kind: "number" },
    info: "Tested against the district's outright maximum (RM-1: 10.7 m) and, in a rezoning, the staff benchmark (here 19.9 to 21.3 m). Over the outright limit means a rezoning is needed; over the benchmark means a bigger ask of staff." },
  { on: "option", key: "floor_to_floor_m", group: "Building", rowOf: "b1", label: "Floor to floor (m)", type: "number", need: "figure", ref: "drawings",
    figure: { g: "drawing", n: 18, kind: "number" },
    info: "Sizes the storeys in the section and the Revit floor plates. 3.0 to 3.3 m is usual for wood-frame residential." },
  { on: "option", key: "gfa_m2", group: "Building", rowOf: "b2", label: "Floor area (m²)", type: "number", need: "run",
    reads: ["district_outright_fsr", "bc_builds_fit"], figure: { g: "envelope", n: 4, kind: "number", label: "Floor area (m²)" },
    info: "Gross floor area over all storeys. Divided by the site area it is the FSR, tested against the outright maximum (RM-1: 1.2) and the benchmark (about 3.0). The massing spreads it evenly over the storeys." },
  { on: "option", key: "residential_gfa_m2", group: "Building", rowOf: "b2", label: "Residential floor area (m²)", type: "number", need: "rule", reads: ["unit_area_flags"],
    info: "With the non-residential area, BC Builds' cap of 30% non-residential floor area." },
  { on: "option", key: "non_residential_gfa_m2", group: "Building", rowOf: "b2", label: "Non-residential floor area (m²)", type: "number", need: "rule",
    reads: ["bc_builds_fit", "district_outright_fsr"], figure: { g: "envelope", n: 4.5, kind: "number", label: "Floor area that is not homes (m²)" },
    info: "Community services, childcare, a hall, a church, shops: floor area that is not homes. BC Builds caps it at 30% of the floor area, and a C-2 district's rental FSR of 3.5 asks for 0.35 FSR of it at the street. It comes off the floor area the homes are counted in." },
  { on: "option", key: "setbacks_m.front", group: "Building", rowOf: "sb", label: "Front setback (m)", type: "number", need: "rule", reads: ["district_setbacks"],
    figure: { g: "drawing", n: 19, kind: "number" },
    info: "The yards are zoning: where the rules hold the district's schedule (a confirmed one), the front, rear and side setbacks are tested against its minimum yards; where they do not, the memo's open items say the yards were not checked. They also size the envelope the masses are drawn in. The front setback is taken on every street frontage: the front, and any side the Site schedule sets as a street (Lot, Along the left side, right side, rear)." },
  { on: "option", key: "setbacks_m.rear", group: "Building", rowOf: "sb", label: "Rear setback (m)", type: "number", need: "rule", reads: ["district_setbacks"],
    figure: { g: "drawing", n: 20, kind: "number" },
    info: "The rear yard, usually the lane side; tested against the schedule's minimum where the rules hold one, and it leaves room for the retained trees' barriers." },
  { on: "option", key: "setbacks_m.side", group: "Building", rowOf: "sb", label: "Side setback (m)", type: "number", need: "rule", reads: ["district_setbacks"],
    figure: { g: "drawing", n: 21, kind: "number" },
    info: "Applied on each side that is neither a street nor the lane: both sides, unless the Site schedule sets one as a street (it then takes the front setback) or the lane (the lane setback). The envelope's width is the frontage less the two side yards." },
  { on: "option", key: "setbacks_m.exterior_side", group: "Building", rowOf: "sb", label: "Flanking street setback (m)", type: "number", need: "", reads: ["district_setbacks"],
    help: "Blank takes the front's",
    info: "On a corner lot, the yard along the side the Site schedule sets as a street. Blank, that side takes the front setback. Some schedules set this yard apart from the front's (RM-3, RM-3A, RM-4, RM-5: 20% of the site's width, between 3.0 and 6.0 m), and it is tested against that figure." },
  { on: "option", key: "setbacks_m.lane", group: "Building", rowOf: "sb", label: "Lane setback (m)", type: "number", need: "", reads: ["district_setbacks"],
    help: "Blank takes the rear's",
    info: "The yard along the lane, wherever the Site schedule puts it (Lot, Along the rear or a side). Blank, the lane takes the rear setback. Tested against the minimum of the side the lane is on: the rear yard (less the distance to the lane's centre line where the schedule says so) or the side yard." },
  { on: "option", group: "Building", type: "envelope-live" },
  { on: "option", key: "units.studio", group: "Homes", rowOf: "u", label: "Studios", type: "number", int: true, need: "rule", reads: ["family_unit_share"],
    figure: { g: "homes", n: 5, kind: "int" },
    info: "The bedroom mix. In a rezoning at least 35% of units must have two or more bedrooms, and from 27 Oct 2026 at least 5% three or more. Leave the mix blank and the family-unit rule returns uncertain." },
  { on: "option", key: "units.one_bed", group: "Homes", rowOf: "u", label: "1-bed homes", type: "number", int: true, need: "rule", reads: ["family_unit_share"],
    figure: { g: "homes", n: 6, kind: "int" },
    info: "Counted toward the total; the family share is two-bedroom-plus over all units." },
  { on: "option", key: "units.two_bed", group: "Homes", rowOf: "u", label: "2-bed homes", type: "number", int: true, need: "rule", reads: ["family_unit_share"],
    figure: { g: "homes", n: 7, kind: "int" },
    info: "Counts as a family unit: at least 35% of units must have two or more bedrooms in a rezoning." },
  { on: "option", key: "units.three_bed_plus", group: "Homes", rowOf: "u", label: "3-bed+ homes", type: "number", int: true, need: "rule", reads: ["family_unit_share"],
    figure: { g: "homes", n: 8, kind: "int" },
    info: "Counts as a family unit, and from 27 Oct 2026 at least 5% of units must have three or more bedrooms." },
  { on: "option", key: "units.four_bed", group: "Homes", rowOf: "u", label: "4-bed homes", type: "number", int: true, need: "figure", reads: ["family_unit_share"],
    info: "Four-bedroom homes, BC Housing's 112 m² net each. They count as family units with three or more bedrooms, are placed with the three-bedroom homes on the lowest floors, and are priced at the three-bedroom rents, the tables having no four-bedroom column. Blank is none." },
  { on: "option", group: "Homes", type: "units-live" },
  { on: "option", key: "tenure", group: "Tenure", label: "Tenure", type: "select", need: "run",
    reads: ["rezoning_policy_social_housing", "social_housing_definition", "below_market_rental_policy", "dcl_cac"], options: TENURES,
    // a role asked "rented, or owned?" at 01 is not asked again here (5 Dec 2026, the role pass): the reading sets it
    ask: { stop: 2, q: "Tenure", who: "you", when: () => !READ_ROLES.includes(document.documentElement.dataset.role || ""),
      why: "Social housing pays no development cost levies and rezones under the social housing policy; secured market rental answers to the below-market rental policy." },
    info: "Social housing, as the DCL By-law defines it, is exempt from development cost levies and community amenity contributions and rezones under the social housing policy. Secured market rental answers to the below-market rental policy instead (20% of floor area at 20% below the CMHC average)." },
  { on: "option", key: "legal_form", group: "Tenure", label: "How a group holds it", type: "select", options: LEGAL_FORMS, need: "",
    info: "A cohousing group's legal form: a co-op (non-equity or equity) or a strata. It changes the words and what is left open, not the schedule's count: a co-op is counted as any other tenure, and whether the City reads a non-equity co-op as rental is asked of the City." },
  { on: "option", key: "share_below_hils", group: TERMS_GROUP, rowOf: "t1", label: "Share below HILs", type: "number", share: true, need: "rule",
    reads: ["social_housing_definition"], help: "0.30 = 30%", figure: { g: "terms", n: 13, kind: "number" },
    info: "Housing Income Limits are BC Housing's yearly income ceilings by unit size. The City's social housing definition needs at least 30% of the units for households below the HILs, at rents of at most 30% of income. 0.30 means 30%." },
  { on: "option", key: "max_rent_share_of_income", group: TERMS_GROUP, rowOf: "t1", label: "Max rent / income", type: "number", share: true, need: "rule",
    reads: ["social_housing_definition"], help: "0.30 = 30%",
    info: "The rent ceiling for the HILs units: at most 30% of household income under the City's definition." },
  { on: "option", key: "housing_agreement_years", group: TERMS_GROUP, rowOf: "t1", label: "Agreement (years)", type: "number", int: true, need: "rule",
    reads: ["social_housing_definition"], figure: { g: "terms", n: 14, kind: "int" },
    info: "The City secures social housing by a housing agreement for the longer of 60 years and the life of the building; BC Builds' leases run 60 to 99 years." },
  { on: "option", key: "owner_type_at_completion", group: TERMS_GROUP, label: "Owner at completion", type: "select", need: "rule", reads: ["social_housing_definition"],
    options: [["", "Not sure"], ["non_profit_society", "Non-profit society"], ["housing_cooperative", "Housing co-operative"],
      ["city", "City"], ["province", "Province"], ["canada", "Canada"], ["private", "Private"]],
    info: "The social housing definition needs the building owned by a non-profit society, a housing co-operative, the City, the Province or Canada. A private owner fails it." },
  { on: "option", key: "public_funding", group: TERMS_GROUP, label: "Public funding sought", type: TRI, need: "",
    reads: ["chf_fit", "bc_builds_fit"],
    // asked of a developer (5 Dec 2026, the role pass): a market project by default, the funders' questions on a yes
    ask: { stop: 2, q: "Will you seek public funding?", who: "you", when: () => (document.documentElement.dataset.role || "") === "developer",
      why: "Yes, or not sure, tests the funders' criteria (BC Builds, the Community Housing Fund) and asks their questions. No reads the option as a market project: no program's grant is counted." },
    info: "No: a market developer, a homeowner or a group paying its own way. The funders' criteria are then not read as this option's open items and answer 2 says no funding is sought; the programs stay listed in the ledger. Yes or not sure: the target programs below are tested as before." },
  { on: "option", key: "target_programs", group: TERMS_GROUP, label: "Target programs", type: "programs", need: "rule", reads: ["chf_fit", "bc_builds_fit"],
    info: "The funders whose fit decides the memo's second answer. Programs left unticked are still run and listed in the ledger as information." },
  // read for a housing co-operative's funding (8 Dec 2026, Kai: "focus on cooperatives like https://www.bch-mc.ca/";
  // ffm/coop.py): only the programs that fund a co-op's homes, Build Canada Homes first. The cohousing planner's sheet
  // asks these at its fourth step (coop-sheet.js)
  { on: "option", key: "funding_focus", group: TERMS_GROUP, label: "Funding read for", type: "select", need: "", reads: ["bch_coop_fit"],
    options: [["", "Every program"], ["cooperative", "A housing co-operative"]],
    info: "A housing co-operative: only the programs that fund a co-op's homes are read (Build Canada Homes, BC Builds, the Community Housing Fund, the City's Community Housing Incentive Program), with Build Canada Homes the target unless others are ticked. Every other program is not applicable to the option, and none of them is an open item." },
  { on: "option", key: "coop.non_market", group: TERMS_GROUP, label: "Non-market homes", type: TRI, need: "rule", reads: ["bch_coop_fit"],
    info: "Whether the co-op's homes are non-market: the members' housing charges held at no more than 30% of a household's before-tax income, for the long term. Build Canada Homes' first priority; no reads as not lining up with it." },
  { on: "option", key: "coop.modern_methods", group: TERMS_GROUP, label: "Modern methods", type: TRI, need: "rule", reads: ["bch_coop_fit"],
    info: "Whether the building is factory-built, modular or a standardized design (a design from CMHC's catalogue counts). Build Canada Homes says it looks for modern methods of construction." },
  { on: "option", key: "coop.partners", group: TERMS_GROUP, label: "Partners beside the co-op", type: TRI, need: "rule", reads: ["bch_coop_fit"],
    info: "Whether partners join the co-op: a municipality, a lender, a non-profit, an Indigenous organization. Build Canada Homes says it looks for partnerships; a named source of money counts." },
  { on: "option", key: "rent_tiers_units.market", group: TERMS_GROUP, rowOf: "tiers", label: "Market units", type: "number", int: true, need: "rule",
    reads: ["chf_fit"], figure: { g: "homes", n: 9, kind: "int" },
    info: "The Community Housing Fund's mix: 30% of units at market-ish rents for low to moderate incomes (2026 limits $90,560 under two bedrooms, $146,270 two bedrooms and up), 50% rent-geared-to-income, 20% deep subsidy, each within 2 points. Blank tiers leave the fund's check uncertain." },
  { on: "option", key: "rent_tiers_units.rgi", group: TERMS_GROUP, rowOf: "tiers", label: "RGI units", type: "number", int: true, need: "rule",
    reads: ["chf_fit"], figure: { g: "homes", n: 10, kind: "int" },
    info: "Rent-geared-to-income units: 50% of the total under the Community Housing Fund's 30/50/20 mix." },
  { on: "option", key: "rent_tiers_units.deep_subsidy", group: TERMS_GROUP, rowOf: "tiers", label: "Deep-subsidy units", type: "number", int: true, need: "rule",
    reads: ["chf_fit"], figure: { g: "homes", n: 11, kind: "int" },
    info: "Deep-subsidy (shelter-rate) units: 20% of the total under the Community Housing Fund's 30/50/20 mix." },
  // the accessible homes are the architect's to lay out, so they stay open with the mix (5 Dec 2026)
  { on: "option", key: "accessible_units", group: "Homes", label: "Accessible units", type: "number", int: true, need: "rule",
    reads: ["chf_fit"], figure: { g: "homes", n: 12, kind: "int" },
    info: "The Community Housing Fund needs at least 5% of units accessible (adaptable units are counted separately by the design guidelines)." },
  { on: "option", key: "below_market_unit_share", group: TERMS_GROUP, rowOf: "f2", label: "Below-market share", type: "number", share: true, need: "rule",
    reads: ["bc_builds_fit", "below_market_rental_policy"], help: "of units, 0–1", figure: { g: "terms", n: 15, kind: "number" },
    info: "BC Builds: at least 20% of the units at least 20% below market rent; 1.0 means every unit. The City's below-market rental policy for secured market rental counts floor area instead." },
  { on: "option", key: "below_market_discount", group: TERMS_GROUP, rowOf: "f2", label: "Discount to market", type: "number", share: true, need: "rule",
    reads: ["bc_builds_fit", "below_market_rental_policy"], help: "0.20 = 20%", figure: { g: "terms", n: 16, kind: "number" },
    info: "The discount of those units to market: at least 20% for BC Builds (0.20)." },
  { on: "option", key: "site_control", group: TERMS_GROUP, label: "Site control", type: "select", need: "rule", reads: ["chf_fit"], options: SITE_CONTROL,
    ask: { stop: 2, q: "Site control", who: "you", funders: true,
      why: "The Community Housing Fund's readiness bar: a finalized deal, a purchase agreement, a letter of intent or a council resolution; none yet fails it." },
    info: "Readiness for a funding call. The Community Housing Fund accepts a finalized deal, a purchase agreement, a letter of intent or a council resolution; 'none yet' fails the readiness bar. Construction must also be able to start within 18 months of an award." },
  { on: "option", key: "land_tenure_plan", group: TERMS_GROUP, label: "Land tenure plan", type: "text", need: "rule", reads: ["chf_fit"],
    help: "Leave blank to use the site's; write “to confirm” if unsettled.",
    info: "Who will hold the land. The Community Housing Fund needs a lease of at least 60 years at nominal value, or ownership. Write 'to confirm' while it is unsettled: the check then returns uncertain instead of guessing. The option's own tenure plan overrides the site's." },
  { on: "option", key: "replacement_trees_proposed", group: "Trees", label: "Replacement trees proposed", type: "number", int: true, need: "rule",
    reads: ["tree_replacement"], figure: { g: "drawing", n: 17, kind: "int", label: "Replacement trees" },
    info: "Trees planted after construction. Retained plus replacement trees must reach Schedule C's minimum for the site area; each tree short is $1,000 cash in lieu." },
  { on: "option", key: "finance.land_cost_cad", group: "Money", rowOf: "fin", label: "Land ($)", type: "number", need: "rule", ref: "money", money: true,
    info: "The pro-forma's land line. Leave it blank where the owner is a church, a society or a government on a long lease: the assumptions layer carries the land at a nominal value. On a private site enter the BC Assessment value or the agreed price; blank there leaves the money answer unsure." },
  { on: "option", key: "finance.land_value_cad", group: "Money", rowOf: "fin", label: "The land's value ($)", type: "number", need: "rule", ref: "money", money: true,
    info: "What the land is worth (an assessed or appraised value). Where it comes in for less, the difference is the land owner's contribution, listed in kind in where the money comes from; it is not funding, since the capital cost already carries the land at its price." },
  { on: "option", key: "decision_sought", group: "Option", label: "The decision wanted", type: "text", need: "figure",
    info: "What the memo asks of its reader, in a sentence: a board's approval to spend on pre-development, a funder's comment, a City enquiry. The memo's front sheet prints it; blank says not stated." },
  { on: "option", key: "finance.hard_cost_per_m2_cad", group: "Money", rowOf: "fin", label: "Building cost ($ a m²)", type: "number", need: "rule", ref: "money", money: true,
    info: "A cost consultant's hard cost a square metre for this building. It stands over the tool's base, which is a small wood-frame catalogue figure and is not written for a building over six storeys or for floors that are not homes. Blank uses the base, and the memo says where it does not fit." },
  { on: "option", key: "finance.non_residential_cost_per_m2_cad", group: "Money", rowOf: "fin2", label: "Cost of the floors that are not homes ($ a m²)", type: "number", need: "rule", ref: "money", money: true,
    info: "Community services, childcare or shops cost differently from apartments. Entered, those floors are priced at this rate; blank, at the same rate as the homes, and the memo says so." },
  { on: "option", key: "finance.non_residential_income_cad_year", group: "Money", rowOf: "fin2", label: "Their income ($ a year)", type: "number", need: "rule", ref: "money", money: true,
    info: "Rent from a shop or a childcare, or a contribution to running costs from the organisation that uses the space. Blank means none." },
  { on: "option", key: "finance.non_residential_funding_cad", group: "Money", rowOf: "fin2", label: "Money raised for them ($)", type: "number", need: "rule", ref: "money", money: true,
    info: "A capital campaign, a grant or a partner's contribution toward the space that is not homes, which housing programs do not pay for. It is shown as its own line in what pays for the building." },
  { on: "option", key: "finance.equity_cad", group: "Money", rowOf: "fin", label: "Equity ($)", type: "number", need: "rule", ref: "money", money: true,
    info: "Cash the proponent brings. Blank means none; the funding stack is then grants plus the debt the net operating income can carry." },
  // homes sold (5 Dec 2026, the role pass: a developer's owned homes): no default, so no sale is guessed
  { on: "option", key: "finance.sale_price_per_m2_cad", group: "Money", rowOf: "fin", label: "Sale price ($ a m² of the homes)", type: "number", need: "rule", ref: "money", money: true,
    info: "What homes like these sell for, a square metre of their own floor inside their walls (an appraiser's or a realtor's figure for the area). Read only where the homes are owned and no public funding is sought; the margin is the sales less the capital cost. Blank: no sale is assumed and the money answer is unsure." },
  { on: "option", key: "finance.other_grants_cad", group: "Money", rowOf: "fin", label: "Other grants ($)", type: "number", need: "rule", ref: "money", money: true,
    info: "Grants beyond the Community Housing Fund's provisional per-unit grant, which the pro-forma counts on its own when the fund is targeted." },
  { on: "option", key: "ground_floor_height_m", group: "Building", label: "Ground floor height (m)", type: "number", need: "figure",
    help: "blank = the same as the floors above",
    info: "A shop or community floor taller than the homes above it. The section, the elevations and the building's height then carry it; blank draws every floor at the floor-to-floor height." },
  { on: "option", key: "storey_heights_m", group: "Building", label: "Each storey's height (m)", type: "heights", need: "figure", ref: "drawings",
    help: "4.5, , 3.6",
    info: "A height for each storey, ground floor first, separated by commas: \"4.5, , 3.6\" is a 4.5 m ground floor, the second storey at the floor to floor, a 3.6 m third. A blank keeps the floor to floor; a height under 2.4 m or over 8 m is ignored. A ground floor given here stands over the ground floor height above, and like it is taken only where it is taller than the floor to floor. The section, the elevations, the 3D view and the building's height add them up." },
  { on: "option", key: "unit_area_allowance", group: "Homes", label: "Home sizes, as a factor on BC Housing's areas", type: "number", need: "figure",
    help: "1.00 = the areas as published; blank = 1.10",
    info: "The first layout draws each home at BC Housing's minimum net area times this factor (then 8% for partitions). Blank is 10% over; 1.00 is the published areas; a built scheme with smaller homes may need less. Between 0.8 and 1.5." },
  { on: "option", key: "beds", group: "Homes", label: "Beds (a shelter or shared rooms)", type: "number", int: true, need: "rule", reads: ["shelter_beds"],
    info: "For a shelter or rooms that sleep more than one: the number of beds, beside the homes. The operating table then gives the subsidy a bed a month as well, and for a shelter the rules give the sleeping floor the beds need (4.6 m² a bed space, four beds a room at most)." },
  { on: "option", key: "operator", group: "Option", label: "Who operates the homes", type: "text", need: "rule", ref: "open item",
    ask: { stop: 2, q: "Who will operate the homes?", who: "you", placeholder: "the society itself, or the partner's name", funders: true,
      why: "A funder asks who runs the building before anything else. Blank is an open item where the housing is supportive, transitional or a shelter, or where the land owner is not the proponent." },
    info: "The operator's name, printed in the memo's title block. Where it differs from the proponent, the memo asks for the agreement between them." },
  { on: "option", key: "land_tenure", group: TERMS_GROUP, label: "How the homes' land is held", type: "select", need: "rule", reads: ["chf_fit"],
    // one "Not sure" (24 Nov 2026: "Not sure" and "Still to settle" sat side by side and meant the same; the engine
    // still reads a saved "to_confirm" as unsure)
    options: [["", "Not sure"], ["owned", "Owned by the proponent"], ["lease_60_plus", "A lease of 60 years or more at a nominal rent"], ["lease_shorter", "A shorter lease"], ["air_space_parcel", "An air-space parcel or strata lot"]],
    ask: { stop: 2, q: "How will the land under the homes be held?", who: "you, with the land owner", funders: true,
      why: "The Community Housing Fund needs ownership, or a lease of 60 years or more at a nominal rent. Not sure comes back as an open item." },
    info: "Read by the Community Housing Fund check in place of the free-text land tenure plan: ownership, an air-space parcel or a lease of 60 years or more passes; a shorter lease fails; not sure is uncertain." },
  { on: "option", key: "as_built", group: "Option", label: "A completed project, entered to check the tool", type: TRI, need: "figure",
    info: "Yes puts a line at the head of the memo saying this is a calibration run against a completed project: a fail then shows a limit of the rules, not of the building." },
  // the operator's own figures (23 Nov 2026, proforma.build reads option.operations): each stands over the layer F placeholder
  { on: "option", key: "operations.rent_market_monthly_cad", group: "Operating", rowOf: "op1", label: "Market rent ($ a home a month)", type: "number", need: "rule", ref: "money", ops: true,
    info: "The average rent of the market-tier homes. Blank uses the CMHC survey's figures in layer F." },
  { on: "option", key: "operations.rent_rgi_monthly_cad", group: "Operating", rowOf: "op1", label: "Income-geared rent ($ a home a month)", type: "number", need: "rule", ref: "money", ops: true,
    info: "The average rent the income-geared homes will pay, from the operator's tenant profile. Blank uses BC Housing's own estimate: 30% of an income of 70% of the Housing Income Limit ($1,015 a month for one bedroom or less, $1,260 for two, $1,505 for three, in Vancouver)." },
  { on: "option", key: "operations.rent_deep_monthly_cad", group: "Operating", rowOf: "op1", label: "Deep-subsidy rent ($ a home a month)", type: "number", need: "rule", ref: "money", ops: true,
    info: "Blank uses the income assistance shelter allowance by bedrooms ($500 for one bedroom or less, $695 for two) and 30% of the deep-subsidy income limit for three ($769). Enter 0 for a shelter that charges no rent." },
  { on: "option", key: "operations.operating_cost_per_unit_year_cad", group: "Operating", rowOf: "op2", label: "Operating cost ($ a home a year)", type: "number", need: "rule", ref: "money", ops: true,
    info: "Maintenance, utilities, insurance, administration: the building's own running cost. Blank uses the layer F placeholder." },
  { on: "option", key: "operations.support_staffing_cad_year", group: "Operating", rowOf: "op2", label: "Support staffing ($ a year)", type: "number", need: "rule", ref: "money", ops: true,
    info: "Support workers and services, the cost that decides whether supportive, transitional or shelter housing can open. Never assumed: blank on that kind of housing leaves the money answer unsure and names it as left to a person." },
  { on: "option", key: "operations.operating_subsidy_cad_year", group: "Operating", rowOf: "op3", label: "Operating subsidy ($ a year)", type: "number", need: "rule", ref: "money", ops: true,
    info: "An operating agreement or subsidy the operator has or is seeking. It is set against the running costs; a loan is sized on it only once it is marked confirmed." },
  { on: "option", key: "operations.subsidy_confirmed", group: "Operating", rowOf: "op3", label: "The subsidy is confirmed", type: TRI, need: "rule", ref: "money",
    info: "Yes only with an agreement in hand. Until then the subsidy is shown as sought and the money answer cannot read Likely on it." },
  { on: "option", key: "operations.subsidy_term_years", group: "Operating", rowOf: "op3", label: "Its term (years)", type: "number", need: "rule", ref: "money", ops: true,
    info: "How long the operating agreement runs. A loan is sized on the subsidy only where the term covers the loan's amortization (40 years here); a 3 to 5 year agreement is renewed, so the building depends on that renewal and the money answer says so." },
  { on: "option", key: "operations.replacement_reserve_per_unit_year_cad", group: "Operating", rowOf: "op4", label: "Replacement reserve ($ a home a year)", type: "number", need: "rule", ref: "money", ops: true,
    info: "The operator's contribution to the capital replacement reserve. Blank uses the declared placeholder ($600 a home)." },
  { on: "option", key: "operations.vacancy_rate", group: "Operating", rowOf: "op4", label: "Vacancy and bad debt (%)", type: "number", need: "rule", ref: "money", ops: true,
    info: "The share of gross rent lost to vacancy and arrears, as a percent (2) or a share (0.02): both read as 2%; at most 50%. Blank uses the CMHC survey's market vacancy rate (3.7%), which is high for rent-geared-to-income homes with a waitlist." },
  { on: "option", key: "operations.operating_cost_per_bed_year_cad", group: "Operating", rowOf: "op4", label: "Running cost a bed a year, beds beside homes ($)", type: "number", need: "rule", ref: "money", ops: true,
    info: "For shelter beds in a building that also has homes: the operator's running cost a bed. Blank costs each bed as a home and says so; a shelter with no homes uses the operating cost above, a bed a year." },
  // a budget per part of a mixed building (26 Nov 2026; the 25 Nov panel: a shelter, supportive homes and rental homes on
  // one budget): each staffed part's own figures, shown only where the option has that part beside its homes
  { on: "option", key: "operations.parts.supportive.operating_cost_cad_year", group: "Operating", label: "Supportive homes: running cost ($ a home a year)", type: "number", need: "rule", ref: "money", ops: true, part: "supportive", only: o => hasPart(o, "supportive"),
    info: "The supportive homes' own running cost a home; blank costs them as the other homes." },
  { on: "option", key: "operations.parts.supportive.staffing_cad_year", group: "Operating", label: "Supportive homes: support staffing ($ a year)", type: "number", need: "rule", ref: "money", ops: true, part: "supportive", only: o => hasPart(o, "supportive"),
    info: "The staffing the supportive homes run on, for that part alone. Never assumed." },
  { on: "option", key: "operations.parts.supportive.operating_subsidy_cad_year", group: "Operating", label: "Supportive homes: operating subsidy ($ a year)", type: "number", need: "rule", ref: "money", ops: true, part: "supportive", only: o => hasPart(o, "supportive"),
    info: "The subsidy for the supportive homes, from their own agreement." },
  { on: "option", key: "operations.parts.supportive.subsidy_confirmed", group: "Operating", label: "Supportive homes: their subsidy is confirmed", type: TRI, need: "rule", ref: "money", part: "supportive", only: o => hasPart(o, "supportive"),
    info: "Ticked where the supportive homes' subsidy agreement is in hand." },
  { on: "option", key: "operations.parts.shelter.staffing_cad_year", group: "Operating", label: "Shelter beds: support staffing ($ a year)", type: "number", need: "rule", ref: "money", ops: true, part: "shelter", only: o => hasPart(o, "shelter"),
    info: "The staffing the shelter runs on, for that part alone. Never assumed." },
  { on: "option", key: "operations.parts.shelter.operating_subsidy_cad_year", group: "Operating", label: "Shelter beds: operating subsidy ($ a year)", type: "number", need: "rule", ref: "money", ops: true, part: "shelter", only: o => hasPart(o, "shelter"),
    info: "The subsidy for the shelter, from its own agreement (BC Housing's Emergency Shelter Program pays a shelter's running costs)." },
  { on: "option", key: "operations.parts.shelter.subsidy_confirmed", group: "Operating", label: "Shelter beds: their subsidy is confirmed", type: TRI, need: "rule", ref: "money", part: "shelter", only: o => hasPart(o, "shelter"),
    info: "Ticked where the shelter's agreement is in hand." },
  { on: "option", key: "operations.subsidy_source", group: "Operating", label: "Who pays the subsidy", type: "text", need: "rule", ref: "money", ops: true,
    info: "The funder and the agreement, in a few words; it prints beside the figure." },
  { on: "option", key: "rezoning_path", group: "Rezoning path", label: "Rezoning path", type: "text", need: "rule",
    reads: ["district_outright_fsr", "district_outright_height"], help: "Empty means outright only.", figure: { g: "envelope", n: 1, kind: "text" },
    info: "Blank means the option must fit outright. Name a path (CD-1 under the Interim Rezoning Policy for Social Housing, an ODP amendment) and the memo answers 'by rezoning' through that policy; the outright rules then read as the ask, not as a fail." },
  { on: "option", key: "notes", group: "Notes", label: "Notes", type: "textarea", need: "", ref: "note",
    info: "Placeholders, assumptions and what still needs checking. The memo prints them." },
  // levels below grade (9 Dec 2026, ffm/basement.py; Kai: "allow creation of basement levels for storage etc or for parking
  // in the case of mid and high rises"): under the ground floor's plate, its cores running down; not floor area the FSR reads
  { on: "option", key: "basement.levels", group: "Below grade", label: "Basement levels", type: "number", int: true, need: "figure", ref: "drawings",
    help: "0 to 4; blank = none",
    info: "Levels below grade under the building's ground floor, 3.0 m floor to floor (a placeholder). The cores run down with their stairs and elevator; each level takes a ramp, a drive aisle and stalls where the plate is deep enough, storage lockers for the homes, and the services the ground floor could not hold. Not counted in the floor area the FSR reads, and not costed: the memo says both." },
  { on: "option", key: "basement.parking", group: "Below grade", label: "Parking on them", type: TRI, need: "figure", ref: "drawings", only: o => hasBasement(o),
    info: "Blank or yes lays out parking: stalls 2.6 × 5.5 m at right angles to a 6.7 m aisle, a ramp 24 m long at 12.5% (placeholders, not the Parking By-law's sizes). A plate under 12.2 m deep holds no row of stalls, and the memo says why. No lays out storage and services only." },
  { on: "option", key: "basement.storage", group: "Below grade", label: "Storage lockers", type: TRI, need: "figure", ref: "drawings", only: o => hasBasement(o),
    info: "Blank or yes gives each home a locker, about 2 m² with its share of the aisle (a placeholder), in the floor the parking leaves." },
  // read by a rule; in the schedule only with levels below grade to put the stalls on
  { on: "option", key: "parking_spaces", group: "Below grade", label: "Parking stalls asked", type: "number", int: true, need: "", reads: ["parking_minimums"], only: o => hasBasement(o),
    help: "blank = as many as fit",
    info: "No minimum off-street parking applies in Vancouver since June 2024; the count is reported as information. With basement levels, the plans lay out this many stalls (blank: as many as fit) and say how many fit. Bicycle spaces are set by the Parking By-law at the development permit stage." },
  { on: "option", key: "bicycle_spaces", label: "Bicycle spaces", type: "number", need: "", reads: ["parking_minimums"],
    info: "Reported as information; the Parking By-law sets the minimum at the development permit stage." },
];

/* The schedule's layout for one file: its groups in order, the fields of a row together. */
function layoutOf(on) {
  const groups = [];
  for (const f of FIELDS.filter(x => x.on === on && x.group)) {
    let g = groups.find(x => x.group === f.group);
    if (!g) groups.push(g = { group: f.group, fields: [] });
    if (f.rowOf) {
      let r = g.fields.find(x => x.row && x.id === f.rowOf);
      if (!r) g.fields.push(r = { row: true, id: f.rowOf, fields: [] });
      r.fields.push(f);
    } else g.fields.push(f);
  }
  // the funders' terms after the tenure they qualify (their first row, the land agreement, is defined earlier)
  const ti = groups.findIndex(g => g.group === TERMS_GROUP);
  if (ti >= 0) {
    const [terms] = groups.splice(ti, 1), at = groups.findIndex(g => g.group === "Tenure");
    groups.splice(at >= 0 ? at + 1 : groups.length, 0, terms);
  }
  return groups;
}

export const SITE_FIELDS = layoutOf("site");

export const OPTION_FIELDS = layoutOf("option");

export const fieldOf = (on, key) => FIELDS.find(f => f.on === on && f.key === key) || null;

/* A share (0 to 1 in the file) is shown and typed as a percentage on the manager's stage (17 Nov 2026: "Share below
   HILs 0.7"); these two convert between the file's figure and the one on screen. */
export const isShare = key => !!(fieldOf("option", key) || {}).share;
export const shareToScreen = (key, v) => (isShare(key) && typeof v === "number" ? Math.round(v * 1000) / 10 : v);
export const shareFromScreen = (key, v) => (isShare(key) && typeof v === "number" && Number.isFinite(v) ? Math.round(v * 10) / 1000 : v);

/* A coded value in words, from the field's own options (non_profit_society → "non-profit society"), so no
   identifier from a file reaches a sentence on screen or on paper. */
export function optWord(on, key, v) {
  if (v == null || v === "" || typeof v === "object") return "";
  const f = fieldOf(on, key);
  // the field's options, else the ones its question offers (the owner's type: "municipality" → "the City")
  const opts = (f && (f.options || (f.ask && f.ask.options))) || [];
  const o = opts.find(([x]) => String(x) === String(v));
  const w = o ? o[1] : String(v).replace(/_/g, " ");
  // the first letter only goes to lower case, so a proper noun after it keeps its capital ("the City")
  return w.charAt(0).toLowerCase() + w.slice(1);
}

/* The tenure in words, lower case: a group's legal form where it has one, with what the schedule counts it as (8 Dec 2026,
   the cohousing walk-through: a co-op read "owned, to live in or to sell" at 02 and in the title block), else the
   tenure's own word. */
export function tenureWords(o) {
  o = o || {};
  const form = LEGAL_FORM_SHORT[o.legal_form];
  const t = optWord("option", "tenure", o.tenure);
  if (!form) return t;
  return o.tenure === "other" || !o.tenure ? `${form}, counted as any other tenure` : `${form}, read as ${t}`;
}

/* Who reads a field and why, by key (the site's entry where both files share a key). */
const FIELD_META = {};

for (const f of FIELDS) if (f.key && !FIELD_META[f.key]) FIELD_META[f.key] = { need: f.need || "", info: f.info, reads: f.reads || [], ref: f.ref || "" };

/* The suggested figures the manager decides on at stop 2, in the order the memo reads them: [key, label, kind]. */
export const GUIDE_FIELDS = FIELDS.filter(f => f.figure).sort((a, b) => a.figure.n - b.figure.n).map(f => [f.key, f.figure.label || f.label, f.figure.kind]);

/* The three money figures only the manager knows: [key, label]. */
export const FINANCE_FIELDS = FIELDS.filter(f => f.money).map(f => [f.key, f.label]);
export const OPERATING_FIELDS = FIELDS.filter(f => f.ops).map(f => [f.key, f.label, f.type, f.part || null]);

/* Whether the option asks for levels below grade (ffm/basement.py `spec`: a count, or {levels}). Pure. */
export function hasBasement(option) {
  const b = (option || {}).basement;
  const n = typeof b === "number" ? b : b && typeof b === "object" ? Number(b.levels) : 0;
  return Number.isFinite(n) && n >= 1;
}

/* Whether an option has a part of a mixed building beside its homes (26 Nov 2026): supportive homes among independent
   ones, or shelter beds beside homes. The per-part operating figures show only then (proforma's `split`). Pure. */
export function hasPart(option, part) {
  const o = option || {}, homes = Object.values(o.units || {}).reduce((t, v) => t + (Number(v) || 0), 0);
  const kind = String(o.housing_type || "independent");
  if (part === "supportive") return kind === "independent" && Number(o.supportive_units) > 0 && homes > Number(o.supportive_units);
  if (part === "shelter") return Number(o.beds) > 0 && homes > 0;
  return false;
}

/* City staff by role, never by name (5 Dec 2026, the wish list's piece 6): the choices a recorded staff answer takes,
   the keys and words of engine.STAFF_ROLES. */
export const STAFF_ROLES = [["enquiry_officer", "An enquiry officer at the Development and Building Services Centre"], ["project_facilitator", "A project facilitator"],
  ["rezoning_planner", "A rezoning planner"], ["area_planner", "The area's planner"], ["heritage_planner", "A heritage planner"],
  ["engineering", "Engineering services staff"], ["other", "City staff, role not recorded"]];

/* What the rules leave to a person, asked in the flow: the site's at stop 1, the option's at stop 2. */
/* (20 Nov 2026) `why`: what the answer changes, in a few words; `where`: [where to find it, its public URL if any];
   `examples`: suggestions a text answer offers (a datalist), for a question that takes a phrase. */
export const ANSWERS = Object.fromEntries(FIELDS.filter(f => f.ask).map(f => [f.key, {
  // `funders`: asked only where public funding may be sought (route-stage.js askedHere)
  // `staff`: City staff can answer it, so the answer can be recorded as theirs (engine.STAFF_READS holds the same keys)
  on: f.on, stop: f.ask.stop, who: f.ask.who, when: f.ask.when || null, funders: !!f.ask.funders, staff: !!f.ask.staff, label: f.ask.q, placeholder: f.ask.placeholder || "",
  why: f.ask.why || "", where: f.ask.where || null, examples: f.ask.examples || null, optionsFor: f.ask.optionsFor || null,
  kind: f.ask.kind || (f.type === TRI ? "tri" : f.type === "select" ? "select" : f.type === "number" ? "number" : "text"), options: f.ask.options || f.options || [] }]));

const NEED_WORD = { run: "needed to run", rule: "read by a rule; blank means uncertain", figure: "drawings only" };

/* The CD-1 number of a site zoned CD-1 (as rules_loader.cd1_number): the site's cd1_bylaw_number, else the number in
   "CD-1 (324)"; null for any other district or a CD-1 with no number known. */
export function cd1Of(district, given) {
  const m = String(district || "").match(/^\s*CD-1(?![0-9A-Za-z])\s*(?:\(\s*([0-9A-Za-z]+)\s*\))?/i);
  if (!m) return null;
  let v = given != null && given !== "" ? String(given).trim() : (m[1] || "");
  if (!v) return null;
  const f = Number(v);
  if (Number.isFinite(f) && Number.isInteger(f)) v = String(f);
  return v.toUpperCase();
}

/* The site's district as the rules read it (rules_loader.district_of): "CD-1 (324)" for a CD-1 whose number is known. */
export function districtOf(site) {
  const d = (site && site.zoning_district) || "";
  const n = cd1Of(d, site && site.cd1_bylaw_number);
  return n ? `CD-1 (${n})` : d;
}

/* A rule applies to this site's district, or to every district. A rule keyed to CD-1 numbers (applies_to_cd1) applies
   only to a CD-1 site with one of them, as Rule.applies_to in the engine. */
export function appliesHere(r, district, cd1) {
  const nums = r.applies_to_cd1 || [];
  if (nums.length) {
    const n = cd1Of(district, cd1);
    return n != null && nums.some(x => String(x).trim().toUpperCase() === n);
  }
  const ds = r.applies_to_districts || [];
  if (!ds.length || ds.includes("*")) return true;
  const d = String(district || "").toUpperCase();
  return ds.some(x => x.toUpperCase() === d || (d.startsWith(x.toUpperCase() + "-") && !x.includes("-")));
}

/* The two streets of a corner lot, from the lookup's parcel record; empty for a lot on one street. */
export function cornerStreets(site) {
  const st = site && site.parcel && site.parcel.street;
  if (!st || !st.cross_street || !st.name) return [];
  return [st.name, st.cross_street.name];
}
