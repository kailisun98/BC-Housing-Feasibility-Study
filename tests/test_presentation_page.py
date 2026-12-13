"""The final presentation as a page of the site (13 Dec 2026, the course's final submission): presentation.html and
the recordings, posters and captions it plays from ffm/ui/media/.

The page is published with the rest of the site, so what it names has to be there: every file it loads, every part of
the page it jumps to, and a captions file for every recording (one of them has no sound)."""

import re
import tempfile
import unittest
from pathlib import Path

from ffm import pages
from ffm.ui import server

UI = Path(server.STATIC_DIR)
PAGE = UI / "presentation.html"


class PresentationPage(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.html = PAGE.read_text(encoding="utf-8")

    def test_it_is_a_page_of_the_site(self):
        self.assertIn("presentation.html", server.SITE_PAGES)
        self.assertIn('href="presentation.html"', (UI / "home.html").read_text(encoding="utf-8"))

    def test_every_file_it_loads_is_there_and_is_served(self):
        refs = set(re.findall(r'(?:src|poster|srcset|href)="([^"#?:]+\.(?:mp4|vtt|jpg|png|css|js|svg|html))', self.html))
        refs |= {r.split()[0] for r in re.findall(r'srcset="([^"]+)"', self.html)}
        self.assertTrue(any(r.endswith(".mp4") for r in refs), "the page plays no recording")
        for ref in sorted(refs):
            name = "index.html" if ref == "app.html" else ref      # the tool is index.html, served as app.html
            self.assertTrue((UI / name).is_file(), f"{ref} is named by the page and is not in ffm/ui")
            self.assertTrue(server.STATIC_PATH.match(name), f"{ref} is not served")

    def test_every_recording_has_a_poster_and_captions(self):
        videos = re.findall(r"<video\b.*?</video>", self.html, re.S)
        self.assertTrue(videos)
        for v in videos:
            self.assertRegex(v, r'poster="media/[\w-]+\.jpg"')
            track = re.search(r'<track kind="captions"[^>]*src="(media/[\w-]+\.vtt)"', v)
            self.assertTrue(track, "a recording has no captions")
            text = (UI / track.group(1)).read_text(encoding="utf-8")
            self.assertTrue(text.startswith("WEBVTT"))
            starts = re.findall(r"^(\d\d:\d\d:\d\d\.\d{3}) --> (\d\d:\d\d:\d\d\.\d{3})", text, re.M)
            self.assertGreater(len(starts), 3)
            flat = [t for pair in starts for t in pair]
            self.assertEqual(flat, sorted(flat), f"{track.group(1)}: the cues are out of order or overlap")

    def test_every_jump_lands_on_the_page(self):
        ids = set(re.findall(r'\bid="([^"]+)"', self.html))
        for target in re.findall(r'href="#([^"]+)"', self.html):
            self.assertIn(target, ids, f"#{target} goes nowhere")
        for label in re.findall(r'aria-labelledby="([^"]+)"', self.html):
            self.assertIn(label, ids)

    def test_the_rule_count_it_states_is_the_rule_list(self):
        m = re.search(r'<div class="v">(\d+)</div><div class="l">rules, each dated', self.html)
        self.assertTrue(m, "the page no longer states the rule count")
        self.assertEqual(int(m.group(1)), len(server.list_rules(None)))
        self.assertIn(f"{m.group(1)} rules in six layers", self.html)

    def test_the_media_folder_serves_only_media(self):
        for ok in ("media/case-bc-housing.mp4", "media/case-bc-housing.vtt", "media/case-bc-housing.jpg"):
            self.assertTrue(server.STATIC_PATH.match(ok), ok)
        for bad in ("media/../server.py", "media/x.html", "media/x.js", "case.mp4", "core/x.mp4", "media/a/b.mp4"):
            self.assertFalse(server.STATIC_PATH.match(bad), bad)

    def test_the_static_build_carries_the_page_and_its_media(self):
        with tempfile.TemporaryDirectory() as tmp:
            out = Path(tmp) / "_site"
            pages.build(out)
            self.assertTrue((out / "presentation.html").is_file())
            for ref in re.findall(r'(?:src|poster)="(media/[^"]+)"', self.html):
                self.assertTrue((out / ref).is_file(), f"{ref} was not published")


if __name__ == "__main__":
    unittest.main()
