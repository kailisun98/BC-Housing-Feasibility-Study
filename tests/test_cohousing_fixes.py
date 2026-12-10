"""The cohousing walk-through's fixes of 8 Dec 2026 (docs/user-tests-2026-12-08/README.md, "What to fix first" 3 to 8):
rowhouse sizes under a hand mix, a co-op's legal form, the cost split by the floor each home carries with a month, the
hand mix kept through a change of form, the group addressed in its open items, and the address's own lot kept chosen
when neighbours are pressed on the map."""

import copy
import re
import unittest
from datetime import date
from pathlib import Path

from ffm import cohousing, engine, layout, limits, massing, memo, proforma, r11, suggest
from ffm.engine import evaluate, for_the_group

ROOT = Path(__file__).resolve().parent.parent
UI = ROOT / "ffm" / "ui"
ON = date(2026, 12, 8)
W, D, AREA = 37.0, 15.3, 566.1
LOT = {"id": "shared-test", "address": "200 Test St", "zoning_district": "R1-1", "municipality": "Vancouver",
       "frontage_m": W, "depth_m": D, "site_area_m2": AREA, "context": {"lane_behind": True},
       "parcel": {"street": {"name": "Test St", "cross_street": {"name": "Side Ave"}}}}
ROWS_MIX = {"b3": 2, "b2": 3, "b1": 1, "b0": 0}


def group_option(**extra):
    """Six rowhouses for a cohousing group on a 37 x 15.3 m R1-1 lot, with the group's shared spaces and a land price."""
    ask = {"scheme": "side_by_side", "homes_as": "rows", "mix": dict(ROWS_MIX)}
    o = suggest.read_design(LOT, ON, {"tenure": "other", "r11": ask})["design"]["option"]
    shared = [{"label": s["label"], "area_m2": s["area_m2"]} for s in cohousing.shared_spaces(6)]
    return dict(o, cohousing=True, layout={"extra_programs": copy.deepcopy(shared)}, finance={"land_cost_cad": 5100000}, **extra)


def run(option):
    led = evaluate(LOT, option, ON)
    m = massing.build(LOT, option, led)
    L = layout.solve(LOT, option, led, m)
    return led, m, L


class RowhousesUnderAHandMix(unittest.TestCase):
    """Fix 3: a typed mix no longer draws a home narrower than a home can be (2.65 m wide before)."""

    def test_every_row_home_is_at_least_the_least_width(self):
        R = r11.read(W, D, AREA, {"back_as_side": True, "tenure": "other", "scheme": "side_by_side", "homes_as": "rows", "mix": dict(ROWS_MIX)})
        O = R["option"]
        self.assertEqual(O["units"], 6)
        widths = []
        for b in O["blocks"]:
            # a cell's a0 and a1 are shares of the building's width
            for row in limits.r11_cells(b):
                widths += [(c["a1"] - c["a0"]) * b["width_m"] for c in row if c.get("block") not in (None, "core", "stair", "common", "shared")]
        self.assertTrue(widths)
        self.assertGreaterEqual(min(widths), r11.MIN_UNIT_WIDTH_M - 0.01, widths)

    def test_the_spread_keeps_the_least_and_the_room(self):
        got = r11._spread(30.0, {"a": 10.0, "b": 1.0, "c": 1.0}, 4.5)
        self.assertAlmostEqual(sum(got.values()), 30.0, places=6)
        self.assertGreaterEqual(min(got.values()), 4.5 - 1e-9)
        self.assertGreater(got["a"], got["b"])


class TheCostByHomeAndTheMonth(unittest.TestCase):
    """Fix 4: each home carries its own floor and an equal share of the rest, and a month at a down payment and a rate."""

    @classmethod
    def setUpClass(cls):
        cls.o = dict(group_option(), money_view="household")
        cls.led, cls.m, cls.L = run(cls.o)
        cls.pf = proforma.build(LOT, cls.o, cls.led, cls.m, layout=cls.L)

    def test_the_shares_add_up_to_the_cost(self):
        hh = self.pf["household"]
        by = hh["by_home"]
        self.assertEqual(hh["basis"], "drawn")
        self.assertEqual(sum(x["count"] for x in by), 6)
        total = self.pf["capital"]["total"]
        self.assertAlmostEqual(sum(x["cost_cad"] * x["count"] for x in by), total, delta=10)
        three = next(x for x in by if x["key"] == "three_bed_plus")
        self.assertEqual(max(x["cost_cad"] for x in by), three["cost_cad"])

    def test_a_month_is_a_canadian_mortgage_payment(self):
        # $100,000 at 6% over 25 years, compounded half-yearly: about $639.81 a month
        self.assertAlmostEqual(cohousing.monthly_payment(100000, 6.0, 25), 639.81, delta=0.5)
        by = self.pf["household"]["by_home"]
        t = self.pf["household"]["terms"]
        self.assertEqual(t["rate_rule"], "f.mortgage")
        for x in by:
            self.assertAlmostEqual(x["down_cad"], x["cost_cad"] * t["down_pct"] / 100, delta=1)
            self.assertAlmostEqual(x["monthly_cad"], cohousing.monthly_payment(x["cost_cad"] - x["down_cad"], t["rate_pct"], t["years"]), delta=1)
            # the month is rounded to the dollar, which moves 12 months over 30% by up to $20
            self.assertAlmostEqual(x["income_cad"], x["monthly_cad"] * 12 / 0.30, delta=20.5)

    def test_the_groups_own_terms_stand_over_the_placeholders(self):
        o = dict(self.o, finance={"land_cost_cad": 5100000, "household_down_payment_pct": 10, "household_rate_pct": 4.5,
                                  "household_amortization_years": 30})
        t = cohousing.month_terms(o, 6.19)
        self.assertEqual((t["down_pct"], t["rate_pct"], t["years"]), (10.0, 4.5, 30))
        self.assertTrue(t["down_own"] and t["rate_own"] and t["years_own"])

    def test_the_memo_and_the_front_sheet_say_the_range_and_the_month(self):
        # hidden on 9 Dec 2026 ("also hide the by month cost") and back the same day over 40 years ("add it back in")
        md = "\n".join(proforma.markdown(self.pf))
        self.assertIn("a month**", md)
        self.assertIn("the banks' posted five-year rate", md)
        self.assertIn("over 40 years", md)
        self.assertNotIn("shared equally", md)
        front = memo.front_sheet(self.led, self.pf, self.L)
        self.assertEqual(len(front["money"]["household_range"]), 2)
        words = memo.view_amount(front["money"])
        self.assertIn("a household, each home its own floor; about", words)
        self.assertTrue(words.endswith("a month."), words)

    def test_the_month_is_over_40_years_and_says_what_it_rests_on(self):
        self.assertEqual(cohousing.HOUSEHOLD_YEARS, 40)
        c = cohousing.read(self.led, self.L, self.pf)
        self.assertEqual(c["split_basis"], "drawn")
        self.assertTrue(all(x.get("monthly_cad") for x in c["homes"]))
        self.assertEqual(c["month"]["years"], 40)
        said = next(p for p in c["placeholders"] if p.startswith("the month: "))
        self.assertIn("the banks' posted five-year rate (a lender's own rate is usually lower)", said)
        self.assertIn("40 years to repay (a household's own mortgage usually runs 25 to 30)", said)
        # the group's own terms leave nothing to say
        self.assertEqual(cohousing.month_placeholders({"down_own": True, "rate_own": True, "years_own": True, "rate_pct": 4.5}), [])
        for f in ("cohousing.js", "memo/answers.js", "memo/coop-front.js"):
            js = (UI / f).read_text(encoding="utf-8")
            self.assertIn("A month</th>", js, f)
        self.assertIn("monthTerms(", (UI / "memo/coop-front.js").read_text(encoding="utf-8"))
        self.assertIn("m.monthly_range ?", (UI / "memo/front.js").read_text(encoding="utf-8"))
        sheet = (UI / "coop-sheet.js").read_text(encoding="utf-8")
        self.assertIn("A household's month</h3>", sheet)
        self.assertIn("Blank: 40, a placeholder", sheet)

    def test_the_cost_by_area_adds_up_and_names_each_shared_space(self):
        c = cohousing.read(self.led, self.L, self.pf)
        rows = c["cost"]["by_area"]
        self.assertEqual(rows[0]["kind"], "homes")
        self.assertEqual(sum(r["cost_cad"] for r in rows), c["cost"]["total_cad"])
        self.assertAlmostEqual(sum(r["m2"] for r in rows), c["floor_m2"], delta=0.3)
        shared = [r for r in rows if r["kind"] == "shared"]
        self.assertEqual([r["label"] for r in shared], [s["label"] for s in c["shared"] if s.get("in") != "common_house"])
        self.assertEqual(c["cost"]["shared_cad"], sum(r["cost_cad"] for r in shared))
        # a space with no room on the plans has no floor and no cost
        rows2 = cohousing.cost_by_area([{"label": "Workshop", "area_m2": 20.0, "in": "new", "no_room": True},
                                        {"label": "Guest room", "area_m2": 16.0, "in": "new", "room": "x"}],
                                       [{"count": 2, "home_m2": 50.0}], 130.0, 1_300_000)
        self.assertEqual([(r["label"], r["m2"], r["cost_cad"]) for r in rows2],
                         [("The homes' own floor", 100.0, 1_000_000), ("Workshop", 0.0, 0), ("Guest room", 16.0, 160_000),
                          (cohousing.REST_WORDS, 14.0, 140_000)])


class TheGroupsLegalForm(unittest.TestCase):
    """Fix 4: a co-op is a legal form beside the tenure, never a fourth tenure (the tenure is read in about 40 places)."""

    def test_the_lists_are_twins(self):
        fields = (UI / "fields.js").read_text(encoding="utf-8")
        front = (UI / "memo" / "front.js").read_text(encoding="utf-8")
        keys = re.findall(r'\["(co_op_non_equity|co_op_equity|strata)", "', fields)
        self.assertEqual(tuple(keys), cohousing.LEGAL_FORMS)
        for js in (fields, front):
            short = dict(re.findall(r'(co_op_non_equity|co_op_equity|strata): "([^"]+)"', js.split("LEGAL_FORM_SHORT = {", 1)[1].split("};", 1)[0]))
            self.assertEqual(short, cohousing.LEGAL_FORM_SHORT)

    def test_a_named_form_changes_the_open_item_and_the_words_not_the_count(self):
        base = group_option()
        led0 = evaluate(LOT, base, ON)
        led = evaluate(LOT, dict(base, legal_form="co_op_non_equity"), ON)
        item = next(u for u in led["summary"]["answers"]["unsure"] if u["rule_id"] == "coverage.cohousing_tenure")
        self.assertIn("non-equity", item["title"])
        self.assertIn("rental tenure", item["action"])
        self.assertEqual(led0["summary"]["answers"]["allowed"]["outright"]["verdict"], led["summary"]["answers"]["allowed"]["outright"]["verdict"])
        front = memo.front_sheet(led, None, None)
        self.assertIn("homes in a housing co-operative, non-equity", front["housed"])


class TheGroupIsAddressed(unittest.TestCase):
    """Fix 7: a cohousing group's open items are the group's, never a development manager's or a developer's."""

    def test_the_addressee_becomes_the_group(self):
        self.assertEqual(for_the_group("Manager: state the below-market share."), "Group: state the below-market share.")
        self.assertEqual(for_the_group("Developer: confirm site control of every lot."), "Group: confirm site control of every lot.")
        self.assertEqual(for_the_group("Manager and architect: agree the mix."), "Group and architect: agree the mix.")
        self.assertEqual(for_the_group("Architect: draw it; the manager decides."), "Architect: draw it; the group decides.")
        self.assertEqual(for_the_group("City: confirm the front."), "City: confirm the front.")
        self.assertEqual(for_the_group("Ask the City."), "Group: Ask the City.")
        # the co-op check's own "The group:" is not addressed twice
        self.assertEqual(for_the_group("The group: answer whether the homes are non-market."), "Group: answer whether the homes are non-market.")

    def test_a_groups_memo_names_no_manager_or_developer(self):
        led = evaluate(LOT, group_option(), ON)
        for u in led["summary"]["answers"]["unsure"]:
            self.assertNotRegex(u.get("action") or "", r"^(Manager|Developer|Development manager|Proponent)\b", u["rule_id"])

    def test_the_lanes_have_the_group(self):
        js = (UI / "memo" / "lanes.js").read_text(encoding="utf-8")
        self.assertIn('["Group", "The group"]', js)
        self.assertIn("|Group|", js)


class TheHandMixAndTheMap(unittest.TestCase):
    """Fixes 5 and 8, in the page: the mix typed by hand survives a change of form and a cut is said where the homes are;
    a neighbour pressed while the found parcel is shown is added to it."""

    def test_a_hand_mix_is_kept_and_a_cut_is_said(self):
        js = (UI / "r11.js").read_text(encoding="utf-8")
        self.assertIn("const fresh = a => { delete a.units; if (!(a.mix && a.mix.b1 != null)) delete a.mix; };", js)
        self.assertIn("function cutLine(mix, ask, n)", js)
        self.assertIn("drawnHtml(D, R, busy, err, lane, mixCtl, ask)", js)

    def test_a_neighbour_joins_the_found_lot(self):
        js = (UI / "site-map.js").read_text(encoding="utf-8")
        start = js.index("function choose(l)")
        body = js[start:js.index("\n}\n", start)]
        self.assertIn("const found = guide.lookup && guide.lookup.site;", body)
        self.assertIn("P.picked = [...P.picked, l];", body)
        self.assertIn("guide.lookup = null;", body)


if __name__ == "__main__":
    unittest.main()
