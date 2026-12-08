/* A small drawing for each role (7 Dec 2026, Kai: "a small graphic for each role"; "line drawings of the work"): what
   that person works on, in the tool's own line work, on white paper like every other drawing here. One drawing serves
   both sizes, a mark beside the role's name and the larger sheet in the panel; its lines keep their weight at either
   (vector-effect). The colours are the stylesheet's drawing tokens: grey for what stands today, the envelope's blue for
   what is proposed or chosen, a dashed line for a limit. Nothing here is data: they are pictures of the kind of work,
   not of any lot. */

const S = `fill="none" stroke="var(--c-drawink)" stroke-width="1.25" stroke-linejoin="round" stroke-linecap="round" vector-effect="non-scaling-stroke"`;
const THIN = `fill="none" stroke="var(--c-drawmuted)" stroke-width="1" vector-effect="non-scaling-stroke"`;
const STANDS = `fill="var(--c-half-building)" stroke="var(--c-half-line)" stroke-width="1" vector-effect="non-scaling-stroke"`;
const NEW = `fill="color-mix(in srgb, var(--c-envelope) 22%, var(--c-paper))" stroke="var(--c-envelope-line)" stroke-width="1.25" stroke-linejoin="round" vector-effect="non-scaling-stroke"`;
const LIMIT = `fill="none" stroke="var(--c-envelope-line)" stroke-width="1" stroke-dasharray="4 3" vector-effect="non-scaling-stroke"`;
const ROAD = `fill="var(--c-half-road)"`;

const ART = {
  // a memo: the sheet, its title block, four answers each with its mark, the lot it is about
  nonprofit: `<rect x="44" y="8" width="72" height="84" ${S}/><path d="M52 20h34M52 27h22" ${S}/><rect x="96" y="16" width="12" height="14" ${NEW}/>
    <path d="M52 40h56" ${THIN}/>${[48, 58, 68, 78].map(y => `<rect x="52" y="${y}" width="5" height="5" fill="var(--c-drawink)"/><path d="M62 ${y + 2.5}h${y === 68 ? 30 : 44}" ${THIN}/>`).join("")}`,
  // lots side by side taken as one site, one building across them
  developer: `<rect x="0" y="78" width="160" height="14" ${ROAD}/><rect x="26" y="14" width="108" height="64" ${S}/><path d="M62 14v64M98 14v64" ${THIN} stroke-dasharray="3 3"/>
    <rect x="36" y="26" width="88" height="34" ${NEW}/>`,
  // a plan with its section line: the lot, the yards as a dashed limit, the building, the cut A-A
  architect: `<rect x="34" y="12" width="92" height="72" ${S}/><rect x="44" y="24" width="72" height="50" ${LIMIT}/><rect x="52" y="30" width="56" height="36" ${NEW}/>
    <path d="M80 4v92" ${THIN} stroke-dasharray="10 3 2 3"/><path d="M80 4h8M80 96h8" ${S}/><path d="M34 90h92M34 87v6M126 87v6" ${THIN}/>`,
  // one lot: the house that stands, what the lot could hold as a dashed outline, a tree
  homeowner: `<rect x="0" y="80" width="160" height="12" ${ROAD}/><rect x="48" y="10" width="64" height="70" ${S}/><rect x="58" y="18" width="44" height="50" ${LIMIT}/>
    <rect x="64" y="40" width="30" height="24" ${STANDS}/><circle cx="98" cy="24" r="6" fill="none" stroke="var(--c-tree-line)" stroke-width="1.25" vector-effect="non-scaling-stroke"/>`,
  // a block between two streets, lot by lot, with the buildings on it and two lots chosen
  planner: `<rect x="0" y="0" width="160" height="12" ${ROAD}/><rect x="0" y="88" width="160" height="12" ${ROAD}/>
    ${[0, 1, 2, 3, 4].map(i => `<rect x="${12 + i * 28}" y="16" width="24" height="32" ${i === 2 ? NEW : S}/><rect x="${12 + i * 28}" y="52" width="24" height="32" ${i === 2 || i === 3 ? NEW : S}/>`).join("")}
    ${[0, 1, 3, 4].map(i => `<rect x="${17 + i * 28}" y="22" width="14" height="14" ${STANDS}/>`).join("")}${[0, 1, 4].map(i => `<rect x="${17 + i * 28}" y="64" width="14" height="14" ${STANDS}/>`).join("")}`,
  // homes round a court, and the room they share in the middle
  cohousing: `<rect x="30" y="10" width="100" height="80" ${S}/>${[[40, 18], [64, 18], [88, 18], [106, 18], [40, 66], [64, 66], [88, 66], [106, 66]].map(([x, y]) => `<rect x="${x}" y="${y}" width="${x > 100 ? 14 : 20}" height="16" ${STANDS}/>`).join("")}
    <rect x="62" y="40" width="36" height="20" ${NEW}/><path d="M40 50h16M104 50h16" ${THIN} stroke-dasharray="3 3"/>`,
  // a building in section: its floors, and the ground floor an operator runs
  operator: `<path d="M8 86h144" ${S}/><rect x="44" y="14" width="72" height="72" ${S}/><path d="M44 32h72M44 50h72M44 68h72" ${THIN}/>
    <rect x="44" y="68" width="72" height="18" ${NEW}/><rect x="52" y="74" width="12" height="12" ${S}/><path d="M96 86v-12h10v12" ${S}/>`,
};

const WORDS = {
  nonprofit: "A memo sheet: its title block, four answers each with a mark, and the lot it is about.",
  developer: "Three lots side by side taken as one site, with one building across them.",
  architect: "A plan of a lot: the yards as a dashed line, the building, and the section line through it.",
  homeowner: "One lot with the house that stands on it, a dashed outline of what it could hold, and a tree.",
  planner: "A block of lots between two streets, the buildings on them, and three lots chosen.",
  cohousing: "Homes round a court on one lot, with the room they share in the middle.",
  operator: "A building in section: its floors, with the ground floor an operator runs marked.",
};

/* The drawing for a role: `small` beside its name (decorative, the name says it), otherwise the sheet in the panel,
   which says in words what it shows. "" for a role with no drawing. */
export function roleArt(id, small = false) {
  if (!ART[id]) return "";
  return small
    ? `<svg class="role-mark" viewBox="0 0 160 100" aria-hidden="true" focusable="false">${ART[id]}</svg>`
    : `<svg class="role-sheet" viewBox="0 0 160 100" role="img" aria-label="${WORDS[id]}">${ART[id]}</svg>`;
}
