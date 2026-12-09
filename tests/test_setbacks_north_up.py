"""Kai's three asks of 8 Dec 2026, on a three-storey apartment whose setbacks were dragged by hand: the plates meet the
setbacks for a mid-rise ("Top storey steps back": the lower storeys fill the yards, the top one takes the floor area
left), the plans with project north up, and the Plans by program overview drawn larger than 74 px a plate.

The lot is invented: 15.2 × 37.2 m, the yards 3.7 m front, 1.9 m sides, 2.6 m rear."""

import re
import unittest
from datetime import date

from ffm import layout, limits, massing, memo, suggest
from ffm.engine import evaluate
from tests.test_layout import text_boxes

ON = date(2026, 12, 8)
YARDS = {"front": 3.7, "side": 1.9, "rear": 2.6}


def lot(district="R3-1", bearing=None):
    s = {"id": "probe-lot", "address": "100 Test St", "zoning_district": district, "municipality": "Vancouver",
         "site_area_m2": 565.4, "frontage_m": 15.2, "depth_m": 37.2}
    if bearing is not None:
        s["osm"] = {"frame": {"x_axis_bearing_deg": bearing}}
    return s


def probe_option(**more):
    return {"id": "probe", "building_type": "apartment", "storeys": 3, "height_m": 10.5, "gfa_m2": 906.0, "top_steps_back": True,
            "setbacks_m": dict(YARDS), "units": {"studio": 4, "one_bed": 6, "two_bed": 3}, **more}


def run(site, option):
    led = evaluate(site, option, ON)
    m = massing.build(site, option, led)
    return led, m, layout.solve(site, option, led, m)


def plate_rects(svg):
    """The plates drawn on a plans sheet: (x, y, w, h) of each rect in the lot's tone with the plate's 1.2 px line."""
    pat = r'<rect x="([-\d.]+)" y="([-\d.]+)" width="([\d.]+)" height="([\d.]+)" fill="' + re.escape(layout.TONES["lot"]) + r'" stroke="[^"]+" stroke-width="1.2"/>'
    return [tuple(float(v) for v in m) for m in re.findall(pat, svg)]


class TheTopStepsBack(unittest.TestCase):
    def test_the_arithmetic(self):
        st = limits.step_back(906, 352.26, 3)
        self.assertEqual(st["whole"], 2)
        self.assertAlmostEqual(st["upper_m2"], 201.48, places=1)

    def test_no_step_where_none_is_wanted(self):
        self.assertIsNone(limits.step_back(1056.8, 352.26, 3), "the floor area fills every storey")
        self.assertIsNone(limits.step_back(1040, 352.26, 3), "the top would stand within 5% of the plate")
        self.assertIsNone(limits.step_back(400, 352.26, 3), "a sliver of a top storey is not drawn")
        # where two whole storeys would leave a sliver on top, one whole storey and two of what is left are drawn
        # (9 Dec 2026, Kai: the plate is to run to the end of the lot)
        self.assertEqual(limits.step_back(720, 352.26, 3), {"whole": 1, "upper_m2": 183.87})
        self.assertIsNone(limits.step_back(300, 352.26, 1))
        self.assertIsNone(limits.step_back(906, 0, 3))

    def test_the_architects_building_draws_it(self):
        d = suggest.read_design(lot(), ON, {"tenure": "secured_market_rental", "storeys": 3, "setbacks_m": dict(YARDS)})["design"]
        opt = d["option"]
        self.assertIs(opt["top_steps_back"], True)
        self.assertIn("2 of the whole 352 m² plate and the top one stepped back to 199 m²", d["words"])
        _, m, _ = run(lot(), opt)
        x = m["masses"][0]
        self.assertEqual((x["plate_width_m"], x["plate_depth_m"]), (11.4, 30.9), "the lower storeys meet the yards")
        self.assertEqual((x["upper"]["w"], x["upper"]["from_level"]), (11.4, 2))
        self.assertAlmostEqual(x["upper"]["d"], 17.5, delta=0.1)
        self.assertAlmostEqual(x["gfa_m2"], opt["gfa_m2"], delta=1.0)
        self.assertAlmostEqual(x["plates_m2"], 1056.8, delta=0.5)
        self.assertEqual(len(x["tiers"]), 2)
        self.assertAlmostEqual(x["tiers"][1]["inset_m"]["rear"], 30.9 - x["upper"]["d"], delta=0.05)
        self.assertIn("stepped back", x["label"])

    def test_the_plans_lay_out_a_smaller_top(self):
        _, m, L = run(lot(), probe_option())
        self.assertEqual(L["plate"]["upper"]["from_level"], 2)
        top = L["floors"][-1]
        roof = [z for z in top["zones"] if z["block"] == "void" and z.get("step")]
        self.assertTrue(roof and all(z.get("name") == "Roof" for z in roof))
        f, r, left, right = layout._step_insets(top, {"width_m": 11.4, "depth_m": 30.9, "x": 1.9, "y": 3.7})
        self.assertAlmostEqual(r, 30.9 - m["masses"][0]["upper"]["d"], delta=0.1)
        self.assertEqual((f, left, right), (0.0, 0.0, 0.0), "a full-width step reads from the rear only")
        self.assertAlmostEqual(L["area_schedule"]["totals"]["gross_m2"], 906, delta=6)

    def test_the_memo_reads_the_tiers(self):
        led, m, _ = run(lot(), probe_option())
        self.assertIn("m² × 2 + ", memo.markdown(led, m))

    def test_an_option_that_does_not_ask_keeps_its_plates(self):
        opt = probe_option()
        del opt["top_steps_back"]
        _, m, _ = run(lot(), opt)
        self.assertNotIn("upper", m["masses"][0])


class PlansNorthUp(unittest.TestCase):
    def test_the_frame_turns_the_plate(self):
        p = {"x": 0, "y": 0, "width_m": 30.9, "depth_m": 11.4}
        want = {0: ((0, 1), 30.9), 90: ((-1, 0), 11.4), 180: ((0, -1), 30.9), -90: ((1, 0), 11.4)}
        for q, (street, across) in want.items():
            tf = layout._plan_frame(p, q)
            self.assertEqual(tf["street"], street, q)
            self.assertEqual(tf["w_m"], across, q)

    def test_the_overview_turns_with_the_lot(self):
        # x axis at 0°: the street faces east, so the plate stands on its side with the street on the right
        plans = layout.sheets(*self.solved(0))["plans"]
        self.assertIn("project north up", plans)
        x, y, w, h = plate_rects(plans)[0]
        self.assertGreater(w, h)
        self.assertIn('transform="rotate(0.0 ', plans, "north is straight up")
        self.assertIn("rotate(90 ", plans, "the street named down the right")
        # at 100° the street is to the south: the plate stays street-down, north 10° off up
        plans = layout.sheets(*self.solved(100))["plans"]
        x, y, w, h = plate_rects(plans)[0]
        self.assertLess(w, h)
        self.assertIn('transform="rotate(-10.0 ', plans)

    def test_without_a_bearing_the_street_stays_down(self):
        plans = layout.sheets(*self.solved(None))["plans"]
        self.assertIn("street at the bottom", plans)
        self.assertNotIn(">N</text>", plans)

    def test_no_text_runs_off_or_over_another_at_any_turn(self):
        for b in (0, 100, 200, 280):
            sheets = [layout.sheets(*self.solved(b))["plans"], self.courtyard(b)]
            for svg in sheets:
                W, H, boxes = text_boxes(svg)
                for t in boxes:
                    self.assertTrue(t[0] >= -0.5 and t[2] <= W + 0.5 and t[1] >= -0.5 and t[3] <= H + 0.5, f"{b}°: {t[4]!r} off the sheet")
                for i, a in enumerate(boxes):
                    for c in boxes[i + 1:]:
                        self.assertFalse(a[0] < c[2] - 1 and c[0] < a[2] - 1 and a[1] < c[3] - 1 and c[1] < a[3] - 1, f"{b}°: {a[4]!r} over {c[4]!r}")

    def test_the_courtyard_sheet_turns_too(self):
        svg = self.courtyard(0)
        xs = {name: float(x) for x, name in re.findall(r'<text x="([-\d.]+)"[^>]*>(Front|Rear)</text>', svg)}
        self.assertGreater(xs["Front"], xs["Rear"], "the street, and the front building, on the right")
        self.assertIn("every building on one plan a floor", svg)

    def solved(self, bearing):
        site = lot(bearing=bearing)
        led, m, L = run(site, probe_option())
        return L, site, m, led

    def courtyard(self, bearing):
        site = {"id": "r11-lot", "address": "1560 Test St", "zoning_district": "R1-1", "municipality": "Vancouver",
                "frontage_m": 15.24, "depth_m": 38.10, "site_area_m2": 580.6, "context": {"lane_behind": True},
                "osm": {"frame": {"x_axis_bearing_deg": bearing}}}
        d = suggest.read_design(site, ON, {"tenure": "other", "r11": {"scheme": "courtyard", "mix": {"b3": 2, "b2": 2, "b1": 2, "b0": 0}}})["design"]
        opt = dict(d["option"], target_programs=[], proponent_type="private", public_funding=False)
        led, m, L = run(site, opt)
        return layout.sheets(L, site, m, led)["plans"]


class TheOverviewLarger(unittest.TestCase):
    def plans(self, bearing):
        site = lot(bearing=bearing)
        led, m, L = run(site, probe_option())
        return layout.sheets(L, site, m, led)["plans"]

    def test_tall_plans_stand_side_by_side(self):
        rects = plate_rects(self.plans(100))
        self.assertEqual(len(rects), 3)
        self.assertEqual(len({r[1] for r in rects}), 1, "one row")
        self.assertEqual([r[0] for r in rects], sorted(r[0] for r in rects))
        self.assertGreaterEqual(rects[0][2], 140, "twice the 74 px a plate stood before")

    def test_wide_plans_one_a_row_across_the_sheet(self):
        rects = plate_rects(self.plans(0))
        self.assertEqual(len({r[0] for r in rects}), 1, "one a row")
        self.assertGreaterEqual(rects[0][2], 640)


if __name__ == "__main__":
    unittest.main()
