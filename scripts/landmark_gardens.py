"""Lee Gardens and the Leighton Road approach from Caroline Hill.

The towers north of the turn sit outside the old 40 m texture survey.
Use the actual CSDI building rings and HKPD storey heights, with podiums
and towers in one mesh. The two street-facing blocks use plates 57 and 58.
"""

from mathutils.geometry import tessellate_polygon


def envelope(ring, low, high, tint):
    """Clockwise outlines. Triangulate the setback roof, including its returns."""
    top = [Vector((x, y, high)) for x, y in ring]
    for tri in tessellate_polygon([top]):
        face([top[i] for i in tri], "898781")
    for a, b in zip(ring, np.roll(ring, -1, axis=0)):
        w = Wall(*a, *b)
        w.panel(0, low, w.w, high - low, 0, tint)
        yield w


def arched_display(w, x, width):
    # Tall brass reveals framing the two-storey Sunning Road windows.
    w.panel(x, 7, width, 6.5, 0.23, "233940")
    w.panel(x + 0.1, 7.3, width - 0.2, 4.25, 0.26, "486064-3")
    for p in [x, x + width - 0.13]:
        w.panel(p, 7, 0.13, 6.5, 0.38, brass, 0.38)

    def point(i, r):
        a = math.pi * i / 12
        return w.at(x + width * 0.5 + r * math.cos(a), 13.5 + r * math.sin(a), 0.38)

    for i in range(12):
        r = width / 2
        face([point(0, 0), point(i, r - 0.13), point(i + 1, r - 0.13)], "243941")
        face(
            [point(i, r - 0.13), point(i, r), point(i + 1, r), point(i + 1, r - 0.13)],
            brass,
        )


def three(podium, tower):
    # Deep shelter towards Hoi Ping Road, framed by a stone portal.
    for i, w in enumerate(envelope(podium, 1, 28, "c7c1b3")):
        w.band(25.9, 0.48, 0.28, "897f71")
        w.band(27.45, 0.55, 0.48, "ddd9ca")
        if i == 4:
            w.panel(0.65, 6.45, w.w - 1.3, 10.39, 0.08, "252d33")
            w.lights(2, 7, 10, 8, 6, 0.13, "2c444b", alloy, doors=True)
            for x in [0.48, 12.25, w.w - 1.42]:
                w.panel(x, 4.5, 0.94, 12.38, 2.18, "e2dcca", 2.18)
            w.band(16.87, 1.02, 2.33, "dfd8c6")
            for j in range(28):
                w.panel(0.45 + j, 16.72, 0.13, 0.15, 2.25, "6b6051", 2.24)
            w.band(17.94, 7.63, 0.34, "202e39")
            w.lights(1.1, 18.56, w.w - 2.2, 5.71, 12, 0.42, "344754", "897d67")
            w.panel(6, 19.11, 17, 4.53, 0.55, "29353c", 0.15)
            w.lettering("LEE GARDEN THREE", 6.83, 20.58, 15.34, 1.38, 0.61, "f9e6ba")
        elif i == 3:
            w.band(6.7, 10, 0.14, "b8afa1")
            for j in range(7):
                arched_display(w, 1 + j * 4.5, 4.16)
            w.lights(33, 7, 12, 6, 6, 0.26, "2a4455", brass, doors=True)
            w.band(16.7, 0.35, 1.4, cream)
            w.lettering("LEE GARDEN THREE", 32, 14.25, 14, 1.22, 0.41, "47413c")
            w.lights(0.4, 17.35, w.w - 0.8, 8.24, 25, 0.22, "315671", "778994")
        elif w.w > 9:
            w.lights(0.6, 7.2, w.w - 1.2, 10, round(w.w / 2), 0.19, "355263", alloy)
            w.band(17.2, 0.49, 1.1, cream)
            w.panel(0.4, 18, w.w - 0.8, 7.8, 0.12, "284660-12")
    for i, w in enumerate(envelope(tower, 28, 138.4, "273c50")):
        bays = round(w.w / 1.75)
        for k in range(26):
            w.panel(
                0.09, 28.4 + 4.15 * k, w.w - 0.18, 3.87, 0.09, "436580-" + str(bays)
            )
        for j in range(1, bays, 3):
            w.panel(w.w * j / bays, 28, 0.11, 109.9, 0.18, "809298", 0.18)
        if i in (2, 4):
            for k in range(24):
                w.panel(1, 29.4 + k * 4.15, w.w * 0.72, 0.47, 0.46, "bfc8c9", 0.45)
        if i == 3:
            w.panel(w.w * 0.39, 28.2, w.w * 0.22, 109.9, 0.31, "162f41-4")
            for k in range(23):
                w.panel(
                    w.w * 0.71, 28.3 + k * 4.15, w.w * 0.29, 0.69, 0.44, "c1c6ca", 0.43
                )
        w.band(137.95, 0.45, 0.23, "929c9f")


def one(podium, tower):
    for i, w in enumerate(envelope(podium, 0, 22.6, "b6b1a4")):
        if w.w > 8:
            w.lights(
                0.4, 4.48, w.w - 0.8, 9.35, round(w.w / 2.5), 0.3, "33495a", "bcb8ab"
            )
            w.band(14.09, 0.55, 1.2, "394145")
            w.panel(0.23, 14.65, w.w - 0.46, 7.73, 0.18, "405462-9")
        if i in (5, 7):
            w.band(11.02, 2.86, 0.47, "333337")
            w.lettering(
                "LEE GARDEN ONE", w.w * 0.24, 11.84, w.w * 0.52, 1.2, 0.52, cream
            )
    # Long vertical granite blades and recessed crown of the office tower.
    for i, w in enumerate(envelope(tower, 22.6, 209.7, "777f84")):
        bays = max(4, round(w.w / 2.25))
        for j in range(44):
            w.panel(
                0.12, 22.96 + j * 4.08, w.w - 0.24, 3.91, 0.08, "4b6579-" + str(bays)
            )
        for j in range(0, bays, 2):
            w.panel(0.05 + j * w.w / bays, 22.6, 0.26, 185.3, 0.36, "adada6", 0.34)
        w.band(202.55, 4.81, 0.25, "435363")
        w.band(207.45, 1.07, 0.45, "c2bfb4")


def five(podium, tower):
    for w in envelope(podium, 1, 13.9, "474849"):
        if w.w > 5:
            w.lights(0.4, 6.42, w.w - 0.8, 6.45, round(w.w / 2), 0.15, "516463", brass)
            w.band(13.04, 0.51, 0.47, brass)
    for w in envelope(tower, 13.9, 88.4, "c8c3ae"):
        for j in range(18):
            w.panel(
                0.68,
                14.8 + j * 4,
                w.w - 1.36,
                2.87,
                0.07,
                "426071-" + str(round(w.w / 1.55)),
            )
        w.band(87.2, 0.64, 0.31, "787368")


def six(ring):
    # Dark retail plinth, pale tiled corner and ribbons of blue glazing.
    for i, w in enumerate(envelope(ring, 0, 80.8, "b2a792")):
        if w.w < 4:
            continue
        w.panel(0.02, 4, w.w - 0.04, 8, 0.08, "332e31")
        w.lights(
            0.67,
            5.6,
            w.w - 1.34,
            5.48,
            round(w.w / 2),
            0.19,
            "253d45",
            brass,
            doors=True,
        )
        if i == 1:
            w.lettering("LEE GARDEN SIX", 1, 13.1, w.w - 2, 0.79, 0.13, "4d4141")
        for j in range(15):
            w.panel(
                0.17,
                15.3 + j * 4.14,
                w.w - 0.34,
                3.47,
                0.09,
                "335669-" + str(round(w.w / 1.5)),
            )
        w.panel(0.05, 77.55, w.w - 0.1, 2.75, 0.04, "4c555c")


footprint_model("lee-garden-one", "van", [134, 610], one)
footprint_model("lee-garden-three", "van", [557, 382], three)
footprint_model("lee-garden-five", "van", [491, 590], five)
footprint_model("lee-garden-six", "van", [4], six)


def two(podium, tower):
    # The survey reduces both sides of these party walls to decimetres.
    # Pull the tips back flush with the narrower Hysan Avenue parcel.
    podium[:2] += [0.25, -0.15]
    podium[5:7] -= [0.21, 0.22]
    tower[:2] -= [0.21, 0.22]
    for w in envelope(podium, 0, 19.1, "aa9a8c"):
        if w.w > 8:
            w.panel(
                0.2, 5.13, w.w - 0.4, 11.52, 0.05, "384b57-" + str(round(w.w / 2.5))
            )
            w.panel(0.17, 16.6, w.w - 0.34, 0.49, 0.13, "c1b1a2", 0.14)
    for w in envelope(tower, 19.1, 125, "657681"):
        if w.w > 3:
            for i in range(26):
                w.panel(
                    0.09,
                    19.7 + i * 3.96,
                    w.w - 0.18,
                    3.52,
                    0.05,
                    "4c6579-" + str(round(w.w / 2.7)),
                )
            for j in range(1, round(w.w / 5)):
                w.panel(j * 5, 19.1, 0.19, 105.8, 0.13, "c6beb5")


footprint_model("lee-garden-two", "van", [460, 583], two)


def lippo():
    # The tall glazed corner faces the lights. A lower wing turns the
    # corner onto Hoi Ping Road beside the entrance to Lee Garden Three.
    for a, b in [
        ((138.09, 1388.48), (139.27, 1386.2)),
        ((139.27, 1386.2), (143.92, 1381.71)),
        ((143.92, 1381.71), (149.28, 1379.48)),
        ((149.28, 1379.48), (165.72, 1396.54)),
    ]:
        w = Wall(*a, *b, -1)
        w.lights(
            0.13,
            6.65,
            w.w - 0.26,
            5.38,
            max(2, round(w.w / 1.42)),
            0.35,
            "354f52",
            brass,
            doors=True,
        )
        w.band(12.06, 0.56, 0.86, "b2b4b1")
        if 5 < w.w < 6:
            w.panel(0.03, 10.28, w.w - 0.06, 1.68, 0.57, "213743", 0.26)
            w.lettering("LIPPO", 0.67, 10.64, w.w - 1.34, 0.85, 0.61, cream)
    for a, b in [
        ((140.5, 1385.49), (144.17, 1381.96)),
        ((144.17, 1381.96), (149.01, 1379.59)),
        ((149.01, 1379.59), (151.38, 1380.8)),
        ((151.38, 1380.8), (166.76, 1396.76)),
    ]:
        w = Wall(*a, *b, -1)
        for j in range(23):
            w.panel(
                0.03,
                14.55 + j * 3.87,
                w.w - 0.06,
                3.75,
                0.32,
                "234457-" + str(max(2, round(w.w / 1.52))),
            )
        w.panel(0, 14, 0.21, 90, 0.41, "707a7b", 0.43)
    w = Wall(133.66, 1401.95, 137.64, 1392.21, -1)
    w.band(6.3, 7.89, 0.23, "b2a28e")
    w.lights(0.2, 6.66, w.w - 0.4, 3.11, 8, 0.33, "435350", "988776")
    w.band(9.86, 0.46, 0.78, "7e7569")
    w.panel(0.17, 10.42, w.w - 0.34, 3.55, 0.34, "3a4348", 0.14)
    for j, tone in enumerate(["888179", "d6c4ae", "788287", "746963"]):
        w.panel(2.2 + j * 1.97, 10.52, 1.89, 3.33, 0.4, tone)
    w.lettering("HOME", 0.43, 12.86, 1.58, 0.45, 0.45, cream)
    for j in range(8):
        w.panel(0.3 + j * 1.26, 6.15, 1.21, 1.31, 0.64, "6e6860", 0.52)
        w.panel(0.36 + j * 1.26, 7.44, 1.1, 0.47, 0.6, "446249", 0.44)


model(
    "lippo-leighton", 57, [3, 4], [282, 687], 7, ("919798", "294453", "646972"), lippo
)


def zoroastrian():
    # Mirrored black podium with the winged medallion, a bright lobby and
    # the ivory ribbon windows of the office shaft above the minibus stop.
    # Replace the old sloping triangles of the projecting canopy with
    # one continuous fascia around the splayed corner.
    ring = np.array(
        [
            [107.0, 1383.34],
            [119.69, 1377.26],
            [126.98, 1375.41],
            [128.55, 1377.02],
            [122.32, 1392.77],
            [114.22, 1397.21],
        ]
    )
    for i, w in enumerate(envelope(ring, 1.2, 22.4, "232831")):
        if i > 3:
            continue
        w = Wall(*ring[i], *ring[i + 1], -1)
        w.band(6.25, 5.33, 0.27, "323941")
        if w.w > 3:
            w.lights(
                0.23,
                7.39,
                w.w - 0.46,
                3.56,
                round(w.w / 1.32),
                0.34,
                "405964",
                alloy,
                doors=True,
            )
        w.band(11.65, 0.32, 0.79, "484d51")
        if i == 2:
            w.panel(0.16, 7.28, w.w - 0.32, 4.35, 0.33, cream, 0.33)
            w.panel(0.27, 7.28, w.w - 0.54, 3.27, 0.38, "304454-130")

        for j in range(3):
            w.panel(
                0,
                12 + j * 3.57,
                w.w,
                3.42,
                0.39,
                "1b2f3d-" + str(max(1, round(w.w / 2))),
            )
            w.panel(0, 15.43 + j * 3.57, w.w, 0.14, 0.45, "949eab", 0.45)
        if i == 1:
            for side in [-1, 1]:
                for j in range(3):
                    v = w.w * 0.5
                    face(
                        [
                            w.at(v + side * x, y - 0.28 * j, 0.52)
                            for x, y in [
                                (0, 20.78),
                                (2 - 0.34 * j, 21.12),
                                (1.79 - 0.34 * j, 20.87),
                                (0, 20.53),
                            ]
                        ],
                        brass,
                    )
            w.panel(w.w * 0.5 - 0.12, 19.57, 0.24, 2.18, 0.57, cream)
        if i == 0:
            w.panel(0.1, 10.35, w.w - 0.2, 1.24, 0.47, "e7e0d2", 0.17)
            w.lettering(
                "ZOROASTRIAN BUILDING", 0.9, 10.74, w.w - 1.8, 0.48, 0.52, "353739"
            )
    for a, b in [
        ((107.35, 1383.13), (119.7, 1377.25)),
        ((119.7, 1377.25), (122.4, 1376.56)),
        ((122.4, 1376.56), (124.95, 1381.43)),
    ]:
        w = Wall(*a, *b, -1)
        for j in range(19):
            w.panel(
                0.04,
                23.51 + 3.56 * j,
                w.w - 0.08,
                2.41,
                0.24,
                "394c5a-" + str(round(w.w / 1.4)),
            )
            w.band(25.94 + 3.56 * j, 1.13, 0.29, "b7b3ac")


def bright_star():
    # Sheets 57 and 58 disagree by 15 cm along the dividing wall.
    # Keep the edge of the stone block just inside its own parcel.
    normal = Vector((0.887, -0.462, 0)).normalized()
    for i, point in enumerate(vertices):
        excess = (Vector(point) - Vector((106.92, 1383.34, 0))).dot(normal) + 0.06
        if excess > 0:
            vertices[i] = Vector(point) - excess * normal
    for a, b in [
        ((86.23, 1394.46), (106.74, 1383.64)),
        ((82.7, 1403.04), (86.23, 1394.46)),
    ]:
        w = Wall(*a, *b, -1)
        w.band(6.25, 6.16, 0.32, "433e3b")
        shops = 3 if w.w > 10 else 1
        for i in range(shops):
            dx = w.w / shops
            x = dx * i
            w.lights(
                x + 0.32, 7.04, dx - 0.64, 3.68, 5, 0.4, "364042", "bca688", doors=True
            )
            w.panel(
                x + 0.17,
                10.72,
                dx - 0.34,
                1.37,
                0.48,
                ["26211f", "433430", "a58c68"][i],
                0.21,
            )
            w.lettering(
                ["STUDIO", "CHILLAN", "ATELIER"][i],
                x + 1.05,
                11.08,
                dx - 2.1,
                0.62,
                0.54,
                "f2dfbb",
            )
        w.band(12.44, 0.38, 0.86, "bbb2aa")
        bays = round(w.w / 3)
        for j in range(8):
            for i in range(bays):
                x = i * w.w / bays
                z = 12.87 + 3.12 * j
                w.panel(x, z, w.w / bays, 3.1, 0.39, "c0b6ad")
                w.lights(
                    x + 0.16,
                    z + 0.68,
                    w.w / bays - 0.32,
                    1.88,
                    3,
                    0.44,
                    "52606a",
                    "9e988e",
                )
                if (2 * j + i) % 4 == 0:
                    w.panel(x + 0.34, z + 0.09, 0.8, 0.5, 0.81, "d0c9b9", 0.42)
                    w.panel(x + 0.37, z + 0.13, 0.53, 0.42, 0.84, "666563")
        for j in range(1, bays):
            w.panel(j * w.w / bays - 0.085, 12.83, 0.17, 25, 0.52, "9f8b83", 0.17)


model(
    "zoroastrian-building",
    57,
    [1, 5],
    [510, 600],
    7.5,
    ("bab6aa", "25374d", "868486"),
    zoroastrian,
)
model(
    "bright-star-mansion",
    58,
    [0, 1],
    [94],
    7.1,
    ("c2b6aa", "394957", "9b9392"),
    bright_star,
)
