"""One exit stair outside, between two buildings (8 Dec 2026).

Kai: "for cohousing, look at the precedent floorplan i put in allow the single exit stair be placed in between the
buildings." The precedent (02 A2/00 Research, Kai's copy): Capitol Hill Urban Cohousing, Seattle (Schemata Workshop,
floor 3 marketing plan, 26 Aug 2014). Two wings stand either side of an open courtyard ("patio below"), one stair and
the elevator stand in the courtyard at its back, and an open walkway runs from them to the homes of both wings, three
homes a floor.

On a plan it is a strip `GAP_M` wide that runs across the plate from the street to the back, so that every floor is
two buildings: the stair (a `core` zone marked `stairs: "exterior"`, with the lift beside it where `lift` is true)
across the strip at one end, an open walkway along each building's face (`corridor` zones marked `open: true`), and the
open courtyard between the walkways (`void` zones named "Courtyard", not floor area). `arrange(L)` lays that strip on a
layout's floors and sets aside what stood in it; the homes board's twin is ffm/ui/homes-board.js `toBetween`, which
uses the same figures (tests/test_stair_between.py keeps them equal). `read(eg, floors, plate)` reads the exits of a
floor that the stair outside serves; layout.egress passes every reading through it. The R1-1 courtyard form, whose two
buildings already stand apart, takes the same stair in its courtyard: `courtyard` (the last section).

The exits. BCBC 2024 3.4.2.1 asks for two exits from a floor over 150 m² or 60 people (rule `bcbc.exits`). In
Vancouver the Building By-law governs, and on 10 Dec 2025 Council approved additions to it for buildings up to six
storeys, among them external single egress stairs, a single exterior stair and corridor (`SOURCE`). That is what lets
one stair serve here. The by-law's own conditions (how far along the walkway, how open it must be, how the stair is
separated from the homes, sprinklers) were not read: the City's report is a PDF on its site, which refuses a program,
and no copy was saved. So a floor the stair serves reads conditional, never pass, and says why. The travel distance is
still measured along the walkway against Part 3's limit. The 6 m dead end of 3.3.1.9, written for a corridor between
two exits, is not applied to a walkway that leads to the one stair. Over six storeys nothing changes but a note: the
floor still needs its two exits.
"""

from __future__ import annotations

from typing import Any

from .layout import LAYOUT_ASSUMPTIONS, _egress_summary, _touches, lifts_needed, zones_of

GAP_M = 5.0          # the strip: a walkway along each building's face and the courtyard between them; the stair across it
WALKWAY_M = 1.5      # an open walkway's width
STAIR_D_M = 5.5      # the stair along the strip, with its landings (a walk-up stair's length, layout.WALKUP_ASSUMPTIONS)
BAY_M = LAYOUT_ASSUMPTIONS["core_bay_m"][0]       # 7.0: a core this long holds its stair and one lift (layout.lift_room)
SHAFT_M = LAYOUT_ASSUMPTIONS["lift_shaft_m"][0]   # 2.6: each lift past the first takes this much more
END_SNAP_M = 2.0     # a stair this close to an end of the strip goes to that end: no walkway shorter than this
MAX_STOREYS = 6      # the VBBL's new stairs serve buildings up to six storeys
HOME_MIN_M = 4.0     # each building at least a studio wide (layout.UNIT_MIN_WIDTH_M["studio"])
COURTYARD = "Courtyard"

SOURCE = {
    "title": "City of Vancouver, \"New Vancouver building rules aim to improve safety and housing supply\", news release, 10 Dec 2025",
    "url": "https://vancouver.ca/news-calendar/new-vancouver-building-rules-dec-2025.aspx",
    "read_on": "2026-12-08",
    "says": "Council approved new space-saving stair designs as additions to the Vancouver Building By-law, for buildings up to six storeys: "
            "external single egress stairs (one exterior stair and corridor) and scissor stairs; the amendments were expected to be enacted on 20 Jan 2026",
    "verified": False,
    "verify": "the by-law amendment itself was not read: whether it was enacted and from when, and its conditions for an exterior stair "
              "(travel along the corridor, how open the corridor and the stair must be, their separation from the homes, sprinklers, "
              "how many homes a floor). Outside Vancouver the Province's own single exit stair provisions for the BC Building Code apply where a "
              "local government has taken them up; they are not read here either.",
}

ASSUMPTIONS = {
    "exterior_stair_gap_m": (GAP_M, "the strip between the two buildings: an open walkway along each building's face and an open courtyard between "
                                    "them, with the stair across its width at one end; a placeholder for the architect's own"),
    "exterior_stair_walkway_m": (WALKWAY_M, "an open walkway's width, a placeholder"),
    "exterior_stair_m": ([GAP_M, STAIR_D_M], "the stair outside with its landings, and the lift beside it where the building needs one: the strip's "
                                             "width and 5.5 m along it (a walk-up stair's length); with more lifts, a core bay (7 m) and 2.6 m a lift "
                                             "past the first, as the layout's own cores hold them (layout.lift_room); a placeholder"),
    "exterior_single_stair": (MAX_STOREYS, "one stair outside, reached by an open walkway, is taken to serve a residential building of at most six "
                                           "storeys: the Vancouver Building By-law's external single egress stair, approved by Council on 10 Dec 2025 ("
                                           + SOURCE["url"] + "); its conditions were not read, so a floor it serves reads conditional: confirm with "
                                           "the code consultant"),
}

NOTE = ("one exit stair, outside between the two buildings, reached by an open walkway: one stair is taken to serve this floor under the "
        "Vancouver Building By-law's external single egress stair (approved 10 Dec 2025, up to six storeys), whose conditions are not in the "
        "rules: confirm with the code consultant")


def _r2(v: float) -> float:
    return round(float(v) + 0.0, 2)


def is_outside(z: dict) -> bool:
    return z.get("block") == "core" and z.get("stairs") == "exterior"


def in_strip(z: dict, gx: float, gw: float, tol: float = 0.025) -> bool:
    """Whether a zone stands in the strip (its x-span inside it)."""
    return float(z["x"]) >= gx - tol and float(z["x"]) + float(z["w"]) <= gx + gw + tol


def strip_of(floors: list[dict]) -> dict | None:
    """The strip a plan's stair outside stands in: {x, w, y and d (the stair's), lifts}, or None."""
    for fl in floors:
        for z in fl.get("zones") or []:
            if is_outside(z):
                return {"x": float(z["x"]), "w": float(z["w"]), "y": float(z["y"]), "d": float(z["d"]), "lifts": lifts_of(z)}
    return None


def lifts_of(z: dict) -> int:
    """The lifts a stair outside has beside it: `lift` true is one, a number is that many."""
    v = z.get("lift")
    return 0 if not v else 1 if v is True else max(0, int(v))


def stair_d(lifts: int) -> float:
    """The stair's length along the strip: a walk-up stair's, or with two lifts or more a core bay and a shaft a lift
    past the first, so layout.lift_room reads the lifts it holds."""
    return STAIR_D_M if lifts <= 1 else round(BAY_M + SHAFT_M * (lifts - 1), 2)


def lifts_for(L: dict) -> int:
    """The lifts the building needs (layout.lifts_needed: none up to three storeys)."""
    return int(lifts_needed(int(L.get("units_total") or 0), int(L["plate"].get("storeys") or len(L["floors"])))["lifts"] or 0)


def stair_y(plate: dict, at: Any = "lane", d: float = STAIR_D_M) -> float:
    """Where the stair stands along the strip: "lane" (the back, as in the precedent), "street", or a y in the lot frame,
    kept on the plate and taken to an end when it comes within END_SNAP_M of one."""
    y0, D = float(plate["y"]), float(plate["depth_m"])
    hi = y0 + D - d
    if at == "street":
        y = y0
    elif isinstance(at, (int, float)):
        y = min(max(float(at), y0), hi)
        y = round(y * 2) / 2
        if y - y0 < END_SNAP_M:
            y = y0
        elif hi - y < END_SNAP_M:
            y = hi
    else:
        y = hi
    return _r2(y)


def strip_zones(plate: dict, gx: float, sy: float, lifts: int) -> list[dict]:
    """One floor's strip: the stair at `sy`, and a walkway along each face and the courtyard between them on either
    side of it, in the zone form the option keeps (layout.zones_of)."""
    y0, D = float(plate["y"]), float(plate["depth_m"])
    sd = stair_d(lifts)
    out: list[dict] = [{"block": "core", "x": _r2(gx), "y": _r2(sy), "w": GAP_M, "d": sd, "stairs": "exterior",
                        **({"lift": True if lifts == 1 else lifts} if lifts else {})}]
    for a, b in ((y0, sy), (sy + sd, y0 + D)):
        if b - a <= 0.05:
            continue
        d = _r2(b - a)
        out.append({"block": "corridor", "x": _r2(gx), "y": _r2(a), "w": WALKWAY_M, "d": d, "open": True})
        out.append({"block": "void", "x": _r2(gx + WALKWAY_M), "y": _r2(a), "w": _r2(GAP_M - 2 * WALKWAY_M), "d": d, "name": COURTYARD})
        out.append({"block": "corridor", "x": _r2(gx + GAP_M - WALKWAY_M), "y": _r2(a), "w": WALKWAY_M, "d": d, "open": True})
    return out


def fits(plate: dict, lifts: int = 0) -> str | None:
    """Why the strip cannot go on this plate, or None. Pure."""
    W, storeys = float(plate["width_m"]), int(plate.get("storeys") or 0)
    if storeys > MAX_STOREYS:
        return f"one stair outside serves a building of at most {MAX_STOREYS} storeys; this one has {storeys}"
    if W < GAP_M + 2 * HOME_MIN_M:
        return f"the building is {W:g} m wide: the {GAP_M:g} m courtyard leaves no room for a home either side"
    if float(plate["depth_m"]) < stair_d(lifts) + END_SNAP_M:
        return f"the building is {float(plate['depth_m']):g} m deep: too shallow for the stair{' and its lifts' if lifts else ''} and a walkway beside it"
    return None


def cut_hall(z: dict, gx: float) -> list[dict]:
    """A hall inside, cut where the strip crosses it: the part in each building, each leading to the walkway on that
    building's face. A hall wholly in the strip goes. Pure."""
    out = []
    for a, b in ((float(z["x"]), gx), (gx + GAP_M, float(z["x"]) + float(z["w"]))):
        a, b = max(a, float(z["x"])), min(b, float(z["x"]) + float(z["w"]))
        if b - a > 0.05:
            out.append({**z, "x": _r2(a), "w": _r2(b - a)})
    return out


def arrange(L: dict, at: Any = "lane", gx: float | None = None) -> dict:
    """A layout's floors with the strip laid across the middle of the plate (or at `gx`): the stairs and lifts inside go,
    the halls are cut where the strip crosses them (each building's part leads to its walkway), the stair outside, the
    walkways and the courtyard come in, and whatever stood in the strip is set aside (a home over several floors from all
    of them). {zones (layout.zones_of's form), aside [labels], why (None where it fits)}. Pure."""
    plate = L["plate"]
    lifts = lifts_for(L)
    why = fits(plate, lifts)
    if why:
        return {"zones": None, "aside": [], "why": why}
    x0, W = float(plate["x"]), float(plate["width_m"])
    if gx is None:
        gx = round((x0 + (W - GAP_M) / 2) * 2) / 2
    gx = min(max(float(gx), x0), x0 + W - GAP_M)
    sy = stair_y(plate, at, stair_d(lifts))
    strip = {"x": gx, "y": float(plate["y"]), "w": GAP_M, "d": float(plate["depth_m"])}
    zs = zones_of(L)
    over = lambda z: not (z["x"] + z["w"] <= strip["x"] + 0.025 or strip["x"] + strip["w"] <= z["x"] + 0.025)
    gone_homes = {z["home"] for lv in zs.values() for z in lv if z.get("home") is not None and z["block"] not in ("core", "corridor", "void") and over(z)}
    aside: list[str] = []
    out: dict[str, list[dict]] = {}
    for lv, row in zs.items():
        keep = []
        for z in row:
            if z["block"] == "core":
                continue                                   # the stairs and lifts inside give way to the stair outside
            if z["block"] == "corridor":
                keep += cut_hall(z, gx) if over(z) else [z]
                continue
            if z["block"] == "void" and not z.get("step"):
                if over(z):
                    continue                               # a cut-out in the strip is the courtyard now
                keep.append(z)
                continue
            if z.get("step"):
                keep.append(z)
                continue
            if over(z) or (z.get("home") is not None and z["home"] in gone_homes):
                if z.get("home") is None or z.get("levels", [None])[0] == int(lv):
                    aside.append(z.get("name") or z.get("label") or z["block"])
                continue
            keep.append(z)
        out[lv] = keep + strip_zones(plate, gx, sy, lifts)
    return {"zones": out, "aside": aside, "why": None}


def reached(zones: list[dict]) -> list[dict]:
    """What leads to the stair outside on a floor: the stair, the open walkways, and the halls that meet them (or meet a
    hall that does). Pure."""
    route = [z for z in zones if is_outside(z) or (z.get("block") == "corridor" and z.get("open"))]
    halls = [z for z in zones if z.get("block") == "corridor" and not z.get("open")]
    grew = True
    while grew:
        grew = False
        for c in list(halls):
            if any(_touches(c, r) for r in route):
                route.append(c)
                halls.remove(c)
                grew = True
    return route


def _rank(statuses: list[str]) -> str:
    for s in ("fail", "uncertain", "conditional"):
        if s in statuses:
            return s
    return "pass"


def read(eg: dict | None, floors: list[dict], plate: dict) -> dict | None:
    """The exits of the floors a stair outside serves, read again (see the module's note). A floor with any stair inside
    is left as egress() read it. In place; returns `eg`."""
    if not eg:
        return eg
    storeys = int(plate.get("storeys") or len(floors))
    by_level = {fl["level"]: fl for fl in floors}
    served = False
    for rec in eg.get("floors") or []:
        zones = (by_level.get(rec["level"]) or {}).get("zones") or []
        stairs = [z for z in zones if z.get("block") == "core" and z.get("stairs") != "none"]
        outside = [z for z in stairs if is_outside(z)]
        if not outside or len(outside) != len(stairs):
            continue
        served = True
        if storeys > MAX_STOREYS:
            rec["notes"].append(f"the stair outside serves a building of at most {MAX_STOREYS} storeys under the Vancouver Building By-law's external "
                                f"single egress stair; at {storeys} storeys this floor still needs its two exits")
            continue
        notes = [n for n in rec["notes"] if "(3.4.2.1)" not in n and "(3.3.1.9)" not in n]
        route = reached(zones)
        homes = [z for z in zones if z.get("unit")]
        off = [u for u in homes if not any(_touches(u, r) for r in route)]
        outer = [z for z in route if is_outside(z) or z.get("open")]
        by_hall = [u for u in homes if u not in off and not any(_touches(u, r) for r in outer)]
        rec.update(exits_required=1, separation_min_m=None, dead_end_m=None)
        notes.append(NOTE)
        if by_hall:
            notes.append("some homes reach the walkway along a hall inside: whether the by-law's exterior stair takes a hall inside on its way "
                         "is among its conditions to confirm")
        if off:
            notes.append(f"{len(off)} home{'s' if len(off) != 1 else ''} on this floor do{'es' if len(off) == 1 else ''} not open onto a walkway, a hall "
                         f"or the stair: {'its' if len(off) == 1 else 'their'} door would be reached through another room")
        rec["notes"] = notes
        if rec.get("status") != "uncertain":
            rec["status"] = "fail" if any("(3.4.2.5)" in n for n in notes) else "conditional"
    if not served:
        return eg
    overall = _rank([f["status"] for f in eg["floors"]])
    eg["status"] = overall
    lim = eg.get("limits") or {}
    eg["exterior_stair"] = {"served": storeys <= MAX_STOREYS, "storeys": storeys, "storeys_max": MAX_STOREYS, "source": dict(SOURCE)}
    s = _egress_summary(eg["floors"], overall, bool(eg.get("sprinklered")), float(lim.get("travel_limit_m") or 45), float(lim.get("dead_end_max_m") or 6))
    eg["summary"] = s[:-1] + ("; one exit stair outside, between the two buildings, read under the Vancouver Building By-law's external single egress "
                              "stair (approved 10 Dec 2025, up to six storeys), its conditions to confirm with the code consultant."
                              if storeys <= MAX_STOREYS else
                              f"; one exit stair outside, between the two buildings, but the by-law's external single egress stair serves at most {MAX_STOREYS} storeys.")
    return eg


# ------------------------------------------------------------------ the R1-1 courtyard form's own two buildings

# Kai, 8 Dec 2026: "add the stair between buildings to the R1-1 courtyard form as an option as well". There the two
# buildings are already apart, a front building and a rear one with the courtyard between them (R1-1 3.1.2.11(c): at
# least 6.1 m), each laid out on its own plate (layout._solve_buildings). The stair is not a zone on either plate: it
# stands in the courtyard, in the exterior stair's own figures (r11.between_stair: two 1.2 m flights side by side, its
# length along the faces for the taller floor-to-floor), against the walkway of the building with the higher upper
# entries, centred on the width the two buildings face each other across. A 1.2 m open walkway runs along each
# building's courtyard face on every floor where a home is entered above grade, and where the stair stands back from
# the other building's walkway (the FSR trim shortens the front building, so the courtyard drawn is often wider than
# 6.1 m) a bridge as wide as the floor landing crosses to it from the stair's landing end.

COURT_NOTE = ("one exit stair outside, in the courtyard between the two buildings, serves the upper homes of both: one stair is taken to serve "
              "them under the Vancouver Building By-law's external single egress stair (approved 10 Dec 2025, up to six storeys), whose "
              "conditions are not in the rules: confirm with the code consultant")
SEPARATION_NOTE = ("whether the walkways, the stair and a bridge in the courtyard keep the two buildings two principal buildings at least "
                   "6.1 m apart (R1-1 3.1.2.11(c)) is the City's to confirm")


def entry_levels(L: dict) -> list[int]:
    """The floors above grade on which a building's homes are entered (a home's zone carries `unit` on its entry floor
    only, layout.place_zones). Pure."""
    return sorted({int(fl["level"]) for fl in L.get("floors") or [] if int(fl["level"]) > 0 and any(z.get("unit") for z in fl.get("zones") or [])})


def courtyard_plan(front: dict, rear: dict, spec: dict, at_front: list[int], at_rear: list[int]) -> dict:
    """Where the stair, the walkways and any bridge stand, in the lot's metres, between a front plate and a rear plate
    (layout plates {x, y, width_m, depth_m}) for the floors each building is entered on above grade. {drawn, why,
    against ("front" | "rear"), courtyard_m, stair {x, y, w, d, levels [first, last]}, walks [{building, x, y, w, d,
    levels}], bridges [{x, y, w, d, levels}]}. Pure."""
    walk, land = float(spec.get("walk_m") or 1.2), float(spec.get("landing_m") or 1.2)
    sl, sd = float(spec.get("stair_l_m") or STAIR_D_M), float(spec.get("stair_d_m") or 2.4)
    # where the group put it on the homes board (9 Dec 2026, Kai: "allow users to change and rotate location of exit
    # stair"; ffm/ui/homes-board.js placeStair is the twin): `turned` runs its flights across the courtyard, `x_m` is its
    # left edge along the faces, `against` the building whose walkway it stands on
    turned = bool(spec.get("turned"))
    w, d = (sd, sl) if turned else (sl, sd)
    face_f, face_r = float(front["y"]) + float(front["depth_m"]), float(rear["y"])
    gap = face_r - face_f
    x0 = max(float(front["x"]), float(rear["x"]))
    x1 = min(float(front["x"]) + float(front["width_m"]), float(rear["x"]) + float(rear["width_m"]))
    rec: dict = {"drawn": False, "why": None, "against": None, "courtyard_m": _r2(gap), "stair": None, "walks": [], "bridges": [], "spec": dict(spec)}
    if not at_front and not at_rear:
        rec["why"] = "every home is entered at grade: the stair serves none"
        return rec
    need = d + (walk if at_front else 0) + (walk if at_rear else 0)
    if x1 - x0 < w - 1e-6:
        rec["why"] = f"the two buildings face each other across {x1 - x0:.2f} m, under the {w:g} m the stair runs along them"
        return rec
    if gap < need - 1e-6:
        rec["why"] = (f"the courtyard is {gap:.2f} m deep, under the {need:g} m the walkways and the stair take"
                      + (" with its flights across the courtyard" if turned else ""))
        return rec
    # the stair against the walkway of the building entered higher up (the front building, three storeys, as a rule),
    # unless the group put it against the other
    near = "front" if (max(at_front, default=0), len(at_front)) >= (max(at_rear, default=0), len(at_rear)) else "rear"
    if spec.get("against") in ("front", "rear"):
        near = spec["against"]
    sx = _r2(x0 + (x1 - x0 - w) / 2)
    if isinstance(spec.get("x_m"), (int, float)):
        sx = _r2(min(max(float(spec["x_m"]), x0), x1 - w))
    sy = _r2(face_f + (walk if at_front else 0)) if near == "front" else _r2(face_r - (walk if at_rear else 0) - d)
    top = max(at_front + at_rear)
    rec.update(drawn=True, against=near, stair={"x": sx, "y": sy, "w": _r2(w), "d": _r2(d), "levels": [0, top], "landing_m": _r2(land),
                                                **({"turned": True} if turned else {})})
    if at_front:
        rec["walks"].append({"building": "front", "x": _r2(front["x"]), "y": _r2(face_f), "w": _r2(front["width_m"]), "d": _r2(walk), "levels": list(at_front)})
    if at_rear:
        rec["walks"].append({"building": "rear", "x": _r2(rear["x"]), "y": _r2(face_r - walk), "w": _r2(rear["width_m"]), "d": _r2(walk), "levels": list(at_rear)})
    # the bridge from the stair's landing end to the far building's walkway, where the stair stands back from it
    far = at_rear if near == "front" else at_front
    a, b = ((sy + d, face_r - walk) if near == "front" else (face_f + walk, sy))
    if far and b - a > 0.05:
        rec["bridges"].append({"x": sx, "y": _r2(a), "w": _r2(land), "d": _r2(b - a), "levels": list(far)})
    return rec


def courtyard(each: list[dict], spec: dict) -> dict | None:
    """An R1-1 courtyard form's two layouts (layout._solve_buildings, the front building and the rear one) with the one
    exit stair between them (r11 access "between"; `spec` its figures, option.massing.between from limits.r11_design):
    the stair, the walkways and any bridge go on both layouts as `between` (courtyard_plan), and each floor on which a
    home is entered above grade, or that holds the upper floor of such a home, reads conditional (COURT_NOTE), the
    farthest door's walk to the stair's landing said. In place; returns the record."""
    if len(each) != 2 or not all(isinstance(L.get("plate"), dict) for L in each):
        return None
    F, R = sorted(each, key=lambda L: float(L["plate"]["y"]))
    at = {"front": entry_levels(F), "rear": entry_levels(R)}
    rec = courtyard_plan(F["plate"], R["plate"], spec, at["front"], at["rear"])
    for L in each:
        L["between"] = rec
        L.setdefault("assumptions", [])
        L["assumptions"] = list(L["assumptions"]) + [
            {"key": "courtyard_stair_m", "value": [rec["spec"].get("stair_d_m"), rec["spec"].get("stair_l_m")],
             "note": "the stair between the buildings with its landings: two flights side by side across the courtyard's depth, its length along the "
                     f"faces for a {rec['spec'].get('floor_to_floor_m')} m floor-to-floor (the R1-1 exterior stair's own figures, r11.EXTERIOR_STAIR)"},
            {"key": "courtyard_walkway_m", "value": rec["spec"].get("walk_m"), "note": "an open walkway's width along each building's courtyard face (r11.EXTERIOR_STAIR)"},
            {"key": "exterior_single_stair", "value": MAX_STOREYS, "note": ASSUMPTIONS["exterior_single_stair"][1]}]
        if not rec["drawn"]:
            L.setdefault("warnings", []).append(f"One exit stair between the buildings is not drawn: {rec['why']}.")
    if not rec["drawn"]:
        return rec
    stair = rec["stair"]
    # the landing a walk reaches: at the stair's end along the faces, or its middle where its flights cross the courtyard
    land_x = stair["x"] + (stair["w"] / 2 if stair.get("turned") else stair["landing_m"] / 2)
    bridge = rec["bridges"][0]["d"] if rec["bridges"] else 0.0
    for key, L in (("front", F), ("rear", R)):
        eg = L.get("egress")
        if not eg:
            continue
        by_level = {int(fl["level"]): fl for fl in L["floors"]}
        across = bridge if key != rec["against"] else 0.0
        for f in eg.get("floors") or []:
            lv = int(f["level"])
            if lv in at[key]:
                doors = [z["x"] + z["w"] / 2 for z in by_level[lv]["zones"] if z.get("unit")]
                far = max((abs(x - land_x) for x in doors), default=0.0) + across
                f.update(exits=1, exits_required=1, status="conditional",
                         notes=[f"each upper home on this floor opens onto the open walkway along the building's courtyard face, which leads "
                                f"{'across a bridge ' if across else ''}to the stair: the farthest door is {far:.1f} m from the stair's landing", COURT_NOTE])
            elif lv > 0 and f.get("status") == "uncertain":
                f.update(status="conditional", notes=["the upper floor of homes entered from the walkway below, whose exit is the stair between the two buildings", COURT_NOTE])
        eg["status"] = _rank([f["status"] for f in eg["floors"]])
        eg["summary"] = ("Egress (ground-oriented homes): every home at grade has its own door; the upper homes open onto an open walkway along the courtyard "
                         "face that leads to one exit stair between the two buildings, read under the Vancouver Building By-law's external single egress "
                         f"stair (approved 10 Dec 2025, up to six storeys), its conditions to confirm with the code consultant; {SEPARATION_NOTE}.")
        eg["exterior_stair"] = {"served": True, "storeys": max(len(F["floors"]), len(R["floors"])), "storeys_max": MAX_STOREYS, "source": dict(SOURCE), "courtyard": True}
    return rec
