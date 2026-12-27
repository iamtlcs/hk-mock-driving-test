"""Recover omitted small footprints and road paint from the streetscape source data.

Run after streetscape.py with the same cache directory and TD geodatabase.
Keep display supplements separate from scored boundaries and ID-indexed survey data.
"""
import json
import sys
from pathlib import Path

import numpy as np
import shapely as sh
from pyogrio.raw import read

SRC = Path(__file__).resolve().parents[1] / "src"
ORIGIN = np.array([837000, 814000])
source = json.loads((Path(sys.argv[1]) / "stadium-skyline.json").read_text())


def load(name):
    return json.loads((SRC / (name + ".json")).read_text())


def drawing():
    for layer in ("DTAD_RD_MARK_LINE", "DTAD_RD_MARK_LINE_C"):
        _, _, raw, fields = read(
            sys.argv[2], layer=layer, columns=["LINETYPE"],
            bbox=(836650, 813930, 837740, 815560),
        )
        for kind, geometry in zip(fields[0], sh.from_wkb(raw)):
            if kind and kind.startswith("RM") and kind[2:].isdigit():
                code = int(kind[2:])
                if code in (1001, 1002, 1003, 1007, 1101, 1102, 1103, 1104, 1105, 1106, 1107, 1109):
                    yield code, sh.transform(sh.force_2d(geometry), lambda p: p - ORIGIN)


def surfaces(triangles):
    return sh.union_all([sh.Polygon(t) for t in triangles])


def infill(key, route, markings):
    mesh = load("streetMeshes")[key]
    street = load("streetscape")[key]
    corridor = sh.union_all([sh.LineString(l["points"]) for l in route["legs"] + route["links"]])
    road = surfaces(mesh["road"])
    pavements = surfaces(mesh["pavement"])
    footprints = load("buildings")[key] + mesh["outerBuildings"] + mesh["skyline"]
    existing = sh.union_all([sh.Polygon(ring).buffer(.35) for _, ring in footprints])
    forbidden = sh.union_all([road, pavements, surfaces(mesh["outerRoad"])]).buffer(.12)
    sh.prepare(forbidden)
    additions = []
    for row in source:
        roof = row["attributes"]["TopHeight"]
        if not roof:
            continue
        for ring in row["geometry"]["rings"]:
            poly = sh.Polygon(np.asarray(ring)[:, :2] - ORIGIN)
            if poly.exterior.is_ccw or poly.area < 12 or poly.distance(corridor) > 200:
                continue
            if poly.intersects(existing) or forbidden.intersects(poly):
                continue
            additions.append([round(roof, 1), sh.get_coordinates(poly.exterior.simplify(.18)).round(1).tolist()])

    # The original importer uses an 8 m route filter. Keep side approaches on
    # mapped asphalt with extra clearance at yellow boxes, crossings and works.
    boxes = load("streets")[key]
    masks = [sh.Polygon(b["outline"]).buffer(1.2) for b in boxes["boxes"] + boxes.get("sideBoxes", [])]
    masks.extend(sh.LineString(t).buffer(.36) for _, t in street["marks"])
    masks.extend(sh.LineString(t["ends"]).buffer(2.3) for t in street["crossings"])
    masks.extend(sh.LineString(t).buffer(2.3) for t in street["sideCrossings"])
    masks.extend(sh.Polygon(t["corners"]).buffer(.2) for t in mesh["bays"])
    if key == "van":
        masks.append(sh.box(84, 1230, 184, 1396))
    space = road.buffer(-.28).difference(sh.union_all(masks))
    paint = []
    for code, line in markings:
        if line.distance(corridor) <= 8:
            continue
        for piece in sh.get_parts(line.intersection(space)):
            if piece.length > 1.4:
                paint.append([code, sh.get_coordinates(piece.simplify(.045)).round(2).tolist()])
    print(key, len(additions), "buildings,", len(paint), "markings")
    return dict(buildings=additions, marks=paint)


lines = list(drawing())
data = {key: infill(key, route, lines) for key, route in load("routes").items()}
(SRC / "streetInfill.json").write_text(json.dumps(data, separators=(",", ":")))
