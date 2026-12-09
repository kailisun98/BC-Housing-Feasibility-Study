"""Wish list piece 4, the planner (5 Dec 2026, Kai: "TOA tiers and station rings, TOA minimums as their own column, a
one-page printable sheet, a link that reopens a kept scenario").

ffm.area reads each lot's transit-oriented tier from its distance to the nearest SkyTrain station (lookup's bands, which
a test keeps equal to bc.toa.minimum_density's), and gives the lots in a tier the Province's minimum as a reading of their
own, `toa_min`, totalled beside the zoning in force; the page draws the rings, the column, the printed page and the link."""

import math
import re
import unittest
from datetime import date
from pathlib import Path

from ffm import area
from ffm.lookup import TOA_SKYTRAIN_BANDS, project
from ffm.rules_loader import load_rules

ROOT = Path(__file__).resolve().parents[1]
UI = ROOT / "ffm" / "ui"
RULES = load_rules()
ON = date(2026, 12, 5)
LAT0, LON0 = 49.2536, -123.0837


def _lonlat(ring_m):
    P = project(LAT0, LON0)
    m_lon, m_lat = P(LON0 + 1.0, LAT0 + 1.0)
    return [[LON0 + x / m_lon, LAT0 + y / m_lat] for x, y in ring_m]


def _station(name, x_m, y_m):
    P = project(LAT0, LON0)
    m_lon, m_lat = P(LON0 + 1.0, LAT0 + 1.0)
    return {"station": name, "geo_point_2d": {"lat": LAT0 + y_m / m_lat, "lon": LON0 + x_m / m_lon}}


def _block(stations):
    """Six 10 x 37 m R1-1 lots in a row along x = 0 to 60 m, and the stations given."""
    rec = lambda ring, **kw: {"geom": {"geometry": {"type": "Polygon", "coordinates": [_lonlat(ring) + [_lonlat(ring)[0]]]}}, **kw}
    parcels = [rec([(i * 10, 0), (i * 10 + 10, 0), (i * 10 + 10, 37), (i * 10, 37)], site_id=f"L{i}", civic_number=str(100 + 2 * i), streetname="E 19TH AV")
               for i in range(6)]
    zoning = [rec([(-20, -20), (80, -20), (80, 60), (-20, 60)], zoning_district="R1-1")]
    return {"center": {"lat": LAT0, "lon": LON0}, "radius_m": 60, "parcels": parcels, "zoning": zoning, "buildings": [], "stations": stations}


# a station 250 m east of the block's west end, level with its middle: L5's east edge (60 m) is 190 m from it, L0's 240 m
NEAR = _station("Test Station", 250, 18)


class TheTiers(unittest.TestCase):
    def setUp(self):
        self.r = area.read(_block([NEAR, _station("Far Station", 0, 5000)]), ON, rules=RULES)
        self.by = {x["id"]: x for x in self.r["lots"]}

    def test_each_lot_is_given_the_tier_its_nearest_edge_falls_in(self):
        self.assertEqual(self.by["L5"]["toa"]["tier"], "1")
        self.assertEqual(self.by["L5"]["toa"]["station"], "Test Station")
        self.assertLessEqual(self.by["L5"]["toa"]["distance_m"], 200)
        self.assertEqual(self.by["L0"]["toa"]["tier"], "2")
        self.assertEqual(self.by["L0"]["toa"]["where"], "200 to 400 m of a SkyTrain station")
        self.assertEqual(self.r["toa"]["tiers"], ["1", "2"])
        self.assertEqual(self.r["toa"]["lots"], 6)

    def test_the_minimum_is_the_tier_s_fsr_in_whole_storeys_never_past_the_tier_s(self):
        for lid, tier in (("L5", "1"), ("L0", "2")):
            y, t = self.by[lid]["toa_min"], self.by[lid]["toa"]
            self.assertTrue(y["toa"])
            self.assertEqual(y["gfa_m2"], math.floor(t["fsr"] * self.by[lid]["area_m2"]))
            self.assertLessEqual(y["storeys"], t["storeys"])
            self.assertGreaterEqual(y["storeys"] * self.by[lid]["as_zoned"]["plate_m2"], y["gfa_m2"], "the plate its yards leave holds the floor in those storeys")
            self.assertEqual(y["rule_ids"], ["bc.toa.minimum_density"])
            self.assertGreater(y["homes"], self.by[lid]["as_zoned"]["homes"])
        self.assertIn("tier 1 minimum", self.by["L5"]["toa_min"]["from"])

    def test_the_column_is_totalled_beside_the_zoning_in_force(self):
        t = self.r["totals"]
        self.assertEqual(t["toa"]["homes"], sum(x["toa_min"]["homes"] for x in self.r["lots"]))
        self.assertEqual(t["toa"]["change"]["homes"], t["toa"]["homes"] - t["as_zoned"]["homes"])
        self.assertIsNone(t["scenario"], "the minimum is not a test: the tested column stays empty until one is chosen")
        self.assertEqual(self.r["persons_per_home"], area.PERSONS_PER_HOME)

    def test_the_rings_name_the_stations_near(self):
        names = [s["station"] for s in self.r["toa"]["stations"]]
        self.assertEqual(names, ["Test Station"], "a station 5 km off is not ringed")

    def test_what_they_rest_on_says_how_the_tier_is_read(self):
        text = " ".join(self.r["assumptions"])
        self.assertIn("to confirm on the City's TOA map", text)
        self.assertIn("Bus exchanges (tiers 4 and 5)", text)
        self.assertIn("a floor the City may not refuse", text)
        self.assertNotIn("are not read here", text)

    def test_a_tested_district_leaves_the_minimum_alone(self):
        r = area.read(_block([NEAR]), ON, rules=RULES, tested="RM-4", selected=["L5"])
        l5 = next(x for x in r["lots"] if x["id"] == "L5")
        self.assertEqual(l5["toa_min"], self.by["L5"]["toa_min"])
        self.assertIsNotNone(r["totals"]["scenario"])
        self.assertIsNotNone(r["totals"]["toa"])


class NoTier(unittest.TestCase):
    def test_lots_beyond_800_m_keep_their_zoning_and_no_column(self):
        r = area.read(_block([_station("Far Station", 2000, 0)]), ON, rules=RULES)
        self.assertTrue(r["toa"]["read"])
        self.assertTrue(all(x["toa"] is None and x["toa_min"] == x["as_zoned"] for x in r["lots"]))
        self.assertIsNone(r["totals"]["toa"])

    def test_without_the_stations_the_tiers_are_said_unread(self):
        r = area.read(_block(None), ON, rules=RULES)
        self.assertFalse(r["toa"]["read"])
        self.assertIsNone(r["totals"]["toa"])
        self.assertTrue(any("are not read here" in a for a in r["assumptions"]))

    def test_the_minimum_is_a_floor_not_a_cap(self):
        site = {"site_area_m2": 1000.0, "zoning_district": "C-2A"}
        more = {"assessed": True, "gfa_m2": 3500, "plate_m2": 600, "storeys": 6, "homes": 40, "fsr": 3.5}
        p = {"tiers_storeys": {"3": 8}, "tiers_fsr": {"3": 3.0}}
        y = area._toa_yield(site, "3", more, p, ON, RULES)
        self.assertEqual(y["gfa_m2"], 3500, "the zoning in force already allows more than the minimum: the lot keeps it")
        self.assertTrue(y["toa_kept_zoned"])
        self.assertIsNone(area._toa_yield(site, "3", {"assessed": False}, p, ON, RULES), "not assessed as zoned: whether housing is permitted is not known")

    def test_the_bands_are_lookup_s(self):
        self.assertEqual([b for b, _ in TOA_SKYTRAIN_BANDS], [200, 400, 800])
        js = (UI / "planner.js").read_text(encoding="utf-8")
        self.assertIn('const TOA_RINGS = [[200, "1"], [400, "2"], [800, "3"]]', js)


class ThePage(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.js = (UI / "planner.js").read_text(encoding="utf-8")
        cls.sc = (UI / "planner-scenarios.js").read_text(encoding="utf-8")
        cls.css = (UI / "app.css").read_text(encoding="utf-8")

    def test_the_rings_and_the_column(self):
        for piece in ('className: `pl-toa-ring t${tier}`', "TOA</abbr> minimum", "t.toa.change", "toaNote(R)", "stations: V.stationRecords"):
            self.assertIn(piece, self.js)
        self.assertIn(".pl-map path.pl-toa-ring", self.css)

    def test_the_web_build_fetches_the_stations_too(self):
        api = (UI / "core" / "api.js").read_text(encoding="utf-8")
        self.assertIn('COV("rapid-transit-stations")', api)
        self.assertRegex(api, r"return \{ center: \{ lat, lon \}.*stations: await staticStations\(\)")
        self.assertIn("return { districts, stations: await staticStations() }", api)
        server = (UI / "server.py").read_text(encoding="utf-8")
        self.assertIn('return {"districts": districts, "stations": stations}', server)

    def test_one_printed_page(self):
        self.assertIn("window.print()", self.js)
        self.assertIn('window.addEventListener("beforeprint"', self.js)
        # a named page (piece 6, 5 Dec 2026): a bare @page made every print from the app landscape, the memo's too
        self.assertIn("@page planner { size: landscape;", self.css)
        self.assertIn("body.pl-printing #pl-print { display: block; page: planner;", self.css)
        self.assertNotRegex(self.css, re.compile(r"@page \{ size: landscape"))
        self.assertIn("body.pl-printing > *:not(#pl-print) { display: none !important; }", self.css)
        for line in ("Capacity under the written rules, not a forecast", "People are homes times", "Save as PDF"):
            self.assertIn(line, self.js)

    def test_a_link_carries_the_choices_never_a_figure(self):
        self.assertIn("export function scenarioLink", self.sc)
        self.assertIn("export function readLink", self.sc)
        link = self.sc[self.sc.index("export function scenarioLink"):self.sc.index("export function readLink")]
        # the lots by id, or (8 Dec 2026) a block or a corridor drawn, its lots gathered again on opening
        for k in ('role: "planner"', "at:", '"lots"', '"area"', '"test"', '"for"', '"own"', '"name"'):
            self.assertIn(k, link)
        self.assertNotRegex(link, r"homes|totals|fsr", "the figures are read again by whoever opens it")
        main = (UI / "main.js").read_text(encoding="utf-8")
        self.assertIn('(q.get("lots") || q.get("area")) ? plannerOpenLink(q)', main)

    def test_the_notes_no_longer_say_there_is_no_link(self):
        # home.html's planner door said it too, until the doors became a list of situations (7 Dec 2026)
        for f in ("roles.js", "who-block.html"):
            text = (UI / f).read_text(encoding="utf-8")
            self.assertNotIn("there is no link to share one yet", text, f)
            self.assertIn("a link opens one in another browser", text, f)


if __name__ == "__main__":
    unittest.main()
