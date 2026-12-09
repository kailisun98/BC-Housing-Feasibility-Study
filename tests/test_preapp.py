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

    def test_two_eleven_by_seventeen_pages_to_every_pdf_page(self):
        self.assertIn('export const PREAPP_TITLE = "Preliminary Project Inquiry"', self.js)
        self.assertIn("export function preappDocument(run, info = {})", self.js)
        self.assertIn("@page { size: 34in 11in; margin: 0; }", self.js)
        # one sheet size throughout, the cover too: a browser's print dialog (the web build's only way to a PDF) gives
        # every sheet the first one's size, and a 17 x 11 cover squeezed each spread to half its width (Kai, 8 Dec 2026)
        self.assertNotIn("@page cover", self.js)
        self.assertNotIn("page: cover", self.js)
        self.assertIn('<div class="spread cover"><div class="pg l cv-left">${pages[0].art}</div><div class="pg r cv-front">${pages[0].body}</div></div>', self.js)
        self.assertIn(".spread { display: flex; width: 34in; height: 11in;", self.js)
        self.assertIn(".pg { position: relative; flex: 0 0 17in; width: 17in; height: 11in;", self.js)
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

    def test_the_overview_reads_existing_permitted_and_proposed(self):
        body = self.js[self.js.index("function overviewTable("):self.js.index("const CSS = `")]
        for col in ("<th>Existing</th>", "<th>Permitted, ", "<th>Proposed</th>", "<th>As read</th>", "<th>Sought, "):
            self.assertIn(col, body)
        for row in ("Zoning", "Site area", "Frontage × depth", "Use", "Floor area", "Floor space ratio", "Height", "Site coverage",
                    "Front yard", "Side yards", "Rear yard", "Homes", "Homes by type", "Family homes", "Tenure", "Parking",
                    "Bicycles", "Trees"):
            self.assertIn(f'["{row}", ', body, row)
        # a cell with no figure says why, never a dash or a blank
        for words in ("Not known: survey", "Not provided", "Not checked", "Not applicable"):
            self.assertIn(words, body)
        # a tested district's limits in force come from the rule stack, as the planner's schedule reads them
        self.assertIn("scheduleIn(inForce)", body)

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
