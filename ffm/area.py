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
import re
from datetime import date
from typing import Any

from .lookup import TOA_BAND_WORDS, civic_address, parcel_metrics, project, ring_area
from .rules_loader import Rule, load_rules

PERSONS_PER_HOME = 2.1
PERSONS_NOTE = ("2.1 people a home: the City of Vancouver's average household size as recalled from the 2021 Census, typed from recollection and to confirm; "
                "new homes of a different size mix will differ")
MAX_LOTS = 320
STOREY_M = 3.0
# what stands today counts a storey for each whole 3 m of the height the floors stand in, with half a metre's grace (a
# 10.9 m flat roof is three storeys, not four; the planner's test of 8 Dec 2026 read 2,059 m² on a 567 m² lot by rounding)
EXISTING_WORDS = "the City's 2009 footprints, a storey for each whole 3 m of wall height"


def _storeys_in(wall_m: float | None) -> int:
    return max(1, int(((wall_m or STOREY_M) + 0.5) // STOREY_M))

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
            # the sidewalks (8 Dec 2026, Kai: "also sidewalks"): the City's sidewalk inventory, one line a side of a block
            fsw = outer.submit(within, SIDEWALK_DATASET, r + 20, 3)
            parcels, zoning, buildings = fp.result(), fz.result(), fb.result()
            try:
                sidewalks = sidewalks_from(fsw.result())
            except (OSError, ValueError):
                sidewalks = []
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
                "streets": streets, "contours": contours, "trees": trees, "sidewalks": sidewalks, "stations": stations, "capped": len(parcels) >= 300}


SIDEWALK_DATASET = "sidewalk-condition-rating"     # the City's sidewalks, each side of each block as a line, with a condition rating
SIDEWALK_WIDTH_M = 1.8      # drawn at this width: the inventory gives no width, so a placeholder (the City's usual residential sidewalk)


def sidewalks_from(records: list[dict]) -> list[dict[str, Any]]:
    """The City's sidewalks as lines, [{block, rating, points: [[lon, lat], ...]}]: the inventory's line for each side of
    a block (its hundred block names the street and the side, "900 E 19TH AV S"), a line a part where it has several."""
    out = []
    for s in records:
        geom = ((s.get("geom") or {}).get("geometry") or {})
        coords = geom.get("coordinates") or []
        parts = coords if geom.get("type") == "MultiLineString" else [coords]
        for part in parts:
            if len(part or []) < 2:
                continue
            out.append({"block": str(s.get("hundred_block") or "").strip() or None, "rating": s.get("sidewalk_condition_index_rating") or None,
                        "points": [[round(float(p[0]), 7), round(float(p[1]), 7)] for p in part]})
    return out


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


ROOF_SLOPE_DEG = (10.0, 60.0)     # a pitch outside this is read as flat: the City's median slope over a roof part
HOUSE_ROOF_MAX_M2 = 300.0         # a Complex or Flat record this small that still slopes is a house's roof, drawn hipped


def _roof_of(record: dict) -> dict[str, Any] | None:
    """A sloped roof from the City's 2009 footprints (8 Dec 2026, Kai: "show the roofs on the houses"; widened the same
    day: "the roofs are currently not shown for all buildings"): {"pitch_deg", "form"}, the roof part's median slope,
    and the record's hgt_agl (its top above its base) is the ridge. A Pitched record is a gable ("gable"); a Complex
    record, or a Flat one whose median slope is still 10° or more, on a footprint of a house's size
    (HOUSE_ROOF_MAX_M2) is drawn hipped ("hip"), the nearest plain roof to a house's several slopes. None otherwise: a
    flat roof, or a large building, drawn flat at its height as before."""
    try:
        s = float(record.get("med_slope"))
    except (TypeError, ValueError):
        return None
    if not ROOF_SLOPE_DEG[0] <= s <= ROOF_SLOPE_DEG[1]:
        return None
    kind = str(record.get("rooftype") or "").strip().lower()
    if kind == "pitched":
        return {"pitch_deg": round(s, 1), "form": "gable"}
    try:
        small = float(record.get("area_m2")) <= HOUSE_ROOF_MAX_M2
    except (TypeError, ValueError):
        small = False
    return {"pitch_deg": round(s, 1), "form": "hip"} if kind in ("complex", "flat") and small else None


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
            v = y.get("variance")
            if v and y.get("storeys") and y.get("gfa_m2"):
                # the suggestion stood on the Director's height variance (RM-4 social housing, s.3.1.2.11): the area's
                # outright reading is the outright height's whole floors on the same plate; the variance is "the most it
                # allows" (`_most_yield`), never outright (9 Dec 2026, the planner's second walk)
                f2f = suggest.ASSUMPTIONS["floor_to_floor_m"][0]
                n0 = int(y["storeys"])
                n = max(1, min(n0, int(float(v["outright_height_m"]) // f2f + 1e-9)))
                # the floors the plate holds at that height, never more than the FSR's floor area
                g = round(min(float(p.get("area_m2") or 0) * n, float(y["gfa_m2"]))) or round(float(y["gfa_m2"]) * n / n0)
                k = g / float(y["gfa_m2"])
                y = dict(y, outright=True, storeys=n, height_m=round(n * f2f, 1), gfa_m2=g,
                         fsr=round(g / float(site["site_area_m2"]), 2), homes=int(round(float(y.get("homes") or 0) * k)) or None,
                         **{"from": f"the district schedule at its outright height of {float(v['outright_height_m']):g} m; "
                                    f"{float(v['height_m']):g} m is a variance for 100% social housing ({v['clause']})"})
            cache[key] = {"assessed": bool(y.get("outright")), "from": y.get("from"), "storeys": y.get("storeys"), "height_m": y.get("height_m"),
                          "gfa_m2": y.get("gfa_m2"), "fsr": y.get("fsr"), "homes": y.get("homes") or 0, "plate_m2": p.get("area_m2"), "rule_ids": y.get("rule_ids") or [],
                          # the yards the plate was read inside, for drawing them on the lot (8 Dec 2026)
                          "setbacks_m": dict(p["setbacks_m"]) if isinstance(p.get("setbacks_m"), dict) else None,
                          "yards_from": p.get("yards_from"), "placeholder_yards": list(p.get("placeholder_yards") or []),
                          "exterior_side_m": _exterior_side(site, on, rules)}
        except (ValueError, KeyError, TypeError, ZeroDivisionError):
            cache[key] = None
    return cache[key]


def _exterior_side(site: dict, on: date, rules: list[Rule]) -> float | None:
    """The exterior side yard the schedule sets for a corner site (`exterior_side_yard` {share_of_width, min_m, max_m}),
    on the lot's frontage as the width, as `checks.exterior_side_yard` works it; None where the schedule sets none. Set
    where the lot's box has a flanking street (`_yards_on`)."""
    from . import suggest
    r = suggest._district_rule(rules, on, "district_setbacks", suggest.district_of(site))
    e = (r[1] if r else {}).get("exterior_side_yard")
    if not isinstance(e, dict):
        return None
    m = float(e.get("share_of_width") or 0) * float(site.get("frontage_m") or 0)
    if e.get("min_m") is not None:
        m = max(m, float(e["min_m"]))
    if e.get("max_m") is not None:
        m = min(m, float(e["max_m"]))
    return round(m, 2) if m > 0 else None


LIMITS = ("outright", "most")     # how a tested district is read: its outright figures, or the most its clauses allow


def _most_yield(site: dict, outright: dict | None, on: date, rules: list[Rule]) -> dict[str, Any] | None:
    """A lot read at the most the tested schedule allows (8 Dec 2026, Kai: "if testing rezoning to midrise or highrise,
    introduce option for planner to select max density/height or input their own numbers"): the higher of the outright
    figure and what the Director of Planning may allow, each for the tenure the lots are read for (the rental and social
    housing figures only for those tenures, as `checks.fsr_limit` and `checks.height_limit` read them), with the clauses
    named. The storeys are the whole floors of the tool's floor to floor that height holds (the schedule's storey cap
    where the outright height stands), the floor area the plate the yards leave times the storeys, capped by the FSR.
    `outright` is the lot's outright reading under the same schedule, for its plate and yards. None where the schedule
    gives this lot nothing higher than outright, or the lot was not read."""
    from . import suggest
    from .checks import fsr_limit, height_limit
    if not (outright and outright.get("assessed") and outright.get("plate_m2")):
        return None
    district = suggest.district_of(site)
    r_fsr = suggest._district_rule(rules, on, "district_outright_fsr", district)
    r_h = suggest._district_rule(rules, on, "district_outright_height", district)
    if not (r_fsr and r_h):
        return None
    probe = suggest._probe(site, r_fsr[1])
    fl, hl = fsr_limit(site, probe, r_fsr[1]), height_limit(site, probe, r_h[1])
    area = float(r_fsr[1].get("fsr_site_area_m2") or site["site_area_m2"])
    f2f = suggest.ASSUMPTIONS["floor_to_floor_m"][0]
    clauses = []
    fsr = fl.get("max")
    if fl.get("discretionary") and (fsr is None or fl["discretionary"] > fsr):
        fsr = fl["discretionary"]
        clauses.append(f"FSR {fsr:g}: {fl['discretionary_clause']}, the Director of Planning's to allow")
    height, storeys_cap = hl.get("max"), hl.get("storeys")
    if hl.get("discretionary") and (height is None or hl["discretionary"] > height):
        height, storeys_cap = hl["discretionary"], None
        clauses.append(f"{height:g} m: {hl['discretionary_clause']}" + (", for social housing" if hl.get("discretionary_social") else "") + ", the Director of Planning's to allow")
    if fsr is None or height is None:
        return None
    storeys = max(1, int(float(height) // f2f + 1e-9))
    if storeys_cap:
        storeys = min(storeys, int(storeys_cap))
    plate = float(outright["plate_m2"])
    cap = fl["floor_area_cap"] if fl.get("floor_area_cap") is not None else float(fsr) * area
    gfa = round(min(plate * storeys, cap))
    governs = "the yards and the height govern"
    if plate * storeys > cap:
        # the FSR governs: the floors that floor area needs on the plate, not a tower of the height's floors drawn thin
        # (RM-5 on a 370 m² lot: 58 m held 17 floors of 33 m² each)
        storeys = max(1, math.ceil(gfa / plate - 1e-9))
        plate = gfa / storeys
        governs = f"the FSR governs, so {storeys} storeys of the plate the yards leave, under the {float(height):g} m allowed"
    if gfa <= (outright.get("gfa_m2") or 0) + 0.5 and storeys <= (outright.get("storeys") or 0):
        return None
    return dict(outright, most=True, storeys=storeys, height_m=round(storeys * f2f, 1), gfa_m2=gfa, fsr=round(gfa / float(site["site_area_m2"]), 2),
                homes=_homes_for(gfa, site.get("zoning_district"), on, rules), plate_m2=round(plate, 1), limit_fsr=float(fsr), limit_height_m=float(height), clauses=clauses,
                rule_ids=[r_h[0], r_fsr[0]], outright={k: outright.get(k) for k in ("storeys", "height_m", "gfa_m2", "fsr", "homes")},
                **{"from": f"the most the schedule allows ({'; '.join(clauses) or 'its outright figures'}); {governs}"})


def _own_envelope(site: dict, own: dict, limit: dict | None, on: date, rules: list[Rule]) -> dict[str, Any] | None:
    """A lot read under the planner's own height and footprint instead of a schedule's (1 Dec 2026, Kai: "allow
    planners to edit heights and footprints of proposed rezonings so they can test what the neighbourhood
    characteristic would be like"). `own` is {"height_m", "coverage"} (the share of the lot the building stands on).
    Arithmetic, not a rule: the floors are the height over the tool's floor-to-floor height, the floor area the
    footprint times the floors, the homes what that floor holds at the tool's starting mix. `limit` is the lot's
    reading under the tested schedule (or its own): where the planner's figures go past it, `over` says by how much,
    so a made-up envelope is never mistaken for one a schedule allows."""
    from . import suggest
    f2f, storeys, height, cover = _own_figures(own, suggest.ASSUMPTIONS["floor_to_floor_m"][0])
    if not storeys or cover <= 0:
        return None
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
            "floor_to_floor_m": round(f2f, 2), "by": "storeys" if own.get("storeys") else "height",
            "gfa_m2": gfa, "fsr": fsr, "homes": homes, "plate_m2": round(plate, 1), "coverage": round(cover, 3), "rule_ids": [], "over": over}


def _own_figures(own: dict, f2f_default: float) -> tuple[float, int, float, float]:
    """The planner's own envelope as (floor to floor, storeys, height, footprint share). Given by its storeys (and a
    floor-to-floor height, else the tool's), the height is the storeys times the floor-to-floor; given by its total
    height, the storeys are the whole floors that height holds. Storeys 0 where neither is given."""
    def num(k: str) -> float:
        try:
            v = float(own.get(k) or 0)
        except (TypeError, ValueError):
            return 0.0
        return v if math.isfinite(v) and v > 0 else 0.0
    f2f = num("floor_to_floor_m")
    f2f = min(max(f2f, 2.4), 8.0) if f2f else f2f_default
    cover = min(num("coverage"), 1.0)
    n = int(num("storeys"))
    if n:
        n = min(n, 60)
        return f2f, n, round(n * f2f, 1), cover
    height = num("height_m")
    if not height:
        return f2f, 0, 0.0, cover
    return f2f, max(1, int(height // f2f + 1e-9)), height, cover


# ---------------------------------------------------------------- an architect's scheme, stood on the planner's map

SCHEME_STATUS_ORDER = ("fail", "conditional", "uncertain", "pass")


def _scheme_limits(site: dict, on: date, rules: list[Rule]) -> dict[str, Any] | None:
    """A schedule's limits for a lot, as `checks` reads them: the FSR and height allowed outright (and in storeys),
    and what the Director of Planning may allow above each, with the clause. None where the rules hold no schedule."""
    from . import suggest
    from .checks import fsr_limit, height_limit
    district = suggest.district_of(site)
    if not district:
        return None
    r_fsr = suggest._district_rule(rules, on, "district_outright_fsr", district)
    r_h = suggest._district_rule(rules, on, "district_outright_height", district)
    if not (r_fsr or r_h):
        return None
    probe = suggest._probe(site, r_fsr[1] if r_fsr else None)
    fl = fsr_limit(site, probe, r_fsr[1]) if r_fsr else {}
    hl = height_limit(site, probe, r_h[1]) if r_h else {}
    return {"fsr": fl.get("max"), "fsr_more": fl.get("discretionary"), "fsr_clause": fl.get("discretionary_clause"), "fsr_short": fl.get("short"),
            "height_m": hl.get("max"), "storeys": hl.get("storeys"), "height_more": hl.get("discretionary"), "height_clause": hl.get("discretionary_clause"),
            "rule_ids": [r[0] for r in (r_fsr, r_h) if r]}


def _against(value: float | None, limit: float | None, more: float | None, clause: str | None, unit: str, tol: float) -> tuple[str, str]:
    """A scheme's figure against a limit and what may be allowed above it: (status, words)."""
    fmt = lambda v: f"{v:g}{unit}"
    if value is None:
        return "uncertain", "the scheme does not say"
    if limit is None and more is None:
        return "uncertain", "the schedule sets no figure the rules hold"
    if limit is not None and value <= limit + tol:
        return "pass", f"within {fmt(limit)}"
    if more is not None and value <= more + tol:
        return "conditional", f"over {fmt(limit)} outright; up to {fmt(more)} is the Director of Planning's to allow ({clause or 'the schedule'})"
    return "fail", f"over {fmt(limit if limit is not None else more)}" + (f", and over the {fmt(more)} the Director may allow" if more is not None and limit is not None else "")


def _yards_framed(frame: dict, P, U, y: dict | None, district: str | None, streets: list[dict] | None = None,
                  front_street: str | None = None) -> dict[str, Any] | None:
    """A reading's yards set off a scheme's own lot, in its own frame (`package.geo.frame`: the street along x at y = 0):
    the front yard off the street, the rear off the far side, a side yard each end, as a box on the lot's extent; in the
    shape `_yards_on` gives, in the area's metres. An end with another named street along it (a corner's flanking street)
    takes the schedule's exterior side yard. None where the reading carries no yards or they leave no box."""
    sb = (y or {}).get("setbacks_m")
    box = frame.get("box_m")
    if not isinstance(sb, dict) or not box or not all(isinstance(frame.get(k), list) for k in ("origin", "x", "y")):
        return None
    o = P(float(frame["origin"][0]), float(frame["origin"][1]))
    step = float(frame.get("step_m") or 1.0)
    ex = [(a - b) / step for a, b in zip(P(float(frame["x"][0]), float(frame["x"][1])), o)]
    ey = [(a - b) / step for a, b in zip(P(float(frame["y"][0]), float(frame["y"][1])), o)]
    to_m = lambda a, b: [round(o[0] + a * ex[0] + b * ey[0], 2), round(o[1] + a * ex[1] + b * ey[1], 2)]
    x0, y0, x1, y1 = (float(v) for v in box)
    f, r, s = (float(sb.get(k) or 0) for k in ("front", "rear", "side"))
    ext = (y or {}).get("exterior_side_m")
    others = [q["points_m"] for q in streets or [] if q.get("use") != "lane" and len(q.get("points_m") or []) >= 2 and not _same_street(q.get("name"), front_street)]
    flank = [bool(ext is not None and others) and min(_street_gap(tuple(to_m(e, (y0 + y1) / 2)), pts) for pts in others) <= FLANK_M for e in (x0, x1)]
    sl, sr = (float(ext) if flank[i] else s for i in (0, 1))
    if (x1 - x0) - sl - sr < 1.0 or (y1 - y0) - f - r < 1.0:
        return None
    ring = [to_m(x0 + sl, y0 + f), to_m(x1 - sr, y0 + f), to_m(x1 - sr, y1 - r), to_m(x0 + sl, y1 - r)]
    mx, my = (x0 + x1) / 2, (y0 + y1) / 2
    out = {"ring": ring, "ring_lonlat": [[round(c, 7) for c in U(px, py)] for px, py in ring], "area_m2": round(((x1 - x0) - sl - sr) * ((y1 - y0) - f - r), 1),
           "front_m": f, "rear_m": r, "side_m": s, "district": district, "from": (y or {}).get("yards_from"),
           "placeholder": list((y or {}).get("placeholder_yards") or []), "framed": True, "front_street": front_street,
           "marks": {"front": to_m(mx, y0 + f / 2), "rear": to_m(mx, y1 - r / 2), "side": to_m(x0 + sl / 2, my) if sl <= sr else to_m(x1 - sr / 2, my)}}
    if max(sl, sr) > s:
        out["exterior_side_m"] = max(sl, sr)
        out["marks"]["exterior_side"] = to_m(x1 - sr / 2, my) if sl <= sr else to_m(x0 + sl / 2, my)
    return out


def _placeholder_words(keys: list) -> str:
    ks = [str(k) for k in keys]
    many = len(ks) > 1
    return f"the {' and '.join(ks)} yard{'s are' if many else ' is'} the tool's placeholder{'s' if many else ''}, not the schedule's"


def _first_m(text: str | None, pattern: str) -> float | None:
    m = re.search(pattern, text or "")
    return float(m.group(1)) if m else None


def _siting_rows(d: str, on: date, rules: list[Rule], masses: list[dict], lot_ring: list | None, axes: tuple | None,
                 area: float, frontage: float | None, cover: float) -> list[dict[str, Any]]:
    """The siting checks a planner runs first (9 Dec 2026, the planner's second walk, feature 3), from the district's own
    setbacks and height rules: site coverage, building depth, the distance between buildings on the site, the site's
    frontage and area, and the north envelope (RM-4 s.3.1.2.8). Each row only where the schedule sets the figure; a
    figure the rules hold only in words (a `*_note`) is read from its words and says so."""
    from . import suggest
    rs = suggest._district_rule(rules, on, "district_setbacks", d)
    rh = suggest._district_rule(rules, on, "district_outright_height", d)
    sb, hp = (rs[1] if rs else {}), (rh[1] if rh else {})
    rows: list[dict[str, Any]] = []
    ground = [m["tiers"][0]["ring"] if m.get("tiers") else m["ring"] for m in masses]
    cov = sb.get("max_site_coverage")
    if cov and area:
        share = cover / area
        rows.append({"figure": "Coverage", "scheme": round(share, 3), "limit": cov, "status": "pass" if share <= float(cov) + 0.005 else "fail",
                     "words": f"{share:.0%} of the site against the {float(cov):.0%} the schedule allows ({rs[0]})"})
    # building depth: the footprint's extent from the front to the rear, against a depth the schedule sets in words
    note = sb.get("building_depth_note")
    if note and axes:
        _, ax_v, site_depth = axes
        ext = [p[0] * ax_v[0] + p[1] * ax_v[1] for r in ground for p in r]
        depth = max(ext) - min(ext) if ext else 0.0
        pct, fixed = _first_m(note, r"(\d+(?:\.\d+)?)% of the site depth"), _first_m(note, r"depth (\d+(?:\.\d+)?) m")
        lim = (pct / 100 * site_depth) if pct else fixed
        if lim:
            rows.append({"figure": "Building depth", "scheme": round(depth, 1), "limit": round(lim, 1), "status": "pass" if depth <= lim + 0.05 else "fail",
                         "words": f"{depth:.1f} m deep against {lim:.1f} m (" + (f"{pct:g}% of the site's {site_depth:.1f} m" if pct else "the schedule's figure")
                                  + f"), read from the rule's words: {note.split(' (')[0]}"})
    # separation between principal buildings on one site
    sep = _first_m(sb.get("separation_note"), r"at least (\d+(?:\.\d+)?) m apart")
    if sep:
        if len(ground) > 1:
            gap = min(min(_seg_dist(tuple(p), a[i], a[(i + 1) % len(a)]) for p in b for i in range(len(a)))
                      for j, a in enumerate(ground) for k, b in enumerate(ground) if j != k)
            rows.append({"figure": "Separation", "scheme": round(gap, 1), "limit": sep, "status": "pass" if gap >= sep - 0.05 else "conditional",
                         "words": f"{gap:.1f} m between the buildings against {sep:g} m ({sb['separation_note'].split(', not tested')[0]})"})
        else:
            rows.append({"figure": "Separation", "scheme": None, "limit": sep, "status": "info",
                         "words": f"one building on the site, so the {sep:g} m between principal buildings does not arise"})
    # the site: its area and its frontage against the schedule's
    amin = sb.get("site_area_min") or {}
    if amin.get("m2") and area:
        ok = area >= float(amin["m2"]) - 0.5
        rows.append({"figure": "Site area", "scheme": round(area), "limit": amin["m2"], "status": "pass" if ok else "conditional",
                     "words": f"{area:,.0f} m² against the {float(amin['m2']):,.0f} m² minimum" + (f" for {amin['use']}" if amin.get("use") else "") + f" ({amin.get('clause') or rs[0]})"
                              + ("" if ok else "; the Director of Planning may relax it for a locked-in site")})
    fmax = sb.get("max_site_frontage_m") or (sb.get("site_frontage_max") or {}).get("m")
    fclause = sb.get("max_site_frontage_clause") or (sb.get("site_frontage_max") or {}).get("clause")
    if fmax and frontage:
        ok = frontage <= float(fmax) + 0.05
        var = sb.get("max_site_frontage_variance")
        rows.append({"figure": "Frontage", "scheme": round(frontage, 1), "limit": fmax, "status": "pass" if ok else ("conditional" if var else "fail"),
                     "words": f"{frontage:.1f} m of frontage against the {float(fmax):g} m most" + (f" ({fclause})" if fclause else "")
                              + ("" if ok or not var else f"; may be varied under {var}")})
    # the north envelope: a vertical at the north, northeast or northwest lot line, then a plane into the site
    ne = hp.get("north_envelope")
    if ne and lot_ring and len(lot_ring) >= 3:
        rise = math.tan(math.radians(float(ne["angle_from_vertical_deg"]) - 90.0))
        ring = lot_ring[:-1] if lot_ring[0] == lot_ring[-1] else lot_ring
        ccw = sum(ring[i][0] * ring[(i + 1) % len(ring)][1] - ring[(i + 1) % len(ring)][0] * ring[i][1] for i in range(len(ring))) > 0
        north = []
        for i in range(len(ring)):
            a, b = ring[i], ring[(i + 1) % len(ring)]
            ex, ey = b[0] - a[0], b[1] - a[1]
            L = math.hypot(ex, ey)
            if L < 1.0:
                continue
            nx, ny = (ey / L, -ex / L) if ccw else (-ey / L, ex / L)       # the outward normal
            if ny >= math.cos(math.radians(67.5)):                          # facing north, northeast or northwest
                north.append((a, b))
        if north:
            worst = None
            for m in masses:
                for t in (m.get("tiers") or [m]):
                    top = float(t.get("base_z") or 0) + float(t["height_m"])
                    for p in t["ring"]:
                        dist = min(_seg_dist(tuple(p), a, b) for a, b in north)
                        over = top - (float(ne["vertical_m"]) + dist * rise)
                        if worst is None or over > worst[0]:
                            worst = (over, dist, top)
            ok = worst is None or worst[0] <= 0.05
            rows.append({"figure": "North envelope", "scheme": round(worst[2], 1) if worst else None, "limit": ne["vertical_m"], "status": "pass" if ok else "fail",
                         "words": (f"inside the envelope from {float(ne['vertical_m']):g} m at the {ne['faces']}" if ok
                                   else f"{worst[0]:.1f} m above the envelope {worst[1]:.1f} m in from the {ne['faces']} (the mass's {worst[2]:.1f} m top)")
                                  + f" ({ne['clause']}; the plane read as rising {float(ne['angle_from_vertical_deg']) - 90:g}° from the horizontal, "
                                    "the tool's reading of the schedule's diagram)"})
    return rows


def _scheme_read(scheme: dict, P, U, lots: list[dict], streets: list[dict], tested: str | None, tenure: str, on: date,
                 rules: list[Rule], cache: dict, ground_at, front: str | None = None) -> dict[str, Any] | None:
    """An architect's scheme stood on the planner's area (8 Dec 2026, Kai: "allow architects to send files for testing
    to the city planner"; his choice, "stand it on the map"). `scheme` is what the planner's page takes from the
    architect's package: {label, lot_lonlat, site_area_m2, frontage_m, depth_m, homes, masses: [{footprint_lonlat,
    base_z, height_m, storeys, gfa_m2, tiers?}]}. The masses are turned into the area's metres; the lot is read as one
    site, under the zoning in force on the lots it stands on and, where a district is tested, under that one too; each
    reading sets the scheme's height, storeys, FSR and footprint against the schedule's limits and its yards. Nothing
    here is a design check of the architect's own: the schedule's figures and the yards the tool reads, as the area's
    lots are read. None where the scheme carries no mass on the map."""
    def m_of(ring):
        return [[round(x, 2), round(y, 2)] for x, y in (P(float(q[0]), float(q[1])) for q in ring or [])]
    masses = []
    for m in scheme.get("masses") or []:
        ring = m_of(m.get("footprint_lonlat"))
        if len(ring) < 3:
            continue
        rec = {"ring": ring, "base_z": float(m.get("base_z") or 0), "height_m": float(m.get("height_m") or 0), "storeys": m.get("storeys"), "gfa_m2": m.get("gfa_m2")}
        tiers = [{"ring": m_of(t.get("footprint_lonlat")), "base_z": float(t.get("base_z") or 0), "height_m": float(t.get("height_m") or 0)}
                 for t in m.get("tiers") or [] if len(t.get("footprint_lonlat") or []) >= 3]
        if tiers:
            rec["tiers"] = tiers
        masses.append(rec)
    if not masses:
        return None
    lot_ll = scheme.get("lot_lonlat") if len(scheme.get("lot_lonlat") or []) >= 3 else None
    lot_m = m_of(lot_ll) if lot_ll else None
    # the lots it stands on: those whose centre falls inside the scheme's lot, else the one under the mass's middle
    under = [x for x in lots if lot_ll and _inside(tuple(x["centre_lonlat"]), lot_ll)]
    if not under:
        mid = _centroid(scheme["masses"][0]["footprint_lonlat"])
        under = [x for x in lots if _inside(mid, x["ring_lonlat"])]
    districts = sorted({x["district"] for x in under if x["district"]})
    district = districts[0] if len(districts) == 1 else None
    area = float(scheme.get("site_area_m2") or 0) or (ring_area(lot_m) if lot_m else sum(x["area_m2"] for x in under))
    if lot_ll and not (scheme.get("frontage_m") and scheme.get("depth_m")):
        try:
            pm = parcel_metrics(lot_ll if lot_ll[0] == lot_ll[-1] else lot_ll + [lot_ll[0]])
            short, long_ = sorted((pm["frontage_m"], pm["depth_m"]))
        except (ValueError, ZeroDivisionError):
            short = long_ = math.sqrt(area) if area else 0.0
    else:
        short, long_ = float(scheme.get("frontage_m") or 0), float(scheme.get("depth_m") or 0)
    cd1 = next((x["cd1"] for x in under if x.get("cd1") is not None), None)
    # read for the scheme's own tenure where it says one (its limits are its own), else the planner's
    from .suggest import READ_TENURES
    tenure = scheme.get("tenure") if scheme.get("tenure") in READ_TENURES else tenure
    site = {"id": "scheme", "municipality": "City of Vancouver", "zoning_district": district, "site_area_m2": area,
            "frontage_m": short or 1.0, "depth_m": long_ or 1.0, "reading_as": {"tenure": tenure}}
    if cd1 is not None and district and district.upper().startswith("CD-1"):
        site["cd1_bylaw_number"] = cd1
    ring_m = lot_m or (under[0]["ring_m"] if len(under) == 1 else None)
    # the scheme's own figures: the tallest top of any mass, the most storeys, the floor area over the lot
    top = max(t["base_z"] + t["height_m"] for m in masses for t in (m.get("tiers") or [m]))
    storeys = max((int(m["storeys"]) for m in masses if isinstance(m.get("storeys"), (int, float))), default=None)
    gfa = sum(float(m["gfa_m2"]) for m in masses if isinstance(m.get("gfa_m2"), (int, float))) or None
    ground_ring = [m["tiers"][0]["ring"] if m.get("tiers") else m["ring"] for m in masses]
    cover = sum(ring_area(r) for r in ground_ring)
    homes = scheme.get("homes") if isinstance(scheme.get("homes"), (int, float)) else None
    figures = {"height_m": round(top, 1), "storeys": storeys, "gfa_m2": round(gfa) if gfa else None, "fsr": round(gfa / area, 2) if gfa and area else None,
               "homes": homes, "footprint_m2": round(cover, 1), "coverage": round(cover / area, 3) if area else None, "site_area_m2": round(area, 1)}

    # the lot's axes for the siting checks, from the front every reading takes: (along the front, front to rear, depth)
    frame = scheme.get("frame") if isinstance(scheme.get("frame"), dict) else None
    theirs = scheme.get("front_street") if isinstance(scheme.get("front_street"), str) else None
    own_front = bool(front) and not _same_street(front, theirs)
    fronts_here = _fronts_of([{"ring_m": lot_m or ring_m}], streets) if (lot_m or ring_m) else []
    axes, frontage_along = None, short or None
    try:
        if frame and not own_front and all(isinstance(frame.get(k), list) for k in ("origin", "x", "y")) and frame.get("box_m"):
            o = P(float(frame["origin"][0]), float(frame["origin"][1]))
            ex = P(float(frame["x"][0]), float(frame["x"][1]))
            ey = P(float(frame["y"][0]), float(frame["y"][1]))
            ux, uy = [ex[0] - o[0], ex[1] - o[1]], [ey[0] - o[0], ey[1] - o[1]]
            lx, ly = math.hypot(*ux), math.hypot(*uy)
            x0, y0, x1, y1 = (float(v) for v in frame["box_m"])
            axes = ([ux[0] / lx, ux[1] / lx], [uy[0] / ly, uy[1] / ly], y1 - y0)
            frontage_along = x1 - x0
        elif lot_m or ring_m:
            F = _lot_frame(lot_m or ring_m, streets, front or theirs)
            axes = (F["u"], F["v"], F["depth"])
            frontage_along = F["a"][1] - F["a"][0]
    except (TypeError, ValueError, ZeroDivisionError):
        axes = None

    def reading(basis: str, d: str | None, s: dict) -> dict[str, Any]:
        out: dict[str, Any] = {"basis": basis, "district": d, "rows": [], "yards": None}
        lim = None
        if not d:
            out["rows"].append({"figure": "Zoning", "scheme": None, "limit": None, "status": "uncertain",
                                "words": "the lots under the scheme are in more than one district, or none was found" if basis == "as_zoned" else "no district"})
            out["status"] = "uncertain"
            return out
        lim = _scheme_limits(s, on, rules)
        y = _yield(s, on, rules, cache)
        if not lim:
            out["rows"].append({"figure": "Zoning", "scheme": None, "limit": None, "status": "uncertain",
                                "words": f"the rules hold no {d} schedule, so its limits are not assessed"})
        else:
            st, w = _against(figures["height_m"], lim["height_m"], lim["height_more"], lim["height_clause"], " m", 0.05)
            out["rows"].append({"figure": "Height", "scheme": figures["height_m"], "limit": lim["height_m"], "status": st, "words": w})
            if lim["storeys"] and storeys:
                st, w = _against(storeys, lim["storeys"], None, None, "", 0)
                out["rows"].append({"figure": "Storeys", "scheme": storeys, "limit": lim["storeys"], "status": st, "words": w})
            st, w = _against(figures["fsr"], lim["fsr"], lim["fsr_more"], lim["fsr_clause"], "", 0.005)
            if lim["fsr"] is None and lim.get("fsr_short"):
                w = lim["fsr_short"]
            out["rows"].append({"figure": "FSR", "scheme": figures["fsr"], "limit": lim["fsr"], "status": st, "words": w})
            out["rule_ids"] = lim["rule_ids"]
        # one front: the architect's (their frame, whose street is `front_street`) unless the planner chose another street
        ys = ((_yards_framed(frame, P, U, y, d, streets, theirs) if (frame and not own_front) else None)
              or (_yards_on(ring_m, streets, y, d, U, front or theirs) if (ring_m and y) else None))
        out["yards"] = ys
        if ys:
            # each corner of the footprint outside the box, by how far and into which yard: the box's edges run front,
            # side, rear, side (as both `_yards_framed` and `_yards_on` draw it)
            pts = [p for r in ground_ring for p in r]
            ring_y, into = ys["ring"], {}
            for p in pts:
                if _inside(tuple(p), ring_y):
                    continue
                dd, i = min((_seg_dist(p, ring_y[i], ring_y[(i + 1) % 4]), i) for i in range(4))
                k = ("front", "side", "rear", "side")[i]
                into[k] = max(into.get(k, 0.0), dd)
            into = {k: v for k, v in into.items() if v > 0.3}
            yards = (f"front {ys['front_m']:g} m, rear {ys['rear_m']:g} m, sides {ys['side_m']:g} m"
                     + (f", the exterior side {ys['exterior_side_m']:g} m" if ys.get("exterior_side_m") else "")
                     + (f"; the front on {ys['front_street']}" if ys.get("front_street") else ""))
            st = "fail" if into else "pass"
            words = (f"inside the yards ({yards})" if st == "pass"
                     else "stands " + " and ".join(f"{v:.1f} m into the {k} yard{'s' if k == 'side' else ''}" for k, v in sorted(into.items(), key=lambda kv: -kv[1])) + f" ({yards})")
            if ys.get("placeholder"):
                # a yard the tool made up can make no fail (the planner's test, 8 Dec 2026): standing into it, or inside
                # it, is uncertain; a fail stays only where the scheme stands into a yard the schedule sets
                held = {str(k).split()[0].lower().rstrip("s") for k in ys["placeholder"]}
                st = "fail" if any(k not in held for k in into) else "uncertain"
                words += f"; {_placeholder_words(ys['placeholder'])}"
            out["rows"].append({"figure": "Yards", "scheme": None, "limit": None, "status": st, "words": words})
        elif y and isinstance(y.get("setbacks_m"), dict) and axes:
            # the yards leave no building on the lot as fronted (9 Dec 2026, the planner's second walk: RT-3's 20 m rear
            # yard on a lot 15.3 m deep from Heatley Ave read as nothing at all)
            sb = y["setbacks_m"]
            f_, r_ = float(sb.get("front") or 0), float(sb.get("rear") or 0)
            fs = (front if own_front else theirs) or "the front the tool reads"
            out["rows"].append({"figure": "Yards", "scheme": None, "limit": None, "status": "uncertain",
                                "words": f"the yards leave no building on this lot fronted on {fs}: front {f_:g} m and rear {r_:g} m on a lot {axes[2]:.1f} m deep"
                                         + ("; the other street as the front, a lane behind, or the Director's variance for the yards are the planner's to weigh" if len(fronts_here) > 1 else
                                            "; a lane behind or the Director's variance for the yards are the planner's to weigh")
                                         + (f"; {_placeholder_words(y['placeholder_yards'])}" if y.get("placeholder_yards") else "")})
        else:
            out["rows"].append({"figure": "Yards", "scheme": None, "limit": None, "status": "uncertain", "words": "no yards were read for this lot"})
        if lim:
            out["rows"].extend(_siting_rows(d, on, rules, masses, lot_m or ring_m, axes, area, frontage_along, cover))
        if y and y.get("assessed"):
            out["schedule_building"] = {k: y.get(k) for k in ("storeys", "height_m", "gfa_m2", "fsr", "homes")}
            if homes is not None:
                out["rows"].append({"figure": "Homes", "scheme": homes, "limit": y.get("homes"), "status": "info",
                                    "words": f"the schedule's own building here holds about {y.get('homes')}, at the tool's starting mix"})
        out["status"] = next((s_ for s_ in SCHEME_STATUS_ORDER if any(r["status"] == s_ for r in out["rows"])), "pass")
        return out

    readings = [reading("as_zoned", district, site)]
    # the district the scheme asks for is its own (9 Dec 2026, the planner's second walk: a scheme opened after a test of
    # RM-4 elsewhere read "against RM-4, the district asked" while its route said R3-1): read first, marked `asked`;
    # the planner's own test, where it is another district, is a reading beside it, marked `planner`
    asked = scheme.get("asked_district") if isinstance(scheme.get("asked_district"), str) and scheme.get("asked_district") else None
    if asked:
        readings.append(dict(reading("tested", asked, dict(site, tested_district=asked)), asked=True))
    if tested and tested != asked:
        readings.append(dict(reading("tested", tested, dict(site, tested_district=tested)), planner=True))
    c = _centroid(ring_m) if ring_m else _centroid(masses[0]["ring"])
    return {"label": scheme.get("label"), "lots": [x["id"] for x in under], "addresses": [x["address"] for x in under if x.get("address")],
            "district": district, "districts": districts, "tenure": tenure, "lot_ring_m": lot_m, "masses": masses, "ground_m": ground_at(c[0], c[1]),
            "figures": figures, "readings": readings}


def _shrunk(ring_m: list, share: float) -> list[list[float]]:
    """A ring shrunk about its centre to `share` of its area: the schematic envelope."""
    k = math.sqrt(max(0.05, min(1.0, share)))
    cx, cy = sum(p[0] for p in ring_m) / len(ring_m), sum(p[1] for p in ring_m) / len(ring_m)
    return [[round(cx + (x - cx) * k, 2), round(cy + (y - cy) * k, 2)] for x, y in ring_m]


R11_DISTRICT = "R1-1"
R11_PLANNER_ASKS = ("scheme", "courtyard_m", "rear_depth_m", "units", "ground", "access")     # the architect's, less the mix: one mix for every lot means nothing


def r11_opts(asked: Any, tenure: str) -> dict[str, Any]:
    """The planner's R1-1 configuration as `r11.read` takes it: the form, the courtyard and rear building's depths, the
    homes a lot, the ground floor's use and how the upper homes are reached, with the tenure the lots are read for
    (`limits.r11_tenure`, as the architect's tool counts it)."""
    from .limits import r11_tenure
    ask = asked if isinstance(asked, dict) else {}
    opts = {k: ask[k] for k in R11_PLANNER_ASKS if ask.get(k) not in (None, "")}
    opts["tenure"] = r11_tenure(tenure)
    return opts


def _r11_yield(site: dict, opts: dict, cache: dict) -> dict[str, Any] | None:
    """A lot read as the architect's tool reads an R1-1 lot (8 Dec 2026, Kai: "If selecting R1-1 massing, like in the
    architects tool, allow the planner to do the same in testing configurations"): `r11.read` on the lot's frontage and
    depth with the planner's configuration. Where the form asked does not fit the lot, the single building is read in
    its place and `r11.fell_back` says why; None where no R1-1 form fits at all (the caller keeps the schedule's
    reading). Kept for lots of the same size, as `_yield` is."""
    from . import r11
    key = ("r11", round(site["frontage_m"], 1), round(site["depth_m"], 1), round(site["site_area_m2"]), tuple(sorted((k, str(v)) for k, v in opts.items())))
    if key in cache:
        return cache[key]
    R = r11.read(site["frontage_m"], site["depth_m"], site["site_area_m2"], opts)
    fell = None
    if (R.get("ev") or {}).get("status") == "ok" and (R.get("form") or {}).get("status") != "ok" and opts.get("scheme") not in (None, "single"):
        fell = (R.get("form") or {}).get("reason") or "the form asked does not fit this lot"
        R = r11.read(site["frontage_m"], site["depth_m"], site["site_area_m2"], {k: v for k, v in opts.items() if k not in ("scheme", "courtyard_m", "rear_depth_m")})
    ev, form, O = R.get("ev") or {}, R.get("form") or {}, R.get("option") or {}
    blocks = O.get("blocks") or []
    if ev.get("status") != "ok" or form.get("status") != "ok" or not blocks:
        cache[key] = None
        return None
    gfa = math.floor(sum(float(b["gfa_m2"]) for b in blocks) + 1e-6)
    mix = O.get("mix") or {}
    ch = R.get("choices") or {}
    info = {"scheme": form.get("scheme"), "name": O.get("name"), "ok": bool(O.get("ok")), "fell_back": fell,
            "checks": [{"name": c["name"], "ok": bool(c["ok"]), "detail": c["detail"], "clause": c["clause"]} for c in O.get("checks") or []],
            "notes": list(O.get("notes") or []), "mix": {k: int(mix.get(k) or 0) for k in ("b0", "b1", "b2", "b3")},
            "ground": O.get("ground_use"), "access": O.get("access"), "tenure": O.get("tenure"),
            "frontage_m": round(float(site["frontage_m"]), 2), "depth_m": round(float(site["depth_m"]), 2),
            "buildings": [{"key": b["key"], "name": b["name"], "x": round(float(b["x"]), 3), "y": round(float(b["y"]), 3), "w": round(float(b["w"]), 3),
                           "d": round(float(b["d"]), 3), "storeys": int(b["storeys"]), "height_m": float(b["height_m"]), "units": int(b.get("units") or 0)} for b in blocks],
            "schemes": [{"key": s["key"], "name": s["name"], "status": s["status"], "reason": s.get("reason")} for s in ch.get("schemes") or []],
            "dwellings": list(ch.get("dwellings") or []),
            "access_offered": {a["key"]: bool(a["offered"]) for a in ch.get("access") or []}}
    cache[key] = {"assessed": True, "from": f"R1-1, {O.get('name') or 'as configured'} (the architect's R1-1 forms)",
                  "storeys": max(int(b["storeys"]) for b in blocks), "height_m": max(float(b["height_m"]) for b in blocks),
                  "gfa_m2": gfa, "fsr": round(gfa / site["site_area_m2"], 2) if site["site_area_m2"] else None, "homes": int(O.get("units") or 0),
                  "plate_m2": round(sum(float(b["footprint_m2"]) for b in blocks), 1), "rule_ids": [], "r11": info,
                  # the form's own yards, as limits.r11_design reads them (a courtyard form's rear yard is the form's)
                  "setbacks_m": {"front": float(ev["env"]["y"]), "side": float(ev["env"]["x"]),
                                 "rear": float(r11.FORM_RULES["courtyard_rear_yard_m"]["value"] if form.get("scheme") == "courtyard" else r11.RULES["rear_yard_m"]["value"])},
                  "yards_from": "R1-1, as the architect's R1-1 forms read it", "placeholder_yards": []}
    return cache[key]


def _seg_dist(p: tuple[float, float], a: list, b: list) -> float:
    ax, ay, bx, by = a[0], a[1], b[0], b[1]
    dx, dy = bx - ax, by - ay
    t = 0.0 if not (dx or dy) else max(0.0, min(1.0, ((p[0] - ax) * dx + (p[1] - ay) * dy) / (dx * dx + dy * dy)))
    return math.hypot(p[0] - ax - t * dx, p[1] - ay - t * dy)


FLANK_M = 12.0        # a named street within this of a side of the lot's box runs along it: a corner's flanking street (lookup.CROSS_FROM_LOT_M)


def _same_street(a: str | None, b: str | None) -> bool:
    norm = lambda s: " ".join(str(s or "").lower().replace(".", "").split())
    return bool(a and b) and norm(a) == norm(b)


def _street_gap(p: tuple[float, float], pts: list) -> float:
    return min((_seg_dist(p, pts[j], pts[j + 1]) for j in range(len(pts) - 1)), default=float("inf"))


def _lot_frame(ring_m: list, streets: list[dict], front: str | None = None) -> dict[str, Any]:
    """The lot's own frame in the area's metres, for drawing a building laid out in it: the smallest box round the
    outline, its first axis along the shorter side (the frontage, as the area reads it), and the front the end of the
    box nearer a street that is not a lane (the first end where no street is near). `front` (9 Dec 2026, the planner's
    second walk: "one front per corner site"): a street's name; where that street runs along a side of the box, that
    side is the front, a long side as well as a short one. `flank` says which ends of the frontage axis (u0, u1) have
    another named street along them, so a corner's exterior side yard is set there."""
    best = None
    n = len(ring_m)
    for i in range(n):
        (x0, y0), (x1, y1) = ring_m[i], ring_m[(i + 1) % n]
        L = math.hypot(x1 - x0, y1 - y0)
        if L < 0.5:
            continue
        ux, uy = (x1 - x0) / L, (y1 - y0) / L
        us = [x * ux + y * uy for x, y in ring_m]
        vs = [-x * uy + y * ux for x, y in ring_m]
        area = (max(us) - min(us)) * (max(vs) - min(vs))
        if best is None or area < best[0] - 1e-6:
            best = (area, (ux, uy), (min(us), max(us)), (-uy, ux), (min(vs), max(vs)))
    _, u, (u0, u1), v, (v0, v1) = best
    if u1 - u0 > v1 - v0:
        u, (u0, u1), v, (v0, v1) = v, (v0, v1), u, (u0, u1)
    named_s = [s for s in streets if s.get("use") != "lane" and len(s.get("points_m") or []) >= 2]
    named = [s["points_m"] for s in named_s]
    asked = [s["points_m"] for s in named_s if _same_street(s.get("name"), front)] if front else []
    if asked:
        # the street asked for: the side of the box nearest it is the front, turning the frame where it is a long side
        at0 = lambda a, b: (a * u[0] + b * v[0], a * u[1] + b * v[1])
        gap = lambda p: min(_street_gap(p, pts) for pts in asked)
        ends = gap(at0((u0 + u1) / 2, v0)), gap(at0((u0 + u1) / 2, v1))
        sides = gap(at0(u0, (v0 + v1) / 2)), gap(at0(u1, (v0 + v1) / 2))
        if min(sides) < min(ends):
            u, (u0, u1), v, (v0, v1) = v, (v0, v1), u, (u0, u1)
    at = lambda a, b: (a * u[0] + b * v[0], a * u[1] + b * v[1])

    def near(b: float, among: list) -> float:
        p = at((u0 + u1) / 2, b)
        return min((_street_gap(p, pts) for pts in among), default=0.0)
    among = asked or named
    front_v0 = near(v0, among) <= near(v1, among)
    fb = v0 if front_v0 else v1
    front_name = next((s.get("name") for s in named_s if min(_street_gap(at((u0 + u1) / 2, fb), s["points_m"]), 1e9) <= FLANK_M), None) if named_s else None
    # another named street along an end of the frontage axis: a flanking street, its side an exterior side yard
    others = [s["points_m"] for s in named_s if not _same_street(s.get("name"), front_name)]
    mid_v = (v0 + v1) / 2
    flank = [bool(others) and min(_street_gap(at(e, mid_v), pts) for pts in others) <= FLANK_M for e in (u0, u1)]
    return {"u": u, "v": v, "a": (u0, u1), "front": fb, "dir": 1.0 if front_v0 else -1.0, "depth": v1 - v0,
            "front_street": front_name, "flank": flank}


def _fronts_of(lots: list[dict], streets: list[dict]) -> list[str]:
    """The named streets that run along any of these lots (within FLANK_M of an edge's middle), by name, once each."""
    out: list[str] = []
    for x in lots:
        ring = x.get("ring_m") or []
        mids = [((ring[i][0] + ring[(i + 1) % len(ring)][0]) / 2, (ring[i][1] + ring[(i + 1) % len(ring)][1]) / 2) for i in range(len(ring))]
        for s in streets:
            if s.get("use") == "lane" or not s.get("name") or len(s.get("points_m") or []) < 2 or any(_same_street(s["name"], n) for n in out):
                continue
            if any(_street_gap(m, s["points_m"]) <= FLANK_M for m in mids):
                out.append(s["name"])
    return out


def _r11_on(ring_m: list, info: dict, streets: list[dict], front: str | None = None) -> list[dict[str, Any]]:
    """The R1-1 buildings in the area's metres: each laid out in the lot's frame (x along the frontage from a side lot
    line, y in from the front lot line), stretched to the lot's box where the equivalent rectangle differs from it."""
    F = _lot_frame(ring_m, streets, front)
    (u0, u1), W, D = F["a"], info["frontage_m"] or 1.0, info["depth_m"] or 1.0
    ku, kv = (u1 - u0) / W, F["depth"] / D
    out = []
    for b in info["buildings"]:
        ring = []
        for x, y in ((b["x"], b["y"]), (b["x"] + b["w"], b["y"]), (b["x"] + b["w"], b["y"] + b["d"]), (b["x"], b["y"] + b["d"])):
            a, c = u0 + x * ku, F["front"] + F["dir"] * y * kv
            ring.append([round(a * F["u"][0] + c * F["v"][0], 2), round(a * F["u"][1] + c * F["v"][1], 2)])
        out.append({"key": b["key"], "name": b["name"], "ring": ring, "height_m": b["height_m"], "storeys": b["storeys"], "units": b["units"]})
    return out


def _yards_on(ring_m: list, streets: list[dict], y: dict | None, district: str | None, U, front: str | None = None) -> dict[str, Any] | None:
    """The yards a reading's plate was set inside, drawn on the lot (8 Dec 2026, Kai: the planner "should also see the
    setbacks on the site"): the front yard off the end nearer a named street, the rear yard off the other end, a side
    yard off each side, as a box in the lot's frame (`_lot_frame`). `ring_lonlat` is the same box for the map (`U`
    turns the area's metres back into degrees). None where the reading carries no yards or they leave no box."""
    sb = (y or {}).get("setbacks_m")
    if not isinstance(sb, dict):
        return None
    F = _lot_frame(ring_m, streets, front)
    (u0, u1), D = F["a"], F["depth"]
    f, r, s = (float(sb.get(k) or 0) for k in ("front", "rear", "side"))
    # a corner's flanking street takes the schedule's exterior side yard (R3 s.3.1.2.4(a): 3.7 m), the other side the
    # interior one (9 Dec 2026, the planner's second walk: the E Georgia side was read as a 1.8 m interior side yard)
    ext = (y or {}).get("exterior_side_m")
    sl, sr = (float(ext) if (ext is not None and F["flank"][i]) else s for i in (0, 1))
    if (u1 - u0) - sl - sr < 1.0 or D - f - r < 1.0:
        return None
    pt = lambda a, b: [round(a * F["u"][0] + b * F["v"][0], 2), round(a * F["u"][1] + b * F["v"][1], 2)]
    b0, b1 = F["front"] + F["dir"] * f, F["front"] + F["dir"] * (D - r)
    ring = [pt(u0 + sl, b0), pt(u1 - sr, b0), pt(u1 - sr, b1), pt(u0 + sl, b1)]
    inner = 0 if sl <= sr else 1
    out = {"ring": ring, "ring_lonlat": [[round(c, 7) for c in U(x, yy)] for x, yy in ring], "area_m2": round(((u1 - u0) - sl - sr) * (D - f - r), 1),
           "front_m": f, "rear_m": r, "side_m": s, "district": district, "from": (y or {}).get("yards_from"),
           "placeholder": list((y or {}).get("placeholder_yards") or []), "front_street": F["front_street"],
           # where each yard is measured, for labels: the middle of each yard's strip
           "marks": {"front": pt((u0 + u1) / 2, F["front"] + F["dir"] * f / 2), "rear": pt((u0 + u1) / 2, F["front"] + F["dir"] * (D - r / 2)),
                     "side": pt(u0 + sl / 2 if inner == 0 else u1 - sr / 2, F["front"] + F["dir"] * D / 2)}}
    if max(sl, sr) > s:
        out["exterior_side_m"] = max(sl, sr)
        out["marks"]["exterior_side"] = pt(u1 - sr / 2 if inner == 0 else u0 + sl / 2, F["front"] + F["dir"] * D / 2)
    return out


def _footprint(ring_m: list, area_m2: float, plate_m2: float, yards: dict | None) -> tuple[list, bool]:
    """Where a reading's building stands, drawn: the yards' box shrunk about its centre to the plate's area where the
    plate fits inside the yards, else the lot's outline shrunk (the old schematic). The flag says whether it fits."""
    if yards and yards["area_m2"] and plate_m2 <= yards["area_m2"] + 0.5:
        return _shrunk(yards["ring"], plate_m2 / yards["area_m2"]), True
    return _shrunk(ring_m, plate_m2 / area_m2), not yards


def _totals(lots: list[dict], key: str) -> dict[str, Any]:
    """The area's totals under one reading (`as_zoned` or `scenario`): only the lots the rules could assess are summed,
    and the rest are counted beside them."""
    read = [x for x in lots if x.get(key) and x[key]["assessed"]]
    area = sum(x["area_m2"] for x in read)
    homes = sum(x[key]["homes"] for x in read)
    gfa = sum(x[key]["gfa_m2"] or 0 for x in read)
    # the tallest building and the most storeys the reading gives any property (8 Dec 2026, the planner's walk: "the
    # first figures a planner reports"), with the lowest beside them where the lots differ
    tall = [float(x[key]["height_m"]) for x in read if isinstance(x[key].get("height_m"), (int, float))]
    floors = [int(x[key]["storeys"]) for x in read if isinstance(x[key].get("storeys"), (int, float))]
    return {"lots_assessed": len(read), "lots_not_assessed": len(lots) - len(read), "lot_area_m2": round(area, 1), "homes": homes,
            "floor_m2": round(gfa), "people": round(homes * PERSONS_PER_HOME), "fsr": round(gfa / area, 2) if area else None,
            "homes_per_ha": round(homes / area * 10000, 1) if area else None,
            "height_m": round(max(tall), 1) if tall else None, "height_low_m": round(min(tall), 1) if tall else None,
            "storeys": max(floors) if floors else None, "storeys_low": min(floors) if floors else None}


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


def _assemblies(lots: list[dict], P, tested: str | None, own: dict | None, tenure: str, on: date, rules: list[Rule], cache: dict,
                r11o: dict | None = None, streets: list[dict] | None = None, U=None, limits: str = "outright",
                most_seen: list | None = None, front: str | None = None) -> list[dict[str, Any]]:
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
        if test and r11o is None:
            most = _most_yield(dict(site, tested_district=tested), test, on, rules)
            if most:
                if most_seen is not None:
                    most_seen.append(dict(most, id=aid))
                if limits == "most":
                    test = most
        ring_m =[[round(x, 2), round(y, 2)] for x, y in (P(float(q[0]), float(q[1])) for q in res["polygon_lonlat"][:-1])]
        if r11o is not None and site["zoning_district"]:
            ry = _r11_yield(site, r11o, cache)
            if ry:
                test = dict(ry, rule_ids=(test or {}).get("rule_ids") or [], r11=dict(ry["r11"], buildings_m=_r11_on(ring_m, ry["r11"], streets or [])))
            elif test:
                test = dict(test, r11={"none": "No R1-1 multiplex form fits these lots as one; they are read as the schedule's own building."})
        own_y = _own_envelope(site, own, test or zoned, on, rules) if own else None
        scen = own_y or test
        if not scen:
            continue
        a = {"id": aid, "lots": [x["id"] for x in members], "addresses": [x["address"] for x in members], "districts": districts, "one_district": one,
             "area_m2": res["area_m2"], "frontage_m": short, "depth_m": long_, "ring_m": ring_m,
             "shared_m": round(sum(s["length_m"] for s in res["shared"]), 1), "holes_m2": res["holes"], "overlap_m2": res["overlap_m2"],
             "ground_m": round(sum(x["ground_m"] for x in members) / len(members), 1),
             "as_zoned": zoned, "tested": test, "own": own_y, "scenario": scen}
        ys = _yards_on(ring_m, streets or [], test or zoned, tested if test else site["zoning_district"], U, front) if (U and (test or zoned)) else None
        if ys:
            a["yards"] = ys
        if scen.get("assessed") and scen.get("plate_m2") and scen.get("height_m"):
            ring, fits = _footprint(ring_m, res["area_m2"], scen["plate_m2"], ys)
            a["envelope_scenario"] = {"ring": ring, "height_m": scen["height_m"]}
            if (scen.get("r11") or {}).get("buildings_m"):
                a["envelope_scenario"]["buildings"] = scen["r11"]["buildings_m"]
            if own_y and ys and not fits:
                own_y["over"] = dict(own_y.get("over") or {}, footprint={"own_m2": own_y["plate_m2"], "yards_m2": ys["area_m2"]})
        for x in members:
            x["assembly"] = aid
            x.pop("envelope_scenario", None)
            x.pop("yards", None)          # the assembly's yards stand for its members'
        out.append(a)
    return out


def read(data: dict, on: date, tested: str | None = None, selected: list | None = None, tenure: str = "other",
         rules: list[Rule] | None = None, own: dict | None = None, assemble: bool = False, r11: dict | None = None,
         limits: str = "outright", scheme: dict | None = None, front: str | None = None) -> dict[str, Any]:
    """The area lot by lot. `scheme`: an architect's scheme to stand among the lots and read (`_scheme_read`). `limits`: a tested district read at its outright figures, or at "most", the most its clauses
    allow for the tenure (`_most_yield`); the result's `limits` says which and whether any lot reads higher.
    `selected` is the ids of the lots the tested district is applied to (None: every lot);
    the others keep their own zoning in the scenario. `tenure` is who the lots are read for (suggest.reading_as).
    `assemble`: the selected lots that share a lot line are read as one site in the scenario (`_assemblies`); as
    zoned, every lot stays a parcel of its own. `r11`: where the tested district is R1-1, the configuration each
    chosen lot is read in ({scheme, courtyard_m, rear_depth_m, units, ground, access}, each optional; `_r11_yield`)."""
    rules = rules if rules is not None else load_rules()
    c = data.get("center") or {}
    parcels = (data.get("parcels") or [])[:MAX_LOTS]
    if not parcels:
        raise ValueError("No parcels were found around that point.")
    lat0, lon0 = float(c.get("lat")), float(c.get("lon"))
    P = project(lat0, lon0)
    m_lon, m_lat = P(lon0 + 1.0, lat0)[0], P(lon0, lat0 + 1.0)[1]
    U = lambda x, y: (lon0 + x / m_lon, lat0 + y / m_lat)      # the area's metres back into degrees (P is linear)
    zoning = data.get("zoning") or []
    footprints = []
    for b in data.get("buildings") or []:
        for ring in _rings(b)[:1]:
            h = b.get("hgt_agl") or b.get("avght_m") or b.get("maxht_m")
            roof = _roof_of(b)
            # the height its floors stand in: under a pitched roof the City's average height, which leaves out most of the
            # roof (a 9 m two-storey house with its attic is not three storeys); a flat roof's own height
            avg = b.get("avght_m")
            wall = float(avg) if (roof and avg) else (float(h) if h else None)
            footprints.append({"ring": ring, "centroid": _centroid(ring), "height_m": float(h) if h else None, "roof": roof,
                               "storeys": _storeys_in(wall)})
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
    sidewalks = []
    for s in data.get("sidewalks") or []:
        pts = [[round(x, 2), round(y, 2)] for x, y in (P(float(q[0]), float(q[1])) for q in s.get("points") or [])]
        if len(pts) >= 2:
            mid = pts[len(pts) // 2]
            sidewalks.append({"block": s.get("block"), "rating": s.get("rating"), "points_m": pts, "points": s["points"], "ground_m": ground_at(mid[0], mid[1])})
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
    r11o = r11_opts(r11, tenure) if tested == R11_DISTRICT else None
    # the transit-oriented tiers: read where the stations came with the area (a failed fetch leaves them unread, and the
    # assumptions say so), at the Province's minimums in force on the date
    from . import suggest
    stations = data.get("stations") if isinstance(data.get("stations"), list) else None
    p_toa = suggest._params(rules, on, TOA_RULE, "*") if stations else None
    toa_read = bool(stations and p_toa)
    cache: dict = {}
    lots: list[dict] = []
    limits = limits if limits in LIMITS else "outright"
    most_seen: list[dict] = []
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
        if test and r11o is None:
            # the most the tested schedule's clauses allow, beside its outright figures: offered where higher, read where asked
            most = _most_yield(dict(site, tested_district=tested), test, on, rules)
            if most:
                most_seen.append(dict(most, id=lot_id))
                if limits == "most":
                    test = most
        if r11o is not None and is_sel and district:
            # R1-1 tested: the lot read as the architect's tool reads it, in the form the planner chose
            ry = _r11_yield(site, r11o, cache)
            if ry:
                test = dict(ry, rule_ids=(test or {}).get("rule_ids") or [], r11=dict(ry["r11"], buildings_m=_r11_on(ring_m, ry["r11"], streets)))
            elif test:
                test = dict(test, r11={"none": "No R1-1 multiplex form fits this lot; it is read as the schedule's own building."})
        # what stands on it today, from the footprints whose centre falls on the lot
        mine = [f for f in footprints if _inside(f["centroid"], poly)]
        fp_m2 = sum(ring_area([P(float(q[0]), float(q[1])) for q in f["ring"]]) for f in mine)
        tall = max((f["height_m"] or 0.0) for f in mine) if mine else 0.0
        floor_today = sum(ring_area([P(float(q[0]), float(q[1])) for q in f["ring"]]) * f["storeys"] for f in mine)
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
                                "ring_lonlat": [[round(float(q[0]), 7), round(float(q[1]), 7)] for q in f["ring"]],
                                **({"roof": f["roof"]} if f["roof"] else {})} for f in mine]}
        # the yards: those of the zoning in force on every lot, and on a chosen lot under test those of the tested
        # schedule (or, under the planner's own envelope, of the schedule it is measured against)
        yz = _yards_on(ring_m, streets, zoned, district, U) if zoned else None
        ys = _yards_on(ring_m, streets, test, tested, U, front if is_sel else None) if test else (_yards_on(ring_m, streets, zoned, district, U, front) if (zoned and front and chosen is not None and is_sel) else yz)
        if yz:
            lot["yards_as_zoned"] = yz
        if lot["selected"] and ys:
            lot["yards"] = ys
        for key in ("as_zoned", "scenario"):
            y = lot[key]
            if y["assessed"] and y.get("plate_m2") and y.get("height_m"):
                ring, fits = _footprint(ring_m, m["area_m2"], y["plate_m2"], yz if key == "as_zoned" else ys)
                lot[f"envelope_{key}"] = {"ring": ring, "height_m": y["height_m"]}
                if (y.get("r11") or {}).get("buildings_m"):
                    lot[f"envelope_{key}"]["buildings"] = y["r11"]["buildings_m"]
                if key == "scenario" and y.get("own") and ys and not fits:
                    y["over"] = dict(y.get("over") or {}, footprint={"own_m2": y["plate_m2"], "yards_m2": ys["area_m2"]})
        lots.append(lot)
    if not lots:
        raise ValueError("None of the parcels found there could be read.")
    scheme_read = _scheme_read(scheme, P, U, lots, streets, tested, tenure, on, rules, cache, ground_at, front) if isinstance(scheme, dict) else None
    groups = _assemblies([x for x in lots if x["selected"]], P, tested, own, tenure, on, rules, cache, r11o, streets, U, limits, most_seen, front) if (assemble and (tested or own)) else []
    # what the tested schedule allows past its outright figures, for the planner's choice between the two
    limits_read = None
    if tested and r11o is None:
        # counted by property, as the scenario is: an assembly once, its members not at all
        props = {x["id"] for x in lots if x["selected"] and not x.get("assembly")} | {a["id"] for a in groups}
        limits_read = {"asked": limits, "higher": sum(1 for m in most_seen if m["id"] in props),
                       "fsr": max((m["limit_fsr"] for m in most_seen), default=None),
                       "height_m": max((m["limit_height_m"] for m in most_seen), default=None),
                       "clauses": sorted({c for m in most_seen for c in m["clauses"]})}
    # what the R1-1 configuration did, over the properties of the scenario (an assembly once, its members not at all)
    r11_read = None
    if r11o is not None:
        props = [x["tested"] for x in lots if x.get("tested") and not x.get("assembly")] + [a["tested"] for a in groups if a.get("tested")]
        withr = [y["r11"] for y in props if (y.get("r11") or {}).get("buildings")]
        from . import r11 as r11m
        r11_read = {"asked": r11o, "properties": len(props), "read": len(withr),
                    "choices": {"schemes": [{"key": s["key"], "name": s["name"], "desc": s["desc"]} for s in r11m.SCHEMES],
                                "courtyards_m": list(r11m.COURTYARDS_M), "rear_depths_m": list(r11m.REAR_DEPTHS_M),
                                "courtyard_default_m": r11m.FORM_RULES["courtyard_separation_m"]["value"], "rear_depth_default_m": r11m.REAR_DEPTH_DEFAULT_M,
                                "ground_uses": [{"key": g["key"], "name": g["name"]} for g in r11m.GROUND_USES],
                                "access": [{"key": a["key"], "name": a["name"]} for a in r11m.ACCESS]},
                    "none": sum(1 for y in props if (y.get("r11") or {}).get("none")),
                    "fell_back": sum(1 for r in withr if r.get("fell_back")),
                    "fits": {s["key"]: sum(1 for r in withr if any(t["key"] == s["key"] and t["status"] == "ok" for t in r["schemes"])) for s in (withr[0]["schemes"] if withr else [])},
                    "scheme_names": {s["key"]: s["name"] for s in (withr[0]["schemes"] if withr else [])},
                    "homes_most": max((max(r["dwellings"]) for r in withr if r["dwellings"]), default=None),
                    "core_offered": sum(1 for r in withr if r["access_offered"].get("core")),
                    # one stair between a courtyard form's buildings (r11 access "between"): the lots read in that form where it fits
                    "between_offered": sum(1 for r in withr if r["access_offered"].get("between")),
                    "failing": sum(1 for r in withr if not r["ok"]),
                    "checks_failed": sorted({c["name"] for r in withr for c in r["checks"] if not c["ok"]})}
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
        toa_totals["change"] = {k: (round(toa_totals[k] - as_zoned[k], 2 if k == "fsr" else 1 if k in ("homes_per_ha", "height_m") else 0)
                                    if isinstance(toa_totals.get(k), (int, float)) and isinstance(as_zoned.get(k), (int, float)) else None)
                                for k in ("homes", "floor_m2", "people", "fsr", "homes_per_ha", "height_m", "storeys")}
    change = None
    if scenario_on:
        change = {k: (scenario[k] - as_zoned[k]) if isinstance(scenario.get(k), (int, float)) and isinstance(as_zoned.get(k), (int, float)) else None
                  for k in ("homes", "floor_m2", "people", "fsr", "homes_per_ha", "height_m", "storeys")}
        for k in ("fsr", "homes_per_ha", "height_m"):
            if change[k] is not None:
                change[k] = round(change[k], 2 if k == "fsr" else 1)
    # the City's charges on the buildings the test gives, a first figure (levies.estimate): each property once, an
    # assembly as one, with what the zoning in force allows there today beside it
    levy = None
    if scenario_on:
        from . import levies
        by_id = {x["id"]: x for x in lots}
        props = []
        for x in [x for x in lots if x["selected"] and not x.get("assembly")] + groups:
            s = x.get("scenario") or {}
            if not s.get("assessed"):
                continue
            members = [by_id[i] for i in x["lots"]] if x.get("lots") else [x]
            zoned_ok = all((m.get("as_zoned") or {}).get("assessed") for m in members)
            props.append({"id": x["id"], "fsr": s.get("fsr"), "gfa_m2": s.get("gfa_m2"),
                          "zoned_gfa_m2": sum(m["as_zoned"]["gfa_m2"] or 0 for m in members) if zoned_ok else None})
        levy = levies.estimate(props, tenure, on)
    from .rules_loader import stamp
    return {
        "as_of": on.isoformat(), "stamp": stamp(rules, on)["stamp"], "persons_per_home": PERSONS_PER_HOME,
        "center": {"lat": lat0, "lon": lon0}, "radius_m": data.get("radius_m"),
        "tested": tested or None, "own": ({k: own.get(k) for k in ("height_m", "storeys", "floor_to_floor_m", "coverage") if own.get(k)} if own else None), "tenure": tenure, "lots": lots,
        "assemblies": groups, "r11": r11_read, "limits": limits_read, "scheme": scheme_read, "levies": levy,
        # the streets the chosen lots front on (a named street along any of them), for the planner to choose the front
        # from; and the front asked, where one was (9 Dec 2026, "one front per corner site")
        "fronts": _fronts_of(lots if (chosen is None and len(lots) <= 24) else [x for x in lots if chosen is not None and x["id"] in chosen], streets),
        "front": front or None,
        "selected":sum(1 for x in lots if x["selected"]),
        "totals": {"lots": len(lots), "lot_area_m2": round(area_all, 1), "as_zoned": as_zoned, "scenario": scenario if scenario_on else None, "change": change,
                   "toa": toa_totals,
                   "existing": {"buildings": sum(x["existing"]["buildings"] for x in lots), "floor_m2_rough": round(floor_today), "how": EXISTING_WORDS,
                                "fsr_rough": round(floor_today / area_all, 2) if area_all else None}},
        # the transit-oriented reading: whether it was read, how many lots fall in a tier and in which, and the stations
        # near enough for their rings to touch the area (the map draws them)
        "toa": {"read": toa_read, "rule_id": TOA_RULE, "lots": len(in_toa),
                "tiers": sorted({x["toa"]["tier"] for x in in_toa}),
                "stations": stations_near(stations or [], lat0, lon0, (data.get("radius_m") or 250) + STATIONS_NEAR_M - 200) if stations else []},
        "by_district": sorted(by_district.values(), key=lambda d: -d["area_m2"]),
        "streets": streets, "contours": contours, "trees": trees, "sidewalks": sidewalks, "sidewalk_width_m": SIDEWALK_WIDTH_M,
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
            "The envelopes drawn are schematic: the plate's area inside the yards its schedule asks for (the front yard off the end of the lot nearer a named street, the rear off the other end, a side yard each side, on the lot's smallest box), at the height the schedule allows. Where a schedule sets no yard the tool's placeholder yards are drawn, and said. A lot with no yards read is drawn as its outline shrunk to the plate.",
            *(["R1-1 tested: each chosen lot is read as the architect's tool reads an R1-1 lot (ffm/r11.py, the Lotwise port), in the form, depths, homes, ground floor and stair access chosen here, the buildings laid out on the lot's frontage and depth with the front taken as the end nearer a named street. Where the form chosen does not fit a lot, the single building is read there instead; a lot too small for any multiplex form keeps the schedule's own reading. The lots as zoned are read by the schedule's derivation, as everywhere else in the area."] if r11o is not None else []),
            "Where a planner sets a height (or storeys and a floor-to-floor height) and a footprint of their own, the floors are that height over the floor-to-floor height (3.3 m unless given), or the storeys given; the floor area is the footprint times the floors, and the homes what that floor holds: arithmetic on their figures, not anything a schedule allows. The footprint is drawn inside the schedule's yards where it fits; where it does not, it is drawn over them and said.",
            "The ground is the City's 1 m contours; a lot is set at the level of the contour nearest its centre, so it is drawn flat at that level.",
            *(["Chosen lots that share a lot line are read as one site in the tested column: their outlines merged, the frontage the shorter side of the merged outline's equivalent rectangle, and one building on it. As zoned, each stays a parcel of its own. A consolidation is a proposal: the parcels are separate until the City approves one. Chosen lots that touch no other are read by themselves."] if groups else []),
            f"The trees are the City's public-trees inventory (street and park trees; trees on private lots are not in it), drawn at the height it records with a crown {TREE_CROWN_SHARE:g} of that height across, a placeholder; a tree with no recorded height is drawn at {TREE_HEIGHT_UNKNOWN_M:g} m.",
            *([f"The sidewalks are the City's sidewalk inventory, a line for each side of a block, drawn {SIDEWALK_WIDTH_M:g} m wide: the inventory gives no width, so the width is a placeholder."] if sidewalks else []),
            *(["Roofs are drawn from the City's 2009 footprints: the record's height is the ridge, along the building's longest side, and the eaves are lower by the rise its median roof slope gives over half the building's width (at least 2.2 m above the ground). A roof the City records as pitched is drawn as a gable; one recorded as complex, or as flat but still sloping 10° or more, on a building of a house's size (up to 300 m²) is drawn hipped at its slope, the nearest plain roof to a house's several slopes. Other roofs are drawn flat at the record's height."] if any(f.get("roof") for f in footprints) else []),
            *(["Read at the most the tested schedule allows: the higher of its outright figure and what the Director of Planning may allow, for the tenure read, each clause named. Discretion is not a right: the Director decides, often with conditions on design, and the floor area is held to the plate the yards leave times the storeys the height holds."] if (tested and limits == "most" and most_seen) else []),
        ],
        "sources": ["City of Vancouver Open Data: property parcel polygons, zoning districts and labels, building footprints 2009, public streets, elevation contour lines 1 metre, public trees (Open Government Licence, Vancouver)"],
    }
