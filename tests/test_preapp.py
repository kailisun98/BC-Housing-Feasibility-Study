"""The architect's PDF is a pre-application package for the City (8 Dec 2026, Kai: "For the architect view, the PDF
generated should be laid out with the information showing like a preapplication to the city"), redesigned the same day
as the precedent's spreads with a generation flow (Kai: "lay it out like two 11x17 pages side by side like the
precedent. also the preapplication pdf page should have a generation flow. there should be somewhere to input office
name etc.", and "project overview should show current existing stats vs proposed stats").

The package is built in the page (ffm/ui/preapp.js) from the run the page holds, after its flow (preapp-flow.js), so
these are checks on the modules' text: the page sizes, the sheets, the planner's words, that nothing the tool writes for
its own users or any money reaches the City, that every plan is drawn to Kai's conventions, the wiring, and that the
office's details stay in the browser.
"""

import re
import unittest
from pathlib import Path

UI = Path(__file__).resolve().parent.parent / "ffm" / "ui"


def read(name):
    return (UI / name).read_text(encoding="utf-8")


def code(name):
    """The module without its comments, for what it prints rather than what it says of itself."""
    s = re.sub(r"/\*.*?\*/", "", read(name), flags=re.S)
    return re.sub(r"(?m)^\s*//.*$|\s//\s.*$", "", s)


class TheSpreads(unittest.TestCase):
    def setUp(self):
        self.js = read("preapp.js")

    def test_every_page_prints_on_its_own_eleven_by_seventeen_sheet(self):
        self.assertIn('export const PREAPP_TITLE = "Preliminary Project Inquiry"', self.js)
        self.assertIn("export function preappDocument(run, info = {})", self.js)
        # printed, every page is a 17 x 11 sheet (9 Dec 2026, Kai: "when i print as PDF. it should publish as 11x17
        # sheets i can print out on paper"); on the screen they stand two to a spread, as the precedent's
        self.assertIn("@page { size: 17in 11in; margin: 0; }", self.js)
        self.assertNotIn("size: 34in", self.js)
        # one sheet size throughout, the cover too: a browser's print dialog (the web build's only way to a PDF) gives
        # every sheet the first one's size, and a 17 x 11 cover squeezed each spread to half its width (Kai, 8 Dec 2026)
        self.assertNotIn("@page cover", self.js)
        self.assertNotIn("page: cover", self.js)
        # the cover alone on the first spread's right page on the screen, its left page white (9 Dec 2026, Kai's markup:
        # "first spread should be single page, just this page"), with no drawing and no statistics; printed, the white
        # page and a blank that only filled the last spread are left off
        self.assertIn('<div class="spread cover"><div class="pg l cv-left"></div><div class="pg r cv-front">${pages[0].body}</div></div>', self.js)
        self.assertNotIn("cv-art", self.js)
        self.assertIn(".spread { display: flex; width: 34in; height: 11in;", self.js)
        self.assertIn(".pg { position: relative; flex: 0 0 17in; width: 17in; height: 11in;", self.js)
        self.assertIn(".spread { display: block; width: 17in; height: auto; overflow: visible; }", self.js)
        self.assertIn(".pg { break-after: page; page-break-after: always; }", self.js)
        self.assertIn(".cover .cv-left, .spread:last-child .pg.blank:last-child { display: none; }", self.js)
        paper = read("paper.js")
        self.assertNotIn("34 × 11", paper)
        self.assertIn("every page is an 11 × 17 sheet", paper)
        # a page's number is its place; a left page is footed with the office, a right with the project
        self.assertIn('s = n % 2 === 0 ? "l" : "r"', self.js)
        self.assertIn('class="rf l"><span class="pn">${n}</span>${office', self.js)
        self.assertIn('class="rf r"><b>${h(project)}</b> ${PREAPP_TITLE}<span class="pn">${n}</span>', self.js)
        # a divider opens on a left page: a field of the office's colour, the section's title beside it
        self.assertIn('kind: "field"', self.js)
        self.assertIn('kind: "divider"', self.js)

    def test_the_sheets_of_an_inquiry(self):
        for title in ["Project Team", "Letter of Intent", "Letter of Intent, continued", "Table of Contents", "Site Overview",
                      "Project Overview", "Policy Context", "Site and Context", "Existing Site and Trees", "Code Site Plan",
                      "Massing in Context", "Section and Height", "Unit Composition", "Homes, Program and Stacking", "Shadows",
                      "Preliminary Elevations", "Questions for City Staff", "Floor Plans", "Area Schedule",
                      "Zoning and Code Clauses", "Sources", "About this Package"]:
            self.assertRegex(self.js, rf'<h2 class="pt">{re.escape(title)}</h2>', title)
        for title in ("Variances Sought", "Beyond the Zoning in Force", "Departures from the CD-1"):
            self.assertIn(f'"{title}"', self.js)
        self.assertIn('{ 1: "Introduction", 2: "Site Context & Analysis", 3: "Preliminary Proposal", 4: "Appendices" }', self.js)

    def test_the_overview_reads_the_lot_and_its_zoning_against_the_proposal(self):
        body = self.js[self.js.index("function overviewTable("):self.js.index("const CSS = `")]
        # one column for the lot and the zoning in force (9 Dec 2026, Kai's markup: "omit this column, fill in site
        # information as Existing and permitted"); what stands on the lot today is on the Site Overview
        self.assertNotIn("<th>Existing</th>", body)
        self.assertIn('"Permitted, CD-1" : `Existing and permitted, ', body)
        for col in ("<th>Proposed</th>", "<th>As read</th>", "<th>Sought, "):
            self.assertIn(col, body)
        for row in ("Zoning", "Site area", "Frontage × depth", "Use", "Floor area", "Floor space ratio", "Height", "Site coverage",
                    "Front yard", "Side yards", "Exterior side yard", "Rear yard", "Homes", "Homes by type", "Family homes", "Tenure",
                    "Parking", "Bicycles", "Trees"):
            self.assertIn(f'["{row}", ', body, row)
        # a cell with no figure says why, never a dash or a blank
        for words in ("Not checked", "Not given", "Not set"):
            self.assertIn(words, body)
        # the site the zoning asks for, checked ("should be checked and added"); parking and bicycles to the Parking By-law
        self.assertIn("permitted.siteMin", body)
        self.assertIn("permitted.frontage", body)
        self.assertIn("parkingRule()", body)
        self.assertIn("Set by the Parking By-law", body)
        # no funder's guideline as the zoning's ("this is inaccurate")
        self.assertNotIn('? "BC Housing\'s minimum areas"', body)
        # the zoning in force from the rule stack, as the planner's schedule reads it
        self.assertIn("scheduleIn(inForce)", self.js[self.js.index("function zoningSides("):self.js.index("function overviewTable(")])

    def test_the_schedules_set_their_least_site(self):
        import json
        rules = json.loads((UI.parent.parent / "rules" / "a_zoning_district.json").read_text(encoding="utf-8"))
        rules = rules["rules"] if isinstance(rules, dict) else rules
        def params(rid):
            vs = [v for r in rules if r.get("id") == rid for v in (r.get("versions") or [r])]
            return (vs[-1].get("params") or {}) if vs else {}
        rt3, r31 = params("cov.rt3.setbacks"), params("cov.r3.setbacks")
        self.assertEqual(rt3["site_area_min"]["m2"], 510)
        self.assertEqual(rt3["site_frontage_max"]["m"], 15.3)
        self.assertEqual(r31["site_area_min"]["m2"], 460)
        self.assertIn("site_frontage_none", r31)

    def test_the_letter_summarizes_the_rezoning(self):
        # Kai's markup on the summary: "should summarize the rezoning changes"
        self.assertIn("<h4>What the Rezoning Changes</h4>", self.js)
        self.assertIn("${changesHtml}", self.js)

    def test_the_contents_on_a_right_page_and_dividers_alone(self):
        # "move to right spread": a white left page before it where it would fall on a left
        self.assertIn('if ((pages.length + 1) % 2 === 0) pages.push({ sec: 0, kind: "blank"', self.js)
        # "delete, not necessary": a divider is its section's title alone
        self.assertNotIn("dv-list", self.js)

    def test_a_policy_that_asks_nothing_of_the_rezoning_is_left_out(self):
        # "this does not apply in this specific rezoning?": SSMUH asks nothing of a rezoning; the below-market policy
        # only where the floor area sought calls for below-market homes
        self.assertIn('r.check === "ssmuh_minimum_units" && ["rezoning", "approved"].includes(route)', self.js)
        self.assertIn('r.check === "below_market_rental_policy" && !asksBmr', self.js)
        self.assertIn("/below-market/i.test(String(fsrRow.finding", self.js)

    def test_the_form_against_the_rezoning_and_the_grey_mass_named_rightly(self):
        # "show vs the rezoning path allowances"
        self.assertIn('class="list form-cmp"', self.js)
        self.assertIn("[`${district}, sought`, ZF.sought], [`${inForce || \"In force\"}, today`, ZF.permitted]", self.js)
        # the grey mass is the tested district's, not the zoning in force's
        self.assertIn("const greyName = tested ? `${district} would allow`", self.js)
        self.assertNotIn("the mass ${h(inForce || \"the zoning\")} allows outright", self.js)

    def test_the_program_lists_what_the_plans_place(self):
        self.assertIn("function placedProgram(lay)", self.js)
        self.assertNotIn("placed[b.key] ?? b.count", self.js)
        self.assertIn('<h3 class="gap">Floor by Floor</h3>', self.js)

    def test_a_corner_is_never_called_interior(self):
        self.assertIn("const corner = !!(cross || site.corner_lot", self.js)
        # "Expo Blvd" and the frame's "Expo Boulevard" are one street, never the lot's cross street
        self.assertIn("const sameStreet = (a, b) =>", self.js)
        self.assertIn('boulevard: "blvd"', self.js)

    def test_a_tested_districts_mass_and_limit_are_named_for_it(self):
        # the grey mass and the line drawn under a tested district are R3-1's, not "outright" RT-3's
        self.assertIn("tested ? `${district}'s height limit`", self.js)
        self.assertIn("const greyLabel = s =>", self.js)
        for fig in ("axon = greyLabel(", "section = greyLabel(", "progAxon = greyLabel(", "${greyLabel(sheetAt(drawingOnly(S.elevations)"):
            self.assertIn(fig, self.js)

    def test_a_licence_line_reads_as_its_own_sentence(self):
        self.assertIn("const creditOf = (a, what) =>", self.js)
        self.assertNotIn("Context from ${h(ctx.osm.attribution", self.js)

    def test_the_site_plan_has_a_legend_sidewalks_and_one_ground(self):
        # "always show a legend", "why are there two tones? also show the sidewalks.", "existing footprint can be removed"
        self.assertIn("const keyOf = items =>", self.js)
        # its own class: the floor plans' .key is placed absolutely at the page's foot, and a legend that took it sat
        # over the drawing's scale bar
        self.assertIn('const keyOf = items => `<span class="lgd">', self.js)
        self.assertIn("  .lgd { display: flex;", self.js)
        self.assertIn("${keyOf(planKey)}<b>Site plan in context.</b>", self.js)
        self.assertIn('masses: (mView.masses || []).filter(x => x.name !== "outright")', self.js)
        self.assertIn("{ aspect: PLAN_BOX[0] / PLAN_BOX[1], paper: true, sidewalks: true }", self.js)
        plan = read("figures/plan.js")
        self.assertIn("export function figPlan(m, ctx, fsIn = null, opts = {})", plan)
        # the sidewalks moved to figures/common.js with the City's and OpenStreetMap's records (tests/test_sidewalks.py)
        self.assertIn("drawnSidewalks(ctx, m, !!opts.sidewalks)", plan)
        self.assertIn('clip-path="url(#${clipId})"', plan)
        # FIG 01 in the tool passes no options and keeps its own ground, the grey run past the frame as far as the
        # context does (9 Dec 2026, Kai: "the two shades here in the background look bad")
        self.assertIn("(ctx.osm && !opts.paper", plan)
        self.assertIn("const pad = 3 * Math.max(FW, FH);", plan)
        self.assertIn('fill="${HALF.parcel}"/>`; })()', plan)

    def test_the_planners_words_not_the_tools(self):
        js = code("preapp.js")
        for words in ("Exceeds: variance sought", "Exceeds: rezoning sought", "Below minimum: relaxation sought", "Staff to advise",
                      "For information", '"Meets"', "Set by the rezoning"):
            self.assertIn(words, js)
        self.assertNotIn("STATUS_WORD", js)
        # the three routes, as a planner states them
        self.assertIn("Not allowed: this proposal needs a rezoning", js)
        self.assertIn("Not applicable: the CD-1 governs.", js)
        self.assertIn('row("Rezoning", "Not required.")', js)
        self.assertIn("The decision rests with the Director of Planning; this package states the request, not the outcome.", js)

    def test_one_count_of_homes_the_plans_own(self):
        self.assertIn("lay.area_schedule && lay.area_schedule.totals && lay.area_schedule.totals.homes", self.js)
        self.assertIn("const homesTotal = drawn ||", self.js)

    def test_the_letter_asks_in_our_voice_six_questions_at_most(self):
        js = code("preapp.js")
        self.assertIn("We Ask Staff to Advise On", js)
        self.assertIn(".slice(0, 6)", js)
        self.assertRegex(js, r"We propose a \$\{")
        self.assertIn("or advise what they would?", js)

    def test_it_says_it_is_not_the_citys(self):
        self.assertIn("not affiliated with, reviewed by or a position of", self.js)
        self.assertIn("not legal or planning advice", self.js)

    def test_no_money_and_no_note_the_tool_writes_for_itself(self):
        js = code("preapp.js")
        self.assertNotIn("proforma", js)
        self.assertIn("function noMoney(", js)
        for leak in ("beside the run", "site.notes", "fingerprint", "stamp.hash", "isDraft", "roleProfile", "u.action"):
            self.assertNotIn(leak, js, leak)
        # another site's report is not this one's source
        self.assertIn("elsewhere(s)", js)

    def test_the_floor_plans_follow_the_drawing_conventions(self):
        body = self.js[self.js.index("function floorSvg("):self.js.index("function floorGroups(")]
        # dimensions pulled to the right and the foot, on thin lines
        self.assertIn("dimH = foot + 14, dimV = right + 14", body)
        self.assertIn('stroke-width="0.3"', body)
        # the north arrow in the bottom right corner, beside the scale bar under the plan
        self.assertRegex(body, r"northArrow\(Math\.min\(boxW - 12, dimV \+ \d+\), foot \+ \d+")
        self.assertIn("bx = plate.x, by = foot + 32", body)
        # every plan at one standard scale, said as what it is
        self.assertIn("plansLayout(", self.js)
        self.assertIn("Program blocking · scale 1:", self.js)

    def test_it_never_imports_the_memo_paper(self):
        # paper.js is loaded lazily and imports this module: the other way round would be a cycle
        self.assertNotRegex(self.js, r'from "\./paper\.js"')


class TheFlow(unittest.TestCase):
    def test_the_architects_pdf_and_print_go_through_the_flow(self):
        paper = read("paper.js")
        self.assertIn('import { preappDocument } from "./preapp.js";', paper)
        self.assertIn('import { preappFlow } from "./preapp-flow.js";', paper)
        self.assertIn('const preapp = mode === false && state.mode === "architect";', paper)
        self.assertIn('await preappFlow(run, { action: "pdf" })', paper)
        self.assertIn("export async function printRun(run)", paper)
        self.assertIn('await preappFlow(run, { action: "print" })', paper)
        self.assertIn("p.printRun(state.run)", read("main.js"))

    def test_the_flow_asks_what_only_the_applicant_knows(self):
        flow = read("preapp-flow.js")
        for part in ('"The office"', '"The submission"', '"The team"', '"The lot today"', '"The letter"', '"Questions for staff"', '"Check and make"'):
            self.assertIn(part, flow)
        for key in ("office.name", "office.logo", "office.accent", "project.legal", "project.cd1.bylaw", "project.policy",
                    "project.existing.homes", "project.existing.rental", "opt.why"):
            self.assertIn(key, flow, key)
        self.assertIn("const MAX_QUESTIONS = 6;", flow)
        # only a missing office name or no homes stops the package
        self.assertIn("block: true", flow)

    def test_the_office_is_asked_earlier_too(self):
        issue = read("issue.js")
        self.assertIn('import { officeInfo, setOffice } from "./office.js";', issue)
        self.assertIn('name="office"', issue)

    def test_the_pid_is_found_in_the_citys_records(self):
        # Kai: "for PID I meant that you should locate and find the PID/legal description"
        flow = read("preapp-flow.js")
        self.assertIn('import { cityLegal } from "./core/api.js";', flow)
        self.assertIn("if (!String(D.project.legal || \"\").trim()) lookLegal();", flow)
        self.assertIn('legal_from = { source: "city"', flow)
        api = read("core/api.js")
        fields = re.search(r'const LEGAL_FIELDS = "([^"]+)"', api).group(1).split(",")
        self.assertIn("pid", fields)
        # the tax report's values are never asked for, so never printed
        for money in ("current_land_value", "current_improvement_value", "previous_land_value", "tax_levy"):
            self.assertNotIn(money, fields)
            self.assertNotIn(money, api)

    def test_the_offices_details_stay_in_this_browser(self):
        office = read("office.js")
        self.assertIn('const OFFICE_KEY = "ffm.office";', office)
        self.assertIn("localStorage", office)
        for name in ("office.js", "preapp-flow.js"):
            src = code(name)
            for net in ("fetch(", "postJSON", "api(", "XMLHttpRequest", "sendBeacon"):
                self.assertNotIn(net, src, f"{name} sends {net}")

    def test_the_memo_itself_is_memo_pdf(self):
        html = read("index.html")
        self.assertIn('id="pdf-memo-btn"', html)
        self.assertIn('class="for-architect"', html)
        self.assertIn('p.exportPdf("memo")', read("main.js"))
        self.assertIn('$("#pdf-memo-btn").disabled = !on;', read("runs.js"))
        css = read("app.css")
        self.assertIn(':root:not([data-mode="architect"]) #pdf-memo-btn', css)

    def test_the_button_says_what_it_gives(self):
        self.assertIn('"Pre-application PDF"', read("modes.js"))

    def test_paper_fit_is_shared_not_duplicated(self):
        self.assertIn("export function paperFit(", read("figures/common.js"))
        self.assertNotIn("function paperFit(", read("paper.js"))

    def test_the_axon_has_its_floor_levels(self):
        # fig3d drew the floor lines with storeyZs and never imported it: every axon of a proposed mass threw
        fig = read("figures/fig3d.js")
        self.assertIn('import { storeyZs } from "./section.js";', fig)
        self.assertIn("export function storeyZs(", read("figures/section.js"))


if __name__ == "__main__":
    unittest.main()
