Shader "DriveHK/Coachwork" {
SubShader {
    Cull Off
    CGPROGRAM
    #pragma surface surf Standard fullforwardshadows addshadow vertex:vert
    #pragma target 3.0
    struct Input { float4 pigment; float3 worldPos; float3 worldNormal; };
    void vert(inout appdata_full v,out Input o) {
        UNITY_INITIALIZE_OUTPUT(Input,o);
        o.pigment=v.color;
    }
    void surf(Input i,inout SurfaceOutputStandard o) {
        float gloss=i.pigment.a;
        o.Albedo=i.pigment.rgb;
        o.Smoothness=gloss;
        o.Metallic=gloss>.94?.72:.03;
        o.Occlusion=1;
        if(gloss>.6){
            float3 n=normalize(i.worldNormal);
            float3 eye=normalize(_WorldSpaceCameraPos-i.worldPos);
            float3 r=reflect(-eye,n);
            float col=floor(atan2(r.x,r.z)*22);
            float skyline=.72+.18*sin(col*47);
            float3 env=lerp(float3(.12,.15,.19),float3(.56,.73,.89),smoothstep(skyline-.025,skyline+.025,r.y));
            float fresnel=pow(1-saturate(abs(dot(eye,n))),4);
            o.Emission=env*(.04+fresnel*.37+(gloss>.89?.17:0));
        }
        o.Alpha=1;
    }
    ENDCG
}
}
