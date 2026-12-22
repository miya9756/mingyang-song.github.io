// The rig is authored in the original print's 1200 × 849 pixel coordinates.
import * as THREE from '../vendor/three.webgpu.min.js';
import {makeRig, motionAt} from './rig.js';

const W = 1200, H = 849;
const {Fn, vec2, vec3, uniform, texture, uv, mix, sin, cos, dot,
  length, exp, normalize, max, pow, clamp, oneMinus, step, fract, abs, If} = THREE.TSL;

// Red and green store the signed direction of the local brushstrokes. Blue
// limits both refraction and specular highlights to the two painted pools.
function waterPaint(art,mask,time,impact,drops) {
  return Fn(()=>{
    const at=uv(), p=vec2(at.x,oneMinus(at.y)).mul(vec2(W,H));
    const cover=texture(mask,at);
    const painted=texture(art,at).rgb.toVar();
    If(cover.b.greaterThan(.004),()=>{
      const right=step(600,p.x);
      const along=mix(normalize(vec2(1,1.28)),normalize(vec2(1,-.45)),right);
      const across=vec2(along.y.negate(),along.x);
      const ink=cover.rg.mul(255).sub(128).div(123);
      const tangent=normalize(mix(along,ink,cover.b));
      const side=vec2(tangent.y.negate(),tangent.x);
      // Phase is continuous over each pool. Only the sampling direction
      // varies per texel, so a curved stroke cannot tear the wave front.
      const path=dot(p,along), bank=dot(p,across);
      const speed=mix(1,.52,right);
      const seconds=time.mul(speed);
      const swell=path.mul(.086).add(sin(bank.mul(.043)).mul(1.26)).sub(seconds.mul(1.88));
      const eddy=path.mul(.144).sub(seconds.mul(2.72)).add(bank.mul(.067));
      const slope=vec2(cos(swell).mul(.58).add(cos(eddy).mul(.29)),
        sin(eddy).mul(.24).add(sin(swell).mul(.27))).toVar();

      // The advancing wave packet drifts downstream. Project the distance
      // into the artwork's two oblique planes before computing its normals.
      const flatten=mix(1.58,2.18,right);
      for(const drop of drops) {
        const age=impact.sub(drop.z);
        const delta=p.sub(drop.xy);
        const drift=age.mul(speed).mul(21);
        const d=vec2(dot(delta,along).sub(drift),dot(delta,across).mul(flatten));
        const radius=max(length(d),.1);
        const front=radius.sub(age.mul(139));
        const envelope=exp(front.mul(front).mul(-.00066).sub(age.mul(1.03)));
        const crest=envelope.mul(cos(front.mul(.221))).mul(4.6);
        slope.addAssign(d.div(radius).mul(crest));
      }

      const bend=tangent.mul(slope.x).add(side.mul(slope.y));
      const offset=bend.mul(vec2(3.3,-2.8)).mul(cover.b).div(vec2(W,H));
      // Advect the bright streaks in two staggered passes so a phase wrap
      // is invisible. The quieter mirror at the right gets a shorter stroke.
      const phase=fract(seconds.mul(.83).add(sin(bank.mul(.061)).mul(.063)));
      const travel=tangent.mul(vec2(1/W,-1/H)).mul(mix(12,3.5,right)).mul(cover.b);
      const sample=f=>texture(art,at.add(offset).sub(travel.mul(f.sub(.5)))).level(0).rgb;
      const moving=mix(sample(phase),sample(fract(phase.add(.5))),abs(phase.mul(2).sub(1)));
      const reflection=mix(texture(art,at.add(offset)).level(0).rgb,moving,.63);
      const normal=normalize(vec3(bend.mul(.235),1));
      const gloss=pow(max(dot(normal,normalize(vec3(-.16,.18,1))),0),112);
      const crest=clamp(slope.y.mul(.09),0,.21);
      const shine=vec3(.92,.78,.6).mul(gloss.mul(.24)).add(vec3(.13,.28,.48).mul(crest));
      painted.assign(mix(painted,reflection.add(shine),cover.b));
    });
    return painted;
  })();
}

export async function lilies() {
  const loader = new THREE.TextureLoader();
  const load = filename => loader.loadAsync(new URL(filename,import.meta.url).href);
  const [ground,blossoms,curls,mask]=await Promise.all(
    ['ground.webp?v=curls','lilies.webp','curls.webp','water.png?v=flow'].map(load)
  );
  ground.colorSpace=blossoms.colorSpace=curls.colorSpace=THREE.SRGBColorSpace;
  const scene = new THREE.Scene();
  const camera = new THREE.OrthographicCamera(-W/2,W/2,H/2,-H/2,.1,100);
  camera.position.z=8;
  const time=uniform(0), impact=uniform(0);
  const drops=Array.from({length:5},()=>uniform(new THREE.Vector3(0,0,-99)));
  const lamp=uniform(new THREE.Vector2(-.15,.7)), lift=uniform(.41), lightMix=uniform(0);
  function lit(color, screen) {
    const dist=screen.sub(lamp).mul(vec2(W/H,1));
    const spread=lift.mul(.60).add(.16);
    const falloff=exp(dot(dist,dist).div(spread).negate());
    const light=vec3(.49,.49,.58).add(vec3(.97,.82,.65).mul(falloff));
    return mix(color,color.mul(light),lightMix);
  }
  const baseRig=makeRig([0,0,W,H],'ground');
  const baseMat=new THREE.MeshBasicNodeMaterial({toneMapped:false});
  baseMat.colorNode=lit(waterPaint(ground,mask,time,impact,drops),uv().mul(2).sub(1));
  scene.add(new THREE.Mesh(baseRig.geo,baseMat));

  function foreground(part,art,box) {
    const [x,y,w,h]=box;
    const rig=makeRig(box,part);
    const material=new THREE.MeshBasicNodeMaterial({transparent:true,depthWrite:false,toneMapped:false});
    const pigment=texture(art);
    const location=uv().mul(vec2(w/W,h/H)).add(vec2(x/W,1-(y+h)/H));
    material.colorNode=lit(pigment.rgb,location.mul(2).sub(1));
    material.opacityNode=pigment.a;
    const mesh=new THREE.Mesh(rig.geo,material);
    mesh.position.set(x+w/2-W/2,H/2-y-h/2,1);
    scene.add(mesh);
    return rig;
  }
  const flowers=foreground('flowers',blossoms,[200,75,350,245]);
  const hair=foreground('curls',curls,[630,290,240,242]);

  // Look up the real painted water mask so a tap on a shoe or the frame
  // lands at the closest visible part of the pool.
  const lookup=document.createElement('canvas');
  lookup.width=Math.ceil(W/6); lookup.height=Math.ceil(H/6);
  const ctx=lookup.getContext('2d');
  ctx.drawImage(mask.image,0,0,lookup.width,lookup.height);
  const coverage=ctx.getImageData(0,0,lookup.width,lookup.height).data;
  const wet=[];
  for(let i=0;i<coverage.length/4;i++){
    if(coverage[4*i+2]>190)wet.push([(i%lookup.width+.5)*W/lookup.width,
      (Math.floor(i/lookup.width)+.5)*H/lookup.height]);
  }
  const target=new THREE.Vector2(), tilt=new THREE.Vector2();
  let index=0, last=-99;
  function touch(x,y){
    let point=wet[0], best=Infinity;
    for(const p of wet){
      const d=(x-p[0])**2+(y-p[1])**2;
      if(d<best){best=d;point=p;}
    }
    if(!point)return;
    last=impact.value;
    drops[index++%drops.length].value.set(point[0],point[1],last);
  }
  function draw(renderer,dt,still,paused){
    if(!paused)time.value+=dt;
    impact.value+=dt;
    tilt.lerp(target,still||paused?1:1-Math.exp(-10*dt));
    const motion=motionAt(time.value,tilt);
    baseRig.pose(motion);
    flowers.pose(motion);
    hair.pose(motion);
    renderer.render(scene,camera);
    return impact.value-last<3.8;
  }
  function turn(x,y){
    target.x=THREE.MathUtils.clamp(target.x+x*152,-15,15);
    target.y=THREE.MathUtils.clamp(target.y+y*132,-11,11);
  }
  function reset(){
    target.set(0,0); tilt.set(0,0);
    for(const drop of drops)drop.value.z=-99;
    last=-99;
  }
  return {draw,turn,touch,reset,
    moveLight(x,y,h){lamp.value.set(x,y);lift.value=h;lightMix.value=.9;},
    restoreLight(){lightMix.value=0;}
  };
}
