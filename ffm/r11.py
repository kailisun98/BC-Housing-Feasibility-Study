"""R1-1 multiplex reading, ported from Lotwise (Kai's R1-1 schematic design tool for Vancouver's R1-1 district).

The rule-bearing parts of Lotwise's core.js (RULES, evaluate), massing.js (FORM_RULES, the three by-law forms),
units.js (unit configurations, tenure, family units, the shared stair core), access.js (the stair lengths) and
summary.js (the statistics that need no room plans or site plan), in one pure module.

Geometry is a rectangle frame, deliberately: the host engine reads a lot as its equivalent rectangle. x runs along
the front lot line from side 1 (x = 0) to side 2 (x = frontage); y runs from the front lot line (street, y = 0) to the
rear lot line (lane, y = depth). Every building is a rect {"x", "y", "w", "d"} (w along the frontage, d front to rear).
For a rectangle this gives Lotwise's figures exactly. Block-local fractions (a core's a0/a1) are measured from side 1,
as in Lotwise.

    read(frontage_m, depth_m, area_m2=None, opts=None) -> {"ev", "form", "option", "stats", "choices", "rules"}

Every rule figure is in the module-level dicts below with its clause as Lotwise has it. Standard library only,
deterministic, no I/O.
"""

from __future__ import annotations

import math
from decimal import ROUND_HALF_UP, Decimal
from itertools import product
from typing import Any

# ------------------------------------------------------------------ number formatting as JavaScript does it


def _fmt(x: float, d: int) -> str:
    """Number(x).toFixed(d): the exact binary value rounded half away from zero."""
    q = Decimal(float(x)).quantize(Decimal(1).scaleb(-d), rounding=ROUND_HALF_UP)
    return f"{q:.{d}f}"


def _num(x: Any) -> str:
    """String(x) for a JavaScript number: 6.0 -> "6", 4.9 -> "4.9"."""
    if isinstance(x, bool):
        return "true" if x else "false"
    if isinstance(x, int):
        return str(x)
    x = float(x)
    if x.is_integer():
        return str(int(x))
    return repr(x)


def _round(x: float) -> int:
    """Math.round."""
    return int(math.floor(x + 0.5))


def _first(clause: str, sep: str = " ") -> str:
    return clause.split(sep)[0]


def _is_num(x: Any) -> bool:
    return isinstance(x, (int, float)) and not isinstance(x, bool) and math.isfinite(x)


# ------------------------------------------------------------------ core.js RULES

RULES: dict = {
    "source": {
        "document": "Zoning and Development By-law No. 3575, R1-1 District Schedule, s.3.1 Multiple dwelling",
        "version": "June 2026 consolidation",
        "accessed": "2026-09-20",
        "url": "https://bylaws.vancouver.ca/zoning/zoning-by-law-district-schedule-r1-1.pdf",
        "note": "Transcribed from the primary source. Re-verify if the schedule is amended.",
    },
    "bands": [
        {"min_area": 557.0, "min_frontage": 15.1, "max_units": 6, "clause": "3.1.2.1 (6+ units; 8 if 100% rental per 3.1.1.3(a))"},
        {"min_area": 464.0, "min_frontage": 13.4, "max_units": 5, "clause": "3.1.2.2 (5 units)"},
        {"min_area": 306.0, "min_frontage": 10.0, "max_units": 4, "clause": "3.1.2.3(a)(b) (3 or 4 units)"},
    ],
    "three_unit_max": {"max_area": 463.0, "max_frontage": 13.3, "clause": "3.1.2.3(c)(d)"},
    "min_site_depth_m": {"value": 30.4, "clause": "3.1.2.4(b)"},
    "front_yard_m": {"value": 4.9, "clause": "3.1.2.6"},
    "side_yard_m": {"value": 1.2, "clause": "3.1.2.7"},
    "rear_yard_m": {"value": 10.7, "clause": "3.1.2.8(b) (all other buildings)"},
    "max_depth_m": {"value": 19.8, "clause": "3.1.2.9; measured per 4.2.3 (front to rear exterior wall, balconies/porches excluded). Corner relaxation 3.1.2.12 EXCLUDED"},
    "max_width_m": {"value": 17.4, "clause": "3.1.2.10"},
    "max_height_m": {"value": 11.5, "storeys": 3, "clause": "3.1.2.5(b) (all other buildings: 11.5 m and 3 storeys)"},
    "assumptions": [
        "Site is a single lot on record before 17 Oct 2023 or created by subdivision (2.2.7(a)).",
        "Site has vehicular access from the rear (lane) (2.2.7(b)).",
        "Site is NOT partially or fully within a designated flood plain (2.2.7(c)).",
        "Site is an INTERIOR lot. Corner-site depth increase (3.1.2.12) is excluded.",
        "Single principal building. More than one building needs Director approval (2.2.9); courtyard yards (3.1.2.8(a)) excluded.",
        "Yards are minimums. No Director of Planning relaxations are modelled.",
        "Envelope is NOT floor area. FSR (3.1.1.2, max 1.00), unit mix (2.2.8), trees (2.2.1), outdoor space (4.3.5) are out of scope.",
    ],
}

# ------------------------------------------------------------------ massing.js FORM_RULES and the forms

FORM_RULES: dict = {
    "source": {
        "document": "R1-1 District Schedule (June 2026 consolidation), s.3.1.2 table and s.2.2.9",
        "checked": "transcribed from source/r1-1_extract.md on 2026-09-24 and cross-checked against three secondary summaries",
        "note": "Re-verify if the schedule is amended; more than one principal building is at the Director of Planning's discretion (2.2.9).",
    },
    "courtyard_min_site_depth_m": {"value": 33.5, "clause": "3.1.2.4(a) (buildings in a courtyard configuration)"},
    "courtyard_rear_yard_m": {"value": 0.9, "clause": "3.1.2.8(a) (buildings in a courtyard configuration)"},
    "courtyard_separation_m": {"value": 6.1, "clause": "3.1.2.11(c) (buildings located on a site frontage and rear buildings)"},
    "side_separation_m": {"value": 2.4, "clause": "3.1.2.11(a) (buildings located on a site frontage; (b) rear buildings, also 2.4 m)"},
    "rear_building_height_m": {"value": 8.5, "storeys": 2, "clause": "3.1.2.5(a) (rear buildings)"},
    "multiple_buildings": {"value": "Director of Planning approval", "clause": "2.2.9"},
    "fsr_max": {"value": 1.0, "clause": "3.1.1.2"},
}
SCHEMES: list = [
    {"key": "single", "name": "Single building", "desc": "One building in the permitted envelope: front 4.9 m, sides 1.2 m, rear 10.7 m; 11.5 m / 3 storeys."},
    {"key": "courtyard", "name": "Courtyard: front + rear building", "desc": "A front building from the front yard line and a rear building 0.9 m off the lane (8.5 m / 2 storeys), with a courtyard of at least 6.1 m between them. Needs a site at least 33.5 m deep."},
    {"key": "side_by_side", "name": "Side by side: two buildings", "desc": "Two buildings across the frontage, 2.4 m apart, each within the single-building envelope (11.5 m / 3 storeys)."},
]
REAR_DEPTHS_M = [6.0, 7.5, 9.0, 10.5, 12.0]
REAR_DEPTH_DEFAULT_M = 7.5
COURTYARDS_M = [6.1, 7.5, 9.0, 12.0]
MIN_BUILDING_DEPTH_M = 6.0
MIN_BUILDING_WIDTH_M = 4.5

# ------------------------------------------------------------------ units.js RULES and the configurations

UNIT_RULES: dict = {
    "max_units_rental": {"value": 8, "clause": "3.1.1.3(a) (100% residential rental tenure)"},
    "max_units_other": {"value": 6, "clause": "3.1.1.3(b)(i) (any other tenure)"},
    "family_min": {"clause": "2.2.8", "rental": {3: 1, 4: 1, 5: 2, 6: 2, 7: 2, 8: 3}, "other": {3: 2, 4: 2, 5: 3, 6: 3}},
    "stair_exclusion": {"value": 7.5, "clause": "4.1.2(l) (7.5 m2 per unit for the internal stair to a unit above another)"},
    "fsr_max": {"value": 1.0, "clause": "3.1.1.2"},
    "source": {"note": "Unit counts, tenure and family-unit minimums from the R1-1 District Schedule (June 2026), 2.2.8 and 3.1.1.3; non-dwelling ground floors from 2.1, 2.2.5 and 4.1.2(m). The configurations themselves are this tool's, in the spirit of the CMHC catalogue designs."},
}
TENURES: list = [
    {"key": "other", "name": "Strata or mixed tenure: up to 6 units", "clause": UNIT_RULES["max_units_other"]["clause"]},
    {"key": "rental", "name": "100% residential rental: up to 8 units", "clause": UNIT_RULES["max_units_rental"]["clause"]},
]
GROUND_USES: list = [
    {"key": "residential", "name": "Residential", "cell": None, "note": ""},
    {"key": "collective", "name": "Collective space: shared amenity room", "cell": {"key": "C", "name": "Common room", "kind": "common"},
     "note": "A shared room for the residents is part of the dwelling use and counts as floor area under the 1.00 FSR [3.1.1.2]. A community centre or neighbourhood house as a use of its own is a conditional approval use [2.1]."},
    {"key": "grocery", "name": "Neighbourhood grocery store", "cell": {"key": "G", "name": "Grocery store", "kind": "shop"},
     "note": "A mixed-use residential building is a conditional approval use, and the only non-dwelling use it may contain is a neighbourhood grocery store [2.2.5]; Director of Planning approval."},
    {"key": "daycare", "name": "Child day care facility", "cell": {"key": "D", "name": "Child day care", "kind": "daycare"},
     "note": "A child day care facility is a conditional approval use [2.1]; up to 10% of the permitted floor area is excluded from floor area if the Director of Planning is satisfied there is a need in the neighbourhood [4.1.2(m)]."},
]
# How many of the first building's ground-floor homes give way to the residents' shared rooms (8 Dec 2026, the cohousing
# walk-through: a group's common room, guest room, workshop and laundry had no room in any R1-1 form, so the plans
# listed them as not fitting). One room by default, up to COMMON_MAX; where the homes are rowhouses a shared room is a
# whole row from the ground to the roof, the common house.
COMMON_MAX = 3


def _ground_cells(ground: dict, common: Any = 1, rows: bool = False) -> list:
    """The cells the first building's ground floor gives to its ground use: one for a shop or a day care; `common` of
    them for the residents' collective space, keyed C (one) or C1, C2… (several), each a common house where the homes
    are rows. None for a residential ground floor."""
    cell = ground.get("cell")
    if not cell:
        return []
    if cell["kind"] != "common":
        return [dict(cell)]
    k = max(1, min(COMMON_MAX, int(common or 1)))
    name = "Common house" if rows else cell["name"]
    return [{**cell, "name": name, **({"key": "C" + str(j + 1)} if k > 1 else {})} for j in range(k)]


MIN_UNIT_WIDTH_M = 4.5
MIN_UNIT_DEPTH_M = 6.5
TARGET_UNIT_WIDTH_M = 5.8
MIN_TWO_DEEP_M = 13.5
LAYOUTS: dict = {"stacked": "Stacked flats", "flats_over": "Flats under two-level units", "townhouse": "Townhouses", "grid": "Two by two"}
CORE_W = 2.4
ACCESS: list = [
    {"key": "exterior", "name": "Exterior stair and open walkway", "note": "Upper units are reached by an exterior single exit stair and an open walkway on the face they are entered from."},
    {"key": "core", "name": "Shared single exit stair (internal core)", "note": "One internal stair in a " + _num(CORE_W) + " m core across the depth of the building, with a vestibule on the street and a corridor on every floor that the units open onto; "
     "a single exit stair is permitted for a building of this size under the BC Building Code 2024 and the Vancouver Building By-law (sprinklered; to be confirmed with the code consultant). The core counts as floor area and is only offered where the layout has at most two units across."},
    # one stair for both buildings of the courtyard form (8 Dec 2026, Kai: "add the stair between buildings to the R1-1
    # courtyard form as an option as well"; the precedent is Capitol Hill Urban Cohousing, ffm/stair_between.py)
    {"key": "between", "name": "One exit stair between the buildings, in the courtyard",
     "note": "One exit stair outside, in the courtyard between the front and rear buildings, serves the upper units of both: an open walkway along each "
             "building's courtyard face leads to it, and where the stair stands back from a walkway a bridge on the floor landing's end reaches it. One "
             "stair for both buildings is read under the Vancouver Building By-law's external single egress stair (approved by Council on 10 Dec 2025, for "
             "buildings up to six storeys), whose conditions are not in the rules: confirm with the code consultant. Whether the walkways, the stair and a "
             "bridge in the courtyard keep the two buildings two principal buildings at least 6.1 m apart [3.1.2.11(c)] is the City's to confirm. The "
             "two buildings' upper floors are taken to meet the stair at the same levels. Offered on the courtyard form only."},
]
# unit types by floor area: a 3-bed from 105 m2, a 2-bed from 65, a 1-bed from 38, a studio below that (and from 28 m2)
TYPE_MIN_M2: dict = {3: 105, 2: 65, 1: 38, 0: 28}
TYPE_NAMES: dict = {3: "3-bed", 2: "2-bed", 1: "1-bed", 0: "studio"}

CAPACITY_NOTE = ("Unit capacity is read from floor area, not from drawn rooms (a 3-bed from 105 m2, a 2-bed from 65 m2, "
                 "otherwise 1 bedroom); Lotwise's room plans are not part of this port.")
_CAPACITY_SENTENCE = "Unit capacity is read from floor area, not from drawn rooms; Lotwise's room plans are not part of this port."

# ------------------------------------------------------------------ access.js: the exterior stair

EXTERIOR_STAIR: dict = {
    "walk_w_m": 1.2, "flight_w_m": 1.2, "landing_m": 1.2, "rise_max_m": 0.18, "going_m": 0.27, "guard_h_m": 1.07,
    "note": "Upper units are reached by an exterior single exit stair (two 1.2 m flights, 0.27 m goings, risers under 0.18 m, a floor landing and a mid landing) and a 1.2 m open walkway on the face they are entered from; "
            "a single exit stair is permitted for buildings of this size under the BC Building Code 2024 and the Vancouver Building By-law, to be confirmed with the code consultant. "
            "Ground units are entered at grade from the street, or from the side-yard path when they sit behind another unit. The by-law's yard-projection rules for open stairs are not checked.",
}
CORE_STAIR: dict = {"rise_max_m": 0.2, "run_m": 0.26, "landing_m": 1.0, "vestibule_m": 1.8, "end_m": 1.0,
                    "note": "the straight stair of the core for one floor-to-floor height (BCBC 9.8: rise <= 0.2 m, run 0.26 m, plus a landing)"}


def _r2(v: float) -> float:
    return _round(v * 100) / 100


def stair_length(fh: float) -> float:
    """Length along the face of the exterior switchback for one floor-to-floor height (access.js stairLength)."""
    S = EXTERIOR_STAIR
    risers = math.ceil(fh / S["rise_max_m"])
    goings = math.ceil(risers / 2) - 1
    return _r2(goings * S["going_m"] + 2 * S["landing_m"])


def core_stair_len(fh: float) -> float:
    """The straight stair of the core for one floor-to-floor height (units.js coreStairLen)."""
    return _round(((math.ceil(fh / 0.2) - 1) * 0.26 + 1.0) * 100) / 100


def between_stair(blds: list) -> dict | None:
    """The one exit stair between a courtyard form's two buildings (access "between"), in the exterior stair's own
    figures: its two flights side by side across the courtyard's depth (`stair_d_m`), its length along the buildings'
    faces for the taller floor-to-floor of the two (`stair_l_m`, stair_length), a walkway on each courtyard face.
    `fits` and `why` say whether the courtyard and the width the buildings face each other across hold it. None where
    the buildings are not two, one behind the other. Pure."""
    if len(blds) != 2:
        return None
    f, r = sorted(blds, key=lambda b: float(b["y"]))
    S = EXTERIOR_STAIR
    gap = float(r["y"]) - (float(f["y"]) + float(f["d"]))
    across = min(float(f["x"]) + float(f["w"]), float(r["x"]) + float(r["w"])) - max(float(f["x"]), float(r["x"]))
    fh = max(float(b["height_m"]) / _floors_of(b) for b in blds)
    length, depth = stair_length(fh), _r2(2 * S["flight_w_m"])
    need = _r2(2 * S["walk_w_m"] + depth)
    why = None
    if across < length - 1e-6:
        why = ("the two buildings face each other across " + _fmt(across, 2) + " m, under the " + _num(length) + " m the stair runs along them")
    elif gap < need - 1e-6:
        why = ("the courtyard is " + _fmt(gap, 2) + " m deep, under the " + _num(need) + " m a walkway on each face and the stair's two flights take")
    return {"walk_m": S["walk_w_m"], "flight_m": S["flight_w_m"], "landing_m": S["landing_m"], "stair_l_m": length, "stair_d_m": depth,
            "floor_to_floor_m": _r2(fh), "courtyard_m": _r2(gap), "needs_m": need, "fits": why is None, "why": why}


def _upper_entries(block: dict) -> list:
    """The floors above grade on which a block's homes are entered (a home is entered on the first floor it is on). Pure."""
    seen: set = set()
    kinds = {u["key"] for u in block.get("unit_list") or [] if u.get("kind")}
    out: list = []
    for f, fl in enumerate(block.get("floors") or []):
        for k in fl.get("units") or []:
            if k in seen or k in kinds:
                continue
            seen.add(k)
            if f > 0 and f not in out:
                out.append(f)
    return out


# ------------------------------------------------------------------ evaluate (core.js)


def _status_reason(res: dict) -> str | None:
    st = res["status"]
    md = RULES["min_site_depth_m"]
    if st == "not_permitted":
        return "Multiplex NOT permitted -- site is below the smallest 3.1.2 band. Controlling constraint: " + res["controlling"] + "."
    if st == "depth_fail":
        return ("Site area and frontage qualify, but site depth " + _fmt(res["site_depth"], 2) + " m is below the " + _fmt(md["value"], 1)
                + " m minimum for a single building  [" + md["clause"] + "]. Controlling constraint: site depth.")
    if st == "no_envelope":
        return "Yards consume the whole site -- no buildable envelope. Controlling constraint: site dimensions."
    if st == "out_of_scope":
        return "Frontage and depth must be positive numbers of metres."
    return None


BACK_AS_SIDE_NOTE = ("the schedule itself names the case where a corner site's rear property line adjoins, with no lane between, "
                      "the side yard of a site in an R district (4.1.2(c)(iii))")


def asked_yards(yards: Any) -> dict:
    """The yards a person typed {front, side, rear}, each a number of at least 0; the rest left to the schedule. Pure."""
    if not isinstance(yards, dict):
        return {}
    return {k: float(yards[k]) for k in ("front", "side", "rear") if _is_num(yards.get(k)) and float(yards[k]) >= 0}


def evaluate(frontage_m: float, depth_m: float, area_m2: float | None = None, back_as_side: bool = False, yards: dict | None = None) -> dict:
    """R1Core.evaluate for a rectangular lot. Area defaults to frontage x depth; when given, eligibility and FSR use it.
    `back_as_side` (8 Dec 2026, Kai: on a corner lot fronted on its long side "the back of the lot facing the other houses
    can be considered a side yard setback"): the back takes the side yard (3.1.2.7) in place of the rear yard, and the
    site depth minimum of 3.1.2.4(b), written for a lot fronted on its short side, is said and not applied
    (`depth_note`), a reading to confirm with the City. `yards` (9 Dec 2026, Kai: a front setback typed at 02 snapped
    back to 4.9 m): the yards typed stand over the schedule's (`yards_asked`); one under its minimum is the stats' Yards
    row unmet, never refused."""
    res: dict = {"status": None}
    if not (_is_num(frontage_m) and _is_num(depth_m)) or frontage_m <= 0 or depth_m <= 0:
        res.update(status="out_of_scope", controlling="site dimensions", frontage=None, site_depth=None, area=None)
        res["reason"] = _status_reason(res)
        return res
    frontage, depth = float(frontage_m), float(depth_m)
    area = float(area_m2) if _is_num(area_m2) and area_m2 > 0 else frontage * depth
    res.update(area=area, frontage=frontage, site_depth=depth)

    band, rows = None, []
    for b in RULES["bands"]:
        ok_a, ok_f = area >= b["min_area"], frontage >= b["min_frontage"]
        rows.append({"max_units": b["max_units"], "min_area": b["min_area"], "ok_area": ok_a, "min_frontage": b["min_frontage"], "ok_frontage": ok_f, "clause": b["clause"]})
        if band is None and ok_a and ok_f:
            band = dict(b)
    res["eligibility"], res["band"] = rows, band
    if band is None:
        smallest = RULES["bands"][-1]
        fail_a, fail_f = area < smallest["min_area"], frontage < smallest["min_frontage"]
        res["status"] = "not_permitted"
        res["controlling"] = "site area AND frontage" if (fail_a and fail_f) else ("site area" if fail_a else "frontage")
        res["reason"] = _status_reason(res)
        return res
    md = RULES["min_site_depth_m"]
    if depth < md["value"] and not back_as_side:
        res["status"], res["controlling"] = "depth_fail", "site depth"
        res["reason"] = _status_reason(res)
        return res
    if back_as_side:
        res["back_as_side"] = True
        if depth < md["value"]:
            res["depth_note"] = ("Site depth " + _fmt(depth, 2) + " m is under the " + _fmt(md["value"], 1) + " m minimum of " + md["clause"]
                                 + ", which is written for a lot fronted on its short side; fronted on its long side, with the back read as a side yard, "
                                 "it is not applied here. Confirm this reading with the City.")
    tu = RULES["three_unit_max"]
    res["three_unit_excluded"] = area > tu["max_area"] or frontage > tu["max_frontage"]

    given = asked_yards(yards)
    fy, sy = given.get("front", RULES["front_yard_m"]["value"]), given.get("side", RULES["side_yard_m"]["value"])
    ry = given.get("rear", sy if back_as_side else RULES["rear_yard_m"]["value"])
    res["setbacks"] = {"front": fy, "rear": ry, "side": sy}
    if given:
        res["yards_asked"] = given
    res["rear_clause"] = (_first(RULES["side_yard_m"]["clause"]) + " (the back, read as a side yard)") if back_as_side else _first(RULES["rear_yard_m"]["clause"])
    max_d = RULES["max_depth_m"]["value"]
    env_depth, depth_by = depth - fy - ry, "rear yard"
    if env_depth > max_d:
        env_depth, depth_by = max_d, "max building depth"
    env_width = frontage - 2 * sy
    res.update(env_depth=env_depth, env_width=env_width, depth_controlled_by=depth_by,
               width_exceeds_max=env_width > RULES["max_width_m"]["value"])
    if env_depth <= 0 or env_width <= 0:
        res["status"], res["controlling"] = "no_envelope", "site dimensions"
        res["reason"] = _status_reason(res)
        return res
    res["env"] = {"x": sy, "y": fy, "w": env_width, "d": env_depth}
    res["height"] = RULES["max_height_m"]["value"]
    res["storeys"] = RULES["max_height_m"]["storeys"]
    res["footprint_area"] = env_depth * env_width
    res["status"] = "ok"
    res["reason"] = None
    return res


# ------------------------------------------------------------------ forms (massing.js)


def _scheme_name(key: str) -> str:
    for s in SCHEMES:
        if s["key"] == key:
            return s["name"]
    return str(key)


def _building(key: str, name: str, x: float, y: float, w: float, d: float, h: float, storeys: int, clause: str) -> dict:
    return {"key": key, "name": name, "x": x, "y": y, "w": w, "d": d, "width_m": w, "depth_m": d, "footprint_m2": w * d,
            "height_m": h, "storeys": storeys, "clause": clause}


def form_scheme(ev: dict, scheme: str, courtyard_m: float | None = None, rear_depth_m: float | None = None) -> dict:
    """formScheme: the single, courtyard or side-by-side form in the permitted envelope. The single form is
    status "ok" with dims_like "single" (Lotwise returns status "single")."""
    FR, R = FORM_RULES, RULES
    courtyard_m = float(courtyard_m) if _is_num(courtyard_m) and courtyard_m > 0 else FR["courtyard_separation_m"]["value"]
    rear_depth_m = float(rear_depth_m) if _is_num(rear_depth_m) and rear_depth_m > 0 else REAR_DEPTH_DEFAULT_M
    out: dict = {"scheme": scheme, "name": _scheme_name(scheme), "status": None, "reason": None, "buildings": [], "gaps": [],
                 "notes": [], "params": {"courtyard_m": courtyard_m, "rear_depth_m": rear_depth_m}}
    if not ev or ev.get("status") != "ok":
        out["status"], out["reason"] = "no_envelope", "Generate the permitted envelope first."
        return out
    max_d, hm = R["max_depth_m"]["value"], R["max_height_m"]
    main_clause = _first(hm["clause"])
    W, D = ev["frontage"], ev["site_depth"]
    env = ev["env"]
    # the envelope's own front and side yards: the schedule's, or what a person typed (evaluate's `yards`)
    fy, sy = env["y"], env["x"]
    mw = R["max_width_m"]

    def capped(w: float) -> float:
        # 3.1.2.10: no building wider than the maximum (an envelope wider than it, on a lot fronted on its long side)
        if w > mw["value"] + 1e-9:
            note = "Each building is held to the " + _num(mw["value"]) + " m maximum building width [" + mw["clause"] + "]; the envelope is " + _fmt(env["w"], 2) + " m wide."
            if note not in out["notes"]:
                out["notes"].append(note)
            return mw["value"]
        return w
    if scheme == "single":
        out["status"], out["dims_like"] = "ok", "single"
        out["buildings"].append(_building("single", "Single building", env["x"], env["y"], capped(env["w"]), env["d"], hm["value"], hm["storeys"], main_clause))
        out["reason"] = "The permitted envelope is the single-building form; nothing extra is drawn."
        return out
    if scheme == "courtyard":
        cd = FR["courtyard_min_site_depth_m"]
        if ev["site_depth"] < cd["value"]:
            out["status"] = "not_permitted"
            out["reason"] = "Site depth " + _fmt(ev["site_depth"], 2) + " m is below the " + _num(cd["value"]) + " m minimum for a courtyard configuration [" + cd["clause"] + "]."
            return out
        ry, rh = FR["courtyard_rear_yard_m"], FR["rear_building_height_m"]
        if "rear" in (ev.get("yards_asked") or {}):
            # a rear yard typed stands over the courtyard form's own (9 Dec 2026)
            ry = {**ry, "value": ev["yards_asked"]["rear"], "clause": ry["clause"] + ", typed"}
        rear_y = D - ry["value"] - rear_depth_m        # the rear building's front face, measured from the front lot line
        d_min = rear_y
        depth = min(d_min - courtyard_m - fy, max_d)
        if depth < MIN_BUILDING_DEPTH_M:
            out["status"] = "not_feasible"
            out["reason"] = ("Only " + _fmt(max(depth, 0), 2) + " m of depth is left for the front building (site " + _fmt(ev["site_depth"], 2) + " m - front yard "
                             + _num(fy) + " m - courtyard " + _num(courtyard_m) + " m - rear building " + _num(rear_depth_m) + " m - rear yard " + _num(ry["value"])
                             + " m); try a shallower rear building or courtyard.")
            return out
        sep = rear_y - (fy + depth)
        fb = _building("front", "Front building", sy, fy, capped(env["w"]), depth, hm["value"], hm["storeys"], main_clause)
        rb = _building("rear", "Rear building", sy, rear_y, capped(env["w"]), rear_depth_m, rh["value"], rh["storeys"], _first(rh["clause"]))
        out["buildings"] = [fb, rb]
        if depth == max_d and depth < d_min - courtyard_m - fy - 1e-9:
            out["notes"].append("Front building capped at the " + _num(max_d) + " m maximum depth [" + _first(R["max_depth_m"]["clause"], ";") + "]; the courtyard grows to " + _fmt(sep, 2) + " m.")
        out["gaps"].append({"kind": "courtyard", "name": "COURTYARD", "value_m": sep, "min_m": courtyard_m, "clause": _first(FR["courtyard_separation_m"]["clause"])})
        out["gaps"].append({"kind": "yard", "name": "REAR YARD (courtyard)", "value_m": ry["value"], "clause": _first(ry["clause"])})
        out["status"] = "ok"
        return out
    if scheme == "side_by_side":
        g = FR["side_separation_m"]["value"]
        mid = env["x"] + env["w"] / 2
        ax0, ax1 = env["x"], mid - g / 2
        bx0, bx1 = mid + g / 2, env["x"] + env["w"]
        # each against its side yard, no wider than the maximum
        ax1 = ax0 + capped(ax1 - ax0)
        bx0 = bx1 - capped(bx1 - bx0)
        ba = _building("A", "Building A (side 1)", ax0, env["y"], ax1 - ax0, env["d"], hm["value"], hm["storeys"], main_clause)
        bb = _building("B", "Building B (side 2)", bx0, env["y"], bx1 - bx0, env["d"], hm["value"], hm["storeys"], main_clause)
        if min(ba["width_m"], bb["width_m"]) < MIN_BUILDING_WIDTH_M:
            out["status"] = "not_feasible"
            out["reason"] = "Two buildings " + _num(g) + " m apart leave only " + _fmt(min(ba["width_m"], bb["width_m"]), 2) + " m of width each in a " + _fmt(ev["env_width"], 2) + " m envelope."
            return out
        out["buildings"] = [ba, bb]
        out["gaps"].append({"kind": "side", "name": "GAP", "value_m": round(bx0 - ax1, 4) if bx0 - ax1 > g + 1e-6 else g, "min_m": g, "clause": _first(FR["side_separation_m"]["clause"])})
        out["status"] = "ok"
        return out
    out["status"], out["reason"] = "not_feasible", "Unknown form '" + str(scheme) + "'."
    return out


def form_rows(form: dict, ev: dict | None) -> list:
    """formRows: [label, text] rows describing a form. The single form (status "ok" here) shows its building row
    without Lotwise's "Does not fit" label and without the more-than-one-building approval row."""
    FR = FORM_RULES
    rows = [["Form", form.get("name")]]
    if form.get("status") != "ok":
        rows.append(["Does not fit", form.get("reason") or form.get("status")])
        return rows
    single = form.get("dims_like") == "single" and len(form.get("buildings") or []) == 1
    fp = fa = 0.0
    for b in form["buildings"]:
        if single and ev and ev.get("status") == "ok":
            rows.append(["Single building", _fmt(b["width_m"], 2) + " x " + _fmt(b["depth_m"], 2) + " m, " + _fmt(b["footprint_m2"], 1) + " m2, " + _num(ev["height"]) + " m / " + _num(ev["storeys"]) + " storeys"])
        else:
            rows.append([b["name"], _fmt(b["width_m"], 2) + " x " + _fmt(b["depth_m"], 2) + " m, " + _fmt(b["footprint_m2"], 1) + " m2, " + _num(b["height_m"]) + " m / " + _num(b["storeys"]) + " storeys [" + b["clause"] + "]"])
        fp += b["footprint_m2"]
        fa += b["footprint_m2"] * b["storeys"]
    for g in form.get("gaps") or []:
        name = g["name"][0] + g["name"][1:].lower()
        rows.append([name, _num(g["value_m"]) + " m [" + g["clause"] + "]" if g["kind"] == "yard" else _fmt(g["value_m"], 2) + " m (min " + _num(g["min_m"]) + " m) [" + g["clause"] + "]"])
    if ev and ev.get("area"):
        rows.append(["Footprints", _fmt(fp, 1) + " m2 = " + str(_round(100 * fp / ev["area"])) + "% of the site"])
        rows.append(["Floor area if every storey is full", str(_round(fa)) + " m2 = FSR " + _fmt(fa / ev["area"], 2) + "; cap " + _fmt(FR["fsr_max"]["value"], 2) + " [" + FR["fsr_max"]["clause"] + "]; the by-law's exclusions are not modelled"])
    if not single:
        rows.append(["Approval", FR["multiple_buildings"]["value"] + " for more than one principal building [" + FR["multiple_buildings"]["clause"] + "]"])
    for n in form.get("notes") or []:
        rows.append(["Note", n])
    return rows


# ------------------------------------------------------------------ units (units.js)


def _tenure_of(key: Any) -> dict:
    return next((t for t in TENURES if t["key"] == key), TENURES[0])


def _ground_of(key: Any) -> dict:
    return next((g for g in GROUND_USES if g["key"] == key), GROUND_USES[0])


def _access_of(key: Any) -> dict:
    return next((a for a in ACCESS if a["key"] == key), ACCESS[0])


def max_units(ev: dict, tenure: str) -> dict:
    band, band_clause = ev["band"]["max_units"], _first(ev["band"]["clause"])
    R = UNIT_RULES
    if tenure == "rental":
        if band >= 6:
            return {"value": R["max_units_rental"]["value"], "clause": R["max_units_rental"]["clause"] + ", site in the 6-unit band [" + band_clause + "]"}
        return {"value": band, "clause": band_clause + " (the site's band; 8 rental units need the 6-unit band)"}
    return {"value": min(band, R["max_units_other"]["value"]), "clause": R["max_units_other"]["clause"] + ", site band [" + band_clause + "]"}


def family_min(n: int, tenure: str) -> int:
    t = UNIT_RULES["family_min"]["rental" if tenure == "rental" else "other"]
    return t.get(n, 0)


def _floors_of(b: dict) -> int:
    return max(1, _round(b["storeys"]))


def core_fits(b: dict, c: dict) -> bool:
    return (c["across"] <= 2 and (b["width_m"] - CORE_W) / c["across"] >= MIN_UNIT_WIDTH_M
            and b["depth_m"] >= 1.8 + core_stair_len(b["height_m"] / _floors_of(b)) + 1.0)


def _a2(c: dict) -> str:
    return "|" + str(c["across"]) + "x" + str(c["deep"]) + ("m" if c.get("mixed") else "")


# What the homes are laid out as (8 Dec 2026, Kai on a corner assembly fronted on its long side: "rowhouses should
# work?"). "any" is Lotwise's own pick, the layout whose smallest home is largest for each count; "rows" holds every
# building to a row of townhouses one deep, each home with its own door at grade and running from the ground to the
# roof, front to back. A row is still one building, so the 17.4 m maximum width [3.1.2.10] keeps it to three homes
# at the 4.5 m least; a longer front takes two rows in the side-by-side form.
HOMES_AS: list = [
    {"key": "any", "name": "Flats or two-level homes, the tool's pick", "note": "For each count of homes, the layout whose smallest home is largest: stacked flats, flats under two-level homes, or townhouses."},
    {"key": "rows", "name": "Rowhouses", "note": "Every building a row of townhouses one deep: each home its own door at grade, from the ground to the roof and from the front wall to the back. "
     "One building is at most " + _num(RULES["max_width_m"]["value"]) + " m wide [" + RULES["max_width_m"]["clause"] + "], so a row holds at most three homes of at least " + _num(MIN_UNIT_WIDTH_M) + " m; "
     "a longer front takes two rows side by side."},
]
ROWS_NOTE = "Rowhouses are each entered at grade by their own door and run from the ground to the roof"


def candidates(b: dict, reserve_ground: int, access: str, rows: bool = False) -> list:
    """Candidate layouts of one building: `across` units wide, `deep` units deep. `reserve_ground`: how many of the
    ground floor's cells are not homes (a shop, a day care, the residents' shared rooms; True reads as one). `rows`:
    townhouses one deep only (HOMES_AS "rows"), whatever the stair asked, which a row has no room for; a reserved cell
    is then a whole row, the common house, and at least one home stays in the building."""
    rg = int(reserve_ground or 0)
    if rows:
        w, nf = b["width_m"], _floors_of(b)
        return [{"layout": "townhouse", "across": a, "deep": 1, "cells": a, "total": a - rg, "levels": nf}
                for a in (1, 2, 3) if (a == 1 or w / a >= MIN_UNIT_WIDTH_M) and a - rg >= 1]
    w = b["width_m"] - CORE_W if access == "core" else b["width_m"]
    d, nf, out = b["depth_m"], _floors_of(b), []
    across_opts = [a for a in (1, 2, 3) if (a == 1 or w / a >= MIN_UNIT_WIDTH_M) and (access != "core" or a <= 2)]
    deep_opts = [1, 2] if d >= MIN_TWO_DEEP_M else [1]
    for a in across_opts:
        for dp in deep_opts:
            cells = a * dp
            if cells == 1 and dp == 2:
                continue
            if not rg:
                out.append({"layout": "townhouse", "across": a, "deep": dp, "cells": cells, "total": cells, "levels": nf})
            if nf >= 3 and rg <= cells:
                out.append({"layout": "flats_over", "across": a, "deep": dp, "cells": cells, "total": 2 * cells - rg, "levels": nf})
            if (nf >= 2 or rg) and rg <= cells:
                out.append({"layout": "stacked", "across": a, "deep": dp, "cells": cells, "total": nf * cells - rg, "levels": nf})
            if nf == 1 and not rg:
                out.append({"layout": "stacked", "across": a, "deep": dp, "cells": cells, "total": cells, "levels": 1})
            # "mixed": one unit fewer on the ground floor (a wider ground unit), for the counts in between
            if dp == 1 and a >= 2:
                g = a - 1 - rg
                if nf >= 2 and g >= 0:
                    out.append({"layout": "stacked", "mixed": True, "across": a, "deep": 1, "cells": a, "total": g + (nf - 1) * a, "levels": nf})
                if nf >= 3 and g >= 0:
                    out.append({"layout": "flats_over", "mixed": True, "across": a, "deep": 1, "cells": a, "total": g + a, "levels": nf})
    seen, kept = set(), []
    for c in out:
        k = c["layout"] + _a2(c)
        if k in seen or c["total"] < 1:
            continue
        seen.add(k)
        kept.append(c)
    return kept


def _min_unit_area(b: dict, c: dict) -> float:
    cell = b["footprint_m2"] / c["cells"]
    return cell * _floors_of(b) if c["layout"] == "townhouse" else cell


def _norm_opts(opts: Any) -> dict:
    """Options with bad values replaced by defaults (never raises)."""
    o = opts if isinstance(opts, dict) else {}
    tenure = o.get("tenure") if o.get("tenure") in ("other", "rental") else "other"
    ground = o.get("ground") if any(g["key"] == o.get("ground") for g in GROUND_USES) else "residential"
    access = o.get("access") if o.get("access") in ("exterior", "core", "between") else "exterior"
    units = o.get("units")
    if isinstance(units, float) and _is_num(units) and units.is_integer():
        units = int(units)
    if not (isinstance(units, int) and not isinstance(units, bool) and units > 0):
        units = None
    mix = o.get("mix")
    if isinstance(mix, dict):
        def cnt(v: Any) -> int:
            if isinstance(v, float) and _is_num(v) and v.is_integer():
                v = int(v)
            return v if isinstance(v, int) and not isinstance(v, bool) and v > 0 else 0
        full = "b1" in mix      # a count of every type (8 Dec 2026): the homes are their sum, sized by their types
        mix = {"b3": cnt(mix.get("b3")), "b2": cnt(mix.get("b2")), "b0": cnt(mix.get("b0")), **({"b1": cnt(mix.get("b1"))} if full else {})}
        if full and not sum(mix.values()):
            mix = None
    else:
        mix = None
    fsr_fit = o.get("fsr_fit") is not False
    homes_as = "rows" if o.get("homes_as") == "rows" else "any"
    common = o.get("common")
    if isinstance(common, float) and _is_num(common) and common.is_integer():
        common = int(common)
    common = common if isinstance(common, int) and not isinstance(common, bool) and 1 <= common <= COMMON_MAX else 1
    return {"tenure": tenure, "ground": ground, "access": access, "units": units, "mix": mix, "fsr_fit": fsr_fit, "homes_as": homes_as, "common": common}


def _first_cells(o: dict) -> list:
    """The first building's ground cells as the (normalised) options ask them. With rowhouses only shared rows: a shop
    or a day care needs a ground floor under homes, and configure sets it aside and says so."""
    rows = o["homes_as"] == "rows"
    cells = _ground_cells(_ground_of(o["ground"]), o["common"], rows)
    return [] if rows and any(c["kind"] != "common" for c in cells) else cells


def effective(form: dict, ev: dict, opts: dict | None = None) -> dict:
    """The buildings as configured: front-row buildings trimmed in depth (from the rear, same ratio) so that every
    storey full stays within FSR 1.00; rear buildings keep their depth. fsr_fit False leaves the envelope untouched."""
    o = _norm_opts(opts)
    allowed = UNIT_RULES["fsr_max"]["value"] * ev["area"]
    blds, notes = list(form["buildings"]), []
    if o["fsr_fit"]:
        fixed = trimmable = 0.0
        for b in blds:
            g = b["footprint_m2"] * _floors_of(b)
            if b["key"] == "rear":
                fixed += g
            else:
                trimmable += g
        if fixed + trimmable > allowed + 1e-6 and trimmable > 0:
            r = max(0.0, allowed - fixed) / trimmable
            new = []
            for b in blds:
                if b["key"] == "rear":
                    new.append(b)
                    continue
                d = max(MIN_UNIT_DEPTH_M, math.floor(b["depth_m"] * r * 100) / 100)
                if d >= b["depth_m"] - 0.005:
                    new.append(b)
                    continue
                notes.append(b["name"] + " depth trimmed from " + _fmt(b["depth_m"], 2) + " to " + _fmt(d, 2) + " m so that every storey full stays within FSR "
                             + _num(UNIT_RULES["fsr_max"]["value"]) + " on this " + str(_round(ev["area"])) + " m2 site [" + UNIT_RULES["fsr_max"]["clause"] + "].")
                nb = dict(b)
                nb.update(depth_m=d, d=d, footprint_m2=b["footprint_m2"] * d / b["depth_m"], trimmed_from_m=b["depth_m"])
                new.append(nb)
            blds = new
            # where the depth stops at MIN_UNIT_DEPTH_M and every storey full is still over (8 Dec 2026, Kai: "narrow
            # them", two rows of rowhouses side by side on a shallow long front), the front-row buildings are narrowed
            # too, by one ratio, each against its own side yard (building B, side 2, against the right one) so that a
            # gap between two only grows; never under MIN_BUILDING_WIDTH_M
            front = sum(b["footprint_m2"] * _floors_of(b) for b in blds if b["key"] != "rear")
            if fixed + front > allowed + 1e-6 and front > 0:
                rw = max(0.0, allowed - fixed) / front
                new = []
                for b in blds:
                    w = max(MIN_BUILDING_WIDTH_M, math.floor(b["width_m"] * rw * 100) / 100)
                    if b["key"] == "rear" or w >= b["width_m"] - 0.005:
                        new.append(b)
                        continue
                    notes.append(b["name"] + " width trimmed from " + _fmt(b["width_m"], 2) + " to " + _fmt(w, 2) + " m, against its side yard: at the "
                                 + _num(MIN_UNIT_DEPTH_M) + " m least depth every storey full was still over FSR " + _num(UNIT_RULES["fsr_max"]["value"])
                                 + " [" + UNIT_RULES["fsr_max"]["clause"] + "].")
                    nb = dict(b)
                    nb.update(width_m=w, w=w, x=b["x"] + b["width_m"] - w if b["key"] == "B" else b["x"],
                              footprint_m2=b["footprint_m2"] * w / b["width_m"], narrowed_from_m=b["width_m"])
                    new.append(nb)
                blds = new
    # the side-by-side gap as the buildings now stand: it grows where they were narrowed
    gaps = list(form.get("gaps") or [])
    ab = {b["key"]: b for b in blds}
    if "A" in ab and "B" in ab and any(b.get("narrowed_from_m") for b in blds):
        gap = ab["B"]["x"] - (ab["A"]["x"] + ab["A"]["width_m"])
        gaps = [dict(g, value_m=round(gap, 4)) if g.get("kind") == "side" else g for g in gaps]
        notes.append("The gap between the two buildings grows to " + _fmt(gap, 2) + " m.")
    return {"buildings": blds, "notes": notes, "gaps": gaps}


def achievable(form: dict, ev: dict, opts: dict | None = None) -> list:
    """Every total unit count the form can hold, each with the best combination of layouts (the one whose smallest
    unit is largest), under the tenure's maximum: [{"total", "picks", "score"}] by total."""
    o = _norm_opts(opts)
    lim = max_units(ev, o["tenure"])["value"]
    blds = effective(form, ev, o)["buildings"]
    rows = o["homes_as"] == "rows"
    first = len(_first_cells(o))
    cands = [candidates(b, first if i == 0 else 0, "core" if o["access"] == "core" and b["key"] != "rear" else "exterior", rows)
             for i, b in enumerate(blds)]
    by_total: dict = {}
    if blds:
        for picks in product(*cands):
            total = sum(c["total"] for c in picks)
            if total < 1 or total > lim:
                continue
            score = min(_min_unit_area(blds[j], p) for j, p in enumerate(picks))
            if total not in by_total or score > by_total[total]["score"]:
                by_total[total] = {"total": total, "picks": list(picks), "score": score}
    return [by_total[k] for k in sorted(by_total)]


def _beds_of(t: int, area: float) -> dict:
    if t == 3:
        return {"beds": 3, "baths": 2.5, "den": area >= 140}
    if t == 2:
        return {"beds": 2, "baths": 2 if area >= 90 else 1.5, "den": False}
    if t == 1:
        return {"beds": 1, "baths": 1, "den": False}
    return {"beds": 0, "baths": 1, "den": False}


def _beds_for(area: float) -> dict:
    return _beds_of(3 if area >= 105 else (2 if area >= 65 else (1 if area >= 38 else 0)), area)


def _capacity_of(u: dict) -> int:
    """The area rule of capacityOf only (see CAPACITY_NOTE)."""
    a = u["area_est_m2"]
    return 3 if a >= TYPE_MIN_M2[3] else (2 if a >= TYPE_MIN_M2[2] else 1)


def mix_limits(dwellings: list, n3: int = 0, n2: int = 0) -> dict:
    """How many of each type the units can hold, largest units first."""
    srt = sorted(dwellings, key=lambda u: -u["area_est_m2"])
    max3 = sum(1 for u in srt if u["cap"] >= 3)
    n3 = min(n3 or 0, max3)
    max2 = sum(1 for u in srt[n3:] if u["cap"] >= 2)
    n2 = min(n2 or 0, max2)
    max0 = sum(1 for u in srt[n3 + n2:] if u["levels"] == 1 and u["area_est_m2"] >= TYPE_MIN_M2[0])
    return {"max3": max3, "max2": max2, "max0": max0, "sorted": srt}


def apply_mix(dwellings: list, mix: dict) -> dict:
    """3-beds to the largest units that can hold them, 2-beds to the next, studios to the smallest single-level units,
    1-beds to the rest; counts beyond the limits are cut back. Mutates the dwellings; returns the counts."""
    lim = mix_limits(dwellings, mix.get("b3", 0), mix.get("b2", 0))
    n3, n2, n0 = min(mix.get("b3") or 0, lim["max3"]), min(mix.get("b2") or 0, lim["max2"]), min(mix.get("b0") or 0, lim["max0"])
    threes = [u for u in lim["sorted"] if u["cap"] >= 3][:n3]
    twos = [u for u in lim["sorted"] if not any(u is t for t in threes) and u["cap"] >= 2][:n2]

    def isin(u: dict, lst: list) -> bool:
        return any(u is x for x in lst)
    for u in lim["sorted"]:
        u.update(_beds_of(3 if isin(u, threes) else (2 if isin(u, twos) else min(1, u["cap"])), u["area_est_m2"]))
        u["upgraded"] = False
    rest = sorted([u for u in lim["sorted"] if not isin(u, threes) and not isin(u, twos) and u["levels"] == 1], key=lambda u: u["area_est_m2"])[:n0]
    for u in rest:
        u.update(_beds_of(0, u["area_est_m2"]))
    b0 = sum(1 for u in dwellings if u["beds"] == 0)
    return {"b3": len(threes), "b2": len(twos), "b0": b0, "b1": len(dwellings) - len(threes) - len(twos) - b0, "custom": True}


# ------------------------------------------------------------------ the mix by floor area (8 Dec 2026)
# Kai: "Allow architect to choose unit count. You should look at total area available and show whats buildable ... if
# the architect chooses 4 2 beds, you would limit the number of 3 beds they can add in." The architect sets a count of
# each type (three-bed, two-bed, one-bed, studio); the homes are that many; each type's maximum is what the floor area
# still holds with the other counts as they are; the homes on a floor are then sized by their types (the floor's area
# split in proportion to each home's minimum), so a three-bedroom is drawn larger than a one-bedroom beside it. Floors
# that cannot be split that way (two homes deep, or round a stair core) keep their equal homes, each held to its area.

MIX_TYPES = (3, 2, 1, 0)
MIX_ORDER = (3, 2, 0, 1)        # studios before one-bedrooms: a studio needs a home on one floor
MIX_KEYS = {3: "b3", 2: "b2", 1: "b1", 0: "b0"}


def _sizable(blk: dict) -> bool:
    return not blk.get("core") and all(f.get("split") == "across" for f in blk.get("floors") or [])


def _least_m2(blk: dict) -> float:
    """The least floor a home takes on a floor split across: MIN_UNIT_WIDTH_M along the building, its whole depth (8 Dec
    2026, the cohousing walk-through: sized by type alone, a one-bedroom rowhouse beside a three-bedroom was drawn 2.65 m
    wide over three floors)."""
    return MIN_UNIT_WIDTH_M * float(blk.get("depth_m") or 0)


def _spread(room: float, weights: dict, least: float) -> dict:
    """`room` shared among the keys in proportion to their weights, none under `least`: a key the proportion would leave
    under it takes `least`, and the rest share what is left the same way. Equal shares where `least` cannot be had by
    all. Pure."""
    if not weights:
        return {}
    if least * len(weights) > room + 1e-6:
        return {k: room / len(weights) for k in weights}
    out: dict = {}
    free, left = dict(weights), room
    while free:
        tot = sum(free.values())
        trial = {k: left * v / tot if tot > 0 else left / len(free) for k, v in free.items()}
        low = [k for k, a in trial.items() if a < least - 1e-9]
        if not low:
            out.update(trial)
            break
        for k in low:
            out[k] = least
            left -= least
            del free[k]
    return out


def _home_floors(blocks: list) -> tuple[dict, dict]:
    """The floors that homes share ({(block, floor): area left for homes}) and the homes ({key: floors, levels, area,
    sizable})."""
    floors: dict = {}
    homes: dict = {}
    for bi, blk in enumerate(blocks):
        core = blk.get("core")
        usable = blk["footprint_m2"] * (1 - core["width_m"] / blk["width_m"]) if core else blk["footprint_m2"]
        units = {u["key"]: u for u in blk["unit_list"]}
        sz = _sizable(blk)
        for fi, f in enumerate(blk["floors"]):
            keys = f["units"]
            if not keys:
                continue
            cells = [k for k in keys if (units.get(k) or {}).get("kind")]
            floors[(bi, fi)] = usable - len(cells) * usable / len(keys)
            for k in keys:
                if k in cells or k not in units:
                    continue
                hm = homes.setdefault(k, {"floors": [], "levels": int(units[k].get("levels") or 1), "area": float(units[k]["area_est_m2"]), "sizable": sz,
                                          "least": _least_m2(blk) if sz else 0.0})
                hm["floors"].append((bi, fi))
    return floors, homes


def _assign(blocks: list, counts: dict) -> tuple[dict, bool]:
    """Which home is which type: largest types first, each to the home whose floors keep the most room (a home on a
    floor that can be split carries its type's minimum share there; on one that cannot, the home's own area must reach
    the minimum). True where every home reaches its type's minimum."""
    floors, homes = _home_floors(blocks)
    if sum(counts.get(t, 0) for t in MIX_TYPES) != len(homes):
        return {}, False
    t_of: dict = {}
    left = dict(counts)

    def reserve() -> float:
        return float(TYPE_MIN_M2[1] if left.get(1, 0) > 0 else TYPE_MIN_M2[0])

    def load(extra: tuple | None = None) -> dict:
        r, w = reserve(), {f: 0.0 for f in floors}
        for k, hm in homes.items():
            if not hm["sizable"]:
                continue
            t = extra[1] if extra and extra[0] == k else t_of.get(k)
            need = float(TYPE_MIN_M2[t]) if t is not None else r
            for f in hm["floors"]:
                # a home on a floor split across is at least MIN_UNIT_WIDTH_M wide, whatever its type asks
                w[f] += max(need / hm["levels"], hm["least"])
        return w
    for t in MIX_ORDER:
        for _ in range(counts.get(t, 0)):
            best, score = None, None
            for k, hm in homes.items():
                if k in t_of or (t == 0 and hm["levels"] != 1):
                    continue
                if hm["sizable"]:
                    w = load((k, t))
                    s = min(floors[f] - w[f] for f in hm["floors"])
                else:
                    if hm["area"] + 1e-6 < TYPE_MIN_M2[t]:
                        continue
                    s = hm["area"] - TYPE_MIN_M2[t]
                if score is None or s > score + 1e-9:
                    best, score = k, s
            if best is None:
                return t_of, False
            t_of[best] = t
            left[t] -= 1
    w = load()
    ok = all(floors[f] + 1e-6 >= w[f] for f in floors if any(f in hm["floors"] and hm["sizable"] for hm in homes.values()))
    return t_of, ok


def _size_homes(blocks: list, t_of: dict) -> None:
    """The homes on each floor that can be split sized by their types: the floor's area for homes in proportion to each
    home's minimum (spread over its floors); `shares` on the floor are the share of its width each key takes. Each
    home's area and bedrooms follow. Mutates the blocks."""
    floors, homes = _home_floors(blocks)
    area = {k: 0.0 for k in homes}
    for bi, blk in enumerate(blocks):
        if not _sizable(blk):
            continue
        units = {u["key"]: u for u in blk["unit_list"]}
        usable = blk["footprint_m2"]
        for fi, f in enumerate(blk["floors"]):
            keys = f["units"]
            if not keys:
                continue
            w = {k: TYPE_MIN_M2[t_of[k]] / homes[k]["levels"] for k in keys if k in homes and k in t_of}
            tot = sum(w.values())
            if tot <= 0:
                continue
            cell = usable / len(keys)
            room = floors[(bi, fi)]
            # in proportion to the types' minimums, none narrower than a home may be (8 Dec 2026)
            got = _spread(room, w, _least_m2(blk))
            shares = []
            for k in keys:
                a = got[k] if k in w else cell
                shares.append(round(a / usable, 4))
                if k in w:
                    area[k] += a
            f["shares"] = shares
        for k, u in units.items():
            if k in area and k in t_of and area[k] > 0:
                u["area_est_m2"] = area[k]
    for blk in blocks:
        for u in blk["unit_list"]:
            if u.get("kind") or u["key"] not in t_of:
                continue
            u.update(_beds_of(t_of[u["key"]], u["area_est_m2"]))
            u["cap"] = t_of[u["key"]] if t_of[u["key"]] >= 1 else max(1, u.get("cap") or 1)
            u["upgraded"] = False


def _family_fit(blocks: list, dwellings: list, need: int) -> dict | None:
    """The tool's own mix brought up to the family-unit minimum (2.2.8) where a mix that meets it fits (9 Dec 2026,
    Kai: "yes you should make that the default"). The even split of a floor left every one-bedroom just under a two-
    bedroom's 65 m², so none could be made one; here the homes are sized by their types, as a mix asked is: as many
    one-bedrooms (then studios) as the minimum lacks become two-bedrooms, and only where the floor area asks it, the
    fewest other one-bedrooms become studios. The types, the blocks sized (mutated); None where no such mix fits, and
    then nothing is changed."""
    have = {t: sum(1 for u in dwellings if min(3, int(u["beds"])) == t) for t in MIX_TYPES}
    add = need - have[2] - have[3]
    if add <= 0:
        return None
    from1 = min(add, have[1])
    if add - from1 > have[0]:
        return None
    base = {3: have[3], 2: have[2] + add, 1: have[1] - from1, 0: have[0] - (add - from1)}
    for s in range(base[1] + 1):
        t_of, ok = _assign(blocks, {**base, 1: base[1] - s, 0: base[0] + s})
        if ok:
            _size_homes(blocks, t_of)
            return _in_size_order(blocks, t_of)
    return None


def _in_size_order(blocks: list, t_of: dict) -> dict:
    """No home drawn larger than a home of more bedrooms (9 Dec 2026, Kai: "why is a studio more than one bedroom in
    size"). `_assign` gives each type the home whose floors keep the most room, and `_size_homes` then splits each floor
    by the types' minimums, so a studio alone on the ground floor beside the common room took that floor's whole half
    (62 m²) while the one-bedrooms above shared theirs with a two-bedroom (46 m²). Where a type with fewer bedrooms is
    drawn larger than one with more, the two homes (of the same number of floors) swap types and the floors are sized
    again; a swap is kept only where it leaves fewer such pairs and every home still reaches its type's minimum.
    Mutates the blocks; returns the types."""
    homes = {u["key"]: u for b in blocks for u in b["unit_list"] if not u.get("kind") and u["key"] in t_of}
    levels = {k: int(u.get("levels") or 1) for k, u in homes.items()}

    def inverted(t: dict) -> list:
        a = {k: float(u["area_est_m2"]) for k, u in homes.items()}
        return sorted(((a[i] - a[j], i, j) for i in t for j in t
                       if t[i] < t[j] and levels[i] == levels[j] and a[i] > a[j] + 1.0), reverse=True)

    def fits(t: dict) -> bool:
        return all(float(homes[k]["area_est_m2"]) + 1e-6 >= TYPE_MIN_M2[t[k]] for k in t if k in homes)
    now = inverted(t_of)
    for _ in range(12):
        if not now:
            break
        for _gap, i, j in now:
            trial = {**t_of, i: t_of[j], j: t_of[i]}
            _size_homes(blocks, trial)
            after = inverted(trial)
            if fits(trial) and len(after) < len(now):
                t_of, now = trial, after
                break
        else:
            _size_homes(blocks, t_of)
            break
    return t_of


def _blocks_for_total(eff: list, by_total: dict, total: int, first: list, access: dict) -> list | None:
    pick = by_total.get(total)
    if not pick:
        return None
    out, nxt = [], 1
    for i, b in enumerate(eff):
        blk, nxt = _block_for(b, pick["picks"][i], nxt, first if i == 0 else None,
                              "core" if access["key"] == "core" and b["key"] != "rear" else "exterior")
        out.append(blk)
    return out


def mix_room(eff: list, all_: list, counts: dict, cap: int, first: list, access: dict) -> dict:
    """What the floor area holds: for each type the most homes of it that fit with the other counts as they are (under
    the tenure's cap on homes), the floor area for homes, and an example of what is buildable (as many three-bedrooms as
    fit, then two-bedrooms, one-bedrooms and studios)."""
    by_total = {a["total"]: a for a in all_}
    cache: dict = {}

    def fits(c: dict) -> bool:
        key = tuple(c.get(t, 0) for t in MIX_TYPES)
        if key not in cache:
            total = sum(key)
            blks = _blocks_for_total(eff, by_total, total, first, access) if 0 < total <= cap else None
            cache[key] = bool(blks) and _assign(blks, c)[1]
        return cache[key]
    best = all_[-1]["total"] if all_ else 0
    blks = _blocks_for_total(eff, by_total, best, first, access) if best else None
    home_m2 = sum(_home_floors(blks)[0].values()) if blks else 0.0

    def most(t: int, c: dict) -> int:
        others = sum(v for s, v in c.items() if s != t)
        hi = min(cap - others, int((home_m2 - sum(TYPE_MIN_M2[s] * v for s, v in c.items() if s != t)) // TYPE_MIN_M2[t]) if home_m2 else 0)
        for n in range(max(0, hi), 0, -1):
            if fits({**c, t: n}):
                return n
        return 0
    c = {t: max(0, int(counts.get(t, 0) or 0)) for t in MIX_TYPES}
    room = {"max" + str(t): most(t, c) for t in MIX_TYPES}
    ex = {t: 0 for t in MIX_TYPES}
    for t in MIX_TYPES:
        ex[t] = most(t, ex)
    # and each type alone, before the architect has set any count: what the chooser offers first
    none = {t: 0 for t in MIX_TYPES}
    room.update(example={MIX_KEYS[t]: ex[t] for t in MIX_TYPES}, home_m2=round(home_m2, 1), cap=cap, fits=fits(c) if sum(c.values()) else None,
                min_m2=dict(TYPE_MIN_M2), alone={"max" + str(t): most(t, none) for t in MIX_TYPES})
    return room


def _floor_name(f: int) -> str:
    return ["Ground", "Second", "Third", "Fourth"][f] if f < 4 else "Level " + str(f + 1)


def _layout_text(c: dict, b: dict, ground_cells: list | None = None) -> str:
    """The form in a sentence. `ground_cells` (_ground_cells) are the ground cells given to a shop, a day care or the
    residents' shared rooms: said by name, not counted as flats (8 Dec 2026: "2 ground-floor flats" read over a common
    room and one flat)."""
    cell_w, cell_d, nf = b["width_m"] / c["across"], b["depth_m"] / c["deep"], _floors_of(b)
    cell = _fmt(cell_w, 1) + " x " + _fmt(cell_d, 1) + " m"
    gc = [x for x in (ground_cells or []) if x]
    k = len(gc)
    nm = str(gc[0]["name"]).lower() if k else ""
    shared = (str(k) + " " + nm + "s" if k > 1 else ("an " if nm[:1] in "aeiou" else "a ") + nm) if k else ""

    def ground(n: int, word: str) -> str:
        homes = n - k
        flats = str(homes) + " " + word + ("s" if homes > 1 else "")
        return shared if k and homes <= 0 else flats + " and " + shared if k else flats
    if c["layout"] == "townhouse":
        return ground(c["cells"], "townhouse") + " of " + cell + " over " + str(nf) + " levels."
    mixed = bool(c.get("mixed"))
    g_n = c["cells"] - 1 if mixed else c["cells"]
    g_cell = _fmt(b["width_m"] / max(1, g_n), 1) + " x " + _fmt(cell_d, 1) + " m" if mixed else cell
    if c["layout"] == "flats_over":
        return (ground(g_n, "ground-floor flat") + " of " + g_cell + " under " + str(c["cells"]) + " unit"
                + ("s" if c["cells"] > 1 else "") + " of " + cell + " on the " + str(nf - 1) + " floors above.")
    if mixed:
        return (ground(g_n, "wider flat") + " of " + g_cell + " on the ground floor and " + str(c["cells"]) + " flat"
                + ("s" if c["cells"] > 1 else "") + " of " + cell + " per upper floor.")
    return (str(c["cells"]) + " flat" + ("s" if c["cells"] > 1 else "") + " of " + cell + " per floor on " + str(nf) + " floor"
            + ("s" if nf > 1 else "") + "." + (" On the ground floor " + shared + " in place of " + ("a flat" if k == 1 else str(k) + " flats") + "." if k else ""))


def _block_for(b: dict, c: dict, start: int, ground_cells: list | None, access: str) -> tuple[dict, int]:
    """One building laid out as candidate `c`. `ground_cells`: the cells its ground floor gives to a shop, a day care
    or the residents' shared rooms (_ground_cells), first along the floor; in a row of townhouses each is a whole row."""
    nf = _floors_of(b)
    gc = [x for x in (ground_cells or []) if x]
    gkeys = [x["key"] for x in gc]
    split = "grid" if c["deep"] == 2 else "across"
    cols, cells = c["across"], c["cells"]
    floors: list = []
    unit_list: list = []
    nxt = [start]
    keys_upper: list = []
    core = None
    if access == "core" and core_fits(b, c):
        cw = CORE_W / b["width_m"]
        core = {"a0": (1 - cw) / 2, "a1": (1 + cw) / 2, "width_m": CORE_W} if c["across"] == 2 else {"a0": 0, "a1": cw, "width_m": CORE_W}

    def new_key() -> str:
        k = "U" + str(nxt[0])
        nxt[0] += 1
        return k
    mixed = bool(c.get("mixed"))
    n_ground = cells - 1 if mixed else cells
    g_count = n_ground - len(gc)
    if c["layout"] == "townhouse":
        # a row's shared house runs from the ground to the roof, as its homes do
        keys_ground = list(gkeys) + [new_key() for _ in range(cells - len(gc))]
        for f in range(nf):
            floors.append({"name": _floor_name(f), "units": list(keys_ground), "split": split, "cols": cols})
    elif c["layout"] == "flats_over":
        g = list(gkeys)
        for _ in range(g_count):
            g.append(new_key())
        for _ in range(cells):
            keys_upper.append(new_key())
        floors.append({"name": _floor_name(0), "units": g, "split": "across" if mixed else split, "cols": cols})
        for f in range(1, nf):
            floors.append({"name": _floor_name(f), "units": list(keys_upper), "split": split, "cols": cols})
    else:   # stacked
        for f in range(nf):
            ks = list(gkeys) if f == 0 else []
            for _ in range(g_count if f == 0 else cells):
                ks.append(new_key())
            floors.append({"name": _floor_name(f), "units": ks, "split": "across" if f == 0 and mixed else split, "cols": cols})
    if core:
        for f in floors:
            f["core"] = dict(core)
    # areas per unit -> bedrooms (the core's share of the footprint belongs to no unit)
    areas: dict = {}
    usable = b["footprint_m2"] * (1 - core["width_m"] / b["width_m"]) if core else b["footprint_m2"]
    for f in floors:
        for k in f["units"]:
            areas[k] = areas.get(k, 0.0) + usable / len(f["units"])
    for x in gc:
        # its floor is the cell's share of the footprint on each floor it takes (a shared room is no dwelling unit)
        unit_list.append({"key": x["key"], "name": x["name"], "kind": x["kind"], "beds": 0, "baths": 0,
                          "area_est_m2": areas.get(x["key"], 0.0), "levels": sum(1 for f in floors if x["key"] in f["units"])})
    for k, a in areas.items():
        if k in gkeys:
            continue
        bd = _beds_for(a)
        unit_list.append({"key": k, "beds": bd["beds"], "baths": bd["baths"], "den": bool(bd["den"]), "area_est_m2": a,
                          "levels": sum(1 for f in floors if k in f["units"])})
    unit_list.sort(key=lambda u: (0, gkeys.index(u["key"])) if u.get("kind") else (1, int(u["key"][1:])))
    block = {"key": b["key"], "name": b["name"],
             "design": {"key": "bylaw", "name": "By-law form: " + LAYOUTS[c["layout"]], "slug": None, "layout": _layout_text(c, b, gc)}, "part": None,
             "width_m": b["width_m"], "depth_m": b["depth_m"], "trimmed_from_m": b.get("trimmed_from_m"), "storeys": nf,
             "height_m": b["height_m"], "height_mid_m": b["height_m"], "footprint_m2": b["footprint_m2"], "gfa_m2": b["footprint_m2"] * nf,
             "units": sum(1 for u in unit_list if not u.get("kind")), "unit_list": unit_list, "floors": floors, "layout": c["layout"],
             "rotated": False, "n": None, "core": core,
             "x": b["x"], "y": b["y"], "w": b["w"], "d": b["d"]}
    if b.get("narrowed_from_m"):
        block["narrowed_from_m"] = b["narrowed_from_m"]     # narrowed for FSR 1.00 once the depth was at its least (effective)
    return block, nxt[0]


def _check(name: str, ok: bool, detail: str, clause: str) -> dict:
    return {"name": name, "ok": bool(ok), "detail": detail, "clause": clause or ""}


R11_FAMILY_CLAUSE = "s." + UNIT_RULES["family_min"]["clause"]


def _most_meeting_family(form: dict, ev: dict, o: dict, all_: list) -> int:
    """The most homes whose layout, in the tool's own mix, meets the family-unit minimum; the most of all if none does."""
    for a in reversed(all_):
        cf = configure(form, ev, dict(o, units=a["total"], mix=None))
        if all(ch["ok"] for ch in cf["checks"] if ch["name"] == "family units"):
            return a["total"]
    return all_[-1]["total"]


def configure(form: dict, ev: dict, opts: dict | None = None) -> dict:
    """The option for opts["units"] dwellings (default: the most the tenure allows here) with the tenure, ground use
    and access given."""
    o = _norm_opts(opts)
    tenure, ground, access = o["tenure"], _ground_of(o["ground"]), _access_of(o["access"])
    # rowhouses (HOMES_AS "rows"): a home from the ground to the roof leaves no floor for a shop or day care under it,
    # and no upper home for a stair to reach; what was asked of either is said and set aside. The residents' shared
    # space stays: it is a whole row, the common house (8 Dec 2026, the cohousing walk-through)
    rows_note = None
    if o["homes_as"] == "rows":
        shop = bool(ground["cell"]) and ground["cell"]["kind"] != "common"
        set_aside = ([ground["name"].lower() + " on the ground floor"] if shop else []) + ([access["name"].lower()] if access["key"] != "exterior" else [])
        if set_aside:
            rows_note = ROWS_NOTE + ", so " + " and ".join(set_aside) + " " + ("are" if len(set_aside) > 1 else "is") + " set aside."
        if shop:
            ground = _ground_of("residential")
        access = _access_of("exterior")
        o = dict(o, ground=ground["key"], access="exterior")
    first = _first_cells(o)
    form = form or {}
    # one stair between the buildings is the courtyard form's alone, and only where the courtyard holds it: elsewhere
    # each building's upper units use their own exterior stair, and a note says why
    fell_back = None
    if access["key"] == "between" and form.get("status") == "ok" and ev and ev.get("status") == "ok":
        spec = between_stair(effective(form, ev, o)["buildings"]) if form.get("scheme") == "courtyard" else None
        if not spec or not spec["fits"]:
            other = {"single": "one building", "side_by_side": "two buildings side by side"}.get(form.get("scheme"), "this form")
            fell_back = ("One exit stair between the buildings needs the courtyard form, not " + other
                         if not spec else "One exit stair between the buildings does not fit: " + spec["why"]) + "; the upper units use an exterior stair and walkway instead."
            access = _access_of("exterior")
            o = dict(o, access="exterior")
    out: dict = {"key": None, "name": None, "kind": "bylaw", "source": "bylaw", "dims_like": form.get("dims_like") or form.get("scheme"),
                 "blocks": [], "gaps": form.get("gaps") or [], "checks": [], "notes": [fell_back] if fell_back else [], "tenure": tenure, "ground_use": ground["key"],
                 "access": access["key"], "units": 0, "ok": False, "reason": None, "mix": None, "achievable": []}
    out["homes_as"] = o["homes_as"]
    if rows_note:
        out["notes"].append(rows_note)
    if not ev or ev.get("status") != "ok" or form.get("status") != "ok" or not form.get("buildings"):
        out["reason"] = "No form to configure."
        return out
    lim = max_units(ev, tenure)
    eff, all_ = effective(form, ev, o), achievable(form, ev, o)
    out["gaps"] = eff["gaps"]
    if not all_:
        out["reason"] = ("No unit layout fits these buildings (units need at least " + _num(MIN_UNIT_WIDTH_M) + " m of width"
                         + (" beside the " + _num(CORE_W) + " m core" if access["key"] == "core" else "") + ").")
        return out
    full = o["mix"] is not None and "b1" in o["mix"]
    asked = {t: o["mix"][MIX_KEYS[t]] for t in MIX_TYPES} if full else None
    want = sum(asked.values()) if full else (o["units"] or all_[-1]["total"])
    if not full and not o["units"] and any(x.get("kind") == "common" for x in first):
        # the residents' shared rooms take ground cells, and the most homes left can be one-bedrooms too small to meet
        # the family-unit minimum (2.2.8): the tool's pick is then the most homes that meet it (8 Dec 2026: two shared
        # rooms on a 10 m lot offered four 62 m2 one-bedrooms, "0 of 4" family units)
        meets = _most_meeting_family(form, ev, o, all_)
        if meets < want:
            out["notes"].append("The tool's pick is " + str(meets) + " homes, not " + str(want) + ": with the shared rooms on the ground floor, "
                                + str(want) + " homes would leave too few with 2 or more bedrooms (" + R11_FAMILY_CLAUSE + ").")
            want = meets
    pick = next((a for a in all_ if a["total"] == want), None)
    if pick is None:
        best = None
        for a in all_:
            if a["total"] <= want and (best is None or a["total"] > best["total"]):
                best = a
        pick = best or all_[0]
        out["notes"].append(str(want) + " units cannot be laid out in these buildings; " + str(pick["total"]) + " shown.")
    nxt = 1
    for i, b in enumerate(eff["buildings"]):
        blk, nxt = _block_for(b, pick["picks"][i], nxt, first if i == 0 else None,
                              "core" if access["key"] == "core" and b["key"] != "rear" else "exterior")
        out["blocks"].append(blk)
        if access["key"] == "core" and not blk["core"]:
            out["notes"].append(b["name"] + ": no internal core (" + ("a rear building is reached from the courtyard" if b["key"] == "rear" else "the layout needs more than two units across, or the building is too shallow for the stair") + "); its upper units use an exterior stair and walkway.")
    if access["key"] == "core":
        out["notes"].append(access["note"])
    if access["key"] == "between":
        spec = between_stair(eff["buildings"])
        entries = {b["key"]: _upper_entries(b) for b in out["blocks"]}
        floors_w = lambda ks: " and ".join(str(f + 1) for f in ks)
        out["between"] = {**spec, "levels": entries}
        out["notes"].append(access["note"])
        if not any(entries.values()):
            out["notes"].append("Every unit in these layouts is entered at grade, so the stair between the buildings serves none and is not drawn.")
        else:
            out["notes"].append("The stair between the buildings: two " + _num(spec["flight_m"]) + " m flights side by side, " + _num(spec["stair_d_m"]) + " x "
                                + _num(spec["stair_l_m"]) + " m with its landings, for the taller floor-to-floor of the two buildings (" + _num(spec["floor_to_floor_m"])
                                + " m); a " + _num(spec["walk_m"]) + " m open walkway along the courtyard face "
                                + ", and ".join("of the " + b["name"].lower() + " on level" + ("s " if len(entries[b["key"]]) > 1 else " ") + floors_w(entries[b["key"]])
                                                for b in out["blocks"] if entries[b["key"]])
                                + ". The walkways and the stair are outside and open, so they are not counted as floor area here; the by-law's own reading of them is not checked.")
    out["notes"].extend(eff["notes"])
    out["units"] = sum(b["units"] for b in out["blocks"])
    need, dwellings = family_min(out["units"], tenure), []
    for b in out["blocks"]:
        for u in b["unit_list"]:
            if u.get("kind"):
                continue
            u["cap"] = _capacity_of(u)
            if u["beds"] > u["cap"]:
                u.update(_beds_of(u["cap"], u["area_est_m2"]))
            dwellings.append(u)
    if full:
        # the counts asked, cut back where the homes laid out are fewer or the floor area does not hold them: three-
        # bedrooms first kept, then two-bedrooms, studios, the rest one-bedrooms
        n = len(dwellings)
        c = dict(asked)
        if sum(c.values()) != n or not _assign(out["blocks"], c)[1]:
            c = {3: 0, 2: 0, 0: 0}
            for t in (3, 2, 0):
                for k in range(min(asked[t], n - sum(c.values())), -1, -1):
                    trial = {**c, t: k}
                    trial[1] = n - sum(trial.values())
                    if _assign(out["blocks"], trial)[1]:
                        c[t] = k
                        break
            c[1] = n - sum(c[t] for t in (3, 2, 0))
            words = ", ".join(str(c[t]) + " x " + TYPE_NAMES[t] for t in MIX_TYPES if c[t])
            out["notes"].append("The mix asked (" + ", ".join(str(asked[t]) + " x " + TYPE_NAMES[t] for t in MIX_TYPES if asked[t])
                                + ") does not fit the floor area of these buildings; laid out as " + words + ".")
        t_of, _ = _assign(out["blocks"], c)
        _size_homes(out["blocks"], t_of)
        t_of = _in_size_order(out["blocks"], t_of)
        out["mix"] = {"b3": c[3], "b2": c[2], "b1": c[1], "b0": c[0], "custom": True, "by_area": True,
                      **({"asked": {MIX_KEYS[t]: asked[t] for t in MIX_TYPES}} if c != asked else {})}
    elif o["mix"] is not None:
        out["mix"] = apply_mix(dwellings, o["mix"])
    fam = sum(1 for u in dwellings if u["beds"] >= 2)
    # 2.2.8: minimum number of 2+ bedroom units; in the automatic mix the largest one-bedrooms are upgraded when it falls short
    if o["mix"] is None and fam < need:
        for u in sorted([u for u in dwellings if u["beds"] < 2 and u["cap"] >= 2], key=lambda u: -u["area_est_m2"])[:need - fam]:
            u["beds"], u["baths"], u["upgraded"] = 2, 1, True
            fam += 1
    if o["mix"] is None and fam < need and _family_fit(out["blocks"], dwellings, need):
        fam = sum(1 for u in dwellings if u["beds"] >= 2)
        out["notes"].append("The homes are sized by their types so that " + str(fam) + " have 2 or more bedrooms, the family-unit minimum ("
                            + R11_FAMILY_CLAUSE + "); split evenly, none was large enough for a second bedroom.")
    if o["mix"] is None:
        out["mix"] = {"b3": sum(1 for u in dwellings if u["beds"] == 3), "b2": sum(1 for u in dwellings if u["beds"] == 2),
                      "b1": sum(1 for u in dwellings if u["beds"] == 1), "b0": sum(1 for u in dwellings if u["beds"] == 0), "custom": False}
    ml = mix_limits(dwellings, out["mix"]["b3"], out["mix"]["b2"])
    out["mix"]["limits"] = {"max3": ml["max3"], "max2": ml["max2"], "max0": ml["max0"], "min_m2": dict(TYPE_MIN_M2)}
    # what the floor area holds with this mix: each type's most with the others as they are (the architect's chooser)
    out["mix"]["limits"]["room"] = mix_room(eff["buildings"], all_, {t: out["mix"][MIX_KEYS[t]] for t in MIX_TYPES}, lim["value"], first, access)
    R = UNIT_RULES
    out["checks"].append(_check("units", out["units"] <= lim["value"], str(out["units"]) + " dwelling units; maximum " + str(lim["value"]) + " for " + _tenure_of(tenure)["name"].lower(), lim["clause"]))
    out["checks"].append(_check("family units", fam >= need, str(fam) + " units with 2 or more bedrooms; minimum " + str(need) + " for " + str(out["units"]) + " units, " + ("rental" if tenure == "rental" else "other tenure"), R["family_min"]["clause"]))
    gfa = sum(b["gfa_m2"] for b in out["blocks"])
    fsr = gfa / ev["area"]
    out["checks"].append(_check("floor area", fsr <= R["fsr_max"]["value"] + 1e-3,
                                "every storey full: " + str(_round(gfa)) + " m2 on " + str(_round(ev["area"])) + " m2 = FSR " + _fmt(fsr, 2) + " (cap " + _num(R["fsr_max"]["value"])
                                + "; the by-law's exclusions such as " + _num(R["stair_exclusion"]["value"]) + " m2 per stacked unit [" + _first(R["stair_exclusion"]["clause"]) + "] are not modelled)",
                                R["fsr_max"]["clause"]))
    out["ok"] = all(c["ok"] for c in out["checks"])
    out["reason"] = "fits" if out["ok"] else "; ".join(c["name"] + ": " + c["detail"] + " [" + c["clause"] + "]" for c in out["checks"] if not c["ok"])
    names: list = []
    for b in out["blocks"]:
        if LAYOUTS[b["layout"]] not in names:
            names.append(LAYOUTS[b["layout"]])
    shared = [u for u in (out["blocks"][0]["unit_list"] if out["blocks"] else []) if u.get("kind") == "common"]
    out["name"] = str(out["units"]) + " units, " + " + ".join(names).lower() + (", " + _cells_words(shared) if shared else (", " + ground["cell"]["name"].lower() + " at ground" if ground["cell"] else ""))
    out["key"] = ("bylaw_" + str(out["units"]) + "_" + tenure + "_" + ground["key"] + "_" + access["key"] + "_" + "-".join(b["layout"] for b in out["blocks"])
                  + ("_c" + str(len(shared)) if len(shared) > 1 else ""))
    if shared:
        out["common"] = len(shared)
        out["notes"].append("Shared, not homes: " + _cells_words(shared) + ", about " + str(_round(sum(u["area_est_m2"] for u in shared)))
                            + " m2 of the floor area. A shared room is no dwelling unit, so the homes do not count it; the floor area does.")
    if ground["cell"]:
        out["notes"].append(ground["note"])
    m = out["mix"]
    out["notes"].append("Tenure: " + _tenure_of(tenure)["name"] + " [" + lim["clause"] + "]. "
                        + ("Unit mix set by hand (" + ", ".join(str(m["b" + str(t)]) + " x " + TYPE_NAMES[t] for t in (3, 2, 1, 0))
                           + "); each type's limit is what the floor area still holds with the other counts as they are, a 3-bed from "
                           + str(TYPE_MIN_M2[3]) + " m2, a 2-bed from " + str(TYPE_MIN_M2[2]) + ", a 1-bed from " + str(TYPE_MIN_M2[1]) + " and a studio from "
                           + str(TYPE_MIN_M2[0]) + "; the homes on a floor share it in proportion to those areas (equal where the floor is two homes deep or has a stair core), and studios are single-level units."
                           if m["custom"] and m.get("by_area") else
                           "Unit mix set by hand (" + ", ".join(str(m["b" + str(t)]) + " x " + TYPE_NAMES[t] for t in (3, 2, 1, 0))
                           + "); the limits are what the rooms of each unit can hold (three bedrooms, two, one) with the area floors of a 3-bed at "
                           + str(TYPE_MIN_M2[3]) + " m2 and a 2-bed at " + str(TYPE_MIN_M2[2]) + "; studios are single-level units."
                           if m["custom"] else
                           "Bedrooms follow each unit's area (3-bed from " + str(TYPE_MIN_M2[3]) + " m2, 2-bed from " + str(TYPE_MIN_M2[2]) + ", 1-bed from "
                           + str(TYPE_MIN_M2[1]) + ", studio below), held to what its rooms can hold.")
                        + " " + R["source"]["note"])
    out["notes"].append(_CAPACITY_SENTENCE)
    out["achievable"] = [a["total"] for a in all_]
    return out


def option_lines(o: dict) -> list:
    L = ["UNIT CONFIGURATION (by-law form): " + str(o.get("name"))]
    for b in o.get("blocks") or []:
        L.append("  " + b["name"] + ": " + b["design"]["layout"] + " Units: " + ", ".join(u["key"] + (" " + u["name"] if u.get("kind") else " " + str(u["beds"]) + "-bed") for u in b["unit_list"]))
    for c in o.get("checks") or []:
        L.append("  " + ("OK  " if c["ok"] else "FAIL") + " " + c["name"] + ": " + c["detail"] + " [" + c["clause"] + "]")
    for n in o.get("notes") or []:
        L.append("  " + n)
    return L


def _cells_words(cells: list) -> str:
    """The ground cells that are not homes, in words: "a common room at ground", "2 common rooms at ground", "a common
    house" (a whole row)."""
    if not cells:
        return ""
    name = str(cells[0]["name"]).lower()
    row = (cells[0].get("levels") or 1) > 1
    many = len(cells) > 1
    return (str(len(cells)) + " " + name + ("s" if many else "") if many else ("an " if name[:1] in "aeiou" else "a ") + name) + ("" if row else " at ground")


def _unit_mix(o: dict) -> str:
    """A short mix line in the manner of Lotwise's unitMix: "4 x 1-bed, 4 x 2-bed". Only dwellings: a shop, a day care
    or the residents' shared room is no dwelling unit (8 Dec 2026, the cohousing walk-through read "1 x common room" in
    the dwelling count), and `_cells_line` says them."""
    counts: dict = {}
    for b in o.get("blocks") or []:
        for u in b["unit_list"]:
            if not u.get("kind"):
                counts[u["beds"]] = counts.get(u["beds"], 0) + 1
    parts = [str(counts[t]) + " x " + TYPE_NAMES[t] for t in (0, 1, 2, 3) if counts.get(t)]
    return ", ".join(parts)


def _cells_line(o: dict) -> str:
    """The cells that are not dwellings, with their floor: "Common room 28 m2, Common room 28 m2"."""
    return ", ".join(u["name"] + " " + str(_round(u.get("area_est_m2") or 0)) + " m2" for b in o.get("blocks") or [] for u in b["unit_list"] if u.get("kind"))


# ------------------------------------------------------------------ statistics (summary.js)


def _cap1(s: str) -> str:
    return s[:1].upper() + s[1:]


def stats(ev: dict, form: dict | None, option: dict | None) -> dict:
    """The development statistics that need no room plans or site plan. Footprints and coverage are those of the
    configured blocks (after any FSR trim) when an option is given, else of the form."""
    R, FR, U = RULES, FORM_RULES, UNIT_RULES
    rows: list = []

    def row(figure: str, value: str, limit: str | None = None, ok: bool | None = None, clause: str = "") -> None:
        rows.append({"figure": figure, "value": value, "limit": limit, "ok": ok, "clause": clause})
    if not ev or ev.get("status") != "ok":
        return {"fsr": None, "coverage": None, "gfa_m2": None, "footprint_m2": None, "rows": rows}
    o = option if option and option.get("blocks") else None
    blds = form["buildings"] if form and form.get("status") == "ok" else []
    row("Site area", _fmt(ev["area"], 1) + " m2")
    row("Frontage", _fmt(ev["frontage"], 2) + " m")
    row("Site depth", _fmt(ev["site_depth"], 2) + " m")
    row("Unit band", "up to " + str(ev["band"]["max_units"]) + " units", clause=_first(ev["band"]["clause"]))
    row("Permitted envelope", _fmt(ev["env_width"], 2) + " x " + _fmt(ev["env_depth"], 2) + " m, " + _num(ev["height"]) + " m / " + _num(ev["storeys"]) + " storeys")
    row("Controlling constraint", ev.get("controlling") or ev.get("depth_controlled_by") or "")
    sb = ev.get("setbacks") or {}
    back = ev.get("back_as_side")
    # the yards the envelope stands on; a typed yard under the schedule's minimum leaves the row unmet (9 Dec 2026)
    typed = ev.get("yards_asked") or {}
    mins = {"front": R["front_yard_m"]["value"], "side": R["side_yard_m"]["value"], "rear": R["side_yard_m"]["value"] if back else R["rear_yard_m"]["value"]}
    if form and form.get("scheme") == "courtyard":
        mins["rear"] = FR["courtyard_rear_yard_m"]["value"]
    short = [k for k, v in typed.items() if v < mins[k] - 1e-9]
    yv = {k: sb.get(k, mins[k]) for k in mins}
    if form and form.get("scheme") == "courtyard":
        yv["rear"] = typed.get("rear", mins["rear"])     # the courtyard form's own rear yard, not the 10.7 m
    row("Yards", "front " + _num(yv["front"]) + " m, sides " + _num(yv["side"]) + " m, "
        + ("back " + _num(yv["rear"]) + " m (a side yard)" if back else "rear " + _num(yv["rear"]) + " m")
        + (" (" + ", ".join(sorted(typed)) + " typed)" if typed else ""),
        limit=("at least " + ", ".join(k + " " + _num(mins[k]) + " m" for k in short)) if short else None,
        ok=(not short) if typed else None,
        clause=_first(R["front_yard_m"]["clause"]) + ", " + _first(R["side_yard_m"]["clause"]) + ("" if back else ", " + _first(R["rear_yard_m"]["clause"])))
    if ev.get("depth_note"):
        row("Site depth minimum", "not applied: the lot is fronted on its long side, the back read as a side yard; to confirm with the City",
            clause=_first(R["min_site_depth_m"]["clause"]))
    shown = o["blocks"] if o else blds
    fp = sum(b["footprint_m2"] for b in shown)
    # a CMHC catalogue design (cmhc_catalogue.laid_out) states its own gross building area, as Lotwise's summary reads it
    cat = bool(o and o.get("source") == "cmhc" and o.get("gfa_m2"))
    gfa = o["gfa_m2"] if cat else sum(b.get("gfa_m2") or 0 for b in o["blocks"]) if o else sum(b["footprint_m2"] * b["storeys"] for b in blds)
    row("Option", _cap1(o["name"] if o else (form["name"] if form else "Permitted envelope")))
    hm, rh = R["max_height_m"], FR["rear_building_height_m"]
    for b in shown:
        lim_h, lim_s, cl = (rh["value"], rh["storeys"], rh["clause"]) if b["key"] == "rear" else (hm["value"], hm["storeys"], hm["clause"])
        row(b["name"], _fmt(b["width_m"], 2) + " x " + _fmt(b["depth_m"], 2) + " m, " + _fmt(b["footprint_m2"], 1) + " m2, " + _num(b["height_m"]) + " m / " + _num(b["storeys"]) + (" storey" if b["storeys"] == 1 else " storeys"),
            limit=_num(lim_h) + " m / " + _num(lim_s) + " storeys", ok=b["height_m"] <= lim_h + 1e-9 and b["storeys"] <= lim_s, clause=_first(cl))
    # a by-law option's own gaps: a side-by-side gap grows where its buildings were narrowed for FSR (effective)
    for g in (o["gaps"] if o and o.get("source") == "bylaw" and o.get("gaps") else (form.get("gaps") or [])) if form and form.get("status") == "ok" else []:
        mn = g.get("min_m")
        row(_cap1(g["name"].lower()), _fmt(g["value_m"], 2) + " m" + (" (min " + _num(mn) + " m)" if mn else ""),
            limit=(_num(mn) + " m" if mn else None), ok=(g["value_m"] >= mn - 1e-6 if mn else None), clause=g["clause"])
    row("Site coverage", _fmt(fp, 1) + " m2 = " + str(_round(100 * fp / ev["area"])) + "% of the site")
    row("Gross floor area", str(_round(gfa)) + " m2 (" + ("the catalogue's gross building area" if cat else "every storey full") + ")")
    fsr, cap = gfa / ev["area"], FR["fsr_max"]["value"]
    row("FSR", _fmt(fsr, 2) + " (cap " + _fmt(cap, 2) + (", within" if fsr <= cap + 1e-3 else ", OVER the cap") + "); the by-law's exclusions are not modelled",
        limit=_fmt(cap, 2), ok=fsr <= cap + 1e-3, clause=FR["fsr_max"]["clause"])
    if o:
        dw = [u for b in o["blocks"] for u in b["unit_list"] if not u.get("kind")]
        fam = sum(1 for u in dw if u["beds"] >= 2)
        tenure = o.get("tenure") or "other"
        need, lim = family_min(o["units"], tenure), max_units(ev, tenure)
        row("Dwelling units", str(o["units"]) + " (" + _unit_mix(o) + ")", limit=str(lim["value"]), ok=o["units"] <= lim["value"], clause=lim["clause"])
        row("Family units (2+ bedrooms)", str(fam) + " of " + str(o["units"]) + "; minimum " + str(need) + " for " + str(o["units"]) + " units, " + ("rental" if tenure == "rental" else "other tenure"),
            limit=str(need), ok=fam >= need, clause=U["family_min"]["clause"])
        row("Tenure", _tenure_of(tenure)["name"])
        if o.get("ground_use"):
            row("Ground floor", _ground_of(o["ground_use"])["name"])
        if _cells_line(o):
            row("Not dwellings", _cells_line(o) + " (share of the footprint)")
        if dw:
            row("Average unit area", str(_round(sum(u["area_est_m2"] for u in dw) / len(dw))) + " m2 (share of the footprint)")
    return {"fsr": fsr, "coverage": fp / ev["area"], "gfa_m2": gfa, "footprint_m2": fp, "rows": rows}


# ------------------------------------------------------------------ the rule figures, flat


_DESIGN = "Lotwise design assumption (not a by-law figure)"


def _rules_list() -> list:
    R, FR, U = RULES, FORM_RULES, UNIT_RULES
    L: list = []

    def add(figure: str, value: Any, clause: str) -> None:
        L.append({"figure": figure, "value": value, "clause": clause})
    for b in R["bands"]:
        add("Up to " + str(b["max_units"]) + " units: min site area (m2)", b["min_area"], b["clause"])
        add("Up to " + str(b["max_units"]) + " units: min frontage (m)", b["min_frontage"], b["clause"])
    add("3 units: max site area (m2)", R["three_unit_max"]["max_area"], R["three_unit_max"]["clause"])
    add("3 units: max frontage (m)", R["three_unit_max"]["max_frontage"], R["three_unit_max"]["clause"])
    for k, label in (("min_site_depth_m", "Min site depth (m)"), ("front_yard_m", "Front yard (m)"), ("side_yard_m", "Side yard (m)"),
                     ("rear_yard_m", "Rear yard (m)"), ("max_depth_m", "Max building depth (m)"), ("max_width_m", "Max building width (m)"),
                     ("max_height_m", "Max height (m)")):
        add(label, R[k]["value"], R[k]["clause"])
    add("Max storeys", R["max_height_m"]["storeys"], R["max_height_m"]["clause"])
    for k, label in (("courtyard_min_site_depth_m", "Min site depth, courtyard (m)"), ("courtyard_rear_yard_m", "Rear yard, courtyard (m)"),
                     ("courtyard_separation_m", "Courtyard separation (m)"), ("side_separation_m", "Separation, side by side (m)"),
                     ("rear_building_height_m", "Rear building max height (m)"), ("multiple_buildings", "More than one principal building"),
                     ("fsr_max", "Max FSR")):
        add(label, FR[k]["value"], FR[k]["clause"])
    add("Rear building max storeys", FR["rear_building_height_m"]["storeys"], FR["rear_building_height_m"]["clause"])
    add("Max units, 100% rental", U["max_units_rental"]["value"], U["max_units_rental"]["clause"])
    add("Max units, other tenure", U["max_units_other"]["value"], U["max_units_other"]["clause"])
    for t in ("other", "rental"):
        for n, v in U["family_min"][t].items():
            add("Min family units (2+ bed), " + str(n) + " units, " + ("rental" if t == "rental" else "other tenure"), v, U["family_min"]["clause"])
    add("Stair exclusion per stacked unit (m2), not modelled", U["stair_exclusion"]["value"], U["stair_exclusion"]["clause"])
    for label, v in (("Min building depth (m)", MIN_BUILDING_DEPTH_M), ("Min building width (m)", MIN_BUILDING_WIDTH_M),
                     ("Min unit width (m)", MIN_UNIT_WIDTH_M), ("Min unit depth after FSR trim (m)", MIN_UNIT_DEPTH_M),
                     ("Min depth for units two deep (m)", MIN_TWO_DEEP_M), ("Stair core width (m)", CORE_W)):
        add(label, v, _DESIGN)
    for t in (3, 2, 1, 0):
        add("Min area, " + TYPE_NAMES[t] + " (m2)", TYPE_MIN_M2[t], _DESIGN)
    return L


# ------------------------------------------------------------------ the one call a UI makes


def _empty_choices() -> dict:
    return {"schemes": [], "tenures": [], "ground_uses": [], "access": [], "homes_as": [], "dwellings": [], "courtyards_m": [], "rear_depths_m": [], "mix_limits": None}


def _pick_len(v: Any, lo: float, default: float) -> float:
    return float(v) if _is_num(v) and v >= lo - 1e-9 and v <= 100 else default


def read(frontage_m: float, depth_m: float, area_m2: float | None = None, opts: dict | None = None) -> dict:
    """Envelope, form, unit option, statistics, what a UI may offer now, and the rule figures. Never raises on opts."""
    raw = opts if isinstance(opts, dict) else {}
    o = _norm_opts(raw)
    scheme = raw.get("scheme") if any(s["key"] == raw.get("scheme") for s in SCHEMES) else "single"
    courtyard_m = _pick_len(raw.get("courtyard_m"), FORM_RULES["courtyard_separation_m"]["value"], FORM_RULES["courtyard_separation_m"]["value"])
    rear_depth_m = _pick_len(raw.get("rear_depth_m"), MIN_BUILDING_DEPTH_M, REAR_DEPTH_DEFAULT_M)
    back = raw.get("back_as_side") is True
    ev = evaluate(frontage_m, depth_m, area_m2, back_as_side=back, yards=raw.get("yards"))
    rules = _rules_list()
    if ev["status"] != "ok":
        return {"ev": ev, "form": None, "option": None, "stats": None, "choices": _empty_choices(), "rules": rules, "reason": ev.get("reason")}
    form = form_scheme(ev, scheme, courtyard_m, rear_depth_m)
    option = configure(form, ev, o)
    st = stats(ev, form, option)
    schemes = []
    for s in SCHEMES:
        f = form if s["key"] == scheme else form_scheme(ev, s["key"], courtyard_m, rear_depth_m)
        desc = s["desc"].replace("rear " + _num(RULES["rear_yard_m"]["value"]) + " m", "back " + _num(RULES["side_yard_m"]["value"]) + " m (a side yard)") if back else s["desc"]
        schemes.append({"key": s["key"], "name": s["name"], "desc": desc, "status": f["status"], "reason": f["reason"] if f["status"] != "ok" else None})
    form_ok = form["status"] == "ok"
    access_ch = []
    for a in ACCESS:
        if a["key"] == "exterior":
            access_ch.append({"key": a["key"], "name": a["name"], "note": a["note"], "offered": form_ok, "why": None if form_ok else form["reason"]})
            continue
        if a["key"] == "between":
            # listed for the courtyard form only: the other forms have no courtyard between their buildings
            if form.get("scheme") != "courtyard":
                continue
            spec = between_stair(effective(form, ev, o)["buildings"]) if form_ok else None
            offered = bool(spec and spec["fits"])
            why = None if offered else (form["reason"] if not form_ok else spec["why"] if spec else "the form is not two buildings one behind the other")
            access_ch.append({"key": a["key"], "name": a["name"], "note": a["note"], "offered": offered, "why": (_cap1(why) + ".") if why and not why.endswith(".") else why})
            continue
        offered, why = False, None
        if not form_ok:
            why = form["reason"]
        else:
            oc = dict(o, access="core")
            blds = effective(form, ev, oc)["buildings"]
            for ach in achievable(form, ev, oc):
                if any(blds[i]["key"] != "rear" and core_fits(blds[i], p) for i, p in enumerate(ach["picks"])):
                    offered = True
                    break
            if not offered:
                why = ("No layout of at most two units across leaves " + _num(MIN_UNIT_WIDTH_M) + " m per unit beside the " + _num(CORE_W)
                       + " m core with depth for the stair in the street building" + ("s" if len(blds) > 1 and blds[1]["key"] != "rear" else "") + ".")
        access_ch.append({"key": a["key"], "name": a["name"], "note": a["note"], "offered": offered, "why": why})
    # rowhouses or the tool's pick (HOMES_AS), each with the most homes it lays out here; a row has no upper home for
    # a stair to reach, so with rows the shared stairs are not offered
    if o["homes_as"] == "rows":
        access_ch = [a if a["key"] == "exterior" else {**a, "offered": False, "why": ROWS_NOTE + ": no stair is shared."} for a in access_ch]
    homes_as_ch = []
    for x in HOMES_AS:
        most = achievable(form, ev, dict(o, homes_as=x["key"])) if form_ok else []
        homes_as_ch.append({"key": x["key"], "name": x["name"], "note": x["note"], "offered": bool(most), "most": most[-1]["total"] if most else 0,
                            "why": None if most else form["reason"]})
    choices = {
        "schemes": schemes,
        "tenures": [{"key": t["key"], "name": t["name"], "clause": t["clause"], "max_units": max_units(ev, t["key"])["value"]} for t in TENURES],
        "ground_uses": [{"key": g["key"], "name": g["name"], "note": g["note"]} for g in GROUND_USES],
        "access": access_ch,
        "homes_as": homes_as_ch,
        "dwellings": [a["total"] for a in achievable(form, ev, o)] if form_ok else [],
        "courtyards_m": list(COURTYARDS_M),
        "rear_depths_m": list(REAR_DEPTHS_M),
        "mix_limits": ({k: option["mix"]["limits"][k] for k in ("max3", "max2", "max0")} if option.get("mix") else None),
        "common": _common_choices(form, ev, o) if form_ok else [],
    }
    return {"ev": ev, "form": form, "option": option, "stats": st, "choices": choices, "rules": rules}


def _common_choices(form: dict, ev: dict, o: dict) -> list:
    """With the collective space on the ground floor: how many of the first building's ground cells (with rowhouses,
    whole rows) become the residents' shared rooms, each with the most homes that leaves and the floor of one room
    (8 Dec 2026, the cohousing walk-through). Empty for any other ground floor."""
    if (_ground_of(o["ground"]).get("cell") or {}).get("kind") != "common":
        return []
    rows = o["homes_as"] == "rows"
    out = []
    for k in range(1, COMMON_MAX + 1):
        ok = dict(o, common=k, units=None, mix=None)
        most = achievable(form, ev, ok)
        room, homes = None, 0
        if most:
            # the tool's own pick for this count: the most homes that still meet the family-unit minimum (configure)
            cf = configure(form, ev, ok)
            homes = cf["units"]
            blk = cf["blocks"][:1]
            cells = [u for u in (blk[0]["unit_list"] if blk else []) if u.get("kind") == "common"]
            # one floor of it: what a shared space must fit in (a common house is a room on each of its floors)
            room = _round(cells[0]["area_est_m2"] / max(1, cells[0].get("levels") or 1)) if cells else None
        word = ("common house" if rows else "room") + ("s" if k > 1 else "")
        out.append({"key": k, "name": str(k) + " " + word, "offered": bool(most), "most": homes, "room_m2": room,
                    "why": None if most else ("The first building has no " + str(k) + " " + ("rows" if rows else "ground-floor cells") + " to give and still a home.")})
    return out
