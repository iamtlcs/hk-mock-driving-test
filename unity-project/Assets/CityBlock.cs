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
    static readonly Color[] Concrete = {
        new Color32(218,209,194,255), new Color32(190,173,159,255),
        new Color32(196,200,193,255), new Color32(211,187,157,255)
    };
    static readonly Color Trim = new Color32(128,126,121,255);
    static readonly Color Glass = new Color32(41,64,78,255);

    public static void Build(Mesh mesh)
    {
        Vector3[] p = mesh.vertices;
        Vector2[] codes = mesh.uv;
        CityBlock block = new();
        for (int i = 0; i < p.Length; i += 4)
            block.Wall(p[i], p[i+1], p[i+2].y, p[i+3],
                Mathf.RoundToInt(-codes[i].x), Mathf.RoundToInt(codes[i+1].y));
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

    void Wall(Vector3 p, Vector3 q, float roof, Vector3 center, int style, int detail)
    {
        Vector3 right = q - p;
        right.y = 0;
        float span = right.magnitude;
        if (span < .05f) return;
        right /= span;
        // The government exterior rings run clockwise on the east/north grid.
        Vector3 outward = new(-right.z, 0, right.x);
        Vector3 up = Vector3.up;
        Color finish = Concrete[style-1];
        Vector3 origin = new(p.x, 0, p.z);
        Vector3 end = origin + right * span;
        Quad(origin + up*roof, end + up*roof, center, center, Trim);
        float baseY = Mathf.Min(p.y, q.y) - 1.6f;
        if (baseY >= roof) return;
        bool near = detail >= 3 && span >= 2.4f;
        float podium = near ? Mathf.Min(roof, Mathf.Max(p.y,q.y)+3.8f) : baseY;
        int floors = Mathf.RoundToInt((roof-podium)/3.2f);
        int bays = Mathf.Max(1, Mathf.RoundToInt(span/(style == 3 ? 2 : 3.25f)));
        if (roof > podium)
            Quad(origin + up*podium, end + up*podium, end + up*roof, origin + up*roof,
                 finish, floors > 0 && span > 1.5f ? style : 65, bays, floors);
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
        bool shops = detail == 4;
        Quad(origin + up*baseY, end + up*baseY, end + up*podium, origin + up*podium, Glass, 34);
        TrimBox(0, podium-.26f, span, .26f, shops ? .85f : .35f, finish);
        if (shops)
            TrimBox(0, podium-1, span, .73f, .23f,
                    style % 2 == 0 ? new Color32(151,57,48,255) : new Color32(40,101,94,255));
        float width = span/bays;
        for (int j=0; j<bays; j++) {
            float x = j*width;
            float sill = Mathf.Lerp(p.y,q.y,(j+.5f)/bays)+.28f;
            TrimBox(x, baseY, width, sill-baseY, .08f, Trim);
            TrimBox(x, baseY, .19f, podium-baseY, .16f, finish);
            if (sill < podium-.3f)
                TrimBox(x+width*.5f, sill, .055f, podium-.3f-sill, .06f, Trim);
        }
        // Model the lowest balcony ledges. Higher storeys use the same bay
        // spacing in the façade shader so the skyline stays cheap on phones.
        for (int j=1; j<Mathf.Min(floors,4); j++)
            TrimBox(0, podium+(roof-podium)*j/floors, span, .14f, .32f, finish);
    }
}
