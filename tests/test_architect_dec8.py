"""Kai's list of 8 Dec 2026 for the architect: the back of a corner lot fronted on its long side read as a side yard,
the unit mix chosen by hand within what the floor area holds, both buildings of a courtyard on one plan, the drawing
conventions (north arrow bottom right, dimensions to the right and bottom, thin lines), no "you, or the architect" on
the architect's own page, and the comparison on one column grid without the funding.

The lots are invented; the assembly Kai tried it on stays out of the repository."""

import re
import unittest
from datetime import date
from pathlib import Path
from xml.etree import ElementTree as ET

from ffm import layout, limits, massing, r11, suggest
from ffm.checks import lot_as_fronted
from ffm.engine import evaluate
from ffm.rules_loader import load_rules

ROOT = Path(__file__).resolve().parents[1]
UI = ROOT / "ffm" / "ui"
ON = date(2026, 12, 8)
RULES = load_rules()
# a corner lot, its long side on one street and its short side on the other
CORNER = {"id": "corner-test", "address": "100 Test St", "zoning_district": "R1-1", "municipality": "Vancouver",
          "frontage_m": 36.6, "depth_m": 15.2, "site_area_m2": 556.3,
          "parcel": {"street": {"name": "Test St", "cross_street": {"name": "Side Ave"}}}}
# a standard 50 by 125 foot mid-block lot with a lane
LOT = {"id": "r11-lot", "address": "1560 Test St", "zoning_district": "R1-1", "municipality": "Vancouver",
       "frontage_m": 15.24, "depth_m": 38.10, "site_area_m2": 580.6, "context": {"lane_behind": True}}


def text(name):
    return (UI / name).read_text(encoding="utf-8")


def rear_row(site):
    return next(r for r in suggest.read_site(site, ON, RULES)["limits"]["rows"] if r["figure"] == "Rear yard")


class TheBackAsASideYard(unittest.TestCase):
    def test_a_corner_lot_fronted_on_its_long_side(self):
        W, D = lot_as_fronted(CORNER)
        self.assertTrue(limits.r11_back_as_side(CORNER, W, D))
        self.assertIn("side yard of 1.2 m", rear_row(CORNER)["note"])

    def test_the_multiplex_draws_the_back_at_1_2_m(self):
        d = suggest.read_design(CORNER, ON, {"tenure": "other", "r11": {}}, RULES)["design"]
        self.assertEqual(d["option"]["setbacks_m"]["rear"], 1.2)

    def test_every_tenure_is_filled_by_the_multiplex(self):
        fill = suggest.read_site(CORNER, ON, RULES)["limits"]["fill"]
        for tenure, f in fill.items():
            self.assertEqual(f["governs"], "r11", tenure)
            self.assertGreater(f["gfa_m2"], 0, tenure)

    def test_a_short_front_and_a_mid_block_lot_keep_the_rear_yard(self):
        short = dict(CORNER, frontage_m=15.2, depth_m=36.6)
        mid = {k: v for k, v in CORNER.items() if k != "parcel"}
        for site in (short, mid):
            self.assertFalse(limits.r11_back_as_side(site, *lot_as_fronted(site)))
            self.assertIsNone(rear_row(site)["note"])


class TheMixChooser(unittest.TestCase):
    def room(self, mix):
        return r11.read(15.24, 38.10, None, {"tenure": "rental", "mix": mix})["option"]["mix"]["limits"]["room"]

    def test_each_type_alone_and_with_the_others_held(self):
        room = self.room({"b3": 0, "b2": 4, "b1": 0, "b0": 0})
        self.assertEqual(room["alone"]["max3"], 4, "four three-bedroom homes fit the floor area alone")
        self.assertEqual(room["max3"], 1, "with four two-bedroom homes held, one three-bedroom home is left")
        for t in (3, 2, 1, 0):
            self.assertLessEqual(room["max" + str(t)], room["alone"]["max" + str(t)])

    def test_a_mix_that_does_not_fit_is_cut_back_and_said(self):
        O = r11.read(15.24, 38.10, None, {"tenure": "rental", "mix": {"b3": 5, "b2": 4, "b1": 0, "b0": 0}})["option"]
        self.assertEqual(O["mix"]["asked"], {"b3": 5, "b2": 4, "b1": 0, "b0": 0})
        self.assertLessEqual(O["units"], O["mix"]["limits"]["room"]["cap"])
        self.assertTrue(any("does not fit the floor area" in n for n in O["notes"]))


class EveryBuildingOnOnePlan(unittest.TestCase):
    def test_the_courtyard_plans_draw_front_and_rear_together(self):
        d = suggest.read_design(LOT, ON, {"tenure": "other", "r11": {"scheme": "courtyard", "mix": {"b3": 2, "b2": 2, "b1": 2, "b0": 0}}}, RULES)["design"]
        opt = dict(d["option"], target_programs=[], proponent_type="private", public_funding=False)
        ledger = evaluate(LOT, opt, ON)
        m = massing.build(LOT, opt, ledger)
        L = layout.solve(LOT, opt, ledger, m)
        self.assertTrue(L.get("others"), "a courtyard is two buildings")
        svg = layout.sheets(L, LOT, m, ledger)["plans"]
        ET.fromstring(svg)
        self.assertIn("every building on one plan a floor", svg)
        words = " ".join(t.text or "" for t in ET.fromstring(svg).iter("{http://www.w3.org/2000/svg}text"))
        for name in ("Front", "Rear"):
            self.assertIn(name, words)


class TheDrawingConventions(unittest.TestCase):
    def test_fig01_north_arrow_bottom_right_and_chains(self):
        plan = text("figures/plan.js")
        self.assertIn("northArrow(FW - fs * 2.2, FH - fs * 2.2", plan)
        self.assertIn("function pageChains(", plan)

    def test_every_dimension_line_keeps_its_width(self):
        # vector-effect is not inherited from a <g>: each line and path of a dimension carries it
        plan = text("figures/plan.js")
        for fn in ("dimLine", "pageChains"):
            body = re.search(r"function " + fn + r"\(.*?\n}\n", plan, re.S).group(0)
            marks = re.findall(r"<(?:line|path)\b[^`]*?/>", body)
            self.assertTrue(marks, fn)
            for mark in marks:
                self.assertIn("${NS}", mark, fn)

    def test_the_floor_picker_draws_each_level_capped(self):
        cards = text("figures/cards.js")
        self.assertIn("function planFloorButtons(", cards)
        self.assertRegex(cards, r"600 - 2 \* M")


class TheArchitectsOwnPage(unittest.TestCase):
    def test_no_one_named_to_answer_on_the_architects_page(self):
        self.assertRegex(text("schedule.js"), r'state\.mode === "architect" && !archClient\(\) \? ""')
        self.assertRegex(text("route-stage.js"), r'answersOwn = \(\) => state\.mode === "architect" && !archClient\(\)')

    def test_the_comparison_is_on_one_grid_without_the_funding(self):
        side = text("memo/side-by-side.js")
        self.assertEqual(side.count("${SIDE_COLS}"), 3, "the answers, the building and the rules share one column grid")
        self.assertIn('export const designOnly = () => state.mode === "architect" && !archClient()', side)
        self.assertRegex(side, r"archMoney\(\) \|\| design \? \[\]")


if __name__ == "__main__":
    unittest.main()
