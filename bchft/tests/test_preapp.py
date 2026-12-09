"""The architect's pre-application package (8 Dec 2026, Kai: BCHFT's architect mode gets First Read's package as a
button of its own beside Download PDF). Download PDF stays the memo; the package's modules load only through paper.js;
they keep to BCHFT's own storage keys and bring over none of First Read's roles, tested districts or assemblies."""

import re
import unittest

from ffm import pages
from ffm.ui import server

UI = server.STATIC_DIR
PREAPP = ("preapp.js", "preapp-flow.js", "preapp-limits.js", "office.js")
STATIC_IMPORT = re.compile(r"^import\s[^;]*?from\s*[\"'](\.{1,2}/[^\"']+)[\"']", re.M)


def _read(name: str) -> str:
    return (UI / name).read_text(encoding="utf-8")


class PreappButton(unittest.TestCase):
    def test_the_button_sits_beside_download_pdf(self):
        html = _read("index.html")
        pdf, pre, board = html.index('id="pdf-btn"'), html.index('id="preapp-btn"'), html.index('id="pdf-board-btn"')
        self.assertLess(pdf, pre)
        self.assertLess(pre, board, "the package comes straight after Download PDF")
        self.assertIn(">Pre-application package</button>", html)
        self.assertIn(">Download PDF</button>", html, "Download PDF keeps its name: it is still the memo")

    def test_only_the_architect_sees_it(self):
        css = _read("app.css")
        own = css[css.index("BCHFT's own"):]
        self.assertIn("#preapp-btn { display: none; }", own)
        self.assertIn('[data-mode="architect"] #preapp-btn { display: inline-flex; }', own)
        self.assertIn(".pf-dialog {", own, "the generation flow's dialog is styled in BCHFT's own block")

    def test_it_is_wired_to_the_package_and_download_pdf_to_the_memo(self):
        main = _read("main.js")
        self.assertRegex(main, r'\$\("#preapp-btn"\)\.addEventListener\("click", \(\) => loadPaper\(\)\.then\(p => p\.exportPreapp\(\)\)')
        self.assertRegex(main, r'\$\("#pdf-btn"\)\.addEventListener\("click", \(\) => loadPaper\(\)\.then\(p => p\.exportPdf\(\)\)')
        paper = _read("paper.js")
        self.assertIn("export async function exportPreapp()", paper)
        start = paper.index("export async function exportPdf")
        pdf = paper[start:paper.index("\n}\n", start)]
        self.assertNotIn("preapp", pdf.lower(), "Download PDF, the board PDF and the short PDF never make the package")
        self.assertIn('$("#preapp-btn").disabled = !on;', _read("runs.js"))


class PreappModules(unittest.TestCase):
    def setUp(self):
        self.modules = pages.module_graph(UI)
        self.src = {m: _read(m) for m in self.modules}

    def test_every_preapp_module_is_reached_from_main(self):
        for m in PREAPP:
            self.assertIn(m, self.modules)

    def test_they_load_only_through_paper(self):
        for m, s in self.src.items():
            for spec in STATIC_IMPORT.findall(s):
                target = spec[2:] if spec.startswith("./") else spec
                if target in PREAPP:
                    self.assertIn(m, set(PREAPP) | {"paper.js"}, f"{m} imports {target}: the package loads with paper.js only")
        self.assertIn('import("../paper.js")', _read("core/lazy.js"))

    def test_storage_keys_are_bchfts_own(self):
        for m in PREAPP:
            s = self.src[m]
            self.assertNotRegex(s, r"[\"'`]ffm\.", f"{m} uses a First Read storage key")
        office = self.src["office.js"]
        self.assertIn('"bchft.office"', office)
        self.assertIn('"bchft.preapp."', office)

    def test_no_roles_tested_districts_or_assemblies(self):
        for m in PREAPP:
            imports = " ".join(STATIC_IMPORT.findall(self.src[m]))
            for gone in ("roles.js", "enquiry.js", "assembly", "handoff.js", "guidelines.js"):
                self.assertNotIn(gone, imports, f"{m} imports {gone}")
        self.assertFalse((UI / "roles.js").exists())
        self.assertIn("const tested = false;", self.src["preapp.js"])
        self.assertIn("run.guidelines || limitsTable(run)", self.src["preapp.js"])

    def test_the_limits_twin_reads_the_checks_bchfts_engine_has(self):
        from ffm import checks
        twin = self.src["preapp-limits.js"]
        for check in re.findall(r"^\s*(district_\w+):", twin, re.M):
            self.assertIn(check, checks.CHECKS, f"preapp-limits.js reads {check}, which BCHFT's engine does not run")
        self.assertIn("district_outright_use", twin)


class PreappSheets(unittest.TestCase):
    """Printed, every page is its own 11 x 17 sheet (9 Dec 2026, Kai: "when i print as PDF. it should publish as 11x17
    sheets i can print out on paper", then "BCHFT too"); on the screen the pages still stand two to a spread."""

    def setUp(self):
        self.js = _read("preapp.js")

    def test_one_sheet_size_and_every_page_its_own_sheet(self):
        self.assertIn("@page { size: 17in 11in; margin: 0; }", self.js)
        self.assertNotIn("size: 34in", self.js)
        # a browser's print dialog gives every sheet the first one's size: a 17 x 11 cover beside 34 x 11 spreads
        # printed the spreads squeezed to half their width
        self.assertNotIn("@page cover", self.js)
        self.assertNotIn("page: cover", self.js)
        self.assertIn(".spread { display: flex; width: 34in; height: 11in; overflow: hidden; }", self.js)
        self.assertIn(".spread { display: block; width: 17in; height: auto; overflow: visible; }", self.js)
        self.assertIn(".pg { break-after: page; page-break-after: always; }", self.js)
        self.assertIn(".spread:last-child .pg.blank:last-child { display: none; }", self.js)

    def test_the_words_say_eleven_by_seventeen_sheets(self):
        paper = _read("paper.js")
        self.assertNotIn("34 × 11", paper)
        self.assertIn("Every page is an 11 × 17 sheet", paper)
        self.assertIn("every page an 11 × 17 sheet", _read("preapp-flow.js"))


if __name__ == "__main__":
    unittest.main()
