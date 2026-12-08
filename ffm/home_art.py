"""The site's hero drawings, made from the tool's own data (30 Nov 2026, Kai: "redesign the home page with a hero image";
1 Dec 2026: "change the hero image into an animation", "build for 375 Glen Dr instead", and the Who page's own drawing).

A lot and its block in an aerial view, from what the tool itself reads: a site file's context (streets, buildings,
trees) and the massing of committed runs. Two drawings are made, each a configuration below:

  HOME   375 Glen Drive, for home.html: the City of Vancouver's open data (the 2009 building footprints at their recorded
         heights; Open Government Licence - Vancouver), the 51 m height limit of CD-1 (819) dashed, and three readings of
         the building from two runs. Written as a still SVG and as data (`#ha-data`) that ffm/ui/home-hero.js turns.
  WHO    998 E 19th Ave, the BC Housing case, for who.html: OpenStreetMap's context (ODbL; one building in sixty has a
         height there, so the rest stand at a height assumed from their kind, NEIGHBOUR_HEIGHT_M, and the page says so),
         the building allowed today dashed and the one Council approved in blue. A still only.

    python -m ffm.home_art            redraws both, each between its page's block-drawing markers

The drawing is an axonometric: the plan turned `phi` degrees, depth shortened by K, heights at KZ of the plan scale.
Neighbours fade with their distance from the lot. Classes are styled by ffm/ui/site.css (`.ha-*`)."""

from __future__ import annotations

import json
import math
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
UI = ROOT / "ffm" / "ui"
START, END = "<!-- block-drawing:start -->", "<!-- block-drawing:end -->"

K = 0.5                    # depth, foreshortened
KZ = 0.85                  # heights against the plan scale
W, H = 1600, 760           # the drawing's frame
REACH_M = 150.0            # what the drawing keeps of the context, from the lot's centre
DEFAULT_HEIGHT_M = 7.0     # a building with no recorded height and no kind to go by
TREE_CROWN_M = 3.0         # a crown's radius where the record gives none
# a neighbour's height where the data has none, by its OpenStreetMap kind (two storeys for a house; a placeholder)
NEIGHBOUR_HEIGHT_M = {"house": 7.5, "detached": 7.5, "residential": 7.5, "semidetached_house": 7.5, "terrace": 8.0,
                      "apartments": 11.0, "commercial": 6.0, "retail": 6.0, "church": 12.0, "school": 8.0,
                      "garage": 3.0, "garages": 3.0, "shed": 2.5, "roof": 3.0}

HOME = {
    "page": "home.html", "site": "375-glen-drive", "runs": ["as-proposed", "what-if-chf"], "base": "as-proposed",
    # S px a metre; `at` where the lot's centre lands (right of the middle and low, so the fifteen storeys have room);
    # the script swings the turn `sway` degrees either way over `period` seconds
    "view": {"S": 4.3, "at": [1040, 560], "phi": 30.0, "sway": 9.0, "period": 56.0},
    # the readings the building turns through, each a mass from a committed run; the words are the runs' own (the
    # option files name the scheme and its homes, the massing its storeys and height, checked in main()). Each first
    # line carries the run's answer 1 (7 Dec 2026, the critique: the h1 asks what the lot can take, so the drawing
    # answers it; both schemes read "Outright: yes" under CD-1 (819), and the third is the outright mass itself), in
    # plain words: "what-if", "built out", "referred" and "CD-1 (819)" were never explained on the page
    "readings": [
        {"id": "proposed", "run": "as-proposed", "mass": "proposed", "short": "As proposed",
         "l1": "As proposed in 2021: within the limits", "l2": "15 storeys · 51.0 m · 163 homes, 80 shelter beds"},
        {"id": "whatif", "run": "what-if-chf", "mass": "proposed", "short": "Social homes only",
         "l1": "The social homes alone: within the limits", "l2": "15 storeys · 45.8 m · 110 homes"},
        {"id": "limit", "run": "as-proposed", "mass": "outright", "short": "Most allowed",
         "l1": "The most the limits allow", "l2": "16 storeys · 48.8 m · FSR 6.9"},
    ],
    # dashed: the envelope the run drew, up to the height limit. CD-1 (819) is read from the draft by-law in its referral
    # report (rules/a_zoning_district.json, verified: false), so the words say so, as the memo does (1 Dec 2026, the
    # finish review: the hero must never state more than the memo)
    "limit": {"kind": "box", "l1": "The limits: 51 m high, FSR 6.9", "l2": "from the draft by-law, not yet verified"},
    "leaders": {"reading": [70, -70], "limit": ["corner", 60, 40]},   # home-hero.js draws the same
    "streets": [("E Hastings St", "E HASTINGS ST", (-20.0, -9.0)), ("Glen Drive", "GLEN DR", (75.0, 70.0)),
                ("E Cordova St", "E CORDOVA ST", (10.0, 112.0))],
    "title": "375 Glen Drive and its block, from above",
    "desc": ("An aerial drawing of the lot at 375 Glen Drive, at East Hastings Street, Vancouver, among its neighbours. "
             "Dashed, the limits its zoning sets, 51 metres high at a floor space ratio of 6.9, read from the draft "
             "by-law and not yet verified. In blue, the building proposed in 2021: 15 storeys, 163 homes and an 80-bed "
             "shelter, within the limits. The animated drawing also shows the social homes alone, also within the "
             "limits, and the most the limits allow: 16 storeys. Drawn by First Read from the City's open data and its "
             "own committed runs."),
    "live": True,
}

WHO = {
    "page": "who.html", "site": "998-e-19th-ave", "runs": ["as-approved"], "base": "as-approved",
    "view": {"S": 5.2, "at": [1010, 470], "phi": 30.0, "sway": 0.0, "period": 1.0},
    "readings": [
        {"id": "approved", "run": "as-approved", "mass": "proposed", "short": "Approved",
         "l1": "Approved by Council, July 2024", "l2": "6 storeys · 22.3 m · 105 homes"},
    ],
    # dashed: the building the zoning allows today, as the run drew it
    "limit": {"kind": "mass", "run": "as-approved", "mass": "outright", "l1": "Allowed today, without a rezoning",
              "l2": "3 storeys, 9.9 m, under the 10.7 m limit"},
    "leaders": {"reading": [36, -92], "limit": ["front", -40, 96]},
    "streets": [("East 19th Avenue", "E 19TH AVE", (95.0, -6.0)), ("East 20th Avenue", "E 20TH AVE", (40.0, 91.0)),
                ("Kingsway", "KINGSWAY", (40.0, -40.0))],
    "title": "998 E 19th Ave and its block, from above",
    "desc": ("An aerial drawing of the church lot at 998 East 19th Avenue, Vancouver, among its neighbours. The six-storey "
             "building of social housing Council approved in July 2024 stands in blue; inside it, dashed, the three-storey "
             "building the zoning allows today. Drawn by First Read from OpenStreetMap data and the approved run's own "
             "numbers."),
    "live": False,
}


def _rot(deg: float) -> tuple[float, float]:
    r = math.radians(deg)
    return math.cos(r), math.sin(r)


def _orient(o: dict | None):
    """The lot's turn (massing.json lot.orientation): new = R(θ)·old + t, as boundary.apply_orientation."""
    if not o:
        return lambda p: (float(p[0]), float(p[1]))
    c, s = _rot(float(o["rotate_deg"]))
    tx, ty = float(o["tx"]), float(o["ty"])
    return lambda p: (c * p[0] - s * p[1] + tx, s * p[0] + c * p[1] + ty)


class Proj:
    """Plan metres (x along the front, y into the lot, z up) to the frame's px, turned `phi` degrees."""

    def __init__(self, centre, view: dict, phi: float | None = None):
        self.S, self.at = view["S"], view["at"]
        self.c, self.s = _rot(view["phi"] if phi is None else phi)
        self.u0, self.v0 = self.uv(*centre)

    def uv(self, x: float, y: float) -> tuple[float, float]:
        return x * self.c - y * self.s, x * self.s + y * self.c

    def __call__(self, x: float, y: float, z: float = 0.0) -> tuple[float, float]:
        u, v = self.uv(x, y)
        return self.at[0] + (u - self.u0) * self.S, self.at[1] - (v - self.v0) * self.S * K - z * self.S * KZ

    def depth(self, x: float, y: float) -> float:
        return self.uv(x, y)[1]


def _pts(ps) -> str:
    return " ".join(f"{x:.1f},{y:.1f}" for x, y in ps)


def _area(poly) -> float:
    return sum(x1 * y2 - x2 * y1 for (x1, y1), (x2, y2) in zip(poly, poly[1:] + poly[:1])) / 2


def _ccw(poly) -> list[tuple[float, float]]:
    ring = [(round(float(p[0]), 2), round(float(p[1]), 2)) for p in poly]
    return ring[::-1] if _area(ring) < 0 else ring


def _inside(pt, poly) -> bool:
    x, y, hit = pt[0], pt[1], False
    for (x1, y1), (x2, y2) in zip(poly, poly[1:] + poly[:1]):
        if (y1 > y) != (y2 > y) and x < x1 + (y - y1) * (x2 - x1) / (y2 - y1):
            hit = not hit
    return hit


def _fade(d: float) -> float:
    """A neighbour's opacity by its distance from the lot's centre, in metres: whole to 50 m, faint by 150 m."""
    return round(max(.16, min(1.0, 1 - (d - 50) / 120)), 2)


def _band(pts, half: float) -> list[list[list[float]]]:
    """A street as quads on the ground, in metres: one a segment."""
    out = []
    for (x1, y1), (x2, y2) in zip(pts, pts[1:]):
        dx, dy = x2 - x1, y2 - y1
        n = math.hypot(dx, dy) or 1
        ox, oy = -dy / n * half, dx / n * half
        out.append([[round(x1 + ox, 2), round(y1 + oy, 2)], [round(x2 + ox, 2), round(y2 + oy, 2)],
                    [round(x2 - ox, 2), round(y2 - oy, 2)], [round(x1 - ox, 2), round(y1 - oy, 2)]])
    return out


def _mass(run: dict, name: str) -> dict:
    return next(x for x in run["masses"] if x["name"] == name)


def data(cfg: dict, site: dict, runs: dict[str, dict]) -> dict:
    """The drawing in metres, in the lot's frame: what the still is drawn from and what home-hero.js turns."""
    base = runs[cfg["base"]]
    lot = base["lot"]
    to_lot = _orient(lot.get("orientation"))
    osm = site["osm"]
    ring = _ccw(lot["polygon"])
    xs, ys = [p[0] for p in ring], [p[1] for p in ring]
    cx, cy = (min(xs) + max(xs)) / 2, (min(ys) + max(ys)) / 2
    near = lambda p: math.hypot(p[0] - cx, p[1] - cy) <= REACH_M

    roads = []
    for r in osm["roads"]:
        if r.get("highway") in ("footway", "path", "steps", "cycleway") or len(r.get("points") or []) < 2:
            continue
        pts = [to_lot(p) for p in r["points"]]
        if not any(near(p) for p in pts):
            continue
        cls = "ha-lane" if r.get("highway") == "service" else "ha-road"
        roads += [{"c": cls, "q": q} for q in _band(pts, (r.get("width_m") or 6) / 2)]

    neighbours = []
    for b in osm["buildings"]:
        poly = [to_lot(p) for p in (b.get("polygon") or [])]
        if len(poly) < 3:
            continue
        bx, by = sum(p[0] for p in poly) / len(poly), sum(p[1] for p in poly) / len(poly)
        if not near((bx, by)) or _inside((bx, by), ring):
            continue                     # too far to draw, or a building the scheme replaces
        h = float(b.get("height_m") or NEIGHBOUR_HEIGHT_M.get(str(b.get("building") or ""), DEFAULT_HEIGHT_M))
        neighbours.append({"p": [[round(x, 2), round(y, 2)] for x, y in _ccw(poly)], "h": round(h, 2),
                           "o": _fade(math.hypot(bx - cx, by - cy))})

    trees = []
    for t in osm.get("trees") or []:
        x, y = to_lot((t["x"], t["y"]))
        if not near((x, y)) or _inside((x, y), ring):
            continue
        trees.append({"x": round(x, 2), "y": round(y, 2), "r": round(max(1.5, float(t.get("crown_m") or TREE_CROWN_M)), 2),
                      "o": _fade(math.hypot(x - cx, y - cy))})

    streets = []
    for name, label, at in cfg["streets"]:
        r = next((r for r in osm["roads"] if r.get("name") == name and len(r.get("points") or []) >= 2), None)
        if not r:
            continue
        pts = [to_lot(p) for p in r["points"]]
        i = min(range(len(pts) - 1), key=lambda i: math.hypot((pts[i][0] + pts[i + 1][0]) / 2 - at[0],
                                                               (pts[i][1] + pts[i + 1][1]) / 2 - at[1]))
        streets.append({"t": label, "a": [round(c, 2) for c in pts[i]], "b": [round(c, 2) for c in pts[i + 1]]})

    readings = []
    for rd in cfg["readings"]:
        m = _mass(runs[rd["run"]], rd["mass"])
        f2f = float(m.get("floor_to_floor_m") or 3.05)
        levels = m.get("level_z_m") or [k * f2f for k in range(int(m["storeys"]))]
        readings.append({"id": rd["id"], "short": rd["short"], "l1": rd["l1"], "l2": rd["l2"],
                         "fp": [[round(float(x), 2), round(float(y), 2)] for x, y in _ccw(m["footprint"])],
                         "h": float(m["height_m"]), "n": int(m["storeys"]), "z": [round(float(z), 2) for z in levels]})

    lim = cfg["limit"]
    if lim["kind"] == "mass":
        m = _mass(runs[lim["run"]], lim["mass"])
        lp, lh = m["footprint"], float(m["height_m"])
    else:
        lp = (base.get("envelope") or {}).get("polygon") or lot["polygon"]
        lh = float(base.get("outright_height_limit_m") or 0)
    return {
        "view": dict(cfg["view"], W=W, H=H, K=K, KZ=KZ),
        "centre": [round(cx, 2), round(cy, 2)],
        "lot": [[round(x, 2), round(y, 2)] for x, y in ring],
        "limit": {"p": [[round(float(x), 2), round(float(y), 2)] for x, y in _ccw(lp)], "h": lh, "l1": lim["l1"], "l2": lim["l2"]},
        "roads": roads, "neighbours": neighbours, "trees": trees, "streets": streets, "readings": readings,
    }


# ---------------------------------------------------------------- the still, drawn as home-hero.js draws one frame

def _prism(P: Proj, ring, z0: float, z1: float, cls: str) -> list[str]:
    """A footprint raised from z0 to z1: the walls that face the viewer, then the roof (ring counter-clockwise)."""
    out = []
    for (x1, y1), (x2, y2) in zip(ring, ring[1:] + ring[:1]):
        nx, ny = (y2 - y1), -(x2 - x1)
        if nx * P.s + ny * P.c >= 0:
            continue
        side = "l" if nx * P.c - ny * P.s < 0 else "r"
        out.append(f'<polygon class="{cls}-wall-{side}" points="{_pts([P(x1, y1, z0), P(x2, y2, z0), P(x2, y2, z1), P(x1, y1, z1)])}"/>')
    out.append(f'<polygon class="{cls}-roof" points="{_pts([P(x, y, z1) for x, y in ring])}"/>')
    return out


def _leader(at, to, l1: str, l2: str, cls: str) -> str:
    (ax, ay), (bx, by) = at, to
    return (f'<g class="ha-label {cls}"><circle cx="{ax:.1f}" cy="{ay:.1f}" r="3"/>'
            f'<polyline points="{ax:.1f},{ay:.1f} {bx:.1f},{by:.1f} {bx + 18:.1f},{by:.1f}"/>'
            f'<text x="{bx + 26:.1f}" y="{by - 4:.1f}"><tspan class="l1">{l1}</tspan><tspan class="l2" x="{bx + 26:.1f}" dy="21">{l2}</tspan></text></g>')


def anchors(P: Proj, fp, h: float, limit: dict, leaders: dict):
    """Where the two leaders start and end (home-hero.js computes HOME's the same way)."""
    bx = sum(p[0] for p in fp) / len(fp)
    by = max(p[1] for p in fp)
    top = P(bx, by, h)
    dx, dy = leaders["reading"]
    reading = (top, (top[0] + dx, max(70.0, top[1] + dy)))
    ring = limit["p"]
    mode, lx, ly = leaders["limit"]
    if mode == "corner":                                   # the limit's front-right top corner
        at = P(max(p[0] for p in ring), min(p[1] for p in ring), limit["h"])
    else:                                                  # the middle of its front edge, half way up
        at = P(sum(p[0] for p in ring) / len(ring) - 6, min(p[1] for p in ring), limit["h"] * .5)
    return reading, (at, (at[0] + lx, at[1] + ly))


def still(cfg: dict, D: dict, reading: int = 0) -> str:
    """The drawing at rest, as an SVG string."""
    view = D["view"]
    P = Proj(tuple(D["centre"]), view)
    inside = lambda pt: -60 <= pt[0] <= W + 60 and -60 <= pt[1] <= H + 60
    ground = [f'<polygon class="{r["c"]}" points="{_pts([P(*p) for p in r["q"]])}"/>' for r in D["roads"]]
    ground.append(f'<polygon class="ha-lot" points="{_pts([P(*p) for p in D["lot"]])}"/>')
    things = []
    for b in D["neighbours"]:
        ring = [tuple(p) for p in b["p"]]
        bx, by = sum(p[0] for p in ring) / len(ring), sum(p[1] for p in ring) / len(ring)
        if not inside(P(bx, by)):
            continue
        things.append((P.depth(bx, by), f'<g class="ha-n" opacity="{b["o"]}">' + "".join(_prism(P, ring, 0, b["h"], "ha-n")) + "</g>"))
    for t in D["trees"]:
        gx, gy = P(t["x"], t["y"])
        if inside((gx, gy)):
            things.append((P.depth(t["x"], t["y"]), f'<ellipse class="ha-tree" opacity="{t["o"]}" cx="{gx:.1f}" cy="{gy:.1f}" rx="{t["r"] * P.S:.1f}" ry="{t["r"] * P.S * K:.1f}"/>'))
    rd = D["readings"][reading]
    fp = [tuple(p) for p in rd["fp"]]
    floors = []
    for z in rd["z"][1:]:
        for (x1, y1), (x2, y2) in zip(fp, fp[1:] + fp[:1]):
            nx, ny = (y2 - y1), -(x2 - x1)
            if nx * P.s + ny * P.c < 0:
                (a, b), (c, d) = P(x1, y1, z), P(x2, y2, z)
                floors.append(f'<line x1="{a:.1f}" y1="{b:.1f}" x2="{c:.1f}" y2="{d:.1f}"/>')
    px, py = sum(p[0] for p in fp) / len(fp), sum(p[1] for p in fp) / len(fp)
    if cfg["live"]:
        things.append((P.depth(px, py) - .01, '<g class="ha-prop">' + "".join(_prism(P, fp, 0, rd["h"], "ha-p"))
                       + f'<g class="ha-floors">{"".join(floors)}</g></g>'))
    else:
        # a still that a page builds (who.html, 1 Dec 2026): storey by storey, each storey's walls their own group, the
        # roof stepping up with them (site.css `[data-build]`), so the building rises a real storey at a time
        zs = [float(z) for z in rd["z"]] + [rd["h"]]
        storeys = []
        for i, (za, zb) in enumerate(zip(zs, zs[1:])):
            walls = [w for w in _prism(P, fp, za, zb, "ha-p") if "-wall-" in w]
            storeys.append(f'<g class="st" style="--i:{i}">{"".join(walls)}</g>')
        roof = f'<polygon class="ha-p-roof roof" style="--dy:{rd["h"] * P.S * KZ:.1f}px" points="{_pts([P(x, y, rd["h"]) for x, y in fp])}"/>'
        things.append((P.depth(px, py) - .01, f'<g class="ha-prop" style="--n:{len(zs) - 1}">' + "".join(storeys) + roof + "</g>"))
    things.sort(key=lambda t: -t[0])
    lim = D["limit"]
    edges = []
    ring = [tuple(p) for p in lim["p"]]
    for (x1, y1), (x2, y2) in zip(ring, ring[1:] + ring[:1]):
        for z in ((0.0, lim["h"]) if cfg["limit"]["kind"] == "mass" else (lim["h"],)):
            (a, b), (c, d) = P(x1, y1, z), P(x2, y2, z)
            edges.append(f'<line x1="{a:.1f}" y1="{b:.1f}" x2="{c:.1f}" y2="{d:.1f}"/>')
        (a, b), (c, d) = P(x1, y1, 0), P(x1, y1, lim["h"])
        edges.append(f'<line x1="{a:.1f}" y1="{b:.1f}" x2="{c:.1f}" y2="{d:.1f}"/>')
    (r_at, r_to), (l_at, l_to) = anchors(P, fp, rd["h"], lim, cfg["leaders"])
    labels = [_leader(r_at, r_to, rd["l1"], rd["l2"], "ha-label-prop"), _leader(l_at, l_to, lim["l1"], lim["l2"], "ha-label-out")]
    streets = []
    for s in D["streets"]:
        (a, b), (c, d) = P(*s["a"]), P(*s["b"])
        ang = math.degrees(math.atan2(d - b, c - a))
        ang = ang + 180 if (ang > 90 or ang < -90) else ang
        mx, my = (a + c) / 2, (b + d) / 2
        if inside((mx, my)):
            streets.append(f'<text class="ha-street" text-anchor="middle" transform="translate({mx:.1f} {my + 4:.1f}) rotate({ang:.1f})">{s["t"]}</text>')
    live = " data-live" if cfg["live"] else ""
    return (f'<svg class="ha"{live} viewBox="0 0 {W} {H}" preserveAspectRatio="xMidYMid slice" role="img" aria-labelledby="ha-t ha-d" xmlns="http://www.w3.org/2000/svg">'
            f'<title id="ha-t">{cfg["title"]}</title><desc id="ha-d">{cfg["desc"]}</desc>'
            f'<g class="ha-ground">{"".join(ground)}</g>'
            f'<g class="ha-things">{"".join(t[1] for t in things)}</g>'
            f'<g class="ha-out">{"".join(edges)}</g><g class="ha-labels">{"".join(labels)}</g>'
            f'<g class="ha-streets">{"".join(streets)}</g></svg>')


def draw(cfg: dict) -> str:
    """Draws one configuration into its page; returns what was written."""
    site = json.loads((ROOT / "sites" / f'{cfg["site"]}.json').read_text(encoding="utf-8"))
    runs = {r: json.loads((ROOT / "outputs" / cfg["site"] / r / "massing.json").read_text(encoding="utf-8")) for r in cfg["runs"]}
    D = data(cfg, site, runs)
    # the words on the drawing say what the masses are: hold them to the runs
    for rd in D["readings"]:
        said = re.search(r"(\d+) storeys · ([\d.]+) m", rd["l2"])
        # heights are said to one decimal (45.75 m reads 45.8 m)
        if not said or int(said.group(1)) != rd["n"] or abs(float(said.group(2)) - rd["h"]) > .051:
            raise SystemExit(f'the words "{rd["l2"]}" do not match the run: {rd["n"]} storeys, {rd["h"]} m')
    svg = still(cfg, D)
    block = f"{START}\n{svg}\n"
    if cfg["live"]:
        block += f'<script type="application/json" id="ha-data">{json.dumps(D, separators=(",", ":"))}</script>\n'
    block += END
    page = UI / cfg["page"]
    text = page.read_text(encoding="utf-8")
    if START not in text or END not in text:
        raise SystemExit(f"{page.name} has no {START} … {END} markers")
    text = re.sub(re.escape(START) + r".*?" + re.escape(END), lambda m: block, text, count=1, flags=re.S)
    page.write_text(text, encoding="utf-8")
    return f"drew {len(block):,} bytes into {page.relative_to(ROOT)}"


def main() -> int:
    for cfg in (HOME, WHO):
        if (UI / cfg["page"]).exists() and START in (UI / cfg["page"]).read_text(encoding="utf-8"):
            print(draw(cfg))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
