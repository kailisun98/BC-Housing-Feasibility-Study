"""The funding a housing co-operative can seek (8 Dec 2026, Kai: "Change the funding fit search in this instance to focus
on cooperatives like https://www.bch-mc.ca/. Remove everything that does not apply").

A cohousing group that builds as a co-operative asks the funders' question of the programs that fund a co-op's own homes,
and of no other. An option says so with `funding_focus: "cooperative"` (the cohousing role writes it at Run). Then:

    the layer E rules not in COOP_PROGRAMS are not applicable, marked `elsewhere: "focus"` (engine.evaluate), so they
    take no reference, open no item and leave answer 2; the ledger still lists them, folded with the other rules that
    do not apply
    Build Canada Homes is read against what it says it looks for (checks.bch_coop_fit, rule canada.bch.coop_fit), and is
    the program targeted unless the option names others (TARGET_DEFAULT)

Each program is here for a reason its own rule records, said in COOP_PROGRAMS. The page's twin is ffm/ui/coop-sheet.js
`COOP_PROGRAMS` (a test keeps the ids equal). Pure standard library, no rule figures.
"""

from __future__ import annotations

from typing import Any

FOCUS = "cooperative"

# rule id: why a housing co-operative can apply to it, from the rule's own params
COOP_PROGRAMS: dict[str, str] = {
    "canada.bch.coop_fit": "Build Canada Homes names non-profit and co-operative housing providers among its partners, and counts co-operatives' homes as non-market housing",
    "bch.chf.eligibility": "the Community Housing Fund takes housing co-operatives as proponents, for mixed-income rental at its 30/50/20 mix",
    "bc.bcbuilds.eligibility": "BC Builds takes co-op developers, and its grants and its financing are for buildings co-ops and non-profits own and operate",
    "cov.chip.program": "the City's Community Housing Incentive Program is for non-profit and co-op organizations building on their own land in Vancouver",
}

# the program a co-op's option is read against unless it names others: the one the request pointed to, whose intake
# is open (BCH accepts proposals on an ongoing basis)
TARGET_DEFAULT = ["canada.bch.coop_fit"]

# the co-op's answers BCH's priorities are read with (option.coop), in the order the page asks them
ANSWERS = ("non_market", "modern_methods", "partners")


def coop_focus(option: dict | None) -> bool:
    """Whether the option is read for a housing co-operative's funding (option.funding_focus "cooperative")."""
    return str((option or {}).get("funding_focus") or "").strip().lower() == FOCUS


def in_focus(rule_id: str) -> bool:
    return rule_id in COOP_PROGRAMS


def not_for_a_coop(rule_title: str) -> dict[str, Any]:
    """The result a layer E rule outside the co-op programs gets on a co-op's option: not applicable, no reference."""
    return {"status": "not_applicable",
            "finding": (f"Not a program for a housing co-operative's homes: this option is read for a co-operative's funding, "
                        f"so only the programs that fund co-operatives are read ({len(COOP_PROGRAMS)} in the rules)."),
            "values": {"focus": FOCUS}, "action": "", "elsewhere": "focus"}


# A cohousing group that builds as a strata (9 Dec 2026, the Strathcona group's walk: strata chosen at 02, and the funding
# step still read the co-op programs "for a housing co-operative" and asked for non-market housing charges). Each of the
# programs above is for homes a co-operative or a non-profit holds (their reasons say so: non-market homes, rental homes,
# buildings co-ops and non-profits own and run); in a strata each household owns its home and may sell it. So on a strata's
# option none of them is read: not applicable, no reference, no open item, and answer 2 says why. The page's twin is
# coop-sheet.js `isStrata`.
STRATA = "strata"
STRATA_WORD = "Not read for a strata"


def for_a_strata(option: dict | None) -> bool:
    """Whether the option is a co-op-focused cohousing group's that builds as a strata (option.legal_form "strata")."""
    return coop_focus(option) and str((option or {}).get("legal_form") or "") == STRATA


def not_for_a_strata(rule_title: str) -> dict[str, Any]:
    """The result a co-op program gets on a strata's option: not applicable, no reference, the reason said."""
    return {"status": "not_applicable",
            "finding": ("Not read for a strata: this program is for homes a co-operative or a non-profit holds, as its page describes it; "
                        "in a strata each household owns its home and may sell it. A co-op form, chosen at 02, has it read."),
            "values": {"focus": FOCUS, "form": STRATA}, "action": "", "elsewhere": "focus"}


def answers_of(option: dict | None) -> dict[str, Any]:
    """The co-op's answers (option.coop) as true, false or None (not said)."""
    c = (option or {}).get("coop")
    c = c if isinstance(c, dict) else {}
    out = {}
    for k in ANSWERS:
        v = c.get(k)
        out[k] = v if isinstance(v, bool) else None
    return out
