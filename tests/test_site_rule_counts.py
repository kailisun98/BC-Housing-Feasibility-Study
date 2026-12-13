"""The rule counts the site's pages state are the rule list's (13 Dec 2026).

The home and How it works pages said 196 rules for four days after the 197th was added (R1-1's laneway house, the
evening of 9 Dec 2026), while the presentation page said 197. A page that states a count is checked against the rules
here, so a new rule fails a test until the pages say it. How it works also gives a count per layer and the number of
rules not yet checked against their documents (the newest version's source.verified is false)."""

import re
import unittest
from collections import Counter
from pathlib import Path

from ffm.ui import server

UI = Path(server.STATIC_DIR)
WORDS = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve"]


class TheSiteCountsTheRules(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.rules = server.list_rules(None)
        cls.total = len(cls.rules)
        cls.home = (UI / "home.html").read_text(encoding="utf-8")
        cls.how = (UI / "how.html").read_text(encoding="utf-8")

    def test_the_home_page_states_the_rule_count(self):
        self.assertIn(f"<b>{self.total} rules in six layers</b>", self.home)

    def test_how_it_works_states_the_rule_count(self):
        self.assertIn(f"six layers of rules, {self.total} in all", self.how)
        self.assertIn(f"Inside · {self.total} rules", self.how)
        self.assertRegex(self.how, rf"\b\w+ of the {self.total} rules are not yet checked")

    def test_no_page_of_the_site_states_another_count(self):
        for page in server.SITE_PAGES:
            html = re.sub(r"<!--.*?-->", "", (UI / page).read_text(encoding="utf-8"), flags=re.S)
            for n in re.findall(r"\b(\d+) rules (?:in six layers|in all)|of the (\d+) rules\b|· (\d+) rules,", html):
                self.assertEqual(int(next(x for x in n if x)), self.total, page)

    def test_how_it_works_counts_each_layer(self):
        said = {k: int(n) for k, n in re.findall(
            r'class="lay"><span class="lk">([A-F])</span><div><b>[^<]+<span class="n">(\d+)', self.how)}
        self.assertEqual(said, dict(Counter(r["layer"] for r in self.rules)))
        self.assertEqual(sum(said.values()), self.total)

    def test_how_it_works_counts_the_rules_not_yet_checked(self):
        unchecked = [r["id"] for r in self.rules if (r.get("source") or {}).get("verified") is False]
        m = re.search(rf"(\w+) of the {self.total} rules are not yet checked", self.how)
        self.assertTrue(m, "How it works no longer says how many rules are not yet checked")
        self.assertEqual(m.group(1).lower(), WORDS[len(unchecked)], unchecked)


if __name__ == "__main__":
    unittest.main()
