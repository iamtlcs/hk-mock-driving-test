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


def waiga_entrance():
    # 6–8 Hawthorn Road. The low podium has its own survey sheet. Its
    # entrance sits between two staggered screens of open concrete blocks.
    wall = Wall(373.96, 129.53, 356.47, 91.8)
    wall.band(42.5, 5.25, 0.095, "ddd3c1")
    wall.band(47.75, 0.53, 0.38, "233c36")
    wall.band(47.65, 0.1, 0.39, cream)
    wall.lights(10.55, 44.04, 2.49, 2.77, 2, 0.14, "1f2b2a", brass, doors=True)
    wall.panel(10.86, 44.9, 0.27, 0.44, 0.21, "e2ceb2")
    wall.lettering("WAIGA MANSION", 10.5, 46.93, 2.6, 0.19, 0.14, ink)
    for x in [10.11, 13.38]:
        wall.panel(x, 45.54, 0.15, 0.53, 0.22, ink, 0.14)
        wall.panel(x, 46.04, 0.15, 0.04, 0.24, "fff1ad")
    for x, z, n in [(1.18, 44.32, 11), (14.16, 44.83, 10), (23.5, 45.4, 10)]:
        wall.panel(x, z, n * 0.68, 1.84, 0.14, "36332f")
        for j in range(8):
            wall.panel(x, z + j * 0.23, n * 0.68, 0.057, 0.21, cream)
            for k in range(n):
                wall.panel(
                    x + 0.08 + 0.68 * k + 0.34 * (j % 2),
                    z + j * 0.23,
                    0.14,
                    0.23,
                    0.23,
                    cream,
                )


def waiga_tower():
    # Two projecting window strips, a slim stair light and inset end bays.
    for j, edge in enumerate(
        [
            (370.54, 133.16, 367.93, 127.49),
            (368.5, 127.23, 366.7, 123.3),
            (367.07, 123.12, 365.85, 120.48),
            (365.48, 120.65, 363.70, 116.80),
            (363.13, 117.06, 360.57, 111.50),
        ]
    ):
        bay = Wall(*edge)
        for i in range(11):
            z = 49.45 + 3.1 * i
            if j == 2:
                bay.lights(0.48, z + 1.46, 1.87, 0.45, 3, 0.11, "484744", cream)
                continue
            bay.lights(0.33, z + 0.72, bay.w - 0.66, 1.65, 5, 0.12, "586467", "d8dbd9")
            if j in (1, 3):
                bay.band(z, 0.72, 0.17, "3e5253")
                bay.band(z - 0.12, 0.12, 0.29, cream)
            elif i % 3:
                bay.panel(0.35, z + 0.18, 0.78, 0.5, 0.43, "b2b1a9", 0.5)
                bay.panel(0.43, z + 0.24, 0.45, 0.35, 0.46, ink)


def riverain():
    # At the give-way line opposite Hawthorn, green-glazed stacks step
    # back from the granite plinth and paired gate lights.
    base = Wall(418.98, 189.71, 401.82, 197.82)
    base.band(33.2, 5.25, 0.08, "94958f")
    base.band(38.43, 0.18, 0.22, "555851")
    base.panel(13.34, 34.01, 3.84, 3.22, 0.11, "426e66")
    for x in [13.34, 15.26, 17.18]:
        base.panel(x, 34, 0.076, 3.3, 0.18, alloy)
    for i in range(4):
        x = 0.56 + i * 3.07
        base.panel(x, 36.47, 2.18, 0.94, 0.13, "76766f")
        base.panel(x + 0.12, 36.47, 1.94, 0.74, 0.15, "b6b7ad")
        base.panel(x + 2.5, 35.72, 0.21, 2.92, 0.22, ink, 0.27)
        base.panel(x + 2.41, 38.63, 0.39, 0.37, 0.32, "fff0c3", 0.36)
        base.panel(x + 2.35, 39, 0.51, 0.08, 0.39, ink, 0.48)
    for j, edge in enumerate(
        [
            (421.13, 194.23, 415.88, 196.76),
            (415.67, 196.33, 412.37, 197.89),
            (412.93, 199.7, 409.62, 201.28),
            (410.95, 204.07, 406.17, 206.33),
        ]
    ):
        wall = Wall(*edge)
        for i in range(6):
            z = 40.61 + 2.86 * i
            if j in (1, 2):
                wall.band(z, 0.83, 1.25, "679785")
                wall.lights(
                    0.23, z + 0.83, wall.w - 0.46, 1.94, 3, 1.22, "425956", green
                )
            else:
                wall.lights(0.61, z + 0.69, wall.w - 1.22, 1.61, 4, 0.09, glass, cream)
                wall.band(z + 0.46, 0.19, 0.19, cream)
        wall.panel(0, 40.57, 0.27, 17.17, 0.31, "356255", 0.36)


def hodenbond():
    # Continuous curved balcony line around the bend above the school.
    arc = [
        (463.32, 179.96),
        (458.28, 178.76),
        (454.8, 178.47),
        (452.48, 178.45),
        (449.68, 178.57),
        (446.48, 179.01),
        (443.25, 179.73),
        (440.12, 180.75),
        (437.18, 182.02),
    ]
    for j, (a, b) in enumerate(itertools.pairwise(arc)):
        wall = Wall(*a, *b)
        wall.band(38.1, 4.83, 0.24, "a9a69f")
        wall.band(42.93, 0.22, 0.35, "ece7d4")
        if j in (2, 5, 6):
            wall.panel(0.08, 39.12, wall.w - 0.16, 3.41, 0.31, "4f524e")
            for i in range(8):
                wall.panel(0.1, 39.2 + i * 0.4, wall.w - 0.2, 0.21, 0.35, "777974")
        if j in (6, 7):
            wall.panel(0.05, 40.82, wall.w - 0.1, 1.41, 0.41, "f6edda", 0.19)
            wall.lettering(
                "CAR" if j == 7 else "CITY",
                0.18,
                41.19,
                wall.w - 0.36,
                0.7,
                0.45,
                "3c5d41",
            )
        for i in range(7):
            z = 46.12 + i * 3
            wall.band(z, 0.8, 0.19, "dbcfac")
            wall.lights(0.12, z + 0.81, wall.w - 0.24, 1.71, 3, 0.15, "566568", cream)
            wall.band(z + 2.68, 0.16, 0.27, "fff5d8")
            if (i + j) % 4 == 0:
                wall.panel(0.3, z + 0.23, 0.81, 0.45, 0.53, "b4b3a8", 0.48)
                for k in range(3):
                    wall.panel(0.35, z + 0.31 + k * 0.1, 0.51, 0.05, 0.56, ink)


def yuenita():
    # The rear survey corner projects into the adjacent utility hut.
    for p in vertices:
        if p[1] > 338 and 426.9 < p[0] < 430.3:
            p[0] -= 0.93
    front = Wall(424.35, 313.51, 411.77, 332.55)
    front.band(53.54, 1.28, 0.51, "524e51")
    for j in range(5):
        x = j * 4.51
        front.panel(x, 47.1, 0.42, 6.47, 0.44, "595457", 0.71)
        for k in range(6):
            z = 55.1 + k * 3.22
            front.lights(x + 0.32, z + 0.51, 3.91, 1.74, 5, 0.33, "677578", "e5e5e2")
            front.panel(x + 0.16, z + 0.33, 4.21, 0.16, 0.49, cream, 0.62)
    # Stepped balustrade over the sloping stone toe.
    for j in range(8):
        x, z = j * 2.8, 50.67 - j * 0.35
        front.panel(x, 45.6, 2.8, z - 45.6, 2.34, "827666", 0.43)
        front.panel(x, z, 2.8, 0.14, 2.45, cream, 0.64)
        front.panel(x, z + 0.93, 2.8, 0.15, 2.44, cream, 0.36)
        for k in range(9):
            front.panel(x + k * 0.31, z + 0.14, 0.12, 0.79, 2.35, "e9ded1", 0.16)


def moulin():
    # Curve of the terracotta garage opposite the triangular traffic island.
    # Tuck the two back corners behind the neighbouring survey outlines.
    for p in vertices:
        if p[1] < 142:
            p[1] = max(p[1], 141.44 + 0.012 * (p[0] - 515))
        if p[0] > 550:
            p[1] = min(p[1], 165.32)
    arc = [
        (514.39, 141.46),
        (514.94, 144.03),
        (515.38, 146.43),
        (515.8, 149.18),
        (516.13, 151.94),
        (516.35, 154.71),
        (516.49, 157.49),
        (516.52, 160.27),
        (516.46, 163.17),
    ]
    for j, (a, b) in enumerate(itertools.pairwise(arc)):
        wall = Wall(*a, *b)
        wall.panel(0, 49.6, 0.28, 8.06, 0.18, "93614d", 0.26)
        wall.panel(0.28, 53.19, wall.w - 0.28, 4.44, 0.07, "c69b7f")
        wall.panel(0.28, 54.05, wall.w - 0.28, 1.52, 0.12, "302f31")
        for i in range(6):
            wall.panel(0.31, 54.11 + i * 0.22, wall.w - 0.31, 0.05, 0.17, "745f54")
        if j not in (2, 3, 4, 5):
            wall.panel(0.28, 49.28, wall.w - 0.28, 3.91, 0.07, "b48765", 0.19)
        wall.band(56.61, 1.05, 0.21, "996b5a")
    for garage in [
        Wall(518.48, 147.17, 518.92, 150.42),
        Wall(519.31, 153.84, 519.48, 156.92),
    ]:
        garage.band(49.45, 3.55, 0.08, "29282b")
        for i in range(14):
            garage.panel(0.06, 50 + i * 0.2, garage.w - 0.12, 0.055, 0.13, "45454a")
    lobby = Wall(515.8, 149.18, 516.13, 151.94)
    lobby.panel(0, 49.84, lobby.w, 3.24, 0.84, "50474b", 1.36)
    lobby.lights(0.43, 49.97, 1.94, 2.93, 2, 0.89, "252828", "a69269", doors=True)
    lobby.panel(-0.31, 53.08, lobby.w + 0.62, 1.31, 1.05, "4c464c", 1.16)
    lobby.lettering("MOULIN", 0.55, 53.81, 1.65, 0.28, 1.1, "dbc596")
    lobby.lettering("COURT", 0.72, 53.41, 1.31, 0.25, 1.1, "dbc596")
    for bay in [
        Wall(524.08, 143.83, 523.55, 151.56),
        Wall(523.51, 153.87, 523, 161.38),
    ]:
        for j in range(11):
            z = 58.1 + j * 3.18
            bay.lights(0.31, z + 0.83, bay.w - 0.62, 1.91, 7, 0.16, "626869", cream)
            bay.band(z, 0.76, 0.34, "ddd3cb")
        bay.panel(0, 57.9, 0.28, 35.71, 0.55, "906762", 0.58)


def friendship():
    # The shops span a gradient of three metres. Awning heights follow
    # each doorway, with a single line of clerestory windows above.
    base = Wall(145.33, 567.05, 180.22, 542.14)
    for i, title in enumerate(
        ["STUDIO", "SPORT", "VALLEY", "CLUB", "ESTATE", "FLORIST", "LIVING"]
    ):
        x, z = 0.22 + i * 6.07, 11.42 + 0.42 * i
        base.lights(x, z, 5.49, 2.91, 5, 0.12, "3e4c4e", "bdb8a4", doors=True)
        base.panel(
            x,
            z + 2.87,
            5.53,
            0.5,
            0.88,
            ["45474b", "254763", "323237", "292a2e", "683532", "4a6455", "867352"][i],
            0.99,
        )
        base.lettering(title, x + 1.3, z + 2.99, 2.93, 0.24, 0.91, cream)
        base.panel(x - 0.19, z - 0.5, 0.19, 19.43 - z, 0.31, "dfd9d1", 0.39)
        height = 18.98 - max(16.85, z + 3.53)
        base.lights(x, 18.98 - height, 5.5, height, 4, 0.15, "555957", alloy)
        base.panel(x, 19, 5.5, 0.15, 0.45, cream, 0.48)
    for edge in [
        (142.47, 560.9, 148.99, 556.25),
        (150.99, 554.82, 157.56, 550.13),
        (161.24, 547.39, 167.79, 542.71),
        (169.31, 541.63, 176.29, 536.64),
    ]:
        wall = Wall(*edge)
        for i in range(16):
            z = 21.02 + 3.08 * i
            wall.lights(
                0.33, z + 0.69, wall.w - 0.66, 1.78, 6, 0.11, "767574", "e5dfcf"
            )
            wall.panel(2.24, z, 3.45, 0.88, 0.92, "ba9569", 0.98)
            wall.panel(2.2, z + 0.88, 3.53, 0.085, 0.98, cream, 0.21)


def holly_court():
    # Horizontal slots below the cream central staircase, 2 Holly Road.
    wall = Wall(445.2, 113.19, 476.5, 113.76)
    wall.band(48.96, 2.75, 0.13, "d8cfbc")
    for i in range(10):
        x = 3.12 * i
        wall.panel(x, 49.02, 0.22, 3.67, 0.27, "ede8d8", 0.43)
        for k in range(3):
            wall.panel(x + 0.22, 51.71 + 0.37 * k, 2.9, 0.16, 0.16, "e8e5d6", 0.27)
    stair = Wall(460.48, 108.79, 465.93, 108.9)
    for x in [0.31, 2.41, 4.51]:
        stair.panel(x, 51.72, 0.61, 10.79, 0.47, "f7efde", 0.52)
    for x in [0.92, 3.02]:
        for i in range(3):
            stair.lights(x, 53.22 + i * 3.33, 1.49, 2.14, 3, 0.11, "526879", alloy)
    stair.panel(-0.4, 62.41, stair.w + 0.8, 0.29, 0.78, "f4ead4", 0.85)
    for wing in [
        Wall(454.17, 105.67, 460.54, 105.79),
        Wall(465.99, 105.81, 473.85, 105.96),
    ]:
        for i in range(3):
            z = 52.22 + i * 2.98
            wing.lights(0.42, z, wing.w - 0.84, 1.65, 6, 0.14, "5d6261", cream)
            wing.band(z - 0.18, 0.18, 0.38, cream)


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

model(
    "waiga-entrance",
    50,
    [0],
    [287, 507],
    44,
    ("e1d9ca", "41544e", "c5c0b5"),
    waiga_entrance,
    roof=(48.35, 48.68),
)
model(
    "waiga-mansion",
    2,
    [1, 3],
    [475],
    0,
    ("c4c1b8", "495956", "b5afa5"),
    waiga_tower,
    sill=(48.69, 52.8),
)
model(
    "riverain-valley",
    3,
    [2, 4, 5],
    [48, 195],
    35,
    ("d1d3c6", "466358", "a4aaa4"),
    riverain,
)
model("hodenbond", 4, [1, 2], [72, 85], 43, ("cec4ae", "626257", "b3aaa2"), hodenbond)
model("yuenita-villa", 9, [8], [40], 50, ("e1dfdb", "445563", "acb0ad"), yuenita)
model(
    "moulin-court",
    6,
    [0, 1, 2, 3, 4, 5],
    [307, 373],
    50,
    ("c49982", "644f4b", "ac8c79"),
    moulin,
)
model(
    "friendship-court", 22, [1, 5], [18], 12, ("e0dbce", "73695f", "bdb4a6"), friendship
)
model("holly-court", 48, [5], [89], 52, ("e3d3b9", "616660", "c4bcae"), holly_court)
