"""Wish list piece 7, the building model (5 Dec 2026, Kai: "construction type (wood frame, mass timber, concrete) sets
storeys allowed, floor-to-floor and the core, with no cost change (the memo says the type is not costed); a height per
storey; four-bedroom homes").

`bc.code_basis` holds the types in a version of 5 Dec 2026 (placeholders, `verified: false`); the check reads
`option.construction_type`, the massing and the layout take its floor to floor and core bay, the suggestion its floor to
floor and storey limit. `option.storey_heights_m` gives a storey its own height. `units.four_bed` is a unit type of its
own at BC Housing's 112 m²."""

import copy
import json
import re
import unittest
from datetime import date
from pathlib import Path

from ffm import layout, massing, proforma, suggest
from ffm.engine import evaluate, load_json

ROOT = Path(__file__).resolve().parents[1]
UI = ROOT / "ffm" / "ui"
SITE = load_json(ROOT / "sites" / "998-e-19th-ave.json")
OPTION = load_json(ROOT / "options" / "998-e-19th-ave-as-approved.json")
ON = date(2026, 12, 5)
BEFORE = date(2026, 12, 4)


def opt(**kw):
    o = copy.deepcopy(OPTION)
    o.pop("floor_to_floor_m", None)
    o.update(kw)
    return o


def code_basis(L):
    return next(r for r in L["results"] if r["rule_id"] == "bc.code_basis")


def proposed(m):
    return next(x for x in m["masses"] if x["name"] == "proposed")


def rule_types():
    rules = json.loads((ROOT / "rules" / "d_design_standards.json").read_text(encoding="utf-8"))["rules"]
    v = next(r for r in rules if r["id"] == "bc.code_basis")["versions"][-1]
    return v


class ConstructionType(unittest.TestCase):
    def test_the_version_is_dated_and_declared_a_placeholder(self):
        v = rule_types()
        self.assertEqual(v["effective_from"], "2026-12-05")
        self.assertFalse(v["source"]["verified"])
        self.assertEqual(list(v["params"]["construction_types"]), ["wood_frame", "mass_timber", "concrete"])
        self.assertIn("not costed", v["params"]["construction_types_note"])

    def test_each_type_sets_the_floor_to_floor_and_the_core(self):
        for key, f2f, bay in (("wood_frame", 3.0, 7.0), ("mass_timber", 3.3, 7.4), ("concrete", 2.9, 7.4)):
            o = opt(construction_type=key)
            L = evaluate(SITE, o, ON)
            r = code_basis(L)
            self.assertEqual(r["status"], "info")
            self.assertEqual((r["values"]["construction_type"], r["values"]["floor_to_floor_m"], r["values"]["costed"]), (key, f2f, False))
            self.assertIn("The type is not costed", r["finding"])
            pm = proposed(massing.build(SITE, o, L))
            self.assertEqual((pm["floor_to_floor_m"], pm["construction_type"], pm["core_bay_m"]), (f2f, key, bay))
            lay = layout.solve(SITE, o, L, massing.build(SITE, o, L))
            self.assertEqual((lay["plate"]["construction_type"], lay["plate"]["core_bay_m"]), (key, bay))

    def test_the_options_own_floor_to_floor_stands_over_the_types(self):
        o = opt(construction_type="concrete", floor_to_floor_m=3.15)
        L = evaluate(SITE, o, ON)
        self.assertEqual(proposed(massing.build(SITE, o, L))["floor_to_floor_m"], 3.15)

    def test_more_storeys_than_the_type_allows_is_a_condition_for_the_architect(self):
        r = code_basis(evaluate(SITE, opt(construction_type="wood_frame", storeys=8), ON))
        self.assertEqual(r["status"], "conditional")
        self.assertEqual(r["action"], "Architect: build it in mass timber or concrete, or plan at most 6 storeys.")
        self.assertEqual(code_basis(evaluate(SITE, opt(construction_type="concrete", storeys=30), ON))["status"], "info", "concrete has no limit from the type")

    def test_no_type_or_an_unknown_one_reads_as_before(self):
        r = code_basis(evaluate(SITE, opt(), ON))
        self.assertIn("No construction type is chosen", r["finding"])
        self.assertNotIn("construction_type", r["values"])
        r = code_basis(evaluate(SITE, opt(construction_type="steel"), ON))
        self.assertIn("(steel) the rules do not hold", r["finding"])
        # a run before the version reads the old finding, type or not
        old = code_basis(evaluate(SITE, opt(construction_type="mass_timber"), BEFORE))
        self.assertNotIn("construction_type", old["values"])
        self.assertTrue(old["finding"].endswith("seismic changes apply to permits from 2026-09-15."))
        self.assertEqual(proposed(massing.build(SITE, opt(construction_type="mass_timber"), evaluate(SITE, opt(construction_type="mass_timber"), BEFORE)))["floor_to_floor_m"], 3.0)

    def test_the_type_does_not_change_the_cost(self):
        o0, o1 = opt(floor_to_floor_m=3.0), opt(floor_to_floor_m=3.0, construction_type="concrete")
        p0 = proforma.build(SITE, o0, evaluate(SITE, o0, ON))
        p1 = proforma.build(SITE, o1, evaluate(SITE, o1, ON))
        self.assertEqual(p0["capital"]["total"], p1["capital"]["total"])

    def test_the_suggestion_takes_the_types_floor_to_floor_and_limit(self):
        got = {}
        for ct in (None, "wood_frame", "mass_timber", "concrete"):
            s = suggest.suggest(SITE, [], ON, "funder-ready", fixed={"construction_type": ct} if ct else None)
            got[ct] = (s["option"]["storeys"], s["option"]["floor_to_floor_m"], s["option"].get("construction_type"))
        self.assertEqual(got[None], (6, 3.3, None))
        self.assertEqual(got["wood_frame"], (6, 3.0, "wood_frame"))
        self.assertEqual(got["mass_timber"], (6, 3.3, "mass_timber"))
        self.assertEqual(got["concrete"], (7, 2.9, "concrete"), "concrete: no cap, 2.9 m storeys inside the 21.3 m benchmark")
        s = suggest.suggest(SITE, [], ON, "funder-ready", fixed={"construction_type": "concrete"})
        self.assertEqual(s["fields"]["floor_to_floor_m"]["rule_id"], "bc.code_basis")
        self.assertIn("Built in concrete", s["option"]["notes"])


class StoreyHeights(unittest.TestCase):
    def test_each_storey_at_its_own_height(self):
        o = opt(storey_heights_m=[4.5, None, 3.6])
        L = evaluate(SITE, o, ON)
        m = massing.build(SITE, o, L)
        pm = proposed(m)
        self.assertEqual(pm["storey_heights_m"], [4.5, 3.0, 3.6, 3.0, 3.0, 3.0])
        self.assertEqual(pm["level_z_m"], [0.0, 4.5, 7.5, 11.1, 14.1, 17.1])
        lay = layout.solve(SITE, o, L, m)
        self.assertEqual([f["z"] for f in lay["floors"]], pm["level_z_m"])
        self.assertEqual(lay["plate"]["storey_heights_m"], pm["storey_heights_m"])
        self.assertIn("storeys at their own heights (4.5 + 3.0 + 3.6", layout.svg_elevations(lay, m))

    def test_out_of_range_and_blank_heights_keep_the_typical(self):
        self.assertEqual(layout.storey_heights({"storey_heights_m": [None, 1.5, "x", 9, True, 3.2]}, 6, 3.0), [3.0, 3.0, 3.0, 3.0, 3.0, 3.2])
        self.assertFalse(layout.own_storey_heights({"storey_heights_m": [4.5]}, 6), "a ground floor alone is the ground floor height's")
        self.assertEqual(layout.storey_heights({"storey_heights_m": [4.5]}, 3, 3.0), [4.5, 3.0, 3.0])
        self.assertEqual(layout._floor_z({"ground_floor_height_m": 4.5}, 2, 3.0), 7.5, "the ground floor height reads as before")

    def test_no_heights_is_the_mass_as_before(self):
        o = opt(floor_to_floor_m=3.3)
        pm = proposed(massing.build(SITE, o, evaluate(SITE, o, ON)))
        self.assertNotIn("storey_heights_m", pm)
        self.assertEqual(pm["level_z_m"], [0.0, 3.3, 6.6, 9.9, 13.2, 16.5])


class FourBedroomHomes(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.o = opt(units={**OPTION["units"], "four_bed": 4})
        cls.L = evaluate(SITE, cls.o, ON)
        cls.m = massing.build(SITE, cls.o, cls.L)
        cls.lay = layout.solve(SITE, cls.o, cls.L, cls.m)

    def test_sized_at_bc_housings_112(self):
        b = next(x for x in layout.blocks(self.o, self.L)["blocks"] if x["key"] == "four_bed")
        self.assertEqual((b["count"], b["net_m2_each"], b["label"]), (4, 123.2, "Four-bedroom"))

    def test_placed_and_counted_as_family_homes(self):
        placed = sum(1 for f in self.lay["floors"] for z in f["zones"] if z.get("unit") == "four_bed")
        self.assertEqual(placed, 4)
        fam = next(r for r in self.L["results"] if r["check"] == "family_unit_share" and r["status"] != "not_applicable")
        base = next(r for r in evaluate(SITE, opt(), ON)["results"] if r["rule_id"] == fam["rule_id"])
        self.assertEqual(fam["values"]["three_plus_bed_units"], base["values"]["three_plus_bed_units"] + 4)
        self.assertEqual(fam["values"]["two_plus_bed_units"], base["values"]["two_plus_bed_units"] + 4)

    def test_priced_at_the_three_bedroom_rents_and_said(self):
        pf = proforma.build(SITE, self.o, self.L, self.m, self.lay)
        self.assertTrue(any("four-bedroom homes priced at the three-bedroom-or-more rents" in (ln.get("note") or "") for ln in pf["lines"]))

    def test_an_option_without_them_carries_nothing_new(self):
        ua = next(r for r in evaluate(SITE, opt(), ON)["results"] if r["rule_id"] == "bch.design_guidelines.unit_areas")
        self.assertNotIn("four_bed_net_area_m2", ua["values"])

    def test_a_manager_may_type_them_the_suggestion_never_derives_them(self):
        s = suggest.suggest(SITE, [], ON, "funder-ready", fixed={"units": {"two_bed": 10, "four_bed": 3}})
        self.assertEqual(s["option"]["units"]["four_bed"], 3)
        self.assertNotIn("four_bed", suggest.suggest(SITE, [], ON, "funder-ready")["option"]["units"])
        with self.assertRaises(ValueError):
            suggest.check_fixed({"units": {"five_bed": 1}})


class ThePage(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.fields = (UI / "fields.js").read_text(encoding="utf-8")

    def test_the_types_are_the_rules(self):
        m = re.search(r"export const CONSTRUCTION_TYPES = (\[.*?\]);\n", self.fields)
        page = json.loads(m.group(1))
        types = rule_types()["params"]["construction_types"]
        self.assertEqual(page, [[k, t["label"], t["max_storeys"], t["floor_to_floor_m"]] for k, t in types.items()])

    def test_the_questions_and_inputs(self):
        for piece in ('key: "construction_type"', 'q: "Built in what?"', 'key: "storey_heights_m"', 'type: "heights"', 'key: "units.four_bed"'):
            self.assertIn(piece, self.fields)
        files = (UI / "files.js").read_text(encoding="utf-8")
        self.assertIn('key === "construction_type"', files)
        self.assertIn("state.option.floor_to_floor_m = t[3]", files)
        sched = (UI / "schedule.js").read_text(encoding="utf-8")
        self.assertIn("export function parseHeights", sched)
        self.assertIn('"construction_type"]) {', (UI / "guide.js").read_text(encoding="utf-8"))

    def test_the_tones_are_the_layouts(self):
        common = (UI / "figures" / "common.js").read_text(encoding="utf-8")
        self.assertIn(f'four_bed: "{layout.TONES["four_bed"]}"', common)
        for f in ("editors/blocks.js", "figures/cards.js"):
            self.assertIn(f'four_bed: "{layout.TONES["four_bed"]}"', (UI / f).read_text(encoding="utf-8"))

    def test_the_section_reads_the_levels(self):
        sec = (UI / "figures" / "section.js").read_text(encoding="utf-8")
        self.assertIn("export function storeyZs", sec)
        self.assertIn("zs: storeyZs(p)", (UI / "figures" / "fig3d.js").read_text(encoding="utf-8"))


if __name__ == "__main__":
    unittest.main()
