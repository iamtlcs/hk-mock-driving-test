using System.Collections.Generic;
using UnityEngine;
using UnityEngine.Rendering;

// Each mount, shell, gasket and lens shares one draw call. All coordinates
// are in cabin metres relative to the driver's seat, as in scripts/cabin.py.
static class MountedMirrors
{
    public const int Layer = 28;
    public static void Install(Transform cabin, Camera[] cameras)
    {
        Fit(cabin,cameras[1],new Vector3(-1.305f,-.024f,.545f),-1);
        Fit(cabin,cameras[2],new Vector3(.625f,-.024f,.545f),1);
        Fit(cabin,cameras[3],new Vector3(-.192f,.274f,.609f),0);
    }

    static void Fit(Transform cabin, Camera camera, Vector3 center, int side)
    {
        bool rear=side==0;
        var target=new RenderTexture(rear?512:320,rear?152:184,24) {
            name=camera.name, wrapMode=TextureWrapMode.Clamp, filterMode=FilterMode.Bilinear
        };
        camera.targetTexture=target;
        var points=new List<Vector3>();
        var uv=new List<Vector2>();
        var colors=new List<Color32>();
        var indices=new List<int>();
        float w=rear?.274f:.251f, h=w/(rear?3.35f:1.75f);
        var rotation=Quaternion.LookRotation(center-Vector3.up*.085f);
        const int steps=6, count=4*steps;
        void Strip(int start,int n)
        {
            for(int i=0;i<n;i++) {
                int a=start+i,b=start+(i+1)%n;
                indices.AddRange(new[]{a,b,a+n,a+n,b,b+n});
            }
        }
        void Ring(float margin,float z,byte shade)
        {
            float radius=(rear?.015f:.033f)+margin;
            for(int corner=0;corner<4;corner++) {
                for(int i=0;i<steps;i++) {
                    float t=(corner+(float)i/(steps-1))*Mathf.PI/2;
                    float x=(corner==0 || corner==3?1:-1)*(w/2+margin-radius)+radius*Mathf.Cos(t);
                    float y=(corner<2?1:-1)*(h/2+margin-radius)+radius*Mathf.Sin(t);
                    points.Add(center+rotation*new Vector3(x,y,z));
                    // One horizontal reflection, including in exported replays.
                    uv.Add(new Vector2(.5f-x/w,.5f+y/h));
                    colors.Add(new Color32(shade,(byte)(shade+4),(byte)(shade+10),shade==0?(byte)0:(byte)255));
                }
            }
            if(points.Count>count) Strip(points.Count-2*count,count);
        }
        Ring(0,0,0);
        for(int i=2;i<count;i++) indices.AddRange(new[]{0,i-1,i});
        Ring(.0008f,0,16);
        Ring(.003f,-.004f,64);
        Ring(.009f,-.005f,25);
        Ring(rear?.012f:.018f,.002f,43);
        Ring(.008f,rear?.035f:.06f,21);
        int last=points.Count-count;
        for(int i=2;i<count;i++) indices.AddRange(new[]{last,last+i-1,last+i});

        // A short stalk rises from each door sill. The rear glass hangs
        // from the windscreen header just clear of the sun visors.
        Vector3 basePoint=rear?new Vector3(-.192f,.375f,.446f):new Vector3(-.34f+.765f*side,-.218f,.585f);
        Vector3 elbow=center+rotation*new Vector3(-side*.054f,rear?.087f:-.112f,.034f);
        Vector3 tip=center+rotation*new Vector3(-side*.054f,rear?.038f:-.071f,.028f);
        int start=points.Count;
        var axis=Quaternion.LookRotation(tip-basePoint,Vector3.forward);
        foreach(var end in new[]{basePoint,elbow,tip}) {
            for(int i=0;i<8;i++) {
                float t=i*Mathf.PI/4;
                float radius=rear?.012f:.023f;
                points.Add(end+axis*new Vector3(Mathf.Cos(t)*radius,Mathf.Sin(t)*radius*1.2f,0));
                uv.Add(Vector2.zero);
                byte shade=(byte)(32+12*Mathf.Sin(t));
                colors.Add(new Color32(shade,(byte)(shade+4),(byte)(shade+9),255));
            }
        }
        Strip(start,8);
        Strip(start+8,8);
        var obj=new GameObject(camera.name) {layer=Layer};
        obj.transform.SetParent(cabin,false);
        var mesh=new Mesh {vertices=points.ToArray(), uv=uv.ToArray(), colors32=colors.ToArray(), triangles=indices.ToArray()};
        mesh.UploadMeshData(true);
        obj.AddComponent<MeshFilter>().sharedMesh=mesh;
        var renderer=obj.AddComponent<MeshRenderer>();
        renderer.shadowCastingMode=ShadowCastingMode.Off;
        renderer.sharedMaterial=new Material(Shader.Find("Hodgson/Mirror")) {mainTexture=target};
    }
}
