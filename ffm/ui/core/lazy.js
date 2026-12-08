/* The parts the manager's first load does not carry: the paper memo (PDF and Print), the block editor (FIG 03)
   and the boundary editor (FIG 01). Each is fetched with import() the first time it is wanted; `loaded` keeps
   the module once it is in, so code that only runs while an editor is open can call it without waiting.

   A page left open across a deploy (8 Dec 2026, Kai: "I can not export a pdf"; the page said "The requested module
   './figures/common.js' does not provide an export named 'paperFit'"): GitHub Pages serves a file's current contents
   whatever its `?v=` says, so a part fetched after a deploy is the new one, tied to the old modules the page already
   holds. On the web build `prefetchLazy` fetches the three parts once the page is up, from the deploy it opened with,
   and a part that still fails to load says why in words (`stale`), never the browser's. */

export const loaded = { paper: null, blocks: null, boundary: null };

export const STALE_WORDS = "This page was opened before First Read was last updated, and the part it needs now no longer matches it. "
  + "Reload the page to use the new version: sites and options saved as files are kept, and Run the rules makes the run again.";

const STALE_MARKS = /does not provide an export named|failed to fetch dynamically imported module|error loading dynamically imported module|importing a module script failed|is not defined in module/i;

/* The error a failed import() gives, in words where it is a part that no longer matches the page. */
export function stale(err) {
  const msg = err && err.message ? err.message : String(err || "");
  return err instanceof SyntaxError || STALE_MARKS.test(msg) ? Object.assign(new Error(STALE_WORDS), { cause: err, stale: true }) : err;
}

export function loadPaper() { return import("../paper.js").then(m => (loaded.paper = m), err => { throw stale(err); }); }
export function loadBlocks() { return import("../editors/blocks.js").then(m => (loaded.blocks = m), err => { throw stale(err); }); }
export function loadBoundary() { return import("../editors/boundary.js").then(m => (loaded.boundary = m), err => { throw stale(err); }); }

/* The three parts fetched when the page is idle, so a deploy after the page opened cannot mix versions. A failure here
   is quiet: the part's own button says it when pressed. */
export function prefetchLazy() {
  const go = () => [loadPaper, loadBlocks, loadBoundary].forEach(load => load().catch(() => { /* said when wanted */ }));
  if (typeof requestIdleCallback === "function") requestIdleCallback(go, { timeout: 4000 });
  else setTimeout(go, 1500);
}
