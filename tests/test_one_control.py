"""One control in the bar (1 Dec 2026, after the flow critique and its A/B test): the role lays the page out; the
Manager · Architect · Reader · Operator switch is gone; a reader and an operator arrive by a memo sent to them, and the
operator is a role; the manager's column shows the stops or every input."""

import re
import unittest
from pathlib import Path

UI = Path(__file__).resolve().parent.parent / "ffm" / "ui"
read = lambda name: (UI / name).read_text(encoding="utf-8")


class TheBarHasOneControl(unittest.TestCase):
    def test_no_layout_switch_in_the_bar(self):
        html = read("index.html")
        self.assertNotIn('id="mode-switch"', html)
        self.assertIn('id="role-btn"', html)
        self.assertNotIn("#mode-switch", read("main.js") + read("modes.js"))
        self.assertNotIn(".seg-mode", read("app.css"))

    def test_the_operator_is_a_role_in_its_own_layout(self):
        roles = read("roles.js")
        block = re.search(r"\n  operator: \{[\s\S]+?\n  \},", roles).group(0)
        self.assertIn('mode: "operator"', block)
        self.assertIn('label: "Operator"', block)
        # the non-profit's role, where it is in the file, stays first: the home and Who pages list it first
        if "nonprofit: {" in roles:
            self.assertLess(roles.index("nonprofit: {"), roles.index("developer: {"))
        self.assertLess(roles.index("cohousing: {"), roles.index("operator: {"))

    def test_the_title_follows_the_role(self):
        self.assertIn("document.title = `First Read · for ${titleWho(mode)}`", read("modes.js"))


class TheColumnShowsStopsOrEveryInput(unittest.TestCase):
    def test_the_view_switch_and_where_it_is_read(self):
        self.assertIn('id="rail-view"', read("index.html"))
        modes = read("modes.js")
        self.assertIn("export const schedulesShown", modes)
        self.assertIn("schedulesShown()", read("schedule.js"))
        self.assertIn("schedulesShown()", read("route-stage.js"))
        self.assertIn('[data-mode="manager"]:not([data-rail="inputs"]) #rail-tabs', read("app.css"))


class AReaderCanWorkOnIt(unittest.TestCase):
    def test_read_only_band_offers_work_on_it(self):
        send = read("send.js")
        self.assertIn("laid out to read.", send)
        self.assertIn("Work on it as ${h(r.who)}", send)
        self.assertIn("syncArrival();", read("modes.js"))

    def test_the_walkthrough_points_at_the_role(self):
        tour = read("tour.js")
        self.assertNotIn('target: ".mode"', tour)
        self.assertIn('target: "#role-btn"', tour)

    def test_no_memo_open_says_how_one_arrives(self):
        memo = read("memo/memo.js")
        self.assertNotIn("switch to Manager in the top bar", memo)
        self.assertIn('state.mode === "reader" || state.mode === "operator") { renderNoMemo(); return; }', memo)


if __name__ == "__main__":
    unittest.main()
