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
                Mathf.RoundToInt(codes[i+3].y),survey[i+1]);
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
              int treatment, Color shadow)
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
        float baseY = Mathf.Min(p.y, q.y) - 1.6f;
        if (baseY >= roof) return;
        bool near = detail >= 3 && span >= 2.4f;
        float podium = near ? Mathf.Min(roof, Mathf.Max(p.y,q.y)+3.8f) : baseY;
        int floors = Mathf.RoundToInt((roof-podium)/(storey >= 2.75f ? storey : 3.2f));
        int bays = Mathf.Max(1, Mathf.RoundToInt(span/(style == 3 ? 2 : 3.25f)));
        if (measuredColumns > 0) bays = measuredColumns;
        // Narrow reveals, balcony ribbons, casements and vertical fins
        // follow the contrast and periodicity of each surveyed edge.
        int upper = treatment > 0 ? 4+treatment : style;
        if (roof > podium)
            Quad(origin + up*podium, end + up*podium, end + up*roof, origin + up*roof,
                 finish, floors > 0 && span > 1.5f ? upper : 65, bays, floors);
        if (!near) return;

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
        bool shops = detail == 4 && label >= 9 && label <= 16;
        Color accent = shops ? Fascia[label-9] : finish;
        Color cream = new Color32(251,225,174,255);
        Quad(origin + up*baseY, end + up*baseY, end + up*podium, origin + up*podium, Glass, 34);
        TrimBox(0, podium-.26f, span, .26f, shops ? .85f : .35f, finish);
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
        float width = span/bays;
        for (int j=0; j<bays; j++) {
            float x = j*width;
            float sill = Mathf.Lerp(p.y,q.y,(j+.5f)/bays)+.28f;
            bool entry = j == bays/2 && width > 1.35f;
            TrimBox(x, baseY, width, sill-baseY-(entry ? .2f : 0), .08f, Trim);
            TrimBox(x, baseY, .19f, podium-baseY, .16f, finish);
            if (entry) {
                TrimBox(x, sill+2.18f, width, .12f, .14f, Trim);
                TrimBox(x+width*.5f, sill-.2f, .065f, 2.38f, .09f, Trim);
                for (int side=-1; side<=1; side+=2)
                    TrimBox(x+width*.5f+side*.15f, sill+.61f, .036f, .44f, .11f,
                            new Color32(201,177,133,255));
                if (!shops)
                    TrimBox(x, sill+2.32f, width, .18f, .79f, finish);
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
            } else if (sill < podium-.3f)
                TrimBox(x+width*.5f, sill, .055f, podium-.3f-sill, .06f, Trim);
        }
        if (floors == 0) return;
        float pitch = (roof-podium)/floors;
        Color lintel = Color.Lerp(finish,Color.white,.23f);
        Color metal = treatment > 0 ? Color.Lerp(shadow,Glass,.44f) : Glass;
        TrimBox(0,roof-.24f,span,.26f,.25f,lintel);
        // Project the nearest floors as geometry. Keep distant repeats
        // in the shader rather than creating entire stacks of railings.
        for (int j=0; j<Mathf.Min(floors,4); j++) {
            float y = podium+j*pitch;
            if (treatment == 2) {
                TrimBox(0,y,span,.15f,.81f,lintel);
                Vector3 a = origin + up*(y+.15f) + outward*.74f;
                Vector3 b = a + right*span;
                Quad(a,b,b+up*.78f,a+up*.78f,metal,34);
                TrimBox(0,y+.93f,span,.055f,.78f,metal);
            } else if (j>0) {
                TrimBox(0,y,span,.14f,treatment == 1 ? .12f : .32f,lintel);
            }
            if (treatment == 3 && width > 1.42f && j < 3) {
                // A pair of vented window units on older high-contrast
                // blocks. Their positions are illustrative.
                for (int k=j%2; k<bays && k<5; k+=3) {
                    float x = width*(k+.18f);
                    TrimBox(x,y+.16f,.81f,.48f,.49f,lintel);
                    Vector3 a = origin+up*(y+.22f)+right*(x+.07f)+outward*.5f;
                    Vector3 b = a+right*.48f;
                    Quad(a,b,b+up*.36f,a+up*.36f,metal,66);
                }
            }
        }
        if (treatment == 4 || style == 3)
            for (int j=0; j<bays; j++)
                TrimBox(j*width, podium, .105f, roof-podium, .18f, lintel);
        if (treatment > 0 && span > 4) {
            float pipe = span-.17f;
            TrimBox(pipe,podium,.085f,roof-podium,.16f,metal);
            TrimBox(pipe-.025f,podium,.033f,roof-podium,.18f,lintel);
        }
    }
}
