// Light transport on the painted relief. Coordinates are metres in Blender's
// front camera. Red in relief.png contains height at 220 levels per metre.
// This visibility model handles the front surface of each object, not cavities.
import * as THREE from './vendor/three.webgpu.min.js';
const {Fn,positionGeometry,sin,cos,uniform,attribute,texture,positionWorld,normalWorld,cameraPosition,
       vec2,vec3,float,uv,dot,normalize,max,min,mix,abs,pow,clamp,smoothstep,oneMinus}=THREE.TSL;

export function lightStudy(art,height){
  const key=uniform(new THREE.Vector3(-.9,2.56,3.35));
  const strength=uniform(.105);
  const toUV=vec2(1/12,1/7.5);
  const elevation=st=>texture(height,st).level(0).r.mul(255/220);
  const falloff=d=>float(11).div(dot(d,d).add(1.85));
  // Trace from the receiver up to the highest point in the relief. Increasing
  // step length keeps short contact shadows. The cone widens with distance,
  // approximating the penumbra of the area source.
  const visibility=Fn(([p,delta])=>{
    const ray=delta.xy.div(max(delta.z,.1)).mul(toUV);
    const light=float(1).toVar();
    for(const dz of [.016,.033,.056,.087,.128,.186,.262,.36,.49,.66,.85,1.07]){
      const sample=uv().add(ray.mul(dz));
      const gap=p.z.add(dz+.011).sub(elevation(sample));
      light.assign(min(light,smoothstep(-dz*.26,.009+dz*.075,gap)));
    }
    return light;
  });
  // Four finite diffuse patches sample neighbouring pigment as secondary
  // emitters. This one-bounce estimate omits secondary-ray occlusion.
  const interreflection=Fn(([p,n])=>{
    const sum=vec3(0).toVar();
    for(const [dx,dy] of [[.36,.16],[-.16,.36],[-.36,-.16],[.16,-.36]]){
      const st=uv().add(vec2(dx,dy).mul(toUV));
      const hit=vec3(p.xy.add(vec2(dx,dy)),elevation(st));
      const delta=hit.sub(p),dir=normalize(delta),source=key.sub(hit);
      const foreshortening=max(dot(n,dir),0).mul(max(dir.z,.05));
      const energy=falloff(source).mul(max(normalize(source).z,0)).mul(.14);
      sum.addAssign(texture(art,st).level(0).rgb.mul(energy).mul(foreshortening)
        .div(dot(delta,delta).add(.06)));
    }
    return sum;
  });
  const shade=Fn(([pigment,region])=>{
    const p=positionWorld,n=normalize(normalWorld);
    const view=normalize(cameraPosition.sub(p)),delta=key.sub(p),l=normalize(delta);
    const ndl=max(dot(n,l),0),ndh=max(dot(n,normalize(l.add(view))),0);
    const rim=oneMinus(clamp(dot(n,view),0,1));
    const is=id=>oneMinus(smoothstep(.05,.25,abs(region.sub(id))));
    const silk=is(2),skin=is(3),hair=is(4),metal=is(5).add(is(7)),petal=is(6),velvet=is(8),glaze=is(9);
    // Skin and petals wrap light into their shadows. Silk has two soft
    // bands, hair a directional highlight, porcelain a sharp white lobe.
    const cel=smoothstep(.21,.33,ndl).mul(.34).add(smoothstep(.52,.68,ndl).mul(.38))
      .add(smoothstep(.8,.94,ndl).mul(.28));
    const wrap=clamp(dot(n,l).add(.38).div(1.38),0,1);
    const diffuse=mix(mix(ndl,cel,silk.add(velvet).mul(.68)),wrap,skin.add(petal));
    const spec=pow(ndh,36).mul(.032).add(pow(ndh,115).mul(metal.mul(.7).add(glaze.mul(.45))))
      .add(pow(ndh,18).mul(silk.mul(.1))).add(pow(rim,2).mul(velvet.mul(.24)))
      .add(pow(oneMinus(min(abs(n.y.sub(l.y.mul(.5))),1)),16).mul(hair.mul(.12)));
    const tint=mix(vec3(1),vec3(1,.65,.3),metal);
    const flux=visibility(p,delta).mul(falloff(delta));
    const amber=vec3(1.34,1.02,.74);
    const bounced=interreflection(p,n);
    const radiance=pigment.mul(vec3(.32,.34,.44).add(bounced.mul(amber)))
      .add(amber.mul(flux).mul(pigment.mul(diffuse).add(tint.mul(spec))));
    // Retain the illustrator's inks and part of the original practical light.
    return mix(pigment,radiance,strength);
  });
  return {key,strength,shade,region:attribute('region','float')};
}

// Lift the UV-mapped figure from the relief into the actual 3D chair. The
// front is bowed over its local seat coordinates. The lower leg hangs over
// the apron into the water. Standard lighting receives the salon's moving
// shadow, casts into the light camera, and appears in the planar reflection.
export function seatedFigure(geometry,art,life){
  const xyz=geometry.attributes.position,st=geometry.attributes.uv,ids=geometry.attributes.region;
  const index=geometry.index.array,remap=new Map(),pos=[],coords=[],faces=[];
  for(let i=0;i<index.length;i+=3){
    const kind=ids.getX(index[i]);
    if(kind<2||kind>5)continue;
    for(let j=0;j<3;j++){
      const k=index[i+j];
      if(!remap.has(k)){
        const u=st.getX(k),v=st.getY(k),x=(1200*u-689)*.00365,y=750*(1-v);
        const knee=THREE.MathUtils.smoothstep(y,385,595);
        const ankle=THREE.MathUtils.smoothstep(y,595,750);
        const z=.46+.68*knee+.14*ankle+.64*(xyz.getZ(k)-.45)-x*x*.23;
        remap.set(k,pos.length/3);
        // Carry the crop beneath the flood and keep the glass stopper in hand.
        const stopper=kind===5 && y>540 ? .022 : 0;
        pos.push(x,2.94-y*.00355-ankle*.495+stopper,z);
        coords.push(u,v);
      }
      faces.push(remap.get(k));
    }
  }
  const g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
  g.setAttribute('uv',new THREE.Float32BufferAttribute(coords,2));
  g.setIndex(faces);g.computeVertexNormals();
  const mat=new THREE.MeshStandardNodeMaterial({map:art,color:0xd9d7e1,roughness:.74,side:THREE.DoubleSide});
  mat.positionNode=positionGeometry.add(breathOffset(life).mul(.37));
  mat.emissiveNode=texture(art,uv()).rgb.mul(.24);
  const figure=new THREE.Mesh(g,mat);
  figure.name='Lamplight • painted figure';
  figure.castShadow=figure.receiveShadow=true;
  return figure;
}
// A 240-frame cycle shared by both views. Rise at the clavicle, expand
// around the rib cage, keep the seat and feet pinned. The bloom bends
// about the stem below its calyx with a smaller delayed motion at its tips.
function breathOffset(t){
  const p=uv().sub(.5).mul(vec2(12,7.5));
  const phase=t.mul(2*Math.PI/5);
  const b=oneMinus(cos(phase)).mul(.5).add(sin(phase.mul(2)).mul(.042));
  const chest=smoothstep(-1.5,.6,p.y).mul(oneMinus(smoothstep(1.4,2.2,p.y)));
  const upper=smoothstep(-1.37,.9,p.y);
  return vec3(p.x.sub(.91).mul(.008).mul(chest),
    upper.mul(.022).add(chest.mul(.013)),chest.mul(.08).add(upper.mul(.025))).mul(b);
}
export function livingSurface(t,region){
  const p=positionGeometry,person=smoothstep(1.5,2,region).mul(oneMinus(smoothstep(5,5.5,region)));
  const botanical=oneMinus(smoothstep(.05,.35,abs(region.sub(6))));
  const top=smoothstep(.8,1.2,p.y),root=mix(float(-1.66),float(1.12),top);
  const flex=smoothstep(0,1.72,p.y.sub(root));
  const phase=t.mul(2*Math.PI/10);
  const sway=sin(phase.mul(2)).mul(.64).add(sin(phase.add(p.y.mul(.68))).mul(.36));
  const reach=p.x.sub(3.65);
  const bend=vec3(sway.mul(.035),sway.mul(reach).mul(-.026),
    sin(phase.mul(3).add(reach)).mul(.086)).mul(flex);
  const leaf=sin(phase.mul(3).add(p.y.mul(2.2))).mul(smoothstep(.42,1.3,abs(reach)));
  return p.add(breathOffset(t).mul(person))
    .add(bend.add(vec3(.012,.013,.056).mul(leaf)).mul(botanical));
}
