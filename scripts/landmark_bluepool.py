"""Upper Sing Woo, Blue Pool and Holly Road. Loaded by landmark_models.py."""


def teikyo():
    # The nursery's rounded stairwell has its own segmented glazing. Retain
    # the two surveyed loggias, with open railings opposite the stair.
    curve = [
        (428.41, 190.62),
        (427.77, 190.15),
        (427.01, 189.88),
        (426.21, 189.84),
        (425.44, 190.04),
        (424.76, 190.45),
        (424.22, 191.04),
        (423.88, 191.76),
        (423.76, 192.55),
        (423.88, 193.34),
    ]
    entry = Wall(434.51, 187.73, 428.41, 190.62)
    rail = Wall(434.66, 185.84, 427.01, 189.51)
    for i, z in enumerate([39.07, 42.61, 45.97]):
        for j, (a, b) in enumerate(itertools.pairwise(curve)):
            arc = Wall(*a, *b)
            arc.band(z, 0.97, 0.04, "f2ecdf")
            arc.band(z + 3.04, 0.2, 0.19, cream)
            if j % 3 != 1:
                arc.panel(0.05, z + 0.99, arc.w - 0.1, 1.91, 0.07, "413934")
                arc.panel(0.12, z + 1.07, arc.w - 0.24, 1.72, 0.1, "5e655f")
        entry.lights(0.38, z + 0.86, 3.06, 1.88, 4, 0.12, "445c5e", "503c34")
        entry.lights(4.49, z + 0.15, 1.49, 2.6, 2, 0.12, glass, ink, doors=True)
        if i:
            rail.band(z, 0.21, 0.1, "f2ecdf")
            rail.band(z + 1.12, 0.08, 0.13, "8c8276")
            for j in range(37):
                rail.panel(0.12 + j * 0.228, z + 0.21, 0.044, 0.9, 0.09, alloy)
    entry.band(50.02, 0.24, 1.72, "f4eadb")


def blue_pool_garden():
    # Wrap the stepped bays and recessed light well separately. The narrow
    # outer bay has an arched head above each pair of casements.
    bays = [
        Wall(495.49, 156.74, 489.95, 159.29),
        Wall(487.30, 160.54, 484, 162.17),
        Wall(483.67, 164.91, 479.2, 164.37),
        Wall(496.88, 173.85, 497.99, 164.11),
        Wall(497.99, 164.11, 497.79, 157.08),
    ]
    for j, wall in enumerate(bays):
        for i in range(6):
            z = 50.84 + i * 3.02
            width = wall.w - 1.08
            wall.band(z, 0.18, 0.12, "b7a78d")
            wall.lights(
                0.54, z + 0.92, width, 1.53, round(width / 0.9), 0.11, "5b6469", cream
            )
            wall.panel(0.4, z + 0.77, width + 0.28, 0.14, 0.27, "efe6cf", 0.3)
            if j == 1:
                wall.arch(wall.w / 2, z + 2.45, 0.42, 0.12, cream)
            elif j in (0, 2):
                for k in range(3):
                    wall.panel(
                        0.67, z + 1.05 + k * 0.17, width - 0.26, 0.048, 0.22, alloy
                    )
    # Rows of concrete ventilation blocks below the upper residences.
    for base in bays[:3]:
        base.band(44, 6.84, 0.07, "e2e1d9")
        base.band(50.41, 0.12, 0.18, cream)
        count = round(base.w / 3)
        for j in range(count):
            x = base.w * (j + 0.5) / count - 0.94
            for z in [46.12, 47.65]:
                base.panel(x, z, 1.88, 1.11, 0.11, ink)
                for k in range(8):
                    base.panel(x + 0.23 * k, z, 0.095, 1.11, 0.15, cream)
                for k in range(5):
                    base.panel(x, z + 0.23 * k, 1.88, 0.087, 0.18, cream)
            base.panel(x, 49.16, 1.88, 0.91, 0.11, "655849")
            for k in range(11):
                base.panel(x + 0.08 + k * 0.17, 49.16, 0.035, 0.91, 0.14, alloy)
    well = Wall(489.77, 160.77, 487.30, 160.54)
    for i in range(7):
        well.lights(0.7, 51.8 + 3 * i, 1.1, 1.6, 2, 0.11, glass, "b5a785")


def hampton():
    # Deep stone portal and metal fascia on the existing projecting canopy.
    tower = Wall(444.77, 293.52, 427.42, 313.68)
    tower.panel(0, 51.88, 5.78, 7.17, 0.08, "c3b9a6")
    tower.panel(19.07, 51.88, 7.51, 7.17, 0.08, "c3b9a6")
    canopy = Wall(439.59, 297.30, 430.82, 307.60)
    canopy.band(59.24, 1.66, 0.08, "48404a")
    canopy.band(59.35, 0.1, 0.14, brass)
    canopy.lettering("THE HAMPTON", 4.25, 59.77, 5.1, 0.48, 0.14, "eadbc4")
    for i in range(6):
        z = 59.24 + i * 3.53
        for x, width in [(0.56, 6.17), (7.18, 4.78), (12.43, 4.79), (17.68, 8.17)]:
            tower.lights(
                x, z + 0.52, width, 2.71, round(width / 1.45), 0.14, "355364", "728287"
            )
        tower.band(z + 3.24, 0.22, 0.23, "c7c3b7")
    for x in (0.05, 6.81, 12.04, 17.3, 25.94):
        tower.panel(x, 60.96, 0.29, 19.62, 0.29, "d6d1c5", 0.31)
    for edge in [
        (441.22, 299.56, 439.34, 301.74),
        (438.04, 303.26, 435.93, 305.71),
        (435.51, 306.19, 433.3, 308.77),
    ]:
        lobby = Wall(*edge)
        lobby.lights(
            0.15, 51.97, lobby.w - 0.3, 5.63, 3, 0.12, "26333f", "98866c", doors=True
        )
        lobby.band(57.64, 0.18, 0.19, "c4b18f")
    for x in (1.18, 24.67):
        tower.panel(x, 54.45, 0.48, 2.31, 0.17, ink, 0.2)
        tower.panel(x + 0.12, 54.6, 0.24, 2, 0.21, "ffd69a")


def sing_woo_75():
    wall = Wall(381.79, 215.61, 371.61, 226.34)
    wall.band(34.1, 6.67, 0.06, "ebe0c8")
    wall.panel(6.43, 28.74, 1.89, 3.51, -0.39, "343433")
    wall.panel(6.49, 28.81, 1.65, 2.74, -0.33, "232d35-130")
    brown = "654737"
    for x, w in [(0.42, 1.94), (2.87, 3), (8.9, 3), (12.42, 1.94)]:
        for z in [31.16, 34.68, 37.98]:
            wall.lights(x, z, w, 2.02, 3, 0.13, "829792" if z < 32 else "5e625c", brown)
            wall.panel(x - 0.1, z - 0.14, w + 0.2, 0.12, 0.24, "eee5cf", 0.26)
    wall.band(34.0, 0.1, 0.19, "f0e5cf")
    for x in (0, 8.79):
        for k in range(6):
            wall.panel(
                x,
                28.67 + k * 0.38,
                5.98,
                0.36,
                0.12,
                ["947b62", "9e876f", "b69f84"][k % 3],
            )
    for x in (6.01, 8.32):
        wall.panel(x, 28.71, 0.42, 5.23, 0.31, cream, 0.35)
        wall.panel(x + 0.04, 31.32, 0.34, 0.54, 0.39, ink, 0.1)
        wall.panel(x + 0.09, 31.41, 0.24, 0.36, 0.43, "ffe6bb")
    wall.panel(6, 32.25, 2.75, 1.74, 0.36, "ede1c8", 0.39)
    wall.lettering("75", 7, 32.68, 0.75, 0.53, 0.415, brown)
    wall.panel(5.83, 34, 3.12, 0.22, 0.49, "cbbda5", 0.54)
    wall.lights(7.03, 34.34, 0.72, 6.13, 1, 0.13, "40413b", brown)
    wall.panel(6.62, 41.08, 1.55, 0.29, 0.43, cream, 0.46)
    wall.band(40.79, 0.21, 0.25, "e2d6bf")


def holly_arcade():
    # The rear corner of the eaves grazes the neighbour's surveyed outline.
    for v in vertices:
        if v[0] > 476 and v[1] > 138.15:
            v[1] = 138.15
    front = Wall(477.6, 127.4, 428.04, 126.67)
    front.band(53.54, 0.47, 0.25, "f3ede1")
    for i in range(6):
        z = 53.78 + i * 2.89
        for j in range(14):
            x = 0.39 + j * 3.53
            front.lights(x, z + 0.81, 2.68, 1.56, 4, 0.1, "4e6064", "ccd0cc")
            if (i + j) % 3 == 1:
                for k in range(15):
                    front.panel(x + 0.07 + k * 0.18, z + 0.8, 0.043, 1.59, 0.21, cream)
            if (j + 2 * i) % 3 == 0:
                front.panel(x + 2.54, z + 0.59, 0.84, 0.57, 0.54, "d0c8b8", 0.56)
                for k in range(4):
                    front.panel(x + 2.6, z + 0.66 + k * 0.11, 0.56, 0.057, 0.57, ink)
    # Division walls at street level are already in the survey. Keep the
    # carports open and place the service doors against the recessed back.
    rear = Wall(463.45, 132.66, 442.34, 132.34)
    for j in range(6):
        x = 1.05 + j * 3.5
        rear.lights(x, 49.77, 1.23, 2.37, 2, 0.12, "56534e", ink, doors=True)


def holly_balconies():
    # Narrow the downhill tip of the podium to the simulated Holly bend.
    # All offset changes stop before the residential towers.
    for i, v in enumerate(vertices):
        x, y, z = v
        if y < 124:
            vertices[i] = (x + max(0, 390 - x) * 0.69, y + 1.2, z)
    # The white-capped brick screen steps down with the site. Keep its
    # original coping heights rather than projecting the pattern onto grade.
    screen = Wall(410.26, 124.61, 390.01, 124.37)
    screen.band(43.48, 5.53, 0.055, "e5dacc")
    steps = [
        (0, 50.53),
        (1.76, 50.18),
        (4.75, 49.8),
        (7.79, 49.42),
        (10.83, 49.04),
        (13.65, 49.43),
        (19.8, 49.38),
    ]
    for (x, top), (end, _) in itertools.pairwise(steps):
        w = end - x
        screen.panel(x, 49.01, w, top - 49.01, 0.055, "e5dacc")
        screen.panel(x, top - 0.14, w, 0.14, 0.13, cream, 0.16)
        screen.panel(x + 0.14, top - 1.48, w - 0.28, 1.24, 0.1, "643e3a")
        count = round((w - 0.64) / 0.21)
        for k in range(count):
            a = x + 0.16 + k * (w - 0.64) / count
            for dx in [0, 0.36]:
                face(
                    [
                        screen.at(a + u, top - 1.48 + v, 0.13 + 0.08 * dx)
                        for u, v in [
                            (dx, 0),
                            (dx + 0.064, 0),
                            (0.424 - dx, 1.24),
                            (0.36 - dx, 1.24),
                        ]
                    ],
                    "bc7965",
                )
    for edge, left in [
        ((410.21, 126.03, 401.24, 125.93), False),
        ((398.30, 125.89, 389.42, 125.79), True),
    ]:
        wing = Wall(*edge)
        balcony = 0.38 if left else 4.67
        window = 4.83 if left else 0.48
        for i in range(13):
            z = 48.74 + 2.94 * i
            wing.lights(window, z + 0.83, 3.55, 1.7, 4, 0.12, "4f545b", "7a645a")
            wing.lights(balcony, z + 0.23, 3.82, 2.32, 4, 0.12, glass, ink, doors=True)
            wing.panel(balcony, z, 3.82, 0.22, 1.16, "a66f59", 1.2)
            wing.panel(balcony, z + 0.23, 3.82, 0.8, 1.1, "536168-3")
            wing.panel(balcony, z + 1.06, 3.82, 0.073, 1.14, ink, 0.13)
            for p in [0, 1.26, 2.52, 3.78]:
                wing.panel(balcony + p, z + 0.22, 0.04, 0.84, 1.13, ink)
    core = Wall(401.25, 125.39, 398.31, 125.35)
    for i in range(13):
        core.lights(0.51, 49.32 + 2.94 * i, 1.93, 0.72, 2, 0.12, "484d50", "836455")
    for x in [0.2, 2.65]:
        core.panel(x, 48.77, 0.095, 38.7, 0.2, "d6b28f", 0.23)


model(
    "teikyo-kindergarten", 4, [0, 3], [52], 39, ("eee8da", "594841", "d0c9bd"), teikyo
)
model(
    "blue-pool-garden",
    5,
    [0, 2],
    [78],
    51,
    ("d9d1be", "54646d", "c8bda6"),
    blue_pool_garden,
    # The western wall starts at 50.84 HKPD above the downhill bank.
    skirt=12,
)
model("the-hampton", 9, [6], [7], 52, ("d4d0c5", "305268", "ada89e"), hampton)
model("sing-woo-75", 46, [0, 4], [180], 29, ("eee3d1", "65534b", "beb5a4"), sing_woo_75)
model(
    "holly-arcade", 48, [0, 6], [67], 50, ("e4e3db", "536167", "babbb3"), holly_arcade
)
model(
    "holly-balconies",
    49,
    [1, 2, 5],
    [474, 510],
    40,
    ("bd8a6c", "554a48", "a39789"),
    holly_balconies,
)
