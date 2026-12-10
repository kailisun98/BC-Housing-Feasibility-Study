"""The site's reading is the same from one run of Python to the next (9 Dec 2026).

`read_site`'s `lot.yield.rule_ids` was built from a set, and Python seeds the hash of a string afresh in every process, so
998 E 19th Ave's reading listed its FSR and height rules in either order depending on the run. Each reading here is made
in its own process under a different hash seed, and the two must be the same text."""
import json
import os
import subprocess
import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]

READ = (
    "import json, sys; from datetime import date; from ffm import suggest; "
    "site = json.loads(open(sys.argv[1], encoding='utf-8').read()); "
    "print(json.dumps(suggest.read_site(site, date(2026, 12, 9)), sort_keys=True, default=str))"
)


def reading(site_file: str, seed: int) -> str:
    env = dict(os.environ, PYTHONHASHSEED=str(seed))
    out = subprocess.run([sys.executable, "-c", READ, site_file], cwd=ROOT, env=env, capture_output=True, text=True,
                         encoding="utf-8", check=True)
    return out.stdout


class TheReadingRepeats(unittest.TestCase):
    def test_the_same_reading_under_two_hash_seeds(self):
        site = str(ROOT / "sites" / "998-e-19th-ave.json")
        a, b = reading(site, 0), reading(site, 1)
        self.assertTrue(a.strip(), "the reading printed nothing")
        self.assertEqual(a, b)

    def test_the_yield_names_the_height_rule_then_the_floor_areas(self):
        site = str(ROOT / "sites" / "998-e-19th-ave.json")
        ids = json.loads(reading(site, 0))["lot"]["yield"]["rule_ids"]
        self.assertEqual(ids, ["cov.rm1.outright_height", "cov.rm1.outright_fsr"])


if __name__ == "__main__":
    unittest.main()
