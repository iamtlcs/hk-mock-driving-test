"""Additional van-route models, built in the landmark_models.py scene."""


def caroline_drum_hall():
    # The adjacent bowling centre (footprint 221) is rounded to decimetres.
    # Leave a narrow joint where the two survey sheets meet.
    rear = Wall(320.70, 1170.40, 360.03, 1131.64)
    for p in vertices:
        gap = rear.n.dot(Vector(p) - rear.o)
        if gap > -0.14:
            p[:2] -= np.array(rear.n[:2]) * (gap + 0.14)
    # 88 Caroline Hill Road. The four concrete cores in street-54 already
    # have sixteen-sided profiles. Fit the casting joints to the same chords.
    for cx, cy in [
        (313.1, 1120.77),
        (307.92, 1125.87),
        (302.63, 1131.07),
        (297.46, 1136.16),
    ]:
        for i in range(7, 15):

            def rim(step):
                a = step * math.pi / 8
                return cx + 2.515 * math.cos(a), cy + 2.515 * math.sin(a)

            arc = Wall(*rim(i), *rim(i + 1), -1)
            for level in range(5):
                arc.panel(0, 20.68 + level * 4.32, arc.w, 0.12, 0.014, "93908a")
            arc.panel(0, 19, 0.035, 20.3, 0.018, "aaa7a0")
    # Recessed service grilles visible through the spaces between drums.
    wall = Wall(294.5, 1143.78, 333.86, 1105.04, -1)
    for x in [7.43, 14.79, 22.2]:
        wall.panel(x, 21, 3.5, 2, 0.08, ink)
        for i in range(7):
            wall.panel(x, 21.1 + 0.27 * i, 3.5, 0.052, 0.13, alloy)
    wall.panel(33.5, 19.25, 21.7, 21.6, 0.16, "d7d5cc", 0.19)
    for x in (34, 35.1, 49.7, 51.2, 53.2):
        wall.panel(
            x, 20, 0.58, 20.6, 0.39, "91393b" if x in (35.1, 51.2) else "304465", 0.25
        )
    for j in range(3):
        wall.lights(36.7, 25.6 + j * 4.4, 12.1, 0.9, 12, 0.21, "52606d", alloy)
    wall.lights(36.7, 19.3, 12.1, 3.46, 9, 0.21, glass, ink, doors=True)
    wall.panel(34, 22.83, 18, 0.38, 1.15, "394961", 1.02)
    wall.panel(34, 23.21, 18, 0.09, 1.18, cream)


def leighton_hall():
    # Keep the motor court open behind the four stone portals. In the
    # simplified survey a blind wall runs through the canopy in frontages.ts.
    axis = Wall(-90.10, 1132.60, -86.01, 1123.48)
    for p in vertices:
        v = Vector(p) - axis.o
        s, d = axis.r.dot(v), axis.n.dot(v)
        if s > -21 and d < 16 and p[2] < 11.9:
            p[:2] += np.array(axis.n[:2]) * (15.35 - d) * min(1, (s + 21) / 1.8)
    wall = Wall(-97.71, 1170.76, -87.01, 1146.59, -1)
    stone = "cab6a0"
    for i in range(4):
        x = i * 6.39
        wall.panel(x, 6.3, 2.4, 6.66, 0.26, stone, 0.42)
        wall.panel(x, 6.32, 2.4, 0.61, 0.39, "63524b", 0.22)
        for y in (7.6, 9.2, 10.8):
            wall.panel(x, y, 2.4, 0.037, 0.28, "847767")
        wall.panel(x + 0.93, 9.01, 0.48, 1.42, 0.41, ink, 0.18)
        for j in range(4):
            wall.panel(x + 0.99, 9.09 + j * 0.33, 0.36, 0.27, 0.44, "fff2cd")
        wall.lights(x + 2.52, 13.16, 3.73, 2.35, 3, 0.24, "41545a", "7d756a")
        if i < 3:
            wall.lights(
                x + 2.4, 6.63, 3.99, 5.04, 4, 0.12, "203239", "53493d", doors=True
            )
            wall.panel(x + 4.25, 7.48, 0.24, 0.57, 0.21, brass)
    wall.band(11.7, 0.36, 1.52, "8d7b6a")
    wall.band(12.06, 0.11, 1.56, cream)
    wall.band(16.51, 0.18, 0.34, "ab9f8f")
    # Box hedges around the north entrance on top of the planted terrace.
    terrace = Wall(-95.69, 1183.83, -86.33, 1187.91)
    terrace.band(13.22, 0.31, 0.37, stone)
    for i in range(10):
        terrace.panel(
            i + 0.08,
            13.53,
            0.98,
            0.51 + 0.08 * (i % 3),
            0.28,
            ("516737", "446039", "556f43")[i % 3],
            0.63,
        )


def leighton_ramp():
    # The exposed car park sweeps round the hillside over the motor court.
    curve = [
        (-82.57, 1155.91),
        (-82.29, 1155.36),
        (-81.88, 1154.24),
        (-81.44, 1153.12),
        (-80.90, 1152.04),
        (-80.25, 1151.03),
        (-78.76, 1149.18),
        (-77.89, 1148.36),
        (-76.99, 1147.63),
        (-75.86, 1146.85),
        (-74.91, 1144.61),
        (-73.17, 1143.92),
        (-71.82, 1143.57),
        (-70.45, 1143.34),
    ]
    for j, (a, b) in enumerate(itertools.pairwise(curve)):
        w = Wall(*a, *b, -1)
        if j == 9:
            continue  # stair spine
        for i in range(9):
            y = 19.06 + i * 3.37
            w.panel(0, y, w.w, 1.06, 0.1, "423939")
            w.panel(0, y + 1.06, w.w, 0.17, 0.14, "865f4c")
            w.panel(0, y + 2.17, w.w, 0.042, 0.08, "ab7355")
            if j % 3 == 1:
                w.panel(0.09, y, 0.047, 1.06, 0.13, "887d70")
    core = Wall(-89.38, 1163.89, -85.28, 1154.62, -1)
    for i in range(11):
        y = 18.92 + 3.63 * i
        core.lights(3.27, y, 3.59, 2.85, 3, 0.12, "43525a", "766155")
        core.panel(0, y - 0.16, core.w, 0.075, 0.18, "ae8264")
    for x in (2.85, 7.04):
        core.panel(x, 18, 0.22, 42.3, 0.27, "ebc4a3", 0.32)


def rose_court(block_a):
    # Both blocks have paired recessed balconies, but block B has a
    # narrower stack and a different floor pitch and street-level arcade.
    w = (
        Wall(-52.97, 1084.11, -32.41, 1058.74, -1)
        if block_a
        else Wall(-36.63, 1053.55, -18.48, 1025.98, -1)
    )
    trim = "665454" if block_a else "9a8870"
    w.panel(0.1, 7.45, w.w - 0.2, 3.11, 0.11, trim, 0.15)
    for j in range(8):
        w.panel(0.36 + j * 4.05, 7.54, 3.76, 2.47, 0.16, "e1ddd3")
    w.band(10.57, 0.24, 0.88, trim)
    pitch = 3.17 if block_a else 3.11
    for i in range(11):
        y = 11.42 + i * pitch
        for x in [0.96, w.w - 7.28]:
            w.lights(x, y, 6.32, 1.74, 5, 0.13, "597478" if i % 3 else glass, alloy)
        w.lights(w.w / 2 - 1, y + 1.33, 2, 0.58, 3, 0.16, "55606a", cream)
    for x in [7.8, 18.25] if block_a else [8.95, 18.79]:
        width = 6.53 if block_a else 5.27
        d = 1.84 if block_a else 1.68
        for i in range(10 if block_a else 9):
            y = (14.76 if block_a else 16.6) + i * pitch
            w.panel(x, y, width, 0.41, d + 0.21, cream, 0.68)
            w.lights(x + 0.08, y + 0.41, width - 0.16, 2.47, 4, d, glass, alloy)
            w.panel(x, y + 0.41, width, 0.66, d + 0.13, "89a3a1" if i % 3 else trim)
            w.panel(x, y + 1.07, width, 0.075, d + 0.16, cream)
            if i % 2:
                w.panel(x + 0.21, y + 1.89, 0.82, 0.54, d + 0.19, "d5d1c6", 0.23)
                w.panel(x + 0.26, y + 1.95, 0.51, 0.41, d + 0.21, "555c60")
    for side in (
        [Wall(-52.97, 1084.11, -43.03, 1092.26)]
        if block_a
        else [
            Wall(-36.63, 1053.55, -26.33, 1060.40),
            Wall(-18.48, 1025.98, -8.04, 1032.93, -1),
        ]
    ):
        for i in range(11):
            side.lights(1.48, 11.59 + i * pitch, 2.55, 1.42, 2, 0.08, glass, alloy)
            side.lights(9.14, 11.59 + i * pitch, 2.04, 1.42, 2, 0.08, glass, alloy)


def silverwood_gate():
    # Follow the splayed corner. Cream X grilles in the stone-clad podium
    # are visible on both legs of the Link Road and Caroline Hill approach.
    for w, n in [
        (Wall(148.43, 1227.21, 149.19, 1247.86), 3),
        (Wall(149.19, 1247.86, 161.13, 1248.12), 2),
        (Wall(161.13, 1248.12, 174.71, 1231.1), 3),
    ]:
        w.band(18.24, 0.68, 0.34, "474647")
        w.band(27.99, 0.51, 0.22, "70665b")
        for i in range(8):
            w.panel(0, 19.76 + i, w.w, 0.044, 0.15, "8d8271")
        for j in range(n):
            x = (j + 0.5) * w.w / n
            w.panel(x - 1.3, 19.03, 2.6, 8.72, 0.24, "413f3c", 0.28)
            for side in (-1, 1):
                w.panel(x + side * 1.17 - 0.08, 19.03, 0.16, 8.72, 0.32, cream)
            for k in range(4):
                y = 19.14 + k * 2.14
                w.panel(x - 1.2, y, 2.4, 0.13, 0.33, cream)
                for side in (-1, 1):
                    face(
                        [
                            w.at(x + side * u, y + v, 0.31)
                            for u, v in [
                                (-1.13, 0.09),
                                (-1.13, 0.31),
                                (1.13, 2.15),
                                (1.13, 1.93),
                            ]
                        ],
                        cream,
                    )
    w = Wall(161.13, 1248.12, 174.71, 1231.1)
    w.panel(0.37, 13.40, 2.62, 3.29, 0.32, ink, 0.42)
    for i in range(5):
        w.panel(0.43, 15.41 + i * 0.21, 2.49, 0.08, 0.38, alloy)
    w.lettering("SILVERWOOD", 6.48, 18.39, 5.8, 0.36, 0.38, cream)


def silverwood_tower():
    for w in [
        Wall(149.27, 1231.75, 149.96, 1229.09, -1),
        Wall(149.59, 1237.92, 153.49, 1238.94),
        Wall(152.86, 1241.4, 155.8, 1242.16),
        Wall(160.37, 1242.62, 163.36, 1242.45),
        Wall(163.21, 1239.94, 167.29, 1239.69),
    ]:
        for i in range(26):
            y = 31.69 + 2.95 * i
            w.panel(0.12, y, w.w - 0.24, 1.96, 0.13, "45616b-3")
            w.panel(0.02, y - 0.14, w.w - 0.04, 0.14, 0.24, "c8c2b9", 0.27)


model(
    "caroline-hill-drums",
    54,
    [0, 4],
    [26],
    19,
    ("d9d7d0", "82888a", "a59e93"),
    caroline_drum_hall,
)
model(
    "leighton-community-hall",
    77,
    [0, 2, 3],
    [126, 484, 642, 736],
    7,
    ("d9c7b1", "866954", "b8a994"),
    leighton_hall,
    roof=(16.8, 17.82),
)
model(
    "leighton-curved-garage",
    78,
    [0, 1, 2],
    [637, 643],
    0,
    ("daa27b", "b98060", "a2998c"),
    leighton_ramp,
)
model(
    "rose-court-a",
    78,
    [8],
    [346],
    8,
    ("e3e0db", "715555", "b7afa9"),
    lambda: rose_court(True),
)
model(
    "rose-court-b",
    79,
    [1],
    [376],
    8,
    ("ece3cc", "aca088", "c1baac"),
    lambda: rose_court(False),
)
model(
    "silverwood-podium",
    55,
    [2],
    [483],
    15,
    ("c7ad94", "766151", "aaa296"),
    silverwood_gate,
    roof=(27.8, 28.20),
)
model(
    "silverwood-tower",
    56,
    [0, 1],
    [635],
    0,
    ("b2ada4", "606566", "a39683"),
    silverwood_tower,
)
