"""The web build copies the engine by a list (ffm/pages.py ENGINE_FILES), so a module the engine imports and the list
leaves out breaks the published tool: Pyodide cannot import the engine. Found on 8 Dec 2026, when ffm/coop.py was
imported by engine.py and checks.py and not listed. This walks the engine's own imports from the list."""
import re
import unittest
from pathlib import Path

from ffm import pages

ROOT = Path(__file__).resolve().parent.parent
IMPORT = re.compile(r"^\s*from \.(\w+) import|^\s*from \. import ([\w, ]+)", re.M)


def reached(files):
    seen, todo = set(), list(files)
    while todo:
        f = todo.pop()
        if f in seen:
            continue
        seen.add(f)
        path = ROOT / f
        if not path.exists():
            continue
        for m in IMPORT.finditer(path.read_text(encoding="utf-8")):
            names = [m.group(1)] if m.group(1) else [n.strip() for n in m.group(2).split(",")]
            for n in names:
                if (ROOT / "ffm" / f"{n}.py").exists():
                    todo.append(f"ffm/{n}.py")
    return seen


class TheWebBuildCarriesTheEngine(unittest.TestCase):
    def test_every_module_the_engine_imports_is_copied(self):
        missing = sorted(f for f in reached(pages.ENGINE_FILES) if f not in pages.ENGINE_FILES)
        self.assertEqual(missing, [], "add these to ENGINE_FILES in ffm/pages.py")

    def test_every_listed_file_exists(self):
        self.assertEqual([f for f in pages.ENGINE_FILES if not (ROOT / f).exists()], [])


if __name__ == "__main__":
    unittest.main()
