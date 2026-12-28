"""Compile local road margins, footways and street furniture. See README."""

import json
import sys
import warnings
from pathlib import Path
from urllib.request import urlopen
from zipfile import ZipFile

import numpy as np
import shapely as sh
from shapely.ops import substring
from pyogrio.raw import read
from neighbourhood import complete_footways, district, REACH
from scipy.ndimage import gaussian_filter1d, median_filter

SRC = Path(__file__).resolve().parents[1] / "src"
ORIGIN = [837000, 814000]
CACHE = Path(sys.argv[1])
TD = sys.argv[2]
CACHE.mkdir(parents=True, exist_ok=True)
BOUNDS = (836650, 813930, 837740, 815560)


def csdi(name, dataset, bounds=BOUNDS, fields="*"):
    file = CACHE / (name + ".json")
    if file.exists():
        return json.loads(file.read_text())
    url = (
        "https://portal.csdi.gov.hk/server/rest/services/common/"
        + dataset
        + "/MapServer/0/query?geometryType=esriGeometryEnvelope&inSR=2326&outSR=2326"
        "&spatialRel=esriSpatialRelIntersects&f=json&returnGeometry=true&geometry="
        + ",".join(map(str, bounds))
        + f"&outFields={fields}&orderByFields=OBJECTID&resultRecordCount=1500"
    )
    rows = []
    while True:
        with urlopen(url + "&resultOffset=" + str(len(rows)), timeout=90) as response:
            data = json.load(response)
        if not data["features"]:
            raise ValueError(f"Missing data for {name}")
        rows.extend(data["features"])
        if not data.get("exceededTransferLimit"):
            break
    file.write_text(json.dumps(rows))
    return rows


def van_skyline(full, path):
    # Complete building rings avoid clipping the racecourse grandstands at
    # sheet boundaries. The foreground and its texture indices stay unchanged.
    rows = csdi(
        "stadium-skyline", "landsd_rcd_1637211194312_35158",
        (835900, 813650, 838400, 816300), "TopHeight",
    )
    blocks = []
    for obj in rows:
        a = obj["attributes"]
        roof = a["TopHeight"]
        if not roof:
            continue
        for ring in obj["geometry"]["rings"]:
            poly = sh.Polygon(np.asarray(ring)[:, :2] - ORIGIN)
            # ArcGIS exterior rings are clockwise, holes counterclockwise.
            if poly.exterior.is_ccw or poly.area < 45:
                continue
            if full.distance(poly) <= REACH + 40:
                continue
            distance = path.distance(poly)
            if distance > 1050 or (distance > 520 and (roof < 35 or poly.area < 100)):
                continue
            # Keep long, curved stands and irregular towers recognisable.
            shape = poly.simplify(1.5 if distance < 520 else 3)
            blocks.append([round(roof, 1), sh.get_coordinates(shape.exterior).round(1).tolist()])
    return blocks


def sheets():
    for row in csdi("hkbase", "landsd_rcd_1637223748322_25497"):
        name = row["attributes"]["SHEETNO"]
        root = CACHE / "hkbase" / name
        db = root / name / (name + ".gdb")
        if not db.exists():
            root.mkdir(parents=True, exist_ok=True)
            archive = root.with_suffix(".zip")
            if not archive.exists():
                with urlopen(row["attributes"]["FGDB"], timeout=150) as resp:
                    archive.write_bytes(resp.read())
            with ZipFile(archive) as zipped:
                zipped.extractall(root)
        yield db


def layer(db, name, field, bounds=BOUNDS):
    with warnings.catch_warnings():
        warnings.filterwarnings("ignore", message="Measured .*geometry types.*")
        _, _, raw, cols = read(db, layer=name, columns=[field], bbox=bounds)
    lines = sh.transform(sh.force_2d(sh.from_wkb(raw)), lambda p: p - ORIGIN)
    return zip(cols[0], lines)


def vertices(l):
    return sh.get_coordinates(l).round(2).tolist()


def tile_mesh(poly):
    # Clip first to avoid long, thin triangles spanning a hillside.
    x, z, X, Z = poly.bounds
    grid = [
        sh.box(i, j, i + 12, j + 12)
        for i in range(int(x) - 1, int(X) + 1, 12)
        for j in range(int(z) - 1, int(Z) + 1, 12)
    ]
    pieces = sh.get_parts(sh.intersection(grid, poly))
    triangles = sh.get_parts(sh.constrained_delaunay_triangles(pieces))
    return [vertices(t)[:3] for t in triangles if t.area > 0.001]


def caroline_junctions(road, margins):
    # Use closed RM faces in place of normal transects at the signalised
    # junction. This also preserves the two pedestrian refuges at the fork.
    window = sh.box(84, 1312, 165, 1396)
    lines = margins.geometries[margins.query(window)]
    edges = sh.union_all(
        [*sh.intersection(lines, window), window.boundary], grid_size=0.01
    )
    faces = sh.get_parts(sh.polygonize(sh.get_parts(edges)))
    north = next(p for p in faces if p.contains(sh.Point(121.63, 1353.09)))
    assert 1900 < north.area < 2300, "Review Leighton Road kerb edition"

    # Temporary Caroline Hill frontage and narrow pedestrian refuge, Jan 2024.
    south = sh.Polygon(
        [
            (136.9, 1230),
            (138.5, 1255),
            (138.8, 1267),
            (138.7, 1284),
            (137.6, 1294),
            (135.95, 1305),
            (134.7, 1312),
            (145.1, 1312),
            (148.7, 1303),
            (155.3, 1299.5),
            (158.3, 1296),
            (160, 1292),
            (160.1, 1286),
            (160.6, 1277),
            (162.3, 1270),
            (166, 1264),
            (173.5, 1256),
            (178, 1250),
            (183, 1240),
            (186, 1237),
            (184, 1230),
            (180, 1230),
            (171, 1239.8),
            (160.3, 1253.6),
            (158.1, 1256.1),
            (155.3, 1257.8),
            (151.7, 1257.3),
            (148.9, 1255.3),
            (147.9, 1251.9),
            (146.2, 1230),
        ]
    )
    island = sh.LineString([(146.95,1278.9),(146.55,1283.6)]).buffer(0.7)
    patch = sh.box(130, 1230, 176, 1312).union(sh.box(175, 1250, 182, 1290))
    outside = road.difference(window.union(patch))
    joined = sh.union_all([outside, north, south.intersection(patch)], grid_size=0.01)
    # Fillet the seams without erasing the pointed refuge on the slip road.
    return joined.buffer(1.4).buffer(-1.4).difference(island).simplify(0.065)


# Local offsets along the first road segment and to the right of a driver
# returning to the July 2023 Stadium Path terminus.
def stadium(s, x):
    return np.array([334.68 + .6*s - .8*x, 1003.85 + .8*s + .6*x])


def stadium_end(road):
    # The south-west road margin runs beyond the end of the network line.
    # Close the apron before the cabin, keeping the four diagonal RM1053
    # spaces and a strip for the pavement along the hillside.
    window = sh.Polygon([stadium(s,x) for s,x in
                         [(-12,-14),(-12,14),(30,14),(30,-14)]])
    edge = [(-7.4,-4.95),(-6.8,-5.7),(-2,-6.2),(9,-8.5),(30,-7.7),
            (30,5.4),(24.8,5.3),(23.8,6.4),(23.5,7.6),(21.05,11.55),
            (11.05,6.02),(11.7,4.28),(9,3.85),(-6.8,3.45),(-7.4,2.95)]
    end = sh.Polygon([stadium(*p) for p in edge])
    return sh.union_all([road.difference(window), end], grid_size=.01)


def hawthorn_end(road):
    # Simplified iB1000 RM vertices in local HK1980 metres. Normal transects
    # lose the parallel Shan Kwong arm and the tapered divider. Ease both
    # kerbs by 30–55 cm for lane clearance and interpolate the ends beyond the surveyed bends.
    end = sh.Polygon([
        (341.81, 56.5), (340.35, 53.06), (339.56, 48.49), (339.87, 37.61),
        (334.28, 36.25), (333.16, 37.1), (332.39, 38.28), (332.06, 39.66),
        (332.22, 41.06), (338.81, 55.09), (340.6, 60), (333.4, 60),
        (330.65, 55.04), (327, 46), (326.2, 36), (325.92, 30.49),
        (327.88, 28.4), (330.17, 26.93), (338.54, 24.6), (340.95, 22.75),
        (344.49, 21.43), (347.52, 21.27), (350.49, 21.92), (353.27, 24.29),
        (355.23, 27.01), (357.2, 28), (356.54, 31.15), (354.94, 30.87),
        (351.88, 34.65), (347.83, 37.06), (346.58, 38.58), (346.33, 39.7),
        (346.32, 45.36), (346.53, 48.2), (347.05, 51.64), (349.23, 56.5),
    ])
    return sh.union_all([road.difference(sh.box(315, 17, 370, 55)), end], grid_size=.01)


def corridor(route, margins):
    # Sample normal transects every 2 m. Preserve asymmetry. Clamp the
    # usable corridor for the fixed practice lane, and interpolate junction gaps.
    patches = []
    widths = []
    chains = [[p for leg in route["legs"] for p in leg["points"]]]
    chains.extend(link["points"] for link in route["links"])
    lines = [sh.LineString(l) for l in chains]
    for line in lines:
        steps = np.linspace(0, line.length, int(line.length / 2) + 2)
        pts = sh.get_coordinates(sh.line_interpolate_point(line, steps))
        tangent = np.diff(pts, axis=0)
        n = tangent[:, [1, 0]] * [1, -1]
        n /= np.maximum(0.001, np.linalg.norm(n, axis=1))[:, None]
        mid = (pts[1:] + pts[:-1]) / 2
        boundaries = []
        for side in (-1, 1):
            rays = sh.linestrings(np.stack([mid, mid + side * 8.5 * n], axis=1))
            ids, matches = margins.query(rays, predicate="intersects")
            d = sh.distance(
                sh.points(mid[ids]),
                sh.intersection(rays[ids], margins.geometries[matches]),
            )
            vals = np.full(len(mid), np.inf)
            np.minimum.at(vals, ids[d > 1.65], d[d > 1.65])
            ok = np.isfinite(vals)
            vals = (
                np.interp(np.arange(len(mid)), np.where(ok)[0], vals[ok])
                if ok.any()
                else np.full(len(mid), 4.45)
            )
            vals = gaussian_filter1d(median_filter(vals, size=5, mode="nearest"), 1.15)
            boundaries.append(np.clip(vals, 3.36, 7.45))
        left, right = boundaries
        # One cross-section at each station. Adjacent trapezoids share the
        # same endpoints, including on curves and where the survey widens.
        normals_at_pts = np.vstack([n[0], n[:-1]+n[1:], n[-1]])
        normals_at_pts /= np.maximum(.001, np.linalg.norm(normals_at_pts,axis=1))[:,None]
        def edge(width, sign):
            half = np.r_[width[0], (width[:-1]+width[1:])*.5, width[-1]]
            return pts + sign*half[:,None]*normals_at_pts
        lo, hi = edge(left,-1), edge(right,1)
        strips = sh.polygons(np.stack([lo[:-1],hi[:-1],hi[1:],lo[1:]],axis=1))
        patches.extend(sh.make_valid(strips))
        # Small corner radii can fold the inside edge over itself.
        bend = np.r_[True, (n[1:]*n[:-1]).sum(axis=1)<.97, True]
        patches.extend(sh.buffer(sh.points(pts[bend]), 3.34, quad_segs=12))
        if line is lines[0]:
            widths = np.column_stack((left, right)).round(2).tolist()
            midpoints, normals = mid, n
    road = sh.union_all(patches, grid_size=0.01).buffer(0.8).buffer(-0.8).simplify(0.035)
    # Round the inside kerb of the Holly to Hawthorn uphill turn. Keep
    # the straight approaches, junction position and surveyed widths.
    for prev, leg in zip(route["legs"], route["legs"][1:]):
        if prev["name"] == "Holly Road" and leg["name"] == "Hawthorn Road":
            joint = sh.Point(leg["points"][0])
            local = road.intersection(joint.buffer(22))
            fillet = local.buffer(6.5).buffer(-6.5).intersection(joint.buffer(13))
            road = road.union(fillet).simplify(0.04)
    if route["legs"][0]["name"] == "Stadium Path":
        road = stadium_end(caroline_junctions(road, margins))
        # Use the same kerb distances for pull-over and wheel assessments.
        for i, (p, normal) in enumerate(zip(midpoints, normals)):
            s = (p-stadium(0,0)) @ np.array([.6,.8])
            if 0 <= s <= 30 and np.linalg.norm(p-stadium(s,0)) < .1:
                for k, sign in enumerate((-1,1)):
                    ray = sh.LineString([p, p+15*normal*sign])
                    widths[i][k] = round(ray.intersection(road).length,2)
        # Limit the turning corridor to the nearest kerb at Link Road.
        for i, (p, normal) in enumerate(zip(midpoints, normals)):
            if 1576 <= (i + .5) * lines[0].length / len(widths) < 1610:
                for k, sign in enumerate((-1, 1)):
                    ray = sh.LineString([p, p + 4.45 * normal * sign])
                    edge = ray.intersection(road.boundary)
                    widths[i][k] = 4.45 if edge.is_empty else round(sh.Point(p).distance(edge), 2)
    if route["legs"][0]["name"] == "Hawthorn Road":
        road = hawthorn_end(road)
        for i, (p, normal) in enumerate(zip(midpoints, normals)):
            if 324 < p[0] < 355 and p[1] < 56:
                for k, sign in enumerate((-1, 1)):
                    ray = sh.LineString([p, p + 8 * normal * sign])
                    widths[i][k] = round(sh.Point(p).distance(ray.intersection(road.boundary)), 2)
    return road, lines[0], sh.union_all(lines), widths


def furniture(road, path, lamps, trees):
    out = {"lamps": [], "trees": []}
    for kind, values in (("lamps", lamps), ("trees", trees)):
        for p, size in values:
            if p.distance(path) > (13 if kind == "lamps" else 35):
                continue
            if p.distance(road) < 0.34:
                continue
            x, z = vertices(p)[0]
            if kind == "trees":
                if any(np.hypot(x - a, z - b) < 2.4 for a, b, _ in out[kind]):
                    continue
                out[kind].append([x, z, size])
            else:
                out[kind].append([x, z])
    return out


def boundaries(full, road, gaps, walls, obstacles, walklines, out, utilities, outlines):
    # iB1000 UtilityPoint and CartoBuildingLine. Respect breaks at gates,
    # mapped crossings and pedestrian access, even across survey editions.
    keepout = obstacles.union(gaps).union(road.buffer(0.46))
    hydrants = []
    for kind, p in utilities:
        if kind not in ("FWH", "SWH") or full.distance(p) > 11 or keepout.intersects(p):
            continue
        if len(walls.query(p, predicate="dwithin", distance=0.46)):
            continue
        hydrants.append([*vertices(p)[0], int(kind == "SWH")])
        area = p.buffer(0.66)
        keepout = keepout.union(area)
        obstacles = obstacles.union(area)
    out["hydrants"] = hydrants

    # Intersect the wall inventory only near the line being drawn. Do not
    # double up boundaries already modelled in the Open3Dhk street meshes.
    strip = full.buffer(16).difference(keepout).difference(walklines.buffer(0.48))
    for kind, key in [("F", "fences"), ("WL", "walls"), ("GA", "gates")]:
        segments = []
        selected = [
            line for code, line in outlines if code == kind and line.distance(full) < 16
        ]
        lines = sh.line_merge(sh.union_all(selected, grid_size=0.02))
        for part in sh.get_parts(lines.intersection(strip)):
            if part.length < 1.15:
                continue
            nearby = walls.query(part, predicate="dwithin", distance=0.42)
            if len(nearby):
                part = part.difference(
                    sh.union_all(sh.buffer(walls.geometries[nearby], 0.42, quad_segs=2))
                )
            for piece in sh.get_parts(part):
                if piece.length >= 1.15:
                    segments.append(vertices(piece.simplify(0.09)))
        out[key] = segments
    return obstacles


def crossing_rows(path, network, road):
    out = []
    for attr, l in network:
        kind = attr["FeatureType"]
        if kind not in (30, 31, 32, 33) or not l.intersects(path) or l.length < 4:
            continue
        for pt in sh.get_parts(path.intersection(l)):
            if pt.geom_type != "Point":
                continue
            s = path.project(pt)
            if s < 10 or s > path.length - 10:
                continue
            start, end = np.array(l.coords)[[0, -1]]
            direction = (end - start) / np.linalg.norm(end - start)
            fwd = np.array(path.interpolate(s + 0.5).coords[0]) - np.array(
                path.interpolate(s - 0.5).coords[0]
            )
            if abs(fwd @ direction) > 0.59:
                continue
            if fwd @ [direction[1], -direction[0]] > 0:
                direction = -direction
            origin = np.array(pt.coords[0])
            cut = sh.LineString([origin - 15 * direction, origin + 15 * direction])
            for piece in sh.get_parts(road.intersection(cut)):
                if piece.distance(pt) > 0.01 or not 5 < piece.length < 15:
                    continue
                if any(abs(c["s"] - s) < 9 for c in out):
                    continue
                out.append(
                    {
                        "s": round(s, 2),
                        "kind": kind,
                        "id": attr["PedestrianRouteID"],
                        "ends": vertices(piece),
                    }
                )
    return sorted(out, key=lambda row: row["s"])


def model_walls():
    # Keep walking routes clear of street-level walls, including the
    # foundations added for changes in grade. Ignore overhanging roofs.
    from hills import ground, X, Z

    terrain = ground()
    edges = []
    for page in json.loads((SRC / "landmarks.json").read_text()):
        raw = np.fromfile(
            SRC.parent / "survey/landmarks" / (page["id"] + ".bin"), dtype="<i2"
        )
        v = raw.reshape(-1, 3, 5)[:, :, :3] / 100 + page["origin"]
        x, z = np.rint(v[:, :, [0, 2]]).astype(int).transpose(2, 0, 1)
        y = v[:, :, 1] - terrain[z - Z, x - X]
        walls = v[
            (y.min(axis=1) < 2.3)
            & (y.max(axis=1) > 0)
            & (np.ptp(v[:, :, 1], axis=1) > 0.4)
        ]
        edges.extend(sh.linestrings(walls[:, [0, 1, 2, 0]][:, :, [0, 2]]))
    return sh.STRtree(edges)


def streetside(route, assets, road, pavement, walls, gaps, obstacles, out):
    # Coordinates identify a sign, a stop, or the centre of a parking
    # space. Fit poles to the reconstructed footway only within a small
    # tolerance. Retain source IDs and reject unrelated parallel streets.
    streets = {}
    for leg in route["legs"] + route["links"]:
        if len(leg["points"]) > 1:
            streets.setdefault(leg["name"].upper(), []).append(
                sh.LineString(leg["points"])
            )
    pavement = pavement.buffer(-0.29).difference(road.buffer(0.36)).difference(gaps)
    boundaries = sh.union_all(
        [sh.LineString(pts) for k in ("walls", "fences", "gates") for pts in out[k]]
    )
    pavement = pavement.difference(boundaries.buffer(0.32))
    poles, bays = [], []
    safe = pavement.difference(obstacles)
    for kind, key, name, p in assets:
        if key == "HK10124001E0410":
            # Clear the vehicle entrance on the January 2024 frontage.
            continue
        lanes = (
            streets.get(name, [])
            if name
            else [l for lines in streets.values() for l in lines]
        )
        if not lanes:
            continue
        line = min(lanes, key=p.distance)
        if line.distance(p) > 10.5 or (
            kind in ("meter", "bay") and line.distance(p) > 8
        ):
            continue
        s = line.project(p)
        f = (
            sh.get_coordinates(line.interpolate(min(line.length, s + 1)))[0]
            - sh.get_coordinates(line.interpolate(max(0, s - 1)))[0]
        )
        f = f / np.linalg.norm(f)
        side = np.array([f[1], -f[0]])
        if (np.array(p.coords[0]) - np.array(line.interpolate(s).coords[0])) @ side < 0:
            side = -side
        if name == "STADIUM PATH" and str(key)[:3] in ("912", "913"):
            # The surveyed spaces run across the road edge at an angle.
            # Meters sit above the back edge rather than in a vehicle bay.
            if kind == "meter":
                p = sh.Point(stadium(14.5, 8.54) if key == "912" else stadium(19, 11.02))
            elif kind == "bay":
                center = np.array(p.coords[0])
                axis = np.array([.6,.8]) * .485 + np.array([.8,-.6]) * .8745
                cross = np.array([-axis[1],axis[0]])
                corners = [center + d*2.6*axis + t*1.14*cross
                           for d,t in ((-1,-1),(1,-1),(1,1),(-1,1))]
                box = sh.Polygon(corners)
                assert road.contains(box), (key,box)
                bays.append(dict(id=key, corners=vertices(box)[:-1]))
                continue
        if kind == "bay":
            # Only paint parallel spaces which actually fit on the road
            # and leave the practice lane and any crossing unobstructed.
            center = np.array(p.coords[0])
            corners = [
                center + d * 2.35 * f + l * 0.86 * side
                for d, l in ((-1, -1), (1, -1), (1, 1), (-1, 1))
            ]
            box = sh.Polygon(corners)
            if (
                box.distance(line) < 2.55
                or not road.contains(box)
                or gaps.intersects(box)
            ):
                continue
            if any(box.intersects(sh.Polygon(b["corners"])) for b in bays):
                continue
            bays.append(dict(id=key, corners=vertices(box)[:-1]))
            continue
        if kind == "stop" and any(
            l.distance(p) < 8 for l in streets.get("STADIUM PATH", [])
        ):
            continue
        tolerance = {"plate": 1.8, "stop": 3.4, "meter": 2.7}[kind]
        if safe.is_empty:
            continue
        q = sh.Point(sh.shortest_line(p, safe).coords[-1])
        if q.distance(p) > tolerance or len(
            walls.query(q, predicate="dwithin", distance=0.4)
        ):
            continue
        if kind == "plate" and any(
            q.distance(sh.Point(r["pos"])) < (2.4 if r["name"] == name else 1.5)
            for r in poles
        ):
            continue
        if kind == "stop" and any(
            r["kind"] == "stop" and q.distance(sh.Point(r["pos"])) < 4 for r in poles
        ):
            continue
        poles.append(
            dict(
                kind=kind,
                id=key,
                name=name,
                pos=vertices(q)[0],
                a=round(float(np.arctan2(*(-side))), 4),
            )
        )
        obstacles = obstacles.union(q.buffer(0.6))
        safe = safe.difference(q.buffer(0.6))
    out.update(poles=poles, bays=bays)
    return obstacles


def leighton_footways(path):
    # Walking centre lines stop at entrances and sometimes follow the far
    # side of a shop arcade. Span those gaps up to the ground-floor walls.
    # Distances are metres along the van route. Positive buffers face left.
    frontages = [
        (700, 814, -13.8),  # Percival refuge to the tram junction
        (705, 785, 7.2),
        (780, 851, 15.2),   # recessed shops behind the colonnade
        (846, 975, 9.4),    # Wong Nai Chung Road shopfronts
        (928, 942, 16.6),   # recessed entrance
        (988, 1031, -8.7),
        (1030, 1084, -7.9), # stop at the racecourse planting strip
        (978, 1071, 9.3),
        (1087, 1110, 7.4),
    ]
    bands = [
        substring(path, start, end).buffer(width, single_sided=True)
        for start, end, width in frontages
    ]
    # Taper the straight footway from the last building to the planter wall.
    run = substring(path, 1070, 1088)
    a, b = np.array(run.coords)[[0, -1]]
    left = (b - a)[::-1] * [-1, 1] / np.linalg.norm(b - a)
    bands.append(sh.Polygon([a, b, b + 7.4 * left, a + 9.3 * left]))
    return sh.union_all(bands)


def compile_route(
    route,
    boxes,
    margins,
    streets,
    buildings,
    slopes,
    zigzags,
    network,
    lamps,
    trees,
    rails,
    marks,
    towers,
    walls,
    utilities,
    outlines,
    assets,
):
    foot = [l for attr, l in network if attr["FeatureType"] in (1, 7)]
    road, path, full, widths = corridor(route, margins)
    car = route["legs"][0]["name"] == "Hawthorn Road"
    approach_road = road
    road, outer = district(full, road, margins, streets, car)
    box_area = sh.union_all([sh.Polygon(b["outline"]).buffer(1.2) for b in boxes])
    mouths = sh.union_all(
        [sh.Polygon(a["outline"]) for b in boxes for a in b["approaches"]]
    )
    road = (
        sh.union_all([road, box_area, mouths]).buffer(0.3).buffer(-0.3).simplify(0.035)
    )
    road = sh.union_all(
        [
            sh.Polygon(p.exterior, [i for i in p.interiors if sh.Polygon(i).area > 6])
            for p in sh.get_parts(road)
        ]
    )
    sh.prepare(road)
    # Include the adjacent blocks without changing the itinerary or scoring.
    district_limit = full.buffer(REACH)
    surround = outer.buffer(1.55).difference(outer).difference(road.buffer(1.5))
    near_surface = outer.intersection(road.buffer(4.5))

    def mesh(poly):
        return tile_mesh(poly.simplify(0.2))

    out = furniture(road, full, lamps, trees)
    out.update(
        outerRoad=mesh(outer),
        outerPaving=mesh(surround),
        outerBuildings=[
            [roof, vertices(poly.exterior.simplify(0.6))]
            for roof, poly in buildings
            if 191 < full.distance(poly) < REACH + 40
            and poly.area > 30
            and poly.geom_type == "Polygon"
        ],
        banks=[
            vertices(l) for l in slopes if l.intersects(district_limit) and l.length > 4
        ],
        zigzags=[vertices(l) for l in zigzags if l.distance(full) < 20],
    )
    near = full.buffer(11)
    walklines = sh.union_all([l for l in foot if l.intersects(near)]).intersection(near)
    # Infer the footway's outer edge from the walking network where available.
    pavement = road.buffer(1.45).union(
        walklines.buffer(0.92).intersection(road.buffer(4.1))
    )
    if route["legs"][0]["name"] == "Stadium Path":
        # Pavement continues behind the gate as far as the scaffold.
        pavement = pavement.union(sh.Polygon([stadium(s,x) for s,x in
            [(-6,-6),(-6,-11.7),(30,-11.7),(30,-7)]]))
        pavement = pavement.union(leighton_footways(path))
        # Pave the entire Percival refuge and both shopfront corners.
        pavement = pavement.union(sh.box(-57,1436,-31,1456))
    if car:
        # Paved splitter (between the two zebras) and garden promenade.
        pavement = pavement.union(
            sh.Polygon([(91, 610), (96, 618), (112, 600), (125, 588), (100, 599)])
        )
        pavement = pavement.union(
            sh.Polygon([(60, 583), (70, 577), (105, 579), (112, 592), (76, 607)])
        )
    pavement = (
        pavement.buffer(0.39)
        .buffer(-0.39)
        .simplify(0.14)
        .difference(road)
        .difference(near_surface)
    )
    crossings = crossing_rows(path, network, road)
    # A transect through a side-street mouth can run all the way up
    # that street. Keep the original approach span at those crossings.
    ids = {c["id"] for c in crossings}
    crossings.extend(
        c for c in crossing_rows(path, network, approach_road) if c["id"] not in ids
    )
    # The outbound lane crosses this informal link to the refuge. The
    # surveyed centreline misses it and the return turns before the island.
    if route["legs"][0]["name"] == "Stadium Path" and not any(
        c["id"] == 280010641 for c in crossings
    ):
        crossings.append(dict(id=280010641, kind=32, s=427.49,
                              ends=[[138.72, 1280.01], [146.15, 1280.13]]))
    crossings.sort(key=lambda c: c["s"])
    gaps = sh.union_all([sh.LineString(c["ends"]).buffer(2.3) for c in crossings])
    # Only the crossing on the itinerary has an active signal cycle and
    # walkers. Carry the other surveyed stripes around the islands.
    side_crossings = []
    if route["legs"][0]["name"] == "Stadium Path":
        for attr, line in network:
            if attr["FeatureType"] != 30 or attr["PedestrianRouteID"] == 280010496:
                continue
            if attr["PedestrianRouteID"] not in (280010428, 280010518) and not sh.box(110, 1344, 155, 1377).contains(line):
                continue
            segment = line.intersection(road)
            if segment.geom_type == "LineString" and segment.length >= 4:
                side_crossings.append(vertices(segment))
                gaps = gaps.union(line.buffer(1.85))
    guard = road.buffer(0.17).union(gaps)
    railing = []
    for rail in rails:
        if rail.distance(full) > 9:
            continue
        for part in sh.get_parts(rail.intersection(road.buffer(2.6)).difference(guard)):
            if part.length > 1.1:
                railing.append(vertices(part.simplify(0.12)))
    paint = []
    junction = route["legs"][0]["name"] == "Stadium Path"
    if junction:
        # Broken guide lines continue through the box and end at the refuge.
        paint.extend([
            [1107, [[144.9,1256.2],[145.75,1265.5]]],
            [1106, [[145.51,1265.5],[146.62,1277.7]]],
            [1106, [[151.35,1265.6],[151.75,1277]]],
            [1104, [[146.5,1284.5],[144.9,1295],[141.55,1307]]],
            [1104, [[155.7,1285.8],[155.7,1278.6],[157.5,1271],[161.5,1262.4],
                    [169.35,1252.99]]],
            [1040, [[148.35,1250],[148.6,1253],[149.4,1255],[151.9,1256.9],
                    [155.2,1257.45],[157.8,1255.8],[160,1253.3]]],
        ])
    else:
        # July 2023 view from the test centre. Keep side-arm paint clear
        # of the Hawthorn through lane.
        paint.extend([[1106, [[339.68, 37.35], [339.91, 31.42]]],
                      [1041, [[334.3, 36.02], [339.56, 37.31]]]])
    parking = []
    paintable = road.buffer(-0.08).difference(box_area)
    restriction = {
        k: sh.union_all([l for t, l in marks if t == k]) for k in (1040, 1041)
    }
    for kind, l in marks:
        if kind in restriction or l.distance(full) > 8:
            continue
        clipped = l.intersection(paintable)
        if kind in (1043, 1052, 1053, 1054, 1058):
            parking.append((kind, clipped))
            continue
        if junction and kind == 1104:
            clipped = clipped.difference(sh.box(141.1, 1256, 151, 1307))
        for part in sh.get_parts(clipped):
            if part.length > (0.2 if kind in (1035, 1036, 1037) else 0.65):
                paint.append([kind, vertices(part.simplify(0.065))])
    # A restriction line follows the reconstructed edge even where the
    # practice lane required a small widening. Keep it clear of crossings.
    for kind, lines in restriction.items():
        edge = road.buffer(-(0.33 if kind == 1040 else 0.22)).boundary
        fragments = sh.line_merge(
            edge.intersection(lines.buffer(0.87)).difference(gaps)
        )
        for piece in sh.get_parts(fragments):
            if piece.length > 1.1:
                paint.append([kind, vertices(piece.simplify(0.07))])
    # Keep walking traces on the pavement, away from obstructions and kerbs.
    obstacles = sh.union_all(
        [sh.Point(x, z).buffer(0.62) for x, z, *_ in out["lamps"] + out["trees"]]
        + [sh.LineString(pts).buffer(0.45) for pts in railing]
    )
    obstacles = boundaries(
        full, road, gaps, walls, obstacles, walklines, out, utilities, outlines
    )
    if junction:
        # Replace the modern worksite perimeter with the dated masonry frontage.
        for key in ("fences", "walls", "gates"):
            out[key] = [pts for pts in out[key] if not
                        (140 < pts[0][0] < 177 and 1254 < pts[0][1] < 1353)]
    obstacles = streetside(
        route, assets, road, pavement, walls, gaps, obstacles, out
    )
    # Add parking lines absent from the meter inventory without outlining a
    # single bay twice or painting across the driving lane on narrow streets.
    occupied = sh.union_all([sh.Polygon(b["corners"]) for b in out["bays"]]).buffer(
        0.45
    )
    exclusion = occupied.union(gaps).union(full.buffer(1.28))
    for kind, line in parking:
        for piece in sh.get_parts(line):
            if (
                piece.length > 0.28
                and not piece.intersects(exclusion)
                and piece.distance(road.boundary) < 3
            ):
                paint.append([kind, vertices(piece.simplify(0.04))])
    area = pavement.buffer(-0.38).difference(obstacles)
    # A mapped path and a textured façade can be from different editions.
    pieces = walls.geometries[walls.query(area, predicate="dwithin", distance=0.45)]
    if len(pieces):
        area = area.difference(sh.union_all(sh.buffer(pieces, 0.45, quad_segs=2)))
    walks = []
    lines = sh.line_merge(walklines.intersection(area))
    for piece in sh.get_parts(lines):
        if piece.length > 8 and piece.distance(path) < 9:
            # Round short changes of heading without cutting across a
            # kerb, fence or doorway. Keep both ends at the survey points.
            points = sh.get_coordinates(piece.simplify(.06))
            for _ in range(2):
                delta = np.diff(points,axis=0)
                inset = delta*np.minimum(.25,.45/np.maximum(.001,np.linalg.norm(delta,axis=1)))[:,None]
                pairs = np.stack([points[:-1]+inset,points[1:]-inset],axis=1)
                rounded = np.vstack([points[0],pairs.reshape(-1,2),points[-1]])
                if not area.buffer(.01).covers(sh.LineString(rounded)):
                    break
                points = rounded
            walks.append(points.round(2).tolist())
    if junction:
        footway = sh.LineString([stadium(3,-9.78),stadium(24,-9.78)])
        assert area.contains(footway)
        walks.append(vertices(footway))
    else:
        # The return footway passes between the kerb and the centre fence.
        # Keep walkers clear of the gate, cone and the two street plates.
        frontage = sh.LineString([(346.83,42.5),(346.84,45.1),(347.06,48.3),
                                  (347.52,51.4),(348.18,53.0),(348.86,54.6)])
        assert pavement.contains(frontage.buffer(.24))
        walks.append(vertices(frontage))
    out["skyline"] = van_skyline(full, path) if not car else [
        [z, vertices(l)] for z, l in towers if REACH + 40 < full.distance(l) < 490
    ]
    # Artificial seam edges at the detail boundary are not raised kerbs.
    seam = road.boundary.intersection(outer.buffer(0.27))
    out["seams"] = [vertices(l) for l in sh.get_parts(seam) if l.length > 0.1]
    out.update(
        sideCrossings=side_crossings,
        arrows=[],
        stops=[],
        road=tile_mesh(road),
        pavement=tile_mesh(pavement),
        widths=widths,
        kerbs=[vertices(l) for l in sh.get_parts(road.boundary)],
        rails=railing,
        marks=paint,
        walks=walks,
        crossings=crossings,
    )
    if junction:
        # Retain the actual transverse lines. At the yellow box, keep their
        # white dashes just outside the painted boundary.
        for feature, line in layer(TD, "DTAD_RD_MARK_LINE", "FEATUREID"):
            if feature in (980354, 980355, 980356, 980360, 980511, 2587194):
                if feature == 980511:
                    line = sh.transform(line, lambda p: p + [0.52, 0])
                out["stops"].append(dict(id=int(feature), ends=vertices(line)))
        _, _, raw, fields = read(
            TD, layer="DTAD_RD_MARK_SYM_PT", bbox=(837080, 815230, 837164, 815392)
        )
        for name, angle, point in zip(fields[0], fields[5], sh.from_wkb(raw)):
            if name not in ("1017", "1019", "1021", "1023", "1025", "1027", "1029"):
                continue
            xy = sh.get_coordinates(point)[0] - ORIGIN
            bearing = np.radians(90 - float(angle))
            axis = np.array([np.sin(bearing), np.cos(bearing)])
            footprint = sh.LineString([xy - 2 * axis, xy + 2 * axis]).buffer(0.72)
            if road.contains(footprint) and not any(
                sh.Polygon(box["outline"]).intersects(footprint) for box in boxes
            ):
                out["arrows"].append(
                    dict(code=int(name), pos=xy.round(2).tolist(), a=round(bearing, 4))
                )
    return out


def main():
    routes = json.loads((SRC / "routes.json").read_text())
    boxes = json.loads((SRC / "streets.json").read_text())
    network = [
        (row["attributes"], sh.LineString(np.array(pts) - ORIGIN))
        for row in csdi("pedhk", "landsd_rcd_1637222018065_52265")
        if row["attributes"]["Location"] == 1 and row["attributes"]["Enabled"] == 1
        for pts in row["geometry"]["paths"]
    ]

    def point(row):
        g = row["geometry"]
        return sh.Point(g["x"] - ORIGIN[0], g["y"] - ORIGIN[1])

    lamps = [
        (point(row), 0)
        for row in csdi("lampsHK", "hyd_rcd_1629267205229_84645")
        if "TUNNEL" not in str(row["attributes"]["PRIMARY_ST"])
    ]
    trees = [
        (point(row), row["attributes"]["HEIGHT"] or 8)
        for row in csdi("treesHK", "hyd_rcd_1632210213867_60179")
    ]
    assets = [
        (
            "plate",
            row["attributes"]["SNP_ID"],
            row["attributes"]["ROAD_NAME"],
            point(row),
        )
        for row in csdi("streetPlates", "hyd_rcd_1632211119955_31211")
        if row["attributes"]["LVL"] == 0
    ]
    assets.extend(
        ("stop", str(row["attributes"]["STOP_ID"]), "", point(row))
        for row in csdi("busStops", "td_rcd_1638874475129_49745")
    )
    spaces = {}
    for row in csdi("meteredSpaces", "td_rcd_1638930345315_81787"):
        a = row["attributes"]
        spaces.setdefault((str(a["PoleId"]), a["Street"]), []).append(point(row))
        assets.append(("bay", a["ParkingSpaceId"], a["Street"], point(row)))
    for (pole, name), points in spaces.items():
        assets.append(("meter", pole, name, sh.MultiPoint(points).centroid))
    margins = []
    towers = []
    utilities = []
    outlines = []
    context_bounds = (836450, 813750, 837900, 815750)
    street_lines, buildings, slopes = [], [], []
    for db in sheets():
        street_lines.extend(
            l
            for k, l in layer(db, "StreetCentreLines", "STREETTYPE", context_bounds)
            if k in ("SER", "MAR")
        )
        for roof, shape in layer(db, "Building", "ROOFLEVEL", context_bounds):
            if roof and np.isfinite(roof):
                buildings.extend(
                    (round(float(roof), 1), p) for p in sh.get_parts(shape)
                )
        slopes.extend(
            p.exterior.simplify(0.45)
            for k, l in layer(db, "BMSslope", "BMSSLOPETYPE", context_bounds)
            for p in sh.get_parts(l)
            if p.geom_type == "Polygon"
        )
        for roof, shape in layer(db, "Building", "ROOFLEVEL"):
            if not roof or not np.isfinite(roof) or roof < 48 or shape.area < 135:
                continue
            towers.append((round(roof), shape.minimum_rotated_rectangle.exterior))
        utilities.extend(layer(db, "UtilityPoint", "UTILITYPOINTTYPE"))
        outlines.extend(layer(db, "CartoBuildingLine", "BUILDINGLINETYPE"))
        margins.extend(
            l
            for t, l in layer(
                db, "CartoTransLine", "TRANSPORTATIONLINETYPE", context_bounds
            )
            if t == "RM"
        )
        trees.extend((p, 9) for _, p in layer(db, "Tree", "TREETYPE"))
    # Fill gaps in the Highways Department lamp inventory from the survey.
    for kind, p in utilities:
        if kind == "LPO" and all(p.distance(q) > 5 for q, _ in lamps):
            lamps.append((p, 0))
    streets = sh.STRtree(street_lines)
    zigzags = [
        l
        for name in ["DTAD_RD_MARK_LINE", "DTAD_RD_MARK_LINE_C"]
        for code, l in layer(TD, name, "LINETYPE")
        if code in ("ZIGZAGL", "ZIGZAGR")
    ]
    margins = sh.STRtree(margins)
    rails = [line for _, line in layer(TD, "DTAD_RAILING_LINE", "LINETYPE")]
    # Keep each feature whole until clipping so dashed runs retain their
    # phase through vertices. Traffic Aids Drawings use the TPDM RM numbers.
    line_codes = {
        1001,
        1002,
        1003,
        1007,
        1035,
        1036,
        1037,
        1040,
        1041,
        1043,
        1052,
        1053,
        1054,
        1058,
        1101,
        1102,
        1103,
        1104,
        1105,
        1106,
        1107,
        1109,
    }
    marks = [
        (int(t[2:]), line)
        for name in ("RD_MARK_LINE", "RD_MARK_LINE_C", "RST_ZONE_LINE")
        for t, line in layer(TD, "DTAD_" + name, "LINETYPE")
        if t and t.startswith("RM") and t[2:].isdigit() and int(t[2:]) in line_codes
    ]
    data = {}
    walls = model_walls()
    for key, route in routes.items():
        item = compile_route(
            route,
            boxes[key]["boxes"],
            margins,
            streets,
            buildings,
            slopes,
            zigzags,
            network,
            lamps,
            trees,
            rails,
            marks,
            towers,
            walls,
            utilities,
            outlines,
            assets,
        )
        print(key, {k: len(v) for k, v in item.items()}, flush=True)
        data[key] = item
    # The menu needs road distances. Defer tessellated geometry to the 3D view.
    geometry = {
        key: {
            k: row.pop(k)
            for k in (
                "outerRoad",
                "outerPaving",
                "outerBuildings",
                "banks",
                "zigzags",
                "seams",
                "skyline",
                "lamps",
                "trees",
                "road",
                "pavement",
                "rails",
                "hydrants",
                "walls",
                "gates",
                "fences",
                "poles",
                "bays",
            )
        }
        for key, row in data.items()
    }
    blocks = json.loads((SRC / "buildings.json").read_text())
    for key, mesh in geometry.items():
        complete_footways(key, mesh, blocks[key])
    (SRC / "streetMeshes.json").write_text(json.dumps(geometry, separators=(",", ":")))
    (SRC / "streetscape.json").write_text(json.dumps(data, separators=(",", ":")))


if __name__ == "__main__":
    main()
