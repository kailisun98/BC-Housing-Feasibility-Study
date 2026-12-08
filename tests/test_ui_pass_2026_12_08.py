"""The setup panel, the tabs, the ledger, the site plan and the drawings, 8 Dec 2026 (Kai: "on the left tab ... institute a
visual hierarchy when moving through the setup process ... shade 01 summary when im in the summary ... institute hierarchy
[in the ledger] ... when i click program, rear building dissapears ... show setback dimension lines pulled and aligned to
bottom and right ... Show property line and setback line ... change 'layout' to 'plans' ... Edit blocks is too hidden ...
there is a jitter when switching around btwn tabs").

The code site plan is drawn here and measured. The page has no build step and no browser in the test run, so the rest
read the modules' text; the behaviour (the editor opening on the picker's floor and handing it back, the tab strip held
at one height across every switch, the ledger at 375 px) was checked in the browser."""

import re
import sys
import unittest
from datetime import date
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
UI = ROOT / "ffm" / "ui"
sys.path.insert(0, str(ROOT))

from ffm import layout, massing  # noqa: E402
from ffm.engine import evaluate, load_json  # noqa: E402


def read(name):
    return (UI / name).read_text(encoding="utf-8")


def site_plan(site, option, on):
    s, o = load_json(ROOT / "sites" / site), load_json(ROOT / "options" / option)
    L = evaluate(s, o, on)
    m = massing.build(s, o, L)
    return layout.sheets(layout.solve(s, o, L, m), s, m, L)["site-plan"]


def points(attr):
    return [tuple(float(v) for v in p.split(",")) for p in attr.split()]


class SetbackChains(unittest.TestCase):
    """The setback dimensions are pulled out of the drawing: one chain along the lot's foot, one along its right, each
    with the yards and what they leave on a first tier and the lot across on a second."""

    @classmethod
    def setUpClass(cls):
        cls.svgs = {
            "998": site_plan("998-e-19th-ave.json", "998-e-19th-ave-as-approved.json", date(2026, 10, 23)),
            "expo": site_plan("1010-expo-blvd.json", "1010-expo-blvd-as-permitted.json", date(2026, 10, 23)),
        }

    def lot_box(self, svg):
        m = re.search(r'<polygon points="([^"]+)" fill="%s" stroke="none"/>' % re.escape(layout.TONES["lot"]), svg)
        self.assertIsNotNone(m, "the lot's fill")
        pts = points(m.group(1))
        return min(x for x, _ in pts), min(y for _, y in pts), max(x for x, _ in pts), max(y for _, y in pts)

    def test_the_chains_stand_outside_the_lot_along_its_foot_and_its_right(self):
        for k, svg in self.svgs.items():
            x0, y0, x1, y1 = self.lot_box(svg)
            across = re.findall(r'<path d="M([\d.]+) ([\d.]+)H([\d.]+)"[^>]*marker-start="url\(#tick\)"', svg)
            up = re.findall(r'<path d="M([\d.]+) ([\d.]+)V([\d.]+)"[^>]*marker-start="url\(#tick\)"', svg)
            self.assertGreaterEqual(len(across), 2, k)   # a yard and the lot across, at least
            self.assertGreaterEqual(len(up), 2, k)
            for _, y, _ in across:
                self.assertGreater(float(y), y1 + 8, f"{k}: a dimension along the foot sits on the lot")
            for x, _, _ in up:
                self.assertGreater(float(x), x1 + 8, f"{k}: a dimension along the right sits on the lot")
            self.assertRegex(svg, r">lot [\d.]+ m</text>", k)

    def test_the_tick_is_a_slash_the_size_of_the_sheet(self):
        for svg in self.svgs.values():
            self.assertIn('markerUnits="userSpaceOnUse"', svg)
            self.assertIn('<path d="M1.5 6.5L6.5 1.5"', svg)


class PropertyAndSetbackLines(unittest.TestCase):
    """The property line and the setback line are drawn over the buildings and named in a key, in the code site plan and
    in FIG 01's plan."""

    def test_the_code_site_plan_draws_both_lines_over_the_footprint_and_keys_them(self):
        svg = site_plan("998-e-19th-ave.json", "998-e-19th-ave-as-approved.json", date(2026, 10, 23))
        footprint = svg.find(f'fill="{layout.TONES["two_bed"]}" fill-opacity="0.55"')
        setback = svg.find('stroke-dasharray="6 4"/>')
        prop = svg.find('stroke-dasharray="10 2.5 2 2.5 2 2.5"/>')
        self.assertGreater(footprint, 0)
        self.assertGreater(setback, footprint, "the setback line goes over the footprint")
        self.assertGreater(prop, footprint, "the property line goes over the footprint")
        self.assertIn(">property line</text>", svg)
        self.assertIn(">setback line</text>", svg)

    def test_fig01_draws_them_over_the_buildings_with_a_key(self):
        plan = read("figures/plan.js")
        self.assertIn('class="setback-line"', plan)
        self.assertIn('class="property-line"', plan)
        self.assertLess(plan.index('class="setback-line"'), plan.index('class="property-line"'))
        cards = read("figures/cards.js")
        self.assertIn('<i class="fig-lot"></i>property line', cards)
        self.assertIn('<i class="fig-env"></i>setback line', cards)


class ProgramKeepsEveryBuilding(unittest.TestCase):
    def test_program_draws_the_layout_of_every_building(self):
        self.assertIn("export function programLayouts(", read("figures/common.js"))
        for name in ("figures/plan.js", "figures/fig3d.js"):
            self.assertIn("programLayouts(", read(name), name)


class SetupPanel(unittest.TestCase):
    def test_the_steps_read_as_a_stepper(self):
        css = read("app.css")
        self.assertIn(".arch-step.open .arch-n", css)
        self.assertIn(".arch-step.done .arch-n", css)
        js = read("architect.js")
        self.assertIn("the step you are on:", js)

    def test_an_r11_form_has_no_homes_group_after_the_run(self):
        # the co-op's households group (8 Dec 2026, another session) joins the same test: still no homes group for R1-1
        self.assertRegex(read("architect.js"), r'isR11\(A\.D\)(?: \|\| archCoop\(\))? \? "" : groupHtml\("homes"')

    def test_at_night_the_sheet_is_nearly_opaque_and_the_open_step_takes_the_night_signal(self):
        # checked at night (8 Dec 2026): at 62% over the drawing's light paper the dark sheet read mid-grey, its Muted
        # labels at about 2:1, the step line invisible and the deep signal badge at 2.5:1
        css = read("app.css")
        self.assertIn("color-mix(in srgb, var(--panel) var(--sheet-a, 62%), transparent)", css)
        for night in (':root:not([data-theme="light"]) { --sheet-a: 92%; }', ':root[data-theme="dark"] { --sheet-a: 92%; }',
                      ':root[data-theme="dark"] .pl-sheet { --line: #3c4551; }',
                      ':root[data-theme="dark"] { --step-on: var(--b-signal-night); --step-on-ink: var(--on-signal); }'):
            self.assertIn(night, css)
        self.assertIn(".arch-step.open .arch-n { background: var(--step-on, #2a6fb8)", css)
        # the switches on the page (not on a drawing's paper) take the page's tokens at night: they stood as white
        # paper boxes on the dark page
        self.assertIn(':root[data-theme="dark"] :is(.ar-draw, .arch-rail-view, .rail-view) { --c-paper: var(--panel);', css)
        # the reduced-transparency rule still comes after, so it still makes the sheet opaque
        self.assertLess(css.index('{ --sheet-a: 92%; }'), css.index("@media (prefers-reduced-transparency: reduce) { .pl-sheet"))


class TheTabs(unittest.TestCase):
    def test_the_tab_you_are_in_is_shaded_and_its_label_reserves_its_bold_width(self):
        css = read("app.css")
        sel = re.search(r'\.memo-tab\[aria-selected="true"\] \{([^}]*)\}', css).group(1)
        self.assertIn("font-weight: 600", sel)
        self.assertIn("color-mix(in srgb, var(--blue)", sel)
        self.assertIn(".memo-tab .mt-l::after { content: attr(data-text)", css)
        self.assertIn('class="mt-l" data-text="', read("memo/tabs.js"))

    def test_the_strip_does_not_jump_when_a_short_panel_follows_a_long_one(self):
        css = read("app.css")
        self.assertIn('html:not([data-mode="reader"]) .memo-panels { min-height: calc(100vh - var(--bars-h) - var(--tabs-h)); }', css)
        # the panel settles in from an already-visible state, never from nothing
        self.assertIn("@keyframes panel-in { from { opacity: .6; }", css)
        self.assertNotIn(".memo-panel.panel-in { animation: land", css)


class TheLedger(unittest.TestCase):
    def test_rows_and_layers_carry_a_hierarchy(self):
        js = read("memo/ledger.js")
        self.assertIn("export function valuesPairs(", js)
        self.assertIn('<dl class="nums-list">', js)
        self.assertIn('class="st-${h(r.status)}"', js)
        self.assertIn("leadSentence(withoutRepeat(r.title, r.finding))", js)
        self.assertIn('<span class="na-count">', js)
        # the paper still reads the numbers in one line
        self.assertIn("export const valuesWords = v =>", js)
        css = read("app.css")
        self.assertIn(".ledger table.plain > tbody > tr.st-fail > td { background:", css)
        self.assertIn(".ledger .nums-list > div", css)

    def test_a_finding_splits_only_where_a_sentence_ends(self):
        js = read("memo/ledger.js")
        body = js[js.index("export function leadSentence("):]
        self.assertIn(r"/^(.+?[.!?])\s+(?=[A-Z(", body[:400])


class EditBlocks(unittest.TestCase):
    def test_the_drawing_switch_says_plans_and_holds_edit_blocks(self):
        js = read("memo/architect-read.js")
        self.assertIn('["layout", "Plans"]', js)
        bar = js[js.index("export function drawViewHtml("):js.index("function showDraw(")]
        self.assertIn('class="btn btn-primary" id="edit-blocks"', bar)
        self.assertNotIn("ar-draw-note", js)
        self.assertNotIn("openLayoutTool", js)
        self.assertNotIn("openLayoutTool", read("memo/memo.js"))

    def test_one_way_in(self):
        self.assertNotIn('id="edit-blocks"', read("figures/cards.js"))
        self.assertNotIn("open-editor-btn", read("figures/cards.js"))
        self.assertNotIn("open-editor-btn", read("index.html"))
        self.assertNotIn("open-editor-btn", read("app.css"))
        cards = read("figures/cards.js")
        self.assertIn("export function openBlocks(", cards)
        self.assertIn("export function showPlanFloor(", cards)

    def test_the_pill_says_what_closing_does(self):
        js = read("editors/blocks.js")
        self.assertIn("export function syncEditButton()", js)
        self.assertIn('editor.dirty ? "Close without applying" : "Close the editor"', js)
        self.assertIn("export async function editorAt(", js)
        self.assertNotIn('not applied to the option; open it again to apply them.", "info")', js)

    def test_an_open_item_links_to_the_editor_on_its_floor(self):
        js = read("memo/answers.js")
        self.assertIn('class="edit-blocks-link" data-level=', js)
        self.assertEqual(js.count("edit: { level:"), 2)


if __name__ == "__main__":
    unittest.main()
