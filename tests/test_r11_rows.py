"""Rowhouses in the R1-1 multiplex (8 Dec 2026, Kai on a corner assembly fronted on its long side: "rowhouses should
work?"). r11.HOMES_AS "rows" holds every building to a row of townhouses one deep, each home with its own door at
grade; a row is one building, so the 17.4 m maximum width [3.1.2.10] keeps it to three homes, and a longer front takes
two rows side by side. The tool's own pick ("any") is unchanged. Where the depth is at its least and every storey full
is still over FSR 1.00, the front-row buildings are narrowed too (r11.effective; Kai: "narrow them").

The lot is invented (a corner lot about the size of the assembly Kai tried it on, which stays out of the repository)."""

import unittest
from datetime import date
from pathlib import Path

from ffm import r11, suggest
from ffm.rules_loader import load_rules

ROOT = Path(__file__).resolve().parents[1]
UI = ROOT / "ffm" / "ui"
ON = date(2026, 12, 8)
RULES = load_rules()
# a corner lot fronted on its long side: 37.0 x 15.3 m, in the six-home band
W, D, AREA = 37.0, 15.3, 566.1
CORNER = {"id": "rows-test", "address": "200 Test St", "zoning_district": "R1-1", "municipality": "Vancouver",
          "frontage_m": W, "depth_m": D, "site_area_m2": AREA, "context": {"lane_behind": False},
          "parcel": {"street": {"name": "Test St", "cross_street": {"name": "Side Ave"}}}}


def read(**opts):
    return r11.read(W, D, AREA, {"back_as_side": True, "tenure": "other", **opts})


class Rowhouses(unittest.TestCase):
    def test_one_building_is_a_row_of_three(self):
        O = read(scheme="single", homes_as="rows")["option"]
        self.assertEqual(O["homes_as"], "rows")
        self.assertEqual(O["units"], 3)
        self.assertTrue(O["ok"], O["reason"])
        (b,) = O["blocks"]
        self.assertEqual(b["layout"], "townhouse")
        self.assertLessEqual(b["width_m"], r11.RULES["max_width_m"]["value"] + 1e-9, "one building, at most 17.4 m wide")
        self.assertGreaterEqual(b["width_m"] / 3, r11.MIN_UNIT_WIDTH_M)
        # each home runs from the ground to the roof, one deep
        self.assertTrue(all(f["split"] == "across" and len(f["units"]) == 3 for f in b["floors"]))
        self.assertTrue(all(u["levels"] == b["storeys"] for u in b["unit_list"]))

    def test_a_longer_front_takes_two_rows_side_by_side(self):
        R = read(scheme="side_by_side", homes_as="rows")
        O = R["option"]
        self.assertEqual(O["units"], 6)
        self.assertEqual([b["layout"] for b in O["blocks"]], ["townhouse", "townhouse"])
        self.assertTrue(O["ok"], O["reason"])
        self.assertLessEqual(R["stats"]["fsr"], 1.0 + 1e-9)

    def test_the_rows_are_narrowed_once_the_depth_is_at_its_least(self):
        # 8 Dec 2026, Kai: "narrow them". At the 6.5 m least depth both buildings every storey full were FSR 1.11 here;
        # each is narrowed against its own side yard, so the gap between them only grows
        R = read(scheme="side_by_side", homes_as="rows")
        A, B = R["option"]["blocks"]
        form = {b["key"]: b for b in R["form"]["buildings"]}
        for b in (A, B):
            self.assertEqual(b["depth_m"], r11.MIN_UNIT_DEPTH_M)
            self.assertLess(b["width_m"], form[b["key"]]["width_m"])
            self.assertEqual(b["narrowed_from_m"], form[b["key"]]["width_m"])
            self.assertGreaterEqual(b["width_m"] / 3, r11.MIN_UNIT_WIDTH_M, "three homes a row, each at least 4.5 m wide")
        self.assertEqual(A["x"], form["A"]["x"])
        self.assertAlmostEqual(B["x"] + B["width_m"], form["B"]["x"] + form["B"]["width_m"], places=6)
        gap = B["x"] - (A["x"] + A["width_m"])
        self.assertGreater(gap, r11.FORM_RULES["side_separation_m"]["value"])
        self.assertEqual(R["option"]["gaps"][0]["value_m"], round(gap, 4))
        self.assertTrue(any(r["figure"] == "Gap" and r["value"].startswith(f"{gap:.2f}") for r in R["stats"]["rows"]))
        self.assertTrue(any("width trimmed" in n for n in R["option"]["notes"]))

    def test_a_lot_with_room_to_spare_is_not_narrowed(self):
        for scheme in ("single", "side_by_side"):
            O = r11.read(15.24, 38.10, None, {"scheme": scheme, "tenure": "rental", "homes_as": "rows"})["option"]
            self.assertFalse(any(b.get("narrowed_from_m") for b in O["blocks"]), scheme)

    def test_the_choice_says_the_most_each_lays_out(self):
        for scheme, most in (("single", 3), ("side_by_side", 6)):
            ch = {c["key"]: c for c in read(scheme=scheme)["choices"]["homes_as"]}
            self.assertEqual(set(ch), {"any", "rows"})
            self.assertTrue(ch["rows"]["offered"])
            self.assertEqual(ch["rows"]["most"], most, scheme)
            self.assertGreaterEqual(ch["any"]["most"], ch["rows"]["most"], scheme)

    def test_a_row_sets_aside_a_shop_and_a_shared_stair_and_says_so(self):
        R = read(scheme="single", homes_as="rows", ground="grocery", access="core")
        O = R["option"]
        self.assertEqual((O["ground_use"], O["access"]), ("residential", "exterior"))
        self.assertTrue(any(n.startswith(r11.ROWS_NOTE) and "set aside" in n for n in O["notes"]))
        for a in R["choices"]["access"]:
            self.assertEqual(a["offered"], a["key"] == "exterior", a["key"])

    def test_the_tools_own_pick_is_unchanged(self):
        for w, d, area, opts in ((W, D, AREA, {"back_as_side": True}), (15.24, 38.10, None, {})):
            for scheme in ("single", "side_by_side"):
                a = r11.read(w, d, area, {**opts, "scheme": scheme, "tenure": "rental"})["option"]
                b = r11.read(w, d, area, {**opts, "scheme": scheme, "tenure": "rental", "homes_as": "any"})["option"]
                self.assertEqual((a["units"], [x["layout"] for x in a["blocks"]]), (b["units"], [x["layout"] for x in b["blocks"]]))
                self.assertEqual(a["homes_as"], "any")

    def test_the_design_keeps_the_rows(self):
        d = suggest.read_design(CORNER, ON, {"tenure": "other", "r11": {"scheme": "single", "homes_as": "rows"}}, RULES)["design"]
        self.assertEqual(d["option"]["r11"].get("homes_as"), "rows")
        self.assertEqual(sum(d["option"]["units"].values()), 3)
        plain = suggest.read_design(CORNER, ON, {"tenure": "other", "r11": {"scheme": "single"}}, RULES)["design"]
        self.assertNotIn("homes_as", plain["option"]["r11"], "the tool's own pick is not written")


class ThePage(unittest.TestCase):
    def test_step_three_offers_rowhouses_and_keeps_them(self):
        js = (UI / "r11.js").read_text(encoding="utf-8")
        self.assertIn('data-r11-homes-as="', js)
        self.assertIn("a.homes_as = b.dataset.r11HomesAs", js)
        arch = (UI / "architect.js").read_text(encoding="utf-8")
        self.assertIn('"catalogue", "homes_as", "common", "common_home"]', arch, "a memo's rows and shared rooms come back when it is opened")
        self.assertIn("width cut from", js, "a narrowed building says so beside its size")


if __name__ == "__main__":
    unittest.main()
