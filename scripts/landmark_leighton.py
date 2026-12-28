"""Leighton Road. Survey sheet 67 contains the arcade and sheet 66 its tower.
The four corners are fitted to the actual setback of each floor in HKPD.
Run via landmark_models.py. Shop lettering and campaigns are illustrative.
"""


def display(wall, x, width, base, d, tint):
    # Plinths and separate garments behind the shop mullions.
    wall.panel(x, base, width, 3.42, d, "1d2931")
    wall.panel(x, base + 2.65, width, 0.64, d + 0.04, "526066")
    wall.panel(x, base + 0.12, width, 0.34, d + 0.08, "ae9d89", 0.09)
    for i in range(3):
        c = x + width * (0.23 + 0.26 * i)
        color = [cream, tint, "b69972"][i]
        wall.panel(c - 0.11, base + 0.46, 0.22, 0.72, d + 0.02, "757477")
        wall.panel(c - 0.13, base + 2, 0.26, 0.31, d + 0.03, "dcc3a2")
        for a, b, h, k in [(0.4, 0.27, 1.96, 1.49), (0.27, 0.36, 1.49, 1.09)]:
            face(
                [
                    wall.at(c + u, base + y, d + 0.055)
                    for u, y in [(-a, h), (a, h), (b, k), (-b, k)]
                ],
                color,
            )
    for u in [0, 0.36, 0.64, 1]:
        wall.panel(x + u * (width - 0.07), base, 0.07, 3.42, d + 0.12, "8d9091")
    for u in [0.23, 0.5, 0.77]:
        wall.panel(x + width * u - 0.18, base + 3.19, 0.36, 0.07, d + 0.09, "fff1bd")


def sports_corner(w, banner):
    w.band(9.08, 4.13, 0.57, "22242f")
    for i in range(int(w.w / 0.24)):
        w.panel(0.09 + 0.24 * i, 9.2, 0.081, 3.88, 0.73, "b8c1c5", 0.17)
    w.band(13.21, 0.26, 0.82, alloy)
    w.band(13.47, 10.46, 0.42, "212835")
    # Wrap an original abstract sports campaign around the three faces.
    for j, tint in enumerate(["813940", "ce6851", "9a4242", "486578", "87959c"]):
        a, b = j / 5, (j + 1) / 5
        face(
            [
                w.at(u * w.w, y, 0.46)
                for u, y in [(a, 13.58), (b, 13.58), (b, 23.8 - j), (a, 23.8 - j)]
            ],
            tint,
        )
    for i in range(3):
        a = 0.04 + i * 0.14
        face(
            [
                w.at(u * w.w, y, 0.49)
                for u, y in [
                    (a, 13.6),
                    (a + 0.06, 13.6),
                    (a + 0.61, 23.7),
                    (a + 0.55, 23.7),
                ]
            ],
            "e8b18b",
        )
    for j in range(4):
        x = (j + 0.5) * w.w / 4
        w.panel(x - 0.12, 13.46, 0.24, 0.16, 1.06, ink, 0.33)
    if banner and w.w < 8:
        w.lettering("PACE", w.w * 0.14, 10.22, w.w * 0.72, 1.7, 0.8, cream)
    elif banner:
        w.lettering("RUN CLUB", 2.18, 10.36, 8.7, 1.47, 0.8, cream)
        w.lettering("HK", w.w * 0.55, 15.14, w.w * 0.35, 2.45, 0.53, cream)
    w.band(4.94, 4.14, 0.31, "a49587")
    if banner and w.w < 8:
        display(w, 0.34, w.w * 0.55, 5.36, 0.35, "de523f")
    else:
        # Backlit shop displays set into stone surrounds.
        for j in range(2):
            x = 0.46 + j * w.w * 0.29
            width = w.w * 0.26
            w.panel(x, 5.83, width, 2.62, 0.39, ink, 0.09)
            w.panel(x + 0.12, 5.96, width - 0.24, 2.36, 0.42, ["a94f42", "336072"][j])
            w.lettering(
                ["04", "12"][j], x + 0.57, 6.38, width - 1.14, 1.51, 0.45, cream
            )
    w.lights(w.w * 0.62, 5.39, w.w * 0.34, 3.4, 2, 0.39, "23303a", alloy, doors=True)


def back_lane():
    # Keep both halves of the L-shaped rear wall inside the party lines
    # of footprints 227 and 249. The surveys differ by up to 14 cm.
    for v in vertices:
        x, y = v[:2]
        if -103 < x < -91 and 1425 < y < 1461:
            v[0] = max(x, -100.3 + (y - 1429.6) * 8.7 / 31.2 + 0.25)
        if -139 < x < -122 and 1430 < y < 1437:
            v[1] = min(y, 1435.4 - (x + 137) * 3.7 / 13.2 - 0.2)


def leighton():
    back_lane()
    # The tram-side corner has a short chamfer between its two shop windows.
    for a, b, sign in [
        ((-73.03, 1428.49), (-61.25, 1436.29), False),
        ((-61.25, 1436.29), (-56.4, 1441.15), True),
        ((-56.4, 1441.15), (-62.98, 1452.77), True),
    ]:
        sports_corner(Wall(*a, *b, -1), sign)
    arcade = Wall(-124.30, 1393.92, -73.03, 1428.49, -1)
    arcade.band(4.81, 6.8, 0.15, "766960")
    arcade.band(11.61, 12.42, 1.74, "a9aaa7")
    for k in range(4):
        arcade.band(12.08 + k * 3.16, 1.09, 1.79, "444e58")
        arcade.band(12.08 + k * 3.16, 0.15, 1.96, "e8e1d3")
    for j, name in enumerate(
        ["LEIGHTON", "FOOD HALL", "FRESH", "STUDIO", "ROUND", "OPTIC", "TRAIL"]
    ):
        pitch = arcade.w / 7
        x = pitch * j
        trim = ["706254", "333231", "504136", "314454", "502e32", "b7a992", "262932"][j]
        arcade.panel(x, 5.04, 0.23, 6.54, 0.48, "c8bbb0", 0.36)
        if name in ("STUDIO", "TRAIL"):
            display(
                arcade,
                x + 0.34,
                pitch - 3.37,
                5.3,
                0.26,
                "bf6846" if j % 2 else "628784",
            )
        elif name in ("FOOD HALL", "FRESH", "OPTIC"):
            # Lit produce trays, menu panels and optical display racks.
            arcade.panel(x + 0.3, 5.28, pitch - 3.28, 3.45, 0.24, ink)
            for row in range(3):
                z = 5.83 + row * 0.79
                arcade.panel(x + 0.42, z, 5.28, 0.11, 0.37, "b49672", 0.14)
                for k in range(8):
                    tint = ("bb563b", "bf9a58", "789559")[(j + row + k // 3) % 3]
                    arcade.panel(
                        x + 0.53 + k * 0.65,
                        z + 0.12,
                        0.54,
                        0.32 if j != 5 else 0.13,
                        0.3,
                        tint if j != 5 else "bde1e2",
                    )
        else:
            arcade.lights(
                x + 0.32, 5.31, pitch - 3.3, 3.4, 4, 0.28, "244047", brass, doors=True
            )
        arcade.lights(
            x + pitch - 2.86, 5.3, 2.64, 3.42, 2, 0.28, glass, alloy, doors=True
        )
        arcade.panel(x + 0.23, 8.75, pitch - 0.23, 2.83, 0.45, trim, 0.32)
        arcade.lettering(
            name, x + 1.23, 9.68, pitch - 2.23, 0.83, 0.5, cream if j != 5 else ink
        )
        arcade.panel(x + 0.12, 11.67, 1.26, 12.32, 2.04, trim, 0.28)
        arcade.panel(
            x + 0.28, 12.37, 0.94, 9.3, 2.09, ["d7c188", "7d9c9a", "b35d65"][j % 3]
        )
    arcade.band(11.51, 0.22, 2.2, cream)


def leighton_tower():
    back_lane()
    for w in [
        Wall(-124.42, 1394.16, -63.55, 1435.20, -1),
        Wall(-63.55, 1435.20, -78.23, 1456.97, -1),
    ]:
        for i in range(11):
            w.panel(
                0.05,
                24.87 + 3.36 * i,
                w.w - 0.1,
                2.19,
                0.2,
                "526473-" + str(round(w.w / 1.65)),
            )
            w.band(24.68 + 3.36 * i, 0.17, 0.3, "eee8d9")
        for j in range(1, round(w.w / 7)):
            w.panel(j * w.w / round(w.w / 7), 24.7, 0.26, 37, 0.34, "c0bcb2", 0.16)


model(
    "leighton-centre",
    67,
    [0, 3],
    [38],
    5,
    ("cdc5b9", "3e4753", "9fa6a4"),
    leighton,
    roof=(23.99, 24.08),
)
model(
    "leighton-tower",
    66,
    [1, 5],
    [593],
    5,
    ("e1ddd3", "405564", "999b99"),
    leighton_tower,
    sill=(24.09, 24.8),
)


def hysan():
    # Black three-storey plinth with two ribbons of horizontal louvres.
    for a, b in [
        ((-42.07, 1473.07), (-35.42, 1456.25)),
        ((-35.11, 1455.72), (-14.35, 1446.90)),
        ((-14.35, 1446.90), (1.31, 1453.41)),
    ]:
        w = Wall(*a, *b, -1)
        w.band(9.52, 7.58, 0.12, "272b36")
        n = round(w.w / 6)
        bay = w.w / n
        for j in range(n):
            for h in [10.45, 13.46]:
                x = j * bay + 0.25
                w.panel(x, h, bay - 2, 1.89, 0.19, "65666a")
                for row in range(7):
                    w.panel(x, h + 0.27 * row, bay - 2, 0.17, 0.24, "ccc5b4")
                w.panel(x + bay - 1.91, h, 1.57, 1.89, 0.19, "4c6d75-2")
        w.lettering("I . T", w.w * 0.41, 15.63, w.w * 0.18, 1.08, 0.28, cream)
    for a, b in [
        ((-40.80, 1473.59), (-34.42, 1456.18)),
        ((-34.42, 1456.18), (-27.98, 1453.51)),
        ((-23.33, 1451.59), (-15.41, 1448.31)),
        ((-15.41, 1448.31), (-2.09, 1454.24)),
    ]:
        w = Wall(*a, *b, -1)
        n = round(w.w / 6)
        w.band(5.2, 4.28, 0.14, "37363b")
        for i in range(n):
            display(
                w,
                i * w.w / n + 0.07,
                w.w / n - 0.14,
                5.46,
                0.18,
                "a23c39" if i % 2 else "95ae88",
            )
    # Tall off-white window reveals have a faceted, projecting sill.
    for a, b in [
        ((-38.34, 1463.85), (-35.21, 1456.27)),
        ((-34.17, 1455.29), (-28.97, 1453.08)),
        ((-28.43, 1452.85), (-23.23, 1450.64)),
        ((-22.74, 1450.43), (-17.37, 1448.15)),
        ((-15.86, 1448.22), (-8.43, 1451.26)),
    ]:
        w = Wall(*a, *b, -1)
        n = round(w.w / 1.6)
        for k in range(18):
            z = 17.55 + k * 3.45
            w.panel(0, z, w.w, 2.68, 0.17, "445962-" + str(n))
            for j in range(n):
                x = j * w.w / n
                w.panel(x, z, 0.14, 2.69, 0.35, cream, 0.19)
                face(
                    [
                        w.at(x + u, z + y, d)
                        for u, y, d in [
                            (0, 0, 0.39),
                            (w.w / n, 0, 0.39),
                            (w.w / n, 0.56, 0.2),
                            (0.14, 0.32, 0.2),
                        ]
                    ],
                    "cdc9bd",
                )


def exchange():
    # Rounded east end of the podium and long glazed office ribs.
    for a, b in [
        ((-47.51, 1422.21), (-38.63, 1426.53)),
        ((-34.36, 1427.71), (-29.48, 1425.15)),
        ((-14.57, 1417.33), (-9.74, 1414.81)),
    ]:
        w = Wall(*a, *b)
        w.band(5.05, 4.92, 0.16, "59595a")
        w.lights(0.26, 5.46, w.w - 0.52, 3.87, 4, 0.25, glass, "aeaa9f", doors=True)
        w.band(10, 12.53, 0.16, "bea998")
        for i in range(3):
            w.band(10.5 + i * 3.92, 2.2, 0.21, "34444c")
    w = Wall(-27.70, 1428.55, -12.79, 1420.73)
    w.lights(0.25, 10.5, w.w - 0.5, 99, 11, 0.15, "3d5660", "a49d8f")
    for i in range(25):
        w.band(10.42 + i * 3.97, 0.35, 0.23, "75777b")
    w = Wall(-25.89, 1426.13, -16.25, 1421.08)
    w.lights(0.14, 5.62, w.w - 0.28, 4.13, 6, 0.16, glass, brass, doors=True)


def showroom():
    # The two separate surveys meet on a dog-leg behind the showroom.
    # Leave a party joint at both edges of East Exchange Tower.
    for p in vertices:
        p[:2] -= [0.09, 0.09]
    w = Wall(-69.37, 1408.72, -47.52, 1422.22)
    w.band(4.92, 5.4, 0.16, "242730")
    w.lights(1.6, 5.31, 13.43, 3.25, 6, 0.26, "354852", alloy)
    w.lights(16, 5.31, 7.2, 3.25, 3, 0.26, glass, ink, doors=True)
    for i in range(5):
        x = 1.24 + i * 3.42
        face(
            [
                w.at(x + u, h, 0.26)
                for u, h in [(0, 8.73), (1.01, 8.73), (3.76, 10.2), (2.75, 10.2)]
            ],
            "c75833",
        )
    w.lettering("MOTOR", 18.25, 9.03, 5.46, 0.78, 0.29, cream)
    for k in range(4):
        z = 10.5 + 3.38 * k
        w.band(z, 3.23, 0.14, "45515b")
        w.band(z, 0.92, 0.37, "e1dccf")
        for j in range(5):
            w.panel(1.06 + 4.92 * j, z + 0.88, 3.8, 1.71, 0.18, "2c3a42-4")
            w.panel(0.5 + 4.92 * j, z, 0.34, 3.42, 0.38, cream, 0.26)
    w = Wall(-57.43, 1403.20, -46.9, 1409.66)
    for j in range(15):
        w.panel(0.12, 24.5 + j * 3.46, w.w - 0.24, 2.3, 0.14, "536976-7")


def lee_theatre():
    # The recessed shopping entrance lies on the far side of the side street.
    # Use facets of the surveyed round corner so the glazing follows its curve.
    arc = [
        (-65.91, 1462.60),
        (-63.54, 1462.28),
        (-62.21, 1462.55),
        (-61.01, 1463.18),
        (-59.67, 1464.69),
        (-59.17, 1465.95),
        (-59.14, 1467.97),
    ]
    for i, (a, b) in enumerate(zip(arc, arc[1:])):
        w = Wall(*a, *b, -1)
        w.panel(0, 5.1, w.w, 14.5, 0.14, "285260")
        for k in range(4):
            w.panel(0, 5.6 + 3.5 * k, w.w, 2.94, 0.18, "3d646d-1")
        w.band(19.62, 0.51, 1.07, "968e81")
        w.panel(0, 8.58, w.w, 0.63, 0.26, "773238")
        w.panel(0, 8.58, w.w, 0.07, 0.28, "ffe8a5")
        w.panel(0, 13.68, w.w, 0.14, 0.24, brass)
        if 1 <= i <= 4:
            w.lights(0.05, 5.12, w.w - 0.10, 3.19, 2, 0.27, "294754", alloy, doors=True)
            w.panel(
                0.02,
                10.35,
                w.w - 0.04,
                1.74,
                0.29,
                ["8f523e", "bf7650", "da936b", "7f4741"][i - 1],
            )
            w.panel(0.02, 10.35, w.w - 0.04, 0.19, 0.31, "f9d9a7")
        if i in (0, 5):
            w.panel(0.13, 4.53, 0.85, 15.1, 0.9, "c7bcac", 0.85)
    for a, b in [
        ((-102.12, 1472.51), (-65.91, 1462.60)),
        ((-59.14, 1467.97), (-64.92, 1482.26)),
    ]:
        w = Wall(*a, *b, -1)
        for j in range(4):
            w.lights(
                0.17,
                5.3 + j * 3.58,
                w.w - 0.34,
                3.28,
                round(w.w / 1.8),
                0.26,
                green,
                "847566",
            )
        for j in range(round(w.w / 4)):
            w.panel(0.19 + j * 4, 4.59, 0.54, 15.25, 0.44, "b9a993", 0.25)

    sign = Wall(-64.2, 1461.7, -59, 1465.6, -1)
    sign.panel(0, 8.63, sign.w, 0.94, 1.49, "6e3436", 2.65)
    sign.lettering("LEE THEATRE", 0.34, 8.84, sign.w - 0.68, 0.51, 1.53, cream)


def theatre_tower():
    # Faceted curtain wall facing the tram junction. Keep daylight between
    # the pale stone fins, following the two setbacks of the upper storeys.
    arc = [
        (-78.18, 1472.7),
        (-75.9, 1473.8),
        (-73.5, 1475.6),
        (-72, 1478.2),
        (-70.88, 1478.8),
        (-70.7, 1479.3),
    ]
    for i, (a, b) in enumerate(zip(arc, arc[1:])):
        w = Wall(*a, *b, -1)
        for j in range(20):
            w.panel(0.01, 21.1 + j * 4.05, w.w - 0.02, 3.85, 0.28, "386875-2")
        w.panel(0, 20.7, 0.22, 81.6, 0.41, "d2bb99" if i % 2 == 0 else alloy, 0.18)
    w = Wall(-102.03, 1473.05, -78.58, 1466.60, -1)
    for j in range(20):
        w.panel(0.12, 22 + j * 4.05, w.w - 0.24, 3.58, 0.18, "315764-12")
    for i in range(7):
        w.panel(w.w * i / 6 - 0.11, 21, 0.22, 81.95, 0.29, "c1aa8a", 0.16)
    for i in range(4):
        w = Wall(
            -65.0 - 3.45 * i,
            1481.30 + 8.58 * i,
            -68.15 - 3.45 * i,
            1489.16 + 8.58 * i,
            -1,
        )
        w.lights(0.12, 22, w.w - 0.24, 79, 4, 0.21, "395665", "a79786")


model("one-hysan", 64, [0, 6, 7], [499, 592], 5, ("efeae0", "515c63", "8c9091"), hysan)
model("east-exchange", 64, [1, 5], [274], 5, ("baa99b", "384d58", "888789"), exchange)
model(
    "hs-building",
    65,
    [0, 8, 9],
    [522, 598],
    5,
    ("d8d4ca", "505762", "8b8586"),
    showroom,
)
model(
    "lee-theatre-plaza",
    65,
    [1, 2, 3, 4, 5, 6, 7],
    [71],
    5,
    ("b9aa98", "26414b", "948f83"),
    lee_theatre,
    roof=(20.14, 20.31),
)
model(
    "lee-theatre-tower",
    91,
    [2, 3, 4],
    [585],
    5,
    ("bda689", "3b535c", "70797e"),
    theatre_tower,
)
