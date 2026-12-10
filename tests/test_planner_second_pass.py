"""The planner's walk of 8 Dec 2026, second pass: the levies estimate, height and storeys in the area's totals, and the
pieces of the planner's page the fixes rest on (the zoning key, the block or corridor, the exports)."""

import re
import unittest
from datetime import date
from pathlib import Path

from ffm import area, levies

UI = Path(__file__).resolve().parent.parent / "ffm" / "ui"


class Levies(unittest.TestCase):
    def test_bands_and_sum(self):
        L = levies.estimate([{"id": "a", "fsr": 2.5, "gfa_m2": 1500, "zoned_gfa_m2": 600},
                             {"id": "b", "fsr": 1.0, "gfa_m2": 400, "zoned_gfa_m2": None}], "other", date(2026, 12, 8))
        self.assertEqual(L["rates_from"], "2026-09-30")
        self.assertFalse(L["verified"])
        self.assertEqual(L["by_band_m2"], {"high": 1500, "low": 400})
        self.assertEqual(L["dcl_cad"], round(1500 * 214.89 + 400 * 81.13))
        self.assertEqual(L["acc_cad"], round(1500 * 107.64 + 400 * 24.97))
        self.assertEqual(L["total_cad"], L["dcl_cad"] + L["acc_cad"])
        self.assertEqual(L["base_m2"], 1900)
        self.assertEqual(L["added_m2"], 900)          # the lot not assessed as zoned is left out of the added area
        self.assertTrue(any("confirm" in n for n in L["notes"]))
        self.assertTrue(all(s["url"].startswith("https://") for s in L["sources"]))

    def test_band_edges(self):
        self.assertEqual(levies.band(1.2), "low")
        self.assertEqual(levies.band(1.21), "mid")
        self.assertEqual(levies.band(1.5), "mid")
        self.assertEqual(levies.band(1.51), "high")

    def test_no_amenity_charge_before_it_starts(self):
        L = levies.estimate([{"id": "a", "fsr": 1.0, "gfa_m2": 300, "zoned_gfa_m2": 200}], "other", "2026-03-01")
        self.assertIsNone(L["acc_cad"])
        self.assertEqual(L["total_cad"], L["dcl_cad"])
        self.assertTrue(any("30 Sep 2026" in n for n in L["notes"]))

    def test_social_housing_exempt_with_what_it_would_be(self):
        L = levies.estimate([{"id": "a", "fsr": 3.0, "gfa_m2": 1000, "zoned_gfa_m2": 500}], "social_housing", date(2026, 12, 8))
        self.assertTrue(L["exempt"])
        self.assertEqual(L["total_cad"], 0)
        self.assertGreater(L["would_be_cad"], 0)

    def test_nothing_to_charge(self):
        self.assertIsNone(levies.estimate([], "other", date(2026, 12, 8)))
        self.assertIsNone(levies.estimate([{"id": "a", "fsr": 1, "gfa_m2": 0}], "other", date(2026, 12, 8)))
        self.assertIsNone(levies.estimate([{"id": "a", "fsr": 1, "gfa_m2": 100}], "other", date(2025, 1, 1)))


class HeightInTotals(unittest.TestCase):
    def test_tallest_and_lowest(self):
        lots = [{"area_m2": 500, "as_zoned": {"assessed": True, "homes": 4, "gfa_m2": 400, "height_m": 10.7, "storeys": 3}},
                {"area_m2": 600, "as_zoned": {"assessed": True, "homes": 6, "gfa_m2": 700, "height_m": 21.3, "storeys": 6}},
                {"area_m2": 600, "as_zoned": {"assessed": False, "homes": 0, "gfa_m2": None, "height_m": None, "storeys": None}}]
        T = area._totals(lots, "as_zoned")
        self.assertEqual((T["height_m"], T["height_low_m"], T["storeys"], T["storeys_low"]), (21.3, 10.7, 6, 3))
        self.assertEqual(T["lots_not_assessed"], 1)


class PlannerPage(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.js = (UI / "planner.js").read_text(encoding="utf-8")
        cls.sc = (UI / "planner-scenarios.js").read_text(encoding="utf-8")

    def test_zoning_named_and_keyed(self):
        self.assertIn("pl-zone-n", self.js)
        self.assertIn("pl-zkeys", self.js)
        self.assertIn("<optgroup", self.js)

    def test_height_rows(self):
        self.assertIn('["Height, m", "height_m"', self.js)
        self.assertIn('["Storeys", "storeys"', self.js)

    def test_block_and_corridor(self):
        for name in ("chooseArea", "startDraw", "finishDraw", "areaShape"):
            self.assertRegex(self.js, rf"function {name}\(")
        self.assertIn("assemble: !V.lotByLot", self.js)

    def test_a_scenario_is_kept_once(self):
        self.assertIn("sameScenario", self.js)
        self.assertRegex(self.sc, r"export function sameScenario\(")

    def test_exports(self):
        self.assertIn('fetch("api/pdf"', self.js)
        self.assertRegex(self.sc, r"export function downloadComparison\(")
        self.assertRegex(self.sc, r"export function downloadView\(")
        self.assertIn("levyHtml(R)", self.js)

    def test_area_link_round_trip_shape(self):
        # areaParam writes block~lat,lon~… or corridorNN~…; areaOfParam reads the same
        self.assertRegex(self.sc, r'`corridor\$\{Math\.round')
        self.assertIn('"block"', self.sc)


class Workbook(unittest.TestCase):
    def test_zip_layout(self):
        src = (UI / "xlsx.js").read_text(encoding="utf-8")
        for part in ("[Content_Types].xml", "xl/workbook.xml", "xl/styles.xml", "xl/_rels/workbook.xml.rels", "_rels/.rels"):
            self.assertIn(part, src)
        self.assertTrue(re.search(r"0x04034b50", src) and re.search(r"0x06054b50", src))


class SchemeInOneColumn(unittest.TestCase):
    """9 Dec 2026, Kai, on a scheme sent to the planner (703-721 Heatley Ave): the drawing's title ran across the view,
    the dimensions belong to the plan, and the sheet wants the scheme summed up, a list to resolve, and the steps folded
    (Kai chose the one-column wireframe)."""

    @classmethod
    def setUpClass(cls):
        cls.pl = (UI / "planner.js").read_text(encoding="utf-8")

    def test_the_schemes_name_is_short(self):
        # the drawing's label went later the same day (test_one_building_inside_the_limit); the sheet's name stays short
        self.assertIn('label: `${made.revision || "A scheme"} · ${shortAddress(', self.pl)
        # a range on one street, else the first and how many more
        self.assertIn("return `${ns[0]}–${ns[ns.length - 1]} ${m[0][2]}`;", self.pl)

    def test_the_yards_depths_are_the_plans(self):
        self.assertNotIn('class="ax-yard-n"', self.pl)
        self.assertIn('className: `pl-yard-n', self.pl)

    def test_the_sheet_sums_it_up_and_lists_what_to_resolve(self):
        self.assertIn('${V.scheme ? "A scheme from an architect" : "Test a rezoning"}', self.pl)
        self.assertIn('<div class="pl-tiles">', self.pl)
        self.assertIn("For you to resolve", self.pl)
        self.assertIn("/City of Vancouver/i.test(i.contact) ? mine : others", self.pl)
        # the ticks became an outcome per item, kept in planner-responses.js (9 Dec 2026); the old ticks are still read
        self.assertIn('OLD_KEY = "ffm.planner.resolved"', (UI / "planner-responses.js").read_text(encoding="utf-8"))
        self.assertIn('<details class="pl-steps-fold"', self.pl)

    def test_the_architects_district_and_tenure_are_read_from_the_start(self):
        open_ = self.pl.split("function standScheme(")[1].split("\n}\n")[0]      # openScheme hands the scheme to it (9 Dec 2026)
        self.assertIn('V.scheme.asked_district && testableDistricts().includes(V.scheme.asked_district)', open_)
        self.assertIn("V.tenure = V.scheme.tenure", open_)

    def test_one_building_inside_the_limit(self):
        # 9 Dec 2026, Kai: "two purple boxes? and a blue box? this is very confusing": the stepped scheme is one building
        # said once, the tested envelope an outline with no label, the as-zoned cage left off under a tested district
        self.assertIn("const limitOnly = !!SR;", self.pl)
        self.assertIn('"ax-env limit"', self.pl)
        self.assertIn("if (!limitOnly) label(e.ring", self.pl)
        self.assertIn("!(limitOnly && (V.tested || ownGiven()))", self.pl)
        # and no label over the scheme (Kai: "you can hide this text above the massing"); the sheet says it is stepped
        self.assertIn("One building, stepped:", self.pl)
        self.assertNotIn('"The scheme"} · ${fmtNum(g.height_m)} m', self.pl)
        css = (UI / "app.css").read_text(encoding="utf-8")
        self.assertIn(".ax-env.limit .cage-top", css)
        # its edges a hairline at any zoom (Kai: "the linework also feels very thick")
        self.assertRegex(css, r"\.ax-scheme\.side, \.ax-scheme\.top \{[^}]*vector-effect: non-scaling-stroke")

    def test_planning_items_first_and_the_rezoning_compared(self):
        # Kai: "highlight the changes to resolve that are specifically in the ballpark for planning dept" and "below the
        # existing column, show a highlighted comparison of what has been proposed as changes with a rezoning"
        self.assertIn("function planningOwns(it, S)", self.pl)
        self.assertIn("(b.planning - a.planning)", self.pl)
        # since the sheet's UX pass (9 Dec 2026) planning's items sit under their own label, not a tag on each
        self.assertIn('group(`For planning · ${plan.length}`, plan, 0)', self.pl)
        self.assertIn("function rezoningParts(SR)", self.pl)
        self.assertIn("const rz = rezoningParts(SR);", self.pl)
        self.assertIn("What the rezoning changes", self.pl)

    def test_open_items_travel_with_the_scheme_but_not_to_the_engine(self):
        self.assertIn("open_items: (pkg.open_items || [])", self.pl)
        self.assertIn("const { from, address, zoning, option_name, route, open_items, homes_brief, ...asked } = V.scheme;", self.pl)


if __name__ == "__main__":
    unittest.main()
