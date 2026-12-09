"""Basement levels below grade (9 Dec 2026, Kai: "allow creation of basement levels for storage etc or for parking in
the case of mid and high rises for some sites that may want or need").

`option.basement` {levels, parking, storage}: levels under the building's own plate, the ground floor's cores (their
stairs and elevators) running down through them, and on each level, where the plate is deep enough, a ramp, a drive
aisle and parking stalls at right angles to it; storage lockers for the homes; the services and bicycle storage the
ground floor could not hold. What is left is said, as floor below grade given no use yet.

Every size here is a declared placeholder (`BASEMENT_ASSUMPTIONS`), not a rule: the Parking By-law's stall and aisle
sizes, the Building Code's reading of a storage garage's exits, and a district schedule's exclusion of floors below grade
from the floor area are not in the rules, and the records say so. Below grade is not counted in the floor area the FSR
reads, and the money does not count it. Pure, standard library."""

from __future__ import annotations

from typing import Any

MAX_LEVELS = 4
BASEMENT_ASSUMPTIONS = {
    "floor_to_floor_m": (3.0, "a basement level's floor to floor: a parking level's clear height with the slab and services over it"),
    "stall_m": ([2.6, 5.5], "a parking stall at right angles to its aisle, 2.6 m wide and 5.5 m deep; the Parking By-law's own sizes are not in the rules"),
    "aisle_m": (6.7, "a two-way drive aisle between stalls at right angles"),
    "aisle_clear_m": (3.0, "the least width of aisle a car passes a core standing in it by; less, and the aisle stops there"),
    "ramp_slope": (0.125, "a ramp's slope, 12.5%, its transitions left out"),
    "ramp_width_m": (3.7, "a ramp of one lane with a signal at its ends, enough for a small parkade; drawn in the outer row at one end of "
                          "each level, under the one above, where a parkade of more levels turns its ramps; its opening at grade is "
                          "not yet taken off the ground floor's plan"),
    "locker_m2_per_home": (2.0, "a storage locker for each home, with its share of the aisle between lockers"),
    "least_room_m": (1.5, "a strip narrower than this is not drawn as a room below grade"),
}
USE_LABEL = {"stall": "Parking stall", "aisle": "Drive aisle", "ramp": "Ramp", "storage": "Storage lockers", "services": "Services, bicycles",
             "spare": "Below grade, no use yet"}


def spec(option: dict) -> dict | None:
    """The basement the option asks for, or None: {levels, floor_to_floor_m, depth_m, parking, storage, capped}. A bare
    number is a count of levels; parking and storage are on unless set false; at most MAX_LEVELS levels. Pure."""
    b = option.get("basement") if isinstance(option, dict) else None
    if isinstance(b, (int, float)) and not isinstance(b, bool):
        b = {"levels": b}
    if not isinstance(b, dict):
        return None
    try:
        asked = int(round(float(b.get("levels") or 0)))
    except (TypeError, ValueError):
        return None
    if asked <= 0:
        return None
    f, _ = BASEMENT_ASSUMPTIONS["floor_to_floor_m"]
    try:
        own = float(b.get("floor_to_floor_m"))
        if 2.6 <= own <= 6.0:
            f = own
    except (TypeError, ValueError):
        pass
    n = min(asked, MAX_LEVELS)
    return {"levels": n, "floor_to_floor_m": round(f, 2), "depth_m": round(n * f, 2), "parking": b.get("parking") is not False,
            "storage": b.get("storage") is not False, "capped": asked > MAX_LEVELS}


# ---------------------------------------------------------------- rectangles, as (x0, y0, x1, y1)

def _meets(a: tuple, b: tuple, tol: float = 1e-6) -> bool:
    return a[0] < b[2] - tol and b[0] < a[2] - tol and a[1] < b[3] - tol and b[1] < a[3] - tol


def _less(r: tuple, c: tuple) -> list[tuple]:
    """r less c: the parts of r left and right of c at r's full height, then above and below c within its width."""
    if not _meets(r, c):
        return [r]
    out = []
    if c[0] > r[0]:
        out.append((r[0], r[1], c[0], r[3]))
    if c[2] < r[2]:
        out.append((c[2], r[1], r[2], r[3]))
    x0, x1 = max(r[0], c[0]), min(r[2], c[2])
    if c[1] > r[1]:
        out.append((x0, r[1], x1, c[1]))
    if c[3] < r[3]:
        out.append((x0, c[3], x1, r[3]))
    return out


def _free(rects: list[tuple], cuts: list[tuple], least: float) -> list[tuple]:
    for c in cuts:
        rects = [p for r in rects for p in _less(r, c)]
    return [r for r in rects if r[2] - r[0] >= least - 1e-6 and r[3] - r[1] >= least - 1e-6]


def _zone(block: str, r: tuple, **extra: Any) -> dict:
    w, d = r[2] - r[0], r[3] - r[1]
    return {"block": block, "label": USE_LABEL.get(block, block), "x": round(r[0], 2), "y": round(r[1], 2), "w": round(w, 2), "d": round(d, 2),
            "area_m2": round(w * d, 1), **extra}


def _fill(r: tuple, wants: list[list], least: float) -> list[dict]:
    """A free rectangle taken along its longer side by the uses still wanted ([block, m² left], in order), each as one
    room the rectangle's depth; what is left over is spare."""
    along_x = r[2] - r[0] >= r[3] - r[1]
    pos, end = (r[0], r[2]) if along_x else (r[1], r[3])
    across = (r[3] - r[1]) if along_x else (r[2] - r[0])
    out = []
    for want in wants:
        if want[1] <= 0.05 or end - pos < 0.05:
            continue
        length = min(end - pos, max(want[1] / across, least))
        if end - pos - length < least:
            length = end - pos if want[1] >= (end - pos) * across * 0.5 else length
        part = (pos, r[1], pos + length, r[3]) if along_x else (r[0], pos, r[2], pos + length)
        out.append(_zone(want[0], part))
        want[1] -= length * across
        pos += length
    if end - pos >= 0.05:
        out.append(_zone("spare", (pos, r[1], end, r[3]) if along_x else (r[0], pos, r[2], end)))
    return out


# ---------------------------------------------------------------- one level

def _parking(x0: float, y0: float, W: float, D: float, cores: list[tuple], ramp_at: str, wanted: int | None,
             f2f: float) -> dict[str, Any]:
    """The stalls one level holds: rows at right angles to a drive aisle along the plate's length (two rows where the
    plate is deep enough, else one, else none), a ramp at one end coming down from the level above, the aisle stopping
    where a core leaves less than a lane of it, the stalls from the ramp inward. `wanted`: stalls still to place, None
    for as many as fit. Returns the zones, the stalls, the parts of the level the parking uses, and why none fit."""
    (sw, sd), ai = BASEMENT_ASSUMPTIONS["stall_m"][0], BASEMENT_ASSUMPTIONS["aisle_m"][0]
    clear, slope, rw = BASEMENT_ASSUMPTIONS["aisle_clear_m"][0], BASEMENT_ASSUMPTIONS["ramp_slope"][0], BASEMENT_ASSUMPTIONS["ramp_width_m"][0]
    rl = round(f2f / slope, 1)
    x1, y1 = x0 + W, y0 + D
    none = {"zones": [], "stalls": 0, "used": [], "rows": 0, "ramp_m": rl}
    if D < sd + ai - 1e-6:
        return {**none, "why": f"a plate {D:.1f} m deep holds no row of stalls: one row and its aisle want {sd + ai:g} m"}
    two = D >= 2 * sd + ai - 1e-6
    row_b = (y1 - sd, y1)
    aisle = (y1 - sd - ai, y1 - sd)
    rows = [row_b] + ([(y1 - 2 * sd - ai, y1 - sd - ai)] if two else [])
    band0 = rows[-1][0] if two else aisle[0]
    if W < rl + sw:
        return {**none, "why": f"a ramp {rl:g} m long (a {f2f:g} m level at {slope * 100:g}%) does not fit a plate {W:.1f} m long: a car lift, or a ramp outside the building"}
    # the ramp beside the aisle at one end, in the far row's place; the other end where a core stands at this one
    ramp = None
    for end in ([ramp_at, "x0" if ramp_at == "x1" else "x1"]):
        r = (x1 - rl, row_b[0], x1, row_b[0] + max(rw, sd)) if end == "x1" else (x0, row_b[0], x0 + rl, row_b[0] + max(rw, sd))
        if not any(_meets(r, c) for c in cores):
            ramp, ramp_at = r, end
            break
    if ramp is None:
        return {**none, "why": "the cores stand where a ramp would come down at either end of the plate"}
    # the aisle both ways from the ramp's foot, as far as no core leaves less than a lane of it
    blocks = [(c[0], c[2]) for c in cores if min(c[3], aisle[1]) - max(c[1], aisle[0]) > ai - clear]
    foot = x1 - rl if ramp_at == "x1" else x0 + rl
    if any(b0 < foot - 1e-6 and b1 > foot + 1e-6 for b0, b1 in blocks):
        return {**none, "why": "a core stands in the aisle at the ramp's foot"}
    reach = (max([b1 for b0, b1 in blocks if b1 <= foot + 1e-6] or [x0]), min([b0 for b0, b1 in blocks if b0 >= foot - 1e-6] or [x1]))
    # the stalls from the ramp's end inward, both rows at once, so a count asked keeps the parking near the ramp
    placed: list[tuple] = []
    for k in range(int((reach[1] - reach[0]) // sw)):
        a = reach[1] - (k + 1) * sw if ramp_at == "x1" else reach[0] + k * sw
        for r0, r1 in rows:
            st = (a, r0, a + sw, r1)
            if wanted is not None and len(placed) >= wanted:
                break
            if not _meets(st, ramp) and not any(_meets(st, c) for c in cores):
                placed.append(st)
    if not placed:
        return {**none, "why": "the cores leave no stall beside the aisle"}
    # the aisle and the parking's band run from the ramp's end to the farthest stall or the ramp's foot; past that the
    # level is free for the rest, as is each row past its own last stall
    span = (min(foot, min(s[0] for s in placed)), reach[1]) if ramp_at == "x1" else (reach[0], max(foot, max(s[2] for s in placed)))
    zones = [_zone("ramp", ramp, slope_pct=round(slope * 100, 1), length_m=rl)]
    zones += [_zone("aisle", r) for r in _free([(span[0], aisle[0], span[1], aisle[1])], cores, 0.5)]
    zones += [_zone("stall", s) for s in placed]
    tails = []
    for r0, r1 in rows:
        mine = [s for s in placed if abs(s[1] - r0) < 1e-6]
        if ramp_at == "x1":
            edge = min([s[0] for s in mine] or [span[1]])
            if edge - span[0] > 0.05:
                tails.append((span[0], r0, edge, r1))
        else:
            edge = max([s[2] for s in mine] or [span[0]])
            if span[1] - edge > 0.05:
                tails.append((edge, r0, span[1], r1))
    used = [(span[0], band0, span[1], y1)]
    return {"zones": zones, "stalls": len(placed), "used": used, "tails": tails, "cuts": [ramp], "rows": len(rows), "ramp_m": rl, "ramp_at": ramp_at, "why": None}


def _flip(r: tuple, Y: float) -> tuple:
    return (r[0], Y - r[3], r[2], Y - r[1])


def _best_parking(x0: float, y0: float, W: float, D: float, cores: list[tuple], ramp_at: str, wanted: int | None, f2f: float) -> dict[str, Any]:
    """The parking laid out with its rows against the plate's rear and, mirrored, against its front, whichever places
    more stalls (the rear on a tie): a slab's cores stand on the lane side, and the rows then go to the street side."""
    Y = 2 * y0 + D
    rear = _parking(x0, y0, W, D, cores, ramp_at, wanted, f2f)
    m = _parking(x0, y0, W, D, [_flip(c, Y) for c in cores], ramp_at, wanted, f2f)
    if m["stalls"] <= rear["stalls"]:
        return rear
    for z in m["zones"]:
        z["y"] = round(Y - z["y"] - z["d"], 2)
    return {**m, "used": [_flip(r, Y) for r in m["used"]], "tails": [_flip(r, Y) for r in m["tails"]], "cuts": [_flip(r, Y) for r in m["cuts"]], "side": "front"}


def lay_out(plate: dict, cores: list[dict], spec_: dict, stairs: int, lane: str | None = None, homes: int = 0,
            services_m2: float = 0.0, stalls_asked: Any = None, one_exit_m2: Any = None) -> dict[str, Any]:
    """The basement levels under a plate ({x, y, width_m, depth_m}, the plate's own frame), each with the ground floor's
    `cores` ({x, y, w, d, …}) running down. `stairs`: how many exit stairs those cores hold; `lane`: the lane's side in
    the plate's frame (a ramp comes down at its end of the plate where it is at an end); `homes`: for the lockers;
    `services_m2`: what the ground floor could not hold; `stalls_asked`: option.parking_spaces, None for as many as fit;
    `one_exit_m2`: the floor area one exit serves (bcbc.exits). Pure."""
    x0, y0, W, D = float(plate["x"]), float(plate["y"]), float(plate["width_m"]), float(plate["depth_m"])
    n, f2f = int(spec_["levels"]), float(spec_["floor_to_floor_m"])
    least = BASEMENT_ASSUMPTIONS["least_room_m"][0]
    locker = BASEMENT_ASSUMPTIONS["locker_m2_per_home"][0]
    boxes = [(float(c["x"]), float(c["y"]), float(c["x"]) + float(c["w"]), float(c["y"]) + float(c["d"])) for c in cores]
    try:
        asked = int(stalls_asked) if stalls_asked is not None and not isinstance(stalls_asked, bool) else None
    except (TypeError, ValueError):
        asked = None
    asked = asked if asked is None or asked > 0 else None
    wants = [["services", max(0.0, float(services_m2 or 0))], ["storage", homes * locker if spec_["storage"] else 0.0]]
    need_storage = wants[1][1]
    floors, stalls_all, why, rows, ramp_m = [], 0, None, 0, None
    for k in range(1, n + 1):
        zones: list[dict] = []
        free_rects, cuts = [(x0, y0, x0 + W, y0 + D)], list(boxes)
        # the stalls asked all placed on the levels above, this level holds the rest
        if spec_["parking"] and (asked is None or stalls_all < asked):
            pk = _best_parking(x0, y0, W, D, boxes, "x0" if lane == "left" else "x1", None if asked is None else asked - stalls_all, f2f)
            why = why or pk["why"]
            if pk["stalls"]:
                zones += pk["zones"]
                stalls_all += pk["stalls"]
                rows, ramp_m = max(rows, pk["rows"]), pk["ramp_m"]
                # the rest of the level: the plate less the parking's band, and the rows past their last stall
                free_rects = [p for r in free_rects for p in _less(r, pk["used"][0])] + pk["tails"]
                cuts += pk["cuts"]
        for r in sorted(_free(free_rects, cuts, least), key=lambda q: -(q[2] - q[0]) * (q[3] - q[1])):
            zones += _fill(r, wants, least)
        zones += [dict(c, block="core", area_m2=c.get("area_m2", round(float(c["w"]) * float(c["d"]), 1)), label=c.get("label") or "Core (stairs, elevator)")
                  for c in cores]
        m2: dict[str, float] = {}
        for z in zones:
            m2[z["block"]] = round(m2.get(z["block"], 0.0) + z["area_m2"], 1)
        floors.append({"level": -k, "name": f"Basement {k}", "zones": zones, "stalls": sum(1 for z in zones if z["block"] == "stall"),
                       "spare_m2": m2.get("spare", 0.0), "m2": m2, "gross_m2": round(W * D, 1)})
    services_placed = round(sum(z["area_m2"] for fl in floors for z in fl["zones"] if z["block"] == "services"), 1)
    storage_placed = round(sum(z["area_m2"] for fl in floors for z in fl["zones"] if z["block"] == "storage"), 1)
    spare = round(sum(fl["spare_m2"] for fl in floors), 1)
    each = round(W * D, 1)
    # the exits: the stairs that run down from the ground floor, against the area one exit serves
    try:
        one = float(one_exit_m2) if one_exit_m2 is not None else 150.0
    except (TypeError, ValueError):
        one = 150.0
    ok = stairs >= 2 or (stairs >= 1 and each <= one)
    exits = {"stairs": stairs, "status": "pass" if ok else "conditional", "rule_id": "bcbc.exits",
             "note": (f"{_count(stairs)} stair{'s' if stairs != 1 else ''} run{'s' if stairs == 1 else ''} down from the ground floor to every basement level" if stairs
                      else "no stair runs down from the ground floor")
                     + ("" if ok else f": a level of {each:,.0f} m², over the {one:g} m² one exit serves, wants two (bcbc.exits); the architect's to add")
                     + "; a storage garage's own exit and ventilation clauses are not in the rules"}
    parking = {"wanted": spec_["parking"], "stalls": stalls_all, "asked": asked, "rows": rows, "ramp_m": ramp_m,
               "why": why if spec_["parking"] and not stalls_all else None}
    words = [f"{_levels(n)} under the building, {W:.1f} × {D:.1f} m ("
             + (f"{each:,.0f} m²" if n == 1 else f"{each:,.0f} m² each, {each * n:,.0f} m² in all") + f"), {f2f:g} m floor to floor, {n * f2f:g} m deep"]
    if spec_["parking"]:
        words.append(f"{stalls_all} parking stall{'s' if stalls_all != 1 else ''}" + (f" of the {asked} asked" if asked else "")
                     + (f", {rows} row{'s' if rows != 1 else ''} on a {BASEMENT_ASSUMPTIONS['aisle_m'][0]:g} m aisle and a {ramp_m:g} m ramp" if stalls_all else f": {why}"))
    if need_storage:
        words.append(f"{storage_placed:,.0f} m² of storage lockers for {homes} homes" + ("" if storage_placed >= need_storage - 0.5 else f" of the {need_storage:,.0f} m² asked"))
    if services_placed:
        words.append(f"{services_placed:,.0f} m² of the services and bicycle storage the ground floor could not hold")
    if spare > 0.5:
        words.append(f"{spare:,.0f} m² given no use yet")
    warnings = ["Below grade: " + "; ".join(words) + ". Not counted in the floor area the FSR reads (a placeholder: confirm the schedule's "
                "exclusions for floors below grade); the money does not count it."]
    if not ok:
        warnings.append("Below grade: " + exits["note"] + ".")
    if spec_.get("capped"):
        warnings.append(f"Below grade: drawn at {MAX_LEVELS} levels, the most this screen lays out.")
    empty = [-fl["level"] for fl in floors if not any(z["block"] in ("stall", "storage", "services") for z in fl["zones"])]
    if empty and len(empty) < n:
        warnings.append(f"Below grade: basement {' and '.join(map(str, empty))} hold{'s' if len(empty) == 1 else ''} nothing yet; "
                        f"what is asked fits on {_levels(n - len(empty))}.")
    if asked and stalls_all < asked:
        warnings.append(f"Below grade: {stalls_all} of the {asked} parking stalls asked fit on {_levels(n)}" + (f" ({why})" if why and not stalls_all else "") + ".")
    return {"levels": n, "floor_to_floor_m": f2f, "depth_m": round(n * f2f, 2), "footprint": {"x": round(x0, 2), "y": round(y0, 2), "w": round(W, 2), "d": round(D, 2)},
            "area_m2_each": each, "area_m2": round(each * n, 1), "floors": floors, "parking": parking,
            "storage": {"wanted": spec_["storage"], "m2": storage_placed, "asked_m2": round(need_storage, 1)}, "services_m2": services_placed,
            "spare_m2": spare, "exits": exits, "words": "; ".join(words) + ".", "warnings": warnings,
            "assumptions": [{"key": key, "value": v, "note": note} for key, (v, note) in BASEMENT_ASSUMPTIONS.items()]}


BELOW_GROUPS = (("parking", "Parking: stalls, aisle, ramp"), ("storage", "Storage lockers"), ("services", "Services and bicycles"),
                ("core", "Cores: stairs, elevators"), ("spare", "No use yet"))
_GROUP_OF = {"stall": "parking", "aisle": "parking", "ramp": "parking", "storage": "storage", "services": "services", "core": "core", "spare": "spare"}


def schedule(B: dict) -> dict[str, Any]:
    """The levels below grade as rows of the area schedule, apart from the floors above: each level's parking, lockers,
    services, cores and floor given no use yet, its gross (the plate) and its stalls. Not in the area schedule's totals,
    which sum to the floor area the FSR reads. Pure."""
    rows = []
    for fl in B.get("floors") or []:
        m2 = {g: 0.0 for g, _ in BELOW_GROUPS}
        for z in fl["zones"]:
            g = _GROUP_OF.get(z["block"])
            if g:
                m2[g] += float(z["area_m2"])
        drawn = sum(m2.values())
        if fl.get("gross_m2") and fl["gross_m2"] - drawn > 0.05:
            m2["spare"] += fl["gross_m2"] - drawn       # the white the blocks leave (a strip under 1.5 m)
        rows.append({"level": fl["level"], "name": fl["name"], "stalls": fl.get("stalls", 0), "m2": {g: round(v, 1) for g, v in m2.items()},
                     "gross_m2": round(fl.get("gross_m2") or drawn, 1)})
    return {"floors": rows, "totals": {"stalls": sum(r["stalls"] for r in rows), "m2": {g: round(sum(r["m2"][g] for r in rows), 1) for g, _ in BELOW_GROUPS},
                                       "gross_m2": round(sum(r["gross_m2"] for r in rows), 1)},
            "groups": [{"key": g, "label": lab} for g, lab in BELOW_GROUPS],
            "note": "Below grade, apart from the totals above: not counted in the floor area the FSR reads (a placeholder; confirm the schedule's exclusions "
                    "for floors below grade), and not costed. Every size is a declared placeholder (`basement` in layout.json lists them)."}


def _count(n: int) -> str:
    return {1: "one", 2: "two", 3: "three", 4: "four"}.get(n, str(n))


def _levels(n: int) -> str:
    return f"{n} level" if n == 1 else f"{n} levels"
