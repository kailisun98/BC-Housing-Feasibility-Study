"""Mixed use beside the tenure, where the zoning takes more than one program (9 Dec 2026, Kai, of a lot in HA-1A: "its
a mixed use. allow Tenure to also include mixed use for multi program zonings"). The homes keep their tenure; a
mixed-use building gives part of its ground floor to shops or offices, and the homes are derived on what is left.
Invented lots only."""
import unittest
from datetime import date
from pathlib import Path

from ffm import limits, suggest
from ffm.rules_loader import load_rules

ROOT = Path(__file__).resolve().parent.parent
RULES = load_rules(ROOT / "rules")
ON = date(2026, 12, 9)


def lot(district: str) -> dict:
    return {"id": "mixed-test", "address": "300 Test St", "zoning_district": district, "municipality": "Vancouver",
            "site_area_m2": 636.1, "frontage_m": 17.4, "depth_m": 36.6}


def read(district: str, **asked):
    site = lot(district)
    reading = suggest.lot_reading(site, ON, RULES, fit_plans=False)
    sheet = limits.sheet(site, ON, RULES, reading)
    design = limits.design(site, reading, sheet, {"as_of": ON.isoformat(), "stamp": None}, {"tenure": "secured_market_rental", "storeys": 6, **asked})
    return site, sheet, design


class WhereMixedUseIsOffered(unittest.TestCase):
    def test_a_use_table_that_lists_a_mixed_use_building_offers_it_with_its_approval(self):
        _, sheet, _ = read("RM-4")
        mu = sheet["mixed_use"]
        self.assertEqual((mu["offer"], mu["listed"], mu["approval"], mu["rule_id"]), (True, True, "conditional", "cov.rm4.uses"))
        self.assertIn("Director of Planning", mu["words"])

    def test_a_use_table_without_one_does_not(self):
        _, sheet, _ = read("M-1")
        self.assertEqual((sheet["mixed_use"]["offer"], sheet["mixed_use"]["listed"]), (False, False))
        _, _, design = read("M-1", mixed_use=True)
        self.assertIsNone(design.get("mixed_use"))

    def test_a_district_the_rules_hold_no_use_table_for_is_offered_it_and_told_the_city_says(self):
        _, sheet, _ = read("HA-1A")
        mu = sheet["mixed_use"]
        self.assertEqual((mu["offer"], mu["listed"]), (True, None))
        self.assertIn("the City's to say", mu["words"])


class AMixedUseBuilding(unittest.TestCase):
    def test_the_shops_take_part_of_the_ground_floor_and_the_tenure_stays(self):
        site, _, homes_only = read("RM-4")
        _, _, mixed = read("RM-4", mixed_use=True)
        self.assertIsNone(homes_only.get("mixed_use"))
        self.assertNotIn("non_residential_gfa_m2", homes_only["option"])
        plate = mixed["plate"]["area_m2"]
        m2 = mixed["mixed_use"]["non_residential_gfa_m2"]
        self.assertEqual(m2, round(plate * limits.MIXED_GROUND_SHARE[0]))
        self.assertEqual(mixed["option"]["non_residential_gfa_m2"], m2)
        self.assertEqual(mixed["option"]["tenure"], "secured_market_rental")
        self.assertEqual(mixed["gfa_m2"], homes_only["gfa_m2"])          # the building is the same; its uses differ
        self.assertIn("shops or offices on the ground floor", mixed["mixed_use"]["words"])

    def test_never_more_than_half_the_building(self):
        self.assertEqual(limits.mixed_floor_m2(400, 500), 240)
        self.assertEqual(limits.mixed_floor_m2(400, 300), 150)
        self.assertIsNone(limits.mixed_floor_m2(None, 300))

    def test_the_homes_are_derived_on_the_floor_over_the_shops(self):
        site, _, mixed = read("RM-4", mixed_use=True)
        fixed = {"storeys": mixed["storeys"], "height_m": mixed["height_m"], "gfa_m2": mixed["gfa_m2"]}
        plain = suggest.suggest(site, [], ON, "outright", fixed=dict(fixed))
        S = suggest.suggest(site, [], ON, "outright", fixed={**fixed, "non_residential_gfa_m2": mixed["mixed_use"]["non_residential_gfa_m2"]})
        o = S["option"]
        self.assertEqual(o["non_residential_gfa_m2"], mixed["mixed_use"]["non_residential_gfa_m2"])
        self.assertEqual(o["residential_gfa_m2"], mixed["gfa_m2"] - o["non_residential_gfa_m2"])
        self.assertEqual(S["fields"]["non_residential_gfa_m2"]["basis"], "mixed_use")
        self.assertLessEqual(sum(v or 0 for v in o["units"].values()), sum(v or 0 for v in plain["option"]["units"].values()))

    def test_the_start_counts_the_homes_the_runs_plans_place(self):
        # the start's plans read the shops and the construction type as the run's do (9 Dec 2026: on a lot like this the
        # start said 21 homes, laid out with no shops on the ground floor, and the run placed 19 of them)
        from ffm import engine, layout, massing
        site, _, _ = read("HA-1A")
        fixed = {"storeys": 6, "height_m": 19.8, "gfa_m2": 2323, "construction_type": "mass_timber", "building_type": "tower",
                 "setbacks_m": {"front": 3.7, "side": 1.4, "rear": 6.0}, "non_residential_gfa_m2": 232}
        S = suggest.suggest(site, [], ON, "outright", fixed=fixed)
        o = {**S["option"], "construction_type": "mass_timber", "building_type": "tower"}
        n = sum(v or 0 for v in o["units"].values())
        ledger = engine.evaluate(site, o, ON, RULES)
        L = layout.solve(site, o, ledger, massing.build(site, o, ledger))
        self.assertGreater(n, 0)
        self.assertEqual((L["units_total"], L["units_placed"]), (n, n))
        # the homes at the street end and the lane end, a scissor stair and the elevator between their corridors (9 Dec
        # 2026, later: a corridor from the street to the lane now takes a third stair beside the elevators at six storeys,
        # and on this plate places fewer homes than this plan)
        self.assertEqual((L["plate"]["arrangement"], L["plate"]["stairs"]), ("ends", "scissor"))
        self.assertEqual([z.get("stairs") for z in L["floors"][1]["zones"] if z["block"] == "core"], ["scissor", "none"])

    def test_the_architects_page_offers_it_under_the_tenure(self):
        js = (ROOT / "ffm" / "ui" / "architect.js").read_text(encoding="utf-8")
        self.assertIn("function mixedHtml(L)", js)
        self.assertIn("d.mixed_use = true", js)
        self.assertIn("fixed.non_residential_gfa_m2", js)


if __name__ == "__main__":
    unittest.main()
