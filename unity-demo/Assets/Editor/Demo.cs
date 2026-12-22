using UnityEditor;

public static class Demo
{
    [MenuItem("DriveHK/Build Web")]
    public static void Web()
    {
        PlayerSettings.WebGL.compressionFormat = WebGLCompressionFormat.Disabled;
        var result=BuildPipeline.BuildPlayer(new[]{"Assets/Demo.unity"},"Build/Web",BuildTarget.WebGL,BuildOptions.None);
        if(result.summary.result!=UnityEditor.Build.Reporting.BuildResult.Succeeded)
            throw new System.Exception("Web build failed");
        UnityEngine.Debug.Log("DRIVEHK WEB BUILT");
    }
}
