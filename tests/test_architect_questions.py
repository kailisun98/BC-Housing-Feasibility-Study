"""The architect is not asked three site questions at 01 (5 Dec 2026, Kai: "For the architect flow. remove the question
of community vision areas, ownership of land questions. and area plan questions"). They are the client's and the
City's to settle: the role's `skips` (roles.js) spares the architect them, the fields stay in the Site schedule, and a
run with them blank reads them as unsure, as Not sure does. No other role's questions change (a developer seeking no
funding was already not asked the two funders' questions, Community Vision and the owner; it is still asked the area
plan)."""

import copy
import re
import unittest
from datetime import date
from pathlib import Path

from ffm.engine import evaluate, load_json

ROOT = Path(__file__).resolve().parent.parent
UI = ROOT / "ffm" / "ui"
SKIPPED = ["in_former_community_vision_area", "owner_type", "area_plan"]


def read(rel: str) -> str:
    return (UI / rel).read_text(encoding="utf-8")


def role_block(roles: str, name: str) -> str:
    start = roles.index(f"\n  {name}: {{")
    return roles[start:roles.index("\n  },", start)]


class TheArchitectIsNotAsked(unittest.TestCase):
    def test_the_architect_skips_exactly_these_three(self):
        arch = role_block(read("roles.js"), "architect")
        got = re.search(r"skips: \[([^\]]*)\]", arch)
        self.assertIsNotNone(got)
        self.assertEqual(re.findall(r'"([^"]+)"', got.group(1)), SKIPPED)

    def test_each_is_a_question_asked_at_01(self):
        fields = read("fields.js")
        for key, q in zip(SKIPPED, ("Inside a former Community Vision area?", "Who owns the land?")):
            row = fields[fields.index(f'key: "{key}"'):]
            row = row[:row.index("info:")]
            self.assertIn("ask: { stop: 1", row)
            self.assertIn(f'q: "{q}"', row)
        # the area plan is asked of no one since 9 Dec 2026 (Kai: "the tool should automatically detect"): the lookup sets it
        row = fields[fields.index('key: "area_plan"'):]
        self.assertNotIn("ask:", row[:row.index("info:")])

    def test_no_other_role_skips_them(self):
        roles = read("roles.js")
        for name in ("nonprofit", "developer", "homeowner", "planner", "cohousing", "operator"):
            self.assertNotIn("skips:", role_block(roles, name), name)

    def test_the_route_and_its_count_leave_them_out(self):
        stage = read("route-stage.js")
        asked = stage[stage.index("function askedHere(k)"):]
        asked = asked[:asked.index("\n}\n")]
        self.assertIn("if (roleSkips(k)) return false;", asked)
        sched = read("schedule.js")
        self.assertIn("(!asked || (!!f.ask && !roleSkips(f.key)))", sched)
        self.assertIn('import { roleSkips } from "./roles.js";', sched)

    def test_the_site_schedule_keeps_the_fields(self):
        fields = read("fields.js")
        for key in SKIPPED:
            self.assertRegex(fields, rf'\{{ on: "site", key: "{key}", group: "(Policy areas|Owner)"')


class ARunWithThemBlank(unittest.TestCase):
    def test_it_runs_and_reads_them_as_unsure(self):
        site = copy.deepcopy(load_json(ROOT / "sites" / "998-e-19th-ave.json"))
        for key in SKIPPED:
            site[key] = None
        L = evaluate(site, load_json(ROOT / "options" / "998-e-19th-ave-as-approved.json"), date(2026, 12, 5))
        by = {}
        for r in L["results"]:
            by.setdefault(r["check"], []).append(r)
        cv = by["rezoning_policy_social_housing"][0]
        self.assertEqual(cv["status"], "uncertain")
        self.assertIn("not confirmed", cv["finding"])
        self.assertIn("not_applicable", [r["status"] for r in by["family_unit_share"]])   # the city-wide rule applies


if __name__ == "__main__":
    unittest.main()
