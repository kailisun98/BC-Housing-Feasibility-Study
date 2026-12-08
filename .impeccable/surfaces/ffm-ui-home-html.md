---
version: 1
slug: "ffm-ui-home-html"
primary_target: "ffm/ui/home.html"
related_targets: ["ffm/ui/site.css","ffm/ui/site.js","ffm/ui/roles.js"]
---

# Surface brief: home page (ffm/ui/home.html)

Scope: the front door of the First Read site (home, how, who, case, brand), served at `/` locally and as the published
site's index; the tool is `/app.html`. Visitor mode: Persuade. The home serves six kinds of person (non-profit,
developer, architect, homeowner, city planner, cohousing planner); since 7 Dec 2026 they meet as a list of six
situations, each a page of who.html, rather than six doors. The page reads one lot throughout, 375 Glen Drive (Kai's
choice, 7 Dec 2026); the non-profit funding memo on 998 E 19th Ave is the first worked case on case.html.

Audience and job: anyone with a Vancouver lot in mind. In one screen they should see what First Read does to a real lot,
be able to start on their own address without having to name a role first, then find a situation like theirs.

Action: the hero's address field opens the tool on that address (`app.html?address=…`, with `&role=…` only when a
role is chosen; "Not sure yet: the tool asks" sends none). The close repeats the form. The situation list follows
directly under the hero. Secondary: the lot's memo in the tool, the first case, how it works.

Proof and content: only what the tool reads and prints: the 375 Glen Drive site file (City open data, with its
attribution), its committed runs (as proposed, R2, and the social homes alone), the rule files, and captures of the
tool itself. Its figures agree with the City's referral report of 5 January 2021. No testimonials,
adoption claims or pricing. Kai's answers (30 Nov 2026): the hero image drawn from the tool's data; real captures of the
tool further down beside drawn diagrams; the doors right under the hero (a list since 7 Dec 2026); the copy warm and
plain, addressed to "you".

Constraints: the site's visual world (DESIGN.md: The brand, Site devices). `roles.js` owns the roles' words and
built status; the pill words under the hero must equal `ffm/home_art.py`'s `short` by hand. Images live beside the pages and are listed in `server.py` SITE_FILES so the static build copies them.
The Revit sheet image is not committed (it may come from an office template) and is not shown.

## Direction contract (30 Nov 2026: the redesign with a hero image; THESIS, STORY and FIRST VIEWPORT revised 7 Dec 2026
after the critique, for one lot, 375 Glen Drive)

THESIS: The first thing you can do is the tool's own first step. The page opens on a lot First Read has already read,
drawn large, answers its own question on the drawing, and hands you the address field; it refuses the category's
headline-over-three-cards opening. Everything below is about the same lot.

OWN-WORLD: the site's ink night ground and Plex, the drawing in the site's line work: neighbours as grey hairline
volumes, the streets as quiet bands, the lot outlined, what is allowed today dashed, the approved building in signal
blue, the 17 trees as rings; amber only for what is unsure. Captures of the tool sit on white paper with a hairline.

STORY: you see a real lot read in one drawing (the 2021 scheme, the social homes alone and the most the limits allow,
each against the draft limits), understand that First Read does that for any Vancouver address, type yours or find a
situation like yours, read the four answers the tool gave for that same lot, see the five moves (you, the lot, the
rules, the answers, what you keep) and the real screens and sheets you leave with, then type your address again.

FIRST VIEWPORT: the aerial drawing of 375 Glen Drive's block runs the full width under the nav, about 70% of the
height, the lot slightly right of centre. Over its quiet left third: a short line ("What can this lot take?"), one
sentence, and a working address field with "Who you are" (starting on "Not sure yet") and a Read button; under it the
caption naming the lot and three pills. Two leader labels on the drawing answer the question, verdict first ("As
proposed in 2021: within the limits"; "The limits: 51 m high, FSR 6.9, from the draft by-law, not yet verified"). The
bar's "Open the tool" is a ghost while the form is in view, so one paper button shows. The situation list's first rows
show at the fold.

FORM: "The address on the drawing", position 7 on the ordered list of seven, seed key a72ae43a. Signature interaction:
the field is real (it opens the tool on your address); the drawing's two masses ease in on load, the allowed one first.

FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance
