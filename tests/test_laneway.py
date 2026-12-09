"""A laneway house behind a house kept (9 Dec 2026, Kai on an RT-3 lot 7.6 x 37.3 m: "I tried to test a laneway house
in this example and it wont let me ... it should be allowed in this case").

The house kept is read where it stands and the laneway house is placed behind it, by the lane, under RT-3's limits for a
second principal building in the rear yard (s.2.2.2, s.3.1.2.13, s.3.1.1.1(a), s.3.1.2.20): ffm/laneway.py, the rule's
`rear_building` params, massing.build's place for it, the run's reading and open item, and a City outline that runs
past the lot line cut to the lot (boundary._on_this_lot)."""

import unittest
from datetime import date
from pathlib import Path

from ffm import boundary, checks, engine, laneway, massing, suggest
from ffm.rules_loader import load_rules

ROOT = Path(__file__).resolve().parents[1]
ON = date(2026, 12, 9)
RULES = load_rules()
HOUSE = {"id": 1, "building": "house", "height_m": 7.0, "levels": None, "footprint_m2": 102.3,
         "polygon": [[0.8, 5.0], [6.8, 5.0], [6.8, 21.5], [0.8, 21.5]]}
SITE = {"id": "rt3-test", "address": "A test lot, Vancouver, BC", "zoning_district": "RT-3", "municipality": "Vancouver",
        "site_area_m2": 283.5, "frontage_m": 7.6, "depth_m": 37.3, "context": {"lane_behind": True},
        "osm": {"buildings_on_site_omitted": [HOUSE]}, "intent": "laneway", "keep_existing_buildings": True,
        "reading_as": {"tenure": "other"}}


def design(site=SITE, d=None):
    return suggest.read_design(site, ON, d or {"tenure": "other"}, RULES)["design"]


def run(site, option):
    return engine.evaluate(site, dict(option, id="t", tenure="other", target_programs=[]), ON, RULES)


class TheRules(unittest.TestCase):
    def test_rt3_holds_the_rear_building_clauses(self):
        rid, rb = laneway.rear_params(RULES, ON, "RT-3")
        self.assertEqual(rid, "cov.rt3.outright_height")
        self.assertEqual((rb["max_height_m"], rb["max_storeys"], rb["upper_partial_share"], rb["clause"], rb["permitted_by"]),
                         (8.5, 2, 0.5, "s.3.1.2.13", "s.2.2.2"))

    def test_a_district_without_them_reads_as_before(self):
        self.assertIsNone(laneway.rear_params(RULES, ON, "RM-4"))
        D = design(dict(SITE, zoning_district="RM-4"))
        self.assertNotIn("laneway", D)


class ThePlace(unittest.TestCase):
    def test_behind_the_house_clear_of_it_and_by_the_lane(self):
        P = laneway.place(SITE, {"front": 3.7, "rear": 16.95, "side": 0.76}, 0.5)
        self.assertEqual(P["behind"], "house")
        self.assertAlmostEqual(P["x"], 0.76)
        self.assertAlmostEqual(P["w"], 7.6 - 2 * 0.76, places=2)
        # site coverage 50% less the house's 102.3 m² footprint leaves 39.5 m²: the place is shortened from the house's side
        self.assertTrue(P["coverage"]["cut"])
        self.assertAlmostEqual(P["w"] * P["d"], 0.5 * 283.5 - 102.3, delta=0.5)
        self.assertAlmostEqual(P["y"] + P["d"], 37.3 - laneway.REAR_LANE_M, places=1)
        self.assertGreaterEqual(P["y"], 21.5 + massing.KEPT_GAP_M - 1e-6)

    def test_with_no_coverage_cap_it_runs_from_the_house_to_the_lane(self):
        P = laneway.place(SITE, {"front": 3.7, "rear": 16.95, "side": 0.76})
        self.assertAlmostEqual(P["y"], 21.5 + massing.KEPT_GAP_M)
        self.assertAlmostEqual(P["d"], 37.3 - laneway.REAR_LANE_M - 24.5, places=2)

    def test_not_wanted_without_the_house_kept(self):
        self.assertFalse(laneway.wanted(dict(SITE, keep_existing_buildings=False)))
        self.assertFalse(laneway.wanted(dict(SITE, intent="rebuild")))
        self.assertTrue(laneway.wanted(dict(SITE, intent="both")))


class TheDesign(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.site = dict(SITE, kept_floor_area_m2=120)        # room under FSR 0.75: 212.6 - 120 = 92.6 m²
        cls.D = design(cls.site)

    def test_a_laneway_house_is_sized_not_refused(self):
        D = self.D
        self.assertIsNone(D.get("reason"))
        self.assertEqual(D["storeys"], 2)
        self.assertLessEqual(D["height_m"], 8.5)
        self.assertIn("laneway", D)
        self.assertEqual(D["option"]["rear_building"]["kind"], "laneway_house")

    def test_its_upper_storey_is_a_partial_one(self):
        D = self.D
        ground = D["plate"]["area_m2"]
        self.assertLessEqual(D["gfa_m2"] - ground, 0.5 * ground + 0.5)
        self.assertIn("s.3.1.2.13", D["words"])

    def test_the_site_with_both_buildings_stays_under_the_fsr(self):
        self.assertLessEqual(self.D["gfa_m2"] + 120, 0.75 * 283.5 + 0.5)
        self.assertAlmostEqual(self.D["fsr"], (self.D["gfa_m2"] + 120) / 283.5, places=2)

    def test_the_option_keeps_the_house_yards_and_carries_its_own(self):
        o = self.D["option"]
        self.assertGreaterEqual(o["setbacks_m"]["rear"], 16)          # the house's rear yard, as step 2 shows it
        self.assertAlmostEqual(o["rear_building"]["setbacks_m"]["rear"], laneway.REAR_LANE_M)

    def test_drawn_behind_the_house_with_no_outright_mass(self):
        masses = self.D["massing"]["masses"]
        self.assertEqual([x["name"] for x in masses], ["proposed"])
        ys = [p[1] for p in masses[0]["footprint"]]
        self.assertGreaterEqual(min(ys), 21.5 + massing.KEPT_GAP_M - 0.05)
        self.assertLessEqual(max(ys), 37.3 - laneway.REAR_LANE_M + 0.05)
        self.assertTrue(masses[0]["label"].startswith("Laneway house"))

    def test_a_house_using_the_whole_fsr_still_gets_its_laneway_house_with_the_ask(self):
        D = design(dict(SITE, kept_floor_area_m2=230))
        self.assertEqual(D["storeys"], 2)
        self.assertTrue(any("relaxation for a house kept" in w for w in D["over"]))


class TheRun(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        site = dict(SITE, kept_floor_area_m2=120)
        cls.site = site
        cls.opt = design(site)["option"]
        cls.L = run(site, cls.opt)

    def test_the_height_rule_reads_the_rear_building_limits(self):
        # within the laneway house's own limit, the height passes and every table shows that limit (9 Dec 2026, Kai:
        # "building height should be within the rules"); the second building's approval is the use's
        r = next(x for x in self.L["results"] if x["rule_id"] == "cov.rt3.outright_height")
        self.assertEqual(r["status"], "pass")
        self.assertIn("s.3.1.2.13", r["finding"])
        self.assertEqual(r["values"]["max_height_m_outright"], 8.5)
        self.assertEqual(r["values"]["max_storeys_outright"], 2)
        self.assertEqual(r["values"]["max_height_m_principal"], 10.7)

    def test_the_use_is_a_house_in_combination_with_another_principal_building(self):
        # Kai: "shouldn't this be allowed as multidwelling?" A 283.5 m² lot is under multiple dwelling's 510 m²
        # (s.3.1.2.1(a)); RT-3 lists a house with a second principal building as its own conditional use (s.2.2.2)
        r = next(x for x in self.L["results"] if x["rule_id"] == "cov.rt3.uses")
        self.assertEqual(r["status"], "conditional")
        self.assertEqual(r["values"]["use"], "Single Detached House, in combination with another principal building")
        self.assertEqual(r["values"]["regulated_by"], "s.2.2.2")
        self.assertIn("Multiple Dwelling, in combination with another principal building", r["values"]["site_too_small"])
        self.assertIn("510 m²", r["finding"])

    def test_an_apartment_building_on_a_lot_under_510_m2_is_not_a_use_it_allows(self):
        p = next(x for x in RULES if x.id == "cov.rt3.uses").version_on(ON).params
        r = checks.district_outright_use(dict(SITE, intent="rebuild"), {"storeys": 3, "units": {"one_bed": 4}}, p)
        self.assertEqual(r["status"], "fail")
        self.assertIn("s.3.1.2.1(a)", r["finding"])
        r2 = checks.district_outright_use(dict(SITE, site_area_m2=560.0, intent="rebuild"), {"storeys": 3, "units": {"one_bed": 4}}, p)
        self.assertEqual(r2["status"], "conditional")
        self.assertEqual(r2["values"]["use"], "Multiple Dwelling")

    def test_over_the_rear_building_height_fails(self):
        L = run(self.site, dict(self.opt, height_m=9.6, storeys=3))
        r = next(x for x in L["results"] if x["rule_id"] == "cov.rt3.outright_height")
        self.assertEqual(r["status"], "fail")
        self.assertIn("8.5 m", r["finding"])

    def test_the_yards_are_the_house_yards(self):
        r = next(x for x in self.L["results"] if x["rule_id"] == "cov.rt3.setbacks")
        self.assertEqual(r["status"], "pass")

    def test_the_open_item_names_the_placeholders(self):
        u = next(x for x in self.L["summary"]["answers"]["unsure"] if x["rule_id"] == "coverage.laneway")
        self.assertEqual(u["status"], "conditional")
        self.assertIn("3 m between the house and the laneway house", u["finding"])

    def test_the_massing_draws_the_laneway_house_in_its_place(self):
        m = massing.build(self.site, dict(self.opt, id="t", tenure="other"), self.L)
        self.assertTrue(m["envelope"].get("rear_building"))
        self.assertNotIn("outright", [x["name"] for x in m["masses"]])
        ys = [p[1] for p in m["masses"][0]["footprint"]]
        self.assertGreaterEqual(min(ys), 21.5 + massing.KEPT_GAP_M - 0.05)

    def test_rebuild_drops_the_laneway_place(self):
        self.assertIsNone(laneway.rear_setbacks(dict(self.site, intent="rebuild"), self.opt))


class TheOutlineOnThisLot(unittest.TestCase):
    def test_clip_to_a_convex_ring(self):
        sq = [(0, 0), (10, 0), (10, 10), (0, 10)]
        cut = boundary.clip_convex([(-5, 2), (5, 2), (5, 6), (-5, 6)], sq)
        self.assertAlmostEqual(boundary.area(cut), 20.0)
        self.assertEqual(boundary.clip_convex([(20, 20), (30, 20), (30, 30)], sq), [])

    def test_convex_or_not(self):
        self.assertTrue(boundary._convex([(0, 0), (10, 0), (10, 10), (0, 10)]))
        self.assertFalse(boundary._convex([(0, 0), (10, 0), (10, 10), (5, 4), (0, 10)]))

    def test_a_drawn_lot_cuts_an_outline_that_runs_past_it(self):
        site = dict(SITE, boundary_m=[[0, 0], [7.6, 0], [7.6, 37.3], [0, 37.3]],
                    osm={"buildings_on_site_omitted": [dict(HOUSE, polygon=[[-6.0, 5.0], [6.8, 5.0], [6.8, 21.5], [-6.0, 21.5]], footprint_m2=211.2)]})
        b = boundary.buildings_staying(site)[0]
        self.assertAlmostEqual(b["clipped"]["share"], 6.8 / 12.8, places=3)
        self.assertAlmostEqual(b["footprint_m2"], round(211.2 * 6.8 / 12.8, 1))
        self.assertIn("runs past the lot line", checks.kept_floor(site)["words"])


if __name__ == "__main__":
    unittest.main()
