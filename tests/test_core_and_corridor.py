"""Every home on a corridor, and a core drawn as what it holds (9 Dec 2026, Kai, of three plans on 532 Main St:
"every unit must be accesible with a corridor. if using scissors stairs, why are they drawn as being in the elevator.
check proper sizes and clearances and they should be accesible from a core. also there should never be a situation
where an elevator is surrounded by two stairs"). On an invented lot of the same size."""
import unittest
from datetime import date

from ffm import layout, massing
from ffm.engine import evaluate

ON = date(2026, 12, 9)
LOT = {"id": "three-lots", "address": "500 Test St", "zoning_district": "HA-1A", "municipality": "Vancouver",
       "site_area_m2": 1472.1, "frontage_m": 40.2, "depth_m": 36.6, "front_street": "Test St"}
SQUARE = {**LOT, "id": "square-lot", "site_area_m2": round(34.91 * 40.91, 1), "frontage_m": 34.91, "depth_m": 40.91}
BASE = {"id": "a", "site": "three-lots", "storeys": 5, "tenure": "secured_market_rental", "building_type": "tower", "gfa_m2": 6094,
        "setbacks_m": {"front": 0, "rear": 6.0, "side": 0}, "non_residential_m2": 731}
CONCRETE = {**BASE, "floor_to_floor_m": 2.9, "height_m": 14.5, "construction_type": "concrete",
            "units": {"studio": 5, "one_bed": 12, "two_bed": 21, "three_bed_plus": 9}}
WOOD = {**BASE, "floor_to_floor_m": 3.3, "height_m": 16.5, "units": {"studio": 6, "one_bed": 15, "two_bed": 27, "three_bed_plus": 12}}


def plan(lot, option):
    led = evaluate(lot, option, ON)
    m = massing.build(lot, option, led)
    return layout.solve(lot, option, led, m)


def off_corridor(fl):
    corrs = [z for z in fl["zones"] if z["block"] == "corridor"]
    return [z for z in fl["zones"] if z.get("unit") and not layout._has_door(z, corrs)]


def boxes(fl):
    return [(z, layout._stair_boxes(z, fl["zones"])) for z in fl["zones"] if z["block"] == "core"]


def apart(a, b):
    return a["x"] + a["w"] <= b["x"] + 0.01 or b["x"] + b["w"] <= a["x"] + 0.01 or a["y"] + a["d"] <= b["y"] + 0.01 or b["y"] + b["d"] <= a["y"] + 0.01


class APointTower(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.L = plan(LOT, CONCRETE)
        cls.S = plan(SQUARE, {**CONCRETE, "site": "square-lot", "units": {"studio": 4, "one_bed": 14, "two_bed": 12, "three_bed_plus": 14}})

    def test_every_home_has_a_door_on_a_corridor(self):
        for L in (self.L, self.S):
            self.assertEqual(L["plate"]["arrangement"], "point")
            self.assertNotIn("homes_off_corridor", L["plate"])
            for fl in L["floors"]:
                self.assertEqual(off_corridor(fl), [], fl["name"])

    def test_the_corridor_runs_on_to_the_corner_homes_no_further_than_a_dead_end_may(self):
        p = self.L["plate"]
        fl = self.L["floors"][2]
        core = next(z for z in fl["zones"] if z["block"] == "core")
        along = [z for z in fl["zones"] if z["block"] == "corridor" and z["w"] > z["d"]]
        self.assertEqual(len(along), 2)
        for c in along:
            self.assertLess(c["x"], core["x"] - 1.8 - 0.05)                       # past the ring, toward the plate's side
            self.assertGreater(c["x"] + c["w"], core["x"] + core["w"] + 1.8 + 0.05)
        for f in self.L["egress"]["floors"]:
            self.assertLessEqual(f["dead_end_m"], f["dead_end_limit_m"] + 1e-6, f["notes"])
            self.assertGreater(f["dead_end_m"], 0)
        self.assertEqual(self.L["egress"]["status"], "pass", self.L["egress"]["summary"])
        # what a stub leaves short of the plate's side is a storage room, never spare
        closets = [z for z in fl["zones"] if z.get("storage")]
        self.assertEqual(len(closets), 4)
        self.assertTrue(all(abs(z["x"] - p["x"]) < 0.02 or abs(z["x"] + z["w"] - p["x"] - p["width_m"]) < 0.02 for z in closets))

    def test_no_home_is_deeper_than_daylight_reaches(self):
        deep = layout.LAYOUT_ASSUMPTIONS["max_home_depth_m"][0]
        p = self.L["plate"]
        self.assertLessEqual(p["unit_depth_m"], deep + 0.01)
        self.assertLessEqual(p["side_depth_m"], deep + 0.01)

    def test_the_scissor_stair_and_the_elevator_stand_apart_in_the_core(self):
        for L in (self.L, self.S):
            for fl in L["floors"]:
                (core, bs), = boxes(fl)
                stairs = [b for b in bs if b["kind"] == "scissor"]
                lifts = [b for b in bs if b["kind"] == "lift"]
                self.assertEqual(len(stairs), 1, fl["name"])
                self.assertGreaterEqual(len(lifts), 1, fl["name"])
                for a in bs:
                    # inside the core, and no two of them on the same floor
                    self.assertTrue(a["x"] >= core["x"] - 0.01 and a["y"] >= core["y"] - 0.01 and a["x"] + a["w"] <= core["x"] + core["w"] + 0.01
                                    and a["y"] + a["d"] <= core["y"] + core["d"] + 0.01, a)
                    self.assertTrue(all(apart(a, b) for b in bs if b is not a), (a, bs))
                # the stair's shaft at least its declared size, its two doors on opposite faces of the core, on the ring
                long_, short_ = sorted((stairs[0]["w"], stairs[0]["d"]), reverse=True)
                self.assertGreaterEqual(long_ + 0.01, layout.STAIR_ASSUMPTIONS["scissor_stair_m"][0][0])
                self.assertAlmostEqual(short_, layout.STAIR_ASSUMPTIONS["scissor_stair_m"][0][1], places=2)
                self.assertIn(sorted(f for _, _, f in stairs[0]["doors"]), (["x0", "x1"], ["y0", "y1"]))
                for lf in lifts:       # each car opens onto the corridor: it stands on a face of the core
                    self.assertTrue(abs(lf["y"] - core["y"]) < 0.01 or abs(lf["x"] - core["x"]) < 0.01, lf)

    def test_a_scissor_stair_is_not_drawn_as_a_crossed_box(self):
        out = []
        layout._draw_stair(out, {"x": 0.0, "y": 0.0, "w": 7.4, "d": 2.8, "kind": "scissor", "doors": []}, lambda x, y: (x * 10, -y * 10), 10.0)
        lift = []
        layout._draw_stair(lift, {"x": 0.0, "y": 0.0, "w": 2.0, "d": 2.2, "kind": "lift", "doors": []}, lambda x, y: (x * 10, -y * 10), 10.0)
        cross = "M0.0 -28.0L74.0 0.0M0.0 0.0L74.0 -28.0"
        self.assertFalse(any(cross in s for s in out))
        self.assertTrue(any("M0.0 -22.0L20.0 0.0M0.0 0.0L20.0 -22.0" in s for s in lift))     # the elevator keeps its cross


class ACorridorPlan(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        # asked for two stairs (9 Dec 2026: five storeys otherwise take a third, beside the elevators; tests/test_three_stairs.py)
        cls.L = plan(LOT, dict(WOOD, layout={"stairs": "two"}))
        cls.three = plan(LOT, WOOD)

    def test_by_default_a_third_stair_stands_beside_the_elevators(self):
        for fl in self.three["floors"]:
            cores = sorted((z for z in fl["zones"] if z["block"] == "core"), key=lambda z: z["x"])
            self.assertEqual([z.get("stairs") for z in cores], [None, "beside", None], fl["name"])
            kinds = sorted((b for b in layout._stair_boxes(cores[1], fl["zones"])), key=lambda b: b["x"])
            self.assertEqual(kinds[0]["kind"], "switchback")                                   # the stair, then the elevators
            self.assertTrue(all(b["kind"] == "lift" for b in kinds[1:]) and len(kinds) > 1, kinds)
        self.assertEqual(self.three["egress"]["status"], "pass", self.three["egress"]["summary"])
        self.assertEqual(next(i for i in self.three["operability"]["items"] if i["key"] == "lifts")["status"], "pass")

    def test_the_stairs_stand_at_the_corridors_ends_and_the_elevators_in_their_own_core(self):
        self.assertIn(self.L["plate"]["arrangement"], ("double", "cross"))
        for fl in self.L["floors"]:
            cores = [z for z in fl["zones"] if z["block"] == "core"]
            self.assertEqual(sorted(str(z.get("stairs")) for z in cores), ["None", "None", "none"], fl["name"])
            kinds = [[b["kind"] for b in bs] for _, bs in boxes(fl)]
            self.assertEqual(sorted(k for ks in kinds for k in ks), ["lift", "switchback", "switchback"], fl["name"])
            self.assertTrue(all(len(set(ks)) == 1 for ks in kinds), kinds)             # no core holds a stair and an elevator
        for f in self.L["egress"]["floors"]:
            self.assertEqual((f["exits"], f["exits_required"]), (2, 2))
            self.assertEqual(f["dead_end_m"], 0.0)
        self.assertEqual(self.L["egress"]["status"], "pass", self.L["egress"]["summary"])
        for fl in self.L["floors"]:
            self.assertEqual(off_corridor(fl), [], fl["name"])

    def test_the_elevator_core_is_a_shaft_wide_for_each_elevator_and_opens_onto_the_corridor(self):
        fl = self.L["floors"][1]
        core = next(z for z in fl["zones"] if z.get("stairs") == "none")
        shaft = layout.LAYOUT_ASSUMPTIONS["lift_shaft_m"][0]
        n = layout.lift_room(core, fl["zones"])
        self.assertGreaterEqual(n, 1)
        self.assertAlmostEqual(min(core["w"], core["d"]), n * shaft, places=2)
        self.assertEqual(next(i for i in self.L["operability"]["items"] if i["key"] == "lifts")["status"], "pass")
        corr = next(z for z in fl["zones"] if z["block"] == "corridor")
        for b in layout._stair_boxes(core, fl["zones"]):
            self.assertLess(layout._gap(b, corr), 0.02, b)

    def test_a_core_drawn_by_hand_never_has_its_elevator_between_two_stairs(self):
        zones = [{"block": "corridor", "x": 0.0, "y": 8.0, "w": 30.0, "d": 1.8}, {"block": "core", "x": 11.5, "y": 9.8, "w": 7.0, "d": 8.0}]
        bs = sorted(layout._stair_boxes(zones[1], zones), key=lambda b: b["x"])
        self.assertEqual([b["kind"] for b in bs], ["switchback", "switchback", "lift"])
        self.assertTrue(all(apart(a, b) for a in bs for b in bs if a is not b))

SMALL_LOT = {**LOT, "id": "small-lot", "site_area_m2": 915.0, "frontage_m": 36.5, "depth_m": 25.1}
SMALL_TOWER = {"id": "t", "site": "small-lot", "storeys": 15, "height_m": 49.5, "floor_to_floor_m": 3.3, "tenure": "secured_market_rental",
               "building_type": "tower", "setbacks_m": {"front": 0, "rear": 1.8, "side": 0}, "non_residential_m2": 497, "non_residential_gfa_m2": 497,
               "gfa_m2": 4969.5, "units": {"studio": 12, "one_bed": 23, "two_bed": 18, "three_bed_plus": 5}}
SLIVER = {**SMALL_TOWER, "id": "s", "building_type": "apartment", "construction_type": "mass_timber", "gfa_m2": 2195, "non_residential_m2": 100,
          "non_residential_gfa_m2": 100, "massing": {"width_m": 7.59, "depth_m": 19.27}, "units": {"studio": 5, "one_bed": 9, "two_bed": 7, "three_bed_plus": 2}}


class ASmallTowerPlate(unittest.TestCase):
    """9 Dec 2026, Kai, of an 18.2 m square tower plate drawn with an 11.2 m core on the lane side and homes on the
    street side only: a scissor stair at the centre, the elevators beside it, the corridor round them, homes all round."""

    @classmethod
    def setUpClass(cls):
        cls.L = plan(SMALL_LOT, SMALL_TOWER)

    def test_it_is_a_point_tower_round_a_compact_core(self):
        p = self.L["plate"]
        self.assertEqual((p["width_m"], p["depth_m"], p["arrangement"]), (18.2, 18.2, "point"))
        self.assertEqual(sorted(p["core_m"]), [5.4, 6.8])
        self.assertEqual(self.L["egress"]["status"], "pass")

    def test_homes_stand_on_all_four_sides_with_a_door_each_and_no_floor_left_spare(self):
        fl = self.L["floors"][10]
        homes = [z for z in fl["zones"] if z.get("unit")]
        self.assertEqual(len(homes), 4)
        self.assertEqual(off_corridor(fl), [])
        self.assertFalse([z for z in fl["zones"] if z["block"] == "spare"])
        self.assertEqual(self.L["proportions"].get("narrow_units", 0), 0)

    def test_the_stair_is_at_the_core_with_the_elevators_beside_it(self):
        core, bx = boxes(self.L["floors"][10])[0]
        stair = [b for b in bx if b["kind"] == "scissor"]
        lifts = [b for b in bx if b["kind"] == "lift"]
        self.assertEqual(len(stair), 1)
        self.assertGreaterEqual(len(lifts), 2)
        self.assertAlmostEqual(stair[0]["w"], core["w"], places=2)          # along the core, a door at each end
        self.assertEqual(sorted(f for _, _, f in stair[0]["doors"]), ["x0", "x1"])
        for b in lifts:
            self.assertTrue(apart(b, stair[0]))


class AFloorTooSmallForItsBuilding(unittest.TestCase):
    """The same day: fifteen storeys on a 7.6 x 19.3 m plate, its two stairs side by side read as "2 exits, 1 required"."""

    @classmethod
    def setUpClass(cls):
        cls.L = plan(SMALL_LOT, SLIVER)

    def test_a_tall_building_needs_two_exits_however_small_its_floor(self):
        eg = self.L["egress"]
        self.assertTrue(all(f["exits_required"] == 2 for f in eg["floors"] if f["exits"]))
        self.assertEqual(eg["status"], "fail")

    def test_the_plan_says_first_that_the_floor_is_too_small(self):
        self.assertIn("too_small", self.L["plate"])
        self.assertTrue(self.L["warnings"][0].startswith("The floor is too small for a building of 15 storeys"))
        self.assertNotIn("too_small", plan(SMALL_LOT, SMALL_TOWER)["plate"])


if __name__ == "__main__":
    unittest.main()
