"""A designer's pass on the pre-application package (9 Dec 2026, Kai: "have a graphics designer do a pass on the
PRe development Application" and "make changes to introduce more hierarchy and organization of informtaion").

The pass ranked fourteen changes; these check the ones built: the key figures first on the Site Overview and each fact
said once, the Project Overview in bands, the questions page as the package's destination, the letter set as a letter,
seven type sizes, one text scale for the drawings, quieter gaps, shorter citations, the contents in two columns, the
cover's address said once, and the section's "roof" label. The package is built in the page (ffm/ui/preapp.js), so
these are checks on the module's text, as tests/test_preapp.py's are.
"""

import re
import unittest
from pathlib import Path

UI = Path(__file__).resolve().parent.parent / "ffm" / "ui"


def read(name):
    return (UI / name).read_text(encoding="utf-8")


class AHierarchy(unittest.TestCase):
    def setUp(self):
        self.js = read("preapp.js")

    def test_the_site_overview_leads_with_six_key_figures(self):
        # a strip of six figures a planner reads first, ruled in ink over the page's two fact tables
        self.assertIn('const kfHtml = `<div class="kf">', self.js)
        for label in ('"Site area"', '"Zoning"', '"Floor space ratio"', '"Height"', '"Homes"', '"Over a limit"'):
            self.assertIn(label, self.js)
        self.assertIn(".kf { display: grid; grid-template-columns: repeat(6, minmax(0, 1fr)); border-top: 1.5pt solid #14181d;", self.js)
        # the build summary that repeated the Project Overview is gone from the Site Overview
        self.assertNotIn("Build Summary", self.js)

    def test_facts_are_ruled_label_beside_value_and_gaps_are_gathered(self):
        self.assertIn(".facts > div { display: grid; grid-template-columns: 1.6in minmax(0, 1fr);", self.js)
        # three or more unknown facts with one reason read as one row naming them all
        self.assertIn('<div class="gaps">', self.js)
        # a gap is quieter than a fact
        self.assertIn(".unk { color: #5f6672; font-style: italic; font-size: 0.88em; }", self.js)

    def test_the_project_overview_is_in_five_bands(self):
        for band in ('{ band: "Site" }', '{ band: "Density and height" }', '{ band: "Siting" }', '{ band: "Homes" }',
                     '{ band: "Servicing and landscape" }'):
            self.assertIn(band, self.js)
        self.assertIn('<tr class="band"><th colspan=', self.js)
        self.assertIn(".ovw tr.band th {", self.js)

    def test_the_questions_page_is_the_destination(self):
        # each question numbered large with the figures it rests on under it, the contact at the column's foot
        self.assertIn('<li class="q"><span class="q-n">Q', self.js)
        self.assertIn('<p class="q-f">', self.js)
        self.assertIn(".q-n { font: 300 20pt/1", self.js)
        self.assertIn('<div class="q-contact">', self.js)
        self.assertIn(".q-contact { margin-top: auto;", self.js)
        # three departures or fewer stand beside the questions instead of on a page of their own
        self.assertIn("const vFold = !!vTable && variances.length + discretion.length <= 3;", self.js)

    def test_the_letter_reads_as_a_letter(self):
        # what it is about, then its date and to whom, and a signature; no sub-title over it
        self.assertIn('<p class="lt-re">Re: ${h(fullAddress)} · ${PREAPP_TITLE}</p>', self.js)
        self.assertIn('<div class="cols3 letter">', self.js)
        self.assertIn(".cols3.letter > div { border-top: 0.9pt solid #1f2933; padding-top: 8pt; }", self.js)
        self.assertNotIn('<h3 class="sub-title">Project Summary</h3>', self.js)
        # the registration is printed once: not again where the signer's line already carries it
        self.assertIn("const regShown", self.js)

    def test_seven_type_sizes(self):
        css = self.js[self.js.index("const CSS = `"):]
        sizes = {float(s) for s in re.findall(r"font(?:-size)?:\s*(?:\d00\s+)?([\d.]+)pt", css)}
        # text in seven sizes: 14 the key figures and the cover's address, 13 the lead, 12 headings and questions, 9.6
        # body and tables, 8.6 dense tables, 8 captions, notes and the running feet, 7.2 caps; from 18 up is display type
        # (the page titles, the cover, the dividers, the question numbers). A size outside these is a slip.
        text = {s for s in sizes if s < 18}
        self.assertEqual(text, {14, 13, 12, 9.6, 8.6, 8, 7.2})

    def test_the_drawings_lose_their_own_titles(self):
        # the page's title says what a sheet is; the sheet's own title line is cut, and its notes as before
        self.assertIn("Code site plan|Elevations|Stacking|Plans by program|Axonometric", self.js)
        self.assertIn("The plate box inside the setback line", self.js)

    def test_unit_composition_is_a_bar_and_a_key(self):
        self.assertIn('<div class="mixbar" role="img"', self.js)
        self.assertIn('<dl class="mixkey">', self.js)
        # no homes entered: one sentence, no empty bar
        self.assertIn("No homes are entered in this option yet", self.js)

    def test_the_contents_stand_in_two_columns(self):
        self.assertIn('<div class="toc2">', self.js)
        self.assertIn(".toc2 { display: grid; grid-template-columns: repeat(2, 6.6in);", self.js)
        self.assertIn('<li class="toc-sec"><span><i>${p.sec}</i>', self.js)

    def test_citations_are_a_line_under_a_clause(self):
        self.assertIn(".clauses .cl { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }", self.js)
        self.assertIn(".pol .cl { display: -webkit-box; -webkit-line-clamp: 2;", self.js)
        self.assertIn('class="list pol"', self.js)

    def test_the_area_schedule_greys_its_zeros(self):
        self.assertIn('<span class="zero">0</span>', self.js)
        self.assertIn(".areas .zero { color: #9aa3ad; }", self.js)

    def test_the_cover_says_the_address_once(self):
        self.assertIn("const coverAddr = named ?", self.js)

    def test_a_tall_stacking_is_drawn_for_print(self):
        # 1010 Expo Blvd's 29 storeys printed the engine sheet's 10 px labels at 4.5 pt: where the sheet would print them
        # under the package's smallest size, the package draws the stacking itself, floors alike as one block
        self.assertIn("function stackingFor(lay, boxW, boxH)", self.js)
        self.assertIn("stackK * 10 < 7.2", self.js)
        self.assertIn("const stackFig = stackOwn ? stackingFor(lay, 9.6 * IN, 7.6 * IN)", self.js)
        self.assertIn("floors alike`", self.js)
        self.assertIn("floors laid out alike drawn as one block and named once", self.js)
        # its labels at 8 pt and its marks at 7.2, sizes of the package's scale
        self.assertIn("FS = 8, FSS = 7.2", self.js)


class TheSectionLabel(unittest.TestCase):
    def test_the_height_over_the_benchmark_reads_as_the_roof(self):
        # "+2.5" beside the benchmark band read as 2.5 m over the benchmark: it is the roof's height over the top storey
        js = read("figures/section.js")
        self.assertIn("roof ${lvl(extra)}", js)


if __name__ == "__main__":
    unittest.main()
