"""The homeowner on the architect's sheet (8 Dec 2026). Kai: "Make the homeowner flow match the UX UI of the redesigned
flows we made" (the developer's and the cohousing group's, the same day).

The homeowner's role lays the page out as the architect's (the map, the stepped sheet, the architect's parts of the
read), in plain words, with a fourth step for a rough building cost (the money's step, read as roles.js money "cost"),
the plain-words summary leading the Summary part, and the homes board in place of the block editor, as for the
cohousing group. No public funding is sought, so no funder is asked, answered, compared or printed. The first class
reads the engine on the option the sheet writes; the rest pin the page's hooks by their source, as the other UI tests
do."""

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


def role_block(roles, name):
    start = roles.index(f"\n  {name}: {{")
    return roles[start:roles.index("\n  },", start)]


def sheet_option(rate=None):
    """The option as architect.js writeOption leaves it for a homeowner: homes owned, no programs, no public funding,
    the rate typed at step 04 (or none), and the view runs.js sets from roles.js moneyViewFor."""
    o = copy.deepcopy(OPTION)
    o.update(tenure="other", proponent_type="private", public_funding=False, target_programs=[], money_view="cost")
    o["finance"] = dict(o.get("finance") or {}, hard_cost_per_m2_cad=rate, land_cost_cad=None)
    L = evaluate(SITE, o, ON)
    m = massing.build(SITE, o, L)
    return L, proforma.build(SITE, o, L, m, layout.solve(SITE, o, L, m))


class TheOptionTheSheetWrites(unittest.TestCase):
    def test_a_rate_typed_at_04_prices_the_floor_and_a_blank_takes_the_catalogue(self):
        _, typed = sheet_option(3800)
        _, blank = sheet_option(None)
        self.assertEqual(typed["view"], "cost")
        self.assertEqual(blank["view"], "cost")
        rate = lambda pf: next(l for l in pf["lines"] if l["key"] == "hard_rate")
        self.assertFalse(rate(typed).get("placeholder"))
        self.assertTrue(rate(blank).get("placeholder"))
        self.assertNotEqual(typed["capital"]["total"], blank["capital"]["total"])
        self.assertFalse(typed["capital"].get("land"))

    def test_no_funder_is_an_open_item(self):
        L, _ = sheet_option()
        layers = {r["rule_id"]: r["layer"] for r in L["results"]}
        self.assertTrue(L["summary"]["answers"]["funded"].get("not_sought"))
        self.assertFalse([u for u in L["summary"]["answers"].get("unsure") or [] if layers.get(u.get("rule_id")) == "E"])


class TheRole(unittest.TestCase):
    def test_the_homeowner_is_laid_out_as_the_architect_in_plain_words_with_no_funders(self):
        home = role_block(read("roles.js"), "homeowner")
        self.assertIn('mode: "architect"', home)
        self.assertIn("plain: true", home)
        self.assertIn("no_funders: true", home)
        self.assertIn('money: "cost"', home)
        self.assertIn('handoff: "download"', home)
        self.assertNotIn("route:", home)          # the manager's route lines are not read on the architect's sheet
        self.assertNotIn("skips:", home)

    def test_the_hooks(self):
        js = read("core/state.js")
        self.assertIn('export const archHome = () => state.mode === "architect" && state.role === "homeowner";', js)
        self.assertIn('(state.role === "developer" || state.role === "homeowner")', js)        # archMoney: the money's step
        self.assertIn("export const archBoard = () => archCoop() || archHome();", js)
        self.assertIn("export const archClient = () => archMoney() || archCoop();", js)          # hands to the architect


class TheSheet(unittest.TestCase):
    a = read("architect.js")

    def test_four_steps_in_plain_words(self):
        self.assertIn('"Is this your lot?" : siteNow() && !guide.changing ? "Your lot" : "Where is your lot?", "What your zoning allows", laneway() ? "Your laneway house" : "Your building and its homes", "A rough cost"]', self.a)
        self.assertIn('data-go="4">Continue to the cost</button>', self.a)
        self.assertIn("A first read of your lot", self.a)
        self.assertIn("if (say && archHome()) { setStatus(HOME_SAYS[n - 1], \"info\"); return; }", self.a)

    def test_the_cost_is_the_rate_alone(self):
        keys = self.a.split("const MONEY_KEYS = {")[1].split("};")[0]
        self.assertEqual(re.search(r"cost: \[([^\]]*)\]", keys).group(1), '"finance.hard_cost_per_m2_cad"')
        self.assertIn("cost: ", self.a.split("const MONEY_LEAD = {")[1].split("};")[0])
        self.assertIn("A catalogue rate, a placeholder", self.a)

    def test_the_inputs_column_says_it_in_the_same_words(self):
        self.assertIn('groupHtml("parcel", archHome() ? "Your lot" : "The site"', self.a)
        self.assertIn('groupHtml("money", archHome() ? "A rough cost" : "The money"', self.a)


class TheRead(unittest.TestCase):
    memo = read("memo/memo.js")

    def test_the_plain_words_lead_the_summary(self):
        # the homeowner's plain words first; the cohousing group's own summary takes the same place for the group
        # (9 Dec 2026, memo/coop-front.js), and the full read follows
        self.assertIn('${home ? plainFrontHtml(run) : ""}\n      ${coop ? coopFrontHtml(run) : ""}', self.memo)
        self.assertLess(self.memo.index('${home ? plainFrontHtml(run) : ""}'), self.memo.index(': archSummaryHtml(run, L)}'))
        self.assertIn('["plain", ".memo-panel #plain-front", "In plain words"]', self.memo)

    def test_the_cost_is_a_part_of_its_own(self):
        self.assertIn('data-tab="money"${home ? ` data-label="Cost"` : ""}', self.memo)
        tabs = read("memo/tabs.js")
        self.assertIn('homeowner: ["summary", "money", "comparison", "siteplan", "drawings"]', tabs)

    def test_the_homes_board_in_place_of_the_block_editor(self):
        self.assertIn("const board = archFirst && archBoard();", self.memo)
        self.assertIn("drawViewHtml(run, { homes: board })", self.memo)
        self.assertIn("if (archFirst && archBoard()) wireHomesBoard(run);", self.memo)
        # an open item's "Edit blocks" stays the architect's: no link into an editor the homeowner's page does not offer
        self.assertIn('u.edit && state.mode === "architect" && !archBoard()', read("memo/answers.js"))

    def test_no_revit_for_the_homeowner(self):
        self.assertIn(':root[data-mode="architect"][data-role="homeowner"] #revit-btn', read("app.css"))


if __name__ == "__main__":
    unittest.main()
