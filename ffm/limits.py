"""The limits sheet (5 Dec 2026, wish list piece 3; the architect's walk-through: "the limits arrive after the
program"). What the district allows this lot before any program, by tenure, each figure with the clause and the pages
it was read from; and, for each tenure, the building that fills the envelope ("fill the envelope", the architect's
first question asked the other way round: the largest building the outright limits allow).

Every figure comes from the rules and the checks the run itself uses (checks.fsr_limit, checks.height_limit,
checks.yard_minimums), so this sheet and the memo's table of limits cannot disagree. Every figure is outright: what the
Director of Planning may allow above it is said beside it, never taken. Rough, a starting point, not a permission.

    sheet(site, on, rules, lot)            {"district", "basis", "tenures", "rows", "fill", "note"}
    fill_for(plate_m2, height, fsr, floor) the largest building under the limits for one tenure
    fill_option(site, lot, sheet, tenure)  the option figures a fill gives
    massing_for(site, option, run, limit)  FIG 01 and FIG 02 before any run: the filled envelope on the lot
    read(site, on, rules, lot, run)        the sheet with a massing for each tenure's fill (suggest.read_site)

Pure standard library; no clock (the date comes from the caller).
"""

from __future__ import annotations

import math
import re
from datetime import date
from typing import Any

from .checks import RENTAL_TENURES, exterior_side_yard, fsr_limit, height_limit, kept_floor_m2, lot_as_fronted, yard_minimums
from .rules_loader import Rule, district_of, in_force_district_of, tested_district

# the three tenures a schedule reads differently, in the option's own words (fields.js TENURES)
TENURES = (("social_housing", "Social housing"), ("secured_market_rental", "Secured market rental"),
           ("other", "Owned, to live in or to sell"))

# the floor to floor the fill takes: the suggester's placeholder (suggest.ASSUMPTIONS), declared on the sheet
F2F_M = 3.3

YARD_WORDS = {"front": "Front yard", "side": "Side yard", "rear": "Rear yard"}


def _rule_on(rules: list[Rule], on: date, check: str, district: str | None):
    """The district's own rule with this check in force on the date, as (rule, version), else None."""
    if not district:
        return None
    for r in rules:
        if r.check == check and r.applies_to(district) and "*" not in r.applies_to_districts:
            v = r.version_on(on)
            if v:
                return r, v
    return None


def _clause(text: Any) -> str | None:
    """The first clause a source's section names ("s.3.1.1.1(a)"), else None."""
    m = re.search(r"s\.\s?\d+(?:\.\d+)*(?:\([a-z0-9]+\))?", str(text or ""))
    return m.group(0).replace(" ", "") if m else None


def _pages(read_from: Any) -> str | None:
    """The pages a reading names ("pages 8 and 10"), else None."""
    m = re.search(r"\bpages?\s[\d][\d,\s–-]*(?:and\s\d+)?", str(read_from or ""))
    return m.group(0).strip().rstrip(",") if m else None


def _cite(rule: Rule, ver) -> dict[str, Any]:
    src = ver.source or {}
    return {"rule_id": rule.id, "clause": _clause(src.get("section")), "section": src.get("section"), "document": src.get("title"),
            "url": src.get("url"), "read_from": src.get("read_from"), "pages": _pages(src.get("read_from")),
            "verified": bool(src.get("verified"))}


def _clause_for(section: Any, word: str) -> str | None:
    """The clause a section gives for one yard ("s.3.1.2.4 (rear yard 1.5 m)" → "s.3.1.2.4"; "s.3.1.2.7 and 3.1.2.17
    (rear yard 20.0 m, …)" → "s.3.1.2.7 and 3.1.2.17"), else None. Before 8 Dec 2026 a pair of clauses did not match,
    and the yard took the section's first clause: RT-3's rear yard was cited as s.3.1.2.4, its front yard's clause
    (Kai: "this initial setback is definitely drawn incorrectly")."""
    one = r"\d+(?:\.\d+)*(?:\([a-z0-9]+\))?"
    m = re.search(r"(s\.\s?" + one + r"(?:\s*(?:,|and|&)\s*" + one + r")*)\s*\([^()]*?\b" + re.escape(word) + r" yard",
                  str(section or ""), re.I)
    return re.sub(r"\s+", " ", m.group(1)).replace("s. ", "s.") if m else None


def _n(x: float, places: int = 2) -> str:
    """A figure as a schedule writes it: 2.5 → "2.50", 23 → "23.0"."""
    return f"{x:.{places}f}"


def _m2(x: float) -> str:
    return f"{x:,.0f} m²"


def _floor_m2(x: float) -> str:
    """A maximum floor area in whole m², never rounded up past the limit (2.5 × 235.5 = 588.75: 588 m²)."""
    return f"{math.floor(x + 1e-6):,} m²"


def street_floor(need_fsr: float, area: float) -> int:
    """The non-dwelling floor a rental figure asks for, in whole m², rounded up so it meets the FSR (suggest.street_floor_m2)."""
    return int(math.ceil(need_fsr * area - 1e-9))


# What the FSR leaves over whole storeys of the plate: under SPARE_MAX of a plate it is left unbuilt (1 m² over five
# storeys on the C-2A lot); under PART_FLOOR_MIN it is no storey of its own (17 m² over a 162 m² plate on RT-3 is a
# stair head, not a floor), so the floor area is spread over one more storey of a smaller plate; from PART_FLOOR_MIN up
# it is a part top floor.
SPARE_MAX = 0.05
PART_FLOOR_MIN = 0.25

# a use's status in the words the page gives it (route-stage.js USE_WORD)
STATUS_WORDS = {"pass": "outright", "conditional": "conditional approval", "uncertain": "a question for the City", "fail": "not listed"}


def _short_clause(text: Any) -> str:
    """A clause as a cell can carry it: "s.3.1.1.2" from "s.3.1.1.2, a multiple dwelling with at least 25%…"; the whole
    clause is in the sheet's clauses in full."""
    return _clause(text) or str(text or "the schedule")


def _fsr_cells(site: dict, p: dict, kept_m2: float) -> tuple[dict, dict, str | None]:
    """The FSR and the floor area for each tenure, as checks.fsr_limit reads them for an option with no figures:
    ({tenure: cell}, {tenure: cell}, a note for the row). A rental figure that asks for non-dwelling floor at the street
    (C-2 s.3.1.1.1: 0.35 FSR) is given with what it asks; the base figure without it is said beside it."""
    area = float(p.get("fsr_site_area_m2") or site.get("site_area_m2") or 0)
    fsr, floor = {}, {}
    for t, _ in TENURES:
        if p.get("rental_only") and t not in RENTAL_TENURES:
            words = f"not permitted: every home must be secured as rental ({p.get('rental_only_clause') or 'the schedule'})"
            fsr[t] = {"text": "none", "value": None, "note": words, "status": "fail"}
            floor[t] = {"text": "none", "value": None, "note": None, "status": "fail"}
            continue
        lim = fsr_limit(site, {"tenure": t}, p)
        if lim.get("short"):
            fsr[t] = {"text": "not read", "value": None, "note": f"{lim['short']}.", "status": "uncertain"}
            floor[t] = {"text": "not read", "value": None, "note": None, "status": "uncertain"}
            continue
        mx, short = lim.get("max"), lim.get("rental_short")
        notes = []
        if short:
            # the higher figure, with the floor it asks for; the base without it
            mx_t = short["max_fsr_rental"]
            need = street_floor(short["needs_non_dwelling_fsr"], float(site.get("site_area_m2") or 0)) if site.get("site_area_m2") else None
            notes.append(f"with {_m2(need) if need is not None else 'the floor'} of non-dwelling floor at the street (FSR {short['needs_non_dwelling_fsr']}); "
                         f"{_n(mx)} without it")
            non_dwelling = need
        else:
            mx_t, non_dwelling = mx, None
            if lim.get("words") and mx != lim.get("base"):
                notes.append(lim["words"].strip().lstrip("(").rstrip(")").strip())
        if lim.get("discretionary"):
            notes.append(f"up to {_n(lim['discretionary'])} at the Director of Planning's discretion ({_short_clause(lim['discretionary_clause'])}), never assumed")
        if lim.get("increases"):
            notes.append(f"the schedule's increases ({lim['increases']}) are not computed here")
        if lim.get("floor_area_cap") is not None:
            m2 = float(lim["floor_area_cap"])
        else:
            m2 = round(mx_t * area, 1) if (mx_t is not None and area) else None
        fsr[t] = {"text": _n(mx_t) if mx_t is not None else "none", "value": mx_t, "note": "; ".join(notes) or None,
                  "discretionary": lim.get("discretionary"), "non_dwelling_m2": non_dwelling}
        if m2 is None:
            floor[t] = {"text": "—", "value": None, "note": "no site area recorded"}
        else:
            new = max(0.0, m2 - kept_m2)
            floor[t] = {"text": _floor_m2(new if kept_m2 else m2), "value": round(new if kept_m2 else m2, 2),
                        "note": (f"{_floor_m2(m2)} less the {_m2(kept_m2)} the building kept on the lot uses, which counts toward the FSR (a reading for the City to confirm)" if kept_m2 else None)}
    note = None
    corner = p.get("max_fsr_rental_corner")
    if isinstance(corner, dict) and corner.get("max_fsr"):
        note = (f"{_n(corner['max_fsr'])} for rental on a corner site with {corner.get('min_frontage_m')} m of frontage and "
                f"{corner.get('min_site_area_m2'):,} m² or more; this lot is {float(site.get('site_area_m2') or 0):,.1f} m²")
    return fsr, floor, note


def _height_cells(site: dict, p: dict) -> tuple[dict, str | None]:
    """The height for each tenure, as checks.height_limit reads it (a transit-oriented area counted where the site says
    it is in one), with the Director's variance beside it, and a note for the row."""
    out = {}
    for t, _ in TENURES:
        lim = height_limit(site, {"tenure": t}, p)
        mx, st = lim.get("max"), lim.get("storeys")
        notes = []
        if lim.get("words") and mx != lim.get("base"):
            notes.append(lim["words"].strip().lstrip("(").rstrip(")").strip())
        if lim.get("discretionary"):
            notes.append(f"up to {_n(lim['discretionary'], 1)} m at the Director of Planning's discretion" + (" for 100% social housing" if lim.get("discretionary_social") else "")
                         + f" ({_short_clause(lim['discretionary_clause'])}), never assumed")
        out[t] = {"text": (f"{_n(mx, 1)} m" + (f", {st} storeys" if st else "")) if mx is not None else "none",
                  "value": mx, "storeys": st, "note": "; ".join(notes) or None, "discretionary": lim.get("discretionary")}
    note = None
    toa = p.get("max_height_m_toa")
    if toa and site.get("in_transit_oriented_area") is not True:
        note = (f"{_n(toa, 1)} m in a transit-oriented area ({p.get('toa_height_clause') or 'the schedule'})"
                + ("; whether this lot is in one is not answered" if site.get("in_transit_oriented_area") is None else ""))
    return out, note


def fill_for(plate_m2: float | None, height: dict, fsr_cell: dict, floor_cell: dict, f2f: float = F2F_M) -> dict[str, Any]:
    """The largest building under the outright limits for one tenure: whole storeys of `f2f` under the height (the
    schedule's storey count where it sets one), each the plate the yards leave, cut to the floor area the FSR allows
    where that is less, with the top storey part-built. {"storeys", "height_m", "gfa_m2", "fsr", "plate_m2",
    "governs": "fsr" | "height" | None, "top_floor_m2", "non_residential_gfa_m2", "words"}; storeys None with the
    reason in "words" where the lot or the rules give no building."""
    none = {"storeys": None, "height_m": None, "gfa_m2": None, "fsr": None, "plate_m2": plate_m2, "governs": None,
            "top_floor_m2": None, "non_residential_gfa_m2": None}
    h = height.get("value")
    if not plate_m2 or plate_m2 <= 0:
        return {**none, "words": "no plate inside the yards, so no building to fill"}
    if h is None:
        return {**none, "words": "no height limit in the rules for this district, so the envelope has no top"}
    top = max(0, int(math.floor(float(h) / f2f + 1e-9)))
    if height.get("storeys"):
        top = min(top, int(height["storeys"]))
    if top < 1:
        return {**none, "words": f"no storey of {f2f:g} m fits under {h:g} m"}
    box = plate_m2 * top
    cap = floor_cell.get("value")
    if cap is not None and cap <= 0:
        return {**none, "governs": "fsr", "words": "the building kept on the lot already uses the floor area the FSR allows"}
    if cap is not None and cap < box - 0.5:
        governs = "fsr"
        whole = int(math.floor(cap / plate_m2 + 1e-9))
        rest = cap - whole * plate_m2
        s_ = lambda n: f"{n} storey{'s' if n != 1 else ''}"
        if whole >= 1 and rest < SPARE_MAX * plate_m2:
            # whole storeys of the plate; what is over is too little to build
            storeys, gfa = whole, math.floor(whole * plate_m2 + 1e-6)
            top_floor = round(plate_m2, 1)
            over = cap - gfa
            how = f"{_m2(gfa)} over {s_(storeys)} of the {_m2(plate_m2)} plate" + (f"; {_m2(over)} of the FSR is left over" if over >= 1 else "")
        elif rest < PART_FLOOR_MIN * plate_m2:
            # one more storey, each a smaller plate, so the floor area is all used and no storey is a sliver
            storeys, gfa = whole + 1, math.floor(cap + 1e-6)
            top_floor = round(gfa / storeys, 1)
            how = (f"{_m2(gfa)} over {s_(storeys)} of {_m2(gfa / storeys)}, a smaller plate than the {_m2(plate_m2)} the yards leave"
                   + (f" ({s_(whole)} of the whole plate would leave {_m2(rest)} over)" if whole else ""))
        else:
            # whole storeys and a part top floor, a step-back for the architect to place
            storeys, gfa = whole + 1, math.floor(cap + 1e-6)
            top_floor = round(gfa - plate_m2 * whole, 1)
            how = f"{_m2(gfa)} over {s_(storeys)} of the {_m2(plate_m2)} plate, the top one part-built ({_m2(top_floor)})"
        words = f"FSR {fsr_cell.get('text')} governs: {how}; the height would take {top} storeys, {_m2(box)}"
    else:
        gfa = math.floor(box)
        storeys, top_floor, governs = top, round(plate_m2, 1), "height"
        words = (f"the height governs: {top} storeys of {f2f:g} m under {h:g} m on the {_m2(plate_m2)} plate, {_m2(gfa)}"
                 + (f"; the FSR would allow {_m2(cap)}" if cap is not None else "; no FSR in the rules for this district"))
    return {"storeys": storeys, "height_m": round(storeys * f2f, 1), "gfa_m2": gfa, "fsr": fsr_cell.get("value"), "plate_m2": round(plate_m2, 1),
            "governs": governs, "top_floor_m2": top_floor, "non_residential_gfa_m2": fsr_cell.get("non_dwelling_m2"), "floor_to_floor_m": f2f, "words": words}


def step_back(gfa_m2: Any, plate_m2: Any, storeys: Any) -> dict[str, Any] | None:
    """The top stepped back (8 Dec 2026, Kai: "when I manually change setback line, the floorplates should also change
    to meet the setbacks for a midrise"; asked, "Top storey steps back"): where a floor area is short of `storeys` of the
    whole plate, the lower storeys take the whole plate and the top storeys share the rest. {"whole": the storeys of the
    whole plate, "upper_m2": the floor of each storey above them}, or None, where the storeys share the floor evenly as
    before: under two storeys, a floor area under one plate or filling every storey, a top within SPARE_MAX of the whole
    plate, or a top under PART_FLOOR_MIN of it (the line fill_for draws for a part-built top). Pure; massing.build draws
    it for a mid-rise and design() says it."""
    try:
        g, p, n = float(gfa_m2 or 0), float(plate_m2 or 0), int(storeys or 0)
    except (TypeError, ValueError):
        return None
    if p <= 0 or g <= 0 or n < 2:
        return None
    most = int(math.floor(g / p + 1e-9))
    if most < 1 or most >= n:
        return None
    # the most storeys of the whole plate that leave each storey above them a floor of its own: where the rest over the
    # top storeys is under PART_FLOOR_MIN of the plate each, one storey fewer takes the whole plate (9 Dec 2026, Kai, of
    # 906 m² over four storeys of a 381 m² plate: two whole storeys left 62 m² a storey for the top two, so the step-back
    # was dropped and every storey shrank to 226 m², "it is not extending to the end of the lot as it is supposed to")
    for whole in range(most, 0, -1):
        upper = (g - whole * p) / (n - whole)
        if upper >= (1 - SPARE_MAX) * p:
            return None
        if upper >= PART_FLOOR_MIN * p:
            return {"whole": whole, "upper_m2": round(upper, 2)}
    return None


def stepped_words(st: dict, plate_m2: float, storeys: int) -> str:
    """The step-back in words: "2 of the whole 352 m² plate and the top one stepped back to 202 m²". Pure."""
    k = int(storeys) - int(st["whole"])
    return (f"{st['whole']} of the whole {_m2(plate_m2)} plate and the top " + ("one" if k == 1 else str(k))
            + f" stepped back to {_m2(st['upper_m2'])}" + (" each" if k > 1 else ""))


def _placeholder_words(plate: dict) -> str:
    """Which of the plate's yards are the tool's placeholders, not the schedule's (suggest.lot_reading)."""
    ph = plate.get("placeholder_yards") or (["front", "rear", "side"] if plate.get("yards_from") == "placeholder" else [])
    if not ph:
        return ""
    if len(ph) == 3:
        return "; the yards are placeholders: the rules hold none for this district"
    return f"; the {' and '.join(ph)} yard{'s' if len(ph) > 1 else ''} a placeholder: the schedule sets none here"


def sheet(site: dict, on: date, rules: list[Rule], lot: dict | None = None) -> dict[str, Any]:
    """The limits sheet: one row per figure the district's schedule sets on this lot, each with a cell for every tenure
    (or one for all where the figure does not change with the tenure) and the clause it was read from; and the fill
    for each tenure. `lot` is suggest.lot_reading's (the plate the yards leave, the uses)."""
    lot = lot or {}
    district = district_of(site) or None
    tested = tested_district(site)
    kept_m2 = kept_floor_m2(site)
    rows: list[dict] = []
    fsr_r = _rule_on(rules, on, "district_outright_fsr", district)
    h_r = _rule_on(rules, on, "district_outright_height", district)
    sb_r = _rule_on(rules, on, "district_setbacks", district)
    use_r = _rule_on(rules, on, "district_outright_use", district)
    tenures = [{"key": k, "word": w} for k, w in TENURES]

    # the uses: what the schedule says of an apartment building, ground-oriented homes, a shelter and a clinic
    uses = lot.get("uses")
    if use_r and uses:
        kinds = uses.get("kinds") or []
        apt = next((k for k in kinds if k["kind"] == "An apartment building"), kinds[0] if kinds else None)
        if apt:
            rows.append({"figure": "Use", "kind": "listed", "same": {"text": apt["status"], "value": None, "note": apt["finding"], "status": apt["status"]},
                         "by_tenure": None, "cite": _cite(*use_r),
                         "note": "; ".join(f"{k['kind'][:1].lower() + k['kind'][1:]}: {STATUS_WORDS.get(k['status'], k['status'])}"
                                           for k in kinds if k is not apt) or None})

    fsr_cells = floor_cells = None
    if fsr_r:
        rule, ver = fsr_r
        fsr_cells, floor_cells, fnote = _fsr_cells(site, ver.params, kept_m2)
        cite = _cite(rule, ver)
        rows.append({"figure": "Floor space ratio", "kind": "maximum", "same": None, "by_tenure": fsr_cells, "cite": cite, "note": fnote})
        rows.append({"figure": "Floor area", "kind": "maximum", "same": None, "by_tenure": floor_cells, "cite": cite,
                     "note": f"the FSR × the site area, {float(ver.params.get('fsr_site_area_m2') or site.get('site_area_m2') or 0):,.1f} m²"
                             + (", the area the by-law fixes" if ver.params.get("fsr_site_area_m2") else "")})
        p = ver.params
        cap = p.get("max_dwelling_units")
        if cap:
            rental = p.get("max_dwelling_units_rental")
            homes = {t: {"text": str(int(rental if (t in RENTAL_TENURES and rental) else cap)), "value": int(rental if (t in RENTAL_TENURES and rental) else cap), "note": None} for t, _ in TENURES}
            rows.append({"figure": "Homes", "kind": "maximum", "same": None, "by_tenure": homes,
                         "cite": {**cite, "clause": _clause(p.get("dwelling_units_clause")) or cite["clause"]}, "note": p.get("dwelling_units_clause")})
        need = p.get("rental_min_non_dwelling_fsr")
        if need:
            area = float(site.get("site_area_m2") or 0)
            m2 = math.ceil(need * area - 1e-9) if area else None
            nd = {t: ({"text": _m2(m2) if m2 is not None else f"FSR {need}", "value": m2, "note": f"FSR {need}, for the rental figure"} if t in RENTAL_TENURES
                      else {"text": "none asked", "value": 0, "note": None}) for t, _ in TENURES}
            rows.append({"figure": "Non-dwelling floor at the street", "kind": "minimum", "same": None, "by_tenure": nd,
                         "cite": {**cite, "clause": _clause(p.get("rental_fsr_clause")) or cite["clause"]}, "note": p.get("rental_fsr_clause")})

    h_cells = None
    if h_r:
        rule, ver = h_r
        h_cells, hnote = _height_cells(site, ver.params)
        rows.append({"figure": "Building height", "kind": "maximum", "same": None, "by_tenure": h_cells, "cite": _cite(rule, ver), "note": hnote})

    if sb_r:
        rule, ver = sb_r
        p = ver.params
        cite = _cite(rule, ver)
        mins, lane = yard_minimums(site, p)
        for k in ("front", "side", "rear"):
            v = mins.get(k)
            note = None
            if k == "rear" and lane:
                note = (f"{lane['rear_yard_m']:g} m less {lane['to_centre_line_m']:g} m to the lane's centre line ({lane['clause']})"
                        + ("" if lane["given"] else ", a standard lane assumed"))
            if k == "side" and v is None and p.get("side_yard_note"):
                note = p["side_yard_note"]
            # a front yard set by the neighbours (RT-3: their average, at most 3.7 m) has no fixed minimum, but it is the
            # schedule's, never "no setback here": the row says so, and the yard drawn stands at the most
            mx = p.get("max_front_yard_m")
            cell = None
            if k == "front" and v is None and isinstance(mx, (int, float)):
                note = (f"the average of the neighbours' front yards, at most {mx:g} m: a placeholder until theirs are measured"
                        if p.get("front_yard_note") else f"at most {mx:g} m")
                # the table's figure is the most the yard may be, the neighbours' average the least under it (9 Dec 2026,
                # Kai: "the figure for front yard should be filled in"; it read "see the note"). `value` stays None:
                # no fixed minimum is tested, and design() reads `value` as the minimum
                cell = {"text": f"{mx:g} m", "value": None, "kind": "maximum", "note": note,
                        "sub": "at least the neighbours' average" if p.get("front_yard_note") else None}
            if v is None and not note:
                continue
            own = _clause_for(cite["section"], k) or (_clause(note) if k == "side" and v is None else None)
            rows.append({"figure": YARD_WORDS[k], "kind": "minimum", "same": cell or {"text": f"{v:g} m" if v is not None else "see the note", "value": v, "note": note},
                         "by_tenure": None, "cite": {**cite, "clause": own or cite["clause"]}, "note": None})
        ext = exterior_side_yard(site, {}, p)
        if ext:
            rows.append({"figure": "Exterior side yard (corner)", "kind": "minimum", "same": {"text": f"{ext['min_m']:g} m", "value": ext["min_m"],
                         "note": f"worked from the site's {ext['width_m']:g} m width" + ("" if ext["known"] else "; which side is the flanking street is not set")},
                         "by_tenure": None, "cite": {**cite, "clause": _clause(ext.get("clause")) or cite["clause"]}, "note": None})
        mf = p.get("max_site_frontage_m")
        if isinstance(mf, (int, float)):
            W, _ = lot_as_fronted(site)
            rows.append({"figure": "Site frontage", "kind": "maximum", "same": {"text": f"{mf:g} m", "value": mf,
                         "note": (f"this site is {W:.1f} m" + (", over it: a variance to ask for" if W > mf + 0.05 else "")) if W else None},
                         "by_tenure": None, "cite": {**cite, "clause": _clause(p.get("max_site_frontage_clause")) or cite["clause"]}, "note": None})

    # the plate the yards leave (suggest.lot_reading), the same for every tenure; with no schedule there is no sheet
    plate = lot.get("plate") or {}
    plate_m2 = plate.get("area_m2")
    if plate_m2 and rows:
        rows.append({"figure": "Plate the yards leave", "kind": "derived", "by_tenure": None, "cite": None, "note": None,
                     "same": {"text": f"{plate['width_m']:g} × {plate['depth_m']:g} m, {_m2(plate_m2)}", "value": plate_m2,
                              "note": "the largest rectangle inside the yards" + (f", {plate['clear_of_kept_m']:g} m clear of the building kept" if plate.get("clear_of_kept_m") else "")
                                      + _placeholder_words(plate)}})

    fill = {}
    if h_cells is not None or floor_cells is not None:
        for t, _ in TENURES:
            fill[t] = fill_for(plate_m2, (h_cells or {}).get(t) or {}, (fsr_cells or {}).get(t) or {}, (floor_cells or {}).get(t) or {})
            if (fsr_cells or {}).get(t, {}).get("status") == "fail":
                fill[t] = {**fill[t], "storeys": None, "gfa_m2": None, "height_m": None, "words": "this tenure is not permitted in the district"}
    order = ["Use", "Floor space ratio", "Floor area", "Non-dwelling floor at the street", "Building height", "Homes", "Site frontage",
             "Front yard", "Side yard", "Exterior side yard (corner)", "Rear yard", "Plate the yards leave"]
    rows.sort(key=lambda r: order.index(r["figure"]) if r["figure"] in order else len(order))
    # a figure the tenure does not change is one cell, so a schedule that reads every tenure alike is one column
    for r in rows:
        cells = list((r.get("by_tenure") or {}).values())
        if cells and all({k: c.get(k) for k in ("text", "note")} == {k: cells[0].get(k) for k in ("text", "note")} for c in cells):
            r["same"], r["by_tenure"] = cells[0], None
    note = None
    if not any((fsr_r, h_r, sb_r, use_r)):
        note = f"The rules hold no {district or 'district'} schedule, so its limits are not read here: ask the City, or test a district the rules hold."
    elif tested:
        note = f"{district} is tested here, not in force: the lot is zoned {in_force_district_of(site) or 'not found'}, and these limits apply only if Council rezones it."
    return {"district": district, "basis": "tested" if tested else "in force", "as_of": on.isoformat(), "tenures": tenures, "rows": rows,
            "fill": fill, "floor_to_floor_m": F2F_M, "kept_floor_m2": kept_m2 or None, "note": note,
            "mixed_use": mixed_use_of(use_r, district)}


# a mixed-use building, homes over shops or offices, as the schedules' use tables name it (9 Dec 2026, Kai on a lot in
# HA-1A: "its a mixed use. allow Tenure to also include mixed use for multi program zonings")
MIXED_USE = "Mixed-Use Residential Building"
# the ground floor a mixed-use building gives to shops or offices: its street side, less the core, the lobby and the
# services, taken as this share of the plate (a declared placeholder, the architect's to draw)
MIXED_GROUND_SHARE = (0.6, "the share of the ground floor's plate a mixed-use building gives to shops or offices, after the core, lobby and services (a placeholder)")


def mixed_use_of(use_r, district: str | None) -> dict[str, Any]:
    """Whether the district takes a mixed-use building: `offer` where its use table lists one (with the approval, the
    page and the rule) or where the rules hold no use table for it (`listed` None: the City says), not where the table
    leaves it out. `use_r` is `_rule_on`'s (rule, version) for district_outright_use, or None. Pure."""
    name = district or "the district"
    if not use_r:
        return {"offer": True, "listed": None, "approval": None, "page": None, "rule_id": None,
                "words": f"the rules hold no use table for {name}: whether it takes homes over shops or offices is the City's to say"}
    rule, v = use_r
    row = ((v.params or {}).get("uses") or {}).get(MIXED_USE)
    if not row:
        return {"offer": False, "listed": False, "approval": None, "page": None, "rule_id": rule.id,
                "words": f"{name}'s use table lists no mixed-use residential building"}
    how = "an outright approval use" if row.get("approval") == "outright" else "a conditional approval use, the Director of Planning's to approve"
    return {"offer": True, "listed": True, "approval": row.get("approval"), "page": row.get("page"), "rule_id": rule.id,
            "words": f"{name} lists a mixed-use residential building as {how}" + (f" (p. {row['page']})" if row.get("page") else "")}


def mixed_floor_m2(plate_m2: float | None, gfa_m2: float | None, at_least: float | None = None) -> int | None:
    """The floor a mixed-use building gives to shops or offices: MIXED_GROUND_SHARE of the plate, at least what the
    schedule asks at the street (`at_least`), always under the floor area. None without a plate or floor area. Pure."""
    if not plate_m2 or not gfa_m2:
        return None
    m2 = max(float(plate_m2) * MIXED_GROUND_SHARE[0], float(at_least or 0))
    return int(round(min(m2, float(gfa_m2) * 0.5)))


def fill_option(site: dict, lot: dict, sheet_: dict, tenure: str) -> dict | None:
    """An option holding the fill for a tenure: the storeys, height and floor area, the yards the plate was read with,
    the non-dwelling floor a rental figure asks for. None where the fill gives no building. What the person's option
    holds otherwise (the homes, the money) is theirs; the page writes only these figures into it."""
    f = (sheet_.get("fill") or {}).get(tenure) or {}
    if not f.get("storeys"):
        return None
    sb = ((lot or {}).get("plate") or {}).get("setbacks_m") or None
    # the plates fill the yards and a part-built top steps back, as the fill's words say (massing.build, 8 Dec 2026)
    opt = {"id": f"{site.get('id') or 'site'}-filled", "name": "The envelope filled", "tenure": tenure,
           "storeys": f["storeys"], "height_m": f["height_m"], "gfa_m2": f["gfa_m2"], "floor_to_floor_m": f["floor_to_floor_m"], "top_steps_back": True}
    if sb:
        opt["setbacks_m"] = dict(sb)
    if f.get("non_residential_gfa_m2"):
        opt["non_residential_gfa_m2"] = f["non_residential_gfa_m2"]
    return opt


def massing_for(site: dict, option: dict, run: dict, limit_m: float | None) -> dict | None:
    """FIG 01 and FIG 02 before any run (wish list piece 3): the massing of the filled envelope on the lot, with the
    outright height limit beside it and no outright mass (the fill is the most the outright limits allow, so a second,
    spread-thin mass under it would only confuse). `run` is a ledger's "run" ({as_of, stamp}). None where the lot has no
    frontage and depth to build on."""
    from . import massing
    try:
        m = massing.build(site, option, {"results": [], "run": run})
    except (ValueError, ZeroDivisionError, KeyError, TypeError):
        return None
    m["masses"] = [x for x in m["masses"] if x["name"] == "proposed"]
    for x in m["masses"]:
        x["label"] = f"Filled: {x['storeys']} storeys, {x['gfa_m2']:,.0f} m²"
    m["outright_height_limit_m"] = limit_m
    m["filled"] = {"tenures": [option.get("tenure")]}      # read() adds the tenures that fill alike
    # the engine's own warnings about the option's figures are about a building nobody chose: only the lot's are kept
    m["warnings"] = [w for w in m.get("warnings") or [] if not re.match(r"(Option height|The option gives|Proposed plate)", w)]
    return m


F2F_RANGE_M = (2.4, 6.0)      # a floor to floor outside this is not a storey of homes; the fill's own stands in


def _number(v: Any) -> float | None:
    return float(v) if isinstance(v, (int, float)) and not isinstance(v, bool) and v == v else None


def design(site: dict, lot: dict | None, sheet_: dict, run: dict, d: dict | None) -> dict[str, Any]:
    """The architect's own building under the limits (7 Dec 2026, the architect's flow: "just ask for stories and floor
    to floor heights, you can derive the total building height"; "floor area, use the max allowed"). `d` holds what was
    asked: {"tenure", "storeys", "floor_to_floor_m", "setbacks_m": {front, rear, side, exterior_side}, "gfa_m2",
    "mixed_use"}, each optional (`mixed_use` true: shops or offices on the ground floor, `mixed_floor_m2`, where the
    sheet's `mixed_use` offers it). Derived here and nowhere else: the plate the yards leave (the schedule's, or the architect's own, each
    marked against its minimum); the height, storeys × floor to floor; the floor area, the most the tenure's limits
    allow on that plate at those storeys (the storeys × the plate, cut to the floor area the FSR allows); what governs;
    and where a figure goes past an outright limit, said and never refused: the verdicts come with the run. With no
    storeys asked, the largest building the limits allow (fill_for) at the floor to floor. `gfa_m2` under the most
    allowed is the architect's own, smaller, floor area. Returns the figures, the option that holds them and its
    massing for FIG 01 and FIG 02."""
    d = d if isinstance(d, dict) else {}
    lot = lot or {}
    tenure = d.get("tenure") if d.get("tenure") in dict(TENURES) else "social_housing"
    rows = {r["figure"]: r for r in sheet_.get("rows") or []}
    h_cell, fsr_cell, floor_cell = (cell(rows.get(k), tenure) for k in ("Building height", "Floor space ratio", "Floor area"))
    f2f = _number(d.get("floor_to_floor_m"))
    f2f = round(f2f, 2) if f2f is not None and F2F_RANGE_M[0] <= f2f <= F2F_RANGE_M[1] else F2F_M

    # the yards: the ones the plate was read with, each replaced by the architect's own where one is given
    plate = lot.get("plate") or {}
    base = {k: float(v) for k, v in (plate.get("setbacks_m") or {}).items() if _number(v) is not None}
    given = d.get("setbacks_m") if isinstance(d.get("setbacks_m"), dict) else {}
    own = {k: _number(given.get(k)) for k in ("front", "rear", "side", "exterior_side")}
    own = {k: v for k, v in own.items() if v is not None and v >= 0 and abs(v - base.get(k, -1.0)) > 1e-9}
    sb = {**base, **own}
    pw, pd, pm2 = plate.get("width_m"), plate.get("depth_m"), plate.get("area_m2")
    if own:
        from .suggest import _plate
        p = _plate(site, sb)
        pw, pd, pm2 = (p["w"], p["d"], p["area"]) if p else (None, None, None)
    placeholders = plate.get("placeholder_yards") or (["front", "rear", "side"] if plate.get("yards_from") == "placeholder" else [])
    yard_rows = (("front", "Front yard"), ("side", "Side yard"), ("exterior_side", "Exterior side yard (corner)"), ("rear", "Rear yard"))
    yards = []
    for k, fig in yard_rows:
        if k not in sb:
            continue
        r = rows.get(fig) or {}
        mn = (r.get("same") or {}).get("value")
        yards.append({"key": k, "word": fig, "value": sb[k], "minimum": mn, "yours": k in own,
                      "short": mn is not None and sb[k] < mn - 1e-9, "placeholder": k in placeholders and k not in own,
                      "clause": (r.get("cite") or {}).get("clause"), "note": (r.get("same") or {}).get("note")})

    most = fill_for(pm2, h_cell, fsr_cell, floor_cell, f2f)
    out = {"tenure": tenure, "floor_to_floor_m": f2f, "yards": yards, "setbacks_m": sb,
           "plate": {"width_m": pw, "depth_m": pd, "area_m2": pm2}, "most": most,
           "limit": {"height_m": h_cell.get("value"), "storeys": h_cell.get("storeys"), "fsr": fsr_cell.get("value"),
                     "fsr_text": fsr_cell.get("text"), "floor_area_m2": floor_cell.get("value")},
           "storeys": None, "height_m": None, "gfa_m2": None, "gfa_most_m2": None, "fsr": None, "governs": None, "over": [],
           "height_words": None, "words": most.get("words"), "option": None, "massing": None}
    # with no building to give, `reason` says which of three it is, so the page can send the architect to the control
    # that mends it (8 Dec 2026: two lots at 525 Campbell Ave ended on "no building here" with nowhere to go):
    # "not_permitted" (another tenure), "no_plate" (the yards, or the front they are read from), "no_limit" (the rules
    # hold no height or density for the district, a CD-1 not on file: the storeys are the architect's to give)
    if fsr_cell.get("status") == "fail":
        return {**out, "reason": "not_permitted", "words": "this tenure is not permitted in the district"}
    asked = _number(d.get("storeys"))
    storeys = int(asked) if asked is not None and asked >= 1 and int(asked) == asked else most.get("storeys")
    cap = floor_cell.get("value")
    if not pm2:
        return {**out, "reason": "no_plate", "words": "the yards leave no plate on the lot as it is fronted"}
    if cap is not None and cap <= 0:
        return {**out, "reason": "not_permitted"}
    if not storeys:
        return {**out, "reason": "no_limit"}
    s_ = f"{storeys} storey{'s' if storeys != 1 else ''}"
    box = pm2 * storeys
    if asked is None or int(asked) != storeys:
        # the largest building the limits allow: the fill's own figures and words
        gfa, governs, words = most["gfa_m2"], most["governs"], most["words"]
    elif cap is not None and cap < box - 0.5:
        gfa, governs = math.floor(cap + 1e-6), "fsr"
        # a mid-rise's top stepped back, as massing.build draws it (8 Dec 2026); else the storeys share the floor evenly
        from .massing import MIDRISE_MAX_STOREYS
        st = step_back(gfa, pm2, storeys) if storeys <= MIDRISE_MAX_STOREYS else None
        words = (f"FSR {fsr_cell.get('text')} governs: {_m2(gfa)} over {s_}, "
                 + (stepped_words(st, pm2, storeys) if st else f"{_m2(gfa / storeys)} a storey on a plate of {_m2(pm2)}")
                 + f"; {s_} of the whole plate would be {_m2(box)}")
    else:
        gfa, governs = math.floor(box), "storeys"
        words = (f"the storeys govern: {s_} of the {_m2(pm2)} plate, {_m2(gfa)}"
                 + (f"; the FSR would allow {_m2(cap)}" if cap is not None else "; no FSR in the rules for this district"))
    height = round(storeys * f2f, 1)
    over = []
    hv, hs = h_cell.get("value"), h_cell.get("storeys")
    if hv is not None and height > float(hv) + 1e-9:
        over.append(f"{height:g} m is over the outright height of {float(hv):g} m")
    if hs and storeys > int(hs):
        over.append(f"{s_} is over the {int(hs)} the schedule allows")
    gfa_most = gfa
    less = _number(d.get("gfa_m2"))
    yours = less is not None and 0 < less < gfa_most
    if yours:
        gfa = math.floor(less)
        words = f"{_m2(gfa)}, yours, under the {_m2(gfa_most)} the limits allow ({words})"
    area = float(site.get("site_area_m2") or 0)
    # the plates meet the yards the architect sets, the top stepped back to the floor area (massing.build, 8 Dec 2026)
    opt = {"id": f"{site.get('id') or 'site'}-design", "name": "The building asked", "tenure": tenure, "storeys": storeys,
           "height_m": height, "gfa_m2": gfa, "floor_to_floor_m": f2f, "top_steps_back": True}
    if sb:
        opt["setbacks_m"] = dict(sb)
    if fsr_cell.get("non_dwelling_m2"):
        opt["non_residential_gfa_m2"] = fsr_cell["non_dwelling_m2"]
    # a mixed-use building (`d["mixed_use"]`, where the district takes one): shops or offices at the street on the ground
    # floor, the homes over them in the tenure asked; the floor area stays the building's, the homes get the rest
    mixed = None
    if d.get("mixed_use") is True and (sheet_.get("mixed_use") or {}).get("offer", True):
        nonres = mixed_floor_m2(pm2, gfa, fsr_cell.get("non_dwelling_m2"))
        if nonres:
            opt["non_residential_gfa_m2"] = nonres
            mixed = {"non_residential_gfa_m2": nonres, "share": MIXED_GROUND_SHARE[0],
                     "words": f"{_m2(nonres)} of shops or offices on the ground floor, the street side of the plate "
                              f"({int(MIXED_GROUND_SHARE[0] * 100)}% of it, a placeholder), the homes over them in the {_m2(gfa - nonres)} left"}
    m = massing_for(site, opt, run, hv)
    if m:
        for x in m["masses"]:
            x["label"] = f"{x['storeys']} storeys, {x['gfa_m2']:,.0f} m²"
            # a floor area of the architect's own drawn with its top stepped back: the words say the floors drawn
            if yours and x.get("upper"):
                u = x["upper"]
                words += "; drawn as " + stepped_words({"whole": u["from_level"], "upper_m2": u["area_m2"]}, x["plate_area_m2"], storeys)
    return {**out, "storeys": storeys, "height_m": height, "gfa_m2": gfa, "gfa_most_m2": gfa_most, "gfa_yours": yours, "mixed_use": mixed,
            "fsr": round(gfa / area, 2) if area else None, "governs": governs, "over": over,
            "height_words": f"{height:g} m = {storeys} × {f2f:g} m", "words": words, "option": opt, "massing": m}


R11_DISTRICT = "R1-1"
R11_ASKS = ("scheme", "courtyard_m", "rear_depth_m", "units", "ground", "access", "mix", "homes_as", "common")
R11_CATALOGUE = "cmhc"      # d.r11.scheme for a CMHC catalogue design (d.r11.catalogue names it)
R11_HOMES = (("b0", "studio"), ("b1", "one_bed"), ("b2", "two_bed"), ("b3", "three_bed_plus"))


def r11_back_as_side(site: dict, W: float, D: float) -> bool:
    """Whether the R1-1 multiplex reads the lot's back as a side yard: a corner lot (two streets named) fronted on its
    long side, so that its back faces the neighbours' side yards (8 Dec 2026, Kai). Pure."""
    from .checks import corner_streets
    return bool(corner_streets(site)) and W > D + 0.5


def r11_cells(b: dict) -> list[list[dict]]:
    """One building of an R1-1 form as the plan the form itself gives, floor by floor: each home (or the shop, day care
    or the residents' shared room at grade, or the stair core) as a cell {block, a0, a1, b0, b1} in shares of the
    building's width (a) and depth (b), a home on several floors carrying `home` and `levels` [first, last], a cell that
    is not a home its `name` and `kind` (r11's shop, daycare or common). From r11's own floors (`units`, `split`,
    `cols`, `core`); the plans' first placement for the building (layout.building_option). Pure."""
    word = dict((n, w) for n, (_, w) in enumerate(R11_HOMES))
    units = {u["key"]: u for u in b.get("unit_list") or []}
    floors = b.get("floors") or []
    span: dict = {}
    for f, fl in enumerate(floors):
        for k in fl.get("units") or []:
            span.setdefault(k, [f, f])[1] = f
    out: list[list[dict]] = []
    for f, fl in enumerate(floors):
        ks = list(fl.get("units") or [])
        core = fl.get("core")
        row: list[dict] = []
        if core:
            row.append({"block": "core", "stairs": "single", "a0": round(float(core["a0"]), 4), "a1": round(float(core["a1"]), 4), "b0": 0.0, "b1": 1.0})
        n = len(ks)
        if n:
            # across the width, one behind another (a CMHC catalogue floor split "deep"), or a grid of `cols`
            cols = 1 if fl.get("split") == "deep" else n if fl.get("split") != "grid" else max(1, min(n, int(fl.get("cols") or 1)))
            rows = -(-n // cols)
            sh = fl.get("shares")
            if core and cols == 2 and float(core["a0"]) > 0.01:
                edges = [(0.0, float(core["a0"])), (float(core["a1"]), 1.0)]
            elif not core and cols == n and isinstance(sh, list) and len(sh) == n and sum(sh) > 0:
                # homes sized by their types (r11._size_homes): each as wide as its share of the floor
                tot, at, edges = float(sum(sh)), 0.0, []
                for s in sh:
                    edges.append((at, at + float(s) / tot))
                    at += float(s) / tot
            else:
                lo = float(core["a1"]) if core else 0.0
                edges = [(lo + (1 - lo) * c / cols, lo + (1 - lo) * (c + 1) / cols) for c in range(cols)]
            for j, k in enumerate(ks):
                u = units.get(k) or {}
                (a0, a1), r = edges[j % cols], j // cols
                # a shop or a day care is floor that is not housing; the residents' shared room is part of the housing,
                # an amenity (8 Dec 2026, the cohousing walk-through), which the group's shared spaces are put in
                block = ("amenity" if u.get("kind") == "common" else "non_residential") if u.get("kind") else word.get(int(u.get("beds") or 0), "one_bed")
                cell = {"block": block, "a0": round(a0, 4), "a1": round(a1, 4), "b0": round(r / rows, 4), "b1": round((r + 1) / rows, 4), "key": k}
                if u.get("kind"):
                    cell["name"] = str(u.get("name") or "")
                    cell["kind"] = str(u["kind"])
                elif span[k][1] > span[k][0]:
                    cell.update(home=k, levels=list(span[k]))
                row.append(cell)
        out.append(row)
    return out


def r11_common_home(O: dict) -> dict:
    """A CMHC catalogue design with one of its homes given to a cohousing group's common house (9 Dec 2026, Kai: "allow
    residents to add a common house space for all the development options"): the smallest home, in a design of more
    than one building the smallest building's (an accessory unit behind a house, a courtyard pair's rear building). Its
    cells are drawn as the residents' shared room (r11_cells: kind "common", an amenity), and the homes and the mix are
    one fewer; `common_home` says which. A design of one home keeps it. Pure; returns a copy."""
    import copy
    O = copy.deepcopy(O)
    homes = [(b, u) for b in O.get("blocks") or [] for u in b.get("unit_list") or [] if not u.get("kind")]
    if len(homes) < 2:
        return O
    blocks = O.get("blocks") or []
    small = min(blocks, key=lambda b: float(b.get("gfa_m2") or b.get("footprint_m2") or 0)) if len(blocks) > 1 else None
    pool = [(b, u) for b, u in homes if small is None or b is small] or homes
    b, u = min(pool, key=lambda bu: float(bu[1].get("area_est_m2") or 0))
    beds = int(u.get("beds") or 0)
    u.update(kind="common", name="Common house")
    k = "b3" if beds >= 3 else f"b{beds}"
    O["mix"] = {**(O.get("mix") or {}), k: max(0, int((O.get("mix") or {}).get(k) or 0) - 1)}
    O["units"] = int(O.get("units") or len(homes)) - 1
    area = float(u.get("area_est_m2") or 0)
    O["common_home"] = {"key": u.get("key"), "building": b.get("name"), "area_m2": round(area, 1), "beds": beds}
    O["notes"] = list(O.get("notes") or []) + [
        f"The group's common house is home {u.get('key')}{' of the ' + str(b.get('name')).lower() if len(blocks) > 1 and b.get('name') else ''}, "
        f"about {area:,.0f} m², drawn by CMHC as a {'studio' if beds == 0 else str(beds) + '-bedroom home'}: the design's homes less one."]
    return O


def r11_tenure(tenure: Any) -> str:
    """First Read's tenure as the R1-1 schedule counts it (s.3.1.1.3): social housing and secured market rental are
    100% residential rental tenure, as the rule file's own note says; anything else is "any other tenure"."""
    return "other" if tenure == "other" else "rental"


def r11_design(site: dict, lot: dict | None, sheet_: dict, run: dict, d: dict | None) -> dict[str, Any] | None:
    """The architect's building where the zoning read is R1-1 (8 Dec 2026, Kai: "implement the same options and
    functionality" as Lotwise, his R1-1 tool; ffm/r11.py is its port). `d["r11"]` holds what was asked: {scheme,
    courtyard_m, rear_depth_m, units, ground, access, mix}, each optional. The by-law form, the buildings, the homes
    in them and every check come from r11.read on the lot as fronted; this turns that into the figures, the option and
    the massing `design` gives, so the page and the run read an R1-1 multiplex as they read any building. `r11.catalogue`
    is CMHC's catalogue tested on the lot (cmhc_catalogue.read); asked {scheme: "cmhc", catalogue: key}, the design is
    that catalogue design, drawn through the same buildings. None where the district read is not R1-1."""
    if (sheet_ or {}).get("district") != R11_DISTRICT:
        return None
    from . import cmhc_catalogue, r11
    from .checks import front_street, lane_behind_of, lot_as_fronted
    d = d if isinstance(d, dict) else {}
    ask = d.get("r11") if isinstance(d.get("r11"), dict) else {}
    # the yards typed at 02 (9 Dec 2026, Kai: "When i try to manually change front setback it does not let me"): the
    # forms stand on them (r11.evaluate's `yards`) and the yards rows say they are the architect's
    # A memo's option keeps them in its `r11` record (`yards`), so the memo reads its form again on the same yards.
    typed = r11.asked_yards(d.get("setbacks_m")) or r11.asked_yards(ask.get("yards"))
    base = design(site, lot, sheet_, run, {"tenure": d.get("tenure"), **({"setbacks_m": typed} if typed else {})})
    tenure = base["tenure"]
    W, D = lot_as_fronted(site)
    area = _number(site.get("site_area_m2"))
    # scheme "cmhc": a design from CMHC's catalogue (cmhc_catalogue, Lotwise's cmhc.js) in place of a by-law form;
    # `catalogue` names it, else the first that fits. The by-law forms are still read, for the choices offered.
    cat_asked = ask.get("scheme") == R11_CATALOGUE
    opts = {k: ask[k] for k in R11_ASKS if ask.get(k) not in (None, "") and not (cat_asked and k == "scheme")}
    opts["tenure"] = r11_tenure(tenure)
    # a corner lot fronted on its long side (8 Dec 2026, Kai: Campbell Ave as the front of an assembly at a corner):
    # "the back of the lot facing the other houses can be considered a side yard setback"
    back = r11_back_as_side(site, W, D)
    if back:
        opts["back_as_side"] = True
    if typed:
        opts["yards"] = typed
    # a cohousing group's common house in the new building (site.common_house "new", asked at 01; 9 Dec 2026, Kai: "allow
    # residents to add a common house space for all the development options"): a by-law form gives its ground floor to
    # the residents' shared rooms, a catalogue design one of its homes, unless the third step asked otherwise
    in_new = site.get("common_house") == "new"
    if in_new and not ask.get("ground"):
        opts["ground"] = "collective"
    R = r11.read(W, D, area, opts)
    if (R.get("ev") or {}).get("status") == "ok":
        cat = cmhc_catalogue.read(R["ev"], ask.get("catalogue") if isinstance(ask.get("catalogue"), str) else None, opts["tenure"], pick=cat_asked)
        R["catalogue"] = cat["catalogue"]
        if cat_asked:
            R["form"] = cat["form"] or {"scheme": R11_CATALOGUE, "name": "CMHC catalogue", "status": "not_feasible", "reason": cat["catalogue"]["words"],
                                        "buildings": [], "gaps": [], "notes": [], "params": {}}
            give = ask.get("common_home") if isinstance(ask.get("common_home"), bool) else in_new
            R["option"] = r11_common_home(cat["option"]) if cat["option"] and give else cat["option"]
            R["stats"] = r11.stats(R["ev"], R["form"], R["option"]) if R["option"] else None
    notes = []
    if back:
        ev0 = R.get("ev") or {}
        notes.append(f"Fronted on {front_street(site) or 'its long side'}, the lot's long side: the back faces the neighbours' side yards, so it is read as a side yard of "
                     f"{r11.RULES['side_yard_m']['value']:g} m (s.{r11.RULES['side_yard_m']['clause']}) in place of the {r11.RULES['rear_yard_m']['value']:g} m rear yard; "
                     f"{r11.BACK_AS_SIDE_NOTE}." + (" " + ev0["depth_note"] if ev0.get("depth_note") else ""))
    if lane_behind_of(site) is not True:
        notes.append("A multiplex needs vehicle access from the rear, a lane (s.2.2.7(b)); " + ("the site records none behind the lot." if lane_behind_of(site) is False else "whether a lane runs behind this lot is not recorded."))
    # the plain reading's own `reason` is not this one's: on a corner lot fronted on its long side the plain yards (a
    # 10.7 m rear yard) leave no plate where the multiplex's do, and "no_plate" rode along on a building that fits
    out = {**{k: v for k, v in base.items() if k != "reason"}, "storeys": None, "height_m": None, "gfa_m2": None, "gfa_most_m2": None,
           "fsr": None, "governs": None, "over": [], "height_words": None, "option": None, "massing": None, "r11": R, "r11_notes": notes}
    if back:
        # the yards shown are the multiplex's: the back at the side yard, its clause and minimum (a typed back stands)
        sy, sc = float(r11.RULES["side_yard_m"]["value"]), f"s.{r11.RULES['side_yard_m']['clause']}"
        rv = typed.get("rear", sy)
        out["setbacks_m"] = {**(out.get("setbacks_m") or {}), "rear": rv}
        out["yards"] = [({**y, "word": "Back yard, read as a side yard", "value": rv, "minimum": sy, "short": rv < sy - 1e-9, "placeholder": False,
                          "yours": "rear" in typed, "clause": sc, "note": "the back faces the neighbours' side yards"} if y.get("key") == "rear" else y)
                        for y in out.get("yards") or []]
        out["back_as_side"] = True
    ev, form, O = R.get("ev") or {}, R.get("form") or {}, R.get("option") or {}
    blocks = O.get("blocks") or []
    if ev.get("status") != "ok" or form.get("status") != "ok" or not blocks:
        words = (R.get("reason") or form.get("reason") or O.get("reason") or "the lot is below what the schedule asks for a multiplex")
        return {**out, "reason": "r11", "words": words}
    front_y, side_y = float(ev["env"]["y"]), float(ev["env"]["x"])
    catalogue = O.get("source") == "cmhc"
    # a catalogue design stands in the by-law form it is shaped like (its courtyard pair takes the courtyard's rear yard)
    form_kind = form.get("dims_like") if catalogue else form.get("scheme")
    court = form_kind == "courtyard"
    rear_y = (float(typed.get("rear", r11.FORM_RULES["courtyard_rear_yard_m"]["value"])) if court
              else float((ev.get("setbacks") or {}).get("rear") or r11.RULES["rear_yard_m"]["value"]))
    first = blocks[0]

    def floors_of(b: dict) -> int:
        # the floors drawn: a catalogue design of 2.5 storeys has its third floor in the roof
        return len(b.get("floors") or []) or int(b["storeys"])
    storeys = max(floors_of(b) for b in blocks)
    height = max(float(b["height_m"]) for b in blocks)
    # the catalogue's own gross building area for a catalogue design, else every storey of every building full
    gfa = math.floor((float(O["gfa_m2"]) if catalogue and O.get("gfa_m2") else sum(float(b["gfa_m2"]) for b in blocks)) + 1e-6)
    # the floor-to-floor of the tallest building (the first, in a by-law form; two catalogue designs side by side differ)
    tall = max(blocks, key=lambda b: float(b["height_m"]))
    f2f = round(float(tall["height_m"]) / floors_of(tall), 2)
    mix = O.get("mix") or {}
    units = {word: int(mix.get(k) or 0) for k, word in R11_HOMES}
    buildings = [{"key": b["key"], "name": b["name"], "dx": round(float(b["x"]) - side_y, 3), "dy": round(float(b["y"]) - front_y, 3),
                  "w": round(float(b["w"]), 3), "d": round(float(b["d"]), 3), "storeys": floors_of(b), "height_m": float(b["height_m"]),
                  "units": {word: sum(1 for u in b.get("unit_list") or [] if not u.get("kind") and min(3, int(u.get("beds") or 0)) == n) for n, word in enumerate(w for _, w in R11_HOMES)},
                  "cells": r11_cells(b), "unit_min_m2": {word: r11.TYPE_MIN_M2[n] for n, word in enumerate(w for _, w in R11_HOMES)},
                  **({"at": "rear"} if b["key"] == "rear" else {})} for b in blocks]
    if catalogue:
        kept = {"scheme": R11_CATALOGUE, "catalogue": O.get("key"), "tenure": opts["tenure"]}
        if isinstance(ask.get("common_home"), bool):
            kept["common_home"] = ask["common_home"]      # one home as the common house, asked at the third step
    else:
        kept = {k: O.get(j) for k, j in (("units", "units"), ("ground", "ground_use"), ("access", "access"))}
        if O.get("homes_as") == "rows":
            kept["homes_as"] = "rows"       # rowhouses (r11.HOMES_AS); the tool's own pick is not written
        if int(O.get("common") or 0) > 1:
            kept["common"] = int(O["common"])   # the residents' shared rooms beyond the one (r11.COMMON_MAX)
        kept.update(scheme=form.get("scheme"), tenure=opts["tenure"])
        if court:
            kept.update(courtyard_m=(form.get("params") or {}).get("courtyard_m"), rear_depth_m=(form.get("params") or {}).get("rear_depth_m"))
        if mix.get("custom"):
            kept["mix"] = {k: int(mix.get(k) or 0) for k in (("b3", "b2", "b1", "b0") if mix.get("by_area") else ("b3", "b2", "b0"))}
    if typed:
        kept["yards"] = dict(typed)     # the yards typed at 02, for the memo's own reading of the form
    ms: dict = {"form": form_kind, "buildings": buildings}
    if not catalogue and isinstance(O.get("between"), dict) and any((O["between"].get("levels") or {}).values()):
        # one exit stair between the courtyard form's buildings (r11 access "between"): its figures and the floors each
        # building is entered on above grade, for the plans to draw it in the courtyard (stair_between.courtyard)
        ms["between"] = {k: O["between"][k] for k in ("walk_m", "flight_m", "landing_m", "stair_l_m", "stair_d_m", "floor_to_floor_m")}
    if catalogue:
        # the floor area of all the buildings is the catalogue's, not their boxes' (drawn to the roof peak, every floor full)
        ms.update(catalogue=O.get("key"), gfa_m2=gfa)
    opt = {"id": f"{site.get('id') or 'site'}-design", "name": O.get("name") or "The building asked", "tenure": tenure, "storeys": storeys,
           "height_m": height, "gfa_m2": gfa, "floor_to_floor_m": f2f, "units": units,
           "setbacks_m": {"front": front_y, "side": side_y, "rear": rear_y},
           "massing": ms, "r11": kept}
    # a shop or a child day care on the ground floor is floor area that is not dwelling: one cell of the first building
    cell_kind = next((u.get("kind") for u in first.get("unit_list") or [] if u.get("kind")), None)
    if cell_kind in ("shop", "daycare"):
        core = first.get("core") or {}
        usable = float(first["footprint_m2"]) * (1 - float(core.get("width_m") or 0) / float(first["width_m"]))
        opt["non_residential_gfa_m2"] = round(usable / max(1, len(first["floors"][0]["units"])), 1)
    m = massing_for(site, opt, run, (base.get("limit") or {}).get("height_m"))
    n = len(buildings)
    if m:
        for x in m["masses"]:
            x["label"] = f"{n} buildings, {gfa:,.0f} m²" if n > 1 else f"{x['storeys']} storeys, {gfa:,.0f} m²"
    a = float(site.get("site_area_m2") or 0)
    words = "; ".join(f"{b['name']}: {b['design']['layout']}" for b in blocks)
    return {**out, "storeys": storeys, "height_m": height, "gfa_m2": gfa, "gfa_most_m2": gfa, "gfa_yours": False, "floor_to_floor_m": f2f,
            "fsr": round(gfa / a, 2) if a else None, "governs": "r11", "height_words": f"{height:g} m, {storeys} storeys",
            "words": words, "option": opt, "massing": m,
            "plate": {"width_m": round(float(first["w"]), 2), "depth_m": round(float(first["d"]), 2), "area_m2": round(float(first["footprint_m2"]), 1)}}


def cell(row: dict | None, tenure: str) -> dict:
    """A row's cell for a tenure: its own where the figure changes with the tenure, else the row's one cell."""
    if not row:
        return {}
    return ((row.get("by_tenure") or {}).get(tenure)) or row.get("same") or {}


def read(site: dict, on: date, rules: list[Rule], lot: dict | None, run: dict) -> dict[str, Any]:
    """The sheet, each tenure's fill as option figures, and the massing of each distinct fill (tenures that fill alike
    share one), for the page to draw before any run."""
    s = sheet(site, on, rules, lot)
    h_row = next((r for r in s["rows"] if r["figure"] == "Building height"), None)
    # an R1-1 corner lot fronted on its long side (8 Dec 2026): the plain yards, a 10.7 m rear yard, leave no plate, but
    # the multiplex reads the back as a side yard. Each tenure's fill is then the multiplex's, and the rear yard's row
    # says how it is read here
    multiplex: dict[str, dict] = {}
    if s.get("district") == R11_DISTRICT and s.get("fill"):
        W, D = lot_as_fronted(site)
        if W and D and r11_back_as_side(site, W, D):
            for t in list(s["fill"]):
                if s["fill"][t].get("words") == "this tenure is not permitted in the district":
                    continue
                r = r11_design(site, lot, s, run, {"tenure": t}) or {}
                if r.get("storeys") and r.get("option"):
                    multiplex[t] = r
                    s["fill"][t] = {**s["fill"][t], "storeys": r["storeys"], "height_m": r["height_m"], "gfa_m2": r["gfa_m2"],
                                    "floor_to_floor_m": r.get("floor_to_floor_m"), "words": r.get("words"), "governs": "r11"}
            for row in s["rows"]:
                if row.get("figure") == "Rear yard":
                    row["note"] = ("On this corner lot, fronted on its long side, the back faces the neighbours' side yards: the multiplex reads it as a side yard "
                                   "of 1.2 m (s.3.1.2.7), as the schedule's 4.1.2(c)(iii) names the case. Confirm it with the City.")
    drawn: dict[str, dict] = {}
    s["options"], s["massing"] = {}, {}
    for t, _ in TENURES:
        if t in multiplex:
            # the multiplex's own option and massing: the plain fill's yards would leave it no plate
            s["options"][t], s["massing"][t] = multiplex[t]["option"], multiplex[t]["massing"]
            continue
        opt = fill_option(site, lot or {}, s, t)
        s["options"][t] = opt
        if not opt:
            continue
        key = f"{opt['storeys']}|{opt['height_m']}|{opt['gfa_m2']}"
        if key not in drawn:
            drawn[key] = massing_for(site, opt, run, cell(h_row, t).get("value"))
        elif drawn[key]:
            drawn[key]["filled"]["tenures"].append(t)
        s["massing"][t] = drawn[key]
    return s
