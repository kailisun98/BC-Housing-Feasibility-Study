"""ffm.r11, the R1-1 port of Lotwise, checked against Lotwise's own self-test figures (selftest.html) on its synthetic
15.24 x 38.10 m lot (area 580.644 m2)."""

import ast
import json
import sys
import unittest
from pathlib import Path

from ffm import r11

W, D = 15.24, 38.10
ROOT = Path(__file__).resolve().parent.parent


def close(a, b, tol=0.005):
    return abs(a - b) <= tol


class Envelope(unittest.TestCase):
    def test_evaluate_ok(self):
        ev = r11.evaluate(W, D)
        self.assertEqual(ev["status"], "ok")
        self.assertTrue(close(ev["area"], 580.644, 1e-6))
        self.assertEqual(ev["band"]["max_units"], 6)
        self.assertTrue(close(ev["env_width"], 12.84))
        self.assertTrue(close(ev["env_depth"], 19.8))
        self.assertEqual(ev["depth_controlled_by"], "max building depth")
        env = ev["env"]
        self.assertTrue(close(env["x"], 1.2) and close(env["x"] + env["w"], 14.04))
        self.assertTrue(close(env["y"], 4.9) and close(env["y"] + env["d"], 24.7))
        self.assertTrue(ev["three_unit_excluded"])
        self.assertEqual(ev["setbacks"], {"front": 4.9, "rear": 10.7, "side": 1.2})
        self.assertEqual((ev["height"], ev["storeys"]), (11.5, 3))

    def test_not_permitted(self):
        ev = r11.evaluate(9.0, 30.0)
        self.assertEqual(ev["status"], "not_permitted")
        self.assertEqual(ev["controlling"], "site area AND frontage")
        self.assertEqual(r11.evaluate(9.5, 40.0)["controlling"], "frontage")
        self.assertIn("NOT permitted", ev["reason"])

    def test_depth_fail_and_given_area(self):
        self.assertEqual(r11.evaluate(15.24, 30.0)["status"], "depth_fail")
        ev = r11.evaluate(15.24, 38.10, area_m2=500.0)
        self.assertEqual(ev["band"]["max_units"], 5)
        self.assertEqual(ev["area"], 500.0)


class Forms(unittest.TestCase):
    def setUp(self):
        self.ev = r11.evaluate(W, D)

    def test_courtyard(self):
        fc = r11.form_scheme(self.ev, "courtyard")
        self.assertEqual(fc["status"], "ok")
        by = {b["key"]: b for b in fc["buildings"]}
        self.assertTrue(close(by["rear"]["depth_m"], 7.5))
        self.assertTrue(close(by["front"]["depth_m"], 18.7))
        self.assertTrue(close(fc["gaps"][0]["value_m"], 6.1))
        self.assertEqual((by["rear"]["height_m"], by["rear"]["storeys"]), (8.5, 2))
        self.assertTrue(close(by["rear"]["y"], 29.7) and close(by["front"]["y"], 4.9))
        rows = r11.form_rows(fc, self.ev)
        self.assertTrue(any("FSR 1.57" in r[1] for r in rows), rows)

    def test_courtyard_refused_on_32m(self):
        self.assertEqual(r11.form_scheme(r11.evaluate(W, 32.0), "courtyard")["status"], "not_permitted")

    def test_side_by_side(self):
        fss = r11.form_scheme(self.ev, "side_by_side")
        self.assertEqual(fss["status"], "ok")
        self.assertTrue(all(close(b["width_m"], 5.22) for b in fss["buildings"]))
        self.assertTrue(close(fss["gaps"][0]["value_m"], 2.4))

    def test_single_is_ok(self):
        f = r11.form_scheme(self.ev, "single")
        self.assertEqual((f["status"], f["dims_like"]), ("ok", "single"))


class Units(unittest.TestCase):
    def setUp(self):
        self.ev = r11.evaluate(W, D)
        self.sf = r11.form_scheme(self.ev, "single")

    def test_max_and_family(self):
        self.assertEqual(r11.max_units(self.ev, "other")["value"], 6)
        self.assertEqual(r11.max_units(self.ev, "rental")["value"], 8)
        self.assertEqual(r11.family_min(8, "rental"), 3)
        self.assertEqual(r11.family_min(6, "other"), 3)

    def test_achievable_rental(self):
        ach = [a["total"] for a in r11.achievable(self.sf, self.ev, {"tenure": "rental"})]
        for n in (1, 4, 6, 8):
            self.assertIn(n, ach)
        self.assertTrue(all(n <= 8 for n in ach))

    def test_six_strata(self):
        u6 = r11.configure(self.sf, self.ev, {"tenure": "other", "units": 6})
        b = u6["blocks"][0]
        self.assertTrue(u6["ok"], u6["checks"])
        self.assertEqual(u6["units"], 6)
        self.assertEqual(b["layout"], "stacked")
        self.assertEqual(len(b["floors"]), 3)
        self.assertEqual(len(b["floors"][0]["units"]), 2)
        self.assertTrue(close(b["depth_m"], 15.07, 0.02))
        self.assertEqual(b["trimmed_from_m"], 19.8)
        self.assertTrue(close(b["d"], b["depth_m"], 1e-9) and close(b["y"], 4.9))
        self.assertGreaterEqual(sum(1 for u in b["unit_list"] if u["beds"] >= 2), 3)
        self.assertTrue(any("trimmed" in n for n in u6["notes"]))
        self.assertTrue(any("not from drawn rooms" in n for n in u6["notes"]))

    def test_eight_rental(self):
        u8 = r11.configure(self.sf, self.ev, {"tenure": "rental", "units": 8})
        self.assertTrue(u8["ok"])
        self.assertEqual(u8["units"], 8)
        self.assertEqual(u8["blocks"][0]["layout"], "flats_over")
        self.assertEqual(len(u8["blocks"][0]["floors"][0]["units"]), 4)
        self.assertTrue(all(c["ok"] for c in u8["checks"]))
        self.assertFalse(u8["mix"]["custom"])
        self.assertEqual(sum(u8["mix"][k] for k in ("b3", "b2", "b1", "b0")), 8)

    def test_eight_under_strata(self):
        u = r11.configure(self.sf, self.ev, {"tenure": "other", "units": 8})
        self.assertEqual(u["units"], 6)
        self.assertTrue(any("cannot be laid out" in n for n in u["notes"]))

    def test_grocery(self):
        ug = r11.configure(self.sf, self.ev, {"tenure": "other", "units": 5, "ground": "grocery"})
        self.assertEqual(ug["units"], 5)
        self.assertTrue(any(u.get("kind") == "shop" for u in ug["blocks"][0]["unit_list"]))
        self.assertEqual(ug["blocks"][0]["floors"][0]["units"].index("G"), 0)

    def test_mix(self):
        m = r11.configure(self.sf, self.ev, {"tenure": "rental", "units": 8, "mix": {"b3": 0, "b2": 2, "b0": 2}})["mix"]
        self.assertTrue(m["custom"])
        self.assertEqual((m["b3"], m["b2"], m["b1"], m["b0"]), (0, 2, 4, 2))
        self.assertEqual((m["limits"]["max3"], m["limits"]["max2"]), (0, 4))
        o = r11.configure(self.sf, self.ev, {"tenure": "rental", "units": 8, "mix": {"b3": 0, "b2": 2, "b0": 2}})
        self.assertTrue(all(u["levels"] == 1 for u in o["blocks"][0]["unit_list"] if u["beds"] == 0))

    def test_core(self):
        o = r11.configure(self.sf, self.ev, {"tenure": "rental", "units": 8, "access": "core"})
        b = o["blocks"][0]
        self.assertTrue(b["core"])
        self.assertTrue(all(f.get("core") for f in b["floors"]))
        c = b["floors"][0]["core"]
        self.assertTrue(close(c["a1"] - c["a0"], 2.4 / 12.84, 1e-9))

    def test_stairs(self):
        self.assertEqual(r11.core_stair_len(11.5 / 3), 5.94)
        self.assertEqual(r11.stair_length(11.5 / 3), 5.1)


class Read(unittest.TestCase):
    def test_read_shape(self):
        r = r11.read(W, D, opts={"tenure": "rental", "units": 8})
        self.assertEqual(set(r), {"ev", "form", "option", "stats", "choices", "rules"})
        self.assertEqual(r["option"]["units"], 8)
        ch = r["choices"]
        self.assertEqual([s["status"] for s in ch["schemes"]], ["ok", "ok", "ok"])
        self.assertEqual([t["max_units"] for t in ch["tenures"]], [6, 8])
        self.assertTrue(next(a for a in ch["access"] if a["key"] == "core")["offered"])
        self.assertIn(8, ch["dwellings"])
        self.assertEqual(ch["mix_limits"]["max2"], 4)
        st = r["stats"]
        self.assertTrue(close(st["fsr"], 1.0, 0.02))
        fam = next(x for x in st["rows"] if x["figure"].startswith("Family units"))
        self.assertIn("minimum 3", fam["value"])
        self.assertTrue(any(x["clause"] == "3.1.2.9; measured per 4.2.3 (front to rear exterior wall, balconies/porches excluded). Corner relaxation 3.1.2.12 EXCLUDED" for x in r["rules"]))

    def test_not_ok_lot(self):
        r = r11.read(8.0, 30.0)
        self.assertEqual(r["ev"]["status"], "not_permitted")
        self.assertEqual(r["choices"]["schemes"], [])
        self.assertTrue(r["reason"])

    def test_deterministic(self):
        a = json.dumps(r11.read(W, D, opts={"scheme": "courtyard", "tenure": "rental"}), sort_keys=True, default=str)
        b = json.dumps(r11.read(W, D, opts={"scheme": "courtyard", "tenure": "rental"}), sort_keys=True, default=str)
        self.assertEqual(a, b)

    def test_nonsense_opts(self):
        for opts in ({"scheme": "tower", "tenure": 3, "ground": [], "access": "lift", "units": "many", "mix": "x",
                      "courtyard_m": -4, "rear_depth_m": "deep", "fsr_fit": "no"},
                     {"units": True, "mix": {"b3": "a", "b2": None}}, "garbage", None):
            r = r11.read(W, D, opts=opts)
            self.assertEqual(r["form"]["scheme"], "single")
        r11.read("wide", None)

    def test_stdlib_only(self):
        tree = ast.parse((ROOT / "ffm" / "r11.py").read_text(encoding="utf-8"))
        names = set()
        for node in ast.walk(tree):
            if isinstance(node, ast.Import):
                names.update(a.name.split(".")[0] for a in node.names)
            elif isinstance(node, ast.ImportFrom) and node.level == 0:
                names.add(node.module.split(".")[0])
        std = set(sys.stdlib_module_names) | {"__future__"}
        self.assertTrue(names <= std, names - std)


if __name__ == "__main__":
    unittest.main()
