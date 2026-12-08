"""The first screen after "Who are you?" says less (8 Dec 2026, Kai: "the text is too long in all the descriptions",
then "Yes, that too" for "Start with the site"). The same things are offered; the sentences explaining them are short,
and what was in brackets beside a link is the link's title."""

import re
import unittest
from pathlib import Path

UI = Path(__file__).resolve().parent.parent / "ffm" / "ui"
read = lambda name: (UI / name).read_text(encoding="utf-8")


class TheFirstScreenSaysLess(unittest.TestCase):
    def test_the_lines_under_the_heading_and_the_field_are_one_short_sentence_each(self):
        stage = read("route-stage.js")
        self.assertIn('"Three steps: the site, the option, then the run."', stage)
        self.assertIn('''"A Vancouver address. The City's open data gives its district and parcel."''', stage)
        self.assertNotIn("Each card asks one thing and shows what it found.", stage)

    def test_the_other_ways_in_are_named_without_brackets_beside_them(self):
        card = read("route-stage.js").split("function cardSite()")[1].split("\nfunction ")[0]
        alt = card.split('<div class="addr-alt">')[1]
        self.assertNotIn('<span class="cont">(', alt)
        self.assertIn('id="stage-demo" title="998 E 19th Ave, as approved by Council on 25 Jul 2024">the demo case</button>', alt)
        self.assertIn('data-open-package title="A memo, or a package">a file someone sent you</button>', alt)
        self.assertIn("or a saved site", alt)

    def test_the_map_is_still_offered_under_the_field_in_fewer_words(self):
        stage, m = read("route-stage.js"), read("site-map.js")
        self.assertIn("Or press the lot on the map; press several for one site</p>", stage)
        self.assertIn("Or pick from the nearest lots:", m)
        self.assertIn(". Press one, or several for one site.`", m)

    def test_no_line_on_the_empty_first_screen_runs_past_fifteen_words(self):
        stage, m = read("route-stage.js"), read("site-map.js")
        for line in ("Three steps: the site, the option, then the run.",
                     "A Vancouver address. The City's open data gives its district and parcel.",
                     "Or press the lot on the map; press several for one site",
                     "Or pick from the nearest lots:"):
            self.assertIn(line, stage + m)
            self.assertLessEqual(len(line.split()), 15, line)
        self.assertRegex(stage, r"After the run, the memo opens here: \$\{[^}]+\} answers and the drawings\.")


if __name__ == "__main__":
    unittest.main()
