"""An R1-1 lot read as Lotwise reads one, inside First Read (8 Dec 2026; Kai: "If rezoning is proposed to be R1-1,
implement the same options and functionality as this tool that we developed together"). ffm/r11.py is the port and
tests/test_r11.py checks it against Lotwise's own figures; this checks the join: the architect's design read
(limits.r11_design through suggest.read_design), the option it writes, the massing with more than one building, the
courtyard's rear yard in the setback check, and that the port's figures are the rule file's."""
from __future__ import annotations

import unittest
from datetime import date
from pathlib import Path

from ffm import massing, r11, suggest
from ffm.engine import evaluate
from ffm.rules_loader import load_rules

ON = date(2026, 12, 8)
ROOT = Path(__file__).resolve().parents[1]
# Lotwise's synthetic lot: 15.24 x 38.10 m, a lane behind
SITE = {"id": "r11-lot", "address": "1560 Test St", "zoning_district": "R1-1", "municipality": "Vancouver",
        "frontage_m": 15.24, "depth_m": 38.10, "site_area_m2": 580.6, "context": {"lane_behind": True}}


def design(ask=None, tenure="secured_market_rental", site=SITE):
    return suggest.read_design(site, ON, {"tenure": tenure, "r11": ask or {}})["design"]


def proposed(m):
    return next(x for x in m["masses"] if x["name"] == "proposed")


class TheDesignRead(unittest.TestCase):
    def test_another_district_is_read_as_before(self):
        d = design(site={**SITE, "zoning_district": "RM-4"})
        self.assertNotIn("r11", d)

    def test_a_rezoning_proposed_to_r1_1_is_read_as_r1_1(self):
        d = design(site={**SITE, "zoning_district": "RT-5", "tested_district": "R1-1"})
        self.assertIn("r11", d)
        self.assertEqual(d["option"]["r11"]["scheme"], "single")

    def test_rental_holds_eight_and_ownership_six(self):
        self.assertEqual(sum(design()["option"]["units"].values()), 8)
        self.assertEqual(sum(design(tenure="social_housing")["option"]["units"].values()), 8)
        self.assertEqual(sum(design(tenure="other")["option"]["units"].values()), 6)

    def test_the_single_building_is_cut_to_fsr_one(self):
        d = design()
        self.assertEqual((d["storeys"], d["height_m"]), (3, 11.5))
        self.assertAlmostEqual(d["plate"]["depth_m"], 15.07, delta=0.02)
        self.assertLessEqual(d["gfa_m2"], 580.6)
        self.assertEqual(d["option"]["setbacks_m"], {"front": 4.9, "side": 1.2, "rear": 10.7})

    def test_the_option_keeps_what_was_asked(self):
        d = design({"scheme": "courtyard", "courtyard_m": 7.5, "rear_depth_m": 9.0, "units": 6, "ground": "grocery", "mix": {"b3": 0, "b2": 1, "b0": 1}})
        k = d["option"]["r11"]
        self.assertEqual((k["scheme"], k["courtyard_m"], k["rear_depth_m"], k["ground"]), ("courtyard", 7.5, 9.0, "grocery"))
        self.assertIn("mix", k)
        self.assertGreater(d["option"]["non_residential_gfa_m2"], 0)
        # asked again from the option alone, the same building comes back
        again = design(k)
        self.assertEqual(again["option"]["massing"], d["option"]["massing"])
        self.assertEqual(again["option"]["units"], d["option"]["units"])

    def test_a_lot_too_small_says_so_and_gives_no_building(self):
        d = design(site={**SITE, "frontage_m": 9.0, "site_area_m2": 280.0})
        self.assertIsNone(d["storeys"])
        self.assertEqual(d["reason"], "r11")
        self.assertTrue(d["words"])

    def test_a_form_that_does_not_fit_keeps_the_forms_to_choose_from(self):
        d = design({"scheme": "courtyard"}, site={**SITE, "depth_m": 32.0, "site_area_m2": 487.7})
        self.assertIsNone(d["storeys"])
        self.assertIn("33.5", d["words"])
        self.assertEqual(len(d["r11"]["choices"]["schemes"]), 3)

    def test_no_lane_recorded_is_said(self):
        d = design(site={**SITE, "context": {}})
        self.assertTrue(any("2.2.7(b)" in n for n in d["r11_notes"]))
        self.assertEqual(design()["r11_notes"], [])

    def test_nonsense_asked_never_raises(self):
        d = design({"scheme": "tower", "units": "many", "courtyard_m": -3, "mix": "all"})
        self.assertEqual(d["option"]["r11"]["scheme"], "single")


class TheRun(unittest.TestCase):
    def run_of(self, ask):
        d = design(ask)
        opt = dict(d["option"], target_programs=[], proponent_type="private", public_funding=False)
        ledger = evaluate(SITE, opt, ON)
        return opt, ledger, massing.build(SITE, opt, ledger)

    def test_a_courtyard_is_two_buildings_and_one_floor_area(self):
        opt, ledger, m = self.run_of({"scheme": "courtyard"})
        p = proposed(m)
        front, rear = p["buildings"]
        self.assertEqual((front["storeys"], rear["storeys"], rear["height_m"]), (3, 2, 8.5))
        self.assertAlmostEqual(p["gfa_m2"], front["gfa_m2"] + rear["gfa_m2"], delta=0.2)
        self.assertLessEqual(p["fsr"], 1.0)
        # the rear building stands 0.9 m off the lane, the courtyard at least 6.1 m between the two
        self.assertAlmostEqual(38.10 - rear["footprint"][2][1], 0.9, delta=0.02)
        self.assertGreaterEqual(rear["footprint"][0][1] - front["footprint"][2][1], 6.1 - 0.02)
        self.assertTrue(any("Director of Planning" in w for w in m["warnings"]))

    def test_side_by_side_stands_2_4_m_apart(self):
        _, _, m = self.run_of({"scheme": "side_by_side"})
        a, b = proposed(m)["buildings"]
        self.assertAlmostEqual(b["footprint"][0][0] - a["footprint"][1][0], 2.4, delta=0.02)

    def test_the_courtyard_rear_yard_is_the_schedules_own(self):
        _, ledger, _ = self.run_of({"scheme": "courtyard"})
        yards = next(r for r in ledger["results"] if r["rule_id"] == "cov.r1_1.setbacks")
        self.assertEqual(yards["status"], "pass")
        self.assertIn("rear 0.9 m", yards["finding"])
        # a single building at 0.9 m from the lane is not a courtyard: the 10.7 m rear yard stands
        opt = dict(design()["option"], target_programs=[])
        opt["setbacks_m"] = {**opt["setbacks_m"], "rear": 0.9}
        one = next(r for r in evaluate(SITE, opt, ON)["results"] if r["rule_id"] == "cov.r1_1.setbacks")
        self.assertNotEqual(one["status"], "pass")

    def test_before_the_version_the_courtyard_yard_is_not_read(self):
        opt = dict(design({"scheme": "courtyard"})["option"], target_programs=[])
        was = next(r for r in evaluate(SITE, opt, date(2026, 11, 17))["results"] if r["rule_id"] == "cov.r1_1.setbacks")
        self.assertNotEqual(was["status"], "pass")

    def test_the_schedules_own_limits_pass(self):
        for ask in ({}, {"scheme": "courtyard"}, {"scheme": "side_by_side"}):
            _, ledger, _ = self.run_of(ask)
            by = {r["rule_id"]: r["status"] for r in ledger["results"]}
            self.assertEqual((by["cov.r1_1.outright_fsr"], by["cov.r1_1.outright_height"]), ("pass", "pass"), ask)

    def test_an_option_without_buildings_is_massed_as_before(self):
        opt = {"id": "o", "storeys": 3, "height_m": 9.9, "gfa_m2": 400, "floor_to_floor_m": 3.3, "setbacks_m": {"front": 4.9, "side": 1.2, "rear": 10.7}}
        m = massing.build(SITE, opt, evaluate(SITE, opt, ON))
        self.assertNotIn("buildings", proposed(m))


class ThePortAndTheRuleFileAgree(unittest.TestCase):
    """The rule stack stays the record: where both hold a figure, r11.py's is the rule file's."""

    def params(self, rule_id):
        rule = next(r for r in load_rules(ROOT / "rules") if r.id == rule_id)
        return rule.version_on(ON).params if hasattr(rule, "version_on") else rule.params_on(ON)

    def test_figures(self):
        fsr, h, sb = (self.params(f"cov.r1_1.{k}") for k in ("outright_fsr", "outright_height", "setbacks"))
        self.assertEqual(r11.UNIT_RULES["fsr_max"]["value"], fsr["max_fsr"])
        self.assertEqual(r11.UNIT_RULES["max_units_other"]["value"], fsr["max_dwelling_units"])
        self.assertEqual(r11.UNIT_RULES["max_units_rental"]["value"], fsr["max_dwelling_units_rental"])
        self.assertEqual((r11.RULES["max_height_m"]["value"], r11.RULES["max_height_m"]["storeys"]), (h["max_height_m"], h["max_storeys"]))
        self.assertEqual(r11.RULES["front_yard_m"]["value"], sb["min_front_yard_m"])
        self.assertEqual(r11.RULES["side_yard_m"]["value"], sb["min_side_yard_m"])
        self.assertEqual(r11.RULES["rear_yard_m"]["value"], sb["min_rear_yard_m"])
        self.assertEqual(r11.FORM_RULES["courtyard_rear_yard_m"]["value"], sb["min_rear_yard_courtyard_m"])


class ThePage(unittest.TestCase):
    def test_the_step_draws_what_the_engine_offers_and_works_nothing_out(self):
        js = (ROOT / "ffm" / "ui" / "r11.js").read_text(encoding="utf-8")
        for word in ("choices", "r11ChecksHtml", "data-r11-scheme", "r11-units", "r11-ground", "r11-access", "data-r11-mix"):
            self.assertIn(word, js)
        # no by-law figure is typed into the page as a rule: the caps, yards and separations come with the read
        for figure in ("10.7", "6.1", "33.5", "19.8", "17.4"):
            self.assertNotIn(figure, js, figure)

    def test_the_static_build_carries_the_port(self):
        from ffm import pages
        self.assertIn("ffm/r11.py", pages.ENGINE_FILES)


if __name__ == "__main__":
    unittest.main()
