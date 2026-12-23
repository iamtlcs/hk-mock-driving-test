#if UNITY_WEBGL && !UNITY_EDITOR
using System;
using System.Runtime.InteropServices;
using AOT;

// Shared buffer layout is defined in src/nativePhysics.ts. Use doubles for
// the small 120 Hz steps and HK1980 coordinates. Never retain a JS heap view.
public static class VehiclePhysics
{
    delegate void Tick(int operation);
    [DllImport("__Internal")] static extern void BindPhysics(Tick tick,IntPtr buffer);
    static readonly double[] v=new double[48];
    static readonly GCHandle pin=GCHandle.Alloc(v,GCHandleType.Pinned);
    static Func<double[],bool> visible;
    public static void Install(Func<double[],bool> test) {
        visible=test;
        BindPhysics(Step,pin.AddrOfPinnedObject());
    }

    static double Limit(double n,double a,double b) => Math.Min(b,Math.Max(a,n));
    static double Approach(double x,double target,double step) => x+Limit(target-x,-step,step);

    [MonoPInvokeCallback(typeof(Tick))]
    static void Step(int op)
    {
        if(op==1) { Integrate(); return; }
        if(op==2) {
            // Available space includes the signal bar, lead bumper and pedestrians.
            double speed=v[0], target=v[1], dt=v[2], room=v[3];
            double next=Limit(target,speed-5*dt,speed+2*dt);
            v[0]=dt>0 ? Math.Min(next,room/dt) : next;
            return;
        }
        if(op==3) { Clearance(); return; }
        if(op==4) {v[0]=visible(v)?1:0;return;}
        Powertrain();
    }

    static void Powertrain()
    {
        double h=v[0],grade=v[1],gas=v[2],brake=v[3],turn=v[4],pedal=v[5];
        bool digital=v[6]!=0, analog=v[7]!=0, keyGas=v[8]!=0, assist=v[9]!=0;
        bool hold=digital && v[10]!=0 && pedal<.05;
        bool manual=v[11]!=0,van=v[12]!=0,hand=v[13]!=0;
        double speed=v[14],rpm=v[15],clutch=v[16],gear=v[20];
        bool running=v[21]!=0,shift=v[23]!=-99;
        double mass=v[24],idle=v[25],torque=v[26],radius=v[27],bite=v[28],ratio=v[29];
        double demand=shift ? 0 : keyGas && hold ? Math.Min(gas,.32) : gas;
        v[17]=Approach(v[17],demand,h*(digital && keyGas && demand>v[17] ? 1.85 : 4));
        v[18]=Approach(v[18],brake,h*7);
        v[19]=Approach(v[19],turn,h*(analog ? 4 : turn!=0 ? 1.6 : 2.9));
        v[32]=0;
        if(gas>.03 || brake>.05 || hold) v[22]=1;
        if(v[22]==0) return;
        double force;
        if(manual){
            double roadRPM=Math.Abs(speed*ratio/radius)*9.55;
            bool stop=assist && gas<.03 && (hand || roadRPM<idle*(brake>.05?1.45:.88));
            double target=shift?1:hold?bite+.13:stop?1:pedal;
            bool engage=clutch<=bite+.23 && clutch>=bite-.22 && roadRPM<idle*1.2;
            double release=digital?(engage?.62:2.5):analog?6:1.08;
            v[16]=clutch=Approach(clutch,target,h*(target>clutch?6:release));
            if(shift && clutch>=.94){
                v[20]=gear=v[23];
                ratio=v[30];
                v[23]=-99;
            }
            double capacity=gear==0?0:torque*1.45*Limit((bite+.22-clutch)/.46,0,1);
            double wheelRPM=speed*ratio/radius*9.55;
            double load=Limit((rpm-wheelRPM)*(van?.68:.36),-capacity,capacity);
            double power=torque*(Limit(v[17]+Limit((idle-rpm)/280,0,.52),0,1)*
                Limit(1.35-rpm/(van?7200:9800),0,1)-.065*(rpm-idle)/1000);
            rpm=running?Limit(rpm+(power-load)*h*(van?16:33),0,van?4600:6700):0;
            if(rpm<360){v[21]=0;rpm=0;}
            force=load*ratio/radius*.88;
        }else{
            int sign=Math.Sign(gear);
            double crawl=Limit((1.45-speed*sign)*.8,-.36,.86);
            force=gear==0 || gear==-2 ? 0 : mass*sign*((van?3.2:3.9)*v[17]+crawl);
            rpm=van?780+v[17]*1720+Math.Abs(speed)*42:v[17]>.12?1100+v[17]*2100:0;
        }
        v[15]=rpm;
        double next=speed+(Limit(force/mass,-5,4.8)-9.81*grade/Math.Sqrt(1+grade*grade)-.002*speed*Math.Abs(speed))*h;
        double resistance=h*(.12+v[18]*9+(hand||gear==-2?9:0));
        speed=Limit(Math.Sign(next)*Math.Max(0,Math.Abs(next)-resistance),-7,34);
        if((hand||gear==-2||v[18]>.5)&&Math.Abs(speed)<.08)speed=0;
        v[14]=speed;
        double lockAngle=.61/(1+.03*Math.Pow(Math.Max(0,Math.Abs(speed)-3.7),2));
        v[32]=speed*Math.Tan(v[19]*lockAngle)/v[31];
    }

    static void Integrate()
    {
        double a=v[2],rear=v[3]*.5,half=v[5]*.5;
        double chord=v[4]*(Math.Abs(half)<1e-6 ? 1 : Math.Sin(half)/half);
        v[0]+=chord*Math.Sin(a+half)+rear*(Math.Sin(a+v[5])-Math.Sin(a));
        v[1]+=chord*Math.Cos(a+half)+rear*(Math.Cos(a+v[5])-Math.Cos(a));
        v[2]+=v[5];
    }

    static void Clearance()
    {
        double x=v[5]-v[0],z=v[6]-v[1],a=v[2],b=v[7];
        double c=Math.Abs(Math.Cos(a-b)),s=Math.Abs(Math.Sin(a-b));
        double Gap(double angle,double width,double length,double w,double l) =>
            Math.Max(Math.Abs(x*Math.Sin(angle)+z*Math.Cos(angle))-(length+c*l+s*w)*.5,
                     Math.Abs(x*Math.Cos(angle)-z*Math.Sin(angle))-(width+c*w+s*l)*.5);
        v[0]=Math.Max(Gap(a,v[3],v[4],v[8],v[9]),Gap(b,v[8],v[9],v[3],v[4]));
    }
}
#endif
