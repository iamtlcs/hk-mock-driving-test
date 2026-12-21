import type { P } from './world'
import { detailedCell } from './elevation'

// Match the diagonal split of the ground quads on the distant 10 m grid.
// Sampling only the smooth height field can leave a trunk above the mesh.
export function forestFloor(p: P, van: boolean, height: (p: P) => number) {
  const offset = van ? 0 : 5
  const x = 10 * Math.round(p.x / 10),
    z = 10 * Math.round((p.z - offset) / 10) + offset
  if (detailedCell({ x, z })) return height(p)
  const u = (p.x - x + 5) / 10,
    v = (p.z - z + 5) / 10
  const third = u > v ? { x: x + 5, z: z - 5 } : { x: x - 5, z: z + 5 }
  return (
    (1 - Math.max(u, v)) * height({ x: x - 5, z: z - 5 }) +
    Math.min(u, v) * height({ x: x + 5, z: z + 5 }) +
    Math.abs(u - v) * height(third)
  )
}

// A tree anchor on a wall leaves its roots hanging above the lower street.
export function stableTreeBase(p: P, height: (p: P) => number) {
  const h = height(p)
  for (const d of [-1.6, 1.6]) {
    if (
      Math.abs(height({ x: p.x + d, z: p.z }) - h) > 1.55 ||
      Math.abs(height({ x: p.x, z: p.z + d }) - h) > 1.55
    )
      return false
  }
  return true
}

// The terrain and the skirts under Open3Dhk models share a single material.
// Project onto both vertical planes. Adding east and north together would
// collapse the texture on walls that run diagonally across the street.
export const retainingWall = `
uniform sampler2D concrete;
// Cast panel seams and small weep holes, filtered as they recede.
float wallDetail(vec2 p){
  vec2 pixel=max(fwidth(p),vec2(.002));
  vec2 bay=vec2(4.8,2.);
  vec2 joint=abs(fract(p/bay+.5)-.5)*bay;
  vec2 line=1.-smoothstep(vec2(.007),vec2(.013)+pixel,joint);
  float seam=max(line.x*min(1.,.023/pixel.x),line.y*min(1.,.023/pixel.y));
  vec2 hole=(fract((p+vec2(.41,.18))/vec2(2.4,2.))-.5)*vec2(2.4,2.);
  float width=length(pixel);
  float drain=1.-smoothstep(.034,.045+width*.4,length(hole));
  return 1.-.36*seam-.73*drain*min(1.,.08/width);
}
vec3 wallFinish(vec3 p,vec3 normal){
  vec2 weight=pow(abs(normal.xz),vec2(4.));
  float face=weight.x/max(.0001,weight.x+weight.y);
  vec2 a=vec2(p.x,-p.y), b=vec2(p.z,-p.y);
  vec3 base=mix(texture2D(concrete,a/4.).rgb,texture2D(concrete,b/4.).rgb,face);
  vec2 weather=vec2(.135,.041);
  float tint=mix(texture2D(concrete,a*weather).r,texture2D(concrete,b*weather).r,face);
  float panel=mix(wallDetail(a),wallDetail(b),face);
  return base*vec3(1.16,1.26,1.36)*(.59+1.13*tint)*panel;
}`

export const slopeFinish = `
uniform sampler2D grass,stone,relief;
vec3 hillside(vec3 p,out vec3 normal){
  // The relief field starts at (-550,-250), one sample per metre.
  vec3 field=texture2D(relief,(p.xz+vec2(550.5,250.5))/vec2(1450.,2000.)).rgb;
  vec2 horizontal=(field.rg*255.-128.)/124.;
  float up=sqrt(max(.001,1.-dot(horizontal,horizontal)));
  normal=normalize(vec3(horizontal.x,up,horizontal.y));
  vec3 w=pow(abs(normal),vec3(4.));
  w/=w.x+w.y+w.z;
  vec3 bank=texture2D(grass,p.xz*.31).rgb;
  float variation=texture2D(grass,p.zx*.045).g;
  bank*=vec3(.71,.92,.62)*(.58+.85*variation);
  vec3 rock=texture2D(stone,vec2(p.z,-p.y)*.22).rgb*w.x
           +texture2D(stone,p.xz*.22).rgb*w.y
           +texture2D(stone,vec2(p.x,-p.y)*.22).rgb*w.z;
  float exposed=1.-smoothstep(.48,.92,up+.23*(variation-.52));
  vec3 slope=mix(bank,rock*vec3(.94,1.,.91),exposed);
  float wall=smoothstep(.38,.61,field.b)*(1.-smoothstep(.66,.84,up));
  return mix(slope,wallFinish(p,normal),wall);
}`
