---
version: 1
slug: "ffm-ui-home-html"
primary_target: "ffm/ui/home.html"
related_targets: ["ffm/ui/site.css","ffm/ui/site.js","ffm/ui/roles.js"]
---

# Surface brief: home page (ffm/ui/home.html)

Scope: the front door of the First Read site (home, how, who, case, brand), served at `/` locally and as the published
site's index; the tool is `/app.html`. Visitor mode: Persuade. Since 30 Nov 2026 the home serves five kinds of person
(developer, architect, homeowner, city planner, cohousing planner), each a door whose words and status come from
`ffm/ui/roles.js`; the non-profit funding memo on 998 E 19th Ave is the first worked case.

Audience and job: anyone with a Vancouver lot in mind. In one screen they should see what First Read does to a real lot,
be able to start on their own address, then pick the door that is theirs.

Action: the hero's address field opens the tool on that address in the chosen role (`app.html?role=…&address=…`); the
five doors follow directly under the hero. Secondary: the first case in the tool, the whole case, how it works.

Proof and content: only what the tool reads and prints: the 998 E 19th Ave site file (City open data and OpenStreetMap,
with their attribution), its committed runs, the rule files, and captures of the tool itself. No testimonials,
adoption claims or pricing. Kai's answers (30 Nov 2026): the hero image drawn from the tool's data; real captures of the
tool further down beside drawn diagrams; the doors right under the hero; the copy warm and plain, addressed to "you".

Constraints: the site's visual world (DESIGN.md: The brand, Site devices). `roles.js` owns the doors' words and
built status. Images live beside the pages and are listed in `server.py` SITE_FILES so the static build copies them.
The Revit sheet image is not committed (it may come from an office template) and is not shown.

## Direction contract (30 Nov 2026: the redesign with a hero image)

THESIS: The first thing you can do is the tool's own first step. The page opens on a lot First Read has already read,
drawn large, and hands you the address field; it refuses the category's headline-over-three-cards opening.

OWN-WORLD: the site's ink night ground and Plex, the drawing in the site's line work: neighbours as grey hairline
volumes, the streets as quiet bands, the lot outlined, what is allowed today dashed, the approved building in signal
blue, the 17 trees as rings; amber only for what is unsure. Captures of the tool sit on white paper with a hairline.

STORY: you see a real lot read in one drawing (allowed today against what Council approved), understand that First Read
does that for any Vancouver address, type yours or pick your door, then see the three moves (address, rules, what you
keep) and the real screens you leave with.

FIRST VIEWPORT: the aerial drawing of 998 E 19th Ave's block runs the full width under the nav, about 70% of the
height, the lot slightly right of centre. Over its quiet left third: a short line ("What can this lot take?"), one
sentence, and a working address field with the role and a Read button; two leader labels on the drawing name "allowed
today" and "approved, July 2024". The doors' first row shows at the fold.

FORM: "The address on the drawing", position 7 on the ordered list of seven, seed key a72ae43a. Signature interaction:
the field is real (it opens the tool on your address); the drawing's two masses ease in on load, the allowed one first.

FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance
