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

Which script: this one is for an architect starting design from a package (site, levels, blocks, schedule). The
older `ffm_massing_pyrevit.py` builds the two masses and the annotated sheet FFM-01 for the memo; it needs no package.

What it does not do yet, said so the gap is not read as done: the site is flat (the package carries no elevations);
true north and the survey point are not set; the masses are DirectShapes, so Revit's Mass Floors do not apply to them
and the floor area is the schedule's FR Block m2, not a native one; a block turned in Revit is read back by its
bounding box, so its area reads large.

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


# ---------------------------------------------------------------- the parameters the blocks and the schedule share

# name, kind: the instance parameters bound to the Mass category, so a block's row, its asked area and its own area
# are columns of the schedule and stay with the mass when an architect moves or copies it
FR_PARAMS = [("FR Row", "text"), ("FR Program", "text"), ("FR Level", "text"), ("FR Asked m2", "number"), ("FR Block m2", "number")]


def stage_parameters(doc, folder, result):
    """Binds FR_PARAMS to the Mass category from a shared parameter file written beside the package (the application's
    own shared parameter file is put back afterwards). Returns the names bound."""
    from Autodesk.Revit.DB import ExternalDefinitionCreationOptions, GroupTypeId, SpecTypeId
    previous = app.SharedParametersFilename
    path = os.path.join(folder, "first_read_shared_parameters.txt")
    if not os.path.exists(path):
        open(path, "w").close()
    bound = []
    try:
        app.SharedParametersFilename = path
        spf = app.OpenSharedParameterFile()
        group = spf.Groups.get_Item("First Read") or spf.Groups.Create("First Read")
        cats = app.Create.NewCategorySet()
        cats.Insert(doc.Settings.Categories.get_Item(BuiltInCategory.OST_Mass))
        for name, kind in FR_PARAMS:
            definition = group.Definitions.get_Item(name)
            if definition is None:
                definition = group.Definitions.Create(ExternalDefinitionCreationOptions(name, SpecTypeId.String.Text if kind == "text" else SpecTypeId.Number))
            binding = app.Create.NewInstanceBinding(cats)
            if doc.ParameterBindings.Insert(definition, binding, GroupTypeId.Data) or doc.ParameterBindings.ReInsert(definition, binding, GroupTypeId.Data):
                bound.append(name)
    finally:
        try:
            app.SharedParametersFilename = previous or ""
        except Exception:
            pass
    result["parameters"] = bound
    if len(bound) < len(FR_PARAMS):
        raise Exception("Only {0} of {1} parameters could be bound to the Mass category.".format(len(bound), len(FR_PARAMS)))
    return bound


def set_named(el, name, value):
    try:
        p = el.LookupParameter(name)
        if p is not None and not p.IsReadOnly and value is not None:
            p.Set(value)
            return True
    except Exception:
        pass
    return False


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
    # an assembly: each lot's own outline, so the lot lines between them are in the model too
    out["lots"] = 0
    for part in lot.get("lots_m") or []:
        ring = part.get("polygon_m")
        if ring and len(ring) >= 3:
            model_lines(doc, ring, z, "First Read lot of the assembly | {0} | {1}".format(part.get("address"), stamp))
            out["lots"] += 1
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

def clear_previous(doc):
    """The masses an earlier run of this script left in the model, removed before building again: a second run on an
    open model doubled every block, and the read-back then counted both (1 Dec 2026)."""
    old = [ds.Id for ds in FilteredElementCollector(doc).OfClass(DirectShape) if ds.ApplicationId == "first-read"]
    for eid in old:
        doc.Delete(eid)
    return len(old)


def levels_for(doc, pkg, z0):
    """A Level for every floor the package's blocks stand on, named after the floor ("FR Ground floor", "FR Level 2"),
    made where the model has none within a centimetre of that height. Returns how many were made."""
    have = [lv.Elevation for lv in FilteredElementCollector(doc).OfClass(Level)]
    names = {}
    for b in pkg.get("blocks") or []:
        if b.get("z_m") is not None:
            names.setdefault(round(float(b["z_m"]), 3), b.get("level_name") or "Level {0}".format(b.get("level")))
    made = 0
    for z in sorted(names):
        elev = z0 + m(z)
        if any(abs(e - elev) < m(0.01) for e in have):
            continue
        lv = Level.Create(doc, elev)
        for i in range(0, 20):
            try:
                lv.Name = "FR {0}".format(names[z]) if i == 0 else "FR {0} ({1})".format(names[z], i)
                break
            except Exception:
                continue
        have.append(elev)
        made += 1
    return made


def stage_blocks(doc, pkg, stamp, result):
    rows = dict((r.get("id"), r) for r in pkg.get("schedule") or [])
    level = first_level(doc)
    z0 = level.Elevation if level is not None else 0.0
    result["removed_from_an_earlier_run"] = clear_previous(doc)
    try:
        result["levels_made"] = levels_for(doc, pkg, z0)
    except Exception:
        result["errors"].append({"stage": "blocks: levels", "traceback": traceback.format_exc()})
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
            set_named(ds, "FR Row", str(row.get("id")) if row else "--")
            set_named(ds, "FR Program", str(row.get("label") if row else (b.get("label") or b.get("block") or "")))
            set_named(ds, "FR Level", str(b.get("level_name") or b.get("level") or ""))
            set_named(ds, "FR Asked m2", float(row["area_m2"]) if row and row.get("area_m2") is not None else None)
            set_named(ds, "FR Block m2", round(w * d, 1))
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
    schedulable = list(definition.GetSchedulableFields())
    # the row, the program, the level, then the asked area beside the block's own, where the parameters were bound
    named = {}
    for name, _kind in FR_PARAMS:
        for sf in schedulable:
            try:
                if sf.GetName(doc) == name and name not in named:
                    named[name] = definition.AddField(sf)
            except Exception:
                continue
    if "FR Row" in named:
        sgr = ScheduleSortGroupField(named["FR Row"].FieldId)
        sgr.ShowHeader = True
        sgr.ShowFooter = True
        definition.AddSortGroupField(sgr)
        try:
            from Autodesk.Revit.DB import ScheduleFieldDisplayType
            named["FR Block m2"].DisplayType = ScheduleFieldDisplayType.Totals
            definition.ShowGrandTotal = True
        except Exception:
            pass
    for sf in schedulable:
        if sf.FieldType != ScheduleFieldType.Instance:
            continue
        for bip in wanted:
            if sf.ParameterId == ElementId(bip) and bip not in fields and not (named and bip == BuiltInParameter.ALL_MODEL_INSTANCE_COMMENTS):
                fields[bip] = definition.AddField(sf)
    result["schedule_columns"] = sorted(named.keys())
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


def read_back(doc, pkg):
    """The blocks as they stand in the model now: every mass this script made (found by its application id), with the
    row its FR Row parameter names and its place and size from its own bounding box, in the package's metres. This is
    what an architect's edits in Revit look like to First Read: a block moved, stretched, copied or given another row."""
    level = first_level(doc)
    z0 = level.Elevation if level is not None else 0.0
    out = []
    for ds in FilteredElementCollector(doc).OfClass(DirectShape):
        try:
            if ds.ApplicationId != "first-read":
                continue
            bb = ds.get_BoundingBox(None)
            if bb is None:
                continue
            row = None
            p = ds.LookupParameter("FR Row")
            if p is not None and p.AsString() not in (None, "", "--"):
                row = p.AsString()
            mark = ds.get_Parameter(BuiltInParameter.ALL_MODEL_MARK)
            w, d = (bb.Max.X - bb.Min.X) / FT_PER_M, (bb.Max.Y - bb.Min.Y) / FT_PER_M
            out.append({"id": mark.AsString() if mark is not None else ds.ApplicationDataId, "schedule_id": row, "element": id_value(ds),
                        "x": round(bb.Min.X / FT_PER_M, 2), "y": round(bb.Min.Y / FT_PER_M, 2), "w": round(w, 2), "d": round(d, 2),
                        "z_m": round((bb.Min.Z - z0) / FT_PER_M, 2), "height_m": round((bb.Max.Z - bb.Min.Z) / FT_PER_M, 2),
                        "area_m2": round(w * d, 1)})
        except Exception:
            continue
    # what the package said of each block travels back with it (its floor, its kind, its label, the floor height it
    # was given: the mass itself is drawn a hair short so stacked blocks do not share a face)
    was = dict((str(b.get("id")), b) for b in pkg.get("blocks") or [])
    for b in out:
        src = was.get(str(b["id"]))
        if src:
            for k in ("level", "level_name", "block", "label"):
                b[k] = src.get(k)
            if src.get("height_m") is not None:
                b["height_m"] = src["height_m"]
    out.sort(key=lambda b: (b["z_m"], str(b["id"])))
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
    # FIRST_READ_READBACK=1: build nothing; read the blocks as an architect left them in the open model
    only_read = os.environ.get("FIRST_READ_READBACK") in ("1", "true", "yes") and not created
    if only_read:
        site = made = True
        result["mode"] += " (read back only)"
    else:
        st.run("parameters", lambda: stage_parameters(doc, folder, result))
        site = st.run("site", lambda: stage_site(doc, pkg, stamp, created, result))
        made = st.run("blocks", lambda: stage_blocks(doc, pkg, stamp, result))
        st.run("schedule", lambda: stage_schedule(doc, pkg, result))
    # the check reads the model, not what was meant to be built: the masses by their FR Row, sized by their own boxes
    try:
        doc.Regenerate()
    except Exception:
        pass
    back = read_back(doc, pkg)
    result["read_back"] = len(back)
    result["rows"] = check_rows(pkg, back)
    result["ok"] = only_read or (bool(site) and result["stages"].get("site") == "ok" and result["stages"].get("blocks") == "ok")
    try:
        out_pkg = dict(pkg)
        out_pkg["blocks"] = back
        out_pkg["placed"] = [{"id": r["id"], "label": r["label"], "asked_m2": r["asked_m2"], "drawn_m2": r["built_m2"], "blocks": r["masses"],
                              "difference_m2": r["difference_m2"]} for r in result["rows"]]
        out_pkg["read_back"] = {"from": result["mode"], "blocks": len(back)}
        # the read-back is the architect's to send on: it goes back to whoever handed the package over, as the next revision
        sent = pkg.get("made") or {}
        rev = str(sent.get("revision") or "")
        nxt = "R{0}".format(int(rev[1:]) + 1) if (rev[:1] == "R" and rev[1:].isdigit()) else None
        out_pkg["made"] = {"by": sent.get("to"), "role": "architect", "to": sent.get("by"), "on": None, "revision": nxt,
                           "note": "The blocks as they stand in the Revit model, read back by first_read_package_pyrevit.py; replies to {0}.".format(rev or "the package")}
        with open(os.path.join(folder, "package_from_revit.json"), "w") as fh:
            json.dump(out_pkg, fh, indent=2)
        result["package_from_revit"] = os.path.join(folder, "package_from_revit.json")
    except Exception:
        result["errors"].append({"stage": "read back", "traceback": traceback.format_exc()})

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
