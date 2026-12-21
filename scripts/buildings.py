"""Generate simplified 3D building envelopes outside the driveable corridor."""
from urllib.request import urlopen
import shapely as s
import json
import argparse
from pathlib import Path

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument('--catalog',type=Path,help='Save full CSDI feature data for landmarks.py')
args = parser.parse_args()
base='https://portal.csdi.gov.hk/server/rest/services/common/landsd_rcd_1637211194312_35158/MapServer/0/query?geometryType=esriGeometryEnvelope&inSR=2326&outSR=2326&spatialRel=esriSpatialRelIntersects&f=json&returnGeometry=true&geometry=836550,813800,837900,815800&outFields=BaseHeight,TopHeight,Storeys,GeoRefNo,BuildingNameEN&orderByFields=OBJECTID&resultRecordCount=2000'
all_buildings=[]
while True:
    data=json.load(urlopen(base+'&resultOffset='+str(len(all_buildings)),timeout=40))
    all_buildings.extend(data['features'])
    if not data.get('exceededTransferLimit'):break
if args.catalog:
    args.catalog.parent.mkdir(parents=True,exist_ok=True)
    args.catalog.write_text(json.dumps(all_buildings))
roads=json.load(open("src/routes.json"))
out={}
for key,route in roads.items():
    path=s.MultiLineString([l['points'] for l in route['legs']+route['links']])
    road=path.buffer(7.9)
    shapes=[]
    for obj in all_buildings:
        a=obj['attributes']
        ht=(a['TopHeight'] or 0)-(a['BaseHeight'] or 0)
        if ht<4:ht=(a['Storeys'] or 1)*3
        for ring in obj['geometry']['rings']:
            poly=s.Polygon([(x-837000,y-814000) for x,y,*_ in ring]).buffer(0)
            if poly.area<35 or poly.distance(path)>190:continue
            for part in s.get_parts(poly.difference(road).simplify(1.9)):
                if part.area<30:continue
                pts=s.get_coordinates(part.exterior).round(1).tolist()
                shapes.append([round(ht),pts])
    print(key,len(shapes))
    out[key]=shapes
json.dump(out,open('src/buildings.json','w'),separators=(',',':'))
