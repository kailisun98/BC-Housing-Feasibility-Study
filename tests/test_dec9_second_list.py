"""Kai's second list of 9 Dec 2026, on a cohousing group's assembly of lots: how the group holds it behind an (i), the
area plan read and never asked, the house on each lot (one kept, or chosen lot by lot), every building on the lot in
one drawing with what is round it, and the group's common house in any of the development options."""

import json
import re
import unittest
import xml.dom.minidom
from datetime import date
from pathlib import Path

from ffm import assembly, boundary, checks, cohousing, engine, layout, limits, massing, suggest
from ffm.rules_loader import load_rules

ROOT = Path(__file__).resolve().parent.parent
UI = ROOT / "ffm" / "ui"
ON = date(2026, 12, 9)


def _lonlat(ring_m, lat0=49.2536, lon0=-123.0837):
    from ffm.lookup import project
    P = project(lat0, lon0)
    m_lon, m_lat = P(lon0 + 1.0, lat0 + 1.0)
    return [[lon0 + x / m_lon, lat0 + y / m_lat] for x, y in ring_m]


def _lot(address, ring_m, site_id):
    return {"id": address.lower().replace(" ", "-"), "address": f"{address}, Vancouver, BC", "municipality": "City of Vancouver",
            "zoning_district": "R1-1", "toa_tier": None, "owner": None,
            "parcel": {"polygon_lonlat": _lonlat(ring_m), "site_id": site_id, "street": {"name": "Test St", "bearing_deg": 0.0}},
            "sources": [{"title": "City of Vancouver Open Data: property parcel polygons"}]}


def _square(c, half=4.0):
    return [[c[0] - half, c[1] - half], [c[0] + half, c[1] - half], [c[0] + half, c[1] + half], [c[0] - half, c[1] + half]]


class HouseOnEachLot(unittest.TestCase):
    """site.lot_plans: the engine keeps the houses on the lots kept, and only those."""

    def setUp(self):
        a = _lot("100 Test St", [(0, 0), (10, 0), (10, 36), (0, 36)], "1")
        b = _lot("110 Test St", [(10, 0), (20, 0), (20, 36), (10, 36)], "2")
        self.site = assembly.assemble_sites([a, b])
        rings = boundary.assembly_lots(self.site, None)
        self.assertEqual([r["key"] for r in rings], ["1", "2"])
        mid = lambda r: (sum(p[0] for p in r) / len(r), sum(p[1] for p in r) / len(r))   # noqa: E731
        # a house standing on each lot, two storeys, 64 m² each
        self.site["osm"] = {**(self.site.get("osm") or {}), "buildings_on_site_omitted": [
            {"polygon": _square(mid(r["ring"])), "footprint_m2": 64.0, "levels": 2} for r in rings]}
        self.site["keep_existing_buildings"] = True

    def test_the_plans_are_the_engines_and_the_pages(self):
        js = (UI / "lots.js").read_text(encoding="utf-8")
        block = js[js.index("export const LOT_PLANS"):js.index("];", js.index("export const LOT_PLANS"))]
        self.assertEqual(tuple(re.findall(r'\["(\w+)", "', block)), boundary.LOT_PLANS)

    def test_with_no_plans_every_house_stays(self):
        stay = boundary.buildings_staying(self.site)
        self.assertEqual(len(stay), 2)
        self.assertEqual({b["lot"] for b in stay}, {None})

    def test_one_kept_the_rest_built_on(self):
        s = dict(self.site, intent="keep_one", lot_plans={"1": "keep", "2": "rebuild"})
        stay = boundary.buildings_staying(s)
        self.assertEqual([b["lot"] for b in stay], ["1"])
        k = checks.kept_floor(s)
        self.assertEqual((k["count"], k["floor_m2"]), (1, 128.0))
        self.assertEqual(k["plan_words"], "the house on 1 of the 2 lots stays, the rest taken down for the new building")
        # the memo's finding says which lots keep their house
        led = engine.evaluate(s, {"storeys": 3, "gfa_m2": 400.0, "units": {"two_bed": 4}, "tenure": "other"}, ON, load_rules())
        self.assertIn("The house on 1 of the 2 lots stays", json.dumps(led, ensure_ascii=False))

    def test_a_lot_kept_as_the_common_house(self):
        s = dict(self.site, intent="mix", lot_plans={"1": "common_house", "2": "keep"})
        stay = boundary.buildings_staying(s)
        self.assertEqual([(b["lot"], b["as"]) for b in stay], [("1", "common_house"), ("2", None)])
        k = checks.kept_floor(s)
        self.assertEqual((k["count"], k["common_count"], k["floor_m2"], k["common_floor_m2"]), (2, 1, 256.0, 128.0))
        self.assertEqual(k["kept_as"], "common_house")
        c = cohousing.common_house(s, {"units": {"two_bed": 4}})
        self.assertEqual(c["floor_m2"], 128.0)
        self.assertIn("the house kept on its lot is the common house", c["words"])

    def test_plans_for_other_lots_or_unknown_words_are_not_read(self):
        s = dict(self.site, lot_plans={"9": "rebuild", "1": "demolish"})
        self.assertEqual(boundary.lot_plans(s), {})
        self.assertEqual(len(boundary.buildings_staying(s)), 2)
        self.assertEqual(boundary.buildings_staying(dict(self.site, keep_existing_buildings=False)), [])
        self.assertEqual(boundary.lot_plans(dict(self.site, assembly={"lots": [{"site_id": "1"}]}, lot_plans={"1": "keep"})), {})

    def test_the_massing_marks_each_house_by_its_lot(self):
        s = dict(self.site, intent="mix", lot_plans={"1": "common_house", "2": "rebuild"})
        opt = {"storeys": 3, "height_m": 9.9, "gfa_m2": 300.0, "residential_gfa_m2": 300.0, "non_residential_gfa_m2": 0.0,
               "units": {"two_bed": 3}, "setbacks_m": {"front": 6.0, "rear": 3.0, "side": 1.2}, "tenure": "other"}
        m = massing.build(s, opt, engine.evaluate(s, opt, ON, load_rules()))
        ex = m["lot"].get("existing") or []
        self.assertEqual([(e.get("lot"), e.get("as")) for e in ex], [("1", "common_house")])
        self.assertEqual(m["lot"].get("existing_as"), "common_house")


class ThePageAsksIt(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.fields = (UI / "fields.js").read_text(encoding="utf-8")
        cls.stage = (UI / "route-stage.js").read_text(encoding="utf-8")
        cls.arch = (UI / "architect.js").read_text(encoding="utf-8")

    def test_how_the_group_holds_it_is_explained_behind_an_i(self):
        forms = self.fields[self.fields.index("export const LEGAL_FORMS"):self.fields.index("export const LEGAL_FORM_ABOUT")]
        # the options are short names; what each means is in the (i)
        self.assertTrue(all(len(w) <= 20 for w in re.findall(r'\["\w*", "([^"]+)"\]', forms)), forms)
        self.assertIn("export const LEGAL_FORM_ABOUT", self.fields)
        self.assertIn('infoTip("arch-legal-form-tip"', self.arch)
        util = (UI / "core" / "util.js").read_text(encoding="utf-8")
        self.assertIn("export function infoTip(", util)
        self.assertIn('aria-expanded="false"', util)

    def test_the_area_plan_is_read_not_asked(self):
        row = self.fields[self.fields.index('key: "area_plan"'):]
        self.assertNotIn("ask:", row[:row.index("info:")])
        self.assertIn("function areaPlanFact(", self.stage)

    def test_several_lots_offer_one_kept_or_a_choice_each(self):
        self.assertIn('["keep_one", "Keep one house, build new on the other lots"]', self.fields)
        self.assertIn('["mix", "Choose for each lot"]', self.fields)
        self.assertIn('key: "lot_plans"', self.fields)
        self.assertIn("optionsFor: site => (manyLots(site) ? INTENTS_ALL : INTENTS)", self.fields)
        self.assertIn('if (a.kind === "lots") return lotPlansControl(', self.stage)
        self.assertIn("syncHouses(state.site, key)", self.stage)

    def test_the_common_house_is_asked_of_the_group_once(self):
        self.assertIn('key: "common_house"', self.fields)
        self.assertIn('["new", "In the new building"]', self.fields)
        kept_as = self.fields[self.fields.index('key: "kept_as"'):]
        self.assertIn('dataset.role !== "cohousing"', kept_as[:kept_as.index("info:")])


class CommonHouseInEveryOption(unittest.TestCase):
    SITE = {"id": "t", "address": "1 Test St", "zoning_district": "R1-1", "municipality": "Vancouver", "frontage_m": 15.24,
            "depth_m": 38.1, "site_area_m2": 580.6, "context": {"lane_behind": True}}

    def design(self, site, r11):
        return suggest.read_design(site, ON, {"tenure": "secured_market_rental", "r11": r11})["design"]

    def test_a_bylaw_form_gives_its_ground_floor_to_the_shared_rooms(self):
        for scheme in ("single", "courtyard"):
            plain = self.design(self.SITE, {"scheme": scheme})
            new = self.design(dict(self.SITE, common_house="new"), {"scheme": scheme})
            self.assertEqual(plain["r11"]["option"]["ground_use"], "residential", scheme)
            self.assertEqual(new["r11"]["option"]["ground_use"], "collective", scheme)
        # asked otherwise at the third step, the ask stands
        asked = self.design(dict(self.SITE, common_house="new"), {"scheme": "single", "ground": "residential"})
        self.assertEqual(asked["r11"]["option"]["ground_use"], "residential")

    def test_a_catalogue_design_gives_one_home(self):
        plain = self.design(self.SITE, {"scheme": "cmhc", "catalogue": "courtyard_sixplex"})["r11"]["option"]
        new = self.design(dict(self.SITE, common_house="new"), {"scheme": "cmhc", "catalogue": "courtyard_sixplex"})["r11"]["option"]
        self.assertEqual(new["units"], plain["units"] - 1)
        self.assertEqual(sum(new["mix"][k] for k in ("b3", "b2", "b1", "b0")), new["units"])
        self.assertEqual(new["common_home"]["building"], "Rear building", "the smaller building's smallest home")
        cells = [u for b in new["blocks"] for u in b.get("unit_list") or [] if u.get("kind") == "common"]
        self.assertEqual(len(cells), 1)
        self.assertTrue(any("common house" in n for n in new["notes"]))
        # the third step's own answer stands over the site's, both ways
        kept = self.design(dict(self.SITE, common_house="new"), {"scheme": "cmhc", "catalogue": "courtyard_sixplex", "common_home": False})
        self.assertEqual(kept["r11"]["option"]["units"], plain["units"])
        self.assertIs(kept["option"]["r11"]["common_home"], False)
        given = self.design(self.SITE, {"scheme": "cmhc", "catalogue": "duplex", "common_home": True})["r11"]["option"]
        self.assertEqual(given["units"], 1)

    def test_one_home_is_not_given(self):
        O = {"units": 1, "mix": {"b3": 1}, "blocks": [{"name": "House", "unit_list": [{"key": "U1", "beds": 3, "area_est_m2": 120}]}]}
        self.assertEqual(limits.r11_common_home(O), O)
        self.assertNotIn("common_home", O, "pure: the design passed in is not changed")

    def test_the_page_offers_it_on_a_catalogue_design(self):
        r11 = (UI / "r11.js").read_text(encoding="utf-8")
        self.assertIn("function commonHome(R)", r11)
        self.assertIn("data-r11-common-home", r11)
        self.assertIn('"common", "common_home"]', (UI / "architect.js").read_text(encoding="utf-8"))


class EveryBuildingOnTheSite(unittest.TestCase):
    def test_one_axonometric_with_both_buildings_on_the_lot(self):
        site = dict(CommonHouseInEveryOption.SITE)
        d = suggest.read_design(site, ON, {"tenure": "secured_market_rental", "r11": {"scheme": "courtyard"}})["design"]
        opt = d["option"]
        rules = load_rules()
        led = engine.evaluate(site, opt, ON, rules)
        m = massing.build(site, opt, led)
        L = layout.solve(site, opt, led, m)
        if not L.get("others"):
            self.skipTest("the courtyard form drew one building here")
        S = layout.sheets(L, site, m, led)
        xml.dom.minidom.parseString(S["axon"])
        self.assertEqual(S["axon"].count("<svg"), 1)
        self.assertIn("Front building", S["axon"])
        self.assertIn("Rear building", S["axon"])
        self.assertIn('stroke-dasharray="12 3 2 3 2 3"', S["axon"], "the lot line on the ground")

    def test_the_homes_board_draws_the_lot_and_what_is_round_it(self):
        js = (UI / "homes-board.js").read_text(encoding="utf-8")
        self.assertIn("function siteHtml(", js)
        self.assertIn('class="hb-lot"', js)
        self.assertIn('stroke-dasharray="12 3 2 3 2 3"', js, "the property line, long dash and two dots")
        self.assertIn("ctx.buildings", js, "the neighbours")
        self.assertIn('clipPath id="hb-clip"', js)
        # the dimension chains run from lot line to lot line
        self.assertIn("...(bb ? [r2(bb[1]), r2(bb[3])] : [])", js)
        self.assertIn("...(bb ? [r2(bb[0]), r2(bb[2])] : [])", js)


if __name__ == "__main__":
    unittest.main()
