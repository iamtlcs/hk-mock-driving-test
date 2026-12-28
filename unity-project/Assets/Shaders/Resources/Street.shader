Shader "Hodgson/Street" {
Properties {
    _Cutoff ("Cutout",Range(0,1))=.5
    _Atlas ("Atlas",2D)="white"{}
    _asphalt ("Road",2D)="white"{}
    _grass ("Bank",2D)="white"{}
    _stone ("Rock",2D)="white"{}
    _concrete ("Concrete",2D)="white"{}
    _foliage ("Leaf sprays",2D)="white"{}
}
SubShader {
    Tags { "RenderType"="TransparentCutout" }
    Cull Off
    CGPROGRAM
    #pragma surface surf Street vertex:vert addshadow noforwardadd alphatest:_Cutoff
    #pragma target 3.0
    sampler2D _grass,_stone,_Atlas,_asphalt,_concrete,_foliage;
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
    // Analytic street reflections. The recessed layer moves with the eye,
    // while curtains, sashes and the metal frame remain fixed to the glass.
    // No cubemap, secondary camera or per-window texture is required.
    float3 glazing(float3 p, float3 n, float2 bay, float2 aa, float3 tint,
                   float seed, bool curtainWall, bool lobby) {
        float3 eye = normalize(_WorldSpaceCameraPos-p);
        float facing = abs(dot(eye,n));
        float3 ray = reflect(-eye,n);
        float2 sight = float2(dot(ray.xz,float2(-n.z,n.x)),ray.y);
        float2 recess = bay+sight*.135/max(.34,facing);
        float jamb = smoothstep(.34,.51,abs(recess.x-.5));
        float ceiling = smoothstep(.75,.83,recess.y);
        float light = step(.69,seed);
        float3 room = lerp(float3(.06,.095,.12),float3(.46,.355,.225),light);
        room *= (.68+.52*seed)*(1-.5*jamb);
        room = lerp(room,float3(.66,.56,.4),ceiling*(lobby ? .69 : .26));
        float opening = abs(bay.x-.5);
        float fabric = smoothstep(.11+seed*.54,.135+seed*.54,opening);
        float folds = abs(frac(bay.x*14)-.5);
        float detail = 1-smoothstep(.012,.052,max(aa.x,aa.y));
        float3 screen = lerp(float3(.42,.53,.51),float3(.85,.79,.65),seed);
        if (!curtainWall && !lobby)
            room = lerp(room,screen*(.77+.39*folds*detail),fabric*.88);
        // Vary down-drawn blinds and the level of the warm interior lights.
        float shade = smoothstep(.30+seed,.32+seed,bay.y);
        if (!lobby)
            room = lerp(room,screen*(.84+.15*detail*step(.4,frac(bay.y*24))),shade*.81);
        else {
            float2 lamp = float2((frac(recess.x*2)-.5)*.6,recess.y-.785);
            room += float3(.91,.76,.5)*(1-smoothstep(.012,.036,length(lamp)))*detail;
        }
        // Tall light and dark strips of opposite buildings against the sky.
        float col = dot(ray.xz,float2(3.7,5.1))+dot(p.xz,float2(.055,.064));
        float skyline = frac(floor(col)*.371);
        float sky = smoothstep(.18+skyline*.4,.25+skyline*.4,ray.y);
        float3 reflected = lerp(float3(.24,.30,.34)+skyline*.18,
                                 float3(.78,.87,.94),sky);
        float horizontal = abs(frac(p.y*.25+ray.y*4)-.5);
        reflected *= 1-.26*detail*step(.37,horizontal)*(1-sky);
        float3 filterTint = curtainWall ? float3(.47,.83,.87) : float3(.84,.89,.94);
        float strength = (curtainWall ? .52 : .28)+.41*(1-facing);
        return lerp(room,reflected*filterTint,strength)*(.71+.39*tint);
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
        else if(id<=8 || id==71){
            float2 bay=frac(v);
            float2 edge=.5-abs(bay-.5);
            float2 aa=max(fwidth(v),.002)*.5;
            bool office=id==3 || id==8 || id==71;
            float2 reveal=office ? float2(.038,.076) : float2(.135,.19);
            if(id==71) reveal=float2(.007,.215);
            if(id==4) reveal=float2(.105,.225);
            if(id==5) reveal=float2(.185,.25);
            if(id==6) reveal=float2(.065,.125);
            if(id==7) reveal=float2(.09,.20);
            float2 pane=smoothstep(reveal-aa,reveal+aa,edge);
            float seed=frac(dot(floor(v),float2(.367,.879))+dot(t.rgb,float3(4,5,3)));
            seed=frac(seed*(seed+5.77));
            float3 glass=glazing(p,n,bay,aa,c,seed,office,false);
            float frame=1-smoothstep(.009-aa.x,.015+aa.x,abs(bay.x-.5));
            float bar=office ? .75 : id==7 ? .59 : .645;
            float transom=1-smoothstep(.008-aa.y,.016+aa.y,abs(bay.y-bar));
            float divider=1-smoothstep(.007-aa.x,.015+aa.x,abs(abs(bay.x-.5)-.206));
            if (id==4 || id==7 || id==8) frame=max(frame,divider);
            if (id>=3 && id!=71) frame=max(frame,transom);
            float2 setback=edge-reveal;
            float rim=min(setback.x,setback.y);
            float3 alloy=office?c*.40:lerp(c*.51,float3(.81,.79,.73),step(.48,t.r));
            glass*=lerp(.48,1,smoothstep(.0,.06,rim));
            glass=lerp(glass,alloy,max(frame,1-smoothstep(.009,.024,rim)));
            // Projecting lintels shade the masonry directly beneath each slab.
            float band=smoothstep(.012,.077,edge.y);
            c*=.85+.15*band;
            float grain=tex2D(_concrete,v*.63).r;
            c*=.89+.21*grain;
            if (office && id!=71) c*=lerp(.48,.93,smoothstep(.025,.095,edge.y));
            c=lerp(c,glass,pane.x*pane.y);
            float fade=smoothstep(.11,.49,max(aa.x,aa.y));
            c=lerp(c,t.rgb*(office ? .58 : .72),fade);
        }
        // Recessed shelves behind street-level glazing. Vary the spacing
        // by shop rather than attaching another texture or object per item.
        if(id==72) {
            float2 aa=max(fwidth(v),.001);
            float seed=frac(dot(t.rgb,float3(17,13,31)));
            float3 eye=normalize(_WorldSpaceCameraPos-p);
            float offset=dot(eye.xz,float2(-n.z,n.x))*.052;
            float2 unit=float2(v.x+offset,v.y)*float2(6+floor(seed*5),4);
            float2 box=frac(unit);
            float variant=frac(dot(floor(unit),float2(.398,.763))+seed);
            float stocked=step(.105,variant)*step(.10,box.x)*step(box.x,.91)*
                step(.13,box.y)*step(box.y,.54+.39*variant)*step(v.y,.76);
            float3 goods=lerp(float3(.8,.35,.2),float3(.90,.79,.54),variant);
            if(variant<.33)goods=float3(.26,.54,.52);
            if(box.y>.43 && box.y<.55)goods=float3(.95,.87,.69);
            float shelf=1-smoothstep(.025,.058+aa.y*2,min(box.y,1-box.y));
            float3 inside=lerp(float3(.14,.115,.098),goods,stocked);
            inside=lerp(inside,float3(.61,.52,.42),shelf);
            if(seed>.42) {
                // Two suspended prints or a grid of small backlit listings.
                float2 grid=seed>.71 ? float2(2,1) : float2(4,3);
                float2 cell=float2(v.x+offset,(v.y-.15)*1.42)*grid;
                float2 local=frac(cell);
                float2 edge=min(local,1-local);
                float variation=frac(dot(floor(cell),float2(.36,.615))+seed);
                float3 card=lerp(float3(.23,.43,.48),float3(.78,.31,.16),variation);
                card*=.71+.29*step(.31,local.y+local.x*.48);
                if(local.y<.31 || min(edge.x,edge.y)<.12)card=float3(.93,.84,.67);
                if(abs(local.y-.21)<.024 && abs(local.x-.5)<.29)card*=.48;
                float visible=step(.08,min(edge.x,edge.y))*step(.15,v.y)*step(v.y,.85);
                inside=lerp(t.rgb*.4,card,visible);
            }
            float3 reflected=glazing(p,n,v,aa,c,seed,false,true);
            c=lerp(inside,reflected,.24+.6*smoothstep(.012,.045,aa.x));
            c+=float3(.77,.63,.39)*step(.91,v.y)*step(v.y,.94);
        }
        if(id==73) {
            float2 seam=abs(frac(v*float2(3,29))-.5);
            float detail=1-smoothstep(.012,.035,fwidth(v.y));
            c=lerp(c,float3(.44,.45,.46),.44)*(.8+.24*v.y);
            c*=1-detail*.38*step(.38,seam.y)-.21*step(.487,seam.x);
        }
        if(id==74) {
            // Project onto each facet at a fixed physical scale, including
            // in the shadow pass. Mips close fine gaps in distant woodland.
            float3 axis=abs(n);
            float2 plane=axis.y>max(axis.x,axis.z)?p.xz:(axis.x>axis.z?p.zy:p.xy);
            float4 leaves=tex2D(_foliage,plane*.39+v.x);
            clip(leaves.a-v.y);
            c*=.61+leaves.r*.62;
        }
        if(id==75) {
            float grain=tex2D(_concrete,float2(p.x+p.z,p.y*.16)*1.7).g;
            c*=.71+.63*grain;
        }
        if(id==66) {
            float radius=length((v-.5)*float2(1.25,1));
            float fan=1-smoothstep(.39,.435,radius);
            float blade=step(.54,frac(radius*11));
            c=lerp(c*.78,float3(.1,.12,.14)+blade*.17,fan);
        }
        if(id==67 || id==68) {
            float2 bay=frac(v);
            float2 aa=max(fwidth(v),.002)*.5;
            float seed=frac(floor(v.x)*.329+t.r*4.5);
            float3 glass=glazing(p,n,bay,aa,c,seed,id==68,true);
            float seam=1-smoothstep(.008,.014+aa.y,abs(bay.y-.79));
            float sill=id==68 ? .08 : .20;
            float plinth=1-smoothstep(sill,sill+.01,bay.y);
            c=lerp(glass,t.rgb*.74,max(seam,plinth));
            if(id==68) {
                float x=abs(bay.x-.5);
                float jamb=step(.445,x)+1-smoothstep(.007,.015+aa.x,x);
                c=lerp(c,t.rgb*.71,saturate(jamb));
                float handle=1-smoothstep(.008,.013+aa.x,abs(x-.054));
                c=lerp(c,float3(.81,.75,.61),handle*step(.28,bay.y)*step(bay.y,.46));
            }
        }
        if(id==69) {
            float2 edge=abs(frac(v*float2(2,9))-.5);
            float seam=smoothstep(.464,.495,max(edge.x,edge.y));
            float vent=step(.57,frac(floor(v.x)*.387+t.r*3.13))*
                step(abs(frac(v.x)-.5),.24)*step(.58,v.y)*step(v.y,.79);
            float grain=tex2D(_concrete,v*.7).r;
            c*=lerp(.77+.38*grain-.23*seam,.36+.27*step(.6,frac(v.y*45)),vent);
        }
        if(id==70) {
            float post=smoothstep(.464,.49,abs(frac(v.x)-.5));
            float gleam=abs(frac(v.x+.17*v.y)-.5);
            c=lerp(c*1.27+float3(.055,.14,.15)*gleam,c*.54,post);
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
