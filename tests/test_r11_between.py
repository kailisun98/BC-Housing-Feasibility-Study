"""One exit stair between the R1-1 courtyard form's two buildings (8 Dec 2026; Kai: "add the stair between buildings
to the R1-1 courtyard form as an option as well"). A third way to reach the upper homes (r11.ACCESS "between"), offered
on the courtyard form only: one stair outside in the courtyard, an open walkway along each building's courtyard face,
a bridge where the stair stands back from a walkway; the plans draw it (stair_between.courtyard, layout.
svg_plans_together) and the upper floors' exits read conditional under the Vancouver Building By-law's external single
egress stair. Also: an R1-1 form's one-floor flats are homes with their own doors when the exits are read (they were
not counted, and every R1-1 form read "no home is placed on the plates")."""
from __future__ import annotations

import copy
import re
import unittest
import xml.dom.minidom
from datetime import date

from ffm import layout, massing, r11, stair_between, suggest
from ffm.engine import evaluate

ON = date(2026, 12, 8)
SITE = {"id": "r11-lot", "address": "1560 Test St", "zoning_district": "R1-1", "municipality": "Vancouver",
        "frontage_m": 15.24, "depth_m": 38.10, "site_area_m2": 580.6, "context": {"lane_behind": True}}


def read(**ask):
    return r11.read(SITE["frontage_m"], SITE["depth_m"], SITE["site_area_m2"], {"tenure": "rental", **ask})


def scheme(ask):
    opt = suggest.read_design(SITE, ON, {"tenure": "secured_market_rental", "r11": ask})["design"]["option"]
    ledger = evaluate(SITE, opt, ON)
    m = massing.build(SITE, opt, ledger)
    return opt, ledger, m, layout.solve(SITE, opt, ledger, m)


class TheChoice(unittest.TestCase):
    def test_offered_on_the_courtyard_form_only(self):
        keys = lambda R: [a["key"] for a in R["choices"]["access"]]
        court = read(scheme="courtyard")
        self.assertEqual(keys(court), ["exterior", "core", "between"])
        self.assertTrue(next(a for a in court["choices"]["access"] if a["key"] == "between")["offered"])
        for s in ("single", "side_by_side"):
            self.assertNotIn("between", keys(read(scheme=s)), s)

    def test_the_option_carries_the_stair_and_says_how_it_is_read(self):
        O = read(scheme="courtyard", access="between")["option"]
        self.assertEqual(O["access"], "between")
        self.assertIn("_between_", O["key"])
        b = O["between"]
        S = r11.EXTERIOR_STAIR
        self.assertEqual((b["walk_m"], b["stair_d_m"]), (S["walk_w_m"], 2 * S["flight_w_m"]))
        self.assertEqual(b["stair_l_m"], r11.stair_length(b["floor_to_floor_m"]))
        # the front building's flats are entered on its levels 2 and 3, the rear building's on its level 2
        self.assertEqual(b["levels"], {"front": [1, 2], "rear": [1]})
        notes = " ".join(O["notes"])
        self.assertIn("external single egress stair", notes)
        self.assertIn("3.1.2.11(c)", notes)
        # no stair inside either building
        self.assertTrue(all(blk["core"] is None for blk in O["blocks"]))

    def test_another_form_falls_back_to_each_buildings_exterior_stair(self):
        O = read(scheme="single", access="between")["option"]
        self.assertEqual(O["access"], "exterior")
        self.assertNotIn("between", O)
        self.assertTrue(O["notes"][0].startswith("One exit stair between the buildings needs the courtyard form, not one building"))

    def test_a_courtyard_too_shallow_or_too_narrow_is_said(self):
        f = {"key": "front", "x": 1.2, "y": 4.9, "w": 12.84, "d": 10.0, "height_m": 11.5, "storeys": 3}
        rear = lambda y, w=12.84: {"key": "rear", "x": 1.2, "y": y, "w": w, "d": 7.5, "height_m": 8.5, "storeys": 2}
        self.assertTrue(r11.between_stair([f, rear(4.9 + 10 + 6.1)])["fits"])
        shallow = r11.between_stair([f, rear(4.9 + 10 + 4.0)])
        self.assertFalse(shallow["fits"])
        self.assertIn("courtyard is 4.00 m deep", shallow["why"])
        narrow = r11.between_stair([f, {**rear(21.0), "x": 12.0}])
        self.assertFalse(narrow["fits"])
        self.assertIn("face each other across", narrow["why"])
        self.assertIsNone(r11.between_stair([f]))

    def test_every_unit_entered_at_grade_has_no_stair_to_draw(self):
        blk = {"unit_list": [{"key": "U1", "beds": 3}], "floors": [{"units": ["U1"]}, {"units": ["U1"]}, {"units": ["U1"]}]}
        self.assertEqual(r11._upper_entries(blk), [])
        shop = {"unit_list": [{"key": "S", "kind": "shop"}, {"key": "U1"}, {"key": "U2"}], "floors": [{"units": ["S", "U1"]}, {"units": ["U2"]}, {"units": ["U2"]}]}
        self.assertEqual(r11._upper_entries(shop), [1])


class ThePlans(unittest.TestCase):
    def test_the_option_hands_the_stair_to_the_plans(self):
        opt, _, _, _ = scheme({"scheme": "courtyard", "access": "between"})
        self.assertEqual(opt["r11"]["access"], "between")
        self.assertEqual(set(opt["massing"]["between"]), {"walk_m", "flight_m", "landing_m", "stair_l_m", "stair_d_m", "floor_to_floor_m"})
        plain, _, _, _ = scheme({"scheme": "courtyard"})
        self.assertNotIn("between", plain["massing"])

    def test_the_stair_stands_in_the_courtyard_against_the_front_walkway(self):
        _, _, _, L = scheme({"scheme": "courtyard", "access": "between"})
        rec = L["between"]
        self.assertIs(rec, L["others"][0]["between"])
        self.assertTrue(rec["drawn"])
        front, rear = L["plate"], L["others"][0]["plate"]
        s = rec["stair"]
        walk = rec["spec"]["walk_m"]
        self.assertEqual(rec["against"], "front")
        self.assertAlmostEqual(s["y"], front["y"] + front["depth_m"] + walk, places=2)
        self.assertLessEqual(s["y"] + s["d"], rear["y"] - walk + 1e-6)
        self.assertGreaterEqual(s["x"], front["x"] - 1e-6)
        self.assertLessEqual(s["x"] + s["w"], front["x"] + front["width_m"] + 1e-6)
        self.assertEqual(s["levels"], [0, 2])
        self.assertEqual([(w["building"], w["levels"]) for w in rec["walks"]], [("front", [1, 2]), ("rear", [1])])
        # the trimmed front building leaves the courtyard wider than 6.1 m: a bridge from the stair to the rear walkway
        (b,) = rec["bridges"]
        self.assertEqual(b["levels"], [1])
        self.assertAlmostEqual(b["y"], s["y"] + s["d"], places=2)
        self.assertAlmostEqual(b["y"] + b["d"], rear["y"] - walk, places=2)
        # nothing on the plates moved: no geometry problem on either building
        self.assertEqual(sum(x["problems"] for x in L["buildings"]), 0)

    def test_the_upper_floors_exits_read_conditional(self):
        _, _, _, L = scheme({"scheme": "courtyard", "access": "between"})
        for x in [L] + L["others"]:
            eg = x["egress"]
            self.assertEqual(eg["status"], "conditional")
            self.assertIn("external single egress stair", eg["summary"])
            self.assertIn("3.1.2.11(c)", eg["summary"])
            self.assertTrue(eg["exterior_stair"]["courtyard"])
            ground, *upper = eg["floors"]
            self.assertEqual(ground["status"], "pass")
            self.assertEqual(ground["notes"], ["each home on this floor has its own door at grade; no common corridor"])
            for f in upper:
                self.assertEqual((f["status"], f["exits"], f["exits_required"]), ("conditional", 1, 1))
                self.assertIn(stair_between.COURT_NOTE, f["notes"])
        rear_note = L["others"][0]["egress"]["floors"][1]["notes"][0]
        self.assertIn("across a bridge", rear_note)
        self.assertIsNotNone(re.search(r"the farthest door is \d+\.\d m from the stair's landing", rear_note))
        self.assertTrue(any(a["key"] == "courtyard_stair_m" for a in L["assumptions"]))

    def test_the_plan_draws_it_and_keeps_the_legend_in_place(self):
        opt, ledger, m, L = scheme({"scheme": "courtyard", "access": "between"})
        P = layout.sheets(L, SITE, m, ledger)["plans"]
        xml.dom.minidom.parseString(P)
        words = " ".join(re.findall(r">([^<]+)</text>", P))
        for w in ("open walkway", "bridge", "stair", "external single egress stair", "COURTYARD"):
            self.assertIn(w, words)
        # the legend stands where it does without the stair (a label's name once moved it over the plans)
        _, led0, m0, L0 = scheme({"scheme": "courtyard"})
        P0 = layout.sheets(L0, SITE, m0, led0)["plans"]
        legend_y = lambda s: re.search(r'<text x="[\d.]+" y="([\d.]+)"[^>]*>One-bedroom', s).group(1)
        self.assertEqual(legend_y(P), legend_y(P0))
        # without the stair between, each building has its own exterior stair (the default access): no bridge
        self.assertNotIn("bridge", " ".join(re.findall(r">([^<]+)</text>", P0)))

    def test_a_plan_with_no_upper_entry_draws_no_stair(self):
        F = {"plate": {"x": 0, "y": 0, "width_m": 12, "depth_m": 10}}
        R = {"plate": {"x": 0, "y": 18, "width_m": 12, "depth_m": 7.5}}
        rec = stair_between.courtyard_plan(F["plate"], R["plate"], {"walk_m": 1.2, "stair_l_m": 5.1, "stair_d_m": 2.4, "landing_m": 1.2}, [], [])
        self.assertFalse(rec["drawn"])
        self.assertIn("entered at grade", rec["why"])
        # the front building alone entered above grade: its walkway and the stair, no bridge
        one = stair_between.courtyard_plan(F["plate"], R["plate"], {"walk_m": 1.2, "stair_l_m": 5.1, "stair_d_m": 2.4, "landing_m": 1.2}, [1, 2], [])
        self.assertTrue(one["drawn"])
        self.assertEqual([w["building"] for w in one["walks"]], ["front"])
        self.assertEqual(one["bridges"], [])


class FlatsAreHomes(unittest.TestCase):
    def test_the_exterior_stair_forms_count_their_flats(self):
        for access, way in (("exterior", "by an exterior stair and an open walkway"), ("core", "from the stair in the building's core")):
            _, _, _, L = scheme({"scheme": "courtyard", "access": access})
            eg = L["egress"]
            self.assertNotIn("no home is placed", eg["summary"], access)
            self.assertEqual(eg["status"], "uncertain", access)
            self.assertEqual(eg["floors"][0]["exits"], 2, access)
            self.assertIn(way, eg["floors"][1]["notes"][0], access)
            # the rear building has no core under either: its flats use an exterior stair
            self.assertIn("by an exterior stair and an open walkway", L["others"][0]["egress"]["floors"][1]["notes"][0], access)

    def test_homes_over_several_floors_read_as_before(self):
        fl = lambda lv, zs: {"level": lv, "name": f"L{lv}", "zones": zs}
        th = {"block": "two_bed", "home": "H1", "levels": [0, 1]}
        eg = layout._ground_egress([fl(0, [{**th, "unit": "two_bed"}]), fl(1, [th])], [])
        self.assertEqual(eg["status"], "pass")
        self.assertEqual(eg["floors"][0]["notes"], ["each home on this floor has its own door and stair; no common corridor"])
        self.assertIn("no common corridor, exit stair or lift", eg["summary"])


if __name__ == "__main__":
    unittest.main()
