"""Kai's list of 9 Dec 2026, on a four-lot Heatley Ave assembly read as cohousing (a private lot's address stays out of the
repository; the lots here are made up):

1. the Downtown Eastside Plan read from the City's local area, not only from a DEOD or HA district (lookup.dtes_plan_why);
2. a front yard typed on an R1-1 lot holds (r11.asked_yards, evaluate(yards=...)): the form had kept the by-law's 4.9 m;
3. RT-3's front yard reads a figure, at most 3.7 m (limits.py), where it read "see the note";
5. no home is drawn larger than a home of more bedrooms in the same form (r11._in_size_order): a studio beside the common
   room took 62 m² while the one-bedrooms above took 46;
6. the homes board draws every building of a form on one canvas, with the courtyard and the exit stair between them.
"""
from __future__ import annotations

import pathlib
import unittest
from datetime import date

from ffm import lookup, r11, suggest
from ffm.rules_loader import load_rules

UI = pathlib.Path(__file__).resolve().parent.parent / "ffm" / "ui"


class DowntownEastsidePlan(unittest.TestCase):
    def test_the_local_area_or_the_district_says_so(self):
        self.assertIn("Strathcona local area", lookup.dtes_plan_why("RT-3", "Strathcona"))
        self.assertIn("Oppenheimer", lookup.dtes_plan_why("DEOD", None))
        self.assertIn("Gastown", lookup.dtes_plan_why("HA-2", "Downtown"))
        self.assertIsNone(lookup.dtes_plan_why("RT-3", "Grandview-Woodland"))
        self.assertIsNone(lookup.dtes_plan_why(None, None))

    def test_the_lookup_sets_the_area_plan_and_says_why(self):
        res = lookup.assemble("1 Example St, Vancouver, BC", 49.279, -123.087, "1 Example St, Vancouver",
                              [{"zoning_district": "RT-3"}], [], extra={"local_area": [{"name": "Strathcona"}]})
        s = res["site"]
        self.assertEqual(s["area_plan"], "downtown_eastside")
        self.assertEqual(s["lookup"]["local_area"], "Strathcona")
        self.assertIn("local area boundary", s["lookup"]["area_plan"]["source"])
        self.assertIn("Downtown Eastside Plan", s["notes"])

    def test_elsewhere_no_plan_is_set(self):
        res = lookup.assemble("1 Example St, Vancouver, BC", 49.26, -123.07, "1 Example St, Vancouver",
                              [{"zoning_district": "RT-3"}], [], extra={"local_area": [{"name": "Grandview-Woodland"}]})
        self.assertNotEqual(res["site"].get("area_plan"), "downtown_eastside")


class TypedYardsOnAnR11Lot(unittest.TestCase):
    def read(self, yards, scheme="courtyard"):
        return r11.read(15.24, 38.1, 580.6, {"tenure": "rental", "scheme": scheme, "yards": yards})

    def row(self, R):
        return next(r for r in R["stats"]["rows"] if r.get("figure") == "Yards")

    def test_a_deeper_front_moves_the_front_building(self):
        R = self.read({"front": 6})
        self.assertEqual(R["option"]["blocks"][0]["y"], 6.0)
        self.assertTrue(self.row(R)["ok"])
        self.assertIn("front typed", self.row(R)["value"])

    def test_a_front_under_the_minimum_is_said(self):
        row = self.row(self.read({"front": 0.5}))
        self.assertFalse(row["ok"])
        self.assertEqual(row["limit"], "at least front 4.9 m")

    def test_the_courtyard_rear_is_typed_too(self):
        R = self.read({"rear": 2})
        rear = next(b for b in R["option"]["blocks"] if "Rear" in b["name"])
        self.assertAlmostEqual(rear["y"] + rear["d"], 38.1 - 2, places=2)

    def test_the_memo_reads_its_form_again_on_the_typed_yards(self):
        # the memo's own reading (architect-read.js wireR11Read) sends the option's r11 record alone, no setbacks
        site = {"id": "t", "address": "1 Test St", "zoning_district": "R1-1", "municipality": "Vancouver", "frontage_m": 15.24,
                "depth_m": 38.1, "site_area_m2": 580.6, "context": {"lane_behind": True}}
        ask = {"tenure": "secured_market_rental", "r11": {"scheme": "courtyard", "units": 6, "ground": "collective", "access": "between"}}
        on = date(2026, 12, 9)
        first = suggest.read_design(site, on, {**ask, "setbacks_m": {"front": 6}})["design"]
        self.assertEqual(first["option"]["r11"]["yards"], {"front": 6.0})
        again = suggest.read_design(site, on, {"tenure": ask["tenure"], "r11": first["option"]["r11"]})["design"]
        self.assertEqual(again["r11"]["option"]["blocks"][0]["y"], 6.0)
        self.assertEqual(again["r11"]["option"]["mix"], first["r11"]["option"]["mix"])
        plain = suggest.read_design(site, on, ask)["design"]
        self.assertNotIn("yards", plain["option"]["r11"], "nothing typed, nothing kept")

    def test_only_numbers_at_or_over_zero_are_read(self):
        self.assertEqual(r11.asked_yards({"front": 7, "side": -1, "rear": None, "lane": 3}), {"front": 7.0})
        self.assertEqual(r11.asked_yards(None), {})


class RT3FrontYardHasAFigure(unittest.TestCase):
    def test_at_most_the_most_it_may_be(self):
        site = {"id": "t", "zoning_district": "RT-3", "municipality": "Vancouver", "frontage_m": 15.2, "depth_m": 37.2, "site_area_m2": 566.0}
        L = suggest.read_site(site, date(2026, 12, 9), load_rules())["limits"]
        front = next(r for r in L["rows"] if r["figure"] == "Front yard")["same"]
        self.assertEqual(front["text"], "3.7 m")
        self.assertEqual(front["kind"], "maximum")
        self.assertIsNone(front["value"], "no fixed minimum is tested")
        self.assertIn("neighbours", front["sub"])
        self.assertNotIn("see the note", str(front))

    def test_the_pages_read_the_cells_own_kind(self):
        for f in ("memo/architect-read.js", "limits.js"):
            self.assertIn("c.kind ? KIND[c.kind]", (UI / f).read_text(encoding="utf-8"), f)


class NoSmallerTypeDrawnLarger(unittest.TestCase):
    MIXES = ({"b3": 1, "b2": 2, "b1": 2, "b0": 1}, {"b3": 1, "b2": 1, "b1": 2, "b0": 2}, {"b3": 0, "b2": 2, "b1": 2, "b0": 2},
             {"b3": 0, "b2": 1, "b1": 3, "b0": 2})

    def homes(self, mix):
        R = r11.read(15.24, 37.3, 566.4, {"tenure": "rental", "scheme": "courtyard", "units": 6, "ground": "collective", "mix": mix})
        return R, [u for b in R["option"]["blocks"] for u in b["unit_list"] if not u.get("kind")]

    def test_each_mix_in_bedroom_order(self):
        for mix in self.MIXES:
            R, us = self.homes(mix)
            self.assertEqual({k: R["option"]["mix"][k] for k in mix}, mix, mix)
            for a in us:
                for b in us:
                    if a["beds"] < b["beds"] and int(a.get("levels") or 1) == int(b.get("levels") or 1):
                        self.assertLessEqual(a["area_est_m2"], b["area_est_m2"] + 1.0, (mix, a["key"], b["key"]))

    def test_every_home_still_reaches_its_types_minimum(self):
        for mix in self.MIXES:
            _, us = self.homes(mix)
            for u in us:
                self.assertGreaterEqual(u["area_est_m2"] + 1e-6, r11.TYPE_MIN_M2[u["beds"]], (mix, u["key"]))


class TheToolsOwnMixMeetsTheFamilyMinimum(unittest.TestCase):
    """The default mix (none asked) of a collective courtyard of six was 1 three-bedroom and 5 one-bedrooms: "1 of 6;
    minimum 2" (Kai: "yes you should make that the default")."""

    def test_the_six_home_courtyard_has_its_two_family_homes(self):
        for yards in ({}, {"front": 6}):
            R = r11.read(15.24, 38.1, 580.6, {"tenure": "rental", "scheme": "courtyard", "units": 6, "ground": "collective", **({"yards": yards} if yards else {})})
            mix = R["option"]["mix"]
            self.assertGreaterEqual(mix["b2"] + mix["b3"], r11.family_min(6, "rental"), yards)
            self.assertFalse(mix["custom"], "still the tool's own mix")
            fam = next(r for r in R["stats"]["rows"] if r["figure"].startswith("Family"))
            self.assertTrue(fam["ok"], fam)
            self.assertTrue(any("family-unit minimum" in n for n in R["option"]["notes"]))
            for u in (u for b in R["option"]["blocks"] for u in b["unit_list"] if not u.get("kind")):
                self.assertGreaterEqual(u["area_est_m2"] + 1e-6, r11.TYPE_MIN_M2[u["beds"]], u["key"])

    def test_every_default_form_meets_it(self):
        for scheme in ("courtyard", "sixplex", "fourplex"):
            for tenure in ("rental", "strata"):
                R = r11.read(15.24, 38.1, 580.6, {"tenure": tenure, "scheme": scheme})
                fam = next(r for r in R["stats"]["rows"] if r["figure"].startswith("Family"))
                self.assertTrue(fam["ok"], (scheme, tenure, fam))

    def test_a_mix_asked_is_left_as_asked(self):
        R = r11.read(15.24, 38.1, 580.6, {"tenure": "rental", "scheme": "courtyard", "units": 6, "ground": "collective",
                                         "mix": {"b3": 1, "b2": 0, "b1": 5, "b0": 0}})
        self.assertEqual({k: R["option"]["mix"][k] for k in ("b3", "b2", "b1", "b0")}, {"b3": 1, "b2": 0, "b1": 5, "b0": 0})


class HomesBoardDrawsEveryBuilding(unittest.TestCase):
    def test_one_canvas_with_the_courtyard_and_the_stair(self):
        js = (UI / "homes-board.js").read_text(encoding="utf-8")
        self.assertIn("function canvasHtml(", js)
        self.assertIn("openBetween(", js)
        self.assertIn("L.between && L.between.drawn", js, "the run's own stair between the buildings")
        self.assertNotIn("data-hb-bldg", js, "no switch that shows one building at a time")
        # Kai's drawing conventions: the north arrow and thin dimension lines on the board's plan too
        self.assertIn("northArrow(", js)
        self.assertIn('class="hb-dim"', js)


if __name__ == "__main__":
    unittest.main()
