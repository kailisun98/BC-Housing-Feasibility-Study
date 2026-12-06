"""A container's "wired once" flag must not share a name with a selector the page looks for (5 Dec 2026).

`wireEnquiry` (memo/memo.js) marked #memo as wired with `data-enquiry`, the attribute of the enquiry sheet's button,
and its click handler asked `closest("[data-enquiry]")`: every click in the memo, a tab among them, found #memo
itself and opened the print dialog. The guard pattern is `if (el.dataset.name) return; el.dataset.name = "1";`;
for every flag set that way under ffm/ui, no `[data-name]` selector may appear in the page's code."""

import re
import unittest
from pathlib import Path

UI = Path(__file__).resolve().parent.parent / "ffm" / "ui"

# a flag: a name a file both tests before returning (`if (… .dataset.name …) return`) and sets to "1"
GUARD_TEST = re.compile(r"if\s*\(([^()]|\([^()]*\))*?\.dataset\.(\w+)([^()]|\([^()]*\))*?\)\s*return\b")
FLAG_SET = re.compile(r"\.dataset\.(\w+)\s*=\s*['\"]1['\"]")


def kebab(name: str) -> str:
    return re.sub(r"([A-Z])", lambda m: "-" + m.group(1).lower(), name)


def js_files():
    return [p for p in UI.rglob("*.js") if "node_modules" not in p.parts]


class WiringFlags(unittest.TestCase):
    def flags(self):
        out = {}
        for p in js_files():
            text = p.read_text(encoding="utf-8")
            tested = {m.group(2) for m in GUARD_TEST.finditer(text)}
            for name in sorted(tested & set(FLAG_SET.findall(text))):
                out.setdefault(name, []).append(p.relative_to(UI).as_posix())
        return out

    def test_the_guard_pattern_is_found(self):
        flags = self.flags()
        self.assertIn("enquiryWired", flags)        # the fixed one
        self.assertIn("jumps", flags)

    def test_no_wired_flag_is_also_a_selector(self):
        sources = {p.relative_to(UI).as_posix(): p.read_text(encoding="utf-8") for p in js_files()}
        clashes = []
        for name, where in self.flags().items():
            attr = re.compile(r"\[data-" + re.escape(kebab(name)) + r"(?=[\]=~|^$*])")
            for f, text in sources.items():
                if attr.search(text):
                    clashes.append(f"data-{kebab(name)} (wired flag in {', '.join(where)}) is a selector in {f}")
        self.assertEqual(clashes, [])

    def test_the_enquiry_button_is_matched_by_its_own_selector(self):
        memo = (UI / "memo" / "memo.js").read_text(encoding="utf-8")
        self.assertIn('closest("button[data-enquiry]")', memo)
        self.assertNotIn("memoEl.dataset.enquiry =", memo)


if __name__ == "__main__":
    unittest.main()
