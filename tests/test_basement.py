"""Basement levels below grade (9 Dec 2026, Kai: "In features to add allow creation of basement levels for storage etc
or for parking in the case of mid and high rises for some sites that may want or need").

`option.basement` {levels, parking, storage} lays levels out under the ground floor's plate (`ffm/basement.py`), the
cores running down, a ramp, an aisle and stalls where the plate is deep enough, lockers and the services the ground floor
could not hold. Every size is a declared placeholder. The levels are kept apart from the floors above, so an option
without a basement is unchanged, and they are not floor area the FSR reads. Invented lots only.
"""

import re
import unittest
from datetime import date
from pathlib import Path

from ffm import basement, layout, massing, pages
from ffm.engine import evaluate

ON = date(2026, 12, 9)
UI = Path(__file__).resolve().parents[1] / "ffm" / "ui"
DEEP = {"id": "deep-lot", "address": "200 Test St", "zoning_district": "RM-4", "municipality": "Vancouver", "site_area_m2": 2400.0,
        "frontage_m": 60.0, "depth_m": 40.0, "front_street": "Test St"}
SLAB = {"id": "deep-lot-a", "site": "deep-lot", "storeys": 8, "height_m": 26.4, "floor_to_floor_m": 3.3, "gfa_m2": 8 * 40 * 21,
        "setbacks_m": {"front": 3.0, "rear": 3.0, "side": 3.0}, "units": {"studio": 20, "one_bed": 40, "two_bed": 30, "three_bed_plus": 10},
        "massing": {"width_m": 40.0, "depth_m": 21.0}}


def run(lot, opt):
    led = evaluate(lot, opt, ON)
    m = massing.build(lot, opt, led)
    return m, layout.solve(lot, opt, led, m)


def overlaps(zones):
    out = []
    for i, a in enumerate(zones):
        for b in zones[i + 1:]:
            if a["x"] < b["x"] + b["w"] - 0.05 and b["x"] < a["x"] + a["w"] - 0.05 and a["y"] < b["y"] + b["d"] - 0.05 and b["y"] < a["y"] + a["d"] - 0.05:
                out.append((a["block"], b["block"]))
    return out


class Spec(unittest.TestCase):
    def test_what_the_option_asks(self):
        self.assertIsNone(basement.spec({}))
        self.assertIsNone(basement.spec({"basement": {"levels": 0}}))
        self.assertIsNone(basement.spec({"basement": "two"}))
        s = basement.spec({"basement": 2})
        self.assertEqual((s["levels"], s["depth_m"], s["parking"], s["storage"], s["capped"]), (2, 6.0, True, True, False))
        s = basement.spec({"basement": {"levels": 7, "parking": False}})
        self.assertEqual((s["levels"], s["parking"], s["storage"], s["capped"]), (basement.MAX_LEVELS, False, True, True))


class OneLevel(unittest.TestCase):
    """`lay_out` on a bare plate: 40 × 20 m, two end stairs against the rear (as a slab's cores stand on the lane side)."""
    PLATE = {"x": 0.0, "y": 0.0, "width_m": 40.0, "depth_m": 20.0}
    CORES = [{"x": 0.0, "y": 11.0, "w": 2.6, "d": 9.0}, {"x": 37.4, "y": 11.0, "w": 2.6, "d": 9.0}]

    def lay(self, **kw):
        sp = basement.spec({"basement": kw.pop("spec", {"levels": 1})})
        return basement.lay_out(self.PLATE, self.CORES, sp, kw.pop("stairs", 2), **kw)

    def test_stalls_aisle_and_ramp_inside_the_plate_with_nothing_overlapping(self):
        B = self.lay(homes=40)
        fl = B["floors"][0]
        self.assertGreater(fl["stalls"], 0)
        self.assertEqual(overlaps(fl["zones"]), [])
        for z in fl["zones"]:
            self.assertTrue(-0.01 <= z["x"] and z["x"] + z["w"] <= 40.01 and -0.01 <= z["y"] and z["y"] + z["d"] <= 20.01, z)
        ramp = next(z for z in fl["zones"] if z["block"] == "ramp")
        self.assertAlmostEqual(ramp["length_m"], 3.0 / 0.125)
        for z in fl["zones"]:
            if z["block"] == "stall":
                self.assertEqual((z["w"], z["d"]), (2.6, 5.5))
        # the cores run down where they stand, and the ramp went to the side they leave free (the front)
        self.assertEqual(sum(1 for z in fl["zones"] if z["block"] == "core"), 2)
        self.assertAlmostEqual(ramp["y"], 0.0)
        self.assertLessEqual(ramp["y"] + ramp["d"], 11.0 + 0.01)

    def test_the_stalls_asked_and_no_more(self):
        self.assertEqual(self.lay(stalls_asked=6)["parking"]["stalls"], 6)
        many = self.lay(stalls_asked=500)
        self.assertLess(many["parking"]["stalls"], 500)
        self.assertTrue(any("of the 500 parking stalls asked" in w for w in many["warnings"]))

    def test_lockers_for_the_homes_and_the_services_the_ground_floor_left(self):
        B = self.lay(spec={"levels": 1, "parking": False}, homes=40, services_m2=60.0)
        self.assertGreaterEqual(B["storage"]["m2"], 40 * 2.0 - 0.5)
        self.assertGreaterEqual(B["services_m2"], 60.0 - 0.5)
        none = self.lay(spec={"levels": 1, "storage": False}, homes=40)
        self.assertEqual(none["storage"]["m2"], 0)

    def test_no_parking_asked_lays_none(self):
        B = self.lay(spec={"levels": 1, "parking": False}, homes=10)
        self.assertFalse(any(z["block"] in ("stall", "aisle", "ramp") for z in B["floors"][0]["zones"]))

    def test_a_shallow_plate_holds_no_row_and_says_why(self):
        B = basement.lay_out({"x": 0, "y": 0, "width_m": 33.3, "depth_m": 11.43}, [], basement.spec({"basement": 1}), 2, homes=4)
        self.assertEqual(B["parking"]["stalls"], 0)
        self.assertIn("12.2 m", B["parking"]["why"])
        self.assertIn("0 parking stalls", B["words"])

    def test_a_plate_shorter_than_the_ramp_says_so(self):
        B = basement.lay_out({"x": 0, "y": 0, "width_m": 20.0, "depth_m": 25.0}, [], basement.spec({"basement": 1}), 2)
        self.assertEqual(B["parking"]["stalls"], 0)
        self.assertIn("ramp", B["parking"]["why"])

    def test_exits_one_stair_on_a_large_level_is_conditional(self):
        self.assertEqual(self.lay(stairs=2)["exits"]["status"], "pass")
        one = self.lay(stairs=1, one_exit_m2=150)
        self.assertEqual(one["exits"]["status"], "conditional")
        self.assertTrue(any("wants two" in w for w in one["warnings"]))

    def test_a_level_left_empty_is_said(self):
        B = self.lay(spec={"levels": 3}, stalls_asked=4, homes=4)
        self.assertTrue(any("basement 2 and 3 hold nothing yet" in w for w in B["warnings"]), B["warnings"])

    def test_below_grade_is_said_apart_from_the_floor_area(self):
        B = self.lay()
        self.assertIn("Not counted in the floor area the FSR reads", B["warnings"][0])
        sch = basement.schedule(B)
        self.assertAlmostEqual(sch["totals"]["gross_m2"], 800.0, places=1)
        self.assertEqual(sch["totals"]["stalls"], B["parking"]["stalls"])


class InTheLayout(unittest.TestCase):
    def test_no_basement_changes_nothing(self):
        m, L = run(DEEP, SLAB)
        self.assertNotIn("basement", L)
        self.assertNotIn("basement", next(x for x in m["masses"] if x["name"] == "proposed"))
        self.assertNotIn("below_grade", L["area_schedule"])
        self.assertNotIn("Basement", layout.svg_plans(L))

    def test_a_slab_with_two_levels_of_parking(self):
        opt = dict(SLAB, basement={"levels": 2}, parking_spaces=20)
        m, L = run(DEEP, opt)
        B = L["basement"]
        self.assertEqual(B["levels"], 2)
        self.assertEqual(B["parking"]["stalls"], 20)
        # the ground floor's cores, each with its stairs where they stand above
        ground = [z for z in L["floors"][0]["zones"] if z["block"] == "core"]
        for fl in B["floors"]:
            cores = [z for z in fl["zones"] if z["block"] == "core"]
            self.assertEqual([(c["x"], c["y"], c["w"], c["d"]) for c in cores], [(c["x"], c["y"], c["w"], c["d"]) for c in ground])
            self.assertTrue(all(c.get("stair_boxes") for c in cores))
            self.assertEqual(overlaps(fl["zones"]), [])
        # the floor area above is as it was without the basement
        _, L0 = run(DEEP, SLAB)
        self.assertEqual(L["totals"]["plates_m2"], L0["totals"]["plates_m2"])
        self.assertEqual(L["area_schedule"]["totals"], L0["area_schedule"]["totals"])
        self.assertIn("below_grade", L["area_schedule"])
        self.assertIn("option.basement", L["derived_from"])
        self.assertIn("20 placed", L["parking"]["where"])
        # the massing carries it for the section, under the mass and not in its height or floor area
        pm = next(x for x in m["masses"] if x["name"] == "proposed")
        self.assertEqual(pm["basement"], {"levels": 2, "floor_to_floor_m": 3.0, "depth_m": 6.0, "level_z_m": [-3.0, -6.0]})

    def test_the_sheets_and_the_memo_say_it(self):
        _, L = run(DEEP, dict(SLAB, basement={"levels": 2}, parking_spaces=20))
        svg = layout.svg_plans(L, 0.0, "Test St")
        self.assertIn("Basement", svg)
        self.assertIn(layout.TONES["stall"], svg)
        self.assertIn("Parking stall", svg)
        self.assertTrue(re.search(r"Below grade \(declared placeholders", svg))
        md = "\n".join(layout.markdown(L))
        self.assertIn("Below grade:", md)
        self.assertIn("| Basement 1 |", md)
        csv = layout.area_schedule_csv(L["area_schedule"])
        self.assertIn('"Below grade, not in the total above"', csv)

    def test_the_web_build_carries_the_module(self):
        self.assertIn("ffm/basement.py", pages.ENGINE_FILES)


class ThePage(unittest.TestCase):
    def test_the_schedule_the_guided_panel_and_the_section(self):
        fields = (UI / "fields.js").read_text(encoding="utf-8")
        for key in ("basement.levels", "basement.parking", "basement.storage"):
            self.assertIn(f'key: "{key}"', fields)
        arch = (UI / "architect.js").read_text(encoding="utf-8")
        self.assertIn('id="arch-basement"', arch)
        self.assertIn("o.basement = { levels: below.levels", arch)
        section = (UI / "figures" / "section.js").read_text(encoding="utf-8")
        self.assertIn("p.basement", section)


if __name__ == "__main__":
    unittest.main()
