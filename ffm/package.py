"""The package: one file that carries a run from the person who made it to the person who works on it next
(29 Nov 2026, the generalist plan's WP1). A developer, a homeowner or a cohousing group issues it; the architect's
flow opens it with nothing retyped; the Revit script reads the same file for the site, the schedule and the blocks.

    build(ledger, massing, layout, proforma, made)   the package, from what a run already wrote
    guidelines(ledger)                               the district's limits as a table: figure, limit, proposed, clause
    schedule(layout, option)                         the program as rows, each with an id a block can point at
    blocks(layout, rows)                             every zone on every floor, with its row's id
    check(pkg)                                       what is wrong with a package someone handed over, in words
    inputs(pkg)                                      the site and option files it carries, ready to run again

Nothing is calculated here that the ledger, the massing or the layout did not already say: the package copies and
cross-references. It has no clock: the date and the names come from the caller. Pure standard library.
"""

from __future__ import annotations

import json
from pathlib import Path
from typing import Any

from .engine import memo_refs, source_unverified, takes_ref

SCHEMA = "first-read.package/1"

# what each of the district's checks tests, the figure it limits and where its values sit in the ledger
_FIGURES = {
    "district_outright_fsr": [("Floor space ratio", "fsr", ("max_fsr_outright",), "")],
    "district_outright_height": [("Building height", "height_m", ("max_height_m_outright",), "m")],
    "district_setbacks": [("Site frontage", "site_frontage_m", ("max_site_frontage_m",), "m", "maximum"),
                          ("Front yard", "setback_front_m", ("min_front_yard_m",), "m"),
                          ("Side yard", "setback_side_m", ("min_side_yard_m",), "m"),
                          ("Exterior side yard (corner)", "setback_exterior_side_m", ("min_exterior_side_yard_m",), "m"),
                          ("Rear yard", "setback_rear_m", ("min_rear_yard_m",), "m"),
                          ("Lane yard", "setback_lane_m", ("min_lane_yard_m",), "m")],
    # a laneway house under the by-law's own regulations for one (R1-1: Section 11, s.11.3.8; 9 Dec 2026)
    "district_outright_laneway_house": [("Building height", "height_m", ("max_height_m_outright",), "m", "maximum"),
                                        ("Floor area", "floor_area_m2", ("max_floor_area_m2",), "m²", "maximum"),
                                        ("Site coverage", "site_coverage_pct", ("max_site_coverage_pct",), "%", "maximum"),
                                        ("Distance from the house", "house_gap_m", ("min_house_gap_m",), "m", "minimum"),
                                        ("Rear yard", "setback_rear_m", ("min_rear_m",), "m", "minimum"),
                                        ("Side yard", "setback_side_m", ("min_side_m",), "m", "minimum")],
}
_LIMIT_KIND = {"district_outright_fsr": "maximum", "district_outright_height": "maximum", "district_setbacks": "minimum"}


def guidelines(ledger: dict, massing: dict | None = None) -> dict[str, Any]:
    """The district's limits as the architect's table. One row per figure the district's schedule sets, each with
    the limit, what the option proposes, the status the engine gave, and the clause and document it came from; the
    uses the schedule lists follow as a row of their own. Every value is the ledger's: a figure the engine did not
    record is left None and the row still shows its finding.

    Returns {"district", "basis" ("in force" | "tested"), "in_force", "rows": [...], "note"}."""
    results = ledger.get("results") or []
    refs = memo_refs(results)
    zoning = (ledger.get("run") or {}).get("zoning") or {}
    site = (ledger.get("inputs") or {}).get("site") or {}
    from .rules_loader import district_of, in_force_district_of
    rows: list[dict] = []
    for r in results:
        check = str(r.get("check") or "")
        if r.get("layer") != "A" or not check.startswith("district_") or not takes_ref(r) or r.get("status") == "not_applicable":
            continue
        v, src = r.get("values") or {}, r.get("source") or {}
        base = {"ref": refs.get(r["rule_id"]), "rule_id": r["rule_id"], "status": r["status"], "finding": r.get("finding"),
                "clause": src.get("section"), "document": src.get("title"), "url": src.get("url"),
                "verified": src.get("verified"), "to_confirm": source_unverified(src), "read_from": src.get("read_from"), "verify": src.get("verify")}
        if check in _FIGURES:
            for label, proposed_key, limit_keys, unit, *kind in _FIGURES[check]:
                limit = next((v[k] for k in limit_keys if v.get(k) is not None), None)
                proposed = v.get(proposed_key)
                if limit is None and (proposed is None or kind or label.startswith("Exterior")):
                    continue      # a limit only some schedules set (a maximum frontage, a corner's exterior side yard) has no row without it
                row = {**base, "figure": label, "limit": limit, "limit_kind": kind[0] if kind else _LIMIT_KIND[check], "proposed": proposed, "unit": unit}
                # the figure's own standing where the check recorded one (a site over its frontage does not make its yards short)
                row["status"] = (v.get("row_status") or {}).get(proposed_key, row["status"])
                # what the Director may vary the height to, and for whom, beside the outright figure
                if label == "Building height" and v.get("height_by_discretion"):
                    row["by_discretion"] = v["height_by_discretion"]
                rows.append(row)
        elif check == "district_outright_use":
            listed = v.get("uses_listed") or {}
            # the build's own figure is the use the schedule reads it under ("Multiple Dwelling"), named as the limit column
            # names it (the clause's full wording is in the finding); the building in words only where the table lists none
            # it could be (8 Dec 2026, Kai: an R1-1 form read "an apartment building" here). The same pick as the check's:
            # an outright use first, else the first listed
            tried = [u for u in v.get("uses_tried") or [] if u in listed]
            use = next((u for u in tried if listed[u] == "outright"), tried[0] if tried else None)
            rows.append({**base, "figure": "Use", "limit": "; ".join(f"{k}: {w}" for k, w in listed.items()) or None, "limit_kind": "listed",
                         "proposed": use or v.get("building"), "building": v.get("building"), "unit": ""})
        else:
            rows.append({**base, "figure": r.get("title"), "limit": None, "limit_kind": None, "proposed": None, "unit": ""})
    # a district whose yards the rules do not hold: said as a row, where the eye looks for them, not only as an open
    # item (1 Dec 2026, a technical architect: "the table has no yards row")
    option = (ledger.get("inputs") or {}).get("option") or {}
    if rows and not any(r["figure"].endswith("yard") for r in rows):
        sb = option.get("setbacks_m") or {}
        drawn = ", ".join(f"{k} {sb[k]} m" for k in ("front", "side", "rear", "lane") if sb.get(k) is not None)
        rows.append({"ref": None, "rule_id": "coverage.yards", "status": "uncertain", "figure": "Yards", "limit": None, "limit_kind": None,
                     "proposed": drawn or None, "unit": "", "clause": None, "document": None, "url": None, "verified": None, "to_confirm": False, "read_from": None, "verify": None,
                     "finding": "The rules hold no yard clause for this district, so the setbacks drawn are the option's own figures and nothing tested them."})
    order = ["Use", "Site frontage", "Floor space ratio", "Building height", "Floor area", "Site coverage", "Front yard", "Distance from the house",
             "Side yard", "Exterior side yard (corner)", "Rear yard", "Lane yard", "Yards"]
    rows.sort(key=lambda x: order.index(x["figure"]) if x["figure"] in order else len(order))
    tested = zoning.get("basis") == "tested"
    _drawn(rows, massing, tested, site, option, results)
    district = district_of(site) or None
    note = None
    if not rows:
        note = f"The rules hold no {district or 'district'} schedule, so there is no table to show: the limits are not assessed."
    elif tested:
        note = f"{district} is tested here, not in force: the lot is zoned {zoning.get('in_force') or 'not found'}, and these limits apply only if Council rezones it."
    # the fire distances of the proposed mass, where there is a massing to read (ffm/fire.py): an architect's optional check
    from . import fire
    # a rezoning Council has approved sets the limits now: this table is the district before it
    from .checks import proposes_rezoning, rezoning_approved_on
    if rows and not tested and proposes_rezoning(option) and rezoning_approved_on(option):
        note = (f"Council approved a rezoning on {rezoning_approved_on(option)} ({option.get('rezoning_path')}). The limits it set are not in the rules, "
                f"so this table is {district}, the zoning before it: a fail here is what the rezoning was for.")
    return {"district": district, "basis": "tested" if tested else "in force", "in_force": in_force_district_of(site) or None, "rows": rows, "note": note,
            "fire": fire.read(site, massing)}


def _drawn(rows: list[dict], massing: dict | None, tested: bool, site: dict, option: dict, results: list[dict]) -> None:
    """The floor space ratio and the height as the massing draws them, beside the option's figure the ledger tested,
    where the two differ (8 Dec 2026, an architects' panel: a tower drawn at FSR 7.29 read "6.9 | Pass" in the table, as
    the row carried the option's 5,133 m² and the drawing 15,600 m²): `drawn` is the massing's figure and
    `drawn_status` its standing against the row's limit, as the check stands an option's figure (over a maximum a fail,
    within it a pass, a conditional for a district tested and not in force). The drawn FSR is the checked one moved by
    the floor area drawn past the option's, on the site area the check read (a CD-1 can fix it), so whatever else the
    check counts (a building kept) stays counted. Where they agree the row is as the ledger has it. In place."""
    pm = next((x for x in (massing or {}).get("masses") or [] if x.get("name") == "proposed"), None)
    if not pm:
        return
    num = lambda v: float(v) if isinstance(v, (int, float)) and not isinstance(v, bool) else None      # noqa: E731
    fixed = next((num((r.get("values") or {}).get("site_area_m2")) for r in results if r.get("check") == "district_outright_fsr"
                  and r.get("status") != "not_applicable" and (r.get("values") or {}).get("fsr_site_area_fixed")), None)
    area = fixed or num(site.get("site_area_m2"))
    drawn_m2, asked_m2 = num(pm.get("gfa_m2")), num(option.get("gfa_m2"))
    # the floor area drawn past the option's: more than a square metre and half a percent, never the rounding of a plate
    past = drawn_m2 - asked_m2 if drawn_m2 is not None and asked_m2 and abs(drawn_m2 - asked_m2) > max(1.0, 0.005 * asked_m2) else 0.0
    for r in rows:
        key, near = {"Floor space ratio": ("fsr", 0.005), "Building height": ("height_m", 0.05)}.get(r.get("figure"), (None, 0))
        asked, limit = num(r.get("proposed")), num(r.get("limit"))
        if key == "fsr":
            drawn = asked + past / area if asked is not None and area and past else None
        else:
            drawn = num(pm.get(key)) if key else None
        if drawn is None or (asked is not None and abs(drawn - asked) <= near):
            continue
        r["drawn"] = round(drawn, 2)
        if limit is not None and r.get("limit_kind") == "maximum":
            over_drawn, over_asked = drawn > limit + near, asked is not None and asked > limit + near
            r["drawn_status"] = r["status"] if over_drawn == over_asked else "fail" if over_drawn else "conditional" if tested else "pass"


def schedule(layout: dict | None, option: dict | None = None) -> list[dict]:
    """The program as rows: the layout's program where there is one (homes by type with their areas, the amenity,
    the services, the architect's own blocks), else the option's homes with no areas. Each row has an id (P01, P02…)
    that stays with its place in the list, so a block, a Revit schedule row and a mass can all name the same row."""
    rows: list[dict] = []
    if layout and layout.get("program"):
        for p in layout["program"]:
            rows.append({"key": p.get("key"), "label": p.get("label"), "count": p.get("count"),
                         "net_m2_each": p.get("net_m2_each"), "gross_m2_each": p.get("gross_m2_each"), "area_m2": p.get("area_m2"),
                         "source": p.get("source"), "note": p.get("note")})
    else:
        for key, n in ((option or {}).get("units") or {}).items():
            if isinstance(n, (int, float)) and n:
                rows.append({"key": key, "label": key.replace("_", " "), "count": int(n), "net_m2_each": None, "gross_m2_each": None,
                             "area_m2": None, "source": "option.units", "note": "no plans yet: the count is the option's and no area is derived"})
    for i, row in enumerate(rows, 1):
        row["id"] = f"P{i:02d}"
    return rows


def blocks(layout: dict | None, rows: list[dict]) -> list[dict]:
    """Every zone the plans place, floor by floor, in the lot's metres (origin at the front-left lot corner, x along
    the frontage, y into the lot), with the id of the schedule row it belongs to (None for the core and the corridors,
    which no row asks for). The id is B<level>-<n>, in the plans' order; the height is to the floor above, and the
    plans' floor-to-floor height on the top floor."""
    if not layout:
        return []
    by_key = {r["key"]: r["id"] for r in rows if r.get("key")}
    out: list[dict] = []
    floors = layout.get("floors") or []
    f2f = (layout.get("plate") or {}).get("floor_to_floor_m")
    for f in floors:
        nxt = next((g.get("z") for g in floors if isinstance(g.get("z"), (int, float)) and isinstance(f.get("z"), (int, float)) and g["z"] > f["z"]), None)
        height = round(nxt - f["z"], 3) if nxt is not None and isinstance(f.get("z"), (int, float)) else (f2f if isinstance(f2f, (int, float)) else None)
        for n, z in enumerate(f.get("zones") or [], 1):
            if not all(isinstance(z.get(k), (int, float)) for k in ("x", "y", "w", "d")):
                continue
            key = z.get("unit") or z.get("type") or z.get("block")
            out.append({"id": f"B{f.get('level')}-{n:02d}", "schedule_id": by_key.get(key) or by_key.get(z.get("block")),
                        "level": f.get("level"), "level_name": f.get("name"), "z_m": f.get("z"), "height_m": height,
                        "block": z.get("block"), "label": z.get("label"),
                        "x": z["x"], "y": z["y"], "w": z["w"], "d": z["d"], "area_m2": z.get("area_m2")})
    return out


def placed(rows: list[dict], blks: list[dict]) -> list[dict]:
    """Each schedule row against the blocks that carry its id: the area asked for and the area drawn, and their
    difference, so "is everything in the program on the plans?" is one column."""
    out = []
    for r in rows:
        mine = [b for b in blks if b.get("schedule_id") == r["id"]]
        drawn = round(sum(b.get("area_m2") or 0.0 for b in mine), 1)
        asked = r.get("area_m2")
        out.append({"id": r["id"], "label": r.get("label"), "asked_m2": asked, "drawn_m2": drawn, "blocks": len(mine),
                    "difference_m2": round(drawn - asked, 1) if isinstance(asked, (int, float)) else None})
    return out


def build(ledger: dict, massing: dict | None = None, layout: dict | None = None, proforma: dict | None = None,
          made: dict | None = None) -> dict[str, Any]:
    """The package for a run. `made` is who hands it over: {"by", "role", "to", "on" (ISO date), "revision", "note"},
    each optional and none invented here."""
    run = ledger.get("run") or {}
    inp = ledger.get("inputs") or {}
    site, option = inp.get("site") or {}, inp.get("option") or {}
    answers = (ledger.get("summary") or {}).get("answers") or {}
    allowed = answers.get("allowed") or {}
    rows = schedule(layout, option)
    blks = blocks(layout, rows)
    lot = (massing or {}).get("lot") or {}
    pkg: dict[str, Any] = {
        "schema": SCHEMA,
        "made": {k: (made or {}).get(k) for k in ("by", "role", "to", "on", "revision", "note")},
        "run": {"as_of": run.get("as_of"), "stamp": (run.get("stamp") or {}).get("stamp"), "rules_hash": (run.get("stamp") or {}).get("rules_hash"),
                "engine_version": run.get("engine_version"), "site_id": run.get("site_id"), "option_id": run.get("option_id")},
        "zoning": run.get("zoning") or {"basis": "in_force", "district": guidelines(ledger)["district"], "in_force": guidelines(ledger)["in_force"]},
        "site": site,
        "option": option,
        "lot": {"polygon_m": lot.get("polygon"), "area_m2": lot.get("area_m2") or site.get("site_area_m2"),
                "frontage_m": lot.get("frontage_m") or site.get("frontage_m"), "depth_m": lot.get("depth_m") or site.get("depth_m"),
                "edge_roles": lot.get("edge_roles"), "sides": lot.get("sides"),
                "lots_m": [{"address": x.get("address"), "polygon_m": x.get("ring"), "area_m2": x.get("area_m2")} for x in (lot.get("lots") or [])],
                "polygon_lonlat": (site.get("parcel") or {}).get("polygon_lonlat"),
                "lots": [{k: x.get(k) for k in ("address", "site_area_m2", "zoning_district", "polygon_lonlat")} for x in ((site.get("assembly") or {}).get("lots") or [])]},
        "envelope": (massing or {}).get("envelope"),
        "masses": (massing or {}).get("masses") or [],
        "guidelines": guidelines(ledger, massing),
        "schedule": rows,
        "blocks": blks,
        "placed": placed(rows, blks),
        "answers": {"outright": (allowed.get("outright") or {}).get("verdict"), "by_rezoning": (allowed.get("by_rezoning") or {}).get("verdict"),
                    "funders": (answers.get("funded") or {}).get("verdict")},
        "open_items": [{k: u.get(k) for k in ("rule_id", "title", "status", "action", "contact")} for u in answers.get("unsure") or []],
        "money": ({"available": True, "verdict": (proforma.get("verdict") or {}).get("word")} if proforma and proforma.get("available") else {"available": False}),
        "geo": geo(site, massing),
    }
    return pkg


def geo(site: dict, massing: dict | None) -> dict[str, Any] | None:
    """The lot and the masses on the map, [lon, lat], so a city planner can stand the scheme among its neighbours
    (8 Dec 2026, Kai: "allow architects to send files for testing to the city planner"). The outright mass is the
    schedule's, not the architect's, and is left out. None where the site carries nothing that places it."""
    from .boundary import lot_to_lonlat
    lot = (massing or {}).get("lot") or {}
    back = lot_to_lonlat(site, lot.get("orientation"))
    if not back or not massing:
        return None
    ring = lambda pts: [back(p) for p in pts or []]
    masses = []
    for m in massing.get("masses") or []:
        if m.get("name") == "outright" or not m.get("footprint"):
            continue
        rec = {k: m.get(k) for k in ("name", "label", "base_z", "height_m", "storeys", "floor_to_floor_m", "gfa_m2", "fsr")}
        rec["footprint_lonlat"] = ring(m["footprint"])
        if m.get("tiers"):
            rec["tiers"] = [{"base_z": t.get("base_z"), "height_m": t.get("height_m"), "storeys": t.get("storeys"), "footprint_lonlat": ring(t.get("footprint"))}
                            for t in m["tiers"] if t.get("footprint")]
        masses.append(rec)
    if not masses:
        return None
    W, D = float(lot.get("frontage_m") or site.get("frontage_m") or 0), float(lot.get("depth_m") or site.get("depth_m") or 0)
    outline = lot.get("polygon") or ([[0, 0], [W, 0], [W, D], [0, D]] if W and D else None)
    xs, ys = [float(p[0]) for p in outline or []], [float(p[1]) for p in outline or []]
    return {"lot_lonlat": ring(outline) if outline else None, "masses": masses,
            # the lot frame on the map (the street along x at y = 0, y into the lot): where its origin and a point
            # `step_m` along each axis fall (far enough that rounding to 7 decimals of a degree costs nothing), so the
            # planner's reading can set the yards off the lot's own front, not a guess at it
            "frame": {"origin": back((0, 0)), "x": back((100, 0)), "y": back((0, 100)), "step_m": 100,
                      "box_m": [min(xs), min(ys), max(xs), max(ys)] if xs else None},
            "note": "placed from the site's context frame" if (site.get("osm") or {}).get("frame") else "placed from the parcel, turned to its frontage"}


def check(pkg: Any) -> list[str]:
    """What stops a package from being opened, in words; an empty list is a package that can be."""
    if not isinstance(pkg, dict):
        return ["The file is not a First Read package: it is not a JSON object."]
    out: list[str] = []
    if pkg.get("schema") != SCHEMA:
        out.append(f"The file says it is {pkg.get('schema')!r}; this version of First Read reads {SCHEMA!r}.")
    if not isinstance(pkg.get("site"), dict) or not pkg.get("site"):
        out.append("The package carries no site.")
    if not isinstance(pkg.get("option"), dict):
        out.append("The package carries no option.")
    ids = [r.get("id") for r in pkg.get("schedule") or []]
    if len(set(ids)) != len(ids):
        out.append("Two schedule rows share an id.")
    loose = sorted({b.get("schedule_id") for b in pkg.get("blocks") or [] if b.get("schedule_id") and b.get("schedule_id") not in ids})
    if loose:
        out.append("Blocks point at schedule rows the package does not have: " + ", ".join(loose) + ".")
    return out


def inputs(pkg: dict) -> tuple[dict, dict]:
    """The site and the option the package carries, for the next person's run. Raises ValueError with `check`'s
    words where the package cannot be opened."""
    problems = check(pkg)
    if problems:
        raise ValueError(" ".join(problems))
    return pkg["site"], pkg["option"]


def write(pkg: dict, out: str | Path) -> Path:
    path = Path(out) / "package.json"
    path.write_text(json.dumps(pkg, indent=2, ensure_ascii=False), encoding="utf-8")
    return path
