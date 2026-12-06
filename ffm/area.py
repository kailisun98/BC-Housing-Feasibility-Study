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
  - a lot whose district the rules do not hold (and every CD-1) is counted as not assessed, never as zero;
  - a lot's transit-oriented tier is its distance to the City's point for the nearest SkyTrain station (5 Dec 2026), a
    suggestion to confirm on the City's map, and its column is the Province's minimum for the tier, not a rezoning.
The envelope drawn for a lot is schematic: its outline shrunk about its centre to the plate's area, at the height
the schedule allows. Pure standard library; `fetch` needs the network, `read` does not.
"""

from __future__ import annotations

import math
from datetime import date
from typing import Any

from .lookup import TOA_BAND_WORDS, civic_address, parcel_metrics, project, ring_area
from .rules_loader import Rule, load_rules

PERSONS_PER_HOME = 2.1
PERSONS_NOTE = ("2.1 people a home: the City of Vancouver's average household size as recalled from the 2021 Census, typed from recollection and to confirm; "
                "new homes of a different size mix will differ")
MAX_LOTS = 320
STOREY_M = 3.0
# the Province's transit-oriented minimums (5 Dec 2026, the wish list's piece 4, Kai: "TOA tiers and station rings, TOA
# minimums as their own column"): each lot's tier from its distance to the nearest SkyTrain station (lookup's bands)
TOA_RULE = "bc.toa.minimum_density"
STATIONS_NEAR_M = 1200        # the stations named with an area: their 800 m ring can reach lots this far from its centre


_STATIONS: list[dict] = []


def stations_fetch() -> list[dict]:
    """The City's SkyTrain stations (22 records on 25 Nov 2026), fetched once a session: an area's lots are each given
    the tier their distance to the nearest falls in (needs the network)."""
    from .lookup import COV_RECORDS, STATIONS_DATASET, _get
    if not _STATIONS:
        _STATIONS.extend(_get(COV_RECORDS.format(dataset=STATIONS_DATASET), {"limit": 100}).get("results") or [])
    return list(_STATIONS)


def stations_near(stations: list[dict], lat: float, lon: float, reach_m: float = STATIONS_NEAR_M) -> list[dict[str, Any]]:
    """The stations within `reach_m` of a point, nearest first: {station, lat, lon, distance_m}, for the rings on a map. Pure."""
    from .lookup import _metres
    out = []
    for s in stations or []:
        pt = s.get("geo_point_2d") or {}
        if pt.get("lat") is None or pt.get("lon") is None:
            continue
        d = _metres(lat, lon, float(pt["lat"]), float(pt["lon"]))
        if d <= reach_m:
            out.append({"station": str(s.get("station") or "a station").strip(), "lat": float(pt["lat"]), "lon": float(pt["lon"]), "distance_m": round(d)})
    return sorted(out, key=lambda x: x["distance_m"])


def toa_of(stations: list[dict], poly_lonlat: list, centre_latlon: tuple[float, float], half_m: float) -> dict[str, Any] | None:
    """The lot's transit-oriented tier, as `lookup.toa_from_stations` reads it from the distance between the lot's
    nearest edge and the City's point for the station: {tier, station, distance_m}, or None where no station is within
    800 m. Only the stations whose 800 m could reach the lot (its centre's distance less its half-span) are measured.
    A suggestion to confirm on the City's map, which measures from the station as the Province draws it. Pure."""
    from .lookup import TOA_SKYTRAIN_BANDS, _metres, toa_from_stations
    far = TOA_SKYTRAIN_BANDS[-1][0] + half_m
    near = [s for s in stations or [] if (s.get("geo_point_2d") or {}).get("lat") is not None
            and _metres(centre_latlon[0], centre_latlon[1], float(s["geo_point_2d"]["lat"]), float(s["geo_point_2d"]["lon"])) <= far]
    t = toa_from_stations(near, poly_lonlat, centre_latlon) if near else None
    return t if t and t.get("tier") else None


def _homes_for(gfa: float, district: str | None, on: date, rules: list[Rule]) -> int:
    """The homes a floor area holds at the tool's starting mix and its smallest home sizes plus a tenth, as one lot's
    reading counts them; no plan is laid out."""
    from . import suggest
    p_areas = suggest._params(rules, on, "bch.design_guidelines.unit_areas", district or "*")
    if not p_areas or not gfa:
        return 0
    counts, _ = suggest.unit_mix(gfa * suggest.ASSUMPTIONS["net_efficiency"][0], p_areas["min_net_area_m2"], None,
                                 suggest.ASSUMPTIONS["design_allowance"][0], dict(suggest.ASSUMPTIONS["mix_shares"][0]))
    return sum(counts.values())


def _toa_yield(site: dict, tier: str, zoned: dict | None, p: dict, on: date, rules: list[Rule]) -> dict[str, Any] | None:
    """A lot as it stands, read at the Province's minimum for its transit-oriented tier (bc.toa.minimum_density): the
    tier's FSR on the lot's area, in as few storeys as the plate its own schedule's yards leave will take, and never more
    than the tier's storeys. The minimum is a floor the City may not refuse, not a cap, and it asks that the zoning
    permit housing: a lot the rules cannot assess as zoned is not assessed here either, and where the zoning in force
    already allows more than the minimum the lot keeps that reading. None where the rules hold no figures for the tier."""
    from . import suggest
    if not (zoned and zoned.get("assessed")):
        return None
    storeys_max = (p.get("tiers_storeys") or {}).get(tier)
    fsr_min = (p.get("tiers_fsr") or {}).get(tier)
    if not storeys_max:
        return None
    area = float(site["site_area_m2"])
    f2f = suggest.ASSUMPTIONS["floor_to_floor_m"][0]
    plate = zoned.get("plate_m2")
    if fsr_min:
        gfa = math.floor(float(fsr_min) * area)
        storeys = min(int(storeys_max), max(1, math.ceil(gfa / plate))) if plate else int(storeys_max)
        how = f"the tier's floor space ratio of {float(fsr_min):g}, in {storeys} storeys" + (f" of the plate the yards leave (at most {int(storeys_max)})" if plate else "")
    elif plate:
        # a date before the tiers' densities were entered (the 2024 version gives heights only): the plate times the storeys
        storeys, gfa = int(storeys_max), round(plate * int(storeys_max))
        how = f"the tier's {storeys} storeys on the plate the yards leave (the rules as of that date give the tier no density)"
    else:
        return None
    if (zoned.get("gfa_m2") or 0) >= gfa:
        return dict(zoned, toa_tier=tier, toa_kept_zoned=True)
    return {"assessed": True, "toa": True, "toa_tier": tier, "from": f"the Province's tier {tier} minimum: {how}", "storeys": storeys,
            "height_m": round(storeys * f2f, 1), "gfa_m2": gfa, "fsr": round(gfa / area, 2), "homes": _homes_for(gfa, site.get("zoning_district"), on, rules),
            "plate_m2": round(gfa / storeys, 1), "rule_ids": [TOA_RULE]}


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
            # the streets by name and the ground's 1 m contours (1 Dec 2026, for the axonometric): a failure of either
            # leaves the drawing without them, never without its lots
            fs = outer.submit(within, CITY_CONTEXT["streets"], r + 40, 1)
            fc = outer.submit(within, CONTOUR_DATASET, r + 40, 1)
            # the street trees (1 Dec 2026, Kai: "add street trees as well"): the City's public-trees inventory
            ft = outer.submit(within, CITY_CONTEXT["trees"], r + 20, 5)
            # the SkyTrain stations, for each lot's transit-oriented tier (5 Dec 2026): without them the tiers go unread, and say so
            fst = outer.submit(stations_fetch)
            parcels, zoning, buildings = fp.result(), fz.result(), fb.result()
            try:
                stations = fst.result()
            except (OSError, ValueError):
                stations = None
            try:
                streets = streets_from(fs.result())
            except (OSError, ValueError):
                streets = []
            try:
                contours = clip_contours(fc.result(), lat, lon, r + 40)
            except (OSError, ValueError):
                contours = []
            try:
                trees = trees_from(ft.result())
            except (OSError, ValueError):
                trees = []
        return {"center": {"lat": lat, "lon": lon}, "radius_m": r, "parcels": parcels, "zoning": zoning, "buildings": buildings,
                "streets": streets, "contours": contours, "trees": trees, "stations": stations, "capped": len(parcels) >= 300}


TREE_CROWN_SHARE = 0.6        # a crown about six tenths of the tree's height across, as lookup.city_elements draws it
TREE_HEIGHT_UNKNOWN_M = 6.0   # a tree the inventory gives no height for is drawn at this, a placeholder


def trees_from(records: list[dict]) -> list[dict[str, Any]]:
    """The City's public trees as points, [{point: [lon, lat], height_m, diameter_cm, name}]: the inventory's street
    and park trees, not the trees on private lots."""
    out = []
    for t in records:
        c = ((t.get("geom") or {}).get("geometry") or {}).get("coordinates") or []
        if len(c) < 2:
            continue
        name = " ".join(w.capitalize() for w in str(t.get("common_name") or "").split())
        h = t.get("height_m")
        out.append({"point": [round(float(c[0]), 7), round(float(c[1]), 7)], "height_m": float(h) if isinstance(h, (int, float)) and h > 0 else None,
                    "diameter_cm": t.get("diameter_cm") if isinstance(t.get("diameter_cm"), (int, float)) else None,
                    "name": None if not name or name.lower() == "none" else name})
    return out


CONTOUR_DATASET = "elevation-contour-lines-1-metre-contours"     # the City's 1 m contours, lines that run across the whole city


def _line(record: dict) -> list[list]:
    geom = ((record.get("geom") or {}).get("geometry") or {})
    coords = geom.get("coordinates") or []
    if geom.get("type") == "MultiLineString":
        return [p for line in coords for p in line]
    return coords


def streets_from(records: list[dict]) -> list[dict[str, Any]]:
    """The City's street blocks as named lines, [{name, use, points: [[lon, lat], ...]}]; lanes carry no name."""
    from .lookup import street_name_from_hblock
    out = []
    for s in records:
        pts = _line(s)
        if len(pts) < 2:
            continue
        use = str(s.get("streetuse") or "").strip().lower()
        out.append({"name": "" if use == "lane" else street_name_from_hblock(s.get("hblock")), "use": use or None,
                    "points": [[round(float(p[0]), 7), round(float(p[1]), 7)] for p in pts]})
    return out


def clip_contours(records: list[dict], lat: float, lon: float, radius_m: float) -> list[dict[str, Any]]:
    """The contour lines within the radius, [{elevation_m, points: [[lon, lat], ...]}]: each of the City's lines runs
    for kilometres (thousands of points), so only the runs of points inside the radius are kept, one record a run."""
    P = project(lat, lon)
    out = []
    for c in records:
        elev = c.get("elevation")
        if not isinstance(elev, (int, float)):
            continue
        run: list[list[float]] = []
        for p in _line(c):
            x, y = P(float(p[0]), float(p[1]))
            if x * x + y * y <= radius_m * radius_m:
                run.append([round(float(p[0]), 7), round(float(p[1]), 7)])
            else:
                if len(run) >= 2:
                    out.append({"elevation_m": float(elev), "points": run})
                run = []
        if len(run) >= 2:
            out.append({"elevation_m": float(elev), "points": run})
    return out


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


def _own_envelope(site: dict, own: dict, limit: dict | None, on: date, rules: list[Rule]) -> dict[str, Any] | None:
    """A lot read under the planner's own height and footprint instead of a schedule's (1 Dec 2026, Kai: "allow
    planners to edit heights and footprints of proposed rezonings so they can test what the neighbourhood
    characteristic would be like"). `own` is {"height_m", "coverage"} (the share of the lot the building stands on).
    Arithmetic, not a rule: the floors are the height over the tool's floor-to-floor height, the floor area the
    footprint times the floors, the homes what that floor holds at the tool's starting mix. `limit` is the lot's
    reading under the tested schedule (or its own): where the planner's figures go past it, `over` says by how much,
    so a made-up envelope is never mistaken for one a schedule allows."""
    from . import suggest
    try:
        height, cover = float(own.get("height_m") or 0), float(own.get("coverage") or 0)
    except (TypeError, ValueError):
        return None
    if height <= 0 or cover <= 0:
        return None
    cover = min(cover, 1.0)
    f2f = suggest.ASSUMPTIONS["floor_to_floor_m"][0]
    storeys = max(1, int(height // f2f))
    plate = site["site_area_m2"] * cover
    gfa = round(plate * storeys)
    homes = _homes_for(gfa, site.get("zoning_district"), on, rules)
    fsr = round(gfa / site["site_area_m2"], 2)
    over = {}
    if limit and limit.get("assessed"):
        if limit.get("height_m") and height > limit["height_m"] + 0.05:
            over["height_m"] = {"own": round(height, 1), "schedule": limit["height_m"]}
        if limit.get("fsr") and fsr > limit["fsr"] + 0.005:
            over["fsr"] = {"own": fsr, "schedule": limit["fsr"]}
    return {"assessed": True, "own": True, "from": "the planner's own height and footprint", "storeys": storeys, "height_m": round(height, 1),
            "gfa_m2": gfa, "fsr": fsr, "homes": homes, "plate_m2": round(plate, 1), "coverage": round(cover, 3), "rule_ids": [], "over": over}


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


def _adjoining_groups(lots: list[dict]) -> list[list[int]]:
    """The lots that share a lot line, grouped (indices into `lots`): `assembly.merge_rings` is asked of each pair whose
    outlines come within a metre of each other, and the pairs it merges are joined."""
    from .assembly import merge_rings
    n = len(lots)
    parent = list(range(n))

    def find(i: int) -> int:
        while parent[i] != i:
            parent[i] = parent[parent[i]]
            i = parent[i]
        return i

    boxes = [(min(p[0] for p in x["ring_m"]), min(p[1] for p in x["ring_m"]), max(p[0] for p in x["ring_m"]), max(p[1] for p in x["ring_m"])) for x in lots]
    for i in range(n):
        for j in range(i + 1, n):
            a, b = boxes[i], boxes[j]
            if a[0] > b[2] + 1 or b[0] > a[2] + 1 or a[1] > b[3] + 1 or b[1] > a[3] + 1 or find(i) == find(j):
                continue
            try:
                merge_rings([lots[i]["ring_m"], lots[j]["ring_m"]])
            except ValueError:
                continue
            parent[find(i)] = find(j)
    groups: dict[int, list[int]] = {}
    for i in range(n):
        groups.setdefault(find(i), []).append(i)
    return list(groups.values())


def _assemblies(lots: list[dict], P, tested: str | None, own: dict | None, tenure: str, on: date, rules: list[Rule], cache: dict) -> list[dict[str, Any]]:
    """The chosen lots that adjoin, each group read as one site for the new development (1 Dec 2026, Kai: "when two
    sites are combined, the combined lots should be considered as one property for the new development"). The group's
    outline is `assembly.merge_lonlat`'s, its frontage the shorter side of that outline's equivalent rectangle, and it
    is read once, under the tested district or the planner's own envelope, as one lot is. Each member lot carries
    `assembly` (the group's id) and keeps its own reading as zoned: today the lots are separate parcels. A group whose
    outlines do not merge is left as separate lots."""
    from .assembly import merge_lonlat
    out = []
    for group in _adjoining_groups(lots):
        if len(group) < 2:
            continue
        members = [lots[i] for i in group]
        try:
            res = merge_lonlat([x["ring_lonlat"] for x in members])
            m = parcel_metrics(res["polygon_lonlat"])
        except (ValueError, ZeroDivisionError):
            continue
        districts = [x["district"] for x in members]
        one = all(d == districts[0] for d in districts)
        short, long_ = sorted((m["frontage_m"], m["depth_m"]))
        aid = "assembly:" + "+".join(x["id"] for x in members)
        site = {"id": aid, "municipality": "City of Vancouver", "zoning_district": districts[0] if one else next((d for d in districts if d), None),
                "site_area_m2": res["area_m2"], "frontage_m": short, "depth_m": long_, "reading_as": {"tenure": tenure}}
        cd1 = members[0].get("cd1") if one else None
        if cd1 is not None:
            site["cd1_bylaw_number"] = cd1
        zoned = _yield(site, on, rules, cache) if (one and districts[0]) else None
        test = _yield(dict(site, tested_district=tested), on, rules, cache) if (tested and site["zoning_district"]) else None
        own_y = _own_envelope(site, own, test or zoned, on, rules) if own else None
        scen = own_y or test
        if not scen:
            continue
        ring_m = [[round(x, 2), round(y, 2)] for x, y in (P(float(q[0]), float(q[1])) for q in res["polygon_lonlat"][:-1])]
        a = {"id": aid, "lots": [x["id"] for x in members], "addresses": [x["address"] for x in members], "districts": districts, "one_district": one,
             "area_m2": res["area_m2"], "frontage_m": short, "depth_m": long_, "ring_m": ring_m,
             "shared_m": round(sum(s["length_m"] for s in res["shared"]), 1), "holes_m2": res["holes"], "overlap_m2": res["overlap_m2"],
             "ground_m": round(sum(x["ground_m"] for x in members) / len(members), 1),
             "as_zoned": zoned, "tested": test, "own": own_y, "scenario": scen}
        if scen.get("assessed") and scen.get("plate_m2") and scen.get("height_m"):
            a["envelope_scenario"] = {"ring": _shrunk(ring_m, scen["plate_m2"] / res["area_m2"]), "height_m": scen["height_m"]}
        for x in members:
            x["assembly"] = aid
            x.pop("envelope_scenario", None)
        out.append(a)
    return out


def read(data: dict, on: date, tested: str | None = None, selected: list | None = None, tenure: str = "other",
         rules: list[Rule] | None = None, own: dict | None = None, assemble: bool = False) -> dict[str, Any]:
    """The area lot by lot. `selected` is the ids of the lots the tested district is applied to (None: every lot);
    the others keep their own zoning in the scenario. `tenure` is who the lots are read for (suggest.reading_as).
    `assemble`: the selected lots that share a lot line are read as one site in the scenario (`_assemblies`); as
    zoned, every lot stays a parcel of its own."""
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
    # the ground (1 Dec 2026): the contours in the area's metres, and for any point the elevation of the nearest
    # contour, taken above the lowest one in view, so a lot and what stands on it sit on the slope
    contours = []
    for c in data.get("contours") or []:
        pts = [[round(x, 2), round(y, 2)] for x, y in (P(float(q[0]), float(q[1])) for q in c.get("points") or [])]
        if len(pts) >= 2 and isinstance(c.get("elevation_m"), (int, float)):
            contours.append({"elevation_m": float(c["elevation_m"]), "points_m": pts, "points": c["points"]})
    low = min((c["elevation_m"] for c in contours), default=0.0)
    samples = [(x, y, c["elevation_m"]) for c in contours for x, y in c["points_m"][::3]]

    def ground_at(x: float, y: float) -> float:
        if not samples:
            return 0.0
        return round(min(samples, key=lambda s: (s[0] - x) ** 2 + (s[1] - y) ** 2)[2] - low, 1)

    streets = []
    for s in data.get("streets") or []:
        pts = [[round(x, 2), round(y, 2)] for x, y in (P(float(q[0]), float(q[1])) for q in s.get("points") or [])]
        if len(pts) >= 2:
            mid = pts[len(pts) // 2]
            streets.append({"name": s.get("name") or "", "use": s.get("use"), "points_m": pts, "ground_m": ground_at(mid[0], mid[1])})
    trees = []
    for t in data.get("trees") or []:
        try:
            x, y = P(float(t["point"][0]), float(t["point"][1]))
        except (KeyError, TypeError, ValueError, IndexError):
            continue
        hgt = t.get("height_m") or TREE_HEIGHT_UNKNOWN_M
        trees.append({"x": round(x, 2), "y": round(y, 2), "point": t["point"], "height_m": round(hgt, 1), "height_given": bool(t.get("height_m")),
                      "crown_m": round(hgt * TREE_CROWN_SHARE, 1), "diameter_cm": t.get("diameter_cm"), "name": t.get("name"), "ground_m": ground_at(x, y)})
    chosen = None if selected is None else {str(s) for s in selected}
    # the transit-oriented tiers: read where the stations came with the area (a failed fetch leaves them unread, and the
    # assumptions say so), at the Province's minimums in force on the date
    from . import suggest
    stations = data.get("stations") if isinstance(data.get("stations"), list) else None
    p_toa = suggest._params(rules, on, TOA_RULE, "*") if stations else None
    toa_read = bool(stations and p_toa)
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
        # the planner's own height and footprint, where given, stand in for the schedule's on the lots chosen
        own_y = _own_envelope(site, own, test or zoned, on, rules) if (own and is_sel) else None
        scen = own_y or (test if test else z)
        # the lot's transit-oriented tier and the Province's minimum for it, beside the zoning in force: a column of its
        # own (Kai, 5 Dec 2026), never folded into the tested one
        toa = None
        if toa_read:
            half = max(math.hypot(x - sum(q[0] for q in ring_m) / len(ring_m), y - sum(q[1] for q in ring_m) / len(ring_m)) for x, y in ring_m)
            t = toa_of(stations, poly, (cen[1], cen[0]), half)
            if t:
                toa = {**t, "where": (p_toa.get("tiers_where") or {}).get(t["tier"]) or f"{TOA_BAND_WORDS.get(t['tier'], '')} of a SkyTrain station".strip(),
                       "storeys": (p_toa.get("tiers_storeys") or {}).get(t["tier"]),
                       "fsr": (p_toa.get("tiers_fsr") or {}).get(t["tier"])}
        toa_y = _toa_yield(site, toa["tier"], zoned, p_toa, on, rules) if toa else None
        lot = {"id": lot_id, "index": i, "address": civic_address(p.get("civic_number"), p.get("streetname")) or None, "district": district,
               "toa": toa, "toa_min": toa_y or z,
               "cd1": cd1, "area_m2": m["area_m2"], "frontage_m": short, "depth_m": long_, "ring_m": ring_m, "selected": bool((tested or own_y) and is_sel),
               "ground_m": ground_at(sum(q[0] for q in ring_m) / len(ring_m), sum(q[1] for q in ring_m) / len(ring_m)),
               # the same outline as the City gives it, for a map: [lon, lat]
               "ring_lonlat": [[round(float(q[0]), 7), round(float(q[1]), 7)] for q in poly], "centre_lonlat": [round(cen[0], 7), round(cen[1], 7)],
               "as_zoned": z, "tested": test, "own": own_y, "scenario": scen,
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
    groups = _assemblies([x for x in lots if x["selected"]], P, tested, own, tenure, on, rules, cache) if (assemble and (tested or own)) else []
    # in the scenario an assembly is one property: its members' own readings give way to the assembly's
    as_zoned, scenario = _totals(lots, "as_zoned"), _totals([x for x in lots if not x.get("assembly")] + groups, "scenario")
    area_all = sum(x["area_m2"] for x in lots)
    floor_today = sum(x["existing"]["floor_m2_rough"] for x in lots)
    by_district: dict[str, dict] = {}
    for x in lots:
        d = by_district.setdefault(x["district"] or "not found", {"district": x["district"] or "not found", "lots": 0, "area_m2": 0.0, "assessed": 0, "homes": 0})
        d["lots"] += 1
        d["area_m2"] = round(d["area_m2"] + x["area_m2"], 1)
        d["assessed"] += 1 if x["as_zoned"]["assessed"] else 0
        d["homes"] += x["as_zoned"]["homes"] if x["as_zoned"]["assessed"] else 0
    scenario_on = bool(tested or any(x.get("own") for x in lots))
    in_toa = [x for x in lots if x.get("toa")]
    toa_totals = _totals(lots, "toa_min") if in_toa else None
    if toa_totals:
        # what the tier minimums add to the zoning in force, as the tested column's change is said
        toa_totals["change"] = {k: (round(toa_totals[k] - as_zoned[k], 2 if k == "fsr" else 1 if k == "homes_per_ha" else 0)
                                    if isinstance(toa_totals.get(k), (int, float)) and isinstance(as_zoned.get(k), (int, float)) else None)
                                for k in ("homes", "floor_m2", "people", "fsr", "homes_per_ha")}
    change = None
    if scenario_on:
        change = {k: (scenario[k] - as_zoned[k]) if isinstance(scenario.get(k), (int, float)) and isinstance(as_zoned.get(k), (int, float)) else None
                  for k in ("homes", "floor_m2", "people", "fsr", "homes_per_ha")}
        for k in ("fsr", "homes_per_ha"):
            if change[k] is not None:
                change[k] = round(change[k], 2 if k == "fsr" else 1)
    from .rules_loader import stamp
    return {
        "as_of": on.isoformat(), "stamp": stamp(rules, on)["stamp"], "persons_per_home": PERSONS_PER_HOME,
        "center": {"lat": lat0, "lon": lon0}, "radius_m": data.get("radius_m"),
        "tested": tested or None, "own": ({"height_m": own.get("height_m"), "coverage": own.get("coverage")} if own else None), "tenure": tenure, "lots": lots,
        "assemblies": groups,
        "selected": sum(1 for x in lots if x["selected"]),
        "totals": {"lots": len(lots), "lot_area_m2": round(area_all, 1), "as_zoned": as_zoned, "scenario": scenario if scenario_on else None, "change": change,
                   "toa": toa_totals,
                   "existing": {"buildings": sum(x["existing"]["buildings"] for x in lots), "floor_m2_rough": round(floor_today),
                                "fsr_rough": round(floor_today / area_all, 2) if area_all else None}},
        # the transit-oriented reading: whether it was read, how many lots fall in a tier and in which, and the stations
        # near enough for their rings to touch the area (the map draws them)
        "toa": {"read": toa_read, "rule_id": TOA_RULE, "lots": len(in_toa),
                "tiers": sorted({x["toa"]["tier"] for x in in_toa}),
                "stations": stations_near(stations or [], lat0, lon0, (data.get("radius_m") or 250) + STATIONS_NEAR_M - 200) if stations else []},
        "by_district": sorted(by_district.values(), key=lambda d: -d["area_m2"]),
        "streets": streets, "contours": contours, "trees": trees,
        "ground": {"lowest_m": low if contours else None, "highest_m": max((c["elevation_m"] for c in contours), default=None), "contours": len(contours)},
        "assumptions": [
            "Capacity under the written rules, not a forecast: no lot is assumed to redevelop, and a tested district is not a rezoning anyone has supported.",
            f"People are homes times {PERSONS_NOTE}.",
            "The homes are what each lot's floor area holds at the tool's starting bedroom mix and its smallest home sizes plus a tenth; no floor plan is laid out, so a single lot read at stop 02 may place fewer.",
            "A lot's frontage is taken as the shorter side of its equivalent rectangle; no street is read for each lot.",
            "Density is over the lots' own area: streets and lanes are left out.",
            "What stands today is the City's 2009 building footprints, a floor roughly every 3 m of their height.",
            "A lot whose district the rules do not hold, and every CD-1, is counted as not assessed, never as zero.",
            # 5 Dec 2026, the planner's walk-through: lots by a station were read on their schedule alone with nothing said;
            # the same day (the wish list's piece 4) each lot's tier is read from the SkyTrain stations, and said how
            *(["A lot's transit-oriented tier is the distance from its nearest edge to the City's point for the nearest SkyTrain station: within 200 m tier 1, 200 to 400 m tier 2, 400 to 800 m tier 3 (bc.toa.minimum_density). It is a suggestion to confirm on the City's TOA map, which measures from the station as the Province draws it. Bus exchanges (tiers 4 and 5) are not in the City's station data and are not read.",
               "The transit-oriented column gives each lot, as it stands, the Province's minimum for its tier, a floor the City may not refuse: the tier's floor space ratio on the lot's area, in as few storeys as the plate its own schedule's yards leave will take, never more than the tier's storeys. A lot outside every tier, or whose zoning in force already allows more, keeps its reading as zoned. The City's Transit-Oriented Areas Rezoning Policy decides the building's form and the site it needs; it is not read here, and a minimum is not a rezoning anyone has supported."]
              if toa_read else
              ["The Province's transit-oriented area minimums, around SkyTrain stations and bus exchanges, are not read here: the City's station data did not come with this area. A lot inside one may be allowed more height and density than its district schedule shows; the City's map says which lots are in one."]),
            "The envelopes drawn are schematic: each lot's outline shrunk to its plate's area, at the height its schedule allows.",
            "Where a planner sets a height and a footprint of their own, the floors are that height over 3.3 m, the floor area the footprint times the floors, and the homes what that floor holds: arithmetic on their figures, not anything a schedule allows.",
            "The ground is the City's 1 m contours; a lot is set at the level of the contour nearest its centre, so it is drawn flat at that level.",
            *(["Chosen lots that share a lot line are read as one site in the tested column: their outlines merged, the frontage the shorter side of the merged outline's equivalent rectangle, and one building on it. As zoned, each stays a parcel of its own. A consolidation is a proposal: the parcels are separate until the City approves one. Chosen lots that touch no other are read by themselves."] if groups else []),
            f"The trees are the City's public-trees inventory (street and park trees; trees on private lots are not in it), drawn at the height it records with a crown {TREE_CROWN_SHARE:g} of that height across, a placeholder; a tree with no recorded height is drawn at {TREE_HEIGHT_UNKNOWN_M:g} m.",
        ],
        "sources": ["City of Vancouver Open Data: property parcel polygons, zoning districts and labels, building footprints 2009, public streets, elevation contour lines 1 metre, public trees (Open Government Licence, Vancouver)"],
    }
