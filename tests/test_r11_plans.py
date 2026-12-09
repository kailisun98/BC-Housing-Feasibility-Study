"""Plans for every building of an R1-1 form (8 Dec 2026; Kai: "I can not seem to edit the rear building in a courtyard
plan"). The plans and the block editor took one plate, the first building's; a form is now laid out building by
building (layout._solve_buildings), each on its own plate with the homes the form gives it, starting from the form's
own flats (limits.r11_cells), and the editor asks for the building it draws (`option.layout.building`)."""
from __future__ import annotations

import copy
import re
import unittest
from datetime import date

from ffm import layout, massing, suggest
from ffm.engine import evaluate

ON = date(2026, 12, 8)
SITE = {"id": "r11-lot", "address": "1560 Test St", "zoning_district": "R1-1", "municipality": "Vancouver",
        "frontage_m": 15.24, "depth_m": 38.10, "site_area_m2": 580.6, "context": {"lane_behind": True}}


def scheme(ask):
    opt = suggest.read_design(SITE, ON, {"tenure": "secured_market_rental", "r11": ask})["design"]["option"]
    ledger = evaluate(SITE, opt, ON)
    return opt, ledger, massing.build(SITE, opt, ledger)


def plans(opt, ledger, m, building=None, **lay):
    o = copy.deepcopy(opt)
    o["layout"] = {**(o.get("layout") or {}), **lay, **({"building": building} if building else {})}
    return layout.solve(SITE, o, ledger, m)


class EveryBuildingHasPlans(unittest.TestCase):
    def test_each_building_carries_its_homes_and_cells(self):
        opt, _, _ = scheme({"scheme": "courtyard"})
        blds = opt["massing"]["buildings"]
        self.assertEqual([b["key"] for b in blds], ["front", "rear"])
        self.assertEqual(sum(sum(b["units"].values()) for b in blds), sum(opt["units"].values()))
        for b in blds:
            self.assertEqual(len(b["cells"]), b["storeys"])
            for row in b["cells"]:
                for c in row:
                    self.assertTrue(0 <= c["a0"] < c["a1"] <= 1 and 0 <= c["b0"] < c["b1"] <= 1)

    def test_the_whole_option_counts_every_buildings_homes(self):
        for ask in ({"scheme": "courtyard"}, {"scheme": "side_by_side"}, {"scheme": "single"}, {"scheme": "courtyard", "ground": "grocery"}):
            opt, ledger, m = scheme(ask)
            L = plans(opt, ledger, m)
            total = sum(opt["units"].values())
            self.assertEqual((L["units_placed"], L["units_total"]), (total, total), ask)
            self.assertEqual(sum(b["units_total"] for b in L["buildings"]), total)
            self.assertEqual(sum(b["problems"] for b in L["buildings"]), 0, ask)
            self.assertFalse(L["edited"])
            layout.sheets(L, SITE, m, ledger)

    def test_the_rear_building_is_laid_out_on_its_own_plate(self):
        opt, ledger, m = scheme({"scheme": "courtyard"})
        rear = next(b for b in next(x for x in m["masses"] if x["name"] == "proposed")["buildings"] if b["key"] == "rear")
        L = plans(opt, ledger, m, building="rear")
        self.assertEqual(L["building"]["key"], "rear")
        p = L["plate"]
        self.assertEqual((p["width_m"], p["depth_m"], len(L["floors"])), (rear["width_m"], rear["depth_m"], rear["storeys"]))
        self.assertAlmostEqual(p["y"], rear["footprint"][0][1], places=2)
        self.assertEqual(L["units_total"], sum(opt["massing"]["buildings"][1]["units"].values()))
        # a multiplex's homes have their own doors: no amenity room, corridor or shared core is asked of the building
        self.assertNotIn("amenity", [b["key"] for b in L["program"]])
        self.assertEqual(L.get("geometry") or [], [])

    def test_a_plan_drawn_for_the_rear_building_is_kept_apart_from_the_fronts(self):
        opt, ledger, m = scheme({"scheme": "courtyard"})
        zones = layout.zones_of(plans(opt, ledger, m, building="rear"))
        zones["0"] = []                      # the architect takes the ground-floor home off
        L = plans(opt, ledger, m, building="rear", by_building={"rear": {"zones": zones}})
        self.assertTrue(L["edited"])
        self.assertLess(L["units_placed"], L["units_total"])
        whole = plans(opt, ledger, m, by_building={"rear": {"zones": zones}})
        self.assertEqual(whole["building"]["key"], "front")
        front, rear = whole["buildings"]
        self.assertFalse(front["edited"])
        self.assertTrue(rear["edited"])
        self.assertEqual(front["units_placed"], front["units_total"])
        self.assertEqual(whole["units_placed"], whole["units_total"] - (L["units_total"] - L["units_placed"]))

    def test_the_sheets_draw_every_building_under_its_name(self):
        import xml.dom.minidom
        opt, ledger, m = scheme({"scheme": "courtyard"})
        L = plans(opt, ledger, m)
        self.assertEqual([o["building"]["key"] for o in L["others"]], ["rear"])
        S = layout.sheets(L, SITE, m, ledger)
        for k in ("plans", "stacking", "axon", "elevations"):
            xml.dom.minidom.parseString(S[k])
            self.assertIn("Front building", S[k], k)
            self.assertIn("Rear building", S[k], k)
            # the plans draw both buildings on one plan a floor, at their places on the lot (8 Dec 2026, Kai), and the
            # axonometric both on the lot in one drawing (9 Dec 2026, Kai); the other sheets stack one drawing a building
            # under its name
            self.assertEqual(S[k].count("<svg"), 1 if k in ("plans", "axon") else 3, k)
        # with the editor on the rear building the sheet still draws both, the front building first
        R = layout.sheets(plans(opt, ledger, m, building="rear"), SITE, m, ledger)["plans"]
        self.assertLess(R.index("Front building"), R.index("Rear building"))
        # the adjacency rules are an apartment building's: none is read on a multiplex
        self.assertEqual(L["adjacencies"], [])
        # a single-building form is one drawing
        one, led1, m1 = scheme({"scheme": "single"})
        self.assertEqual(layout.sheets(plans(one, led1, m1), SITE, m1, led1)["plans"].count("<svg"), 1)

    def test_the_area_schedule_lists_every_buildings_floors(self):
        opt, ledger, m = scheme({"scheme": "courtyard"})
        L = plans(opt, ledger, m)
        s = L["area_schedule"]
        blds = next(x for x in m["masses"] if x["name"] == "proposed")["buildings"]
        self.assertEqual(s["buildings"], ["Front building", "Rear building"])
        self.assertEqual(len(s["floors"]), sum(b["storeys"] for b in blds))
        self.assertTrue(s["floors"][0]["name"].startswith("Front building · "))
        self.assertTrue(s["floors"][-1]["name"].startswith("Rear building · "))
        self.assertEqual(s["totals"]["homes_total"], sum(opt["units"].values()))
        self.assertAlmostEqual(s["totals"]["gross_m2"], sum(b["gfa_m2"] for b in blds), delta=1.0)
        self.assertAlmostEqual(L["totals"]["gfa_tested_m2"], sum(b["gfa_m2"] for b in blds), delta=0.5)
        # the program asks for every building's homes, as the counts placed are every building's
        asked = {r["key"]: r["count"] for r in L["program"] if r["key"] in opt["units"]}
        self.assertEqual(asked, {k: v for k, v in opt["units"].items() if v})
        # the CSV and the memo's table read the same record
        self.assertIn("Rear building", layout.area_schedule_csv(s))
        self.assertTrue(any("Rear building" in line for line in layout.area_schedule_markdown(L)))
        # one building in hand keeps its own schedule
        rear = plans(opt, ledger, m, building="rear")["area_schedule"]
        self.assertEqual(len(rear["floors"]), blds[1]["storeys"])

    def test_the_code_site_plan_draws_every_buildings_footprint(self):
        import xml.dom.minidom
        opt, ledger, m = scheme({"scheme": "courtyard"})
        blds = next(x for x in m["masses"] if x["name"] == "proposed")["buildings"]
        P = layout.sheets(plans(opt, ledger, m), SITE, m, ledger)["site-plan"]
        xml.dom.minidom.parseString(P)
        self.assertEqual(P.count('fill-opacity="0.55"'), 2)          # a footprint a building
        self.assertIn(">Front building", P)
        self.assertIn(">Rear building", P)
        words = " ".join(re.findall(r">([^<]+)</text>", P))      # the caption wraps: read the sheet's words in order
        self.assertIn("blue: the footprints of the two buildings, each named.", words)
        # a height row a building, and the coverage read on both footprints
        self.assertIn("Height, front building", P)
        self.assertIn("Height, rear building", P)
        foot = sum(b["plate_area_m2"] for b in blds)
        self.assertIn(f"{foot / m['lot']['area_m2'] * 100:.0f}% ({foot:,.0f} m², 2 buildings)", P)
        # the same sheet with the editor on the rear building
        R = layout.sheets(plans(opt, ledger, m, building="rear"), SITE, m, ledger)["site-plan"]
        self.assertEqual(R.count('fill-opacity="0.55"'), 2)
        # one building: one footprint and one height row, as before
        one, led1, m1 = scheme({"scheme": "single"})
        S1 = layout.sheets(plans(one, led1, m1), SITE, m1, led1)["site-plan"]
        self.assertEqual(S1.count('fill-opacity="0.55"'), 1)
        self.assertNotIn("Height, ", S1)
        words1 = " ".join(re.findall(r">([^<]+)</text>", S1))
        self.assertIn("blue: the footprint", words1)
        self.assertNotIn("footprints", words1)

    def test_an_option_with_one_plain_building_is_laid_out_as_before(self):
        opt, ledger, m = scheme({"scheme": "single"})
        plain = {k: v for k, v in opt.items() if k not in ("massing", "r11")}
        led = evaluate(SITE, plain, ON)
        L = layout.solve(SITE, plain, led, massing.build(SITE, plain, led))
        self.assertNotIn("buildings", L)
        self.assertNotIn("building", L)


if __name__ == "__main__":
    unittest.main()
