"""An area, lot by lot: what the zoning in force lets each lot take, what a tested district would, and what the
difference adds up to (1 Dec 2026, the generalist plan's WP8, a city planner's flow).

    fetch(lat, lon, radius_m)            the City's parcels, zoning districts and 2009 building footprints around a point
    read(data, on, tested, selected)     every lot read under its own district and, for the selected lots, under a
                                         tested one; totals for the area as zoned and for the scenario; what stands today

Each lot is read by the same derivation one lot gets at stop 02 (`suggest.lot_reading`): the building the schedule
allows outright and the homes it holds at the tool's starting mix. So the figures are capacities under the written
rules, not forecasts: no lot is assumed to redevelop, and a tested district is not a rezoning anyone has supported.

Declared placeholders and simplifications, each printed with the result:
  - people = homes x PERSONS_PER_HOME, a figure typed from recollection of the census, to confirm;
  - a lot's frontage is taken as the shorter side of its equivalent rectangle (no street is read for each lot);
  - density is over the lots' own area: streets and lanes are left out;
  - what stands today is the 2009 footprints, a floor roughly every 3 m of their height;
  - a lot whose district the rules do not hold (and every CD-1) is counted as not assessed, never as zero.
The envelope drawn for a lot is schematic: its outline shrunk about its centre to the plate's area, at the height
the schedule allows. Pure standard library; `fetch` needs the network, `read` does not.
"""

from __future__ import annotations

import math
from datetime import date
from typing import Any

from .lookup import civic_address, parcel_metrics, project, ring_area
from .rules_loader import Rule, load_rules

PERSONS_PER_HOME = 2.1
PERSONS_NOTE = ("2.1 people a home: the City of Vancouver's average household size as recalled from the 2021 Census, typed from recollection and to confirm; "
                "new homes of a different size mix will differ")
MAX_LOTS = 320
STOREY_M = 3.0


def fetch(lat: float, lon: float, radius_m: float = 100.0) -> dict[str, Any]:
    """The City's open data around a point (needs the network): parcels, zoning districts, building footprints."""
    from concurrent.futures import ThreadPoolExecutor
    from .lookup import PARCEL_DATASET, ZONING_DATASET, CITY_CONTEXT, COV_RECORDS, _get
    r = max(30.0, min(float(radius_m), 250.0))
    with ThreadPoolExecutor(max_workers=8) as pool:
        # every page of a dataset at once (1 Dec 2026: three pages in turn took half a minute when the City's service
        # was slow, and the map waited on them): the first page says how many there are, the rest are asked together
        def within(dataset: str, radius: float, max_pages: int) -> list[dict]:
            where = f"within_distance(geom, geom'POINT({lon} {lat})', {radius:.0f}m)"
            first = _get(COV_RECORDS.format(dataset=dataset), {"where": where, "limit": 100, "offset": 0})
            rows = list(first.get("results") or [])
            total = min(int(first.get("total_count") or 0), max_pages * 100)
            more = [pool.submit(_get, COV_RECORDS.format(dataset=dataset), {"where": where, "limit": 100, "offset": off}) for off in range(100, total, 100)]
            for f in more:
                rows.extend(f.result().get("results") or [])
            return rows
        with ThreadPoolExecutor(max_workers=3) as outer:
            fp = outer.submit(within, PARCEL_DATASET, r, 3)
            fz = outer.submit(within, ZONING_DATASET, r + 60, 1)
            fb = outer.submit(within, CITY_CONTEXT["buildings"], r, 4)
            parcels, zoning, buildings = fp.result(), fz.result(), fb.result()
        return {"center": {"lat": lat, "lon": lon}, "radius_m": r, "parcels": parcels, "zoning": zoning, "buildings": buildings,
                "capped": len(parcels) >= 300}


def zoning_around(lat: float, lon: float, radius_m: float = 800.0) -> list[dict[str, Any]]:
    """The zoning districts around a point as outlines for a map, each {district, cd1, rings: [[lon, lat], ...]}: one
    page of the City's dataset (a hundred districts), so a wide view may show only the nearest. Needs the network."""
    from .lookup import ZONING_DATASET, records_within
    out = []
    for z in records_within(ZONING_DATASET, lat, lon, max(100.0, min(float(radius_m), 3000.0)), 1):
        rings = [[[round(float(p[0]), 6), round(float(p[1]), 6)] for p in ring] for ring in _rings(z)]
        if rings:
            out.append({"district": z.get("zoning_district") or None, "cd1": z.get("cd_1_number") or None, "rings": rings})
    return out


def _rings(record: dict) -> list[list]:
    """The outer rings of a record's geometry, as [lon, lat] lists."""
    geom = ((record.get("geom") or {}).get("geometry") or {})
    coords = geom.get("coordinates") or []
    if geom.get("type") == "MultiPolygon":
        return [poly[0] for poly in coords if poly and len(poly[0]) >= 3]
    return [coords[0]] if coords and len(coords[0]) >= 3 else []


def _inside(pt: tuple[float, float], ring: list) -> bool:
    x, y = pt
    inside = False
    n = len(ring)
    for i in range(n):
        x1, y1 = float(ring[i][0]), float(ring[i][1])
        x2, y2 = float(ring[(i + 1) % n][0]), float(ring[(i + 1) % n][1])
        if (y1 > y) != (y2 > y) and x < (x2 - x1) * (y - y1) / (y2 - y1) + x1:
            inside = not inside
    return inside


def _centroid(ring: list) -> tuple[float, float]:
    pts = ring[:-1] if len(ring) > 1 and ring[0] == ring[-1] else ring
    return (sum(float(p[0]) for p in pts) / len(pts), sum(float(p[1]) for p in pts) / len(pts))


def _district_at(pt: tuple[float, float], zoning: list[dict]) -> tuple[str | None, Any]:
    for z in zoning:
        if any(_inside(pt, r) for r in _rings(z)):
            return (z.get("zoning_district") or None), (z.get("cd_1_number") or None)
    return None, None


def _yield(site: dict, on: date, rules: list[Rule], cache: dict) -> dict[str, Any] | None:
    """What a lot takes, from `suggest.lot_reading`, kept for lots of the same district and size (a block of 10 m lots
    is read once)."""
    from . import suggest
    key = (site.get("zoning_district"), site.get("tested_district"), site.get("cd1_bylaw_number"), round(site["site_area_m2"]), round(site["frontage_m"], 1), round(site["depth_m"], 1))
    if key not in cache:
        try:
            lot = suggest.lot_reading(site, on, rules, fit_plans=False)     # the floor area's homes: no plan is laid out for an area
            y, p = lot["yield"], lot["plate"]
            cache[key] = {"assessed": bool(y.get("outright")), "from": y.get("from"), "storeys": y.get("storeys"), "height_m": y.get("height_m"),
                          "gfa_m2": y.get("gfa_m2"), "fsr": y.get("fsr"), "homes": y.get("homes") or 0, "plate_m2": p.get("area_m2"), "rule_ids": y.get("rule_ids") or []}
        except (ValueError, KeyError, TypeError, ZeroDivisionError):
            cache[key] = None
    return cache[key]


def _shrunk(ring_m: list, share: float) -> list[list[float]]:
    """A ring shrunk about its centre to `share` of its area: the schematic envelope."""
    k = math.sqrt(max(0.05, min(1.0, share)))
    cx, cy = sum(p[0] for p in ring_m) / len(ring_m), sum(p[1] for p in ring_m) / len(ring_m)
    return [[round(cx + (x - cx) * k, 2), round(cy + (y - cy) * k, 2)] for x, y in ring_m]


def _totals(lots: list[dict], key: str) -> dict[str, Any]:
    """The area's totals under one reading (`as_zoned` or `scenario`): only the lots the rules could assess are summed,
    and the rest are counted beside them."""
    read = [x for x in lots if x.get(key) and x[key]["assessed"]]
    area = sum(x["area_m2"] for x in read)
    homes = sum(x[key]["homes"] for x in read)
    gfa = sum(x[key]["gfa_m2"] or 0 for x in read)
    return {"lots_assessed": len(read), "lots_not_assessed": len(lots) - len(read), "lot_area_m2": round(area, 1), "homes": homes,
            "floor_m2": round(gfa), "people": round(homes * PERSONS_PER_HOME), "fsr": round(gfa / area, 2) if area else None,
            "homes_per_ha": round(homes / area * 10000, 1) if area else None}


def read(data: dict, on: date, tested: str | None = None, selected: list | None = None, tenure: str = "other",
         rules: list[Rule] | None = None) -> dict[str, Any]:
    """The area lot by lot. `selected` is the ids of the lots the tested district is applied to (None: every lot);
    the others keep their own zoning in the scenario. `tenure` is who the lots are read for (suggest.reading_as)."""
    rules = rules if rules is not None else load_rules()
    c = data.get("center") or {}
    parcels = (data.get("parcels") or [])[:MAX_LOTS]
    if not parcels:
        raise ValueError("No parcels were found around that point.")
    lat0, lon0 = float(c.get("lat")), float(c.get("lon"))
    P = project(lat0, lon0)
    zoning = data.get("zoning") or []
    footprints = []
    for b in data.get("buildings") or []:
        for ring in _rings(b)[:1]:
            h = b.get("hgt_agl") or b.get("avght_m") or b.get("maxht_m")
            footprints.append({"ring": ring, "centroid": _centroid(ring), "height_m": float(h) if h else None})
    chosen = None if selected is None else {str(s) for s in selected}
    cache: dict = {}
    lots: list[dict] = []
    for i, p in enumerate(parcels):
        rings = _rings(p)
        if not rings:
            continue
        poly = rings[0]
        try:
            m = parcel_metrics(poly)
        except (ValueError, ZeroDivisionError):
            continue
        if not m["area_m2"]:
            continue
        cen = (m["center"]["lon"], m["center"]["lat"])
        district, cd1 = _district_at(cen, zoning)
        short, long_ = sorted((m["frontage_m"], m["depth_m"]))
        lot_id = str(p.get("site_id") or f"lot-{i}")
        site = {"id": lot_id, "municipality": "City of Vancouver", "zoning_district": district, "site_area_m2": m["area_m2"],
                "frontage_m": short, "depth_m": long_, "reading_as": {"tenure": tenure}}
        if cd1 is not None:
            site["cd1_bylaw_number"] = cd1
        ring_m = [[round(x, 2), round(y, 2)] for x, y in (P(float(q[0]), float(q[1])) for q in (poly[:-1] if poly[0] == poly[-1] else poly))]
        zoned = _yield(site, on, rules, cache) if district else None
        is_sel = chosen is None or lot_id in chosen
        test = _yield(dict(site, tested_district=tested), on, rules, cache) if (tested and is_sel and district) else None
        # what stands on it today, from the footprints whose centre falls on the lot
        mine = [f for f in footprints if _inside(f["centroid"], poly)]
        fp_m2 = sum(ring_area([P(float(q[0]), float(q[1])) for q in f["ring"]]) for f in mine)
        tall = max((f["height_m"] or 0.0) for f in mine) if mine else 0.0
        floor_today = sum(ring_area([P(float(q[0]), float(q[1])) for q in f["ring"]]) * max(1, round((f["height_m"] or STOREY_M) / STOREY_M)) for f in mine)
        blank = {"assessed": False, "from": None, "storeys": None, "height_m": None, "gfa_m2": None, "fsr": None, "homes": 0, "plate_m2": None, "rule_ids": []}
        z = zoned or blank
        scen = test if test else z
        lot = {"id": lot_id, "index": i, "address": civic_address(p.get("civic_number"), p.get("streetname")) or None, "district": district,
               "cd1": cd1, "area_m2": m["area_m2"], "frontage_m": short, "depth_m": long_, "ring_m": ring_m, "selected": bool(tested and is_sel),
               # the same outline as the City gives it, for a map: [lon, lat]
               "ring_lonlat": [[round(float(q[0]), 7), round(float(q[1]), 7)] for q in poly], "centre_lonlat": [round(cen[0], 7), round(cen[1], 7)],
               "as_zoned": z, "tested": test, "scenario": scen,
               "existing": {"buildings": len(mine), "footprint_m2": round(fp_m2, 1), "height_m": round(tall, 1) if tall else None, "floor_m2_rough": round(floor_today)},
               "buildings_m": [{"ring": [[round(x, 2), round(y, 2)] for x, y in (P(float(q[0]), float(q[1])) for q in f["ring"])], "height_m": f["height_m"],
                                "ring_lonlat": [[round(float(q[0]), 7), round(float(q[1]), 7)] for q in f["ring"]]} for f in mine]}
        for key in ("as_zoned", "scenario"):
            y = lot[key]
            if y["assessed"] and y.get("plate_m2") and y.get("height_m"):
                lot[f"envelope_{key}"] = {"ring": _shrunk(ring_m, y["plate_m2"] / m["area_m2"]), "height_m": y["height_m"]}
        lots.append(lot)
    if not lots:
        raise ValueError("None of the parcels found there could be read.")
    as_zoned, scenario = _totals(lots, "as_zoned"), _totals(lots, "scenario")
    area_all = sum(x["area_m2"] for x in lots)
    floor_today = sum(x["existing"]["floor_m2_rough"] for x in lots)
    by_district: dict[str, dict] = {}
    for x in lots:
        d = by_district.setdefault(x["district"] or "not found", {"district": x["district"] or "not found", "lots": 0, "area_m2": 0.0, "assessed": 0, "homes": 0})
        d["lots"] += 1
        d["area_m2"] = round(d["area_m2"] + x["area_m2"], 1)
        d["assessed"] += 1 if x["as_zoned"]["assessed"] else 0
        d["homes"] += x["as_zoned"]["homes"] if x["as_zoned"]["assessed"] else 0
    change = None
    if tested:
        change = {k: (scenario[k] - as_zoned[k]) if isinstance(scenario.get(k), (int, float)) and isinstance(as_zoned.get(k), (int, float)) else None
                  for k in ("homes", "floor_m2", "people", "fsr", "homes_per_ha")}
        for k in ("fsr", "homes_per_ha"):
            if change[k] is not None:
                change[k] = round(change[k], 2 if k == "fsr" else 1)
    from .rules_loader import stamp
    return {
        "as_of": on.isoformat(), "stamp": stamp(rules, on)["stamp"],
        "center": {"lat": lat0, "lon": lon0}, "radius_m": data.get("radius_m"),
        "tested": tested or None, "tenure": tenure, "lots": lots,
        "selected": sum(1 for x in lots if x["selected"]),
        "totals": {"lots": len(lots), "lot_area_m2": round(area_all, 1), "as_zoned": as_zoned, "scenario": scenario if tested else None, "change": change,
                   "existing": {"buildings": sum(x["existing"]["buildings"] for x in lots), "floor_m2_rough": round(floor_today),
                                "fsr_rough": round(floor_today / area_all, 2) if area_all else None}},
        "by_district": sorted(by_district.values(), key=lambda d: -d["area_m2"]),
        "assumptions": [
            "Capacity under the written rules, not a forecast: no lot is assumed to redevelop, and a tested district is not a rezoning anyone has supported.",
            f"People are homes times {PERSONS_NOTE}.",
            "The homes are what each lot's floor area holds at the tool's starting bedroom mix and its smallest home sizes plus a tenth; no floor plan is laid out, so a single lot read at stop 02 may place fewer.",
            "A lot's frontage is taken as the shorter side of its equivalent rectangle; no street is read for each lot.",
            "Density is over the lots' own area: streets and lanes are left out.",
            "What stands today is the City's 2009 building footprints, a floor roughly every 3 m of their height.",
            "A lot whose district the rules do not hold, and every CD-1, is counted as not assessed, never as zero.",
            "The envelopes drawn are schematic: each lot's outline shrunk to its plate's area, at the height its schedule allows.",
        ],
        "sources": ["City of Vancouver Open Data: property parcel polygons, zoning districts and labels, building footprints 2009 (Open Government Licence, Vancouver)"],
    }
