"""The pre-development budget (5 Dec 2026, a funder's wish): the cost of closing the open items that need a paid
consultant (a surveyor, an arborist, a geotechnical engineer, a code consultant, a cost consultant, a lawyer)
against a pre-development loan ceiling. Standard library only; deterministic; never invents a figure.

Two ways to start the six figures, picked per memo (`option.predev.mode`):
  - "placeholders": each consultant's cost starts at a declared, unsourced figure from `rules/f_predev.json`
    (the same dated, cited pattern as layer F's pro-forma assumptions), visibly marked a placeholder until a
    person types the project's own quote over it.
  - "typed": every figure is blank until a person types it.
With no mode chosen, the section is not shown: this adds no mandatory input before a first answer.

The ceiling (`option.predev.ceiling_cad`) and its source (`option.predev.ceiling_source`) are always typed; neither
is ever assumed or defaulted. A figure nobody has entered and no placeholder covers stays blank in the total, never
a zero (so a part-answered budget never understates itself as fully costed).

    build(ledger, option) -> {
        "available": bool,                    # a mode has been chosen
        "mode": "placeholders" | "typed" | None,
        "items": [{"key", "label", "task", "value", "placeholder", "closes": [{"rule_id","title"}], "note"}],
        "total": float | None,                 # None only when every item is blank
        "total_is_partial": bool,              # some item is still blank
        "ceiling": {"value": float | None, "source": str | None},
        "against_ceiling": {"over": float, "share": float} | None,
    }
"""

from __future__ import annotations

import json
import re
from datetime import date
from pathlib import Path
from typing import Any

PREDEV_RULES_PATH = Path(__file__).resolve().parent.parent / "rules" / "f_predev.json"

# How a placeholder is labelled wherever it prints (5 Dec 2026, Kai: "keep the pre-dev placeholders but label them as
# placeholders"): on the figure itself, in the total (how much of it is placeholders) and on the ceiling reading.
# The page (memo/predev.js) and the paper (paper.js) say the same.
PLACEHOLDER_NOTE = "Declared placeholder (no public source): replace with the proponent's own quote"
PLACEHOLDER_LEAD = ("Started from placeholders: unsourced starting figures, not estimates or quotes. Each is labelled a "
                    "placeholder until the project's own quote is typed over it.")

# The standing pre-development checklist (5 Dec 2026): six roles a non-profit housing project typically engages
# before a rezoning or permit application, in the order the task named them. A role not on this list but named by
# an open item's own contact still shows, appended, so nothing an item calls for is left out silently.
STANDING_ROLES = [
    ("surveyor", "Surveyor", "a legal and topographic survey of the lot"),
    ("arborist", "Arborist", "a tree survey and arborist's report"),
    ("geotechnical", "Geotechnical engineer", "a geotechnical (soils) report"),
    ("code_consultant", "Code consultant", "a building-code review of the proposal"),
    ("cost_consultant", "Cost consultant", "a Class D cost estimate for this building"),
    ("lawyer", "Lawyer", "the land tenure, corporate and financing documents"),
]

# Which role an open item's own contact names (`engine.contact_for`'s words), so the budget says which of this
# run's open items a role would close; an item whose contact names no professional (a City enquiry, a planner) is
# not a paid consultant's job and closes nothing here.
ROLE_KEYWORDS = {
    "surveyor": re.compile(r"\bsurvey(?:or)?\b", re.I),
    "arborist": re.compile(r"\barborist\b", re.I),
    "geotechnical": re.compile(r"\bgeotechnical\b", re.I),
    "code_consultant": re.compile(r"\bcode consultant\b", re.I),
    "cost_consultant": re.compile(r"\bcost consultant\b", re.I),
    "lawyer": re.compile(r"\blawyers?\b", re.I),
}


def _parse_date(s: str | None) -> date | None:
    return date.fromisoformat(s) if s else None


def placeholders_on(on: date, path: Path = PREDEV_RULES_PATH) -> dict[str, dict[str, Any]]:
    """Each role's placeholder figure in force on `on`, from `rules/f_predev.json`: {key: {value_cad, source, task,
    label, effective_from}}. A role with no version in force on the date is left out. Never raises: a missing or
    unreadable file simply gives no placeholders, and "typed" stays the only way in. Pure."""
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return {}
    out: dict[str, dict[str, Any]] = {}
    for item in data.get("items", []):
        hits = [v for v in item.get("versions", []) if (_parse_date(v.get("effective_from")) or date.min) <= on]
        if not hits:
            continue
        v = sorted(hits, key=lambda v: v["effective_from"])[-1]
        out[item["key"]] = {"value_cad": v.get("value_cad"), "source": v.get("source") or {},
                            "task": item.get("task", ""), "label": item.get("label", item["key"]),
                            "effective_from": v.get("effective_from")}
    return out


def roles_from_open_items(unsure: list[dict]) -> dict[str, list[dict[str, Any]]]:
    """Which open item(s) this run's own answer 3 raises that a standing role's contact names (5 Dec 2026): never
    a role this run's items do not call for. {role_key: [{"rule_id", "title"}, ...]}. Pure."""
    out: dict[str, list[dict[str, Any]]] = {k: [] for k, *_ in STANDING_ROLES}
    for u in unsure or []:
        contact = str(u.get("contact") or "")
        if not contact:
            continue
        for key, pattern in ROLE_KEYWORDS.items():
            if pattern.search(contact):
                out.setdefault(key, []).append({"rule_id": u.get("rule_id"), "title": u.get("title")})
    return out


def _num(v: Any) -> float | None:
    return float(v) if isinstance(v, (int, float)) and not isinstance(v, bool) else None


def build(ledger: dict, option: dict, rules_path: Path = PREDEV_RULES_PATH) -> dict[str, Any]:
    """The pre-development budget for this run's option. Reads `option.predev` (never the ledger's own results: this
    is not a rule the engine evaluates, so adding or dating a placeholder here changes no run's fingerprint) and
    this run's own open items (`ledger.summary.answers.unsure`), for which role closes which."""
    predev = (option or {}).get("predev") or {}
    mode = predev.get("mode")
    mode = mode if mode in ("placeholders", "typed") else None
    unsure = (((ledger or {}).get("summary") or {}).get("answers") or {}).get("unsure") or []
    closes = roles_from_open_items(unsure)

    as_of = _parse_date(((ledger or {}).get("run") or {}).get("as_of")) or date.today()
    placeholders = placeholders_on(as_of, rules_path) if mode == "placeholders" else {}

    typed_items = predev.get("items") if isinstance(predev.get("items"), dict) else {}
    # roles an open item names beyond the standing six (5 Dec 2026: "whatever the open items' contacts name"):
    # appended, in the order first seen, so nothing a run's own items call for is left off the list
    extra_keys = [k for k in closes if closes[k] and k not in {r[0] for r in STANDING_ROLES}]
    roles = STANDING_ROLES + [(k, k.replace("_", " ").title(), "") for k in extra_keys]

    items = []
    any_blank = False
    for key, label, task in roles:
        own = _num(typed_items.get(key))
        ph = placeholders.get(key)
        value = own if own is not None else (ph["value_cad"] if ph else None)
        placeholder = own is None and ph is not None
        if value is None:
            any_blank = True
        if own is not None:
            note = "entered: the project's own figure"
        elif ph is not None:
            # the source's own words; its backdated effective date is bookkeeping, not a date of the figure, so it is
            # not printed (5 Dec 2026, Kai: keep the placeholders, labelled as placeholders)
            note = (ph.get("source") or {}).get("title") or PLACEHOLDER_NOTE
        else:
            note = "not yet typed"
        items.append({"key": key, "label": label, "task": task or (ph["task"] if ph else ""), "value": value,
                      "placeholder": placeholder, "closes": closes.get(key) or [], "note": note})

    have_any = any(i["value"] is not None for i in items)
    total = round(sum(i["value"] for i in items if i["value"] is not None)) if have_any else None
    held = [i for i in items if i["placeholder"]]
    placeholders_held = {"count": len(held), "of": len(items), "total": round(sum(i["value"] for i in held))} if held else None

    ceiling = _num(predev.get("ceiling_cad"))
    ceiling = ceiling if ceiling and ceiling > 0 else None
    ceiling_source = (predev.get("ceiling_source") or "").strip() or None
    against = None
    if total is not None and not any_blank and ceiling is not None:
        against = {"over": round(total - ceiling), "share": round(total / ceiling, 3)}

    return {"available": mode is not None, "mode": mode, "items": items, "total": total,
            "total_is_partial": any_blank, "placeholders": placeholders_held,
            "ceiling": {"value": ceiling, "source": ceiling_source},
            "against_ceiling": against}


def placeholder_words(pd: dict) -> str:
    """What the total holds in placeholders, said after it: "every figure a placeholder (6 of 6)" or "including
    $37,500 in placeholders (4 of 6 figures)"; "" when no figure is one. The page's twin is `placeholderWords` in
    memo/predev.js. Pure."""
    ph = (pd or {}).get("placeholders")
    if not ph:
        return ""
    if ph["count"] == ph["of"]:
        return f"every figure a placeholder ({ph['count']} of {ph['of']})"
    return f"including ${ph['total']:,.0f} in placeholders ({ph['count']} of {ph['of']} figures)"


def markdown(pd: dict) -> list[str]:
    """The memo's "Pre-development budget" section, beside the money answer. A blank line prints "not yet typed",
    never $0; the total is marked partial while any item is still blank."""
    if not pd or not pd.get("available"):
        return []
    lead = PLACEHOLDER_LEAD if pd["mode"] == "placeholders" else "Every figure typed by hand; a blank line is not costed yet."
    L = ["## Pre-development budget",
         f"*{lead} Read against a pre-development loan ceiling.*",
         "", "| Consultant | Closes | Cost | Note |", "|---|---|---|---|"]
    for i in pd["items"]:
        closes = "; ".join(c["title"] for c in i["closes"] if c.get("title")) or "a standard pre-development item"
        cost = f"${i['value']:,.0f}" if i["value"] is not None else "not yet typed"
        mark = " **(placeholder)**" if i["placeholder"] else ""
        L.append(f"| {i['label']} | {closes} | {cost}{mark} | {i['note']} |")
    held = placeholder_words(pd)
    total = (f"${pd['total']:,.0f}" + (f", {held}" if held else "")
             + (" (partial: one or more figures are still blank)" if pd["total_is_partial"] else "")) if pd["total"] is not None else "not yet costed (every figure is blank)"
    L += ["", f"**Total:** {total}"]
    c = pd["ceiling"]
    if c["value"] is not None:
        L.append(f"**Pre-development loan ceiling:** ${c['value']:,.0f} ({c['source'] or 'source not given'})")
        a = pd["against_ceiling"]
        if a is not None:
            L.append(f"**Against the ceiling:** {'over by $' + format(abs(a['over']), ',.0f') if a['over'] > 0 else '$' + format(abs(a['over']), ',.0f') + ' of headroom'} ({a['share']:.0%} of the ceiling)"
                     + ("; read on placeholder figures, so it moves when the quotes come in" if held else ""))
    else:
        L.append("**Pre-development loan ceiling:** not yet typed")
    L.append("")
    return L
