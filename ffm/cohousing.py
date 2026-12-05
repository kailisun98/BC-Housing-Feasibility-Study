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

The shared spaces live on the option as `layout.extra_programs` [{label, area_m2}], which the plans already place as
blocks, so they are in the floor area, the plans, the package and the Revit schedule with nothing new to carry.
A run is read as cohousing where `option.cohousing` is true.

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


def _shared_of(option: dict) -> list[dict[str, Any]]:
    out = []
    for ex in ((option.get("layout") or {}).get("extra_programs") or []):
        try:
            area = float(ex.get("area_m2"))
        except (TypeError, ValueError):
            continue
        if area > 0 and str(ex.get("label") or "").strip():
            out.append({"label": str(ex["label"]).strip(), "area_m2": round(area, 1)})
    return out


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
    shared = _shared_of(option)
    shared_m2 = round(sum(s["area_m2"] for s in shared), 1)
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
    return {
        "households": households,
        "shared": shared, "shared_m2": shared_m2,
        "shared_share": round(shared_m2 / gfa, 3) if gfa else None,
        "floor_m2": gfa,
        "floor_per_household_m2": round(gfa / households, 1) if (gfa and households) else None,
        "homes": homes,
        "cost": ({"total_cad": round(total), "per_household_cad": round(total / households) if households else None,
                  "shared_cad": round(total * shared_m2 / gfa) if gfa else None, "land_cad": round(land) if land else 0,
                  "hard_cad": round(cap.get("hard") or 0), "soft_cad": round(cap.get("soft") or 0), "contingency_cad": round(cap.get("contingency") or 0)}
                 if total else None),
        "suggested_shared": shared_spaces(households) if not shared else [],
        "not_counted": not_counted,
        "placeholders": ["the construction cost is the pro-forma's base, a catalogue figure for two- to four-home wood-frame buildings, with its soft-cost and contingency shares: placeholders, not a quote",
                         "an equal share of the shared spaces, the corridors and the core is given to every household; a group may split them by home size instead"],
    }
