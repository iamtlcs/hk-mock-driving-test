using System.Collections.Generic;
using UnityEngine;
using UnityEngine.Rendering;

// Original procedural assets. Each vehicle or tree uses one draw mesh.
public sealed class StreetAssets
{
    readonly List<Vector3> points=new();
    readonly List<int> indices=new();
    readonly List<Color> colors=new();
    static Color Paint(uint hex,float gloss=.35f) =>
        new Color((hex>>16)/255f,((hex>>8)&255)/255f,(hex&255)/255f,gloss);
    void Face(Vector3 a,Vector3 b,Vector3 c,Vector3 d,Color paint)
    {
        int k=points.Count;
        points.Add(a); points.Add(b); points.Add(c); points.Add(d);
        for(int i=0;i<4;i++) colors.Add(paint);
        indices.Add(k); indices.Add(k+1); indices.Add(k+2);
        indices.Add(k); indices.Add(k+2); indices.Add(k+3);
    }
    void Join(Vector3[] a,Vector3[] b,Color c)
    {
        for(int i=0;i<a.Length;i++) {
            int j=(i+1)%a.Length;
            Face(a[i],a[j],b[j],b[i],c);
        }
    }
    void Tube(Vector3 a,Vector3 b,float r,float end,Color color,int sides=10) {
        var axis=(b-a).normalized;
        var x=Vector3.Cross(axis,Mathf.Abs(axis.y)<.9f?Vector3.up:Vector3.right).normalized;
        var y=Vector3.Cross(axis,x);
        Vector3 Radius(int j) {
            float t=2*Mathf.PI*j/sides;
            return Mathf.Cos(t)*x+Mathf.Sin(t)*y;
        }
        for(int i=0;i<sides;i++){
            var u=Radius(i); var v=Radius(i+1);
            Face(a+r*u,a+r*v,b+end*v,b+end*u,color);
            Face(b,b+end*u,b+end*v,b,color);
        }
    }
    void Place(Transform parent,string name,Vector3 position,Quaternion turn) {
        var obj=new GameObject(name);
        obj.transform.SetParent(parent);
        obj.transform.SetPositionAndRotation(position,turn);
        var mesh=new Mesh {indexFormat=IndexFormat.UInt32};
        mesh.SetVertices(points); mesh.SetColors(colors); mesh.SetTriangles(indices,0);
        mesh.RecalculateNormals();
        obj.AddComponent<MeshFilter>().sharedMesh=mesh;
        obj.AddComponent<MeshRenderer>().sharedMaterial=new Material(Shader.Find("DriveHK/Coachwork"));
    }

    public static bool ReplaceCar(Transform parent,Vector3[] p,Vector2[] uv) {
        // The first four vertices are the footprint shadow, ordered rear to front.
        if(p.Length<4 || uv[0].x!=-33)return false;
        float length=(p[2]-p[1]).magnitude/1.23f;
        if(length<3.95f || length>4.55f)return false;
        var car=new StreetAssets();
        car.Saloon(length>4.2f);
        var center=(p[0]+p[1]+p[2]+p[3])*.25f;
        car.Place(parent,"Saloon",center-Vector3.up*.017f,Quaternion.LookRotation(p[2]-p[1],Vector3.Cross(p[2]-p[1],p[1]-p[0])));
        return true;
    }
    void Saloon(bool taxi) {
        Color body=Paint(taxi?0xb91e25u:0xe9e9e3u,.81f), trim=Paint(0x14171d),
            chrome=Paint(0xbac2c7,.97f),glass=Paint(0x152532,.92f);
        float scale=taxi?1.12f:1;
        Vector3[] Ring(float y,float width,float back,float front,float corner=.13f){
            back*=scale; front*=scale;
            return new Vector3[]{new(-width+corner,y,back),new(width-corner,y,back),
                new(width,y,back+corner),new(width,y,front-corner),new(width-corner,y,front),
                new(-width+corner,y,front),new(-width,y,front-corner),new(-width,y,back+corner)};
        }
        var a=Ring(.15f,.79f,-1.94f,1.95f);
        void Layer(Vector3[] b,Color c){Join(a,b,c);a=b;}
        Layer(Ring(.24f,.84f,-2,2),trim);
        Layer(Ring(.43f,.88f,-2.01f,2),body);
        Layer(Ring(.48f,.87f,-2,1.98f),body);
        Layer(Ring(.5f,.87f,-2,1.98f),chrome);
        Layer(Ring(.77f,.86f,-1.98f,1.94f),body);
        Layer(Ring(.87f,.84f,-1.93f,1.86f),body);
        Layer(Ring(.93f,.81f,-1.55f,1.18f),body);
        Layer(Ring(.96f,.8f,-1.52f,1.15f),trim);
        Layer(Ring(1.21f,.745f,-1.19f,.82f),glass);
        Layer(Ring(1.36f,.692f,-.94f,.57f),glass);
        Layer(Ring(1.385f,.676f,-.87f,.49f),glass);
        Layer(Ring(1.42f,.66f,-.84f,.46f),trim);
        Layer(Ring(1.465f,.55f,-.69f,.32f),taxi?chrome:body);
        Layer(Ring(1.48f,.01f,-.2f,-.17f,.003f),taxi?chrome:body);
        void Panel(float x,float y,float z,float w,float h,Color color) {
            Face(new(x-w,y-h,z),new(x-w,y+h,z),new(x+w,y+h,z),new(x+w,y-h,z),color);
        }
        Panel(0,.62f,-2*scale,.264f,.077f,trim);
        Panel(0,.62f,-2.003f*scale,.25f,.064f,Paint(0xffbe20));
        Panel(0,.65f,2*scale,.38f,.11f,trim);
        Panel(0,.38f,2.01f*scale,.25f,.06f,Paint(0xffffff));
        if(taxi) {
            a=Ring(1.475f,.25f,-.22f,-.05f,.02f);
            Layer(Ring(1.49f,.24f,-.21f,-.07f,.02f),trim);
            Layer(Ring(1.62f,.2f,-.19f,-.09f,.02f),Paint(0xfff4dd));
            Panel(0,1.62f,-.17f,.2f,.008f,chrome);
            // Four block letters on the roof light.
            string[] letters={"111101101111101","010101010010101","010111101010101","010101101010101","010101101101111"};
            for(int row=0;row<5;row++)
                for(int col=0;col<15;col++)if(letters[row][col]=='1')
                    Panel((col-7)*.019f,1.558f+(.02f*(2-row)),-.064f,.0096f,.0101f,trim);
        }
        // Rear window trim, demister, bumper insert and high-mounted brake light.
        Panel(0,.855f,-1.945f*scale,.64f,.009f,trim);
        Panel(0,.39f,-2.009f*scale,.716f,.012f,trim);
        Panel(0,.81f,-1.976f*scale,.06f,.018f,chrome);
        Panel(0,.989f,-1.49f*scale,.16f,.014f,Paint(0xb41116));
        for(int j=0;j<7;j++){
            float t=j/7f;
            Panel(0,1.01f+t*.295f,(-1.46f+.432f*t)*scale,.565f,.0015f,Paint(0x314353));
        }
        foreach(int s in new[]{-1,1}){
            Panel(s*.55f,.7f,-2.008f*scale,.18f,.087f,Paint(0x750914,.74f));
            Panel(s*.55f,.735f,-2.012f*scale,.164f,.023f,Paint(0xff3730));
            Panel(s*.5f,.66f,-2.012f*scale,.103f,.013f,chrome);
            Panel(s*.56f,.72f,1.99f*scale,.166f,.076f,Paint(0xe9f6ff,.96f));
            Tube(new(.8f*s,.94f,-.13f),new(.68f*s,1.405f,-.13f),.043f,.04f,trim);
            Tube(new(.8f*s,.94f,-1.39f*scale),new(.68f*s,1.4f,-.74f*scale),.09f,.051f,body);
            Tube(new(.8f*s,.94f,1.02f*scale),new(.68f*s,1.4f,.36f*scale),.042f,.029f,body);
            Tube(new(.79f*s,.998f,.81f),new(1*s,1.04f,.8f),.045f,.077f,body);
            Tube(new(.86f*s,.81f,-1.8f*scale),new(.86f*s,.81f,1.72f*scale),.009f,.009f,chrome);
            foreach(float z in new[]{-.13f,-.98f,.88f}){
                Tube(new(.855f*s,.82f,z),new(.886f*s,.43f,z),.005f,.005f,trim,4);
                Tube(new(.886f*s,.43f,z),new(.843f*s,.25f,z),.005f,.005f,trim,4);
                if(z<0)Tube(new(.878f*s,.76f,z+.05f),new(.878f*s,.76f,z+.22f),.017f,.017f,chrome);
            }
            foreach(float z in new[]{-1.25f,1.27f}){
                Vector3 axle=new(0,.32f,z*scale),outward=Vector3.right*s;
                for(int j=0;j<16;j++){
                    Vector3 Arc(int k) => axle+.888f*outward+Quaternion.AngleAxis(k*11.25f,Vector3.right)*Vector3.forward*.349f;
                    Tube(Arc(j),Arc(j+1),.018f,.018f,trim,5);
                }
                Tube(axle+.68f*outward,axle+.9f*outward,.326f,.326f,Paint(0x14161a),28);
                Tube(axle+.9f*outward,axle+.91f*outward,.224f,.207f,chrome,24);
                Tube(axle+.91f*outward,axle+.914f*outward,.18f,.18f,trim,24);
                var hub=axle+.92f*outward;
                for(int j=0;j<8;j++)Tube(hub,hub+Quaternion.AngleAxis(j*45,Vector3.right)*Vector3.up*.19f,.024f,.016f,chrome,5);
            }
        }
    }

    public static void Canopy(Transform parent,Vector3[] p,Vector2[] uv,Vector3 eye) {
        for(int i=0;i+7<p.Length;i++){
            if(uv[i].x!=-30 || uv[i+4].x!=-30)continue;
            var root=(p[i]+p[i+1])*.5f;
            float h=p[i+2].y-root.y;
            i+=7;
            if(h<4 || Vector3.Distance(root,eye)>40)continue;
            var tree=new StreetAssets();
            tree.Grow(h,new System.Random((int)(root.x*133+root.z*17)));
            tree.Place(parent,"Canopy",root,Quaternion.identity);
        }
    }
    void Grow(float h,System.Random rng){
        float Rand()=> (float)rng.NextDouble();
        var bark=Paint(0x514134);
        var fork=Vector3.up*h*.39f;
        Tube(Vector3.zero,fork,h*.024f,h*.017f,bark);
        for(int j=0;j<16;j++){
            float t=j*2.4f;
            var tip=new Vector3(Mathf.Cos(t)*.31f,.48f+.36f*Rand(),Mathf.Sin(t)*.31f)*h;
            var joint=Vector3.Lerp(fork,tip,.52f)+new Vector3(Rand()-.5f,Rand()-.5f,Rand()-.5f)*h*.1f;
            Tube(fork,joint,h*.006f,h*.004f,bark,6);
            Tube(joint,tip,h*.004f,h*.001f,bark,6);
            for(int k=0;k<220;k++){
                var leaf=tip+new Vector3(Rand()-.5f,Rand()-.5f,Rand()-.5f)*h*.21f;
                var u=Quaternion.Euler(Rand()*90,t*57,0)*Vector3.forward*h*.009f;
                var v=Vector3.Cross(u,Vector3.up)*.47f;
                Face(leaf-u,leaf+v,leaf+u,leaf-v,Color.Lerp(Paint(0x17391e),Paint(0x859d45),Rand()));
            }
        }
    }
}
