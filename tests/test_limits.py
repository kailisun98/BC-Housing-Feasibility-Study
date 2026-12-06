"""Wish list piece 3, the architect's limits first (5 Dec 2026, Kai: "plan, section and limits table by tenure as soon
as a site is used, plus 'fill the envelope'").

The limits sheet (ffm/limits.py): each figure by tenure where the schedule reads tenures differently, with its clause
and pages; the fill for each tenure, whole storeys under the height cut to the FSR; the pre-run massing that FIG 01 and
FIG 02 draw; the run agreeing with the fill; and the page twins."""

import json
import re
import unittest
from datetime import date
from pathlib import Path

from ffm import engine, limits, pages, suggest
from ffm.rules_loader import load_rules

ROOT = Path(__file__).resolve().parents[1]
ON = date(2026, 12, 5)
RULES = load_rules()
# a mid-block C-2A lot the size of the 5 Dec walk-through's (9.4 × 25.1 m, 235.5 m²), with no address
C2A = {"id": "c2a-test", "zoning_district": "C-2A", "site_area_m2": 235.5, "frontage_m": 9.4, "depth_m": 25.1}
RM1 = json.loads((ROOT / "sites/998-e-19th-ave.json").read_text(encoding="utf-8"))


def read(site):
    return suggest.read_site(site, ON, RULES)["limits"]


def row(L, figure):
    return next((r for r in L["rows"] if r["figure"] == figure), None)


class TheSheet(unittest.TestCase):
    def test_c2a_reads_the_tenures_apart(self):
        L = read(C2A)
        fsr = row(L, "Floor space ratio")
        self.assertEqual(fsr["by_tenure"]["secured_market_rental"]["value"], 3.5)
        self.assertEqual(fsr["by_tenure"]["other"]["value"], 2.5)
        self.assertIn("83 m² of non-dwelling floor at the street", fsr["by_tenure"]["secured_market_rental"]["note"])
        self.assertIn("2.50 without it", fsr["by_tenure"]["secured_market_rental"]["note"])
        floor = row(L, "Floor area")
        self.assertEqual(floor["by_tenure"]["secured_market_rental"]["text"], "824 m²")
        self.assertEqual(floor["by_tenure"]["other"]["text"], "588 m²", "2.5 × 235.5 = 588.75: never rounded up past the limit")
        nd = row(L, "Non-dwelling floor at the street")
        self.assertEqual(nd["by_tenure"]["secured_market_rental"]["value"], 83)
        self.assertEqual(nd["by_tenure"]["other"]["text"], "none asked")

    def test_a_figure_alike_for_every_tenure_is_one_cell(self):
        h = row(read(C2A), "Building height")
        self.assertIsNone(h["by_tenure"])
        self.assertEqual(h["same"]["value"], 23.0)
        self.assertIn("27.5 m in a transit-oriented area", h["note"])
        self.assertFalse(any(r["by_tenure"] for r in read(RM1)["rows"]), "RM-1 reads every tenure alike: one column")

    def test_each_yard_names_its_own_clause_and_page(self):
        L = read(C2A)
        self.assertEqual(row(L, "Front yard")["cite"]["clause"], "s.3.1.2.2")
        self.assertEqual(row(L, "Side yard")["cite"]["clause"], "s.3.1.2.3")
        self.assertEqual(row(L, "Rear yard")["cite"]["clause"], "s.3.1.2.4")
        self.assertEqual(row(L, "Front yard")["cite"]["pages"], "page 8")
        self.assertIn("R district", row(L, "Side yard")["same"]["note"])
        self.assertEqual(row(L, "Floor space ratio")["cite"]["pages"], "pages 8 and 10")

    def test_the_uses_in_words(self):
        u = row(read(C2A), "Use")
        self.assertIn("a clinic: outright", u["note"])
        self.assertNotRegex(u["note"], r"\b(pass|uncertain|fail)\b")

    def test_the_director_s_discretion_is_said_never_taken(self):
        rt3 = {"id": "rt3-test", "zoning_district": "RT-3", "site_area_m2": 566.7, "frontage_m": 15.2, "depth_m": 37.2}
        fsr = row(read(rt3), "Floor space ratio")
        cells = fsr["by_tenure"] or {"all": fsr["same"]}
        self.assertTrue(all(c["value"] == 0.6 for c in cells.values()))
        self.assertTrue(any("at the Director of Planning's discretion" in (c.get("note") or "") for c in cells.values()))

    def test_no_schedule_says_so(self):
        L = read({"id": "x", "zoning_district": "ZZ-9", "site_area_m2": 400, "frontage_m": 10, "depth_m": 40})
        self.assertEqual(L["rows"], [])
        self.assertEqual(L["fill"], {})
        self.assertIn("no ZZ-9 schedule", L["note"])

    def test_a_tested_district_is_said(self):
        L = read(dict(C2A, zoning_district="RT-3", tested_district="C-2A"))
        self.assertEqual(L["basis"], "tested")
        self.assertIn("tested here, not in force", L["note"])

    def test_the_kept_floor_comes_off_the_floor_area(self):
        site = dict(RM1, keep_existing_buildings=True, kept_floor_area_m2=180)
        floor = row(read(site), "Floor area")["same"]
        self.assertEqual(floor["text"], "3,192 m²")       # 1.2 × 2,810.7 = 3,372.8, less 180
        self.assertIn("counts toward the FSR", floor["note"])


class TheFill(unittest.TestCase):
    H = {"value": 10.0, "storeys": None}

    def test_the_height_governs_where_the_fsr_allows_more(self):
        f = limits.fill_for(100.0, self.H, {"value": 3.0, "text": "3.00"}, {"value": 400.0})
        self.assertEqual((f["storeys"], f["gfa_m2"], f["governs"], f["height_m"]), (3, 300, "height", 9.9))

    def test_the_fsr_governs_with_a_part_top_floor(self):
        f = limits.fill_for(100.0, self.H, {"value": 2.5, "text": "2.50"}, {"value": 250.0})
        self.assertEqual((f["storeys"], f["gfa_m2"], f["governs"], f["top_floor_m2"]), (3, 250, "fsr", 50.0))
        self.assertIn("part-built (50 m²)", f["words"])

    def test_a_sliver_is_no_storey_and_the_floor_area_is_all_used(self):
        # RT-3 at 609 Heatley: 340 m² on a 162 m² plate is three storeys of 113 m², not two and a 17 m² stair head
        f = limits.fill_for(100.0, self.H, {"value": 2.1, "text": "2.10"}, {"value": 210.0})
        self.assertEqual((f["storeys"], f["gfa_m2"], f["top_floor_m2"]), (3, 210, 70.0))
        self.assertIn("a smaller plate than the 100 m²", f["words"])
        self.assertIn("2 storeys of the whole plate would leave 10 m² over", f["words"])

    def test_a_crumb_is_left_unbuilt(self):
        f = limits.fill_for(100.0, self.H, {"value": 2.03, "text": "2.03"}, {"value": 203.0})
        self.assertEqual((f["storeys"], f["gfa_m2"]), (2, 200))
        self.assertIn("3 m² of the FSR is left over", f["words"])

    def test_no_plate_or_no_height_gives_no_building(self):
        self.assertIsNone(limits.fill_for(0, self.H, {}, {})["storeys"])
        self.assertIsNone(limits.fill_for(100.0, {"value": None}, {}, {})["storeys"])

    def test_c2a_fills_each_tenure(self):
        L = read(C2A)
        rent, own = L["fill"]["secured_market_rental"], L["fill"]["other"]
        self.assertEqual(rent["governs"], "fsr")
        self.assertLessEqual(rent["gfa_m2"], 824)
        self.assertEqual(rent["non_residential_gfa_m2"], 83)
        self.assertEqual(own["gfa_m2"], 588)
        self.assertLessEqual(own["height_m"], 23.0)
        self.assertIn("part-built", own["words"])
        self.assertGreaterEqual(own["top_floor_m2"], limits.PART_FLOOR_MIN * own["plate_m2"])

    def test_the_run_agrees_with_the_fill(self):
        for site in (C2A, RM1):
            L = read(site)
            for t, opt in L["options"].items():
                if not opt:
                    continue
                led = engine.evaluate(site, opt, ON, rules=RULES)
                st = {r["check"]: r["status"] for r in led["results"] if r["layer"] == "A" and r["status"] != "not_applicable"
                      and r["check"] in ("district_outright_fsr", "district_outright_height")}
                self.assertEqual(st.get("district_outright_fsr"), "pass", f"{site['id']} {t}: the filled floor area passes the FSR")
                self.assertEqual(st.get("district_outright_height"), "pass", f"{site['id']} {t}: the filled height passes")


class TheFigures(unittest.TestCase):
    def test_the_massing_draws_the_fill_and_the_limit(self):
        L = read(C2A)
        m = L["massing"]["secured_market_rental"]
        self.assertEqual([x["name"] for x in m["masses"]], ["proposed"], "the fill alone, no spread-thin outright mass")
        self.assertTrue(m["masses"][0]["label"].startswith("Filled:"))
        self.assertEqual(m["outright_height_limit_m"], 23.0)
        self.assertEqual(m["filled"]["tenures"], ["social_housing", "secured_market_rental"])
        self.assertIs(L["massing"]["social_housing"], L["massing"]["secured_market_rental"], "tenures that fill alike share a drawing")

    def test_no_massing_without_a_frontage(self):
        L = read({"id": "x", "zoning_district": "C-2A", "site_area_m2": 235.5})
        self.assertFalse(any(L["massing"].values()))


class PageTwins(unittest.TestCase):
    UI = ROOT / "ffm" / "ui"

    def test_the_static_page_carries_the_module(self):
        self.assertIn("ffm/limits.py", pages.ENGINE_FILES)

    def test_the_architect_pane_draws_the_limits(self):
        memo = (self.UI / "memo" / "memo.js").read_text(encoding="utf-8")
        self.assertIn("limitsHtml(R)", memo)
        self.assertIn("wireLimits(", memo)
        js = (self.UI / "limits.js").read_text(encoding="utf-8")
        for k in ("non_residential_gfa_m2", "floor_to_floor_m", "storeys", "height_m", "gfa_m2"):
            self.assertIn(k, js)

    def test_the_section_says_filled(self):
        self.assertIn('m.filled ? "filled" : "proposed"', (self.UI / "figures" / "section.js").read_text(encoding="utf-8"))

    def test_a_site_change_reads_the_limits_again(self):
        files = (self.UI / "files.js").read_text(encoding="utf-8")
        self.assertRegex(files, re.compile(r"onSiteChange\(\)[^}]*guide\.readStale = true", re.S))


if __name__ == "__main__":
    unittest.main()
