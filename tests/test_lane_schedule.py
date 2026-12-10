"""A laneway house's area schedule lists its rooms (9 Dec 2026, Kai: "change the area schedule in this case by listing
rooms and breakdowns. add an area schedule to the summary sheet as well"). The page builds it from the room sketch
(ffm/ui/figures/lane-plans.js), so these read the modules' source, as the other page tests do."""

import pathlib
import unittest

UI = pathlib.Path(__file__).resolve().parents[1] / "ffm" / "ui"


def text(name):
    return (UI / name).read_text(encoding="utf-8")


class LaneSchedule(unittest.TestCase):
    def setUp(self):
        self.lane = text("figures/lane-plans.js")
        self.memo = text("memo/memo.js")
        self.plain = text("memo/plain.js")
        self.op = text("memo/operator.js")

    def test_the_schedule_is_the_sketchs_rooms_and_their_uses(self):
        for name in ("export function laneSchedule(run)", "export function laneScheduleTables(S)", "export function laneScheduleHtml(run)",
                     "export function laneScheduleCsv(S)", "export function laneScheduleNote(S)"):
            self.assertIn(name, self.lane)
        self.assertIn("const L = laneLayout(G.g);", self.lane)
        for use in ("Living, dining and kitchen", "Bedrooms", "Bathrooms and laundry", "Entry, hall and stair", "Garage"):
            self.assertIn(use, self.lane)

    def test_a_laneway_memo_shows_it_in_place_of_the_engines(self):
        self.assertIn("const areas = lane ? laneScheduleHtml(run) : areaScheduleHtml(run);", self.memo)
        self.assertIn('${lane ? "" : archUnitsHtml(run)}', self.memo)
        self.assertIn("lane ? laneScheduleCsv(lane) : areaScheduleCsv(s)", self.op)

    def test_the_summary_carries_an_area_schedule(self):
        self.assertIn("function areasSection(run, esc)", self.plain)
        self.assertIn("${areasSection(run, esc)}", self.plain)
        self.assertLess(self.plain.index("${areasSection(run, esc)}"), self.plain.index('<section class="page checklist"'))

    def test_the_summary_is_three_parts_each_from_the_top_of_a_page(self):
        # 10 Dec 2026, Kai: "separate the rooms and area schedule and checklist of things to do"
        build, rooms, check = (self.plain.index(s) for s in ('aria-labelledby="h-doc"', 'aria-labelledby="h-rooms"', 'aria-labelledby="h-check"'))
        self.assertLess(build, rooms)
        self.assertLess(rooms, check)
        self.assertIn(".page + .page { break-before: page; }", self.plain)
        self.assertIn('counter(page) " of " counter(pages)', self.plain)
        # a floor's rooms stay together, and who to consult moves whole
        self.assertIn('<tbody class="floor">', self.lane)
        self.assertIn(".consult-sec { break-inside: avoid; }", self.plain)
        self.assertIn("return { rooms, uses, floors, usesBrief };", self.lane)


if __name__ == "__main__":
    unittest.main()
