"""Several lots as one site: adjoining parcels merged into one outline, so the yards, the envelope and the floor area
are read across the lot lines between them (29 Nov 2026, the generalist plan's WP3).

    merge_rings(rings_m)          the outline of rings that share lot lines, in metres; refuses lots that do not touch
    merge_lonlat(polygons)        the same for [lon, lat] rings as the City publishes them
    assemble_sites(sites)         one site file from several looked-up ones: the merged parcel, its area, an equivalent
                                  rectangle, the context re-placed on the merged lot, and `assembly`, the record of the
                                  lots it was made from
    neighbours(site, parcels)     the parcels that share a lot line with a site, to press on its map and add
    lots_near(lat, lon, parcels)  the parcels round a point, to press on the map at stop 01 and read as the site

Open-data lot lines do not always meet exactly, so corners within `tol_m` of each other are taken as one point and a
corner that lies on a neighbour's lot line splits that line there. Two lots adjoin where they then share at least
`MIN_SHARED_M` of lot line; lots that meet only at a corner, or across a lane, are refused with the gap between them.
Nothing here is a rule: an assembly is a proposal a person confirms, and the engine lists the consolidation as an open
item (`coverage.assembly`). Pure standard library; no network.
"""

from __future__ import annotations

import math
import re
from typing import Any

from .boundary import _context_frame, _to_lot, point_in, signed_area, simplify
from .lookup import parcel_metrics, project

Point = tuple[float, float]

TOL_M = 0.3            # corners closer than this are one point; a corner this close to a lot line lies on it
MIN_SHARED_M = 1.0     # lots adjoin where they share at least this much lot line
MAX_LOTS = 12


def _open(ring: list) -> list[Point]:
    pts = [(float(p[0]), float(p[1])) for p in ring]
    if len(pts) > 1 and pts[0] == pts[-1]:
        pts = pts[:-1]
    return pts


def _seg_param(p: Point, a: Point, b: Point) -> tuple[float, float]:
    """(distance from p to the segment a-b, where along it the nearest point is, 0 at a and 1 at b)."""
    dx, dy = b[0] - a[0], b[1] - a[1]
    L2 = dx * dx + dy * dy
    if L2 == 0:
        return math.hypot(p[0] - a[0], p[1] - a[1]), 0.0
    t = ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / L2
    tc = max(0.0, min(1.0, t))
    return math.hypot(p[0] - (a[0] + tc * dx), p[1] - (a[1] + tc * dy)), t


def ring_gap(a: list[Point], b: list[Point]) -> float:
    """The shortest distance between two rings' outlines, in their units."""
    best = float("inf")
    for r, s in ((a, b), (b, a)):
        for p in r:
            for i in range(len(s)):
                best = min(best, _seg_param(p, s[i], s[(i + 1) % len(s)])[0])
    return best


def merge_rings(rings_m: list[list], tol_m: float = TOL_M, min_shared_m: float = MIN_SHARED_M) -> dict[str, Any]:
    """The outline of lots that share lot lines.

    Returns {"ring": [[x, y], ...] counter-clockwise and open, "area_m2", "areas_m2" (each lot's own), "shared":
    [{"a", "b", "length_m"}] (which lots share how much line), "holes" (enclosed gaps left out of the outline, in m²),
    "overlap_m2" (how far the outline's area falls short of the lots' sum: lots that overlap, not adjoin)}.
    Raises ValueError, in words a person can act on, where a lot touches no other."""
    rings = [_open(r) for r in rings_m]
    if len(rings) < 2:
        raise ValueError("An assembly needs at least two lots.")
    if len(rings) > MAX_LOTS:
        raise ValueError(f"An assembly of more than {MAX_LOTS} lots is not merged here.")
    if any(len(r) < 3 for r in rings):
        raise ValueError("A lot with fewer than three corners cannot be merged.")

    # one point for corners that nearly coincide
    reps: list[Point] = []

    def rep(p: Point) -> int:
        for i, q in enumerate(reps):
            if math.hypot(p[0] - q[0], p[1] - q[1]) <= tol_m:
                return i
        reps.append(p)
        return len(reps) - 1

    idx = [[rep(p) for p in r] for r in rings]
    # a corner on another lot's line splits that line there
    split: list[list[int]] = []
    for ids in idx:
        ids = [v for i, v in enumerate(ids) if v != ids[i - 1]] if len(ids) > 1 else ids
        out: list[int] = []
        for i, u in enumerate(ids):
            v = ids[(i + 1) % len(ids)]
            out.append(u)
            on = []
            for k, q in enumerate(reps):
                if k in (u, v):
                    continue
                d, t = _seg_param(q, reps[u], reps[v])
                if d <= tol_m and 0.0 < t < 1.0:
                    # the corner is moved onto the line it lies on, so the outline keeps no kink the width of the gap
                    a, b = reps[u], reps[v]
                    reps[k] = (a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1]))
                    on.append((t, k))
            out += [k for _, k in sorted(on)]
        split.append(out)
    # every ring counter-clockwise, so a shared line runs one way in one lot and the other way in its neighbour
    for i, ids in enumerate(split):
        if signed_area([reps[k] for k in ids]) < 0:
            split[i] = ids[::-1]
    areas = [abs(signed_area([reps[k] for k in ids])) for ids in split]

    edges: dict[tuple[int, int], list[int]] = {}
    for i, ids in enumerate(split):
        for j, u in enumerate(ids):
            v = ids[(j + 1) % len(ids)]
            if u != v:
                edges.setdefault((u, v), []).append(i)
    shared: dict[tuple[int, int], float] = {}
    kept: list[tuple[int, int]] = []
    for (u, v), owners in edges.items():
        back = edges.get((v, u))
        if back:
            for a in owners:
                for b in back:
                    if a < b:
                        shared[(a, b)] = shared.get((a, b), 0.0) + math.hypot(reps[u][0] - reps[v][0], reps[u][1] - reps[v][1])
            continue
        kept.append((u, v))

    # which lots hang together through a shared line
    parent = list(range(len(rings)))

    def find(i: int) -> int:
        while parent[i] != i:
            parent[i] = parent[parent[i]]
            i = parent[i]
        return i

    for (a, b), length in shared.items():
        if length >= min_shared_m:
            parent[find(a)] = find(b)
    loose = [i for i in range(len(rings)) if find(i) != find(0)]
    if loose:
        i = loose[0]
        together = [j for j in range(len(rings)) if find(j) == find(0)]
        gap = min(ring_gap(rings[i], rings[j]) for j in together)
        touch = max((length for (a, b), length in shared.items() if i in (a, b)), default=0.0)
        why = (f"it meets the others only along {touch:.1f} m of lot line" if touch > 0 else
               "it meets the others only at a corner" if gap <= tol_m else f"the nearest of the others is {gap:.1f} m away (a lane or a street lies between)")
        raise ValueError(f"Lot {i + 1} does not adjoin the others: {why}. Only lots that share a lot line are merged.")

    # the lines no neighbour shares are the outline: chained into loops, the largest is the assembled lot
    nxt: dict[int, list[int]] = {}
    for u, v in kept:
        nxt.setdefault(u, []).append(v)
    loops: list[list[int]] = []
    while nxt:
        start = next(iter(nxt))
        loop, u = [], start
        while True:
            outs = nxt.get(u)
            if not outs:
                break
            v = outs.pop()
            if not outs:
                del nxt[u]
            loop.append(u)
            u = v
            if u == start:
                break
        if len(loop) >= 3:
            loops.append(loop)
    if not loops:
        raise ValueError("The lots' outlines did not close into one lot; check the parcels.")
    loops.sort(key=lambda lp: -abs(signed_area([reps[k] for k in lp])))
    outer = [reps[k] for k in loops[0]]
    if signed_area(outer) < 0:
        outer = outer[::-1]
    outer = simplify(outer, angle_tol_deg=1.0, short_edge_m=0.05)
    area = abs(signed_area(outer))
    holes = [round(abs(signed_area([reps[k] for k in lp])), 1) for lp in loops[1:] if abs(signed_area([reps[k] for k in lp])) > 0.5]
    total = sum(areas)
    short = total + sum(holes) - area
    return {
        "ring": [[round(x, 3), round(y, 3)] for x, y in outer],
        "area_m2": round(area, 1), "areas_m2": [round(a, 1) for a in areas],
        "shared": [{"a": a, "b": b, "length_m": round(length, 1)} for (a, b), length in sorted(shared.items())],
        "holes": holes,
        "overlap_m2": round(short, 1) if abs(short) > max(1.0, 0.01 * total) else 0.0,
    }


def merge_lonlat(polygons: list[list], tol_m: float = TOL_M) -> dict[str, Any]:
    """`merge_rings` for [lon, lat] rings: projected about their common centre, merged, and handed back as
    `polygon_lonlat` (closed, as the City's are) beside the metric result."""
    rings = [_open(p) for p in polygons]
    pts = [p for r in rings for p in r]
    if not pts:
        raise ValueError("No parcel polygons to merge.")
    lon0, lat0 = sum(p[0] for p in pts) / len(pts), sum(p[1] for p in pts) / len(pts)
    P = project(lat0, lon0)
    m_lon, m_lat = P(lon0 + 1.0, lat0 + 1.0)
    res = merge_rings([[P(lon, lat) for lon, lat in r] for r in rings], tol_m)
    ll = [[round(lon0 + x / m_lon, 8), round(lat0 + y / m_lat, 8)] for x, y in res["ring"]]
    res["polygon_lonlat"] = ll + [ll[0]]
    return res


NEIGHBOURS_REACH_M = 30.0   # the parcels asked for reach this far past the site's farthest corner from its centre
NEIGHBOURS_MAX = 16


def neighbours(site: dict, parcels: list[dict], zoning: list[dict] | None = None, tol_m: float = TOL_M) -> list[dict[str, Any]]:
    """The City's parcels that share a lot line with the site, so a person can add one by pressing it on the map (5 Dec
    2026, the wish list's piece 5; the architect's and the cohousing walk-throughs both had to know a neighbour's exact
    civic number before it could join). `parcels` are the parcel dataset's records around the site; `zoning`, if given,
    names each neighbour's district at its centre.

    Each is {site_id, address, polygon_lonlat, shared_m, area_m2, district, cd1}, the longest shared line first. The
    site's own parcels are left out (by site_id, or a parcel whose centre lies inside the site), and so is a parcel that
    meets the site only at a corner, across a lane, or along less than MIN_SHARED_M: the same test assemble_sites makes,
    so every lot offered here is one it will merge. Pure; no network."""
    from .area import _district_at       # area builds on lookup, as this module does; asked here, not at import
    from .lookup import civic_address
    poly = (site.get("parcel") or {}).get("polygon_lonlat")
    ring = _open(poly or [])
    if len(ring) < 3:
        return []
    asm = site.get("assembly") if isinstance(site.get("assembly"), dict) else {}
    own = {str(x.get("site_id")) for x in (asm.get("lots") or []) if isinstance(x, dict) and x.get("site_id")}
    if (site.get("parcel") or {}).get("site_id"):
        own.add(str(site["parcel"]["site_id"]))
    lon0, lat0 = sum(p[0] for p in ring) / len(ring), sum(p[1] for p in ring) / len(ring)
    P = project(lat0, lon0)
    site_m = [P(lon, lat) for lon, lat in ring]
    sx, sy = [p[0] for p in site_m], [p[1] for p in site_m]
    box = (min(sx) - 1, min(sy) - 1, max(sx) + 1, max(sy) + 1)
    out: list[dict[str, Any]] = []
    seen: set[str] = set()
    for rec in parcels or []:
        sid = str(rec.get("site_id") or "")
        if sid and (sid in own or sid in seen):
            continue
        pts_ll = _outer_lonlat(rec)
        if len(pts_ll) < 3:
            continue
        pts = [P(lon, lat) for lon, lat in pts_ll]
        if max(p[0] for p in pts) < box[0] or min(p[0] for p in pts) > box[2] or max(p[1] for p in pts) < box[1] or min(p[1] for p in pts) > box[3]:
            continue
        cx, cy = sum(p[0] for p in pts) / len(pts), sum(p[1] for p in pts) / len(pts)
        if point_in((cx, cy), site_m):
            continue                     # the site's own parcel, or one inside it
        try:
            res = merge_rings([site_m, pts], tol_m)
        except ValueError:
            continue
        shared = sum(x["length_m"] for x in res["shared"])
        area = abs(signed_area(pts))
        if shared < MIN_SHARED_M or res["overlap_m2"] > 0.5 * area:
            continue
        if sid:
            seen.add(sid)
        clon, clat = sum(p[0] for p in pts_ll) / len(pts_ll), sum(p[1] for p in pts_ll) / len(pts_ll)
        district, cd1 = _district_at((clon, clat), zoning) if zoning else (None, None)
        out.append({"site_id": sid or None, "address": civic_address(rec.get("civic_number"), rec.get("streetname")) or None,
                    "civic_number": rec.get("civic_number"), "polygon_lonlat": [list(p) for p in pts_ll] + [list(pts_ll[0])],
                    "shared_m": round(shared, 1), "area_m2": round(area, 1), "district": district, "cd1": cd1,
                    "centre": {"lat": round(clat, 7), "lon": round(clon, 7)}})
    out.sort(key=lambda n: -n["shared_m"])
    return out[:NEIGHBOURS_MAX]


def neighbours_reach(site: dict) -> tuple[float, float, float] | None:
    """(lat, lon, radius in metres) of the parcels to ask the City for around the site: its farthest corner from its
    centre, and NEIGHBOURS_REACH_M more. None for a site with no parcel polygon."""
    ring = _open((site.get("parcel") or {}).get("polygon_lonlat") or [])
    if len(ring) < 3:
        return None
    lon0, lat0 = sum(p[0] for p in ring) / len(ring), sum(p[1] for p in ring) / len(ring)
    P = project(lat0, lon0)
    far = max(math.hypot(*P(lon, lat)) for lon, lat in ring)
    return lat0, lon0, round(min(far + NEIGHBOURS_REACH_M, 250.0), 1)


LOTS_NEAR_MAX = 400     # the most lots a map view is drawn with (four of the City's pages)


def lots_near(lat: float, lon: float, parcels: list[dict], zoning: list[dict] | None = None, max_lots: int = LOTS_NEAR_MAX) -> list[dict[str, Any]]:
    """The City's parcels round a point as lots a person can press on a map (5 Dec 2026, Kai's proposal A: "On the
    map" at stop 01, a second way in beside the address). `parcels` are the parcel dataset's records round the point;
    `zoning`, if given, names each lot's district at its centre.

    Each is {site_id, address, civic_number, polygon_lonlat, area_m2, district, cd1, centre, distance_m}, the nearest
    the point first, in the shape `neighbours` gives, so a pressed lot is read by its parcel id (lookup site_id) as a
    lot beside a site is. A record with no site_id cannot be read that way and is left out, as is a second record of
    the same parcel. Pure; no network."""
    from .area import _district_at
    from .lookup import civic_address
    P = project(float(lat), float(lon))
    out: list[dict[str, Any]] = []
    seen: set[str] = set()
    for rec in parcels or []:
        sid = str(rec.get("site_id") or "").strip()
        if not sid or sid in seen:
            continue
        pts_ll = _outer_lonlat(rec)
        if len(pts_ll) < 3:
            continue
        seen.add(sid)
        pts = [P(x, y) for x, y in pts_ll]
        clon, clat = sum(p[0] for p in pts_ll) / len(pts_ll), sum(p[1] for p in pts_ll) / len(pts_ll)
        cx, cy = P(clon, clat)
        district, cd1 = _district_at((clon, clat), zoning) if zoning else (None, None)
        out.append({"site_id": sid, "address": civic_address(rec.get("civic_number"), rec.get("streetname")) or None,
                    "civic_number": rec.get("civic_number"), "polygon_lonlat": [list(p) for p in pts_ll] + [list(pts_ll[0])],
                    "area_m2": round(abs(signed_area(pts)), 1), "district": district, "cd1": cd1,
                    "centre": {"lat": round(clat, 7), "lon": round(clon, 7)}, "distance_m": round(math.hypot(cx, cy), 1)})
    out.sort(key=lambda n: (n["distance_m"], n["site_id"]))
    return out[:max_lots]


def _outer_lonlat(rec: dict) -> list[Point]:
    """A parcel record's outer ring, open, as [lon, lat] points: the first polygon's of a MultiPolygon."""
    geom = ((rec.get("geom") or {}).get("geometry") or {})
    coords = geom.get("coordinates") or []
    outer = (coords[0][0] if coords and coords[0] else []) if geom.get("type") == "MultiPolygon" else (coords[0] if coords else [])
    return _open(outer)


def _same(values: list) -> Any:
    """The value every lot agrees on, else None (a person answers for the assembly)."""
    return values[0] if values and all(v == values[0] for v in values) else None


def _short_address(site: dict) -> str:
    return re.sub(r",\s*Vancouver.*$", "", str(site.get("address") or site.get("id") or "a lot")).strip()


def _slug(s: str) -> str:
    return re.sub(r"[^a-z0-9]+", "-", s.lower()).strip("-")


def _replace_context(first: dict, merged: dict, others: list[dict] | None = None) -> dict | None:
    """The first lot's context block (streets, buildings, trees) moved into the assembled lot's frame: the same x
    axis, the origin at the front-left of the assembled outline. Buildings standing on the assembled lot leave the
    drawing, as a single lot's do. None where the first lot carries no context."""
    osm = first.get("osm")
    fr1 = _context_frame(first)
    poly = (merged.get("parcel") or {}).get("polygon_lonlat")
    if not osm or not fr1 or not poly:
        return None
    ll = _open(poly)
    c = {"lat": sum(p[1] for p in ll) / len(ll), "lon": sum(p[0] for p in ll) / len(ll)}
    block = {k: v for k, v in osm.items() if k not in ("roads", "buildings", "trees", "sidewalks", "center", "frame", "counts", "buildings_on_site_omitted")}
    block["center"] = {**(osm.get("center") or {}), "lat": round(c["lat"], 6), "lon": round(c["lon"], 6)}
    frame = {k: v for k, v in (osm.get("frame") or {}).items() if k != "snapped_m"}
    frame["snapped_m"] = {"x": 0.0, "y": 0.0, "cross_street": ((osm.get("frame") or {}).get("snapped_m") or {}).get("cross_street")}
    block["frame"] = frame
    probe = {"osm": block, "frontage_m": merged["frontage_m"], "depth_m": merged["depth_m"]}
    fr0 = _context_frame(probe)
    ring0 = [_to_lot(fr0, lon, lat) for lon, lat in ll]
    # the frame is moved so the outline starts at x = 0, y = 0: the front-left of the assembled lot
    frame["snapped_m"]["x"] = round(min(p[0] for p in ring0), 2)
    frame["snapped_m"]["y"] = round(min(p[1] for p in ring0), 2)
    frame["origin"] = "front-left of the assembled lots' outline, in the first lot's street frame"
    fr2 = _context_frame(probe)
    ring = [_to_lot(fr2, lon, lat) for lon, lat in ll]

    def mover(fr):
        def move(pt) -> list[float]:
            e = fr["origin"][0] + pt[0] * fr["x_axis"][0] + pt[1] * fr["y_axis"][0]
            n = fr["origin"][1] + pt[0] * fr["x_axis"][1] + pt[1] * fr["y_axis"][1]
            x, y = _to_lot(fr2, fr["lon0"] + e / fr["k_lon"], fr["lat0"] + n / fr["k_lat"])
            return [round(x, 1), round(y, 1)]
        return move

    # the first lot's surroundings, then what the other lots' own lookups saw that the first did not (by id), so the
    # far side of a long assembly is drawn too
    # buildings already left out as standing on a lot: those with an outline are moved and sorted again below, the
    # older records that carry none are kept as they are
    roads, buildings, trees, walks = [], [], [], []
    on_site = [x for x in (osm.get("buildings_on_site_omitted") or []) if not x.get("polygon")]
    seen = {"roads": set(), "buildings": set(), "trees": set(), "sidewalks": set()}
    # the sidewalks (9 Dec 2026) only where the first lot's lookup recorded them: a block from before has none, and the
    # drawings tell "none recorded" from "never asked" by the key
    has_walks = "sidewalks" in osm
    for src in [first] + [s for s in (others or []) if s.get("osm")]:
        fr = _context_frame(src)
        if not fr:
            continue
        move, so = mover(fr), src["osm"]
        for r in so.get("roads") or []:
            key = (r.get("id"), len(r.get("points") or []))
            if key in seen["roads"]:
                continue
            seen["roads"].add(key)
            roads.append({**r, "points": [move(p) for p in r.get("points") or []]})
        for w in (so.get("sidewalks") or []) if has_walks else []:
            key = (w.get("id"), len(w.get("points") or []))
            if key in seen["sidewalks"]:
                continue
            seen["sidewalks"].add(key)
            walks.append({**w, "points": [move(p) for p in w.get("points") or []]})
        for b in (so.get("buildings") or []) + [x for x in (so.get("buildings_on_site_omitted") or []) if x.get("polygon")]:
            if b.get("id") in seen["buildings"]:
                continue
            seen["buildings"].add(b.get("id"))
            pg = [move(p) for p in b.get("polygon") or []]
            if len(pg) < 3:
                continue
            cx, cy = sum(p[0] for p in pg) / len(pg), sum(p[1] for p in pg) / len(pg)
            if point_in((cx, cy), ring):
                a2 = sum(pg[i][0] * pg[(i + 1) % len(pg)][1] - pg[(i + 1) % len(pg)][0] * pg[i][1] for i in range(len(pg)))
                on_site.append({**{k: b.get(k) for k in ("id", "name", "building", "height_m", "levels")}, "polygon": pg, "footprint_m2": round(abs(a2) / 2, 1)})
            else:
                buildings.append({k: v for k, v in {**b, "polygon": pg}.items() if k != "footprint_m2"})
        for t in so.get("trees") or []:
            if t.get("id") in seen["trees"]:
                continue
            seen["trees"].add(t.get("id"))
            x, y = move((t.get("x") or 0.0, t.get("y") or 0.0))
            trees.append({**t, "x": x, "y": y})
    block.update({"roads": roads, "buildings": buildings, "trees": trees, "buildings_on_site_omitted": on_site,
                  "counts": {"roads": len(roads), "buildings": len(buildings), "trees": len(trees), "buildings_on_site_omitted": len(on_site)}})
    if has_walks:
        block["sidewalks"] = walks
        block["counts"]["sidewalks"] = len(walks)
    return block


def assemble_sites(sites: list[dict], tol_m: float = TOL_M) -> dict[str, Any]:
    """One site file from several looked-up ones (each with `parcel.polygon_lonlat`), the lots on the street most of
    them are addressed on coming first and the first of those giving the front street and the context (`_main_street`).
    Raises ValueError where a lot has no parcel polygon or does not adjoin the others.

    The result keeps what every lot agrees on (district, transit tier, owner) and leaves the rest for a person. Lots
    in different districts give `zoning_district` None and `assembly.districts` lists them: nothing is tested until a
    district is chosen (`tested_district`) or the lots are run one by one."""
    if len(sites) < 2:
        raise ValueError("An assembly needs at least two lots.")
    # as handed in, the lots on the main street first (in the order pressed): the first gives the street and the
    # context, and all give their answers. 8 Dec 2026, Kai: the street most of the lots are addressed on is the main
    # frontage whatever order they are pressed in (the corner lot pressed first had made its cross street the address
    # frontage). On a tie the first pressed leads, as before.
    main = _main_street(sites)
    whole = sorted(sites, key=lambda s: _street_name(s) != main) if main else list(sites)
    # a site that is already an assembly is taken as its lots, so a third lot joins two (its own context is kept)
    sites = []
    for s in whole:
        lots_in = (s.get("assembly") or {}).get("lots") if isinstance(s.get("assembly"), dict) else None
        if lots_in:
            sites += [{"address": x.get("address"), "id": x.get("id"), "municipality": s.get("municipality"), "zoning_district": x.get("zoning_district"),
                       "cd1_bylaw_number": x.get("cd1_bylaw_number"), "street_name": x.get("street"),
                       "parcel": {"polygon_lonlat": x.get("polygon_lonlat"), "site_id": x.get("site_id")}} for x in lots_in]
        else:
            sites.append(s)
    polys = []
    for i, s in enumerate(sites):
        poly = (s.get("parcel") or {}).get("polygon_lonlat")
        if not poly or len(poly) < 3:
            raise ValueError(f"Lot {i + 1} ({_short_address(s)}) has no parcel polygon; find it by its address first.")
        polys.append(poly)
    ids = [(s.get("parcel") or {}).get("site_id") for s in sites]
    if len({i for i in ids if i}) < len([i for i in ids if i]):
        raise ValueError("The same lot is in the assembly twice.")
    try:
        res = merge_lonlat(polys, tol_m)
    except ValueError as e:
        # name the lot by its address, not its place in the list
        m = re.match(r"Lot (\d+) ", str(e))
        raise ValueError(str(e).replace(f"Lot {m.group(1)} ", f"{_short_address(sites[int(m.group(1)) - 1])} ", 1) if m else str(e)) from None
    first = whole[0]
    street = (first.get("parcel") or {}).get("street") or {}
    metrics = parcel_metrics(res["polygon_lonlat"], street.get("bearing_deg"))
    shape = None
    try:
        from .parcel_shapes import classify
        c = classify([res["polygon_lonlat"]])
        shape = {"class": c["class"], "note": c["note"], "rectangularity": round(c["rectangularity"], 3), "vertices": c["vertices"],
                 "confidence": round(c["confidence"], 2), "alternative": c["alternative"]}
    except (ValueError, ImportError):
        pass
    from .rules_loader import in_force_district_of
    districts = [in_force_district_of(s) or None for s in sites]
    same_district = _same(districts)
    names = [_short_address(s) for s in sites]
    # each lot keeps the street it is addressed on, so an assembly joined by another lot still counts its streets
    lots = [{"address": s.get("address"), "id": s.get("id"), "site_id": (s.get("parcel") or {}).get("site_id"),
             "zoning_district": s.get("zoning_district"), "cd1_bylaw_number": s.get("cd1_bylaw_number"),
             "street": s.get("street_name") or (((s.get("parcel") or {}).get("street") or {}).get("name")),
             "site_area_m2": res["areas_m2"][i], "polygon_lonlat": polys[i]} for i, s in enumerate(sites)]
    notes = [f"An assembly of {len(sites)} lots ({'; '.join(names)}), merged by First Read along {sum(x['length_m'] for x in res['shared']):.1f} m of shared lot line: "
             f"{res['area_m2']:,.1f} m² in all. The lots are separate parcels until they are consolidated."]
    if not same_district:
        notes.append("The lots are in different districts (" + ", ".join(sorted({d or "none found" for d in districts})) + "): no one schedule covers the assembly, "
                     "so nothing is tested until a district is chosen to test, or each lot is run by itself.")
    if res["holes"]:
        notes.append(f"The lots enclose a gap of {sum(res['holes']):,.1f} m² that belongs to none of them; it is left out of the area.")
    if res["overlap_m2"]:
        notes.append(f"The parcels overlap by about {res['overlap_m2']:,.1f} m² in the City's data; the area is the outline's, to confirm on a survey.")
    site: dict[str, Any] = {
        "id": _slug(" ".join(names))[:80] or "assembly",
        # lots that share an address are named once, with their count ("525 Campbell Ave (2 lots)", never the name twice)
        "address": " and ".join(f"{n} ({names.count(n)} lots)" if names.count(n) > 1 else n for n in dict.fromkeys(names)) + ", Vancouver, BC",
        "municipality": _same([s.get("municipality") for s in sites]) or first.get("municipality"),
        "zoning_district": sites[0].get("zoning_district") if same_district else None,
        "site_area_m2": res["area_m2"], "frontage_m": metrics["frontage_m"], "depth_m": metrics["depth_m"],
        "notes": " ".join(notes),
        "parcel": {"polygon_lonlat": res["polygon_lonlat"], "metrics": metrics, "shape": shape, "street": street or None,
                   "source": (first.get("parcel") or {}).get("source")},
        "assembly": {"lots": lots, "shared": res["shared"], "districts": districts, "one_district": bool(same_district),
                     "holes_m2": res["holes"], "overlap_m2": res["overlap_m2"], "tolerance_m": tol_m},
    }
    if same_district and sites[0].get("cd1_bylaw_number") is not None:
        site["cd1_bylaw_number"] = sites[0]["cd1_bylaw_number"]
    # what a person already answered on one lot is kept unless another lot answers differently
    for k in ("in_former_community_vision_area", "in_transit_oriented_area", "toa_tier", "frequent_bus_stop_within_400m",
              "has_water_and_sewer", "owner_type", "owner", "land_tenure_plan", "area_plan", "tested_district", "keep_existing_buildings"):
        if any(k in s for s in whole):
            given = [s.get(k) for s in whole if s.get(k) is not None]
            site[k] = _same(given) if given else None
    site["existing_trees_on_site"] = [t for s in whole for t in (s.get("existing_trees_on_site") or [])]
    for k in ("street_trees", "context"):
        if first.get(k) is not None:
            site[k] = first[k]
    seen, sources = set(), []
    for s in whole:
        for src in s.get("sources") or []:
            key = str(src)
            if key not in seen:
                seen.add(key)
                sources.append(src)
    site["sources"] = sources
    block = _replace_context(first, site, whole[1:])
    if block:
        site["osm"] = block
    else:
        site["notes"] += " The streets and buildings around the lots are not drawn: find the first lot with its context to place them."
    # the corner where the first lot has none: another lot of the assembly named on, or meeting, another street that
    # runs along an end of the merged lot (8 Dec 2026: two interior lots and the corner lot addressed on the cross street,
    # pressed last, merged to 37.2 m along the address street by 15.2 m with no corner seen, so R1-1 read a 15.2 m site
    # depth; Kai: the address street stays the main frontage, the cross street is the second, the lane past the far end)
    if not street.get("cross_street") and block:
        cross = _corner_street(whole, street, block, metrics)
        if cross:
            street = {**street, "cross_street": {k: cross[k] for k in ("name", "bearing_deg") if cross.get(k) is not None}}
            site["parcel"]["street"] = street
            if not (block["frame"].get("snapped_m") or {}).get("cross_street"):
                block["frame"].setdefault("snapped_m", {})["cross_street"] = {"name": cross["name"], "side": cross["side"]}
    # a corner assembly is fronted as a single corner lot is (lookup.assemble): on the long side the lots are addressed
    # on, the default since 8 Dec 2026 (Kai: "make it default but keep it as a choice"; on 525 Campbell Ave, two lots
    # merged to 37.3 m along Campbell by 15.3 m, "the back of the lot facing the other houses can be considered a side
    # yard"). The shorter street side is offered in the notes and at "Which street is the front?"; from 7 Dec it was set.
    from .lookup import corner_front_note, corner_yard_front
    other_front = corner_yard_front(street, metrics)
    if other_front and street.get("name"):
        site["front_street"] = street["name"]
        site["notes"] += " " + corner_front_note(street["name"], other_front, metrics["frontage_m"], metrics["depth_m"], lots=True)
    # a lane behind the assembly as it is fronted, from the streets drawn round it: each lot's own lookup read the lane
    # behind that lot alone, which is not the assembly's (the same 8 Dec case: the lane runs past the north end of the
    # three lots, behind none of them as each is fronted). Offered as lookup.assemble offers it, never applied here.
    if block:
        lane = _lane_behind(site)
        city_lanes = "lanes" in str(block.get("source") or "")
        front_words = f" from {site['front_face']['street']}" if site.get("front_face") else ""
        if lane:
            site.setdefault("suggested", {})["context.lane_behind"] = {
                "value": True, "source": "the streets around the lots" + (" (City of Vancouver Open Data: lanes)" if city_lanes else " (OpenStreetMap)"),
                "why": f"a lane runs behind the lots as they are fronted{front_words}, its centre line about {lane['to_centre_line_m']} m past the rear lot line",
                "also": {"context.lane_to_centre_line_m": lane["to_centre_line_m"]}}
        elif city_lanes:
            site.setdefault("suggested", {})["context.lane_behind"] = {
                "value": False, "source": "the streets around the lots (City of Vancouver Open Data: lanes)",
                "why": f"the City's lanes show none behind the lots as they are fronted{front_words}"}
    return site


def _street_name(site: dict) -> str:
    """The street a lot (or an assembly handed in) is addressed on, as osm.norm_name reads it; "" where none."""
    from .osm import norm_name
    return norm_name((((site.get("parcel") or {}).get("street") or {}).get("name")) or "")


def _main_street(sites: list[dict]) -> str | None:
    """The street most of the lots are addressed on (norm_name'd), counting an assembly handed in as each of its lots
    (each lot's own street where it recorded one, else the assembly's), the first pressed of the most on a tie; None
    where no lot names a street."""
    from .osm import norm_name
    count: dict[str, int] = {}
    for s in sites:
        own = _street_name(s)
        inner = (s.get("assembly") or {}).get("lots") if isinstance(s.get("assembly"), dict) else None
        for name in ([norm_name(x.get("street") or "") or own for x in inner] if inner else [own]):
            if name:
                count[name] = count.get(name, 0) + 1
    return max(count, key=lambda n: count[n]) if count else None      # max keeps the first of equals: the first pressed


def _road_side(block: dict, name: str, W: float, D: float) -> str | None:
    """Which end of the merged lot (x from 0 to W along the front street, y from 0 to D) a named road runs along in the
    context block: "left" or "right" where a stretch of it within 30 degrees of the end's line passes beside the lot's
    depth, its centre line within ADJOIN_M plus half its width of that end; else None (along the front, behind, or
    not near)."""
    from .boundary import ADJOIN_M
    from .osm import norm_name
    want, best = norm_name(name), None
    for rd in block.get("roads") or []:
        if not rd.get("name") or norm_name(rd["name"]) != want:
            continue
        reach = float(rd.get("width_m") or 10.0) / 2 + ADJOIN_M
        pts = [(float(p[0]), float(p[1])) for p in rd.get("points") or []]
        for (ax, ay), (bx, by) in zip(pts, pts[1:]):
            if abs(by - ay) < 1e-6 or abs(bx - ax) > abs(by - ay) * math.tan(math.radians(30)):
                continue     # not along an end of the lot
            if max(ay, by) < 0 or min(ay, by) > D:
                continue     # not beside the lot's depth
            x = (ax + bx) / 2
            for side, gap in (("left", -x), ("right", x - W)):
                if 0 <= gap <= reach and (best is None or gap < best[0]):
                    best = (gap, side)
    return best[1] if best else None


def _corner_street(lots: list[dict], street: dict, block: dict, metrics: dict) -> dict | None:
    """Another street the assembled lot turns a corner on, where the first lot named none: a street another lot is
    addressed on, or that lot's own cross street, that is not the first lot's street and runs along an end of the
    merged lot in its context. {name, bearing_deg, side}, or None."""
    from .osm import norm_name
    own = norm_name(street.get("name") or "")
    W, D = float(metrics.get("frontage_m") or 0), float(metrics.get("depth_m") or 0)
    if not own or not W or not D:
        return None
    seen = set()
    for s in lots[1:]:
        st = (s.get("parcel") or {}).get("street") or {}
        for c in [st, st.get("cross_street") or {}] + list(st.get("cross_streets") or []):
            name = (c or {}).get("name")
            if not name or norm_name(name) == own or norm_name(name) in seen:
                continue
            seen.add(norm_name(name))
            side = _road_side(block, name, W, D)
            if side:
                return {"name": name, "bearing_deg": c.get("bearing_deg"), "side": side}
    return None


def _lane_behind(site: dict) -> dict | None:
    """A lane behind the lot as it is fronted (turned to `front_face` where one is set), from the roads in its context
    block: an unnamed service way (the City's lanes; OpenStreetMap's alleys) running within 25 degrees of the front,
    past the rear lot line by at most lookup.LANE_BEYOND_REAR_M, along at least half the lot's width. {to_centre_line_m}
    from the rear lot line, or None."""
    from .boundary import apply_orientation, lot_ring, oriented_ring
    from .lookup import LANE_BEYOND_REAR_M
    try:
        o = oriented_ring(site)
    except ValueError:
        return None
    if o:
        ring = [tuple(p) for p in o["ring"]]
        move = lambda p: apply_orientation(o["orientation"], p)
    else:
        base = lot_ring(site)
        ring = [tuple(p) for p in base["ring"]] if base else [(0.0, 0.0), (float(site["frontage_m"]), float(site["depth_m"]))]
        move = lambda p: (float(p[0]), float(p[1]))
    x0, x1 = min(p[0] for p in ring), max(p[0] for p in ring)
    rear = max(p[1] for p in ring)
    best = None
    for rd in (site.get("osm") or {}).get("roads") or []:
        if rd.get("highway") != "service" or rd.get("name"):
            continue
        pts = [move(p) for p in rd.get("points") or []]
        for (ax, ay), (bx, by) in zip(pts, pts[1:]):
            if abs(bx - ax) < 1e-6 or abs(by - ay) > abs(bx - ax) * math.tan(math.radians(25)):
                continue     # not parallel to the front
            along = min(max(ax, bx), x1) - max(min(ax, bx), x0)
            beyond = (ay + by) / 2 - rear
            if along >= (x1 - x0) / 2 and -3 <= beyond <= LANE_BEYOND_REAR_M and (best is None or beyond < best):
                best = beyond
    return {"to_centre_line_m": round(max(0.0, best), 1)} if best is not None else None
