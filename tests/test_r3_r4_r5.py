"""The low-rise, mid-rise and high-rise apartment districts, and the City's tower standards (8 Dec 2026, Kai: "add in
the tower typologies to the tool for midrise apartments and highrise apartment district guidelines"). The R3, R4 and R5
schedules and the City-wide Design and Development Guidelines were read from the PDFs Kai saved; before, a lot in any
of these districts read "not assessed" and nothing in the tool knew a tower's floorplate, separation or podium."""

import unittest
from datetime import date

from ffm import engine
from ffm.rules_loader import load_rules

ON = date(2026, 12, 8)
RULES = load_rules()
LOT = {"id": "t", "address": "a test lot", "zoning_district": "R5-1", "site_area_m2": 1800.0, "frontage_m": 48.0, "depth_m": 37.5,
       "in_transit_oriented_area": True}
TOWER = {"id": "o", "name": "o", "tenure": "secured_market_rental", "below_market_unit_share": 0.2, "below_market_discount": 0.2, "storeys": 26,
         "height_m": 80.0, "gfa_m2": 11500, "building_type": "tower", "podium_storeys": 4, "floor_to_floor_m": 3.0, "units": {"one_bed": 150},
         "setbacks_m": {"front": 3.7, "rear": 6.1, "side": 3.7}, "target_programs": []}
LOW = {**TOWER, "building_type": "apartment", "storeys": 6, "height_m": 21.0, "gfa_m2": 1300, "setbacks_m": {"front": 3.7, "rear": 3.1, "side": 1.8}}


def read(site=None, option=None, base=TOWER):
    L = engine.evaluate({**LOT, **(site or {})}, {**base, **(option or {})}, ON, RULES)
    by = {}
    for r in L["results"]:
        if r["status"] != "not_applicable":
            by[r["check"]] = r
    return by


class TheSchedulesAreInTheRules(unittest.TestCase):
    def test_every_sub_district_has_its_four_checks_read_from_the_saved_schedule(self):
        for d in ("R3-1", "R3-2", "R3-3", "R4-1", "R5-1", "R5-2", "R5-3", "R5-4"):
            mine = [r for r in RULES if d in r.applies_to_districts]
            self.assertEqual({r.check for r in mine}, {"district_outright_fsr", "district_outright_height", "district_setbacks", "district_outright_use"}, d)
            for r in mine:
                v = r.version_on(ON)
                self.assertTrue(v.source["verified"], r.id)
                self.assertIn("00 Research/zoning-by-law-district-schedule-r", v.source["read_from"])

    def test_a_high_rise_takes_the_floor_space_ratio_its_tenure_earns(self):
        self.assertEqual(read()["district_outright_fsr"]["values"]["max_fsr_outright"], 6.5)                       # rental, 20% below-market
        self.assertEqual(read(option={"tenure": "social_housing"})["district_outright_fsr"]["values"]["max_fsr_outright"], 6.5)
        self.assertEqual(read(option={"tenure": "other", "below_market_unit_share": None, "social_housing_share": 0.2})["district_outright_fsr"]["values"]["max_fsr_outright"], 5.0)
        self.assertEqual(read(option={"non_residential_gfa_m2": 200})["district_outright_fsr"]["values"]["max_fsr_outright"], 6.8)  # mixed-use, 139 m² or more
        self.assertEqual(read({"zoning_district": "R5-2"})["district_outright_fsr"]["values"]["max_fsr_outright"], 5.5)
        self.assertEqual(read({"zoning_district": "R5-3"}, {"tenure": "other", "below_market_unit_share": None, "social_housing_share": 0.2})["district_outright_fsr"]["values"]["max_fsr_outright"], 6.0)
        self.assertEqual(read({"zoning_district": "R4-1"}, {"tenure": "other"})["district_outright_fsr"]["values"]["max_fsr_outright"], 4.0)

    def test_a_tenure_that_meets_no_condition_gets_only_the_low_rise_figure(self):
        f = read(option={"tenure": "other", "below_market_unit_share": None})["district_outright_fsr"]
        self.assertEqual(f["status"], "fail")
        self.assertEqual(f["values"]["max_fsr_outright"], 1.75)          # R3-1's table for other tenures, 613 m² or more

    def test_the_tall_form_needs_the_site_the_schedule_asks(self):
        small = {"frontage_m": 30.0, "site_area_m2": 1125.0}
        self.assertEqual(read(small)["district_outright_height"]["values"]["max_height_m_outright"], 27.5)            # low-rise, below-market in a TOA
        self.assertEqual(read()["district_outright_height"]["values"]["max_height_m_outright"], 84.0)
        self.assertEqual(read({"zoning_district": "R5-2"})["district_outright_height"]["values"]["max_height_m_outright"], 69.0)
        self.assertEqual(read({"zoning_district": "R4-1"})["district_outright_height"]["values"]["max_height_m_outright"], 47.0)
        corner = {"frontage_m": 40.0, "site_area_m2": 1400.0, "corner_lot": True}
        self.assertEqual(read(corner)["district_outright_height"]["values"]["max_height_m_outright"], 84.0)           # 1,348 m² and 40.0 m on a corner

    def test_r3_reads_its_table_by_site_area_depth_and_corner(self):
        r3 = lambda site, opt=None: read({"zoning_district": "R3-1", **site}, opt, LOW)["district_outright_fsr"]["values"]["max_fsr_outright"]
        self.assertEqual(r3({"site_area_m2": 750.0, "frontage_m": 20.0, "depth_m": 37.5}, {"tenure": "other"}), 1.75)
        self.assertEqual(r3({"site_area_m2": 750.0, "frontage_m": 20.0, "depth_m": 37.5}), 2.2)                         # rental
        self.assertEqual(r3({"site_area_m2": 700.0, "frontage_m": 21.0, "depth_m": 33.3}), 2.4)                         # no deeper than 33.5 m
        self.assertEqual(r3({"site_area_m2": 1000.0, "frontage_m": 30.0, "depth_m": 33.3}), 3.0)                        # below-market in a TOA
        self.assertEqual(r3({"site_area_m2": 1000.0, "frontage_m": 30.0, "depth_m": 33.3, "in_transit_oriented_area": False}), 2.7)
        self.assertEqual(r3({"site_area_m2": 1000.0, "frontage_m": 26.7, "depth_m": 37.5}, {"tenure": "social_housing"}), 2.7)

    def test_a_low_building_in_r5_takes_the_r3_yards_and_no_frontage_limit(self):
        s = read({"frontage_m": 70.0, "site_area_m2": 2625.0}, base=LOW)["district_setbacks"]
        self.assertEqual((s["values"]["min_side_yard_m"], s["values"]["min_rear_yard_m"]), (1.8, 3.1))
        self.assertNotIn("max_site_frontage_m", s["values"])
        tall = read({"frontage_m": 70.0, "site_area_m2": 2625.0})["district_setbacks"]
        self.assertEqual((tall["values"]["min_side_yard_m"], tall["values"]["min_rear_yard_m"], tall["values"]["max_site_frontage_m"]), (3.7, 6.1, 60.7))
        self.assertEqual(tall["status"], "conditional")
        self.assertIn("s.3.1.2.7", tall["finding"])

    def test_an_apartment_is_read_as_an_apartment(self):
        u = read()["district_outright_use"]
        self.assertEqual(u["values"]["use"], "Apartment containing more than 8 dwelling units")
        self.assertEqual(u["status"], "conditional")


class TheTowerStandards(unittest.TestCase):
    def test_a_tower_on_a_lot_too_small_for_the_typical_setbacks_is_conditional_never_a_fail(self):
        # floor area enough for the placeholder plate on every storey above the podium (26 × 650 m²): with less, the
        # plate is the option's floor area over its storeys (checks.tower_plate_of, 8 Dec 2026), 442 m², which fits
        t = read(option={"gfa_m2": 17000})["tower_guidelines"]
        self.assertEqual(t["status"], "conditional")
        v = t["values"]
        self.assertEqual((v["tower_room_w_m"], v["tower_room_d_m"], v["tower_room_m2"]), (23.6, 21.6, 510.0))       # 48 - 2 x 12.2; 37.5 - 3.7 - 12.2
        self.assertFalse(v["tower_fits"])
        self.assertTrue(v["tower_plate_is_placeholder"])
        self.assertIn("24.4 m separation", t["finding"])
        self.assertIn("S1.5.4", t["finding"])
        self.assertIn("not fixed limits", t["finding"])

    def test_a_lane_and_a_corner_give_the_tower_more_room(self):
        v = read({"context": {"lane_behind": True}, "corner_lot": True})["tower_guidelines"]["values"]
        self.assertEqual((v["tower_room_w_m"], v["tower_room_d_m"]), (32.1, 24.7))                                   # 48 - 12.2 - 3.7; 37.5 - 3.7 - 9.1
        self.assertTrue(v["tower_fits"])

    def test_the_floorplate_is_held_to_the_table_by_the_kind_of_tower(self):
        big = {"frontage_m": 80.0, "depth_m": 60.0, "site_area_m2": 4800.0}
        self.assertEqual(read(big, {"tower_plate_m2": 660})["tower_guidelines"]["status"], "pass")
        over = read(big, {"tower_plate_m2": 700})["tower_guidelines"]
        self.assertEqual((over["status"], over["values"]["max_tower_floorplate_m2"]), ("conditional", 670.0))
        social = read(big, {"tower_plate_m2": 700, "tenure": "social_housing"})["tower_guidelines"]
        self.assertEqual((social["status"], social["values"]["max_tower_floorplate_m2"]), ("pass", 746.0))
        self.assertIn("cannot be drawn with no side over 29 m", read(big, {"tower_plate_m2": 900})["tower_guidelines"]["finding"])

    def test_the_podium_is_held_to_15_2_m_and_21_3_m_for_non_market_housing(self):
        big = {"frontage_m": 80.0, "depth_m": 60.0, "site_area_m2": 4800.0}
        six = read(big, {"podium_storeys": 6})["tower_guidelines"]
        self.assertEqual((six["status"], six["values"]["podium_height_m"], six["values"]["max_podium_height_m"]), ("conditional", 18.0, 15.2))
        self.assertEqual(read(big, {"podium_storeys": 6, "tenure": "social_housing"})["tower_guidelines"]["status"], "pass")

    def test_a_low_building_is_no_tower_and_the_rule_is_cited_before_it_is_in_force(self):
        L = engine.evaluate(LOT, LOW, ON, RULES)
        low = next(r for r in L["results"] if r["rule_id"] == "cov.design_guidelines.towers")
        self.assertEqual(low["status"], "not_applicable")
        early = engine.evaluate(LOT, TOWER, date(2026, 10, 26), RULES)
        e = next(r for r in early["results"] if r["rule_id"] == "cov.design_guidelines.towers")
        self.assertEqual(e["status"], "not_applicable")
        self.assertIn("October 27, 2026", e["source"]["title"])


class TheSuggestionRisesAsATower(unittest.TestCase):
    """Before, FSR 6.50 was stacked on the wood-frame standard's six storeys: more floor than the lot has ground."""

    def suggest(self, district):
        from ffm import suggest
        return suggest.suggest({**LOT, "zoning_district": district, "context": {"lane_behind": True}}, [], ON, "outright")

    def test_r5_and_r4_take_the_storeys_that_hold_the_floor_area_on_a_tower_plate(self):
        for district, storeys, gfa in (("R5-1", 18, 11700.0), ("R4-1", 12, 7200.0)):
            S = self.suggest(district)
            o = S["option"]
            self.assertEqual((o["storeys"], o["gfa_m2"]), (storeys, gfa), district)
            self.assertLessEqual(o["gfa_m2"], o["storeys"] * 650.0 + 1)                       # it stands on the plate it names
            self.assertIn("a tower, taller than the wood-frame standard of 6", S["fields"]["storeys"]["note"])
            self.assertIn("tower guidelines apply", S["fields"]["storeys"]["note"])

    def test_a_low_rise_district_is_as_it_was(self):
        o = self.suggest("R3-2")["option"]
        self.assertEqual(o["storeys"], 6)


class TheTowerStandsByTheSetbacks(unittest.TestCase):
    """8 Dec 2026, Kai: "Yes, place the tower". Before, the massing centred the tower whatever stood beside it, and over
    a shallow podium it hung past the podium front and back."""

    OPT = {**TOWER, "tenure": "social_housing", "storeys": 18, "height_m": 59.4, "gfa_m2": 11700, "floor_to_floor_m": 3.3, "podium_storeys": None}

    def mass(self, site=None, option=None):
        from ffm import massing
        s, o = {**LOT, "context": {"lane_behind": True}, **(site or {})}, {**self.OPT, **(option or {})}
        L = engine.evaluate(s, o, ON, RULES)
        m = massing.build(s, o, L)
        return m, m["masses"][0]

    def test_on_a_corner_the_tower_keeps_12_2_m_from_the_neighbour_and_9_1_m_from_the_lane(self):
        m, pm = self.mass({"corner_lot": True, "lot_edges": {"right": "street"}})
        t = pm["tower"]
        self.assertEqual(t["placed_by"], "cov.design_guidelines.towers")
        self.assertGreaterEqual(t["x"], 12.2 - 0.01)                                # the interior side
        self.assertLessEqual(t["x"] + t["w"], 48.0 - 3.7 + 0.01)                    # the flanking street
        self.assertGreaterEqual(t["y"], 3.7 - 0.01)
        self.assertLessEqual(t["y"] + t["d"], 37.5 - 9.1 + 0.01)                    # the rear, a lane behind
        self.assertAlmostEqual(t["area_m2"], 650.0, delta=1)
        self.assertTrue(any("inside the City's typical tower setbacks" in w for w in m["warnings"]))

    def test_the_podium_carries_the_tower(self):
        for site in ({"frontage_m": 60.0, "site_area_m2": 2250.0}, {}):               # placed by the setbacks, and not
            _, pm = self.mass(site, {"podium_storeys": 4, "gfa_m2": 14600 if site else 11700})
            t, (x0, y0) = pm["tower"], pm["footprint"][0]
            self.assertGreaterEqual(t["x"], x0 - 0.02)
            self.assertGreaterEqual(t["y"], y0 - 0.02)
            self.assertLessEqual(t["x"] + t["w"], x0 + pm["plate_width_m"] + 0.02)
            self.assertLessEqual(t["y"] + t["d"], y0 + pm["plate_depth_m"] + 0.02)

    def test_where_the_room_does_not_hold_the_plate_the_tower_is_centred_and_says_so(self):
        m, pm = self.mass()                                                          # mid-block: 23.6 x 24.7 m, 583 m2
        self.assertNotIn("placed_by", pm["tower"])
        self.assertTrue(any("The tower is centred" in w for w in m["warnings"]))


if __name__ == "__main__":
    unittest.main()
