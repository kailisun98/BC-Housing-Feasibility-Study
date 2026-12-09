"""The rooms a home lays along its window wall (8 Dec 2026). Kai: "the floorplans seem too narrow for the two and three
bedrooms. Each bedroom would require window space as does the living room. refer to
https://www.dimensions.com/collection/bedroom-layouts to get a sense."

A home's living room and every one of its bedrooms stand on an outside wall, so the window wall a home needs is the
sum of those rooms' widths and the walls between them. The widths are read from dimensions.com's layout collections
on 8 Dec 2026. The pages give typical layouts ("recommended planning guidelines"), not minimums, and none says which
wall holds the window, so a layout's stated Width is taken as its side along the window wall, and every figure here
is a declared placeholder. The wall between rooms is First Read's own placeholder, not the source's.

    FRONTAGE_M[unit]      the window wall a home of that type needs (living room, bedrooms, walls), metres
    rooms_of(unit)        its rooms, each {key, label, width_m, depth_m}
    rooms_words(unit)     "a living room 3.35 m, a bedroom 3.05 m, ... and 0.15 m of wall each"
    record()              the figures and their sources, for the layout record and the memo

Pure, standard library only.
"""

from __future__ import annotations

from typing import Any

READ_ON = "2026-12-08"
SOURCE = "dimensions.com, the Bedroom Layouts, Living Room Layouts, Closet Layouts and Interior Doors collections"
SOURCE_URL = "https://www.dimensions.com/collection/bedroom-layouts"

# Each room: its width along the window wall and its depth, as the layout page states them (feet and metres).
ROOMS: dict[str, dict[str, Any]] = {
    "living": {"label": "a living room", "width_m": 3.35, "depth_m": 2.74,
               "basis": "Living Room, L-Shape Sofa & Armchair: 11' (3.35 m) wide, 9' (2.74 m) deep, seats 4",
               "url": "https://www.dimensions.com/element/living-room-layout-l-shape-sofa-armchair"},
    "living_large": {"label": "a living room for five", "width_m": 3.66, "depth_m": 2.74,
                     "basis": "Living Room, Sofa Facing Armchairs: 12' (3.66 m) wide, 9' (2.74 m) deep, seats 5",
                     "url": "https://www.dimensions.com/element/living-room-layout-sofa-facing-armchairs"},
    "primary": {"label": "a primary bedroom", "width_m": 3.05, "depth_m": 2.79,
                "basis": "Queen Bedroom Layouts: 10'-11' (3.05-3.35 m) wide, 9'2\"-9'8\" (2.79-2.95 m) deep; the low end",
                "url": "https://www.dimensions.com/element/queen-bedroom-layouts"},
    "bedroom": {"label": "a bedroom", "width_m": 2.6, "depth_m": 3.1,
                "basis": "Small Single Bedroom Layouts: 8'6\" (2.6 m) wide, 10'2\" (3.1 m) deep",
                "url": "https://www.dimensions.com/element/small-single-bedroom-layouts"},
}
# What a bedroom's closet and door take: a reach-in closet's "comfortable recommended depth" is 24" (61 cm), 20"
# (50.8 cm) at the least (Closet Depths); interior doors have "typical widths of 32", 36" (81.3, 91.4 cm)". Both stand
# on a bedroom's inner walls, not its window wall, so they add to a room's depth, never to the frontage.
CLOSET_DEPTH_M = 0.61
DOOR_WIDTH_M = 0.81
# First Read's placeholder, not from the source: a partition, or half a party wall, for each room along the window wall.
ROOM_WALL_M = 0.15

# The rooms on the window wall, by home type: a studio's living room is its bedroom too; a home of three bedrooms or
# more takes the larger living room (its household is five or more).
UNIT_ROOMS: dict[str, tuple[str, ...]] = {
    "studio": ("living",),
    "one_bed": ("living", "primary"),
    "two_bed": ("living", "primary", "bedroom"),
    "three_bed_plus": ("living_large", "primary", "bedroom", "bedroom"),
    "four_bed": ("living_large", "primary", "bedroom", "bedroom", "bedroom"),
}


def frontage_m(unit: str) -> float:
    """The window wall a home of this type needs: its living room and bedrooms side by side, ROOM_WALL_M each. 0 for a
    type with no rooms listed. Pure."""
    keys = UNIT_ROOMS.get(unit or "")
    return round(sum(ROOMS[k]["width_m"] + ROOM_WALL_M for k in keys), 2) if keys else 0.0


FRONTAGE_M: dict[str, float] = {k: frontage_m(k) for k in UNIT_ROOMS}


def rooms_of(unit: str) -> list[dict[str, Any]]:
    """The rooms a home of this type lays on its window wall. Pure."""
    return [{"key": k, "label": ROOMS[k]["label"], "width_m": ROOMS[k]["width_m"], "depth_m": ROOMS[k]["depth_m"]} for k in UNIT_ROOMS.get(unit or "", ())]


def bedroom_depth_m(unit: str) -> float:
    """The least depth from its window wall a home with bedrooms needs: its deepest bedroom with a closet behind it.
    0 for a studio. Pure."""
    beds = [ROOMS[k]["depth_m"] for k in UNIT_ROOMS.get(unit or "", ()) if k in ("primary", "bedroom")]
    return round(max(beds) + CLOSET_DEPTH_M, 2) if beds else 0.0


def rooms_words(unit: str) -> str:
    """The rooms in words, with their widths: "a living room 3.35 m, a primary bedroom 3.05 m and a bedroom 2.6 m,
    with 0.15 m of wall each". Pure."""
    rs = rooms_of(unit)
    if not rs:
        return ""
    bits = [f"{r['label']} {r['width_m']:g} m" for r in rs]
    said = bits[0] if len(bits) == 1 else ", ".join(bits[:-1]) + " and " + bits[-1]
    return f"{said}, with {ROOM_WALL_M:g} m of wall each"


def record() -> dict[str, Any]:
    """The figures and where they come from, for the layout record (`proportions.rooms`) and the memo. Pure."""
    return {"frontage_m": dict(FRONTAGE_M), "rooms": {k: {kk: v[kk] for kk in ("label", "width_m", "depth_m", "basis", "url")} for k, v in ROOMS.items()},
            "unit_rooms": {k: list(v) for k, v in UNIT_ROOMS.items()}, "wall_m": ROOM_WALL_M, "closet_depth_m": CLOSET_DEPTH_M, "door_width_m": DOOR_WIDTH_M,
            "source": SOURCE, "url": SOURCE_URL, "read_on": READ_ON,
            "note": ("The living room and every bedroom stand on an outside wall: the window wall a home needs is their widths and the walls between them. "
                     f"Widths from {SOURCE}, read on {READ_ON}: typical layouts the pages call planning guidelines, not minimums, and the window's wall is not "
                     f"stated, so each layout's width is taken along the window wall. The {ROOM_WALL_M:g} m of wall a room is this screen's own. All are "
                     "placeholders to replace with the architect's own room plans.")}
