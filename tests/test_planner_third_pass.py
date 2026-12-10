"""The planner's second walk of 9 Dec 2026 (docs/user-tests-2026-12-09/planner.md), its fixes and its five features:
one front per corner site with the exterior side yard, the siting checks, RM-4's social housing height read as a
variance, and the page's responses, letter, revisions and policy overlays."""

import re
import unittest
from datetime import date
from pathlib import Path

from ffm import area
from ffm.rules_loader import load_rules

UI = Path(__file__).resolve().parent.parent / "ffm" / "ui"
ON = date(2026, 12, 9)

# a corner lot 37 m along Heatley (y = 0) and 15 m deep, E Georgia along its east end (x = 37), a lane behind
RING = [[0.0, 0.0], [37.0, 0.0], [37.0, 15.0], [0.0, 15.0]]
STREETS = [{"name": "Heatley Ave", "use": "residential", "points_m": [[-20.0, -10.0], [60.0, -10.0]]},
           {"name": "E Georgia St", "use": "residential", "points_m": [[47.0, -30.0], [47.0, 40.0]]},
           {"name": "", "use": "lane", "points_m": [[-20.0, 18.0], [60.0, 18.0]]}]
U = lambda x, y: (x, y)
R3 = {"setbacks_m": {"front": 3.7, "rear": 3.1, "side": 1.8}, "exterior_side_m": 3.7}


class OneFront(unittest.TestCase):
    def test_the_tool_reads_the_shorter_side_unless_asked(self):
        F = area._lot_frame(RING, STREETS)
        self.assertAlmostEqual(F["a"][1] - F["a"][0], 15.0, places=3)       # the frontage the shorter side
        self.assertEqual(F["front_street"], "E Georgia St")

    def test_a_named_front_turns_the_frame(self):
        F = area._lot_frame(RING, STREETS, "Heatley Ave")
        self.assertAlmostEqual(F["a"][1] - F["a"][0], 37.0, places=3)       # Heatley's long side is the front
        self.assertAlmostEqual(F["depth"], 15.0, places=3)
        self.assertEqual(F["front_street"], "Heatley Ave")
        self.assertEqual(sum(F["flank"]), 1)                                 # E Georgia flanks one end

    def test_the_flanking_street_takes_the_exterior_side_yard(self):
        ys = area._yards_on(RING, STREETS, R3, "R3-1", U, "Heatley Ave")
        self.assertEqual(ys["exterior_side_m"], 3.7)
        self.assertEqual(ys["front_street"], "Heatley Ave")
        xs = sorted({p[0] for p in ys["ring"]})
        self.assertAlmostEqual(xs[0], 1.8, places=2)                         # the interior side at the west end
        self.assertAlmostEqual(xs[1], 37.0 - 3.7, places=2)                  # the exterior side on E Georgia
        self.assertIn("exterior_side", ys["marks"])

    def test_no_flank_without_a_second_street(self):
        ys = area._yards_on(RING, STREETS[:1], R3, "R3-1", U, "Heatley Ave")
        self.assertNotIn("exterior_side_m", ys)

    def test_the_fronts_on_offer(self):
        self.assertEqual(area._fronts_of([{"ring_m": RING}], STREETS), ["Heatley Ave", "E Georgia St"])

    def test_the_exterior_side_from_the_rule(self):
        rules = load_rules()
        site = {"zoning_district": "RT-3", "tested_district": "R3-1", "frontage_m": 15.0}
        self.assertEqual(area._exterior_side(site, ON, rules), 3.7)


class SitingChecks(unittest.TestCase):
    def setUp(self):
        self.rules = load_rules()
        tall = [[1.0, 1.5], [36.0, 1.5], [36.0, 13.0], [1.0, 13.0]]
        self.masses = [{"ring": tall, "base_z": 0.0, "height_m": 9.9}]
        self.axes = ([1.0, 0.0], [0.0, 1.0], 15.0)

    def rows(self, d, ring=RING):
        return {r["figure"]: r for r in area._siting_rows(d, ON, self.rules, self.masses, ring, self.axes, 555.0, 37.0, 0.72 * 555.0)}

    def test_rt3_coverage_and_frontage(self):
        r = self.rows("RT-3")
        self.assertEqual(r["Coverage"]["status"], "fail")
        self.assertIn("45%", r["Coverage"]["words"])
        self.assertEqual(r["Frontage"]["status"], "fail")
        self.assertEqual(r["Site area"]["status"], "pass")

    def test_r3_separation_with_one_building(self):
        r = self.rows("R3-1")
        self.assertEqual(r["Separation"]["status"], "info")
        self.assertNotIn("Coverage", r)                                     # R3 sets no coverage

    def test_rm4_north_envelope(self):
        r = self.rows("RM-4")
        self.assertIn("North envelope", r)
        self.assertEqual(r["North envelope"]["status"], "fail")              # 9.9 m at 2 m from the north line
        self.assertIn("s.3.1.2.8", r["North envelope"]["words"])
        low = [{"ring": [[1.0, 1.5], [36.0, 1.5], [36.0, 9.0], [1.0, 9.0]], "base_z": 0.0, "height_m": 7.0}]
        r2 = {x["figure"]: x for x in area._siting_rows("RM-4", ON, self.rules, low, RING, self.axes, 555.0, 37.0, 280.0)}
        self.assertEqual(r2["North envelope"]["status"], "pass")

    def test_rm4_social_height_is_not_outright(self):
        rules = self.rules
        site = {"id": "t", "municipality": "City of Vancouver", "zoning_district": "RT-3", "tested_district": "RM-4", "site_area_m2": 877.5,
                "frontage_m": 30.2, "depth_m": 29.1, "reading_as": {"tenure": "social_housing"}}
        y = area._yield(site, ON, rules, {})
        self.assertLessEqual(y["height_m"], 10.7)
        self.assertIn("variance", y["from"])
        self.assertLessEqual(y["gfa_m2"], y["plate_m2"] * y["storeys"] + 1)


class ThePlannersPage(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.pl = (UI / "planner.js").read_text(encoding="utf-8")
        cls.resp = (UI / "planner-responses.js").read_text(encoding="utf-8")
        cls.pol = (UI / "planner-policy.js").read_text(encoding="utf-8")

    def test_the_read_sends_the_streets_and_the_front(self):
        self.assertIn("streets: (V.data && V.data.streets) || []", self.pl)
        self.assertIn("front: frontNow() || null", self.pl)
        self.assertIn("${frontHtml(R)}", self.pl)

    def test_an_outcome_and_a_note_per_item(self):
        self.assertIn('data-outcome="', self.pl)
        self.assertIn('aria-label="Your response to', self.pl)
        self.assertIn('data-note="', self.pl)
        self.assertNotIn('type="checkbox" data-resolve', self.pl)
        for k in ("accepted", "variance", "revise", "not_supportable", "resolved"):
            self.assertIn(f'"{k}"', self.resp)

    def test_the_letter_the_link_and_the_print(self):
        self.assertIn("Draft the pre-application letter", self.pl)
        self.assertIn("export function letterText", self.resp)
        self.assertIn("DRAFT", self.resp)
        self.assertIn("resp: V.scheme.run_id ? responsesParam(V.scheme)", self.pl)
        self.assertIn("${schemePrint()}", self.pl)

    def test_the_scheme_kept_and_its_revisions(self):
        self.assertIn("restoreScheme();", self.pl)
        self.assertIn("revisionHtml(S, SR, rd, V.revPick, V.revOpen)", self.pl)
        self.assertIn("Read here before", self.pl)

    def test_the_policies_say_they_are_not_rules(self):
        self.assertIn("heritage-sites", self.pol)
        self.assertIn("parks-polygon-representation", self.pol)
        self.assertIn("nothing here passes or fails", self.pol)
        self.assertIn("Not read here", self.pol)

    def test_toa_says_a_rezoning_is_still_needed(self):
        self.assertNotIn("a floor the City may not refuse, not a rezoning", self.pl)
        self.assertIn("a rezoning is still needed", self.pl)

    def test_the_axonometric_frames_the_scheme(self):
        self.assertIn('data-axo="fit"', self.pl)
        self.assertIn("${limitOnly ? test : \"\"}", self.pl)


class TheRemainder(unittest.TestCase):
    """Feature 6 (the scheme's homes), the pre-1940 houses, and the responses kept on the server (9 Dec 2026)."""

    @classmethod
    def setUpClass(cls):
        cls.homes = (UI / "planner-homes.js").read_text(encoding="utf-8")
        cls.pol = (UI / "planner-policy.js").read_text(encoding="utf-8")
        cls.resp = (UI / "planner-responses.js").read_text(encoding="utf-8")
        cls.pl = (UI / "planner.js").read_text(encoding="utf-8")

    def test_the_homes_twins_hold_the_rules_figures(self):
        rules = {r.id: r for r in load_rules()}
        bm = rules["cov.below_market_rental"].version_on(ON).params
        self.assertIn(f"floor_share: {bm['min_below_market_floor_area_share']}", self.homes)
        self.assertIn(f"discount: {bm['min_discount_to_cmhc_average']}", self.homes)
        self.assertIn(f"family_share: {bm['min_family_unit_share']}", self.homes)
        self.assertIn(f"years: {bm['covenant_years']}", self.homes)
        pk = rules["cov.parking_minimums"].version_on(ON).params
        self.assertIn(f"per_unit: {pk['minimum_spaces_per_unit']}", self.homes)
        self.assertIn("${homesHtml(S.homes_brief, V.homesOpen)}", self.pl)
        self.assertIn("homes_brief: homesOf(pkg)", self.pl)
        self.assertIn("homes_brief, ...asked", self.pl)              # never sent to the engine

    def test_pre_1940_houses_from_the_tax_report(self):
        self.assertIn("property-tax-report", self.pol)
        self.assertIn("export const CHARACTER_BEFORE = 1940;", self.pol)
        self.assertIn("is for the City to say", self.pol)

    def test_the_server_keeps_a_response(self):
        import json
        import shutil
        import tempfile
        from ffm.ui import server
        self.assertEqual(list(server.PLANNER_OUTCOMES), re.findall(r'\["(\w*)", "', self.resp.split("export const OUTCOMES")[1].split("];")[0]))
        tmp = Path(tempfile.mkdtemp())
        old = server.OUTPUTS_DIR
        try:
            server.OUTPUTS_DIR = tmp
            run = tmp / "a-site" / "r1"
            run.mkdir(parents=True)
            (run / "ledger.json").write_text("{}", encoding="utf-8")
            with self.assertRaises(server.ApiError):                   # no scheme sent from it
                server.save_response("a-site", "r1", {"id": "rule:x", "outcome": "revise"})
            (run / "scheme.json").write_text("{}", encoding="utf-8")
            got = server.save_response("a-site", "r1", {"id": "rule:x", "outcome": "revise", "note": "lower it", "by": "A planner"})
            self.assertEqual(got["rule:x"]["outcome"], "revise")
            self.assertEqual(server.load_responses("a-site", "r1")["rule:x"]["note"], "lower it")
            with self.assertRaises(server.ApiError):
                server.save_response("a-site", "r1", {"id": "rule:x", "outcome": "maybe"})
            self.assertEqual(server.save_response("a-site", "r1", {"id": "rule:x", "outcome": "", "note": ""}), {})
            self.assertEqual(json.loads((run / "responses.json").read_text(encoding="utf-8")), {})
        finally:
            server.OUTPUTS_DIR = old
            shutil.rmtree(tmp, ignore_errors=True)
        self.assertIn("pushResponse(c.dataset.outcome);", self.pl)
        self.assertIn("takeServerResponses(V.scheme, await api(`/api/runs/${issue.run_id}/responses`))", self.pl)


class TheDrawingsAfterKai(unittest.TestCase):
    """9 Dec 2026, Kai: the proposed building in plan, what stands today hidden under it, shadows, one fit button."""

    @classmethod
    def setUpClass(cls):
        cls.pl = (UI / "planner.js").read_text(encoding="utf-8")

    def test_the_building_a_test_allows_is_drawn_in_plan(self):
        self.assertIn('className: "pl-test-mass"', self.pl)
        self.assertIn("if (!P.lots.has(l.id)) for (const b of l.buildings_m || [])", self.pl)

    def test_the_axonometric_leaves_out_what_stands_under_it(self):
        self.assertIn("if (showsTest(l) || schemeLots.has(l.id)) continue;", self.pl)

    def test_shadows_toggle_in_both_drawings(self):
        self.assertIn('id="pl-shadows"', self.pl)
        self.assertIn('const SHADOWS_KEY = "ffm.planner.shadows";', self.pl)
        self.assertIn('className: "pl-shadow"', self.pl)
        self.assertIn('"ax-shadow"', self.pl)
        self.assertIn("import { sunShadows, tok } from", self.pl)

    def test_one_button_frames_or_shows_it_all(self):
        self.assertNotIn('data-axo="frame"', self.pl)
        self.assertNotIn('data-axo="all"', self.pl)
        self.assertIn('data-axo="fit"', self.pl)


class TheSchemeSheetInKaisOrder(unittest.TestCase):
    """9 Dec 2026, Kai: the rezoning first, then the policies, then the responses; and comments on the items."""

    @classmethod
    def setUpClass(cls):
        cls.pl = (UI / "planner.js").read_text(encoding="utf-8")
        cls.rs = (UI / "planner-responses.js").read_text(encoding="utf-8")
        cls.srv = (UI / "server.py").read_text(encoding="utf-8")

    def test_the_rezoning_then_the_policies_then_the_responses(self):
        # the steps in Kai's order; the scheme's own figures lead only where no rezoning is asked
        self.assertIn("const parts = (rz ? [rz, pol, res, own] : [own, pol, res]).filter(Boolean);", self.pl)

    def test_each_item_takes_a_comment_and_the_planner_adds_their_own(self):
        self.assertIn('placeholder="Add a comment…"', self.pl)
        self.assertIn('id="pl-res-add"', self.pl)
        self.assertIn("data-own-drop", self.pl)
        self.assertIn("export const NOTE_MAX = 1000;", self.rs)
        self.assertIn('export const OWN = "own:";', self.rs)
        self.assertIn('lines.push("Further comments:");', self.rs)
        self.assertNotIn(".slice(0, 280)", self.rs)
        self.assertIn('strip()[:1000]   # planner-responses.js NOTE_MAX', self.srv)

    def test_no_contour_lines_in_either_drawing(self):
        self.assertNotIn('className: "pl-contour"', self.pl)
        self.assertNotIn('class="ax-contour', self.pl)
        self.assertNotIn('key("k-contour"', self.pl)
        self.assertIn('const ground = "";', self.pl)

class TheSheetLighter(unittest.TestCase):
    """9 Dec 2026, Kai: the things to consider folded to a line each, and a side panel the planner can pull wider."""

    @classmethod
    def setUpClass(cls):
        cls.pl = (UI / "planner.js").read_text(encoding="utf-8")
        cls.pol = (UI / "planner-policy.js").read_text(encoding="utf-8")
        cls.css = (UI / "app.css").read_text(encoding="utf-8")

    def test_each_policy_is_a_line_that_opens_on_its_reading(self):
        self.assertIn('<details class="pl-pol${flag[k] ? " is-flag" : ""}" data-pol="${k}"${(items || {})[k] ? " open" : ""}>', self.pol)
        for k in ("heritage", "parks", "srp", "tenants"):
            self.assertIn(f'pol("{k}", ', self.pol)

    def test_the_scheme_reads_as_the_architects_steps(self):
        """9 Dec 2026, Kai: "too much clutter in the planner left tab … best practices similar to the other role tools"."""
        self.assertIn('<ol class="arch-steps pl-steps pl-scheme-steps">', self.pl)
        self.assertIn("const open = V.schemeStep === undefined ? p.key === first : V.schemeStep === p.key;", self.pl)
        self.assertIn('V.schemeStep = b.getAttribute("aria-expanded") === "true" ? "" : k;', self.pl)
        self.assertIn("export function policyParts(P, busy, items)", self.pol)
        self.assertIn(".pl-scheme.is-open { margin: 0; padding: 0; border: 0;", self.css)
        self.assertNotIn("pl-res-tag", self.pl + self.css)
        self.assertNotIn("inset 2px 0 0 var(--c-envelope-line)", self.css)     # no bar down one side of an item

    def test_the_panel_widens_by_its_grip_its_keys_or_wider(self):
        self.assertIn('id="pl-sheet-grip" role="separator"', self.pl)
        self.assertIn('const SHEET_W = 384, SHEET_WIDE = 640, SHEET_KEY = "ffm.planner.sheetw";', self.pl)
        self.assertIn('id="pl-sheet-wide"', self.pl)
        self.assertIn("width: min(var(--pl-sheet-w), calc(100vw - 24px))", self.css)
        self.assertIn(".planner.has-sheet .pl-chrome { left: calc(var(--pl-sheet-w) + 24px); }", self.css)


if __name__ == "__main__":
    unittest.main()
