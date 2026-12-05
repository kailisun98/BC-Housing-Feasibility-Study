"""A funder's answer and the board's decision, against a revision (5 Dec 2026, a funder's wish): recorded against
an issued memo (R1, R2...), stored with the run folder as decisions.json, issues.json's twin; never invented by the
tool (no guessed amount, no score, no award likelihood, no auto-filled answer). Shown in the title block and in the
memo's own section, printed in the PDF and the board PDF (paper.js), and carried into the comparison (side-by-side.js,
JS only, not tested here)."""

import json
import shutil
import tempfile
import unittest
from datetime import date
from pathlib import Path

from ffm import memo
from ffm.engine import evaluate, load_json
from ffm.ui import server as ui

ROOT = Path(__file__).resolve().parent.parent
SITE = load_json(ROOT / "sites" / "998-e-19th-ave.json")
OPTION = load_json(ROOT / "options" / "998-e-19th-ave-as-approved.json")
AS_OF = date(2026, 10, 23)


class WordsArePure(unittest.TestCase):
    """memo.py's own words, with no filesystem: what the title block and the PDF print."""

    def test_a_funder_answer_names_the_program_the_answer_and_who_recorded_it(self):
        d = {"kind": "funder", "program": "BC Builds", "answer": "invited", "date": "2026-11-01", "officer_said": "Send the full application", "by": "J. Lee"}
        words = memo.funder_answer_words(d)
        self.assertIn("BC Builds", words)
        self.assertIn("invited to apply", words)
        self.assertIn("Send the full application", words)
        self.assertIn("J. Lee", words)

    def test_a_board_decision_with_conditions_prints_them(self):
        d = {"kind": "board", "decision": "approved_conditions", "conditions": "subject to a parking variance", "date": "2026-11-15", "by": "J. Lee"}
        words = memo.board_decision_words(d)
        self.assertIn("approved with conditions", words)
        self.assertIn("subject to a parking variance", words)

    def test_the_latest_of_each_kind_is_the_one_the_title_block_shows(self):
        early = {"kind": "funder", "program": "A", "answer": "more_info", "recorded_at": "2026-11-01T10:00:00"}
        late = {"kind": "funder", "program": "B", "answer": "invited", "recorded_at": "2026-11-05T10:00:00"}
        self.assertIs(memo.latest_decision([early, late], "funder"), late)
        self.assertIsNone(memo.latest_decision([early, late], "board"))

    def test_with_nothing_recorded_the_title_block_and_the_section_print_nothing(self):
        self.assertEqual(memo.decisions_words(None), [])
        self.assertEqual(memo.decisions_words([]), [])
        self.assertEqual(memo.decisions_markdown(None), [])

    def test_the_memo_section_lists_every_record_oldest_first_never_a_guessed_figure(self):
        items = [
            {"kind": "board", "decision": "deferred", "date": "2026-11-20", "recorded_at": "2026-11-20T09:00:00"},
            {"kind": "funder", "program": "BC Builds", "answer": "conditions", "recorded_at": "2026-11-10T09:00:00"},
        ]
        text = "\n".join(memo.decisions_markdown(items))
        self.assertIn("Funder answers and the board's decision", text)
        self.assertLess(text.index("BC Builds"), text.index("deferred"))   # oldest (funder) first
        # never a dollar figure, a score or a likelihood: this is a record, not an engine finding
        self.assertNotIn("$", text)
        self.assertNotIn("%", text)


class RecordedAgainstARun(unittest.TestCase):
    """add_decision, against a real run folder: validated, persisted, and the memo rewritten to carry it."""

    def setUp(self):
        self.tmp = Path(tempfile.mkdtemp())
        self.real_outputs = ui.OUTPUTS_DIR
        ui.OUTPUTS_DIR = self.tmp
        self.site_id, self.folder = "998-e-19th-ave", "as-approved"
        self.out = self.tmp / self.site_id / self.folder
        self.out.mkdir(parents=True)
        self.ledger = evaluate(SITE, OPTION, AS_OF)
        (self.out / "ledger.json").write_text(json.dumps(self.ledger), encoding="utf-8")
        memo.write(self.ledger, self.out)   # a first memo, as cmd_run leaves one, before anything is recorded

    def tearDown(self):
        ui.OUTPUTS_DIR = self.real_outputs
        shutil.rmtree(self.tmp, ignore_errors=True)

    def test_a_funder_answer_is_recorded_and_kept(self):
        item = ui.add_decision(self.site_id, self.folder, {
            "kind": "funder", "program": "BC Builds", "answer": "invited", "date": "2026-11-01",
            "officer_said": "Send the full application", "by": "J. Lee",
        })
        self.assertEqual(item["kind"], "funder")
        self.assertEqual(item["program"], "BC Builds")
        stored = json.loads((self.out / "decisions.json").read_text(encoding="utf-8"))
        self.assertEqual(len(stored), 1)
        self.assertEqual(stored[0]["answer"], "invited")

    def test_a_board_decision_is_recorded_beside_it(self):
        ui.add_decision(self.site_id, self.folder, {"kind": "funder", "program": "BC Builds", "answer": "invited"})
        ui.add_decision(self.site_id, self.folder, {"kind": "board", "decision": "approved_conditions", "conditions": "a parking variance", "date": "2026-11-15", "by": "J. Lee"})
        stored = json.loads((self.out / "decisions.json").read_text(encoding="utf-8"))
        self.assertEqual([d["kind"] for d in stored], ["funder", "board"])

    def test_an_unknown_kind_is_refused(self):
        with self.assertRaises(ui.ApiError):
            ui.add_decision(self.site_id, self.folder, {"kind": "sponsor"})

    def test_a_funder_answer_needs_the_program_named(self):
        with self.assertRaises(ui.ApiError):
            ui.add_decision(self.site_id, self.folder, {"kind": "funder", "answer": "invited"})

    def test_a_funder_answer_outside_the_fixed_words_is_refused(self):
        with self.assertRaises(ui.ApiError):
            ui.add_decision(self.site_id, self.folder, {"kind": "funder", "program": "BC Builds", "answer": "maybe"})

    def test_a_board_decision_outside_the_fixed_words_is_refused(self):
        with self.assertRaises(ui.ApiError):
            ui.add_decision(self.site_id, self.folder, {"kind": "board", "decision": "likely"})

    def test_nothing_is_invented_a_blank_officer_said_or_conditions_stays_blank(self):
        item = ui.add_decision(self.site_id, self.folder, {"kind": "funder", "program": "BC Builds", "answer": "declined"})
        self.assertEqual(item["officer_said"], "")
        self.assertNotIn("$", json.dumps(item))

    def test_recording_rewrites_the_memo_so_it_prints_the_same_words(self):
        ui.add_decision(self.site_id, self.folder, {"kind": "funder", "program": "BC Builds", "answer": "invited", "by": "J. Lee"})
        md = (self.out / "memo.md").read_text(encoding="utf-8")
        self.assertIn("BC Builds", md)
        self.assertIn("invited to apply", md)
        self.assertIn("Funder answers and the board's decision", md)
        html = (self.out / "memo.html").read_text(encoding="utf-8")
        self.assertIn("BC Builds", html)

    def test_run_payload_carries_every_decision_recorded_so_far(self):
        ui.add_decision(self.site_id, self.folder, {"kind": "funder", "program": "BC Builds", "answer": "invited"})
        ui.add_decision(self.site_id, self.folder, {"kind": "board", "decision": "deferred"})
        payload = ui.load_run(self.site_id, self.folder)
        self.assertEqual(len(payload["decisions"]), 2)

    def test_a_fresh_run_with_nothing_recorded_carries_an_empty_list_not_an_error(self):
        payload = ui.load_run(self.site_id, self.folder)
        self.assertEqual(payload["decisions"], [])


if __name__ == "__main__":
    unittest.main()
