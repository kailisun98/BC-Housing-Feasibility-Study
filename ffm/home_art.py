"""The home page's hero drawing (30 Nov 2026, Kai: "redesign the home page with a hero image", drawn from the tool's data).

998 E 19th Ave and its block in an aerial view, from what the tool itself reads: the site file's context from
OpenStreetMap (the streets, 60 buildings, 17 trees; ODbL, attributed on the page) and the as-approved run's massing
(the lot, the yards, the building allowed today, the building Council approved). Nothing is invented but the
neighbours' heights: OpenStreetMap gives one of the 60, so each other building stands at a height assumed from its kind
(NEIGHBOUR_HEIGHT_M), and the page's caption says so.

    python -m ffm.home_art            redraws it into ffm/ui/home.html between the block-drawing markers

The drawing is an axonometric: the plan turned 30 degrees (the front street, E 19th Ave, runs up to the right), depth
shortened by half, heights at 0.85 of the plan scale. Neighbours fade with their distance from the lot, so the page's
words can sit over the quiet edge of the block. Classes are styled by ffm/ui/site.css (`.ha-*`)."""

from __future__ import annotations

import json
import math
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SITE = ROOT / "sites" / "998-e-19th-ave.json"
MASSING = ROOT / "outputs" / "998-e-19th-ave" / "as-approved" / "massing.json"
PAGE = ROOT / "ffm" / "ui" / "home.html"
START, END = "<!-- block-drawing:start -->", "<!-- block-drawing:end -->"

PHI = math.radians(30)     # the plan's turn
K = 0.5                    # depth, foreshortened
KZ = 0.85                  # heights against the plan scale
S = 5.2                    # px a metre
W, H = 1600, 760           # the drawing's frame
# where the lot's centre lands in the frame: right of the middle, so the words sit over the block's far edge
LOT_AT = (1010, 470)

# a neighbour's height where the data has none, by its OpenStreetMap kind (two storeys for a house; a placeholder)
NEIGHBOUR_HEIGHT_M = {"house": 7.5, "detached": 7.5, "residential": 7.5, "semidetached_house": 7.5, "terrace": 8.0,
                      "apartments": 11.0, "commercial": 6.0, "retail": 6.0, "church": 12.0, "school": 8.0,
                      "garage": 3.0, "garages": 3.0, "shed": 2.5, "roof": 3.0}
DEFAULT_HEIGHT_M = 7.0
TREE_CROWN_M = 3.6        # a crown's radius where the data gives none (OpenStreetMap gives none here)


def _uv(x: float, y: float) -> tuple[float, float]:
    return x * math.cos(PHI) - y * math.sin(PHI), x * math.sin(PHI) + y * math.cos(PHI)


class Proj:
    """Plan metres (x along the frontage, y into the lot, z up) to the frame's px."""

    def __init__(self, centre: tuple[float, float]):
        self.u0, self.v0 = _uv(*centre)

    def __call__(self, x: float, y: float, z: float = 0.0) -> tuple[float, float]:
        u, v = _uv(x, y)
        return LOT_AT[0] + (u - self.u0) * S, LOT_AT[1] - (v - self.v0) * S * K - z * S * KZ

    def depth(self, x: float, y: float) -> float:
        return _uv(x, y)[1]


def _pts(ps) -> str:
    return " ".join(f"{x:.1f},{y:.1f}" for x, y in ps)


def _area(poly) -> float:
    return sum(x1 * y2 - x2 * y1 for (x1, y1), (x2, y2) in zip(poly, poly[1:] + poly[:1])) / 2


def _prism(P: Proj, poly, z0: float, z1: float, cls: str, extra: str = "") -> list[str]:
    """A footprint raised from z0 to z1: the walls that face the viewer, then the roof."""
    ring = [tuple(p) for p in poly]
    if _area(ring) < 0:
        ring = ring[::-1]                                  # counter-clockwise, so (dy, -dx) points out
    out = []
    for (x1, y1), (x2, y2) in zip(ring, ring[1:] + ring[:1]):
        nx, ny = (y2 - y1), -(x2 - x1)
        nv = nx * math.sin(PHI) + ny * math.cos(PHI)       # toward the viewer when negative
        if nv >= 0:
            continue
        nu = nx * math.cos(PHI) - ny * math.sin(PHI)
        side = "l" if nu < 0 else "r"
        out.append(f'<polygon class="{cls}-wall-{side}" points="{_pts([P(x1, y1, z0), P(x2, y2, z0), P(x2, y2, z1), P(x1, y1, z1)])}"/>')
    out.append(f'<polygon class="{cls}-roof" points="{_pts([P(x, y, z1) for x, y in ring])}"{extra}/>')
    return out


def _band(P: Proj, pts, half: float) -> list[str]:
    """A street drawn as a band on the ground: a quad a segment, a disc at each joint."""
    out = []
    for (x1, y1), (x2, y2) in zip(pts, pts[1:]):
        dx, dy = x2 - x1, y2 - y1
        n = math.hypot(dx, dy) or 1
        ox, oy = -dy / n * half, dx / n * half
        out.append(_pts([P(x1 + ox, y1 + oy), P(x2 + ox, y2 + oy), P(x2 - ox, y2 - oy), P(x1 - ox, y1 - oy)]))
    return out


def _fade(d: float) -> float:
    """A neighbour's opacity by its distance from the lot's centre, in metres: whole to 45 m, faint by 150 m."""
    return round(max(.16, min(1.0, 1 - (d - 45) / 130)), 2)


def drawing(site: dict, massing: dict) -> str:
    osm, lot = site["osm"], massing["lot"]
    cx, cy = lot["frontage_m"] / 2, lot["depth_m"] / 2
    P = Proj((cx, cy))
    inside = lambda pt: -40 <= pt[0] <= W + 40 and -40 <= pt[1] <= H + 40

    # the ground: the streets, the lot and its yards
    ground = []
    for r in osm["roads"]:
        if r.get("highway") in ("footway", "path", "steps", "cycleway"):
            continue
        quads = _band(P, r["points"], (r.get("width_m") or 6) / 2)
        cls = "ha-lane" if r.get("highway") == "service" else "ha-road"
        ground += [f'<polygon class="{cls}" points="{q}"/>' for q in quads]
    ground.append(f'<polygon class="ha-lot" points="{_pts([P(x, y) for x, y in lot["polygon"]])}"/>')
    env = massing.get("envelope") or {}
    if env.get("polygon"):
        ground.append(f'<polygon class="ha-yards" points="{_pts([P(x, y) for x, y in env["polygon"]])}"/>')

    # the things that stand, far to near: the neighbours, the trees and the two buildings on the lot
    things = []
    for b in osm["buildings"]:
        poly = b.get("polygon") or []
        if len(poly) < 3:
            continue
        bx = sum(p[0] for p in poly) / len(poly)
        by = sum(p[1] for p in poly) / len(poly)
        if not inside(P(bx, by)):
            continue
        h = b.get("height_m") or NEIGHBOUR_HEIGHT_M.get(str(b.get("building") or ""), DEFAULT_HEIGHT_M)
        op = _fade(math.hypot(bx - cx, by - cy))
        things.append((P.depth(bx, by), f'<g class="ha-n" opacity="{op}">' + "".join(_prism(P, poly, 0, h, "ha-n")) + "</g>"))
    for t in osm.get("trees") or []:
        x, y = t["x"], t["y"]
        if not inside(P(x, y)):
            continue
        # a tree is a ring on the ground at its crown's size, as the tool's plans draw one (30 Nov 2026, the review:
        # stems and a green fill were a picture of a tree, not a drawing of one)
        gx, gy = P(x, y)
        op = _fade(math.hypot(x - cx, y - cy))
        things.append((P.depth(x, y), f'<ellipse class="ha-tree" opacity="{op}" cx="{gx:.1f}" cy="{gy:.1f}" rx="{TREE_CROWN_M * S:.1f}" ry="{TREE_CROWN_M * S * K:.1f}"/>'))
    masses = {m["name"]: m for m in massing["masses"]}
    prop, outr = masses.get("proposed"), masses.get("outright")
    if prop:
        fp = prop["footprint"]
        px = sum(p[0] for p in fp) / len(fp)
        py = sum(p[1] for p in fp) / len(fp)
        f2f = prop.get("floor_to_floor_m") or 3.3
        floors = []
        ring = [tuple(p) for p in fp]
        if _area(ring) < 0:
            ring = ring[::-1]
        for k in range(1, int(prop.get("storeys") or 1)):
            z = k * f2f
            for (x1, y1), (x2, y2) in zip(ring, ring[1:] + ring[:1]):
                nx, ny = (y2 - y1), -(x2 - x1)
                if nx * math.sin(PHI) + ny * math.cos(PHI) < 0:
                    (a, b), (c, d) = P(x1, y1, z), P(x2, y2, z)
                    floors.append(f'<line x1="{a:.1f}" y1="{b:.1f}" x2="{c:.1f}" y2="{d:.1f}"/>')
        things.append((P.depth(px, py) - .01, '<g class="ha-prop">' + "".join(_prism(P, fp, 0, prop["height_m"], "ha-p"))
                       + f'<g class="ha-floors">{"".join(floors)}</g></g>'))
    things.sort(key=lambda t: -t[0])

    # what is allowed today: its edges dashed, over the approved building it sits inside
    over = []
    if outr:
        ring = [tuple(p) for p in outr["footprint"]]
        z1 = outr["height_m"]
        edges = []
        for (x1, y1), (x2, y2) in zip(ring, ring[1:] + ring[:1]):
            for z in (0, z1):
                (a, b), (c, d) = P(x1, y1, z), P(x2, y2, z)
                edges.append(f'<line x1="{a:.1f}" y1="{b:.1f}" x2="{c:.1f}" y2="{d:.1f}"/>')
            (a, b), (c, d) = P(x1, y1, 0), P(x1, y1, z1)
            edges.append(f'<line x1="{a:.1f}" y1="{b:.1f}" x2="{c:.1f}" y2="{d:.1f}"/>')
        over.append(f'<g class="ha-out">{"".join(edges)}</g>')

    # the words on the drawing: the two buildings, the streets
    labels = []

    def leader(at, to, l1: str, l2: str, cls: str) -> None:
        """A dot on the building, a line to the words, the words set off its end. The words never run past x 1440 of
        the frame (30 Nov 2026: hung off the building's right end, they ran off the window at 1440 and 1280 px wide)."""
        (ax, ay), (bx, by) = at, to
        labels.append(f'<g class="ha-label {cls}"><circle cx="{ax:.1f}" cy="{ay:.1f}" r="3"/><polyline points="{ax:.1f},{ay:.1f} {bx:.1f},{by:.1f} {bx + 18:.1f},{by:.1f}"/>'
                      f'<text x="{bx + 26:.1f}" y="{by - 4:.1f}"><tspan class="l1">{l1}</tspan><tspan class="l2" x="{bx + 26:.1f}" dy="21">{l2}</tspan></text></g>')

    if prop:
        # from the middle of the roof's back edge, up over the block behind it
        fp = prop["footprint"]
        bx_, by_ = sum(p[0] for p in fp) / len(fp), max(p[1] for p in fp)
        top = P(bx_ - 6, by_, prop["height_m"])
        leader(top, (top[0] + 36, top[1] - 92), "Approved by Council, July 2024",
               f'{prop["storeys"]} storeys · {prop["height_m"]:g} m · 105 homes', "ha-label-prop")
    if outr:
        # from the middle of its front edge, down past the street
        fp = outr["footprint"]
        fx_, fy_ = sum(p[0] for p in fp) / len(fp), min(p[1] for p in fp)
        foot = P(fx_ - 6, fy_, outr["height_m"] * .5)
        limit = massing.get("outright_height_limit_m")
        leader(foot, (foot[0] - 40, foot[1] + 96), "Allowed today, without a rezoning",
               f'{outr["storeys"]} storeys, {outr["height_m"]:g} m' + (f', under the {limit:g} m limit' if limit else ""), "ha-label-out")

    def street(name: str, label: str, near: tuple[float, float]) -> None:
        """The street's name on its segment nearest a point of the plan (metres), along the street."""
        r = next((r for r in osm["roads"] if r.get("name") == name and len(r["points"]) >= 2), None)
        if not r:
            return
        pts = r["points"]
        best = min(range(len(pts) - 1), key=lambda i: math.hypot((pts[i][0] + pts[i + 1][0]) / 2 - near[0],
                                                                     (pts[i][1] + pts[i + 1][1]) / 2 - near[1]))
        (x1, y1), (x2, y2) = pts[best], pts[best + 1]
        (a, b), (c, d) = P(x1, y1), P(x2, y2)
        ang = math.degrees(math.atan2(d - b, c - a))
        if ang > 90 or ang < -90:
            ang += 180
        mx, my = P((x1 + x2) / 2, (y1 + y2) / 2)
        if inside((mx, my)):
            labels.append(f'<text class="ha-street" text-anchor="middle" transform="translate({mx:.1f} {my + 4:.1f}) rotate({ang:.1f})">{label}</text>')

    # each name where the words over the drawing's left edge leave it clear (30 Nov 2026: Windsor St, the side street,
    # ran under the address form at every width, so it goes unnamed here; the tool's own plan names it)
    # E 19th Ave on its stretch past the lot's far end, clear of the "allowed today" leader that drops from the front
    street(osm["frame"].get("front_street") or "East 19th Avenue", "E 19TH AVE", (95, -6))
    street("East 20th Avenue", "E 20TH AVE", (40, 91))
    street("Kingsway", "KINGSWAY", (40, -40))

    title = "998 E 19th Ave and its block, from above"
    desc = ("An aerial drawing of the lot at 998 East 19th Avenue, Vancouver, among its neighbours. The six-storey building "
            "Council approved in July 2024 stands in blue; inside it, dashed, the three-storey building the zoning allows "
            "today. Drawn by First Read from City and OpenStreetMap data and the approved run's own numbers.")
    # `hero-iso` too: site.js plays a drawing of that class the first time the page is seen (`.play`)
    return (f'<svg class="ha hero-iso" viewBox="0 0 {W} {H}" preserveAspectRatio="xMidYMid slice" role="img" aria-labelledby="ha-t ha-d" xmlns="http://www.w3.org/2000/svg">'
            f'<title id="ha-t">{title}</title><desc id="ha-d">{desc}</desc>'
            f'<g class="ha-ground">{"".join(ground)}</g>'
            f'<g class="ha-things">{"".join(t[1] for t in things)}</g>'
            f'{"".join(over)}<g class="ha-labels">{"".join(labels)}</g></svg>')


def main() -> int:
    site = json.loads(SITE.read_text(encoding="utf-8"))
    massing = json.loads(MASSING.read_text(encoding="utf-8"))
    svg = drawing(site, massing)
    page = PAGE.read_text(encoding="utf-8")
    if START not in page or END not in page:
        raise SystemExit(f"{PAGE.name} has no {START} … {END} markers")
    page = re.sub(re.escape(START) + r".*?" + re.escape(END), lambda m: f"{START}\n{svg}\n{END}", page, count=1, flags=re.S)
    PAGE.write_text(page, encoding="utf-8")
    print(f"drew {len(svg):,} bytes into {PAGE.relative_to(ROOT)}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
