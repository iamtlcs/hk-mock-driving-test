Shader "DriveHK/Street" {
Properties {
    _Cutoff ("Cutout",Range(0,1))=.5
    _Atlas ("Atlas",2D)="white"{}
    _Building ("Survey",Float)=0
    _tree ("Tree",2D)="white"{}
    _blocks ("Blocks",2D)="white"{}
    _shops ("Shops",2D)="white"{}
    _asphalt ("Road",2D)="white"{}
    _traffic ("Traffic",2D)="white"{}
    _fleet ("Minibuses and coaches",2D)="white"{}
    _sides ("Sides",2D)="white"{}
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
    sampler2D _grass,_stone,_Atlas,_tree,_blocks,_shops,_asphalt,_traffic,_fleet,_sides,_concrete;
    float _Building;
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
        float3 n=normalize(cross(ddy(p),ddx(p)));

        float3 c=t.rgb;
        int id=(int)floor(.5-u.x);
        float2 v=float2(u.y,t.a);
        // Ground paint should not cast shadows.
        #ifdef UNITY_PASS_SHADOWCASTER
        if(_Building<.5 && (id==48 || id==60 || (id<=0 && abs(n.y)>.98))) discard;
        #endif
        if(_Building>.5){
            float2 st=t.xy+clamp((t.w>.5?frac(u):saturate(u))*t.z,.001,t.z-.001);
            float4 wall=tex2Dgrad(_Atlas,float2(st.x,1-st.y),ddx(u)*t.z,ddy(u)*t.z);
            if(t.z>0)clip(wall.a-.45);
            c=t.z>0?pow(wall.rgb,.86)*1.08:wallFinish(p,n);
            // Glazing above the Leighton Road podium.
            if(p.x>104 && p.x<168 && p.z>1374 && p.z<1410 && p.y>12.8 && abs(n.y)<.25) {
                float3 ray=reflect(normalize(p-_WorldSpaceCameraPos),n);
                float2 panel=float2(dot(p.xz,float2(n.z,-n.x)),p.y)/float2(1.56,2.05);
                float2 edge=.5-abs(frac(panel)-.5);
                float2 frame=smoothstep(.012-fwidth(panel)*.5,.018+fwidth(panel)*.5,edge);
                float skyline=.16+.09*sin(floor(18*atan2(ray.x,ray.z))*7.4);
                float3 glass=lerp(float3(.09,.16,.22),float3(.33,.52,.66),smoothstep(skyline-.03,skyline+.03,ray.y));
                c=lerp(c,lerp(float3(.5,.56,.61),glass,min(frame.x,frame.y)),.78);
            }
            o.Emission=c*.53;
            c*=.47;
        } else {
            if(id<=0) c*=tex2D(_Atlas,float2(u.x,1-u.y)).rgb;
            else if(id<=8){
                float2 tile=float2((id-1)%2,((id-1)/2)%2);
                float2 st=.5*tile+.004+.492*frac(float2(v.x,1-v.y));
                c*=tex2Dgrad(_blocks,float2(st.x,1-st.y),ddx(v)*.49,ddy(v)*.49).rgb;
            }
            if(id==30){
                float4 leaf=tex2D(_tree,v);
                clip(leaf.a-.45);
                c*=leaf.rgb;
            }
            if(id==33) discard;
            if(id==25||id==43){
                float g=tex2D(_asphalt,p.xz*.42).r;
                float stain=tex2D(_asphalt,p.xz*.039).r;
                c*=.36+.7*(g-.35)+.39*(stain-.35);
            }
            if(id==31){
                float2 slab=abs(frac(p.xz*float2(1.21,1.84))-.5);
                c*=(.75+.56*tex2D(_asphalt,p.xz*.38).r)*(1-.2*smoothstep(.46,.5,max(slab.x,slab.y)));
            } else if(id>=26&&id<=28) c*=tex2D(_shops,float2(v.x,.994-(id-26)*.25-(1-v.y)*.238)).rgb;
            if(id==64){
                float2 pixel=float2(v.x,1-v.y)*float2(1536,1024);
                float3 paint=tex2D(_fleet,v).rgb;
                // Replace the illustrative destination with the local route board.
                if(pixel.x>379 && pixel.x<590 && pixel.y>539 && pixel.y<591){
                    float2 board=(pixel-float2(379,539))/float2(211,52);
                    paint=tex2D(_Atlas,float2(board.x*.246+.002,.749-.123*board.y)).rgb;
                }
                c*=paint;
                o.Emission=c*.24; c*=.76;
            }
            if(id==40||id==45)c*=tex2D(_traffic,v).rgb;
            if(id==42||id==46)c*=tex2D(_sides,v).rgb;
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
        }
        o.Albedo=c;
        o.Alpha=1;
    }
    ENDCG
}
}
