using System.Collections.Generic;
using UnityEngine;

// Expand the planting envelopes once as their street cell loads. Trunks,
// branches and crowns share the cell mesh, including in mirrors and shadows.
static class Planting
{
    // Stable variation across cell reloads without changing Unity's random state.
    struct Seed
    {
        uint state;
        public Seed(Vector3 p) {
            state=unchecked((uint)(Mathf.RoundToInt(p.x*100)*73856093 ^ Mathf.RoundToInt(p.z*100)*19349663));
        }
        public float Next() {
            state=unchecked(state*1664525u+1013904223u);
            return (state>>8)*(1f/16777216f);
        }
    }

    static readonly Color[] greens={
        new Color32(83,116,62,255), new Color32(106,132,66,255),
        new Color32(70,108,66,255), new Color32(124,143,78,255),
        new Color32(89,126,58,255), new Color32(78,110,61,255)
    };

    public static void Expand(Mesh mesh, Vector3[] points, Vector2[] uv, Color[] colors, int[] faces)
    {
        if (System.Array.FindIndex(uv, v=>v.x==-30)<0) return;
        var p=new List<Vector3>(points);
        var u=new List<Vector2>(uv);
        var c=new List<Color>(colors);
        var indices=new List<int>(faces.Length);
        var seed=new Seed();
        var up=Vector3.up;
        void Triangle(int a,int b,int d) {
            indices.Add(a);indices.Add(b);indices.Add(d);
        }
        void Join(int a,int b,int count) {
            for(int j=0;j<count;j++) {
                int k=(j+1)%count;
                Triangle(a+j,b+j,a+k);
                Triangle(a+k,b+j,b+k);
            }
        }
        // A bent, tapering stem. Shared rings prevent gaps through the elbow.
        void Stem(Vector3 root,Vector3 elbow,Vector3 tip,float r,float mid,float end,int sides,Color bark) {
            var direction=(tip-root).normalized;
            var right=Vector3.Cross(direction,Mathf.Abs(direction.z)>.9f?Vector3.right:Vector3.forward).normalized;
            var across=Vector3.Cross(right,direction);
            int first=p.Count;
            for(int ring=0;ring<3;ring++) {
                var centre=ring==0?root:ring==1?elbow:tip;
                float radius=ring==0?r:ring==1?mid:end;
                for(int j=0;j<sides;j++) {
                    float a=j*(2*Mathf.PI/sides);
                    var side=right*Mathf.Cos(a)+across*Mathf.Sin(a);
                    p.Add(centre+side*radius*(.91f+.18f*seed.Next()));
                    u.Add(new Vector2(-75,0));
                    c.Add(bark*((j%2==0?.82f:1.06f)*(ring==0?.79f:1)));
                }
            }
            Join(first,first+sides,sides);
            Join(first+sides,first+2*sides,sides);
        }
        // Sloping tiers of leaves. Keep each lobe irregular in plan as well as
        // elevation. The smaller sprays admit more light around the silhouette.
        void Crown(Vector3 pos,float radius,float rise,Color leaf,int sides,bool fringe=false) {
            float phase=seed.Next()*6.28f;
            float offset=seed.Next();
            float squash=.7f+.29f*seed.Next();
            void Leaf(Vector3 v,float light,float cutoff=.29f) {
                var tint=leaf*light;
                tint.a=cutoff;
                p.Add(v);c.Add(tint);u.Add(new Vector2(-74,offset));
            }
            int top=p.Count;
            Leaf(pos+up*(rise*.94f)+Vector3.right*(radius*.17f),1.24f);
            Leaf(pos-up*(rise*.8f),.56f);
            int upper=top+2,lower=upper+sides;
            for(int ring=0;ring<2;ring++) {
                for(int j=0;j<sides;j++) {
                    float a=phase+(j+.35f*ring)*(2*Mathf.PI/sides);
                    var side=new Vector3(Mathf.Cos(a),0,Mathf.Sin(a)*squash);
                    float y=(ring==0?.45f:-.64f)+seed.Next()*.36f;
                    Leaf(pos+side*(radius*(.72f+.28f*seed.Next()))+up*(y*rise),
                        (ring==0?1.01f:.63f)+.26f*seed.Next());
                    int next=(j+1)%sides;
                    if(ring==0) Triangle(top,upper+next,upper+j);
                    else Triangle(top+1,lower+j,lower+next);
                }
            }
            Join(lower,upper,sides);
            if(!fringe) return;
            // Let short, angled fans of leaves extend past the smooth hull.
            // Their alpha threshold rises towards the tips for a ragged edge.
            for(int j=0;j<sides;j++) {
                int a=upper+j,b=lower+j;
                var tip=(p[a]+p[b])*.5f-pos;
                tip.y=0;
                tip=pos+tip.normalized*(radius*1.26f)+up*(rise*(seed.Next()*1.65f-.9f));
                int end=p.Count;
                Leaf(tip,.92f+seed.Next()*.3f,.97f);
                Triangle(a,b,end);
                Triangle(b,lower+(j+1)%sides,end);
            }
        }

        for(int i=0;i<faces.Length;i+=3) {
            int k=faces[i];
            if(uv[k].x!=-30) {
                Triangle(k,faces[i+1],faces[i+2]);
                continue;
            }
            i+=3; // Each envelope occupies exactly two triangles.
            Vector3 origin=(points[k]+points[k+1])*.5f;
            float h=points[k+2].y-origin.y;
            seed=new Seed(origin);
            var leaf=greens[(int)(seed.Next()*greens.Length)];
            var span=points[k+1]-points[k];
            span.y=0;
            float radius=span.magnitude*.5f;
            var axis=span.normalized;
            bool forest=colors[k].r<.5f;
            if(h<3) {
                for(int j=-1;j<=1;j++)
                    Crown(origin+up*h*(j==0?.59f:.42f)+axis*(j*.4f*radius),
                          radius*.6f,h*.41f,leaf,6);
                continue;
            }

            // Broad, high spreading roadside trees, upright oval trees and
            // layered crowns. Each fits within the signal-tested half span.
            float habit=seed.Next();
            bool wide=habit<.4f, upright=habit>.75f;
            radius*=(upright?.71f:wide?1:.89f)*(.86f+.14f*seed.Next());
            var lean=axis*(radius*(seed.Next()-.5f)*.2f);
            var fork=origin+up*h*((wide?.32f:.35f)+seed.Next()*.06f)+lean;
            var centre=origin+up*h*(wide?.81f:.75f)+lean;
            var bark=Color.Lerp(new Color32(91,78,67,255),new Color32(150,135,110,255),seed.Next());
            float width=h*(.015f+.008f*seed.Next());
            var baseJoint=origin+up*(h*.16f)+lean*.22f;
            Stem(origin,baseJoint,fork,width*1.84f,width*1.08f,width*.85f,forest?4:8,bark);
            var bend=Vector3.Lerp(fork,centre,.48f)-lean;
            Stem(Vector3.LerpUnclamped(fork,bend,-.09f),bend,centre,width*.86f,width*.57f,width*.23f,5,bark);
            Crown(centre,radius*.61f,h*(wide?.19f:.25f),leaf,7);

            // Woodland shares the same shading with a simpler branch structure.
            int limbs=forest?3:5+(int)(seed.Next()*2);
            float angle=seed.Next()*360;
            for(int j=0;j<limbs;j++) {
                angle+=137.51f+21*(seed.Next()-.5f);
                var outwards=Quaternion.AngleAxis(angle,up)*axis;
                var across=Vector3.Cross(up,outwards);
                float level=(float)j/limbs;
                float y=(wide?.64f:.56f)+level*(wide?.13f:.24f)+seed.Next()*.055f;
                var tip=origin+up*(y*h)+outwards*(radius*(.39f+.105f*seed.Next()));
                var root=Vector3.Lerp(fork,bend,level*.68f);
                var elbow=Vector3.Lerp(root,tip,.51f)+up*h*(seed.Next()-.54f)*.105f+across*radius*(seed.Next()-.5f)*.34f;
                Stem(root,elbow,tip,width*.65f,width*.39f,width*.12f,forest?3:4,bark);
                var tint=leaf*(.82f+.20f*level+.15f*seed.Next());
                float rise=h*(wide?.116f:.147f);
                Crown(tip,radius*(.39f+.09f*seed.Next()),rise,tint,forest?5:7);
                if(forest) continue;
                // A second fork carries smaller sprays out over the pavement.
                var offshoot=tip+across*radius*.34f-up*rise*.79f;
                Stem(elbow,Vector3.Lerp(elbow,offshoot,.6f)-up*rise*.23f,offshoot,
                     width*.36f,width*.22f,width*.08f,3,bark);
                Crown(offshoot,radius*.29f,rise*.68f,tint*.9f,5,true);
                var rim=tip+outwards*radius*.20f-across*radius*.17f+up*rise*(seed.Next()-.5f);
                Crown(rim,radius*.22f,rise*.68f,tint*1.09f,5,true);
            }
        }
        mesh.SetVertices(p);mesh.SetColors(c);mesh.SetUVs(0,u);mesh.SetTriangles(indices,0);
    }
}
