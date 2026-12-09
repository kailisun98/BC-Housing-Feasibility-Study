"""Wish list piece 6, the City hand-off (5 Dec 2026, Kai: "a pre-application enquiry sheet for the City, what staff said
recorded and dated against the assumption it replaces, and open items grouped by who must be hired"; on a staff answer:
"the answer sets the field and the next run reads it; the memo shows 'City staff said …, 4 Dec 2026' as its source.
Staff are recorded by role, not name").

The engine groups answer 3's open items by the trade a person hires (`hire_for`, `hire_groups`), says which the City
answers (`answered_by`), and reads `site.staff_said` (`staff_said`, `cite_staff`); memo.md prints both; the page draws
the groups, the record at 01 and the enquiry sheet."""

import copy
import re
import unittest
from datetime import date
from pathlib import Path

from ffm import engine, memo
from ffm.engine import evaluate, load_json

ROOT = Path(__file__).resolve().parents[1]
UI = ROOT / "ffm" / "ui"
SITE = load_json(ROOT / "sites" / "998-e-19th-ave.json")
OPTION = load_json(ROOT / "options" / "998-e-19th-ave-as-approved.json")
ON = date(2026, 10, 23)


def with_staff(site, **records):
    s = copy.deepcopy(site)
    s["staff_said"] = records
    return s


TOA_NO = {"value": False, "said": "Inside a transit-oriented area: no", "role": "rezoning_planner", "on": "2026-12-04",
          "words": "Not in a TOA."}


class ByWhoMustBeHired(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.L = evaluate(SITE, OPTION, ON)
        cls.ans = cls.L["summary"]["answers"]
        cls.by = {u["rule_id"]: u for u in cls.ans["unsure"]}

    def test_each_open_item_says_who_is_hired_and_who_answers(self):
        self.assertEqual(self.by["coverage.yards"]["hire"], "an architect")
        self.assertEqual(self.by["cov.trees.replacement"]["hire"], "a certified arborist")
        self.assertEqual(self.by["cov.trees.replacement"]["answered_by"], "city", "the arborist's report goes to City staff")
        self.assertIsNone(self.by["bch.chf.eligibility"]["hire"])
        self.assertEqual(self.by["bch.chf.eligibility"]["answered_by"], "funder")

    def test_the_groups_put_the_trades_first_in_the_order_they_come(self):
        groups = self.ans["by_hire"]
        self.assertEqual([g["kind"] for g in groups], ["hire", "hire", "funder"])
        self.assertEqual([g["who"] for g in groups[:2]], ["an architect", "a certified arborist"])
        self.assertEqual(sum(len(g["items"]) for g in groups), len(self.ans["unsure"]), "every open item is in one group")

    def test_the_rules(self):
        self.assertEqual(engine.hire_for("coverage.assembly", None, ""), "a BC land surveyor")
        self.assertEqual(engine.hire_for("x", "district_setbacks", "Architect: draw it"), "an architect")
        self.assertIsNone(engine.hire_for("x", "chf_fit", "Manager: ask BC Housing"))
        self.assertEqual(engine.answered_by("the City of Vancouver's rezoning centre"), "city")
        self.assertEqual(engine.answered_by("BC Housing, a development manager"), "funder")
        self.assertIsNone(engine.answered_by(None))
        g = engine.hire_groups([{"rule_id": "a", "title": "A", "answered_by": "city"}, {"rule_id": "b", "title": "B", "hire": "a certified arborist"},
                                {"rule_id": "c", "title": "C"}])
        self.assertEqual([x["kind"] for x in g], ["hire", "city", "own"])
        self.assertEqual(g[1]["who"], engine.HIRE_GROUP_WORDS["city"])

    def test_memo_md_lists_the_groups(self):
        md = memo.markdown(self.L)
        self.assertIn("**By who must be hired:**", md)
        self.assertIn("- An architect: Yards not checked", md)
        self.assertIn("- A certified arborist: Protection of Trees By-law 9958", md)


class WhatCityStaffSaid(unittest.TestCase):
    def test_a_record_against_the_answer_it_replaced_is_current_and_dated(self):
        said = engine.staff_said(with_staff(SITE, in_transit_oriented_area=TOA_NO))
        self.assertEqual(len(said), 1)
        s = said[0]
        self.assertTrue(s["current"])
        self.assertEqual(s["on"], "2026-12-04")
        self.assertEqual(s["role_words"], "a rezoning planner")
        self.assertEqual(s["line"], "City staff said inside a transit-oriented area: no, 4 Dec 2026 (a rezoning planner): “Not in a TOA.”")

    def test_an_answer_changed_since_is_not_cited(self):
        site = with_staff(SITE, in_transit_oriented_area=TOA_NO)
        site["in_transit_oriented_area"] = True
        self.assertFalse(engine.staff_said(site)[0]["current"])
        L = evaluate(site, OPTION, ON)
        self.assertFalse(any(r.get("staff_said") for r in L["results"]))
        self.assertNotIn("What City staff said", memo.markdown(L))

    def test_staff_are_recorded_by_role_never_by_name(self):
        rec = {**TOA_NO, "role": "Jane Smith"}
        s = engine.staff_said(with_staff(SITE, in_transit_oriented_area=rec))[0]
        self.assertEqual(s["role"], "other")
        self.assertNotIn("Jane", s["line"])

    def test_a_field_staff_cannot_answer_is_left_out(self):
        self.assertEqual(engine.staff_said(with_staff(SITE, site_area_m2={"value": 900, "said": "Area: 900", "role": "other", "on": "2026-12-04"})), [])

    def test_the_findings_that_read_it_cite_it_even_where_it_makes_a_rule_not_applicable(self):
        L = evaluate(with_staff(SITE, in_transit_oriented_area=TOA_NO), OPTION, ON)
        toa = next(r for r in L["results"] if r["rule_id"] == "bc.toa.minimum_density")
        self.assertEqual(toa["status"], "not_applicable")
        self.assertIn("Read with what City staff said inside a transit-oriented area: no, 4 Dec 2026", toa["finding"])
        self.assertTrue(toa["finding"].endswith("“Not in a TOA.”"), "no second full stop after the quote")
        ssmuh = next(r for r in L["results"] if r["rule_id"] == "bc.ssmuh.minimum_units")
        self.assertNotIn("staff_said", ssmuh, "a rule written for other districts is not cited")
        self.assertIn("staff_said", L["summary"]["answers"])

    def test_memo_md_says_what_staff_said(self):
        md = memo.markdown(evaluate(with_staff(SITE, in_transit_oriented_area=TOA_NO), OPTION, ON))
        self.assertIn("**What City staff said** (by role, never by name", md)
        self.assertIn("- City staff said inside a transit-oriented area: no, 4 Dec 2026 (a rezoning planner): “Not in a TOA.”\n", md)

    def test_sentence(self):
        self.assertEqual(engine.sentence("Yes"), "Yes.")
        self.assertEqual(engine.sentence("“Yes.”"), "“Yes.”")
        self.assertEqual(engine.sentence("Done."), "Done.")


class ThePage(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.fields = (UI / "fields.js").read_text(encoding="utf-8")
        cls.stage = (UI / "route-stage.js").read_text(encoding="utf-8")
        cls.enq = (UI / "memo" / "enquiry.js").read_text(encoding="utf-8")
        cls.css = (UI / "app.css").read_text(encoding="utf-8")

    def test_the_roles_are_the_engines(self):
        block = self.fields[self.fields.index("export const STAFF_ROLES"):self.fields.index("export const ANSWERS")]
        self.assertEqual(re.findall(r'\["(\w+)", "', block), list(engine.STAFF_ROLES))

    def test_the_questions_staff_answer_are_the_engines(self):
        # each `staff: true` belongs to the field whose key comes last before it
        keys = set()
        for m in re.finditer(r"staff: true", self.fields):
            k = re.findall(r'key: "([\w.]+)"', self.fields[:m.start()])
            keys.add(k[-1])
        # the area plan is no longer asked (9 Dec 2026, Kai: "the tool should automatically detect"): the lookup sets
        # it, and the engine still cites what staff said of it in a site file that records it
        self.assertEqual(keys, set(engine.STAFF_READS) - {"area_plan"})

    def test_answer_3_draws_the_groups_and_what_staff_said(self):
        answers = (UI / "memo" / "answers.js").read_text(encoding="utf-8")
        lanes = (UI / "memo" / "lanes.js").read_text(encoding="utf-8")
        for piece in ("hireHtml(hireGroups(L, lay)", 'answered_by === "city"', "What City staff said", "sentence(s.line)"):
            self.assertIn(piece, answers)
        for piece in ("export function hireGroups", "export function hireHtml", "data-enquiry", "Enquiry sheet for the City", "You, the architect"):
            self.assertIn(piece, lanes)

    def test_the_record_at_01(self):
        for piece in ("function staffCell", "function staffForm", "function recordStaff", "data-staff-open", "data-staff-drop",
                      "Staff are recorded by role, never by name", "state.site.staff_said = {", "const dropped = dropRec();"):
            self.assertIn(piece, self.stage)
        self.assertNotRegex(self.stage[self.stage.index("function staffForm"):self.stage.index("function recordStaff")], r"(?i)name\"|id=\"staff-name",
                            "the form asks for a role, never a name")

    def test_the_enquiry_sheet(self):
        for piece in ("Enquiry for the City of Vancouver · pre-application", "Questions for City staff", "The memo reads",
                      "Role (not a name)", "About the site", "Already said by City staff", "window.print()", "Save as PDF",
                      'window.addEventListener("afterprint", clearEnquiry)'):
            self.assertIn(piece, self.enq)
        self.assertNotIn('from "./memo.js"', self.enq, "memo.js imports it: no cycle")
        memo_js = (UI / "memo" / "memo.js").read_text(encoding="utf-8")
        self.assertIn("printEnquiry(state.run, refOf)", memo_js)
        self.assertIn("@page enq { size: portrait;", self.css)
        self.assertIn("body.enq-printing > *:not(#enq-print) { display: none !important; }", self.css)
        self.assertIn("body.enq-printing #enq-print { display: block; page: enq; }", self.css)


if __name__ == "__main__":
    unittest.main()
