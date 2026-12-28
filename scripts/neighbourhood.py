"""Off-route context from Lands Department iB1000. Units are local HK1980 metres."""

import shapely as sh

REACH = 225


def faces(window, margins, streets):
    # A road margin encloses both streets and entire city blocks. Keep only
    # faces carrying street centre lines. Local windows close open sheet edges.
    def clip(tree):
        return sh.intersection(tree.geometries[tree.query(window)], window)

    axes = sh.union_all(clip(streets))
    if axes.is_empty:
        return sh.Polygon()
    edges = sh.union_all([*clip(margins), window.boundary], grid_size=0.01)
    parts = sh.get_parts(sh.polygonize(sh.get_parts(edges)))
    # The centreline dataset connects through the long raised splitter
    # between Blue Pool's two arms. The two surveyed crossings end here.
    island = sh.Point(103, 607)
    return sh.union_all(
        [
            p
            for p in parts
            if p.area > 4
            and not (p.area < 400 and p.contains(island))
            and axes.intersection(p).length > max(2, p.area / 24)
        ]
    )


def district(full, road, margins, streets, car):
    limit = full.buffer(REACH).simplify(2)
    tiles = []
    for x in range(-550, 900, 100):
        for z in range(-250, 1750, 100):
            tile = sh.box(x, z, x + 100, z + 100)
            if not limit.intersects(tile):
                continue
            patch = faces(sh.box(x - 16, z - 16, x + 116, z + 116), margins, streets)
            tiles.append(patch.intersection(tile))
    surface = sh.union_all(tiles, grid_size=0.01).intersection(limit)
    # Keep custom survey editions of the test centres and Caroline Hill.
    protect = (
        sh.box(312, 17, 370, 58)
        if car
        else sh.union_all([sh.box(84, 1230, 183, 1396), sh.box(308, 983, 365, 1035)])
    )
    surface = surface.difference(protect)
    # The through lane may have been widened slightly for wheel clearance.
    # Keep these adjustments. Replace the two forks with complete RM faces.
    near = full.buffer(28, quad_segs=6)
    if car:
        # Include the full bend before changing detail level. Clipping at
        # 28 m here cuts the inside of Sing Woo Crescent at a tangent.
        near = near.union(sh.box(420, 140, 516, 212))
    # Only widen an approach where a side-street axis actually joins it.
    # This excludes parallel roads on other levels and open survey faces.
    side = sh.union_all(streets.geometries[streets.query(near)]).difference(
        full.buffer(4)
    )
    approaches = surface.intersection(near).intersection(side.buffer(5.1))
    merged = road.union(approaches)
    if car:
        for window in [sh.box(28, 535, 158, 660), sh.box(395, 105, 525, 232)]:
            surveyed = faces(window, margins, streets)
            core = window.buffer(-5).intersection(near)
            merged = merged.difference(core).union(surveyed.intersection(core))
    else:
        # At Percival Street the route corridor bridges the tram track
        # to the refuge. Keep the complete surveyed junction and tram arm.
        window = sh.box(-135, 1410, 6, 1610)
        surveyed = faces(window, margins, streets)
        core = sh.box(-58, 1434, -29, 1456)
        merged = merged.difference(core).union(surveyed.intersection(core))
        axis = sh.LineString([(-44.4, 1446), (-45.2, 1456), (-102.9, 1600)])
        arm = surveyed.intersection(axis.buffer(12)).intersection(sh.box(-120, 1444, -35, 1600))
        merged = merged.union(arm)
        near = near.union(arm.buffer(1.6))
        # The carriageways split at the end of Leighton. The surface
        # margin has a break under the flyover. Carry the eastbound
        # lane through it using the TD 8X track into the next block.
        east = sh.LineString(
            [
                (177.5, 1396.2),
                (179.2, 1402.7),
                (204.3, 1428.9),
                (209.5, 1436.6),
                (213.8, 1452.4),
                (213.7, 1463.1),
                (214.3, 1489.7),
                (215.1, 1523.1),
                (215.6, 1541.2),
            ]
        ).buffer(3.4)
        merged = merged.union(east)
        near = near.union(east)
    merged = merged.buffer(0.45).buffer(-0.45).simplify(0.066)
    # Separate far mesh avoids adding every district kerb to collision queries.
    beyond = surface.difference(near).simplify(0.18)
    return merged, beyond


def entrance_paving(key):
    """Carry footways up to recessed doors, including under arcade roofs."""
    if key == "car":
        aprons = [
            # The Hampton and the Holly Road carports.
            [(444.8, 293.5), (427.4, 313.7), (419.5, 305.5), (437, 286.4)],
            [(428.1, 126.9), (477.6, 127.6), (477.6, 122), (428.1, 121)],
            # Sing Woo Road property office, bakery and adjoining shops.
            [(77, 568.1), (91.6, 556.5), (89, 553.8), (75, 565.6)],
            [(133, 526.8), (157.2, 509.8), (155, 506.7), (131, 523.9)],
        ]
    else:
        aprons = [
            # Chamfered corners on each side of the tram fork and the
            # round shopping entrance on the far side of the side street.
            [
                (-72, 1428.8),
                (-57, 1438),
                (-56, 1441),
                (-63, 1453),
                (-60, 1454),
                (-52, 1441),
                (-54, 1436),
                (-70, 1426),
            ],
            [
                (-40.6, 1473.6),
                (-34.2, 1456.3),
                (-15.4, 1448.5),
                (-2.1, 1454.4),
                (-1, 1451.5),
                (-15.3, 1445.1),
                (-36.6, 1454),
                (-44, 1473),
            ],
            [
                (-79, 1466.4),
                (-64, 1462.7),
                (-59.4, 1467),
                (-65, 1482),
                (-62, 1483),
                (-55.3, 1466),
                (-61, 1458),
                (-79, 1463),
            ],
        ]
    return sh.union_all([sh.Polygon(ring) for ring in aprons])


def complete_footways(key, mesh, buildings):
    """Stitch the back of the path to nearby walls and seal narrow recesses."""
    paving = sh.union_all(sh.polygons(mesh["pavement"])).union(entrance_paving(key))
    road = sh.union_all(sh.polygons(mesh["road"]))
    # A short break at a door or along a wall is open to the verge, so
    # searching only for holes entirely enclosed by paving misses it.
    reach = 1.9
    edge = paving.buffer(reach)
    sh.prepare(edge)
    walls = [sh.LineString(p).buffer(0.08) for p in mesh["walls"] + mesh["gates"]]
    blocks = [sh.Polygon(ring).buffer(0) for _, ring in buildings]
    front = sh.union_all([p for p in blocks + walls if edge.intersects(p)])
    whole = sh.union_all([paving, road, front])
    closed = whole.buffer(reach / 2, quad_segs=3).buffer(-reach / 2, quad_segs=3)
    # A repair has to touch the footway. Leave detached courtyards, wide
    # planted verges and open ground between unrelated buildings alone.
    gaps = closed.difference(whole).intersection(edge)
    sh.prepare(paving)
    repairs = [
        p for p in sh.get_parts(gaps) if p.area > 0.04 and paving.intersects(p)
    ]
    fill = sh.union_all(repairs).buffer(0.05, quad_segs=2).simplify(0.035)
    # Retriangulate together. Appending isolated patches leaves T-junctions
    # on sloping paths. Clip last against the actual exported carriageways,
    # whose tile edges have already been rounded to the survey grid.
    surface = sh.union_all([paving, fill, road]).simplify(0.018).buffer(0)
    # A refuge, fork or entrance can form a ring in the joined mesh.
    # Keep the larger courtyards and clip all roads out after filling.
    surface = sh.union_all([
        sh.Polygon(p.exterior, [r for r in p.interiors if sh.Polygon(r).area > 25])
        for p in sh.get_parts(surface)
    ])
    occupied = sh.union_all(
        sh.polygons(mesh["road"] + mesh["outerRoad"] + mesh["outerPaving"])
    )
    path = surface.difference(occupied, grid_size=0.0001)
    mesh["pavement"] = [
        sh.get_coordinates(t)[:3].round(4).tolist()
        for t in sh.get_parts(sh.constrained_delaunay_triangles(path))
        if t.area > 1e-8
    ]
