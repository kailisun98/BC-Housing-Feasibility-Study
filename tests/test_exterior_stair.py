"""Each building's own exterior stair and open walkway on an R1-1 form, drawn and moved (9 Dec 2026; ffm/stair_between.py
`exterior_plan`, ffm/ui/homes-board.js `placeExterior`). Kai: "keep the stair where it was put when the form is
re-derived also it should show the stair location if selecting exterior stair and open walkway", then "in 3d, hide the
outright as well" and "with program selected, show the units in text on the surfaces like the R1-1 tool". Placed as
Kai's R1-1 tool (Lotwise's access.js) places it: beyond the walkway on the face the upper homes open onto, a rear face's
stair at the left end, a front face's at the right."""
from __future__ import annotations

import re
import unittest
import xml.dom.minidom
from datetime import date
from pathlib import Path

from ffm import layout, massing, stair_between as sb, suggest
from ffm.engine import evaluate

ROOT = Path(__file__).resolve().parent.parent
UI = ROOT / "ffm" / "ui"
ON = date(2026, 12, 9)
SITE = {"id": "r11-lot", "address": "1560 Test St", "zoning_district": "R1-1", "municipality": "Vancouver",
        "frontage_m": 15.24, "depth_m": 38.10, "site_area_m2": 580.6, "context": {"lane_behind": True}}


def form(scheme, access="exterior", ext=None):
    opt = suggest.read_design(SITE, ON, {"tenure": "secured_market_rental", "r11": {"scheme": scheme, "access": access}})["design"]["option"]
    if ext:
        opt.setdefault("massing", {})["exterior"] = ext
    ledger = evaluate(SITE, opt, ON)
    m = massing.build(SITE, opt, ledger)
    L = layout.solve(SITE, opt, ledger, m)
    return L, m, ledger


def plates(L):
    return {str((x.get("building") or {}).get("key")): x["plate"] for x in [L, *(L.get("others") or [])]}


class WhereItStands(unittest.TestCase):
    def test_the_courtyard_form_has_a_stair_on_each_buildings_courtyard_face(self):
        L, _, _ = form("courtyard")
        E = L["exterior"]
        self.assertTrue(E["drawn"])
        P = plates(L)
        by = {s["id"]: s for s in E["stairs"]}
        # the front building's upper homes open onto its rear (courtyard) face: its stair at the left end, beyond the walk
        f = by["front|rear"]
        self.assertAlmostEqual(f["x"], P["front"]["x"], places=2)
        self.assertAlmostEqual(f["y"], P["front"]["y"] + P["front"]["depth_m"] + E["spec"]["walk_m"], places=2)
        # the rear building's on its front (courtyard) face, never across its rear yard: at the right end
        r = by["rear|front"]
        self.assertAlmostEqual(r["x"] + r["w"], P["rear"]["x"] + P["rear"]["width_m"], places=2)
        self.assertAlmostEqual(r["y"] + r["d"] + E["spec"]["walk_m"], P["rear"]["y"], places=2)
        self.assertNotIn("rear", E["faces"]["rear"])
        for s in E["stairs"]:
            self.assertEqual(s["levels"][0], 0)
        self.assertTrue(all(w["levels"] and min(w["levels"]) >= 1 for w in E["walks"]))

    def test_every_form_draws_its_stairs(self):
        for scheme in ("courtyard", "single", "side_by_side"):
            L, m, ledger = form(scheme)
            self.assertTrue(L["exterior"]["drawn"], scheme)
            P = layout.sheets(L, SITE, m, ledger)["plans"]
            xml.dom.minidom.parseString(P)
            words = " ".join(re.findall(r">([^<]+)</text>", P))
            self.assertIn("exit stair", words, scheme)
            self.assertIn("open walkway", words, scheme)
            self.assertIn("exterior stair", words, scheme)

    def test_other_access_draws_none(self):
        for access in ("core", "between"):
            L, _, _ = form("courtyard", access)
            self.assertNotIn("exterior", L, access)


class MovedAndTurned(unittest.TestCase):
    def test_moved_along_its_face_and_held_on_the_plate(self):
        L, _, _ = form("courtyard", ext={"front": {"face": "rear", "x_m": 4.0}})
        st = next(s for s in L["exterior"]["stairs"] if s["id"] == "front|rear")
        self.assertEqual(st["x"], 4.0)
        L, _, _ = form("courtyard", ext={"front": {"face": "rear", "x_m": 99.0}})
        st = next(s for s in L["exterior"]["stairs"] if s["id"] == "front|rear")
        P = plates(L)["front"]
        self.assertAlmostEqual(st["x"] + st["w"], P["x"] + P["width_m"], places=2)

    def test_turned_where_it_fits_and_along_the_face_again_where_it_would_pass_the_lot_line(self):
        L, _, _ = form("courtyard", ext={"front": {"face": "rear", "turned": True}})
        st = next(s for s in L["exterior"]["stairs"] if s["id"] == "front|rear")
        self.assertTrue(st.get("turned"))
        self.assertGreater(st["d"], st["w"])
        # sent to the street face and turned: it would stand past the lot line, so it runs along the face, said
        L, _, _ = form("courtyard", ext={"front": {"face": "front", "x_m": 5, "turned": True}})
        st = next(s for s in L["exterior"]["stairs"] if s["building"] == "front")
        self.assertEqual(st["face"], "front")
        self.assertNotIn("turned", st)
        self.assertTrue(any("past the lot line" in n for n in L["exterior"]["notes"]))
        self.assertTrue(any("past the lot line" in w for w in L.get("warnings") or []))

    def test_a_stair_that_meets_another_building_is_said(self):
        P = {"x": 0, "y": 0, "width_m": 10, "depth_m": 8, "floor_to_floor_m": 3.0}
        Q = {"x": 0, "y": 10.5, "width_m": 10, "depth_m": 8, "floor_to_floor_m": 3.0}
        up = [(1, {"x": 0, "y": 4, "w": 10, "d": 4, "unit": "one_bed"})]
        rec = sb.exterior_plan([{"key": "front", "name": "Front", "plate": P, "upper": up},
                                {"key": "rear", "name": "Rear", "plate": Q, "upper": []}], {"front": {"turned": True}})
        st = rec["stairs"][0]
        self.assertNotIn("turned", st)                 # turned, it would stand in the rear building
        self.assertTrue(any("other building" in n for n in rec["notes"]))


class ThePage(unittest.TestCase):
    BOARD = (UI / "homes-board.js").read_text(encoding="utf-8")
    ARCH = (UI / "architect.js").read_text(encoding="utf-8")
    FIG = (UI / "figures" / "fig3d.js").read_text(encoding="utf-8")
    CSS = (UI / "app.css").read_text(encoding="utf-8")

    def test_the_board_is_the_engines_twin(self):
        for word in ("function placeExterior", "function setExt", "ex[st.building] = { face: st.face, x_m: st.x, turned: !!st.turned }",
                     "B.ext = L.exterior && L.exterior.drawn"):
            self.assertIn(word, self.BOARD)

    def test_a_form_read_again_keeps_where_the_stairs_were_put(self):
        self.assertIn('for (const k of ["x_m", "against", "turned"]) if (k in at) ms.between[k] = at[k];', self.ARCH)
        self.assertIn("if (was.exterior && !ms.exterior) ms.exterior = was.exterior;", self.ARCH)

    def test_the_3d_view_draws_no_outright_mass_and_names_the_homes_on_their_walls(self):
        self.assertNotIn("masses.outright.footprint", self.FIG)
        self.assertNotIn('["outright", FIG.lot', self.FIG)
        # a home's words lead with its number since 10 Dec 2026 ("U3 · 3 BED", figures/homes.js)
        for word in ("const faceText", "wallWords(z, no)", '"EXIT STAIR"', "inkOf("):
            self.assertIn(word, self.FIG)

    def test_the_board_pdf_is_the_managers_only(self):
        self.assertIn(':root:not([data-mode="manager"]) #pdf-board-btn', self.CSS)
        self.assertIn('<span class="for-board">', (UI / "index.html").read_text(encoding="utf-8"))


if __name__ == "__main__":
    unittest.main()
