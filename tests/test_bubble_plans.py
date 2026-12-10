"""A quieter section and bubble plans (9 Dec 2026, Kai, of FIG 02 on a four-storey R3-1 lot: "this looks too busy... hide the
outright envelope also show approximate bubble program floor plans in the drawings tab"). The section drew the outright mass
as a grey dashed box with its own label beside the outright limit's line, and five "there now" labels with their leaders;
the architect's Drawings had the plans by program but no diagram of the program. These are checks on the modules' text."""
import re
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

    def test_zones_of_one_use_are_gathered_while_they_fill_their_box(self):
        self.assertIn("export function bubblesOf(zones)", self.js)
        self.assertIn("const FILL_MIN = 0.85;", self.js)
        self.assertIn("(a.filled + b.filled) / areaOf(u) < FILL_MIN", self.js)
        # every home type is one use; voids and spare floor are not program
        self.assertIn('if (UNITS[z.block] || UNITS[z.unit]) return "homes";', self.js)
        self.assertIn('if (z.block === "void" || z.block === "spare") return null;', self.js)

    def test_a_bubble_says_its_name_area_and_mix(self):
        self.assertIn('${x} × ${UNITS[u]}', self.js)
        self.assertIn("extra)", self.js)
        self.assertIn('rx="${f1(rr)}"', self.js, "a bubble is a fully rounded shape")

    def test_drawn_to_the_plan_conventions(self):
        self.assertIn("projectTurn(bearing)", self.js, "project north, as every plan")
        self.assertIn("northArrow(VW - 18, VH - 20", self.js, "the north arrow in the bottom right corner")
        self.assertNotIn("dimChains", self.js, "a diagram: no dimension lines")
        self.assertIn("STREET", self.js)
        self.assertIn(">entry</text>", self.js)

    def test_floors_alike_are_drawn_once(self):
        self.assertIn("function floorRuns(B)", self.js)
        self.assertIn("floors alike", self.js)


if __name__ == "__main__":
    unittest.main()
