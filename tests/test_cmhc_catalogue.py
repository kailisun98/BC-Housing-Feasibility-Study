"""ffm.cmhc_catalogue, the port of Lotwise's CMHC catalogue fits (web/cmhc.js), checked against Lotwise's own
self-test figures (selftest.html, "cmhc:" checks) on its synthetic 15.24 x 38.10 m lot, and on three more lots whose
figures are worked by hand from cmhc.js's rules (Lotwise's self-test covers only its synthetic lot): a 33 ft lot,
a 50 x 110 ft lot and a 66 ft lot. Then the join: the architect's design read (limits.r11_design), the run, the
massing and the plans of a catalogue design, and the page."""
from __future__ import annotations

import unittest
from datetime import date
from pathlib import Path

from ffm import cmhc_catalogue as C
from ffm import layout, limits, massing, r11, suggest
from ffm.engine import evaluate

ROOT = Path(__file__).resolve().parents[1]
ON = date(2026, 12, 8)
SITE = {"id": "r11-lot", "address": "1560 Test St", "zoning_district": "R1-1", "municipality": "Vancouver",
        "frontage_m": 15.24, "depth_m": 38.10, "site_area_m2": 580.6, "context": {"lane_behind": True}}


def close(a, b, tol=0.005):
    return abs(a - b) <= tol


def by_key(frontage, depth):
    ev = r11.evaluate(frontage, depth)
    return ev, {o["key"]: o for o in C.fits(ev)["options"]}, C.fits(ev)["options"]


class TheCatalogue(unittest.TestCase):
    def test_seven_designs_cited(self):
        self.assertEqual(len(C.DESIGNS), 7)
        self.assertEqual(C.SOURCE["accessed"], "2026-09-28")
        self.assertTrue(C.SOURCE["url"].startswith("https://www.housingcatalogue.cmhc-schl.gc.ca/"))
        self.assertIn("not for permit", C.SOURCE["note"])
        for d in C.DESIGNS:
            self.assertTrue(C.url(d).startswith(C.BASE_URL), d["key"])
            for part in ([d["front"], d["rear"]] if d["role"] == "courtyard" else [d]):
                keys = {u["key"] for u in part["unit_list"]}
                self.assertTrue(all(k in keys for f in part["floors"] for k in f["units"]), d["key"])
                self.assertGreaterEqual(len(part["floors"]), part["storeys"], d["key"])
            if d["role"] != "courtyard":
                self.assertEqual(d["units"], len(d["unit_list"]), d["key"])
        six = C.design("courtyard_sixplex")
        self.assertEqual(six["units"], len(six["front"]["unit_list"]) + len(six["rear"]["unit_list"]))

    def test_no_envelope_no_options(self):
        self.assertEqual(C.fits(r11.evaluate(9.0, 30.0))["options"], [])
        self.assertIsNone(C.fits(None)["site"])


class LotwisesOwnLot(unittest.TestCase):
    """selftest.html: envelope 12.84 x 19.80, band 6, site depth 38.10, area 580.6."""

    def setUp(self):
        self.ev, self.by, self.options = by_key(15.24, 38.10)

    def test_the_five_designs_fit(self):
        for k in ("fourplex_01", "fourplex_02", "duplex", "rowhouse", "courtyard_sixplex"):
            self.assertTrue(self.by[k]["ok"], (k, self.by[k]["reason"]))

    def test_an_accessory_unit_behind(self):
        f1 = self.by["fourplex_01+adu_02"]
        self.assertFalse(f1["ok"])
        self.assertIn("front + courtyard + rear", f1["reason"])
        self.assertIn("= 39.90 m of 38.10 m", f1["reason"])
        d2 = self.by["duplex+adu_02"]
        self.assertTrue(d2["ok"])
        self.assertTrue(any(c["name"] == "front + courtyard + rear" and "= 37.50 m" in c["detail"] for c in d2["checks"]))

    def test_what_is_not_offered(self):
        self.assertNotIn("rowhouse_x3", self.by)        # 17.1 m in a 12.84 m envelope
        self.assertNotIn("adu_01", self.by)             # no accessory unit alone
        self.assertFalse(any(o["kind"] == "side_by_side" for o in self.options))

    def test_fitting_first_most_homes_first(self):
        self.assertTrue(self.options[0]["ok"])
        self.assertEqual(self.options[0]["units"], 6)
        self.assertEqual(self.options[0]["key"], "courtyard_sixplex")
        self.assertTrue(all(self.options[i - 1]["ok"] >= o["ok"] for i, o in enumerate(self.options) if i))
        self.assertEqual(sum(o["ok"] for o in self.options), 9)
        self.assertEqual(len(self.options), 13)

    def test_the_sixplex_placed(self):
        f6 = C.form(self.ev, self.by["courtyard_sixplex"])
        front, rear = f6["buildings"]
        self.assertEqual(f6["status"], "ok")
        self.assertTrue(close(front["width_m"], 12.5) and close(front["depth_m"], 11.1))
        self.assertTrue(close(rear["width_m"], 12.2) and close(rear["depth_m"], 7.7))
        self.assertTrue(close(front["y"], 4.9))                        # on the front yard line
        self.assertTrue(close(rear["y"] + rear["d"], 38.10 - 0.9))     # 0.9 m off the lane
        g = next(g for g in f6["gaps"] if g["kind"] == "courtyard")
        self.assertGreaterEqual(g["value_m"], 6.1 - 1e-6)
        self.assertTrue(close(g["value_m"], 13.5))

    def test_a_single_block_centred(self):
        f4 = C.form(self.ev, self.by["fourplex_01"])
        b = f4["buildings"][0]
        self.assertTrue(close(b["width_m"], 6.8) and close(b["depth_m"], 19.8))
        self.assertTrue(close(b["x"] + b["w"] / 2, 15.24 / 2, 0.01))

    def test_the_mix_and_the_cells(self):
        six, f2 = self.by["courtyard_sixplex"], self.by["fourplex_02"]
        self.assertEqual(C.unit_mix(six), "2 x 1-bed, 2 x 2-bed, 2 x 3-bed")
        cells = lambda o: [c for b in o["blocks"] for f in b["floors"] for c in C.unit_cells(f["units"], f["split"], f.get("cols"))]
        self.assertEqual(len(cells(six)), 10)      # 3 floors x 2 + 2 floors x 2
        c2 = cells(f2)
        self.assertEqual(len(c2), 12)
        self.assertTrue(close(11.3 * (c2[0]["a1"] - c2[0]["a0"]) * 19.3 * (c2[0]["b1"] - c2[0]["b0"]), 5.65 * 9.65, 0.3))

    def test_fourplex_01_areas(self):
        a = C.unit_areas(self.by["fourplex_01"]["blocks"][0])
        self.assertTrue(close(a["U1"], 134.1 / 2, 0.1))
        self.assertTrue(close(a["U3"], 134.1, 0.1))
        self.assertEqual(len(self.by["fourplex_01"]["blocks"][0]["unit_list"]), 4)


class OtherLots(unittest.TestCase):
    """Worked by hand from cmhc.js: the envelope, the courtyard depth string and the band and FSR checks."""

    def test_a_33_ft_lot(self):
        # 10.06 x 36.6 m, 368.2 m2: band 4, envelope 7.66 x 19.80
        ev, by, options = by_key(10.06, 36.6)
        self.assertEqual([o["key"] for o in options if o["ok"]], ["duplex"])
        f1 = by["fourplex_01"]
        self.assertEqual([c["name"] for c in f1["checks"] if not c["ok"]], ["floor area"])
        self.assertIn("FSR 1.02", f1["reason"])
        self.assertIn("building width: 11.30 m in a 7.66 m envelope", by["fourplex_02"]["reason"])
        self.assertIn("6 units; this site's band allows up to 4", by["courtyard_sixplex"]["reason"])
        self.assertIn("= 37.50 m of 36.60 m", by["duplex+adu_02"]["reason"])
        self.assertNotIn("fourplex_02+adu_01", by)      # Fourplex 02 is not in the envelope, so not tried with a unit behind

    def test_a_50_by_110_ft_lot(self):
        # 15.24 x 33.53 m, 511.0 m2: band 5, envelope 12.84 x 17.93 (the rear yard governs)
        ev, by, options = by_key(15.24, 33.53)
        self.assertTrue(close(ev["env_depth"], 17.93))
        self.assertEqual([o["key"] for o in options if o["ok"]], ["rowhouse+adu_02", "rowhouse+adu_01", "duplex", "rowhouse"])
        self.assertIn("= 32.90 m of 33.53 m", next(c["detail"] for c in by["rowhouse+adu_02"]["checks"] if c["name"] == "front + courtyard + rear"))
        six = by["courtyard_sixplex"]
        self.assertEqual(sorted(c["name"] for c in six["checks"] if not c["ok"]), ["floor area", "units"])
        self.assertIn("building depth: 19.80 m in a 17.93 m envelope", by["fourplex_01"]["reason"])
        self.assertNotIn("fourplex_01+adu_01", by)

    def test_a_66_ft_lot(self):
        # 20.12 x 38.10 m, 766.6 m2: band 6, envelope 17.72 x 19.80
        ev, by, options = by_key(20.12, 38.10)
        self.assertTrue(by["rowhouse_x3"]["ok"])
        self.assertTrue(close(by["rowhouse_x3"]["blocks"][0]["width_m"], 17.1))
        self.assertEqual(by["rowhouse_x3"]["units"], 3)
        self.assertNotIn("rowhouse_x4", by)               # 22.8 m
        self.assertEqual(options[0]["key"], "duplex|fourplex_01")
        self.assertEqual(options[0]["units"], 6)
        self.assertTrue(by["duplex|duplex"]["ok"])
        self.assertNotIn("fourplex_01|fourplex_01", by)   # 8 homes on a 6-home band: not listed
        self.assertNotIn("duplex|fourplex_02", by)        # 21.0 m across
        f = C.form(ev, by["duplex|fourplex_01"])
        a, b = f["buildings"]
        self.assertTrue(close(b["x"] - (a["x"] + a["w"]), 2.4))
        self.assertTrue(close((a["x"] + b["x"] + b["w"]) / 2, 20.12 / 2))


def design(ask=None, site=SITE, tenure="secured_market_rental"):
    return suggest.read_design(site, ON, {"tenure": tenure, "r11": ask or {}})["design"]


def run_of(d, site=SITE):
    opt = dict(d["option"], target_programs=[], proponent_type="private", public_funding=False)
    ledger = evaluate(site, opt, ON)
    return opt, ledger, massing.build(site, opt, ledger)


class InFirstRead(unittest.TestCase):
    def test_the_by_law_read_carries_the_catalogue(self):
        cat = design()["r11"]["catalogue"]
        self.assertEqual((cat["fit"], cat["count"], cat["picked"]), (9, 13, None))
        first = cat["options"][0]
        self.assertEqual((first["key"], first["units"], first["homes"]), ("courtyard_sixplex", 6, {"b3": 2, "b2": 2, "b1": 2, "b0": 0}))
        self.assertTrue(all(o["reason"] and o["failing"] for o in cat["options"] if not o["ok"]))
        self.assertEqual(cat["source"]["accessed"], "2026-09-28")

    def test_the_catalogue_asked_draws_the_first_that_fits(self):
        d = design({"scheme": "cmhc"})
        o = d["option"]
        self.assertEqual(o["r11"], {"scheme": "cmhc", "catalogue": "courtyard_sixplex", "tenure": "rental"})
        self.assertEqual((d["gfa_m2"], d["fsr"], d["storeys"], d["height_m"]), (577, 0.99, 3, 11.0))
        self.assertEqual(o["units"], {"studio": 0, "one_bed": 2, "two_bed": 2, "three_bed_plus": 2})
        self.assertEqual(o["massing"]["form"], "courtyard")
        front, rear = o["massing"]["buildings"]
        self.assertEqual((front["w"], front["d"], rear["w"], rear["d"], rear["storeys"], rear.get("at")), (12.5, 11.1, 12.2, 7.7, 2, "rear"))
        self.assertTrue(close(front["dx"], (12.84 - 12.5) / 2))
        self.assertEqual(o["setbacks_m"]["rear"], 0.9)
        self.assertEqual(d["r11"]["catalogue"]["picked"], "courtyard_sixplex")
        self.assertEqual(len(d["r11"]["choices"]["schemes"]), 3)     # the by-law forms are still offered

    def test_a_design_asked_by_name_and_again_from_the_option(self):
        d = design({"scheme": "cmhc", "catalogue": "fourplex_01"})
        self.assertEqual((d["storeys"], d["height_m"], d["gfa_m2"]), (3, 11.0, 374))       # 2.5 storeys: the third in the roof
        self.assertEqual(d["option"]["units"], {"studio": 0, "one_bed": 2, "two_bed": 0, "three_bed_plus": 2})
        self.assertEqual(d["option"]["name"], "CMHC Fourplex 01")
        again = design(d["option"]["r11"])
        self.assertEqual(again["option"]["massing"], d["option"]["massing"])
        rows = {r["figure"]: r for r in d["r11"]["stats"]["rows"]}
        self.assertIn("2.5 storeys", rows["Fourplex 01"]["value"])
        self.assertIn("the catalogue's gross building area", rows["Gross floor area"]["value"])

    def test_a_design_that_does_not_fit_is_not_drawn(self):
        d = design({"scheme": "cmhc", "catalogue": "fourplex_01+adu_02"})
        self.assertEqual(d["option"]["r11"]["catalogue"], "courtyard_sixplex")

    def test_a_lot_no_design_fits(self):
        # 10.0 x 31.0 m: a 4-home band, but an envelope of 7.6 x 15.4 m and no courtyard depth
        d = design({"scheme": "cmhc"}, site={**SITE, "frontage_m": 10.0, "depth_m": 31.0, "site_area_m2": 310.0})
        self.assertIsNone(d["storeys"])
        self.assertEqual(d["reason"], "r11")
        self.assertIn("No catalogue design fits", d["words"])
        self.assertEqual(d["r11"]["catalogue"]["fit"], 0)
        self.assertEqual(len(d["r11"]["choices"]["schemes"]), 3)

    def test_the_run_reads_a_catalogue_courtyard_as_a_courtyard(self):
        opt, ledger, m = run_of(design({"scheme": "cmhc", "catalogue": "duplex+adu_02"}))
        by = {r["rule_id"]: r["status"] for r in ledger["results"]}
        self.assertEqual((by["cov.r1_1.setbacks"], by["cov.r1_1.outright_fsr"], by["cov.r1_1.outright_height"]), ("pass", "pass", "pass"))
        p = next(x for x in m["masses"] if x["name"] == "proposed")
        self.assertEqual(len(p["buildings"]), 2)
        self.assertAlmostEqual(p["gfa_m2"], 366.0, delta=0.1)             # the catalogue's, not the boxes'
        self.assertAlmostEqual(38.10 - p["buildings"][1]["footprint"][2][1], 0.9, delta=0.02)

    def test_the_plans_lay_out_each_buildings_homes(self):
        for key, n in (("duplex+adu_02", 3), ("fourplex_02", 4)):
            opt, ledger, m = run_of(design({"scheme": "cmhc", "catalogue": key}))
            L = layout.solve(SITE, opt, ledger, m)
            blds = L["buildings"]
            self.assertEqual(sum(b["units_placed"] for b in blds), n, key)
            self.assertTrue(all(b["units_total"] == b["units_placed"] for b in blds), key)

    def test_a_deep_floor_is_one_home_behind_another(self):
        b = C.laid_out(r11.evaluate(15.24, 38.10), next(o for o in C.fits(r11.evaluate(15.24, 38.10))["options"] if o["key"] == "fourplex_01"))[0]["blocks"][0]
        ground = limits.r11_cells(b)[0]
        self.assertEqual([(c["key"], c["a0"], c["a1"], c["b0"], c["b1"]) for c in ground], [("U1", 0.0, 1.0, 0.0, 0.5), ("U2", 0.0, 1.0, 0.5, 1.0)])
        upper = limits.r11_cells(b)[1]
        self.assertEqual(upper[0]["levels"], [1, 2])


class ThePage(unittest.TestCase):
    def test_the_step_lists_what_the_engine_tested(self):
        js = (ROOT / "ffm" / "ui" / "r11.js").read_text(encoding="utf-8")
        for word in ("catalogue", "data-r11-cat", "catalogueList", "r11Lead"):
            self.assertIn(word, js)
        # no catalogue figure is typed into the page: widths, depths, heights and floor areas come with the read
        for figure in ("12.5", "11.1", "7.3", "19.8", "577", "374"):
            self.assertNotIn(figure, js, figure)

    def test_the_static_build_carries_the_catalogue(self):
        from ffm import pages
        self.assertIn("ffm/cmhc_catalogue.py", pages.ENGINE_FILES)


if __name__ == "__main__":
    unittest.main()
