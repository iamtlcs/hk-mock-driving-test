import { ShaderMaterial } from '@babylonjs/core/Materials/shaderMaterial'
import { DynamicTexture } from '@babylonjs/core/Materials/Textures/dynamicTexture'
import { Texture } from '@babylonjs/core/Materials/Textures/texture'
import type { Scene } from '@babylonjs/core/scene'
import { retainingWall, slopeFinish } from './hills'
import type { P } from './world'

// Local east/north coordinates. Project the static street onto one shared shadow
// texture, so the windscreen and all three mirrors sample the same lighting.
export function daylight(scene: Scene, atlas: DynamicTexture) {
  const shadows = new DynamicTexture('canopy', 2048, scene, true)
  const ctx = shadows.getContext() as unknown as CanvasRenderingContext2D
  ctx.fillStyle = 'white'
  ctx.fillRect(0, 0, 2048, 2048)
  ctx.translate(640, 256)
  const material = new ShaderMaterial(
    'city',
    scene,
    {
      vertexSource: `
      precision highp float;
      attribute vec3 position;
      attribute vec4 color;
      attribute vec2 uv;
      uniform mat4 world, worldViewProjection;
      varying vec4 tint;
      varying vec2 u;
      varying vec3 pos;
      void main(){
        gl_Position=worldViewProjection*vec4(position,1.);
        // Let the far side of the racecourse remain visible beyond the sky cube.
        if(uv.x==-32.)gl_Position.z=gl_Position.w*.999999;
        pos=(world*vec4(position,1.)).xyz;
        tint=color;
        u=uv;
      }`,
      fragmentSource: `
      precision highp float;
      varying vec4 tint;
      varying vec2 u;
      varying vec3 pos;
      uniform vec3 cameraPosition;
      uniform sampler2D tex, blocks, shops, tree, asphalt, shadows, traffic, sides;
      ${retainingWall}
      ${slopeFinish}
      // 8X uses a yellow body with blue trim. Keep window reflections,
      // tyres, lamps and door frames separate from the body material.
      vec3 busPaint(vec3 sampleColor, float fromRoof){
        float mask=smoothstep(.07,.31,sampleColor.r-max(sampleColor.g,sampleColor.b));
        vec3 paint=vec3(1.14,.86,.075);
        if(fromRoof<.32 || fromRoof>.91) paint=vec3(.12,.26,.58);
        if(fromRoof>.855 && fromRoof<.89) paint=vec3(1.,.13,.11);
        return mix(sampleColor,paint*sampleColor.r,mask);
      }
      vec3 sky(vec3 ray){
        vec3 horizon=vec3(.94,.95,.95);
        vec3 blue=vec3(.34,.63,.87);
        float glow=pow(max(0.,dot(ray,normalize(vec3(-.85,1.,.4)))),6.);
        return mix(horizon,blue,smoothstep(-.12,.67,ray.y)) + vec3(.28,.21,.14)*glow;
      }
      void main(){
        float id=floor(-u.x+.5);
        vec2 uv=vec2(u.y,1.-tint.w);
        vec3 view=pos-cameraPosition;
        vec3 ray=normalize(view);
        float distanceToEye=length(view);
        if(id==32.){gl_FragColor=vec4(sky(ray),1.);return;}
        vec3 color=tint.rgb;
        float shade=texture2D(shadows,(pos.xz+vec2(640.,256.))/2048.).r;
        // Ground shadow softness and irregularity at the edge of the tree crowns.
        if((id==25. || id==31. || id==33.) && shade>.01 && shade<.99){
          shade=clamp(shade+(texture2D(asphalt,pos.xz*.051).g-.36)*3.,0.,1.);
        }
        vec3 light=mix(vec3(.60,.68,.79),vec3(1.24,1.18,1.08),shade);
        if(id>=1. && id<=8.){
          vec2 tile=vec2(mod(id-1.,2.),mod(floor((id-1.)*.5),2.));
          vec2 coord=tile*.5+.004+fract(uv)*.492;
          color*=textureGrad(blocks,coord,dFdx(uv)*.49,dFdy(uv)*.49).rgb;
          light=mix(light,vec3(1.13,1.12,1.10),smoothstep(0.,17.,pos.y));
          light*=mix(.79,1.07,smoothstep(0.,25.,pos.y));
        }else if(id==62.){
          vec3 normal=normalize(cross(dFdx(pos),dFdy(pos)));
          vec3 formwork=wallFinish(pos,normal);
          float runoff=texture2D(concrete,vec2((pos.x+pos.z)*.31,pos.y*.057)).g;
          float wear=1.-smoothstep(40.,52.,pos.z);
          color*=mix(vec3(.68)+.42*formwork,formwork*(.70+runoff*.87),wear);
          float streak=texture2D(concrete,vec2((pos.x+pos.z)*.12,pos.y*.023)).g;
          float damp=smoothstep(.35,.58,streak+.24*runoff);
          color*=1.+wear*(.35-.34*damp);
          light=mix(light,vec3(.98,.99,1.),.75*wear);
        }else if(id==63.){
          vec2 p=vec2(u.y,tint.w);
          vec2 strut=smoothstep(.45,.49,abs(fract(p*vec2(1.19,1.42))-.5));
          float ripple=sin(10.*p.x+sin(pos.y))*.07;
          float fibre=texture2D(asphalt,p*.4).r;
          color=vec3(.06,.47,.29)*(.77+fibre*.56+ripple)+vec3(.12,.14,.075)*max(strut.x,strut.y);
        }else if(id==61.){
          // Layer the fine safety net over bamboo uprights and horizontal ties.
          float x=u.y, y=pos.y-19.;
          vec2 surface=vec2(pos.x*.6+pos.z*.8,y);
          float fold=sin(6.28*x+.28*sin(1.3*y));
          float fibres=texture2D(asphalt,surface*.103).g;
          float tie=smoothstep(.458,.491,abs(fract(y*1.27)-.5));
          float pole=1.-smoothstep(.021,.045,abs(x-.5));
          float board=smoothstep(.465,.49,abs(fract(y*.326)-.5));
          vec3 behind=mix(vec3(.32,.37,.44),vec3(.59,.33,.28),board);
          behind=mix(behind,vec3(.62,.56,.45),max(tie,pole)*.63);
          float seam=smoothstep(.46,.49,abs(x-.5));
          vec3 mesh=vec3(.75,.79,.86)*(.9+fibres*.22+.1*fold);
          color=mix(behind,mesh,.39+.26*seam+.1*fold+.12*sin(y*.45));
          light=vec3(.94);
        }else if(id==59.){
          // Metre-scaled, staggered granite courses.
          vec2 p=vec2(u.y,tint.w)/vec2(.95,.47);
          vec2 aa=max(fwidth(p),vec2(.001));
          p.x+=mod(floor(p.y),2.)*.5;
          float variation=fract(sin(dot(floor(p),vec2(13.16,78.23)))*2371.54);
          vec2 edge=.5-abs(fract(p)-.5);
          vec2 joint=smoothstep(vec2(.015)-aa*.55,vec2(.018)+aa*.55,edge);
          color*=.78+.17*variation+.27*texture2D(asphalt,pos.xy*.21+pos.z*.16).r;
          color*=mix(.23,1.,min(joint.x,joint.y));
        }else if(id==60.){
          // Lightly worn ochre markings.
          color*=.64+.57*texture2D(asphalt,pos.xz*.36).g;
        }else if(id==49. || id==50.){
          // Open gates and wire fencing use metre coordinates. Stop drawing
          // fine wire once the weave is smaller than a pixel.
          vec2 p=vec2(u.y,tint.w);
          if(id==49.){
            if(abs(fract(p.x*7.)-.5)>.105 || fwidth(p.x)>.1)discard;
          }else{
            vec2 d=vec2(p.x+p.y,p.x-p.y)*7.;
            vec2 mesh=abs(fract(d)-.5);
            if(min(mesh.x,mesh.y)>.036 || fwidth(d.x)>.69)discard;
          }
        }else if(id==48.){
          if(texture2D(tex,(vec2(1.,7.)+uv)/vec2(4.,8.)).r<.5)discard;
        }else if(id==47.){
          float edge=length(uv-.5)*2.;
          if(edge>.97)discard;
          color=vec3(.094,.09,.081)*(.85+1.55*smoothstep(.08,1.,edge));
        }else if(id==25. || id==31. || id==33. || id==43.){
          // World-space grain stays the same size through curves and junctions.
          vec2 road=pos.xz;
          float grain=texture2D(asphalt,road*.42).r;
          float stains=texture2D(asphalt,road*.039).r;
          if(id==31.){
            color*=.86+(grain-.35)*.62+stains*.32;
            vec2 slab=abs(fract(road*vec2(1.21,1.84))-.5);
            color*=1.-.15*smoothstep(.48,.5,max(slab.x,slab.y));
          }else{
            float surface=.36+(grain-.35)*.67+(stains-.35)*.39;
            if(id==43.){
              float wear=texture2D(asphalt,road*.104).g;
              float repair=smoothstep(.55,.58,texture2D(asphalt,road*.011).g);
              surface*=.93+wear*.24-repair*.12;
            }
            if(id==25.){
              float across=abs(uv.x-.5)*8.9;
              float wheel=abs(abs(across-2.1)-.76);
              surface*=1.-.085*exp(-9.*wheel*wheel)-.3*smoothstep(3.54,4.49,across);
            }
            if(id==33.){
              float edge=max(abs(uv.x-.5),abs(uv.y-.5));
              surface*=mix(.2,1.,smoothstep(.27,.5,edge));
            }
            color*=surface*vec3(.98,1.,1.04);
          }
        }else if(id==29.){
          vec3 normal=normalize(cross(dFdx(pos),dFdy(pos)));
          color=wallFinish(pos,normal);
        }else if(id>=26. && id<=28.){
          vec2 coord=vec2(fract(uv.x),.006+(id-26.)*.25+uv.y*.238);
          color*=textureGrad(shops,coord,dFdx(uv)*vec2(1.,.24),dFdy(uv)*vec2(1.,.24)).rgb;
          light*=.87+.13*sin(uv.y*3.14);
        }else if(id==30.){
          vec4 leaf=texture2D(tree,uv);
          // Remove the edge-on card as the other crown takes over.
          vec3 normal=normalize(cross(dFdx(pos),dFdy(pos)));
          if(leaf.a*smoothstep(.19,.55,abs(dot(ray,normal)))<.45) discard;
          color*=leaf.rgb;
          light=mix(vec3(.55,.61,.71),vec3(1.08,1.05,.96),smoothstep(0.,.83,tint.w));
        }else if(id==44.){
          vec3 normal;
          color=hillside(pos,normal);
          float sun=max(0.,dot(normal,normalize(vec3(-.85,1.,.4))));
          light*=.70+.42*sun;
        }else if(id==42. || id==46.){
          vec3 side=texture2D(sides,uv).rgb;
          color*=id==46.?busPaint(side,(uv.y*750.-32.)/172.):side;
          light=mix(light,vec3(1.),.27);
        }else if(id==41.){
          vec2 mesh=fract(vec2(uv.x*38.,uv.y*4.));
          if(mesh.x>.16&&mesh.y>.055)discard;
        }else if(id==40. || id==45.){
          vec3 face=texture2D(traffic,uv).rgb;
          color*=id==45.?busPaint(face,(uv.y*627.-4.)/292.):face;
          light=mix(light,vec3(1.),.38);
        }else if(id==34.){
          color=mix(color,vec3(.52,.66,.75),smoothstep(-.25,.14,ray.y)*.7);
        }else if(id==35.){
          light=vec3(1.18);
        }else{
          color*=texture2D(tex,u).rgb;
          if(distanceToEye<50.) color*=.92+texture2D(asphalt,pos.xz*.28+pos.y*.25).r*.22;
        }
        color*=light;
        float haze=1.-exp(-.0032*distanceToEye-.000005*distanceToEye*distanceToEye);
        gl_FragColor=vec4(mix(color,sky(ray),haze),1.);
      }`,
    },
    {
      attributes: ['position', 'color', 'uv'],
      uniforms: ['world', 'worldViewProjection', 'cameraPosition'],
      samplers: [
        'tex',
        'blocks',
        'shops',
        'tree',
        'asphalt',
        'shadows',
        'traffic',
        'sides',
        'grass',
        'stone',
        'concrete',
        'relief',
      ],
    },
  )
  material.backFaceCulling = false
  material.setTexture('tex', atlas)
  material.setTexture('shadows', shadows)
  let failed = false
  const names = [
    'blocks',
    'shops',
    'tree',
    'asphalt',
    'traffic',
    'sides',
    'grass',
    'stone',
    'concrete',
    'relief',
  ]
  const maps = names.map((name) => {
    const texture = new Texture(
      '/scene/' + name + (name === 'relief' ? '.png' : '.webp'),
      scene,
      false,
      false,
      Texture.TRILINEAR_SAMPLINGMODE,
      null,
      () => {
        failed = true
      },
    )
    if (name === 'relief') texture.wrapU = texture.wrapV = Texture.CLAMP_ADDRESSMODE
    texture.anisotropicFilteringLevel = ['asphalt', 'concrete', 'stone', 'grass'].includes(name) ? 2 : 1
    material.setTexture(name, texture)
    return texture
  })
  return {
    material,
    concrete: maps[names.indexOf('concrete')],
    ready: () => maps.every((t) => t.isReady()),
    failed: () => failed,
    building(points: P[], height: number) {
      ctx.fillStyle = '#111'
      for (let i = 1; i < points.length; i++) {
        const a = points[i - 1],
          b = points[i]
        ctx.beginPath()
        ctx.moveTo(a.x, a.z)
        ctx.lineTo(b.x, b.z)
        ctx.lineTo(b.x + height * 0.53, b.z - height * 0.25)
        ctx.lineTo(a.x + height * 0.53, a.z - height * 0.25)
        ctx.fill()
      }
    },
    tree(p: P, height: number, random: () => number) {
      ctx.fillStyle = 'rgba(0,0,0,.42)'
      for (let j = 0; j < 46; j++) {
        const angle = random() * Math.PI * 2,
          r = random() * 0.47
        ctx.beginPath()
        ctx.arc(
          p.x + height * (0.38 + Math.cos(angle) * r),
          p.z + height * (-0.18 + Math.sin(angle) * r),
          height * (0.05 + random() * 0.11),
          0,
          2 * Math.PI,
        )
        ctx.fill()
      }
    },
    bake() {
      shadows.update(false)
    },
  }
}
