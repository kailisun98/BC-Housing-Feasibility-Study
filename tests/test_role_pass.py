"""The role pass (5 Dec 2026, Kai's wish list, piece 1): each role reads the money its own way. A homeowner gets a rough
building cost, a cohousing group a cost per household, a developer a market rental's gap with no grants or, for homes
sold, a margin on a sale price the person types. With no view the pro-forma is the funding memo's, as before. The page's
twins say the same words."""

import copy
import unittest
from datetime import date
from pathlib import Path

from ffm import cohousing, layout, massing, memo, proforma
from ffm.engine import evaluate, load_json

ROOT = Path(__file__).resolve().parent.parent
UI = ROOT / "ffm" / "ui"
SITE = load_json(ROOT / "sites" / "998-e-19th-ave.json")
OPTION = load_json(ROOT / "options" / "998-e-19th-ave-as-approved.json")
ON = date(2026, 12, 5)


def run(**extra):
    opt = copy.deepcopy(OPTION)
    fin = extra.pop("finance", None)
    opt.update(extra)
    if fin:
        opt["finance"] = dict(opt.get("finance") or {}, **fin)
    L = evaluate(SITE, opt, ON)
    m = massing.build(SITE, opt, L)
    lay = layout.solve(SITE, opt, L, m)
    return L, lay, proforma.build(SITE, opt, L, m, lay)


class NoView(unittest.TestCase):
    def test_without_a_view_the_money_is_the_funding_memo(self):
        _, _, pf = run()
        self.assertNotIn("view", pf)
        self.assertIn(pf["verdict"]["word"], ("likely", "unlikely", "unsure"))
        self.assertIn("## 4. Does the money work?", "\n".join(proforma.markdown(pf)))

    def test_an_unknown_view_is_ignored(self):
        _, _, pf = run(money_view="nonsense")
        self.assertNotIn("view", pf)


class Cost(unittest.TestCase):
    def test_a_homeowner_gets_a_rough_building_cost_without_the_land(self):
        _, _, pf = run(money_view="cost", public_funding=False)
        self.assertEqual(pf["view"], "cost")
        self.assertEqual(pf["verdict"]["word"], "estimate")
        self.assertEqual(proforma.VERDICT_WORDS["estimate"], "A rough cost")
        self.assertGreater(pf["capital"]["total"], 0)
        self.assertEqual(pf["funding"]["grants"], [])
        self.assertIsNone(proforma.next_step(pf))
        self.assertIn("the land is not in it", " ".join(pf["verdict"]["why"]))
        md = "\n".join(proforma.markdown(pf))
        self.assertIn("## 4. What would it cost to build?", md)
        self.assertIn("A rough figure, not a quote", md)


class Household(unittest.TestCase):
    def test_a_cohousing_group_shares_the_cost_over_the_households_entered(self):
        L, lay, pf = run(money_view="household", public_funding=False, cohousing=True)
        self.assertEqual(pf["view"], "household")
        h = pf["household"]
        self.assertEqual(h["per_household"], round(pf["capital"]["total"] / h["households"]))
        # the same figure the cohousing reading gives (the households entered, not the homes the first plans place)
        self.assertEqual(h["per_household"], (cohousing.read(L, lay, pf) or {}).get("cost", {}).get("per_household_cad"))
        self.assertIn("## 4. What would each household carry?", "\n".join(proforma.markdown(pf)))


class Sale(unittest.TestCase):
    def test_no_price_is_unsure_and_asks_for_one(self):
        _, _, pf = run(money_view="sale", public_funding=False, tenure="other")
        self.assertEqual(pf["verdict"]["word"], "unsure")
        self.assertEqual(proforma.next_step(pf), proforma.SALE_PRICE)
        self.assertIsNone(pf["sale"]["revenue"])

    def test_a_price_gives_the_margin_and_a_dear_lot_a_loss(self):
        # $13,000 a m² (12,000 until 8 Dec 2026, when every bedroom and the living room took a window wall and the plans
        # placed 65 homes on this plate where they had placed 70: less floor to sell for the same cost)
        _, _, pf = run(money_view="sale", public_funding=False, tenure="other", finance={"sale_price_per_m2_cad": 13000})
        s = pf["sale"]
        self.assertEqual(pf["verdict"]["word"], "margin")
        self.assertEqual(s["revenue"], round(s["saleable_m2"] * 13000))
        self.assertGreater(s["margin"], 0)
        self.assertIsNone(proforma.next_step(pf))
        _, _, dear = run(money_view="sale", public_funding=False, tenure="other",
                         finance={"sale_price_per_m2_cad": 13000, "land_cost_cad": 8_000_000})      # 5,000,000 until 9 Dec 2026: the elevators' own core left room for 71 homes
        self.assertEqual(dear["verdict"]["word"], "loss")
        self.assertLess(dear["sale"]["margin"], 0)
        self.assertEqual(proforma.VERDICT_WORDS["loss"], "Costs more than it sells for")
        self.assertIn("## 4. Do the homes sell for more than they cost?", "\n".join(proforma.markdown(pf)))


class Rental(unittest.TestCase):
    def test_a_market_rental_counts_no_grant_and_names_what_closes_the_gap(self):
        L, lay, pf = run(money_view="rental", public_funding=False, tenure="secured_market_rental")
        self.assertEqual(pf["view"], "rental")
        self.assertEqual(pf["funding"]["grants"], [])
        self.assertGreater(pf["gap"]["value"], 0)
        self.assertEqual(proforma.next_step(pf), proforma.RENTAL_GAP)
        fs = memo.front_sheet(L, pf, lay)
        self.assertEqual(fs["programs"], "None: no public funding is sought")
        self.assertIn("secured market rental", fs["housed"])
        self.assertNotIn("independent rental", fs["housed"])
        self.assertIn({"label": "The funders' criteria", "verdict": "Not sought"}, fs["verdicts"])
        self.assertIn("from equity or a lower cost", memo.view_amount(fs["money"]))


class FrontSheet(unittest.TestCase):
    def test_the_amount_says_each_view(self):
        self.assertIn("a catalogue placeholder, not a quote", memo.view_amount({"view": "cost", "capital": 1_000_000}))
        self.assertIn("a household", memo.view_amount({"view": "household", "capital": 1_000_000, "per_household": 100_000}))
        self.assertIn("no sale price is entered", memo.view_amount({"view": "sale", "capital": 1_000_000, "sale": {}}))
        self.assertIn("less than it costs", memo.view_amount({"view": "sale", "capital": 1_000_000,
                                                              "sale": {"revenue": 900_000, "margin": -100_000}}))


class NoNonProfitDefault(unittest.TestCase):
    def test_a_lot_read_for_owned_homes_or_a_market_rental_is_a_private_owners(self):
        from ffm import suggest
        for tenure in ("other", "secured_market_rental"):
            site = dict(SITE, reading_as={"tenure": tenure, "proponent_type": "private", "public_funding": False})
            out = suggest.suggest(site, [], ON, "outright")
            o = out["option"]
            self.assertEqual((o["tenure"], o["proponent_type"]), (tenure, "private"))
            # a non-profit owner would open the Director's affordable FSR (RT-3 s.3.1.1.2) to a private owner
            self.assertIsNone(o["owner_type_at_completion"])
            self.assertIsNone(o["share_below_hils"])
            self.assertIsNone(o["housing_agreement_years"])
            self.assertEqual(out["fields"]["proponent_type"]["value"], "private")
            self.assertFalse(o["public_funding"])

    def test_no_benchmark_and_a_fullest_candidate_where_no_funding_is_sought(self):
        from ffm import suggest
        site = dict(SITE, in_former_community_vision_area=True,
                    reading_as={"tenure": "other", "proponent_type": "private", "public_funding": False})
        out = suggest.suggest(site, [], ON, "funder-ready")
        ids = {c["id"]: c for c in out["candidates"]}
        self.assertNotIn("benchmark", ids)
        self.assertEqual(ids["funder-ready"]["title"], "Fullest")
        self.assertEqual(ids["funder-ready"]["what"], suggest.UNFUNDED_FULLEST)
        # the social housing rezoning policy's benchmark is not this lot's envelope
        self.assertNotEqual(out["fields"]["storeys"].get("basis"), "benchmark")
        self.assertNotIn("funders' answers", out.get("same_building_note") or "")
        self.assertIn(suggest.UNFUNDED_FULLEST, (UI / "route-stage.js").read_text(encoding="utf-8"))
        # read for social housing, the same lot still takes the benchmark
        social = suggest.suggest(dict(SITE, in_former_community_vision_area=True), ["bch.chf.eligibility"], ON, "funder-ready")
        self.assertEqual(social["fields"]["storeys"].get("basis"), "benchmark")

    def test_a_lot_with_no_reading_is_still_social_housing_by_a_non_profit(self):
        from ffm import suggest
        o = suggest.suggest(SITE, ["bch.chf.eligibility"], ON, "outright")["option"]
        self.assertEqual((o["tenure"], o["owner_type_at_completion"], o["share_below_hils"]), ("social_housing", "non_profit_society", 0.3))


class PageTwins(unittest.TestCase):
    def read(self, name):
        return (UI / name).read_text(encoding="utf-8")

    def test_answer_4_says_the_same_words(self):
        js = self.read("memo/answers.js")
        for q in proforma.MONEY_QUESTION.values():
            self.assertIn(f'"{q}"', js)
        for w in ("estimate", "margin", "loss"):
            self.assertIn(f'"{proforma.VERDICT_WORDS[w]}"', js)
        self.assertIn(proforma.RENTAL_GAP, js)
        self.assertIn(proforma.SALE_PRICE, js)

    def test_the_front_sheet_amount_is_a_twin(self):
        js = self.read("memo/front.js")
        self.assertIn("export function viewAmount(m)", js)
        for words in ("a catalogue placeholder, not a quote.", "Sales not computed: no sale price is entered.",
                      "less than it costs.", "from equity or a lower cost.", "None: no public funding is sought", '"Not sought"'):
            self.assertIn(words, js)
        for tenure, words in memo.OWN_TENURE_WORDS.items():
            self.assertIn(f'{tenure}: "{words}"', js)

    def test_each_role_reads_its_own_money(self):
        roles = self.read("roles.js")
        self.assertIn('money: "tenure"', roles)       # developer: a rental or a sale, by the tenure chosen
        self.assertIn('money: "cost"', roles)         # homeowner
        self.assertIn('money: "household"', roles)    # cohousing
        self.assertIn("export function moneyViewFor(r, o)", roles)
        self.assertEqual(roles.count('reading: { tenure: "other", proponent_type: "private", public_funding: false }'), 2)
        # 8 Dec 2026: cohousing reads as a housing co-operative after public funding (the co-op funding fit)
        self.assertIn('reading: { tenure: "other", proponent_type: "housing_cooperative", public_funding: true }', roles)
        self.assertIn("state.option.money_view = view", self.read("runs.js"))
        self.assertIn("finance.sale_price_per_m2_cad", self.read("fields.js"))

    def test_the_stacks_are_drawn_only_for_a_funding_or_rental_read(self):
        self.assertIn('export const stackable = pf => !!(pf && pf.available && (!pf.view || pf.view === "rental"))',
                      self.read("memo/stack.js"))


if __name__ == "__main__":
    unittest.main()
