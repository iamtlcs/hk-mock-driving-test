using UnityEngine;

// Local lane coordinates in metres, increasing towards stop line 980354.
// Practice thresholds are illustrative and do not represent examiner criteria.
public sealed class QueueDrill
{
    readonly Transform body, imported;
    readonly Vector3 savedPosition;
    readonly Quaternion savedRotation;
    readonly Quaternion heading = Quaternion.Euler(0,-15,0);
    readonly Vector3 line = new Vector3(129.53f,7.99f,1349.945f);
    float distance=-22, lateral, speed, yaw, wheel, held;
    float lead=-12, leadSpeed=3;
    bool started;
    string result;
    public bool Finished => result != null;
    float Gap => lead-distance-4.3f;

    public QueueDrill(Transform car, Transform baseline)
    {
        body=car;
        imported=baseline;
        savedPosition=body.position;
        savedRotation=body.rotation;
    }

    public void Restore()
    {
        body.SetPositionAndRotation(savedPosition,savedRotation);
        imported.SetPositionAndRotation(Vector3.zero,Quaternion.identity);
    }

    Vector3 Road(float s,float x=0)
    {
        // Quadratic fit to the route's sampled elevation over the approach.
        return line+heading*new Vector3(x,-.046f*s-.00029f*s*s,s);
    }

    public void Step(float dt,float pedal,float steering)
    {
        if (Finished) return;
        started |= pedal>0;
        if (!started) return;
        // Brake to rest one metre before the signal line, allowing for the nose.
        leadSpeed=Mathf.Min(leadSpeed,Mathf.Sqrt(2*1.45f*Mathf.Max(0,-3.2f-lead)));
        lead=Mathf.Min(-3.2f,lead+leadSpeed*dt);
        wheel=Mathf.MoveTowards(wheel,steering*.53f,1.4f*dt);
        float acceleration=pedal>0 ? 2.35f*pedal : pedal<0 ? 6*pedal : -.65f;
        speed=Mathf.Clamp(speed+acceleration*dt,0,10);
        yaw+=speed*Mathf.Tan(wheel)/2.65f*dt;
        distance+=speed*Mathf.Cos(yaw)*dt;
        lateral+=speed*Mathf.Sin(yaw)*dt;
        if (Mathf.Abs(lateral)+2.15f*Mathf.Abs(Mathf.Sin(yaw))>1.05f)
            result="Outside practice lane";
        else if (Gap<=0) result="Contact with lead car";
        else if (lead>=-3.2f && speed==0 && Gap<=4) {
            held+=dt;
            if(held>=1.5f) result=Gap<1 ? "Stopped too close" : "Stop complete";
        } else held=0;
    }

    public void Render(Transform camera)
    {
        var pose=heading*Quaternion.Euler(2.5f,0,0);
        body.SetPositionAndRotation(Road(lead),pose);
        var delta=pose*Quaternion.Inverse(savedRotation);
        imported.SetPositionAndRotation(body.position-delta*savedPosition,delta);
        camera.SetPositionAndRotation(Road(distance,lateral)+Vector3.up*1.48f,
            heading*Quaternion.Euler(5,yaw*Mathf.Rad2Deg,0));
    }

    public void Draw()
    {
        string hint=result!=null ? result+"  ·  R to retry" :
            !started ? "Accelerate to start" : Gap<1 ? "Too close" :
            speed>0 && Gap<=speed*speed/12+speed*.45f+2.5f ? "Brake" :
            speed==0 && Gap<=4 ? "Hold position" : "Follow the queue";
        var style=new GUIStyle(GUI.skin.box) {fontSize=Mathf.Clamp(Screen.width/44,14,30)};
        style.normal.textColor=Color.white;
        GUI.Box(new Rect(0,Screen.height-84,Screen.width,84),
            $"{speed*3.6f:0} km/h     •     Gap {Mathf.Max(0,Gap):0.0} m\n{hint}",style);
    }
}
