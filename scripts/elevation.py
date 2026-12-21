"""Rebuild the shared metre-height surface for both practice loops.

Usage: python scripts/elevation.py path/to/cache
Dependencies: numpy scipy tifffile. Coordinates are HK1980 grid easting/northing.
Source links and survey dates are recorded in docs/reference.md.
"""
import io
import json
from pathlib import Path
import sys
from urllib.request import urlopen
import zipfile

import numpy as np
from scipy.ndimage import gaussian_filter, map_coordinates
from scipy.spatial import cKDTree
from tifffile import TiffFile

CACHE = Path(sys.argv[1])
CACHE.mkdir(exist_ok=True, parents=True)
SOURCE = Path(__file__).resolve().parents[1] / "src"
ORIGIN = np.array([837000, 814000])
STEP = 5
X = np.arange(-550, 901, STEP)
Z = np.arange(-250, 1751, STEP)
TILES = ["11SW15A", "11SW15B", "11SE11A", "11SW15D", "11SW20B", "11SE16A"]
INDEX = ("https://portal.csdi.gov.hk/server/rest/services/common/"
         "cedd_rcd_1629267205233_87895/MapServer/0/query?"
         "geometryType=esriGeometryEnvelope&inSR=2326&outSR=2326&"
         "spatialRel=esriSpatialRelIntersects&f=json&returnGeometry=true&"
         "geometry=836400,813700,837950,815900&outFields=*")


def download(name, url):
    path = CACHE / name
    if not path.exists():
        print("Downloading", name, flush=True)
        with urlopen(url, timeout=120) as response:
            data = response.read()
        path.write_bytes(data)
    return path


def background():
    """Use the coarser Lands Department raster at the edge of the scenery."""
    path = download("dtm.zip", "https://www.landsd.gov.hk/landsd_psi_data/SMO/data/Whole_HK_DTM_5m.zip")
    with zipfile.ZipFile(path) as archive, archive.open("Whole_HK_DTM_5m.asc") as f:
        meta = dict(next(f).decode().split() for _ in range(6))
        assert float(meta["cellsize"]) == STEP
        columns = ((X + ORIGIN[0] - float(meta["xllcorner"])) / STEP).astype(int)
        rows = int(meta["nrows"]) - 1 - ((Z + ORIGIN[1] - float(meta["yllcorner"])) / STEP).astype(int)
        return np.array([np.fromstring(line.decode(), sep=" ")[columns]
                         for j, line in enumerate(f) if rows[-1] <= j <= rows[0]])[::-1]


def lidar():
    """Mosaic the half-metre bare-earth tiles. Keep a mask outside their coverage."""
    index = json.loads(download("tiles.json", INDEX).read_text())
    urls = {t["attributes"]["TILE_NAME"]: t["attributes"]["URL"] for t in index["features"]}
    grid = np.full((len(Z)*10, len(X)*10), np.nan, dtype=np.float32)
    for name in TILES:
        path = download(name + ".zip", urls[name])
        with zipfile.ZipFile(path) as archive:
            filename, = [n for n in archive.namelist() if n.lower().endswith(".tif")]
            with TiffFile(io.BytesIO(archive.read(filename))) as tif:
                page = tif.pages[0]
                assert tuple(page.tags["ModelPixelScaleTag"].value[:2]) == (0.5, 0.5)
                east, north = page.tags["ModelTiepointTag"].value[3:5]
                data = page.asarray()[::-1]
        x = round((east - ORIGIN[0] - X[0])*2)
        z = round((north - ORIGIN[1] - Z[0])*2) - data.shape[0]
        xx, zz = max(0, x), max(0, z)
        dest = grid[zz:z+data.shape[0], xx:x+data.shape[1]]
        dest[:] = data[zz-z:zz-z+dest.shape[0], xx-x:xx-x+dest.shape[1]]
    grid[(grid < -5) | (grid > 500)] = np.nan
    return grid


def roads():
    """Sample the actual rendered segments, including junction connectors, once."""
    seen = set()
    for r in json.loads((SOURCE / "routes.json").read_text()).values():
        for points in [[p for leg in r["legs"] for p in leg["points"]]] + [l["points"] for l in r["links"]]:
            for a, b in zip(points, points[1:]):
                key = tuple(sorted([tuple(a), tuple(b)]))
                d = np.subtract(b, a)
                length = np.linalg.norm(d)
                if key in seen or length < .1:
                    continue
                seen.add(key)
                n = int(np.ceil(length))
                normal = d[::-1] * [-1, 1] / length
                for t in (np.arange(n)+.5)/n:
                    yield a+t*d, normal


def road_samples(grid):
    points, normals = map(np.array, zip(*roads()))
    # Exclude kerbs and retaining walls. Use the median of a central 4 m swath.
    cross = points[:, None, :] + normals[:, None, :] * np.linspace(-2, 2, 9)[None, :, None]
    ij = (cross - [X[0], Z[0]]) * 2 - .5
    heights = np.nanmedian(map_coordinates(grid, [ij[..., 1], ij[..., 0]], order=1), axis=1)
    if not np.isfinite(heights).all():
        raise ValueError("Missing LiDAR along the route")
    return points, heights


def encode(x, z, step, terrain):
    # Delta encode centimetres along each row for a compact local asset.
    cm = np.rint(terrain*100).astype(int)
    return dict(x=int(x), z=int(z), step=step, rows=np.diff(cm, axis=1, prepend=0).tolist())


def road_fit(d, observed, sigma):
    # Pick the height band of the closest carriageway before smoothing along it.
    # This keeps the upper and lower legs of a switchback independent.
    weights = np.exp(-(d*d - d[:, :1]**2)/(2*sigma**2))
    initial = observed[:,0]
    for _ in range(3):
        residual = observed - initial[:,None]
        initial = np.average(observed, axis=1, weights=weights/(1+(residual/2.6)**6))
    return initial


def build():
    grid = lidar()
    points, heights = road_samples(grid)
    tree = cKDTree(points)
    coords = np.stack(np.meshgrid(X, Z), axis=-1)
    # Median downsampling at each 5 m grid post suppresses isolated returns.
    samples = np.pad(grid, ((5,0),(5,0)), constant_values=np.nan)[:-5,:-5]
    blocks = samples.reshape(len(Z),10,len(X),10)
    covered = np.isfinite(blocks).any(axis=(1,3))
    terrain = background()
    terrain[covered] = np.nanmedian(blocks.transpose(0,2,1,3)[covered],axis=(1,2))
    terrain = gaussian_filter(terrain, .7)

    # Fit a single road surface in map space. Shared junctions and reversed
    # traversals therefore have identical elevations. Smooth short anomalies
    # along the road without averaging in the adjacent hillside.
    distance = tree.query(coords)[0]
    near = distance < 26
    d, i = tree.query(coords[near], k=80)
    initial = road_fit(d, heights[i], 7)
    t = np.clip((distance[near]-12)/14,0,1)
    terrain[near] = initial + t*t*(3-2*t)*(terrain[near]-initial)
    assert np.isfinite(terrain).all()
    out = encode(X[0], Z[0], STEP, terrain)
    out["insets"] = []
    # One-metre grids around the two hairpins, where a 5 m raster
    # interpolates across neighbouring roads with different elevations.
    for x0, z0, x1, z1 in [(40, 985, 145, 1105), (460, 95, 540, 180)]:
        x, z = np.meshgrid(np.arange(x0,x1+1), np.arange(z0,z1+1))
        xy = np.c_[x.ravel(), z.ravel()]
        d, i = tree.query(xy, k=60)
        fine = road_fit(d, heights[i], 3.6)
        outside = np.clip((d[:,0]-9)/12,0,1)
        reference = map_coordinates(terrain,[(xy[:,1]-Z[0])/STEP,(xy[:,0]-X[0])/STEP],order=1)
        fine += (reference-fine)*outside*outside*(3-2*outside)
        out["insets"].append(encode(x0, z0, 1, fine.reshape(x.shape)))
    (SOURCE / "elevation.json").write_text(json.dumps(out, separators=(",",":")))
    print(len(points), "road samples, elevation range", heights.min(), heights.max())


if __name__ == "__main__":
    build()


