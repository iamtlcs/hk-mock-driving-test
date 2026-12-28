Shader "Hodgson/Interior" {
    SubShader {
        Tags { "RenderType"="Opaque" }
        Pass {
            Cull Off
            CGPROGRAM
            #pragma vertex vert
            #pragma fragment frag
            #include "UnityCG.cginc"
            struct Vertex {float4 pos:POSITION; float3 normal:NORMAL; float4 tint:COLOR;};
            struct Pixel {float4 pos:SV_POSITION; half3 color:COLOR;};
            Pixel vert(Vertex v) {
                Pixel p;
                p.pos=UnityObjectToClipPos(v.pos);
                // Soft windscreen light remains readable under trees and bridges.
                half3 light=normalize(half3(-.36,.85,-.39));
                half sky=saturate(dot(v.normal,light));
                half edge=1-saturate(abs(dot(normalize(ObjSpaceViewDir(v.pos)),v.normal)));
                p.color=v.tint.rgb*(.63+.48*sky)+half3(.07,.085,.10)*edge*edge;
                #ifndef UNITY_COLORSPACE_GAMMA
                p.color=GammaToLinearSpace(p.color);
                #endif
                return p;
            }
            half4 frag(Pixel p):SV_Target {return half4(p.color,1);}
            ENDCG
        }
    }
}
