"""Build local Traffic Aids Drawings and oncoming bus coverage for src/routes.json.
Run with Python, shapely >=2.1, numpy, pyogrio and scipy. See README.
"""
import json
import sys
from pathlib import Path
from urllib.request import urlopen

import numpy as np
import shapely as shp
from pyogrio.raw import read
from scipy.spatial import cKDTree

SOURCE = Path(__file__).resolve().parents[1] / 'src'
ORIGIN = np.array([837000, 814000])
BUS_URL = ('https://portal.csdi.gov.hk/server/rest/services/common/'
           'td_rcd_1638844988873_41214/MapServer/0/query?geometryType=esriGeometryEnvelope'
           '&inSR=2326&outSR=2326&spatialRel=esriSpatialRelIntersects&f=json'
           '&returnGeometry=true&geometry=836700,814000,837700,815550&outFields=*&geometryPrecision=2')


def segments(route):
    last = None
    distance = 0.
    for leg in route['legs']:
        for point, one_way in zip(leg['points'], leg['oneWay']):
            p = np.array(point)
            if last is not None:
                delta = p-last
                length = np.linalg.norm(delta)
                if length < .1:
                    continue
                yield distance, last, delta/length, length, one_way
                distance += length
            last = p


def bus_runs(route, buses):
    """Match the bus model's 8X route in the opposing direction.
    Demand continuous agreement, not just proximity to a crossing or stop.
    """
    spans = []
    for bus in buses['features']:
        attr = bus['attributes']
        if attr['ROUTE_NAMEE'] != '8X':
            continue
        samples, directions = [], []
        for path in bus['geometry']['paths']:
            xy = np.array(path)-ORIGIN
            for a, b in zip(xy, xy[1:]):
                length = np.linalg.norm(b-a)
                if length < .1:
                    continue
                n = int(np.ceil(length))
                samples.extend(a+np.arange(n)[:,None]*(b-a)/n)
                directions.extend([(b-a)/length]*n)
        tree = cKDTree(samples)
        directions = np.array(directions)
        hits = []
        for s, p, direction, length, one_way in segments(route):
            if one_way:
                continue
            offsets = np.arange(0, length, 1)
            matches = tree.query_ball_point(p+offsets[:,None]*direction, 4)
            for offset, candidates in zip(offsets,matches):
                if any(directions[i] @ direction < -.91 for i in candidates):
                    hits.append(s+offset)
        for run in np.split(hits, np.where(np.diff(hits) > 1.6)[0]+1):
            if len(run) and run[-1]-run[0] > 80:
                spans.append(dict(start=int(np.ceil(run[0]+6)), end=int(run[-1]-6),
                                  service=attr['ROUTE_NAMEE'], direction=attr['ROUTE_SEQ']))
    return spans


def passages(route, outline):
    """Find the signed-distance intervals where the practice lane crosses the box."""
    poly = shp.Polygon(outline)
    spans = []
    for s, p, direction, length, _ in segments(route):
        start = p-2.1*np.array([direction[1], -direction[0]])
        lane = shp.LineString([start, start+direction*length])
        for part in shp.get_parts(lane.intersection(poly)):
            if part.length < .01:
                continue
            a, b = sorted(s+lane.project(shp.Point(v)) for v in (part.coords[0], part.coords[-1]))
            if spans and a-spans[-1][1]<.1:
                spans[-1][1] = b
            else:
                spans.append([a,b])
    return [[round(a,4),round(b,4)] for a,b in spans if b-a>1.5]


def layer(name):
    _, _, wkb, fields = read(sys.argv[1], layer='DTAD_YL_BOX_'+name,
                              bbox=(836600,814000,837700,815510))
    return {int(i): shp.get_coordinates(geom)-ORIGIN
            for i,geom in zip(fields[0],shp.from_wkb(wkb))}


def hatching(poly):
    # TD TPDM Vol. 3, diagram 5.3.2.10. Both diagonals at 2 m spacing
    # for these small boxes. Larger boxes have 2.5 m spacing.
    rect = np.array(poly.minimum_rotated_rectangle.exterior.coords)
    sides = np.diff(rect,axis=0)
    lengths = np.linalg.norm(sides,axis=1)
    step = 2.5 if lengths.min()>9 else 2.
    u = sides[0]/lengths[0]
    v = sides[1]/lengths[1]
    centre = np.array(poly.centroid.coords[0])
    for sign in [-1,1]:
        tangent = (u+sign*v)/np.sqrt(2)
        normal = (v-sign*u)/np.sqrt(2)
        for n in range(-12,13):
            base = centre+step*n*normal
            cut = poly.intersection(shp.LineString([base-40*tangent,base+40*tangent]))
            yield from [l for l in shp.get_parts(cut) if l.length>.1]


def triangles(geom):
    return [shp.get_coordinates(t)[:3].round(3).tolist()
            for t in shp.get_parts(shp.constrained_delaunay_triangles(geom)) if t.area>1e-6]


def box(key, ring, lines=None):
    poly = shp.Polygon(ring)
    assert poly.is_valid
    # The LINE layer contains hand-drawn hatch runs. Only synthesize the
    # diagonals where TD supplied an outline alone in the POLY layer.
    strokes = hatching(poly) if lines is None else [shp.LineString(l) for l in lines]
    inside = shp.union_all([line.buffer(.10,cap_style='flat') for line in strokes])
    paint = poly.boundary.buffer(.15,join_style='mitre').union(inside.intersection(poly))
    return dict(id=key, outline=ring[:-1].round(3).tolist(), paint=triangles(paint),
                keepout=shp.get_coordinates(poly.buffer(1.75,join_style='mitre'))[:-1].round(3).tolist(),
                paving=triangles(poly.buffer(1.1,join_style='mitre')))


def approaches(key, ring, roads):
    """Pave adjoining street mouths even when outside the simulated itinerary."""
    streets = {836910: {'LEIGHTON ROAD'}, 837100: {'VENTRIS ROAD'},
               2245861: {'VILLAGE ROAD', 'CHEONG MING STREET'}, 2495587: {'BLUE POOL ROAD'}}
    poly = shp.Polygon(ring)
    result = []
    for name, road in roads:
        if name not in streets.get(key,set()) or road.distance(poly)>4.45:
            continue
        if key==836910 and road.centroid.x>-129:
            continue
        if key==2495587 and road.centroid.y>121:
            continue
        cut = road.intersection(poly.buffer(21))
        if cut.length<3:
            continue
        patch = cut.buffer(3.65,cap_style='flat').simplify(.20)
        for p in shp.get_parts(patch):
            result.append(dict(outline=shp.get_coordinates(p.exterior)[:-1].round(3).tolist(),
                               paving=triangles(p)))
    return result


def percival_box():
    # Approximate January 2024 hatching between the three crossings.
    # No TD box polygon here. Keep this visual aid out of assessment.
    ring = np.array([[-39.55,1431.3],[-42.58,1442.78],[-49.85,1443.52],
                     [-51.4,1440],[-55.65,1436.6],[-48.9,1427.25],[-39.55,1431.3]])
    marking = box('percival', ring)
    return dict(outline=marking['outline'],paint=marking['paint'])


def main():
    target = Path(sys.argv[2])
    if not target.exists():
        target.parent.mkdir(exist_ok=True, parents=True)
        with urlopen(BUS_URL,timeout=100) as response:
            target.write_bytes(response.read())
    buses = json.loads(target.read_text())
    assert 'features' in buses and not buses.get('exceededTransferLimit')
    line, poly = layer('LINE'), layer('POLY')
    # Reviewed feature IDs for these corridors in the bundled TD edition.
    # Leighton Road has four separate boundary strokes.
    leighton = np.vstack([line[i][:-1] for i in range(836910,836914)]+[line[836913][-1:]])
    boxes = {
        'van': [box(836910, leighton, [line[i] for i in range(836914,836926)]),
                box(837100, line[837100], [line[i] for i in range(837101,837108)]),
                box(836975, line[836975], [line[i] for i in range(836976,836997)])],
        'car': [box(i,poly[i]) for i in (2495585,2245861,2495587)]
    }
    _, _, wkb, fields = read(sys.argv[3],layer='CENTERLINE',bbox=(836600,814000,837700,815510))
    roads = [(name, shp.LineString(shp.get_coordinates(geom)-ORIGIN))
             for name,geom,level in zip(fields[0],shp.from_wkb(wkb),fields[2]) if level==0]
    out = {}
    for name, route in json.loads((SOURCE/'routes.json').read_text()).items():
        for marking in boxes[name]:
            marking['passes'] = passages(route, marking['outline'])
            marking['approaches'] = approaches(marking['id'],marking['outline'],roads)
        out[name] = dict(boxes=boxes[name], buses=bus_runs(route,buses))
        print(name,out[name]['buses'])
    # Side-arm box in the January 2024 view. The practice slip passes
    # outside it, so it has no route chainages or extra paved apron.
    fork = np.array([[127.45,1361.3],[129.8,1372.2],[135.9,1372.7],
                     [141.8,1372.9],[148.55,1359.9],[145.1,1357.7],
                     [142.7,1356.6],[136.4,1358.25],[131,1359.65],
                     [127.45,1361.3]])
    marking = box('leighton-fork',fork)
    out['van']['sideBoxes'] = [dict(outline=marking['outline'],paint=marking['paint'])]
    out['van']['sideBoxes'].append(percival_box())
    (SOURCE/'streets.json').write_text(json.dumps(out,separators=(',',':')))


if __name__ == '__main__':
    main()

