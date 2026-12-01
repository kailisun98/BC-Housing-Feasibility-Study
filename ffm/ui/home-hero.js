/* The home page's hero, drawn live (1 Dec 2026, Kai: "change the hero image into an animation", for 375 Glen Drive).

   ffm/home_art.py writes the drawing twice into home.html: a still SVG (what shows before this runs, without it, and
   with reduced motion) and the same drawing as data in metres (#ha-data). This script takes the still over and draws
   it every frame from the data: the block turns a few degrees either way, and the building on the lot grows and
   shrinks floor by floor through three readings from committed runs (as proposed, a what-if, the by-law built out),
   each held for a few seconds. The caption's buttons say which reading is up, with a line filling as it holds; pressing
   one goes there and stays; the round button stops all of it. Nothing moves while the hero is off screen or the tab is
   hidden, and under reduced motion nothing moves on its own: a button changes the reading at once.

   The projection is home_art.py's Proj: the plan turned `phi`, depth shortened by K, heights at KZ of the plan scale. */
(() => {
  "use strict";
  const svg = document.querySelector("svg.ha[data-live]");
  const src = document.getElementById("ha-data");
  const hero = svg && svg.closest(".hh");
  if (!svg || !src || !hero || !window.requestAnimationFrame) return;
  let D;
  try { D = JSON.parse(src.textContent); } catch (e) { return; }
  const R = D.readings, V = D.view, CX = D.centre[0], CY = D.centre[1];
  if (!R || !R.length) return;

  const NS = "http://www.w3.org/2000/svg";
  const reduce = window.matchMedia ? window.matchMedia("(prefers-reduced-motion: reduce)") : { matches: false };
  const HOLD = 6200, MOVE = 2400, OPEN = 2800;     // ms a reading holds; ms it takes to become the next; the opening rise
  const el = (tag, attrs, parent) => {
    const n = document.createElementNS(NS, tag);
    for (const k in attrs) n.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(n);
    return n;
  };
  const f1 = v => Math.round(v * 10) / 10;
  const pts = a => a.map(p => f1(p[0]) + "," + f1(p[1])).join(" ");
  const ease = t => (t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);     // in and out, for the plate
  const out = t => 1 - Math.pow(1 - t, 3);                                              // a floor settling

  // ---------------------------------------------------------------- the projection, turned by `turn`
  let c = 1, s = 0, u0 = 0, v0 = 0;
  const turn = deg => {
    const r = deg * Math.PI / 180;
    c = Math.cos(r); s = Math.sin(r);
    u0 = CX * c - CY * s; v0 = CX * s + CY * c;
  };
  const P = (x, y, z) => [V.at[0] + (x * c - y * s - u0) * V.S, V.at[1] - (x * s + y * c - v0) * V.S * V.K - (z || 0) * V.S * V.KZ];
  const depthOf = (x, y) => x * s + y * c;

  // ---------------------------------------------------------------- the scene, built once over the still
  svg.replaceChildren(...svg.querySelectorAll("title, desc"));
  const gGround = el("g", { class: "ha-ground" }, svg);
  const gThings = el("g", { class: "ha-things" }, svg);
  const gOut = el("g", { class: "ha-out" }, svg);
  const gLabels = el("g", { class: "ha-labels" }, svg);
  const gStreets = el("g", { class: "ha-streets" }, svg);

  const roads = D.roads.map(r => ({ q: r.q, n: el("polygon", { class: r.c }, gGround) }));
  const lot = el("polygon", { class: "ha-lot" }, gGround);

  function prism(n, g, cls) {
    return { walls: Array.from({ length: n }, () => { const w = el("polygon", {}, g); w._on = true; return w; }), roof: el("polygon", { class: cls + "-roof" }, g), cls };
  }
  function drawPrism(p, ring, z0, z1) {
    const n = ring.length;
    for (let i = 0; i < n; i++) {
      const a = ring[i], b = ring[(i + 1) % n];
      const nx = b[1] - a[1], ny = -(b[0] - a[0]);
      const w = p.walls[i];
      const on = nx * s + ny * c < 0 && z1 - z0 > .01;
      if (on !== w._on) { w.style.display = on ? "" : "none"; w._on = on; }
      if (!on) continue;
      w.setAttribute("class", p.cls + "-wall-" + (nx * c - ny * s < 0 ? "l" : "r"));
      w.setAttribute("points", pts([P(a[0], a[1], z0), P(b[0], b[1], z0), P(b[0], b[1], z1), P(a[0], a[1], z1)]));
    }
    p.roof.setAttribute("points", pts(ring.map(q => P(q[0], q[1], z1))));
  }
  const centroid = ring => [ring.reduce((t, p) => t + p[0], 0) / ring.length, ring.reduce((t, p) => t + p[1], 0) / ring.length];

  // the things that stand, sorted far to near every frame they might have changed places
  const things = [];
  for (const b of D.neighbours) {
    const g = el("g", { class: "ha-n", opacity: b.o });
    things.push({ g, at: centroid(b.p), draw: (pr => () => drawPrism(pr, b.p, 0, b.h))(prism(b.p.length, g, "ha-n")) });
  }
  for (const t of D.trees) {
    const e = el("ellipse", { class: "ha-tree", opacity: t.o, rx: f1(t.r * V.S), ry: f1(t.r * V.S * V.K) });
    things.push({ g: e, at: [t.x, t.y], draw: () => { const q = P(t.x, t.y); e.setAttribute("cx", f1(q[0])); e.setAttribute("cy", f1(q[1])); } });
  }
  const massG = el("g", { class: "ha-prop" });
  const mass = prism(4, massG, "ha-p");
  const floorsG = el("g", { class: "ha-floors" }, massG);
  const maxN = Math.max(...R.map(r => r.z.length));
  const floorLines = Array.from({ length: maxN * 4 }, () => { const l = el("line", {}, floorsG); l._on = true; return l; });
  const massThing = { g: massG, at: [0, 0], bias: -.01, draw: () => drawMass() };
  things.push(massThing);
  let order = [];
  function placeThings() {
    for (const t of things) { const q = t.at; t.d = depthOf(q[0], q[1]) + (t.bias || 0); }
    const next = things.slice().sort((a, b) => b.d - a.d);
    if (next.some((t, i) => t !== order[i])) { order = next; for (const t of order) gThings.appendChild(t.g); }
  }

  const limit = D.limit;
  const limitLines = Array.from({ length: limit.p.length * 2 }, () => el("line", {}, gOut));

  function leader(cls, l1, l2) {
    const g = el("g", { class: "ha-label " + cls }, gLabels);
    const dot = el("circle", { r: 3 }, g), line = el("polyline", {}, g), text = el("text", {}, g);
    const t1 = el("tspan", { class: "l1" }, text), t2 = el("tspan", { class: "l2", dy: 21 }, text);
    t1.textContent = l1; t2.textContent = l2;
    return {
      g, t1, t2,
      at(a, b) {
        dot.setAttribute("cx", f1(a[0])); dot.setAttribute("cy", f1(a[1]));
        line.setAttribute("points", pts([a, b, [b[0] + 18, b[1]]]));
        text.setAttribute("x", f1(b[0] + 26)); text.setAttribute("y", f1(b[1] - 4)); t2.setAttribute("x", f1(b[0] + 26));
      },
    };
  }
  const readingLabel = leader("ha-label-prop", R[0].l1, R[0].l2);
  const limitLabel = leader("ha-label-out", limit.l1, limit.l2);
  const streets = D.streets.map(st => { const t = el("text", { class: "ha-street", "text-anchor": "middle" }, gStreets); t.textContent = st.t; return { st, t }; });

  // ---------------------------------------------------------------- what the building is at this moment
  const shapeOf = r => ({ fp: r.fp.map(p => p.slice()), h: r.h, n: r.n, z: r.z });
  let shape = shapeOf(R[0]);           // what is drawn
  let from = null, to = 0;             // a move from `from` (a shape) to reading `to`, while `moving`
  let moving = false, moveAt = 0, holdAt = 0, idx = 0, opening = false;

  function shapeAt(p) {
    const A = from, B = R[to];
    const e = ease(p);
    const fp = B.fp.map((q, i) => [A.fp[i][0] + (q[0] - A.fp[i][0]) * e, A.fp[i][1] + (q[1] - A.fp[i][1]) * e]);
    // floor by floor: the height climbs or drops a storey at a time, each one settling
    const steps = Math.max(1, Math.abs(B.n - A.n) || 3);
    const k = Math.min(steps, p * steps);
    const stair = p >= 1 ? 1 : (Math.floor(k) + out(k - Math.floor(k))) / steps;
    const h = A.h + (B.h - A.h) * stair;
    return { fp, h, n: B.n, z: B.h >= A.h ? B.z : A.z };
  }

  function drawMass() {
    const fp = shape.fp;
    drawPrism(mass, fp, 0, shape.h);
    let k = 0;
    for (const z of shape.z.slice(1)) {
      if (z > shape.h - .3) break;
      for (let i = 0; i < 4; i++) {
        const a = fp[i], b = fp[(i + 1) % 4];
        const nx = b[1] - a[1], ny = -(b[0] - a[0]);
        if (nx * s + ny * c >= 0) continue;
        const l = floorLines[k++];
        if (!l) break;
        const p1 = P(a[0], a[1], z), p2 = P(b[0], b[1], z);
        if (!l._on) { l.style.display = ""; l._on = true; }
        l.setAttribute("x1", f1(p1[0])); l.setAttribute("y1", f1(p1[1])); l.setAttribute("x2", f1(p2[0])); l.setAttribute("y2", f1(p2[1]));
      }
    }
    for (; k < floorLines.length; k++) if (floorLines[k]._on) { floorLines[k].style.display = "none"; floorLines[k]._on = false; }
  }

  // ---------------------------------------------------------------- one frame
  function render() {
    for (const r of roads) r.n.setAttribute("points", pts(r.q.map(q => P(q[0], q[1]))));
    lot.setAttribute("points", pts(D.lot.map(q => P(q[0], q[1]))));
    massThing.at = centroid(shape.fp);
    placeThings();
    for (const t of things) t.draw();
    const ring = limit.p, n = ring.length;
    for (let i = 0; i < n; i++) {
      const a = ring[i], b = ring[(i + 1) % n];
      const t1 = P(a[0], a[1], limit.h), t2 = P(b[0], b[1], limit.h), g0 = P(a[0], a[1], 0);
      const top = limitLines[2 * i], up = limitLines[2 * i + 1];
      top.setAttribute("x1", f1(t1[0])); top.setAttribute("y1", f1(t1[1])); top.setAttribute("x2", f1(t2[0])); top.setAttribute("y2", f1(t2[1]));
      up.setAttribute("x1", f1(g0[0])); up.setAttribute("y1", f1(g0[1])); up.setAttribute("x2", f1(t1[0])); up.setAttribute("y2", f1(t1[1]));
    }
    // the leaders: from the roof's back edge, and from the limit's front corner (home_art.py `anchors`)
    const fp = shape.fp;
    const top = P(fp.reduce((t, p) => t + p[0], 0) / fp.length, Math.max(...fp.map(p => p[1])), shape.h);
    readingLabel.at(top, [top[0] + 70, Math.max(70, top[1] - 70)]);
    const corner = P(Math.max(...ring.map(p => p[0])), Math.min(...ring.map(p => p[1])), limit.h);
    limitLabel.at(corner, [corner[0] + 60, corner[1] + 40]);
    for (const { st, t } of streets) {
      const a = P(st.a[0], st.a[1]), b = P(st.b[0], st.b[1]);
      let ang = Math.atan2(b[1] - a[1], b[0] - a[0]) * 180 / Math.PI;
      if (ang > 90 || ang < -90) ang += 180;
      t.setAttribute("transform", `translate(${f1((a[0] + b[0]) / 2)} ${f1((a[1] + b[1]) / 2 + 4)}) rotate(${f1(ang)})`);
    }
  }

  // ---------------------------------------------------------------- the caption's buttons
  const picks = [...hero.querySelectorAll(".ha-pick")];
  const pause = hero.querySelector(".ha-pause");
  let auto = !reduce.matches;          // readings advance by themselves
  let userPaused = false, onScreen = true;
  const running = () => !userPaused && onScreen && !document.hidden && !reduce.matches;

  function mark() {
    picks.forEach((b, i) => {
      b.setAttribute("aria-pressed", i === idx ? "true" : "false");
      if (i !== idx) b.style.setProperty("--p", "0");
    });
    if (pause) {
      pause.setAttribute("aria-pressed", userPaused ? "true" : "false");
      pause.classList.toggle("is-paused", userPaused);
    }
  }
  function setLabel(r) {
    readingLabel.g.classList.add("swap");
    setTimeout(() => { readingLabel.t1.textContent = r.l1; readingLabel.t2.textContent = r.l2; readingLabel.g.classList.remove("swap"); }, 200);
  }
  function go(i, now) {
    if (i === idx && !moving) return;
    from = { fp: shape.fp.map(p => p.slice()), h: shape.h, n: shape.n, z: shape.z };
    to = idx = i;
    setLabel(R[i]);
    mark();
    if (reduce.matches) { shape = shapeOf(R[i]); moving = false; render(); return; }
    moving = true; moveAt = now;
    kick();
  }
  picks.forEach((b, i) => b.addEventListener("click", () => { auto = false; go(i, performance.now()); }));
  if (pause) pause.addEventListener("click", () => {
    userPaused = !userPaused;
    if (!userPaused) { auto = true; holdAt = performance.now() - holdDone; }
    mark();
    kick();
  });

  // ---------------------------------------------------------------- time
  let orbit = 0, last = 0, raf = 0, holdDone = 0;
  function frame(now) {
    raf = 0;
    const dt = last ? Math.min(64, now - last) : 16;
    last = now;
    const live = running();
    if (live) orbit += dt;
    turn(V.phi + V.sway * Math.sin(2 * Math.PI * orbit / (V.period * 1000)));
    if (moving) {
      const p = Math.max(0, Math.min(1, (now - moveAt) / (opening ? OPEN : MOVE)));
      shape = shapeAt(p);
      if (p >= 1) {
        moving = false; holdAt = now; holdDone = 0;
        if (opening) { opening = false; readingLabel.g.classList.remove("swap"); }
      }
    } else if (auto && live) {
      holdDone = now - holdAt;
      const b = picks[idx];
      if (b) b.style.setProperty("--p", Math.min(1, holdDone / HOLD).toFixed(3));
      if (holdDone >= HOLD) go((idx + 1) % R.length, now);
    } else if (!live) {
      holdAt = now - holdDone;       // a pause keeps the hold where it was
    }
    render();
    if (moving || live) raf = requestAnimationFrame(frame);
    else last = 0;
  }
  function kick() { if (!raf) raf = requestAnimationFrame(frame); }

  if ("IntersectionObserver" in window) {
    new IntersectionObserver(es => { onScreen = es[0].isIntersecting; if (onScreen) { last = 0; kick(); } }, { threshold: .05 }).observe(hero);
  }
  document.addEventListener("visibilitychange", () => { if (!document.hidden) { last = 0; kick(); } });
  const onReduce = () => { auto = !reduce.matches; if (reduce.matches) { moving = false; shape = shapeOf(R[idx]); } render(); kick(); };
  if (reduce.addEventListener) reduce.addEventListener("change", onReduce);

  hero.classList.add("ha-on");
  turn(V.phi);
  holdAt = performance.now();
  // the opening (1 Dec 2026, Kai: "animations should play when the pages first load"): the lot starts empty and the
  // first reading rises floor by floor from the ground, its words arriving once it stands; then the readings turn as
  // before. Under reduced motion it simply stands, as the still does.
  if (!reduce.matches) {
    shape = { fp: R[0].fp.map(p => p.slice()), h: 0, n: 0, z: R[0].z };
    from = { fp: shape.fp.map(p => p.slice()), h: 0, n: 0, z: R[0].z };
    to = idx = 0;
    moving = opening = true;
    moveAt = performance.now() + 350;
    readingLabel.g.classList.add("swap");
  }
  mark();
  render();
  kick();
})();
