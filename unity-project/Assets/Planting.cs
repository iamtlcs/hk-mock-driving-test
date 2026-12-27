using System.Collections.Generic;
using UnityEngine;

// Each planting envelope (material 30) describes the span and height of one
// canopy. Expand into its street cell on upload, never into per-tree draw calls.
static class Planting
{
    public static void Expand(Mesh mesh, Vector3[] points, Vector2[] uv, Color[] colors, int[] faces)
    {
        if (System.Array.FindIndex(uv, v=>v.x==-30)<0) return;
        var p=new List<Vector3>(points);
        var u=new List<Vector2>(uv);
        var c=new List<Color>(colors);
        var indices=new List<int>(faces.Length);
        void Add(Vector3 v, Color tint) {
            p.Add(v); c.Add(tint); u.Add(new Vector2(-65,0));
        }
        void Crown(Vector3 pos,float radius,float rise,Color tint,Vector3 axis) {
            int start=p.Count;
            Add(pos+Vector3.up*rise,tint*1.23f);
            Add(pos-Vector3.up*rise,tint*.53f);
            for(int j=0;j<7;j++) {
                var side=Quaternion.AngleAxis(j*360f/7,Vector3.up)*axis;
                float variation=(j%3-1)*.13f;
                Add(pos+side*(radius*(.93f+variation))+Vector3.up*((.37f+variation)*rise),tint*1.10f);
                Add(pos+side*(radius*(.91f-variation))-Vector3.up*((.46f+variation)*rise),tint*.78f);
                int a=start+2+j*2,b=start+2+((j+1)%7)*2;
                indices.Add(start);indices.Add(a);indices.Add(b);
                indices.Add(a);indices.Add(a+1);indices.Add(b);
                indices.Add(b);indices.Add(a+1);indices.Add(b+1);
                indices.Add(start+1);indices.Add(b+1);indices.Add(a+1);
            }
        }
        for(int i=0;i<faces.Length;i+=3) {
            int k=faces[i];
            if(uv[k].x!=-30) {
                indices.Add(k);indices.Add(faces[i+1]);indices.Add(faces[i+2]);
                continue;
            }
            i+=3; // envelope has two triangles
            Vector3 origin=(points[k]+points[k+1])*.5f;
            float h=points[k+2].y-origin.y;
            var edge=points[k+1]-points[k];
            float radius=edge.magnitude*.46f;
            Vector3 axis=edge.normalized;
            bool bush=h<3;
            var leaf=Color.Lerp(new Color32(39,88,75,255),new Color32(154,162,70,255),
                Mathf.PerlinNoise(origin.x*.43f,origin.z*.43f));
            if(!bush) {
                int start=p.Count;
                for(int j=0;j<5;j++) {
                    var side=Quaternion.AngleAxis(j*72,Vector3.up)*axis;
                    Add(origin+side*h*.03f,new Color32(84,72,65,255));
                    Add(origin+side*h*.017f+Vector3.up*h*.74f,new Color32(115,95,75,255));
                    int a=start+j*2,b=start+(j+1)%5*2;
                    indices.Add(a);indices.Add(a+1);indices.Add(b);
                    indices.Add(a+1);indices.Add(b+1);indices.Add(b);
                }
            }
            Crown(origin+Vector3.up*h*(bush?.47f:.72f),radius*.8f,h*(bush?.59f:.28f),leaf,axis);
            if (bush) continue;
            for(int j=0;j<3;j++) {
                var side=Quaternion.AngleAxis(j*120,Vector3.up)*axis;
                Crown(origin+Vector3.up*h*(.54f+.056f*j)+side*radius*.46f,
                      radius*.55f,h*.215f,leaf*(.79f+.09f*j),side);
            }
        }
        mesh.SetVertices(p);mesh.SetColors(c);mesh.SetUVs(0,u);mesh.SetTriangles(indices,0);
    }
}
