"""Every bedroom and the living room on a window wall (8 Dec 2026, Kai: "the floorplans seem too narrow for the two and
three bedrooms. Each bedroom would require window space as does the living room."). The rooms' widths are read from
dimensions.com's layouts (ffm/rooms.py, declared placeholders); a home's window wall is every side it has on the outside
of the plate or on a cut-out, so a corner home counts both faces and a through home both ends. On invented lots: a
double-loaded apartment, a tower slab, a point tower, ground-oriented homes, and a plan edited by hand.
Run: python -m unittest tests.test_window_wall"""

import re
import unittest
from collections import Counter
from unittest import mock
from datetime import date
from pathlib import Path

from ffm import layout, massing, rooms, suggest
from ffm.engine import evaluate, load_json

ROOT = Path(__file__).resolve().parent.parent
ON = date(2026, 12, 8)
PROGRAMS = ["bch.chf.eligibility", "bc.bcbuilds.eligibility"]
# an invented C-2 lot by a bus exchange (no real address)
LOT = {"id": "window-wall-test", "address": "an invented C-2 lot", "zoning_district": "C-2", "site_area_m2": 2174.9,
       "frontage_m": 58.5, "depth_m": 37.2, "in_transit_oriented_area": True, "toa_tier": 4, "owner_type": "municipality",
       "has_water_and_sewer": True, "context": {"street": {"name": "An Invented St"}}}
# an invented R1-1 lot for ground-oriented homes
GO_LOT = {"id": "go-window-test", "address": "an invented R1-1 lot", "zoning_district": "R1-1", "site_area_m2": 556.3,
          "frontage_m": 15.2, "depth_m": 36.6, "has_water_and_sewer": True}
READY = load_json(ROOT / "options" / "998-e-19th-ave-what-if-funder-ready.json")


def run(site, option):
    L = evaluate(site, option, ON)
    m = massing.build(site, option, L)
    return L, m, layout.solve(site, option, L, m)


def homes(lay):
    """Every home with its window wall, as `proportions` reads it: a home over several floors summed over them."""
    p = lay["plate"]
    out: dict = {}
    for fl in lay["floors"]:
        voids = [v for v in fl["zones"] if v["block"] == "void"]
        for z in fl["zones"]:
            if z["block"] not in layout.UNIT_KEYS or not (z.get("unit") or z.get("home") is not None):
                continue
            ww = layout.window_walls(z, p["x"], p["y"], p["width_m"], p["depth_m"], voids, p.get("blank_sides") or ())
            key = ("home", z["home"]) if z.get("home") is not None else (fl["level"], z["x"], z["y"])
            h = out.setdefault(key, {"unit": z["block"], "m": 0.0, "faces": 0})
            h["m"] += ww["m"]
            h["faces"] = max(h["faces"], len(ww["faces"]))
    return list(out.values())


class TheRooms(unittest.TestCase):
    def test_each_homes_window_wall_is_its_rooms_side_by_side_with_their_walls(self):
        for unit, keys in rooms.UNIT_ROOMS.items():
            want = sum(rooms.ROOMS[k]["width_m"] for k in keys) + rooms.ROOM_WALL_M * len(keys)
            self.assertAlmostEqual(rooms.FRONTAGE_M[unit], round(want, 2), places=2, msg=unit)
        # a two-bedroom: a living room, a primary bedroom and a bedroom; a three-bedroom one bedroom more
        self.assertEqual(rooms.UNIT_ROOMS["two_bed"], ("living", "primary", "bedroom"))
        self.assertEqual(len(rooms.UNIT_ROOMS["three_bed_plus"]), 4)
        self.assertGreater(rooms.FRONTAGE_M["three_bed_plus"], rooms.FRONTAGE_M["two_bed"])
        self.assertEqual(layout.UNIT_WINDOW_M, rooms.FRONTAGE_M)

    def test_every_figure_says_where_it_came_from(self):
        rec = rooms.record()
        self.assertIn("dimensions.com", rec["url"])
        self.assertEqual(rec["read_on"], "2026-12-08")
        self.assertIn("placeholder", rec["note"])
        for k, r in rooms.ROOMS.items():
            self.assertTrue(r["basis"] and r["url"].startswith("https://www.dimensions.com/"), k)

    def test_the_least_width_of_a_home_on_one_face_is_its_rooms(self):
        for k in layout.UNIT_MIN_WIDTH_M:
            self.assertEqual(layout.unit_min_width(k), round(max(layout.UNIT_MIN_WIDTH_M[k], layout.UNIT_WINDOW_M[k]), 2))
        self.assertEqual(layout.unit_min_width("two_bed"), 9.45)
        self.assertEqual(layout.unit_min_width("studio"), 4.0)      # a studio's living room fits its type's width

    def test_a_corner_counts_both_faces_and_a_cut_out_counts_its_edge(self):
        # a 30 × 20 m plate, a home 8 × 9 m at the front-left corner, one in the middle of the front, one behind a step
        corner = {"x": 0.0, "y": 0.0, "w": 8.0, "d": 9.0}
        mid = {"x": 12.0, "y": 0.0, "w": 8.0, "d": 9.0}
        behind = {"x": 12.0, "y": 3.0, "w": 8.0, "d": 6.0}
        self.assertEqual(layout.window_walls(corner, 0, 0, 30, 20)["m"], 17.0)
        self.assertEqual(layout.window_walls(corner, 0, 0, 30, 20, blank=["left"])["m"], 8.0)     # a party wall takes no windows
        self.assertEqual(layout.window_walls(mid, 0, 0, 30, 20)["m"], 8.0)
        step = [{"x": 0.0, "y": 0.0, "w": 30.0, "d": 3.0, "block": "void"}]
        self.assertEqual(layout.window_walls(behind, 0, 0, 30, 20, step)["m"], 8.0)
        self.assertEqual(layout.window_walls(behind, 0, 0, 30, 20)["m"], 0.0)
        through = {"x": 5.0, "y": 0.0, "w": 5.0, "d": 20.0}
        self.assertEqual(sorted(layout.window_walls(through, 0, 0, 30, 20)["faces"]), ["front", "rear"])


class AnApartment(unittest.TestCase):
    """A six-storey double-loaded apartment derived for the invented lot."""

    @classmethod
    def setUpClass(cls):
        cls.o = suggest.suggest(LOT, PROGRAMS, ON, "funder-ready", fixed={"storeys": 6, "height_m": 19.8})["option"]
        cls.L, cls.m, cls.lay = run(LOT, cls.o)

    def test_every_home_has_window_wall_for_its_living_room_and_bedrooms(self):
        self.assertEqual(self.lay["plate"]["arrangement"], "double")
        self.assertEqual(self.lay["proportions"]["short_window_units"], 0)
        for h in homes(self.lay):
            self.assertGreaterEqual(h["m"] + 0.05, layout.UNIT_WINDOW_M[h["unit"]], h)

    def test_the_suggestion_derives_only_homes_the_plans_place(self):
        self.assertEqual(self.lay["units_placed"], sum(self.o["units"].values()))
        self.assertEqual(self.lay["shortfall"], [])

    def test_the_family_homes_take_the_corners(self):
        threes = [h for h in homes(self.lay) if h["unit"] == "three_bed_plus"]
        self.assertTrue(threes)
        # 9 Dec 2026: a stair stands at each end of the corridor on the lane side, so a floor has the street side's two
        # corners only, and the six family homes go to the lowest floors first (five on the ground floor, where the
        # entry takes a corner). So: a family home on a corner where one is free on its floor, and every family home
        # its whole window wall, on a corner or on one face.
        corners = [h for h in homes(self.lay) if h["faces"] >= 2]
        self.assertTrue(any(h["unit"] == "three_bed_plus" for h in corners), Counter(h["unit"] for h in corners))
        self.assertTrue(all(h["m"] + 0.05 >= layout.UNIT_WINDOW_M["three_bed_plus"] for h in threes))

    def test_the_program_says_each_types_window_wall_and_rooms(self):
        two = next(b for b in self.lay["program"] if b["key"] == "two_bed")
        self.assertEqual((two["min_width_m"], two["base_width_m"], two["window_m"]), (9.45, 7.5, 9.45))
        self.assertIn("a primary bedroom 3.05 m", two["rooms"])
        a = next(a for a in self.lay["assumptions"] if a["key"] == "window_wall_m")
        self.assertEqual(a["value"]["two_bed"], 9.45)


class ATower(unittest.TestCase):
    """A 19-storey slab on the invented lot: its plate as deep as its homes want, not a fixed 21 m."""

    @classmethod
    def setUpClass(cls):
        cls.o = suggest.suggest(LOT, PROGRAMS, ON, "funder-ready", fixed={"storeys": 19, "height_m": 61.6, "gfa_m2": 13071})["option"]
        cls.L, cls.m, cls.lay = run(LOT, cls.o)

    def test_the_slab_is_as_deep_as_its_homes_want(self):
        slab = layout.program_slab_m(self.o, self.L)
        self.assertTrue(massing.PLATE_MIN_DEPTH_M < slab < massing.PLATE_TOWER_DEPTH_M, slab)
        self.assertEqual(self.m["masses"][0]["plate_depth_m"], massing.tower_depth(slab))
        self.assertTrue(any("tower slab" in d for d in self.m["masses"][0]["derived_from"]))
        self.assertEqual(self.lay["proportions"]["short_window_units"], 0)
        self.assertEqual(self.lay["units_placed"], sum(self.o["units"].values()))

    def test_it_holds_more_homes_than_a_21_m_plate_of_the_same_area(self):
        # the same derivation with the tower kept at 21 m: its homes run longer along the face for their rooms' windows,
        # so fewer fit (124 against 132 when this was written)
        with mock.patch.object(massing, "tower_depth", lambda slab: massing.PLATE_TOWER_DEPTH_M):
            o21 = suggest.suggest(LOT, PROGRAMS, ON, "funder-ready", fixed={"storeys": 19, "height_m": 61.6, "gfa_m2": 13071})["option"]
            _, m21, lay21 = run(LOT, o21)
        self.assertEqual(m21["masses"][0]["plate_depth_m"], 21.0)
        self.assertEqual(lay21["units_placed"], sum(o21["units"].values()))
        self.assertGreater(sum(self.o["units"].values()), sum(o21["units"].values()))


class APointTower(unittest.TestCase):
    """A compact 19-storey plate laid out round its core: the family homes on the corners, lit on two faces."""

    @classmethod
    def setUpClass(cls):
        base = suggest.suggest(LOT, PROGRAMS, ON, "funder-ready", fixed={"storeys": 19, "height_m": 61.6, "gfa_m2": round(25 * 21.0 * 19)})["option"]
        cls.o = dict(base, units={k: v + (10 if k == "studio" else 0) for k, v in base["units"].items()})
        cls.L, cls.m, cls.lay = run(LOT, cls.o)

    def test_every_family_home_is_on_a_corner_and_every_home_has_its_window_wall(self):
        self.assertEqual(self.lay["plate"]["arrangement"], "point")
        self.assertEqual(self.lay["units_placed"], sum(self.o["units"].values()))
        hs = homes(self.lay)
        for h in hs:
            self.assertGreaterEqual(h["m"] + 0.05, layout.UNIT_WINDOW_M[h["unit"]], h)
        fam = [h for h in hs if h["unit"] in ("two_bed", "three_bed_plus")]
        self.assertTrue(fam)
        self.assertTrue(all(h["faces"] >= 2 for h in fam))


def go(units, storeys, gfa, h):
    return dict(READY, building_type="ground_oriented", storeys=storeys, height_m=h, gfa_m2=gfa, residential_gfa_m2=gfa, non_residential_gfa_m2=0,
                units=dict({"studio": 0, "one_bed": 0, "two_bed": 0, "three_bed_plus": 0}, **units), rent_tiers_units=None, accessible_units=0,
                rezoning_path=None, approval_route="development_permit")


class GroundOrientedHomes(unittest.TestCase):
    def test_a_townhouses_rooms_have_their_window_wall_over_its_floors(self):
        _, _, lay = run(GO_LOT, go({"one_bed": 4, "two_bed": 4}, 4, 1000, 13.2))
        self.assertEqual(lay["plate"]["arrangement"], "ground_oriented")
        self.assertEqual(lay["units_placed"], 8)
        self.assertEqual(lay["proportions"]["short_window_units"], 0)
        for h in homes(lay):
            self.assertGreaterEqual(h["m"] + 0.05, layout.UNIT_WINDOW_M[h["unit"]], h)

    def test_a_home_on_one_floor_with_one_face_is_as_wide_as_its_rooms(self):
        # one row, a single storey: each home has its street face and the yard behind, and is as wide as half its rooms
        _, _, lay = run(GO_LOT, go({"two_bed": 1}, 1, 90, 4.0))
        z = next(z for z in lay["floors"][0]["zones"] if z.get("unit"))
        self.assertGreaterEqual(z["w"] + 0.01, layout.UNIT_WINDOW_M["two_bed"] / 2)
        self.assertEqual(lay["proportions"]["short_window_units"], 0)


class APlanEditedByHand(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.o = suggest.suggest(LOT, PROGRAMS, ON, "funder-ready", fixed={"storeys": 6, "height_m": 19.8})["option"]
        cls.L, cls.m, cls.lay = run(LOT, cls.o)
        cls.zones = layout.zones_of(cls.lay)

    def test_the_solvers_own_plan_has_nothing_to_fix(self):
        again = layout.place_zones(LOT, self.o, self.L, self.m, self.zones)
        self.assertNotIn("window", [g["kind"] for g in again["geometry"]])

    def test_a_home_drawn_without_window_wall_for_its_bedrooms_is_a_problem_to_fix(self):
        p = self.lay["plate"]
        z = {k: [dict(u) for u in v] for k, v in self.zones.items()}
        # a two-bedroom on one face, drawn 8 m wide: wide enough for its type, too narrow for its living room and bedrooms
        two = next(u for u in z["2"] if u["block"] == "two_bed" and len(layout.window_walls(u, p["x"], p["y"], p["width_m"], p["depth_m"])["faces"]) == 1)
        two["w"] = 8.0
        hand = layout.place_zones(LOT, self.o, self.L, self.m, z)
        win = [g for g in hand["geometry"] if g["kind"] == "window"]
        self.assertEqual(len(win), 1, hand["geometry"])
        self.assertEqual((win[0]["level"], win[0]["x"], win[0]["y"]), (2, two["x"], two["y"]))
        self.assertIn("8.0 m of window wall, under the 9.45 m its living room and bedrooms need", win[0]["note"])
        self.assertIn("a primary bedroom 3.05 m", win[0]["note"])
        self.assertNotIn("narrow", [g["kind"] for g in hand["geometry"]])
        self.assertEqual(hand["proportions"]["short_window"][0]["need_m"], 9.45)
        self.assertTrue(any("window wall" in w for w in hand["warnings"]))

    def test_a_corner_home_may_be_narrower_on_its_main_face(self):
        p = self.lay["plate"]
        z = {k: [dict(u) for u in v] for k, v in self.zones.items()}
        three = next(u for u in z["1"] if u["block"] == "three_bed_plus"
                     and len(layout.window_walls(u, p["x"], p["y"], p["width_m"], p["depth_m"], blank=p.get("blank_sides") or ())["faces"]) >= 2)
        self.assertLess(three["w"], layout.UNIT_WINDOW_M["three_bed_plus"])       # under its rooms' width on one face
        hand = layout.place_zones(LOT, self.o, self.L, self.m, z)
        self.assertNotIn("window", [g["kind"] for g in hand["geometry"]])


class ThePageReadsTheEngine(unittest.TestCase):
    def test_the_block_editors_depth_ratio_is_the_engines(self):
        js = (ROOT / "ffm" / "ui" / "editors" / "blocks.js").read_text(encoding="utf-8")
        self.assertEqual(float(re.search(r"const DEPTH_RATIO = ([\d.]+);", js).group(1)), layout.UNIT_DEPTH_RATIO_MAX)
        # its home widths are the program's (min_width_m, from the engine), and a home short of window wall is the
        # engine's own reading (proportions.short_window), never worked out in the page
        self.assertIn("short_window", js)
        self.assertNotRegex(js, r"9\.45|12\.51|FRONTAGE")


if __name__ == "__main__":
    unittest.main()
