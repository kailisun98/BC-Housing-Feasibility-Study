"""The generalist plan's first pieces (29 Nov 2026): lots assembled into one site, a district tested in place of the
zoning in force, and the package a run is handed over in."""

import copy
import json
import unittest
from datetime import date
from pathlib import Path

from ffm import assembly, engine, layout, massing, package
from ffm.rules_loader import district_of, in_force_district_of, load_rules, tested_district

ROOT = Path(__file__).resolve().parent.parent
ON = date(2026, 10, 23)


def _load(rel: str) -> dict:
    return json.loads((ROOT / rel).read_text(encoding="utf-8"))


SITE = _load("sites/998-e-19th-ave.json")
OPTION = _load("options/998-e-19th-ave-as-approved.json")
RULES = load_rules()


def _lonlat(ring_m, lat0=49.2536, lon0=-123.0837):
    """A ring in metres as [lon, lat], about a point in Vancouver."""
    from ffm.lookup import project
    P = project(lat0, lon0)
    m_lon, m_lat = P(lon0 + 1.0, lat0 + 1.0)
    return [[lon0 + x / m_lon, lat0 + y / m_lat] for x, y in ring_m]


def _lot(address: str, ring_m, district="RM-4", site_id="1") -> dict:
    return {"id": address.lower().replace(" ", "-"), "address": f"{address}, Vancouver, BC", "municipality": "City of Vancouver",
            "zoning_district": district, "toa_tier": None, "owner": None,
            "parcel": {"polygon_lonlat": _lonlat(ring_m), "site_id": site_id, "street": {"name": "E 19th Ave", "bearing_deg": 0.0}},
            "sources": [{"title": "City of Vancouver Open Data: property parcel polygons"}]}


class MergeRings(unittest.TestCase):
    A = [(0, 0), (10, 0), (10, 30), (0, 30)]

    def test_two_lots_sharing_a_line_make_one_outline_of_their_summed_area(self):
        r = assembly.merge_rings([self.A, [(10, 0), (25, 0), (25, 30), (10, 30)]])
        self.assertAlmostEqual(r["area_m2"], 750.0, places=1)
        self.assertEqual(len(r["ring"]), 4)
        self.assertEqual(r["shared"], [{"a": 0, "b": 1, "length_m": 30.0}])

    def test_a_gap_within_the_tolerance_and_a_corner_on_the_neighbours_line(self):
        # the neighbour's line is 0.1 m off and stops two thirds of the way along
        r = assembly.merge_rings([self.A, [(10.1, 0), (25, 0), (25, 20), (10.1, 20)]])
        self.assertEqual(len(r["ring"]), 6)
        self.assertAlmostEqual(r["area_m2"], 300 + 15 * 20, delta=3.0)
        self.assertAlmostEqual(r["shared"][0]["length_m"], 20.0, places=1)
        xs = sorted({round(p[0], 1) for p in r["ring"]})
        self.assertEqual(xs, [0.0, 10.0, 25.0])       # no kink the width of the gap

    def test_lots_across_a_lane_are_refused_with_the_distance(self):
        with self.assertRaisesRegex(ValueError, r"Lot 2 does not adjoin.*6\.0 m away"):
            assembly.merge_rings([self.A, [(16, 0), (25, 0), (25, 20), (16, 20)]])

    def test_lots_meeting_at_a_corner_are_refused(self):
        with self.assertRaisesRegex(ValueError, "only at a corner"):
            assembly.merge_rings([self.A, [(10, 30), (20, 30), (20, 40), (10, 40)]])

    def test_three_lots_in_a_row_and_the_order_does_not_matter(self):
        B, C = [(10, 0), (20, 0), (20, 30), (10, 30)], [(20, 0), (30, 0), (30, 30), (20, 30)]
        for rings in ([self.A, B, C], [C, self.A, B]):
            self.assertAlmostEqual(assembly.merge_rings(rings)["area_m2"], 900.0, places=1)
        # the two ends alone do not touch
        with self.assertRaises(ValueError):
            assembly.merge_rings([self.A, C])

    def test_one_lot_is_not_an_assembly(self):
        with self.assertRaises(ValueError):
            assembly.merge_rings([self.A])


class AssembleSites(unittest.TestCase):
    def setUp(self):
        self.a = _lot("100 E 19th Ave", [(0, 0), (10, 0), (10, 30), (0, 30)], site_id="1")
        self.b = _lot("110 E 19th Ave", [(10, 0), (22, 0), (22, 30), (10, 30)], site_id="2")

    def test_the_site_carries_the_merged_lot_and_the_record_of_its_lots(self):
        s = assembly.assemble_sites([self.a, self.b])
        self.assertAlmostEqual(s["site_area_m2"], 660.0, delta=1.0)
        self.assertAlmostEqual(s["frontage_m"], 22.0, delta=0.2)
        self.assertAlmostEqual(s["depth_m"], 30.0, delta=0.2)
        self.assertEqual(s["zoning_district"], "RM-4")
        self.assertEqual(s["address"], "100 E 19th Ave and 110 E 19th Ave, Vancouver, BC")
        self.assertEqual([x["address"] for x in s["assembly"]["lots"]], [self.a["address"], self.b["address"]])
        self.assertTrue(s["assembly"]["one_district"])
        self.assertEqual(len(s["sources"]), 1)

    def test_lots_in_two_districts_leave_the_district_for_a_person(self):
        self.b["zoning_district"] = "R1-1"
        s = assembly.assemble_sites([self.a, self.b])
        self.assertIsNone(s["zoning_district"])
        self.assertFalse(s["assembly"]["one_district"])
        led = engine.evaluate(s, OPTION, ON, RULES)
        ids = [u["rule_id"] for u in led["summary"]["answers"]["unsure"]]
        self.assertIn("coverage.assembly", ids)
        self.assertIn("coverage.assembly_districts", ids)
        # a district chosen to test answers the second
        led = engine.evaluate(dict(s, tested_district="RM-4"), OPTION, ON, RULES)
        ids = [u["rule_id"] for u in led["summary"]["answers"]["unsure"]]
        self.assertNotIn("coverage.assembly_districts", ids)
        self.assertIn("coverage.tested_district", ids)

    def test_a_lot_named_by_its_address_when_it_does_not_adjoin(self):
        far = _lot("300 E 19th Ave", [(60, 0), (70, 0), (70, 30), (60, 30)], site_id="3")
        with self.assertRaisesRegex(ValueError, "^300 E 19th Ave does not adjoin"):
            assembly.assemble_sites([self.a, far])

    def test_the_same_lot_twice_and_a_lot_without_a_parcel(self):
        with self.assertRaisesRegex(ValueError, "twice"):
            assembly.assemble_sites([self.a, copy.deepcopy(self.a)])
        with self.assertRaisesRegex(ValueError, "no parcel polygon"):
            assembly.assemble_sites([self.a, {"address": "x"}])

    def test_the_assembled_site_runs_and_its_massing_spans_the_old_lot_line(self):
        s = assembly.assemble_sites([self.a, self.b])
        opt = dict(OPTION, storeys=3, height_m=9.9, gfa_m2=600.0, residential_gfa_m2=600.0, non_residential_gfa_m2=0.0,
                   units={"one_bed": 6, "two_bed": 3}, setbacks_m={"front": 3.0, "rear": 3.0, "side": 1.5})
        led = engine.evaluate(s, opt, ON, RULES)
        m = massing.build(s, opt, led)
        self.assertAlmostEqual(m["lot"]["area_m2"], 660.0, delta=1.5)
        self.assertGreater(m["envelope"]["width_m"], 12.0)       # wider than either lot alone (10 m and 12 m)


class TestedDistrict(unittest.TestCase):
    def test_no_tested_district_changes_nothing(self):
        self.assertIsNone(tested_district(SITE))
        self.assertEqual(district_of(SITE), "RM-1")
        a = engine.evaluate(SITE, OPTION, ON, RULES)
        self.assertNotIn("zoning", a["run"])
        # the district in force, typed as the tested one, is not a test
        self.assertIsNone(tested_district(dict(SITE, tested_district="rm-1")))

    def test_a_cd1_is_never_a_tested_district(self):
        self.assertIsNone(tested_district(dict(SITE, tested_district="CD-1 (324)")))

    def test_the_tested_schedule_is_read_and_never_passes(self):
        s = dict(SITE, tested_district="RM-4")
        self.assertEqual((district_of(s), in_force_district_of(s)), ("RM-4", "RM-1"))
        led = engine.evaluate(s, OPTION, ON, RULES)
        self.assertEqual(led["run"]["zoning"], {"basis": "tested", "district": "RM-4", "in_force": "RM-1"})
        by = {r["rule_id"]: r for r in led["results"]}
        self.assertEqual(by["cov.rm1.outright_fsr"]["status"], "not_applicable")
        fsr = by["cov.rm4.outright_fsr"]
        self.assertEqual(fsr["status"], "conditional")            # 2.95 within RM-4's 3.00 for social housing: a pass, held to a condition
        self.assertIn("the lot is zoned RM-1", fsr["finding"])
        self.assertIn("only if Council rezones", fsr["action"])
        for r in led["results"]:
            if r["layer"] == "A" and str(r["check"]).startswith("district_") and not r.get("elsewhere"):
                self.assertNotEqual(r["status"], "pass", r["rule_id"])

    def test_the_answers_say_what_was_and_was_not_read(self):
        led = engine.evaluate(dict(SITE, tested_district="RM-4"), OPTION, ON, RULES)
        a = led["summary"]["answers"]["allowed"]
        # designed to a schedule the lot does not have: not allowed outright as zoned (8 Dec 2026, Kai), and no
        # discretion reaches another district's limits
        self.assertEqual(a["outright"]["verdict"], "no")
        self.assertIn("zoned RM-1", a["outright"]["why"])
        self.assertIn("only a rezoning", a["outright"]["why"])
        self.assertEqual((a["outright"]["tested"], a["outright"]["in_force"]), ("RM-4", "RM-1"))
        self.assertEqual(a["routes"]["outright"]["verdict"], "no")
        self.assertEqual(a["routes"]["discretion"]["verdict"], "no")
        self.assertIn("takes a rezoning", a["routes"]["discretion"]["why"])
        self.assertIn(a["by_rezoning"]["verdict"], ("no", "not yet confirmed", "yes, with conditions"))
        self.assertNotEqual(a["by_rezoning"]["verdict"], "yes")
        item = next(u for u in led["summary"]["answers"]["unsure"] if u["rule_id"] == "coverage.tested_district")
        self.assertIn("rezoning planner", item["contact"])

    def test_the_citys_rezoning_policy_is_still_read_against_the_zoning_in_force(self):
        led = engine.evaluate(dict(SITE, tested_district="RM-4"), OPTION, ON, RULES)
        irp = next(r for r in led["results"] if r["rule_id"] == "cov.irp.social_housing_rezoning")
        self.assertNotEqual(irp["status"], "not_applicable")

    def test_a_district_the_rules_do_not_hold_reads_not_assessed(self):
        led = engine.evaluate(dict(SITE, tested_district="ZZ-9"), OPTION, ON, RULES)
        self.assertEqual(led["summary"]["answers"]["allowed"]["outright"]["verdict"], "not assessed")
        self.assertIn("coverage.district_schedule", [u["rule_id"] for u in led["summary"]["answers"]["unsure"]])


class LotsOfAnAssemblyAndFire(unittest.TestCase):
    def setUp(self):
        a = _lot("100 E 19th Ave", [(0, 0), (10, 0), (10, 30), (0, 30)], site_id="1")
        b = _lot("110 E 19th Ave", [(10, 0), (22, 0), (22, 30), (10, 30)], site_id="2")
        self.site = assembly.assemble_sites([a, b])
        self.opt = dict(OPTION, storeys=3, height_m=9.9, gfa_m2=600.0, residential_gfa_m2=600.0, non_residential_gfa_m2=0.0,
                        units={"one_bed": 6, "two_bed": 3}, setbacks_m={"front": 3.0, "rear": 3.0, "side": 1.5})
        self.led = engine.evaluate(self.site, self.opt, ON, RULES)
        self.m = massing.build(self.site, self.opt, self.led)

    def test_each_lot_is_drawn_in_the_lots_own_frame(self):
        lots = self.m["lot"]["lots"]
        self.assertEqual([x["address"] for x in lots], ["100 E 19th Ave, Vancouver, BC", "110 E 19th Ave, Vancouver, BC"])
        from ffm.boundary import area, bbox
        self.assertAlmostEqual(sum(area(x["ring"]) for x in lots), self.m["lot"]["polygon_area_m2"], delta=2.0)
        whole = bbox(self.m["lot"]["polygon"])
        for x in lots:
            b = bbox(x["ring"])
            self.assertGreaterEqual(b[0], whole[0] - 0.2)
            self.assertLessEqual(b[2], whole[2] + 0.2)
        self.assertNotIn("lots", massing.build(SITE, OPTION, engine.evaluate(SITE, OPTION, ON, RULES))["lot"])

    def test_the_package_carries_the_lots_for_revit(self):
        p = package.build(self.led, self.m)
        self.assertEqual(len(p["lot"]["lots_m"]), 2)
        self.assertTrue(all(len(x["polygon_m"]) >= 4 for x in p["lot"]["lots_m"]))

    def test_fire_distances_measure_and_never_pass(self):
        from ffm import fire
        f = fire.read(self.site, self.m)
        by = {x["face"]: x for x in f["faces"]}
        self.assertEqual(set(by), {"front", "rear", "left", "right"})
        self.assertAlmostEqual(by["left"]["to_lot_line_m"], 1.5, delta=0.15)
        self.assertEqual((by["left"]["runs_along"], by["left"]["said"]), ("neighbour", False))
        self.assertEqual(by["left"]["limiting_distance_m"], by["left"]["to_lot_line_m"])          # to the lot line beside a neighbour
        self.assertEqual(by["front"]["runs_along"], "street")
        self.assertAlmostEqual(by["front"]["limiting_distance_m"], by["front"]["to_lot_line_m"] + fire.STREET_TO_CENTRE_LINE_M, places=2)
        self.assertEqual(f["openings"]["status"], "uncertain")
        self.assertIs(f["definition"]["verified"], False)
        self.assertTrue(f["placeholders"])
        # a lane behind, said by a person: the rear is measured to its centre line
        s = dict(self.site, context={**(self.site.get("context") or {}), "lane_behind": True, "lane_to_centre_line_m": 3.0})
        rear = next(x for x in fire.read(s, self.m)["faces"] if x["face"] == "rear")
        self.assertEqual((rear["runs_along"], rear["beyond_m"]), ("lane", 3.0))
        self.assertIsNone(fire.read(self.site, None))

    def test_the_guidelines_carry_the_fire_reading_only_with_a_massing(self):
        self.assertIsNone(package.guidelines(self.led)["fire"])
        self.assertTrue(package.guidelines(self.led, self.m)["fire"]["faces"])


class SuggestionOnATestedDistrict(unittest.TestCase):
    def test_the_option_names_the_rezoning_as_its_route(self):
        from ffm import suggest
        s = suggest.suggest(dict(SITE, tested_district="RM-4"), [], ON, "outright")
        self.assertIn("Rezoning to RM-4", s["option"]["rezoning_path"])
        self.assertEqual(s["fields"]["rezoning_path"]["basis"], "tested")
        plain = suggest.suggest(SITE, [], ON, "outright")
        self.assertIsNone(plain["option"]["rezoning_path"])


class ReadForAnOwner(unittest.TestCase):
    def test_a_lot_read_for_an_owner_is_not_given_the_social_housing_limits(self):
        from ffm import suggest
        rm4 = dict(SITE, zoning_district="RM-4")
        social = suggest.suggest(rm4, [], ON, "outright")["option"]
        owned = suggest.suggest(dict(rm4, reading_as={"tenure": "other", "proponent_type": "private", "public_funding": False}), [], ON, "outright")
        o = owned["option"]
        self.assertEqual((social["tenure"], social["proponent_type"]), ("social_housing", "non_profit_society"))
        self.assertEqual((o["tenure"], o["proponent_type"], o["public_funding"]), ("other", "private", False))
        self.assertLess(o["gfa_m2"], social["gfa_m2"])           # RM-4: 1.45 for homes that are owned, 3.00 for social housing
        self.assertEqual(owned["fields"]["tenure"]["basis"], "reading_as")
        self.assertNotIn("public_funding", social)
        # a tenure the rules do not know is not a reading
        self.assertEqual(suggest.reading_as({"reading_as": {"tenure": "condo"}}), suggest.SOCIAL_PROBE)

    def test_the_owners_intent_lists_what_the_rules_do_not_hold(self):
        ids = lambda site: [u["rule_id"] for u in engine.evaluate(site, OPTION, ON, RULES)["summary"]["answers"]["unsure"]]
        self.assertNotIn("coverage.laneway", ids(SITE))
        both = ids(dict(SITE, intent="both"))
        self.assertIn("coverage.laneway", both)
        self.assertIn("coverage.conversion", both)
        rebuild = ids(dict(SITE, intent="rebuild"))
        self.assertNotIn("coverage.laneway", rebuild)
        self.assertNotIn("coverage.conversion", rebuild)
        item = next(u for u in engine.evaluate(dict(SITE, intent="laneway"), OPTION, ON, RULES)["summary"]["answers"]["unsure"] if u["rule_id"] == "coverage.laneway")
        self.assertIn("enquiry officer", item["contact"])


class NoPublicFunding(unittest.TestCase):
    def test_the_funders_are_not_read_as_open_items_and_the_answer_says_so(self):
        led = engine.evaluate(SITE, dict(OPTION, public_funding=False), ON, RULES)
        f = led["summary"]["answers"]["funded"]
        self.assertEqual((f["verdict"], f["not_sought"]), ("not assessed", True))
        self.assertIn("no public funding", f["words"])
        layer = {r["rule_id"]: r["layer"] for r in led["results"]}
        self.assertFalse([u for u in led["summary"]["answers"]["unsure"] if layer.get(u["rule_id"]) == "E"])
        # the programs are still in the ledger, tested as before
        self.assertTrue([r for r in led["results"] if r["layer"] == "E" and r["status"] != "not_applicable"])

    def test_an_option_that_does_not_say_is_read_as_before(self):
        a = engine.evaluate(SITE, OPTION, ON, RULES)["summary"]["answers"]
        b = engine.evaluate(SITE, dict(OPTION, public_funding=None), ON, RULES)["summary"]["answers"]
        self.assertEqual(a["funded"], b["funded"])
        self.assertNotIn("not_sought", a["funded"])


class Package(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.ledger = engine.evaluate(SITE, OPTION, ON, RULES)
        cls.m = massing.build(SITE, OPTION, cls.ledger)
        cls.lay = layout.solve(SITE, OPTION, cls.ledger, cls.m)
        cls.pkg = package.build(cls.ledger, cls.m, cls.lay, None, {"by": "A developer", "role": "developer", "to": "An architect", "on": "2026-11-29", "revision": "R1"})

    def test_it_carries_the_run_and_who_handed_it_over(self):
        p = self.pkg
        self.assertEqual(p["schema"], package.SCHEMA)
        self.assertEqual(p["run"]["stamp"], self.ledger["run"]["stamp"]["stamp"])
        self.assertEqual(p["made"]["to"], "An architect")
        self.assertEqual(package.check(p), [])
        site, option = package.inputs(p)
        self.assertEqual(engine.evaluate(site, option, ON, RULES)["run"]["stamp"]["stamp"], p["run"]["stamp"])

    def test_every_schedule_row_has_an_id_and_the_homes_blocks_point_at_theirs(self):
        rows, blks = self.pkg["schedule"], self.pkg["blocks"]
        self.assertEqual([r["id"] for r in rows], [f"P{i:02d}" for i in range(1, len(rows) + 1)])
        self.assertTrue(blks)
        ids = {r["id"] for r in rows}
        linked = [b for b in blks if b["schedule_id"]]
        self.assertTrue(linked)
        self.assertTrue(all(b["schedule_id"] in ids for b in linked))
        homes = {r["id"] for r in rows if r["key"] in OPTION["units"]}
        self.assertTrue(any(b["schedule_id"] in homes for b in blks), "no block carries a home's row")
        two = next(r for r in rows if r["key"] == "two_bed")
        row = next(x for x in self.pkg["placed"] if x["id"] == two["id"])
        self.assertGreater(row["blocks"], 0)
        self.assertGreater(row["drawn_m2"], 0)

    def test_the_guidelines_table_is_the_ledgers_figures(self):
        g = self.pkg["guidelines"]
        self.assertEqual((g["district"], g["basis"]), ("RM-1", "in force"))
        fsr = next(r for r in g["rows"] if r["figure"] == "Floor space ratio")
        self.assertEqual((fsr["limit"], fsr["proposed"], fsr["status"]), (1.2, 2.953, "fail"))
        self.assertTrue(fsr["clause"] and fsr["url"] and fsr["ref"])
        h = next(r for r in g["rows"] if r["figure"] == "Building height")
        self.assertEqual((h["limit"], h["unit"]), (10.7, "m"))

    def test_a_tested_district_says_so_in_the_table(self):
        led = engine.evaluate(dict(SITE, tested_district="RM-4"), OPTION, ON, RULES)
        g = package.guidelines(led)
        self.assertEqual((g["district"], g["basis"], g["in_force"]), ("RM-4", "tested", "RM-1"))
        self.assertIn("only if Council rezones", g["note"])
        self.assertEqual({r["figure"] for r in g["rows"]} >= {"Front yard", "Side yard", "Rear yard", "Use"}, True)
        front = next(r for r in g["rows"] if r["figure"] == "Front yard")
        self.assertEqual((front["limit"], front["proposed"], front["limit_kind"]), (6.1, 3.7, "minimum"))

    def test_a_package_that_is_not_one_is_refused_in_words(self):
        self.assertTrue(package.check([]))
        self.assertTrue(any("carries no site" in w for w in package.check({"schema": package.SCHEMA})))
        bad = dict(self.pkg, blocks=[{"schedule_id": "P99"}])
        self.assertTrue(any("P99" in w for w in package.check(bad)))
        with self.assertRaises(ValueError):
            package.inputs({"schema": "something else"})

    def test_every_block_has_a_height_the_top_floor_included(self):
        self.assertTrue(all(isinstance(b["height_m"], (int, float)) and b["height_m"] > 0 for b in self.pkg["blocks"]))

    def test_a_third_lot_joins_an_assembly(self):
        a = _lot("100 E 19th Ave", [(0, 0), (10, 0), (10, 30), (0, 30)], site_id="1")
        b = _lot("110 E 19th Ave", [(10, 0), (22, 0), (22, 30), (10, 30)], site_id="2")
        c = _lot("120 E 19th Ave", [(22, 0), (32, 0), (32, 30), (22, 30)], site_id="3")
        ab = assembly.assemble_sites([a, b])
        ab["owner_type"] = "private"
        abc = assembly.assemble_sites([ab, c])
        self.assertEqual(len(abc["assembly"]["lots"]), 3)
        self.assertAlmostEqual(abc["site_area_m2"], 960.0, delta=1.5)
        self.assertEqual(abc["owner_type"], "private")        # an answer already given is kept

    def test_a_run_with_no_plans_still_packs_the_homes(self):
        p = package.build(self.ledger)
        self.assertEqual({r["key"] for r in p["schedule"]}, set(OPTION["units"]))
        self.assertEqual(p["blocks"], [])


if __name__ == "__main__":
    unittest.main()


class TheHouseThatStays(unittest.TestCase):
    def test_a_kept_building_is_drawn_on_the_lot_and_not_otherwise(self):
        house = {"id": 7, "building": "house", "height_m": 7.2, "levels": None, "footprint_m2": 96.0,
                 "polygon": [[10.0, 8.0], [22.0, 8.0], [22.0, 16.0], [10.0, 16.0]]}
        site = dict(SITE, osm={**SITE["osm"], "buildings_on_site_omitted": [house]})
        led = engine.evaluate(site, OPTION, ON, RULES)
        self.assertNotIn("existing", massing.build(site, OPTION, led)["lot"])
        kept = dict(site, keep_existing_buildings=True)
        m = massing.build(kept, OPTION, engine.evaluate(kept, OPTION, ON, RULES))
        self.assertEqual(m["lot"]["existing"][0]["ring"], house["polygon"])
        self.assertEqual(m["lot"]["existing"][0]["footprint_m2"], 96.0)


class Cohousing(unittest.TestCase):
    def setUp(self):
        from ffm import cohousing, proforma
        self.co = cohousing
        self.opt = dict(OPTION, cohousing=True, public_funding=False, tenure="other", proponent_type="private",
                        layout={"extra_programs": [{"label": "Common room and kitchen", "area_m2": 420.0}, {"label": "Guest room", "area_m2": 16.0}]})
        self.led = engine.evaluate(SITE, self.opt, ON, RULES)
        self.m = massing.build(SITE, self.opt, self.led)
        self.lay = layout.solve(SITE, self.opt, self.led, self.m)
        self.pf = proforma.build(SITE, self.opt, self.led, self.m, self.lay)

    def test_a_run_that_is_not_cohousing_has_no_table(self):
        self.assertIsNone(self.co.read(engine.evaluate(SITE, OPTION, ON, RULES)))

    def test_the_usual_shared_spaces_grow_with_the_group(self):
        small, big = self.co.shared_spaces(6), self.co.shared_spaces(30)
        common = lambda xs: next(x for x in xs if x["key"] == "common_room")["area_m2"]
        self.assertEqual(common(small), 40.0)                    # the least
        self.assertEqual(common(big), 120.0)                     # 4 m² a household
        self.assertTrue(all("placeholder" in x["basis"] for x in small))

    def test_the_groups_table_adds_up(self):
        c = self.co.read(self.led, self.lay, self.pf)
        self.assertEqual(c["households"], 105)
        self.assertEqual(c["shared_m2"], 436.0)
        self.assertAlmostEqual(c["shared_share"], 436.0 / OPTION["gfa_m2"], places=3)
        self.assertEqual(len(c["homes"]), 4)
        # every home carries its own floor and an equal share of the rest: the floor adds up to the building's
        carried = sum(x["carries_m2"] * x["count"] for x in c["homes"])
        self.assertAlmostEqual(carried, OPTION["gfa_m2"], delta=6.0)
        if c["cost"]:
            self.assertAlmostEqual(sum(x["cost_cad"] * x["count"] for x in c["homes"]), c["cost"]["total_cad"], delta=c["cost"]["total_cad"] * 0.002)
            self.assertEqual(c["cost"]["per_household_cad"], round(c["cost"]["total_cad"] / 105))
        self.assertTrue(any("land" in x for x in c["not_counted"]))
        self.assertTrue(c["placeholders"])

    def test_the_mixes_shrink_as_the_shared_spaces_grow(self):
        none = self.co.mixes(SITE, ON, 2000.0, 0.0, RULES)
        some = self.co.mixes(SITE, ON, 2000.0, 300.0, RULES)
        self.assertTrue(none and some)
        self.assertGreater(none[0]["households"], some[0]["households"])
        self.assertEqual(self.co.mixes(SITE, ON, None, 0.0, RULES), [])

    def test_the_legal_form_is_an_open_item_for_a_lawyer_and_a_lender(self):
        item = next(u for u in self.led["summary"]["answers"]["unsure"] if u["rule_id"] == "coverage.cohousing_tenure")
        self.assertIn("lawyer", item["contact"])
        self.assertNotIn("coverage.cohousing_tenure", [u["rule_id"] for u in engine.evaluate(SITE, OPTION, ON, RULES)["summary"]["answers"]["unsure"]])


class AnAreaLotByLot(unittest.TestCase):
    """ffm.area.read on a made-up block: six 10 x 37 m lots in a row inside one district, a house on two of them."""

    def setUp(self):
        from ffm import area
        self.area = area
        rec = lambda ring_m, **kw: {"geom": {"geometry": {"type": "Polygon", "coordinates": [_lonlat(ring_m) + [_lonlat(ring_m)[0]]]}}, **kw}
        self.parcels = [rec([(i * 10, 0), (i * 10 + 10, 0), (i * 10 + 10, 37), (i * 10, 37)], site_id=f"L{i}", civic_number=str(100 + 2 * i), streetname="E 19TH AV")
                        for i in range(6)]
        self.zoning = [rec([(-20, -20), (80, -20), (80, 60), (-20, 60)], zoning_district="R1-1")]
        self.buildings = [rec([(1, 8), (9, 8), (9, 20), (1, 20)], hgt_agl=7.0), rec([(21, 8), (29, 8), (29, 18), (21, 18)], hgt_agl=4.0)]
        self.data = {"center": {"lat": 49.2536, "lon": -123.0837}, "radius_m": 60, "parcels": self.parcels, "zoning": self.zoning, "buildings": self.buildings}
        self.on = date(2026, 12, 1)

    def test_every_lot_is_read_under_its_own_district(self):
        r = self.area.read(self.data, self.on, rules=RULES)
        self.assertEqual(len(r["lots"]), 6)
        self.assertTrue(all(x["district"] == "R1-1" and x["as_zoned"]["assessed"] for x in r["lots"]))
        z = r["totals"]["as_zoned"]
        self.assertEqual(z["homes"], sum(x["as_zoned"]["homes"] for x in r["lots"]))
        self.assertEqual(z["people"], round(z["homes"] * self.area.PERSONS_PER_HOME))
        self.assertAlmostEqual(z["fsr"], 1.0, delta=0.02)                 # R1-1's multiplex floor space ratio
        self.assertIsNone(r["totals"]["scenario"])
        self.assertIsNone(r["totals"]["change"])
        self.assertEqual(r["lots"][0]["frontage_m"], 10.0)                # the shorter side

    def test_what_stands_today_is_counted_on_the_lot_it_stands_on(self):
        r = self.area.read(self.data, self.on, rules=RULES)
        by = {x["id"]: x for x in r["lots"]}
        self.assertEqual((by["L0"]["existing"]["buildings"], by["L1"]["existing"]["buildings"], by["L2"]["existing"]["buildings"]), (1, 0, 1))
        self.assertAlmostEqual(by["L0"]["existing"]["footprint_m2"], 96.0, delta=1.0)
        self.assertAlmostEqual(by["L0"]["existing"]["floor_m2_rough"], 192.0, delta=3.0)    # 7 m: two floors
        self.assertEqual(r["totals"]["existing"]["buildings"], 2)

    def test_a_tested_district_changes_only_the_lots_it_is_put_on(self):
        every = self.area.read(self.data, self.on, tested="RM-4", rules=RULES)
        self.assertEqual(every["selected"], 6)
        self.assertGreater(every["totals"]["change"]["homes"], 0)
        self.assertGreater(every["totals"]["scenario"]["fsr"], every["totals"]["as_zoned"]["fsr"])
        two = self.area.read(self.data, self.on, tested="RM-4", selected=["L1", "L4"], rules=RULES)
        self.assertEqual(two["selected"], 2)
        self.assertEqual([x["id"] for x in two["lots"] if x["tested"]], ["L1", "L4"])
        self.assertLess(two["totals"]["change"]["homes"], every["totals"]["change"]["homes"])
        untouched = next(x for x in two["lots"] if x["id"] == "L0")
        self.assertEqual(untouched["scenario"], untouched["as_zoned"])

    def test_a_district_the_rules_do_not_hold_is_not_assessed_never_zero(self):
        data = dict(self.data, zoning=[dict(self.zoning[0], zoning_district="ZZ-9")])
        r = self.area.read(data, self.on, rules=RULES)
        self.assertEqual(r["totals"]["as_zoned"]["lots_assessed"], 0)
        self.assertEqual(r["totals"]["as_zoned"]["lots_not_assessed"], 6)
        self.assertIsNone(r["totals"]["as_zoned"]["fsr"])

    def test_it_says_what_the_figures_are_not(self):
        r = self.area.read(self.data, self.on, rules=RULES)
        text = " ".join(r["assumptions"])
        for word in ("not a forecast", "typed from recollection", "schematic", "not assessed"):
            self.assertIn(word, text)
        with self.assertRaises(ValueError):
            self.area.read(dict(self.data, parcels=[]), self.on, rules=RULES)

    def test_adjoining_lots_chosen_together_are_one_property_in_the_scenario(self):
        r = self.area.read(self.data, self.on, tested="RM-4", selected=["L1", "L2", "L4"], rules=RULES, assemble=True)
        self.assertEqual(len(r["assemblies"]), 1)
        a = r["assemblies"][0]
        self.assertEqual(a["lots"], ["L1", "L2"])
        self.assertAlmostEqual(a["area_m2"], 740.0, delta=2.0)
        self.assertAlmostEqual(a["frontage_m"], 20.0, delta=0.2)
        self.assertAlmostEqual(a["shared_m"], 37.0, delta=0.2)
        by = {x["id"]: x for x in r["lots"]}
        self.assertEqual((by["L1"].get("assembly"), by["L2"].get("assembly"), by["L4"].get("assembly")), (a["id"], a["id"], None))
        self.assertNotIn("envelope_scenario", by["L1"])
        # the scenario counts the assembly once, beside L4 and the lots left as zoned
        others = [x for x in r["lots"] if not x.get("assembly")]
        homes = sum(x["scenario"]["homes"] for x in others if x["scenario"]["assessed"]) + (a["scenario"]["homes"] if a["scenario"]["assessed"] else 0)
        self.assertEqual(r["totals"]["scenario"]["homes"], homes)
        self.assertEqual(r["totals"]["scenario"]["lots_assessed"] + r["totals"]["scenario"]["lots_not_assessed"], 5)
        # as zoned, every lot stays a parcel of its own
        self.assertEqual(r["totals"]["as_zoned"]["lots_assessed"], 6)
        self.assertTrue(any("one site" in x for x in r["assumptions"]))
        # without the flag, or with no test, nothing is assembled
        self.assertEqual(self.area.read(self.data, self.on, tested="RM-4", selected=["L1", "L2"], rules=RULES)["assemblies"], [])
        self.assertEqual(self.area.read(self.data, self.on, selected=["L1", "L2"], rules=RULES, assemble=True)["assemblies"], [])

    def test_r1_1_tested_reads_the_lots_in_the_form_the_planner_chose(self):
        """8 Dec 2026: R1-1 tested in the planner reads each chosen lot as the architect's tool does (ffm/r11.py), in the
        configuration chosen, and lays the buildings out on the lot with the front toward the named street."""
        streets = [{"name": "E 19th Ave", "use": "residential", "points": _lonlat([(-20, -6), (80, -6)])},
                   {"name": "", "use": "lane", "points": _lonlat([(-20, 40), (80, 40)])}]
        data = dict(self.data, streets=streets)
        single = self.area.read(data, self.on, tested="R1-1", selected=["L1", "L4"], rules=RULES, r11={"scheme": "single"})
        by = {x["id"]: x for x in single["lots"]}
        y = by["L1"]["tested"]
        self.assertTrue(y["assessed"])
        self.assertEqual(y["r11"]["scheme"], "single")
        self.assertEqual(y["homes"], 4)                                    # a 10 x 37 m lot: four homes, as the architect's tool gives
        self.assertEqual(single["r11"]["read"], 2)
        bm = by["L1"]["envelope_scenario"]["buildings"]
        self.assertEqual(len(bm), 1)
        ys = [p[1] for p in bm[0]["ring"]]
        xs = [p[0] for p in bm[0]["ring"]]
        self.assertAlmostEqual(min(ys), 4.9, delta=0.3)                     # the front yard off the street side (y = 0)
        self.assertTrue(10.0 < min(xs) < max(xs) < 20.0)                    # inside L1
        # a courtyard: two buildings, the rear one at the lane end
        court = self.area.read(data, self.on, tested="R1-1", selected=["L1"], rules=RULES, tenure="secured_market_rental", r11={"scheme": "courtyard"})
        L1 = next(x for x in court["lots"] if x["id"] == "L1")
        self.assertEqual(L1["tested"]["r11"]["scheme"], "courtyard")
        self.assertEqual([b["key"] for b in L1["envelope_scenario"]["buildings"]], ["front", "rear"])
        rear = L1["envelope_scenario"]["buildings"][1]
        self.assertGreater(min(p[1] for p in rear["ring"]), 25.0)
        # side by side does not fit 10 m: the single building is read there instead, and said
        side = self.area.read(data, self.on, tested="R1-1", selected=["L1"], rules=RULES, r11={"scheme": "side_by_side"})
        L1 = next(x for x in side["lots"] if x["id"] == "L1")
        self.assertEqual(L1["tested"]["r11"]["scheme"], "single")
        self.assertTrue(L1["tested"]["r11"]["fell_back"])
        self.assertEqual(side["r11"]["fell_back"], 1)
        # two lots chosen together are one property in the form: side by side fits 20 m
        two = self.area.read(data, self.on, tested="R1-1", selected=["L1", "L2"], rules=RULES, tenure="secured_market_rental", assemble=True, r11={"scheme": "side_by_side"})
        a = two["assemblies"][0]
        self.assertEqual(a["tested"]["r11"]["scheme"], "side_by_side")
        self.assertEqual(len(a["envelope_scenario"]["buildings"]), 2)
        self.assertTrue(any("architect's tool" in x for x in two["assumptions"]))
        # another district tested: no R1-1 configuration is read
        self.assertIsNone(self.area.read(data, self.on, tested="RM-4", selected=["L1"], rules=RULES, r11={"scheme": "courtyard"})["r11"])

    def test_the_planners_own_envelope_by_storeys_and_the_yards_on_the_lot(self):
        """8 Dec 2026: the planner's own envelope by storeys and a floor-to-floor height, or by its total height; the
        yards drawn on each chosen lot, front toward the named street; a footprint too big for them said."""
        streets = [{"name": "E 19th Ave", "use": "residential", "points": _lonlat([(-20, -6), (80, -6)])}]
        data = dict(self.data, streets=streets)
        floors = self.area.read(data, self.on, selected=["L1"], rules=RULES, own={"storeys": 4, "floor_to_floor_m": 3.0, "coverage": 0.3})
        L1 = next(x for x in floors["lots"] if x["id"] == "L1")
        self.assertEqual((L1["own"]["storeys"], L1["own"]["height_m"], L1["own"]["by"]), (4, 12.0, "storeys"))
        tall = self.area.read(data, self.on, selected=["L1"], rules=RULES, own={"height_m": 12.0, "floor_to_floor_m": 3.0, "coverage": 0.3})
        self.assertEqual(next(x for x in tall["lots"] if x["id"] == "L1")["own"]["storeys"], 4)
        self.assertEqual(self.area._own_figures({"height_m": 10.0, "coverage": 0.5}, 3.3)[1], 3)
        # the yards: a box inside the lot, its front yard off the street side (y = 0), with the map's outline beside it
        Y = L1["yards"]
        self.assertTrue(Y["front_m"] > 0 and Y["side_m"] > 0)
        ys, xs = [p[1] for p in Y["ring"]], [p[0] for p in Y["ring"]]
        self.assertAlmostEqual(min(ys), Y["front_m"], delta=0.3)
        self.assertAlmostEqual(min(xs), 10.0 + Y["side_m"], delta=0.3)
        self.assertEqual(len(Y["ring_lonlat"]), 4)
        self.assertIn("yards_as_zoned", next(x for x in floors["lots"] if x["id"] == "L3"))
        self.assertNotIn("yards", next(x for x in floors["lots"] if x["id"] == "L3"))       # not chosen
        # the footprint stands inside the yards where it fits; past them it is said
        env = L1["envelope_scenario"]["ring"]
        self.assertGreaterEqual(min(p[1] for p in env), Y["front_m"] - 0.05)
        big = self.area.read(data, self.on, selected=["L1"], rules=RULES, own={"height_m": 12.0, "coverage": 0.95})
        self.assertIn("footprint", next(x for x in big["lots"] if x["id"] == "L1")["own"]["over"])

    def test_a_tested_district_at_the_most_its_clauses_allow(self):
        """8 Dec 2026: a midrise or highrise test read at its outright figures or at the most its clauses allow (the
        Director of Planning's FSR and height), each clause named, the floor area held to the plate times the floors."""
        out = self.area.read(self.data, self.on, tested="RM-6", selected=["L1"], rules=RULES)
        most = self.area.read(self.data, self.on, tested="RM-6", selected=["L1"], rules=RULES, limits="most")
        o1, m1 = (next(x for x in r["lots"] if x["id"] == "L1")["tested"] for r in (out, most))
        self.assertNotIn("most", o1)
        self.assertTrue(m1["most"])
        self.assertGreater(m1["gfa_m2"], o1["gfa_m2"])
        self.assertLessEqual(m1["fsr"], m1["limit_fsr"] + 0.01)
        self.assertLessEqual(m1["height_m"], m1["limit_height_m"])
        self.assertEqual(m1["outright"]["gfa_m2"], o1["gfa_m2"])
        self.assertTrue(any("s.3.1.1.1" in c for c in m1["clauses"]))
        # the result says what was asked and whether anything reads higher, counted by property
        self.assertEqual((out["limits"]["asked"], out["limits"]["higher"]), ("outright", 1))
        self.assertEqual((most["limits"]["asked"], most["limits"]["higher"]), ("most", 1))
        self.assertTrue(any("Director of Planning may allow" in a for a in most["assumptions"]))
        # a schedule with nothing past its outright figures reads the same either way
        rm1 = self.area.read(self.data, self.on, tested="RM-1", selected=["L1"], rules=RULES, limits="most")
        self.assertEqual(rm1["limits"]["higher"], 0)
        self.assertNotIn("most", next(x for x in rm1["lots"] if x["id"] == "L1")["tested"])
        # no district tested: no limits read
        self.assertIsNone(self.area.read(self.data, self.on, rules=RULES)["limits"])

    def test_pitched_roofs_and_the_sidewalks_come_with_the_area(self):
        """8 Dec 2026, Kai: "show the roofs on the houses" and "also sidewalks"."""
        self.assertEqual(self.area._roof_of({"rooftype": "Pitched", "med_slope": 31}), {"pitch_deg": 31.0, "form": "gable"})
        self.assertIsNone(self.area._roof_of({"rooftype": "Pitched", "med_slope": 4}))       # too low a slope to be a pitch
        data = dict(self.data, buildings=[dict(self.buildings[0], rooftype="Pitched", med_slope=30), self.buildings[1]])
        walk = {"hundred_block": "900 E 19TH AV S", "sidewalk_condition_index_rating": "Good",
                "geom": {"geometry": {"type": "MultiLineString", "coordinates": [_lonlat([(-10, -3), (40, -3)]), _lonlat([(45, -3), (60, -3)])]}}}
        sw = self.area.sidewalks_from([walk])
        self.assertEqual([(s["block"], s["rating"], len(s["points"])) for s in sw], [("900 E 19TH AV S", "Good", 2)] * 2)
        r = self.area.read(dict(data, sidewalks=sw), self.on, rules=RULES)
        roofs = [b.get("roof") for l in r["lots"] for b in l["buildings_m"]]
        # the same day, "the roofs are currently not shown for all buildings": a house the City records as complex, or as
        # flat but still sloping, is drawn hipped; a flat roof, or a large building, stays flat
        self.assertEqual(self.area._roof_of({"rooftype": "Complex", "med_slope": 16, "area_m2": 95}), {"pitch_deg": 16.0, "form": "hip"})
        self.assertEqual(self.area._roof_of({"rooftype": "Flat", "med_slope": 12, "area_m2": 140}), {"pitch_deg": 12.0, "form": "hip"})
        self.assertIsNone(self.area._roof_of({"rooftype": "Flat", "med_slope": 7, "area_m2": 140}))
        self.assertIsNone(self.area._roof_of({"rooftype": "Flat", "med_slope": 31}))         # no area: not known to be a house
        self.assertIsNone(self.area._roof_of({"rooftype": "Complex", "med_slope": 16, "area_m2": 1400}))
        self.assertIn({"pitch_deg": 30.0, "form": "gable"}, roofs)
        self.assertIn(None, roofs)
        self.assertEqual(len(r["sidewalks"]), 2)
        self.assertAlmostEqual(r["sidewalks"][0]["points_m"][0][1], -3.0, delta=0.3)
        self.assertEqual(r["sidewalk_width_m"], self.area.SIDEWALK_WIDTH_M)
        self.assertTrue(any("sidewalk inventory" in a for a in r["assumptions"]) and any("drawn hipped" in a for a in r["assumptions"]))

    def test_the_street_trees_are_carried_into_the_areas_metres(self):
        trees = [{"point": _lonlat([(5, -4)])[0], "height_m": 10.0, "diameter_cm": 30.0, "name": "Red Maple"}, {"point": _lonlat([(25, -4)])[0], "height_m": None, "diameter_cm": None, "name": None}]
        r = self.area.read(dict(self.data, trees=trees), self.on, rules=RULES)
        self.assertEqual(len(r["trees"]), 2)
        t0, t1 = r["trees"]
        self.assertEqual((t0["height_m"], t0["crown_m"], t0["height_given"]), (10.0, 6.0, True))
        self.assertEqual((t1["height_m"], t1["height_given"]), (self.area.TREE_HEIGHT_UNKNOWN_M, False))
        self.assertTrue(any("public-trees" in x for x in r["assumptions"]))
        self.assertEqual(self.area.trees_from([{"geom": {"geometry": {"type": "Point", "coordinates": [-123.08, 49.25]}}, "common_name": "GINKGO OR MAIDENHAIR TREE", "height_m": 7.6, "diameter_cm": 12.7}]),
                         [{"point": [-123.08, 49.25], "height_m": 7.6, "diameter_cm": 12.7, "name": "Ginkgo Or Maidenhair Tree"}])


class TheGroundTheStreetsAndAnEnvelopeOfOnesOwn(AnAreaLotByLot):
    """The same made-up block with two contours across it and a street, and a planner's own height and footprint."""

    def test_the_planners_own_envelope_stands_in_and_says_where_it_goes_past_the_schedule(self):
        r = self.area.read(self.data, self.on, tested="RM-4", selected=["L1"], own={"height_m": 20, "coverage": 0.5}, rules=RULES)
        lot = next(x for x in r["lots"] if x["id"] == "L1")
        o = lot["own"]
        self.assertEqual((o["storeys"], o["height_m"], o["coverage"]), (6, 20.0, 0.5))
        self.assertEqual(o["gfa_m2"], round(370 * 0.5 * 6))
        self.assertGreater(o["homes"], lot["tested"]["homes"])
        self.assertEqual(lot["scenario"], o)
        self.assertIn("height_m", o["over"])
        self.assertIn("fsr", o["over"])
        self.assertEqual(lot["envelope_scenario"]["height_m"], 20.0)
        self.assertIsNone(next(x for x in r["lots"] if x["id"] == "L0")["own"])
        self.assertEqual(r["own"], {"height_m": 20, "coverage": 0.5})
        self.assertTrue(any("not anything a schedule allows" in a for a in r["assumptions"]))

    def test_an_envelope_of_ones_own_needs_no_tested_district_and_half_of_one_is_none(self):
        r = self.area.read(self.data, self.on, own={"height_m": 9, "coverage": 0.4}, rules=RULES)
        self.assertIsNotNone(r["totals"]["scenario"])
        self.assertEqual(r["selected"], 6)
        r2 = self.area.read(self.data, self.on, own={"height_m": 9}, rules=RULES)
        self.assertIsNone(r2["totals"]["scenario"])

    def test_lots_sit_on_the_nearest_contour_and_streets_keep_their_names(self):
        line = lambda y, e: {"elevation_m": e, "points": _lonlat([(x, y) for x in range(-20, 81, 10)])}
        data = dict(self.data, contours=[line(-5, 40.0), line(45, 43.0)],
                    streets=[{"name": "E 19th Ave", "use": "residential", "points": _lonlat([(-20, -8), (80, -8)])}, {"name": "", "use": "lane", "points": _lonlat([(-20, 40), (80, 40)])}])
        r = self.area.read(data, self.on, rules=RULES)
        self.assertEqual(r["ground"], {"lowest_m": 40.0, "highest_m": 43.0, "contours": 2})
        self.assertIn(r["lots"][0]["ground_m"], (0.0, 3.0))
        self.assertEqual([s["name"] for s in r["streets"]], ["E 19th Ave", ""])
        self.assertEqual(r["streets"][0]["ground_m"], 0.0)
        self.assertEqual(r["streets"][1]["ground_m"], 3.0)
        # with no contours every lot is on the flat
        self.assertEqual({x["ground_m"] for x in self.area.read(self.data, self.on, rules=RULES)["lots"]}, {0.0})

    def test_a_citywide_contour_is_cut_to_the_runs_inside_the_radius(self):
        rec = {"elevation": 45.0, "geom": {"geometry": {"type": "LineString", "coordinates": _lonlat([(x, 0) for x in range(-500, 501, 20)])}}}
        cut = self.area.clip_contours([rec], 49.2536, -123.0837, 100)
        self.assertEqual(len(cut), 1)
        self.assertEqual(cut[0]["elevation_m"], 45.0)
        self.assertLessEqual(len(cut[0]["points"]), 11)
        self.assertEqual(self.area.clip_contours([{"elevation": None, "geom": rec["geom"]}], 49.2536, -123.0837, 100), [])


class AfterTheArchitectsRun(unittest.TestCase):
    """What three role-played architects found on 1 Dec 2026, held."""

    def test_a_tested_run_does_not_say_the_lot_is_zoned_the_tested_district(self):
        led = engine.evaluate(dict(SITE, tested_district="RM-4"), OPTION, ON, RULES)
        rm1 = next(r for r in led["results"] if r["rule_id"] == "cov.rm1.outright_fsr")
        self.assertIn("tested in place of the zoning in force (RM-1)", rm1["finding"])
        self.assertNotIn("this site is zoned RM-4", rm1["finding"])
        plain = next(r for r in engine.evaluate(SITE, OPTION, ON, RULES)["results"] if r["rule_id"] == "cov.rm4.outright_fsr")
        self.assertIn("this site is zoned RM-1", plain["finding"])

    def test_the_table_marks_a_figure_cited_at_second_hand_and_says_where_yards_are_missing(self):
        led = engine.evaluate(SITE, OPTION, ON, RULES)
        g = package.guidelines(led)
        fsr = next(r for r in g["rows"] if r["figure"] == "Floor space ratio")
        self.assertTrue(fsr["to_confirm"])                     # RM-1's figure is the referral report's, with a verify note
        self.assertTrue(fsr["verify"])
        yards = next(r for r in g["rows"] if r["figure"] == "Yards")
        self.assertEqual((yards["status"], yards["rule_id"]), ("uncertain", "coverage.yards"))
        self.assertIn("front 3.7 m", yards["proposed"])
        self.assertIn("Council approved a rezoning", g["note"])
        # the run's own open item keeps to rules marked unverified, as decided on 16 Nov 2026
        self.assertNotIn("coverage.schedule_unverified", [u["rule_id"] for u in led["summary"]["answers"]["unsure"]])
        # a district with a yard rule gets no such row
        rows = package.guidelines(engine.evaluate(dict(SITE, tested_district="RM-4"), OPTION, ON, RULES))["rows"]
        self.assertFalse([r for r in rows if r["figure"] == "Yards"])

    def test_fire_distances_read_the_corners_street_and_a_lane_the_lookup_found(self):
        from ffm import fire
        led = engine.evaluate(SITE, OPTION, ON, RULES)
        m = massing.build(SITE, OPTION, led)
        base = {x["face"]: x for x in fire.read(SITE, m)["faces"]}
        self.assertEqual(base["front"]["basis"], "said")
        cross = dict(SITE, osm={**SITE["osm"], "frame": {**SITE["osm"]["frame"], "snapped_m": {"x": 0, "y": 0, "cross_street": {"name": "Windsor St", "side": "left"}}}},
                     suggested={"context.lane_behind": {"value": True, "also": {"context.lane_to_centre_line_m": 3.1}}})
        f = {x["face"]: x for x in fire.read(cross, m)["faces"]}
        self.assertEqual((f["left"]["runs_along"], f["left"]["basis"], f["left"]["said"]), ("street", "on file", False))
        # the site records a 6 m lane: half its width is the centre line, before the lookup's own measure
        self.assertEqual((f["rear"]["runs_along"], f["rear"]["basis"], f["rear"]["beyond_m"]), ("lane", "on file", 3.0))
        self.assertIn("confirm", f["left"]["note"])
        self.assertEqual(f["right"]["basis"], "assumed")
        # a recorded street width is half to the centre line, and then nothing is a placeholder for the street
        wide = dict(cross, context={**(SITE.get("context") or {}), "street": {"name": "E 19th Ave", "width_m": 20}})
        r = fire.read(wide, m)
        self.assertEqual(next(x for x in r["faces"] if x["face"] == "front")["beyond_m"], 10.0)
        self.assertFalse([p for p in r["placeholders"] if "street" in p])
        self.assertIn("never more than the distance at right angles", r["definition"]["measured"])

    def test_a_tested_districts_limit_is_not_labelled_outright(self):
        s = dict(SITE, tested_district="RM-4")
        m = massing.build(s, OPTION, engine.evaluate(s, OPTION, ON, RULES))
        label = next(x["label"] for x in m["masses"] if x["name"] == "outright")
        self.assertTrue(label.startswith("RM-4, tested, not in force"))
        plain = massing.build(SITE, OPTION, engine.evaluate(SITE, OPTION, ON, RULES))
        self.assertTrue(next(x["label"] for x in plain["masses"] if x["name"] == "outright").startswith("Outright:"))

    def test_a_road_is_found_by_its_name_however_its_suffix_is_written(self):
        from ffm.osm import norm_name
        self.assertEqual(norm_name("Windsor St"), norm_name("Windsor Street"))


class ThePlanSolverAfterTheArchitects(unittest.TestCase):
    """1 Dec 2026, the two findings left from the three role-played architects' run: the core was drawn across the
    corridor, so the blocks summed to more floor than the plates hold, and a narrow lot's plan left spare floor beside
    homes that "did not fit"."""

    @classmethod
    def setUpClass(cls):
        cls.L = engine.evaluate(SITE, OPTION, ON, RULES)
        cls.m = massing.build(SITE, OPTION, cls.L)
        cls.lay = layout.solve(SITE, OPTION, cls.L, cls.m)
        # a plate like the one on a 13.4 m lot: 11.1 m wide, 28.4 m deep, six storeys
        cls.o_n = {**OPTION, "storeys": 6, "units": {"studio": 4, "one_bed": 9, "two_bed": 7, "three_bed_plus": 2},
                   "non_residential_gfa_m2": 0, "accessible_units": 1}
        cls.o_n.pop("layout", None)
        cls.L_n = engine.evaluate(SITE, cls.o_n, ON, RULES)
        cls.m_n = {**cls.m, "masses": [{**x, "plate_width_m": 11.1, "plate_depth_m": 28.4, "storeys": 6, "parts": None, "tower": None}
                                       if x["name"] == "proposed" else x for x in cls.m["masses"]]}
        cls.narrow = layout.solve(SITE, cls.o_n, cls.L_n, cls.m_n)

    def test_no_core_stands_across_a_corridor_and_the_blocks_sum_to_the_plates(self):
        for fl in self.lay["floors"]:
            cores = [z for z in fl["zones"] if z["block"] == "core"]
            for c in (z for z in fl["zones"] if z["block"] == "corridor"):
                self.assertTrue(all(layout._inter(c, k) < 0.05 for k in cores), fl["name"])
        drawn = sum(z["area_m2"] for fl in self.lay["floors"] for z in fl["zones"] if z["block"] != "void")
        plates = self.lay["totals"]["plates_m2"]
        self.assertAlmostEqual(drawn, plates, delta=0.005 * plates)
        self.assertAlmostEqual(self.lay["area_schedule"]["totals"]["gross_m2"], plates, delta=0.005 * plates)

    def test_the_core_still_holds_the_elevators_it_did_with_its_lobby(self):
        fl = self.lay["floors"][1]
        main = max((z for z in fl["zones"] if z["block"] == "core"), key=lambda z: z["w"])
        self.assertEqual(layout.lift_room(main, fl["zones"]), layout.lift_room({"w": main["w"], "d": main["d"] + 1.8}))
        self.assertGreater(layout.lift_room(main, fl["zones"]), layout.lift_room({"w": 2.2, "d": 10.0}))

    def test_a_corridor_drawn_through_a_core_is_counted_once(self):
        floors = [{"zones": [{"block": "core", "x": 4.0, "y": 0.0, "w": 7.0, "d": 10.0, "area_m2": 70.0},
                             {"block": "corridor", "x": 0.0, "y": 4.0, "w": 20.0, "d": 1.8, "area_m2": 36.0}]}]
        layout.net_corridors(floors)
        corr = floors[0]["zones"][1]
        self.assertAlmostEqual(corr["area_m2"], 36.0 - 7.0 * 1.8, places=1)
        self.assertAlmostEqual(corr["crossed_m2"], 12.6, places=1)
        layout.net_corridors(floors)                      # read again, it comes off once
        self.assertAlmostEqual(floors[0]["zones"][1]["area_m2"], 23.4, places=1)

    def test_a_leftover_too_short_for_a_home_goes_to_the_homes_beside_it(self):
        least = min(layout.UNIT_MIN_WIDTH_M.values())
        for fl in self.lay["floors"]:
            homes = [z for z in fl["zones"] if z.get("unit")]
            for s in (z for z in fl["zones"] if z["block"] == "spare"):
                beside = [h for h in homes if abs(h["y"] - s["y"]) < 0.05 and abs(h["d"] - s["d"]) < 0.05
                          and (abs(h["x"] + h["w"] - s["x"]) < 0.05 or abs(s["x"] + s["w"] - h["x"]) < 0.05)]
                # what stays spare is long enough for a home, or more than the homes beside it may take
                if beside and s["w"] < least - 0.05:
                    self.assertGreater(s["w"], layout.SLACK_SHARE_MAX * min(h["w"] for h in beside) - 0.05,
                                       f"{fl['name']}: a {s['w']} m sliver left spare beside a home")
        self.assertTrue(any("larger than" in w for w in self.lay["warnings"]))
        self.assertNotIn("_run", json.dumps(self.lay["floors"]))

    def test_a_narrow_deep_plate_has_its_homes_at_the_street_and_the_lane(self):
        lay, p = self.narrow, self.narrow["plate"]
        self.assertEqual(p["arrangement"], "ends")
        self.assertNotEqual(lay["egress"]["status"], "fail", lay["egress"]["summary"])
        y0, y1 = p["y"], p["y"] + p["depth_m"]
        for fl in lay["floors"]:
            for z in (z for z in fl["zones"] if z.get("unit")):
                self.assertTrue(abs(z["y"] - y0) < 0.06 or abs(z["y"] + z["d"] - y1) < 0.06, "a home off the street and the lane")
            lifts = [z for z in fl["zones"] if z["block"] == "core" and z.get("stairs") == "none"]
            self.assertEqual(len(lifts), 1)
            self.assertEqual(sum(1 for z in fl["zones"] if z["block"] == "core"), 3)
        self.assertEqual(lay["egress"]["floors"][1]["exits"], 2)             # the elevator core is not an exit
        self.assertGreaterEqual(lay["egress"]["floors"][1]["separation_m"], 9.0)
        drawn = sum(z["area_m2"] for fl in lay["floors"] for z in fl["zones"])
        self.assertAlmostEqual(drawn, lay["totals"]["plates_m2"], delta=0.005 * lay["totals"]["plates_m2"])
        self.assertIn("street end", layout.svg_plans(lay))

    def test_it_places_more_homes_than_the_corridor_from_street_to_lane(self):
        cross = layout._solve(SITE, self.o_n, self.L_n, self.m_n, layout.blocks(self.o_n, self.L_n), None, across=True)
        self.assertGreater(self.narrow["units_placed"], cross["units_placed"])

    def test_the_block_editor_keeps_the_plan_and_a_tower_never_takes_it(self):
        again = layout.place_zones(SITE, self.o_n, self.L_n, self.m_n, layout.zones_of(self.narrow))
        self.assertEqual(again["plate"]["arrangement"], "ends")
        self.assertEqual(again["egress"]["floors"][1]["exits"], 2)
        self.assertEqual(again["units_placed"], self.narrow["units_placed"])
        tall = {**self.m_n, "masses": [{**x, "storeys": 12} if x["name"] == "proposed" else x for x in self.m_n["masses"]]}
        self.assertIsNone(layout._ends_geometry(self.o_n, tall))


class AWallOnTheLotLineHasNoWindows(unittest.TestCase):
    """1 Dec 2026: the daylight check read a side lot line as a window wall, so homes in strips against the party
    walls of a lot with no side yards were never flagged."""

    PLATE = {"x": 0.0, "y": 0.0, "width_m": 12.0, "depth_m": 30.0}
    SIDE_HOME = {"block": "one_bed", "unit": "one_bed", "x": 0.0, "y": 10.0, "w": 5.0, "d": 10.0, "area_m2": 50.0}
    END_HOME = {"block": "one_bed", "unit": "one_bed", "x": 0.0, "y": 0.0, "w": 6.0, "d": 9.0, "area_m2": 54.0}

    def test_a_home_against_a_blank_side_alone_has_no_window_wall(self):
        floors = [{"level": 1, "name": "Level 2", "zones": [dict(self.SIDE_HOME), dict(self.END_HOME)]}]
        self.assertEqual(layout.daylight(floors, self.PLATE)["no_window_wall"], 0)                 # as before, nothing said
        d = layout.daylight(floors, {**self.PLATE, "blank_sides": ["left", "right"]})
        self.assertEqual((d["no_window_wall"], d["status"]), (1, "conditional"))                   # the end home keeps the street
        self.assertIn("no side yard", d["note"])
        self.assertEqual(layout._wide_deep(self.END_HOME, 0.0, 0.0, 12.0, 30.0, blank=["left"]), (6.0, 9.0))

    def test_the_sides_are_blank_only_where_the_wall_stands_on_a_neighbours_line(self):
        lot = [[0.0, 0.0], [12.0, 0.0], [12.0, 30.0], [0.0, 30.0]]
        mass = lambda x0, x1: {"lot": {"polygon": lot, "sides": {"rear": "lane"}},
                               "masses": [{"name": "proposed", "footprint": [[x0, 2.0], [x1, 2.0], [x1, 28.0], [x0, 28.0]]}]}
        self.assertEqual(layout.blank_sides({}, mass(0.0, 12.0)), ["left", "right"])               # on both side lot lines; the lane is not blank
        self.assertEqual(layout.blank_sides({}, mass(1.5, 12.0)), ["right"])                       # a side yard on the left
        corner = mass(0.0, 12.0)
        corner["lot"]["sides"]["right"] = "street"
        self.assertEqual(layout.blank_sides({}, corner), ["left"])                                 # a corner's flanking street
        turned = mass(0.0, 12.0)
        turned["masses"][0]["angle_deg"] = 12.0
        self.assertEqual(layout.blank_sides({}, turned), [])

    def test_the_committed_sample_has_side_yards_and_reads_as_it_did(self):
        L = engine.evaluate(SITE, OPTION, ON, RULES)
        m = massing.build(SITE, OPTION, L)
        lay = layout.solve(SITE, OPTION, L, m)
        self.assertNotIn("blank_sides", lay["plate"])
        self.assertEqual(lay["daylight"]["no_window_wall"], 0)


class LimitsTheScheduleHeldButNothingTested(unittest.TestCase):
    """1 Dec 2026, from the technical architect's run: RM-4's maximum site frontage (s.3.1.2.2), a corner site's exterior
    side yard (RM-3, RM-3A, RM-4, RM-5) and the height the Director may vary to were in the rules and in no check."""

    LOT = {"id": "t", "address": "a test lot", "zoning_district": "RM-4", "site_area_m2": 1200.0, "frontage_m": 30.0, "depth_m": 40.0}
    OPT = {"id": "o", "name": "o", "tenure": "social_housing", "storeys": 4, "height_m": 13.0, "gfa_m2": 1700, "units": {"one_bed": 20},
           "setbacks_m": {"front": 6.1, "rear": 10.7, "side": 2.1}, "target_programs": []}

    def read(self, site=None, option=None):
        L = engine.evaluate({**self.LOT, **(site or {})}, {**self.OPT, **(option or {})}, date(2026, 12, 1), RULES)
        sb = next(r for r in L["results"] if r["rule_id"] == "cov.rm4.setbacks")
        rows = {r["figure"]: r for r in package.guidelines(L)["rows"]}
        return sb, rows

    def test_a_site_within_the_frontage_passes_and_the_table_says_the_limit(self):
        sb, rows = self.read()
        self.assertEqual(sb["status"], "pass")
        self.assertEqual((rows["Site frontage"]["limit"], rows["Site frontage"]["limit_kind"], rows["Site frontage"]["proposed"], rows["Site frontage"]["status"]),
                         (45.8, "maximum", 30.0, "pass"))
        self.assertNotIn("Exterior side yard (corner)", rows)

    def test_a_site_over_the_frontage_is_conditional_and_its_yards_still_pass(self):
        sb, rows = self.read({"frontage_m": 50.0, "site_area_m2": 2000.0})
        self.assertEqual(sb["status"], "conditional")
        self.assertIn("50.0 m wide, over the schedule's maximum site frontage of 45.8 m (s.3.1.2.2)", sb["finding"])
        self.assertIn("s.3.1.2.11(a)", sb["finding"])
        self.assertEqual(rows["Site frontage"]["status"], "conditional")
        self.assertEqual(rows["Front yard"]["status"], "pass")

    def test_a_corners_exterior_side_yard_is_a_fifth_of_the_width_between_three_and_six_metres(self):
        from ffm import checks
        p = next(r for r in RULES if r.id == "cov.rm4.setbacks").version_on(date(2026, 12, 1)).params
        ext = lambda w: checks.exterior_side_yard({**self.LOT, "frontage_m": w, "corner_lot": True}, self.OPT, p)["min_m"]
        self.assertEqual((ext(12.0), ext(20.0), ext(40.0)), (3.0, 4.0, 6.0))
        self.assertIsNone(checks.exterior_side_yard(self.LOT, self.OPT, p))                          # not a corner
        p3 = next(r for r in RULES if r.id == "cov.rm3.setbacks").version_on(date(2026, 12, 1)).params
        low = checks.exterior_side_yard({**self.LOT, "frontage_m": 20.0, "corner_lot": True}, {**self.OPT, "height_m": 12.0}, p3)["min_m"]
        tall = checks.exterior_side_yard({**self.LOT, "frontage_m": 20.0, "corner_lot": True}, {**self.OPT, "height_m": 14.0}, p3)["min_m"]
        self.assertEqual((low, tall), (4.0, 4.6))                                                    # 0.3 m for each 1.5 m or fraction over 12.2 m

    def test_a_corner_with_no_edges_named_reads_the_side_setback_and_says_so(self):
        sb, rows = self.read({"corner_lot": True})
        self.assertEqual(sb["status"], "conditional")
        self.assertIn("the side on the flanking street 2.1 m against a 6.0 m minimum (s.3.1.2.9", sb["finding"])
        self.assertIn("name the lot's edges", sb["finding"])
        self.assertEqual((rows["Exterior side yard (corner)"]["limit"], rows["Exterior side yard (corner)"]["status"]), (6.0, "conditional"))
        self.assertEqual(rows["Side yard"]["status"], "pass")                                        # the interior side keeps its 2.1 m

    def test_a_corner_whose_flanking_street_is_named_takes_the_front_setback_there(self):
        sb, rows = self.read({"corner_lot": True, "lot_edges": {"right": "street"}})
        self.assertEqual(sb["status"], "pass")
        self.assertEqual((rows["Exterior side yard (corner)"]["proposed"], rows["Exterior side yard (corner)"]["status"]), (6.1, "pass"))
        short, _ = self.read({"corner_lot": True, "lot_edges": {"right": "street"}}, {"setbacks_m": {"front": 4.0, "rear": 10.7, "side": 2.1}})
        self.assertIn("right side, on the flanking street, 4.0 m against a 6.0 m minimum", short["finding"])

    def test_the_table_shows_the_height_the_director_may_vary_to_and_for_whom(self):
        _, rows = self.read()
        self.assertEqual(rows["Building height"]["by_discretion"], [{"max_m": 19.9, "clause": "s.3.1.2.11", "for": "100% social housing", "open": True}])
        _, market = self.read(option={"tenure": "market_rental"})
        self.assertFalse(market["Building height"]["by_discretion"][0]["open"])
        self.assertIn("by the Director's discretion", (ROOT / "ffm" / "ui" / "memo" / "guidelines.js").read_text(encoding="utf-8"))


class TheSuggestionKeepsACornersExteriorSideYard(unittest.TestCase):
    """1 Dec 2026: on a corner RM lot the suggestion kept the interior side yard beside the flanking street and came
    back conditional on its own figure. `setbacks_m.exterior_side` is the yard that side takes."""

    LOT = {**LimitsTheScheduleHeldButNothingTested.LOT, "corner_lot": True}
    DAY = date(2026, 12, 1)

    def suggest(self, **site):
        from ffm import suggest
        return suggest.suggest({**self.LOT, **site}, [], self.DAY, "outright")

    def test_with_the_flanking_street_named_that_side_takes_the_schedules_figure(self):
        S = self.suggest(lot_edges={"right": "street"})
        sb = S["option"]["setbacks_m"]
        self.assertEqual((sb["exterior_side"], sb["side"], sb["front"]), (6.0, 2.1, 6.1))            # 20% of 30 m, at most 6.0 m
        f = S["fields"]["setbacks_m.exterior_side"]
        self.assertEqual(f["rule_id"], "cov.rm4.setbacks")
        self.assertIn("s.3.1.2.9", f["note"])
        L = engine.evaluate({**self.LOT, "lot_edges": {"right": "street"}}, S["option"], self.DAY, RULES)
        yards = next(r for r in L["results"] if r["rule_id"] == "cov.rm4.setbacks")
        self.assertEqual(yards["status"], "pass", yards["finding"])
        self.assertEqual(yards["values"]["setback_exterior_side_m"], 6.0)

    def test_the_yard_is_the_one_the_envelope_is_drawn_with(self):
        from ffm import boundary
        sb = {"front": 6.1, "rear": 10.7, "side": 2.1, "exterior_side": 4.0}
        self.assertEqual(boundary.yard_for("side", "street", sb), 4.0)
        self.assertEqual(boundary.yard_for("side", "street", {"front": 6.1, "side": 2.1}), 6.1)       # blank: the front's, as before
        self.assertEqual(boundary.yard_for("rear", "street", sb), 6.1)                                # a street behind is not a side
        self.assertEqual(boundary.yard_for("side", None, sb), 2.1)

    def test_with_no_edge_named_the_side_yard_stands_and_a_person_is_asked(self):
        S = self.suggest()
        self.assertNotIn("exterior_side", S["option"]["setbacks_m"])
        ask = next(u for u in S["unsure"] if u["key"] == "lot_edges")
        self.assertIn("exterior side yard of 6 m", ask["why"])
        self.assertIn("lot edges", ask["who"])

    def test_a_lot_on_one_street_is_as_it_was(self):
        from ffm import suggest
        S = suggest.suggest(LimitsTheScheduleHeldButNothingTested.LOT, [], self.DAY, "outright")
        self.assertNotIn("exterior_side", S["option"]["setbacks_m"])
        self.assertFalse(any(u["key"] == "lot_edges" for u in S["unsure"]))

    def test_the_page_has_a_field_for_it(self):
        src = (ROOT / "ffm" / "ui" / "fields.js").read_text(encoding="utf-8")
        self.assertIn('key: "setbacks_m.exterior_side"', src)


class ThePlannersKeptScenarios(unittest.TestCase):
    """1 Dec 2026: a rezoning tested on some lots is kept under a name, the kept ones stand side by side in the sheet,
    and the comparison is written out. The page keeps and prints the engine's figures; it works none out."""

    @classmethod
    def setUpClass(cls):
        cls.mod = (ROOT / "ffm" / "ui" / "planner-scenarios.js").read_text(encoding="utf-8")
        cls.page = (ROOT / "ffm" / "ui" / "planner.js").read_text(encoding="utf-8")

    def test_a_kept_scenario_is_the_engines_reading_as_printed(self):
        for piece in ("as_zoned: t.as_zoned, scenario: t.scenario, change: t.change", "as_of: R.as_of", "assumptions: R.assumptions"):
            self.assertIn(piece, self.mod)
        # nothing is added, taken away or divided to make a figure: the changes are the engine's own
        body = self.mod.split("export function keptHtml")[1]
        self.assertNotRegex(body, r"sc\.\w+\s*[-+/*]\s*z\.\w+")

    def test_they_stay_in_this_browser_and_the_oldest_goes_at_twelve(self):
        self.assertIn('const KEY = "ffm.planner.scenarios"', self.mod)
        self.assertIn("export const KEPT_MAX = 12", self.mod)
        self.assertIn("list.length >= KEPT_MAX ? list.shift() : null", self.mod)

    def test_the_sheet_keeps_compares_opens_and_writes_the_comparison(self):
        for piece in ('id="pl-keep-form"', "Keep this scenario", "keptHtml(list, V.openId)", "openScenario(b.dataset.open)", "downloadReport(list, todayISO())"):
            self.assertIn(piece, self.page)
        self.assertIn("Download the comparison", self.mod)
        # opening one asks the engine again, once the zoning and buildings there are in hand
        self.assertIn("if (V.reopen) { V.reopen = false; await readSelection();", self.page)

    def test_the_report_says_what_the_figures_are_not(self):
        for words in ("Capacity under the written rules, not a forecast", "tested, not in force", "not anything a schedule allows", "never counted as zero"):
            self.assertIn(words, self.mod)


class SchemeToThePlanner(unittest.TestCase):
    """An architect's scheme sent to the city planner (8 Dec 2026, Kai: "allow architects to send files for testing to
    the city planner"): the package places the lot and the masses on the map, and the planner's area reads the scheme
    against the zoning in force and a tested district, its yards set off its own front."""

    @classmethod
    def setUpClass(cls):
        run = ROOT / "outputs/998-e-19th-ave/as-approved"
        cls.ledger = json.loads((run / "ledger.json").read_text(encoding="utf-8"))
        cls.massing = json.loads((run / "massing.json").read_text(encoding="utf-8"))
        cls.pkg = package.build(cls.ledger, cls.massing, None, None, {"by": "A", "role": "architect", "to": "planner"})

    def test_a_turned_lot_lands_on_the_citys_parcel(self):
        run = ROOT / "outputs/375-glen-drive/as-proposed"
        led = json.loads((run / "ledger.json").read_text(encoding="utf-8"))
        m = json.loads((run / "massing.json").read_text(encoding="utf-8"))
        self.assertTrue(m["lot"].get("orientation"))       # the lot is turned to its chosen front
        site = led["inputs"]["site"]
        g = package.geo(site, m)
        from ffm.lookup import project
        c = site["osm"]["center"]
        P = project(c["lat"], c["lon"])
        parcel = [P(*p) for p in site["parcel"]["polygon_lonlat"][:-1]]
        for p in (P(*q) for q in g["lot_lonlat"]):
            self.assertLess(min(((p[0] - a) ** 2 + (p[1] - b) ** 2) ** 0.5 for a, b in parcel), 0.1)

    def test_the_package_carries_the_masses_on_the_map_and_leaves_the_outright_out(self):
        g = self.pkg["geo"]
        self.assertEqual([m["name"] for m in g["masses"]], ["proposed"])
        self.assertEqual(len(g["masses"][0]["footprint_lonlat"]), 4)
        self.assertEqual(g["frame"]["step_m"], 100)

    def _read(self, tested=None):
        from ffm import area
        g = self.pkg["geo"]
        cx = sum(p[0] for p in g["lot_lonlat"]) / 4
        cy = sum(p[1] for p in g["lot_lonlat"]) / 4
        sq = lambda d: [[cx - d, cy - d], [cx + d, cy - d], [cx + d, cy + d], [cx - d, cy + d], [cx - d, cy - d]]
        data = {"center": {"lat": cy, "lon": cx}, "streets": [], "buildings": [],
                "parcels": [{"site_id": "lot-a", "geom": {"geometry": {"type": "Polygon", "coordinates": [g["lot_lonlat"] + [g["lot_lonlat"][0]]]}}}],
                "zoning": [{"zoning_district": "RM-1", "geom": {"geometry": {"type": "Polygon", "coordinates": [sq(0.01)]}}}]}
        scheme = {"label": "R1", "lot_lonlat": g["lot_lonlat"], "frame": g["frame"], "tenure": "social_housing",
                  "site_area_m2": self.pkg["lot"]["area_m2"], "frontage_m": self.pkg["lot"]["frontage_m"], "depth_m": self.pkg["lot"]["depth_m"], "homes": 105,
                  "masses": [{k: m.get(k) for k in ("footprint_lonlat", "base_z", "height_m", "storeys", "gfa_m2")} for m in g["masses"]]}
        return area.read(data, date(2026, 12, 8), tested=tested, selected=["lot-a"], scheme=scheme)["scheme"]

    def test_read_against_the_zoning_in_force(self):
        S = self._read()
        self.assertEqual(S["lots"], ["lot-a"])
        self.assertEqual(S["district"], "RM-1")
        self.assertEqual((S["figures"]["storeys"], S["figures"]["height_m"], S["figures"]["fsr"]), (6, 22.3, 2.95))
        rows = {r["figure"]: r for r in S["readings"][0]["rows"]}
        self.assertEqual(rows["Height"]["status"], "fail")
        self.assertEqual(rows["FSR"]["status"], "fail")
        # inside the yards set off the lot's own front (E 19th Ave, its long side), which are placeholders here
        self.assertEqual(rows["Yards"]["status"], "uncertain")
        self.assertIn("inside the yards", rows["Yards"]["words"])
        self.assertEqual(S["readings"][0]["status"], "fail")
        self.assertEqual(len(S["readings"]), 1)

    def test_read_against_a_tested_district_for_its_own_tenure(self):
        S = self._read("RM-4")
        rd = S["readings"][1]
        self.assertEqual((rd["basis"], rd["district"]), ("tested", "RM-4"))
        rows = {r["figure"]: r for r in rd["rows"]}
        self.assertEqual(rows["FSR"]["status"], "pass")       # social housing's 3.0, the scheme's own tenure
        self.assertEqual(rows["Height"]["status"], "fail")
        self.assertIn("2.4 m into the front yard", rows["Yards"]["words"])
        self.assertEqual(S["tenure"], "social_housing")

    def test_a_yard_the_tool_made_up_makes_no_fail(self):
        # the planner's test (8 Dec 2026): 375 Glen Drive failed on placeholder yards. Moved 6 m toward its front, the
        # scheme stands into RM-1's placeholder front yard (uncertain) and RM-4's own (a fail)
        g = self.pkg["geo"]
        f = g["frame"]
        dx, dy = [(f["y"][i] - f["origin"][i]) * -6 / f["step_m"] for i in (0, 1)]
        moved = copy.deepcopy(self.pkg)
        for m in moved["geo"]["masses"]:
            m["footprint_lonlat"] = [[x + dx, y + dy] for x, y in m["footprint_lonlat"]]
        keep, self.pkg = self.pkg, moved
        try:
            S = self._read("RM-4")
        finally:
            self.pkg = keep
        rm1 = {r["figure"]: r for r in S["readings"][0]["rows"]}["Yards"]
        rm4 = {r["figure"]: r for r in S["readings"][1]["rows"]}["Yards"]
        self.assertEqual(rm1["status"], "uncertain")
        self.assertIn("into the front yard", rm1["words"])
        self.assertIn("placeholders", rm1["words"])
        self.assertEqual(rm4["status"], "fail")

    def test_what_stands_counts_whole_storeys_of_wall(self):
        from ffm import area
        self.assertEqual(area._storeys_in(10.86), 3)       # 609 Heatley Ave's flat roof: three storeys, not four
        self.assertEqual(area._storeys_in(8.32), 2)
        self.assertEqual(area._storeys_in(5.87), 2)        # a pitched house's average height
        self.assertEqual(area._storeys_in(None), 1)
        self.assertEqual(area._storeys_in(1.2), 1)

    def test_the_planner_reads_the_zoning_in_force_as_today_and_has_its_own_walkthrough(self):
        ui = ROOT / "ffm/ui"
        page = (ui / "planner.js").read_text(encoding="utf-8")
        for piece in ("const inForceTest = ", "is the zoning in force on", "} today, not a change", "t.existing.how"):
            self.assertIn(piece, page)
        tour = (ui / "tour.js").read_text(encoding="utf-8")
        self.assertIn("const PLANNER_TOUR = [", tour)
        self.assertIn('document.querySelector(".planner") ? PLANNER_TOUR', tour)

    def test_no_scheme_no_reading(self):
        from ffm import area
        self.assertIsNone(area._scheme_read({"masses": []}, None, None, [], [], None, "other", ON, RULES, {}, lambda x, y: 0.0))

    def test_the_server_and_the_pages(self):
        from ffm.ui import server
        self.assertIn("planner", server.ROLES)
        with self.assertRaises(server.ApiError):
            server.send_scheme("998-e-19th-ave", "as-approved", {"package": {"schema": "first-read.package/1", "site": {"id": "x"}, "option": {}}})
        ui = ROOT / "ffm/ui"
        hand = (ui / "handoff.js").read_text(encoding="utf-8")
        self.assertIn("export async function sendToPlanner()", hand)
        self.assertIn("/scheme`, { package: pkg", hand)
        self.assertIn('id="to-planner-btn"', (ui / "index.html").read_text(encoding="utf-8"))
        page = (ui / "planner.js").read_text(encoding="utf-8")
        for piece in ("scheme: schemeAsked()", 'document.addEventListener("ffm:open-scheme"', "chooseSchemeLots(data)", '"ax-scheme"', "pl-scheme-mass"):
            self.assertIn(piece, page)
