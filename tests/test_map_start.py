"""Stop 01's second way in (5 Dec 2026, Kai's proposal A): "An address | On the map" on the "Where is the site?" card.
The engine shapes the City's parcels round a point into lots to press (ffm.assembly.lots_near), both servers carry it
(/api/lots), and a pressed lot is read by its parcel id into the same "Is this the parcel?" card an address gives. The
address stays first. No network: the parcels are drawn here in metres and placed near Vancouver."""

import json
import os
import unittest
from pathlib import Path

from ffm import assembly, lookup, pages
from ffm.ui import server

ROOT = Path(__file__).resolve().parent.parent
UI = ROOT / "ffm" / "ui"
LAT0, LON0 = 49.25, -123.1
_P = lookup.project(LAT0, LON0)
M_LON, M_LAT = _P(LON0 + 1.0, LAT0 + 1.0)


def ll(x: float, y: float) -> list[float]:
    return [LON0 + x / M_LON, LAT0 + y / M_LAT]


def ring(x0, y0, x1, y1) -> list[list[float]]:
    pts = [ll(x0, y0), ll(x1, y0), ll(x1, y1), ll(x0, y1)]
    return pts + [pts[0]]


def parcel(site_id, civic, box, multi=False) -> dict:
    r = ring(*box)
    geometry = {"type": "MultiPolygon", "coordinates": [[r]]} if multi else {"type": "Polygon", "coordinates": [r]}
    return {"site_id": site_id, "civic_number": civic, "streetname": "E 19TH AV", "geom": {"type": "Feature", "geometry": geometry}}


def zone(district, box) -> dict:
    return {"zoning_district": district, "geom": {"type": "Feature", "geometry": {"type": "Polygon", "coordinates": [ring(*box)]}}}


# only the demo case's own civic number is used; the other lots have none, so no private house is named
PARCELS = [
    parcel("FAR", None, (100, 0, 110, 30)),            # 105 m east of the point
    parcel("MID", 998, (-5, -15, 5, 15)),              # the point is inside it
    parcel("NEAR", None, (-17, -15, -5, 15), multi=True),   # beside it, published as a MultiPolygon
    parcel("MID", 998, (-5, -15, 5, 15)),              # the same parcel again
    parcel(None, None, (5, -15, 17, 15)),              # no id: it cannot be read by one
    {"site_id": "FLAT", "civic_number": None, "streetname": "E 19TH AV", "geom": {"type": "Feature", "geometry": {"type": "Polygon", "coordinates": [[ll(0, 0), ll(1, 1)]]}}},
]
ZONING = [zone("RT-5", (-60, -60, 60, 60)), zone("C-2", (60, -60, 200, 60))]


class TheLotsRoundAPoint(unittest.TestCase):
    def test_nearest_first_each_read_by_its_parcel_id(self):
        got = assembly.lots_near(LAT0, LON0, PARCELS, ZONING)
        self.assertEqual([l["site_id"] for l in got], ["MID", "NEAR", "FAR"])
        self.assertLess(got[0]["distance_m"], 0.5)
        self.assertAlmostEqual(got[1]["distance_m"], 11.0, delta=0.3)
        self.assertAlmostEqual(got[2]["distance_m"], (105 ** 2 + 15 ** 2) ** 0.5, delta=0.5)

    def test_each_is_named_and_measured_as_a_lot_beside_a_site_is(self):
        by = {l["site_id"]: l for l in assembly.lots_near(LAT0, LON0, PARCELS, ZONING)}
        self.assertEqual((by["MID"]["address"], by["MID"]["district"]), ("998 E 19th Ave", "RT-5"))
        self.assertEqual(by["FAR"]["district"], "C-2")
        self.assertIsNone(by["NEAR"]["address"])                                   # no civic number, no address
        self.assertAlmostEqual(by["MID"]["area_m2"], 300.0, delta=1.0)
        self.assertAlmostEqual(by["NEAR"]["area_m2"], 360.0, delta=1.0)
        for l in by.values():
            self.assertEqual(l["polygon_lonlat"][0], l["polygon_lonlat"][-1])     # closed, as the City's are
            self.assertEqual(set(l), {"site_id", "address", "civic_number", "polygon_lonlat", "area_m2", "district", "cd1", "centre", "distance_m"})
        self.assertIsNone(assembly.lots_near(LAT0, LON0, PARCELS)[0]["district"])   # no zoning records, no district

    def test_no_id_no_outline_and_a_repeat_are_left_out(self):
        ids = [l["site_id"] for l in assembly.lots_near(LAT0, LON0, PARCELS, ZONING)]
        self.assertEqual(len(ids), len(set(ids)))
        self.assertNotIn(None, ids)
        self.assertNotIn("FLAT", ids)

    def test_the_count_is_held(self):
        many = [parcel(f"P{i}", None, (i * 12, 0, i * 12 + 10, 30)) for i in range(30)]
        got = assembly.lots_near(LAT0, LON0, many, max_lots=5)
        self.assertEqual([l["site_id"] for l in got], ["P0", "P1", "P2", "P3", "P4"])
        self.assertEqual(assembly.lots_near(LAT0, LON0, []), [])

    def test_the_lots_beside_a_site_are_unchanged(self):
        # neighbours now shares the outer-ring reading with lots_near; it keeps a lot with no id, as it always has
        site = {"parcel": {"polygon_lonlat": ring(-5, -15, 5, 15), "site_id": "MID"}}
        self.assertEqual({n["site_id"] for n in assembly.neighbours(site, PARCELS, ZONING)}, {"NEAR", None})


class TheServers(unittest.TestCase):
    def test_the_local_server_refuses_before_asking_the_city(self):
        for lat, lon in (("x", "-123.1"), (None, None), ("45.5", "-73.6"), ("49.25", "-122.0")):
            with self.assertRaises(server.ApiError) as e:
                server.do_lots(lat, lon, "150")
            self.assertEqual(e.exception.status, 400)

    def test_both_route_it(self):
        srv = (UI / "server.py").read_text(encoding="utf-8")
        self.assertIn('if path == "/api/lots":', srv)
        self.assertIn('do_lots(first("lat"), first("lon"), first("radius"))', srv)
        api = (UI / "core" / "api.js").read_text(encoding="utf-8")
        self.assertIn('if (p === "/api/lots") return staticLots(', api)
        self.assertIn("engine.lotsNear(", api)

    def test_the_browser_engine_finds_the_same_lots(self):
        js = (UI / "core" / "engine.js").read_text(encoding="utf-8")
        self.assertIn('lotsNear: pyodide.globals.get("ffm_lots_near")', js)
        shim = js.split("const ENGINE_SHIM = `", 1)[1].split("`;", 1)[0]
        ns: dict = {}
        cwd = os.getcwd()
        os.chdir(ROOT)
        try:
            exec(compile(shim, "ENGINE_SHIM", "exec"), ns)
        finally:
            os.chdir(cwd)
        got = json.loads(ns["ffm_lots_near"](LAT0, LON0, json.dumps(PARCELS), json.dumps(ZONING)))
        self.assertEqual(got, json.loads(json.dumps(assembly.lots_near(LAT0, LON0, PARCELS, ZONING))))


class ThePage(unittest.TestCase):
    def read(self, rel: str) -> str:
        return (UI / rel).read_text(encoding="utf-8")

    def test_the_address_field_is_right_above_the_map(self):
        # Kai, the same evening: "make it so that the address search is on one screen with the map. It can be right
        # above": one card, no switch between the two
        stage = self.read("route-stage.js")
        card = stage[stage.index("function cardSite()"):stage.index('return stageCard(1, "Where is the site?"')]
        self.assertLess(card.index('id="guide-address"'), card.index('id="guide-lookup"'))
        self.assertLess(card.index('id="guide-lookup"'), card.index("Or press the lot on the map"))
        self.assertLess(card.index("Or press the lot on the map"), card.index("${pickHtml()}"))
        self.assertNotIn("data-way", stage)

    def test_an_address_looked_up_moves_the_map_to_its_block(self):
        guide = self.read("guide.js")
        start = guide.index("export async function guideLookup")
        # and the address's own lot is the first chosen (8 Dec 2026: neighbours pressed after it were chosen without it)
        self.assertIn("pickFollow((s.lookup || {}).center, s);", guide[start:guide.index("\n}\n", start)])
        self.assertIn("export function pickFollow(center, site)", self.read("site-map.js"))

    def test_a_pressed_lot_is_read_by_its_parcel_id(self):
        pick = self.read("site-map.js")
        self.assertIn("/api/lots?lat=", pick)
        self.assertIn("guidePickLot(P.picked[0])", pick)                   # one lot; several: test_terms_and_many_lots
        self.assertIn('poly.on("click", () => choose(l));', pick)
        self.assertIn("data-pick-lot", pick)                                # the same lots as buttons, for the keyboard
        guide = self.read("guide.js")
        start = guide.index("export async function guidePickLot")
        self.assertIn("/api/lookup?site_id=", guide[start:guide.index("\n}\n", start)])

    def test_the_map_is_kept_across_drawings_of_the_card(self):
        stage = self.read("route-stage.js")
        self.assertIn('const keepPick = $("#stage-pick", memo);', stage)
        self.assertIn("placePick(memo, keepPick);", stage)

    def test_the_web_build_publishes_it(self):
        self.assertIn("site-map.js", pages.module_graph(UI))


if __name__ == "__main__":
    unittest.main()
