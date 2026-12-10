"""The architect's first layout, derived from the option: program blocks, adjacency rules in plain words, and a
stacking solver that places the blocks on the massing's floor plates; then the drawings a board reads.

    blocks(option, ledger)                  the program as blocks with areas, every figure saying where it came from
    ADJACENCIES                             the default rules, in plain words; option["layout"]["adjacencies"] overrides
    solve(site, option, ledger, massing)    the stacking: floors, zones, what did not fit, which rules hold
    svg_stacking / svg_plans / svg_elevations / svg_axon / svg_site_plan   the sheets, to scale, with the numbers
    write(layout, out_dir)                  layout.json and the five SVGs beside the ledger

Deterministic, standard library only, no model: the same option, massing and rules give the same layout. It is
a feasibility layout, not a design: a double-loaded corridor on each residential floor, a core bay at the plate's
centre, units as rectangles of their minimum net area plus a declared partition allowance, the non-residential
space on the ground floor facing the street, services on the lane side. What does not fit is listed, never
squeezed; what the rules cannot settle is flagged.

Coordinates as in massing.json: metres, origin at the front-left lot corner, x along the frontage, y into the lot
(the street is y = 0), z up.
"""

from __future__ import annotations

import json
import math
from pathlib import Path
from typing import Any

from . import boundary, rooms
from .checks import FOUR_BED_NET_M2
from .massing import MIDRISE_MAX_STOREYS, date_words
from .suggest import ASSUMPTIONS

# Declared placeholders of the layout, not rules: a person can change them and the memo says they were used.
LAYOUT_ASSUMPTIONS = {
    "partition_allowance": (1.08, "gross unit area over net: walls and the entry, 8% at this stage (the net areas already carry the suggestion's 10% design allowance)"),
    "corridor_width_m": (1.8, "a double-loaded corridor, the wider of the two usual widths"),
    "core_bay_m": (7.0, "one bay across the plate at its centre for two stairs, the elevator and risers"),
    "lift_shaft_m": (2.6, "an elevator shaft with its walls: a core holds one elevator beside its stairs, and one more for each 2.6 m it runs longer than the core bay (its depth across the corridor counts, so a 7 m core 11 m deep holds two)"),
    "services_base_m2": (40.0, "mechanical, electrical, garbage and recycling on the ground floor"),
    "bicycle_m2_per_space": (1.0, "a bicycle space with its aisle share"),
    "amenity_m2_per_unit": (1.5, "indoor amenity, at least 40 m²; a placeholder until the operator's brief"),
    "parking_m2_per_space": (30.0, "a below-grade stall with its aisle share; not on the plates"),
    "window_width_m": (1.5, "one window per unit on the elevation, the unit module as the rhythm"),
    "stair_width_m": (2.2, "one exit stair's width along the core; a core at least one core bay wide holds two stairs at its ends"),
    "min_home_depth_m": (4.0, "the shallowest strip a point tower lays homes in, round its ringed core; a home this shallow runs long along the facade"),
    "max_home_depth_m": (12.0, "the deepest a home runs back from its window wall before the back of it has no daylight; a placeholder, and the reason a deep plate takes its corridor the other way or wants a courtyard"),
    "lobby_m2": (25.0, "an entry lobby on the street side of the ground floor, where the building is entered; a placeholder until the architect draws the entry"),
    "blank_wall_m": (0.3, "a side of the building nearer than this to a lot line with a neighbour beyond stands on the line (no side yard): a party wall, taken to have no windows, so a "
                          "home there needs another wall for its daylight. A wall set back further may still take few or none: that is the fire distances' reading, not this one"),
    "min_room_width_m": (2.0,"a leftover of a ground-floor room narrower than this along the strip is not drawn: the room is that much smaller and the notes say so"),
}

# A walk-up (20 Nov 2026, on 609 Heatley Ave: a 9.4 × 12 m plate of three storeys placed no homes, its 7 m core bay and
# 1.8 m corridor leaving no strip a home fits in). A building of at most three storeys on a plate of at most 600 m², the
# Part 9 limits in `bc.code_basis` (part9_max_storeys, part9_max_building_area_m2), is also laid out with one stair and
# no elevator, every home opening off the stair's landing, and the arrangement that places more homes is kept.
WALKUP_MAX_STOREYS = 3          # bc.code_basis: part9_max_storeys
WALKUP_MAX_PLATE_M2 = 600.0     # bc.code_basis: part9_max_building_area_m2
WALKUP_MAX_DEPTH_M = 16.0       # the homes run the plate's full depth; a deeper plate is the corridor plan's
WALKUP_ASSUMPTIONS = {
    "walkup_stair_m": ([2.6, 5.5], "a walk-up's one exit stair with its half landings, no elevator: about 2.6 m wide and 5.5 m long, on the street side of the plate"),
    "walkup_landing_m": (1.2, "the floor landing behind the stair, which every home's door opens onto"),
    "walkup_services_m2": (10.0, "garbage, recycling and meters in a walk-up, plus the bicycle spaces; no indoor amenity room in a building this small"),
    "walkup_one_exit": (True, "one exit stair is taken to serve a floor of at most 150 m² with an occupant load of at most 60 (bcbc.exits, BCBC 3.4.2.1, "
                              "a Part 3 clause); Part 9's own exit clauses (9.9.8) are not in the rules, so whether one exit serves the floor is a placeholder to confirm against the code"),
}

# Whether the floor areas are sprinklered: a Part 3 residential building over three storeys is sprinklered in
# practice, so the egress check assumes it; `option.sprinklered: false` switches the unsprinklered limits on.
SPRINKLERED_DEFAULT = True

UNIT_KEYS = ("four_bed", "three_bed_plus", "two_bed", "one_bed", "studio")   # the order they are placed, bottom up
FAMILY_KEYS = ("four_bed", "three_bed_plus")     # the homes `family_low` stacks from the lowest residential floor

# Declared placeholders, not rules, for a home's proportions (23 Nov 2026, Kai's figures to change): the least width
# along its window wall by type, and how many times as deep as it is wide a home may be. The solver sizes homes to
# them; a home drawn by hand under them is counted and said (`proportions`), never a failure. A four-bedroom home
# (5 Dec 2026, the wish list's building model) is BC Housing's 112 m²; its width is a placeholder of the same kind.
UNIT_MIN_WIDTH_M = {"studio": 4.0, "one_bed": 5.5, "two_bed": 7.5, "three_bed_plus": 9.5, "four_bed": 11.5}
UNIT_DEPTH_RATIO_MAX = 2.5
# The window wall a home needs (8 Dec 2026, Kai: "Each bedroom would require window space as does the living room"):
# its living room and every bedroom side by side on an outside wall, read from dimensions.com's layouts (ffm/rooms.py,
# declared placeholders). A home's window wall is every side it has on the outside of the plate or on a cut-out: a
# corner home counts both faces, a through home both ends (`window_walls`). A home with one window wall is at least the
# larger of its type's least width and this (`unit_min_width`); a corner home may be narrower along its main face, its
# side giving the rest.
UNIT_WINDOW_M = dict(rooms.FRONTAGE_M)


def unit_min_width(key: str) -> float:
    """The least width a home of this type takes along its one window wall: its type's least width (UNIT_MIN_WIDTH_M)
    or the window wall its living room and bedrooms need (UNIT_WINDOW_M), the larger. Pure."""
    return round(max(UNIT_MIN_WIDTH_M.get(key, 0.0), UNIT_WINDOW_M.get(key, 0.0)), 2)


def home_strip_m(units: dict, gross_each: dict) -> float | None:
    """How deep a strip of homes is, from its window wall back, for the program's homes at their areas to run along the
    face as far as their living rooms and bedrooms need of window wall (8 Dec 2026): Σ homes × gross area over Σ homes ×
    UNIT_WINDOW_M. A deeper strip makes each home longer along the face than its area asks, to keep its rooms on the
    window wall, so floor goes to homes larger than their brief; a shallower one is longer than its rooms need. About
    8.2 m for family homes, 9.8 m for studios. None with no homes. Pure."""
    n_g = sum(int(n or 0) * float(gross_each.get(k) or 0) for k, n in units.items() if k in UNIT_WINDOW_M)
    n_w = sum(int(n or 0) * UNIT_WINDOW_M[k] for k, n in units.items() if k in UNIT_WINDOW_M and gross_each.get(k))
    return round(n_g / n_w, 2) if n_g > 0 and n_w > 0 else None


def slab_depth_m(units: dict, gross_each: dict) -> float | None:
    """The depth of a double-loaded plate whose two strips of homes are `home_strip_m` deep, with the corridor between
    them: what a tower slab is drawn at (massing.plate_dims holds it between a mid-rise's and a tower's depth). Pure."""
    strip = home_strip_m(units, gross_each)
    return round(2 * strip + LAYOUT_ASSUMPTIONS["corridor_width_m"][0], 2) if strip else None


def program_slab_m(option: dict, ledger: dict) -> float | None:
    """`slab_depth_m` for the option's own homes at the sizes the layout draws them (`blocks`)."""
    us = [b for b in blocks(option, ledger)["blocks"] if b["key"] in UNIT_KEYS]
    return slab_depth_m({b["key"]: b["count"] for b in us}, {b["key"]: b["gross_m2_each"] for b in us})


SLACK_SHARE_MAX = 0.35          # a declared placeholder: homes take a leftover beside them only up to this share of their own length
SLACK_SAID = 0.05               # and the notes count the homes that grew by more than this
UNIT_LABEL = {"studio": "Studio", "one_bed": "One-bedroom", "two_bed": "Two-bedroom", "three_bed_plus": "Three-bedroom+", "four_bed": "Four-bedroom"}
CONSTRUCTION_WORDS = {"wood_frame": "Wood frame", "mass_timber": "Mass timber", "concrete": "Concrete"}   # bc.code_basis's types

# The default adjacency rules, in plain words. Each names a block and what the solver does with it; the check
# reads the placed zones back and says whether the rule held.
ADJACENCIES = [
    {"id": "non_residential_street", "block": "non_residential", "rule": "on the ground floor, facing the street"},
    {"id": "amenity_entry", "block": "amenity", "rule": "on the ground floor, next to the entry"},
    {"id": "services_lane", "block": "services", "rule": "on the ground floor, away from the street"},
    {"id": "core_centre", "block": "core", "rule": "at the centre of every floor, the corridor through it"},
    {"id": "units_both_sides", "block": "units", "rule": "on both sides of the corridor, above whatever the ground floor gives to other uses"},
    {"id": "family_low", "block": "three_bed_plus", "rule": "from the lowest residential floor up, stacked in the same bays"},
    {"id": "accessible_core", "block": "accessible", "rule": "next to the core, on the lowest residential floor"},
]

# Drawing tones: the unit sizes in steps of the envelope blue, the common spaces in the paper greys, amenity and
# non-residential in the amber of a note; ink and muted as the massing drawing.
TONES = {
    "paper": "#ffffff", "ink": "#1f2933", "muted": "#5f6672", "rule": "#e1e5ea", "lot": "#f4f4f2",
    "studio": "#dbe9f8", "one_bed": "#b9d4f0", "two_bed": "#8fb8e3", "three_bed_plus": "#6b9fd4", "four_bed": "#4f87c2",
    "corridor": "#f4f4f2", "core": "#c9c9c5", "services": "#e2e2df", "amenity": "#f6e7c1", "non_residential": "#f0cf9a",
    "spare": "#ffffff", "envelope": "#c81e1e", "outright": "#8e8e8e", "benchmark": "#c77d14", "benchmark_text": "#8f5a0e", "tree": "#9fb07f", "tree_line": "#7f9664",
    "accessible": "#245f9c", "other": "#e6dfd0",
    # the architect's own blocks (17 Nov 2026): design space (a lobby, an atrium), commercial space, and a cut-out
    # (open to below, a notch, a courtyard: not floor area), which is how a plate takes a shape other than a rectangle
    "design_space": "#d9e6d2", "commercial": "#f3c9b5", "void": "#ffffff",
    # below grade (9 Dec 2026, `ffm/basement.py`): the parking in the cool greys of the paper, the drive aisle as a corridor,
    # the lockers a warm grey
    "stall": "#e4e7eb", "aisle": "#f4f4f2", "ramp": "#cfd3d8", "storage": "#ece6da",
}
BLOCK_LABEL = {"corridor": "Corridor", "core": "Core (stairs, elevator)", "services": "Services, bicycles", "amenity": "Amenity", "non_residential": "Non-residential", "spare": "Spare",
               "design_space": "Design space", "commercial": "Commercial", "void": "Cut-out",
               "other": "A space from the brief", "stall": "Parking stall", "aisle": "Drive aisle", "ramp": "Ramp down", "storage": "Storage lockers", **UNIT_LABEL}


def _find(results: list[dict], check: str | None = None, rule_id: str | None = None) -> dict | None:
    for r in results:
        if (rule_id and r["rule_id"] == rule_id) or (check and r.get("check") == check and r["status"] != "not_applicable"):
            return r
    return None


# ---------------------------------------------------------------- the program as blocks

def _widths_of(k: str) -> dict[str, Any]:
    """A home type's widths on its program block: `min_width_m` the least along one window wall (`unit_min_width`, what
    the solver and the block editor size a home to), `base_width_m` its type's least width along its main face, which a
    corner home keeps (UNIT_MIN_WIDTH_M), `window_m` the window wall its living room and bedrooms need, and `rooms` those
    rooms in words. Pure."""
    return {"min_width_m": unit_min_width(k), "base_width_m": UNIT_MIN_WIDTH_M[k], "window_m": UNIT_WINDOW_M.get(k, 0.0), "rooms": rooms.rooms_words(k)}


def blocks(option: dict, ledger: dict) -> dict[str, Any]:
    """Every block with its area and where the area came from: the unit counts from the option, the net areas from
    layer D (BC Housing minimums, plus the suggestion's design allowance), the rest declared placeholders."""
    results = ledger["results"]
    areas_rule = _find(results, rule_id="bch.design_guidelines.unit_areas")
    mins = (areas_rule or {}).get("values", {}).get("min_net_area_m2") or {"studio": 33, "one_bed": 49, "two_bed": 67, "three_bed_plus": 86}
    # a four-bedroom home: BC Housing's four-bedroom area where the rule's version gives one (5 Dec 2026)
    mins = {**mins, "four_bed": (areas_rule or {}).get("values", {}).get("four_bed_net_area_m2") or mins.get("four_bed") or FOUR_BED_NET_M2}
    allowance, _ = ASSUMPTIONS["design_allowance"]
    # the architect's own unit sizes (23 Nov 2026: a built scheme of 103 homes placed 58 at "the minimum + 10%"): a
    # factor on the BC Housing areas, 1.00 for the areas as published, kept between 0.8 and 1.5; blank is the 10%
    own = option.get("unit_area_allowance")
    if isinstance(own, (int, float)) and not isinstance(own, bool) and 0.8 <= float(own) <= 1.5:
        allowance = float(own)
    partition, _ = LAYOUT_ASSUMPTIONS["partition_allowance"]
    units = option.get("units") or {}
    form_ = (option.get("layout") or {}).get("form") if isinstance((option.get("layout") or {}).get("form"), dict) else {}
    form_areas = form_.get("unit_gross_m2") if isinstance(form_.get("unit_gross_m2"), dict) else {}
    out: list[dict] = []
    n_total = 0
    for k in UNIT_KEYS:
        n = int(units.get(k) or 0)
        if not n:
            continue
        n_total += n
        net = round(float(mins[k]) * allowance, 1)
        gross = round(net * partition, 1)
        own_gross = form_areas.get(k)
        if isinstance(own_gross, (int, float)) and not isinstance(own_gross, bool) and own_gross > 0:
            # a building of a by-law form (an R1-1 multiplex): the form's own floor-area band for the home, not BC Housing's
            gross = round(float(own_gross), 1)
            out.append({"key": k, "label": UNIT_LABEL[k], "count": n, "net_m2_each": round(gross / partition, 1), "gross_m2_each": gross, "min_gross_m2_each": gross, **_widths_of(k), "area_m2": round(gross * n, 1),
                        "source": "option.massing.buildings", "note": f"{n} × at least {gross:g} m² of floor, the by-law form's own band for the home"})
            continue
        out.append({"key": k, "label": UNIT_LABEL[k], "count": n, "net_m2_each": net, "gross_m2_each": gross, "min_gross_m2_each": round(float(mins[k]) * partition, 1), **_widths_of(k), "area_m2": round(gross * n, 1),
                    "source": (areas_rule or {}).get("rule_id") or "placeholder", "note": f"{n} × {net} m² net ({mins[k]} m² minimum + {int((allowance - 1) * 100)}%), {gross} m² gross with partitions"})
    nonres = float(option.get("non_residential_gfa_m2") or 0)
    if nonres:
        out.append({"key": "non_residential", "label": "Non-residential", "count": 1, "area_m2": round(nonres, 1), "source": "option.non_residential_gfa_m2", "note": "the option's non-residential floor area (childcare, a hall, shops)"})
    amen_per, _ = LAYOUT_ASSUMPTIONS["amenity_m2_per_unit"]
    brief = program_brief(option)
    amenity = round(max(40.0, amen_per * n_total), 1) if n_total and not any(b["replaces_amenity"] for b in brief) and not form_.get("no_amenity") else 0.0
    if amenity:
        out.append({"key": "amenity", "label": "Amenity", "count": 1, "area_m2": amenity, "source": "placeholder", "note": f"{amen_per} m² per unit, at least 40 m²"})
    serv_base, _ = LAYOUT_ASSUMPTIONS["services_base_m2"]
    bike_each, _ = LAYOUT_ASSUMPTIONS["bicycle_m2_per_space"]
    bikes = int(option.get("bicycle_spaces") or 0)
    services = round(serv_base + bikes * bike_each, 1)
    out.append({"key": "services", "label": "Services, bicycles", "count": 1, "area_m2": services, "source": "placeholder", "note": f"{serv_base:.0f} m² services + {bikes} bicycle spaces × {bike_each} m²"})
    # programs the architect added in the block editor (option.layout.extra_programs: [{label, area_m2}]), each a
    # block of its own kind "other" told apart by its label (16 Nov 2026)
    for ex in ((option.get("layout") or {}).get("extra_programs") or []):
        try:
            label, area = str(ex.get("label") or "").strip(), float(ex.get("area_m2") or 0)
        except (TypeError, ValueError, AttributeError):
            continue
        if label and area > 0:
            out.append({"key": "other", "label": label, "count": 1, "area_m2": round(area, 1), "source": "option.layout.extra_programs", "note": "a program the architect added in the block editor"})
    # the program brief (the operator's, or the housing type's default): named blocks of kind "other", with where they go
    for b in brief:
        out.append({"key": "other", "label": b["label"], "count": 1, "area_m2": b["area_m2"], "source": b["source"], "brief": True,
                    "next_to": b["next_to"], "where": b["where"], "note": b["note"] or ("the program brief" if b["source"] != "placeholder" else "the housing type's default brief, a placeholder"),
                    **({"use": "community"} if b.get("use") == "community" else {})})
    park_each, _ = LAYOUT_ASSUMPTIONS["parking_m2_per_space"]
    stalls = int(option.get("parking_spaces") or 0)
    parking = {"spaces": stalls, "area_m2": round(stalls * park_each, 1), "where": "below grade, not on the plates", "source": "placeholder" if stalls else None}
    return {"blocks": out, "units_total": n_total, "parking": parking,
            "assumptions": [{"key": k, "value": v, "note": n} for k, (v, n) in LAYOUT_ASSUMPTIONS.items()]
                           + ([{"key": "window_wall_m", "value": {b["key"]: b["window_m"] for b in out if b["key"] in UNIT_KEYS}, "note": rooms.record()["note"]}] if n_total else [])}


# ---------------------------------------------------------------- the solver

def adjacencies_for(option: dict) -> list[dict]:
    """The rules in force: the defaults, with the option's own `layout.adjacencies` replacing any by id or adding."""
    rules = [dict(r) for r in ADJACENCIES]
    for r in ((option.get("layout") or {}).get("adjacencies") or []):
        if not isinstance(r, dict) or not r.get("id"):
            continue
        hit = next((x for x in rules if x["id"] == r["id"]), None)
        if hit:
            hit.update(r)
        else:
            rules.append(dict(r))
    return rules


def grid_of(option: dict) -> dict | None:
    """The structural grid the architect chose in the block editor (`option.layout.grid`: {bay_m, divide}): the
    bay is the wall-to-wall width (6 m, 8 m), `divide` how many modules a bay holds (1 a whole bay, 2 half bays,
    4 quarters); the blocks' walls sit on the module, counted from the plate's left edge. None without one."""
    g = (option.get("layout") or {}).get("grid")
    if not isinstance(g, dict):
        return None
    try:
        bay = float(g.get("bay_m") or 0)
        divide = int(g.get("divide") or 2)
    except (TypeError, ValueError):
        return None
    if not 2.0 <= bay <= 12.0 or divide not in (1, 2, 4):
        return None
    return {"bay_m": round(bay, 2), "divide": divide, "module_m": round(bay / divide, 3)}


def _cores_of(option: dict, x0: float, y0: float, W: float, D: float) -> list[dict]:
    """The cores the architect placed (`option.layout.cores`: [{x, y, w, d}]), kept inside the plate: the stairs
    do not shift from level to level, so the solver stands them on every floor and lays the program round them."""
    out: list[dict] = []
    for c in ((option.get("layout") or {}).get("cores") or []):
        try:
            x, y, w, d = (float(c.get(k)) for k in ("x", "y", "w", "d"))
        except (TypeError, ValueError, AttributeError):
            continue
        x, y = max(x0, min(x, x0 + W)), max(y0, min(y, y0 + D))
        w, d = min(w, x0 + W - x), min(d, y0 + D - y)
        if w > 0.5 and d > 0.5:
            out.append({"x": x, "y": y, "w": w, "d": d})
    return sorted(out, key=lambda c: (c["x"], c["y"]))


def _plate(massing: dict) -> tuple[dict, float, float, float, float, int, float]:
    pm = next((x for x in massing["masses"] if x["name"] == "proposed"), None)
    if pm is None:
        raise ValueError("The massing has no proposed mass to lay out.")
    # a turned mass (`angle_deg`) keeps its plate in its own frame: the front-left corner before the turn
    ring = [pm["plate_origin"]] if pm.get("plate_origin") else pm["footprint"]
    # a plate is never negative (a massing.json from before 16 Nov 2026 can carry one where the yards exceeded the lot)
    return pm, float(ring[0][0]), float(ring[0][1]), max(0.0, float(pm["plate_width_m"])), max(0.0, float(pm["plate_depth_m"])), int(pm["storeys"]), float(pm["floor_to_floor_m"])


def core_bay(pm: dict | None) -> float:
    """The core bay the layout draws: the construction type's (the proposed mass's `core_bay_m`, 5 Dec 2026: a mass
    timber or concrete building's concrete core is a little wider), else the placeholder. Reading a core already drawn
    (its stairs, its elevators, its exits) keeps the placeholder's width as the line between one stair and two."""
    try:
        v = float((pm or {}).get("core_bay_m") or 0)
    except (TypeError, ValueError):
        v = 0.0
    return round(v, 2) if 5.0 <= v <= 12.0 else LAYOUT_ASSUMPTIONS["core_bay_m"][0]


# The lane, where the architect set it (26 Nov 2026, after `site.lot_edges`; Kai: "yes" to the plans putting the core and
# the services on the lane side wherever the lane is). Before, the plans took the lane to be behind the plate.
_PLATE_SIDES = {"front": (0.0, -1.0), "rear": (0.0, 1.0), "left": (-1.0, 0.0), "right": (1.0, 0.0)}


def lane_side(massing: dict) -> str | None:
    """The side of the plate the lane runs along, in the plate's own frame ("rear", "left" or "right"): the side the
    architect set as the lane (massing's `lot.sides`, from `site.lot_edges`), turned with a mass turned on the lot
    (`angle_deg`). None where no lane is set, or where the turn puts it on the street side; the plans then take the
    rear, as they always have. Pure."""
    sides = (massing.get("lot") or {}).get("sides") or {}
    s = next((k for k in ("rear", "left", "right") if sides.get(k) == "lane"), None)
    if s is None:
        return None
    pm = next((x for x in massing.get("masses") or [] if x.get("name") == "proposed"), None) or {}
    ang = math.radians(float(pm.get("angle_deg") or 0.0))
    if abs(ang) < 1e-9:
        return s
    n = _PLATE_SIDES[s]
    c, sn = math.cos(-ang), math.sin(-ang)
    v = (n[0] * c - n[1] * sn, n[0] * sn + n[1] * c)
    best = max(_PLATE_SIDES, key=lambda k: v[0] * _PLATE_SIDES[k][0] + v[1] * _PLATE_SIDES[k][1])
    return None if best == "front" else best


def _lane_end(lane: str | None, across: bool) -> str:
    """Where the lane is in the frame `_solve` lays a plate out in: along a strip ("y0" the front strip's outer face,
    "y1" the rear's) or at an end of the strips ("x0", "x1"). The corridor along the street: the rear is y1, the left
    x0, the right x1. The corridor across the plate (the plate turned a quarter, the street at x0): the rear is x1, the
    left y0, the right y1. No lane set reads as the rear. Pure."""
    return ({"rear": "x1", "left": "y0", "right": "y1"} if across else {"rear": "y1", "left": "x0", "right": "x1"})[lane or "rear"]


# A point tower's plate: no longer than this many times its width (a longer one reads as a slab, its corridor through
# it), and every strip of homes round the ring at least MIN_HOME_DEPTH_M deep.
POINT_ASPECT_MAX = 1.4
PLATE_WAY_SHARE_MAX = 0.45        # a declared placeholder: a floor whose stairs, elevator and corridor take this share of it is too small for its building
POINT_COMPACT_MIN_DEPTH_M = 3.8   # a declared placeholder: the shallowest homes round a small tower plate's compact core

# The stairs a building may use (9 Dec 2026, Kai: "When generating a tower typology, add the allowance for scissor
# stairs and single exit stairs into the code", of a six-storey mass timber plan on a 14.6 m plate). Declared
# placeholders, not the code's text: what the solver may draw, and what the exits then read.
STAIR_ASSUMPTIONS = {
    "scissor_stair_m": ([6.8, 2.8], "a scissor stair's shaft, two exit stairs interlocked in it, their straight flights crossing: about 6.8 m long and 2.8 m wide for "
                                    "3.3 m floor to floor, a landing at each end"),
    "scissor_construction": (["concrete", "mass_timber"], "a scissor stair at six storeys or fewer only where the building is concrete or mass timber: contiguous "
                                                          "stairs are not permitted in a 5 or 6 storey wood-frame building (VBBL 2014 3.4.1.2.(3), as read), and a "
                                                          "building whose construction is not said is read as wood frame. Whether mass timber is held to that "
                                                          "clause is to confirm"),
    "single_exit_max_storeys": (6, "one exit stair may serve a residential building of at most this many storeys"),
    "single_exit_max_homes_per_floor": (4, "and at most this many homes on a floor"),
    "single_exit_basis": ("", "B.C. has moved to allow one exit stair in a residential building of up to six storeys, under conditions the rules do not hold "
                              "(the homes on a floor, the floor's area, sprinklers, the stair's own protection, the travel to it); the two figures above are "
                              "placeholders to confirm against the code in force, and a floor served so reads conditional, never pass"),
}
STAIR_CHOICES = ("auto", "scissor", "two", "three", "single")      # option.layout.stairs; auto: the solver tries what is allowed


def stairs_choice(option: dict) -> str:
    """The stairs the architect asked for (`option.layout.stairs`): auto (the default: the solver tries what the
    building allows and keeps the plan that places the most homes with the best exits), scissor, two, three (an exit
    stair at each end of the corridor and one beside the elevators), or single. Pure."""
    v = str(((option or {}).get("layout") or {}).get("stairs") or "auto").strip().lower()
    return v if v in STAIR_CHOICES else "auto"


def three_stairs(option: dict, storeys: int) -> bool:
    """Whether the elevators' core between a corridor's two end stairs holds an exit stair beside the elevators, three
    stairs a floor (9 Dec 2026, Kai, of a four- to six-storey slab: "doesn't three stairs work as well for 4-6
    storeies"): where the architect asked for three, or by default in a building of four to six storeys. Two end stairs
    are the code's two exits either way; the third is a stair by the elevators for everyday use, and an exit as well.
    "Two stairs" keeps the elevators' core without one. Pure."""
    choice = stairs_choice(option)
    return choice == "three" or (choice == "auto" and WALKUP_MAX_STOREYS < int(storeys or 0) <= MIDRISE_MAX_STOREYS)


def scissor_ok(option: dict, storeys: int, massing: dict | None = None) -> bool:
    """Whether a scissor stair may serve the floors: above six storeys, or at any height in a concrete or mass timber
    building (STAIR_ASSUMPTIONS["scissor_construction"]); never where the architect asked for two stairs, three or one.
    The construction is the option's, else the proposed mass's. Pure."""
    if stairs_choice(option) in ("two", "three", "single"):
        return False
    if storeys > MIDRISE_MAX_STOREYS:
        return True
    pm = next((x for x in (massing or {}).get("masses") or [] if x.get("name") == "proposed"), None) or {}
    ctype = (option or {}).get("construction_type") or pm.get("construction_type")
    return ctype in STAIR_ASSUMPTIONS["scissor_construction"][0]


def single_exit_ok(storeys: int) -> bool:
    """Whether a building this tall may be served by one exit stair (STAIR_ASSUMPTIONS, placeholders). Pure."""
    return 0 < storeys <= STAIR_ASSUMPTIONS["single_exit_max_storeys"][0]


def _point_geometry(option: dict, massing: dict, stubs: bool = True, corners: str = "ends") -> dict | None:
    """A compact tower plate laid out as a point tower (17 Nov 2026): a core at the centre (a scissor stair, the
    elevators and the risers, `core_bay_m` square), a corridor ringing it, and the homes round that on all four
    sides, the street and lane strips taking the corners. Only above six storeys (the scissor stair: none in a 5 or 6
    storey wood-frame building, VBBL 2014 3.4.1.2.(3)), without a grid or cores the architect placed, on a plate no
    longer than POINT_ASPECT_MAX times its width with every strip at least `min_home_depth_m` deep. None otherwise.
    Pure."""
    pm, x0, y0, W, D, storeys, f2f = _plate(massing)
    # (a scissor stair at six storeys or fewer where the building is concrete or mass timber, 9 Dec 2026: `scissor_ok`)
    if not scissor_ok(option, storeys, massing) or grid_of(option) is not None or _cores_of(option, x0, y0, W, D):
        return None
    if min(W, D) <= 0 or max(W, D) / min(W, D) > POINT_ASPECT_MAX + 1e-9:
        return None
    corr, _ = LAYOUT_ASSUMPTIONS["corridor_width_m"]
    cw = cd = core_bay(pm)
    # the elevators the homes want (26 Nov 2026): the core runs a shaft longer along the plate's longer side (else the
    # other) for each one its square holds too few of (`lift_room`), where the homes round it keep their least depth;
    # where neither side has the room the square stays, and the operator's checklist says the elevators it lacks
    homes = sum(int(v or 0) for v in (option.get("units") or {}).values() if isinstance(v, (int, float)) and not isinstance(v, bool))
    beds_in = option.get("beds") if isinstance(option.get("beds"), (int, float)) and not isinstance(option.get("beds"), bool) else 0
    short = lifts_needed(homes, storeys, beds=int(beds_in or 0))["lifts"] - lift_room({"w": cw, "d": cd})
    if short > 0:
        shaft, _ = LAYOUT_ASSUMPTIONS["lift_shaft_m"]
        least = LAYOUT_ASSUMPTIONS["min_home_depth_m"][0]
        longer = round(cw + short * shaft, 2)
        for along_x in ((True, False) if W >= D else (False, True)):
            span = W if along_x else D
            if (span - longer - 2 * corr) / 2 >= least - 1e-9:
                cw, cd = (longer, cd) if along_x else (cw, longer)
                break
    # no home deeper from its window wall than daylight is taken to reach (9 Dec 2026: a 39.8 m plate drew homes 14.4 m
    # deep beside a 7.4 m core): on a larger plate the core is that much longer, the stair, the elevators and the shafts
    # in it, what is over a room with no window wall
    deep_max, _ = LAYOUT_ASSUMPTIONS["max_home_depth_m"]
    cw, cd = round(max(cw, W - 2 * corr - 2 * deep_max), 2), round(max(cd, D - 2 * corr - 2 * deep_max), 2)
    iw, idp = cw + 2 * corr, cd + 2 * corr                 # the core and its ring
    ux, uy = (W - iw) / 2, (D - idp) / 2                   # the homes' depth beside it, and in front and behind
    (ls, ds), _ = STAIR_ASSUMPTIONS["scissor_stair_m"]
    shaft, _ = LAYOUT_ASSUMPTIONS["lift_shaft_m"]
    if min(ux, uy) < LAYOUT_ASSUMPTIONS["min_home_depth_m"][0] - 1e-9:
        # a small plate (9 Dec 2026, Kai, of an 18.2 m square tower plate drawn as a corridor with an 11.2 m core on one
        # side and homes on the other: "it should resemble" a scissor stair at the centre, the elevators beside it, the
        # corridor round them and the homes round that): the core no larger than the scissor stair's own shaft with
        # one row of elevators beside it, its length along the plate's longer side, and the homes round it as shallow
        # as POINT_COMPACT_MIN_DEPTH_M
        cw, cd = (ls, round(ds + shaft, 2)) if W >= D else (round(ds + shaft, 2), ls)
        iw, idp = cw + 2 * corr, cd + 2 * corr
        ux, uy = (W - iw) / 2, (D - idp) / 2
        if min(ux, uy) < POINT_COMPACT_MIN_DEPTH_M - 1e-9:
            return None
    ix0, iy0 = x0 + ux, y0 + uy
    r2 = lambda v: round(v, 2)
    seg = lambda x, y, w, d: {"block": "corridor", "label": "Corridor", "x": r2(x), "y": r2(y), "w": r2(w), "d": r2(d), "area_m2": round(w * d, 1), "through": "core"}
    # the elevators drawn in the core beside the stair (`_stair_boxes`): the ones the homes want, at least one, as many
    # as the core's length holds
    long_, short_ = max(cw, cd), min(cw, cd)
    if long_ <= ls + 1.0:        # a compact core: a row of cars in front of the stair, and behind it where both fit
        fit = int(long_ / shaft + 1e-6) * (2 if (short_ - ds) / 2 >= 2.0 - 1e-6 else 1)
    else:
        fit = 2 * int((long_ - ds) / 2 / shaft + 1e-6)
    n_lift = max(1, min(max(1, lifts_needed(homes, storeys, beds=int(beds_in or 0))["lifts"]), fit))
    core = {"block": "core", "label": BLOCK_LABEL["core"], "x": r2(ix0 + corr), "y": r2(iy0 + corr), "w": cw, "d": cd, "area_m2": round(cw * cd, 1), "stairs": "scissor",
            "lift": True if n_lift == 1 else n_lift}
    # Every home on the corridor (9 Dec 2026, Kai: "every unit must be accesible with a corridor"; a home at a corner of
    # the plate met the ring only at the ring's own corner, with no wall to put a door in). The corridors in front of
    # the core and behind it run on past the ring toward the plate's sides, as far as a dead end may (bcbc.exits,
    # 3.3.1.9), so a corner home has a door on that stub; the homes beside the core stand between the two stubs, on the
    # ring. What a stub leaves short of the plate's side is a storage room at its end.
    # Without `stubs`: the ring alone, the homes beside the core running from the front strip to the rear one, for a plate
    # whose corner homes are long enough to reach the ring as they stand; `_solve_plate` lays out both and keeps the one
    # that leaves no home off the corridor, then the one with more homes.
    stub = min(6.0, ux) if stubs else 0.0
    ring = [seg(ix0 - stub, iy0, iw + 2 * stub, corr), seg(ix0 - stub, iy0 + idp - corr, iw + 2 * stub, corr),      # in front of it and behind it
            seg(ix0, iy0 + corr, corr, cd), seg(ix0 + iw - corr, iy0 + corr, corr, cd)]                              # beside it
    if stub and ux - stub > 0.3:
        closet = lambda x, y: {"block": "services", "label": "Storage lockers", "x": r2(x), "y": r2(y), "w": r2(ux - stub), "d": corr, "area_m2": round((ux - stub) * corr, 1),
                               "side": "front" if y < y0 + D / 2 else "rear", "storage": True}
        ring += [closet(x0, iy0), closet(x0 + W - (ux - stub), iy0), closet(x0, iy0 + idp - corr), closet(x0 + W - (ux - stub), iy0 + idp - corr)]
    run = lambda side, end, axis, edge, at, depth, length: {"side": side, "end": end, "axis": axis, "edge": edge, "dir": 1, "at": at, "depth": depth, "len": length, "left": length}
    runs = [run("front", "left", "x", x0, y0, uy, W), run("rear", "left", "x", x0, y0 + D - uy, uy, W),
            *([run("left", "mid", "y", iy0 + corr, x0, ux, cd), run("right", "mid", "y", iy0 + corr, x0 + W - ux, ux, cd)] if stub else
              [run("left", "mid", "y", y0 + uy, x0, ux, D - 2 * uy), run("right", "mid", "y", y0 + uy, x0 + W - ux, ux, D - 2 * uy)])]
    if corners == "sides" and not stub:
        # the homes beside the core take the plate's corners instead, the plate's whole depth each, and the street and
        # lane homes stand between them (9 Dec 2026): on a small plate, whose strips beside a compact core are too short
        # between the street and lane homes to be a home, every strip is then long enough for one
        runs = [run("left", "mid", "y", y0, x0, ux, D), run("right", "mid", "y", y0, x0 + W - ux, ux, D),
                run("front", "left", "x", ix0, y0, uy, iw), run("rear", "left", "x", ix0, y0 + D - uy, uy, iw)]
    return {"core": core, "ring": ring, "runs": runs, "ux": ux, "uy": uy, "core_m": [cw, cd], "stub_m": stub}


def _ends_geometry(option: dict, massing: dict, sep_min: float = 9.0, stairs: str = "two") -> dict | None:
    """A narrow, deep plate laid out with its homes at its two ends (1 Dec 2026, from an architect's run on a 13.4 m
    lot: a corridor from the street to the lane left 4.7 m strips against the side lot lines and placed 9 of 22 homes).
    The homes stand across the plate's whole width at the street end and at the lane end, where the windows are, and
    the middle band between them holds the way to them and the stairs (9 Dec 2026, Kai, of a six-storey mass timber plan
    on a 14.6 m plate whose short corridor at the middle of the width reached two of its four homes: "a corridor accesing
    all units, a scissor stair in the core with the elevator in the middle"):
    - a corridor along the inner face of each end's homes, across the plate's whole width, so every home opens onto one;
    - between the two corridors, from one side of the plate: the stairs, the elevator (its car opening onto both), and
      what is left, a room with no window wall (the services on the ground floor, storage lockers above);
    - `stairs` "scissor": a scissor stair against the side, one stair's door on each corridor, and a link between the
      two corridors past the elevator, so each corridor reaches both stairs, as smoke would go round by the link
      (3.4.2.3.(3)); "single": one exit stair there in its place, the link as well (a placeholder allowance,
      STAIR_ASSUMPTIONS); "two": an exit stair at each side of the plate, each with a door on both corridors, the
      separation across the plate, no link.
    The middle band is as deep as the two corridors and the stairs between them need, and the homes take the rest, never
    deeper than UNIT_DEPTH_MAX_M. Only on a plate deeper than it is wide and too narrow for a corridor with a core bay
    beside it (under two core bays and a corridor), of at most six storeys, without a grid or cores the architect
    placed. None otherwise, or where the stairs asked for do not fit. Pure."""
    pm, x0, y0, W, D, storeys, f2f = _plate(massing)
    if storeys > MIDRISE_MAX_STOREYS or grid_of(option) is not None or _cores_of(option, x0, y0, W, D):
        return None
    corr, _ = LAYOUT_ASSUMPTIONS["corridor_width_m"]
    bay = core_bay(pm)
    shaft, _ = LAYOUT_ASSUMPTIONS["lift_shaft_m"]
    (sw, sl), _ = WALKUP_ASSUMPTIONS["walkup_stair_m"]
    (ls, ds), _ = STAIR_ASSUMPTIONS["scissor_stair_m"]
    half = (W - corr) / 2
    if D <= W + 0.5 or half < sw - 1e-9 or half >= bay - 1e-9:
        return None
    need_sep = min(sep_min, 0.5 * math.hypot(W, D))
    dead_lim = 6.0                                     # bcbc.exits dead_end_max_m: the corridors past the last way on
    # the pieces of the inner strip along x, from the plate's left side: (label, length, core keys), "rest" a room with
    # no window wall, "link" the corridor between the two; and the strip's least depth
    if stairs == "scissor":
        # the core against the side, the link along its end: a corridor round the core on three sides
        pieces, inner = [("Scissor stair", ls, {"stairs": "scissor"}), ("Elevator, shafts", shaft, {"stairs": "none"}), ("link", corr, None), ("rest", None, None)], ds
        if W - (ls + shaft + corr) > dead_lim + 1e-9:
            return None
    elif stairs == "single":
        # one stair at the middle of the width, so neither corridor runs past it further than a dead end may
        side = (W - sl - shaft) / 2
        if side < -1e-9 or (W - sl) / 2 > dead_lim + 1e-9:
            return None
        pieces, inner = [("rest", side, None), ("Elevator, shafts", shaft, {"stairs": "none"}), ("Exit stair", sl, {}), ("rest", W - side - shaft - sl, None)], sw
    elif 2 * sl + shaft <= W + 1e-9 and W - sl >= need_sep - 1e-9:
        # two stairs, each laid along the strip, at the plate's two sides
        pieces, inner = [("Exit stair", sl, {}), ("Elevator, shafts", shaft, {"stairs": "none"}), ("rest", None, None), ("Exit stair", sl, {})], sw
    elif 2 * sw + shaft <= W + 1e-9 and W - sw >= need_sep - 1e-9:
        # two stairs across the strip: a deeper middle band
        pieces, inner = [("Exit stair", sw, {}), ("Elevator, shafts", shaft, {"stairs": "none"}), ("rest", None, None), ("Exit stair", sw, {})], sl
    elif half <= dead_lim + 1e-9:
        # too narrow for two stairs side by side the separation apart: the two at opposite corners of a deeper middle,
        # either side of a link between the corridors (the arrangement of 1 Dec 2026, its homes now on corridors)
        pieces = None
        sd = max(sw, sw * sl / half)                    # a stair's floor area, in the half width it has
        dx = half + corr
        inner = max(sd + shaft, sd + math.sqrt(max(0.0, need_sep * need_sep - dx * dx)) + 0.05)
    else:
        return None
    if pieces is None:
        return _ends_diagonal(x0, y0, W, D, half, sd, inner, corr)
    fixed = sum(n for label, n, _ in pieces if n and label != "rest")
    if fixed > W + 1e-9:
        return None
    pieces = [(label, (W - fixed if n is None else n) if label == "rest" else n, more) for label, n, more in pieces]
    inner = max(inner, shaft)
    deep_max, _ = LAYOUT_ASSUMPTIONS["max_home_depth_m"]
    ud = min((D - 2 * corr - inner) / 2, UNIT_DEPTH_MAX_M, deep_max)
    if ud < 6.0:                                        # too little left at the ends to be homes
        return None
    mid = D - 2 * ud
    c = mid - 2 * corr                                 # the inner strip's depth, between the two corridors
    ym0, ym1 = y0 + ud, y0 + ud + mid
    yi = ym0 + corr
    r2 = lambda v: round(v, 2)
    zones = [{"block": "corridor", "label": "Corridor", "x": r2(x0), "y": r2(ym0), "w": r2(W), "d": corr, "area_m2": round(W * corr, 1), "through": "core"},
             {"block": "corridor", "label": "Corridor", "x": r2(x0), "y": r2(ym1 - corr), "w": r2(W), "d": corr, "area_m2": round(W * corr, 1), "through": "core"}]
    runs = [{"side": "front", "end": "left", "axis": "x", "edge": x0, "dir": 1, "at": y0, "depth": ud, "len": W, "left": W},
            {"side": "rear", "end": "left", "axis": "x", "edge": x0, "dir": 1, "at": ym1, "depth": ud, "len": W, "left": W}]
    x = x0
    for k, (label, n, more) in enumerate(pieces):
        if label == "rest":
            if n < 1.0:
                # too little to be a room: the elevator's core beside it takes it, else the piece after it, else the one before
                if n > 0.005:
                    prev = zones[-1] if len(zones) > 2 and abs(zones[-1]["x"] + zones[-1]["w"] - x) < 0.01 else None
                    if prev is not None and (prev.get("stairs") == "none" or k == len(pieces) - 1):
                        prev["w"] = r2(prev["w"] + n)
                        prev["area_m2"] = round(prev["w"] * prev["d"], 1)
                    elif k + 1 < len(pieces):
                        pieces[k + 1] = (pieces[k + 1][0], pieces[k + 1][1] + n, pieces[k + 1][2])     # the next piece starts here instead
                        continue
                x += n
                continue
            # the room with no window wall: the services on the ground floor, storage lockers above (never homes)
            runs.append({"side": "front", "end": "inner", "axis": "x", "edge": x, "dir": 1, "at": yi, "depth": c, "len": n, "left": n,
                         "max_units": 0, "label": "Storage lockers", "room": "storage"})
            x += n
            continue
        if label == "link":
            zones.append({"block": "corridor", "label": "Corridor", "x": r2(x), "y": r2(yi), "w": corr, "d": r2(c), "area_m2": round(corr * c, 1), "through": "core", "link": True})
        else:
            zones.append({"block": "core", "label": label, "x": r2(x), "y": r2(yi), "w": r2(n), "d": r2(c), "area_m2": round(n * c, 1), **(more or {})})
        x += n
    stair_m = [r2(ls), r2(ds)] if stairs == "scissor" else ([r2(sl), r2(sw)] if inner < sl else [r2(sw), r2(sl)])
    return {"kind": "ends", "stairs": stairs, "zones": zones, "runs": runs, "unit_depth_m": ud, "middle_m": mid, "stair_m": stair_m}


def _ends_diagonal(x0: float, y0: float, W: float, D: float, half: float, sd: float, inner: float, corr: float) -> dict | None:
    """`_ends_geometry`'s two stairs on a plate too narrow to stand them side by side the separation apart: the corridors
    along the homes at the two ends, and between them a link at the middle of the width; an exit stair against the first
    corridor on one side of the link and one against the second on the other, the elevator behind the first stair and
    a room with no window wall (the services, storage lockers above) behind the second. None where the homes would be
    shallower than 6 m. Pure."""
    shaft, _ = LAYOUT_ASSUMPTIONS["lift_shaft_m"]
    deep_max, _ = LAYOUT_ASSUMPTIONS["max_home_depth_m"]
    ud = min((D - 2 * corr - inner) / 2, UNIT_DEPTH_MAX_M, deep_max)
    if ud < 6.0:
        return None
    mid = D - 2 * ud
    c = mid - 2 * corr
    ym0, ym1 = y0 + ud, y0 + ud + mid
    yi = ym0 + corr
    xr = x0 + half + corr
    r2 = lambda v: round(v, 2)
    core = lambda label, x, y, w, d, **more: {"block": "core", "label": label, "x": r2(x), "y": r2(y), "w": r2(w), "d": r2(d), "area_m2": round(w * d, 1), **more}
    zones = [{"block": "corridor", "label": "Corridor", "x": r2(x0), "y": r2(ym0), "w": r2(W), "d": corr, "area_m2": round(W * corr, 1), "through": "core"},
             {"block": "corridor", "label": "Corridor", "x": r2(x0), "y": r2(ym1 - corr), "w": r2(W), "d": corr, "area_m2": round(W * corr, 1), "through": "core"},
             core("Exit stair", x0, yi, half, sd),
             core("Elevator, shafts", x0, yi + sd, half, c - sd, stairs="none"),
             {"block": "corridor", "label": "Corridor", "x": r2(x0 + half), "y": r2(yi), "w": corr, "d": r2(c), "area_m2": round(corr * c, 1), "through": "core", "link": True},
             core("Exit stair", xr, yi + c - sd, half, sd)]
    runs = [{"side": "front", "end": "left", "axis": "x", "edge": x0, "dir": 1, "at": y0, "depth": ud, "len": W, "left": W},
            {"side": "rear", "end": "left", "axis": "x", "edge": x0, "dir": 1, "at": ym1, "depth": ud, "len": W, "left": W},
            {"side": "front", "end": "inner", "axis": "x", "edge": xr, "dir": 1, "at": yi, "depth": c - sd, "len": half, "left": half,
             "max_units": 0, "label": "Storage lockers", "room": "storage"}]
    return {"kind": "ends", "stairs": "two", "zones": zones, "runs": runs, "unit_depth_m": ud, "middle_m": mid, "stair_m": [r2(half), r2(sd)]}


def walkup_program(option: dict, prog: dict) -> dict:
    """A walk-up's program: the blocks less the indoor amenity room, the services at `walkup_services_m2` plus the
    bicycle spaces, and the walk-up's assumptions listed. Pure."""
    serv_m2, _ = WALKUP_ASSUMPTIONS["walkup_services_m2"]
    bike_each, _ = LAYOUT_ASSUMPTIONS["bicycle_m2_per_space"]
    bikes = int(option.get("bicycle_spaces") or 0)
    blocks_wu = []
    for b in prog["blocks"]:
        if b["key"] == "amenity":
            continue
        if b["key"] == "services":
            b = dict(b, area_m2=round(serv_m2 + bikes * bike_each, 1), note=f"{serv_m2:.0f} m² services in a walk-up + {bikes} bicycle spaces × {bike_each} m²")
        blocks_wu.append(b)
    return dict(prog, blocks=blocks_wu, assumptions=prog["assumptions"] + [{"key": k, "value": v, "note": n} for k, (v, n) in WALKUP_ASSUMPTIONS.items()])


def _walkup_geometries(option: dict, massing: dict, prog: dict, one_exit_m2: float = 150.0) -> list[dict]:
    """A low building's plate laid out as a walk-up (20 Nov 2026): one stair on the street side (`walkup_stair_m`), its
    landing behind it, and every home the plate's full depth with its door on the landing, so no corridor. Two
    arrangements, the stair standing in the same place on every floor: `either_side`, the stair at the middle of the
    frontage and one home each side of it; `one_end`, the stair at the left end and one home a floor beside it (a
    narrow plate's larger homes). Behind the landing, the ground floor's services. The program drops the indoor amenity
    room and takes `walkup_services_m2`, declared. Only at most WALKUP_MAX_STOREYS storeys on a plate of at most
    WALKUP_MAX_PLATE_M2 and WALKUP_MAX_DEPTH_M deep, and no larger than the floor area one exit may serve
    (`one_exit_m2`, bcbc.exits' two_exits_over_floor_area_m2): a larger floor needs two stairs, which is the corridor
    plan's. Without a grid or cores the architect placed. Pure."""
    pm, x0, y0, W, D, storeys, f2f = _plate(massing)
    if (storeys > WALKUP_MAX_STOREYS or W * D > min(WALKUP_MAX_PLATE_M2, one_exit_m2) + 1e-6 or D > WALKUP_MAX_DEPTH_M + 1e-6
            or grid_of(option) is not None or _cores_of(option, x0, y0, W, D)):
        return []
    (sw, sl), _ = WALKUP_ASSUMPTIONS["walkup_stair_m"]
    land, _ = WALKUP_ASSUMPTIONS["walkup_landing_m"]
    col = sl + land
    units = [b for b in prog["blocks"] if b["key"] in UNIT_KEYS]
    if not units or D < col + 0.5 or W < sw + 2.0:
        return []
    wprog = walkup_program(option, prog)
    r2 = lambda v: round(v, 2)
    out = []
    for layout, cx in (("either_side", x0 + (W - sw) / 2), ("one_end", x0)):
        stair = {"block": "core", "label": "Stair", "x": r2(cx), "y": r2(y0), "w": sw, "d": sl, "area_m2": round(sw * sl, 1), "stairs": "single"}
        landing = {"block": "corridor", "label": "Landing", "x": r2(cx), "y": r2(y0 + sl), "w": sw, "d": land, "area_m2": round(sw * land, 1), "through": "core"}
        run = lambda side, end, edge, d, at, depth, length, most=None: {"side": side, "end": end, "axis": "x", "edge": edge, "dir": d, "at": at, "depth": depth,
                                                                         "len": length, "left": length, **({"max_units": most} if most else {})}
        runs = []
        if layout == "either_side":
            runs += [run("front", "left", cx, -1, y0, D, cx - x0, 1), run("front", "right", cx + sw, 1, y0, D, x0 + W - cx - sw, 1)]
        else:
            runs.append(run("front", "right", cx + sw, 1, y0, D, W - sw, 1))
        if D - col > 0.5:
            runs.append(run("rear", "mid", cx, 1, y0 + col, D - col, sw))
        out.append({"kind": "walkup", "layout": layout, "zones": [stair, landing], "runs": runs, "prog": wprog, "stair_m": [sw, sl],
                    "homes_per_floor": 2 if layout == "either_side" else 1})
    return out


def _landing_geometries(top: dict, stair: dict) -> list[dict]:
    """The stepped top of a mid-rise laid out round the one stair that comes up through it from the floors below (9 Dec
    2026, Kai, of a top floor drawn with a core of its own over the stairs of the floors below: "why are there four
    stairs... this is not needed or correct"): the stair where it stands, its landing on the plate's side of it, and the
    homes beside the two with their doors on the landing, no corridor; the width in front of the landing left as a room.
    Two ways: `through`, a home the top's full depth on each side, lit at the street and the lane as a walk-up's homes
    are; `split`, a home on the street side and one on the lane side on each side, meeting at the middle of a landing as
    wide as a corridor, so each has a door's width of it. `walkup` geometries for `_solve`, which holds these homes to
    their types' least widths. Only where the stair stands against the top's street or lane face and inside it; none
    otherwise. Pure."""
    x0, y0, W, D = (float(top[k]) for k in ("x", "y", "w", "d"))
    sx, sy, sw, sl = (float(stair[k]) for k in ("x", "y", "w", "d"))
    at_rear, at_front = abs(sy + sl - (y0 + D)) < 0.05, abs(sy - y0) < 0.05
    if not (at_rear or at_front) or sx < x0 - 0.05 or sx + sw > x0 + W + 0.05:
        return []
    r2 = lambda v: round(v, 2)
    run = lambda side, end, edge, d, at, depth, length, most=None: {"side": side, "end": end, "axis": "x", "edge": edge, "dir": d, "at": at, "depth": depth,
                                                                     "len": length, "left": length, **({"max_units": most} if most else {})}
    walk_land, _ = WALKUP_ASSUMPTIONS["walkup_landing_m"]
    corr, _ = LAYOUT_ASSUMPTIONS["corridor_width_m"]
    out = []
    for kind, land in (("through", walk_land), ("split", corr)):
        if D < sl + land + 0.5:
            continue
        ly = sy - land if at_rear else sy + sl
        zones = [{"block": "core", "label": "Stair", "x": r2(sx), "y": r2(sy), "w": r2(sw), "d": r2(sl), "area_m2": round(sw * sl, 1), "stairs": "single"},
                 {"block": "corridor", "label": "Landing", "x": r2(sx), "y": r2(ly), "w": r2(sw), "d": land, "area_m2": round(sw * land, 1), "through": "core"}]
        mid = ly + land / 2
        runs = []
        for end, edge, d, length in (("left", sx, -1, sx - x0), ("right", sx + sw, 1, x0 + W - sx - sw)):
            if length <= 0.5:
                continue
            if kind == "through":
                runs.append(run("front", end, edge, d, y0, D, length, 1))
            else:
                runs += [run("front", end, edge, d, y0, mid - y0, length, 1), run("rear", end, edge, d, mid, y0 + D - mid, length, 1)]
        if D - sl - land > 0.5:
            runs.append(run("rear" if at_front else "front", "mid", sx, 1, y0 if at_rear else ly + land, D - sl - land, sw))
        out.append({"kind": "walkup", "layout": "through", "landing": kind, "zones": zones, "runs": runs, "stair_m": [r2(sw), r2(sl)],
                    "homes_per_floor": sum(1 for r in runs if r.get("max_units"))})
    return out


def ground_extra(option: dict, f2f: float) -> float:
    """How much taller the ground floor is than the floors above (`option.ground_floor_height_m`, 23 Nov 2026: a 4.5 m
    shop floor was drawn at the 3.3 m of the floors over it). 0 where none is given, or where it is not taller; a
    ground floor of 2.8 to 8 m is taken, anything else ignored."""
    own = _given_storey(option, 0)       # the ground floor's own height in the storey heights, where one is given
    try:
        g = own if own is not None else float((option or {}).get("ground_floor_height_m") or 0)
    except (TypeError, ValueError):
        return 0.0
    return round(g - f2f, 2) if 2.8 <= g <= 8.0 and g > f2f + 0.01 else 0.0


STOREY_HEIGHT_RANGE_M = (2.4, 8.0)      # a storey's own height outside this is ignored and the typical one used


def _given_storey(option: dict, lv: int) -> float | None:
    """A storey's own height (`option.storey_heights_m`, ground floor first, 5 Dec 2026, the wish list's "a height per
    storey"), where one is given for that storey and lies in STOREY_HEIGHT_RANGE_M; None otherwise."""
    hs = (option or {}).get("storey_heights_m")
    if not isinstance(hs, list) or not 0 <= lv < len(hs) or hs[lv] in (None, "") or isinstance(hs[lv], bool):
        return None
    try:
        v = float(hs[lv])
    except (TypeError, ValueError):
        return None
    lo, hi = STOREY_HEIGHT_RANGE_M
    return round(v, 2) if lo <= v <= hi else None


def storey_height(option: dict, lv: int, f2f: float) -> float:
    """One storey's floor to floor: its own height where the option gives one, the ground floor's (a taller ground
    floor) at level 0, else the typical floor to floor."""
    if lv == 0:
        return round(f2f + ground_extra(option, f2f), 2)
    own = _given_storey(option, lv)
    return own if own is not None else f2f


def storey_heights(option: dict, storeys: int, f2f: float) -> list[float]:
    """Every storey's floor to floor, ground floor first."""
    return [storey_height(option, lv, f2f) for lv in range(max(0, int(storeys or 0)))]


def own_storey_heights(option: dict, storeys: int) -> bool:
    """Whether any storey above the ground floor has its own height (the ground floor's is ground_extra's)."""
    return any(_given_storey(option, lv) is not None for lv in range(1, max(0, int(storeys or 0))))


def _floor_z(option: dict, lv: int, f2f: float) -> float:
    """A floor's height above the ground floor: the storeys under it, each at its own height."""
    return round(float(sum(storey_height(option, i, f2f) for i in range(max(0, lv)))), 2)


def _run_rect(r: dict, length: float) -> tuple[float, float, float, float]:
    """The rectangle the next `length` of a run takes, from where it is filled to, in its direction: along x a strip
    of the run's depth, along y (a point tower's sides) the same turned. Pure."""
    s = r["edge"] + r["dir"] * (r["len"] - r["left"] - r.get("far", 0.0)) + (0 if r["dir"] > 0 else -length)
    return (s, r["at"], length, r["depth"]) if r["axis"] == "x" else (r["at"], s, r["depth"], length)


def _far_rect(r: dict, length: float) -> tuple[float, float, float, float]:
    """The rectangle `length` of a run takes at its far end, the end it is filled toward (a corridor run across the
    plate puts the street's rooms at the street end of a strip, which a run filled from the core reaches last)."""
    off = r["len"] - r.get("far", 0.0) - length
    s = r["edge"] + r["dir"] * off + (0 if r["dir"] > 0 else -length)
    return (s, r["at"], length, r["depth"]) if r["axis"] == "x" else (r["at"], s, r["depth"], length)


def _t(z: dict) -> dict:
    """A zone with its x and y swapped: the plan as it reads with the plate turned a quarter (see `_solve`, `across`)."""
    return {**z, "x": z["y"], "y": z["x"], "w": z["d"], "d": z["w"]}


# ---------------------------------------------------------------- building types, the program brief, lifts (24 Nov 2026)

# What kind of building the option is (`option.building_type`). A second simulated panel found every option laid out as
# one double-loaded apartment slab: a sixplex got a lift core and a corridor, a tower a 21 m-deep bar, a supportive
# building no desk or staff room. "apartment" is the solver as it was; the other two are laid out by their own rules.
BUILDING_TYPES = ("apartment", "ground_oriented", "tower")
BUILDING_TYPE_WORDS = {"apartment": "an apartment building (homes off a corridor and a core)",
                       "ground_oriented": "ground-oriented homes (townhouses, a multiplex, stacked townhouses: each home its own door, no corridor or lift)",
                       "tower": "a tower (a podium and a tower plate over it, one core with a scissor stair and the lifts)"}

# Declared placeholders for the two new types and the lifts, not rules.
TYPOLOGY_ASSUMPTIONS = {
    "go_row_depth_m": (11.0, "a ground-oriented home's depth from its front wall to its back wall; a deeper plate takes a second row behind a courtyard"),
    "go_row_min_m": (7.5, "the shallowest row of ground-oriented homes; under it there is no second row"),
    "go_courtyard_m": (6.0, "the courtyard between a front and a rear building, which both rows' homes face"),
    "go_min_width_m": (4.2, "the narrowest a ground-oriented home is laid out, its stair included"),
    "go_oversize_max": (1.3, "a ground-oriented home is drawn up to this much larger than its type asks, where its floors and width round up; past that it takes fewer floors and a smaller home goes over it"),
    "go_amenity_homes": (12, "below this many ground-oriented homes no indoor amenity room is laid out, each home has its own outdoor space"),
    "go_services_m2": (10.0, "garbage, recycling and meters for ground-oriented homes, plus the bicycle spaces"),
    "tower_plate_m2": (650.0, "a tower's floor plate, within the 550 to 750 m² a single core with a scissor stair serves well"),
    "lift_homes_each": (70, "homes one elevator serves at this stage; BC Housing's guidelines ask for an elevator analysis, which this stands in for"),
    "lift_min_over_six": (2, "elevators in a building over six storeys at the least, so one can be out of service"),
}


def building_type(option: dict) -> str:
    """The option's building type, "apartment" where none is given or the word is not one of BUILDING_TYPES."""
    t = str((option or {}).get("building_type") or "").strip().lower()
    return t if t in BUILDING_TYPES else "apartment"


def lifts_needed(homes: int, storeys: int, ground_oriented: bool = False, beds: int = 0) -> dict[str, Any]:
    """The elevators a building of this many homes and storeys wants, a declared placeholder (24 Nov 2026: an operator's
    review asked for lifts by home count; the layout drew one whatever the homes). None for ground-oriented homes or a
    walk-up of at most three storeys (Part 9), one per `lift_homes_each` homes above that, at least two over six storeys.
    Beds count too (25 Nov 2026: a six-storey, 80-bed shelter passed as "a walk-up"): each sleeping room of four is a
    place, and a shelter that sleeps people above the ground floor needs at least one elevator, for its accessible beds."""
    each, _ = TYPOLOGY_ASSUMPTIONS["lift_homes_each"]
    floor_two, _ = TYPOLOGY_ASSUMPTIONS["lift_min_over_six"]
    rooms = -(-int(beds or 0) // 4)
    places = int(homes or 0) + rooms
    if ground_oriented and not beds:
        return {"lifts": 0, "words": "no elevator: each home has its own door at grade"}
    if not places or (storeys <= WALKUP_MAX_STOREYS and not beds) or storeys <= 1:
        return {"lifts": 0, "words": f"no elevator: {storeys} storeys or fewer, a walk-up" if places else "no elevator: no homes or beds"}
    n = max(1, math.ceil(places / each))
    if storeys > MIDRISE_MAX_STOREYS:
        n = max(n, floor_two)
    what = " and ".join(x for x in (f"{homes} homes" if homes else "", f"{beds} beds in {rooms} rooms of four" if beds else "") if x)
    return {"lifts": n, "words": f"{n} elevator{'s' if n != 1 else ''} for {what} on {storeys} storeys: one per {each} places"
                                 + (f", at least {floor_two} over {MIDRISE_MAX_STOREYS} storeys" if storeys > MIDRISE_MAX_STOREYS else "")
                                 + ("; a shelter that sleeps people above the ground floor needs one for its accessible beds" if beds and storeys <= WALKUP_MAX_STOREYS else "")
                                 + " (a placeholder for an elevator analysis)"}


# The program brief (`option.program_brief`): the spaces a kind of housing runs on beyond its homes, each a named block
# with an area and where it goes. A brief the option does not carry is the default for its housing type below, every
# figure a declared placeholder until the operator's own brief replaces it (24 Nov 2026: a supportive building had no
# desk, staff room, clinic or laundry, and a shelter no sleeping rooms).
BRIEF_DEFAULTS: dict[str, list[dict]] = {
    "supportive": [
        {"label": "24/7 front desk", "area_m2": 12, "next_to": "entry", "note": "staffed at all hours, beside the entry with a view of it and of the lift"},
        {"label": "Staff office", "area_m2": 15},
        {"label": "Staff washroom", "area_m2": 4},
        {"label": "Program room", "area_m2": 40, "note": "case planning, groups, life skills"},
        {"label": "Shared kitchen and dining", "per_home_m2": 1.0, "min_m2": 40, "replaces_amenity": True, "note": "meals that meet Canada's Food Guide (the Supportive Housing Program Framework's services)"},
        {"label": "Laundry", "per_home_m2": 0.4, "min_m2": 15},
        {"label": "Harm reduction room", "area_m2": 10, "note": "a room the operator can staff for overdose prevention, where its model includes one"},
    ],
    "transitional": [
        {"label": "Front desk", "area_m2": 10, "next_to": "entry"},
        {"label": "Staff office", "area_m2": 15},
        {"label": "Program room", "area_m2": 30},
        {"label": "Laundry", "per_home_m2": 0.4, "min_m2": 15},
    ],
    "shelter": [
        {"label": "24/7 front desk", "area_m2": 12, "next_to": "entry", "note": "24/7 access unless BC Housing approves otherwise (Emergency Shelter Program Framework)"},
        {"label": "Staff office", "area_m2": 15},
        {"label": "Sleeping rooms", "beds_per_room": 4, "per_bed_m2": 4.6, "where": "upper", "note": "four beds a room at most, 4.6 m² a bed space (Shelter Design Guidelines, rule bch.shelter.bed_space), plus 10% for the room's door and clearances"},
        {"label": "Washrooms and showers", "per_bed_m2": 0.6},
        {"label": "Dining", "per_bed_m2": 1.0, "min_m2": 30, "replaces_amenity": True},
        {"label": "Laundry", "per_bed_m2": 0.25, "min_m2": 12},
        {"label": "Lockers and storage", "per_bed_m2": 0.3},
    ],
}


def program_brief(option: dict) -> list[dict]:
    """The option's brief, or the default for its housing type, each item with its area worked out: a fixed area, or
    an area a home or a bed with a least area, or a shelter's sleeping rooms by beds. Items with no area are dropped.
    Every item says whether it is the operator's (`option.program_brief`) or the default placeholder. Pure."""
    from .checks import housing_kind, housing_parts
    own = option.get("program_brief")
    kind = housing_kind(option)
    parts = housing_parts(option)
    homes = sum(int((option.get("units") or {}).get(k) or 0) for k in UNIT_KEYS)
    beds = option.get("beds")
    beds = int(beds) if isinstance(beds, (int, float)) and not isinstance(beds, bool) and beds > 0 else 0
    if isinstance(own, list) and own:
        items, source = own, "option.program_brief"
    else:
        items = list(BRIEF_DEFAULTS.get(kind, []))
        # a shelter or supportive part of a mixed building takes the part's own spaces
        if kind == "independent" and "shelter" in parts:
            items += [dict(i, label=f"Shelter: {i['label']}") for i in BRIEF_DEFAULTS["shelter"]]
        if kind == "independent" and "supportive" in parts:
            items += [dict(i, label=f"Supportive: {i['label']}") for i in BRIEF_DEFAULTS["supportive"] if not i.get("replaces_amenity")]
        source = "placeholder"
    out = []
    for it in items:
        if not isinstance(it, dict) or not str(it.get("label") or "").strip():
            continue
        try:
            if it.get("beds_per_room"):
                rooms = math.ceil(beds / int(it["beds_per_room"])) if beds else 0
                area = rooms * int(it["beds_per_room"]) * float(it.get("per_bed_m2") or 4.6) * 1.10
                words = f"{rooms} rooms of up to {int(it['beds_per_room'])} beds for {beds} beds"
            elif it.get("per_bed_m2"):
                area = max(float(it.get("min_m2") or 0), beds * float(it["per_bed_m2"])) if beds else 0
                words = f"{float(it['per_bed_m2']):g} m² a bed × {beds} beds" + (f", at least {float(it['min_m2']):g} m²" if it.get("min_m2") else "")
            elif it.get("per_home_m2"):
                n = homes or beds
                area = max(float(it.get("min_m2") or 0), n * float(it["per_home_m2"])) if n else 0
                words = f"{float(it['per_home_m2']):g} m² a home × {n}" + (f", at least {float(it['min_m2']):g} m²" if it.get("min_m2") else "")
            else:
                area, words = float(it.get("area_m2") or 0), ""
        except (TypeError, ValueError):
            continue
        if area <= 0:
            continue
        out.append({"label": str(it["label"]).strip(), "area_m2": round(area, 1), "next_to": it.get("next_to"), "where": it.get("where") or "ground",
                    "replaces_amenity": bool(it.get("replaces_amenity")), "source": source, "note": "; ".join(x for x in (words, it.get("note") or "") if x),
                    **({"use": "community"} if it.get("use") == "community" else {})})
    return out


def _go_program(option: dict, prog: dict) -> dict:
    """The program of ground-oriented homes: no indoor amenity under `go_amenity_homes` homes, services at
    `go_services_m2` plus the bicycles, and the typology's assumptions listed."""
    serv, _ = TYPOLOGY_ASSUMPTIONS["go_services_m2"]
    few, _ = TYPOLOGY_ASSUMPTIONS["go_amenity_homes"]
    bike_each, _ = LAYOUT_ASSUMPTIONS["bicycle_m2_per_space"]
    bikes = int(option.get("bicycle_spaces") or 0)
    out = []
    for b in prog["blocks"]:
        if b["key"] == "amenity" and prog["units_total"] < few:
            continue
        if b["key"] == "services":
            # bicycles go in each home or its yard, not a shared room
            b = dict(b, area_m2=round(serv, 1), note=f"{serv:.0f} m² services for ground-oriented homes; the {bikes} bicycle spaces are in the homes and their yards")
        out.append(b)
    return dict(prog, blocks=out, assumptions=prog["assumptions"] + [{"key": k, "value": v, "note": n} for k, (v, n) in TYPOLOGY_ASSUMPTIONS.items() if k.startswith("go_")])


def _solve_ground_oriented(site: dict, option: dict, ledger: dict, massing: dict, prog: dict) -> dict[str, Any]:
    """Ground-oriented homes on the plate: rows of homes side by side across the plate's width, each home the row's
    depth with its own door and stair, in columns: a home runs up through the floors its area needs (a townhouse), and
    a home that needs fewer has another over it, reached by its own stair (a flat, or stacked townhouses); over three
    storeys a home spans at most two. A plate deep enough for two rows and a courtyard takes a front and a rear
    building; one deep enough for two rows but not the courtyard takes them back to back. No corridor, no core, no lift.
    The ground floor's own uses take a slice of a row's ground floor, homes over them; services take what is left."""
    pm, x0, y0, W, D, storeys, f2f = _plate(massing)
    prog = _go_program(option, prog)
    row_max, _ = TYPOLOGY_ASSUMPTIONS["go_row_depth_m"]
    row_min, _ = TYPOLOGY_ASSUMPTIONS["go_row_min_m"]
    court, _ = TYPOLOGY_ASSUMPTIONS["go_courtyard_m"]
    w_min, _ = TYPOLOGY_ASSUMPTIONS["go_min_width_m"]
    warnings: list[str] = []
    if D >= 2 * row_min + court:
        dr = min(row_max, (D - court) / 2)
        rows = [{"side": "front", "y": y0, "d": dr}, {"side": "rear", "y": y0 + D - dr, "d": dr}]
        court_d = D - 2 * dr
    elif D >= 2 * row_min:
        # too shallow for a courtyard, deep enough for two rows: back to back, each home lit from its own face (25 Nov
        # 2026: a 16 m plate on a 10 m lot held one 11 m row and a 5 m yard, so 1 of 4 homes was placed)
        dr = min(row_max, D / 2)
        rows = [{"side": "front", "y": y0, "d": dr}, {"side": "rear", "y": y0 + D - dr, "d": dr}]
        court_d = 0.0
        warnings.append(f"The plate is {D:.1f} m deep: two rows of homes back to back, each {dr:.1f} m deep and lit from its own face "
                        f"(a courtyard between them needs {2 * row_min + court:g} m).")
    else:
        dr = min(row_max, D)
        rows = [{"side": "front", "y": y0, "d": dr}]
        court_d = 0.0
        if D > dr + 0.5:
            warnings.append(f"The plate is {D:.1f} m deep; one row of homes {dr:.1f} m deep stands at the street, the {D - dr:.1f} m behind it is yard (two rows and a courtyard need {2 * row_min + court:g} m).")
    # Homes in columns (25 Nov 2026, the small-lot architect: 3 of 4 placed on 609 Heatley and 2 of 4 on a 10 m lot, every
    # home drawn as a townhouse the full height at the narrowest width, so a one-bedroom took a three-storey house's
    # width and the 10 m² of services took a whole home's slice of every floor). Each row is filled with columns across
    # its width; a home takes the floors its area needs (a townhouse when it needs them all, a flat over or under another
    # home when it needs fewer, entered by its own stair), drawn at most `go_oversize_max` larger than its type asks
    # where it can be. Over three storeys a home spans at most two (stacked townhouses). Eight orders of placing are
    # tried (largest or smallest first, tall or flat, over another home or a column of its own first) and the plan that
    # places the most homes is kept, then the one with the most doors at grade, then the least drawn over the program.
    max_span = storeys if storeys <= WALKUP_MAX_STOREYS else 2
    over, _ = TYPOLOGY_ASSUMPTIONS["go_oversize_max"]
    r2 = lambda v: round(v, 2)
    d0 = rows[0]["d"]
    units = [b for b in prog["blocks"] if b["key"] in UNIT_KEYS]
    acc_want = int(option.get("accessible_units") or 0)
    # The window wall each row's homes have, a floor (8 Dec 2026): the row's outer face (the street, or the rear where it
    # takes windows) and its inner face where a courtyard or a yard is behind it; back to back, the outer face alone. A
    # home's living room and bedrooms stand on its floors' faces, so a home k floors high in a column w wide has w × faces ×
    # k of window wall, which must hold its rooms (UNIT_WINDOW_M).
    blank = blank_sides(site, massing)
    if len(rows) == 2:
        faces = [1 + (court_d > 0.3), (0 if "rear" in blank else 1) + (court_d > 0.3)]
    else:
        faces = [1 + (D > dr + 0.3 or "rear" not in blank)]
    faces = [max(1, f) for f in faces]
    need_w = lambda b, k, ri: float(b.get("window_m") or 0) / (faces[ri] * max(1, k))      # noqa: E731

    def pack(largest_first: bool, tall: bool, stack_first: bool, acc_first: bool) -> dict[str, Any]:
        floors = [{"level": lv, "name": "Ground floor" if lv == 0 else f"Level {lv + 1}", "z": _floor_z(option, lv, f2f), "zones": [], "spare_m2": 0.0} for lv in range(storeys)]
        left = [W for _ in rows]
        used_x = [x0 for _ in rows]
        cols: list[dict] = []          # {ri, x, w, top: the next free level, use: a ground-floor use stands in it}
        shortfall: list[dict] = []
        notes: list[str] = []
        st = {"hid": 0, "placed": 0, "upper": 0, "over_m2": 0.0, "acc": 0}

        def zone(c: dict, b: dict, **extra) -> dict:
            r = rows[c["ri"]]
            return {"block": b["key"], "label": b["label"], "x": r2(c["x"]), "y": r2(r["y"]), "w": r2(c["w"]), "d": r2(r["d"]),
                    "area_m2": round(c["w"] * r["d"], 1), "side": r["side"], **extra}

        def open_col(width: float, rows_first: list[int] | None = None) -> dict | None:
            for ri in (rows_first or list(range(len(rows)))):
                if width <= left[ri] + 0.01:
                    c = {"ri": ri, "x": used_x[ri], "w": width, "top": 0}
                    used_x[ri] += width
                    left[ri] -= width
                    cols.append(c)
                    return c
            return None

        def put_home(c: dict, b: dict, k: int, accessible: bool = False) -> None:
            st["hid"] += 1
            lo = c["top"]
            for lv in range(lo, lo + k):
                z = zone(c, b, home=st["hid"], levels=[lo, lo + k - 1], entry="at grade" if lo == 0 else "by its own stair")
                if lv == lo:
                    z["unit"] = b["key"]          # as the corridor solver marks a home (`_homes_on` reads the key)
                    if accessible:
                        z["accessible"] = True
                floors[lv]["zones"].append(z)
            c["top"] = lo + k
            st["placed"] += 1
            st["upper"] += lo > 0
            st["over_m2"] += max(0.0, c["w"] * rows[c["ri"]]["d"] * k - b["gross_m2_each"])

        def over_one(b: dict, cap: float) -> tuple[dict, int] | None:
            g = b["gross_m2_each"]
            for c in cols:
                free = storeys - c["top"]
                if free <= 0 or c["w"] < w_min - 0.01:
                    continue
                k = max(1, math.ceil(g / (c["w"] * rows[c["ri"]]["d"]) - 1e-9))
                # and its floors' faces hold its living room and bedrooms (8 Dec 2026)
                if k <= min(free, max_span) and c["w"] * rows[c["ri"]]["d"] * k <= g * cap + 0.01 and c["w"] + 0.01 >= need_w(b, k, c["ri"]):
                    return c, k
            return None

        def own_column(b: dict) -> bool:
            g = b["gross_m2_each"]
            ks = [k for k in range(1, max_span + 1) if w_min * d0 * k <= g * over + 0.01] or [1]
            first = max(ks) if tall else min(ks)
            for k in [first] + [k for k in range(first + 1, max_span + 1)]:      # then taller and narrower, as a last resort
                # as wide as its area asks over k floors, and as its rooms' window wall asks on the row's faces
                for ri in range(len(rows)):
                    c = open_col(max(w_min, g / (d0 * k), need_w(b, k, ri)), [ri])
                    if c:
                        put_home(c, b, k)
                        return True
            return False

        # the ground floor's own uses that are a program (a shop, a community room from the brief): a slice of the front
        # row's ground floor each, at the street end; homes may stand over them
        for b in [b for b in prog["blocks"] if b["key"] in ("non_residential", "other")]:
            width = b["area_m2"] / d0
            c = open_col(width)
            if not c:
                shortfall.append({"block": b["key"], "label": b["label"], "area_m2": round(b["area_m2"], 1)})
                continue
            floors[0]["zones"].append(dict(zone(c, b), area_m2=round(b["area_m2"], 1), **({"entry": True} if b.get("next_to") == "entry" else {})))
            c["top"], c["use"] = (1 if width >= w_min - 0.01 else storeys), True
        left_count = {b["key"]: int(b["count"]) for b in units}
        acc_left = acc_want
        # accessible homes first (25 Nov 2026: an accessible home needs its rooms on one floor at grade): each a one-floor
        # home at grade, the smallest type there is; the homes placed next may stand over it, reached by their own stair
        for b in (sorted(units, key=lambda b: b["gross_m2_each"]) if acc_first else []):
            while acc_left and left_count[b["key"]]:
                c = next((c for c in (open_col(max(w_min, b["gross_m2_each"] / d0, need_w(b, 1, ri)), [ri]) for ri in range(len(rows))) if c), None)
                if not c:
                    break
                put_home(c, b, 1, accessible=True)
                left_count[b["key"]] -= 1
                acc_left -= 1
        for b in sorted(units, key=lambda b: b["gross_m2_each"], reverse=largest_first):
            g = b["gross_m2_each"]
            for _ in range(left_count[b["key"]]):
                hit = over_one(b, over) if stack_first else None
                if hit:
                    put_home(hit[0], b, hit[1])
                    continue
                if own_column(b):
                    continue
                hit = over_one(b, over) or over_one(b, 2.0)     # over another home after all, larger than it asks
                if hit:
                    put_home(hit[0], b, hit[1])
                    continue
                sf = next((s for s in shortfall if s["block"] == b["key"]), None)
                if sf:
                    sf["units"] += 1
                    sf["area_m2"] = round(sf["area_m2"] + g, 1)
                else:
                    shortfall.append({"block": b["key"], "label": b["label"], "units": 1, "area_m2": g})
        # placed without that first pass: a one-floor home at grade is an accessible home, the smallest first
        if not acc_first:
            for z in sorted((z for z in floors[0]["zones"] if z.get("unit") and z.get("levels") == [0, 0] and not z.get("accessible")), key=lambda z: z["area_m2"]):
                if not acc_left:
                    break
                z["accessible"] = True
                acc_left -= 1
        st["acc"] = acc_want - acc_left
        if acc_want and acc_left:
            notes.append(f"{acc_left} of the {acc_want} accessible homes are not drawn: each is a one-floor home at grade, "
                         "and the ground floor has no room left for one.")
        elif acc_want and storeys > 1:
            notes.append("The accessible homes are one-floor homes at grade, with the homes over them reached by their own stair (a garden flat under a townhouse).")
        # the shared rooms the homes do not stand on: in a row's ground floor left over, else the services are a shed in
        # the yard (they no longer take a home's slice of every floor)
        for b in [b for b in prog["blocks"] if b["key"] in ("amenity", "services")]:
            order = [len(rows) - 1, 0] if b["key"] == "services" else [0, len(rows) - 1]
            ri = next((ri for ri in dict.fromkeys(order) if b["area_m2"] / rows[ri]["d"] <= left[ri] + 0.01), None)
            if ri is None:
                if b["key"] == "services":
                    notes.append(f"The {b['area_m2']:,.0f} m² of services do not fit the ground floor beside the homes: a shed in the yard, or below grade.")
                else:
                    shortfall.append({"block": b["key"], "label": b["label"], "area_m2": round(b["area_m2"], 1)})
                continue
            c = {"ri": ri, "x": used_x[ri], "w": b["area_m2"] / rows[ri]["d"], "top": 1, "use": True}
            used_x[ri] += c["w"]
            left[ri] -= c["w"]
            cols.append(c)
            floors[0]["zones"].append(dict(zone(c, b), area_m2=round(b["area_m2"], 1)))
        # the floors no home stands on, and what is left of each row's width: spare
        for c in cols:
            for lv in range(c["top"], storeys):
                floors[lv]["zones"].append(zone(c, {"key": "spare", "label": "Over the ground floor's other uses" if c.get("use") else "Spare over the home below"}))
        for ri, rest in enumerate(left):
            if rest > 0.3:
                for lv in range(storeys):
                    floors[lv]["zones"].append(zone({"ri": ri, "x": used_x[ri], "w": rest}, {"key": "spare", "label": "Spare"}))
        return {"floors": floors, "shortfall": shortfall, "notes": notes, **st}

    tries = [pack(a, b, c, e) for e in (True, False) for a in (True, False) for b in (True, False) for c in (False, True)]
    best = max(tries, key=lambda t: (t["placed"], t["acc"], -t["upper"], -round(t["over_m2"], 1)))
    floors, shortfall = best["floors"], best["shortfall"]
    warnings += best["notes"]
    # where homes are left over, say how much of the plates they would need (25 Nov 2026: "the one-bedroom did not fit"
    # with no reason beside 10 m² spare a floor)
    if any(s.get("units") for s in shortfall):
        need = sum(b["gross_m2_each"] * int(b["count"]) for b in units)
        have = sum(r["d"] for r in rows) * W * storeys
        warnings.append(f"The {sum(int(b['count']) for b in units)} homes asked for need {need:,.0f} m² of the {have:,.0f} m² the rows of homes hold "
                        f"({need / have:.0%}); homes at least {w_min:g} m wide, each through the floors its area needs, leave "
                        f"{sum(s.get('units', 0) for s in shortfall)} over: one home fewer, smaller homes, or a larger plate.")
    for fl in floors:
        if court_d > 0.3:
            fl["zones"].append({"block": "void", "label": "Courtyard", "x": r2(x0), "y": r2(y0 + rows[0]["d"]), "w": r2(W), "d": r2(court_d), "area_m2": round(W * court_d, 1), "side": "front"})
        elif len(rows) == 1 and D > dr + 0.3:
            fl["zones"].append({"block": "void", "label": "Yard", "x": r2(x0), "y": r2(y0 + dr), "w": r2(W), "d": r2(D - dr), "area_m2": round(W * (D - dr), 1), "side": "rear"})
        fl["spare_m2"] = round(sum(z["area_m2"] for z in fl["zones"] if z["block"] == "spare"), 1)
    # what kind of homes they are, read from what was drawn
    spans = {}
    for fl in floors:
        for z in fl["zones"]:
            if z.get("home") and z.get("unit"):
                spans[z["home"]] = (z["levels"][0], z["levels"][1] - z["levels"][0] + 1)
    stacked = any(lo > 0 for lo, _ in spans.values())
    tall = any(n > 1 for _, n in spans.values())
    homes_kind = ("stacked townhouses" if stacked and tall else "homes stacked as flats" if stacked
                  else "townhouses" if tall else "one-floor homes")
    plate = {"x": r2(x0), "y": r2(y0), "width_m": r2(W), "depth_m": r2(D), "storeys": storeys, "floor_to_floor_m": f2f, "double_loaded": False, "unit_depth_m": r2(dr),
             "arrangement": "ground_oriented", "stacking": "homes",
             "ground_oriented": {"rows": len(rows), "row_depth_m": r2(dr), "courtyard_m": r2(court_d), "back_to_back": len(rows) == 2 and court_d <= 0.3,
                                 "home_spans": sorted({n for _, n in spans.values()}), "homes": homes_kind}}
    if ground_extra(option, f2f):
        plate["ground_floor_m"] = round(f2f + ground_extra(option, f2f), 2)
    L = _assemble(site, option, ledger, massing, prog, plate, floors, shortfall, warnings, edited=False, geometry=[])
    # the corridor-and-core rules do not apply; what applies is that every home has a door of its own
    L["adjacencies"] = [c for c in L["adjacencies"] if c["id"] not in ("core_centre", "units_both_sides", "accessible_core", "amenity_entry")]
    upper = any(z.get("levels", [0])[0] > 0 for fl in floors for z in fl["zones"] if z.get("home"))
    L["adjacencies"].append({"id": "own_entry", "block": "units", "rule": "every home with a door of its own, no common corridor or lift", "status": "pass" if not upper else "conditional",
                             "note": ("each home's door is at grade and its stair inside it" if not upper else
                                      "the lower homes' doors are at grade; the upper homes are reached by their own stair, whose run and exit the architect draws")})
    L["egress"] = _ground_egress(L["floors"], [])
    return L


def _ground_egress(floors: list[dict], tiers: list[tuple[int, int]], access: str | None = None) -> dict[str, Any]:
    """Exits for ground-oriented homes: each home its own door, its own stair inside it. A home over three storeys, or
    an upper home reached by its own stair, is a placeholder the architect confirms against Part 9 (9.9.9: egress from
    dwelling units), which the rules do not hold. A flat on one floor (an R1-1 form's stacked flats carry no `home`) is a
    home with its own door too (8 Dec 2026: they were not counted, and the R1-1 forms read "no home is placed").
    `access` is how an R1-1 form's upper flats are reached (r11.ACCESS): "exterior" (or "between", which
    stair_between.courtyard reads again) an exterior stair and open walkway, "core" the stair in the building's core
    where the floor has one; else their own stair."""
    out = []
    by_core = any(z.get("block") == "core" and z.get("stairs") == "single" for fl in floors for z in fl["zones"])
    way = ("from the stair in the building's core, a single exit stair" if access == "core" and by_core else
           "by an exterior stair and an open walkway on the face they are entered from, a single exit stair" if access in ("exterior", "core", "between") else
           "by their own stair")
    for fl in floors:
        homes = sorted({z["home"] for z in fl["zones"] if z.get("home")}) + [i for i, z in enumerate(fl["zones"]) if z.get("unit") and not z.get("home")]
        upper = any(z.get("home") and z["levels"][0] > 0 for z in fl["zones"]) or (fl["level"] > 0 and any(z.get("unit") and not z.get("home") for z in fl["zones"]))
        out.append({"level": fl["level"], "name": fl["name"], "exits": len(homes), "exits_required": 1 if homes else 0, "separation_m": None, "separation_min_m": None,
                    "farthest_travel_m": None, "travel_limit_m": None, "farthest_unit": None, "dead_end_m": None, "dead_end_limit_m": None,
                    "status": "uncertain" if upper else "pass",
                    "notes": ([f"each home on this floor reaches its own door; the upper homes do so {way}, to confirm against Part 9 (9.9.9), not in the rules"] if upper
                              else ["each home on this floor has its own door " + ("and stair" if any(z.get("home") for z in fl["zones"]) else "at grade") + "; no common corridor"] if homes else [])})
    overall = "uncertain" if any(f["status"] == "uncertain" for f in out) else "pass"
    # no homes placed is no exit read, never a pass (25 Nov 2026: "0 of 6 homes fit" beside "Egress … pass")
    if not any(f["exits"] for f in out):
        return {"rule_id": EGRESS_RULE, "sprinklered": False, "sprinklered_is_placeholder": True, "limits": {}, "floors": out, "status": "uncertain", "scissor_stair": False,
                "ground_oriented": True, "summary": "Egress (ground-oriented homes): no home is placed on the plates, so there are no exits to read."}
    return {"rule_id": EGRESS_RULE, "sprinklered": False, "sprinklered_is_placeholder": True, "limits": {}, "floors": out, "status": overall, "scissor_stair": False, "ground_oriented": True,
            "summary": "Egress (ground-oriented homes): every home has its own door" + (" at grade" if overall == "pass" else f"; the upper homes reach theirs {way}, a placeholder to confirm against Part 9")
                       + ("; no common corridor, exit stair or lift." if way == "by their own stair" else "; no common corridor or lift.")}


def _solve_tower(site: dict, option: dict, ledger: dict, massing: dict, prog: dict) -> dict[str, Any]:
    """A tower: the podium's floors on the podium plate and the tower's floors on the tower plate over it (massing's
    `tower`), each laid out as a plate of its own and joined, the ground around the tower plate on its floors a cut-out
    (the podium's roof). The podium takes the ground floor's uses and the homes it holds, the tower the rest. Without a
    podium the tower plate runs from the ground. A mid-rise whose top storeys step back (massing's `upper`, 8 Dec 2026)
    is laid out the same way: the lower storeys on the whole plate, the top ones on theirs, the roof round it a cut-out;
    the top takes the lower floors' cores where they stand inside it, so the stairs run through."""
    import copy
    pm = next(x for x in massing["masses"] if x["name"] == "proposed")
    upper = None if pm.get("tower") else pm.get("upper")
    tw = upper or pm["tower"]
    P = int(upper["from_level"]) if upper else int(pm.get("podium_storeys") or 0)
    S = int(pm["storeys"])

    def sub(r: dict, storeys: int) -> dict:
        mass = {k: v for k, v in pm.items() if k not in ("parts", "plate_origin", "angle_deg", "tower", "tiers", "upper", "plates_m2")}
        mass.update(footprint=[[r["x"], r["y"]], [r["x"] + r["w"], r["y"]], [r["x"] + r["w"], r["y"] + r["d"]], [r["x"], r["y"] + r["d"]]],
                    plate_width_m=r["w"], plate_depth_m=r["d"], storeys=storeys)
        return {**massing, "masses": [mass] + [m for m in massing["masses"] if m["name"] != "proposed"]}

    if P <= 0:
        L = _solve_plate(site, option, ledger, sub(tw, S), prog)
        L["plate"]["tower"] = {**{k: tw[k] for k in ("x", "y", "w", "d")}, "from_level": 0}
        return L
    pod = {"x": float(pm["footprint"][0][0]), "y": float(pm["footprint"][0][1]), "w": float(pm["plate_width_m"]), "d": float(pm["plate_depth_m"])}
    A = _solve_plate(site, option, ledger, sub(pod, P), copy.deepcopy(prog))
    owed = {s["block"]: int(s["units"]) for s in A["shortfall"] if s.get("units")}

    def upper_prog(owed_now: dict[str, int]) -> dict:
        """The upper floors' program: the option's homes the lower floors could not hold. A stepped top whose lower floors
        hold them all keeps every home type at none, so its floor is homes drawn in spare floor (`_fill_spare`), never a
        floor left spare (9 Dec 2026, Kai: "there should be no spare space")."""
        keys = [b for b in prog["blocks"] if b["key"] in UNIT_KEYS and (owed_now.get(b["key"]) or (upper and not any(owed_now.values())))]
        return {**prog, "units_total": sum(owed_now.values()), "no_lobby": True, "accessible_units": 0,
                "blocks": [{**b, "count": owed_now.get(b["key"], 0), "area_m2": round(owed_now.get(b["key"], 0) * b["gross_m2_each"], 1)} for b in keys]}

    prog_b = upper_prog(owed)
    B = _solve_plate(site, option, ledger, sub(tw, S - P), prog_b) if prog_b["blocks"] else None
    aligned = landed = False
    if upper and B:
        # the stairs run through: the top floors take the lower floors' cores that reach into the top's plate, where every
        # one of them stands wholly inside it (a stair cut by the step line runs nowhere), kept where that places as many
        # homes with exits no worse; a core wholly on the roof stops under it
        def meets(c: dict) -> bool:
            return c["x"] < tw["x"] + tw["w"] - 0.05 and tw["x"] < c["x"] + c["w"] - 0.05 and c["y"] < tw["y"] + tw["d"] - 0.05 and tw["y"] < c["y"] + c["d"] - 0.05
        # each core as the floors below have it: an elevators' core (`stairs: "none"`) is no exit, a scissor stair two
        keep = ("x", "y", "w", "d", "stairs", "lift")
        lower_all = [{k: z[k] for k in keep if k in z} for z in A["floors"][-1]["zones"] if z["block"] == "core"]
        cores = [c for c in lower_all if meets(c)]
        inside = cores and all(c["x"] >= tw["x"] - 0.05 and c["y"] >= tw["y"] - 0.05 and c["x"] + c["w"] <= tw["x"] + tw["w"] + 0.05
                               and c["y"] + c["d"] <= tw["y"] + tw["d"] + 0.05 for c in cores)
        rank = lambda x: _STATUS_RANK.get((x.get("egress") or {}).get("status"), 0)
        one_exit = float(((_find(ledger["results"], rule_id=EGRESS_RULE) or {}).get("values") or {}).get("two_exits_over_floor_area_m2") or 150.0)
        bay = LAYOUT_ASSUMPTIONS["core_bay_m"][0]
        exits_in = lambda cs: sum(0 if c.get("stairs") == "none" else 1 if c.get("stairs") == "beside"
                                  else 2 if (c.get("stairs") == "scissor" or c["w"] + 1e-6 >= bay) else 1 for c in cs)
        needs = 2 if tw["w"] * tw["d"] > one_exit + 1e-6 else 1
        lay = option.get("layout") if isinstance(option.get("layout"), dict) else {}
        # The stairs and the elevator run through. Every plan whose top stands on the cores below is a candidate, and the
        # one with the best exits, then the most homes, is kept wherever its exits are no worse than the top's with a
        # core of its own, even where that one would place more homes (9 Dec 2026, Kai, of a top whose three cores stood
        # on no stair below: "there is still something weird happening with the plans"): a stair that starts on the top
        # floor reaches no street, and a core of its own stands on the homes below.
        def relaid(lower_cores: list[dict], top_cores: list[dict]):
            """The lower floors laid out again round `lower_cores` and the top round `top_cores`; None where the top would
            hold no home of the option's."""
            a = _solve_plate(site, {**option, "layout": {**lay, "cores": lower_cores}}, ledger, sub(pod, P), copy.deepcopy(prog))
            prog_a = upper_prog({s["block"]: int(s["units"]) for s in a["shortfall"] if s.get("units")})
            if not prog_a["blocks"]:
                return None
            return a, _solve_plate(site, {**option, "layout": {**lay, "cores": top_cores}}, ledger, sub(tw, S - P), prog_a), False

        cands: list[tuple] = []          # (lower floors, top, homes round a landing)
        if inside and exits_in(cores) >= needs:
            cands.append((A, _solve_plate(site, {**option, "layout": {**lay, "cores": cores}}, ledger, sub(tw, S - P), copy.deepcopy(prog_b)), False))
        # one stair coming up into a top that one exit may serve (bcbc.exits: at most 150 m²): its homes open onto that
        # stair's landing, with no corridor of their own to run past it (`_landing_geometries`)
        if inside and len(cores) == 1 and needs == 1:
            for geo in _landing_geometries(tw, cores[0]):
                cands.append((A, _solve(site, option, ledger, sub(tw, S - P), copy.deepcopy(prog_b), geo), True))
        # one stair runs up into a top that wants two: the elevators' core that reaches it takes a stair beside the
        # elevators on every floor (the end stairs and one between them, three a floor below the top, as Kai allowed on
        # 9 Dec 2026), so the top has two exits on stairs that run to the ground
        stair_too = lambda c: {k: v for k, v in c.items() if k != "stairs"} | {"lift": max(1, lift_room(c))}
        if not cands and inside and needs == 2 and not lay.get("cores") and any(c.get("stairs") == "none" for c in cores):
            lower5 = [stair_too(c) if c.get("stairs") == "none" and meets(c) else c for c in lower_all]
            got5 = relaid(lower5, [c for c in lower5 if meets(c)])
            if got5:
                cands.append(got5)
        # a top that takes no core from below whole: the lower floors laid out again with their largest core (its stairs
        # and the elevator) moved inside the top (9 Dec 2026, Kai, 906 m² over four storeys of a 381 m² plate: the top's
        # own core stood over no stair below, its two stairs 5.2 m apart against the 9 m asked; and a point tower's core
        # 0.11 m past the step line)
        if not cands and not lay.get("cores") and lower_all:
            big = max(range(len(lower_all)), key=lambda i: lower_all[i]["w"] * lower_all[i]["d"])
            c = lower_all[big]
            if c["w"] <= tw["w"] + 1e-6 and c["y"] >= tw["y"] - 0.05 and c["y"] + c["d"] <= tw["y"] + tw["d"] + 0.05:
                nx = round(min(max(c["x"], tw["x"]), tw["x"] + tw["w"] - c["w"]), 2)
                # (the elevators' core moved up into the top takes a stair beside the elevators, as above)
                moved = [dict(stair_too(k) if k.get("stairs") == "none" else k, x=nx) if i == big else dict(k) for i, k in enumerate(lower_all)]
                clash = any(i != big and k["x"] < nx + c["w"] - 0.05 and nx < k["x"] + k["w"] - 0.05
                            and k["y"] < c["y"] + c["d"] - 0.05 and c["y"] < k["y"] + k["d"] - 0.05 for i, k in enumerate(moved))
                through = [k for k in moved if meets(k)]
                whole = all(k["x"] >= tw["x"] - 0.05 and k["x"] + k["w"] <= tw["x"] + tw["w"] + 0.05 for k in through)
                if abs(nx - c["x"]) > 0.05 and not clash and whole and exits_in(through) >= needs:
                    got4 = relaid(moved, through)
                    if got4:
                        cands.append(got4)
        if cands:
            worst = lambda t: max(rank(t[0]), rank(t[1]))
            best = min(cands, key=lambda t: (worst(t), -(t[0]["units_placed"] + t[1]["units_placed"])))      # the first among equals
            if worst(best) <= max(rank(A), rank(B)):
                A, B, aligned, landed = best[0], best[1], True, best[2]
    f2f = float(pm["floor_to_floor_m"])
    top = A["floors"][-1]["z"] + f2f
    floors = [dict(fl) for fl in A["floors"]]
    r2 = lambda v: round(v, 2)
    # the podium roof round the tower plate, on each tower floor: cut-outs, not floor area; over a stepped mid-rise, the
    # roof of the floor below, marked `step` so the elevations draw the top floor stepped in
    ring_voids = []
    for x, y, w, d in ((pod["x"], pod["y"], pod["w"], tw["y"] - pod["y"]), (pod["x"], tw["y"] + tw["d"], pod["w"], pod["y"] + pod["d"] - tw["y"] - tw["d"]),
                       (pod["x"], tw["y"], tw["x"] - pod["x"], tw["d"]), (tw["x"] + tw["w"], tw["y"], pod["x"] + pod["w"] - tw["x"] - tw["w"], tw["d"])):
        if w > 0.05 and d > 0.05:
            ring_voids.append({"block": "void", "label": "Roof" if upper else "Podium roof", "x": r2(x), "y": r2(y), "w": r2(w), "d": r2(d), "area_m2": round(w * d, 1), "side": "front",
                               **({"name": "Roof", "step": True} if upper else {})})
    for i in range(S - P):
        lv = P + i
        zones = [dict(z) for z in (B["floors"][i]["zones"] if B else [])] + [dict(v) for v in ring_voids]
        if not B:
            zones.append({"block": "spare", "label": "Spare", "x": r2(tw["x"]), "y": r2(tw["y"]), "w": r2(tw["w"]), "d": r2(tw["d"]), "area_m2": round(tw["w"] * tw["d"], 1), "side": "front"})
        floors.append({"level": lv, "name": f"Level {lv + 1}", "z": _floor_z(option, lv, f2f) if own_storey_heights(option, S) else round(top + i * f2f, 2), "zones": zones,
                       "spare_m2": (B["floors"][i]["spare_m2"] if B else round(tw["w"] * tw["d"], 1))})
    rect = {**{k: r2(tw[k]) for k in ("x", "y", "w", "d")}, "from_level": P, "arrangement": (B["plate"]["arrangement"] if B else None)}
    # a stepped mid-rise keeps the lower floors' arrangement (the plans, the homes board and the memo read a tower by
    # `arrangement` "tower") and says its top in `upper`
    plate = (dict(A["plate"], storeys=S, upper={**rect, "cores": "through" if aligned else "own"}) if upper else
             dict(A["plate"], storeys=S, arrangement="tower", tower=rect))
    shortfall = [s for s in A["shortfall"] if not s.get("units")] + (list(B["shortfall"]) if B else [{**s} for s in A["shortfall"] if s.get("units")])
    # the top round a stair from below is a walk-up's plan, not a walk-up building: its own walk-up note is not said
    warnings = [w for w in A["warnings"] + ([w for w in B["warnings"] if not (landed and w.startswith("A walk-up:"))] if B else [])
                if w not in (massing.get("warnings") or [])]
    warnings = list(dict.fromkeys(warnings))
    # the extra homes said once for the whole building (each part's own note counts only its floors)
    if sum(1 for w in warnings if w.startswith(EXTRA_SAID)) > 1:
        ext: dict[str, int] = {}
        for fl in A["floors"] + ((B or {}).get("floors") or []):
            for z in fl["zones"]:
                if z.get("unit") and z.get("extra"):
                    ext[z["unit"]] = ext.get(z["unit"], 0) + 1
        at = next(i for i, w in enumerate(warnings) if w.startswith(EXTRA_SAID))
        warnings = [w for w in warnings if not w.startswith(EXTRA_SAID)]
        warnings.insert(at, _extra_words(ext))
    k = S - P
    if upper:
        warnings.insert(0, f"The top {'storey' if k == 1 else f'{k} storeys'} step{'s' if k == 1 else ''} back: {P} floor{'s' if P != 1 else ''} of {pod['w']:g} × {pod['d']:g} m, "
                           f"and {'the top one' if k == 1 else f'the top {k}'} of {tw['w']:g} × {tw['d']:g} m ({tw['w'] * tw['d']:,.0f} m²) over them, the roof of the floor below round it. "
                           + (f"The stair under the top runs up into it, and its homes open onto that stair's landing: one exit serves a floor of at most {one_exit:,.0f} m² "
                              "(bcbc.exits, 3.4.2.1)" + ("; the other stairs stop at the roof below." if sum(1 for z in A["floors"][-1]["zones"] if z["block"] == "core") > 1 else ".")
                              if landed else
                              "The stairs and the elevator run through: the top floor keeps the cores of the floors below." if aligned else
                              "The top is laid out with its own core here; one core running through both is the architect's to draw."))
    else:
        warnings.insert(0, f"A tower: {P} podium floor{'s' if P != 1 else ''} of {pod['w']:g} × {pod['d']:g} m, and {S - P} tower floors of {tw['w']:g} × {tw['d']:g} m ({tw['w'] * tw['d']:,.0f} m²) over them. "
                           "Each is laid out with its own core here; where the tower's core lands in the podium is the architect's to draw (one core runs through both).")
    L = _assemble(site, option, ledger, massing, prog, plate, floors, shortfall, warnings, edited=False, geometry=[])
    ea, eb = A.get("egress"), (B or {}).get("egress")
    if ea:
        per = list(ea["floors"]) + [dict(f, level=f["level"] + P, name=f"Level {f['level'] + P + 1}") for f in ((eb or {}).get("floors") or [])]
        overall = max((f["status"] for f in per), key=lambda s: _STATUS_RANK.get(s, 0)) if per else "pass"
        lo, hi = ("The lower floors", "The top floor" if k == 1 else "The top floors") if upper else ("The podium", "The tower")
        L["egress"] = {**ea, "floors": per, "status": overall,
                       "summary": f"{lo}: {ea.get('summary') or ''}" + (f" {hi}: {eb.get('summary') or ''}" if eb else "")}
    return L


# ---------------------------------------------------------------- the area schedule and what the operator runs

AREA_GROUPS = (("homes", "Homes (net, inside their walls)"), ("circulation", "Corridors, lobby, landings"), ("core", "Cores: stairs, elevators, shafts"),
               ("program", "Program spaces (desk, staff, dining, laundry, sleeping rooms)"), ("amenity", "Amenity"), ("services", "Services and bicycles"),
               ("non_residential", "Non-residential and commercial"), ("spare", "Spare (not yet used)"))
EFFICIENCY_FLOOR = 0.70    # a declared placeholder: below this share of homes in the floor area a plate is flagged


def _area_group(z: dict) -> str | None:
    b = z["block"]
    if b in UNIT_KEYS:
        return "homes"
    if b == "corridor" or (b == "design_space" and z.get("entry")):
        return "circulation"
    if b == "core":
        return "core"
    if b in ("other", "design_space"):
        return "program"
    if b in ("amenity", "services", "spare"):
        return b
    if b in ("non_residential", "commercial"):
        return "non_residential"
    return None      # a cut-out (void) is not floor area


def area_schedule(L: dict) -> dict[str, Any]:
    """The area schedule: for each floor, the homes by type and the floor area by use (homes net of their partitions,
    circulation, cores, program, amenity, services, non-residential, spare), the floor's gross area and its efficiency
    (the homes' net over the gross). A home over more than one floor counts once, on its entry floor, and its area on
    each floor it spans. Totals for the building and a flag where the efficiency is under EFFICIENCY_FLOOR. The white a
    floor's blocks leave (a strip too short to draw as spare, the ground round a tower) is spare too, so a floor's gross
    is its plate less its cut-outs and the schedule sums to the mass's floor area (8 Dec 2026, an architects' panel: a
    stepped scheme read 8,145 m² here against 8,252.4 m² in the header, the 107 m² between in neither). Pure."""
    partition, _ = LAYOUT_ASSUMPTIONS["partition_allowance"]
    pl = L.get("plate") or {}
    try:
        plate_m2 = float(pl.get("width_m") or 0) * float(pl.get("depth_m") or 0)
    except (TypeError, ValueError):
        plate_m2 = 0.0
    rows = []
    # the brief's spaces marked "not homes" (a hall, offices) count as non-residential (25 Nov 2026)
    community = {b["label"] for b in (L.get("program") or []) if b.get("use") == "community"}
    for fl in L["floors"]:
        by = {g: 0.0 for g, _ in AREA_GROUPS}
        homes = {k: 0 for k in UNIT_KEYS}
        for z in fl["zones"]:
            g = "non_residential" if z["block"] == "other" and z.get("label") in community else _area_group(z)
            if not g:
                continue
            a = float(z["area_m2"])
            by[g] += a / partition if g == "homes" else a
            if z.get("unit"):
                homes[z["block"]] += 1
        walls = sum(float(z["area_m2"]) for z in fl["zones"] if z["block"] in UNIT_KEYS) - by["homes"]
        gross = sum(by.values()) + walls
        left = plate_m2 - sum(float(z["area_m2"]) for z in fl["zones"] if z["block"] == "void") - gross
        if plate_m2 and left > 0.05:
            by["spare"] += left
            gross += left
        rows.append({"level": fl["level"], "name": fl["name"], "homes": {k: v for k, v in homes.items() if v}, "homes_total": sum(homes.values()),
                     "m2": {g: round(v, 1) for g, v in by.items()}, "partitions_m2": round(walls, 1), "gross_m2": round(gross, 1),
                     "efficiency": round(by["homes"] / gross, 3) if gross else None})
    tot = {g: round(sum(r["m2"][g] for r in rows), 1) for g, _ in AREA_GROUPS}
    walls = round(sum(r["partitions_m2"] for r in rows), 1)
    gross = round(sum(r["gross_m2"] for r in rows), 1)
    homes = {k: sum(r["homes"].get(k, 0) for r in rows) for k in UNIT_KEYS}
    eff = round(tot["homes"] / gross, 3) if gross else None
    built = [r for r in rows if r["gross_m2"]]
    return {"floors": rows, "totals": {"m2": tot, "partitions_m2": walls, "gross_m2": gross, "homes": {k: v for k, v in homes.items() if v}, "homes_total": sum(homes.values()),
                                       "efficiency": eff, "net_to_gross": eff},
            "efficiency_floor": EFFICIENCY_FLOOR, "flag": bool(eff is not None and eff < EFFICIENCY_FLOOR and sum(homes.values()) and built),
            "groups": [{"key": g, "label": lab} for g, lab in AREA_GROUPS],
            "note": (f"Homes are counted net of their partitions ({int(round((partition - 1) * 100))}% of a home's gross is its walls, shown apart); a home over more than one floor is "
                     "counted once, on its entry floor. Cut-outs (a courtyard, a podium roof) are not floor area; the white the blocks leave is spare. Efficiency is the homes' net over the gross; "
                     f"under {int(EFFICIENCY_FLOOR * 100)}% is flagged (a placeholder for what a cost consultant would query).")}


def area_schedule_csv(sched: dict) -> str:
    """The area schedule as CSV, a row a floor and a total row: the homes by type, then the areas by use in m²."""
    keys = [g for g, _ in AREA_GROUPS]
    head = ["Floor", "Homes"] + [UNIT_LABEL[k] for k in UNIT_KEYS] + [lab for _, lab in AREA_GROUPS] + ["Partitions", "Gross", "Efficiency"]
    lines = [",".join(f'"{h}"' for h in head)]
    for r in sched["floors"] + [{"name": "Total", "homes_total": sched["totals"]["homes_total"], "homes": sched["totals"]["homes"], "m2": sched["totals"]["m2"],
                                 "partitions_m2": sched["totals"]["partitions_m2"], "gross_m2": sched["totals"]["gross_m2"], "efficiency": sched["totals"]["efficiency"]}]:
        cells = [f'"{r["name"]}"', str(r["homes_total"])] + [str(r["homes"].get(k, 0)) for k in UNIT_KEYS] + [f"{r['m2'][k]:.1f}" for k in keys]
        cells += [f"{r['partitions_m2']:.1f}", f"{r['gross_m2']:.1f}", f"{r['efficiency']:.3f}" if r["efficiency"] is not None else ""]
        lines.append(",".join(cells))
    # the levels below grade, a table of their own under the floors (9 Dec 2026), not in the total above
    b = sched.get("below_grade")
    if b and b.get("floors"):
        lines += ["", '"Below grade, not in the total above"', ",".join(f'"{h}"' for h in ["Level", "Parking stalls"] + [g["label"] for g in b["groups"]] + ["Gross"])]
        for r in b["floors"] + [{"name": "Below grade", "stalls": b["totals"]["stalls"], "m2": b["totals"]["m2"], "gross_m2": b["totals"]["gross_m2"]}]:
            lines.append(",".join([f'"{r["name"]}"', str(r["stalls"])] + [f"{r['m2'][g['key']]:.1f}" for g in b["groups"]] + [f"{r['gross_m2']:.1f}"]))
    return "\n".join(lines) + "\n"


def operability(L: dict, option: dict) -> dict[str, Any]:
    """What an operator checks on the plans before saying it can run the building (24 Nov 2026, the operator's review):
    the elevators against the homes, the staffed spaces the housing type runs on, laundry, the services room against the
    homes, the accessible homes against BC Housing's 5%, and the amenity. Each item pass / missing / info with a note;
    the figures are this screen's placeholders, never an operator's standard."""
    from .checks import housing_kind, housing_parts
    kind = housing_kind(option)
    parts = housing_parts(option)
    zones = [z for fl in L["floors"] for z in fl["zones"]]
    labels = [str(z.get("label") or "").lower() for z in zones]
    homes = int(L.get("units_placed") or 0)
    p = L["plate"]
    go = p.get("arrangement") == "ground_oriented"
    beds_n = option.get("beds") if isinstance(option.get("beds"), (int, float)) and not isinstance(option.get("beds"), bool) else 0
    lift = lifts_needed(int(L.get("units_total") or 0), int(p["storeys"]), ground_oriented=go, beds=int(beds_n or 0))
    ground = [z for fl in L["floors"][:1] for z in fl["zones"]]
    cores = [z for z in ground if z["block"] == "core" and lift_room(z, ground)]
    # the plans draw cores, not elevator shafts (25 Nov 2026: "4 elevators" passed in a 7 × 7 m core that draws a scissor
    # stair and no lift): each core's room is read by its size (`lift_room`), and the count wanted is held against that
    # room, never passed on the count alone
    room = sum(lift_room(z, ground) for z in cores)
    status = "info" if not lift["lifts"] else ("pass" if room >= lift["lifts"] else "missing")
    items = [{"key": "lifts", "label": "Elevators", "status": status,
              "note": lift["words"] + ("" if not lift["lifts"] else
                                       (f"; the plans draw no elevator shafts: {len(cores)} core{'s' if len(cores) != 1 else ''} on the ground floor with room for {room} beside the stairs"
                                        + ("" if room >= lift["lifts"] else f", {lift['lifts']} wanted: a longer core or another one")
                                        if room else "; no core on the ground floor is large enough to hold an elevator")) + "."}]
    staffed = kind != "independent" or any(k != "independent" for k in parts)
    for want, words in (("desk", "a staffed front desk by the entry"), ("staff office", "a staff office")):
        if staffed:
            hit = any(want in l for l in labels)
            items.append({"key": want.replace(" ", "_"), "label": want.capitalize(), "status": "pass" if hit else "missing",
                          "note": f"{words} drawn" if hit else f"{words}: none on the plans (a supportive, transitional or shelter part runs on one)"})
    if staffed:
        desk = next((z for z in zones if "desk" in str(z.get("label") or "").lower()), None)
        entry = next((z for z in zones if z.get("entry")), None)
        if desk and entry:
            near = _touches(desk, entry, 0.6) or _gap(desk, entry) < 3.0
            items.append({"key": "desk_entry", "label": "Desk sees the entry", "status": "pass" if near else "missing",
                          "note": "the desk is beside the entry" if near else "the desk is not beside the entry: move it where it sees the door"})
    laundry = any("laundry" in l for l in labels)
    items.append({"key": "laundry", "label": "Laundry", "status": "pass" if laundry or go else "missing",
                  "note": "a shared laundry room drawn" if laundry else ("each home has its own" if go else "no shared laundry on the plans; in-suite laundry is the architect's and operator's choice to state")})
    serv = sum(float(z["area_m2"]) for z in zones if z["block"] == "services")
    need = 0.3 * homes
    items.append({"key": "services", "label": "Garbage, recycling and services", "status": "pass" if serv >= need or go else "missing",
                  "note": f"{serv:,.0f} m² of services for {homes} homes" + ("" if serv >= need or go else f"; about {need:,.0f} m² (0.3 m² a home, a placeholder) is what a garbage and recycling room for this many homes takes")})
    acc = sum(1 for z in zones if z.get("accessible"))
    want_acc = math.ceil(0.05 * homes) if homes else 0
    items.append({"key": "accessible", "label": "Accessible homes", "status": "pass" if acc >= want_acc else "missing",
                  "note": f"{acc} accessible homes drawn, {want_acc} wanted (BC Housing's 5% of {homes})"})
    amen = sum(float(z["area_m2"]) for z in zones if z["block"] == "amenity" or "dining" in str(z.get("label") or "").lower())
    items.append({"key": "amenity", "label": "Shared indoor space", "status": "info",
                  "note": f"{amen:,.0f} m² of amenity or dining, {amen / homes:.1f} m² a home" if homes and amen else "no shared indoor room drawn"})
    missing = [i for i in items if i["status"] == "missing"]
    return {"items": items, "lifts": lift["lifts"], "status": "missing" if missing else "pass",
            "summary": ("Operability: " + (", ".join(i["label"].lower() for i in missing) + " missing" if missing else "the items an operator checks first are on the plans")
                        + f"; {lift['words']}.")}


def solve(site: dict, option: dict, ledger: dict, massing: dict) -> dict[str, Any]:
    """Place the blocks on the proposed mass's plates, floor by floor, and say what held and what did not. Where
    the option carries a placement of its own (`layout.zones`, written by the block editor), that placement is
    re-checked instead, so a run reproduces what a person drew. A compact tower plate is laid out both ways, along a
    corridor and as a point tower (`_point_geometry`), and the one that places more homes with exits no worse is
    kept, the point tower on a tie. The plate records the construction type and its core bay, and each storey's
    height where any storey has its own (5 Dec 2026, the wish list's building model). More than one building on the lot
    (`masses.proposed.buildings`, an R1-1 courtyard or side-by-side form) is laid out building by building
    (`_solve_buildings`, 8 Dec 2026)."""
    pm0 = next((x for x in massing["masses"] if x["name"] == "proposed"), None) or {}
    spec0 = (option.get("massing") or {}).get("buildings") or []
    if len(pm0.get("buildings") or []) > 1 or (pm0.get("buildings") and any(isinstance(x, dict) and x.get("cells") for x in spec0)):
        return _solve_buildings(site, option, ledger, massing, pm0["buildings"])
    return _solve_one(site, option, ledger, massing)


BUILDING_LAYOUT_KEYS = ("zones", "cores")


def building_option(option: dict, massing: dict, blds: list[dict], i: int) -> tuple[dict, dict]:
    """One building of a form of several, as an option and a massing of its own: its plate, storeys, height and floor
    area, the homes the form gives it (`option.massing.buildings[i].units`; without them the first building takes them
    all), and the placement drawn for it (the first building's is `layout.zones`, as for any option; another's is
    `layout.by_building[<key>]` {zones, cores}). Floor that is not homes stays with the first building. Pure."""
    b = blds[i]
    spec = next((x for x in ((option.get("massing") or {}).get("buildings") or []) if isinstance(x, dict) and str(x.get("key")) == str(b["key"])), {})
    lay = dict(option.get("layout") or {})
    mine = (lay.get("by_building") or {}).get(str(b["key"])) if i else None
    for k in ("building", "by_building", "form"):
        lay.pop(k, None)
    if i:
        for k in BUILDING_LAYOUT_KEYS:
            lay.pop(k, None)
        lay.update({k: v for k, v in (mine or {}).items() if k in BUILDING_LAYOUT_KEYS and v})
    units = spec.get("units") if isinstance(spec.get("units"), dict) else (option.get("units") if i == 0 else {})
    # the plan the form itself gives the building (`cells`, limits.r11_cells: its flats or townhouses, floor by floor),
    # where no plan was drawn for it: homes with their own doors, so no corridor, lobby or shared core is asked for
    cells = spec.get("cells") if isinstance(spec.get("cells"), list) else None
    from_form = False
    if i:
        # the spaces the brief adds (a cohousing group's shared spaces) are the first building's to hold, once: every
        # building took a copy, and the plans listed each one as short once a building (8 Dec 2026, the cohousing walk-through)
        lay.pop("extra_programs", None)
    if cells and not lay.get("zones") and not lay.get("cores"):
        zs = form_zones(b, cells)
        if zs:
            lay["zones"], from_form = zs, True
            if i == 0:
                lay["zones"] = shared_rooms(zs, spec, lay.get("extra_programs"))
                from .cohousing import rooms_of
                whole = max([r["area_m2"] for r in rooms_of(spec)] or [0.0])
    sub = {**option, "units": dict(units or {}), "storeys": b["storeys"], "height_m": b["height_m"], "gfa_m2": b["gfa_m2"], "layout": lay,
           "massing": {k: v for k, v in (option.get("massing") or {}).items() if k not in ("buildings", "form")}}
    sub.pop("residential_gfa_m2", None)
    if cells:
        sub["building_type"] = "ground_oriented"
        # a building of a by-law form: its homes are sized by the form's own floor-area bands, and no amenity room is asked
        lay["form"] = {"no_amenity": True, **({"unit_gross_m2": spec["unit_min_m2"]} if isinstance(spec.get("unit_min_m2"), dict) else {})}
    if from_form:
        sub["_from_form"] = True
        if i == 0 and cells and any(c.get("kind") == "common" for row in cells for c in row or [] if isinstance(c, dict)):
            sub["_shared_room_m2"] = whole      # the largest shared room, for what the plans could not put in one
    if i:
        for k in ("non_residential_gfa_m2", "accessible_units", "beds"):
            sub.pop(k, None)
    return sub, building_massing(massing, b)


def building_massing(massing: dict, b: dict) -> dict:
    """The massing with its proposed mass as one building of the form: that building's outline, plate, storeys and
    height. Pure."""
    f2f = round(b["height_m"] / b["storeys"], 2)
    masses = []
    for m in massing["masses"]:
        if m.get("name") != "proposed":
            masses.append(m)
            continue
        one = {k: v for k, v in m.items() if k not in ("buildings", "tiers", "parts", "tower", "plate_origin", "angle_deg")}
        one.update({"footprint": b["footprint"], "plate_width_m": b["width_m"], "plate_depth_m": b["depth_m"], "plate_area_m2": b["plate_area_m2"],
                    "storeys": b["storeys"], "height_m": b["height_m"], "floor_to_floor_m": f2f, "gfa_m2": b["gfa_m2"],
                    "level_z_m": [round(k * f2f, 2) for k in range(b["storeys"])]})
        masses.append(one)
    return {**massing, "masses": masses}


def merged_schedule(named: list[tuple[str, dict]]) -> dict:
    """The area schedules of several buildings as one: every building's floors under its name, and the totals of all
    of them (the efficiency over all the floor). Pure."""
    first = named[0][1]
    keys = [g["key"] for g in first["groups"]]
    rows = [{**r, "name": f"{name} · {r['name']}", "building": name} for name, s in named for r in s["floors"]]
    tot = {k: round(sum(r["m2"][k] for r in rows), 1) for k in keys}
    gross = round(sum(r["gross_m2"] for r in rows), 1)
    homes = {k: sum(r["homes"].get(k, 0) for r in rows) for k in UNIT_KEYS}
    eff = round(tot["homes"] / gross, 3) if gross else None
    return {**first, "floors": rows, "buildings": [name for name, _ in named],
            "totals": {"m2": tot, "partitions_m2": round(sum(r["partitions_m2"] for r in rows), 1), "gross_m2": gross,
                       "homes": {k: v for k, v in homes.items() if v}, "homes_total": sum(homes.values()), "efficiency": eff, "net_to_gross": eff},
            "flag": bool(eff is not None and eff < first["efficiency_floor"] and sum(homes.values()) and any(r["gross_m2"] for r in rows))}


def form_zones(b: dict, cells: list) -> dict[str, list[dict]]:
    """A building's cells (shares of its width and depth) as zones on its plate, in the lot's metres. Pure."""
    x0, y0 = float(b["footprint"][0][0]), float(b["footprint"][0][1])
    W, D = float(b["width_m"]), float(b["depth_m"])
    out: dict[str, list[dict]] = {}
    for lv, row in enumerate(cells[:int(b["storeys"])]):
        zs = []
        for c in row or []:
            try:
                xa, xb = x0 + W * float(c["a0"]), x0 + W * float(c["a1"])
                ya, yb = y0 + D * float(c["b0"]), y0 + D * float(c["b1"])
            except (TypeError, ValueError, KeyError):
                continue
            z = {"block": str(c.get("block")), "x": round(xa, 2), "y": round(ya, 2), "w": round(round(xb, 2) - round(xa, 2), 2), "d": round(round(yb, 2) - round(ya, 2), 2)}
            for k in ("home", "levels", "name", "stairs", "key", "kind"):
                if c.get(k) is not None:
                    z[k] = c[k]
            zs.append(z)
        out[str(lv)] = zs
    return out if any(out.values()) else {}


SPARE_SHARED = "Shared, not yet given a use"


def shared_rooms(zones: dict[str, list[dict]], spec: dict, extra: Any) -> dict[str, list[dict]]:
    """An R1-1 form's shared rooms (the cells of kind "common", limits.r11_cells) given to the group's shared spaces
    (option.layout.extra_programs) as cohousing.place puts them, first fit in the list's order: each room is cut along
    its longer side into one block a space (kind "other", by its label, so the plans count it against the program),
    and what is left of it stays an amenity named as not yet given a use. A space no room holds is left to the program,
    where the plans list it once as short. Unchanged without shared rooms or spaces (8 Dec 2026). Pure."""
    from .cohousing import _spaces, place, rooms_of
    spaces = _spaces(extra)
    rms = rooms_of(spec)
    if not spaces or not rms:
        return zones
    plan = place(spaces, rms)
    by_room = {(r["level"], r["key"]): j for j, r in enumerate(plan["rooms"])}
    sizes: dict[int, list] = {}
    for p in plan["placed"]:
        sizes.setdefault(p["room"], []).append((p["label"], p["area_m2"]))
    out: dict[str, list[dict]] = {}
    for lv, zs in zones.items():
        row: list[dict] = []
        for z in zs:
            j = by_room.get((int(lv), str(z.get("key") or ""))) if z.get("kind") == "common" else None
            holds = sizes.get(j, []) if j is not None else []
            if not holds:
                row.append(z)
                continue
            along_x = z["w"] >= z["d"]
            span, other = (z["w"], z["d"]) if along_x else (z["d"], z["w"])
            at = z["x"] if along_x else z["y"]
            end = at + span
            for label, area in holds:
                cut = min(end - at, area / other) if other > 0 else 0.0
                nxt = round(at + cut, 2)
                piece = {"block": "other", "label": label, "x": round(at, 2) if along_x else z["x"], "y": z["y"] if along_x else round(at, 2),
                         "w": round(nxt - round(at, 2), 2) if along_x else z["w"], "d": z["d"] if along_x else round(nxt - round(at, 2), 2)}
                row.append(piece)
                at = nxt
            if end - at > 0.3:
                row.append({"block": "amenity", "name": SPARE_SHARED, "x": round(at, 2) if along_x else z["x"], "y": z["y"] if along_x else round(at, 2),
                            "w": round(end - at, 2) if along_x else z["w"], "d": z["d"] if along_x else round(end - at, 2)})
            elif row and end - at > 0:
                # a sliver left by the rounding goes to the last space
                last = row[-1]
                last["w" if along_x else "d"] = round(last["w" if along_x else "d"] + end - at, 2)
        out[lv] = row
    return out


def _solve_buildings(site: dict, option: dict, ledger: dict, massing: dict, blds: list[dict]) -> dict[str, Any]:
    """Plans for a form of several buildings: each is laid out as a building of its own (`building_option`). The record
    is one building's layout: the one `option.layout.building` names (the block editor asks for the building it is
    drawing), else the first, which then counts the homes of every building (`units_total`, `units_placed`,
    `shortfall`) so what reads the layout for the whole option reads all of it. `building` says which it is and
    `buildings` lists them all with their own counts."""
    want = str((option.get("layout") or {}).get("building") or "")
    each = []
    for i in range(len(blds)):
        sub, sm = building_option(option, massing, blds, i)
        Li = _solve_one(site, sub, ledger, sm)
        if sub.get("_from_form"):
            # the form's own plan, not one a person drew
            Li["edited"], Li["from_form"] = False, True
            Li["derived_from"] = ["option.massing.buildings[].cells (the R1-1 form's own flats)"]
            if isinstance((Li.get("plate") or {}).get("ground_oriented"), dict):
                Li["plate"]["ground_oriented"]["homes"] = "homes as the by-law form lays them out"
        if (sub.get("layout") or {}).get("form"):
            # the adjacency rules are an apartment building's (a corridor, a core, an amenity room): not read on a multiplex
            Li["adjacencies"] = []
        whole = sub.get("_shared_room_m2")
        if whole:
            # a shared space larger than a whole shared room (one floor of a common house): another room does not hold it
            for s in Li.get("shortfall") or []:
                if isinstance(s, dict) and s.get("block") == "other" and float(s.get("area_m2") or 0) > whole + 1.0:
                    s["larger_than_room_m2"] = round(whole, 1)
        each.append(Li)
    # one exit stair in the courtyard between an R1-1 courtyard form's two buildings (r11 access "between", 8 Dec 2026):
    # drawn from the two plates as they stand, and the upper homes' exits read again
    between = (option.get("massing") or {}).get("between")
    if isinstance(between, dict) and len(each) == 2:
        from .stair_between import courtyard
        courtyard(each, between)
    # each building's own exterior stair and open walkway (r11 access "exterior", 9 Dec 2026, Kai: "it should show the
    # stair location if selecting exterior stair and open walkway"), where the group put them on the homes board
    r11_ = option.get("r11") if isinstance(option.get("r11"), dict) else {}
    if r11_.get("access") == "exterior" and not isinstance(between, dict):
        from .stair_between import exterior
        lot = massing.get("lot") or {}
        box = lot.get("bbox") or [0.0, 0.0, float(lot.get("frontage_m") or site.get("frontage_m") or 0), float(lot.get("depth_m") or site.get("depth_m") or 0)]
        exterior(each, (option.get("massing") or {}).get("exterior"), [(str(b["key"]), str(b.get("name") or "")) for b in blds], box if box[3] else None)
    listed = [{"key": str(b["key"]), "name": b["name"], "storeys": b["storeys"], "width_m": b["width_m"], "depth_m": b["depth_m"],
               "units_total": L.get("units_total"), "units_placed": L.get("units_placed"), "problems": len(L.get("geometry") or []),
               "edited": bool(L.get("edited"))} for b, L in zip(blds, each)]
    at = next((i for i, b in enumerate(blds) if str(b["key"]) == want), None)
    mine = at if at is not None else 0
    L = each[mine]
    L["building"] = {"key": listed[mine]["key"], "name": listed[mine]["name"], "of": len(blds), "index": mine}
    L["buildings"] = listed
    # the other buildings' own layouts, for the sheets that draw every building (`sheets`), each with its name and place
    if len(blds) > 1:
        L["others"] = [{**o, "building": {"key": x["key"], "name": x["name"], "of": len(blds), "index": i}} for i, (o, x) in enumerate(zip(each, listed)) if i != mine]
    if at is None:
        L["units_total"] = sum(int(x.get("units_total") or 0) for x in each)
        L["units_placed"] = sum(int(x.get("units_placed") or 0) for x in each)
        if len(blds) > 1:
            # the program of the whole option: the homes of every building by type (the other rows stay the first's)
            prog = [dict(r) for r in L.get("program") or []]
            for o in each[1:]:
                for r in o.get("program") or []:
                    if r.get("key") not in UNIT_KEYS:
                        continue
                    hit = next((p for p in prog if p.get("key") == r["key"]), None)
                    if hit is None:
                        at_ = next((i for i, p in enumerate(prog) if p.get("key") not in UNIT_KEYS), len(prog))
                        prog.insert(at_, dict(r))
                    else:
                        hit["count"] = int(hit.get("count") or 0) + int(r.get("count") or 0)
                        hit["area_m2"] = round(float(hit.get("area_m2") or 0) + float(r.get("area_m2") or 0), 1)
                        hit["note"] = f"{hit['count']} × at least {hit.get('gross_m2_each'):g} m² of floor, the by-law form's own band for the home" if hit.get("source") == "option.massing.buildings" else hit.get("note")
            L["program"] = prog
        if len(blds) > 1 and all(x.get("area_schedule") for x in each):
            # the area schedule of the whole option: every building's floors under its name, the totals of them all
            L["area_schedule"] = merged_schedule([(x["name"], o["area_schedule"]) for x, o in zip(listed, each)])
            tested = [(o.get("totals") or {}).get("gfa_tested_m2") for o in each]
            if all(isinstance(t, (int, float)) for t in tested):
                L["totals"] = {**(L.get("totals") or {}), "gfa_tested_m2": round(sum(tested), 1)}
        for other, b in zip(each[1:], blds[1:]):
            for s in other.get("shortfall") or []:
                L.setdefault("shortfall", []).append({**s, "building": b["name"]} if isinstance(s, dict) else s)
        if len(blds) > 1:
            L.setdefault("warnings", []).append(f"These plans are the {blds[0]['name'].lower()}'s; " + "; ".join(
            f"the {x['name'].lower()} places {x['units_placed']} of its {x['units_total']} homes" for x in listed[1:]) + ". The block editor draws each building.")
    return L


def _solve_one(site: dict, option: dict, ledger: dict, massing: dict) -> dict[str, Any]:
    L = _solve_any(site, option, ledger, massing)
    # once the plans are chosen (never while arrangements are weighed, whose counts stay the option's own homes): an
    # extra home where the option's homes of its type fell short is one of them (`_extra_to_owed`)
    if not L.get("edited") and isinstance(L.get("floors"), list) and isinstance(L.get("shortfall"), list) \
            and _extra_to_owed(L["floors"], L["shortfall"], L.setdefault("warnings", [])):
        L["units_placed"] = sum(1 for fl in L["floors"] for z in fl["zones"] if z.get("unit") and not z.get("extra"))
        n_extra = sum(1 for fl in L["floors"] for z in fl["zones"] if z.get("unit") and z.get("extra"))
        if n_extra:
            L["units_extra"] = n_extra
        else:
            L.pop("units_extra", None)
        prog_l = {"blocks": L.get("program") or [], "parking": L.get("parking"), "units_total": L.get("units_total"), "assumptions": L.get("assumptions")}
        L["adjacencies"] = [_check(rule, L["floors"], prog_l, L["shortfall"]) for rule in adjacencies_for(option)]
    pm = next((x for x in massing["masses"] if x["name"] == "proposed"), None) or {}
    plate = L.get("plate")
    if isinstance(plate, dict):
        if pm.get("construction_type"):
            plate.update({"construction_type": pm["construction_type"], "core_bay_m": core_bay(pm)})
        if pm.get("storey_heights_m"):
            plate["storey_heights_m"] = list(pm["storey_heights_m"])
    _below_grade(L, option, ledger, massing)
    return L


def _below_grade(L: dict, option: dict, ledger: dict, massing: dict) -> None:
    """Basement levels where the option asks for them (`option.basement`, 9 Dec 2026; `ffm/basement.py`): under the
    ground floor's plate, its cores running down, the parking, the lockers and the services the ground floor could not
    hold. Kept apart from `floors` (`L["basement"]`), so the floors above, their checks and the floor area the FSR
    reads are as they were; an option without a basement is unchanged."""
    from . import basement as bsm
    sp = bsm.spec(option)
    plate = L.get("plate")
    if not sp or not isinstance(plate, dict) or not L.get("floors") or not plate.get("width_m") or not plate.get("depth_m"):
        return
    ground = next((fl for fl in L["floors"] if fl.get("level") == 0), L["floors"][0])
    zones = ground.get("zones") or []
    cores = [z for z in zones if z.get("block") == "core"]
    stairs = sum(2 if b["kind"] == "scissor" else 1 for z in cores for b in _stair_boxes(z, zones) if b["kind"] in ("switchback", "scissor"))
    serv = next((b for b in L.get("program") or [] if b.get("key") == "services"), None)
    placed = sum(z["area_m2"] for fl in L["floors"] for z in fl["zones"] if z.get("block") == "services")
    over = max(0.0, float((serv or {}).get("area_m2") or 0) - placed)
    exits = (_find(ledger["results"], rule_id=EGRESS_RULE) or {}).get("values") or {}
    lane = lane_side(massing)
    # each core as it stands on the ground floor, its stairs and elevator where they are there (a basement has no corridor
    # to place them by, and a stair stands where it stands on every floor)
    through = [{k: c[k] for k in ("x", "y", "w", "d", "area_m2", "label") if k in c} | {"stairs": c.get("stairs"), "through": True, "stair_boxes": _stair_boxes(c, zones)}
               for c in cores]
    B = bsm.lay_out({"x": plate.get("x", 0.0), "y": plate.get("y", 0.0), "width_m": plate["width_m"], "depth_m": plate["depth_m"]},
                    through, sp, stairs, lane=lane, homes=int(L.get("units_placed") or 0), services_m2=over if over > 0.05 else 0.0,
                    stalls_asked=option.get("parking_spaces"), one_exit_m2=exits.get("two_exits_over_floor_area_m2"))
    L["basement"] = B
    if over > 0.05 and B["services_m2"] >= over - 0.5:
        # the services the ground floor could not hold now have a place below grade, which the warning said they would
        L["warnings"] = [w for w in L["warnings"] if "services and bicycle storage" not in w or "below grade" not in w]
    L["warnings"] = L["warnings"] + B["warnings"]
    if sp["parking"]:
        L["parking"] = {**L["parking"], "placed": B["parking"]["stalls"],
                        "where": f"below grade, {B['parking']['stalls']} placed on the basement levels drawn" + (f" ({B['parking']['why']})" if B["parking"]["why"] else "")}
    if isinstance(L.get("area_schedule"), dict):
        L["area_schedule"]["below_grade"] = bsm.schedule(B)
    L["derived_from"] = L.get("derived_from", []) + ["option.basement"]


def _solve_any(site: dict, option: dict, ledger: dict, massing: dict) -> dict[str, Any]:
    zones = (option.get("layout") or {}).get("zones")
    if zones:
        return place_zones(site, option, ledger, massing, zones)
    prog = blocks(option, ledger)
    # the building types (24 Nov 2026): ground-oriented homes by their own rows; a tower as a podium and a tower plate
    pm_ = next((x for x in massing["masses"] if x["name"] == "proposed"), None) or {}
    if building_type(option) == "ground_oriented":
        return _solve_ground_oriented(site, option, ledger, massing, prog)
    # a tower, and a mid-rise whose top storeys step back (massing's `upper`, 8 Dec 2026): two plates, one over the other
    if pm_.get("tower") or pm_.get("upper"):
        return _solve_tower(site, option, ledger, massing, prog)
    # a plate in two parts (massing: the plate box and a wing beside it) is laid out part by part and joined
    parts = pm_.get("parts")
    if parts and len(parts) == 2:
        return _solve_parts(site, option, ledger, massing, prog, parts)
    return _solve_plate(site, option, ledger, massing, prog)


def _solve_parts(site: dict, option: dict, ledger: dict, massing: dict, prog: dict, parts: list[dict]) -> dict[str, Any]:
    """A plate of two rectangles, the plate box and its wing (23 Nov 2026: a plate was one rectangle whatever the lot).
    Each part is laid out as a plate of its own, with its own core, corridor and exits: the main part takes the
    ground-floor uses and as many homes as it holds, the wing the homes that are left. The record is one plate, the
    rectangle round both, with the ground neither part covers as cut-outs (`void` zones, which are not floor area),
    so the sheets, the floor area and the block editor read it as any plate with a cut-out. The exits are read part by
    part, since each part has its own, and each floor carries the worse of the two."""
    import copy
    pm = next(x for x in massing["masses"] if x["name"] == "proposed")

    def meets(r: dict, o: dict) -> list[str]:
        """The sides of part r that the other part o stands against: no windows there (8 Dec 2026)."""
        tol = 0.05
        along_x = min(r["x"] + r["w"], o["x"] + o["w"]) - max(r["x"], o["x"]) > 0.5
        along_y = min(r["y"] + r["d"], o["y"] + o["d"]) - max(r["y"], o["y"]) > 0.5
        return [s for s, hit in (("front", along_x and abs(o["y"] + o["d"] - r["y"]) <= tol), ("rear", along_x and abs(r["y"] + r["d"] - o["y"]) <= tol),
                                 ("left", along_y and abs(o["x"] + o["w"] - r["x"]) <= tol), ("right", along_y and abs(r["x"] + r["w"] - o["x"]) <= tol)) if hit]

    def sub(r: dict, other: dict) -> dict:
        mass = {k: v for k, v in pm.items() if k not in ("parts", "plate_origin", "angle_deg")}
        mass.update(footprint=[[r["x"], r["y"]], [r["x"] + r["w"], r["y"]], [r["x"] + r["w"], r["y"] + r["d"]], [r["x"], r["y"] + r["d"]]],
                    plate_width_m=r["w"], plate_depth_m=r["d"], closed_sides=meets(r, other))
        return {**massing, "masses": [mass] + [m for m in massing["masses"] if m["name"] != "proposed"]}

    A = _solve_plate(site, option, ledger, sub(parts[0], parts[1]), copy.deepcopy(prog))
    owed = {s["block"]: int(s["units"]) for s in A["shortfall"] if s.get("units")}
    flagged = sum(1 for fl in A["floors"] for z in fl["zones"] if z.get("accessible"))
    prog_b = {**prog, "units_total": sum(owed.values()), "no_lobby": True, "accessible_units": max(0, int(option.get("accessible_units") or 0) - flagged),
              "blocks": [{**b, "count": owed[b["key"]], "area_m2": round(owed[b["key"]] * b["gross_m2_each"], 1)} for b in prog["blocks"] if b["key"] in UNIT_KEYS and owed.get(b["key"])]}
    B = _solve_plate(site, option, ledger, sub(parts[1], parts[0]), prog_b)

    x0, y0 = min(p["x"] for p in parts), min(p["y"] for p in parts)
    x1, y1 = max(p["x"] + p["w"] for p in parts), max(p["y"] + p["d"] for p in parts)
    xs = sorted({round(v, 2) for p in parts for v in (p["x"], p["x"] + p["w"])})
    ys = sorted({round(v, 2) for p in parts for v in (p["y"], p["y"] + p["d"])})
    covered = lambda cx, cy: any(p["x"] - 0.01 <= cx <= p["x"] + p["w"] + 0.01 and p["y"] - 0.01 <= cy <= p["y"] + p["d"] + 0.01 for p in parts)
    voids: list[dict] = []
    for j in range(len(ys) - 1):
        run = None
        for i in range(len(xs) - 1):
            empty = not covered((xs[i] + xs[i + 1]) / 2, (ys[j] + ys[j + 1]) / 2)
            if empty and run is None:
                run = xs[i]
            if run is not None and (not empty or i == len(xs) - 2):
                end = xs[i + 1] if empty else xs[i]
                voids.append({"block": "void", "label": "Cut-out", "x": run, "y": ys[j], "w": round(end - run, 2), "d": round(ys[j + 1] - ys[j], 2),
                              "area_m2": round((end - run) * (ys[j + 1] - ys[j]), 1)})
                run = None
    mid = y0 + (y1 - y0) / 2
    floors: list[dict] = []
    for fa, fb in zip(A["floors"], B["floors"]):
        zones = [dict(z) for z in fa["zones"]] + [dict(z, wing=True) for z in fb["zones"]] + [dict(v) for v in voids]
        for z in zones:
            z["side"] = "front" if z["y"] + z["d"] / 2 < mid else "rear"
        floors.append({"level": fa["level"], "name": fa["name"], "z": fa["z"], "zones": zones, "spare_m2": round(fa["spare_m2"] + fb["spare_m2"], 1)})
    pa, pb = A["plate"], B["plate"]
    plate = {"x": round(x0, 2), "y": round(y0, 2), "width_m": round(x1 - x0, 2), "depth_m": round(y1 - y0, 2), "storeys": pa["storeys"], "floor_to_floor_m": pa["floor_to_floor_m"],
             "double_loaded": pa["double_loaded"], "unit_depth_m": pa["unit_depth_m"], "arrangement": "wings", "stacking": pa.get("stacking"),
             "parts": [{**{k: parts[i][k] for k in ("x", "y", "w", "d")}, "arrangement": p["arrangement"], **({"corridor": "across"} if p.get("corridor") == "across" else {}),
                        **({"joins": parts[i]["joins"]} if parts[i].get("joins") else {})} for i, p in enumerate((pa, pb))]}
    shortfall = [s for s in A["shortfall"] if not s.get("units")] + list(B["shortfall"])
    seen: list[str] = []
    for w in A["warnings"] + B["warnings"]:
        if w not in seen and w not in (massing.get("warnings") or []):
            seen.append(w)
    w_part = parts[1]
    seen.insert(0, f"The plate is in two parts: the plate box of {parts[0]['w']:g} × {parts[0]['d']:g} m and a wing of {w_part['w']:g} × {w_part['d']:g} m on its {w_part.get('joins', 'far')} side. "
                   "Each is laid out with its own core, corridor and exits; where they meet is the architect's to draw (one core may serve both).")
    L = _assemble(site, option, ledger, massing, prog, plate, floors, shortfall, seen, edited=False, geometry=[])
    ea, eb = A.get("egress"), B.get("egress")
    if ea and eb:
        per = []
        for fa, fb in zip(ea["floors"], eb["floors"]):
            worse = max((fa, fb), key=lambda f: (_STATUS_RANK.get(f["status"], 0), f.get("farthest_travel_m") or 0))
            per.append({**worse, "exits": fa["exits"] + fb["exits"], "notes": list(fa["notes"]) + [f"the wing: {n}" for n in fb["notes"]]})
        overall = max((f["status"] for f in per), key=lambda s: _STATUS_RANK.get(s, 0))
        L["egress"] = {**ea, "floors": per, "status": overall, "by_part": True,
                       "summary": f"{ea.get('summary') or ''} The wing, read with its own exits: {eb.get('summary') or ''}".strip()}
    return L


def _solve_plate(site: dict, option: dict, ledger: dict, massing: dict, prog: dict) -> dict[str, Any]:
    """One rectangular plate laid out the ways it can be, and the best kept (see `solve`)."""
    import copy
    slab = _solve(site, option, ledger, massing, prog, None)
    rank = lambda L: _STATUS_RANK.get((L.get("egress") or {}).get("status") or "pass", 0)
    dark = lambda L: int((L.get("daylight") or {}).get("no_window_wall") or 0)      # homes with no window wall
    # the corridor run across the plate, from the street to the lane (23 Nov 2026, from an architect's test: on a lot
    # 20 m wide and 26 m deep the corridor along the street served five homes a floor where one run back from the street
    # serves seven). Tried on a plate deeper than it is wide, and kept where it places more homes with exits no worse.
    # Not where the architect set a grid or cores, which are drawn for the plate as it stands.
    pm_ = next((x for x in massing["masses"] if x["name"] == "proposed"), None) or {}
    lay_spec = option.get("layout") or {}
    if float(pm_.get("plate_depth_m") or 0) > float(pm_.get("plate_width_m") or 0) + 0.5 and not lay_spec.get("grid") and not lay_spec.get("cores"):
        cross = _solve(site, option, ledger, massing, copy.deepcopy(prog), None, across=True)
        # more homes with exits no worse, or as many homes with better exits; and always where the corridor along the
        # street would leave homes deeper than daylight reaches and the corridor across does not (a 20 × 49 m plate
        # laid along the street "placed" homes 23.6 m deep and 3 m wide)
        deep_max, _ = LAYOUT_ASSUMPTIONS["max_home_depth_m"]
        too_deep = lambda L: float(L["plate"].get("unit_depth_m") or 0) > deep_max + 0.05
        # not where it would put homes against a wall that takes no windows and the corridor along the street would not
        # (unless that one's homes run deeper than daylight reaches: then neither is a plan, and the notes say so)
        if dark(cross) > dark(slab) and not too_deep(slab):
            pass
        elif ((too_deep(slab) and not too_deep(cross))
                or (not (too_deep(cross) and not too_deep(slab)) and ((cross["units_placed"] > slab["units_placed"] and rank(cross) <= rank(slab))
                                                                      or (cross["units_placed"] == slab["units_placed"] and rank(cross) < rank(slab))))):
            slab = cross
    # a lane at an end of the corridor (where the architect set it): the main core moved toward it, all the way to the exit
    # stair at that end or half of it, kept where it places as many homes with exits no worse (`_solve`, `lane_pull`)
    if lane_side(massing) is not None and not lay_spec.get("cores"):
        across = slab["plate"].get("corridor") == "across"
        if _lane_end(lane_side(massing), across) in ("x0", "x1"):
            for pull in (1.0, 0.5):
                moved = _solve(site, option, ledger, massing, copy.deepcopy(prog), None, across=across, lane_pull=pull)
                if moved["units_placed"] >= slab["units_placed"] and rank(moved) <= rank(slab):
                    slab = moved
                    break
    ev = (_find(ledger["results"], rule_id=EGRESS_RULE) or {}).get("values") or {}
    # a narrow, deep plate is also tried with its homes at the street and lane ends and the stairs between them
    # (`_ends_geometry`, 1 Dec 2026), with each kind of stair the building may take (9 Dec 2026): a scissor stair where
    # `scissor_ok`, an exit stair at each side, one exit stair where `single_exit_ok` (its exits read conditional, so
    # it is kept only where it places more homes than plans whose exits pass), or only the kind the architect asked for
    # (`stairs_choice`); each kept where it places more homes with exits no worse, or as many with better exits
    lit = lambda L: L["units_placed"] - dark(L)          # a home with no window wall is not one to count
    choice, tall = stairs_choice(option), int(pm_.get("storeys") or 0)
    for kind in ("scissor", "two", "single"):
        if choice not in ("auto", kind) or (kind == "scissor" and not scissor_ok(option, tall, massing)) or (kind == "single" and not single_exit_ok(tall)):
            continue
        en = _ends_geometry(option, massing, float(ev.get("separation_min_m") or 9.0), stairs=kind)
        if en is None:
            continue
        two = _solve(site, option, ledger, massing, copy.deepcopy(prog), en)
        asked = choice == kind and lit(two) >= lit(slab) and rank(two) < _STATUS_RANK["fail"]    # the stairs the architect asked for, where they serve
        if (asked or (lit(two) > lit(slab) and rank(two) <= rank(slab))
                or (lit(two) == lit(slab) and rank(two) < rank(slab))):
            slab = two
    # a low building is also tried as a walk-up (`_walkup_geometries`); one is kept only where it places more homes, its
    # exits no worse, or where the corridor plan places none
    best = slab
    for wu in _walkup_geometries(option, massing, prog, float(ev.get("two_exits_over_floor_area_m2") or 150.0)):
        walk = _solve(site, option, ledger, massing, wu["prog"], wu)
        if walk["units_placed"] > best["units_placed"] and (rank(walk) <= rank(best) or best["units_placed"] == 0):
            best = walk
    if best is not slab:
        return best
    pt = _point_geometry(option, massing)
    if pt is None:
        return slab
    # the ring with its stubs to the corner homes, and the ring alone (9 Dec 2026): the one that leaves no home without a
    # door on a corridor, then the one that places more homes
    off = lambda L: int(L["plate"].get("homes_off_corridor") or 0)
    points = [_solve(site, option, ledger, massing, copy.deepcopy(prog), g) for g in (pt, _point_geometry(option, massing, stubs=False), _point_geometry(option, massing, stubs=False, corners="sides")) if g]
    point = min(points, key=lambda L: (off(L), -L["units_placed"], rank(L)))
    return point if point["units_placed"] >= slab["units_placed"] and rank(point) <= rank(slab) and off(point) <= off(slab) else slab


def _fill_spare(fl: dict, x0: float, y0: float, W: float, D: float, shut: set, keys: list[str], width_of, narrowest,
                owed: dict[str, int], cap: int | None = None, least_of=None) -> dict[str, int]:
    """One floor's spare filled with homes where homes fit (`_solve`, 9 Dec 2026): spare zones side by side on one strip
    are read as one stretch; a stretch with a window wall on the plate's edge (a side the plate keeps open, not `shut`),
    between `min_home_depth_m` and `max_home_depth_m` deep, takes from its start a home that fits and has a door on a
    corridor, again until none fits: first the largest of the option's homes the plans could not place (`owed`, counted
    down in place), then the largest of the program's (`keys`, sized by `width_of(key, depth)`), marked `extra`. What is
    left, too short for a home and no more than SLACK_SHARE_MAX of theirs (`narrowest`, the solver's), those homes share,
    or they and the homes beside the stretch; else one home as long as the stretch where that is at least its own
    minimum width (`least_of(key)`, past the depth ratio; off a grid); else, too short for any home, storage lockers on
    the corridor; otherwise it stays spare. `cap`: the most homes the floor may hold (one exit stair's,
    STAIR_ASSUMPTIONS). Returns the extra homes, by type. In place."""
    lo, hi = LAYOUT_ASSUMPTIONS["min_home_depth_m"][0], LAYOUT_ASSUMPTIONS["max_home_depth_m"][0]
    corrs = [z for z in fl["zones"] if z["block"] == "corridor" and not z.get("open")]

    def deep_ok(along_x: bool, n: float) -> bool:
        """A stretch deeper than daylight reaches, on a floor whose homes the solver already drew that deep (9 Dec 2026,
        Kai, of a 30 m deep plate's 14.3 m strips: "fill in the empty spaces"; the notes say the depth for every home on
        it): the spare is filled as they are. `n`: the stretch's depth across its strip."""
        return any(z.get("unit") and abs((z["d"] if along_x else z["w"]) - n) < 0.05 for z in fl["zones"])

    def door(x: float, y: float, w: float, d: float) -> bool:
        """Whether a home here shares a door's width of wall with a corridor."""
        for c in corrs:
            if abs(y + d - c["y"]) < 0.06 or abs(c["y"] + c["d"] - y) < 0.06:
                if min(x + w, c["x"] + c["w"]) - max(x, c["x"]) >= DOOR_M + 0.3:
                    return True
            if abs(x + w - c["x"]) < 0.06 or abs(c["x"] + c["w"] - x) < 0.06:
                if min(y + d, c["y"] + c["d"]) - max(y, c["y"]) >= DOOR_M + 0.3:
                    return True
        return False

    # spare in pieces between homes on a window strip, each too short for a home but together long enough for one: the
    # homes slide together, keeping their order, so the pieces become one stretch at the end (998 E 19th Ave's top
    # floor: 131 m² in four pieces between one- and two-bedroom homes). Their doors are kept or nothing moves.
    window = lambda y, d: (abs(y - y0) < 0.05 and "front" not in shut) or (abs(y + d - (y0 + D)) < 0.05 and "rear" not in shut)
    loose = lambda z: z["block"] == "spare" or (z.get("unit") and z.get("home") is None)
    strips: dict[tuple, list[dict]] = {}
    for z in fl["zones"]:
        if loose(z) and window(z["y"], z["d"]):
            strips.setdefault((round(z["y"], 2), round(z["d"], 2)), []).append(z)
    for zs in strips.values():
        zs.sort(key=lambda z: z["x"])
        runs: list[list[dict]] = []
        for z in zs:
            if runs and abs(runs[-1][-1]["x"] + runs[-1][-1]["w"] - z["x"]) < 0.05:
                runs[-1].append(z)
            else:
                runs.append([z])
        for run in runs:
            pieces = [z for z in run if z["block"] == "spare"]
            depth = run[0]["d"]
            if len(pieces) < 2 or depth < lo - 1e-9 or (depth > hi + 1e-9 and not deep_ok(True, depth)):
                continue
            need = narrowest(depth)
            if len(pieces) < 2 or max(z["w"] for z in pieces) >= need or sum(z["w"] for z in pieces) < need:
                continue
            # a home on the plate's far corner stays on it, the stretch made before it (9 Dec 2026: a family home stacked
            # on its corner bay slid off it on a top floor, to one face and short of window wall)
            homes_ = [z for z in run if z["block"] != "spare"]
            far = homes_[-1] if homes_ and abs(homes_[-1]["x"] + homes_[-1]["w"] - (x0 + W)) < 0.05 and "right" not in shut else None
            p, moves = run[0]["x"], []
            for z in run:
                if z["block"] != "spare" and z is not far:
                    moves.append((z, p))
                    p += z["w"]
            if not all(door(px, z["y"], z["w"], z["d"]) for z, px in moves):
                continue
            for z, px in moves:
                z["x"] = round(px, 2)
            for z in pieces:
                fl["zones"].remove(z)
            span = sum(z["w"] for z in pieces)
            fl["zones"].append({"block": "spare", "label": pieces[0].get("label", "Spare"), "x": round(p, 2), "y": run[0]["y"], "w": round(span, 2), "d": depth,
                                "area_m2": round(span * depth, 1), "side": pieces[0].get("side", "front")})

    spares = sorted((z for z in fl["zones"] if z["block"] == "spare"), key=lambda z: (round(z["y"], 2), round(z["d"], 2), z["x"]))
    stretches: list[list[dict]] = []
    for z in spares:
        last = stretches[-1][-1] if stretches else None
        if last is not None and abs(last["y"] - z["y"]) < 0.05 and abs(last["d"] - z["d"]) < 0.05 and abs(last["x"] + last["w"] - z["x"]) < 0.05:
            stretches[-1].append(z)
        else:
            stretches.append([z])
    got: dict[str, int] = {}
    for st in stretches:
        sx, sy, sw, sd = st[0]["x"], st[0]["y"], st[-1]["x"] + st[-1]["w"] - st[0]["x"], st[0]["d"]
        if (abs(sy - y0) < 0.05 and "front" not in shut) or (abs(sy + sd - (y0 + D)) < 0.05 and "rear" not in shut):
            along_x, depth, length = True, sd, sw
        elif len(st) == 1 and ((abs(sx - x0) < 0.05 and "left" not in shut) or (abs(sx + sw - (x0 + W)) < 0.05 and "right" not in shut)):
            along_x, depth, length = False, sw, sd
        else:
            continue                                  # no window wall
        if depth < lo - 1e-9 or (depth > hi + 1e-9 and not deep_ok(along_x, depth)):
            continue
        rect = (lambda a, n: (sx + a, sy, n, sd)) if along_x else (lambda a, n: (sx, sy + a, sw, n))
        homes: list[list] = []                        # [key, offset along the stretch, length, extra]
        at = 0.0
        while cap is None or sum(1 for z in fl["zones"] if z.get("unit")) + len(homes) < cap:
            fits = sorted(((width_of(k, depth), k) for k in keys), reverse=True)
            ok = lambda w: w <= length - at + 1e-9 and door(*rect(at, w))
            pick = next(((w, k, False) for w, k in fits if owed.get(k, 0) > 0 and ok(w)), None) or next(((w, k, True) for w, k in fits if ok(w)), None)
            if pick is None:
                break
            homes.append([pick[1], at, pick[0], pick[2]])
            if not pick[2]:
                owed[pick[1]] -= 1
            at += pick[0]
        rest = length - at
        # what is left too short for any home at its depth's proportions (UNIT_DEPTH_RATIO_MAX) takes one home as long as
        # it is, where that is at least the home's own minimum width and window wall; the proportions note says it is
        # slender (9 Dec 2026, Kai: "fill in the empty spaces": a 5.4 m gap on a 14.3 m strip, 0.3 m short of a studio at
        # 2.5 to 1, stayed spare). Always an extra home, never one of the option's: the plans' count of the option's homes
        # (which chooses between arrangements, `_solve_plate`) stays the one their proportions allow.
        n_now = sum(1 for z in fl["zones"] if z.get("unit")) + len(homes)
        if least_of is not None and 0.05 < rest < narrowest(depth) - 1e-9 and (cap is None or n_now < cap) and door(*rect(at, rest)):
            k = next((k for w, k in sorted(((least_of(k), k) for k in keys), reverse=True) if w <= rest + 1e-9), None)
            if k is not None:
                homes.append([k, at, rest, True])
                at, rest = length, 0.0
        # the homes beside the stretch on its strip (one floor's homes, not a home over several), which may share a
        # leftover too short to be a home with the homes put in it
        a0, a1 = (sx, sx + sw) if along_x else (sy, sy + sd)
        lo_of = (lambda z: z["x"]) if along_x else (lambda z: z["y"])
        len_of = (lambda z: z["w"]) if along_x else (lambda z: z["d"])
        same = lambda z: z.get("unit") and z.get("home") is None and ((abs(z["y"] - sy) < 0.05 and abs(z["d"] - sd) < 0.05) if along_x
                                                                     else (abs(z["x"] - sx) < 0.05 and abs(z["w"] - sw) < 0.05))
        before = next((z for z in fl["zones"] if same(z) and abs(lo_of(z) + len_of(z) - a0) < 0.05), None)
        after = next((z for z in fl["zones"] if same(z) and abs(lo_of(z) - a1) < 0.05), None)
        nb = [z for z in (before, after) if z is not None]
        share_nb = False
        if rest > 0.05 and rest < narrowest(depth):
            if homes and rest <= SLACK_SHARE_MAX * at:
                grow = 1 + rest / at                  # the homes put in it share what is too short to be one
                off = 0.0
                for hm in homes:
                    hm[1], hm[2] = off, hm[2] * grow
                    off += hm[2]
                rest = 0.0
            elif nb and rest <= SLACK_SHARE_MAX * (at + sum(len_of(z) for z in nb)):
                share_nb = True                       # and with the homes beside it, where those alone cannot
        if not homes and not share_nb:
            # too short for any home, and no home beside it to take it: storage lockers where a door on a corridor
            # reaches it (as `_ends_geometry`'s room with no window wall), never spare
            if 0.3 < rest < narrowest(depth) - 1e-9 and door(*rect(0.0, length)):
                for z in st:
                    fl["zones"].remove(z)
                x, y, w, d = rect(0.0, length)
                fl["zones"].append({"block": "services", "label": "Storage lockers", "x": round(x, 2), "y": round(y, 2), "w": round(w, 2), "d": round(d, 2),
                                    "area_m2": round(length * depth, 1), "side": st[0].get("side", "front"), "storage": True})
            continue
        for z in st:
            fl["zones"].remove(z)
        if share_nb:
            grow = 1 + rest / (at + sum(len_of(z) for z in nb))
            p = lo_of(before) if before is not None else a0
            if before is not None:
                p = _set_span(before, along_x, p, len_of(before) * grow, depth)
            for hm in homes:
                hm[1], hm[2] = p - a0, hm[2] * grow
                p += hm[2]
            if after is not None:
                _set_span(after, along_x, p, len_of(after) * grow, depth)
            rest = 0.0
        for k, a, n, more in homes:
            x, y, w, d = rect(a, n)
            fl["zones"].append({"block": k, "label": UNIT_LABEL[k], "x": round(x, 2), "y": round(y, 2), "w": round(w, 2), "d": round(d, 2), "area_m2": round(n * depth, 1),
                                "side": st[0].get("side", "front"), "unit": k, "accessible": False, **({"extra": True} if more else {})})
            if more:
                got[k] = got.get(k, 0) + 1
        if rest > 0.3:
            x, y, w, d = rect(length - rest, rest)
            fl["zones"].append({"block": "spare", "label": st[-1].get("label", "Spare"), "x": round(x, 2), "y": round(y, 2), "w": round(w, 2), "d": round(d, 2),
                                "area_m2": round(rest * depth, 1), "side": st[-1].get("side", "front")})
    return got


EXTRA_SAID = "The plates hold "


def _extra_words(extra: dict[str, int]) -> str:
    """The note for the homes `_fill_spare` drew past the option's count, by type. Pure."""
    n_extra = sum(extra.values())
    kinds = ", ".join(f"{n} {UNIT_LABEL[k].lower()}{'s' if n != 1 else ''}" for k, n in sorted(extra.items(), key=lambda t: UNIT_KEYS.index(t[0])))
    return (f"{EXTRA_SAID}{n_extra} more home{'s' if n_extra != 1 else ''} than the option enters ({kinds}), drawn where the floor was spare and marked extra. "
            "They are not in the homes placed or the money: enter them in the option's homes to count them.")


def _extra_to_owed(floors: list[dict], shortfall: list[dict], warnings: list[str]) -> int:
    """A home drawn in spare floor past the option's count (`extra`, `_fill_spare`) where the option's homes of its
    type did not all fit is one of them: the plans would otherwise say "3 studios to place" beside 5 extra studios
    (9 Dec 2026). The shortfall, and the extra homes' note, are brought down with it, in place. Returns how many."""
    short = {s["block"]: s for s in shortfall if s.get("units") and s["block"] in UNIT_KEYS}
    moved = 0
    for fl in floors:
        for z in fl["zones"]:
            s = short.get(z.get("unit"))
            if z.get("extra") and s is not None and s["units"] > 0:
                each = float(s["area_m2"]) / s["units"]
                del z["extra"]
                s["units"] -= 1
                s["area_m2"] = round(float(s["area_m2"]) - each, 1)
                moved += 1
    if moved:
        shortfall[:] = [s for s in shortfall if not (s["block"] in short and s.get("units") == 0)]
        left: dict[str, int] = {}
        for fl in floors:
            for z in fl["zones"]:
                if z.get("unit") and z.get("extra"):
                    left[z["unit"]] = left.get(z["unit"], 0) + 1
        at = next((i for i, w in enumerate(warnings) if w.startswith(EXTRA_SAID)), None)
        warnings[:] = [w for w in warnings if not w.startswith(EXTRA_SAID)]
        if left:
            warnings.insert(len(warnings) if at is None else at, _extra_words(left))
    return moved


def _has_door(z: dict, corrs: list[dict], need: float = 1.2) -> bool:
    """Whether a zone shares a door's width of wall (a 0.9 m leaf and its frame) with a corridor. Pure."""
    for c in corrs:
        if abs(z["y"] + z["d"] - c["y"]) < 0.06 or abs(c["y"] + c["d"] - z["y"]) < 0.06:
            if min(z["x"] + z["w"], c["x"] + c["w"]) - max(z["x"], c["x"]) >= need - 1e-6:
                return True
        if abs(z["x"] + z["w"] - c["x"]) < 0.06 or abs(c["x"] + c["w"] - z["x"]) < 0.06:
            if min(z["y"] + z["d"], c["y"] + c["d"]) - max(z["y"], c["y"]) >= need - 1e-6:
                return True
    return False


def _bring_to_corridor(fl: dict) -> int:
    """One floor's homes with no door on a corridor brought to one where the strip allows (9 Dec 2026): such a home
    changes places with the homes beside it on its strip (the same depth, wall to wall), the order that leaves the
    fewest homes without a door kept, the home moved as little as that takes. A home over several floors stays where it
    is. Returns the homes still without a door. In place."""
    corrs = [z for z in fl["zones"] if z["block"] == "corridor" and not z.get("open")]
    if not corrs:
        return 0
    loose = lambda z: (bool(z.get("unit")) and z.get("home") is None) or z["block"] == "spare"
    off = lambda zs: [z for z in zs if z.get("unit") and not _has_door(z, corrs)]
    for _ in range(12):
        moved = False
        for z in [z for z in off(fl["zones"]) if z.get("home") is None]:
            for ax, sz, o1, o2 in (("x", "w", "y", "d"), ("y", "d", "x", "w")):
                row = sorted((k for k in fl["zones"] if loose(k) and abs(k[o1] - z[o1]) < 0.05 and abs(k[o2] - z[o2]) < 0.05), key=lambda k: k[ax])
                i = next(n for n, k in enumerate(row) if k is z)
                lo = hi = i
                while lo > 0 and abs(row[lo - 1][ax] + row[lo - 1][sz] - row[lo][ax]) < 0.05:
                    lo -= 1
                while hi < len(row) - 1 and abs(row[hi][ax] + row[hi][sz] - row[hi + 1][ax]) < 0.05:
                    hi += 1
                seq, k = row[lo:hi + 1], i - lo
                if len(seq) < 2:
                    continue
                was, best = len(off(seq)), None
                for j in range(len(seq)):
                    order = seq[:k] + seq[k + 1:]
                    order.insert(j, z)
                    p, trial = seq[0][ax], []
                    for m in order:
                        trial.append({**m, ax: round(p, 2)})
                        p += m[sz]
                    # a home still short of the corridor takes a little of the home or the spare beside it: no more than
                    # SLACK_SHARE_MAX of its own length, nor 15% of a home's, which keeps its own door
                    grew = 0.0
                    for n, t in enumerate(trial):
                        if not t.get("unit") or _has_door(t, corrs):
                            continue
                        for m in (n + 1, n - 1):
                            if not 0 <= m < len(trial) or not loose(trial[m]):
                                continue
                            nb = trial[m]
                            lim = min(SLACK_SHARE_MAX * t[sz], 0.15 * nb[sz] if nb.get("unit") else nb[sz] - 0.01)
                            step = next((s / 10 for s in range(1, int(lim * 10) + 1)
                                         if _has_door({**t, sz: t[sz] + s / 10, ax: t[ax] - (s / 10 if m < n else 0)}, corrs)
                                         and (not nb.get("unit") or _has_door({**nb, sz: nb[sz] - s / 10, ax: nb[ax] + (s / 10 if m > n else 0)}, corrs))), None)
                            if step is not None:
                                t[sz], nb[sz] = round(t[sz] + step, 2), round(nb[sz] - step, 2)
                                if m < n:
                                    t[ax] = round(t[ax] - step, 2)
                                else:
                                    nb[ax] = round(nb[ax] + step, 2)
                                grew += step
                                break
                    bad = len(off(trial))
                    if bad < was and (best is None or (bad, grew, abs(j - k)) < best[:3]):
                        best = (bad, grew, abs(j - k), order, trial)
                if best:
                    for m, t in zip(best[3], best[4]):
                        m[ax], m[sz] = t[ax], t[sz]
                        m["area_m2"] = round(m["w"] * m["d"], 1)
                    moved = True
                    break
            if moved:
                break
        if not moved:
            break
    return len(off(fl["zones"]))


def _set_span(z: dict, along_x: bool, start: float, length: float, depth: float) -> float:
    """A home moved to `start` along its strip and made `length` long there; returns where it ends. In place."""
    if along_x:
        z["x"], z["w"] = round(start, 2), round(length, 2)
    else:
        z["y"], z["d"] = round(start, 2), round(length, 2)
    z["area_m2"] = round(length * depth, 1)
    return start + length


# A declared placeholder: the least a room (not a home) measures along its strip. Rooms the solver laid narrower,
# side by side across the whole depth of the strip, are regrouped (`_square_small_rooms`).
ROOM_MIN_WIDTH_M = 2.4
_ROOMS = ("other", "services", "amenity", "design_space", "non_residential", "commercial")


def _square_small_rooms(fl: dict) -> None:
    """Small rooms as rooms, not slots (25 Nov 2026: a 12 m² front desk was drawn 1.0 m wide and 11.85 m deep, the
    strip's whole depth). Along a strip, neighbouring rooms narrower than ROOM_MIN_WIDTH_M are gathered until they
    are together that wide, and stand one behind another in that shared width, each as deep as its share: every
    room keeps its area, the first keeps the strip's outer face (the street side of the street strip, the lane side
    of the lane strip), and nothing else on the floor moves. In place."""
    strips: dict[tuple[float, float], list[dict]] = {}
    for z in fl["zones"]:
        if z["block"] in _ROOMS and z["d"] > z["w"]:
            strips.setdefault((round(z["y"], 2), round(z["d"], 2)), []).append(z)
    for (y, d), zs in strips.items():
        zs.sort(key=lambda z: z["x"])
        run: list[dict] = []
        for z in zs + [None]:
            touching = z is not None and run and abs(run[-1]["x"] + run[-1]["w"] - z["x"]) < 0.03
            if z is not None and z["w"] < ROOM_MIN_WIDTH_M and (not run or touching):
                run.append(z)
                continue
            # close the run: groups each at least the minimum wide, a short tail joining the group before it
            groups: list[list[dict]] = []
            cur: list[dict] = []
            for r in run:
                cur.append(r)
                if sum(q["w"] for q in cur) >= ROOM_MIN_WIDTH_M:
                    groups.append(cur)
                    cur = []
            if cur:
                if groups:
                    groups[-1] += cur
                else:
                    groups.append(cur)
            for g in groups:
                if len(g) < 2:
                    # A narrow room alone beside a wide one takes a corner of it: it widens to the minimum and
                    # shortens to its area, at the strip's outer face, and the wide room keeps its own area as two
                    # rectangles (its main part, and the piece behind the small room): an L on the plan.
                    s = g[0]
                    need = ROOM_MIN_WIDTH_M - s["w"]
                    left = next((n for n in zs if n is not s and abs(n["x"] + n["w"] - s["x"]) < 0.03), None)
                    right = next((n for n in zs if n is not s and abs(s["x"] + s["w"] - n["x"]) < 0.03), None)
                    nb = max((n for n in (left, right) if n and n["w"] >= ROOM_MIN_WIDTH_M + need + 0.5), key=lambda n: n["w"], default=None)
                    if nb is None or need <= 0:
                        continue
                    ds = round(s["w"] * d / ROOM_MIN_WIDTH_M, 2)
                    outer_first = s.get("side") != "rear"
                    nb["w"] = round(nb["w"] - need, 2)
                    if nb is left:
                        s["x"] = round(nb["x"] + nb["w"], 2)
                    else:
                        nb["x"] = round(nb["x"] + need, 2)
                    s["w"], s["d"], s["y"] = ROOM_MIN_WIDTH_M, ds, (y if outer_first else round(y + d - ds, 2))
                    piece = dict(nb, x=s["x"], w=ROOM_MIN_WIDTH_M, y=(round(y + ds, 2) if outer_first else y), d=round(d - ds, 2))
                    piece.pop("entry", None)
                    for q in (nb, s, piece):
                        if "area_m2" in q:
                            q["area_m2"] = round(q["w"] * q["d"], 1)
                    fl["zones"].append(piece)
                    continue
                gx, gw = g[0]["x"], round(sum(q["w"] for q in g), 2)
                outer_first = g[0].get("side") != "rear"        # the street strip fills from the street, the lane strip from the lane
                at = y if outer_first else y + d
                for i, q in enumerate(g):
                    share = round(d * q["w"] / gw, 2) if i < len(g) - 1 else round((y + d - at) if outer_first else (at - y), 2)
                    q["x"], q["w"], q["d"] = gx, gw, share
                    q["y"] = round(at, 2) if outer_first else round(at - share, 2)
                    at = at + share if outer_first else at - share
            run = [z] if (z is not None and z["w"] < ROOM_MIN_WIDTH_M) else []


def _solve(site: dict, option: dict, ledger: dict, massing: dict, prog: dict, point: dict | None, across: bool = False, lane_pull: float = 0.0) -> dict[str, Any]:
    """One arrangement of the plates: along a corridor (`point` None), or the point tower `_point_geometry` drew.
    `across`: the corridor run from the street to the lane. The plate is laid out turned a quarter (its depth taken as
    its width), where everything below holds as written, and the record is turned back at the end (`_turn_back`):
    the strip nearest the lot's left side is this frame's "front", and the street is at the low end of x.

    The lane (`lane_side`, where the architect set one): the core stands on the lane's side of the corridor where the
    lane runs along it, and the services against the lane on the ground floor. Where the lane is at an end of the
    corridor, `lane_pull` (0 to 1) moves the main core from the middle toward the exit stair at that end; `_solve_plate`
    keeps a pull only where the exits are no worse. No lane set: the rear, as before."""
    pm, x0, y0, W, D, storeys, f2f = _plate(massing)
    if across:
        x0, y0, W, D = y0, x0, D, W
    # the sides of the plate that take no windows, in this frame: a neighbour's lot line (`blank_sides`), and a side a
    # part of the plate meets another part on (`closed_sides`, `_solve_parts`)
    shut = set(blank_sides(site, massing)) | set(pm.get("closed_sides") or ())
    if across:
        shut = {{"left": "front", "right": "rear", "rear": "right", "front": "left"}[s] for s in shut}
    lane = lane_side(massing)
    lane_end = _lane_end(lane, across)
    street_end = "x0" if across else "y0"
    corr, _ = LAYOUT_ASSUMPTIONS["corridor_width_m"]
    core_w = core_bay(pm)
    warnings: list[str] = []
    if D < corr + 2 * 4.0:
        warnings.append(f"The plate is {D:.1f} m deep: too shallow for a double-loaded corridor (about 12 m); the units are drawn single-loaded on the street side and the depth is the limit.")
    strip = max(0.0, (D - corr) / 2) if D >= corr + 8.0 else max(0.0, D - corr)
    double = D >= corr + 8.0
    corr_y = y0 + strip if double else y0 + strip   # the corridor behind the front strip

    # the structural grid (option.layout.grid) and the cores the architect placed (option.layout.cores): with
    # neither, the layout is the one of 3 Nov 2026, a 7 m core bay at the centre and blocks as wide as their area
    grid = grid_of(option)
    mod = grid["module_m"] if grid else None
    given = _cores_of(option, x0, y0, W, D)

    def q(width: float) -> float:
        """A width on the grid's module, rounded up; as it is without a grid."""
        return math.ceil(width / mod - 1e-6) * mod if mod else width

    # On a double-loaded plate the core stands on the lane side of the corridor, and the street side's homes run past
    # it; a corridor longer than the core and two dead ends gets an exit stair at each end (17 Nov 2026: a full-depth
    # core took a third of a tower's floor, and one centred core left 22 m dead ends on a 51.5 m slab, against the
    # 6 m of BCBC 3.3.1.9: no floor of 3475 E Hastings St could pass). The architect's own cores stand as drawn.
    stair_w, _ = LAYOUT_ASSUMPTIONS["stair_width_m"]
    ev = (_find(ledger["results"], rule_id=EGRESS_RULE) or {}).get("values") or {}
    dead_lim = float(ev.get("dead_end_max_m") or 6.0)
    # the exits' separation the floor needs (3.4.2.3), as egress() reads it: half the diagonal, not more than 9 m
    sep_need = round(min(float(ev.get("separation_min_m") or 9.0), float(ev.get("separation_share_of_diagonal") or 0.5) * math.hypot(W, D)), 2)
    # the core and the corridor on the lane's strip: the rear one, unless the lane runs along the front strip (the corridor
    # across the plate, the lane on the lot's left)
    # The core stands beside the corridor, never across it (1 Dec 2026, from an architect taking the blocks to Revit: the
    # core ran the corridor's depth too, so the two masses overlapped on every floor and the blocks summed to more floor
    # than the plates hold). The corridor in front of it is its elevator lobby, which `lift_room` counts with it.
    core_y, core_d = ((y0 if lane_end == "y0" else corr_y + corr), strip) if double else (y0, strip)
    if strip < 1.0:          # no strip to stand in (a plate barely deeper than a corridor): across it, as before
        core_y, core_d = y0, D
    lobby = corr if strip >= 1.0 else 0.0
    # the elevators the homes want (lifts_needed: none for a walk-up of at most three storeys), by this plate's storeys as
    # the core is grown for them below; and whether the building wants one at all, by its own storeys (the lower floors of
    # a stepped mid-rise or a podium are laid out as a plate of fewer)
    beds_in = option.get("beds") if isinstance(option.get("beds"), (int, float)) and not isinstance(option.get("beds"), bool) else 0
    want_lifts = lifts_needed(int(prog.get("units_total") or 0), storeys, beds=int(beds_in or 0))["lifts"]
    try:
        tall = max(storeys, int(option.get("storeys") or 0))
    except (TypeError, ValueError):
        tall = storeys
    any_lift = want_lifts or lifts_needed(int(prog.get("units_total") or 0), tall, beds=int(beds_in or 0))["lifts"]
    if given:
        cores = given
    else:
        cw = min(W, q(core_w)) if grid else core_w
        cx = x0 + (round(max(0.0, (W - cw) / 2) / mod) * mod if grid else (W - cw) / 2)
        cores = [{"x": cx, "y": core_y, "w": cw, "d": core_d}]
        sw = q(stair_w) if grid else stair_w
        # the elevators' own core between the end stairs (9 Dec 2026, Kai, of a plan with a stair at each end of the
        # corridor and a core between them drawn stair, elevator, stair: "there should never be a situation where an
        # elevator is surrounded by two stairs"): a shaft wide for each elevator the homes want, no stair in it, the
        # corridor in front of it its lobby. The stairs at the corridor's two ends are the floor's two exits.
        shaft_w, _ = LAYOUT_ASSUMPTIONS["lift_shaft_m"]
        n_lift = max(int(want_lifts or 0), 1 if any_lift else 0)
        lw = q(n_lift * shaft_w) if grid else round(n_lift * shaft_w, 2)
        travel_lim = float(ev.get("travel_limit_sprinklered_m") or 45.0)
        sized = False        # whether the elevators have their own core, already as wide as they need
        # a stair beside the elevators, three stairs a floor (`three_stairs`): the middle core a stair wider
        beside = bool(any_lift) and three_stairs(option, tall)
        mw = (q(sw + lw) if grid else round(sw + lw, 2)) if beside else lw

        def end_stairs() -> list[dict]:
            # on a grid the far stair stands on the last module line it fits behind, so its walls are on the module
            rx = x0 + (math.floor((W - sw) / mod + 1e-6) * mod if grid else W - sw)
            # a building that wants no elevator has no core between them (9 Dec 2026, Kai, of a three-storey plan with a
            # stair at each end and the core's two between: "why are there four stairs... this is not needed or correct")
            mid = []
            if any_lift and W / 2 > travel_lim - 5.0 and not beside:
                mid = cores          # so long a corridor that its middle is too far from either end: the core keeps stairs
            elif any_lift:
                # the elevators' core, and with three stairs a floor its exit stair beside them (its one stair is an exit,
                # so a corridor too long for the end stairs alone is served by it as well)
                lx = x0 + (round(max(0.0, (W - mw) / 2) / mod) * mod if grid else (W - mw) / 2)
                mid = [{"x": lx, "y": core_y, "w": mw, "d": core_d, **({"stairs": "beside", "lift": n_lift} if beside else {"stairs": "none"})}]
            return [{"x": x0, "y": core_y, "w": sw, "d": core_d}] + mid + [{"x": rx, "y": core_y, "w": sw, "d": core_d}]

        if W > cw + 2 * dead_lim + 2 * sw:
            cores = end_stairs()
            sized = any(c.get("stairs") in ("none", "beside") for c in cores)
        elif (not scissor_ok(option, storeys, massing) and W - sw + 1e-6 >= sep_need and W >= 2 * sw + mw + 2 * 4.0
              and (not grid or math.floor((W - sw) / mod + 1e-6) * mod >= sw + mw)):
            # a shorter corridor, and no scissor stair allowed: still a stair at each end, the separation apart, and the
            # elevators between (before, one core grown along the corridor with a stair at each of its ends)
            cores = end_stairs()
            sized = any(c.get("stairs") in ("none", "beside") for c in cores)
        else:
            # too short a corridor for a stair at each end (17 Nov 2026, a 19 × 21 m tower plate: the 7 m core's
            # stairs 4.8 m apart against 9 m, and the corridor 6.04 m past it against a 6 m dead end):
            # - a corridor running past the core further than a dead end may: the core grows until it does not;
            # - a tower whose core stairs would stand closer than 3.4.2.3 asks: a scissor stair, two stairs interlocked
            #   in one shaft along the corridor, their doors at its two ends the separation apart. Contiguous stairs
            #   are not permitted in a 5 or 6 storey wood-frame building (VBBL 2014 3.4.1.2.(3)), so only above six
            #   storeys, or in a concrete or mass timber building (`scissor_ok`, 9 Dec 2026); otherwise the deep core's
            #   front-and-rear arrangement stays the architect's to draw (egress()).
            want, scissor = cw, False
            if W - cw > 2 * dead_lim + 1e-6:
                want = W - 2 * dead_lim
            if scissor_ok(option, storeys, massing) and want - sw + 1e-6 < sep_need and sep_need + sw <= W + 1e-6:
                want, scissor = max(want, sep_need + sw), True
            if want > cw + 1e-6:
                cw = min(W, q(want)) if grid else min(W, round(want + 0.005, 2))
                cx = x0 + (round(max(0.0, (W - cw) / 2) / mod) * mod if grid else (W - cw) / 2)
                cores = [{"x": cx, "y": core_y, "w": cw, "d": core_d, **({"stairs": "scissor"} if scissor else {})}]
        # the elevators the homes want, in the core (26 Nov 2026): where its size holds fewer (`lift_room`), it runs a
        # shaft longer along the corridor for each one short, as far as the plate allows
        main = max(cores, key=lambda c: c["w"] * c["d"])
        with_lobby = lambda c: {**c, "d": c["d"] + lobby}
        short = want_lifts - sum(lift_room(with_lobby(c)) for c in cores)
        if short > 0 and not sized and lift_room(with_lobby(main)):
            shaft, _ = LAYOUT_ASSUMPTIONS["lift_shaft_m"]
            grow = min(W - main["w"], short * shaft)
            nw = q(main["w"] + grow) if grid else round(main["w"] + grow, 2)
            nw = min(W, nw)
            if nw > main["w"] + 1e-6:
                main["x"] = x0 + (round(max(0.0, (W - nw) / 2) / mod) * mod if grid else (W - nw) / 2)
                main["w"] = nw
        # a lane at an end of the corridor: the main core moved toward the exit stair at that end, by `lane_pull` of the
        # way (only with a stair at each end; without them the core stands where the dead ends need it)
        if lane_pull > 0 and lane is not None and lane_end in ("x0", "x1") and len(cores) >= 3:
            main = cores[1]
            lo, hi = cores[0]["x"] + cores[0]["w"], cores[-1]["x"] - main["w"]
            if hi > lo + 1e-6:
                nx = main["x"] + ((lo if lane_end == "x0" else hi) - main["x"]) * min(1.0, lane_pull)
                if grid:
                    nx = x0 + round((nx - x0) / mod) * mod
                nx = min(hi, max(lo, nx))
                if abs(nx - main["x"]) > 0.05:
                    main["x"], main["toward"] = nx, "lane"
    def band_runs(side: str, y: float) -> list[dict]:
        """The runs one strip offers: the lengths of it the cores leave free, each filled outward from a core. A run
        lies along x (`edge` where it is filled from, `at` the strip's y, `depth` the strip's): see _run_rect."""
        run = lambda end, edge, d, length: {"side": side, "end": end, "axis": "x", "edge": edge, "dir": d, "at": y, "depth": strip, "len": length, "left": length}
        spans: list[list[float]] = []
        for c in sorted(cores, key=lambda c: c["x"]):
            if c["y"] < y + strip - 0.05 and c["y"] + c["d"] > y + 0.05:
                if spans and c["x"] <= spans[-1][1] + 1e-6:
                    spans[-1][1] = max(spans[-1][1], c["x"] + c["w"])
                else:
                    spans.append([c["x"], c["x"] + c["w"]])
        if not spans:
            return [run("left", x0, 1, W)]
        out = [run("left", spans[0][0], -1, max(0.0, spans[0][0] - x0))]
        for a, b in zip(spans, spans[1:]):
            out.append(run("mid", a[1], 1, max(0.0, b[0] - a[1])))
        out.append(run("right", spans[-1][1], 1, max(0.0, x0 + W - spans[-1][1])))
        return out

    walkup = bool(point) and point.get("kind") == "walkup"
    if walkup:
        warnings = [w for w in warnings if "double-loaded corridor" not in w]
        warnings.append(f"A walk-up: one stair of {point['stair_m'][0]:g} × {point['stair_m'][1]:g} m on the street side and no elevator, every home the plate's full depth "
                        + ("either side of the stair" if point["homes_per_floor"] == 2 else "beside the stair, one a floor")
                        + ", its door on the landing; no indoor amenity room and services of "
                        + f"{WALKUP_ASSUMPTIONS['walkup_services_m2'][0]:g} m² (placeholders for a building this small). Part 9 of the BC Building Code covers a residential "
                        + f"building of at most {WALKUP_MAX_STOREYS} storeys and {WALKUP_MAX_PLATE_M2:,.0f} m² of building area (bc.code_basis); one exit is taken to serve a floor "
                        + "of at most 150 m² with an occupant load of at most 60 (bcbc.exits, 3.4.2.1, a Part 3 figure). Part 9's own exit clauses (9.9.8) are not in the rules: "
                        + "whether one stair serves these floors is a placeholder to confirm against the code.")
    ends = bool(point) and point.get("kind") == "ends"
    if ends:
        how = {"scissor": "a scissor stair against the side, one of its two stairs opening onto each corridor, the elevator beside it opening onto both, and a link "
                          "between the corridors along the core's end, so every home reaches both stairs. A scissor stair at six storeys or fewer is taken where the "
                          "building is concrete or mass timber (contiguous stairs are not permitted in a 5 or 6 storey wood-frame building, VBBL 2014 3.4.1.2.(3)); "
                          "the two stairs need a smoke-tight fire separation between them with no openings",
               "single": "one exit stair at the middle of the width with the elevator beside it, both opening onto both corridors: one exit, taken under the "
                         f"single-exit allowance for a building of at most {STAIR_ASSUMPTIONS['single_exit_max_storeys'][0]} storeys and "
                         f"{STAIR_ASSUMPTIONS['single_exit_max_homes_per_floor'][0]} homes a floor, placeholders to confirm against the code in force",
               "two": "an exit stair at each side of the plate, each opening onto both corridors, the elevator beside one"}.get(point.get("stairs") or "two")
        warnings.append(f"The plate is {W:g} m wide and {D:g} m deep, too narrow for a corridor with homes on both sides: the homes stand across its width at the street end and "
                        f"at the lane end, {point['unit_depth_m']:.1f} m deep, where the windows are, each row on a corridor along its inner face. Between the two "
                        f"corridors, {how}. What is left there has no window wall: the services on the ground floor, storage lockers above. Where the stairs "
                        "discharge at grade, and whether the middle wants a light well, are the architect's to draw.")
    floors: list[dict] = []
    for lv in range(storeys):
        if walkup or ends:
            # the walk-up: the stair and its landing stand in the same place on every floor, the homes beside them
            floors.append({"level": lv, "name": "Ground floor" if lv == 0 else f"Level {lv + 1}", "z": _floor_z(option, lv, f2f),
                           "zones": [dict(z) for z in point["zones"]], "runs": [dict(r) for r in point["runs"]], "spare_m2": 0.0})
            continue
        if point:
            # the point tower: its core, the ring round it, and the four strips of homes round that
            zones = [dict(point["core"]), *(dict(z) for z in point["ring"])]
            runs = [dict(r) for r in point["runs"]]
            floors.append({"level": lv, "name": "Ground floor" if lv == 0 else f"Level {lv + 1}", "z": _floor_z(option, lv, f2f), "zones": zones, "runs": runs, "spare_m2": 0.0})
            continue
        zones = [{"block": "core", "label": BLOCK_LABEL["core"], "x": round(c["x"], 2), "y": round(c["y"], 2), "w": round(c["w"], 2), "d": round(c["d"], 2), "area_m2": round(c["w"] * c["d"], 1),
                  **({"stairs": c["stairs"]} if c.get("stairs") in ("scissor", "none", "beside") else {}), **({"lift": c["lift"]} if c.get("lift") else {}),
                  **({"label": "Elevator, shafts"} if c.get("stairs") == "none" else {"label": "Stair and elevator" if _lifts_drawn(c) <= 1 else "Stair and elevators"}
                     if c.get("stairs") == "beside" else {}), **({"toward": "lane"} if c.get("toward") else {})} for c in cores]
        zones.append({"block": "corridor", "label": "Corridor", "x": round(x0, 2), "y": round(corr_y, 2), "w": round(W, 2), "d": corr, "area_m2": round(W * corr, 1), "through": "core"})
        # the runs a floor offers: on the street side, then (a double-loaded plate) on the lane side
        runs = band_runs("front", y0)
        if double:
            runs += band_runs("rear", corr_y + corr)
        floors.append({"level": lv, "name": "Ground floor" if lv == 0 else f"Level {lv + 1}", "z": _floor_z(option, lv, f2f), "zones": zones, "runs": runs, "spare_m2": 0.0})

    min_room, _ = LAYOUT_ASSUMPTIONS["min_room_width_m"]
    trimmed: list[tuple[str, float]] = []

    def place(floor: dict, block: str, label: str, area: float, prefer: list[tuple[str, str]], extra: dict | None = None, at: str | None = None, whole: float | None = None) -> float:
        """Put `area` of a block into the floor's runs, preferring the named (side, end) runs; returns what did not fit.
        `at`: "street", "lane", or an end of this frame ("x0", "x1"). Where it is an end of the strips (the street or the
        lane with the corridor across the plate, the lane at an end of the corridor along the street), the runs that reach
        that end are taken first and the room is put at that end of them; a strip's face is the `prefer` list's to find."""
        left = area
        order = [r for p in prefer for r in floor["runs"] if (r["side"], r["end"]) == p] + [r for r in floor["runs"] if (r["side"], r["end"]) not in prefer]
        ends: dict[int, bool] = {}       # id(run) -> whether the room goes at the run's far end
        end = {"street": street_end, "lane": lane_end}.get(at, at) if at else None
        if end in ("x0", "x1") and not point:
            def reach(r: dict) -> bool | None:
                lo = r["edge"] if r["dir"] > 0 else r["edge"] - r["len"]
                hi = r["edge"] + r["len"] if r["dir"] > 0 else r["edge"]
                if end == "x0" and abs(lo - x0) < 0.05:
                    return r["dir"] < 0          # filled toward that end: its far end; filled from it: its near end
                if end == "x1" and abs(hi - (x0 + W)) < 0.05:
                    return r["dir"] > 0
                return None
            # in the floor's order (the street's strip first), as before; where the architect set the lane, in the order
            # preferred, so the services take the strip away from the street
            near = [r for r in (order if lane is not None else floor["runs"]) if reach(r) is not None]
            ends = {id(r): bool(reach(r)) for r in near}
            order = near + [r for r in order if id(r) not in ends]
        elif at == "lane" and across and lane is not None and end in ("y0", "y1"):
            # the corridor across the plate, the lane along a strip: the room along the lane's strip, as far from the
            # street (x0) as the strip has room, so it stands behind the core rather than by the entry
            lane_strip = "front" if end == "y0" else "rear"
            order = sorted(order, key=lambda r: (r["side"] != lane_strip, -r["edge"]))
        for r in order:
            if left <= 0.05:
                break
            if r["left"] <= 0.05:
                continue
            width = min(r["left"], q(left / r["depth"])) if r["depth"] else 0
            if width <= 0.05:
                continue
            # the tail of a room that already has its main piece is not drawn as a sliver in another run (23 Nov 2026:
            # an amenity room 0.86 m wide): the room is that much smaller, and the warning says by how much
            if left < (whole or area) - 0.05 and width < min_room and block in ("amenity", "services", "design_space"):
                trimmed.append((label, round(left, 1)))
                left = 0.0
                break
            # nor is its first piece a sliver at the end of a full run (9 Dec 2026: a mixed-use ground floor left an
            # amenity 0.09 m wide there, the rest of it upstairs): the room looks for a run with room for it
            if width < min_room and width < q(left / r["depth"]) - 0.05 and block in ("amenity", "services", "design_space"):
                continue
            far = ends.get(id(r), False)
            x, y, w, d = _far_rect(r, width) if far else _run_rect(r, width)
            z = {"block": block, "label": label, "x": round(x, 2), "y": round(y, 2), "w": round(w, 2), "d": round(d, 2), "area_m2": round(width * r["depth"], 1), "side": r["side"]}
            if extra:
                z.update(extra)
            floor["zones"].append(z)
            if far:
                r["far"] = r.get("far", 0.0) + width
            r["left"] -= width
            left -= width * r["depth"]
        return max(0.0, left)

    shortfall: list[dict] = []
    by_key = {b["key"]: b for b in prog["blocks"]}
    ground = floors[0]
    # the entry: a lobby on the street side of the ground floor (23 Nov 2026: a building with a shop across its whole
    # front had no way in, and the entry arrow pointed into the shop). Not in a walk-up, whose stair is its entry.
    lobby_m2, _ = LAYOUT_ASSUMPTIONS["lobby_m2"]
    # a lane at an end of the corridor along the street: the entry at the street's other end, the lane's end left to the
    # services
    lobby_at = {"x0": "x1", "x1": "x0"}.get(lane_end, "street") if (lane is not None and not across) else "street"
    if not walkup and prog["units_total"] and (strip or point) and not prog.get("no_lobby"):
        place(ground, "design_space", "Lobby (entry)", lobby_m2, [("front", "left"), ("front", "right")], {"entry": True}, at=lobby_at)
    # a brief's space that belongs beside the entry (a staffed desk) comes straight after the lobby, so it stands by it
    for b in [b for b in prog["blocks"] if b["key"] == "other" and b.get("next_to") == "entry"]:
        rest = place(ground, "other", b["label"], b["area_m2"], [("front", "left"), ("front", "right")], at="street")
        if rest > 0.05:
            shortfall.append({"block": "other", "label": b["label"], "area_m2": round(rest, 1)})
    # the ground floor's other uses, by their rules; the services against the lane where the architect set where it runs
    # (a point tower's strips are named by the side they face, so its lane strip is the lane's side)
    serv_prefer = [("rear", "left"), ("rear", "right"), ("rear", "mid")]
    if ends:
        serv_prefer = [("front", "inner")] + serv_prefer    # the room with no window wall, before a strip of homes
    elif lane is not None and not walkup:
        serv_prefer = ({"left": [("left", "mid")], "right": [("right", "mid")]}.get(lane, []) + serv_prefer if point else
                       {"y0": [("front", "right"), ("front", "mid"), ("front", "left")], "x0": [("rear", "left"), ("front", "left"), ("rear", "mid")],
                        # across the plate the street is at x0, so along the lane's strip the services keep away from it
                        **({"y1": [("rear", "right"), ("rear", "mid"), ("rear", "left")]} if across else {}),
                        "x1": [("rear", "right"), ("front", "right"), ("rear", "mid")]}.get(lane_end, serv_prefer))
    uses = [("non_residential", [("front", "left"), ("front", "right")]), ("amenity", [("front", "right"), ("front", "left")]), ("services", serv_prefer)]
    if ends or (lane is not None and lane_end in ("x0", "x1") and not (point or walkup)):
        uses = uses[-1:] + uses[:-1]      # the lane's end of the strips first, before the street's rooms fill it
    for key, prefer in uses:
        b = by_key.get(key)
        if not b:
            continue
        rest = b["area_m2"]
        # a ground floor that is full spills upward, and the check will say so; except the services, which go below
        # grade with the parking instead of onto a floor of homes (23 Nov 2026: bicycle storage on level 2)
        for fl in (floors[:1] if key == "services" else floors):
            # the amenity beside the entry, which a lane at an end of the corridor sends to the street's other end
            rest = place(fl, key, b["label"], rest, prefer, at={"services": "lane", "amenity": lobby_at}.get(key, "street"), whole=b["area_m2"])
            if rest <= 0.05:
                break
        if rest > 0.05 and key == "services":
            warnings.append(f"{rest:,.0f} m² of the services and bicycle storage do not fit on the ground floor; they are taken below grade with the parking, which is not on the plates.")
        elif rest > 0.05:
            shortfall.append({"block": key, "label": b["label"], "area_m2": round(rest, 1)})
    # the architect's own programs go on the ground floor facing the street, like the non-residential space
    for b in [b for b in prog["blocks"] if b["key"] == "other" and b.get("next_to") != "entry"]:
        rest = b["area_m2"]
        for fl in (floors[1:] + floors[:1] if b.get("where") == "upper" and len(floors) > 1 else floors):
            rest = place(fl, "other", b["label"], rest, [("front", "left"), ("front", "right")], at="street")
            if rest <= 0.05:
                break
        if rest > 0.05:
            shortfall.append({"block": "other", "label": b["label"], "area_m2": round(rest, 1)})

    # units: each one whole, in the first run with room for it, family units lowest and studios highest; the
    # accessible ones are the first placed, so they sit nearest the core on the lowest residential floor
    def unit_width(b: dict, depth: float, side: float = 0.0, faces: int = 1) -> float:
        """How long a unit runs along a strip of this depth: its gross area over the depth; on a grid the nearest
        whole number of modules, as long as that keeps it at or over the BC Housing minimum with its partitions,
        otherwise the next module up. Never shorter than the window wall its living room and bedrooms need (8 Dec 2026),
        less what a corner's side gives (`side`, the strip's depth) and shared by the strip's faces (`faces`: 2 for a
        home through from the street side to the lane side)."""
        width = b["gross_m2_each"] / depth
        # never narrower than the home's minimum width, nor so narrow that it is more than UNIT_DEPTH_RATIO_MAX times
        # as deep as it is wide (declared placeholders; 23 Nov 2026: on a 12 m strip a studio came out 3.2 m wide)
        # A walk-up's homes run the plate's full depth, lit at both ends: a different home, not held to these. A stepped
        # top's homes round the stair from below (`_landing_geometries`) are the building's homes, and are held to them.
        window = max(0.0, float(b.get("window_m") or 0) - side) / max(1, faces)
        base = float(b.get("base_width_m") if b.get("base_width_m") is not None else (b.get("min_width_m") or 0))
        least = max(window, 0.0 if (walkup and point.get("layout") != "through") else max(base, depth / UNIT_DEPTH_RATIO_MAX))
        if mod:
            near = max(1, round(width / mod)) * mod
            width = near if near * depth + 0.5 >= b["min_gross_m2_each"] and near + 1e-6 >= least else q(max(width, least))
        else:
            width = max(width, least)
        return width

    def snap_back(r: dict, off: float) -> float:
        """An offset along a run moved back toward the run's start to the nearest module line: a smaller home in a far
        corner's bay on a grid keeps its inner wall on the module."""
        if not mod or r["axis"] != "x":
            return off
        p = r["edge"] + r["dir"] * off
        k = (p - x0) / mod
        snapped = x0 + (math.floor(k + 1e-6) if r["dir"] > 0 else math.ceil(k - 1e-6)) * mod
        return (snapped - r["edge"]) * r["dir"]

    def faces_of(r: dict) -> int:
        """How many faces of the plate a run's strip has windows on: its outer face, and the other too where the strip
        runs through from one side of the plate to the other (a walk-up's homes, lit at both ends)."""
        if r["axis"] == "x":
            lo, hi = abs(r["at"] - y0) < 0.05 and "front" not in shut, abs(r["at"] + r["depth"] - (y0 + D)) < 0.05 and "rear" not in shut
        else:
            lo, hi = abs(r["at"] - x0) < 0.05 and "left" not in shut, abs(r["at"] + r["depth"] - (x0 + W)) < 0.05 and "right" not in shut
        return max(1, int(lo) + int(hi))

    def ends_open(r: dict) -> tuple[bool, bool]:
        """Whether a run's near end (where it is filled from now) and its far end stand on an open side of the plate: a
        home there has the plate's side as a second window wall, as deep as the strip (a corner)."""
        if r["axis"] == "x":
            lo, hi, lo_s, hi_s = x0, x0 + W, "left", "right"
        else:
            lo, hi, lo_s, hi_s = y0, y0 + D, "front", "rear"
        def open_at(p: float) -> bool:
            # on a grid, a side of the plate off the module is no corner: a home there could not keep both walls on it
            if mod and r["axis"] == "x" and abs((p - x0) / mod - round((p - x0) / mod)) > 1e-4:
                return False
            return (abs(p - lo) < 0.05 and lo_s not in shut) or (abs(p - hi) < 0.05 and hi_s not in shut)
        near = r["edge"] + r["dir"] * (r["len"] - r["left"] - r.get("far", 0.0))
        far = r["edge"] + r["dir"] * (r["len"] - r.get("far", 0.0))
        return open_at(near), open_at(far)

    def corner_gain(b: dict, r: dict) -> tuple[float, float]:
        """How much shorter a home is at a corner of this run than inside it, and its length there."""
        fc = faces_of(r)
        at_corner = unit_width(b, r["depth"], r["depth"], fc)
        return unit_width(b, r["depth"], 0.0, fc) - at_corner, at_corner

    # A leftover no home fits in is the homes' beside it (1 Dec 2026, from an architect's run: 398 m² of spare floor
    # beside 14 homes that "did not fit", every piece of it narrower than a studio). `narrowest`: the least length of a
    # strip this deep any home of the program takes; a leftover shorter than that, and no more than SLACK_SHARE_MAX of
    # the homes it would join, goes to them, each a little larger than its brief. Not on a grid, whose modules stand.
    def narrowest(depth: float) -> float:
        ws = [unit_width(by_key[k], depth) for k in UNIT_KEYS if k in by_key]
        return min(ws) if ws and not mod and depth > 0 else 0.0

    def place_unit(key: str, b: dict, flagged: bool) -> bool:
        for fl in floors:
            runs = sorted(fl["runs"], key=lambda r: (r["side"] != "front", r["end"] != "left"))
            # a home that needs less length at a corner (its rooms want more window wall than one face gives) takes a
            # free corner of the floor first, the plate's side its second window wall (8 Dec 2026); then the first run
            # with room, as before
            for corner in (True, False):
                for r in runs:
                    if r["depth"] <= 0:
                        continue
                    # a walk-up's run holds the one home whose door is on the landing
                    if r.get("max_units") is not None and r.get("units", 0) >= r["max_units"]:
                        continue
                    far = False
                    if corner:
                        near_open, far_open = ends_open(r)
                        gain, width = corner_gain(b, r)
                        if gain <= 0.05 or not (near_open or far_open):
                            continue
                        far = far_open
                    else:
                        width = unit_width(b, r["depth"], 0.0, faces_of(r))   # a point tower's strips differ in depth, so per run
                    if r["left"] + 1e-9 < width:
                        continue
                    x, y, w, d = _far_rect(r, width) if far else _run_rect(r, width)
                    fl["zones"].append({"block": key, "label": UNIT_LABEL[key], "x": round(x, 2), "y": round(y, 2), "w": round(w, 2), "d": round(d, 2),
                                        "area_m2": round(width * r["depth"], 1), "side": r["side"], "unit": key, "accessible": flagged,
                                        "_run": next(i for i, q in enumerate(fl["runs"]) if q is r), **({"_far": True} if far else {})})
                    if far:
                        r["far"] = r.get("far", 0.0) + width
                    r["left"] -= width
                    r["units"] = r.get("units", 0) + 1
                    return True
        return False

    for label, m2 in trimmed:
        warnings.append(f"{label}: {m2:g} m² less than its brief, a leftover too narrow to be a room ({min_room:g} m).")

    def by_floor() -> list[dict]:
        """The homes placed floor by floor, each whole in the first run with room: family homes lowest, studios highest
        (the arrangement of 3 Nov 2026). Returns the homes that did not fit, as shortfall rows."""
        short: list[dict] = []
        accessible_left = int(prog.get("accessible_units", option.get("accessible_units")) or 0)
        for key in UNIT_KEYS:
            b = by_key.get(key)
            if not b or not (strip or point):
                continue
            for _ in range(b["count"]):
                flagged = accessible_left > 0
                if place_unit(key, b, flagged):
                    if flagged:
                        accessible_left -= 1
                    continue
                sf = next((s for s in short if s["block"] == key), None)
                if sf:
                    sf["units"] += 1
                    sf["area_m2"] = round(sf["area_m2"] + b["gross_m2_each"], 1)
                else:
                    short.append({"block": key, "label": UNIT_LABEL[key], "units": 1, "area_m2": b["gross_m2_each"]})
        return short

    def in_bays() -> list[dict]:
        """The homes stacked in bays (23 Nov 2026, from an architect's test: three-bedrooms under two-bedrooms under
        one-bedrooms put no party wall or wet wall over another). Floors that offer the same runs share one plan: its
        slots are filled in the program's proportions, largest homes first, and the same home type stands in the same
        slot on every floor above. Where the program runs out of a type before the top, the slot takes a smaller home
        that fits, its near wall on the same line, or stays spare. Homes still left are placed wherever room remains."""
        left = {k: (by_key[k]["count"] if k in by_key else 0) for k in UNIT_KEYS}
        if not (strip or point) or not sum(left.values()):
            return []
        accessible_left = int(prog.get("accessible_units", option.get("accessible_units")) or 0)
        order = lambda fl: sorted(range(len(fl["runs"])), key=lambda i: (fl["runs"][i]["side"] != "front", fl["runs"][i]["end"] != "left"))
        sig = lambda fl: tuple((r["side"], r["end"], r["axis"], round(r["left"], 2), round(r.get("far", 0.0), 2), round(r["depth"], 2)) for r in fl["runs"])
        groups: list[list[dict]] = []
        for fl in floors:
            if groups and sig(groups[-1][0]) == sig(fl):
                groups[-1].append(fl)
            else:
                groups.append([fl])
        floors_left = len(floors)
        for group in groups:
            first = group[0]
            # the plan of this group of floors: per run, the slots [(home type, offset from where the run starts filling,
            # width, corner: "near" or "far" where the slot stands on an open side of the plate, else None)]
            plan: list[tuple[int, str, float, float, str | None]] = []
            count = {k: 0 for k in UNIT_KEYS}
            owed = lambda k: left[k] / floors_left - count[k] > 1e-9      # noqa: E731
            for i in order(first):
                r = first["runs"][i]
                if r["depth"] <= 0 or r.get("max_units") == 0:
                    continue
                start = at = r["len"] - r["left"] - r.get("far", 0.0)
                room = r["left"]
                fc = faces_of(r)
                # the run's ends on an open side of the plate are corners (8 Dec 2026): the home type still owed that is
                # shortest there against its length inside the run (its rooms want more window wall than one face gives:
                # the family homes) takes each, the far end first, so a family home has the plate's side for its windows
                near_open, far_open = ends_open(r)
                for end in [e for e, o in (("far", far_open), ("near", near_open)) if o]:
                    gains = [(corner_gain(by_key[k], r), k) for k in UNIT_KEYS if owed(k)]
                    # (a family home before any other, 9 Dec 2026: with a stair at each end of the lane's strip a floor has two
                    # corners where it had four, and the two-bedrooms took them ahead of the three-bedrooms)
                    pick = max(((k in FAMILY_KEYS, g, -UNIT_KEYS.index(k), k, w) for (g, w), k in gains if g > 0.05 and w <= room + 1e-9), default=None)
                    if pick is None:
                        continue
                    k, w = pick[3], pick[4]
                    plan.append((i, k, at + room - w if end == "far" else at, w, end))
                    count[k] += 1
                    room -= w
                    if end == "near":
                        at += w
                while True:
                    # the home type the floors still owe most of, a floor, that fits what is left of the run
                    want = [(left[k] / floors_left - count[k], -UNIT_KEYS.index(k), k) for k in UNIT_KEYS
                            if owed(k) and unit_width(by_key[k], r["depth"], 0.0, fc) <= room + 1e-9]
                    if not want:
                        break
                    # the largest of them first: where the plates run short, it is the small homes that go without a
                    # bay, as when the homes were placed floor by floor, never the family homes
                    k = min(want, key=lambda t: UNIT_KEYS.index(t[2]))[2]
                    w = unit_width(by_key[k], r["depth"], 0.0, fc)
                    plan.append((i, k, at, w, None))
                    count[k] += 1
                    at, room = at + w, room - w
                # what is left of the run, too short for any home: the bays share it, on every floor of the group alike,
                # laid end to end from where the run starts (a corner's bay keeps its corner)
                mine = sorted((n for n, s in enumerate(plan) if s[0] == i), key=lambda n: plan[n][2])
                span = sum(plan[n][3] for n in mine)
                if mine and 0.05 < room < narrowest(r["depth"]) and room <= SLACK_SHARE_MAX * span:
                    f, pos = (span + room) / span, start
                    for n in mine:
                        _, k, _, w, c = plan[n]
                        plan[n] = (i, k, pos, w * f, c)
                        pos += w * f
            for fl in group:
                for bay, (i, k, at, w, c) in enumerate(plan):
                    r = fl["runs"][i]
                    side_m, fc = (r["depth"] if c else 0.0), faces_of(r)
                    key = k if left[k] > 0 else next((s for s in UNIT_KEYS if left[s] > 0 and unit_width(by_key[s], r["depth"], side_m, fc) <= w + 1e-9), None)
                    if key is None:
                        continue      # nothing left that fits this bay on this floor: it stays spare
                    uw = brief_w = unit_width(by_key[key], r["depth"], side_m, fc)
                    if w - uw < narrowest(r["depth"]) and w - uw <= SLACK_SHARE_MAX * uw:
                        uw = w        # the home takes its bay: what is over is too short to be a home of its own
                    # a smaller home in a corner's bay stands at the corner, what is over on the inner side (on a grid its
                    # inner wall on the module)
                    off = at + (w - uw) if c == "far" else at
                    if c == "far" and mod:
                        off = max(at, snap_back(r, off))
                        uw = at + w - off
                    s = r["edge"] + r["dir"] * off + (0 if r["dir"] > 0 else -uw)
                    # both walls rounded, so a bay meets its neighbour on the same line (a shared leftover makes widths
                    # with more decimals than the plan keeps)
                    s, e = round(s, 2), round(s + uw, 2)
                    x, y, zw, zd = (s, r["at"], e - s, r["depth"]) if r["axis"] == "x" else (r["at"], s, r["depth"], e - s)
                    flagged = accessible_left > 0
                    fl["zones"].append({"block": key, "label": UNIT_LABEL[key], "x": round(x, 2), "y": round(y, 2), "w": round(zw, 2), "d": round(zd, 2),
                                        "area_m2": round(uw * r["depth"], 1), "side": r["side"], "unit": key, "accessible": flagged, "bay": f"{i}.{bay}", "_run": i,
                                        **({"_grown": True} if uw > brief_w * (1 + SLACK_SAID) else {})})
                    if flagged:
                        accessible_left -= 1
                    left[key] -= 1
                    if uw < w - 0.3:      # a smaller home in a larger bay: the rest of the bay is spare, drawn so
                        g0 = at if c == "far" else at + uw
                        gs = r["edge"] + r["dir"] * g0 + (0 if r["dir"] > 0 else -(w - uw))
                        gx, gy, gw, gd = (gs, r["at"], w - uw, r["depth"]) if r["axis"] == "x" else (r["at"], gs, r["depth"], w - uw)
                        fl["zones"].append({"block": "spare", "label": "Spare", "x": round(gx, 2), "y": round(gy, 2), "w": round(gw, 2), "d": round(gd, 2),
                                            "area_m2": round((w - uw) * r["depth"], 1), "side": r["side"]})
                        fl["gap_m2"] = fl.get("gap_m2", 0.0) + (w - uw) * r["depth"]
                # a run with a corner's bay at its far end: what the bays between leave short of it is spare, drawn so
                for i in {j for j, *_ in plan}:
                    r = fl["runs"][i]
                    spans = sorted((at, at + w) for j, _, at, w, _ in plan if j == i)
                    for (_, a1), (b0, _) in zip(spans, spans[1:]):
                        if b0 - a1 > 0.3:
                            gs = r["edge"] + r["dir"] * a1 + (0 if r["dir"] > 0 else -(b0 - a1))
                            gx, gy, gw, gd = (gs, r["at"], b0 - a1, r["depth"]) if r["axis"] == "x" else (r["at"], gs, r["depth"], b0 - a1)
                            fl["zones"].append({"block": "spare", "label": "Spare", "x": round(gx, 2), "y": round(gy, 2), "w": round(gw, 2), "d": round(gd, 2),
                                                "area_m2": round((b0 - a1) * r["depth"], 1), "side": r["side"]})
                            fl["gap_m2"] = fl.get("gap_m2", 0.0) + (b0 - a1) * r["depth"]
                # what a run has left is what lies past its last bay, used or not, so the bays above stay aligned
                last = {i: max(at + w for j, _, at, w, _ in plan if j == i) for i in {j for j, *_ in plan}}
                for i, end in last.items():
                    fl["runs"][i]["left"] = max(0.0, fl["runs"][i]["len"] - end - fl["runs"][i].get("far", 0.0))
                    fl["runs"][i]["units"] = sum(1 for j, *_ in plan if j == i)
                floors_left -= 1
        # the homes the bays did not take go wherever a run still has room, as before; the rest did not fit
        short: list[dict] = []
        for key in UNIT_KEYS:
            for _ in range(left[key]):
                flagged = accessible_left > 0
                if place_unit(key, by_key[key], flagged):
                    if flagged:
                        accessible_left -= 1
                    continue
                sf = next((s for s in short if s["block"] == key), None)
                if sf:
                    sf["units"] += 1
                    sf["area_m2"] = round(sf["area_m2"] + by_key[key]["gross_m2_each"], 1)
                else:
                    short.append({"block": key, "label": UNIT_LABEL[key], "units": 1, "area_m2": by_key[key]["gross_m2_each"]})
        return short

    # Both arrangements are laid out on the same floors. The bays are kept unless they cost more than a home or 2% of
    # the program, whichever is more: walls and wet walls that line up are worth a home at a first layout, and the
    # warning says what the other arrangement would hold. The plate says which it is.
    import copy
    stacking = "by floor"
    if walkup:
        shortfall += by_floor()
    else:
        before = copy.deepcopy(floors)
        short_floor = by_floor()
        placed_floor = sum(1 for fl in floors for z in fl["zones"] if z.get("unit"))
        result_floor = floors
        floors = before
        short_bays = in_bays()
        placed_bays = sum(1 for fl in floors for z in fl["zones"] if z.get("unit"))
        if placed_bays >= placed_floor - max(1, round(0.02 * prog["units_total"])):
            shortfall += short_bays
            stacking = "bays"
            if placed_bays < placed_floor:
                warnings.append(f"The homes are stacked in bays, the same type above the same type; placed floor by floor with nothing lined up, the plates would hold {placed_floor} homes against {placed_bays}.")
        else:
            floors = result_floor
            shortfall += short_floor
            warnings.append(f"The homes are placed floor by floor, not stacked in bays: stacked, the plates held {placed_bays} homes against {placed_floor}.")

    # the homes placed one by one (floor by floor, or after the bays) take a leftover too short for any home, as the
    # bays took theirs: each longer along its strip by its share, the ones past it moved along
    grown = 0
    for fl in floors:
        for i, r in enumerate(fl["runs"]):
            # a home at the run's far corner keeps its corner; the homes filled from the near end share the leftover
            us = [z for z in fl["zones"] if z.get("_run") == i and not z.get("bay") and not z.get("_far")]
            ax, sz = ("x", "w") if r["axis"] == "x" else ("y", "d")
            span = sum(z[sz] for z in us)
            # (a walk-up's one home a run keeps its size; a stepped top's home round the stair from below takes the rest)
            capped = r.get("max_units") is not None and not (walkup and point.get("layout") == "through")
            if not us or capped or not (0.05 < r["left"] < narrowest(r["depth"])) or r["left"] > SLACK_SHARE_MAX * span:
                continue
            off = lambda z: (z[ax] - r["edge"]) if r["dir"] > 0 else (r["edge"] - z[ax] - z[sz])
            f, moved = r["left"] / span, 0.0
            for z in sorted(us, key=off):
                o, w0 = off(z) + moved, z[sz]
                w1 = w0 * (1 + f)
                moved += w1 - w0
                z[sz] = round(w1, 2)
                z[ax] = round(r["edge"] + o if r["dir"] > 0 else r["edge"] - o - w1, 2)
                z["area_m2"] = round(w1 * r["depth"], 1)
            r["left"] = 0.0
            grown += len(us) if f > SLACK_SAID else 0
        for z in fl["zones"]:
            z.pop("_run", None)
            z.pop("_far", None)
            grown += 1 if z.pop("_grown", False) else 0
    if grown:
        warnings.append(f"{grown} home{'s are' if grown != 1 else ' is'} drawn more than {SLACK_SAID:.0%} larger than {'their' if grown != 1 else 'its'} brief: what was left of a strip beside "
                        f"{'them' if grown != 1 else 'it'} was too short to be a home of its own, so {'they take' if grown != 1 else 'it takes'} it rather than leave it spare. "
                        "Whether a larger home or a different mix belongs there is the architect's to say.")

    # what is left on each floor is spare, drawn white
    for fl in floors:
        spare = fl.pop("gap_m2", 0.0)
        for r in fl["runs"]:
            if r["left"] > 0.3:
                x, y, w, d = _run_rect(r, r["left"])
                side = r["side"] if r["side"] in ("front", "rear") else ("front" if y + d / 2 < y0 + D / 2 else "rear")
                if r.get("room") == "storage":
                    # a room with no window wall between the stairs (`_ends_geometry`): storage lockers, never spare
                    fl["zones"].append({"block": "services", "label": r.get("label", "Storage lockers"), "x": round(x, 2), "y": round(y, 2), "w": round(w, 2), "d": round(d, 2),
                                        "area_m2": round(r["left"] * r["depth"], 1), "side": side, "storage": True})
                    continue
                fl["zones"].append({"block": "spare", "label": r.get("label", "Spare"), "x": round(x, 2), "y": round(y, 2), "w": round(w, 2), "d": round(d, 2), "area_m2": round(r["left"] * r["depth"], 1),
                                    "side": side})
                spare += r["left"] * r["depth"]
        fl["spare_m2"] = round(spare, 1)
        del fl["runs"]
        _square_small_rooms(fl)

    # the spare floor a home fits in is homes (9 Dec 2026, Kai: "there should be no spare space. fill in spare space with
    # extra units"): a stretch of spare along a window wall, as deep as a home may be, on a corridor, takes the largest
    # home of the program that fits, then the next, and those take what is left too short for another. Each is marked
    # `extra`, a home the option does not enter: drawn and read for exits and daylight like any home, while the homes
    # placed, the program and the money stay the option's, and the notes say how many more the plates hold. Not in a
    # walk-up (one home a landing), nor where the architect says `layout.fill_spare` false.
    extra: dict[str, int] = {}
    if (option.get("layout") or {}).get("fill_spare", True) is not False and not walkup and any(k in by_key for k in UNIT_KEYS):
        # the option's own homes the plans could not place come first (a bay's gap is spare no run could offer them)
        owed = {s["block"]: int(s.get("units") or 0) for s in shortfall if s["block"] in UNIT_KEYS}
        owed_was = dict(owed)
        # a home's least length along its window wall, its depth ratio aside: its minimum width and its window wall
        least_of = lambda k: max(float(by_key[k].get("window_m") or 0),
                                 float(by_key[k]["base_width_m"] if by_key[k].get("base_width_m") is not None else (by_key[k].get("min_width_m") or 0)))
        for fl in floors:
            before = len(fl["zones"])
            got = _fill_spare(fl, x0, y0, W, D, shut, [k for k in UNIT_KEYS if k in by_key], lambda k, depth: unit_width(by_key[k], depth), narrowest, owed,
                              cap=STAIR_ASSUMPTIONS["single_exit_max_homes_per_floor"][0] if ends and point.get("stairs") == "single" else None,
                              least_of=None if mod else least_of)
            for k, n in got.items():
                extra[k] = extra.get(k, 0) + n
            # (a spare piece made storage lockers leaves as many zones as before: the spare is counted again whatever)
            if got or len(fl["zones"]) != before or any(owed[k] != owed_was[k] for k in owed) or any(z.get("storage") for z in fl["zones"]):
                fl["spare_m2"] = round(sum(float(z["area_m2"]) for z in fl["zones"] if z["block"] == "spare"), 1)
        for s in [s for s in shortfall if s["block"] in owed]:
            left_n = owed[s["block"]]
            if left_n <= 0:
                shortfall.remove(s)
            elif left_n != owed_was[s["block"]]:
                s["area_m2"] = round(float(s["area_m2"]) * left_n / owed_was[s["block"]], 1)
                s["units"] = left_n
    if extra:
        warnings.append(_extra_words(extra))
    # one exit stair holds a floor to its few homes: spare left on a full floor is the allowance's, not the plan's
    if ends and point.get("stairs") == "single":
        cap_n = STAIR_ASSUMPTIONS["single_exit_max_homes_per_floor"][0]
        held = [fl for fl in floors if fl["spare_m2"] > 0.5 and sum(1 for z in fl["zones"] if z.get("unit")) >= cap_n]
        if held:
            names = ", ".join(fl["name"].lower() if fl["level"] == 0 else fl["name"] for fl in held)
            warnings.append(f"One exit stair serves at most {cap_n} homes a floor here (the single-exit allowance, a placeholder): "
                            f"{sum(fl['spare_m2'] for fl in held):,.0f} m² on {names} is left spare with the floor full. Two stairs or a scissor stair would take more homes.")

    # every home on a corridor (9 Dec 2026, Kai: "every unit must be accesible with a corridor"): round a point tower's
    # ring a small home at a corner of the plate can stand short of the stub that serves the corner, so it changes
    # places with a longer home beside it (`_bring_to_corridor`); a home still without a door's width of wall on a
    # corridor is said, never drawn as if it had one
    cut_off = 0
    if not walkup:
        cut_off = sum(_bring_to_corridor(fl) for fl in floors)
        if cut_off:
            warnings.append(f"{cut_off} home{'s have' if cut_off != 1 else ' has'} no wall on a corridor to put a door in: "
                            f"{'they are' if cut_off != 1 else 'it is'} drawn where the floor had room, and the way to {'them' if cut_off != 1 else 'it'} is the architect's to draw.")

    # where the architect set the lane: each services room says whether it stands against it (the adjacency check reads
    # it), and the warnings say where the core and the services went
    if lane is not None and floors:
        touch = {"x0": lambda z: abs(z["x"] - x0) < 0.05, "x1": lambda z: abs(z["x"] + z["w"] - (x0 + W)) < 0.05,
                 "y0": lambda z: abs(z["y"] - y0) < 0.05, "y1": lambda z: abs(z["y"] + z["d"] - (y0 + D)) < 0.05}[lane_end]
        serv = [z for z in floors[0]["zones"] if z["block"] == "services"]
        for z in serv:
            z["lane"] = bool(touch(z))
        serv_words = ("the services stand against it on the ground floor" if serv and all(z["lane"] for z in serv)
                      else "the services could not all stand against it: the ground floor has no room left at that side" if serv else "no services room is on the ground floor")
        if not walkup:
            pulled = any(z.get("toward") == "lane" for z in floors[0]["zones"] if z["block"] == "core")
            core_words = ("" if point else (", and the core on the lane's side of the corridor" if lane_end in ("y0", "y1") and double
                                            else ", and the core moved toward it, as far as the exits allow" if pulled
                                            else "; the core stays where the exits need it, at the middle of the corridor"))
            warnings.append(f"The lane runs along the plate's {lane} side: {serv_words}{core_words}.")

    plate = {"x": round(x0, 2), "y": round(y0, 2), "width_m": round(W, 2), "depth_m": round(D, 2), "storeys": storeys, "floor_to_floor_m": f2f, "double_loaded": double, "unit_depth_m": round(strip, 2),
             "arrangement": "double" if double else "single", "stacking": stacking, **({"lane": lane} if lane is not None else {})}
    if walkup:
        plate.update(arrangement="walkup", double_loaded=False, unit_depth_m=round(D, 2), walkup={"layout": point["layout"], "stair_m": point["stair_m"],
                                                                                                 "homes_per_floor": point["homes_per_floor"]})
    elif ends:
        plate.update(arrangement="ends", double_loaded=False, unit_depth_m=round(point["unit_depth_m"], 2), middle_m=round(point["middle_m"], 2), stair_m=point["stair_m"],
                     stairs=point.get("stairs") or "two", **({"single_exit": True} if point.get("stairs") == "single" else {}))
    elif point:
        # the homes' depth in front of and behind the ring (`unit_depth_m`, as the editor's street strip reads it)
        # and beside it (`side_depth_m`)
        plate.update(arrangement="point", double_loaded=False, unit_depth_m=round(point["uy"], 2), side_depth_m=round(point["ux"], 2), core_m=point["core_m"])
    if grid:
        plate["grid"] = grid
    if cut_off:
        plate["homes_off_corridor"] = cut_off
    deep_max, _ = LAYOUT_ASSUMPTIONS["max_home_depth_m"]
    if not point and strip > deep_max + 0.05 and any(z.get("unit") for fl in floors for z in fl["zones"]):
        warnings.append(f"The homes are {strip:.1f} m deep from their window wall, deeper than the {deep_max:g} m daylight is taken to reach: a plate this deep wants a courtyard or a narrower bar, "
                        "and the homes counted here are not ones anyone would build.")
    if ground_extra(option, f2f):
        plate["ground_floor_m"] = round(f2f + ground_extra(option, f2f), 2)
    L = _assemble(site, option, ledger, massing, prog, plate, floors, shortfall, warnings, edited=False, geometry=[], turned=across)
    return _turn_back(L, option) if across else L


def _turn_back(L: dict, option: dict) -> dict:
    """A layout solved with the plate turned a quarter (`_solve`, `across`), put back in the plate's own frame: every
    zone's x and y swapped, each zone's side read again from where it stands (the street half of the plate is the
    front), the farthest unit's door and exit swapped, and the adjacency rules read back from the plan as it now
    stands. The exits were measured in the turned frame, where the corridor runs along x, and stand as measured."""
    p = L["plate"]
    p["x"], p["y"], p["width_m"], p["depth_m"] = p["y"], p["x"], p["depth_m"], p["width_m"]
    p.update(arrangement="cross", corridor="across")      # unit_depth_m stays: the homes' depth from their window wall, now measured across the plate
    mid = p["y"] + p["depth_m"] / 2
    for fl in L["floors"]:
        fl["zones"] = [_t(z) for z in fl["zones"]]
        for z in fl["zones"]:
            z["side"] = "front" if z["y"] + z["d"] / 2 < mid else "rear"
    for f in ((L.get("egress") or {}).get("floors") or []):
        u = f.get("farthest_unit")
        if u:
            u["x"], u["y"] = u["y"], u["x"]
            u["door"], u["exit"] = [u["door"][1], u["door"][0]], [u["exit"][1], u["exit"][0]]
    prog = {"blocks": L["program"], "units_total": L["units_total"]}
    L["adjacencies"] = [_check(rule, L["floors"], prog, L["shortfall"]) for rule in adjacencies_for(option)]
    L["warnings"].insert(0, f"The corridor runs across the plate, from the street to the lane: the plate is {p['depth_m']:g} m deep and {p['width_m']:g} m wide, and a corridor "
                            "run back from the street places more homes, or as many with better exits, than one along the street.")
    return L


def blank_sides(site: dict, massing: dict) -> list[str]:
    """The sides of the plate ("left", "right", "rear") that take no windows (1 Dec 2026: the daylight check read a
    side lot line as a window wall, so a plan with its homes in strips against the party walls was never flagged). A
    side is blank where every face of the proposed mass on it looks at a lot line with a neighbour beyond (`fire.read`:
    said, or assumed where nothing says a street or the lane runs there) and stands nearer to it than `blank_wall_m`,
    a declared placeholder. Never the front; none for a mass turned on its lot, whose sides are not the lot's. Pure."""
    from . import fire
    pm = next((x for x in (massing or {}).get("masses") or [] if x.get("name") == "proposed"), None) or {}
    if abs(float(pm.get("angle_deg") or 0.0)) > 1e-9:
        return []
    try:
        fr = fire.read(site or {}, massing)
    except (TypeError, ValueError, KeyError):
        fr = None
    least, _ = LAYOUT_ASSUMPTIONS["blank_wall_m"]
    out = []
    for side in ("left", "right", "rear"):
        fs = [f for f in (fr or {}).get("faces") or [] if f["face"] == side]
        if fs and all(f["runs_along"] == "neighbour" and f["to_lot_line_m"] < least - 1e-6 for f in fs):
            out.append(side)
    return out


def _assemble(site, option, ledger, massing, prog, plate, floors, shortfall, warnings, edited, geometry, turned: bool = False) -> dict[str, Any]:
    """The layout record both paths return: the rules read back from the zones, the totals, the log. `turned`: the
    plate is laid out turned a quarter (`_solve`, `across`), so its blank sides are read in that frame."""
    net_corridors(floors)
    blank = blank_sides(site, massing)
    if blank:
        plate["blank_sides"] = blank
    # in the turned frame the lot's left is this frame's front, its right the rear, its rear the right
    blank_here = [{"left": "front", "right": "rear", "rear": "right"}[s] for s in blank] if turned else blank
    checks =[_check(rule, floors, prog, shortfall) for rule in adjacencies_for(option)]
    # the homes the option enters, placed; the homes drawn in spare floor past them are `extra` (`_fill_spare`)
    placed_units = sum(1 for fl in floors for z in fl["zones"] if z.get("unit") and not z.get("extra"))
    extra_units = sum(1 for fl in floors for z in fl["zones"] if z.get("unit") and z.get("extra"))
    gross_plates = round(plate["width_m"] * plate["depth_m"] * plate["storeys"], 1)
    fsr_rule = _find(ledger["results"], check="district_outright_fsr")
    h_rule = _find(ledger["results"], check="district_outright_height")
    outright = {"fsr": (fsr_rule or {}).get("values", {}).get("max_fsr_outright"), "height_m": (h_rule or {}).get("values", {}).get("max_height_m_outright"),
                "rule_ids": [r["rule_id"] for r in (fsr_rule, h_rule) if r]}
    used = round(sum(z["area_m2"] for fl in floors for z in fl["zones"] if z["block"] not in ("spare", "void")), 1)
    cut = round(sum(z["area_m2"] for fl in floors for z in fl["zones"] if z["block"] == "void"), 1)
    light = daylight(floors, plate, blank=blank_here)
    if light["status"] != "pass":
        warnings = list(warnings) + [light["note"]]
    shape = proportions(floors, plate, blank=blank_here)
    if shape["status"] != "pass":
        warnings = list(warnings) + [shape["note"]]
    exits_rule = _find(ledger["results"], rule_id=EGRESS_RULE)
    sprk = option.get("sprinklered")
    if sprk is None:
        sprk = (option.get("layout") or {}).get("sprinklered")
    eg = None
    if exits_rule and exits_rule.get("version_effective_from") and exits_rule.get("values"):
        eg = egress(floors, plate, prog, exits_rule["values"], SPRINKLERED_DEFAULT if sprk is None else bool(sprk))
        eg["sprinklered_is_placeholder"] = sprk is None
    turned = next((x.get("angle_deg") for x in massing["masses"] if x["name"] == "proposed"), None)
    if turned:
        plate["angle_deg"] = turned   # the mass is turned on the lot; the plate and its blocks are drawn in the plate's own frame
    plate.setdefault("building_type", building_type(option))
    L = {
        "site_id": site.get("id"), "option_id": option.get("id"), "as_of": ledger["run"]["as_of"], "stamp": ledger["run"]["stamp"]["stamp"],
        "units": "m", "origin": massing.get("origin"), "edited": edited,
        "plate": plate,
        "program": prog["blocks"], "parking": prog["parking"], "units_total": prog["units_total"], "units_placed": placed_units,
        **({"units_extra": extra_units} if extra_units else {}),
        "adjacencies": checks, "geometry": geometry, "egress": eg, "floors": floors, "shortfall": shortfall, "outright": outright,
        "capacity": capacity(site, massing, outright, cut),
        "daylight": light, "proportions": shape,
        # the floor area the rules test is the option's (25 Nov 2026: 340 m² tested beside 307 m² drawn, with nothing said)
        "totals": {"plates_m2": gross_plates, "used_m2": used, "spare_m2": round(gross_plates - used - cut, 1), "gfa_m2": massing["masses"][0].get("gfa_m2"),
                   "gfa_tested_m2": option.get("gfa_m2"),
                   # the plates keep clear of a building kept on the lot (5 Dec 2026): the memo says what limits them
                   **({"clear_of_kept_m": (massing.get("envelope") or {})["clear_of_kept_m"]} if (massing.get("envelope") or {}).get("clear_of_kept_m") else {}),
                   **({"void_m2": cut, "floor_area_m2": round(gross_plates - cut, 1)} if cut else {})},
        "assumptions": prog["assumptions"], "warnings": warnings + list(massing.get("warnings") or []),
        "derived_from": (["option.layout.zones (placed by hand)"] if edited else []) + (["option.layout.grid"] if plate.get("grid") else []) + ["option.units", "option.non_residential_gfa_m2", "option.accessible_units", "option.bicycle_spaces", "massing.masses[proposed]", "bch.design_guidelines.unit_areas"],
    }
    L["area_schedule"] = area_schedule(L)
    L["operability"] = operability(L, option)
    if L["area_schedule"]["flag"]:
        L["warnings"].append(f"The homes are {L['area_schedule']['totals']['efficiency'] * 100:.0f}% of the floor area (net to gross), under the {int(EFFICIENCY_FLOOR * 100)}% this screen flags: "
                             "cores, corridors or spare floor take more than a cost consultant would expect.")
    # a floor too small for its building (9 Dec 2026, Kai, of a 15-storey plan on a 7.6 × 19.3 m plate, 146 m², its stairs
    # and corridor half the floor and one home on it: "definitely wrong"): the plan is drawn, and its first line says the
    # floor is the trouble, with the fewer, larger floors the same floor area would make inside the setbacks
    top = floors[-1] if floors else None
    if top and not edited and len(floors) > WALKUP_MAX_STOREYS and plate.get("arrangement") != "walkup":
        way = sum(z["w"] * z["d"] for z in top["zones"] if z["block"] in ("core", "corridor"))
        area = float(plate.get("width_m") or 0) * float(plate.get("depth_m") or 0)
        if area > 0 and way / area >= PLATE_WAY_SHARE_MAX:
            env = (massing.get("envelope") or {}).get("box") or massing.get("envelope") or {}
            room = float(env.get("area_m2") or 0)
            gfa = float(massing["masses"][0].get("gfa_m2") or 0)
            fewer = math.ceil(gfa / room - 1e-9) if room > area * 1.2 and gfa else 0
            L["warnings"].insert(0, f"The floor is too small for a building of {len(floors)} storeys: {area:,.0f} m² a floor, of which the stairs, the elevator and "
                                    f"the corridor take {way:,.0f} m² ({way / area * 100:.0f}%), so few homes fit and the plan below is not one to build. "
                                    + (f"The same floor area on fewer, larger floors would hold far more: the setbacks leave room for about {room:,.0f} m² a floor, "
                                       f"which is {fewer} storey{'s' if fewer != 1 else ''} for this floor area. " if 0 < fewer < len(floors) else "")
                                    + "Fewer storeys, or more floor area, is the way to a plan.")
            plate["too_small"] = {"plate_m2": round(area, 1), "core_and_corridor_m2": round(way, 1), **({"storeys_instead": fewer} if 0 < fewer < len(floors) else {})}
    return L


# ---------------------------------------------------------------- how deep the homes run from their windows

# A declared placeholder, not a rule: past about this depth from its window wall a home has rooms without daylight.
# It stands in for the daylight study an architect makes; the layout says how many homes pass it, never fails on it.
UNIT_DEPTH_MAX_M = 10.0


def _wide_deep(z: dict, x0: float, y0: float, W: float, D: float, tol: float = 0.06, voids: list[dict] | tuple = (), blank: list[str] | tuple = ()) -> tuple[float, float]:
    """A home's width along its window wall and its depth from it: the wall is the street or lane side of the plate
    where the home stands on one (width along x), else a side of the plate (width along y), else its longer side; a
    home from the street side through to the lane side is lit at both ends and reads half its depth. `blank`: the
    sides of the plate that take no windows (`blank_sides`), which are no window wall."""
    f_, r_ = z["y"] <= y0 + tol and "front" not in blank, z["y"] + z["d"] >= y0 + D - tol and "rear" not in blank
    along_x = f_ or r_
    along_y = (z["x"] <= x0 + tol and "left" not in blank) or (z["x"] + z["w"] >= x0 + W - tol and "right" not in blank)
    # a cut-out is open air: a home that stands on one (a step-back along the street, a courtyard) has its window
    # wall there (25 Nov 2026: behind a 2 m step-back a home 19.5 m long read as "5.4 m wide" off the side of the plate)
    for v in voids:
        if min(z["x"] + z["w"], v["x"] + v["w"]) - max(z["x"], v["x"]) > 0.5 and (abs(v["y"] + v["d"] - z["y"]) <= tol or abs(z["y"] + z["d"] - v["y"]) <= tol):
            along_x = True
        elif min(z["y"] + z["d"], v["y"] + v["d"]) - max(z["y"], v["y"]) > 0.5 and (abs(v["x"] + v["w"] - z["x"]) <= tol or abs(z["x"] + z["w"] - v["x"]) <= tol):
            along_y = True
    wide, deep = (z["w"], z["d"]) if along_x or not along_y else (z["d"], z["w"])
    if along_y and f_ and r_ and z["d"] > z["w"]:
        # a home down a side of the plate from the street side to the lane side (9 Dec 2026, a small point tower's side
        # homes): its window wall is the plate's side, its depth what it runs in from there
        return z["d"], z["w"]
    if f_ and r_:
        deep = deep / 2
    if not along_x and not along_y:
        wide, deep = max(z["w"], z["d"]), min(z["w"], z["d"])
    return wide, deep


def window_walls(z: dict, x0: float, y0: float, W: float, D: float, voids: list[dict] | tuple = (), blank: list[str] | tuple = (), tol: float = 0.06) -> dict[str, Any]:
    """The window wall a block has (8 Dec 2026): each of its sides on the outside of the plate counts its whole length,
    unless that side of the plate takes no windows (`blank_sides`), and a side that meets a cut-out (a courtyard, a
    step-back, the podium roof round a tower) counts the stretch it shares with it. A corner home counts both its faces,
    a home through from the street side to the lane side both ends. Returns {"m": the length, "faces": the sides that
    count}. Pure."""
    xa, xb, ya, yb = z["x"], z["x"] + z["w"], z["y"], z["y"] + z["d"]
    on_edge = {"front": ya <= y0 + tol, "rear": yb >= y0 + D - tol, "left": xa <= x0 + tol, "right": xb >= x0 + W - tol}
    total, faces = 0.0, []
    for side, length in (("front", z["w"]), ("rear", z["w"]), ("left", z["d"]), ("right", z["d"])):
        if on_edge[side]:
            if side not in blank:
                total += length
                faces.append(side)
            continue
        got = 0.0
        for v in voids:
            if side in ("front", "rear"):
                touch = abs(v["y"] + v["d"] - ya) <= tol if side == "front" else abs(yb - v["y"]) <= tol
                span = min(xb, v["x"] + v["w"]) - max(xa, v["x"])
            else:
                touch = abs(v["x"] + v["w"] - xa) <= tol if side == "left" else abs(xb - v["x"]) <= tol
                span = min(yb, v["y"] + v["d"]) - max(ya, v["y"])
            if touch and span > 0.05:
                got += span
        if got > 0.05:
            total += min(got, length)
            faces.append(side)
    return {"m": round(total, 2), "faces": faces}


def _window_words(unit: str, have: float) -> str:
    """"a two-bedroom with 7.5 m of window wall, under the 9.45 m its rooms need (a living room 3.35 m, …)". Pure."""
    return (f"a {UNIT_LABEL.get(unit, unit).lower()} with {have:.1f} m of window wall, under the {UNIT_WINDOW_M.get(unit, 0):g} m its living room"
            f"{' and bedrooms' if len(rooms.UNIT_ROOMS.get(unit, ())) > 1 else ''} need ({rooms.rooms_words(unit)})")


def proportions(floors: list[dict], plate: dict, blank: list[str] | tuple | None = None) -> dict[str, Any]:
    """Every home's window wall against what its living room and bedrooms need (UNIT_WINDOW_M, `window_walls`: a corner
    counts both faces, a through home both ends, a cut-out's edge is a window wall), its width along its window wall
    against the minimum for its type (UNIT_MIN_WIDTH_M), and its depth against UNIT_DEPTH_RATIO_MAX times that width.
    The width's window wall is the plate edge the home stands on: the street or lane side (its width runs along x), else a
    side of the plate (its width runs along y); a home on no edge is read on its longer side. A home over several floors
    (a townhouse, an R1-1 form's two-level home) sums its window wall over them, its rooms standing on more than one
    floor. Counted and said in `note`, the homes short of window wall listed in `short_window` (the block editor names the
    one in hand); conditional where any home is short, never a failure here (`place_zones` makes a home drawn by hand
    short of window wall a problem to fix). Pure."""
    x0, y0, W, D = float(plate["x"]), float(plate["y"]), float(plate["width_m"]), float(plate["depth_m"])
    blank_ = (plate.get("blank_sides") or ()) if blank is None else blank
    narrow: list[tuple[str, float, float]] = []
    slender: list[float] = []
    short: list[dict] = []
    multi: dict[Any, dict] = {}
    # a walk-up's through homes and ground-oriented homes over several floors (their width is a townhouse's) are not held
    # to the width and depth ratio; every home is held to its window wall
    exempt = plate.get("arrangement") in ("walkup", "ground_oriented")
    # ground-oriented rows: the courtyard between them, or the yard behind one row, is open to the sky, so a home's face
    # on it is a window wall, as `_solve_ground_oriented` counts it
    open_bands: list[dict] = []
    if plate.get("arrangement") == "ground_oriented":
        at = y0
        for a, b in sorted((z["y"], z["y"] + z["d"]) for fl in floors for z in fl["zones"] if z["block"] != "void"):
            if a - at > 0.3:
                open_bands.append({"x": x0, "y": at, "w": W, "d": a - at})
            at = max(at, b)
        if y0 + D - at > 0.3:
            open_bands.append({"x": x0, "y": at, "w": W, "d": y0 + D - at})
    for fl in floors:
        voids = [v for v in fl["zones"] if v["block"] == "void"] + open_bands
        for z in fl["zones"]:
            spans = z.get("home") is not None and isinstance(z.get("levels"), (list, tuple)) and len(z["levels"]) == 2 and z["levels"][1] > z["levels"][0]
            if z["block"] not in UNIT_KEYS or not (z.get("unit") or spans):
                continue
            win = window_walls(z, x0, y0, W, D, voids, blank_)["m"]
            if spans:
                h = multi.setdefault(z["home"], {"unit": z["block"], "m": 0.0, "at": None})
                h["m"] += win
                if z.get("unit"):
                    h["at"] = (fl["level"], z)
            else:
                need = UNIT_WINDOW_M.get(z["unit"], 0.0)
                if need and win + 0.05 < need:
                    short.append({"level": fl["level"], "x": z["x"], "y": z["y"], "w": z["w"], "d": z["d"], "unit": z["unit"], "window_m": win, "need_m": need})
            if exempt or not z.get("unit"):
                continue
            wide, deep = _wide_deep(z, x0, y0, W, D, voids=voids, blank=blank_)
            least = UNIT_MIN_WIDTH_M.get(z["unit"])
            if least and wide + 0.05 < least:
                narrow.append((z["unit"], wide, least))
            if wide > 0 and deep / wide > UNIT_DEPTH_RATIO_MAX + 0.01:
                slender.append(deep / wide)
    for hid, h in multi.items():
        need = UNIT_WINDOW_M.get(h["unit"], 0.0)
        if need and h["at"] and h["m"] + 0.05 < need:
            lv, z = h["at"]
            short.append({"level": lv, "x": z["x"], "y": z["y"], "w": z["w"], "d": z["d"], "unit": h["unit"], "window_m": round(h["m"], 2), "need_m": need, "home": hid})
    bits = []
    if short:
        worst = min(short, key=lambda s: s["window_m"] - s["need_m"])
        n = len(short)
        bits.append(f"{n} home{'s' if n != 1 else ''} {'has' if n == 1 else 'have'} less window wall than {'its' if n == 1 else 'their'} living room and bedrooms need "
                    f"(the shortest: {_window_words(worst['unit'], worst['window_m'])})")
    if narrow:
        worst = min(narrow, key=lambda n: n[1] - n[2])
        bits.append(f"{len(narrow)} home{'s' if len(narrow) != 1 else ''} {'is' if len(narrow) == 1 else 'are'} narrower than the minimum for {'its' if len(narrow) == 1 else 'their'} type "
                    f"(the narrowest against its minimum: a {UNIT_LABEL[worst[0]].lower()} {worst[1]:.1f} m wide, {worst[2]:g} m asked)")
    if slender:
        bits.append(f"{len(slender)} home{'s' if len(slender) != 1 else ''} {'is' if len(slender) == 1 else 'are'} more than {UNIT_DEPTH_RATIO_MAX:g} times as deep as wide (up to {max(slender):.1f} times)")
    return {"min_width_m": dict(UNIT_MIN_WIDTH_M), "window_m": dict(UNIT_WINDOW_M), "depth_ratio_max": UNIT_DEPTH_RATIO_MAX,
            "narrow_units": len(narrow), "slender_units": len(slender), "short_window_units": len(short),
            "short_window": sorted(short, key=lambda s: (s["level"], s["x"], s["y"])), "rooms": rooms.record(),
            "status": "conditional" if bits else "pass",
            "note": ("Proportions (placeholders, not rules): " + "; ".join(bits) + ". Wider homes, a family home on a corner, or a shallower plate.") if bits else ""}


def daylight(floors: list[dict], plate: dict, blank: list[str] | tuple | None = None) -> dict[str, Any]:
    """Every home's depth from its window wall, read from the zones: the wall is a plate edge the home stands on, or
    an edge it shares with a cut-out (a courtyard, a notch); a home that runs from the street side through to the lane
    side is lit from both and reads half its depth. Homes deeper than UNIT_DEPTH_MAX_M, and homes with no window wall
    at all, are counted and said in `note`; `status` is conditional where there are any. Pure."""
    x0, y0, W, D = float(plate["x"]), float(plate["y"]), float(plate["width_m"]), float(plate["depth_m"])
    tol = 0.06
    blank = list(plate.get("blank_sides") or ()) if blank is None else list(blank)
    deep: list[float] = []
    dark = 0
    for fl in floors:
        voids = [z for z in fl["zones"] if z["block"] == "void"]
        for z in fl["zones"]:
            if not z.get("unit"):
                continue
            # a side of the plate that stands on a neighbour's lot line takes no windows (`blank_sides`)
            front, rear = z["y"] <= y0 + tol and "front" not in blank, z["y"] + z["d"] >= y0 + D - tol and "rear" not in blank
            left, right = z["x"] <= x0 + tol and "left" not in blank, z["x"] + z["w"] >= x0 + W - tol and "right" not in blank
            for v in voids:
                span_x = min(z["x"] + z["w"], v["x"] + v["w"]) - max(z["x"], v["x"])
                span_y = min(z["y"] + z["d"], v["y"] + v["d"]) - max(z["y"], v["y"])
                if span_x > 0.5 and abs(v["y"] + v["d"] - z["y"]) <= tol:
                    front = True
                if span_x > 0.5 and abs(z["y"] + z["d"] - v["y"]) <= tol:
                    rear = True
                if span_y > 0.5 and abs(v["x"] + v["w"] - z["x"]) <= tol:
                    left = True
                if span_y > 0.5 and abs(z["x"] + z["w"] - v["x"]) <= tol:
                    right = True
            depths = ([z["d"] / (2 if front and rear else 1)] if front or rear else []) + ([z["w"] / (2 if left and right else 1)] if left or right else [])
            if not depths:
                dark += 1
            elif min(depths) > UNIT_DEPTH_MAX_M + tol:
                deep.append(min(depths))
    bits = []
    if deep:
        bits.append(f"{len(deep)} home{'s' if len(deep) != 1 else ''} run{'s' if len(deep) == 1 else ''} {max(deep):.1f} m from the window wall, past the {UNIT_DEPTH_MAX_M:g} m a home is usually lit to")
    if dark:
        bits.append(f"{dark} home{'s' if dark != 1 else ''} {'has' if dark == 1 else 'have'} no wall on the outside of the plate or on a cut-out, so no window"
                    + (" (a side of the plate that stands on a neighbour's lot line, with no side yard, is taken to have none)" if blank else ""))
    return {"limit_m": UNIT_DEPTH_MAX_M, "deep_units": len(deep), "deepest_m": round(max(deep), 2) if deep else None, "no_window_wall": dark,
            **({"blank_sides": len(blank)} if blank else {}),
            "status": "conditional" if bits else "pass",
            "note": ("Daylight (a placeholder for the architect's study, not a rule): " + "; ".join(bits) + ". A shallower plate, a courtyard cut out of it, or wider homes.") if bits else ""}


# ---------------------------------------------------------------- the floor space ratio left for another level

def capacity(site: dict, massing: dict, outright: dict, void_m2: float = 0.0) -> dict | None:
    """How much floor area the FSR still leaves, and how many more levels of the proposed plate that is: against
    the rezoning policy's benchmark FSR where one fired (the massing's `policy_benchmark`), else the district
    schedule's outright maximum; `fsr_limit` is None where the rules carry neither. The block editor reads it
    before it lets the architect add a level to place the rest of the program. Pure."""
    pm = next((x for x in massing["masses"] if x["name"] == "proposed"), None)
    try:
        area = float(site.get("site_area_m2") or 0)
    except (TypeError, ValueError):
        area = 0.0
    if not pm or area <= 0 or not pm.get("plate_area_m2"):
        return None
    bench = massing.get("policy_benchmark") or {}
    limit = frm = rule_id = None
    if isinstance(bench.get("fsr"), (int, float)) and bench["fsr"] > 0:
        limit, frm, rule_id = float(bench["fsr"]), "the rezoning policy's benchmark", bench.get("rule_id")
    elif isinstance(outright.get("fsr"), (int, float)) and outright["fsr"] > 0:
        limit, frm, rule_id = float(outright["fsr"]), "the district schedule's outright maximum", (outright.get("rule_ids") or [None])[0]
    # the cut-outs the architect drew (`void` zones) are not floor area: they come off the plates' total (a stepped
    # mass's `gfa_m2` is already net of its steps, so the plates' total is `plates_m2`, 8 Dec 2026)
    gfa, plate = max(0.0, float(pm.get("plates_m2") or pm["gfa_m2"]) - float(void_m2 or 0)), float(pm["plate_area_m2"])
    room = None if limit is None else round(limit * area - gfa, 1)
    # the height beside it, read the same way: the benchmark's upper height where the policy fired, else the outright
    # maximum (23 Nov 2026: a level added on the FSR alone took a test scheme past the benchmark height unsaid)
    h_limit = h_from = None
    bh = bench.get("height_m")
    bh = max((v for v in bh if isinstance(v, (int, float))), default=None) if isinstance(bh, (list, tuple)) else bh
    if isinstance(bh, (int, float)) and bh > 0:
        h_limit, h_from = float(bh), "the rezoning policy's benchmark"
    elif isinstance(outright.get("height_m"), (int, float)) and outright["height_m"] > 0:
        h_limit, h_from = float(outright["height_m"]), "the district schedule's outright maximum"
    height = {"height_m": float(pm["height_m"]), "height_limit_m": h_limit, "height_from": h_from,
              "height_with_one_more": round(float(pm["height_m"]) + float(pm.get("floor_to_floor_m") or 0), 2)} if pm.get("height_m") else {}
    return {**height, "site_area_m2": area, "storeys": pm["storeys"], "plate_m2": plate, "gfa_m2": gfa, "fsr": round(gfa / area, 3),
            "fsr_limit": limit, "limit_from": frm, "rule_id": rule_id, "room_m2": room,
            "levels_room": None if limit is None else max(0, int((room + 0.5) // plate)),
            "fsr_with_one_more": round((gfa + plate) / area, 3), **({"void_m2": round(float(void_m2), 1)} if void_m2 else {})}


# ---------------------------------------------------------------- egress, read back from the plates

EGRESS_RULE = "bcbc.exits"
_STATUS_RANK = {"pass": 0, "conditional": 1, "uncertain": 2, "fail": 3}


def _corridor_frame(c: dict) -> dict:
    """A corridor as its axis ("x" or "y", the longer side), its span along the axis and its centreline."""
    if c["w"] >= c["d"]:
        return {"axis": "x", "a0": c["x"], "a1": c["x"] + c["w"], "c0": c["y"] + c["d"] / 2, "zone": c}
    return {"axis": "y", "a0": c["y"], "a1": c["y"] + c["d"], "c0": c["x"] + c["w"] / 2, "zone": c}


def _touches(a: dict, b: dict, tol: float = 0.05) -> bool:
    return not (a["x"] + a["w"] < b["x"] - tol or b["x"] + b["w"] < a["x"] - tol or a["y"] + a["d"] < b["y"] - tol or b["y"] + b["d"] < a["y"] - tol)


def _ringed(core: dict, corridors: list[dict], tol: float = 0.05) -> bool:
    """Whether a corridor runs round a core: along both its left and right faces, and across its front or rear from
    one to the other (a point tower's ring). Pure."""
    over_y = lambda z: z["y"] < core["y"] + core["d"] - tol and z["y"] + z["d"] > core["y"] + tol
    left = any(abs(z["x"] + z["w"] - core["x"]) <= tol and over_y(z) for z in corridors)
    right = any(abs(z["x"] - (core["x"] + core["w"])) <= tol and over_y(z) for z in corridors)
    across = any(z["x"] <= core["x"] + tol and z["x"] + z["w"] >= core["x"] + core["w"] - tol
                 and (abs(z["y"] + z["d"] - core["y"]) <= tol or abs(z["y"] - (core["y"] + core["d"])) <= tol) for z in corridors)
    return left and right and across


def _faced(core: dict, corridors: list[dict], tol: float = 0.05) -> tuple[dict | None, dict | None]:
    """The corridors along x against a core's front face (y0) and its rear face (y1), each None where there is none. Pure."""
    along = lambda z: min(core["x"] + core["w"], z["x"] + z["w"]) - max(core["x"], z["x"]) > 0.5 and z["w"] >= z["d"]
    a = next((z for z in corridors if along(z) and abs(z["y"] + z["d"] - core["y"]) <= tol), None)
    b = next((z for z in corridors if along(z) and abs(z["y"] - (core["y"] + core["d"])) <= tol), None)
    return a, b


def _scissor_between(core: dict, corridors: list[dict], tol: float = 0.05) -> tuple[tuple[tuple[float, float], tuple[float, float]], float] | None:
    """A scissor stair standing between two corridors along x, one against each of its long faces, joined by a link
    corridor (the homes at the plate's two ends, `_ends_geometry`, 9 Dec 2026): its two stairs' doors, one on each
    corridor at the core's opposite ends, and how far apart they are as smoke would go from one to the other, along the
    first corridor to the link, through it, and back along the second (3.4.2.3.(3)). None where the core is not so
    placed, or no link joins the two corridors (then a home on one corridor reaches only one of the stairs). Pure."""
    a, b = _faced(core, corridors, tol)
    if a is None or b is None:
        return None
    links = [z for z in corridors if z is not a and z is not b and _touches(z, a, tol) and _touches(z, b, tol)]
    if not links:
        return None
    ya, yb = a["y"] + a["d"] / 2, b["y"] + b["d"] / 2
    da = (core["x"] + DOOR_M / 2 + 0.15, ya)                       # the first stair's door, at the core's left end
    db = (core["x"] + core["w"] - DOOR_M / 2 - 0.15, yb)           # the second's, at its right end
    apart = min(abs(da[0] - (z["x"] + z["w"] / 2)) + abs(yb - ya) + abs(db[0] - (z["x"] + z["w"] / 2)) for z in links)
    return (da, db), round(apart, 2)


def _inter(a: dict, b: dict) -> float:
    """The floor area two zones share, m². Pure."""
    return (max(0.0, min(a["x"] + a["w"], b["x"] + b["w"]) - max(a["x"], b["x"]))
            * max(0.0, min(a["y"] + a["d"], b["y"] + b["d"]) - max(a["y"], b["y"])))


def net_corridors(floors: list[dict]) -> None:
    """A corridor's floor area less what it shares with a core (1 Dec 2026): a corridor drawn through a core, by hand or
    by a plan kept from before the solver stood its cores beside the corridor, is still one floor, so the crossing is
    the core's and is counted once. The corridor keeps its outline; `crossed_m2` says what came off. In place."""
    for fl in floors:
        cores = [z for z in fl["zones"] if z["block"] == "core"]
        for c in fl["zones"]:
            if c["block"] != "corridor":
                continue
            cut = sum(_inter(c, k) for k in cores)
            c.pop("crossed_m2", None)
            c["area_m2"] = round(c["w"] * c["d"] - cut, 1)
            if cut > 0.05:
                c["crossed_m2"] = round(cut, 1)


def _with_lobby(core: dict, zones: list[dict]) -> tuple[float, float]:
    """A core's width and depth with the corridor that runs along one of its faces: its elevator lobby, which was part
    of the core while the core was drawn across the corridor (before 1 Dec 2026) and still counts with it for what the
    core holds (`lift_room`) and for how far apart stairs at its two ends could stand (`egress`). A core the corridor
    crosses or rings is read as it stands. Pure."""
    w, d = float(core.get("w") or 0), float(core.get("d") or 0)
    corrs = [c for c in zones if c.get("block") == "corridor"]
    if any(_inter(core, c) > 0.05 for c in corrs) or _ringed(core, corrs):
        return w, d
    x, y = float(core["x"]), float(core["y"])
    for c in corrs:
        if c["w"] >= c["d"] and min(x + w, c["x"] + c["w"]) - max(x, c["x"]) > 0.5 and (abs(c["y"] + c["d"] - y) < 0.05 or abs(y + d - c["y"]) < 0.05):
            return w, d + float(c["d"])
        if c["d"] > c["w"] and min(y + d, c["y"] + c["d"]) - max(y, c["y"]) > 0.5 and (abs(c["x"] + c["w"] - x) < 0.05 or abs(x + w - c["x"]) < 0.05):
            return w + float(c["w"]), d
    return w, d


def _gap(a: dict, b: dict) -> float:
    dx = max(0.0, b["x"] - (a["x"] + a["w"]), a["x"] - (b["x"] + b["w"]))
    dy = max(0.0, b["y"] - (a["y"] + a["d"]), a["y"] - (b["y"] + b["d"]))
    return dx + dy


def egress(L_floors: list[dict], plate: dict, prog: dict, params: dict, sprinklered: bool) -> dict[str, Any]:
    """The exits, read on the plan as it stands (`_egress_read`), and then the floors that one stair outside, between
    two buildings, serves (ffm/stair_between.py, 8 Dec 2026)."""
    from .stair_between import read as outside_stair
    return outside_stair(_egress_read(L_floors, plate, prog, params, sprinklered), L_floors, plate)


def _egress_read(L_floors: list[dict], plate: dict, prog: dict, params: dict, sprinklered: bool) -> dict[str, Any]:
    """The exits, read on the plan as it stands. A plate whose corridor runs across it (`plate.corridor` "across") is
    read turned a quarter, where the corridor lies along x as `_egress_along` expects, and the farthest unit's door and
    exit are turned back; every figure is a distance, so none changes."""
    if plate.get("corridor") != "across":
        return _egress_along(L_floors, plate, prog, params, sprinklered)
    turned = [{**fl, "zones": [_t(z) for z in fl["zones"]]} for fl in L_floors]
    eg = _egress_along(turned, {**plate, "x": plate["y"], "y": plate["x"], "width_m": plate["depth_m"], "depth_m": plate["width_m"]}, prog, params, sprinklered)
    for f in eg.get("floors") or []:
        u = f.get("farthest_unit")
        if u:
            u["x"], u["y"] = u["y"], u["x"]
            u["door"], u["exit"] = [u["door"][1], u["door"][0]], [u["exit"][1], u["exit"][0]]
    return eg


def _egress_along(L_floors: list[dict], plate: dict, prog: dict, params: dict, sprinklered: bool) -> dict[str, Any]:
    """The exits on every floor against BCBC 2024 Div B Part 3 (rule `bcbc.exits`): how many exits the floor
    needs and has (3.4.2.1), how far apart they are (3.4.2.3), how far the farthest unit door is from an exit
    along the corridor (3.4.2.4, 3.4.2.5), and how far a corridor runs past the last exit (3.3.1.9). Exits are the
    `core` zones: a core at least one core bay wide is read as two stairs at its ends along x, a narrower one as
    one stair (stair width a declared placeholder); a scissor stair in a core the corridor rings (a point tower) as
    two doors on its opposite faces, apart by half its perimeter. Travel is measured from the midpoint of a unit's edge on its
    corridor, along the corridor's axis (Manhattan), to the nearest core's edge on that corridor. Pure."""
    stair_w, _ = LAYOUT_ASSUMPTIONS["stair_width_m"]
    bay, _ = LAYOUT_ASSUMPTIONS["core_bay_m"]
    area_cap = float(params.get("two_exits_over_floor_area_m2", 150))
    load_cap = float(params.get("two_exits_over_occupant_load", 60))
    sep_cap = float(params.get("separation_min_m", 9))
    sep_share = float(params.get("separation_share_of_diagonal", 0.5))
    travel_limit = float(params.get("travel_limit_sprinklered_m" if sprinklered else "travel_limit_unsprinklered_m", 45 if sprinklered else 30))
    dead_limit = float(params.get("dead_end_max_m", 6))
    per_room = float(params.get("occupant_load_persons_per_sleeping_room", 2))
    rooms = {"four_bed": 4, **(params.get("sleeping_rooms_by_unit") or {"studio": 1, "one_bed": 1, "two_bed": 2, "three_bed_plus": 3})}
    W, D = float(plate["width_m"]), float(plate["depth_m"])
    floor_area = W * D
    diag = (W * W + D * D) ** 0.5
    sep_min = round(min(sep_cap, sep_share * diag), 2)
    limits = {"two_exits_over_floor_area_m2": area_cap, "two_exits_over_occupant_load": load_cap, "separation_min_m": sep_cap,
              "separation_share_of_diagonal": sep_share, "travel_limit_m": travel_limit,
              "travel_limit_sprinklered_m": params.get("travel_limit_sprinklered_m"), "travel_limit_unsprinklered_m": params.get("travel_limit_unsprinklered_m"),
              "dead_end_max_m": dead_limit, "occupant_load_persons_per_sleeping_room": per_room, "sleeping_rooms_by_unit": dict(rooms),
              "stair_width_m": stair_w, "core_bay_m": bay}

    out_floors: list[dict] = []
    for fl in L_floors:
        zones = [z for z in fl["zones"] if z["block"] != "spare"]
        # a core marked `stairs: "none"` is an elevator and its shafts, not an exit
        cores = [z for z in zones if z["block"] == "core" and z.get("stairs") != "none"]
        corridors = [_corridor_frame(z) for z in zones if z["block"] == "corridor"]
        units = [z for z in zones if z.get("unit")]
        load =sum(per_room * float(rooms.get(z["unit"], 1)) for z in units)
        # one exit only for a small floor of few people in a low building (3.4.2.1.(2); kept here to WALKUP_MAX_STOREYS, the walk-up's declared placeholder,
        # typed from recollection, 9 Dec 2026: a 15-storey plate of 146 m² read "2 exits, 1 required" and passed with its
        # two stairs side by side); the single-exit allowance below is the other way to one stair
        required = 2 if (floor_area > area_cap + 1e-9 or load > load_cap + 1e-9 or len(L_floors) > WALKUP_MAX_STOREYS) else 1
        # the stairs: two at the ends of a core a bay wide or wider, one in a narrower core; a scissor stair in a core
        # the corridor rings (a point tower) has its doors on the core's opposite faces, and the separation is the way
        # smoke would go between them, round the fire-separated core (3.4.2.3.(3)): half its perimeter
        stairs: list[tuple[float, float, int]] = []
        round_core: dict[int, float] = {}
        corr_zones = [z for z in zones if z["block"] == "corridor"]
        for i, c in enumerate(cores):
            cy = c["y"] + c["d"] / 2
            between = _scissor_between(c, corr_zones) if c.get("stairs") == "scissor" else None
            if c.get("stairs") == "scissor" and _ringed(c, corr_zones):
                stairs += [(c["x"], cy, i), (c["x"] + c["w"], cy, i)]
                round_core[i] = c["w"] + c["d"]
            elif between is not None:
                # a scissor stair between two corridors joined by a link (`_ends_geometry`, 9 Dec 2026): one stair's door
                # on each corridor at the core's two ends, apart by the way smoke would go between them, by the link
                (da, db), apart_m = between
                stairs += [(da[0], da[1], i), (db[0], db[1], i)]
                round_core[i] = apart_m
            elif c.get("stairs") == "beside":
                # one exit stair at the core's low end, the elevators past it (`three_stairs`, `_stair_boxes`)
                stairs.append((c["x"] + stair_w / 2, cy, i))
            elif c["w"] + 1e-6 >= bay:
                # two stairs, the elevators past them at the core's end, never between the two (`_core_stairs_along`)
                xa, xb, _n = _core_stairs_along(c, zones)
                stairs += [(xa, cy, i), (xb, cy, i)]
            else:
                stairs.append((c["x"] + c["w"] / 2, cy, i))
        rec = {"level": fl["level"], "name": fl["name"], "exits": len(stairs), "exits_required": required,
               "separation_m": None, "separation_min_m": sep_min if required >= 2 else None,
               "farthest_travel_m": None, "travel_limit_m": travel_limit, "farthest_unit": None,
               "dead_end_m": None, "dead_end_limit_m": dead_limit, "status": "pass", "notes": []}
        notes = rec["notes"]
        out_floors.append(rec)
        if not zones or (not units and not corridors and not cores):
            notes.append("nothing that needs an exit is placed on this floor: egress not measured")
            continue
        if not units and not corridors:
            notes.append("no units and no corridor on this floor: travel and dead ends not measured")
        statuses: list[str] = []
        if not cores:
            notes.append("no core on this floor, so no exit stair: egress cannot be read (the geometry list names it)")
            rec["status"] = "uncertain"
            continue
        # one exit stair where the plan was laid out under the single-exit allowance (STAIR_ASSUMPTIONS, 9 Dec 2026):
        # a floor of at most so many homes in a building of at most so many storeys; conditional, never pass
        cap_homes = STAIR_ASSUMPTIONS["single_exit_max_homes_per_floor"][0]
        if (required == 2 and len(stairs) == 1 and plate.get("single_exit") and single_exit_ok(len(L_floors))
                and len(units) <= cap_homes):
            required = rec["exits_required"] = 1
            rec["separation_min_m"] = None
            statuses.append("conditional")
            notes.append(f"one exit stair serves this floor of {len(units)} home{'s' if len(units) != 1 else ''}, under the single-exit allowance taken here for a "
                         f"residential building of at most {STAIR_ASSUMPTIONS['single_exit_max_storeys'][0]} storeys and {cap_homes} homes a floor "
                         "(placeholders: the conditions of the code in force, its sprinklers, the stair's protection and the travel to it, are to confirm)")
        elif required == 2 and len(stairs) == 1 and plate.get("single_exit"):
            notes.append(f"the single-exit allowance taken here does not reach this floor: {len(units)} homes on it against at most {cap_homes}, "
                         f"in a building of {len(L_floors)} storeys against at most {STAIR_ASSUMPTIONS['single_exit_max_storeys'][0]}")
        # 3.4.2.1: the number of exits
        if len(stairs) < required:
            statuses.append("fail")
            why = f"the floor area is {floor_area:,.0f} m² (over {area_cap:.0f})" if floor_area > area_cap else f"the occupant load is {load:.0f} (over {load_cap:.0f})"
            notes.append(f"{len(stairs)} exit{'s' if len(stairs) != 1 else ''} where {required} are required: {why} (3.4.2.1)")
        # 3.4.2.3: the separation of the two exits farthest apart
        if len(stairs) >= 2:
            apart = lambda a, b: round_core[a[2]] if a[2] == b[2] and a[2] in round_core else ((a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2) ** 0.5
            best = max(((apart(a, b), a, b) for i, a in enumerate(stairs) for b in stairs[i + 1:]), key=lambda t: t[0])
            rec["separation_m"] = round(best[0], 2)
            if required >= 2 and best[0] + 1e-6 < sep_min:
                one = best[1][2] == best[2][2]
                c = cores[best[1][2]]
                deep = _with_lobby(c, zones)[1]       # the core with the corridor along its face, its lobby
                if one and deep - stair_w + 1e-6 >= sep_min:
                    statuses.append("conditional")
                    notes.append(f"the two stairs are {best[0]:.1f} m apart, under the {sep_min:g} m required (3.4.2.3), read as two {stair_w} m stairs in a {c['w']:g} m core, the elevator past them; "
                                 f"the core runs {deep:.1f} m deep{' with its lobby' if deep > c['d'] + 0.05 else ''}, so stairs at its front and rear ends could be {deep - stair_w:.1f} m apart: an arrangement for the architect to draw")
                else:
                    statuses.append("fail")
                    notes.append(f"the exits are {best[0]:.1f} m apart, under the {sep_min:g} m required (3.4.2.3: half the {diag:.1f} m diagonal, not more than {sep_cap:g} m)")
        # travel distance and dead ends need a corridor
        if units and not corridors:
            notes.append("units but no corridor on this floor: travel distance and dead ends cannot be read (the geometry list names it)")
            rec["status"] = "uncertain"
            continue
        if corridors:
            dead = 0.0
            # a link between two corridors that each reach an exit (`_ends_geometry`): no dead end of its own, and where it
            # leaves a corridor is a way on to the other exit, as a core is
            links = [z for z in corr_zones if z.get("link") and sum(1 for f in corr_zones if f is not z and _touches(f, z) and any(_touches(c, f) for c in cores)) >= 2]
            for cf in corridors:
                if any(cf["zone"] is z for z in links):
                    continue
                on = [c for c in cores if _touches(c, cf["zone"])]
                if not on:
                    dead = max(dead, cf["a1"] - cf["a0"])
                    notes.append(f"a corridor of {cf['a1'] - cf['a0']:.1f} m reaches no core: all of it is a dead end")
                    continue
                ways = on + [z for z in links if _touches(z, cf["zone"])]
                if any(_ringed(c, corr_zones) for c in on):
                    # a corridor round a core (a point tower's ring): where the ring turns is a way on to the core's other
                    # exit, so a dead end is what runs past the ring's corner (the stubs to the corner homes, 9 Dec 2026)
                    ways = ways + [g for g in corr_zones if g is not cf["zone"] and _corridor_frame(g)["axis"] != cf["axis"] and _touches(g, cf["zone"])
                                   and any(_touches(c, g) for c in on)]
                spans = [(c["x"], c["x"] + c["w"]) if cf["axis"] == "x" else (c["y"], c["y"] + c["d"]) for c in ways]
                dead = max(dead, min(s[0] for s in spans) - cf["a0"], cf["a1"] - max(s[1] for s in spans))
            rec["dead_end_m"] = round(max(0.0, dead), 2)
            if rec["dead_end_m"] > dead_limit + 1e-6:
                statuses.append("fail")
                notes.append(f"the corridor runs {rec['dead_end_m']:.1f} m past the last exit, over the {dead_limit:g} m a dead end may be (3.3.1.9)")
        # 3.4.2.5: the farthest unit door from its nearest exit
        far = None
        for u in units:
            cf = min(corridors, key=lambda f: _gap(u, f["zone"]))
            if cf["axis"] == "x":
                da = u["x"] + u["w"] / 2
                dc = u["y"] + u["d"] if (u["y"] + u["d"] / 2) < cf["c0"] else u["y"]
                door = (da, dc)
            else:
                da = u["y"] + u["d"] / 2
                dc = u["x"] + u["w"] if (u["x"] + u["w"] / 2) < cf["c0"] else u["x"]
                door = (dc, da)
            best = None
            on = [c for c in cores if _touches(c, cf["zone"])]
            for c in on:
                lo, hi = (c["x"], c["x"] + c["w"]) if cf["axis"] == "x" else (c["y"], c["y"] + c["d"])
                ea = da if lo <= da <= hi else (lo if da < lo else hi)
                dist = abs(da - ea) + abs(dc - cf["c0"])
                pt = (ea, cf["c0"]) if cf["axis"] == "x" else (cf["c0"], ea)
                if best is None or dist < best[0]:
                    best = (dist, pt)
            if best is None:   # the unit's corridor reaches no core: the nearest core edge, Manhattan, as a fallback
                for c in cores:
                    ex = min(max(door[0], c["x"]), c["x"] + c["w"])
                    ey = min(max(door[1], c["y"]), c["y"] + c["d"])
                    dist = abs(door[0] - ex) + abs(door[1] - ey)
                    if best is None or dist < best[0]:
                        best = (dist, (ex, ey))
            if far is None or best[0] > far[0]:
                far = (best[0], u, door, best[1])
        if far:
            d_, u, door, ex = far
            rec["farthest_travel_m"] = round(d_, 2)
            rec["farthest_unit"] = {"block": u["block"], "x": u["x"], "y": u["y"], "door": [round(door[0], 2), round(door[1], 2)], "exit": [round(ex[0], 2), round(ex[1], 2)]}
            if d_ > travel_limit + 1e-6:
                statuses.append("fail")
                notes.append(f"the farthest unit door is {d_:.1f} m from an exit along the corridor, over the {travel_limit:g} m for a{' sprinklered' if sprinklered else 'n unsprinklered'} floor area (3.4.2.5)")
        elif not units and corridors:
            notes.append("no units on this floor: travel distance measured from unit doors only, the other uses' travel is not measured")
        rec["status"] = max(statuses, key=lambda s: _STATUS_RANK[s]) if statuses else "pass"

    if any(f["status"] == "fail" for f in out_floors):
        overall = "fail"
    elif any(f["status"] == "uncertain" for f in out_floors):
        overall = "uncertain"
    elif any(f["status"] == "conditional" for f in out_floors):
        overall = "conditional"
    else:
        overall = "pass"
    scissor = next(((fl, z) for fl in L_floors for z in fl["zones"] if z.get("block") == "core" and z.get("stairs") == "scissor"), None)
    words = None
    if scissor:
        fl, z = scissor
        between = _scissor_between(z, [c for c in fl["zones"] if c["block"] == "corridor"])
        if _ringed(z, [c for c in fl["zones"] if c["block"] == "corridor"]):
            words = (f"the core's two exits are a scissor stair, its doors on the core's opposite faces, {float(z['w']) + float(z['d']):.1f} m apart "
                     f"as smoke would go round the core (3.4.2.3.(3))")
        elif between is not None:
            words = (f"the two exits are a scissor stair between the two corridors, one stair's door on each, {between[1]:.1f} m apart as smoke would go "
                     f"between them by the link (3.4.2.3.(3))")
        else:
            words = f"the core's two exits are a scissor stair, its doors {float(z['w']) - stair_w:.1f} m apart along the corridor"
    one = sum(1 for f in out_floors if any("single-exit allowance taken here for" in n for n in f["notes"]))
    single_words = (f"one exit stair serves {one} floor{'s' if one != 1 else ''} under the single-exit allowance taken here (at most "
                    f"{STAIR_ASSUMPTIONS['single_exit_max_storeys'][0]} storeys and {STAIR_ASSUMPTIONS['single_exit_max_homes_per_floor'][0]} homes a floor, "
                    "placeholders to confirm against the code in force)") if one else None
    return {"rule_id": EGRESS_RULE, "sprinklered": bool(sprinklered), "sprinklered_is_placeholder": True, "limits": limits,
            "floors": out_floors, "status": overall, "scissor_stair": bool(scissor), **({"single_exit": True} if one else {}),
            "summary": _egress_summary(out_floors, overall, sprinklered, travel_limit, dead_limit, scissor_words=words, single_words=single_words)}


def _egress_summary(floors: list[dict], overall: str, sprinklered: bool, travel_limit: float, dead_limit: float,
                    scissor_words: str | None = None, single_words: str | None = None) -> str:
    n = {s: sum(1 for f in floors if f["status"] == s) for s in ("pass", "conditional", "fail", "uncertain")}
    counts = ", ".join(f"{v} {k}" for k, v in n.items() if v)
    bits = []
    short = [f for f in floors if any("(3.4.2.1)" in n for n in f["notes"])]
    if short:
        bits.append(f"too few exits on {len(short)} floor{'s' if len(short) != 1 else ''}")
    sep = [f for f in floors if f["separation_m"] is not None and f["separation_min_m"] is not None and f["separation_m"] + 1e-6 < f["separation_min_m"]]
    if sep:
        bits.append(f"exits {min(f['separation_m'] for f in sep):.1f} m apart, at least {sep[0]['separation_min_m']:g} m needed, on {len(sep)} floor{'s' if len(sep) != 1 else ''}")
    tr = [f["farthest_travel_m"] for f in floors if f["farthest_travel_m"] is not None]
    if tr:
        # every figure carries its unit and says which side of it the limit is (17 Nov 2026: "travel 30.1 m of 45")
        bits.append(f"farthest travel {max(tr):.1f} m, limit {travel_limit:g} m")
    de = [f["dead_end_m"] for f in floors if f["dead_end_m"] is not None]
    if de and max(de) > dead_limit + 1e-6:
        bits.append(f"dead-end corridors up to {max(de):.1f} m, limit {dead_limit:g} m")
    if scissor_words:
        # the arrangement that made the separation, and what it asks of the drawing (VBBL 2014 3.4.4.4.(2), (3))
        bits.append(f"{scissor_words}; the two stairs need a smoke-tight fire separation between them, rated as the floors, with no openings")
    if single_words:
        bits.append(single_words)
    return (f"Egress ({'sprinklered' if sprinklered else 'unsprinklered'}, BCBC 2024 Part 3): {overall}; {len(floors)} floor{'s' if len(floors) != 1 else ''}: {counts}"
            + (f"; {'; '.join(bits)}" if bits else "") + ".")


def egress_line(f: dict) -> str:
    """One floor's egress in a line: exits, travel, separation, dead end against their limits."""
    parts = [f"{f['exits']} exit{'s' if f['exits'] != 1 else ''}, {f['exits_required']} required"]
    if f["farthest_travel_m"] is not None:
        parts.append(f"travel {f['farthest_travel_m']:.1f} m, limit {f['travel_limit_m']:g} m")
    if f["separation_min_m"] is not None and f["separation_m"] is not None:
        parts.append(f"separation {f['separation_m']:.1f} m, at least {f['separation_min_m']:g} m")
    if f["dead_end_m"] is not None:
        parts.append(f"dead end {f['dead_end_m']:.1f} m, limit {f['dead_end_limit_m']:g} m")
    return " · ".join(parts) + f" · {f['status']}"


# ---------------------------------------------------------------- a placement drawn by hand, re-checked

# A declared placeholder: the least a core measures, each way, to hold an elevator and its lobby beside the stairs.
# The solver's own cores are a core bay (7 m) wide; its end stairs are a stair's width and read as stairs alone.
ELEVATOR_CORE_M = 5.0


def lift_room(core: dict, zones: list[dict] | None = None) -> int:
    """How many elevators a core holds beside its stairs, by the declared `lift_shaft_m`: none in a core narrower than
    ELEVATOR_CORE_M either way, else one, and one more for each shaft's length it runs past the core bay (26 Nov 2026:
    "one elevator a core" read "missing" on every six-storey run, whose 7 × 11 m core holds two). `zones`, the floor the
    core stands on: a corridor that runs along one face of the core (the solver's, since 1 Dec 2026, where the core no
    longer crosses it) is its elevator lobby and counts with its size across the corridor, as it did when the core was
    drawn through it; a core the corridor rings or crosses is read as it stands. A core marked `stairs: "none"` (the
    elevator and shafts of a plan with its homes at the two ends) holds an elevator whatever its width. Pure."""
    w, d = float(core.get("w") or 0), float(core.get("d") or 0)
    if core.get("stairs") == "none":
        # one for each shaft its shorter side holds (9 Dec 2026: the elevator core between a corridor's end stairs is a
        # shaft wide for each elevator the homes want, and as deep as the strip it stands in)
        # (along the one corridor it stands on, where the floor says which that is)
        shaft, _ = LAYOUT_ASSUMPTIONS["lift_shaft_m"]
        side = min(w, d)
        if zones:
            x, y = float(core.get("x") or 0), float(core.get("y") or 0)
            corrs = [c for c in zones if c.get("block") == "corridor"]
            on_x = any(c["w"] >= c["d"] and min(x + w, c["x"] + c["w"]) - max(x, c["x"]) > 0.5 and (abs(c["y"] + c["d"] - y) < 0.05 or abs(y + d - c["y"]) < 0.05) for c in corrs)
            on_y = any(c["d"] > c["w"] and min(y + d, c["y"] + c["d"]) - max(y, c["y"]) > 0.5 and (abs(c["x"] + c["w"] - x) < 0.05 or abs(x + w - c["x"]) < 0.05) for c in corrs)
            side = w if on_x and not on_y else d if on_y and not on_x else side
        return max(1, int(side / shaft + 1e-6)) if w * d >= 6.0 else 0
    if core.get("stairs") == "beside":
        # an exit stair with the elevators beside it (`three_stairs`): the elevators it says it is drawn with, else one a
        # shaft's width past its stair
        stair_w, _ = LAYOUT_ASSUMPTIONS["stair_width_m"]
        shaft, _ = LAYOUT_ASSUMPTIONS["lift_shaft_m"]
        return _lifts_drawn(core) or max(1, int((w - stair_w) / shaft + 1e-6))
    if zones:
        w, d = _with_lobby(core, zones)
    if min(w, d) < ELEVATOR_CORE_M - 1e-6:
        return 0
    bay, _ = LAYOUT_ASSUMPTIONS["core_bay_m"]
    shaft, _ = LAYOUT_ASSUMPTIONS["lift_shaft_m"]
    return 1 + max(0, int((max(w, d) - bay) / shaft + 1e-6))


def _ends_plan(floors: list[dict]) -> bool:
    """Whether the floors are a plan with its homes at the plate's two ends (`_ends_geometry`): an elevator core apart
    from the stairs, and a corridor along each row of homes, two across the plate. One corridor with an elevator core on
    it is a corridor plan, its stairs at the corridor's ends (9 Dec 2026). Pure."""
    return any(any(z["block"] == "core" and z.get("stairs") == "none" for z in fl["zones"])
               and sum(1 for z in fl["zones"] if z["block"] == "corridor" and z["w"] >= z["d"] and not z.get("link")) >= 2 for fl in floors)


def _lifts_drawn(z: dict) -> int:
    """The elevators a core says it is drawn with beside its stair (`lift`: True for one, else how many); 0 where it
    says none. Pure."""
    v = z.get("lift")
    try:
        return 0 if not v else 1 if v is True else max(0, int(v))
    except (TypeError, ValueError):
        return 0


def _core_stairs_along(c: dict, zones: list[dict] | None = None) -> tuple[float, float, int]:
    """A core's two stairs along its corridor, and the elevators past them (9 Dec 2026, Kai: "there should never be a
    situation where an elevator is surrounded by two stairs"): the stairs from the core's low end, the elevators in a
    row at its high end, never between the two. Returns where the two stairs' doors are read along x (half a stair in
    from each end of the stairs' length, as the exits have always read them) and how many elevators are drawn: a
    scissor stair's own (`lift`), else as many shafts as the core holds (`lift_room`) and its width leaves beside two
    stairs. Pure."""
    stair_w, _ = LAYOUT_ASSUMPTIONS["stair_width_m"]
    shaft, _ = LAYOUT_ASSUMPTIONS["lift_shaft_m"]
    w = float(c["w"])
    if c.get("stairs") == "scissor":
        # a scissor stair's doors are at the core's two ends; its elevators stand in front of its shaft (`_stair_boxes`)
        return float(c["x"]) + stair_w / 2, float(c["x"]) + w - stair_w / 2, 0
    n = max(0, min(lift_room(c, zones), int((w - 2 * stair_w) / shaft + 1e-6)))
    return float(c["x"]) + stair_w / 2, float(c["x"]) + w - n * shaft - stair_w / 2, n

# `design_space` (a lobby, an atrium), `commercial` and `void` (a cut-out: open to below, a notch, a courtyard) are
# the architect's own: no program asks for them, so they are measured and drawn but never short; a void is not
# floor area, so it comes off the floor area the FSR is read on (`capacity`) and is never spare.
EDITABLE_BLOCKS = ("studio", "one_bed", "two_bed", "three_bed_plus", "four_bed", "non_residential", "amenity", "services", "core", "corridor", "other",
                   "design_space", "commercial", "void")


def place_zones(site: dict, option: dict, ledger: dict, massing: dict, zones_by_level: dict | list) -> dict[str, Any]:
    """The block editor's placement: `zones_by_level` maps a level ("0", "1", …) to zones {block, x, y, w, d,
    accessible?}. The engine does not move anything: it measures every zone, reads the rules back, and lists
    what broke (a zone outside the plate, two zones overlapping, a unit smaller than its area, a floor without
    a corridor), and what the program still lacks. Same record as solve(), with `edited: true`."""
    prog = blocks(option, ledger)
    # a walk-up kept through the block editor (its one stair) is read against the walk-up's program: no amenity room
    raw_levels = zones_by_level.values() if isinstance(zones_by_level, dict) else zones_by_level
    if any(isinstance(z, dict) and z.get("block") == "core" and z.get("stairs") == "single" for lv in raw_levels for z in (lv or [])):
        prog = walkup_program(option, prog)
    # one stair outside, between two buildings (ffm/stair_between.py, 8 Dec 2026): its figures are placeholders, listed
    if any(isinstance(z, dict) and z.get("block") == "core" and z.get("stairs") == "exterior" for lv in raw_levels for z in (lv or [])):
        from .stair_between import ASSUMPTIONS as OUTSIDE
        prog = dict(prog, assumptions=prog["assumptions"] + [{"key": k, "value": v, "note": n} for k, (v, n) in OUTSIDE.items()])
    pm, x0, y0, W, D, storeys, f2f = _plate(massing)
    corr, _ = LAYOUT_ASSUMPTIONS["corridor_width_m"]
    double = D >= corr + 8.0
    strip = max(0.0, (D - corr) / 2) if double else max(0.0, D - corr)
    by_key = {b["key"]: b for b in prog["blocks"]}
    on_grid = grid_of(option) is not None
    geometry: list[dict] = []
    warnings: list[str] = []
    levels = {int(k): v for k, v in (zones_by_level.items() if isinstance(zones_by_level, dict) else enumerate(zones_by_level))}
    lift_missing: list[int] = []
    go = building_type(option) == "ground_oriented"
    floors: list[dict] = []
    for lv in range(storeys):
        raw = levels.get(lv) or []
        zones: list[dict] = []
        for i, z in enumerate(raw):
            try:
                block = str(z.get("block"))
                x, y, w, d = (round(float(z.get(k)), 2) for k in ("x", "y", "w", "d"))
            except (TypeError, ValueError):
                geometry.append({"kind": "bad_zone", "level": lv, "note": f"zone {i + 1} on {'the ground floor' if lv == 0 else f'level {lv + 1}'} has no usable coordinates and was ignored"})
                continue
            if block not in EDITABLE_BLOCKS or w <= 0 or d <= 0:
                geometry.append({"kind": "bad_zone", "level": lv, "note": f"zone {i + 1} ({block}) on {'the ground floor' if lv == 0 else f'level {lv + 1}'} is not a block the editor knows, or has no size, and was ignored"})
                continue
            side = "front" if (y + d / 2) < (y0 + D / 2) else "rear"
            zone = {"block": block, "label": (str(z.get("label") or "").strip() or "Other") if block == "other" else BLOCK_LABEL.get(block, block),
                    "x": x, "y": y, "w": w, "d": d, "area_m2": round(w * d, 1), "side": side}
            if block in UNIT_KEYS:
                zone["unit"] = block
                zone["accessible"] = bool(z.get("accessible"))
                if z.get("extra"):
                    zone["extra"] = True     # a home the solver drew in spare floor, past the option's count (`_fill_spare`)
                # a ground-oriented home over several floors (25 Nov 2026): one home, counted on its entry floor
                lv_span = z.get("levels")
                if z.get("home") is not None and isinstance(lv_span, (list, tuple)) and len(lv_span) == 2:
                    zone.update({"home": z["home"], "levels": [int(lv_span[0]), int(lv_span[1])], "entry": "at grade" if int(lv_span[0]) == 0 else "by its own stair"})
                    if lv != int(lv_span[0]):
                        del zone["unit"]
            if block == "corridor":
                zone["through"] = "core"
                if z.get("open"):
                    zone["open"], zone["label"] = True, "Open walkway"   # outside, to a stair between two buildings
                if z.get("link"):
                    zone["link"] = True      # the link between the two corridors of a plan with its homes at the ends (9 Dec 2026)
            if block == "services" and z.get("storage"):
                zone["storage"], zone["label"] = True, "Storage lockers"    # lockers on a floor of homes, not the building's services
            # the architect's own name for a block (a lobby, an atrium, a café), drawn in place of the block's kind
            name = str(z.get("name") or "").strip()[:40]
            if name:
                zone["name"] = name
            if block == "void" and z.get("step"):
                zone["step"] = True   # a cut-out the editor's step-back tool drew along an edge of an upper floor
            if z.get("bay"):
                zone["bay"] = str(z["bay"])     # the solver's bay, kept through the block editor so the stacking reads back
            if block == "design_space" and z.get("entry"):
                zone["entry"], zone["label"] = True, "Lobby (entry)"
            if block == "core" and z.get("stairs") in ("scissor", "single", "none", "exterior", "beside"):
                zone["stairs"] = z["stairs"]   # the solver's scissor stair, a walk-up's one stair, or an elevator core, kept through the block editor
                if z["stairs"] in ("scissor", "beside") and z.get("lift"):
                    zone["lift"] = True if z["lift"] is True or int(z["lift"]) == 1 else int(z["lift"])     # the elevators drawn beside it
                if z["stairs"] == "single":
                    zone["label"] = "Stair"
                elif z["stairs"] == "none":
                    zone["label"] = "Elevator, shafts"
                elif z["stairs"] == "beside":
                    zone["label"] = "Stair and elevator" if _lifts_drawn(zone) <= 1 else "Stair and elevators"
                elif z["stairs"] == "exterior":
                    # one stair outside, between two buildings (ffm/stair_between.py), the lift beside it where `lift`
                    n_lift = 0 if not z.get("lift") else 1 if z["lift"] is True else int(z["lift"])
                    zone["label"] = ("Stair, outside" if not n_lift else "Stair and lift, outside" if n_lift == 1 else f"Stair and {n_lift} lifts, outside")
                    if n_lift:
                        zone["lift"] = True if n_lift == 1 else n_lift
            zones.append(zone)
            # inside the plate?
            if x < x0 - 0.05 or y < y0 - 0.05 or x + w > x0 + W + 0.05 or y + d > y0 + D + 0.05:
                geometry.append({"kind": "outside", "level": lv, "block": block, "note": f"{zone['label']} at {x:.1f}, {y:.1f} m runs past the plate ({W:.1f} × {D:.1f} m) on {'the ground floor' if lv == 0 else f'level {lv + 1}'}"})
            # a unit too small: under its gross area, or (on a structural grid, where a unit takes whole modules)
            # under the BC Housing minimum with its partitions
            floor_m2 = by_key[block]["min_gross_m2_each" if on_grid else "gross_m2_each"] if block in UNIT_KEYS and block in by_key else None
            if floor_m2 is not None and zone.get("home") is not None:
                # a home over several floors carries its area across them: this floor holds its share
                floor_m2 = floor_m2 / (zone["levels"][1] - zone["levels"][0] + 1)
            if floor_m2 is not None and w * d + 0.5 < floor_m2:
                geometry.append({"kind": "undersized", "level": lv, "block": block, "note": f"a {zone['label'].lower()} on {'the ground floor' if lv == 0 else f'level {lv + 1}'} is {w * d:.0f} m², under its {floor_m2:.0f} m² {'minimum with partitions' if on_grid else 'gross'}"})
        # overlaps: units and uses may not share floor area; the corridor and the core are the circulation and may cross each other only
        for i, a in enumerate(zones):
            for b in zones[i + 1:]:
                if {a["block"], b["block"]} == {"corridor", "core"}:
                    continue
                # 2.5 cm of grace: the solver's own zones are rounded to the centimetre, and two rounded neighbours can
                # read a centimetre into each other (25 Nov 2026: the memo's own plan opened with two overlaps)
                if not (a["x"] + a["w"] <= b["x"] + 0.025 or b["x"] + b["w"] <= a["x"] + 0.025 or a["y"] + a["d"] <= b["y"] + 0.025 or b["y"] + b["d"] <= a["y"] + 0.025):
                    geometry.append({"kind": "overlap", "level": lv, "block": a["block"], "note": f"{a['label']} and {b['label']} overlap on {'the ground floor' if lv == 0 else f'level {lv + 1}'}"})
        if not go and zones and not any(z["block"] == "corridor" for z in zones) and any(z.get("unit") for z in zones):
            geometry.append({"kind": "no_corridor", "level": lv, "note": f"{'the ground floor' if lv == 0 else f'level {lv + 1}'} has units but no corridor"})
        if not go and zones and not any(z["block"] == "core" for z in zones):
            geometry.append({"kind": "no_core", "level": lv, "note": f"{'the ground floor' if lv == 0 else f'level {lv + 1}'} has no core: the stairs and the elevator must land on every floor"})
        # above a walk-up's height the building needs an elevator: a core large enough to hold one beside its stairs
        # on every floor (`elevator_core_m`, declared); a narrower core is read as an exit stair alone, but for an elevator
        # core apart from the stairs (`stairs: "none"`), which holds one whatever its width (`lift_room`)
        if not go and zones and storeys > WALKUP_MAX_STOREYS and not any(z["block"] == "core" and (min(z["w"], z["d"]) + 1e-6 >= ELEVATOR_CORE_M
                                                                                                  or (z.get("stairs") in ("none", "beside") and lift_room(z) >= 1)) for z in zones):
            lift_missing.append(lv)
        net_corridors([{"zones": zones}])       # a corridor drawn through a core is counted once
        used = sum(z["area_m2"] for z in zones if z["block"] not in ("spare", "void"))
        cut = sum(z["area_m2"] for z in zones if z["block"] == "void")
        floors.append({"level": lv, "name": "Ground floor" if lv == 0 else f"Level {lv + 1}", "z": _floor_z(option, lv, f2f), "zones": zones, "spare_m2": round(max(0.0, W * D - used - cut), 1)})
        if cut:
            floors[-1]["void_m2"] = round(cut, 1)

    if lift_missing:
        n = len(lift_missing)
        geometry.append({"kind": "no_elevator", "level": lift_missing[0], "block": "core",
                         "note": f"no core large enough for an elevator on {'every floor' if n == storeys else f'{n} floor' + ('s' if n != 1 else '')}: a building of {storeys} storeys needs one, "
                                 f"in a core at least {ELEVATOR_CORE_M:g} m wide and deep (narrower cores are read as exit stairs alone)"})

    # what the program still lacks, and what was placed beyond it
    shortfall: list[dict] = []
    extra_n = sum(1 for fl in floors for z in fl["zones"] if z.get("unit") and z.get("extra"))
    if extra_n:
        warnings.append(f"{extra_n} home{'s are' if extra_n != 1 else ' is'} marked extra, drawn where the first plans had spare floor: not in the homes placed or the money "
                        "until the option's homes count them.")
    for b in prog["blocks"]:
        if b["key"] in UNIT_KEYS:
            n = sum(1 for fl in floors for z in fl["zones"] if z.get("unit") == b["key"] and not z.get("extra"))
            if n < b["count"]:
                shortfall.append({"block": b["key"], "label": b["label"], "units": b["count"] - n, "area_m2": round((b["count"] - n) * b["gross_m2_each"], 1)})
            elif n > b["count"]:
                warnings.append(f"{n - b['count']} more {b['label'].lower()} unit{'s' if n - b['count'] != 1 else ''} drawn than the option counts ({b['count']}): the option's unit mix is what the rules read")
        else:
            # an added program ("other") is told apart by its label
            # commercial space the architect drew is non-residential floor area: it counts toward that program
            same = ((lambda z: z["block"] == "other" and z["label"].strip().lower() == b["label"].strip().lower()) if b["key"] == "other"
                    else (lambda z: z["block"] in ("non_residential", "commercial")) if b["key"] == "non_residential" else (lambda z: z["block"] == b["key"]))
            placed = sum(z["area_m2"] for fl in floors for z in fl["zones"] if same(z))
            if placed + 1.0 < b["area_m2"] and b["key"] == "services":
                # services that do not fit at grade go below it with the parking, as the solver takes them
                warnings.append(f"{b['area_m2'] - placed:,.0f} m² of the services and bicycle storage are not on the ground floor; they are taken below grade with the parking, which is not on the plates.")
            elif placed + 1.0 < b["area_m2"]:
                shortfall.append({"block": b["key"], "label": b["label"], "area_m2": round(b["area_m2"] - placed, 1)})
    plate = {"x": round(x0, 2), "y": round(y0, 2), "width_m": round(W, 2), "depth_m": round(D, 2), "storeys": storeys, "floor_to_floor_m": f2f, "double_loaded": double, "unit_depth_m": round(strip, 2),
             "arrangement": "double" if double else "single",
             "stacking": "bays" if any(z.get("bay") for fl in floors for z in fl["zones"]) else "by hand"}
    # a plan kept from the solver's corridor across the plate: every corridor taller than it is wide, none ringing a core
    corrs_all = [z for fl in floors for z in fl["zones"] if z["block"] == "corridor"]
    # a plan kept from the solver's homes at the plate's two ends (its elevator core says so): read as it was laid out
    if _ends_plan(floors) and corrs_all:
        plate.update(arrangement="ends", double_loaded=False, unit_depth_m=round(max(0.0, min(z["y"] for z in corrs_all) - y0), 2))
        # its stairs (9 Dec 2026): a scissor stair, or one exit stair a floor (read under the single-exit allowance), or two
        exits = [[z for z in fl["zones"] if z["block"] == "core" and z.get("stairs") != "none"] for fl in floors if fl["zones"]]
        if any(z.get("stairs") == "scissor" for zs in exits for z in zs):
            plate["stairs"] = "scissor"
        elif exits and all(len(zs) == 1 for zs in exits):
            plate.update(stairs="single", single_exit=True)
        else:
            plate["stairs"] = "two"
    elif corrs_all and all(z["d"] > z["w"] for z in corrs_all):
        plate.update(arrangement="cross", corridor="across", unit_depth_m=round(max(0.0, (W - corr) / 2), 2))
    # a placement round a ringed core (the solver's point tower, kept or moved by hand) is still a point tower
    ring = next(((fl, z) for fl in floors for z in fl["zones"] if z["block"] == "core" and _ringed(z, [c for c in fl["zones"] if c["block"] == "corridor"])), None)
    if ring:
        c = ring[1]
        plate.update(arrangement="point", double_loaded=False, unit_depth_m=round(max(0.0, c["y"] - corr - y0), 2), side_depth_m=round(max(0.0, c["x"] - corr - x0), 2),
                     core_m=[c["w"], c["d"]])
    elif any(z["block"] == "core" and z.get("stairs") == "single" for fl in floors for z in fl["zones"]):
        plate.update(arrangement="walkup", double_loaded=False, unit_depth_m=round(D, 2))
    if go:
        homes = [z for fl in floors for z in fl["zones"] if z.get("home") is not None]
        plate.update(arrangement="ground_oriented", double_loaded=False, stacking="homes",
                     ground_oriented={"rows": len({z["y"] for z in homes}) or 1, "row_depth_m": round(max([z["d"] for z in homes] or [D]), 2), "courtyard_m": 0.0,
                                      "home_spans": sorted({z["levels"][1] - z["levels"][0] + 1 for z in homes}), "homes": "drawn by hand"})
    if grid_of(option):
        plate["grid"] = grid_of(option)
    # a home drawn narrower than its type's minimum width is a problem to fix, as a home under its area is (23 Nov
    # 2026, Kai); how deep it runs for its width stays a note (`proportions`). A walk-up's through homes are not held to it.
    if plate.get("arrangement") not in ("walkup", "ground_oriented"):
        for fl in floors:
            cuts = [v for v in fl["zones"] if v["block"] == "void"]
            for z in fl["zones"]:
                least = UNIT_MIN_WIDTH_M.get(z.get("unit") or "")
                if least and _wide_deep(z, x0, y0, W, D, voids=cuts)[0] + 0.05 < least:
                    where = "the ground floor" if fl["level"] == 0 else f"level {fl['level'] + 1}"
                    geometry.append({"kind": "narrow", "level": fl["level"], "block": z["block"], "x": z["x"], "y": z["y"],
                                     "note": f"a {z['label'].lower()} on {where} is {_wide_deep(z, x0, y0, W, D, voids=cuts)[0]:.1f} m wide, under the {least:g} m a {z['label'].lower()} needs along its window wall"})
    L = _assemble(site, option, ledger, massing, prog, plate, floors, shortfall, warnings, edited=True, geometry=geometry)
    # a home drawn by hand without window wall for its living room and every bedroom is a problem to fix, as a narrow
    # home is (8 Dec 2026, Kai: "each bedroom would require window space as does the living room"); an R1-1 form's homes
    # are the form's own (r11.py) and keep the note only
    if not option.get("_from_form"):
        narrow_at = {(g["level"], g.get("x"), g.get("y")) for g in geometry if g["kind"] == "narrow"}
        for s in (L.get("proportions") or {}).get("short_window") or []:
            if (s["level"], s["x"], s["y"]) in narrow_at:
                continue
            where = "the ground floor" if s["level"] == 0 else f"level {s['level'] + 1}"
            L["geometry"].append({"kind": "window", "level": s["level"], "block": s["unit"], "x": s["x"], "y": s["y"],
                                  "note": f"{_window_words(s['unit'], s['window_m'])}, on {where}"})
    # a mid-rise whose top storeys step back (massing's `upper`), kept through the block editor: the top floors' exits
    # are read on the top's own plate, as the solver reads them (`_solve_tower`), not on the larger floor below (9 Dec
    # 2026: the editor's check read a 128 m² top as a 389 m² floor needing two exits, where the solver's plan passed)
    up = None if pm.get("tower") else pm.get("upper")
    exits_rule = _find(ledger["results"], rule_id=EGRESS_RULE)
    if not go and isinstance(up, dict) and L.get("egress") and 0 < int(up.get("from_level") or 0) < storeys and exits_rule and exits_rule.get("values"):
        P = int(up["from_level"])
        sprk = option.get("sprinklered")
        if sprk is None:
            sprk = (option.get("layout") or {}).get("sprinklered")
        sprk_ = SPRINKLERED_DEFAULT if sprk is None else bool(sprk)
        top = {**plate, "x": float(up["x"]), "y": float(up["y"]), "width_m": float(up["w"]), "depth_m": float(up["d"]), "storeys": storeys - P}
        top.pop("corridor", None)
        ea = egress(L["floors"][:P], plate, prog, exits_rule["values"], sprk_)
        eb = egress(L["floors"][P:], top, prog, exits_rule["values"], sprk_)
        per = list(ea.get("floors") or []) + list(eb.get("floors") or [])
        overall = max((f["status"] for f in per), key=lambda s: _STATUS_RANK.get(s, 0)) if per else "pass"
        hi = "The top floor" if storeys - P == 1 else "The top floors"
        L["egress"] = {**ea, "floors": per, "status": overall, "sprinklered_is_placeholder": sprk is None,
                       "summary": f"The lower floors: {ea.get('summary') or ''} {hi}: {eb.get('summary') or ''}"}
    if go:
        # an R1-1 form's own access to its upper flats (r11.ACCESS, kept as option.r11.access by limits.r11_design)
        r11_ = option.get("r11") if isinstance(option.get("r11"), dict) else {}
        L["egress"] = _ground_egress(L["floors"], [], r11_.get("access") if isinstance(r11_.get("access"), str) else None)
    return L


def zones_of(L: dict) -> dict[str, list[dict]]:
    """A layout's placement in the form the option keeps (`layout.zones`): the editor starts from the solver's."""
    out: dict[str, list[dict]] = {}
    for fl in L["floors"]:
        out[str(fl["level"])] = [{k: z[k] for k in ("block", "x", "y", "w", "d")} | ({"accessible": True} if z.get("accessible") else {}) | ({"label": z["label"]} if z["block"] == "other" else {})
                                 | ({"stairs": z["stairs"]} if z.get("stairs") in ("scissor", "single", "none", "exterior", "beside") else {})
                                 | ({"lift": z["lift"]} if z.get("lift") else {}) | ({"open": True} if z.get("open") else {})
                                 | ({"bay": z["bay"]} if z.get("bay") else {}) | ({"entry": True} if z.get("entry") else {})
                                 | ({"name": z["name"]} if z.get("name") else {}) | ({"step": True} if z.get("step") else {})
                                 | ({"link": True} if z.get("link") else {}) | ({"storage": True} if z.get("storage") else {})
                                 | ({"extra": True} if z.get("extra") else {})
                                 | ({"home": z["home"], "levels": list(z["levels"])} if z.get("home") is not None and z.get("levels") else {})
                                 for z in fl["zones"] if z["block"] != "spare"]
    return out


def _check(rule: dict, floors: list[dict], prog: dict, shortfall: list[dict]) -> dict:
    """One adjacency rule read back from the placed zones: pass, conditional (held in part) or info (not in play)."""
    key = rule["block"]
    zones = [(fl, z) for fl in floors for z in fl["zones"]]
    out = {**rule, "status": "info", "note": ""}
    if key == "non_residential":
        zs = [(fl, z) for fl, z in zones if z["block"] in (key, "commercial")]
        if not zs:
            out["note"] = "no non-residential space in the option"
            return out
        ground = all(fl["level"] == 0 for fl, z in zs)
        street = any(z.get("side") == "front" for fl, z in zs)
        through = ground and street and any(z.get("side") == "rear" for fl, z in zs)
        ok = ground and street
        out.update(status="pass" if ok else "conditional",
                   note=("all of it on the ground floor, its front on the street" + (", running through to the lane side" if through else "")) if ok
                   else "some of it had to go above the ground floor: the ground plate is too small for the brief")
    elif key == "amenity":
        zs = [(fl, z) for fl, z in zones if z["block"] == key]
        if not zs:
            out["note"] = "no amenity in the program"
            return out
        ok = all(fl["level"] == 0 for fl, z in zs)
        out.update(status="pass" if ok else "conditional", note="on the ground floor beside the core, where the entry is" if ok else "part of the amenity is above the ground floor")
    elif key == "services":
        # (storage lockers on a floor of homes are not the building's services, 9 Dec 2026)
        zs = [(fl, z) for fl, z in zones if z["block"] == key and not z.get("storage")]
        if _ends_plan(floors):
            # the homes at the plate's two ends (`_ends_geometry`): the services take the room between the stairs
            ok = bool(zs) and all(fl["level"] == 0 for fl, _ in zs)
            inner = ok and all(z.get("side") == "front" and z["y"] > min(c["y"] for _, c in zones if c["block"] == "corridor") - 0.05 for _, z in zs)
            out.update(status="pass" if ok else "conditional", note=("on the ground floor, in the room between the stairs that has no window wall" if inner else
                                                                     "on the ground floor" if ok else "services could not all stay on the ground floor"))
            return out
        if any("lane" in z for _, z in zs):
            # the lane where the architect set it (`_solve` marks each services room standing against it)
            ok = all(fl["level"] == 0 and z.get("lane") for fl, z in zs)
            out.update(status="pass" if ok else "conditional", note="on the ground floor, against the lane" if ok else (
                "on the ground floor, but not all of it against the lane: no room was left at that side" if all(fl["level"] == 0 for fl, _ in zs) else "services could not all stay on the ground floor"))
            return out
        ok = bool(zs) and all(fl["level"] == 0 and z.get("side") == "rear" for fl, z in zs)
        # why they face the street, from the plate itself (17 Nov 2026: "single-loaded" was said of a double-loaded plate)
        double = any(z.get("side") == "rear" for fl, z in zones)
        street_why = "the lane side has no room left beside the core" if double else "the plate is single-loaded"
        out.update(status="pass" if ok else "conditional", note="on the ground floor, lane side" if ok else (f"on the ground floor but facing the street: {street_why}" if zs and all(fl["level"] == 0 for fl, _ in zs) else "services could not all stay on the ground floor"))
    elif key == "core" and any(z["block"] == "core" and z.get("stairs") == "single" for fl, z in zones):
        st = next(z for fl, z in zones if z["block"] == "core" and z.get("stairs") == "single")
        out.update(status="pass", note=f"a walk-up: one {st['w']:g} × {st['d']:g} m stair on the street side of every floor, no elevator, its landing behind it")
    elif key == "units" and any(z["block"] == "core" and z.get("stairs") == "single" for fl, z in zones):
        out.update(status="pass", note="every home opens off the stair's landing, the plate's full depth, with no corridor")
        if shortfall:
            out.update(status="conditional", note=out["note"] + "; " + ", ".join(f"{s.get('units', '')} {s['label'].lower()} ({s['area_m2']:,.0f} m²) did not fit".replace("  ", " ") for s in shortfall) + ": more storeys, a larger plate or a smaller program")
        return out
    elif key == "core" and any(z["block"] == "core" and z.get("stairs") == "exterior" for fl, z in zones):
        # one stair outside, between two buildings (ffm/stair_between.py, 8 Dec 2026)
        out.update(status="pass", note="one stair outside, in the courtyard between the two buildings, on every floor, reached by an open walkway along each building's face")
    elif key == "core" and _ends_plan(floors):
        # the homes at the plate's two ends (`_ends_geometry`), each row on its own corridor since 9 Dec 2026
        exits = [z for fl, z in zones if fl["level"] == zones[0][0]["level"] and z["block"] == "core" and z.get("stairs") != "none"]
        how = ("a scissor stair, one stair's door on each corridor, and the elevator beside it, a link joining the corridors" if any(z.get("stairs") == "scissor" for z in exits)
               else "one exit stair with the elevator beside it (the single-exit allowance)" if len(exits) == 1
               else "an exit stair on each side, each reaching both corridors, and the elevator")
        out.update(status="pass", note=f"between the homes at the street end and the lane end, each row on a corridor: {how}")
    elif key == "units" and _ends_plan(floors):
        sides = {z.get("side") for fl, z in zones if z.get("unit")}
        ok = sides >= {"front", "rear"}
        out.update(status="pass" if ok else "conditional", note="homes across the plate at its street end and its lane end, the core between them" if ok else "homes at one end of the plate only")
        if shortfall:
            out.update(status="conditional", note=out["note"] + "; " + ", ".join(f"{s.get('units', '')} {s['label'].lower()} ({s['area_m2']:,.0f} m²) did not fit".replace("  ", " ") for s in shortfall) + ": more storeys, a larger plate or a smaller program")
        return out
    elif key == "core":
        n_cores = max((sum(1 for z in fl["zones"] if z["block"] == "core") for fl in floors), default=0)
        sc = next(((fl, z) for fl, z in zones if z["block"] == "core" and z.get("stairs") == "scissor"), None)
        ringed = bool(sc) and _ringed(sc[1], [z for z in sc[0]["zones"] if z["block"] == "corridor"])
        out.update(status="pass", note=(f"one {sc[1]['w']:g} × {sc[1]['d']:g} m core at the centre of every floor holding a scissor stair, the corridor round it and the homes round that"
                                        if ringed else f"one core at the centre of every floor, {sc[1]['w']:g} m along the corridor to hold a scissor stair, the corridor along it"
                                        if sc else (("the elevators' core" if any(z["block"] == "core" and z.get("stairs") == "none" for _, z in zones)
                                                     else "a core of an exit stair and the elevators beside it" if any(z["block"] == "core" and z.get("stairs") == "beside" for _, z in zones)
                                                     else "one core bay")
                                                    + (" toward the lane on every floor, " if any(z.get("toward") == "lane" for _, z in zones if z["block"] == "core")
                                                       else " at the centre of every floor, ")
                                                    + ("on the corridor" if any(z["block"] == "core" and z.get("stairs") in ("none", "beside") for _, z in zones) else "the corridor through it")))
                   + (", and an exit stair at each end of the corridor" if n_cores >= 3 else ""))
    elif key == "units":
        sides = {z.get("side") for fl, z in zones if z.get("unit")}
        ok = sides >= {"front", "rear"}
        out.update(status="pass" if ok else "conditional", note="units on both sides of the corridor" if ok else "units on the street side only: the plate is too shallow for a double-loaded corridor")
        if shortfall:
            out.update(status="conditional", note=out["note"] + "; " + ", ".join(f"{s.get('units', '')} {s['label'].lower()} ({s['area_m2']:,.0f} m²) did not fit".replace("  ", " ") for s in shortfall) + ": more storeys, a larger plate or a smaller program")
        return out
    elif key == "three_bed_plus":
        # four-bedroom homes (5 Dec 2026) are family homes with the three-bedroom ones
        fam = [fl["level"] for fl, z in zones if z.get("unit") in FAMILY_KEYS]
        small = [fl["level"] for fl, z in zones if z.get("unit") in ("studio", "one_bed")]
        word = "three- and four-bedroom" if any(z.get("unit") == "four_bed" for fl, z in zones) else "three-bedroom"
        if not fam:
            out["note"] = "no three-bedroom units in the mix"
            return out
        # stacked in bays (the zones carry `bay`): the rule holds where the three-bedroom bays start at the lowest floor
        # that has homes; placed floor by floor, where they sit under the smaller homes
        stacked = any(z.get("bay") for fl, z in zones if z.get("unit") in FAMILY_KEYS)
        if stacked:
            lowest = min(fl["level"] for fl, z in zones if z.get("unit"))
            bays = len({z["bay"] for fl, z in zones if z.get("unit") in FAMILY_KEYS and z.get("bay")})
            ok = min(fam) <= lowest + 1
            out.update(status="pass" if ok else "conditional",
                       note=f"{word} homes stacked in {bays} bay{'s' if bays != 1 else ''}, levels {min(fam) + 1} to {max(fam) + 1}" + ("" if ok else ", starting above the lowest floor of homes"))
            return out
        ok = not small or max(fam) <= min(small) + 1
        out.update(status="pass" if ok else "conditional", note=f"{word} units on levels {min(fam) + 1} to {max(fam) + 1}" + ("" if ok else ", above some smaller units"))
    elif key == "accessible":
        acc = [(fl, z) for fl, z in zones if z.get("accessible")]
        if not acc:
            out["note"] = "no accessible units stated on the option"
            return out
        # where they are, floor by floor (17 Nov 2026: "7 accessible units on the ground floor" of a ground floor of 3 homes)
        by: dict[int, int] = {}
        for fl, _ in acc:
            by[fl["level"]] = by.get(fl["level"], 0) + 1
        where = lambda lv: "the ground floor" if lv == 0 else f"level {lv + 1}"
        lv = min(by)
        note = (f"{len(acc)} accessible unit{'s' if len(acc) != 1 else ''} on {where(lv)}, nearest the core" if len(by) == 1
                else f"{len(acc)} accessible units from {where(lv)} ({by[lv]} there) to {where(max(by))}, nearest the core")
        out.update(status="pass", note=note)
    return out


# ---------------------------------------------------------------- the drawings

def _esc(s: Any) -> str:
    return str(s).replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")


def _svg_open(w: float, h: float, title: str) -> list[str]:
    return [f'<svg xmlns="http://www.w3.org/2000/svg" width="{w:.0f}" height="{h:.0f}" viewBox="0 0 {w:.0f} {h:.0f}" font-family="IBM Plex Sans, Helvetica, Arial, sans-serif" font-size="12" fill="{TONES["ink"]}" role="img" aria-label="{_esc(title)}">',
            f'<rect width="100%" height="100%" fill="{TONES["paper"]}"/>']


# Text is measured, not guessed, before it is placed (20 Nov 2026, an architect's review at 1600 px: labels printed over
# each other, ran off the sheet and were cut mid-word). IBM Plex Sans averages about 0.55 em a character; 0.6 is taken,
# so a measured label never runs longer than its box.
EM_PER_CHAR = 0.6

# Short names for the blocks where the full name does not fit its box, and the key that spells them out
BLOCK_SHORT = {"four_bed": "4B", "three_bed_plus": "3B", "two_bed": "2B", "one_bed": "1B", "studio": "ST", "core": "C", "corridor": "CR", "services": "SV",
               "amenity": "AM", "non_residential": "NR", "spare": "SP", "design_space": "DS", "commercial": "CM", "void": "V", "other": "OT",
               "stall": "P", "aisle": "DA", "ramp": "RP", "storage": "LK"}


def _metres(x: float) -> str:
    """A height as the sheets print it: to the centimetre where the massing has one, rounded half up, trailing zeros
    dropped to one decimal (88.45 stays 88.45, where "{:.1f}" printed 88.5 or, for 88.449999…, 88.4; 22.3 stays 22.3;
    a floor at 9.15 m reads +9.15). Pure."""
    from decimal import ROUND_HALF_UP, Decimal
    d = Decimal(repr(round(float(x), 9))).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)
    s = f"{d:.2f}"
    return s[:-1] if s.endswith("0") else s


def _tw(text: Any, size: float) -> float:
    """A label's width in px at this font size, measured generously. Pure."""
    return len(str(text)) * size * EM_PER_CHAR


def _fit(options: list[str], room: float, size: float) -> str | None:
    """The first of the labels that fits `room` px at this size, or None. Pure."""
    return next((t for t in options if t and _tw(t, size) + 4 <= room), None)


def _count_word(n: int) -> str:
    """A small count in words, as a sentence says it. Pure."""
    return {2: "two", 3: "three", 4: "four", 5: "five"}.get(n, str(n))


def _legend(x: float, y: float, keys: list[str], max_w: float = 10_000.0, short: bool = False) -> tuple[list[str], float]:
    """The key: a swatch and the block's name (with its short name where the drawing uses one), wrapped to `max_w` px.
    Returns the elements and the height it took. Pure."""
    out: list[str] = []
    cx, cy, row = x, y, 18
    for k in keys:
        word = BLOCK_LABEL.get(k, k) + (f" · {BLOCK_SHORT[k]}" if short and k in BLOCK_SHORT else "")
        w = 16 + _tw(word, 11) + 14
        if cx > x and cx + w > x + max_w:
            cx, cy = x, cy + row
        out.append(f'<rect x="{cx:.1f}" y="{cy - 9:.1f}" width="12" height="12" fill="{TONES[k]}" stroke="{TONES["muted"]}" stroke-width="0.8"/>')
        out.append(f'<text x="{cx + 16:.1f}" y="{cy + 1:.1f}" fill="{TONES["muted"]}" font-size="11">{_esc(word)}</text>')
        cx += w
    return out, cy - y + row


def _foot(lines: list[str], x: float, y: float, max_w: float | None = None, size: float = 12) -> list[str]:
    """The notes under a sheet, one line each, wrapped to `max_w` px where given so none runs off the sheet."""
    if max_w:
        per = max(30, int(max_w / (size * EM_PER_CHAR)))
        lines = [ln2 for ln in lines for ln2 in (_wrap_words(ln, per) or [""])]
    return [f'<text x="{x:.1f}" y="{y + i * 16:.1f}" font-size="{size:g}" fill="{TONES["ink"]}">{_esc(ln)}</text>' for i, ln in enumerate(lines)]


def _foot_lines(lines: list[str], max_w: float, size: float = 12) -> int:
    """How many lines `_foot` takes for these notes at this width. Pure."""
    per = max(30, int(max_w / (size * EM_PER_CHAR)))
    return sum(len(_wrap_words(ln, per) or [""]) for ln in lines)


def _scale_bar(x: float, y: float, scale: float, max_px: float = 140.0) -> tuple[list[str], float]:
    """A two-half scale bar from (x, y), the bar's top-left: the longest round length that fits `max_px` at `scale` px
    a metre, its halves dark and light, labelled 0, the half and the whole in metres. Returns the elements and the
    width it took, its end label included. Pure."""
    L = next((v for v in (200, 100, 50, 20, 10, 5, 2, 1) if v * scale <= max_px), 1)
    w = L * scale
    half = f"{L / 2:g}"
    out = [f'<rect x="{x:.1f}" y="{y:.1f}" width="{w / 2:.1f}" height="5" fill="{TONES["ink"]}"/>',
           f'<rect x="{x + w / 2:.1f}" y="{y:.1f}" width="{w / 2:.1f}" height="5" fill="{TONES["paper"]}" stroke="{TONES["ink"]}" stroke-width="0.8"/>',
           f'<text x="{x:.1f}" y="{y + 16:.1f}" font-size="9.5" text-anchor="middle" fill="{TONES["muted"]}">0</text>',
           f'<text x="{x + w / 2:.1f}" y="{y + 16:.1f}" font-size="9.5" text-anchor="middle" fill="{TONES["muted"]}">{half}</text>',
           f'<text x="{x + w:.1f}" y="{y + 16:.1f}" font-size="9.5" text-anchor="middle" fill="{TONES["muted"]}">{L:g} m</text>']
    return out, w + _tw(f"{L:g} m", 9.5) / 2


def _north(cx: float, cy: float, bearing: float, r: float = 11.0) -> list[str]:
    """A north arrow at (cx, cy) on a sheet drawn with the street at the bottom: `bearing` is the bearing of the
    drawing's x axis (along the frontage) clockwise from north, and its up is the y axis, 90° anticlockwise of it, so
    north stands 90 - bearing degrees clockwise from up (as the page's northArrow, figures/common.js). The N stays
    upright beyond the tip. Pure."""
    rot = 90.0 - bearing
    t = math.radians(rot)
    d = r + 9
    nx, ny = cx + d * math.sin(t), cy - d * math.cos(t) + 4
    return [f'<g transform="rotate({rot:.1f} {cx:.1f} {cy:.1f})"><circle cx="{cx:.1f}" cy="{cy:.1f}" r="{r:.1f}" fill="{TONES["paper"]}" stroke="{TONES["muted"]}" stroke-width="0.8"/>'
            f'<polygon points="{cx:.1f},{cy - r * 0.92:.1f} {cx + r * 0.42:.1f},{cy + r * 0.55:.1f} {cx:.1f},{cy + r * 0.2:.1f} {cx - r * 0.42:.1f},{cy + r * 0.55:.1f}" fill="{TONES["ink"]}"/></g>',
            f'<text x="{nx:.1f}" y="{ny:.1f}" font-size="11" font-weight="600" text-anchor="middle" fill="{TONES["ink"]}">N</text>']


def _spread(labels: list[tuple[float, str, str]], gap: float = 12.0, top: float = -1e9, bottom: float = 1e9) -> list[tuple[float, float, str, str]]:
    """Labels at their heights (y, text, colour) pushed apart so no two are closer than `gap` px, kept between `top`
    and `bottom`: returns (y wanted, y drawn, text, colour), in order down the sheet. Pure."""
    ls = sorted(labels, key=lambda t: t[0])
    ys = [max(top, y) for y, _, _ in ls]
    for i in range(1, len(ys)):
        ys[i] = max(ys[i], ys[i - 1] + gap)
    over = ys[-1] - bottom if ys else 0
    if over > 0:
        ys = [y - over for y in ys]
        for i in range(len(ys) - 2, -1, -1):
            ys[i] = min(ys[i], ys[i + 1] - gap)
    return [(ls[i][0], ys[i], ls[i][1], ls[i][2]) for i in range(len(ls))]


def _stamp_line(L: dict) -> str:
    # the run's stamp stays in the ledger and the memo's title block; on the drawing it read as machine text, and so
    # did the ISO date (24 Nov 2026)
    return f'Rules as of {date_words(L["as_of"])} · drawn from the option and the massing, not a design'


def svg_stacking(L: dict) -> str:
    """The stacking diagram: one bar per floor, top floor first, its length the plate and its segments the blocks
    in proportion to the area they take on that floor."""
    floors = L["floors"]
    pad, bar_h, gap = 48, 26, 8
    bar_w = 520
    mark_w = 64          # the level marks to the right of the bars
    n = len(floors)
    f2f = float(L["plate"].get("floor_to_floor_m") or 0)
    lines = [f'{L["units_placed"]} of {L["units_total"]} units placed on {n} floors of {L["plate"]["width_m"]} × {L["plate"]["depth_m"]} m ({L["plate"]["width_m"] * L["plate"]["depth_m"]:,.0f} m² each)'
             + (f', and {L["units_extra"]} more drawn where the floor was spare' if L.get("units_extra") else ""),
             *(f'Did not fit:{s["label"]}{" × " + str(s["units"]) if s.get("units") else ""}, {s["area_m2"]:,.0f} m²' for s in L["shortfall"]),
             "A segment too short for its name carries its short name from the key, or none; the levels at the right are each floor's height above the ground floor.",
             _stamp_line(L)]
    width = pad + 80 + bar_w + mark_w + pad
    keys = ["non_residential", "amenity", "services", "core", "corridor", "four_bed", "three_bed_plus", "two_bed", "one_bed", "studio", "spare"]
    legend, leg_h = _legend(pad, 0, keys, width - 2 * pad, short=True)
    bars_bottom = pad + 24 + n * (bar_h + gap)
    foot_y = bars_bottom + 18 + leg_h + 14
    height = foot_y + 16 * _foot_lines(lines, width - 2 * pad) + 16
    out = _svg_open(width, height, "Stacking diagram")
    out.append(f'<text x="{pad}" y="{pad - 4}" font-size="14" font-weight="600">Stacking · top floor first, each bar one plate</text>')
    out.append(f'<text x="{pad + 80 + bar_w + 8}" y="{pad + 14}" font-size="9.5" fill="{TONES["muted"]}">level</text>')
    order = {k: i for i, k in enumerate(keys)}
    for i, fl in enumerate(reversed(floors)):
        y = pad + 24 + i * (bar_h + gap)
        total = sum(z["area_m2"] for z in fl["zones"]) or 1
        x = pad + 80
        out.append(f'<text x="{pad}" y="{y + bar_h / 2 + 4:.1f}" font-size="11" fill="{TONES["muted"]}">{_esc(fl["name"])}</text>')
        agg: dict[str, float] = {}
        for z in fl["zones"]:
            agg[z["block"]] = agg.get(z["block"], 0) + z["area_m2"]
        for k in sorted(agg, key=lambda k: order.get(k, 99)):
            w = bar_w * agg[k] / total
            out.append(f'<rect x="{x:.1f}" y="{y}" width="{w:.1f}" height="{bar_h}" fill="{TONES.get(k, TONES["other"])}" stroke="{TONES["paper"]}" stroke-width="1"/>')
            # the full name where it fits, else the key's short name, else nothing (20 Nov 2026: "Core (stair",
            # "Two-bedroo" and "Non-resi" were cut mid-word)
            cnt = sum(1 for z in fl["zones"] if z["block"] == k and z.get("unit"))
            tail = f" × {cnt}" if cnt else ""
            lab = _fit([BLOCK_LABEL.get(k, k) + tail, BLOCK_SHORT.get(k, "") + tail, BLOCK_SHORT.get(k, "")], w - 4, 10)
            if lab:
                out.append(f'<text x="{x + 4:.1f}" y="{y + bar_h / 2 + 4}" font-size="10" fill="{TONES["ink"]}">{_esc(lab)}</text>')
            x += w
        # the level mark: the floor's height above the ground floor
        z = float(fl.get("z", fl["level"] * f2f) or 0)
        out.append(f'<line x1="{pad + 80 + bar_w + 2}" y1="{y + bar_h}" x2="{pad + 80 + bar_w + 8}" y2="{y + bar_h}" stroke="{TONES["muted"]}" stroke-width="0.8"/>')
        out.append(f'<text x="{pad + 80 + bar_w + 10}" y="{y + bar_h + 3:.1f}" font-size="9.5" fill="{TONES["muted"]}">+{_metres(z)} m</text>')
    out += _shift(legend, 0, bars_bottom + 18)
    out += _foot(lines, pad, foot_y, width - 2 * pad)
    out.append("</svg>")
    return "\n".join(out)


def _shift(elements: list[str], dx: float, dy: float) -> list[str]:
    """Elements drawn at an origin of (0, 0) moved to (dx, dy), as one group. Pure."""
    return [f'<g transform="translate({dx:.1f} {dy:.1f})">'] + elements + ["</g>"]


STATUS_TONE = {"pass": "#2f7d4a", "conditional": "#9a6b00", "fail": "#c81e1e", "uncertain": "#a3640c", "info": "#5f6672"}
# a yard drawn under the schedule's minimum on the code site plan, a variance asked (9 Dec 2026, Kai: "highlight in red")
VARIANCE_TONE = "#c81e1e"
TREAD_M = 0.28        # a tread's going, for drawing the stairs only
DOOR_M = 0.9          # a door leaf, for drawing only


def _stair_boxes(z: dict, zones: list[dict]) -> list[dict]:
    """The stairs drawn in a core zone, in plate metres: {x, y, w, d, kind, doors: [(x, y, face)]}, where `face` is the
    side of the box the door is on ("x0", "x1", "y0", "y1"). The stairs stand in the part of the core the corridor does
    not cross; a walk-up's one stair is the zone itself, its door on the landing; a scissor stair runs the core's width
    along the corridor, doors at its two ends (a point tower's on the faces the ring corridor passes); a core a bay wide
    holds a stair at each end, a narrower one a stair. Pure."""
    stair_w, _ = LAYOUT_ASSUMPTIONS["stair_width_m"]
    bay, _ = LAYOUT_ASSUMPTIONS["core_bay_m"]
    x, y, w, d = z["x"], z["y"], z["w"], z["d"]
    shaft, _ = LAYOUT_ASSUMPTIONS["lift_shaft_m"]
    car = lambda cx, cy, ld: {"x": cx + (shaft - 2.0) / 2, "y": cy, "w": 2.0, "d": ld, "kind": "lift", "doors": []}    # a car in its shaft
    corrs = [c for c in zones if c["block"] == "corridor"]
    # a core on a corridor that runs across the plate (the corridor taller than it is wide, and no ring round the
    # core): the stairs as they stand with the plan turned a quarter, turned back, their doors on the faces that become
    crossing = [c for c in corrs if _touches(c, z)]
    if crossing and all(c["d"] > c["w"] for c in crossing) and not _ringed(z, corrs):
        face = {"x0": "y0", "x1": "y1", "y0": "x0", "y1": "x1"}
        return [{"x": b["y"], "y": b["x"], "w": b["d"], "d": b["w"], "kind": b["kind"], "doors": [(dy, dx, face[f]) for dx, dy, f in b["doors"]]}
                for b in _stair_boxes(_t(z), [_t(c) for c in zones])]
    if z.get("stairs") == "none":       # an elevator core: the cars, no stair
        n = max(1, lift_room(z, zones))
        a, b = _faced(z, corrs)
        ld = min(2.2, d)
        if n == 1 and (a is None) == (b is None):      # between two corridors, or on none: the car at its middle
            lw = min(2.0, w)
            return [{"x": x + (w - lw) / 2, "y": y + (d - ld) / 2, "w": lw, "d": ld, "kind": "lift", "doors": []}]
        # a row of cars against the corridor they open onto, which is their lobby
        pitch = w / n
        lw = min(2.0, max(0.5, pitch - 0.4))
        cy = y if (a is not None and b is None) else (y + d - ld if (b is not None and a is None) else y + (d - ld) / 2)
        return [{"x": x + pitch * i + (pitch - lw) / 2, "y": cy, "w": lw, "d": ld, "kind": "lift", "doors": []} for i in range(n)]
    if z.get("stairs") == "scissor" and _ringed(z, corrs):
        # a point tower's core, the corridor round it (9 Dec 2026, Kai: "if using scissor stairs, why are they drawn as
        # being in the elevator ... they should be accesible from a core"): the scissor stair's shaft across the core's
        # shorter way at its middle, a door at each end on the core's opposite faces, and the elevators beside it in
        # their own shafts, opening onto the corridor on the street side. Worked out with the core's longer way along x.
        n = _lifts_drawn(z) if z.get("lift") is not None else min(2, lift_room(z))
        ds = STAIR_ASSUMPTIONS["scissor_stair_m"][0][1]
        turn = d > w + 0.05
        bx, by, bw, bd = (y, x, d, w) if turn else (x, y, w, d)
        ds = min(ds, bd)
        if bw <= STAIR_ASSUMPTIONS["scissor_stair_m"][0][0] + 1.0:
            # a compact core, no longer than the stair's own shaft (9 Dec 2026, Kai's reference, a scissor stair at the
            # middle of the core with an elevator bank on each side of it): the stair along the core's length, a door at
            # each end on the corridor beside the core, and the elevators in a row in front of it and behind it, each
            # row opening onto the corridor it faces. A core too shallow for a row on both sides (under a car's depth
            # each) has the stair at its back and one row in front.
            per = int(bw / shaft + 1e-6)
            both = (bd - ds) / 2 >= 2.0 - 1e-6
            sy = by + (bd - ds) / 2 if both else by + bd - ds
            boxes = [{"x": bx, "y": sy, "w": bw, "d": ds, "kind": "scissor", "doors": [(bx, sy + ds / 2 - DOOR_M / 2, "x0"), (bx + bw, sy + ds / 2 - DOOR_M / 2, "x1")]}]
            ld = min(2.2, sy - by)
            if ld >= 1.2 and per:
                n = min(n, per * (2 if both else 1))
                front = min(per, (n + 1) // 2 if both else n)
                boxes += [car(bx + (bw - front * shaft) / 2 + i * shaft, by, ld) for i in range(front)]
                boxes += [car(bx + (bw - (n - front) * shaft) / 2 + i * shaft, by + bd - ld, ld) for i in range(n - front)]
        else:
            # a longer core: the stair across it at the middle of its length, the elevators beside the stair
            sx = bx + (bw - ds) / 2
            boxes = [{"x": sx, "y": by, "w": ds, "d": bd, "kind": "scissor", "doors": [(sx + (ds - DOOR_M) / 2, by, "y0"), (sx + (ds - DOOR_M) / 2, by + bd, "y1")]}]
            room = int((sx - bx) / shaft + 1e-6)
            ld = min(2.2, bd)
            for i in range(min(n, 2 * room)):
                boxes.append(car(sx - (i + 1) * shaft if i < room else sx + ds + (i - room) * shaft, by, ld))
        if not turn:
            return boxes
        face = {"x0": "y0", "x1": "y1", "y0": "x0", "y1": "x1"}
        return [{"x": b["y"], "y": b["x"], "w": b["d"], "d": b["w"], "kind": b["kind"], "doors": [(dy, dx, face[f]) for dx, dy, f in b["doors"]]} for b in boxes]
    # the corridor crossing the core along x: the stairs go in the core's longer part beside it
    y0, y1 = y, y + d
    for c in corrs:
        if c["x"] < x + w - 0.05 and c["x"] + c["w"] > x + 0.05 and c["y"] < y1 - 0.05 and c["y"] + c["d"] > y0 + 0.05:
            front, back = c["y"] - y0, y1 - (c["y"] + c["d"])
            if back >= front:
                y0 = c["y"] + c["d"]
            else:
                y1 = c["y"]
    face_y = "y0" if any(abs(c["y"] + c["d"] - y0) < 0.1 and c["x"] < x + w and c["x"] + c["w"] > x for c in corrs) else "y1"
    run = min(5.5, max(0.0, y1 - y0))
    if run < 1.0:
        return []
    by = y0 if face_y == "y0" else y1 - run
    if z.get("stairs") == "single":
        land = next((c for c in corrs if abs(c["y"] - (y + d)) < 0.1 or abs(c["y"] + c["d"] - y) < 0.1), None)
        face = "y1" if land is None or land["y"] >= y + d - 0.1 else "y0"
        return [{"x": x, "y": y, "w": w, "d": d, "kind": "switchback", "doors": [(x + 0.15, y + d if face == "y1" else y, face)]}]
    if z.get("stairs") == "scissor" and _scissor_between(z, corrs) is not None:
        # between two corridors (`_ends_geometry`): the shaft fills the core, a door at each end on opposite faces
        return [{"x": x, "y": y, "w": w, "d": d, "kind": "scissor", "doors": [(x + 0.15, y, "y0"), (x + w - 0.15 - DOOR_M, y + d, "y1")]}]
    # the elevators stand in a row at the core's high end, past its stairs, against the corridor: never between two
    # stairs (9 Dec 2026, Kai; `_core_stairs_along`)
    ld = min(2.2, run)
    lifts_at = lambda n: [car(x + w - (n - i) * shaft, by if face_y == "y0" else by + run - ld, ld) for i in range(n)]
    if z.get("stairs") == "scissor":
        # along a corridor (9 Dec 2026: the stair ran the core's face and no elevator was drawn): the elevators on the
        # corridor, which is their lobby, and the stair's shaft behind them, entered at its two ends from a vestibule
        # at each end of the core, so the two exits' doors stand the core's length apart. A core too shallow for
        # both keeps the stair on the corridor, a door at each end.
        sd = min(STAIR_ASSUMPTIONS["scissor_stair_m"][0][1], max(0.0, y1 - y0))
        vest = 1.4
        n = min(_lifts_drawn(z) if z.get("lift") is not None else lift_room(z, zones), max(0, int((w - 2 * vest) / shaft + 1e-6)))
        if n and y1 - y0 >= shaft + sd - 1e-6 and w - 2 * vest >= STAIR_ASSUMPTIONS["scissor_stair_m"][0][0] - 1e-6:
            sy = y0 + shaft if face_y == "y0" else y1 - shaft - sd
            lx = x + (w - n * shaft) / 2
            return ([{"x": x + vest, "y": sy, "w": w - 2 * vest, "d": sd, "kind": "scissor",
                      "doors": [(x + vest, sy + sd / 2 - DOOR_M / 2, "x0"), (x + w - vest, sy + sd / 2 - DOOR_M / 2, "x1")]}]
                    + [car(lx + i * shaft, y0 if face_y == "y0" else y1 - ld, ld) for i in range(n)])
        sy = y0 if face_y == "y0" else y1 - sd
        doors = [(x + 0.15, sy if face_y == "y0" else sy + sd, face_y), (x + w - 0.15 - DOOR_M, sy if face_y == "y0" else sy + sd, face_y)]
        return [{"x": x, "y": sy, "w": w, "d": sd, "kind": "scissor", "doors": doors}]
    fy = by if face_y == "y0" else by + run
    if z.get("stairs") == "beside":
        # an exit stair with the elevators beside it, three stairs a floor (`three_stairs`): the stair at the core's low
        # end, its door on the corridor, the elevators in a row past it against the corridor, their lobby
        sw = min(w, stair_w)
        n = max(0, min(lift_room(z, zones), int((w - sw) / shaft + 1e-6)))
        return [{"x": x, "y": by, "w": sw, "d": run, "kind": "switchback", "doors": [(x + 0.15, fy, face_y)]}] + lifts_at(n)
    if not z.get("stairs") and w + 1e-6 < bay and all(_faced(z, corrs)):
        # one exit stair between two corridors (`_ends_geometry`, 9 Dec 2026): its flights fill the core, a door on each
        return [{"x": x, "y": y, "w": w, "d": d, "kind": "switchback", "doors": [(x + 0.15, y, "y0"), (x + w - 0.15 - DOOR_M, y + d, "y1")]}]
    if w + 1e-6 >= bay:
        n = _core_stairs_along(z, zones)[2]
        x2 = x + w - n * shaft - stair_w
        return [{"x": x, "y": by, "w": stair_w, "d": run, "kind": "switchback", "doors": [(x + 0.15, fy, face_y)]},
                {"x": x2, "y": by, "w": stair_w, "d": run, "kind": "switchback", "doors": [(x2 + stair_w - 0.15 - DOOR_M, fy, face_y)]}] + lifts_at(n)
    sw = min(w, stair_w + 0.4)
    return [{"x": x + (w - sw) / 2, "y": by, "w": sw, "d": run, "kind": "switchback", "doors": [(x + (w - sw) / 2 + 0.15, fy, face_y)]}]


def _draw_stair(out: list[str], s: dict, P, scale: float) -> None:
    """One stair in plan: its outline, the treads, the flights' divider (a switchback) or the crossing of two flights
    (a scissor stair), and an exit door on the corridor or landing side with its swing. `P(x, y)` gives sheet px."""
    x0, y0 = P(s["x"], s["y"] + s["d"])
    w, d = s["w"] * scale, s["d"] * scale
    out.append(f'<rect x="{x0:.1f}" y="{y0:.1f}" width="{w:.1f}" height="{d:.1f}" fill="{TONES["paper"]}" stroke="{TONES["ink"]}" stroke-width="0.9"/>')
    if s["kind"] == "lift":    # the elevator shaft, crossed
        out.append(f'<path d="M{x0:.1f} {y0:.1f}L{x0 + w:.1f} {y0 + d:.1f}M{x0:.1f} {y0 + d:.1f}L{x0 + w:.1f} {y0:.1f}" stroke="{TONES["muted"]}" stroke-width="0.6" fill="none"/>')
        return
    along_y = s["d"] >= s["w"]
    length, across = (s["d"], s["w"]) if along_y else (s["w"], s["d"])
    land = min(1.2, length / 4)
    step = TREAD_M * scale
    while step < 2.6:      # never denser than a line every 2.6 px
        step *= 2
    t = land * scale
    lines = []
    while t <= (length - land) * scale + 1e-6:
        if along_y:
            lines.append(f"M{x0:.1f} {y0 + t:.1f}h{w:.1f}")
        else:
            lines.append(f"M{x0 + t:.1f} {y0:.1f}v{d:.1f}")
        t += step
    if lines:
        out.append(f'<path d="{"".join(lines)}" stroke="{TONES["muted"]}" stroke-width="0.5" fill="none"/>')
    if s["kind"] == "scissor":
        # two stairs in one shaft: the wall between them along its whole length, and an arrow up each flight, one each
        # way (9 Dec 2026: the two flights were drawn crossed, corner to corner, which read as an elevator's shaft)
        a = min(5.0, 0.3 * min(w, d))
        if along_y:
            xm, q1, q3 = x0 + w / 2, x0 + w / 4, x0 + 3 * w / 4
            ya, yb = y0 + land * scale, y0 + d - land * scale
            out.append(f'<line x1="{xm:.1f}" y1="{y0:.1f}" x2="{xm:.1f}" y2="{y0 + d:.1f}" stroke="{TONES["ink"]}" stroke-width="1.4"/>')
            out.append(f'<path d="M{q1:.1f} {yb:.1f}L{q1:.1f} {ya:.1f}M{q1 - a / 2:.1f} {ya + a:.1f}L{q1:.1f} {ya:.1f}L{q1 + a / 2:.1f} {ya + a:.1f}'
                       f'M{q3:.1f} {ya:.1f}L{q3:.1f} {yb:.1f}M{q3 - a / 2:.1f} {yb - a:.1f}L{q3:.1f} {yb:.1f}L{q3 + a / 2:.1f} {yb - a:.1f}" stroke="{TONES["ink"]}" stroke-width="0.7" fill="none"/>')
        else:
            ym, q1, q3 = y0 + d / 2, y0 + d / 4, y0 + 3 * d / 4
            xa, xb = x0 + land * scale, x0 + w - land * scale
            out.append(f'<line x1="{x0:.1f}" y1="{ym:.1f}" x2="{x0 + w:.1f}" y2="{ym:.1f}" stroke="{TONES["ink"]}" stroke-width="1.4"/>')
            out.append(f'<path d="M{xa:.1f} {q1:.1f}L{xb:.1f} {q1:.1f}M{xb - a:.1f} {q1 - a / 2:.1f}L{xb:.1f} {q1:.1f}L{xb - a:.1f} {q1 + a / 2:.1f}'
                       f'M{xb:.1f} {q3:.1f}L{xa:.1f} {q3:.1f}M{xa + a:.1f} {q3 - a / 2:.1f}L{xa:.1f} {q3:.1f}L{xa + a:.1f} {q3 + a / 2:.1f}" stroke="{TONES["ink"]}" stroke-width="0.7" fill="none"/>')
    elif along_y:
        out.append(f'<line x1="{x0 + w / 2:.1f}" y1="{y0 + land * scale:.1f}" x2="{x0 + w / 2:.1f}" y2="{y0 + d - land * scale:.1f}" stroke="{TONES["ink"]}" stroke-width="0.8"/>')
    else:
        out.append(f'<line x1="{x0 + land * scale:.1f}" y1="{y0 + d / 2:.1f}" x2="{x0 + w - land * scale:.1f}" y2="{y0 + d / 2:.1f}" stroke="{TONES["ink"]}" stroke-width="0.8"/>')
    r = min(DOOR_M, across * 0.45) * scale
    for (hx, hy, face) in s["doors"]:
        X, Y = P(hx, hy)
        # the leaf swings into the stair; the arc drawn as points, so no sweep flag can turn it the wrong way
        if face in ("y0", "y1"):
            sy = -1 if face == "y0" else 1          # y0 is the box's street-side face, the lower edge on the sheet
            pts = [(X + r * math.cos(a), Y + sy * r * math.sin(a)) for a in (i * math.pi / 12 for i in range(7))]
            out.append(f'<line x1="{X:.1f}" y1="{Y:.1f}" x2="{X + r:.1f}" y2="{Y:.1f}" stroke="{TONES["paper"]}" stroke-width="1.6"/>')
            out.append(f'<path d="M{X:.1f} {Y + sy * r:.1f}L{X:.1f} {Y:.1f}M' + "L".join(f"{a:.1f} {b:.1f}" for a, b in pts) + f'" stroke="{TONES["ink"]}" stroke-width="0.7" fill="none"/>')
        else:
            sx = 1 if face == "x0" else -1
            pts = [(X + sx * r * math.sin(a), Y - r * math.cos(a)) for a in (i * math.pi / 12 for i in range(7))]
            out.append(f'<line x1="{X:.1f}" y1="{Y:.1f}" x2="{X:.1f}" y2="{Y - r:.1f}" stroke="{TONES["paper"]}" stroke-width="1.6"/>')
            out.append(f'<path d="M{X + sx * r:.1f} {Y:.1f}L{X:.1f} {Y:.1f}M' + "L".join(f"{a:.1f} {b:.1f}" for a, b in pts) + f'" stroke="{TONES["ink"]}" stroke-width="0.7" fill="none"/>')


def _entry_x(L: dict, fl: dict) -> float:
    """Where the ground floor is entered from the street, in plate metres along x: a walk-up's stair, else the amenity
    on the street side (the entry it stands beside), else the core. Pure."""
    zs = fl["zones"]
    st = next((z for z in zs if z["block"] == "core" and z.get("stairs") == "single"), None)
    if st:
        return st["x"] + st["w"] / 2
    lobby = next((z for z in zs if z.get("entry")), None)
    if lobby:
        return lobby["x"] + lobby["w"] / 2
    am = next((z for z in zs if z["block"] == "amenity" and z.get("side") == "front"), None)
    if am:
        return am["x"] + am["w"] / 2
    core = next((z for z in zs if z["block"] == "core" and z["w"] >= 3), None) or next((z for z in zs if z["block"] == "core"), None)
    p = L["plate"]
    return core["x"] + core["w"] / 2 if core else p["x"] + p["width_m"] / 2


def _plan_frame(p: dict, turn: int = 0) -> dict:
    """A plate as a plan sheet draws it, turned clockwise on the sheet by `turn` (0, 90, 180 or -90: project_turn,
    project north up; 0 the street at the bottom): `rot` gives a plate vector's direction on the sheet (y down), `u0` and
    `v0` the turned plate's least corner, `w_m` × `d_m` its extent across and down the sheet, and `street` the side the
    street is on, (0, 1) the bottom, (0, -1) the top, (-1, 0) the left, (1, 0) the right. Pure."""
    q = int(turn or 0) % 360
    cq, sq = round(math.cos(math.radians(q))), round(math.sin(math.radians(q)))
    rot = lambda x, y: (cq * x + sq * y, sq * x - cq * y)
    W, D = float(p["width_m"]), float(p["depth_m"])
    cs = [rot(0, 0), rot(W, 0), rot(W, D), rot(0, D)]
    return {"q": q, "rot": rot, "u0": min(c[0] for c in cs), "v0": min(c[1] for c in cs),
            "w_m": W if q in (0, 180) else D, "d_m": D if q in (0, 180) else W, "street": rot(0, -1)}


def _plan_room(street: tuple) -> tuple[float, float, float]:
    """The room a plan wants above, left of and right of its plate for the street's name, the entry and the dimensions,
    on whichever side the turn put the street (the width dimensioned under the plate, the depth at its right). Pure."""
    return (44.0 if street == (0, -1) else 0.0), (44.0 if street == (-1, 0) else 0.0), (112.0 if street == (1, 0) else 64.0)


def _plan(out: list[str], L: dict, fl: dict, ox: float, oy: float, scale: float, title: str, eg: dict | None = None,
          street: str | None = None, room: float | None = None, bare: bool = False, entry: bool = True, turn: int = 0,
          lift: float = 0.0, inset: float = 0.0) -> None:
    """One floor of a plate, its top-left corner as drawn at (ox, oy). `bare`: the plate and its blocks only, for a plan
    of several buildings (`svg_plans_together`), which draws the title, the dimensions and the street once for all of
    them. `turn`: the quarter turn the sheet stands at (`_plan_frame`; 8 Dec 2026, Kai: "Orient the plans so that up is
    always north"), the labels kept level and the street named on its own side. `lift` and `inset`: the px blocks
    drawn past the plate reach above and left of it, which the title and the exits line stand clear of."""
    p = L["plate"]
    room = room or 10_000.0
    tf = _plan_frame(p, turn)
    sx, sy = tf["street"]
    top_x, left_x, _ = _plan_room(tf["street"])
    if not bare:
        out.append(f'<text x="{ox - left_x - inset:.1f}" y="{oy - top_x - lift - (22 if eg else 8):.1f}" font-size="13" font-weight="600">{_esc(title)}</text>')
    if eg and not bare:
        colour = STATUS_TONE.get(eg["status"], TONES["muted"])
        parts = egress_line(eg).split(" · ")
        # the line as long as the sheet allows: the trailing figures go first, the status stays
        words = next((" · ".join(parts[:k] + parts[-1:]) for k in range(len(parts) - 1, 0, -1) if _tw("Egress: " + " · ".join(parts[:k] + parts[-1:]), 10.5) <= room), parts[-1])
        out.append(f'<text x="{ox - left_x - inset:.1f}" y="{oy - top_x - lift - 7:.1f}" font-size="10.5" fill="{colour}">Egress: {_esc(words)}</text>')
    pw, pd = tf["w_m"] * scale, tf["d_m"] * scale
    out.append(f'<rect x="{ox:.1f}" y="{oy:.1f}" width="{pw:.1f}" height="{pd:.1f}" fill="{TONES["lot"]}" stroke="{TONES["ink"]}" stroke-width="1.2"/>')
    # the plate's y runs from the street side; turned 0 the street is at the bottom, so a zone is drawn from the far edge
    # down (15 Nov 2026), and the turn takes the plate round with it
    rot, u0, v0 = tf["rot"], tf["u0"], tf["v0"]

    def P(x: float, y: float) -> tuple[float, float]:
        u, v = rot(x - p["x"], y - p["y"])
        return ox + (u - u0) * scale, oy + (v - v0) * scale

    def R(z: dict) -> tuple[float, float, float, float]:
        (ax, ay), (bx, by) = P(z["x"], z["y"]), P(z["x"] + z["w"], z["y"] + z["d"])
        return min(ax, bx), min(ay, by), abs(bx - ax), abs(by - ay)

    for z in fl["zones"]:
        x, y, w, d = R(z)
        dash = ' stroke-dasharray="3 2"' if z["block"] == "spare" else ""
        out.append(f'<rect x="{x:.1f}" y="{y:.1f}" width="{w:.1f}" height="{d:.1f}" fill="{TONES.get(z["block"], TONES["other"])}" stroke="{TONES["muted"]}" stroke-width="0.8"{dash}/>')
    # the stairs in the cores and their exit doors (20 Nov 2026: the plans showed no stair, door or entry), each handed to
    # `_draw_stair` as it stands on the sheet: a box square to the page and its doors on the page's faces
    P0 = lambda x, y: (x * scale, -y * scale)
    face_on_sheet = {(0, 1): "y0", (0, -1): "y1", (-1, 0): "x0", (1, 0): "x1"}
    normal = {"y0": (0, -1), "y1": (0, 1), "x0": (-1, 0), "x1": (1, 0)}
    for z in fl["zones"]:
        if z["block"] == "core":
            # a core below grade carries its stairs as they stand on the ground floor (`_below_grade`)
            for s in z.get("stair_boxes") or _stair_boxes(z, fl["zones"]):
                X, Y, Wd, Hd = R(s)
                # a door's leaf runs from its hinge along +x (a y face) or +y (an x face) of the plate; `_draw_stair` draws
                # it rightward or up the sheet, so the hinge it is handed is the leaf's end that keeps it where it was
                r_m = min(DOOR_M, (s["w"] if s["d"] >= s["w"] else s["d"]) * 0.45)
                doors = []
                for hx, hy, face in s["doors"]:
                    a, b = P(hx, hy), P(*((hx + r_m, hy) if face in ("y0", "y1") else (hx, hy + r_m)))
                    f2 = face_on_sheet[rot(*normal[face])]
                    hinge = (a if a[0] <= b[0] else b) if f2 in ("y0", "y1") else (a if a[1] >= b[1] else b)
                    doors.append((hinge[0] / scale, -hinge[1] / scale, f2))
                _draw_stair(out, {"x": X / scale, "y": -(Y + Hd) / scale, "w": Wd / scale, "d": Hd / scale, "kind": s["kind"], "doors": doors}, P0, scale)
    labels: list[tuple[float, float, float, float]] = []     # the zone labels' boxes, so the travel figure keeps clear
    for z in fl["zones"]:
        x, y, w, d = R(z)
        if z.get("accessible"):
            out.append(f'<circle cx="{x + 7:.1f}" cy="{y + 7:.1f}" r="3.2" fill="{TONES["accessible"]}"/>')
        if d < 13 or z["block"] == "core":
            continue
        name = ("Landing" if z.get("label") == "Landing" else str(z.get("label") or "")) if z["block"] in ("corridor", "other") else BLOCK_LABEL.get(z["block"], z["block"])
        if z.get("name"):
            name = str(z["name"])      # the architect's own name for the block
        lab = _fit([name, BLOCK_SHORT.get(z["block"], "")], w, 9.5)
        if lab:
            out.append(f'<text x="{x + w / 2:.1f}" y="{y + d / 2 + 3.5:.1f}" font-size="9.5" text-anchor="middle" fill="{TONES["ink"]}">{_esc(lab)}</text>')
            tw = _tw(lab, 9.5)
            labels.append((x + w / 2 - tw / 2, y + d / 2 - 5, x + w / 2 + tw / 2, y + d / 2 + 5))
    # the farthest travel path: the unit's door, across to the corridor's axis, along it to the exit
    fu = (eg or {}).get("farthest_unit")
    if fu:
        (dx, dy), (ex, ey) = fu["door"], fu["exit"]
        corner = (dx, ey) if abs(dy - ey) <= abs(dx - ex) else (ex, dy)
        (ax, ay), (cx_, cy_), (bx, by) = P(dx, dy), P(*corner), P(ex, ey)
        over = eg["farthest_travel_m"] > eg["travel_limit_m"] + 1e-6
        tone = TONES["envelope"] if over else TONES["ink"]
        out.append(f'<polyline points="{ax:.1f},{ay:.1f} {cx_:.1f},{cy_:.1f} {bx:.1f},{by:.1f}" fill="none" stroke="{tone}" stroke-width="1.4" stroke-dasharray="4 2"/>')
        out.append(f'<circle cx="{ax:.1f}" cy="{ay:.1f}" r="2.4" fill="{tone}"/>')
        out.append(f'<path d="M {bx - 3:.1f} {by - 3:.1f} L {bx + 3:.1f} {by + 3:.1f} M {bx - 3:.1f} {by + 3:.1f} L {bx + 3:.1f} {by - 3:.1f}" stroke="{tone}" stroke-width="1.4"/>')
        mx, my = (cx_ + bx) / 2, (cy_ + by) / 2
        fig = f'{eg["farthest_travel_m"]:.1f} m'
        half = _tw(fig, 10) / 2
        clear = lambda cx, cy: not any(a < cx + half and cx - half < c and b < cy + 2 and cy - 9 < e for a, b, c, e in labels)
        # beside the path where a zone's name is not; above it, below it, by the door, then past either end of a short
        # path (a corridor standing down a turned sheet, 8 Dec 2026, carries its name where the figure would go)
        spots = ((mx, my - 4), (mx, my + 13), (ax, ay - 6), (ax, ay + 13), (max(ax, bx) + half + 6, by + 4), (min(ax, bx) - half - 6, ay + 4),
                 (mx, my - 16), (mx, my + 25))
        lx, ly = next(((cx, cy) for cx, cy in spots if clear(cx, cy)), (mx, my - 4))
        out.append(f'<text x="{lx:.1f}" y="{ly:.1f}" font-size="10" text-anchor="middle" fill="{tone}" stroke="{TONES["paper"]}" stroke-width="2.5" paint-order="stroke">{fig}</text>')
    bottom = oy + pd
    # the entry, on the ground floor's street side, wherever the turn put it
    if fl["level"] == 0 and entry:
        fx, fy = P(_entry_x(L, fl), p["y"])
        tx, ty = sy, -sx         # along the street face
        tip = (fx + 3 * sx, fy + 3 * sy)
        out.append(f'<path d="M{fx + 20 * sx:.1f} {fy + 20 * sy:.1f}L{tip[0]:.1f} {tip[1]:.1f}M{fx + 9 * sx - 4 * tx:.1f} {fy + 9 * sy - 4 * ty:.1f}L{tip[0]:.1f} {tip[1]:.1f}'
                   f'L{fx + 9 * sx + 4 * tx:.1f} {fy + 9 * sy + 4 * ty:.1f}" stroke="{TONES["ink"]}" stroke-width="1.4" fill="none"/>')
        ex_, ey_ = ((fx + 6, fy + 19) if (sx, sy) == (0, 1) else (fx + 6, fy - 11) if (sx, sy) == (0, -1) else
                    (fx + 6, fy - 7) if (sx, sy) == (1, 0) else (fx - 6, fy - 7))
        anchor = ' text-anchor="end"' if (sx, sy) == (-1, 0) else ""
        out.append(f'<text x="{ex_:.1f}" y="{ey_:.1f}" font-size="9.5"{anchor} fill="{TONES["ink"]}">entry</text>')
    if bare:
        return
    # the extent across the sheet dimensioned at the bottom, the extent down it at the right (8 Dec 2026, Kai: "always
    # pull dimension lines to right and bottom, dimension lines should be thinner"); the street named on its own side
    across, down = (p["width_m"], p["depth_m"]) if tf["q"] in (0, 180) else (p["depth_m"], p["width_m"])
    dy = bottom + 27
    out += _dim_line(ox, dy, ox + pw, dy, f'{across} m')
    rx = ox + pw + (38 if (sx, sy) == (1, 0) else 12)
    out += _dim_line(rx, oy, rx, bottom, f'{down} m')
    st = _esc((f"{street} · street side" if street else "street side").upper())
    look = f'font-size="10" font-weight="600" letter-spacing="0.5" text-anchor="middle" fill="{TONES["muted"]}"'
    if (sx, sy) == (0, 1):
        out.append(f'<text x="{ox + pw / 2:.1f}" y="{dy + 25:.1f}" {look}>{st}</text>')
    elif (sx, sy) == (0, -1):
        out.append(f'<text x="{ox + pw / 2:.1f}" y="{oy - 30:.1f}" {look}>{st}</text>')
    else:
        x_ = ox - 34 if sx < 0 else rx + 12 + _tw(f'{down} m', 10)     # past the depth's figure
        out.append(f'<text x="{x_:.1f}" y="{oy + pd / 2:.1f}" transform="rotate({-90 if sx < 0 else 90} {x_:.1f} {oy + pd / 2:.1f})" {look}>{st}</text>')


def _dim_line(x0: float, y0: float, x1: float, y1: float, label: str | None, fs: float = 10.0) -> list[str]:
    """A dimension line: a fine line with a slash at each end and its length beside it, above a horizontal line or to
    the right of a vertical one, so dimensions sit to the right of and under what they measure. Pure."""
    tick = lambda x, y: f"M{x - 3:.1f} {y + 3:.1f}L{x + 3:.1f} {y - 3:.1f}"
    out = [f'<path d="M{x0:.1f} {y0:.1f}L{x1:.1f} {y1:.1f}{tick(x0, y0)}{tick(x1, y1)}" stroke="{TONES["muted"]}" stroke-width="0.5" fill="none"/>']
    if label:
        if abs(y1 - y0) < 0.01:
            out.append(f'<text x="{(x0 + x1) / 2:.1f}" y="{y0 + fs + 2:.1f}" font-size="{fs:g}" text-anchor="middle" fill="{TONES["muted"]}">{_esc(label)}</text>')
        else:
            out.append(f'<text x="{x0 + 6:.1f}" y="{(y0 + y1) / 2 + fs * 0.35:.1f}" font-size="{fs:g}" fill="{TONES["muted"]}">{_esc(label)}</text>')
    return out


def _homes_on(fl: dict) -> dict[str, int]:
    out: dict[str, int] = {}
    for z in fl["zones"]:
        if z.get("unit"):
            out[z["unit"]] = out.get(z["unit"], 0) + 1
    return out


def _homes_words(counts: dict[str, int]) -> str:
    return ", ".join(f"{n} {UNIT_LABEL[k].lower()}" for k, n in sorted(counts.items(), key=lambda kv: UNIT_KEYS.index(kv[0])))


def _levels_words(levels: list[int]) -> str:
    """Levels as a reader counts them, the ground floor as 1: "levels 2 to 5", "levels 2, 4 and 6", "level 3". Pure."""
    ns = sorted(lv + 1 for lv in levels)
    if len(ns) == 1:
        return f"level {ns[0]}"
    if ns == list(range(ns[0], ns[-1] + 1)):
        return f"levels {ns[0]} to {ns[-1]}"
    return "levels " + ", ".join(map(str, ns[:-1])) + f" and {ns[-1]}"


def _typical_levels(L: dict) -> list[int]:
    """Which floors to draw: the ground floor, one typical residential floor, and the top floor where it differs."""
    floors = L["floors"]
    if len(floors) == 1:
        return [0]
    sig = lambda fl: tuple(sorted((z["block"], round(z["area_m2"])) for z in fl["zones"]))
    typ = max(range(1, len(floors)), key=lambda i: sum(1 for fl in floors[1:] if sig(fl) == sig(floors[i])))
    levels = [0, typ]
    top = len(floors) - 1
    if top not in levels and sig(floors[top]) != sig(floors[typ]):
        levels.append(top)
    return levels


def _below_drawn(L: dict) -> list[tuple[dict, str]]:
    """The basement levels the plans sheet draws, with their names: each level laid out differently from those above it,
    standing for every level laid out as it is ("Basements 1 and 2"). At most `basement.MAX_LEVELS`. Pure."""
    fls = (L.get("basement") or {}).get("floors") or []
    sig = lambda fl: tuple(sorted((z["block"], round(z["area_m2"])) for z in fl["zones"]))
    groups: list[list[dict]] = []
    for fl in fls:
        g = next((g for g in groups if sig(g[0]) == sig(fl)), None)
        if g is None:
            groups.append([fl])
        else:
            g.append(fl)
    return [(g[0], _basements_words([-fl["level"] for fl in g])) for g in groups]


def _basements_words(ns: list[int]) -> str:
    """Basement levels by number: "Basement 1", "Basements 1 and 2", "Basements 1 to 3". Pure."""
    ns = sorted(ns)
    if len(ns) == 1:
        return f"Basement {ns[0]}"
    if len(ns) == 2:
        return f"Basements {ns[0]} and {ns[1]}"
    return f"Basements {ns[0]} to {ns[-1]}" if ns == list(range(ns[0], ns[-1] + 1)) else "Basements " + ", ".join(map(str, ns[:-1])) + f" and {ns[-1]}"


def typical_floor(L: dict) -> dict | None:
    """What the overview's typical floor stands for (20 Nov 2026): the levels above the ground floor with the same homes
    as it (`levels`, 0-based), and those that differ, grouped by their homes (`differ`: [{levels, homes}]), the top
    floor drawn on its own included. None for a building of one floor. Pure."""
    floors = L["floors"]
    drawn = _typical_levels(L)
    if len(drawn) < 2:
        return None
    typ = drawn[1]
    same = [fl["level"] for fl in floors[1:] if _homes_on(fl) == _homes_on(floors[typ])]
    differ: list[dict] = []
    for fl in floors[1:]:
        if fl["level"] in same:
            continue
        h = _homes_on(fl)
        g = next((g for g in differ if g["homes"] == h), None)
        if g:
            g["levels"].append(fl["level"])
        else:
            differ.append({"levels": [fl["level"]], "homes": h})
    return {"level": typ, "levels": same, "differ": differ}


def svg_plans(L: dict, bearing: float | None = None, street: str | None = None) -> str:
    """Floor plans by program: the ground floor, a typical residential floor, the top floor where it differs; the
    stairs, exit doors and the entry drawn, a scale bar, the street named at its edge, and a north arrow where the
    bearing of the plate's x axis is known (`bearing`, clockwise from north)."""
    from .basement import BASEMENT_ASSUMPTIONS as BA
    p = L["plate"]
    levels = _typical_levels(L)
    # the levels below grade (9 Dec 2026), drawn after the floors above: the first and, where it differs, the deepest
    below = _below_drawn(L)
    n_plans = len(levels) + len(below)
    pad = 48
    # project north up (8 Dec 2026, Kai: "Orient the plans so that up is always north"): the plate turned by the quarter
    # turn nearest north, as the code site plan and the page's own floor plans are, the north arrow showing what is left
    q = project_turn(bearing)
    tf = _plan_frame(p, q)
    top_x, left_x, right_x = _plan_room(tf["street"])
    # the plans as large as a 960 px sheet allows (8 Dec 2026, Kai: "fix the layouts of the overview here. it should not be
    # this small": a deep plate stood 74 px wide, one plan a row, on a 640 px sheet): plans taller than wide stand side by
    # side, the others one a row (a plate the yards left no width or depth, 16 Nov 2026, is scaled as if it were a metre)
    sheet_w, gap = 960.0, 28.0
    side = 1 < n_plans <= 3 and tf["w_m"] < tf["d_m"]
    if side:
        col_room = (sheet_w - 2 * pad - (n_plans - 1) * gap) / n_plans
        scale = max(3.0, min((col_room - left_x - right_x) / max(tf["w_m"], 1.0), 400 / max(tf["d_m"], 1.0)))
    else:
        scale = max(3.0, min((sheet_w - 2 * pad - left_x - right_x) / max(tf["w_m"], 1.0), 260 / max(tf["d_m"], 1.0)))
    pw, pd = tf["w_m"] * scale, tf["d_m"] * scale
    # blocks drawn past the plate (placed by hand on a plate that has since changed: 9 Dec 2026, Kai, "there are some
    # things overlayed") get room of their own on the sheet, so they stand outside the plate's outline, not under the
    # key, a title or the next plan: how far past it they reach on each side of the sheet, in metres
    def past(fl: dict) -> list[float]:
        out = [0.0, 0.0, 0.0, 0.0]                      # left, top, right, bottom
        for z in fl.get("zones") or []:
            for x, y in ((z["x"], z["y"]), (z["x"] + z["w"], z["y"] + z["d"])):
                u, v = tf["rot"](x - p["x"], y - p["y"])
                u, v = u - tf["u0"], v - tf["v0"]
                out = [max(out[0], -u), max(out[1], -v), max(out[2], u - tf["w_m"]), max(out[3], v - tf["d_m"])]
        return out
    over = [max(o) for o in zip(*[past(L["floors"][lv]) for lv in levels] + [past(fl) for fl, _ in below])] if levels else [0.0] * 4
    over = [o * scale if o > 0.05 else 0.0 for o in over]
    eg = L.get("egress")
    head = 14 if eg else 0
    row = top_x + pd + 84 + head + over[1] + over[3]
    col = left_x + pw + right_x + over[0] + over[2]          # one plan with its street's name and its dimensions
    width = max(pad + (n_plans * col + (n_plans - 1) * gap if side else col) + pad, 640)
    inner = width - 2 * pad
    room = col + gap - 8 if side else inner      # what a plan's title and exits line may take
    point = p.get("arrangement") == "point"
    walkup = p.get("arrangement") == "walkup"
    gor = p.get("arrangement") == "ground_oriented"
    gof = p.get("ground_oriented") or {}
    corr_m = LAYOUT_ASSUMPTIONS["corridor_width_m"][0]
    typ = typical_floor(L)
    # a ground-oriented plan says what it is (25 Nov 2026: its paper printed "either side of a 1.8 m corridor; core bay 7.0 m")
    arrangement = (f'Ground-oriented {gof.get("homes", "homes")}, each with its own door and stair: {gof.get("rows", 1)} row{"s" if gof.get("rows", 1) != 1 else ""} '
                   f'{gof.get("row_depth_m", p["unit_depth_m"])} m deep' + (" back to back" if gof.get("back_to_back") else f' either side of a {gof.get("courtyard_m")} m courtyard' if gof.get("courtyard_m") else "")
                   + '; no corridor, core or lift;' if gor else
                   f'A point tower: homes {p["unit_depth_m"]} m deep in front and behind, {p.get("side_depth_m")} m beside, round a {corr_m} m corridor ringing the core, which runs on past the ring to the corner homes\' doors; '
                   'the scissor stair and the elevators stand in the core, each in its own shaft;' if point else
                   (f'A walk-up: one stair of {(p.get("walkup") or {}).get("stair_m", [2.6, 5.5])[0]:g} × {(p.get("walkup") or {}).get("stair_m", [2.6, 5.5])[1]:g} m and no elevator, '
                    f'every home {p["unit_depth_m"]} m deep with its door on the stair\'s landing;') if walkup else
                   (f'Homes {p["unit_depth_m"]} m deep across the plate at its street end and its lane end, each row on a {corr_m} m corridor; between the corridors '
                    + {"scissor": "a scissor stair, one stair's door on each corridor, the elevator beside it and a link joining the corridors;",
                       "single": "one exit stair with the elevator beside it (the single-exit allowance, placeholders);"}.get(p.get("stairs"), "an exit stair at each side and the elevator;"))
                   if p.get("arrangement") == "ends" else
                   f'Unit depth {p["unit_depth_m"]} m either side of a {corr_m} m corridor; core bay {p.get("core_bay_m") or LAYOUT_ASSUMPTIONS["core_bay_m"][0]} m;')
    lines = [arrangement,
             f'partitions +{int((LAYOUT_ASSUMPTIONS["partition_allowance"][0] - 1) * 100)}% over net areas (declared placeholders). The rules read back from the plates are listed with the figure.',
             *([f'{CONSTRUCTION_WORDS.get(p["construction_type"], p["construction_type"])}, as the option is built: a {p.get("core_bay_m") or LAYOUT_ASSUMPTIONS["core_bay_m"][0]:g} m core bay and '
                f'{p["floor_to_floor_m"]:g} m floor to floor, the type\'s placeholders (bc.code_basis); the type is not costed.'] if p.get("construction_type") else []),
             *([f'The typical floor stands for {_levels_words(typ["levels"])}'
                + (("; other floors differ: " + "; ".join(f'{_levels_words(x["levels"])}, {_homes_words(x["homes"]) or "no homes"}' for x in typ["differ"])) if typ["differ"] else ", every floor above the ground the same")
                + "."] if typ else []),
             "Stairs drawn with their treads and exit doors; a switchback stair's flights either side of its divider, a scissor stair's two stairs either side of the wall "
             "between them with an arrow up each; an elevator's shaft is the crossed box; the arrow outside is the entry from the street.",
             *(['Each home is a block of its area: in a shallow strip it runs long along the facade, where a design would turn the corner.'] if point else []),
             *(["Egress: every home has its own door at grade or its own stair to it; the upper homes' stairs are a placeholder to confirm against Part 9 (9.9.9), not in the rules."]
               if eg and gor else []),
             *([f'Egress (BC Building Code 2024, Part 3; figures to be verified): dashed, the farthest unit door to its exit along the corridor;',
                f'{"sprinklered (assumed, a placeholder)" if eg["sprinklered_is_placeholder"] and eg["sprinklered"] else ("sprinklered" if eg["sprinklered"] else "unsprinklered")}'
                + ('.' if (point or walkup) else f'; a core {LAYOUT_ASSUMPTIONS["core_bay_m"][0]:g} m wide or wider with stairs in it read as two {LAYOUT_ASSUMPTIONS["stair_width_m"][0]} m stairs, '
                                                 'the elevators past them at its end; an elevator core holds no stair'
                                                 + ('; the stair beside the elevators is one exit, the third a floor with the corridor\'s two end stairs.'
                                                    if any(z.get("stairs") == "beside" for fl in L["floors"] for z in fl["zones"]) else '.')),
                *([("The scissor stair: two stairs interlocked in one shaft, its doors on the core's opposite faces, apart by the way round it; "
                    if point else "The scissor stair: two stairs interlocked in one shaft, its doors at the core's two ends; ")
                   + "a smoke-tight rated separation between them."]
                  if eg.get("scissor_stair") else []),
                *(["One stair serves each floor as the Part 3 figure allows a floor of 150 m² or less; Part 9's own exit clauses are not in the rules, a placeholder to confirm."] if walkup else [])]
               if eg and not gor else []),
             *([f'Below grade (declared placeholders, not counted in the floor area the FSR reads): {(L.get("basement") or {}).get("words", "")} '
                f'Stalls {" × ".join(f"{v:g}" for v in BA["stall_m"][0])} m at right angles to the aisle, the ramp at {BA["ramp_slope"][0] * 100:g}% under the one above; '
                'the cores run down with their stairs and elevator.'] if below else []),
             _stamp_line(L)]
    keys = ["non_residential", "amenity", "services", "core", "corridor", "four_bed", "three_bed_plus", "two_bed", "one_bed", "studio", "spare"]
    # and every other kind the sheet draws, so no short name on a plan goes unexplained (26 Nov 2026, an architect's
    # session: "DS" on 998's ground floor and thirteen "OT" blocks on Glen Drive's were in no key)
    drawn = {z["block"] for fl in (L.get("floors") or []) + [fl for fl, _ in below] for z in fl.get("zones") or []}
    keys += [k for k in ("design_space", "commercial", "other", "void", "stall", "aisle", "ramp", "storage") if k in drawn and k in TONES and k not in keys]
    legend, leg_h = _legend(pad, 0, keys, inner, short=True)
    ly = pad + 24 + (1 if side else n_plans) * row + 14
    bar_y = ly + leg_h + 22
    foot_y = bar_y + 44
    height = foot_y + 16 * _foot_lines(lines, inner) + 16
    out = _svg_open(width, height, "Floor plans by program")
    out.append(f'<text x="{pad}" y="{pad - 4}" font-size="14" font-weight="600">Plans by program · metres, {"project north up" if bearing is not None else "street at the bottom"}</text>')
    names = {0: "Ground floor"}
    for i, lv in enumerate(levels):
        fl = L["floors"][lv]
        homes = _homes_words(_homes_on(fl))
        if lv == 0:
            name = "Ground floor"
        elif typ and lv == typ["level"]:
            name = f"Typical floor ({_levels_words(typ['levels'])})" if len(typ["levels"]) > 1 else fl["name"]
        elif lv == len(L["floors"]) - 1:
            name = f"Top floor ({_levels_words([lv])})"
        else:
            name = fl["name"]
        names[lv] = name
        spare = f' · {fl["spare_m2"]:,.0f} m² spare' if fl["spare_m2"] > 5 else ""
        title = _fit([f"{name}: {homes}{spare}" if homes else f"{name}{spare}", f"{name}: {homes}" if homes else name, name], room - 30, 13) or name
        ox = pad + (i * (col + gap) if side else 0) + left_x + over[0]
        oy = pad + 24 + (0 if side else i * row) + 14 + head + top_x + over[1]
        _plan(out, L, fl, ox, oy, scale, title, eg["floors"][lv] if eg and lv < len(eg["floors"]) else None, street=street, room=room, turn=q,
              lift=over[1], inset=over[0])
    for j, (fl, name) in enumerate(below):
        i = len(levels) + j
        n = fl.get("stalls") or 0
        what = f"{n} parking stall{'s' if n != 1 else ''}" if n else ""
        spare = f'{fl["spare_m2"]:,.0f} m² no use yet' if fl.get("spare_m2", 0) > 5 else ""
        title = _fit([f"{name}: " + " · ".join(x for x in (what, spare) if x) if what or spare else name, f"{name}: {what}" if what else name, name], room - 30, 13) or name
        ox = pad + (i * (col + gap) if side else 0) + left_x + over[0]
        oy = pad + 24 + (0 if side else i * row) + 14 + head + top_x + over[1]
        _plan(out, L, fl, ox, oy, scale, title, None, street=street, room=room, turn=q, lift=over[1], inset=over[0])
    out += _shift(legend, 0, ly)
    out.append(f'<circle cx="{pad + 6}" cy="{ly + leg_h + 2:.1f}" r="3.2" fill="{TONES["accessible"]}"/><text x="{pad + 16}" y="{ly + leg_h + 6:.1f}" font-size="11" fill="{TONES["muted"]}">accessible unit</text>')
    bar, bw = _scale_bar(pad, bar_y, scale)
    out += bar
    if bearing is not None:
        # the north arrow at the sheet's bottom right (8 Dec 2026, Kai), true north on the turned sheet
        out += _north(width - pad - 14, bar_y + 2, bearing - q)
    out += _foot(lines, pad, foot_y, inner)
    out.append("</svg>")
    return "\n".join(out)


def svg_plans_together(every: list[dict], bearing: float | None = None, street: str | None = None) -> str:
    """Plans by program for a form of several buildings (8 Dec 2026, Kai: "show the front and rear units together in one
    plan together when using courtyard configurations"): one plan a floor with every building at its place on the lot,
    the courtyard between a front and a rear building named, a building that stops lower drawn as its roof, dashed; the
    buildings' faces and the gaps between them dimensioned along the right and the bottom, the scale bar, the key and
    the north arrow at the bottom right. `every` is each building's layout (its plate in the lot's metres). Pure."""
    plates = [x["plate"] for x in every]
    # project north up (8 Dec 2026, Kai: "Orient the plans so that up is always north"): the lot turned by the quarter
    # turn nearest north, as `svg_plans` turns a plate, each building keeping its place on the turned lot; a rectangle
    # of the lot is (u0, v0, across, down) in metres on the turned sheet, v down the page
    q = project_turn(bearing)
    tf = _plan_frame({"width_m": 0.0, "depth_m": 0.0}, q)
    rot, sdir = tf["rot"], tf["street"]

    def box(x: float, y: float, w: float, d: float) -> tuple[float, float, float, float]:
        cs = [rot(x, y), rot(x + w, y), rot(x + w, y + d), rot(x, y + d)]
        u0, v0 = min(c[0] for c in cs), min(c[1] for c in cs)
        return u0, v0, max(c[0] for c in cs) - u0, max(c[1] for c in cs) - v0

    boxes = [box(p["x"], p["y"], p["width_m"], p["depth_m"]) for p in plates]
    # each building's own exterior stairs and walkways (stair_between.exterior, 9 Dec 2026), which stand outside the
    # plates: the sheet holds them too
    ex_rec = next((x["exterior"] for x in every if isinstance(x.get("exterior"), dict) and x["exterior"].get("drawn")), None)
    ex_rects = [r for r in (ex_rec["stairs"] + ex_rec["walks"] if ex_rec else [])]
    bounds = boxes + [box(r["x"], r["y"], r["w"], r["d"]) for r in ex_rects]
    U0, V0 = min(b[0] for b in bounds), min(b[1] for b in bounds)
    U1, V1 = max(b[0] + b[2] for b in bounds), max(b[1] + b[3] for b in bounds)
    Wm, Dm = max(U1 - U0, 1.0), max(V1 - V0, 1.0)
    top_x, left_x, _ = _plan_room(sdir)
    pad = 48
    n = max(len(x["floors"]) for x in every)
    scale = max(3.0, min(520 / Wm, 300 / Dm))
    pw, pd = Wm * scale, Dm * scale
    chain_r = (120 if len({(round(b[1], 2), round(b[1] + b[3], 2)) for b in boxes}) > 1 else 64) + (48 if sdir == (1, 0) else 0) + left_x
    # the floors side by side where the sheet holds them (a courtyard pair is tall and narrow), else in rows
    gap_c = 28
    col_w = pw + chain_r + gap_c
    cols = max(1, min(n, int((1000 - 2 * pad + gap_c) // col_w)))
    width = max(2 * pad + cols * col_w - gap_c, 640)
    inner = width - 2 * pad
    row = top_x + pd + 96 + 40
    names = [str((x.get("building") or {}).get("name") or f"Building {i + 1}") for i, x in enumerate(every)]
    short = [nm.replace(" building", "").split(" (")[0] for nm in names]
    # one exit stair between the buildings, in the courtyard (stair_between.courtyard), where the option asks for it
    bw_rec = next((x["between"] for x in every if isinstance(x.get("between"), dict)), None)
    lines = ["Every building at its place on the lot, floor by floor, " + ("project north up" if bearing is not None else "the street at the bottom")
             + "; a building that stops lower is drawn as its roof, dashed.",
             ("Each home at grade has its own door; the upper homes open onto an open walkway (dashed) along each building's courtyard face that leads, "
              + ("across a bridge where the stair stands back, " if bw_rec and bw_rec.get("bridges") else "")
              + "to one exit stair outside in the courtyard: the Vancouver Building By-law's external single egress stair, its conditions to confirm."
              if bw_rec and bw_rec.get("drawn") else
              "Each home at grade has its own door; the upper homes open onto an open walkway (dashed) on the face they are entered from, which leads to "
              "the building's own exterior stair: a single exit stair to confirm with the code consultant."
              if ex_rec else
              "Each home has its own door at grade or its own stair to it; the upper homes' stairs are a placeholder to confirm against Part 9 (9.9.9), not in the rules."),
             f'The homes are drawn with partitions {int((LAYOUT_ASSUMPTIONS["partition_allowance"][0] - 1) * 100)}% over their net areas (declared placeholders).',
             _stamp_line(every[0])]
    keys = ["non_residential", "amenity", "services", "core", "four_bed", "three_bed_plus", "two_bed", "one_bed", "studio", "spare"]
    drawn = {z["block"] for x in every for fl in x.get("floors") or [] for z in fl.get("zones") or []}
    keys = [k for k in keys if k in drawn or k in ("three_bed_plus", "two_bed", "one_bed")]
    legend, leg_h = _legend(pad, 0, keys, inner, short=True)
    top = pad + 40
    nrows = -(-n // cols)
    ly = top + nrows * row
    bar_y = ly + leg_h + 22
    foot_y = bar_y + 44
    height = foot_y + 16 * _foot_lines(lines, inner) + 16
    # the buildings by their whole names for a screen reader, in the sheet's order (the plans write them short)
    out = _svg_open(width, height, "Floor plans by program, every building on one plan a floor: " + ", ".join(names))
    up = "project north up" if bearing is not None else "street at the bottom"
    out.append(f'<text x="{pad}" y="{pad - 4}" font-size="14" font-weight="600">{_esc(_fit([f"Plans by program · every building on one plan a floor · metres, {up}", "Plans by program · every building on one plan a floor", "Plans by program · every building, one plan a floor", "Plans by program"], inner, 14))}</text>')

    def homes_at(fl: dict) -> str:
        # the homes entered on this floor; a floor of two-level homes entered below says so
        words = _homes_words(_homes_on(fl))
        if words:
            return words
        upper = sum(1 for z in fl.get("zones") or [] if isinstance(z.get("levels"), list) and z["levels"] and z["levels"][0] < fl["level"])
        return f"upper floor of {upper} home{'s' if upper != 1 else ''} below" if upper else "no homes"
    for lv in range(n):
        oy = top + (lv // cols) * row
        ox0 = pad + (lv % cols) * col_w
        here = [i for i, x in enumerate(every) if lv < len(x["floors"])]
        fname = every[here[0]]["floors"][lv]["name"] if here else f"Level {lv + 1}"
        out.append(f'<text x="{ox0:.1f}" y="{oy - 24:.1f}" font-size="13" font-weight="600">{_esc(fname)}</text>')
        for j, i in enumerate(here[:2]):
            words = _fit([f"{short[i]}: {homes_at(every[i]['floors'][lv])}", short[i]], col_w - gap_c, 10.5) or ""
            out.append(f'<text x="{ox0:.1f}" y="{oy - 9 + 13 * j:.1f}" font-size="10.5" fill="{TONES["muted"]}">{_esc(words)}</text>')
        oy0 = oy + 16 + 13 * max(0, min(2, len(here)) - 1) + top_x
        ox_ = ox0 + left_x                   # the plates' left edge, past a street named on the left

        def P(x: float, y: float) -> tuple[float, float]:   # a lot point on the sheet
            u, v = rot(x, y)
            return ox_ + (u - U0) * scale, oy0 + (v - V0) * scale

        def RR(x: float, y: float, w: float, d: float) -> tuple[float, float, float, float]:   # a lot rectangle on the sheet
            u0, v0, a_, d_ = box(x, y, w, d)
            return ox_ + (u0 - U0) * scale, oy0 + (v0 - V0) * scale, a_ * scale, d_ * scale

        front = min(range(len(every)), key=lambda i: plates[i]["y"])
        for i, x in enumerate(every):
            p = plates[i]
            bx, by, bw_, bd_ = RR(p["x"], p["y"], p["width_m"], p["depth_m"])
            if lv < len(x["floors"]):
                _plan(out, x, x["floors"][lv], bx, by, scale, "", street=street, bare=True, entry=i == front, turn=q)
            else:
                out.append(f'<rect x="{bx:.1f}" y="{by:.1f}" width="{bw_:.1f}" height="{bd_:.1f}" fill="none" stroke="{TONES["muted"]}" stroke-width="0.8" stroke-dasharray="4 3"/>')
                out.append(f'<text x="{bx + bw_ / 2:.1f}" y="{by + bd_ / 2 + 3.5:.1f}" font-size="10" text-anchor="middle" fill="{TONES["muted"]}">{_esc(short[i])}: roof, {len(x["floors"])} storeys</text>')
            # the building's name over its plate, under it where the street (and the entry) is over it
            ny = by + bd_ + 11 if sdir == (0, -1) else by - 3
            out.append(f'<text x="{bx + 3:.1f}" y="{ny:.1f}" font-size="9.5" font-weight="600" fill="{TONES["ink"]}">{_esc(short[i])}</text>')
        # one exit stair in the courtyard, between the two buildings (stair_between.courtyard): the stair on every floor
        # it rises through, the open walkways on the floors homes are entered from, a bridge where it stands back
        free = None
        if bw_rec and bw_rec.get("drawn"):
            for r in [w for w in bw_rec["walks"] if lv in w["levels"]] + [b for b in bw_rec["bridges"] if lv in b["levels"]]:
                rx, ry, rw, rd = RR(r["x"], r["y"], r["w"], r["d"])
                out.append(f'<rect x="{rx:.1f}" y="{ry:.1f}" width="{rw:.1f}" height="{rd:.1f}" fill="{TONES["corridor"]}" stroke="{TONES["muted"]}" stroke-width="0.7" stroke-dasharray="3 2"/>')
                long_x = r["w"] >= r["d"]
                lab = _fit(["open walkway", "walkway"] if long_x else ["bridge"], (r["w"] if long_x else r["d"]) * scale - 4, 8)
                if lab and min(rw, rd) >= 9:
                    cx, cy_ = rx + rw / 2, ry + rd / 2
                    turn = "" if rw >= rd else f' transform="rotate(-90 {cx:.1f} {cy_:.1f})"'
                    out.append(f'<text x="{cx:.1f}" y="{cy_ + 2.8:.1f}" font-size="8" text-anchor="middle" fill="{TONES["muted"]}"{turn}>{_esc(lab)}</text>')
            s = bw_rec["stair"]
            if s["levels"][0] <= lv <= s["levels"][1]:
                sx_, sy_, sw_, sd_ = RR(s["x"], s["y"], s["w"], s["d"])
                _draw_stair(out, {"x": sx_ / scale, "y": -(sy_ + sd_) / scale, "w": sw_ / scale, "d": sd_ / scale, "kind": "switchback", "doors": []},
                            lambda x, y: (x * scale, -y * scale), scale)
                # named on the side with more room beside it (the bridge leaves the stair's left end), across the sheet
                room_r = ox_ + pw - (sx_ + sw_)
                room_l = sx_ - ox_
                lab = _fit(["stair, outside", "stair"], max(room_r, room_l), 9)
                if lab:
                    right = room_r >= room_l
                    out.append(f'<text x="{(sx_ + sw_ + 3) if right else (sx_ - 3):.1f}" y="{sy_ + sd_ / 2 + 3:.1f}" font-size="9" text-anchor="{"start" if right else "end"}" fill="{TONES["ink"]}">{_esc(lab)}</text>')
            # what stands in the courtyard on this floor, for its name to keep clear of (a stair moved or turned on the
            # homes board, 9 Dec 2026, stood under "COURTYARD")
            free = ([(s["x"], s["y"], s["x"] + s["w"], s["y"] + s["d"])] if s["levels"][0] <= lv <= s["levels"][1] else []) \
                + [(b["x"], b["y"], b["x"] + b["w"], b["y"] + b["d"]) for b in bw_rec["bridges"] if lv in b["levels"]]
        # each building's own exterior stair beyond an open walkway on the face its upper homes are entered from
        # (stair_between.exterior): the walkways on the floors they serve, the stairs on every floor they rise through
        if ex_rec:
            for r in [w for w in ex_rec["walks"] if lv in w["levels"]]:
                rx, ry, rw, rd = RR(r["x"], r["y"], r["w"], r["d"])
                out.append(f'<rect x="{rx:.1f}" y="{ry:.1f}" width="{rw:.1f}" height="{rd:.1f}" fill="{TONES["corridor"]}" stroke="{TONES["muted"]}" stroke-width="0.7" stroke-dasharray="3 2"/>')
                long_ = max(rw, rd)
                lab = _fit(["open walkway", "walkway"], long_ - 4, 8)
                if lab and min(rw, rd) >= 9:
                    cx, cy_ = rx + rw / 2, ry + rd / 2
                    turn = "" if rw >= rd else f' transform="rotate(-90 {cx:.1f} {cy_:.1f})"'
                    out.append(f'<text x="{cx:.1f}" y="{cy_ + 2.8:.1f}" font-size="8" text-anchor="middle" fill="{TONES["muted"]}"{turn}>{_esc(lab)}</text>')
            ex_here = [s for s in ex_rec["stairs"] if s["levels"][0] <= lv <= s["levels"][1]]
            for s in ex_here:
                sx_, sy_, sw_, sd_ = RR(s["x"], s["y"], s["w"], s["d"])
                _draw_stair(out, {"x": sx_ / scale, "y": -(sy_ + sd_) / scale, "w": sw_ / scale, "d": sd_ / scale, "kind": "switchback", "doors": []},
                            lambda x, y: (x * scale, -y * scale), scale)
                room_r, room_l = ox_ + pw - (sx_ + sw_), sx_ - ox_
                lab = _fit(["exit stair", "stair"], max(room_r, room_l), 9)
                if lab:
                    right = room_r >= room_l
                    out.append(f'<text x="{(sx_ + sw_ + 3) if right else (sx_ - 3):.1f}" y="{sy_ + sd_ / 2 + 3:.1f}" font-size="9" text-anchor="{"start" if right else "end"}" fill="{TONES["ink"]}">{_esc(lab)}</text>')
            free = (free or []) + [(s["x"], s["y"], s["x"] + s["w"], s["y"] + s["d"]) for s in ex_here]
        # a courtyard between two buildings one behind the other, named in it (clear of a bridge across it)
        rows = sorted(range(len(every)), key=lambda i: plates[i]["y"])
        for a, b in zip(rows, rows[1:]):
            pa, pb = plates[a], plates[b]
            gap = pb["y"] - (pa["y"] + pa["depth_m"])
            x0, x1 = max(pa["x"], pb["x"]), min(pa["x"] + pa["width_m"], pb["x"] + pb["width_m"])
            if gap > 0.5 and x1 > x0:
                face = pa["y"] + pa["depth_m"]
                lx, ly = (x0 + x1) / 2, face + gap / 2
                if free:
                    # the widest stretch along the faces that nothing crosses at the name's height, tried at the
                    # courtyard's middle and a quarter either side; the first where the name fits, else the widest
                    lw, lh = 72 / scale, 7 / scale

                    def stretch(y: float) -> tuple[float, float]:
                        cuts = sorted((ox0, ox1) for ox0, oy0, ox1, oy1 in free if oy0 < y + lh and oy1 > y - lh)
                        best, at = 0.0, (x0 + x1) / 2
                        edge = x0
                        for c0, c1 in cuts + [(x1, x1)]:
                            if c0 - 0.3 - edge > best:
                                best, at = c0 - 0.3 - edge, (edge + c0 - 0.3) / 2
                            edge = max(edge, c1 + 0.3)
                        return best, at
                    tries = [(y, *stretch(y)) for y in (ly, face + gap * 0.25, face + gap * 0.75)]
                    y_, _, at = next((t for t in tries if t[1] >= lw), max(tries, key=lambda t: t[1]))
                    lx, ly = at, y_
                cx, cy = P(lx, ly)
                along = abs(rot(1, 0)[0]) == 1          # the courtyard's long side across the sheet
                turn = "" if along else f' transform="rotate(-90 {cx:.1f} {cy:.1f})"'
                out.append(f'<text x="{cx:.1f}" y="{cy + 3.5:.1f}" font-size="9.5" letter-spacing="0.6" text-anchor="middle" fill="{TONES["muted"]}"{turn}>COURTYARD</text>')
        # the dimensions: every face across along the bottom, then the whole; every face down the sheet along the right
        xs = sorted({round(v, 2) for b in boxes for v in (b[0], b[0] + b[2])})
        ys = sorted({round(v, 2) for b in boxes for v in (b[1], b[1] + b[3])})
        foot = oy0 + pd + 26
        for a, b in zip(xs, xs[1:]):
            out += _dim_line(ox_ + (a - U0) * scale, foot, ox_ + (b - U0) * scale, foot, f"{_metres(b - a)} m" if (b - a) * scale > 34 else None)
        if len(xs) > 2:
            out += _dim_line(ox_, foot + 24, ox_ + pw, foot + 24, f"{_metres(Wm)} m")
        rx = ox_ + pw + (38 if sdir == (1, 0) else 12)
        for a, b in zip(ys, ys[1:]):
            out += _dim_line(rx, oy0 + (a - V0) * scale, rx, oy0 + (b - V0) * scale, f"{_metres(b - a)} m" if (b - a) * scale > 14 else None)
        if len(ys) > 2:
            out += _dim_line(rx + 58, oy0, rx + 58, oy0 + pd, f"{_metres(Dm)} m")
        # the street named on its own side
        st = _esc((f"{street} · street side" if street else "street side").upper())
        look = f'font-size="10" font-weight="600" letter-spacing="0.5" text-anchor="middle" fill="{TONES["muted"]}"'
        if sdir == (0, 1):
            out.append(f'<text x="{ox_ + pw / 2:.1f}" y="{foot + (50 if len(xs) > 2 else 26):.1f}" {look}>{st}</text>')
        elif sdir == (0, -1):
            out.append(f'<text x="{ox_ + pw / 2:.1f}" y="{oy0 - 30:.1f}" {look}>{st}</text>')
        else:
            figs = [f"{_metres(b - a)} m" for a, b in zip(ys, ys[1:])] + ([f"{_metres(Dm)} m"] if len(ys) > 2 else [])
            x_ = ox_ - 34 if sdir[0] < 0 else rx + (58 if len(ys) > 2 else 0) + 12 + max(_tw(f, 10) for f in figs)   # past the figures
            out.append(f'<text x="{x_:.1f}" y="{oy0 + pd / 2:.1f}" transform="rotate({-90 if sdir[0] < 0 else 90} {x_:.1f} {oy0 + pd / 2:.1f})" {look}>{st}</text>')
    out += _shift(legend, 0, ly)
    bar, bw = _scale_bar(pad, bar_y, scale)
    out += bar
    if bearing is not None:
        out += _north(width - pad - 14, bar_y + 2, bearing - q)
    out += _foot(lines, pad, foot_y, inner)
    out.append("</svg>")
    return "\n".join(out)


def _step_insets(fl: dict, p: dict) -> tuple[float, float, float, float]:
    """How far a floor stands in from the plate's street side, lane side, left and right: the depth of the
    step-back's cut-outs (`void` zones marked `step`) along each edge. Zeros on a floor without one."""
    f = r = l = rt = 0.0
    for z in fl["zones"]:
        if z["block"] != "void" or not z.get("step"):
            continue
        # a cut-out across the whole width is a step from the street or the lane side, however deep (8 Dec 2026: a
        # top floor stepped 13 m back from the rear of an 11.4 m plate read as a step of its whole width from the left)
        across = z["w"] >= p["width_m"] - 0.06
        if across:
            if abs(z["y"] - p["y"]) < 0.06:
                f = max(f, z["d"])
            elif abs(z["y"] + z["d"] - p["y"] - p["depth_m"]) < 0.06:
                r = max(r, z["d"])
            continue
        if z["w"] >= z["d"]:
            if abs(z["y"] - p["y"]) < 0.06:
                f = max(f, z["d"])
            elif abs(z["y"] + z["d"] - p["y"] - p["depth_m"]) < 0.06:
                r = max(r, z["d"])
        if z["d"] > z["w"] or z["w"] < p["width_m"] - 0.5:
            if abs(z["x"] - p["x"]) < 0.06 and z["d"] > z["w"]:
                l = max(l, z["w"])
            elif abs(z["x"] + z["w"] - p["x"] - p["width_m"]) < 0.06 and z["d"] > z["w"]:
                rt = max(rt, z["w"])
    return f, r, l, rt


def svg_elevations(L: dict, massing: dict) -> str:
    """Front and side elevations: storeys × floor to floor, a window per unit as the rhythm, the ground floor's
    glazing where the non-residential space is, the outright height and the staff benchmark as lines; the floor levels
    marked at the left and a scale bar under them. The labels at the right of each elevation are measured and pushed
    apart, and the sheet is as wide as they are (20 Nov 2026: "22.3 m" printed over "benchmark 19.9–21.3", the side's
    "benchmark 1…" ran off the sheet, and the notes were cut mid-word)."""
    p = L["plate"]
    f2f, n = p["floor_to_floor_m"], p["storeys"]
    g_extra = max(0.0, float(p.get("ground_floor_m") or f2f) - f2f)     # a taller ground floor lifts every level above it
    own = p.get("storey_heights_m") if isinstance(p.get("storey_heights_m"), list) and len(p["storey_heights_m"]) == n else None
    H = round(sum(float(x) for x in own), 2) if own else f2f * n + g_extra    # each storey at its own height, where any has one
    masses = {m["name"]: m for m in massing["masses"]}
    bench = massing.get("policy_benchmark") or {}
    out_h = (L.get("outright") or {}).get("height_m") or (masses.get("outright") or {}).get("height_m")
    # one height for one building: the elevation stands as tall as the section (the option's stated height where it
    # is taller than the storeys), with the top floor level marked inside it (15 Nov 2026)
    Hp = max(H, float((masses.get("proposed") or {}).get("height_m") or 0))
    hmax = max([Hp, out_h or 0] + ([bench["height_m"][1]] if bench.get("height_m") else []))
    pad = 48
    marks = 40           # the floor level marks, left of the front elevation
    scale = max(3.0, min(380 / max(p["width_m"], 1.0), 220 / max(hmax, 1.0), 260 / max(p["depth_m"], 1.0)))
    fw, sw, eh = p["width_m"] * scale, p["depth_m"] * scale, hmax * scale
    base = pad + 24 + eh

    # the labels at the right of an elevation, at their heights
    def right_labels() -> list[tuple[float, str, str]]:
        ls = [(base - Hp * scale + 4, f"{_metres(Hp)} m", TONES["ink"])]
        # the labels in the darker twin of their line's tone (24 Nov 2026: the line greys read at 3.3:1 as 10 px text);
        # the lines keep their tones
        if out_h:
            ls.append((base - out_h * scale + 4, f"outright {_metres(out_h)} m", TONES["muted"]))
        if bench.get("height_m"):
            ls.append((base - bench["height_m"][1] * scale + 4, f"benchmark {_metres(bench['height_m'][0])}–{_metres(bench['height_m'][1])} m", TONES["benchmark_text"]))
        return ls

    lab_w = max(_tw(t, 10) for _, t, _ in right_labels()) + 20
    gap = lab_w + 36
    width = max(pad + marks + fw + gap + sw + lab_w + pad, 720)
    inner = width - 2 * pad
    each = f"{n} storeys at their own heights ({' + '.join(_metres(x) for x in own)} m)" if own else None
    lines = [f'{_metres(Hp)} m high, as the section' + (f': {each or f"{n} storeys × {f2f} m"}{f" with a ground floor of {_metres(p['ground_floor_m'])} m" if g_extra and not own else ""} = {_metres(H)} m to the top floor level (thin line), the {_metres(Hp - H)} m above it parapet{"" if g_extra or own else ", roof or a taller ground floor"}' if Hp > H + 0.05
              else (f': {each}' if own else f': {n} storeys × {f2f} m' + (f", the ground floor {_metres(p['ground_floor_m'])} m" if g_extra else ""))),
             (f'Outright maximum height {_metres(out_h)} m, dashed grey' if out_h else "No outright height in the stack for this district"),
             *([f'Staff benchmark {_metres(bench["height_m"][0])} to {_metres(bench["height_m"][1])} m, amber'] if bench.get("height_m") else []),
             f'Windows: one per unit on its side, {LAYOUT_ASSUMPTIONS["window_width_m"][0]} m wide, the unit module as the rhythm; a placeholder for the elevation study',
             "Floor levels at the left, metres above the ground floor.",
             _stamp_line(L)]
    bar_y = base + 30
    foot_y = bar_y + 40
    height = foot_y + 16 * _foot_lines(lines, inner) + 16
    out = _svg_open(width, height, "Preliminary elevations")
    out.append(f'<text x="{pad}" y="{pad - 4}" font-size="14" font-weight="600">Elevations · metres</text>')
    win_w, _ = LAYOUT_ASSUMPTIONS["window_width_m"]
    shop_h, win_h = max(0.0, f2f - 0.9) * scale, max(0.0, f2f - 1.8) * scale   # glazing below the floor above, never negative on a low storey

    def elevation(ox: float, length: float, label: str, axis: str) -> None:
        out.append(f'<text x="{ox:.1f}" y="{pad + 14:.1f}" font-size="12" font-weight="600">{_esc(label)}</text>')
        out.append(f'<line x1="{ox - 10:.1f}" y1="{base:.1f}" x2="{ox + length + 10:.1f}" y2="{base:.1f}" stroke="{TONES["ink"]}" stroke-width="1.5"/>')
        out.append(f'<rect x="{ox:.1f}" y="{base - Hp * scale:.1f}" width="{length:.1f}" height="{Hp * scale:.1f}" fill="{TONES["lot"]}" stroke="{TONES["ink"]}" stroke-width="1.2"/>')
        if Hp > H + 0.05:
            out.append(f'<line x1="{ox:.1f}" y1="{base - H * scale:.1f}" x2="{ox + length:.1f}" y2="{base - H * scale:.1f}" stroke="{TONES["muted"]}" stroke-width="0.6" stroke-dasharray="3 2"/>')
        below = (0.0, 0.0)
        for fl in L["floors"]:
            sh = float(own[fl["level"]]) if own and 0 <= fl["level"] < len(own) else f2f
            y_top = base - (fl["z"] + sh) * scale
            y_floor = base - fl["z"] * scale
            # a stepped floor (the step-back's cut-outs along its edges) stands in from the face below: the strip it
            # gives up is cleared to the top of the building and its own face drawn, the roof of the floor below under it
            ins = _step_insets(fl, p)
            a, b = (ins[2], ins[3]) if axis == "x" else (ins[0], ins[1])
            top = base - Hp * scale if fl["level"] == len(L["floors"]) - 1 else y_top
            for cut, x_at, edge in ((a, ox - 1.5, ox + a * scale), (b, ox + length - b * scale, ox + length - b * scale)):
                if cut > 0.05:
                    out.append(f'<rect x="{x_at:.1f}" y="{top - 1.5:.1f}" width="{cut * scale + 1.5:.1f}" height="{y_floor - top + 1.5:.1f}" fill="{TONES["paper"]}"/>')
                    out.append(f'<line x1="{edge:.1f}" y1="{top:.1f}" x2="{edge:.1f}" y2="{y_floor:.1f}" stroke="{TONES["ink"]}" stroke-width="1.2"/>')
            if a > 0.05 or b > 0.05:
                out.append(f'<line x1="{ox + a * scale:.1f}" y1="{top:.1f}" x2="{ox + length - b * scale:.1f}" y2="{top:.1f}" stroke="{TONES["ink"]}" stroke-width="{1.2 if fl["level"] == len(L["floors"]) - 1 else 0}"/>')
            if fl["level"]:
                la, lb = min(a, below[0]), min(b, below[1])
                roof = a > below[0] + 0.05 or b > below[1] + 0.05
                out.append(f'<line x1="{ox + la * scale:.1f}" y1="{y_floor:.1f}" x2="{ox + length - lb * scale:.1f}" y2="{y_floor:.1f}" stroke="{TONES["ink"] if roof else TONES["muted"]}" stroke-width="{1.2 if roof else 0.6}"/>')
            below = (a, b)
            # windows: the zones on the face this elevation looks at
            face = [z for z in fl["zones"] if (axis == "x" and z.get("side") == "front") or (axis == "y" and z["block"] not in ("corridor",) and z.get("side") in ("front", "rear"))]
            if axis == "x":
                for z in face:
                    cx = ox + (z["x"] - p["x"] + z["w"] / 2) * scale
                    if z["block"] in ("non_residential", "amenity"):
                        out.append(f'<rect x="{ox + (z["x"] - p["x"]) * scale + 2:.1f}" y="{y_top + 0.5 * scale:.1f}" width="{max(2, z["w"] * scale - 4):.1f}" height="{shop_h:.1f}" fill="{TONES["studio"]}" stroke="{TONES["muted"]}" stroke-width="0.6"/>')
                    elif z.get("unit"):
                        out.append(f'<rect x="{cx - win_w * scale / 2:.1f}" y="{y_top + 0.9 * scale:.1f}" width="{win_w * scale:.1f}" height="{win_h:.1f}" fill="{TONES["two_bed"]}" stroke="{TONES["muted"]}" stroke-width="0.6"/>')
            else:
                # the side elevation sees the end unit of each strip: one window per strip, placed at its depth
                for side, yy in (("front", p["y"]), ("rear", p["y"] + p["depth_m"] - p["unit_depth_m"])):
                    if any(z.get("unit") and z.get("side") == side for z in fl["zones"]):
                        cx = ox + (yy - p["y"] + p["unit_depth_m"] / 2) * scale
                        out.append(f'<rect x="{cx - win_w * scale / 2:.1f}" y="{y_top + 0.9 * scale:.1f}" width="{win_w * scale:.1f}" height="{win_h:.1f}" fill="{TONES["two_bed"]}" stroke="{TONES["muted"]}" stroke-width="0.6"/>')
        if out_h:
            yo = base - out_h * scale
            out.append(f'<line x1="{ox - 10:.1f}" y1="{yo:.1f}" x2="{ox + length + 10:.1f}" y2="{yo:.1f}" stroke="{TONES["outright"]}" stroke-width="1" stroke-dasharray="5 3"/>')
        if bench.get("height_m"):
            for hv in bench["height_m"]:
                yb = base - hv * scale
                out.append(f'<line x1="{ox - 10:.1f}" y1="{yb:.1f}" x2="{ox + length + 10:.1f}" y2="{yb:.1f}" stroke="{TONES["benchmark"]}" stroke-width="1" stroke-dasharray="4 3"/>')
        # the labels, pushed apart where their lines sit close, a leader to the line where one moved
        lx = ox + length + 14
        for want, got, text, tone in _spread(right_labels(), gap=12.0, top=pad + 22, bottom=base + 4):
            if abs(got - want) > 0.5:
                out.append(f'<line x1="{ox + length + 10:.1f}" y1="{want - 4:.1f}" x2="{lx - 2:.1f}" y2="{got - 4:.1f}" stroke="{tone}" stroke-width="0.6"/>')
            out.append(f'<text x="{lx:.1f}" y="{got:.1f}" font-size="10" fill="{tone}">{_esc(text)}</text>')

    fx = pad + marks
    elevation(fx, fw, "Front elevation · from the street", "x")
    elevation(fx + fw + gap, sw, "Side elevation · street at the left", "y")
    # the floor levels, left of the front elevation: the ground at 0 and each floor above it
    seen: list[float] = []
    for fl in L["floors"]:
        y = base - fl["z"] * scale
        if seen and abs(seen[-1] - y) < 11:      # never closer than a line of type
            continue
        seen.append(y)
        out.append(f'<line x1="{fx - 14:.1f}" y1="{y:.1f}" x2="{fx - 10:.1f}" y2="{y:.1f}" stroke="{TONES["muted"]}" stroke-width="0.8"/>')
        mark = "±0.0" if not fl["level"] else "+" + _metres(fl["z"])
        out.append(f'<text x="{fx - 16:.1f}" y="{y + 3:.1f}" font-size="9" text-anchor="end" fill="{TONES["muted"]}">{mark}</text>')
    bar, _ = _scale_bar(fx, bar_y, scale)
    out += bar
    out += _foot(lines, pad, foot_y, inner)
    out.append("</svg>")
    return "\n".join(out)


def svg_axon(L: dict) -> str:
    """The floors stacked in a simple oblique axonometric, each zone drawn on its plate: the stacking as a reader
    sees it in three dimensions."""
    p = L["plate"]
    k = 0.5   # the oblique's depth factor
    ang = 0.5235987756  # 30 degrees
    import math
    cos, sin = math.cos(ang) * k, math.sin(ang) * k
    scale = max(3.0, min(360 / max(p["width_m"] + p["depth_m"] * cos, 1.0), 260 / max(p["storeys"] * p["floor_to_floor_m"] + p["depth_m"] * sin, 1.0)))
    pad = 48
    width = pad + (p["width_m"] + p["depth_m"] * cos) * scale + pad
    height = pad + 24 + (p["storeys"] * p["floor_to_floor_m"] + p["depth_m"] * sin) * scale + 40 + 16 * 3 + 16 + 30
    out = _svg_open(max(width, 640), height, "Axonometric of the stacked floors")
    out.append(f'<text x="{pad}" y="{pad - 4}" font-size="14" font-weight="600">Axonometric · the floors lifted apart, street at the front</text>')
    ox = pad
    base = pad + 24 + (p["storeys"] * p["floor_to_floor_m"] + p["depth_m"] * sin) * scale
    lift = p["floor_to_floor_m"] * scale * 1.0

    def pt(x: float, y: float, z: float) -> str:
        X = ox + (x - p["x"]) * scale + (p["depth_m"] - (y - p["y"])) * cos * scale
        Y = base - z * scale - (p["depth_m"] - (y - p["y"])) * sin * scale
        return f"{X:.1f},{Y:.1f}"

    for fl in L["floors"]:
        z = fl["level"] * lift / scale
        out.append(f'<polygon points="{pt(p["x"], p["y"], z)} {pt(p["x"] + p["width_m"], p["y"], z)} {pt(p["x"] + p["width_m"], p["y"] + p["depth_m"], z)} {pt(p["x"], p["y"] + p["depth_m"], z)}" fill="{TONES["lot"]}" stroke="{TONES["ink"]}" stroke-width="1"/>')
        for zn in sorted(fl["zones"], key=lambda q: -(q["y"] + q["d"])):
            out.append(f'<polygon points="{pt(zn["x"], zn["y"], z)} {pt(zn["x"] + zn["w"], zn["y"], z)} {pt(zn["x"] + zn["w"], zn["y"] + zn["d"], z)} {pt(zn["x"], zn["y"] + zn["d"], z)}" fill="{TONES[zn["block"]]}" stroke="{TONES["muted"]}" stroke-width="0.6"/>')
        out.append(f'<text x="{ox + (p["width_m"] + p["depth_m"] * cos) * scale + 6:.1f}" y="{base - z * scale - 2:.1f}" font-size="10" fill="{TONES["muted"]}">{_esc(fl["name"])}</text>')
    # an oblique keeps the frontage and the heights to scale, not the depth: the bar reads along the frontage
    bar, bw = _scale_bar(pad, base + 18, scale)
    out += bar
    out.append(f'<text x="{pad + bw + 12:.1f}" y="{base + 27:.1f}" font-size="9.5" fill="{TONES["muted"]}">along the frontage and in height; the depth is drawn at half</text>')
    out += _foot([f'{p["storeys"]} floors of {p["width_m"]} × {p["depth_m"]} m, lifted one storey apart to show the program', _stamp_line(L)], pad, base + 58,
                 max(width, 640) - 2 * pad)
    out.append("</svg>")
    return "\n".join(out)


def svg_axon_together(every: list[dict], lot_ring: list | None = None, street: str | None = None) -> str:
    """One axonometric of a form of several buildings (9 Dec 2026, Kai: "in homes and drawings, show the front and rear
    building together. it should not need a click to look at the whole site"): every building's floors at their places
    on the lot, the lot line on the ground, the one exit stair between them (layout `between`) on the floors it serves.
    An oblique: the frontage and the heights to scale, the depth at half, receding up and to the right from the street
    at the front. Drawn from the back: the rear building, then what stands between, then the front one. `every` is each
    building's layout (its plate in the lot's metres). Pure."""
    import math
    k, ang = 0.5, math.radians(30)
    cos, sin = math.cos(ang) * k, math.sin(ang) * k
    plates = [x["plate"] for x in every]
    pts = [(p["x"], p["y"]) for p in plates] + [(p["x"] + p["width_m"], p["y"] + p["depth_m"]) for p in plates]
    ring = [(float(a), float(b)) for a, b in (lot_ring or []) if isinstance(a, (int, float)) and isinstance(b, (int, float))]
    pts += ring
    X0, X1 = min(q[0] for q in pts), max(q[0] for q in pts)
    Y0, Y1 = min(q[1] for q in pts), max(q[1] for q in pts)
    # the top floor's plate stands at its level's height (a floor is drawn as its plate, not a box)
    zmax = max(max([int(f.get("level") or 0) for f in x.get("floors") or []] or [0]) * float(x["plate"].get("floor_to_floor_m") or 3.0) for x in every)
    span_w, span_h = (X1 - X0) + (Y1 - Y0) * cos, zmax + (Y1 - Y0) * sin
    scale = max(3.0, min(560 / max(span_w, 1.0), 360 / max(span_h, 1.0)))
    pad = 48
    names = [str((x.get("building") or {}).get("name") or f"Building {i + 1}") for i, x in enumerate(every)]
    # each name on the side its building stands out to: the one nearest the street (leftmost in the oblique) on its
    # left, the others on their right, so no name lies on another building's floor
    mid = [(p["x"] + p["width_m"] / 2 - X0) + (p["y"] + p["depth_m"] / 2 - Y0) * cos for p in plates]
    on_left = [m < sum(mid) / len(mid) - 0.01 for m in mid]
    left = pad + (max((len(n) for n, l in zip(names, on_left) if l), default=0) * 6.2 + 12)
    width = max(left + span_w * scale + 150, 640)
    base = pad + 30 + span_h * scale
    lines = ["Every building at its place on the lot, each floor drawn at its own height; the lot line on the ground, dashed.",
             _stamp_line(every[0])]
    height = base + 18 + 40 + 16 * _foot_lines(lines, width - 2 * pad) + 20
    out = _svg_open(width, height, "Axonometric of every building on the lot: " + ", ".join(names))
    out.append(f'<text x="{pad}" y="{pad - 4}" font-size="14" font-weight="600">Axonometric · every building on the lot, the street at the front</text>')

    def pt(x: float, y: float, z: float) -> str:
        X = left + (x - X0) * scale + (y - Y0) * cos * scale
        Y = base - z * scale - (y - Y0) * sin * scale
        return f"{X:.1f},{Y:.1f}"

    def quad(x: float, y: float, w: float, d: float, z: float) -> str:
        return f"{pt(x, y, z)} {pt(x + w, y, z)} {pt(x + w, y + d, z)} {pt(x, y + d, z)}"

    if len(ring) >= 3:
        out.append(f'<polygon points="{" ".join(pt(a, b, 0) for a, b in ring)}" fill="{TONES["lot"]}" stroke="{TONES["ink"]}" stroke-width="0.9" stroke-dasharray="12 3 2 3 2 3"/>')
    if street:
        out.append(f'<text x="{left + (X1 - X0) * scale / 2:.1f}" y="{base + 16:.1f}" font-size="10.5" text-anchor="middle" fill="{TONES["muted"]}" letter-spacing="0.4">{_esc(street)}</text>')

    def building(x: dict, name: str, at_left: bool) -> None:
        p, ftf = x["plate"], float(x["plate"].get("floor_to_floor_m") or 3.0)
        top = 0.0
        for fl in sorted(x.get("floors") or [], key=lambda f: f["level"]):
            z = fl["level"] * ftf
            top = z
            out.append(f'<polygon points="{quad(p["x"], p["y"], p["width_m"], p["depth_m"], z)}" fill="{TONES["lot"]}" stroke="{TONES["ink"]}" stroke-width="1"/>')
            for zn in sorted(fl.get("zones") or [], key=lambda q: -(q["y"] + q["d"])):
                tone = TONES.get(zn.get("block"), TONES["services"])
                out.append(f'<polygon points="{quad(zn["x"], zn["y"], zn["w"], zn["d"], z)}" fill="{tone}" stroke="{TONES["muted"]}" stroke-width="0.6"/>')
        # the building's name beside its top floor, at the middle of its depth, on the side it stands out to
        tx, ty = pt(p["x"] if at_left else p["x"] + p["width_m"], p["y"] + p["depth_m"] / 2, top).split(",")
        anchor = ' text-anchor="end"' if at_left else ""
        out.append(f'<text x="{float(tx) + (-8 if at_left else 8):.1f}" y="{float(ty) + 4:.1f}" font-size="10.5" font-weight="600"{anchor} '
                   f'fill="{TONES["ink"]}">{_esc(name)}</text>')

    order = sorted(range(len(every)), key=lambda i: -float(every[i]["plate"]["y"]))
    bw = next((x["between"] for x in every if isinstance(x.get("between"), dict) and x["between"].get("drawn")), None)
    rear, front = order[:-1], order[-1:]
    for i in rear:
        building(every[i], names[i], on_left[i])
    if bw:
        ftf = float(every[0]["plate"].get("floor_to_floor_m") or 3.0)
        st = bw.get("stair") or {}
        ls = st.get("levels") or []
        items = [(lv, w, "corridor") for w in (bw.get("walks") or []) + (bw.get("bridges") or []) for lv in (w.get("levels") or [])]
        if st and ls:
            items += [(lv, st, "core") for lv in range(int(ls[0]), int(ls[-1]) + 1)]
        for lv, r, tone in sorted(items, key=lambda t: (t[0], t[2] == "core")):
            if all(isinstance(r.get(q), (int, float)) for q in ("x", "y", "w", "d")):
                out.append(f'<polygon points="{quad(r["x"], r["y"], r["w"], r["d"], lv * ftf)}" fill="{TONES[tone]}" stroke="{TONES["ink"] if tone == "core" else TONES["muted"]}" stroke-width="{0.9 if tone == "core" else 0.6}"/>')
    for i in front:
        building(every[i], names[i], on_left[i])
    bar, bwid = _scale_bar(left, base + 26, scale)
    out += bar
    out.append(f'<text x="{left + bwid + 12:.1f}" y="{base + 35:.1f}" font-size="9.5" fill="{TONES["muted"]}">along the frontage and in height; the depth is drawn at half</text>')
    out += _foot(lines, pad, base + 66, width - 2 * pad)
    out.append("</svg>")
    return "\n".join(out)


def _wrap_words(text: str, width: int) -> list[str]:
    """A line of words broken at spaces into lines of at most `width` characters (a longer word stands alone). Pure."""
    lines, cur = [], ""
    for w in text.split():
        if cur and len(cur) + 1 + len(w) > width:
            lines.append(cur)
            cur = w
        else:
            cur = f"{cur} {w}" if cur else w
    return lines + ([cur] if cur else [])


def _cuts(ring: list, at: float, axis: str) -> list[float]:
    """Where the line x = at (axis "x") or y = at (axis "y") crosses a polygon's edges: the other coordinate of each
    crossing, sorted. Pure."""
    hits = []
    n = len(ring)
    for i in range(n):
        (x1, y1), (x2, y2) = ring[i], ring[(i + 1) % n]
        a1, a2, b1, b2 = (x1, x2, y1, y2) if axis == "x" else (y1, y2, x1, x2)
        if (a1 - at) * (a2 - at) <= 0 and a1 != a2:
            hits.append(b1 + (at - a1) / (a2 - a1) * (b2 - b1))
    return sorted(hits)


def svg_site_plan(L: dict, site: dict, massing: dict, ledger: dict, bearing: float | None = None, street: str | None = None) -> str:
    """The code site plan: the lot, the yards dimensioned in chains along the sheet's foot and right (a polygon lot's
    too, measured across at the envelope's middle), the setback envelope, the footprint, the retained trees' protection barriers where the site
    records positions, a scale bar, the street named at its edge, a north arrow where the bearing is known, and the
    table a plan checker reads: FSR, coverage, height and yards against the schedule where the stack has one. The
    table's columns are measured from what they hold, and the plan takes the sheet's width (20 Nov 2026: cells printed
    over the status column, a band of empty paper sat beside the plan, the side labels straddled the lot line, the
    lot's caption ran off the sheet and a polygon lot's yards had no dimension). A form of more than one building (an
    R1-1 courtyard) draws every building's footprint under its name, reads the coverage on them all and gives each its
    own height row (8 Dec 2026: the sheet drew the front building only)."""
    lot, env = massing["lot"], massing["envelope"]
    W, D = lot["frontage_m"], lot["depth_m"]
    sb = env["setbacks_m"]
    pm = next(m for m in massing["masses"] if m["name"] == "proposed")
    results = ledger["results"]
    pad = 48
    bb = lot.get("bbox") or [0, 0, W, D]      # a polygon lot is drawn as itself, in its own extent
    polygon_lot = bool(lot.get("bbox"))
    bw, bd = max(bb[2] - bb[0], 1.0), max(bb[3] - bb[1], 1.0)
    blds = [b for b in (pm.get("buildings") or []) if b.get("footprint")]
    many = len(blds) > 1
    if many:
        foot = sum(float(b["plate_area_m2"]) for b in blds)
    else:
        foot = float(pm["plate_area_m2"]) if pm.get("parts") else pm["plate_width_m"] * pm["plate_depth_m"]      # a plate in two parts: its own area, not the rectangle round it
    rows = [("Site area", f'{lot["area_m2"]:,.1f} m²', "", "")]
    fsr = _find(results, check="district_outright_fsr")
    if pm.get("fsr") is None:
        # a laneway house under Section 11 (massing fsr_excluded): its floor area is its own, not in the lot's FSR
        rows.append(("Floor space ratio", f'allowable in zoned FSR ({pm["gfa_m2"]:,.0f} m², {pm.get("fsr_excluded") or "by the by-law"})', "", "info"))
    else:
        rows.append(("Floor space ratio", f'{pm["fsr"]:.2f} ({pm["gfa_m2"]:,.0f} m²)', f'{fsr["values"].get("max_fsr_outright")} outright' if fsr else "no schedule in the stack", fsr["status"] if fsr else "info"))
    hgt = _find(results, check="district_outright_height")
    if many:
        # a row a building, each against the schedule's figure: within it is a pass, over it keeps the ledger's word
        lim = hgt["values"].get("max_height_m_outright") if hgt else None
        for b in blds:
            nm = str(b["name"])
            nm = nm[:1].lower() + nm[1:] if nm[1:2].islower() else nm
            over = isinstance(lim, (int, float)) and float(b["height_m"]) > float(lim) + 1e-9
            stt = (("conditional" if hgt["status"] == "pass" else hgt["status"]) if over else "pass" if isinstance(lim, (int, float)) else hgt["status"]) if hgt else "info"
            rows.append((f"Height, {nm}", f'{b["height_m"]:g} m, {b["storeys"]} storeys', f"{lim} m outright" if hgt else "no schedule in the stack", stt))
    else:
        rows.append(("Height", f'{pm["height_m"]} m, {pm["storeys"]} storeys', f'{hgt["values"].get("max_height_m_outright")} m outright' if hgt else "no schedule in the stack", hgt["status"] if hgt else "info"))
    cov_rule = next((r for r in results if r["rule_id"].endswith(".site_coverage") and r["status"] != "not_applicable"), None)
    area = float(lot["area_m2"] or 0) or 1.0
    rows.append(("Site coverage", f'{foot / area * 100:.0f}% ({foot:,.0f} m²' + (f", {len(blds)} buildings" if many else "") + ")", f'{cov_rule["values"].get("max_site_coverage", 0) * 100:.0f}% maximum' if cov_rule else "no schedule in the stack", ("pass" if foot / area <= cov_rule["values"].get("max_site_coverage", 1) else "conditional") if cov_rule else "info"))
    yards = _find(results, check="district_setbacks")
    # the streets and the lane the architect set along the lot (site.lot_edges, massing's envelope.sides): every street
    # takes the front yard, the lane its own row; a rear or side no edge takes has no row
    sides = env.get("sides") or {}
    lane_at = next((s for s in ("rear", "left", "right") if sides.get(s) == "lane"), None)

    def yard_row(label: str, v, mn) -> tuple:
        # with no yard rule in the stack the yards are the option's own figures, unchecked: the same Uncertain answer 3
        # gives coverage.yards (24 Nov 2026; this row read "placeholder · info" beside answer 3's "not checked")
        return (label, f'{v} m', f'{mn} m minimum' if mn is not None else ("not checked: no yard rule in the rules" if not yards else "not given"),
                ("pass" if (v or 0) + 1e-9 >= mn else "conditional") if mn is not None else ("uncertain" if not yards else "info"))
    for k in ("front", "rear", "side"):
        if sides and k == "rear" and sides.get("rear") in ("street", "lane"):
            continue
        if sides and k == "side" and all(sides.get(s) in ("street", "lane") for s in ("left", "right")):
            continue
        mn = (yards or {}).get("values", {}).get(f"min_{k}_yard_m") if yards else None
        more = k == "front" and any(sides.get(s) == "street" for s in ("rear", "left", "right"))
        rows.append(yard_row(f"{k.capitalize()} yard" + (", every street" if more else ""), sb.get(k), mn))
    if lane_at:
        mn = (yards or {}).get("values", {}).get(f"min_{'rear' if lane_at == 'rear' else 'side'}_yard_m") if yards else None
        rows.append(yard_row("Lane yard" + ("" if lane_at == "rear" else f", {lane_at} side"), boundary.yard_for("rear", "lane", sb), mn))
    # a corner's exterior side yard, where the schedule sets one: its own row, as the ledger's table has it (9 Dec 2026:
    # the sheet had none, so a yard drawn in red below had no row to read against)
    yv = (yards or {}).get("values") or {}
    ext_yard = yv.get("exterior_side_yard") if isinstance(yv.get("exterior_side_yard"), dict) else None
    if ext_yard and yv.get("setback_exterior_side_m") is not None:
        rows.append(yard_row("Exterior side yard, corner", yv["setback_exterior_side_m"], ext_yard.get("min_m")))
    # the yards under the schedule's minimum, by the side of the lot they are on: drawn in red, a variance asked (9 Dec
    # 2026, Kai's markup of a pre-application package's code site plan: "if asking for a variance, highlight in red").
    # The same tests as the yards rule's finding (checks.short_yard_sides); a corner's flanking street the lot's edges do
    # not name is read on the side the massing stood the block at, where the context recorded the cross street's side
    short_sides: dict = {}
    if yards:
        from .checks import short_yard_sides
        cross = (((site.get("osm") or {}).get("frame") or {}).get("snapped_m") or {}).get("cross_street") or {}
        turned = round(float(((lot.get("orientation") or {}).get("rotate_deg")) or 0)) % 360 in (90, 270)
        flank = pm.get("at_street_corner") if (cross.get("side") in ("left", "right") or turned) else None
        opt_sb = ((ledger.get("inputs") or {}).get("option") or {}).get("setbacks_m") or sb
        short_sides = short_yard_sides(opt_sb, {k: yv.get(f"min_{k}_yard_m") for k in ("front", "rear", "side")}, yv.get("lot_edges"), ext_yard, flank)
    trees = massing.get("trees") or {}
    rows.append(("Trees", f'{trees.get("after", "?")} after development', f'Schedule C requires {trees.get("required", "?")}', "pass" if trees and (trees.get("shortfall") or 0) == 0 else "conditional") if trees else ("Trees", "no survey on file", "", "uncertain"))
    ans = ledger["summary"]["answers"]["allowed"]
    # the verdict and the path run long: they go under the table as lines of their own, not in its columns
    allowed = [f'Allowed outright: {ans["outright"]["verdict"]}' + (f'; by rezoning: {ans["by_rezoning"]["verdict"]}' if ans.get("rezoning_path") else ""),
               f'Path: {ans["rezoning_path"]}' if ans.get("rezoning_path") else "No rezoning path stated"]
    # the columns, each as wide as its widest cell at its own size, and a gutter between
    gut = 18
    widest = [max(_tw(r[i], 11) for r in rows) for i in range(3)] + [max(_tw(r[3], 10.5) for r in rows)]
    cols = (0, widest[0] + gut, widest[0] + widest[1] + 2 * gut, widest[0] + widest[1] + widest[2] + 3 * gut)
    table_w = cols[3] + widest[3]
    width = max(pad + table_w + pad, 680)
    inner = width - 2 * pad
    # project north (24 Nov 2026, Kai: "the plans should always show project north"; FIG 01 is drawn so, and this sheet
    # stood street-down beside it): the lot frame turned on the page by the quarter turn nearest north up. rot gives a
    # lot point's direction on the page (y down); the street's side of the lot faces street_dir on the page.
    q = project_turn(bearing)
    cq, sq = round(math.cos(math.radians(q))), round(math.sin(math.radians(q)))
    rot = lambda x, y: (cq * x + sq * y, sq * x - cq * y)
    box_c = [rot(x, y) for x, y in ((bb[0], bb[1]), (bb[2], bb[1]), (bb[2], bb[3]), (bb[0], bb[3]))]
    u0, v0 = min(c[0] for c in box_c), min(c[1] for c in box_c)
    pw_m, pd_m = max(max(c[0] for c in box_c) - u0, 1.0), max(max(c[1] for c in box_c) - v0, 1.0)
    street_dir = (-sq, cq)      # (0, 1) the bottom, (0, -1) the top, (-1, 0) the left, (1, 0) the right
    # the plan takes the sheet's width, at most 320 px tall, with room for the street's name on the side it is on and,
    # below and to the right, for the setback dimensions pulled out of the drawing in two tiers (8 Dec 2026, Kai: "show
    # setback dimension lines pulled and aligned to bottom and right"; they were drawn inside the lot, across the yards)
    lot_ring = lot.get("polygon") or [[0, 0], [W, 0], [W, D], [0, D]]
    env_ring = env.get("polygon") or []
    off_b = 44 if street_dir == (0, 1) else 16          # from the lot's foot to the first tier, past the street's name
    off_r = 44 if street_dir == (1, 0) else 16
    TIER = 24
    left_res = 30 + (40 if street_dir[0] < 0 else 0)
    right_res = (off_r + TIER + 14) if env_ring else 30 + (34 if street_dir[0] > 0 else 0)
    scale = max(3.0, min((inner - left_res - right_res) / pw_m, 320 / pd_m))
    pw, pd = pw_m * scale, pd_m * scale
    ox = pad + left_res + max(0.0, (inner - left_res - right_res - pw) / 2)
    oy = pad + 24 + (30 if street_dir[1] < 0 else 0)
    allowed = [ln for a in allowed for ln in _wrap_words(a, max(40, int(inner / (11 * EM_PER_CHAR))))]
    # the caption under the lot, wrapped to the sheet; the lines are named in the key beside the scale bar
    trees_barriers = {b.get("tree"): b.get("barrier_m") for b in (trees.get("retained_barriers") or [])}
    ctx_trees = ((site.get("context") or {}).get("trees") or [])
    placed_trees = [t for t in ctx_trees if t.get("x") is not None and t.get("y") is not None]
    drawn = sum(1 for t in placed_trees if trees_barriers.get(t.get("id")))
    lot_words = ((f'Lot polygon {lot.get("polygon_area_m2", lot["area_m2"]):,.0f} m² ({(lot.get("shape") or {}).get("class", "polygon").replace("_", " ")}); '
                  f'the plate box inside the setback line {env["width_m"]} × {env["depth_m"]} m' if polygon_lot else f'Lot {W} × {D} m; inside the setback line {env["width_m"]} × {env["depth_m"]} m')
                 + (f'; blue: the footprints of the {_count_word(len(blds))} buildings, each named' if many else '; blue: the footprint') + (f'; {drawn} protection barrier{"s" if drawn != 1 else ""} (By-law 9958, Schedule A)' if drawn else ('; the retained trees have no surveyed position, so no barriers are drawn' if trees_barriers else "")) + '.')
    cap_lines = _wrap_words(lot_words, max(40, int(inner / (11 * EM_PER_CHAR))))
    PB, PR = oy + pd, ox + pw                          # the lot's foot and its right on the sheet
    yi, xi = PB + off_b, PR + off_r                    # the first tier of each chain: the yards and what they leave
    yo, xo = yi + TIER, xi + TIER                      # the second: the lot across
    chains_foot = (yo + 14) if env_ring else PB + (30 if street_dir == (0, 1) else 14)
    bar_y = chains_foot + 14
    # the key: the property line and the setback line, after the scale bar and the north arrow, or a row of its own
    key = [("property line", f'stroke="{TONES["ink"]}" stroke-width="1.4" stroke-dasharray="10 2.5 2 2.5 2 2.5"'),
           ("setback line", f'stroke="{TONES["envelope"]}" stroke-width="1.3" stroke-dasharray="6 4"')]
    if polygon_lot and env.get("box"):
        key.append(("plate box", f'stroke="{TONES["envelope"]}" stroke-width="0.8" stroke-dasharray="2 2"'))
    if short_sides and env_ring:
        # the yard's dimension in red, ticked as on the drawing: said once, in words a checker reads
        red_dim = f'stroke="{VARIANCE_TONE}" stroke-width="0.9" marker-start="url(#tick-red)" marker-end="url(#tick-red)"'
        words_v = "red: below the zoning's minimum, a variance asked"
        if sum(30 + _tw(k, 10) + 18 for k, _ in key) + 30 + _tw(words_v, 10) > inner:
            words_v = "red: under the minimum, a variance"
        key.append((words_v, red_dim))
    key_w = sum(30 + _tw(k, 10) + 18 for k, _ in key)
    bar, bwid = _scale_bar(pad, bar_y, scale)
    # the north arrow at the sheet's bottom right (8 Dec 2026, Kai), the key after the scale bar
    key_x = pad + bwid + 26
    key_row = key_x + key_w > width - pad - (40 if bearing is not None else 0)
    if key_row:
        key_x = pad
    cap_y = bar_y + 36 + (24 if key_row else 0)
    ty = round(cap_y + 16 * len(cap_lines) + 8, 1)
    table_h = 34 + 18 * len(rows) + 10 + 16 * len(allowed)
    foot_y = ty + table_h + 14
    height = foot_y + 16 + 16
    out = _svg_open(width, height, "Code site plan")
    out.append(f'<text x="{pad}" y="{pad - 4}" font-size="14" font-weight="600">Code site plan · metres, {"project north up" if bearing is not None else "street at the bottom"}</text>')
    # a lot point in page metres (turned to project north, from the turned extent's top-left), then on the sheet
    P = lambda x, y: (rot(x, y)[0] - u0, rot(x, y)[1] - v0)
    T = lambda x, y: (ox + P(x, y)[0] * scale, oy + P(x, y)[1] * scale)
    pts = lambda ring: " ".join(f"{T(x, y)[0]:.1f},{T(x, y)[1]:.1f}" for x, y in ring)
    out.append(f'<polygon points="{pts(lot_ring)}" fill="{TONES["lot"]}" stroke="none"/>')
    if polygon_lot and (env.get("box") or {}).get("ring"):
        out.append(f'<polygon points="{pts(env["box"]["ring"])}" fill="none" stroke="{TONES["envelope"]}" stroke-width="0.8" stroke-dasharray="2 2"/>')    # a turned plate box
    elif polygon_lot and env.get("box"):
        bx = env["box"]
        box_ring = [[bx["x"], bx["y"]], [bx["x"] + bx["w"], bx["y"]], [bx["x"] + bx["w"], bx["y"] + bx["d"]], [bx["x"], bx["y"] + bx["d"]]]
        out.append(f'<polygon points="{pts(box_ring)}" fill="none" stroke="{TONES["envelope"]}" stroke-width="0.8" stroke-dasharray="2 2"/>')
    # the footprint as the massing has it: a rectangle, turned where the architect turned the mass; its words go on
    # after the lines, so the lines never cross them
    label = f'fill="{TONES["ink"]}" stroke="{TONES["paper"]}" stroke-width="2.5" paint-order="stroke"'
    fp_words_out: list[str] = []
    if many:
        # every building of the form, each named in its own outline: the name, then its size and storeys where they fit
        for b in blds:
            out.append(f'<polygon points="{pts(b["footprint"])}" fill="{TONES["two_bed"]}" fill-opacity="0.55" stroke="{TONES["accessible"]}" stroke-width="1.2"/>')
            fp_page = [T(x, y) for x, y in b["footprint"]]
            fx, fy = min(p[0] for p in fp_page), min(p[1] for p in fp_page)
            room, tall = max(p[0] for p in fp_page) - fx - 10, max(p[1] for p in fp_page) - fy
            dims, levels = f'{b["width_m"]:g} × {b["depth_m"]:g} m', f'{b["storeys"]} storeys'
            short = str(b["name"]).replace(" building", "").split(" (")[0]
            if tall >= 34:
                # the name, then the size and storeys on one line, or on two where the outline is tall enough
                lines = [_fit([str(b["name"]), short], room, 10)]
                one = _fit([f"{dims}, {levels}"], room, 10)
                lines += [one] if one else ([_fit([dims], room, 10), _fit([levels, f'{b["storeys"]} st.'], room, 10)] if tall >= 46 else [_fit([levels, f'{b["storeys"]} st.'], room, 10)])
            else:
                lines = [_fit([f"{b['name']}, {dims}, {levels}", f"{b['name']}, {levels}", str(b["name"]), short], room, 10)]
            lines = lines[:1] + [ln for ln in lines[1:] if ln] if lines[0] else []
            for i, ln in enumerate(lines):
                bold = "" if i else ' font-weight="600"'
                fp_words_out.append(f'<text x="{fx + 6:.1f}" y="{fy + 14 + 13 * i:.1f}" font-size="10"{bold} {label}>{_esc(ln)}</text>')
    else:
        out.append(f'<polygon points="{pts(pm["footprint"])}" fill="{TONES["two_bed"]}" fill-opacity="0.55" stroke="{TONES["accessible"]}" stroke-width="1.2"/>')
        fp_page = [T(x, y) for x, y in pm["footprint"]]
        fx, fy = min(p[0] for p in fp_page), min(p[1] for p in fp_page)     # its top-left on the sheet
        fp_words = (f'two parts, {pm["plate_area_m2"]:,.0f} m² a floor, {pm["storeys"]} storeys' if pm.get("parts") else
                    f'{pm["plate_width_m"]} × {pm["plate_depth_m"]} m, {pm["storeys"]} storeys' + (f', turned {pm["angle_deg"]:g}°' if pm.get("angle_deg") else ""))
        fp_room = max(p[0] for p in fp_page) - fx
        if _tw(fp_words, 10) + 8 > fp_room:
            fp_words = _fit([fp_words, f'{pm["plate_width_m"]} × {pm["plate_depth_m"]} m', f'{pm["storeys"]} st.'], fp_room - 4, 10) or ""
        if fp_words:
            fp_words_out.append(f'<text x="{fx + 6:.1f}" y="{fy + 14:.1f}" font-size="10" {label}>{_esc(fp_words)}</text>')
    # the setback line and the property line over the buildings (8 Dec 2026, Kai: "the massing currently placed goes
    # over the setbacks. Show property line and setback line."): drawn under the footprints, the envelope's dash went
    # out of sight wherever a building stood on it, and a building at its yard read as one past it
    if env_ring:
        out.append(f'<polygon points="{pts(env_ring)}" fill="none" {key[1][1]}/>')
    out.append(f'<polygon points="{pts(lot_ring)}" fill="none" {key[0][1]}/>')
    out += fp_words_out
    # the street, named at its edge, on whichever side of the sheet the turn put it; its words knock the dimensions'
    # extension lines out where they cross
    st = _esc((f"{street} · street side" if street else "street side").upper())
    street_text = f'font-size="10" font-weight="600" letter-spacing="0.5" text-anchor="middle" fill="{TONES["muted"]}" stroke="{TONES["paper"]}" stroke-width="3" paint-order="stroke"'
    rule = f'stroke="{TONES["muted"]}" stroke-width="0.8" stroke-dasharray="1 3"'
    st_w = _tw(st, 10) + 0.5 * len(st)
    taken: list[tuple] = []                           # what a dimension's words must keep clear of on the sheet
    street_out: list[str] = []
    if street_dir == (0, 1):
        street_out.append(f'<line x1="{ox:.1f}" y1="{PB + 12:.1f}" x2="{PR:.1f}" y2="{PB + 12:.1f}" {rule}/>')
        street_out.append(f'<text x="{ox + pw / 2:.1f}" y="{PB + 26:.1f}" {street_text}>{st}</text>')
        taken.append((ox + pw / 2 - st_w / 2, PB + 18, ox + pw / 2 + st_w / 2, PB + 29))
    elif street_dir == (0, -1):
        street_out.append(f'<line x1="{ox:.1f}" y1="{oy - 12:.1f}" x2="{PR:.1f}" y2="{oy - 12:.1f}" {rule}/>')
        street_out.append(f'<text x="{ox + pw / 2:.1f}" y="{oy - 18:.1f}" {street_text}>{st}</text>')
        taken.append((ox + pw / 2 - st_w / 2, oy - 26, ox + pw / 2 + st_w / 2, oy - 15))
    else:
        sx = ox - 12 if street_dir[0] < 0 else PR + 12
        tx_, turn = (sx - 6, -90) if street_dir[0] < 0 else (sx + 6, 90)
        street_out.append(f'<line x1="{sx:.1f}" y1="{oy:.1f}" x2="{sx:.1f}" y2="{PB:.1f}" {rule}/>')
        street_out.append(f'<text x="{tx_:.1f}" y="{oy + pd / 2:.1f}" transform="rotate({turn} {tx_:.1f} {oy + pd / 2:.1f})" {street_text}>{st}</text>')
        taken.append((min(tx_ - 8, tx_ - 2), oy + pd / 2 - st_w / 2, max(tx_ + 8, tx_ + 2), oy + pd / 2 + st_w / 2))
    # the setback dimensions, pulled out of the drawing and aligned along its foot and its right, as an architect
    # strings them: the first tier the yards and what they leave between the setback lines, the second the lot across.
    # Each is measured where it crosses the envelope's middle (a polygon lot's too); a yard's words are its kind and
    # setback, or "street" / "lane" where the architect set that edge (massing's envelope.yards_m)
    dims_out: list[str] = []
    if env_ring:
        ym = env.get("yards_m")

        def yard_words(s: str) -> str:
            k = s if s in ("front", "rear") else "side"
            if not ym:
                return f"{k} {sb.get(k)} m"
            role = sides.get(s) if s != "front" else None
            return f"{role if role in ('street', 'lane') else k} {ym[s]:g} m"

        def side_of(du: float, dv: float) -> str:
            # the lot's side a direction on the sheet points to: the lot frame's y runs from the street, its x from
            # the left (rot is a reflection, its own inverse)
            dx, dy = rot(du, dv)
            return ("front" if dy < 0 else "rear") if abs(dy) > abs(dx) else ("left" if dx < 0 else "right")

        def reach(ring: list, t: float, axis: str):
            # how far a ring reaches toward the chain at t: its lowest point there (axis "x") or its rightmost ("y")
            for d in (0.0, 1e-3, -1e-3, 1e-2, -1e-2):
                hits = _cuts(ring, t + d, axis)
                if hits:
                    return max(hits)
            return None
        lot_p = [P(x, y) for x, y in lot_ring]
        env_p = [P(x, y) for x, y in env_ring]
        um = (min(p[0] for p in env_p) + max(p[0] for p in env_p)) / 2
        vm = (min(p[1] for p in env_p) + max(p[1] for p in env_p)) / 2
        chains = []
        lu, eu = _cuts(lot_p, vm, "y"), _cuts(env_p, vm, "y")
        if len(lu) >= 2 and len(eu) >= 2:
            chains.append(("foot", [lu[0], eu[0], eu[-1], lu[-1]]))
        lv, ev = _cuts(lot_p, um, "x"), _cuts(env_p, um, "x")
        if len(lv) >= 2 and len(ev) >= 2:
            chains.append(("right", [lv[0], ev[0], ev[-1], lv[-1]]))
        # fine lines (8 Dec 2026, Kai: "dimension lines should be thinner")
        ink = f'stroke="{TONES["ink"]}" stroke-width="0.45" fill="none"'
        ext = f'stroke="{TONES["muted"]}" stroke-width="0.35"'
        words = f'font-size="9.5" fill="{TONES["ink"]}" stroke="{TONES["paper"]}" stroke-width="2.5" paint-order="stroke"'
        red_ink = f'stroke="{VARIANCE_TONE}" stroke-width="0.9" fill="none"'
        red_words = f'font-size="9.5" font-weight="600" fill="{VARIANCE_TONE}" stroke="{TONES["paper"]}" stroke-width="2.5" paint-order="stroke"'
        jobs = []                                     # (order, text, candidates, turned, red)
        for where, ts in chains:
            foot = where == "foot"
            o0 = ox if foot else oy                   # the sheet's coordinate along the chain
            rings = [lot_p, env_p, env_p, lot_p]
            for i, t in enumerate(ts):
                r = reach(rings[i], t, "x" if foot else "y")
                start = (oy if foot else ox) + (r if r is not None else (vm if foot else um)) * scale + 3
                end = (yo if foot else xo) + 3 if i in (0, 3) else (yi if foot else xi) + 3
                at = o0 + t * scale
                if end - start > 2:
                    dims_out.append(f'<path d="M{at:.1f} {start:.1f}V{end:.1f}" {ext}/>' if foot else f'<path d="M{start:.1f} {at:.1f}H{end:.1f}" {ext}/>')
            sides_at = (side_of(-1, 0), side_of(1, 0)) if foot else (side_of(0, -1), side_of(0, 1))
            for a, b, line in ((0, 1, yi if foot else xi), (1, 2, yi if foot else xi), (2, 3, yi if foot else xi), (0, 3, yo if foot else xo)):
                pa, pb = o0 + ts[a] * scale, o0 + ts[b] * scale
                if pb - pa < 1.5:
                    continue
                # a yard under the schedule's minimum: its line, ticks and words in red
                red = (a, b) in ((0, 1), (2, 3)) and (sides_at[0] if a == 0 else sides_at[1]) in short_sides
                pen, tk = (red_ink, "tick-red") if red else (ink, "tick")
                dims_out.append(f'<path d="M{pa:.1f} {line:.1f}H{pb:.1f}" {pen} marker-start="url(#{tk})" marker-end="url(#{tk})"/>' if foot else
                                f'<path d="M{line:.1f} {pa:.1f}V{pb:.1f}" {pen} marker-start="url(#{tk})" marker-end="url(#{tk})"/>')
                metres = abs(ts[b] - ts[a])
                text = (f"lot {_metres(metres)} m" if (a, b) == (0, 3) else f"{_metres(metres)} m" if (a, b) == (1, 2) else
                        yard_words(sides_at[0] if a == 0 else sides_at[1]))
                w, mid, fits = _tw(text, 9.5), (pa + pb) / 2, _tw(text, 9.5) + 6 <= pb - pa
                # where the words may go, in order: over the line (toward the drawing) or under it where they fit the
                # span; a narrow yard's past the chain's open end, or under the line reaching back along it; never
                # into the corner where the two chains meet unless nothing else is clear
                if foot:
                    near, far = (mid, line - 3, "middle"), (mid, line + 10, "middle")
                    before, after = (pa - 4, line + 3.4, "end"), (pb + 4, line + 3.4, "start")
                    back_a, back_b = (pa, line + 10, "start"), (pb, line + 10, "end")
                else:
                    near, far = (line - 2.5, mid, "middle"), (line + 10, mid, "middle")
                    before, after = (line + 3.4, pa - 4, "start"), (line + 3.4, pb + 4, "end")
                    back_a, back_b = (line + 10, pa, "end"), (line + 10, pb, "start")
                if (a, b) in ((0, 3), (1, 2)):
                    cands, order = ([near, far] if fits else []) + [near], 0 if (a, b) == (0, 3) else 1
                elif a == 0:
                    cands, order = ([near, far] if fits else []) + [before, back_a, far], 2
                else:
                    cands, order = ([near, far] if fits else []) + [after, back_b, far], 3
                jobs.append((order, text, cands, not foot, red))

        def box(x: float, y: float, anchor: str, text: str, turned: bool) -> tuple:
            w = _tw(text, 9.5)
            if not turned:
                x0 = x - (w / 2 if anchor == "middle" else w if anchor == "end" else 0)
                return (x0, y - 7.6, x0 + w, y + 2.4)
            y0 = y - (w / 2 if anchor == "middle" else w if anchor == "start" else 0)   # turned a quarter back: it reads up
            return (x - 7.6, y0, x + 2.4, y0 + w)

        def clear(bx: tuple) -> bool:
            return (bx[0] >= 2 and bx[2] <= width - 2 and bx[1] >= pad and bx[3] <= chains_foot
                    and not any(bx[0] < o[2] and o[0] < bx[2] and bx[1] < o[3] and o[1] < bx[3] for o in taken))
        for _, text, cands, turned, red in sorted(jobs, key=lambda j: j[0]):
            x, y, anchor = next((c for c in cands if clear(box(*c, text, turned))), cands[-1])
            taken.append(box(x, y, anchor, text, turned))
            spin = f' transform="rotate(-90 {x:.1f} {y:.1f})"' if turned else ""
            dims_out.append(f'<text x="{x:.1f}" y="{y:.1f}" text-anchor="{anchor}"{spin} {red_words if red else words}>{_esc(text)}</text>')
        tick = lambda id_, tone: (f'<marker id="{id_}" viewBox="0 0 8 8" refX="4" refY="4" markerWidth="8" markerHeight="8" markerUnits="userSpaceOnUse" orient="auto">'
                                  f'<path d="M1.5 6.5L6.5 1.5" stroke="{tone}" stroke-width="0.8"/></marker>')
        out.insert(2, f'<defs>{tick("tick", TONES["ink"])}' + (tick("tick-red", VARIANCE_TONE) if short_sides else "") + '</defs>')
    # the extension lines go under the street's words, which knock them out; the dimensions' own words on top
    out += [d for d in dims_out if d.startswith("<path")] + street_out + [d for d in dims_out if not d.startswith("<path")]
    # trees with a position and a barrier
    for t in placed_trees:
        r = trees_barriers.get(t.get("id"))
        cx, cy = T(float(t["x"]), float(t["y"]))
        out.append(f'<circle cx="{cx:.1f}" cy="{cy:.1f}" r="{max(3, 1.5 * scale / 2):.1f}" fill="{TONES["tree"]}" stroke="{TONES["tree_line"]}" stroke-width="0.8"/>')
        if r:
            out.append(f'<circle cx="{cx:.1f}" cy="{cy:.1f}" r="{float(r) * scale:.1f}" fill="none" stroke="{TONES["tree_line"]}" stroke-width="0.8" stroke-dasharray="3 2"/>')
    out += bar
    if bearing is not None:
        out += _north(width - pad - 14, bar_y + 2, bearing - q)   # true north on the turned sheet, at its bottom right
    ky = bar_y + (30 if key_row else 3)
    kx = key_x
    for word, look in key:
        out.append(f'<line x1="{kx:.1f}" y1="{ky:.1f}" x2="{kx + 24:.1f}" y2="{ky:.1f}" {look}/>')
        out.append(f'<text x="{kx + 30:.1f}" y="{ky + 3.5:.1f}" font-size="10" fill="{TONES["ink"]}">{word}</text>')
        kx += 30 + _tw(word, 10) + 18
    for i, ln in enumerate(cap_lines):
        out.append(f'<text x="{pad}" y="{cap_y + i * 16:.1f}" font-size="11" fill="{TONES["muted"]}">{_esc(ln)}</text>')
    # the table
    tx = pad
    out.append(f'<text x="{tx}" y="{ty + 12:.1f}" font-size="12" font-weight="600">What the plan checker reads</text>')
    for i, (k, v, lim, stt) in enumerate(rows):
        y = ty + 34 + i * 18
        out.append(f'<line x1="{tx}" y1="{y + 5:.1f}" x2="{tx + table_w:.1f}" y2="{y + 5:.1f}" stroke="{TONES["rule"]}" stroke-width="0.8"/>')
        out.append(f'<text x="{tx + cols[0]:.1f}" y="{y:.1f}" font-size="11" fill="{TONES["muted"]}">{_esc(k)}</text>')
        out.append(f'<text x="{tx + cols[1]:.1f}" y="{y:.1f}" font-size="11">{_esc(v)}</text>')
        if lim:
            out.append(f'<text x="{tx + cols[2]:.1f}" y="{y:.1f}" font-size="11" fill="{TONES["muted"]}">{_esc(lim)}</text>')
        if stt:
            out.append(f'<text x="{tx + cols[3]:.1f}" y="{y:.1f}" font-size="10.5" font-weight="600" fill="{STATUS_TONE.get(stt, "#5f6672")}">{_esc(stt)}</text>')
    ay = ty + 34 + len(rows) * 18 + 14
    for i, ln in enumerate(allowed):
        weight = "" if i else ' font-weight="600"'
        out.append(f'<text x="{tx}" y="{ay + i * 16:.1f}" font-size="11"{weight}>{_esc(ln)}</text>')
    out += _foot([_stamp_line(L)], pad, foot_y, inner)
    out.append("</svg>")
    return "\n".join(out)


SHEETS = ("stacking", "plans", "elevations", "axon", "site-plan")


def project_turn(bearing: float | None) -> int:
    """The quarter turn, clockwise on the sheet, that brings a street-down drawing nearest north up: 0, 90, 180 or -90,
    and 0 where the bearing is not known. The page's projectTurn (figures/common.js) is the twin; FIG 01 and the code
    site plan turn by it. Pure."""
    if bearing is None:
        return 0
    t = ((float(bearing) - 90) % 360 + 540) % 360 - 180
    q = int(math.floor(t / 90 + 0.5)) * 90
    return q + 360 if q <= -180 else q


def lot_bearing(site: dict, massing: dict) -> float | None:
    """The bearing of the lot frame's x axis (along the frontage), clockwise from north, where the site's context frame
    gives it (`osm.frame.x_axis_bearing_deg`); a lot turned to another front (`lot.orientation`, θ anticlockwise) adds
    θ, as the page's siteContext does. None without a frame. Pure."""
    b = (((site or {}).get("osm") or {}).get("frame") or {}).get("x_axis_bearing_deg")
    if not isinstance(b, (int, float)) or isinstance(b, bool):
        return None
    turn = float((((massing or {}).get("lot") or {}).get("orientation") or {}).get("rotate_deg") or 0)
    return (float(b) + turn) % 360


def sheets(L: dict, site: dict, massing: dict, ledger: dict) -> dict[str, str]:
    from .checks import front_street
    bearing = lot_bearing(site, massing)
    street = front_street(site or {})
    # the plans are drawn in the plate's own frame: a mass turned anticlockwise by angle_deg turns its x axis with it
    angle = float(next((m.get("angle_deg") or 0 for m in massing.get("masses") or [] if m.get("name") == "proposed"), 0) or 0)
    plate_bearing = None if bearing is None else (bearing - angle) % 360
    out = {"stacking": svg_stacking(L), "plans": svg_plans(L, plate_bearing, street), "elevations": svg_elevations(L, massing), "axon": svg_axon(L),
           "site-plan": svg_site_plan(L, site, massing, ledger, bearing, street)}
    # one building of an R1-1 form with its own exterior stairs (stair_between.exterior): drawn at its place on the lot,
    # so the stairs and walkways outside its plate show (9 Dec 2026)
    if not L.get("others") and (L.get("exterior") or {}).get("drawn") and not angle:
        out["plans"] = svg_plans_together([L], plate_bearing, street)
    # a form of several buildings (8 Dec 2026, Kai: "show both buildings in the memo's plan sheets"): the plans, the
    # stacking and the axonometric draw every building, one under another, each under its name
    others = [o for o in (L.get("others") or []) if isinstance(o, dict) and o.get("plate")]
    if others:
        every = sorted([L] + others, key=lambda x: int((x.get("building") or {}).get("index") or 0))
        names = [str((x.get("building") or {}).get("name") or f"Building {i + 1}") for i, x in enumerate(every)]
        # every building on one plan a floor, at their places on the lot (8 Dec 2026, Kai), where their plates say where
        # they stand; else one under another
        placed = all(all(isinstance((o.get("plate") or {}).get(k), (int, float)) for k in ("x", "y", "width_m", "depth_m")) for o in every)
        out["plans"] = (svg_plans_together(every, plate_bearing, street) if placed else
                        _svg_stack([svg_plans(o, plate_bearing, street) for o in every], names, "Plans by program, every building"))
        out["stacking"] = _svg_stack([svg_stacking(o) for o in every], names, "Stacking, every building")
        # one axonometric with every building at its place, the lot line under them (9 Dec 2026, Kai: "show the front and
        # rear building together. it should not need a click to look at the whole site"); else one under another
        ring = ((massing.get("lot") or {}).get("polygon") or None) if not angle else None
        out["axon"] = (svg_axon_together(every, ring, street) if placed else
                       _svg_stack([svg_axon(o) for o in every], names, "Axonometric, every building"))
        pm = next((m for m in massing.get("masses") or [] if m.get("name") == "proposed"), None) or {}
        by_key = {str(b.get("key")): b for b in pm.get("buildings") or []}
        if all(str((o.get("building") or {}).get("key")) in by_key for o in every):
            out["elevations"] = _svg_stack([svg_elevations(o, building_massing(massing, by_key[str(o["building"]["key"])])) for o in every], names, "Elevations, every building")
    return out


def _svg_stack(svgs: list[str], names: list[str], title: str) -> str:
    """Several sheets as one: each drawing whole, one under another, under its building's name. Pure."""
    import re
    sized = []
    for s in svgs:
        m = re.match(r'<svg\b[^>]*?\bwidth="([\d.]+)"[^>]*?\bheight="([\d.]+)"', s)
        sized.append((s, float(m.group(1)) if m else 640.0, float(m.group(2)) if m else 400.0))
    head, gap = 30, 18
    width = max(w for _, w, _ in sized)
    height = sum(h + head for _, _, h in sized) + gap * (len(sized) - 1)
    parts = _svg_open(width, height, title)
    y = 0.0
    for (s, w, h), name in zip(sized, names):
        parts.append(f'<text x="48" y="{y + 20:.0f}" font-size="14" font-weight="600">{_esc(name)}</text>')
        parts.append(f'<line x1="48" y1="{y + 27:.0f}" x2="{width - 48:.0f}" y2="{y + 27:.0f}" stroke="{TONES["ink"]}" stroke-width="0.6"/>')
        parts.append(re.sub(r"^<svg\b", f'<svg x="0" y="{y + head:.0f}"', s, count=1))
        y += h + head + gap
    parts.append("</svg>")
    return "\n".join(parts)


def write(L: dict, site: dict, massing: dict, ledger: dict, out_dir: Path) -> dict[str, Path]:
    out_dir.mkdir(parents=True, exist_ok=True)
    paths = {"layout.json": out_dir / "layout.json"}
    paths["layout.json"].write_text(json.dumps(L, indent=2, ensure_ascii=False), encoding="utf-8")
    if L.get("area_schedule"):
        paths["area-schedule.csv"] = out_dir / "area-schedule.csv"
        paths["area-schedule.csv"].write_text(area_schedule_csv(L["area_schedule"]), encoding="utf-8")
    for name, text in sheets(L, site, massing, ledger).items():
        p = out_dir / f"{name}.svg"
        p.write_text(text, encoding="utf-8")
        paths[p.name] = p
    return paths


def markdown(L: dict) -> list[str]:
    """The memo's layout section: the program, the stacking, the rules that held, what did not fit."""
    M: list[str] = []
    M.append("## Layouts derived from the option")
    p = L["plate"]
    wu = p.get("walkup") or {}
    go = p.get("ground_oriented") or {}
    shape = (f"ground-oriented {go.get('homes', 'homes')}, each with its own door, in {go.get('rows')} row{'s' if go.get('rows') != 1 else ''} {go.get('row_depth_m')} m deep"
             + (" back to back" if go.get("back_to_back") else f" either side of a {go.get('courtyard_m')} m courtyard" if go.get("courtyard_m") else "") + ", no corridor or lift"
             if p.get("arrangement") == "ground_oriented" else
             f"a tower: a podium, and {p['storeys'] - p['tower']['from_level']} tower floors of {p['tower']['w']:g} × {p['tower']['d']:g} m over it"
             if p.get("arrangement") == "tower" else
             f"a point tower, the homes round a corridor ringing the core, {p['unit_depth_m']} m deep in front and behind and {p.get('side_depth_m')} m beside"
             if p.get("arrangement") == "point" else
             (f"a walk-up, one stair and no elevator, every home the plate's full depth ({p['unit_depth_m']} m) with its door on the stair's landing, "
              + ("one each side of the stair" if wu.get("homes_per_floor") == 2 else "one a floor beside the stair"))
             if p.get("arrangement") == "walkup" else
             f"the homes across the plate at its street end and its lane end, {p['unit_depth_m']} m deep, each row on a corridor; between the corridors "
             + {"scissor": "a scissor stair and the elevator, a link joining the corridors", "single": "one exit stair (the single-exit allowance) and the elevator"}.get(
                 p.get("stairs"), "two exit stairs and the elevator")
             if p.get("arrangement") == "ends" else
             f"{'a double-loaded corridor' if p['double_loaded'] else 'a single-loaded plate, the depth is the limit'}, units {p['unit_depth_m']} m deep")
    xn = int(L.get("units_extra") or 0)
    M.append(f"{p['storeys']} floors of {p['width_m']} × {p['depth_m']} m ({p['width_m'] * p['depth_m']:,.0f} m² each); {shape}; {L['units_placed']} of {L['units_total']} units placed"
             + (f", and {xn} more drawn where the floor was spare (not counted until the option enters {'them' if xn != 1 else 'it'})" if xn else "") + ".")
    if p.get("grid"):
        M.append(f"Laid out on a {p['grid']['bay_m']:g} m structural bay, the blocks' walls on a {p['grid']['module_m']:g} m module (`layout.grid` on the option, the architect's choice).")
    M.append("")
    M.append("| Block | Count | Area | From |")
    M.append("|---|---|---|---|")
    for b in L["program"]:
        M.append(f"| {b['label']} | {b['count']} | {b['area_m2']:,.0f} m² | {'`' + b['source'] + '`' if b['source'] != 'placeholder' else 'placeholder'}: {b['note']} |")
    if L["parking"]["spaces"] or L["parking"].get("placed"):
        n = L["parking"]["spaces"] or L["parking"]["placed"]
        M.append(f"| Parking | {n} | {L['parking']['area_m2'] or n * LAYOUT_ASSUMPTIONS['parking_m2_per_space'][0]:,.0f} m² | placeholder: {L['parking']['where']} |")
    M.append("")
    if L.get("edited"):
        M.append("Placed by hand in the block editor and re-checked by the engine; the option file carries the placement under `layout.zones`, so this run reproduces it.")
        M.append("")
    M.append("Adjacency rules, in plain words, read back from the plates:")
    M.append("")
    for c in L["adjacencies"]:
        M.append(f"- *{c['status']}* — {c['block'].replace('_', ' ')}: {c['rule']}. {c['note'][0].upper() + c['note'][1:] if c['note'] else ''}")
    for g in L.get("geometry") or []:
        M.append(f"- *broken* — {g['note']}.")
    if L["shortfall"]:
        M.append("")
        M.append("Did not fit on the plates: " + "; ".join(f"{s['label']}{' × ' + str(s['units']) if s.get('units') else ''} ({s['area_m2']:,.0f} m²)" for s in L["shortfall"]) + ". More storeys, a larger plate or a smaller program.")
    for w in L.get("warnings") or []:
        M.append(f"- Note: {w}")
    M.append("")
    eg = L.get("egress")
    if eg:
        M.append("### Egress")
        M.append("")
        if eg.get("ground_oriented"):
            M.append(f"{eg['summary']} Part 3's exit clauses (`{eg['rule_id']}`) are not read on homes with their own doors; Part 9's (9.9.9, egress from dwelling units) are not in the rules, so the upper homes' stairs are a placeholder to confirm.")
        else:
            M.append(f"{eg['summary']} Read against `{eg['rule_id']}` (BC Building Code 2024, Div B 3.4.2.1, 3.4.2.3, 3.4.2.5, 3.3.1.9; figures entered from recollection and to be verified against the code text). "
                     + ("Sprinklered is assumed (a declared placeholder; `sprinklered: false` on the option switches the limits). " if eg["sprinklered_is_placeholder"] else ("Sprinklered, as the option states. " if eg["sprinklered"] else "Unsprinklered, as the option states. "))
                     + f"Exits are the core zones, a core {LAYOUT_ASSUMPTIONS['core_bay_m'][0]:g} m wide or wider read as two {LAYOUT_ASSUMPTIONS['stair_width_m'][0]} m stairs at its ends (a placeholder); travel runs from a unit's door along the corridor to the nearest core.")
        M.append("")
        for f in eg["floors"]:
            M.append(f"- *{f['status']}* — {f['name']}: {egress_line(f).rsplit(' · ', 1)[0]}." + (" " + "; ".join(f["notes"])[0].upper() + "; ".join(f["notes"])[1:] + "." if f["notes"] else ""))
        M.append("")
    M += area_schedule_markdown(L)
    ob = L.get("operability")
    if ob:
        M.append("### What an operator checks first")
        M.append("")
        for i in ob["items"]:
            M.append(f"- *{i['status']}* — {i['label']}: {i['note']}")
        M.append("")
    for name, cap in (("stacking", "Stacking diagram"), ("plans", "Plans by program"), ("elevations", "Preliminary elevations"), ("axon", "The floors stacked"), ("site-plan", "Code site plan")):
        M.append(f"![{cap}]({name}.svg)")
        M.append("")
    M.append("`layout.json` carries the blocks, the rules and every zone's coordinates; placeholders are listed in it under `assumptions`.")
    M.append("")
    return M


def area_schedule_markdown(L: dict) -> list[str]:
    """The memo's area schedule: a row a floor, the homes and the areas by use, the totals and the efficiency."""
    s = L.get("area_schedule")
    if not s:
        return []
    keys = [g["key"] for g in s["groups"]]
    short = {"homes": "Homes", "circulation": "Circulation", "core": "Cores", "program": "Program", "amenity": "Amenity", "services": "Services", "non_residential": "Non-res.", "spare": "Spare"}
    used = [k for k in keys if s["totals"]["m2"][k]]
    M = ["### Area schedule", "", "| Floor | Homes | " + " | ".join(short[k] + " m²" for k in used) + " | Gross m² | Efficiency |",
         "|---|---:|" + "---:|" * len(used) + "---:|---:|"]
    for r in s["floors"] + [{"name": "**Total**", "homes_total": s["totals"]["homes_total"], "m2": s["totals"]["m2"], "gross_m2": s["totals"]["gross_m2"], "efficiency": s["totals"]["efficiency"]}]:
        M.append(f"| {r['name']} | {r['homes_total']} | " + " | ".join(f"{r['m2'][k]:,.0f}" for k in used) + f" | {r['gross_m2']:,.0f} | "
                 + (f"{r['efficiency'] * 100:.0f}%" if r["efficiency"] is not None else "") + " |")
    M.append("")
    M.append(s["note"] + (" **Flagged.**" if s["flag"] else "") + " The same table is `area-schedule.csv` beside this memo.")
    M.append("")
    b = s.get("below_grade")
    if b and b.get("floors"):
        bk = [g["key"] for g in b["groups"] if b["totals"]["m2"][g["key"]]]
        M += ["Below grade:", "", "| Level | Stalls | " + " | ".join(g["label"] + " m²" for g in b["groups"] if g["key"] in bk) + " | Gross m² |",
              "|---|---:|" + "---:|" * len(bk) + "---:|"]
        for r in b["floors"] + [{"name": "**Below grade**", "stalls": b["totals"]["stalls"], "m2": b["totals"]["m2"], "gross_m2": b["totals"]["gross_m2"]}]:
            M.append(f"| {r['name']} | {r['stalls']} | " + " | ".join(f"{r['m2'][k]:,.0f}" for k in bk) + f" | {r['gross_m2']:,.0f} |")
        M += ["", b["note"], ""]
    return M
