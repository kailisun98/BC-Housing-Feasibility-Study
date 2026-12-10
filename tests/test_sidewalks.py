"""The sidewalks in the context (9 Dec 2026, Kai: "place them", "OpenStreetMap, else City", "make these visible in the
site plans of all views"): the City's sidewalk inventory and OpenStreetMap's mapped sidewalks become the context's
`sidewalks`, kept apart from the roads, OpenStreetMap's first and the City's only where none is mapped along it; the
lookup credits OpenStreetMap when its sidewalks are drawn; an assembly carries them; the figures draw them. Since that
evening the lookups ask the City's inventory only (Kai: "cut it then"); OpenStreetMap's come in only with a context
read from Overpass."""
import re
import unittest
from pathlib import Path

from ffm import assembly, lookup, osm

ROOT = Path(__file__).resolve().parent.parent
LAT0, LON0 = 49.2536, -123.0837


def _ll(x: float, y: float) -> list[float]:
    """A point x m east and y m north of the origin, as [lon, lat]."""
    P = lookup.project(LAT0, LON0)
    m_lon, m_lat = P(LON0 + 1.0, LAT0 + 1.0)
    return [LON0 + x / m_lon, LAT0 + y / m_lat]


def _line(y: float, x0: float = -80, x1: float = 80) -> dict:
    return {"type": "LineString", "coordinates": [_ll(x0, y), _ll(x1, y)]}


# E 19th Ave runs east-west 10 m south of the lots; the City records a sidewalk on each side of the block (its lines
# 5 m either side of the centre line, as the inventory draws them); OpenStreetMap maps the north one, 2 m off the lots
STREET = {"hblock": "100 E 19TH AV", "streetuse": "Residential", "geom": {"geometry": _line(-10)}}
CITY_N = {"hundred_block": "100 E 19TH AV N", "sidewalk_condition_index_rating": "Good", "geom": {"geometry": _line(-5)}}
CITY_S = {"hundred_block": "100 E 19TH AV S", "sidewalk_condition_index_rating": "Fair", "geom": {"geometry": _line(-15)}}


def _osm_walk(y: float, x0: float = -80, x1: float = 80, way_id: int = 77, **tags) -> dict:
    return {"type": "way", "id": way_id, "tags": {"highway": "footway", "footway": "sidewalk", **tags},
            "geometry": [{"lon": p[0], "lat": p[1]} for p in (_ll(x0, y), _ll(x1, y))]}


def _parcel(ring_m, civic: str, site_id: str) -> dict:
    ring = [_ll(x, y) for x, y in ring_m]
    return {"civic_number": civic, "streetname": "E 19TH AV", "site_id": site_id, "geom": {"geometry": {"type": "Polygon", "coordinates": [ring + ring[:1]]}}}


def _site(ring_m, civic: str, site_id: str, elements: list[dict]) -> dict:
    parcels = [_parcel(ring_m, civic, site_id)]
    c = lookup.parcel_metrics(parcels[0]["geom"]["geometry"]["coordinates"][0])["center"]
    res = lookup.assemble(f"{civic} E 19th Ave", c["lat"], c["lon"], "", [{"zoning_district": "RM-4"}], parcels, elements, 120, "q", "city")
    return dict(res["site"], id=f"lot-{civic}")


class TheRecords(unittest.TestCase):
    def test_a_side_of_a_block_is_read_from_the_inventory(self):
        self.assertEqual(lookup.sidewalk_side("600 E GEORGIA ST N"), ("E Georgia St", "N"))
        self.assertEqual(lookup.sidewalk_side("600 KEEFER ST S"), ("Keefer St", "S"))
        self.assertEqual(lookup.sidewalk_side("600 KEEFER ST"), ("Keefer St", None))

    def test_the_citys_sidewalks_are_ways_that_name_no_street(self):
        two = {"hundred_block": "100 E 19TH AV S", "geom": {"geometry": {"type": "MultiLineString", "coordinates": [_line(-15, -80, 0)["coordinates"], _line(-15, 0, 80)["coordinates"]]}}}
        els = lookup.city_elements([STREET], [], [], [], [CITY_N, two])
        walks = [e for e in els if osm.is_sidewalk(e.get("tags") or {})]
        self.assertEqual(len(walks), 3)                       # a MultiLineString is a way a line
        self.assertEqual(walks[0]["tags"], {"highway": "footway", "footway": "sidewalk", "ffm:source": "city", "ffm:street": "E 19th Ave", "ffm:side": "N"})
        self.assertTrue(all("name" not in w["tags"] for w in walks))
        self.assertEqual(len({w["id"] for w in walks}), 3)
        self.assertEqual(lookup.CITY_CONTEXT["sidewalks"], "sidewalk-condition-rating")


class TheContext(unittest.TestCase):
    SITE = {"id": "t", "address": "x", "frontage_m": 22.0, "depth_m": 30.0, "street_trees": {"street": "E 19th Ave"}}

    def build(self, extra: list[dict]) -> dict:
        els = lookup.city_elements([STREET], [], [], [], [CITY_N, CITY_S]) + extra
        return osm.build(self.SITE, els, (LAT0 + 15 / 110540.0, LON0), 120.0)

    def test_mapped_sidewalks_first_and_the_citys_only_where_none_is_mapped(self):
        out = self.build([_osm_walk(-2, width="2.1")])
        by = {s["source"]: s for s in out["sidewalks"]}
        self.assertEqual(sorted(s["source"] for s in out["sidewalks"]), ["city", "osm"])
        self.assertEqual(by["city"]["side"], "S")              # the north side is mapped, so the City's north line goes
        self.assertEqual(by["city"]["street"], "E 19th Ave")
        self.assertEqual(by["osm"]["width_m"], 2.1)
        self.assertIsNone(by["city"]["width_m"])
        self.assertEqual(out["counts"]["sidewalks"], 2)
        self.assertFalse([r for r in out["roads"] if r["highway"] == "footway"])   # no sidewalk is a road

    def test_a_sidewalk_mapped_along_half_the_block_leaves_the_rest_to_the_city(self):
        out = self.build([_osm_walk(-2, -80, 0)])
        north = [s for s in out["sidewalks"] if s["source"] == "city" and s["side"] == "N"]
        self.assertEqual(len(north), 1)
        # the lots' front-left corner stands 11 m west of the origin, so the mapped half ends at x 11 in the lot frame:
        # the City's line is kept from 7 m past it (SIDEWALK_SAME_M), to its own end at x 91
        xs = [p[0] for p in north[0]["points"]]
        self.assertAlmostEqual(min(xs), 11 + osm.SIDEWALK_SAME_M, delta=2.5)
        self.assertAlmostEqual(max(xs), 91, delta=1.0)

    def test_with_no_mapped_sidewalk_the_city_draws_both_sides(self):
        out = self.build([])
        self.assertEqual(sorted(s["side"] for s in out["sidewalks"]), ["N", "S"])

    def test_a_named_mapped_sidewalk_is_never_the_front_street(self):
        out = self.build([_osm_walk(-2, name="E 19th Ave")])
        self.assertEqual(out["frame"]["front_street"], "E 19th Ave")
        self.assertGreaterEqual(out["frame"]["front_street_way"], 1_000_000)   # the City's street, not the sidewalk (77)
        self.assertNotIn(77, [r["id"] for r in out["roads"]])

    def test_a_tagged_width_past_the_plausible_is_left_out(self):
        out = self.build([_osm_walk(-2, width="12")])
        self.assertIsNone(next(s for s in out["sidewalks"] if s["source"] == "osm")["width_m"])


class TheLookupAndTheAssembly(unittest.TestCase):
    A = [(0, 0), (10, 0), (10, 30), (0, 30)]
    B = [(10, 0), (22, 0), (22, 30), (10, 30)]

    def test_the_lookup_credits_openstreetmap_only_when_its_sidewalks_are_drawn(self):
        city = lookup.city_elements([STREET], [], [], [], [CITY_N, CITY_S])
        alone = _site(self.A, "100", "1", city)
        self.assertIn("sidewalks 2021", alone["osm"]["attribution"])
        self.assertNotIn("OpenStreetMap", alone["osm"]["attribution"])
        mapped = _site(self.A, "100", "1", city + [_osm_walk(-2)])
        self.assertIn(lookup.OSM_SIDEWALKS_CREDIT, mapped["osm"]["attribution"])
        self.assertTrue(any("OpenStreetMap" in s["title"] for s in mapped["sources"]))

    def test_an_assembly_carries_the_sidewalks_and_a_context_from_before_none(self):
        els = lookup.city_elements([STREET], [], [], [], [CITY_N, CITY_S])
        a, b = _site(self.A, "100", "1", els), _site(self.B, "110", "2", els)
        both = assembly.assemble_sites([a, b])
        self.assertEqual(len(both["osm"]["sidewalks"]), 2)     # the same two lines, seen from either lot, once
        self.assertEqual(both["osm"]["counts"]["sidewalks"], 2)
        ys = sorted(round(sum(p[1] for p in s["points"]) / len(s["points"])) for s in both["osm"]["sidewalks"])
        self.assertEqual(ys, [-15, -5])                         # moved into the assembled lot's frame: the lots at y 0
        old = dict(a, osm={k: v for k, v in a["osm"].items() if k != "sidewalks"})
        self.assertNotIn("sidewalks", assembly.assemble_sites([old, b])["osm"])


class TheFigures(unittest.TestCase):
    """The page's drawings (ES modules, no runner here): read as text."""

    def setUp(self):
        self.common = (ROOT / "ffm/ui/figures/common.js").read_text(encoding="utf-8")
        self.plan = (ROOT / "ffm/ui/figures/plan.js").read_text(encoding="utf-8")
        self.preapp = (ROOT / "ffm/ui/preapp.js").read_text(encoding="utf-8")

    def test_every_view_that_draws_the_ground_draws_the_recorded_sidewalks(self):
        self.assertIn("export const SIDEWALK_M = 1.8;", self.common)
        self.assertIn("export function sidewalkBands(", self.common)
        self.assertIn("ground.push(...sidewalks.map(", self.common)                 # the block editor's site, the 3D view
        self.assertIn("const walks = drawnSidewalks(ctx, m, !!opts.sidewalks);", self.plan)   # every plan, FIG 01 included
        self.assertIn("if (!g.walk)", self.plan)
        self.assertIn("sidewalks: o.sidewalks.map(", self.common)                   # a lot turned to its front turns them too

    def test_the_package_says_which_sidewalks_it_draws(self):
        self.assertIn("drawnSidewalks(ctx, mPlan, true).kind", self.preapp)
        for kind in ("mapped", "recorded", '"mapped or recorded"', "assumed"):
            self.assertRegex(self.preapp, re.escape(kind) + r': [`"]Sidewalk')
        self.assertIn("split(\". Sidewalks where mapped\")[0]", self.preapp)        # the footprints' credit stays the City's

    def test_the_lookups_ask_the_city_only(self):
        # OpenStreetMap's mapped sidewalks were asked beside the City's on 9 Dec 2026 and cut that evening (Kai: "cut it
        # then"); a context from Overpass (python -m ffm context, or the lookup's fallback) still carries its own
        api = (ROOT / "ffm/ui/core/api.js").read_text(encoding="utf-8")
        self.assertIn('within("sidewalk-condition-rating")', api)
        self.assertNotIn('["footway"="sidewalk"]', api)
        self.assertNotIn("overpass_sidewalks", (ROOT / "ffm/lookup.py").read_text(encoding="utf-8"))
        self.assertFalse(hasattr(osm, "overpass_sidewalks"))
        engine = (ROOT / "ffm/ui/core/engine.js").read_text(encoding="utf-8")
        self.assertIn('def ffm_city_elements(streets_json, buildings_json, trees_json, lanes_json="[]", sidewalks_json="[]"):', engine)


if __name__ == "__main__":
    unittest.main()
