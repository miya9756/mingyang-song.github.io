// The rig is authored in the original print's 1200 × 849 pixel coordinates.
import * as THREE from '../vendor/three.webgpu.min.js';

const W = 1200, H = 849;
const {Fn, vec2, vec3, uniform, texture, uv, mix, sin, cos, dot,
  length, exp, normalize, max, pow, clamp, oneMinus, If} = THREE.TSL;
const smooth = THREE.MathUtils.smoothstep;
const bell = (x, y, cx, cy, rx, ry) => Math.exp(-(((x-cx)/rx)**2 + ((y-cy)/ry)**2));

// Store flex once in rest space. Several petal tips share one calyx, but each
// has its own leverage. The little forward-facing flower has a shorter stroke.
function makeRig(box, flowers) {
  const [left, top, width, height] = box;
  const geo = new THREE.PlaneGeometry(width, height, Math.ceil(width/9), Math.ceil(height/9));
  const pos = geo.getAttribute('position');
  pos.setUsage(THREE.DynamicDrawUsage);
  const rest = pos.array.slice();
  const weights = [];
  for (let i=0; i<pos.count; i++) {
    const x = left+width/2+rest[3*i], y = top+height/2-rest[3*i+1];
    const figure = bell(x,y,688,292,257,270) + .72*bell(x,y,722,650,200,152);
    const hair = bell(x,y,704,480,110,155);
    const chest = bell(x,y,581,294,113,82);
    const edge = smooth(Math.min(x,W-x,y,H-y),0,50);
    const weight = {x, y, depth:edge*figure, hair, chest};
    if (flowers) {
      const low = (1-smooth(x,292,352))*smooth(y,205,247);
      const right = smooth(x,379,438);
      const cx = (1-low)*(362+82*right)+low*288;
      const cy = (1-low)*(254-36*right)+low*272;
      const radius = Math.hypot(x-cx,y-cy);
      // The shared stem at the cuff remains registered to the painting.
      const sleeve = smooth(Math.hypot(x-374,y-282),9,57);
      const backPetal = 1-.68*bell(x,y,508,145,25,28);
      const hinge = smooth(radius,6,116-60*low)*sleeve*backPetal;
      weight.stretch = (x-cx)*hinge;
      weight.lift = (cy-y)*hinge;
      weight.tip = hinge;
      weight.phase = low*1.13 + right*.74 + (x-cx)*.004;
    }
    weights.push(weight);
  }
  function pose(time, tx, ty) {
    const breath = Math.sin(time*1.24), trailing = Math.sin(time*1.24-.54);
    for (let i=0; i<weights.length; i++) {
      const w = weights[i];
      let dx = tx*w.depth + 2.75*trailing*w.hair;
      let dy = ty*w.depth + breath*(1.8*w.chest+.75*w.hair);
      if (flowers) {
        const cycle = time*(2*Math.PI/5.6)+w.phase;
        const open = Math.sin(cycle);
        const lag = Math.sin(cycle-.68);
        dx += (.19*w.stretch+.061*w.lift)*open + 5.1*w.tip*lag + tx*.28*w.tip;
        dy += .085*w.lift*open + .033*w.stretch*lag + ty*.24*w.tip;
      }
      pos.array[3*i] = rest[3*i]+dx;
      pos.array[3*i+1] = rest[3*i+1]+dy;
    }
    pos.needsUpdate = true;
  }
  return {geo, pose};
}

function waterPaint(art, mask, time, impact, drops) {
  return Fn(()=>{
    const at=uv(), p=vec2(at.x,oneMinus(at.y)).mul(vec2(W,H));
    const cover=texture(mask,at);
    const painted=texture(art,at).rgb.toVar();
    If(cover.b.greaterThan(.004),()=>{
      const q=p.mul(vec2(1,1.64));
      const a=dot(q,vec2(.047,.086)).add(sin(q.x.mul(.026)).mul(1.5)).sub(time.mul(2.15));
      const b=dot(q,vec2(-.061,.071)).add(time.mul(1.77));
      const slope=vec2(cos(a).mul(.65).sub(cos(b).mul(.37)),
        cos(b).mul(.58).add(cos(a).mul(.42))).toVar();
      for(const drop of drops){
        const delta=q.sub(drop.xy.mul(vec2(1,1.64))), radius=max(length(delta),.1);
        const age=impact.sub(drop.z), front=radius.sub(age.mul(144));
        const envelope=exp(front.mul(front).mul(-.00071).sub(age.mul(.97)));
        const crest=envelope.mul(cos(front.mul(.229))).mul(4.4);
        slope.addAssign(delta.div(radius).mul(crest));
      }
      const stream=sin(p.y.mul(.13).sub(p.x.mul(.082)).sub(time.mul(3.3)))
        .mul(cover.r);
      const offset=slope.mul(vec2(2.8,-2.4)).add(vec2(stream,stream.negate()).mul(1.7));
      const reflection=texture(art,at.add(offset.div(vec2(W,H)))).rgb;
      const normal=normalize(vec3(slope.x.mul(.24),slope.y.mul(.22),1));
      const gloss=pow(max(dot(normal,normalize(vec3(-.15,.19,1))),0),108);
      const crest=clamp(slope.y.mul(.09),0,.20);
      const shine=vec3(.87,.75,.56).mul(gloss.mul(.23)).add(vec3(.14,.32,.49).mul(crest));
      painted.assign(mix(painted,reflection.add(shine),cover.b));
    });
    return painted;
  })();
}

export async function lilies() {
  const loader = new THREE.TextureLoader();
  const load = filename => loader.loadAsync(new URL(filename,import.meta.url).href);
  const [ground, blossoms, mask] = await Promise.all(['ground.webp','lilies.webp','water.png'].map(load));
  ground.colorSpace=blossoms.colorSpace=THREE.SRGBColorSpace;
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
  const baseBox=[0,0,W,H], flowerBox=[200,75,350,245];
  const baseRig=makeRig(baseBox,false), flowerRig=makeRig(flowerBox,true);
  const baseMat=new THREE.MeshBasicNodeMaterial({toneMapped:false});
  baseMat.colorNode=lit(waterPaint(ground,mask,time,impact,drops),uv().mul(2).sub(1));
  const flowerMat=new THREE.MeshBasicNodeMaterial({transparent:true,depthWrite:false,toneMapped:false});
  const petal=texture(blossoms);
  const flowerUV=uv().mul(vec2(flowerBox[2]/W,flowerBox[3]/H))
    .add(vec2(flowerBox[0]/W,1-(flowerBox[1]+flowerBox[3])/H));
  flowerMat.colorNode=lit(petal.rgb,flowerUV.mul(2).sub(1));
  flowerMat.opacityNode=petal.a;
  const base=new THREE.Mesh(baseRig.geo,baseMat);
  const bloom=new THREE.Mesh(flowerRig.geo,flowerMat);
  bloom.position.set(flowerBox[0]+flowerBox[2]/2-W/2,H/2-flowerBox[1]-flowerBox[3]/2,1);
  scene.add(base,bloom);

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
    baseRig.pose(time.value,tilt.x,tilt.y);
    flowerRig.pose(time.value,tilt.x,tilt.y);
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
