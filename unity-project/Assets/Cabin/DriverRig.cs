using System.IO;
using UnityEngine;
using UnityEngine.Rendering;

// A rigid right-hand-drive cabin, with a separately suspended eye and independent mirrors.
sealed class DriverRig
{
    const int CabinLayer = 29;
    readonly Transform cabin, wheel, tach, speedometer;
    readonly Material material = new Material(Shader.Find("Hodgson/Interior"));
    readonly Camera[] views;
    readonly Transform[] hands = new Transform[2], sleeves = new Transform[2];
    float previousTime = -1, previousSpeed, dive, lean;

    public Vector3 Center { get; private set; }
    public bool Van { get; private set; }
    public float Time { get; private set; }

    public DriverRig(Camera[] views)
    {
        this.views = views;
        for (int i=1; i<views.Length; ++i) views[i].cullingMask &= ~(1<<CabinLayer);
        cabin = Part(Load("cabin"),null,Vector3.zero);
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
        float aspect=d[at++];
        var chassis=Quaternion.Euler(-Mathf.Atan(grade)*Mathf.Rad2Deg,heading*Mathf.Rad2Deg,Mathf.Atan(cross)*Mathf.Rad2Deg);
        var eye=center+Vector3.up*height+chassis*new Vector3(.34f,0,van?1.42f:.26f);
        var cam=views[0];
        cabin.gameObject.SetActive(!overhead && !preview);
        cabin.SetPositionAndRotation(eye,chassis);
        cabin.localScale=van ? new Vector3(1.15f,1.04f,1.03f) : Vector3.one;
        Steer(steer);
        tach.localRotation=Quaternion.AngleAxis(128-256*Mathf.Clamp01(rpm/(van?5000:8000)),Vector3.forward);
        speedometer.localRotation=Quaternion.AngleAxis(128-256*Mathf.Clamp01(kmh/180),Vector3.forward);

        // Pitch under braking and lean through corners. Reset on replay seeks.
        float dt=time-previousTime;
        float speed=(reverse?-kmh:kmh)/3.6f;
        if (previousTime<0 || dt<0 || dt>.4f || reduced) dive=lean=0;
        else if (dt>0) {
            float response=1-Mathf.Exp(-7*dt);
            dive=Mathf.Lerp(dive,Mathf.Clamp((previousSpeed-speed)/dt,-5,7)*.105f,response);
            lean=Mathf.Lerp(lean,Mathf.Clamp(steer*speed*speed*.021f,-.85f,.85f),response);
        }
        previousTime=time;
        previousSpeed=speed;
        // Road ripple is spatial. No idle shaking, frame-rate clock or gameplay displacement.
        float amplitude = reduced ? 0 : Mathf.SmoothStep(0,1,kmh/30);
        float ripple=amplitude*(Mathf.Sin(center.x*2.1f+center.z*1.6f)+.45f*Mathf.Sin(center.z*3.7f-center.x*3));
        float tilt = preview ? 2.75f : 6.8f;
        var head = Quaternion.Euler(tilt-up*Mathf.Rad2Deg+dive+ripple*.09f,look*Mathf.Rad2Deg,lean);
        cam.transform.SetPositionAndRotation(eye+chassis*new Vector3(0,ripple*.004f,-.18f*Mathf.Max(0,up)),chassis*head);
        cam.ResetProjectionMatrix();
        cam.fieldOfView=Mathf.Clamp((preview?1.5f:1.85f)/aspect,preview?.82f:1.04f,1.47f)*Mathf.Rad2Deg;
        if (!preview && !overhead) {
            // An asymmetric windscreen leaves room for the passenger-side console.
            // Preserve vehicle heading and taper the offset when looking sideways.
            var projection = cam.projectionMatrix;
            projection.m02=-.144f*Mathf.Clamp01(1-Mathf.Abs(look)/1.4f);
            cam.projectionMatrix=projection;
        }
        if (overhead) {
            var yaw=Quaternion.Euler(0,heading*Mathf.Rad2Deg,0);
            cam.transform.SetPositionAndRotation(center+Vector3.up*27+yaw*Vector3.forward*(preview?10:0),
                yaw*Quaternion.Euler(90,0,0));
            cam.fieldOfView=1.25f*Mathf.Rad2Deg;
        }
        for (int i=1;i<4;i++) {
            bool parking=i==3 && reverse;
            var mount=i==3 ? new Vector3(0,0,-length/2) : new Vector3(i==1?-width/2:width/2,0,.6f);
            var rotation=Quaternion.Euler(parking?21.2f:5.44f,180+(i==1?10.31f:i==2?-10.31f:0),0);
            views[i].transform.SetPositionAndRotation(center+Vector3.up*(parking?1.35f:height)+chassis*mount,chassis*rotation);
            views[i].fieldOfView=(parking?.98f:.53f)*Mathf.Rad2Deg;
        }
    }
}
