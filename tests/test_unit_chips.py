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
        m = re.search(r"export const HOME_COLOURS = \[([^\]]+)\];", self.b)
        self.assertIsNotNone(m)
        colours = re.findall(r'"(#[0-9a-f]{6})"', m.group(1))
        self.assertEqual(len(colours), 8)
        self.assertEqual(len(set(colours)), 8)
        for c in colours:
            with self.subTest(colour=c):
                # chipInk picks white or ink, whichever reads better: that one reads at 4.5:1 or more
                self.assertGreaterEqual(max(contrast(c, "#ffffff"), contrast(c, "#1f2933")), 4.5)
        self.assertIn('export const chipInk = hex => (1.05 / (lumOf(hex) + 0.05) >= (lumOf(hex) + 0.05) / (lumOf(CHIP_INK) + 0.05) ? "#ffffff" : CHIP_INK);', self.b)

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
        self.assertIn("`${beds} bed / ${baths} bath`", self.b)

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


NODE = shutil.which("node")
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
