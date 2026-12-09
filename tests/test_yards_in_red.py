"""The code site plan draws a yard under the zoning's minimum in red, a variance asked (9 Dec 2026, Kai's markup of a
pre-application package's code site plan: "if asking for a variance, highlight in red").

The lot is invented: an R3-1 corner, 15.2 × 37.2 m, the cross street on one side; the yards 3.7 m front, 1.8 m sides,
1.8 m rear, so the rear (3.1 m) and the flanking side (the exterior side yard, 3.7 m) are short and the interior side
(1.8 m) is not."""

import re
import unittest
from datetime import date

from ffm import checks, layout, massing
from ffm.engine import evaluate
from tests.test_layout import text_boxes

ON = date(2026, 12, 9)
RED = layout.VARIANCE_TONE


def corner(cross_side="right", bearing=None):
    s = {"id": "probe-corner", "address": "100 Test St", "zoning_district": "R3-1", "municipality": "Vancouver",
         "site_area_m2": 565.4, "frontage_m": 15.2, "depth_m": 37.2, "corner_lot": True,
         "osm": {"frame": {"front_street": "Test St", "snapped_m": {"cross_street": {"name": "Probe Ave", "side": cross_side}}}}}
    if bearing is not None:
        s["osm"]["frame"]["x_axis_bearing_deg"] = bearing
    return s


def option(**sb):
    return {"id": "probe", "building_type": "apartment", "storeys": 3, "height_m": 10.5, "gfa_m2": 906.0,
            "setbacks_m": {"front": 3.7, "side": 1.8, "rear": 1.8, **sb}, "units": {"studio": 4, "one_bed": 6, "two_bed": 3}}


def site_plan(site, opt):
    led = evaluate(site, opt, ON)
    m = massing.build(site, opt, led)
    return layout.sheets(layout.solve(site, opt, led, m), site, m, led)["site-plan"], led


def red_words(svg):
    return re.findall(r'fill="' + re.escape(RED) + r'"[^>]*>([^<]+)</text>', svg)


class TheSidesThatAreShort(unittest.TestCase):
    MINS = {"front": 3.7, "rear": 3.1, "side": 1.8}
    EXT = {"min_m": 3.7, "clause": "s.3.1.2.4(a)", "sides": [], "known": False}

    def test_without_lot_edges_each_side_by_its_own_minimum(self):
        sb = {"front": 3.7, "side": 1.2, "rear": 1.8}
        self.assertEqual(checks.short_yard_sides(sb, self.MINS, None), {"rear": (1.8, 3.1), "left": (1.2, 1.8), "right": (1.2, 1.8)})

    def test_a_flanking_street_the_edges_do_not_name_is_read_on_the_side_given(self):
        sb = {"front": 3.7, "side": 1.8, "rear": 1.8}
        self.assertEqual(checks.short_yard_sides(sb, self.MINS, None, self.EXT, "right"), {"rear": (1.8, 3.1), "right": (1.8, 3.7)})
        self.assertEqual(checks.short_yard_sides(sb, self.MINS, None, self.EXT, None), {"rear": (1.8, 3.1)}, "no side to put it on")

    def test_a_named_street_side_takes_its_exterior_setback(self):
        ext = {**self.EXT, "sides": ["left"], "known": True}
        sides = {"left": "street", "right": "neighbour", "rear": "lane"}
        sb = {"front": 3.7, "side": 1.8, "rear": 3.1, "exterior_side": 2.0}
        self.assertEqual(checks.short_yard_sides(sb, self.MINS, sides, ext), {"left": (2.0, 3.7)})
        self.assertEqual(checks.short_yard_sides({**sb, "exterior_side": 3.7}, self.MINS, sides, ext), {})

    def test_the_lane_by_its_own_setback_and_a_street_rear_untested(self):
        self.assertEqual(checks.short_yard_sides({"front": 3.7, "side": 1.8, "rear": 3.1, "lane": 0.6}, self.MINS, {"rear": "lane"}), {"rear": (0.6, 3.1)})
        self.assertEqual(checks.short_yard_sides({"front": 3.7, "side": 1.8, "rear": 0.5}, self.MINS, {"rear": "street"}), {}, "the yards rule does not test a street rear")

    def test_it_agrees_with_the_yards_finding(self):
        # the finding names the same two yards the plan marks below
        site = corner()
        led = evaluate(site, option(), ON)
        y = next(r for r in led["results"] if r.get("check") == "district_setbacks" and r["status"] != "not_applicable")
        self.assertEqual(y["status"], "conditional")
        self.assertIn("rear 1.8 m against a 3.1 m minimum", y["finding"])
        self.assertIn("flanking street 1.8 m against a 3.7 m minimum", y["finding"])


class TheSitePlanInRed(unittest.TestCase):
    def test_the_rear_and_the_flanking_side_are_red_the_interior_side_is_not(self):
        svg, _ = site_plan(corner("right", 100), option())     # the street at the bottom, the cross street on the right
        self.assertEqual(sorted(red_words(svg)), ["rear 1.8 m", "side 1.8 m"])
        self.assertIn('<marker id="tick-red"', svg)
        self.assertEqual(len(re.findall(r'stroke="' + re.escape(RED) + r'" stroke-width="0.9" fill="none"', svg)), 2, "two dimension lines in red")
        # the red side is the right one: its words stand right of the lot's middle
        side_x = [float(x) for x in re.findall(r'<text x="([\d.]+)" y="[\d.]+" text-anchor="\w+" font-size="9.5" font-weight="600" fill="' + re.escape(RED) + r'"[^>]*>side 1.8 m<', svg)]
        black_x = [float(x) for x in re.findall(r'<text x="([\d.]+)" y="[\d.]+" text-anchor="\w+" font-size="9.5" fill="#[0-9a-f]+"[^>]*>side 1.8 m<', svg)]
        self.assertEqual(len(side_x), 1)
        self.assertEqual(len(black_x), 1)
        self.assertGreater(side_x[0], black_x[0])
        self.assertIn("a variance asked", svg)
        self.assertIn(">Exterior side yard, corner<", svg)

    def test_the_other_corner_turns_the_other_side_red(self):
        svg, _ = site_plan(corner("left", 100), option())
        side_x = [float(x) for x in re.findall(r'<text x="([\d.]+)" y="[\d.]+" text-anchor="\w+" font-size="9.5" font-weight="600" fill="' + re.escape(RED) + r'"[^>]*>side 1.8 m<', svg)]
        black_x = [float(x) for x in re.findall(r'<text x="([\d.]+)" y="[\d.]+" text-anchor="\w+" font-size="9.5" fill="#[0-9a-f]+"[^>]*>side 1.8 m<', svg)]
        self.assertLess(side_x[0], black_x[0])

    def test_yards_that_meet_draw_no_red(self):
        svg, _ = site_plan(corner("right", 100), option(side=3.7, rear=3.1))
        self.assertEqual(red_words(svg), [])
        self.assertNotIn("tick-red", svg)
        self.assertNotIn("variance asked", svg)

    def test_no_words_overlap_at_any_turn(self):
        for b in (0, 100, 200, 280):
            svg, _ = site_plan(corner("right", b), option())
            W, H, boxes = text_boxes(svg)
            for t in boxes:
                self.assertTrue(t[0] >= -0.5 and t[2] <= W + 0.5, f"{b}°: {t[4]!r} off the sheet")
            for i, a in enumerate(boxes):
                for c in boxes[i + 1:]:
                    self.assertFalse(a[0] < c[2] - 1 and c[0] < a[2] - 1 and a[1] < c[3] - 1 and c[1] < a[3] - 1, f"{b}°: {a[4]!r} over {c[4]!r}")


if __name__ == "__main__":
    unittest.main()
