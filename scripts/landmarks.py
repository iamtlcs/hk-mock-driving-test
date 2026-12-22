"""Convert extracted Open3Dhk individualised glTF buildings to local street batches.

Usage: python scripts/landmarks.py /path/to/extracted/glTF /path/to/building-features.json
Run from the repository root. Second argument is a CSDI Building /query result
(feature array with BuildingNameEN, GeoRefNo and geometry in EPSG:2326).
"""

import json
import subprocess
import sys
import tempfile
from collections import defaultdict
from pathlib import Path

import numpy as np
import shapely as sh

ROOT = Path("public/landmarks")
ROOT.mkdir(parents=True, exist_ok=True)
SPECIAL = {
    "3734615035",
    "3703115024",
    "3743514984",
    "3736015067",
    "3736514964",
    "3728914052",
    "3735414062",
    "3730715268",
    "3734215055",
    "3727915179",
    "3702715036",
}
ORIGIN = np.array([837000, 814000])
# Towers on shared podiums. These are separate glTFs, often set back
# farther than the 40 m street frontage selection.
TOWERS = {
    "3693815299", "3698415270", "3696315283", "3701515250", "3704015221",
    "3705515191", "3706615168",  # The Leighton Hill
    "3708214938", "3710714883",  # Winfield Building
    "3707715460", "3691415504", "3721814594",
}
routes = json.loads(Path("src/routes.json").read_text())
paths = {
    k: sh.LineString([p for leg in row["legs"] for p in leg["points"]])
    for k, row in routes.items()
}
records = json.loads(Path(sys.argv[2]).read_text())
footprints = defaultdict(list)
for row in records if isinstance(records, list) else records["features"]:
    a = row["attributes"]
    for r in row["geometry"]["rings"]:
        footprints[a["GeoRefNo"]].append(
            (a["BuildingNameEN"], sh.Polygon(np.array(r)[:, :2] - ORIGIN).buffer(0))
        )


def geometry(file):
    g = json.loads(file.read_text())
    data = (file.parent / g["buffers"][0]["uri"]).read_bytes()
    matrix = np.array(g["nodes"][0]["matrix"]).reshape(4, 4).T
    assert (
        len(g["meshes"]) == 1 and len(g["nodes"]) == 2 and "matrix" not in g["nodes"][1]
    )

    def read(i, components):
        attr = g["accessors"][i]
        view = g["bufferViews"][attr["bufferView"]]
        assert not view.get("byteStride")
        offset = view.get("byteOffset", 0) + attr.get("byteOffset", 0)
        dtype = {5126: "<f4", 5121: "u1", 5123: "<u2", 5125: "<u4"}[
            attr["componentType"]
        ]
        return np.frombuffer(
            data, dtype=dtype, count=attr["count"] * components, offset=offset
        ).reshape(-1, components)

    for prim in g["meshes"][0]["primitives"]:
        assert prim.get("mode", 4) == 4
        order = read(prim["indices"], 1).ravel()
        pos = read(prim["attributes"]["POSITION"], 3)[order]
        pos = pos @ matrix[:3, :3].T + matrix[:3, 3]
        pos[:, 0] -= ORIGIN[0]
        pos[:, 2] = -pos[:, 2] - ORIGIN[1]
        uv = read(prim["attributes"]["TEXCOORD_0"], 2)[order]
        material = g["materials"][prim["material"]]
        tex = material["pbrMetallicRoughness"]["baseColorTexture"]["index"]
        name = g["images"][g["textures"][tex]["source"]]["uri"]
        yield pos, uv, file.parent / name


def models():
    for file in sorted(Path(sys.argv[1]).rglob("B*.gltf")):
        key = file.stem
        ref = key[1:11]
        if not ref.isdigit():
            continue
        p = sh.Point(int(ref[:5]) - 37000, int(ref[5:]) - 14000)

        def proximity(line, p=p, ref=ref):
            return min(
                [p.distance(line)] + [line.distance(r) for _, r in footprints[ref]]
            )

        distances = {k: proximity(path) for k, path in paths.items()}
        if min(distances.values()) >= 40 and ref not in SPECIAL and ref not in TOWERS:
            continue
        parts = list(geometry(file))
        # Fit the Hawthorn Garden podium behind the widened practice
        # footway so its boundary wall cannot hide the stop post.
        if key == "B373771418002063A0":
            for v, _, _ in parts:
                v[:, 0] -= 1.54
                v[:, 2] += 0.70
        verts = np.vstack([v for v, _, _ in parts])
        lower = verts.min(axis=0)
        upper = verts.max(axis=0)
        hull = sh.MultiPoint(verts[:, [0, 2]]).convex_hull
        nearest = min(distances, key=distances.get)
        name = next((n for n, _ in footprints[ref] if n), "")
        priority = ref in SPECIAL or min(distances.values()) < 11
        yield {
            "key": key,
            "parts": parts,
            "lower": lower,
            "upper": upper,
            "hull": hull,
            "name": name,
            "priority": priority,
            "sort": ((ref in TOWERS, nearest),
                     paths[nearest].project(hull.centroid), key),
        }


def groups(rows):
    # Keep neighbouring meshes together. A 2048 atlas holds sixteen regular
    # textures or four high-detail ones. A building never spans batches.
    group = []
    units = 0
    for row in rows:
        sizes = [
            2 if t.suffix.lower() == ".jpg" and row["priority"] else 1
            for _, _, t in row["parts"]
        ]
        while sum(n * n for n in sizes) > 16:
            sizes[len(sizes) - 1 - sizes[::-1].index(2)] = 1
        row["sizes"] = sizes
        count = sum(n * n for n in sizes)
        if units and (
            units + count > 16
            or group[0]["sort"][0] != row["sort"][0]
            or row["sort"][1] - group[0]["sort"][1] > 125
        ):
            yield group
            group = []
            units = 0
        group.append(row)
        units += count
    if group:
        yield group


def foundation(parts, base):
    # Continue the foot of each low wall into the terrain. This keeps
    # recessed entrances and gaps between separate wings open.
    vertices = np.vstack([v for v, _, _ in parts]).reshape(-1, 3, 3)
    output = []
    for i in range(3):
        a, b, c = np.roll(vertices, -i, axis=1).transpose(1, 0, 2)
        keep = (
            (np.maximum(a[:, 1], b[:, 1]) < base + 1.5)
            & (np.abs(a[:, 1] - b[:, 1]) < 0.25)
            & (c[:, 1] > a[:, 1] + 0.25)
        )
        p, q = a[keep], b[keep]
        drop = np.array([0, 9, 0])
        output.append(
            np.stack([p, q, q - drop, p, q - drop, p - drop], axis=1).reshape(-1, 3)
        )
    return np.vstack(output)


def batch(rows, index):
    # Absolute HKPD heights, signed centimetres relative to the local tile.
    name = f"street-{index:02d}"
    low = np.min([r["lower"] for r in rows], axis=0)
    high = np.max([r["upper"] for r in rows], axis=0)
    center = np.round((high + low) / 2).astype(int)
    items = []
    for r in rows:
        for size, part in zip(r["sizes"], r["parts"]):
            items.append((size, part))
    tiles = []
    plan = []
    offset = 0
    with (ROOT / (name + ".bin")).open("wb") as stream:
        for size, (pos, uv, tex) in sorted(items, key=lambda x: -x[0]):
            x = (offset // 4 % 2) * 2 + offset % 2
            y = (offset // 8) * 2 + offset // 2 % 2
            offset += size**2
            plan.append(
                {"input": str(tex), "x": x * 512, "y": y * 512, "size": size * 512}
            )
            repeat = bool(uv.min() < -0.001 or uv.max() > 1.001)
            tiles.append([x, y, size, len(pos), int(repeat)])
            # Five 16-bit values per vertex. Repeating faces use signed UVs.
            xyz = np.rint((pos - center) * 100)
            st = np.rint(uv * 1024) if repeat else np.rint(uv.clip(0, 1) * 65535)
            assert np.abs(xyz).max() < 32768 and (
                not repeat or np.abs(st).max() < 32768
            )
            np.column_stack((xyz, st)).astype("<i2").tofile(stream)
        base = np.vstack([foundation(r["parts"], r["lower"][1]) for r in rows])
        if len(base):
            tiles.append([0, 0, 0, len(base), 0])
            vertices = np.zeros((len(base), 5), dtype="<i2")
            vertices[:, :3] = np.rint((base - center) * 100)
            vertices.tofile(stream)
    return {
        "id": name,
        "origin": center.tolist(),
        "bounds": [
            round(float(low[0])),
            round(float(low[2])),
            round(float(high[0])),
            round(float(high[2])),
        ],
        "parts": tiles,
        "models": [[r["key"], r["name"]] for r in rows],
        "replace": {k: [] for k in routes},
    }, plan


def main():
    rows = sorted(models(), key=lambda row: row["sort"])
    batches = []
    jobs = []
    for group in groups(rows):
        for r in group:
            r["batch"] = len(batches)
        info, plan = batch(group, len(batches))
        batches.append(info)
        jobs.append([str(ROOT / (info["id"] + ".webp")), plan])
    # Match each existing low-detail envelope to a single replacement.
    # The original stays visible until its replacement has loaded.
    shapes = json.loads(Path("src/buildings.json").read_text())
    hulls = sh.STRtree([r["hull"] for r in rows])
    for region, blocks in shapes.items():
        for i, (height, ring) in enumerate(blocks):
            block = sh.Polygon(ring).buffer(0)
            if block.is_empty:
                continue
            scores = []
            for j in hulls.query(block):
                r = rows[j]
                # A podium's convex hull can contain several towers. Loading
                # its mesh must never turn off the upper storeys above it.
                short = height > 20 and r["upper"][1] - r["lower"][1] < height * 0.75
                hull = r["hull"]
                area = block.intersection(hull).area
                if area < min(hull.area, block.area) * 0.45:
                    continue
                coverage = area / block.area
                if coverage < 0.36:
                    continue
                scores.append((not short, coverage + area / hull.area * 0.2, j))
            if scores:
                r = rows[max(scores)[2]]
                batches[r["batch"]]["replace"][region].append(i)
    print(len(rows), "models", len(batches), "batches", flush=True)
    with tempfile.TemporaryDirectory() as temp:
        config = Path(temp) / "atlas.json"
        config.write_text(json.dumps(jobs))
        subprocess.run(["node", "scripts/landmark-atlas.mjs", str(config)], check=True)
    Path("src/landmarks.json").write_text(json.dumps(batches, separators=(",", ":")))


if __name__ == "__main__":
    main()
