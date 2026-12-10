"""Less text in the sidebar, the cohousing group's output, the drawings' spacing and the stair that moves (9 Dec 2026;
Kai: "tooooooo much text in the sidebar", "afix spacing of dimension lines", "allow users to change and rotate location
of exit stair", "the fonts and text is quite squished in some of the drawings", and for the output "a summary, followed
by a checklist of what they need to answer, and schematic plans they can handoff to the architect")."""
from __future__ import annotations

import re
import unittest
import xml.dom.minidom
from datetime import date
from pathlib import Path

from ffm import layout, massing, suggest
from ffm.engine import evaluate

ROOT = Path(__file__).resolve().parent.parent
UI = ROOT / "ffm" / "ui"
read = lambda p: (UI / p).read_text(encoding="utf-8")
ON = date(2026, 12, 9)
SITE = {"id": "r11-lot", "address": "1560 Test St", "zoning_district": "R1-1", "municipality": "Vancouver",
        "frontage_m": 15.24, "depth_m": 38.10, "site_area_m2": 580.6, "context": {"lane_behind": True}}


def plans(**stair):
    opt = suggest.read_design(SITE, ON, {"tenure": "secured_market_rental", "r11": {"scheme": "courtyard", "access": "between"}})["design"]["option"]
    opt["massing"]["between"] = {**opt["massing"]["between"], **stair}
    ledger = evaluate(SITE, opt, ON)
    m = massing.build(SITE, opt, ledger)
    L = layout.solve(SITE, opt, ledger, m)
    return L, layout.sheets(L, SITE, m, ledger)["plans"]


class TheCourtyardsName(unittest.TestCase):
    def test_it_keeps_clear_of_a_turned_stair(self):
        L, P = plans(turned=True)
        xml.dom.minidom.parseString(P)
        s = L["between"]["stair"]
        self.assertTrue(s.get("turned"))
        # centred, the turned stair stands across the courtyard's middle: the name moves to one side of it on the floors
        # it rises through, and stays centred under the plain stair
        xs = [float(x) for x in re.findall(r'<text x="([\d.]+)"[^>]*>COURTYARD<', P)]
        _, P0 = plans()
        xs0 = [float(x) for x in re.findall(r'<text x="([\d.]+)"[^>]*>COURTYARD<', P0)]
        self.assertEqual(len(xs), len(xs0))
        self.assertTrue(any(abs(a - b) > 5 for a, b in zip(xs, xs0)), (xs, xs0))


class TheDrawings(unittest.TestCase):
    def test_the_board_draws_two_strings_and_keeps_the_names_clear(self):
        js = read("homes-board.js")
        for word in ("const vWhole = ys.length > 2", "const hWhole = xe.length > 2", "dims: { front: hBottom, right: vRight",
                     "frame.dims.front ? frame.dims.band", "const STAIR_ID = -1;"):
            self.assertIn(word, js)

    def test_the_section_looks_less_far_and_wraps_its_labels(self):
        js = read("figures/section.js")
        self.assertIn("const REACH = 15;", js)
        self.assertIn("const TAG_CHARS = 28;", js)
        self.assertIn("t.lines.forEach", js)


class TheGroupsOutput(unittest.TestCase):
    def test_summary_checklist_plans(self):
        js = read("memo/coop-front.js")
        for name in ("export function checklistOf", "export function coopFrontHtml", "export function wireCoopFront", "export function coopDocument"):
            self.assertIn(name, js)
        # a part a sheet in the PDF (9 Dec 2026, later: the checklist on its own sheet, the areas and the cost added)
        for h2 in ("</span> Summary</h2>", "head(\"2 Areas and cost\"", "head(\"3 Checklist\"", "head(\"4 Schematic plans\""):
            self.assertIn(h2, js)
        self.assertIn("export function boardPlans(run)", read("homes-board.js"))
        self.assertIn("coopFrontHtml(run)", read("memo/memo.js"))
        self.assertIn("archCoop() ? coopDocument(run)", read("paper.js"))

    def test_the_sidebar_folds(self):
        self.assertIn("export function foldHelp", read("fold-help.js"))
        arch = read("architect.js")
        self.assertIn('foldHelp($(".pl-sheet-body", slot))', arch)
        self.assertIn("foldHelp(el)", arch)


if __name__ == "__main__":
    unittest.main()
