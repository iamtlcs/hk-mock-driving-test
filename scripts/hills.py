"""Bake smooth ground normals and CEDD retaining-wall coverage for both routes.

Run python scripts/hills.py path/to/cache after scripts/elevation.py.
Coordinates are local HK1980 east/north metres. Red and green encode the two
horizontal components of the unit normal. Blue is a wall likelihood, so a
steep rock face need not turn into concrete simply because it is steep.
"""

import json
import sys
from pathlib import Path
from urllib.request import urlopen

import numpy as np
import shapely as sh
from PIL import Image, ImageDraw
from scipy.ndimage import gaussian_filter, map_coordinates, maximum_filter

ROOT = Path(__file__).resolve().parents[1]
DATA = json.loads((ROOT / "src/elevation.json").read_text())
X, Z = DATA["x"], DATA["z"]
WIDTH = (len(DATA["rows"][0]) - 1) * DATA["step"]
HEIGHT = (len(DATA["rows"]) - 1) * DATA["step"]
SLOPES = "cedd_rcd_1636517655915_91216/MapServer/0"
HABITAT = "afcd_rcd_1639382960762_55768/MapServer/"
URL = (
    "https://portal.csdi.gov.hk/server/rest/services/common/"
    "{layer}/query?geometryType=esriGeometryEnvelope"
    "&inSR=2326&outSR=2326&spatialRel=esriSpatialRelIntersects&f=json"
    "&returnGeometry=true&geometry=836450,813700,837950,815800"
    "&outFields=*&orderByFields=OBJECTID&resultRecordCount=1500"
)


def features(cache, name, layer):
    cache.mkdir(parents=True, exist_ok=True)
    file = cache / (name + ".json")
    url = URL.format(layer=layer)
    if not file.exists():
        rows = []
        while True:
            with urlopen(url + "&resultOffset=" + str(len(rows)), timeout=90) as res:
                response = json.load(res)
            if not response["features"]:
                raise ValueError(f"Missing {name} records")
            rows.extend(response["features"])
            if not response.get("exceededTransferLimit"):
                break
        file.write_text(json.dumps(rows))
    return json.loads(file.read_text())


def resample(layer, x, z):
    # Match the unfiltered cubic B-splines used by src/elevation.ts.
    h = np.cumsum(layer["rows"], axis=1) / 100
    i = np.clip((x - layer["x"]) / layer["step"], 1, h.shape[1] - 3)
    j = np.clip((z - layer["z"]) / layer["step"], 1, h.shape[0] - 3)
    return map_coordinates(h, [j, i], order=3, prefilter=False).astype("f")


def ground():
    z, x = np.mgrid[Z : Z + HEIGHT, X : X + WIDTH].astype("f")
    h = resample(DATA, x, z)
    for g in DATA["insets"]:
        i, j = x - g["x"], z - g["z"]
        edge = np.minimum.reduce(
            [i, j, len(g["rows"][0]) - 1 - i, len(g["rows"]) - 1 - j]
        )
        k = edge > 0
        t = np.minimum(1, edge[k] / 12)
        h[k] += (resample(g, x[k], z[k]) - h[k]) * t * t * (3 - 2 * t)
    return h


def walls(rows, h, dx, dz):
    # The fitted road grid spreads some nearly vertical faces over several
    # metres. Allow a small plan offset, while excluding level carriageways.
    mask = Image.new("L", (WIDTH, HEIGHT))
    draw = ImageDraw.Draw(mask)
    count = 0
    for row in rows:
        a = row["attributes"]
        height = max(a[f"WALL{i}_HT"] or 0 for i in (1, 2, 3))
        if not height:
            continue
        count += 1
        for ring in row["geometry"]["rings"]:
            shape = sh.Polygon(np.array(ring)[:, :2] - [837000 + X, 814000 + Z])
            draw.polygon(list(shape.exterior.coords), fill=min(255, round(height * 8)))
    print(count, "registered features with a recorded wall height")
    height = maximum_filter(np.asarray(mask), size=7) / 8
    slope = np.hypot(dx, dz)
    z, x = np.indices(h.shape, dtype="f")
    step = 6 / np.maximum(0.1, slope)
    toe = map_coordinates(h, [z - dz * step, x - dx * step], order=1, mode="nearest")
    # A combined wall and bank record does not specify a precise join.
    # Estimate the lower wall from the local toe and surveyed wall height.
    weight = np.clip(height - (h - toe) + 1, 0, 1) * (height > 0)
    return gaussian_filter(weight, 0.65)


def woodland(cache, cover):
    # AFCD habitat polygons describe cover, not individual tree locations.
    # Reconstruct holes by parity. Use a sparse jittered grid to keep the
    # skyline irregular without loading trees for the whole territory.
    land = Image.new("L", (WIDTH, HEIGHT))
    draw = ImageDraw.Draw(land)
    for layer, size in [(20, 6), (19, 13)]:
        for row in features(cache, "habitat" + str(layer), HABITAT + str(layer)):
            rings = [
                sh.LineString(np.array(r)[:, :2] - [837000 + X, 814000 + Z])
                for r in row["geometry"]["rings"]
            ]
            for shape in sh.get_parts(sh.build_area(sh.MultiLineString(rings))):
                draw.polygon(list(shape.exterior.coords), fill=size)
                for ring in shape.interiors:
                    draw.polygon(list(ring.coords), fill=0)
    rng = np.random.default_rng(1024)
    z, x = np.mgrid[6 : HEIGHT - 6 : 10, 6 : WIDTH - 6 : 10]
    z += rng.integers(-3, 4, z.shape)
    x += rng.integers(-3, 4, x.shape)
    crowns = np.asarray(land)[z, x]
    keep = (crowns > 0) & (cover[z, x] < 0.25)
    px, pz = x[keep] + X, z[keep] + Z
    sizes = np.rint(crowns[keep] * rng.uniform(0.72, 1.22, len(px))).astype(int)
    pts = sh.points(px, pz)
    trees = {}
    regions = json.loads((ROOT / "src/routes.json").read_text())
    buildings = json.loads((ROOT / "src/buildings.json").read_text())
    for k, r in regions.items():
        roads = sh.MultiLineString([l["points"] for l in r["legs"] + r["links"]])
        visible = roads.buffer(460).difference(roads.buffer(15))
        sh.prepare(visible)
        use = sh.contains(visible, pts)
        blocks = sh.STRtree([sh.Polygon(ring) for _, ring in buildings[k]])
        hits, _ = blocks.query(pts, predicate="dwithin", distance=2)
        use[hits] = False
        trees[k] = np.column_stack([px, pz, sizes])[use].tolist()
        print(k, len(trees[k]), "woodland anchors")
    (ROOT / "src/woodland.json").write_text(json.dumps(trees, separators=(",", ":")))


def main():
    h = ground()
    dz, dx = np.gradient(gaussian_filter(h, 0.64))
    length = np.sqrt(dx * dx + dz * dz + 1)
    cache = Path(sys.argv[1])
    cover = walls(features(cache, "slopes", SLOPES), h, dx, dz)
    woodland(cache, cover)
    rgb = np.stack(
        [128 - 124 * dx / length, 128 - 124 * dz / length, 255 * cover], axis=-1
    )
    # Lossless to preserve the steep direction changes at switchbacks.
    Image.fromarray(np.rint(rgb).astype("uint8")).save(
        ROOT / "public/scene/relief.png", optimize=True
    )


if __name__ == "__main__":
    main()
