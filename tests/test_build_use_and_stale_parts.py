"""Three fixes from Kai's test of two lots on E Pender St (8 Dec 2026): "it is listed as an apartment building for this
build which is inaccurate. Multiple Dwelling. Also add hierarchy by distinguishing 'This Build'. Bug is I can not export
a pdf" (the page said "The requested module './figures/common.js' does not provide an export named 'paperFit'").

- An R1-1 form (ffm/r11.py) is a multiplex, read under R1-1's Multiple Dwelling, and the summary's table shows the use
  the schedule reads the build under, named as its limit column names it.
- The This build column is set apart from the zoning's.
- A page left open across a deploy fetched the new paper.js against the old common.js it held: the web build now fetches
  its lazy parts when it opens (core/lazy.js `prefetchLazy`), and a part that no longer matches says so in words."""
from __future__ import annotations

import re
import unittest
from datetime import date
from pathlib import Path

from ffm import massing, package, suggest
from ffm.checks import uses_for
from ffm.engine import evaluate

ROOT = Path(__file__).resolve().parent.parent
UI = ROOT / "ffm" / "ui"
ON = date(2026, 12, 8)


def r11_case(zoning: str, tested: str | None = None):
    site = {"id": "r11-lot", "address": "1 Test St", "zoning_district": zoning, "municipality": "Vancouver", "frontage_m": 15.24,
            "depth_m": 37.2, "site_area_m2": 566.9, "context": {"lane_behind": True}, **({"tested_district": tested} if tested else {})}
    opt = suggest.read_design(site, ON, {"tenure": "owned", "r11": {"scheme": "courtyard"}})["design"]["option"]
    ledger = evaluate(site, opt, ON)
    return opt, ledger, package.guidelines(ledger, massing.build(site, opt, ledger))


class AnR11FormIsAMultipleDwelling(unittest.TestCase):
    def test_the_form_is_read_as_a_multiplex(self):
        what, uses = uses_for({"r11": {"scheme": "courtyard"}, "units": {"two_bed": 4, "three_bed_plus": 2}})
        self.assertEqual(what, "a multiplex of 6 homes")
        self.assertEqual(uses[0], "Multiple Dwelling")
        self.assertNotIn("Apartment", uses)
        # an apartment building is still one
        self.assertEqual(uses_for({"units": {"two_bed": 40}})[0], "an apartment building")

    def test_the_table_shows_the_use_it_is_read_under(self):
        for zoning, tested in (("R1-1", None), ("RT-3", "R1-1")):
            opt, ledger, g = r11_case(zoning, tested)
            row = next(r for r in g["rows"] if r["figure"] == "Use")
            self.assertEqual(row["proposed"], "Multiple Dwelling", zoning)
            self.assertIn("Multiple Dwelling", row["limit"])
            self.assertEqual(row["building"], f"a multiplex of {sum(opt['units'].values())} homes")
            use = next(r for r in ledger["results"] if r.get("check") == "district_outright_use" and r["status"] != "not_applicable")
            self.assertNotIn("apartment", use["finding"])
            self.assertIn("here is not allowed outright", use["finding"])

    def test_the_build_column_is_set_apart(self):
        js = (UI / "memo" / "architect-read.js").read_text(encoding="utf-8")
        self.assertIn('class="num ar-this">This build<span class="ar-d">', js)
        self.assertEqual(js.count('class="num ar-this"'), 3)          # the header, every row, the most the limits allow
        css = (UI / "app.css").read_text(encoding="utf-8")
        self.assertRegex(css, r"\.ar-table \.ar-this \{[^}]*border-left")


class APartFromAnotherDeploy(unittest.TestCase):
    def test_the_web_build_holds_its_parts_from_the_deploy_it_opened_with(self):
        lazy = (UI / "core" / "lazy.js").read_text(encoding="utf-8")
        main = (UI / "main.js").read_text(encoding="utf-8")
        self.assertIn("export function prefetchLazy", lazy)
        self.assertRegex(main, r"if \(STATIC\) prefetchLazy\(\);")
        # every lazy part goes through the words, never the browser's
        self.assertEqual(len(re.findall(r'import\("\.\./[^"]+"\)\.then\(m => \(loaded\.\w+ = m\), err => \{ throw stale\(err\); \}\)', lazy)), 3)
        self.assertIn("does not provide an export named", lazy)


if __name__ == "__main__":
    unittest.main()
