"""Sing Woo street wall. Survey edges run downhill to uphill, shops face SW.
Street-26, 29, 30, 36 and 39 plus January 2024 Street View, at numbers
1, 25, 29, 55 and 67. Lettering and merchandise are illustrative.
"""


def sing_windows(wall, z, rows, bays, rise, frame, tint):
    """Grouped casements, projecting sills and staggered air-conditioners."""
    step = wall.w / bays
    for i in range(rows):
        h = z + rise * i
        for j in range(bays):
            x = step * j + 0.19
            wall.lights(
                x,
                h,
                step - 0.38,
                1.57,
                round(step / 0.88),
                0.07,
                tint if (i + j) % 4 else "687779",
                frame,
            )
            wall.panel(x - 0.09, h - 0.13, step - 0.2, 0.13, 0.21, frame, 0.23)
            if (i * 3 + j) % 5 in (0, 2):
                wall.panel(x + 0.12, h - 0.59, 0.82, 0.45, 0.47, "b7b4a8", 0.49)
                wall.panel(x + 0.17, h - 0.54, 0.58, 0.35, 0.5, "505863")
                for k in range(3):
                    wall.panel(x + 0.17, h - 0.48 + k * 0.1, 0.58, 0.03, 0.53, alloy)


def sing_shop(wall, x, z, w, name, backing, frame, *, height=3.2):
    # Thick jambs and box fascia stand proud of the set-back doors.
    wall.lights(
        x + 0.18,
        z,
        w - 0.36,
        height - 0.72,
        max(2, round(w / 1.2)),
        0.08,
        "283942",
        frame,
        doors=True,
    )
    for u in [x, x + w - 0.14]:
        wall.panel(u, z, 0.14, height - 0.72, 0.23, backing, 0.26)
    wall.panel(x, z + height - 0.72, w, 0.72, 0.34, backing, 0.37)
    wall.lettering(name, x + w * 0.14, z + height - 0.52, w * 0.72, 0.33, 0.39, frame)


def sing_woo_one():
    # The long apricot balcony above the property office and jade shop.
    base = Wall(75.21, 567.95, 91.56, 556.39, -1)
    sing_shop(base, 0.14, 8.35, 9.62, "VALLEY PROPERTY", "d7d3c9", "a33134")
    for x in (0.56, 2.59, 6.17, 8):
        for i in range(3):
            for j in range(3):
                u, v = x + j * 0.44, 8.67 + i * 0.48
                base.panel(u, v, 0.4, 0.43, 0.16, cream)
                base.panel(
                    u + 0.03,
                    v + 0.12,
                    0.34,
                    0.25,
                    0.19,
                    ("728892", "8f6455", "42675e")[j],
                )
    base.panel(9.83, 8.34, 2.86, 3.28, 0.13, "cabba8", 0.16)
    for i in range(18):
        base.panel(9.87, 8.4 + i * 0.13, 2.78, 0.04, 0.17, "887f77")
    base.lettering("JADE", 10.47, 11.04, 1.53, 0.31, 0.18, "43362f")
    sing_shop(base, 12.8, 8.45, 4.5, "INTERIORS", "363131", cream)
    base.lights(17.68, 8.5, 2.1, 3.1, 2, 0.12, green, brass, doors=True)
    wall = Wall(74.11, 567.86, 88.1, 557.97, -1)
    sing_windows(wall, 13.14, 9, 4, 3.02, cream, "41575c")
    for i in range(9):
        y = 11.8 + 3.02 * i
        wall.band(y, 0.75, 0.35, "c29a80")
        wall.band(y + 1.13, 0.06, 0.4, ink)
        for x in range(1, 17):
            wall.panel(x, y + 0.75, 0.05, 0.38, 0.4, ink, 0.15)
    side = Wall(74.11, 567.86, 77.18, 572.2)
    sing_windows(side, 13.14, 9, 2, 3.02, cream, "41575c")

    # Taper the projecting corner back from the lower Blue Pool light.
    # Keep the entrance at the opposite end of the block fixed.
    coords = np.array(vertices)
    coords[:, 0] += 0.29 * np.maximum(0, 80.6 - coords[:, 0])
    vertices[:] = coords.tolist()


def sing_woo_arcade():
    # Two independently surveyed party walls differ by five centimetres.
    # Pull the western shell back to the shared boundary at the arcade.
    seam = Wall(141.05, 521.05, 149.54, 533.12)
    for point in vertices:
        offset = Vector(point) - seam.o
        along, across = offset.dot(seam.r), offset.dot(seam.n)
        if -2 < along < 8.5 and -0.09 < across < -0.015:
            point[:2] += np.array(seam.n[:2]) * (0.02 - across)
    bakery = Wall(133.12, 526.67, 141.09, 521.06, -1)
    sing_shop(bakery, 0.15, 9.05, 4.2, "BAKERY", "453c33", "edd199", height=3.7)
    for j in range(4):
        bakery.panel(0.45, 9.66 + j * 0.36, 2.13, 0.22, 0.18, "b39155")
    sing_shop(bakery, 4.53, 9.09, 5.02, "GOURMET", "df9034", "602f42", height=3.7)
    bakery.arch(7.04, 12.88, 1.63, 0.18, "413b36")
    for u in (4.53, 9.14):
        bakery.panel(u, 9.1, 0.41, 2.97, 0.28, "323777", 0.3)
        for k in range(12):
            bakery.panel(u, 9.18 + k * 0.24, 0.41, 0.023, 0.31, alloy)
    sing_windows(
        Wall(132.07, 525.17, 140.04, 519.56, -1), 15.66, 6, 3, 2.98, cream, "476067"
    )
    shop = Wall(141.05, 521.05, 149.01, 515.45, -1)
    shop.lights(0.3, 9.1, 1.47, 3.6, 2, 0.12, ink, brass, doors=True)
    sing_shop(shop, 2.05, 9.24, 7.5, "HEALTH +", "b04a37", cream, height=3.92)
    for i in range(5):
        for j in range(8):
            u = 6.6 + j * 0.32
            shop.panel(
                u,
                9.83 + i * 0.37,
                0.27,
                0.29,
                0.19,
                (cream, "b0bf97", "d69864", "a6bbc8")[(i + j) % 4],
            )
    shop.band(13.23, 0.49, 0.55, "98786a")
    for i in range(5):
        shop.panel(0.64 + i * 1.98, 13.28, 0.48, 0.15, 0.72, ink, 0.19)
    shop.lights(0.37, 15.06, 8.96, 1.87, 10, 0.1, glass, cream)
    tower = Wall(144.11, 525.39, 152.06, 519.79, -1)
    sing_windows(tower, 19.1, 21, 2, 3, "ddc7c1", glass)


def sing_woo_pair():
    # Stepped twin tenements. Balcony windows begin a floor higher on the left.
    for j, (edge, upper, tint) in enumerate(
        [
            (
                (149.11, 515.4, 153.15, 512.56),
                (148.19, 514.1, 152.23, 511.26),
                "373132",
            ),
            (
                (153.13, 512.48, 157.14, 509.62),
                (151.99, 510.87, 155.99, 508.01),
                "655547",
            ),
        ]
    ):
        wall = Wall(*edge, -1)
        z = 9.42 + j * 0.19
        wall.lights(0.15, z, 1.12, 3, 1, 0.12, "292d30", brass, doors=True)
        wall.panel(1.35, z, 3.45, 4.47, 0.12, tint, 0.15)
        if j:
            wall.lights(1.57, z, 3, 3.15, 3, 0.18, "34403d", alloy, doors=True)
        else:
            for i in range(19):
                wall.panel(1.54, z + 0.14 + i * 0.15, 3.07, 0.05, 0.18, "574e4c")
            wall.lights(0.29, 15.9, 4.34, 2.17, 4, 0.14, glass, cream)
        wall.panel(1.55, z + 3.25, 3.07, 0.77, 0.3, "e0c887" if j else cream, 0.21)
        wall.lettering("TO LET", 2.12, z + 3.46, 1.96, 0.36, 0.34, "89384b")
        facade = Wall(*upper, -1)
        sing_windows(
            facade,
            20.92 if not j else 15.64,
            4 if not j else 5,
            2,
            2.98,
            cream,
            "50656a",
        )
        facade.band(14.79 if j else 20.02, 0.41, 0.14, "cdcdc5")


def sing_woo_corner():
    wall = Wall(267.22, 393.57, 276.75, 377.2, -1)
    sing_shop(wall, 0.09, 15, 6.3, "COFFEE", "40322f", "dfccab", height=4.04)
    wall.lights(6.67, 15.28, 1.66, 3.62, 2, 0.14, ink, alloy, doors=True)
    sing_shop(wall, 8.57, 15.32, 5.1, "PROVISIONS", "83443a", cream, height=3.83)
    for j in range(9):
        x = 8.99 + 0.48 * j
        wall.panel(
            x,
            16.24 + (j % 3) * 0.22,
            0.28,
            1.09,
            0.32,
            ("b33237", "d8963d", "b6533a")[j % 3],
            0.16,
        )
    sing_shop(wall, 13.76, 15.68, 5.04, "NOODLES", "853e3b", cream, height=3.58)
    top = Wall(266.09, 392.91, 275.62, 376.54, -1)
    sing_windows(top, 20.46, 8, 4, 2.91, "d8d5ca", "586968")
    side = Wall(267.22, 393.57, 273.66, 397.26)
    sing_windows(side, 20.46, 8, 2, 2.91, "d8d5ca", "586968")
    for i in range(8):
        top.panel(5.2, 22.14 + i * 2.91, 7.98, 0.15, 0.37, "c7bfab", 0.41)


def sing_woo_court():
    # Recessed stairwell splitting two silver wings, with a row of narrow salons.
    for edge, width, name, color, z in [
        ((293.22, 349.25, 294.53, 347.07), 2.46, "HAIR", "745447", 17.92),
        ((294.53, 347.07, 295.66, 345.17), 2.13, "CAFE", "3e5859", 18),
        ((296.25, 344.19, 297.45, 342.18), 2.26, "NAILS", "ad8e72", 18.42),
        ((300.45, 337.17, 302.83, 333.18), 4.49, "BEAUTY", "393635", 18.57),
    ]:
        shop = Wall(*edge, -1)
        sing_shop(shop, 0.04, z, width, name, color, cream, height=21.75 - z)
    for edge in [(291.91, 348.04, 295.05, 342.71), (296.92, 339.54, 301.22, 332.23)]:
        wing = Wall(*edge, -1)
        sing_windows(wing, 23.1, 7, 2, 2.82, cream, "596575")
        for i in range(7):
            wing.band(22.67 + 2.82 * i, 0.16, 0.14, "adb3b1")
    stair = Wall(296.87, 343.77, 298.73, 340.61, -1)
    sing_windows(stair, 23.5, 8, 2, 2.95, "d2cabe", "3a4854")
    for x in (0.15, 0.27, 3.43):
        stair.panel(x, 23.1, 0.08, 24.8, 0.22, "979594", 0.24)


model("sing-woo-one", 26, [0], [57], 8.35, ("d1af94", "547478", "918686"), sing_woo_one)
model(
    "sing-woo-arcade",
    29,
    [1, 2, 6],
    [19, 333, 419],
    9.2,
    ("c2978b", "5d6870", "8d8079"),
    sing_woo_arcade,
)
model(
    "sing-woo-pair",
    30,
    [0, 2],
    [20, 21],
    9.54,
    ("d9d5cb", "567374", "89827e"),
    sing_woo_pair,
)
model(
    "sing-woo-corner",
    36,
    [1],
    [39],
    15.35,
    ("d3cabb", "4e6569", "998f82"),
    sing_woo_corner,
)
model(
    "sing-woo-court",
    39,
    [0],
    [27],
    18.48,
    ("b3b6b9", "475161", "929492"),
    sing_woo_court,
)
