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

# The lower tub and headlining overlap the rear module at the B-pillars.
# Avoid a visible seam when the eye leans forward for a shoulder check.
box((-.34,-1.055,.282),(1.58,.07,1.65),ink,0)
box((-.34,-.804,.946),(1.57,.536,.119),rubber,.016)
box((-.34,.419,-.028),(1.57,.103,.986),linen,.012)
box((-.34,.36,.409),(1.554,.064,.104),ink,.011)
box((-.34,.346,.112),(.208,.053,.142),trim,.01)
box((-.34,.316,.103),(.164,.01,.069),'e7dec1',.004)

def door(sign, start, end, front):
    x = -.34 + .765*sign
    mid=(start+end)/2
    span=end-start
    # Weather belt, sill, inset door pad and satin latch in its recess.
    box((x,-.635,mid),(.075,.856,span+.012),rubber,.005)
    box((x,-.218,mid),(.101,.049,span+.016),trim,.011)
    box((x,-.194,mid),(.088,.016,span+.014),ink,.004)
    box((x,-.735,mid),(.093,.587,span-.028),ink,.011)
    rail = .88 if front else span
    rail_z = start+rail/2
    box((x,.382,rail_z),(.093,.091,rail+.024),linen,.009)
    box((x,.335,rail_z),(.089,.024,rail+.022),ink,.005)
    depth=min(.93, span-.115)
    cx=x-.044*sign
    z=mid-.05 if front else mid
    box((cx,-.407,z),(.045,.291,depth),fascia,.021)
    box((cx-.018*sign,-.316,z+.18),(.021,.079,.225),ink,.009)
    box((cx-.037*sign,-.321,z+.164),(.029,.023,.15),alloy,.008)
    box((cx-.047*sign,-.505,z),(.13,.093,depth*.82),rubber,.029)
    box((cx-.06*sign,-.456,z+.14),(.053,.012,.14),ink,.004)
    box((cx-.06*sign,-.448,z+.14),(.033,.01,.052),trim,.002)
    box((cx,-.884,z),(.13,.212,depth*.83),rubber,.026)
    box((cx-.02*sign,-.782,z),(.078,.02,depth*.71),ink,.005)

def pillar(sign,z,width):
    x=-.34+.765*sign
    box((x,.062,z),(.083,.668,width+.028),ink,.008)
    box((x-sign*.023,.082,z),(.078,.642,width),linen,.009)

for sign in (-1,1):
    x = -.34 + .765*sign
    door(sign,-.464,.964,True)
    pillar(sign,-.45,.106)
    # A-pillar and seals run up to the header on both sides. Above the
    # diagonal is open sky, so the roof rail must end at the header itself.
    bar((x,-.231,.952),(x-.026*sign,.40,.393),.078,.096,ink,.009)
    bar((x,-.223,.897),(x-.026*sign,.377,.363),.063,.073,linen,.009)
    # Seat-belt anchor, webbing, B-pillar base and overhead grab handle.
    ix=x-sign*.071
    box((ix,.153,-.45),(.031,.099,.082),trim,.01)
    box((ix-sign*.019,.148,-.45),(.014,.036,.069),ink,.003)
    bar((ix-sign*.019,.137,-.45),(ix-sign*.019,-.798,-.423),.024,.047,rubber)
    box((x-sign*.046,-.634,-.449),(.06,.8,.116),rubber,.005)
    box((ix,.35,-.112),(.033,.033,.247),trim,.012)
    for dz in (-.103,.103):
        box((ix+.023*sign,.35,-.112+dz),(.073,.038,.035),trim,.008)

for x in (-.68,0):
    box((x,.333,.308),(.427,.078,.029),linen,.01)
    box((x,.328,.288),(.207,.054,.012),'ada99e',.004)
    # Bucket seats with side bolsters, contrast seam and twin headrest posts.
    box((x,-.803,-.01),(.475,.403,.429),ink,.039)
    box((x,-.636,.045),(.484,.127,.518),rubber,.048)
    box((x,-.566,.067),(.314,.032,.439),fascia,.016)
    box((x,-.373,-.273),(.457,.561,.119),rubber,.042)
    box((x,-.359,-.207),(.319,.476,.043),fascia,.02)
    for side in (-1,1):
        box((x+side*.191,-.404,-.206),(.083,.494,.135),rubber,.038)
        box((x+side*.146,-.361,-.181),(.005,.427,.007),trim,.001)
        box((x+side*.067,-.068,-.284),(.014,.123,.014),alloy,.002)
    box((x,.016,-.284),(.265,.167,.131),rubber,.043)
    box((x,.016,-.221),(.201,.124,.02),fascia,.009)
    box((x,-.334,-.34),(.327,.216,.032),ink,.01)
    box((x,-.226,-.343),(.317,.01,.036),trim,.002)

# Tunnel and handbrake tie the centre stack into the floor.
box((-.34,-.78,.141),(.185,.427,.897),rubber,.025)
box((-.34,-.553,.06),(.136,.043,.485),ink,.014)
bar((-.378,-.552,-.141),(-.378,-.47,.117),.041,.041,trim,.009)
box((-.34,-.503,.381),(.147,.169,.231),fascia,.014)
bar((-.34,-.432,.381),(-.34,-.343,.344),.026,.026,alloy)
box((-.34,-.33,.337),(.061,.072,.068),rubber,.021)

# The same car and van layouts serve live driving and replay.
# The tailgate closes below the rear light. Leave the aperture empty for the
# centre mirror to see the street between the rear pillars and headrests.
for van in (False,True):
    group='cargo' if van else 'bench'
    back=-3.81 if van else -2.012
    span=-.44-back
    mid=(back-.44)/2
    box((-.34,-1.055,mid),(1.58,.07,span+.071),ink,0)
    box((-.34,.419,mid),(1.57,.103,span+.044),linen,.01)
    box((-.34,.347,back),(1.58,.071,.127),trim,.008)
    box((-.34,-.651,back),(1.58,.843,.1),rubber,.012)
    box((-.34,-.224,back),(1.58,.054,.114),trim,.008)
    for sign in (-1,1):
        x=-.34+.765*sign
        pillar(sign,back+.023,.18)
        box((x-sign*.067,.064,back),(.141,.57,.084),ink,.008)
        door(sign,-1.516,-.448,False)
        pillar(sign,-1.488,.114)
        span=-1.50-back
        z=(back-1.50)/2
        box((x,-.637,z),(.081,.877,span+.019),rubber,.008)
        box((x,-.208,z),(.104,.049,span+.036),trim,.011)
        box((x,.365,z),(.092,.092,span+.037),linen,.009)
        if van:
            pillar(sign,-2.647,.092)
            box((x-sign*.063,-.84,-2.734),(.228,.36,.91),fascia,.055)
    if van:
        for i in range(7):
            box((-.34+.146*(i-3),-1.014,mid),(.061,.032,3.19),rubber,.009)
        for z in (-1.44,-2.63):
            box((-.34,.368,z),(1.49,.062,.093),trim,.011)
    else:
        box((-.34,-.694,-1.206),(1.425,.199,.478),rubber,.058)
        box((-.34,-.437,-1.471),(1.401,.506,.132),rubber,.039)
        box((-.34,-.243,-1.752),(1.431,.053,.484),trim,.017)
        for x in (-.744,.064):
            box((x,-.431,-1.407),(.403,.384,.064),fascia,.024)
            box((x,-.117,-1.461),(.267,.161,.118),rubber,.043)
            for side in (-1,1):
                box((x+side*.069,-.185,-1.46),(.014,.092,.014),alloy,.002)

group='cabin'
# Bonnet, scuttle seam and parked wipers
bonnet=box((-.34,-.33,1.40),(1.50,.08,.72),'a62f33',.03)
bonnet.rotation_euler.x=-.17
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
    assert len(vertices) <= 65535, key
    with (out/(key+'.bytes')).open('wb') as file:
        file.write(struct.pack('<II',len(vertices),len(indices)))
        file.writelines(vertices)
        file.write(struct.pack('<%dH'%len(indices),*indices))
    print(key,len(vertices),len(indices)//3)
