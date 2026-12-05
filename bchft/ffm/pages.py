"""Build the web UI as a static site, for GitHub Pages: `python -m ffm pages --out _site`.

GitHub Pages serves files only, so the page cannot call the Python server. The static build gives it
two things instead:

  data/     the inputs (sites, options, the rule list) and every committed run (ledger, massing,
            memo, diff) as plain files, so the page opens past runs the moment it loads
  engine/   the engine's own source files (ffm/*.py and rules/*.json), which the page loads into
            Pyodide, the WebAssembly build of CPython, so *Run the rules* runs the same code in the
            browser. Nothing is uploaded; a browser run is kept in the tab and can be downloaded.

The engine stays dependency-free; Pyodide is fetched by the page from a CDN at run time and only in
this build. Files built from an office template (the Revit result, the sheet exports) are never
copied, whatever is on disk.
"""

from __future__ import annotations

import json
import posixpath
import re
import shutil
from datetime import datetime
from pathlib import Path

from . import __version__
from .ui import server as ui

PYODIDE_URL = "https://cdn.jsdelivr.net/pyodide/v314.0.7/full/pyodide.js"
ENGINE_FILES = ["ffm/__init__.py", "ffm/rules_loader.py", "ffm/checks.py", "ffm/engine.py", "ffm/massing.py", "ffm/memo.py",
                "ffm/osm.py", "ffm/lookup.py", "ffm/suggest.py", "ffm/proforma.py", "ffm/predev.py", "ffm/propose.py", "ffm/layout.py",
                "ffm/boundary.py", "ffm/parcel_shapes.py"]
RUN_FILES_PUBLIC = ["ledger.json", "massing.json", "massing.svg", "diff.json", "proforma.json", "layout.json", "predev.json", "decisions.json",
                    "stacking.svg", "plans.svg", "elevations.svg", "axon.svg", "site-plan.svg", "memo.md", "memo.html", "ffm_sheet_notes.json"]


def _write_json(path: Path, obj) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(obj, ensure_ascii=False, indent=1), encoding="utf-8")


ASSET_REFS = ("app.css", "brand.css", "site.css", "site.js")

# The tool's scripts are native ES modules (16 Nov 2026: app.js split up). main.js is the entry; the rest are found
# by following its imports, static and import(), so a module nothing reaches is not published.
MODULE_ENTRY = "main.js"
_IMPORT = re.compile(r"""(?:\bfrom\s*|\bimport\s*\(\s*|^\s*import\s+)["'](\.{1,2}/[^"']+)["']""", re.M)


def module_graph(static_dir: Path, entry: str = MODULE_ENTRY) -> list[str]:
    """Every module the entry reaches, as paths relative to static_dir (POSIX), the entry first."""
    seen: list[str] = []
    todo = [entry]
    while todo:
        rel = todo.pop(0)
        if rel in seen:
            continue
        p = static_dir / rel
        if not p.is_file():
            raise FileNotFoundError(f"{rel} is imported but does not exist")
        seen.append(rel)
        base = posixpath.dirname(rel)
        for spec in _IMPORT.findall(p.read_text(encoding="utf-8")):
            todo.append(posixpath.normpath(posixpath.join(base, spec)))
    return seen


def _file_version(p: Path) -> str:
    import hashlib
    return hashlib.sha256(p.read_bytes()).hexdigest()[:10]


def import_map(static_dir: Path, modules: list[str]) -> dict:
    """Each module's URL with a hash of its own contents, so a browser holding last deploy's modules fetches exactly
    the ones that changed and never runs an old module beside a new one. Specifiers are resolved against the page's
    URL, which is also where every relative import between the modules lands."""
    return {"imports": {f"./{m}": f"./{m}?v={_file_version(static_dir / m)}" for m in modules}}


def _build_version(static_dir: Path) -> str:
    """A short hash of the scripts and styles the pages load: it changes when any of them does."""
    import hashlib
    h = hashlib.sha256()
    for name in ASSET_REFS:
        p = static_dir / name
        if p.exists():
            h.update(name.encode()); h.update(p.read_bytes())
    return h.hexdigest()[:10]


def _versioned(html: str, v: str) -> str:
    """`src="site.js"` and `href="site.css"` become `site.css?v=<hash>`; the local server keeps the plain names. The
    tool's modules have their own hashes (import_map)."""
    for name in ASSET_REFS:
        html = html.replace(f'src="{name}"', f'src="{name}?v={v}"').replace(f'href="{name}"', f'href="{name}?v={v}"')
    return html


def _clear(out: Path) -> None:
    """Empty the output folder but keep a .git inside it, so a checkout of the gh-pages branch can
    be rebuilt in place and pushed."""
    for child in out.iterdir():
        if child.name == ".git":
            continue
        if child.is_dir():
            shutil.rmtree(child)
        else:
            child.unlink()


# ---------------------------------------------------------------- the passcode gate (30 Nov 2026)

GATE_FILE = "site-gate.json"       # at the repository root: {"salt", "sha256", "note"}; absent means the site is open
GATE_KEY = "first-read.gate"

_GATE_SNIPPET = """<style id="fr-gate-style">html.fr-locked body>*:not(#fr-gate){display:none!important}
#fr-gate{position:fixed;inset:0;display:flex;align-items:center;justify-content:center;background:#f4f1ea;color:#1c2430;font:15px/1.5 system-ui,-apple-system,"Segoe UI",sans-serif;z-index:99999;padding:16px}
#fr-gate form{width:min(380px,100%);background:#fff;border:1px solid #d9d4c7;border-radius:6px;padding:22px;box-shadow:0 10px 30px rgba(20,30,40,.12)}
#fr-gate h1{margin:0 0 6px;font:600 22px/1.2 Georgia,serif}#fr-gate p{margin:0 0 14px;color:#5b6470;font-size:13px}
#fr-gate label{display:block;font-size:12px;font-weight:600;margin-bottom:4px}
#fr-gate input{width:100%;box-sizing:border-box;padding:9px 10px;border:1px solid #b9b3a4;border-radius:4px;font:inherit}
#fr-gate button{margin-top:12px;padding:9px 16px;border:0;border-radius:999px;background:#1c2430;color:#fff;font:600 14px/1 inherit;cursor:pointer}
#fr-gate .fr-err{color:#a12a22;font-size:13px;margin:10px 0 0;min-height:1.2em}</style>
<script id="fr-gate-script">(function(){var G=__GATE__,K="__KEY__";
function kept(){try{return localStorage.getItem(K)===G.sha256}catch(e){return false}}
if(kept())return;var root=document.documentElement;root.classList.add("fr-locked");
function hex(buf){return Array.prototype.map.call(new Uint8Array(buf),function(b){return("0"+b.toString(16)).slice(-2)}).join("")}
function show(){if(document.getElementById("fr-gate"))return;var d=document.createElement("div");d.id="fr-gate";
d.innerHTML='<form autocomplete="off"><h1>First Read</h1><p>This site is closed for a test. Enter the passcode you were given.</p><label for="fr-pass">Passcode</label><input id="fr-pass" type="password" autocomplete="off" autofocus><button type="submit">Open</button><p class="fr-err" role="alert"></p></form>';
document.body.appendChild(d);var f=d.querySelector("form"),err=d.querySelector(".fr-err"),inp=d.querySelector("input");
f.addEventListener("submit",function(e){e.preventDefault();var v=inp.value.trim();
if(!window.crypto||!crypto.subtle){err.textContent="This browser cannot check the passcode (it needs a secure page).";return}
crypto.subtle.digest("SHA-256",new TextEncoder().encode(G.salt+v)).then(function(b){
if(hex(b)===G.sha256){try{localStorage.setItem(K,G.sha256)}catch(x){}root.classList.remove("fr-locked");d.remove()}
else{err.textContent="That is not the passcode.";inp.select()}})})}
if(document.body)show();else document.addEventListener("DOMContentLoaded",show)})();</script>"""


def gate_hash(passcode: str, salt: str) -> str:
    import hashlib
    return hashlib.sha256((salt + passcode.strip()).encode("utf-8")).hexdigest()


def read_gate(root: Path | None = None) -> dict | None:
    """The site's gate, {"salt", "sha256"}, from site-gate.json at the repository root; None where the site is open."""
    # BCHFT is published under First Read's site, so it is closed by the same file: its own folder first, then the
    # repository root one level up
    roots = [root] if root else [ui.ROOT, ui.ROOT.parent]
    path = next((r / GATE_FILE for r in roots if (r / GATE_FILE).exists()), None)
    if path is None:
        return None
    g = json.loads(path.read_text(encoding="utf-8"))
    return {"salt": str(g["salt"]), "sha256": str(g["sha256"])} if g.get("salt") and g.get("sha256") else None


def _gated(html: str, gate: dict | None) -> str:
    """The page with the passcode gate at the top of its head, where the site is closed. The gate hides the page until
    the passcode's hash matches; it keeps casual visitors out and nothing more: the files are still served, and the
    repository is public, so it is not a protection for anything confidential."""
    if not gate:
        return html
    snippet = _GATE_SNIPPET.replace("__GATE__", json.dumps(gate)).replace("__KEY__", GATE_KEY)
    m = re.search(r"<head[^>]*>", html, re.I)
    if not m:
        raise RuntimeError("a page has no <head> to put the gate in")
    return html[:m.end()] + "\n" + snippet + html[m.end():]



# ---------------------------------------------------------------- the way back to First Read (1 Dec 2026)

PARENT_URL = "../"                 # BCHFT is published in a folder of First Read's site
_PARENT_LINK = '    <a href="{url}" title="First Read, the general tool this funding check is a specialist case of">The general tool</a>\n  </nav>'


def _with_parent(html: str, parent_url: str | None) -> str:
    """A site page with a link to First Read at the end of its navigation. Only the published build has one: run on
    its own machine the funding check has no site above it."""
    if not parent_url or "</nav>" not in html:
        return html
    return html.replace("  </nav>", _PARENT_LINK.format(url=parent_url), 1) if "  </nav>" in html else html


GENERAL_LOCAL = "http://127.0.0.1:8765/app.html"   # the tool's "Switch to the general tool", run on this machine


def _with_general(html: str, parent_url: str | None) -> str:
    """The tool with its "Switch to the general tool" pointed at First Read's tool beside it (5 Dec 2026). Run on this
    machine the link opens First Read's own local server, which runs on its own port."""
    if not parent_url:
        return html
    return html.replace(f'href="{GENERAL_LOCAL}"', f'href="{parent_url}app.html"')


def build(out: Path, pyodide_url: str = PYODIDE_URL, parent_url: str | None = PARENT_URL) -> dict:
    out = Path(out)
    if out.exists():
        _clear(out)
    (out / "data").mkdir(parents=True, exist_ok=True)
    n = 0
    gate = read_gate()

    # the tool as app.html, with the static configuration injected where index.html leaves a marker; the
    # home page as index.html, so the site opens on it (the local server routes them the same way)
    html = (ui.STATIC_DIR / "index.html").read_text(encoding="utf-8")
    config = {"pyodide_url": pyodide_url, "built_at": datetime.now().isoformat(timespec="seconds"), "engine_version": __version__}
    marker = "<!-- static-config -->"
    if marker not in html:
        raise RuntimeError("index.html has no <!-- static-config --> marker")
    # the tool's modules: each named by a hash of its own contents through an import map, which must come before
    # the first module script; the entry's own tag carries its hash too
    modules = module_graph(ui.STATIC_DIR)
    imap = import_map(ui.STATIC_DIR, modules)
    entry_tag = f'<script type="module" src="{MODULE_ENTRY}"></script>'
    if entry_tag not in html:
        raise RuntimeError(f"index.html does not load {MODULE_ENTRY} as a module")
    html = html.replace(entry_tag, f'<script type="module" src="{imap["imports"]["./" + MODULE_ENTRY][2:]}"></script>')
    html = html.replace(marker, f"<script>window.FFM_STATIC = {json.dumps(config)};</script>\n"
                                f'<script type="importmap">{json.dumps(imap, indent=1)}</script>')
    for m in modules:
        (out / m).parent.mkdir(parents=True, exist_ok=True)
        shutil.copy(ui.STATIC_DIR / m, out / m)
        n += 1
    # the build's own record, fetched by the page with the cache bypassed: a page served from an old cache
    # (Pages keeps HTML for ten minutes, browsers longer) sees a newer build here and reloads itself once
    _write_json(out / "data" / "build.json", {"built_at": config["built_at"], "engine_version": __version__})
    # every page names its scripts and styles with the build's version, so a browser that cached the last
    # deploy's files (Pages serves them with max-age=600, and browsers keep them longer) fetches the new ones
    v = _build_version(ui.STATIC_DIR)
    (out / "app.html").write_text(_gated(_versioned(_with_general(html, parent_url), v), gate), encoding="utf-8")
    home = _with_parent((ui.STATIC_DIR / "home.html").read_text(encoding="utf-8"), parent_url)
    (out / "index.html").write_text(_gated(_versioned(home, v), gate), encoding="utf-8")
    n += 2
    for name in ui.SITE_PAGES[1:] + ui.SITE_FILES:
        if name.endswith(".html"):
            page = _with_parent((ui.STATIC_DIR / name).read_text(encoding="utf-8"), parent_url)
            (out / name).write_text(_gated(_versioned(page, v), gate), encoding="utf-8")
        else:
            shutil.copy(ui.STATIC_DIR / name, out / name)
        n += 1
    shutil.copytree(ui.STATIC_DIR / "brand", out / "brand")
    n += len(list((out / "brand").iterdir()))
    (out / ".nojekyll").write_text("", encoding="utf-8")

    # inputs
    sites = ui.list_sites()
    _write_json(out / "data" / "sites.json", sites)
    (out / "data" / "sites").mkdir(exist_ok=True)
    for s in sites:
        shutil.copy(ui.SITES_DIR / s["file"], out / "data" / "sites" / f"{s['id']}.json")
        n += 1
    options = [{k: v for k, v in o.items() if k != "for_site"} for o in ui.list_options(None)]
    _write_json(out / "data" / "options.json", options)
    (out / "data" / "options").mkdir(exist_ok=True)
    for o in options:
        shutil.copy(ui.OPTIONS_DIR / o["file"], out / "data" / "options" / f"{o['id']}.json")
        n += 1
    _write_json(out / "data" / "rules.json", ui.list_rules(None))
    n += 3

    # runs: everything committed, nothing from an office template
    runs = []
    for s in sites:
        for r in ui.list_runs(s["id"]):
            r = dict(r)
            r["folder_abs"] = None
            r["revit"] = None
            src = ui.OUTPUTS_DIR / s["id"] / r["folder"]
            dst = out / "data" / "runs" / s["id"] / r["folder"]
            dst.mkdir(parents=True, exist_ok=True)
            for name in RUN_FILES_PUBLIC:
                if (src / name).exists():
                    shutil.copy(src / name, dst / name)
                    n += 1
            runs.append(r)
    runs.sort(key=lambda r: r["written"], reverse=True)
    _write_json(out / "data" / "runs.json", runs)

    # the engine, for Pyodide
    files = list(ENGINE_FILES) + [f"rules/{p.name}" for p in sorted((ui.ROOT / "rules").glob("*.json"))]
    for f in files:
        dst = out / "engine" / f
        dst.parent.mkdir(parents=True, exist_ok=True)
        shutil.copy(ui.ROOT / f, dst)
        n += 1
    _write_json(out / "data" / "engine-files.json", files)
    return {"out": str(out), "files": n, "sites": len(sites), "options": len(options), "runs": len(runs)}
