Shader "Hodgson/Street" {
Properties {
    _Cutoff ("Cutout",Range(0,1))=.5
    _Atlas ("Atlas",2D)="white"{}
    _asphalt ("Road",2D)="white"{}
    _grass ("Bank",2D)="white"{}
    _stone ("Rock",2D)="white"{}
    _concrete ("Concrete",2D)="white"{}
}
SubShader {
    Tags { "RenderType"="TransparentCutout" }
    Cull Off
    CGPROGRAM
    #pragma surface surf Street vertex:vert addshadow noforwardadd alphatest:_Cutoff
    #pragma target 3.0
    sampler2D _grass,_stone,_Atlas,_asphalt,_concrete;
    #include "Lighting.cginc"
    half4 LightingStreet(SurfaceOutput s,half3 direction,half attenuation) {
        return half4(s.Albedo*_LightColor0.rgb*abs(dot(s.Normal,direction))*attenuation,1);
    }
    struct Input { float2 coord; float4 tint; float3 worldPos; };
    void vert(inout appdata_full v,out Input o) {
        UNITY_INITIALIZE_OUTPUT(Input,o);
        o.coord=v.texcoord.xy;
        o.tint=v.color;
    }
    float3 wallFinish(float3 p,float3 n) {
        float2 w=n.xz*n.xz;
        float2 uv=float2(p.x+p.z,-p.y);
        float3 surface=lerp(tex2D(_concrete,float2(p.x,-p.y)*.24).rgb,
                            tex2D(_concrete,float2(p.z,-p.y)*.24).rgb,w.x/max(.001,w.x+w.y));
        float2 seam=abs(frac(uv/float2(4.8,2)+.5)-.5)*float2(4.8,2);
        float2 joint=1-smoothstep(.008,.016+fwidth(uv),seam);
        float runoff=tex2D(_concrete,uv*float2(.19,.034)).g;
        return surface*(.72+runoff*.82)*(1-.19*max(joint.x,joint.y));
    }
    void surf(Input i,inout SurfaceOutput o) {
        float2 u=i.coord;
        float4 t=i.tint;
        float3 p=i.worldPos;
        float3 rawNormal=cross(ddy(p),ddx(p));
        float3 n=rawNormal*rsqrt(max(dot(rawNormal,rawNormal),1e-18));

        float3 c=t.rgb;
        int id=(int)floor(.5-u.x);
        float2 v=float2(u.y,t.a);
        // Ground paint should not cast shadows.
        #ifdef UNITY_PASS_SHADOWCASTER
        if(id==48 || id==60 || (id<=0 && abs(n.y)>.98)) discard;
        #endif
        if(id<=0) c*=tex2D(_Atlas,float2(u.x,1-u.y)).rgb;
        else if(id<=8){
            // Procedural window bays aligned to the modelled podium and ledges.
            float2 bay=frac(v);
            float2 edge=.5-abs(bay-.5);
            float2 aa=max(fwidth(v),.002)*.5;
            float2 reveal=id==3 || id==8 ? float2(.045,.085) : float2(.135,.19);
            if(id==5) reveal=float2(.225,.245);
            if(id==6) reveal=float2(.07,.1);
            if(id==7) reveal=float2(.115,.21);
            float2 pane=smoothstep(reveal-aa,reveal+aa,edge);
            float frame=1-smoothstep(.008-aa.x,.014+aa.x,abs(bay.x-.5));
            if(id>=5) {
                float transom=1-smoothstep(.012-aa.y,.023+aa.y,abs(bay.y-.655));
                float divider=1-smoothstep(.009-aa.x,.02+aa.x,abs(abs(bay.x-.5)-.203));
                frame=max(frame,max(transom,divider));
                c*=1-.14*(1-smoothstep(.025,.075,edge.y));
                if(id==6) c*=lerp(.62,1,smoothstep(.04,.24,bay.y));
            }
            float blind=frac(dot(floor(v),float2(.299,.873))+id*.33);
            float3 glass=lerp(float3(.11,.19,.25),float3(.39,.51,.56),.18+.5*bay.y+.23*blind);
            glass=lerp(glass,float3(.67,.61,.50),step(.84,blind)*step(.64,bay.y));
            if(id>=5) {
                float curtain=step(blind,.32)*step(bay.x,.48);
                glass=lerp(glass,float3(.64,.62,.54),curtain*.72);
                glass*=lerp(.69,1,smoothstep(.0,.1,edge.y-reveal.y));
            }
            c=lerp(c,lerp(glass,float3(.54,.52,.49),frame),pane.x*pane.y);
            float fade=smoothstep(.15,.65,max(aa.x,aa.y));
            c=lerp(c,t.rgb*.72,fade);
        }
        if(id==66) c*=.68+.32*step(.42,frac(v.y*7));
        if(id==33) discard;
        if(id==25||id==43){
            float g=tex2D(_asphalt,p.xz*.42).r;
            float stain=tex2D(_asphalt,p.xz*.039).r;
            c*=.36+.7*(g-.35)+.39*(stain-.35);
        }
        if(id==31){
            float2 slab=abs(frac(p.xz*float2(1.21,1.84))-.5);
            c*=(.75+.56*tex2D(_asphalt,p.xz*.38).r)*(1-.2*smoothstep(.46,.5,max(slab.x,slab.y)));
        }
        if(id==41)clip(max(.16-frac(v.x*38),.055-frac(v.y*4)));
        if(id==59){
            float2 q=v/float2(.95,.47);
            q.x+=frac(floor(q.y)*.5);
            float2 edge=.5-abs(frac(q)-.5);
            c*=.53+.47*smoothstep(.008,.027,min(edge.x,edge.y));
        }
        if(id==29||id==62)c*=wallFinish(p,n)*1.45;
        if(id==35){o.Emission=c;c=0;}
        if(id==48){
            // STOP / 停 is a mask, not an opaque rectangular sign.
            float mask=tex2D(_Atlas,float2((1+v.x)/4,v.y/8)).r;
            clip(mask-.46);
        }
        if(id==49)clip(.105-abs(frac(v.x*7)-.5));
        if(id==50){
            float2 q=abs(frac(float2(v.x+v.y,v.x-v.y)*7)-.5);
            clip(.045-min(q.x,q.y));
        }
        if(id==47)discard;
        if(id==60)c*=.71+.48*tex2D(_asphalt,p.xz*.36).g;
        if(id==44){
            float3 weights=pow(abs(n),4);
            weights/=max(.001,weights.x+weights.y+weights.z);
            float variation=tex2D(_grass,p.zx*.047).g;
            float3 bank=tex2D(_grass,p.xz*.31).rgb*float3(.73,.89,.58)*(.61+variation*.81);
            float3 rock=tex2D(_stone,p.zy*.22).rgb*weights.x+
                tex2D(_stone,p.xz*.22).rgb*weights.y+tex2D(_stone,p.xy*.22).rgb*weights.z;
            c=lerp(rock,bank,smoothstep(.52,.93,abs(n.y)+.22*(variation-.5)));
        }
        if(id==61 || id==63){
            float2 q=abs(frac(v*float2(1.2,1.42))-.5);
            c=lerp(id==61?float3(.42,.48,.58):float3(.07,.39,.22),
                float3(.63,.61,.52),smoothstep(.46,.49,max(q.x,q.y))*.55);
        }
        if(id==34) {
            float3 ray=reflect(normalize(p-_WorldSpaceCameraPos),n);
            c=lerp(c,float3(.45,.61,.74),.53*smoothstep(-.1,.38,ray.y));
        }
        o.Albedo=c;
        o.Alpha=1;
    }
    ENDCG
}
}
