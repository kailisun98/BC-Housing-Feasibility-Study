"""BCHFT's site is one landing page since 8 Dec 2026 (Kai: the funding check's site as one page in First Read's
current design). The general tool's how, who, case and brand pages are First Read's, so nothing here links to them,
and the tool and the page wear First Read's own stylesheets."""
import re
import unittest
from pathlib import Path

from ffm.ui import server

UI = Path(__file__).resolve().parents[1] / "ffm" / "ui"


class OnePage(unittest.TestCase):
    def test_one_site_page(self):
        self.assertEqual(server.SITE_PAGES, ("home.html",))
        for gone in ("how.html", "who.html", "case.html", "brand.html"):
            self.assertFalse((UI / gone).exists(), gone)

    def test_no_link_to_a_page_that_is_gone(self):
        for page in ("home.html", "index.html"):
            text = (UI / page).read_text(encoding="utf-8")
            self.assertIsNone(re.search(r'href="(how|who|case|brand)\.html', text), page)

    def test_the_page_holds_the_case_and_the_way_in(self):
        text = (UI / "home.html").read_text(encoding="utf-8")
        for part in ('id="page-one"', 'id="revisions"', 'id="how"', 'id="try"', 'href="app.html?mode=manager"',
                     "app.html?tour=1", "176 rules in six layers", '<script src="site.js"></script>'):
            self.assertIn(part, text)
        self.assertIn("  </nav>\n", text)       # pages._with_parent adds the way back before this line

    def test_the_tool_keeps_its_own_rules_on_first_reads_css(self):
        css = (UI / "app.css").read_text(encoding="utf-8")
        for rule in (".seg-thumb", ".strip .general-link", ".confidential-band", ".predev-", ".decision"):
            self.assertIn(rule, css)


if __name__ == "__main__":
    unittest.main()
