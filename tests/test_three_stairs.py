"""Three stairs a floor on a four- to six-storey slab (9 Dec 2026, Kai: "isn't three stairs enough? two on the ends and
one in the middle"; "doesn't three stairs work as well for 4-6 storeies"): an exit stair at each end of the corridor and
one beside the elevators, never an elevator between two stairs. On invented lots."""
import copy
import pathlib
import unittest
from datetime import date

from ffm import layout, massing
from ffm.engine import evaluate

ON = date(2026, 12, 9)
UI = pathlib.Path(__file__).resolve().parents[1] / "ffm" / "ui"


def slab(front=60.0, depth=30.0, storeys=5, ctype="wood_frame", stairs=None):
    lot = {"id": "slab", "address": "400 Sample Ave", "zoning_district": "RM-4", "municipality": "Vancouver",
           "site_area_m2": round(front * depth, 1), "frontage_m": front, "depth_m": depth, "front_street": "Sample Ave"}
    o = {"id": "slab-a", "site": "slab", "storeys": storeys, "height_m": round(3.3 * storeys, 1), "floor_to_floor_m": 3.3,
         "gfa_m2": round((front - 3.0) * (depth - 9.7) * storeys * 0.95), "construction_type": ctype,
         "tenure": "social_housing", "setbacks_m": {"front": 3.7, "rear": 6.0, "side": 1.5},
         "units": {"studio": 20, "one_bed": 25, "two_bed": 20, "three_bed_plus": 10}}
    if stairs:
        o["layout"] = {"stairs": stairs}
    led = evaluate(lot, o, ON)
    m = massing.build(lot, o, led)
    return lot, o, led, m, layout.solve(lot, o, led, m)


def cores(L, level=1):
    fl = next(f for f in L["floors"] if f["level"] == level)
    return fl, sorted((z for z in fl["zones"] if z["block"] == "core"), key=lambda z: z["x"])


class FiveStoreySlab(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.lot, cls.o, cls.led, cls.m, cls.L = slab()

    def test_a_stair_at_each_end_and_one_beside_the_elevators(self):
        fl, cs = cores(self.L)
        self.assertEqual([z.get("stairs") for z in cs], [None, "beside", None])
        mid = cs[1]
        self.assertEqual(mid["lift"], 2)
        self.assertEqual(mid["label"], "Stair and elevators")
        stair_w = layout.LAYOUT_ASSUMPTIONS["stair_width_m"][0]
        shaft = layout.LAYOUT_ASSUMPTIONS["lift_shaft_m"][0]
        self.assertAlmostEqual(mid["w"], stair_w + 2 * shaft, places=2)

    def test_every_floor_reads_three_exits_and_passes(self):
        eg = self.L["egress"]
        self.assertEqual(eg["status"], "pass", eg["summary"])
        for f in eg["floors"]:
            if f["level"] > 0:
                self.assertEqual(f["exits"], 3, f["notes"])

    def test_the_stair_stands_at_the_core_end_and_the_elevators_past_it(self):
        fl, cs = cores(self.L)
        mid = cs[1]
        boxes = sorted(layout._stair_boxes(mid, fl["zones"]), key=lambda b: b["x"])
        self.assertEqual([b["kind"] for b in boxes], ["switchback", "lift", "lift"])
        self.assertAlmostEqual(boxes[0]["x"], mid["x"], places=2)
        for b in boxes:          # inside the core
            self.assertGreaterEqual(b["x"], mid["x"] - 0.01)
            self.assertLessEqual(b["x"] + b["w"], mid["x"] + mid["w"] + 0.01)
        self.assertEqual(layout.lift_room(mid, fl["zones"]), 2)

    def test_the_end_stairs_keep_their_own_kind(self):
        fl, cs = cores(self.L)
        for z in (cs[0], cs[-1]):
            self.assertEqual([b["kind"] for b in layout._stair_boxes(z, fl["zones"])], ["switchback"])

    def test_the_plans_say_so(self):
        svg = layout.svg_plans(self.L)
        self.assertIn("the stair beside the elevators is one exit", svg)
        row = next(r for r in self.L["adjacencies"] if r["block"] == "core")
        self.assertEqual(row["status"], "pass")
        self.assertIn("a core of an exit stair and the elevators beside it", row["note"])
        self.assertIn("an exit stair at each end of the corridor", row["note"])

    def test_kept_through_the_block_editor(self):
        o = copy.deepcopy(self.o)
        o.setdefault("layout", {})["zones"] = layout.zones_of(self.L)
        E = layout.solve(self.lot, o, self.led, self.m)
        fl, cs = cores(E)
        self.assertEqual([z.get("stairs") for z in cs], [None, "beside", None])
        self.assertEqual(cs[1]["lift"], 2)
        self.assertEqual(cs[1]["label"], "Stair and elevators")
        self.assertEqual(E["egress"]["status"], "pass", E["egress"]["summary"])
        self.assertEqual(max(f["exits"] for f in E["egress"]["floors"]), 3)


class WhenThereIsNoThirdStair(unittest.TestCase):
    def test_two_stairs_asked_keep_the_elevators_on_their_own(self):
        _, _, _, _, L = slab(stairs="two")
        _, cs = cores(L)
        self.assertEqual([z.get("stairs") for z in cs], [None, "none", None])
        self.assertEqual(L["egress"]["status"], "pass")

    def test_three_storeys_have_no_elevator_and_no_middle_stair(self):
        _, _, _, _, L = slab(storeys=3)
        _, cs = cores(L)
        self.assertFalse(any(z.get("stairs") == "beside" for z in cs))

    def test_above_six_storeys_only_when_asked(self):
        _, _, _, _, L = slab(storeys=8, ctype="concrete")
        _, cs = cores(L)
        self.assertFalse(any(z.get("stairs") == "beside" for z in cs))
        _, _, _, _, L = slab(storeys=8, ctype="concrete", stairs="three")
        _, cs = cores(L)
        self.assertEqual([z.get("stairs") for z in cs], [None, "beside", None])
        self.assertEqual(L["egress"]["status"], "pass")

    def test_three_is_a_choice_and_not_a_scissor(self):
        self.assertEqual(layout.stairs_choice({"layout": {"stairs": "Three"}}), "three")
        self.assertFalse(layout.scissor_ok({"layout": {"stairs": "three"}, "construction_type": "concrete"}, 12))
        self.assertTrue(layout.three_stairs({}, 5))
        self.assertTrue(layout.three_stairs({}, 4))
        self.assertFalse(layout.three_stairs({}, 3))
        self.assertFalse(layout.three_stairs({}, 7))
        self.assertFalse(layout.three_stairs({"layout": {"stairs": "two"}}, 5))


class ALongSlab(unittest.TestCase):
    def test_the_middle_stair_serves_a_corridor_too_long_for_its_ends(self):
        # before, a corridor this long kept a full core of two stairs in its middle: four stairs a floor
        _, _, _, _, L = slab(front=110.0)
        _, cs = cores(L)
        self.assertEqual([z.get("stairs") for z in cs], [None, "beside", None])
        self.assertEqual(L["egress"]["status"], "pass", L["egress"]["summary"])


class ThePage(unittest.TestCase):
    def test_the_stairs_row_offers_three(self):
        js = (UI / "fields.js").read_text(encoding="utf-8")
        self.assertIn('["three", "Three stairs: one at each end and one beside the elevators"]', js)

    def test_the_block_editor_keeps_the_core(self):
        js = (UI / "editors" / "blocks.js").read_text(encoding="utf-8")
        self.assertIn('["scissor", "single", "none", "exterior", "beside"].includes(z.stairs)', js)


if __name__ == "__main__":
    unittest.main()
