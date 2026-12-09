"""The architect's one guided flow, from an address to a read (7 Dec 2026). Kai: "there are too many steps right now
with two step 1s", "build the questions into the main flow", "just ask for stories and floor to floor heights, you can
derive the total building height", "floor area, use the max allowed", "hide all of the money/operations/funders stops
for the architect flow", and at the read: the answers on the left as inputs, a short site name, no comparison until
there is a second option.

The engine works every figure out (limits.design, suggest.read_design, suggest.suggest with a size factor); the page
only asks and shows. The first class reads the engine; the rest pin the page's hooks by their source, as the other UI
tests do."""

import json
import unittest
from datetime import date
from pathlib import Path

from ffm import limits, suggest
from ffm.ui import server

ROOT = Path(__file__).resolve().parent.parent
UI = ROOT / "ffm" / "ui"
read = lambda name: (UI / name).read_text(encoding="utf-8")
ON = date(2026, 12, 7)


def site():
    return json.loads((ROOT / "sites" / "998-e-19th-ave.json").read_text(encoding="utf-8"))


def design(d=None):
    return suggest.read_design(site(), ON, d)["design"]


class TheBuildingFollowsFromStoreysAndFloorToFloor(unittest.TestCase):
    def test_the_height_is_storeys_times_floor_to_floor(self):
        D = design({"storeys": 3, "floor_to_floor_m": 3.0})
        self.assertEqual(D["storeys"], 3)
        self.assertEqual(D["floor_to_floor_m"], 3.0)
        self.assertAlmostEqual(D["height_m"], 9.0)
        self.assertEqual(D["over"], [])

    def test_the_floor_area_is_the_most_allowed_unless_less_is_asked(self):
        D = design({"storeys": 3})
        self.assertFalse(D["gfa_yours"])
        self.assertEqual(D["gfa_m2"], D["gfa_most_m2"])
        self.assertLessEqual(D["gfa_m2"], D["limit"]["floor_area_m2"])
        self.assertTrue(D["governs"])
        less = design({"storeys": 3, "gfa_m2": 500})
        self.assertTrue(less["gfa_yours"])
        self.assertEqual(less["gfa_m2"], 500)
        self.assertEqual(less["gfa_most_m2"], D["gfa_most_m2"])
        self.assertLess(less["fsr"], D["fsr"])

    def test_storeys_over_the_outright_height_are_said_not_refused(self):
        D = design({"storeys": 9, "floor_to_floor_m": 3.3})
        self.assertAlmostEqual(D["height_m"], 29.7)
        self.assertTrue(any("over the outright height" in w for w in D["over"]))

    def test_a_floor_to_floor_that_is_no_storey_of_homes_is_not_used(self):
        lo, hi = limits.F2F_RANGE_M
        D = design({"storeys": 3, "floor_to_floor_m": hi + 3})
        self.assertTrue(lo <= D["floor_to_floor_m"] <= hi)

    def test_a_yard_asked_at_the_site_step_moves_the_plate(self):
        base = design({"storeys": 3})
        D = design({"storeys": 3, "setbacks_m": {"front": 8}})
        self.assertEqual(D["setbacks_m"]["front"], 8.0)
        front = next(y for y in D["yards"] if y["key"] == "front")
        self.assertTrue(front["yours"])
        self.assertLess(D["plate"]["depth_m"], base["plate"]["depth_m"])
        # the other yards stay the engine's own
        self.assertFalse(any(y["yours"] for y in D["yards"] if y["key"] != "front"))

    def test_nothing_asked_still_gives_a_building_to_draw(self):
        D = design(None)
        for key in ("tenure", "storeys", "height_m", "gfa_m2", "plate", "yards", "limit", "massing", "option", "words"):
            self.assertIn(key, D)
        self.assertEqual(D["option"]["storeys"], D["storeys"])

    def test_the_endpoint_is_the_engine(self):
        got = server.do_read_design({"site": site(), "as_of": "2026-12-07", "design": {"storeys": 3, "floor_to_floor_m": 3.0}})
        self.assertEqual(got["design"]["height_m"], design({"storeys": 3, "floor_to_floor_m": 3.0})["height_m"])
        with self.assertRaises(server.ApiError):
            server.do_read_design({"site": site(), "design": "three storeys"})
        self.assertIn('if path == "/api/read-design":', (UI / "server.py").read_text(encoding="utf-8"))


class TheHomesFollowFromTheMixAndTheSizes(unittest.TestCase):
    def test_the_size_factor_is_kept_in_its_range(self):
        self.assertIsNone(suggest.design_allowance_of({}))
        self.assertEqual(suggest.design_allowance_of({"design_allowance": 1.2}), 1.2)
        lo, hi = suggest.DESIGN_ALLOWANCE_RANGE
        with self.assertRaises(ValueError):
            suggest.design_allowance_of({"design_allowance": hi + 1})

    def test_the_suggestion_sizes_the_homes_by_the_factor_and_needs_no_program(self):
        small = suggest.suggest(site(), [], ON, "outright", fixed={"storeys": 3, "gfa_m2": 2000, "design_allowance": 1.0})
        large = suggest.suggest(site(), [], ON, "outright", fixed={"storeys": 3, "gfa_m2": 2000, "design_allowance": 1.3})
        self.assertEqual(small["mix"]["allowance"], 1.0)
        self.assertEqual(large["mix"]["allowance"], 1.3)
        # the minimum areas stay the rule's own; the factor is the person's, and travels to the option
        self.assertEqual(small["mix"]["unit_areas_m2"], large["mix"]["unit_areas_m2"])
        # under the key the plans read, so the homes are drawn at the size they were counted at
        self.assertEqual(large["option"]["unit_area_allowance"], 1.3)
        self.assertNotIn("unit_area_allowance", suggest.suggest(site(), [], ON, "outright", fixed={"storeys": 3})["option"])
        self.assertGreater(sum(small["option"]["units"].values()), 0)
        self.assertLessEqual(sum(large["option"]["units"].values()), sum(small["option"]["units"].values()))
        self.assertEqual(small["option"]["target_programs"], [])
        self.assertIn("value", small["building_type_suggested"])


class NoStepEndsWithNowhereToGo(unittest.TestCase):
    """8 Dec 2026, Kai: "it should work but there are bugs". Two lots pressed at 525 Campbell Ave merged to 37.3 m along
    Campbell by 15.3 m deep, the front stayed on Campbell, the rear yard took the whole depth, and step 3 said "the
    limits give no building here" with only the schedules to go to."""

    def lots(self):
        return json.loads((ROOT / "tests" / "fixtures" / "525-campbell-ave-lots.json").read_text(encoding="utf-8"))["lots"]

    def test_a_corner_assembly_is_fronted_on_its_long_side_and_the_shorter_street_is_kept_as_a_choice(self):
        # 8 Dec 2026, Kai: "make it default but keep it as a choice". From 7 Dec the assembly's front was E Pender St
        from ffm import assembly
        both = assembly.assemble_sites(self.lots())
        self.assertNotIn("front_face", both)
        self.assertEqual(both["front_street"], "Campbell Ave")
        self.assertIn("E Pender St, the shorter street side, can be chosen as the front instead", both["notes"])
        # lots that share an address are named once
        self.assertEqual(both["address"], "525 Campbell Ave (2 lots), Vancouver, BC")
        # R1-1 reads the back as a side yard on the long front; RT-3's 10.7 m rear yard leaves no plate there
        r11 = suggest.read_design(dict(both, tested_district="R1-1"), ON, {"tenure": "secured_market_rental"})["design"]
        self.assertTrue(r11["storeys"])
        self.assertNotIn("reason", r11)
        self.assertEqual(suggest.read_design(both, ON, {"tenure": "secured_market_rental"})["design"]["reason"], "no_plate")
        # the shorter street, chosen, fronts a building in every zoning tested
        on_pender = dict(both, front_face={"street": "E Pender St"}, front_street="E Pender St")
        for tested in (None, "R1-1", "RM-4"):
            site = dict(on_pender, tested_district=tested) if tested else on_pender
            D = suggest.read_design(site, ON, {"tenure": "secured_market_rental"})["design"]
            self.assertTrue(D["storeys"], tested)
            self.assertGreater(D["plate"]["area_m2"], 0, tested)
            self.assertNotIn("reason", D)

    def test_yards_that_leave_no_plate_say_so_and_the_architects_own_yard_mends_it(self):
        from ffm import assembly
        both = assembly.assemble_sites(self.lots())
        on_campbell = dict(both, front_face={"street": "Campbell Ave"}, front_street="Campbell Ave")
        D = suggest.read_design(on_campbell, ON, None)["design"]
        self.assertIsNone(D["storeys"])
        self.assertEqual(D["reason"], "no_plate")
        self.assertTrue(D["yards"])                    # the yards are still there to change
        mended = suggest.read_design(on_campbell, ON, {"setbacks_m": {"rear": 1.0}})["design"]
        self.assertTrue(mended["storeys"])
        self.assertTrue(next(y for y in mended["yards"] if y["key"] == "rear")["short"])

    def test_a_district_the_rules_do_not_hold_takes_the_architects_storeys(self):
        cd1 = dict(site(), zoning_district="CD-1 (9999)", cd1_bylaw_number=9999)
        D = suggest.read_design(cd1, ON, None)["design"]
        self.assertIsNone(D["storeys"])
        self.assertEqual(D["reason"], "no_limit")
        six = suggest.read_design(cd1, ON, {"storeys": 6})["design"]
        self.assertEqual(six["storeys"], 6)
        self.assertEqual(six["governs"], "storeys")
        self.assertTrue(six["option"] and six["massing"])

    def test_the_page_sends_each_reason_to_the_control_that_mends_it(self):
        a = read("architect.js")
        for reason in ('D.reason === "no_limit"', 'D.reason === "no_plate"', 'D.reason === "not_permitted"'):
            self.assertIn(reason, a)
        # 8 Dec 2026, Kai's wording pass: the step is "Zoning and setbacks", and yards are setbacks throughout
        self.assertIn("Back to zoning and setbacks", a)
        self.assertIn("These setbacks leave no plate on the lot", a)
        # with nothing to draw the page is the map, never a blank sheet
        self.assertIn('if (A.view !== "map" && A.D && !A.D.massing && !A.dBusy) { A.view = "map"; A.autoView = true; }', a)


class OneFlowOnTheDrawing(unittest.TestCase):
    def setUp(self):
        self.a = read("architect.js")

    def test_the_stage_is_the_architects_until_the_rules_have_run(self):
        stage = read("route-stage.js")
        self.assertIn('export const sitePick = () => state.mode === "architect" && !state.run && !guide.everyInput;', stage)
        self.assertIn('import { renderArchitect } from "./architect.js";', stage)
        self.assertIn("export function renderArchitect()", self.a)

    def test_three_steps_and_no_second_step_one(self):
        # the lookup turns into the parcel check in place: one step, two headings
        self.assertIn("Where is the site?", self.a)
        self.assertIn("Is this the parcel?", self.a)
        self.assertIn("Zoning and setbacks", self.a)   # "Zoning and yards" until 8 Dec 2026
        self.assertIn("The building and its homes", self.a)
        self.assertNotIn('"04"', self.a)

    def test_the_building_asks_storeys_and_floor_to_floor_only(self):
        for hook in ('id="arch-storeys"', 'id="arch-f2f"', 'id="arch-less"', 'id="arch-gfa"', "data-yard", "data-tenure", 'id="arch-tested"'):
            self.assertIn(hook, self.a)
        # the height is the engine's, never typed
        self.assertNotIn('id="arch-height"', self.a)
        self.assertIn('"/api/read-design"', read("core/engine.js") + read("core/api.js") + self.a)

    def test_no_rule_is_worked_out_in_the_page(self):
        # what governs, the most floor area and the height come back from the engine
        self.assertIn("D.gfa_most_m2", self.a)
        self.assertIn("D.height_m", self.a)
        self.assertNotIn("storeys * f2f", self.a.replace(" ", "").replace("*", " * "))

    def test_the_money_and_the_funders_are_not_asked(self):
        write = self.a.split("function writeOption(")[1].split("\n}\n")[0]
        self.assertIn("target_programs: []", write.replace("o.target_programs = []", "target_programs: []"))
        self.assertIn("public_funding", write)
        # no funder is asked of anyone on the sheet; the money is the developer's fourth step only (8 Dec 2026,
        # test_developer_flow.py): the architect's sheet has three steps and writes no money
        for word in ("operating_subsidy", "sourcesEditor", "target_programs.push", "guide-program"):
            self.assertNotIn(word, self.a)
        # and the cohousing group's co-op funding its fourth (8 Dec 2026, test_coop_focus.py)
        self.assertIn("const stepList = () => (archMoney() || archCoop() ? [1, 2, 3, 4] : [1, 2, 3]);", self.a)
        self.assertIn("if (archMoney()) {\n    for (const k of MONEY_ALL) setPath(o, k, A.money[k] ?? null);", write)
        self.assertEqual(self.a.count('"finance.land_cost_cad": ['), 1)      # one place names the money's fields

    def test_the_run_goes_through_the_sheet(self):
        runs = read("runs.js")
        self.assertIn("if (sitePick() && !(opts && opts.sheet === true)) return architectRun();", runs)
        self.assertIn("runRules({ sheet: true })", self.a)

    def test_the_module_is_reached_and_its_endpoint_published(self):
        self.assertIn("ffm_read_design", read("core/engine.js"))
        self.assertIn("read-design", read("core/api.js"))


class TheRead(unittest.TestCase):
    def test_the_answers_stand_on_the_left_and_save_a_new_option(self):
        a = read("architect.js")
        self.assertIn("export function syncArchitectRail()", a)
        self.assertIn('id="arch-save-new"', a)
        self.assertIn("Every input", a)
        memo = read("memo/memo.js")
        self.assertIn("syncArchitectRail();   // the architect's answers, on the left as Inputs", memo)
        css = read("app.css")
        self.assertIn('html[data-mode="architect"][data-arch-rail="guided"] :is(#rail-tabs, #step-site, #step-option)', css)
        self.assertIn('html:not([data-mode="architect"]) #arch-rail { display: none; }', css)

    def test_the_title_is_the_short_address_and_the_whole_one_has_its_cell(self):
        memo = read("memo/memo.js")
        self.assertIn('class="addr-cell"', memo)
        self.assertIn(".memo-meta > .addr-cell", read("app.css"))

    def test_no_comparison_until_a_second_option(self):
        a = read("architect.js")
        sync = a.split("function syncCompare()")[1].split("\n}\n")[0]
        self.assertIn('tool.hidden = state.mode === "architect" && names.size < 2 && !state.compareRun;', sync)

    def test_one_home_is_not_homes(self):
        self.assertIn('n === 1 ? "home" : "homes"', read("architect.js"))


class MotionAndTouch(unittest.TestCase):
    def test_the_sheet_keeps_still_under_reduced_motion_and_fits_a_thumb(self):
        css = read("app.css")
        arch = css[css.index(".arch-"):]
        self.assertIn("prefers-reduced-motion: reduce", arch)
        self.assertIn("pointer: coarse", arch)
        self.assertIn("max-width: 760px", arch)

    def test_the_role_prompt_is_left_alone(self):
        # roles.js and the .role-* rules belong to the opening prompt; this flow adds none
        css = read("app.css")
        arch = css[css.index("/* The architect"):] if "/* The architect" in css else ""
        self.assertNotIn(".role-", arch)


if __name__ == "__main__":
    unittest.main()


class TheSecondStepInKaisWords(unittest.TestCase):
    """8 Dec 2026, Kai: "Zoning for the run read" should be just "zoning proposed"; setbacks "taken from the rezoning
    proposed with numbers filled in. If architects change it, show, Confirm with city for a relaxation"; "TOA should also
    be inferred from site and distance to nearest station"; the rented-or-owned question "is asked twice"; "lane behind,
    should be inferred from site"."""

    def setUp(self):
        self.a = read("architect.js")

    def test_the_words(self):
        # the homeowner's in plain words since 8 Dec 2026 (test_homeowner_flow.py); the architect's as Kai wrote it
        self.assertIn('<label for="arch-tested">${archHome() ? "Zoning" : "Zoning proposed"}</label>', self.a)
        self.assertNotIn("Zoning the run reads", self.a)
        self.assertIn("Setbacks (m)", self.a)
        self.assertIn("Confirm with the City for a relaxation", self.a)

    def test_the_tenure_is_asked_once(self):
        # the picks answer it, so the question leaves the table (route-stage.js askTable's skip)
        self.assertIn('skip.push("reading_as.tenure")', self.a)
        self.assertIn("export function askTable(stop, skip = [])", read("route-stage.js"))

    def test_the_site_tells_the_transit_area_and_the_lane(self):
        self.assertIn('const INFERRED = ["in_transit_oriented_area", "toa_tier", "context.lane_behind"];', self.a)
        self.assertIn("Read from the site", self.a)
        self.assertIn("data-ask", self.a)      # each can be changed, which asks it as a question
        # the inference itself is the lookup's, never the page's
        self.assertNotIn("800", self.a)

    def test_the_plan_runs_to_the_edges_of_the_page(self):
        self.assertIn("box.dataset.bleed", self.a)
        self.assertIn('.arch-paper[data-bleed="1"] .arch-fig svg { overflow: visible; }', read("app.css"))


class TheReadInFiveParts(unittest.TestCase):
    """8 Dec 2026, Kai: "Redesign the Results viewer ... 01. Summary, 2 Site plan 3. Drawings 4. Area Schedule 5. Ledger"."""

    def test_the_architects_panels(self):
        memo = read("memo/memo.js")
        arch = memo.split("if (archFirst) parts.push(")[1].split("else parts.push(")[0]
        import re
        ids = re.findall(r'id="panel-([a-z]+)"', arch)
        self.assertEqual(ids, ["summary", "comparison", "siteplan", "drawings", "areas", "ledger"])
        # nothing the other layouts show is dropped: the clauses, the inputs and the sources stand with the ledger
        for part in ("renderClauses(", "guidelinesHtml(run)", "rest.slice(1)"):
            self.assertIn(part, arch)

    def test_the_summary_is_the_build_then_allowed_then_to_resolve(self):
        r = read("memo/architect-read.js")
        body = r.split("export function archSummaryHtml")[1].split("export function")[0]
        self.assertLess(body.index("buildHtml("), body.index("answerAllowed("))
        self.assertLess(body.index("answerAllowed("), body.index("answerUnsure("))
        self.assertIn("What should be resolved?", body)
        self.assertNotIn("answerMoney", r)
        self.assertNotIn("answerFunders", r)
        # a rezoning: the zoning before and after are two readings by the engine
        self.assertIn('"/api/read-site"', r)
        self.assertIn("Current zoning", r)
        self.assertIn("Zoning proposed", r)

    def test_one_drawing_at_a_time(self):
        r = read("memo/architect-read.js")
        for k in ("layout", "axon", "section"):
            self.assertIn(f'["{k}"', r)
        self.assertIn('data-fig="section"', read("figures/cards.js"))
        self.assertIn('data-sheet="site"', read("figures/cards.js"))
