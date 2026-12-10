"""One house question for a cohousing group, the section measured building by building, setback lines that read, and each
home's rooms as bubbles on the homes board (9 Dec 2026). Kai: "in cohousing, "do the buildings on the lot stay" and "what
do you want to do with the house" are redundant. also this title of envelope is incorrect. should be measured for each
individual building in this case. Setback lines are also barely visible. Finally final change is add bubble diagrams
showing diagrammatic programs in units like the homeowners plan views"."""
from __future__ import annotations

import json
import shutil
import subprocess
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
UI = ROOT / "ffm" / "ui"


def text(rel):
    return (UI / rel).read_text(encoding="utf-8")


class OneHouseQuestion(unittest.TestCase):
    def test_the_buildings_question_gives_way_to_the_house_question(self):
        f = text("fields.js")
        self.assertIn("const intentAsked = (site, val) =>", f)
        self.assertIn('["homeowner", "cohousing"].includes(document.documentElement.dataset.role || "")', f)
        self.assertIn("when: (site, val) => intentAsked(site, val),", f)
        self.assertIn('q: "Do the buildings on the lot stay?", who: "you, then the architect", when: (site, val) => !intentAsked(site, val),', f)


class TheSectionMeasuresEachBuilding(unittest.TestCase):
    def test_two_buildings_cut_are_measured_one_by_one_with_the_lot_under_them(self):
        s = text("figures/section.js")
        self.assertIn("const cutBlds =", s)
        self.assertIn("const byBld = cutBlds.length > 1;", s)
        self.assertIn('["courtyard", "court"]', s)
        self.assertIn('chainText(L0, L1, "lot"', s)
        # the buildings named alike, in the longest form every one holds
        self.assertIn('nm.replace(/building$/, "bldg")', s)

    def test_the_setback_lines_are_heavy_named_and_drawn_over_the_mass(self):
        s = text("figures/section.js")
        self.assertIn('stroke-width="1.6" stroke-dasharray="8 4"', s)
        self.assertIn('"rear setback" : "front setback"', s)
        self.assertNotIn("if (env) for (const e of env) s += line(", s)
        # drawn after the proposed mass, so its fill no longer covers them
        self.assertLess(s.index("// the proposed mass, cut"), s.index('"rear setback" : "front setback"'))
        self.assertIn('class="setback-line" fill="none" stroke="${FIG.env}" stroke-width="1.6" stroke-dasharray="8 4"', text("figures/plan.js"))
        c = text("figures/cards.js")
        self.assertIn('<i class="fig-env"></i>setback line</span>', c)
        self.assertNotIn("setback envelope</span>", c)
        self.assertIn(".fig-env { background: none; border: 0 !important; border-top: 2px dashed var(--c-env) !important;", text("app.css"))


class RoomsOnTheBoard(unittest.TestCase):
    def test_the_board_draws_rooms_with_a_switch_it_keeps(self):
        b = text("homes-board.js")
        self.assertIn('import { homeRooms, ROOM_KEY, roomsOf, sharedRooms, sideFace, windowFace } from "./figures/home-rooms.js";', b)
        self.assertIn('"ffm.hb.rooms"', b)
        self.assertIn('id="hb-rooms"', b)
        self.assertIn("windowFace(z, P, walks)", b)
        css = text("app.css")
        self.assertIn(".hb-svg .hb-b .hb-rooms rect.hb-room", css)
        self.assertIn(".hb-head {", css)
        self.assertIn("each home numbered and with its rooms sketched in it", text("memo/coop-front.js"))


NODE = shutil.which("node")
PROBE = """
import { homeRooms, windowFace, roomsOf } from %s;
const area = rs => rs.reduce((t, r) => t + r.w * r.d, 0);
const out = {};
for (const [kind, w, d] of [["studio", 4.6, 8.5], ["one_bed", 5.5, 8.5], ["two_bed", 7.5, 8.5], ["three_bed_plus", 9.5, 9.0]]) {
  const z = { x: 1, y: 2, w, d };
  const rs = homeRooms(z, "y0", kind);
  out[kind] = { area: area(rs), want: w * d, beds: rs.filter(r => r.name === "Bedroom").length,
    inside: rs.every(r => r.x >= z.x - 0.01 && r.y >= z.y - 0.01 && r.x + r.w <= z.x + z.w + 0.02 && r.y + r.d <= z.y + z.d + 0.02),
    minBed: Math.min(...rs.filter(r => r.name === "Bedroom").map(r => Math.min(r.w, r.d)), 99) };
}
const row = { x: 0, y: 0, w: 5, d: 9 };
out.stairs = [0, 1, 2].map(at => homeRooms(row, "y0", "three_bed_plus", 3, at).find(r => r.key === "stair")).map(s => s && [s.x, s.y, s.w, s.d]);
out.rowBeds = [0, 1, 2].map(at => roomsOf("three_bed_plus", 3, at).night[0].length);
const P = { x: 0, y: 0, w: 12, d: 10 };
out.face = { gallery: windowFace({ x: 0, y: 0, w: 6, d: 10 }, P, [{ x: 0, y: -1.5, w: 12, d: 1.5 }]),
  plain: windowFace({ x: 0, y: 0, w: 6, d: 10 }, P), rear: windowFace({ x: 0, y: 4, w: 6, d: 6 }, P) };
console.log(JSON.stringify(out));
"""


@unittest.skipUnless(NODE, "node is not on this machine")
class RoomsInAHome(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        src = PROBE % json.dumps((UI / "figures" / "home-rooms.js").as_uri())
        res = subprocess.run([NODE, "--input-type=module", "-e", src], capture_output=True, text=True, timeout=60)
        if res.returncode:
            raise AssertionError(res.stderr)
        cls.out = json.loads(res.stdout)

    def test_the_rooms_fill_the_home_and_stay_in_it(self):
        for kind, o in self.out.items():
            if kind in ("stairs", "rowBeds", "face"):
                continue
            with self.subTest(kind=kind):
                self.assertAlmostEqual(o["area"], o["want"], delta=0.2)
                self.assertTrue(o["inside"])

    def test_each_home_has_its_bedrooms_none_slender(self):
        self.assertEqual(self.out["studio"]["beds"], 0)
        self.assertEqual(self.out["one_bed"]["beds"], 1)
        self.assertEqual(self.out["two_bed"]["beds"], 2)
        self.assertEqual(self.out["three_bed_plus"]["beds"], 3)
        # no bedroom narrower than the layout's own smallest room (layout.ROOM_MIN_WIDTH_M, 2.4 m)
        for kind in ("one_bed", "two_bed", "three_bed_plus"):
            self.assertGreaterEqual(self.out[kind]["minBed"], 2.4, kind)

    def test_a_rowhouse_stair_stands_over_itself_and_the_bedrooms_go_upstairs(self):
        st = self.out["stairs"]
        self.assertTrue(all(st))
        self.assertTrue(all(s == st[0] for s in st), st)
        self.assertEqual(self.out["rowBeds"][0], 0)
        self.assertEqual(sum(self.out["rowBeds"][1:]), 3)

    def test_a_home_off_a_walkway_looks_out_the_other_way(self):
        f = self.out["face"]
        self.assertEqual(f["gallery"], "y1")
        self.assertEqual(f["plain"], "y0")
        self.assertEqual(f["rear"], "y1")


if __name__ == "__main__":
    unittest.main()
