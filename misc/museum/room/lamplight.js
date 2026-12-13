// Lamplight, after Mingyang Song's 2023 drawing. The front faces of 226
// camera-projected Blender solids are batched into a single indexed mesh.
// The water bed is a second, regularly tessellated surface below the relief.
import * as THREE from './vendor/three.webgpu.min.js';
import {lightStudy,seatedFigure,livingSurface} from './lighting.js';
const { Fn, vec2, vec3, float, uniform, texture, uv, positionGeometry, normalWorld,
  cameraPosition, positionWorld, clamp, max, min, mix, pow, dot, normalize, length,
  exp, sin, cos, fract, abs, smoothstep, oneMinus, If } = THREE.TSL;

async function loadCarving(){
  const file=await fetch(new URL('lamplight.bin',import.meta.url));
  if(!file.ok) throw Error('Missing Blender geometry');
  const buffer=await file.arrayBuffer();
  // gzip, two little-endian uint32 counts, XYZ in separate delta-coded
  // uint16 streams at 0.2 mm, then delta-coded uint32 triangle indices and one material ID byte per vertex.
  const raw=new Uint8Array(buffer)[0]===31 ?
    await new Response(new Blob([buffer]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer() : buffer;
  const [n,m]=new Uint32Array(raw,0,2);
  if(8+7*n+4*m!==raw.byteLength || m%3!==0) throw Error('Invalid relief data');
  const v=new Uint16Array(raw,8,3*n);
  const f=new Uint32Array(raw.slice(8+6*n,8+6*n+4*m));
  for(let i=1;i<v.length;i++) v[i]+=v[i-1];
  for(let i=1;i<f.length;i++) f[i]+=f[i-1];
  const points=new Float32Array(n*3),coords=new Float32Array(n*2);
  for(let i=0;i<n;i++){
    const x=v[i]/5000-7,y=v[n+i]/5000-4;
    points[3*i]=x; points[3*i+1]=y; points[3*i+2]=v[2*n+i]/5000;
    coords[2*i]=x/12+.5; coords[2*i+1]=y/7.5+.5;
  }
  const mesh=new THREE.BufferGeometry();
  mesh.setAttribute('position',new THREE.BufferAttribute(points,3));
  mesh.setAttribute('uv',new THREE.BufferAttribute(coords,2));
  mesh.setAttribute('region',new THREE.BufferAttribute(new Float32Array(new Uint8Array(raw,8+6*n+4*m)),1));
  mesh.setIndex(new THREE.BufferAttribute(f,1));
  mesh.computeVertexNormals();
  return mesh;
}

// TSL emits WGSL and GLSL ES 3. The map is in linear data space: RG are
// the signed, coverage-weighted tangents of the falls, B is sheltered water.
// The angular coordinate never wraps at a branch cut, even as the stream turns.
function waterAndGold(art,flow,clock,drops,breath,tilt,lighting,impact){
  const material=new THREE.MeshBasicNodeMaterial({toneMapped:false});
  const px=vec2(1200,750);
  const sheet=Fn(([st])=>{
    const p=vec2(st.x,oneMinus(st.y)).mul(px);
    const map=texture(flow,st).level(0).rgb;
    const tangent=map.rg.mul(255).sub(128).div(122);
    const falls=clamp(length(tangent),0,1);
    const pool=map.b.mul(oneMinus(falls));
    // Elliptical wavefronts follow the perspective of the water in the drawing.
    const q=p.mul(vec2(1,1.83));
    const t=clock;
    const a=dot(q,vec2(.038,.096)).add(sin(q.x.mul(.046)).mul(1.7)).sub(t.mul(2.1));
    const b=dot(q,vec2(-.092,.145)).add(sin(q.y.mul(.032))).add(t.mul(2.6));
    const eddy=q.sub(vec2(556,699*1.83)),r=length(eddy).max(1);
    const c=r.mul(.26).sub(t.mul(3.6));
    const spiral=eddy.div(r).mul(cos(c).mul(exp(r.mul(-.007))).mul(1.7));
    const swell=vec2(cos(a).mul(.51).sub(cos(b).mul(.33)),cos(b).mul(.49).add(cos(a).mul(.81)));
    const slope=swell.add(spiral).mul(breath).toVar();
    // Each impact is a dispersing packet with a leading crest and smaller
    // trailing waves. Time in seconds keeps propagation independent of fps.
    for(const d of drops){
      const age=impact.sub(d.z);
      const dp=q.sub(d.xy.mul(vec2(1,1.83)));
      const radius=max(length(dp),.5), front=radius.sub(age.mul(182));
      const env=exp(front.mul(front).mul(-.00032).sub(age.mul(.86)));
      const packet=env.mul(cos(front.mul(.256))).mul(4.9);
      slope.addAssign(dp.div(radius).mul(packet));
    }
    return vec3(slope.mul(pool),falls);
  });
  // Displace the actual bed as well as bending the reflected brushstrokes.
  // Its boundaries stay fixed where the pool mask reaches zero.
  const gridMaterial=new THREE.MeshBasicNodeMaterial({toneMapped:false});
  const st=uv();
  const bedSlope=sheet(st);
  gridMaterial.positionNode=positionGeometry.add(vec3(0,0,bedSlope.y.mul(.006)));
  const paint=Fn(([region])=>{
    const at=uv(),p=vec2(at.x,oneMinus(at.y)).mul(px);
    const data=texture(flow,at).level(0).rgb;
    const velocity=data.rg.mul(255).sub(128).div(122);
    const base=texture(art,at).bias(-.7).rgb;
    const color=base.toVar();
    const lampDist=p.sub(vec2(510,115));
    const glow=exp(dot(lampDist,lampDist).mul(-.000048));
    const flicker=sin(clock.mul(1.69)).mul(.068).add(sin(clock.mul(3.34)).mul(.024));
    color.addAssign(vec3(1,.61,.27).mul(glow).mul(flicker).mul(breath));
    const normal=normalize(normalWorld);
    const lacquer=pow(max(dot(normal,normalize(vec3(tilt.x.add(.3),tilt.y.add(.4),1))),0),32);
    color.addAssign(vec3(1,.72,.41).mul(lacquer).mul(length(tilt)).mul(.36));
    If(data.b.add(length(velocity)).greaterThan(.008),()=>{
      const v=sheet(at), pool=data.b.mul(oneMinus(v.z));
      const slope=v.xy;
      // Area-preserving UV offsets along two overlapping phases keep the
      // lifted ink continuous when one phase resets at the end of its travel.
      const dt=vec2(1,-1).div(px);
      const phase=fract(clock.mul(1.04).add(sin(p.x.mul(.047)).mul(.09)));
      const phase2=fract(phase.add(.5));
      const bend=slope.mul(vec2(2.8,1.9));
      const advect=f=>at.sub(velocity.mul(f.sub(.5)).mul(15).add(bend).mul(dt));
      const a=texture(art,advect(phase)).level(0).rgb;
      const b=texture(art,advect(phase2)).level(0).rgb;
      const refracted=mix(a,b,abs(phase.mul(2).sub(1)));
      const current=mix(base,refracted,clamp(pool.add(v.z.mul(.74)),0,1));
      const rippleN=normalize(vec3(slope.x.mul(.235),slope.y.mul(-.235),1));
      const eye=normalize(cameraPosition.sub(positionWorld));
      const f=pow(oneMinus(clamp(dot(rippleN,eye),0,1)),5).mul(.98).add(.02);
      const key=normalize(lighting.key.sub(positionWorld));
      const sheen=pow(max(dot(rippleN,normalize(key.add(eye))),0),68);
      const glint=pow(max(dot(rippleN,normalize(vec3(-.12,-.36,1))),0),168);
      const light=vec3(1,.55,.23).mul(sheen.mul(.38)).add(vec3(.6,.73,1).mul(glint.mul(.28)));
      const reflection=texture(art,at.add(slope.mul(dt).mul(4))).level(0).rgb;
      const body=mix(current,reflection,f.mul(pool));
      const thread=p.y.mul(.28).add(p.x.mul(.108)).sub(clock.mul(7))
        .add(sin(p.x.mul(.131).add(p.y.mul(.065))).mul(2.1));
      const gold=pow(sin(thread).mul(.5).add(.5),9).mul(v.z).mul(.21);
      color.assign(body.add(light.mul(pool)).add(vec3(1,.68,.31).mul(gold)));
    });
    return lighting.shade(color,region);
  });
  material.positionNode=livingSurface(clock,lighting.region);
  material.colorNode=paint(lighting.region);
  gridMaterial.colorNode=paint(float(0));
  return {material,gridMaterial};
}

export async function lamplight(){
  const loader=new THREE.TextureLoader();
  const [relief,art,flow,height]=await Promise.all([loadCarving(),
    loader.loadAsync(new URL('lamplight.webp',import.meta.url).href),
    loader.loadAsync(new URL('currents.png',import.meta.url).href),
    loader.loadAsync(new URL('relief.png',import.meta.url).href)]);
  art.colorSpace=THREE.SRGBColorSpace;
  // Keep the ink crisp below the native size. The orthographic artwork has
  // no steep grazing angles and the drawing buffer is supersampled on 1x displays.
  art.anisotropy=2;
  const scene=new THREE.Scene(),camera=new THREE.OrthographicCamera(-6,6,3.75,-3.75,.1,40);
  const impact=uniform(0),clock=uniform(0),breath=uniform(1),tilt=uniform(new THREE.Vector2());
  const drops=Array.from({length:4},()=>uniform(new THREE.Vector3(0,0,-20)));
  const lighting=lightStudy(art,height);
  const {material,gridMaterial}=waterAndGold(art,flow,clock,drops,breath,tilt,lighting,impact);
  const life=uniform(0);
  const sitter=seatedFigure(relief,art,life);
  const pool=new THREE.Mesh(new THREE.PlaneGeometry(12,7.5,240,150),gridMaterial);
  pool.position.z=-.04;
  const sculpture=new THREE.Mesh(relief,material);
  scene.add(sculpture,pool);
  const target=new THREE.Vector2();
  let index=0,next=3.8,seconds=0,lastImpulse=-10;
  function touch(x,y){
    // Always land in water. Dry touches find the nearest of the visible pools.
    let best=Infinity,wet;
    for(const [u,v,rx,ry] of [[255,105,27,34],[372,25,14,14],[227,151,15,28],
      [328,177,4,12],[190,276,4,30],[1147,211,32,13],[1188,59,10,42],
      [579,711,22,14],[498,713,28,14],[676,710,22,25],[750,740,12,6],
      [208,718,14,24],[1003,724,19,19]]){
      const dist=Math.max(1,Math.hypot((x-u)/rx,(y-v)/ry));
      const a=u+(x-u)/dist,b=v+(y-v)/dist;
      const d=Math.hypot(x-a,y-b);
      if(d<best){best=d;wet=[a,b];}
    }
    lastImpulse=impact.value;
    drops[index++%drops.length].value.set(wet[0],wet[1],lastImpulse);
  }
  function turn(dx,dy){
    target.x=THREE.MathUtils.clamp(target.x+dx,-.094,.094);
    target.y=THREE.MathUtils.clamp(target.y+dy,-.073,.073);
  }
  function draw(renderer,dt,still,paused){
    if(!paused)seconds+=dt;
    impact.value+=dt;
    if(!paused && seconds>next){touch(next%2<1?259:570,next%2<1?96:700);next=seconds+4.7;}
    clock.value=seconds;breath.value=still?0:1;
    tilt.value.lerp(target,still||paused?1:1-Math.exp(-12*dt));
    const {x,y}=tilt.value;
    camera.position.set(-x*15,-y*15,15);
    camera.lookAt(0,0,0);
    camera.zoom=1+Math.hypot(x,y)*.32;
    camera.updateProjectionMatrix();
    renderer.render(scene,camera);
    return impact.value-lastImpulse<4.6;
  }
  function moveLight(x,y,h){
    lighting.key.value.set(x*5.9,y*3.64,1.8+h*3.8);
    lighting.strength.value=.87;
  }
  function restoreLight(){
    lighting.key.value.set(-.9,2.56,3.35);
    lighting.strength.value=.105;
  }
  return {draw,turn,touch,reset:()=>target.set(0,0),restoreLight,moveLight,sitter,animate:t=>{life.value=t;}};

}
