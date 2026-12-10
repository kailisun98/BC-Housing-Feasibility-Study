"""A quieter section and bubble plans (9 Dec 2026, Kai, of FIG 02 on a four-storey R3-1 lot: "this looks too busy... hide the
outright envelope also show approximate bubble program floor plans in the drawings tab"). The section drew the outright mass
as a grey dashed box with its own label beside the outright limit's line, and five "there now" labels with their leaders;
the architect's Drawings had the plans by program but no diagram of the program. These are checks on the modules' text."""
import json
import re
import shutil
import subprocess
import unittest
from pathlib import Path

UI = Path(__file__).resolve().parent.parent / "ffm" / "ui"


def read(name):
    return (UI / name).read_text(encoding="utf-8")


def code(name):
    """The module without its comments, for what it draws rather than what it says of itself."""
    s = re.sub(r"/\*.*?\*/", "", read(name), flags=re.S)
    return re.sub(r"(?m)^\s*//.*$|\s//\s.*$", "", s)


class TheSectionIsQuieter(unittest.TestCase):
    def test_the_outright_mass_is_not_drawn_but_its_limit_is(self):
        js = code("figures/section.js")
        self.assertNotIn("FIG.outrightFill", js, "the outright mass's box is gone from the section")
        self.assertNotIn("masses.outright", js)
        self.assertNotIn("outright ${o.storeys} storeys", js)
        self.assertIn("outright limit ${m1(lim)} m", js, "the limit's line keeps its label")
        self.assertIn('stroke-dasharray="10 3 2 3"', js, "the limit is still drawn as its own line")

    def test_the_legend_and_caption_drop_the_outright_mass(self):
        js = code("figures/cards.js")
        section = js[js.index('data-fig="section"'):js.index('data-fig="section"') + 900]
        self.assertNotIn("fig-outright", section)
        self.assertIn("outright limit", section)
        self.assertNotIn("<b>Outright: ${h(om.storeys)} storeys", js)
        self.assertIn("Outright height limit ${hm(lim)} m.", js)

    def test_the_buildings_under_the_mass_take_one_label_a_kind(self):
        js = code("figures/section.js")
        self.assertIn("for (const kept of [true, false])", js)
        self.assertIn('${set.length} buildings${range}', js)


class BubblePlans(unittest.TestCase):
    def setUp(self):
        self.js = code("figures/bubbles.js")

    def test_the_drawings_switch_offers_them_after_the_plans(self):
        ar = read("memo/architect-read.js")
        self.assertIn('const DRAW = [["layout", "Plans"], ["bubbles", "Bubble plans"], ["axon", "Axonometric"]', ar)
        homes = re.search(r"const DRAW_HOMES = \[.*?\];", ar).group(0)
        self.assertNotIn("bubbles", homes, "a cohousing group's and a laneway's drawings are unchanged")

    def test_the_figure_is_drawn_from_the_layout_and_unnumbered(self):
        cards = code("figures/cards.js")
        self.assertIn('import { bubblePlansHtml } from "./bubbles.js";', cards)
        self.assertIn('data-sheet="bubbles"', cards)
        self.assertIn("bubblePlansHtml(everyBuilding(L), { bearing: bBearing })", cards)
        self.assertIn("Bubble plans · approximate", cards)
        self.assertNotIn("${fig(n0 + 1)} · Bubble", cards, "the figures after keep their numbers")

    def test_only_the_architects_switch_shows_them(self):
        css = read("app.css")
        self.assertIn('#panel-drawings[data-draw="bubbles"] .figures > :not([data-sheet="bubbles"])', css)
        self.assertIn('#panel-drawings:not([data-draw="bubbles"]) .figure[data-sheet="bubbles"] { display: none; }', css)

    def test_zones_of_one_use_are_gathered_while_they_fill_their_box_but_never_homes(self):
        self.assertIn("export function bubblesOf(zones)", self.js)
        self.assertIn("const FILL_MIN = 0.85;", self.js)
        self.assertIn("(a.filled + b.filled) / areaOf(u) < FILL_MIN", self.js)
        # every home type is one use, drawn one home at a time with its rooms; voids and spare floor are not program
        self.assertIn('if (UNITS[z.block] || UNITS[z.unit]) return "homes";', self.js)
        self.assertIn('export const ROOMED = new Set(["homes", "amenity", "other"]);', self.js)
        self.assertIn("ROOMED.has(baseKind(a.kind)) || !touch(a.box, b.box)", self.js)
        self.assertIn('if (z.block === "void" || z.block === "spare") return null;', self.js)

    def test_each_home_is_drawn_with_its_rooms_as_the_homes_board_draws_them(self):
        self.assertIn('import { homeRooms, ROOM_TONE, sharedRooms, sideFace, windowFace, WINDOW_ROOMS } from "./home-rooms.js";', self.js)
        # a corner home's other outside wall goes with it, so the bedrooms its window wall is too short for stay on a window
        self.assertIn("const side = unit ? sideFace(z, plate, face, walks) : null;", self.js)
        self.assertIn("homeRooms(z, face, u, span, Math.max(0, lv - lv0), side)", self.js)
        self.assertIn("sharedRooms(z, face, label)", self.js)
        # a floor's head keeps the mix; a bubble of one use is still fully rounded
        self.assertIn('${x} × ${UNITS[u]}', self.js)
        self.assertIn('rx="${f1(rr)}"', self.js)

    def test_drawn_to_the_plan_conventions(self):
        self.assertIn("projectTurn(bearing)", self.js, "project north, as every plan")
        self.assertIn("northArrow(VW - 18, VH - 20", self.js, "the north arrow in the bottom right corner")
        self.assertNotIn("dimChains", self.js, "a diagram: no dimension lines")
        self.assertIn("STREET", self.js)
        self.assertIn(">entry</text>", self.js)

    def test_floors_alike_are_drawn_once(self):
        self.assertIn("function floorRuns(B)", self.js)
        self.assertIn("floors alike", self.js)


NODE = shutil.which("node")
ROOT = UI.parent.parent
# the module reads the page's colour tokens when it loads (common.js), so the probe gives it a page with none
PROBE = """
globalThis.document = { documentElement: { dataset: {} }, querySelector: () => null };
globalThis.getComputedStyle = () => ({ getPropertyValue: () => "" });
const { bubblePlansHtml } = await import(%s);
const { readFileSync } = await import("node:fs");
const out = {};
for (const [k, f] of Object.entries(%s)) out[k] = bubblePlansHtml([JSON.parse(readFileSync(f, "utf8"))], { bearing: 10 });
console.log(JSON.stringify(out));
"""


@unittest.skipUnless(NODE, "node is not on this machine")
class TheRoomsInEachHome(unittest.TestCase):
    """Kai, 9 Dec 2026: "so you misunderstood bubble plans. I meant have bubble plans be drawn for the interiors themselved in
    each unit like in the other tools". The first version gathered a strip of homes into one bubble ("10 homes"); each home
    is now outlined where the plans place it with its rooms inside, its kind and area in its living room."""

    @classmethod
    def setUpClass(cls):
        runs = {"glen": str(ROOT / "outputs" / "375-glen-drive" / "as-proposed" / "layout.json"),
                "e19": str(ROOT / "outputs" / "998-e-19th-ave" / "as-approved" / "layout.json")}
        src = PROBE % (json.dumps((UI / "figures" / "bubbles.js").as_uri()), json.dumps(runs))
        res = subprocess.run([NODE, "--input-type=module", "-e", src], capture_output=True, text=True, encoding="utf-8",
                             timeout=60, cwd=ROOT)
        if res.returncode:
            raise AssertionError(res.stderr)
        cls.out = json.loads(res.stdout)
        cls.glen = cls.out["glen"]
        cls.floors = re.findall(r'<div class="bubble-floor[^"]*"><div class="bubble-head"><b>(.*?)</b>.*?</svg>', cls.glen, flags=re.S)
        cls.svgs = dict(zip(cls.floors, re.findall(r"<svg.*?</svg>", cls.glen, flags=re.S)))

    def test_every_home_on_a_floor_is_its_own_outline(self):
        top = self.svgs["Levels 10 to 15"]
        outlines = top.count('rx="1.5" fill="#ffffff" stroke="#1f2933" stroke-width="1"')
        self.assertEqual(outlines, 10, "the ten homes of levels 10 to 15, each outlined")
        self.assertNotRegex(top, r">\d+ homes<", "no strip of homes gathered into one bubble")

    def test_the_rooms_are_named_and_each_home_carries_its_kind_over_its_area(self):
        top = self.svgs["Levels 10 to 15"]
        for room in ("Bedroom", "Kitchen", "Bath"):
            self.assertIn(f">{room}</text>", top)
        tags = re.findall(r'font-weight="600"[^>]*>(One-bedroom|1b|Studio|studio)</text><text[^>]*>([\d,]+ m²)</text>', top)
        self.assertEqual(len(tags), 10, "each home's kind with its area under it")

    def test_the_floor_head_keeps_the_mix_and_the_key_names_the_rooms(self):
        self.assertIn("10 homes a floor (8 × 1b, 2 × studio) · 6 floors alike", self.glen)
        for word in ("Living, kitchen", "Bedroom", "Bath", "A home: its kind and area in its living room"):
            self.assertIn(word, self.glen)

    def test_shared_rooms_are_drawn_the_same_way_and_named_for_the_room(self):
        ground = self.svgs["Ground floor"]
        self.assertIn(">Laundry</text>", ground)
        self.assertNotIn(">Supportive:</text>", ground, "a brief item's part of the building is not its name")
        self.assertNotIn(">Shelter:</text>", ground)

    def test_the_living_room_and_every_bedroom_has_its_window_drawn(self):
        # Kai, 10 Dec 2026: "bedrooms all need windows". Levels 10 to 15 hold eight one-bedrooms and two studios: each
        # one-bedroom's living room and bedroom and each studio's room has a window in the outside wall
        top = self.svgs["Levels 10 to 15"]
        self.assertGreaterEqual(top.count('<g class="bubble-window">'), 8 * 2 + 2)
        self.assertIn("Window: the living room and every bedroom", self.glen)
        self.assertIn(".bubble-key i.bubble-window", (UI / "app.css").read_text(encoding="utf-8"))

    def test_the_entry_is_named_and_the_rooms_read_quieter_than_the_home(self):
        top = self.svgs["Levels 10 to 15"]
        self.assertIn(">Entry</text>", top)
        # the home's kind in ink, the rooms' names in the softer grey
        self.assertRegex(top, r'font-weight="600"[^>]*fill="#1f2933">(One-bedroom|1b)</text>')
        self.assertRegex(top, r'fill="#3d4652"[^>]*>Bedroom</text>')

    def test_a_long_slab_draws_whole_and_nothing_is_unset(self):
        for k, html in self.out.items():
            self.assertNotIn("NaN", html, k)
            self.assertNotIn("undefined", html, k)
        # 998's slab stands up the page at this bearing, so a two-bedroom's living room takes the short form
        self.assertRegex(self.out["e19"], r">(Two-bedroom|2b)</text><text[^>]*>[\d,]+ m²</text>")


if __name__ == "__main__":
    unittest.main()
