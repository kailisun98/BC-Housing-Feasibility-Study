"""Wish list piece 2, keep the house (5 Dec 2026, Kai: "a kept building leaves the plate and its floor counts toward the
FSR, with an open item for the City. A cohousing group can name it the common house").

The kept floor (checks.kept_floor), counted in the FSR; the plate box clear of the kept outline (massing, and the
suggester's twin); the suggested floor area less the kept floor where the FSR governs; the City's open item
(coverage.kept_building); the cohousing group's common house (cohousing.common_house, guide, read); the page twins."""

import json
import unittest
from datetime import date
from pathlib import Path

from ffm import boundary, checks, cohousing, engine, layout, massing, proforma, suggest
from ffm.rules_loader import load_rules

ROOT = Path(__file__).resolve().parents[1]
ON = date(2026, 12, 5)
RULES = load_rules()
SITE = json.loads((ROOT / "sites/998-e-19th-ave.json").read_text(encoding="utf-8"))
OPTION = {k: v for k, v in json.loads((ROOT / "options/998-e-19th-ave-as-approved.json").read_text(encoding="utf-8")).items()
          if k != "permit_issued_on"}     # a permit issued settles what stays on the lot; these tests read the open item
HOUSE = {"id": 7, "building": "house", "height_m": 7.2, "levels": None, "footprint_m2": 96.0,
         "polygon": [[10.0, 8.0], [22.0, 8.0], [22.0, 16.0], [10.0, 16.0]]}


def kept(site=SITE, house=HOUSE, **more):
    return dict(site, osm={**(site.get("osm") or {}), "buildings_on_site_omitted": [house] if house else []}, keep_existing_buildings=True, **more)


def overlaps(a, b):
    return a["x"] < b["x"] + b["w"] - 1e-6 and b["x"] < a["x"] + a["w"] - 1e-6 and a["y"] < b["y"] + b["d"] - 1e-6 and b["y"] < a["y"] + a["d"] - 1e-6


def open_item(led, rule_id):
    return next((u for u in led["summary"]["answers"]["unsure"] if u["rule_id"] == rule_id), None)


class KeptFloor(unittest.TestCase):
    def test_nothing_kept_reads_nothing(self):
        self.assertIsNone(checks.kept_floor(dict(SITE, keep_existing_buildings=False)))
        self.assertEqual(checks.kept_floor_m2(SITE), 0.0)

    def test_the_footprint_times_its_storeys_from_its_height(self):
        k = checks.kept_floor(kept())
        self.assertEqual((k["floor_m2"], k["storeys"], k["basis"]), (192.0, 2, "footprint"))      # 96 m² × round(7.2 / 3)
        self.assertIn("placeholder", k["words"])

    def test_recorded_levels_come_before_the_height(self):
        self.assertEqual(checks.kept_floor(kept(house=dict(HOUSE, levels=3)))["floor_m2"], 288.0)

    def test_the_figure_entered_stands_first(self):
        k = checks.kept_floor(kept(kept_floor_area_m2=150))
        self.assertEqual((k["floor_m2"], k["basis"]), (150.0, "entered"))

    def test_no_outline_and_no_figure_is_not_known(self):
        k = checks.kept_floor(kept(house=None))
        self.assertIsNone(k["floor_m2"])
        self.assertEqual(checks.kept_floor_m2(kept(house=None)), 0.0)

    def test_the_kept_floor_counts_toward_the_fsr(self):
        area, gfa = SITE["site_area_m2"], OPTION["gfa_m2"]
        self.assertAlmostEqual(checks.fsr(kept(), OPTION), (gfa + 192.0) / area)
        led = engine.evaluate(kept(), OPTION, ON, RULES)
        r = next(r for r in led["results"] if r.get("check") == "district_outright_fsr" and r["status"] != "not_applicable")
        self.assertEqual((r["values"]["kept_floor_m2"], r["values"]["new_gfa_m2"]), (192.0, gfa))


class TheCityConfirms(unittest.TestCase):
    def test_a_known_floor_is_a_conditional_item_for_the_city(self):
        u = open_item(engine.evaluate(kept(), OPTION, ON, RULES), "coverage.kept_building")
        self.assertEqual(u["status"], "conditional")
        self.assertIn("counted toward the floor space ratio", u["finding"])
        self.assertIn("3 m", u["finding"])                       # the placeholder gap, said
        self.assertIn("Development and Building Services Centre", u["action"])

    def test_an_unknown_floor_asks_for_the_figure(self):
        u = open_item(engine.evaluate(kept(house=None), OPTION, ON, RULES), "coverage.kept_building")
        self.assertEqual(u["status"], "uncertain")
        self.assertIn("enter the kept building's floor area", u["action"])

    def test_the_common_house_is_named(self):
        u = open_item(engine.evaluate(kept(kept_as="common_house"), OPTION, ON, RULES), "coverage.kept_building")
        self.assertIn("as the group's common house", u["finding"])

    def test_a_permit_issued_settles_it(self):
        led = engine.evaluate(kept(), dict(OPTION, permit_issued_on="2025-03-01"), ON, RULES)
        self.assertIsNone(open_item(led, "coverage.kept_building"))

    def test_a_cleared_lot_has_no_item(self):
        self.assertIsNone(open_item(engine.evaluate(dict(SITE, keep_existing_buildings=False), OPTION, ON, RULES), "coverage.kept_building"))


class ThePlateStandsClear(unittest.TestCase):
    def grown(self, ring):
        x0, y0, x1, y1 = boundary.bbox(ring)
        g = massing.KEPT_GAP_M
        return {"x": x0 - g, "y": y0 - g, "w": x1 - x0 + 2 * g, "d": y1 - y0 + 2 * g}

    def test_the_rectangle_lot(self):
        site = kept()
        m = massing.build(site, OPTION, engine.evaluate(site, OPTION, ON, RULES))
        box = m["envelope"]["box"]
        self.assertFalse(overlaps(box, self.grown(HOUSE["polygon"])))
        self.assertEqual(m["envelope"]["clear_of_kept_m"], massing.KEPT_GAP_M)
        for mass in m["masses"]:
            xs = [p[0] for p in mass["footprint"]]
            ys = [p[1] for p in mass["footprint"]]
            self.assertFalse(overlaps({"x": min(xs), "y": min(ys), "w": max(xs) - min(xs), "d": max(ys) - min(ys)}, self.grown(HOUSE["polygon"])), mass["name"])

    def test_a_drawn_lot_polygon(self):
        house = dict(HOUSE, polygon=[[4.0, 28.0], [16.0, 28.0], [16.0, 36.0], [4.0, 36.0]])
        site = kept(dict(SITE, frontage_m=20.0, depth_m=40.0, site_area_m2=800.0, boundary_m=[[0, 0], [20, 0], [20, 40], [0, 40]]), house=house)
        m = massing.build(site, OPTION, engine.evaluate(site, OPTION, ON, RULES))
        box = m["envelope"]["box"]
        self.assertFalse(overlaps(box, self.grown(house["polygon"])))
        self.assertLessEqual(box["y"] + box["d"], 25.0 + 1e-6)     # in front of the house, 3 m short of it
        self.assertFalse(any("wing" in w for w in m["warnings"]))

    def test_the_suggester_finds_the_same_plate(self):
        house = dict(HOUSE, polygon=[[4.0, 28.0], [16.0, 28.0], [16.0, 36.0], [4.0, 36.0]])
        site = kept(dict(SITE, frontage_m=20.0, depth_m=40.0, site_area_m2=800.0, boundary_m=[[0, 0], [20, 0], [20, 40], [0, 40]]), house=house)
        sb = OPTION["setbacks_m"]
        m = massing.build(site, dict(OPTION, setbacks_m=sb), engine.evaluate(site, OPTION, ON, RULES))
        p = suggest._plate(site, sb)
        self.assertAlmostEqual(p["area"], m["envelope"]["box"]["area_m2"], delta=1.0)
        self.assertIn("clear of the kept building", p["how"])

    def test_nothing_kept_leaves_the_plate_as_it_was(self):
        m = massing.build(SITE, OPTION, engine.evaluate(SITE, OPTION, ON, RULES))
        self.assertNotIn("clear_of_kept_m", m["envelope"])
        self.assertNotIn("existing", m["lot"])

    def test_the_common_house_is_marked_on_the_lot(self):
        site = kept(kept_as="common_house")
        self.assertEqual(massing.build(site, OPTION, engine.evaluate(site, OPTION, ON, RULES))["lot"]["existing_as"], "common_house")

    def test_each_mass_counts_the_kept_floor_in_its_fsr_and_the_outright_one_leaves_it(self):
        site = kept()
        m = massing.build(site, OPTION, engine.evaluate(site, OPTION, ON, RULES))
        m0 = massing.build(SITE, OPTION, engine.evaluate(SITE, OPTION, ON, RULES))
        area = SITE["site_area_m2"]
        by = {x["name"]: x for x in m["masses"]}
        self.assertAlmostEqual(by["proposed"]["fsr"], (by["proposed"]["gfa_m2"] + 192.0) / area, places=3)
        self.assertAlmostEqual(by["outright"]["fsr"], (by["outright"]["gfa_m2"] + 192.0) / area, places=3)
        self.assertEqual(by["outright"]["kept_floor_m2"], 192.0)
        o0 = next(x for x in m0["masses"] if x["name"] == "outright")
        self.assertLessEqual(by["outright"]["gfa_m2"], o0["gfa_m2"])

    def test_no_room_is_said_once_and_names_the_kept_building(self):
        # a kept outline across the whole envelope
        house = dict(HOUSE, polygon=[[0.0, 0.0], [75.6, 0.0], [75.6, 37.2], [0.0, 37.2]], footprint_m2=2812.0)
        site = kept(house=house, kept_floor_area_m2=100)
        m = massing.build(site, OPTION, engine.evaluate(site, OPTION, ON, RULES))
        said = [w for w in m["warnings"] if "kept" in w]
        self.assertEqual(len(said), 1, said)
        self.assertIn("no new building is drawn", said[0])
        self.assertFalse(any("smaller setbacks" in w for w in m["warnings"]))
        led = engine.evaluate(site, OPTION, ON, RULES)
        lay = layout.solve(site, OPTION, led, m)
        self.assertEqual(lay["totals"]["clear_of_kept_m"], massing.KEPT_GAP_M)
        from ffm import memo
        item = next((i for i in memo.layout_open_items(lay) if i["title"] == "Floor area drawn under the floor area tested"), None)
        if item:
            self.assertIn("the yards and the building kept leave", item["action"])

    def test_largest_rect_keeps_out_of_every_exclude(self):
        sq = [[0, 0], [30, 0], [30, 30], [0, 30]]
        ex = [{"x": 0, "y": 20, "w": 10, "d": 10}, {"x": 20, "y": 0, "w": 10, "d": 10}]
        r = boundary.largest_rect(sq, 0.5, exclude=ex)
        self.assertTrue(all(not overlaps(r, e) for e in ex))
        self.assertGreater(r["area_m2"], 0)


class TheSuggestionLeavesTheKeptFloor(unittest.TestCase):
    def test_the_floor_area_is_what_the_fsr_leaves(self):
        clear, keep = suggest.suggest(SITE, None, ON), suggest.suggest(kept(), None, ON)
        self.assertEqual(keep["option"]["gfa_m2"], clear["option"]["gfa_m2"] - 192.0)
        self.assertIn("less the 192 m² of the building kept on the lot", keep["fields"]["gfa_m2"]["note"])

    def test_a_kept_house_with_no_floor_known_takes_nothing_off(self):
        self.assertEqual(suggest.suggest(kept(house=None), None, ON)["option"]["gfa_m2"], suggest.suggest(SITE, None, ON)["option"]["gfa_m2"])


class TheCommonHouse(unittest.TestCase):
    SHARED = [{"label": "Common room and kitchen", "area_m2": 60.0}, {"label": "Guest room", "area_m2": 16.0}]

    def setUp(self):
        self.opt = dict(OPTION, cohousing=True, public_funding=False, tenure="other", proponent_type="private")

    def run_of(self, site, opt):
        led = engine.evaluate(site, opt, ON, RULES)
        m = massing.build(site, opt, led)
        lay = layout.solve(site, opt, led, m)
        return cohousing.read(led, lay, proforma.build(site, opt, led, m, lay))

    def test_no_common_house_without_the_answer(self):
        self.assertIsNone(cohousing.common_house(kept(), dict(self.opt, common_house={"shared": self.SHARED})))
        self.assertIsNone(cohousing.common_house(dict(SITE, kept_as="common_house"), self.opt))      # nothing kept

    def test_the_house_holds_the_shared_spaces(self):
        ch = cohousing.common_house(kept(kept_as="common_house"), dict(self.opt, common_house={"shared": self.SHARED}))
        self.assertEqual((ch["floor_m2"], ch["holds_m2"], ch["fits"]), (192.0, 76.0, True))
        big = cohousing.common_house(kept(kept_as="common_house"), dict(self.opt, common_house={"shared": [{"label": "Hall", "area_m2": 300}]}))
        self.assertFalse(big["fits"])
        self.assertIn("more than its 192 m²", big["words"])

    def test_spaces_in_the_house_take_no_new_floor(self):
        site = kept(kept_as="common_house")
        in_new = cohousing.guide(site, dict(self.opt, layout={"extra_programs": self.SHARED}), ON, RULES)
        in_old = cohousing.guide(site, dict(self.opt, layout={"extra_programs": []}, common_house={"shared": self.SHARED}), ON, RULES)
        self.assertEqual(in_old["new_shared_m2"], 0.0)
        self.assertEqual(in_old["shared_m2"], 76.0)
        self.assertEqual({s["in"] for s in in_old["shared"]}, {"common_house"})
        self.assertAlmostEqual(in_old["mixes"][0]["net_for_homes_m2"] - in_new["mixes"][0]["net_for_homes_m2"], 76.0, delta=0.2)
        self.assertEqual(in_old["common_house"]["holds_m2"], 76.0)

    def test_the_groups_table_says_where_the_spaces_are(self):
        site = kept(kept_as="common_house")
        c = self.run_of(site, dict(self.opt, layout={"extra_programs": []}, common_house={"shared": self.SHARED}))
        self.assertEqual(c["new_shared_m2"], 0.0)
        self.assertEqual(c["shared_share"], 0.0)
        self.assertEqual(c["common_house"]["holds_m2"], 76.0)
        self.assertTrue(any("renovating the house kept as the common house" in x for x in c["not_counted"]))
        if c["cost"]:
            self.assertEqual(c["cost"]["shared_cad"], 0)

    def test_a_group_without_a_kept_house_reads_as_before(self):
        c = self.run_of(SITE, dict(self.opt, layout={"extra_programs": self.SHARED}))
        self.assertIsNone(c["common_house"])
        self.assertEqual(c["shared_m2"], c["new_shared_m2"])
        self.assertFalse(any("common house" in x for x in c["not_counted"]))


class PageTwins(unittest.TestCase):
    def read(self, rel):
        return (ROOT / rel).read_text(encoding="utf-8")

    def test_the_questions_at_01(self):
        js = self.read("ffm/ui/fields.js")
        self.assertIn('key: "kept_floor_area_m2"', js)
        self.assertIn('key: "kept_as"', js)
        self.assertIn('["common_house", "The group\'s common house"]', js)

    def test_the_shared_spaces_move_with_the_answer(self):
        js = self.read("ffm/ui/cohousing.js")
        self.assertIn("export function placeShared", js)
        self.assertIn("o.common_house = { shared:", js)
        self.assertIn("placeShared(state.option)", self.read("ffm/ui/route-stage.js"))

    def test_both_servers_ask_the_engine_for_the_groups_guide(self):
        self.assertIn("cohousing.guide(site, option, on)", self.read("ffm/ui/server.py"))
        self.assertIn("cohousing.guide(site, option, date.fromisoformat(as_of))", self.read("ffm/ui/core/engine.js"))

    def test_the_plan_names_the_kept_building(self):
        js = self.read("ffm/ui/figures/plan.js")
        self.assertIn('"Common house"', js)
        self.assertIn('"Kept building"', js)
        # one common house, the largest outline kept as one (on an assembly, the lot's own `as`, 9 Dec 2026)
        self.assertIn("i === commonAt", js)
        self.assertIn("clear of the building kept", self.read("ffm/ui/figures/cards.js"))

    def test_the_memo_twins_say_what_limits_the_plates(self):
        self.assertIn("the yards and the building kept leave", self.read("ffm/ui/memo/answers.js"))
        self.assertIn("the yards and the building kept leave", self.read("ffm/memo.py"))

    def test_a_number_question_is_kept_as_a_number(self):
        self.assertIn('f.type === "number" ? "number"', self.read("ffm/ui/fields.js"))
        js = self.read("ffm/ui/route-stage.js")
        self.assertIn('a.kind === "number" ? (raw === ""', js)
        self.assertIn('if (a.kind === "number") return `<input type="number"', js)
        self.assertIn("leaves no plate inside the yards", js)

    def test_the_gap_is_one_figure(self):
        self.assertEqual(massing.KEPT_GAP_M, 3.0)
        self.assertIn(f"at least {massing.KEPT_GAP_M:g} m", engine.KEPT_GAP_WORDS)


if __name__ == "__main__":
    unittest.main()
