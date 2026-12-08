"""CMHC's Housing Design Catalogue, British Columbia designs, tested against an R1-1 lot as Lotwise tests them.

Lotwise (Kai's R1-1 schematic design tool, kailisun98/r1-1-massing) holds the catalogue's seven British Columbia
designs in web/cmhc.js: the building summary of each (homes, storeys, footprint, width, depth, roof-peak and mid-slope
heights, the unit list), the unit layout per floor, and a test of whether each sits in the permitted envelope and the
schedule's form rules alone, as a longer rowhouse row, as the catalogue's own courtyard sixplex, with an accessory
unit behind it, or two side by side. This is that module's rule-bearing part, ported 8 Dec 2026 (Kai: "also port over
the CMHC catalogue work from the R1-1 tool"):

    fits(ev)                     -> {"source", "site", "options"}: every option worth listing, fitting ones first
    form(ev, option)             -> the option placed on the lot, in the shape of r11.form_scheme
    laid_out(ev, option, tenure) -> (the option as an r11 option reads, with each block placed and each home's area,
                                     the form)
    read(ev, key, tenure, pick)  -> {"catalogue", "form", "option"}: what limits.r11_design attaches

Same frame as ffm/r11.py: x along the front lot line from side 1 (x = 0), y from the front lot line (street, y = 0)
back to the lane; a lot is its equivalent rectangle. The rule figures are r11's (RULES, FORM_RULES), so a by-law
figure lives in one place. Standard library only, deterministic, no I/O.

Not ported: Lotwise's room programme and floor plans (R1Cmhc.programme, unitRooms, floorPlansSvg), the unit colours,
the stack diagram, the 3D unit volumes and the access plan. First Read's plans lay a picked design's homes out from
the catalogue's floors (limits.r11_cells).
"""

from __future__ import annotations

import copy
import math
from typing import Any

from .r11 import FORM_RULES, RULES, _building, _first, _fmt, _num, _round

# ------------------------------------------------------------------ the catalogue: cited data

SOURCE: dict = {
    "name": "CMHC Housing Design Catalogue, British Columbia designs",
    "url": "https://www.housingcatalogue.cmhc-schl.gc.ca/designs?region=a5628ce4-6a13-4f6b-9a27-cdb6b8b6892b",
    "accessed": "2026-09-28",
    "note": ("Building summary values transcribed from page 1 of each design's summary package (number of units and storeys, footprint, "
             "width, depth, roof-peak and mid-slope heights, unit list); the unit layout per floor read from the plan pages; gross "
             "building area from the catalogue listing. CMHC: the designs are illustrative and not for permit; CMHC's website terms apply."),
    "via": ("Transcribed in Lotwise (Kai's R1-1 tool, kailisun98/r1-1-massing, web/cmhc.js, accessed 28 Sep 2026) and copied from "
            "there on 8 Dec 2026; CMHC's pages were not read again for this port."),
}
BASE_URL = "https://www.housingcatalogue.cmhc-schl.gc.ca/designs/bc/"

# What is not the catalogue's own figure, said where it is used.
DERIVED: dict = {
    "repeat": ("Lotwise's own: one home of the rowhouse pair is half the pair (5.7 m wide, 126.5 m2 of gross building area, "
               "61.45 m2 of footprint), and a row is tried up to six homes; the catalogue draws the pair."),
    "split": "How the homes share a floor (across the width, front to back, or two by two) is Lotwise's reading of the plan pages.",
    "areas": "A home's area is its share of the catalogue footprint on each floor it occupies, not a measured floor area.",
    "blocks": "Each building is drawn as a box to its roof peak; the catalogue's roofs are pitched and its footprints articulated.",
}


def _u(key: str, beds: int, baths: float, **extra: Any) -> dict:
    return {"key": key, "beds": beds, "baths": baths, **extra}


def _f(name: str, units: list, split: str = "across") -> dict:
    """A floor: its homes and how they share it (across the width, deep front to back, or a two-by-two grid)."""
    f = {"name": name, "units": list(units), "split": split}
    if split == "grid":
        f["cols"] = 2
    return f


# role: principal = a main building; accessory = a secondary unit, placed as the rear building of a courtyard
# configuration; courtyard = the catalogue's own front + rear pair. Metres and m2, as Lotwise transcribed them.
DESIGNS: list = [
    {"key": "adu_01", "name": "Accessory Dwelling Unit 01", "slug": "accessory-dwelling-unit-01", "role": "accessory", "units": 1, "storeys": 1, "gfa_m2": 50,
     "footprint_m2": 51.5, "width_m": 6.7, "depth_m": 8.0, "height_peak_m": 4.6, "height_mid_m": 3.5,
     "unit_list": [_u("U1", 1, 1, adaptable_alt=True)], "floors": [_f("Ground", ["U1"])],
     "layout": "One-storey secondary unit; U1a is the adaptable version (BCBC 2024, 3.8.5)."},
    {"key": "adu_02", "name": "Accessory Dwelling Unit 02", "slug": "accessory-dwelling-unit-02", "role": "accessory", "units": 1, "storeys": 2, "gfa_m2": 94,
     "footprint_m2": 45.7, "width_m": 5.6, "depth_m": 8.2, "height_peak_m": 7.9, "height_mid_m": 6.7,
     "unit_list": [_u("U1", 2, 1.5)], "floors": [_f("Ground", ["U1"]), _f("Second", ["U1"])],
     "layout": "Two-storey secondary unit."},
    {"key": "duplex", "name": "Duplex", "slug": "duplex", "role": "principal", "units": 2, "storeys": 2.5, "gfa_m2": 272,
     "footprint_m2": 102.2, "width_m": 7.3, "depth_m": 17.4, "height_peak_m": 10.15, "height_mid_m": 9.2,
     "unit_list": [_u("U1", 3, 2.5, den=True), _u("U2", 3, 2.5, den=True)],
     "floors": [_f("Ground", ["U1", "U2"], "deep"), _f("Second", ["U1", "U2"], "deep"), _f("Third", ["U1", "U2"], "deep")],
     "layout": "Two units front and back, each on three levels (the third within the roof)."},
    {"key": "fourplex_01", "name": "Fourplex 01", "slug": "fourplex-01", "role": "principal", "units": 4, "storeys": 2.5, "gfa_m2": 374,
     "footprint_m2": 134.1, "width_m": 6.8, "depth_m": 19.8, "height_peak_m": 11.0, "height_mid_m": 9.6,
     "unit_list": [_u("U1", 1, 1, adaptable_alt=True), _u("U2", 1, 1, adaptable_alt=True), _u("U3", 3, 2.5), _u("U4", 3, 2.5)],
     "floors": [_f("Ground", ["U1", "U2"], "deep"), _f("Second", ["U3", "U4"], "deep"), _f("Third", ["U3", "U4"], "deep")],
     "layout": "Two one-bedroom flats on the ground floor (adaptable versions U1a, U2a) under two three-bedroom units on the two floors above; drawn for narrow lots."},
    {"key": "fourplex_02", "name": "Fourplex 02", "slug": "fourplex-02", "role": "principal", "units": 4, "storeys": 3, "gfa_m2": 556,
     "footprint_m2": 197.1, "width_m": 11.3, "depth_m": 19.3, "height_peak_m": 10.7, "height_mid_m": 8.8,
     "unit_list": [_u("U1", 3, 2.5, den=True), _u("U2", 3, 2.5, den=True), _u("U3", 3, 2.5, den=True), _u("U4", 3, 2.5, den=True)],
     "floors": [_f("Ground", ["U1", "U2", "U3", "U4"], "grid"), _f("Second", ["U1", "U2", "U3", "U4"], "grid"), _f("Third", ["U1", "U2", "U3", "U4"], "grid")],
     "layout": "Four three-storey units, two across by two deep."},
    {"key": "rowhouse", "name": "Rowhouse", "slug": "rowhouse", "role": "principal", "units": 2, "storeys": 2, "gfa_m2": 253,
     "footprint_m2": 122.9, "width_m": 11.4, "depth_m": 12.8, "height_peak_m": 8.5, "height_mid_m": 7.1,
     "unit_list": [_u("U1", 3, 2.5, adaptable_alt=True), _u("U2", 3, 2.5, adaptable_alt=True)],
     "floors": [_f("Ground", ["U1", "U2"]), _f("Second", ["U1", "U2"])],
     "layout": "Two side-by-side two-storey units of 5.7 m each (adaptable versions U1a, U2a); the row extends a unit at a time.",
     "repeat": {"unit_width_m": 5.7, "unit_gfa_m2": 126.5, "unit_footprint_m2": 61.45, "max_units": 6}},
    {"key": "courtyard_sixplex", "name": "Courtyard Sixplex", "slug": "courtyard-sixplex", "role": "courtyard", "units": 6, "gfa_m2": 577, "footprint_m2": 212.9,
     "front": {"name": "Front building", "storeys": 3, "footprint_m2": 131.4, "width_m": 12.5, "depth_m": 11.1, "height_peak_m": 11.0, "height_mid_m": 9.7,
               "unit_list": [_u("U1", 1, 1, adaptable_alt=True), _u("U2", 1, 1, adaptable_alt=True), _u("U3", 3, 2.5), _u("U4", 3, 2.5)],
               "floors": [_f("Ground", ["U1", "U2"]), _f("Second", ["U3", "U4"]), _f("Third", ["U3", "U4"])]},
     "rear": {"name": "Rear building", "storeys": 2, "footprint_m2": 81.5, "width_m": 12.2, "depth_m": 7.7, "height_peak_m": 7.9, "height_mid_m": 6.6,
              "unit_list": [_u("U5", 2, 1), _u("U6", 2, 1)], "floors": [_f("Ground", ["U5", "U6"]), _f("Second", ["U5", "U6"])]},
     "layout": "A three-storey front building (two one-bedroom flats under two three-bedroom units) and a two-storey rear building of two two-bedroom units, across a courtyard."},
]

KINDS: dict = {"single": "alone", "courtyard": "the catalogue's courtyard pair", "front_rear": "with an accessory unit behind it",
               "side_by_side": "two side by side"}


def design(key: str) -> dict | None:
    return next((d for d in DESIGNS if d["key"] == key), None)


def url(d: dict | None) -> str | None:
    return BASE_URL + d["slug"] if d and d.get("slug") else None


# ------------------------------------------------------------------ blocks and checks (cmhc.js)


def _design_ref(d: dict) -> dict:
    return {"key": d["key"], "name": d["name"], "slug": d.get("slug"), "url": url(d), "layout": d["layout"], "gfa_m2": d["gfa_m2"], "role": d["role"]}


def _block(key: str, name: str, d: dict, part: dict | None = None, **opts: Any) -> dict:
    """One building of an option: the design (or one part of the sixplex) at the size it is placed at."""
    src = part or d
    b = {"key": key, "name": name, "design": _design_ref(d), "part": part["name"] if part else None,
         "width_m": src["width_m"], "depth_m": src["depth_m"], "storeys": src["storeys"], "height_m": src["height_peak_m"],
         "height_mid_m": src["height_mid_m"], "footprint_m2": src["footprint_m2"], "gfa_m2": None if part else d["gfa_m2"],
         "units": len(src["unit_list"]) if part else d["units"], "unit_list": copy.deepcopy(src["unit_list"]),
         "floors": copy.deepcopy(src["floors"]), "rotated": False, "n": None}
    b.update(opts)
    return b


def _row_block(d: dict, n: int) -> dict:
    """The rowhouse at n homes: the pair's home repeated (DERIVED["repeat"])."""
    r, u0 = d["repeat"], d["unit_list"][0]
    units = [_u("U" + str(i), u0["beds"], u0["baths"], adaptable_alt=True) for i in range(1, n + 1)]
    floors = [_f(f["name"], [u["key"] for u in units]) for f in d["floors"]]
    return _block("single", d["name"] + ("" if n == 2 else " x " + str(n)), d, None, width_m=r["unit_width_m"] * n,
                  footprint_m2=r["unit_footprint_m2"] * n, gfa_m2=r["unit_gfa_m2"] * n, units=n, unit_list=units, floors=floors, n=n)


def _check(name: str, ok: bool, detail: str, clause: str) -> dict:
    return {"name": name, "ok": bool(ok), "detail": detail, "clause": clause or ""}


def _cl(rule: dict) -> str:
    return _first(rule["clause"])


def _main_checks(ev: dict, b: dict, label: str) -> list:
    R, hm = RULES, RULES["max_height_m"]
    return [
        _check(label + " width", b["width_m"] <= ev["env_width"] + 1e-6, _fmt(b["width_m"], 2) + " m in a " + _fmt(ev["env_width"], 2) + " m envelope", _cl(R["side_yard_m"])),
        _check(label + " depth", b["depth_m"] <= ev["env_depth"] + 1e-6,
               _fmt(b["depth_m"], 2) + " m in a " + _fmt(ev["env_depth"], 2) + " m envelope (max building depth " + _num(R["max_depth_m"]["value"]) + " m)",
               _first(R["max_depth_m"]["clause"], ";")),
        _check(label + " storeys", b["storeys"] <= hm["storeys"], _num(b["storeys"]) + " of " + _num(hm["storeys"]) + " storeys", _cl(hm)),
        _check(label + " height", b["height_m"] <= hm["value"] + 1e-6,
               "roof peak " + _num(b["height_m"]) + " m (mid-slope " + _num(b["height_mid_m"]) + " m) under " + _num(hm["value"]) + " m", _cl(hm)),
    ]


def _rear_checks(ev: dict, b: dict, label: str) -> list:
    rh = FORM_RULES["rear_building_height_m"]
    return [
        _check(label + " width", b["width_m"] <= ev["env_width"] + 1e-6, _fmt(b["width_m"], 2) + " m in a " + _fmt(ev["env_width"], 2) + " m envelope", _cl(RULES["side_yard_m"])),
        _check(label + " storeys", b["storeys"] <= rh["storeys"], _num(b["storeys"]) + " of " + _num(rh["storeys"]) + " storeys for a rear building", _cl(rh)),
        _check(label + " height", b["height_m"] <= rh["value"] + 1e-6, "roof peak " + _num(b["height_m"]) + " m under " + _num(rh["value"]) + " m for a rear building", _cl(rh)),
    ]


def _courtyard_checks(ev: dict, front_depth: float, rear_depth: float) -> tuple[list, float]:
    FR = FORM_RULES
    fy, ry, sep, cd = RULES["front_yard_m"]["value"], FR["courtyard_rear_yard_m"]["value"], FR["courtyard_separation_m"]["value"], FR["courtyard_min_site_depth_m"]
    need = fy + front_depth + sep + rear_depth + ry
    out = [
        _check("site depth for a courtyard", ev["site_depth"] >= cd["value"], "site " + _fmt(ev["site_depth"], 2) + " m, minimum " + _num(cd["value"]) + " m", _cl(cd)),
        _check("front + courtyard + rear", need <= ev["site_depth"] + 1e-6,
               "front yard " + _num(fy) + " + " + _fmt(front_depth, 2) + " + courtyard " + _num(sep) + " + " + _fmt(rear_depth, 2) + " + rear yard " + _num(ry)
               + " = " + _fmt(need, 2) + " m of " + _fmt(ev["site_depth"], 2) + " m", _cl(FR["courtyard_separation_m"])),
    ]
    return out, ev["site_depth"] - need


def _site_checks(ev: dict, units: int, gfa: float) -> list:
    band, cap = ev["band"], FORM_RULES["fsr_max"]
    fsr = gfa / ev["area"]
    return [
        _check("units", units <= band["max_units"], str(units) + " units; this site's band allows up to " + str(band["max_units"]), _cl(band)),
        _check("floor area", fsr <= cap["value"] + 1e-6,
               "catalogue gross building area " + str(_round(gfa)) + " m2 on " + str(_round(ev["area"])) + " m2 = FSR " + _fmt(fsr, 2)
               + " (cap " + _num(cap["value"]) + "; the by-law's exclusions are not modelled)", cap["clause"]),
    ]


def _finish(o: dict) -> dict:
    o["ok"] = all(c["ok"] for c in o["checks"])
    bad = [c for c in o["checks"] if not c["ok"]]
    o["reason"] = "; ".join(c["name"] + ": " + c["detail"] + " [" + c["clause"] + "]" for c in bad) if bad else "fits"
    o["units"] = sum(b["units"] for b in o["blocks"])
    return o


def option_gfa(o: dict) -> float:
    """The option's gross building area: its blocks' own, or the design's where a block is part of one (the sixplex)."""
    g = sum(b.get("gfa_m2") or 0 for b in o["blocks"])
    return g or o["blocks"][0]["design"]["gfa_m2"]


def fits(ev: dict) -> dict:
    """Every option worth listing, fitting ones first (most homes, then most floor area): each principal design as
    drawn (the rowhouse also at every longer row that fits), the catalogue's courtyard sixplex, each principal that
    sits in the envelope with an accessory unit as the rear building of a courtyard configuration, and side-by-side
    pairs of principals, listed only when they fit (R1Cmhc.fits)."""
    out: dict = {"source": SOURCE, "options": [], "site": None}
    if not ev or ev.get("status") != "ok":
        return out
    gap = FORM_RULES["side_separation_m"]["value"]
    out["site"] = {"env_width": ev["env_width"], "env_depth": ev["env_depth"], "site_depth": ev["site_depth"], "area": ev["area"], "max_units": ev["band"]["max_units"]}
    principals = [d for d in DESIGNS if d["role"] == "principal"]
    adus = [d for d in DESIGNS if d["role"] == "accessory"]
    six = next((d for d in DESIGNS if d["role"] == "courtyard"), None)
    singles: dict = {}
    for d in principals:
        ns: list = [2] if d.get("repeat") else [None]
        if d.get("repeat"):
            for n in range(3, min(d["repeat"]["max_units"], ev["band"]["max_units"]) + 1):
                if d["repeat"]["unit_width_m"] * n <= ev["env_width"] + 1e-6:
                    ns.append(n)
        for n in ns:
            b = _row_block(d, n) if n else _block("single", d["name"], d)
            o = {"key": d["key"] + ("_x" + str(n) if n and n != 2 else ""), "name": b["name"], "kind": "single", "dims_like": "single", "blocks": [b], "gaps": [],
                 "checks": _main_checks(ev, b, "building") + _site_checks(ev, b["units"], b["gfa_m2"])}
            out["options"].append(_finish(o))
            if not n or n == 2:
                singles[d["key"]] = o
    if six:
        fb, rb = _block("front", six["front"]["name"], six, six["front"]), _block("rear", six["rear"]["name"], six, six["rear"])
        cy, spare = _courtyard_checks(ev, fb["depth_m"], rb["depth_m"])
        o6 = {"key": six["key"], "name": six["name"], "kind": "courtyard", "dims_like": "courtyard", "blocks": [fb, rb], "gaps": [], "spare_depth": spare,
              "checks": cy + _main_checks(ev, fb, "front building") + _rear_checks(ev, rb, "rear building") + _site_checks(ev, six["units"], six["gfa_m2"])}
        out["options"].append(_finish(o6))
    for d in principals:
        base = singles.get(d["key"])
        if not base or not all(c["ok"] for c in base["checks"][:4]):    # the principal itself must sit in the envelope
            continue
        for a in adus:
            ab, fbk, b0 = _block("rear", a["name"], a), _block("front", d["name"], d), base["blocks"][0]
            if b0["n"]:     # the rowhouse pair as drawn
                for k in ("name", "width_m", "footprint_m2", "gfa_m2", "units", "unit_list", "floors", "n"):
                    fbk[k] = copy.deepcopy(b0[k])
            if ab["width_m"] > ev["env_width"] + 1e-6 and ab["depth_m"] <= ev["env_width"] + 1e-6:
                ab = _block("rear", a["name"] + " (turned)", a, None, width_m=a["depth_m"], depth_m=a["width_m"], rotated=True)
            cy2, spare2 = _courtyard_checks(ev, fbk["depth_m"], ab["depth_m"])
            o = {"key": d["key"] + "+" + a["key"], "name": d["name"] + " + " + a["name"], "kind": "front_rear", "dims_like": "courtyard", "blocks": [fbk, ab], "gaps": [],
                 "spare_depth": spare2, "checks": cy2 + _rear_checks(ev, ab, "accessory unit") + _site_checks(ev, fbk["units"] + ab["units"], fbk["gfa_m2"] + ab["gfa_m2"])}
            out["options"].append(_finish(o))
    pairs = [d for d in principals if not d.get("repeat")]
    for i, d1 in enumerate(pairs):
        for j, d2 in enumerate(pairs):
            if j < i:
                continue
            A, B = _block("A", d1["name"], d1), _block("B", d2["name"], d2)
            w = A["width_m"] + gap + B["width_m"]
            o = {"key": d1["key"] + "|" + d2["key"], "name": d1["name"] + " beside " + d2["name"], "kind": "side_by_side", "dims_like": "side_by_side", "blocks": [A, B], "gaps": [],
                 "checks": [_check("two buildings across", w <= ev["env_width"] + 1e-6,
                                   _fmt(A["width_m"], 2) + " + " + _num(gap) + " + " + _fmt(B["width_m"], 2) + " = " + _fmt(w, 2) + " m in a " + _fmt(ev["env_width"], 2) + " m envelope",
                                   _cl(FORM_RULES["side_separation_m"]))]
                 + _main_checks(ev, A, "building A")[1:] + _main_checks(ev, B, "building B")[1:] + _site_checks(ev, A["units"] + B["units"], A["gfa_m2"] + B["gfa_m2"])}
            _finish(o)
            if o["ok"]:
                out["options"].append(o)
    out["options"].sort(key=lambda o: (-int(o["ok"]), -o["units"], -option_gfa(o)))
    return out


# ------------------------------------------------------------------ the option on the lot (cmhc.js form)


def form(ev: dict, o: dict) -> dict:
    """The option placed on the lot, in the shape of r11.form_scheme: centred between the side yards, the front
    building on the front yard line, a rear building the courtyard rear yard off the lane, two side by side the
    separation apart and centred together."""
    R, FR = RULES, FORM_RULES
    fy, sy = R["front_yard_m"]["value"], R["side_yard_m"]["value"]
    ry, sep, gap = FR["courtyard_rear_yard_m"]["value"], FR["courtyard_separation_m"]["value"], FR["side_separation_m"]["value"]
    out: dict = {"scheme": "cmhc", "dims_like": o["dims_like"], "name": "CMHC " + o["name"], "status": "ok", "reason": None, "buildings": [], "gaps": [],
                 "notes": [], "params": {}, "catalogue": o["key"]}
    if not ev or ev.get("status") != "ok":
        out.update(status="no_envelope", reason="Generate the permitted envelope first.")
        return out
    env_w, D, blocks = ev["env_width"], ev["site_depth"], o["blocks"]

    def place(b: dict, y: float, x: float | None = None, clause: str = "") -> None:
        x = sy + (env_w - b["width_m"]) / 2 if x is None else x
        out["buildings"].append(_building(b["key"], b["name"], x, y, b["width_m"], b["depth_m"], b["height_m"], b["storeys"], clause))
    if o["kind"] == "single":
        place(blocks[0], fy, clause="CMHC " + blocks[0]["design"]["name"])
    elif o["kind"] in ("courtyard", "front_rear"):
        fb, rb = blocks
        place(fb, fy, clause="CMHC " + fb["design"]["name"])
        place(rb, D - ry - rb["depth_m"], clause="CMHC " + rb["design"]["name"] + (", turned" if rb["rotated"] else ""))
        f0, r0 = out["buildings"]
        out["gaps"].append({"kind": "courtyard", "name": "COURTYARD", "value_m": r0["y"] - (f0["y"] + f0["d"]), "min_m": sep, "clause": _cl(FR["courtyard_separation_m"])})
        out["gaps"].append({"kind": "yard", "name": "REAR YARD (courtyard)", "value_m": ry, "clause": _cl(FR["courtyard_rear_yard_m"])})
    elif o["kind"] == "side_by_side":
        A, B = blocks
        x0 = (env_w - (A["width_m"] + gap + B["width_m"])) / 2
        place(A, fy, sy + x0, "CMHC " + A["design"]["name"])
        place(B, fy, sy + x0 + A["width_m"] + gap, "CMHC " + B["design"]["name"])
        out["buildings"][0]["name"] = A["name"] + " (A)"
        out["buildings"][1]["name"] = B["name"] + " (B)"
        out["gaps"].append({"kind": "side", "name": "GAP", "value_m": gap, "min_m": gap, "clause": _cl(FR["side_separation_m"])})
    gfa = option_gfa(o)
    out["notes"].append("Catalogue: " + "; ".join(b["design"]["name"] + (" (" + b["part"].lower() + ")" if b["part"] else "") + " " + _fmt(b["width_m"], 1) + " x "
                                                  + _fmt(b["depth_m"], 1) + " m, " + _storeys(b["storeys"]) + ", " + str(b["units"]) + " unit" + ("" if b["units"] == 1 else "s") for b in blocks)
                        + ". Gross building area " + str(_round(gfa)) + " m2 = FSR " + _fmt(gfa / ev["area"], 2) + " on this site. Blocks are drawn to the roof peak; the catalogue roofs are pitched.")
    out["notes"].append("Placed centred between the side yards, the front building on the front yard line"
                        + (", the rear building " + _num(ry) + " m off the lane" if len(blocks) > 1 and o["kind"] != "side_by_side" else "")
                        + ". The catalogue plans set the unit mix.")
    if o["kind"] != "single":
        out["notes"].append(FR["multiple_buildings"]["value"] + " for more than one principal building [" + FR["multiple_buildings"]["clause"] + "].")
    return out


# ------------------------------------------------------------------ the homes: cells and areas


def unit_cells(units: list, split: str, cols: int | None = None) -> list:
    """The cells of one floor in the unit square: a across from side 1, b deep from the front (R1Cmhc.unitCells, no core)."""
    n, cells = len(units), []
    if split == "grid":
        nc = max(1, cols or 2)
        nr = math.ceil(n / nc)
        for i, k in enumerate(units):
            col, row = i % nc, i // nc
            cells.append({"key": k, "a0": col / nc, "a1": (col + 1) / nc, "b0": row / nr, "b1": (row + 1) / nr})
    else:
        for i, k in enumerate(units):
            if split == "deep":
                cells.append({"key": k, "a0": 0.0, "a1": 1.0, "b0": i / n, "b1": (i + 1) / n})
            else:
                cells.append({"key": k, "a0": i / n, "a1": (i + 1) / n, "b0": 0.0, "b1": 1.0})
    return cells


def unit_areas(b: dict) -> dict:
    """Each home's share of the footprint on every floor it occupies (R1Cmhc.unitAreas; DERIVED["areas"])."""
    areas: dict = {}
    for f in b["floors"]:
        for c in unit_cells(f["units"], f.get("split", "across"), f.get("cols")):
            areas[c["key"]] = areas.get(c["key"], 0.0) + b["footprint_m2"] * (c["a1"] - c["a0"]) * (c["b1"] - c["b0"])
    return areas


def unit_mix(o: dict) -> str:
    """R1Cmhc.unitMix: "2 x 1-bed, 2 x 2-bed, 2 x 3-bed" (its keys sorted as strings, so a studio comes last)."""
    beds: dict = {}
    for b in o["blocks"]:
        for u in b["unit_list"]:
            k = str(u["beds"]) + "-bed" if u["beds"] else "studio"
            beds[k] = beds.get(k, 0) + 1
    return ", ".join(str(beds[k]) + " x " + k for k in sorted(beds))


def size_words(o: dict) -> str:
    """The option's buildings as Lotwise's fit table gives them: "7.3 x 17.4 m, 2.5 storeys + 5.6 x 8.2 m, 2 storeys"."""
    return " + ".join(_fmt(b["width_m"], 1) + " x " + _fmt(b["depth_m"], 1) + " m, " + _storeys(b["storeys"]) for b in o["blocks"])


def _storeys(n: float) -> str:
    """"1 storey", "2.5 storeys" (Lotwise prints "1 storeys")."""
    return _num(n) + (" storey" if n == 1 else " storeys")


def laid_out(ev: dict, o: dict, tenure: str = "rental") -> tuple[dict, dict]:
    """A fitting option as r11.configure's option reads (blocks placed with x, y, w, d; each home with its share of the
    footprint and its levels; the mix; the fit checks), and the form it is placed in. `source` "cmhc"; the option's
    `gfa_m2` is the catalogue's gross building area."""
    f = form(ev, o)
    blocks: list = []
    for b, fb in zip(o["blocks"], f["buildings"]):
        areas, levels = unit_areas(b), {}
        for fl in b["floors"]:
            for k in fl["units"]:
                levels[k] = levels.get(k, 0) + 1
        ul = [dict(copy.deepcopy(u), den=bool(u.get("den")), area_est_m2=areas.get(u["key"], 0.0), levels=levels.get(u["key"], 0)) for u in b["unit_list"]]
        blocks.append(dict(copy.deepcopy(b), unit_list=ul, x=fb["x"], y=fb["y"], w=fb["w"], d=fb["d"], core=None, layout="catalogue", trimmed_from_m=None))
    dw = [u for b in blocks for u in b["unit_list"]]
    mix = {"b3": sum(1 for u in dw if u["beds"] >= 3), "b2": sum(1 for u in dw if u["beds"] == 2), "b1": sum(1 for u in dw if u["beds"] == 1),
           "b0": sum(1 for u in dw if u["beds"] == 0), "custom": False}
    links, seen = [], set()
    for b in blocks:
        d = b["design"]
        if d.get("url") and d["key"] not in seen:
            seen.add(d["key"])
            links.append({"name": d["name"], "url": d["url"]})
    # the form's own notes stay on the form (as r11.configure leaves them); these are the option's
    notes = [DERIVED["split"], DERIVED["areas"]] + ([DERIVED["repeat"]] if any(b.get("n") and b["n"] != 2 for b in blocks) else [])
    notes.append("Source: " + SOURCE["name"] + " (accessed " + SOURCE["accessed"] + "). " + SOURCE["note"] + " " + SOURCE["via"])
    opt = {"key": o["key"], "name": "CMHC " + o["name"], "kind": o["kind"], "source": "cmhc", "dims_like": o["dims_like"], "blocks": blocks, "gaps": f["gaps"],
           "checks": copy.deepcopy(o["checks"]), "notes": notes, "tenure": tenure, "ground_use": None, "access": None, "units": o["units"], "ok": o["ok"],
           "reason": o["reason"], "mix": mix, "gfa_m2": option_gfa(o), "mix_words": unit_mix(o), "links": links, "achievable": []}
    return opt, f


# ------------------------------------------------------------------ the one call limits.r11_design makes


def _listed(o: dict, ev: dict) -> dict:
    """An option as the page lists it: no blocks, its figures and, where it does not fit, the rules it fails."""
    gfa = option_gfa(o)
    links, seen = [], set()
    for b in o["blocks"]:
        d = b["design"]
        if d.get("url") and d["key"] not in seen:
            seen.add(d["key"])
            links.append({"name": d["name"], "url": d["url"]})
    dw = [u for b in o["blocks"] for u in b["unit_list"]]
    homes = {"b3": sum(1 for u in dw if u["beds"] >= 3), "b2": sum(1 for u in dw if u["beds"] == 2), "b1": sum(1 for u in dw if u["beds"] == 1), "b0": sum(1 for u in dw if u["beds"] == 0)}
    return {"key": o["key"], "name": o["name"], "kind": o["kind"], "how": KINDS[o["kind"]], "ok": o["ok"], "units": o["units"], "mix": unit_mix(o), "homes": homes, "size": size_words(o),
            "gfa_m2": round(gfa, 1), "fsr": round(gfa / ev["area"], 2), "links": links, "reason": None if o["ok"] else o["reason"],
            "failing": [{"name": c["name"], "detail": c["detail"], "clause": c["clause"]} for c in o["checks"] if not c["ok"]]}


def read(ev: dict, key: str | None = None, tenure: str = "rental", pick: bool = False) -> dict:
    """The catalogue on this lot: `catalogue` {source, derived, site, options, fit, picked, words} for the page, and with
    `pick`, the fitting option `key` names (else the first that fits) as `option` and `form`, else None."""
    res = fits(ev)
    ok = [o for o in res["options"] if o["ok"]]
    chosen = (next((o for o in ok if o["key"] == key), None) or (ok[0] if ok else None)) if pick else None
    n, total = len(ok), len(res["options"])
    words = (str(n) + " of " + str(total) + " catalogue options fit this lot." if n
             else "No catalogue design fits this lot's envelope as drawn; the list gives the rule each one fails.") if res["site"] else "The lot has no permitted envelope to test the catalogue against."
    listing = {"source": SOURCE, "derived": DERIVED, "site": res["site"], "fit": n, "count": total, "picked": chosen["key"] if chosen else None,
               "words": words, "options": [_listed(o, ev) for o in res["options"]]}
    if not chosen:
        return {"catalogue": listing, "form": None, "option": None}
    opt, f = laid_out(ev, chosen, tenure)
    return {"catalogue": listing, "form": f, "option": opt}
