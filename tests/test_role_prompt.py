"""The question that opens the tool (7 Dec 2026, Kai: "after users open the tool from the website for the first time,
there should be an automatic prompt asking for roles", and "a small graphic for each role along with descriptions").
Before, a first visit that came in on a link to a memo or the walkthrough was never asked; and the question was a grid
of cards with every description printed at once."""

import re
import unittest
from pathlib import Path

UI = Path(__file__).resolve().parent.parent / "ffm" / "ui"
read = lambda name: (UI / name).read_text(encoding="utf-8")


class EveryFirstVisitIsAsked(unittest.TestCase):
    def test_a_first_visit_is_asked_whatever_the_link(self):
        roles = read("roles.js")
        init = roles.split("export function initRoles()")[1]
        self.assertIn("else if (!sentMemo()) { keepLayout = layoutNamed; openRoleDialog(); }", init)
        self.assertNotIn("else if (!steered) openRoleDialog();", init)

    def test_a_kept_role_or_a_link_that_names_one_is_not_asked_again(self):
        init = read("roles.js").split("export function initRoles()")[1]
        self.assertLess(init.index("if (kept) setRole(kept"), init.index("openRoleDialog();"))

    def test_a_layout_the_link_named_is_kept_by_the_first_answer(self):
        roles = read("roles.js")
        self.assertIn("const take = id => { dlg.close(); const layout = !keepLayout; keepLayout = false; setRole(id, { layout }); };", roles)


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


if __name__ == "__main__":
    unittest.main()
