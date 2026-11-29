"""The streets and the lane along a lot, as the architect sets them (`site.lot_edges`, 26 Nov 2026, Kai: "allow
architects to set multiple primary full street frontages and define lane location"). On 183 E Georgia St, a corner lot
on E Georgia St and Main St with a lane behind, none of the three needs a setback; before, Main St was read as a side
yard and the lane as whatever faced away from the front. A street is a full frontage and takes the front setback; the
lane takes the lane setback, else the rear one; a side nobody named keeps the setback its position gives."""

import unittest

from ffm import boundary, checks, massing, suggest

LEDGER = {"results": [], "run": {"as_of": "2026-11-26", "stamp": {"stamp": "test"}}}
# 183 E Georgia St as the lookup found it: 36.5 m along E Georgia, 40.2 m deep, Main St on the right
CORNER = {"id": "corner", "zoning_district": "CD-1 (553)", "site_area_m2": 1467.3, "frontage_m": 36.5, "depth_m": 40.2}
DRAWN = dict(CORNER, boundary_m=[[0, 0], [36.5, 0], [36.5, 40.2], [0, 40.2]])


def build(site, sb):
    return massing.build(site, {"id": "o", "storeys": 6, "gfa_m2": 6000, "floor_to_floor_m": 3.3, "setbacks_m": sb}, LEDGER)


class Roles(unittest.TestCase):
    def test_nothing_set_reads_as_before(self):
        self.assertIsNone(boundary.edge_roles(CORNER))
        self.assertIsNone(boundary.edge_roles(dict(CORNER, lot_edges={"left": None, "rear": ""})))
        self.assertEqual(boundary.side_yards({"front": 3.7, "rear": 6.0, "side": 3.0}),
                         {"front": 3.7, "rear": 6.0, "left": 3.0, "right": 3.0})

    def test_sides_and_numbered_edges(self):
        r = boundary.edge_roles(dict(CORNER, lot_edges={"right": "street", "rear": "lane"}))
        self.assertEqual(r["sides"], {"front": "street", "rear": "lane", "left": None, "right": "street"})
        self.assertEqual(r["roles"], [None, "street", "lane", None])     # edges 0 front, 1 right, 2 rear, 3 left
        self.assertEqual(r["problems"], [])
        # an edge named by its number wins over its side
        r = boundary.edge_roles(dict(CORNER, lot_edges={"rear": "lane", "2": "street"}))
        self.assertEqual(r["sides"]["rear"], "street")

    def test_what_cannot_be_read_is_said_not_raised(self):
        r = boundary.edge_roles(dict(CORNER, lot_edges={"right": "alley", "9": "street", "top": "lane", "front": "lane"}))
        self.assertEqual(len(r["problems"]), 4)
        self.assertEqual(r["sides"]["front"], "street")                    # the front is always a street
        self.assertIsNone(r["sides"]["right"])

    def test_the_yard_each_edge_takes(self):
        sb = {"front": 0, "rear": 6.0, "side": 3.0}
        self.assertEqual(boundary.yard_for("side", "street", sb), 0)
        self.assertEqual(boundary.yard_for("rear", "lane", sb), 6.0)        # no lane setback: the rear's
        self.assertEqual(boundary.yard_for("side", "lane", dict(sb, lane=1.0)), 1.0)
        self.assertEqual(boundary.yard_for("side", "neighbour", sb), 3.0)


class Envelope(unittest.TestCase):
    """The plate box on 183 E Georgia St with no setback on either street or the lane, 3 m beside the neighbour."""

    SB = {"front": 0, "rear": 0, "side": 3.0}
    EDGES = {"right": "street", "rear": "lane", "left": "neighbour"}

    def test_a_plain_lot(self):
        before = build(CORNER, self.SB)["envelope"]
        self.assertAlmostEqual(before["width_m"], 30.5, places=2)          # 3 m off Main St as well, as before
        env = build(dict(CORNER, lot_edges=self.EDGES), self.SB)["envelope"]
        self.assertAlmostEqual(env["width_m"], 33.5, places=2)
        self.assertAlmostEqual(env["depth_m"], 40.2, places=2)
        self.assertEqual(env["polygon"][0][0], 3.0)                         # the neighbour's yard on the left only
        self.assertEqual(env["yards_m"], {"front": 0, "rear": 0, "left": 3.0, "right": 0})
        self.assertEqual(env["sides"]["right"], "street")

    def test_a_polygon_lot(self):
        before = build(DRAWN, self.SB)["envelope"]
        env = build(dict(DRAWN, lot_edges=self.EDGES), self.SB)["envelope"]
        self.assertAlmostEqual(before["box"]["w"], 30.5, delta=0.1)
        self.assertAlmostEqual(env["box"]["w"], 33.5, delta=0.1)
        self.assertAlmostEqual(max(p[0] for p in env["polygon"]), 36.5, places=1)    # the envelope runs to Main St

    def test_every_street_takes_the_front_setback(self):
        # a through lot with a street behind and placeholder yards: the rear street takes the 3.7 m front yard, not 6.0
        env = build(dict(CORNER, lot_edges={"rear": "street"}), {"front": 3.7, "rear": 6.0, "side": 3.0})["envelope"]
        self.assertAlmostEqual(env["depth_m"], 40.2 - 3.7 - 3.7, places=2)

    def test_the_lane_setback(self):
        sb = {"front": 3.7, "rear": 6.0, "side": 3.0, "lane": 1.0}
        env = build(dict(CORNER, lot_edges={"rear": "lane"}), sb)["envelope"]
        self.assertAlmostEqual(env["depth_m"], 40.2 - 3.7 - 1.0, places=2)
        env = build(dict(CORNER, lot_edges={"left": "lane"}), sb)["envelope"]       # a lane along a side
        self.assertAlmostEqual(env["width_m"], 36.5 - 1.0 - 3.0, places=2)
        self.assertAlmostEqual(env["depth_m"], 40.2 - 3.7 - 6.0, places=2)

    def test_sides_turn_with_the_front(self):
        # fronted on the right side, the lot is turned: 40.2 m along the new front, 36.5 m deep; its left is the old front
        site = dict(CORNER, front_face={"side": "right"}, lot_edges={"left": "street"})
        r = boundary.edge_roles(site)
        self.assertEqual(r["sides"]["left"], "street")
        m = build(site, {"front": 0, "rear": 0, "side": 3.0})
        self.assertAlmostEqual(m["lot"]["frontage_m"], 40.2, places=2)
        self.assertAlmostEqual(m["envelope"]["width_m"], 40.2 - 3.0, places=2)
        self.assertEqual(m["envelope"]["polygon"][0][0], 0)                 # the old front, now a street on the left

    def test_the_suggestions_plate_follows(self):
        plate = suggest._plate(dict(CORNER, lot_edges=self.EDGES), self.SB)
        self.assertAlmostEqual(plate["w"], 33.5, places=1)


class YardsCheck(unittest.TestCase):
    P = {"min_front_yard_m": 3.7, "min_rear_yard_m": 1.5, "min_side_yard_m": 1.5}

    def test_the_lane_behind(self):
        self.assertTrue(checks.lane_behind_of(dict(CORNER, lot_edges={"rear": "lane"})))
        self.assertFalse(checks.lane_behind_of(dict(CORNER, lot_edges={"left": "lane"}, context={"lane_behind": True})))
        self.assertFalse(checks.lane_behind_of(dict(CORNER, lot_edges={"rear": "neighbour"}, context={"lane_behind": True})))
        self.assertTrue(checks.lane_behind_of(dict(CORNER, lot_edges={"right": "street"}, context={"lane_behind": True})))
        self.assertIsNone(checks.lane_behind_of(CORNER))

    def test_a_street_side_is_held_to_the_front_and_says_so(self):
        site = dict(CORNER, lot_edges={"right": "street", "rear": "lane"})
        r = checks.district_setbacks(site, {"setbacks_m": {"front": 3.7, "rear": 1.5, "side": 1.5}}, self.P)
        self.assertEqual(r["status"], "pass")
        self.assertIn("Street frontages, each taking the front yard: the front and the right side.", r["finding"])
        self.assertIn("The lane, along the rear", r["finding"])
        self.assertEqual(r["values"]["lot_edges"]["right"], "street")

    def test_the_lane_under_its_minimum(self):
        site = dict(CORNER, lot_edges={"rear": "lane"})
        r = checks.district_setbacks(site, {"setbacks_m": {"front": 3.7, "rear": 1.5, "side": 1.5, "lane": 0.5}}, self.P)
        self.assertEqual(r["status"], "conditional")
        self.assertIn("rear, on the lane, 0.5 m against a 1.5 m minimum", r["finding"])

    def test_no_side_yard_is_tested_where_both_sides_are_streets(self):
        site = dict(CORNER, lot_edges={"left": "street", "right": "street"})
        r = checks.district_setbacks(site, {"setbacks_m": {"front": 3.7, "rear": 1.5, "side": 0}}, self.P)
        self.assertEqual(r["status"], "pass")

    def test_the_envelope_test_reads_the_yards_each_side_keeps(self):
        # a lot 12 m wide: two 3.6 m side yards leave 4.8 m, too little for a home; with the right side a street at a
        # 0 m front yard, 8.4 m
        narrow = {"frontage_m": 12.0, "depth_m": 30.0, "zoning_district": "X"}
        p = {"min_front_yard_m": 0.0, "min_rear_yard_m": 0.0, "min_side_yard_m": 3.6}
        sb = {"front": 0, "rear": 0, "side": 3.6}
        self.assertEqual(checks.district_setbacks(narrow, {"setbacks_m": sb}, p)["status"], "uncertain")
        r = checks.district_setbacks(dict(narrow, lot_edges={"right": "street"}), {"setbacks_m": sb}, p)
        self.assertEqual(r["status"], "pass")


class LanePlans(unittest.TestCase):
    """The plans put the core and the services on the lane side wherever the architect set the lane (26 Nov 2026, Kai:
    "yes" to it). Before, the plans took the lane to be behind the plate whatever the site said."""

    OPTION = {"id": "o", "name": "six storeys", "tenure": "social_housing", "storeys": 6, "height_m": 19.8, "gfa_m2": 5570, "floor_to_floor_m": 3.3,
              "units": {"studio": 7, "one_bed": 14, "two_bed": 11, "three_bed_plus": 3}, "target_programs": [],
              "setbacks_m": {"front": 0, "rear": 2.9, "side": 2.9, "lane": 0}}
    # a lot deeper than it is wide, whose corridor runs across the plate from the street toward the rear
    DEEP = {"id": "deep", "zoning_district": "CD-1 (553)", "site_area_m2": 980.0, "frontage_m": 20.0, "depth_m": 49.0}
    DEEP_OPTION = {"id": "o", "name": "four storeys", "tenure": "social_housing", "storeys": 4, "height_m": 13.2, "gfa_m2": 3000, "floor_to_floor_m": 3.3,
                   "units": {"studio": 10, "one_bed": 14, "two_bed": 8, "three_bed_plus": 2}, "target_programs": [],
                   "setbacks_m": {"front": 0, "rear": 0, "side": 0}}

    def plan(self, site, option=None):
        from datetime import date
        from ffm import layout
        from ffm.engine import evaluate
        option = option or self.OPTION
        L0 = evaluate(site, option, date(2026, 11, 26))
        m = massing.build(site, option, L0)
        L = layout.solve(site, option, L0, m)
        ground = L["floors"][0]["zones"]
        check = {a["block"]: a for a in L["adjacencies"] if a.get("block") in ("services", "core")}
        return L, [z for z in ground if z["block"] == "core"], [z for z in ground if z["block"] == "services"], check

    def test_no_lane_set_is_as_before(self):
        L, cores, serv, check = self.plan(CORNER)
        self.assertNotIn("lane", L["plate"])
        self.assertTrue(all("lane" not in z and z["side"] == "rear" for z in serv))
        self.assertFalse(any(z.get("toward") for z in cores))
        self.assertEqual(check["services"]["note"], "on the ground floor, lane side")

    def test_the_lane_behind(self):
        L, cores, serv, check = self.plan(dict(CORNER, lot_edges={"right": "street", "rear": "lane"}))
        p = L["plate"]
        self.assertEqual(p["lane"], "rear")
        self.assertTrue(serv and all(z["lane"] and abs(z["y"] + z["d"] - (p["y"] + p["depth_m"])) < 0.05 for z in serv))
        main = max(cores, key=lambda z: z["w"])
        self.assertGreater(main["y"], p["y"] + p["unit_depth_m"] - 0.05)       # the core behind the corridor's street strip
        self.assertEqual(check["services"]["status"], "pass")
        self.assertEqual(check["services"]["note"], "on the ground floor, against the lane")

    def test_a_lane_at_either_end_of_the_corridor(self):
        for side in ("left", "right"):
            with self.subTest(side=side):
                L, cores, serv, check = self.plan(dict(CORNER, lot_edges={side: "lane"}))
                p = L["plate"]
                edge = p["x"] if side == "left" else p["x"] + p["width_m"]
                self.assertTrue(serv and all(z["lane"] for z in serv))
                self.assertTrue(any(abs((z["x"] if side == "left" else z["x"] + z["w"]) - edge) < 0.05 for z in serv))
                main = next(z for z in cores if z.get("toward") == "lane")       # the main core moved to that end
                centre = p["x"] + p["width_m"] / 2
                self.assertLess(main["x"] + main["w"] / 2, centre) if side == "left" else self.assertGreater(main["x"] + main["w"] / 2, centre)
                # the entry, and the amenity beside it, at the street's other end
                for z in L["floors"][0]["zones"]:
                    if z.get("entry") or z["block"] == "amenity":
                        self.assertGreater(z["x"] + z["w"] / 2, centre) if side == "left" else self.assertLess(z["x"] + z["w"] / 2, centre)
                self.assertEqual((L.get("egress") or {}).get("status"), "pass")
                self.assertIn("toward the lane", check["core"]["note"])
                self.assertTrue(any(f"plate's {side} side" in w for w in L["warnings"]))

    def test_the_corridor_across_the_plate(self):
        # the corridor runs from the street toward the rear, so the lane on a side runs along one of its two strips:
        # the core takes that strip and the services stand along it behind the core
        base, _, base_serv, _ = self.plan(self.DEEP, self.DEEP_OPTION)
        self.assertEqual(base["plate"].get("corridor"), "across")
        for side in ("left", "right"):
            with self.subTest(side=side):
                L, cores, serv, _ = self.plan(dict(self.DEEP, lot_edges={side: "lane"}), self.DEEP_OPTION)
                p = L["plate"]
                self.assertEqual(p.get("corridor"), "across")
                centre = p["x"] + p["width_m"] / 2
                for c in cores:
                    self.assertLess(c["x"] + c["w"] / 2, centre) if side == "left" else self.assertGreater(c["x"] + c["w"] / 2, centre)
                edge = p["x"] if side == "left" else p["x"] + p["width_m"]
                self.assertTrue(serv and all(z["lane"] for z in serv))
                self.assertTrue(all(abs((z["x"] if side == "left" else z["x"] + z["w"]) - edge) < 0.05 for z in serv))
                main = max(cores, key=lambda z: z["d"])
                self.assertGreaterEqual(min(z["y"] for z in serv), main["y"] + main["d"] - 0.05)    # behind the core, not by the entry


if __name__ == "__main__":
    unittest.main()
