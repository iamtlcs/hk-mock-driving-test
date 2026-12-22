#if UNITY_WEBGL && !UNITY_EDITOR
using System.Collections;
using System.Collections.Generic;
using System.Runtime.InteropServices;
using UnityEngine;
using UnityEngine.Rendering;

// One instance per DriveHK session. Scene geometry crosses the boundary once
// on entry to the working set. Subsequent frames carry only cameras and poses.
public class LiveRoute : MonoBehaviour
{
    [DllImport("__Internal")] static extern int LiveRead([Out] float[] data,int capacity);
    [DllImport("__Internal")] static extern void LiveGeometry(int id,[Out] Vector3[] vertices,
        [Out] Vector2[] coords,[Out] Color[] colors,[Out] int[] triangles);
    [DllImport("__Internal")] static extern void LiveImage(int id,[Out] byte[] pixels);
    [DllImport("__Internal")] static extern void LivePresent();

    class Part {
        public Transform pose;
        public Mesh mesh;
        public Material material;
        public Texture2D texture;
        public int seen, revision;
    }
    readonly Dictionary<int,Part> parts=new();
    readonly List<int> remove=new();
    readonly Camera[] views=new Camera[4];
    readonly float[] data=new float[65536];
    Material street;
    int frame;
    bool present;

    readonly Plane[][] planes={new Plane[6],new Plane[6],new Plane[6],new Plane[6]};
    int visibleViews;
    bool Visible(double[] v)
    {
        var center=new Vector3((float)v[0],(float)v[1],(float)v[2]);
        for(int i=0;i<visibleViews;i++){
            bool inside=true;
            foreach(var plane in planes[i]) if(plane.GetDistanceToPoint(center)<-v[3]) {inside=false;break;}
            if(inside)return true;
        }
        return visibleViews==0;
    }
    void Start()
    {
        WebGLInput.captureAllKeyboardInput=false;
        VehiclePhysics.Install(Visible);
        street=new Material(Shader.Find("DriveHK/Street"));
        foreach(string tex in new[]{"asphalt","tree","blocks","shops","traffic","fleet","sides","concrete","stone","grass"})
            street.SetTexture("_"+tex,Resources.Load<Texture2D>(tex));
        RenderSettings.fog=true;
        RenderSettings.fogMode=FogMode.Exponential;
        RenderSettings.fogDensity=.0038f;
        RenderSettings.fogColor=new Color(.82f,.88f,.94f);
        RenderSettings.ambientMode=AmbientMode.Flat;
        RenderSettings.ambientLight=new Color(.68f,.72f,.79f);
        var sun=new GameObject("Sun").AddComponent<Light>();
        sun.type=LightType.Directional;
        sun.transform.rotation=Quaternion.Euler(71,42,0);
        sun.color=new Color(1,.94f,.83f);
        sun.intensity=.55f;
        sun.shadows=LightShadows.Soft;
        sun.shadowBias=.035f;
        sun.shadowNormalBias=.15f;
        QualitySettings.shadowDistance=80;
        QualitySettings.shadowCascades=2;
        for(int i=0;i<4;i++){
            var cam=views[i]=i==0 ? GetComponent<Camera>() : new GameObject("Mirror "+i).AddComponent<Camera>();
            cam.depth=i;
            cam.nearClipPlane=.09f;
            // The skyline beyond the racecourse uses simplified, separately culled meshes.
            cam.farClipPlane=i==0 ? 1050 : 195;
            cam.clearFlags=CameraClearFlags.SolidColor;
            cam.backgroundColor=RenderSettings.fogColor;
            cam.rect=i==0 ? new Rect(0,.2f,1,.8f) : new Rect((i-1)/3f,0,1/3f,.2f);
            cam.enabled=false;
        }
        StartCoroutine(Present());
    }

    IEnumerator Present()
    {
        var end=new WaitForEndOfFrame();
        while(true){
            yield return end;
            if(present) LivePresent();
            present=false;
        }
    }

    Part Create(int id,int n,int k,bool survey)
    {
        var p=new Vector3[n];
        var uv=new Vector2[n];
        var colors=new Color[n];
        var indices=new int[k];
        LiveGeometry(id,p,uv,colors,indices);
        var mesh=new Mesh { indexFormat=IndexFormat.UInt32, vertices=p, uv=uv, colors=colors, triangles=indices };
        mesh.RecalculateNormals();
        mesh.UploadMeshData(true);
        var obj=new GameObject("DriveHK "+id);
        obj.AddComponent<MeshFilter>().sharedMesh=mesh;
        var material=survey ? new Material(street) : street;
        if(survey) material.SetFloat("_Building",1);
        obj.AddComponent<MeshRenderer>().sharedMaterial=material;
        return new Part { pose=obj.transform, mesh=mesh, material=material };
    }

    Texture2D Image(int id,int size)
    {
        var bytes=new byte[size*size*4];
        LiveImage(id,bytes);
        var tex=new Texture2D(size,size,TextureFormat.RGBA32,true);
        tex.SetPixelData(bytes,0);
        tex.Apply(true,true);
        return tex;
    }

    Vector3 Read3(ref int at) => new Vector3(data[at++],data[at++],data[at++]);
    void Update()
    {
        int count=LiveRead(data,data.Length);
        if(count<0){
            foreach(var cam in views) cam.enabled=false;
            return;
        }
        frame++;
        present=false;
        if(frame==1) street.SetTexture("_Atlas",Image(0,2048));
        visibleViews=(int)data[0];
        int at=1;
        for(int i=0;i<4;i++){
            var cam=views[i];
            cam.enabled=i<data[0];
            cam.transform.SetPositionAndRotation(Read3(ref at),Quaternion.Euler(Read3(ref at)*Mathf.Rad2Deg));
            cam.fieldOfView=data[at++]*Mathf.Rad2Deg;
            if(cam.enabled) GeometryUtility.CalculateFrustumPlanes(cam,planes[i]);
        }
        for(int j=0;j<count;j++){
            int id=(int)data[at++], n=(int)data[at++], k=(int)data[at++];
            int size=(int)data[at++], revision=(int)data[at++];
            if(!parts.TryGetValue(id,out var part)) parts.Add(id,part=Create(id,n,k,size>0));
            if(size>0 && part.revision!=revision){
                if(part.texture) Destroy(part.texture);
                part.texture=Image(id,size);
                part.material.SetTexture("_Atlas",part.texture);
                part.revision=revision;
            }
            part.seen=frame;
            part.pose.gameObject.SetActive(true);
            part.pose.SetPositionAndRotation(Read3(ref at),Quaternion.Euler(Read3(ref at)*Mathf.Rad2Deg));
            part.pose.localScale=Read3(ref at);
        }
        present=true;
        remove.Clear();
        foreach(var pair in parts){
            var part=pair.Value;
            if(part.seen==frame) continue;
            part.pose.gameObject.SetActive(false);
            // Keep recently hidden lamps and pedestrian gait frames available.
            if(frame-part.seen<90 && !part.texture) continue;
            remove.Add(pair.Key);
            Destroy(part.mesh);
            if(part.texture) Destroy(part.texture);
            if(part.material!=street) Destroy(part.material);
            Destroy(part.pose.gameObject);
        }
        foreach(int id in remove) parts.Remove(id);
    }
}
#endif
