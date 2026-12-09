"""The developer on the architect's sheet, with the money (8 Dec 2026). Kai: "match the developer view UX UI with the
architect's view but with the financials included. Remove the 'Does it fit the funders' areas as this does not apply."

The developer's role lays the page out as the architect's (the map, the stepped sheet, the five parts of the read) and
adds a fourth step, the money, and a Money part; no public funding is sought, so no funder is asked, answered, compared
or printed. The first class reads the engine on the three options the sheet can write; the rest pin the page's hooks
by their source, as the other UI tests do."""

import copy
import re
import unittest
from datetime import date
from pathlib import Path

from ffm import layout, massing, proforma
from ffm.engine import evaluate, load_json

ROOT = Path(__file__).resolve().parent.parent
UI = ROOT / "ffm" / "ui"
read = lambda name: (UI / name).read_text(encoding="utf-8")
SITE = load_json(ROOT / "sites" / "998-e-19th-ave.json")
OPTION = load_json(ROOT / "options" / "998-e-19th-ave-as-approved.json")
ON = date(2026, 12, 8)


def sheet_option(tenure, view, finance):
    """The option as architect.js writeOption leaves it for a developer: no programs, no public funding, the money
    typed at step 04, and the view runs.js sets from roles.js moneyViewFor."""
    o = copy.deepcopy(OPTION)
    o.update(tenure=tenure, public_funding=False, target_programs=[])
    o["finance"] = dict(o.get("finance") or {}, **finance)
    if view:
        o["money_view"] = view
    L = evaluate(SITE, o, ON)
    m = massing.build(SITE, o, L)
    return L, proforma.build(SITE, o, L, m, layout.solve(SITE, o, L, m))


def role_block(roles, name):
    start = roles.index(f"\n  {name}: {{")
    return roles[start:roles.index("\n  },", start)]


class TheOptionTheSheetWrites(unittest.TestCase):
    def test_homes_sold_read_a_margin_and_no_funder(self):
        L, pf = sheet_option("other", "sale", {"sale_price_per_m2_cad": 12000, "land_cost_cad": 4_000_000})
        self.assertEqual(pf["view"], "sale")
        self.assertIsNotNone(pf["sale"]["margin"])
        self.assertEqual(pf["funding"]["grants"], [])
        self.assertTrue(L["summary"]["answers"]["funded"].get("not_sought"))

    def test_a_market_rental_reads_its_gap_with_no_grant(self):
        L, pf = sheet_option("secured_market_rental", "rental", {"land_cost_cad": 4_000_000})
        self.assertEqual(pf["view"], "rental")
        self.assertEqual(pf["funding"]["grants"], [])
        self.assertTrue(L["summary"]["answers"]["funded"].get("not_sought"))

    def test_no_funder_is_an_open_item(self):
        for tenure, view in (("other", "sale"), ("secured_market_rental", "rental"), ("social_housing", None)):
            L, _ = sheet_option(tenure, view, {})
            layers = {r["rule_id"]: r["layer"] for r in L["results"]}
            self.assertFalse([u for u in L["summary"]["answers"].get("unsure") or [] if layers.get(u.get("rule_id")) == "E"], tenure)


class TheRole(unittest.TestCase):
    def test_the_developer_is_laid_out_as_the_architect_with_no_funders(self):
        dev = role_block(read("roles.js"), "developer")
        self.assertIn('mode: "architect"', dev)
        self.assertIn("no_funders: true", dev)
        self.assertIn('money: "tenure"', dev)
        self.assertIn('hands_to: "architect"', dev)
        self.assertNotIn("route:", dev)          # the manager's route lines are not read on the architect's sheet
        self.assertNotIn("skips:", dev)          # the developer is asked the site questions the architect is spared

    def test_the_layout_with_the_money_is_the_developer_in_the_architects_layout(self):
        # and the homeowner's, whose money is the rough building cost (8 Dec 2026, test_homeowner_flow.py)
        self.assertIn('export const archMoney = () => state.mode === "architect" && (state.role === "developer" || state.role === "homeowner");', read("core/state.js"))


class TheSheet(unittest.TestCase):
    a = read("architect.js")

    def test_a_fourth_step_for_the_money(self):
        # the cohousing group's fourth step stands beside it (8 Dec 2026, test_coop_focus.py)
        # named "Funding and cost" for a group that builds as a strata (9 Dec 2026, coop-sheet.js coopTitle)
        self.assertIn('archCoop() ? "The building and its households" : "The building and its homes", archCoop() ? coopTitle() : "The money"]', self.a)
        self.assertIn("const stepList = () => (archMoney() || archCoop() ? [1, 2, 3, 4] : [1, 2, 3]);", self.a)
        self.assertIn('data-go="4">Continue to the money</button>', self.a)
        self.assertIn("A.step = Math.min(A.step, stepList().length);", self.a)

    def test_the_figures_follow_the_tenure(self):
        keys = self.a.split("const MONEY_KEYS = {")[1].split("};")[0]
        sale, rental, social = (re.search(rf"{k}: \[([^\]]*)\]", keys).group(1) for k in ("sale", "rental", "social"))
        self.assertIn("finance.sale_price_per_m2_cad", sale)
        self.assertNotIn("operations.", sale)
        self.assertIn("operations.rent_market_monthly_cad", rental)
        self.assertNotIn("sale_price", rental + social)
        self.assertIn('moneyViewFor(roleProfile(), { tenure: (A.D && A.D.tenure) || tenureNow(), public_funding: false }) || "social"', self.a)

    def test_the_option_carries_the_money_and_seeks_no_funding(self):
        write = self.a.split("function writeOption(")[1].split("\n}\n")[0]
        self.assertIn("if (archMoney()) {\n    for (const k of MONEY_ALL) setPath(o, k, A.money[k] ?? null);\n    o.public_funding = false;", write)
        self.assertIn("o.target_programs = [];", write)

    def test_a_memo_brings_its_money_back_and_a_change_is_counted(self):
        adopt = self.a.split("function adopt(o)")[1].split("\n}\n")[0]
        self.assertIn("for (const k of MONEY_ALL) { const v = getPath(o, k);", adopt)
        self.assertIn('if ((was.money || "") !== (now.money || "")) out.push(archHome() ? "the cost" : "the money");', self.a)
        self.assertIn('${archMoney() ? groupHtml("money", archHome() ? "A rough cost" : "The money", moneySum(), moneyBody()) : ""}', self.a)

    def test_a_figure_after_a_run_marks_the_memo_out_of_date(self):
        self.assertIn('markStale(archHome() ? "the cost" : "the money");', self.a)


class TheRead(unittest.TestCase):
    def test_the_money_is_a_part_of_its_own_and_open(self):
        memo = read("memo/memo.js")
        self.assertIn('id="panel-money" data-tab="money"', memo)
        self.assertIn("const moneyPart = archFirst && archMoney()", memo)
        self.assertIn('{ id: "money", label: "Money" }', read("memo/tabs.js"))
        # a client in the architect's layout, the developer or a cohousing group (core/state.js archClient), reads it open
        self.assertIn('const fold = state.mode === "architect" && !archClient()', read("memo/answers.js"))

    def test_the_developer_reads_every_part(self):
        tabs = read("memo/tabs.js")
        role_tabs = tabs.split("const ROLE_TABS = {")[1].split("};")[0]
        self.assertNotIn("developer", role_tabs)

    def test_no_funder_is_compared_or_printed(self):
        side = read("memo/side-by-side.js")
        # the architect's own page leaves the funders out too (designOnly, 8 Dec 2026)
        self.assertIn("...(archMoney() || design ? [] : [[\"Funders' criteria\"", side)
        paper = read("paper.js")
        self.assertIn("const funders = !archMoney();", paper)
        self.assertIn('${funders ? `<tr><th scope="row">Does it fit the funders?</th>', paper)
        self.assertEqual(paper.count('${funders ? `<tr><th scope="row">Which program</th>'), 2)
        self.assertIn("if (funders) citeFrom(ans.funded);", paper)
        self.assertIn("v.label !== \"The funders' criteria\"", paper)

    def test_the_ledger_folds_the_funders_layer(self):
        self.assertIn('(dev ? d.dataset.layer !== "E" : d.dataset.layer !== "F" || architectMoneyOpen())', read("modes.js"))

    def test_no_answer_points_at_an_answer_2_it_does_not_have(self):
        self.assertIn("if (!pf.view && archMoney() && !v.operating_shortfall) return", read("memo/answers.js"))

    def test_the_plans_open_items_name_no_funder(self):
        # found in the browser on 8 Dec 2026: the floor-area row told the developer "the funders read the option's figure"
        ans = read("memo/answers.js")
        self.assertIn('${archMoney() ? "The rules" : "The funders\' checks"} count all', ans)
        self.assertIn('the hard cost${archMoney() ? "" : " and the funders"} read', ans)


class TheSend(unittest.TestCase):
    def test_it_goes_to_the_architect_from_the_development_manager(self):
        issue = read("issue.js")
        # so does a cohousing group's (core/state.js archClient, 8 Dec 2026)
        self.assertIn('const issueTo = () => (archClient() ? "architect" : ISSUE_TO[state.mode]);', issue)
        self.assertIn('const sentAs = () => (archClient() ? "manager" : state.mode);', issue)
        self.assertNotIn("by: state.mode", issue)


if __name__ == "__main__":
    unittest.main()
