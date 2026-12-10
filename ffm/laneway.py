"""A laneway house behind a house kept (9 Dec 2026, Kai on 856 Keefer St, an RT-3 lot 7.6 x 37.3 m with a lane: "I tried
to test a laneway house in this example and it wont let me ... it should be allowed in this case").

Before this, an owner who chose "Keep the house and add a laneway house" had the house kept and the new building looked
for inside the house's own yards, 3 m clear of it: on a narrow lot nothing was left, and step 3 said the setbacks leave no
plate. A laneway house does not stand there. It is a second principal building behind the house, by the lane, and the
schedules that allow one hold it to its own, lower limits in the rear yard (RT-3: s.2.2.2, the Director of Planning may
permit more than 1 principal building on a site; s.3.1.2.13, a building closer to the rear property line than the rear
yard at most 8.5 m and 2 storeys, the upper a partial storey; s.3.1.1.1(a), FSR 0.75 for the site with both buildings;
s.3.1.2.20, site coverage up to 50%). The district's height rule carries those figures as `rear_building`.

Here: where it stands (`place`: between the side yards, behind the house kept and KEPT_GAP_M clear of it, REAR_LANE_M
off the rear lot line, shortened to the site coverage left), the building the limits give it (`design`, limits.design
read on that place under the rear building's height and the floor area the FSR leaves after the house), and what the run
says of it (`read_into`, `open_items`). The placement and the two distances are placeholders, said wherever they are
used: the schedule sets no rear yard for a rear building, and the space between the buildings is the City's to say.

Pure standard library. Twin of nothing on the page: architect.js shows what `design` returns."""

from __future__ import annotations

import math
from datetime import date
from typing import Any

from . import boundary

INTENTS = ("laneway", "both")       # site.intent: "Keep the house and add a laneway house", "Divide the house and add one"
# where the laneway house stands from the rear lot line (the lane): a placeholder, the schedule sets no rear yard for a
# rear building (RT-3 s.3.1.2.19: the Director of Planning varies it where there is more than 1 principal building)
REAR_LANE_M = 0.9
LANE_MIN_M = 4.0        # the narrowest or shallowest laneway house drawn: under it the place holds no building
REAR_WORDS = "the laneway house"


def wanted(site: dict | None) -> bool:
    """Whether the owner means to add a laneway house to a house kept."""
    site = site or {}
    return str(site.get("intent") or "") in INTENTS and site.get("keep_existing_buildings") is True


def rear_setbacks(site: dict | None, option: dict | None) -> dict | None:
    """The laneway house's own yards where the option is one (`option.rear_building.setbacks_m`, written by `design`) and
    the owner wants one: massing.build lays the plate from them in place of the option's setbacks (the house's). None
    otherwise."""
    rb = (option or {}).get("rear_building")
    sb = rb.get("setbacks_m") if isinstance(rb, dict) else None
    if not wanted(site) or not isinstance(sb, dict):
        return None
    out = {k: float(v) for k, v in sb.items() if _num(v) is not None}
    return out if "front" in out else None


def rear_params(rules: list, on: date, district: str | None) -> tuple[str, dict] | None:
    """The laneway house's figures for the district, with the rule's id: the by-law's own regulations for one where the
    district schedule hands it there (R1-1 s.2.2.4: Section 11, s.11.3.8, check `district_outright_laneway_house`;
    marked `regulated: "section_11"`), else the district height rule's rear building figures (`rear_building`, RT-3);
    None where the rules hold neither for the district."""
    from .suggest import _district_rule
    s11 = _district_rule(rules, on, "district_outright_laneway_house", district or "")
    if s11 and isinstance(s11[1], dict):
        return s11[0], {**s11[1], "regulated": "section_11"}
    r = _district_rule(rules, on, "district_outright_height", district or "")
    if not r:
        return None
    rb = (r[1] or {}).get("rear_building")
    return (r[0], rb) if isinstance(rb, dict) else None


def _num(v: Any) -> float | None:
    return float(v) if isinstance(v, (int, float)) and not isinstance(v, bool) and v == v else None


def place(site: dict, sb: dict, coverage: float | None = None, gap_m: float | None = None, rear_m: float | None = None,
          side_m: float | None = None) -> dict[str, Any] | None:
    """Where the laneway house stands, in the lot's frame as massing.build draws it (x across the frontage from the left,
    y back from the front lot line): between the side yards (`side_m` where the by-law sets the laneway house's own,
    Section 11's 1.2 m); from the back of the house kept plus `gap_m` (the by-law's, Section 11's 4.9 m; else KEPT_GAP_M,
    a placeholder; no outline of it on file: from the house's rear yard line); to `rear_m` off the rear lot line
    (setbacks_m.lane where one is set, else the by-law's, else REAR_LANE_M, a placeholder). Where the schedule caps the
    site coverage with two buildings (`coverage`, a share of the site area) and the house's footprint is known, the place
    is shortened from the house's side to the coverage left, so the laneway house stays by the lane. An outbuilding the
    laneway house replaces (boundary.laneway_replaces: a garage by the lane) is not in its way. None where the lot has no
    frontage and depth.

    {"w", "d", "area", "x", "y", "setbacks_m" (the yards that leave this place: massing.build lays the plate box from
    them), "fits", "behind" ("house" | "rear_yard"), "gap_m", "gap_given", "house_back_m", "lane_m", "lane_given",
    "replaces", "coverage": {...} | None, "words"}"""
    from .checks import kept_floor, lot_as_fronted, lot_edge_roles
    from .massing import KEPT_GAP_M, kept_on_lot
    W, D = lot_as_fronted(site)
    if not W or not D:
        return None
    sb = {k: float(v) for k, v in (sb or {}).items() if _num(v) is not None}
    if side_m is not None:
        sb["side"] = float(side_m)
    y = boundary.side_yards({"front": 0.0, "rear": 0.0, "side": 0.0, **sb}, lot_edge_roles(site))
    left, right = float(y["left"]), float(y["right"])
    lane_given = sb.get("lane") is not None or rear_m is not None
    lane_m = float(sb["lane"]) if sb.get("lane") is not None else (float(rear_m) if rear_m is not None else REAR_LANE_M)
    gap_given = gap_m is not None
    gap = float(gap_m) if gap_given else KEPT_GAP_M
    kept = kept_on_lot(site)
    back = None
    if kept:
        back = max(boundary.bbox(b["ring"])[3] for b in kept)
        front, behind = back + gap, "house"
    else:
        front, behind = D - float(y["rear"]), "rear_yard"
    w = max(0.0, W - left - right)
    d = max(0.0, D - lane_m - front)
    x0 = left
    setbacks = {**{k: v for k, v in sb.items() if k in ("side", "exterior_side")}, "front": round(front, 2), "rear": round(lane_m, 2), "lane": round(lane_m, 2)}
    if "side" not in setbacks:
        setbacks["side"] = round(min(left, right), 2)
    # on a lot with its outline on file, the place is the rectangle massing.build will find inside it (its sides may lean,
    # its depth differ from the equivalent rectangle's), so the floor sized here is the floor drawn; `off` is the front
    # setback less the place's front edge (the lot's front line is not always at y = 0)
    off = 0.0
    bx = _ring_box(site, setbacks)
    if bx:
        off = setbacks["front"] - bx["y"]
        x0, front, w, d = bx["x"], bx["y"], bx["w"], bx["d"]
    cov = None
    area = _num(site.get("site_area_m2")) or W * D
    if coverage and area:
        k = kept_floor(site) or {}
        kept_fp = _num(k.get("footprint_m2")) or 0.0
        room = coverage * area - kept_fp
        cov = {"max": coverage, "room_m2": round(max(0.0, room), 1), "kept_footprint_m2": round(kept_fp, 1), "cut": False}
        if w > 0 and room > 0 and w * d > room + 0.5 and room / w >= LANE_MIN_M:
            front += d - room / w       # shortened from the house's side: the laneway house stays by the lane
            d = room / w
            setbacks["front"] = round(front + off, 2)
            cov["cut"] = True
        elif w > 0 and w * d > room + 0.5:
            cov["over"] = True
    fits = w >= LANE_MIN_M and d >= LANE_MIN_M
    words = (f"behind the house kept, {gap:g} m clear of it," if behind == "house" else "in the rear yard (no outline of the house is on file),")
    words += f" {lane_m:g} m off the rear lot line" + ("" if lane_given else " (a placeholder)") + f", between the side yards: {w:.1f} × {d:.1f} m"
    if cov and cov.get("cut"):
        words += f", shortened to the {cov['room_m2']:,.0f} m² of site coverage the house leaves"
    gone = boundary.laneway_replaces(site)
    replaces = [round(float(b.get("footprint_m2") or 0), 1) for b in gone]
    if replaces:
        words += "; " + " and ".join(f"the {m2:,.0f} m² outbuilding" for m2 in replaces) + " on the lot taken down for it"
    return {"w": round(w, 2), "d": round(d, 2), "area": math.floor(w * d * 10) / 10, "x": round(x0, 2), "y": round(front, 2), "front_offset": round(off, 2),
            "setbacks_m": setbacks, "fits": fits, "behind": behind, "gap_m": round(front - back, 2) if back is not None else None, "gap_given": gap_given,
            "house_back_m": round(back, 2) if back is not None else None, "lane_m": lane_m, "lane_given": lane_given,
            "replaces": replaces, "coverage": cov, "words": words}


def _ring_box(site: dict, setbacks: dict) -> dict | None:
    """The plate box massing.build finds for these setbacks on a lot whose outline is on file (boundary.inset, then the
    largest rectangle), or None on a plain rectangle."""
    lr = boundary.lot_ring(site)
    if not lr:
        return None
    o = boundary.oriented_ring(site)
    ring = o["ring"] if o else lr["ring"]
    env = boundary.inset(ring, setbacks, boundary.edge_roles(site))
    if not env:
        return None
    from .massing import PLATE_GRID_M
    bx = boundary.largest_rect(env, PLATE_GRID_M)
    return bx if bx and bx.get("w") and bx.get("d") else None


def _cell_row(figure: str, cell: dict) -> dict:
    return {"figure": figure, "kind": "maximum", "same": cell, "by_tenure": None, "cite": None, "note": None}


def design(site: dict, lot: dict | None, sheet_: dict, run: dict, d: dict | None, rules: list, on: date) -> dict[str, Any] | None:
    """The laneway house the limits give, as limits.design gives a building (the same keys, so the page shows it as it
    shows any): read on its place behind the house, under the rear building's height and storeys, with the floor area
    the FSR leaves after the house kept and, where the upper storey must be a partial one, at most the ground floor and
    that share of it. The yards stay the house's, as step 2 sets them; the option carries the laneway house's own as
    `rear_building.setbacks_m`, which massing.build lays the plate from. None where no laneway house is wanted.

    Nothing is refused: where the house kept already uses the floor area the FSR allows, the laneway house is still
    drawn, at its place's floor, and `over` says so with the relaxation to ask for."""
    if not wanted(site):
        return None
    from . import limits
    from .checks import kept_floor
    from .rules_loader import district_of
    from .suggest import _district_rule
    d = dict(d) if isinstance(d, dict) else {}
    base = limits.design(site, lot, sheet_, run, d)       # the house's yards and limits, as 02 shows them
    district = district_of(site) or ""
    rp = rear_params(rules, on, district)
    if not rp:
        return None         # the rules hold no rear building's clauses here: the open item says nothing of it is tested
    rid, rb = rp
    # Section 11's own laneway house (R1-1 s.2.2.4): its floor area is its own (a share of the site, capped), not the
    # site's FSR less the house, and the schedule's tenures, yards and FSR do not apply to it (9 Dec 2026)
    s11 = rb.get("regulated") == "section_11"
    rows0 = {r["figure"]: r for r in (sheet_ or {}).get("rows") or []}
    if not s11 and limits.cell(rows0.get("Floor space ratio"), base.get("tenure") or "social_housing").get("status") == "fail":
        return None         # the tenure is not permitted in the district: limits.design says so
    fsr_p = (_district_rule(rules, on, "district_outright_fsr", district) or (None, {}))[1] or {}
    sb = dict(base.get("setbacks_m") or {})
    if s11:
        pl = place(site, sb, _num(rb.get("max_site_coverage")), gap_m=_num(rb.get("house_gap_m")),
                   rear_m=_num(rb.get("rear_m")), side_m=_num(rb.get("side_m")))
    else:
        pl = place(site, sb, _num(rb.get("max_site_coverage")))
    area = _num(site.get("site_area_m2")) or 0.0
    k = kept_floor(site) or {}
    kept_m2 = _num(k.get("floor_m2")) or 0.0
    if s11:
        fsr_all = None
        caps = [x for x in ((_num(rb.get("floor_area_share")) or 0) * area or None, _num(rb.get("floor_area_max_m2"))) if x]
        room = min(caps) if caps else None
    else:
        fsr_all = _num(fsr_p.get("max_fsr_conditional")) or _num(fsr_p.get("max_fsr"))
        room = (fsr_all * area - kept_m2) if (fsr_all and area) else None
    lim = base.get("limit") or {}
    h_max = _num(rb.get("max_height_m")) or _num(lim.get("height_m"))
    st_max = int(rb["max_storeys"]) if _num(rb.get("max_storeys")) else (int(lim["storeys"]) if _num(lim.get("storeys")) else None)
    share = _num(rb.get("upper_partial_share"))
    info = {"rule_id": rid, "clause": rb.get("clause"), "reading": rb.get("reading"), "permitted_by": rb.get("permitted_by"),
            "approval": rb.get("approval"), "height_m": h_max, "storeys": st_max, "upper_partial_share": share,
            "fsr": fsr_all, "fsr_clause": rb.get("fsr_clause"), "room_m2": round(room, 1) if room is not None else None,
            "kept_m2": round(kept_m2, 1) if kept_m2 else None, "kept_words": k.get("words"), "kept_basis": k.get("basis"),
            "relaxation": rb.get("retained_house_relaxation"), "yards_varied_by": rb.get("yards_varied_by"),
            "in_rules": bool(rp), "place": pl, "regulated": rb.get("regulated") or "schedule"}
    if s11:
        rooms = rb.get("rooms") or {}
        info.update({"floor_area_m2": info["room_m2"], "floor_area_clause": rb.get("floor_area_clause"),
                     "floor_area_words": (f"the lesser of {_num(rb.get('floor_area_share')):g} × the {area:,.0f} m² site and "
                                          f"{_num(rb.get('floor_area_max_m2')):g} m² ({rb.get('floor_area_clause') or 'Section 11'})")
                                         if _num(rb.get("floor_area_share")) and _num(rb.get("floor_area_max_m2")) else None,
                     "fsr_excluded": rb.get("fsr_excluded"), "parking_words": rb.get("parking_words"),
                     "basement_words": rb.get("basement_words"), "schedule_not_applied": rb.get("schedule_not_applied"),
                     "rooms": {"main_m2": _num(rooms.get("main_m2")), "bedroom_m2": _num(rooms.get("bedroom_m2")),
                               "min_dimension_m": _num(rooms.get("min_dimension_m")), "clause": rooms.get("clause")},
                     "distances": {"house_m": _num(rb.get("house_gap_m")), "rear_m": _num(rb.get("rear_m")),
                                   "side_m": _num(rb.get("side_m")), "clause": rb.get("distances_clause")},
                     "coverage_clause": rb.get("coverage_clause")})
    if not pl or not pl["fits"]:
        why = (f"the place behind the house is {pl['w']:.1f} × {pl['d']:.1f} m, under the {LANE_MIN_M:g} m a laneway house is drawn at" if pl
               else "the lot has no frontage and depth to place it on")
        return {**base, "storeys": None, "reason": "no_plate", "laneway": info, "massing": None, "option": None,
                "words": f"no laneway house fits: {why}"}
    over: list[str] = []
    room_cap = None
    if room is not None and room > 0:
        room_cap = room
    elif room is not None and not s11:
        guess = k.get("basis") == "footprint"
        over.append(f"the house kept counts {'about ' if guess else ''}{kept_m2:,.0f} m² of floor"
                    + (" (the City's footprint on file × its storeys, a rough figure)" if guess else "")
                    + f", more than the {fsr_all * area:,.0f} m² FSR {fsr_all:g} allows the site ({rb.get('fsr_clause') or 'the schedule'}): "
                    + ("enter the house's own floor area at 01, or " if guess else "")
                    + "ask for the Director of Planning's relaxation for a house kept"
                    + (f" ({rb['retained_house_relaxation']})" if rb.get("retained_house_relaxation") else ""))
    asked = _num(d.get("storeys"))
    upper = (st_max - 1) + share if (share and st_max and st_max >= 2 and asked != 1) else None     # the floors a ground floor carries
    partial = pl["area"] * upper if upper else None
    governs_partial = partial is not None and (room_cap is None or partial <= room_cap)
    cap = partial if governs_partial else room_cap
    # where the FSR leaves less than the place holds with its upper storey a partial one, the ground floor is made smaller,
    # from the house's side, so the laneway house stays by the lane and its upper storey stays a partial one (a ground
    # floor of the whole place and a sliver over it, or two even storeys, would each break s.3.1.2.13)
    if upper and not governs_partial and room_cap is not None:
        d_new = max(min(pl["d"], LANE_MIN_M), room_cap / upper / pl["w"])
        if d_new < pl["d"] - 0.05:
            y_new = round(pl["y"] + pl["d"] - d_new, 2)
            pl = {**pl, "d": round(d_new, 2), "area": math.floor(pl["w"] * d_new * 10) / 10, "y": y_new, "fsr_cut": True,
                  "setbacks_m": {**pl["setbacks_m"], "front": round(y_new + pl.get("front_offset", 0.0), 2)},
                  "words": pl["words"] + f"; its ground floor {pl['w']:.1f} × {d_new:.1f} m, the floor area the FSR leaves"}
            info["place"] = pl
    # Section 11 sets no partial storey: where its floor area is less than the place holds over the storeys, the ground
    # floor is made smaller from the house's side, so the floors share the floor area evenly and the laneway house stays
    # by the lane (a ground floor of the whole place and a sliver over it is no house)
    if s11 and room_cap is not None:
        n = int(asked) if asked is not None and asked >= 1 and int(asked) == asked and (not st_max or asked <= st_max) else (st_max or 1)
        d_new = max(LANE_MIN_M, room_cap / n / pl["w"]) if pl["w"] else pl["d"]
        if d_new < pl["d"] - 0.05:
            y_new = round(pl["y"] + pl["d"] - d_new, 2)
            pl = {**pl, "d": round(d_new, 2), "area": math.floor(pl["w"] * d_new * 10) / 10, "y": y_new, "fsr_cut": True,
                  "gap_m": round(pl["gap_m"] + pl["d"] - d_new, 2) if pl.get("gap_m") is not None else None,
                  "setbacks_m": {**pl["setbacks_m"], "front": round(y_new + pl.get("front_offset", 0.0), 2)},
                  "words": pl["words"] + f"; its ground floor {pl['w']:.1f} × {d_new:.1f} m, the floor area Section 11 allows over {n} storey{'s' if n != 1 else ''}"}
            info["place"] = pl
    plate_m2 = pl["area"]
    fsr_text = f"{fsr_all:g}" if fsr_all else None
    rows = [_cell_row("Building height", {"text": f"{h_max:g} m" + (f" and {st_max} storeys" if st_max else ""), "value": h_max, "storeys": st_max}),
            _cell_row("Floor space ratio", {"text": fsr_text or ("allowable in zoned FSR" if s11 else "none in the rules"), "value": fsr_all, "status": "pass"}),
            _cell_row("Floor area", {"text": f"{math.floor(cap):,} m²" if cap is not None else "none", "value": cap})]
    sheet2 = {**(sheet_ or {}), "rows": rows}
    lot2 = {**(lot or {}), "plate": {"width_m": pl["w"], "depth_m": pl["d"], "area_m2": plate_m2, "setbacks_m": pl["setbacks_m"]}}
    d2 = {k2: v for k2, v in d.items() if k2 != "setbacks_m"}
    r = limits.design(site, lot2, sheet2, run, d2)
    if not r.get("storeys"):
        return {**r, "yards": base.get("yards"), "setbacks_m": sb, "laneway": info}
    words = r.get("words") or ""
    n, g = int(r["storeys"]), float(r["gfa_m2"])
    if upper and n >= 2 and r.get("governs") == "fsr":
        top = g - plate_m2 * (n - 1)
        r["governs"] = "partial" if governs_partial else "fsr"
        why = (f"the upper storey a partial storey of at most {share:.0%} of the one below ({rb.get('clause') or 'the schedule'})" if governs_partial else
               f"FSR {fsr_text} for the site with the house kept ({rb.get('fsr_clause') or 'the schedule'}) leaves {_m2w(room_cap)}, "
               f"the upper storey kept a partial one ({rb.get('clause') or 'the schedule'})")
        words = f"{why}: a ground floor of {_m2w(plate_m2)} and {_m2w(top)} over it, {_m2w(g)} in all"
    elif s11:
        s_ = f"{n} storey{'s' if n != 1 else ''}"
        fa = info.get("floor_area_words") or f"{_m2w(room_cap)}"
        words = (f"Section 11's floor area governs, {fa}: {_m2w(g)} over {s_}"
                 + (f" of {_m2w(g / n)}" if n > 1 else "") if r.get("governs") == "fsr" or pl.get("fsr_cut")
                 else f"{s_} of the {_m2w(plate_m2)} place, {_m2w(g)}; Section 11 allows {_m2w(room_cap)}" if room_cap is not None
                 else words)
    elif r.get("governs") == "fsr" and kept_m2:
        words = words.replace(f"FSR {fsr_text} governs", f"FSR {fsr_text} for the site with the house kept governs", 1)
    out = {**r, "yards": base.get("yards"), "setbacks_m": sb, "over": list(r.get("over") or []) + over, "words": words, "laneway": info}
    # the run's FSR is the site's with both buildings (checks.fsr adds the kept floor); the figure here is the laneway house's.
    # Under Section 11 the laneway house's floor is left out of the site's (R1-1 s.4.1.2(a)), so there is none to give
    out["fsr"] = None if s11 else (round((g + kept_m2) / area, 2) if area else None)
    if s11 and g > (room_cap or 0) + 0.5 and room_cap is not None:
        out["over"].append(f"{_m2w(g)} is over the {_m2w(room_cap)} Section 11 allows ({rb.get('floor_area_clause') or 'Section 11'})")
    if r.get("option"):
        opt = dict(r["option"])
        opt["name"] = "A laneway house"
        if sb:
            opt["setbacks_m"] = dict(sb)
        opt["rear_building"] = {"kind": "laneway_house", "setbacks_m": dict(pl["setbacks_m"]), "width_m": pl["w"], "depth_m": pl["d"]}
        if s11:
            opt["rear_building"].update({"regulated": "section_11", "gap_m": pl.get("gap_m"), "replaces_m2": pl.get("replaces") or []})
        out["option"] = opt
        # drawn as the run will draw it: the house's yards on the option, the laneway house in its own place
        out["massing"] = limits.massing_for(site, opt, run, h_max) or r.get("massing")
    for x in (out.get("massing") or {}).get("masses") or []:
        x["label"] = f"Laneway house: {x['storeys']} storeys, {x['gfa_m2']:,.0f} m²"
    return out


def _m2w(x: float | None) -> str:
    return f"{math.floor((x or 0) + 1e-6):,} m²"


def read_into(results: list[dict], rules: list, on: date, site: dict, option: dict) -> None:
    """The run's reading of a laneway house (engine.evaluate): the district height rule's result, where its rule holds a
    rear building clause and the option is one (`option.rear_building`), reads the option's height and storeys against
    the rear building's, and says the second principal building is a conditional approval. In place; nothing where no
    laneway house is wanted or the rules hold no clause for it."""
    rb_opt = (option or {}).get("rear_building")
    if not wanted(site) or not isinstance(rb_opt, dict):
        return
    from .rules_loader import district_of
    rp = rear_params(rules, on, district_of(site))
    if not rp:
        return
    rid, rb = rp
    if rb.get("regulated") == "section_11":
        # the laneway house is read by its own rule (checks.district_outright_laneway_house); the schedule's FSR, height
        # and yards are for the buildings the schedule regulates, and s.2.2.4 says they do not apply to a laneway house
        why = rb.get("schedule_not_applied") or "the schedule hands the laneway house to Section 11"
        for x in results:
            if (x.get("layer") == "A" and x.get("check") in ("district_outright_fsr", "district_outright_height", "district_setbacks")
                    and x.get("status") != "not_applicable" and not x.get("elsewhere")):
                x["status"] = "not_applicable"
                x["finding"] = (f"Not read for the laneway house ({why}); the laneway house is read against Section 11 instead. "
                                "The house kept is not read again.")
                x.pop("action", None)
        return
    r = next((x for x in results if x.get("rule_id") == rid and x.get("status") != "not_applicable"), None)
    if r is None:
        return
    h, st = _num(option.get("height_m")), _num(option.get("storeys"))
    hm, sm, clause = _num(rb.get("max_height_m")), _num(rb.get("max_storeys")), rb.get("clause") or "the schedule"
    over = []
    if h is not None and hm is not None and h > hm + 1e-9:
        over.append(f"{h:g} m is over the {hm:g} m")
    if st is not None and sm is not None and st > sm:
        over.append(f"{int(st)} storeys is over the {int(sm)}")
    lim = f"{hm:g} m and {int(sm)} storeys" if (hm is not None and sm) else (f"{hm:g} m" if hm is not None else "its own limit")
    share = _num(rb.get("upper_partial_share"))
    upper = f", the upper a partial storey of at most {share:.0%} of the one below" if share else ""
    vals = dict(r.get("values") or {})
    # the limit every table shows is the laneway house's own (9 Dec 2026, Kai: "building height should be within the
    # rules"; the table read 6.6 m against the house's 10.7 m and "needs an approval"): the house's stays beside it
    if hm is not None:
        vals["max_height_m_principal"] = vals.get("max_height_m_outright")
        vals["max_height_m_outright"] = hm
        if sm:
            vals["max_storeys_outright"] = int(sm)
    vals["rear_building"] = {"height_m": h, "storeys": int(st) if st else None, "max_height_m": hm,
                             "max_storeys": int(sm) if sm else None, "clause": clause, "over": over}
    r["values"] = vals
    # the second principal building's approval (s.2.2.2) is the use's, read by the use rule (checks.LANEWAY_USES); the
    # height is a limit the laneway house meets or does not
    if over:
        r["status"] = "fail"
        r["finding"] = (f"The laneway house stands behind the house kept, closer to the rear property line than the rear yard, where a building "
                        f"is held to {lim}{upper} ({clause}): " + " and ".join(over) + ".")
        r["action"] = f"Owner: lower the laneway house to {lim}{upper}, or ask the City whether the height can be varied."
    else:
        r["status"] = "pass"
        r["finding"] = (f"The laneway house, {h:g} m" + (f" and {int(st)} storeys" if st else "")
                        + f", is within the {lim}{upper} a building behind the house may have ({clause}).")
        r.pop("action", None)


def open_items(results: list[dict], site: dict, option: dict) -> list[dict]:
    """The memo's open item for a laneway house (engine.summarise): where the run read it (read_into), what is left to the
    City (the placeholders it stands on, the FSR with the house kept); where the rules hold no clause for it, that nothing
    about it is tested. [] where no laneway house is wanted."""
    if str((site or {}).get("intent") or "") not in INTENTS:
        return []
    read = next((r for r in results if isinstance((r.get("values") or {}).get("rear_building"), dict)), None)
    if read is None:
        return [{"rule_id": "coverage.laneway", "title": "A laneway house: not in the rules read here", "status": "uncertain",
                 "finding": "A laneway house is wanted. The rules read here hold no laneway house clauses for this district, so nothing about it is "
                            "tested: whether one is allowed beside the homes proposed, its floor area, its height or where it may stand on the lot.",
                 "action": "Owner: ask whether a laneway house is allowed on this lot with what is proposed, and its size limits, before any drawing is paid for."}]
    from .massing import KEPT_GAP_M
    rb = (option or {}).get("rear_building") or {}
    if (read.get("values") or {}).get("rear_building", {}).get("rules") == "section_11":
        gone = rb.get("replaces_m2") or []
        return [{"rule_id": "coverage.laneway", "title": "A laneway house behind the house", "status": "conditional",
                 "finding": "The laneway house is read here under Section 11's regulations for one (s.11.3.8): its floor area, height and storeys, the "
                            "site coverage with the house kept, and its distances from the house, the rear lot line and the side lot lines. The house kept "
                            "is not read again, and its floor area is an estimate unless one was entered. Its rooms are drawn as rough bubbles; the plans "
                            "must hold the main room and bedroom s.11.3.8.7 asks."
                            + (" " + " and ".join(f"The {m2:,.0f} m² outbuilding" for m2 in gone) + " on the lot is taken down for it." if gone else ""),
                 "action": "Owner: make an enquiry to the City about the laneway house with a sketch of it on the lot, before any drawing is paid for."}]
    sbr = rb.get("setbacks_m") or {}
    lane = _num(sbr.get("lane")) if sbr.get("lane") is not None else _num(sbr.get("rear"))
    placeholders = [f"{KEPT_GAP_M:g} m between the house and the laneway house"]
    if lane is not None and abs(lane - REAR_LANE_M) < 1e-9:
        placeholders.append(f"{REAR_LANE_M:g} m from the rear lot line")
    return [{"rule_id": "coverage.laneway", "title": "A laneway house behind the house", "status": "conditional",
             "finding": "A laneway house is read here as a second principal building behind the house kept, its height and storeys under the "
                        "schedule's limits for a building in the rear yard (the height rule reads them). Where it stands uses placeholders the schedule does not set: "
                        + " and ".join(placeholders) + ". The floor space ratio counts the house kept with it.",
             "action": "Owner: ask the City how far apart the two buildings and how far from the lane the laneway house must be, and how the house's "
                       "floor counts, before any drawing is paid for."}]
