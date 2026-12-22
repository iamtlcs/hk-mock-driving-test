using UnityEngine;
using UnityEditor;
using UnityEditor.SceneManagement;
using System.IO;

public static class Demo
{
    [MenuItem("DriveHK/Create demo scene")]
    public static void Create()
    {
        var scene=EditorSceneManager.NewScene(NewSceneSetup.EmptyScene,NewSceneMode.Single);
        var go=new GameObject("Driver",typeof(Camera),typeof(Junction));
        go.tag="MainCamera";
        EditorSceneManager.SaveScene(scene,"Assets/Demo.unity");
    }

    [MenuItem("DriveHK/Capture comparison")]
    public static void Capture()
    {
        EditorSceneManager.OpenScene("Assets/Demo.unity");
        var lens=Camera.main;
        var rt=new RenderTexture(1280,720,24){antiAliasing=4};
        lens.targetTexture=rt;
        var image=new Texture2D(1280,720,TextureFormat.RGB24,false);
        foreach(int s in new[]{488,1567}) {
            lens.GetComponent<Junction>().Load(s);
            lens.Render();
            RenderTexture.active=rt;
            image.ReadPixels(new Rect(0,0,1280,720),0,0);
            File.WriteAllBytes("Build-"+s+".png",image.EncodeToPNG());
            RenderTexture.active=null;
        }
        lens.targetTexture=null;
        rt.Release();
        Object.DestroyImmediate(image);
        EditorSceneManager.OpenScene("Assets/Demo.unity");
    }
    public static void Generate() { Create(); Capture(); }
    [MenuItem("DriveHK/Build Windows")]
    public static void Windows()
    {
        PlayerSettings.fullScreenMode=FullScreenMode.Windowed;
        PlayerSettings.defaultScreenWidth=960;
        PlayerSettings.defaultScreenHeight=540;
        var result=BuildPipeline.BuildPlayer(new[]{"Assets/Demo.unity"},"Build/Windows/DriveHK.exe",BuildTarget.StandaloneWindows64,BuildOptions.None);
        if(result.summary.result!=UnityEditor.Build.Reporting.BuildResult.Succeeded) throw new System.Exception("Windows build failed");
    }
    [MenuItem("DriveHK/Build Web")]
    public static void Web()
    {
        PlayerSettings.WebGL.compressionFormat = WebGLCompressionFormat.Disabled;
        var result=BuildPipeline.BuildPlayer(new[]{"Assets/Demo.unity"},"Build/Web",BuildTarget.WebGL,BuildOptions.None);
        if(result.summary.result!=UnityEditor.Build.Reporting.BuildResult.Succeeded) throw new System.Exception("Web build failed");
        File.Copy("Browser/index.html","Build/Web/index.html",true);
    }
}
