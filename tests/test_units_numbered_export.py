"""Each home numbered on the homes board, the shared rooms drawn as their rooms, no household month, and the group's
printable summary a part a sheet (9 Dec 2026). Kai: "for the cohousing, label by unit.. it is currently unclear which unit
belongs to which"; "also show common spaces in the same way, overall space and then bubble diagram"; "also hide the by
month cost"; "In the printable summary, spearate the checklist to a separate sheet. add the area schedule showing the
shared spaces and include the shared areas' breakdown in cost of cost of construction also the "ask someone" tags feel
redundant. Do a UX UI pass on the export"."""
from __future__ import annotations

import json
import shutil
import subprocess
import unittest
from datetime import date
from pathlib import Path

from ffm import layout, massing, proforma, suggest
from ffm.engine import evaluate

ROOT = Path(__file__).resolve().parent.parent
UI = ROOT / "ffm" / "ui"


def text(rel):
    return (UI / rel).read_text(encoding="utf-8")


class EachHomeHasItsNumber(unittest.TestCase):
    def test_the_board_numbers_the_homes_once_and_keeps_the_number_with_the_home(self):
        b = text("homes-board.js")
        self.assertIn("function numberHomes()", b)
        # numbered when the board is loaded, after the buildings are built
        self.assertLess(b.index("B.list = [L, ...(L.others || [])].map(Lx => oneBuilding(Lx, own(Lx)))"), b.index("  numberHomes();\n"))
        # a home over several floors keeps one number; a home put aside and placed again keeps its own (the numbering is
        # figures/homes.js's since 10 Dec 2026, so FIG 01, FIG 02 and the group's 3D number the homes as the board does)
        self.assertIn("else { if (!seen.has(z.home)) seen.set(z.home, ++no); of.set(z, seen.get(z.home)); }", text("figures/homes.js"))
        self.assertIn("const { of, last } = homeNumbers(B.list);", b)
        self.assertIn("for (const [z, no] of of) z.no = no;", b)
        self.assertIn("...(z.no ? { no: z.no } : {}), w: z.w, d: z.d,", b)
        self.assertIn("...(t.no ? { no: t.no } : {}), ...spot };", b)
        # the number is the page's: never written back into the option
        self.assertNotIn('"no"', b[b.index("const KEEP"):b.index("\n", b.index("const KEEP"))])

    def test_the_number_is_drawn_said_and_listed(self):
        b = text("homes-board.js")
        # (10 Dec 2026, Kai: "show units by colour code and a small annotation like the R1-1 tool": the number is the
        # home's chip, U1 in its colour, at its top left; the shared spaces keep their name tag)
        self.assertIn("function tagHtml(", b)
        self.assertIn("function chipHtml(", b)
        self.assertIn('class="hb-chip"', b)
        self.assertIn("const homeWord = z => (isUnit(z) && z.no ? `U${z.no}` : \"\");", b)
        self.assertIn("const chip = home ? chipHtml(z, py, [], T, 0.8) : null;", b)
        self.assertIn("${homeWord(z) ? `${homeWord(z)}, ` : \"\"}${longOf(z)}", b)              # the block's name to a reader
        self.assertIn("<b>${homeWord(sel.z) ? `${homeWord(sel.z)} · ` : \"\"}${h(nameOf(sel.z))}</b>", b)   # the selection
        self.assertIn("${homeWord(t) ? `${homeWord(t)} · ` : \"\"}${h(nameOf(t))} · ", b)          # the tray
        css = text("app.css")
        self.assertIn(".hb-svg .hb-chip-t { font-weight: 700;", css)
        self.assertIn(".hb-b.rooms > rect { stroke: var(--c-drawink, #1f2933); stroke-width: 1.8px; }", css)
        # the outline over the rooms comes before the selection's, so a picked or wrong block still shows as one
        self.assertLess(css.index(".hb-b.rooms > rect"), css.index(".hb-b.sel rect"))

    def test_the_summary_lists_the_homes_by_the_same_numbers(self):
        b = text("homes-board.js")
        self.assertIn("return { floors, key: [...homeKey, ...keys], homes: homes.sort((a, b) => a.no - b.no), shared };", b)
        c = text("memo/coop-front.js")
        self.assertIn('import { boardPlans } from "../homes-board.js";', c)
        self.assertIn('import { chipInk, homeColour } from "../figures/homes.js";', c)
        self.assertIn("row(`${chip(x.no)} ${h(x.kind)}", c)
        self.assertIn('<span class="nos">${n.map(chip).join("")}</span>', c)


NODE = shutil.which("node")
PROBE = """
import { sharedRooms } from %s;
const area = rs => rs.reduce((t, r) => t + r.w * r.d, 0);
const out = {};
for (const [label, w, d] of [["Common room and kitchen", 8, 5], ["Guest room", 4, 4], ["Workshop and storage", 5, 4], ["Bike room", 3, 3]]) {
  const z = { x: 1, y: 2, w, d };
  const rs = sharedRooms(z, "y0", label);
  out[label] = { keys: rs.map(r => r.key), tags: rs.filter(r => r.tag).map(r => r.key), area: area(rs), want: w * d,
    inside: rs.every(r => r.x >= z.x - 0.01 && r.y >= z.y - 0.01 && r.x + r.w <= z.x + z.w + 0.02 && r.y + r.d <= z.y + z.d + 0.02) };
}
console.log(JSON.stringify(out));
"""


@unittest.skipUnless(NODE, "node is not on this machine")
class SharedRoomsAsBubbles(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        src = PROBE % json.dumps((UI / "figures" / "home-rooms.js").as_uri())
        res = subprocess.run([NODE, "--input-type=module", "-e", src], capture_output=True, text=True, timeout=60)
        if res.returncode:
            raise AssertionError(res.stderr)
        cls.out = json.loads(res.stdout)

    def test_each_shared_room_is_its_rooms_filling_it(self):
        for label, o in self.out.items():
            with self.subTest(label=label):
                self.assertAlmostEqual(o["area"], o["want"], delta=0.2)
                self.assertTrue(o["inside"])
                self.assertEqual(len(o["tags"]), 1, o)       # one bubble carries the room's name and area

    def test_the_common_room_has_its_dining_lounge_kitchen_and_wc(self):
        o = self.out["Common room and kitchen"]
        self.assertEqual(sorted(o["keys"]), sorted(["dining", "lounge", "ckitchen", "entry", "wc"]))
        self.assertEqual(o["tags"], ["dining"])              # the largest room holds the name
        self.assertEqual(sorted(self.out["Guest room"]["keys"]), ["bath", "space"])
        self.assertEqual(sorted(self.out["Workshop and storage"]["keys"]), ["space", "store"])
        self.assertEqual(self.out["Bike room"]["keys"], ["space"])

    def test_the_board_draws_shared_rooms_as_their_rooms(self):
        b = text("homes-board.js")
        self.assertIn("roomsOn && (isUnit(z) || isShared(z)) && !fixed ? roomsHtml(z, P, py, floors)", b)
        self.assertIn("sharedRooms(z, face, nameOf(z))", b)


class TheMoneyCountsEveryBuilding(unittest.TestCase):
    """The pro-forma counted only the front building's homes on a two-building form (9 Dec 2026: a courtyard of 8 homes was
    priced on the front building's 5, so its rents, its debt and its gap were short). (The household month, hidden the same
    day, is back: tests/test_cohousing_fixes.py.)"""

    @classmethod
    def setUpClass(cls):
        on = date(2026, 12, 9)
        cls.lot = {"id": "court-test", "address": "300 Test St", "zoning_district": "R1-1", "municipality": "Vancouver",
                   "frontage_m": 15.24, "depth_m": 38.1, "site_area_m2": 580.6, "context": {"lane_behind": True},
                   "parcel": {"street": {"name": "Test St"}}}
        cls.o = suggest.read_design(cls.lot, on, {"tenure": "other", "r11": {"scheme": "courtyard", "units": 8, "access": "exterior"}})["design"]["option"]
        cls.led = evaluate(cls.lot, cls.o, on)
        cls.m = massing.build(cls.lot, cls.o, cls.led)
        cls.L = layout.solve(cls.lot, cls.o, cls.led, cls.m)

    def test_every_buildings_homes_are_counted(self):
        L = self.L
        self.assertTrue(L.get("others"), "the courtyard has a rear building")
        front_only = sum(1 for fl in L["floors"] for z in fl["zones"] if z.get("unit") and not z.get("extra"))
        self.assertLess(front_only, L["units_placed"])
        self.assertEqual(sum(proforma.placed_units(L).values()), L["units_placed"])
        pf = proforma.build(self.lot, self.o, self.led, self.m, layout=L)
        self.assertEqual(pf["inputs"]["units_total"], L["units_placed"])
        self.assertEqual(pf["inputs"]["homes_basis"], "entered")

    def test_a_home_drawn_past_the_count_is_still_left_out(self):
        L = {"floors": [{"zones": [{"unit": "one_bed"}, {"unit": "two_bed"}]}],
             "others": [{"floors": [{"zones": [{"unit": "one_bed"}, {"unit": "one_bed", "extra": True}]}]}]}
        got = proforma.placed_units(L)
        self.assertEqual((got["one_bed"], got["two_bed"]), (2, 1))


class TheGroupsPrintableSummary(unittest.TestCase):
    def setUp(self):
        self.c = text("memo/coop-front.js")

    def test_a_part_a_sheet(self):
        c = self.c
        self.assertIn("section.sheet.new { break-before: page; }", c)
        self.assertEqual(c.count('<section class="sheet new">'), 3)
        self.assertLess(c.index('head("2 Areas and cost"'), c.index('head("3 Checklist"'))
        self.assertLess(c.index('head("3 Checklist"'), c.index('head("4 Schematic plans"'))

    def test_the_area_schedule_and_the_cost_by_what_the_floor_holds(self):
        c = self.c
        self.assertIn("function areaTable(A)", c)
        self.assertIn("No room on the plans yet", c)
        self.assertIn("function costTable(run)", c)
        self.assertIn("cost.by_area", c)
        self.assertIn('"Shared spaces in all"', c)

    def test_no_ask_someone_tag_and_no_who_column(self):
        c = self.c
        self.assertIn('const saysMore = i => i.status && i.status !== "uncertain";', c)
        self.assertNotIn("Who to ask</th>", c)
        self.assertNotIn("whoChip", c)
        # the others' items under who answers them, not a tag on each
        self.assertIn("function byWho(items)", c)
        self.assertIn("byWho(others).map(([who, list]) =>", c)


if __name__ == "__main__":
    unittest.main()
