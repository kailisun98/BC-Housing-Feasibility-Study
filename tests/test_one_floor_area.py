"""One floor area on every screen and in the package (8 Dec 2026, an architects' panel, fix 1 of its report,
docs/user-tests-2026-12-08/architects.md). Before: a tower with no plate given was drawn at the placeholder plate times
its storeys whatever floor area its option asked (14,727 m² asked, 9,750 m² drawn); a step-back cut the floors but not
the mass's own total; a form of two buildings gave the first building's footprint as the coverage; the title block
divided the option's floor area by the lot where the ledger counted a building kept; the area schedule left the white
its blocks did not cover out of the gross; and the package printed the drawing's FSR beside the ledger's status.

The lots are invented, with no address."""

import re
import unittest
from datetime import date
from pathlib import Path

from ffm import checks, engine, layout, massing, package

ROOT = Path(__file__).resolve().parents[1]
UI = ROOT / "ffm" / "ui"
ON = date(2026, 12, 8)
# a large RM-4 lot with no address: room for a tower plate
BIG = {"id": "test-big-lot", "zoning_district": "RM-4", "site_area_m2": 2400.0, "frontage_m": 40.0, "depth_m": 60.0}
# an R1-1 lot drawn as a polygon, so a form of buildings stands in the plate box
R11 = {"id": "test-r11-lot", "zoning_district": "R1-1", "site_area_m2": 555.0, "frontage_m": 15.0, "depth_m": 37.0,
       "boundary_m": [[0, 0], [15, 0], [15, 37], [0, 37]]}


def text(name):
    return (UI / name).read_text(encoding="utf-8")


def proposed(site, option):
    ledger = engine.evaluate(site, option, ON)
    m = massing.build(site, option, ledger)
    return ledger, m, next(x for x in m["masses"] if x["name"] == "proposed")


class TowerPlate(unittest.TestCase):
    def test_the_plate_is_given_else_the_floor_area_else_a_placeholder(self):
        self.assertEqual(checks.tower_plate_of({"tower_plate_m2": 700, "gfa_m2": 9000, "storeys": 15}), {"m2": 700.0, "basis": "given"})
        self.assertEqual(checks.tower_plate_of({"gfa_m2": 9000, "storeys": 15}), {"m2": 600.0, "basis": "floor area"})
        self.assertEqual(checks.tower_plate_of({"storeys": 15}), {"m2": 650.0, "basis": "placeholder"})
        # never under the least plate the massing draws
        self.assertEqual(checks.tower_plate_of({"gfa_m2": 3000, "storeys": 24})["m2"], checks.TOWER_PLATE_MIN_M2)
        # over a podium the placeholder stands where the floor area leaves the podium at least as large
        self.assertEqual(checks.tower_plate_of({"gfa_m2": 15 * 700, "storeys": 15, "podium_storeys": 3}), {"m2": 650.0, "basis": "placeholder"})
        self.assertEqual(checks.tower_plate_of({"gfa_m2": 15 * 500, "storeys": 15, "podium_storeys": 3})["basis"], "floor area")

    def test_a_tower_with_no_plate_given_draws_the_floor_area_asked(self):
        opt = {"id": "t", "building_type": "tower", "storeys": 15, "height_m": 49.5, "gfa_m2": 9000, "setbacks_m": {"front": 3, "side": 3, "rear": 3}}
        ledger, _, pm = proposed(BIG, opt)
        self.assertAlmostEqual(pm["gfa_m2"], 9000, delta=1.0, msg="the placeholder plate drew 650 × 15 = 9,750 m²")
        self.assertEqual(pm["tower"]["plate_basis"], "floor area")
        self.assertNotIn("gfa_asked_m2", pm)
        # the tower guidelines read the plate the massing draws
        tg = next(r for r in ledger["results"] if r.get("check") == "tower_guidelines")
        self.assertAlmostEqual(tg["values"]["tower_plate_m2"], pm["tower"]["area_m2"], delta=0.5)
        self.assertEqual(tg["values"]["tower_plate_basis"], "floor area")
        self.assertFalse(tg["values"]["tower_plate_is_placeholder"])

    def test_a_tower_drawn_past_the_floor_area_says_what_was_asked(self):
        # 24 storeys of 3,000 m² is 125 m² a floor, under the least plate: drawn larger, the asked figure on the mass
        opt = {"id": "t", "building_type": "tower", "storeys": 24, "height_m": 72.0, "gfa_m2": 3000, "setbacks_m": {"front": 3, "side": 3, "rear": 3}}
        _, m, pm = proposed(BIG, opt)
        self.assertAlmostEqual(pm["gfa_m2"], 24 * checks.TOWER_PLATE_MIN_M2, delta=24)
        self.assertEqual(pm["gfa_asked_m2"], 3000.0)
        self.assertTrue(any("against the option's 3,000 m²" in w for w in m["warnings"]))


class StepBack(unittest.TestCase):
    OPT = {"id": "s", "building_type": "apartment", "storeys": 6, "height_m": 19.8, "gfa_m2": 6000, "setbacks_m": {"front": 3, "side": 3, "rear": 3},
           "massing": {"steps": [{"from_level": 5, "front": 3.0, "rear": 0, "left": 0, "right": 0}]}}

    def test_the_mass_counts_its_tiers(self):
        _, _, pm = proposed(BIG, self.OPT)
        self.assertEqual(len(pm["tiers"]), 2)
        tiers = sum(t["width_m"] * t["depth_m"] * t["storeys"] for t in pm["tiers"])
        self.assertAlmostEqual(pm["gfa_m2"], tiers, delta=0.5)
        self.assertAlmostEqual(pm["plates_m2"], pm["plate_area_m2"] * 6, delta=1.0)
        self.assertLess(pm["gfa_m2"], pm["plates_m2"])
        self.assertAlmostEqual(pm["fsr"], pm["gfa_m2"] / BIG["site_area_m2"], places=3)
        self.assertIn("stepped back", pm["label"])

    def test_capacity_takes_the_cut_outs_off_the_plates_once(self):
        m = {"masses": [{"name": "proposed", "plate_area_m2": 1000.0, "storeys": 6, "plates_m2": 6000.0, "gfa_m2": 5800.0, "height_m": 19.8}]}
        c = layout.capacity({"site_area_m2": 2400.0}, m, {"fsr": 3.0}, 200.0)
        self.assertEqual(c["gfa_m2"], 5800.0, "the step's 200 m² came off twice: 5,600")
        # a mass with no steps as before
        m["masses"][0].pop("plates_m2")
        m["masses"][0]["gfa_m2"] = 6000.0
        self.assertEqual(layout.capacity({"site_area_m2": 2400.0}, m, {"fsr": 3.0}, 200.0)["gfa_m2"], 5800.0)


class AreaSchedule(unittest.TestCase):
    def test_the_white_the_blocks_leave_is_spare_and_the_gross_is_the_plate_less_its_cut_outs(self):
        L = {"plate": {"width_m": 10.0, "depth_m": 10.0}, "program": [],
             "floors": [{"level": 0, "name": "Ground floor", "zones": [{"block": "one_bed", "unit": "one_bed", "area_m2": 54.0}, {"block": "void", "area_m2": 20.0}]}]}
        s = layout.area_schedule(L)
        self.assertAlmostEqual(s["totals"]["gross_m2"], 80.0, places=1)
        self.assertAlmostEqual(s["totals"]["m2"]["spare"], 26.0, places=1)

    def test_a_floor_drawn_full_is_unchanged(self):
        L = {"plate": {"width_m": 6.0, "depth_m": 10.0}, "program": [], "floors": [{"level": 0, "name": "Ground floor", "zones": [{"block": "one_bed", "unit": "one_bed", "area_m2": 60.0}]}]}
        s = layout.area_schedule(L)
        self.assertAlmostEqual(s["totals"]["gross_m2"], 60.0, places=1)
        self.assertEqual(s["totals"]["m2"]["spare"], 0.0)

    def test_a_solved_tower_sums_to_the_mass(self):
        opt = {"id": "t", "building_type": "tower", "storeys": 12, "height_m": 39.6, "gfa_m2": 7200, "setbacks_m": {"front": 3, "side": 3, "rear": 3},
               "units": {"studio": 20, "one_bed": 40, "two_bed": 20}}
        ledger, m, pm = proposed(BIG, opt)
        lay = layout.solve(BIG, opt, ledger, m)
        self.assertAlmostEqual(lay["area_schedule"]["totals"]["gross_m2"], pm["gfa_m2"], delta=max(2.0, 0.002 * pm["gfa_m2"]))


class Buildings(unittest.TestCase):
    def test_coverage_counts_every_building(self):
        opt = {"id": "b", "storeys": 3, "height_m": 10.5, "gfa_m2": 400, "setbacks_m": {"front": 4.9, "side": 1.2, "rear": 1.5},
               "massing": {"buildings": [{"key": "front", "name": "Front building", "dx": 0, "dy": 0, "w": 9.0, "d": 10.0, "storeys": 3, "height_m": 10.5},
                                         {"key": "rear", "name": "Rear building", "dx": 0, "dy": 0, "w": 9.0, "d": 6.0, "storeys": 2, "height_m": 7.5, "at": "rear"}]}}
        _, _, pm = proposed(R11, opt)
        self.assertEqual(len(pm["buildings"]), 2)
        self.assertAlmostEqual(pm["coverage_m2"], 9 * 10 + 9 * 6, places=1)
        self.assertAlmostEqual(pm["gfa_m2"], 9 * 10 * 3 + 9 * 6 * 2, places=1)

    def test_one_building_keeps_the_mass_record_as_committed(self):
        # one building covers its own outline, which the page reads; the committed massing.json files compare
        opt = {"id": "a", "building_type": "apartment", "storeys": 6, "height_m": 19.8, "gfa_m2": 6000, "setbacks_m": {"front": 3, "side": 3, "rear": 3}}
        _, _, pm = proposed(BIG, opt)
        self.assertNotIn("coverage_m2", pm)
        self.assertNotIn("gfa_asked_m2", pm)


class KeptHouse(unittest.TestCase):
    def test_the_mass_says_the_floor_kept_its_fsr_counts(self):
        site = {**R11, "keep_existing_buildings": True, "kept_floor_area_m2": 180.0}
        opt = {"id": "k", "storeys": 2, "height_m": 7.0, "gfa_m2": 120, "setbacks_m": {"front": 4.9, "side": 1.2, "rear": 1.5}}
        ledger, _, pm = proposed(site, opt)
        kept = checks.kept_floor_m2(site)
        if not kept:
            self.skipTest("the site's kept floor is not counted on this lot")
        self.assertEqual(pm["kept_floor_m2"], round(kept, 1))
        self.assertAlmostEqual(pm["fsr"], (pm["gfa_m2"] + kept) / site["site_area_m2"], places=3)


class PackageRows(unittest.TestCase):
    def test_a_drawn_floor_area_past_the_option_stands_on_its_own_figure(self):
        rows = [{"figure": "Floor space ratio", "proposed": 2.4, "limit": 2.4, "limit_kind": "maximum", "status": "pass", "unit": ""},
                {"figure": "Building height", "proposed": 20.0, "limit": 21.0, "limit_kind": "maximum", "status": "pass", "unit": "m"}]
        m = {"masses": [{"name": "proposed", "gfa_m2": 6000.0, "fsr": 2.5, "height_m": 20.0}]}
        package._drawn(rows, m, False, {"site_area_m2": 2400.0}, {"gfa_m2": 5760.0}, [])
        self.assertEqual(rows[0]["drawn"], 2.5)
        self.assertEqual(rows[0]["drawn_status"], "fail")
        self.assertNotIn("drawn", rows[1], "the height drawn is the height asked")

    def test_the_same_floor_area_leaves_the_row_as_the_ledger_has_it(self):
        rows = [{"figure": "Floor space ratio", "proposed": 2.4, "limit": 3.0, "limit_kind": "maximum", "status": "pass", "unit": ""}]
        package._drawn(rows, {"masses": [{"name": "proposed", "gfa_m2": 5760.4, "fsr": 2.4}]}, False, {"site_area_m2": 2400.0}, {"gfa_m2": 5760.0}, [])
        self.assertNotIn("drawn", rows[0])

    def test_a_cd1s_own_site_area_is_kept(self):
        # the check read the FSR on 2,000 m² (a by-law's fixed area), the lot is 2,400 m²: the drawn FSR moves on 2,000
        rows = [{"figure": "Floor space ratio", "proposed": 3.0, "limit": 3.5, "limit_kind": "maximum", "status": "pass", "unit": ""}]
        res = [{"check": "district_outright_fsr", "status": "pass", "values": {"site_area_m2": 2000.0, "fsr_site_area_fixed": True}}]
        package._drawn(rows, {"masses": [{"name": "proposed", "gfa_m2": 7000.0}]}, False, {"site_area_m2": 2400.0}, {"gfa_m2": 6000.0}, res)
        self.assertEqual(rows[0]["drawn"], 3.5)
        self.assertEqual(rows[0]["drawn_status"], "pass")


class Page(unittest.TestCase):
    def test_every_screen_takes_the_floor_area_from_the_engine(self):
        self.assertRegex(text("core/util.js"), r"export function floorOf\(ledger, massing\)")
        for name in ("memo/memo.js", "memo/plain.js", "memo/side-by-side.js", "memo/enquiry.js"):
            src = text(name)
            self.assertIn("floorOf", src, name)
            self.assertNotRegex(src, r"gfa_m2\s*/\s*[\w.]*site_area_m2", f"{name} works out an FSR of its own")

    def test_the_package_and_the_tables_print_the_drawn_figure_and_its_standing(self):
        pre = text("preapp.js")
        self.assertIn("r.drawn != null ? { ...r, asked: r.proposed, proposed: r.drawn, status: r.drawn_status || r.status }", pre)
        self.assertIn("pm.coverage_m2", pre)
        for name in ("memo/guidelines.js", "memo/architect-read.js"):
            self.assertIn("r.drawn_status || r.status", text(name), name)

    def test_the_caption_reads_every_building_and_every_tier(self):
        src = text("figures/cards.js")
        body = src[src.index("export function plateWords"):src.index("export function massLine")]
        self.assertIn("x.buildings", body)
        self.assertIn("x.tiers", body)
        self.assertRegex(src, r"\$\{blds\.length\} buildings")


if __name__ == "__main__":
    unittest.main()
