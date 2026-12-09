"""Another site goes back to the very beginning (9 Dec 2026, Kai: "when I click the another site button, it should take
me to the very beginning again"). It had kept the last site and opened on its second step. The page is checked in the
browser; this keeps the reset from being taken out by a later edit."""
import re
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
JS = (ROOT / "ffm" / "ui" / "architect.js").read_text(encoding="utf-8")


def body(name: str) -> str:
    m = re.search(rf"(?:async )?function {name}\(\) \{{(.*?)\n\}}", JS, re.S)
    assert m, name
    return m.group(1)


class AnotherSite(unittest.TestCase):
    def test_it_lets_go_of_the_site_the_option_and_the_lots_chosen(self):
        b = body("anotherSite")
        self.assertIn("await clearPreloadedSite()", b)      # no site, no option, the guide at 01
        self.assertIn("pickClear()", b)                     # the lots chosen on the map
        self.assertIn('guide.address = ""', b)
        self.assertIn("state.run = null", b)
        self.assertNotIn("guide.changing = true", b)        # the old "change the site" card, which kept the site

    def test_it_is_wired_to_the_button(self):
        self.assertIn('on("#arch-another", () => anotherSite()', JS)


if __name__ == "__main__":
    unittest.main()
