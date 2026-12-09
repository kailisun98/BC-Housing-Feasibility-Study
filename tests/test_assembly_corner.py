"""A corner the first lot does not see, and the lane behind an assembly (8 Dec 2026).

Kai pressed two lots addressed on one street and the corner lot addressed on the cross street, the corner lot last. The
assembly took its street and context from the first lot, an interior lot with no cross street, so no corner was seen:
the merged lot read 37.2 m along the address street by 15.2 m deep, and R1-1 refused a multiplex on its 30.4 m minimum
site depth (s.3.1.2.4(b)). Kai: the address street stays the main frontage, the cross street is the second street
frontage, and the lane runs past the far end. The yards were then read from the cross street, the shorter street side
(the 20 Nov corner rule). Later the same day Kai made the long side the default front, with the shorter one kept as a
choice ("make it default but keep it as a choice"): R1-1 reads the back, by the neighbours, as a side yard and waives
its minimum site depth there (limits.r11_back_as_side). The lots here are invented (made-up streets, round figures),
laid out as that block was.
"""

from __future__ import annotations

import copy
import math
import unittest
from datetime import date

from ffm import assembly, suggest
from ffm.checks import lot_as_fronted

ON = date(2026, 12, 8)
LAT0, LON0 = 49.28, -123.085
K_LAT, K_LON = 110540.0, 111320.0 * math.cos(math.radians(LAT0))     # as boundary._context_frame
CITY = "City of Vancouver Open Data: public streets, lanes, building footprints 2009, public trees"


def _ll(x: float, y: float) -> list[float]:
    """A point x m east and y m north of the block's origin, as [lon, lat]."""
    return [LON0 + x / K_LON, LAT0 + y / K_LAT]


def _ring(x0: float, x1: float, y0: float = 0.0, y1: float = 15.2) -> list[list[float]]:
    return [_ll(x0, y0), _ll(x1, y0), _ll(x1, y1), _ll(x0, y1)]


# the block: Alder St runs east-west 10 m south of the lots, Birch St north-south 10 m east of the corner lot, and an
# unnamed lane north-south 2.5 m past the west end of the three lots (so behind them as fronted from Birch St)
ROADS = [
    {"id": 1, "name": "Alder St", "highway": "residential", "width_m": 11.0, "points": [[-60.0, -10.0], [47.2, -10.0], [110.0, -10.0]]},
    {"id": 2, "name": "Birch St", "highway": "residential", "width_m": 11.0, "points": [[47.2, -70.0], [47.2, -10.0], [47.2, 90.0]]},
    {"id": 3, "name": None, "highway": "service", "width_m": 5.0, "points": [[-2.5, -10.0], [-2.5, 90.0]]},
]


def _lot(address: str, x0: float, x1: float, street: dict, site_id: str) -> dict:
    """A lot from x0 to x1 m east, 15.2 m north of Alder St's line, with its context as a lookup frames it: x along its
    own street, the lot above it, the origin at its front-left corner."""
    on_alder = street["name"] == "Alder St"
    W, D = (round(x1 - x0, 2), 15.2) if on_alder else (15.2, round(x1 - x0, 2))
    cx, cy = (x0 + x1) / 2, 7.6
    if on_alder:      # x east, y north, the origin at (x0, 0)
        to_lot, bearing, cross = (lambda X, Y: [X - x0, Y]), 90.0, None
    else:             # fronted on Birch St to the east: x north, y west, the origin at (x1, 0)
        to_lot, bearing, cross = (lambda X, Y: [Y, x1 - X]), 0.0, {"name": "Alder St", "side": "left"}
    lon, lat = _ll(cx, cy)
    return {"id": address.lower().replace(" ", "-"), "address": f"{address}, Vancouver, BC", "municipality": "City of Vancouver",
            "zoning_district": "RT-3", "frontage_m": W, "depth_m": D, "context": {"street": {"name": street["name"]}},
            "parcel": {"polygon_lonlat": _ring(x0, x1), "site_id": site_id, "street": street},
            "osm": {"source": CITY, "center": {"lat": lat, "lon": lon},
                    "frame": {"x_axis_bearing_deg": bearing, "front_street": street["name"], "snapped_m": {"x": 0.0, "y": 0.0, "cross_street": cross}},
                    "roads": [{**r, "points": [to_lot(X, Y) for X, Y in r["points"]]} for r in ROADS], "buildings": [], "trees": []}}


ALDER = {"name": "Alder St", "bearing_deg": 0.0}
BIRCH = {"name": "Birch St", "bearing_deg": 90.0, "cross_street": {"name": "Alder St", "bearing_deg": 0.0}}


def lots():
    """Two interior lots on Alder St, then the corner lot addressed on Birch St (12.4 m along Alder each, 15.2 m deep)."""
    return [_lot("10 Alder St", 0.0, 12.4, dict(ALDER), "1"),
            _lot("20 Alder St", 12.4, 24.8, dict(ALDER), "2"),
            _lot("90 Birch St", 24.8, 37.2, copy.deepcopy(BIRCH), "3")]


class TheCornerFromAnyLot(unittest.TestCase):
    def test_the_corner_lot_pressed_last_still_makes_a_corner_assembly(self):
        s = assembly.assemble_sites(lots())
        self.assertAlmostEqual(s["frontage_m"], 37.2, delta=0.2)      # the address frontage stays along Alder St
        self.assertEqual(s["parcel"]["street"]["name"], "Alder St")
        self.assertEqual(s["parcel"]["street"]["cross_street"]["name"], "Birch St")
        self.assertNotIn("front_face", s)                             # fronted on the long side, not turned
        self.assertEqual(s["front_street"], "Alder St")
        self.assertEqual(s["osm"]["frame"]["snapped_m"]["cross_street"], {"name": "Birch St", "side": "right"})
        W, D = lot_as_fronted(s)
        self.assertAlmostEqual(W, 37.2, delta=0.3)
        self.assertAlmostEqual(D, 15.2, delta=0.3)
        self.assertIn("Birch St, the shorter street side, can be chosen as the front instead", s["notes"])
        # the choice kept: fronted on Birch St, the lot turns to it
        W, D = lot_as_fronted(dict(s, front_face={"street": "Birch St"}, front_street="Birch St"))
        self.assertAlmostEqual(W, 15.2, delta=0.3)
        self.assertAlmostEqual(D, 37.2, delta=0.3)

    def test_the_input_lots_are_not_changed(self):
        given = lots()
        before = copy.deepcopy(given)
        assembly.assemble_sites(given)
        self.assertEqual(given, before)

    def test_the_lane_past_the_far_end_is_behind_the_lots_only_when_fronted_from_the_cross_street(self):
        s = assembly.assemble_sites(lots())
        lane = s["suggested"]["context.lane_behind"]
        self.assertIs(lane["value"], False)                           # fronted on Alder St, the lane runs along an end
        self.assertNotIn("lane_behind", s.get("context") or {})        # offered, never applied
        behind = assembly._lane_behind(dict(s, front_face={"street": "Birch St"}))
        self.assertAlmostEqual(behind["to_centre_line_m"], 2.5, delta=0.3)

    def test_the_street_most_lots_are_on_is_the_main_frontage_in_any_order(self):
        # 8 Dec 2026, Kai: pressing the corner lot first had made its own street the address frontage
        L = lots()
        for order in ([2, 0, 1], [0, 2, 1], [1, 2, 0], [2, 1, 0]):
            s = assembly.assemble_sites([L[i] for i in order])
            self.assertEqual(s["parcel"]["street"]["name"], "Alder St", order)
            self.assertAlmostEqual(s["frontage_m"], 37.2, delta=0.2)
            self.assertEqual(s["front_street"], "Alder St", order)
            self.assertNotIn("front_face", s)
            W, D = lot_as_fronted(s)
            self.assertAlmostEqual(W, 37.2, delta=0.3)
            self.assertAlmostEqual(D, 15.2, delta=0.3)
            self.assertIn("Birch St, the shorter street side, can be chosen", s["notes"], order)
            # the lots on the main street are named first, in the order pressed
            self.assertTrue(s["address"].endswith("and 90 Birch St, Vancouver, BC"), s["address"])
            self.assertEqual([x["street"] for x in s["assembly"]["lots"]], ["Alder St", "Alder St", "Birch St"])

    def test_on_a_tie_the_first_lot_pressed_leads(self):
        L = lots()
        s = assembly.assemble_sites([L[2], L[1]])                      # one lot on each street
        self.assertEqual(s["parcel"]["street"]["name"], "Birch St")
        s = assembly.assemble_sites([L[1], L[2]])
        self.assertEqual(s["parcel"]["street"]["name"], "Alder St")

    def test_a_lot_joining_an_assembly_counts_the_assemblys_own_lots(self):
        L = lots()
        two = assembly.assemble_sites([L[2], L[1]])                    # a tie: the corner lot pressed first leads
        self.assertEqual(two["parcel"]["street"]["name"], "Birch St")
        three = assembly.assemble_sites([two, L[0]])                  # now two lots of three are on Alder St
        self.assertEqual(three["parcel"]["street"]["name"], "Alder St")
        self.assertEqual(three["front_street"], "Alder St")
        self.assertNotIn("front_face", three)
        self.assertAlmostEqual(three["site_area_m2"], assembly.assemble_sites(lots())["site_area_m2"], delta=0.5)

    def test_two_interior_lots_are_no_corner_and_have_no_lane_behind(self):
        s = assembly.assemble_sites(lots()[:2])
        self.assertNotIn("front_face", s)
        self.assertNotIn("cross_street", s["parcel"]["street"])
        lane = s["suggested"]["context.lane_behind"]
        self.assertIs(lane["value"], False)                           # the lane runs along the side, not behind
        self.assertIn("City's lanes show none", lane["why"])

    def test_a_street_behind_the_lots_is_not_a_corner(self):
        L = lots()
        # the third lot named on a street that runs behind the block, not along an end of it
        L[2]["parcel"]["street"] = {"name": "Cedar St", "bearing_deg": 0.0}
        L[0]["osm"]["roads"].append({"id": 4, "name": "Cedar St", "highway": "residential", "width_m": 11.0,
                                     "points": [[-60.0, 25.2], [110.0, 25.2]]})
        s = assembly.assemble_sites(L)
        self.assertNotIn("front_face", s)
        self.assertNotIn("cross_street", s["parcel"]["street"])

    def test_r1_1_offers_a_multiplex_on_the_default_front(self):
        # fronted on Alder St, 15.2 m deep: R1-1 reads the back as a side yard and waives its 30.4 m minimum site depth
        s = assembly.assemble_sites(lots())
        site = dict(s, tested_district="R1-1")
        D = suggest.read_design(site, ON, {"tenure": "secured_market_rental"})["design"]
        self.assertNotIn("reason", D)
        self.assertEqual(D["r11"]["form"]["status"], "ok")
        self.assertTrue(D["storeys"])
        self.assertTrue(D["r11_notes"][0].startswith("Fronted on Alder St, the lot's long side"))
        self.assertEqual(next(y["value"] for y in D["yards"] if y["key"] == "rear"), 1.2)
        # a lane said to run behind takes away only the lane note
        with_lane = dict(site, context={**(s.get("context") or {}), "lane_behind": True})
        notes = suggest.read_design(with_lane, ON, {"tenure": "secured_market_rental"})["design"]["r11_notes"]
        self.assertFalse([n for n in notes if "a lane" in n])

    def test_rt_3_leaves_no_plate_on_the_default_front_and_the_cross_street_mends_it(self):
        s = assembly.assemble_sites(lots())
        self.assertEqual(suggest.read_design(s, ON, {"tenure": "secured_market_rental"})["design"]["reason"], "no_plate")
        on_birch = dict(s, front_face={"street": "Birch St"}, front_street="Birch St")
        self.assertTrue(suggest.read_design(on_birch, ON, {"tenure": "secured_market_rental"})["design"]["storeys"])


if __name__ == "__main__":
    unittest.main()
