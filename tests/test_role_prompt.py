"""The question that opens the tool (7 Dec 2026, Kai: "after users open the tool from the website for the first time,
there should be an automatic prompt asking for roles", and "a small graphic for each role along with descriptions").
Before, a first visit that came in on a link to a memo or the walkthrough was never asked; and the question was a grid
of cards with every description printed at once."""

import re
import unittest
from pathlib import Path

UI = Path(__file__).resolve().parent.parent / "ffm" / "ui"
read = lambda name: (UI / name).read_text(encoding="utf-8")


class EveryOpeningIsAsked(unittest.TestCase):
    """9 Dec 2026, Kai: "when opening the tool, it should ask what you are". Before, only a first visit was asked: a role
    kept from an earlier visit opened the tool without the question."""

    def test_every_opening_is_asked_whatever_the_link(self):
        init = read("roles.js").split("export function initRoles()")[1]
        self.assertIn("if (!sentMemo() && !named && !(kept && asked)) {", init)
        self.assertIn("keepLayout = layoutNamed;", init)
        self.assertNotIn("else if (!sentMemo())", init)
        self.assertNotIn("else if (!steered) openRoleDialog();", init)

    def test_a_kept_role_is_asked_once_a_tab_and_comes_up_chosen(self):
        roles = read("roles.js")
        init = roles.split("export function initRoles()")[1]
        self.assertIn('const ASKED_KEY = "ffm.role.asked";', roles)
        self.assertIn('sessionStorage.getItem(ASKED_KEY) === "1"', init)
        self.assertIn('sessionStorage.setItem(ASKED_KEY, "1")', init)
        # the page is laid out for the kept role first, and the question opens on it, so Continue, Close or Esc keeps it
        self.assertLess(init.index("if (kept) setRole(kept"), init.index("openRoleDialog();"))
        self.assertIn("pick = currentRole();", roles)

    def test_a_layout_the_link_named_is_kept_by_the_first_answer(self):
        roles = read("roles.js")
        self.assertIn("const take = id => { dlg.close(); const layout = !keepLayout; keepLayout = false; setRole(id, { layout, chosen: true }); };", roles)


class ChoosingThePlannerOpensTheMap(unittest.TestCase):
    """9 Dec 2026, Kai: after an architect's run, choosing City planner left the memo on screen (laid out for a reader)
    and the map never opened; the link still said role=architect, so a reload turned them back."""

    def test_a_role_chosen_in_the_question_puts_the_memo_away_for_the_map(self):
        roles = read("roles.js")
        self.assertIn("if (r.planner) openPlanner({ leaveMemo: chosen });", roles)
        body = read("planner.js").split("export function openPlanner(")[1].split("\n}\n")[0]
        self.assertIn("if (!leaveMemo) return false;", body)       # a memo's link opened as a planner still reads the memo
        self.assertIn("state.run = null;", body)
        self.assertIn('for (const k of ["run", "compare", "tab"]) q.delete(k);', body)
        self.assertLess(body.index("state.run = null;"), body.index("mount();"))

    def test_the_links_role_follows_the_choice(self):
        set_role = read("roles.js").split("export function setRole(")[1].split("\n}\n")[0]
        self.assertIn('if (q.has("role") && q.get("role") !== id) { q.set("role", id);', set_role)


class EachRoleHasItsDrawing(unittest.TestCase):
    def test_every_role_has_a_drawing_and_words_for_it(self):
        art = read("role-art.js")
        ids = re.findall(r"^  (\w+): \{$", read("roles.js"), re.M)
        self.assertGreaterEqual(len(ids), 7)
        block, words = art.split("const ART = {")[1].split("const WORDS = {")
        for rid in ids:
            self.assertRegex(block, rf"\n  {rid}: `", rid)
            self.assertRegex(words, rf"\n  {rid}: \"", rid)

    def test_the_drawings_use_the_drawing_tokens_and_no_colour_of_their_own(self):
        art = read("role-art.js")
        self.assertNotRegex(art, r"#[0-9a-fA-F]{3,6}\b")
        self.assertIn("var(--c-drawink)", art)
        self.assertIn('vector-effect="non-scaling-stroke"', art)

    def test_the_question_is_a_list_beside_a_panel_that_follows_it(self):
        roles, page = read("roles.js"), read("index.html")
        self.assertIn('<ul id="role-cards" class="role-list"', page)
        self.assertIn('<div id="role-detail" class="role-detail" aria-live="polite">', page)
        self.assertIn('dlg.addEventListener("pointerover"', roles)
        self.assertIn('dlg.addEventListener("focusin"', roles)
        self.assertIn("roleArt(id, true)", roles)
        css = read("app.css")
        self.assertIn(".role-body { display: grid; grid-template-columns: 216px minmax(0, 1fr);", css)
        self.assertIn("@media (prefers-reduced-motion: reduce) { .role-dialog[open], .role-detail.turn > * { animation: none; } }", css)


class TheWordsAreShort(unittest.TestCase):
    """8 Dec 2026, Kai: "the text is too long in all the descriptions". Each role says one line and its flow in a few
    words; what a flow does not cover yet is one fold away, closed."""

    def test_every_role_says_one_short_line_and_a_flow_of_a_few_words(self):
        roles = read("roles.js")
        rows = re.findall(r'^    ask: "([^"]+)", flow: \[([^\]]+)\],$', roles, re.M)
        self.assertEqual(len(rows), 7)
        for ask, flow in rows:
            self.assertLessEqual(len(ask.split()), 16, ask)
            steps = re.findall(r'"([^"]+)"', flow)
            self.assertTrue(3 <= len(steps) <= 4, flow)
            self.assertTrue(all(len(s.split()) <= 3 for s in steps), flow)

    def test_the_panel_prints_the_short_words_and_folds_the_rest(self):
        roles = read("roles.js")
        panel = roles.split("function detailHtml(id)")[1].split("\nlet pick")[0]
        self.assertIn("h(r.ask || r.line)", panel)
        self.assertIn('<ol class="role-flow"', panel)
        self.assertIn('<details class="role-more">', panel)
        self.assertNotIn("r.steps", panel)
        self.assertNotIn("<details open", panel)

    def test_a_first_visit_can_skip_and_is_told_where_to_change_it(self):
        roles = read("roles.js")
        self.assertIn('close.textContent = pick ? "Close" : "Skip for now";', roles)
        self.assertIn("You can change this from the top bar.", roles)

    def test_the_panel_follows_the_pointer_only_until_a_role_is_pressed(self):
        roles = read("roles.js")
        self.assertIn('const row = e.pointerType === "mouse" && !held && e.target.closest(".role-row");', roles)
        self.assertIn("if (row) { held = true; clearTimeout(aim); show(dlg, row.dataset.role);", roles)

    def test_the_window_keeps_one_size(self):
        css = read("app.css")
        self.assertIn("height: min(476px, calc(100dvh - 48px)); max-height: none;", css)
        self.assertIn(".role-detail .form-actions { margin-top: auto;", css)


if __name__ == "__main__":
    unittest.main()
