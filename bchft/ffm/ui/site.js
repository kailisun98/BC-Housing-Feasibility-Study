/* First Read, the site. The pages read without script; this marks the current page in the top bar, reveals sections as
   they arrive, and keeps the hero's "01 / 05" counter honest. Nothing here calculates a rule. */

(() => {
  document.documentElement.classList.add("js");

  // the page the reader is on
  const here = (location.pathname.split("/").pop() || "index.html").replace(/^$/, "index.html");
  document.querySelectorAll(".nav-links a").forEach(a => {
    const to = (a.getAttribute("href") || "").replace(/^\.\/$/, "index.html").replace(/^\.\//, "");
    const same = to === here || (here === "home.html" && to === "index.html") || (here === "index.html" && to === "./");
    if (same) a.setAttribute("aria-current", "page");
  });

  // the hero's massing builds itself the first time the page is actually seen: a tab opened in the background
  // would otherwise run the build unwatched, so it waits for the page to become visible
  // (30 Nov 2026: on the home page the drawing now stands below the role question, so a drawing outside the hero
  // waits until it is scrolled to)
  const iso = document.querySelector(".hero-iso");
  if (iso && !iso.closest(".hero") && "IntersectionObserver" in window) {
    const seen = new IntersectionObserver(entries => {
      if (entries.some(e => e.isIntersecting)) { iso.classList.add("play"); seen.disconnect(); }
    }, { rootMargin: "0px 0px -15% 0px" });
    seen.observe(iso);
    window.addEventListener("beforeprint", () => iso.classList.add("play"));
  } else if (iso) {
    const play = () => iso.classList.add("play");
    if (document.visibilityState === "visible") play();
    else document.addEventListener("visibilitychange", function once() { if (document.visibilityState === "visible") { document.removeEventListener("visibilitychange", once); play(); } });
  }

  // "Read this lot" answers the press before the tool opens (1 Dec 2026): the button says it is reading and will not
  // send twice; coming Back to the page (the browser's cache keeps it as it was) puts it right again
  // The forms carry novalidate (7 Dec 2026, the critique): what is missing is said under the field in the page's words,
  // never in the browser's bubble, and the field says it is wrong to a screen reader too
  const addrProblem = input => {
    const v = input.value.trim();
    if (!v) return "Type the lot's street address, e.g. 609 Heatley Ave.";
    if (v.length < 4) return "That's too short to find. Type the number and the street, e.g. 609 Heatley Ave.";
    return "";
  };
  document.querySelectorAll("form.addr").forEach(form => {
    const go = form.querySelector(".addr-go");
    if (!go) return;
    const input = form.querySelector('input[name="address"]');
    const msg = input && document.getElementById(input.getAttribute("aria-describedby") || "");
    const say = text => {
      if (!msg) return;
      msg.textContent = text; msg.hidden = !text;
      if (text) input.setAttribute("aria-invalid", "true"); else input.removeAttribute("aria-invalid");
    };
    if (input) input.addEventListener("input", () => { if (input.getAttribute("aria-invalid") && !addrProblem(input)) say(""); });
    const label = go.firstChild && go.firstChild.nodeType === 3 ? go.firstChild : null;
    const was = label ? label.textContent : "";
    form.addEventListener("submit", e => {
      const problem = input ? addrProblem(input) : "";
      if (problem) { e.preventDefault(); say(problem); input.focus(); return; }
      say("");
      // "Not sure yet" sends no role: the tool asks, with the address kept
      const role = form.querySelector('select[name="role"]');
      if (role && !role.value) role.disabled = true;
      if (go.classList.contains("is-reading")) { e.preventDefault(); return; }   // Enter again while it is reading
      go.classList.add("is-reading");
      go.setAttribute("aria-busy", "true");
      go.setAttribute("aria-disabled", "true");
      if (label) label.textContent = "Reading… ";
    });
    window.addEventListener("pageshow", () => {
      go.classList.remove("is-reading");
      go.removeAttribute("aria-busy");
      go.removeAttribute("aria-disabled");
      if (label) label.textContent = was;
      const role = form.querySelector('select[name="role"]');
      if (role) role.disabled = false;
    });
  });

  // one paper button in view at a time (7 Dec 2026, the critique): while the hero's form is on screen, the top bar's
  // "Open the tool" steps back to a ghost, and comes forward once the form has scrolled away
  const heroForm = document.querySelector(".hh form.addr");
  const cta = document.querySelector(".nav-cta");
  if (heroForm && cta && "IntersectionObserver" in window) {
    const quiet = new IntersectionObserver(es => { for (const e of es) cta.classList.toggle("is-quiet", e.isIntersecting); });
    quiet.observe(heroForm);
  }

  // sections arrive
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  // a drawing marked [data-build] builds its situation once, the first time it is seen (1 Dec 2026, the Who pages'
  // heroes; site.css has the order), and "Play again" runs it once more. With reduced motion, or without an observer,
  // it stands built and the button stays hidden.
  // Every page builds its drawing when it first loads, however it was reached (1 Dec 2026, Kai: "animations should
  // play when the pages first load"; a page reached through the site's view transition had kept its drawing built, so
  // a visitor moving through the site only ever saw the end).
  const arm = () => document.querySelectorAll("[data-build]").forEach(box => {
    const art = box.querySelector("svg");
    if (!art || reduce || !("IntersectionObserver" in window)) return;
    const again = box.dataset.again ? document.getElementById(box.dataset.again) : box.querySelector(".replay");
    const play = () => { box.classList.add("to-build"); art.classList.remove("play"); void art.getBoundingClientRect(); art.classList.add("play"); };
    if (again) { again.hidden = false; again.addEventListener("click", play); }
    window.addEventListener("beforeprint", () => art.classList.add("play"));
    box.classList.add("to-build");
    const seen = new IntersectionObserver(es => {
      if (es.some(e => e.isIntersecting)) { play(); seen.disconnect(); }
    }, { threshold: .2 });
    seen.observe(box);
    // a background tab's observer may be slow: a drawing already in view builds anyway, soon, so the page never
    // stands on a half-drawn lot (7 Dec 2026, the critique)
    setTimeout(() => { if (!art.classList.contains("play") && box.getBoundingClientRect().top < window.innerHeight) play(); }, 400);
  });
  arm();
  const items = Array.from(document.querySelectorAll(".reveal"));
  if (!reduce && "IntersectionObserver" in window && items.length) {
    // any edge inside the window reveals a section: 8% of a tall section was a screenful of scrolling, so a whole
    // viewport stayed blank for more than a second (17 Nov 2026)
    const io = new IntersectionObserver(entries => {
      for (const e of entries) if (e.isIntersecting) { e.target.classList.add("in"); io.unobserve(e.target); }
    }, { rootMargin: "0px 0px -6% 0px", threshold: 0 });
    items.forEach(el => io.observe(el));
    // if the observer is slow (a background tab, a print preview), what is already on screen shows anyway;
    // what is below the fold still waits to be scrolled to
    // (a part inside a closed fold waits for the fold to open, so it still arrives when it is first seen)
    const inView = el => !el.closest("details:not([open])") && el.getBoundingClientRect().top < window.innerHeight;
    setTimeout(() => items.forEach(el => { if (inView(el)) el.classList.add("in"); }), 1500);
    window.addEventListener("beforeprint", () => items.forEach(el => el.classList.add("in")));
  } else items.forEach(el => el.classList.add("in"));

  // the section index in the hero's foot (five links) marks the numbered section the reader is in
  const index = document.querySelector(".hero-foot .counter");
  const secs = Array.from(document.querySelectorAll("main .sec[data-n]"));
  if (index && secs.length && "IntersectionObserver" in window) {
    const links = Array.from(index.querySelectorAll("a[href^='#']"));
    const io = new IntersectionObserver(entries => {
      for (const e of entries) if (e.isIntersecting) {
        const here = "#" + e.target.id;
        links.forEach(a => { if (a.getAttribute("href") === here) a.setAttribute("aria-current", "true"); else a.removeAttribute("aria-current"); });
      }
    }, { rootMargin: "-40% 0px -50% 0px" });
    secs.forEach(s => io.observe(s));
  }

  // connectors: in a diagram marked [data-links], every node with data-to="id id…" gets a line to each node it names,
  // drawn in an SVG under the nodes from their boxes as laid out, and drawn again whenever the diagram's box changes
  // (a wider window, a font arriving). A target to the right is reached from the source's right side to its left, a
  // target below from bottom to top. Nothing here is a rule; the lines only show who hands what to whom.
  const NS = "http://www.w3.org/2000/svg";
  const draw = root => {
    let svg = root.querySelector(":scope > svg.links");
    if (!svg) { svg = document.createElementNS(NS, "svg"); svg.setAttribute("class", "links"); svg.setAttribute("aria-hidden", "true"); svg.setAttribute("focusable", "false"); root.prepend(svg); }
    if (getComputedStyle(svg).display === "none") return;
    const o = root.getBoundingClientRect();
    svg.setAttribute("width", o.width); svg.setAttribute("height", o.height);
    let lines = "", heads = "";
    const f = n => n.toFixed(1);
    const head = (x, y, dx, dy) => {      // a chevron at (x, y) pointing along (dx, dy)
      const l = Math.hypot(dx, dy) || 1, ux = dx / l, uy = dy / l, s = 6.5;
      const ax = x - ux * s - uy * s * .62, ay = y - uy * s + ux * s * .62, bx = x - ux * s + uy * s * .62, by = y - uy * s - ux * s * .62;
      return `M${f(ax)} ${f(ay)}L${f(x)} ${f(y)}L${f(bx)} ${f(by)}`;
    };
    root.querySelectorAll("[data-to]").forEach(a => {
      const ra = a.getBoundingClientRect();
      for (const id of a.dataset.to.split(/\s+/)) {
        const b = id && document.getElementById(id);
        if (!b) continue;
        const rb = b.getBoundingClientRect();
        if (rb.left >= ra.right - 1) {
          // across: right side to left side, a curve with level ends; a fan where several share an end
          const x1 = ra.right - o.left, y1 = ra.top + ra.height / 2 - o.top, x2 = rb.left - o.left - 1, y2 = rb.top + rb.height / 2 - o.top;
          const c = Math.max(18, (x2 - x1) * .5);
          lines += `M${f(x1)} ${f(y1)}C${f(x1 + c)} ${f(y1)} ${f(x2 - c)} ${f(y2)} ${f(x2)} ${f(y2)}`;
          heads += head(x2, y2, 1, 0);
        } else if (rb.top >= ra.bottom - 1) {
          // down: bottom to top, at the middle of the stretch the two share
          const lo = Math.max(ra.left, rb.left), hi = Math.min(ra.right, rb.right);
          const x = (hi > lo ? (lo + hi) / 2 : rb.left + rb.width / 2) - o.left;
          const y1 = ra.bottom - o.top, y2 = rb.top - o.top - 1;
          lines += `M${f(x)} ${f(y1)}L${f(x)} ${f(y2)}`;
          heads += head(x, y2, 0, 1);
        }
      }
    });
    svg.innerHTML = `<path d="${lines}"/><path class="head" d="${heads}"/>`;
  };
  const linked = Array.from(document.querySelectorAll("[data-links]"));
  if (linked.length) {
    linked.forEach(root => root.classList.add("linked"));
    const redraw = () => linked.forEach(draw);
    redraw();
    if ("ResizeObserver" in window) { const ro = new ResizeObserver(redraw); linked.forEach(r => ro.observe(r)); }
    else window.addEventListener("resize", redraw);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(redraw);
    window.addEventListener("load", redraw);
  }

  // the gate's early diamond rings once it has landed: when its row is well inside the window (the travel itself is
  // scroll-driven in site.css, and ends a little before this line)
  const early = document.querySelector(".mark.early");
  if (early && !reduce && "IntersectionObserver" in window) {
    const io = new IntersectionObserver(entries => {
      for (const e of entries) if (e.isIntersecting) { early.classList.add("landed"); io.disconnect(); }
    }, { rootMargin: "0px 0px -42% 0px" });
    io.observe(early);
  }
})();
