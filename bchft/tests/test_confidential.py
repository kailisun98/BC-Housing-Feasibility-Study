"""Confidential-address mode (5 Dec 2026), for transition housing where the address is not shared: with
`site.confidential` true, no output names the address, the site's own id (which a manager may set to the address) or
the drawing's site label. The district and the lot's size stand in. Checked against every engine output the memo,
its PDF and the board PDF are built from: memo.md, memo.html and massing.svg."""

import unittest
from datetime import date

from ffm import massing, memo
from ffm.engine import evaluate

AS_OF = date(2026, 11, 2)
SECRET = "123 Secret St"
SECRET_ID = "123-secret-st"


def _site(confidential: bool) -> dict:
    return {"id": SECRET_ID, "address": f"{SECRET}, Vancouver, BC", "zoning_district": "RM-4",
            "site_area_m2": 464.5, "frontage_m": 15.2, "depth_m": 30.6, "existing_trees_on_site": [],
            "confidential": confidential, "notes": f"Corner lot at {SECRET}."}


def _option() -> dict:
    return {"id": "opt", "name": "As proposed", "tenure": "social_housing", "storeys": 4, "height_m": 13.5,
            "gfa_m2": 1200, "units": {"studio": 10, "one_bed": 10, "two_bed": 2, "three_bed_plus": 0},
            "target_programs": [], "housing_type": "transitional"}


class ConfidentialSite(unittest.TestCase):
    def test_address_is_withheld(self):
        site, option = _site(True), _option()
        L = evaluate(site, option, AS_OF)
        m = massing.build(site, option, L)
        md = memo.markdown(L, m, None)
        html = memo.html_page(md, massing.svg(m))
        for text, name in [(md, "memo.md"), (html, "memo.html"), (massing.svg(m), "massing.svg")]:
            self.assertNotIn(SECRET, text, f"{name} names the address")
            self.assertNotIn(SECRET_ID, text, f"{name} names the site id")
            self.assertNotIn("Corner lot at", text, f"{name} carries the site's notes")
        self.assertIn("RM-4", md)             # the district still shows
        self.assertIn("464", md)              # and the lot's size
        self.assertIn("confidential", md.lower())

    def test_address_shows_when_not_confidential(self):
        """The same site, without the switch: the address prints as before (so the first test is not vacuous)."""
        site, option = _site(False), _option()
        L = evaluate(site, option, AS_OF)
        m = massing.build(site, option, L)
        md = memo.markdown(L, m, None)
        self.assertIn(SECRET, md)
        self.assertIn(SECRET_ID, massing.svg(m))

    def test_massing_record_keeps_its_own_id(self):
        """massing.json itself (not shown to a board) keeps the real site id; only the drawing redacts it."""
        site, option = _site(True), _option()
        L = evaluate(site, option, AS_OF)
        m = massing.build(site, option, L)
        self.assertEqual(m["site_id"], SECRET_ID)
        self.assertTrue(m["confidential"])


if __name__ == "__main__":
    unittest.main()
