"""Blender 4.5 background script. Build a right-hand-drive trainer in metres.
The origin is the driver's eye. Functions take Unity coordinates (right, up, forward).
The steering assembly and instrument needles have independent local pivots.
"""
from pathlib import Path
import math
import struct
import bpy
from mathutils import Vector

bpy.ops.wm.read_factory_settings(use_empty=True)
ink, rubber, fascia, trim, alloy = '10161e','222831','36414d','54616a','aebac0'
linen, lamp, orange = 'c4bfb2','e1f6ed','fa7440'
groups = {}
group = 'cabin'

def xyz(x,y,z):
    return Vector((x,z,y))

def finish(color, bevel=0):
    ob = bpy.context.object
    groups.setdefault(group,[]).append((ob,bytes.fromhex(color)))
    if bevel:
        edge = ob.modifiers.new('Rolled edge','BEVEL')
        edge.segments = 2
        edge.width = bevel
    return ob

def box(p, size, color, bevel=.002, angle=0):
    bpy.ops.mesh.primitive_cube_add(size=1, location=xyz(*p))
    ob = bpy.context.object
    for v in ob.data.vertices:
        v.co = v.co * xyz(*size)
    ob.rotation_euler.y = angle
    return finish(color,bevel)

def bar(p,q,width,depth,color,bevel=.002):
    a,b = xyz(*p),xyz(*q)
    obj = box((0,0,0),(width,(b-a).length,depth),color,bevel)
    obj.location = (a+b)/2
    obj.rotation_euler = (b-a).to_track_quat('Z','Y').to_euler()

def disc(x,y,z,r,depth,color,n=32):
    bpy.ops.mesh.primitive_cylinder_add(vertices=n, radius=r, depth=depth,
        location=xyz(x,y,z),rotation=(math.pi/2,0,0))
    finish(color)

def ring(x,y,z,r,t,color):
    bpy.ops.mesh.primitive_torus_add(major_segments=56, minor_segments=8,
        major_radius=r, minor_radius=t, location=xyz(x,y,z),rotation=(math.pi/2,0,0))
    finish(color)

# Padded dash top, split fascia, shelf, glovebox and centre stack
box((-.34,-.387,.91),(1.57,.37,.49),rubber,.047)
box((-.34,-.218,.94),(1.58,.062,.47),fascia,.025)
box((-.34,-.311,.688),(1.54,.156,.07),fascia,.023)
box((-.34,-.367,.646),(1.50,.011,.012),alloy)
box((-.34,-.49,.714),(1.52,.21,.123),trim,.02)
box((-.797,-.49,.649),(.50,.19,.025),fascia,.009)
box((-.781,-.42,.628),(.115,.021,.023),rubber,.006)
box((-.37,-.42,.637),(.278,.43,.085),ink,.023)
for x in (-.433,-.307,.33,-1.009):
    box((x,-.265,.59),(.119,.077,.035),trim,.007)
    for i in range(6):
        box((x,-.29+i*.01,.568),(.108,.007,.012),ink)
    box((x,-.263,.558),(.026,.008,.007),alloy)
box((-.37,-.329,.586),(.048,.025,.016),'c04232',.005)
box((-.37,-.393,.587),(.21,.059,.018),'123439')
for i in range(10):
    box((-.45+i*.017,-.39,.576),(.01,.009+i%4*.004,.002),'70d4cb',0)
for x in (-.451,-.37,-.289):
    disc(x,-.49,.58,.031,.036,trim)
    disc(x,-.49,.56,.026,.014,rubber)
    box((x,-.475,.55),(.004,.011,.004),lamp,0)

# Glazed side openings, roof liner, door cards and rear quarter pillars
for sign in (-1,1):
    x = -.34 + .765*sign
    box((x,-.47,-.23),(.074,.54,2.5),rubber,.025)
    box((x,-.234,-.2),(.09,.051,2.37),trim,.01)
    box((x,-.378,.011),(.11,.137,.91),fascia,.027)
    box((x-sign*.056,-.33,.227),(.04,.025,.163),alloy)
    box((x,.111,-.451),(.061,.735,.119),trim,.009)
    box((x,.353,-.28),(.08,.061,1.42),linen,.015)
    bar((x,-.213,.934),(x-.037*sign,.37,.385),.062,.084,ink,.01)
    bar((x,-.217,.896),(x-.037*sign,.37,.347),.057,.069,linen,.012)
box((-.34,.417,-.28),(1.55,.104,1.41),linen,.015)
box((-.34,.339,.359),(1.49,.064,.103),ink,.011)
for x in (-.70,0):
    box((x,.315,.301),(.44,.082,.028),linen,.009)
# Bonnet, scuttle seam and parked wipers
box((-.34,-.302,1.40),(1.50,.08,.72),'a62f33',.03)
for x in (-.70,-.06):
    bar((x-.29,-.176,1.03),(x+.25,-.172,1.06),.012,.012,ink)
    bar((x+.17,-.192,1.00),(x-.025,-.181,1.039),.011,.01,rubber)
# Instrument hood. Markings are physical raised ticks.
box((0,-.23,.752),(.409,.173,.21),rubber,.04)
box((0,-.231,.644),(.364,.145,.016),ink,.008)
for x in (-.076,.076):
    ring(x,-.23,.627,.065,.003,alloy)
    disc(x,-.23,.631,.064,.006,'111923',48)
    for i in range(41):
        a = math.radians(128-i*6.4)
        long = i%5==0
        r = .053 if long else .056
        box((x+math.sin(a)*r,-.23+math.cos(a)*r,.624),
            (.002 if long else .001,.012 if long else .005,.002),
            orange if i<6 and x<0 else lamp,0,a)
    disc(x,-.23,.612,.007,.008,alloy,16)
for x in (-.187,.187):
    bar((x*.34,-.316,.572),(x,-.273,.564),.022,.024,rubber)
box((0,-.368,.576),(.128,.132,.167),rubber,.029)

group = 'wheel'
ring(0,0,0,.173,.018,rubber)
ring(0,0,-.014,.173,.002,ink)
for sign in (-1,1):
    bar((sign*.045,-.003,0),(sign*.161,.025,0),.055,.022,fascia,.009)
    bar((sign*.061,-.023,-.013),(sign*.15,-.002,-.013),.006,.005,alloy)
    for i in range(3):
        box((sign*(.082+i*.016),.009+i*.003,-.018),(.012,.019,.014),ink,.003)
bar((0,-.03,0),(0,-.17,0),.065,.024,trim,.009)
box((0,-.013,-.014),(.156,.128,.067),rubber,.029)
ring(0,0,-.049,.023,.002,alloy)
for x in (-.008,.008):
    box((x,0,-.049),(.004,.021,.003),alloy,0)
box((0,0,-.049),(.015,.004,.003),alloy,0)
box((0,.173,-.001),(.012,.037,.037),orange,.005)

group='needle'
box((0,.021,0),(.003,.054,.002),orange,0)

# Right hand wrapped around the rim at three o'clock. Mirror in Unity for the left.
# Fingers curve behind the rim, leaving the knuckles and thumb visible from the seat.
group='grip'
def oval(p,size,color,angle=0):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=12,ring_count=7,radius=1,location=xyz(*p))
    ob=finish(color)
    ob.scale=xyz(*size)
    ob.rotation_euler.y=angle
skin='cb906b'
oval((.018,-.008,-.012),(.034,.054,.028),skin,-.12)
for i in range(4):
    y=.032-i*.018
    reach=[.034,.037,.033,.024][i]
    oval((.014,y,.009),(.024,.011,.022),skin)
    oval((-.003,y,.022),(reach,.010,.012),'b87a56')
    oval((-.018,y,.008),(.009,.010,.017),'ad7250')
oval((-.008,.003,-.022),(.015,.042,.014),'de9f75',-.62)
oval((-.024,.028,-.021),(.014,.022,.014),'dea279',-.27)
oval((.029,-.046,-.028),(.032,.045,.026),skin,-.41)
group='sleeve'
# Local +Y runs from the cuff towards the driver's elbow.
bar((0,0,0),(0,.35,0),.099,.096,'253950',.026)
bar((0,-.009,0),(0,.031,0),.087,.086,'394d61',.014)
bar((0,.015,0),(0,.021,0),.089,.088,'91a9b9',.002)

# Indexed flat normals, colours and triangles, one mesh per pivot.
out = Path(__file__).resolve().parents[1]/'unity-project/Assets/Cabin/Resources'
graph=bpy.context.evaluated_depsgraph_get()
for key,items in groups.items():
    vertices,indices={},[]
    for obj,color in items:
        ev=obj.evaluated_get(graph)
        mesh=ev.data
        mesh.calc_loop_triangles()
        for tri in mesh.loop_triangles:
            normal=ev.matrix_world.to_3x3() @ tri.normal
            for i in tri.vertices:
                p=ev.matrix_world @ mesh.vertices[i].co
                row=struct.pack('<6f3s',p.x,p.z,p.y,normal.x,normal.z,normal.y,color)
                indices.append(vertices.setdefault(row,len(vertices)))
    with (out/(key+'.bytes')).open('wb') as file:
        file.write(struct.pack('<II',len(vertices),len(indices)))
        file.writelines(vertices)
        file.write(struct.pack('<%dH'%len(indices),*indices))
    print(key,len(vertices),len(indices)//3)
