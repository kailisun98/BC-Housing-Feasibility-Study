"""Fire distances, a first reading (30 Nov 2026, the generalist plan's WP4; an architect's optional check).

For each face of the proposed mass: the lot line it faces, what runs along that line (a street, the lane, a neighbour),
the distance to the line, and the limiting distance as the building code defines it: to the lot line beside a
neighbour, to the centre line of a street or lane. That much is geometry and a definition.

What it does not do: say how much of a face may be windows. The share of unprotected openings a limiting distance
allows comes from the code's spatial separation tables (by occupancy, sprinklers, the face's area and proportions),
and those tables are not in the rules yet. Until a person reads them into layer D, the reading ends with an open item
for the architect or a code consultant, never with a pass.

    read(site, massing)  ->  {"mass", "faces": [...], "openings": {...}, "definition": {...}, "placeholders": [...]}

Declared placeholders: half a street right-of-way (10.05 m, half of Vancouver's usual 20.1 m) where the site records
no width, and the lane's centre line (checks.LANE_TO_CENTRE_LINE_M) where the site records none. Pure standard library.
"""

from __future__ import annotations

import math
from typing import Any

from .boundary import _ccw, _outward, side_of
from .checks import LANE_TO_CENTRE_LINE_M, lane_behind_of

STREET_TO_CENTRE_LINE_M = 10.05     # half a 20.1 m (66 ft) right-of-way: a placeholder until the site records the street's

DEFINITION = {
    "term": "limiting distance",
    "words": "the distance from an exposing building face to a property line, to the centre line of a street, lane or public "
             "thoroughfare, or to an imaginary line between two buildings on the same property, measured at right angles to the face",
    "source": "British Columbia Building Code, Division A, 1.4.1.2 (defined terms); the Vancouver Building By-law carries the same term",
    "verified": False,
    "measured": "here, the shortest distance from the face to that line, which is never more than the distance at right angles to the face",
    "verify": "Typed from recollection: confirm the wording and the article against the Vancouver Building By-law in force.",
}


def _seg_dist(a, b, c, d) -> float:
    """The shortest distance between segments a-b and c-d (they do not cross: one is inside the other's lot)."""
    def pt_seg(p, q, r):
        dx, dy = r[0] - q[0], r[1] - q[1]
        L2 = dx * dx + dy * dy
        t = 0.0 if L2 == 0 else max(0.0, min(1.0, ((p[0] - q[0]) * dx + (p[1] - q[1]) * dy) / L2))
        return math.hypot(p[0] - (q[0] + t * dx), p[1] - (q[1] + t * dy))
    return min(pt_seg(a, c, d), pt_seg(b, c, d), pt_seg(c, a, b), pt_seg(d, a, b))


def _runs_along(side: str, massing: dict, site: dict) -> tuple[str, str]:
    """What runs along the lot line on a side of the lot as fronted, and on what basis: "said" (a person set the lot's
    edges or answered the lane question), "on file" (the streets the lookup found: a corner's other street, a lane
    behind; 1 Dec 2026, an architect's corner lot read its flanking street as a party wall) or "assumed" (nothing
    says, so a neighbouring lot, the cautious reading)."""
    sides = (massing.get("lot") or {}).get("sides") or {}
    if sides.get(side):
        return sides[side], "said"
    if side == "front":
        return "street", "said"
    turned = bool(site.get("front_face"))        # the sides below are as the lookup found them, before any turn
    if side == "rear":
        lane = lane_behind_of(site)
        if lane is not None:
            return ("lane" if lane else "neighbour"), "said"
        if not turned and ((site.get("suggested") or {}).get("context.lane_behind") or {}).get("value") is True:
            return "lane", "on file"
        return "neighbour", "assumed"
    cross = ((((site.get("osm") or {}).get("frame") or {}).get("snapped_m") or {}).get("cross_street") or {})
    if not turned and cross.get("side") == side and cross.get("name"):
        return "street", "on file"
    return "neighbour", "assumed"


def read(site: dict, massing: dict | None) -> dict[str, Any] | None:
    """The fire distances of the proposed mass, or None where there is no massing to read."""
    if not massing:
        return None
    mass = next((m for m in massing.get("masses") or [] if m.get("name") == "proposed"), None)
    lot = [tuple(map(float, p)) for p in ((massing.get("lot") or {}).get("polygon") or [])]
    if not mass or not mass.get("footprint") or len(lot) < 3:
        return None
    lot = _ccw(lot)
    fp = _ccw([tuple(map(float, p)) for p in mass["footprint"]])
    ctx = site.get("context") or {}
    num = lambda v: v if isinstance(v, (int, float)) and not isinstance(v, bool) else None      # noqa: E731
    # the centre line: the distance where it is recorded, else half a recorded width, else the lookup's own measure
    also = (((site.get("suggested") or {}).get("context.lane_behind") or {}).get("also") or {})
    lane_w, street_w = num((ctx.get("lane") or {}).get("width_m")), num((ctx.get("street") or {}).get("width_m"))
    lane_cl = num(ctx.get("lane_to_centre_line_m")) or (lane_w / 2 if lane_w else None) or num(also.get("context.lane_to_centre_line_m"))
    street_cl = num(ctx.get("street_to_centre_line_m")) or (street_w / 2 if street_w else None)
    placeholders: list[str] = []
    faces: list[dict] = []
    for i in range(len(fp)):
        a, b = fp[i], fp[(i + 1) % len(fp)]
        length = math.hypot(b[0] - a[0], b[1] - a[1])
        if length < 0.5:
            continue
        n = _outward(a, b)
        best = None
        for j in range(len(lot)):
            c, d = lot[j], lot[(j + 1) % len(lot)]
            if math.hypot(d[0] - c[0], d[1] - c[1]) < 0.3:
                continue
            m = _outward(c, d)
            if n[0] * m[0] + n[1] * m[1] < 0.5:        # a lot line the face looks toward
                continue
            dist = _seg_dist(a, b, c, d)
            if best is None or dist < best[0]:
                best = (dist, side_of(c, d))
        if best is None:
            continue
        to_line, side = best
        along, basis = _runs_along(side, massing, site)
        said = basis == "said"
        beyond = None
        if along == "lane":
            beyond = lane_cl if lane_cl is not None else LANE_TO_CENTRE_LINE_M
            if lane_cl is None and "lane" not in " ".join(placeholders):
                placeholders.append(f"the lane's centre line is taken {LANE_TO_CENTRE_LINE_M} m past the lot line (half a standard 6.1 m lane): no width is recorded for this one")
        elif along == "street":
            beyond = street_cl if street_cl is not None else STREET_TO_CENTRE_LINE_M
            if street_cl is None and "street" not in " ".join(placeholders):
                placeholders.append(f"a street's centre line is taken {STREET_TO_CENTRE_LINE_M} m past the lot line (half a 20.1 m right-of-way): no width is recorded for this one")
        limiting = to_line + (beyond or 0.0)
        faces.append({
            "face": side_of(a, b), "length_m": round(length, 1), "faces": side, "runs_along": along, "said": said, "basis": basis,
            "to_lot_line_m": round(to_line, 2), "beyond_m": round(beyond, 2) if beyond is not None else None,
            "limiting_distance_m": round(limiting, 2),
            "measured_to": "the lot line" if along == "neighbour" else f"the centre line of the {along}",
            "note": (None if said else f"the {along} along this lot line is from the streets the lookup found; confirm it in the Site schedule's lot edges." if basis == "on file"
                     else "what runs along this lot line is assumed: a neighbouring lot. Set the lot's edges in the Site schedule if it is a street or the lane."),
        })
    if not faces:
        return None
    order = {"front": 0, "left": 1, "right": 2, "rear": 3}
    faces.sort(key=lambda f: (order.get(f["face"], 9), -f["length_m"]))
    nearest = min(faces, key=lambda f: f["limiting_distance_m"])
    return {
        "mass": mass.get("label") or "proposed", "storeys": mass.get("storeys"), "height_m": mass.get("height_m"),
        "sprinklered": site.get("sprinklered"),
        "faces": faces,
        "nearest": {"face": nearest["face"], "limiting_distance_m": nearest["limiting_distance_m"], "runs_along": nearest["runs_along"]},
        "openings": {
            "rule_id": "coverage.fire_openings", "status": "uncertain",
            "title": "Unprotected openings: the spatial separation tables are not in the rules",
            "finding": (f"The nearest face is the {nearest['face']}, {nearest['limiting_distance_m']} m to {nearest['measured_to']}. How much of each face may be windows at its "
                        "limiting distance is set by the building code's spatial separation tables, which this tool does not hold yet, so no face is passed or failed."),
            "action": "Architect or code consultant: read the allowed share of unprotected openings for each face from the Vancouver Building By-law's spatial separation tables, "
                      "by occupancy, sprinklering and the face's area.",
        },
        "definition": DEFINITION,
        "placeholders": placeholders,
    }
