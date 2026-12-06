"""The wish list's piece 5 (5 Dec 2026): the lots beside the site on its map, a press adding one. The engine finds the
parcels that share a lot line with the site (ffm.assembly.neighbours), a pressed lot is looked up by its parcel id
(ffm.lookup.lookup site_id, no civic number typed), and both servers and the page carry it. No network: the parcels
are drawn here in metres and placed near Vancouver."""

import json
import os
import unittest
from pathlib import Path

from ffm import assembly, lookup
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
    return {"site_id": site_id, "civic_number": civic, "streetname": "ATLIN ST", "geom": {"type": "Feature", "geometry": geometry}}


def zone(district, box) -> dict:
    return {"zoning_district": district, "geom": {"type": "Feature", "geometry": {"type": "Polygon", "coordinates": [ring(*box)]}}}


SITE_BOX = (0, 0, 10, 30)
PARCELS = [
    parcel("S", 4395, SITE_BOX),                    # the site's own parcel, by id
    parcel(None, 4395, SITE_BOX),                   # the same outline again, no id: its centre is inside the site
    parcel("L", 4363, (-12, 0, 0, 30)),             # beside it on the left, 30 m of lot line
    parcel("R", 4443, (10, 0, 22, 30), multi=True),  # on the right, 30 m, published as a MultiPolygon
    parcel("B", 4396, (0, 36, 10, 66)),             # behind it, across a 6 m lane
    parcel("C", 4300, (-12, 30, 0, 60)),            # meets it only at a corner
    parcel("T", 4301, (9.5, 30, 20, 50)),           # touches the rear line along 0.5 m only
]
ZONING = [zone("R1-1", (-60, -60, 10, 90)), zone("RM-4", (10, -60, 80, 90))]


def site(**kw) -> dict:
    s = {"id": "4395-atlin-st", "address": "4395 Atlin St, Vancouver, BC", "municipality": "City of Vancouver", "zoning_district": "R1-1",
         "site_area_m2": 300.0, "frontage_m": 10.0, "depth_m": 30.0, "parcel": {"polygon_lonlat": ring(*SITE_BOX), "site_id": "S"}}
    s.update(kw)
    return s


class TheLotsBesideTheSite(unittest.TestCase):
    def test_only_lots_that_share_a_lot_line(self):
        got = assembly.neighbours(site(), PARCELS, ZONING)
        self.assertEqual({n["site_id"] for n in got}, {"L", "R"})
        for n in got:
            self.assertAlmostEqual(n["shared_m"], 30.0, delta=0.2)
            self.assertAlmostEqual(n["area_m2"], 360.0, delta=1.0)
            self.assertEqual(n["polygon_lonlat"][0], n["polygon_lonlat"][-1])     # closed, as the City's are

    def test_each_is_named_by_its_own_civic_number_and_district(self):
        by = {n["site_id"]: n for n in assembly.neighbours(site(), PARCELS, ZONING)}
        self.assertEqual((by["L"]["address"], by["L"]["district"]), ("4363 Atlin St", "R1-1"))
        self.assertEqual((by["R"]["address"], by["R"]["district"]), ("4443 Atlin St", "RM-4"))
        self.assertIsNone(assembly.neighbours(site(), PARCELS)[0]["district"])     # no zoning records, no district

    def test_every_lot_offered_is_one_the_assembly_merges(self):
        for n in assembly.neighbours(site(), PARCELS, ZONING):
            other = {"address": f"{n['address']}, Vancouver, BC", "zoning_district": n["district"], "parcel": {"polygon_lonlat": n["polygon_lonlat"], "site_id": n["site_id"]}}
            merged = assembly.assemble_sites([site(), other])
            self.assertAlmostEqual(merged["site_area_m2"], 300.0 + n["area_m2"], delta=2.0)

    def test_an_assembly_offers_the_lots_beside_its_outline_not_its_own(self):
        left = next(n for n in assembly.neighbours(site(), PARCELS) if n["site_id"] == "L")
        merged = assembly.assemble_sites([site(), {"address": "4363 Atlin St, Vancouver, BC", "zoning_district": "R1-1",
                                                   "parcel": {"polygon_lonlat": left["polygon_lonlat"], "site_id": "L"}}])
        got = {n["site_id"]: n for n in assembly.neighbours(merged, PARCELS, ZONING)}
        # the left lot's own id is left out; the lot that met the first only at a corner shares the left lot's rear line
        self.assertEqual(set(got), {"R", "C"})
        self.assertAlmostEqual(got["C"]["shared_m"], 12.0, delta=0.2)
        self.assertEqual(list(got)[0], "R")                                    # the longest shared line first

    def test_a_site_with_no_outline_has_none(self):
        self.assertEqual(assembly.neighbours({"parcel": None}, PARCELS), [])
        self.assertIsNone(assembly.neighbours_reach({}))

    def test_the_reach_takes_in_the_farthest_corner(self):
        lat, lon, r = assembly.neighbours_reach(site())
        self.assertAlmostEqual(lat, ll(5, 15)[1], places=6)
        self.assertAlmostEqual(lon, ll(5, 15)[0], places=6)
        self.assertAlmostEqual(r, (5 ** 2 + 15 ** 2) ** 0.5 + assembly.NEIGHBOURS_REACH_M, delta=0.2)


class ALotFoundByItsParcel(unittest.TestCase):
    def test_a_lot_chosen_on_the_map_says_so(self):
        p = parcel("L", 4363, (-12, 0, 0, 30))
        display = f"4363 Atlin St, Vancouver, BC ({lookup.ON_MAP} L, chosen on the map)"
        s = lookup.assemble("4363 Atlin St", ll(-6, 15)[1], ll(-6, 15)[0], display, [ZONING[0]], [p])["site"]
        self.assertTrue(s["notes"].startswith("Chosen on the map by First Read"))
        self.assertEqual((s["address"], s["municipality"], s["zoning_district"]), ("4363 Atlin St, Vancouver, BC", "City of Vancouver", "R1-1"))
        self.assertFalse(s["lookup"]["civic_mismatch"])
        titles = " ".join(x["title"] for x in s["sources"])
        self.assertNotIn("property addresses", titles)
        self.assertNotIn("Nominatim", titles)
        self.assertIn("parcel polygons", titles)

    def test_an_id_the_city_does_not_use_is_refused_before_any_request(self):
        for bad in ('1" OR site_id like "%', "a b", "x" * 41):
            with self.assertRaises(ValueError):
                lookup.lookup("", context=False, site_id=bad)

    def test_the_server_asks_for_an_address_or_an_id(self):
        with self.assertRaises(server.ApiError) as e:
            server.do_lookup(None, "")
        self.assertEqual(e.exception.status, 400)
        with self.assertRaises(server.ApiError) as e:
            server.do_lookup(None, "not an id!")
        self.assertEqual(e.exception.status, 404)

    def test_the_servers_neighbours_need_a_site_and_answer_none_without_an_outline(self):
        with self.assertRaises(server.ApiError):
            server.do_neighbours({})
        self.assertEqual(server.do_neighbours({"site": {}}), {"neighbours": [], "reach_m": None})


class ThePage(unittest.TestCase):
    def read(self, rel: str) -> str:
        return (ROOT / rel).read_text(encoding="utf-8")

    def test_the_browser_engine_finds_the_same_lots(self):
        js = self.read("ffm/ui/core/engine.js")
        shim = js.split("const ENGINE_SHIM = `", 1)[1].split("`;", 1)[0]
        self.assertIn('neighbours: pyodide.globals.get("ffm_neighbours")', js)
        self.assertIn('neighboursReach: pyodide.globals.get("ffm_neighbours_reach")', js)
        ns: dict = {}
        cwd = os.getcwd()
        os.chdir(ROOT)
        try:
            exec(compile(shim, "ENGINE_SHIM", "exec"), ns)
        finally:
            os.chdir(cwd)
        got = json.loads(ns["ffm_neighbours"](json.dumps(site()), json.dumps(PARCELS), json.dumps(ZONING)))
        self.assertEqual(got, json.loads(json.dumps(assembly.neighbours(site(), PARCELS, ZONING))))
        self.assertEqual(json.loads(ns["ffm_neighbours_reach"](json.dumps(site()))), list(assembly.neighbours_reach(site())))
        self.assertIsNone(json.loads(ns["ffm_neighbours_reach"](json.dumps({}))))

    def test_both_servers_route_it(self):
        self.assertIn('if path == "/api/neighbours":', self.read("ffm/ui/server.py"))
        self.assertIn('do_lookup(first("q"), first("site_id"))', self.read("ffm/ui/server.py"))
        api = self.read("ffm/ui/core/api.js")
        self.assertIn('if (p === "/api/neighbours") return staticNeighbours(body && body.site);', api)
        self.assertIn('staticLookup(q.get("q") || "", q.get("site_id"))', api)
        self.assertIn("City of Vancouver property parcel ${id}, chosen on the map", api)       # the engine's ON_MAP words
        self.assertIn(lookup.ON_MAP, api)

    def test_the_map_offers_them_and_a_press_adds_one(self):
        stage = self.read("ffm/ui/route-stage.js")
        self.assertIn('data-near="1"', stage)                         # only on the chosen site's map, not the preview
        self.assertIn('lot.on("click", () => guideAdjoinLot(n));', stage)
        self.assertIn("data-adjoin-lot", stage)                       # the same lots as buttons, for the keyboard
        guide = self.read("ffm/ui/guide.js")
        self.assertIn("/api/lookup?site_id=", guide)
        self.assertIn('postJSON("/api/neighbours"', guide)


if __name__ == "__main__":
    unittest.main()
