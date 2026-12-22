using System.IO;
using UnityEngine;
using UnityEngine.Rendering;

public class Junction : MonoBehaviour
{
    Camera lens;
    Transform street;
    GameObject revised, original;
    bool improved = true;
    float forward, steer;
    QueueDrill drill;
    Transform leadCar, leadOriginal;
    int currentStation;

    [UnityEngine.Scripting.Preserve]
    public void Drive()
    {
        if(currentStation!=488) Load(488);
        EndDrive();
        drill=new QueueDrill(leadCar,leadOriginal);
        drill.Render(transform);
    }

    void EndDrive()
    {
        drill?.Restore();
        drill=null;
        forward=steer=0;
    }

    void OnGUI() => drill?.Draw();

    [UnityEngine.Scripting.Preserve]
    public void SelectRoad(int station)
    {
        if(station==488 || station==1567) Load(station);
    }
    [UnityEngine.Scripting.Preserve]
    public void ResetView()
    {
        if(drill!=null) Drive();
        else transform.SetPositionAndRotation(origin,Quaternion.Euler(angles));
    }
    [UnityEngine.Scripting.Preserve]
    public void ToggleAssets()
    {
        improved=!improved;
        revised.SetActive(improved);
        original.SetActive(!improved);
    }
    [UnityEngine.Scripting.Preserve]
    public void Forward(float value) => forward = Mathf.Clamp(value,-1,1);
    [UnityEngine.Scripting.Preserve]
    public void Turn(float value) => steer = Mathf.Clamp(value,-1,1);
    Vector3 origin, angles;

    public void Load(int station)
    {
        EndDrive();
        currentStation=station;
        leadCar=leadOriginal=null;
        if (street) {
            foreach (var part in street.GetComponentsInChildren<MeshFilter>(true)) {
                DestroyImmediate(part.sharedMesh);
                DestroyImmediate(part.GetComponent<Renderer>().sharedMaterial);
            }
            DestroyImmediate(street.gameObject);
        }
        street = new GameObject("Junction").transform;
        revised=new GameObject("Original DriveHK assets");
        original=new GameObject("Imported vehicles");
        revised.transform.SetParent(street);
        original.transform.SetParent(street);
        revised.SetActive(improved);
        original.SetActive(!improved);
        lens = GetComponent<Camera>();
        lens.clearFlags = CameraClearFlags.SolidColor;
        lens.backgroundColor = new Color(.82f,.88f,.94f);
        lens.nearClipPlane = .09f;
        lens.farClipPlane = 495;
        RenderSettings.fog = true;
        RenderSettings.fogColor = lens.backgroundColor;
        RenderSettings.fogMode = FogMode.Exponential;
        RenderSettings.fogDensity = .0038f;
        RenderSettings.ambientMode = AmbientMode.Flat;
        RenderSettings.ambientLight = new Color(.68f,.72f,.79f);
        QualitySettings.shadows = ShadowQuality.All;
        QualitySettings.shadowDistance = 95;
        QualitySettings.shadowCascades = 4;
        var sun = new GameObject("Afternoon").AddComponent<Light>();
        sun.transform.SetParent(street);
        sun.type = LightType.Directional;
        sun.transform.rotation = Quaternion.Euler(71,42,0);
        sun.color = new Color(1,.94f,.83f);
        sun.intensity = .55f;
        sun.shadows = LightShadows.Soft;
        sun.shadowBias = .035f;
        sun.shadowNormalBias = .15f;
        RenderSettings.sun = sun;

        var asset = Resources.Load<TextAsset>("view"+station);
        using var r = new BinaryReader(new MemoryStream(asset.bytes));
        Vector3 Read3() => new Vector3(r.ReadSingle(),r.ReadSingle(),r.ReadSingle());
        origin = Read3();
        angles = Read3()*Mathf.Rad2Deg;
        transform.SetPositionAndRotation(origin,Quaternion.Euler(angles));
        lens.fieldOfView = r.ReadSingle()*Mathf.Rad2Deg;
        var shader = Shader.Find("DriveHK/Street");
        int count = r.ReadInt32();
        for (int i=0;i<count;i++) {
            string atlas = r.ReadString();
            int vertices = r.ReadInt32(), indices = r.ReadInt32();
            var pos = new Vector3[vertices];
            var uv = new Vector2[vertices];
            var tint = new Color[vertices];
            var triangles = new int[indices];
            for(int j=0;j<vertices;j++) pos[j]=Read3();
            for(int j=0;j<vertices;j++) uv[j]=new Vector2(r.ReadSingle(),r.ReadSingle());
            for(int j=0;j<vertices;j++) tint[j]=new Color(r.ReadSingle(),r.ReadSingle(),r.ReadSingle(),r.ReadSingle());
            for(int j=0;j<indices;j++) triangles[j]=r.ReadInt32();
            bool replaced=false;
            if (atlas=="street") {
                replaced=StreetAssets.ReplaceCar(revised.transform,pos,uv);
                if(replaced && station==488) {
                    var model=revised.transform.GetChild(revised.transform.childCount-1);
                    if(Vector3.Distance(model.position,new Vector3(130.2f,8.15f,1347.2f))<2)
                        leadCar=model;
                }
                StreetAssets.Canopy(revised.transform,pos,uv,origin);
            }
            var mesh = new Mesh { indexFormat=IndexFormat.UInt32, vertices=pos, uv=uv, colors=tint, triangles=triangles };
            mesh.RecalculateNormals();
            var part = new GameObject(atlas);
            if(replaced && leadCar && !leadOriginal) leadOriginal=part.transform;
            part.transform.SetParent(replaced?original.transform:street);
            part.AddComponent<MeshFilter>().sharedMesh=mesh;
            var mat = new Material(shader);
            mat.SetTexture("_Atlas", Resources.Load<Texture2D>(atlas));
            mat.SetFloat("_Building",atlas=="street"?0:1);
            foreach(string tex in new[]{"asphalt","tree","blocks","shops","traffic","sides","concrete"})
                mat.SetTexture("_"+tex, Resources.Load<Texture2D>(tex));
            part.AddComponent<MeshRenderer>().sharedMaterial=mat;
        }
        if (r.BaseStream.Position!=r.BaseStream.Length) throw new InvalidDataException();
        Resources.UnloadAsset(asset);
    }

    #if UNITY_WEBGL && !UNITY_EDITOR
    [System.Runtime.InteropServices.DllImport("__Internal")]
    static extern void DriveHKReady();
    #endif
    void Start()
    {
        #if UNITY_WEBGL && !UNITY_EDITOR
        if (LiveRoute.LiveConnected()!=0) {
            enabled=false;
            gameObject.AddComponent<LiveRoute>();
            return;
        }
        #endif
        Load(488);
        #if UNITY_WEBGL && !UNITY_EDITOR
        DriveHKReady();
        #endif
        if (Application.isBatchMode && System.Array.IndexOf(System.Environment.GetCommandLineArgs(), "-testJunctions") >= 0) {
            Load(1567);
            Load(488);
            Debug.Log("Verified both junctions and return to Leighton Road");
            Application.Quit(0);
        }
    }
    void Update()
    {
        if (Input.GetKeyDown(KeyCode.Alpha1)) Load(488);
        if (Input.GetKeyDown(KeyCode.Alpha2)) Load(1567);
        if (Input.GetKeyDown(KeyCode.R)) ResetView();
        if (Input.GetKeyDown(KeyCode.B)) ToggleAssets();
        if (Input.GetKeyDown(KeyCode.Escape)) Application.Quit();
        if(Input.GetKeyDown(KeyCode.T)) Drive();
        float dt = Time.deltaTime;
        if(drill!=null) {
            float pedal=Mathf.Clamp(Input.GetAxisRaw("Vertical")+forward,-1,1);
            float wheel=Mathf.Clamp(Input.GetAxisRaw("Horizontal")+steer,-1,1);
            while(dt>0) {
                float step=Mathf.Min(.01f,dt);
                drill.Step(step,pedal,wheel);
                dt-=step;
            }
            drill.Render(transform);
            return;
        }
        transform.Rotate(0,Mathf.Clamp(Input.GetAxisRaw("Horizontal")+steer,-1,1)*48*dt,0,Space.World);
        var next=transform.position+Vector3.ProjectOnPlane(transform.forward,Vector3.up)*Mathf.Clamp(Input.GetAxisRaw("Vertical")+forward,-1,1)*3*dt;
        transform.position=origin+Vector3.ClampMagnitude(next-origin,12);
    }
}
