"""No spare floor, and a stepped top whose stairs run through (9 Dec 2026, Kai, of a corner lot of 40.3 x 37.2 m tested as
R3-1, four storeys of secured market rental with the top stepped back: "there is still something weird happening with the
plans in this example"; and of the block editor: "fill in the empty spaces. remove the dimensions and show the areas below
the tag"). Level 2 kept a 5.4 m gap beside a two-bedroom, 0.3 m short of a studio at 2.5 to 1; the top floor's three
cores stood on no stair below, with a roof cut-out beside them. The lot is invented."""
import re
import unittest
from datetime import date
from pathlib import Path

from ffm import layout, massing, suggest
from ffm.engine import evaluate

ROOT = Path(__file__).resolve().parent.parent
ON = date(2026, 12, 9)
LOT = {"id": "wide-corner-lot", "address": "200 Test St", "zoning_district": "R3-1", "municipality": "Vancouver", "site_area_m2": 1496.4,
       "frontage_m": 40.3, "depth_m": 37.2, "front_street": "Test St", "corner_lot": True,
       "osm": {"frame": {"x_axis_bearing_deg": 0.0, "front_street": "Test St", "snapped_m": {"cross_street": {"side": "right", "name": "Cross St"}}}}}
YARDS = {"front": 3.7, "side": 1.8, "rear": 3.1}
FAMILIES = {"studio": 0.10, "one_bed": 0.25, "two_bed": 0.45, "three_bed_plus": 0.20}


def option(construction: str, units: dict | None = None) -> dict:
    d = suggest.read_design(LOT, ON, {"tenure": "secured_market_rental", "storeys": 4, "setbacks_m": YARDS, "floor_to_floor_m": 3.3})["design"]
    fixed = {"storeys": 4, "height_m": d["height_m"], "gfa_m2": d["gfa_m2"], "construction_type": construction,
             "setbacks_m": d["option"]["setbacks_m"], "top_steps_back": True}
    o = dict(suggest.suggest(LOT, [], ON, "outright", fixed=fixed, mix_shares=dict(FAMILIES))["option"])
    o.update(construction_type=construction, top_steps_back=True)
    if units:
        o["units"] = units
    return o


def solve(o: dict) -> dict:
    led = evaluate(LOT, o, ON)
    return layout.solve(LOT, o, led, massing.build(LOT, o, led))


def cores(fl: dict) -> list[dict]:
    return [z for z in fl["zones"] if z["block"] == "core"]


class AWoodFrameStepBack(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.o = option("wood_frame")
        cls.L = solve(cls.o)

    def test_every_home_entered_is_placed_and_no_floor_is_spare(self):
        L = self.L
        self.assertIsNotNone(L["plate"].get("upper"), "the top steps back")
        self.assertEqual(L["units_placed"], sum(self.o["units"].values()))
        self.assertFalse([s for s in L["shortfall"] if s.get("units")])
        for fl in L["floors"]:
            self.assertEqual(fl["spare_m2"], 0, fl["name"])
            self.assertFalse([z for z in fl["zones"] if z["block"] == "spare"], fl["name"])

    def test_the_stairs_and_the_elevator_run_up_into_the_top(self):
        L = self.L
        self.assertEqual(L["plate"]["upper"]["cores"], "through")
        low = [(c["x"], c["y"], c["w"], c["d"]) for c in cores(L["floors"][0])]
        for c in cores(L["floors"][-1]):
            self.assertIn((c["x"], c["y"], c["w"], c["d"]), low, "each of the top's cores stands on one below")
        # the end stairs and a stair beside the elevators between them: three stairs, none an elevator's core alone
        self.assertEqual(len(low), 3)
        self.assertFalse([c for c in cores(L["floors"][0]) if c.get("stairs") == "none"])
        self.assertIn("elevator", min(cores(L["floors"][-1]), key=lambda c: c["x"])["label"], "the elevators' core runs up into the top with its stair")
        self.assertEqual(L["egress"]["status"], "pass")
        self.assertEqual({f["status"] for f in L["egress"]["floors"]}, {"pass"})

    def test_a_gap_too_short_for_a_home_at_two_and_a_half_to_one_is_a_home_said_extra(self):
        slender = [z for fl in self.L["floors"] for z in fl["zones"] if z.get("unit") and z.get("extra")
                   and max(z["w"], z["d"]) / min(z["w"], z["d"]) > layout.UNIT_DEPTH_RATIO_MAX + 1e-6]
        self.assertTrue(slender, "the 5.4 m gaps on a 14.3 m strip are studios")
        for z in slender:
            self.assertGreaterEqual(min(z["w"], z["d"]) + 1e-6, layout.UNIT_MIN_WIDTH_M["studio"])
        self.assertTrue(any(w.startswith(layout.EXTRA_SAID) for w in self.L["warnings"]))
        self.assertEqual(sum(1 for w in self.L["warnings"] if w.startswith(layout.EXTRA_SAID)), 1, "said once for the building")

    def test_a_piece_too_short_for_any_home_is_storage_lockers(self):
        top = self.L["floors"][-1]
        lockers = [z for z in top["zones"] if z.get("storage")]
        self.assertTrue(lockers)
        for z in lockers:
            self.assertEqual(z["block"], "services")
            self.assertLess(min(z["w"], z["d"]), layout.UNIT_MIN_WIDTH_M["studio"])


class MoreHomesThanTheTopIsNeededFor(unittest.TestCase):
    def test_a_top_the_lower_floors_leave_no_home_for_is_homes_not_spare(self):
        o = option("mass_timber", {"studio": 3, "one_bed": 6, "two_bed": 11, "three_bed_plus": 5})
        L = solve(o)
        self.assertEqual(L["units_placed"], 25)
        for fl in L["floors"]:
            self.assertEqual(fl["spare_m2"], 0, fl["name"])
        self.assertTrue([z for z in L["floors"][-1]["zones"] if z.get("unit")], "the top floor holds homes")
        self.assertEqual(L["egress"]["status"], "pass")


class AnExtraHomeWhereTheOptionsAreShort(unittest.TestCase):
    def test_it_is_one_of_the_options_homes(self):
        zs = [{"block": "studio", "unit": "studio", "extra": True, "x": 0, "y": 0, "w": 5.4, "d": 14.3, "area_m2": 77.2},
              {"block": "studio", "unit": "studio", "extra": True, "x": 5.4, "y": 0, "w": 5.4, "d": 14.3, "area_m2": 77.2}]
        floors = [{"zones": zs}]
        short = [{"block": "studio", "label": "Studio", "units": 1, "area_m2": 44.0}, {"block": "amenity", "label": "Amenity", "area_m2": 40.0}]
        warns = ["before", layout._extra_words({"studio": 2}), "after"]
        self.assertEqual(layout._extra_to_owed(floors, short, warns), 1)
        self.assertEqual(sum(1 for z in zs if z.get("extra")), 1)
        self.assertEqual([s["block"] for s in short], ["amenity"])
        self.assertEqual(warns[1], layout._extra_words({"studio": 1}))
        self.assertEqual((warns[0], warns[2]), ("before", "after"))


class TheBlockEditorAndTheSheet(unittest.TestCase):
    blocks = (ROOT / "ffm" / "ui" / "editors" / "blocks.js").read_text(encoding="utf-8")
    architect = (ROOT / "ffm" / "ui" / "architect.js").read_text(encoding="utf-8")

    def test_a_block_shows_its_area_under_its_name_not_its_dimensions(self):
        body = self.blocks[self.blocks.index("function zoneInner("):]
        body = body[:body.index("\n}\n")]
        self.assertNotIn("× ${h(z.d)}", body)
        self.assertRegex(body, r"<tspan[^>]*>\$\{h\(zoneShort\(z\)\)\}</tspan><tspan[^>]*>\$\{h\(fmtNum\(Math\.round\(z\.w \* z\.d\)\)\)\} m²")

    def test_lockers_are_not_the_buildings_services_and_extras_are_counted_apart(self):
        body = self.blocks[self.blocks.index("function programTracker("):]
        body = body[:body.index("\n}\n")]
        self.assertIn("z.storage", body)
        self.assertIn("z.extra", body)

    def test_a_control_keeps_focus_by_its_data_attributes(self):
        body = self.architect[self.architect.index("function keyOf("):]
        body = body[:body.index("\n}\n")]
        self.assertIn("Object.keys(d)", body)
        self.assertIsNone(re.search(r"\[data-mixed\][^\n]*setTimeout", self.architect), "no timer to put focus back")


if __name__ == "__main__":
    unittest.main()
