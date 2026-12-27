using System.IO;
using UnityEngine;
using UnityEngine.Rendering;

// A rigid right-hand-drive cabin, with a separately suspended eye and independent mirrors.
sealed class DriverRig
{
    const int CabinLayer = 29;
    readonly Transform cabin, wheel, tach, speedometer;
    Transform rear;
    readonly Material material = new Material(Shader.Find("Hodgson/Interior"));
    readonly Camera[] views;
    readonly Transform[] hands = new Transform[2], sleeves = new Transform[2];
    float previousTime = -1, previousSpeed, previousHeading;
    float roadGrade, roadCross, dive, lean, heave;
    float gradeRate, crossRate, diveRate, leanRate, heaveRate;

    public Vector3 Center { get; private set; }
    public bool Van { get; private set; }
    public float Time { get; private set; }

    public DriverRig(Camera[] views)
    {
        this.views = views;
        cabin = Part(Load("cabin"),null,Vector3.zero);
        MountedMirrors.Install(cabin,views);
        wheel = Part(Load("wheel"),cabin,new Vector3(0,-.315f,.49f));
        var grip=Load("grip");
        var sleeve=Load("sleeve");
        for(int i=0;i<2;i++) {
            hands[i]=Part(grip,cabin,Vector3.zero);
            hands[i].localScale=new Vector3(i==0?-1:1,1,1);
            sleeves[i]=Part(sleeve,cabin,Vector3.zero);
        }
        var needle = Load("needle");
        tach = Part(needle,cabin,new Vector3(-.076f,-.23f,.615f));
        speedometer = Part(needle,cabin,new Vector3(.076f,-.23f,.615f));
    }

    // See scripts/cabin.py. All meshes share a single vertex-colour material.
    static Mesh Load(string name)
    {
        var asset = Resources.Load<TextAsset>(name);
        using var reader = new BinaryReader(new MemoryStream(asset.bytes));
        int n = reader.ReadInt32();
        var indices = new int[reader.ReadInt32()];
        var points = new Vector3[n];
        var normals = new Vector3[n];
        var colors = new Color32[n];
        for (int i=0; i<n; ++i) {
            points[i] = new Vector3(reader.ReadSingle(),reader.ReadSingle(),reader.ReadSingle());
            normals[i] = new Vector3(reader.ReadSingle(),reader.ReadSingle(),reader.ReadSingle());
            colors[i] = new Color32(reader.ReadByte(),reader.ReadByte(),reader.ReadByte(),255);
        }
        for (int i=0;i<indices.Length;++i) indices[i]=reader.ReadUInt16();
        var mesh = new Mesh { name=name, vertices=points, normals=normals, colors32=colors, triangles=indices };
        mesh.UploadMeshData(true);
        Resources.UnloadAsset(asset);
        return mesh;
    }

    Transform Part(Mesh mesh,Transform parent,Vector3 position)
    {
        var obj = new GameObject(mesh.name) { layer=CabinLayer };
        obj.transform.SetParent(parent,false);
        obj.transform.localPosition=position;
        obj.AddComponent<MeshFilter>().sharedMesh=mesh;
        var renderer = obj.AddComponent<MeshRenderer>();
        renderer.sharedMaterial=material;
        renderer.shadowCastingMode=ShadowCastingMode.Off;
        return obj.transform;
    }

    void Steer(float steer)
    {
        var tilt=Quaternion.Euler(16,0,0);
        wheel.localRotation=tilt*Quaternion.AngleAxis(-steer*405,Vector3.forward);
        // Hands follow small corrections and feed the rim through the palms at lock.
        float turn=-52*(float)System.Math.Tanh(steer*7.8f);
        for(int i=0;i<2;i++) {
            int side=i==0?-1:1;
            var grip=tilt*Quaternion.AngleAxis(turn+side*7,Vector3.forward);
            var hand=hands[i];
            hand.localRotation=grip;
            hand.localPosition=wheel.localPosition+grip*new Vector3(side*.173f,0,0);
            Vector3 wrist=hand.localPosition+grip*new Vector3(side*.03f,-.055f,-.036f);
            sleeves[i].localPosition=wrist;
            sleeves[i].localRotation=Quaternion.FromToRotation(Vector3.up,new Vector3(side*.25f,-.57f,.10f)-wrist);
        }
    }

    // Input order matches the drive header in scene.ts. Angles from the survey are radians.
    public void Draw(float[] d,ref int at)
    {
        var center = new Vector3(d[at++],d[at++],d[at++]);
        float heading=d[at++], grade=d[at++], cross=d[at++];
        float length=d[at++], width=d[at++], height=d[at++];
        bool van=d[at++]>0, overhead=d[at++]>0, preview=d[at++]>0, reverse=d[at++]>0;
        float look=d[at++], up=d[at++], steer=d[at++], kmh=d[at++], rpm=d[at++], time=d[at++];
        Center=center; Van=van; Time=time;
        bool reduced=d[at++]>0;
        float aspect=d[at++], zoom=d[at++];
        // Filter the axle samples for display only. Use simulation time so a
        // paused frame holds its pose and a replay seek starts at rest.
        float dt=time-previousTime;
        float speed=(reverse?-kmh:kmh)/3.6f;
        if (previousTime<0 || dt<0 || dt>.4f || reduced || preview || overhead) {
            roadGrade=grade;
            roadCross=cross;
            dive=lean=heave=0;
            gradeRate=crossRate=diveRate=leanRate=heaveRate=0;
        } else if (dt>0) {
            roadGrade=Mathf.SmoothDamp(roadGrade,grade,ref gradeRate,.18f,Mathf.Infinity,dt);
            roadCross=Mathf.SmoothDamp(roadCross,cross,ref crossRate,.24f,Mathf.Infinity,dt);
            // Respond to actual acceleration and turn rate, not tapped steering inputs.
            float braking=(previousSpeed-speed)/dt;
            float yawRate=Mathf.DeltaAngle(previousHeading,heading*Mathf.Rad2Deg)*Mathf.Deg2Rad/dt;
            dive=Mathf.SmoothDamp(dive,Mathf.Clamp(braking*.055f,-.25f,.36f),ref diveRate,.30f,Mathf.Infinity,dt);
            lean=Mathf.SmoothDamp(lean,Mathf.Clamp(speed*yawRate*.095f,-.42f,.42f),ref leanRate,.34f,Mathf.Infinity,dt);
            // Long, irregular undulations fixed to the road replace rapid
            // sine waves. The suspended eye moves at most 2 mm vertically.
            float surface=Mathf.PerlinNoise(center.x*.13f,center.z*.13f);
            heave=Mathf.SmoothDamp(heave,Mathf.Clamp01(surface)-.5f,ref heaveRate,.18f,Mathf.Infinity,dt);
        }
        previousTime=time;
        previousSpeed=speed;
        previousHeading=heading*Mathf.Rad2Deg;
        var chassis=Quaternion.Euler(-Mathf.Atan(roadGrade)*Mathf.Rad2Deg,heading*Mathf.Rad2Deg,Mathf.Atan(roadCross)*Mathf.Rad2Deg);
        var eye=center+Vector3.up*height+chassis*new Vector3(.34f,0,van?1.42f:.26f);
        var cam=views[0];
        // Vehicle class is fixed for a session. Load only its rear module.
        if (!rear) rear=Part(Load(van?"cargo":"bench"),cabin,Vector3.zero);
        cabin.gameObject.SetActive(!overhead && !preview);
        cabin.SetPositionAndRotation(eye,chassis);
        cabin.localScale=van ? new Vector3(1.15f,1.04f,1.03f) : Vector3.one;
        Steer(steer);
        tach.localRotation=Quaternion.AngleAxis(128-256*Mathf.Clamp01(rpm/(van?5000:8000)),Vector3.forward);
        speedometer.localRotation=Quaternion.AngleAxis(128-256*Mathf.Clamp01(kmh/180),Vector3.forward);

        float ripple=heave*Mathf.SmoothStep(0,1,kmh/30);
        float tilt = preview ? 2.75f : .45f;
        var head = Quaternion.Euler(tilt-up*Mathf.Rad2Deg+dive+ripple*.025f,look*Mathf.Rad2Deg,lean);
        // Raise the eye without lifting the car. Lean forward during a
        // shoulder check to look past the seat, not through its headrest.
        float shoulder=Mathf.SmoothStep(0,.135f,Mathf.InverseLerp(.68f,1.9f,Mathf.Abs(look)));
        float lift=preview?0:.085f;
        var headOffset=new Vector3(0,lift+ripple*.004f,shoulder-.09f*Mathf.Max(0,up));
        cam.transform.SetPositionAndRotation(eye+chassis*headOffset,chassis*head);
        cam.ResetProjectionMatrix();
        cam.fieldOfView=Mathf.Clamp((preview?1.5f:1.85f)/aspect,preview?.82f:1.04f,1.47f)*Mathf.Rad2Deg;
        if (!preview && !overhead) {
            // An asymmetric windscreen leaves room for the passenger-side console.
            // Preserve vehicle heading and taper the offset when looking sideways.
            float focus=Mathf.Clamp01((zoom-1)/.32f);
            cam.fieldOfView=2*Mathf.Atan(Mathf.Tan(cam.fieldOfView*Mathf.Deg2Rad/2)/Mathf.Max(zoom,1))*Mathf.Rad2Deg;
            var projection = cam.projectionMatrix;
            projection.m02=-.144f*(1-focus)*Mathf.Clamp01(1-Mathf.Abs(look)/1.4f);
            cam.projectionMatrix=projection;
        }
        if (overhead) {
            var yaw=Quaternion.Euler(0,heading*Mathf.Rad2Deg,0);
            cam.transform.SetPositionAndRotation(center+Vector3.up*27+yaw*Vector3.forward*(preview?10:0),
                yaw*Quaternion.Euler(90,0,0));
            cam.fieldOfView=1.25f*Mathf.Rad2Deg;
        }
        // Fixed rearward lenses stay independent of the driver's head turn.
        for(int side=-1;side<=1;side+=2) {
            var wing=views[side<0?1:2];
            float x=side*(width/2+.105f);
            var mount=new Vector3(x,-.095f,van?2.06f:.91f);
            // The inner 4 degrees include the near flank; the outer edge
            // reaches 42 degrees towards the adjacent lane.
            Mirror(wing,center+Vector3.up*height+chassis*mount,chassis,
                -side*19f,4.5f,46f,1.75f);
        }
        if(reverse) {
            var bumper=new Vector3(0,1.35f-height,-length/2-.04f);
            Mirror(views[4],center+Vector3.up*height+chassis*bumper,chassis,
                0,21.2f,88f,1.9f);
        }
        // Frame the actual tailgate aperture. In the long van, move
        // the virtual lens aft so the tall bay doesn't mask the road.
        float rearPlane=van?-3.81f:-2.012f;
        var rearLens=cabin.TransformPoint(-.34f,.161f,rearPlane+1.97f);
        Mirror(views[3],rearLens,chassis,0,3.3f,43f,3.35f);
    }

    static void Mirror(Camera camera,Vector3 mount,Quaternion chassis,
        float outward,float pitch,float horizontal,float aspect)
    {
        camera.transform.SetPositionAndRotation(mount,chassis*Quaternion.Euler(pitch,180+outward,0));
        camera.aspect=aspect;
        camera.fieldOfView=Camera.HorizontalToVerticalFieldOfView(horizontal,aspect);
    }
}
