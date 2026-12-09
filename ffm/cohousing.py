"""Cohousing: households, the spaces they share, the mixes that may work and what each household carries
(30 Nov 2026, the generalist plan's WP7).

A cohousing group asks a different question of the same lot: not "how many homes for which funder" but "how many
households, sharing what, and what does each of us carry". Nothing here is a rule. It reads what the run already
holds (the option's homes, the shared spaces as the option's own programs, the layout's areas, the pro-forma's
capital cost) and does the group's arithmetic on it:

    shared_spaces(households)            a starting list of shared spaces sized to the group, each a declared placeholder
    mixes(site, on, gfa, shared_m2)      the bedroom mixes the floor area holds once the shared spaces are taken out
    read(ledger, layout, proforma)       the group's table for a run: households, shared spaces and their share of the
                                         floor, the floor and the cost each kind of home carries, what is not counted
    guide(site, option, on)              what stop 02 shows before a run (the server and the static page both return it)
    common_house(site, option)           the house kept on the lot as the group's common house, and whether the shared
                                         spaces put in it fit its floor
    rooms(option), place(spaces, rooms)  an R1-1 form's shared rooms (r11's collective space) and the list put in them,
                                         first fit; the plans draw the same placement (layout.shared_rooms)

The shared spaces live on the option as `layout.extra_programs` [{label, area_m2}], which the plans already place as
blocks, so they are in the floor area, the plans, the package and the Revit schedule with nothing new to carry.
A run is read as cohousing where `option.cohousing` is true. Where the group keeps the house on the lot as its common
house (site.kept_as "common_house", 5 Dec 2026, wish list piece 2), the spaces it holds are `option.common_house.shared`
instead: the plans do not place them, and they take none of the new building's floor or cost.

Declared placeholders, to be replaced by the group's own brief: every figure in SHARED_SPACES. They are this tool's
starting sizes, not a standard and not from a source. Pure standard library.
"""

from __future__ import annotations

from datetime import date
from typing import Any

from .rules_loader import Rule, district_of, load_rules

# key, label, m² per household, least m², fixed m² (None where it grows with the group): placeholders, see above
SHARED_SPACES = [
    ("common_room", "Common room and kitchen", 4.0, 40.0, None),
    ("guest_room", "Guest room", None, None, 16.0),
    ("workshop", "Workshop and storage", None, None, 20.0),
    ("laundry", "Shared laundry", None, None, 10.0),
]
PLACEHOLDER_NOTE = "this tool's starting size, a placeholder: the group's own brief replaces it"


def shared_spaces(households: int) -> list[dict[str, Any]]:
    """A starting list of shared spaces for a group of `households`, each with its area and how it was sized."""
    n = max(0, int(households or 0))
    out = []
    for key, label, per, least, fixed in SHARED_SPACES:
        if fixed is not None:
            out.append({"key": key, "label": label, "area_m2": fixed, "basis": f"{fixed:g} m², {PLACEHOLDER_NOTE}"})
        else:
            area = round(max(least or 0.0, (per or 0.0) * n), 1)
            out.append({"key": key, "label": label, "area_m2": area, "basis": f"{per:g} m² a household, at least {least:g} m²; {PLACEHOLDER_NOTE}"})
    return out


def _spaces(items: Any) -> list[dict[str, Any]]:
    out = []
    for ex in (items if isinstance(items, list) else []):
        try:
            area = float(ex.get("area_m2"))
        except (TypeError, ValueError, AttributeError):
            continue
        if area > 0 and str(ex.get("label") or "").strip():
            out.append({"label": str(ex["label"]).strip(), "area_m2": round(area, 1)})
    return out


def _shared_of(option: dict) -> list[dict[str, Any]]:
    """The shared spaces placed in the new building (option.layout.extra_programs)."""
    return _spaces((option.get("layout") or {}).get("extra_programs"))


FIT_GRACE_M2 = 1.0      # the plans' own grace on a program's area (layout.place_zones reads 1 m² short as placed)
FLOOR_WORDS = lambda lv: "ground floor" if lv == 0 else f"level {lv + 1}"


def rooms_of(building: dict | None) -> list[dict[str, Any]]:
    """The rooms an R1-1 form gives the residents in one of its buildings (r11 ground use "collective", 8 Dec 2026, the
    cohousing walk-through): each shared cell (limits.r11_cells, kind "common") floor by floor, with its floor area
    from the building's width and depth. A common house in a row of rowhouses is a room on each of its floors.
    [{key, name, level, area_m2}], in the order the plans draw them. Pure."""
    b = building if isinstance(building, dict) else {}
    try:
        w, d = float(b.get("w") or 0), float(b.get("d") or 0)
    except (TypeError, ValueError):
        return []
    out = []
    for lv, row in enumerate(b.get("cells") or []):
        for c in row or []:
            if not (isinstance(c, dict) and c.get("kind") == "common"):
                continue
            try:
                a = w * d * (float(c["a1"]) - float(c["a0"])) * (float(c["b1"]) - float(c["b0"]))
            except (TypeError, ValueError, KeyError):
                continue
            out.append({"key": str(c.get("key") or ""), "name": str(c.get("name") or "Common room"), "level": lv, "area_m2": round(a, 1)})
    return out


def rooms(option: dict) -> list[dict[str, Any]] | None:
    """The shared rooms of the option's R1-1 form (its first building, where limits.r11_design puts them), or None
    where the option is not an R1-1 form drawn from its cells (another building places the spaces as programs)."""
    blds = (option.get("massing") or {}).get("buildings") if isinstance(option.get("massing"), dict) else None
    if not (isinstance(blds, list) and blds and isinstance(blds[0], dict) and isinstance(blds[0].get("cells"), list)):
        return None
    return rooms_of(blds[0])


def place(spaces: list[dict[str, Any]], rms: list[dict[str, Any]]) -> dict[str, Any]:
    """The group's shared spaces put into the form's shared rooms, first fit in the list's order (the group's own
    order, the common room first): each space into the first room with floor left for it. A space larger than every
    room left has no room; it is listed once, as not placed. The plans draw the same placement
    (layout.building_option), so the page, the memo and the drawings agree. Pure.

    {"rooms": [{key, name, level, area_m2, holds: [label], free_m2}], "placed": [{label, area_m2, room}], "left": [...]}"""
    out = [{**r, "holds": [], "free_m2": float(r["area_m2"])} for r in rms]
    placed, left = [], []
    for s in spaces:
        at = next((i for i, r in enumerate(out) if s["area_m2"] <= r["free_m2"] + FIT_GRACE_M2), None)
        if at is None:
            left.append(dict(s))
            continue
        r = out[at]
        r["holds"].append(s["label"])
        r["free_m2"] = max(0.0, r["free_m2"] - s["area_m2"])
        placed.append({**s, "room": at, "room_words": f"{r['name']}, {FLOOR_WORDS(r['level'])}"})
    for r in out:
        r["free_m2"] = round(r["free_m2"], 1)
    return {"rooms": out, "placed": placed, "left": left,
            "rooms_m2": round(sum(r["area_m2"] for r in out), 1), "left_m2": round(sum(s["area_m2"] for s in left), 1)}


def _form_rooms(option: dict, spaces: list[dict[str, Any]]) -> dict[str, Any] | None:
    """Where the option is an R1-1 form: its shared rooms and what the list puts in each, with what the ground floor
    asks (option.r11 {ground, common, homes_as}) so the page can offer a room for what has none. None otherwise."""
    rms = rooms(option)
    if rms is None:
        return None
    r11 = option.get("r11") if isinstance(option.get("r11"), dict) else {}
    return {**place(spaces, rms), "ground": r11.get("ground") or "residential", "common": len({r["key"] for r in rms}),
            "rows": r11.get("homes_as") == "rows"}


def _with_rooms(shared: list[dict[str, Any]], form: dict[str, Any] | None) -> list[dict[str, Any]]:
    """Each shared space in the new building with the room it has in an R1-1 form (`room`, words) or none
    (`room` None, `no_room` True). Unchanged where the option is no R1-1 form."""
    if not form:
        return shared
    at = {}
    for p in form["placed"]:
        at.setdefault((p["label"], p["area_m2"]), []).append(p["room_words"])
    out = []
    for s in shared:
        if s.get("in") == "common_house":
            out.append(s)
            continue
        got = at.get((s["label"], s["area_m2"])) or []
        out.append({**s, "room": got.pop(0)} if got else {**s, "room": None, "no_room": True})
    return out


def _in_house_of(option: dict) -> list[dict[str, Any]]:
    """The shared spaces the group puts in the house it keeps (option.common_house.shared; 5 Dec 2026, wish list piece 2)."""
    return _spaces((option.get("common_house") or {}).get("shared") if isinstance(option.get("common_house"), dict) else None)


def common_house(site: dict, option: dict) -> dict[str, Any] | None:
    """The house kept on the lot as the group's common house (site.keep_existing_buildings and site.kept_as
    "common_house"), or None: its floor as checks.kept_floor reads it, what the group puts in it and whether that fits.
    {floor_m2, floor_words, holds_m2, fits (None where the floor is not known), words}"""
    from .checks import kept_floor
    k = kept_floor(site)
    if not k or k.get("kept_as") != "common_house":
        return None
    holds = round(sum(s["area_m2"] for s in _in_house_of(option)), 1)
    floor = k.get("floor_m2")
    fits = (holds <= floor) if floor else None
    words = (f"the house kept on the lot is the common house, {k['words']}"
             + (f"; the shared spaces in it take {holds:,.0f} m²" if holds else "; no shared spaces are put in it yet")
             + ("" if fits is None or not holds else ", which it holds" if fits else f", more than its {floor:,.0f} m²: some must go in the new building or be smaller"))
    return {"floor_m2": floor, "floor_words": k["words"], "holds_m2": holds, "fits": fits, "words": words}


def guide(site: dict, option: dict, on: date, rules: list[Rule] | None = None) -> dict[str, Any]:
    """What stop 02 shows a group before a run (the server's /api/cohousing and the static page's twin both return
    this): the households on the option, its shared spaces, the usual list for the group's size, the mixes the new
    building's floor holds, and the common house where the group keeps one. Spaces in the common house take no floor
    from the new building, so only the others come off the mixes' net area."""
    households = sum(int(v) for v in (option.get("units") or {}).values() if isinstance(v, (int, float)) and v)
    house = common_house(site, option)
    new = _shared_of(option)
    inside = _in_house_of(option) if house else []
    form = _form_rooms(option, new)
    shared = _with_rooms([{**s, "in": "common_house"} for s in inside] + [{**s, "in": "new"} for s in new], form)
    new_m2 = round(sum(s["area_m2"] for s in new), 1)
    # an R1-1 form lays out its own homes and mix (r11.py), so the presets' mixes are not offered for it
    return {"households": households, "shared": shared, "shared_m2": round(sum(s["area_m2"] for s in shared), 1), "new_shared_m2": new_m2,
            "usual": shared_spaces(households), "common_house": house, "rooms": form,
            "mixes": [] if form is not None else mixes(site, on, option.get("gfa_m2"), new_m2, rules)}


def mixes(site: dict, on: date, gfa_m2: float | None, shared_m2: float = 0.0, rules: list[Rule] | None = None) -> list[dict[str, Any]]:
    """The bedroom mixes the floor area holds once the shared spaces are taken out of the net area: the suggester's
    own presets, sized with the same minimum home areas and design allowance it uses (layer D). Each is a starting
    point a group changes; none is tested until it is run."""
    from . import suggest
    if not gfa_m2:
        return []
    rules = rules if rules is not None else load_rules()
    p_areas = suggest._params(rules, on, "bch.design_guidelines.unit_areas", district_of(site))
    if not p_areas:
        return []
    eff = suggest.ASSUMPTIONS["net_efficiency"][0]
    allowance = suggest.ASSUMPTIONS["design_allowance"][0]
    net = max(0.0, float(gfa_m2) * eff - float(shared_m2 or 0.0))
    # the most homes the schedule allows on a lot outright, for the tenure the site is read for (5 Dec 2026, the cohousing
    # walk-through: mixes of 7 to 10 households were offered on R1-1, whose schedule allows 6 to own); a mix over it is
    # still shown, marked, since a group may mean to ask for more
    cap = suggest.units_cap(rules, on, district_of(site), suggest.reading_as(site).get("tenure"))
    out = []
    for name, preset in suggest.MIX_PRESETS.items():
        counts, avg = suggest.unit_mix(net, p_areas["min_net_area_m2"], None, allowance, preset["shares"])
        n = sum(counts.values())
        if n:
            out.append({"id": name, "note": preset["note"], "units": counts, "households": n, "average_home_m2": avg,
                        "net_for_homes_m2": round(net, 1), "cap": cap, "over_cap": bool(cap and n > cap["homes"])})
    return out


def read(ledger: dict, layout: dict | None = None, proforma: dict | None = None) -> dict[str, Any] | None:
    """The group's table for a run, or None where the option is not cohousing.

    {"households", "shared": [{label, area_m2}], "shared_m2", "shared_share" (of the floor area), "floor_m2",
     "floor_per_household_m2", "homes": [{key, label, count, home_m2, carries_m2, cost_cad}], "cost": {...} | None,
     "not_counted": [...], "placeholders": [...]}

    What a home carries: its own floor (the layout's gross area for its type) and an equal share of everything that
    is not a home (the shared spaces, the corridors, the core). The cost is the pro-forma's capital cost spread over
    the floor in that proportion, so the homes' figures add up to the total."""
    inp = ledger.get("inputs") or {}
    site, option = inp.get("site") or {}, inp.get("option") or {}
    if option.get("cohousing") is not True:
        return None
    units = {k: int(v) for k, v in (option.get("units") or {}).items() if isinstance(v, (int, float)) and v}
    households = sum(units.values())
    # the shared spaces in the new building, and those in the house kept as the common house (wish list piece 2), which
    # take none of the new floor and none of its cost
    house = common_house(site, option)
    new = _shared_of(option)
    form = _form_rooms(option, new)
    shared = _with_rooms([{**s, "in": "common_house"} for s in (_in_house_of(option) if house else [])] + [{**s, "in": "new"} for s in new], form)
    shared_m2 = round(sum(s["area_m2"] for s in shared), 1)
    new_m2 = round(sum(s["area_m2"] for s in new), 1)
    gfa = option.get("gfa_m2") if isinstance(option.get("gfa_m2"), (int, float)) else None
    rows = {p.get("key"): p for p in ((layout or {}).get("program") or [])}
    homes = []
    homes_m2 = 0.0
    for key, n in units.items():
        each = (rows.get(key) or {}).get("gross_m2_each")
        homes.append({"key": key, "label": (rows.get(key) or {}).get("label") or key.replace("_", " "), "count": n, "home_m2": each})
        if isinstance(each, (int, float)):
            homes_m2 += each * n
    sized = bool(homes) and all(isinstance(x["home_m2"], (int, float)) for x in homes)
    rest = (gfa - homes_m2) if (gfa and sized) else None          # the shared spaces, the corridors, the core
    cap = (proforma or {}).get("capital") if (proforma or {}).get("available") else None
    total = cap.get("total") if isinstance(cap, dict) else None
    for x in homes:
        carries = (x["home_m2"] + rest / households) if (rest is not None and households) else None
        x["carries_m2"] = round(carries, 1) if carries is not None else None
        x["cost_cad"] = round(total * carries / gfa) if (total and carries is not None and gfa) else None
    not_counted = ["how the group holds the land and the homes (a strata, a co-operative, shares in a company), which decides the mortgage each household can get",
                   "the fees of the professionals a group hires before construction, beyond the soft-cost share below",
                   "furnishing and fitting out the shared spaces"]
    land = (cap or {}).get("land") if isinstance(cap, dict) else None
    if not land:
        not_counted.insert(0, "the land: no price is entered, so the cost here is the building alone")
    if house:
        not_counted.append("renovating the house kept as the common house, and bringing it up to the building code for its new use")
    return {
        "households": households,
        "shared": shared, "shared_m2": shared_m2, "new_shared_m2": new_m2,
        "shared_share": round(new_m2 / gfa, 3) if gfa else None,
        "common_house": house, "rooms": form,
        "floor_m2": gfa,
        "floor_per_household_m2": round(gfa / households, 1) if (gfa and households) else None,
        "homes": homes,
        "cost": ({"total_cad": round(total), "per_household_cad": round(total / households) if households else None,
                  "shared_cad": round(total * new_m2 / gfa) if gfa else None, "land_cad": round(land) if land else 0,
                  "hard_cad": round(cap.get("hard") or 0), "soft_cad": round(cap.get("soft") or 0), "contingency_cad": round(cap.get("contingency") or 0)}
                 if total else None),
        "suggested_shared": shared_spaces(households) if not shared else [],
        "not_counted": not_counted,
        "placeholders": ["the construction cost is the pro-forma's base, a catalogue figure for two- to four-home wood-frame buildings, with its soft-cost and contingency shares: placeholders, not a quote",
                         "an equal share of the shared spaces, the corridors and the core is given to every household; a group may split them by home size instead"],
    }
