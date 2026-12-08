"""The architect's PDF is a pre-application package for the City (8 Dec 2026, Kai: "For the architect view, the PDF
generated should be laid out with the information showing like a preapplication to the city").

The package is built in the page (ffm/ui/preapp.js) from the run the page holds, so these are checks on the module's
text: that it is wired to the architect's Download PDF and Print, that the memo itself stays reachable, that every
plan in it is drawn to Kai's conventions, and that it says it is not the City's.
"""

import re
import unittest
from pathlib import Path

UI = Path(__file__).resolve().parent.parent / "ffm" / "ui"


def read(name):
    return (UI / name).read_text(encoding="utf-8")


class ThePackage(unittest.TestCase):
    def setUp(self):
        self.js = read("preapp.js")

    def test_it_is_a_city_inquiry_on_eleven_by_seventeen_sheets(self):
        self.assertIn('export const PREAPP_TITLE = "Preliminary Project Inquiry"', self.js)
        self.assertIn("export function preappDocument(run)", self.js)
        self.assertIn("@page { size: 17in 11in; margin: 0; }", self.js)
        # the sheets a pre-application to the City carries, each a titled sheet
        for title in ["Project Team", "Letter of Intent", "Contents", "At a Glance", "Site Overview", "Project Overview",
                      "Site and Context", "Existing Site", "Massing", "Homes and Program", "Stacking", "Preliminary Elevations",
                      "Questions for City Staff", "Floor Plans", "Area Schedule", "Zoning and Code Clauses", "Sources",
                      "About this Package"]:
            self.assertRegex(self.js, rf'<h2 class="pt">[^<]*{re.escape(title)}', title)
        # four numbered sections, each opened by a divider
        self.assertIn('{ 1: "Introduction", 2: "Site Context & Analysis", 3: "Preliminary Proposal", 4: "Appendices" }', self.js)

    def test_it_says_it_is_not_the_citys(self):
        self.assertIn("not affiliated with, reviewed by or a position of", self.js)
        self.assertIn("not legal or planning advice", self.js)

    def test_it_prints_no_money(self):
        # the developer's pro-forma stays in the memo: nothing here reads the run's pro-forma
        self.assertNotIn("run.proforma", self.js)
        self.assertNotIn("proforma", re.sub(r"/\*.*?\*/", "", self.js, flags=re.S))

    def test_the_floor_plans_follow_the_drawing_conventions(self):
        body = self.js[self.js.index("function floorSvg("):self.js.index("function floorGroups(")]
        # dimensions pulled to the right and the foot, on thin lines
        self.assertIn("dimH = foot + 14, dimV = right + 14", body)
        self.assertIn('stroke-width="0.3"', body)
        # the north arrow in the bottom right corner, beside the scale bar under the plan
        self.assertRegex(body, r"northArrow\(Math\.min\(boxW - 12, dimV \+ \d+\), foot \+ \d+")
        self.assertIn("bx = plate.x, by = foot + 32", body)
        # every plan at one standard scale
        self.assertIn("plansLayout(", self.js)
        self.assertIn("Scale 1:", self.js)

    def test_a_figure_past_the_schedule_is_named_by_the_route(self):
        for words in ("Relaxations Sought", "Beyond the Schedule", "Set by the Rezoning", "Rezoned"):
            self.assertIn(words, self.js)

    def test_it_never_imports_the_memo_paper(self):
        # paper.js is loaded lazily and imports this module: the other way round would be a cycle
        self.assertNotRegex(self.js, r'from "\./paper\.js"')


class TheWiring(unittest.TestCase):
    def test_the_architects_pdf_and_print_are_the_package(self):
        paper = read("paper.js")
        self.assertIn('import { preappDocument } from "./preapp.js";', paper)
        self.assertIn('const preapp = mode === false && state.mode === "architect";', paper)
        self.assertIn("export function paperFor(run)", paper)
        self.assertIn('state.mode === "architect" ? preappDocument(run) : paperDocument(run)', paper)
        main = read("main.js")
        self.assertIn("p.printPaper(p.paperFor(state.run))", main)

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
