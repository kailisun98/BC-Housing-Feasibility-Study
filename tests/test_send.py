"""Send and Open (1 Dec 2026): a memo sent as a link is read on the local server without keeping anything, the
server says whether the published site is gated, the static build says so in its config, and the page carries the
pieces the send flow needs."""

import json
import re
import unittest
from pathlib import Path

from ffm.ui import server

ROOT = Path(__file__).resolve().parent.parent
UI = ROOT / "ffm" / "ui"


def _tree(folder: Path) -> set[str]:
    return {str(p.relative_to(folder)) for p in folder.rglob("*")} if folder.exists() else set()


class ReadKeepsNothing(unittest.TestCase):
    def test_read_returns_the_run_and_writes_no_folder(self):
        site = json.loads((ROOT / "sites" / "998-e-19th-ave.json").read_text(encoding="utf-8"))
        option = json.loads((ROOT / "options" / "998-e-19th-ave-as-approved.json").read_text(encoding="utf-8"))
        before = _tree(server.OUTPUTS_DIR / site["id"])
        payload = server.do_read({"site": site, "option": option, "as_of": "2026-10-23"})
        self.assertEqual(_tree(server.OUTPUTS_DIR / site["id"]), before, "opening a link must not add a run folder")
        self.assertTrue(payload["in_browser"])
        self.assertIsNone(payload["folder_abs"])
        self.assertEqual(payload["files"], {})
        self.assertEqual(payload["issues"], [])
        self.assertIn("ledger", payload)
        self.assertEqual(payload["as_of"], "2026-10-23")
        # the same inputs and date give the same fingerprint as a run made from them: what a link checks on arrival
        from datetime import date
        from ffm import engine
        fresh = engine.evaluate(site, option, date(2026, 10, 23))
        self.assertEqual(payload["stamp"], fresh["run"]["stamp"]["stamp"])


class GateIsSaid(unittest.TestCase):
    def test_capabilities_say_whether_the_published_site_is_gated(self):
        caps = server.capabilities()
        self.assertEqual(caps["published_gated"], (server.ROOT / "site-gate.json").exists())

    def test_static_config_carries_gated(self):
        src = (ROOT / "ffm" / "pages.py").read_text(encoding="utf-8")
        self.assertIn('"gated": bool(gate)', src)


class PageCarriesSend(unittest.TestCase):
    def test_send_module_and_its_hooks(self):
        send = (UI / "send.js").read_text(encoding="utf-8")
        for name in ("makeLink", "fileOf", "openSent", "followSentLink", "syncArrival", "replyRevision", "payloadOfToken"):
            self.assertRegex(send, rf"export (async )?(function|const) {name}\b")
        self.assertIn('SCHEMA = "first-read.send/1"', send)
        html = (UI / "index.html").read_text(encoding="utf-8")
        self.assertIn('id="arrival"', html)
        self.assertIn('.firstread', html)
        issue = (UI / "issue.js").read_text(encoding="utf-8")
        self.assertNotIn("copyText(location.href)", issue, "the link copied must be the memo's own, not this machine's address")
        self.assertIn("Make the link and the file", issue)
        api = (UI / "core" / "api.js").read_text(encoding="utf-8")
        self.assertIn('p === "/api/read"', api)

    def test_reply_letters(self):
        # the rule replyRevision follows, restated: R1 -> R1a, R1a -> R1b
        rule = re.search(r"export function replyRevision[\s\S]+?\n}", (UI / "send.js").read_text(encoding="utf-8")).group(0)
        self.assertIn("charCodeAt(0) + 1", rule)
        self.assertIn("`${base}a`", rule)


if __name__ == "__main__":
    unittest.main()
