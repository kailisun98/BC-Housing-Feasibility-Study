"""The exports' one typeface (10 Dec 2026, Kai: "for all the exports, change the fonts to Helvetica Neue LT family").

Every PDF, print and file the tool writes names the same stack: the LT family by its Pro and Std names, then "Helvetica
Neue" as an installed copy names it, then Helvetica and Arial. It is written three times, in the page's core/util.js
(PRINT_FONT), in app.css's print block, and in memo.py (memo.html); these tests keep the three equal and keep the other
typefaces out of the exports."""
import re
import unittest
from pathlib import Path

from ffm import memo

UI = Path(__file__).resolve().parent.parent / "ffm" / "ui"
# the modules that write a paper document or a file a person keeps
EXPORTS = ["paper.js", "preapp.js", "memo/plain.js", "memo/coop-front.js", "memo/memo.js", "planner.js"]
# a font list naming another typeface (a street called Georgia is not one)
OTHER = re.compile(r'IBM Plex|Georgia,\s*(?:serif|"Times)|system-ui|"Segoe UI"|Calibri')


def read(rel: str) -> str:
    return (UI / rel).read_text(encoding="utf-8")


def page_stack() -> str:
    return re.search(r"export const PRINT_FONT = `([^`]*)`;", read("core/util.js")).group(1)


class PrintFont(unittest.TestCase):
    def test_the_three_stacks_are_one(self):
        js = page_stack()
        self.assertTrue(js.startswith('"Helvetica Neue LT Pro", "Helvetica Neue LT Std"'))
        self.assertIn('"Helvetica Neue", Helvetica, Arial, sans-serif', js)
        self.assertEqual(js, memo.PRINT_FONT)
        css = re.search(r"@media print \{\s*:root \{ --sans: ([^;]*);", read("app.css"))
        self.assertIsNotNone(css, "app.css's print block sets --sans")
        self.assertEqual(css.group(1), js)

    def test_no_export_names_another_typeface(self):
        for rel in EXPORTS:
            hit = OTHER.search(read(rel))
            self.assertIsNone(hit, f"{rel}: {hit and hit.group(0)}")
        xlsx = read("xlsx.js")
        self.assertIn('<name val="Helvetica Neue"/>', xlsx)
        self.assertNotIn("Calibri", xlsx)
        page = memo.html_page("# A memo\n\nWords.")
        self.assertIn(memo.PRINT_FONT, page)
        self.assertNotIn("Plex", page)

    def test_the_drawings_and_footers_take_it_too(self):
        # a stylesheet outranks the drawings' own font-family attribute
        for rel in ["paper.js", "preapp.js", "memo/plain.js", "memo/coop-front.js"]:
            text = read(rel)
            self.assertIn("${PRINT_SVG}", text, rel)
            self.assertNotIn("fonts.googleapis.com", text, rel)
        self.assertIn("svg,svg text,svg tspan{font-family:" + memo.PRINT_FONT, memo.html_page("# x"))
        self.assertIn("svg, svg text, svg tspan { font-family: var(--sans); }", read("app.css"))
        # the page margins' address and page number
        paper = read("paper.js")
        margins = paper[paper.index("@page { size: letter; margin: 20mm"):paper.index("@page :first")]
        self.assertEqual(margins.count("${PRINT_FONT}"), 4)
        self.assertIn('counter(pages); font-family: ${PRINT_FONT};', read("memo/plain.js"))


if __name__ == "__main__":
    unittest.main()
