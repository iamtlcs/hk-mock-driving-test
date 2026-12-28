#if UNITY_WEBGL && !UNITY_EDITOR
using System.Collections;
using System.Collections.Generic;
using System.Runtime.InteropServices;
using UnityEngine;
using UnityEngine.Rendering;

// One survey per Unity instance. Only the chassis and live actors cross the
// browser boundary each frame. The same clock drives playback and live views.
public class LiveRoute : MonoBehaviour
{
    [DllImport("__Internal")] static extern int LiveRead([Out] float[] data,int capacity);
    [DllImport("__Internal")] static extern void LiveImage(int id,[Out] byte[] pixels);
    [DllImport("__Internal")] static extern void LivePresent();

    RouteSurvey survey;
    readonly List<MeshFilter> actors=new();
    readonly Camera[] views=new Camera[5];
    readonly float[] data=new float[65536];
    Material street;
    DriverRig driver;
    bool present;

    readonly Plane[][] planes={new Plane[6],new Plane[6],new Plane[6],new Plane[6],new Plane[6]};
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
        street=new Material(Shader.Find("Hodgson/Street"));
        foreach(string tex in new[]{"asphalt","concrete","stone","grass","foliage"})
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
        for(int i=0;i<views.Length;i++){
            var cam=views[i]=i==0 ? GetComponent<Camera>() : new GameObject("Mirror "+i).AddComponent<Camera>();
            cam.depth=i==0?4:i;
            if(i>0) cam.cullingMask &= ~(1<<MountedMirrors.Layer);
            cam.nearClipPlane=.09f;
            // The skyline beyond the racecourse uses simplified, separately culled meshes.
            cam.farClipPlane=i==0 ? 1050 : 195;
            cam.clearFlags=CameraClearFlags.SolidColor;
            cam.backgroundColor=RenderSettings.fogColor;
            cam.rect=i==0 ? new Rect(0,.2f,1,.8f) : i==4 ? new Rect(0,0,1/3f,.2f) : new Rect(0,0,1,1);
            cam.enabled=false;
        }
        driver=new DriverRig(views);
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

    // Reuse the renderer in each active slot even as a walker changes pose.
    void DrawActor(int index,float time,ref int at)
    {
        int model=(int)data[at++], dimensions=(int)data[at++];
        var position=Read3(ref at);
        var orientation=Quaternion.Euler(Read3(ref at)*Mathf.Rad2Deg);
        float speed=data[at++];
        if(index==actors.Count) {
            var obj=new GameObject("Street actor");
            actors.Add(obj.AddComponent<MeshFilter>());
            obj.AddComponent<MeshRenderer>().sharedMaterial=street;
        }
        var filter=actors[index];
        var mesh=StreetActors.Pose(model,dimensions,time,speed,out float scale);
        if(filter.sharedMesh!=mesh) filter.sharedMesh=mesh;
        filter.transform.SetPositionAndRotation(position,orientation);
        filter.transform.localScale=Vector3.one*scale;
        if(!filter.gameObject.activeSelf) filter.gameObject.SetActive(true);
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
        present=false;
        if(survey==null) {
            street.SetTexture("_Atlas",Image(0,2048));
            survey=new RouteSurvey(street);
        }
        visibleViews=(int)data[0];
        int at=1;
        driver.Draw(data,ref at);
        bool yard=data[at++]>0;
        float radius=data[at++];
        survey.Draw(driver.Center,driver.Van,yard,radius,driver.Time);
        for(int i=0;i<views.Length;i++){
            var cam=views[i];
            cam.enabled=i<data[0];
            if(cam.enabled) GeometryUtility.CalculateFrustumPlanes(cam,planes[i]);
        }
        for(int j=0;j<count;j++) DrawActor(j,driver.Time,ref at);
        for(int j=count;j<actors.Count;j++) actors[j].gameObject.SetActive(false);
        present=true;
    }
}
#endif
