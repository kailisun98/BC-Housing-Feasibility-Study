"""Stairs for a narrow tower plate, and no spare floor (9 Dec 2026, Kai, of a six-storey mass timber plan on a 14.6 m
plate: "add the allowance for scissor stairs and single exit stairs into the code ... there should be no spare space.
fill in spare space with extra units ... the units are not even on a corridor ... a corridor accesing all units, a
scissor stair in the core with the elevator in the middle"). On an invented lot of the same size."""
import unittest
from datetime import date

from ffm import layout, massing, proforma
from ffm.engine import evaluate

LOT = {"id": "narrow-deep", "address": "300 Test St", "zoning_district": "HA-1A", "municipality": "Vancouver",
       "site_area_m2": 636.1, "frontage_m": 17.4, "depth_m": 36.6, "front_street": "Test St"}
BASE = {"id": "narrow-deep-a", "site": "narrow-deep", "storeys": 6, "height_m": 19.8, "floor_to_floor_m": 3.3, "gfa_m2": 2323,
        "construction_type": "mass_timber", "tenure": "secured_market_rental", "building_type": "tower",
        "setbacks_m": {"front": 3.7, "rear": 6.0, "side": 1.4},
        "units": {"studio": 8, "one_bed": 6, "two_bed": 7, "three_bed_plus": 2}}
ON = date(2026, 12, 9)


def plan(**over):
    o = {**BASE, **over}
    led = evaluate(LOT, o, ON)
    m = massing.build(LOT, o, led)
    return o, led, m, layout.solve(LOT, o, led, m)


def on_corridor(z, corrs):
    """Whether a home shares a door's width of wall with a corridor."""
    for c in corrs:
        if abs(z["y"] + z["d"] - c["y"]) < 0.06 or abs(c["y"] + c["d"] - z["y"]) < 0.06:
            if min(z["x"] + z["w"], c["x"] + c["w"]) - max(z["x"], c["x"]) >= 1.2:
                return True
        if abs(z["x"] + z["w"] - c["x"]) < 0.06 or abs(c["x"] + c["w"] - z["x"]) < 0.06:
            if min(z["y"] + z["d"], c["y"] + c["d"]) - max(z["y"], c["y"]) >= 1.2:
                return True
    return False


class ScissorStairBetweenTwoCorridors(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.o, cls.led, cls.m, cls.L = plan()

    def test_every_home_is_on_a_corridor(self):
        p = self.L["plate"]
        self.assertEqual((p["arrangement"], p["stairs"]), ("ends", "scissor"))
        for fl in self.L["floors"]:
            corrs = [z for z in fl["zones"] if z["block"] == "corridor"]
            for z in (z for z in fl["zones"] if z.get("unit")):
                self.assertTrue(on_corridor(z, corrs), f"{fl['name']}: a {z['block']} at x {z['x']} y {z['y']} has no door on a corridor")

    def test_the_scissor_stair_and_the_elevator_stand_between_the_corridors_with_a_link(self):
        fl = self.L["floors"][2]
        cores = [z for z in fl["zones"] if z["block"] == "core"]
        sc = next(z for z in cores if z.get("stairs") == "scissor")
        lift = next(z for z in cores if z.get("stairs") == "none")
        link = next(z for z in fl["zones"] if z.get("link"))
        self.assertAlmostEqual(sc["x"], self.L["plate"]["x"], places=2)          # against the side
        self.assertAlmostEqual(lift["x"], sc["x"] + sc["w"], places=2)            # the elevator beside it
        self.assertAlmostEqual(link["x"], lift["x"] + lift["w"], places=2)        # the link along the core's end
        self.assertEqual(len(cores), 2)

    def test_the_scissor_reads_as_two_exits_apart_by_the_link(self):
        eg = self.L["egress"]
        self.assertEqual(eg["status"], "pass", eg["summary"])
        self.assertTrue(eg["scissor_stair"])
        for f in eg["floors"]:
            self.assertEqual(f["exits"], 2, f["notes"])
            self.assertGreaterEqual(f["separation_m"], 9.0)
            self.assertLessEqual(f["dead_end_m"], 6.0)
        self.assertIn("by the link", eg["summary"])

    def test_its_doors_open_on_opposite_corridors(self):
        fl = self.L["floors"][1]
        sc = next(z for z in fl["zones"] if z.get("stairs") == "scissor")
        boxes = layout._stair_boxes(sc, fl["zones"])
        self.assertEqual([b["kind"] for b in boxes], ["scissor"])
        self.assertEqual(sorted(f for _, _, f in boxes[0]["doors"]), ["y0", "y1"])

    def test_without_the_link_a_scissor_is_one_stair(self):
        fl = self.L["floors"][1]
        zones = [z for z in fl["zones"] if not z.get("link")]
        sc = next(z for z in zones if z.get("stairs") == "scissor")
        self.assertIsNone(layout._scissor_between(sc, [z for z in zones if z["block"] == "corridor"]))

    def test_no_spare_floor_and_every_home_the_option_enters_is_placed(self):
        self.assertEqual(self.L["units_placed"], self.L["units_total"])
        self.assertFalse([s for s in self.L["shortfall"] if s["block"] in layout.UNIT_KEYS])
        for fl in self.L["floors"]:
            self.assertFalse([z for z in fl["zones"] if z["block"] == "spare"], fl["name"])
            self.assertEqual(fl["spare_m2"], 0)

    def test_extra_homes_are_drawn_but_not_counted(self):
        extra = [z for fl in self.L["floors"] for z in fl["zones"] if z.get("extra")]
        self.assertTrue(extra)
        self.assertEqual(self.L["units_extra"], len(extra))
        self.assertTrue(all(z.get("unit") for z in extra))
        self.assertEqual(sum(proforma.placed_units(self.L).values()), self.L["units_placed"])
        self.assertTrue(any("more home" in w and "marked extra" in w for w in self.L["warnings"]))

    def test_the_room_between_the_stairs_is_storage_above_the_ground(self):
        for fl in self.L["floors"][1:]:
            rooms = [z for z in fl["zones"] if z["block"] == "services"]
            self.assertTrue(rooms and all(z.get("storage") and z["label"] == "Storage lockers" for z in rooms), fl["name"])
        serv = next(a for a in self.L["adjacencies"] if a["block"] == "services")
        self.assertEqual(serv["status"], "pass", serv["note"])

    def test_the_block_editor_keeps_it(self):
        again = layout.place_zones(LOT, self.o, self.led, self.m, layout.zones_of(self.L))
        self.assertEqual((again["plate"]["arrangement"], again["plate"]["stairs"]), ("ends", "scissor"))
        self.assertEqual(again["egress"]["status"], "pass", again["egress"]["summary"])
        self.assertEqual(again["units_placed"], self.L["units_placed"])
        self.assertEqual(again.get("units_extra"), self.L["units_extra"])
        self.assertFalse(again["geometry"])

    def test_the_drawings_say_so(self):
        md = "\n".join(layout.markdown(self.L))
        self.assertIn("a scissor stair and the elevator, a link joining the corridors", md)
        self.assertIn("and 1 more drawn where the floor was spare", md)
        core = next(a for a in self.L["adjacencies"] if a["block"] == "core")
        self.assertIn("scissor stair", core["note"])
        self.assertIn("and 1 more drawn where", layout.svg_stacking(self.L))       # the line wraps after "where"


class WhichStairsTheBuildingMayTake(unittest.TestCase):
    def test_a_scissor_stair_at_six_storeys_only_in_concrete_or_mass_timber(self):
        self.assertTrue(layout.scissor_ok({"construction_type": "mass_timber"}, 6))
        self.assertTrue(layout.scissor_ok({"construction_type": "concrete"}, 5))
        self.assertFalse(layout.scissor_ok({"construction_type": "wood_frame"}, 6))
        self.assertFalse(layout.scissor_ok({}, 6))                      # not said: read as wood frame
        self.assertTrue(layout.scissor_ok({}, 7))                       # above six storeys, as before
        self.assertFalse(layout.scissor_ok({"layout": {"stairs": "two"}}, 12))
        self.assertEqual(layout.stairs_choice({"layout": {"stairs": "Scissor"}}), "scissor")
        self.assertEqual(layout.stairs_choice({"layout": {"stairs": "a lift"}}), "auto")

    def test_wood_frame_takes_two_stairs_and_still_reaches_every_home(self):
        _, _, _, L = plan(construction_type="wood_frame")
        self.assertEqual((L["plate"]["arrangement"], L["plate"]["stairs"]), ("ends", "two"))
        self.assertFalse(any(z.get("stairs") == "scissor" for fl in L["floors"] for z in fl["zones"]))
        self.assertEqual(L["egress"]["status"], "pass", L["egress"]["summary"])
        for fl in L["floors"]:
            corrs = [z for z in fl["zones"] if z["block"] == "corridor"]
            self.assertTrue(all(on_corridor(z, corrs) for z in fl["zones"] if z.get("unit")), fl["name"])
            for b in (b for z in fl["zones"] if z["block"] == "core" and z.get("stairs") != "none" for b in layout._stair_boxes(z, fl["zones"])):
                self.assertEqual(sorted(f for _, _, f in b["doors"]), ["y0", "y1"])     # a door on each corridor

    def test_one_exit_stair_where_asked_reads_conditional_and_holds_four_homes_a_floor(self):
        _, _, _, L = plan(layout={"stairs": "single"})
        p, eg = L["plate"], L["egress"]
        self.assertEqual((p["arrangement"], p["stairs"], p.get("single_exit")), ("ends", "single", True))
        self.assertEqual(eg["status"], "conditional", eg["summary"])
        self.assertTrue(eg.get("single_exit"))
        self.assertIn("single-exit allowance", eg["summary"])
        cap = layout.STAIR_ASSUMPTIONS["single_exit_max_homes_per_floor"][0]
        for fl, f in zip(L["floors"], eg["floors"]):
            self.assertLessEqual(sum(1 for z in fl["zones"] if z.get("unit")), cap, fl["name"])
            self.assertEqual((f["exits"], f["exits_required"]), (1, 1))
            self.assertLessEqual(f["dead_end_m"], 6.0)
        # a full floor's spare is the allowance's, and the notes say so
        if any(fl["spare_m2"] > 0.5 for fl in L["floors"]):
            self.assertTrue(any("single-exit allowance" in w and "left spare with the floor full" in w for w in L["warnings"]))

    def test_a_seventh_storey_is_past_the_single_exit_allowance(self):
        self.assertTrue(layout.single_exit_ok(6))
        self.assertFalse(layout.single_exit_ok(7))

    def test_spare_in_pieces_between_homes_is_gathered_into_a_home(self):
        # a window strip along the front, a corridor behind it: one-bedrooms with 4 m of spare between them, each piece
        # too short for a studio and the two together long enough
        ob, st, depth = 58.2, 39.2, 9.0
        home = lambda x, w: {"block": "one_bed", "label": "One-bedroom", "x": x, "y": 0.0, "w": w, "d": depth, "area_m2": round(w * depth, 1), "unit": "one_bed", "side": "front"}
        spare = lambda x, w: {"block": "spare", "label": "Spare", "x": x, "y": 0.0, "w": w, "d": depth, "area_m2": round(w * depth, 1), "side": "front"}
        fl = {"zones": [home(0.0, 6.7), spare(6.7, 4.0), home(10.7, 6.7), spare(17.4, 4.0), home(21.4, 6.6),
                        {"block": "corridor", "label": "Corridor", "x": 0.0, "y": 9.0, "w": 28.0, "d": 1.8, "area_m2": 50.4}]}
        got = layout._fill_spare(fl, 0.0, 0.0, 28.0, 20.0, {"rear", "left", "right"}, ["studio", "one_bed"],
                                 lambda k, d: {"studio": st, "one_bed": ob}[k] / d, lambda d: st / d, {})
        self.assertEqual(got, {"one_bed": 1})            # 8 m gathered: the largest home that fits
        self.assertFalse([z for z in fl["zones"] if z["block"] == "spare"])
        homes = sorted((z for z in fl["zones"] if z.get("unit")), key=lambda z: z["x"])
        self.assertEqual(len(homes), 4)
        self.assertAlmostEqual(sum(z["w"] for z in homes), 28.0, delta=0.05)        # the strip, end to end
        for a, b in zip(homes, homes[1:]):
            self.assertAlmostEqual(a["x"] + a["w"], b["x"], delta=0.05)

    def test_the_architect_can_keep_the_spare(self):
        _, _, _, L = plan(layout={"fill_spare": False})
        self.assertFalse(L.get("units_extra"))
        self.assertTrue(any(z["block"] == "spare" for fl in L["floors"] for z in fl["zones"]))


if __name__ == "__main__":
    unittest.main()
