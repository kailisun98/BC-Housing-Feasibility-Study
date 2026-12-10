"""Run every applicable rule against a site + option on a given date and produce the ledger.

The ledger is the machine-readable record the memo is written from:

    {
      "run": {"as_of", "site_id", "option_id", "engine_version", "stamp": {...}},
      "results": [ {rule_id, layer, layer_title, title, jurisdiction, status, finding, values,
                    action, source, version_effective_from}, ... ],
      "summary": {"counts": {...}, "answers": {"allowed": ..., "funded": ..., "unsure": [...]}},
      "inputs": {"site": {...}, "option": {...}}
    }

It is deterministic: no randomness, no model, no clock other than the as-of date passed in.
"""

from __future__ import annotations

import json
import re
from datetime import date
from pathlib import Path
from typing import Any

from . import __version__
from .checks import CHECKS, COND, FAIL, INFO, NA, PASS, UNSURE, edges_words, lot_edge_roles
from .coop import COOP_PROGRAMS, STRATA_WORD, TARGET_DEFAULT, coop_focus, for_a_strata, in_focus as coop_in_focus, not_for_a_coop, not_for_a_strata
from .rules_loader import RULES_DIR, Rule, cd1_number, district_of, in_force_district_of, load_rules, stamp, tested_district

LAYER_ORDER = ["A", "B", "C", "D", "E", "F"]
STATUS_ORDER = [FAIL, COND, UNSURE, PASS, INFO, NA]


def load_json(path: str | Path) -> dict[str, Any]:
    return json.loads(Path(path).read_text(encoding="utf-8"))


def evaluate(site: dict, option: dict, on: date, rules: list[Rule] | None = None,
             rules_dir: Path = RULES_DIR) -> dict[str, Any]:
    rules = rules if rules is not None else load_rules(rules_dir)
    district = district_of(site)     # "CD-1 (324)" for a CD-1 site whose number is known
    results: list[dict[str, Any]] = []

    for rule in rules:
        version = rule.version_on(on)
        base = {
            "rule_id": rule.id,
            "layer": rule.layer,
            "layer_title": rule.layer_title,
            "title": rule.title,
            "jurisdiction": rule.jurisdiction,
            "check": rule.check,
            # a rule with no version in force yet still says what document it will read (8 Dec 2026: the tower guidelines,
            # approved 27 Oct 2026, came back with no source on an earlier date)
            "source": version.source if version else (rule.versions[0].source if getattr(rule, "versions", None) else {}),
            "version_effective_from": version.effective_from.isoformat() if version else None,
            "version_effective_to": version.effective_to.isoformat() if (version and version.effective_to) else None,
        }
        # a rule not in force on the date, or written for another district, is listed but takes no reference (A1…):
        # `elsewhere` says which (takes_ref)
        if version is None:
            results.append({**base, "status": NA, "finding": f"No version of this rule is in force on {on.isoformat()}.", "values": {}, "action": "",
                            "elsewhere": "date"})
            continue
        if not rule.applies_to_site(site):
            results.append({**base, "status": NA,
                            # a district tested in place of the zoning in force is not what the lot "is zoned" (1 Dec 2026)
                            "finding": (f"Written for {rule.written_for()}; this run reads {district}, tested in place of the zoning in force ({in_force_district_of(site) or 'not found'})."
                                        if (tested_district(site) and rule.layer == "A") else f"Written for {rule.written_for()}; this site is zoned {district or 'unknown'}."),
                            "values": {"district": district}, "action": "", "elsewhere": "district"})
            continue
        # an option read for a housing co-operative's funding (8 Dec 2026, ffm/coop.py): the funding programs that do not
        # fund a co-op's homes are not applicable to it and take no reference, so answer 2 reads only the co-op programs
        if rule.layer == "E" and coop_focus(option) and not coop_in_focus(rule.id):
            results.append({**base, **not_for_a_coop(rule.title)})
            continue
        # a group that builds as a strata (9 Dec 2026, ffm/coop.py): the co-op programs are for homes a co-op or a
        # non-profit holds, so none is read either
        if rule.layer == "E" and for_a_strata(option):
            results.append({**base, **not_for_a_strata(rule.title)})
            continue
        fn = CHECKS.get(rule.check)
        if fn is None:
            results.append({**base, "status": UNSURE, "finding": f"No check named '{rule.check}' is implemented.", "values": {}, "action": "Developer: implement the check."})
            continue
        params = version.params
        if rule.check == "district_setbacks" and (version.source or {}).get("section"):
            # the yards' finding names its clauses last, read off the source's section (checks.yard_clause)
            params = {**params, "_section": version.source["section"]}
        out = fn(site, option, params)
        results.append({**base, **out})

    # a laneway house behind a house kept, where the district's height rule holds a rear building's clauses (ffm/laneway.py)
    from .laneway import read_into as read_laneway
    read_laneway(results, rules, on, site, option)

    # a district tested in place of the zoning in force (29 Nov 2026): its schedule's results say so, and a pass
    # against it is a condition, never a permission, because only Council rezones a lot
    tested = tested_district(site)
    if tested:
        zoned = in_force_district_of(site) or "not found"
        for r in results:
            if r["layer"] != "A" or r.get("elsewhere") or r["status"] == NA or not str(r.get("check") or "").startswith("district_"):
                continue
            r["values"] = {**(r.get("values") or {}), "tested_district": tested, "zoning_in_force": zoned}
            r["finding"] = (r.get("finding") or "").rstrip() + f" Read against {tested}, a district tested here; the lot is zoned {zoned}."
            if r["status"] == PASS:
                r["status"] = COND
                r["action"] = (f"Developer or architect: this holds only if Council rezones the lot to {tested}. " + (r.get("action") or "")).strip()

    results.sort(key=lambda r: (LAYER_ORDER.index(r["layer"]) if r["layer"] in LAYER_ORDER else 99, r["rule_id"]))
    # what City staff said, cited by each finding that read the answer they gave (5 Dec 2026, piece 6)
    cite_staff(results, site)

    ledger = {
        "run": {
            "as_of": on.isoformat(),
            "site_id": site.get("id"),
            "option_id": option.get("id"),
            "engine_version": __version__,
            "stamp": stamp(rules, on, rules_dir),
        },
        "results": results,
        "summary": summarise(results, option, site),
        "inputs": {"site": site, "option": option},
    }
    if tested:
        ledger["run"]["zoning"] = {"basis": "tested", "district": tested, "in_force": in_force_district_of(site) or None}
    return ledger


def takes_ref(r: dict) -> bool:
    """Whether a ledger result takes a reference (A1 … F7): every rule that applies to the site does, whatever its
    status; one written for another district, or with no version in force on the date, does not (20 Nov 2026, Kai:
    with 48 other districts' schedules in the stack, 998 E 19th Ave's rezoning policy had become A20). A ledger written
    before the `elsewhere` mark is read by its finding. The page's memo/memo.js takesRef is the twin."""
    if r.get("elsewhere"):
        return False
    finding = r.get("finding") or ""
    return not (r.get("status") == NA and (finding.startswith("Written for ") or finding.startswith("No version of this rule is in force")))


def memo_refs(results: list[dict]) -> dict[str, str]:
    """The memo's references: the layer's letter and the rule's place among the results that take one, in the ledger's
    order (memo/memo.js memoRefs numbers them the same way on screen and on paper). Pure."""
    out: dict[str, str] = {}
    n: dict[str, int] = {}
    for r in results:
        if not takes_ref(r):
            continue
        n[r.get("layer")] = n.get(r.get("layer"), 0) + 1
        out[r.get("rule_id")] = f"{r.get('layer')}{n[r.get('layer')]}"
    return out


def operator_items(option: dict, kind: str, staffed: dict) -> list[dict]:
    """The open items an operator resolves, addressed "Operator: …" so the page's lanes give them a lane of their own.
    Only where an operator is in play: a building with a staffed part, an operator named, or operating figures entered."""
    ops = option.get("operations") or {}
    entered = [k for k, v in ops.items() if k not in ("signed", "subsidy_confirmed", "subsidy_source") and v not in (None, "")]
    who = str(option.get("operator") or "").strip()
    if not (staffed or kind != "independent" or who or entered):
        return []
    to = f"Operator{' (' + who + ')' if who else ''}: "
    out: list[dict] = []
    signed = ops.get("signed") if isinstance(ops.get("signed"), dict) else None
    if not (signed and signed.get("by")):
        out.append({"rule_id": "operator.figures", "title": "Operating figures not yet signed by the operator", "status": "uncertain",
                    "finding": ("The rents, running costs and staffing here are " + ("the figures entered on the option" if entered else "the screen's placeholders")
                                + ", and no operator has signed them as theirs; a funder and a board read the operating page as the operator's."),
                    "action": to + "review the operating page, enter the building's own rents, running costs, staffing, reserve and vacancy, and sign them (the Operator layout)."})
    sub = ops.get("operating_subsidy_cad_year")
    if isinstance(sub, (int, float)) and sub > 0 and ops.get("subsidy_confirmed") is not True:
        out.append({"rule_id": "operator.subsidy", "title": "The operating subsidy is not confirmed", "status": "uncertain",
                    "finding": f"An operating subsidy of ${sub:,.0f} a year is entered" + (f" from {ops['subsidy_source']}" if ops.get("subsidy_source") else "") + " but not confirmed; until it is, no loan is sized on it and the money cannot read likely.",
                    "action": to + "confirm the subsidy with its funder, in writing, with its term."})
    term = ops.get("subsidy_term_years")
    if isinstance(sub, (int, float)) and sub > 0 and ops.get("subsidy_confirmed") is True and not (isinstance(term, (int, float)) and term >= 40):
        out.append({"rule_id": "operator.term", "title": "The operating agreement's term and renewal", "status": "uncertain",
                    "finding": "The subsidy is confirmed " + (f"for {term:g} years" if isinstance(term, (int, float)) else "for a term not entered") + ", shorter than the loan: the building runs only while it is renewed.",
                    "action": to + "state the agreement's term, and what funds the running costs if it is not renewed."})
    staffing = ops.get("support_staffing_cad_year")
    if (staffed or kind != "independent") and not (isinstance(staffing, (int, float)) and staffing >= 0):
        out.append({"rule_id": "operator.staffing", "title": "The staffing model and its cost", "status": "uncertain",
                    "finding": "Supportive, transitional and shelter housing runs on staffing this screen never assumes; none is entered, so the subsidy it needs is not known.",
                    "action": to + "give the staffing model (who is on site, by shift) and its yearly cost."})
    return out


def source_unverified(source: dict | None) -> bool:
    """A rule version whose figures were not read from the document itself: marked `verified: false`, or carrying a
    `verify` note with no `verified: true` beside it (1 Dec 2026: RM-1's figures, cited from a referral report with
    "confirm against the schedule", carried no flag). The district guidelines table marks these "to confirm"
    (package.guidelines); the run's open item `coverage.schedule_unverified` keeps to `verified: false` alone, as
    decided on 16 Nov 2026."""
    s = source or {}
    return s.get("verified") is False or (bool(s.get("verify")) and s.get("verified") is not True)


def counts_outright(r: dict) -> bool:
    """A result the outright answer reads: the district's FSR and height, and its yards where they leave no envelope."""
    check = r.get("check") or ""
    return check.startswith("district_outright") or (check == "district_setbacks" and bool((r.get("values") or {}).get("no_envelope")))


def answered_by_rezoning(r: dict, option: dict) -> bool:
    """An outright limit the option exceeds while it states a rezoning path: a fail on the outright test whose finding
    says the rezoning is required. Answer 1 carries it; it is not an open item and not a blocker of the by-rezoning
    answer."""
    return bool(option.get("rezoning_path")) and r.get("status") == FAIL and (r.get("check") or "").startswith("district_outright")


def summarise(results: list[dict], option: dict, site: dict | None = None) -> dict[str, Any]:
    counts = {s: 0 for s in STATUS_ORDER}
    for r in results:
        counts[r["status"]] = counts.get(r["status"], 0) + 1
    site = site or {}
    district = district_of(site) or "this district"
    cd1 = cd1_number(site.get("zoning_district"), site.get("cd1_bylaw_number"))
    is_cd1 = cd1 is not None or district.upper().startswith("CD-1")
    # what the district's limits are written in: a district schedule, or a CD-1's own by-law (17 Nov 2026)
    written_in = f"CD-1 ({cd1})'s by-law" if cd1 else ("the site's CD-1 by-law" if is_cd1 else f"the {district} schedule")
    municipality = (site.get("municipality") or "").strip()
    outside = bool(municipality) and "vancouver" not in municipality.lower()

    # Question 1: is it allowed? Layers A to C decide; D is flags only.
    # Outright = the district schedule alone. By rezoning = everything else in A to C, which is
    # what a rezoning under a City policy is tested against.
    # The district's yards count here only when they leave no envelope on the lot as fronted (17 Nov 2026, Kai: 609
    # Heatley Ave read "yes" at FSR 0.60 with no plate): then the answer is "not yet confirmed", and the open item names
    # the other front, the lane and the variance.
    outright_rules = [r for r in results if r["layer"] == "A" and counts_outright(r)]
    policy_rules = [r for r in results if r["layer"] in ("A", "B", "C") and r not in outright_rules]
    # An option over the district's outright maximum fails the outright test, rezoning path or not (20 Nov 2026, Kai:
    # "Mention rezoning is required but fail on outright test"); the check says the rezoning is required. Before, it read
    # uncertain and a special case here turned the verdict to "no", which also turned a missing height into "no".
    outright = _verdict(outright_rules)
    # No schedule in the stack for the district is not a pass: nothing was tested (15 Nov 2026, after two architects
    # read "Allowed outright" on a DD, an R1-1 and a Burnaby site). The verdict says so, and answer 3 carries it.
    tested = [r for r in outright_rules if r["status"] != "not_applicable"]
    extra_open: list[dict] = []
    if outside:
        why = f"the rules are written for the City of Vancouver and the Province; this site is in {municipality}"
        outright = {"verdict": "not assessed", "fail": [], "conditional": [], "uncertain": [], "why": why}
        by_rezoning = {"verdict": "not assessed", "fail": [], "conditional": [], "uncertain": [], "why": why}
        extra_open.append({"rule_id": "coverage.municipality", "title": f"A site outside the City of Vancouver ({municipality})", "status": "uncertain",
                           "finding": f"The rule stack reads the City of Vancouver's by-laws and policies and the Province's; {municipality}'s zoning is not in it, so nothing below tests this site's zoning.",
                           "action": f"Architect: read {municipality}'s zoning by-law for the district and enter its outright FSR, height and yards; the provincial and funder rules still apply."})
    elif not tested:
        # said plainly which is missing (17 Nov 2026): the district's schedule, this CD-1's by-law, or the CD-1 number itself
        envelope_words = "so the envelope (storeys, height, floor area, yards) is the option's own figure, not a permitted one."
        if cd1:
            why = f"CD-1 ({cd1})'s by-law is not in the rules"
            title = f"CD-1 ({cd1}) is not in the rules"
            finding = (f"The site is zoned CD-1 ({cd1}), a district of its own whose limits are in its by-law and whatever its rezoning set; "
                       f"the rule stack holds no rules from that by-law, {envelope_words}")
            action = (f"Architect: read CD-1 ({cd1})'s by-law (cd1-bylaws.vancouver.ca) for its height, floor area and yards, and enter them for this option; "
                      "to have them tested, the by-law is added to the rules (in the tool: on the site card, give a key and the by-law's PDF and have the tool read it, then confirm its clauses).")
        elif is_cd1:
            why = "the site's CD-1 number is not recorded, so no CD-1 by-law in the rules can be matched to it"
            title = "A CD-1 site with no CD-1 number"
            finding = (f"The site is zoned CD-1 but its CD-1 number is not recorded, so no CD-1 by-law in the rules can be matched to it, {envelope_words}")
            action = ("Manager or architect: find the address again (the lookup records the CD-1 number from the City's zoning data) or enter "
                      "the site's cd1_bylaw_number; the rules from that by-law then apply where the stack holds them.")
        else:
            why = f"the rules have no {district} schedule"
            title = f"No {district} schedule in the rules"
            finding = f"The rule stack has no {district} district schedule, {envelope_words}"
            action = (f"Architect: read the {district} schedule for its FSR, height and yards, and whether housing is a permitted use, and enter them for this option; "
                      "to have them tested, the schedule is added to the rules (in the tool: the architect's Site schedule, read the schedule with Claude, then confirm its clauses).")
        # a district the City classes as industrial: whether homes are a permitted use at all comes before any envelope
        # (23 Nov 2026: an M-1 lot read "not assessed" beside a six-storey suggestion, which reads as "probably fine")
        cls = str(((site.get("lookup") or {}).get("zoning_record") or {}).get("zoning_classification") or "")
        if "industrial" in cls.lower():
            why += f"; the City classes {district} as {cls.lower()}, where housing may not be a permitted use"
            finding += f" The City's zoning data classes {district} as {cls.lower()}: whether housing is a permitted use there is the first question, before any building is sized."
            action = (f"Manager: ask a City planner whether housing is permitted in {district}, and by what route (a rezoning is likely), before any offer on the land. " + action)
        outright = {"verdict": "not assessed", "fail": [], "conditional": [], "uncertain": [], "why": why}
        by_rezoning = _verdict(policy_rules)
        extra_open.append({"rule_id": "coverage.district_schedule", "title": title, "status": "uncertain", "finding": finding, "action": action})
    else:
        by_rezoning = _verdict(policy_rules)
    # schedule figures typed from recollection, not read from the schedule PDF (16 Nov 2026): a rule version whose
    # source says verified false and that was tested on this site is one open item for the run, not one per rule
    unverified = [r["rule_id"] for r in results
                  if r["status"] != NA and r["layer"] == "A" and r.get("check", "").startswith("district_")
                  and (r.get("source") or {}).get("verified") is False]
    if unverified and not outside:
        why_unverified = sorted({(r.get("source") or {}).get("unverified_because") or f"entered from recollection of {written_in}" for r in results
                                 if r["rule_id"] in unverified})
        extra_open.append({"rule_id": "coverage.schedule_unverified", "title": f"District schedule figures entered unverified ({district})", "status": "uncertain",
                           "finding": f"The figures in {', '.join(unverified)} were {'; '.join(why_unverified)}, and not read from {written_in} itself; "
                                      "until they are confirmed, a pass against them is not a permission.",
                           "action": f"Architect: open {written_in} and confirm the FSR, height and yards; or have the rule confirmed against its PDF."})
    # the yards: where no district yard rule tested them, the option's setbacks are its own figures, and a reader of the
    # site plan should know that nothing checked them (15 Nov 2026, from an architect's test)
    sb = option.get("setbacks_m") or {}
    # a laneway house read under Section 11 has its own distances tested by its rule (9 Dec 2026)
    yards_tested = [r for r in results if r.get("check") in ("district_setbacks", "district_outright_laneway_house") and r["status"] != "not_applicable"]
    if not outside and not yards_tested and any(v is not None for v in sb.values()):
        extra_open.append({"rule_id": "coverage.yards", "title": f"Yards not checked: no {district} yard rule in the rules", "status": "uncertain",
                           "finding": f"The setbacks on the site plan (front {sb.get('front')}, rear {sb.get('rear')}, side {sb.get('side')}"
                                      + (f", lane {sb.get('lane')}" if sb.get("lane") is not None else "") + f" m) are the option's own figures; no rule in the stack tested them against {district}'s minimum yards."
                                      + edges_words(lot_edge_roles(site), sb),
                           "action": f"Architect: read the yard clauses in {written_in} and set the setbacks to them, or confirm the figures drawn are a relaxation to ask for."})
    # what stands on the lot, and heritage: the massing draws a clear lot; a church site or a kept building is a question
    # with a person (15 Nov 2026, from an architect's test of a West End church site)
    owner = f"{site.get('owner_type') or ''} {site.get('owner') or ''}".lower()
    keep = site.get("keep_existing_buildings")
    if keep is None:
        extra_open.append({"rule_id": "coverage.existing_buildings", "title": "What stays on the lot", "status": "uncertain",
                           "finding": "The massing stands on a clear lot; whether the existing buildings (or part of them) stay is not stated.",
                           "action": "Manager: say whether the buildings on the lot stay; if they do, the architect draws the footprint that is kept and the massing moves off it."})
    elif keep:
        # wish list piece 2 (5 Dec 2026): the kept floor counts toward the FSR and the new building stands clear of it;
        # whether the City reads it so, and the space it asks between the two, are the City's to say
        from .checks import kept_floor
        k = kept_floor(site) or {}
        # on an assembly, which lots keep their house (site.lot_plans, 9 Dec 2026), and which of them is the common house
        nc, n = int(k.get("common_count") or 0), int(k.get("count") or 0)
        role = ((" as the group's common house" if not nc or nc == n else f", {nc} of them as the group's common house")
                if k.get("kept_as") == "common_house" else "")
        plan = f"{k['plan_words'][0].upper()}{k['plan_words'][1:]}. " if k.get("plan_words") else ""
        many = n > 1
        lead = f"The {n} buildings that stay" if many else "The building that stays"
        clear = (" The new building is placed clear of its outline, " + f"{KEPT_GAP_WORDS}." if k.get("footprint_m2") else
                 " No outline of it was found, so the new building is not kept clear of it on the plan.")
        if k.get("floor_m2"):
            extra_open.append({"rule_id": "coverage.kept_building", "title": "A building kept on the lot", "status": "conditional",
                               "finding": f"{plan}{lead}{role}, {k['words']}, {'are' if many else 'is'} counted toward the floor space ratio with the new floor.{clear} "
                                          "Whether the City counts the kept floor this way (a basement, or a house kept under a heritage or a "
                                          "multiplex clause, can be read differently), and how far apart the two buildings must stand, are the City's to confirm.",
                               "action": "Architect: measure the kept building; then confirm with the City how its floor area counts and the separation between the buildings."})
        else:
            extra_open.append({"rule_id": "coverage.kept_building", "title": "A building kept on the lot", "status": "uncertain",
                               "finding": f"{plan}{f'The {n} existing buildings stay' if many else 'The existing building stays'}{role}, but {k.get('words') or 'its floor area is not known'}: the floor space ratio "
                                          f"here counts the new floor alone.{clear}",
                               "action": "Manager: enter the kept building's floor area (a survey's, or BC Assessment's); then confirm with the City how it "
                                         "counts and the separation between the buildings."})
    if "church" in owner or "parish" in owner or "congregation" in owner:
        extra_open.append({"rule_id": "coverage.heritage", "title": "Heritage register and designation", "status": "uncertain",
                           "finding": "The rules hold no heritage rule, and a church site is where the City's Heritage Register and heritage designations are most likely to apply; a listed building changes what can be demolished and how the rezoning is read.",
                           "action": "Architect: check the Vancouver Heritage Register and any heritage designation or revitalization agreement for this address."})
    # An option allowed outright that proposes no rezoning is not read against the rules written for rezonings (23 Nov
    # 2026: an outright C-2A scheme listed the Community Vision map and the family-unit minimum as open items, and the
    # command line printed "by rezoning: no"). The by-rezoning answer says it is not needed.
    from .checks import proposes_rezoning, housing_kind, HOUSING_WORDS, approval_route, ROUTE_WORDS, rezoning_approved_on
    rezoning_only = lambda r: r.get("check") in ("family_unit_share", "rezoning_policy_social_housing")
    route = approval_route(option)
    # what an owner means to do with the house that stands on the lot (30 Nov 2026, the homeowner's flow): the district's
    # limits are read as for any building; what the rules here do not hold for that intent is said, with who to ask
    intent = str(site.get("intent") or "")
    if intent in ("laneway", "both") and not outside:
        # where the district's schedule holds a rear building's clauses (RT-3 s.3.1.2.13, 9 Dec 2026) the laneway house is
        # read (laneway.read_into) and the open item says what is left to the City; elsewhere, that none of it is tested
        from .laneway import open_items as laneway_items
        extra_open.extend(laneway_items(results, site, option))
    if intent in ("convert", "both") and not outside:
        extra_open.append({"rule_id": "coverage.conversion", "title": "Converting the house: the building by-law is not read", "status": "uncertain",
                           "finding": "The house is kept and divided into homes. The zoning limits are read on the lot as for any building; what converting an existing house "
                                      "takes under the building by-law (the separations between homes, the exits, the upgrades the work triggers) is not read here.",
                           "action": "Owner: have an architect or a code consultant look at the house itself before relying on the number of homes."})
    # a cohousing group (30 Nov 2026): how the group holds the land and the homes decides what each household can
    # borrow, and no rule here reads it
    if option.get("cohousing") is True and not outside:
        from .cohousing import LEGAL_FORM_SHORT, LEGAL_FORM_WORDS
        form = str(option.get("legal_form") or "")
        if form in LEGAL_FORM_WORDS:
            # the group has said (8 Dec 2026, the cohousing walk-through: a co-op read "owned, to live in or to sell"):
            # the schedule's count is the tenure's, and what the form leaves open is said
            rental =option.get("tenure") in ("social_housing", "secured_market_rental")
            extra_open.append({"rule_id": "coverage.cohousing_tenure", "title": f"The group builds as {LEGAL_FORM_SHORT[form]}", "status": "uncertain",
                               "finding": f"The homes are read as {LEGAL_FORM_WORDS[form]}. "
                                          + ("The schedule's limits are read for the tenure chosen, " + str(option.get("tenure")).replace("_", " ") + ". " if rental else
                                             "The schedule's limits are read for any other tenure, as for a strata. ")
                                          + ("Whether the City counts a non-equity co-op as residential rental tenure, which some schedules allow more homes or floor area for, is not tested here. "
                                             if form == "co_op_non_equity" and not rental else "")
                                          + "What a lender will finance under this form, and who owns the shared spaces, no rule here reads.",
                               "action": ("Group: ask the City whether a non-equity co-op counts as rental tenure on this lot, and a lender what it will finance under the form."
                                          if form == "co_op_non_equity" and not rental else
                                          "Group: ask a lender what it will finance under this form before the households commit money.")})
        else:
            extra_open.append({"rule_id": "coverage.cohousing_tenure", "title": "How the group holds the land and the homes", "status": "uncertain",
                               "finding": "The homes are read as cohousing. Whether the group builds as a strata, a co-operative or a company with shares is not stated, and no rule here reads it: "
                                          "it decides the mortgage each household can get and who owns the shared spaces.",
                               "action": "Group: settle the legal form before the households commit money, and ask a lender what it will finance under that form."})
    # the lots of an assembly are separate parcels (29 Nov 2026): what is read across them holds once they are one
    asm = site.get("assembly") if isinstance(site.get("assembly"), dict) else None
    if asm and not outside:
        n_lots = len(asm.get("lots") or [])
        extra_open.append({"rule_id": "coverage.assembly", "title": f"An assembly of {n_lots} lots, not yet one parcel", "status": "uncertain",
                           "finding": f"The site is {n_lots} separate lots read as one: the floor area, the yards and the envelope here cross the lot lines between them, "
                                      "which holds only once the lots are consolidated or the City agrees to read them as one site. Whether every owner will sell is not known to this screen.",
                           "action": "Developer: confirm site control of every lot, then ask how the lots are consolidated and when."})
        if not asm.get("one_district") and not tested_district(site):
            named = ", ".join(sorted({str(d or "none found") for d in asm.get("districts") or []}))
            extra_open.append({"rule_id": "coverage.assembly_districts", "title": "The assembled lots are in different districts", "status": "uncertain",
                               "finding": f"The lots are zoned {named}. No one schedule covers the assembly, so its floor area, height and yards are not tested.",
                               "action": "Developer or architect: choose one district to test across the assembly (a rezoning), or run each lot by itself as zoned."})
    # a district tested in place of the zoning in force: the option is designed to a schedule the lot does not have, so
    # it is not allowed outright as zoned (8 Dec 2026, Kai: "Outright would not be allowed because R1-1 is different from
    # RT-3"; it read "not assessed"), and the tested schedule's limits join what a rezoning is read against
    tested_d = tested_district(site)
    testing = bool(tested_d and tested and not outside)
    if testing:
        zoned = in_force_district_of(site)
        outright = {"verdict": "no", "fail": [], "conditional": [], "uncertain": [], "tested": tested_d, "in_force": zoned,
                    "why": (f"the lot is zoned {zoned}; this option is designed to {tested_d}'s schedule, which only a rezoning gives the lot"
                            if zoned else f"this option is designed to {tested_d}'s schedule, which the lot does not have; only a rezoning gives it")}
        by_rezoning = _verdict(policy_rules + outright_rules)
        by_rezoning["why"] = f"read against {tested_d}'s schedule as if Council had rezoned the lot to it; whether the City would support that rezoning is not tested"
        extra_open.append({"rule_id": "coverage.tested_district", "title": f"A rezoning to {tested_d} is tested, not in force", "status": "uncertain",
                           "finding": f"The lot is zoned {zoned}. This run reads {tested_d}'s floor area, height, yards and uses as if Council had rezoned the lot to it. "
                                      "Nothing here says the City would support that rezoning, and a site-specific CD-1 is negotiated, not chosen from a list.",
                           "action": f"Developer: ask whether a rezoning to {tested_d} is supportable on this lot, and under which policy, before relying on these figures."})
    no_rezoning_needed = not testing and not outside and tested and outright["verdict"] in ("yes", "yes, with conditions") and not proposes_rezoning(option)
    if testing:
        pass
    elif no_rezoning_needed:
        # within the Director's discretion is not "allowed outright" (25 Nov 2026, two reviewers: "Outright: No" stood
        # beside "the option is allowed outright")
        discretion = any(by_discretion(r) for r in outright_rules)
        by_rezoning = {"verdict": "not needed", "fail": [], "conditional": [], "uncertain": [],
                       "why": ("the option proposes no rezoning and needs none: it is within what the schedule lets the Director of Planning allow, "
                               "a discretionary approval with the development permit" if discretion
                               else "the option is allowed outright and proposes no rezoning")}
    elif not outside and proposes_rezoning(option) and rezoning_approved_on(option):
        # a rezoning Council has approved is answered, not asked again (25 Nov 2026, the funder-side reader): the rules
        # written for a rezoning application are not read as open items; what the permit still asks (trees) stays
        no_rezoning_needed = True
        by_rezoning = {"verdict": "approved", "fail": [], "conditional": [], "uncertain": [],
                       "why": f"Council approved the rezoning ({option.get('rezoning_path')}) on {rezoning_approved_on(option)}; it sets the limits now"}
    elif route in ("development_permit", "outright") and not outside and outright["verdict"] == "no":
        # the option says a permit, but it exceeds what the schedule allows outright: a permit cannot approve that
        # (24 Nov 2026: "rezoning is required (none)" stood beside "By rezoning: not needed")
        no_rezoning_needed = True
        by_rezoning = {"verdict": "needed", "fail": [], "conditional": [], "uncertain": [],
                       "why": f"the option is to go by {ROUTE_WORDS[route]}, but it exceeds what the schedule allows outright, which a permit cannot approve: "
                              "it needs a rezoning or a smaller building"}
    elif route in ("development_permit", "outright") and not outside:
        # a person said the option goes by permit (a site already rezoned to its CD-1, a building under an official
        # development plan): there is no rezoning to answer for, whatever the rules could test of the district
        no_rezoning_needed = True
        by_rezoning = {"verdict": "not needed", "fail": [], "conditional": [], "uncertain": [],
                       "why": f"the option is approved by {ROUTE_WORDS[route]}, not by a rezoning"}
    allowed = {"outright": outright, "by_rezoning": by_rezoning, "rezoning_path": option.get("rezoning_path"), "approval_route": route}
    allowed["routes"] = routes(allowed, outright_rules)

    # Question 2: does it fit the funders? Layer E rules the option targets.
    # a co-op's option that names no program is read against Build Canada Homes (ffm/coop.py TARGET_DEFAULT)
    targets = set(option.get("target_programs") or (TARGET_DEFAULT if coop_focus(option) else []))
    e = [r for r in results if r["layer"] == "E" and (not targets or r["rule_id"] in targets)]
    funded = _verdict(e)
    funded.update(funders_words(funded, e))
    # Supportive, transitional and shelter housing: the programs in the stack are not written for it, so the answer is
    # "not assessed" with the reason and one open item for the manager, never a pass by default (23 Nov 2026).
    kind = housing_kind(option)
    # The programs the rules list without testing them (check program_match): the ones written for this option's kind of
    # housing are named in answer 2 with whether each is taking proposals, whatever the option targets. A match is a
    # door to knock on, never a verdict; "if" is a match that waits on one answer (Indigenous-led? leaving violence?).
    listed = [r for r in results if r["layer"] == "E" and r.get("check") == "program_match"]
    matches = []
    for r in listed:
        v = r.get("values") or {}
        if v.get("match") in (True, "if"):
            note = (v.get("intake") or {}).get("note") or ""
            matches.append({"rule_id": r["rule_id"], "program": program_name(r), "if": v.get("asks") or [], "open": (v.get("intake") or {}).get("open"),
                            "intake": note[4:] if note.startswith("its ") else note, "enters": v.get("how_a_project_enters"), "differs": v.get("differs"),
                            "ended": bool(v.get("ended")), "what": v.get("what"), "funds": v.get("funds")})
    funded["matches"] = matches
    # an option that asks for no public funding (29 Nov 2026, a market developer or a homeowner): the funders' criteria
    # are not this option's to meet, so answer 2 says so and none of them is an open item
    not_sought = option.get("public_funding") is False
    # a program that has ended (Rapid Response to Homelessness: all its homes are built) is listed in the ledger, not named as a door
    sure = [m["program"] for m in matches if not m["if"] and not m["ended"]]
    maybe = [m["program"] for m in matches if m["if"] and not m["ended"]]
    tested_e = [r for r in e if r["status"] in (PASS, COND, UNSURE, FAIL)]
    strata = for_a_strata(option) and not not_sought
    if not_sought:
        funded.update({"verdict": "not assessed", "fail": [], "conditional": [], "uncertain": [], "not_sought": True,
                       "words": "Not sought: the option asks for no public funding, so no program's criteria are read against it",
                       "why": "the option asks for no public funding"})
    elif strata:
        funded.update({"verdict": "not assessed", "fail": [], "conditional": [], "uncertain": [], "strata": True,
                       "words": f"{STRATA_WORD}: the programs that fund a co-op's homes are for homes a co-operative or a non-profit holds, "
                                "and in a strata each household owns its home",
                       "why": "the group builds as a strata"})
    elif kind != "independent" and not tested_e:
        what = HOUSING_WORDS[kind]
        named = sure or maybe
        funded.update({"verdict": "not assessed",
                       "words": (f"Not assessed: the rules list {len(named)} program{'s' if len(named) != 1 else ''} for {what} ({_and(named)}) and test none of their criteria" if named
                                 else f"Not assessed: the rules hold no funding program for {what}"),
                       "why": f"the option is {what}; the Community Housing Fund and BC Builds, whose criteria the rules test, are written for independent rental"})
        closed = [m["program"] for m in matches if m["open"] is False and not m["ended"]]
        extra_open.append({"rule_id": "coverage.funders", "title": (f"Programs for {what}: listed, not tested" if named else f"No funding program for {what} in the rules"), "status": "uncertain",
                           "finding": (f"The option is {what}. The rules list {_and(named)} as written for it, each from its program page, and test none of their criteria"
                                       + (f"; {_and(closed)} {'has' if len(closed) == 1 else 'have'} no intake open" if closed else "") + "." if named
                                       else f"The option is {what}; the programs whose criteria the rules test are written for independent rental."),
                           "action": (f"Manager: ask BC Housing's development staff which of these is taking proposals for {what} and how a project enters it, and settle who funds its operation (staffing and support) before the capital."
                                      if named else f"Manager: ask BC Housing which program is open for {what}, and settle who funds its operation before the capital.")})
    # Parts of the building that run on staffing beside independent homes (24 Nov 2026: Glen Drive's 25 supportive homes
    # and 80-bed shelter): the funders answer tests the independent homes' programs only, and says so.
    from .checks import housing_parts
    parts = housing_parts(option)
    staffed = {k: c for k, c in parts.items() if k != "independent"}
    said = ""
    if kind == "independent" and staffed:
        said = _and([f"{c} {'shelter beds' if k == 'shelter' else HOUSING_WORDS[k] + ' homes'}" for k, c in staffed.items()])
        extra_open.append({"rule_id": "coverage.funders_parts", "title": "Parts of the building the funders answer does not test", "status": "uncertain",
                           "finding": f"The building has {said} beside its independent homes. The funders answer tests the programs written for independent rental; "
                                      f"the programs for the rest are listed in answer 2 and not tested, and those parts run on staffing and an operating agreement of their own.",
                           "action": f"Manager: settle who funds and operates the {said} (BC Housing's development staff for the programs, the operator for the staffing), "
                                     "and enter their staffing and subsidy in the option's operating figures."})
    # Who runs the building (23 Nov 2026: a funder-side reader asks it first, and no memo said): an open item where the
    # housing runs on its operator (supportive, transitional, a shelter) and none is named; and, where the operator is
    # not the proponent, the agreement between them until the land tenure is chosen.
    from .checks import operator_of
    # the operator the option names, the signing organization, or one in the proponent line (25 Nov 2026)
    operator, proponent = operator_of(option), str(option.get("proponent") or "").strip()
    if (kind != "independent" or staffed) and not operator:
        extra_open.append({"rule_id": "coverage.operator", "title": "Who operates the homes", "status": "uncertain",
                           "finding": f"The option {'is ' + HOUSING_WORDS[kind] if kind != 'independent' else 'has ' + said} and names no operator; the operator's experience with the people housed, its staffing and its budget are what a funder reads first.",
                           "action": "Manager: name the operator, and get its operating budget (rents, staffing, the subsidy it needs) into the option's operating figures."})
    elif operator and proponent and operator.lower() != proponent.lower() and not str(option.get("land_tenure") or "").strip():
        extra_open.append({"rule_id": "coverage.operator_agreement", "title": "The agreement between the owner and the operator", "status": "uncertain",
                           "finding": f"The proponent is {proponent} and the homes are operated by {operator}; how the operator holds the homes (a lease, an air-space parcel, an operating agreement) is not stated.",
                           "action": "Manager, with both boards: settle who owns the homes at completion and the instrument between owner and operator, then choose how the land is held; a funder takes its security against it."})
    # The operator's lane (24 Nov 2026, the second panel's operator: "open items never name the operator"). What only the
    # operator settles: the operating figures signed as theirs, an operating subsidy confirmed and its term, and the
    # staffing a supportive, transitional or shelter part runs on. Read from the option alone, so the memo, the page and
    # the paper carry the same items.
    extra_open += operator_items(option, kind, staffed)
    # what the answer covers, said with it: which programs' criteria were tested, and which are only listed
    tested_names = [program_name(r) for r in e if r.get("check") != "program_match" and r["status"] != INFO]
    # a co-operative's funding (8 Dec 2026, ffm/coop.py): the answer names the co-op programs and nothing else; the ones
    # the option does not target are listed with whether each takes co-ops, as doors to knock on
    coop = coop_focus(option) and not not_sought
    if strata:
        names = [program_name(r) for r in results if r["layer"] == "E" and coop_in_focus(r["rule_id"]) and r.get("elsewhere") == "focus"]
        funded.update({"focus": "cooperative", "form": "strata", "coop_programs": [], "set_aside": names})
        funded["scope"] = ("Read for a cohousing group that builds as a strata. "
                           + (f"The programs that fund a co-op's homes ({_and(names)}) are for homes a co-operative or a non-profit holds, as their pages describe them; "
                              if names else "The programs that fund a co-op's homes are for homes a co-operative or a non-profit holds; ")
                           + "in a strata each household owns its home and may sell it, so none is read against this option. "
                           "A co-op form, chosen at 02, has them read. A program not in the rules may fit a strata.")
    elif coop:
        taken = {x["rule_id"] for x in e}
        ours = [r for r in results if r["layer"] == "E" and coop_in_focus(r["rule_id"]) and r["status"] != NA]
        others = [program_name(r) for r in ours if r["rule_id"] not in taken]
        funded["focus"] = "cooperative"
        funded["coop_programs"] = [{"rule_id": r["rule_id"], "program": program_name(r), "status": r["status"], "targeted": r["rule_id"] in taken,
                                    "why": COOP_PROGRAMS[r["rule_id"]], "finding": r.get("finding") or "", "intake": (r.get("values") or {}).get("intake"),
                                    "source": r.get("source") or {}} for r in sorted(ours, key=lambda r: r["rule_id"] not in taken)]
        funded["scope"] = ("Read for a housing co-operative: only the programs that fund a co-op's homes. "
                           + (f"This screen reads {_and(tested_names)}{' against what it publishes' if len(tested_names) == 1 else ', each against what it publishes'}." if tested_names else "No co-op program is targeted.")
                           + (f" Also open to co-ops, not targeted: {_and(others)}." if others else "")
                           + " A program not in the rules may fit as well.")
    elif not_sought:
        funded["scope"] = "No public funding is sought, so this screen reads no program's criteria against the option; the programs stay listed in the ledger."
    else:
        funded["scope"] = ((f"This screen tests the criteria of {_and(tested_names)}." if tested_names else "This screen tests no program's criteria for this option.")
                           + (f" Also written for this housing, listed and not tested: {_and(sure)}." if sure else "")
                           + (f" Would be, depending on an answer not given: {_and(maybe)}." if maybe else "")
                           + " A program not in the rules may fit as well.")

    # Question 3: what is still unsure, and who resolves it?
    # An outright limit the option exceeds is answered by the rezoning path (answer 1 says the rezoning is required), so
    # that fail is not an open item when a path is stated; an outright check that could not be read (a height not
    # entered) still is.
    unsure = extra_open + [
        {"rule_id": r["rule_id"], "title": r["title"], "status": r["status"], "finding": r["finding"], "action": r["action"]}
        for r in results if r["status"] in (UNSURE, COND, FAIL) and not answered_by_rezoning(r, option)
        and not (no_rezoning_needed and rezoning_only(r))
        # a program the option does not target is not an open item of the option (23 Nov 2026: BC Builds listed as a
        # fail on an option that targeted the Community Housing Fund alone)
        and not (r["layer"] == "E" and targets and r["rule_id"] not in targets)
        and not (r["layer"] == "E" and not_sought)
    ]
    if not_sought:
        unsure = [u for u in unsure if u["rule_id"] not in ("coverage.funders", "coverage.funders_parts")]
    # What is already decided on the site (26 Nov 2026; the 25 Nov panel: "an enacted rezoning, a permit, a land
    # agreement have no place, so approved schemes read as proposals"): each said with its date, and a development permit
    # issued settles what the permit decides, so those items leave the open list
    from .checks import permit_issued_on, land_signed_on
    decided = []
    if rezoning_approved_on(option) and proposes_rezoning(option):
        decided.append({"what": "rezoning", "on": rezoning_approved_on(option), "words": f"Council approved the rezoning ({option.get('rezoning_path')}) on {rezoning_approved_on(option)}"})
    if permit_issued_on(option):
        decided.append({"what": "permit", "on": permit_issued_on(option), "words": f"The development permit was issued on {permit_issued_on(option)}; it settled the yards, the trees and what stays on the lot"})
        unsure = [u for u in unsure if u["rule_id"] not in PERMIT_SETTLES]
    if land_signed_on(option):
        tenure = {"owned": "ownership", "lease_60_plus": "a lease of 60 years or more at a nominal rent", "lease_shorter": "a shorter lease",
                  "air_space_parcel": "an air-space parcel or strata lot"}.get(str(option.get("land_tenure") or ""), "the land agreement")
        decided.append({"what": "land", "on": land_signed_on(option), "words": f"The land is held by {tenure}, signed on {land_signed_on(option)}"})
    # who to ask, by organisation and role (23 Nov 2026: every item named "Manager" or "Architect" and nobody outside
    # the project). The role is the kind of person who settles the item; no name or phone number is invented.
    group = option.get("cohousing") is True
    for u in unsure:
        check = next((r.get("check") for r in results if r["rule_id"] == u["rule_id"]), None)
        # who must be hired, and who answers (5 Dec 2026, the wish list's piece 6), read before "Ask:" is added
        u["hire"] = hire_for(u["rule_id"], check, u.get("action"))
        if group:
            u["action"] = for_the_group(u.get("action"))
        who = contact_for(u["rule_id"], check)
        u["answered_by"] = answered_by(who)
        if who:
            u["contact"] = who
            u["action"] = (u["action"].rstrip() + (" " if u["action"] else "") + f"Ask: {who}.").strip()
    return {"counts": counts, "answers": {"allowed": allowed, "funded": funded, "unsure": unsure, "decided": decided,
                                          "by_hire": hire_groups(unsure), "staff_said": staff_said(site or {})}}


# what an issued development permit settles, so its items leave the open list (26 Nov 2026)
PERMIT_SETTLES = ("cov.trees.replacement", "coverage.yards", "coverage.heritage", "coverage.existing_buildings", "coverage.kept_building")

# how far the new building stands from a kept one on the plan (massing.KEPT_GAP_M), in the open item's words
KEPT_GAP_WORDS = "at least 3 m from it all round (a placeholder until the City says the separation)"


CONTACTS = {      # by coverage item or check: the organisation and the role that settles it
    "coverage.district_schedule": "the City of Vancouver's Development and Building Services Centre, an enquiry officer or the district's planner",
    "coverage.schedule_unverified": "the City of Vancouver's Development and Building Services Centre, for the consolidated by-law",
    "coverage.yards": "the City of Vancouver's Development and Building Services Centre, a project facilitator",
    "coverage.municipality": "the municipality's planning department",
    "coverage.heritage": "the City of Vancouver's heritage planners (the Heritage Register and designations)",
    "coverage.funders": "BC Housing, a development manager in Development and Asset Strategies",
    "coverage.operator": "the operating society's executive director and board",
    "coverage.operator_agreement": "the two societies' boards and their lawyers; then BC Housing's development manager for the security it takes",
    "coverage.existing_buildings": "the land owner, then the architect",
    "coverage.kept_building": "the City of Vancouver's Development and Building Services Centre, an enquiry officer",
    "coverage.cohousing_tenure": "a lawyer who works with cohousing groups or housing co-operatives, and the lender the group means to use",
    "bch_coop_fit": "Build Canada Homes' Partnerships team, through the BCH Portal",
    "coverage.laneway": "the City of Vancouver's Development and Building Services Centre, an enquiry officer",
    "coverage.conversion": "an architect or a building code consultant; then the City of Vancouver's building review staff",
    "coverage.assembly": "a BC land surveyor for the consolidation, and the City of Vancouver's Development and Building Services Centre for how the lots are read until then",
    "coverage.assembly_districts": "the City of Vancouver's rezoning centre, a rezoning planner (a pre-application enquiry)",
    "coverage.tested_district": "the City of Vancouver's rezoning centre, a rezoning planner (a pre-application enquiry)",
    "district_setbacks": "the City of Vancouver's Development and Building Services Centre, a project facilitator",
    "district_outright_fsr": "the City of Vancouver's planning staff for the district (a pre-application enquiry)",
    "district_outright_height": "the City of Vancouver's planning staff for the district (a pre-application enquiry)",
    "district_outright_use": "the City of Vancouver's Development and Building Services Centre, an enquiry officer (which use the building is)",
    "rezoning_policy_social_housing": "the City of Vancouver's rezoning centre, a rezoning planner (a pre-application enquiry)",
    "family_unit_share": "the City of Vancouver's rezoning centre, the rezoning planner on the file",
    "toa_status": "the City of Vancouver's planning staff, or the Province's transit-oriented areas map",
    "tower_guidelines": "the City of Vancouver's urban design staff, at the pre-application enquiry",
    "tree_replacement": "a certified arborist, then the City staff who review trees with the development permit",
    "social_housing_definition": "the City of Vancouver's housing policy staff, who draft the Housing Agreement",
    "chf_fit": "BC Housing, a development manager in Development and Asset Strategies",
    "bc_builds_fit": "BC Builds, through the address on each Property Opportunity Notice",
    "ssmuh_minimum_units": "the City of Vancouver's Development and Building Services Centre",
    "below_market_rental_policy": "the City of Vancouver's rezoning centre, a rezoning planner",
}


# who an action is addressed to, at its start: "Manager and architect: …", "Developer: …" (memo/lanes.js WHO is the twin)
_ADDRESSEE = re.compile(r"^(Development manager|Manager and owner|Manager and architect|Manager or architect|Manager|Developer|Owner|Proponent|The group|Group)\b(?: \([^)]*\))?:\s*")
_ROLE_WORDS = re.compile(r"\b[Tt]he (?:development manager|manager)\b")


def for_the_group(action: str | None) -> str:
    """An open item's action addressed to a cohousing group (8 Dec 2026, the cohousing walk-through: "Development
    manager", "Developer", "Manager: state the below-market share", people a group of households does not have; the
    group is all of them). A manager, a developer, an owner or a proponent at the start becomes "Group", a joint action
    keeps its second person ("Group and architect"), an action with no one named is the group's, and "the manager"
    inside it is "the group" (a developer named inside one may be a partner the group hires, so it stays). The
    architect, the City, a funder or an operator stay as they are. Pure."""
    a = (action or "").strip()
    if not a:
        return a
    m = _ADDRESSEE.match(a)
    if m:
        who, rest = m.group(1), a[m.end():]
        joint = re.match(r"Manager (and|or) (owner|architect)", who)
        lead = "Group" if not joint or joint.group(2) == "owner" else f"Group {joint.group(1)} architect"
    elif re.match(r"^(Architect|Operator|Planner|City|Funder|Both)\b(?: \([^)]*\))?:", a):
        return _ROLE_WORDS.sub("the group", a)
    else:
        lead, rest = "Group", a
    return f"{lead}: {_ROLE_WORDS.sub('the group', rest)}"


def contact_for(rule_id: str, check: str | None) -> str | None:
    """The organisation and role to ask about an open item, from its coverage id or its rule's check; None where the
    item is the project's own to settle. Pure."""
    return CONTACTS.get(rule_id) or CONTACTS.get(check or "")


# ---- the City hand-off (5 Dec 2026, the wish list's piece 6: "a pre-application enquiry sheet for the City, what staff
# said recorded and dated against the assumption it replaces, and open items grouped by who must be hired")

HIRES = {         # by coverage item or check: the trade a person hires to settle it, where it is not the architect
    "coverage.assembly": "a BC land surveyor",
    "coverage.conversion": "an architect or a building code consultant",
    "coverage.cohousing_tenure": "a lawyer who works with cohousing groups or housing co-operatives",
    "coverage.operator_agreement": "a lawyer for each society",
    "tree_replacement": "a certified arborist",
}
ARCHITECT = "an architect"
_ARCHITECT_ACTS = re.compile(r"^Architect\b", re.I)
_CITY_WORDS = ("City of Vancouver", "municipality's planning", "City staff")
_FUNDER_WORDS = ("BC Housing", "BC Builds", "CMHC", "Build Canada Homes")
HIRE_GROUP_WORDS = {"city": "No one to hire: City staff answer it", "funder": "No one to hire: the funder answers it",
                    "own": "No one to hire: yours to settle"}


def hire_for(rule_id: str | None, check: str | None, action: str | None) -> str | None:
    """Who must be hired to settle an open item: the trade HIRES names for it, else an architect where the action is the
    architect's; None where no one is hired (the City, a funder or the project itself settles it). Pure."""
    return HIRES.get(rule_id or "") or HIRES.get(check or "") or (ARCHITECT if _ARCHITECT_ACTS.match(action or "") else None)


def answered_by(contact: str | None) -> str | None:
    """'city' where the item's contact is a municipality's staff, 'funder' where it is a funder's, else None. Pure."""
    c = contact or ""
    if any(w in c for w in _CITY_WORDS):
        return "city"
    if any(w in c for w in _FUNDER_WORDS):
        return "funder"
    return None


def hire_groups(items: list[dict]) -> list[dict[str, Any]]:
    """The open items grouped by who must be hired: each trade in the order it first comes, then the items no one is
    hired for, by who answers them (the City, a funder, the project). [{kind: hire|city|funder|own, who, items:
    [{rule_id, title}]}]. An item that needs a trade and the City sits with the trade; the enquiry sheet still asks the
    City (`answered_by`). Pure."""
    groups: dict[str, dict[str, Any]] = {}
    for u in items:
        hire = u.get("hire")
        kind = "hire" if hire else (u.get("answered_by") or "own")
        key = f"hire:{hire}" if hire else kind
        g = groups.setdefault(key, {"kind": kind, "who": hire or HIRE_GROUP_WORDS[kind], "items": []})
        g["items"].append({"rule_id": u.get("rule_id"), "title": u.get("title")})
    rank = {"hire": 0, "city": 1, "funder": 2, "own": 3}
    return sorted(groups.values(), key=lambda g: rank[g["kind"]])      # stable: the trades keep their first-come order


STAFF_ROLES = {   # City staff by role, never by name (Kai, 5 Dec 2026)
    "enquiry_officer": "an enquiry officer at the Development and Building Services Centre",
    "project_facilitator": "a project facilitator",
    "rezoning_planner": "a rezoning planner",
    "area_planner": "the area's planner",
    "heritage_planner": "a heritage planner",
    "engineering": "engineering services staff",
    "other": "City staff, role not recorded",
}
STAFF_READS = {   # the site answers City staff can give, and the checks that read each
    "in_former_community_vision_area": ("rezoning_policy_social_housing",),
    "in_transit_oriented_area": ("toa_status", "ssmuh_minimum_units"),
    "toa_tier": ("toa_status",),
    "area_plan": ("family_unit_share",),
    "odp_sub_area": ("district_outright_fsr", "district_outright_height"),
    "builds_to_lot_lines": (),
    "front_street": ("district_setbacks",),
    "context.lane_behind": ("district_setbacks",),
}


def _at(d: dict, path: str) -> Any:
    for k in path.split("."):
        if not isinstance(d, dict):
            return None
        d = d.get(k)
    return d


def _same_value(a: Any, b: Any) -> bool:
    if isinstance(a, bool) or isinstance(b, bool):
        return a is b
    try:
        return float(a) == float(b)
    except (TypeError, ValueError):
        return str(a if a is not None else "").strip().lower() == str(b if b is not None else "").strip().lower()


def staff_said(site: dict) -> list[dict[str, Any]]:
    """What City staff said about the site's questions, recorded by a person against the answer it replaced (5 Dec
    2026, the wish list's piece 6; Kai: the answer replaces the value, and staff are recorded by role, not by name).
    `site.staff_said` {field: {value, said, role, on, words?}}: `said` is the answer in the page's words ("In a
    transit-oriented area: yes"), `role` a key of STAFF_ROLES, `on` the date staff said it, `words` theirs, if kept.

    Each comes back as {field, value, said, role, role_words, on, words, current, line}: `current` is whether the field
    still holds the value staff gave (an answer changed since is not cited), and `line` the memo's sentence, "City staff
    said in a transit-oriented area: yes, 4 Dec 2026 (a rezoning planner)". A field not in STAFF_READS is left out. Pure."""
    out = []
    for key, rec in sorted((site.get("staff_said") or {}).items()):
        if key not in STAFF_READS or not isinstance(rec, dict) or rec.get("value") is None:
            continue
        role = str(rec.get("role") or "") if str(rec.get("role") or "") in STAFF_ROLES else "other"
        try:
            on = date.fromisoformat(str(rec.get("on") or "")[:10])
        except ValueError:
            on = None
        said = (str(rec.get("said") or "").strip()[:200] or f"{key}: {rec.get('value')}").rstrip(".")
        words = str(rec.get("words") or "").strip()[:300]
        when = f"{on.day} {on.strftime('%b')} {on.year}" if on else "date not recorded"
        line = f"City staff said {said[:1].lower() + said[1:]}, {when} ({STAFF_ROLES[role]})" + (f": “{words}”" if words else "")
        out.append({"field": key, "value": rec.get("value"), "said": said, "role": role, "role_words": STAFF_ROLES[role],
                    "on": on.isoformat() if on else None, "words": words or None,
                    "current": _same_value(_at(site, key), rec.get("value")), "line": line})
    return out


def sentence(line: str) -> str:
    """A line ended as a sentence: a full stop, unless it already ends in one or in a closing quote. Pure."""
    s = (line or "").rstrip()
    return s if s.endswith((".", "”", "?", "!")) else s + "."


def cite_staff(results: list[dict], site: dict) -> None:
    """Each finding that reads a field City staff answered says so, with the date: the source of the value it read
    (the answer itself is already the field's, so the check read it). A rule the answer makes not applicable is cited
    too (staff said the lot is outside a transit-oriented area: that is why the minimum does not apply); a rule written
    for another district or date is not. In place."""
    said = [s for s in staff_said(site) if s["current"]]
    for s in said:
        for r in results:
            if r.get("check") in STAFF_READS[s["field"]] and not r.get("elsewhere"):
                r.setdefault("staff_said", []).append(s["line"])
                r["finding"] = sentence(r.get("finding") or "") + f" Read with what {sentence(s['line'])}"


def program_name(r: dict) -> str:
    """A funding rule's program as a sentence names it: "the Community Housing Fund", "BC Builds", "the CMHC Affordable
    Housing Fund" (the rule title before its colon, less "BC Housing" and a parenthesis)."""
    name = str(r.get("title") or r.get("rule_id") or "").split(":")[0]
    name = re.sub(r"\s*\(.*?\)\s*", " ", name).strip()
    name = re.sub(r"^BC Housing\s+", "", name)
    return f"the {name}" if name.lower().endswith(("fund", "program", "programme", "initiative")) else name


def _possessive(name: str) -> str:
    return name + ("'" if name.endswith("s") else "'s")


def _and(names: list[str]) -> str:
    return names[0] if len(names) == 1 else ", ".join(names[:-1]) + " and " + names[-1]


def funders_words(funded: dict, e: list[dict]) -> dict[str, Any]:
    """Answer 2 in words, and whether each program it targets is taking proposals (20 Nov 2026: the funder-ready
    what-if read "fits the funders: yes" while the Community Housing Fund's 2025 call had been cancelled).

    `words`: the verdict as criteria met or not ("Meets the criteria of the Community Housing Fund and BC Builds"), no
    full stop; the key `verdict` (yes / yes, with conditions / not yet confirmed / no) is unchanged.
    `intake`: one entry per targeted program whose rule records its intake, [{rule_id, program, open (true, false or
    null), note ("the Community Housing Fund's 2025 call was cancelled in February 2026, so no intake is open now"),
    more (what the record adds, or null), status (the record as written)}]. A closed intake is said beside the
    verdict; it does not change it."""
    from .checks import program_intake
    tested = [r for r in e if r["status"] in (PASS, COND, UNSURE, FAIL)]
    names = {r["rule_id"]: program_name(r) for r in e}
    of = lambda st: [names[r["rule_id"]] for r in tested if r["status"] in st]
    v = funded["verdict"]
    if not tested:
        words = "No program the option targets has criteria the rules test" if e else "The option targets no program in the rules"
    elif v == "no":
        words = f"Does not pass this screen's eligibility checks for {_and(of((FAIL,)))}"
    elif v == "not yet confirmed":
        words = f"Whether it passes this screen's eligibility checks for {_and(of((UNSURE,)))} is not yet confirmed"
    elif v == "yes, with conditions":
        words = f"Passes this screen's eligibility checks for {_and(of((PASS, COND)))}, with conditions"
    else:
        words = f"Passes this screen's eligibility checks for {_and(of((PASS,)))}"
    # two programs are two separate tests: said so, so "A and B" is not read as one stack of money (23 Nov 2026)
    if len(tested) > 1 and v != "not yet confirmed":
        words += ", each read on its own"
    intake = []
    for r in e:
        vals = r.get("values") or {}
        x = vals.get("intake")
        rec = x if isinstance(x, dict) else program_intake(x if isinstance(x, str) else vals.get("status"))
        if not rec:
            continue
        name = names[r["rule_id"]]
        note = rec["note"]
        if note.startswith("its "):
            note = f"{_possessive(name)} {note[4:]}"
        elif note.startswith("intake"):
            note = f"{_possessive(name)} {note}"
        else:
            note = f"{name}: {note}"
        intake.append({"rule_id": r["rule_id"], "program": name, "open": rec["open"], "note": note, "more": rec.get("more"), "status": rec["status"]})
    return {"words": words, "intake": intake}


def by_discretion(r: dict) -> bool:
    """An outright limit the option exceeds within what the Director of Planning may allow: conditional, with the
    discretionary figure in its values (checks.district_outright_fsr / _height)."""
    v = r.get("values") or {}
    return r.get("status") == COND and ("max_fsr_discretionary" in v or "max_height_m_variance" in v or v.get("conditional_use") is True)


ROUTE_LABELS = {"outright": "Outright", "discretion": "By the Director's discretion", "rezoning": "By rezoning"}


def routes(allowed: dict, outright_rules: list[dict]) -> dict[str, dict]:
    """Answer 1 as three verdicts (25 Nov 2026, the second panel: "Outright" was printed over the Director's
    discretion): outright, the district's limits as written; by the Director's discretion, the increases the schedule
    lets the Director of Planning allow, never assumed; by rezoning, as `by_rezoning`. Each {label, verdict, why, rules}.
    The keys `outright` and `by_rezoning` are unchanged; this reads them. Pure."""
    o, bz = allowed["outright"], allowed["by_rezoning"]
    tested = [r for r in outright_rules if r.get("status") != NA]
    disc = [r for r in tested if by_discretion(r)]
    others = [r for r in tested if r not in disc]
    rest = _verdict(others)["verdict"]
    if o.get("tested"):
        # designed to another district's schedule: not outright as zoned, and no discretion reaches it (the Director of
        # Planning relaxes a schedule's own limits; another district's are Council's to give by rezoning)
        zoned = o.get("in_force") or "the zoning in force"
        out = {"verdict": "no", "why": o.get("why")}
        dsc = {"verdict": "no", "why": f"the Director of Planning may relax {zoned}'s limits, not give the lot {o['tested']}'s: that takes a rezoning"}
    elif o["verdict"] == "not assessed":
        out = {"verdict": "not assessed", "why": o.get("why")}
        dsc = {"verdict": "not assessed", "why": o.get("why")}
    elif disc:
        uses_only = all((r.get("values") or {}).get("conditional_use") for r in disc)
        limits = [r for r in disc if not (r.get("values") or {}).get("conditional_use")]
        out = {"verdict": "no", "why": ("the building is a conditional approval use in this district" if uses_only else
                                        "over the schedule's outright limits" + (", and a conditional approval use" if len(limits) < len(disc) else ""))}
        if rest == "no":
            dsc = {"verdict": "no", "why": "another limit is exceeded beyond what the Director may allow"}
        elif rest == "not yet confirmed":
            dsc = {"verdict": "not yet confirmed", "why": "another limit is not yet confirmed"}
        else:
            dsc = {"verdict": "possible", "why": "within what the Director of Planning may allow; a discretionary approval, never assumed"}
    else:
        out = {"verdict": o["verdict"], "why": o.get("why")}
        if o["verdict"] in ("yes", "yes, with conditions"):
            dsc = {"verdict": "not needed", "why": "within the outright limits"}
        elif o["verdict"] == "no":
            over = any("max_fsr_discretionary" in (r.get("values") or {}) or "max_height_m_variance" in (r.get("values") or {}) for r in others if r.get("status") == FAIL)
            dsc = ({"verdict": "no", "why": "over what the Director may allow too"} if over
                   else {"verdict": "none in the schedule", "why": "the schedule gives the Director no increase for this"})
        else:
            dsc = {"verdict": o["verdict"], "why": "the outright limits are not yet confirmed"}
    rz = {"verdict": bz["verdict"], "why": bz.get("why")}
    # an option the rules allow outright needs no rezoning to be built, unless it names rezoning as its route (26 Nov
    # 2026, the second critique and an architect's session: Glen Drive and Expo's 12 storeys read "Outright: yes" beside
    # "By rezoning: not yet confirmed", from a path the option states but does not need); the page's answer 1 agrees
    if out["verdict"] in ("yes", "yes, with conditions") and allowed.get("approval_route") != "rezoning" and bz["verdict"] not in ("approved", "not needed", "no"):
        rz = {"verdict": "not needed", "why": "allowed outright: no rezoning is needed to build it"}
    out["rules"], dsc["rules"] = [r["rule_id"] for r in others if r.get("status") in (FAIL, UNSURE, COND)], [r["rule_id"] for r in disc]
    rz["rules"] = list(bz.get("fail") or []) + list(bz.get("conditional") or []) + list(bz.get("uncertain") or [])
    return {k: {"label": ROUTE_LABELS[k], **v} for k, v in (("outright", out), ("discretion", dsc), ("rezoning", rz))}


def _verdict(rs: list[dict]) -> dict[str, Any]:
    fails = [r["rule_id"] for r in rs if r["status"] == FAIL]
    conds = [r["rule_id"] for r in rs if r["status"] == COND]
    unsure = [r["rule_id"] for r in rs if r["status"] == UNSURE]
    if fails:
        word = "no"
    elif unsure:
        word = "not yet confirmed"
    elif conds:
        word = "yes, with conditions"
    else:
        word = "yes"
    return {"verdict": word, "fail": fails, "conditional": conds, "uncertain": unsure}


def diff(previous: dict[str, Any], current: dict[str, Any]) -> dict[str, Any]:
    """What changed between two ledgers: new, dropped or changed-status rules, and stamp change."""
    prev = {r["rule_id"]: r for r in previous.get("results", [])}
    cur = {r["rule_id"]: r for r in current.get("results", [])}
    changes: list[dict[str, Any]] = []
    for rid in sorted(set(prev) | set(cur)):
        a, b = prev.get(rid), cur.get(rid)
        if a is None:
            changes.append({"rule_id": rid, "change": "added", "from": None, "to": b["status"], "finding": b["finding"]})
        elif b is None:
            changes.append({"rule_id": rid, "change": "removed", "from": a["status"], "to": None, "finding": a["finding"]})
        elif a["status"] != b["status"] or a.get("version_effective_from") != b.get("version_effective_from"):
            changes.append({"rule_id": rid, "change": "changed", "from": a["status"], "to": b["status"],
                            "from_version": a.get("version_effective_from"), "to_version": b.get("version_effective_from"),
                            "finding": b["finding"]})
        elif a["finding"] != b["finding"] and not (a.get("elsewhere") == b.get("elsewhere") == "date"):
            # a rule in force on neither date says so with the date in its sentence: that moving is not a change
            changes.append({"rule_id": rid, "change": "finding_changed", "from": a["status"], "to": b["status"], "finding": b["finding"]})
    ps, cs = previous.get("run", {}).get("stamp", {}), current.get("run", {}).get("stamp", {})
    return {
        "previous_stamp": ps.get("stamp"), "current_stamp": cs.get("stamp"),
        "previous_as_of": previous.get("run", {}).get("as_of"), "current_as_of": current.get("run", {}).get("as_of"),
        "rules_changed": ps.get("rules_hash") != cs.get("rules_hash"),
        "changes": changes,
    }
