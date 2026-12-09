"""A first figure for the City's development charges on the lots a planner tests (8 Dec 2026; the planner's walk of that
day wished for "a first figure for the development cost levy and the community amenity contribution on the floor area
added, or at least the floor area they would apply to").

Two charges are estimated, each by the floor space ratio band the City sets them in, on the floor area of the building
each property would hold:
- the City-wide and City-wide Utilities development cost levies (DCLs), charged on a new building's floor area;
- the City-wide amenity cost charge (ACC), from 30 Sep 2026, charged the same way.

The rates below were read on 8 Dec 2026 from summaries of the City's DCL bulletin and of the council reports of
10 Dec 2025 and 14 Jul 2026, not from the by-laws: the City's hosts refuse automated downloads, so a person confirms
them (`VERIFIED` is False, and every reading says so). Left out, and said: area-specific DCLs, Metro Vancouver's and
TransLink's charges (per home), a rezoning's negotiated community amenity contribution, and any waiver. Social
housing is read as exempt from both, which is also to confirm. Standard library only; nothing here is in the rule stack,
so the memo's fingerprints are not touched."""

from __future__ import annotations

from datetime import date
from typing import Any

FT2_PER_M2 = 10.7639
VERIFIED = False

BANDS = (("low", "up to FSR 1.2 (laneway, duplex, townhouse, multiplex)"),
         ("mid", "over FSR 1.2, up to 1.5 (stacked townhouse, low-rise apartment)"),
         ("high", "over FSR 1.5 (apartment)"))

# each version from its date, the residential rates in dollars a square metre of floor area
VERSIONS: list[dict[str, Any]] = [
    {"from": "2025-12-10",
     "dcl_m2": {"low": 81.13, "mid": 107.34, "high": 214.89},
     "acc_m2": None,
     "dcl_words": "City-wide and City-wide Utilities DCLs after the City's temporary 20% reduction of 10 Dec 2025 "
                  "(up to FSR 1.2: $49.88 + $31.25 a m²)",
     "sources": [
         {"title": "City of Vancouver, Bulletin: Development Cost Levies (DCLs)",
          "url": "https://guidelines.vancouver.ca/bulletins/bulletin-development-cost-levies.pdf"},
         {"title": "City of Vancouver, Report Back on Supporting Development Viability and Unlocking New Housing Supply, "
                   "Standing Committee on City Finance and Services, 10 Dec 2025",
          "url": "https://council.vancouver.ca/20251210/documents/cfsc1.pdf"}]},
    {"from": "2026-09-30",
     "dcl_m2": {"low": 81.13, "mid": 107.34, "high": 214.89},
     "acc_m2": {"low": round(2.32 * FT2_PER_M2, 2), "mid": round(5.00 * FT2_PER_M2, 2), "high": round(10.00 * FT2_PER_M2, 2)},
     "dcl_words": "City-wide and City-wide Utilities DCLs at the rates of 10 Dec 2025 (whether the 20% reduction still "
                  "stands is to confirm)",
     "acc_words": "City-wide amenity cost charge from 30 Sep 2026: $2.32, $5.00 and $10.00 a square foot by band",
     "sources": [
         {"title": "City of Vancouver, Bulletin: Development Cost Levies (DCLs)",
          "url": "https://guidelines.vancouver.ca/bulletins/bulletin-development-cost-levies.pdf"},
         {"title": "City of Vancouver, Report Back on Supporting Development Viability and Unlocking New Housing Supply, "
                   "Standing Committee on City Finance and Services, 10 Dec 2025",
          "url": "https://council.vancouver.ca/20251210/documents/cfsc1.pdf"},
         {"title": "City of Vancouver, Council Report of 6 Jul 2026 (meeting of 14 Jul 2026), the city-wide amenity cost charge",
          "url": "https://council.vancouver.ca/20260714/documents/r4.pdf"}]},
]

LEFT_OUT = ("area-specific DCLs", "Metro Vancouver's and TransLink's charges, set per home",
            "a rezoning's negotiated community amenity contribution", "any waiver or credit")


def band(fsr: float | None) -> str:
    """The band a property's floor space ratio puts it in."""
    f = float(fsr or 0)
    return "low" if f <= 1.2 + 1e-9 else "mid" if f <= 1.5 + 1e-9 else "high"


def version(on: date | str) -> dict[str, Any] | None:
    """The rates in force on the date (a date or an ISO string): the latest version from on or before it."""
    day = on.isoformat() if hasattr(on, "isoformat") else str(on)[:10]
    ok = [v for v in VERSIONS if v["from"] <= day]
    return ok[-1] if ok else None


def estimate(props: list[dict[str, Any]], tenure: str, on: date) -> dict[str, Any] | None:
    """The charges on each property's building and their sum. `props`: one per property tested (an assembly once), each
    {"id", "fsr", "gfa_m2", "zoned_gfa_m2"}: the floor area of the building the test gives, and what the zoning in force
    allows there today (None where it was not assessed). The DCL and the ACC are charged on the whole new building; the
    floor area past what the zoning in force allows is reported beside them, the base a rezoning's own contribution
    is talked about on. None with no property or no rates in force."""
    v = version(on)
    read = [p for p in props if (p.get("gfa_m2") or 0) > 0]
    if not v or not read:
        return None
    exempt = tenure == "social_housing"
    rows, by_band = [], {}
    dcl = acc = 0.0
    for p in read:
        b, gfa = band(p.get("fsr")), float(p["gfa_m2"])
        z = p.get("zoned_gfa_m2")
        d = gfa * v["dcl_m2"][b]
        a = gfa * v["acc_m2"][b] if v.get("acc_m2") else None
        dcl += d
        acc += a or 0
        by_band[b] = round(by_band.get(b, 0) + gfa)
        rows.append({"id": p["id"], "band": b, "gfa_m2": round(gfa), "added_m2": round(max(0.0, gfa - float(z))) if z is not None else None,
                     "dcl_cad": round(d), "acc_cad": round(a) if a is not None else None})
    added = [r["added_m2"] for r in rows]
    out = {
        "as_of": on.isoformat() if hasattr(on, "isoformat") else str(on)[:10], "rates_from": v["from"], "verified": VERIFIED, "tenure": tenure, "exempt": exempt,
        "properties": len(rows), "base_m2": round(sum(r["gfa_m2"] for r in rows)),
        "added_m2": round(sum(a for a in added if a is not None)) if any(a is not None for a in added) else None,
        "by_band_m2": by_band,
        "dcl_cad": 0 if exempt else round(dcl), "acc_cad": (0 if exempt else round(acc)) if v.get("acc_m2") else None,
        "would_be_cad": round(dcl + acc),
        "rates_m2": {"dcl": v["dcl_m2"], "acc": v.get("acc_m2")},
        "bands": [{"key": k, "words": w} for k, w in BANDS],
        "words": [v["dcl_words"]] + ([v["acc_words"]] if v.get("acc_words") else []),
        "sources": v["sources"], "left_out": list(LEFT_OUT), "rows": rows,
    }
    out["total_cad"] = (out["dcl_cad"] or 0) + (out["acc_cad"] or 0)
    notes = ["Rates read from the City's bulletin and council reports as summarised on 8 Dec 2026, not from the by-laws: confirm them before quoting a figure."]
    if exempt:
        notes.append("Social housing is read as exempt from the DCLs and the ACC; the figure it would be otherwise is beside it. Confirm the exemption for the project.")
    elif tenure == "secured_market_rental":
        notes.append("Secured rental may qualify for the City's DCL waiver for for-profit affordable rental; no waiver is applied.")
    if not v.get("acc_m2"):
        notes.append("The city-wide amenity cost charge starts on 30 Sep 2026, after the rules date.")
    out["notes"] = notes
    return out
