using System.Collections.Generic;
using UnityEngine;

// Expand grouped HK1980 footprint edges on upload. Each cell produces one mesh,
// including all its street-level details, without per-window objects or textures.
public sealed class CityBlock
{
    readonly List<Vector3> vertices = new();
    readonly List<Vector2> uv = new();
    readonly List<Color> colors = new();
    readonly List<int> triangles = new();
    static readonly Color Trim = new Color32(128,126,121,255);
    static readonly Color Glass = new Color32(41,64,78,255);
    // Mineral render, granite, terracotta and bronze. Keep adjoining faces
    // on one material family while retaining the measured daylight tint.
    static readonly Color32[] Render = {
        new(226,221,200,255), new(213,158,127,255), new(179,196,187,255),
        new(231,198,160,255), new(165,154,151,255), new(224,215,198,255)
    };
    static readonly Color32[] Frames = {
        new(67,82,88,255), new(106,74,56,255), new(64,95,92,255),
        new(109,87,72,255), new(58,61,69,255), new(117,111,98,255)
    };
    // Fascia colours follow the lettering atlas in scene.ts (cells 9–16).
    static readonly Color32[] Fascia = {
        new(145,45,46,255), new(24,79,80,255), new(243,178,32,255), new(174,49,42,255),
        new(251,222,193,255), new(39,114,124,255), new(157,48,64,255), new(29,64,86,255)
    };

    public static void Build(Mesh mesh)
    {
        Vector3[] p = mesh.vertices;
        Vector2[] codes = mesh.uv;
        Color[] survey = mesh.colors;
        CityBlock block = new();
        for (int i = 0; i < p.Length; i += 4)
            block.Wall(p[i], p[i+1], p[i+2].y, p[i+3],
                Mathf.RoundToInt(-codes[i].x), Mathf.RoundToInt(codes[i+1].y),
                survey[i], Mathf.RoundToInt(survey[i+2].a),
                Mathf.RoundToInt(codes[i].y), codes[i+2].y,
                Mathf.RoundToInt(codes[i+3].y),survey[i+1],
                Mathf.RoundToInt(codes[i+1].x),Mathf.RoundToInt(codes[i+2].x),
                Mathf.RoundToInt(codes[i+3].x),survey[i+2],survey[i+3]);
        mesh.Clear();
        mesh.SetVertices(block.vertices);
        mesh.SetUVs(0, block.uv);
        mesh.SetColors(block.colors);
        mesh.SetTriangles(block.triangles, 0);
    }

    void Quad(Vector3 a, Vector3 b, Vector3 c, Vector3 d, Color tint,
              int material = 65, int columns = 1, int floors = 1)
    {
        int start = vertices.Count;
        vertices.Add(a); vertices.Add(b); vertices.Add(c); vertices.Add(d);
        uv.Add(new(-material,0)); uv.Add(new(-material,columns));
        uv.Add(new(-material,columns)); uv.Add(new(-material,0));
        tint.a = 0; colors.Add(tint); colors.Add(tint);
        tint.a = floors; colors.Add(tint); colors.Add(tint);
        triangles.Add(start); triangles.Add(start+1); triangles.Add(start+2);
        if (c == d) return;
        triangles.Add(start); triangles.Add(start+2); triangles.Add(start+3);
    }

    void Wall(Vector3 p, Vector3 q, float roof, Vector3 center, int style, int detail,
              Color finish, int label, int measuredColumns, float storey,
              int treatment, Color shadow, int frontage, int strips, int openings,
              Color band, Color frame)
    {
        Vector3 right = q - p;
        right.y = 0;
        float span = right.magnitude;
        if (span < .05f) return;
        right /= span;
        // The government exterior rings run clockwise on the east/north grid.
        Vector3 outward = new(-right.z, 0, right.x);
        Vector3 up = Vector3.up;
        Vector3 origin = new(p.x, 0, p.z);
        Vector3 end = origin + right * span;
        Quad(origin + up*roof, end + up*roof, center, center, Trim);
        // Detail 1 begins at the roof of a lower, co-planar podium.
        float baseY = detail == 1 ? p.y : Mathf.Min(p.y, q.y) - 1.6f;
        if (baseY >= roof) return;
        // The common roof centre supplies a stable key across a whole
        // footprint, including separately measured returns around a corner.
        int family = Mathf.Abs(Mathf.RoundToInt(center.x*7.3f+center.z*5.8f))%Render.Length;
        finish = Color.Lerp(finish, Render[family], treatment > 0 ? .34f : .56f);
        // Fit the conspicuous buildings using their survey roof centres.
        // At the Caroline Hill fork dark curtain wall faces pale stone bands.
        // On Sing Woo the school and older flats have shallow casements.
        bool At(float x,float z) => Mathf.Abs(center.x-x)<.15f && Mathf.Abs(center.z-z)<.15f;
        bool school = At(414.49f,155.82f);
        bool apartments = At(92,526.88f) || At(82.32f,522.72f) ||
            At(278.11f,331.49f) || At(96.33f,1399.86f);
        bool glazedCorner = At(153.5f,1394.9f) || At(68,1354.6f);
        bool horizontal = At(118.2f,1385.7f) || At(116.8f,1389.4f);
        bool garden = At(412.45f,277.22f) || At(443.98f,306.1f);
        if (school || apartments) {
            finish = school ? (Color)new Color32(232,171,159,255) :
                Color.Lerp(finish,new Color32(238,211,185,255),.57f);
            treatment = 3;
        } else if (glazedCorner) {
            finish = new Color32(66,86,101,255);
            style = 3;
            treatment = 4;
        } else if (horizontal) {
            finish = new Color32(222,216,206,255);
        } else if (garden) {
            finish = new Color32(167,147,126,255);
            treatment = 2;
        }
        Color stone = Color.Lerp(finish,Frames[family],.34f);
        Color metal = Color.Lerp(Frames[family],treatment>0 ? shadow : Glass,.45f);
        bool near = detail >= 3 && span >= 2.4f;
        // Keep a flush base on steep or narrow streets where projecting
        // fittings would enter the road. Stacked towers start above it.
        float podium = detail == 1 ? baseY :
            Mathf.Min(roof, Mathf.Max(p.y,q.y) + (near ? 3.8f : 2.95f));
        int floors = Mathf.RoundToInt((roof-podium)/(storey >= 2.75f ? storey : 3.2f));
        int bays = Mathf.Max(1, Mathf.RoundToInt(span/(style == 3 ? 2 : 3.25f)));
        if (measuredColumns > 0) bays = measuredColumns;
        // Narrow reveals, balcony ribbons, casements and vertical fins
        // follow the contrast and periodicity of each surveyed edge.
        int upper = treatment > 0 ? 4+treatment : style;
        if (treatment == 4 && style != 3 && family%2 == 1) upper=4;
        if (treatment == 0 && style == 2 && family == 4) upper=5;
        if (horizontal) upper = 71;
        if (roof > podium)
            Quad(origin + up*podium, end + up*podium, end + up*roof, origin + up*roof,
                 finish, floors > 0 && span > 1.5f ? upper : 65, bays, floors);
        if (!near) {
            if (podium > baseY)
                Quad(origin+up*baseY,end+up*baseY,end+up*podium,origin+up*podium,stone,69,bays);
            return;
        }

        // Give the window surrounds real depth. Four open-backed faces form
        // each projecting sill, jamb or canopy against the envelope.
        void TrimBox(float x, float y, float w, float h, float depth, Color color)
        {
            Vector3 a = origin + right*x + up*y;
            Vector3 b = a + right*w, top = up*h, front = outward*depth;
            Quad(a+front, b+front, b+front+top, a+front+top, color);
            Quad(a, a+front, a+front+top, a+top, color*.82f);
            Quad(b+front, b, b+top, b+front+top, color*.82f);
            Quad(a+top, a+front+top, b+front+top, b+top, color);
            Quad(a, b, b+front, a+front, color*.68f);
        }
        float width = span/bays;
        Color cream = new Color32(251,225,174,255);
        // Secondary streets get a continuous ground storey and silhouette
        // details without the close-up door hardware on the driving route.
        bool secondary = detail == 5;
        bool profiled = frontage > 0 && !school && !garden;
        bool retail = profiled && frontage >= 2;
        bool bright = frontage == 3;
        if (profiled) {
            // Keep the local sign colour while lifting shadows in the old photos.
            if (!bright) band = Color.Lerp(band,retail ? (Color)Fascia[family] : stone,.18f);
            frame = Color.Lerp(frame, stone, .34f);
        }
        if (secondary) {
            TrimBox(0, roof-.23f, span, .24f, .19f, stone);
            // Balcony edges, sunshades and deep window spines affect how the
            // next block reads in a side street, especially at grazing angles.
            if (treatment == 2) {
                for (int j=1; j<=Mathf.Min(5,floors); j++) {
                    float level=podium+(roof-podium)*j/floors;
                    TrimBox(0,level-.17f,span,.17f,.52f,stone);
                }
            } else if (floors>2 && span>5 && (upper==7 || upper==8 || upper==3)) {
                int piers=Mathf.Clamp(bays/3,1,4);
                for (int k=0;k<piers;k++)
                    TrimBox((k+.5f)*span/piers-.1f,podium,.2f,roof-podium,.29f,stone);
            }
        }
        if (profiled || secondary) {
            // The archive records dark openings in up to 16 strips across
            // each lower wall. Fit the pattern to this building's own width.
            int count=Mathf.Clamp(Mathf.RoundToInt(span/2.95f),1,16);
            float step=span/count;
            float signHeight=retail ? .74f : .36f;
            Color surround=profiled ? frame : stone;
            Color trim=profiled ? band : metal;
            float rail=podium-signHeight-.22f;
            Quad(origin+up*baseY,end+up*baseY,end+up*podium,origin+up*podium,surround,69,count);
            TrimBox(0,rail,span,signHeight,.18f,trim);
            TrimBox(0,podium-.22f,span,.22f,retail ? .69f : .36f,stone);
            TrimBox(0,rail-.06f,span,.06f,.26f,retail ? cream : metal);
            int door=count/2;
            for(int j=0;j<count;j++) {
                float x=j*step;
                float sill=Mathf.Lerp(p.y,q.y,(j+.5f)/count)+.17f;
                bool open=profiled ? (openings & (1 << (j*strips/count)))!=0 : j%3!=0;
                bool entry=j==door;
                float pier=retail ? .115f : .21f;
                TrimBox(x,baseY,pier,rail-baseY,.2f,stone);
                float bottom=entry ? sill-.08f : sill+(retail ? .29f : .58f);
                if(rail-bottom<.48f)continue;
                float glassWidth=step-pier;
                Vector3 a=origin+right*(x+pier)+up*bottom+outward*.04f;
                Vector3 b=a+right*glassWidth, h=up*(rail-bottom-.06f);
                int surface=entry ? 68 : open ? (retail ? 72 : 67) : retail ? 73 : 69;
                Color pane = surface==72 ? Color.Lerp(metal,trim,(j%4)*.17f) : metal;
                Quad(a,b,b+h,a+h,open || entry ? pane : surround,surface);
                if (!open && !entry && !retail) continue;
                TrimBox(x+pier,bottom-.11f,glassWidth,.11f,.17f,surround);
                if(entry || open) {
                    TrimBox(x+pier+glassWidth*.5f,bottom,.055f,rail-bottom,.12f,metal);
                    if(!secondary)TrimBox(x+pier,rail-.42f,glassWidth,.054f,.14f,stone);
                }
                if (entry && !secondary) {
                    for(int side=-1;side<=1;side+=2)
                        TrimBox(x+pier+glassWidth*.5f+.14f*side,bottom+.7f,.04f,.53f,.15f,cream);
                    TrimBox(x+pier,rail-.13f,glassWidth,.12f,.77f,trim);
                    Vector3 light=a+up*(rail-bottom-.14f)+outward*.48f+right*.15f;
                    Vector3 tip=light+right*(glassWidth-.3f);
                    Quad(light,tip,tip+outward*.11f,light+outward*.11f,cream,35);
                }
                if (retail && open && !entry && !secondary && family%3!=1) {
                    // Angled fabric hood above the lit display and its valance.
                    Vector3 start=origin+right*(x+pier)+up*rail+outward*.22f;
                    Vector3 drop=outward*.55f-up*.26f;
                    Vector3 across=right*glassWidth;
                    Quad(start,start+across,start+across+drop,start+drop,trim);
                    TrimBox(x+pier,rail-.4f,glassWidth,.14f,.77f,trim);
                    TrimBox(x+pier,rail-.42f,glassWidth,.03f,.78f,cream);
                }
            }
            if (retail && count>=2 && !secondary) {
                // A double-sided projecting light box at the shop entrance.
                float x=door*step;
                TrimBox(x,rail-.31f,.15f,1.1f,.84f,metal);
                TrimBox(x-.012f,rail-.25f,.174f,.98f,.78f,trim);
                int bars=2+family%3;
                for(int k=0;k<bars;k++)
                    TrimBox(x-.024f,rail-.12f+k*.73f/bars,.198f,.115f,k%2==0 ? .62f : .43f,cream);
            }
            if (secondary) return;
        } else {
            bool shops = detail == 4 && label >= 9 && label <= 16;
            Color accent = shops ? Fascia[label-9] : finish;
            // Keep a clear fitting plane behind the independent shop furniture.
            // Lobby glazing, recessed stone bays and bronze grilles vary between
            // buildings. The separate entrance pane remains clear at the door.
            int lobby = shops ? 67 : upper==3 || upper==8 ? 68 : family%3+67;
            if (school || garden) lobby=69;
            Quad(origin + up*baseY, end + up*baseY, end + up*podium, origin + up*podium,
                 lobby==69 ? stone : metal, lobby, bays);
            TrimBox(0, podium-.26f, span, .26f, shops ? .85f : .35f, shops ? finish : stone);
            if (!shops && span > 3.5f)
                TrimBox(0,podium-.32f,span,.062f,.37f,metal);
            if (shops) {
                // Only surveyed retail faces receive a sign. Atlas cells contain
                // lettering; the fascia, canopy, frames and doors are geometry.
                TrimBox(0, podium-1.12f, span, .86f, .23f, accent);
                TrimBox(0, podium-1.16f, span, .055f, .29f, cream);
                float w = Mathf.Min(3.15f, span-.28f);
                Vector3 a = origin + right*((span+w)*.5f) + up*(podium-1.08f) + outward*.26f;
                Vector3 b = a-right*w, top = up*.78f;
                int first = uv.Count;
                Quad(a,b,b+top,a+top,Color.white);
                float u = label%4*.25f+.002f, v = label/4*.125f+.002f;
                uv[first] = new(u,v+.121f);
                uv[first+1] = new(u+.246f,v+.121f);
                uv[first+2] = new(u+.246f,v);
                uv[first+3] = new(u,v);
            }
            for (int j=0; j<bays; j++) {
                float x = j*width;
                float sill = Mathf.Lerp(p.y,q.y,(j+.5f)/bays)+.28f;
                bool entry = j == bays/2 && width > 1.35f;
                float plinth = !shops && !entry && lobby != 68 ? .48f : 0;
                TrimBox(x, baseY, width, sill-baseY-(entry ? .2f : 0)+plinth, .08f, stone);
                TrimBox(x, baseY, !shops && lobby==69 ? .32f : .19f,
                        podium-baseY, .16f, shops ? finish : stone);
                if (entry) {
                    TrimBox(x, sill+2.18f, width, .12f, .14f, Trim);
                    TrimBox(x+width*.5f, sill-.2f, .065f, 2.38f, .09f, Trim);
                    for (int side=-1; side<=1; side+=2)
                        TrimBox(x+width*.5f+side*.15f, sill+.61f, .036f, .44f, .11f,
                                new Color32(201,177,133,255));
                    if (!shops) {
                        Vector3 a = origin+right*(x+.19f)+up*(sill-.18f)+outward*.025f;
                        Vector3 b = a+right*(width-.19f);
                        Quad(a,b,b+up*2.36f,a+up*2.36f,metal,68);
                        TrimBox(x,sill+2.32f,width,.18f,.79f,stone);
                        TrimBox(x,sill+2.47f,width,.054f,.80f,metal);
                        // Shallow illuminated soffit, entirely above head height.
                        Vector3 c = a+up*2.49f+outward*.4f;
                        Vector3 d = c+right*(width-.24f);
                        Quad(c,d,d+outward*.11f,c+outward*.11f,cream,35);
                    }
                }
                else if (shops && width > 1.25f) {
                    float left = x+.22f, display = width-.26f;
                    TrimBox(left, sill, display, .32f, .12f, accent);
                    if (label == 9 || label == 12 || label == 13) {
                        // Restaurant windows have a striped valance and menu case.
                        for (int stripe=0; stripe<7; stripe++)
                            TrimBox(left+display*stripe/7, podium-1.4f, display/7, .24f, .57f,
                                stripe%2==0 ? accent : cream);
                        if (j == bays/2-1) {
                            float menu = left+display-.73f;
                            TrimBox(menu, sill+.57f, .65f, .98f, .095f, Trim);
                            TrimBox(menu+.04f, sill+.61f, .57f, .90f, .11f, cream);
                            for (int row=0; row<5; row++)
                                TrimBox(menu+.1f, sill+.76f+row*.14f, .40f, .043f, .13f, Glass);
                        } else {
                            TrimBox(left, sill+.56f, display, .043f, .085f, cream);
                            TrimBox(left+display*.5f, sill, .055f, podium-1.4f-sill, .07f, Trim);
                        }
                    } else {
                        // Shallow display shelves behind a light metal frame.
                        for (int row=0; row<3; row++) {
                            float shelf = sill+.36f+row*.42f;
                            TrimBox(left, shelf, display, .055f, .15f, Trim);
                            for (int item=0; item<5; item++) {
                                int variant = (row*7+item+j+label)%3;
                                TrimBox(left+(item+.12f)*display/5, shelf+.055f, display*.15f,
                                    .18f+variant*.054f, .083f, variant==0 ? cream : variant==1 ? finish : accent);
                            }
                        }
                        TrimBox(left+display*.5f, sill, .05f, podium-1.16f-sill, .17f, Trim);
                    }
                } else if (sill+plinth < podium-.3f && lobby!=69)
                    TrimBox(x+width*.5f, sill+plinth, .055f, podium-.3f-sill-plinth, .06f, metal);
            }
        }
        if (floors == 0) return;
        float pitch = (roof-podium)/floors;
        Color lintel = Color.Lerp(finish,Color.white,.23f);
        TrimBox(0,roof-.24f,span,.26f,.25f,lintel);
        // Project the nearest floors as geometry. Keep distant repeats
        // in the shader rather than creating entire stacks of railings.
        for (int j=0; j<Mathf.Min(floors,4); j++) {
            float y = podium+j*pitch;
            if (treatment == 2) {
                TrimBox(0,y,span,.15f,.81f,lintel);
                Vector3 a = origin + up*(y+.15f) + outward*.74f;
                Vector3 b = a + right*span;
                Quad(a,b,b+up*.78f,a+up*.78f,garden ? stone : metal,garden ? 65 : 70,bays);
                if (garden) {
                    TrimBox(.18f,y+.81f,span-.36f,.28f,.61f,new Color32(75,98,65,255));
                    for (int k=1; k<bays; k+=2)
                        TrimBox(k*width,y+.15f,.29f,pitch-.15f,.76f,stone);
                }
                TrimBox(0,y+.93f,span,.055f,.78f,metal);
            } else if (j>0) {
                TrimBox(0,y,span,.14f,treatment == 1 ? .12f : .32f,lintel);
            }
            if (upper == 7 && width > 1.42f && j < 3) {
                // A pair of vented window units on older high-contrast
                // blocks. Their positions are illustrative.
                for (int k=j%2; k<bays && k<5; k+=3) {
                    float x = width*(k+.18f);
                    TrimBox(x,y+.16f,.81f,.48f,.49f,lintel);
                    if (apartments || school) {
                        TrimBox(x-.045f,y+.1f,.91f,.06f,.53f,metal);
                        TrimBox(x+.86f,y+.26f,.055f,.73f,.16f,stone);
                    }
                    Vector3 a = origin+up*(y+.22f)+right*(x+.07f)+outward*.5f;
                    Vector3 b = a+right*.48f;
                    Quad(a,b,b+up*.36f,a+up*.36f,metal,66);
                }
            }
        }
        if (horizontal) {
            for(int j=0; j<Mathf.Min(floors,8); j++)
                TrimBox(0,podium+j*pitch,span,pitch*.43f,.19f,lintel);
        }
        if (upper == 8 || upper == 3)
            for (int j=0; j<bays; j++) {
                bool pier = j%3==0;
                TrimBox(j*width,podium,pier ? .21f : .087f,roof-podium,pier ? .34f : .14f,
                        pier ? lintel : metal);
            }
        else if (!school && (upper==4 || upper==5 || upper==7) && width>1.8f && floors>=2) {
            // Cantilevered bay stack with angled cheeks and a flush sill.
            // Share a single quad for all storeys down the projecting face.
            int stack = upper==7 && bays>=3 ? 2 : bays > 3 ? bays/3 : 0;
            float w = width*.72f;
            Vector3 a = origin+right*(width*(stack+.14f))+up*podium;
            Vector3 b = a+right*w, h=up*(roof-podium);
            Vector3 c = a+outward*.45f+right*.14f, d=b+outward*.45f-right*.14f;
            Quad(a,c,c+h,a+h,stone);
            Quad(c,d,d+h,c+h,lintel,upper,1,floors);
            Quad(d,b,b+h,d+h,stone);
            Quad(a,b,d,c,stone);
            Quad(a+h,b+h,d+h,c+h,lintel);
            for(int j=1;j<Mathf.Min(floors,4);j++)
                TrimBox(width*(stack+.14f),podium+j*pitch,w,.13f,.51f,lintel);
        }
        if (treatment > 0 && span > 4) {
            float pipe = span-.17f;
            TrimBox(pipe,podium,.085f,roof-podium,.16f,metal);
            TrimBox(pipe-.025f,podium,.033f,roof-podium,.18f,lintel);
        }
    }
}
