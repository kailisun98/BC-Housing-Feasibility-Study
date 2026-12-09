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
    """The district height rule's rear building figures (`rear_building`), with the rule's id; None where the rules hold
    none for the district."""
    from .suggest import _district_rule
    r = _district_rule(rules, on, "district_outright_height", district or "")
    if not r:
        return None
    rb = (r[1] or {}).get("rear_building")
    return (r[0], rb) if isinstance(rb, dict) else None


def _num(v: Any) -> float | None:
    return float(v) if isinstance(v, (int, float)) and not isinstance(v, bool) and v == v else None


def place(site: dict, sb: dict, coverage: float | None = None) -> dict[str, Any] | None:
    """Where the laneway house stands, in the lot's frame as massing.build draws it (x across the frontage from the left,
    y back from the front lot line): between the side yards; from the back of the house kept plus KEPT_GAP_M (no outline
    of it on file: from the house's rear yard line); to REAR_LANE_M off the rear lot line (setbacks_m.lane where one is
    set). Where the schedule caps the site coverage with two buildings (`coverage`, a share of the site area) and the
    house's footprint is known, the place is shortened from the house's side to the coverage left, so the laneway house
    stays by the lane. None where the lot has no frontage and depth.

    {"w", "d", "area", "x", "y", "setbacks_m" (the yards that leave this place: massing.build lays the plate box from
    them), "fits", "behind" ("house" | "rear_yard"), "gap_m", "lane_m", "lane_given", "coverage": {...} | None, "words"}"""
    from .checks import kept_floor, lot_as_fronted, lot_edge_roles
    from .massing import KEPT_GAP_M, kept_on_lot
    W, D = lot_as_fronted(site)
    if not W or not D:
        return None
    sb = {k: float(v) for k, v in (sb or {}).items() if _num(v) is not None}
    y = boundary.side_yards({"front": 0.0, "rear": 0.0, "side": 0.0, **sb}, lot_edge_roles(site))
    left, right = float(y["left"]), float(y["right"])
    lane_given = sb.get("lane") is not None
    lane_m = float(sb["lane"]) if lane_given else REAR_LANE_M
    kept = kept_on_lot(site)
    if kept:
        back = max(boundary.bbox(b["ring"])[3] for b in kept)
        front, behind = back + KEPT_GAP_M, "house"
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
    gap = KEPT_GAP_M if behind == "house" else None
    words = (f"behind the house kept, {KEPT_GAP_M:g} m clear of it," if behind == "house" else "in the rear yard (no outline of the house is on file),")
    words += f" {lane_m:g} m off the rear lot line" + ("" if lane_given else " (a placeholder)") + f", between the side yards: {w:.1f} × {d:.1f} m"
    if cov and cov.get("cut"):
        words += f", shortened to the {cov['room_m2']:,.0f} m² of site coverage the house leaves"
    return {"w": round(w, 2), "d": round(d, 2), "area": math.floor(w * d * 10) / 10, "x": round(x0, 2), "y": round(front, 2), "front_offset": round(off, 2),
            "setbacks_m": setbacks, "fits": fits, "behind": behind, "gap_m": gap, "lane_m": lane_m, "lane_given": lane_given,
            "coverage": cov, "words": words}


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
    rows0 = {r["figure"]: r for r in (sheet_ or {}).get("rows") or []}
    if limits.cell(rows0.get("Floor space ratio"), base.get("tenure") or "social_housing").get("status") == "fail":
        return None         # the tenure is not permitted in the district: limits.design says so
    district = district_of(site) or ""
    rp = rear_params(rules, on, district)
    if not rp:
        return None         # the rules hold no rear building's clauses here: the open item says nothing of it is tested
    rid, rb = rp
    fsr_p = (_district_rule(rules, on, "district_outright_fsr", district) or (None, {}))[1] or {}
    sb = dict(base.get("setbacks_m") or {})
    pl = place(site, sb, _num(rb.get("max_site_coverage")))
    area = _num(site.get("site_area_m2")) or 0.0
    k = kept_floor(site) or {}
    kept_m2 = _num(k.get("floor_m2")) or 0.0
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
            "in_rules": bool(rp), "place": pl}
    if not pl or not pl["fits"]:
        why = (f"the place behind the house is {pl['w']:.1f} × {pl['d']:.1f} m, under the {LANE_MIN_M:g} m a laneway house is drawn at" if pl
               else "the lot has no frontage and depth to place it on")
        return {**base, "storeys": None, "reason": "no_plate", "laneway": info, "massing": None, "option": None,
                "words": f"no laneway house fits: {why}"}
    over: list[str] = []
    room_cap = None
    if room is not None and room > 0:
        room_cap = room
    elif room is not None:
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
    plate_m2 = pl["area"]
    fsr_text = f"{fsr_all:g}" if fsr_all else None
    rows = [_cell_row("Building height", {"text": f"{h_max:g} m" + (f" and {st_max} storeys" if st_max else ""), "value": h_max, "storeys": st_max}),
            _cell_row("Floor space ratio", {"text": fsr_text or "none in the rules", "value": fsr_all, "status": "pass"}),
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
    elif r.get("governs") == "fsr" and kept_m2:
        words = words.replace(f"FSR {fsr_text} governs", f"FSR {fsr_text} for the site with the house kept governs", 1)
    out = {**r, "yards": base.get("yards"), "setbacks_m": sb, "over": list(r.get("over") or []) + over, "words": words, "laneway": info}
    # the run's FSR is the site's with both buildings (checks.fsr adds the kept floor); the figure here is the laneway house's
    out["fsr"] = round((g + kept_m2) / area, 2) if area else None
    if r.get("option"):
        opt = dict(r["option"])
        opt["name"] = "A laneway house"
        if sb:
            opt["setbacks_m"] = dict(sb)
        opt["rear_building"] = {"kind": "laneway_house", "setbacks_m": dict(pl["setbacks_m"]), "width_m": pl["w"], "depth_m": pl["d"]}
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
