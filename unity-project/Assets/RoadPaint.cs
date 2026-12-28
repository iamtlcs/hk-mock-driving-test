using System.Collections.Generic;
using UnityEngine;

// Each surveyed strip has two cross-sections draped on the road. Cut dashed
// paint in local metres, keeping the original phase through bends and tile edges.
static class RoadPaint
{
    public static void Build(Mesh mesh, Vector3[] points, Vector2[] styles, Color[] colors)
    {
        var vertices=new List<Vector3>();
        var tints=new List<Color>();
        var coords=new List<Vector2>();
        var triangles=new List<int>();
        for(int i=0;i<points.Length;i+=4) {
            float on=styles[i].x, period=styles[i].y;
            float length=styles[i+1].x, phase=styles[i+1].y;
            if(length<=0) continue;
            var color=colors[i];
            color.a=1;
            void Stroke(float a,float b) {
                if(b-a<.001f) return;
                int at=vertices.Count;
                vertices.Add(Vector3.Lerp(points[i],points[i+3],a/length));
                vertices.Add(Vector3.Lerp(points[i+1],points[i+2],a/length));
                vertices.Add(Vector3.Lerp(points[i+1],points[i+2],b/length));
                vertices.Add(Vector3.Lerp(points[i],points[i+3],b/length));
                for(int j=0;j<4;j++){
                    tints.Add(color);
                    coords.Add(new Vector2(-60,0));
                }
                triangles.Add(at); triangles.Add(at+1); triangles.Add(at+2);
                triangles.Add(at); triangles.Add(at+2); triangles.Add(at+3);
            }
            if(period<=0) Stroke(0,length);
            else for(float s=-phase;s<length;s+=period)
                Stroke(Mathf.Max(0,s),Mathf.Min(length,s+on));
        }
        mesh.SetVertices(vertices);
        mesh.SetUVs(0,coords);
        mesh.SetColors(tints);
        mesh.SetTriangles(triangles,0);
    }
}
