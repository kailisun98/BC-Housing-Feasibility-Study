"""BCHFT, the BC Housing funding check, is a tool of its own in bchft/ (1 Dec 2026): the funding memo as it was before
First Read had roles, with its own engine, rules and tests. First Read only links to it. These tests hold the link and
the separation; BCHFT's own tests run from inside its folder (`cd bchft; python -m unittest`)."""

import re
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
UI = ROOT / "ffm" / "ui"
BCHFT = ROOT / "bchft"


class TheSpecialistTool(unittest.TestCase):
    def test_it_is_whole_in_its_own_folder(self):
        for name in ("ffm/engine.py", "ffm/pages.py", "ffm/ui/index.html", "ffm/ui/main.js", "rules/e_funding_programs.json",
                     "sites/998-e-19th-ave.json", "options/998-e-19th-ave-as-approved.json", "tests/__init__.py"):
            self.assertTrue((BCHFT / name).is_file(), name)
        # no __init__.py at its top: this suite's discovery never walks into it, and its `ffm` is never this one
        self.assertFalse((BCHFT / "__init__.py").exists())

    def test_neither_tool_imports_the_other(self):
        for p in (ROOT / "ffm").rglob("*.py"):
            self.assertNotRegex(p.read_text(encoding="utf-8"), r"(?m)^\s*(from|import)\s+bchft\b", p.name)
        for p in (BCHFT / "ffm").rglob("*.py"):
            self.assertNotRegex(p.read_text(encoding="utf-8"), r"\.\./(ffm|rules|sites|options)\b", p.name)

    def test_it_has_none_of_the_generalist_pieces(self):
        for name in ("roles.js", "planner.js", "handoff.js", "send.js"):
            self.assertFalse((BCHFT / "ffm" / "ui" / name).exists(), name)
        for name in ("assembly.py", "package.py", "cohousing.py", "fire.py"):
            self.assertFalse((BCHFT / "ffm" / name).exists(), name)

    def test_the_case_pages_link_to_it(self):
        for page in ("case.html", "who-church-lot.html"):
            self.assertIn('href="bchft/"', (UI / page).read_text(encoding="utf-8"), page)

    def test_the_non_profit_role_points_at_it(self):
        roles = (UI / "roles.js").read_text(encoding="utf-8")
        block = roles[roles.index("nonprofit: {"):roles.index("developer: {")]
        self.assertIn('specialist: { href: "bchft/", app: "bchft/app.html"', block)
        # Kai, 1 Dec 2026: "it should redirect them [to] the BCHFT". Choosing the role leaves; a link naming it leaves
        # before the page is laid out; a role kept from before is asked again and never followed out of the page
        self.assertIn("if (leaveForSpecialist(id, false)) return;", roles[roles.index("export function setRole"):])
        self.assertIn("ROLES[q].specialist) leaveForSpecialist(q, true)", roles)
        self.assertIn("if (kept && ROLES[kept] && !ROLES[kept].specialist) return kept;", roles)
        self.assertIn("localStorage.removeItem(ROLE_KEY)", roles[roles.index("function leaveForSpecialist"):roles.index("export const currentRole")])
        # no other role is a tool of its own
        self.assertEqual(roles.count("specialist: {"), 1)

    def test_a_link_to_a_run_lands_on_the_same_run_there(self):
        # the runs the site's pages link to as a non-profit exist in BCHFT under the same names
        page = (UI / "who-church-lot.html").read_text(encoding="utf-8")
        runs = set(re.findall(r"role=nonprofit&amp;run=([\w-]+/[\w-]+)", page)) | set(re.findall(r"compare=([\w-]+/[\w-]+)", page))
        self.assertTrue(runs)
        for run in runs:
            self.assertTrue((BCHFT / "outputs" / run / "ledger.json").is_file(), run)
        self.assertIn('const CARRIED = ["run", "compare", "tour", "demo", "tab", "site", "option"];', (UI / "roles.js").read_text(encoding="utf-8"))

    def test_the_local_server_says_where_it_runs(self):
        from ffm.ui import server
        self.assertIn(f"127.0.0.1:{server.BCHFT_PORT}", server.BCHFT_LOCAL)
        self.assertIn(f"default={server.BCHFT_PORT}", (BCHFT / "ffm" / "cli.py").read_text(encoding="utf-8"))
        # the link the pages carry, followed on a machine: a note, not a 404
        import threading
        import urllib.request
        from http.server import ThreadingHTTPServer
        httpd = ThreadingHTTPServer(("127.0.0.1", 0), server.Handler)
        threading.Thread(target=httpd.serve_forever, daemon=True).start()
        try:
            with urllib.request.urlopen(f"http://127.0.0.1:{httpd.server_address[1]}/bchft/", timeout=10) as r:
                self.assertEqual(r.status, 200)
                self.assertIn("python -m ffm ui", r.read().decode("utf-8"))
            # where the non-profit role lands on a machine: the note's link keeps the page and the run
            with urllib.request.urlopen(f"http://127.0.0.1:{httpd.server_address[1]}/bchft/app.html?mode=manager&run=998-e-19th-ave/as-approved", timeout=10) as r:
                self.assertIn(f'href="http://127.0.0.1:{server.BCHFT_PORT}/app.html?mode=manager&run=998-e-19th-ave/as-approved"', r.read().decode("utf-8"))
        finally:
            httpd.shutdown()
            httpd.server_close()

    def test_the_workflow_tests_and_publishes_it_after_the_site(self):
        yml = (ROOT / ".github" / "workflows" / "pages.yml").read_text(encoding="utf-8")
        site, sub = yml.index("python -m ffm pages --out _site\n"), yml.index("python -m ffm pages --out ../_site/bchft")
        self.assertLess(site, sub)                      # the site's build empties _site first
        self.assertEqual(len(re.findall(r"working-directory: bchft", yml)), 2)


if __name__ == "__main__":
    unittest.main()
