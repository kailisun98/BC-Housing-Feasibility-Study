"""One exit stair outside, between two buildings (8 Dec 2026; ffm/stair_between.py, ffm/ui/homes-board.js). Kai: "for
cohousing, look at the precedent floorplan i put in allow the single exit stair be placed in between the buildings"
(Capitol Hill Urban Cohousing, Seattle: two wings either side of an open courtyard, one stair and the elevator in it,
an open walkway to the homes). A courtyard across the building makes every floor two buildings; the stair stands in it;
the exits read conditional under the Vancouver Building By-law's external single egress stair, never pass, and a floor
with its stairs inside reads as before."""

import json
import re
import unittest
from datetime import date
from pathlib import Path

from ffm import layout, massing, pages, stair_between as sb
from ffm.engine import evaluate, load_json

ROOT = Path(__file__).resolve().parent.parent
SITE = load_json(ROOT / "sites" / "998-e-19th-ave.json")
OPTION = load_json(ROOT / "options" / "998-e-19th-ave-what-if-funder-ready.json")
AS_OF = date(2026, 11, 3)
BOARD = (ROOT / "ffm" / "ui" / "homes-board.js").read_text(encoding="utf-8")


def in_strip(z: dict, g: dict) -> bool:
    return z["x"] < g["x"] + g["w"] - 0.05 and z["x"] + z["w"] > g["x"] + 0.05


class Engine(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.L = evaluate(SITE, OPTION, AS_OF)
        cls.m = massing.build(SITE, OPTION, cls.L)
        cls.solved = layout.solve(SITE, OPTION, cls.L, cls.m)
        cls.arr = sb.arrange(cls.solved)
        cls.lay = layout.place_zones(SITE, OPTION, cls.L, cls.m, cls.arr["zones"])

    def test_the_courtyard_makes_every_floor_two_buildings(self):
        g = sb.strip_of(self.lay["floors"])
        self.assertIsNotNone(g)
        for fl in self.lay["floors"]:
            here = [z for z in fl["zones"] if in_strip(z, g)]
            # nothing stands in the courtyard but the stair, the walkways and the open courtyard
            self.assertTrue(all(sb.is_outside(z) or z.get("open") or (z["block"] == "void" and z.get("name") == sb.COURTYARD) for z in here), fl["name"])
            self.assertEqual(sum(1 for z in here if sb.is_outside(z)), 1)
            # and it runs the building's full depth, from the street to the back
            run = sum(z["d"] for z in here if z.get("open") and abs(z["x"] - g["x"]) < 0.01) + g["d"]
            self.assertAlmostEqual(run, self.lay["plate"]["depth_m"], places=1)
        self.assertEqual(self.lay["geometry"], [])
        self.assertGreater(self.lay["totals"]["void_m2"], 0)          # the courtyard is not floor area

    def test_one_stair_outside_reads_conditional_never_pass(self):
        eg = self.lay["egress"]
        self.assertEqual(eg["status"], "conditional")
        for f in eg["floors"]:
            self.assertEqual((f["exits"], f["exits_required"]), (1, 1), f["name"])
            self.assertFalse(any("(3.4.2.1)" in n for n in f["notes"]))
            self.assertTrue(any("external single egress stair" in n for n in f["notes"]))
        self.assertIn("approved 10 Dec 2025", eg["summary"])
        src = eg["exterior_stair"]["source"]
        self.assertFalse(src["verified"])
        self.assertTrue(src["url"].startswith("https://vancouver.ca/"))

    def test_the_same_stair_inside_still_needs_two_exits(self):
        # without the by-law's stair outside, the one stair is short of the two 3.4.2.1 asks of these floors
        zs = json.loads(json.dumps(self.arr["zones"]))
        for row in zs.values():
            for z in row:
                if z.get("stairs") == "exterior":
                    del z["stairs"]
        inner = layout.place_zones(SITE, OPTION, self.L, self.m, zs)["egress"]
        self.assertEqual(inner["status"], "fail")
        self.assertNotIn("exterior_stair", inner)
        self.assertTrue(all(f["exits_required"] == 2 for f in inner["floors"]))
        # and a plan with its stairs inside is read as egress() always read it
        self.assertNotIn("exterior_stair", self.solved["egress"])
        self.assertNotIn("outside", self.solved["egress"]["summary"])

    def test_over_six_storeys_the_floors_still_need_two_exits(self):
        params = next(r for r in self.L["results"] if r["rule_id"] == "bcbc.exits")["values"]
        tall = dict(self.lay["plate"], storeys=7)
        eg = layout.egress(self.lay["floors"], tall, layout.blocks(OPTION, self.L), params, True)
        self.assertEqual(eg["status"], "fail")
        self.assertTrue(all(f["exits_required"] == 2 for f in eg["floors"]))
        self.assertTrue(any("at most 6 storeys" in n for f in eg["floors"] for n in f["notes"]))
        self.assertIn("at most 6", sb.fits(tall))

    def test_the_stair_holds_the_lifts_the_building_needs(self):
        need = sb.lifts_for(self.solved)
        self.assertEqual(need, 2)                                       # 88 homes on 5 storeys
        g = sb.strip_of(self.lay["floors"])
        self.assertEqual(g["lifts"], need)
        ground = self.lay["floors"][0]["zones"]
        core = next(z for z in ground if sb.is_outside(z))
        self.assertGreaterEqual(layout.lift_room(core, ground), need)
        self.assertEqual(core["label"], "Stair and 2 lifts, outside")
        lifts = next(i for i in self.lay["operability"]["items"] if i["key"] == "lifts")
        self.assertEqual(lifts["status"], "pass")

    def test_every_home_reaches_the_stair(self):
        for fl in self.lay["floors"]:
            route = sb.reached(fl["zones"])
            for u in (z for z in fl["zones"] if z.get("unit")):
                self.assertTrue(any(layout._touches(u, r) for r in route), f"{u['label']} on {fl['name']}")
        # the halls inside are kept, cut at the courtyard, and the notes say they are part of the way out
        g = sb.strip_of(self.lay["floors"])
        halls = [z for fl in self.lay["floors"] for z in fl["zones"] if z["block"] == "corridor" and not z.get("open")]
        self.assertTrue(halls)
        self.assertFalse(any(in_strip(z, g) for z in halls))
        self.assertTrue(any("hall inside" in n for f in self.lay["egress"]["floors"] for n in f["notes"]))

    def test_the_stair_moves_along_the_courtyard(self):
        p = self.solved["plate"]
        mid = sb.arrange(self.solved, at=p["y"] + 6.0)
        L2 = layout.place_zones(SITE, OPTION, self.L, self.m, mid["zones"])
        g = sb.strip_of(L2["floors"])
        self.assertAlmostEqual(g["y"], sb.stair_y(p, p["y"] + 6.0, g["d"]))
        self.assertLessEqual(abs(g["y"] - (p["y"] + 6.0)), 0.25)            # on the half metre
        self.assertEqual(sum(1 for z in L2["floors"][1]["zones"] if z.get("open")), 4)     # a walkway each side, before and past it
        self.assertEqual(L2["geometry"], [])
        self.assertEqual(L2["egress"]["status"], "conditional")
        # near an end it goes to the end: no walkway shorter than END_SNAP_M
        self.assertEqual(sb.stair_y(p, p["y"] + 1.0), round(p["y"], 2))
        self.assertEqual(sb.stair_y(p, "street"), round(p["y"], 2))

    def test_the_plan_round_trips_through_the_option(self):
        back = layout.zones_of(self.lay)
        core = next(z for z in back["2"] if z.get("stairs") == "exterior")
        self.assertEqual(core["lift"], 2)
        self.assertTrue(any(z.get("open") for z in back["2"]))
        again = layout.place_zones(SITE, OPTION, self.L, self.m, json.loads(json.dumps(back)))
        self.assertEqual(again["egress"], self.lay["egress"])
        self.assertEqual(again["units_placed"], self.lay["units_placed"])

    def test_what_stood_in_the_courtyard_is_set_aside(self):
        self.assertTrue(self.arr["aside"])
        self.assertLess(self.lay["units_placed"], self.solved["units_placed"])
        self.assertTrue(self.lay["shortfall"])

    def test_the_figures_are_listed_as_placeholders(self):
        keys = {a["key"] for a in self.lay["assumptions"]}
        self.assertTrue(set(sb.ASSUMPTIONS) <= keys)
        self.assertNotIn("exterior_single_stair", {a["key"] for a in self.solved["assumptions"]})

    def test_a_narrow_or_tall_building_is_refused_with_its_reason(self):
        self.assertIn("no room for a home", sb.fits({"x": 0, "y": 0, "width_m": 12, "depth_m": 20, "storeys": 3}))
        self.assertIsNone(sb.arrange({"plate": {"x": 0, "y": 0, "width_m": 12, "depth_m": 20, "storeys": 3}, "floors": [], "units_total": 6})["zones"])


class CourtyardStairMoves(unittest.TestCase):
    """The stair between a courtyard form's two buildings moves and turns (9 Dec 2026, Kai: "allow users to change and
    rotate location of exit stair"): option.massing.between's x_m, against and turned, as the homes board writes them."""
    FRONT = {"x": 1.0, "y": 5.0, "width_m": 14.0, "depth_m": 12.0}
    REAR = {"x": 1.0, "y": 25.0, "width_m": 14.0, "depth_m": 8.0}     # an 8 m courtyard
    SPEC = {"walk_m": 1.2, "landing_m": 1.2, "stair_l_m": 5.5, "stair_d_m": 2.4, "floor_to_floor_m": 3.0}

    def plan(self, **kw):
        return sb.courtyard_plan(self.FRONT, self.REAR, {**self.SPEC, **kw}, [1, 2], [1])

    def test_as_before_without_a_choice(self):
        r = self.plan()
        self.assertTrue(r["drawn"])
        self.assertEqual(r["against"], "front")
        self.assertEqual((r["stair"]["x"], r["stair"]["w"], r["stair"]["d"]), (5.25, 5.5, 2.4))
        self.assertNotIn("turned", r["stair"])

    def test_it_moves_along_the_faces_and_stays_between_them(self):
        self.assertEqual(self.plan(x_m=2.0)["stair"]["x"], 2.0)
        self.assertEqual(self.plan(x_m=40.0)["stair"]["x"], 15.0 - 5.5)     # held at the faces' end
        self.assertEqual(self.plan(x_m=-3.0)["stair"]["x"], 1.0)

    def test_it_goes_across_to_the_other_walkway_and_the_bridge_follows(self):
        r = self.plan(against="rear")
        self.assertEqual(r["against"], "rear")
        self.assertAlmostEqual(r["stair"]["y"] + r["stair"]["d"], 25.0 - 1.2)
        self.assertEqual(len(r["bridges"]), 1)
        self.assertAlmostEqual(r["bridges"][0]["y"], 17.0 + 1.2)        # from the front building's walkway

    def test_it_turns_where_the_courtyard_is_deep_enough(self):
        r = self.plan(turned=True)
        self.assertTrue(r["drawn"])
        self.assertEqual((r["stair"]["w"], r["stair"]["d"], r["stair"]["turned"]), (2.4, 5.5, True))
        # a courtyard too shallow for it turned (the form read again): it runs along the buildings again, and says so
        tight = sb.courtyard_plan(self.FRONT, {**self.REAR, "y": 23.1}, {**self.SPEC, "turned": True}, [1, 2], [1])
        self.assertTrue(tight["drawn"])
        self.assertNotIn("turned", tight["stair"])
        self.assertIn("no longer holds it so", tight["note"])

    def test_the_board_is_the_engines_twin(self):
        for word in ("function placeStair", "x_m: st.x", "against: B.between.against", "turned: !!st.turned", 'id="hb-turn"'):
            self.assertIn(word, BOARD)


class Page(unittest.TestCase):
    def test_the_board_uses_the_engines_figures(self):
        for name in ("GAP_M", "WALKWAY_M", "STAIR_D_M", "END_SNAP_M", "MAX_STOREYS", "HOME_MIN_M", "BAY_M", "SHAFT_M"):
            m = re.search(rf"\b{name} = ([\d.]+)", BOARD)
            self.assertIsNotNone(m, name)
            self.assertEqual(float(m.group(1)), float(getattr(sb, name)), name)
        self.assertIn(f'const COURTYARD = "{sb.COURTYARD}";', BOARD)

    def test_the_board_keeps_what_the_engine_reads(self):
        keep = re.search(r"const KEEP = \[([^\]]*)\]", BOARD).group(1)
        for k in ("stairs", "lift", "open", "name"):
            self.assertIn(f'"{k}"', keep)
        self.assertIn('stairs: "exterior"', BOARD)

    def test_it_is_the_cohousing_groups_choice(self):
        self.assertIn("archCoop() && !B.ground", BOARD)
        self.assertIn('data-hb-stair="between"', BOARD)
        self.assertIn("Capitol Hill Urban Cohousing", BOARD)

    def test_the_web_build_copies_the_module(self):
        self.assertIn("ffm/stair_between.py", pages.ENGINE_FILES)


if __name__ == "__main__":
    unittest.main()
