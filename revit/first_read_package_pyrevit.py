# -*- coding: utf-8 -*-
"""First Read: open a package in Revit (29 Nov 2026, the generalist plan's WP9, parts 2 and 3).

A package (package.json, written by `python -m ffm package --out <run folder>`) is what a developer, a homeowner or
a cohousing group hands to an architect. This script reads it and builds what the architect starts from, with
nothing typed:

  1 site       the lot as a toposolid (flat: the package carries no elevations yet), its lot lines and the setback
               envelope as model lines, and, in a project this script made, the address in Project Information
  2 blocks     one generic mass per block in the package, at its place and level, with the block's id in Mark and its
               schedule row's id in Comments ("P02 | Two-bedroom | ..."), so a mass and a row name each other
  3 schedule   a Mass schedule sorted by Comments, one group per schedule row, with the count of blocks in each
  4 check      first_read_package_result.json beside the package: every schedule row with the area the owner asked
               for and the area of the masses that carry its id, read back from the model, and their difference

Each stage runs in its own transaction, so a later failure never loses an earlier result; the result file lists the
stages and any traceback. Run it the same three ways as ffm_massing_pyrevit.py:

  $env:FIRST_READ_PACKAGE = "C:\\...\\outputs\\<site>\\<run>\\package.json"
  $env:FFM_SAVE_AS        = "C:\\...\\first_read_package.rvt"        # optional
  $env:FFM_TEMPLATE       = "C:\\...\\template.rte"                  # optional
  pyrevit run C:\\...\\revit\\first_read_package_pyrevit.py --revit=2026

What it does not do yet, said so the gap is not read as done: the site is flat; the lots of an assembly are drawn as
one outline; the asked area is in each mass's Comments and in the result file, not in a schedule column (that needs a
shared parameter); editing a mass in Revit does not write back to the package.

Units: the package is metres with the origin at the front-left lot corner (x along the frontage, y into the lot,
z up); Revit works in feet. IronPython 2.7 and CPython 3 compatible: no f-strings, no annotations.
"""

import glob
import json
import os
import traceback

import clr
clr.AddReference("RevitAPI")
clr.AddReference("RevitAPIUI")

from System.Collections.Generic import List  # noqa: E402
from Autodesk.Revit.DB import (  # noqa: E402
    BuiltInCategory, BuiltInParameter, CurveLoop, DirectShape, ElementId, FilteredElementCollector,
    GeometryCreationUtilities, GeometryObject, Level, Line, Plane, SaveAsOptions, ScheduleFieldType, ScheduleSortGroupField,
    SketchPlane, Transaction, UnitSystem, ViewSchedule, XYZ,
)

FT_PER_M = 1.0 / 0.3048
SCHEMA = "first-read.package/1"
RESULT_NAME = "first_read_package_result.json"

uiapp = __revit__  # noqa: F821  (injected by pyRevit / RevitPythonShell)
app = uiapp.Application


def m(x):
    return float(x) * FT_PER_M


def id_value(el):
    try:
        v = el.Id.Value
    except Exception:
        v = el.Id.IntegerValue
    return int(v)


def set_param(el, bip, text):
    try:
        p = el.get_Parameter(bip)
        if p and not p.IsReadOnly:
            p.Set(text)
            return True
    except Exception:
        pass
    return False


def pick_package():
    env = os.environ.get("FIRST_READ_PACKAGE")
    if env and os.path.exists(env):
        return env
    try:
        from pyrevit import forms
        path = forms.pick_file(file_ext="json", title="Pick package.json from the First Read run")
        if path:
            return path
    except Exception:
        pass
    return None


def new_document():
    env = os.environ.get("FFM_TEMPLATE")
    if env and os.path.exists(env):
        return app.NewProjectDocument(env), "template " + os.path.basename(env)
    try:
        return app.NewProjectDocument(UnitSystem.Metric), "Revit default metric template"
    except Exception:
        pass
    root = r"C:\ProgramData\Autodesk\RVT {0}\Templates".format(app.VersionNumber)
    cands = glob.glob(os.path.join(root, "*", "*.rte")) + glob.glob(os.path.join(root, "*.rte"))
    cands.sort(key=lambda p: (0 if "metric" in p.lower() else 1, len(p)))
    for c in cands:
        try:
            return app.NewProjectDocument(c), "template " + os.path.basename(c)
        except Exception:
            continue
    raise Exception("Could not create a new project: set FFM_TEMPLATE to an .rte path.")


class Stage(object):
    def __init__(self, doc, result):
        self.doc, self.result = doc, result

    def run(self, name, fn):
        t = Transaction(self.doc, "First Read " + name)
        t.Start()
        try:
            out = fn()
            t.Commit()
            self.result["stages"][name] = "ok"
            return out
        except Exception:
            t.RollBack()
            self.result["stages"][name] = "failed"
            self.result["errors"].append({"stage": name, "traceback": traceback.format_exc()})
            return None


def first_level(doc):
    levels = list(FilteredElementCollector(doc).OfClass(Level))
    levels.sort(key=lambda lv: lv.Elevation)
    return levels[0] if levels else None


def loop_from_polygon(poly, z_ft=0.0):
    pts = [XYZ(m(p[0]), m(p[1]), z_ft) for p in poly]
    loop = CurveLoop()
    for i in range(len(pts)):
        a, b = pts[i], pts[(i + 1) % len(pts)]
        if a.DistanceTo(b) > 1e-6:
            loop.Append(Line.CreateBound(a, b))
    return loop


def model_lines(doc, poly, z_ft, label):
    sp = SketchPlane.Create(doc, Plane.CreateByNormalAndOrigin(XYZ.BasisZ, XYZ(0, 0, z_ft)))
    made = []
    pts = [XYZ(m(p[0]), m(p[1]), z_ft) for p in poly]
    for i in range(len(pts)):
        a, b = pts[i], pts[(i + 1) % len(pts)]
        if a.DistanceTo(b) > 1e-6:
            mc = doc.Create.NewModelCurve(Line.CreateBound(a, b), sp)
            set_param(mc, BuiltInParameter.ALL_MODEL_INSTANCE_COMMENTS, label)
            made.append(mc)
    return made


# ---------------------------------------------------------------- stage 1: the site

def stage_site(doc, pkg, stamp, created, result):
    lot = pkg.get("lot") or {}
    poly = lot.get("polygon_m")
    if not poly or len(poly) < 3:
        raise Exception("The package carries no lot outline (lot.polygon_m): run the rules with a massing first.")
    level = first_level(doc)
    z = level.Elevation if level is not None else 0.0
    out = {"toposolid": None, "lot_lines": 0, "envelope_lines": 0, "flat": True}
    # the toposolid: Revit 2024 and later; an older Revit keeps the lot lines and says so
    try:
        from Autodesk.Revit.DB import Toposolid, ToposolidType
        ttype = FilteredElementCollector(doc).OfClass(ToposolidType).FirstElementId()
        if level is None or ttype == ElementId.InvalidElementId:
            raise Exception("no level or no toposolid type in this project")
        loops = List[CurveLoop]()
        loops.Add(loop_from_polygon(poly, z))
        topo = Toposolid.Create(doc, loops, ttype, level.Id)
        set_param(topo, BuiltInParameter.ALL_MODEL_INSTANCE_COMMENTS, "First Read site | flat: no elevations in the package | " + stamp)
        set_param(topo, BuiltInParameter.ALL_MODEL_MARK, "SITE")
        out["toposolid"] = id_value(topo)
    except Exception:
        result["errors"].append({"stage": "site: toposolid", "traceback": traceback.format_exc()})
    out["lot_lines"] = len(model_lines(doc, poly, z, "First Read lot line | " + stamp))
    env = (pkg.get("envelope") or {}).get("polygon")
    if env and len(env) >= 3:
        out["envelope_lines"] = len(model_lines(doc, env, z, "First Read setback envelope | " + stamp))
    if created:      # a project this script made; never the Project Information of a model someone has open
        try:
            info = doc.ProjectInformation
            site = pkg.get("site") or {}
            zoning = pkg.get("zoning") or {}
            info.Address = str(site.get("address") or "")
            info.Name = "First Read: " + str(site.get("address") or site.get("id") or "site")
            info.Status = "Zoning read: {0} ({1}) | rules as of {2} | stamp {3}".format(
                zoning.get("district") or "not set", "tested, not in force" if zoning.get("basis") == "tested" else "in force",
                (pkg.get("run") or {}).get("as_of"), (pkg.get("run") or {}).get("stamp"))
        except Exception:
            result["errors"].append({"stage": "site: project information", "traceback": traceback.format_exc()})
    result["site"] = out
    return out


# ---------------------------------------------------------------- stage 2: the blocks

def stage_blocks(doc, pkg, stamp, result):
    rows = dict((r.get("id"), r) for r in pkg.get("schedule") or [])
    level = first_level(doc)
    z0 = level.Elevation if level is not None else 0.0
    made = []
    for b in pkg.get("blocks") or []:
        try:
            x, y, w, d = float(b["x"]), float(b["y"]), float(b["w"]), float(b["d"])
            h = float(b.get("height_m") or 3.0)
            if w <= 0 or d <= 0 or h <= 0:
                continue
            poly = [(x, y), (x + w, y), (x + w, y + d), (x, y + d)]
            loops = List[CurveLoop]()
            loops.Add(loop_from_polygon(poly, z0 + m(b.get("z_m") or 0.0)))
            # a hair under the floor height, so stacked blocks do not share a face
            solid = GeometryCreationUtilities.CreateExtrusionGeometry(loops, XYZ.BasisZ, m(h) * 0.98)
            ds = DirectShape.CreateElement(doc, ElementId(BuiltInCategory.OST_Mass))
            ds.ApplicationId = "first-read"
            ds.ApplicationDataId = str(b.get("id"))
            shapes = List[GeometryObject]()
            shapes.Add(solid)
            ds.SetShape(shapes)
            row = rows.get(b.get("schedule_id"))
            if row:
                asked = row.get("area_m2")
                label = "{0} | {1} | asked {2} m2 in all".format(row.get("id"), row.get("label"), asked if asked is not None else "not set")
            else:
                label = "-- | {0} | not in the program".format(b.get("label") or b.get("block"))
            set_param(ds, BuiltInParameter.ALL_MODEL_INSTANCE_COMMENTS, label)
            set_param(ds, BuiltInParameter.ALL_MODEL_MARK, str(b.get("id")))
            made.append({"id": b.get("id"), "schedule_id": b.get("schedule_id"), "element": id_value(ds), "area_m2": round(w * d, 1)})
        except Exception:
            result["errors"].append({"stage": "blocks: " + str(b.get("id")), "traceback": traceback.format_exc()})
    if not made and (pkg.get("blocks") or []):
        raise Exception("No block could be built.")
    result["blocks"] = len(made)
    return made


# ---------------------------------------------------------------- stage 3: the schedule

def stage_schedule(doc, pkg, result):
    vs = ViewSchedule.CreateSchedule(doc, ElementId(BuiltInCategory.OST_Mass))
    try:
        vs.Name = "First Read program (masses by schedule row)"
    except Exception:
        pass
    definition = vs.Definition
    wanted = [BuiltInParameter.ALL_MODEL_INSTANCE_COMMENTS, BuiltInParameter.ALL_MODEL_MARK]
    fields = {}
    for sf in definition.GetSchedulableFields():
        if sf.FieldType != ScheduleFieldType.Instance:
            continue
        for bip in wanted:
            if sf.ParameterId == ElementId(bip) and bip not in fields:
                fields[bip] = definition.AddField(sf)
    try:
        count = definition.AddField(ScheduleFieldType.Count)
    except Exception:
        count = None
    comments = fields.get(BuiltInParameter.ALL_MODEL_INSTANCE_COMMENTS)
    if comments is not None:
        sg = ScheduleSortGroupField(comments.FieldId)
        sg.ShowHeader = True
        definition.AddSortGroupField(sg)
        try:
            comments.ColumnHeading = "Schedule row"
        except Exception:
            pass
    mark = fields.get(BuiltInParameter.ALL_MODEL_MARK)
    if mark is not None:
        try:
            mark.ColumnHeading = "Block"
        except Exception:
            pass
    out = {"view": id_value(vs), "fields": len(fields) + (1 if count is not None else 0)}
    result["schedule"] = out
    return out


# ---------------------------------------------------------------- stage 4: the check

def check_rows(pkg, made):
    """Each schedule row: the area asked for, and the area of the masses built with its id, read from what was built."""
    out = []
    for r in pkg.get("schedule") or []:
        mine = [b for b in (made or []) if b.get("schedule_id") == r.get("id")]
        drawn = round(sum(b["area_m2"] for b in mine), 1)
        asked = r.get("area_m2")
        diff = round(drawn - float(asked), 1) if asked is not None else None
        out.append({"id": r.get("id"), "label": r.get("label"), "asked_m2": asked, "built_m2": drawn, "masses": len(mine),
                    "difference_m2": diff, "flag": (None if diff is None or abs(diff) <= max(1.0, 0.02 * float(asked)) else ("short" if diff < 0 else "over")),
                    "no_mass": len(mine) == 0})
    return out


def main():
    result = {"ok": False, "mode": None, "stages": {}, "errors": []}
    path = pick_package()
    if not path:
        result["errors"].append({"stage": "input", "traceback": "No package.json found: set FIRST_READ_PACKAGE or pick the file."})
        print(json.dumps(result, indent=2))
        return result
    folder = os.path.dirname(os.path.abspath(path))
    with open(path, "r") as fh:
        pkg = json.load(fh)
    result["package"] = path
    if pkg.get("schema") != SCHEMA:
        result["errors"].append({"stage": "input", "traceback": "The file says it is {0}; this script reads {1}.".format(pkg.get("schema"), SCHEMA)})
        print(json.dumps(result, indent=2))
        return result
    run = pkg.get("run") or {}
    stamp = "first read stamp {0} | rules as of {1} | {2} / {3}".format(run.get("stamp"), run.get("as_of"), run.get("site_id"), run.get("option_id"))
    result["stamp"] = run.get("stamp")
    result["made"] = pkg.get("made")

    uidoc = uiapp.ActiveUIDocument
    created = False
    if uidoc is not None and uidoc.Document is not None:
        doc = uidoc.Document
        result["mode"] = "active document: " + (doc.Title or "untitled")
    else:
        doc, how = new_document()
        created = True
        result["mode"] = "new project (headless), " + how

    st = Stage(doc, result)
    site = st.run("site", lambda: stage_site(doc, pkg, stamp, created, result))
    made = st.run("blocks", lambda: stage_blocks(doc, pkg, stamp, result))
    st.run("schedule", lambda: stage_schedule(doc, pkg, result))
    result["rows"] = check_rows(pkg, made)
    result["ok"] = bool(site) and result["stages"].get("site") == "ok" and result["stages"].get("blocks") == "ok"

    save_as = os.environ.get("FFM_SAVE_AS")
    if result["ok"] and (save_as or created):
        if not save_as:
            save_as = os.path.join(folder, "first_read_package.rvt")
        try:
            so = SaveAsOptions()
            so.OverwriteExistingFile = True
            doc.SaveAs(save_as, so)
            result["saved_as"] = save_as
        except Exception:
            result["errors"].append({"stage": "save", "traceback": traceback.format_exc()})
    if created:
        try:
            doc.Close(False)
        except Exception:
            pass
    try:
        with open(os.path.join(folder, RESULT_NAME), "w") as fh:
            json.dump(result, fh, indent=2)
    except Exception:
        result["errors"].append({"stage": "result", "traceback": traceback.format_exc()})
    print(json.dumps(result, indent=2))
    return result


main()
