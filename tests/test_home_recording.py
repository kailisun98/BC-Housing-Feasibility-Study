"""The home page's recording and its check against the City's report (13 Dec 2026).

Kai kept the home page as the tool's front door and had it borrow three things from the final presentation: a way
from the hero to a recording, the recording of 375 Glen Drive, and the table that sets the first run beside the
City's referral report. The recording's files and the table are the presentation's own, so what the home page names
has to be there, the two tables have to say the same, and the figures in the traced miss have to be the two
committed ledgers'."""

import json
import re
import unittest
from pathlib import Path

from ffm.ui import server

UI = Path(server.STATIC_DIR)
ROOT = UI.parent.parent
RUNS = ROOT / "outputs" / "375-glen-drive"


def section(html, sid):
    """The <section> with this id, as text."""
    start = html.index(f'id="{sid}"')
    start = html.rindex("<section", 0, start)
    return html[start:html.index("</section>", start)]


def rows(html):
    """A table's body rows as lists of cell text, the tags dropped."""
    body = re.search(r"<tbody>(.*?)</tbody>", html, re.S).group(1)
    return [[re.sub(r"<[^>]+>", "", cell).strip() for cell in re.findall(r"<td[^>]*>(.*?)</td>", row, re.S)]
            for row in re.findall(r"<tr>(.*?)</tr>", body, re.S)]


def family_result(run, rule_id):
    ledger = json.loads((RUNS / run / "ledger.json").read_text(encoding="utf-8"))
    return next(r for r in ledger["results"] if r["rule_id"] == rule_id)


class HomeRecordingAndCheck(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.html = (UI / "home.html").read_text(encoding="utf-8")
        cls.presentation = (UI / "presentation.html").read_text(encoding="utf-8")

    def test_the_hero_leads_to_the_recording(self):
        hero = self.html[self.html.index('<section class="hh"'):self.html.index('<section class="sec who"')]
        self.assertIn('href="#watch"', hero)
        # one form in the hero still: the recording is a link beside it, never a second thing asked
        self.assertEqual(hero.count("<form"), 1)

    def test_every_jump_lands_on_the_page(self):
        ids = set(re.findall(r'\bid="([^"]+)"', self.html))
        for target in re.findall(r'href="#([^"]+)"', self.html):
            self.assertIn(target, ids, f"#{target} goes nowhere")
        for labels in re.findall(r'aria-labelledby="([^"]+)"', self.html):
            for label in labels.split():
                self.assertIn(label, ids)

    def test_the_recording_waits_for_play_and_has_a_poster_and_captions(self):
        videos = re.findall(r"<video\b.*?</video>", self.html, re.S)
        self.assertEqual(len(videos), 1, "the home page plays one recording")
        v = videos[0]
        # nothing of the recording is fetched by a visitor who came to type an address
        self.assertIn('preload="none"', v)
        self.assertNotIn("autoplay", v)
        names = re.findall(r'(?:src|poster)="(media/[\w-]+\.(?:mp4|jpg|vtt))"', v)
        self.assertEqual(sorted(n.rsplit(".", 1)[1] for n in names), ["jpg", "mp4", "vtt"])
        for name in names:
            self.assertTrue((UI / name).is_file(), f"{name} is not in ffm/ui")
            self.assertTrue(server.STATIC_PATH.match(name), f"{name} is not served")
        self.assertRegex(v, r'<track kind="captions"[^>]*src="media/[\w-]+\.vtt"')

    def test_the_recording_is_the_presentations_and_says_where_it_was_made(self):
        watch = section(self.html, "watch")
        self.assertIn('src="media/case-bc-housing.mp4"', self.presentation)
        self.assertIn('src="media/case-bc-housing.mp4"', watch)
        # the recording is of the BC Housing check, whose screens are not the ones the address box opens
        self.assertIn('href="bchft/"', watch)
        self.assertIn("27 Nov 2026", watch)
        self.assertIn('href="presentation.html"', watch)

    def test_the_table_is_the_presentations(self):
        mine = rows(section(self.html, "checked"))
        theirs = rows(section(self.presentation, "evidence"))
        self.assertEqual(len(mine), 5)
        self.assertEqual(mine, theirs)
        self.assertIn('href="presentation.html#evidence"', self.html)

    def test_the_traced_miss_states_the_two_ledgers_figures(self):
        check = section(self.html, "checked")
        first = family_result("first-run", "cov.family_units")
        self.assertEqual(first["status"], "fail")
        for said in ("40 of 163", "24.5%", "35.0%"):
            self.assertIn(said, first["finding"])
        now = family_result("as-proposed", "cov.dtes.family_units")
        self.assertEqual(now["status"], "pass")
        for said in ("40 of 138", "29.0%", "25.0%", "25 supportive homes"):
            self.assertIn(said, now["finding"])
        self.assertIn("referral report", now["source"]["title"])
        for said in ("24.5%", "40 of 163", "35%", "25%", "29.0%", "40 of 138", "25 supportive homes"):
            self.assertIn(said, check)

    def test_both_runs_it_opens_are_committed(self):
        link = re.search(r'href="app\.html\?run=([\w/-]+)&amp;compare=([\w/-]+)"', section(self.html, "checked"))
        self.assertTrue(link, "the check no longer opens the two runs")
        for run in link.groups():
            self.assertTrue((ROOT / "outputs" / run / "ledger.json").is_file(), run)

    def test_it_states_one_rule_count(self):
        # the presentation counts the rules on its own day; the home page keeps the one count it had
        self.assertEqual(len(set(re.findall(r"(\d+) rules\b", self.html))), 1)


if __name__ == "__main__":
    unittest.main()
