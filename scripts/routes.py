"""Rebuild with uv run --with pyogrio --with shapely --with numpy scripts/routes.py rd.gdb td.gdb
Input is the December 2026 snapshot. IDs are specific to that snapshot.
Route selection, connector simplifications and manoeuvre directions are practice material.
"""
import sys, json
import numpy as np
import shapely as s
from pyogrio.raw import read
rd,td=sys.argv[1:]
_,_,geoms,data=read(rd,layer='CENTERLINE')
origin=[837000,814000]
def chain(name,direction,*ids):
    points=[]
    one_way=[]
    for i in ids:
        v=s.get_coordinates(s.from_wkb(geoms[abs(i)]))-origin
        if i<0: v=v[::-1]
        if points and np.linalg.norm(points[-1]-v[0])>35:
            raise ValueError('Check road edition',name,i)
        direction_code=int(data[8][abs(i)])
        if direction_code==4 or (direction_code==3 and i<0) or (direction_code==2 and i>=0):
            raise ValueError("Street direction conflict",name,i)
        simple=s.get_coordinates(s.simplify(s.LineString(v),.4)).round(2).tolist()
        one_way.extend([direction_code!=1]*len(simple))
        points.extend(simple)
    j=abs(ids[0])
    return dict(name=name,zh=data[1][j],dir=direction,points=points,oneWay=one_way)
# In each leg, direction describes entry from the preceding leg.
stadium=[22926,22928,22927]
caroline=[-2189,-23805,23804,23815]
sing=[1511,710,1703,1580,1595,1470,228,1945,131,2610,1540,2065,1098,1232,-1451]
skp=[
chain('Stadium Path',0,*stadium),
chain('Caroline Hill Road',-1,*caroline,23809,18660,27995),
chain('Leighton Road',-1,-755,-438,-10921,12321,13135),
chain('Wong Nai Chung Road',-1,36624,36626,2107,815,677,935,461),
chain('Broadwood Road',-1,20931,31607,31554,31608),
chain('Link Road',0,28981,23806,23808),
chain('Caroline Hill Road',1,23810,23812,23814,23805,2189,15402),
chain('Eastern Hospital Road',1,31959),
chain('Stadium Path',1,2517,-22928,-22926)]
skp[-1]['zh']='大球場徑'
hv=[chain('Hawthorn Road',0,35722,35726),
chain('Sing Woo Road',1,-2259,-21870,-21925),
chain('Blue Pool Road',-1,-3331,15250,13996,13997,13604,1241,1867),
chain('Wong Nai Chung Road',0,14588),
chain('Sing Woo Road',-1,14590,3538,1978,*[-i for i in sing[::-1]],-2259,-21870,-21925),
chain('Holly Road',1,3114),
chain('Hawthorn Road',-1,-35722)]
hv[3]['zh']='黃泥涌道路口'
hv[3]['name']='Wong Nai Chung junction'
def route(legs,links):
    path=s.LineString([v for l in legs for v in l['points']])
    print(path.length, [a['zh'] for a in legs])
    result=dict(legs=legs,links=links)
    _,_,g,_=read(td,layer='DTAD_TRAFFIC_LIGHT_PT',bbox=(836700,814000,837600,815550))
    pts=s.get_coordinates(s.centroid(s.from_wkb(g)))-origin
    result['lights']=pts[s.distance(path,s.points(pts))<16].round(2).tolist()
    return result
# January 2024 works layout, reconstructed between the surveyed tie-ins.
# The December centreline takes a much wider loop into the former site.
turn = [[142.17,1289.16],[143.3,1292.7],[145.9,1295.2],[149.5,1296.1],
        [153,1295.1],[155.5,1292.2],[156,1288.4],[155.6,1283.4],
        [155.7,1278.6],[157.5,1271],[161.5,1262.4],[169.35,1252.99],
        [177.93,1241.72]]
leg = skp[6]
assert leg['points'][15] == [179.44,1236.4]
leg['points'][:15] = turn
leg['oneWay'][:15] = [True]*len(turn)
van=route(skp,[chain('Caroline Hill Road',0,698,2043,22,1277,1535),chain('Broadwood Road',0,-31821,-31606,-31605,-31604),chain('Wong Nai Chung Road',0,23073,3339,14591),chain('Eastern Hospital Road',0,31957,31730,31731,26391,26390),chain('Leighton Road',0,665,2076),
    # Separate arms of Leighton / Hoi Ping and the Caroline Hill / Link merge.
    chain('Hoi Ping Road',0,29436),
    chain('Caroline Hill Road',0,23807),
    chain('Caroline Hill Road',0,23811,23813),
    chain('Link Road',0,23816)])
south = van['links'][-2]
south['role'] = 'caroline-south'
south['points'][1:] = [[137.3,1356.2],[137.5,1350.3],[137.1,1344.1],
                        [137.1,1335.5],[139,1327.3],[140.9,1319.8],
                        [143.7,1310.3],[149.5,1296.1],[152,1284],
                        [153.5,1273],[155.22,1264.03]]
south['oneWay'] = [True]*len(south['points'])
car=route(hv,[chain('Wong Nai Chung Road',0,1954),chain('Tsoi Tak Street',0,22613,22484),chain('King Kwong Street',0,627,22580,23158),chain('Wong Nai Chung Road',0,14088,14593,16676),chain('Hawthorn Road',0,35724)])
with open('src/routes.json','w') as out: json.dump(dict(van=van,car=car),out,ensure_ascii=False,separators=(',',':'))
