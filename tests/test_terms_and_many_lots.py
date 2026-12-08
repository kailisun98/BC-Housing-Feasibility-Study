"""Two changes of 5 Dec 2026, both Kai's.

"also u can remove funders' terms for unit mixes", then, asked which way: "by standard show regular unit mix. and have
the others hidden by default". The Option schedule's funder rows (the rent tiers, the below-market and HILs terms, the
programs, site control, the land's tenure) are one group, "The funders' terms", which the schedule draws folded after
Tenure. The bedroom mix and the accessible homes stay open in Homes. Nothing leaves the file or the rules.

"Allow for the selection tool to select multiple sites in step one, this can save some time". Stop 01's map takes
several lots: a press adds one and a second lets it go, and "Read these lots" merges them as "Add an adjoining lot"
does (ffm.assembly.assemble_sites). The outlines the map already holds are merged first, so lots that share no lot
line are refused before any is read. No network: the lots are drawn in metres near Vancouver, as test_map_start's."""

import re
import unittest
from pathlib import Path

from ffm import assembly
from ffm.ui import server
from tests.test_map_start import ring

ROOT = Path(__file__).resolve().parent.parent
UI = ROOT / "ffm" / "ui"

FOLDED = {"land_agreement_signed_on", "share_below_hils", "max_rent_share_of_income", "housing_agreement_years",
          "owner_type_at_completion", "public_funding", "target_programs", "rent_tiers_units.market", "rent_tiers_units.rgi",
          "rent_tiers_units.deep_subsidy", "below_market_unit_share", "below_market_discount", "site_control",
          "land_tenure_plan", "land_tenure",
          # 8 Dec 2026: the co-op funding fit's asks fold with the funder rows
          "funding_focus", "coop.non_market", "coop.modern_methods", "coop.partners"}
MIX = ["units.studio", "units.one_bed", "units.two_bed", "units.three_bed_plus", "units.four_bed", "accessible_units"]


def read(rel: str) -> str:
    return (UI / rel).read_text(encoding="utf-8")


def body(src: str, head: str) -> str:
    start = src.index(head)
    return src[start:src.index("\n}\n", start)]


def option_groups() -> dict[str, str]:
    """Each option field's group as fields.js writes it: a quoted name, or TERMS_GROUP."""
    out = {}
    for key, group in re.findall(r'\{ on: "option", key: "([^"]+)", group: ("[^"]+"|TERMS_GROUP)', read("fields.js")):
        out[key] = group.strip('"')
    return out


class TheFundersTermsAreFolded(unittest.TestCase):
    def test_the_funder_rows_are_one_group(self):
        self.assertIn('export const TERMS_GROUP = "The funders\' terms";', read("fields.js"))
        groups = option_groups()
        self.assertEqual({k for k, g in groups.items() if g == "TERMS_GROUP"}, FOLDED)
        self.assertNotIn("Funding", groups.values())                       # the old group is gone, not left half full

    def test_the_bedroom_mix_stays_open(self):
        groups = option_groups()
        for key in MIX:
            self.assertEqual(groups[key], "Homes", key)
        self.assertEqual(groups["tenure"], "Tenure")                         # what the homes are stays open too

    def test_the_fold_follows_tenure_and_starts_closed(self):
        lay = body(read("fields.js"), "function layoutOf(on)")
        self.assertIn('groups.findIndex(g => g.group === "Tenure")', lay)
        sched = read("schedule.js")
        self.assertIn("const termsOpen = { site: false, option: false };", sched)
        form = body(sched, "export function renderForm(")
        self.assertIn('document.createElement(terms ? "details" : "section")', form)
        self.assertIn("sec.open = termsOpen[on];", form)
        self.assertIn("the rules still read them", sched)                   # folded is not left out, and it says so

    def test_the_needs_line_still_counts_the_folded_rows(self):
        # refreshNeeds walks every group, the fold's included: a blank there still counts as read by a rule
        needs = body(read("schedule.js"), "export function refreshNeeds(")
        self.assertIn("for (const g of schema) walk(g.fields);", needs)
        self.assertNotIn("TERMS_GROUP) continue", needs)


class SeveralLotsAtOnce(unittest.TestCase):
    # three lots as the map holds them (ffm.assembly.lots_near's shape, what the pre-check sends): two share a lot line
    A = {"address": "998 E 19th Ave", "zoning_district": "RM-1", "parcel": {"polygon_lonlat": ring(-5, -15, 5, 15), "site_id": "A"}}
    B = {"address": None, "zoning_district": "RM-1", "parcel": {"polygon_lonlat": ring(-17, -15, -5, 15), "site_id": "B"}}
    FAR = {"address": None, "zoning_district": "RM-1", "parcel": {"polygon_lonlat": ring(100, 0, 110, 30), "site_id": "FAR"}}

    def test_outlines_alone_merge_where_they_share_a_lot_line(self):
        got = server.do_assemble({"sites": [self.A, self.B]})["site"]
        self.assertEqual([l["site_id"] for l in got["assembly"]["lots"]], ["A", "B"])
        self.assertAlmostEqual(got["site_area_m2"], 660.0, delta=2.0)
        self.assertEqual(got["zoning_district"], "RM-1")

    def test_a_lot_that_touches_none_is_refused_before_any_is_read(self):
        with self.assertRaises(server.ApiError) as e:
            server.do_assemble({"sites": [self.A, self.B, self.FAR]})
        self.assertEqual(e.exception.status, 422)
        self.assertIn("does not adjoin", str(e.exception))

    def test_the_map_holds_no_more_than_the_engine_merges(self):
        self.assertEqual(int(re.search(r"const PICK_MAX = (\d+);", read("site-map.js")).group(1)), assembly.MAX_LOTS)

    def test_a_press_adds_a_lot_and_a_second_lets_it_go(self):
        pick = read("site-map.js")
        choose = body(pick, "function choose(l)")
        self.assertIn("if (isPicked(l)) P.picked = P.picked.filter(", choose)
        self.assertIn("else P.picked = [...P.picked, l];", choose)
        self.assertIn('aria-pressed="${isPicked(l)}"', pick)                # the list's buttons say which are chosen
        self.assertIn('aria-label="Let go of ', pick)                       # each chosen lot, for a keyboard

    def test_one_lot_reads_as_before_and_several_are_merged(self):
        read_ = body(read("site-map.js"), "function readChosen()")
        self.assertIn("if (P.picked.length === 1) guidePickLot(P.picked[0]);", read_)
        self.assertIn("else if (P.picked.length > 1) guidePickLots(P.picked);", read_)

    def test_the_outlines_are_merged_first_then_each_lot_read(self):
        many = body(read("guide.js"), "export async function guidePickLots(lots)")
        pre = many.index('postJSON("/api/assemble", { sites: list.map(')
        each = many.index("/api/lookup?site_id=")
        whole = many.index('postJSON("/api/assemble", { sites: found.map(f => f.site) })')
        self.assertLess(pre, each)
        self.assertLess(each, whole)
        self.assertIn("guide.pickError = `Not read as one site:", many)    # said under the map; the lots are kept

    def test_the_card_names_the_lots_and_a_site_set_lets_them_go(self):
        facts = body(read("route-stage.js"), "function previewFacts(found)")
        self.assertIn("<dt>Lots</dt>", facts)
        self.assertIn("the lots are in different districts", facts)
        self.assertIn("pickClear();", body(read("guide.js"), "export async function guideUseSite()"))


if __name__ == "__main__":
    unittest.main()
