"""An architect with no site chosen is asked for one (1 Dec 2026, Kai: "it should prompt the architect to select
site/sites if none have been chosen so far"). Before, the demo case stood in for a site nobody had chosen, and the lots
a planner chose on the map stayed behind when they took another role."""

import unittest
from pathlib import Path

UI = Path(__file__).resolve().parent.parent / "ffm" / "ui"
read = lambda name: (UI / name).read_text(encoding="utf-8")


class TheArchitectIsAskedForASite(unittest.TestCase):
    def test_the_stage_shows_its_first_stop_to_an_architect_with_no_site(self):
        stage = read("route-stage.js")
        # 7 Dec 2026: the architect's stage stays until the rules have run, site chosen or not (one guided flow on the
        # drawing, architect.js); before, it gave way to the schedules once a site was in use
        self.assertIn('export const sitePick = () => state.mode === "architect" && !state.run && !guide.everyInput;', stage)
        self.assertIn("|| sitePick();", stage)
        self.assertIn('if (state.mode === "architect") { guide.pickingSite = true; guide.step = 1; renderArchitect(); return; }', stage)
        self.assertIn("Use this site: open its schedules", stage)
        # the manager's words stand as they were
        self.assertIn("Continue to the option", stage)
        self.assertIn("if (stageShown()) { renderStage(); return; }", read("memo/memo.js"))

    def test_continuing_gives_the_pane_back_to_the_schedules(self):
        stage = read("route-stage.js")
        go = stage.split("function goStop(")[1].split("\n}\n")[0]
        self.assertIn("if (sitePick() && n >= 2) {", go)
        self.assertIn("guide.pickingSite = false", go)
        self.assertIn("renderQuiet();", go)

    def test_no_demo_case_loads_under_an_architect(self):
        main = read("main.js")
        self.assertIn('const wantsDemo = !sentLink && (asked || state.mode === "reader" || state.mode === "operator");', main)
        self.assertIn("state.sitePreloaded = !asked;", main)
        self.assertNotIn('state.mode !== "manager");', main)

    def test_a_demo_case_nobody_chose_is_put_away_when_a_working_role_is_taken(self):
        roles = read("roles.js")
        self.assertIn("const fresh = works && state.sitePreloaded && !state.run && !state.siteDirty && !state.optionDirty;", roles)
        self.assertIn("clearPreloadedSite().then(() => offerLots(lots, r.who))", roles)
        files = read("files.js")
        self.assertIn("export async function clearPreloadedSite()", files)
        # a site the person asked for by name, or chose from the list, is theirs
        self.assertIn("state.sitePreloaded = false;        // asked for by name", files)
        self.assertIn("state.sitePreloaded = false;      // the person chose this one", read("main.js"))


class ThePlannersLotsComeAlong(unittest.TestCase):
    def test_the_first_lot_is_looked_up_and_the_rest_wait_as_adjoining_lots(self):
        roles = read("roles.js")
        self.assertIn('const lots = works && state.role === "planner" && id !== "planner" ? chosenAddresses() : [];', roles)
        self.assertIn("guide.address = lots[0];", roles)
        self.assertIn("guide.fromPlanner = lots.slice(1);", roles)
        self.assertIn("guideLookup()", roles)
        self.assertIn("export const chosenAddresses = () =>", read("planner.js"))
        guide = read("guide.js")
        self.assertIn("const next = (guide.fromPlanner || []).shift();", guide)
        self.assertIn('guide.adjoin = (guide.fromPlanner || []).shift() || "";', guide)

    def test_a_site_already_on_the_page_is_never_replaced_by_a_change_of_role(self):
        roles = read("roles.js")
        offer = roles.split("function offerLots(")[1].split("\n}\n")[0]
        self.assertIn("if (!lots.length || chosen || state.run) return false;", offer)
        # the person still confirms the parcel: the lookup is shown, not used for them
        self.assertNotIn("guideUseSite", offer)


if __name__ == "__main__":
    unittest.main()
