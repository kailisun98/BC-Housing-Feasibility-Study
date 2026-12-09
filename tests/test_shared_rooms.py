"""The shared spaces have a place (8 Dec 2026, the cohousing walk-through's first fix: docs/user-tests-2026-12-08).

Before, an R1-1 form's ground-floor "common room" and a cohousing group's list of shared spaces were two things: the
form's cell was drawn and counted as a dwelling ("1 x common room" in the dwelling units), while the list was handed to
every building of the form, never fitted (the homes fill FSR 1.00), and listed as short once a building. Now the
form's shared rooms are where the list goes: the group chooses how many rooms (or, with rowhouses, common houses), each
choice with the homes it leaves; the list fills them in its own order; the plans draw what each room holds; what has no
room is said once.

The lot is invented (a corner lot about the size of an assembly Kai tried, which stays out of the repository)."""
from __future__ import annotations

import copy
import unittest
from datetime import date
from pathlib import Path

from ffm import cohousing, layout, limits, massing, memo, r11, suggest
from ffm.engine import evaluate

ROOT = Path(__file__).resolve().parents[1]
ON = date(2026, 12, 8)
W, D, AREA = 37.0, 15.3, 566.1
CORNER = {"id": "shared-test", "address": "200 Test St", "zoning_district": "R1-1", "municipality": "Vancouver",
          "frontage_m": W, "depth_m": D, "site_area_m2": AREA, "context": {"lane_behind": True},
          "parcel": {"street": {"name": "Test St", "cross_street": {"name": "Side Ave"}}}}
LIST = [{"label": s["label"], "area_m2": s["area_m2"]} for s in cohousing.shared_spaces(6)]     # 40 + 16 + 20 + 10 m²


def read(**opts):
    return r11.read(W, D, AREA, {"back_as_side": True, "tenure": "other", **opts})


def group_option(ask, spaces=LIST):
    o = suggest.read_design(CORNER, ON, {"tenure": "other", "r11": ask})["design"]["option"]
    return dict(o, cohousing=True, layout={"extra_programs": copy.deepcopy(spaces)})


def plans(o):
    led = evaluate(CORNER, o, ON)
    m = massing.build(CORNER, o, led)
    return layout.solve(CORNER, o, led, m), led, m


class TheFormsSharedRooms(unittest.TestCase):
    def test_a_shared_room_is_no_dwelling(self):
        R = read(scheme="single", ground="collective")
        O = R["option"]
        rows = {r["figure"]: r["value"] for r in R["stats"]["rows"]}
        self.assertNotIn("common room", rows["Dwelling units"].lower(), "the dwelling count lists dwellings only")
        self.assertTrue(rows["Not dwellings"].startswith("Common room"))
        self.assertEqual(O["units"], sum(1 for b in O["blocks"] for u in b["unit_list"] if not u.get("kind")))
        self.assertIn("a common room at ground", O["name"])
        self.assertTrue(any(n.startswith("Shared, not homes") for n in O["notes"]))
        (c,) = [u for u in O["blocks"][0]["unit_list"] if u.get("kind")]
        self.assertGreater(c["area_est_m2"], 0)

    def test_more_rooms_each_with_the_homes_they_leave(self):
        R = read(scheme="side_by_side", ground="collective", common=2)
        O = R["option"]
        cells = [u for u in O["blocks"][0]["unit_list"] if u.get("kind") == "common"]
        self.assertEqual([u["key"] for u in cells], ["C1", "C2"])
        self.assertEqual(O["common"], 2)
        self.assertFalse(any(u.get("kind") for u in O["blocks"][1]["unit_list"]), "the rooms are the first building's")
        ch = R["choices"]["common"]
        self.assertEqual([c["key"] for c in ch], [1, 2, 3])
        for c in ch:
            if c["offered"]:
                self.assertEqual(c["most"], read(scheme="side_by_side", ground="collective", common=c["key"])["option"]["units"], "the chip says the tool's own pick")
        self.assertEqual(read(scheme="side_by_side")["choices"]["common"], [], "offered only with the collective space")

    def test_the_form_says_a_shared_cell_by_name_not_as_a_flat(self):
        A = read(scheme="single", ground="collective")["option"]["blocks"][0]
        self.assertNotIn("ground-floor flats", A["design"]["layout"])
        self.assertIn("common room", A["design"]["layout"])
        H = read(scheme="side_by_side", ground="collective", homes_as="rows")["option"]["blocks"][0]
        self.assertIn("2 townhouses and a common house of", H["design"]["layout"])


class ANarrowLot(unittest.TestCase):
    """A 10 × 37.3 m inside lot (invented, the size of a standard R1-1 lot). Two shared rooms take the whole ground floor of
    the one building, and the most homes left are four 62 m² flats: one-bedrooms, none of them a family unit. The tool's
    pick is then the most homes that meet the family-unit minimum, and the chip says that count."""

    def read(self, **opts):
        return r11.read(10.0, 37.3, 373.0, {"tenure": "other", "scheme": "single", "ground": "collective", **opts})

    def family_ok(self, O):
        return all(c["ok"] for c in O["checks"] if c["name"] == "family units")

    def test_the_pick_meets_the_family_minimum(self):
        R = self.read(common=2)
        O = R["option"]
        top = r11.achievable(R["form"], R["ev"], {"tenure": "other", "ground": "collective", "common": 2})[-1]["total"]
        self.assertLess(O["units"], top)
        self.assertTrue(self.family_ok(O))
        self.assertTrue(any(n.startswith("The tool's pick is " + str(O["units"]) + " homes, not " + str(top)) for n in O["notes"]))
        self.assertEqual(R["choices"]["common"][1]["most"], O["units"])
        # asked for by count, the count stands and the check says what it misses
        asked = self.read(common=2, units=top)["option"]
        self.assertEqual(asked["units"], top)
        self.assertFalse(self.family_ok(asked))

    def test_one_room_and_the_plain_form_are_as_before(self):
        self.assertTrue(self.family_ok(self.read(common=1)["option"]))
        plain = self.read(ground="residential")["option"]
        self.assertFalse(any(n.startswith("The tool's pick is") for n in plain["notes"]), "only the shared rooms change the pick")

    def test_with_rowhouses_a_shared_room_is_a_common_house(self):
        R = read(scheme="side_by_side", ground="collective", homes_as="rows")
        O = R["option"]
        A = O["blocks"][0]
        self.assertEqual(O["ground_use"], "collective", "the collective space is no longer set aside with rows")
        self.assertTrue(all("C" in f["units"] for f in A["floors"]), "the common house runs from the ground to the roof")
        (c,) = [u for u in A["unit_list"] if u.get("kind")]
        self.assertEqual((c["name"], c["levels"]), ("Common house", A["storeys"]))
        self.assertIn("a common house", O["name"])
        self.assertEqual(O["units"], 5)
        self.assertFalse(R["choices"]["common"][2]["offered"], "three common houses leave no home in a row of three")
        # a shop still needs a ground floor under homes
        G = read(scheme="single", ground="grocery", homes_as="rows")["option"]
        self.assertEqual(G["ground_use"], "residential")

    def test_the_tools_own_pick_is_unchanged_without_a_count(self):
        for scheme in ("single", "side_by_side", "courtyard"):
            a = read(scheme=scheme, ground="collective")["option"]
            b = read(scheme=scheme, ground="collective", common=1)["option"]
            self.assertEqual((a["units"], a["key"]), (b["units"], b["key"]), scheme)
            if a["key"]:      # the courtyard form does not fit this shallow lot
                self.assertNotRegex(a["key"], r"_c\d+$", "a count is in the key only past one room")

    def test_the_design_keeps_more_than_one_room(self):
        self.assertEqual(group_option({"scheme": "side_by_side", "ground": "collective", "common": 2})["r11"]["common"], 2)
        self.assertNotIn("common", group_option({"scheme": "side_by_side", "ground": "collective"})["r11"], "one room is the default, not written")

    def test_a_shared_cell_is_an_amenity_and_says_it_is_common(self):
        o = group_option({"scheme": "single", "ground": "collective"})
        cells = [c for row in o["massing"]["buildings"][0]["cells"] for c in row if c.get("kind")]
        self.assertTrue(cells)
        self.assertTrue(all(c["block"] == "amenity" and c["kind"] == "common" for c in cells))
        g = group_option({"scheme": "single", "ground": "grocery"})
        self.assertTrue(all(c["block"] == "non_residential" for row in g["massing"]["buildings"][0]["cells"] for c in row if c.get("kind")))


class TheListGoesInTheRooms(unittest.TestCase):
    def test_first_fit_in_the_lists_order(self):
        rms = [{"key": "C1", "name": "Common room", "level": 0, "area_m2": 47.2}, {"key": "C2", "name": "Common room", "level": 0, "area_m2": 47.2}]
        p = cohousing.place(LIST, rms)
        self.assertEqual([r["holds"] for r in p["rooms"]], [["Common room and kitchen"], ["Guest room", "Workshop and storage", "Shared laundry"]])
        self.assertEqual(p["left"], [])
        p = cohousing.place([{"label": "Hall", "area_m2": 60.0}] + LIST, rms)
        self.assertEqual([s["label"] for s in p["left"]], ["Hall"], "a space larger than every room has none, and is listed")

    def test_the_guide_says_each_spaces_room(self):
        g = cohousing.guide(CORNER, group_option({"scheme": "side_by_side", "ground": "collective", "common": 2}), ON)
        self.assertEqual(g["rooms"]["common"], 2)
        self.assertTrue(all(s["room"] == "Common room, ground floor" for s in g["shared"]))
        self.assertEqual(g["mixes"], [], "an R1-1 form lays out its own mix")
        g = cohousing.guide(CORNER, group_option({"scheme": "side_by_side"}), ON)
        self.assertEqual(g["rooms"]["rooms"], [])
        self.assertTrue(all(s.get("no_room") for s in g["shared"]))

    def test_another_building_places_its_list_as_before(self):
        site = {"id": "apt", "address": "1 Test St", "zoning_district": "RM-4", "municipality": "Vancouver", "frontage_m": 30, "depth_m": 37, "site_area_m2": 1110}
        g = cohousing.guide(site, {"units": {"two_bed": 8}, "gfa_m2": 1400, "layout": {"extra_programs": copy.deepcopy(LIST)}}, ON)
        self.assertIsNone(g["rooms"])
        self.assertTrue(all("room" not in s for s in g["shared"]))


class ThePlansDrawThem(unittest.TestCase):
    def test_drawn_counted_and_not_short(self):
        L, _, _ = plans(group_option({"scheme": "side_by_side", "ground": "collective"}))
        self.assertEqual(L.get("shortfall") or [], [])
        self.assertEqual(L.get("geometry") or [], [])
        drawn = {z["label"]: z["area_m2"] for z in L["floors"][0]["zones"] if z["block"] == "other"}
        self.assertEqual(set(drawn), {s["label"] for s in LIST})
        for s in LIST:
            self.assertAlmostEqual(drawn[s["label"]], s["area_m2"], delta=1.0)
        spare = [z for z in L["floors"][0]["zones"] if z.get("name") == layout.SPARE_SHARED]
        self.assertEqual(len(spare), 1, "what is left of the room is named as not yet given a use")
        self.assertEqual(spare[0]["block"], "amenity")
        self.assertNotIn("Shared spaces with no room", [i["title"] for i in memo.layout_open_items(L)])

    def test_listed_once_and_not_under_the_homes(self):
        L, _, _ = plans(group_option({"scheme": "side_by_side"}))
        labels = [s.get("label") for s in L.get("shortfall") or []]
        self.assertEqual(sorted(labels), sorted(s["label"] for s in LIST), "each space once, not once a building")
        items = memo.layout_open_items(L)
        self.assertNotIn("Homes that do not fit the plates", [i["title"] for i in items], "every home is placed")
        (it,) = [i for i in items if i["title"] == "Shared spaces with no room"]
        self.assertIn("86 m² in all", it["action"])

    def test_a_common_house_holds_what_fits_a_floor(self):
        L, _, _ = plans(group_option({"scheme": "side_by_side", "ground": "collective", "homes_as": "rows"}))
        self.assertEqual([s["label"] for s in L.get("shortfall") or []], ["Common room and kitchen"], "40 m² is more than one floor of the house")
        self.assertAlmostEqual(L["shortfall"][0]["larger_than_room_m2"], 31.4, delta=0.5)
        (it,) = [i for i in memo.layout_open_items(L) if i["title"] == "Shared spaces with no room"]
        self.assertIn("larger than a whole shared room (31 m²)", it["action"])
        on = {z["label"] for fl in L["floors"] for z in fl["zones"] if z["block"] == "other"}
        self.assertEqual(on, {"Guest room", "Workshop and storage", "Shared laundry"})

    def test_the_other_buildings_carry_no_copy(self):
        o = group_option({"scheme": "side_by_side", "ground": "collective"})
        led = evaluate(CORNER, o, ON)
        m = massing.build(CORNER, o, led)
        blds = next(x for x in m["masses"] if x["name"] == "proposed")["buildings"]
        sub, _ = layout.building_option(o, m, blds, 1)
        self.assertNotIn("extra_programs", sub["layout"])


class ThePage(unittest.TestCase):
    def test_the_twins_say_the_same(self):
        js = (ROOT / "ffm" / "ui" / "memo" / "answers.js").read_text(encoding="utf-8")
        self.assertIn('title: "Shared spaces with no room"', js)
        self.assertIn("export function sharedSpacesItem", js)
        self.assertIn("larger than a whole shared room", js)

    def test_step_three_asks_the_rooms_and_the_households_offer_one(self):
        ui = ROOT / "ffm" / "ui"
        r11js = (ui / "r11.js").read_text(encoding="utf-8")
        self.assertIn("data-r11-common=", r11js)
        self.assertIn("a.common = Number(b.dataset.r11Common)", r11js)
        self.assertIn("[data-r11-set]", r11js, "the households' buttons change the form")
        coh = (ui / "cohousing.js").read_text(encoding="utf-8")
        self.assertIn("data-r11-set=", coh)
        self.assertIn("cohousingBlock(o, renderAgain, true)", (ui / "coop-sheet.js").read_text(encoding="utf-8"))
        arch = (ui / "architect.js").read_text(encoding="utf-8")
        self.assertIn('"homes_as", "common", "common_home"]', arch, "a memo's shared rooms come back when it is opened")
        self.assertNotIn("archCoop() && !isR11(A.D)", arch, "the households show after a run on an R1-1 lot too")


if __name__ == "__main__":
    unittest.main()
