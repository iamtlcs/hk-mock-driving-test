"""Blender 4.5. Rebuild the named landmarks from the Lands Department survey.
Run at the repository root. See ARTWORK.md and public/landmarks/NOTICE.txt.
Coordinates below are metres east and north of (837000, 814000), Z in HKPD.
"""

import itertools
import json
import math
import os
import runpy
import struct
import subprocess
import sys
import tempfile
from pathlib import Path

import bmesh
import bpy
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree

bpy.ops.wm.read_factory_settings(use_empty=True)
pages = json.loads(Path("src/landmarks.json").read_text())
out = Path("survey/architecture")
out.mkdir(exist_ok=True)
catalog = []
meshes = {"car": {}, "van": {}}
materials = {}
cream, alloy, ink = "eee5cf", "a2acac", "323941"
glass, green, brass = "31536b", "205355", "d0ac65"


def atlas(page):
    # Source UVs use a top-left origin. Blender exposes linear RGB bottom up.
    name = page["id"] + ".webp"
    with tempfile.TemporaryDirectory() as cache:
        file = Path(cache) / name
        file.write_bytes(
            subprocess.check_output(
                [
                    os.environ.get("LANDMARK_GIT", "git"),
                    "show",
                    "9726dc8:public/landmarks/" + name,
                ]
            )
        )
        image = bpy.data.images.load(str(file))
        w, h = image.size
        pixels = np.empty(h * w * 4, np.float32)
        image.pixels.foreach_get(pixels)
        bpy.data.images.remove(image)
    rgb = pixels.reshape(h, w, 4)[::-1, :, :3]
    return np.rint(
        255 * np.where(rgb < 0.0031308, 12.92 * rgb, 1.055 * rgb ** (1 / 2.4) - 0.055)
    )


def material(tint):
    if tint not in materials:
        mat = bpy.data.materials.new(tint)
        mat.diffuse_color = tuple((c / 255) ** 2.2 for c in bytes.fromhex(tint[:6])) + (
            1,
        )
        materials[tint] = mat
    return materials[tint]


def face(points, color):
    start = len(vertices)
    vertices.extend(points)
    polygons.append(tuple(range(start, len(vertices))))
    colors.append(color)


def shell(page, parts, plaster, glazing, roof, skirt):
    # The original models retain curved footprints, recesses, stair cores and
    # actual rooftop equipment. Use a robust swatch per triangle, never a decal.
    tex = atlas(page)
    raw = np.fromfile("survey/landmarks/" + page["id"] + ".bin", dtype="<i2").reshape(
        -1, 5
    )
    base = np.array(list(bytes.fromhex(plaster)))
    parts_xyz = []
    offset = 0
    for i, (x, y, size, count, repeat) in enumerate(page["parts"]):
        chunk = raw[offset : offset + count]
        offset += count
        if i not in parts:
            continue
        xyz = chunk[:, :3].reshape(-1, 3, 3)[:, :, [0, 2, 1]] * 0.01 + origin
        parts_xyz.append(xyz.reshape(-1, 3))
        uv = chunk[:, 3:] / 1024 if repeat else chunk[:, 3:].view("<u2") / 65535
        st = np.array(
            [[1 / 3] * 3, [0.65, 0.2, 0.15], [0.15, 0.65, 0.2], [0.2, 0.15, 0.65]]
        ) @ uv.reshape(-1, 3, 2)
        st = st % 1 if repeat else np.clip(st, 0, 0.99999)
        col, row = np.int32((st * size + [x, y]) * tex.shape[0] / 4).T
        samples = np.median(tex[row, col], axis=0)
        normals = np.cross(xyz[:, 1] - xyz[:, 0], xyz[:, 2] - xyz[:, 0])
        magnitude = np.linalg.norm(normals, axis=1)
        low = xyz[:, :, 2].min()
        for tri, rgb, n, length in zip(xyz, samples, normals, magnitude):
            if length < 0.002:
                continue
            if abs(n[2]) > length * 0.68:
                tone = roof
            elif rgb.max() - rgb.min() < 4 and rgb.mean() < 80:
                tone = plaster
            elif rgb.mean() < 86 or rgb[2] - rgb[0] > 12 or rgb[1] - rgb[0] > 24:
                tone = glazing
            else:
                # Quantise daylight into a small palette for adjoining panels.
                tone = bytes(
                    np.clip(
                        np.rint((0.68 * base + 0.32 * rgb) / 12) * 12, 0, 255
                    ).astype("uint8")
                ).hex()
            face(tri, tone)
            # Continue only the bottoms of exterior walls into sloping terrain.
            if abs(n[2]) < length * 0.1 and low < foundation + 1:
                for j in range(3):
                    a, b = tri[j], tri[j - 1]
                    if max(a[2], b[2]) < low + 0.6 and abs(a[2] - b[2]) < 0.15:
                        face([b, a, a - [0, 0, skirt], b - [0, 0, skirt]], plaster)

    return parts_xyz


class Wall:
    """Local face coordinates along the survey edge, height, outward depth."""

    def __init__(self, x, y, u, v, side=1):
        self.o = Vector((x, y, 0))
        self.r = Vector((u - x, v - y, 0))
        self.w = self.r.length
        self.r.normalize()
        self.n = Vector((-self.r.y, self.r.x, 0)) * side

    def at(self, x, z, d):
        return self.o + self.r * x + self.n * d + Vector((0, 0, z))

    def panel(self, x, z, w, h, d, color, depth=0):
        front = [
            self.at(x + u * w, z + v * h, d)
            for u, v in [(0, 0), (1, 0), (1, 1), (0, 1)]
        ]
        face(front, color)
        if depth:
            back = [p - self.n * depth for p in front]
            for i in range(4):
                face([back[i - 1], back[i], front[i], front[i - 1]], color)

    def band(self, z, h, d, color):
        self.panel(0, z, self.w, h, d, color, d + 0.04)

    def lights(self, x, z, width, h, count, d, color, frame, *, doors=False):
        self.panel(x, z, width, h, d, color + "-" + str(count | (128 if doors else 0)))
        for i in range(count + 1):
            self.panel(x + width * i / count - 0.038, z, 0.076, h, d + 0.034, frame)
        self.panel(x, z + h * 0.74, width, 0.075, d + 0.039, frame)

    def lettering(self, text, x, z, width, h, depth, color):
        # Outline the built-in Blender font on the fascia, so the letters
        # follow the wall and need no image or extra typeface in the player.
        curve = bpy.data.curves.new("sign", "FONT")
        curve.body = text
        curve.resolution_u = 2
        obj = bpy.data.objects.new("sign", curve)
        bpy.context.collection.objects.link(obj)
        deps = bpy.context.evaluated_depsgraph_get()
        evaluated = obj.evaluated_get(deps)
        mesh = evaluated.to_mesh()
        pos = np.array([v.co[:2] for v in mesh.vertices])
        uv = (pos - pos.min(0)) / np.ptp(pos, axis=0)
        # Some surveyed edges run right to left as seen from the street.
        if self.r.cross(self.n).z > 0:
            uv[:, 0] = 1 - uv[:, 0]
        points = [self.at(x + u * width, z + v * h, depth) for u, v in uv]
        mesh.calc_loop_triangles()
        for tri in mesh.loop_triangles:
            face([points[i] for i in tri.vertices], color)
        evaluated.to_mesh_clear()
        bpy.data.objects.remove(obj, do_unlink=True)
        bpy.data.curves.remove(curve)

    def arch(self, x, z, r, d, stone):
        # Fanlights with separate stained panes and stone voussoirs.
        def arc(i, radius, offset):
            a = math.pi * i / 12
            return self.at(x + radius * math.cos(a), z + radius * math.sin(a), offset)

        for i in range(12):
            face(
                [self.at(x, z, d), arc(i, r, d), arc(i + 1, r, d)],
                ["36426b", "89584e", "325653"][i % 3],
            )
            face(
                [
                    arc(i, r, d + 0.07),
                    arc(i + 1, r, d + 0.07),
                    arc(i + 1, r + 0.16, d + 0.07),
                    arc(i, r + 0.16, d + 0.07),
                ],
                stone,
            )
            if i % 2 == 0:
                face(
                    [
                        self.at(x, z, d + 0.02),
                        arc(i, r, d + 0.02),
                        arc(i + 0.24, r, d + 0.02),
                    ],
                    ink,
                )


def kindergarten():
    # Staggered orange stair landings and white rails on Hawthorn Road.
    for edge, bottom, levels in [
        ((361.82, 74.94, 361.78, 78.91), 47.85, 2),
        ((364.24, 78.98, 364.18, 81.87), 47.85, 2),
        ((367.85, 82.15, 367.59, 90.68), 48, 2),
        ((382.08, 82.31, 381.87, 99.08), 48, 3),
    ]:
        wall = Wall(*edge)
        for i in range(levels):
            z = bottom + i * 3.72
            wall.band(z, 0.56, 0.23, "c17452")
            wall.lights(
                0.38,
                z + 0.84,
                wall.w - 0.76,
                2.15,
                round(wall.w / 1.2),
                0.14,
                "47666a",
                cream,
            )
            wall.band(z + 3.12, 0.27, 0.56, "f2c49b")
        top = bottom + levels * 3.72
        for j in range(3):
            wall.band(top + j * 0.32, 0.055, 0.14, cream)
        for j in range(int(wall.w)):
            wall.panel(j + 0.12, top, 0.065, 0.8, 0.17, cream)

    entry = Wall(361.82, 74.94, 361.78, 78.91)
    for i in range(13):
        entry.panel(
            i * 0.299,
            47.13,
            0.188,
            1.96,
            0.32,
            ["b05c44", "dda443", "648782", "51738f"][i % 4],
            0.1,
        )
    entry.band(49, 0.11, 0.34, cream)


def primary():
    wall = Wall(395.85, 149.06, 408.11, 175.40)
    wall.band(39.35, 15.9, 0.29, "cb8272")
    for i in range(4):
        z = 40.05 + i * 3.68
        wall.lights(1.1, z, 3.2, 2.51, 3, 0.33, glass, cream)
        wall.lights(5.4, z, 16.2, 1.72, 15, 0.33, "544f55", "b09783")
        wall.lights(22.8, z, 4.9, 2.23, 4, 0.33, glass, cream)
        wall.panel(5.22, z - 0.12, 16.61, 0.16, 0.44, "dfac90", 0.34)
    for x in [0, 4.7, 21.97, 28.28]:
        wall.panel(x, 39.36, 0.57, 16.02, 0.51, "b76f5b", 0.45)
    wall.band(55.16, 0.28, 0.65, cream)
    wall.panel(6.3, 39.3, 12, 2.6, 0.45, "38658c", 0.15)
    for i in range(30):
        wall.panel(6.45 + i * 0.397, 39.3, 0.043, 2.6, 0.51, "7192ab")
    wall.panel(6.11, 41.93, 12.4, 0.19, 0.78, cream, 0.6)
    flank = Wall(395.53, 148.94, 408.25, 142.85, -1)
    for z in (40.4, 44, 47.6):
        flank.lights(0.56, z, 12.8, 2.41, 10, 0.17, glass, cream)
        flank.band(z + 2.45, 0.19, 0.34, "e2b4a2")


def blue_garden():
    wall = Wall(514, 210.12, 506.38, 221.11)
    wall.band(51.4, 19.76, 0.08, "dfa967")
    for i in range(6):
        z = 51.55 + i * 3.18
        wall.lights(0.46, z + 0.8, 6.7, 1.87, 5, 0.16, glass, cream)
        wall.lights(8, z + 0.44, 4.7, 2.13, 4, 0.18, "475557", alloy)
        wall.band(z, 0.19, 0.22, cream)
        wall.panel(7.73, z, 5.19, 0.2, 0.88, cream, 1)
        wall.panel(7.73, z + 0.2, 5.19, 0.56, 0.87, "70847a", 0.11)
        for j in range(3):
            wall.panel(7.73, z + 0.83 + j * 0.16, 5.19, 0.052, 0.88, cream)
        wall.panel(7.73, z + 2.73, 5.19, 0.16, 0.92, "457563" if i % 2 else cream, 0.97)
    wall.panel(3.54, 51.4, 0.24, 19.76, 0.22, cream, 0.18)


def ellipsis():
    # A pale stone sail meets a curved green curtain wall at the tip.
    wall = Wall(131.71, 594.19, 155.33, 576.68, -1)
    wall.lights(1, 11.9, wall.w - 2, 4.11, 13, 0.25, green, alloy)
    wall.band(15.51, 0.82, 1.59, "55545a")
    wall.band(16.34, 0.12, 1.62, brass)
    wall.panel(1, 16.43, wall.w - 2, 9.1, 0.19, "c2b9a7", 0.24)
    for i in range(1, 13):
        wall.panel(i * 2.24, 16.43, 0.044, 9.1, 0.21, "968e81")
    for z in [18.7, 21, 23.3]:
        wall.panel(1, z, wall.w - 2, 0.045, 0.23, "9c9687")
    # The arc is fitted to the individual surveyed chords at the entrance.
    for a, b in itertools.pairwise(arc_points):
        bay = Wall(*a, *b, -1)
        for z, h in [(10.8, 4.7), (16.33, 3.17), (19.5, 3.7), (23.2, 3.7)]:
            bay.panel(0, z, bay.w, h, 0.13, "125259-1")
        bay.panel(0, 11.76, 0.085, 15.24, 0.21, "528183", 0.12)
        for z in [15.55, 19.5, 23.2, 26.9]:
            bay.band(z, 0.18, 0.23, alloy)

    # A single continuous fascia, with shared corners even on the bend.
    def rim(p, z, offset):
        v = Vector(p)
        return (*(v + (v - Vector((159.6, 584))).normalized() * offset), z)

    for a, b in itertools.pairwise(arc_points):
        for z, h, color in [(15.5, 0.85, "55545a"), (16.35, 0.12, brass)]:
            face(
                [
                    rim(a, z, 1.71),
                    rim(b, z, 1.71),
                    rim(b, z + h, 1.71),
                    rim(a, z + h, 1.71),
                ],
                color,
            )
        face(
            [rim(a, 15.5, 1.71), rim(b, 15.5, 1.71), rim(b, 15.5, 0), rim(a, 15.5, 0)],
            ink,
        )
        face(
            [
                rim(a, 16.47, 1.71),
                rim(b, 16.47, 1.71),
                rim(b, 16.47, 0),
                rim(a, 16.47, 0),
            ],
            alloy,
        )


def municipal():
    # Curved market arcade and recessed upper louvres.
    wall = Wall(177.19, 475.33, 207.56, 453.49)
    for i in range(8):
        z = 20 + i * 4.5
        wall.lights(0.8, z, wall.w - 1.6, 2.25, 21, 0.18, "43545a", "908877")
        wall.band(z + 2.3, 0.37, 0.57, "dfd7bc")
    wall.lights(1.3, 10.56, 10.5, 6.42, 6, -3.7, glass, alloy)
    for i in range(14):
        wall.panel(2, 10.46 + i * 0.24, 4.54, 0.24, -0.21 * i, "af9a82", 0.31)
    for x in [1.8, 6.55]:
        for j in range(8):
            wall.panel(x, 11 + j * 0.36, 0.14, 1, -0.32 * j, ink, 0.33)
    for j in range(3):
        x = j * 7.52 + 13.86
        wall.lights(x, 10.38, 7.24, 4.96, 5, 0.17, green, alloy)
        for i in range(3):
            wall.panel(x + 1.1 + i * 1.92, 11.45, 1.51, 2.4, 0.24, cream)
            wall.panel(
                x + 1.18 + i * 1.92,
                11.76,
                1.35,
                2.01,
                0.26,
                ["946146", "9f985f", "608884"][i],
            )
            wall.panel(x + 1.31 + i * 1.92, 13.21, 1.11, 0.23, 0.28, cream)
        wall.panel(x, 11, 0.47, 7.56, 0.73, "b79b83", 0.75)
        wall.panel(
            x + 0.48,
            15.45,
            5.76,
            0.95,
            0.41,
            ["b88456", "946754", "53756a"][j % 3],
            0.39,
        )
    wall.band(17.57, 0.56, 0.94, cream)
    wall.panel(1.4, 17.14, 10.54, 1.85, 1.01, "dbc7ad", 0.94)
    wall.lettering("WONG NAI CHUNG", 2.12, 18.19, 9.12, 0.56, 1.05, ink)
    wall.lettering("MUNICIPAL SERVICES BUILDING", 2.18, 17.51, 9, 0.35, 1.05, ink)
    for a, b in itertools.pairwise(market_arc):
        bay = Wall(*a, *b)
        bay.lights(0, 10.74, bay.w, 3.2, 2, 0.16, "294b54", alloy)
        bay.band(14.13, 1.5, 0.27, "deb99d")
        bay.band(15.68, 1.07, 0.21, ink)
        bay.band(16.79, 0.37, 0.52, cream)
    west = Wall(173.68, 437.14, 159.66, 475.42)
    for j in range(9):
        west.band(18 + j * 4.37, 1.78, 0.26, "626962")
        west.band(19.85 + j * 4.37, 0.23, 0.56, cream)


def police():
    wall = Wall(333.34, 245.43, 322.01, 264.66, -1)
    wall.band(22.55, 33.41, 0.21, "bdbfb5")
    for i in range(8):
        z = 28.55 + i * 3.27
        wall.lights(1.32, z, 19.62, 1.45, 16, 0.24, "404e58", "929996")
        wall.panel(1.24, z - 0.12, 19.8, 0.13, 0.47, cream, 0.26)
        for x in [3.8, 8.71, 15, 19.6]:
            wall.panel(x, z - 0.43, 0.77, 0.45, 0.58, alloy, 0.36)
            wall.panel(x + 0.06, z - 0.37, 0.65, 0.32, 0.59, ink)
    for x in [0.05, 20.79]:
        wall.panel(x, 22.55, 1.46, 33.56, 0.71, "3c4859", 0.55)
    wall.lights(8.98, 22.45, 6.9, 3.55, 5, 3.21, green, alloy, doors=True)
    wall.panel(8.72, 26.1, 7.26, 0.44, 3.48, "29384c", 0.65)
    for x in (9.25, 15.22):
        wall.panel(x, 22.48, 0.43, 3.61, 3.39, "9b9996", 0.51)
    wall.panel(10.3, 25.44, 4.33, 0.61, 3.26, "23364a")
    wall.lettering("POLICE", 10.9, 25.53, 3.12, 0.43, 3.3, brass)
    wall.panel(6, 26.42, 10.6, 0.51, 1.58, "475a6d", 1.4)
    wall.panel(6.2, 26.95, 10.1, 0.09, 1.59, brass)


arc_points = [
    (155.33, 576.68),
    (156.46, 575.82),
    (157.79, 575.10),
    (159.27, 575.04),
    (161.06, 575.36),
    (162.95, 576.32),
    (164.50, 577.82),
    (165.48, 578.34),
    (166.57, 580.32),
    (167.45, 582.06),
    (168.08, 583.73),
    (168.72, 586.07),
]
market_arc = [
    (158.67, 477.68),
    (161.36, 478.51),
    (164.79, 478.97),
    (167.26, 479),
    (169.76, 478.64),
    (171.51, 477.18),
    (173.06, 475.74),
]


def olympic():
    wall = Wall(336.75, 975.88, 367.31, 1018.75)
    wall.band(24.22, 9.86, 0.11, "54616c")
    for z in [24.54, 27.92, 31.3]:
        wall.lights(0.15, z, wall.w - 0.3, 2.18, 35, 0.22, "23565e", "759698")
        wall.band(z + 2.24, 0.15, 0.51, alloy)
    for j in range(8):
        wall.panel(1.4 + j * 7.1, 20.46, 0.45, 3.78, 0.32, "d3cdbd", 1.72)
    wall.lights(36.98, 20.61, 13.95, 3.49, 9, 0.16, green, alloy)
    wall.panel(38.91, 24.14, 12.81, 1.28, 0.57, "25464d", 0.51)
    wall.lettering("OLYMPIC HOUSE", 39.87, 24.45, 10.92, 0.64, 0.62, cream)
    crown = Wall(341.25, 974.56, 363.75, 1006.06)
    crown.band(34, 4.54, 0.22, "986251")
    for i in range(17):
        crown.panel(0.5 + i * 2.24, 34, 0.23, 4.5, 0.65, "c38c71", 0.46)


def stadium():
    # Twin service doors and concrete ventilation slots across the north entry.
    for i, edge in enumerate(
        [
            (373.5, 1029.38, 378.56, 1036.56),
            (378.56, 1036.56, 386.19, 1040.12),
            (386.19, 1040.12, 390.19, 1035.38),
        ]
    ):
        w = Wall(*edge)
        w.band(17.09, 8.35, 0.11, "bcb6ab")
        w.band(24.94, 0.51, 0.33, cream)
        w.panel(0.44, 17.11, w.w - 1.03, 4.89, 0.21, ink, 0.15)
        for j in range(19):
            w.panel(
                0.68,
                17.2 + j * 0.234,
                w.w - 1.51,
                0.18,
                0.29,
                "696e76" if i else "535962",
            )
        w.panel(0.32, 22.05, w.w - 0.86, 0.21, 0.77, "6a6a60", 0.71)
        for j in range(5):
            w.panel(0.78, 23.11 + j * 0.23, w.w - 1.5, 0.12, 0.14, "454847")
        for x in [0.04, w.w - 0.36]:
            w.panel(x, 17, 0.35, 8.36, 0.51, "d3cbbc", 0.43)
    # Exposed ribs along the two rising roof arches. Keep the bowl open.
    for crown in [
        [
            (437.54, 827.21, 54.5),
            (438.67, 844.27, 60.9),
            (439.8, 861.9, 65.5),
            (441, 879.9, 68.2),
            (442.22, 898.05, 69.2),
            (443.4, 916.2, 68.2),
            (444.6, 934.2, 65.5),
            (445.7, 951.8, 60.9),
            (446.81, 967.59, 55),
        ],
        [
            (385.48, 883.54, 58.4),
            (386.7, 901.9, 59.4),
            (387.9, 919.9, 58.4),
            (389.07, 937.88, 55.7),
            (398.3, 955, 51.1),
            (422.94, 986.87, 38.1),
        ],
    ]:
        for a, b in itertools.pairwise(crown):
            for h in [0, -2.9]:
                u, v = Vector(a) + Vector((0, 0, h)), Vector(b) + Vector((0, 0, h))
                face([u, v, v + Vector((0, 0, 0.46)), u + Vector((0, 0, 0.46))], cream)
            for j in range(4):
                u = Vector(a).lerp(Vector(b), j / 4)
                v = Vector(a).lerp(Vector(b), (j + 1) / 4)
                shift = Vector((0, 0, 2.9))
                if j % 2:
                    u -= shift
                else:
                    v -= shift
                face([u, v, v + Vector((0, 0, 0.26)), u + Vector((0, 0, 0.26))], alloy)


def safety():
    wall = Wall(342.79, 1027.27, 351.34, 1039.84, -1)
    wall.band(20.81, 15.6, 0.14, "bec4c5")
    for i in range(4):
        z = 21.82 + i * 3.35
        wall.lights(0.63, z, 8.8, 1.9, 6, 0.18, glass, alloy)
        wall.panel(0.54, z + 1.96, 9.03, 0.19, 0.52, cream, 0.37)
    wall.panel(10.1, 20.82, 4.62, 14.6, 0.26, "607786", 0.13)
    wall.lights(10.23, 20.84, 3.7, 3.12, 2, 0.41, green, alloy, doors=True)
    wall.panel(9.94, 24, 4.97, 0.25, 1.1, cream, 0.94)
    for i in range(5):
        wall.panel(11.12 + i * 0.54, 25, 0.19, 9.63, 0.68, cream, 0.49)


def academy():
    wall = Wall(353.18, 1042.04, 378.38, 1078.19, -1)
    wall.band(19.76, 14.74, 0.18, "c6c5ba")
    for i in range(4):
        z = 20.22 + i * 3.58
        for j in range(9):
            wall.lights(1.1 + j * 4.61, z, 3.78, 2.05, 4, 0.21, "566671", alloy)
        wall.band(z + 2.22, 0.18, 0.55, cream)
    for j in range(10):
        wall.panel(0.55 + j * 4.61, 19.71, 0.27, 14.8, 0.49, "e1dbc8", 0.34)
    wall.band(34.5, 0.41, 0.71, "616a73")


def hotel():
    # Hotel portico. The entrance is recessed behind the upper granite wall.
    wall = Wall(-157.53, 1334.42, -131.18, 1359.79)
    wall.band(10.06, 19.82, 0.22, "526574")
    for i in range(4):
        wall.lights(
            0.16, 10.31 + i * 4.64, wall.w - 0.32, 3.96, 24, 0.27, "28414e", "73838b"
        )
        wall.band(14.33 + i * 4.64, 0.28, 0.52, alloy)
    wall.band(9.58, 0.51, 0.84, cream)
    for i in range(5):
        x = 2.3 + 7.4 * i
        wall.panel(x, 4.17, 0.85, 5.44, 0.48, "ab9883", 1.55)
        wall.panel(x - 0.06, 4.18, 0.97, 1.6, 0.55, ink, 1.64)
        wall.panel(x - 0.04, 9.09, 0.93, 0.18, 0.54, brass, 1.61)
    wall.lights(15.78, 4.79, 20, 4.45, 14, -0.27, green, brass, doors=True)
    wall.lights(1.37, 4.79, 13, 4.45, 8, 0.38, glass, brass)
    wall.band(10.28, 0.19, 0.78, brass)


def church():
    stone = "cbbea8"
    wall = Wall(32.04, 1015.70, 65.14, 1023.50, -1)
    wall.band(20.43, 7.37, 0.12, stone)
    for i in range(8):
        x = 2.14 + i * 4.22
        wall.panel(x - 1.76, 20.52, 3.52, 6.45, 0.18, "bdb29f", 0.07)
        wall.lights(x - 0.74, 20.91, 1.48, 3.56, 2, 0.24, "243445", ink)
        for j in range(5):
            for k in range(2):
                color = ["485d57", "753e38", "303b61", "5b5140"][(i + j * 3 + k) % 4]
                wall.panel(x - 0.68 + k * 0.73, 21 + j * 0.68, 0.62, 0.58, 0.28, color)
        wall.arch(x, 24.86, 0.79, 0.23, cream)
        wall.panel(x - 2.08, 20.48, 0.34, 6.66, 0.32, "d5c9b4", 0.24)
        wall.panel(x - 0.87, 20.8, 1.74, 0.14, 0.43, cream, 0.22)
    for z, h, d, col in [
        (26.87, 0.17, 0.31, cream),
        (27.19, 0.27, 0.55, "9e927e"),
        (27.46, 0.29, 0.68, "ded3bf"),
        (27.77, 0.09, 0.74, ink),
    ]:
        wall.band(z, h, d, col)
    # The terrace stays level while the retaining wall rises with the street.
    # Clipped hedges form two low arches between the stone planters.
    wall.panel(0, 13, 19.1, 7.44, 1.01, "ad9f90", 0.98)
    for i in range(5):
        wall.panel(i * 4.61 + 0.09, 15, 0.46, 5.42, 1.06, stone, 0.11)
    for i in range(6):
        wall.panel(0, 17.87 + 0.44 * i, 19.1, 0.024, 1.02, "8b8174")
    wall.panel(0, 20.42, 19.1, 0.16, 1.07, stone, 1.04)
    wall.panel(0, 21.26, 19.1, 0.14, 1.08, cream, 0.31)
    for i in range(5):
        x = 0.3 + 4.61 * i
        wall.panel(x - 0.26, 20.54, 0.52, 0.84, 1.1, "c1b5a6", 0.37)
        wall.panel(x - 0.17, 21.4, 0.34, 0.29, 1.05, stone, 0.28)
        wall.panel(x - 0.24, 21.69, 0.48, 0.15, 1.1, "55693b", 0.41)
        if i == 4:
            break
        for j in range(12):
            u = x + 0.38 + 0.34 * j
            wall.panel(u, 20.57, 0.11, 0.71, 1, stone, 0.14)
            wall.panel(u - 0.046, 20.66, 0.2, 0.29, 1.04, cream, 0.2)
        if i in (0, 2):
            for post in [x + 0.44, x + 3.92]:
                wall.panel(post, 20.58, 0.39, 2.89, 0.73, "304732", 0.3)
            wall.panel(x + 0.36, 23.12, 4.02, 0.44, 0.78, "405535", 0.38)
    tower = Wall(60.4, 1022.7, 64.5, 1023.7, -1)
    for w in [tower, Wall(60.4, 1022.7, 59.4, 1026.9)]:
        w.band(35.8, 7.32, 0.23, stone)
        for x in [1.39, 2.78]:
            w.panel(x - 0.55, 39.15, 1.1, 2.53, 0.29, ink)
            for j in range(9):
                w.panel(x - 0.53, 39.26 + j * 0.26, 1.06, 0.085, 0.33, "85817a")
        for x in [0.1, 1.98, 3.84]:
            w.panel(x, 38.82, 0.26, 3.51, 0.42, cream, 0.24)
        for z in [36.15, 38.76, 42.06, 42.69]:
            w.band(z, 0.23, 0.57, cream)
        for i in range(16):

            def point(j, r, surface=w):
                a = j * math.pi / 8
                return surface.at(2.1 + math.cos(a) * r, 37.56 + math.sin(a) * r, 0.38)

            face(
                [w.at(2.1, 37.56, 0.38), point(i, 0.77), point(i + 1, 0.77)],
                glass if i % 2 else ink,
            )
            face(
                [
                    point(i, 0.77),
                    point(i + 1, 0.77),
                    point(i + 1, 0.94),
                    point(i, 0.94),
                ],
                cream,
            )


# Street-15, part 1. One level terrace supports the entire row, even
# where the road drops almost twenty metres. These are the actual wall
# corners and survey contact heights from street-15, not shop frontages.
pool_edge = [
    (383.57, 376.82, 41.0),
    (378.21, 384.97, 40.2),
    (372.81, 392.77, 39.3),
    (369.08, 397.55, 38.7),
    (354.74, 414.12, 36.5),
    (343.05, 427.52, 34.7),
    (331.95, 440.11, 33.0),
    (325.47, 447.75, 32.0),
    (308.75, 467.45, 29.5),
    (300.14, 477.29, 28.1),
    (284.93, 495.05, 25.9),
    (273.88, 506.82, 24.3),
    (266.85, 513.14, 23.4),
]


def terrace():
    # Warm stone courses, recessed expansion joints and a planted coping.
    top = 43.69
    stone = ["b9a58c", "c5b39c", "cdbba3", "c2ae97", "bfab94"]
    for i, (a, b) in enumerate(itertools.pairwise(pool_edge)):
        wall = Wall(*a[:2], *b[:2])
        wall.band(b[2] - 0.6, top - b[2] + 0.6, 0.035, "86796b")
        width = wall.w / round(wall.w / 3.2)
        for j in range(round(wall.w / width)):
            low = a[2] + (b[2] - a[2]) * (j + 1) * width / wall.w
            for k in range(math.ceil((top - low + 0.3) / 0.77)):
                z = top - (k + 1) * 0.77
                wall.panel(
                    j * width + 0.01,
                    z,
                    width - 0.02,
                    0.74,
                    0.063,
                    stone[(i + 2 * j + 3 * k) % 5],
                )
            # Drainage slots near the foot of each run.
            wall.panel((j + 0.45) * width, low + 0.61, 0.24, 0.09, 0.077, "4d4841")
        wall.band(top - 0.23, 0.24, 0.14, "e0cdb2")
        wall.band(top - 0.49, 0.26, 0.11, "53603e")
        for k in range(1, int((top - b[2]) / 3.08) + 1):
            wall.band(top - k * 3.08, 0.12, 0.13, "aa9279")


def villas(unit_faces):
    # Fit the glazing to each projecting bay of the actual terrace houses.
    # Units share a floor datum but their roof heights step down the hill.
    for v in unit_faces:
        normal = np.array([-0.75, -0.662])
        along = np.array([-0.662, 0.75])
        front = (v[:, :2] - [351, 408]) @ normal
        edge = v[front > front.max() - 1.3, :2]
        t = edge @ along
        x, y = edge[t.argmin()]
        a, b = edge[t.argmax()]
        wall = Wall(x, y, a, b)
        height = (v[:, 2].max() - 44.05) / 4
        for i in range(4):
            z = 43.78 + i * height
            wall.lights(
                0.49, z + 0.2, wall.w - 1.1, height - 0.27, 4, 0.48, "425763", "60676a"
            )
            wall.band(z, 0.19, 0.54, "a49488")
        for left in (0, wall.w - 0.58):
            wall.panel(left, 43.7, 0.58, 4 * height + 0.25, 0.61, "ad9787", 1.02)


vertices, polygons, colors = [], [], []


def model(
    name, page_id, parts, ids, ground, palette, design, *, roof=None, sill=None, skirt=5
):
    global origin, foundation
    page = pages[page_id]
    origin = np.array(page["origin"])[[0, 2, 1]]
    foundation = ground
    vertices.clear()
    polygons.clear()
    colors.clear()
    surfaces = shell(page, parts, *palette, skirt)
    if design is villas:
        villas(surfaces)
    else:
        design()
    route = "car" if page_id < 51 else "van"
    assert set(ids) <= set(page["replace"][route])
    export_model(name, route, ids, page_id, parts, design, roof, sill)


def footprint_model(name, route, ids, design):
    """Build on CSDI footprints beyond the archived street texture sheets."""
    global origin
    blocks = json.loads(Path("src/buildings.json").read_text())[route]
    rings = [np.array(blocks[i][1][:-1]) for i in ids]
    xy = np.vstack(rings)
    origin = np.rint([*xy.mean(axis=0), 0])
    vertices.clear()
    polygons.clear()
    colors.clear()
    design(*rings)
    export_model(name, route, ids, None, [], design)


def export_model(name, route, ids, page_id, parts, design, roof=None, sill=None):
    # Blender welds the survey seams and detail panels into a single editable
    # local-space mesh. Export the evaluated mesh, preserving hard edges.
    mesh = bpy.data.meshes.new(name)
    coords = np.asarray(vertices)
    # Separately surveyed towers can start below the podium parapet. Fit
    # just the joint, leaving a centimetre reveal at export precision. Keep
    # the relief of the coping rather than flattening faces onto one plane.
    if roof is not None:
        pivot, top = roof
        z = coords[:, 2]
        assert pivot < top <= z.max()
        mask = z > pivot
        z[mask] = pivot + (z[mask] - pivot) * (top - pivot) / (z.max() - pivot)
    if sill is not None:
        base, pivot = sill
        z = coords[:, 2]
        assert z.min() <= base < pivot
        mask = z < pivot
        z[mask] = pivot - (pivot - z[mask]) * (pivot - base) / (pivot - z.min())
    if design is villas:
        # Above the retaining wall coping. The first two sheets also share
        # a party wall at station -37.9 along the stepped row.
        coords[:, 2] = np.maximum(coords[:, 2], 43.71)
        if page_id in (11, 12):
            axis = np.array([-0.662, 0.75])
            t = (coords[:, :2] - [351, 408]) @ axis
            limit = np.minimum(t, -37.92) if page_id == 11 else np.maximum(t, -37.88)
            coords[:, :2] += np.outer(limit - t, axis)
    if design is church:
        # The simulated Broadwood bend cuts inside the surveyed church corner.
        # Keep the west porch and steps fixed and pull the uphill end back
        # from the line of sight to the signal.
        east = np.maximum(0, coords[:, 0] - 32)
        coords[:, 0] -= 0.105 * east
        coords[:, 1] += 0.042 * east
    mesh.from_pydata((coords - origin).tolist(), [], polygons)
    slots = list(dict.fromkeys(colors))
    for tint in slots:
        mesh.materials.append(material(tint))
    mesh.polygons.foreach_set(
        "material_index", np.array([slots.index(c) for c in colors], dtype=np.int32)
    )
    bm = bmesh.new()
    bm.from_mesh(mesh)
    bmesh.ops.remove_doubles(bm, verts=list(bm.verts), dist=0.008)
    bmesh.ops.dissolve_degenerate(bm, edges=list(bm.edges), dist=0.002)
    # Welding short survey seams can leave n-gons. The street format
    # stores exactly four indices, with a repeated third index for triangles.
    ngons = [f for f in bm.faces if len(f.verts) > 4]
    if ngons:
        bmesh.ops.triangulate(bm, faces=ngons)
    bm.to_mesh(mesh)
    bm.free()
    mesh.update()
    ob = bpy.data.objects.new(name, mesh)
    ob.location = origin.tolist()
    if route not in bpy.data.collections:
        bpy.context.scene.collection.children.link(bpy.data.collections.new(route))
    bpy.data.collections[route].objects.link(ob)
    if page_id is None:
        ob["footprints"] = ids
    else:
        ob["survey"] = pages[page_id]["id"]
        ob["parts"] = parts
    points = np.rint(np.array([v.co[:] for v in mesh.vertices]) * 100)
    assert abs(points).max() < 32768 and len(points) < 65536
    packed = bytearray(struct.pack("<I", len(points)))
    packed.extend(points.astype("<i2").tobytes())
    for f in mesh.polygons:
        idx = list(f.vertices)
        if len(idx) == 3:
            idx.append(idx[-1])
        packed.extend(struct.pack("<4H", *idx))
        color, _, panes = mesh.materials[f.material_index].name.partition("-")
        packed.extend(bytes.fromhex(color))
        packed.append(int(panes or 0))
    # Test the same centimetre-rounded positions and triangle split used
    # by Unity. Overlapping footprints are normal for a podium and tower.
    # Intersecting triangles between separate assets are not.
    indices = np.frombuffer(packed, "<u2", offset=4 + 6 * len(points)).reshape(-1, 6)[
        :, :4
    ]
    quads = indices[indices[:, 2] != indices[:, 3]]
    triangles = np.vstack([indices[:, :3], quads[:, [0, 2, 3]]])
    tree = BVHTree.FromPolygons(
        (points * 0.01 + origin).tolist(), triangles.tolist(), all_triangles=True
    )
    for other, shape in meshes[route].items():
        if tree.overlap(shape):
            raise ValueError(f"{name} overlaps {other} in {route}")
    meshes[route][name] = tree
    (out / (name + ".bin")).write_bytes(packed)
    entry = {
        "name": name,
        "page": page_id,
        "parts": parts,
        "route": route,
        "replace": ids,
    }
    if page_id is None:
        entry["origin"] = origin[[0, 2, 1]].tolist()
    catalog.append(entry)
    print(name, len(points), len(mesh.polygons))


model(
    "precious-blood-kindergarten",
    1,
    [1, 7],
    [121, 384],
    48,
    ("c9886e", "75483b", "cbbfb0"),
    kindergarten,
)
model(
    "precious-blood-primary", 3, [1], [84], 39, ("cf8e7b", "684e49", "ae978b"), primary
)
model("blue-garden", 7, [3, 4], [185], 51, ("d8a576", "506361", "d7c8ae"), blue_garden)
model(
    "the-ellipsis",
    23,
    [0, 1, 2, 3, 4],
    [350, 415],
    10,
    ("b4afa6", "19505a", "787f82"),
    ellipsis,
)
model(
    "municipal-services", 32, [0], [514], 11, ("d5c3ab", "6f6054", "938572"), municipal
)
model(
    "happy-valley-police", 44, [0, 2], [183], 23, ("babebe", "48515e", "868b87"), police
)
model("blue-pool-terrace", 15, [1], [501], 24, ("c7b398", "917f6a", "aca28e"), terrace)
for sheet, units, footprints in [
    (11, [2], [226]),
    (12, [0, 1, 2], [555, 227, 548]),
    (13, [0, 1], [228, 547]),
    (14, [2, 3], [229, 546]),
    (15, [0, 2], [234, 553]),
    (16, [2, 3], [233, 552]),
    (17, [0, 2], [232, 551]),
    (18, [0, 2], [231, 550]),
    (19, [0, 2], [230, 554]),
]:
    model(
        f"blue-pool-villas-{sheet}",
        sheet,
        units,
        footprints,
        0,
        ("ad9787", "45575b", "a5a09a"),
        villas,
    )
model("olympic-house", 51, [0, 1], [372], 21, ("70828b", "23545d", "938476"), olympic)
model(
    "hong-kong-stadium",
    52,
    [0, 1, 2, 3, 4],
    [312, 428, 440],
    16,
    ("bfbcb3", "576270", "d6d4c7"),
    stadium,
)
model(
    "road-safety-association",
    53,
    [0],
    [568],
    21,
    ("b4bbc0", "556779", "89919d"),
    safety,
)
model(
    "academy-of-innovation",
    53,
    [1, 2],
    [76, 717],
    16,
    ("cccac0", "505765", "918d85"),
    academy,
)
model(
    "crowne-plaza",
    68,
    [0, 1, 2, 3, 4],
    [53, 532],
    5,
    ("6f7884", "263a49", "858a93"),
    hotel,
)
model("st-margarets", 82, [0], [2], 20, ("cbbea8", "685a4a", "a29483"), church)
# District scripts use the same mesh builder and material library. Isolate
# their local functions so a shop, window or canopy name cannot shadow another.
for district in ("leighton", "singwoo", "bluepool", "valley", "gardens"):
    runpy.run_path(
        str(Path(__file__).with_name(f"landmark_{district}.py")), init_globals=globals()
    )

(out / "catalog.json").write_text(json.dumps(catalog, indent=2) + "\n", newline="\n")
if "--" in sys.argv:
    bpy.context.scene.display.shading.color_type = "MATERIAL"
    bpy.data.texts.new("NOTICE.txt").write(
        Path("public/landmarks/NOTICE.txt").read_text(encoding="utf-8")
    )
    ob = bpy.data.objects["st-margarets"]
    ob.select_set(True)
    bpy.context.view_layer.objects.active = ob
    for area in bpy.context.screen.areas:
        if area.type == "VIEW_3D":
            view = area.spaces.active
            view.clip_end = 6000
            view.shading.color_type = "MATERIAL"
            view.region_3d.view_location = Vector((45, 1028, 30))
            view.region_3d.view_distance = 56
            view.region_3d.view_rotation = Vector((0.52, 1, -0.4)).to_track_quat(
                "-Z", "Y"
            )
    bpy.ops.wm.save_as_mainfile(
        filepath=str(Path(sys.argv[-1]).resolve()), compress=True
    )
