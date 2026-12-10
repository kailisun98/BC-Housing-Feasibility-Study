"""A stepped three-storey building in the architect's flow (9 Dec 2026, Kai, of its Plans by program sheet: "there are
some things overlayed. Also why are there four stairs... this is not needed or correct. There is also so much
unutilized space on level 4 which is not laying out the 14 homes that is shown on the starting size").

Three defects, on an invented lot 37.2 m along its street and 15.2 m deep, a cross street on the right:
- the block editor's check sent the stepped plan's blocks back, and `massing.build` dropped the step-back for an
  option with blocks, so the plate shrank to the floor area over the storeys under blocks drawn on the whole plate;
- a building that wants no elevator (three storeys) kept the 7.4 m core between its two end stairs, four stairs a
  floor, and the stepped top had a core of its own that stood on no stair below;
- the start counted the homes on the schedule's yards with no step-back, so it promised homes the plans never placed.
"""

import re
import unittest
from datetime import date

from ffm import layout, limits, massing, suggest
from ffm.engine import evaluate

ON = date(2026, 12, 9)
LOT = {"id": "stepped-lot", "address": "100 Test St", "zoning_district": "R3-1", "municipality": "Vancouver", "site_area_m2": 565.4,
       "frontage_m": 37.2, "depth_m": 15.2, "front_street": "Test St",
       "osm": {"frame": {"x_axis_bearing_deg": 0.0, "front_street": "Test St", "snapped_m": {"cross_street": {"side": "right", "name": "Cross St"}}}}}
YARDS = {"front": 1.9, "rear": 1.51, "side": 1.7}
UNITS = {"studio": 6, "one_bed": 4, "two_bed": 3, "three_bed_plus": 1}


def design():
    return suggest.read_design(LOT, ON, {"tenure": "secured_market_rental", "storeys": 3, "setbacks_m": YARDS})["design"]


def run(opt):
    led = evaluate(LOT, opt, ON)
    m = massing.build(LOT, opt, led)
    return led, m, layout.solve(LOT, opt, led, m)


def cores(fl):
    return [(z["x"], z["y"], z["w"], z["d"]) for z in fl["zones"] if z["block"] == "core"]


class TheStepStaysWithBlocks(unittest.TestCase):
    def test_a_check_with_the_stepped_plans_blocks_keeps_the_plate(self):
        opt = dict(design()["option"], construction_type="mass_timber", units=dict(UNITS))
        self.assertTrue(opt.get("top_steps_back"))
        led, m, L = run(opt)
        self.assertEqual(L["plate"]["width_m"], 33.8)
        self.assertIn("upper", L["plate"])
        # the block editor's check: the same option with the plan's blocks in it
        edited = dict(opt, layout={"zones": layout.zones_of(L)})
        led2, m2, L2 = run(edited)
        pm = next(x for x in m2["masses"] if x["name"] == "proposed")
        self.assertEqual(pm["plate_width_m"], 33.8)
        self.assertIsNotNone(pm.get("upper"))
        self.assertEqual([g for g in L2.get("geometry") or [] if g.get("kind") == "outside"], [])
        # and reads the top's exits on the top's own plate, as the solver did: one exit for a top under 150 m²
        self.assertEqual([f["status"] for f in L2["egress"]["floors"]], [f["status"] for f in L["egress"]["floors"]])
        self.assertEqual(L2["egress"]["status"], "pass")
        self.assertEqual(L2["egress"]["floors"][-1]["exits_required"], 1)


class StairsWhereTheyAreNeeded(unittest.TestCase):
    def test_a_walk_up_height_slab_has_its_two_end_stairs_and_no_core_between(self):
        opt = dict(design()["option"], construction_type="mass_timber", units=dict(UNITS))
        opt.pop("top_steps_back")
        _, _, L = run(opt)
        for fl in L["floors"]:
            self.assertEqual(len(cores(fl)), 2, fl["name"])
            self.assertTrue(all(w < 3 for _, _, w, _ in cores(fl)), fl["name"])
        self.assertEqual(L["egress"]["status"], "pass")

    def test_a_building_that_wants_an_elevator_keeps_its_core(self):
        # five storeys want a lift: the core between the end stairs stays, as the committed runs have it
        self.assertGreater(layout.lifts_needed(30, 5)["lifts"], 0)
        opt = dict(design()["option"], construction_type="mass_timber", storeys=5, height_m=16.5, gfa_m2=1990,
                   units={"studio": 10, "one_bed": 8, "two_bed": 6, "three_bed_plus": 2})
        opt.pop("top_steps_back")
        _, _, L = run(opt)
        for fl in L["floors"]:
            self.assertEqual(len(cores(fl)), 3, fl["name"])
            # the elevators' core with an exit stair beside them, three stairs a floor at five storeys (9 Dec 2026: never an
            # elevator between two stairs; later that day, Kai: three stairs for four to six storeys)
            self.assertEqual(sum(1 for z in fl["zones"] if z["block"] == "core" and z.get("stairs") == "beside"), 1, fl["name"])
        # asked for two stairs, the elevators' own core, no stair in it
        _, _, L2 = run(dict(opt, layout={"stairs": "two"}))
        for fl in L2["floors"]:
            self.assertEqual(sum(1 for z in fl["zones"] if z["block"] == "core" and z.get("stairs") == "none"), 1, fl["name"])

    def test_the_stepped_top_takes_the_stair_from_below(self):
        opt = dict(design()["option"], construction_type="mass_timber", units=dict(UNITS))
        _, _, L = run(opt)
        self.assertEqual(L["plate"]["upper"]["cores"], "through")
        below, top = cores(L["floors"][-2]), cores(L["floors"][-1])
        self.assertEqual(len(top), 1)
        self.assertIn(top[0], below)
        self.assertEqual(L["egress"]["floors"][-1]["status"], "pass")
        self.assertFalse(any(w.startswith("A walk-up:") for w in L["warnings"]))
        self.assertTrue(any("runs up into it" in w for w in L["warnings"]))
        # the top's homes are held to their types' least widths, take the strip beside the stair whole rather than leave
        # a sliver spare, and each has a door's width of the landing
        homes = [z for z in L["floors"][-1]["zones"] if z.get("unit")]
        self.assertEqual(len(homes), 2)
        up, stair = L["plate"]["upper"], top[0]
        landing = next(z for z in L["floors"][-1]["zones"] if z["block"] == "corridor")
        for z in homes:
            self.assertGreaterEqual(z["w"], layout.UNIT_MIN_WIDTH_M[z["unit"]] - 0.01)
            self.assertAlmostEqual(z["w"], stair[0] - up["x"], delta=0.02)
            touch = min(z["y"] + z["d"], landing["y"] + landing["d"]) - max(z["y"], landing["y"])
            self.assertAlmostEqual(z["x"] + z["w"], landing["x"], delta=0.02)
            self.assertGreaterEqual(touch, 0.9 - 0.01)


    def test_a_wider_top_holds_a_home_each_side_of_the_landing(self):
        # a top 11 m wide over a stair at its lane-side end: a studio on the street side and one on the lane side, each
        # with a door's width of a landing as wide as the corridor below
        top = {"x": 25.66, "y": 1.82, "w": 10.98, "d": 11.62}
        stair = {"x": 34.44, "y": 8.53, "w": 2.2, "d": 4.91}
        geos = {g["landing"]: g for g in layout._landing_geometries(top, stair)}
        self.assertEqual(set(geos), {"through", "split"})
        landing = next(z for z in geos["split"]["zones"] if z["label"] == "Landing")
        self.assertEqual((landing["y"], landing["d"]), (6.73, 1.8))                  # where the corridor runs below
        homes = [r for r in geos["split"]["runs"] if r.get("max_units")]
        self.assertEqual(sorted(r["side"] for r in homes), ["front", "rear"])
        meet = homes[0]["at"] + homes[0]["depth"] if homes[0]["side"] == "front" else homes[0]["at"]
        self.assertAlmostEqual(meet, landing["y"] + landing["d"] / 2)
        # a stair standing in the middle of the top's depth leads nowhere this plan can draw
        self.assertEqual(layout._landing_geometries(top, dict(stair, y=5.0)), [])


class TheStartCountsWhatThePlansPlace(unittest.TestCase):
    def test_the_homes_asked_for_the_stepped_building_are_the_ones_its_plans_place(self):
        D = design()
        fixed = {"storeys": D["storeys"], "height_m": D["height_m"], "gfa_m2": D["gfa_m2"], "construction_type": "mass_timber",
                 "setbacks_m": D["option"]["setbacks_m"], "top_steps_back": True}
        S = suggest.suggest(LOT, [], ON, "outright", fixed=fixed)
        homes = sum(S["option"]["units"].values())
        # the building stays the stepped apartment building it was asked as, not townhouses for a count under 13
        self.assertEqual((S.get("building_type_suggested") or {}).get("value"), "apartment")
        self.assertTrue(S["option"].get("top_steps_back"))
        opt = {**S["option"], **D["option"], "construction_type": "mass_timber", "building_type": "apartment"}
        _, _, L = run(opt)
        self.assertEqual(L["units_placed"], homes)
        self.assertEqual(L["units_total"], homes)
        self.assertIn("the top stepped back", S["fields"]["units.studio"]["note"])

    def test_the_plate_asks_are_not_figures_to_check(self):
        self.assertEqual(suggest.check_fixed({"storeys": 3, "setbacks_m": {"side": 1.7}, "top_steps_back": True}), {"storeys": 3})

    def test_a_yard_left_at_the_schedules_figure_is_not_called_the_architects(self):
        # the page sends every yard of the design; only the side yard here is the architect's
        D = suggest.read_design(LOT, ON, {"tenure": "secured_market_rental", "storeys": 3, "setbacks_m": {"side": 1.7}})["design"]
        sb = dict(D["option"]["setbacks_m"])
        S = suggest.suggest(LOT, [], ON, "outright", fixed={"storeys": 3, "gfa_m2": D["gfa_m2"], "setbacks_m": sb, "top_steps_back": True})
        self.assertIn("yours", S["fields"]["setbacks_m.side"]["note"])         # 1.7 m against the schedule's 1.8 m
        self.assertNotIn("yours", S["fields"]["setbacks_m.front"]["note"])


class BlocksPastThePlateStayOffTheKey(unittest.TestCase):
    def test_a_block_drawn_past_the_plate_gets_room_on_the_sheet(self):
        opt = dict(design()["option"], construction_type="mass_timber", units=dict(UNITS))
        opt.pop("top_steps_back")
        led, m, L = run(opt)
        plain = layout.svg_plans(L, 0.0)
        zones = layout.zones_of(L)
        moved = zones["1"][0]
        far = dict(moved, x=round(L["plate"]["x"] + L["plate"]["width_m"] + 4.0, 2))        # 4 m past the plate's end
        zones["1"] = [far] + zones["1"][1:]
        _, m2, L2 = run(dict(opt, layout={"zones": zones}))
        self.assertTrue([g for g in L2["geometry"] if g.get("kind") == "outside"])
        svg = layout.svg_plans(L2, 0.0)
        h = lambda s: float(re.search(r'<svg[^>]*height="([\d.]+)"', s).group(1))
        self.assertGreater(h(svg), h(plain))
        # every block drawn stands above the key
        key_y = float(re.search(r'<g transform="translate\(0\.0 ([\d.]+)\)">', svg).group(1))
        plans = svg.split('<g transform="translate(0.0 ')[0]
        bottoms = [float(y) + float(hh) for y, hh in re.findall(r'<rect x="[\d.-]+" y="([\d.-]+)" width="[\d.]+" height="([\d.]+)"', plans)]
        self.assertLess(max(bottoms), key_y - 9)


# The same lot at four storeys (9 Dec 2026, Kai, of the Site plan tab at 906 m² over four storeys: "the plate is incorrect
# now... it is not extending to the end of the lot as it is supposed to", and of the block editor, "it also does not show
# the correct unit counts"). Two whole storeys left 62 m² a storey for the top two, so the step-back was dropped and every
# storey shrank to the floor area over the storeys; the start then kept the floor area's 15 homes while the plans placed 3.
FOUR = {"front": 1.8, "rear": 1.8, "side": 1.8}
MINE = {"studio": 0.5, "one_bed": 0.4, "two_bed": 0.1, "three_bed_plus": 0.0}


def four_storeys():
    return suggest.read_design(LOT, ON, {"tenure": "secured_market_rental", "storeys": 4, "setbacks_m": FOUR})["design"]


class FourStoreysRunToTheLotsEnd(unittest.TestCase):
    def test_one_whole_storey_where_two_would_leave_a_sliver(self):
        self.assertEqual(limits.step_back(906, 384, 4), {"whole": 1, "upper_m2": 174.0})
        self.assertEqual(limits.step_back(906, 384, 3), {"whole": 2, "upper_m2": 138.0}, "a step that works with the most whole storeys keeps them")
        self.assertIsNone(limits.step_back(1530, 384, 4), "the top within 5% of the plate: no step")
        self.assertIsNone(limits.step_back(420, 384, 4), "a sliver over the one whole storey: no step")

    def test_the_lower_storey_fills_the_plate_the_setbacks_leave(self):
        d = four_storeys()
        self.assertIs(d["option"]["top_steps_back"], True)
        self.assertIn("1 of the whole", d["words"])
        _, m, _ = run(dict(d["option"], construction_type="mass_timber"))
        pm = next(x for x in m["masses"] if x["name"] == "proposed")
        self.assertEqual((pm["plate_width_m"], pm["plate_depth_m"]), (33.6, 11.6))
        self.assertEqual(pm["upper"]["from_level"], 1)
        self.assertAlmostEqual(pm["upper"]["x"] + pm["upper"]["w"], pm["footprint"][1][0], delta=0.05, msg="the top stands at the street corner")

    def test_the_stairs_and_the_elevator_run_up_into_a_top_of_two_exits(self):
        d = four_storeys()
        opt = dict(d["option"], construction_type="mass_timber", units={"studio": 5, "one_bed": 4, "two_bed": 4, "three_bed_plus": 1})
        _, m, L = run(opt)
        up = L["plate"]["upper"]
        self.assertGreater(up["w"] * up["d"], 150, "a top that needs two exits")
        self.assertEqual(up["cores"], "through")
        self.assertEqual(L["egress"]["status"], "pass")
        self.assertEqual({f["status"] for f in L["egress"]["floors"]}, {"pass"})
        self.assertEqual(L["egress"]["floors"][-1]["exits_required"], 2)
        top = cores(L["floors"][-1])
        self.assertEqual(len(top), 2)
        for c in top:
            self.assertTrue(up["x"] - 0.05 <= c[0] and c[0] + c[2] <= up["x"] + up["w"] + 0.05, "each of the top's cores stands inside it")
            self.assertIn(c, cores(L["floors"][0]), "and on the ground floor under it")

    def test_the_start_counts_what_the_plans_place(self):
        d = four_storeys()
        o = d["option"]
        fixed = {"storeys": 4, "height_m": d["height_m"], "gfa_m2": d["gfa_m2"], "construction_type": "mass_timber", "setbacks_m": o["setbacks_m"], "top_steps_back": True}
        S = suggest.suggest(LOT, [], ON, "outright", fixed=fixed, mix_shares=dict(MINE))
        n = sum(S["option"]["units"].values())
        self.assertGreater(n, 1, "the search no longer falls to a single studio")
        note = S["fields"]["units.studio"]["note"]
        self.assertIn(f"the plans place {n} on 4 floors of 33.6 × 11.6 m, the top stepped back, so {n} it is", note)
        _, _, L = run(dict(S["option"], **o, construction_type="mass_timber", building_type="apartment"))
        self.assertEqual((L["units_placed"], L["units_total"]), (n, n), "the block editor shows every home of the start placed")
        self.assertEqual(L["egress"]["status"], "pass")


class TheFamilyMinimumsKeepYourShares(unittest.TestCase):
    def test_homes_moved_up_come_from_studios_and_one_bedrooms_alike(self):
        mins = {"studio": 33, "one_bed": 49, "two_bed": 67, "three_bed_plus": 86}
        fam = {"min_two_plus_bed_share": 0.35, "min_three_plus_bed_share": 0.05}
        c, _ = suggest.unit_mix(705, mins, fam, 1.1, dict(MINE))
        self.assertEqual(c, {"studio": 5, "one_bed": 4, "two_bed": 4, "three_bed_plus": 1}, "8 studios and 1 one-bedroom before")
        self.assertGreaterEqual((c["two_bed"] + c["three_bed_plus"]) / sum(c.values()), 0.35)
        # studios only (supportive housing): nothing to move, as before
        c, _ = suggest.unit_mix(705, mins, fam, 1.1, {"studio": 1.0, "one_bed": 0.0, "two_bed": 0.0, "three_bed_plus": 0.0})
        self.assertEqual((c["two_bed"], c["three_bed_plus"]), (0, 0))


if __name__ == "__main__":
    unittest.main()
