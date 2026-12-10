"""375 Glen Drive's plans with no spare floor (10 Dec 2026, Kai, for the presentation: "get rid of the white space in the
plans so we can export a package ... By white space i mean white space in the floor plans. add units/etc").

The option carries the architect's placement (`layout.zones`): the solver's own plan, with each gap at the end of a run
of homes either holding a studio (where it is at least a studio's 4.0 m) or shared by the homes beside it. The run
reproduces it, and the pre-application package draws every floor full."""

import json
import unittest
from pathlib import Path

from ffm import layout

ROOT = Path(__file__).resolve().parents[1]
RUN = ROOT / "outputs" / "375-glen-drive" / "as-proposed"


class GlenDrivePlansFull(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.option = json.loads((ROOT / "options" / "375-glen-drive-as-proposed.json").read_text(encoding="utf-8"))
        cls.L = json.loads((RUN / "layout.json").read_text(encoding="utf-8"))

    def test_the_presentation_version_is_named_so_it_can_be_found(self):
        # Kai, 10 Dec 2026: "just save the name so i can identify and download it"; the run list shows it as
        # "R2 · As referred to public hearing · presentation plans", and the package downloads as
        # 375-glen-drive_as-proposed_R2_pre-application.pdf
        self.assertIn("· presentation plans (", self.option["name"])
        ledger = json.loads((RUN / "ledger.json").read_text(encoding="utf-8"))
        self.assertEqual(ledger["inputs"]["option"]["name"], self.option["name"])

    def test_the_option_carries_a_placement_on_every_floor(self):
        zones = self.option["layout"]["zones"]
        self.assertEqual(sorted(zones, key=int), [str(i) for i in range(self.option["storeys"])])
        self.assertFalse(any(z["block"] == "spare" for zs in zones.values() for z in zs))

    def test_no_floor_of_the_run_has_spare(self):
        self.assertTrue(self.L["edited"])
        for fl in self.L["floors"]:
            self.assertEqual(fl["spare_m2"], 0.0, fl["name"])
            self.assertFalse([z for z in fl["zones"] if z["block"] == "spare"], fl["name"])

    def test_the_placement_holds_and_places_more_homes(self):
        self.assertEqual(self.L["geometry"], [])
        self.assertEqual(self.L["units_placed"], 142)          # 134 the solver placed, and 8 studios in its gaps
        self.assertEqual(self.L["shortfall"], [{"block": "studio", "label": "Studio", "units": 21, "area_m2": 823.2}])

    def test_the_run_reproduces_the_placement(self):
        ledger = json.loads((RUN / "ledger.json").read_text(encoding="utf-8"))
        mass = json.loads((RUN / "massing.json").read_text(encoding="utf-8"))
        again = layout.solve(ledger["inputs"]["site"], self.option, ledger, mass)
        self.assertEqual(json.dumps(again["floors"], sort_keys=True), json.dumps(self.L["floors"], sort_keys=True))

    def test_every_home_is_at_least_its_type_wide(self):
        for fl in self.L["floors"]:
            for z in fl["zones"]:
                if z.get("unit"):
                    self.assertGreaterEqual(z["w"] + 0.05, layout.UNIT_MIN_WIDTH_M[z["unit"]], (fl["name"], z))


if __name__ == "__main__":
    unittest.main()
