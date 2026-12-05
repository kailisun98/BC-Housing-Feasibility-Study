"""BCHFT runs beside First Read's general tool without meeting it (1 Dec 2026). The published site carries BCHFT in a
folder of First Read's site, one origin for both, so the two must not share browser storage, a local port or a
passcode they answer differently; and BCHFT must find everything it runs on inside its own folder."""

import json
import re
import tempfile
import unittest
from pathlib import Path

from ffm import pages
from ffm.ui import server as ui

ROOT = Path(__file__).resolve().parent.parent
UI = ROOT / "ffm" / "ui"
SHARED_KEYS = {"ffm.theme", "ffm.claude.key"}     # the day or night page and a person's own key serve both tools


class Apart(unittest.TestCase):
    def test_everything_it_runs_on_is_in_its_own_folder(self):
        self.assertEqual(ui.ROOT, ROOT)
        for name in ("rules", "sites", "options", "outputs"):
            self.assertTrue((ROOT / name).is_dir(), name)
        self.assertEqual(ROOT.name, "bchft")

    def test_browser_storage_keys_are_its_own(self):
        found = set()
        for p in list(UI.rglob("*.js")) + list(UI.glob("*.html")):
            found |= set(re.findall(r'"((?:ffm|bchft)\.[a-z][\w.\-]*)"', p.read_text(encoding="utf-8")))
        self.assertTrue(any(k.startswith("bchft.") for k in found))
        self.assertEqual({k for k in found if k.startswith("ffm.")} - SHARED_KEYS, set())

    def test_its_own_local_port(self):
        self.assertIn("default=8766", (ROOT / "ffm" / "cli.py").read_text(encoding="utf-8"))

    def test_the_site_one_level_up_closes_it_too(self):
        with tempfile.TemporaryDirectory() as d:
            up = Path(d)
            (up / "bchft").mkdir()
            (up / pages.GATE_FILE).write_text(json.dumps({"salt": "s", "sha256": pages.gate_hash("open", "s")}), encoding="utf-8")
            was = ui.ROOT
            ui.ROOT = up / "bchft"
            try:
                gate = pages.read_gate()
            finally:
                ui.ROOT = was
        self.assertEqual(gate, {"salt": "s", "sha256": pages.gate_hash("open", "s")})
        html = pages._gated("<html><head><title>x</title></head><body></body></html>", gate)
        self.assertIn('id="fr-gate-script"', html)
        self.assertIn(pages.GATE_KEY, html)
        self.assertEqual(pages._gated("<html><head></head></html>", None), "<html><head></head></html>")

    def test_the_published_pages_link_back_and_the_local_ones_do_not(self):
        home = (UI / "home.html").read_text(encoding="utf-8")
        self.assertNotIn('href="../"', home)
        self.assertIn('href="../"', pages._with_parent(home, pages.PARENT_URL))
        self.assertEqual(pages._with_parent(home, None), home)

    def test_the_tool_switches_to_the_general_tool(self):
        # 5 Dec 2026: the non-profit door in First Read lands in this tool, so its bar has the way back: First Read's
        # local server on this machine, the general tool beside it once published
        tool = (UI / "index.html").read_text(encoding="utf-8")
        self.assertIn(f'href="{pages.GENERAL_LOCAL}"', tool)
        self.assertIn("Switch to the general tool", tool)
        built = pages._with_general(tool, pages.PARENT_URL)
        self.assertIn('id="general-link" href="../app.html"', built)
        self.assertNotIn(pages.GENERAL_LOCAL, built)
        self.assertEqual(pages._with_general(tool, None), tool)


if __name__ == "__main__":
    unittest.main()
