"""Kai's review of the architect's view, 8 Dec 2026 (second pass): "this initial setback is definitely drawn incorrectly",
the section cut line broken over the lot, zoom, the Summary's status column and folds, who resolves what in colour, the
block editor showing a courtyard's two buildings together with the stair between them, and the layout stamp for the
architect reading it.

The engine's part: a yard's clause read from a pair of clauses ("s.3.1.2.7 and 3.1.2.17 (rear yard …"), and RT-3's
front yard, set by the neighbours, said as the schedule's (at most 3.7 m), never "no setback here". The page's part is
checked as text, as the other page tests do."""

import re
import unittest
from datetime import date
from pathlib import Path

from ffm import limits, suggest
from ffm.rules_loader import load_rules

ROOT = Path(__file__).resolve().parents[1]
UI = ROOT / "ffm" / "ui"
# an invented RT-3 lot the size of the assembly Kai reviewed (15.3 × 37.3 m), with no address
RT3 = {"id": "rt3-test", "zoning_district": "RT-3", "site_area_m2": 570.1, "frontage_m": 15.3, "depth_m": 37.3}
RT3_SECTION = ("s.3.1.2.4 and 3.1.2.5 (front yard: average of the adjacent sites, at most 3.7 m), s.3.1.2.6 (side yard: 10% "
               "of the site width up to 15.0 m wide, else 1.5 m), s.3.1.2.7 and 3.1.2.17 (rear yard 20.0 m, reduced by the "
               "distance to the lane's ultimate centre line), s.3.1.2.8")


def text(name):
    return (UI / name).read_text(encoding="utf-8")


class YardClauses(unittest.TestCase):
    def test_a_pair_of_clauses_is_read_whole(self):
        self.assertEqual(limits._clause_for(RT3_SECTION, "front"), "s.3.1.2.4 and 3.1.2.5")
        self.assertEqual(limits._clause_for(RT3_SECTION, "side"), "s.3.1.2.6")
        self.assertEqual(limits._clause_for(RT3_SECTION, "rear"), "s.3.1.2.7 and 3.1.2.17", "not the section's first clause")

    def test_one_clause_and_a_lettered_one_as_before(self):
        c2a = "s.3.1.2.2 (front yard 2.5 m; the Director of Planning may decrease it, s.3.1.2.7), s.3.1.2.3 (side yard 1.8 m beside an R district), s.3.1.2.4 (rear yard 1.5 m)."
        self.assertEqual(limits._clause_for(c2a, "rear"), "s.3.1.2.4")
        self.assertEqual(limits._clause_for(c2a, "front"), "s.3.1.2.2")
        r1 = "s.3.1.2.6 (front yard 4.9 m), s.3.1.2.7 (side yard 1.2 m), s.3.1.2.8(b) (rear yard 10.7 m; 0.9 m in a courtyard configuration)"
        self.assertEqual(limits._clause_for(r1, "rear"), "s.3.1.2.8(b)")
        self.assertIsNone(limits._clause_for("s.3.1.2.8 (site coverage 45%)", "rear"))


class RT3FrontYard(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.rows = {r["figure"]: r for r in suggest.read_site(RT3, date(2026, 12, 8), load_rules())["limits"]["rows"]}

    def test_the_front_yard_is_the_schedules_not_none(self):
        front = self.rows["Front yard"]
        self.assertIsNone(front["same"]["value"], "no fixed minimum: the neighbours set it")
        self.assertIn("at most 3.7 m", front["same"]["note"])
        self.assertIn("neighbours", front["same"]["note"])
        self.assertEqual(front["cite"]["clause"], "s.3.1.2.4 and 3.1.2.5")

    def test_the_rear_yard_cites_its_own_clauses(self):
        self.assertEqual(self.rows["Rear yard"]["cite"]["clause"], "s.3.1.2.7 and 3.1.2.17")
        self.assertEqual(self.rows["Side yard"]["cite"]["clause"], "s.3.1.2.6")


class ThePlan(unittest.TestCase):
    def test_the_dimension_chains_measure_the_lot_not_its_box(self):
        js = text("figures/plan.js")
        self.assertIn("function midSpans(", js)
        self.assertIn("function yardWordsOnPage(", js)
        self.assertIn("yardWordsOnPage(m, turn, chX, chY, lotRing)", js)

    def test_the_cut_line_stops_at_the_lot_and_the_old_lots_are_gone(self):
        js = text("figures/plan.js")
        self.assertIn("[[ya, inFront], [behind, yb]]", js, "two segments, outside the lot")
        self.assertNotIn('class="lot-part"', js, "Kai: hide the old property lines")

    def test_the_architects_drawing_zooms(self):
        common, arch = text("figures/common.js"), text("architect.js")
        for name in ("wireZoom", "zoomApply", "zoomBy", "ZOOM_MIN", "ZOOM_MAX"):
            self.assertTrue(re.search(rf"export (function|const) {name}\b", common), f"{name} is exported")
        self.assertIn('data-zoom="in"', arch)
        self.assertIn("wireZoom(box, zoomNow, syncZoom)", arch)


class TheSummary(unittest.TestCase):
    def test_the_status_column_shares_the_builds_shade(self):
        self.assertIn('class="ar-st"', text("memo/architect-read.js"))
        self.assertTrue(re.search(r"\.ar-table \.ar-st\s*\{[^}]*background", text("app.css")), "the status cells take a shade")

    def test_what_is_not_essential_folds(self):
        js = text("memo/architect-read.js")
        for fold in ('"r11-buildings"', '"r11-checks"', "foldAllowed(answerAllowed("):
            self.assertIn(fold, js)

    def test_an_r11_form_says_how_its_homes_are_sized(self):
        js = text("memo/architect-read.js")
        self.assertIn("Each home as ${form} sizes it, by its own floor-area bands", js, "not BC Housing's minimum net area")

    def test_who_resolves_each_item_has_a_colour_and_its_name(self):
        lanes, answers, css = text("memo/lanes.js"), text("memo/answers.js"), text("app.css")
        self.assertIn("export const whoChip", lanes)
        self.assertIn("whoChip(who(u))", answers)
        for who in ("manager", "architect", "city", "funder", "operator", "owner", "developer"):
            self.assertGreaterEqual(len(re.findall(rf"--who-{who}:", css)), 3, f"{who}: day and both night selectors")


class TheBlockEditor(unittest.TestCase):
    def test_a_courtyard_draws_both_buildings_and_the_stair_between(self):
        js = text("editors/blocks.js")
        self.assertIn("function othersHere(", js)
        self.assertIn("function courtyardSvg(", js)
        self.assertIn("L.between", js)
        self.assertIn('closest(".ed-other")', js, "a press on another building takes it in hand")
        self.assertIn("viewOf(p, editor.massing, width, others.map(o => o.plate))", js)

    def test_an_outside_stair_survives_the_editor(self):
        js = text("editors/blocks.js")
        body = js[js.index("function zonesFromLayout("):js.index("function bandsOf(")]
        for key in ('"exterior"', "z.open", "z.lift"):
            self.assertIn(key, body)

    def test_the_stamp_is_the_architects_to_check(self):
        cards, css = text("figures/cards.js"), text("app.css")
        self.assertIn('data-for="architect">First layout from the rules · yours to check and edit', cards)
        self.assertIn(':root[data-mode="architect"] .layout-stamp[data-for="others"]', css)


if __name__ == "__main__":
    unittest.main()
