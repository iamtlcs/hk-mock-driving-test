using System;
using System.IO;
using System.IO.Compression;
using System.Runtime.InteropServices;
using UnityEngine;
using UnityEngine.Rendering;

// Spatial cells are baked once, in scripts/bake-streets.ts. Only the selected
// route is transferred. Keep distant cells compressed, including the yard.
sealed class RouteSurvey
{
    [DllImport("__Internal")] static extern int LiveSurveySize();
    [DllImport("__Internal")] static extern void LiveSurvey([Out] byte[] bytes);

    enum Kind { Street, City, Skyline, Paint, Yard, Red, Amber, Green, Wait, Walk }
    sealed class Cell
    {
        public Kind kind;
        public float signal, x, z, maxX, maxZ;
        public int count, offset, size, lastVisible;
        public GameObject obj;
        public Mesh mesh;

        public bool Visible(Vector3 car, bool van, bool yard, float radius, float time)
        {
            if (yard || kind == Kind.Yard) return yard && kind == Kind.Yard;
            float r = kind == Kind.City ? radius : kind == Kind.Skyline && van ? 1060 : 505;
            if (x > car.x+r || maxX < car.x-r || z > car.z+r || maxZ < car.z-r) return false;
            // Same cycle as the assessment clock in world.ts.
            float t = (time + signal*.068f) % 29;
            return kind switch {
                Kind.Red => t>=17,
                Kind.Amber => t>=14 && t<17 || t>=27,
                Kind.Green => t<14,
                Kind.Wait => t<17.3f || t>=27,
                Kind.Walk => t>=17.3f && t<27 && (t<23.5f || (int)(t*4)%2==0),
                _ => true
            };
        }

        public void Create(byte[] bytes, byte[] scratch, Material material)
        {
            int length = count*36; // position, UV and RGBA as nine little-endian floats
            using (var input = new MemoryStream(bytes,offset,size,false))
            using (var stream = new GZipStream(input,CompressionMode.Decompress)) {
                int cursor=0;
                while(cursor<length) {
                    int read=stream.Read(scratch,cursor,length-cursor);
                    if(read==0) throw new InvalidDataException("Incomplete street cell");
                    cursor+=read;
                }
            }
            var p = MemoryMarshal.Cast<byte,Vector3>(scratch.AsSpan(0,count*12)).ToArray();
            var uv = MemoryMarshal.Cast<byte,Vector2>(scratch.AsSpan(count*12,count*8)).ToArray();
            var colors = MemoryMarshal.Cast<byte,Color>(scratch.AsSpan(count*20,count*16)).ToArray();
            mesh=new Mesh { indexFormat=IndexFormat.UInt32 };
            if(kind==Kind.Paint) RoadPaint.Build(mesh,p,uv,colors);
            else {
                var indices=new int[count/4*6];
                for(int i=0,j=0;i<count;i+=4) {
                    indices[j++]=i; indices[j++]=i+1; indices[j++]=i+2;
                    indices[j++]=i; indices[j++]=i+2; indices[j++]=i+3;
                }
                mesh.vertices=p; mesh.uv=uv; mesh.colors=colors; mesh.triangles=indices;
                if(kind==Kind.City || kind==Kind.Skyline) CityBlock.Build(mesh);
                else Planting.Expand(mesh,p,uv,colors,indices);
            }
            mesh.RecalculateNormals();
            mesh.UploadMeshData(true);
            obj=new GameObject(kind.ToString());
            obj.AddComponent<MeshFilter>().sharedMesh=mesh;
            obj.AddComponent<MeshRenderer>().sharedMaterial=material;
        }
    }

    readonly byte[] bytes, scratch;
    readonly Cell[] cells;
    readonly Material material;
    int frame;

    public RouteSurvey(Material material)
    {
        this.material=material;
        bytes=new byte[LiveSurveySize()];
        LiveSurvey(bytes);
        using var input=new MemoryStream(bytes);
        using var reader=new BinaryReader(input);
        if(reader.ReadInt32()!=1) throw new InvalidDataException("Unsupported street survey");
        cells=new Cell[reader.ReadInt32()];
        int capacity=0;
        for(int i=0;i<cells.Length;i++) {
            var cell=cells[i]=new Cell {
                kind=(Kind)reader.ReadInt32(), signal=reader.ReadSingle(),
                x=reader.ReadSingle(), z=reader.ReadSingle(), maxX=reader.ReadSingle(), maxZ=reader.ReadSingle(),
                count=reader.ReadInt32(), size=reader.ReadInt32()
            };
            cell.offset=(int)input.Position;
            input.Position+=cell.size;
            capacity=Math.Max(capacity,cell.count);
        }
        scratch=new byte[capacity*36];
    }

    public void Draw(Vector3 car,bool van,bool yard,float radius,float time)
    {
        frame++;
        foreach(var cell in cells) {
            if(cell.Visible(car,van,yard,radius,time)) {
                if(cell.obj==null) cell.Create(bytes,scratch,material);
                else if(!cell.obj.activeSelf) cell.obj.SetActive(true);
                cell.lastVisible=frame;
            } else if(cell.obj!=null) {
                if(cell.obj.activeSelf) cell.obj.SetActive(false);
                if(frame-cell.lastVisible<90) continue;
                UnityEngine.Object.Destroy(cell.mesh);
                UnityEngine.Object.Destroy(cell.obj);
                cell.obj=null;
                cell.mesh=null;
            }
        }
    }
}
