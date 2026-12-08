"""The small fixes from the five walk-throughs of 5 Dec 2026 (docs/user-tests-2026-12-05/README.md) that the engine
and the page's text carry: the homes a schedule allows on a lot, the floor area it allows by tenure, the planner's
notes, and the words the page shows."""

import json
import unittest
from datetime import date
from pathlib import Path

from ffm import cohousing, suggest
from ffm.rules_loader import load_rules

ROOT = Path(__file__).resolve().parent.parent
UI = ROOT / "ffm" / "ui"
ON = date(2026, 12, 5)
RULES = load_rules()
OWNER = {"tenure": "other", "proponent_type": "private", "public_funding": False}


def _r1_lot(**kw) -> dict:
    """A plain 25 × 40 m R1-1 lot read for an owner, with no parcel or context (the figures alone)."""
    s = json.loads((ROOT / "sites/998-e-19th-ave.json").read_text(encoding="utf-8"))
    s.pop("parcel", None)
    s.pop("osm", None)
    s.update(zoning_district="R1-1", reading_as=dict(OWNER), site_area_m2=1000.0, frontage_m=25.0, depth_m=40.0)
    s.update(kw)
    return s


class TheHomesASchedulesAllowsOnALot(unittest.TestCase):
    def test_the_cap_follows_the_tenure(self):
        owned = suggest.units_cap(RULES, ON, "R1-1", "other")
        rental = suggest.units_cap(RULES, ON, "R1-1", "secured_market_rental")
        self.assertEqual((owned["homes"], owned["clause"]), (6, "s.3.1.1.3"))
        self.assertIn("8 if every home is rental", owned["words"])
        self.assertEqual(rental["homes"], 8)
        self.assertIsNone(suggest.units_cap(RULES, ON, "RM-4", "other"))      # a schedule that sets no count
        self.assertIsNone(suggest.units_cap(RULES, ON, None, "other"))

    def test_the_outright_suggestion_holds_no_more_homes_than_the_schedule(self):
        out = suggest.suggest(_r1_lot(), [], ON, "outright")
        units = out["option"]["units"]
        self.assertEqual(sum(units.values()), 6)
        self.assertEqual(out["option"]["gfa_m2"], 1000.0)                    # the floor area stays: each home is larger
        note = out["fields"]["units.studio"]["note"]
        self.assertIn("at most 6 homes on a lot outright", note)
        self.assertNotIn("the first plans place", note)                      # said of the uncapped count, so not said

    def test_homes_the_person_typed_are_not_capped(self):
        out = suggest.suggest(_r1_lot(), [], ON, "outright", fixed={"units": {"studio": 3, "one_bed": 4, "two_bed": 2, "three_bed_plus": 0}})
        self.assertEqual(sum(out["option"]["units"].values()), 9)

    def test_every_cohousing_mix_over_the_cap_is_marked_and_kept(self):
        mixes = cohousing.mixes(_r1_lot(), ON, 1000.0, 0.0, RULES)
        self.assertTrue(mixes)
        for m in mixes:
            self.assertEqual(m["cap"]["homes"], 6)
            self.assertEqual(m["over_cap"], m["households"] > 6)
        small = cohousing.mixes(_r1_lot(), ON, 300.0, 0.0, RULES)
        self.assertTrue(any(not m["over_cap"] for m in small))
        # a district that sets no count marks nothing
        self.assertTrue(all(m["cap"] is None and not m["over_cap"] for m in cohousing.mixes(_r1_lot(zoning_district="RM-4"), ON, 1000.0, 0.0, RULES)))


class TheFloorAreaTheScheduleAllows(unittest.TestCase):
    def test_the_lot_reading_carries_the_floor_area_by_tenure(self):
        lim = suggest.lot_reading(_r1_lot(), ON, RULES)["fsr_limits"]
        self.assertEqual(set(lim), {"social_housing", "secured_market_rental", "other"})
        self.assertEqual((lim["other"]["max_fsr"], lim["other"]["max_m2"]), (1.0, 1000.0))

    def test_rm4_allows_an_owner_less_than_social_housing(self):
        lim = suggest.lot_reading(_r1_lot(zoning_district="RM-4"), ON, RULES)["fsr_limits"]
        self.assertLess(lim["other"]["max_m2"], lim["social_housing"]["max_m2"])


class ThePlannersNotes(unittest.TestCase):
    def test_what_they_rest_on_says_the_transit_minimums_are_not_read(self):
        src = (ROOT / "ffm" / "area.py").read_text(encoding="utf-8")
        self.assertIn("transit-oriented area minimums", src)


class TheWordsOnThePage(unittest.TestCase):
    def test_the_planners_note_says_scenarios_are_kept(self):
        # home.html carried the note on its planner door until 7 Dec 2026, when the doors became a list of situations
        for f in ("roles.js", "who-block.html"):
            text = (UI / f).read_text(encoding="utf-8")
            self.assertNotIn("isn't built yet. Saving", text, f)
            self.assertNotIn("scenarios can't be saved", text, f)
            # the link was built the same day (wish list piece 4, tests/test_planner_toa.py): the note says it works
            self.assertIn("Scenarios you keep stay in this browser", text, f)

    def test_what_is_not_covered_is_said_on_the_situation_pages(self):
        # the home page's six doors, three with a "What it doesn't cover yet" fold, became a list of the six situations
        # on 7 Dec 2026 (the critique); each situation page says what it leaves out in its own words
        html = (UI / "home.html").read_text(encoding="utf-8")
        self.assertNotIn("<summary>Not covered yet</summary>", html)
        self.assertNotIn('class="doors', html)
        self.assertEqual(html.count('<a href="who-'), 6)
        for page in ("who-house.html", "who-households.html", "who-block.html"):
            self.assertIn('class="sit-not"', (UI / page).read_text(encoding="utf-8"), page)

    def test_the_role_button_takes_its_article_from_the_role(self):
        js = (UI / "roles.js").read_text(encoding="utf-8")
        css = (UI / "app.css").read_text(encoding="utf-8")
        self.assertIn('class="role-pre">I am ${h(String(r.who).split(" ")[0])}', js)
        self.assertNotIn('content: "I am a "', css)

    def test_an_address_link_goes_to_the_planners_map(self):
        main = (UI / "main.js").read_text(encoding="utf-8")
        planner = (UI / "planner.js").read_text(encoding="utf-8")
        self.assertIn('if (state.role === "planner") plannerGoTo(addr);', main)
        self.assertIn("export function plannerGoTo", planner)

    def test_resize_observer_noise_is_not_an_error(self):
        main = (UI / "main.js").read_text(encoding="utf-8")
        self.assertIn("ResizeObserver loop", main)


if __name__ == "__main__":
    unittest.main()
