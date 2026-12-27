Shader "Hodgson/Mirror" {
    Properties { _MainTex ("Reflection", 2D) = "black" {} }
    SubShader {
        Tags { "RenderType"="Opaque" }
        Pass {
            Cull Off
            CGPROGRAM
            #pragma vertex vert
            #pragma fragment frag
            #include "UnityCG.cginc"
            sampler2D _MainTex;
            struct Pixel { float4 pos:SV_POSITION; float2 uv:TEXCOORD0; half4 rim:COLOR; };
            Pixel vert(appdata_full v) {
                Pixel p;
                p.pos=UnityObjectToClipPos(v.vertex);
                p.uv=v.texcoord.xy;
                p.rim=v.color;
                #ifndef UNITY_COLORSPACE_GAMMA
                p.rim.rgb=GammaToLinearSpace(p.rim.rgb);
                #endif
                return p;
            }
            half4 frag(Pixel p):SV_Target {
                half3 reflected=tex2D(_MainTex,p.uv).rgb*half3(.94,.97,1);
                return half4(lerp(reflected,p.rim.rgb,p.rim.a),1);
            }
            ENDCG
        }
    }
}
