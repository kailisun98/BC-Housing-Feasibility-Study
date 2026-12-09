"""Cohousing read for a housing co-operative's funding (8 Dec 2026, Kai: "focus on cooperatives like
https://www.bch-mc.ca/. Remove everything that does not apply").

An option with `funding_focus: "cooperative"` reads only the layer E programs that fund a co-op's homes (ffm/coop.py
COOP_PROGRAMS); every other program is not applicable, outside the references and the open items. Build Canada Homes
is the default target, read against what it publishes that it looks for (checks.bch_coop_fit)."""
from __future__ import annotations

import json
import re
import unittest
from datetime import date
from pathlib import Path

from ffm.coop import COOP_PROGRAMS, TARGET_DEFAULT
from ffm.engine import diff, evaluate, takes_ref
from ffm.rules_loader import load_rules

ROOT = Path(__file__).resolve().parents[1]
SITE = json.loads((ROOT / "sites" / "998-e-19th-ave.json").read_text(encoding="utf-8"))
BASE = json.loads((ROOT / "options" / "998-e-19th-ave-as-approved.json").read_text(encoding="utf-8"))
ON = date(2026, 12, 8)


def coop(**over):
    opt = {**BASE, "funding_focus": "cooperative", "proponent_type": "housing_cooperative", "cohousing": True,
           "public_funding": True, "target_programs": [], "site_control": "finalized",
           "coop": {"non_market": True, "modern_methods": True, "partners": True}}
    for k, v in over.items():
        if k == "coop":
            opt["coop"] = {**opt["coop"], **v}
        else:
            opt[k] = v
    return opt


def by_id(ledger, rid):
    return next(r for r in ledger["results"] if r["rule_id"] == rid)


class OnlyTheCoopPrograms(unittest.TestCase):
    def test_every_other_program_is_not_applicable_and_takes_no_ref(self):
        L = evaluate(SITE, coop(), ON)
        e = [r for r in L["results"] if r["layer"] == "E"]
        self.assertTrue(e)
        for r in e:
            if r["rule_id"] in COOP_PROGRAMS:
                continue
            self.assertEqual(r["status"], "not_applicable", r["rule_id"])
            self.assertEqual(r.get("elsewhere"), "focus", r["rule_id"])
            self.assertFalse(takes_ref(r), r["rule_id"])
            self.assertIn("housing co-operative", r["finding"])

    def test_no_open_item_comes_from_a_program_outside_the_focus(self):
        L = evaluate(SITE, coop(), ON)
        a = L["summary"]["answers"]
        items = [x["rule_id"] for k in ("unsure", "conditional", "fail") for x in a.get(k, []) if isinstance(x, dict)]
        for rid in items:
            if rid.split(".")[0] in ("bch", "canada", "cmhc", "bc") or rid.startswith("cov.chip"):
                self.assertIn(rid, COOP_PROGRAMS, rid)

    def test_every_coop_program_is_a_rule(self):
        ids = {r.id for r in load_rules(ROOT / "rules")}
        for rid in COOP_PROGRAMS:
            self.assertIn(rid, ids)
        for rid in TARGET_DEFAULT:
            self.assertIn(rid, COOP_PROGRAMS)

    def test_without_the_focus_nothing_changes_and_the_coop_read_stays_out(self):
        L = evaluate(SITE, BASE, ON)
        r = by_id(L, "canada.bch.coop_fit")
        self.assertEqual(r["status"], "not_applicable")
        self.assertEqual(r.get("elsewhere"), "focus")
        self.assertFalse(takes_ref(r))
        self.assertNotIn("focus", L["summary"]["answers"]["funded"])
        for rid in ("bch.esp.program", "canada.bch.program"):
            self.assertNotEqual(by_id(L, rid).get("elsewhere"), "focus", rid)


class BuildCanadaHomesFit(unittest.TestCase):
    def status(self, **over):
        return by_id(evaluate(SITE, coop(**over), ON), "canada.bch.coop_fit")

    def test_every_priority_answered_and_the_land_in_hand_lines_up(self):
        r = self.status()
        self.assertEqual(r["status"], "pass", r["finding"])
        self.assertIn("not its assessment", r["finding"])
        self.assertTrue(r["values"]["intake"]["open"])

    def test_homes_that_are_not_non_market_do_not_line_up(self):
        r = self.status(coop={"non_market": False})
        self.assertEqual(r["status"], "fail")
        self.assertTrue(r["action"].startswith("The group:"))

    def test_no_modern_method_or_land_on_its_way_is_something_to_work_on(self):
        self.assertEqual(self.status(coop={"modern_methods": False})["status"], "conditional")
        self.assertEqual(self.status(site_control="letter_of_intent")["status"], "conditional")

    def test_a_question_not_answered_leaves_it_uncertain(self):
        r = self.status(coop={"partners": None})
        self.assertEqual(r["status"], "uncertain")
        self.assertIn("partners", r["finding"])
        self.assertIn("BCH Portal", r["action"])

    def test_a_cmhc_catalogue_design_counts_as_a_standardized_design(self):
        r = self.status(coop={"modern_methods": None}, r11={"scheme": "cmhc"})
        self.assertEqual(r["status"], "pass", r["finding"])

    def test_the_finding_reads_as_sentences(self):
        f = self.status(coop={"partners": None})["finding"]
        self.assertNotIn("None", f)
        self.assertNotIn("_", f)
        self.assertIsNone(re.search(r"\b(\w+) \1\b", f, re.I), f)


class TheFundersAnswer(unittest.TestCase):
    def test_bch_is_the_target_unless_the_group_chose_another(self):
        f = evaluate(SITE, coop(), ON)["summary"]["answers"]["funded"]
        self.assertEqual(f["focus"], "cooperative")
        self.assertIn("Build Canada Homes", f["words"])
        targeted = [p["rule_id"] for p in f["coop_programs"] if p["targeted"]]
        self.assertEqual(targeted, ["canada.bch.coop_fit"])
        self.assertTrue(f["scope"].startswith("Read for a housing co-operative"))
        f2 = evaluate(SITE, coop(target_programs=["bc.bcbuilds.eligibility"]), ON)["summary"]["answers"]["funded"]
        self.assertEqual([p["rule_id"] for p in f2["coop_programs"] if p["targeted"]], ["bc.bcbuilds.eligibility"])

    def test_the_programs_listed_are_the_coop_ones_only(self):
        f = evaluate(SITE, coop(), ON)["summary"]["answers"]["funded"]
        self.assertTrue(f["coop_programs"])
        for p in f["coop_programs"]:
            self.assertIn(p["rule_id"], COOP_PROGRAMS)
            self.assertTrue(p["program"])

    def test_not_seeking_public_funding_still_reads_not_sought(self):
        f = evaluate(SITE, coop(public_funding=False), ON)["summary"]["answers"]["funded"]
        self.assertTrue(f.get("not_sought"))
        self.assertNotIn("coop_programs", f)


class AStrataGroup(unittest.TestCase):
    """A cohousing group that builds as a strata (9 Dec 2026, the Strathcona group's walk: strata chosen at 02, and the
    funding still read "for a housing co-operative", with Build Canada Homes asking for non-market housing charges)."""

    def strata(self, **over):
        return evaluate(SITE, coop(legal_form="strata", **over), ON)

    def test_no_coop_program_is_read_and_none_takes_a_ref(self):
        L = self.strata()
        for r in (x for x in L["results"] if x["layer"] == "E"):
            self.assertEqual(r["status"], "not_applicable", r["rule_id"])
            self.assertFalse(takes_ref(r), r["rule_id"])
            if r["rule_id"] in COOP_PROGRAMS:
                self.assertTrue(r["finding"].startswith("Not read for a strata"), r["finding"])

    def test_the_answer_says_why_and_opens_no_funding_item(self):
        L = self.strata()
        f = L["summary"]["answers"]["funded"]
        self.assertTrue(f.get("strata"))
        self.assertEqual(f["verdict"], "not assessed")
        self.assertEqual(f["coop_programs"], [])
        self.assertTrue(f["words"].startswith("Not read for a strata"))
        self.assertIn("each household owns its home", f["scope"])
        self.assertIn("Build Canada Homes", f["scope"])
        items = [x["rule_id"] for x in L["summary"]["answers"]["unsure"]]
        self.assertNotIn("canada.bch.coop_fit", items)
        self.assertFalse([i for i in items if i in COOP_PROGRAMS])
        # the legal form's own item stays
        self.assertIn("coverage.cohousing_tenure", items)

    def test_the_front_sheet_names_no_program_and_the_short_word(self):
        from ffm.memo import front_sheet
        fr = front_sheet(self.strata(), None)
        self.assertTrue(fr["programs"].startswith("None read: the group builds as a strata"), fr["programs"])
        row = next(v for v in fr["verdicts"] if v["label"] == "The funders' criteria")
        self.assertEqual(row["verdict"], "Not read for a strata")

    def test_a_coop_form_still_reads_the_programs(self):
        for form in ("co_op_equity", "co_op_non_equity", None):
            f = evaluate(SITE, coop(legal_form=form), ON)["summary"]["answers"]["funded"]
            self.assertFalse(f.get("strata"), form)
            self.assertTrue(f["coop_programs"], form)

    def test_the_page_twins(self):
        js = (UI / "coop-sheet.js").read_text(encoding="utf-8")
        self.assertIn('export const isStrata = () => C.form === "strata";', js)
        self.assertIn('if (isStrata()) delete o.proponent_type; else o.proponent_type = "housing_cooperative";', js)
        self.assertIn("o.target_programs = isStrata() ? [] :", js)
        self.assertIn("if (f.strata) return", js)
        ans = (UI / "memo" / "answers.js").read_text(encoding="utf-8")
        from ffm.coop import STRATA_WORD
        self.assertIn(f'export const STRATA_WORD = "{STRATA_WORD}";', ans)
        self.assertIn("fd.strata", (UI / "memo" / "front.js").read_text(encoding="utf-8"))


UI = ROOT / "ffm" / "ui"


class ThePage(unittest.TestCase):
    """The cohousing planner on the architect's sheet, its Co-op funding part and the homes board."""

    def test_the_page_names_the_same_coop_programs(self):
        js = (UI / "coop-sheet.js").read_text(encoding="utf-8")
        block = js[js.index("export const COOP_PROGRAMS"):js.index("};", js.index("export const COOP_PROGRAMS"))]
        self.assertEqual(sorted(re.findall(r'"([a-z_.]+)": \[', block)), sorted(COOP_PROGRAMS))
        self.assertIn(f'export const TARGET_DEFAULT = {json.dumps(TARGET_DEFAULT)};', js)

    def test_the_cohousing_role_works_on_the_architects_sheet_and_seeks_coop_funding(self):
        js = (UI / "roles.js").read_text(encoding="utf-8")
        line = next(l for l in js.splitlines() if l.strip().startswith('label: "Cohousing planner"'))
        self.assertIn('mode: "architect"', line)
        self.assertIn("coop: true", line)
        self.assertNotIn("no_funders", line)
        self.assertIn('proponent_type: "housing_cooperative", public_funding: true', js)
        self.assertIn('export const archCoop = () => state.mode === "architect" && state.role === "cohousing";', (UI / "core" / "state.js").read_text(encoding="utf-8"))

    def test_the_sheet_writes_the_option_for_a_coop(self):
        js = (UI / "coop-sheet.js").read_text(encoding="utf-8")
        for line in ('o.funding_focus = "cooperative";', 'o.proponent_type = "housing_cooperative";', "o.public_funding = true;"):
            self.assertIn(line, js)
        arch = (UI / "architect.js").read_text(encoding="utf-8")
        self.assertIn("if (archCoop()) coopWrite(o);", arch)
        # written after the tenure's own answer, which sets no public funding for homes that are not social housing
        self.assertLess(arch.index("o.public_funding = false; }"), arch.index("if (archCoop()) coopWrite(o);"))

    def test_the_memo_has_the_coop_part_and_the_board(self):
        tabs = (UI / "memo" / "tabs.js").read_text(encoding="utf-8")
        self.assertIn('{ id: "coop", label: "Co-op funding" }', tabs)
        self.assertIn('cohousing: ["summary", "coop", "comparison", "siteplan", "drawings"]', tabs)
        memo = (UI / "memo" / "memo.js").read_text(encoding="utf-8")
        self.assertIn('id="panel-coop" data-tab="coop"', memo)
        self.assertIn("homesBoardHtml(run)", memo)
        self.assertIn("wireHomesBoard(run)", memo)

    def test_the_board_writes_the_zones_the_engine_reads(self):
        js = (UI / "homes-board.js").read_text(encoding="utf-8")
        keep = re.search(r"const KEEP = \[([^\]]+)\]", js).group(1)
        for k in ("block", "x", "y", "w", "d", "home", "levels", "stairs", "accessible"):
            self.assertIn(f'"{k}"', keep)
        # the first building's zones as layout.zones, another building's under layout.by_building[key] (8 Dec 2026)
        self.assertIn("lay.zones = zonesOf(", js)
        self.assertIn("by[s.key] = Object.assign({}, by[s.key] || {}, { zones: zonesOf(s.floors) })", js)
        self.assertIn("state.option.layout = lay;", js)


class DiffIgnoresTheDateInANotInForceSentence(unittest.TestCase):
    def test_a_rule_in_force_on_neither_date_is_not_a_change(self):
        a = evaluate(SITE, BASE, date(2026, 10, 26))
        b = evaluate(SITE, BASE, date(2026, 10, 27))
        self.assertNotIn("canada.bch.coop_fit", [c["rule_id"] for c in diff(a, b)["changes"]])


if __name__ == "__main__":
    unittest.main()
