"""Run with the same iB1000 sheet cache as streetscape.py (pass its hkbase folder)."""
import json
from pathlib import Path
import sys
import numpy as np
import pyogrio
import shapely as sh

rails = []
for db in Path(sys.argv[1]).glob('*/*/*.gdb'):
    _, _, raw, cols = pyogrio.raw.read(db, layer='CartoTransLine',
                                      bbox=(836700,814450,837200,815600))
    for kind, line in zip(cols[2], sh.from_wkb(raw)):
        if kind == 'TW':
            xy = sh.get_coordinates(line) - [837000, 814000]
            rails.extend([xy, xy[::-1]])

# Join by surveyed endpoints, following the clockwise through track at the terminus.
def rail(*nodes):
    parts = []
    for a, b in zip(nodes, nodes[1:]):
        line, = [xy for xy in rails if np.linalg.norm(xy[0]-a)<0.4 and np.linalg.norm(xy[-1]-b)<0.4]
        parts.append(line)
    return sh.LineString(np.concatenate(parts))

left = rail((-102.2,1600),(-29.4,1000),(85.6,700.4),(44.7,572.1),(-250,673.3))
right = rail((-103.6,1600),(-30.7,1000),(84.4,700.7),(84.9,686.2),(-250,674.4))
mid = []
for s in range(0, int(left.length), 2):
    a = left.interpolate(s)
    b = right.interpolate(right.project(a))
    assert 0.8 < a.distance(b) < 1.6
    mid.append([(a.x+b.x)/2,(a.y+b.y)/2])
track = sh.LineString(mid).simplify(.035)
Path('src/tram.json').write_text(json.dumps(sh.get_coordinates(track).round(3).tolist(),separators=(',',':'))+'\n')
