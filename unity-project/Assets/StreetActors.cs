using System.Collections.Generic;
using UnityEngine;

// All dimensions are metres, +Z forward. One shared, baked mesh per style
// and gait sample; no individual GameObjects for wheels, limbs or trim.
static class StreetActors
{
    const int Car=1, Silver=2, Taxi=3, Van=4, DarkVan=5, Bus=6, School=7,
              Green=8, Coach=9, Tram=10, Cone=11, Cart=12, Keeta=13, Foodpanda=14,
              Compact=15, CompactSilver=16, Walker=100;
    const int Glass=34, Solid=65;
    const int Ink=0x222833, Pane=0x203342, Alloy=0xa8b2b7, Ivory=0xf4ead5;
    static readonly Dictionary<int,Mesh> cache=new();

    // One resting pose plus a sampled walk cycle, shared by all instances.
    const int GaitSamples=20, Poses=GaitSamples+1;
    static readonly float[] heights={1,.93f,.99f,.94f,1.01f,.91f,.964f,.956f,1.035f,.96f,.99f,.943f,
        .98f,.95f,1.02f,.86f,.96f,.935f,.89f,.99f,1.015f,.90f,.976f,.924f};

    public static Mesh Pose(int model,int dimensions,float time,float speed,out float scale)
    {
        scale=1;
        if(model>=Walker) {
            int style=(model-Walker)%heights.Length;
            scale=heights[style];
            float stride=time*speed/(1.12f*scale)+style*.19f;
            int step=speed<=0 ? 0 : 1+Mathf.FloorToInt(stride*GaitSamples)%GaitSamples;
            model=Walker+Poses*style+step;
        }
        // Cars and taxis use bits 5/6 for left/right. Blink on simulation
        // time so pausing or replaying a drive preserves the lamp phase.
        else if(model>=32 && time%.7f>=.35f) model &= 31;
        return Build(model,dimensions);
    }

    static Mesh Build(int model,int dimensions)
    {
        if(cache.TryGetValue(model,out var mesh)) return mesh;
        int key=model, indicator=0;
        if(model<Walker && model>=32) {
            indicator=(model&32)!=0 ? -1 : 1;
            model &= 31;
        }
        var b=new Form();
        float w=(dimensions/10000)*.01f, l=(dimensions%10000)*.01f;
        if(model>=Walker) Person(b,(model-Walker)/Poses,(model-Walker)%Poses-1,false);
        else if(model==Cone) {
            b.Box(Ink,0,0,0,.34f,.05f,.34f);
            b.Loft(0xef591c,new(0,.05f,0,.145f,.145f),new(0,.34f,0,.082f,.082f));
            b.Loft(Ivory,new(0,.34f,0,.082f,.082f),new(0,.48f,0,.052f,.052f));
            b.Loft(0xef591c,new(0,.48f,0,.052f,.052f),new(0,.58f,0,.03f,.03f));
        } else if(model==Cart) {
            Person(b,7,-1,true);
            b.Box(0x487886,0,.14f,.27f,.8f,.1f,1);
            b.Box(0xc6a168,0,.24f,.27f,.68f,.68f,.74f);
            b.Box(0xa78661,0,.24f,.27f,.07f,.69f,.75f);
            foreach(int side in sides) {
                b.Box(Alloy,side*.28f,.14f,-.25f,.032f,.84f,.032f);
                b.Wheel(side*.32f,0,.082f);
                b.Wheel(side*.32f,.6f,.082f);
            }
            b.Box(Ink,0,.94f,-.25f,.62f,.05f,.05f);
        } else if(model==Keeta||model==Foodpanda) DeliveryScooter(b,model==Keeta);
        else if(model==Compact||model==CompactSilver) Vehicle(b,model==Compact?Car:Silver,w,l);
        else Vehicle(b,model,w,l,indicator);
        mesh=b.Finish();
        cache.Add(key,mesh);
        return mesh;
    }

    static readonly int[] sides={-1,1};
    static void DeliveryScooter(Form b,bool keeta)
    {
        const int paint=0x187c88, denim=0x344258;
        int jacket=keeta?0xffdd25:0xe51b75, trim=keeta?0x14533d:0x9e124a;
        b.Box(Ink,0,.22f,.03f,.41f,.09f,1.02f);
        b.Loft(paint,new(0,.29f,-.28f,.18f,.26f),new(0,.6f,-.38f,.25f,.5f),
            new(0,.7f,-.4f,.21f,.43f));
        b.Box(Ink,0,.7f,-.28f,.39f,.09f,.71f);
        b.Loft(paint,new(0,.29f,.43f,.19f,.1f),new(0,.62f,.56f,.23f,.18f),
            new(0,1.02f,.46f,.15f,.12f));
        b.Box(Ivory,0,.8f,.648f,.21f,.1f,.095f);
        b.Box(Ink,0,1,.46f,.73f,.045f,.045f);
        b.Box(0xcc3235,0,.58f,-.85f,.27f,.09f,.06f);
        b.Box(0xffca55,0,.42f,-.866f,.2f,.11f,.025f);
        b.Box(jacket,0,.79f,-.68f,.59f,.44f,.53f);
        b.Box(Ivory,0,.824f,-.68f,.6f,.035f,.54f);
        b.Box(trim,0,1.17f,-.68f,.61f,.038f,.56f);
        b.Box(jacket,0,1.208f,-.68f,.61f,.052f,.56f);
        b.CourierLabel(new(-.285f,.88f,-.95f),new(.285f,.88f,-.95f),keeta);
        foreach(int side in sides){
            b.CourierLabel(new(side*.3f,.88f,-.68f-side*.255f),
                new(side*.3f,.88f,-.68f+side*.255f),keeta);
            b.Box(paint,side*.21f,.45f,-.425f,.062f,.18f,.56f);
            b.Box(0x63bec0,side*.243f,.56f,-.425f,.01f,.025f,.5f);
            b.Wheel(side*.035f,.68f,.275f,.13f);
            b.Wheel(side*.035f,-.68f,.275f,.13f);
            b.Loft(Alloy,new(side*.105f,.25f,.68f,.025f,.025f),
                new(side*.105f,.7f,.54f,.03f,.03f));
            b.Box(Ink,side*.32f,1.02f,.46f,.022f,.185f,.022f);
            b.Box(Pane,side*.34f,1.17f,.46f,.13f,.08f,.045f);
            b.Box(Ink,side*.15f,.31f,.19f,.125f,.1f,.275f);
            b.Loft(denim,new(side*.15f,.39f,.15f,.07f,.07f),new(side*.15f,.74f,.23f,.095f,.11f),
                new(side*.1f,.88f,-.11f,.11f,.16f));
            b.Loft(jacket,new(side*.24f,.98f,.16f,.07f,.08f),
                new(side*.19f,1.27f,.005f,.085f,.09f));
            b.Loft(jacket,new(side*.24f,.98f,.16f,.07f,.09f),
                new(side*.27f,1.04f,.435f,.055f,.075f));
            b.Box(Ink,side*.27f,.975f,.46f,.125f,.1f,.105f);
        }
        b.Loft(jacket,new(0,.81f,-.12f,.19f,.155f),new(0,1.22f,0,.25f,.16f),
            new(0,1.33f,.04f,.14f,.12f));
        b.Loft(jacket,new(0,1.31f,.09f,.14f,.165f),new(0,1.54f,.09f,.165f,.19f),
            new(0,1.64f,.09f,.1f,.12f));
        b.Loft(trim,new(0,1.36f,.09f,.154f,.18f),new(0,1.4f,.09f,.16f,.185f));
        b.Loft(Pane,new(0,1.39f,.15f,.156f,.16f),new(0,1.53f,.15f,.166f,.15f));
    }

    static void Vehicle(Form b,int model,float w,float l,int indicator=0)
    {
        bool saloon=model<=Taxi, van=model==Van||model==DarkVan, tram=model==Tram;
        int paint=model switch {
            Car=>0xe4e7e3, Silver=>0x85929d, Taxi=>0xc52b30, Van=>0xd7d8d2, DarkVan=>0x343640,
            Bus=>0xeab42f, School=>0xf3aa30, Green=>0xeee3bf, Coach=>0xd8e0df, _=>0x13594e
        };
        int roof=model switch {Taxi=>0xd0d4d8,Green=>0x19864f,Tram=>Ivory,_=>paint};
        float h=saloon?1.47f:van?2.05f:tram?4.8f:model==Bus?4.15f:model==Coach?3.3f:2.4f;
        float x=w/2,z=l/2,r=saloon ? .302f:tram ? .32f:model==Bus||model==Coach ? .47f:.35f;
        float sill=saloon ? .84f:van?1.03f:1.15f;
        float baseY=tram ? .42f:.18f;
        // Chamfered horizontal rings form continuous bodywork. Roof and
        // windscreen rake vary independently between passenger and cargo cabs.
        Vector3[] Band(float y,float width,float front,float rear) {
            float d=.105f;
            return new Vector3[]{
                new(-width+d,y,front),new(width-d,y,front),new(width,y,front-d),
                new(width,y,rear+d),new(width-d,y,rear),new(-width+d,y,rear),
                new(-width,y,rear+d),new(-width,y,front-d)
            };
        }
        var row=Band(baseY,x-.07f,z-.045f,-z+.045f);
        void Layer(int color,Vector3[] next,bool glass=false) {
            for(int i=0;i<8;i++){
                int j=(i+1)%8;
                bool pane=glass && i%2==0;
                b.Quad(pane?Pane:color,row[i],row[j],next[j],next[i],pane?Glass:Solid);
            }
            row=next;
        }
        Layer(paint,Band(.5f,x,z,-z));
        Layer(paint,Band(sill-.075f,x,z,-z));
        float front=saloon?z*.56f:z-.03f, back=saloon?-z*.84f:-z+.03f;
        Layer(paint,Band(sill,x-.015f,front,back));
        float topFront=saloon?z*.21f:van?z-.46f:z-.09f;
        float topBack=saloon?-z*.53f:-z+.09f;
        float topX=x-(saloon ? .165f:van ? .092f:.04f);
        float upper=model==Bus?2.32f:tram?2.45f:h-(saloon ? .085f:.23f);
        Layer(paint,Band(upper,topX,topFront,topBack),true);
        if(model==Bus||tram){
            Layer(paint,Band(3.10f,x-.015f,front,back));
            Layer(paint,Band(h-.18f,topX,topFront,topBack),true);
        }
        Layer(roof,Band(h,topX-.06f,topFront-.06f,topBack+.06f));
        for(int i=0;i<8;i++) b.Quad(roof,row[i],row[(i+1)%8],new(0,h,0),new(0,h,0));
        b.Box(Ink,0,baseY-.035f,0,w*.83f,.1f,l*.91f);
        foreach(int side in sides){
            float axle=tram ? .534f:side*(x-.08f);
            if(tram) axle*=side;
            float span=tram?1.6f:z*.63f;
            b.Wheel(axle,span,r);
            b.Wheel(axle,-span,r);
            if(model==Bus) b.Wheel(axle,-span+1.1f,r);
            int windows=saloon?2:van?3:tram?9:model==Bus||model==Coach?8:5;
            int trim=tram?Ivory:Ink;
            void Frames(float bottom,float top){
                for(int j=1;j<windows;j++){
                    float t=(float)j/windows;
                    float a=Mathf.Lerp(back,front,t),c=Mathf.Lerp(topBack,topFront,t);
                    float u=side*(x-.009f),v=side*(topX+.006f);
                    b.Quad(trim,new(u,bottom,a-.045f),new(u,bottom,a+.045f),
                        new(v,top,c+.045f),new(v,top,c-.045f));
                }
            }
            Frames(sill,upper);
            if(tram||model==Bus) Frames(3.1f,h-.18f);
            b.Box(tram?Ivory:saloon?Alloy:Ink,side*x,sill-.115f,0,.019f,.042f,l-.25f);
            if(!tram){
                b.Box(Ink,side*(x+.052f),sill+.045f,front-.22f,.198f,.126f,.164f);
                b.Box(Alloy,side*(x+.075f),sill+.055f,front-.307f,.128f,.098f,.016f,Glass);
            }
            if(saloon||van){
                foreach(float d in new[]{-.26f,.05f})
                    b.Box(Alloy,side*x,sill-.22f,l*d,.03f,.033f,.174f);
            } else {
                b.Box(model==Green?roof:tram?Ivory:0xb74332,side*x,.82f,0,.022f,.104f,l-.25f);
                if(model==Bus||tram) b.Box(Ivory,side*(x-.019f),2.81f,0,.02f,.065f,l-.29f);
            }
            // Light clusters and plates at each end.
            float y=saloon ? .52f:.665f;
            foreach(int end in sides){
                b.Box(end>0?0xf7efd5:0xba242b,side*x*.63f,y,end*z,.36f,.14f,.038f);
                if(saloon) {
                    bool lit=side==indicator;
                    b.Box(lit?0xff9900:0x703b18,side*x*.79f,y,end*(z+.026f),.158f,.148f,.025f);
                    if(lit) b.Box(0xffec80,side*x*.79f,y+.025f,end*(z+.041f),.122f,.092f,.012f);
                } else b.Box(0xe39238,side*x*.78f,y+.014f,end*(z+.023f),.074f,.11f,.015f);
            }
            if(saloon) b.Box(side==indicator?0xffbd15:0x643a25,side*x,.605f,z*.51f,.024f,.074f,.135f);
            b.Box(Ink,0,.284f,side*z,w*.88f,.092f,.067f);
            b.Box(side>0?0xf2efe7:0xe6ad2d,0,.383f,side*z,.47f,.136f,.058f);
        }
        b.Box(Ink,0,.518f,z,.62f,.15f,.038f);
        for(int i=0;i<3;i++) b.Box(Alloy,0,.542f+i*.047f,z+.021f,.57f,.011f,.01f);
        if(model==Taxi){
            b.Box(Ivory,0,h,0,.58f,.17f,.28f);
            b.Board(h,.142f,.56f,.17f,21);
            b.Board(h,-.142f,.56f,.17f,21);
        }
        if(model==Bus||tram) {
            b.Board(2.445f,z,1.82f,.52f,tram?26:28);
            b.Board(2.445f,-z,1.82f,.52f,tram?26:28);
        }
        if(model==Green) b.Board(1.78f,z,1.55f,.36f,8);
        if(tram) {
            b.Box(Ivory,0,h,0,w+.04f,.12f,l-.1f);
            b.Box(Ink,0,h+.12f,1.5f,.4f,.1f,.4f);
            foreach(float offset in new[]{-.022f,.022f})
                b.Quad(Ink,new(offset,4.98f,1.5f),new(offset,5.04f,1.5f),
                    new(offset,6.03f,-3.55f),new(offset,5.97f,-3.55f));
        }
    }

    static readonly int[] shirts={0x32647c,0xd49c87,0xd1cec6,0x547492,0xa9844e,0x64455b,
        0x29323e,0x91ada9,0xbbc5cb,0xcfb385,0x6d775a,0xe0d8d0,
        0x16817c,0xa66c48,0xa54438,0xeae6dd,0x363f52,0x785794,
        0xaccddd,0xcb9580,0xe38a31,0x778b69,0x374a77,0x764058};
    static readonly int[] skins={0xcf9871,0xd6a585,0xba845d,0xdfb693,0xca9270};
    static void Person(Form b,int style,int step,bool pushing)
    {
        int shirt=shirts[style],skin=skins[style%skins.Length],trousers=style%3==2?0x475b70:Ink;
        bool school=style==15||style==18, sport=style==14||style==17;
        bool jacket=style==6||style==13||style==16||style==23;
        bool senior=style==2||style==16||style==23;
        bool delivery=style==12||style==22;
        int hair=senior?0x827d79:style%3==1?0x3a2824:0x211e20;
        float phase=step/(float)GaitSamples, z=pushing?-.55f:0;
        float hip=.89f+.017f*(1-Mathf.Cos(phase*4*Mathf.PI));
        foreach(int side in sides){
            float x=side*.09f,t=Mathf.Repeat(phase+(side<0 ? .5f:0),1);
            // 1.12 m stride. Ground contact cancels root motion up to toe-off.
            float u=Mathf.Clamp01((t-.55f)/.45f);
            float stride=step<0?side*.055f:t<=.55f ? .308f-t*1.12f:Mathf.SmoothStep(-.308f,.308f,u);
            float lift=step<0?0:.103f*Mathf.Pow(Mathf.Sin(u*Mathf.PI),2);
            float ankle=.076f+lift, rise=hip-ankle;
            float chord=Mathf.Sqrt(rise*rise+stride*stride);
            float bend=Mathf.Sqrt(Mathf.Max(0,.431f*.431f-chord*chord/4))/chord;
            var knee=new Ring(x,ankle+rise/2+stride*bend,z+stride/2+rise*bend,.071f,.074f);
            var foot=new Ring(x,ankle,z+stride,.055f,.058f);
            var thigh=new Ring(x,hip,z,.091f,.112f);
            if(sport||school){
                b.Loft(school?Ivory:skin,foot,knee);
                b.Loft(trousers,knee,thigh);
            } else b.Loft(trousers,foot,knee,thigh);
            b.Box(sport||school?Ivory:0x29272b,x,lift,z+stride+.053f,.126f,.093f,.242f);
            float arm=side*.218f, reach=pushing ? .30f:-stride*.8f;
            b.Loft(jacket?shirt:skin,new(arm,.805f,z+reach,.037f,.046f),
                new(arm,.99f,z+reach*.67f,.046f,.048f),
                new(arm,1.18f,z+reach*.44f,.047f,.054f));
            b.Loft(shirt,new(arm,1.12f,z+reach*.48f,.060f,.074f),
                new(arm,hip+.41f,z,.069f,.084f),new(arm*.8f,hip+.52f,z,.044f,.056f));
            if(jacket) b.Box(skin,arm,.75f,z+reach,.068f,.08f,.079f);
            if(side==1 && (style==5||style==19||style==23)){
                // The bag follows the hand and clears the thigh on each step.
                int bag=style==19?0x8e5339:0x48596a;
                b.Box(bag,.258f,.46f,z+reach,.127f,.25f,.27f);
                foreach(int sign in sides) b.Box(bag,.237f,.71f,z+reach+sign*.065f,.018f,.10f,.016f);
                b.Box(bag,.237f,.805f,z+reach,.018f,.014f,.145f);
            }
        }
        b.Loft(shirt,new(0,hip-.055f,z,.186f,.132f),new(0,hip+.24f,z,.169f,.125f),
            new(0,hip+.48f,z,.208f,.129f),new(0,hip+.556f,z,.071f,.072f));
        b.Loft(skin,new(0,hip+.54f,z,.059f,.06f),new(0,hip+.63f,z+.028f,.058f,.076f),
            new(0,hip+.73f,z+.015f,.093f,.109f),new(0,hip+.821f,z,.087f,.1f));
        b.Loft(hair,new(0,hip+.68f,z-.046f,.082f,.055f),
            new(0,hip+.79f,z+.01f,.102f,.12f),new(0,hip+.865f,z,.086f,.095f),
            new(0,hip+.90f,z,.036f,.047f));
        foreach(int side in sides) {
            b.Box(hair,side*.033f,hip+.727f,z+.119f,.021f,.009f,.009f);
            b.Box(hair,side*.035f,hip+.747f,z+.116f,.031f,.006f,.01f);
        }
        b.Box(0x934f46,0,hip+.666f,z+.111f,.036f,.006f,.01f);
        if(style==17||style==19||style==23) b.Loft(hair,new(0,hip+.743f,z-.106f,.046f,.04f),
            new(0,hip+.81f,z-.113f,.069f,.066f),new(0,hip+.866f,z-.116f,.034f,.035f));
        else if(style%2==1) b.Loft(hair,new(0,hip+.465f,z-.11f,.082f,.053f),
            new(0,hip+.72f,z-.066f,.099f,.081f),new(0,hip+.84f,z-.034f,.082f,.08f));
        if(style%3==0||delivery) {
            int pack=delivery?shirt:school?0x713044:0x383c50;
            b.Box(pack,0,hip+.061f,z-.159f,.279f,.384f,.17f);
            b.Box(delivery?Ivory:0x525569,0,hip+.082f,z-.236f,.23f,delivery ? .064f : .166f,.06f);
            foreach(int side in sides) b.Box(Ink,side*.119f,hip+.19f,z+.098f,.034f,.31f,.037f);
        }
        if(delivery||sport||style==20){
            int cap=style==20?0xf6c248:delivery?shirt:Ivory;
            b.Loft(cap,new(0,hip+.77f,z,.113f,.137f),new(0,hip+.88f,z,.098f,.115f),
                new(0,hip+.92f,z,.042f,.057f));
            b.Box(cap,0,hip+.77f,z+.126f,.18f,.016f,.114f);
        }
        if(style==20||sport) {
            foreach(int side in sides)
                b.Box(Ivory,0,hip+.142f,z+side*.122f,.208f,.042f,.018f);
        }
        if(style==13||style==15||style==21)
            b.Loft(style==15?0x344661:shirt,new(0,hip-.26f,z,.216f,.199f),
                new(0,hip+.035f,z,.19f,.139f));
        if(jacket||school){
            b.Quad(Ivory,new(-.105f,hip+.50f,z+.132f),new(0,hip+.185f,z+.132f),
                new(.105f,hip+.50f,z+.132f),new(0,hip+.56f,z+.08f));
            b.Box(school?0x7d263b:Ink,0,hip+.25f,z+.137f,.045f,.245f,.012f);
        }
    }

    readonly struct Ring
    {
        readonly float x,y,z,w,d;
        public Ring(float x,float y,float z,float w,float d) {
            this.x=x;this.y=y;this.z=z;this.w=w;this.d=d;
        }
        public Vector3 Point(float angle)=>new(x+w*Mathf.Cos(angle),y,z+d*Mathf.Sin(angle));
    }

    class Form
    {
        readonly List<Vector3> points=new();
        readonly List<Color32> colors=new();
        readonly List<Vector2> uv=new();
        readonly List<int> faces=new();
        public void Quad(int rgb,Vector3 a,Vector3 b,Vector3 c,Vector3 d,int tile=Solid)
        {
            int n=points.Count;
            points.Add(a);points.Add(b);points.Add(c);points.Add(d);
            var color=new Color32((byte)(rgb>>16),(byte)(rgb>>8),(byte)rgb,255);
            for(int i=0;i<4;i++){colors.Add(color);uv.Add(new Vector2(-tile,0));}
            faces.Add(n);faces.Add(n+1);faces.Add(n+2);
            if(c!=d){faces.Add(n);faces.Add(n+2);faces.Add(n+3);}
        }
        // Top and bottom halves of atlas cell zero, shared by all riders.
        public void CourierLabel(Vector3 left,Vector3 right,bool keeta)
        {
            int n=points.Count;
            Vector3 up=Vector3.up*.264f;
            Quad(0xffffff,left,right,right+up,left+up);
            float v=keeta?0:.0625f;
            uv[n]=new(.004f,v+.06f);uv[n+1]=new(.246f,v+.06f);
            uv[n+2]=new(.246f,v+.002f);uv[n+3]=new(.004f,v+.002f);
        }
        public void Board(float y,float z,float w,float h,int cell)
        {
            float x=Mathf.Sign(z)*w/2;
            int n=points.Count;
            Quad(0xffffff,new(x,y,z),new(-x,y,z),new(-x,y+h,z),new(x,y+h,z));
            float u=(cell%4)*.25f+.002f,v=(cell/4)*.125f+.002f;
            uv[n]=new(u,v+.121f);uv[n+1]=new(u+.246f,v+.121f);
            uv[n+2]=new(u+.246f,v);uv[n+3]=new(u,v);
        }
        public void Box(int rgb,float x,float y,float z,float w,float h,float l,int tile=Solid)
        {
            Vector3 a=new(x-w/2,y,z-l/2),b=new(x+w/2,y,z-l/2),
                    c=new(x+w/2,y,z+l/2),d=new(x-w/2,y,z+l/2),v=Vector3.up*h;
            Quad(rgb,a,a+v,b+v,b,tile);Quad(rgb,b,b+v,c+v,c,tile);
            Quad(rgb,c,c+v,d+v,d,tile);Quad(rgb,d,d+v,a+v,a,tile);
            Quad(rgb,a+v,d+v,c+v,b+v,tile);Quad(rgb,a,b,c,d,tile);
        }
        public void Loft(int color,params Ring[] rings)
        {
            for(int j=0;j<8;j++){
                float a=j*Mathf.PI/4,c=(j+1)*Mathf.PI/4;
                for(int i=1;i<rings.Length;i++)
                    Quad(color,rings[i-1].Point(a),rings[i].Point(a),rings[i].Point(c),rings[i-1].Point(c));
                Quad(color,rings[0].Point(a),rings[0].Point(c),rings[0].Point(0),rings[0].Point(0));
                var top=rings[rings.Length-1];
                Quad(color,top.Point(c),top.Point(a),top.Point(0),top.Point(0));
            }
        }
        public void Wheel(float x,float z,float radius,float halfRatio=.313f)
        {
            float side=Mathf.Sign(x),half=radius*halfRatio;
            Vector3 Point(int i,float r,float dx){
                float a=i*Mathf.PI/7;
                return new(x+side*dx,radius*(1+r*Mathf.Sin(a)),z+radius*r*Mathf.Cos(a));
            }
            for(int i=0;i<14;i++){
                Vector3 a=Point(i,1,half),b=Point(i+1,1,half);
                Quad(0x181c22,Point(i,1,-half),Point(i+1,1,-half),b,a);
                Vector3 c=Point(i,.605f,half+.008f),d=Point(i+1,.605f,half+.008f);
                Quad(Ink,a,b,d,c);
                Quad(i%2==0?Alloy:0x667281,c,d,Point(i+1,.22f,half+.02f),Point(i,.22f,half+.02f));
                Vector3 centre=Point(i,0,half+.02f);
                Quad(Alloy,Point(i,.22f,half+.02f),Point(i+1,.22f,half+.02f),centre,centre);
            }
        }
        public Mesh Finish(){
            var mesh=new Mesh { name="Street actor" };
            mesh.SetVertices(points);mesh.SetColors(colors);mesh.SetUVs(0,uv);
            mesh.SetTriangles(faces,0);mesh.RecalculateNormals();mesh.UploadMeshData(true);
            return mesh;
        }
    }
}
