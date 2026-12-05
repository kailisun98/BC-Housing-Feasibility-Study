"""The pre-development budget (5 Dec 2026, a funder's wish): the cost of closing each open item that needs a paid
consultant against a pre-development loan ceiling. With no mode chosen the section is not shown (no mandatory
input before a first answer); placeholders are declared and marked; typed figures stand over them; a blank line
stays blank, never zero; the ceiling is never assumed."""

import unittest
from datetime import date
from pathlib import Path

from ffm import predev
from ffm.engine import evaluate, load_json

ROOT = Path(__file__).resolve().parent.parent
SITE = load_json(ROOT / "sites" / "998-e-19th-ave.json")
OPTION = load_json(ROOT / "options" / "998-e-19th-ave-as-approved.json")
AS_OF = date(2026, 10, 23)


class NoModeChosen(unittest.TestCase):
    def test_nothing_is_shown_and_nothing_is_mandatory(self):
        L = evaluate(SITE, OPTION, AS_OF)
        pd = predev.build(L, OPTION)
        self.assertFalse(pd["available"])
        self.assertIsNone(pd["mode"])
        self.assertEqual(predev.markdown(pd), [])

    def test_an_option_with_no_predev_key_at_all_is_the_same_as_an_empty_one(self):
        opt = {k: v for k, v in OPTION.items() if k != "predev"}
        L = evaluate(SITE, opt, AS_OF)
        self.assertFalse(predev.build(L, opt)["available"])


class Placeholders(unittest.TestCase):
    def setUp(self):
        self.L = evaluate(SITE, OPTION, AS_OF)

    def test_every_standing_role_gets_its_declared_figure_marked_a_placeholder(self):
        opt = {**OPTION, "predev": {"mode": "placeholders"}}
        pd = predev.build(self.L, opt)
        self.assertTrue(pd["available"])
        keys = {i["key"] for i in pd["items"]}
        self.assertEqual(keys, {"surveyor", "arborist", "geotechnical", "code_consultant", "cost_consultant", "lawyer"})
        self.assertTrue(all(i["placeholder"] and i["value"] is not None for i in pd["items"]))
        self.assertEqual(pd["total"], sum(i["value"] for i in pd["items"]))
        self.assertFalse(pd["total_is_partial"])

    def test_the_arborist_closes_this_runs_own_tree_open_item(self):
        opt = {**OPTION, "predev": {"mode": "placeholders"}}
        pd = predev.build(self.L, opt)
        arborist = next(i for i in pd["items"] if i["key"] == "arborist")
        self.assertTrue(any("tree" in c["title"].lower() or "Protection of Trees" in c["title"] for c in arborist["closes"]))
        # a role no open item of this run names still shows, as a standard pre-development item
        lawyer = next(i for i in pd["items"] if i["key"] == "lawyer")
        self.assertEqual(lawyer["closes"], [])

    def test_a_typed_figure_stands_over_its_placeholder_and_says_so(self):
        opt = {**OPTION, "predev": {"mode": "placeholders", "items": {"surveyor": 9500}}}
        pd = predev.build(self.L, opt)
        surveyor = next(i for i in pd["items"] if i["key"] == "surveyor")
        self.assertEqual(surveyor["value"], 9500)
        self.assertFalse(surveyor["placeholder"])
        self.assertIn("entered", surveyor["note"])


class TypedFromBlank(unittest.TestCase):
    def setUp(self):
        self.L = evaluate(SITE, OPTION, AS_OF)

    def test_every_figure_is_blank_until_typed(self):
        opt = {**OPTION, "predev": {"mode": "typed"}}
        pd = predev.build(self.L, opt)
        self.assertTrue(pd["available"])
        self.assertTrue(all(i["value"] is None for i in pd["items"]))
        self.assertIsNone(pd["total"])          # never a $0 total for an uncosted budget
        self.assertTrue(pd["total_is_partial"])

    def test_a_blank_line_stays_blank_never_zero_even_once_some_are_typed(self):
        opt = {**OPTION, "predev": {"mode": "typed", "items": {"arborist": 4000, "lawyer": 8000}}}
        pd = predev.build(self.L, opt)
        self.assertEqual(pd["total"], 12000)
        self.assertTrue(pd["total_is_partial"])
        surveyor = next(i for i in pd["items"] if i["key"] == "surveyor")
        self.assertIsNone(surveyor["value"])
        self.assertNotEqual(surveyor["value"], 0)


class Ceiling(unittest.TestCase):
    def setUp(self):
        self.L = evaluate(SITE, OPTION, AS_OF)

    def test_the_ceiling_is_never_assumed(self):
        opt = {**OPTION, "predev": {"mode": "placeholders"}}
        pd = predev.build(self.L, opt)
        self.assertIsNone(pd["ceiling"]["value"])
        self.assertIsNone(pd["against_ceiling"])

    def test_the_total_is_read_against_a_typed_ceiling_and_its_source(self):
        opt = {**OPTION, "predev": {"mode": "placeholders", "ceiling_cad": 50000, "ceiling_source": "Board motion, 1 Oct 2026"}}
        pd = predev.build(self.L, opt)
        self.assertEqual(pd["ceiling"], {"value": 50000.0, "source": "Board motion, 1 Oct 2026"})
        self.assertEqual(pd["against_ceiling"], {"over": pd["total"] - 50000, "share": round(pd["total"] / 50000, 3)})

    def test_against_ceiling_waits_for_every_figure_even_with_a_ceiling_typed(self):
        opt = {**OPTION, "predev": {"mode": "typed", "items": {"surveyor": 9000}, "ceiling_cad": 50000, "ceiling_source": "Board motion"}}
        pd = predev.build(self.L, opt)
        self.assertIsNone(pd["against_ceiling"])   # the total itself is partial


class Markdown(unittest.TestCase):
    def test_the_memo_section_prints_placeholders_marked_and_blanks_as_words_not_zero(self):
        L = evaluate(SITE, OPTION, AS_OF)
        opt = {**OPTION, "predev": {"mode": "typed", "items": {"arborist": 4000}, "ceiling_cad": 50000, "ceiling_source": "Board motion"}}
        pd = predev.build(L, opt)
        text = "\n".join(predev.markdown(pd))
        self.assertIn("Pre-development budget", text)
        self.assertIn("not yet typed", text)
        self.assertNotIn("$0", text)
        self.assertIn("$4,000", text)
        self.assertIn("Board motion", text)


if __name__ == "__main__":
    unittest.main()
