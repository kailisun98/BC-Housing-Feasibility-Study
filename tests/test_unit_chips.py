"""Each home in its own colour with a chip and a note, as the R1-1 tool tags its units, and the homes board's words level
on a board turned to north (10 Dec 2026). Kai: "/impeccable polish how these look"; "show units by colour code and a
small annotation like the R1-1 tool"."""
from __future__ import annotations

import json
import re
import shutil
import subprocess
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
UI = ROOT / "ffm" / "ui"


def text(rel):
    return (UI / rel).read_text(encoding="utf-8")


def luminance(hex_):
    n = int(hex_[1:], 16)
    out = 0.0
    for v, k in zip(((n >> 16) & 255, (n >> 8) & 255, n & 255), (0.2126, 0.7152, 0.0722)):
        c = v / 255
        out += k * (c / 12.92 if c <= 0.03928 else ((c + 0.055) / 1.055) ** 2.4)
    return out


def contrast(a, b):
    la, lb = sorted((luminance(a), luminance(b)), reverse=True)
    return (la + 0.05) / (lb + 0.05)


class EachHomeHasItsColour(unittest.TestCase):
    def setUp(self):
        self.b = text("homes-board.js")

    def test_eight_colours_and_each_chip_figure_reads(self):
        # the colours live in figures/homes.js since the same evening, shared by every drawing of the homes
        homes = text("figures/homes.js")
        m = re.search(r"export const HOME_COLOURS = \[([^\]]+)\];", homes)
        self.assertIsNotNone(m)
        colours = re.findall(r'"(#[0-9a-f]{6})"', m.group(1))
        self.assertEqual(len(colours), 8)
        self.assertEqual(len(set(colours)), 8)
        for c in colours:
            with self.subTest(colour=c):
                # chipInk picks white or ink, whichever reads better: that one reads at 4.5:1 or more
                self.assertGreaterEqual(max(contrast(c, "#ffffff"), contrast(c, "#1f2933")), 4.5)
        self.assertIn('export const chipInk = hex => (1.05 / (lumOf(hex) + 0.05) >= (lumOf(hex) + 0.05) / (lumOf(CHIP_INK) + 0.05) ? "#ffffff" : CHIP_INK);', homes)
        self.assertIn('import { bedBath, chipInk, homeColour, homeNumbers, homeWash } from "./figures/homes.js";', self.b)

    def test_the_home_is_washed_in_its_colour_and_its_rooms_lighter(self):
        self.assertIn("const ROOM_WASH = 0.2, FRAME_WASH = 0.5, BLOCK_WASH = 0.32;", self.b)
        self.assertIn('const fill = unit && r.key !== "stair" ? homeWash(z.no, ROOM_WASH) : r.tone;', self.b)
        self.assertIn("const fill = home ? homeWash(z.no, BLOCK_WASH) : isUnit(z) && z.no ? homeWash(z.no, FRAME_WASH) : toneOf(z);", self.b)

    def test_the_chip_and_its_note_at_the_page_top_left_each_turned_level(self):
        self.assertIn("const CORNER = { 0: [0, 0], 180: [1, 1], 90: [0, 1], [-90]: [1, 0] };", self.b)
        chip = self.b[self.b.index("function chipHtml("):self.b.index("const ROOM_WASH")]
        self.assertEqual(chip.count("${lvl}"), 3)                     # the chip, its figure and its note
        self.assertNotIn("<g", chip)                                  # no turned group for upright to turn again
        self.assertIn('paint-order="stroke"', chip)                   # the note haloed over the rooms
        tag = self.b[self.b.index("function tagHtml("):self.b.index("function roomsHtml(")]
        self.assertNotIn("<g", tag)

    def test_the_note_says_bedrooms_baths_and_area(self):
        self.assertIn("function homeNotes(z, floors)", self.b)
        self.assertIn("bb = bedBath(z.block);", self.b)
        self.assertIn("return beds ? `${beds} bed / ${baths} bath` : \"Studio\";", text("figures/homes.js"))

    def test_the_key_lists_each_home_in_its_colour(self):
        self.assertIn("function homeKeys(pairs)", self.b)
        self.assertIn("const kinds = new Map(homeKeys(at(B.level)));", self.b)
        self.assertIn('const STAIR_KEY = ROOM_KEY.filter(([w]) => w === "Stair in a home");', self.b)

    def test_room_names_under_the_chip_move_down_or_are_left_off(self):
        self.assertIn("if (b0 < chip.band && a0 < chip.wide) {", self.b)
        self.assertIn("ph = r2(b1 - top); least = 0.44;", self.b)
        self.assertIn('const name = r.name || (r.key === "door" || r.key === "entry" ? "Entry" : "")', self.b)

    def test_the_summary_uses_the_same_chips(self):
        c = text("memo/coop-front.js")
        self.assertIn('const chip = no => { const c = homeColour(no); return `<span class="no" style="background:${c};color:${chipInk(c)}">U${h(no)}</span>`; };', c)
        self.assertIn("print-color-adjust: exact", c)
        self.assertIn(".coop-front table .nos { display: inline-flex;", text("app.css"))


class TheDrawingReadsCleanly(unittest.TestCase):
    def setUp(self):
        self.b = text("homes-board.js")

    def test_the_exit_stair_has_treads_and_its_name_at_the_rooms_size(self):
        self.assertIn('class="hb-tread"', self.b)
        self.assertIn("lf = 0.62", self.b)
        self.assertIn(".hb-tread { stroke: var(--c-drawmuted, #5f6672); stroke-width: .6px; }", text("app.css"))

    def test_the_dimension_figures_are_a_size_down_and_a_short_end_part_stands_past_the_whole(self):
        self.assertIn("ft = r2(fd * 0.8)", self.b)
        self.assertIn("end && vWhole ? dx2 + sv * (gap + 0.1)", self.b)
        self.assertNotIn('font-size="${fd}" text-anchor="middle" dominant-baseline="central" transform="rotate(-90', self.b)

    def test_a_floor_in_a_sentence(self):
        self.assertIn("No room on ${onFloor(fl)} for", self.b)
        self.assertNotIn("toLowerCase()} floor", self.b)


class EveryDrawingOfTheHomesHasTheirColours(unittest.TestCase):
    """The section and the 3D view colour and number each home as the homes board does (10 Dec 2026, Kai: "yes fix the
    section and 3d")."""

    def homes(self):
        m = re.search(r"export const HOME_COLOURS = \[([^\]]+)\];", text("figures/homes.js"))
        return re.findall(r'"(#[0-9a-f]{6})"', m.group(1))

    def test_a_homes_words_read_on_its_wash(self):
        # homeInk (the colour at 42%) on homeWash(no, PROGRAM_WASH) (half way from white): the 3D walls' and the cuts' words
        homes = text("figures/homes.js")
        self.assertIn("export const homeInk = no => hexOf(rgb(homeColour(no)).map(v => v * 0.42));", homes)
        self.assertIn("export const PROGRAM_WASH = 0.5;", homes)
        for c in self.homes():
            n = int(c[1:], 16)
            ch = [(n >> 16) & 255, (n >> 8) & 255, n & 255]
            wash = "#" + "".join(f"{round(255 - (255 - v) * 0.5):02x}" for v in ch)
            ink = "#" + "".join(f"{round(v * 0.42):02x}" for v in ch)
            with self.subTest(colour=c):
                self.assertGreaterEqual(contrast(ink, wash), 4.5)

    def test_the_3d_view_washes_each_home_and_writes_its_number_on_its_walls(self):
        f = text("figures/fig3d.js")
        self.assertIn('import { homeInk, homeWash, layoutHomes, PROGRAM_WASH } from "./homes.js";', f)
        self.assertIn("const nos = layoutHomes(state.run.layout).of;", f)
        self.assertIn("tone: no ? homeWash(no, PROGRAM_WASH) : BLOCK_TONE[z.block]", f)
        self.assertIn("ink: b.no ? homeInk(b.no) : inkOf(b.tone)", f)
        self.assertIn("`${no ? `U${no} · ` : \"\"}${BEDS[z.block]}`", f)

    def test_the_plan_numbers_the_ground_floors_homes_and_its_plate_label_gives_way(self):
        p = text("figures/plan.js")
        self.assertIn("fill=\"${no ? homeWash(no, PROGRAM_WASH) : BLOCK_TONE[z.block]", p)
        self.assertIn(">U${no}</text>", p)
        self.assertIn("if (!nos.size) s += plateLabel(masses.proposed, X, Y, fs, xc);", p)

    def test_the_section_cuts_each_home_in_its_colour_and_number(self):
        s = text("figures/section.js")
        self.assertIn("function programCut(L, p, xc, X, Yz, fs) {", s)
        self.assertIn("export function figSection(m, fsIn = null, ctx = null, program = null) {", s)
        self.assertIn("const cut = program ? programCut(program, p, xc, X, Yz, fs) : \"\";", s)
        c = text("figures/cards.js")
        self.assertIn("if (sec) fitLabels(sec, fs => figSection(m, fs, ctx, program));", c)
        self.assertIn('<span id="fig-02-program"', c)

    def test_the_groups_own_3d_and_section_in_homes_and_drawings(self):
        c = text("figures/cards.js")
        self.assertIn("const homesView = run => archBoard() && !!(run && run.layout && run.massing) && !isLaneway(run);", c)
        self.assertIn('if (homesView(run)) out.push(`<figure class="card figure" data-fig="homes3d">', c)
        self.assertIn("HOMES3D.fs = fitLabels(h3, fs => homes3dSvg(m, ctx, fs));", c)
        self.assertIn("function wireOrbit(svg, view, draw) {", c)
        # the section cuts the program for the homes board's people with no switch to press
        self.assertIn("program = (VIEW3D.program || homesView(run)) && run.layout ? run.layout : null;", c)
        css = text("app.css")
        self.assertIn('.figure[data-fig="homes3d"] { display: none; }', css)
        self.assertIn('#panel-drawings.coop-draw[data-draw="axon"] .figures > .figure[data-fig="homes3d"] { display: block; }', css)
        # shown after being drawn hidden, it is measured again
        self.assertIn('if ((k === "section" || k === "axon") && refit) requestAnimationFrame(refit);', text("memo/architect-read.js"))

    def test_figure_01s_key_lists_each_home(self):
        c = text("figures/cards.js")
        self.assertIn("function programKey(m, three)", c)
        self.assertIn("const KEY_HOMES = 12;", c)


NODE = shutil.which("node")
NUMBERS = """
const { layoutHomes, homeNumbers } = await import(%s);
const z = (block, x, y, w, d, home) => ({ block, x, y, w, d, ...(home != null ? { home } : {}) });
// a front building of two floors (a home over both, two homes on the ground) and a rear building, listed out of order
const rear = { building: { index: 1 }, floors: [{ level: 0, zones: [z("three_bed_plus", 0, 0, 10, 13)] }] };
const up = z("two_bed", 0, 6, 9, 8, "h1"), down = z("two_bed", 0, 6, 9, 8, "h1");
const L = { building: { index: 0 }, others: [rear], floors: [
  { level: 1, zones: [up, z("corridor", 0, 0, 20, 2)] },
  { level: 0, zones: [z("one_bed", 10, 0, 6, 6), z("studio", 0, 0, 5, 6), down] } ] };
const { of, homes } = layoutHomes(L);
const board = homeNumbers([{ floors: L.floors }, { floors: rear.floors }]);
console.log(JSON.stringify({ studio: of.get(L.floors[1].zones[1]), one: of.get(L.floors[1].zones[0]), up: of.get(up), down: of.get(down),
  rear: of.get(rear.floors[0].zones[0]), m2: homes.get(of.get(up)).m2, same: [...of].every(([k, v]) => board.of.get(k) === v), n: homes.size }));
"""


@unittest.skipUnless(NODE, "node is not on this machine")
class EveryDrawingNumbersTheHomesAsTheBoardDoes(unittest.TestCase):
    def test_the_runs_plans_are_numbered_by_building_floor_then_street_side_first(self):
        res = subprocess.run([NODE, "--input-type=module", "-e", NUMBERS % json.dumps((UI / "figures" / "homes.js").as_uri())],
                             capture_output=True, text=True, timeout=60)
        self.assertEqual(res.returncode, 0, res.stderr)
        out = json.loads(res.stdout)
        self.assertEqual((out["studio"], out["one"]), (1, 2))      # the ground floor first, left to right on the street side
        self.assertEqual((out["down"], out["up"]), (3, 3))         # a home over two floors keeps one number
        self.assertEqual(out["rear"], 4)                           # the rear building after the front
        self.assertEqual(out["m2"], 144)                           # its area is both floors'
        self.assertTrue(out["same"])
        self.assertEqual(out["n"], 4)


PROBE = """
globalThis.document = { documentElement: {}, querySelector: () => null, querySelectorAll: () => [] };
globalThis.getComputedStyle = () => ({ getPropertyValue: () => "" });
const { upright } = await import(%s);
console.log(JSON.stringify(upright('<g><text x="10" y="5" font-size="1" dominant-baseline="central">a</text><text x="10" y="5" font-size="1">b</text><text x="3" y="4" font-size="1" transform="rotate(-180 3 4)">c</text></g>', 180)));
"""


@unittest.skipUnless(NODE, "node is not on this machine")
class UprightTurnsAWordAboutItsMiddle(unittest.TestCase):
    def test_a_word_set_on_its_middle_turns_about_its_own_y(self):
        res = subprocess.run([NODE, "--input-type=module", "-e", PROBE % json.dumps((UI / "figures" / "common.js").as_uri())],
                             capture_output=True, text=True, timeout=60)
        self.assertEqual(res.returncode, 0, res.stderr)
        out = json.loads(res.stdout)
        self.assertIn('dominant-baseline="central" transform="rotate(180 10.00 5.00)">a', out)   # on its middle
        self.assertIn('font-size="1" transform="rotate(180 10.00 4.65)">b', out)                # on its baseline
        self.assertIn('transform="rotate(-180 3 4)">c', out)                                    # turned level already


if __name__ == "__main__":
    unittest.main()
