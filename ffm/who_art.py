"""The Who page's small drawings (1 Dec 2026): one a situation, in the hero drawing's line work (ffm/home_art.py,
styled by site.css `.ha-*`): grey for what stands, blue for what you would test, dashed for yards and limits, paper white
for rooms a group shares. Each is a schematic in metres, the scale of a Vancouver lot, not a real site, so none names one;
the supportive-housing tower is 375 Glen Drive's as-proposed mass and limit, read from its committed run.

    python -m ffm.who_art             writes each drawing between `<!-- thumb:<id>:start -->` and `<!-- thumb:<id>:end -->`
                                       in who.html and the situation pages, wherever those markers are

A drawing fits its own box (VIEW), so the same one serves a row's thumbnail and its page's hero; strokes keep their
weight at any size (site.css `.wt`)."""

from __future__ import annotations

import json
import math
import re
from pathlib import Path

from .home_art import K, KZ, _ccw, _rot

ROOT = Path(__file__).resolve().parent.parent
UI = ROOT / "ffm" / "ui"
VIEW = (320, 200)
PAD = 12


class Scene:
    """Ground shapes, prisms and dashed edges in plan metres, projected at `phi` and fitted to VIEW."""

    def __init__(self, phi: float = 30.0):
        self.c, self.s = _rot(phi)
        self.ground: list[tuple[str, list]] = []          # (class, ring)
        self.prisms: list[tuple] = []                     # (class, ring, z0, z1, group class, floor levels)
        self.edges: list[tuple[str, list, float]] = []    # (class, ring, height): a dashed box

    def uvz(self, x, y, z=0.0):
        u, v = x * self.c - y * self.s, x * self.s + y * self.c
        return u, -v * K - z * KZ

    @staticmethod
    def rect(x, y, w, d):
        return [(x, y), (x + w, y), (x + w, y + d), (x, y + d)]

    def lot(self, x, y, w, d, cls="ha-lot"):
        self.ground.append((cls, self.rect(x, y, w, d)))

    def road(self, x, y, w, d, cls="ha-road"):
        self.ground.append((cls, self.rect(x, y, w, d)))

    def box(self, x, y, w, d, h, kind="n", z0=0.0, floors=0.0):
        # "old": a building there before, drawn as a neighbour; a page that builds the drawing shows it, then clears it
        # (site.css `.ha-before`); the drawing at rest leaves it out
        cls = {"n": "ha-n", "p": "ha-p", "sh": "ha-sh", "old": "ha-n"}[kind]
        grp = {"n": "ha-n", "p": "ha-prop", "sh": "ha-shared", "old": "ha-n ha-before"}[kind]
        ring = self.rect(x, y, w, d)
        # a building's floor lines live inside its own group, so a page that builds the drawing (site.css `.wt.play`)
        # can reveal the building and its floors together, a storey at a time (`--n` storeys)
        levels = [z0 + floors * k for k in range(1, int(round((h - z0) / floors)))] if floors else []
        self.prisms.append((cls, ring, z0, h, grp, levels))

    def dashed(self, ring, h, cls="ha-out"):
        self.edges.append((cls, ring, h))

    def svg(self, label: str, extra: str = "") -> str:
        # fit: every point the drawing uses, at unit scale
        pts = [self.uvz(x, y) for _, r in self.ground for x, y in r]
        for _, r, z0, z1, _, _ in self.prisms:
            pts += [self.uvz(x, y, z) for x, y in r for z in (z0, z1)]
        for _, r, h in self.edges:
            pts += [self.uvz(x, y, z) for x, y in r for z in (0, h)]
        x0, x1 = min(p[0] for p in pts), max(p[0] for p in pts)
        y0, y1 = min(p[1] for p in pts), max(p[1] for p in pts)
        k = min((VIEW[0] - 2 * PAD) / (x1 - x0), (VIEW[1] - 2 * PAD) / (y1 - y0))
        ox = (VIEW[0] - (x1 - x0) * k) / 2 - x0 * k
        oy = (VIEW[1] - (y1 - y0) * k) / 2 - y0 * k

        def P(x, y, z=0.0):
            u, v = self.uvz(x, y, z)
            return f"{ox + u * k:.1f},{oy + v * k:.1f}"

        out = [f'<polygon class="{cls}" points="{" ".join(P(x, y) for x, y in r)}"/>' for cls, r in self.ground]
        things = []
        for cls, ring, z0, z1, grp, levels in self.prisms:
            ring = _ccw(ring)
            parts = []
            if levels:
                # a building with storeys is drawn storey by storey (1 Dec 2026, the finish review: a horizontal clip cut
                # the iso floor lines into wedges): each storey's walls are their own group (`.st`, `--i` its number), so a
                # page that builds the drawing reveals one storey at a time, and the roof (`.roof`, `--dy` the height in
                # the drawing's units) steps up with them. The walls' edges are the floor lines.
                zs = [z0] + list(levels) + [z1]
                for i, (za, zb) in enumerate(zip(zs, zs[1:])):
                    walls = []
                    for (xa, ya), (xb, yb) in zip(ring, ring[1:] + ring[:1]):
                        nx, ny = (yb - ya), -(xb - xa)
                        if nx * self.s + ny * self.c >= 0:
                            continue
                        side = "l" if nx * self.c - ny * self.s < 0 else "r"
                        walls.append(f'<polygon class="{cls}-wall-{side}" points="{P(xa, ya, za)} {P(xb, yb, za)} {P(xb, yb, zb)} {P(xa, ya, zb)}"/>')
                    parts.append(f'<g class="st" style="--i:{i}">{"".join(walls)}</g>')
                dy = (z1 - z0) * KZ * k
                parts.append(f'<polygon class="{cls}-roof roof" style="--dy:{dy:.1f}px" points="{" ".join(P(x, y, z1) for x, y in ring)}"/>')
                cx, cy = sum(p[0] for p in ring) / 4, sum(p[1] for p in ring) / 4
                things.append((cx * self.s + cy * self.c, z0, f'<g class="{grp}" style="--n:{len(zs) - 1}">{"".join(parts)}</g>'))
                continue
            for (xa, ya), (xb, yb) in zip(ring, ring[1:] + ring[:1]):
                nx, ny = (yb - ya), -(xb - xa)
                if nx * self.s + ny * self.c >= 0:
                    continue
                side = "l" if nx * self.c - ny * self.s < 0 else "r"
                parts.append(f'<polygon class="{cls}-wall-{side}" points="{P(xa, ya, z0)} {P(xb, yb, z0)} {P(xb, yb, z1)} {P(xa, ya, z1)}"/>')
            parts.append(f'<polygon class="{cls}-roof" points="{" ".join(P(x, y, z1) for x, y in ring)}"/>')
            lines = []
            for z in levels:
                for (xa, ya), (xb, yb) in zip(ring, ring[1:] + ring[:1]):
                    nx, ny = (yb - ya), -(xb - xa)
                    if nx * self.s + ny * self.c < 0:
                        a, b = P(xa, ya, z).split(","), P(xb, yb, z).split(",")
                        lines.append(f'<line x1="{a[0]}" y1="{a[1]}" x2="{b[0]}" y2="{b[1]}"/>')
            if lines:
                parts.append(f'<g class="ha-floors">{"".join(lines)}</g>')
            storeys = f' style="--n:{len(levels) + 1}"' if levels else ""
            cx, cy = sum(p[0] for p in ring) / 4, sum(p[1] for p in ring) / 4
            things.append((cx * self.s + cy * self.c, z0, f'<g class="{grp}"{storeys}>{"".join(parts)}</g>'))
        things.sort(key=lambda t: (-t[0], t[1]))
        out += [t[2] for t in things]
        for cls, ring, h in self.edges:
            ls = []
            for (xa, ya), (xb, yb) in zip(ring, ring[1:] + ring[:1]):
                for z in (0.0, h):
                    a, b = P(xa, ya, z).split(","), P(xb, yb, z).split(",")
                    ls.append(f'<line x1="{a[0]}" y1="{a[1]}" x2="{b[0]}" y2="{b[1]}"/>')
                a, b = P(xa, ya, 0).split(","), P(xa, ya, h).split(",")
                ls.append(f'<line x1="{a[0]}" y1="{a[1]}" x2="{b[0]}" y2="{b[1]}"/>')
            out.append(f'<g class="{cls}">{"".join(ls)}</g>')
        return (f'<svg class="wt{" " + extra if extra else ""}" viewBox="0 0 {VIEW[0]} {VIEW[1]}" xmlns="http://www.w3.org/2000/svg" role="img" '
                f'aria-label="{label}">{"".join(out)}</svg>')


def _street_row(S: Scene, lots: int, w: float = 10.0, d: float = 37.0, skip=()) -> None:
    """A row of narrow lots on a street, a house on each but those in `skip`."""
    S.road(-4, -14, lots * w + 8, 11)
    for i in range(lots):
        S.lot(i * w, 0, w, d)
        if i not in skip:
            S.box(i * w + 1.5, 6, w - 3, 13, 7.5)


def house() -> str:
    S = Scene()
    _street_row(S, 5, skip=(2,))
    S.ground.append(("ha-yards", S.rect(21.2, 6, 7.6, 25)))            # the yards on the lot in question
    S.ground.append(("ha-old", S.rect(21.5, 6, 7, 13)))                # the house there now, on the ground
    S.box(21.5, 6, 7, 24, 10.2, kind="p", floors=3.4)                  # a multiplex, three storeys
    return S.svg("A row of houses on narrow lots; on one, the house there now dashed on the ground and a three-storey multiplex in blue inside the yards")


def households() -> str:
    """Before and after (1 Dec 2026, Kai: "start from previous massing, combining the two sites and the new massing
    built up"): two houses on two narrow lots, the lots joined into one site, the houses cleared, then the shared
    building rising, its ground floor first. At rest the drawing shows the after: the joined site and the building."""
    S = Scene()
    S.road(-4, -14, 48, 11)
    S.lot(0, 0, 10, 37)
    S.lot(30, 0, 10, 37)
    S.lot(10, 0, 20, 37)                                               # the two lots, outlined as one
    S.ground.append(("ha-lotline", [(20, 0), (20, 37)]))               # the line between them, before they join
    S.ground.append(("ha-pick-lot", S.rect(10, 0, 20, 37)))            # the joined site
    S.ground.append(("ha-shared-line", [(20, 0), (20, 37)]))           # their old shared line, once joined
    S.box(1.5, 6, 7, 13, 7.5)
    S.box(31.5, 6, 7, 13, 7.5)
    S.box(11.5, 6, 7, 13, 7.5, kind="old")                             # the two houses there before
    S.box(21.5, 6, 7, 13, 7.5, kind="old")
    S.box(11.5, 5, 17, 24, 3.3, kind="sh")                             # the ground floor the households share
    S.box(11.5, 5, 17, 24, 10.2, kind="p", z0=3.3, floors=3.45)        # their homes above
    return S.svg("Two narrow lots, each with a house, joined into one site; the houses cleared, and a three-storey "
                 "building in their place: its ground floor in white for the rooms the households share, the homes "
                 "above in blue", extra="wt-households")


def two_lots() -> str:
    S = Scene()
    S.road(-4, -14, 58, 11)
    S.road(-4, 37, 58, 6, cls="ha-lane")                               # the lane behind
    for i in range(5):
        S.lot(i * 10, 0, 10, 37)
    S.box(1.5, 6, 7, 13, 7.5)
    S.box(41.5, 6, 7, 13, 7.5)
    S.ground.append(("ha-shared-line", [(20, 0), (20, 37)]))           # the line the two lots share
    S.box(11.5, 4, 17, 26, 13.6, kind="p", floors=3.4)                 # one building across both
    S.box(31.5, 6, 7, 13, 7.5)
    return S.svg("Five narrow lots on a street with a lane behind; two side by side joined into one site, their shared line dashed, one four-storey building in blue across both")


def supportive() -> str:
    """375 Glen Drive's as-proposed mass and its CD-1 height limit, from the committed run, on its lot."""
    m = json.loads((ROOT / "outputs" / "375-glen-drive" / "as-proposed" / "massing.json").read_text(encoding="utf-8"))
    S = Scene()
    lot = m["lot"]["polygon"]
    S.road(-6, -14, 72, 11)
    S.ground.append(("ha-lot", [tuple(p) for p in lot]))
    S.box(-30, 4, 22, 18, 9.0)
    S.box(68, 8, 18, 24, 12.0)
    prop = next(x for x in m["masses"] if x["name"] == "proposed")
    xs, ys = [p[0] for p in prop["footprint"]], [p[1] for p in prop["footprint"]]
    S.box(min(xs), min(ys), max(xs) - min(xs), max(ys) - min(ys), float(prop["height_m"]), kind="p", floors=float(prop["floor_to_floor_m"]))
    env = (m.get("envelope") or {}).get("polygon") or lot
    S.dashed([tuple(p) for p in env], float(m.get("outright_height_limit_m") or prop["height_m"]))
    return S.svg("375 Glen Drive: a fifteen-storey building in blue on its corner lot, inside the dashed 51 metre height limit read from the draft by-law, between low neighbours")


def block() -> str:
    S = Scene(phi=28.0)
    S.road(-4, -14, 68, 11)
    S.road(-4, 37, 68, 6, cls="ha-lane")
    S.road(-4, 80, 68, 11)
    chosen = {(0, 2), (0, 3), (1, 3)}
    for row, y0 in ((0, 0), (1, 43)):
        for i in range(6):
            S.lot(i * 10, y0, 10, 37, cls="ha-pick-lot" if (row, i) in chosen else "ha-lot")
            yy = y0 + 6 if row == 0 else y0 + 18
            if (row, i) in chosen:
                S.box(i * 10 + 1.5, yy, 7, 13, 7.5)
                S.dashed(S.rect(i * 10 + 1, y0 + 3, 8, 31), 14.0, cls="ha-out ha-out-pick")
            else:
                S.box(i * 10 + 1.5, yy, 7, 13, 7.5)
    return S.svg("Twelve lots on a block, two rows with a lane between, a house on each; three lots outlined in blue with the envelope a rezoning would allow dashed over them")


DRAWINGS = {"house": house, "households": households, "two-lots": two_lots, "supportive-housing": supportive, "block": block}
PAGES = ["who.html", "who-church-lot.html", "who-house.html", "who-households.html", "who-two-lots.html",
         "who-supportive-housing.html", "who-block.html"]


def elevation() -> str | None:
    """The case page's street elevation of 998 E 19th Ave (case.html's hero drawing, made from the memo's own numbers),
    for the church-lot situation: the same drawing, so the case reads the same wherever it appears."""
    m = re.search(r"<svg[^>]*hero-case[\s\S]*?</svg>", (UI / "case.html").read_text(encoding="utf-8"))
    return m.group(0) if m else None


def main() -> int:
    made = {k: f() for k, f in DRAWINGS.items()}
    elev = elevation()
    if elev:
        made["elevation"] = elev
    for name in PAGES:
        page = UI / name
        if not page.exists():
            continue
        text = page.read_text(encoding="utf-8")
        n = 0
        for k, svg in made.items():
            a, b = (f"<!-- {k}:start -->", f"<!-- {k}:end -->") if k == "elevation" else (f"<!-- thumb:{k}:start -->", f"<!-- thumb:{k}:end -->")
            if a in text:
                text, c = re.subn(re.escape(a) + r".*?" + re.escape(b), lambda _m: f"{a}{svg}{b}", text, flags=re.S)
                n += c
        page.write_text(text, encoding="utf-8")
        if n:
            print(f"{name}: {n} drawing(s)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
