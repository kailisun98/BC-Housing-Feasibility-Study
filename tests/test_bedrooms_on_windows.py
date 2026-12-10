"""Every bedroom on a window (10 Dec 2026). Kai: "did you forget the rules? bedrooms all need windows. remember this".

The rooms in each home (ffm/ui/figures/home-rooms.js, drawn in the architect's bubble plans and on the homes board) keep
the living room and every bedroom on the home's window wall, and in a corner home on its other outside wall too; the
kitchen, the bath, storage, a den and the entry are the inside rooms, the entry on the back, where the home is entered.
These tests sweep home sizes and walk every home in the committed runs."""
from __future__ import annotations

import json
import shutil
import subprocess
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
UI = ROOT / "ffm" / "ui"
NODE = shutil.which("node")
RUNS = [ROOT / "outputs" / p / "layout.json" for p in (
    "998-e-19th-ave/as-approved", "998-e-19th-ave/what-if-funder-ready", "1010-expo-blvd/as-permitted",
    "1010-expo-blvd/what-if-12-storey", "375-glen-drive/as-proposed", "375-glen-drive/what-if-chf")]

PROBE = """
const { homeRooms, windowFace, sideFace } = await import(%s);
const { readFileSync, existsSync } = await import("node:fs");
const on = (r, z, f) => f === "y0" ? Math.abs(r.y - z.y) < 0.02 : f === "y1" ? Math.abs(r.y + r.d - z.y - z.d) < 0.02
  : f === "x0" ? Math.abs(r.x - z.x) < 0.02 : Math.abs(r.x + r.w - z.x - z.w) < 0.02;
const BACK = { y0: "y1", y1: "y0", x0: "x1", x1: "x0" };
const KINDS = ["studio", "one_bed", "two_bed", "three_bed_plus", "four_bed"];
const out = { homes: 0, blind: [], living: [], door: [], overlap: [], area: [], outside: [], runs: { homes: 0, corner: 0, blind: [], door: [] } };
const look = (z, face, side, rs, tag, into) => {
  for (const r of rs) if ((r.key === "primary" || r.key === "bed") && !(on(r, z, face) || (side && on(r, z, side)))) into.blind.push(tag);
  const d = rs.find(r => r.key === "door");
  if (!d || !on(d, z, BACK[face])) into.door.push(tag);
};
for (const kind of KINDS)
for (let L = 3.5; L <= 17; L += 0.7) for (let D = 4.2; D <= 13; D += 0.8) for (const face of ["y0", "y1", "x0", "x1"]) for (const end of [null, 0, 1]) {
  const across = face[0] === "y", z = across ? { x: 3, y: 5, w: L, d: D } : { x: 3, y: 5, w: D, d: L };
  const side = end == null ? null : across ? ["x0", "x1"][end] : ["y0", "y1"][end];
  const rs = homeRooms(z, face, kind, 1, 0, side), tag = [kind, +L.toFixed(2), +D.toFixed(2), face, side];
  out.homes++;
  look(z, face, side, rs, tag, out);
  for (const r of rs) if ((r.key === "living" || r.key === "studio") && !on(r, z, face)) out.living.push(tag);
  if (Math.abs(rs.reduce((t, r) => t + r.w * r.d, 0) - L * D) > 0.15) out.area.push(tag);
  if (!rs.every(r => r.x >= z.x - 0.01 && r.y >= z.y - 0.01 && r.x + r.w <= z.x + z.w + 0.01 && r.y + r.d <= z.y + z.d + 0.01)) out.outside.push(tag);
  for (let i = 0; i < rs.length; i++) for (let j = i + 1; j < rs.length; j++) { const a = rs[i], b = rs[j];
    if (Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x) > 0.02 && Math.min(a.y + a.d, b.y + b.d) - Math.max(a.y, b.y) > 0.02) out.overlap.push([...tag, a.key, b.key]); }
}
for (const f of %s) {
  if (!existsSync(f)) continue;
  const L = JSON.parse(readFileSync(f, "utf8"));
  const P = { x: L.plate.x || 0, y: L.plate.y || 0, w: L.plate.width_m, d: L.plate.depth_m };
  for (const fl of L.floors) { const walks = (fl.zones || []).filter(x => x.block === "corridor" && x.open);
    for (const z of fl.zones || []) {
      if (!KINDS.includes(z.block) || (Array.isArray(z.levels) && z.levels.length > 1)) continue;
      const face = windowFace(z, P, walks), side = sideFace(z, P, face, walks);
      out.runs.homes++; if (side) out.runs.corner++;
      look(z, face, side, homeRooms(z, face, z.block, 1, 0, side), [f.split(/[\\\\/]/).slice(-3, -1).join("/"), z.block, z.w, z.d], out.runs);
    } } }
const P = { x: 0, y: 0, w: 30, d: 20 };
out.side = { corner: sideFace({ x: 0, y: 0, w: 8, d: 9 }, P, "y0"), middle: sideFace({ x: 8, y: 0, w: 8, d: 9 }, P, "y0"),
  far: sideFace({ x: 22, y: 11, w: 8, d: 9 }, P, "y1"), upright: sideFace({ x: 0, y: 0, w: 9, d: 8 }, P, "x0"),
  walked: sideFace({ x: 0, y: 0, w: 8, d: 9 }, P, "y0", [{ x: -1.5, y: 0, w: 1.5, d: 20 }]) };
// a corner two-bedroom 7.5 m along its window: both bedrooms on a window, the second down the side wall
const corner = homeRooms({ x: 0, y: 0, w: 7.5, d: 11.7 }, "y0", "two_bed", 1, 0, "x1");
out.corner = corner.map(r => [r.key, r.x, r.y, r.w, r.d]);
console.log(JSON.stringify(out));
"""


@unittest.skipUnless(NODE, "node is not on this machine")
class BedroomsOnWindows(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        src = PROBE % (json.dumps((UI / "figures" / "home-rooms.js").as_uri()), json.dumps([str(p) for p in RUNS]))
        res = subprocess.run([NODE, "--input-type=module", "-e", src], capture_output=True, text=True, encoding="utf-8",
                             timeout=120, cwd=ROOT)
        if res.returncode:
            raise AssertionError(res.stderr)
        cls.out = json.loads(res.stdout)

    def test_no_bedroom_of_any_size_is_off_a_window(self):
        self.assertGreater(self.out["homes"], 4000)
        self.assertEqual(self.out["blind"][:5], [], "a bedroom with no outside wall")

    def test_the_living_room_is_on_the_window_and_the_entry_at_the_back(self):
        self.assertEqual(self.out["living"][:5], [])
        self.assertEqual(self.out["door"][:5], [])

    def test_the_rooms_fill_the_home_without_overlapping(self):
        self.assertEqual(self.out["area"][:5], [])
        self.assertEqual(self.out["outside"][:5], [])
        self.assertEqual(self.out["overlap"][:5], [])

    def test_every_home_in_the_committed_runs_has_its_bedrooms_on_a_window(self):
        r = self.out["runs"]
        self.assertGreater(r["homes"], 200)
        self.assertGreater(r["corner"], 20, "corner homes are read with their second outside wall")
        self.assertEqual(r["blind"][:5], [])
        self.assertEqual(r["door"][:5], [])

    def test_a_corner_homes_other_outside_wall(self):
        s = self.out["side"]
        self.assertEqual(s["corner"], "x0")
        self.assertIsNone(s["middle"], "a home between two others has one outside wall")
        self.assertEqual(s["far"], "x1")
        self.assertEqual(s["upright"], "y0")
        self.assertIsNone(s["walked"], "an end on a walkway is not a window wall")

    def test_a_narrow_corner_two_bedroom_puts_its_second_bedroom_down_the_side_wall(self):
        rooms = {k: (x, y, w, d) for k, x, y, w, d in self.out["corner"] if k not in ("bath", "door", "store", "den")}
        beds = [r for r in self.out["corner"] if r[0] in ("primary", "bed")]
        self.assertEqual(len(beds), 2)
        # both on the right-hand outside wall (x = 7.5), one of them on the window face too
        self.assertTrue(all(abs(x + w - 7.5) < 0.02 for _, x, y, w, d in beds))
        self.assertTrue(any(abs(y) < 0.02 for _, x, y, w, d in beds))
        self.assertGreaterEqual(min(min(w, d) for _, x, y, w, d in beds), 2.6)
        self.assertGreaterEqual(rooms["living"][2], 4.0, "the living room keeps the window wall the bedroom gave up")
        bath = next(r for r in self.out["corner"] if r[0] == "bath")
        self.assertGreaterEqual(min(bath[3], bath[4]), 1.5, "the bath under the side bedrooms is a room, not a slot")


class TheRuleIsWritten(unittest.TestCase):
    def test_the_homes_board_and_the_bubble_plans_both_give_a_corner_home_its_other_wall(self):
        # Kai, 10 Dec 2026: "do the homes board corner layout too"
        board = (UI / "homes-board.js").read_text(encoding="utf-8")
        self.assertIn("const side = unit ? sideFace(z, P, face, walks) : null;", board)
        self.assertIn("homeRooms(z, face, z.block, span, Math.max(0, B.level - lv0), side)", board)
        bubbles = (UI / "figures" / "bubbles.js").read_text(encoding="utf-8")
        self.assertIn("homeRooms(z, face, u, span, Math.max(0, lv - lv0), side)", bubbles)

    def test_the_module_says_why(self):
        js = (UI / "figures" / "home-rooms.js").read_text(encoding="utf-8")
        self.assertIn('Kai: "bedrooms all need windows"', js)
        self.assertIn("export function sideFace(", js)
        self.assertIn('export const WINDOW_ROOMS = new Set(["living", "studio", "primary", "bed"', js)


if __name__ == "__main__":
    unittest.main()
