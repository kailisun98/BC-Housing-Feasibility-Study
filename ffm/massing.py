"""Rule-derived massing: turn the lot, the setbacks and the ledger's numbers into simple extrusions.

Two masses are produced so the memo can show the gap the rezoning has to close:

    outright   what the district schedule allows without rezoning (max FSR x site area, under the
               outright height), filled from the front setback back
    proposed   the option's gross floor area at its storey count, same envelope

Every mass is a rectangle. That is deliberate: this is the feasibility stage, and the point is that the
numbers in the memo and the box in Revit are the same numbers. The lot is the equivalent rectangle unless
the site carries its parcel polygon or a drawn boundary (`ffm.boundary`): then the lot is that shape, the
setback envelope is the shape inset by the setbacks, and the masses stand in the largest rectangle inside
the envelope (the plate box).

The architect can move and turn the proposed mass inside the plate box (`option.massing`, see `place`) and choose
which face of the lot is the street side (`site.front_face`, see `boundary.oriented_ring`; the transform is stored
in `lot.orientation`). Without either, the masses stand where they always have.

Coordinates: metres, origin at the front-left lot corner, x along the frontage, y into the lot
(away from the street), z up. massing.json is what the pyRevit script reads.
"""

from __future__ import annotations

import json
import math
import re
from pathlib import Path
from typing import Any

from . import boundary


PLATE_MIN_DEPTH_M = 12.0   # a floor plate keeps at least this depth before it gives up any width (a double-loaded corridor)
# A tower (more storeys than a mid-rise) keeps a tower's depth instead: two unit strips of about 9.6 m and a 1.8 m
# corridor (17 Nov 2026: 3475 E Hastings St, 19 storeys of 688 m², was drawn as a 51.5 × 13.4 m slab, a third of
# its homes did not fit and every floor ran 22 m dead ends; a tower plate is compact, not a strip across the lot)
PLATE_TOWER_DEPTH_M = 21.0
MIDRISE_MAX_STOREYS = 6


def tower_depth(slab_m: float | None) -> float:
    """The depth a tower's plate keeps (8 Dec 2026, Kai: the homes' bedrooms and living rooms each want window wall):
    the slab its homes want (`layout.slab_depth_m`: two strips as deep as the homes' areas over their window walls, and
    the corridor), held between a mid-rise's 12 m and PLATE_TOWER_DEPTH_M; that 21 m where the homes are not known. A
    21 m plate made a two-bedroom 9.6 m deep and 9.45 m wide for its rooms' windows, 14% more floor than its brief. Pure."""
    if not slab_m:
        return PLATE_TOWER_DEPTH_M
    # to the half metre, so a mix a home or two apart draws the same plate
    return min(PLATE_TOWER_DEPTH_M, max(PLATE_MIN_DEPTH_M, round(float(slab_m) * 2) / 2))


def plate_dims(plate_m2: float, env_w: float, env_d: float, storeys: int, slab_m: float | None = None) -> tuple[float, float]:
    """The proposed plate's width and depth inside the plate box (env_w × env_d): it keeps a usable depth, a mid-rise's
    12 m or a tower's (`tower_depth`: the slab its homes want, `slab_m`, else 21 m), as far as the box allows, and gives
    up width instead. Pure; massing.build and the suggestion's homes (suggest.py) both read it, so the homes are counted
    on the plate that is drawn."""
    if not env_w:
        return 0.0, float(env_d)
    want = tower_depth(slab_m) if int(storeys or 1) > MIDRISE_MAX_STOREYS else PLATE_MIN_DEPTH_M
    d = min(env_d, max(plate_m2 / env_w, min(env_d, want)))
    w = min(env_w, plate_m2 / d) if d else env_w
    return w, d
PLATE_GRID_M = 0.5         # the grid the plate box is found on inside a polygon envelope
# the distance a new plate keeps from a building kept on the lot, all round (5 Dec 2026, wish list piece 2): a
# placeholder until the City says the separation; engine.KEPT_GAP_WORDS says so in the open item
KEPT_GAP_M = 3.0


def kept_on_lot(site: dict, oriented: dict | None = None) -> list[dict]:
    """The buildings kept on the lot (site.keep_existing_buildings and the lookup's osm.buildings_on_site_omitted), each
    outline in the lot's frame, turned with the front face as the lot is (`oriented`, boundary.oriented_ring's; found
    here when not given); [] when nothing is kept. On an assembly whose lots have plans (site.lot_plans, 9 Dec 2026) only
    the houses on the lots kept (boundary.buildings_staying); each says what it is kept as (`as`) and on which lot (`lot`).
    Pure; massing.build and suggest._plate both read it."""
    stays = [b for b in boundary.buildings_staying(site) if isinstance(b.get("polygon"), list) and len(b["polygon"]) >= 3]
    if not stays:
        return []
    if oriented is None:
        oriented = boundary.oriented_ring(site)
    turn = (lambda p: boundary.apply_orientation(oriented["orientation"], p)) if oriented else (lambda p: p)
    return [{"ring": [[round(turn(p)[0], 2), round(turn(p)[1], 2)] for p in b["polygon"]], "footprint_m2": b.get("footprint_m2"),
             "height_m": b.get("height_m"), "levels": b.get("levels"), **({"as": b["as"]} if b.get("as") else {}),
             **({"lot": b["lot"]} if b.get("lot") is not None else {})} for b in stays]


def kept_clear(kept: list[dict]) -> list[dict]:
    """The rectangles a new plate stays out of: each kept outline's bounding box grown by KEPT_GAP_M all round."""
    out = []
    for b in kept:
        x0, y0, x1, y1 = boundary.bbox(b["ring"])
        out.append({"x": x0 - KEPT_GAP_M, "y": y0 - KEPT_GAP_M, "w": x1 - x0 + 2 * KEPT_GAP_M, "d": y1 - y0 + 2 * KEPT_GAP_M})
    return out


def _rect(x0: float, y0: float, w: float, d: float) -> list[list[float]]:
    return [[round(x0, 3), round(y0, 3)], [round(x0 + w, 3), round(y0, 3)],
            [round(x0 + w, 3), round(y0 + d, 3)], [round(x0, 3), round(y0 + d, 3)]]


def _find(results: list[dict], rule_id: str) -> dict | None:
    for r in results:
        if r["rule_id"] == rule_id:
            return r
    return None


def _outright_params(results: list[dict]) -> tuple[float | None, float | None, list[str]]:
    """Max outright FSR and height from whichever district rules fired."""
    fsr = height = None
    used: list[str] = []
    for r in results:
        if r.get("check") == "district_outright_fsr" and r["status"] != "not_applicable":
            fsr = r["values"].get("max_fsr_outright")
            used.append(r["rule_id"])
        if r.get("check") == "district_outright_height" and r["status"] != "not_applicable":
            height = r["values"].get("max_height_m_outright")
            used.append(r["rule_id"])
    return fsr, height, used


ANCHORS = {   # anchor -> (x: 0 left, 0.5 centre, 1 right; y: 0 front, 0.5 middle, 1 rear) within the plate box
    "front-left": (0, 0), "front": (0.5, 0), "front-right": (1, 0),
    "left": (0, 0.5), "centre": (0.5, 0.5), "right": (1, 0.5),
    "rear-left": (0, 1), "rear": (0.5, 1), "rear-right": (1, 1),
}


def _given_angle(spec) -> float:
    """The angle the option turns the mass by (`massing.angle_deg`), in (-180, 180], 0 without one."""
    if not isinstance(spec, dict):
        return 0.0
    try:
        a = float(spec.get("angle_deg") or 0)
    except (TypeError, ValueError):
        return 0.0
    a = round(((a + 180.0) % 360.0) - 180.0, 2)
    return 180.0 if a == -180.0 else a + 0.0


def _given_steps(spec, storeys: int) -> list[dict]:
    """The step-backs the option states (`massing.steps`): each from a level above the ground (`from_level`, counted
    from 0) with the metres taken off the front, rear, left and right of the plate from there up. Bad entries dropped."""
    out: list[dict] = []
    for s in (spec.get("steps") if isinstance(spec, dict) else None) or []:
        try:
            lv = int(s.get("from_level"))
            sides = {k: max(0.0, float(s.get(k) or 0)) for k in ("front", "rear", "left", "right")}
        except (TypeError, ValueError, AttributeError):
            continue
        if 1 <= lv < storeys and any(sides.values()):
            out.append({"from_level": lv, **sides})
    return sorted(out, key=lambda s: s["from_level"])


def _turn(ring: list[list[float]], angle_deg: float, centre: tuple[float, float] | None = None) -> list[list[float]]:
    """A ring turned counter-clockwise about `centre`, or the middle of its bounding box (a rectangle's centre)."""
    xs, ys = [p[0] for p in ring], [p[1] for p in ring]
    cx, cy = centre if centre else ((min(xs) + max(xs)) / 2, (min(ys) + max(ys)) / 2)
    t = math.radians(angle_deg)
    c, s = math.cos(t), math.sin(t)
    return [[round(cx + (x - cx) * c - (y - cy) * s, 2), round(cy + (x - cx) * s + (y - cy) * c, 2)] for x, y in ring]


def _given_buildings(spec) -> list[dict]:
    """The buildings the option states (`massing.buildings`: [{key, name, dx, dy, w, d, storeys, height_m}], `dx` and
    `dy` from the front-left corner of what the setbacks leave; `at` "rear" stands a building against the rear of it
    instead, as a courtyard's rear building stands off the lane): more than one building on the lot, each with its own
    height (an R1-1 courtyard or side-by-side form, limits.r11_design). Bad entries dropped."""
    out: list[dict] = []
    for b in (spec.get("buildings") if isinstance(spec, dict) else None) or []:
        try:
            r = {"key": str(b.get("key") or len(out) + 1), "name": str(b.get("name") or f"Building {len(out) + 1}"),
                 "dx": float(b.get("dx") or 0), "dy": float(b.get("dy") or 0), "w": float(b["w"]), "d": float(b["d"]),
                 "storeys": int(b["storeys"]), "height_m": float(b["height_m"]), "at": "rear" if b.get("at") == "rear" else "front"}
        except (TypeError, ValueError, KeyError, AttributeError):
            continue
        if r["w"] > 0 and r["d"] > 0 and r["storeys"] >= 1 and r["height_m"] > 0 and r["dx"] >= -1e-6 and r["dy"] >= -1e-6:
            out.append(r)
    return out


def _given_plate(spec) -> tuple[float, float] | None:
    """The plate dimensions the option states (`massing.width_m`, `massing.depth_m`), or None without both."""
    if not isinstance(spec, dict):
        return None
    try:
        w, d = float(spec.get("width_m") or 0), float(spec.get("depth_m") or 0)
    except (TypeError, ValueError):
        return None
    return (w, d) if w > 0 and d > 0 else None


def _wing(wb: dict, box: dict, need_m2: float) -> dict | None:
    """The wing the plate takes inside the wing box `wb` for `need_m2` more floor area: all of it where the area needs
    it; otherwise as far out from the plate box as the area asks, never shallower than a strip of homes with its
    corridor, and then only as long as it needs, starting where it meets the box. None where even that is too much to
    be worth a wing (less floor area than `boundary.WING_MIN_AREA_M2`)."""
    side = boundary.WING_MIN_SIDE_M
    across = wb["w"] if wb["joins"] in ("left", "right") else wb["d"]      # out from the box
    along = wb["d"] if wb["joins"] in ("left", "right") else wb["w"]       # along the wall they share
    if need_m2 < boundary.WING_MIN_AREA_M2:      # too little floor area to be worth a second core and its stairs
        return None
    a, l = across, along
    if need_m2 < across * along:
        a = min(across, max(side, need_m2 / along))
        l = min(along, max(side, need_m2 / a))
    lo_w, lo_b = (wb["y"], box["y"]) if wb["joins"] in ("left", "right") else (wb["x"], box["x"])
    start = max(lo_w, lo_b) if max(lo_w, lo_b) + l <= lo_w + along + 1e-6 else lo_w + along - l
    if wb["joins"] in ("left", "right"):
        x = wb["x"] if wb["joins"] == "right" else wb["x"] + wb["w"] - a
        return {"x": x, "y": start, "w": a, "d": l, "joins": wb["joins"]}
    y = wb["y"] if wb["joins"] == "rear" else wb["y"] + wb["d"] - a
    return {"x": start, "y": y, "w": l, "d": a, "joins": wb["joins"]}


def place(spec: dict, plate_m2: float, w: float, d: float, box: dict, default_anchor: str,
          warnings: list[str]) -> tuple[list[list[float]], float, float, dict[str, Any]]:
    """Where the architect put the proposed plate (`option.massing`): against a side or corner of the plate box
    (`anchor`), shifted by `dx_m` (along the frontage) and `dy_m` (into the lot), turned a quarter (`rotate`: the
    w x d plate becomes d x w). The footprint never leaves the box: a rotated plate that does not fit is refit to the
    box keeping its area, and a shift past the box is clamped; each says so in `warnings`."""
    if not isinstance(spec, dict):
        raise ValueError("option.massing must be a dict: {anchor, dx_m, dy_m, rotate}.")
    anchor = spec.get("anchor") or default_anchor
    if anchor not in ANCHORS:
        raise ValueError(f"option.massing anchor {anchor!r} is not one of {', '.join(ANCHORS)}.")
    dx, dy = float(spec.get("dx_m") or 0), float(spec.get("dy_m") or 0)
    rotate = bool(spec.get("rotate"))
    bx, by, bw, bd = float(box["x"]), float(box["y"]), float(box["w"]), float(box["d"])
    if rotate:
        w, d = d, w
        if w > bw + 1e-6 or d > bd + 1e-6:
            was = (w, d)
            w = min(w, bw)
            d = plate_m2 / w if w else d
            if d > bd:
                d = bd
                w = min(bw, plate_m2 / d) if d else w
            warnings.append(f"The turned plate, {was[0]:.1f} × {was[1]:.1f} m, does not fit the {bw:.1f} × {bd:.1f} m plate box; "
                            f"it is refit to {w:.1f} × {d:.1f} m, keeping its {w * d:,.0f} m².")
    fx, fy = ANCHORS[anchor]
    x0 = bx + (bw - w if fx == 1 else (bw - w) / 2 if fx == 0.5 else 0.0) + dx
    y0 = by + (bd - d if fy == 1 else (bd - d) / 2 if fy == 0.5 else 0.0) + dy
    cx = min(max(x0, bx), bx + bw - w)
    cy = min(max(y0, by), by + bd - d)
    moved = math.hypot(cx - x0, cy - y0)
    clamped = moved > 1e-6
    if clamped:
        warnings.append(f"The mass was moved {moved:.1f} m back inside the setback envelope (the {bw:.1f} × {bd:.1f} m plate box): "
                        f"the shift of {dx:+.1f} m across and {dy:+.1f} m back from the {anchor} anchor took it past the box.")
        x0, y0 = cx, cy
    placement = {"anchor": anchor, "dx_m": round(dx, 2), "dy_m": round(dy, 2), "rotate": rotate, "clamped": clamped,
                 "box": {"x": round(bx, 2), "y": round(by, 2), "w": round(bw, 2), "d": round(bd, 2)}}
    return _rect(x0, y0, w, d), w, d, placement


def construction_values(results: list[dict]) -> dict[str, Any]:
    """What `bc.code_basis` read of the option's construction type (its values: construction_type, floor_to_floor_m,
    core_bay_m, max_storeys), or {} where the option names none or the run's version holds no types."""
    r = next((x for x in results or [] if x.get("rule_id") == "bc.code_basis"), None)
    v = (r or {}).get("values") or {}
    return v if v.get("construction_type") else {}


def street_corner_right(site: dict, oriented: dict | None = None) -> bool:
    """Whether the proposed mass stands at the lot's right-hand street corner, as `build` places it: the side the cross
    street is on, read from the site's context frame; on a lot turned to a chosen front (`oriented`, boundary.oriented_ring),
    where the old front street now meets the new front. `suggest.plans_for` steps the top back from the same end. Pure."""
    cross = (((site.get("osm") or {}).get("frame") or {}).get("snapped_m") or {}).get("cross_street") or {}
    at_right = cross.get("side") == "right"
    if oriented is None:
        oriented = boundary.oriented_ring(site)
    if oriented and oriented["orientation"]["rotate_deg"] != 0:
        # the lot was turned: the corner that matters is where the old front street now meets the new front.
        # The old street side's outward normal (0, -1) turns to (sin θ, -cos θ); it is on the right where sin θ > 0.7.
        at_right = math.sin(math.radians(oriented["orientation"]["rotate_deg"])) > 0.7
    return at_right


def build(site: dict, option: dict, ledger: dict) -> dict[str, Any]:
    results = ledger["results"]
    from .rules_loader import tested_district
    _tested = tested_district(site)      # the schedule read where a district is tested in place of the zoning in force
    W = float(site.get("frontage_m") or 0)
    D = float(site.get("depth_m") or 0)
    area = float(site.get("site_area_m2") or (W * D))
    sb = option.get("setbacks_m") or {"front": 0, "rear": 0, "side": 0}
    # a laneway house behind a house kept (ffm/laneway.py, 9 Dec 2026): the mass stands in its own place behind the house,
    # the option's setbacks staying the house's yards, which the yards check reads
    from .laneway import rear_setbacks
    rear_bldg = rear_setbacks(site, option)
    if rear_bldg:
        sb = rear_bldg
    # the floor to floor: the option's own, else its construction type's (5 Dec 2026, the wish list's building model;
    # bc.code_basis's values carry the type the option names), else 3 m
    ctype = construction_values(results)
    f2f = float(option.get("floor_to_floor_m") or ctype.get("floor_to_floor_m") or 3.0)
    warnings: list[str] = []
    if not W or not D:
        raise ValueError("Site needs frontage_m and depth_m for the massing.")
    if abs(W * D - area) / area > 0.05:
        warnings.append(f"Lot is not a clean rectangle: frontage x depth = {W * D:,.0f} m² against a recorded {area:,.0f} m²; the plan uses the rectangle, the FSR uses the recorded area.")

    # the front face the architect chose (site.front_face): the lot turned so that face is the street side
    oriented = boundary.oriented_ring(site)
    if oriented and oriented["rectangle"]:
        W, D = oriented["frontage_m"], oriented["depth_m"]      # a plain lot: the rectangle turned, W and D swapped on a quarter turn

    # the lot: the equivalent rectangle, or the parcel polygon / drawn boundary where the site carries one
    lot = {"polygon": _rect(0, 0, W, D), "frontage_m": W, "depth_m": D, "area_m2": area, "street_side": "y = 0"}
    if oriented:
        lot.update({"front_face": oriented["front_face"], "orientation": oriented["orientation"], "front_edge": oriented["edge"]})
    # the streets and the lane along the lot as the architect set them (site.lot_edges): a street takes the front setback
    roles = boundary.edge_roles(site)
    if roles:
        lot.update({"edge_roles": roles["roles"], "sides": roles["sides"]})
        warnings.extend(roles["problems"])
    yards = boundary.side_yards(sb, roles)
    # a building that stays on the lot (site.keep_existing_buildings; 30 Nov 2026, an owner keeping the house): its
    # outline as the lookup found it, in the lot's frame, so the plan shows it under whatever is proposed. Since 5 Dec
    # 2026 (wish list piece 2) the plate box stands clear of it by KEPT_GAP_M all round, and its floor counts toward the
    # FSR (checks.kept_floor); the open item asks the City to confirm both.
    kept = kept_on_lot(site, oriented)
    # the laneway house's place already stands clear of the house (laneway.place)
    clear = [] if rear_bldg else kept_clear(kept)
    from .checks import kept_floor_m2
    kept_m2 = kept_floor_m2(site)       # counted in each mass's FSR, as the FSR check counts it
    # a laneway house under Section 11 (R1-1 s.2.2.4, s.4.1.2(a); 9 Dec 2026) has a floor area of its own, not counted in
    # the lot's FSR: the mass carries no FSR and the house's floor is not added to one
    own_floor = bool(rear_bldg) and ((option.get("rear_building") or {}).get("regulated") == "section_11")
    if own_floor:
        kept_m2 = 0.0
    if kept:
        lot["existing"] = kept
        if any(b.get("as") == "common_house" for b in kept):
            lot["existing_as"] = "common_house"
    ring = boundary.lot_ring(site)
    if ring and oriented:
        ring = {k: oriented[k] for k in ("ring", "source", "frame", "note")}
        W, D = oriented["frontage_m"], oriented["depth_m"]      # the oriented ring's bounding extent
        lot.update({"frontage_m": W, "depth_m": D})
    box = None   # the plate box: x, y, w, d of the rectangle the masses stand in
    if ring:
        poly_area = boundary.area(ring["ring"])
        # the corners a hand would draw: no curve segments (turned with the ring, so edge numbers stay the same)
        corners = [tuple(p) for p in oriented["corners"]] if oriented else boundary.simplify([tuple(p) for p in ring["ring"]], 3.0, 0.5)
        lot.update({"polygon": ring["ring"], "corners": [[round(x, 2), round(y, 2)] for x, y in corners],
                    "bbox": boundary.bbox(ring["ring"]), "source": ring["source"], "frame": ring["frame"],
                    "polygon_area_m2": round(poly_area, 1), "shape": boundary.shape_summary(ring["ring"]), "note": ring["note"]})
        # an assembly: each lot's own outline, so the plan shows the lot lines the building crosses (30 Nov 2026)
        inner = boundary.assembly_lots(site, oriented["orientation"] if oriented else None)
        if inner:
            lot["lots"] = inner
        if area and abs(poly_area - area) / area > 0.05:
            warnings.append(f"The lot polygon measures {poly_area:,.0f} m² against a recorded site area of {area:,.0f} m²; the FSR uses the recorded area, the plan the polygon. Check which is the development site.")
        env_poly = boundary.inset(ring["ring"], sb, roles)
        # the plate box: square to the frontage, or to the lot's longest edge where that holds at least a tenth more
        # (boundary.turned_rect); where the architect placed the mass (option.massing) the box stays square to the front
        if env_poly:
            # clear of a kept building, the box stays square to the frontage
            box = (boundary.largest_rect(env_poly, PLATE_GRID_M, exclude=clear) if clear else
                   boundary.turned_rect(env_poly, PLATE_GRID_M) if option.get("massing") is None else boundary.largest_rect(env_poly, PLATE_GRID_M))
        if not box and not clear:      # clear of a kept building, the rectangle below says what it finds
            warnings.append("The setbacks leave no envelope inside the lot polygon that a rectangular plate fits; the equivalent rectangle is used for the envelope.")
    turn = float((box or {}).get("angle_deg") or 0.0)
    # a second rectangle beside the plate box, where the envelope has room for one and the box stands square to the
    # frontage (boundary.wing_rect): the proposed plate takes it when its floor area does not fit the box alone
    wing_box = boundary.wing_rect(env_poly, box, PLATE_GRID_M) if (ring and box and not turn and option.get("massing") is None and env_poly and not clear) else None

    def lot_rect(x: float, y: float, w: float, d: float) -> list[list[float]]:
        """A rectangle of the plate box's frame as the lot frame keeps it: as it is where the box is square to the
        frontage; where the box is turned, the rectangle of the same size about the same centre, which `_turn`
        then turns about that centre to where it stands."""
        if not turn:
            return _rect(x, y, w, d)
        cx, cy = boundary.rotate_pt((x + w / 2, y + d / 2), turn)
        return _rect(cx - w / 2, cy - d / 2, w, d)

    if box:
        env_w, env_d = box["w"], box["d"]
        env_area = boundary.area(env_poly)
        shown = dict(box)
        if turn:
            r0 = lot_rect(box["x"], box["y"], box["w"], box["d"])
            # `ring` is the box where it stands, turned; x, y, w, d are the same rectangle before the turn about its centre
            shown = {"x": r0[0][0], "y": r0[0][1], "w": box["w"], "d": box["d"], "area_m2": box["area_m2"], "angle_deg": turn, "ring": _turn(r0, turn)}
            warnings.append(f"The plate box is turned {abs(turn):g}° to run along the lot's longest side: square to the frontage the largest rectangle inside the setbacks is much smaller. "
                            "The plans are drawn in the plate's own frame; the site plan shows it turned.")
        env = {"polygon": env_poly, "width_m": round(env_w, 2), "depth_m": round(env_d, 2), "area_m2": round(env_area, 1), "setbacks_m": sb,
               "box": shown, "note": "the lot polygon inset by the setbacks (front for edges facing the street, rear for edges facing away, side for the rest"
                                     + ("; every street frontage the front setback and the lane the lane setback, else the rear" if roles else "")
                                     + "); the plate box is the largest rectangle inside it" + (", turned to the lot's longest side" if turn else "")}
        plate_cap = box["area_m2"]
    else:
        env_w = W - yards["left"] - yards["right"]
        env_d = D - yards["front"] - yards["rear"]
        # yards wider or deeper than the lot leave nothing, never a negative plate (16 Nov 2026: RT-3's 20 m rear
        # yard on 609 Heatley Ave, 15.2 m deep, gave a -6.6 m envelope, a negative FSR and negative rects in the sheets)
        if env_d <= 0:
            warnings.append(f"The setbacks leave no envelope: a front yard of {yards['front']:g} m and a rear yard of {yards['rear']:g} m "
                            f"on a lot {D:g} m deep. The masses are drawn with no plate; the yards, or which street is the front, must change before one fits.")
        if env_w <= 0:
            two = f"two side yards of {yards['left']:g} m" if yards["left"] == yards["right"] else f"yards of {yards['left']:g} m on the left and {yards['right']:g} m on the right"
            warnings.append(f"The setbacks leave no envelope: {two} on a lot {W:g} m wide. "
                            "The masses are drawn with no plate; the yards must change before one fits.")
        env_w, env_d = max(0.0, env_w), max(0.0, env_d)
        env_area = env_w * env_d
        env = {"polygon": _rect(yards["left"], yards["front"], env_w, env_d), "width_m": round(env_w, 2), "depth_m": round(env_d, 2), "area_m2": round(env_area, 1), "setbacks_m": sb}
        box = {"x": float(yards["left"]), "y": float(yards["front"]), "w": env_w, "d": env_d, "area_m2": round(env_area, 1)}
        plate_cap = env_area
        # clear of a kept building: the largest rectangle of the envelope that keeps its distance (wish list piece 2)
        if clear and env_w > 0 and env_d > 0:
            free = boundary.largest_rect(env["polygon"], PLATE_GRID_M, exclude=clear)
            if free:
                box = free
                env["box"] = dict(free)
                env_w, env_d, plate_cap = free["w"], free["d"], free["area_m2"]
                if ring:
                    warnings.append(f"The building kept on the lot, with {KEPT_GAP_M:g} m round it, leaves no rectangular plate inside the lot polygon less the setbacks; "
                                    "the plate is found in the equivalent rectangle instead.")
            else:
                warnings.append(f"The building kept on the lot, with {KEPT_GAP_M:g} m round it, leaves no room inside the setbacks for a new plate: "
                                "no new building is drawn. Check the kept outline (the City's footprints on file can take in more than the house), "
                                "and ask the City the separation it wants, before reading the plans.")
                box = {"x": float(yards["left"]), "y": float(yards["front"]), "w": 0.0, "d": 0.0, "area_m2": 0.0}
                env_w, env_d, plate_cap = 0.0, 0.0, 0.0
    if clear:
        env["clear_of_kept_m"] = KEPT_GAP_M
    if rear_bldg:
        env["rear_building"] = True       # the envelope is the laneway house's place, not the house's yards
    if roles:
        env["yards_m"] = yards      # the yard on each side of the lot as fronted, for the drawings' dimensions
        env["sides"] = roles["sides"]

    masses: list[dict[str, Any]] = []

    # Where a plate smaller than the plate box sits: it keeps a usable depth (a double-loaded floor wants about
    # 12 m; a shallow box gives what it has) and gives up width instead, so a wide, shallow lot gets a block,
    # not a strip. On a corner lot the block stands at the street corner: the side the cross street is on, read
    # from the site's context frame where one has been fetched.
    at_right = street_corner_right(site, oriented or {})

    # a tower slab as deep as its homes want (layout.program_slab_m: their areas over their rooms' window walls)
    from .layout import program_slab_m
    slab = program_slab_m(option, ledger) if int(option.get("storeys") or 1) > MIDRISE_MAX_STOREYS else None

    def footprint(plate_m2: float, n_storeys: int = 1) -> tuple[list[list[float]], float, float]:
        w, d = plate_dims(plate_m2, env_w, env_d, n_storeys, slab)
        x0 = box["x"] + (env_w - w if at_right else 0.0)
        return lot_rect(x0, box["y"], w, d), w, d

    # Proposed mass: the option's GFA at its storey count. With no storey count the plate is drawn one storey high as
    # a placeholder, and the label and a warning say so (15 Nov 2026: a reviewer read it as a building someone chose).
    storeys_given = option.get("storeys") is not None
    storeys = int(option.get("storeys") or 1)
    if not storeys_given:
        warnings.append("The option gives no storey count: the proposed mass is drawn one storey high on the plate the setbacks leave, as a placeholder, not a building anyone chose.")
    gfa = float(option.get("gfa_m2") or 0)
    plate = gfa / storeys if gfa else plate_cap
    wing = None
    if plate > plate_cap:
        where = (f"the plate box of {plate_cap:,.0f} m² (the largest rectangle inside the {env_area:,.0f} m² envelope that keeps {KEPT_GAP_M:g} m from the kept building)" if clear else
                 f"the plate box of {plate_cap:,.0f} m² (the largest rectangle inside the {env_area:,.0f} m² envelope)" if ring and env.get("box") else f"the setback envelope of {env_area:,.0f} m²")
        wing = _wing(wing_box, box, plate - plate_cap) if wing_box else None
        if clear and not plate_cap:
            pass        # said above: the kept building leaves no room for a plate
        elif wing:
            got = plate_cap + wing["w"] * wing["d"]
            warnings.append(f"Proposed plate of {plate:,.0f} m² exceeds {where}, so the plate takes a wing of {wing['w']:.1f} × {wing['d']:.1f} m on the box's {wing['joins']} side, inside the same setbacks: "
                            f"{got:,.0f} m² a floor in two parts" + ("." if got + 1 >= plate else f"; {plate - got:,.0f} m² a floor still does not fit and must go into more storeys or smaller setbacks."))
        else:
            warnings.append(f"Proposed plate of {plate:,.0f} m² exceeds {where}; the mass fills it and the shortfall must go into more storeys, smaller setbacks or a plate that follows the lot line.")
        plate = plate_cap
    # A mid-rise whose floor area is short of its storeys of the whole plate (8 Dec 2026, Kai: "when I manually change
    # setback line, the floorplates should also change to meet the setbacks for a midrise"; asked, "Top storey steps
    # back"): the lower storeys fill the plate box the yards leave, and the top storeys share what is left, stepped back
    # from the rear at the street front and its corner (`upper` below, laid out apart by layout._solve_tower). Before,
    # every storey was the floor area over the storeys: 906 m² in three storeys on an 11.4 × 30.9 m box was drawn
    # 11.4 × 26.5 m a floor, short of the rear yard just set. For an option that asks it (`top_steps_back`: the architect's
    # building, limits.design, and the envelope filled, limits.fill_option, so the options already made keep their
    # plates) and does not shape the mass itself. Blocks placed on the plan (`layout.zones`, `layout.cores`) keep it
    # (9 Dec 2026, Kai: "there are some things overlayed": the block editor's check sent the stepped plan's zones, the
    # step-back was dropped for them, and the plate shrank to the floor area over the storeys, 25.6 m, under blocks drawn
    # on the 33.8 m the setbacks leave).
    from .layout import building_type
    from .limits import step_back
    # a laneway house steps back too, though it is laid out as one home (9 Dec 2026: writeLane makes it ground-oriented,
    # and its 66 m² ground floor and 33 m² partial upper storey had been drawn as two floors of 49.5 m², 4.48 m wide)
    stepped = (step_back(gfa, plate_cap, storeys)
               if (option.get("top_steps_back") is True and storeys_given and 2 <= storeys <= MIDRISE_MAX_STOREYS and gfa and not wing and plate_cap > 0 and not turn
                   and not option.get("massing") and (building_type(option) == "apartment" or rear_bldg))
               else None)
    if stepped:
        plate = plate_cap
    p_ring, p_w, depth = footprint(plate, storeys)
    # the plate's own dimensions, where the architect set them in the block editor (`option.massing.width_m`,
    # `depth_m`): the plate is that rectangle, kept inside the plate box, and its area no longer follows the GFA
    given = _given_plate(option.get("massing"))
    if given:
        gw, gd = min(given[0], env_w), min(given[1], env_d)
        if gw < given[0] - 0.01 or gd < given[1] - 0.01:
            warnings.append(f"The plate of {given[0]:g} × {given[1]:g} m set on the option does not fit the {env_w:.1f} × {env_d:.1f} m the setbacks leave; it is drawn {gw:.1f} × {gd:.1f} m.")
        p_w, depth, plate = gw, gd, gw * gd
        p_ring = lot_rect(box["x"] + (env_w - p_w if at_right else 0.0), box["y"], p_w, depth)
    placement = None
    if option.get("massing") is not None:
        p_ring, p_w, depth, placement = place(option["massing"], plate, p_w, depth, box, "front-right" if at_right else "front-left", warnings)
    from .layout import _floor_z, ground_extra, own_storey_heights, storey_heights   # a taller ground floor; a storey's own height
    g_extra = ground_extra(option, f2f)
    heights = storey_heights(option, storeys, f2f)
    own_heights = own_storey_heights(option, storeys)
    h = round(sum(heights), 2) if storeys else storeys * f2f + g_extra
    parapet = option.get("height_m")
    # a height within 5 cm of storeys × floor to floor is that height, rounded (17 Nov 2026: 61.6 m against 19 × 3.24
    # = 61.56 m warned of "the extra 0.0 m")
    if parapet and parapet > h + 0.05:
        warnings.append((f"Option height {parapet} m exceeds the {storeys} storeys at their own heights ({' + '.join(f'{x:g}' for x in heights)} = {h:.1f} m); the extra {parapet - h:.1f} m is parapet or roof structure, and the mass uses the stated height."
                         if own_heights else
                         f"Option height {parapet} m exceeds {storeys} storeys with a {f2f + g_extra:g} m ground floor = {h:.1f} m; the extra {parapet - h:.1f} m is parapet or roof structure, and the mass uses the stated height."
                         if g_extra else
                         f"Option height {parapet} m exceeds {storeys} x {f2f} m = {h:.1f} m; the extra {parapet - h:.1f} m is parapet, roof structure or taller ground floor, and the mass uses the stated height."))
        h = float(parapet)
    elif parapet and parapet > h:
        h = float(parapet)   # the stated height, drawn as stated
    elif parapet and h > parapet + 0.05 and storeys_given:
        # the storeys need more height than the option states (24 Nov 2026: 12 × 3.3 m drawn 39.6 m against the 37.0 m the
        # rules tested, silently, and the taller mass went to Revit)
        warnings.append(f"The mass is drawn {h:.1f} m tall ({storeys} storeys " + (f"at their own heights, {' + '.join(f'{x:g}' for x in heights)} m" if own_heights else f"at {f2f:g} m" + (f" over a {f2f + g_extra:g} m ground floor" if g_extra else ""))
                        + f"), {h - float(parapet):.1f} m above the option's height of {parapet} m, which is the height the rules tested. "
                          "Lower the floor to floor, the storeys, or raise the stated height so the two agree.")
    masses.append({
        # the label's FSR is the floor drawn, as `fsr` is (8 Dec 2026: it read the option's while the plate box cut the plate)
        "name": "proposed", "label": (f"Proposed: {storeys} storeys, FSR {(plate * storeys + kept_m2) / area:.2f}" if gfa else f"Proposed: {storeys} storeys") if storeys_given else "Proposed: storeys not given, drawn at one storey as a placeholder",
        "footprint": p_ring, "plate_width_m": round(p_w, 2), "plate_depth_m": round(depth, 2), "at_street_corner": "right" if at_right else "left",
        "base_z": 0.0, "height_m": round(h, 2), "storeys": storeys, "floor_to_floor_m": f2f,
        # the level of each floor, a taller ground floor and each storey's own height counted, so Revit's plates stand
        # where layout.json's levels are
        "level_z_m": [_floor_z(option, k, f2f) for k in range(int(storeys or 1))],
        "plate_area_m2": round(plate, 1), "gfa_m2": round(plate * storeys, 1), "fsr": round((plate * storeys + kept_m2) / area, 3),
        "derived_from": ["option.gfa_m2", "option.storeys", "option.setbacks_m", "option.floor_to_floor_m"]
                        + (["option.storey_heights_m"] if own_heights else [])
                        + ([f"option.construction_type ({ctype.get('construction_label') or ctype['construction_type']})"] if ctype.get("construction_type") else [])
                        + (["option.massing.width_m", "option.massing.depth_m"] if given else
                           [f"option.units (a tower slab {tower_depth(slab):g} m deep, its homes' areas over their rooms' window wall)"] if slab and abs(depth - tower_depth(slab)) < 0.01 else [])
                        + (["option.massing"] if placement else []) + (["site.front_face"] if oriented else []),
    })
    if own_heights:
        masses[-1]["storey_heights_m"] = heights
    # the levels below grade the option asks for (9 Dec 2026, `ffm/basement.py`): under the mass's own footprint, down
    # from the ground (base_z) by `depth_m`; not in the mass's height, its floor area or the FSR
    from .basement import spec as basement_spec
    below = basement_spec(option)
    if below:
        masses[-1]["basement"] = {"levels": below["levels"], "floor_to_floor_m": below["floor_to_floor_m"], "depth_m": below["depth_m"],
                                  "level_z_m": [round(-k * below["floor_to_floor_m"], 2) for k in range(1, below["levels"] + 1)]}
        masses[-1]["derived_from"] = masses[-1]["derived_from"] + ["option.basement"]
    if ctype.get("construction_type"):
        # the type the option is built in, and the core bay it lays out (placeholders of bc.code_basis)
        masses[-1].update({"construction_type": ctype["construction_type"], "core_bay_m": ctype.get("core_bay_m")})
    if placement:
        masses[-1]["placement"] = placement
    if stepped:
        # the top stepped back (above): `upper` is the top storeys' plate in the plate's frame, which the layout lays out
        # apart; `tiers` the boxes the 3D view, the section and Revit stack; `gfa_m2` the tiers' floor and `plates_m2` the
        # whole plate times the storeys, as for a step-back the architect draws
        n = int(stepped["whole"])
        # the top keeps the plate's section and gives up length along its longer side, where the corridor runs: a deep
        # plate steps back from the rear, at the street front; a wide one from the side away from the street corner
        px, py = float(p_ring[0][0]), float(p_ring[0][1])
        if p_w >= depth:
            u_w, u_d = stepped["upper_m2"] / depth, depth
            ux, uy = px + (p_w - u_w if at_right else 0.0), py
        else:
            u_w, u_d = p_w, stepped["upper_m2"] / p_w
            ux, uy = px, py
        u_ring = lot_rect(ux, uy, u_w, u_d)
        u_area = u_w * u_d
        top_z = _floor_z(option, n, f2f)
        total = plate * n + u_area * (storeys - n)
        ins = {"front": round(uy - py, 2), "rear": round(py + depth - uy - u_d, 2), "left": round(ux - px, 2), "right": round(px + p_w - ux - u_w, 2)}
        k = storeys - n
        masses[-1].update({
            "upper": {"x": round(ux, 2), "y": round(uy, 2), "w": round(u_w, 2), "d": round(u_d, 2), "area_m2": round(u_area, 1), "from_level": n},
            "tiers": [{"from_level": 0, "storeys": n, "base_z": 0.0, "width_m": round(p_w, 2), "depth_m": round(depth, 2), "footprint": p_ring, "height_m": round(top_z, 2)},
                      {"from_level": n, "storeys": k, "base_z": top_z, "width_m": round(u_w, 2), "depth_m": round(u_d, 2), "inset_m": ins, "footprint": u_ring,
                       "height_m": round(h - top_z, 2)}],
            "plates_m2": round(plate * storeys, 1), "gfa_m2": round(total, 1), "fsr": round((total + kept_m2) / area, 3) if area else None,
            "label": f"Proposed: {storeys} storeys, the top " + ("one" if k == 1 else str(k)) + " stepped back" + (f", FSR {(total + kept_m2) / area:.2f}" if area else "")})
        masses[-1]["derived_from"].append("the plate box the setbacks leave, the top stepped back to the floor area left")
        back = " and ".join(f"{v:g} m from the {s}" for s, v in (("rear", ins["rear"]), ("left side", ins["left"]), ("right side", ins["right"])) if v > 0.05)
        # a laneway house's upper storey is partial by the rules (s.3.1.2.13), and its step says so: no warning
        if not rear_bldg:
            warnings.append(f"The floor area, {gfa:,.0f} m², is less than {storeys} storeys of the {plate:,.0f} m² plate the setbacks leave: the lower {n} fill it "
                            f"({p_w:.1f} × {depth:.1f} m) and the top " + ("storey" if k == 1 else f"{k} storeys") + f" take{'s' if k == 1 else ''} the rest, "
                            f"{u_w:.1f} × {u_d:.1f} m ({u_area:,.0f} m²" + (" each" if k > 1 else "") + f"), stepped back {back}.")
    # the plate in two parts: the box and its wing. The footprint is their outline, the plate's width and depth the
    # rectangle round both (`plate_origin` its front-left corner), and the layout reads `parts` to lay each out.
    if wing:
        main = {"x": round(p_ring[0][0], 2), "y": round(p_ring[0][1], 2), "w": round(p_w, 2), "d": round(depth, 2)}
        part = {"x": round(wing["x"], 2), "y": round(wing["y"], 2), "w": round(wing["w"], 2), "d": round(wing["d"], 2), "joins": wing["joins"]}
        bx0, by0 = min(main["x"], part["x"]), min(main["y"], part["y"])
        bx1, by1 = max(main["x"] + main["w"], part["x"] + part["w"]), max(main["y"] + main["d"], part["y"] + part["d"])
        total = plate + part["w"] * part["d"]
        masses[-1].update({"parts": [main, part], "footprint": boundary.rects_outline([main, part]), "plate_origin": [round(bx0, 2), round(by0, 2)],
                           "plate_width_m": round(bx1 - bx0, 2), "plate_depth_m": round(by1 - by0, 2),
                           "plate_area_m2": round(total, 1), "gfa_m2": round(total * storeys, 1), "fsr": round((total * storeys + kept_m2) / area, 3),
                           "label": f"Proposed: {storeys} storeys, FSR {(total * storeys + kept_m2) / area:.2f}" if storeys_given and gfa else masses[-1]["label"]})
        masses[-1]["derived_from"].append("the setback envelope (a wing beside the plate box)")
    # A tower (`option.building_type` "tower", 24 Nov 2026): a podium of `podium_storeys` on the plate the floor area
    # gives, and a tower plate over it (`checks.tower_plate_of`: the option's `tower_plate_m2`, else the plate that holds
    # the option's floor area, else a placeholder of 650 m²); without a podium the tower plate runs from the ground.
    # `tower` is the tower plate in the plate's frame, which the layout lays out apart; `tiers` are the two boxes the 3D
    # view stacks.
    from .layout import building_type
    from .checks import TOWER_PLATE_MIN_M2, tower_plate_of
    if building_type(option) == "tower" and storeys > 1 and not wing:
        try:
            P = max(0, min(storeys - 1, int(option.get("podium_storeys") or 0)))
        except (TypeError, ValueError):
            P = 0
        tplate = tower_plate_of(option)
        T = max(TOWER_PLATE_MIN_M2, min(tplate["m2"], plate_cap))
        side = math.sqrt(T)
        tw_ = min(env_w, max(side, T / env_d)) if env_d else env_w
        td_ = min(env_d, T / tw_) if tw_ else 0.0
        t_area = tw_ * td_
        if P:
            pod_area = (gfa - (storeys - P) * t_area) / P if gfa else plate_cap
            pod_area = max(t_area, min(pod_area, plate_cap))
            p_ring, p_w, depth = footprint(pod_area, P)
            plate = pod_area
        else:
            x_t = box["x"] + (env_w - tw_) / 2
            p_ring, p_w, depth = lot_rect(x_t, box["y"], tw_, td_), tw_, td_
            plate = t_area
        px, py = float(p_ring[0][0]), float(p_ring[0][1])
        tx, ty = px + (p_w - tw_) / 2, py + (depth - td_) / 2
        # Where the tower stands (8 Dec 2026, Kai: "Yes, place the tower"): inside the room the City's typical tower
        # setbacks leave on the lot (checks.tower_guidelines, `tower_setbacks_m`: 24.4 m between residential towers shared
        # between sites), where that room holds the plate; before, it was centred on the podium whatever stood beside
        # it. Over a podium it stays on the podium. Where the room does not hold the plate the tower stays centred and
        # the guideline's own finding says so. Not for a plate box turned on the lot, whose frame is not the lot's.
        placed_by = None
        tg = next((r for r in results if r.get("check") == "tower_guidelines" and (r.get("values") or {}).get("tower_setbacks_m")), None)
        if tg and tg["values"].get("tower_fits") and not turn and not box.get("angle_deg"):
            s_ = tg["values"]["tower_setbacks_m"]
            bx, by = float(box["x"]), float(box["y"])
            ax0, ay0 = max(bx, s_["left"]), max(by, s_["front"])
            ax1, ay1 = min(bx + env_w, W - s_["right"]), min(by + env_d, D - s_["rear"])
            aw, ad = ax1 - ax0, ay1 - ay0
            if aw > 0 and ad > 0 and aw * ad + 0.5 >= t_area:
                tw_ = min(aw, max(math.sqrt(t_area), t_area / ad))
                td_ = min(ad, t_area / tw_)
                tx, ty = ax0 + (aw - tw_) / 2, ay0 + (ad - td_) / 2
                placed_by = s_
                if not P:
                    p_ring, p_w, depth = lot_rect(tx, ty, tw_, td_), tw_, td_
        if P and not turn and not box.get("angle_deg") and (placed_by or ty < py - 0.01 or ty + td_ > py + depth + 0.01):
            # the podium carries the tower: from the street back to at least the tower's rear face, as wide as its floor
            # area asks and never narrower than the tower (the slab it was could be shallower than the tower, which then
            # hung past it, front and back)
            bx, by = float(box["x"]), float(box["y"])
            if not placed_by:
                tx, ty = bx + (env_w - tw_) / 2, by
            depth = min(env_d, max(plate / env_w if env_w else 0.0, ty + td_ - by))
            p_w = min(env_w, max(tw_, plate / depth if depth else tw_))
            x_p = min(max(tx + tw_ / 2 - p_w / 2, bx), bx + env_w - p_w)
            p_ring, plate = lot_rect(x_p, by, p_w, depth), p_w * depth
            px, py = x_p, by
        total = plate * P + t_area * (storeys - P)
        pod_top = _floor_z(option, P, f2f)
        masses[-1].update({"footprint": p_ring, "plate_width_m": round(p_w, 2), "plate_depth_m": round(depth, 2), "plate_area_m2": round(plate, 1),
                           "tower": {"x": round(tx, 2), "y": round(ty, 2), "w": round(tw_, 2), "d": round(td_, 2), "area_m2": round(t_area, 1)},
                           "podium_storeys": P, "gfa_m2": round(total, 1), "fsr": round((total + kept_m2) / area, 3) if area else None,
                           # "a tower of 18 storeys on a 3-storey podium" read as 21 (25 Nov 2026): the storeys in all, then the parts
                           "label": f"Proposed: {storeys} storeys" + (f", a {P}-storey podium and a {storeys - P}-storey tower" if P else ", a tower") + (f", FSR {(total + kept_m2) / area:.2f}" if area else "")})
        masses[-1]["tower"]["plate_basis"] = tplate["basis"]
        masses[-1]["derived_from"].append("option.building_type (tower), option.podium_storeys, option.tower_plate_m2")
        if P:
            t_ring = lot_rect(tx, ty, tw_, td_)
            masses[-1]["tiers"] = [{"from_level": 0, "storeys": P, "base_z": 0.0, "width_m": round(p_w, 2), "depth_m": round(depth, 2), "footprint": p_ring, "height_m": pod_top},
                                   {"from_level": P, "storeys": storeys - P, "base_z": pod_top, "width_m": round(tw_, 2), "depth_m": round(td_, 2), "footprint": t_ring,
                                    "height_m": round(h - pod_top, 2)}]
        t_basis = {"given": f"the tower plate given, {T:,.0f} m²", "floor area": f"the plate the option's floor area asks, {T:,.0f} m²"}.get(tplate["basis"], f"the tower plate a placeholder of {T:,.0f} m²")
        warnings.append(f"A tower: " + (f"a {P}-storey podium of {p_w:.1f} × {depth:.1f} m and " if P else "")
                        + f"{storeys - P} floors of {tw_:.1f} × {td_:.1f} m ({t_area:,.0f} m², {t_basis}): {total:,.0f} m² in all"
                        + (f", against the option's {gfa:,.0f} m²" if gfa and abs(total - gfa) > 0.02 * gfa else "") + "."
                        + (" The floor area asked leaves the podium no larger than the tower: a larger podium needs more floor area or fewer storeys." if P and plate <= t_area + 1 else "")
                        + (f" The tower stands inside the City's typical tower setbacks: {placed_by['front']:g} m from the street, {placed_by['left']:g} m and {placed_by['right']:g} m from the sides, "
                           f"{placed_by['rear']:g} m from the rear (the Design and Development Guidelines, weighed by the Director)." if placed_by else
                           " The tower is centred: the room the City's typical tower setbacks leave does not hold its plate, as the tower guidelines' finding says." if tg else ""))
        if placed_by:
            masses[-1]["tower"]["placed_by"] = "cov.design_guidelines.towers"
            masses[-1]["derived_from"].append("cov.design_guidelines.towers (typical tower setbacks)")

    # the mass turned on the lot (`option.massing.angle_deg`, counter-clockwise in the lot frame, about the plate's
    # centre): `footprint` is the turned outline, which the plan, the 3D view and the Revit masses draw; the plate
    # itself, and every block laid out on it, stays in its own frame, whose front-left corner is `plate_origin`.
    # Nothing is moved back: a corner past the setback envelope is said in a warning.
    angle = _given_angle(option.get("massing")) or turn      # the architect's turn, else the plate box's own
    if angle:
        turned = _turn(p_ring, angle)
        masses[-1].update({"angle_deg": angle, "plate_origin": [round(p_ring[0][0], 2), round(p_ring[0][1], 2)], "footprint": turned})
        masses[-1]["derived_from"].append("option.massing.angle_deg")
        env_ring = [(float(x), float(y)) for x, y in env["polygon"]]
        out = sum(1 for x, y in turned if not boundary.point_in((x, y), env_ring))
        if out:
            warnings.append(f"Turned {angle:g}°, the mass has {out} corner{'s' if out != 1 else ''} past the setback envelope: turn it less, move it, or make the plate smaller.")

    # the mass stepped back above a level (`option.massing.steps`: [{from_level, front, rear, left, right}], metres in
    # from each side of the plate): `tiers` are the boxes the 3D view stacks, each with its own outline; the plan's
    # footprint and the plate stay the base. `gfa_m2` is the tiers' floor (8 Dec 2026, an architects' panel: a step-back
    # read 8,430.9 m², FSR 3.00 in the section beside 8,252.4 m², FSR 2.94 in the title block, as the mass kept the plate
    # times the storeys); `plates_m2` keeps the plate times the storeys, whose step cut-outs the layout counts.
    steps = _given_steps(option.get("massing"), storeys)
    if steps:
        bx, by = float(p_ring[0][0]), float(p_ring[0][1])
        centre = (bx + p_w / 2, by + depth / 2)
        tiers: list[dict] = []
        for lv in range(storeys):
            ins = tuple(max([float(s[k]) for s in steps if s["from_level"] <= lv] or [0.0]) for k in ("front", "rear", "left", "right"))
            if tiers and tiers[-1]["_ins"] == ins:
                tiers[-1]["storeys"] += 1
                continue
            tw, td = p_w - ins[2] - ins[3], depth - ins[0] - ins[1]
            if tw <= 0.5 or td <= 0.5:
                warnings.append(f"The step-back from level {lv + 1} leaves no floor ({max(tw, 0):.1f} × {max(td, 0):.1f} m): the mass stops under it.")
                break
            ring = _rect(bx + ins[2], by + ins[0], tw, td)
            tiers.append({"_ins": ins, "from_level": lv, "storeys": 1, "base_z": _floor_z(option, lv, f2f), "width_m": round(tw, 2), "depth_m": round(td, 2),
                          "inset_m": {"front": ins[0], "rear": ins[1], "left": ins[2], "right": ins[3]},
                          "footprint": _turn(ring, angle, centre) if angle else ring})
        for i, t in enumerate(tiers):
            del t["_ins"]
            top = tiers[i + 1]["base_z"] if i + 1 < len(tiers) else max(h, t["base_z"] + t["storeys"] * f2f)
            t["height_m"] = round(top - t["base_z"], 2)
        if len(tiers) > 1:
            masses[-1]["tiers"] = tiers
            if not masses[-1].get("tower") and not wing:
                # the tiers stand on the one plate rectangle; a tower's or a wing's floors are not theirs to count
                stepped = sum(t["width_m"] * t["depth_m"] * t["storeys"] for t in tiers)
                masses[-1].update({"plates_m2": masses[-1]["gfa_m2"], "gfa_m2": round(stepped, 1), "fsr": round((stepped + kept_m2) / area, 3) if area else None,
                                   "label": f"Proposed: {storeys} storeys, stepped back" + (f", FSR {(stepped + kept_m2) / area:.2f}" if area else "")})
            masses[-1]["derived_from"].append("option.massing.steps")

    # more than one building (`option.massing.buildings`, an R1-1 courtyard or side-by-side form): each stands where it
    # was given, from the front-left corner of what the setbacks leave, with its own storeys and height. The mass's own
    # outline and plate are the first building's (the plans lay that one out); the floor area is all of them.
    given_blds = _given_buildings(option.get("massing"))
    if given_blds and box and not angle and not steps:
        env_ring = [(float(x), float(y)) for x, y in env["polygon"]]
        blds, past = [], []
        for b in given_blds:
            ring_b = lot_rect(box["x"] + b["dx"], (box["y"] + box["d"] - b["d"]) if b["at"] == "rear" else box["y"] + b["dy"], b["w"], b["d"])
            # past the envelope by more than the plate grid's half metre, not by the rounding of an equivalent rectangle
            if any(not boundary.point_in((x + (PLATE_GRID_M if x < ring_b[1][0] - b["w"] / 2 else -PLATE_GRID_M), y + (PLATE_GRID_M if y < ring_b[2][1] - b["d"] / 2 else -PLATE_GRID_M)), env_ring) for x, y in ring_b):
                past.append(b["name"])
            blds.append({"key": b["key"], "name": b["name"], "footprint": [[round(x, 2), round(y, 2)] for x, y in ring_b], "width_m": round(b["w"], 2), "depth_m": round(b["d"], 2),
                         "base_z": 0.0, "storeys": b["storeys"], "height_m": round(b["height_m"], 2), "plate_area_m2": round(b["w"] * b["d"], 1), "gfa_m2": round(b["w"] * b["d"] * b["storeys"], 1)})
        total = sum(b["w"] * b["d"] * b["storeys"] for b in given_blds)
        # a CMHC catalogue design states its gross building area (`massing.gfa_m2`); its boxes run to the roof peak
        stated = (option.get("massing") or {}).get("gfa_m2")
        if isinstance(stated, (int, float)) and not isinstance(stated, bool) and stated > 0:
            total = float(stated)
            masses[-1]["gfa_from"] = "option.massing.gfa_m2"
        one = blds[0]
        masses[-1].update({"footprint": one["footprint"], "plate_width_m": one["width_m"], "plate_depth_m": one["depth_m"], "plate_area_m2": one["plate_area_m2"],
                           "storeys": one["storeys"], "height_m": one["height_m"], "floor_to_floor_m": round(one["height_m"] / one["storeys"], 2),
                           "level_z_m": [round(k * one["height_m"] / one["storeys"], 2) for k in range(one["storeys"])],
                           "gfa_m2": round(total, 1), "fsr": round((total + kept_m2) / area, 3) if area else None, "buildings": blds,
                           "label": (f"Proposed: {len(blds)} buildings" if len(blds) > 1 else f"Proposed: {one['storeys']} storeys") + (f", FSR {(total + kept_m2) / area:.2f}" if area else "")})
        masses[-1].pop("placement", None)
        masses[-1]["derived_from"].append("option.massing.buildings")
        if past:
            warnings.append(f"{' and '.join(past)} {'runs' if len(past) == 1 else 'run'} past what the setbacks leave on the lot as it is drawn: the form was read on the lot's equivalent rectangle, {W:g} × {D:g} m. Check it against the lot's own outline.")
        if len(blds) > 1:
            warnings.append(f"{len(blds)} buildings on the lot ({', '.join(b['name'].lower() for b in blds)}): more than one principal building needs the Director of Planning's approval. Each building has plans of its own.")
        # the ground the buildings cover (8 Dec 2026, an architects' panel: a two-building form's coverage and captions
        # read the first building only, whose outline is the mass's); one building covers its own outline, and the
        # committed massing.json files keep their keys
        masses[-1]["coverage_m2"] = round(sum(b["w"] * b["d"] for b in given_blds), 1)
    if masses and masses[-1].get("name") == "proposed":
        pmx = masses[-1]
        # the floor kept on the lot, which the mass's FSR counts, said on the mass so a screen can say it beside the FSR
        if kept_m2:
            pmx["kept_floor_m2"] = round(kept_m2, 1)
        # the floor area the option asked, where the mass draws another (the plate box too small for it, a tower plate's
        # least): the screens print the drawn figure and this beside it
        if gfa and isinstance(pmx.get("gfa_m2"), (int, float)) and not pmx.get("gfa_from") and abs(pmx["gfa_m2"] - gfa) > max(1.0, 0.005 * gfa):
            pmx["gfa_asked_m2"] = round(gfa, 1)
        if own_floor:
            pmx["fsr"] = None
            pmx["fsr_excluded"] = "Section 11"
            pmx["label"] = re.sub(r",? ?FSR [\d.]+", "", str(pmx.get("label") or ""))

    # Outright mass: what the schedule allows with no rezoning.
    max_fsr, max_h, used = _outright_params(results)
    # a laneway house's place holds no outright building of the district's (its own limits are the rear building's)
    if max_fsr and max_h and not rear_bldg:
        o_storeys = max(1, int(math.floor(max_h / f2f)))
        # a CD-1 by-law can fix the site area its FSR is computed on (the check records it in its values)
        fixed = next((r["values"]["site_area_m2"] for r in results if r.get("check") == "district_outright_fsr"
                      and r["status"] != "not_applicable" and (r.get("values") or {}).get("fsr_site_area_fixed")), None)
        o_gfa = max_fsr * (fixed or area)
        # a building kept on the lot uses part of the outright floor area (checks.kept_floor): the new building gets the rest
        o_gfa = max(0.0, o_gfa - kept_m2)
        o_plate = min(o_gfa / o_storeys, plate_cap)
        o_ring, o_w, o_d = footprint(o_plate, o_storeys)
        masses.append({
            "name": "outright", "label": (f"{_tested}, tested, not in force: FSR {max_fsr}, {max_h} m" if _tested else f"Outright: FSR {max_fsr}, {max_h} m"),
            "footprint": o_ring, "plate_width_m": round(o_w, 2), "plate_depth_m": round(o_d, 2), "at_street_corner": "right" if at_right else "left",
            "base_z": 0.0, "height_m": round(min(o_storeys * f2f, max_h), 2), "storeys": o_storeys, "floor_to_floor_m": f2f,
            "plate_area_m2": round(o_plate, 1), "gfa_m2": round(o_plate * o_storeys, 1), "fsr": round((o_plate * o_storeys + kept_m2) / area, 3),
            "derived_from": used + ["option.setbacks_m", "option.floor_to_floor_m"] + (["site.front_face"] if oriented else []) + (["site.kept_floor (the kept building's floor)"] if kept_m2 else []),
        })
        if kept_m2:
            masses[-1]["kept_floor_m2"] = round(kept_m2, 1)
        if turn:
            masses[-1].update({"angle_deg": turn, "plate_origin": [round(o_ring[0][0], 2), round(o_ring[0][1], 2)], "footprint": _turn(o_ring, turn)})

    # Policy benchmark, if a rezoning policy fired and the option proposes a rezoning (25 Nov 2026: the staff benchmark
    # band was drawn over a C-2A scheme that proposed none)
    from .checks import proposes_rezoning
    bench = None
    irp = _find(results, "cov.irp.social_housing_rezoning")
    if irp and irp["status"] in ("pass", "conditional") and proposes_rezoning(option):
        v = irp["values"]
        bench = {"height_m": v.get("benchmark_height_m"), "fsr": v.get("benchmark_fsr"), "rule_id": irp["rule_id"], "source": irp.get("source", {})}

    # Trees: what the plan must leave room for.
    trees = _find(results, "cov.trees.replacement")
    tree_note = None
    if trees and trees["status"] != "not_applicable":
        v = trees["values"]
        tree_note = {"required": v.get("schedule_c_required"), "after": v.get("trees_after"), "shortfall": v.get("shortfall"),
                     "retained_barriers": v.get("protection_barriers", []), "rule_id": trees["rule_id"]}

    return {
        "units": "m", "origin": "front-left lot corner; x along frontage, y into the lot, z up",
        "site_id": site.get("id"), "option_id": option.get("id"), "as_of": ledger["run"]["as_of"], "stamp": ledger["run"]["stamp"]["stamp"],
        "lot": lot, "envelope": env, "masses": masses, "policy_benchmark": bench, "trees": tree_note, "warnings": warnings,
        # the district's outright height, beside the masses (the outright mass is drawn at its whole storeys, often under
        # it); FIG 02 names both. Kept off the mass record so the committed massing.json files still compare.
        "outright_height_limit_m": max_h if any(x["name"] == "outright" for x in masses) else None,
    }


# ---------------------------------------------------------------- SVG

# The drawing tones of the UI's figures (DESIGN.md): drawing ink and muted on white paper, envelope
# blue for the proposed mass, lane grey for the outright one, red for the setback envelope, amber for
# the staff benchmark. The SVG is the same drawing in the memo, the UI and the committed run folders.
DRAWING_COLOURS = {
    "paper": "#ffffff", "ink": "#1f2933", "muted": "#5f6672", "lot": "#f4f4f2",
    "envelope": "#c81e1e", "proposed": "#3c8cdc", "proposed_line": "#2a6fb8",
    "outright": "#bdbdbd", "outright_line": "#8e8e8e", "benchmark": "#c77d14",
}


_MONTHS = ("Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec")


def date_words(iso: Any) -> str:
    """A date as a reader writes it, "23 Oct 2026", on a drawing's foot line (24 Nov 2026: the foot read the ISO date,
    machine text, as the page's dates did before 20 Nov). The page's twin is dateWords in memo/memo.js. Pure."""
    s = str(iso or "")
    try:
        y, mo, d = int(s[0:4]), int(s[5:7]), int(s[8:10])
        return f"{d} {_MONTHS[mo - 1]} {y}"
    except (ValueError, IndexError):
        return s


def svg(m: dict[str, Any]) -> str:
    """Plan (left) and section (right) of the masses, to scale, with the numbers printed."""
    W, D = m["lot"]["frontage_m"], m["lot"]["depth_m"]
    bb = m["lot"].get("bbox") or [0, 0, W, D]    # a polygon lot can run past the equivalent rectangle
    bw, bd = bb[2] - bb[0], bb[3] - bb[1]
    masses = {x["name"]: x for x in m["masses"]}
    hmax = max(x["height_m"] for x in m["masses"])
    if m.get("policy_benchmark") and m["policy_benchmark"].get("height_m"):
        hmax = max(hmax, m["policy_benchmark"]["height_m"][1])
    pad, gap = 48, 60
    scale = min(420 / bw, 320 / bd, 260 / max(hmax, 1))
    scale = max(scale, 3.0)
    plan_w, plan_h = bw * scale, bd * scale
    sec_w, sec_h = W * scale, hmax * scale
    width = pad + plan_w + gap + sec_w + pad
    lines = []
    for x in m["masses"]:
        fsr_w = f'FSR {x["fsr"]:.2f}' if x.get("fsr") is not None else f"not counted in the lot's FSR, {x.get('fsr_excluded') or 'by the by-law'}"
        lines.append(f'{x["label"]}: plate {x["plate_area_m2"]:,.0f} m² × {x["storeys"]} = {x["gfa_m2"]:,.0f} m² ({fsr_w}), {x["height_m"]} m high')
    if m.get("trees"):
        t = m["trees"]
        lines.append(f'Trees: Schedule C requires {t["required"]}, plan leaves {t["after"]} (shortfall {t["shortfall"]}); keep 1.0 m from side lines, 1.5 m from the building, 2.5 m apart')
    lines.append(f'Rules as of {date_words(m["as_of"])} · drawn from the rules, not a survey')
    height = pad + 24 + max(plan_h, sec_h) + 40 + len(lines) * 16 + 16
    ox, oy = pad, pad + 24
    sx, sy = pad + plan_w + gap, pad + 24 + max(plan_h, sec_h)  # section baseline

    def P(pts, fill, stroke, dash="", op=1.0):
        # the street at the bottom, as on every other sheet (23 Nov 2026: this drawing alone had it at the top, so the
        # lot read mirrored against the site plan)
        d = " ".join(f"{ox + (x - bb[0]) * scale:.1f},{oy + (bb[3] - y) * scale:.1f}" for x, y in pts)
        return f'<polygon points="{d}" fill="{fill}" stroke="{stroke}" stroke-width="1.5" stroke-dasharray="{dash}" fill-opacity="{op}"/>'

    C = DRAWING_COLOURS
    out = [f'<svg xmlns="http://www.w3.org/2000/svg" width="{width:.0f}" height="{height:.0f}" viewBox="0 0 {width:.0f} {height:.0f}" font-family="IBM Plex Sans, Helvetica, Arial, sans-serif" font-size="12" fill="{C["ink"]}">',
           f'<rect width="100%" height="100%" fill="{C["paper"]}"/>',
           f'<text x="{ox}" y="{pad - 4}" font-size="14" font-weight="600">Plan · {m["site_id"]} · {"the lot polygon, " + format(bw, ".1f") + " × " + format(bd, ".1f") + " m across" if m["lot"].get("bbox") else str(m["lot"]["frontage_m"]) + " × " + str(m["lot"]["depth_m"]) + " m"}, {m["lot"]["area_m2"]:,.0f} m² recorded</text>',
           P(m["lot"]["polygon"], C["lot"], C["ink"]),
           P(m["envelope"]["polygon"], "none", C["envelope"], dash="6 4")]
    if "outright" in masses:
        out.append(P(masses["outright"]["footprint"], C["outright"], C["outright_line"], op=0.9))
    if "proposed" in masses:
        out.append(P(masses["proposed"]["footprint"], C["proposed"], C["proposed_line"], op=0.5))
    out.append(f'<text x="{ox}" y="{oy + plan_h + 16}" fill="{C["muted"]}">street side at the bottom · dashed = setback envelope{", plate box" if m["envelope"].get("box") and m["lot"].get("bbox") else ""} {m["envelope"]["width_m"]} × {m["envelope"]["depth_m"]} m</text>')

    # Section
    out.append(f'<text x="{sx}" y="{pad - 4}" font-size="14" font-weight="600">Section across the frontage · heights in m</text>')
    out.append(f'<line x1="{sx}" y1="{sy}" x2="{sx + sec_w}" y2="{sy}" stroke="{C["ink"]}" stroke-width="1.5"/>')
    env_x0 = ((m["envelope"].get("box") or {}).get("x", m["envelope"]["setbacks_m"].get("side", 0)) - bb[0]) * scale
    env_w = m["envelope"]["width_m"] * scale
    if "outright" in masses:
        o = masses["outright"]
        out.append(f'<rect x="{sx + env_x0:.1f}" y="{sy - o["height_m"] * scale:.1f}" width="{env_w:.1f}" height="{o["height_m"] * scale:.1f}" fill="{C["outright"]}" stroke="{C["outright_line"]}" stroke-width="1.5"/>')
        out.append(f'<text x="{sx + env_x0 + 6:.1f}" y="{sy - 6:.1f}" fill="{C["ink"]}">{o["label"]} · {o["storeys"]} storeys (grey)</text>')
    if "proposed" in masses:
        p = masses["proposed"]
        out.append(f'<rect x="{sx + env_x0:.1f}" y="{sy - p["height_m"] * scale:.1f}" width="{env_w:.1f}" height="{p["height_m"] * scale:.1f}" fill="{C["proposed"]}" fill-opacity="0.45" stroke="{C["proposed_line"]}" stroke-width="1.5"/>')
        for k in range(1, p["storeys"]):
            yk = sy - k * p["floor_to_floor_m"] * scale
            out.append(f'<line x1="{sx + env_x0:.1f}" y1="{yk:.1f}" x2="{sx + env_x0 + env_w:.1f}" y2="{yk:.1f}" stroke="{C["proposed_line"]}" stroke-width="0.6" stroke-opacity="0.6"/>')
        out.append(f'<text x="{sx + env_x0 + 6:.1f}" y="{sy - p["height_m"] * scale - 6:.1f}" fill="{C["proposed_line"]}" font-weight="600">{p["label"]} · {p["height_m"]} m</text>')
    b = m.get("policy_benchmark")
    if b and b.get("height_m"):
        lo, hi = b["height_m"]
        for hv, lab, dy in ((lo, f"staff benchmark {lo} m", 12), (hi, f"staff benchmark {hi} m", -3)):
            yv = sy - hv * scale
            out.append(f'<line x1="{sx}" y1="{yv:.1f}" x2="{sx + sec_w}" y2="{yv:.1f}" stroke="{C["benchmark"]}" stroke-width="1" stroke-dasharray="4 3"/>')
            out.append(f'<text x="{sx + sec_w - 4:.1f}" y="{yv + dy:.1f}" fill="{C["benchmark"]}" text-anchor="end" font-size="11">{lab}</text>')

    # Footer: the numbers and the stamp
    fy = pad + 24 + max(plan_h, sec_h) + 40
    for i, ln in enumerate(lines):
        out.append(f'<text x="{ox}" y="{fy + i * 16}" fill="{C["ink"]}">{_esc(ln)}</text>')
    out.append("</svg>")
    return "\n".join(out)


def _esc(s: str) -> str:
    return s.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")


def write(m: dict[str, Any], out_dir: Path) -> tuple[Path, Path]:
    out_dir.mkdir(parents=True, exist_ok=True)
    pj = out_dir / "massing.json"
    ps = out_dir / "massing.svg"
    pj.write_text(json.dumps(m, indent=2, ensure_ascii=False), encoding="utf-8")
    ps.write_text(svg(m), encoding="utf-8")
    return pj, ps
